# Coepenick – Projektplan

Eine Wirtschafts- und Lebenssimulation im mittelalterlichen Coepenick für den
Browser. Sie orientiert sich an den Mechaniken des Genres (Handwerksbetrieb,
Markt, Konkurrenz, Aufstieg einer Familie), ist aber ein eigenständiges Spiel
mit eigenen Namen, Texten, Grafiken und eigener Oberfläche.

## 1. Stand

Das technische Grundgerüst steht, der Tischler ist spielbar. Geprüft im
Browser (Bildschirmfotos aus der laufenden Szene, Oberfläche bedient, keine
Konsolenfehler) und mit automatischen Tests der Simulation:

| Baustein | Stand |
| --- | --- |
| Asset-Pipeline: Blender ohne Oberfläche hinter eigenem MCP-Server | läuft, 39 Modelle gebaut |
| Fluss: Spiegelung, Lichtbrechung, Tiefenfärbung, Strömung, Ufergischt | läuft |
| Tag-Nacht-Wechsel: Sonnen- und Mondbahn, Wolken, Dämmerung, Sterne | läuft |
| Stadt: Stadtplan aus Straßenzügen, 108 Häuser in sechs Arten mit je einer Spielart (Krüppelwalm, Zierfachwerk, Fensterläden, Vordach), Putz, Dach, Balken und Läden je Haus gefärbt | läuft |
| Rathaus, Markt mit Brunnen und Ständen, Steg mit Kähnen | läuft |
| Grün: Gärten mit Zäunen und Beeten, Anger, Uferbäume, Felder, Wald | läuft |
| Leben: Fensterlicht, Schornsteinrauch, Vogelschwärme | läuft |
| Tischlerei als erste Berufswerkstatt | läuft |
| Echtzeit mit Pause und drei Geschwindigkeiten, Tageslauf steuert die Arbeit | läuft |
| Stadtbewohner mit Tagesablauf, Händler an den Ständen | läuft |
| Wirtschaft des Tischlers: Aufträge, Lager, Gesinde, Markt mit Preisbildung | läuft |
| Karren, der auf Befehl Ware zum Markt fährt, verkauft und einkauft | läuft |
| Oberfläche in Holz und Pergament, Spielstand im Browser | läuft |
| Übersicht für Werkstatt und Fuhrwerk, Fahrweg der Fuhre auf der Karte, Kamera folgt dem Karren | läuft |
| Warnzeichen an stillstehenden Werkstätten; Gesinde steht nur mit Arbeit vor dem Haus | läuft |
| Ladebildschirm, Karte mit WASD und Pfeiltasten verschieben | läuft |
| Kamera kehrt beim Verlassen eines Gebäudes an die gemerkte Stelle zurück | läuft |
| Ausbau der Tischlerei: drei Stufen, neun Ausstattungen, 14 Waren, Baustelle mit Gerüst und Zimmerleuten | läuft |
| Warenwirtschaft: Lieferanten und Nachfrage der Stadt, Konkurrenz, Jahreszeiten, Marktereignisse, Preisverlauf | läuft |
| Laden mit Kundschaft, Kassenbuch, Nachtsprung, besser lesbare Oberfläche | läuft |
| Einstellungen (Zeit beim Laden, Nachtsprung, Turmuhr, Kamera, Grafik, Leisten), dauerhaft im Browser | läuft |
| Grafikstufen bis ultra: MSAA/SMAA/FXAA, Supersampling, Schattenkarte bis 8192, GTAO, Bloom, filmische Farbgebung, Wasserspiegelung | läuft |
| Rathaus nach dem Köpenicker Vorbild mit Turmuhr; Ämter von Brunnenmeister bis Bürgermeister, Wahlen im Rat, Gunst, Beschlüsse, Stadtkasse, Anklagen, Ruin der Konkurrenz | läuft |
| Wachstum der Stadt: Wohlstand, Zuzug, 36 Bauplätze an der Neuen Gasse und in Baulücken, Baustellen mit Gerüst und Zimmerleuten, Bauholz vom Markt, Einwohner heben Nachfrage, Kundschaft und Stadtkasse | läuft |
| Texturen, Ton, weitere Berufe, Konkurrenzfamilien | offen, Plan für Texturen und Grafik in [docs/GRAFIKPLAN.md](docs/GRAFIKPLAN.md) |

