"""Porsche 911 GT3 R generazione 992: ricostruzione originale per la visualizzazione, nessun CAD né scansione.
Quote pubblicate: lunghezza 4619 mm, larghezza 2050 mm, passo 2507 mm, pneumatici 30/68-18 e 31/71-18.
Le altre quote sono lette dalle immagini di riferimento in scala sul passo e restano stimate."""
import numpy as np
from carlib import *
from common import *

WB, RF, RR = 2.507, .340, .355
AX = WB / 2
TRF, TRR = .848, .852
WF, WR = .30, .31
A = np.abs

# ---- cofano, parafanghi, spalle, cofano motore
XS = [0, .30, .50, .65, .78, .90, 1.02]
TOP = Net(XS, [
    (2.32, [.440, .438, .430, .420, .405, .385, .36]),
    (2.20, [.488, .486, .480, .480, .475, .455, .42]),
    (2.05, [.538, .535, .535, .562, .578, .560, .52]),
    (1.90, [.580, .575, .580, .630, .655, .635, .59]),
    (1.72, [.625, .618, .628, .692, .718, .698, .645]),
    (1.55, [.664, .654, .662, .728, .754, .734, .68]),
    (1.38, [.700, .688, .690, .750, .776, .756, .70]),
    (1.22, [.732, .718, .712, .760, .786, .766, .71]),
    (1.02, [.768, .754, .738, .766, .786, .764, .71]),
    (.80, [.792, .784, .770, .776, .784, .754, .70]),
    (.45, [.800, .797, .792, .790, .782, .744, .69]),
    (0, [.800, .800, .798, .794, .782, .742, .69]),
    (-.40, [.802, .802, .802, .800, .790, .754, .70]),
    (-.75, [.815, .815, .815, .815, .808, .782, .73]),
    (-1.05, [.840, .840, .840, .836, .826, .802, .752]),
    (-1.28, [.855, .855, .852, .845, .830, .806, .756]),
    (-1.52, [.858, .857, .850, .838, .816, .788, .738]),
    (-1.75, [.838, .836, .828, .812, .785, .752, .70]),
    (-1.93, [.815, .813, .805, .786, .752, .714, .665]),
    (-2.06, [.815, .812, .800, .768, .722, .682, .635]),
    (-2.16, [.824, .820, .800, .750, .695, .655, .61]),
    (-2.27, [.822, .816, .79, .735, .675, .635, .59])], su=.05, sv=.075)

MAIN = Shape2D(np.array([(-.5, 2.315), (0, 2.318), (.30, 2.308), (.55, 2.262), (.74, 2.175), (.88, 2.045), (.955, 1.88), (.965, 1.60), (.955, 1.20), (.945, .85),
                         (.940, .50), (.938, .15), (.942, -.15), (.958, -.42), (.990, -.70), (1.018, -1.00), (1.024, -1.28), (1.016, -1.58), (.985, -1.85), (.925, -2.04),
                         (.82, -2.165), (.62, -2.235), (.35, -2.258), (0, -2.262), (-.5, -2.262)]), s=.03)
FEND = Shape2D(np.array([(.50, 2.20), (.76, 2.155), (.90, 2.03), (.980, 1.86), (1.008, 1.60), (1.016, 1.28), (1.010, 1.02), (.996, .855), (.50, .855)]), s=.012)

# ---- padiglione 911
RY = Curve([(1.10, .70), (1.03, .775), (.92, .848), (.78, .930), (.64, 1.005), (.48, 1.080), (.32, 1.140), (.16, 1.184), (0, 1.214), (-.16, 1.232), (-.32, 1.238),
            (-.50, 1.230), (-.70, 1.203), (-.90, 1.160), (-1.10, 1.107), (-1.32, 1.037), (-1.55, .958), (-1.78, .876), (-1.98, .80), (-2.1, .74)], .045)
