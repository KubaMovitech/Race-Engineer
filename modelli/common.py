"""Materiali, ruote, assemblaggio, occlusione, esportazione (GLB, .blend, asset compatto per l'app)."""
import json, os, struct, zlib, base64
import numpy as np
from carlib import *

PAINT, GOLD, CARBON, BLACK, GLASS, ALU, GRAPH, RUBBER, TREAD, RIM, LEDW, LEDR, LENS, GRILLE, MIRROR, CALIPER, GAP, MARK = range(18)
#            nome             colore sRGB  metallo rugosità  vernice(coat) luce
MATS = {
    PAINT:   ('Vernice',      '#b0141c', .0, .34, 1, 0),
    GOLD:    ('Oro',          '#e9b55c', .85, .26, 1, 0),
    CARBON:  ('Carbonio',     '#17191d', .0, .46, .5, 0),
    BLACK:   ('Nero opaco',   '#090a0c', .0, .72, 0, 0),
    GLASS:   ('Vetro',        '#0b1016', .0, .06, 1, 0),
    ALU:     ('Alluminio',    '#b9bec4', .95, .30, 0, 0),
    GRAPH:   ('Grafite',      '#2a2d33', .55, .38, 0, 0),
    RUBBER:  ('Gomma',        '#131416', .0, .78, 0, 0),
    TREAD:   ('Battistrada',  '#1a1b1d', .0, .86, 0, 0),
    RIM:     ('Cerchio',      '#4a4e55', .75, .36, .4, 0),
    LEDW:    ('LED bianco',   '#f2f8ff', .0, .20, 0, 1),
    LEDR:    ('LED rosso',    '#ff2230', .0, .25, 0, 1),
    LENS:    ('Vano faro',    '#0c0e12', .0, .24, 0, 0),
    GRILLE:  ('Griglia',      '#101215', .20, .55, 0, 0),
    MIRROR:  ('Specchio',     '#aab4be', 1.0, .05, 0, 0),
    CALIPER: ('Pinza',        '#c9973f', .60, .34, 1, 0),
    GAP:     ('Fuga',         '#050506', .0, .85, 0, 0),
    MARK:    ('Filetto gomma', '#c8ccd2', .0, .60, 0, 0),
}


