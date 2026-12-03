# Schnitzbank: Schnitzpferd (Bank mit Klemmkopf) und ein Tischchen mit
# fertigen Schalen, Löffeln und Rohlingen. Arbeitsseite nach -Y, etwa 1,8 x 0,9 m.
import math

import bpy

holz = kit.mat("fachwerk", "#3f2a1c")
frisch = kit.mat("frischholz", "#d9b98a")
bretter = kit.mat("bretter", "#7a5c3c")
eisen = kit.mat("eisen", "#50545a", roughness=0.5)
spaene = kit.mat("spaene", "#cdb98c")

# Schnitzpferd
kit.box("pferd_balken", (1.4, 0.28, 0.1), (-0.25, 0, 0.55), bretter)
for x in (-0.8, 0.3):
    for s in (-1, 1):
        kit.box(f"pferd_bein_{x}_{s}", (0.07, 0.07, 0.62), (x, s * 0.16, 0.28), holz, rot=(s * 0.25, 0, 0))
kit.box("pferd_rampe", (0.6, 0.24, 0.06), (0.05, 0, 0.72), bretter, rot=(0, -0.3, 0))
kit.box("pferd_kopf", (0.1, 0.3, 0.18), (0.25, 0, 0.92), holz)
kit.box("pferd_hebel", (0.06, 0.06, 0.7), (0.25, 0, 0.55), holz)
kit.box("zugmesser", (0.3, 0.03, 0.03), (0.05, -0.18, 0.8), eisen)
# Tischchen mit Holzgeschirr
tx = 0.55
kit.box("tisch", (0.6, 0.6, 0.05), (tx, 0.1, 0.7), frisch)
for dx in (-0.25, 0.25):
    for dy in (-0.25, 0.25):
        kit.box(f"tisch_bein{dx}{dy}", (0.05, 0.05, 0.68), (tx + dx, 0.1 + dy, 0.34), frisch)
for i, (dx, dy) in enumerate(((-0.15, -0.1), (0.12, 0.0), (-0.05, 0.22), (0.17, 0.25))):
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.11, depth=0.06, location=(tx + dx, 0.1 + dy, 0.755))
    bpy.context.active_object.data.materials.append(frisch if i % 2 else bretter)
for k in range(4):
    kit.box(f"loeffel{k}", (0.03, 0.22, 0.02), (tx - 0.22 + k * 0.05, -0.12, 0.735), bretter)
kit.box("rohlinge", (0.4, 0.3, 0.2), (-0.7, 0.32, 0.1), frisch)
kit.box("spaene", (1.2, 0.8, 0.02), (-0.2, 0, 0.01), spaene)