RW = Curve([(1.10, .16), (1.04, .34), (.96, .47), (.84, .585), (.70, .665), (.54, .715), (.35, .742), (.10, .752), (-.20, .752), (-.50, .742), (-.80, .715), (-1.05, .675),
            (-1.30, .615), (-1.55, .535), (-1.78, .440), (-1.98, .33), (-2.1, .25)], .045)


def cyl(y, z, y0, z0, r):
    return np.sqrt((y - y0) ** 2 + (z - z0) ** 2) - r


def lean(y, z):
    """fiancata: tumblehome sopra la spalla, leggera rientranza sopra la minigonna"""
    door = np.exp(-((z - .15) / .62) ** 4)
    return .30 * np.maximum(y - .60, 0) ** 2 + door * (.020 * np.exp(-((y - .27) / .10) ** 2)) - door * .028 * np.exp(-((y - .10) / .055) ** 2)


def shell(x, y, z):
    ax = A(x)
    top = (y - TOP(ax, z)) / TOP.slope(ax, z)
    le = lean(y, z)
    k = .075 + .075 * np.clip((2.2 - z) / .5, 0, 1) * np.clip((z + 2.3) / .4, 0, 1)
    main = smax(top, MAIN(x, z) + le, k)
    fend = smax(top, FEND(ax, z) + le, k)
    b = smin(main, fend, .008)
    b = smax(b, .070 - y, .03)
    # la coda rientra verso il basso
    return smax(b, -(z + 2.262 - .30 * np.maximum(.46 - y, 0)), .03)


def canopy(x, y, z):
    w, h, y0 = RW(z), RY(z), .56
    q = (A(x) / w) ** 2.7 + (np.maximum(y - y0, 0) / np.maximum(h - y0, .05)) ** 2.25
    d = (np.maximum(q, 1e-9) ** (1 / 2.4) - 1) * np.minimum(w, h - y0) * .95
    d = smax(d, y0 - .06 - y, .02)
    return np.maximum(d, np.maximum(z - 1.10, -2.10 - z))


# aperture frontali (x, y), presa posteriore, profilo laterale
MOUTH = Shape2D(rounded([(-.4, .118), (.765, .122), (.790, .165), (.690, .352), (.610, .372), (.52, .345), (-.4, .345)], [0, .03, .04, .045, .05, .05, 0]), s=.006)
INTAKE = Shape2D(rounded([(-.880, .715), (-.655, .712), (-.545, .395), (-.600, .385), (-.795, .535)], [.05, .025, .03, .03, .08]), s=.005)
HOODV = Shape2D(rounded([(-.4, 1.700), (.235, 1.660), (.345, 1.520), (.300, 1.385), (-.4, 1.385)], [0, .05, .05, .04, 0]), s=.006)


def body(x, y, z):
    ax = A(x)
    b = shell(x, y, z)
    # sfogo dietro il passaruota anteriore
    vent = np.maximum(np.maximum(A(z - .800 - .06 * (y - .45)) - .052, .895 - ax), np.maximum(y - .690, .215 - y))
    b = cut(b, vent, .010)
    b = cut(b, np.maximum(cyl(y, z, RF, AX, .372), .665 - ax), .009)
    b = cut(b, np.maximum(cyl(y, z, RR, -AX, .386), .665 - ax), .009)
    # bocche frontali con fondo incassato
    b = cut(b, np.maximum(np.maximum(MOUTH(ax, y), 1.9 - z), -(MAIN(x, z) + .055)), .014)
    # presa dietro la porta
    b = cut(b, np.maximum(np.maximum(INTAKE(z, y), .7 - ax), -(MAIN(x, z) + .050 + .05 * np.clip((z + .88) / .3, 0, 1))), .010)
    # sfogo radiatore sul cofano, più profondo verso il parabrezza
    dp = .012 + .045 * np.clip((1.70 - z) / .30, 0, 1)
    b = cut(b, np.maximum(HOODV(ax, z), TOP(ax, z) - dp - y), .008)
    # paraurti posteriore: vano scarichi e sfoghi dietro le ruote
    b = cut(b, np.maximum(np.maximum(ax - .445, A(y - .325) - .075), z + 2.03), .02)
    out = np.maximum(poly_sd(ax, y, rounded([(.60, .40), (.845, .445), (.885, .33), (.66, .30)], .03)), z + 1.98)
    b = cut(b, out, .012)
    b = cut(b, np.maximum(np.maximum(y - .235, z + 1.70), ax - 1.2), .02)
    # solco del fanale posteriore
    b = cut(b, np.maximum(np.maximum(A(y - .700) - .030, ax - .80), np.maximum(z + 2.0, -(MAIN(x, z) + .022))), .010)
    c = canopy(x, y, z)
    b = smin(b, c, .030)
    # feritoie del cofano motore
    for i in range(4):
        zc = -1.70 - .052 * i
        b = cut(b, np.maximum(np.maximum(A(z - zc) - .014, ax - .33 + .02 * i), np.maximum(TOPL(ax, z) - .020 - y, .7 - y)), .005)
    # condotti NACA sul tetto, ai lati della fascia
    return b


