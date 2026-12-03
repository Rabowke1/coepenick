"""Parametrisches Fachwerkhaus – gemeinsame Grundlage der Hausvarianten.

Wird von den Asset-Skripten importiert (Dateien mit führendem Unterstrich
sind selbst keine Assets).
"""

import math
import random

import bpy
import kit
from mathutils import Matrix

FARBEN = {
    "stein": "#8a8578", "putz": "#e9dfc6", "holz": "#3f2a1c", "ziegel": "#a4472f",
    "stroh": "#b39a5c", "tuer": "#6b4a2b", "glas": "#2c3b47", "bretter": "#5a4330",
}


def haus(*, w, d, geschosse, krag=0.25, dach=3.4, sockel=0.5, eingang="giebel",
         felder_x=4, felder_y=5, stroh=False, eg_stein=False, bretter=False,
         schornstein=True, tor=False, seed=1):
    """Baut ein Haus mit Ursprung mittig am Boden, Eingang nach -Y.

    geschosse: Liste der Geschosshöhen. Jedes Obergeschoss kragt um `krag` aus.
    eingang:   "giebel" (Tür unter dem Giebel) oder "traufe" (Tür an der Längsseite,
               First parallel zur Straße).
    eg_stein:  Erdgeschoss gemauert statt Fachwerk.
    bretter:   Wände mit Brettern verschalt (Scheune), keine Fenster.
    tor:       großes Scheunentor statt Tür.
    """
    rng = random.Random(seed)
    stein = kit.mat("feldstein", FARBEN["stein"])
    putz = kit.mat("putz", FARBEN["putz"])
    holz = kit.mat("fachwerk", FARBEN["holz"])
    deckung = kit.mat("stroh", FARBEN["stroh"], 1.0) if stroh else kit.mat("dachziegel", FARBEN["ziegel"])
    tuer = kit.mat("tuerholz", FARBEN["tuer"])
    glas = kit.mat("fenster", FARBEN["glas"], roughness=0.3)
    wand = kit.mat("bretter", FARBEN["bretter"]) if bretter else putz

    kit.box("sockel", (w + 0.2, d + 0.2, sockel), (0, 0, sockel / 2), stein)

    z = sockel
    ebenen = []  # (halbe Breite, halbe Tiefe, Unterkante, Höhe)
    for i, h in enumerate(geschosse):
        hw, hd = w / 2 + krag * i, d / 2 + krag * i
        material = stein if (i == 0 and eg_stein) else wand
        kit.box(f"geschoss{i}", (hw * 2, hd * 2, h), (0, 0, z + h / 2), material)
        ebenen.append((hw, hd, z, h))
        z += h
    hw, hd = ebenen[-1][0], ebenen[-1][1]
    z_dach = z

    kit.extrude_profile("giebel", [(-hw, z_dach), (hw, z_dach), (0, z_dach + dach)], -hd, hd, wand)
    kit.gable_roof("dach", hw * 2, hd * 2, z_dach, dach, deckung,
                   overhang=0.6 if stroh else 0.45, thickness=0.42 if stroh else 0.22)
    if schornstein:
        kit.box("schornstein", (0.7, 0.7, 2.2), (hw * 0.45, hd * 0.35, z_dach + dach * 0.72), stein)

    def waende(e):
        ehw, ehd = e[0], e[1]
        return (("front", -ehd, ehw, felder_x), ("back", ehd, ehw, felder_x),
                ("left", -ehw, ehd, felder_y), ("right", ehw, ehd, felder_y))

    # Fachwerk
    for i, e in enumerate(ebenen):
        if i == 0 and eg_stein:
            continue
        z0, h = e[2], e[3]
        for wall, plane, half, felder in waende(e):
            n = f"g{i}_{wall}"
            kit.beam(f"{n}_schwelle", wall, plane, -half, z0 + 0.1, half, z0 + 0.1, holz, width=0.22)
            kit.beam(f"{n}_raehm", wall, plane, -half, z0 + h - 0.1, half, z0 + h - 0.1, holz, width=0.22)
            step = 2 * half / felder
            for k in range(felder + 1):
                u = max(-half + 0.09, min(half - 0.09, -half + k * step))
                kit.beam(f"{n}_staender{k}", wall, plane, u, z0, u, z0 + h, holz)
            if not bretter:
                kit.beam(f"{n}_strebe_l", wall, plane, -half + 0.1, z0 + 0.2, -half + step - 0.1, z0 + h - 0.2, holz, width=0.14)
                kit.beam(f"{n}_strebe_r", wall, plane, half - 0.1, z0 + 0.2, half - step + 0.1, z0 + h - 0.2, holz, width=0.14)
                if felder >= 5 and h > 2.2:  # Riegel auf halber Höhe in den Mittelfeldern
                    kit.beam(f"{n}_riegel", wall, plane, -half + step, z0 + h * 0.36, half - step, z0 + h * 0.36, holz, width=0.12)
    for wall, plane in (("front", -hd), ("back", hd)):
        kit.beam(f"giebel_{wall}_stiel", wall, plane, 0, z_dach, 0, z_dach + dach - 0.3, holz)
        kit.beam(f"giebel_{wall}_kehl", wall, plane, -hw / 2, z_dach + dach / 2, hw / 2, z_dach + dach / 2, holz)
        for s in (-1, 1):
            kit.beam(f"giebel_{wall}_sparren{s}", wall, plane, s * (hw - 0.1), z_dach + 0.1, s * 0.1,
                     z_dach + dach - 0.25, holz, width=0.2)

    # Öffnungen
    def oeffnung(name, wall, plane, u, zc, breite, hoehe, material, rahmen=True):
        aussen = -1 if wall in ("front", "left") else 1
        if wall in ("front", "back"):
            if rahmen:
                kit.box(f"{name}_rahmen", (breite + 0.2, 0.1, hoehe + 0.2), (u, plane + aussen * 0.04, zc), holz)
            kit.box(name, (breite, 0.1, hoehe), (u, plane + aussen * 0.07, zc), material)
        else:
            if rahmen:
                kit.box(f"{name}_rahmen", (0.1, breite + 0.2, hoehe + 0.2), (plane + aussen * 0.04, u, zc), holz)
            kit.box(name, (0.1, breite, hoehe), (plane + aussen * 0.07, u, zc), material)

    tuerwand = "front" if eingang == "giebel" else "right"
    for i, e in enumerate(ebenen):
        z0, h = e[2], e[3]
        for wall, plane, half, felder in waende(e):
            step = 2 * half / felder
            mitten = [-half + (k + 0.5) * step for k in range(1, felder - 1)]
            tuerfeld = None
            if i == 0 and wall == tuerwand:
                tuerfeld = 0 if len(mitten) < 3 else rng.randrange(len(mitten))
                u = mitten[tuerfeld]
                if tor:
                    u = 0.0
                    oeffnung("tor", wall, plane, u, z0 + 1.5, 2.6, 3.0, tuer)
                else:
                    oeffnung("tuer", wall, plane, u, z0 + 1.0, min(1.1, step * 0.75), 2.0, tuer)
                    aussen = -1 if wall == "front" else 1
                    stufe = (1.5, 0.6, 0.25) if wall == "front" else (0.6, 1.5, 0.25)
                    ort = (u, plane + aussen * 0.4, 0.125) if wall == "front" else (plane + aussen * 0.4, u, 0.125)
                    kit.box("stufe", stufe, ort, stein)
            if bretter:
                continue
            chance = 0.55 if wall == "back" else 0.85
            for k, u in enumerate(mitten):
                if k == tuerfeld or (tor and i == 0 and wall == tuerwand) or rng.random() > chance:
                    continue
                oeffnung(f"fenster_{i}_{wall}_{k}", wall, plane, u, z0 + h * 0.55, min(0.9, step * 0.6), min(1.0, h * 0.42), glas)
    if not bretter and dach > 2.6:
        for wall, plane in (("front", -hd), ("back", hd)):
            for u in (-hw / 4, hw / 4):
                oeffnung(f"fenster_giebel_{wall}_{u}", wall, plane, u, z_dach + dach * 0.28, 0.6, 0.7, glas)

    if eingang == "traufe":  # so drehen, dass die Türwand (+X) nach -Y zeigt
        bpy.context.view_layer.update()  # sonst sind die Matrizen der zuletzt erzeugten Objekte veraltet
        drehung = Matrix.Rotation(-math.pi / 2, 4, "Z")
        for obj in kit.meshes():
            obj.matrix_world = drehung @ obj.matrix_world
        bpy.context.view_layer.update()
