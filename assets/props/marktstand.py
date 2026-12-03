# Marktstand, 3 x 2 m: Tisch mit Waren unter schrägem Tuchdach. Front nach -Y.
holz = kit.mat("fachwerk", "#3f2a1c")
brett = kit.mat("bretter", "#7a5c3c")
tuch = kit.mat("tuch", "#b3262a")
korb = kit.mat("korb", "#a98850")
ware_a = kit.mat("ware_hell", "#d9c9a0")
ware_b = kit.mat("ware_bunt", "#8a9a4a")

for x in (-1.4, 1.4):
    kit.box(f"pfosten_v_{x}", (0.1, 0.1, 2.0), (x, -0.9, 1.0), holz)
    kit.box(f"pfosten_h_{x}", (0.1, 0.1, 2.6), (x, 0.9, 1.3), holz)
kit.box("tisch", (3.0, 1.3, 0.08), (0, -0.2, 0.9), brett)
kit.box("schuerze", (3.0, 0.05, 0.5), (0, -0.85, 0.62), tuch)
# Tuchdach: nach vorn abfallend, mit herabhängender Kante
kit.extrude_profile("dach", [(-1.2, 2.05), (1.2, 2.65), (1.2, 2.72), (-1.2, 2.12)], -1.7, 1.7, tuch).rotation_euler = (0, 0, 1.5708)
kit.box("saum", (3.4, 0.04, 0.22), (0, -1.2, 1.96), tuch)
for i, (x, mat_) in enumerate(((-1.0, ware_a), (-0.3, ware_b), (0.45, ware_a), (1.1, ware_b))):
    kit.box(f"kiste{i}", (0.55, 0.5, 0.22), (x, -0.25, 1.05), korb)
    kit.box(f"ware{i}", (0.45, 0.4, 0.14), (x, -0.25, 1.2), mat_)
kit.box("fass", (0.55, 0.55, 0.8), (1.9, 0.3, 0.4), brett)
