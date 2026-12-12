"""
The player's rifle: "AKM | Free Lowpoly" by Vlasov Daniil (CC BY 4.0), fitted to the game.
  blender --background --factory-startup --python scripts/blender/akm.py -- <unpacked download folder>

Turns it to point along +X, sizes it to the rifle it replaces (so scopes still fit), drops the sling (it would hang
across the view), shrinks the textures to 1k and adds the pt_* points Weapon.tsx reads. 'mag' stays a separate node,
so reloads pull the real magazine out. Writes public/models/rifle.glb.
"""
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

GAME = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
SOURCE = sys.argv[sys.argv.index('--') + 1]
# the length and the bore height of the rifle this replaces
STOCK_X, MUZZLE_X, BORE_Z = -0.612, 0.627, 0.03
BORE_AT_IMPORT = 0.087
TEXTURE_PX = 1024

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=os.path.join(SOURCE, 'source', 'AK.fbx'))
meshes = [o for o in bpy.data.objects if o.type == 'MESH' and o.name != 'Bend']
for o in meshes:
    world = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = world
for o in list(bpy.data.objects):
    if o not in meshes:
        bpy.data.objects.remove(o, do_unlink=True)


def bounds(ob):
    cs = [ob.matrix_world @ Vector(c) for c in ob.bound_box]
    return Vector([min(c[i] for c in cs) for i in range(3)]), Vector([max(c[i] for c in cs) for i in range(3)])


turn = Matrix.Rotation(-math.pi / 2, 4, 'Z')  # the muzzle comes in along +Y
for o in meshes:
    o.matrix_world = turn @ o.matrix_world
bpy.context.view_layer.update()
lo, hi = bounds(bpy.data.objects['AK'])
fit = (Matrix.Translation((STOCK_X, 0, BORE_Z - BORE_AT_IMPORT))
       @ Matrix.Scale((MUZZLE_X - STOCK_X) / (hi.x - lo.x), 4)
       @ Matrix.Translation((-lo.x, -(lo.y + hi.y) / 2, 0)))
for o in meshes:
    o.matrix_world = fit @ o.matrix_world
bpy.context.view_layer.update()
for o in meshes:
    o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]
# every node at the origin: Weapon.tsx moves 'mag' from where it sits
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)


def texture(kind, colour=False):
    image = bpy.data.images.load(os.path.join(SOURCE, 'textures', f'AK_tex_AK_mat_{kind}.png'))
    # the colour space first: changing it afterwards reloads the full-size file
    if not colour:
        image.colorspace_settings.name = 'Non-Color'
    size = TEXTURE_PX if kind in ('BaseColor', 'Normal') else TEXTURE_PX // 2
    image.scale(size, size)
    image.pack()
    return image


mat = bpy.data.materials['AK_mat']
mat.use_nodes = True
tree = mat.node_tree
tree.nodes.clear()
out = tree.nodes.new('ShaderNodeOutputMaterial')
bsdf = tree.nodes.new('ShaderNodeBsdfPrincipled')
tree.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
for socket, kind in (('Base Color', 'BaseColor'), ('Metallic', 'Metallic'), ('Roughness', 'Roughness'), ('Normal', 'Normal')):
    node = tree.nodes.new('ShaderNodeTexImage')
    node.image = texture(kind, colour=kind == 'BaseColor')
    if kind == 'Normal':
        bump = tree.nodes.new('ShaderNodeNormalMap')
        tree.links.new(node.outputs['Color'], bump.inputs['Color'])
        tree.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    else:
        tree.links.new(node.outputs['Color'], bsdf.inputs[socket])

# where the hands, the muzzle flash and the eye go (metres, after the fit)
for name, at in (('grip', (-0.218, 0, -0.077)), ('support', (0.17, 0, -0.016)), ('muzzle', (MUZZLE_X, 0, BORE_Z)), ('sight', (0.0, 0, 0.093))):
    empty = bpy.data.objects.new(f'pt_{name}', None)
    empty.location = at
    bpy.context.scene.collection.objects.link(empty)

bpy.ops.export_scene.gltf(filepath=os.path.join(GAME, 'public', 'models', 'rifle.glb'), export_format='GLB',
                          export_image_format='JPEG', export_image_quality=85, export_yup=True)
print('DONE', sum(len(o.data.loop_triangles) or len(o.data.polygons) for o in meshes))
