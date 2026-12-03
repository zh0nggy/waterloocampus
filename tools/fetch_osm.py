"""Fetch University of Waterloo main campus from OpenStreetMap and write
client/public/data/world.json in local metre coordinates.

Usage:  python tools/fetch_osm.py
Data (c) OpenStreetMap contributors, ODbL.
"""

import json
import math
import sys
from pathlib import Path

import requests

# Bounding box around UW main campus (south, west, north, east).
BBOX = (43.4635, -80.5560, 43.4780, -80.5320)
ORIGIN = (43.4705, -80.5430)  # roughly the middle of Ring Road

OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
]
OUT = Path(__file__).resolve().parent.parent / "client" / "public" / "data" / "world.json"

LEVEL_HEIGHT = 3.8
DEFAULT_HEIGHT = 10.0

M_PER_DEG_LAT = 110_540.0
M_PER_DEG_LON = 111_320.0 * math.cos(math.radians(ORIGIN[0]))


def to_local(lat: float, lon: float) -> list[float]:
    x = (lon - ORIGIN[1]) * M_PER_DEG_LON
    y = (lat - ORIGIN[0]) * M_PER_DEG_LAT
    return [round(x, 2), round(y, 2)]


def query() -> dict:
    s, w, n, e = BBOX
    q = f"""
    [out:json][timeout:60];
    (
      way["building"]({s},{w},{n},{e});
      relation["building"]["type"="multipolygon"]({s},{w},{n},{e});
      way["highway"~"^(footway|path|pedestrian|cycleway|steps|service|residential|tertiary|secondary|primary|unclassified)$"]({s},{w},{n},{e});
    );
    out geom tags;
    """
    last_err = None
    for url in OVERPASS_URLS:
        try:
            r = requests.post(url, data={"data": q}, timeout=120,
                              headers={"User-Agent": "campus-sim-data-script/0.1"})
            r.raise_for_status()
            return r.json()
        except requests.RequestException as err:
            last_err = err
            print(f"  {url} failed: {err}", file=sys.stderr)
    raise SystemExit(f"All Overpass endpoints failed: {last_err}")


def parse_height(tags: dict) -> float:
    for key in ("height", "building:height"):
        v = tags.get(key)
        if v:
            try:
                return max(3.0, float(v.replace("m", "").strip()))
            except ValueError:
                pass
    levels = tags.get("building:levels")
    if levels:
        try:
            return max(3.0, float(levels) * LEVEL_HEIGHT + 1.0)
        except ValueError:
            pass
    return DEFAULT_HEIGHT


def classify(tags: dict) -> str:
    b = tags.get("building", "")
    amenity = tags.get("amenity", "")
    leisure = tags.get("leisure", "")
    if b in ("dormitory", "residential", "apartments", "house") or amenity == "dormitory":
        return "residence"
    if b in ("sports_hall", "stadium", "sports_centre") or leisure in ("sports_centre", "stadium"):
        return "athletic"
    if b in ("university", "college", "school") or amenity in ("university", "library"):
        return "academic"
    if b in ("service", "garage", "parking", "industrial", "warehouse", "shed", "roof"):
        return "service"
    return "other"


def ring_area(ring: list[list[float]]) -> float:
    a = 0.0
    for i in range(len(ring)):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % len(ring)]
        a += x1 * y2 - x2 * y1
    return a / 2


def clean_ring(geom: list[dict]) -> list[list[float]] | None:
    ring = [to_local(p["lat"], p["lon"]) for p in geom]
    if len(ring) > 1 and ring[0] == ring[-1]:
        ring.pop()
    if len(ring) < 3:
        return None
    if ring_area(ring) < 0:  # make counter-clockwise
        ring.reverse()
    return ring


def main() -> None:
    print("Querying Overpass...")
    data = query()
    buildings, paths = [], []

    for el in data["elements"]:
        tags = el.get("tags", {})
        if "building" in tags:
            if el["type"] == "way":
                rings = [el.get("geometry", [])]
            else:  # multipolygon: keep outer rings only
                rings = [m.get("geometry", []) for m in el.get("members", []) if m.get("role") == "outer"]
            for i, g in enumerate(rings):
                ring = clean_ring(g)
                if not ring or abs(ring_area(ring)) < 4:
                    continue
                buildings.append({
                    "id": f"{el['type'][0]}{el['id']}" + (f"-{i}" if i else ""),
                    "name": tags.get("name") or tags.get("short_name") or tags.get("ref"),
                    "kind": classify(tags),
                    "height": round(parse_height(tags), 1),
                    "footprint": ring,
                })
        elif "highway" in tags and el["type"] == "way":
            hw = tags["highway"]
            kind = "footway" if hw in ("footway", "path", "pedestrian", "cycleway", "steps") else "road"
            pts = [to_local(p["lat"], p["lon"]) for p in el.get("geometry", [])]
            if len(pts) >= 2:
                paths.append({"kind": kind, "points": pts})

    world = {"origin": {"lat": ORIGIN[0], "lon": ORIGIN[1]}, "buildings": buildings, "paths": paths}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(world, separators=(",", ":")), encoding="utf-8")
    named = sum(1 for b in buildings if b["name"])
    print(f"Wrote {OUT} ({OUT.stat().st_size // 1024} KB): "
          f"{len(buildings)} buildings ({named} named), {len(paths)} paths")


if __name__ == "__main__":
    main()
