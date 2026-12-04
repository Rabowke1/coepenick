# Coepenick

Wirtschaftssimulation im mittelalterlichen Coepenick für den Browser, gebaut mit
Three.js. Alle Assets entstehen lokal per Skript in Blender, gesteuert über
einen MCP-Server. Plan und Stand: [PLAN.md](PLAN.md).

![Oberfläche mit Auftragsbuch](docs/oberflaeche.jpg)
![Der Knecht bringt Ware zum Markt](docs/karrenfahrt.jpg)
![Fahrweg der Fuhre und Übersicht](docs/fahrweg.jpg)
![Fluss am Abend](docs/fluss-abend.jpg)
![Die Werkstatt im Ausbau zur Tischlerei](docs/ausbau-geruest.jpg)
![Meisterschreinerei mit dem Reiter Ausbau](docs/ausbau.jpg)
![Markt mit Preisverlauf, Angebot und Nachfrage](docs/markt.jpg)
![Rathaus am Markt mit dem Reiter Dein Amt](docs/rathaus.jpg)
![Grafikstufe ultra am Abend](docs/grafik-ultra.jpg)
![Die Neue Gasse nach zwei Wochen Zuzug, rechts eine Baustelle](docs/wachstum.jpg)

## Voraussetzungen

- Node.js 22 oder neuer
- [uv](https://docs.astral.sh/uv/) für die Asset-Werkzeuge (lädt Python 3.13
  und Blender als Modul, rund 1 GB)

## Spiel starten

```bash
npm install
```

```bash
npm run dev
```

Danach <http://localhost:5173> öffnen. Die fertigen Modelle liegen im
Repository; Blender wird nur zum Ändern von Assets gebraucht.

## Spielen

Du führst die Tischlerei an der Langen Gasse. Ein Klick auf die Werkstatt, den
Markt oder das Rathaus (oder das Schild darüber) öffnet das Fenster dazu, und die Kamera
fliegt hin. Schließt du das Fenster (Esc, ✕ oder erneuter Klick aufs Schild),
fliegt sie dorthin zurück, wo sie vorher stand.

- **Aufträge:** Das Gesinde arbeitet das Auftragsbuch von oben nach unten ab.
  Vor das Haus tritt nur, wer ein Stück in Arbeit hat. Steht die Werkstatt
  still (kein Auftrag, kein Material, Lager voll), zeigen das Schild über dem
  Haus und die Übersicht ein rotes Siegel mit Ausrufezeichen samt Grund.
- **Lager und Laden:** Bestände. Von 7 bis 18 Uhr kommen Bürger in den Laden
  der Werkstatt und kaufen fertige Ware (keine Rohstoffe) zum Ladenpreis –
  dem Marktkurs mit dem Aufschlag der gewählten Preisstufe (günstig, üblich,
  teuer; günstig lockt mehr Kunden). Je Ware lässt sich festlegen, ob sie im
  Laden liegt oder dem Karren vorbehalten bleibt. Mit jeder Ausbaustufe
  kommen mehr Kunden. Zum Ladenschluss steht in der Chronik, was verkauft
  wurde und wonach vergeblich gefragt wurde.
- **Gesinde:** Leute einstellen und entlassen.
- **Kassenbuch:** Ein Klick auf die Kasse oben zeigt Einnahmen und Ausgaben
  für heute, gestern, 7 und 30 Tage, Tagesbalken der letzten zwei Wochen,
  die Posten (Laden, Markt, Löhne, Einkauf, Ausbau, Handgeld) und jede
  einzelne Buchung mit Uhrzeit.
