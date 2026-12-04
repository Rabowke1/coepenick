# Baustelle eines Wohnhauses auf einem Bauplatz der Neuen Gasse: Fundament,
# Gerüst an Vorder- und Seitenwänden, Leiter, Lastgalgen, Bauholz und Ziegel.
# Grundfläche wie ein mittleres Haus (8 x 9,4 m, Vorderseite nach -Y); das
# Spiel streckt es je Bauplatz auf die Maße des künftigen Hauses.
import importlib

import _bau

importlib.reload(_bau)

holz = kit.mat("fachwerk", "#3f2a1c")
frisch = kit.mat("frischholz", "#d9b98a")
stangen = kit.mat("geruest", "#9c7f58")
bohle = kit.mat("bretter", "#7a5c3c")
ziegel = kit.mat("dachziegel", "#a4472f")
seil = kit.mat("seil", "#b8a27a")
stein = kit.mat("feldstein", "#8a8578")

W, D = 8.0, 9.4
hx, hy = W / 2, D / 2
o = 0.9
H = 7.6
levels = [2.0, 4.2, 6.2]

# Fundament aus Feldstein und die ersten Schwellen
kit.box("fundament", (W - 0.6, D - 0.6, 0.5), (0, 0, 0.25), stein)
for s in (-1, 1):
    kit.box(f"schwelle_x{s}", (W - 0.7, 0.24, 0.24), (0, s * (hy - 0.45), 0.62), frisch)
    kit.box(f"schwelle_y{s}", (0.24, D - 0.7, 0.24), (s * (hx - 0.45), 0, 0.62), frisch)

_bau.geruestwand("vorn", (-hx - o, -hy - o), (hx + o, -hy - o), H, levels, stangen, bohle)
_bau.geruestwand("links", (-hx - o, -hy - o), (-hx - o, hy + 0.3), H, levels, stangen, bohle)
_bau.geruestwand("rechts", (hx + o, -hy - o), (hx + o, hy + 0.3), H, levels, stangen, bohle)
_bau.leiter("leiter", hx - 1.2, -hy - o - 0.55, 6.8, stangen)

# Lastgalgen an der linken vorderen Ecke
gx, gy = -hx - o - 0.2, -hy - o - 0.2
_bau.stange("galgen_mast", gx, gy, 0, 9.0, holz, r=0.1)
kit.box("galgen_arm", (0.12, 2.2, 0.14), (gx, gy - 0.9, 8.8), holz)
kit.box("galgen_strebe", (0.08, 1.4, 0.08), (gx, gy - 0.5, 8.2), holz, rot=(-0.7, 0, 0))
kit.box("galgen_seil", (0.03, 0.03, 4.2), (gx, gy - 1.9, 6.7), seil)
kit.box("galgen_last", (0.8, 0.4, 0.3), (gx, gy - 1.9, 4.5), frisch)

# Bauholz und Ziegel neben dem Haus, zur Rückseite hin
_bau.stapel("bauholz", hx + o + 1.4, hy - 1.2, 3.2, 0.9, 2, frisch, holz)
for i in range(3):
    for k in range(3):
        kit.box(f"ziegel_{i}_{k}", (0.16, 1.0, 0.24), (hx + o + 1.0 + k * 0.27, hy + 1.1, 0.15 + i * 0.26), ziegel)
kit.box("moertelkasten", (1.1, 0.7, 0.3), (-hx - o - 1.2, hy - 0.6, 0.15), stein)
