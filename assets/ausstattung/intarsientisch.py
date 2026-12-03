# Intarsientisch: schwerer Eichentisch mit eingelegtem Muster, Furnierstapeln
# in vier Holztönen und einem halbfertigen Kästchen; dahinter ein Regal.
# Arbeitsseite nach -Y; etwa 1,8 x 1 m.
import bpy

eiche = kit.mat("eiche", "#8a5a32")
holz = kit.mat("fachwerk", "#3f2a1c")
frisch = kit.mat("frischholz", "#d9b98a")
nuss = kit.mat("nussbaum", "#4a2e1c")
kirsch = kit.mat("kirsche", "#a0522d")
ahorn = kit.mat("ahorn", "#e8d3a6")
gold = kit.mat("gold", "#d9a842", roughness=0.4)
eisen = kit.mat("eisen", "#50545a", roughness=0.5)

kit.box("platte", (1.7, 0.85, 0.09), (0, 0, 0.84), eiche)
for dx in (-0.75, 0.75):
    for dy in (-0.35, 0.35):
        kit.box(f"bein{dx}{dy}", (0.1, 0.1, 0.8), (dx, dy, 0.4), eiche)
kit.box("steg", (1.5, 0.08, 0.08), (0, 0, 0.2), eiche)
# eingelegter Stern in der Platte
for k, m in enumerate((ahorn, nuss, kirsch, ahorn)):
    kit.box(f"stern{k}", (0.34, 0.06, 0.01), (-0.45, 0, 0.89), m, rot=(0, 0, k * 0.785))
for i, m in enumerate((nuss, kirsch, ahorn, frisch)):
    for k in range(4):
        kit.box(f"furnier_{i}_{k}", (0.3, 0.22, 0.012), (0.1 + i * 0.16, 0.22, 0.9 + k * 0.013), m, rot=(0, 0, 0.05 * k))
kit.box("kaestchen", (0.34, 0.24, 0.18), (0.55, -0.15, 0.98), nuss)
kit.box("kaestchen_deckel", (0.36, 0.26, 0.03), (0.55, -0.15, 1.085), kirsch)
kit.box("kaestchen_beschlag", (0.06, 0.02, 0.06), (0.55, -0.28, 1.0), gold)
kit.box("messer", (0.22, 0.02, 0.02), (0.0, -0.25, 0.9), eisen)
# Regal mit Furnierrollen
kit.box("regal", (1.2, 0.3, 1.4), (0, 0.6, 0.7), holz)
for k, m in enumerate((nuss, kirsch, ahorn, frisch, nuss)):
    kit.box(f"rolle{k}", (0.2, 0.25, 0.2), (-0.45 + k * 0.22, 0.48, 1.0 + (k % 2) * 0.35), m)
