"""Texturensätze für Coepenick aus ComfyUI (docs/GRAFIKPLAN.md, Phase B).

  uv run --project tools python tools/texturen.py erzeugen <satz> [--seeds 1 2 3 4]
  uv run --project tools python tools/texturen.py karten <satz> <seed>
  uv run --project tools python tools/texturen.py packen [<satz> …]
  uv run --project tools python tools/texturen.py bogen <satz>

erzeugen: Kandidaten mit Z-Image Turbo in 1024², danach in 2048² überarbeitet.
          Nahtlos werden sie durch den Knoten CoepenickNahtlos
          (tools/comfy_nodes/coepenick_kachel.py, einmal nach
          ComfyUI/custom_nodes/ kopieren) und einen VAE mit zirkulärem
          Auffüllen. Regelmäßige Muster (Ziegel, Bretter) gehen von einer
          gerechneten Vorlage aus. Ergebnis und Nahtprüfung landen in
          assets/texturen/roh/<satz>/.
karten:   zerlegt den gewählten Kandidaten mit CHORD in Grundfarbe, Normalen,
          Rauheit und Höhe.
packen:   rechnet die Karten fürs Spiel um (Grundfarbe neutral und hell, damit
          Material- und Hausfarbe tönen) nach public/textures/ in 2048, 1024, 512.
bogen:    Übersichtsbild aller Kandidaten eines Satzes, je 2×2 gekachelt.

ComfyUI muss laufen (COMFYUI_URL, sonst http://127.0.0.1:8188).
"""

from __future__ import annotations

import argparse
import io
import json
import os
import sys
import time
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
ROH = ROOT / "assets" / "texturen" / "roh"
ZIEL = ROOT / "public" / "textures"
BASE = os.environ.get("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")
GROESSEN = (2048, 1024, 512)

GEMEINSAM = (
    " Photographed straight on, perfectly flat frontal orthographic view, no perspective, no depth."
    " Soft even overcast light, no cast shadows, no highlights. The surface fills the entire frame edge to edge"
    " with uniform scale and uniform density, no border, no frame, no objects, no text."
    " Slightly soft, painterly, muted natural colours."
)

# rau: mittlere Rauheit im Spiel (CHORD schätzt die Zeichnung gut, den Pegel oft zu glatt);
# kontrast: Anteil der Zeichnung in der Grundfarbe, der bleibt; saettigung: Anteil des Farbspiels
MITTEL = 0.5  # linearer Mittelwert jeder gepackten Grundfarbe; src/world/materials.js gleicht ihn aus
SAETZE = {
    "putz": {  # ruhige Fläche: das Bildmodell liefert hier nur Leere mit Rändern, deshalb gerechnet
        "prompt": "(gerechnet, siehe vorlage_putz)",
        "rau": 0.9, "kontrast": 1.0, "gerechnet": True,
    },
    "holz": {
        "prompt": "Seamless texture, extreme close-up of the face of one single massive hand-hewn oak beam that fills"
                  " the whole image. Continuous straight wood grain running horizontally from the left edge to the"
                  " right edge, fine long weathering cracks along the grain, a few small knots, shallow adze marks,"
                  " warm grey-brown aged oak. One solid piece of wood, no gaps, no seams between boards.",
        "rau": 0.82, "kontrast": 1.0,
    },
    "ziegel": {
        "prompt": "Seamless texture of a roof covered with old handmade beaver tail clay roof tiles (Biberschwanz):"
                  " flat tiles with rounded lower ends, laid in neat straight horizontal overlapping rows,"
                  " weathered red-orange clay with subtle colour variation"
                  " from tile to tile, a little lichen and dust.",
        "rau": 0.78, "kontrast": 1.0,
    },
    "stroh": {
        "prompt": "Seamless texture of the surface of an old thatched roof, reed and straw thatch, thin stalks running"
                  " vertically from top to bottom, very dense, weathered grey-golden, with a few faint horizontal"
                  " steps where the layers overlap.",
        "rau": 0.95, "kontrast": 1.0,
    },
    "feldstein": {
        "prompt": "Seamless texture of a medieval fieldstone wall: rounded glacial granite boulders of different sizes,"
                  " closely packed, set in pale lime mortar, grey, bluish and reddish stones, about eight stones"
                  " across. Flat wall face.",
        "rau": 0.85, "kontrast": 0.75, "saettigung": 0.45,
    },
    "bretter": {
        "prompt": "Seamless texture of a wall of old weathered vertical wooden boards, rough sawn pine planks standing"
                  " upright side by side, about eight boards across, narrow dark gaps between the boards, grain"
                  " running vertically, silver-grey and brown, a few knots and nail heads.",
        "rau": 0.85, "kontrast": 1.0,
    },
    "backstein": {
        "prompt": "Seamless texture of a medieval brick wall, large handmade red clay bricks (monastery format) in"
                  " neat horizontal courses, running bond, pale lime mortar joints, weathered brick faces with subtle"
                  " colour variation from brick to brick, north German brick gothic.",
        "rau": 0.85, "kontrast": 0.7,
    },
    "pflaster": {
        "prompt": "Seamless texture of an old cobblestone pavement seen from directly above: rounded grey granite"
                  " cobbles of similar size, closely packed in an irregular pattern, sandy joints, worn smooth, about"
                  " fourteen stones across.",
        "rau": 0.8, "kontrast": 0.9, "saettigung": 0.6,
    },
    "lehm": {
        "prompt": "Seamless texture of an old unpaved village road seen from directly above: light ochre sandy clay,"
                  " hard trodden, with many scattered small pebbles and bits of gravel, fine dried mud cracks, a few"
                  " straws, and two shallow cart wheel ruts with hoof prints running vertically from top to bottom."
                  " Crisp fine detail, dry and matte.",
        "rau": 0.95, "kontrast": 1.0, "staerke": 0.5,
    },
}


