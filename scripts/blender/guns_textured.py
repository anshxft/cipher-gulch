"""
Fits the downloaded textured guns (CC BY 4.0, see public/ASSET_CREDITS.md) to the game.
  blender --background --factory-startup --python scripts/blender/guns_textured.py -- <downloads> <out> [--only a,b] [--preview DIR]

<downloads> holds one unpacked glTF folder per model; <out> is normally public/models.

Each model is turned to point along +X and sized to the gun it replaces (same length and bore height, so hands,
scopes, muzzle flash and the bots' grip keep working). Display extras are dropped, textures shrunk, and the named
nodes Weapon.tsx moves ('mag', 'break') and reads (pt_*) are rebuilt.
"""
import math
import os
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

ARGS = sys.argv[sys.argv.index('--') + 1:]
SOURCE, OUT = ARGS[0], ARGS[1]
ONLY = ARGS[ARGS.index('--only') + 1].split(',') if '--only' in ARGS else None
PREVIEW = ARGS[ARGS.index('--preview') + 1] if '--preview' in ARGS else None

# turn: degrees about Z that put the muzzle on +X.  span: (stock x, muzzle x) in metres.  bore: height of the barrel.
# keep / drop: object name prefixes.  px: colour texture size.
GUNS = {
    'revolver': dict(src='revolver_navy_colt_1851_silver', turn=180, span=(-0.078, 0.202), bore=0.026, px=1024),
    'sniper': dict(src='low_poly_mosin_sniper', turn=-90, span=(-0.66, 0.692), bore=0.045, px=512),
    'shotgun': dict(src='remington_870_shotgun', turn=0, span=(-0.515, 0.603), bore=0.016, px=1024),
    'm4': dict(src='classic_m4', turn=90, span=(-0.382, 0.572), bore=0.046, px=1024, drop=('Scope', 'Sling'),
               mag=('Magazine',)),
    'tommy': dict(src='thompson_submachine_gun', turn=-90, span=(-0.408, 0.42), bore=0.028, px=1024),
    'smg': dict(src='mp5_submachinegun', turn=90, pitch=9.7, span=(-0.395, 0.376), bore=0.042, px=1024, keep=('Object_9',)),
    'lmg': dict(src='pkm_machine_gun', turn=90, span=(-0.55, 0.65), bore=0.022, px=1024,
                mag=('box', 'bullet', 'iron')),
    'lever': dict(src='winchester_model_1873', turn=0, span=(-0.452, 0.574), bore=0.02, px=1024),
    'double': dict(src='double_barrel_shotgun', turn=0, span=(-0.44, 0.562), bore=0.0, px=1024,
                   brk=('barrel', 'chambers', 'forearm')),
    'mauser': dict(src='mauser_gun_c96', turn=-90, span=(-0.085, 0.206), bore=0.029, px=512,
                   drop=('Holster', 'Bullet')),
    'heavypistol': dict(src='desert_eagle', turn=90, span=(-0.096, 0.136), bore=0.038, px=512,
                        drop=('Bullet_', 'BulletCase'), mag=('Magazine', 'BaseInside')),
    'knife': dict(src='fighting_ka-bar_knifes', turn=None, span=(-0.15, 0.255), bore=0.0, px=512, keep=('Object_4',)),
}

# where the hands, the muzzle flash and the eye go (x along the barrel, z up), read off the fitted side views
POINTS = {
    'revolver': dict(grip=(-0.055, -0.028), support=(-0.06, -0.046), muzzle=(0.202, 0.026), sight=(0.0, 0.042)),
    'sniper': dict(grip=(-0.27, -0.025), support=(0.2, -0.004), muzzle=(0.692, 0.045), sight=(0.0, 0.088)),
    'shotgun': dict(grip=(-0.14, -0.055), support=(0.28, -0.046), muzzle=(0.603, 0.016), sight=(0.0, 0.055)),
    'm4': dict(grip=(-0.06, -0.065), support=(0.27, -0.004), muzzle=(0.572, 0.046), sight=(0.0, 0.1)),
    'tommy': dict(grip=(-0.072, -0.06), support=(0.18, -0.045), muzzle=(0.422, 0.028), sight=(0.0, 0.068)),
    'smg': dict(grip=(-0.1, -0.08), support=(0.21, 0.0), muzzle=(0.376, 0.042), sight=(0.0, 0.104)),
    'lmg': dict(grip=(-0.21, -0.07), support=(0.17, -0.025), muzzle=(0.652, 0.022), sight=(0.0, 0.088)),
    'lever': dict(grip=(-0.15, -0.04), support=(0.2, -0.024), muzzle=(0.575, 0.02), sight=(0.0, 0.05)),
    'double': dict(grip=(-0.1, -0.045), support=(0.2, -0.034), muzzle=(0.56, 0.0), sight=(0.0, 0.034)),
    'mauser': dict(grip=(-0.06, -0.044), support=(-0.062, -0.062), muzzle=(0.208, 0.029), sight=(0.0, 0.054)),
    'heavypistol': dict(grip=(-0.062, -0.042), support=(-0.064, -0.06), muzzle=(0.136, 0.038), sight=(0.0, 0.062)),
    'knife': dict(grip=(-0.07, -0.004)),
}
# hinge of the moving 'break' node
HINGE = {'double': (0.05, -0.025), 'lever': (-0.07, -0.025)}
# the knife lies flat in its file: blade -Y to +X, its width (+X) to up
KNIFE_TURN = Matrix(((0, -1, 0, 0), (0, 0, -1, 0), (1, 0, 0, 0), (0, 0, 0, 1)))


