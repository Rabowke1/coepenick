# Wippdrechselbank: langes Bankgestell mit zwei Docken, darüber die
# federnde Wippe, unten das Tretbrett, auf der Bank ein halbfertiges
# Stuhlbein. Arbeitsseite nach -Y; etwa 1,8 x 1 m.
import math

import bpy

holz = kit.mat("fachwerk", "#3f2a1c")
frisch = kit.mat("frischholz", "#d9b98a")
bretter = kit.mat("bretter", "#7a5c3c")
eisen = kit.mat("eisen", "#50545a", roughness=0.5)
seil = kit.mat("seil", "#b8a27a")
spaene = kit.mat("spaene", "#cdb98c")

for x in (-0.8, 0.8):
    for s in (-1, 1):
        kit.box(f"bein_{x}_{s}", (0.1, 0.1, 0.95), (x, s * 0.18, 0.47), holz, rot=(s * 0.12, 0, 0))
for s in (-1, 1):
    kit.box(f"wange{s}", (1.8, 0.1, 0.16), (0, s * 0.08, 0.95), bretter)
for x in (-0.45, 0.45):
    kit.box(f"docke{x}", (0.14, 0.2, 0.36), (x, 0, 1.2), holz)
    kit.box(f"spitze{x}", (0.1, 0.03, 0.03), (x - math.copysign(0.1, x), 0, 1.25), eisen)
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.05, depth=0.7, location=(0, 0, 1.25), rotation=(0, math.pi / 2, 0))
bpy.context.active_object.data.materials.append(frisch)
for k, (dx, r) in enumerate(((-0.15, 0.065), (0.1, 0.04), (0.22, 0.055))):
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=r, depth=0.06, location=(dx, 0, 1.25), rotation=(0, math.pi / 2, 0))
    bpy.context.active_object.data.materials.append(frisch)
# Wippe: Stange von hinten oben über die Bank, Schnur zum Werkstück und zum Tretbrett
kit.box("wippe_pfosten", (0.1, 0.1, 2.3), (-0.95, 0.45, 1.15), holz)
kit.box("wippe", (2.3, 0.05, 0.05), (0.1, 0.45, 2.25), frisch, rot=(0, -0.1, 0))
kit.box("schnur_oben", (0.015, 0.4, 0.015), (0.0, 0.22, 2.05), seil, rot=(1.0, 0, 0))
kit.box("schnur", (0.015, 0.015, 1.1), (0.0, -0.05, 0.75), seil)
kit.box("tretbrett", (0.15, 0.9, 0.04), (0.0, -0.3, 0.1), bretter, rot=(0.2, 0, 0))
kit.box("dreheisen", (0.4, 0.03, 0.03), (0.1, -0.2, 1.08), eisen)
kit.box("spaene", (1.6, 1.0, 0.02), (0, -0.1, 0.01), spaene)
for k in range(4):
    kit.box(f"stuhlbein{k}", (0.05, 0.05, 0.55), (0.75 + k * 0.07, 0.35, 0.28), frisch, rot=(0.15, 0, 0))