# ------------------------------------------------------------ Vorlagen
# Regelmäßige Muster (Ziegelreihen, Bretter) bekommt das Bildmodell weder in der richtigen Form noch nahtlos
# hin. Für sie entsteht die Aufteilung hier rechnerisch und exakt kachelbar; das Modell malt nur die Oberfläche.

def _rauschen(groesse: int, sx: float, sy: float, rng) -> np.ndarray:
    """Periodisches Rauschen in -1..1, geglättet mit sx/sy Pixeln (über die Fourier-Ebene, daher nahtlos)."""
    f = np.fft.fftfreq(groesse)
    filt = np.exp(-2 * (np.pi ** 2) * ((f[None, :] * sx) ** 2 + (f[:, None] * sy) ** 2))
    bild = np.fft.ifft2(np.fft.fft2(rng.standard_normal((groesse, groesse))) * filt).real
    return bild / np.abs(bild).max()


def vorlage_ziegel(groesse: int = 1024, spalten: int = 12, reihen: int = 14) -> Image.Image:
    """Biberschwanzdeckung: Reihen im halben Versatz, unten gerundet, jede Reihe liegt auf der nächsten."""
    rng = np.random.default_rng(7)
    n = groesse * 2  # doppelt gerechnet und verkleinert glättet die Kanten
    y, x = np.mgrid[0:n, 0:n] / n
    reihe = np.floor(y * reihen).astype(int)
    v = y * reihen - reihe  # 0 oben, 1 unten in der sichtbaren Reihe

    def platte(r):
        uu = x * spalten + 0.5 * (r % 2)
        return np.floor(uu).astype(int) % spalten, uu - np.floor(uu) - 0.5

    spalte, u = platte(reihe)
    unterkante = 1 - 0.3 * (1 - np.sqrt(np.clip(1 - (1.9 * u) ** 2, 0, 1)))
    darunter = v > unterkante  # zwischen den Rundungen schaut die nächste Reihe hervor
    spalte2, u2 = platte(reihe + 1)
    r = np.where(darunter, (reihe + 1) % reihen, reihe % reihen)
    c = np.where(darunter, spalte2, spalte)
    uk = np.where(darunter, u2, u)

    ton = rng.uniform(0.72, 1.12, (reihen, spalten))[r, c]
    rot = rng.uniform(-0.05, 0.05, (reihen, spalten))[r, c]
    licht = np.where(darunter, 0.5, 0.82 + 0.18 * v)
    licht *= np.where(~darunter & (v < 0.1), 0.6 + 4 * v, 1.0)          # Schatten unter der Kante der oberen Reihe
    licht *= np.clip((unterkante - v) * 14, 0.45, 1) ** np.where(darunter, 0, 1)  # dunkle Unterkante
    licht *= np.where(np.abs(uk) > 0.47, 0.55, 1.0)                     # Stoßfuge
    licht *= 1 + 0.10 * _rauschen(n, 3, 3, rng) + 0.08 * _rauschen(n, 40, 40, rng)
    farbe = np.stack([0.66 + rot, 0.33 - rot * 0.4, 0.22 - rot * 0.5], axis=-1) * (ton * licht)[..., None]
    bild = Image.fromarray((np.clip(farbe, 0, 1) * 255).astype(np.uint8))
    return bild.resize((groesse, groesse), Image.LANCZOS)