![Stadt am Vormittag](docs/stadt.jpg)
![Fluss am Abend](docs/fluss-abend.jpg)
![Uferzeile bei Nacht](docs/nacht.jpg)
![Tischlerei](docs/tischlerei.jpg)
![Oberfläche mit Auftragsbuch](docs/oberflaeche.jpg)
![Der Knecht bringt Ware zum Markt](docs/karrenfahrt.jpg)
![Fahrweg der Fuhre und Übersicht](docs/fahrweg.jpg)
![Die Werkstatt im Ausbau zur Tischlerei](docs/ausbau-geruest.jpg)
![Meisterschreinerei mit dem Reiter Ausbau](docs/ausbau.jpg)
![Markt mit Preisverlauf, Angebot und Nachfrage](docs/markt.jpg)
![Rathaus am Markt mit dem Reiter Dein Amt](docs/rathaus.jpg)
![Grafikstufe ultra am Abend](docs/grafik-ultra.jpg)
![Die Neue Gasse nach zwei Wochen Zuzug, rechts eine Baustelle](docs/wachstum.jpg)

Was noch nicht gemessen ist: die Bildrate auf echter Hardware. Geprüft wurde
mit einem Software-Renderer ohne Grafikkarte; auf der 4090 ist reichlich
Reserve zu erwarten, auf schwächeren Rechnern hilft `?q=niedrig`.

Einschränkungen, die den Plan beeinflussen:

- **Bild-KI läuft nur auf dem Rechner zu Hause** (4090, ComfyUI mit
  MCP-Server). Bis dahin tragen die Modelle flache Materialfarben. Was dort
  entstehen soll, steht in Abschnitt 3.3.
- **Figuren sind bewusst einfach.** Bürger, Bürgerin und Gesinde bestehen aus
  wenigen Quadern; Gehen und Arbeiten bewegt der Shader (Beine und Arme
  schwingen um Hüfte und Schulter). Das trägt aus der Stadtansicht, aus der
  Nähe sieht man die Grenzen. Feinere Figuren mit Skelett – etwa über ein
  lokales Bild-zu-3D-Modell auf der 4090 – bleiben ein eigener Versuch.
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

- Echtzeit mit Pause und drei Geschwindigkeiten (einfach, dreifach,
  zehnfach). Bei einfacher Geschwindigkeit dauert eine Spielstunde 30
  Sekunden, ein Tag zwölf Minuten.
- Der Tageslauf bestimmt das Leben: Gearbeitet wird von 6 bis 12 und von 13
  bis 18 Uhr, der Markt hat von 6 bis 19 Uhr geöffnet, um 18 Uhr wird der Lohn
  gezahlt, um 21 Uhr folgt die Tagesbilanz. Nachts schläft die Stadt.
- Freie Stadtkamera (drehen, schieben, zoomen). Ein Klick auf Werkstatt oder
  Markt – oder auf das Schild darüber – öffnet das Fenster.
- Werkstatt: Das Auftragsbuch wird von oben nach unten abgearbeitet; jeder
  nimmt den ersten Auftrag, für den Material und Lagerplatz da sind. Gesellen
  beherrschen alles, Lehrlinge sind langsamer und bauen keine Truhen und
  Schränke. Bis zu vier Leute finden Arbeitsplätze.
- Handel läuft nur über den Karren: Der Knecht lädt auf, fährt zum Markt,
  verkauft, kauft die Einkaufsliste und bringt sie heim. Ein Befehl in der
  Nacht wird am Morgen ausgeführt; auf Wunsch wiederholt er sich täglich.
- Später: eine Familie mit Vermögen und Ruf, Ziel im ersten Umfang Vermögen
  und Ansehen gegen drei Konkurrenzfamilien.

