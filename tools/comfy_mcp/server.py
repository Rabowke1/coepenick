"""Coepenick ComfyUI-MCP-Server.

Dünne Schicht über der HTTP-API eines lokal laufenden ComfyUI. Ein KI-Agent
reiht darüber Workflows ein, wartet auf das Ergebnis, sieht sich Bilder an und
legt sie im Projekt ab (Texturen, Symbole, Porträts).

Start (stdio):  uv run --project tools python tools/comfy_mcp/server.py
Adresse:        Umgebungsvariable COMFYUI_URL, sonst http://127.0.0.1:8188
"""

from __future__ import annotations

import functools
import json
import os
import random
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

from mcp.server.mcpserver import Image, MCPServer
from mcp.server.mcpserver.exceptions import ToolError

ROOT = Path(__file__).resolve().parents[2]
BASE = os.environ.get("COMFYUI_URL", "http://127.0.0.1:8188").rstrip("/")
CLIENT_ID = uuid.uuid4().hex

mcp = MCPServer("coepenick-comfyui")


def comfy_tool(fn):
    """Registriert `fn` als MCP-Tool; Fehler gehen mit Text an den Agenten."""

    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        try:
            return fn(*args, **kwargs)
        except ToolError:
            raise
        except Exception as exc:
            raise ToolError(str(exc)) from exc

    return mcp.tool()(wrapper)


def _request(path: str, payload: dict | None = None, timeout: float = 30) -> bytes:
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(BASE + path, data=data, headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.read()
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"ComfyUI antwortet mit {exc.code} auf {path}: {body[:4000]}") from None
    except urllib.error.URLError as exc:
        raise RuntimeError(f"ComfyUI unter {BASE} nicht erreichbar: {exc.reason}") from None


def _json(path: str, payload: dict | None = None, timeout: float = 30):
    return json.loads(_request(path, payload, timeout))


def _files(entry: dict) -> list[dict]:
    """Alle Ausgabedateien eines History-Eintrags, mit Knoten-ID."""
    found = []
    for node_id, output in entry.get("outputs", {}).items():
        for items in output.values():
            if not isinstance(items, list):
                continue
            for item in items:
                if isinstance(item, dict) and "filename" in item:
                    found.append(
                        {
                            "node": node_id,
                            "filename": item["filename"],
                            "subfolder": item.get("subfolder", ""),
                            "type": item.get("type", "output"),
                        }
                    )
    return found


def _status(prompt_id: str) -> dict:
    """Stand eines Auftrags: done, error, running, pending oder unknown."""
    entry = _json(f"/history/{prompt_id}").get(prompt_id)
    if entry:
        status = entry.get("status", {})
        if status.get("status_str") == "error":
            errors = [m[1] for m in status.get("messages", []) if m[0] == "execution_error"]
            detail = [
                {k: e.get(k) for k in ("node_id", "node_type", "exception_type", "exception_message")}
                for e in errors
            ]
            return {"prompt_id": prompt_id, "status": "error", "errors": detail}
        return {"prompt_id": prompt_id, "status": "done", "files": _files(entry)}
    queue = _json("/queue")
    for state, key in (("running", "queue_running"), ("pending", "queue_pending")):
        if any(item[1] == prompt_id for item in queue.get(key, [])):
            return {"prompt_id": prompt_id, "status": state}
    return {"prompt_id": prompt_id, "status": "unknown"}


def _submit(workflow: dict, wait: bool, timeout: float) -> dict:
    answer = _json("/prompt", {"prompt": workflow, "client_id": CLIENT_ID})
    prompt_id = answer["prompt_id"]
    if not wait:
        return {"prompt_id": prompt_id, "status": "pending"}
    deadline = time.monotonic() + timeout
    while True:
        state = _status(prompt_id)
        if state["status"] in ("done", "error") or time.monotonic() >= deadline:
            return state
        time.sleep(1)


def _view_query(filename: str, subfolder: str, type: str) -> str:
    return urllib.parse.urlencode({"filename": filename, "subfolder": subfolder, "type": type})


@comfy_tool
def system_info() -> str:
    """ComfyUI-Version, Grafikkarte mit freiem VRAM und Länge der Warteschlange."""
    stats = _json("/system_stats")
    queue = _json("/queue")
    return json.dumps(
        {
            "url": BASE,
            "comfyui_version": stats["system"].get("comfyui_version"),
            "devices": [
                {
                    "name": d.get("name"),
                    "vram_total_gb": round(d.get("vram_total", 0) / 2**30, 1),
                    "vram_free_gb": round(d.get("vram_free", 0) / 2**30, 1),
                }
                for d in stats.get("devices", [])
            ],
            "running": len(queue.get("queue_running", [])),
            "pending": len(queue.get("queue_pending", [])),
        }
    )


@comfy_tool
def list_models(folder: str = "") -> str:
    """Listet Modelldateien eines Ordners (z. B. checkpoints, loras, vae,
    diffusion_models, text_encoders, controlnet, upscale_models).
    Ohne `folder`: die vorhandenen Ordnernamen."""
    path = "/models/" + urllib.parse.quote(folder) if folder else "/models"
    return json.dumps(_json(path))


