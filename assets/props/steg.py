# Bootssteg, 3 x 12 m, ragt entlang +Y ins Wasser. Ursprung am Ufer auf Wasserhöhe.
holz = kit.mat("stegholz", "#6a543a")
pfahl = kit.mat("pfahl", "#3f3226")

for i in range(24):
    kit.box(f"bohle{i}", (3.0, 0.46, 0.08), (0, 0.25 + i * 0.5, 0.75 + (i % 3) * 0.008), holz)
for y in (0.4, 4.2, 8.0, 11.6):
    for x in (-1.35, 1.35):
        kit.box(f"pfahl_{x}_{y}", (0.24, 0.24, 5.4), (x, y, -1.5), pfahl)
    kit.box(f"traeger_{y}", (3.1, 0.18, 0.18), (0, y, 0.64), pfahl)
for x in (-1.35, 1.35):
    kit.box(f"holm_{x}", (0.14, 12.0, 0.14), (x, 6.0, 0.62), pfahl)
