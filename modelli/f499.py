"""Ferrari 499P da gara (non Modificata) con i colori della 51: ricostruzione originale per la visualizzazione, nessun CAD né scansione.
Quote pubblicate: 5100 × 2000 × 1055 mm (altezza al tetto). Passo 3150 mm (limite LMH), pneumatici 29/71-18 e 34/71-18.
Il resto è misurato per triangolazione su fotografie della vettura; coda, fondo e interno delle bocche sono stimati a occhio."""
import numpy as np
from carlib import *
from common import *
from livrea import Disegno, toppa

YEL, WHITE, BLUE, SPR, SPG, GREY = range(18, 24)   # colori in più rispetto a common.MATS

WB, RF, RR = 3.15, .355, .355
AX = WB / 2
TRF, TRR = .84, .815           # centro ruota, stimati
WF, WR = .29, .34

# ---- superficie superiore: cofano, passaruota, pance (senza abitacolo)
XS = [0, .25, .45, .60, .72, .84, .94, 1.0]
TOP = Net(XS, [
    (2.62, [.305, .305, .315, .330, .345, .355, .365, .365]),
    (2.52, [.385, .382, .372, .380, .398, .412, .418, .408]),
    (2.40, [.455, .451, .440, .446, .468, .484, .486, .468]),
    (2.27, [.514, .510, .500, .508, .540, .566, .570, .548]),
    (2.10, [.578, .574, .563, .574, .618, .660, .670, .640]),
    (1.90, [.628, .624, .608, .628, .692, .742, .752, .714]),
    (1.72, [.654, .649, .628, .650, .742, .796, .804, .760]),
    (1.55, [.660, .654, .628, .656, .760, .816, .822, .774]),
    (1.40, [.660, .652, .624, .648, .752, .808, .814, .766]),
    (1.22, [.655, .645, .614, .625, .714, .770, .782, .742]),
    (1.05, [.645, .634, .604, .604, .665, .715, .735, .705]),
    (.90, [.640, .628, .598, .575, .555, .535, .512, .485]),
    (.60, [.630, .620, .598, .582, .566, .548, .524, .497]),
    (.20, [.620, .615, .602, .590, .577, .561, .540, .515]),
    (-.20, [.620, .615, .606, .596, .585, .572, .555, .532]),
    (-.55, [.610, .605, .598, .592, .588, .584, .574, .552]),
    (-.85, [.590, .585, .572, .578, .606, .640, .648, .618]),
    (-1.10, [.565, .556, .538, .560, .655, .738, .752, .712]),
    (-1.35, [.535, .525, .505, .540, .695, .806, .820, .776]),
    (-1.50, [.505, .495, .476, .518, .700, .822, .838, .790]),
    (-1.65, [.490, .480, .460, .500, .680, .806, .824, .776]),
    (-1.82, [.470, .460, .442, .480, .640, .756, .776, .734]),
    (-2.02, [.445, .435, .418, .456, .590, .688, .706, .672]),
    (-2.25, [.415, .405, .390, .426, .550, .646, .664, .640]),
    (-2.42, [.385, .375, .362, .400, .530, .642, .662, .644]),
    (-2.52, [.385, .375, .362, .400, .530, .648, .670, .655])], su=.05, sv=.06)

# ---- pianta (x, z), metà sinistra chiusa sul lato opposto
FRONT = [(-.5, 2.55), (0, 2.555), (.22, 2.542), (.40, 2.492), (.56, 2.425), (.72, 2.335), (.835, 2.255), (.915, 2.165), (.972, 2.045), (.997, 1.900)]
MAIN = Shape2D(np.array(FRONT + [(1.0, 1.70), (1.0, 1.55), (.998, 1.30), (.992, 1.06), (.962, .90), (.948, .60), (.945, .20), (.950, -.20), (.965, -.55),
                                 (.985, -.85), (1.0, -1.20), (1.0, -1.60), (.995, -1.95), (.985, -2.25), (.968, -2.48), (.93, -2.51), (-.5, -2.51)]), s=.025)
UNDER = Curve([(1.0, .32), (1.4, .33), (1.8, .305), (2.2, .285), (2.42, .292), (2.6, .305)], .04)

# ---- abitacolo e cofano motore: sezioni a superellisse
CW = Curve([(1.38, .10), (1.33, .20), (1.25, .325), (1.15, .415), (1.02, .485), (.90, .522), (.75, .543), (.60, .548), (.40, .545), (.15, .532), (-.03, .515), (-.20, .482),
            (-.45, .425), (-.80, .355), (-1.15, .285), (-1.50, .215), (-1.85, .150), (-2.15, .100), (-2.35, .06)], .03)
CY = Curve([(1.2, .44), (-.8, .44), (-1.5, .38), (-2.0, .30), (-2.36, .22)], .05)
CH = Curve([(1.38, .56), (1.33, .612), (1.25, .652), (1.15, .698), (1.02, .765), (.90, .826), (.77, .888), (.65, .942), (.54, .984), (.42, 1.020), (.25, 1.052), (.05, 1.070),
            (-.15, 1.068), (-.45, 1.030), (-.80, .952), (-1.15, .850), (-1.50, .738), (-1.85, .628), (-2.15, .545), (-2.35, .49)], .03)
CP = Curve([(1.3, 2.5), (.8, 3.0), (.2, 2.9), (-.1, 2.7), (-.5, 2.35), (-1.2, 2.2)], .06)   # quanto è squadrata la sezione
SCW = Curve([(.08, .182), (-.05, .186), (-.30, .184), (-.60, .165), (-.90, .135), (-1.20, .100), (-1.50, .066), (-1.80, .040), (-2.0, .030)], .04)
SCH = Curve([(.08, 1.163), (-.10, 1.168), (-.30, 1.146), (-.55, 1.090), (-.80, 1.000), (-1.05, .895), (-1.30, .785), (-1.55, .672), (-1.80, .560), (-2.0, .48)], .05)

