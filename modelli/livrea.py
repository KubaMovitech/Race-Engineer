"""Numeri e scritte come geometria: poligoni piani in metri (u verso destra, v verso il basso), ritagliati l'uno nell'altro e
calati sulla carrozzeria. Le lettere sono disegnate qui: nessun font, nessun logo. L'app non ha bisogno di immagini."""
import numpy as np
from carlib import ccw, normals, poly_sd, project, rounded

_a, _b = .30, .20   # spessore delle aste, rispetto a larghezza e altezza della lettera
# contorno e occhiello di ogni lettera nel riquadro unitario
LETTERE = {
    'H': ([(0, 0), (_a, 0), (_a, .40), (1 - _a, .40), (1 - _a, 0), (1, 0), (1, 1), (1 - _a, 1), (1 - _a, .60), (_a, .60), (_a, 1), (0, 1)],),
    'Y': ([(0, 0), (.34, 0), (.50, .36), (.66, 0), (1, 0), (.65, .62), (.65, 1), (.35, 1), (.35, .62)],),
    'P': ([(0, 0), (.78, 0), (1, .14), (1, .50), (.78, .64), (_a, .64), (_a, 1), (0, 1)], [(_a, _b), (.62, _b), (.70, .25), (.70, .39), (.62, .44), (_a, .44)]),
    'E': ([(0, 0), (1, 0), (1, _b), (_a, _b), (_a, .40), (.90, .40), (.90, .60), (_a, .60), (_a, 1 - _b), (1, 1 - _b), (1, 1), (0, 1)],),
    'R': ([(0, 0), (.78, 0), (1, .14), (1, .46), (.84, .59), (1, 1), (.67, 1), (.52, .62), (_a, .62), (_a, 1), (0, 1)], [(_a, _b), (.62, _b), (.70, .25), (.70, .37), (.62, .42), (_a, .42)]),
    'C': ([(.22, 0), (.78, 0), (1, .15), (1, .35), (.70, .35), (.70, .25), (.62, _b), (.38, _b), (_a, .25), (_a, .75), (.38, .80), (.62, .80), (.70, .75), (.70, .65), (1, .65), (1, .85), (.78, 1), (.22, 1), (0, .85), (0, .15)],),
    'A': ([(0, 1), (.33, 0), (.67, 0), (1, 1), (.70, 1), (.645, .81), (.355, .81), (.30, 1)], [(.41, .62), (.50, .27), (.59, .62)]),
    'L': ([(0, 0), (_a, 0), (_a, .80), (1, .80), (1, 1), (0, 1)],),
    'M': ([(0, 0), (.28, 0), (.50, .48), (.72, 0), (1, 0), (1, 1), (.74, 1), (.74, .46), (.58, .82), (.42, .82), (.26, .46), (.26, 1), (0, 1)],),
    '4': ([(.52, 0), (.84, 0), (.84, .60), (1, .60), (1, .80), (.84, .80), (.84, 1), (.55, 1), (.55, .80), (0, .80), (0, .60)], [(.55, .60), (.55, .28), (.27, .60)]),
    '9': ([(.22, 0), (.78, 0), (1, .15), (1, .85), (.78, 1), (.08, 1), (.08, .80), (.62, .80), (.70, .74), (.70, .64), (.22, .64), (0, .49), (0, .15)], [(_a, .20), (.70, .20), (.70, .45), (_a, .45)]),
}