- **Ausbau:** Die Werkstatt wächst in drei Stufen – *Werkstatt* (2
  Arbeitsplätze), *Tischlerei* mit Werkhalle, gepflastertem Hof und
  Zunftschild (4) und *Meisterschreinerei* mit steinernem Erdgeschoss, Erker,
  Laternen und Auslage (6). Jede Stufe bringt mehr Lagerraum und Plätze für
  Ausstattung. Die Ausstattung (Spannsägengestell, Schnitzbank, Holzschuppen,
  Leimküche, Drechselbank, Trockengestell, Sägegrube, Intarsientisch,
  Bildschnitzerei) schaltet Waren frei – vom Holzgeschirr bis zum
  Chorgestühl – oder erleichtert eine Arbeit; gesperrte Waren stehen grau im
  Auftragsbuch. Gebaut wird bei Tag von Zimmerleuten, sichtbar mit Gerüst und
  Baustoff; immer nur ein Bau zugleich. Abbauen gibt den Platz frei, ohne
  Erstattung.
- **Karren:** Lege fest, was der Knecht zum Markt bringt und was er einkauft,
  und schicke ihn los. Er fährt nur bei Tag. Solange eine Fuhre läuft, liegt
  ihr Fahrweg als gestricheltes Band auf der Karte, über dem Karren hängt ein
  Schild mit dem Stand der Fahrt.
- **Markt:** Die Preise entstehen aus Angebot und Nachfrage. Lieferanten der
  Stadt (Flößer, Holzhauer, Schmiede, Sägemühle, fahrende Händler und die
  Konkurrenz, Meister Wolters Tischlerei) bringen täglich Ware, die Bürger
  kaufen sie – teure Ware zögerlicher. Wer liefert, richtet sich mit einigen
  Tagen Verzug nach dem Preis: Überschwemmst du den Markt mit Schemeln, zieht
  sich Meister Wolter zurück; ist etwas knapp, liefern die anderen mehr.
  Jahreszeiten (Brennholz im Winter, Bauzeit im Sommer, Hochzeiten im Herbst)
  und Ereignisse (Hochwasser, Brand, Ratshochzeit, Jahrmarkt, Händlerzüge,
  ein Kloster, das Chorgestühl sucht) verschieben beides. Das Marktfenster
  zeigt das Marktgeschehen und für jede Ware den Kurs der letzten 30 Tage; ein
  Klick auf die Ware zeigt, wer liefert, wer kauft und was gestern gehandelt
  wurde. Neuigkeiten und ein Marktbericht stehen jeden Morgen in der Chronik.
- **Rathaus:** Die Stadt vergibt fünf Ämter, jedes auf Zeit und durch Wahl
  im Rat: *Brunnenmeister*, *Marktmeister*, drei *Ratsherren*, *Kämmerer* und
  *Bürgermeister*. Wer sich bewirbt, zahlt eine Gebühr und braucht genug
  Ansehen und das nächstniedere Amt; ab dem Ratsherrn braucht es zudem einen
  Fürsprecher im Rat. Gewählt wird um 10 Uhr im Rathaus – die fünf
  Ratsmitglieder gehen dann sichtbar hinüber. Das Fenster zeigt vor jeder
  Wahl, wie die Stimmen gerade stehen. Gunst gewinnst du im Reiter *Der Rat*
  durch Gespräche, Geld (wirkt bei den Käuflichen, kränkt die Ehrlichen, kann
  ruchbar werden) oder ein Stück aus deiner Werkstatt, das sich jemand
  wünscht. Ansehen wächst mit Ausbau, Amt und Stiftungen und sinkt mit
  Schulden. Jedes Amt bringt Sold, Aufträge der Stadt mit Aufschlag und
  Befugnisse, die mit der Stufe wachsen: Marktschau bei der Konkurrenz,
  Anträge im Rat (Zunftzwang, Holzzoll, Bauprogramm, Festmarkt) bis zu
  Schoßprüfung, Griff in die Stadtkasse samt geglätteten Büchern und Anklagen
  gegen Ratsmitglieder. Wer zu gierig greift, wird bei einer Rechnungsprüfung
  ertappt, verliert das Amt und zahlt das Anderthalbfache zurück. Wird Meister
  Wolters Tischlerei ruiniert, schließt sie eine Weile – der Markt gehört dann
  dir. Die Turmuhr zeigt die Spielzeit; am Fuß des Rathausfensters oder in
  den Einstellungen lässt sie sich auf die Uhrzeit deines Rechners umstellen
  (dann mit Sekundenzeiger).