def vorlage_bretter(groesse: int = 1024, anzahl: int = 8) -> Image.Image:
    """Senkrechte Bretter verschiedener Breite mit dunklen Fugen und Maserung von oben nach unten."""
    rng = np.random.default_rng(11)
    breiten = rng.uniform(0.8, 1.25, anzahl)
    kanten = np.concatenate([[0], np.cumsum(breiten / breiten.sum())])
    x = (np.arange(groesse) + 0.5) / groesse
    brett = np.clip(np.searchsorted(kanten, x) - 1, 0, anzahl - 1)
    abstand = np.minimum(x - kanten[brett], kanten[brett + 1] - x) * groesse  # Pixel bis zur Fuge
    fuge = np.clip(abstand / 4, 0.25, 1)
    ton = rng.uniform(0.75, 1.1, anzahl)[brett]
    faser = 1 + 0.16 * _rauschen(groesse, 1.2, 90, rng) + 0.07 * _rauschen(groesse, 5, 300, rng)
    hell = (ton * fuge)[None, :] * faser
    farbe = np.stack([0.50 * hell, 0.43 * hell, 0.36 * hell], axis=-1)
    return Image.fromarray((np.clip(farbe, 0, 1) * 255).astype(np.uint8))


def vorlage_putz(groesse: int = 2048, seed: int = 1) -> Image.Image:
    """Kalkputz: wolkige Tönung, breite Kellenzüge in wechselnder Richtung, feine Körnung, einzelne Poren."""
    rng = np.random.default_rng(100 + seed)
    k = groesse / 1024
    wolken = 0.03 * _rauschen(groesse, 150 * k, 150 * k, rng) + 0.022 * _rauschen(groesse, 45 * k, 45 * k, rng)
    kelle = 0.022 * _rauschen(groesse, 70 * k, 7 * k, rng) + 0.01 * _rauschen(groesse, 9 * k, 55 * k, rng)
    korn = 0.035 * _rauschen(groesse, 1.6 * k, 1.6 * k, rng) + 0.02 * _rauschen(groesse, 4 * k, 4 * k, rng)
    poren = np.clip(_rauschen(groesse, 1.3 * k, 1.3 * k, rng) - 0.6, 0, 1) * -0.5
    hell = 0.80 + wolken + kelle + korn + poren
    farbe = hell[..., None] * np.array([1.0, 0.975, 0.93]) + (wolken * 0.3)[..., None] * np.array([0.5, 0.2, -0.6])
    return Image.fromarray((np.clip(farbe, 0, 1) * 255).astype(np.uint8))


def vorlage_backstein(groesse: int = 1024, spalten: int = 7, reihen: int = 22) -> Image.Image:
    """Backstein im Klosterformat (etwa 28 × 9 cm) im Läuferverband mit hellen Kalkfugen."""
    rng = np.random.default_rng(23)
    n = groesse * 2
    y, x = np.mgrid[0:n, 0:n] / n
    reihe = np.floor(y * reihen).astype(int)
    v = y * reihen - reihe
    uu = x * spalten + 0.5 * (reihe % 2)
    spalte = np.floor(uu).astype(int) % spalten
    u = uu - np.floor(uu)
    # Abstand zur Steinkante in Metern (Kachel = 2 m); Fuge 12 mm
    rand = np.minimum(np.minimum(u, 1 - u) * 2 / spalten, np.minimum(v, 1 - v) * 2 / reihen)
    stein = np.clip((rand - 0.006) / 0.004, 0, 1)
    ton = rng.uniform(0.7, 1.12, (reihen, spalten))[reihe % reihen, spalte]
    rot = rng.uniform(-0.06, 0.06, (reihen, spalten))[reihe % reihen, spalte]
    korn = 1 + 0.10 * _rauschen(n, 3, 3, rng) + 0.07 * _rauschen(n, 30, 30, rng)
    ziegel = np.stack([0.60 + rot, 0.29 - rot * 0.3, 0.20 - rot * 0.4], axis=-1) * (ton * korn * (0.8 + 0.2 * stein))[..., None]
    fuge = np.array([0.72, 0.68, 0.60]) * (1 + 0.08 * _rauschen(n, 4, 4, rng))[..., None]
    farbe = fuge * (1 - stein[..., None]) + ziegel * stein[..., None]
    bild = Image.fromarray((np.clip(farbe, 0, 1) * 255).astype(np.uint8))
    return bild.resize((groesse, groesse), Image.LANCZOS)


