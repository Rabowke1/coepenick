# Fachwerkhaus: Bürgerhaus mit Feldsteinsockel, auskragendem Obergeschoss
# und Ziegeldach. Grundriss 6 x 8 m, Vorderseite (Tür) zeigt nach -Y.

W, D = 6.0, 8.0                    # Grundriss
SOCKEL, EG, OG, DACH = 0.5, 2.6, 2.4, 3.4
KRAG = 0.25                        # Auskragung des Obergeschosses

stein = kit.mat("feldstein", "#8a8578")
putz = kit.mat("putz", "#e9dfc6")
holz = kit.mat("fachwerk", "#3f2a1c")
ziegel = kit.mat("dachziegel", "#a4472f")
tuer = kit.mat("tuerholz", "#6b4a2b")
glas = kit.mat("fenster", "#2c3b47", roughness=0.3)

z_eg = SOCKEL
z_og = SOCKEL + EG
z_dach = z_og + OG
Wo, Do = W + 2 * KRAG, D + 2 * KRAG   # Maße des Obergeschosses

# Baukörper
kit.box("sockel", (W + 0.2, D + 0.2, SOCKEL), (0, 0, SOCKEL / 2), stein)
kit.box("eg", (W, D, EG), (0, 0, z_eg + EG / 2), putz)
kit.box("og", (Wo, Do, OG), (0, 0, z_og + OG / 2), putz)
kit.extrude_profile("giebel", [(-Wo / 2, z_dach), (Wo / 2, z_dach), (0, z_dach + DACH)],
                    -Do / 2, Do / 2, putz)
kit.gable_roof("dach", Wo, Do, z_dach, DACH, ziegel, overhang=0.45)
kit.box("schornstein", (0.7, 0.7, 2.2), (1.4, 1.6, z_dach + DACH - 0.9), stein)


def fachwerk(tag, half_w, half_d, z0, h, felder_x, felder_y):
    """Ständer, Schwelle, Rähm und Streben rund um ein Geschoss."""
    walls = (
        ("front", -half_d, half_w, felder_x),
        ("back", half_d, half_w, felder_x),
        ("left", -half_w, half_d, felder_y),
        ("right", half_w, half_d, felder_y),
    )
    for wall, plane, half, felder in walls:
        n = f"{tag}_{wall}"
        kit.beam(f"{n}_schwelle", wall, plane, -half, z0 + 0.1, half, z0 + 0.1, holz, width=0.22)
        kit.beam(f"{n}_raehm", wall, plane, -half, z0 + h - 0.1, half, z0 + h - 0.1, holz, width=0.22)
        step = 2 * half / felder
        for i in range(felder + 1):
            u = -half + i * step
            u = max(-half + 0.09, min(half - 0.09, u))
            kit.beam(f"{n}_staender{i}", wall, plane, u, z0, u, z0 + h, holz)
        # Streben in den Eckfeldern, zur Hausmitte hin ansteigend
        kit.beam(f"{n}_strebe_l", wall, plane, -half + 0.1, z0 + 0.2, -half + step - 0.1, z0 + h - 0.2, holz, width=0.14)
        kit.beam(f"{n}_strebe_r", wall, plane, half - 0.1, z0 + 0.2, half - step + 0.1, z0 + h - 0.2, holz, width=0.14)


fachwerk("eg", W / 2, D / 2, z_eg, EG, 4, 5)
fachwerk("og", Wo / 2, Do / 2, z_og, OG, 4, 5)

# Giebelfachwerk vorn und hinten
for wall, plane in (("front", -Do / 2), ("back", Do / 2)):
    kit.beam(f"giebel_{wall}_stiel", wall, plane, 0, z_dach, 0, z_dach + DACH - 0.3, holz)
    kit.beam(f"giebel_{wall}_kehl", wall, plane, -Wo / 4, z_dach + DACH / 2, Wo / 4, z_dach + DACH / 2, holz)
    for s in (-1, 1):
        kit.beam(f"giebel_{wall}_sparren{s}", wall, plane,
                 s * (Wo / 2 - 0.1), z_dach + 0.1, s * 0.1, z_dach + DACH - 0.25, holz, width=0.2)

# Tür und Fenster – jeweils mittig in einem Gefach ohne Strebe
front_eg, front_og = -D / 2 - 0.05, -Do / 2 - 0.05
kit.box("tuer", (1.1, 0.1, 2.0), (-0.75, front_eg, z_eg + 1.0), tuer)
kit.box("stufe", (1.5, 0.6, 0.25), (-0.75, -D / 2 - 0.4, 0.125), stein)
kit.box("fenster_eg", (0.9, 0.1, 1.0), (0.75, front_eg, z_eg + 1.5), glas)
for x in (-Wo / 8, Wo / 8):
    kit.box(f"fenster_og_{x}", (0.9, 0.1, 1.0), (x, front_og, z_og + 1.3), glas)
    kit.box(f"fenster_giebel_{x}", (0.6, 0.1, 0.7), (x, front_og, z_dach + 0.95), glas)
for side, x_eg, x_og in ((-1, -W / 2 - 0.05, -Wo / 2 - 0.05), (1, W / 2 + 0.05, Wo / 2 + 0.05)):
    for y in (-D / 5, D / 5):
        kit.box(f"fenster_seite_eg_{side}_{y}", (0.1, 0.9, 0.9), (x_eg, y, z_eg + 1.5), glas)
        kit.box(f"fenster_seite_og_{side}_{y}", (0.1, 0.9, 0.9), (x_og, y * Do / D, z_og + 1.3), glas)