- **Stadt und Zuzug:** Köpenick beginnt mit 640 Einwohnern. Geht es der
  Stadt gut – volle Stände am Markt, Geld in der Stadtkasse, keine Not durch
  Brand oder Hochwasser –, wächst ihr *Wohlstand*, und Leute ziehen zu.
  Zimmerleute bebauen dann die 36 Bauplätze: die Neue Gasse, die vom Ende
  der Kirchgasse nach Westen und Osten bis an die Felder läuft, und Lücken in
  den alten Gassen, innen zuerst. Jede Baustelle steht mit Fundament, Gerüst
  und Baustoff da, das Haus wird darin gerichtet. Das Bauholz (Bretter,
  Kiefernholz, Beschläge) kaufen die Zimmerleute am Markt; fehlt es, ruht die
  Baustelle, und ein Bauboom treibt den Brettpreis. Jedes fertige Haus bringt
  eine Familie, von der man ein oder zwei Leute auf der Gasse sieht. Mehr
  Einwohner kaufen mehr: Die Nachfrage nach jeder Ware, die Kundschaft deines
  Ladens und der Schoß in der Stadtkasse wachsen mit, die Lieferanten nur halb
  so schnell. Der Reiter *Stadt* im Rathaus zeigt Einwohner, Wohlstand mit
  seinen Gründen, den Zuzug und jede Baustelle.
- **Übersicht** (links oben): Zustand der Werkstatt und des Karrens mit
  Ladung und Fortschritt, Einwohner und Baustellen der Stadt, dein Amt und anstehende Wahlen. Das Auge heftet die Kamera an den Karren.
- **Zeit:** Leertaste hält an, `1`, `2`, `3` wählen die Geschwindigkeit. Nachts
  ruht die Werkstatt, der Markt hat von 6 bis 19 Uhr geöffnet. Nach
  Ladenschluss springt der Mond-Knopf (oder `N`) zum nächsten Morgen um 6 Uhr;
  mit „Nachtsprung: an“ geschieht das ab 23 Uhr von selbst.
- **Einstellungen** (Zahnrad im Kopfbalken): Zeit beim Laden (läuft oder
  angehalten), Nachtsprung, Turmuhr, Kameraflug zu Gebäuden, Tempo beim
  Kartenschieben, ob Übersicht und Chronik eingeklappt sind, und die Grafik:
  eine Stufe (*niedrig*, *mittel*, *hoch*, *ultra*) oder jede Einzelheit für
  sich – Kantenglättung (FXAA, SMAA, MSAA 4× oder 8×, Ultra: MSAA und SMAA),
  Renderauflösung von 50 bis 150 % (darüber Supersampling), Schatten (Karte
  von 1024 bis 8192 Punkten, weichere Ränder), Umgebungsverdeckung (GTAO,
  halbe oder volle Auflösung), Lichtschein, filmische Farbgebung und
  Wasserspiegelung. Alles wirkt sofort; das Fenster zeigt, mit wie vielen
  Bildpunkten, welcher Abtastung und welcher Schattenkarte gerade gerechnet
  wird. Sie liegen getrennt vom Spielstand im Browser und bleiben
  über Neuladen, Neustart des Browsers und ein neues Spiel erhalten.
- **Kamera:** `W` `A` `S` `D` oder die Pfeiltasten schieben die Karte
  (Umschalt: schneller). Linke Maustaste dreht, rechte schiebt, Mausrad zoomt.

Der Spielstand liegt im Browser und wird zu jeder vollen Spielstunde
gesichert. Spielstände der letzten Fassungen werden übernommen (Rathaus, Rat
und Neubauviertel kommen dann einfach hinzu); ältere werden verworfen, und das
Spiel beginnt neu. Über die Adresszeile:

