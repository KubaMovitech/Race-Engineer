"""Libreria di modellazione delle vetture 3D di Data Engineer.

Le carrozzerie sono superfici implicite: f(x,y,z) < 0 dentro il volume. Pannelli, passaruota, prese e canali si
uniscono e si sottraggono con raccordi morbidi, quindi niente pannelli che si intersecano; le normali vengono dal
gradiente della funzione, non dalle facce, e restano continue anche sulla rete ridotta.
Coordinate glTF, in metri: +Y su, +Z verso il muso, +X lato sinistro della vettura. Si modella la metà x >= 0.
"""
import numpy as np
from concurrent.futures import ThreadPoolExecutor
from scipy.interpolate import PchipInterpolator, CubicSpline
from scipy.ndimage import gaussian_filter1d, gaussian_filter, map_coordinates, spline_filter, distance_transform_edt

# ---------------------------------------------------------------- curve e tavole
def smin(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def cut(a, b, k=0.008):
    """a meno b"""
    return smax(a, -b, k)


class Curve:
    """Curva 1D per punti: pchip (nessuna oscillazione) addolcita, letta da tavola fitta."""
    def __init__(self, pts, s=0.03, step=0.002):
        p = np.array(sorted(pts), float)
        self.x = np.arange(p[0, 0] - 0.4, p[-1, 0] + 0.4, step)
        y = PchipInterpolator(p[:, 0], p[:, 1])(np.clip(self.x, p[0, 0], p[-1, 0]))
        self.y = gaussian_filter1d(y, s / step, mode='nearest') if s else y

    def __call__(self, x):
        return np.interp(x, self.x, self.y)


class Net:
    """Superficie per punti: righe = stazioni v, colonne = stazioni u. Restituisce valore e pendenza."""
    def __init__(self, us, rows, su=0.03, sv=0.05, step=0.005, mirror=True):
        us = np.array(us, float)
        rows = sorted(rows, key=lambda r: r[0])
        vs = np.array([r[0] for r in rows], float)
        T = np.array([r[1] for r in rows], float)
        self.step = step
        self.u0, self.v0 = us[0] - (0.4 if mirror else 0.2), vs[0] - 0.3
        u = np.arange(self.u0, us[-1] + 0.2, step)
        v = np.arange(self.v0, vs[-1] + 0.3, step)
        uu = np.clip(np.abs(u - us[0]) + us[0] if mirror else u, us[0], us[-1])
        A = PchipInterpolator(vs, T, axis=0)(np.clip(v, vs[0], vs[-1]))
        B = PchipInterpolator(us, A, axis=1)(uu)
        B = gaussian_filter(B, (sv / step, su / step), mode='nearest')
        self.gv, self.gu = np.gradient(B, step)
        self.sl = np.sqrt(1 + self.gu ** 2 + self.gv ** 2).astype(np.float32)
        self.c = spline_filter(B, order=3).astype(np.float64)

    def _at(self, tab, u, v, order):
        u, v = np.broadcast_arrays(u, v)
        q = np.stack([(v.ravel() - self.v0) / self.step, (u.ravel() - self.u0) / self.step])
        return map_coordinates(tab, q, order=order, prefilter=False, mode='nearest').reshape(u.shape)

    def __call__(self, u, v):
        return self._at(self.c, u, v, 3)

    def slope(self, u, v):
        return self._at(self.sl, u, v, 1)


def smooth_closed(pts, n=24):
    """Contorno chiuso morbido (spline cubica periodica sull'arco) per i punti dati."""
    p = np.array(pts, float)
    p = np.vstack([p, p[:1]])
    t = np.concatenate([[0], np.cumsum(np.sqrt(np.hypot(*np.diff(p, axis=0).T)))])
    c = CubicSpline(t, p, bc_type='periodic')
    return c(np.linspace(0, t[-1], n * len(pts), endpoint=False))


def poly_sd(px, py, poly):
    """distanza con segno da un poligono (negativa dentro), su array qualsiasi"""
    px, py = np.broadcast_arrays(np.asarray(px, float), np.asarray(py, float))
    poly = np.asarray(poly, float)
    d = np.full(px.shape, 1e9)
    ins = np.zeros(px.shape, bool)
    for a, b in zip(poly, np.roll(poly, -1, axis=0)):
        ex, ey = b - a
        wx, wy = px - a[0], py - a[1]
        t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-12), 0, 1)
        d = np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
        c1, c2, c3 = py >= a[1], py < b[1], ex * wy > ey * wx
        ins ^= (c1 & c2 & c3) | (~c1 & ~c2 & ~c3)
    d = np.sqrt(d)
    return np.where(ins, -d, d)


