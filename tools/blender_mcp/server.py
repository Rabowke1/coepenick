"""Coepenick Blender-MCP-Server.

Headless-Blender (bpy als Python-Modul) hinter dem Model Context Protocol.
Ein KI-Agent modelliert darüber Assets per Skript, rendert Vorschauen und
exportiert glTF-Binärdateien (.glb) für das Three.js-Spiel.

Start (stdio):  uv run --project tools python tools/blender_mcp/server.py
"""

from __future__ import annotations

import contextlib
import functools
import io
import json
import os
import sys
import tempfile
import traceback
from pathlib import Path

# Blender schreibt auf C-Ebene nach fd 1. Das würde den MCP-stdio-Kanal
# zerstören – deshalb fd 1 auf stderr umbiegen und den echten stdout nur
# noch dem MCP-Transport geben. Muss vor `import bpy` passieren.
_mcp_out = os.dup(1)
os.dup2(2, 1)
sys.stdout = os.fdopen(_mcp_out, "w", buffering=1, encoding="utf-8")

import bpy  # noqa: E402
from mcp.server.mcpserver import Image, MCPServer  # noqa: E402
from mcp.server.mcpserver.exceptions import ToolError  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
ASSET_SRC = ROOT / "assets"
MODEL_OUT = ROOT / "public" / "models"

sys.path.insert(0, str(ASSET_SRC))
sys.path.insert(1, str(ASSET_SRC / "buildings"))  # für _fachwerk
import kit  # noqa: E402  (assets/kit.py)

mcp = MCPServer("coepenick-blender")


def blender_tool(fn):
    """Registriert `fn` als MCP-Tool.

    Das SDK führt synchrone Tools in einem Worker-Thread aus, bpy darf aber nur
    im Hauptthread laufen – deshalb als Coroutine verpackt (blockiert bewusst
    die Event-Loop, es gibt nur einen Client). Fehler gehen mit Text an den Agenten.
    """

    @functools.wraps(fn)
    async def wrapper(*args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except Exception as exc:
            raise ToolError(str(exc)) from exc

    return mcp.tool()(wrapper)


def _run(code: str, filename: str) -> str:
    """Führt Python-Code mit bpy/kit im Namensraum aus, fängt print() ab."""
    out = io.StringIO()
    with contextlib.redirect_stdout(out):
        try:
            exec(compile(code, filename, "exec"), {"bpy": bpy, "kit": kit, "__name__": "__asset__"})
        except Exception:
            out.write(traceback.format_exc())
            raise RuntimeError(out.getvalue()) from None
    return out.getvalue()


def _asset_path(name: str) -> Path:
    path = (ASSET_SRC / f"{name}.py").resolve()
    if not path.is_relative_to(ASSET_SRC) or not path.is_file():
        raise ValueError(f"Unbekanntes Asset: {name}")
    return path


def _export(name: str) -> dict:
    target = (MODEL_OUT / f"{name}.glb").resolve()
    if not target.is_relative_to(MODEL_OUT):
        raise ValueError(f"Ungültiger Asset-Name: {name}")
    target.parent.mkdir(parents=True, exist_ok=True)
    stats = kit.scene_stats()
    with contextlib.redirect_stdout(io.StringIO()):
        kit.select_meshes()
        bpy.ops.export_scene.gltf(
            filepath=str(target),
            export_format="GLB",
            use_selection=True,
            export_apply=True,
            export_yup=True,
        )
    return {
        "file": str(target.relative_to(ROOT)),
        "bytes": target.stat().st_size,
        **stats,
    }


@blender_tool
def list_assets() -> str:
    """Listet alle Asset-Skripte unter assets/ (ohne kit.py und _hilfsmodule)."""
    names = sorted(
        str(p.relative_to(ASSET_SRC).with_suffix(""))
        for p in ASSET_SRC.rglob("*.py")
        if p.name != "kit.py" and not p.name.startswith("_")
    )
    return json.dumps(names)


@blender_tool
def build_asset(name: str) -> str:
    """Baut ein Asset aus assets/<name>.py in leerer Szene und exportiert
    es nach public/models/<name>.glb. Gibt Statistik (Dreiecke, Größe) zurück."""
    path = _asset_path(name)
    kit.reset_scene()
    log = _run(path.read_text(encoding="utf-8"), str(path))
    # Figuren und Bewuchs brauchen keinen Kanal für eingebackene Verdeckung
    kit.join_all(Path(name).name, verdeckung=Path(name).parts[0] not in ("figures", "nature"))
    result = _export(name)
    if log:
        result["log"] = log
    return json.dumps(result)


@blender_tool
def reset_scene() -> str:
    """Leert die Blender-Szene (Objekte, Meshes, Materialien)."""
    kit.reset_scene()
    return "ok"


@blender_tool
def run_script(code: str) -> str:
    """Führt Blender-Python in der aktuellen Szene aus. `bpy` und `kit`
    sind vorhanden. Gibt die print()-Ausgabe zurück. Für iteratives Modellieren."""
    return _run(code, "<mcp>") or "ok"


@blender_tool
def scene_info() -> str:
    """Objekte, Materialien und Dreieckszahl der aktuellen Szene."""
    return json.dumps(kit.scene_stats(detail=True))


@blender_tool
def export_glb(name: str) -> str:
    """Exportiert die aktuelle Szene nach public/models/<name>.glb."""
    return json.dumps(_export(name))


@blender_tool
def render_preview(width: int = 640, height: int = 480, samples: int = 24) -> Image:
    """Rendert die aktuelle Szene (Cycles/CPU, automatische Kamera und Sonne)
    und gibt ein PNG zurück – zur visuellen Kontrolle durch den Agenten."""
    with tempfile.TemporaryDirectory() as tmp:
        target = Path(tmp) / "preview.png"
        with contextlib.redirect_stdout(io.StringIO()):
            kit.render_preview(str(target), width, height, samples)
        return Image(data=target.read_bytes(), format="png")


if __name__ == "__main__":
    mcp.run()
