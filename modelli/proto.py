"""Prototipo generico: sagoma neutra per le vetture non riconosciute. Non rappresenta alcuna marca:
proporzioni di classe Hypercar (5,0 × 2,0 × 1,06 m, passo 3150 mm), superfici semplici, nessun segno distintivo."""
import numpy as np
from carlib import *
from common import *

WB, RF, RR = 3.15, .355, .355
AX = WB / 2
TRF, TRR = .84, .825
WF, WR = .29, .34
A = np.abs

XS = [0, .25, .45, .60, .74, .88, 1.0]
TOP = Net(XS, [
    (2.55, [.275, .278, .300, .345, .385, .400, .385]),
    (2.40, [.318, .322, .360, .430, .485, .505, .485]),
    (2.20, [.368, .374, .430, .530, .598, .618, .592]),
    (2.00, [.415, .422, .492, .614, .692, .714, .682]),
    (1.80, [.458, .464, .536, .670, .756, .778, .742]),
    (1.575, [.500, .505, .566, .696, .784, .804, .766]),
    (1.35, [.538, .540, .580, .682, .764, .784, .748]),
    (1.10, [.572, .570, .586, .634, .690, .706, .676]),
    (.85, [.598, .592, .588, .592, .600, .598, .572]),
    (.50, [.612, .604, .594, .584, .572, .556, .530]),
    (.10, [.616, .608, .598, .588, .576, .560, .536]),
    (-.35, [.612, .605, .598, .592, .588, .580, .560]),
    (-.75, [.596, .590, .588, .604, .634, .642, .614]),
    (-1.10, [.570, .562, .566, .626, .722, .748, .710]),
    (-1.40, [.540, .532, .542, .630, .772, .806, .764]),
    (-1.70, [.508, .500, .514, .612, .766, .802, .760]),
    (-2.00, [.474, .468, .482, .574, .716, .750, .714]),
    (-2.25, [.446, .440, .454, .536, .650, .682, .652]),
    (-2.45, [.424, .420, .432, .500, .592, .620, .594])], su=.07, sv=.11)
MAIN = Shape2D(np.array([(-.5, 2.46), (0, 2.46), (.30, 2.452), (.55, 2.415), (.75, 2.335), (.89, 2.205), (.965, 2.03), (.995, 1.80), (1.0, 1.50), (.998, 1.15),
                         (.985, .85), (.968, .45), (.962, 0), (.968, -.45), (.985, -.85), (1.0, -1.20), (1.0, -1.70), (.99, -2.10), (.97, -2.36), (.93, -2.45), (-.5, -2.45)]), s=.035)
CW = Curve([(1.36, .10), (1.31, .17), (1.21, .27), (1.06, .365), (.90, .425), (.70, .468), (.45, .495), (.15, .502), (-.15, .492), (-.45, .462),
            (-.80, .400), (-1.15, .318), (-1.50, .232), (-1.85, .152), (-2.15, .095), (-2.35, .06)], .04)
CY = Curve([(1.2, .44), (-.8, .44), (-1.5, .38), (-2.0, .30), (-2.36, .22)], .05)
CH = Curve([(1.36, .50), (1.31, .556), (1.24, .602), (1.12, .672), (.98, .755), (.84, .832), (.70, .896), (.57, .942), (.42, .978), (.25, 1.002), (.05, 1.018),
            (-.15, 1.022), (-.45, 1.000), (-.80, .930), (-1.15, .832), (-1.50, .722), (-1.85, .618), (-2.15, .540), (-2.35, .49)], .045)
# asole sopra le ruote: lasciano vedere le fasce di temperatura
SLOT_F = Shape2D(rounded([(.715, 1.885), (.900, 1.885), (.900, 1.345), (.715, 1.345)], .035), s=.005)
SLOT_R = Shape2D(rounded([(.690, -1.235), (.905, -1.235), (.905, -1.865), (.690, -1.865)], .035), s=.005)
UNDERCUT = Shape2D(rounded([(1.06, 0), (1.06, .16), (.60, .275), (-.55, .275), (-1.06, .16), (-1.06, 0)], .07), s=.006)


def cyl(y, z, y0, z0, r):
    return np.sqrt((y - y0) ** 2 + (z - z0) ** 2) - r


