# Stadtbewohner (Mann), 1,75 m, blickt nach -Y. Für die Laufanimation im Spiel
# heißen die Materialien "<Körperteil>__<Farbrolle>":
#   Körperteile: rumpf, bein_l, bein_r, arm_l, arm_r  (Beine drehen um die Hüfte
#                bei z = 0.90, Arme um die Schulter bei z = 1.42)
#   Farbrollen:  haut, kleid, hose, haar, hut, leder, leinen – im Spiel je Figur gefärbt
def m(teil, rolle, farbe):
    return kit.mat(f"{teil}__{rolle}", farbe)


for seite, x in (("l", 0.105), ("r", -0.105)):  # links = +X, weil die Figur nach -Y blickt
    kit.box(f"bein_{seite}", (0.16, 0.18, 0.84), (x, 0, 0.5), m(f"bein_{seite}", "hose", "#5a4a3a"))
    kit.box(f"schuh_{seite}", (0.17, 0.3, 0.1), (x, -0.05, 0.05), m(f"bein_{seite}", "leder", "#33271c"))
    ax = 0.3 if seite == "l" else -0.3
    kit.box(f"arm_{seite}", (0.12, 0.15, 0.5), (ax, 0, 1.19), m(f"arm_{seite}", "kleid", "#8a3b2a"))
    kit.box(f"hand_{seite}", (0.1, 0.12, 0.12), (ax, 0, 0.88), m(f"arm_{seite}", "haut", "#d9a886"))

kit.box("rumpf", (0.46, 0.26, 0.6), (0, 0, 1.17), m("rumpf", "kleid", "#8a3b2a"))
kit.box("schoss", (0.5, 0.29, 0.26), (0, 0, 0.86), m("rumpf", "kleid", "#8a3b2a"))
kit.box("guertel", (0.5, 0.3, 0.07), (0, 0, 0.98), m("rumpf", "leder", "#33271c"))
kit.box("hals", (0.14, 0.14, 0.08), (0, 0, 1.5), m("rumpf", "haut", "#d9a886"))
kit.box("kopf", (0.22, 0.24, 0.25), (0, 0, 1.63), m("rumpf", "haut", "#d9a886"))
kit.box("haar", (0.24, 0.2, 0.2), (0, 0.05, 1.68), m("rumpf", "haar", "#5b3d24"))
kit.box("kappe", (0.27, 0.29, 0.08), (0, 0, 1.78), m("rumpf", "hut", "#6b5a3a"))
