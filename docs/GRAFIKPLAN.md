# Grafikplan: Texturen, Vegetation und Politur am Rechner zu Hause

Ziel: Coepenick soll aus der Stadtansicht wie ein sorgfältig gemachtes
Aufbauspiel wirken – stimmige Materialien statt flacher Farben, dichte und
bewegte Natur, Licht mit Tiefe – und auf der 4090 in 1440p bei Grafikstufe
*ultra* flüssig laufen, auf schwachen Rechnern mit *niedrig* spielbar bleiben.
Der Stil bleibt eigenständig: malerisch-realistisch, warm, märkische Vorbilder
(Fachwerk, Feldstein, Rohr- und Strohdächer, Kietz am Wasser), keine
Anleihen an fremde Spiele.

Der Plan ist so geschrieben, dass eine Claude-Code-Sitzung im Projektordner
auf deinem Rechner ihn Schritt für Schritt abarbeiten kann. Jeder Schritt endet
mit einem Bildvergleich aus festen Kamerapositionen und einem Commit.

## 0. Ausgangslage

| Bereich | Heute | Grenze |
| --- | --- | --- |
| Gebäude | flache Materialfarben je Name (`putz`, `fachwerk`, `dachziegel`, …), Farbe je Haus über Instanzen | keine UV-Koordinaten, keine Oberflächenstruktur |
| Gelände | Eckfarben (Wiese, Sand, Felder), eben in der Stadt | grob aus der Nähe, keine Wege- und Pflasterstruktur |
| Bäume | drei Low-Poly-Modelle (Laubbaum, Kiefer, Busch) als Instanzen | kantige Kronen, keine Bewegung, keine LOD-Stufen |
| Licht | Sonne mit einer Schattenkarte bis 8192, GTAO, Bloom, Farbgebung, ACES | Schattenauflösung fällt in der Ferne ab, kein Dunst in der Tiefe |
| Figuren | Quader mit Shader-Bewegung | aus der Nähe zu einfach |

Rechenreserve ist reichlich da (die Szene läuft schon im Software-Renderer);
der Plan kann also in Bildqualität investieren, muss aber Zeichenaufrufe und
Speicher im Blick behalten.

## 1. Einrichtung am Rechner (einmalig, etwa eine Sitzung)

1. **Claude Code lokal im Projektordner** starten (oder diese Cloud-Sitzung per
   Remote Control mit dem Ordner verbinden). Blender 4.x und Node 22 müssen im
   Pfad liegen; der Blender-MCP-Server aus `tools/blender_mcp/` wird wie in der
   README eingetragen.
2. **ComfyUI** mit API auf `127.0.0.1:8188` und einem MCP-Server dafür, damit
   Claude Workflows starten und Bilder abholen kann. Es ist ein kleiner eigener
   Server gegen die HTTP-API geworden (`/prompt`, `/history`, `/view`), siehe
   „Stand der Einrichtung“.