# fori sopra i passaruota (x, z): si vede la gomma, come sulla vettura da gara
HOLE_F = Shape2D(smooth_closed([(.578, 2.050), (.700, 2.000), (.815, 1.900), (.872, 1.740), (.882, 1.540), (.845, 1.385), (.760, 1.345), (.690, 1.440), (.632, 1.640), (.590, 1.860)]), s=.006)
HOLE_R = Shape2D(smooth_closed([(.835, -1.10), (.875, -1.24), (.892, -1.48), (.885, -1.78), (.835, -2.02), (.735, -2.08), (.655, -1.98), (.640, -1.72), (.690, -1.42), (.765, -1.20)]), s=.006)
RAMP_F = Curve([(1.3, .56), (1.72, .56), (1.90, .575), (2.04, .592), (2.10, .60)], .02)
RAMP_R = Curve([(-2.1, .60), (-1.55, .62), (-1.30, .675), (-1.12, .73), (-1.0, .78)], .02)
SIDECUT = Shape2D(rounded([(.46, .0), (.44, .085), (.242, .209), (-.046, .314), (-.204, .344), (-.452, .342), (-.669, .331), (-.839, .307), (-1.030, .165), (-1.045, .0)], .04), s=.005)
SIDEIN = Shape2D(rounded([(-.190, .115), (-.190, .330), (-.700, .322), (-.700, .115)], .02), s=.004)
LAMP = np.array(rounded([(.692, .388), (.716, .232), (.775, .212), (.938, .268), (.962, .400), (.950, .515), (.905, .512), (.865, .462)], .018))
VENT = np.array(rounded([(.425, .352), (.660, .372), (.672, .322), (.560, .318), (.470, .330)], .012))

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
    p = CP(z)
    q = (np.abs(x) / w) ** p + (np.maximum(y - y0, 0) / (h - y0)) ** 2.25
    d = (np.maximum(q, 1e-9) ** (2 / (p + 2.25)) - 1) * np.minimum(w, h - y0) * .92
    d = smax(d, y0 - .06 - y, .02)
    d = np.maximum(d, z - 1.385)
    return smax(d, (-2.36 - z), .03)


def scoop(x, y, z):
    w, h = SCW(z), SCH(z)
    d = smax(np.abs(x) - w - .10 * np.maximum(1.10 - y, 0) * np.clip(-z / .5, 0, 1), y - h - .012 * np.clip(1 - (x / .18) ** 2, 0, 1), .055)
    d = smax(d, np.where(z > -.04, 1.066, 1.066 + 1.2 * (z + .04)) - y, .015)
    return smax(d, np.maximum(z - (.072 - .12 * (y - 1.12)), -1.97 - z), .010)


def body(x, y, z):
    ax = np.abs(x)
    b = sh = shell(x, y, z)
    # canale fra passaruota anteriore e pancia: il bordo d'uscita del parafango resta libero
    slot = np.maximum(np.maximum(z - (1.125 - .10 * (y - .355)), (.945 + .22 * np.maximum(.60 - ax, 0)) - z), np.maximum(.50 - ax, .13 - y))
    b = cut(b, slot, .03)
    # sfogo superiore verso l'abitacolo
    trench = np.maximum(np.maximum(np.abs(z - 1.10) - .19, np.abs(ax - .545) - .075), .36 - y)
    b = cut(b, trench, .03)
    # vani ruota
    b = cut(b, np.maximum(cyl(y, z, RF, AX, .374), .615 - ax), .010)
    b = cut(b, np.maximum(cyl(y, z, RR, -AX, .377), .600 - ax), .010)
    # dietro la ruota posteriore la carrozzeria è aperta, sotto la coda del parafango
    tail = np.maximum(np.maximum(np.maximum(z + 1.62, .575 - ax), y - (TOP(x, z) - .045)), sh + .026)
    b = cut(b, np.maximum(np.maximum(z - np.interp(y, [.14, .31, .455, .575, .66], [-1.975, -2.040, -2.085, -2.165, -2.290]), .575 - ax), y - (TOP(x, z) - .038)), .010)
    b = cut(b, tail, .012)
    # tunnel fra cofano motore e parafanghi
    b = cut(b, np.maximum(np.maximum(z + 2.12 - .5 * np.maximum(y - .30, 0), ax - .60), .10 - y), .02)
    # fori con rampa in carbonio
    b = cut(b, np.maximum(HOLE_F(ax, z), RAMP_F(z) - y), .012)
    b = cut(b, np.maximum(HOLE_R(ax, z), RAMP_R(z) - y), .012)
    # muso sospeso sopra lo splitter
    nose = np.maximum(np.maximum(y - UNDER(z), 1.42 - z), ax - (.535 + 1.0 * np.clip(.27 - y, 0, .12)))
    b = cut(b, nose, .022)
    # parte bassa dei parafanghi anteriori: rientro sopra lo splitter
    b = cut(b, np.maximum(y - (.125 + .02 * np.sin(6 * ax)), 1.98 - z), .02)
    # vano dei gruppi ottici, incassato
    b = cut(b, lamp_box(ax, y, z, .050 - .030 * np.clip((ax - .80) / .10, 0, 1)), .005)
    b = cut(b, vent_box(ax, y, z, .07), .008)
    # incavo laterale in carbonio
    b = cut(b, np.maximum(SIDECUT(z, y), .905 - ax), .018)
    b = cut(b, np.maximum(SIDEIN(z, y), .700 - ax), .012)
    c = canopy(x, y, z)
    b = smin(b, c, .034)
    s = scoop(x, y, z)
    b = smin(b, s, .035)
    mouth = np.maximum(np.maximum(np.abs(x) - .168, np.abs(y - 1.118) - .036), -.30 - z)
    mouth = np.maximum(mouth, .0045 - np.abs(np.abs(x) - .056))
    b = cut(b, mouth, .010)
    return b


def led_y(ax):
    return .378 + .158 * (np.clip(ax, .38, .90) - .40)


def lamp_box(ax, y, z, depth):
    """vano fari: contorno misurato sulle foto, profondo `depth` dalla pianta del muso"""
    return np.maximum(np.maximum(poly_sd(ax, y + 0 * z, LAMP), 1.90 - z), -(MAIN(ax, z) + depth))


def vent_box(ax, y, z, depth):
    return np.maximum(np.maximum(poly_sd(ax, y + 0 * z, VENT), 1.90 - z), -(MAIN(ax, z) + depth))


BOUNDS = [(0, 1.06), (.03, 1.21), (-2.56, 2.60)]


