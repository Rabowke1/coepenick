"""Tischlerei als Hilfsmodul: Stufe I (Werkstatt) und Stufe III (Meisterschreinerei).

Beide teilen Schauer, Hof und Zunftschild; die Meisterschreinerei hat ein
gemauertes Erdgeschoss, drei vorkragende Geschosse, einen Erker, Laternen am
Eingang und statt der Möbel im Hof eine überdachte Auslage. Die Werkhalle der
Stufe II ist ein eigenes Asset (werkhalle.py) und steht links daneben.
"""
import importlib
import math

import bpy
import kit

import _fachwerk

importlib.reload(_fachwerk)


def bauen(meister=False):
    W, D = 7.0, 9.0
    if meister:
        _fachwerk.haus(w=W, d=D, geschosse=[3.0, 2.5, 2.3], krag=0.35, dach=3.8, eg_stein=True,
                       felder_x=4, felder_y=5, seed=6)
    else:
        _fachwerk.haus(w=W, d=D, geschosse=[2.7, 2.4], dach=3.6, felder_x=4, felder_y=5, seed=6)

    dunkel = kit.mat("fachwerk", "#3f2a1c")
    frisch = kit.mat("frischholz", "#d9b98a")
    bretter = kit.mat("bretter", "#7a5c3c")
    schindel = kit.mat("schindel", "#5e4a36")
    rinde = kit.mat("rinde", "#4b3a2b")
    eisen = kit.mat("eisen", "#50545a", roughness=0.5)
    spaene = kit.mat("spaene", "#cdb98c")
    schild = kit.mat("schild", "#ece0c4")

    wand, vorn = W / 2, -D / 2


    def stamm(name, x, y, z, laenge, radius):
        """Liegender Stamm entlang X mit hellen Schnittflächen."""
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=radius, depth=laenge, location=(x, y, z), rotation=(0, math.pi / 2, 0))
        bpy.context.active_object.data.materials.append(rinde)
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=radius * 0.86, depth=laenge + 0.04, location=(x, y, z), rotation=(0, math.pi / 2, 0))
        bpy.context.active_object.data.materials.append(frisch)


    def beine(name, x, y, breite, tiefe, hoehe, dicke, material):
        for sx in (-1, 1):
            for sy in (-1, 1):
                kit.box(f"{name}_bein_{sx}_{sy}", (dicke, dicke, hoehe),
                        (x + sx * (breite / 2 - dicke), y + sy * (tiefe / 2 - dicke), hoehe / 2), material)


    # --- Werkstattschauer: Pultdach auf Pfosten, zur Straße und Seite offen
    aussen = wand + 4.6
    kit.extrude_profile("schauer_dach", [(wand, 3.0), (aussen + 0.3, 2.2), (aussen + 0.3, 2.34), (wand, 3.14)], -4.3, 4.3, schindel)
    for y in (-4.0, 0.0, 4.0):
        kit.box(f"schauer_pfosten_{y}", (0.2, 0.2, 2.25), (aussen - 0.2, y, 1.125), dunkel)
        kit.beam(f"schauer_kopfband_{y}", "left", aussen - 0.2, y, 1.7, y + (0.6 if y < 3 else -0.6), 2.2, dunkel, width=0.1)
    kit.box("schauer_pfette", (0.18, 8.4, 0.18), (aussen - 0.2, 0, 2.2), dunkel)
    kit.box("schauer_rueckwand", (4.5, 0.1, 2.2), (wand + 2.3, 4.2, 1.1), bretter)
    kit.box("spaene", (4.4, 8.2, 0.04), (wand + 2.3, 0, 0.02), spaene)

    # Hobelbank mit Werkstück und Hobel
    bx, by = wand + 2.6, -1.9
    kit.box("bank_platte", (0.8, 2.5, 0.14), (bx, by, 0.86), frisch)
    beine("bank", bx, by, 0.8, 2.5, 0.8, 0.12, bretter)
    kit.box("bank_zange", (0.24, 0.4, 0.3), (bx - 0.45, by - 0.9, 0.78), bretter)
    kit.box("werkstueck", (0.32, 2.0, 0.05), (bx + 0.05, by + 0.1, 0.955), frisch)
    kit.box("hobel", (0.09, 0.34, 0.1), (bx + 0.05, by - 0.3, 1.03), dunkel)
    kit.box("hobel_griff", (0.05, 0.08, 0.1), (bx + 0.05, by - 0.4, 1.12), dunkel)

    # Bretterstapel mit Stapelleisten, angelehnte Bohlen, Gestellsäge an der Wand
    for i in range(7):
        kit.box(f"stapel{i}", (1.15, 3.4, 0.07), (wand + 3.4 + (i % 2) * 0.05, 2.1, 0.2 + i * 0.11), frisch)
    for y in (0.8, 2.1, 3.4):
        kit.box(f"stapelleiste_{y}", (1.2, 0.08, 0.14), (wand + 3.4, y, 0.07), bretter)
    for i, y in enumerate((0.5, 0.85, 1.25, 1.6)):
        kit.box(f"bohle{i}", (0.07, 0.3, 2.7), (wand + 0.42, y, 1.3), frisch, rot=(0, -0.16, 0))
    sx, sy, sz = wand + 0.08, -2.4, 1.75
    kit.box("saege_oben", (0.05, 1.0, 0.06), (sx, sy, sz + 0.3), bretter)
    kit.box("saege_blatt", (0.02, 1.0, 0.05), (sx, sy, sz - 0.3), eisen)
    for dy in (-0.5, 0.5):
        kit.box(f"saege_arm_{dy}", (0.05, 0.06, 0.66), (sx, sy + dy, sz), bretter)

    # --- Vor dem Haus: Stammholz, Sägebock, fertige Möbel
    for i, y in enumerate((-6.9, -6.25, -5.6)):
        stamm(f"stamm_u{i}", wand + 2.2, y, 0.32, 4.2, 0.32)
    for i, y in enumerate((-6.58, -5.93)):
        stamm(f"stamm_o{i}", wand + 2.2 + 0.15 * i, y, 0.87, 4.0 - 0.3 * i, 0.3)

    kx, ky = -2.3, -6.6
    for dx in (-0.55, 0.55):
        for neigung in (-0.5, 0.5):
            kit.box(f"bock_{dx}_{neigung}", (0.09, 0.09, 1.25), (kx + dx, ky, 0.52), dunkel, rot=(neigung, 0, 0))
    stamm("bock_stamm", kx, ky, 0.86, 2.3, 0.17)

    tx, ty = 2.1, -5.9
    kit.box("tisch_platte", (1.5, 0.85, 0.07), (tx, ty, 0.76), frisch)
    beine("tisch", tx, ty, 1.5, 0.85, 0.74, 0.09, frisch)
    for i, (x, y) in enumerate(((tx - 0.5, ty - 0.85), (tx + 0.55, ty - 0.8))):
        kit.box(f"schemel{i}", (0.42, 0.42, 0.05), (x, y, 0.46), frisch)
        beine(f"schemel{i}", x, y, 0.42, 0.42, 0.44, 0.06, frisch)
    ux, uy = 0.55, -5.55  # Stuhl mit Lehne
    kit.box("stuhl_sitz", (0.45, 0.45, 0.05), (ux, uy, 0.47), frisch)
    beine("stuhl", ux, uy, 0.45, 0.45, 0.45, 0.06, frisch)
    kit.box("stuhl_lehne", (0.45, 0.05, 0.6), (ux, uy + 0.2, 0.8), frisch)
    if not meister:  # in der Meisterschreinerei steht hier die Auslage
        cx, cy = -2.9, -5.15  # Truhe mit Eisenbändern
        kit.box("truhe", (1.1, 0.6, 0.5), (cx, cy, 0.25), bretter)
        kit.box("truhe_deckel", (1.16, 0.66, 0.1), (cx, cy, 0.55), bretter)
        for dx in (-0.35, 0.35):
            kit.box(f"truhe_band_{dx}", (0.07, 0.68, 0.62), (cx + dx, cy, 0.31), eisen)

    if meister:
        meisterteile(W, D, dunkel, frisch, bretter, eisen, schild)

    # --- Zunftschild: Ausleger am Obergeschoss, daran die Tafel mit dem Hobel
    hx, hz = 2.55, (3.75 if not meister else 4.05)
    kit.box("ausleger", (0.09, 1.5, 0.09), (hx, vorn - 0.9, hz), eisen)
    kit.beam("ausleger_strebe", "left", hx, vorn - 0.3, hz - 0.7, vorn - 1.1, hz - 0.05, eisen, width=0.05, proud=0.025)
    for dy in (-0.32, 0.32):
        kit.box(f"kette_{dy}", (0.03, 0.03, 0.3), (hx, vorn - 1.05 + dy, hz - 0.18), eisen)
    kit.box("tafel_rahmen", (0.07, 1.06, 0.86), (hx, vorn - 1.05, hz - 0.75), dunkel)
    kit.box("tafel", (0.1, 0.94, 0.74), (hx, vorn - 1.05, hz - 0.75), schild)
    # Hobel als Sinnbild, auf beiden Seiten
    kit.box("zeichen_sohle", (0.13, 0.66, 0.16), (hx, vorn - 1.05, hz - 0.88), dunkel)
    kit.box("zeichen_griff", (0.13, 0.12, 0.2), (hx, vorn - 0.86, hz - 0.72), dunkel)
    kit.box("zeichen_horn", (0.13, 0.1, 0.14), (hx, vorn - 1.3, hz - 0.75), dunkel)
    kit.box("zeichen_eisen", (0.13, 0.05, 0.3), (hx, vorn - 1.08, hz - 0.72), eisen, rot=(0.5, 0, 0))

    # Ursprung in die Mitte des Grundstücks legen
    for obj in kit.meshes():
        obj.location.x -= 2.15
        obj.location.y += 1.2


