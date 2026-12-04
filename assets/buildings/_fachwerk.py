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
         schornstein=True, tor=False, walm=0.0, zier=False, laeden=False,
         vordach=False, seed=1):
    """Baut ein Haus mit Ursprung mittig am Boden, Eingang nach -Y.

    geschosse: Liste der Geschosshöhen. Jedes Obergeschoss kragt um `krag` aus.
    eingang:   "giebel" (Tür unter dem Giebel) oder "traufe" (Tür an der Längsseite,
               First parallel zur Straße).
    eg_stein:  Erdgeschoss gemauert statt Fachwerk.
    bretter:   Wände mit Brettern verschalt (Scheune), keine Fenster.
    tor:       großes Scheunentor statt Tür.
    walm:      Krüppelwalm – Anteil der Dachhöhe, den oben ein Walm statt des
               Giebels deckt (0 = reines Satteldach, typisch 0.25–0.4).
    zier:      Andreaskreuze in den Brüstungen der Obergeschosse an der Straßenseite.
    laeden:    Fensterläden an der Straßenseite (Material „laden“, je Haus gefärbt).
    vordach:   kleines Ziegeldach über der Haustür.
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

    ueberstand = 0.6 if stroh else 0.45
    dicke = 0.42 if stroh else 0.22
    if walm > 0:
        # Höhe, bis zu der die Giebelwand unter den Walm reicht, und ihre halbe Breite dort
        z_giebel, x_giebel = krueppelwalm("dach", hw, hd, z_dach, dach, walm, ueberstand, dicke, deckung)
        kit.extrude_profile("giebel", [(-hw, z_dach), (hw, z_dach), (x_giebel, z_giebel), (-x_giebel, z_giebel)],
                            -hd, hd, wand)
    else:
        z_giebel, x_giebel = z_dach + dach, 0.0
        kit.extrude_profile("giebel", [(-hw, z_dach), (hw, z_dach), (0, z_dach + dach)], -hd, hd, wand)
        kit.gable_roof("dach", hw * 2, hd * 2, z_dach, dach, deckung, overhang=ueberstand, thickness=dicke)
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
        kit.beam(f"giebel_{wall}_stiel", wall, plane, 0, z_dach, 0, z_giebel - 0.3, holz)
        kit.beam(f"giebel_{wall}_kehl", wall, plane, -hw / 2, z_dach + dach / 2, hw / 2, z_dach + dach / 2, holz)
        for s in (-1, 1):
            kit.beam(f"giebel_{wall}_sparren{s}", wall, plane, s * (hw - 0.1), z_dach + 0.1, s * (x_giebel + 0.1),
                     z_giebel - 0.25, holz, width=0.2)
        if walm > 0:
            kit.beam(f"giebel_{wall}_walmbalken", wall, plane, -x_giebel, z_giebel - 0.12, x_giebel, z_giebel - 0.12,
                     holz, width=0.2)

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
                    if vordach:
                        ziegel = kit.mat("dachziegel", FARBEN["ziegel"])
                        neigung = 0.42
                        if wall == "front":
                            kit.box("vordach", (1.7, 1.0, 0.09), (u, plane - 0.45, z0 + 2.45), ziegel, rot=(neigung, 0, 0))
                        else:
                            kit.box("vordach", (1.0, 1.7, 0.09), (plane + 0.45, u, z0 + 2.45), ziegel, rot=(0, neigung, 0))
                        for k, seite in enumerate((-0.7, 0.7)):
                            ort = (u + seite, plane - 0.4, z0 + 2.1) if wall == "front" else (plane + 0.4, u + seite, z0 + 2.1)
                            groesse = (0.1, 0.8, 0.1) if wall == "front" else (0.8, 0.1, 0.1)
                            kit.box(f"vordach_knagge{k}", groesse, ort, holz)
            if bretter:
                continue
            chance = 0.55 if wall == "back" else 0.85
            for k, u in enumerate(mitten):
                if k == tuerfeld or (tor and i == 0 and wall == tuerwand) or rng.random() > chance:
                    continue
                breite, hoehe = min(0.9, step * 0.6), min(1.0, h * 0.42)
                zc = z0 + h * 0.55
                oeffnung(f"fenster_{i}_{wall}_{k}", wall, plane, u, zc, breite, hoehe, glas)
                if wall != tuerwand:
                    continue
                aussen = -1 if wall in ("front", "left") else 1
                if laeden:
                    laden = kit.mat("laden", "#ffffff", 0.8)
                    for seite in (-1, 1):
                        lu = u + seite * (breite / 2 + 0.12 + breite * 0.25)
                        if wall in ("front", "back"):
                            kit.box(f"laden_{i}_{k}_{seite}", (breite * 0.5, 0.06, hoehe + 0.1), (lu, plane + aussen * 0.1, zc), laden)
                        else:
                            kit.box(f"laden_{i}_{k}_{seite}", (0.06, breite * 0.5, hoehe + 0.1), (plane + aussen * 0.1, lu, zc), laden)
                if zier and i > 0 and not (i == 0 and eg_stein):
                    oben = zc - hoehe / 2 - 0.14
                    unten = z0 + 0.22
                    halb = step / 2 - 0.12
                    if oben - unten > 0.35:
                        kit.beam(f"zier_{i}_{k}_riegel", wall, plane, u - halb, oben, u + halb, oben, holz, width=0.12)
                        kit.beam(f"zier_{i}_{k}_a", wall, plane, u - halb, unten, u + halb, oben - 0.04, holz, width=0.11)
                        kit.beam(f"zier_{i}_{k}_b", wall, plane, u + halb, unten, u - halb, oben - 0.04, holz, width=0.11)
    if not bretter and dach > 2.6:
        for wall, plane in (("front", -hd), ("back", hd)):
            for u in (-hw / 4, hw / 4):
                oeffnung(f"fenster_giebel_{wall}_{u}", wall, plane, u, z_dach + dach * 0.28, 0.6, 0.7, glas)

    kit_bericht = {"schornstein_oben": z_dach + dach * 0.72 + 1.1 if schornstein else None}
    print("haus", kit_bericht)

    if eingang == "traufe":  # so drehen, dass die Türwand (+X) nach -Y zeigt
        bpy.context.view_layer.update()  # sonst sind die Matrizen der zuletzt erzeugten Objekte veraltet
        drehung = Matrix.Rotation(-math.pi / 2, 4, "Z")
        for obj in kit.meshes():
            obj.matrix_world = drehung @ obj.matrix_world
        bpy.context.view_layer.update()


def krueppelwalm(name, hw, hd, z, dach, walm, ueberstand, dicke, material):
    """Satteldach mit Krüppelwalm, First entlang Y. Liefert (Höhe, halbe Breite)
    der Oberkante der Giebelwand, die genau unter die Walmfläche reicht."""
    import bmesh

    steigung = dach / hw
    traufe_x = hw + ueberstand
    traufe_z = z - steigung * ueberstand
    first = z + dach
    z_walm = z + dach * (1 - walm)       # Fuß des Walms
    x_walm = hw * walm                    # halbe Breite der Dachfläche dort
    y0 = hd + ueberstand                  # Ortgang
    yr = y0 - x_walm * 0.95               # Firstende, um den Walm eingerückt

    bm = bmesh.new()
    v = bm.verts.new
    for seite in (-1, 1):
        a = v((seite * traufe_x, -y0, traufe_z))
        b = v((seite * traufe_x, y0, traufe_z))
        c = v((seite * x_walm, y0, z_walm))
        d = v((0, yr, first))
        e = v((0, -yr, first))
        f = v((seite * x_walm, -y0, z_walm))
        bm.faces.new((a, b, c, d, e, f) if seite > 0 else (f, e, d, c, b, a))
    for ende in (-1, 1):
        l = v((-x_walm, ende * y0, z_walm))
        r = v((x_walm, ende * y0, z_walm))
        t = v((0, ende * yr, first))
        bm.faces.new((l, r, t) if ende < 0 else (r, l, t))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.data.materials.append(material)
    # Normalen nach oben, dann nach außen aufdicken: Die Unterseite liegt auf den Giebelwänden
    if sum(p.normal.z for p in mesh.polygons) < 0:
        mesh.flip_normals()
    mod = obj.modifiers.new("dicke", "SOLIDIFY")
    mod.thickness = dicke
    mod.offset = 1
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.ops.object.modifier_apply(modifier=mod.name)

    # Giebelwand bis unter die Walmfläche: dort, wo der Walm über der Wand (y = hd) liegt
    z_wand = z_walm + (first - z_walm) * (ueberstand / (y0 - yr)) - 0.02
    x_wand = hw * (1 - (z_wand - z) / dach)
    return z_wand, x_wand