3. **Bildmodelle.** Das Spiel ist rein privat (für uns zu Hause, nicht
   verkauft, nicht veröffentlicht). Damit zählen Qualität und Tempo auf der
   4090; Lizenzen mit „nicht kommerziell“ sind kein Hindernis. Auswahl
   (Stand Dezember 2026, beim Einrichten gegen die aktuelle Fassung prüfen):

   | Aufgabe | Modell | Lizenz | Warum |
   | --- | --- | --- | --- |
   | Grundtexturen, beste Qualität | **FLUX.2 [dev]**, auf 24 GB als GGUF-Quantisierung (etwa Q4_K_M/Q5) oder FP8, Textkodierer in den Arbeitsspeicher | FLUX Non-Commercial – privat erlaubt | stärkste Bildqualität und Treue zum Auftrag unter den offenen Modellen |
   | schnelles Ausprobieren, viele Kandidaten | **Z-Image Turbo** (6B) | Apache 2.0 | wenige Schritte, passt bequem in 24 GB |
   | sicher kachelbar | **SDXL 1.0** mit Knoten für zirkuläres Auffüllen (ComfyUI-seamless-tiling) | OpenRAIL++ | Kacheln funktioniert bei SDXL verlässlich; bei FLUX und Z-Image ist das lokal erst zu testen, sonst Nähte per Versatz und Übermalen schließen |
   | PBR-Karten aus dem Farbbild (Grundfarbe, Normalen, Höhe, Rauheit) | **Ubisoft CHORD** mit den offiziellen ComfyUI-Knoten | Ubisoft ML License, nur Forschung | für Spieltexturen gebaut, liefert alle Karten auf einmal |
   | PBR-Karten, Ersatz | StableMaterials (ComfyUI-Knoten) oder DeepBump (Blender) | OpenRAIL bzw. GPL | falls CHORD hakt oder du bei der Lizenz ganz sauber bleiben willst |

   Ablauf je Texturensatz: Kandidaten mit Z-Image Turbo suchen, den besten
   Auftrag mit FLUX.2 [dev] in hoher Qualität erzeugen (oder mit SDXL, wenn die
   Kachelung sonst nicht sitzt), dann mit CHORD in Karten zerlegen.

   Zwei Hinweise: CHORDs Lizenz nennt ausdrücklich nur Forschung; ein privates
   Spiel ist damit praktisch unbedenklich, aber nicht wörtlich gedeckt. Und das
   Spiel ist über GitHub Pages öffentlich erreichbar, wer die Adresse kennt –
   das bleibt nichtkommerziell und ist für FLUX.2 [dev] in Ordnung. Soll es
   ganz privat sein, lässt sich das Repository auf privat stellen; dann
   läuft das Spiel nur noch lokal (`npm run dev`) – je nach GitHub-Tarif
   kann Pages für private Repositorys entfallen.
4. **Ablage:** Rohbilder in `assets/texturen/roh/` (nicht ins Repository, per
   `.gitignore`), fertige Sätze als KTX2 in `public/textures/`. Wird das
   Repository damit zu groß, kommen die Quellbilder in Git LFS.
5. **Werkzeuge für das Packen:** `@gltf-transform/cli` und `toktx` (KTX-Software)
   für KTX2/Basis-Kompression und Mipmaps.

### Stand der Einrichtung (4. Dezember 2026)

- **ComfyUI** 0.47.0 läuft auf `127.0.0.1:8188` (Stability Matrix, RTX 4090).
  Modelle liegen unter `E:/temp/Data/Models/`.
- **ComfyUI-MCP:** eigener Server `tools/comfy_mcp/server.py`, als `comfyui`
  in `.mcp.json` eingetragen (Werkzeuge siehe README). Geprüft mit
  `tools/comfy_mcp/smoke_test.py` und einem Kachel-Workflow über
  `queue_workflow`.
- **Erweiterungen** in `custom_nodes`: `ComfyUI-seamless-tiling` (Knoten
  `SeamlessTile`, `CircularVAEDecode`, `OffsetImage` zum Prüfen der Nähte) und
  `ComfyUI-Chord` (`ChordLoadModel`, `ChordMaterialEstimation` mit Grundfarbe,
  Normalen, Rauheit, Metall; `ChordNormalToHeight`). `ComfyUI-GGUF` war schon da.
  Für CHORD kamen `diffusers` (ohne Abhängigkeiten, damit `huggingface_hub`
  2.x bleibt) und `omegaconf` in die ComfyUI-Umgebung.
