"""First-person hands (original model by the project owner) -> public/models/hands.glb.

Usage: blender --background --factory-startup --disable-autoexec --python scripts/blender/hands.py -- WinterHands.blend out.glb
Lengthens each sleeve past the elbow (so its end stays off screen) and shrinks the textures.
"""
import sys

import bmesh
import bpy

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
bpy.ops.wm.open_mainfile(filepath=src, load_ui=False, use_scripts=False)

SHIFT = 0.22   # metres the extra length reaches behind the model's own elbow end
CUT = -0.07    # the copy keeps only what is behind this (no second wrist cuff)
for side in ('L', 'R'):
    ob = bpy.data.objects[f'Snow sleeve.{side}']
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    ret = bmesh.ops.duplicate(bm, geom=list(bm.verts) + list(bm.edges) + list(bm.faces))
    copy = [g for g in ret['geom'] if isinstance(g, bmesh.types.BMVert)]
    front = [v for v in copy if v.co.y > CUT]
    for v in copy:
        v.co.y -= SHIFT
    bmesh.ops.delete(bm, geom=front, context='VERTS')
    bm.to_mesh(ob.data)
    bm.free()

for img in bpy.data.images:
    if img.size[0] > 1024:
        img.scale(1024, 1024)
        img.pack()
    print('image', img.name, list(img.size))

for o in bpy.data.objects:
    o.select_set(o.type in {'MESH', 'ARMATURE'})
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_image_format='JPEG',
                          export_jpeg_quality=82, export_animations=True, export_yup=True)
