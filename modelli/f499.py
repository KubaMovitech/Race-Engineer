"""Ferrari 499P da gara (non Modificata): ricostruzione originale per la visualizzazione, nessun CAD né scansione.
Quote pubblicate: 5100 × 2000 × 1055 mm. Passo 3150 mm (limite LMH), pneumatici 29/71-18 e 34/71-18.
Tutto il resto è stimato dalle immagini di riferimento."""
import numpy as np
from carlib import *

WB, RF, RR = 3.15, .355, .355
AX = WB / 2
TRF, TRR = .84, .815           # centro ruota, stimati
WF, WR = .29, .34

# ---- superficie superiore: cofano, passaruota, pance (senza abitacolo)
XS = [0, .25, .45, .60, .72, .84, .94, 1.0]
TOP = Net(XS, [
    (2.58, [.335, .338, .365, .405, .440, .462, .475, .47]),
    (2.45, [.358, .362, .392, .438, .480, .505, .515, .505]),
    (2.30, [.386, .392, .428, .488, .540, .572, .580, .565]),
    (2.10, [.428, .434, .472, .553, .628, .672, .682, .655]),
    (1.90, [.470, .474, .512, .612, .706, .755, .762, .722]),
    (1.70, [.508, .510, .542, .650, .753, .803, .808, .762]),
    (1.55, [.535, .535, .560, .660, .766, .816, .820, .772]),
    (1.40, [.562, .558, .574, .652, .758, .808, .814, .766]),
    (1.22, [.592, .582, .582, .625, .715, .770, .782, .742]),
    (1.05, [.612, .600, .585, .600, .665, .715, .735, .705]),
    (.90, [.620, .610, .590, .572, .555, .535, .512, .485]),
    (.60, [.620, .612, .596, .582, .566, .548, .524, .497]),
    (.20, [.620, .615, .602, .590, .577, .561, .540, .515]),
    (-.20, [.620, .615, .606, .596, .585, .572, .555, .532]),
    (-.55, [.610, .605, .598, .592, .588, .584, .574, .552]),
    (-.85, [.590, .585, .572, .578, .606, .636, .640, .612]),
    (-1.10, [.565, .556, .538, .560, .652, .722, .732, .696]),
    (-1.35, [.535, .525, .505, .540, .688, .784, .794, .752]),
    (-1.58, [.505, .495, .476, .515, .692, .802, .812, .766]),
    (-1.80, [.475, .465, .446, .486, .660, .786, .797, .750]),
    (-2.00, [.445, .435, .418, .456, .610, .742, .756, .714]),
    (-2.20, [.415, .405, .390, .426, .552, .678, .695, .662]),
    (-2.42, [.385, .375, .362, .396, .490, .604, .624, .604])], su=.055, sv=.085)

# ---- pianta (x, z), metà sinistra chiusa sul lato opposto
FRONT = [(-.5, 2.50), (0, 2.505), (.25, 2.495), (.45, 2.462), (.62, 2.402), (.78, 2.312), (.90, 2.205), (.97, 2.07), (.995, 1.88)]
MAIN = Shape2D(np.array(FRONT + [(1.0, 1.60), (.998, 1.30), (.992, 1.06), (.962, .90), (.948, .60), (.945, .20), (.950, -.20), (.965, -.55),
                                 (.985, -.85), (1.0, -1.20), (1.0, -1.60), (.995, -1.95), (.985, -2.20), (.965, -2.40), (.93, -2.44), (-.5, -2.44)]), s=.03)
UNDER = Curve([(1.0, .32), (1.4, .33), (1.8, .315), (2.2, .292), (2.42, .280), (2.6, .275)], .04)

# ---- abitacolo e cofano motore: sezioni a superellisse
CW = Curve([(1.36, .10), (1.31, .17), (1.21, .27), (1.06, .365), (.90, .420), (.70, .462), (.45, .487), (.15, .495), (-.15, .487), (-.45, .462),
            (-.80, .405), (-1.15, .325), (-1.50, .240), (-1.85, .160), (-2.15, .100), (-2.35, .06)], .03)