class Disegno:
    """poligoni in ordine di pittura; materiale None = buco"""
    def __init__(s):
        s.L = []

    def poly(s, q, m):
        s.L.append((np.asarray(q, float), m))

    def box(s, a, b, c, d, m, r=.004):
        s.poly(rounded([(a, b), (c, b), (c, d), (a, d)], r, 3), m)

    def ellisse(s, cx, cy, rx, ry, m, n=56):
        t = np.linspace(0, 2 * np.pi, n, endpoint=False)
        s.poly(np.c_[cx + rx * np.cos(t), cy + ry * np.sin(t)], m)

    def testo(s, t, a, b, c, d, m, sotto, shear=0., gap=.16):
        """lettere stirate nel riquadro a,b,c,d; `sotto` è il colore che si vede negli occhielli"""
        e = abs(shear) * (d - b)
        w = (c - a - e) / (len(t) + gap * (len(t) - 1))
        for i, k in enumerate(t):
            for j, q in enumerate(LETTERE[k]):
                q = np.array(q)
                s.poly(np.c_[a + (i * (1 + gap) + q[:, 0]) * w + shear * (1 - q[:, 1]) * (d - b), b + q[:, 1] * (d - b)], sotto if j else m)

    def numero51(s, a, b, c, d, m, t):
        """51 squadrato con le grazie, aste spesse t"""
        W, H = c - a, d - b
        w, y, q = W * .455, H * .385, t * 1.1
        s.poly(rounded([(a + u, b + v) for u, v in [(0, 0), (w * .96, 0), (w * .96, t), (q, t), (q, y), (w, y), (w, H), (0, H), (0, H - t), (w - q, H - t), (w - q, y + t), (0, y + t)]], t * .16, 3), m)
        x = W - w
        k = x + w * .54
        s.poly(rounded([(a + u, b + v) for u, v in [(k - t * .3, 0), (k + t * .58, 0), (k + t * .58, H - t), (W, H - t), (W, H), (x, H), (x, H - t), (k - t * .58, H - t), (k - t * .58, H * .13 + t), (x + w * .02, H * .20 + t), (x + w * .02, H * .20)]], t * .14, 3), m)

    def triangoli(s, passo):
        """partizione del piano nei colori visibili, con punti interni ogni `passo` metri per seguire la curvatura"""
        import bpy  # noqa: F401  (rende disponibile mathutils)
        from mathutils import Vector
        from mathutils.geometry import delaunay_2d_cdt
        V, F = [], []
        for q, _ in s.L:
            q = np.array(ccw(q))
            n = np.roll(q, -1, 0) - q
            k = np.maximum(1, np.ceil(np.linalg.norm(n, axis=1) / passo)).astype(int)
            p = np.vstack([q[i] + n[i] * np.arange(k[i])[:, None] / k[i] for i in range(len(q))])
            F.append(list(range(len(V), len(V) + len(p))))
            V += p.tolist()
        A = np.array(V)
        lo, hi = A.min(0), A.max(0)
        g = np.stack(np.meshgrid(*[np.linspace(lo[i], hi[i], int((hi[i] - lo[i]) / passo) + 2) for i in (0, 1)], indexing='ij'), -1).reshape(-1, 2)
        far = np.min([np.abs(poly_sd(g[:, 0], g[:, 1], q)) for q, _ in s.L], axis=0) > passo * .35
        V += g[far].tolist()
        P, _, T, _, _, src = delaunay_2d_cdt([Vector(v) for v in V], [], F, 0, 1e-6)
        k = [i for i, o in enumerate(src) if o and s.L[max(o)][1] is not None]
        return np.array([tuple(v) for v in P]), np.array([T[i] for i in k]), np.array([s.L[max(src[i])][1] for i in k])


def cala(f, P, D, reach=.30, off=.0022):
    """punti spostati lungo D fino alla superficie f = 0, poi rialzati di `off`; restituisce anche le normali e chi ha toccato"""
    D = np.broadcast_to(D, P.shape)
    ts = np.arange(0, reach, .003)
    prev, hit = f(*P.T), np.full(len(P), np.nan)
    for t in ts[1:]:
        v = f(*(P + D * t).T)
        k = np.isnan(hit) & (v < 0) & (prev >= 0)
        hit[k] = t - .003 * (-v[k]) / (prev[k] - v[k])
        prev = v
    ok = ~np.isnan(hit)
    Q = P + D * np.nan_to_num(hit)[:, None]
    Q[ok] = project(f, Q[ok], 2, .003)
    N = normals(f, Q)
    return Q + N * off, N, ok


def toppa(dis, passo, f, alza, reach=.30):
    """pezzo di carrozzeria con i colori del disegno. alza(u, v) -> punti di partenza e direzione di discesa"""
    U, F, M = dis.triangoli(passo)
    P, D = alza(U[:, 0], U[:, 1])
    Q, N, ok = cala(f, P, D, reach)
    E = lambda X: np.max([np.linalg.norm(X[F[:, i]] - X[F[:, (i + 1) % 3]], axis=1) for i in range(3)], axis=0)
    k = ok[F].all(1) & (E(Q) < 2.5 * E(U) + .004)    # niente triangoli a cavallo di un taglio
    F, M = F[k], M[k]
    n = np.cross(Q[F[:, 1]] - Q[F[:, 0]], Q[F[:, 2]] - Q[F[:, 0]])
    r = (n * N[F].mean(1)).sum(1) < 0
    F[r] = F[r][:, ::-1]
    use, inv = np.unique(F.ravel(), return_inverse=True)
    return dict(P=Q[use], N=N[use], F=inv.reshape(-1, 3), M=M)