# ================================================================ livrea, vetri, fughe
PA = np.poly1d(np.polyfit([.942, .845, .750, .690], [.572, .720, .812, .852], 2))   # spigolo vetro/montante: z(y)
PB = np.poly1d(np.polyfit([.930, .835, .750, .690], [.515, .644, .726, .772], 2))   # spigolo montante/porta
_y = np.linspace(.700, .936, 12)
WS = np.r_[[(1.60, .600), (.872, .668)], np.c_[PA(_y), _y], [(1.60, .936)]]
_d = np.linspace(.700, .940, 12)
DARK = np.r_[[(.872, .666)], np.c_[PA(_d), _d], rounded([(.500, .950), (.060, .956), (-.020, .930), (-.004, .885), (-.050, .806), (.116, .750), (.509, .680), (.780, .664)], [.004, .03, .02, .02, .03, .03, .02, .004])[::1]]
SIDEW = np.array(rounded([(.490, .912), (.030, .916), (.085, .838), (.205, .826), (.330, .776), (.352, .745), (.660, .722)], [.02, .03, .02, .03, .02, .02, .03]))
HOODK = np.array(rounded([(-.3, 1.735), (.115, 1.728), (.225, 1.640), (.310, 1.480), (.380, 1.300), (.440, 1.120), (.490, .930), (.500, .820), (-.3, .820)], [0, .03, .06, .06, .06, .05, .05, .02, 0]))
# banda gialla: bordi avanti e dietro lungo lo sviluppo t = |x| - y (tetto -> fiancata), ricavati proiettando la foto
BF = Curve([(-1.10, .258), (-.90, .262), (-.69, .272), (-.60, .245), (-.45, .15), (-.25, .060), (-.093, -.020), (.024, -.078), (.17, -.120), (.311, -.226), (.385, -.318), (.468, -.350), (.549, -.398), (.66, -.450)], .02)
BR = Curve([(-1.10, .100), (-.90, .060), (-.788, .015), (-.70, -.040), (-.60, -.050), (-.50, -.068), (-.44, -.085), (-.334, -.150), (-.234, -.300), (-.15, -.345), (-.058, -.330), (.064, -.330), (.196, -.431), (.338, -.569), (.421, -.645), (.474, -.673), (.553, -.725), (.664, -.827)], .02)
BORD = Curve([(.10, .182), (-.10, .195), (-.30, .210), (-.50, .224), (-.80, .228), (-1.10, .205), (-1.45, .168), (-1.70, .145), (-2.0, .12)], .04)


def band(x, y, z, a, b):
    """> 0 fuori: fascia fra `a` e `b` metri dietro il bordo anteriore; b None = fino al bordo posteriore"""
    t = np.abs(x) - y
    f = BF(t)
    return np.maximum(z - (f - a), (BR(t) if b is None else f - b) - z) / 1.35


def base(h, target):
    """superficie ridotta, ancora senza colori"""
    V, F = polygonize(body, BOUNDS, h)
    V = project(body, V, 2, h * .6)
    V[np.abs(V[:, 0]) < h * .3, 0] = 0
    V, F = decimate(V, F, target)
    lock = np.abs(V[:, 0]) < 1e-3
    V[lock, 0] = 0
    return project(body, V, 3, h, lock=lock), F


