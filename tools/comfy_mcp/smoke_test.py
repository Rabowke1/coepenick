"""Erzeugt ein kleines Bild über den MCP-Server (stdio) und speichert es.

Aufruf:  uv run --project tools python tools/comfy_mcp/smoke_test.py [checkpoint]
Beweist die komplette Kette: MCP-Client -> MCP-Server -> ComfyUI -> Bilddatei
ComfyUI muss dafür laufen (COMFYUI_URL, sonst http://127.0.0.1:8188).
"""

import asyncio
import base64
import json
import sys
from pathlib import Path

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

ROOT = Path(__file__).resolve().parents[2]
SERVER = Path(__file__).with_name("server.py")
PREVIEWS = ROOT / "previews"


async def call(session: ClientSession, name: str, args: dict):
    result = await session.call_tool(name, args)
    if result.is_error:
        sys.exit(f"{name}: {result.content[0].text}")
    return result.content[0]


async def main() -> None:
    params = StdioServerParameters(command=sys.executable, args=[str(SERVER)], cwd=str(ROOT))
    async with stdio_client(params) as (read, write), ClientSession(read, write) as session:
        await session.initialize()
        tools = await session.list_tools()
        print("Tools:", ", ".join(t.name for t in tools.tools))
        print("System:", (await call(session, "system_info", {})).text)

        checkpoints = json.loads((await call(session, "list_models", {"folder": "checkpoints"})).text)
        checkpoint = sys.argv[1] if len(sys.argv) > 1 else checkpoints[0]
        print("Checkpoint:", checkpoint)

        job = json.loads(
            (
                await call(
                    session,
                    "generate_image",
                    {
                        "prompt": "weathered timber-framed wall, plaster, texture, flat lighting",
                        "checkpoint": checkpoint,
                        "width": 512,
                        "height": 512,
                        "steps": 12,
                        "seed": 1,
                        "filename_prefix": "coepenick_smoke",
                    },
                )
            ).text
        )
        print("Auftrag:", job)
        if job["status"] != "done" or not job["files"]:
            sys.exit("Kein Bild entstanden")

        ref = {k: job["files"][0][k] for k in ("filename", "subfolder", "type")}
        PREVIEWS.mkdir(exist_ok=True)
        shot = await call(session, "view_image", ref)
        (PREVIEWS / "comfy_smoke.jpg").write_bytes(base64.b64decode(shot.data))
        saved = await call(session, "save_image", {**ref, "target": "previews/comfy_smoke.png"})
        print("Gespeichert:", saved.text)


asyncio.run(main())