- **Modelle:**

  | Modell | Datei | Ordner |
  | --- | --- | --- |
  | SDXL 1.0 | `sd_xl_base_1.0.safetensors` | `StableDiffusion` |
  | Z-Image Turbo | `z_image_turbo_bf16.safetensors`, Textkodierer `qwen_3_4b.safetensors`, VAE `ae.safetensors` (FLUX.1-VAE, schon vorhanden) | `DiffusionModels`, `TextEncoders`, `VAE` |
  | FLUX.2 [dev] | `flux2-dev-Q4_K_M.gguf` (18,7 GB, passt mit Luft in 24 GB), Textkodierer `mistral_3_small_flux2_fp8.safetensors`, VAE `flux2-vae.safetensors` | `DiffusionModels`, `TextEncoders`, `VAE` |
  | CHORD | `chord_v1.safetensors` (2,8 GB, aus `Ubisoft/ubisoft-laforge-chord`, dort Anmeldung und Zustimmung zur Lizenz nötig) | `StableDiffusion` |

  Alle Dateien sind geladen; die Bildmodelle sind mit je einer 1024er-Kachel
  (Biberschwanzdach) über `queue_workflow` geprüft, jeweils mit `SeamlessTile`
  und `CircularVAEDecode`, Naht per `OffsetImage` in die Bildmitte geschoben:

  | Modell | Aufbau | Dauer | Kachelung |
  | --- | --- | --- | --- |
  | SDXL 1.0 | `CheckpointLoaderSimple`, 28 Schritte, `dpmpp_2m`/`karras`, CFG 6,5 | 13 s | nahtlos; Bildqualität aber deutlich schwächer |
  | Z-Image Turbo | `UNETLoader` + `CLIPLoader` (`lumina2`) + `ModelSamplingAuraFlow` 3,0, 8 Schritte, `res_multistep`/`simple`, CFG 1 | 9 s | Naht sichtbar (Kantensprung an der Naht unter den stärksten 2 % aller Bildzeilen und -spalten) |
  | FLUX.2 [dev] | `UnetLoaderGGUF` + `CLIPLoader` (`flux2`) + `FluxGuidance` 4,0, `Flux2Scheduler` 20 Schritte, `euler` | 91 s beim ersten Lauf mit Laden | senkrechte Naht sichtbar, waagerechte unauffällig |

  Ergebnis: Die Kachelknoten wirken nur bei SDXL voll. Bei Z-Image und FLUX.2
  glättet allein der zirkuläre VAE die Naht; dort also wie geplant Naht per
  Versatz in die Mitte legen und übermalen (Inpainting), oder SDXL nehmen.

  CHORD geprüft mit der Z-Image-Kachel: `LoadImage` → `ChordLoadModel` →
  `ChordMaterialEstimation` → `ChordNormalToHeight` liefert in 14 s Grundfarbe,
  Normalen, Rauheit, Metall (bei Ziegeln richtig schwarz) und Höhe in 1024².
  Die Grundfarbe ist sichtbar von Schatten befreit, Normalen und Höhe folgen
  der Ziegelform.

- **Messmodus und Vergleichskameras:** `?messen`, `?blick=neuegasse`,
  `?tage=14` und `npm run vergleich -- <name>` (siehe README).
- **Ausgangswerte** (ultra, Fenster 2560×1440, gerechnet in 3840×2160 mit
  MSAA 8×, Schattenkarte 8192, RTX 4090, Messfahrt 30 s, 14 Tage Zuzug):
  Bildzeit im Mittel 13,5 ms (Median 9,2, p95 39,3, p99 64,0), 74 Bilder/s,
  GPU 13,4 ms, 653 Zeichenaufrufe und 9,1 Mio. Dreiecke je Bild über alle
  Durchgänge. Einzelwerte: `docs/messwerte/01-ausgang.json`, Bilder:
  `docs/vergleich/01-ausgang.jpg`. Auffällig sind die Ausreißer (p95 gut das
  Vierfache des Medians) und die Dreieckszahl; beides gehört in Schritt 11.
- **Offen aus Abschnitt 1:** `toktx` und `@gltf-transform/cli` (Punkt 5)
  kommen mit Schritt 3, wenn die ersten Texturen gepackt werden.

## 2. Phase A – UV-Koordinaten im Baukasten (Grundlage für alles Weitere)

- `assets/kit.py`: `box`, `extrude_profile`, `gable_roof`, `beam` und
  `_fachwerk.krueppelwalm` erzeugen UVs als **Weltmaß-Projektion**
  (1 m = 1 UV-Einheit, Wände je Fläche nach ihrer Hauptachse, Dächer entlang
  der Dachneigung, Balken entlang ihrer Länge). So passen alle Häuser
  ohne Handarbeit zu denselben Kacheltexturen, und Breitenänderungen je Haus
  (`scale`) verzerren nur wenig.
- Zweiter UV-Kanal für eingebackene Umgebungsverdeckung (siehe Phase C).
- Materialnamen bleiben, wie sie sind: Das Spiel ordnet über den Namen den
  Texturensatz zu. Die Färbung je Haus bleibt erhalten, wenn die Grundfarbe der
  Texturen hell und eher neutral ist (die Instanzfarbe multipliziert).