def skin(h=.006, target=34000, slim=0):
    V, F = base(h, target)
    s = Skin(body, V, F, PAINT)
    A = np.abs
    canop = lambda x, y, z: np.maximum(canopy(x, y, z) - .012, TOP(x, z) + .004 - y)
    # banda gialla: filetto davanti, riga rossa, campo pieno
    s.paint(lambda x, y, z: np.maximum(band(x, y, z, .064, None), .10 - y), YEL)
    mid = lambda a: (lambda x, y, z: (z - BF(np.abs(x) - y) + a) / 1.35)
    s.line(mid(.017), YEL, .034 / 1.35, [PAINT], clip=lambda x, y, z: .10 - y, edge=.012)
    s.line(mid(.084), PAINT, .010 / 1.35, [YEL], clip=lambda x, y, z: .10 - y, edge=.012)
    # vernice nera opaca davanti al parabrezza
    s.paint(lambda x, y, z: np.maximum(poly_sd(A(x), z, HOODK) + 0 * y, canopy(x, y, z) * -1 - .10), BLACK, [PAINT])
    # vetri, porta, montante in carbonio
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, DARK), canop(x, y, z)), LENS)
    s.paint(lambda x, y, z: np.maximum(np.maximum(poly_sd(z, y, DARK), canop(x, y, z)), (PB(y) - z) * .75), CARBON, [LENS])
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, WS), canop(x, y, z)), LENS)
    s.paint(lambda x, y, z: np.maximum(np.maximum(poly_sd(z, y, WS) + .022, canop(x, y, z)), np.maximum(y - .889, TOP(x, z) + .020 - y)), GLASS, [LENS])
    s.paint(lambda x, y, z: np.maximum(poly_sd(z, y, SIDEW), canop(x, y, z)), GLASS, [LENS, CARBON])
    # griglie alla base del parabrezza
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(A(x) - .130 - .12 * (z - 1.2)) - .085, A(z - 1.215 + .55 * (A(x) - .13)) - .050), canopy(x, y, z) * -1 - .10), GRILLE, [BLACK, LENS, GLASS])
    # luce sul tetto
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(x) - .085, A(z - .572) - .036), .9 - y), LENS, [PAINT])
    # presa sul tetto e dorso in carbonio
    s.paint(lambda x, y, z: np.maximum(scoop(x, y, z) - np.minimum(.012, .4 * np.maximum(canopy(x, y, z), 0) + .004), 1.066 - y), CARBON)
    s.paint(lambda x, y, z: np.maximum(np.maximum((A(x) - BORD(z)) * .95, z - .078), np.where(z > -.12, 1.064, .42) - y), CARBON, [PAINT, YEL])
    s.paint(lambda x, y, z: np.maximum(np.maximum(np.maximum(A(x) - .176, A(y - 1.118) - .044), -.31 - z), scoop(x, y, z) + .005), BLACK, [CARBON, PAINT, YEL])
    # fughe fra i pannelli
    P2 = [PAINT, YEL]
    s.line(lambda x, y, z: z - 1.98 + .22 * A(x), GAP, .0035, P2, clip=lambda x, y, z: np.maximum(np.maximum(.33 - A(x), A(x) - .56), .4 - y))
    s.line(lambda x, y, z: A(x) - .335 - .06 * (2.0 - z), GAP, .0035, P2, clip=lambda x, y, z: np.maximum(np.maximum(z - 2.38, 1.40 - z), .36 - y))
    s.line(lambda x, y, z: z + .195 + .10 * (y - .55), GAP, .0035, P2, clip=lambda x, y, z: np.maximum(np.maximum(.34 - y, y - .62), .60 - A(x)))
    s.line(lambda x, y, z: z + .650 + .10 * (y - .6), GAP, .0035, P2, clip=lambda x, y, z: np.maximum(.33 - y, .58 - A(x)))
    panel = rounded([(-.955, .253), (-.953, .458), (-1.180, .453), (-1.177, .259)], .02)
    s.line(lambda x, y, z: poly_sd(z, y, panel), GAP, .0032, [PAINT], clip=lambda x, y, z: .8 - A(x))
    s.line(lambda x, y, z: z + .175 + .35 * (.95 - y), GAP, .0035, P2, clip=lambda x, y, z: np.maximum(np.maximum(.66 - y, canopy(x, y, z) - .02), .2 - A(x)))
    # feritoia ovale e fessura sul cofano motore, presa sulla pancia
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(z + .112 - .10 * (y - .80)) - .0065, A(y - .803) - .045), .1 - A(x)), BLACK, P2, edge=.007, near=.012)
    s.paint(lambda x, y, z: np.maximum(np.hypot((A(x) - .318) / .62, (z + 1.12) / 1.5) - .050, .45 - y), BLACK, P2)
    # interni dei tagli
    s.paint(lambda x, y, z: np.minimum(np.maximum(cyl(y, z, RF, AX, .374) - .0045, .600 - A(x)), np.maximum(cyl(y, z, RR, -AX, .377) - .0045, .585 - A(x))), BLACK, edge=.028)
    s.paint(lambda x, y, z: np.maximum(HOLE_F(A(x), z) - .003, y - (TOP(x, z) - .004)), CARBON, [PAINT, YEL, GAP], edge=.022)
    s.paint(lambda x, y, z: np.maximum(HOLE_R(A(x), z) - .003, y - (TOP(x, z) - .004)), CARBON, [PAINT, YEL], edge=.022)
    slot = lambda x, y, z: np.maximum(np.maximum(z - (1.125 - .10 * (y - .355)) - .004, (.945 + .22 * np.maximum(.60 - A(x), 0)) - .004 - z), np.maximum(.480 - A(x), .10 - y))
    s.paint(slot, BLACK, [PAINT, YEL, GAP], edge=.028)
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(z - 1.10) - .196, A(A(x) - .545) - .080), .34 - y), BLACK, [PAINT, YEL, GAP], edge=.028)
    s.paint(lambda x, y, z: np.maximum(np.maximum(np.maximum(z + 1.615, .57 - A(x)), y - (TOP(x, z) - .032)), shell(x, y, z) + .012), BLACK, [PAINT, YEL], edge=.028)
    s.paint(lambda x, y, z: np.maximum(z + 2.116 - .5 * np.maximum(y - .30, 0), A(x) - .605), CARBON, [PAINT, YEL], edge=.022)
    s.paint(lambda x, y, z: np.maximum(np.maximum(y - UNDER(z) - .004, 1.40 - z), A(x) - (.539 + 1.0 * np.clip(.27 - y, 0, .12))), BLACK, [PAINT, YEL], edge=.028)
    s.paint(lambda x, y, z: lamp_box(A(x), y, z, .054) - .003, LENS)
    s.paint(lambda x, y, z: vent_box(A(x), y, z, .074) - .003, BLACK, [PAINT])
    # targa blu sopra la luce diurna
    s.paint(lambda x, y, z: np.maximum(np.maximum(A(y - led_y(A(x)) - .050) - .031, np.maximum(.421 + 1.1 * (y - led_y(A(x)) - .05) - A(x), A(x) - .868)), 2.0 - z), BLUE, [PAINT])
    s.paint(lambda x, y, z: np.maximum(SIDECUT(z, y) - .003, .86 - A(x)), CARBON)
    s.paint(lambda x, y, z: np.maximum(SIDEIN(z, y) + .001, .60 - A(x)), BLACK, [CARBON, PAINT, YEL])
    s.paint(lambda x, y, z: np.maximum(SIDEIN(z, y) - .015, np.maximum(.60 - A(x), A(x) - .93)), BLACK, [PAINT, YEL], edge=.028)
    # parte bassa in carbonio
    s.paint(lambda x, y, z: np.minimum(y - (.088 + .070 * np.clip((.44 - z) / 1.7, 0, 1)), np.maximum(y - .192, 1.80 - z)), CARBON, [PAINT, YEL, GAP], edge=.022)
    s.paint(lambda x, y, z: np.maximum(y - .20, np.maximum(z - 1.18, 1.0 - z)), CARBON, [PAINT, YEL], edge=.022)
    if slim:
        s.bordi()
        s.slim(slim, {BLACK: .35, CARBON: .7, GAP: .8})
        s.affina([PAINT, YEL, BLUE, LENS, GLASS])
    return s


# ================================================================ pezzi aerodinamici e luci
def front_z(ax, depth):
    """z del muso alla distanza `depth` dentro la pianta"""
    zz = np.linspace(1.6, 2.7, 2201)
    return np.array([zz[np.nonzero(MAIN(np.full(2201, a), zz) <= -depth)[0][-1]] for a in np.atleast_1d(ax)])


def front_pt(ax, y, depth=0.):
    """punto dell'involucro visto da davanti (z massimo) e normale"""
    zz = np.linspace(1.8, 2.7, 1801)
    v = shell(np.full(1801, ax), np.full(1801, y), zz)
    z = zz[np.nonzero(v <= 0)[0][-1]]
    n = normals(shell, np.array([[ax, y, z]]))[0]
    return np.array([ax, y, z]) - n * depth, n


def mezzeria(z0, y1):
    """linea di mezzeria del cofano da z0 fino al labbro (quota y1): punti ogni 2 mm, normali e sviluppo"""
    f = lambda q: float(shell(*q[:, None])[0])
    p = np.array([0, float(TOP(0., z0)), z0])
    P = [p]
    while p[1] > y1 and len(P) < 900:
        g = normals(shell, p[None])[0]
        t = np.array([0, -g[2], g[1]])
        p = p + t / np.linalg.norm(t) * .002
        p = p - normals(shell, p[None])[0] * f(p)
        P.append(p)
    P = np.array(P)
    N = normals(shell, P)
    N[:, 0] = 0
    return P, N / np.linalg.norm(N, axis=1, keepdims=True), np.arange(len(P)) * .002