def TOPL(ax, z):
    """pelle superiore: la più alta fra spalle e padiglione"""
    w, h = RW(z), RY(z)
    r = np.clip(1 - (ax / w) ** 2.7, 0, 1) ** (1 / 2.25)
    return np.maximum(TOP(ax, z), .56 + (h - .56) * r)


BOUNDS = [(0, 1.08), (.045, 1.27), (-2.32, 2.36)]

# ================================================================ livrea, vetri, luci sulla pelle
sc = lambda pts: [(z * 1.035, .5 + (y - .5) * 1.035) for z, y in pts]
DARK = rounded(sc([(-1.17, .862), (-1.03, .982), (-.85, 1.034), (-.55, 1.078), (-.25, 1.112), (-.04, 1.112), (.115, 1.058), (.305, .948), (.485, .815), (-.50, .802), (-1.02, .828)]),
               [.02, .06, .05, .04, .05, .05, .05, .04, .02, .02, .05])
DOORW = rounded(sc([(-.490, .822), (-.525, 1.052), (-.25, 1.094), (-.05, 1.094), (.100, 1.040), (.285, .934), (.430, .830)]), [.02, .03, .04, .05, .05, .04, .02])
QUART = rounded(sc([(-1.120, .868), (-1.005, .962), (-.84, 1.012), (-.605, 1.046), (-.572, .842), (-.99, .846)]), [.02, .05, .04, .03, .02, .05])
WS = rounded([(1.50, .70), (.668, .800), (.225, 1.128), (.180, 1.182), (.180, 1.40), (1.50, 1.40)], [0, .03, .04, .03, 0, 0])
RW_ = rounded([(-.4, -.845), (.475, -.885), (.505, -.99), (.462, -1.36), (.395, -1.605), (-.4, -1.63)], [0, .06, .05, .08, .05, 0])
DOOR = rounded([(.655, .84), (.690, .30), (.640, .205), (-.300, .205), (-.405, .30), (-.480, .72), (-.500, .84)], [0, .05, .06, .05, .06, .06, 0])

LC = np.array([.715, .650, 1.800])
LN = np.array([.36, .60, .715]); LN = LN / np.linalg.norm(LN)
LU = np.cross([0, 1., 0], LN); LU /= np.linalg.norm(LU)
LV = np.cross(LN, LU)


def lamp_uv(x, y, z):
    d = [A(x) - LC[0], y - LC[1], z - LC[2]]
    return sum(d[i] * LU[i] for i in range(3)), sum(d[i] * LV[i] for i in range(3)), sum(d[i] * LN[i] for i in range(3))


def lamp(x, y, z, k=1.0):
    u, v, w = lamp_uv(x, y, z)
    r = np.sqrt((u / (.124 * k)) ** 2 + (v / (.154 * k)) ** 2)
    return np.maximum((r - 1) * .130 * k, A(w) - .13)