### Markt

Jede Ware hat einen Grundpreis und einen Vorrat am Markt. Der Preis folgt
dem Vorrat, gemessen an dem, was die Stadt gerade braucht; jedes verkaufte
Stück drückt den Erlös für das nächste. Den Vorrat bewegen Warenströme
(`src/sim/economy.ts`):

- **Lieferanten** bringen über den Markttag Ware: Flößer von der Dahme
  (Kiefernholz), Holzhauer der Köpenicker Heide (Eichenholz), Schmiede am
  Kietz (Beschläge), Sägemühle an der Wuhle (Bretter, Bohlen), fahrende
  Händler und als Konkurrent Meister Wolters Tischlerei. Sie passen ihre
  Menge täglich an den Preis an (gut ein Siebtel der Lücke je Tag) – lohnt es
  sich nicht, ziehen sie sich zurück, und die Chronik meldet es.
- **Nachfrage** der Bürger je Ware und Tag; bei hohem Preis kaufen sie
  weniger. Waren, die außer dir kaum jemand fertigt (Lehnstuhl,
  Kunstkästchen, Schrank, Chorgestühl), werden ohne dich teuer.
- **Jahreszeiten:** Brennholz im Winter, zugefrorene Flüsse im
  Januar/Februar, Holzeinschlag im Winter, Bauzeit im Sommer, Hochzeiten im
  Herbst, Geschenke vor dem Christfest.
- **Ereignisse** (zufällig, höchstens zwei zugleich, jedes frühestens nach
  20 Tagen wieder): Hochwasser, Brand in der Vorstadt, Ratshochzeit,
  Jahrmarkt, Händlerzüge, kranker Schmied, Auftrag der Burg an den
  Konkurrenten, ein Kloster, das Chorgestühl sucht.

Der Kurs jeder Ware wird zum Marktschluss in einen Verlauf von 30 Tagen
geschrieben; der Marktbericht am Morgen nennt die stärksten Bewegungen.
Noch nicht umgesetzt: dass die sichtbaren Bürger selbst einkaufen und dass
Lieferungen in der Stadt zu sehen sind.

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

- **Three.js + Vite**, lokal gestartet mit `npm run dev`. Simulation und
  Oberfläche sind in TypeScript geschrieben.
- **Darstellung** (`src/world/`): eigener Wasser-Shader, Himmel mit
  Tageslauf, HDR mit Bloom und Tonemapping, Schatten, Instanzen für Häuser
  und Bewuchs.
- **Stadtplan als Daten** (`src/world/layout.js`): Straßen, Grundstücke und
  Werkstätten entstehen aus einer Beschreibung. Die Simulation greift auf
  dieselbe Gebäudeliste zu.
- **Simulation getrennt von der Darstellung:** `src/sim/` rechnet in festen
  Schritten von zehn Spielsekunden mit festem Zufalls-Startwert und kennt kein
  Three.js. Die Darstellung blendet zwischen zwei Schritten über. Dadurch
  lässt sich die Wirtschaft automatisch testen (`npm test`, Vitest) und
  ausbalancieren.
- **Wegenetz** (`src/sim/nav.ts`): Knoten entlang der Gassen, Raster auf dem
  Markt, Haustüren, Plätze an Ständen und Brunnen, Wege im Hof der Werkstatt;
  kürzeste Wege per A*.
- **Figuren** (`src/world/agents.js`): zwei Modelle als Instanzen, Kleidung je
  Figur gefärbt, Geh- und Arbeitsbewegung im Shader.
- **Oberfläche** (`src/ui/`): HTML über der Szene, Schriften lokal
  eingebunden (IM Fell English, Pirata One), Bildzeichen als SVG.
- Spielstand als JSON im Browser-Speicher (`localStorage`), gesichert zu
  jeder vollen Spielstunde. Noch offen: Export als Datei.
- Leistung: Gebäude je Material zu einem Netz verschmolzen, Wiederholungen
  als Instanzen.

### 3.2 Asset-Pipeline über MCP-Server