def canopy(x, y, z):
    w, h, y0 = CW(z), CH(z), CY(z)
    q = (A(x) / w) ** 2.3 + (np.maximum(y - y0, 0) / (h - y0)) ** 2.05
    d = (np.maximum(q, 1e-9) ** (1 / 2.15) - 1) * np.minimum(w, h - y0) * .92
    d = smax(d, y0 - .06 - y, .02)
    d = np.maximum(d, z - 1.37)
    return smax(d, (-2.36 - z), .03)


def body(x, y, z):
    ax = A(x)
    top = (y - TOP(x, z)) / TOP.slope(x, z)
    side = MAIN(x, z) + .10 * np.maximum(.48 - y, 0) ** 2 + .20 * np.maximum(y - .52, 0) ** 2
    b = smax(top, side, .07 + .05 * np.clip((2.3 - z) / .6, 0, 1))
    b = smax(b, .060 - y, .03)
    b = cut(b, np.maximum(cyl(y, z, RF, AX, .395), .640 - ax), .010)
    b = cut(b, np.maximum(cyl(y, z, RR, -AX, .397), .620 - ax), .010)
    b = cut(b, np.maximum(SLOT_F(ax, z), .60 - y), .008)
    b = cut(b, np.maximum(SLOT_R(ax, z), .60 - y), .008)
    # bocca bassa unica, a tutta larghezza
    b = cut(b, np.maximum(np.maximum(A(y - .165) - .060 + .03 * np.clip((ax - .5) / .35, 0, 1), ax - .83), np.maximum(1.85 - z, -(MAIN(x, z) + .10))), .02)
    b = cut(b, np.maximum(UNDERCUT(z, y), .860 - ax), .03)
    # coda aperta sopra l'estrattore
    b = cut(b, np.maximum(np.maximum(z + 2.02 - .35 * np.maximum(y - .28, 0), ax - .70), np.maximum(.08 - y, y - .395)), .02)
    b = cut(b, np.maximum(np.maximum(z + 1.75, .60 - ax), y - .30), .03)
    return smin(b, canopy(x, y, z), .045)


BOUNDS = [(0, 1.06), (.03, 1.07), (-2.50, 2.52)]
WS = rounded([(1.50, .575), (.960, .606), (.620, .880), (.530, .976), (.515, 1.10), (1.50, 1.10)], [0, .02, .08, .03, 0, 0])
DARK = rounded([(1.06, .588), (.670, .905), (.548, .984), (.44, .950), (-.10, .932), (-.27, .890), (-.325, .80), (-.29, .674), (-.16, .640), (.72, .606)], [0, .02, .03, .04, .06, .06, .06, .05, .05, .02])
SIDEW = rounded([(.705, .668), (.500, .880), (.420, .914), (-.10, .902), (-.225, .858), (-.255, .725), (-.21, .668)], .035)


def lamp_y(ax):
    return .445 + .075 * np.maximum((ax - .56) / .35, 0)


