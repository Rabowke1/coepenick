# Baustelle am Wohnhaus (Ausbau zu Stufe III): Gerüst an Vorder-, linker und
# Rückseite des Hauses, ein Lastgalgen mit Seil und Ziegelstapel. Gleicher
# Ursprung wie tischlerei.py; steht um das Haus der Stufe I/II.
import importlib
import math

import _bau

importlib.reload(_bau)

holz = kit.mat("fachwerk", "#3f2a1c")
frisch = kit.mat("frischholz", "#d9b98a")
stangen = kit.mat("geruest", "#9c7f58")
bohle = kit.mat("bretter", "#7a5c3c")
ziegel = kit.mat("dachziegel", "#a4472f")
seil = kit.mat("seil", "#b8a27a")
stein = kit.mat("feldstein", "#8a8578")


def g(x, z, y=0.0):
    return (x, -z, y)


HX0, HX1, HZ0, HZ1 = -5.65, 1.35, -5.7, 3.3  # Wohnhaus der Stufe I
o = 0.9
levels = [2.0, 4.2, 6.2]
_bau.geruestwand("vorn", g(HX0 - o, HZ1 + o)[:2], g(HX1 + 0.2, HZ1 + o)[:2], 7.6, levels, stangen, bohle)
_bau.geruestwand("links", g(HX0 - o, HZ0 - o)[:2], g(HX0 - o, HZ1 + o)[:2], 7.6, levels, stangen, bohle)
_bau.geruestwand("hinten", g(HX0 - o, HZ0 - o)[:2], g(HX1 + 0.2, HZ0 - o)[:2], 7.6, levels, stangen, bohle)
_bau.leiter("leiter_v", *g(HX1 - 0.6, HZ1 + o + 0.55)[:2], 6.8, stangen)
_bau.leiter("leiter_l", *g(HX0 - o - 0.55, -1.0)[:2], 6.8, stangen, drehung=1.5708)

# Lastgalgen an der linken vorderen Ecke: Mast, Ausleger, Seil mit Bündel
gx, gz = HX0 - o - 0.2, HZ1 + o + 0.2
_bau.stange("galgen_mast", *g(gx, gz)[:2], 0, 9.0, holz, r=0.1)
kit.box("galgen_arm", (0.12, 2.2, 0.14), g(gx, gz + 0.9, 8.8), holz)
kit.box("galgen_strebe", (0.08, 1.4, 0.08), g(gx, gz + 0.5, 8.2), holz, rot=(0.7, 0, 0))
kit.box("galgen_seil", (0.03, 0.03, 4.2), g(gx, gz + 1.9, 6.7), seil)
kit.box("galgen_last", (0.8, 0.4, 0.3), g(gx, gz + 1.9, 4.5), ziegel)
kit.box("galgen_rolle", (0.06, 0.24, 0.24), g(gx, gz + 1.9, 8.72), holz)

# Ziegelstapel und Bauholz im Seitenhof
for i in range(3):
    for k in range(4):
        kit.box(f"ziegel_{i}_{k}", (1.0, 0.24, 0.16), g(-8.6, 1.6 + k * 0.27, 0.1 + i * 0.18), ziegel)
kit.box("ziegel_palette", (1.1, 1.2, 0.06), g(-8.6, 2.0, 0.03), frisch)
_bau.stapel("bauholz", *g(-8.8, -0.6)[:2], 2.8, 0.9, 2, frisch, holz)
kit.box("moertelkasten", (1.1, 0.7, 0.3), g(-7.5, 3.0, 0.15), stein)