def load(cfg):
    """The gun's meshes alone, with transforms and skin baked into the vertices."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=os.path.join(SOURCE, cfg['src'], 'scene.gltf'))
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    meshes = []
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        # the part's own name is on the parent node the exporter made for it
        label = o.parent.name if o.parent and 'keep' not in cfg else o.name
        if 'keep' in cfg and not o.name.startswith(cfg['keep']):
            continue
        if any(label.startswith(p) or o.name.startswith(p) for p in cfg.get('drop', ())):
            continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(deps), depsgraph=deps)
        me.transform(o.matrix_world)
        meshes.append((label, me))
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    out = []
    for label, me in meshes:
        ob = bpy.data.objects.new(label, me)
        bpy.context.scene.collection.objects.link(ob)
        out.append(ob)
    return out


def extent(obs):
    cs = [v.co for o in obs for v in o.data.vertices]
    return Vector([min(c[i] for c in cs) for i in range(3)]), Vector([max(c[i] for c in cs) for i in range(3)])


def fit(name, obs, cfg):
    turn = KNIFE_TURN if cfg['turn'] is None else Matrix.Rotation(math.radians(cfg['turn']), 4, 'Z')
    for o in obs:
        o.data.transform(turn)
    # some files hold the gun at an angle: 'pitch' levels the barrel
    for o in obs:
        o.data.transform(Matrix.Rotation(math.radians(cfg.get('pitch', 0)), 4, 'Y'))
    lo, hi = extent(obs)
    x0, x1 = cfg['span']
    scale = (x1 - x0) / (hi.x - lo.x)
    # the bore: middle of whatever reaches the last 2% of the length (a knife is centred on its height instead)
    tip = [v.co.z for o in obs for v in o.data.vertices if v.co.x > hi.x - 0.02 * (hi.x - lo.x)]
    bore = (lo.z + hi.z) / 2 if name == 'knife' else (min(tip) + max(tip)) / 2
    m = (Matrix.Translation((x0, 0, cfg['bore'])) @ Matrix.Scale(scale, 4)
         @ Matrix.Translation((-lo.x, -(lo.y + hi.y) / 2, -bore)))
    for o in obs:
        o.data.transform(m)


def join(obs, name):
    for o in bpy.data.objects:
        o.select_set(False)
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1:
        bpy.ops.object.join()
    obs[0].name = name
    return obs[0]


def islands(ob):
    """Connected pieces of a mesh as (face indices, low corner, high corner)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    # models split vertices along UV seams: join pieces that touch
    weld = {}
    for v in bm.verts:
        weld.setdefault(tuple(round(c, 4) for c in v.co), []).append(v)
    seen, out = set(), []
    for f in bm.faces:
        if f.index in seen:
            continue
        stack, faces, cs = [f], [], []
        seen.add(f.index)
        while stack:
            g = stack.pop()
            faces.append(g.index)
            for v in g.verts:
                cs.append(v.co.copy())
                for w in weld[tuple(round(c, 4) for c in v.co)]:
                    for h in w.link_faces:
                        if h.index not in seen:
                            seen.add(h.index)
                            stack.append(h)
        out.append((faces, [min(c[i] for c in cs) for i in range(3)], [max(c[i] for c in cs) for i in range(3)]))
    bm.free()
    return out


def split(ob, faces, name):
    """Moves those faces of ob into a new object."""
    for o in bpy.data.objects:
        o.select_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    pick = set(faces)
    for v in ob.data.vertices:
        v.select = False
    for e in ob.data.edges:
        e.select = False
    for p in ob.data.polygons:
        p.select = p.index in pick
    bpy.context.tool_settings.mesh_select_mode = (False, False, True)
    before = set(bpy.data.objects)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.separate(type='SELECTED')
    bpy.ops.object.mode_set(mode='OBJECT')
    new = (set(bpy.data.objects) - before).pop()
    new.name = name
    return new


# single-mesh guns: which connected pieces are the part that moves (fitted metres)
PIECES = {
    # the drum: everything round it, below the receiver and between the two grips
    'tommy': ('mag', lambda lo, hi: lo[0] > 0.035 and hi[0] < 0.09 and hi[2] < 0.035),
    'smg': ('mag', lambda lo, hi: lo[0] > -0.02 and hi[0] < 0.2 and hi[2] < 0.035 and lo[2] < -0.07),
    # the finger lever: the loop under the receiver
    'lever': ('break', lambda lo, hi: lo[0] > -0.24 and hi[0] < -0.03 and hi[2] < -0.015),
}


