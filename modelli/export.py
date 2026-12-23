"""Scrittura GLB: nodi Body, Wheel_FL/FR/RL/RR e Brake_* con perno al centro del mozzo, materiali PBR.
Metri, Y in alto, muso verso +Z, lato sinistro della vettura su +X (convenzione glTF).
Le ruote toccano il suolo in y = 0: nessuno scostamento da togliere quando si sostituisce l'assetto neutro."""
import json, struct
import numpy as np
from common import PARTS, srgb, strip_sort, order
from carlib import join, mirror


def write_glb(path, car, meta):
    bin_, views, acc, meshes, nodes = bytearray(), [], [], [], []

    def view(b, target, stride=None):
        while len(bin_) % 4:
            bin_.append(0)
        v = dict(buffer=0, byteOffset=len(bin_), byteLength=len(b), target=target)
        if stride:
            v['byteStride'] = stride
        bin_.extend(b)
        views.append(v)
        return len(views) - 1

    ids = sorted(car['mats'])

    def mesh(name, p, a):
        """posizioni int16 e normali int8 normalizzate (KHR_mesh_quantization), un blocco vertici per materiale"""
        c = (p['P'].min(0) + p['P'].max(0)) / 2
        r = float(np.abs(p['P'] - c).max())
        pr = []
        for m in ids:
            f = p['F'][p['M'] == m]
            if not len(f):
                continue
            f = f[strip_sort(f, p['P'])]
            seq, f = order(f, len(p['P']))
            q = np.round((p['P'][seq] - c) / r * 32767).astype('<i2')
            n = np.round(p['N'][seq] * 127).astype('i1')
            # occlusione attenuata nel colore: visibile in qualunque visualizzatore senza annerire la vernice
            k = np.round((.30 + .70 * a[seq]) * 255).astype('u1')
            V = np.zeros(len(seq), dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('c', 'u1', 4)])
            V['p'][:, :3], V['n'][:, :3] = q, n
            V['c'][:, :3], V['c'][:, 3] = k[:, None], 255
            bv = view(V.tobytes(), 34962, 16)
            at = {}
            for key, off, ct, ty, nz in (('POSITION', 0, 5122, 'VEC3', 1), ('NORMAL', 8, 5120, 'VEC3', 1), ('COLOR_0', 12, 5121, 'VEC4', 1)):
                d = dict(bufferView=bv, byteOffset=off, componentType=ct, normalized=True, count=len(seq), type=ty)
                if key == 'POSITION':
                    d['min'], d['max'] = [int(v) for v in q.min(0)], [int(v) for v in q.max(0)]
                at[key] = len(acc)
                acc.append(d)
            big = len(seq) > 65535
            iv = view(f.ravel().astype('<u4' if big else '<u2').tobytes(), 34963)
            pr.append(dict(attributes=at, indices=len(acc), material=ids.index(m)))
            acc.append(dict(bufferView=iv, componentType=5125 if big else 5123, count=f.size, type='SCALAR'))
        meshes.append(dict(name=name, primitives=pr))
        return dict(mesh=len(meshes) - 1, translation=[float(v) for v in c], scale=[r] * 3)

    def node(name, p, a, t=None):
        """il nodo esterno porta il nome e il perno; quello interno solo la scala della quantizzazione"""
        nodes.append(dict(name=name + '_mesh', **mesh(name, p, a)))
        n = dict(name=name, children=[len(nodes) - 1])
        if t is not None:
            n['translation'] = [float(v) for v in t]
        nodes.append(n)
        return len(nodes) - 1

    h, c = car['half'], car['centre']
    top = [node('Body', join(h, mirror(h), c), np.concatenate([h['A'], h['A'], c['A']]))]
    for k, hub in (('F', car['hubF']), ('R', car['hubR'])):
        for side, s in (('L', 1), ('R', -1)):
            for q, nm in (('wheel', 'Wheel_'), ('brake', 'Brake_')):
                p = car[q + k]
                top.append(node(nm + k + side, p if s > 0 else mirror(p), p['A'], (s * hub[0], hub[1], hub[2])))
    nodes.append(dict(name=meta['title'], children=top))
    mats, used = [], {'KHR_mesh_quantization'}
    for i in ids:
        n, col, me, ro, coat, li = car['mats'][i]
        m = dict(name=n, pbrMetallicRoughness=dict(baseColorFactor=[*[float(v) for v in srgb(col)], 1], metallicFactor=me, roughnessFactor=ro))
        if coat:
            m['extensions'] = {'KHR_materials_clearcoat': dict(clearcoatFactor=coat, clearcoatRoughnessFactor=.05)}
            used.add('KHR_materials_clearcoat')
        if li:
            m['emissiveFactor'] = [float(v) for v in srgb(col)]
        mats.append(m)
    ex = {k: meta[k] for k in ('wb', 'trackF', 'trackR', 'rF', 'rR', 'wF', 'wR')}
    g = dict(asset=dict(version='2.0', generator='modelli/build.py - Data Engineer', extras=dict(nota='Geometria originale per la visualizzazione, non CAD', quote_m=ex)),
             scene=0, scenes=[dict(name=meta['title'], nodes=[len(nodes) - 1])], nodes=nodes, meshes=meshes, materials=mats, accessors=acc, bufferViews=views,
             buffers=[dict(byteLength=len(bin_))], extensionsUsed=sorted(used), extensionsRequired=['KHR_mesh_quantization'])
    while len(bin_) % 4:
        bin_.append(0)
    g['buffers'][0]['byteLength'] = len(bin_)
    js = json.dumps(g, ensure_ascii=False, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(bin_)))
        f.write(struct.pack('<II', len(js), 0x4E4F534A) + js)
        f.write(struct.pack('<II', len(bin_), 0x004E4942) + bytes(bin_))
    return 28 + len(js) + len(bin_)