class Shape2D:
    """SDF 2D di un contorno, precalcolata su tavola (per piante e profili laterali)."""
    def __init__(self, poly, s=0.012, step=0.005, pad=0.7):
        poly = np.asarray(poly, float)
        self.step = step
        self.o = poly.min(0) - pad
        n = np.ceil((np.ptp(poly, axis=0) + 2 * pad) / step).astype(int) + 1
        u, v = [self.o[i] + step * np.arange(n[i]) for i in (0, 1)]
        T = poly_sd(u[:, None], v[None, :], poly)
        if s:
            T = gaussian_filter(T, s / step, mode='nearest')
        self.c = spline_filter(T, order=3)

    def __call__(self, u, v):
        u, v = np.broadcast_arrays(u, v)
        q = np.stack([(u.ravel() - self.o[0]) / self.step, (v.ravel() - self.o[1]) / self.step])
        return map_coordinates(self.c, q, order=3, prefilter=False, mode='nearest').reshape(u.shape)


def box(x, y, z, c, h, r=0.01):
    q = [np.abs(a - c[i]) - (h[i] - r) for i, a in enumerate((x, y, z))]
    out = np.sqrt(np.maximum(q[0], 0) ** 2 + np.maximum(q[1], 0) ** 2 + np.maximum(q[2], 0) ** 2)
    return out + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r


# ---------------------------------------------------------------- dalla funzione alla rete
def grid_eval(f, bounds, h):
    ax = [np.arange(a, b + h * .5, h) for a, b in bounds]
    out = np.empty([len(a) for a in ax], np.float32)
    X, Y = ax[0][:, None, None], ax[1][None, :, None]
    chunks = np.array_split(np.arange(len(ax[2])), 16)

    def run(ix):
        out[:, :, ix] = f(X, Y, ax[2][ix][None, None, :])
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(run, chunks))
    return ax, out


def grad(f, P, e=0.0015):
    G = np.empty_like(P)
    for i in range(3):
        d = np.zeros(3)
        d[i] = e
        a, b = P + d, P - d
        G[:, i] = (f(*a.T) - f(*b.T)) / (2 * e)
    return G


def project(f, P, it=3, maxstep=0.006, lock=None):
    P = P.copy()
    for _ in range(it):
        v = f(*P.T)
        G = grad(f, P)
        s = v / np.maximum((G ** 2).sum(1), 0.05)
        step = -G * np.clip(s, -maxstep, maxstep)[:, None]
        if lock is not None:
            step[lock, 0] = 0
        P += step
    return P


def normals(f, P, e=0.0025):
    G = grad(f, P, e)
    return G / np.maximum(np.linalg.norm(G, axis=1, keepdims=True), 1e-9)


def polygonize(f, bounds, h):
    from skimage.measure import marching_cubes
    ax, T = grid_eval(f, bounds, h)
    V, F, _, _ = marching_cubes(T, 0.0, spacing=(h,) * 3, allow_degenerate=False)
    V = V + np.array([a[0] for a in ax])
    F = F[:, ::-1]  # verso esterno
    return V, F


def decimate(V, F, target, free=None):
    """riduzione quadrica di Blender; con `free` (0-1 per vertice) i vertici a 0 restano fermi"""
    import bpy
    me = bpy.data.meshes.new('tmp')
    me.from_pydata(V.tolist(), [], F.tolist())
    ob = bpy.data.objects.new('tmp', me)
    bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE')
    m.ratio = min(1.0, target / len(F))
    m.use_collapse_triangulate = True
    if free is not None:
        g = ob.vertex_groups.new(name='w')
        g.add(np.nonzero(free > 0)[0].tolist(), 1.0, 'REPLACE')
        m.vertex_group = 'w'
        m.vertex_group_factor = 1.0
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get())
    me2 = ev.to_mesh()
    n = len(me2.vertices)
    co = np.empty(3 * n, np.float32)
    me2.vertices.foreach_get('co', co)
    me2.calc_loop_triangles()
    fi = np.empty(3 * len(me2.loop_triangles), np.int32)
    me2.loop_triangles.foreach_get('vertices', fi)
    ev.to_mesh_clear()
    bpy.data.objects.remove(ob)
    bpy.data.meshes.remove(me)
    return co.reshape(-1, 3).astype(float), fi.reshape(-1, 3)


