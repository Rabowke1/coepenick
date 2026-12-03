# Spannsägengestell: zwei Böcke mit aufgelegtem Stamm, daneben eine große
# Spannsäge im Gestell. Ursprung in der Mitte, Arbeitsseite nach -Y. Etwa 2,6 x 1 m.
import math

import bpy

holz = kit.mat("fachwerk", "#3f2a1c")
frisch = kit.mat("frischholz", "#d9b98a")
rinde = kit.mat("rinde", "#4b3a2b")
eisen = kit.mat("eisen", "#50545a", roughness=0.5)
spaene = kit.mat("spaene", "#cdb98c")

for x in (-0.9, 0.5):
    for s in (-1, 1):
        kit.box(f"bock_{x}_{s}", (0.1, 0.1, 1.1), (x, s * 0.2, 0.48), holz, rot=(s * 0.4, 0, 0))
    kit.box(f"bock_{x}_holm", (0.14, 0.12, 0.12), (x, 0, 0.95), holz)
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.24, depth=2.4, location=(-0.2, 0, 1.24), rotation=(0, math.pi / 2, 0))
bpy.context.active_object.data.materials.append(rinde)
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.21, depth=2.44, location=(-0.2, 0, 1.24), rotation=(0, math.pi / 2, 0))
bpy.context.active_object.data.materials.append(frisch)
# Spannsäge: H-Rahmen mit Steg und Blatt, schräg im Schnitt
sx = 0.05
kit.box("saege_steg", (0.06, 0.05, 1.3), (sx, -0.05, 1.3), frisch, rot=(0, 0.15, 0))
for dz in (-0.55, 0.55):
    kit.box(f"saege_arm{dz}", (1.0, 0.06, 0.07), (sx + dz * 0.15, -0.05, 1.3 + dz), frisch, rot=(0, 0.15, 0))
kit.box("saege_blatt", (0.03, 0.02, 1.2), (sx - 0.42, -0.05, 1.32), eisen, rot=(0, 0.15, 0))
kit.box("saege_schnur", (0.02, 0.02, 1.15), (sx + 0.45, -0.05, 1.25), spaene, rot=(0, 0.15, 0))
kit.box("spaene", (1.6, 0.9, 0.03), (-0.2, 0, 0.015), spaene)
for i in range(4):
    kit.box(f"brett{i}", (2.0, 0.28, 0.05), (-0.1, 0.6 + (i % 2) * 0.02, 0.05 + i * 0.06), frisch)