| Aufgabe | MCP-Server | Stand |
| --- | --- | --- |
| 3D-Modelle, Vorschau, glTF-Export | `blender` (eigener Server, in `.mcp.json` eingetragen) | läuft |
| Sichtprüfung im Browser | Playwright (Bildschirmfotos der laufenden Szene) | läuft |
| Texturen, Symbole, Porträts | `comfyui` (eigener Server, in `.mcp.json` eingetragen) gegen ComfyUI auf dem Rechner zu Hause (4090) | läuft |
| Geräusche und Musik | lokales Audiomodell | später, noch nicht geprüft |

Arbeitsweise für jedes Modell: Skript unter `assets/` schreiben → `build_asset`
→ `render_preview` ansehen → verbessern → Export landet in `public/models/`.
Der Baukasten `assets/kit.py` hält Maßstab, Ausrichtung und Stil einheitlich.

### 3.3 Arbeit für den Rechner zu Hause (ComfyUI)

Der ausführliche Plan – Texturen, Vegetation, Licht, Leistung, in Schritten
mit Umfang und Prüfung – steht in [docs/GRAFIKPLAN.md](docs/GRAFIKPLAN.md).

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
Scheune und je eine Spielart davon (Giebelhaus, Kaufmannshaus, Traufenhaus B,
Handwerkerhaus B, Kate B, Scheune B), Baugerüst für die Bauplätze, Rathaus, Tischlerei, Marktstand, Brunnen, Steg, Kahn, Karren,
Laubbaum, Kiefer, Busch, Bürger, Bürgerin.

Noch zu bauen:

- Werkstätten: Steinmetzhütte, Weberei, Unterschlupf des Diebes
- Stadt: Kirche, Burg, Stadttor mit Mauerstück, Brücke, Pranger
- Markt: Fässer, Kisten, Stoffballen, Steinblöcke
- Figuren: Wache, Dieb, Kinder; eigene Kleidung je Beruf

## 4. Meilensteine

| Nr. | Inhalt | Stand |
| --- | --- | --- |
| 0 | Asset-Pipeline über MCP | erledigt |
| 1 | Stadtbild: Fluss, Tageslauf, Stadtplan, Rathaus, Grün, Tischlerei | erledigt |
| 2 | Wirtschaftskern: Waren, Rezepte, Markt mit Preisbildung, Tischler spielbar mit Gesinde und Karren, Stadtbewohner, Oberfläche, Spielstand | erledigt |
| 3 | Steinmetz und Weber mit eigenen Werkstätten, Wahl des Berufs, Ausbau von Werkstatt und Lager | als Nächstes |
| 4 | Dieb, Stadtwache, Strafen, Wächter | offen |
| 5 | Konkurrenzfamilien, Ruf, Ereignisse über den Markt hinaus | offen |
| 6 | Feinschliff: Texturen aus ComfyUI, restliche Modelle, Ton, Balance | offen, Texturen sobald der Rechner zu Hause erreichbar ist |

## 5. Entscheidungen

Getroffen:

- **Stil:** grafisch anspruchsvoll – aufwendiges Wasser, Himmel und Licht,
  Texturen aus ComfyUI statt flacher Farben.
- **Vorbild:** Mechaniken des Genres, aber eigene Namen, Texte, Grafik und
  Oberfläche.
- **Zeit:** Echtzeit mit Pause und mehreren Geschwindigkeiten; der Tageslauf
  bestimmt, wann gearbeitet und gehandelt wird.
- **Handel:** Ware bewegt sich sichtbar – nur der Karren bringt sie zum Markt.

Offen (Empfehlung zuerst; ohne Einspruch wird so gebaut):

1. **Balance:** Die Zahlen (Preise, Löhne, Arbeitszeiten je Stück) sind ein
   erster Wurf, im Test trägt sich die Werkstatt knapp. Feinschliff nach den
   ersten gespielten Tagen.
2. **Nächster Beruf:** zuerst der Steinmetz (schwere Ware, wenige teure
   Stücke), dann der Weber.
