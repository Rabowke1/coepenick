# Bildschnitzerei: halbfertiges Chorgestühl mit hoher geschnitzter Rückwand
# (Spitzbögen, Fialen) auf Böcken, davor ein Schnitzbock mit Klüpfel und Eisen.
# Arbeitsseite nach -Y; etwa 2 x 1,4 m.
import math

import bpy

eiche = kit.mat("eiche", "#8a5a32")
dunkel = kit.mat("fachwerk", "#3f2a1c")
frisch = kit.mat("frischholz", "#d9b98a")
eisen = kit.mat("eisen", "#50545a", roughness=0.5)
spaene = kit.mat("spaene", "#cdb98c")
gold = kit.mat("gold", "#d9a842", roughness=0.4)

kit.box("sitz", (1.8, 0.5, 0.08), (0, 0.15, 0.5), eiche)
kit.box("sockel", (1.8, 0.5, 0.42), (0, 0.15, 0.21), eiche)
kit.box("rueckwand", (1.8, 0.1, 1.6), (0, 0.42, 1.3), eiche)
for k in range(3):
    x = -0.6 + k * 0.6
    kit.box(f"bogen_feld{k}", (0.42, 0.04, 0.8), (x, 0.36, 1.2), dunkel)
    for s in (-1, 1):
        kit.box(f"bogen{k}_{s}", (0.05, 0.05, 0.3), (x + s * 0.11, 0.35, 1.68), eiche, rot=(0, s * -0.5, 0))
    kit.box(f"fiale{k}", (0.07, 0.07, 0.35), (x - 0.3, 0.4, 2.25), eiche)
kit.box("fiale_end", (0.07, 0.07, 0.35), (0.9, 0.4, 2.25), eiche)
kit.box("bekroenung", (1.9, 0.14, 0.1), (0, 0.42, 2.12), eiche)
for s in (-1, 1):
    kit.box(f"wange{s}", (0.08, 0.6, 1.0), (s * 0.92, 0.15, 0.5), eiche)
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.12, depth=0.08, location=(s * 0.92, 0.0, 1.05), rotation=(0, math.pi / 2, 0))
    bpy.context.active_object.data.materials.append(gold if s > 0 else frisch)  # eine Knauf-Rosette fertig, eine roh
# Schnitzbock mit Werkzeug
kit.box("bock", (0.5, 0.4, 0.7), (0.5, -0.5, 0.35), dunkel)
kit.box("kluepfel_kopf", (0.12, 0.12, 0.18), (0.45, -0.5, 0.79), frisch)
kit.box("kluepfel_stiel", (0.04, 0.2, 0.04), (0.45, -0.62, 0.74), dunkel)
for k in range(3):
    kit.box(f"eisen{k}", (0.03, 0.25, 0.02), (0.6 + k * 0.05, -0.5, 0.71), eisen)
kit.box("spaene", (2.0, 1.2, 0.02), (0, -0.1, 0.01), spaene)