def skin(h=.006, target=30000, slim=0):
    V, F = polygonize(body, BOUNDS, h)
    V = project(body, V, 2, h * .6)
    V[A(V[:, 0]) < h * .3, 0] = 0
    V, F = decimate(V, F, target)
    lock = A(V[:, 0]) < 1e-3
    V[lock, 0] = 0
    V = project(body, V, 3, h, lock=lock)
    s = Skin(body, V, F, PAINT)
    canop = lambda x, y, z: np.maximum(canopy(x, y, z) - .010, TOP(A(x), z) + .002 - y)
    up = lambda x, y, z: np.maximum(.33 - y, TOPL(A(x), z) - .06 - y)
    # fascia centrale grafite con doppio filetto oro, dal muso alla coda
    band = lambda x, y, z: A(x) - (.150 + .030 * np.clip((z + .3) / 2.5, -.5, 1))
    s.paint(lambda x, y, z: np.maximum(band(x, y, z), .345 - y), GRAPH)
    s.line(lambda x, y, z: band(x, y, z) - .011, GOLD, .009, clip=lambda x, y, z: .345 - y)
    # fascia bassa in carbonio, filetto oro che sale verso la ruota posteriore
    sill = lambda x, y, z: (y - (.178 + .085 * np.clip((.70 - z) / 1.55, 0, 1) ** 1.6)) * .99
    side = lambda x, y, z: np.maximum(.80 - A(x), np.maximum(z - .92, -.92 - z))
    s.paint(lambda x, y, z: np.maximum(sill(x, y, z), side(x, y, z)), CARBON)
    s.line(lambda x, y, z: sill(x, y, z) - .010, GOLD, .008, clip=side)
    # vetri
    s.paint(lambda x, y, z: np.maximum(np.maximum(poly_sd(z, y, DARK), canop(x, y, z)), .3 - A(x)), BLACK)
    for q in (DOORW, QUART):
        s.paint(lambda x, y, z: np.maximum(np.maximum(poly_sd(z, y, q), canop(x, y, z)), .3 - A(x)), GLASS, [BLACK])
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, WS), canop(x, y, z)), BLACK)
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, WS) + .014, np.maximum(canop(x, y, z), z - 1.005 + .16 * A(x) ** 2 * 2)), GLASS, [BLACK])
    s.paint(lambda x, y, z: np.maximum(np.maximum(poly_sd(A(x), z, RW_), canopy(x, y, z) - .01), .86 - y), BLACK)
    s.paint(lambda x, y, z: np.maximum(np.maximum(poly_sd(A(x), z, RW_) + .014, canopy(x, y, z) - .01), .86 - y), GLASS, [BLACK])
    # fughe: porta, cofano, paraurti, cofano motore
    s.line(lambda x, y, z: poly_sd(z, y, DOOR), GAP, .004, [PAINT, GOLD, CARBON], clip=lambda x, y, z: np.maximum(y - .802, .72 - A(x)), edge=.024)
    hood = lambda x, y, z: poly_sd(A(x), z, rounded([(-.4, 2.10), (.38, 2.08), (.50, 1.98), (.555, 1.60), (.62, 1.02), (-.4, 1.02)], [0, .08, .10, .3, .05, 0]))
    s.line(hood, GAP, .0036, [PAINT, GRAPH, GOLD], clip=lambda x, y, z: np.maximum(.5 - y, 1.05 - z), edge=.024)
    s.line(lambda x, y, z: z - 1.665 - .55 * (y - .45), GAP, .0036, [PAINT, CARBON], clip=lambda x, y, z: np.maximum(np.maximum(.94 - A(x), y - .62), .16 - y), edge=.024)
    s.line(lambda x, y, z: poly_sd(A(x), z, rounded([(-.4, -1.66), (.44, -1.65), (.60, -1.80), (.66, -2.06), (-.4, -2.10)], [0, .06, .08, .05, 0])), GAP, .0036, [PAINT, GRAPH, GOLD], clip=lambda x, y, z: .74 - y, edge=.024)
    s.line(lambda x, y, z: y - (.615 + .10 * np.clip((-1.70 - z) / .3, 0, 1)), GAP, .0034, [PAINT], clip=lambda x, y, z: np.maximum(z + 1.655, .86 - A(x)), edge=.024)
    # labbri bassi dei passaruota: carbonio, come lo sfogo
    s.paint(lambda x, y, z: np.maximum(np.maximum(y - .700, .744 - z), np.maximum(z - .98, .80 - A(x))), CARBON, [PAINT, GOLD], edge=.022)
    s.paint(lambda x, y, z: np.maximum(np.maximum(y - .270, z + .84), np.maximum(-1.62 - z, .80 - A(x))), CARBON, [PAINT, GOLD], edge=.022)
    # maniglia e bocchettone
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, rounded([(-.40, .640), (-.40, .672), (-.27, .668), (-.255, .650)], .012)), .8 - A(x)), BLACK, [PAINT], edge=.012)
    # interni dei tagli
    s.paint(lambda x, y, z: np.minimum(np.maximum(cyl(y, z, RF, AX, .372) - .004, .650 - A(x)), np.maximum(cyl(y, z, RR, -AX, .386) - .004, .650 - A(x))), BLACK, edge=.028)
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(z - .800 - .06 * (y - .45)) - .056, .885 - A(x)), np.maximum(y - .694, .211 - y)), BLACK, edge=.02)
    s.paint(lambda x, y, z: np.maximum(MOUTH(A(x), y) - .016, 1.9 - z), CARBON)
    s.paint(lambda x, y, z: np.maximum(np.maximum(MOUTH(A(x), y) + .010, 1.9 - z), MAIN(x, z) + .048), GRILLE, [CARBON], edge=.028)
    s.paint(lambda x, y, z: np.maximum(INTAKE(z, y) - .002, .7 - A(x)), CARBON)
    s.paint(lambda x, y, z: np.maximum(np.maximum(INTAKE(z, y) + .008, .7 - A(x)), MAIN(x, z) + .035), GRILLE, [CARBON], edge=.022)
    s.paint(lambda x, y, z: np.maximum(HOODV(A(x), z) - .002, .4 - y), CARBON)
    s.paint(lambda x, y, z: np.maximum(np.maximum(HOODV(A(x), z) + .008, .4 - y), y - TOP(A(x), z) + .007), GRILLE, [CARBON], edge=.022)
    for i in range(4):
        zc = -1.70 - .052 * i
        s.paint(lambda x, y, z: np.maximum(np.maximum(A(z - zc) - .0155, A(x) - .332 + .02 * i), .7 - y), BLACK, edge=.024)
    # muso e coda: parte bassa in carbonio
    s.paint(lambda x, y, z: np.maximum(y - .112, 1.55 - z), CARBON, [PAINT, GRAPH, GOLD])
    s.paint(lambda x, y, z: np.maximum(y - (.455 - .16 * np.clip((A(x) - .55) / .45, 0, 1)), z + 1.62), CARBON, [PAINT, GRAPH, GOLD])
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(x) - .45, A(y - .325) - .080), z + 2.028), BLACK, [CARBON])
    # fanale posteriore: cornice scura, banda rossa continua, gruppi ai lati
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(y - .700) - .032, A(x) - .802), z + 1.985), BLACK, edge=.02)
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, rounded([(-2.21, .728), (-2.21, .655), (-1.98, .655), (-1.715, .705), (-1.80, .728)], [.01, .02, .03, .01, .02])), .74 - A(x)), LENS, [PAINT, BLACK], edge=.014)
    # fari ovali: cornice, vetro scuro, quattro punti luce
    s.paint(lambda x, y, z: lamp(x, y, z), GRAPH, edge=.012)
    s.paint(lambda x, y, z: lamp(x, y, z, .945), LENS, edge=.012)
    for i in (-1, 1):
        for j in (-1, 1):
            def blk(x, y, z, i=i, j=j):
                u, v, w = lamp_uv(x, y, z)
                a, b = u - .040 * i - .008 * j, v - .040 * j - .004
                return np.maximum(np.sqrt(np.maximum(A(a) - .017, 0) ** 2 + np.maximum(A(b) - .013, 0) ** 2) - .008, A(w) - .13)
            s.paint(blk, LEDW, [LENS], edge=.007)
    s.paint(lambda x, y, z: np.maximum(A(lamp(x, y, z, .87)) - .0028, A(lamp_uv(x, y, z)[2]) - .1), LEDW, [LENS], edge=.010)
    if slim:
        s.slim(slim)
    return s


