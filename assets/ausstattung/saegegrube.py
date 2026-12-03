# Sägegrube: ausgeschachtete Grube mit Erdwall, darüber zwei Querbalken mit
# einem Eichenstamm, in dem die lange Grubensäge steckt; daneben gesägte Bohlen.
# Arbeitsseite nach -Y; etwa 3 x 1,6 m.
import math

import bpy

erde = kit.mat("erde", "#5a4632")
dunkel = kit.mat("grube", "#2a2119")
holz = kit.mat("fachwerk", "#3f2a1c")
rinde = kit.mat("rinde", "#4b3a2b")
eiche = kit.mat("eiche", "#8a5a32")
eisen = kit.mat("eisen", "#50545a", roughness=0.5)
frisch = kit.mat("frischholz", "#d9b98a")

kit.box("grube", (2.4, 0.9, 0.04), (0, 0, 0.02), dunkel)
for s in (-1, 1):
    kit.box(f"wall_l{s}", (2.7, 0.3, 0.18), (0, s * 0.6, 0.09), erde)
    kit.box(f"wall_q{s}", (0.3, 1.5, 0.18), (s * 1.35, 0, 0.09), erde)
for x in (-0.8, 0.8):
    kit.box(f"querbalken{x}", (0.22, 1.5, 0.22), (x, 0, 0.29), holz)
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.3, depth=2.8, location=(0, 0, 0.7), rotation=(0, math.pi / 2, 0))
bpy.context.active_object.data.materials.append(rinde)
kit.box("schnitt", (1.1, 0.03, 0.6), (0.85, 0, 0.7), eiche)
kit.box("saege_blatt", (0.05, 0.03, 2.0), (0.3, 0, 0.75), eisen)
kit.box("saege_griff_oben", (0.06, 0.5, 0.06), (0.3, 0, 1.75), holz)
kit.box("saege_griff_unten", (0.06, 0.4, 0.06), (0.3, 0, -0.2 + 0.25), holz)
for k in range(4):
    kit.box(f"bohle{k}", (1.6, 0.3, 0.07), (0.2, -0.95, 0.04 + k * 0.08), eiche)