- Prüfen: alle Modelle neu bauen (`build_asset`), Schachbrett-Testtextur im
  Spiel, Texeldichte und Nähte an Giebel, Traufe und Krüppelwalm ansehen.

### Stand (4. Dezember 2026, Schritt 2 erledigt)

- **Kachel-UVs (Kanal 0):** `kit.uv_weltmass` rechnet sie beim Zusammenfügen
  (`kit.join_all`) für jedes Teil – nicht in den einzelnen Bausteinen, damit
  auch Zylinder, Kegel und die frei gebauten Teile von Rathaus und Werkhalle
  dabei sind. Regel je Fläche: u waagerecht entlang der Fläche, v in der Fläche
  nach oben (auf Dächern die Neigung hinauf), waagerechte Flächen u = x, v = y.
  Gerechnet wird im gedrehten Rahmen des Teils: Balken aus `kit.beam` haben u
  entlang ihrer Länge, lange Quader aus `kit.box` (eine Kante ≥ 4× die
  nächste) ebenfalls. Ungedrehte Teile liegen in Weltkoordinaten, Wand,
  Geschosse und Giebel schließen also ohne Versatz an.
- **Verdeckungs-UVs (Kanal 1):** `kit.uv_verdeckung` (Smart UV Project,
  überlappungsfrei in 0..1) für Gebäude, Requisiten und Ausstattung; Figuren
  und Bewuchs bekommen ihn nicht.
- **Geprüft:** alle 39 Modelle neu gebaut; am exportierten Modell gemessen
  ist die UV-Fläche jedes Dreiecks gleich seiner Fläche in Metern (Abweichung
  höchstens 1 %, an den leicht windschiefen Flächen des Krüppelwalms). Im Spiel
  mit `?uvtest` angesehen: Felder quadratisch, Pfeile an Wänden nach oben, auf
  Dächern zum First. Modelle zusammen 4,2 MB statt 3,5 MB.
- **Für die Texturen in Schritt 3 heißt das:** Holz mit Maserung entlang u
  (waagerecht im Bild), Ziegelreihen und Strohlagen waagerecht im Bild, Putz
  und Stein ohne Richtung. Türen, Läden und Bretterwände sind keine Stäbe –
  dort stehen Bohlen im Bild senkrecht.
- **Messwerte unverändert** (`docs/messwerte/02-uv.json`): Median 9,2 ms, 653
  Zeichenaufrufe, 9,1 Mio. Dreiecke.

## 3. Phase B – Texturensätze aus ComfyUI

Jeder Satz: Grundfarbe, Normalen, Rauheit (Umgebungsverdeckung, wo sinnvoll),
kachelbar, 2048² (für *niedrig* auf 512² und 1024² herunterrechnen).

| Satz | Für | Hinweise zum Bild |
| --- | --- | --- |
| Kalkputz, 3 Abarten | `putz` | hell und neutral, leichte Kellen­spuren, unten Spritzschmutz als eigene Maske |
| Fachwerkeiche | `fachwerk` | Längsmaserung, Risse, dunkel aber nicht schwarz, damit die Balkenfarben je Haus wirken |
| Feldstein | `feldstein` | gerundete Findlinge in Kalkmörtel, märkisch grau-rötlich |
| Backstein | Kirche, Stadttor (später) | Klosterformat, unregelmäßige Fugen |
| Biberschwanzziegel | `dachziegel` | Reihen quer zur Neigung, etwas Moos, neutral rot (die Hausfarbe tönt) |
| Stroh / Rohr | `stroh` | Halmrichtung entlang der Neigung, Kanten als Bündel |
| Bretter | `bretter`, Scheunen, Gerüst | Stülpschalung, verwittert |
| Türholz, Fensterläden | `tuerholz`, `laden` | Bohlen mit Beschlägen; Läden hell, damit die Farbe je Haus trägt |
| Fensterglas | `fenster` | Butzenscheiben mit Bleiruten, Emission bleibt für das Licht am Abend |
| Kopfsteinpflaster | Markt | rund gewaschene Steine, Rinnstein |
| Lehmweg | Gassen | Fahrspuren, Pfützenmaske für Regen |
| Wiese, Ufersand, Acker (4 Feldfrüchte) | Gelände | groß kachelnd, mit Detailtextur für die Nähe |
| Rinde Eiche/Linde, Rinde Kiefer | Bäume | senkrecht kachelnd |
| Laub- und Nadelatlas | Baumkronen | Zweigkarten mit Alphakanal, je 4–6 Zweige |

