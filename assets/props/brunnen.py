# Ziehbrunnen: gemauerter Ring, Balkengerüst mit Winde und kleinem Schindeldach.
import bpy

stein = kit.mat("feldstein", "#8a8578")
holz = kit.mat("fachwerk", "#3f2a1c")
dach = kit.mat("schindel", "#5e4a36")
wasser = kit.mat("brunnenwasser", "#1c2a30", roughness=0.2)

bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=1.25, depth=0.95, location=(0, 0, 0.475))
bpy.context.active_object.data.materials.append(stein)
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.95, depth=0.1, location=(0, 0, 0.93))
bpy.context.active_object.data.materials.append(wasser)
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=1.7, depth=0.18, location=(0, 0, 0.09))
bpy.context.active_object.data.materials.append(stein)
for x in (-1.15, 1.15):
    kit.box(f"pfosten_{x}", (0.16, 0.16, 2.9), (x, 0, 1.45), holz)
kit.box("winde", (2.3, 0.14, 0.14), (0, 0, 2.2), holz)
kit.box("eimer", (0.3, 0.3, 0.32), (0.2, 0, 1.45), holz)
kit.box("seil", (0.03, 0.03, 0.6), (0.2, 0, 1.9), kit.mat("seil", "#b8a77a"))
kit.gable_roof("dach", 1.7, 2.7, 2.85, 0.75, dach, overhang=0.2, thickness=0.1)
for obj in kit.meshes():
    if obj.name.startswith("dach"):
        obj.rotation_euler = (0, 0, 1.5708)