def vorlage_lehm(groesse: int = 1024) -> Image.Image:
    """Lehmweg von oben: fleckiger, festgetretener Lehm, zwei Fahrspuren entlang der Bildhöhe, eingetretene Kiesel."""
    rng = np.random.default_rng(31)
    n = groesse
    y, x = np.mgrid[0:n, 0:n] / n
    flecken = 0.10 * _rauschen(n, 90, 90, rng) + 0.07 * _rauschen(n, 25, 25, rng) + 0.05 * _rauschen(n, 6, 6, rng)
    korn = 0.05 * _rauschen(n, 1.2, 1.2, rng)
    hell = 0.56 + flecken + korn
    # Fahrspuren: dunkler, leicht pendelnd, mit aufgeworfenem hellem Rand
    pendel = 0.02 * np.sin(2 * np.pi * y) + 0.012 * np.sin(4 * np.pi * y + 1.3)
    for mitte in (0.27, 0.73):
        d = np.abs(x - mitte - pendel)
        hell -= 0.13 * np.exp(-(d / 0.035) ** 2) * (0.75 + 0.5 * _rauschen(n, 4, 40, rng))
        hell += 0.05 * np.exp(-((d - 0.07) / 0.02) ** 2)
    farbe = hell[..., None] * np.array([1.0, 0.86, 0.66]) + (flecken * 0.35)[..., None] * np.array([0.2, 0.0, -0.35])
    # Kiesel: kleine helle, graue Scheiben mit dunklem Rand, über den Bildrand hinweg fortgesetzt
    for _ in range(900):
        cx, cy, r = rng.uniform(0, n), rng.uniform(0, n), rng.uniform(1.5, 6.5) * n / 1024
        ton = rng.uniform(0.5, 0.85) * np.array([1.0, 0.97, 0.92])
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                px, py = cx + ox, cy + oy
                x0, x1, y0, y1 = int(px - r - 2), int(px + r + 3), int(py - r - 2), int(py + r + 3)
                if x1 <= 0 or y1 <= 0 or x0 >= n or y0 >= n:
                    continue
                x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, n), min(y1, n)
                yy, xx = np.mgrid[y0:y1, x0:x1]
                d = np.hypot(xx - px, (yy - py) * rng.uniform(0.8, 1.25)) / r
                deckung = np.clip((1.0 - d) * 3, 0, 1)[..., None]
                rand = np.clip(1 - np.abs(d - 1.05) * 4, 0, 1)[..., None] * 0.35
                farbe[y0:y1, x0:x1] = farbe[y0:y1, x0:x1] * (1 - rand) * (1 - deckung) + ton * deckung
    return Image.fromarray((np.clip(farbe, 0, 1) * 255).astype(np.uint8))


VORLAGEN = {"ziegel": vorlage_ziegel, "bretter": vorlage_bretter, "putz": vorlage_putz, "backstein": vorlage_backstein,
            "lehm": vorlage_lehm}

# ------------------------------------------------------------- ComfyUI

def _anfrage(pfad: str, daten: bytes | None = None, kopf: dict | None = None, timeout: float = 60) -> bytes:
    req = urllib.request.Request(BASE + pfad, data=daten, headers=kopf or {})
    with urllib.request.urlopen(req, timeout=timeout) as antwort:
        return antwort.read()


def hochladen(name: str, bild: Image.Image) -> str:
    """Legt ein Bild in den Eingangsordner von ComfyUI (überschreibt gleichnamige)."""
    puffer = io.BytesIO()
    bild.save(puffer, "PNG")
    grenze = uuid.uuid4().hex
    teile = [
        f'--{grenze}\r\nContent-Disposition: form-data; name="image"; filename="{name}"\r\n'
        f"Content-Type: image/png\r\n\r\n".encode() + puffer.getvalue() + b"\r\n",
        f'--{grenze}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n'.encode(),
        f"--{grenze}--\r\n".encode(),
    ]
    antwort = _anfrage("/upload/image", b"".join(teile), {"Content-Type": f"multipart/form-data; boundary={grenze}"})
    return json.loads(antwort)["name"]