def livrea():
    """numero di gara e sigle di categoria: non sono speculari, quindi stanno nel pezzo centrale"""
    # --- muso: banda, tondo, riquadro con il 51, sigle
    P, N, s = mezzeria(1.700, .315)
    at = lambda z: float(np.interp(z, P[:, 2], s))
    T, ln = Disegno(), s[-1]
    T.poly([(-.083, 0), (.083, 0), (.083, ln), (-.083, ln)], YEL)
    T.poly([(-.124, 0), (-.100, 0), (-.100, ln), (-.124, ln)], YEL)
    v0, v1 = at(2.050), at(2.512)
    cy, ry = (v0 + v1) / 2, (v1 - v0) / 2
    T.ellisse(0, cy, .308, ry, YEL)
    T.ellisse(0, cy, .283, ry - .024, WHITE)
    b0, b1 = at(2.107), at(2.342)
    T.box(-.172, b0, .172, b1, SPR)
    T.numero51(-.148, b0 + .030, .148, b1 - .030, WHITE, .036)
    T.testo('499P', -.075, b1 + .028, .075, b1 + .058, BLUE, WHITE, .18)
    T.testo('HY', -.335, at(1.850), -.165, at(2.005), WHITE, PAINT, .22)
    a, h = at(1.850), at(2.012) - at(1.850)
    T.box(.105, a, .318, a + h, WHITE, .012)
    T.testo('HYPER', .120, a + h * .12, .303, a + h * .46, SPR, WHITE)
    T.testo('CAR', .120, a + h * .53, .303, a + h * .89, SPR, WHITE)

    def cofano(u, v):
        p, n = (np.stack([np.interp(v, s, q[:, i]) for i in range(3)], 1) for q in (P, N))
        return p + n * .12 + u[:, None] * [1., 0, 0], -n
    pezzi = [toppa(T, .024, lambda x, y, z: shell(np.abs(x), y, z), cofano)]
    # --- fiancate: pannello con il 51, spie, targhe. Disegnate per chi guarda quel lato; il destro nasce a sinistra e si specchia
    for sx in (1, -1):
        T = Disegno()
        U = (lambda z: .945 - z) if sx > 0 else (lambda z: z - .255)
        q = lambda pts: [(U(z), .530 - y) for z, y in pts]
        span = lambda z0, z1: sorted((U(z0), U(z1)))
        T.poly(q([(.727, .440), (.303, .443), (.339, .212), (.690, .205)]), PAINT)
        T.poly(q([(.690, .500), (.268, .506), (.290, .449), (.650, .445)]), YEL)
        a, b = span(.632, .368)
        T.numero51(a, .118, b, .283, GREY, .026)
        for (z, y), m in zip([(.685, .393), (.707, .321), (.722, .247)], [SPR, WHITE, WHITE]):
            T.ellisse(U(z), .530 - y, .024, .024, BLACK, 20)
            T.ellisse(U(z), .530 - y, .020, .020, m, 20)
        T.poly(q([(.695, .205), (.339, .208), (.352, .164), (.424, .124), (.691, .123)]), WHITE)
        a, b = span(.665, .400)
        T.testo('HYPERCAR', a, .340, b, .382, SPR, WHITE)
        T.poly(q([(.926, .343), (.787, .339), (.810, .195), (.922, .196)]), WHITE)
        a, b = span(.905, .805)
        T.testo('LM', a, .205, b, .255, SPR, WHITE)
        T.testo('H', a + .026, .268, b - .026, .322, SPR, WHITE)
        p = toppa(T, .024, body, lambda u, v: (np.c_[np.full(len(u), 1.06), .530 - v, .945 - u if sx > 0 else .255 + u], np.array([-1., 0, 0])))
        pezzi.append(p if sx > 0 else mirror(p))
    return pezzi


