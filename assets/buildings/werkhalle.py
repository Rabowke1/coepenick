# Werkhalle der Tischlerei (ab Stufe II): Fachwerkhalle links neben dem Haus mit
# dem Giebel zur Straße und offenem Tor, zwei Hobelbänke darin, gepflasterter
# Hof und ein schmiedeeisernes Zunftschild mit Säge.
# Gleicher Ursprung wie tischlerei.py; Maße in Modellkoordinaten des Spiels
# (x nach rechts, z zur Straße) – siehe src/sim/workshop.ts und nav.ts.
import math

import bpy

holz = kit.mat("fachwerk", "#3f2a1c")
putz = kit.mat("putz", "#e9dfc6")
stein = kit.mat("feldstein", "#8a8578")
bretter = kit.mat("bretter", "#7a5c3c")
frisch = kit.mat("frischholz", "#d9b98a")
schindel = kit.mat("schindel", "#5e4a36")
eisen = kit.mat("eisen", "#50545a", roughness=0.5)
gold = kit.mat("gold", "#d9a842", roughness=0.4)
pflaster = kit.mat("pflaster", "#8f877a")
fuge = kit.mat("pflasterfuge", "#6f685e")


def g(x, z, y=0.0):
    """Spielkoordinaten (x, z, Höhe) in Blender (x, -z, Höhe)."""
    return (x, -z, y)


X0, X1, Z0, Z1 = -12.8, -7.6, -9.8, -2.4  # Grundfläche der Halle
CX, CZ, W, D = (X0 + X1) / 2, (Z0 + Z1) / 2, X1 - X0, Z1 - Z0
H, FIRST = 3.0, 2.4

# --- Pflaster: Vorhof über die ganze Breite und Seitenhof bis an die Halle
for name, (x0, x1, z0, z1) in {
    "pflaster_vorn": (-13.0, 6.3, 3.3, 6.5),
    "pflaster_seite": (-13.0, -5.65, Z1, 3.3),
    "pflaster_gang": (-7.6, -5.65, -7.2, Z1),
}.items():
    kit.box(name, (x1 - x0, z1 - z0, 0.06), g((x0 + x1) / 2, (z0 + z1) / 2, 0.03), pflaster)
for i in range(18):  # Fugen quer über den Vorhof
    x = -12.6 + i * 1.1
    kit.box(f"fuge_v{i}", (0.05, 3.2, 0.065), g(x, 4.9, 0.033), fuge)
kit.box("fuge_l", (19.3, 0.05, 0.065), g(-3.35, 4.9, 0.033), fuge)
kit.box("bordstein", (19.3, 0.22, 0.12), g(-3.35, 6.45, 0.06), stein)

# --- Halle: Sockel, Boden, Wände mit Fachwerk
kit.box("halle_sockel", (W + 0.2, D + 0.2, 0.3), g(CX, CZ, 0.15), stein)
kit.box("halle_boden", (W - 0.1, D - 0.1, 0.08), g(CX, CZ, 0.34), bretter)
base = 0.3
for name, size, at in (
    ("wand_links", (0.14, D, H), g(X0 + 0.07, CZ, base + H / 2)),
    ("wand_rechts", (0.14, D, H), g(X1 - 0.07, CZ, base + H / 2)),
    ("wand_hinten", (W, 0.14, H), g(CX, Z0 + 0.07, base + H / 2)),
):
    kit.box(name, size, at, putz)

# Fachwerk außen: Ständer, Schwelle, Rähm, Streben
for wall, plane, u0, u1, n in (("left", X0 - 0.02, -Z1, -Z0, 3), ("right", X1 + 0.02, -Z1, -Z0, 3), ("back", -Z0 + 0.02, X0, X1, 2)):
    step = (u1 - u0) / n
    kit.beam(f"{wall}_schwelle", wall, plane, u0, base + 0.1, u1, base + 0.1, holz, width=0.2)
    kit.beam(f"{wall}_raehm", wall, plane, u0, base + H - 0.1, u1, base + H - 0.1, holz, width=0.2)
    for k in range(n + 1):
        u = u0 + k * step
        u = max(u0 + 0.09, min(u1 - 0.09, u))
        kit.beam(f"{wall}_staender{k}", wall, plane, u, base, u, base + H, holz)
    for k in range(n):
        a, b = u0 + k * step + 0.1, u0 + (k + 1) * step - 0.1
        if k % 2 == 0:
            kit.beam(f"{wall}_strebe{k}", wall, plane, a, base + 0.2, b, base + H - 0.2, holz, width=0.13)
        else:
            kit.beam(f"{wall}_strebe{k}", wall, plane, b, base + 0.2, a, base + H - 0.2, holz, width=0.13)
        kit.beam(f"{wall}_riegel{k}", wall, plane, a, base + H * 0.45, b, base + H * 0.45, holz, width=0.11)

