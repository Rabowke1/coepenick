# Trockengestell: überdachtes Gestell, darin Eichenbohlen mit Stapelleisten zum
# Ablagern. Offene Seite nach -Y; etwa 3,4 x 1,6 m, 2,6 m hoch.
import math

import bpy

holz = kit.mat("fachwerk", "#3f2a1c")
eiche = kit.mat("eiche", "#8a5a32")
schindel = kit.mat("schindel", "#5e4a36")
frisch = kit.mat("frischholz", "#d9b98a")

for x in (-1.6, 0, 1.6):
    for y in (-0.65, 0.65):
        kit.box(f"pfosten_{x}_{y}", (0.14, 0.14, 2.3), (x, y, 1.15), holz)
for y in (-0.65, 0.65):
    kit.box(f"pfette_{y}", (3.4, 0.14, 0.14), (0, y, 2.3), holz)
for part in kit.gable_roof("dach", 1.5, 3.4, 2.35, 0.55, schindel, overhang=0.3, thickness=0.12):
    part.rotation_euler = (0, 0, math.pi / 2)
for seite in (-0.8, 0.8):
    for lage in range(6):
        z = 0.25 + lage * 0.17
        kit.box(f"bohlen_{seite}_{lage}", (1.4, 1.1, 0.08), (seite, 0, z), eiche)
        for dx in (-0.55, 0, 0.55):
            kit.box(f"leiste_{seite}_{lage}_{dx}", (0.05, 1.15, 0.06), (seite + dx, 0, z + 0.07), frisch)
    kit.box(f"lager_{seite}", (1.5, 1.2, 0.15), (seite, 0, 0.1), holz)
