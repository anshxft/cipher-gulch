"""blender -b -P scripts/heritage.py from project root. 10 m modules, street at -Y."""
import math as m
from pathlib import Path
import bpy
import bmesh
from mathutils import Matrix

bpy.ops.wm.read_factory_settings(use_empty=True)
snow, oak, ivory, soot, brass = 'edf4fa', '49382e', 'b9ab90', '302f2c', '947247'


def paint(result, tint):
    for face in result:
        face[color] = int(tint, 16)


def block(x, y, z, w, d, h, tint, angle=0):
    transform = Matrix.Translation((x, y, z)) @ Matrix.Rotation(angle, 4, 'Y')
    verts = bmesh.ops.create_cube(bm, size=1, matrix=transform @ Matrix.Diagonal((w, d, h, 1)))['verts']
    paint({f for v in verts for f in v.link_faces}, tint)


def disk(y, z, r, tint):
    transform = Matrix.Translation((0, y, z)) @ Matrix.Rotation(m.pi/2, 4, 'X')
    verts = bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=r,
                                  radius2=r, depth=.08, matrix=transform)['verts']
    paint({f for v in verts for f in v.link_faces}, tint)


def chimney(x):
    block(x, 2, 1.4, .82, .88, 2.8, '794338')
    for z, w, c in [(2.42, .9, oak), (2.75, 1, '995a42'), (2.88, 1.04, snow), (2.95, .56, soot)]:
        block(x, 2, z, w, w, .13, c)


def lodge(rise, siding, trim):
    # Solid triangular loft with a truss at either end
    a, b, c, d, e, f = [bm.verts.new((x, y, z)) for y in (-5, 5)
                        for x, z in [(-5, 0), (5, 0), (0, rise)]]
    paint([bm.faces.new(v) for v in [(a,b,c),(f,e,d),(a,d,e,b),(b,e,f,c),(c,f,d,a)]], siding)
    for side in (-1, 1):
        angle = side * m.atan(rise / 5)
        length = 5.46 / m.cos(angle)
        for z, h, tint in [(.05,.22,oak),(.27,.24,snow)]:
            block(side*2.69, 0, rise*.462+z, length, 10.9, h, tint, angle)
        for end in (-1, 1):
            block(side*2.69, end*5.46, rise*.462+.03, length,.1,.18,trim,angle)
            block(side*1.42,end*5.08,rise*.22,3,.14,.16,trim,side*m.atan(rise*.15))
    for end in (-1, 1):
        block(0,end*5.09,.08,10.4,.23,.19,trim)
        block(0,end*5.07,rise/2,.2,.19,rise,trim)
        block(0,end*5.19,rise*.54,1.32,.12,.94,oak)
        for j in range(5):
            block(0,end*5.27,rise*.54-.31+j*.155,1.06,.1,.08,ivory)
    chimney(-3)


def storefront(style, siding, trim):
    height = [1.87, 1.52, 2.06, 1.65][style]
    block(0,-4.99,height/2,10.3,.36,height,siding)
    for z, w, h, tint in [(0,10.6,.18,trim),(.17,10.3,.06,brass),
                           (height-.36,10.4,.08,trim),(height,10.65,.18,trim),
                           (height+.15,10.74,.14,snow)]:
        block(0,-5.12,z,w,.45,h,tint)
    # Recessed panels, paired pilasters and a deep shadow line below the cornice.
    block(0,-5.22,height-.11,10.46,.32,.075,oak)
    for i in range(-5,6):
        block(i*.94,-5.25,height-.23,.13,.22,.175,trim)
    for side in (-1,1):
        for x in (3.67,4.92):
            block(x*side,-5.21,height/2,.17,.21,height,trim)
            block(x*side,-5.24,height-.46,.29,.27,.105,oak)
            block(x*side,-5.23,.215,.27,.23,.225,trim)
        block(4.29*side,-5.18,(height-.2)/2,.91,.045,height-.75,oak)
        block(4.29*side,-5.21,(height-.2)/2,.77,.03,height-.89,siding)
    if style == 0:  # stepped parapet on the masonry block
        for i,w in enumerate((7.7,5.6,3.2)):
            block(0,-5,height+.31+i*.29,w,.43,.31,siding)
            block(0,-5,height+.47+i*.29,w+.12,.52,.075,snow)
    elif style == 2:  # copper clock housing, dial painted into the atlas
        z = height+.27
        block(0,-5.03,z,2.05,.49,.65,siding)
        block(0,-5.03,z+.35,2.26,.56,.09,snow)
        disk(-5.32,z,.61,soot)
        disk(-5.38,z,.566,brass)
        disk(-5.44,z,.51,ivory)
    elif style == 3:  # shallow pitched crown
        for side in (-1,1):
            angle = side * .147
            block(side*1.57,-5.03,height+.215,3.2,.4,.5,siding,angle)
            block(side*1.57,-5.03,height+.49,3.25,.54,.09,snow,angle)
    chimney(3)


for name, tint, trim in [('Bank','835444',ivory), ('Barber','53675c',ivory),
                         ('Exchange','475660','a39880'), ('Post','754a3e','b4a38b'),
                         ('Barn','804f42','bba78b'), ('Cabin','876146','422d24')]:
    bm = bmesh.new()
    color = bm.faces.layers.int.new('paint')
    # Store RGB as a packed integer on each flat face.
    if name in ('Barn','Cabin'):
        lodge(2.55 if name == 'Barn' else 1.85, tint, trim)
    else:
        storefront(['Bank','Barber','Exchange','Post'].index(name), tint, trim)
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4])
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    # Project each face into one of the atlas regions in src/map/storefront.ts.
    mesh.uv_layers.new(name='Weathering')
    colors = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    uv = mesh.uv_layers.active
    values = mesh.attributes['paint'].data
    for face in mesh.polygons:
        rgb = values[face.index].value
        cx, cy, cz = face.center
        nx, ny, nz = face.normal
        dial = name == 'Exchange' and cy < -5.47 and ny < -.99
        timber = rgb == int(tint, 16) and abs(nz) < .1
        masonry = rgb == int('794338', 16) or (name == 'Bank' and timber)
        shade = .70 if nz < -.5 else (.86 if abs(nx) > .7 else 1.)
        for k in face.loop_indices:
            x,y,z = mesh.vertices[mesh.loops[k].vertex_index].co
            u = y if abs(nx) > .7 else x
            v = y if abs(nz) > .7 else z
            if dial:
                a,b = 896+x*231,128-(z-2.33)*231
            elif rgb == int(snow,16):
                a,b = 992,480
            elif masonry:
                a,b = 385+u*67,395-z*36
            elif timber:
                a,b = 384+u*67,241-z*75
            else:
                a,b = 385+u*65,456-v*7
            uv.data[k].uv = (a/1024, 1-b/512)
            colors.data[k].color_srgb = (*[min(1,((rgb >> n) & 255)/255*shade) for n in (16,8,0)],1)
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))

bpy.ops.export_scene.gltf(filepath=str(Path('public/models/heritage.glb').resolve()),
    export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