def plan_x(z, off=0.0):
    """x della pianta esterna alla quota z"""
    xs = np.linspace(.3, 1.1, 1601)
    g = lambda q: np.minimum(MAIN(xs, np.full(1601, q)), FEND(xs, np.full(1601, q)))
    return np.array([xs[np.nonzero(g(q) <= off)[0][-1]] if (g(q) <= off).any() else .3 for q in np.atleast_1d(z)])


def parts():
    H, C = [], []
    # splitter con estremi rialzati
    xs = np.r_[np.linspace(0, .9, 26), .94, .972, .992]
    zf = Curve([(0, 2.356), (.35, 2.346), (.60, 2.306), (.78, 2.232), (.90, 2.130), (.96, 2.040), (.992, 1.95)], .02)
    yf = Curve([(0, .062), (.60, .064), (.80, .080), (.90, .108), (.96, .132), (.992, .138)], .025)
    S = []
    for x in xs:
        t = np.linspace(0, 1, 8)
        z0 = 1.86
        zc = zf(x) + (z0 - zf(x)) * t
        yc = yf(x) + (.064 - yf(x)) * np.clip(t * 1.6, 0, 1)
        th = .006 * np.sqrt(np.clip(t * 14, 0, 1)) + .0012
        S.append(np.r_[np.c_[np.full(8, x), yc + th, zc], np.c_[np.full(8, x), yc - th, zc][::-1]])
    H.append(fix_dir(grid_surf(np.array(S), CARBON, wrap=True, angle=45, cap='end')))
    H.append(ribbon(np.c_[xs[:-1], yf(xs[:-1]) + .0005, zf(xs[:-1]) + .0015], np.tile([0, 0, 1.], (len(xs) - 1, 1)), .0045, .004, GOLD))
    # bocche: montanti e traverse sul fondo
    for x, t in ((.475, -4),):
        H.append(rbox((x, .240, 2.250), (.013, .108, .032), CARBON, .006, rot('z', t)))
    for y in (.175, .235, .295):
        q = np.linspace(0, .775 - .55 * max(y - .175, 0), 18)
        H.append(ribbon(np.c_[q, np.full(18, y), front(q, .032)], np.array([fn_(v) for v in q]), .0075, .010, BLACK))
    # alette aerodinamiche agli angoli del paraurti
    for y0, y1, z0, z1, w in ((.232, .345, 2.120, 1.780, .050), (.150, .215, 2.090, 1.800, .046)):
        z = np.linspace(z0, z1, 14)
        t = np.linspace(0, 1, 14)
        x = plan_x(z) + w * .36
        H.append(ribbon(np.c_[x, y0 + (y1 - y0) * t ** 1.4, z], np.tile([.12, 1, .30], (14, 1)), w * np.sin(np.pi * np.clip(t * .82 + .12, 0, 1)) ** .5, .007, CARBON))
    # fondo, minigonne e lama con filetto
    fl = [(0, 2.0), (.655, 2.0), (.655, .87), (.93, .83), (.975, .55), (.975, -.55), (.985, -.86), (.655, -.88), (.655, -1.75), (0, -1.75)]
    H.append(fix_dir(plate(fl, .020, CARBON, .004, fn=lambda u, v, w: (u, .058 + w, v))))
    z = np.linspace(.74, -.84, 18)
    H.append(ribbon(np.c_[.985 + .010 * np.linspace(0, 1, 18), np.full(18, .066), z], np.tile([0, 1., 0], (18, 1)), .055, .009, CARBON))
    H.append(ribbon(np.c_[1.0125 + .010 * np.linspace(0, 1, 18), np.full(18, .0665), z], np.tile([1., 0, 0], (18, 1)), .005, .003, GOLD))
    # lamelle nello sfogo dietro il passaruota
    for i in range(5):
        y = .30 + .078 * i
        H.append(rbox((.935, y, .800 + .06 * (y - .45)), (.035, .0035, .044), CARBON, .003, rot('x', -28)))
    # estrattore: rampa, paratie, piastra superiore
    z = np.linspace(-1.60, -2.262, 12)
    t = (z[0] - z) / (z[0] - z[-1])
    y = .062 + .150 * t ** 1.3
    H.append(grid_surf(np.array([[(x, q, w) for x in np.linspace(0, .70, 6)] for q, w in zip(y, z)]), BLACK, angle=60))
    for x in (.235, .47, .70):
        po = np.r_[np.c_[z, y + .012], [(-2.275, .062), (-1.62, .046)]]
        H.append(fix_dir(plate(po, .010, CARBON, .003, fn=lambda u, v, w: (x + w, v, u))))
    H.append(rbox((.35, .226, -2.215), (.35, .010, .055), CARBON, .006))
    H.append(rbox((.775, .165, -2.10), (.075, .055, .012), CARBON, .008))
    # scarichi centrali gemelli
    pr = [(-.16, .049), (.0, .050), (.004, .047), (.0, .044), (-.10, .043), (-.10, .001)]
    H.append(move(lathe(pr[:4], ALU, 30), rot('y', 90), (.056, .325, -2.262)))
    H.append(move(lathe(pr[3:], BLACK, 30), rot('y', 90), (.056, .325, -2.262)))
    H.append(tube([(.13, .33, -2.09), (.42, .33, -2.09)], .058, GRAPH, 18))
    # firma luminosa posteriore: banda unica più due tratti nei gruppi
    q = np.linspace(0, .775, 26)
    zb = rear(q, .010)
    H.append(ribbon(np.c_[q, np.full(26, .712), zb - .004], np.array([rn(v) for v in q]), .0165, .010, LEDR))
    q = np.linspace(.50, .765, 12)
    H.append(ribbon(np.c_[q, np.full(12, .683), rear(q, .012) - .003], np.array([rn(v) for v in q]), .0070, .008, LEDR))
    H.append(rbox((.032, .565, -2.268), (.032, .020, .006), BLACK, .004))
    H.append(rbox((.024, .565, -2.273), (.024, .012, .005), LEDR, .003))
    # labbro del cofano motore
    q = np.linspace(0, .66, 16)
    H.append(ribbon(np.c_[q, .836 - .10 * np.clip((q - .40) / .26, 0, 1) ** 2, rear(q, -.004) + .024], np.tile([0, .5, -.86], (16, 1)), .018, .034, CARBON))
    # ala su supporti a collo di cigno
    xs = np.linspace(0, .945, 12)
    lead = lambda v: 1.158 - .012 * (v / .945) ** 2
    H.append(wing(xs, -2.055, lead(xs), .325, .105, .06, 11, CARBON))
    H.append(ribbon(np.c_[xs, lead(xs) + .0695, np.full(12, -2.374)], np.tile([0, .95, .3], (12, 1)), .010, .005, GOLD))
    ep = rounded([(-1.985, 1.215), (-2.02, 1.235), (-2.395, 1.250), (-2.415, 1.22), (-2.405, 1.045), (-2.33, .985), (-2.10, 1.0), (-1.99, 1.08)], [.02, .02, .02, .02, .05, .06, .06, .04])
    H.append(fix_dir(plate(ep, .010, CARBON, .003, fn=lambda u, v, w: (.950 + w, v, u))))
    H.append(fix_dir(plate(rounded([(-2.03, 1.205), (-2.03, 1.213), (-2.40, 1.226), (-2.40, 1.218)], .002), .013, GOLD, .002, fn=lambda u, v, w: (.950 + w, v, u))))
    c0 = curve3([(0, .80, -1.800), (0, .98, -1.812), (0, 1.13, -1.838), (0, 1.218, -1.905), (0, 1.238, -2.000), (0, 1.222, -2.110)], 30)[:, 1:]
    wd = np.interp(np.linspace(0, 1, 30), [0, .5, .8, 1], [.034, .026, .024, .020])
    T = np.gradient(c0, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    nn = np.c_[-T[:, 1], T[:, 0]]
    neck = np.r_[c0 + nn * wd[:, None], (c0 - nn * wd[:, None])[::-1]][:, ::-1]
    H.append(fix_dir(plate(neck, .013, CARBON, .004, fn=lambda u, v, w: (.467 + w, v, u))))
    H.append(rbox((.467, .815, -1.80), (.022, .012, .055), GRAPH, .006))
    # specchi
    H.append(mirror_shell((.925, .872, .385), (.096, .052, .098), .325, PAINT))
    H.append(fix_dir(plate(rounded([(.846, .826), (1.004, .842), (1.006, .918), (.844, .902)], .022), .004, MIRROR, .001, fn=lambda u, v, w: (u, v, .324 + w))))
    H.append(tube(curve3([(.735, .800, .44), (.80, .815, .425), (.875, .845, .40)], 8), np.linspace(.026, .018, 8), CARBON, 10, flat=.5))
    # tetto: botola, antenne, tergicristallo
    C.append(tube([(0, 1.232, -.62), (0, 1.40, -.68)], [.0035, .0015], BLACK, 6))
    C.append(tube([(.12, 1.22, -.72), (.12, 1.33, -.75)], [.0030, .0015], BLACK, 6))
    C.append(rbox((0, 1.243, -.50), (.030, .010, .055), GRAPH, .008))
    w = np.array([(x, RY(z) + .008, z) for x, z in ((.05, .985), (.03, .84), (.0, .64), (-.03, .44))])
    C.append(tube(curve3(w, 14), .0060, BLACK, 6))
    # ganci cofano e traino
    for z in (2.02,):
        H.append(move(lathe([(0, .013), (.004, .012), (.005, .001)], ALU, 16), rot('z', 90), (.44, float(TOP(np.array([.44]), np.array([z]))[0]) - .001, z)))
    H.append(rbox((.30, .392, float(front(np.array([.30]), .0)[0]) - .012), (.012, .010, .020), GOLD, .004))
    return join(*H), join(*C)


def front(xs, depth):
    zz = np.linspace(1.5, 2.4, 1801)
    return np.array([zz[np.nonzero(MAIN(np.full(1801, v), zz) <= -depth)[0][-1]] for v in np.atleast_1d(xs)])


def rear(xs, depth):
    zz = np.linspace(-2.4, -1.5, 1801)
    return np.array([zz[np.nonzero(MAIN(np.full(1801, v), zz) <= -depth)[0][0]] for v in np.atleast_1d(xs)])


def fn_(v):
    a = front(np.array([max(v - .01, -.4), v + .01]), .03)
    return np.array([-(a[1] - a[0]) / .02, 0, 1.])


def rn(v):
    a = rear(np.array([max(v - .01, -.4), v + .01]), .01)
    return np.array([(a[1] - a[0]) / .02, 0, -1.])


META = dict(title='Porsche 911 GT3 R (992)', wb=WB, trackF=2 * TRF, trackR=2 * TRR, rF=RF, rR=RR, wF=WF, wR=WR, floor=.048, len=4.62)


def build(h=.006, target=30000, slim=40000):
    s = skin(h, target, slim)
    half, centre = parts()
    return dict(half=join(s.part(), half), centre=centre, wheelF=wheel(RF, WF, 10, 'single', GRAPH), wheelR=wheel(RR, WR, 10, 'single', GRAPH),
                brakeF=brake(RF, WF, True), brakeR=brake(RR, WR, False, .180), hubF=(TRF, RF, AX), hubR=(TRR, RR, -AX),
                mats={**MATS, PAINT: ('Bianco perla', '#c6c8ca', .0, .30, 1, 0), GRAPH: ('Grafite', '#24272d', .45, .46, 0, 0)})