def skin(h=.007, target=20000, slim=0):
    V, F = polygonize(body, BOUNDS, h)
    V = project(body, V, 2, h * .6)
    V[A(V[:, 0]) < h * .3, 0] = 0
    V, F = decimate(V, F, target)
    lock = A(V[:, 0]) < 1e-3
    V[lock, 0] = 0
    V = project(body, V, 3, h, lock=lock)
    s = Skin(body, V, F, PAINT)
    canop = lambda x, y, z: np.maximum(canopy(x, y, z) - .010, TOP(x, z) + .004 - y)
    # parte bassa in carbonio, con un solo filetto oro lungo il fianco
    belt = lambda x, y, z: y - (.300 + .035 * np.cos((z - .1) * 1.15))
    s.paint(lambda x, y, z: np.maximum(belt(x, y, z), z - 2.02 - .9 * np.maximum(A(x) - .5, 0)), CARBON)
    s.line(lambda x, y, z: belt(x, y, z) - .012, GOLD, .009, clip=lambda x, y, z: np.maximum(np.maximum(A(z) - 1.12, .80 - A(x)), .15 - y))
    s.line(lambda x, y, z: A(x) - (.165 + .035 * (2.5 - z)), GOLD, .008, [PAINT], clip=lambda x, y, z: np.maximum(1.33 - z, .30 - y))
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, DARK), canop(x, y, z)), BLACK)
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, WS), canop(x, y, z)), GLASS)
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, SIDEW), canop(x, y, z)), GLASS, [BLACK])
    s.line(lambda x, y, z: z - 1.02 + .25 * (y - .5), GAP, .004, [PAINT, GOLD], clip=lambda x, y, z: np.maximum(.33 - y, .60 - A(x)))
    s.line(lambda x, y, z: z + .60 + .10 * (y - .6), GAP, .004, [PAINT, GOLD], clip=lambda x, y, z: .33 - y)
    s.paint(lambda x, y, z: np.minimum(np.maximum(cyl(y, z, RF, AX, .395) - .0045, .625 - A(x)), np.maximum(cyl(y, z, RR, -AX, .397) - .0045, .605 - A(x))), BLACK, edge=.03)
    s.paint(lambda x, y, z: np.maximum(np.maximum(np.minimum(SLOT_F(A(x), z), SLOT_R(A(x), z)) - .003, y - (TOP(x, z) - .004)), .5 - y), CARBON, [PAINT, GOLD], edge=.03)
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(y - .165) - .075, A(x) - .85), np.maximum(1.85 - z, MAIN(x, z) + .012)), BLACK, edge=.03)
    # fanali: una lama scura con una linea di luce
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(y - lamp_y(A(x))) - .028, 1.95 - z), np.maximum(.560 - A(x), A(x) - .935)), LENS, [PAINT], edge=.014)
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(y - lamp_y(A(x)) - .010) - .0075, 1.95 - z), np.maximum(.580 - A(x), A(x) - .915)), LEDW, [LENS], edge=.012)
    # luci posteriori verticali
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(A(x) - .895) - .034, A(y - .520) - .075), z + 2.36), LENS, [PAINT], edge=.014)
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(A(x) - .895) - .012, A(y - .520) - .062), z + 2.36), LEDR, [LENS], edge=.012)
    if slim:
        s.slim(slim)
    return s