# ---------------------------------------------------------------- suddivisione e livrea per tagli esatti
def split_edges(V, F, mark_fn, fix=None):
    """divide i lati segnati (conforme: i triangoli vicini si adattano)"""
    E = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), axis=1)
    key, inv = np.unique(E[:, 0].astype(np.int64) * len(V) + E[:, 1], return_inverse=True)
    U = np.stack([key // len(V), key % len(V)], 1)
    mk = mark_fn(U)
    if not mk.any():
        return V, F, None, False
    mid = np.full(len(U), -1)
    mid[mk] = len(V) + np.arange(mk.sum())
    M = (V[U[mk, 0]] + V[U[mk, 1]]) * .5
    V = np.vstack([V, M])
    m = mid[inv.reshape(3, -1).T]  # per triangolo: mezzi di 01, 12, 20
    out, src = [], []

    def add(sel, *tri):
        for t in tri:
            out.append(np.stack(t, 1))
            src.append(np.nonzero(sel)[0])
    k = (m >= 0)
    n = k.sum(1)
    s = n == 0
    add(s, F[s].T)
    s = n == 3
    a, b, c = F[s].T
    x, y, z = m[s].T
    add(s, (a, x, z), (x, b, y), (z, y, c), (x, y, z))
    for r in range(3):
        i, j, l = r, (r + 1) % 3, (r + 2) % 3
        s = (n == 1) & k[:, i]
        a, b, c = F[s, i], F[s, j], F[s, l]
        x = m[s, i]
        add(s, (a, x, c), (x, b, c))
        s = (n == 2) & ~k[:, i]
        a, b, c = F[s, i], F[s, j], F[s, l]
        y, z = m[s, j], m[s, l]
        add(s, (a, b, y), (a, y, z), (z, y, c))
    return V, np.concatenate(out), np.concatenate(src), True


class Skin:
    """Rete della carrozzeria con un materiale per triangolo, tagliata lungo le linee della livrea."""
    def __init__(self, f, V, F, mat):
        self.f, self.V, self.F = f, V, F
        self.M = np.full(len(F), mat)

    def refine(self, g, near, edge, where=None):
        """triangoli piccoli vicino alla linea g = 0, così il taglio segue la curva"""
        for _ in range(6):
            gv = g(*self.V.T)
            wv = None if where is None else where(*self.V.T)

            def mark(U):
                a, b = U.T
                L = np.linalg.norm(self.V[a] - self.V[b], axis=1)
                d = np.minimum(np.abs(gv[a]), np.abs(gv[b]))
                # dove g è quasi costante (tagli paralleli alla superficie) non serve raffinare
                hit = (gv[a] * gv[b] <= 0) | ((d < np.maximum(near, L * .4)) & (np.abs(gv[a] - gv[b]) > .4 * L))
                if wv is not None:
                    hit &= np.minimum(wv[a], wv[b]) < .01
                return hit & (L > edge)
            n0 = len(self.V)
            V, F, src, ch = split_edges(self.V, self.F, mark)
            if not ch:
                break
            new = V[n0:]
            lock = np.abs(new[:, 0]) < 1e-6
            V[n0:] = project(self.f, new, 2, lock=lock)
            self.V, self.F, self.M = V, F, self.M[src]

    def paint(self, g, mat, only=None, edge=0.016, near=0.004, refine=True, where=None):
        """assegna il materiale dove g < 0, tagliando i triangoli esattamente su g = 0; con mat None taglia soltanto"""
        if refine:
            self.refine(g, near, edge)
        V, F, M = self.V, self.F, self.M
        gv = g(*V.T)
        gv = np.where(np.abs(gv) < 1e-5, 1e-5, gv)
        ok = np.ones(len(F), bool) if only is None else np.isin(M, only)
        if where is not None:
            ok &= where(*V.T)[F].min(1) < .012
        s = gv[F] < 0
        n = s.sum(1)
        M = M.copy()
        if mat is not None:
            M[ok & (n == 3)] = mat
        # lati attraversati dai triangoli interessati; chi condivide un lato lo divide allo stesso modo (niente giunzioni a T)
        nv = len(V)
        E = F[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 3, 2)
        key = np.sort(E, axis=2).astype(np.int64)
        key = key[..., 0] * nv + key[..., 1]
        cr = np.stack([s[:, 0] != s[:, 1], s[:, 1] != s[:, 2], s[:, 2] != s[:, 0]], 1)
        cuts = np.unique(key[ok[:, None] & cr])
        if not len(cuts):
            self.M = M
            return
        U = np.stack([cuts // nv, cuts % nv], 1)
        t = gv[U[:, 0]] / (gv[U[:, 0]] - gv[U[:, 1]])
        N = V[U[:, 0]] + (V[U[:, 1]] - V[U[:, 0]]) * np.clip(t, .02, .98)[:, None]
        pos = np.searchsorted(cuts, key)
        hit = cuts[np.minimum(pos, len(cuts) - 1)] == key
        ids = np.where(hit, nv + pos, -1)
        k = hit.sum(1)
        out, mo = [F[k == 0]], [M[k == 0]]
        for r in range(3):
            i, j, l = r, (r + 1) % 3, (r + 2) % 3
            # due lati divisi, vertice i isolato
            sel = (k == 2) & hit[:, i] & hit[:, l]
            a, b, c, ab, ca = F[sel, i], F[sel, j], F[sel, l], ids[sel, i], ids[sel, l]
            inn, old = s[sel, i], self.M[sel]
            new = old if mat is None else np.where(ok[sel], mat, old)
            out += [np.stack([a, ab, ca], 1), np.stack([ab, b, c], 1), np.stack([ab, c, ca], 1)]
            mo += [np.where(inn, new, old), np.where(inn, old, new), np.where(inn, old, new)]
            # un solo lato diviso: bisezione, materiale invariato
            sel = (k == 1) & hit[:, i]
            a, b, c, ab = F[sel, i], F[sel, j], F[sel, l], ids[sel, i]
            out += [np.stack([a, ab, c], 1), np.stack([ab, b, c], 1)]
            mo += [self.M[sel]] * 2
        self.V, self.F, self.M = np.vstack([V, N]), np.concatenate(out), np.concatenate(mo)

    def line(self, g, mat, w=0.003, only=None, clip=None, edge=0.018):
        """linea sottile (fuga fra pannelli, filetto) di larghezza w lungo g = 0"""
        def h(x, y, z):
            d = np.abs(g(x, y, z)) - w * .5
            return d if clip is None else np.maximum(d, clip(x, y, z))
        self.refine(g, .004, edge, clip)
        # prima un taglio esatto sull'asse: così anche una linea più sottile dei triangoli resta continua
        self.paint(g, None, only, refine=False, where=clip)
        self.paint(h, mat, only, refine=False)

    def bordi(self, tol=.0003, lung=.06, giri=4):
        """toglie dai confini fra materiali i punti già in linea con i vicini entro `tol` metri: `slim` li terrebbe tutti"""
        V, F = self.V, self.F.tolist()
        E = {}
        T = [set() for _ in V]
        for t, f in enumerate(F):
            for i in range(3):
                T[f[i]].add(t)
                a, b = f[i], f[(i + 1) % 3]
                E.setdefault((a, b) if a < b else (b, a), []).append(t)
        nb, fermo = {}, set(np.nonzero(np.abs(V[:, 0]) < 1e-3)[0].tolist())
        for (a, b), t in E.items():
            if len(t) != 2:
                fermo |= {a, b}
            elif self.M[t[0]] != self.M[t[1]]:
                nb.setdefault(a, set()).add(b)
                nb.setdefault(b, set()).add(a)
        P = [tuple(v) for v in V.tolist()]
        sott = lambda p, q: (p[0] - q[0], p[1] - q[1], p[2] - q[2])
        vett = lambda p, q: (p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0])
        dot = lambda p, q: p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
        anello = lambda v: {w for t in T[v] for w in F[t]} - {v}
        for _ in range(giri):
            tolti, vicini = 0, set()
            for v in list(nb):
                if v in fermo or v in vicini or len(nb[v]) != 2:
                    continue
                a, b = nb[v]
                ab, av = sott(P[b], P[a]), sott(P[v], P[a])
                l2 = dot(ab, ab)
                c = vett(ab, av)
                if l2 < 1e-12 or l2 > lung * lung or dot(c, c) > tol * tol * l2 or not 0 < dot(av, ab) < l2:
                    continue
                for u in ((a, b) if dot(av, ab) < l2 / 2 else (b, a)):
                    via = [t for t in T[v] if u in F[t]]
                    if len(via) != 2 or len(anello(v) & anello(u)) != 2:
                        continue
                    ok = True
                    for t in T[v]:
                        if t in via:
                            continue
                        old = [P[w] for w in F[t]]
                        new = [P[u if w == v else w] for w in F[t]]
                        n0, n1 = (vett(sott(q[1], q[0]), sott(q[2], q[0])) for q in (old, new))
                        if dot(n0, n1) < .7 * (dot(n0, n0) * dot(n1, n1)) ** .5 or dot(n1, n1) < 1e-14:
                            ok = False
                            break
                    if not ok:
                        continue
                    for t in via:
                        for w in F[t]:
                            T[w].discard(t)
                        F[t] = None
                    for t in T[v]:
                        F[t] = [u if w == v else w for w in F[t]]
                        T[u].add(t)
                    T[v] = set()
                    o = b if u == a else a
                    nb[u].discard(v); nb[o].discard(v); nb[u].add(o); nb[o].add(u)
                    del nb[v]
                    vicini |= {a, b}
                    tolti += 1
                    break
            if not tolti:
                break
        k = np.array([f is not None for f in F])
        self.F, self.M = np.array([f for f in F if f is not None]), self.M[k]
        use, inv = np.unique(self.F.ravel(), return_inverse=True)
        self.V, self.F = V[use], inv.reshape(-1, 3)

    def slim(self, target, peso=None):
        """seconda riduzione, materiale per materiale: i bordi fra materiali e il piano di simmetria restano identici.
        `peso` riduce di più i materiali poco visibili, es. {BLACK: .4}"""
        n = len(self.V)
        deg = np.zeros(n, int)
        for m in np.unique(self.M):
            deg[np.unique(self.F[self.M == m])] += 1
        lock = (deg > 1) | (np.abs(self.V[:, 0]) < 1e-3)
        r = target / len(self.F)
        Vs, Fs, Ms, off = [], [], [], 0
        for m in np.unique(self.M):
            f = self.F[self.M == m]
            u, inv = np.unique(f.ravel(), return_inverse=True)
            fr = (~lock[u]).astype(float)
            v, f2 = self.V[u], inv.reshape(-1, 3)
            if fr.sum() > 40 and len(f) > 300:
                v, f2 = decimate(v, f2, max(60, int(len(f) * r * (peso or {}).get(m, 1))), fr)
            Vs.append(v); Fs.append(f2 + off); Ms.append(np.full(len(f2), m))
            off += len(v)
        V, F = np.vstack(Vs), np.vstack(Fs)
        lk = np.abs(V[:, 0]) < 1e-3
        self.V, self.F, self.M = project(self.f, V, 2, .003, lock=lk), F, np.concatenate(Ms)

    def affina(self, only, ang=3., sag=.0006, edge=.014, giri=4):
        """dopo la riduzione: divide i lati a metà dei quali la normale interpolata sbaglia di oltre `ang` gradi o la rete si
        scosta di oltre `sag` metri dalla superficie. Senza, i riflessi della vernice si spezzano sui triangoli lunghi"""
        _, first, inv = np.unique(np.round(self.V, 6), axis=0, return_index=True, return_inverse=True)
        V, F, M = self.V[first], inv.ravel()[self.F], self.M
        for _ in range(giri):
            N = normals(self.f, V)
            vis = np.unique(F[np.isin(M, only)])
            in_ = np.zeros(len(V), bool)
            in_[vis] = True

            def mark(U):
                a, b = U.T
                hit = in_[a] & in_[b] & (np.linalg.norm(V[a] - V[b], axis=1) > edge)
                k = np.nonzero(hit)[0]
                a, b = a[k], b[k]
                C = (V[a] + V[b]) * .5
                n = N[a] + N[b]
                n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
                hit[k] = ((n * normals(self.f, C)).sum(1) < np.cos(np.radians(ang))) | (np.abs(self.f(*C.T)) > sag)
                return hit
            n0 = len(V)
            V, F, src, ch = split_edges(V, F, mark)
            if not ch:
                break
            V[n0:] = project(self.f, V[n0:], 3, lock=np.abs(V[n0:, 0]) < 1e-6)
            M = M[src]
        self.V, self.F, self.M = V, F, M

    def part(self):
        P = self.V.copy()
        P[np.abs(P[:, 0]) < 4e-4, 0] = 0
        N = normals(self.f, P)
        N[P[:, 0] == 0, 0] = 0
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        # orienta i triangoli come le normali
        a, b, c = P[self.F[:, 0]], P[self.F[:, 1]], P[self.F[:, 2]]
        fn = np.cross(b - a, c - a)
        ar = np.linalg.norm(fn, axis=1)
        keep = ar > 1e-10
        F, M, fn = self.F[keep], self.M[keep], fn[keep]
        flip = (fn * N[F].mean(1)).sum(1) < 0
        F = F.copy()
        F[flip] = F[flip][:, ::-1]
        fn[flip] *= -1
        fn /= np.linalg.norm(fn, axis=1, keepdims=True)
        # spigoli vivi: dove la faccia si scosta molto dalla normale della superficie usa la propria
        cs = (fn[:, None] * N[F]).sum(2)
        bad = cs < .55
        n0 = len(P)
        P = np.vstack([P, P[F[bad]]])
        N = np.vstack([N, np.repeat(fn[:, None], 3, 1)[bad]])
        F[bad] = n0 + np.arange(bad.sum())
        return compact(P, N, F, M)


def compact(P, N, F, M):
    """un vertice per (posizione, materiale) e nessun vertice orfano"""
    M = np.asarray(M)
    mats = np.unique(M)
    Ps, Ns, Fs, Ms, off = [], [], [], [], 0
    for m in mats:
        f = F[M == m]
        u, inv = np.unique(f.ravel(), return_inverse=True)
        Ps.append(P[u]); Ns.append(N[u]); Fs.append(inv.reshape(-1, 3) + off); Ms.append(np.full(len(f), m))
        off += len(u)
    return dict(P=np.vstack(Ps), N=np.vstack(Ns), F=np.vstack(Fs), M=np.concatenate(Ms))


# ---------------------------------------------------------------- pezzi a parte (lastre, tubi, profili alari, tornio)
def hard(V, F, mat, angle=32):
    """normali per angolo: spigoli vivi dove le facce piegano oltre `angle` gradi"""
    V = np.asarray(V, float)
    F = np.asarray(F, int)
    q = np.round(V * 1e5).astype(np.int64)
    _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    V, F = V[first], inv.ravel()[F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0])]
    a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]
    fn = np.cross(b - a, c - a)
    ar = np.linalg.norm(fn, axis=1)
    k = ar > 1e-12
    F, fn, ar = F[k], fn[k], ar[k]
    un = fn / ar[:, None]
    vt = F.ravel()
    fi = np.repeat(np.arange(len(F)), 3)
    order = np.argsort(vt, kind='stable')
    vt_s, fi_s = vt[order], fi[order]
    st = np.searchsorted(vt_s, np.arange(len(V)))
    en = np.searchsorted(vt_s, np.arange(len(V)), side='right')
    cn = np.empty((len(F) * 3, 3))
    ct = np.cos(np.radians(angle))
    for v in range(len(V)):
        s, e = st[v], en[v]
        if s == e:
            continue
        fs = fi_s[s:e]
        w = (un[fs] @ un[fs].T) > ct
        cn[order[s:e]] = w @ fn[fs]
    cn /= np.maximum(np.linalg.norm(cn, axis=1, keepdims=True), 1e-12)
    key = np.concatenate([vt[:, None], np.round(cn * 500).astype(int)], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return dict(P=V[vt[first]], N=cn[first], F=inv.reshape(-1, 3), M=np.full(len(F), mat))


def join(*parts):
    parts = [p for p in parts if p is not None]
    off, F = 0, []
    for p in parts:
        F.append(p['F'] + off)
        off += len(p['P'])
    return dict(P=np.vstack([p['P'] for p in parts]), N=np.vstack([p['N'] for p in parts]), F=np.vstack(F),
                M=np.concatenate([p['M'] for p in parts]))


def move(p, R=None, t=(0, 0, 0)):
    R = np.eye(3) if R is None else R
    P, N = p['P'] @ R.T + np.array(t), p['N'] @ R.T
    F = p['F'] if np.linalg.det(R) > 0 else p['F'][:, ::-1]
    return dict(P=P, N=N, F=F, M=p['M'])


def rot(axis, deg):
    a = np.radians(deg)
    c, s = np.cos(a), np.sin(a)
    return {'x': np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), 'y': np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]),
            'z': np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[axis]


