# Rathaus nach dem Vorbild des Köpenicker Rathauses (1901–1905, märkische
# Backsteingotik): roter Verblendstein mit Bändern aus dunkel glasierten
# Steinen, ein diagonal auf die Ecke gestellter Turm mit Uhr und spitzem Helm,
# an der Marktseite ein Mittelrisalit mit fünfteiligem Staffelgiebel, großem
# Maßwerkfenster des Ratssaals und einer Freitreppe vor dem Portal.
#
# Gegenüber dem Vorbild ist alles auf den Maßstab der Stadt verkleinert (der
# echte Turm misst 54 m, hier 38 m). Grundriss 15 x 22 m wie bisher (siehe
# RATHAUS in src/world/layout.js); in Blender liegt die Marktseite bei +X, die
# Turmecke bei (+X, -Y). Im Spiel zeigt +X nach Osten zum Markt, -Y nach Süden.
# Die Uhrzeiger setzt das Spiel selbst (TOWER in src/world/town.js).
import math

import bmesh
import bpy

backstein = kit.mat("backstein", "#a24f37")
glasur = kit.mat("glasur", "#2e4438", roughness=0.35)
blende = kit.mat("putz", "#ece3cc")
masswerk = kit.mat("masswerk", "#d8ccb0")
sockelstein = kit.mat("feldstein", "#857f74")
ziegel = kit.mat("dachziegel", "#7c3324")
schiefer = kit.mat("schiefer", "#353b42", roughness=0.55)
schatten = kit.mat("laube", "#1d1611")
glas = kit.mat("fenster", "#2c3b47", roughness=0.3)
tuer = kit.mat("tuerholz", "#5e3f24")
zifferblatt = kit.mat("zifferblatt", "#eee6cf", roughness=0.6)
gold = kit.mat("gold", "#d9a842", roughness=0.35)
stufe = kit.mat("treppenstein", "#9b958a")

# Hauptbau
X0, X1 = -7.0, 6.4           # Rückseite, Marktseite
Y0, Y1 = -10.0, 10.6         # Süden (Turmseite), Norden
SOCKEL, TRAUFE = 1.0, 12.0
GESCHOSSE = (1.0, 4.8, 8.4)  # Fußböden der drei Geschosse
DACH = 7.0
FIRST_X = (X0 + X1) / 2
MITTE_Y = (Y0 + Y1) / 2
# Risalit an der Marktseite
RX = 7.2
RY = 3.4
# Turm: quadratisch, über Eck gestellt
TX, TY, TS = 4.95, -8.55, 4.2
T_SCHAFT, T_HELM, T_SPITZE = 26.0, 28.0, 38.0
UHR_Z = 20.6


