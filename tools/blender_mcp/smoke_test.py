"""Baut alle Assets über den MCP-Server (stdio) und speichert Vorschaubilder.

Aufruf:  uv run --project tools python tools/blender_mcp/smoke_test.py
Beweist die komplette Kette: MCP-Client -> MCP-Server -> Blender -> .glb/.png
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


async def main() -> None:
    params = StdioServerParameters(command=sys.executable, args=[str(SERVER)], cwd=str(ROOT))
    async with stdio_client(params) as (read, write), ClientSession(read, write) as session:
        await session.initialize()
        tools = await session.list_tools()
        print("Tools:", ", ".join(t.name for t in tools.tools))

        listed = await session.call_tool("list_assets", {})
        PREVIEWS.mkdir(exist_ok=True)
        for name in json.loads(listed.content[0].text):
            built = await session.call_tool("build_asset", {"name": name})
            if built.is_error:
                sys.exit(f"{name}: {built.content[0].text}")
            print(name, "->", built.content[0].text)
            shot = await session.call_tool("render_preview", {})
            if shot.is_error:
                sys.exit(f"{name} (Vorschau): {shot.content[0].text}")
            target = PREVIEWS / f"{Path(name).name}.png"
            target.write_bytes(base64.b64decode(shot.content[0].data))
            print("  Vorschau:", target.relative_to(ROOT))


asyncio.run(main())