def mirror(p):
    return move(p, np.diag([-1., 1, 1]))


def ccw(poly):
    p = np.asarray(poly, float)
    a = np.sum(p[:, 0] * np.roll(p[:, 1], -1) - np.roll(p[:, 0], -1) * p[:, 1])
    return p if a > 0 else p[::-1]


def rounded(poly, r=0.02, n=5):
    """arrotonda gli angoli di un poligono (r numero o elenco)"""
    p = ccw(poly)
    rs = np.broadcast_to(r, len(p)) if np.ndim(r) == 0 else np.asarray(r)
    out = []
    for i in range(len(p)):
        a, b, c = p[i - 1], p[i], p[(i + 1) % len(p)]
        u, v = a - b, c - b
        lu, lv = np.linalg.norm(u), np.linalg.norm(v)
        d = min(rs[i], lu * .48, lv * .48)
        if d < 1e-4:
            out.append(b)
            continue
        q0, q1 = b + u / lu * d, b + v / lv * d
        for t in np.linspace(0, 1, n):
            out.append((1 - t) ** 2 * q0 + 2 * t * (1 - t) * b + t * t * q1)
    return np.array(out)


def plate(poly, t, mat, bevel=0.003, holes=(), fn=None, edge=None):
    """lastra: poligono in (u,v), spessore t lungo w, bordo smussato. fn(u,v,w) -> xyz"""
    import mapbox_earcut as earcut
    rings = [ccw(poly)] + [ccw(h)[::-1] for h in holes]

    def inset(p, d):
        a, c = np.roll(p, 1, 0), np.roll(p, -1, 0)
        e1, e2 = p - a, c - p
        n1 = np.stack([e1[:, 1], -e1[:, 0]], 1) / np.maximum(np.linalg.norm(e1, axis=1, keepdims=True), 1e-9)
        n2 = np.stack([e2[:, 1], -e2[:, 0]], 1) / np.maximum(np.linalg.norm(e2, axis=1, keepdims=True), 1e-9)
        m = n1 + n2
        m /= np.maximum((m * m).sum(1, keepdims=True), .35) / 2
        return p - m * d
    inner = [inset(r, bevel) for r in rings]
    flat = np.vstack(inner)
    ends = np.cumsum([len(r) for r in inner]).astype(np.uint32)
    tri = earcut.triangulate_float64(flat, ends).reshape(-1, 3).astype(int)
    h = t / 2
    V = [np.c_[flat, np.full(len(flat), h)], np.c_[flat, np.full(len(flat), -h)]]
    a, b, c = flat[tri[:, 0]], flat[tri[:, 1]], flat[tri[:, 2]]
    s = np.cross(np.c_[b - a, np.zeros(len(a))], np.c_[c - a, np.zeros(len(a))])[:, 2] < 0
    tri[s] = tri[s][:, ::-1]
    F = [tri, tri[:, ::-1] + len(flat)]
    off = 2 * len(flat)
    for r, i in zip(rings, inner):
        n = len(r)
        lv = [np.c_[i, np.full(n, h)], np.c_[r, np.full(n, h - bevel)], np.c_[r, np.full(n, -h + bevel)], np.c_[i, np.full(n, -h)]]
        V += lv
        k = np.arange(n)
        k2 = (k + 1) % n
        for j in range(3):
            A, B = off + j * n, off + (j + 1) * n
            F += [np.stack([A + k2, A + k, B + k], 1), np.stack([A + k2, B + k, B + k2], 1)]
        off += 4 * n
    V, F = np.vstack(V), np.vstack(F)
    if fn is not None:
        V = np.stack(fn(*V.T), 1)
    p = hard(V, F, mat, 40)
    return p