CY = Curve([(1.2, .44), (-.8, .44), (-1.5, .38), (-2.0, .30), (-2.36, .22)], .05)
CH = Curve([(1.36, .52), (1.31, .572), (1.24, .612), (1.12, .676), (.98, .755), (.84, .828), (.70, .888), (.57, .928), (.42, .957), (.25, .974), (.05, .982),
            (-.15, .980), (-.45, .950), (-.80, .880), (-1.15, .790), (-1.50, .695), (-1.85, .605), (-2.15, .535), (-2.35, .49)], .035)
SCW = Curve([(.05, .165), (-.05, .172), (-.25, .165), (-.60, .118), (-.95, .070), (-1.30, .035)], .03)
SCH = Curve([(.05, 1.040), (-.06, 1.056), (-.2, 1.058), (-.6, 1.010), (-.95, .935), (-1.30, .85)], .04)

# fori sopra i passaruota (x, z): si vede la gomma, come sulla vettura da gara
HOLE_F = Shape2D(smooth_closed([(.800, 2.02), (.872, 1.93), (.888, 1.72), (.872, 1.50), (.815, 1.385), (.730, 1.43), (.690, 1.62), (.700, 1.84), (.740, 1.97)]), s=.006)
HOLE_R = Shape2D(smooth_closed([(.835, -1.10), (.875, -1.24), (.892, -1.48), (.885, -1.78), (.835, -2.02), (.735, -2.08), (.655, -1.98), (.640, -1.72), (.690, -1.42), (.765, -1.20)]), s=.006)
RAMP_F = Curve([(1.3, .60), (1.72, .62), (1.95, .675), (2.05, .74)], .02)
RAMP_R = Curve([(-2.1, .60), (-1.55, .62), (-1.30, .675), (-1.12, .73), (-1.0, .78)], .02)
SIDECUT = Shape2D(rounded([(.42, .0), (.42, .10), (.12, .275), (-.10, .312), (-.52, .300), (-.80, .245), (-1.03, .10), (-1.03, .0)], .05), s=.006)


def cyl(y, z, y0, z0, r):
    return np.sqrt((y - y0) ** 2 + (z - z0) ** 2) - r


def shell(x, y, z):
    """involucro esterno senza tagli"""
    top = (y - TOP(x, z)) / TOP.slope(x, z)
    lean = .10 * np.maximum(.50 - y, 0) ** 2 + .22 * np.maximum(y - .52, 0) ** 2
    side = MAIN(x, z) + lean
    k = .055 + .055 * np.clip((2.45 - z) / .6, 0, 1)
    b = smax(top, side, k)
    return smax(b, .058 - y, .03)


def canopy(x, y, z):
    w, h, y0 = CW(z), CH(z), CY(z)
    q = (np.abs(x) / w) ** 2.35 + (np.maximum(y - y0, 0) / (h - y0)) ** 2.1
    d = (np.maximum(q, 1e-9) ** (1 / 2.2) - 1) * np.minimum(w, h - y0) * .92
    d = smax(d, y0 - .06 - y, .02)
    d = np.maximum(d, z - 1.37)
    return smax(d, (-2.36 - z), .03)


def scoop(x, y, z):
    w, h = SCW(z), SCH(z)
    d = smax(np.abs(x) - w, y - h, .05)
    d = smax(d, .80 - y, .02)
    return smax(d, np.maximum(z - (.035 - .25 * (y - 1.0)), -1.30 - z), .012)


