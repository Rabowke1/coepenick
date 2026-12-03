# Rathaus in märkischer Backsteingotik: Staffelgiebel mit weißen Blenden,
# Gerichtslaube mit Spitzbögen, Dachreiter mit Glocke. Grundriss 14 x 20 m,
# Schauseite nach -Y (zum Markt).
import bpy

W, D = 14.0, 20.0
SOCKEL, WAND, DACH = 0.7, 9.0, 8.0

stein = kit.mat("feldstein", "#8a8578")
backstein = kit.mat("backstein", "#9a4b36")
blende = kit.mat("putz", "#e9dfc6")
ziegel = kit.mat("dachziegel", "#a4472f")
schatten = kit.mat("laube", "#1d1611")
glas = kit.mat("fenster", "#2c3b47", roughness=0.3)
holz = kit.mat("fachwerk", "#3f2a1c")
tuer = kit.mat("tuerholz", "#6b4a2b")
schiefer = kit.mat("schiefer", "#3d4248", roughness=0.6)
tuch = kit.mat("tuch", "#b3262a")

z0 = SOCKEL
z1 = SOCKEL + WAND
vorn, hinten = -D / 2, D / 2

kit.box("sockel", (W + 0.4, D + 0.4, SOCKEL), (0, 0, SOCKEL / 2), stein)
kit.box("bau", (W, D, WAND), (0, 0, z0 + WAND / 2), backstein)
kit.box("gesims", (W + 0.3, D + 0.3, 0.3), (0, 0, z0 + 4.4), stein)
kit.gable_roof("dach", W, D - 1.4, z1, DACH, ziegel, overhang=0.3, thickness=0.3)


def spitzbogen(name, x, z, breite, kaempfer, scheitel, y_a, y_b, material):
    """Fläche mit Spitzbogen in der Wandebene, von y_a bis y_b durchgesteckt."""
    b = breite / 2
    profil = [(x - b, z), (x + b, z), (x + b, z + kaempfer), (x + b * 0.55, z + (kaempfer + scheitel) / 2 + 0.25),
              (x, z + scheitel), (x - b * 0.55, z + (kaempfer + scheitel) / 2 + 0.25), (x - b, z + kaempfer)]
    return kit.extrude_profile(name, profil, y_a, y_b, material)


def staffelgiebel(name, y_a, y_b, stufen=5, mitte=1.8):
    breite = (W / 2 - mitte / 2) / stufen
    hoehe = DACH * 1.12 / stufen
    links = [(-W / 2 - 0.15, z1 - 0.2)]
    for i in range(stufen):
        x = -W / 2 - 0.15 + i * breite
        links += [(x, z1 + (i + 1) * hoehe), (x + breite, z1 + (i + 1) * hoehe)]
    spitze = z1 + (stufen + 1) * hoehe
    links += [(-mitte / 2, spitze)]
    rechts = [(-x, z) for x, z in reversed(links)]
    kit.extrude_profile(name, links + rechts, y_a, y_b, backstein)
    return hoehe, breite


for name, y_a, y_b, aussen in (("giebel_vorn", vorn - 0.15, vorn + 0.55, vorn - 0.2),
                               ("giebel_hinten", hinten - 0.55, hinten + 0.15, hinten + 0.2)):
    hoehe, breite = staffelgiebel(name, y_a, y_b)
    # weiß geputzte Blendnischen, zur Mitte hin höher
    for i, x in enumerate((-4.6, -2.3, 0.0, 2.3, 4.6)):
        h = (2.6, 4.6, 6.6, 4.6, 2.6)[i]
        ya, yb = (aussen, aussen + 0.1) if aussen < 0 else (aussen - 0.1, aussen)
        spitzbogen(f"{name}_blende{i}", x, z1 + 0.5, 1.1, h - 0.9, h, ya, yb, blende)

# Gerichtslaube: drei offene Spitzbögen, dahinter dunkel
for i, x in enumerate((-4.2, 0.0, 4.2)):
    spitzbogen(f"laube{i}", x, z0, 3.0, 2.2, 3.7, vorn - 0.06, vorn + 0.3, schatten)
kit.box("portal", (1.5, 0.1, 2.5), (0, vorn - 0.02, z0 + 1.25), tuer)
kit.box("treppe1", (11.5, 1.4, 0.35), (0, vorn - 0.7, 0.175), stein)
kit.box("treppe2", (10.5, 0.7, 0.35), (0, vorn - 0.35, 0.525), stein)

# Saalfenster im Obergeschoss, vorn als Spitzbögen
for i, x in enumerate((-4.2, 0.0, 4.2)):
    spitzbogen(f"saal_rahmen{i}", x, z0 + 5.0, 1.9, 2.3, 3.4, vorn - 0.05, vorn + 0.05, blende)
    spitzbogen(f"saal{i}", x, z0 + 5.2, 1.4, 2.0, 2.9, vorn - 0.09, vorn - 0.04, glas)

# Seiten: zwei Fensterreihen
for seite in (-1, 1):
    x = seite * (W / 2 + 0.03)
    for k in range(5):
        y = -7.0 + k * 3.5
        kit.box(f"seite_rahmen_o_{seite}_{k}", (0.1, 1.5, 3.0), (x, y, z0 + 6.5), blende)
        kit.box(f"seite_fenster_o_{seite}_{k}", (0.1, 1.1, 2.6), (x + seite * 0.04, y, z0 + 6.5), glas)
        kit.box(f"seite_rahmen_u_{seite}_{k}", (0.1, 1.3, 1.7), (x, y, z0 + 2.4), blende)
        kit.box(f"seite_fenster_u_{seite}_{k}", (0.1, 0.9, 1.3), (x + seite * 0.04, y, z0 + 2.4), glas)

# Dachreiter mit Glockenstube und spitzem Helm
zr = z1 + DACH - 0.6
kit.box("reiter", (1.7, 1.7, 2.6), (0, 0, zr + 1.3), holz)
for dx, dy in ((0.86, 0), (-0.86, 0), (0, 0.86), (0, -0.86)):
    kit.box(f"schall_{dx}_{dy}", (0.9 if dy else 0.06, 0.9 if dx else 0.06, 1.1), (dx, dy, zr + 1.7), schatten)
bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=1.5, radius2=0.0, depth=4.6,
                                location=(0, 0, zr + 2.6 + 2.3), rotation=(0, 0, 0.7854))
bpy.context.active_object.data.materials.append(schiefer)

# Fahnen in den Farben der Mark an der Schauseite
for x in (-2.1, 2.1):
    kit.box(f"fahnenstange_{x}", (0.08, 0.9, 0.08), (x, vorn - 0.5, z0 + 4.9), holz)
    kit.box(f"fahne_{x}", (0.9, 0.05, 2.2), (x, vorn - 0.85, z0 + 3.75), tuch)
