# Coepenick

Wirtschaftssimulation im mittelalterlichen Coepenick für den Browser, gebaut mit
Three.js. Alle Assets entstehen lokal per Skript in Blender, gesteuert über
einen MCP-Server. Plan und Stand: [PLAN.md](PLAN.md).

![Technik-Demo](docs/technik-demo.jpg)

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

## Aufbau

```
assets/              Asset-Skripte (Blender-Python) und Baukasten kit.py
public/models/       erzeugte glTF-Modelle
src/                 Spiel (Three.js)
tools/blender_mcp/   MCP-Server und End-to-End-Test
```