def srgb(h):
    c = np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(c < .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


# ---------------------------------------------------------------- ruote: mozzo nell'origine, faccia esterna verso +x
def wheel(R, W, spokes=10, style='twin', hub=ALU):
    h, rr = W / 2, .2285  # cerchio da 18"
    P = []
    tyre = [(-h * .84, rr + .006), (-h * .95, rr + .018), (-h * 1.0, (rr + R) / 2), (-h * .97, R - .034), (-h * .90, R - .012)]
    P.append(lathe(tyre, RUBBER, 72))
    P.append(lathe([(-h * .90, R - .012), (-h * .80, R - .0025), (-h * .5, R), (-h / 3, R), (0, R), (h / 3, R), (h * .5, R), (h * .80, R - .0025), (h * .90, R - .012)], TREAD, 72))
    P.append(lathe([(h * .90, R - .012), (h * .97, R - .034), (h * .992, R - .056)], RUBBER, 72))
    P.append(lathe([(h * .992, R - .056), (h * 1.0, R - .066)], MARK, 72))
    P.append(lathe([(h * 1.0, R - .066), (h * 1.0, (rr + R) / 2 - .012), (h * .95, rr + .018), (h * .84, rr + .006)], RUBBER, 72))
    # canale e labbro del cerchio
    P.append(lathe([(-h * .86, rr + .008), (-h * .86, rr - .006), (-h * .6, rr - .016), (h * .45, rr - .020), (h * .78, rr - .010), (h * .875, rr - .004),
                    (h * .885, rr + .003), (h * .86, rr + .010)], RIM, 72))
    xo = h * .80

    def spoke(a0, a1, w0, w1, mat=RIM):
        n = 12
        rs = np.linspace(.040, rr - .010, n)
        t = (rs - rs[0]) / (rs[-1] - rs[0])
        ang = a0 + (a1 - a0) * t ** 1.15
        wd = w0 + (w1 - w0) * t
        x = xo - .046 * (1 - t) ** 1.6 - .010 * np.sin(np.pi * t)
        dp = .034 - .012 * t
        sec = np.array([(-.5, -1), (-.5, -.22), (-.34, 0), (.34, 0), (.5, -.22), (.5, -1)])
        S = np.empty((n, len(sec), 3))
        for i in range(n):
            e = np.array([0, np.sin(ang[i]), np.cos(ang[i])])
            o = np.array([0, np.cos(ang[i]), -np.sin(ang[i])])
            for j, (u, v) in enumerate(sec):
                S[i, j] = e * rs[i] + o * u * wd[i] + np.array([x[i] + v * dp[i], 0, 0])
        return fix_dir(grid_surf(S, mat, wrap=True, angle=38, cap=False))
    for i in range(spokes):
        a = 2 * np.pi * i / spokes
        if style == 'twin':  # coppie aperte verso il canale
            for s in (-1, 1):
                P.append(spoke(a + s * .075, a + s * .185, .024, .021))
        else:
            P.append(spoke(a, a, .026, .019))
    # mozzo centrale con dado unico
    P.append(lathe([(xo - .075, .062), (xo - .052, .060), (xo - .040, .050), (xo - .034, .044)], RIM, 40))
    P.append(lathe([(xo - .036, .046), (xo - .020, .040), (xo - .014, .034), (xo - .012, .031)], hub, 32))
    P.append(lathe([(xo - .013, .031), (xo + .004, .026), (xo + .012, .017), (xo + .014, .0005)], GOLD, 32))
    return join(*P)


def brake(R, W, front, disc=.190):
    """disco e pinza: seguono il mozzo ma non girano con il cerchio"""
    h = W / 2
    x = -h * .10
    P = [lathe([(x - .017, .075), (x - .017, disc), (x + .017, disc), (x + .017, .115), (x + .017, .078)], GRAPH, 60),
         lathe([(x + .016, .116), (x + .034, .108), (x + .040, .060), (x + .040, .040)], BLACK, 40),
         lathe([(x + .0175, disc - .010), (x + .0185, disc - .012), (x + .0185, .122), (x + .0175, .120)], ALU, 60)]
    # campanatura delle forature: anello di fessure scure
    for i in range(24):
        a = 2 * np.pi * i / 24
        rr = np.array([.132, .146, .160, .174])
        pts = np.c_[np.full(4, x + .0195), rr * np.sin(a + (rr - .13) * 5), rr * np.cos(a + (rr - .13) * 5)]
        P.append(tube(pts, .0024, BLACK, 5, caps=False, flat=.35, up=(1, 0, 0)))
    a0 = np.radians(180 - 12) if front else np.radians(8)
    n = 11
    an = np.linspace(a0 - .46, a0 + .46, n)
    sec = rounded([(-.040, .124), (.046, .124), (.050, .152), (.050, disc + .010), (.034, disc + .022), (-.034, disc + .022), (-.040, disc + .010)], .008, 3)
    S = np.array([[(x + u, v * np.sin(q), v * np.cos(q)) for u, v in sec] for q in an])
    P.append(fix_dir(grid_surf(S, CALIPER, wrap=True, angle=40, cap=True)))
    return join(*P)


def disc(c, nrm, r, mat, dome=.25, n=16):
    c, nrm = np.array(c, float), np.array(nrm, float)
    nrm /= np.linalg.norm(nrm)
    a = np.cross(nrm, [0, 1., 0] if abs(nrm[1]) < .9 else [1., 0, 0])
    a /= np.linalg.norm(a)
    b = np.cross(nrm, a)
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    rs = np.array([1.0, .82, .45, .02]) * r
    hs = np.array([0, dome * .55, dome * .92, dome]) * r
    P = np.array([[c + a * q * np.cos(u) + b * q * np.sin(u) + nrm * k for u in t] for q, k in zip(rs, hs)])
    p = grid_surf(P, mat, wrap=True, angle=70)
    if (p['N'] @ nrm).mean() < 0:
        p = dict(p, N=-p['N'], F=p['F'][:, ::-1])
    return p


def ribbon(path, nrm, w, t, mat):
    """striscia rettangolare smussata lungo `path`, larga w, spessa t lungo la normale nrm (per punto)"""
    p, k = np.asarray(path, float), np.asarray(nrm, float)
    k = k / np.linalg.norm(k, axis=1, keepdims=True)
    T = np.gradient(p, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    s = np.cross(T, k)
    s /= np.linalg.norm(s, axis=1, keepdims=True)
    w = np.broadcast_to(w, len(p))[:, None]
    sec = [(-.5, -.5), (-.5, .15), (-.34, .5), (.34, .5), (.5, .15), (.5, -.5)]
    S = np.stack([p + s * u * w + k * v * t for u, v in sec], 1)
    return fix_dir(grid_surf(S, mat, wrap=True, angle=38, cap=True))


# ---------------------------------------------------------------- assemblaggio
def seat(R, x, z):
    return dict(hub=(x, R, z))


def bake(car):
    """car: half, centre, wheelF, wheelR, brakeF, brakeR, hubs. Aggiunge A (occlusione 0-1) a ogni pezzo."""
    hF, hR = np.array(car['hubF']), np.array(car['hubR'])
    parts = [car['half'], mirror(car['half']), car['centre']]
    for k, h in (('F', hF), ('R', hR)):
        for q in ('wheel' + k, 'brake' + k):
            w = move(car[q], None, h)
            parts += [w, mirror(w)]
    sc = [(p['P'], p['F']) for p in parts]
    car['half']['A'] = ao(car['half']['P'], car['half']['N'], sc)
    car['centre']['A'] = ao(car['centre']['P'], car['centre']['N'], sc)
    for k, h in (('F', hF), ('R', hR)):
        for q in ('wheel' + k, 'brake' + k):
            car[q]['A'] = ao(car[q]['P'] + h, car[q]['N'], sc)
    return car


def tris(car):
    return 2 * len(car['half']['F']) + len(car['centre']['F']) + 2 * sum(len(car[q]['F']) for q in ('wheelF', 'wheelR', 'brakeF', 'brakeR'))


def oct16(N):
    n = N / np.maximum(np.abs(N).sum(1, keepdims=True), 1e-9)
    xy = n[:, :2].copy()
    s = np.where(xy >= 0, 1, -1)
    neg = n[:, 2] < 0
    xy[neg] = ((1 - np.abs(n[neg][:, [1, 0]])) * s[neg])
    return np.clip(np.round(xy * 32767), -32767, 32767).astype(np.int16)


def order(F, n):
    """riordina i vertici per primo uso: indici vicini, compressione migliore"""
    u, first = np.unique(F.ravel(), return_index=True)
    seq = u[np.argsort(first)]
    lut = np.full(n, -1)
    lut[seq] = np.arange(len(seq))
    return seq, lut[F]


def strip_sort(F, P):
    """triangoli in ordine di Morton: località per la cache e per la compressione"""
    c = P[F].mean(1)
    q = ((c - c.min(0)) / np.maximum(np.ptp(c, axis=0).max(), 1e-9) * 1023).astype(np.int64)

    def sp(v):
        v = (v | v << 16) & 0x030000FF
        v = (v | v << 8) & 0x0300F00F
        v = (v | v << 4) & 0x030C30C3
        return (v | v << 2) & 0x09249249
    return np.argsort(sp(q[:, 0]) | sp(q[:, 1]) << 1 | sp(q[:, 2]) << 2, kind='stable')


MAX_MATS = 24         # colori per vettura: è la dimensione degli uniform in app/car3d.js
PQ, NQ = 16383, 1023  # passi di quota (0,16 mm) e di normale (0,06°)


def pack(car, path, meta):
    """asset per l'app: intestazione JSON + flussi separati in delta, compressi deflate e scritti in base64.
    vertice: posizione int16×3, normale ottaedrica int16×2, materiale uint8, occlusione uint8 (12 byte)"""
    allP = np.vstack([car[k]['P'] for k in PARTS])
    ext = float(np.abs(allP).max())
    streams, info = [], []
    for k in PARTS:
        p = car[k]
        # un vertice per materiale: sul confine fra due vernici il colore non sfuma
        key = np.unique(np.stack([p['F'].ravel(), np.repeat(p['M'], 3)], 1), axis=0, return_inverse=True)
        src, F, vm = key[0][:, 0], key[1].reshape(-1, 3), key[0][:, 1]
        Q = np.round(p['P'][src] / ext * PQ).astype(np.int32)
        # i triangoli annullati dalla quantizzazione non servono
        q = Q[F]
        F = F[np.any(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]) != 0, 1)]
        F = F[strip_sort(F, p['P'][src])]
        seq, F = order(F, len(src))
        assert len(seq) <= 65535, f'{k}: {len(seq)} vertici, gli indici sono a 16 bit'
        N = np.round(oct16(p['N'][src[seq]]) / 32767 * NQ).astype(np.int32)
        A = np.round(p['A'][src[seq]] * 63).astype(np.int32) * 4
        info.append([k, len(seq), len(F)])
        d = lambda a: np.diff(a, axis=0, prepend=np.zeros((1,) + a.shape[1:], np.int32))
        zz = lambda a: ((a << 1) ^ (a >> 31)).astype('<u4').view(np.uint8).reshape(-1, 4)
        for a in (d(Q[seq]), d(N)):
            for c in a.T:
                b = zz(c)
                streams += [b[:, 0].tobytes(), b[:, 1].tobytes()]
        streams += [vm[seq].astype(np.uint8).tobytes(), d(A).astype(np.uint8).tobytes()]
        f = F.ravel().astype(np.int64)
        # indici rispetto al massimo raggiunto: numeri piccoli
        hi = np.maximum.accumulate(np.concatenate([[-1], f[:-1]])) + 1
        z = (hi - f).astype('<u4').view(np.uint8).reshape(-1, 4)
        streams += [z[:, i].tobytes() for i in range(3)]
    head = dict(meta, v=1, ext=ext, pq=PQ, nq=NQ, parts=info, hubF=list(map(float, car['hubF'])), hubR=list(map(float, car['hubR'])), mats=[])
    assert sorted(car['mats']) == list(range(len(car['mats']))) and len(car['mats']) <= MAX_MATS, 'materiali'
    for i in range(len(car['mats'])):
        n, c, me, ro, co, li = car['mats'][i]
        head['mats'].append([n, *[round(float(v), 4) for v in srgb(c)], me, ro, co, li])
    h = json.dumps(head, ensure_ascii=False, separators=(',', ':')).encode()
    raw = struct.pack('<I', len(h)) + h + b''.join(streams)
    co = zlib.compressobj(9, zlib.DEFLATED, -15, 9)
    z = co.compress(raw) + co.flush()
    open(path, 'w').write(base64.b64encode(z).decode())
    return len(raw), len(z), info


