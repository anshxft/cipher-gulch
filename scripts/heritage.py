"""blender -b -P scripts/heritage.py from project root. 10 m modules, street at -Y."""
import math as m
from pathlib import Path
import bpy
import bmesh
from mathutils import Matrix

bpy.ops.wm.read_factory_settings(use_empty=True)
snow, oak, ivory, soot, brass = 'edf4fa', '503429', 'e3cfaa', '282522', 'ce9c51'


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
    for i in range(-10,11):
        block(i*.48,-5.24,height-.19,.17,.2,.27,trim)
    for s in (-1,1):
        for x in (3.85,4.88):
            block(x*s,-5.21,height/2,.22,.22,height,trim)
            block(x*s,-5.23,height-.43,.37,.29,.16,brass)
        block(4.36*s,-5.19,height*.43,.42,.12,.42,brass,m.pi/4)
    if style != 1:
        for i, width in enumerate([[6,4,2.5],[],[3.4],[5,3]][style]):
            z = height+.32+i*.36
            block(0,-5,z,width,.46,.43,siding)
            block(0,-5,z+.21,width+.14,.54,.12,snow)
    if style == 2:
        z = height+.3
        disk(-5.32,z,.83,soot)
        disk(-5.38,z,.75,brass)
        disk(-5.44,z,.65,ivory)
        for j in range(12):
            t = m.pi*j/6
            block(.54*m.sin(t),-5.5,z+.54*m.cos(t),.046,.04,.14,soot,t)
        block(-.14,-5.52,z+.09,.06,.05,.38,soot,-1)
        block(.16,-5.53,z+.16,.055,.05,.48,soot,.78)
    chimney(3)


for name, tint, trim in [('Bank','814e3f',ivory), ('Barber','39655e',ivory),
                         ('Exchange','314354','c6ac82'), ('Post','794037','dabf95'),
                         ('Barn','894639','d9bea1'), ('Cabin','876146','422d24')]:
    bm = bmesh.new()
    color = bm.faces.layers.int.new('paint')
    # Store RGB as a packed integer on each flat face.
    if name in ('Barn','Cabin'):
        lodge(2.55 if name == 'Barn' else 1.85, tint, trim)
    else:
        storefront(['Bank','Barber','Exchange','Post'].index(name), tint, trim)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    colors = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    values = mesh.attributes['paint'].data
    for face in mesh.polygons:
        rgb = values[face.index].value
        for k in face.loop_indices:
            colors.data[k].color_srgb = (*[((rgb >> n) & 255)/255 for n in (16,8,0)],1)
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))

bpy.ops.export_scene.gltf(filepath=str(Path('public/models/heritage.glb').resolve()),
    export_materials='NONE', export_vertex_color='ACTIVE', export_active_vertex_color_when_no_material=True)