Musterauftrag für ComfyUI (SDXL, Kachelmodus):
„seamless tileable texture, medieval lime plaster wall, slightly uneven
trowel marks, subtle dirt, soft overcast light, top-down orthographic, no
shadows, no perspective, albedo, 4k detail“ – dazu ein Negativauftrag gegen
Schrift, Fenster, Perspektive und harte Schatten. Je Satz 8–12 Kandidaten
erzeugen, im Spiel auf einem Musterhaus nebeneinander vergleichen, den besten
nehmen. Die Auswahl dokumentiert ein kleines Vergleichsbild unter `docs/`.

Packen: Grundfarbe ETC1S, Normalen UASTC, jeweils mit Mipmaps als KTX2; im
Spiel über `KTX2Loader`. Anisotrope Filterung auf das Maximum der Karte.

### Stand (4. Dezember 2026, Schritt 3 und der Kern von Schritt 4 erledigt)

- **Neun Sätze** in `public/textures/` (je Grundfarbe, Normalen, Rauheit in
  2048, 1024, 512 als WebP, zusammen 6,9 MB): Putz, Holz (Fachwerk und Gerät),
  Biberschwanzziegel, Stroh, Feldstein, Bretter, Backstein (Rathaus), Pflaster
  (Markt), Lehm (Gassen). Erzeugt mit `tools/texturen.py`; Auftrag und Auswahl
  je Satz stehen dort und in `assets/texturen/roh/<satz>/auswahl.json`.
- **Was sich beim Erzeugen gezeigt hat:**
  - Z-Image Turbo statt FLUX.2 [dev]: gleich gut für Flächen, ein Bruchteil
    der Zeit (30–40 s je Kandidat in 2048²).
  - Nahtlos wird es durch den eigenen Knoten `CoepenickNahtlos`
    (`tools/comfy_nodes/`): Er verschiebt das latente Bild vor jedem Schritt
    zyklisch um einen Zufallsversatz. Versatz-und-Übermalen ließ dagegen
    sichtbare Linien und Streifen.
  - Regelmäßige Muster (Biberschwanz, Backstein, Bretter) und der Lehmweg mit
    Fahrspuren gehen von einer **gerechneten Vorlage** aus, die das Modell nur
    übermalt; frei erzeugt stimmten weder Form noch Maß.
  - Ruhige Flächen kann das Modell nicht: Der Putz ist ganz gerechnet.
  - CHORD liefert die Karten; Normalen fallen flach aus und werden im Spiel
    verstärkt, die Rauheit wird beim Packen auf einen Sollwert je Satz gehoben.
- **Im Spiel:** `src/world/materials.js` ordnet Materialnamen den Sätzen zu.
  Die Grundfarben sind neutral gepackt (linearer Mittelwert 0,5), Farbton
  geben Materialfarbe und Hausfarbe. Alterung im Shader: Spritzschmutz am
  Sockel, Moos auf Dächern (Nordseite mehr), Tönung je Haus. Einstellung
  „Texturen“ (aus, 512, 1024, 2048) in den Stufen: 512 / 1024 / 1024 / 2048.
- **Dachziegel** liegen mit 3,6 m je Kachel größer als in echt, damit die
  Deckung aus der Spielkamera lesbar bleibt.
- **Messwerte** (`docs/messwerte/03-texturen.json`, ultra): Bildzeit im Mittel
  13,8 ms wie zuvor, Median 12,6 statt 9,2 ms, 653 Zeichenaufrufe.
- **Offen:** KTX2-Packung (`toktx` fehlt weiter; WebP wird im Grafikspeicher
  unkomprimiert gehalten), eingebackene Verdeckung, Gelände (Schritt 5),
  Fensterglas, Rinde und Laub.

## 4. Phase C – Materialien im Spiel

