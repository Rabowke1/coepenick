# Leimküche: Feuerstelle aus Feldsteinen mit Glut, darüber ein Kupferkessel
# am Dreibein, daneben ein Werktisch mit Schraubzwingen und Brennholz.
# Arbeitsseite nach -Y; etwa 2 x 1,6 m.
import math

import bpy

stein = kit.mat("feldstein", "#8a8578")
glut = kit.mat("glut", "#e2632a", roughness=0.6)
kupfer = kit.mat("kupfer", "#b0643a", roughness=0.4)
holz = kit.mat("fachwerk", "#3f2a1c")
frisch = kit.mat("frischholz", "#d9b98a")
rinde = kit.mat("rinde", "#4b3a2b")
eisen = kit.mat("eisen", "#50545a", roughness=0.5)
russ = kit.mat("russ", "#2a2522")

fx, fy = -0.45, 0.1
for k in range(9):
    a = k / 9 * math.tau
    kit.box(f"stein{k}", (0.28, 0.22, 0.2), (fx + math.cos(a) * 0.42, fy + math.sin(a) * 0.42, 0.1), stein, rot=(0, 0, a))
kit.box("asche", (0.6, 0.6, 0.05), (fx, fy, 0.04), russ)
kit.box("glut", (0.4, 0.35, 0.08), (fx, fy, 0.08), glut)
for k in range(3):
    a = k / 3 * math.tau + 0.4
    kit.box(f"scheit{k}", (0.5, 0.09, 0.09), (fx + math.cos(a) * 0.12, fy + math.sin(a) * 0.12, 0.14), rinde, rot=(0, 0.3, a))
# Dreibein mit Kessel
for k in range(3):
    a = k / 3 * math.tau
    kit.box(f"dreibein{k}", (0.05, 0.05, 1.5), (fx + math.cos(a) * 0.38, fy + math.sin(a) * 0.38, 0.7), holz,
            rot=(math.sin(a) * 0.28, -math.cos(a) * 0.28, 0))
kit.box("kette", (0.02, 0.02, 0.45), (fx, fy, 1.15), eisen)
bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.24, depth=0.3, location=(fx, fy, 0.75))
bpy.context.active_object.data.materials.append(kupfer)
kit.box("leim", (0.36, 0.36, 0.02), (fx, fy, 0.9), glut)
# Werktisch mit Zwingen und Leimtopf
tx = 0.55
kit.box("tisch", (0.8, 1.1, 0.07), (tx, 0.05, 0.8), frisch)
for dx in (-0.33, 0.33):
    for dy in (-0.48, 0.48):
        kit.box(f"tisch_bein{dx}{dy}", (0.07, 0.07, 0.78), (tx + dx, 0.05 + dy, 0.39), holz)
kit.box("werkstueck", (0.6, 0.5, 0.12), (tx, 0.05, 0.9), frisch)
for k in range(3):
    kit.box(f"zwinge{k}", (0.05, 0.08, 0.3), (tx - 0.2 + k * 0.2, -0.22, 0.9), eisen)
bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.08, depth=0.14, location=(tx + 0.25, 0.42, 0.9))
bpy.context.active_object.data.materials.append(kupfer)
for k in range(5):
    kit.box(f"brennholz{k}", (0.45, 0.1, 0.1), (-0.5 + (k % 3) * 0.12, 0.7, 0.06 + (k // 3) * 0.1), rinde, rot=(0, 0, 0.1 * k))