@comfy_tool
def search_nodes(query: str, limit: int = 40) -> str:
    """Sucht Knotenklassen nach Name, Anzeigename oder Kategorie (Teilwort,
    Groß-/Kleinschreibung egal). Zum Finden der Bausteine für einen Workflow."""
    needle = query.lower()
    hits = []
    for name, info in _json("/object_info", timeout=60).items():
        haystack = f"{name} {info.get('display_name', '')} {info.get('category', '')}".lower()
        if needle in haystack:
            hits.append({"class": name, "name": info.get("display_name", name), "category": info.get("category", "")})
    hits.sort(key=lambda h: h["class"])
    return json.dumps({"total": len(hits), "nodes": hits[:limit]})


@comfy_tool
def node_info(node_class: str) -> str:
    """Eingänge (mit erlaubten Werten und Vorgaben) und Ausgänge einer
    Knotenklasse – nötig, um einen Workflow im API-Format zu schreiben."""
    info = _json("/object_info/" + urllib.parse.quote(node_class)).get(node_class)
    if not info:
        raise ValueError(f"Unbekannte Knotenklasse: {node_class}")
    keys = ("input", "output", "output_name", "category", "description", "output_node")
    return json.dumps({k: info.get(k) for k in keys})


@comfy_tool
def queue_workflow(workflow: dict, wait: bool = True, timeout: float = 600) -> str:
    """Reiht einen Workflow im API-Format ein ({"<id>": {"class_type": ...,
    "inputs": {...}}, ...}; Verbindungen als ["<id>", <Ausgang>]).
    Mit `wait` wird bis zum Ende gewartet (höchstens `timeout` Sekunden) und
    die Liste der Ausgabedateien zurückgegeben; läuft der Auftrag dann noch,
    kommt sein Stand zurück und `job_status` fragt später nach."""
    return json.dumps(_submit(workflow, wait, timeout))


@comfy_tool
def generate_image(
    prompt: str,
    checkpoint: str,
    negative: str = "",
    width: int = 1024,
    height: int = 1024,
    steps: int = 25,
    cfg: float = 6.0,
    sampler: str = "euler",
    scheduler: str = "normal",
    seed: int = -1,
    filename_prefix: str = "coepenick",
    timeout: float = 600,
) -> str:
    """Einfaches Text-zu-Bild mit einem Checkpoint aus `list_models("checkpoints")`
    (SD 1.5, SDXL, FLUX als Gesamt-Checkpoint; bei FLUX cfg 1). `seed` -1 würfelt.
    Für alles andere (Kacheln, LoRA, ControlNet, PBR-Karten) `queue_workflow`."""
    if seed < 0:
        seed = random.getrandbits(48)
    workflow = {
        "1": {"class_type": "CheckpointLoaderSimple", "inputs": {"ckpt_name": checkpoint}},
        "2": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["1", 1]}},
        "3": {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["1", 1]}},
        "4": {"class_type": "EmptyLatentImage", "inputs": {"width": width, "height": height, "batch_size": 1}},
        "5": {
            "class_type": "KSampler",
            "inputs": {
                "model": ["1", 0],
                "positive": ["2", 0],
                "negative": ["3", 0],
                "latent_image": ["4", 0],
                "seed": seed,
                "steps": steps,
                "cfg": cfg,
                "sampler_name": sampler,
                "scheduler": scheduler,
                "denoise": 1.0,
            },
        },
        "6": {"class_type": "VAEDecode", "inputs": {"samples": ["5", 0], "vae": ["1", 2]}},
        "7": {"class_type": "SaveImage", "inputs": {"images": ["6", 0], "filename_prefix": filename_prefix}},
    }
    return json.dumps({"seed": seed, **_submit(workflow, True, timeout)})


@comfy_tool
def job_status(prompt_id: str) -> str:
    """Stand eines Auftrags (done mit Dateiliste, error mit Fehlertext,
    running, pending oder unknown)."""
    return json.dumps(_status(prompt_id))


@comfy_tool
def interrupt() -> str:
    """Bricht den gerade laufenden Auftrag ab."""
    _request("/interrupt", {})
    return "ok"


@comfy_tool
def view_image(filename: str, subfolder: str = "", type: str = "output") -> Image:
    """Zeigt ein Bild aus ComfyUI als verkleinerte JPEG-Vorschau – zur
    Sichtprüfung durch den Agenten. Die Angaben stammen aus der Dateiliste."""
    data = _request(f"/view?{_view_query(filename, subfolder, type)}&preview=jpeg;85", timeout=60)
    return Image(data=data, format="jpeg")


@comfy_tool
def save_image(filename: str, target: str, subfolder: str = "", type: str = "output") -> str:
    """Kopiert eine ComfyUI-Datei unverändert ins Projekt. `target` ist ein
    Pfad relativ zum Projektordner, z. B. public/textures/putz_color.png."""
    path = (ROOT / target).resolve()
    if not path.is_relative_to(ROOT) or path == ROOT:
        raise ValueError(f"Ziel liegt außerhalb des Projekts: {target}")
    data = _request(f"/view?{_view_query(filename, subfolder, type)}", timeout=120)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return json.dumps({"file": str(path.relative_to(ROOT)), "bytes": len(data)})


if __name__ == "__main__":
    mcp.run()