def parts():
    H, C = [], livrea()
    # splitter: bordo d'attacco ondulato misurato, punte arretrate verso la ruota
    xs = np.r_[np.linspace(0, .9, 31), .94, .975, 1.0, 1.012]
    zf = lambda x: np.where(x < .96, 2.575 - .115 * x * x, 2.575 - .115 * x * x - (np.maximum(x - .96, 0) / .052) ** 2 * .10)
    yf = Curve([(0, .168), (.15, .170), (.30, .184), (.46, .184), (.60, .162), (.77, .122), (.88, .094), (.96, .072), (1.012, .066)], .03)
    S = []
    for x in xs:
        z1, y1 = float(zf(np.array(x))), float(yf(x))
        z0 = 2.06 if x < .62 else 2.06 - .20 * min((x - .62) / .3, 1)
        t = np.linspace(0, 1, 12) ** 1.3
        zc = z1 + (z0 - z1) * t
        yc = y1 + (.060 + .030 * float(np.clip((x - .8) / .2, 0, 1)) - y1) * np.clip((t - .12) / .88, 0, 1) ** 1.2 + .010 * np.sin(np.pi * np.clip(t * 2.2, 0, 1))
        th = .0125 * np.sqrt(np.clip(t * 26, 0, 1)) * (1 - .55 * t) + .0012
        S.append(np.r_[np.c_[np.full(12, x), yc + th, zc], np.c_[np.full(12, x), yc - th, zc][::-1]])
    H.append(fix_dir(grid_surf(np.array(S), CARBON, wrap=True, angle=45, cap='end')))
    # tricolore al centro del bordo
    for a0, a1, m in ((-.070, -.024, SPG), (-.024, .024, WHITE), (.024, .070, SPR)):
        q = np.linspace(a0, a1, 4)
        C.append(ribbon(np.c_[q, yf(np.abs(q)) + .004, zf(np.abs(q)) + .0015], np.tile([0, .25, 1.], (4, 1)), .020, .0045, m))
    # secondo elemento e pilastrini sotto il muso
    H.append(wing(np.linspace(0, .60, 14), 2.42 - .10 * np.linspace(0, 1, 14) ** 2, .232 - .035 * np.linspace(0, 1, 14) ** 2, .16, .09, .03, -8, CARBON))
    for x, zt in ((.102, 2.50), (.33, 2.46)):
        H.append(fix_dir(plate(rounded([(zt, .16), (zt - .02, .325), (zt - .13, .325), (zt - .15, .13)], .01), .010, CARBON, .003, fn=lambda u, v, w: (x + w, v, u))))
    H.append(rbox((.27, .200, 1.66), (.27, .10, .02), GRILLE, .01, rot('x', 28)))
    # fondo in carbonio fra le ruote
    fl = [(0, 2.0), (.60, 2.0), (.60, 1.19), (.990, 1.12), (.995, .55), (.985, 0), (.985, -.6), (.990, -1.15), (.60, -1.18), (.60, -1.9), (0, -1.9)]
    H.append(fix_dir(plate(fl, .026, CARBON, .004, fn=lambda u, v, w: (u, .050 + w, v))))
    # vano laterale: scatola con griglia e derive
    H.append(rbox((.86, .212, -.705), (.105, .098, .010), GRILLE, .004))
    for zz in (-.42, -.56):
        H.append(rbox((.86, .215, zz), (.090, .100, .005), CARBON, .003))
    for i in range(4):
        H.append(rbox((.86, .150 + .040 * i, -.692), (.098, .0022, .004), GRAPH, .001))
    for i in range(5):
        H.append(rbox((.785 + .038 * i, .212, -.692), (.0022, .092, .004), GRAPH, .001))
    # estrattore
    z = np.linspace(-1.55, -2.47, 14)
    t = (z[0] - z) / (z[0] - z[-1])
    y = .050 + .235 * t ** 1.35
    S = np.array([[(x, q, w) for x in np.linspace(0, .73, 6)] for q, w in zip(y, z)])
    H.append(grid_surf(S, BLACK, angle=60))
    for x in (.73, .50, .27):
        po = np.r_[np.c_[z, y + .004], [(-2.485, .050 if x == .73 else .085), (-1.60, .035)]]
        H.append(fix_dir(plate(po, .010, CARBON, .003, fn=lambda u, v, w: (x + w, v, u))))
    H.append(rbox((.365, .292, -2.465), (.365, .008, .014), CARBON, .005))
    # struttura posteriore: cambio, attenuatore, luce antinebbia
    H.append(rbox((.075, .33, -2.18), (.075, .085, .17), GRAPH, .025))
    H.append(rbox((.05, .345, -2.40), (.05, .055, .07), CARBON, .02))
    H.append(rbox((.034, .345, -2.474), (.034, .030, .006), LEDR, .004))
    for y0, y1 in ((.30, .33), (.38, .34)):
        H.append(tube(curve3([(.10, y0, -1.98), (.36, (y0 + y1) / 2, -1.80), (.62, y1, -1.60)], 8), .012, GRAPH, 8))
    # paratie in carbonio dietro le ruote posteriori, contorno misurato
    H.append(fix_dir(plate(rounded([(-1.985, .60), (-2.262, .640), (-2.330, .560), (-2.471, .497), (-2.486, .239), (-2.305, .160), (-2.00, .140), (-2.03, .33)], .02), .010, CARBON, .003, fn=lambda u, v, w: (.945 + w, v, u))))
    H.append(fix_dir(plate(rounded([(-2.0, .10), (-2.36, .115), (-2.44, .24), (-2.40, .34), (-2.10, .30)], .03), .008, CARBON, .002, fn=lambda u, v, w: (.76 + w, v, u))))
    # barra posteriore rossa fra i parafanghi, con luce a filo e sostegno
    S = []
    for x, zf1, zb in ((0, -2.315, -2.505), (.45, -2.315, -2.505), (.80, -2.320, -2.505), (.88, -2.350, -2.504), (.925, -2.400, -2.502), (.945, -2.450, -2.500)):
        t = np.array([0, .04, .3, .7, .97, 1.]); zc = zf1 + (zb - zf1) * t; th = np.array([.001, .006, .009, .008, .005, .002])
        yc = .664 + .010 * t
        S.append(np.r_[np.c_[np.full(6, x), yc + th, zc], np.c_[np.full(6, x), yc - th, zc][::-1]])
    H.append(fix_dir(grid_surf(np.array(S), PAINT, wrap=True, angle=40, cap='end')))
    q = np.linspace(0, .90, 20)
    H.append(ribbon(np.c_[q, np.full(20, .6735), np.full(20, -2.5045)], np.tile([0, 0, -1.], (20, 1)), .008, .005, LEDR))
    H.append(rbox((.30, .56, -2.40), (.008, .105, .022), CARBON, .004, rot('x', 10)))
    # ala: piano principale con fascia gialla, flap nero e alette
    xs = np.linspace(0, .922, 12)
    H.append(wing(xs, -2.095, .958, .245, .10, .045, 6, CARBON))
    a = np.linspace(.03, .915, 10)
    H.append(ribbon(np.c_[a, np.full(10, .9935), np.full(10, -2.252)], np.tile([0, .99, .14], (10, 1)), .070, .004, YEL))
    H.append(wing(xs, -2.318, 1.004, .115, .10, .05, 21, CARBON))
    for x in (.36, .70):
        H.append(fix_dir(plate(rounded([(-2.250, .992), (-2.405, 1.072), (-2.425, 1.045), (-2.30, .992)], .006), .006, CARBON, .002, fn=lambda u, v, w: (x + w, v, u))))
    # paratie dell'ala con tre feritoie e fascia gialla
    ep = rounded([(-1.440, .812), (-1.751, 1.019), (-2.040, 1.186), (-2.090, 1.200), (-2.405, 1.202), (-2.448, 1.150), (-2.434, .955), (-2.395, .900), (-2.268, .812), (-2.262, .640), (-2.02, .670), (-1.72, .755)], [.01, .03, .03, .03, .02, .03, .04, .05, .04, .01, .02, .02])
    sl = [rounded(p, .009, 4) for p in ([(-1.690, .806), (-1.830, .876), (-1.890, .868), (-1.750, .790)], [(-1.830, .782), (-1.985, .866), (-2.048, .860), (-1.895, .766)], [(-1.970, .756), (-2.125, .858), (-2.190, .852), (-2.035, .742)])]
    H.append(fix_dir(plate(ep, .012, CARBON, .003, holes=sl, fn=lambda u, v, w: (.925 + w, v, u))))
    for p in ([(-1.955, .905), (-2.050, .985), (-2.432, .985), (-2.418, .912)], [(-2.062, .996), (-2.076, 1.008), (-2.436, 1.008), (-2.434, .996)]):
        H.append(fix_dir(plate(rounded(p, .003), .0142, YEL, .0012, fn=lambda u, v, w: (.925 + w, v, u))))
    # pinna dorsale: profilo misurato su due foto
    fin = rounded([(-.20, 1.100), (-.215, 1.168), (-.42, 1.156), (-.84, 1.110), (-1.22, 1.062), (-1.46, 1.030), (-1.585, 1.090), (-1.690, 1.172), (-1.745, 1.190), (-2.405, 1.201), (-2.415, 1.092), (-2.232, 1.018), (-2.145, .948), (-2.020, .882),
                   (-1.915, .815), (-1.900, .690), (-1.985, .480), (-1.60, .50), (-1.20, .74), (-.80, .93)], [.01, .02, .05, .08, .08, .06, .05, .04, .03, .02, .02, .05, .05, .06, .05, .06, .03, .02, .05, .05])
    C.append(fix_dir(plate(fin, .020, CARBON, .006, fn=lambda u, v, w: (w * (1 + 1.6 * np.clip((1.0 - v) / .4, 0, 1)), v, u))))
    # alette sul tetto ai lati della presa, telecamera, antenne
    H.append(fix_dir(plate(rounded([(.455, 1.000), (.400, 1.062), (.260, 1.108), (.012, 1.128), (.004, 1.000)], [.01, .05, .06, .01, .01]), .006, CARBON, .002, fn=lambda u, v, w: (.246 + w - .02 * (u - .2), v, u))))
    C.append(tube([(0, 1.150, -.185), (0, 1.225, -.185)], [.030, .024], BLACK, 14, flat=1.5, up=(0, 0, 1)))
    C.append(rbox((0, 1.232, -.185), (.062, .017, .030), BLACK, .012))
    for sx in (-.030, .030):
        C.append(tube([(sx, 1.246, -.185), (sx, 1.284, -.185)], [.024, .012], WHITE, 12))
    C.append(tube([(.075, 1.000, .485), (.075, 1.165, .470)], [.0035, .0014], BLACK, 6))
    C.append(tube([(.035, .985, .530), (.035, 1.130, .520)], [.0050, .0022], BLACK, 6))
    # profili neri: cofano, tetto e cresta dei parafanghi
    zz = np.linspace(1.80, 2.34, 16)
    q = np.array([[0, TOP(0., v) + .008, v] for v in zz])
    C.append(ribbon(q, np.tile([1., 0, 0], (16, 1)), np.interp(zz, [1.80, 1.90, 2.34], [.030, .026, .008]), .004, BLACK))
    zz = np.linspace(.22, .66, 16)
    C.append(ribbon(np.array([[-.09, CH(v) - .004, v] for v in zz]), np.tile([1., 0, 0], (16, 1)), np.interp(zz, [.22, .34, .66], [.050, .048, .012]), .005, BLACK))
    e = curve3([(.905, .600, 2.135), (.930, .690, 1.985), (.944, .752, 1.800), (.948, .784, 1.620), (.950, .786, 1.480), (.950, .764, 1.330), (.944, .728, 1.200), (.930, .706, 1.130)], 34)
    e = project(shell, e, 8, .01)
    H.append(ribbon(e + normals(shell, e) * .006, np.tile([1., 0, 0], (34, 1)), np.interp(np.arange(34), [0, 8, 28, 33], [.004, .022, .022, .012]), .005, BLACK))
    # tergicristallo
    w = np.array([(x, 0, z) for x, z in ((.03, 1.30), (.015, 1.14), (-.03, .95), (-.085, .77))])
    w[:, 1] = [CH(z) + .010 for z in w[:, 2]]
    C.append(tube(curve3(w, 14), .0065, BLACK, 6))
    C.append(rbox((.03, .672, 1.315), (.045, .020, .050), BLACK, .015))
    # specchi: posizione triangolata, stelo dalla cresta del parafango
    H.append(mirror_shell((.945, .806, .905), (.078, .044, .125), .815, CARBON))
    H.append(fix_dir(plate(rounded([(.880, .772), (1.010, .786), (1.012, .846), (.878, .834)], .018), .004, MIRROR, .001, fn=lambda u, v, w: (u, v, .814 + w))))
    H.append(tube(curve3([(.930, .690, 1.135), (.932, .745, 1.050), (.940, .785, .965)], 10), np.linspace(.030, .017, 10), CARBON, 10, flat=.42, up=(1, 0, 0)))
    # luce diurna: lama bianca sporgente sotto la targa
    a = np.linspace(.405, .885, 28)
    q = np.array([front_pt(v, led_y(v) + .002) for v in a])
    H.append(ribbon(q[:, 0] + q[:, 1] * .006, q[:, 1], np.interp(a, [.405, .50, .885], [.008, .024, .028]), .022, LEDW))
    # gruppi ottici: proiettori 3x3, matrice, colonne accese, due fari alti
    def led(x, y, r, m, d=.020, dome=.35):
        c, n = front_pt(x, y, d)
        H.append(disc(c, n, r, m, dome, 9))
    for yy in (.350, .312, .274):
        for x in (.752, .790, .828):
            led(x, yy, .0150, MIRROR); led(x, yy, .0065, WHITE, .013)
    for yy in (.372, .347, .322, .297):
        for x in (.872, .889, .906):
            led(x, yy, .0068, MIRROR, .014)
    for yy in (.388, .364, .340, .316, .292):
        for x in (.925, .939):
            led(x, yy, .0085, LEDW, .010)
    for x, yy in ((.936, .478), (.922, .443), (.950, .440)):
        led(x, yy, .0150, MIRROR, .010); led(x, yy, .0065, WHITE, .005)
    # presa ovale sul cofano motore: toppa aderente con bordo in rilievo
    t = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    def oval(k):
        dy = .050 * k * np.sin(t); zz = -.483 - .45 * dy + .0205 * k * np.cos(t); yy = .84 + dy
        xx = np.linspace(.60, .10, 401); v = np.array([xx[np.nonzero(body(xx, np.full(401, a), np.full(401, b)) <= 0)[0][0]] for a, b in zip(yy, zz)])
        return project(body, np.c_[v, yy, zz], 4, .004)
    G = np.array([oval(k) for k in (1., .75, .5, .25, .02)]); n = normals(body, G.reshape(-1, 3)).reshape(G.shape)
    H.append(fix_out(grid_surf(G + n * .0020, BLACK, wrap=True, angle=80)))
    r = oval(1.); r = np.r_[r, r[:2]]
    H.append(tube(r + normals(body, r) * .0016, .0030, PAINT, 6, caps=False))
    for poly, rr, k in ((LAMP, .0042, 76), (VENT, .0032, 48)):
        q = np.array(poly); q = np.r_[q, q[:1]]
        t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; u = np.linspace(0, t[-1], k)
        q = np.c_[np.interp(u, t, q[:, 0]), np.interp(u, t, q[:, 1])]
        H.append(tube(np.array([front_pt(a, b, .0005)[0] for a, b in q]), rr, BLACK, 6, caps=False))
    # luce sul tetto
    for x in (-.045, -.015, .015, .045):
        C.append(disc((x, CH(.572) - .001 - .25 * x * x, .572), (0, .94, .34), .0125, LEDW, .3, 14))
    # gancio traino sul muso
    c, n = front_pt(0., .343)
    C.append(rbox(c - [0, 0, .003], (.054, .012, .008), BLACK, .006, rot('x', -14)))
    return join(*H), join(*C)