def ausfuehren(workflow: dict, timeout: float = 1200) -> dict[str, Image.Image]:
    """Schickt einen Workflow ab und liefert die Bilder der SaveImage-Knoten nach Dateivorsatz."""
    antwort = json.loads(_anfrage("/prompt", json.dumps({"prompt": workflow}).encode(),
                                  {"Content-Type": "application/json"}))
    if antwort.get("node_errors"):
        raise RuntimeError(json.dumps(antwort["node_errors"])[:2000])
    kennung = antwort["prompt_id"]
    ende = time.time() + timeout
    while time.time() < ende:
        verlauf = json.loads(_anfrage(f"/history/{kennung}"))
        if kennung in verlauf:
            eintrag = verlauf[kennung]
            if eintrag["status"].get("status_str") == "error":
                raise RuntimeError(json.dumps(eintrag["status"])[:2000])
            bilder = {}
            for knoten, ausgabe in eintrag["outputs"].items():
                for datei in ausgabe.get("images", []):
                    daten = _anfrage("/view?" + urllib.parse.urlencode(
                        {k: datei[k] for k in ("filename", "subfolder", "type")}))
                    bilder[workflow[knoten]["inputs"]["filename_prefix"]] = Image.open(io.BytesIO(daten)).convert("RGB")
            return bilder
        time.sleep(1)
    raise TimeoutError(kennung)


def workflow_erzeugen(prompt: str, seed: int, vorlage: str | None = None, staerke: float = 0.55,
                      gross: int = 2048, nachschaerfen: float = 0.3) -> dict:
    """Erstes Bild in 1024² (aus Rauschen oder aus einer Vorlage), dann vergrößert und leicht überarbeitet."""
    maler = {"model": ["nahtlos", 0], "positive": ["5", 0], "negative": ["6", 0], "cfg": 1.0,
             "sampler_name": "res_multistep", "scheduler": "simple"}
    wf = {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": "z_image_turbo_bf16.safetensors", "weight_dtype": "default"}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen_3_4b.safetensors", "type": "lumina2"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": "ae.safetensors"}},
        "4": {"class_type": "ModelSamplingAuraFlow", "inputs": {"model": ["1", 0], "shift": 3.0}},
        "nahtlos": {"class_type": "CoepenickNahtlos", "inputs": {"model": ["4", 0], "seed": seed}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["2", 0], "text": prompt + GEMEINSAM}},
        "6": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["5", 0]}},
        "7": {"class_type": "EmptySD3LatentImage", "inputs": {"width": 1024, "height": 1024, "batch_size": 1}},
        "8": {"class_type": "KSampler", "inputs": {**maler, "latent_image": ["7", 0], "seed": seed, "steps": 9, "denoise": 1.0}},
        "9": {"class_type": "MakeCircularVAE", "inputs": {"vae": ["3", 0], "tiling": "enable", "copy_vae": "Make a copy"}},
        "10": {"class_type": "VAEDecode", "inputs": {"samples": ["8", 0], "vae": ["9", 0]}},
        "11": {"class_type": "ImageScale", "inputs": {
            "image": ["10", 0], "upscale_method": "lanczos", "width": gross, "height": gross, "crop": "disabled"}},
        "12": {"class_type": "VAEEncode", "inputs": {"pixels": ["11", 0], "vae": ["9", 0]}},
        "13": {"class_type": "KSampler", "inputs": {
            **maler, "latent_image": ["12", 0], "seed": seed + 1000, "steps": 10, "denoise": nachschaerfen}},
        "14": {"class_type": "VAEDecode", "inputs": {"samples": ["13", 0], "vae": ["9", 0]}},
        "90": {"class_type": "SaveImage", "inputs": {"images": ["14", 0], "filename_prefix": "coepenick_tex_farbe"}},
    }
    if vorlage:  # statt aus Rauschen von der gerechneten Vorlage ausgehen
        wf["v_bild"] = {"class_type": "LoadImage", "inputs": {"image": vorlage}}
        wf["7"] = {"class_type": "VAEEncode", "inputs": {"pixels": ["v_bild", 0], "vae": ["9", 0]}}
        wf["8"]["inputs"]["denoise"] = staerke
    return wf


