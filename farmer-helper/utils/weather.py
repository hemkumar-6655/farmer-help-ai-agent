"""Live Open-Meteo Geocoding and Forecast integration."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
import requests

GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
TIMEOUT_SECONDS = 8

PLACE_MAP = {
    "నరసరావుపేట": "Narasaraopet",
    "గుంటూరు": "Guntur",
    "తెనాలి": "Tenali",
    "విజయవాడ": "Vijayawada",
    "మంగళగిరి": "Mangalagiri",
    "చిలకలూరిపేట": "Chilakaluripet",
    "సత్తెనపల్లి": "Sattenapalle",
}

WMO_CODES = {
    0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
    45: "Fog", 51: "Light drizzle", 53: "Moderate drizzle", 55: "Dense drizzle",
    61: "Slight rain", 63: "Moderate rain", 65: "Heavy rain",
    80: "Slight rain showers", 81: "Moderate rain showers", 82: "Violent rain showers",
    95: "Thunderstorm",
}


def normalize_place(place: str) -> str:
    cleaned = (place or "").strip()
    for te, en in PLACE_MAP.items():
        if te in cleaned:
            return en
    return cleaned


def fetch_weather(place: str) -> dict[str, Any]:
    raw_place = (place or "").strip()
    if len(raw_place) < 2 or len(raw_place) > 100:
        return {"error": "Please provide a valid location name (2-100 characters)."}

    query = normalize_place(raw_place)
    try:
        geo_res = requests.get(
            GEOCODING_URL,
            params={"name": query, "count": 5, "language": "en", "format": "json"},
            timeout=TIMEOUT_SECONDS,
        )
        geo_res.raise_for_status()
        results = geo_res.json().get("results") or []
    except requests.Timeout:
        return {"error": "Open-Meteo geocoding request timed out."}
    except requests.RequestException as exc:
        return {"error": f"Unable to reach Open-Meteo geocoding API: {exc}"}

    if not results:
        return {"error": f'Location "{raw_place}" could not be found.'}

    chosen = next((r for r in results if str(r.get("country", "")).lower() == "india"), results[0])

    try:
        fc_res = requests.get(
            FORECAST_URL,
            params={
                "latitude": chosen["latitude"],
                "longitude": chosen["longitude"],
                "daily": "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max",
                "hourly": "relative_humidity_2m",
                "forecast_days": 2,
                "timezone": "auto",
            },
            timeout=TIMEOUT_SECONDS,
        )
        fc_res.raise_for_status()
        fc = fc_res.json()
    except requests.Timeout:
        return {"error": "Open-Meteo forecast request timed out."}
    except requests.RequestException as exc:
        return {"error": f"Unable to reach Open-Meteo forecast API: {exc}"}

    daily = fc.get("daily", {})
    tomorrow_date = (daily.get("time") or ["", ""])[1]
    hourly_times = fc.get("hourly", {}).get("time") or []
    hourly_hum = fc.get("hourly", {}).get("relative_humidity_2m") or []
    hum_vals = [h for t, h in zip(hourly_times, hourly_hum) if t.startswith(tomorrow_date) and isinstance(h, (int, float))]
    avg_hum = round(sum(hum_vals) / len(hum_vals)) if hum_vals else None
    code = (daily.get("weather_code") or [None, None])[1]

    return {
        "location": raw_place,
        "resolved_name": chosen.get("name"),
        "latitude": chosen.get("latitude"),
        "longitude": chosen.get("longitude"),
        "timezone": fc.get("timezone", "UTC"),
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "forecast_date": tomorrow_date,
        "temp_max_c": (daily.get("temperature_2m_max") or [None, None])[1],
        "temp_min_c": (daily.get("temperature_2m_min") or [None, None])[1],
        "precipitation_probability_pct": (daily.get("precipitation_probability_max") or [None, None])[1],
        "precipitation_sum_mm": (daily.get("precipitation_sum") or [None, None])[1],
        "humidity_pct": avg_hum,
        "condition": WMO_CODES.get(code, f"Weather code {code}"),
        "source": "Open-Meteo",
    }
