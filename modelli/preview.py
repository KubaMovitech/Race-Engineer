"""Anteprima in Blender Cycles dei pezzi in lavorazione: python preview.py modulo cartella [viste]"""
import sys, importlib, time, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from carlib import *


def look(cam, tgt):
    from mathutils import Vector
    d = Vector(tgt) - Vector(cam)
    return d.to_track_quat('-Z', 'Y')


VIEWS = {'tq': ((5.6, 1.75, 5.6), 38), 'side': ((9.5, .75, 0), 33), 'front': ((0, .95, 9.5), 14.5), 'tail': ((4.4, 1.9, -6.2), 38), 'top': ((.01, 9.8, 0), 33), 'nose': ((1.9, 1.9, 6.0), 26), 'flank': ((6.0, 1.3, 1.5), 34)}


def setup(res=(960, 480), spp=24):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = spp
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.view_settings.view_transform = 'AgX'
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.16, .175, .20, 1)
    # rete glTF (Y su) -> Blender (Z su)
    root = bpy.data.objects.new('root', None)
    root.rotation_euler = (np.pi / 2, 0, 0)
    bpy.context.collection.objects.link(root)

    def area(loc, size, sy, e, tgt=(0, 0, 0)):
        l = bpy.data.lights.new('a', 'AREA')
        l.shape = 'RECTANGLE'
        l.size, l.size_y, l.energy = size, sy, e
        o = bpy.data.objects.new('a', l)
        o.location = loc
        o.rotation_euler = look(loc, tgt).to_euler()
        bpy.context.collection.objects.link(o)
    area((0, 0, 4.5), 1.2, 7, 260)
    area((4.5, -1, 3), 1.0, 6, 200)
    area((-4.5, 1, 3), 1.0, 6, 140)
    area((0, -6, 2.5), 5, .8, 160)
    me = bpy.data.meshes.new('floor')
    me.from_pydata([(-30, -30, 0), (30, -30, 0), (30, 30, 0), (-30, 30, 0)], [], [(0, 1, 2, 3)])
    fl = bpy.data.objects.new('floor', me)
    m = bpy.data.materials.new('floor')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (.035, .038, .045, 1)
    b.inputs['Roughness'].default_value = .45
    me.materials.append(m)
    bpy.context.collection.objects.link(fl)
    return root


def shoot(path, view, res=None):
    import bpy
    loc, fov = VIEWS[view] if isinstance(view, str) else view
    c = bpy.data.cameras.new('c')
    c.sensor_width = 36
    c.lens = 18 / np.tan(np.radians(fov) / 2)
    o = bpy.data.objects.new('c', c)
    x, y, z = loc
    o.location = (x, -z, y)
    tgt = (0, 0, .48) if view != 'top' else (0, 0, 0)
    o.rotation_euler = look(o.location, tgt).to_euler()
    if view == 'top':
        o.rotation_euler = (0, 0, np.pi / 2)
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o
    if res:
        bpy.context.scene.render.resolution_x, bpy.context.scene.render.resolution_y = res
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)


def add_mesh(p, mats, root, name='m'):
    import bpy
    me = bpy.data.meshes.new(name)
    me.from_pydata(p['P'].tolist(), [], p['F'].tolist())
    ids = list(dict.fromkeys(p['M'].tolist()))
    for i in ids:
        me.materials.append(mats[i])
    lut = {i: k for k, i in enumerate(ids)}
    me.polygons.foreach_set('material_index', np.array([lut[i] for i in p['M'].tolist()], np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(p['F']), bool))
    me.update()
    me.normals_split_custom_set_from_vertices(p['N'].tolist())
    ob = bpy.data.objects.new(name, me)
    ob.parent = root
    bpy.context.collection.objects.link(ob)
    return ob


if __name__ == '__main__':
    import bpy
    mod = importlib.import_module(sys.argv[1])
    out = sys.argv[2]
    vs = sys.argv[3].split(',') if len(sys.argv) > 3 else ['tq', 'side']
    h = float(sys.argv[4]) if len(sys.argv) > 4 else .010
    t0 = time.time()
    V, F = polygonize(mod.body, mod.BOUNDS, h)
    print('mc', len(F), round(time.time() - t0, 1))
    V = project(mod.body, V, 2, h * .6)
    p = Skin(mod.body, V, F, 0).part()
    print('proj', round(time.time() - t0, 1))
    root = setup()
    m = bpy.data.materials.new('clay')
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (.42, .05, .06, 1)
    b.inputs['Roughness'].default_value = .28
    add_mesh(p, {0: m}, root)
    add_mesh(mirror(p), {0: m}, root)
    k = bpy.data.materials.new('k')
    k.use_nodes = True
    k.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.02, .02, .02, 1)
    for s in (-1, 1):
        for z, r, w, x in ((mod.AX, mod.RF, mod.WF, mod.TRF), (-mod.AX, mod.RR, mod.WR, mod.TRR)):
            t = lathe([(-.5 * w, .24), (-.5 * w, r * .97), (-.45 * w, r), (.45 * w, r), (.5 * w, r * .97), (.5 * w, .24), (.35 * w, .22), (.35 * w, .001)], 0)
            add_mesh(move(t, None, (s * x, r, z)), {0: k}, root)
    os.makedirs(out, exist_ok=True)
    for v in vs:
        shoot(f'{out}/{sys.argv[1]}-{v}.png', v)
        print(v, round(time.time() - t0, 1))