def fix_out(p, centre=None):
    """orienta le facce verso l'esterno rispetto alle normali"""
    P, F, N = p['P'], p['F'], p['N']
    fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
    s = (fn * N[F].mean(1)).sum(1) < 0
    F = F.copy()
    F[s] = F[s][:, ::-1]
    return dict(p, F=F)


def grid_surf(P, mat, wrap=False, angle=40, cap=False):
    """rete a quadrilateri da una matrice (n,m,3); cap = True chiude i due estremi, 'end' solo l'ultimo"""
    n, m, _ = P.shape
    V = P.reshape(-1, 3)
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m if wrap else m - 1), indexing='ij')
    a, b = i * m + j, i * m + (j + 1) % m
    c, d = a + m, b + m
    F = np.concatenate([np.stack([a, c, b], -1).reshape(-1, 3), np.stack([b, c, d], -1).reshape(-1, 3)])
    if cap:
        import mapbox_earcut  # noqa: F401  (stessa dipendenza della lastra)
        for r, s in ((0, 1), (n - 1, -1))[1 if cap == 'end' else 0:]:
            k = np.arange(1, m - 1)
            t = np.stack([np.zeros(m - 2, int), k, k + 1], 1)[:, ::s] + r * m
            F = np.vstack([F, t])
    return hard(V, F, mat, angle)