# Vorderseite: Eckständer, Torsturz und Bretter im Giebel
for x in (X0 + 0.1, X1 - 0.1):
    kit.box(f"eckstaender_{x}", (0.22, 0.22, H), g(x, Z1 - 0.05, base + H / 2), holz)
kit.box("torsturz", (W + 0.1, 0.24, 0.26), g(CX, Z1 - 0.05, base + H - 0.13), holz)
kit.extrude_profile("giebel", [(X0, base + H), (X1, base + H), (CX, base + H + FIRST)], -Z1 - 0.06, -Z1 + 0.06, bretter)
for k in range(1, 8):
    x = X0 + k * W / 8
    top = base + H + FIRST * (1 - abs(x - CX) / (W / 2))
    kit.box(f"giebel_leiste{k}", (0.06, 0.04, top - base - H), g(x, Z1 + 0.08, (top + base + H) / 2), holz)
kit.box("giebel_luke", (0.8, 0.05, 0.7), g(CX, Z1 + 0.1, base + H + 0.75), holz)

# Torflügel nach innen an die Seitenwände geklappt
for side, x in ((-1, X0 + 0.25), (1, X1 - 0.25)):
    kit.box(f"torfluegel_{side}", (0.1, 2.3, 2.7), g(x, Z1 - 1.25, base + 1.4), bretter)
    for dz in (-0.8, 0.8):
        kit.box(f"torband_{side}_{dz}", (0.12, 1.8, 0.08), g(x, Z1 - 1.25, base + 1.4 + dz), eisen)

# Dach: Satteldach mit First entlang der Tiefe, Schindeln
for part in kit.gable_roof("halle_dach", W, D, base + H, FIRST, schindel, overhang=0.45, thickness=0.2):
    part.location.x += CX
    part.location.y += -CZ

# --- Innen: zwei Hobelbänke vor den Arbeitsplätzen halle1/halle2, Bohlen an der Rückwand
for i, x in enumerate((-11.5, -8.9)):
    z = -5.15
    kit.box(f"bank{i}_platte", (1.7, 0.62, 0.12), g(x, z, base + 0.86), frisch)
    for dx in (-0.7, 0.7):
        for dz in (-0.22, 0.22):
            kit.box(f"bank{i}_bein_{dx}_{dz}", (0.1, 0.1, 0.82), g(x + dx, z + dz, base + 0.41), bretter)
    kit.box(f"bank{i}_werkstueck", (1.2, 0.3, 0.05), g(x + 0.1, z, base + 0.95), frisch)
    kit.box(f"bank{i}_hobel", (0.32, 0.09, 0.1), g(x - 0.3, z + 0.05, base + 1.02), holz)
for i in range(6):
    kit.box(f"bohle{i}", (0.28, 0.07, 2.6), g(X0 + 0.5 + i * 0.32, Z0 + 0.35, base + 1.3), frisch, rot=(-0.12, 0, 0))
# Werkzeugbrett an der rechten Wand
kit.box("werkzeugbrett", (0.05, 1.6, 0.7), g(X1 - 0.2, -4.2, base + 1.8), bretter)
for k in range(5):
    kit.box(f"werkzeug{k}", (0.04, 0.06, 0.5), g(X1 - 0.25, -4.85 + k * 0.32, base + 1.75), eisen)

# --- Zunftschild aus Schmiedeeisen am vorderen rechten Eckständer: Ausleger mit Schnörkeln, darunter eine Säge
sx, sz, sh = X1 + 0.05, Z1 + 0.15, base + 2.55
kit.box("schild_ausleger", (1.3, 0.07, 0.07), g(sx + 0.65, sz, sh), eisen)
kit.beam("schild_strebe", "front", -sz, sx + 0.05, sh - 0.6, sx + 0.9, sh - 0.03, eisen, width=0.05, proud=0.03)
for k, (dx, r) in enumerate(((0.35, 0.22), (0.75, 0.16))):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=0.025, location=g(sx + dx, sz, sh - 0.25 - r * 0.2), rotation=(math.pi / 2, 0, 0))
    bpy.context.active_object.data.materials.append(eisen)
for dx in (0.85, 1.25):
    kit.box(f"schild_kette{dx}", (0.025, 0.025, 0.3), g(sx + dx, sz, sh - 0.17), eisen)
kit.box("schild_saege_blatt", (0.6, 0.04, 0.2), g(sx + 1.05, sz, sh - 0.45), eisen)
for k in range(6):
    kit.box(f"schild_zahn{k}", (0.07, 0.04, 0.07), g(sx + 0.8 + k * 0.1, sz, sh - 0.56), eisen, rot=(0, 0.785, 0))
kit.box("schild_saege_griff", (0.2, 0.06, 0.24), g(sx + 1.4, sz, sh - 0.43), gold)
kit.box("schild_knauf", (0.09, 0.09, 0.09), g(sx + 1.3, sz, sh + 0.07), gold)