- `src/world/materials.js` (neu): Texturensätze laden, je Materialname ein
  `MeshStandardMaterial` mit `map`, `normalMap`, `roughnessMap`; die
  Instanzfarbe aus `instantiate` bleibt als Tönung erhalten.
- **Eingebackene Verdeckung:** In Blender je Modell Umgebungsverdeckung in den
  zweiten UV-Kanal oder in Eckfarben backen (Traufe, Fugen, Mauerfuß). Das
  gibt den Gebäuden Gewicht, auch wenn GTAO aus ist.
- **Schmutz und Alter:** Höhenabhängiger Verlauf im Shader (Spritzschmutz am
  Sockel, Moos auf der Nordseite der Dächer), Stärke je Haus aus seinem
  Zufallswert – so wirken 140 Häuser verschieden ohne eigene Texturen.
- **Gelände:** Mischtextur statt Eckfarben: Wiese, Lehm, Sand und Acker nach
  einer Maske aus dem Stadtplan (Gassen, Markt, Ufer, Felder), mit Höhenmischung
  an den Rändern und Detailtextur in der Nähe. Gassen bekommen Fahrspuren,
  der Markt das Pflaster.
- **Neue Grafikeinstellung „Texturen“** (512 / 1024 / 2048) in
  `src/settings.ts`, in die Stufen *niedrig* bis *ultra* eingeordnet.

## 5. Phase D – Vegetation

- **Neue Baummodelle in Blender:** Stamm und Äste als Kurven mit Rinde, Kronen
  aus Zweigkarten (Laubatlas, Alphatest mit Alpha-to-Coverage bei MSAA).
  Arten: Linde und Eiche für Anger und Markt, Obstbäume für die Gärten, Kiefer
  und Birke für den Wald, Weide und Erle am Ufer. Je Art 3–4 Abarten.
- **Stufen der Detailtreue (LOD):** volles Modell in der Nähe, vereinfachte
  Krone in mittlerer Entfernung, Billboard (am besten oktaedrische Impostoren)
  in der Ferne. Der Wald hinter den Feldern besteht dann fast nur aus
  Billboards und kostet kaum etwas.
- **Wind:** Vertex-Shader mit drei Ebenen – ganzer Baum schwankt langsam, Äste
  verzögert, Blätter flattern; Stärke als Wetterwert, damit Sturm möglich wird.
- **Gras und Kleinzeug:** Instanzierte Grasbüschel nur im Umkreis der Kamera
  (Dichte nach Geländemaske, nicht auf Gassen), Blumen in den Gärten, Schilf
  am Ufer, Brennnesseln an Zäunen, Efeu an einzelnen Mauern.
- **Felder mit Jahreszeit:** Die Feldfarben folgen dem Monat (Saat, Grün,
  Reife, Stoppel), im Winter liegt Schnee.
- Prüfen: Bildrate mit und ohne Gras auf der 4090 messen; Gras bekommt eine
  eigene Einstellung (aus, mittel, dicht).

## 6. Phase E – Licht und Atmosphäre

- **Kaskadierte Schatten (CSM)** statt einer einzigen großen Schattenkarte:
  scharf in der Nähe, weich in der Ferne, weniger Speicher als 8192².
- **Luftperspektive und Bodennebel:** Höhennebel über Fluss und Wiesen am
  Morgen, bläuliche Ferne am Tag; wirkt auf Gelände, Wald und Wasser gleich.
- **Lichtstrahlen** (Bildraum) bei tiefer Sonne, Wolkenschatten als bewegte
  Lichtmaske.
- **Farbgebung über 3D-LUT** je Tageszeit und Wetter statt fester Werte;
  Vergleich ACES gegen AgX.
- **Wetter:** Regen mit nassen Oberflächen (Rauheit runter, Pfützen in den
  Gassen nach der Lehmweg-Maske), Schnee im Winter. Hängt an der vorhandenen
  Jahreszeit der Wirtschaft – Wetter wird damit auch spielerisch sichtbar.
- **Nacht:** Laternen mit Lichtkegel und leichtem Dunst, warmes Fensterlicht
  auf dem Pflaster.

## 7. Phase F – Leben und Kleinzeug

- Requisiten: Fässer, Kisten, Holzstapel, Wäscheleinen, Karren vor den
  Häusern, Fischreusen am Steg, Handwerkszeug vor Werkstätten. Verteilung nach
  Hausart und Ort (Kietz am Wasser: Reusen und Netze).
