"""Bausteine für Baustellen: Gerüststangen, Laufbohlen, Leitern (Blender-Koordinaten)."""
import bpy
import kit


def stange(name, x, y, z0, z1, material, r=0.06):
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=r, depth=z1 - z0, location=(x, y, (z0 + z1) / 2))
    bpy.context.active_object.name = name
    bpy.context.active_object.data.materials.append(material)


def geruestwand(name, a, b, hoehe, ebenen, stangen, bohle):
    """Gerüst entlang einer Strecke a→b (je (x, y)) mit Stangen, Riegeln und Laufbohlen."""
    import math
    (ax, ay), (bx, by) = a, b
    laenge = math.hypot(bx - ax, by - ay)
    winkel = math.atan2(by - ay, bx - ax)
    n = max(2, round(laenge / 2.4))
    for k in range(n + 1):
        t = k / n
        stange(f"{name}_stange{k}", ax + (bx - ax) * t, ay + (by - ay) * t, 0, hoehe, stangen)
    for i, z in enumerate(ebenen):
        mx, my = (ax + bx) / 2, (ay + by) / 2
        kit.box(f"{name}_riegel{i}", (laenge, 0.08, 0.08), (mx, my, z - 0.1), stangen, rot=(0, 0, winkel))
        kit.box(f"{name}_bohle{i}", (laenge, 0.55, 0.05), (mx, my, z), bohle, rot=(0, 0, winkel))
    # Kreuzstrebe zur Aussteifung
    kit.box(f"{name}_kreuz", (math.hypot(laenge, hoehe * 0.8), 0.05, 0.05),
            ((ax + bx) / 2, (ay + by) / 2, hoehe * 0.45), stangen,
            rot=(0, -math.atan2(hoehe * 0.8, laenge), winkel))


def leiter(name, x, y, hoehe, material, drehung=0.0):
    import math
    neigung = 0.22
    for s in (-0.22, 0.22):
        kit.box(f"{name}_holm{s}", (0.06, 0.06, hoehe), (x + s * math.cos(drehung), y + s * math.sin(drehung), hoehe / 2 - 0.05),
                material, rot=(neigung, 0, drehung))
    for k in range(int(hoehe / 0.35)):
        z = 0.3 + k * 0.35
        off = -math.sin(neigung) * (z - hoehe / 2)
        kit.box(f"{name}_sprosse{k}", (0.44, 0.04, 0.04),
                (x - math.sin(drehung) * off, y + math.cos(drehung) * off, z), material, rot=(0, 0, drehung))


def stapel(name, x, y, laenge, breite, lagen, material, quer):
    """Bauholzstapel: Lagen von Balken mit Querhölzern dazwischen."""
    for i in range(lagen):
        for k in range(int(breite / 0.22)):
            kit.box(f"{name}_{i}_{k}", (laenge, 0.18, 0.16), (x, y - breite / 2 + 0.11 + k * 0.22, 0.12 + i * 0.22), material)
        for dx in (-laenge * 0.35, laenge * 0.35):
            kit.box(f"{name}_quer{i}_{dx}", (0.1, breite + 0.1, 0.05), (x + dx, y, 0.22 + i * 0.22), quer)
