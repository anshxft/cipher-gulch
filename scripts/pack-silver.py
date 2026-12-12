"""Pack exported Blender models into one shared atlas and distance batches.
Usage: python scripts/pack-silver.py <folder of GLBs> <gltfpack binary>
Needs numpy, Pillow, gltfpack 1.3. Each visual GLB has a _Collision.glb sibling.
"""
import collections, io, json, math, pathlib, struct, subprocess, sys, tempfile
import numpy as np
from PIL import Image

root = pathlib.Path(sys.argv[1])
out = pathlib.Path('public/models/silver')
out.mkdir(parents=True,exist_ok=True)
tiles = 'Brick Oak Stone Snowpack Boards Sage Oxide Trim Cream Pine Wine Kilim Damask Linen Iron White'.split()
atlas = Image.new('RGB',(2048,2048),'white')
done=set()
def read(path):
    with open(path,'rb') as f:
        f.seek(12)
        size, _ = struct.unpack('<II',f.read(8))
        doc=json.loads(f.read(size))
        f.read(8)
        buf=f.read()
    def view(index):
        v=doc['bufferViews'][index]
        start=v.get('byteOffset',0)
        return buf[start:start+v['byteLength']]
    def get(index):
        a=doc['accessors'][index]
        return np.frombuffer(view(a['bufferView']),{5126:'<f4',5123:'<u2',5125:'<u4',5121:'u1'}[a['componentType']],offset=a.get('byteOffset',0)).reshape(a['count'],-1)
    for node in doc['nodes']:
        if 'mesh' not in node:continue
        x,y,z,w=node.get('rotation',[0,0,0,1])
        rot=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
        for p in doc['meshes'][node['mesh']]['primitives']:
            attr=p['attributes']
            pos=get(attr['POSITION'])@rot.T
            nor=get(attr['NORMAL'])@rot.T
            uv=get(attr['TEXCOORD_0']) if 'TEXCOORD_0' in attr else None
            idx=get(p['indices']).reshape(-1,3)
            mat=doc['materials'][p['material']] if 'material' in p else {}
            m=mat.get('name','')
            pbr=mat.get('pbrMetallicRoughness',{})
            if m in tiles and m not in done and 'baseColorTexture' in pbr:
                t=doc['textures'][pbr['baseColorTexture']['index']]
                img=Image.open(io.BytesIO(view(doc['images'][t['source']]['bufferView']))).convert('RGB')
                tile=tiles.index(m)
                im=img.resize((256,256),Image.Resampling.LANCZOS)
                for i in range(2):
                    for j in range(2):atlas.paste(im,(tile%4*512+i*256,tile//4*512+j*256))
                done.add(m)
            yield node['name'],np.array(node.get('translation',[0,0,0])),pos,nor,uv,idx,m,pbr.get('baseColorFactor',[1,1,1,1])[:3]

def write(name,batches):
    doc=dict(asset={'version':'2.0'},scene=0,scenes=[dict(nodes=[])],nodes=[],meshes=[],accessors=[],bufferViews=[])
    buf=bytearray()
    def acc(a,t):
        a=np.ascontiguousarray(a);i=len(doc['accessors'])
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(buf),byteLength=a.nbytes))
        buf.extend(a.tobytes())
        doc['accessors'].append(dict(bufferView=i,componentType=5125 if t=='SCALAR' else 5126,count=len(a),type=t,min=a.min(axis=0).tolist(),max=a.max(axis=0).tolist()))
        return i
    for label,parts in batches.items():
        vs=np.concatenate(parts).astype('<f4')
        i=len(doc['nodes'])
        doc['nodes'].append(dict(name=label,mesh=i))
        doc['scenes'][0]['nodes'].append(i)
        attrs={k:acc(vs[:,a:z],t) for k,a,z,t in [('POSITION',0,3,'VEC3'),('NORMAL',3,6,'VEC3'),('TEXCOORD_0',6,8,'VEC2'),('COLOR_0',8,11,'VEC3')]}
        doc['meshes'].append(dict(primitives=[dict(attributes=attrs,indices=acc(np.arange(len(vs),dtype='<u4').reshape(-1,1),'SCALAR'))]))
    with tempfile.TemporaryDirectory() as tmp:
        path=pathlib.Path(tmp)
        doc['buffers']=[dict(uri='mesh.bin',byteLength=len(buf))]
        (path/'mesh.bin').write_bytes(buf)
        (path/'model.gltf').write_text(json.dumps(doc))
        subprocess.run([sys.argv[2],'-i',str(path/'model.gltf'),'-o',str(out/(name+'.glb')),'-cc','-kn','-kv','-vtf','-vt','15','-vp','16','-si','0.32','-se','0.0015'],check=True)

def rounded(a):return np.round(a,4).tolist()
def merge(boxes):
    # Coalesce touching wall bands only if the other two intervals match.
    for axis in [0,2,1,0]:
        rows=collections.defaultdict(list)
        for box in boxes:
            rows[tuple(v for i,v in enumerate(box) if i%3!=axis)].append(box)
        boxes=[]
        for row in rows.values():
            last=None
            for item in sorted(row,key=lambda x:x[axis]-x[axis+3]/2):
                start=item[axis]-item[axis+3]/2
                if last and last[axis]+last[axis+3]/2>=start-.0001:
                    lo=last[axis]-last[axis+3]/2
                    hi=max(last[axis]+last[axis+3]/2,item[axis]+item[axis+3]/2)
                    last[axis]=round((lo+hi)/2,5)
                    last[axis+3]=round(hi-lo,5)
                else:
                    last=item
                    boxes.append(item)
    return boxes