def workflow_karten(bild: str) -> dict:
    wf = {
        "1": {"class_type": "LoadImage", "inputs": {"image": bild}},
        "2": {"class_type": "ChordLoadModel", "inputs": {"ckpt_name": "chord_v1.safetensors"}},
        "3": {"class_type": "ChordMaterialEstimation", "inputs": {"chord_model": ["2", 0], "image": ["1", 0]}},
        "4": {"class_type": "ChordNormalToHeight", "inputs": {"normal": ["3", 1]}},
    }
    for i, (name, quelle) in enumerate([("grundfarbe", ["3", 0]), ("normalen", ["3", 1]), ("rauheit", ["3", 2]), ("hoehe", ["4", 0])]):
        wf[str(10 + i)] = {"class_type": "SaveImage", "inputs": {"images": quelle, "filename_prefix": f"coepenick_tex_{name}"}}
    return wf


# ------------------------------------------------------------- Prüfen

def naht(bild: Image.Image) -> tuple[float, float]:
    """Kantensprung am Bildrand (links↔rechts, oben↔unten) im Verhältnis zum mittleren Sprung im Bild.
    Um 1: nahtlos; deutlich über 2: sichtbare Naht."""
    a = np.asarray(bild).astype(float)
    dx = np.abs(np.diff(a, axis=1)).mean()
    dy = np.abs(np.diff(a, axis=0)).mean()
    return (float(np.abs(a[:, 0] - a[:, -1]).mean() / dx), float(np.abs(a[0] - a[-1]).mean() / dy))


def gleichmass(bild: Image.Image) -> float:
    """Wie stark die Helligkeit im Großen schwankt (Flecken, Verläufe) – kleiner kachelt unauffälliger."""
    grau = np.asarray(bild.convert("L").resize((8, 8), Image.BOX)).astype(float)
    return float(grau.std() / max(grau.mean(), 1))


# ------------------------------------------------------------ Befehle

def erzeugen(satz: str, seeds: list[int]) -> None:
    ordner = ROH / satz
    ordner.mkdir(parents=True, exist_ok=True)
    werte = SAETZE[satz]
    vorlage = None
    if satz in VORLAGEN and not werte.get("gerechnet"):
        bild = VORLAGEN[satz]()
        bild.save(ordner / "vorlage.png")
        vorlage = hochladen(f"coepenick_vorlage_{satz}.png", bild)
    for seed in seeds:
        start = time.time()
        if werte.get("gerechnet"):  # ganz ohne Bildmodell
            bild = VORLAGEN[satz](2048, seed)
        else:
            bild = ausfuehren(workflow_erzeugen(werte["prompt"], seed, vorlage, werte.get("staerke", 0.55)))["coepenick_tex_farbe"]
        bild.save(ordner / f"{seed}.png")
        nx, ny = naht(bild)
        print(f"{satz} {seed}: {time.time() - start:.0f} s, Naht {nx:.2f}/{ny:.2f}, Gleichmaß {gleichmass(bild):.3f}", flush=True)


