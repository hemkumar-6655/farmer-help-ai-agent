"""Genuine MCP server (mcp<2) exposing all four Farmer Helper tools over SSE HTTP transport."""
from __future__ import annotations

import json
from typing import Any
from mcp.server.fastmcp import FastMCP
from config import DATA_DIR, MCP_HOST, MCP_PORT
from guardrails import validate_tool_result
from utils.weather import fetch_weather

mcp = FastMCP("farmer-helper-mcp", host=MCP_HOST, port=MCP_PORT)

CROP_ALIASES = {
    "mirchi": "chilli", "మిర్చి": "chilli",
    "patti": "cotton", "పత్తి": "cotton",
    "rice": "paddy", "వరి": "paddy",
    "corn": "maize", "మొక్కజొన్న": "maize",
    "peanut": "groundnut", "వేరుశనగ": "groundnut",
    "టమాట": "tomato", "టమోటా": "tomato",
}


def _load_json(filename: str) -> Any:
    path = (DATA_DIR / filename).resolve()
    if not str(path).startswith(str(DATA_DIR.resolve())):
        raise ValueError("Invalid data file path.")
    return json.loads(path.read_text(encoding="utf-8"))


@mcp.tool()
def get_weather(place: str) -> dict[str, Any]:
    """Fetch live tomorrow weather forecast from Open-Meteo for a given place or town."""
    return fetch_weather(place)


@mcp.tool()
def get_crop_info(crop: str) -> dict[str, Any]:
    """Retrieve crop growing requirements, soil, water needs, and irrigation info from crops.json."""
    crops = _load_json("crops.json")
    q = (crop or "").strip().lower()
    canonical = CROP_ALIASES.get(q, q)
    for item in crops:
        if item["id"] == canonical or item["name"].lower() == canonical or item["telugu_name"] == (crop or "").strip():
            return {"found": True, "crop": item, "source": "crops.json"}
    return {
        "found": False,
        "error": f'Crop "{crop}" not found.',
        "available_crops": [c["name"] for c in crops],
    }


@mcp.tool()
def get_market_price(crop: str = "", market: str = "") -> dict[str, Any]:
    """Read SAMPLE demonstration agricultural market prices from market_prices.json (NOT live prices)."""
    data = _load_json("market_prices.json")
    c_norm = CROP_ALIASES.get((crop or "").strip().lower(), (crop or "").strip().lower())
    m_norm = (market or "").strip().lower()
    records = [
        r for r in data["records"]
        if (not c_norm or r["crop"].lower() == c_norm)
        and (not m_norm or r["market"].lower() == m_norm)
    ]
    return validate_tool_result("get_market_price", {
        "found": bool(records),
        "disclaimer": "SAMPLE DATA – NOT A LIVE MARKET PRICE",
        "records": records,
    })


@mcp.tool()
def find_officer(mandal: str) -> dict[str, Any]:
    """Look up a fictional demonstration agriculture officer record by mandal from officers.json."""
    data = _load_json("officers.json")
    q = (mandal or "").strip().lower()
    for officer in data["officers"]:
        if (
            officer["mandal"].lower() == q
            or q in officer["mandal"].lower()
            or officer["telugu_mandal"] == (mandal or "").strip()
        ):
            return validate_tool_result("find_officer", {
                "found": True,
                "disclaimer": "FICTIONAL DEMONSTRATION RECORDS – NOT REAL GOVERNMENT OFFICER CONTACTS",
                "officer": officer,
            })
    return validate_tool_result("find_officer", {
        "found": False,
        "error": f'No sample officer record found for mandal "{mandal}".',
        "available_mandals": [o["mandal"] for o in data["officers"]],
    })


if __name__ == "__main__":
    # Run over SSE HTTP network transport so deployed agents connect remotely (never stdio in prod).
    mcp.run(transport="sse")
