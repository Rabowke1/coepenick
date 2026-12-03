# Stadtbewohnerin, 1,68 m, blickt nach -Y. Materialnamen wie bei mann.py:
# "<Körperteil>__<Farbrolle>". Unter dem langen Rock schwingen nur die Schuhe.
import bpy


def m(teil, rolle, farbe):
    return kit.mat(f"{teil}__{rolle}", farbe)


bpy.ops.mesh.primitive_cone_add(vertices=8, radius1=0.36, radius2=0.2, depth=0.92, location=(0, 0, 0.5))
bpy.context.active_object.data.materials.append(m("rumpf", "kleid", "#3f5d82"))
kit.box("schuerze", (0.26, 0.05, 0.7), (0, -0.25, 0.62), m("rumpf", "leinen", "#e6dcc3"), rot=(0.17, 0, 0))
for seite, x in (("l", 0.09), ("r", -0.09)):
    kit.box(f"schuh_{seite}", (0.13, 0.26, 0.08), (x, -0.12, 0.04), m(f"bein_{seite}", "leder", "#33271c"))
    ax = 0.27 if seite == "l" else -0.27
    kit.box(f"arm_{seite}", (0.1, 0.13, 0.48), (ax, 0, 1.16), m(f"arm_{seite}", "kleid", "#3f5d82"))
    kit.box(f"hand_{seite}", (0.09, 0.11, 0.11), (ax, 0, 0.87), m(f"arm_{seite}", "haut", "#dcae8e"))

kit.box("rumpf", (0.4, 0.24, 0.5), (0, 0, 1.18), m("rumpf", "kleid", "#3f5d82"))
kit.box("hals", (0.12, 0.12, 0.08), (0, 0, 1.45), m("rumpf", "haut", "#dcae8e"))
kit.box("kopf", (0.2, 0.22, 0.23), (0, 0, 1.57), m("rumpf", "haut", "#dcae8e"))
kit.box("haube", (0.24, 0.24, 0.2), (0, 0.03, 1.62), m("rumpf", "leinen", "#e6dcc3"))
kit.box("schleier", (0.24, 0.08, 0.3), (0, 0.13, 1.47), m("rumpf", "leinen", "#e6dcc3"))