def prisma(name, punkte, z0, z1, material):
    """Senkrechtes Prisma über einem Vieleck in der XY-Ebene."""
    bm = bmesh.new()
    unten = [bm.verts.new((x, y, z0)) for x, y in punkte]
    oben = [bm.verts.new((x, y, z1)) for x, y in punkte]
    bm.faces.new(unten)
    bm.faces.new(list(reversed(oben)))
    n = len(punkte)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((unten[i], unten[j], oben[j], oben[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(material)
    return obj


def tafel(name, ursprung, winkel, profil, n0, n1, material):
    """Fläche auf einer Wand: Profil (u, z) in der Wandebene, von n0 bis n1 vor
    der Wand. winkel: Richtung der Außennormalen in der XY-Ebene."""
    nx, ny = math.cos(winkel), math.sin(winkel)
    ux, uy = -ny, nx
    ox, oy = ursprung
    bm = bmesh.new()
    vorn = [bm.verts.new((ox + u * ux + n1 * nx, oy + u * uy + n1 * ny, z)) for u, z in profil]
    hinten = [bm.verts.new((ox + u * ux + n0 * nx, oy + u * uy + n0 * ny, z)) for u, z in profil]
    bm.faces.new(vorn)
    bm.faces.new(list(reversed(hinten)))
    k = len(profil)
    for i in range(k):
        j = (i + 1) % k
        bm.faces.new((vorn[i], hinten[i], hinten[j], vorn[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(material)
    return obj


def spitzbogen(u, breite, z0, kaempfer, scheitel):
    """Profil eines Spitzbogens: senkrechte Leibung bis zum Kämpfer, dann spitz."""
    b = breite / 2
    h = scheitel - kaempfer
    return [(u - b, z0), (u + b, z0), (u + b, kaempfer), (u + b * 0.82, kaempfer + h * 0.42),
            (u + b * 0.46, kaempfer + h * 0.78), (u, scheitel), (u - b * 0.46, kaempfer + h * 0.78),
            (u - b * 0.82, kaempfer + h * 0.42), (u - b, kaempfer)]


def rechteck(u, breite, z0, z1):
    b = breite / 2
    return [(u - b, z0), (u + b, z0), (u + b, z1), (u - b, z1)]


def kreis(u, z, r, n=12):
    return [(u + r * math.cos(2 * math.pi * k / n), z + r * math.sin(2 * math.pi * k / n)) for k in range(n)]


def fenster(name, ursprung, winkel, u, breite, z0, z1, spitz=True):
    """Fenster mit hellem Gewände: Rahmen, Glas, Mittelpfosten."""
    if spitz:
        kaempfer = z1 - breite * 0.55
        tafel(f"{name}_gewaende", ursprung, winkel, spitzbogen(u, breite + 0.3, z0 - 0.12, kaempfer, z1 + 0.18), 0.0, 0.06, blende)
        tafel(f"{name}_glas", ursprung, winkel, spitzbogen(u, breite, z0, kaempfer, z1), 0.0, 0.09, glas)
    else:
        tafel(f"{name}_gewaende", ursprung, winkel, rechteck(u, breite + 0.3, z0 - 0.12, z1 + 0.15), 0.0, 0.06, blende)
        tafel(f"{name}_glas", ursprung, winkel, rechteck(u, breite, z0, z1), 0.0, 0.09, glas)
    if breite > 0.9:
        tafel(f"{name}_pfosten", ursprung, winkel, rechteck(u, 0.08, z0, z1 - 0.05), 0.0, 0.11, masswerk)


def band(name, punkte, z, hoehe, material, vor=0.05):
    """Umlaufendes Gesims oder Glasurband entlang eines Wandzugs."""
    for i in range(len(punkte) - 1):
        (ax, ay), (bx, by) = punkte[i], punkte[i + 1]
        laenge = math.hypot(bx - ax, by - ay)
        winkel = math.atan2(by - ay, bx - ax)
        kit.box(f"{name}_{i}", (laenge + vor * 2, vor * 2 + 0.02, hoehe),
                ((ax + bx) / 2, (ay + by) / 2, z), material, rot=(0, 0, winkel))


def pyramide(name, x, y, z, radius, hoehe, material, ecken=4, drehung=math.pi / 4):
    bpy.ops.mesh.primitive_cone_add(vertices=ecken, radius1=radius, radius2=0.0, depth=hoehe,
                                    location=(x, y, z + hoehe / 2), rotation=(0, 0, drehung))
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(material)
    return obj


# ---------------------------------------------------------------- Hauptbau

# Die Südostecke steckt im Turm
grundriss = [(X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1)]
prisma("sockel", [(x + (0.12 if x > 0 else -0.12), y + (0.12 if y > 0 else -0.12)) for x, y in grundriss], 0, SOCKEL, sockelstein)
prisma("bau", grundriss, SOCKEL, TRAUFE, backstein)
umlauf = [(3.4, Y0), (X0, Y0), (X0, Y1), (X1, Y1), (X1, -7.0)]
for i, z in enumerate((GESCHOSSE[1] - 0.15, GESCHOSSE[2] - 0.15)):
    band(f"glasurband{i}", umlauf, z, 0.32, glasur)
band("traufgesims", umlauf, TRAUFE - 0.25, 0.5, blende, vor=0.12)
# Fries unter der Traufe: dunkle Blenden im hellen Band
for seite, (a, b), achse in (("ost", (-7.0, Y1), "y"), ("west", (Y0, Y1), "y"), ("sued", (X0, 3.4), "x"), ("nord", (X0, X1), "x")):
    n = int((b - a) / 1.1)
    for k in range(n):
        t = a + (k + 0.5) * (b - a) / n
        if seite == "ost" and abs(t) < RY + 0.3:
            continue
        if achse == "y":
            x = X1 + 0.13 if seite == "ost" else X0 - 0.13
            kit.box(f"fries_{seite}{k}", (0.04, 0.45, 0.28), (x, t, TRAUFE - 0.25), schatten)
        else:
            y = Y0 - 0.13 if seite == "sued" else Y1 + 0.13
            kit.box(f"fries_{seite}{k}", (0.45, 0.04, 0.28), (t, y, TRAUFE - 0.25), schatten)

# Dach mit Staffelgiebeln an Süd- und Nordseite
kit.gable_roof("dach", X1 - X0, Y1 - Y0 - 0.8, TRAUFE, DACH, ziegel, overhang=0.25, thickness=0.3)
for o in bpy.context.scene.objects:
    if o.name.startswith("dach"):
        o.location.x += FIRST_X
        o.location.y += MITTE_Y


def staffelgiebel(name, y, aussen, stufen=5):
    """Staffelgiebel über der Giebelwand bei y; aussen: -1 Süden, 1 Norden."""
    breite = (X1 - X0) / 2 / (stufen + 0.5)
    hoehe = DACH * 1.18 / (stufen + 0.6)
    profil = [(X0, TRAUFE - 0.3)]
    for i in range(stufen):
        x = X0 + i * breite
        profil += [(x, TRAUFE + (i + 1) * hoehe), (x + breite, TRAUFE + (i + 1) * hoehe)]
    spitze = TRAUFE + (stufen + 1) * hoehe
    profil += [(FIRST_X - breite / 2, spitze)]
    profil += [(2 * FIRST_X - px, pz) for px, pz in reversed(profil)]
    # nach innen versetzt, damit die Südostecke im Turm verschwindet
    y_a, y_b = (y - 0.05, y + 0.55) if aussen < 0 else (y - 0.55, y + 0.05)
    kit.extrude_profile(name, profil, y_a, y_b, backstein)
    # Deckplatten und kleine Fialen auf den Stufen
    for i in range(stufen + 1):
        for seite in (-1, 1):
            if i == stufen and seite == 1:
                continue
            x = FIRST_X + seite * ((X1 - X0) / 2 - i * breite - breite / 2)
            z = TRAUFE + (i + 1) * hoehe if i < stufen else spitze
            if i == stufen:
                x = FIRST_X
            kit.box(f"{name}_deck{i}_{seite}", (breite * 0.9, 0.75, 0.14), (x, (y_a + y_b) / 2, z + 0.07), blende)
            pyramide(f"{name}_fiale{i}_{seite}", x, (y_a + y_b) / 2, z + 0.14, 0.32, 0.9 if i < stufen else 1.6, backstein)
    # weiße Blendnischen, zur Mitte hin höher
    flaeche = y_a - 0.01 if aussen < 0 else y_b + 0.01
    winkel = -math.pi / 2 if aussen < 0 else math.pi / 2
    for k, (u, h) in enumerate(((-4.6, 2.2), (-2.3, 4.4), (0.0, 6.2), (2.3, 4.4), (4.6, 2.2))):
        u_wand = u if aussen > 0 else -u
        tafel(f"{name}_blende{k}", (FIRST_X, flaeche), winkel, spitzbogen(u_wand, 1.0, TRAUFE + 0.5, TRAUFE + h - 0.6, TRAUFE + h),
              0.0, 0.05, blende)
    # Rundfenster in der mittleren Blende
    tafel(f"{name}_rose", (FIRST_X, flaeche), winkel, kreis(0.0, TRAUFE + 3.0, 0.42), 0.0, 0.08, glas)


staffelgiebel("giebel_sued", Y0, -1)
staffelgiebel("giebel_nord", Y1, 1)

# ---------------------------------------------------------------- Risalit

prisma("risalit", [(X1 - 0.1, -RY), (RX, -RY), (RX, RY), (X1 - 0.1, RY)], SOCKEL, TRAUFE, backstein)
prisma("risalit_sockel", [(X1, -RY - 0.12), (RX + 0.12, -RY - 0.12), (RX + 0.12, RY + 0.12), (X1, RY + 0.12)], 0, SOCKEL, sockelstein)
# Querdach hinter dem Giebel
quer = 6.3
for seite in (-1, 1):
    profil = [(seite * (RY + 0.25), TRAUFE - 0.2), (0.0, TRAUFE + quer), (0.0, TRAUFE + quer + 0.3), (seite * (RY + 0.25), TRAUFE + 0.1)]
    teil = kit.extrude_profile(f"querdach_{seite}", profil, 0, RX - FIRST_X, ziegel)
    # Profil liegt in XZ; um die Hochachse drehen, damit der First entlang X läuft
    teil.rotation_euler = (0, 0, math.pi / 2)
    teil.location = (RX - 0.3, 0, 0)

# Fünfteiliger Staffelgiebel: fünf Felder zwischen Pfeilern mit Fialen, die Mitte am höchsten
FELD = RY * 2 / 5
GIEBEL = (2.6, 5.2, 8.4, 5.2, 2.6)
profil = [(-RY - 0.05, TRAUFE)]
for k, h in enumerate(GIEBEL):
    u0 = -RY - 0.05 + k * FELD
    profil += [(u0, TRAUFE + h), (u0 + FELD + (0.1 if k == 4 else 0), TRAUFE + h)]
profil += [(RY + 0.05, TRAUFE)]
# Profil liegt in der Wandebene (u entlang Y, Blick von Osten)
tafel("schaugiebel", (RX, 0), 0.0, [(-u, z) for u, z in profil], -0.55, 0.0, backstein)
for k, h in enumerate(GIEBEL):
    u = -RY + (k + 0.5) * FELD
    y = -u
    # Abdeckung, Fiale, Blendnische mit Maßwerk
    kit.box(f"schaugiebel_deck{k}", (0.8, FELD + 0.08, 0.14), (RX - 0.27, y, TRAUFE + h + 0.07), blende)
    tafel(f"schaugiebel_blende{k}", (RX, 0), 0.0, spitzbogen(u, FELD * 0.62, TRAUFE + 0.5, TRAUFE + h - FELD * 0.55 - 0.3, TRAUFE + h - 0.35),
          0.0, 0.05, blende)
for k in range(6):
    u = -RY + k * FELD
    h_links = GIEBEL[k - 1] if k > 0 else 0
    h_rechts = GIEBEL[k] if k < 5 else 0
    h = max(h_links, h_rechts)
    kit.box(f"schaugiebel_pfeiler{k}", (0.7, 0.36, h + 0.6), (RX - 0.2, -u, TRAUFE + (h + 0.6) / 2 - 0.1), backstein)
    pyramide(f"schaugiebel_fiale{k}", RX - 0.2, -u, TRAUFE + h + 0.5, 0.3, 1.3, backstein)
# Maßwerkrosette im höchsten Feld
tafel("rosette_rand", (RX, 0), 0.0, kreis(0.0, TRAUFE + 5.6, 0.72, 16), 0.0, 0.06, masswerk)
tafel("rosette", (RX, 0), 0.0, kreis(0.0, TRAUFE + 5.6, 0.58, 16), 0.0, 0.1, glas)
for k in range(3):
    a = k * math.pi / 3
    kit.box(f"rosette_steg{k}", (0.12, 1.1, 0.07), (RX + 0.1, 0, TRAUFE + 5.6), masswerk, rot=(a, 0, 0))

# Maßwerkfenster des Ratssaals über zwei Geschosse
tafel("saal_gewaende", (RX, 0), 0.0, spitzbogen(0.0, 3.6, GESCHOSSE[1] + 0.35, 9.6, 11.65), 0.0, 0.06, blende)
tafel("saal_glas", (RX, 0), 0.0, spitzbogen(0.0, 3.1, GESCHOSSE[1] + 0.5, 9.7, 11.4), 0.0, 0.09, glas)
for u in (-0.78, 0.0, 0.78):
    tafel(f"saal_pfosten{u}", (RX, 0), 0.0, rechteck(u, 0.1, GESCHOSSE[1] + 0.5, 9.95 if u else 10.9), 0.0, 0.12, masswerk)
tafel("saal_riegel", (RX, 0), 0.0, rechteck(0.0, 3.1, 7.6, 7.72), 0.0, 0.12, masswerk)
for u in (-0.78, 0.78):
    tafel(f"saal_pass{u}", (RX, 0), 0.0, kreis(u, 10.55, 0.34, 10), 0.0, 0.11, masswerk)
    tafel(f"saal_passglas{u}", (RX, 0), 0.0, kreis(u, 10.55, 0.24, 10), 0.0, 0.125, glas)

# Portal mit gestuftem Gewände und Freitreppe
tafel("portal_gewaende2", (RX, 0), 0.0, spitzbogen(0.0, 2.9, SOCKEL, SOCKEL + 2.5, SOCKEL + 3.7), 0.0, 0.05, blende)
tafel("portal_gewaende1", (RX, 0), 0.0, spitzbogen(0.0, 2.5, SOCKEL, SOCKEL + 2.45, SOCKEL + 3.45), 0.0, 0.09, backstein)
tafel("portal_nische", (RX, 0), 0.0, spitzbogen(0.0, 2.0, SOCKEL, SOCKEL + 2.4, SOCKEL + 3.2), 0.0, 0.12, schatten)
tafel("portal_tuer", (RX, 0), 0.0, rechteck(0.0, 1.8, SOCKEL, SOCKEL + 2.35), 0.0, 0.14, tuer)
tafel("portal_fuge", (RX, 0), 0.0, rechteck(0.0, 0.05, SOCKEL, SOCKEL + 2.35), 0.0, 0.16, schatten)
for i in range(4):
    tiefe = 0.36 * (4 - i)
    kit.box(f"treppe{i}", (tiefe, 4.4 - i * 0.2, 0.25), (RX + tiefe / 2, 0, 0.125 + i * 0.25), stufe)
for y in (-2.35, 2.35):  # Wangen der Treppe
    kit.box(f"treppenwange{y}", (1.5, 0.35, 1.25), (RX + 0.75, y, 0.62), sockelstein)
    kit.box(f"treppenwange_deck{y}", (1.6, 0.45, 0.12), (RX + 0.8, y, 1.3), blende)
# Fenster neben dem Portal im Risalit
for y in (-2.45, 2.45):
    fenster(f"risalit_eg{y}", (RX, 0), 0.0, -y, 0.8, SOCKEL + 1.2, SOCKEL + 3.1)

# ---------------------------------------------------------------- Fenster

def fensterreihe(seite, ursprung, winkel, achsen):
    for k, u in enumerate(achsen):
        fenster(f"{seite}_eg{k}", ursprung, winkel, u, 1.1, GESCHOSSE[0] + 0.9, GESCHOSSE[1] - 0.6, spitz=False)
        fenster(f"{seite}_og1_{k}", ursprung, winkel, u, 1.2, GESCHOSSE[1] + 0.6, GESCHOSSE[2] - 0.45)
        fenster(f"{seite}_og2_{k}", ursprung, winkel, u, 1.2, GESCHOSSE[2] + 0.6, TRAUFE - 0.9)


# Marktseite (u läuft entlang Y, weil die Normale nach +X zeigt); südlich davon steht der Turm
fensterreihe("ost", (X1, 0), 0.0, [9.4, 7.3, 5.2, -5.2])
# Rückseite und Nordseite
fensterreihe("west", (X0, 0), math.pi, [-9.0, -6.3, -3.6, -0.9, 1.8, 4.5, 7.2, 9.6])
fensterreihe("nord", (0, Y1), math.pi / 2, [4.8, 1.8, -1.2, -4.2])
# Südseite zur Gasse, neben dem Turm
fensterreihe("sued", (0, Y0), -math.pi / 2, [2.4, -0.4, -3.2, -5.9])

# Dachgauben
for seite, x in ((1, X1 - 1.2), (-1, X0 + 1.2)):
    for y in (6.4, 8.8) if seite > 0 else (-6.5, 0.0, 6.5):
        kit.box(f"gaube_{seite}_{y}", (1.2, 1.3, 1.3), (x - seite * 0.35, y, TRAUFE + 1.7), backstein)
        tafel(f"gaube_glas_{seite}_{y}", (x + seite * 0.26, y), 0.0 if seite > 0 else math.pi, rechteck(0, 0.6, TRAUFE + 1.3, TRAUFE + 2.1), 0.0, 0.05, glas)
        dach = kit.gable_roof(f"gaubendach_{seite}_{y}", 1.5, 1.6, TRAUFE + 2.35, 0.8, ziegel, overhang=0.1, thickness=0.1)
        for teil in dach:
            teil.rotation_euler = (0, 0, math.pi / 2)
            teil.location = (x - seite * 0.45, y, 0)

# ---------------------------------------------------------------- Turm

DIAG = math.pi / 4
halb = TS / 2


def turm_punkte(s, vor=0.0):
    """Ecken des über Eck gestellten Quadrats mit Seitenlänge s."""
    r = s / math.sqrt(2) + vor
    return [(TX + r * math.cos(a), TY + r * math.sin(a)) for a in (0, math.pi / 2, math.pi, 3 * math.pi / 2)]


prisma("turm_sockel", turm_punkte(TS + 0.3), 0, SOCKEL + 0.3, sockelstein)
prisma("turm", turm_punkte(TS), SOCKEL, T_SCHAFT, backstein)
# Ecklisenen
for i, (x, y) in enumerate(turm_punkte(TS)):
    kit.box(f"turm_lisene{i}", (0.55, 0.55, T_SCHAFT - SOCKEL), (x, y, (T_SCHAFT + SOCKEL) / 2), backstein, rot=(0, 0, DIAG))
# Bänder, Turmfenster, Uhr, Schallöffnungen je Seite
for f in range(4):
    winkel = DIAG + f * math.pi / 2 - math.pi / 2  # Normalen: SO, NO, NW, SW
    nx, ny = math.cos(winkel), math.sin(winkel)
    mitte = (TX + nx * halb, TY + ny * halb)
    for z in (TRAUFE - 0.1, 17.6, T_SCHAFT - 0.4):
        kit.box(f"turm_band{f}_{z}", (0.16, TS + 0.5, 0.34), (mitte[0] + nx * 0.05, mitte[1] + ny * 0.05, z), glasur if z < T_SCHAFT - 1 else blende,
                rot=(0, 0, winkel))
    if f == 0:  # Turmfenster in der freien Seite zur Straßenecke, unten ein Nebenportal
        tafel("turmportal_gewaende", mitte, winkel, spitzbogen(0.0, 1.9, SOCKEL + 0.3, SOCKEL + 2.4, SOCKEL + 3.3), 0.0, 0.05, blende)
        tafel("turmportal", mitte, winkel, spitzbogen(0.0, 1.4, SOCKEL + 0.3, SOCKEL + 2.3, SOCKEL + 3.0), 0.0, 0.09, tuer)
        for z0 in (5.6, 9.2, 13.4):
            tafel(f"turm_schlitz{f}_{z0}", mitte, winkel, spitzbogen(0.0, 0.55, z0, z0 + 1.5, z0 + 1.95), 0.0, 0.08, glas)
            tafel(f"turm_schlitzrahmen{f}_{z0}", mitte, winkel, spitzbogen(0.0, 0.8, z0 - 0.1, z0 + 1.5, z0 + 2.1), 0.0, 0.04, blende)
    # Uhr mit Zifferblatt und Stundenmarken
    tafel(f"uhr_ring{f}", mitte, winkel, kreis(0.0, UHR_Z, 1.32, 20), 0.0, 0.06, glasur)
    tafel(f"uhr{f}", mitte, winkel, kreis(0.0, UHR_Z, 1.18, 20), 0.0, 0.09, zifferblatt)
    for h in range(12):
        a = h * math.pi / 6
        u, z = math.sin(a) * 0.98, UHR_Z + math.cos(a) * 0.98
        tafel(f"uhr_marke{f}_{h}", mitte, winkel, rechteck(u, 0.09 if h % 3 else 0.14, z - 0.08, z + 0.08), 0.0, 0.11, schatten)
    # Schallarkaden der Glockenstube
    for u in (-0.75, 0.75):
        tafel(f"schall{f}_{u}", mitte, winkel, spitzbogen(u, 0.95, 22.4, 24.2, 25.1), 0.0, 0.06, schatten)
        tafel(f"schallrahmen{f}_{u}", mitte, winkel, spitzbogen(u, 1.2, 22.3, 24.2, 25.3), 0.0, 0.03, blende)
    # Wimperg: Ziergiebel über jeder Seite
    tafel(f"wimperg{f}", mitte, winkel, [(-halb + 0.25, T_SCHAFT - 0.2), (halb - 0.25, T_SCHAFT - 0.2), (0.0, T_SCHAFT + 3.4)], -0.35, 0.12, backstein)
    tafel(f"wimperg_blende{f}", mitte, winkel, spitzbogen(0.0, 0.8, T_SCHAFT + 0.2, T_SCHAFT + 1.2, T_SCHAFT + 2.1), 0.0, 0.15, blende)
    pyramide(f"wimperg_kreuzblume{f}", mitte[0] + nx * 0.05, mitte[1] + ny * 0.05, T_SCHAFT + 3.3, 0.18, 0.6, blende)
# Ecktürmchen an den vier Ecken
for i, (x, y) in enumerate(turm_punkte(TS, 0.1)):
    kit.box(f"eckturm{i}", (0.7, 0.7, 2.0), (x, y, T_SCHAFT + 0.9), backstein, rot=(0, 0, DIAG))
    pyramide(f"eckturm_helm{i}", x, y, T_SCHAFT + 1.9, 0.55, 2.4, schiefer, drehung=0)
# Achteckiger Helm mit Knauf und Wetterfahne
pyramide("helm", TX, TY, T_HELM - 2.2, TS / 2 + 0.15, T_SPITZE - T_HELM + 2.2, schiefer, ecken=8, drehung=math.pi / 8)
bpy.ops.mesh.primitive_uv_sphere_add(segments=8, ring_count=5, radius=0.28, location=(TX, TY, T_SPITZE + 0.1))
bpy.context.active_object.data.materials.append(gold)
kit.box("fahnenstange", (0.06, 0.06, 1.6), (TX, TY, T_SPITZE + 0.9), gold)
kit.box("wetterfahne", (0.05, 0.9, 0.45), (TX, TY + 0.45, T_SPITZE + 1.25), gold)

# Stufen vor dem Nebenportal im Turm (Seite zur Straßenecke)
se = -math.pi / 4
for i in range(5):
    tiefe = 0.3 * (5 - i)
    r = halb + 0.15 + tiefe / 2
    kit.box(f"turmtreppe{i}", (tiefe, 2.2 - i * 0.1, 0.26), (TX + math.cos(se) * r, TY + math.sin(se) * r, 0.13 + i * 0.26), stufe, rot=(0, 0, se))