def wheel51(R, W, tint, base=0.):
    """cerchio nero a razze doppie, una coppia colorata per lato, fascia bianca e blu sul fianco"""
    h, rr = W / 2, .2285
    P = [lathe([(-h * .84, rr + .006), (-h * .95, rr + .018), (-h * 1.0, (rr + R) / 2), (-h * .97, R - .034), (-h * .90, R - .012)], RUBBER, 72),
         lathe([(-h * .90, R - .012), (-h * .80, R - .0025), (-h * .5, R), (-h / 3, R), (0, R), (h / 3, R), (h * .5, R), (h * .80, R - .0025), (h * .90, R - .012)], TREAD, 72),
         lathe([(h * .90, R - .012), (h * .955, R - .028)], RUBBER, 72)]
    b = lathe([(h * .955, R - .028), (h * .985, R - .044), (h * 1.0, R - .058)], MARK, 216)
    c = b['P'][b['F']].mean(1)
    g = np.degrees(np.arctan2(c[:, 1], c[:, 2])) % 180
    b['M'] = np.select([g < 52, g < 57, g < 62, g < 67, g < 108, g < 118, g < 124, g < 162], [MARK, BLUE, MARK, BLUE, RUBBER, YEL, MARK, BLUE], MARK)
    P += [b, lathe([(h * 1.0, R - .058), (h * 1.0, (rr + R) / 2 - .012), (h * .95, rr + .018), (h * .84, rr + .006)], RUBBER, 72),
          lathe([(-h * .86, rr + .008), (-h * .86, rr - .006), (-h * .6, rr - .016), (h * .45, rr - .020), (h * .78, rr - .010), (h * .875, rr - .004), (h * .885, rr + .003), (h * .86, rr + .010)], RIM, 72)]
    xo = h * .80

    def spoke(a0, a1, w0, w1, mat):
        n = 14
        rs = np.linspace(.040, rr - .010, n)
        t = (rs - rs[0]) / (rs[-1] - rs[0])
        ang, wd = a0 + (a1 - a0) * t ** 1.1, w0 + (w1 - w0) * t + .010 * np.clip(t - .85, 0, 1) / .15
        x = xo - .052 * (1 - t) ** 1.5 - .012 * np.sin(np.pi * t)
        dp = .036 - .012 * t
        sec = [(-.5, -1), (-.5, -.25), (-.30, 0), (.30, 0), (.5, -.25), (.5, -1)]
        S = np.empty((n, len(sec), 3))
        for i in range(n):
            e, o = np.array([0, np.sin(ang[i]), np.cos(ang[i])]), np.array([0, np.cos(ang[i]), -np.sin(ang[i])])
            for j, (u, v) in enumerate(sec):
                S[i, j] = e * rs[i] + o * u * wd[i] + np.array([x[i] + v * dp[i], 0, 0])
        return fix_dir(grid_surf(S, mat, wrap=True, angle=38, cap=False))
    for i in range(5):
        a = 2 * np.pi * i / 5 + base
        for k in (-1, 1):
            P.append(spoke(a + k * .13, a + k * .25, .031, .026, RIM))
            if i == 0:
                q = spoke(a + k * .13, a + k * .25, .013, .011, tint)
                P.append(dict(q, P=q['P'] + [.0035, 0, 0]))
    P.append(lathe([(xo - .080, .064), (xo - .056, .062), (xo - .044, .052), (xo - .036, .046)], RIM, 40))
    P.append(lathe([(xo - .038, .046), (xo - .020, .040), (xo - .008, .034), (xo - .002, .030)], GRAPH, 32))
    P.append(lathe([(xo - .003, .030), (xo + .016, .026), (xo + .026, .018), (xo + .028, .0005)], GOLD, 32))
    return join(*P)


