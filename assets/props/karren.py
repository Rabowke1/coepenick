# Handkarren, zweirädrig, Deichsel nach -Y (Fahrtrichtung). Der Knecht geht
# zwischen den Holmen. Materialien "ladung_*" blendet das Spiel nur ein,
# wenn der Karren beladen ist. Ursprung unter der Achse am Boden.
import math

import bpy

holz = kit.mat("karrenholz", "#6a5238")
dunkel = kit.mat("fachwerk", "#3f2a1c")
eisen = kit.mat("eisen", "#50545a", roughness=0.5)
ladung_holz = kit.mat("ladung_holz", "#d9b98a")
ladung_tuch = kit.mat("ladung_tuch", "#b9a988")

kit.box("boden", (1.1, 1.9, 0.08), (0, 0, 0.72), holz)
for x in (-0.55, 0.55):
    kit.box(f"bord_{x}", (0.06, 1.9, 0.34), (x, 0, 0.92), holz)
    kit.box(f"holm_{x}", (0.07, 1.5, 0.07), (x * 0.82, -1.65, 0.78), dunkel)
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.55, depth=0.09, location=(x * 1.22, 0.1, 0.55), rotation=(0, math.pi / 2, 0))
    bpy.context.active_object.data.materials.append(dunkel)
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.1, depth=0.14, location=(x * 1.22, 0.1, 0.55), rotation=(0, math.pi / 2, 0))
    bpy.context.active_object.data.materials.append(eisen)
kit.box("bord_hinten", (1.1, 0.06, 0.34), (0, 0.95, 0.92), holz)
kit.box("achse", (1.4, 0.1, 0.1), (0, 0.1, 0.55), dunkel)
kit.box("querholm", (1.0, 0.07, 0.07), (0, -2.36, 0.78), dunkel)
kit.box("stuetze", (0.07, 0.07, 0.7), (0, -0.85, 0.36), dunkel)

# Ladung: Bretter, eine Truhe, ein Bündel
for i in range(4):
    kit.box(f"ladung_brett{i}", (0.34, 1.7, 0.05), (-0.3 + (i % 2) * 0.04, 0.0, 0.79 + i * 0.055), ladung_holz)
kit.box("ladung_truhe", (0.5, 0.75, 0.42), (0.24, 0.45, 0.97), ladung_holz)
kit.box("ladung_schemel", (0.4, 0.4, 0.36), (0.25, -0.4, 0.94), ladung_holz)
kit.box("ladung_buendel", (0.55, 0.5, 0.2), (0.2, 0.42, 1.28), ladung_tuch)
