# Baustelle der Werkhalle (Ausbau zu Stufe II): Rohbau aus Fachwerk ohne
# Wände und Dachhaut, Gerüst an der Seite, Leiter und Bauholz. Gleicher
# Ursprung wie tischlerei.py, an der Stelle der künftigen Halle (werkhalle.py).
import importlib

import _bau

importlib.reload(_bau)

holz = kit.mat("fachwerk", "#3f2a1c")
frisch = kit.mat("frischholz", "#d9b98a")
stein = kit.mat("feldstein", "#8a8578")
stangen = kit.mat("geruest", "#9c7f58")
bohle = kit.mat("bretter", "#7a5c3c")


def g(x, z, y=0.0):
    return (x, -z, y)


X0, X1, Z0, Z1 = -12.8, -7.6, -9.8, -2.4
CX, CZ, W, D = (X0 + X1) / 2, (Z0 + Z1) / 2, X1 - X0, Z1 - Z0
H, FIRST, base = 3.0, 2.4, 0.3

kit.box("sockel", (W + 0.2, D + 0.2, base), g(CX, CZ, base / 2), stein)
# Ständer und Rähm: der fertige Rohbau, frisch gezimmert
for x in (X0 + 0.1, CX, X1 - 0.1):
    for z in (Z0 + 0.1, Z0 + D / 3, Z0 + 2 * D / 3, Z1 - 0.1):
        if x == CX and Z0 + 0.2 < z < Z1 - 0.2:
            continue
        kit.box(f"staender_{x}_{z}", (0.2, 0.2, H), g(x, z, base + H / 2), frisch)
for x in (X0 + 0.1, X1 - 0.1):
    kit.box(f"raehm_{x}", (0.2, D, 0.2), g(x, CZ, base + H - 0.1), frisch)
    kit.box(f"schwelle_{x}", (0.22, D, 0.2), g(x, CZ, base + 0.1), frisch)
for z in (Z0 + 0.1, Z1 - 0.1):
    kit.box(f"querbalken_{z}", (W, 0.2, 0.2), g(CX, z, base + H - 0.1), frisch)
# Sparrenpaare, das vordere Drittel noch offen
import math
neigung = math.atan2(FIRST, W / 2)
lang = math.hypot(FIRST, W / 2) + 0.3
for k in range(5):
    z = Z0 + 0.2 + k * (D * 0.62) / 4
    for s in (-1, 1):
        kit.box(f"sparren_{k}_{s}", (lang, 0.14, 0.16), g(CX + s * W / 4, z, base + H + FIRST / 2), frisch, rot=(0, s * neigung, 0))
kit.box("first", (0.16, D * 0.66, 0.16), g(CX, Z0 + D * 0.33, base + H + FIRST), frisch)

# Gerüst an der rechten Längsseite und vorne
_bau.geruestwand("geruest_r", g(X1 + 0.8, Z0 - 0.3)[:2], g(X1 + 0.8, Z1 + 0.6)[:2], 4.6, [1.7, 3.4], stangen, bohle)
_bau.geruestwand("geruest_v", g(X0 - 0.2, Z1 + 0.9)[:2], g(X1 + 0.8, Z1 + 0.9)[:2], 4.6, [1.7, 3.4], stangen, bohle)
_bau.leiter("leiter", *g(X1 + 1.35, Z1 - 1.0)[:2], 3.8, stangen, drehung=1.5708)
# Bauholz im Seitenhof
_bau.stapel("bauholz", *g(-11.6, -0.2)[:2], 3.2, 1.1, 3, frisch, holz)
