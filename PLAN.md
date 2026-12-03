# Coepenick – Projektplan

Eine Wirtschafts- und Lebenssimulation im mittelalterlichen Coepenick für den
Browser. Sie orientiert sich an den Mechaniken des Genres (Handwerksbetrieb,
Markt, Konkurrenz, Aufstieg einer Familie), ist aber ein eigenständiges Spiel
mit eigenen Namen, Texten, Grafiken und eigener Oberfläche.

## 1. Stand

Das technische Grundgerüst steht und ist im Browser geprüft (Bildschirmfotos
aus der laufenden Szene, keine Konsolenfehler):

| Baustein | Stand |
| --- | --- |
| Asset-Pipeline: Blender ohne Oberfläche hinter eigenem MCP-Server | läuft, 15 Modelle gebaut |
| Fluss: Spiegelung, Lichtbrechung, Tiefenfärbung, Strömung, Ufergischt | läuft |
| Tag-Nacht-Wechsel: Sonnen- und Mondbahn, Wolken, Dämmerung, Sterne | läuft |
| Stadt: Stadtplan aus Straßenzügen, rund 90 Häuser in sechs Varianten | läuft |
| Rathaus, Markt mit Brunnen und Ständen, Steg mit Kähnen | läuft |
| Grün: Gärten mit Zäunen und Beeten, Anger, Uferbäume, Felder, Wald | läuft |
| Leben: Fensterlicht, Schornsteinrauch, Vogelschwärme | läuft |
| Tischlerei als erste Berufswerkstatt | läuft |
| Texturen, Figuren, Ton, Spiellogik | offen |

![Stadt am Vormittag](docs/stadt.jpg)
![Fluss am Abend](docs/fluss-abend.jpg)
![Uferzeile bei Nacht](docs/nacht.jpg)
![Tischlerei](docs/tischlerei.jpg)

Was noch nicht gemessen ist: die Bildrate auf echter Hardware. Geprüft wurde
mit einem Software-Renderer ohne Grafikkarte; auf der 4090 ist reichlich
Reserve zu erwarten, auf schwächeren Rechnern hilft `?q=niedrig`.

Einschränkungen, die den Plan beeinflussen:

- **Bild-KI läuft nur auf dem Rechner zu Hause** (4090, ComfyUI mit
  MCP-Server). Bis dahin tragen die Modelle flache Materialfarben. Was dort
  entstehen soll, steht in Abschnitt 3.3.
- **Figuren mit Animation sind der schwierigste Teil.** Gebäude und Requisiten
  lassen sich sehr gut per Skript bauen; Menschen mit Skelett und Bewegungen
  gehen so nur in einfacher Form. Mit der 4090 kommt zusätzlich ein lokales
  Bild-zu-3D-Modell in Frage. Das ist das größte Qualitätsrisiko und wird
  deshalb früh als eigener Versuch angesetzt (Meilenstein 3).
- **Der fertige Blender-MCP aus der Community** (Add-on mit Socket) setzt ein
  geöffnetes Blender-Fenster voraus. Er eignet sich zum Zuschauen am eigenen
  Rechner, aber nicht für reproduzierbare Builds. Deshalb der eigene Server:
  Jedes Asset ist ein Skript im Repository und lässt sich jederzeit neu bauen.

## 2. Spielkonzept für den Start

### Schauplatz

Coepenick um 1400: die Altstadtinsel am Zusammenfluss von Dahme und Spree,
daneben die Schlossinsel mit der Burg und der Kietz als Fischersiedlung.
Historische Details (Jahreszahlen, Namen) werden vor der Verwendung geprüft.

Die Startkarte: Markt mit Rathaus, Brunnen und Ständen, rund 90 Häuser an
acht Gassen, Gärten, Anger, Steg mit Kähnen, Felder und Wald. Noch geplant:
Kirche, Stadttor, Brücke, Burg im Hintergrund.

### Spielablauf

- Echtzeit mit Pause und drei Geschwindigkeiten; ein Tag dauert etwa fünf
  Minuten, am Tagesende folgt die Abrechnung.
- Freie Stadtkamera (drehen, schieben, zoomen). Ein Klick auf ein Gebäude
  öffnet dessen Fenster.
- Du führst eine Familie mit Vermögen, Ruf und einer Werkstatt deines Berufs.
  Ziel im ersten Umfang: Vermögen und Ansehen gegen drei Konkurrenzfamilien.

### Markt

Jede Ware hat einen Grundpreis und einen Lagerbestand am Markt. Der Preis
steigt bei Knappheit und fällt bei Überangebot. Bürger verbrauchen Waren,
Händler bringen Rohstoffe – so entsteht Nachfrage ohne Zutun des Spielers.

### Die vier Berufe

| Beruf | Gebäude | Rohstoffe | Erzeugnisse / Tätigkeiten |
| --- | --- | --- | --- |
| Steinmetz | Steinmetzhütte | Feldstein, Kalkstein | Mauerstein, Mühlstein, Grabplatte, Steinfigur |
| Tischler | Tischlerei | Kiefern- und Eichenholz | Bretter, Schemel, Truhe, Schrank |
| Weber | Weberei | Flachs, Wolle | Garn, Leinen, Wolltuch, Gewand |
| Dieb | Unterschlupf im Kietz | – | Taschendiebstahl am Markt, Einbruch in Lager, Verkauf an den Hehler |

Der Dieb produziert nichts, sondern lebt von den anderen: Beute bringt Geld,
erhöht aber das Risiko, von der Stadtwache gefasst zu werden (Geldstrafe,
Pranger, Kerker, Rufverlust). Handwerker können im Gegenzug Wächter anstellen.
Das verbindet alle vier Berufe zu einem gemeinsamen Kreislauf.