def meisterteile(W, D, dunkel, frisch, bretter, eisen, schild):
    """Erker, Laternen und Auslage der Meisterschreinerei (vor dem Verschieben des Ursprungs)."""
    eiche = kit.mat("eiche", "#8a5a32")
    glas = kit.mat("fenster", _fachwerk.FARBEN["glas"], roughness=0.3)
    putz = kit.mat("putz", _fachwerk.FARBEN["putz"])
    ziegel = kit.mat("dachziegel", _fachwerk.FARBEN["ziegel"])
    gold = kit.mat("gold", "#d9a842", roughness=0.4)
    tuch = kit.mat("tuch_rot", "#9c2f22")

    # Erker im ersten Obergeschoss: kragt vor, drei Fenster, eigenes Walmdächlein
    vorn = -D / 2 - 0.35
    ex, ez, eb, et, eh = -1.6, 3.5 + 0.5, 1.9, 0.7, 2.1
    kit.box("erker", (eb, et, eh), (ex, vorn - et / 2, ez + eh / 2), putz)
    for dx in (-eb / 2 + 0.06, eb / 2 - 0.06):
        kit.box(f"erker_stiel_{dx}", (0.12, et + 0.04, eh), (ex + dx, vorn - et / 2, ez + eh / 2), dunkel)
    kit.box("erker_schwelle", (eb + 0.1, et + 0.1, 0.16), (ex, vorn - et / 2, ez + 0.05), dunkel)
    for i, dx in enumerate((-0.55, 0.0, 0.55)):
        kit.box(f"erker_fenster{i}", (0.38, 0.06, 0.9), (ex + dx, vorn - et - 0.02, ez + 1.1), glas)
    for s in (-1, 1):
        kit.box(f"erker_konsole{s}", (0.14, 0.6, 0.14), (ex + s * 0.75, vorn - 0.3, ez - 0.2), dunkel, rot=(0.6, 0, 0))
    kit.extrude_profile("erker_dach", [(ex - eb / 2 - 0.15, ez + eh), (ex + eb / 2 + 0.15, ez + eh), (ex, ez + eh + 0.7)],
                        vorn - et - 0.2, vorn, ziegel)

    # Laternen links und rechts der Tür (das Glas leuchtet nachts mit den Fenstern)
    for i, lx in enumerate((-1.65, 0.75)):
        ly, lz = -D / 2, 2.3
        kit.box(f"laterne_arm{i}", (0.05, 0.4, 0.05), (lx, ly - 0.15, lz + 0.35), eisen)
        kit.box(f"laterne_dach{i}", (0.3, 0.3, 0.08), (lx, ly - 0.35, lz + 0.3), eisen)
        kit.box(f"laterne_glas{i}", (0.22, 0.22, 0.3), (lx, ly - 0.35, lz + 0.1), glas)
        kit.box(f"laterne_boden{i}", (0.26, 0.26, 0.05), (lx, ly - 0.35, lz - 0.07), eisen)

    # Auslage links der Tür an der Hauswand: Podest unter einem Vordach mit rotem Behang, darauf Meisterstücke
    ax, ay = -2.25, -D / 2 - 0.5
    kit.box("auslage_podest", (2.2, 0.9, 0.3), (ax, ay, 0.15), eiche)
    for dx in (-1.0, 1.0):
        kit.box(f"auslage_pfosten{dx}", (0.1, 0.1, 2.2), (ax + dx, ay - 0.4, 1.1), dunkel)
    kit.extrude_profile("auslage_dach", [(ax - 1.2, 2.2), (ax + 1.2, 2.2), (ax + 1.2, 2.32), (ax - 1.2, 2.32)],
                        ay - 0.6, ay + 0.45, ziegel)
    kit.box("auslage_behang", (2.4, 0.04, 0.3), (ax, ay - 0.61, 2.06), tuch)
    for i, dx in enumerate((-0.8, -0.4, 0.0, 0.4, 0.8)):
        kit.box(f"auslage_zacke{i}", (0.2, 0.04, 0.2), (ax + dx, ay - 0.61, 1.9), tuch, rot=(0, 0.785, 0))
    # Schrank, Truhe mit Goldbeschlag, Lehnstuhl
    kit.box("auslage_schrank", (0.7, 0.4, 1.4), (ax + 0.65, ay + 0.15, 1.0), eiche)
    kit.box("auslage_schrank_fuge", (0.02, 0.42, 1.2), (ax + 0.65, ay + 0.14, 1.0), dunkel)
    kit.box("auslage_truhe", (0.7, 0.4, 0.4), (ax - 0.25, ay + 0.05, 0.5), eiche)
    kit.box("auslage_truhe_band", (0.72, 0.05, 0.07), (ax - 0.25, ay - 0.16, 0.56), gold)
    kit.box("auslage_stuhl_sitz", (0.4, 0.4, 0.05), (ax - 0.8, ay - 0.05, 0.72), frisch)
    for sx in (-1, 1):
        for sy in (-1, 1):
            kit.box(f"auslage_stuhl_bein{sx}{sy}", (0.05, 0.05, 0.42), (ax - 0.8 + sx * 0.16, ay - 0.05 + sy * 0.16, 0.5), frisch)
    kit.box("auslage_stuhl_lehne", (0.4, 0.05, 0.6), (ax - 0.8, ay + 0.14, 1.03), frisch)