def parts():
    H, C = [], []
    xs = np.r_[np.linspace(0, .9, 22), .945, .975]
    zf = Curve([(0, 2.545), (.40, 2.530), (.66, 2.462), (.84, 2.345), (.94, 2.19), (.975, 2.05)], .03)
    S = []
    for x in xs:
        t = np.linspace(0, 1, 7)
        zc = zf(x) + (1.90 - zf(x)) * t
        th = .007 * np.sqrt(np.clip(t * 14, 0, 1)) + .0015
        S.append(np.r_[np.c_[np.full(7, x), .066 + th, zc], np.c_[np.full(7, x), .066 - th, zc][::-1]])
    H.append(fix_dir(grid_surf(np.array(S), CARBON, wrap=True, angle=45, cap='end')))
    for y in (.135, .170, .205):
        q = np.linspace(0, .78, 14)
        H.append(ribbon(np.c_[q, np.full(14, y), zf(q) - .165], np.tile([0, 0, 1.], (14, 1)), .006, .010, GRAPH))
    fl = [(0, 2.0), (.62, 2.0), (.62, 1.17), (.985, 1.12), (.985, .4), (.985, -.4), (.985, -1.13), (.62, -1.18), (.62, -1.9), (0, -1.9)]
    H.append(fix_dir(plate(fl, .022, CARBON, .004, fn=lambda u, v, w: (u, .058 + w, v))))
    # listelli delle asole
    for z0, x0, x1, n in ((1.615, .715, .900, 3), (-1.55, .690, .905, 3)):
        for i in range(n):
            z = z0 + (i - 1) * .135
            q = np.linspace(x0 - .01, x1 + .01, 5)
            y = TOP(q, np.full(5, z)) - .010
            H.append(ribbon(np.c_[q, y, np.full(5, z)], np.tile([0, .9, .44], (5, 1)), .013, .006, CARBON))
    # estrattore
    z = np.linspace(-1.60, -2.47, 12)
    t = (z[0] - z) / (z[0] - z[-1])
    y = .060 + .215 * t ** 1.35
    H.append(grid_surf(np.array([[(x, q, w) for x in np.linspace(0, .74, 6)] for q, w in zip(y, z)]), BLACK, angle=60))
    for x in (.74, .49, .245):
        po = np.r_[np.c_[z, y + .004], [(-2.485, .070), (-1.62, .045)]]
        H.append(fix_dir(plate(po, .010, CARBON, .003, fn=lambda u, v, w: (x + w, v, u))))
    H.append(rbox((.37, .282, -2.465), (.37, .008, .014), CARBON, .005))
    H.append(rbox((.09, .335, -2.24), (.09, .060, .19), GRAPH, .02))
    H.append(rbox((.032, .335, -2.436), (.032, .026, .006), LEDR, .004))
    # ala semplice con paratie
    q = np.linspace(0, .93, 10)
    H.append(wing(q, -2.12, .900, .290, .10, .055, 6, CARBON))
    H.append(wing(q, -2.392, .944, .095, .11, .05, 24, CARBON))
    H.append(ribbon(np.c_[q, np.full(10, .9885), np.full(10, -2.478)], np.tile([0, .92, .38], (10, 1)), .010, .004, GOLD))
    ep = rounded([(-1.94, .700), (-2.02, 1.035), (-2.47, 1.045), (-2.485, .86), (-2.36, .625)], [.02, .05, .03, .06, .02])
    H.append(fix_dir(plate(ep, .012, CARBON, .003, fn=lambda u, v, w: (.936 + w, v, u))))
    fin = rounded([(-.70, .90), (-1.05, .945), (-1.55, 1.020), (-2.20, 1.035), (-2.24, .98), (-2.10, .52), (-1.50, .60), (-.90, .78)], [.02, .15, .10, .03, .05, .02, .02, .02])
    C.append(fix_dir(plate(fin, .018, CARBON, .005, fn=lambda u, v, w: (w, v, u))))
    C.append(tube([(.02, 1.01, .20), (.02, 1.13, .17)], [.0035, .0018], BLACK, 6))
    # presa d'aria sul tetto
    m = lambda x, y, z: smax(smax(A(x) - .135 - .05 * np.clip((z + .5) / .5, -1, 0), y - (1.075 - .09 * np.clip((-.25 - z) / .55, 0, 1) ** 1.5), .05), np.maximum(z - .02, -.95 - z), .02)
    mo = lambda x, y, z: cut(smax(m(x, y, z), .90 - y, .01), np.maximum(np.maximum(A(x) - .112, A(y - 1.030) - .026), -.12 - z), .008)
    sc = solid(mo, [(-.18, .18), (.87, 1.10), (-.98, .05)], .009, 1500, CARBON)
    C.append(sc)
    w = np.array([(x, CH(z) + .006, z) for x, z in ((.02, 1.29), (.01, 1.12), (-.005, .92), (-.02, .74))])
    C.append(tube(curve3(w, 12), .0055, BLACK, 6))
    H.append(mirror_shell((.800, .850, 1.02), (.092, .042, .080), .982, CARBON, target=700))
    H.append(fix_dir(plate(rounded([(.724, .816), (.876, .830), (.878, .884), (.722, .870)], .018), .004, MIRROR, .001, fn=lambda u, v, w: (u, v, .981 + w))))
    H.append(tube(curve3([(.775, .68, 1.12), (.785, .76, 1.07), (.798, .825, 1.03)], 8), np.linspace(.020, .013, 8), CARBON, 8, flat=.5, up=(1, 0, 0)))
    return join(*H), join(*C)


META = dict(title='Prototipo generico', wb=WB, trackF=2 * TRF, trackR=2 * TRR, rF=RF, rR=RR, wF=WF, wR=WR, floor=.047, len=5.0)


def build(h=.007, target=18000, slim=22000):
    s = skin(h, target, slim)
    half, centre = parts()
    return dict(half=join(s.part(), half), centre=centre, wheelF=wheel(RF, WF, 6, 'single', GRAPH), wheelR=wheel(RR, WR, 6, 'single', GRAPH),
                brakeF=brake(RF, WF, True), brakeR=brake(RR, WR, False, .178), hubF=(TRF, RF, AX), hubR=(TRR, RR, -AX),
                mats={**MATS, PAINT: ('Argento satinato', '#8f969f', .35, .40, .7, 0), GRAPH: ('Grafite', '#24272d', .45, .46, 0, 0)})