| Parameter | Wirkung |
| --- | --- |
| `?neu` | Spielstand verwerfen und neu beginnen |
| `?zeit=19` | neues Spiel, vorgespult bis zu dieser Uhrzeit, ohne Spielstand und ohne gemerkte Einstellungen (für Tests und Bilder) |
| `?tempo=0` | Geschwindigkeit beim Start: `0` (Pause), `1`, `3`, `10` |
| `?tage=14` | im Probespiel (`?zeit`, `?messen`) so viele Tage vorspulen – mit Zuzug und Baustellen im Neubauviertel |
| `?blick=markt` | Kamera: `markt`, `tischlerei`, `fluss`, `neuegasse`, `stadt` (die fünf Vergleichskameras), dazu `nordufer` |
| `?auge=x,y,z&ziel=x,y,z` | freie Kameraposition |
| `?q=niedrig` | Grafikstufe für diesen Besuch: `niedrig`, `mittel`, `hoch`, `ultra` |
| `?messen` | Messfahrt: 30 Sekunden feste Kamerafahrt (Gesamtansicht, Markt, Lange Gasse, Fluss, Neubauviertel) als Probespiel um 12 Uhr; schreibt Bildzeiten, Zeichenaufrufe, Dreiecke und Speicher in die Konsole und nach `window.coepenick.messung` |
| `?uvtest` | Schachbrett statt Farben auf allen Modellen: ein Feld je Meter, Pfeil nach +v – prüft die Kachel-UVs aus dem Baukasten; `?uvtest=verdeckung` zeigt den zweiten UV-Kanal (für eingebackene Verdeckung) |
| `?tex=1024` | Texturen für diesen Besuch umstellen: `aus`, `512`, `1024`, `2048` (sonst gilt die Grafikstufe) |

## Prüfen

```bash
npm test
```

```bash
npm run typecheck
```

Die Tests lassen die Simulation ohne Browser laufen: Marktpreise, Wegenetz,
Arbeitszeiten, Stillstand der Werkstatt, Karrenfahrten mit Fahrweg,
Spielstand.

## Vergleichsbilder und Messwerte

```bash
npm run vergleich -- 02-uvs
```

Braucht den laufenden Entwicklungsserver (`npm run dev`) und Microsoft Edge.
Nimmt die fünf Vergleichskameras bei Tag und Abend in 2560×1440 auf
(Einzelbilder nach `previews/vergleich/<name>/`, Übersicht nach
`docs/vergleich/<name>.jpg`), fährt dann die Messfahrt `?messen` und schreibt
`docs/messwerte/<name>.json`. Schalter: `--q=ultra` (Grafikstufe),
`--tage=14`, `--url=…`, `--sichtbar` (Browserfenster zeigen), `--ohne-messen`.

Zu den Messwerten: Die Bildzeit ist der Abstand zwischen zwei Bildern; das
Skript hebt dafür die Bindung an den Bildschirmtakt auf (von Hand im Browser
misst `?messen` höchstens dessen Takt, dann zählen CPU- und GPU-Zeit).
Zeichenaufrufe und Dreiecke sind über alle Durchgänge eines Bildes summiert
(Schatten, Spiegelung, Szene, Verdeckung), also ein Mehrfaches der Szene.
Ausgangsstand: [docs/messwerte/01-ausgang.json](docs/messwerte/01-ausgang.json),
![Vergleichskameras im Ausgangsstand](docs/vergleich/01-ausgang.jpg)

## Assets bauen

```bash
npm run assets
```

Baut alle Skripte unter `assets/` über den MCP-Server, schreibt die Modelle
nach `public/models/` und Vorschaubilder nach `previews/`.

## Blender-MCP-Server

`.mcp.json` trägt den Server `blender` ein; Claude Code bietet ihn beim Start
im Projektordner an. Werkzeuge:

| Werkzeug | Zweck |
| --- | --- |
| `list_assets` | Asset-Skripte auflisten |
| `build_asset` | Skript in leerer Szene ausführen und als `.glb` exportieren |
| `run_script` | Blender-Python in der aktuellen Szene ausführen |
| `scene_info` | Objekte, Materialien, Dreieckszahl |
| `render_preview` | Vorschaubild rendern und zurückgeben |
| `export_glb` | aktuelle Szene exportieren |
| `reset_scene` | Szene leeren |