def airfoil(chord, thick, camber, n=14):
    """profilo alare rovesciato (deportante): x lungo la corda 0 = bordo d'attacco"""
    b = (1 - np.cos(np.linspace(0, np.pi, n))) / 2
    yt = 5 * thick * (.2969 * np.sqrt(b) - .126 * b - .3516 * b ** 2 + .2843 * b ** 3 - .1036 * b ** 4)
    yc = -camber * 4 * b * (1 - b)
    up = np.c_[b, yc + yt]
    lo = np.c_[b, yc - yt]
    return np.vstack([up, lo[::-1][1:-1]]) * chord


def wing(xs, z, y, chord, thick, camber, ang, mat, cap='end'):
    """ala lungo x: z,y = bordo d'attacco; ang gradi (bordo d'uscita verso l'alto)"""
    P = []
    for i, x in enumerate(xs):
        g = lambda v: v[i] if np.ndim(v) else v
        a = airfoil(g(chord), g(thick), g(camber))
        t = np.radians(g(ang))
        u, w = a.T
        P.append(np.c_[np.full(len(a), x), g(y) + u * np.sin(t) + w * np.cos(t), g(z) - u * np.cos(t) + w * np.sin(t)])
    return fix_dir(grid_surf(np.array(P), mat, wrap=True, angle=50, cap=cap))