def shrink(px):
    for image in bpy.data.images:
        if not image.size[0]:
            continue
        colour = 'basecolor' in image.name.lower() or 'diffuse' in image.name.lower()
        limit = px if colour else 512
        if max(image.size) > limit:
            image.scale(limit, limit)
            image.pack()


def empty(name, x, z):
    e = bpy.data.objects.new(name, None)
    e.location = (x, 0, z)
    bpy.context.scene.collection.objects.link(e)
    return e


def origin_at(ob, x, z):
    at = Vector((x, 0, z))
    ob.data.transform(Matrix.Translation(-at))
    ob.location = at


def preview(name):
    """Side view with the hand points marked: red grip, green support, yellow muzzle, blue sight."""
    scene = bpy.context.scene
    zs = [(o.matrix_world @ v.co).z for o in scene.collection.objects if o.type == 'MESH' for v in o.data.vertices]
    cam = bpy.data.cameras.new('c')
    cam.type = 'ORTHO'
    span = GUNS[name]['span']
    cam.ortho_scale = max((span[1] - span[0]) * 1.1, (max(zs) - min(zs)) * 2.5)
    co = bpy.data.objects.new('c', cam)
    scene.collection.objects.link(co)
    scene.camera = co
    co.location = ((span[0] + span[1]) / 2, -5, (min(zs) + max(zs)) / 2)
    co.rotation_euler = (math.pi / 2, 0, 0)
    colours = dict(grip=(1, 0, 0), support=(0, 1, 0), muzzle=(1, 1, 0), sight=(0, 0.6, 1))
    for key, (x, z) in POINTS[name].items():
        r = cam.ortho_scale * 0.008
        bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=(x, -1, z))
        mat = bpy.data.materials.new(key)
        mat.use_nodes = True
        tree = mat.node_tree
        tree.nodes.clear()
        out = tree.nodes.new('ShaderNodeOutputMaterial')
        glow = tree.nodes.new('ShaderNodeEmission')
        glow.inputs['Color'].default_value = (*colours[key], 1)
        tree.links.new(glow.outputs['Emission'], out.inputs['Surface'])
        bpy.context.object.data.materials.append(mat)
    world = bpy.data.worlds.new('w')
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.35, 0.45, 0.6, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.6
    engines = [i.identifier for i in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items]
    scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in engines else 'BLENDER_EEVEE_NEXT'
    scene.view_settings.view_transform = 'Standard'
    sun = bpy.data.lights.new('s', 'SUN')
    sun.energy = 3
    so = bpy.data.objects.new('s', sun)
    so.rotation_euler = (math.radians(50), 0, math.radians(20))
    scene.collection.objects.link(so)
    scene.render.resolution_x, scene.render.resolution_y = 1000, 440
    scene.render.filepath = os.path.join(PREVIEW, name + '.png')
    bpy.ops.render.render(write_still=True)


for name, cfg in GUNS.items():
    if ONLY and name not in ONLY:
        continue
    obs = load(cfg)
    fit(name, obs, cfg)
    mags = [o for o in obs if o.name.startswith(cfg.get('mag', ('\0',)))]
    brks = [o for o in obs if o.name.startswith(cfg.get('brk', ('\0',)))]
    body = [o for o in obs if o not in mags and o not in brks]
    main = join(body, name)
    mag = join(mags, 'mag') if mags else None
    brk = join(brks, 'break') if brks else None
    if name in PIECES:
        part, wanted = PIECES[name]
        found = islands(main)
        picked = [f for faces, lo, hi in found if wanted(lo, hi) for f in faces]
        if '--islands' in ARGS:
            for faces, lo, hi in sorted(found, key=lambda i: -len(i[0]))[:24]:
                print('ISLAND', len(faces), [round(v, 3) for v in lo], [round(v, 3) for v in hi])
        print('PIECES', name, len(found), 'picked faces', len(picked), 'of', len(main.data.polygons))
        if picked and len(picked) < len(main.data.polygons):
            moved = split(main, picked, part)
            mag, brk = (moved, brk) if part == 'mag' else (mag, moved)
    if brk:
        origin_at(brk, *HINGE[name])
    for key, (x, z) in POINTS[name].items():
        empty(f'pt_{key}', x, z)
    shrink(cfg['px'])
    lo, hi = extent([main])
    print('GUN', name, 'x', round(lo.x, 3), round(hi.x, 3), 'z', round(lo.z, 3), round(hi.z, 3), 'mag', bool(mag), 'break', bool(brk))
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name + '.glb'), export_format='GLB',
                              export_image_format='JPEG', export_image_quality=85, export_yup=True)
    if PREVIEW:
        preview(name)