`run_script` führt beliebigen Python-Code aus – den Server nur lokal und nur
mit vertrauenswürdigen Clients betreiben.

## Texturen

Die Modelle tragen nur Materialnamen und Farben. `src/world/materials.js` legt
über den Namen einen Texturensatz (Grundfarbe, Normalen, Rauheit) aus
`public/textures/` auf und altert Wände und Dächer im Shader (Spritzschmutz
am Sockel, Moos, Unterschiede je Haus). Die Größe steht in den Einstellungen
unter „Texturen“ (aus, 512, 1024, 2048).

Die Sätze entstehen mit `tools/texturen.py` aus ComfyUI (Z-Image Turbo, CHORD):

```
uv run --project tools python tools/texturen.py erzeugen ziegel --seeds 1 2 3
uv run --project tools python tools/texturen.py bogen ziegel      # Kandidaten gekachelt ansehen
uv run --project tools python tools/texturen.py karten ziegel 1   # Auswahl in Karten zerlegen
uv run --project tools python tools/texturen.py packen            # nach public/textures/
```

Einmalig `tools/comfy_nodes/coepenick_kachel.py` nach `ComfyUI/custom_nodes/`
kopieren und ComfyUI neu starten (Knoten für nahtlose Kacheln). Rohbilder
liegen in `assets/texturen/roh/` und kommen nicht ins Repository.
`node tools/schuss.mjs <ordner> <name>=<abfrage>` macht einzelne Bildschirmfotos.

## ComfyUI-MCP-Server

`.mcp.json` trägt auch den Server `comfyui` ein (`tools/comfy_mcp/server.py`).
Er spricht mit einem lokal laufenden ComfyUI über dessen HTTP-API
(`COMFYUI_URL`, sonst `http://127.0.0.1:8188`) und erzeugt darüber Texturen,
Symbole und Porträts. Werkzeuge:

| Werkzeug | Zweck |
| --- | --- |
| `system_info` | Version, Grafikkarte, freier VRAM, Warteschlange |
| `list_models` | Modelldateien eines Ordners (`checkpoints`, `diffusion_models`, …) |
| `search_nodes`, `node_info` | Knotenklassen finden und ihre Ein- und Ausgänge lesen |
| `queue_workflow` | Workflow im API-Format einreihen und auf das Ergebnis warten |
| `generate_image` | einfaches Text-zu-Bild mit einem Checkpoint |
| `job_status`, `interrupt` | Stand eines Auftrags, laufenden Auftrag abbrechen |
| `view_image` | Bild als verkleinerte Vorschau ansehen |
| `save_image` | Bild unverändert ins Projekt kopieren |

Prüfen der ganzen Kette (ComfyUI muss laufen):

```bash
uv run --project tools python tools/comfy_mcp/smoke_test.py
```

## Aufbau

```
assets/              Asset-Skripte (Blender-Python), Baukasten kit.py,
                     _fachwerk.py als gemeinsame Grundlage der Häuser
public/models/       erzeugte glTF-Modelle
src/main.js          Start, Hauptschleife, Nachbearbeitung
src/settings.ts      Einstellungen: Grundwerte, Grafikstufen, Prüfung, Speicher
src/sim/             Simulation ohne Three.js: Waren, Markt, Wegenetz,
                     Wachstum der Stadt, Zeitschritt, Spielstand – mit Tests
src/ui/              Oberfläche: Kopfbalken, Chronik, Fenster
src/world/           Gelände, Fluss, Himmel, Stadtplan, Stadt, Figuren,
                     Bildaufbau mit den Grafikeinstellungen (graphics.js)
src/messen.js        Messfahrt ?messen
tools/blender_mcp/   MCP-Server für Blender und End-to-End-Test
tools/comfy_mcp/     MCP-Server für ComfyUI und End-to-End-Test
tools/vergleich.mjs  Vergleichsbilder und Messwerte je Grafikstand
```