def body(x, y, z):
    ax = np.abs(x)
    b = shell(x, y, z)
    # canale fra passaruota anteriore e pancia: il bordo d'uscita del parafango resta libero
    slot = np.maximum(np.maximum(z - (1.125 - .10 * (y - .355)), (.945 + .22 * np.maximum(.60 - ax, 0)) - z), np.maximum(.50 - ax, .13 - y))
    b = cut(b, slot, .03)
    # sfogo superiore verso l'abitacolo
    trench = np.maximum(np.maximum(np.abs(z - 1.10) - .19, np.abs(ax - .545) - .075), .36 - y)
    b = cut(b, trench, .03)
    # vani ruota
    b = cut(b, np.maximum(cyl(y, z, RF, AX, .398), .615 - ax), .010)
    b = cut(b, np.maximum(cyl(y, z, RR, -AX, .400), .600 - ax), .010)
    # dietro la ruota posteriore la carrozzeria è aperta, sotto la coda del parafango
    tail = np.maximum(np.maximum(z + 1.62, .575 - ax), y - (TOP(x, z) - .045))
    tail = np.maximum(tail, ax - .975)
    b = cut(b, tail, .012)
    # tunnel fra cofano motore e parafanghi
    b = cut(b, np.maximum(np.maximum(z + 2.12 - .5 * np.maximum(y - .30, 0), ax - .60), .10 - y), .02)
    # fori con rampa in carbonio
    b = cut(b, np.maximum(HOLE_F(ax, z), RAMP_F(z) - y), .012)
    b = cut(b, np.maximum(HOLE_R(ax, z), RAMP_R(z) - y), .012)
    # muso sospeso sopra lo splitter
    nose = np.maximum(np.maximum(y - UNDER(z), 1.42 - z), ax - (.485 + .10 * np.clip(y - .10, 0, .3)))
    b = cut(b, nose, .022)
    # parte bassa dei parafanghi anteriori: rientro sopra lo splitter
    b = cut(b, np.maximum(y - (.125 + .02 * np.sin(6 * ax)), 1.98 - z), .02)
    # vano dei gruppi ottici, incassato
    b = cut(b, lamp_box(ax, y, z, .030), .010)
    # incavo laterale in carbonio
    b = cut(b, np.maximum(SIDECUT(z, y), .845 - ax), .022)
    c = canopy(x, y, z)
    b = smin(b, c, .034)
    s = scoop(x, y, z)
    b = smin(b, s, .035)
    mouth = np.maximum(np.maximum(np.abs(x) - .150, np.abs(y - 1.016) - .026), -.17 - z)
    b = cut(b, mouth, .010)
    # feritoie dietro la presa delle pance
    for i in range(3):
        zc = -.30 - .085 * i
        lv = np.maximum(np.abs(z - zc - .20 * (ax - .68)) - .013, np.abs(ax - .665) - .105 + .012 * i)
        b = cut(b, np.maximum(lv, .50 - y), .006)
    return b


def led_y(ax):
    return .405 + .135 * np.clip((ax - .42) / .5, 0, 1.2)


def lamp_box(ax, y, z, depth):
    """vano fari: segue la pianta del muso, profondo `depth`"""
    yl = led_y(ax)
    d = np.maximum(np.maximum(y - (yl - .012), (yl - .150 - .02 * np.clip((ax - .6) / .3, 0, 1)) - y), np.maximum(.585 + .25 * (yl - .012 - y) - ax, ax - .955))
    return np.maximum(np.maximum(d, 1.98 - z), -(MAIN(ax, z) + depth))


BOUNDS = [(0, 1.06), (.03, 1.10), (-2.52, 2.56)]


# ================================================================ livrea, vetri, fughe
from common import *

WS = rounded([(1.50, .575), (.965, .606), (.640, .868), (.548, .956), (.530, 1.10), (1.50, 1.10)], [0, .02, .08, .03, 0, 0])
DARK = rounded([(1.06, .588), (.690, .890), (.570, .964), (.47, .934), (-.08, .920), (-.245, .880), (-.300, .80), (-.270, .674), (-.16, .640), (.72, .606)], [0, .02, .03, .04, .06, .06, .06, .05, .05, .02])
SIDEW = rounded([(.725, .668), (.520, .868), (.440, .902), (-.09, .892), (-.205, .850), (-.235, .725), (-.195, .668)], .035)


