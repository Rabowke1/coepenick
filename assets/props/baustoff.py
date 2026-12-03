# Baustoff für eine neue Ausstattung: Balken auf Kanthölzern, ein Sägebock,
# Bretter und eine Werkzeugkiste. Ursprung in der Mitte, etwa 1,8 x 1,1 m.
import importlib

import _bau

importlib.reload(_bau)

frisch = kit.mat("frischholz", "#d9b98a")
holz = kit.mat("fachwerk", "#3f2a1c")
bretter = kit.mat("bretter", "#7a5c3c")
eisen = kit.mat("eisen", "#50545a", roughness=0.5)

_bau.stapel("balken", -0.2, 0.1, 1.6, 0.66, 2, frisch, holz)
for dx in (-0.25, 0.25):
    for s in (-1, 1):
        kit.box(f"bock_{dx}_{s}", (0.06, 0.06, 0.75), (0.75 + dx, -0.35 + s * 0.12, 0.33), holz, rot=(s * 0.35, 0, 0))
kit.box("bock_balken", (0.75, 0.1, 0.1), (0.75, -0.35, 0.66), frisch)
kit.box("brett_angelehnt", (0.25, 0.05, 1.6), (-0.95, -0.45, 0.7), bretter, rot=(0.25, 0, 0))
kit.box("kiste", (0.5, 0.3, 0.25), (0.7, 0.35, 0.13), bretter)
kit.box("kiste_griff", (0.42, 0.04, 0.08), (0.7, 0.35, 0.32), holz)
kit.box("axt_stiel", (0.6, 0.04, 0.04), (0.6, 0.35, 0.27), frisch)
kit.box("axt_kopf", (0.08, 0.14, 0.05), (0.32, 0.35, 0.28), eisen)