def fix_dir(p):
    """normali verso fuori dal baricentro della sezione: basta il volume con segno"""
    P, F = p['P'], p['F']
    vol = np.einsum('ij,ij->i', P[F[:, 0]], np.cross(P[F[:, 1]], P[F[:, 2]])).sum()
    if vol < 0:
        return dict(p, F=F[:, ::-1], N=-p['N'])
    return p


def tube(path, r, mat, n=12, caps=True, flat=1.0, up=(0, 1, 0)):
    """tubo lungo una spezzata; flat < 1 lo schiaccia lungo `up`"""
    p = np.asarray(path, float)
    r = np.broadcast_to(r, len(p))
    T = np.gradient(p, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    up = np.array(up, float)
    A = np.cross(up, T)
    bad = np.linalg.norm(A, axis=1) < 1e-3
    A[bad] = np.cross(np.array([1., 0, 0]), T[bad])
    A /= np.linalg.norm(A, axis=1, keepdims=True)
    B = np.cross(T, A)
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    P = p[:, None] + r[:, None, None] * (np.cos(a)[None, :, None] * A[:, None] + flat * np.sin(a)[None, :, None] * B[:, None])
    return fix_dir(grid_surf(P, mat, wrap=True, angle=50, cap=caps))


def curve3(pts, n=24):
    p = np.asarray(pts, float)
    t = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1) ** .5)])
    return (CubicSpline(t, p) if len(p) > 2 else (lambda q: p[0] + (p[1] - p[0]) * (q[:, None] / t[-1])))(np.linspace(0, t[-1], n))