## 3. Technik

### 3.1 Spiel

- **Three.js + Vite**, lokal gestartet mit `npm run dev`. Die Spiellogik wird
  in TypeScript geschrieben.
- **Darstellung** (`src/world/`): eigener Wasser-Shader, Himmel mit
  Tageslauf, HDR mit Bloom und Tonemapping, Schatten, Instanzen für Häuser
  und Bewuchs.
- **Stadtplan als Daten** (`src/world/layout.js`): Straßen, Grundstücke und
  Werkstätten entstehen aus einer Beschreibung. Die Simulation greift auf
  dieselbe Gebäudeliste zu.
- **Simulation getrennt von der Darstellung:** `src/sim/` rechnet in festen
  Zeitschritten mit festem Zufalls-Startwert und kennt kein Three.js. Dadurch
  lässt sich die Wirtschaft automatisch testen (Vitest) und ausbalancieren.
- `src/ui/` für Fenster als HTML über der Szene, `src/data/` für Waren,
  Rezepte und Gebäude als Datendateien.
- Spielstände im Browser-Speicher (IndexedDB), Export als Datei.
- Leistung: Gebäude je Material zu einem Netz verschmolzen, Wiederholungen
  als Instanzen.

### 3.2 Asset-Pipeline über MCP-Server

| Aufgabe | MCP-Server | Stand |
| --- | --- | --- |
| 3D-Modelle, Vorschau, glTF-Export | `blender` (eigener Server, in `.mcp.json` eingetragen) | läuft |
| Sichtprüfung im Browser | Playwright (Bildschirmfotos der laufenden Szene) | läuft |
| Texturen, Symbole, Porträts | ComfyUI-MCP auf dem Rechner zu Hause (4090) | vorhanden, noch nicht angebunden |
| Geräusche und Musik | lokales Audiomodell | später, noch nicht geprüft |

Arbeitsweise für jedes Modell: Skript unter `assets/` schreiben → `build_asset`
→ `render_preview` ansehen → verbessern → Export landet in `public/models/`.
Der Baukasten `assets/kit.py` hält Maßstab, Ausrichtung und Stil einheitlich.

### 3.3 Arbeit für den Rechner zu Hause (ComfyUI)

Zwei Wege, die Sitzung dorthin zu bringen: Claude Code lokal im Projektordner
starten (Blender- und ComfyUI-MCP sind dann beide erreichbar) oder diese
Cloud-Sitzung über Remote Control mit dem Rechner verbinden.

Zu erzeugen, jeweils kachelbar mit Farb-, Normalen- und Rauheitskarte:

- Wände: Kalkputz, Backstein, Feldstein, Bretterschalung, Fachwerkbalken
- Dächer: Biberschwanzziegel, Stroh, Holzschindel, Schiefer
- Boden: Wiese, Trampelpfad, Kopfsteinpflaster, Ufersand, Ackerfurchen
- Natur: Rinde, Laub und Nadeln als Blattkarten für dichtere Baumkronen
- Oberfläche: Warensymbole, Porträts, Zunftzeichen, Pergament für Fenster

Die Modelle bekommen dafür UV-Koordinaten im Baukasten (`assets/kit.py`).

### 3.4 Modelle

Vorhanden: Fachwerkhaus, Bürgerhaus, Traufenhaus, Handwerkerhaus, Kate,
Scheune, Rathaus, Tischlerei, Marktstand, Brunnen, Steg, Kahn, Laubbaum,
Kiefer, Busch.

Noch zu bauen:

- Werkstätten: Steinmetzhütte, Weberei, Unterschlupf des Diebes
- Stadt: Kirche, Burg, Stadttor mit Mauerstück, Brücke, Pranger
- Markt: Karren, Fässer, Kisten, Stoffballen, Steinblöcke
- Figuren: Bürgerin, Bürger, Handwerker, Wache, Dieb (Stehen, Gehen, Arbeiten)

## 4. Meilensteine

| Nr. | Inhalt | Stand |
| --- | --- | --- |
| 0 | Asset-Pipeline über MCP | erledigt |
| 1 | Stadtbild: Fluss, Tageslauf, Stadtplan, Rathaus, Grün, Tischlerei | erledigt |
| 2 | Wirtschaftskern: Waren, Rezepte, Markt mit Preisbildung, Tischler spielbar, Fenster, Spielstand | als Nächstes |
| 3 | Steinmetz und Weber mit eigenen Werkstätten, Angestellte, Rohstoffhandel, erste Figuren | offen |
| 4 | Dieb, Stadtwache, Strafen, Wächter | offen |
| 5 | Konkurrenzfamilien, Ruf, Ereignisse (Markttag, Feuer, Hochwasser) | offen |
| 6 | Feinschliff: Texturen aus ComfyUI, restliche Modelle, Ton, Balance | offen, Texturen sobald der Rechner zu Hause erreichbar ist |

## 5. Entscheidungen

Getroffen:

- **Stil:** grafisch anspruchsvoll – aufwendiges Wasser, Himmel und Licht,
  Texturen aus ComfyUI statt flacher Farben.
- **Vorbild:** Mechaniken des Genres, aber eigene Namen, Texte, Grafik und
  Oberfläche.

Offen (Empfehlung zuerst; ohne Einspruch wird so gebaut):

1. **Zeit:** Echtzeit mit Pause und drei Geschwindigkeiten – oder rundenweise
   Tage mit Abrechnung dazwischen.
2. **Umfang des Wirtschaftskerns:** zuerst nur der Tischler mit Einkauf,
   Fertigung und Verkauf am Markt; Angestellte und Konkurrenz danach.