def stripe(x, y, z):
    """piano inclinato: un solo taglio attraversa tetto, fianco e pancia"""
    return (z - (-1.437 + .70 * np.abs(x) + 1.0 * y)) / 1.578


def on_canopy(x, y, z):
    return np.maximum(canopy(x, y, z) - .012, scoop_near(x, y, z))


def scoop_near(x, y, z):
    return .010 - scoop(x, y, z)


def skin(h=.006, target=30000, slim=0):
    V, F = polygonize(body, BOUNDS, h)
    V = project(body, V, 2, h * .6)
    V[np.abs(V[:, 0]) < h * .3, 0] = 0
    V, F = decimate(V, F, target)
    lock = np.abs(V[:, 0]) < 1e-3
    V[lock, 0] = 0
    V = project(body, V, 3, h, lock=lock)
    s = Skin(body, V, F, PAINT)
    A = np.abs
    canop = lambda x, y, z: np.maximum(canopy(x, y, z) - .010, TOP(x, z) + .004 - y)
    # filetti oro
    low = lambda x, y, z: .17 - y
    s.line(stripe, GOLD, .018, clip=low)
    s.line(lambda x, y, z: stripe(x, y, z) + .025, GOLD, .006, clip=low)
    hood = lambda x, y, z: (A(x) - (.115 + .105 * (2.50 - z))) / 1.0055
    s.line(hood, GOLD, .010, [PAINT], clip=lambda x, y, z: np.maximum(1.34 - z, .33 - y))
    # pannello scuro davanti al parabrezza
    s.paint(lambda x, y, z: poly_sd(A(x), z, rounded([(-.3, 1.50), (.14, 1.49), (.30, 1.40), (.385, 1.18), (.43, .95), (-.3, .95)], .06)) + 0 * y, CARBON, [PAINT, GOLD])
    # vetri
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, DARK), canop(x, y, z)), BLACK)
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, WS), canop(x, y, z)), GLASS)
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, SIDEW), canop(x, y, z)), GLASS, [BLACK])
    # presa sul tetto e dorso in carbonio
    s.paint(lambda x, y, z: scoop(x, y, z) - np.minimum(.012, .4 * np.maximum(canopy(x, y, z), 0) + .004), CARBON)
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(x) - .158, A(y - 1.016) - .034), -.165 - z), BLACK, [CARBON])
    # fughe fra i pannelli
    s.line(lambda x, y, z: z + .640 + .10 * (y - .6), GAP, .004, [PAINT, GOLD, CARBON], clip=lambda x, y, z: .32 - y)
    s.line(lambda x, y, z: z - 1.86 + .10 * A(x), GAP, .004, [PAINT, GOLD], clip=lambda x, y, z: np.maximum(A(x) - .62, .4 - y))
    s.line(lambda x, y, z: z - (.60 - .35 * (y - .60)), GAP, .0035, [PAINT, GOLD], clip=lambda x, y, z: np.maximum(np.maximum(.30 - y, y - .69), .3 - A(x)))
    panel = rounded([(-.815, .245), (-.815, .445), (-1.03, .455), (-1.06, .245)], .02)
    s.line(lambda x, y, z: poly_sd(z, y, panel), GAP, .0032, [PAINT, GOLD], clip=lambda x, y, z: .8 - A(x))
    flap = rounded([(-.62, .885), (-.62, .74), (-.86, .70), (-.90, .82)], .025)
    s.line(lambda x, y, z: poly_sd(z, y, flap), GAP, .003, [PAINT], clip=lambda x, y, z: .1 - A(x))
    fill = lambda x, y, z: np.hypot((z + .74), (y - .80) * 1.05) - .034
    s.paint(lambda x, y, z: np.maximum(fill(x, y, z), .1 - A(x)), GRAPH, [PAINT])
    s.paint(lambda x, y, z: np.maximum(np.hypot((z + 1.02) / 1.9, y - .745) - .021, .1 - A(x)), BLACK, [PAINT])
    # scarichi annegati nel cofano motore
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, A(x), rounded([(-1.62, .10), (-1.70, .19), (-1.98, .17), (-2.08, .08), (-1.95, .055)], .03)), .45 - y), ALU, [PAINT])
    # interni dei tagli
    s.paint(lambda x, y, z: np.minimum(np.maximum(cyl(y, z, RF, AX, .398) - .0045, .600 - A(x)), np.maximum(cyl(y, z, RR, -AX, .400) - .0045, .585 - A(x))), BLACK, edge=.028)
    s.paint(lambda x, y, z: np.maximum(HOLE_F(A(x), z) - .003, y - (TOP(x, z) - .004)), CARBON, [PAINT, GOLD], edge=.022)
    s.paint(lambda x, y, z: np.maximum(HOLE_R(A(x), z) - .003, y - (TOP(x, z) - .004)), CARBON, [PAINT, GOLD], edge=.022)
    slot = lambda x, y, z: np.maximum(np.maximum(z - (1.125 - .10 * (y - .355)) - .004, (.945 + .22 * np.maximum(.60 - A(x), 0)) - .004 - z), np.maximum(.50 - A(x), .10 - y)) + np.where(y > .13, 0, 0)
    s.paint(slot, BLACK, [PAINT, GOLD, GAP], edge=.028)
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(z - 1.10) - .196, A(A(x) - .545) - .080), .34 - y), BLACK, [PAINT, GOLD, GAP], edge=.028)
    s.paint(lambda x, y, z: np.maximum(np.maximum(z + 1.615, .57 - A(x)), np.maximum(y - (TOP(x, z) - .040), A(x) - .977)), BLACK, [PAINT, GOLD], edge=.028)
    s.paint(lambda x, y, z: np.maximum(z + 2.116 - .5 * np.maximum(y - .30, 0), A(x) - .605), CARBON, [PAINT, GOLD], edge=.022)
    s.paint(lambda x, y, z: np.maximum(np.maximum(y - UNDER(z) - .005, 1.40 - z), A(x) - (.489 + .10 * np.clip(y - .10, 0, .3))), BLACK, [PAINT, GOLD], edge=.028)
    s.paint(lambda x, y, z: lamp_box(A(x), y, z, .034) - .003, LENS)
    s.paint(lambda x, y, z: np.maximum(SIDECUT(z, y) - .003, .82 - A(x)), CARBON)
    for i in range(3):
        zc = -.30 - .085 * i
        s.paint(lambda x, y, z: np.maximum(np.maximum(A(z - zc - .20 * (A(x) - .68)) - .015, A(A(x) - .665) - .107 + .012 * i), np.maximum(.50 - y, canopy(x, y, z) * -1 + .02)), BLACK, [PAINT, GOLD], edge=.02)
    # parte bassa in carbonio
    s.paint(lambda x, y, z: np.minimum(y - .085, np.maximum(y - (.20 + .10 * (2.1 - z)), 1.98 - z)), CARBON, [PAINT, GOLD], edge=.022)
    s.paint(lambda x, y, z: np.maximum(y - .20, np.maximum(z - 1.18, 1.0 - z)), CARBON, [PAINT, GOLD], edge=.022)
    if slim:
        s.slim(slim)
    return s


