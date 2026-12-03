# Coepenick – Projektplan

Eine Wirtschafts- und Lebenssimulation im mittelalterlichen Coepenick für den
Browser. Sie orientiert sich an den Mechaniken des Genres (Handwerksbetrieb,
Markt, Konkurrenz, Aufstieg einer Familie), ist aber ein eigenständiges Spiel
mit eigenen Namen, Texten, Grafiken und eigener Oberfläche.

## 1. Machbarkeit – Ergebnis der Prüfung

**Ja, umsetzbar.** Die gesamte Kette wurde in diesem Repository praktisch
getestet, nicht nur theoretisch bewertet:

| Schritt | Ergebnis |
| --- | --- |
| Blender ohne Oberfläche installieren (`bpy` 5.3 als Python-Modul) | läuft |
| Eigener MCP-Server steuert Blender (`tools/blender_mcp/server.py`) | läuft, 7 Werkzeuge |
| Asset per Skript modellieren (`assets/buildings/fachwerkhaus.py`) | 1 268 Dreiecke, 6 Materialien |
| Export als glTF-Binärdatei (`public/models/…glb`) | 94 kB |
| Vorschaubild über MCP rendern (Cycles, CPU) | ca. 4 s für 640 × 480 |
| Laden in Three.js, Schatten, Kamera (`src/main.js`) | läuft ohne Konsolenfehler |

![Technik-Demo](docs/technik-demo.jpg)

Einschränkungen, die den Plan beeinflussen:

- **Bild-KI braucht eine Grafikkarte.** In der Cloud-Sitzung gibt es keine GPU
  und keinen Zugriff auf Modell-Downloads. Texturen, Symbole und Porträts aus
  einem Bildgenerator müssen daher auf deinem Rechner entstehen (siehe 3.2).
  Bis dahin: flache Materialfarben und prozedurale Texturen aus Blender.
- **Figuren mit Animation sind der schwierigste Teil.** Gebäude und Requisiten
  lassen sich sehr gut per Skript bauen; Menschen mit Skelett und Bewegungen
  gehen nur in bewusst einfacher Low-Poly-Form. Das ist das größte
  Qualitätsrisiko und kommt deshalb früh als eigener Versuch (Meilenstein 3).
- **Der fertige Blender-MCP aus der Community** (Add-on mit Socket) setzt ein
  geöffnetes Blender-Fenster voraus. Er eignet sich zum Zuschauen am eigenen
  Rechner, aber nicht für reproduzierbare Builds. Deshalb der eigene Server:
  Jedes Asset ist ein Skript im Repository und lässt sich jederzeit neu bauen.

## 2. Spielkonzept für den Start

### Schauplatz

Coepenick um 1400: die Altstadtinsel am Zusammenfluss von Dahme und Spree,
daneben die Schlossinsel mit der Burg und der Kietz als Fischersiedlung.
Historische Details (Jahreszahlen, Namen) werden vor der Verwendung geprüft.

Die Startkarte ist klein: Marktplatz mit Rathaus und Kirche, etwa 20 Wohn- und
Werkstatthäuser, ein Stadttor, eine Brücke, das Ufer mit Kähnen, im Hintergrund
die Burg.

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

- **Three.js + Vite**, lokal gestartet mit `npm run dev`. Ab Meilenstein 1
  TypeScript.
- **Simulation getrennt von der Darstellung:** `src/sim/` rechnet in festen
  Zeitschritten mit festem Zufalls-Startwert und kennt kein Three.js. Dadurch
  lässt sich die Wirtschaft automatisch testen (Vitest) und ausbalancieren.
- `src/render/` für die 3D-Szene, `src/ui/` für Fenster als HTML über der
  Szene, `src/data/` für Waren, Rezepte und Gebäude als Datendateien.
- Spielstände im Browser-Speicher (IndexedDB), Export als Datei.
- Leistung: Gebäude je Material zu einem Netz verschmolzen, Wiederholungen
  als Instanzen.

### 3.2 Asset-Pipeline über MCP-Server

| Aufgabe | MCP-Server | Stand |
| --- | --- | --- |
| 3D-Modelle, Vorschau, glTF-Export | `blender` (eigener Server, in `.mcp.json` eingetragen) | läuft |
| Sichtprüfung im Browser | Playwright (Bildschirmfotos der laufenden Szene) | läuft |
| Texturen, Symbole, Porträts | ComfyUI-MCP auf deinem Rechner mit GPU | offen, braucht deine Hardware |
| Geräusche und Musik | lokales Audiomodell | später, noch nicht geprüft |

Arbeitsweise für jedes Modell: Skript unter `assets/` schreiben → `build_asset`
→ `render_preview` ansehen → verbessern → Export landet in `public/models/`.
Der Baukasten `assets/kit.py` hält Maßstab, Ausrichtung und Stil einheitlich.

### 3.3 Benötigte Modelle für den ersten Umfang (ca. 30)

- Wohnhäuser: Fachwerkhaus in drei Varianten (eine vorhanden)
- Werkstätten: Steinmetzhütte, Tischlerei, Weberei, Unterschlupf
- Stadt: Rathaus, Kirche, Burg, Stadttor mit Mauerstück, Brücke, Brunnen, Pranger
- Markt: vier Stände, Karren, Fässer, Kisten, Stoffballen, Steinblöcke, Holzstapel
- Umgebung: Bäume, Zäune, Kähne, Steg
- Figuren: Bürgerin, Bürger, Handwerker, Wache, Dieb (Stehen, Gehen, Arbeiten)

## 4. Meilensteine

| Nr. | Inhalt | Ergebnis |
| --- | --- | --- |
| 0 | Pipeline und Technik-Demo | **erledigt** |
| 1 | Stadt als Rohbau: Karte aus Daten, Kamera, anklickbare Gebäude, Tageszeit | begehbare Stadt aus Platzhaltern |
| 2 | Wirtschaftskern: Waren, Rezepte, Markt, Tischler spielbar, Fenster, Spielstand | erstes spielbares Stück |
| 3 | Steinmetz und Weber, Angestellte, Rohstoffhandel, erste Figuren auf den Straßen | drei Handwerke, Figuren-Versuch |
| 4 | Dieb, Stadtwache, Strafen, Wächter | alle vier Berufe |
| 5 | Konkurrenzfamilien, Ruf, Ereignisse (Markttag, Feuer, Hochwasser) | vollständige Partie |
| 6 | Feinschliff: Texturen, restliche Modelle, Ton, Balance | vorzeigbare erste Fassung |

## 5. Offene Entscheidungen

Empfehlung jeweils zuerst; ohne Einspruch wird so gebaut.

1. **Stil:** Low-Poly mit flachen Farben, Texturen später – oder von Anfang an
   texturiert (setzt den Bildgenerator auf deinem Rechner voraus).
2. **Zeit:** Echtzeit mit Pause – oder rundenweise Tage.
3. **Wo entstehen die Assets:** Modelle in der Cloud-Sitzung und lokal
   gleichermaßen; Bild-KI nur lokal bei dir. Dafür wäre wichtig zu wissen,
   welche Grafikkarte du hast.
