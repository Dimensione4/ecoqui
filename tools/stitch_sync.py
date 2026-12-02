"""Scarica le schermate di un progetto Google Stitch tramite il suo server MCP.

Uso (in CI, con il secret STITCH_API_KEY):
    python tools/stitch_sync.py --project 12270210442520811175 --out design/stitch

Per ogni schermata salva l'HTML e lo screenshot, più un indice `screens.json`
(titolo, descrizione, dimensioni) da cui scegliere cosa leggere: niente download inutili.
Solo libreria standard, così gira ovunque senza installare nulla.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.request
from pathlib import Path
from typing import Any

MCP_URL = os.environ.get("STITCH_MCP_URL", "https://stitch.googleapis.com/mcp")
ALLOWED_DOWNLOAD_HOSTS = (
    "stitch.googleapis.com",
    "contribution.usercontent.google.com",
    "lh3.googleusercontent.com",
    "storage.googleapis.com",
)


class McpClient:
    """Client minimale MCP su Streamable HTTP (JSON-RPC 2.0)."""

    def __init__(self, url: str, api_key: str) -> None:
        self.url = url
        self.api_key = api_key
        self.session_id: str | None = None
        self._next_id = 0

    def _post(self, payload: dict[str, Any]) -> dict[str, Any] | None:
        headers = {
            "Content-Type": "application/json",
            "Accept": "application/json, text/event-stream",
            "X-Goog-Api-Key": self.api_key,
        }
        if self.session_id:
            headers["Mcp-Session-Id"] = self.session_id
        request = urllib.request.Request(  # noqa: S310 - URL fisso https
            self.url, data=json.dumps(payload).encode(), headers=headers, method="POST"
        )
        with urllib.request.urlopen(request, timeout=120) as response:  # noqa: S310
            self.session_id = response.headers.get("Mcp-Session-Id", self.session_id)
            body = response.read().decode()
        if not body.strip():
            return None
        if body.lstrip().startswith("{"):
            return json.loads(body)
        # text/event-stream: l'ultimo evento "data:" con la risposta
        messages = [json.loads(line[5:]) for line in body.splitlines() if line.startswith("data:")]
        return messages[-1] if messages else None

    def request(self, method: str, params: dict[str, Any] | None = None) -> Any:
        self._next_id += 1
        reply = self._post(
            {"jsonrpc": "2.0", "id": self._next_id, "method": method, "params": params or {}}
        )
        if reply is None:
            raise RuntimeError(f"Nessuna risposta a {method}")
        if "error" in reply:
            raise RuntimeError(f"{method}: {reply['error']}")
        return reply.get("result")

    def notify(self, method: str) -> None:
        self._post({"jsonrpc": "2.0", "method": method})

    def call_tool(self, name: str, arguments: dict[str, Any]) -> Any:
        result = self.request("tools/call", {"name": name, "arguments": arguments})
        if result.get("structuredContent") is not None:
            return result["structuredContent"]
        texts = [c.get("text", "") for c in result.get("content", []) if c.get("type") == "text"]
        joined = "\n".join(texts)
        try:
            return json.loads(joined)
        except json.JSONDecodeError:
            return joined


def find_tool(tools: list[dict[str, Any]], *words: str) -> str | None:
    for tool in tools:
        name = tool["name"].lower()
        if all(w in name for w in words):
            return str(tool["name"])
    return None


def walk(value: Any):
    """Visita ricorsivamente dizionari e liste (le risposte Stitch sono annidate)."""
    yield value
    if isinstance(value, dict):
        for child in value.values():
            yield from walk(child)
    elif isinstance(value, list):
        for child in value:
            yield from walk(child)


def screens_in(payload: Any) -> list[dict[str, Any]]:
    """Le schermate stanno in `screens`; i file annidati hanno lo stesso `name` e vanno ignorati."""
    if isinstance(payload, dict) and isinstance(payload.get("screens"), list):
        return [s for s in payload["screens"] if isinstance(s, dict)]
    return [
        node
        for node in walk(payload)
        if isinstance(node, dict)
        and "title" in node
        and ("htmlCode" in node or "screenshot" in node)
    ]


def download_urls(screen: dict[str, Any]) -> dict[str, str]:
    urls: dict[str, str] = {}
    for key, ext in (("htmlCode", "html"), ("screenshot", "png")):
        entry = screen.get(key)
        if isinstance(entry, dict) and str(entry.get("downloadUrl", "")).startswith("https://"):
            urls[ext] = entry["downloadUrl"]
    return urls


def fetch(url: str, api_key: str) -> bytes:
    host = url.split("/")[2]
    if host not in ALLOWED_DOWNLOAD_HOSTS:
        raise ValueError(f"Host non consentito: {host}")
    headers = {"X-Goog-Api-Key": api_key} if host == "stitch.googleapis.com" else {}
    request = urllib.request.Request(url, headers=headers)  # noqa: S310 - host in allowlist
    with urllib.request.urlopen(request, timeout=120) as response:  # noqa: S310
        return response.read()


def slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:60] or "schermata"


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--project", required=True)
    parser.add_argument("--out", default="design/stitch")
    args = parser.parse_args()

    api_key = os.environ.get("STITCH_API_KEY", "")
    if not api_key:
        print("Manca STITCH_API_KEY", file=sys.stderr)
        return 2

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    client = McpClient(MCP_URL, api_key)
    client.request(
        "initialize",
        {
            "protocolVersion": "2025-06-18",
            "capabilities": {},
            "clientInfo": {"name": "ecoqui-stitch-sync", "version": "1.0"},
        },
    )
    client.notify("notifications/initialized")

    tools = client.request("tools/list")["tools"]
    (out / "tools.json").write_text(json.dumps(tools, indent=2, ensure_ascii=False))
    print("Strumenti MCP:", ", ".join(t["name"] for t in tools))

    list_tool = find_tool(tools, "list", "screen")
    if list_tool is None:
        print("Nessuno strumento per elencare le schermate: vedi tools.json", file=sys.stderr)
        return 1
    listing = client.call_tool(list_tool, {"projectId": args.project})
    (out / "raw-list.json").write_text(json.dumps(listing, indent=2, ensure_ascii=False))

    get_tool = find_tool(tools, "get", "screen")
    index = []
    for screen in screens_in(listing):
        screen_id = str(screen["name"]).rsplit("/", 1)[-1]
        detail = screen
        if get_tool and not download_urls(screen):
            detail = client.call_tool(get_tool, {"projectId": args.project, "screenId": screen_id})
        title = str(screen.get("title") or screen.get("displayName") or screen_id)
        base = f"{slug(title)}-{screen_id[:6]}"
        saved = {}
        for kind, url in download_urls(detail).items():
            path = out / f"{base}.{kind}"
            path.write_bytes(fetch(url, api_key))
            saved[kind] = path.name
        index.append(
            {
                "id": screen_id,
                "title": title,
                "description": str(screen.get("description") or "")[:600],
                "width": screen.get("width"),
                "height": screen.get("height"),
                "files": saved,
            }
        )
        print(f"✓ {title} {sorted(saved)}")

    (out / "screens.json").write_text(json.dumps(index, indent=2, ensure_ascii=False))
    print(f"{len(index)} schermate salvate in {out}")
    return 0 if index else 1


if __name__ == "__main__":
    raise SystemExit(main())