# ================================================================ pezzi aerodinamici e luci
def front_z(ax, depth):
    """z del muso alla distanza `depth` dentro la pianta"""
    zz = np.linspace(1.6, 2.6, 2001)
    return np.array([zz[np.nonzero(MAIN(np.full(2001, a), zz) <= -depth)[0][-1]] for a in np.atleast_1d(ax)])


def front_n(ax, depth=.0):
    e = .01
    zf = front_z(np.array([ax - e, ax + e]), depth)
    n = np.array([-(zf[1] - zf[0]) / (2 * e), 0, 1.])
    return n / np.linalg.norm(n)


def parts():
    H, C = [], []
    # splitter ondulato, sospeso al muso con due pilastrini
    xs = np.r_[np.linspace(0, .9, 28), .93, .955, .972]
    zf = Curve([(0, 2.575), (.3, 2.568), (.55, 2.535), (.75, 2.465), (.88, 2.375), (.94, 2.30), (.972, 2.20)], .02)
    yf = Curve([(0, .092), (.18, .088), (.40, .062), (.60, .050), (.78, .058), (.92, .082), (.972, .094)], .03)
    S = []
    for x in xs:
        z1, y1 = zf(x), yf(x)
        z0 = 1.93
        t = np.linspace(0, 1, 9)
        zc = z1 + (z0 - z1) * t
        yc = y1 + (.052 - y1) * np.clip(t * 1.15, 0, 1) ** .8
        th = .006 * np.sqrt(np.clip(t * 14, 0, 1)) + .0012
        S.append(np.r_[np.c_[np.full(9, x), yc + th, zc], np.c_[np.full(9, x), yc - th, zc][::-1]])
    H.append(fix_dir(grid_surf(np.array(S), CARBON, wrap=True, angle=45, cap='end')))
    H.append(ribbon(np.c_[xs[:-1], yf(xs[:-1]) + .0005, zf(xs[:-1]) + .0015], np.tile([0, 0, 1.], (len(xs) - 1, 1)), .0045, .004, GOLD))
    for x in (.20,):
        H.append(fix_dir(plate(rounded([(2.36, .07), (2.30, .30), (2.22, .30), (2.22, .06)], .01), .010, CARBON, .003, fn=lambda u, v, w: (x + w, v, u))))
    # derive agli angoli dello splitter
    H.append(fix_dir(plate(rounded([(2.29, .085), (1.99, .10), (1.985, .215), (2.10, .20)], .02), .008, CARBON, .002, fn=lambda u, v, w: (.988 + w + .02 * (u - 2.1), v, u))))
    # interno del muso: masse radianti e convogliatore
    H.append(rbox((.20, .175, 1.60), (.24, .10, .02), GRILLE, .01, rot('x', 28)))
    # fondo in carbonio fra le ruote
    fl = [(0, 2.0), (.60, 2.0), (.60, 1.17), (.985, 1.10), (.985, .55), (.965, 0), (.975, -.6), (.985, -1.13), (.60, -1.18), (.60, -1.9), (0, -1.9)]
    H.append(fix_dir(plate(fl, .022, CARBON, .004, fn=lambda u, v, w: (u, .044 + w, v))))
    H.append(ribbon(np.array([[.990, .052, z] for z in np.linspace(1.06, -1.10, 16)]) + np.array([[.0 - .018 * np.exp(-((z - 0) / .5) ** 2), 0, 0] for z in np.linspace(1.06, -1.10, 16)]),
                    np.tile([1., 0, 0], (16, 1)), .005, .004, GOLD))
    # estrattore
    z = np.linspace(-1.55, -2.47, 14)
    t = (z[0] - z) / (z[0] - z[-1])
    y = .050 + .235 * t ** 1.35
    S = np.array([[(x, q, w) for x in np.linspace(0, .73, 6)] for q, w in zip(y, z)])
    H.append(grid_surf(S, BLACK, angle=60))
    for x, m in ((.73, CARBON), (.50, CARBON), (.27, CARBON)):
        po = np.r_[np.c_[z, y + .004], [(-2.485, .050 if x == .73 else .085), (-1.60, .035)]]
        H.append(fix_dir(plate(po, .010, m, .003, fn=lambda u, v, w: (x + w, v, u))))
    H.append(rbox((.365, .292, -2.465), (.365, .008, .014), CARBON, .005))
    # struttura posteriore: cambio, attenuatore, luce antinebbia
    H.append(rbox((.075, .33, -2.18), (.075, .085, .17), GRAPH, .025))
    H.append(rbox((.05, .345, -2.40), (.05, .055, .07), CARBON, .02))
    H.append(rbox((.034, .345, -2.474), (.034, .030, .006), LEDR, .004))
    for y0, y1 in ((.30, .33), (.47, .40)):
        H.append(tube(curve3([(.10, y0, -1.98), (.36, (y0 + y1) / 2, -1.80), (.62, y1, -1.60)], 8), .012, GRAPH, 8))
    # paratie in carbonio dietro le ruote posteriori
    H.append(fix_dir(plate(rounded([(-2.00, .555), (-2.415, .575), (-2.50, .49), (-2.50, .27), (-2.37, .115), (-1.985, .10), (-2.03, .33)], .025), .010, CARBON, .003, fn=lambda u, v, w: (.980 + w, v, u))))
    H.append(fix_dir(plate(rounded([(-2.0, .10), (-2.36, .115), (-2.44, .24), (-2.40, .34), (-2.10, .30)], .03), .008, CARBON, .002, fn=lambda u, v, w: (.76 + w, v, u))))
    # barra luminosa a tutta larghezza
    q = curve3([(0, .604, -2.478), (.35, .604, -2.477), (.70, .606, -2.468), (.90, .611, -2.440), (.992, .616, -2.395)], 30)
    H.append(tube(q, .030, PAINT, 12, caps=True, flat=.36, up=(0, 1, 0)))
    H.append(ribbon(q + [0, .001, -.0285], np.tile([0, 0, -1.], (30, 1)), .0115, .008, LEDR))
    H.append(rbox((.30, .52, -2.40), (.007, .085, .02), CARBON, .004, rot('x', 14)))
    # ala: piano principale e flap, taglio centrale nella pinna
    xs = np.linspace(0, .938, 12)
    H.append(wing(xs, -2.115, .862, .275, .10, .055, 5, CARBON))
    H.append(wing(xs, -2.375, .905, .098, .11, .05, 24, CARBON))
    H.append(ribbon(np.c_[xs, np.full(12, .9512), np.full(12, -2.4655)], np.tile([0, .92, .38], (12, 1)), .012, .004, GOLD))
    # paratie dell'ala con feritoie, appoggiate sui parafanghi
    ep = rounded([(-1.70, .775), (-1.985, 1.035), (-2.045, 1.050), (-2.415, 1.045), (-2.448, 1.015), (-2.448, .845), (-2.33, .70), (-2.36, .640), (-1.93, .700)], [.02, .04, .03, .03, .02, .04, .03, .02, .02])
    sl = [rounded([(-1.925 - d, .735 - .02 * i), (-1.965 - d, .730 - .02 * i), (-2.065 - d, .835), (-2.030 - d, .845)], .009, 4) for i, d in enumerate((0, .085, .170))]
    H.append(fix_dir(plate(ep, .012, CARBON, .003, holes=sl, fn=lambda u, v, w: (.944 + w, v, u))))
    H.append(fix_dir(plate(rounded([(-2.06, .868), (-2.448, .884), (-2.448, .900), (-2.045, .884)], .004), .015, GOLD, .002, fn=lambda u, v, w: (.944 + w, v, u))))
    # pinna dorsale
    fin = rounded([(-.80, .86), (-1.02, .905), (-1.40, .905), (-1.60, 1.035), (-1.66, 1.050), (-2.315, 1.050), (-2.345, 1.02), (-2.345, .90), (-2.20, .70), (-2.16, .50), (-1.60, .55), (-.90, .70)],
                  [.02, .08, .10, .05, .04, .03, .03, .06, .05, .02, .02, .02])
    C.append(fix_dir(plate(fin, .018, CARBON, .005, fn=lambda u, v, w: (w, v, u))))
    C.append(ribbon(np.array([[0, 1.0515, z] for z in np.linspace(-1.68, -2.30, 6)]), np.tile([0, 1., 0], (6, 1)), .010, .004, GOLD))
    # alette ai lati della presa, telecamera, antenne
    H.append(fix_dir(plate(rounded([(.0, .945), (-.08, 1.030), (-.36, 1.028), (-.42, .935)], .03), .006, CARBON, .002, fn=lambda u, v, w: (.262 + w - .35 * (v - .95), v, u))))
    C.append(rbox((0, 1.083, -.30), (.020, .028, .045), BLACK, .012))
    C.append(rbox((0, 1.112, -.29), (.055, .012, .032), GRAPH, .010))
    C.append(tube([(.02, .97, .42), (.02, 1.085, .39)], [.0035, .0018], BLACK, 6))
    C.append(tube([(-.05, .97, .36), (-.05, 1.065, .34)], [.0030, .0018], BLACK, 6))
    # tergicristallo
    w = np.array([(x, 0, z) for x, z in ((.02, 1.29), (.01, 1.12), (-.005, .92), (-.02, .74))])
    w[:, 1] = [CH(z) + .006 for z in w[:, 2]]
    C.append(tube(curve3(w, 14), .0055, BLACK, 6))
    # specchi su stelo, con piega verso il parafango
    H.append(mirror_shell((.800, .862, 1.0), (.094, .043, .080), .962, CARBON))
    H.append(fix_dir(plate(rounded([(.722, .826), (.878, .842), (.880, .898), (.720, .882)], .018), .004, MIRROR, .001, fn=lambda u, v, w: (u, v, .961 + w))))
    H.append(tube(curve3([(.735, .70, 1.10), (.765, .775, 1.06), (.795, .835, 1.02)], 10), np.linspace(.024, .014, 10), CARBON, 10, flat=.5, up=(1, 0, 0)))
    # luci diurne lungo il bordo del cofano, matrice e colonna di LED nel vano
    a = np.linspace(.425, .915, 26)
    zl = front_z(a, .004)
    n = np.array([front_n(v) for v in a])
    H.append(ribbon(np.c_[a, led_y(a) - .004, zl] + n * .003, n, np.interp(a, [.425, .52, .915], [.005, .017, .021]), .010, LEDW))
    for i in range(3):
        for j in range(3):
            v = .645 + .045 * i
            H.append(disc(np.r_[v, led_y(v) - .043 - .035 * j, front_z(v, .0295)[0]] + front_n(v) * .004, front_n(v), .0142, LEDW, .3, 12))
    for i in range(2):
        for j in range(3):
            v = .868 + .034 * i
            H.append(disc(np.r_[v, led_y(v) - .046 - .035 * j, front_z(v, .0295)[0]] + front_n(v) * .004, front_n(v), .0125, LEDW, .3, 12))
    # gancio traino e prese piccole sul muso
    H.append(rbox((.045, .322, 2.478), (.045, .018, .012), GRILLE, .006))
    return join(*H), join(*C)


META = dict(title='Ferrari 499P', wb=WB, trackF=2 * TRF, trackR=2 * TRR, rF=RF, rR=RR, wF=WF, wR=WR, floor=.058, len=5.10)


def build(h=.006, target=30000, slim=40000):
    s = skin(h, target, slim)
    half, centre = parts()
    return dict(half=join(s.part(), half), centre=centre, wheelF=wheel(RF, WF, 5, 'twin'), wheelR=wheel(RR, WR, 5, 'twin'),
                brakeF=brake(RF, WF, True), brakeR=brake(RR, WR, False, .178), hubF=(TRF, RF, AX), hubR=(TRR, RR, -AX),
                mats={**MATS, PAINT: ('Rosso corsa', '#b4121b', .0, .32, 1, 0)})