- Figuren: einfache Skelettfiguren aus Blender mit wenigen Bewegungsabläufen
  (Gehen, Stehen, Arbeiten, Tragen), Kleidung je Stand und Beruf; die
  heutige Shader-Bewegung bleibt als ferne Stufe.
- Tiere: Hühner und Gänse in den Gärten, Pferd vor dem Karren, Enten am Ufer.
- Rauch und Staub als weiche Partikel mit Lichtstreuung.

## 8. Phase G – Leistung

- Häuser einer Gasse zu Blöcken bündeln (`BatchedMesh`), Texturatlas für die
  Hausmaterialien, damit die Zeichenaufrufe trotz Texturen nicht steigen.
- Grenzwerte für *ultra* in 1440p auf der 4090: unter 300 Zeichenaufrufe, unter
  2 Mio. Dreiecke, Bildzeit unter 8 ms; für *niedrig*: 60 Bilder/s auf einer
  Mittelklasse-Grafikkarte, 30 auf Laptop-Grafik.
- Messmodus `?messen`: feste Kamerafahrt durch Markt, Gassen, Fluss und
  Neubauviertel, schreibt Bildzeiten, Zeichenaufrufe und Speicher in die
  Konsole – Grundlage für jeden Vergleich vorher/nachher.

## 9. Reihenfolge und Umfang

| Schritt | Inhalt | Umfang | Ergebnis |
| --- | --- | --- | --- |
| 1 | Einrichtung, Messmodus `?messen`, Vergleichskameras | 1 Sitzung | Ausgangswerte auf der 4090 |
| 2 | UVs im Baukasten, alle Modelle neu bauen | 1 Sitzung | Testtextur sitzt auf allen Häusern |
| 3 | Fünf Kernsätze: Putz, Fachwerk, Ziegel, Stroh, Feldstein | 1–2 Sitzungen | Stadtbild mit Struktur |
| 4 | Materialien im Spiel, eingebackene Verdeckung, Schmutz und Alter | 1 Sitzung | Häuser wirken verschieden und gealtert |
| 5 | Gelände: Mischtextur, Pflaster, Lehmwege | 1 Sitzung | Boden aus der Nähe glaubwürdig |
| 6 | Bäume neu mit LOD und Wind | 2 Sitzungen | Anger, Gärten und Wald lebendig |
| 7 | Gras, Schilf, Blumen, Felder nach Jahreszeit | 1 Sitzung | Dichte Natur in Kameranähe |
| 8 | Kaskadierte Schatten, Nebel, Lichtstrahlen, LUT | 1–2 Sitzungen | Tiefe und Stimmung |
| 9 | Wetter (Regen, Schnee) | 1 Sitzung | Jahreszeit sichtbar |
| 10 | Requisiten, Tiere, bessere Figuren | 2–3 Sitzungen | Leben in den Gassen |
| 11 | Leistung: Bündeln, Atlas, Grenzwerte prüfen | 1 Sitzung | ultra flüssig, niedrig spielbar |

Nach jedem Schritt: Bilder aus denselben fünf Kamerapositionen (Markt,
Tischlerei, Fluss, Neue Gasse, Gesamtansicht) bei Tag und Abend, Messwerte
aus `?messen`, Commit mit Vergleichsbild in `docs/`.

## 10. Risiken

- **Lizenz der Bildmodelle:** für den privaten Gebrauch geklärt (siehe
  Abschnitt 1). Würde das Spiel je verkauft, müssten FLUX.2 [dev] und CHORD
  ersetzt oder lizenziert werden.
- **Nähte und Wiederholung:** Große Flächen (Wiese, Putz) zeigen Kachelmuster;
  dagegen helfen eine zweite, gedrehte Kachelebene, Variation je Haus und die
  Schmutzmasken.
- **Repository-Größe:** Quellbilder außerhalb des Repositorys oder in LFS,
  im Spiel nur komprimierte KTX2-Dateien.
- **Stimmigkeit:** Fotorealistische Texturen auf einfachen Formen wirken
  schnell falsch. Lieber etwas malerisch und weich als scharf und fotografisch.