def lathe(prof, mat, n=64, angle=30):
    """solido di rotazione attorno a x: profilo [(x, r), ...] nel piano"""
    prof = np.asarray(prof, float)
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    P = np.stack([np.broadcast_to(prof[:, 0, None], (len(prof), n)), prof[:, 1, None] * np.sin(a), prof[:, 1, None] * np.cos(a)], -1)
    return grid_surf(P, mat, wrap=True, angle=angle)


def rbox(c, h, mat, r=0.008, R=None):
    """parallelepipedo smussato: centro c, semilati h"""
    r = min(r, *[v * .9 for v in h])
    poly = rounded([(-h[2], -h[1]), (h[2], -h[1]), (h[2], h[1]), (-h[2], h[1])], r * 1.6, 3)
    p = fix_dir(plate(poly, 2 * h[0], mat, bevel=r * .8, fn=lambda u, v, w: (w, v, u)))
    return move(p, R, c)


def solid(f, bounds, h, target, mat):
    """pezzo piccolo da funzione implicita, con normali esatte"""
    V, F = polygonize(f, bounds, h)
    V, F = decimate(V, F, target)
    V = project(f, V, 3, h)
    return Skin(f, V, F, mat).part()


def mirror_shell(c, r, back, mat, p=(3.4, 3.0, 2.2), h=.006, target=1100):
    """guscio dello specchio: superellissoide troncato sul piano dello specchio (z = back)"""
    m = lambda x, y, z: smax(((np.abs(x - c[0]) / r[0]) ** p[0] + (np.abs(y - c[1] - .10 * (x - c[0])) / r[1]) ** p[1] + (np.abs(z - c[2]) / r[2]) ** p[2] + 1e-9) ** (1 / 3.) * r[1] - r[1], back - z, .006)
    b = [(c[i] - r[i] * 1.12 - .01, c[i] + r[i] * 1.12 + .01) for i in range(3)]
    b[2] = (back - .02, b[2][1])
    return solid(m, b, h, target, mat)


# ---------------------------------------------------------------- occlusione ambientale
def ao(P, N, scenes, rays=128, far=0.75, ground=0.0, seed=7, bias=0.004):
    """occlusione per vertice contro le reti in `scenes` (lista di (V,F)) e contro il suolo"""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    from embreex.rtcore_scene import EmbreeScene
    from embreex.mesh_construction import TriangleMesh
    sc = EmbreeScene()
    for V, F in scenes:
        TriangleMesh(sc, V[F].astype(np.float32))
    rng = np.random.default_rng(seed)
    i = np.arange(rays) + .5
    ph = np.pi * (1 + 5 ** .5) * i
    rr = np.sqrt(i / rays)
    loc = np.c_[rr * np.cos(ph), rr * np.sin(ph), np.sqrt(1 - rr ** 2)]
    T = np.cross(N, np.where(np.abs(N[:, :1]) < .8, [[1., 0, 0]], [[0, 1., 0]]))
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    B = np.cross(N, T)
    acc = np.zeros(len(P))
    O = (P + N * bias).astype(np.float32)
    rnd = rng.uniform(0, 2 * np.pi, len(P))
    for d in loc:
        c, s = np.cos(rnd), np.sin(rnd)
        D = (T * (d[0] * c - d[1] * s)[:, None] + B * (d[0] * s + d[1] * c)[:, None] + N * d[2]).astype(np.float32)
        t = sc.run(O, D, query='DISTANCE').astype(float)
        with np.errstate(divide='ignore', invalid='ignore'):
            tg = np.where(D[:, 1] < -1e-3, (ground - O[:, 1]) / D[:, 1], 1e9)
        t = np.where(t < 0, 1e9, t)
        # il suolo rimbalza un po' di luce: conta la metà
        w = np.maximum(np.clip(1 - t / far, 0, 1) ** .8, .55 * np.clip(1 - np.where(tg > 0, tg, 1e9) / far, 0, 1))
        acc += w
    return np.clip(1 - acc / rays, 0, 1)