def pack(name,file):
    batches=collections.defaultdict(list)
    doors=[];seen=set()
    for key,tr,pos,nor,uv,idx,m,c in read(root/(file+'.glb')):
        if key.startswith('Door'):
            if key not in seen:
                seen.add(key)
                axis=0 if np.ptp(pos[:,0])>np.ptp(pos[:,2]) else 2
                width=np.ptp(pos[:,axis])
                doors.append(rounded([*tr,axis,np.sign(pos[:,axis].mean())*(width+.01)]))
            continue
        # The reception partition originally ended 10 cm from a staff door.
        # Shorten the wall and its wainscot to leave a full landing.
        if key=='00 | Reception':
            wall=(abs(pos[:,2]+4.36)<.16)&(pos[:,0]<-7.95)
            pos[wall,0]=-7.95
        # Close the unused attic hatch by extending its west ceiling slab.
        if name=='Strater' and key=='Roof | Snow':
            if m=='Oak':
                ladder=(pos[:,0]>.29)&(pos[:,0]<1.57)&(abs(pos[:,2]+1.74)<.06)&(pos[:,1]<16.53)
                assert ladder[idx].all(axis=1).sum()==15*12
                idx=idx[~ladder[idx].all(axis=1)]
            if m=='Cream':
                pos[np.isclose(pos[:,0],.24),0]=1.62
        xyz=pos[idx]+tr
        edges=xyz[:,1:]-xyz[:,0:1]
        area=np.linalg.norm(np.cross(edges[:,0],edges[:,1]),axis=1)*.5
        interior=any(k in key for k in ['Room','Interior','drapes','Dining','salon','Reception','Vestibule'])
        lettering=key.startswith('Letter')
        if lettering and (abs(tr[2])<8 or tr[1]<3):continue
        if interior:
            # A room batch can disappear 5 m away or on another storey.
            # Its walls may bound a different room. Always draw partitions,
            # floor slabs, stairs, door jambs and lintels with the shell.
            fixed = m in ('Damask','Boards','Brick') or (
                m in ('Oak','Trim') and ('Vestibule' in key or key=='04 | Interior'))
            structure = np.full(len(area),fixed)
            if m in ('Oak','Trim','Brass'):
                span = np.ptp(xyz,axis=1)
                structure |= (span[:,1] >= 2.3) | (span.max(axis=1) >= 1.45)
            groups=[('Shell',structure & (area>.0001)),
                    ('Inside_'+key.replace(' | ','_').replace(' ','_'),(~structure)&(area>.0011))]
        elif lettering:groups=[('Signs',area>.00003)]
        else:
            big=(area>.064) | ((area>.01) & (m in ['Brick','Glass','Honey','Oak','Snowpack']))
            # Keep fine ice, props and the window trim in a separate close range batch.
            if key.startswith(('Snow |','Street |')):
                big[:]=False
            groups=[('Shell',big),('Trim',(~big)&(area>.0013))]
        color=[.062,.11,.15] if m=='Glass' else [.34,.236,.127] if m=='Honey' else [1,.81,.45] if m in ['Light','Fire'] else c
        tile=tiles.index(m) if m in done else 15
        for batch,mask in groups:
            if not mask.any():continue
            ids=idx[mask]
            points=xyz[mask].reshape(-1,3)
            # Preserve local grain on small pieces, stretch only faces larger than the repeated cell.
            tex=uv[ids].copy() if uv is not None else np.zeros((*ids.shape,2))
            lo=tex.min(1,keepdims=True)
            tex-=np.floor(lo)
            tex/=np.maximum(1,tex.max(1,keepdims=True)/1.98)
            tex=(np.clip(tex,.018,1.982).reshape(-1,2)+[tile%4*2,tile//4*2])/8
            batches[batch].append(np.column_stack([points,nor[ids].reshape(-1,3),tex,np.broadcast_to([1,1,1] if tile!=15 else color,points.shape)]))
    write(name,batches)
    boxes=[]
    for key,tr,pos,_,_,idx,*rest in read(root/(file+'_Collision.glb')):
        # Blender export preserves each cuboid's 12 consecutive triangles.
        for ids in idx.reshape(-1,36):
            pts=pos[ids]+tr
            lo=pts.min(0);hi=pts.max(0)
            if name=='Strater':
                if np.allclose(hi-lo,[.085,4.52,.095],atol=.0001) and abs((hi[2]+lo[2])/2+1.74)<.001:
                    continue
                if np.allclose(hi,[.24,16,-1.5],atol=.0001):
                    hi[0]=1.62
            if name=='Strater' and abs(lo[0]+8.9)<.001 and abs(hi[0]+2.48)<.001:
                lo[0]=-7.95
            assert np.unique(pts,axis=0).shape[0]==8
            if hi[1]>.015:boxes.append(rounded([*(lo+hi)*.5,*(hi-lo)]))
    return dict(boxes=merge(boxes),doors=doors)
meta={n:pack(n,n if n!='Strater' else 'Strater-V3') for n in ['Strater','Cedar','Garnet','Ashford','Willow']}
atlas.save(out/'surfaces.webp',quality=89)
pathlib.Path('src/map/silver.json').write_text(json.dumps(meta,separators=(',',':'))+'\n')