def bogen(satz: str) -> None:
    dateien = sorted((ROH / satz).glob("[0-9]*.png"), key=lambda p: int(p.stem))
    feld = 512
    blatt = Image.new("RGB", (feld * len(dateien), feld), "black")
    for i, datei in enumerate(dateien):
        klein = Image.open(datei).convert("RGB").resize((feld // 2, feld // 2), Image.LANCZOS)
        for x in range(2):
            for y in range(2):
                blatt.paste(klein, (i * feld + x * feld // 2, y * feld // 2))
    ziel = ROH / satz / "bogen.jpg"
    blatt.save(ziel, quality=88)
    print(ziel, [d.stem for d in dateien])


def karten(satz: str, seed: int) -> None:
    ordner = ROH / satz
    name = hochladen(f"coepenick_{satz}.png", Image.open(ordner / f"{seed}.png").convert("RGB"))
    bilder = ausfuehren(workflow_karten(name))
    for vorsatz, bild in bilder.items():
        bild.save(ordner / f"{vorsatz.removeprefix('coepenick_tex_')}.png")
    Image.open(ordner / f"{seed}.png").save(ordner / "auswahl.png")
    (ordner / "auswahl.json").write_text(json.dumps({"seed": seed, "prompt": SAETZE[satz]["prompt"]}, indent=2) + "\n", encoding="utf-8")
    print(satz, "Karten:", ", ".join(sorted(b.removeprefix("coepenick_tex_") for b in bilder)))


def _ohne_verlauf(a: np.ndarray, anteil: float = 0.25) -> np.ndarray:
    """Nimmt großflächige Helligkeitsverläufe heraus (periodisch geglättet), damit die Kachel nicht fleckig wiederholt."""
    h, w = a.shape[:2]
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.fftfreq(w)[None, :]
    filt = np.exp(-2 * (np.pi ** 2) * ((fx * w * anteil) ** 2 + (fy * h * anteil) ** 2))
    weich = np.fft.ifft2(np.fft.fft2(a.mean(axis=2)) * filt).real
    return a * (weich.mean() / np.maximum(weich, 1e-3))[..., None]


def packen(namen: list[str]) -> None:
    ZIEL.mkdir(parents=True, exist_ok=True)
    for satz in namen or [s for s in SAETZE if (ROH / s / "grundfarbe.png").exists()]:
        ordner, werte = ROH / satz, SAETZE[satz]
        farbe = np.asarray(Image.open(ordner / "grundfarbe.png").convert("RGB")).astype(float) / 255
        linear = _ohne_verlauf(farbe ** 2.2)
        # neutral: je Kanal auf denselben Mittelwert, Zeichnung und Farbspiel bleiben als Verhältnis erhalten.
        # Den Farbton gibt im Spiel die Materialfarbe oder die Farbe des Hauses.
        mittel = linear.reshape(-1, 3).mean(axis=0)
        verhaeltnis = linear / mittel
        grau = verhaeltnis.mean(axis=2, keepdims=True)
        verhaeltnis = grau + (verhaeltnis - grau) * werte.get("saettigung", 1.0)  # Farbspiel zwischen den Steinen dämpfen
        neutral = MITTEL * (1 + (verhaeltnis - 1) * werte["kontrast"])
        rauheit = np.asarray(Image.open(ordner / "rauheit.png").convert("L")).astype(float) / 255
        rauheit = np.clip(werte["rau"] + (rauheit - rauheit.mean()), 0.05, 1)
        aus = {
            "farbe": Image.fromarray((np.clip(neutral, 0, 1) ** (1 / 2.2) * 255).round().astype(np.uint8)),
            "normal": Image.open(ordner / "normalen.png").convert("RGB"),
            "rauheit": Image.fromarray((rauheit * 255).round().astype(np.uint8)),
        }
        for groesse in GROESSEN:
            for art, bild in aus.items():
                klein = bild if bild.width == groesse else bild.resize((groesse, groesse), Image.LANCZOS)
                if art == "normal" and klein is not bild:  # nach dem Verkleinern wieder auf Länge 1
                    n = np.asarray(klein).astype(float) / 127.5 - 1
                    n /= np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6)
                    klein = Image.fromarray(((n + 1) * 127.5).round().astype(np.uint8))
                klein.save(ZIEL / f"{satz}_{art}_{groesse}.webp", quality=92 if art == "normal" else 88, method=6)
        groesse_kb = sum(p.stat().st_size for p in ZIEL.glob(f"{satz}_*.webp")) / 1024
        print(f"{satz}: {groesse_kb:.0f} kB, überstrahlt {(neutral > 1).mean() * 100:.1f} %")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="befehl", required=True)
    p = sub.add_parser("erzeugen")
    p.add_argument("satz", choices=SAETZE)
    p.add_argument("--seeds", type=int, nargs="+", default=[1, 2, 3, 4])
    p = sub.add_parser("bogen")
    p.add_argument("satz", choices=SAETZE)
    p = sub.add_parser("karten")
    p.add_argument("satz", choices=SAETZE)
    p.add_argument("seed", type=int)
    p = sub.add_parser("packen")
    p.add_argument("saetze", nargs="*")
    args = parser.parse_args()
    if args.befehl == "erzeugen":
        erzeugen(args.satz, args.seeds)
    elif args.befehl == "bogen":
        bogen(args.satz)
    elif args.befehl == "karten":
        karten(args.satz, args.seed)
    else:
        packen(args.saetze)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