META = dict(title='Ferrari 499P', wb=WB, trackF=2 * TRF, trackR=2 * TRR, rF=RF, rR=RR, wF=WF, wR=WR, floor=.058, len=5.10)
COL = {**MATS, PAINT: ('Rosso corsa', '#c80610', .0, .32, .8, 0), YEL: ('Giallo', '#f7c500', .0, .32, 1, 0), WHITE: ('Bianco', '#f1f2f2', .0, .60, .15, 0), BLUE: ('Blu', '#1746a8', .0, .50, .2, 0),
       SPR: ('Rosso numeri', '#cc0a14', .0, .60, .15, 0), SPG: ('Verde razze', '#12a03c', .0, .40, .5, 0), GREY: ('Grigio numeri', '#b0ad98', .0, .45, .5, 0),
       RIM: ('Cerchio', '#191b1f', .55, .36, .3, 0), GOLD: ('Dado ruota', '#8d7f63', .90, .32, 0, 0), LENS: ('Nero lucido', '#050607', .0, .30, .35, 0), MARK: ('Fascia gomma', '#a9b3bf', .0, .60, 0, 0), BLACK: ('Nero opaco', '#0a0b0d', .0, .55, 0, 0),
       CALIPER: ('Pinza', '#1c1d20', .4, .4, .5, 0)}


def build(h=.006, target=34000, slim=40000):
    s = skin(h, target, slim)
    half, centre = parts()
    return dict(half=join(s.part(), half), centre=centre, wheelF=wheel51(RF, WF, SPR, 3.90), wheelR=wheel51(RR, WR, SPG, 1.45),
                brakeF=brake(RF, WF, True), brakeR=brake(RR, WR, False, .178), hubF=(TRF, RF, AX), hubR=(TRR, RR, -AX), mats=COL)
