"""python build.py f499|p992 [--fast] [--out cartella] [--shots viste]
Costruisce la vettura, calcola l'occlusione e scrive GLB, .blend e asset compatto per l'app."""
import sys, os, time, importlib, argparse, warnings
warnings.filterwarnings('ignore')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from common import *
a = argparse.ArgumentParser()
a.add_argument('car'); a.add_argument('--fast', action='store_true'); a.add_argument('--out', default='.'); a.add_argument('--shots', default=''); a.add_argument('--final', action='store_true')
a = a.parse_args()
t0 = time.time()
say = lambda *k: print(*k, round(time.time() - t0, 1), 's', flush=True)
mod = importlib.import_module(a.car)
car = mod.build(.010, 14000, 24000) if a.fast else mod.build()
say('geometria', {k: len(car[k]['F']) for k in PARTS}, 'triangoli', tris(car))
car = bake(car)
say('occlusione')
os.makedirs(a.out, exist_ok=True)
if a.shots:
    import preview, bpy
    root = preview.setup((960, 480), 20)
    scene(car, mod.META['title'], root)
    for v in a.shots.split(','):
        preview.shoot(f'{a.out}/{a.car}-{v}.png', v)
        say(v)
if not a.final:
    import pickle
    pickle.dump(car, open(f'{a.out}/{a.car}.pkl', 'wb'))
else:
    from export import write_glb
    name = {"f499": "Ferrari-499P", "p992": "Porsche-911-GT3-R-992", "proto": "Prototipo-generico"}[a.car]
    app = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'cars')
    os.makedirs(app, exist_ok=True)
    say('asset app', pack(car, os.path.join(app, a.car + '.b64'), mod.META))
    say('GLB', write_glb(f'{a.out}/{name}.glb', car, mod.META))
    import preview, bpy
    if not a.shots:
        scene(car, mod.META['title'], preview.setup((1920, 1080), 64))
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f'{a.out}/{name}.blend'), compress=True)
    say('Blender')