PARTS = ['half', 'centre', 'wheelF', 'wheelR', 'brakeF', 'brakeR']


def scene(car, title, root=None):
    """oggetti Blender con i nomi richiesti: Body, Wheel_FL/FR/RL/RR, Brake_*; perni al centro dei mozzi"""
    import bpy
    mats = {}
    for i, (n, c, me, ro, coat, li) in car['mats'].items():
        m = bpy.data.materials.new(n)
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        col = (*srgb(c), 1)
        b.inputs['Base Color'].default_value = col
        b.inputs['Metallic'].default_value = me
        b.inputs['Roughness'].default_value = ro
        if coat:
            b.inputs['Coat Weight'].default_value = coat
            b.inputs['Coat Roughness'].default_value = .05
        if li:
            b.inputs['Emission Color'].default_value = col
            b.inputs['Emission Strength'].default_value = 3.0
        m.use_backface_culling = False
        mats[i] = m
    from preview import add_mesh
    body = join(car['half'], mirror(car['half']), car['centre'])
    A = np.concatenate([car['half']['A'], car['half']['A'], car['centre']['A']])
    obs = [(add_mesh(body, mats, root, 'Body'), A)]
    for k, hub in (('F', car['hubF']), ('R', car['hubR'])):
        for side, s in (('L', 1), ('R', -1)):
            for q, nm in (('wheel', 'Wheel_'), ('brake', 'Brake_')):
                p = car[q + k]
                o = add_mesh(p if s > 0 else mirror(p), mats, root, nm + k + side)
                x, y, z = hub
                o.location = (s * x, y, z)
                obs.append((o, p['A']))
    for o, a in obs:
        at = o.data.color_attributes.new('Occlusione', 'FLOAT_COLOR', 'POINT')
        c = np.ones((len(a), 4), np.float32)
        c[:, :3] = a[:, None]
        at.data.foreach_set('color', c.ravel())
    return [o for o, _ in obs]
