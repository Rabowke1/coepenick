# Holzschuppen: Pultdach auf vier Pfosten, Rückwand aus Brettern, darunter
# aufgestapeltes Stammholz. Offene Seite nach -Y; etwa 3 x 1,4 m, 2,4 m hoch.
import math

import bpy

holz = kit.mat("fachwerk", "#3f2a1c")
bretter = kit.mat("bretter", "#7a5c3c")
schindel = kit.mat("schindel", "#5e4a36")
rinde = kit.mat("rinde", "#4b3a2b")
frisch = kit.mat("frischholz", "#d9b98a")

for x in (-1.4, 1.4):
    kit.box(f"pfosten_v{x}", (0.14, 0.14, 2.1), (x, -0.6, 1.05), holz)
    kit.box(f"pfosten_h{x}", (0.14, 0.14, 2.4), (x, 0.6, 1.2), holz)
kit.extrude_profile("dach", [(-0.85, 2.05), (0.85, 2.45), (0.85, 2.55), (-0.85, 2.15)], -1.6, 1.6, schindel)
bpy.data.objects["dach"].rotation_euler = (0, 0, math.pi / 2)  # Gefälle nach vorn, Länge entlang X
kit.box("rueckwand", (2.9, 0.06, 2.3), (0, 0.66, 1.15), bretter)
kit.box("seitenwand", (0.06, 1.2, 2.2), (-1.45, 0.05, 1.1), bretter)
for lage in range(4):
    for k in range(5 - lage % 2):
        y = 0.4 - lage * 0.02
        x = -1.1 + k * 0.5 + (lage % 2) * 0.25
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.2, depth=0.95, location=(x, y - 0.15, 0.2 + lage * 0.36), rotation=(math.pi / 2, 0, 0))
        bpy.context.active_object.data.materials.append(rinde)
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.17, depth=0.97, location=(x, y - 0.15, 0.2 + lage * 0.36), rotation=(math.pi / 2, 0, 0))
        bpy.context.active_object.data.materials.append(frisch)
