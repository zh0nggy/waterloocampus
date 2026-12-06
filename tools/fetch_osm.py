"""Fetch University of Waterloo main campus from OpenStreetMap and write
client/public/data/world.json in local metre coordinates.

Usage:
  python tools/fetch_osm.py            # query Overpass and save cache
  python tools/fetch_osm.py --cached   # rebuild world.json from tools/.osm_cache.json

Data (c) OpenStreetMap contributors, ODbL.
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
from pathlib import Path
from typing import Any

import requests

# Bounding box around UW main campus (south, west, north, east).
BBOX = (43.4635, -80.5560, 43.4780, -80.5320)
# Slightly wider bounds for overview-map water bodies and railway tracks so they extend cleanly to map edges.
MAP_BBOX = (43.4600, -80.5620, 43.4810, -80.5260)
ORIGIN = (43.4705, -80.5430)  # roughly the middle of Ring Road

OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
]

TOOLS_DIR = Path(__file__).resolve().parent
OUT = TOOLS_DIR.parent / "client" / "public" / "data" / "world.json"
CACHE = TOOLS_DIR / ".osm_cache.json"
OVERRIDES = TOOLS_DIR / "overrides.json"

LEVEL_HEIGHT = 3.8
DEFAULT_HEIGHT = 10.0
DEFAULT_BRIDGE_MIN_HEIGHT = 4.2

M_PER_DEG_LAT = 110_540.0
M_PER_DEG_LON = 111_320.0 * math.cos(math.radians(ORIGIN[0]))

ROOF_SHAPE_MAP = {
    "flat": "flat",
    "gabled": "gabled",
    "gable": "gabled",
    "gambrel": "gabled",
    "saltbox": "gabled",
    "hipped": "hipped",
    "hip": "hipped",
    "half-hipped": "hipped",
    "mansard": "hipped",
    "pyramidal": "pyramidal",
    "cone": "pyramidal",
    "skillion": "skillion",
    "lean_to": "skillion",
    "sawtooth": "skillion",
    "dome": "dome",
    "onion": "dome",
    "round": "round",
    "arched": "round",
    "barrel": "round",
}

CSS_COLOURS = {
    "white", "snow", "ivory", "beige", "wheat", "linen", "cornsilk", "bisque",
    "tan", "sand", "khaki", "gold", "yellow", "cream",
    "lightgray", "lightgrey", "silver", "darkgray", "darkgrey", "gray", "grey",
    "dimgray", "dimgrey", "slategray", "slategrey", "lightslategray", "charcoal",
    "black", "brown", "saddlebrown", "sienna", "chocolate", "peru", "burlywood",
    "rosybrown", "maroon", "darkred", "red", "firebrick", "indianred", "coral",
    "salmon", "orange", "darkorange", "terracotta",
    "blue", "lightblue", "skyblue", "steelblue", "cornflowerblue", "darkblue",
    "navy", "teal", "cyan", "turquoise", "green", "darkgreen", "olive",
    "darkolivegreen", "forestgreen", "lightgreen", "pink", "lightpink",
}

COLOUR_ALIASES = {
    "sand": "#d8c8a8",
    "cream": "#f2ead8",
    "charcoal": "#3a3d42",
    "terracotta": "#b85d43",
}

DIST_RE = re.compile(r"^\s*([+-]?\d+(?:\.\d+)?)\s*(m|metres|meters|ft|feet|')?\s*$", re.I)
HEX_RE = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")


def to_local(lat: float, lon: float) -> list[float]:
    x = (lon - ORIGIN[1]) * M_PER_DEG_LON
    y = (lat - ORIGIN[0]) * M_PER_DEG_LAT
    return [round(x, 2), round(y, 2)]


def query() -> dict[str, Any]:
    s, w, n, e = BBOX
    ms, mw, mn, me = MAP_BBOX
    q = f"""
    [out:json][timeout:90];
    (
      way["building"]({s},{w},{n},{e});
      relation["building"]["type"="multipolygon"]({s},{w},{n},{e});
      way["building:part"]({s},{w},{n},{e});
      relation["building:part"]["type"="multipolygon"]({s},{w},{n},{e});
      relation["type"="building"]({s},{w},{n},{e});
      way["highway"~"^(footway|path|pedestrian|cycleway|steps|service|residential|tertiary|secondary|primary|unclassified)$"]({s},{w},{n},{e});
      way["amenity"="parking"]({s},{w},{n},{e});
      relation["amenity"="parking"]["type"="multipolygon"]({s},{w},{n},{e});
      node["entrance"]({s},{w},{n},{e});
      way["natural"="water"]({ms},{mw},{mn},{me});
      relation["natural"="water"]["type"="multipolygon"]({ms},{mw},{mn},{me});
      way["landuse"~"^(reservoir|basin)$"]({ms},{mw},{mn},{me});
      relation["landuse"~"^(reservoir|basin)$"]["type"="multipolygon"]({ms},{mw},{mn},{me});
      way["waterway"~"^(river|stream|canal)$"]({ms},{mw},{mn},{me});
      way["railway"~"^(rail|light_rail|tram|narrow_gauge)$"]({ms},{mw},{mn},{me});
    );
    out geom;
    """
    last_err = None
    for url in OVERPASS_URLS:
        try:
            r = requests.post(
                url,
                data={"data": q},
                timeout=120,
                headers={"User-Agent": "waterloo-campus-sim/0.2"},
            )
            r.raise_for_status()
            return r.json()
        except requests.RequestException as err:
            last_err = err
            print(f"  {url} failed: {err}", file=sys.stderr)
    raise SystemExit(f"All Overpass endpoints failed: {last_err}")


def parse_distance(raw: str | None) -> float | None:
    if not raw:
        return None
    m = DIST_RE.match(raw.replace(",", "."))
    if not m:
        return None
    val = float(m.group(1))
    unit = (m.group(2) or "m").lower()
    if unit in ("ft", "feet", "'"):
        val *= 0.3048
    return val


def parse_levels(tags: dict[str, str]) -> float | None:
    raw = tags.get("building:levels")
    if not raw:
        return None
    try:
        v = float(raw.strip())
        return round(v, 1) if v > 0 else None
    except ValueError:
        return None


def parse_height(tags: dict[str, str], default: float = DEFAULT_HEIGHT) -> tuple[float, bool]:
    for key in ("height", "building:height"):
        v = parse_distance(tags.get(key))
        if v is not None and v > 0:
            return max(2.5, v), True
    levels = parse_levels(tags)
    if levels is not None:
        return max(3.0, levels * LEVEL_HEIGHT + 1.0), True
    if tags.get("building") == "roof":
        return 4.6, False
    return default, False


def parse_min_height(tags: dict[str, str]) -> float:
    for key in ("min_height", "building:min_height"):
        v = parse_distance(tags.get(key))
        if v is not None and v > 0:
            return round(v, 1)
    min_lv = tags.get("building:min_level")
    if min_lv:
        try:
            v = float(min_lv.strip())
            if v > 0:
                return round(v * LEVEL_HEIGHT, 1)
        except ValueError:
            pass
    if tags.get("building") == "bridge" or tags.get("bridge") in ("yes", "covered", "enclosed"):
        return DEFAULT_BRIDGE_MIN_HEIGHT
    if tags.get("building") == "roof":
        return 3.4
    return 0.0


def parse_colour(raw: str | None) -> str | None:
    if not raw:
        return None
    c = raw.strip().lower().replace("_", "").replace(" ", "")
    if HEX_RE.match(c):
        return c
    if c in COLOUR_ALIASES:
        return COLOUR_ALIASES[c]
    if c in CSS_COLOURS:
        return c
    return None


def parse_style(tags: dict[str, str]) -> dict[str, Any]:
    style: dict[str, Any] = {}
    mat = tags.get("building:material") or tags.get("building:facade:material") or tags.get("facade:material")
    if mat:
        token = mat.strip().lower().split(";")[0].strip()
        if token:
            style["material"] = token
    colour = parse_colour(
        tags.get("building:colour")
        or tags.get("building:color")
        or tags.get("colour")
        or tags.get("color")
    )
    if colour:
        style["colour"] = colour
    roof_raw = (tags.get("roof:shape") or "").strip().lower()
    roof_shape = ROOF_SHAPE_MAP.get(roof_raw)
    if roof_shape and roof_shape != "flat":
        style["roofShape"] = roof_shape
    roof_h = parse_distance(tags.get("roof:height"))
    if roof_h is not None and roof_h > 0.2:
        style["roofHeight"] = round(roof_h, 1)
    elif tags.get("roof:levels"):
        try:
            rl = float(tags["roof:levels"].strip())
            if rl > 0:
                style["roofHeight"] = round(rl * 2.8, 1)
        except ValueError:
            pass
    roof_colour = parse_colour(tags.get("roof:colour") or tags.get("roof:color"))
    if roof_colour:
        style["roofColour"] = roof_colour
    return style


def classify(tags: dict[str, str]) -> str:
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
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        a += x1 * y2 - x2 * y1
    return a / 2.0


def polyline_length(pts: list[list[float]]) -> float:
    return sum(math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1))


def clean_ring(pts: list[list[float]], ccw: bool = True, min_area: float = 4.0) -> list[list[float]] | None:
    ring: list[list[float]] = []
    for p in pts:
        if not ring or ring[-1] != p:
            ring.append(p)
    if len(ring) > 1 and ring[0] == ring[-1]:
        ring.pop()
    if len(ring) < 3:
        return None
    area = ring_area(ring)
    if abs(area) < min_area:
        return None
    if (area < 0) == ccw:
        ring.reverse()
    return ring


def assemble_rings(geoms: list[list[dict[str, float]]], ccw: bool, min_area: float) -> list[list[list[float]]]:
    """Stitch closed or multi-way OSM multipolygon rings into clean polygons."""
    segments: list[list[list[float]]] = []
    closed: list[list[list[float]]] = []

    for g in geoms:
        pts = [to_local(p["lat"], p["lon"]) for p in g]
        if len(pts) < 2:
            continue
        if len(pts) >= 4 and pts[0] == pts[-1]:
            r = clean_ring(pts, ccw=ccw, min_area=min_area)
            if r:
                closed.append(r)
        else:
            segments.append(pts)

    # Greedily connect open way segments sharing endpoints.
    while segments:
        chain = list(segments.pop(0))
        changed = True
        while changed and chain[0] != chain[-1]:
            changed = False
            for idx, seg in enumerate(segments):
                if seg[0] == chain[-1]:
                    chain.extend(seg[1:])
                elif seg[-1] == chain[-1]:
                    chain.extend(reversed(seg[:-1]))
                elif seg[-1] == chain[0]:
                    chain = seg[:-1] + chain
                elif seg[0] == chain[0]:
                    chain = list(reversed(seg[1:])) + chain
                else:
                    continue
                segments.pop(idx)
                changed = True
                break
        if len(chain) >= 3:
            r = clean_ring(chain, ccw=ccw, min_area=min_area)
            if r:
                closed.append(r)

    return closed


def point_in_ring(x: float, y: float, ring: list[list[float]]) -> bool:
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < ((xj - xi) * (y - yi)) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def point_in_poly_with_holes(x: float, y: float, outer: list[list[float]], holes: list[list[list[float]]]) -> bool:
    if not point_in_ring(x, y, outer):
        return False
    return not any(point_in_ring(x, y, h) for h in holes)


def ring_bbox(ring: list[list[float]]) -> tuple[float, float, float, float]:
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    return min(xs), min(ys), max(xs), max(ys)


def interior_point(ring: list[list[float]]) -> tuple[float, float]:
    """Return a point reliably inside `ring` (centroid if inside, else nudged inward from an edge)."""
    cx = sum(p[0] for p in ring) / len(ring)
    cy = sum(p[1] for p in ring) / len(ring)
    if point_in_ring(cx, cy, ring):
        return cx, cy
    # Ring is CCW, so left normal of each edge points inward.
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        length = math.hypot(dx, dy)
        if length < 0.05:
            continue
        nx, ny = -dy / length, dx / length
        mx, my = (x1 + x2) * 0.5, (y1 + y2) * 0.5
        for eps in (0.15, 0.5, 1.0):
            px, py = mx + nx * eps, my + ny * eps
            if point_in_ring(px, py, ring):
                return px, py
    return cx, cy


def dist_point_to_ring(x: float, y: float, ring: list[list[float]]) -> float:
    best = float("inf")
    n = len(ring)
    j = n - 1
    for i in range(n):
        ax, ay = ring[j]
        bx, by = ring[i]
        dx, dy = bx - ax, by - ay
        len2 = dx * dx + dy * dy
        t = max(0.0, min(1.0, ((x - ax) * dx + (y - ay) * dy) / len2)) if len2 else 0.0
        best = min(best, math.hypot(x - (ax + t * dx), y - (ay + t * dy)))
        j = i
    return best


def extract_polygons(el: dict[str, Any], min_area: float = 4.0) -> list[tuple[list[list[float]], list[list[list[float]]]]]:
    """Return list of (outer_ccw, [inner_cw, ...]) pairs for a way or multipolygon relation."""
    if el["type"] == "way":
        pts = [to_local(p["lat"], p["lon"]) for p in el.get("geometry", [])]
        r = clean_ring(pts, ccw=True, min_area=min_area)
        return [(r, [])] if r else []

    outer_geoms = [m.get("geometry", []) for m in el.get("members", []) if m.get("role") == "outer" and m.get("geometry")]
    inner_geoms = [m.get("geometry", []) for m in el.get("members", []) if m.get("role") == "inner" and m.get("geometry")]
    outers = assemble_rings(outer_geoms, ccw=True, min_area=min_area)
    inners = assemble_rings(inner_geoms, ccw=False, min_area=2.0)

    # Sort outers smallest-first so an inner ring is attached to the tightest enclosing outer ring.
    outer_entries = sorted(
        [(o, abs(ring_area(o)), ring_bbox(o), []) for o in outers],
        key=lambda item: item[1],
    )
    for inner in inners:
        px, py = interior_point(inner)
        for outer, _, (minx, miny, maxx, maxy), holes in outer_entries:
            if minx <= px <= maxx and miny <= py <= maxy and point_in_ring(px, py, outer):
                holes.append(inner)
                break

    return [(o, holes) for o, _, _, holes in outer_entries]


def net_area(outer: list[list[float]], holes: list[list[list[float]]]) -> float:
    return max(0.0, abs(ring_area(outer)) - sum(abs(ring_area(h)) for h in holes))


def scale_ring_about_centroid(ring: list[list[float]], scale: float) -> list[list[float]]:
    cx = sum(p[0] for p in ring) / len(ring)
    cy = sum(p[1] for p in ring) / len(ring)
    return [[round(cx + (x - cx) * scale, 2), round(cy + (y - cy) * scale, 2)] for x, y in ring]


def apply_overrides(buildings: list[dict[str, Any]]) -> int:
    if not OVERRIDES.exists():
        return 0
    cfg = json.loads(OVERRIDES.read_text(encoding="utf-8"))
    rules = cfg.get("buildings", [])
    applied = 0

    for rule in rules:
        match = rule.get("match", {})
        targets: list[dict[str, Any]] = []

        if "id" in match:
            targets = [b for b in buildings if b["id"] == match["id"]]
        elif "name" in match:
            want = match["name"].strip().lower()
            targets = [b for b in buildings if (b.get("name") or "").strip().lower() == want]
        elif "near" in match:
            near = match["near"]
            tx, ty = to_local(near["lat"], near["lon"])
            radius = float(near.get("radius", 30.0))
            best_b = None
            best_d = radius
            for b in buildings:
                if point_in_poly_with_holes(tx, ty, b["footprint"], b.get("holes", [])):
                    d = 0.0
                else:
                    d = dist_point_to_ring(tx, ty, b["footprint"])
                if d <= best_d:
                    # Prefer larger building if tied at 0.0
                    if best_b is None or d < best_d or (d == 0.0 and abs(ring_area(b["footprint"])) > abs(ring_area(best_b["footprint"]))):
                        best_d = d
                        best_b = b
            if best_b is not None:
                targets = [best_b]

        if not targets:
            print(f"  [override] no match for {match}", file=sys.stderr)
            continue

        for b in targets:
            applied += 1
            for field in ("name", "kind", "height", "minHeight", "levels", "material", "colour", "roofShape", "roofHeight", "roofColour"):
                if field in rule:
                    val = rule[field]
                    if val is None:
                        b.pop(field, None)
                    else:
                        b[field] = val

            # Optional tower inset helper: keeps base podium at rule["podiumHeight"] and adds inset tower.
            if "insetTower" in rule:
                tower_cfg = rule["insetTower"]
                podium_h = float(tower_cfg.get("podiumHeight", b["height"]))
                tower_h = float(tower_cfg["height"])
                scale = float(tower_cfg.get("scale", 0.62))
                tower_fp = scale_ring_about_centroid(b["footprint"], scale)
                base_part: dict[str, Any] = {
                    "footprint": b["footprint"],
                    "height": round(podium_h, 1),
                }
                if b.get("holes"):
                    base_part["holes"] = b["holes"]
                tower_part: dict[str, Any] = {
                    "footprint": tower_fp,
                    "height": round(tower_h, 1),
                    "minHeight": round(podium_h, 1),
                }
                for sf in ("material", "colour", "roofShape", "roofHeight", "roofColour", "levels"):
                    if sf in tower_cfg:
                        tower_part[sf] = tower_cfg[sf]
                b["parts"] = [base_part, tower_part]
                b["height"] = round(max(podium_h, tower_h), 1)
                if "levels" in tower_cfg:
                    b["levels"] = tower_cfg["levels"]

            # If a height override was applied to a building with existing parts, keep overall height consistent.
            if "height" in rule and b.get("parts") and "insetTower" not in rule:
                max_p = max(p["height"] for p in b["parts"])
                if max_p < b["height"]:
                    # Scale parts proportionally so the tallest part reaches the overridden height.
                    ratio = b["height"] / max(max_p, 1.0)
                    for p in b["parts"]:
                        p["height"] = round(p["height"] * ratio, 1)
                        if p.get("minHeight"):
                            p["minHeight"] = round(p["minHeight"] * ratio, 1)

    return applied


def build_world(data: dict[str, Any]) -> dict[str, Any]:
    elements = data["elements"]

    # 1. Read building relations (type=building) to map part OSM keys -> outline OSM keys
    #    and inherit metadata (e.g. name) when the outline way itself is unnamed.
    part_to_outline: dict[str, str] = {}
    outline_rel_tags: dict[str, dict[str, str]] = {}
    for el in elements:
        tags = el.get("tags", {})
        if el["type"] == "relation" and tags.get("type") == "building":
            members = el.get("members", [])
            outlines = [f"{m['type'][0]}{m['ref']}" for m in members if m.get("role") == "outline"]
            if not outlines:
                continue
            outline_key = outlines[0]
            outline_rel_tags[outline_key] = tags
            for m in members:
                if m.get("role") == "part":
                    part_to_outline[f"{m['type'][0]}{m['ref']}"] = outline_key

    buildings: list[dict[str, Any]] = []
    building_meta: list[tuple[str, tuple[float, float, float, float], float]] = []
    raw_parts: list[tuple[str, dict[str, Any]]] = []
    paths: list[dict[str, Any]] = []
    parking: list[dict[str, Any]] = []
    entrances: list[dict[str, Any]] = []
    water: list[dict[str, Any]] = []
    waterways: list[dict[str, Any]] = []
    railways: list[dict[str, Any]] = []

    # 2. Extract building outlines, building:part polygons, paths, parking lots, and entrances.
    for el in elements:
        tags = el.get("tags", {})
        osm_key = f"{el['type'][0]}{el['id']}"

        if el["type"] == "node" and "entrance" in tags:
            ent_val = tags.get("entrance", "yes")
            if ent_val != "no" and "lat" in el and "lon" in el:
                entrances.append({
                    "pos": to_local(el["lat"], el["lon"]),
                    "kind": ent_val,
                })
            continue

        if tags.get("amenity") == "parking" and el["type"] in ("way", "relation"):
            if el["type"] == "relation" and tags.get("type") != "multipolygon":
                continue
            if tags.get("parking") in ("underground", "multi-storey"):
                continue
            polys = extract_polygons(el, min_area=25.0)
            for i, (outer, holes) in enumerate(polys):
                lot: dict[str, Any] = {
                    "id": osm_key + (f"-{i}" if i else ""),
                    "footprint": outer,
                }
                if holes:
                    lot["holes"] = holes
                parking.append(lot)
            continue

        if "building" in tags and tags["building"] != "no" and el["type"] in ("way", "relation"):
            if el["type"] == "relation" and tags.get("type") != "multipolygon":
                continue
            merged_tags = {**outline_rel_tags.get(osm_key, {}), **tags}
            polys = extract_polygons(el, min_area=4.0)
            height, _ = parse_height(merged_tags)
            min_height = parse_min_height(merged_tags)
            levels = parse_levels(merged_tags)
            style = parse_style(merged_tags)
            kind = classify(merged_tags)
            name = merged_tags.get("name") or merged_tags.get("short_name") or merged_tags.get("ref")

            min_span = 1.0 if merged_tags.get("building") == "roof" else 2.5
            for i, (outer, holes) in enumerate(polys):
                b: dict[str, Any] = {
                    "id": osm_key + (f"-{i}" if i else ""),
                    "name": name,
                    "kind": kind,
                    "height": round(max(height, min_height + min_span), 1),
                    "footprint": outer,
                }
                if min_height > 0:
                    b["minHeight"] = min_height
                if levels is not None:
                    b["levels"] = levels
                if holes:
                    b["holes"] = holes
                b.update(style)
                buildings.append(b)
                building_meta.append((osm_key, ring_bbox(outer), net_area(outer, holes)))

        elif "building:part" in tags and tags["building:part"] != "no" and el["type"] in ("way", "relation"):
            if el["type"] == "relation" and tags.get("type") != "multipolygon":
                continue
            polys = extract_polygons(el, min_area=1.5)
            height, _ = parse_height(tags)
            min_height = parse_min_height(tags)
            levels = parse_levels(tags)
            style = parse_style(tags)
            for outer, holes in polys:
                part: dict[str, Any] = {
                    "footprint": outer,
                    "height": round(max(height, min_height + 2.0), 1),
                }
                if min_height > 0:
                    part["minHeight"] = min_height
                if levels is not None:
                    part["levels"] = levels
                if holes:
                    part["holes"] = holes
                part.update(style)
                raw_parts.append((osm_key, part))

        elif "highway" in tags and el["type"] == "way":
            hw = tags["highway"]
            fw_sub = tags.get("footway", "")
            surf_raw = (tags.get("surface") or "").strip().lower()
            # Skip unbuilt mowed-grass lines, informal dirt shortcuts, and OSM-only Waterloo Park woodland ghost paths
            # that do not exist on Google Maps satellite/roadmap or Street View.
            wp_ghost_ids = {806141251, 806141253, 1380125492, 633090764, 1419071901, 1528925596}
            if hw in ("footway", "path") and (
                surf_raw == "grass" or tags.get("informal") == "yes" or el["id"] in wp_ghost_ids
            ):
                continue
            if hw in ("primary", "secondary"):
                kind = "arterial"
            elif hw in ("tertiary", "residential", "unclassified"):
                kind = "road"
            elif hw == "service":
                kind = "road" if tags.get("bus") == "designated" else "service"
            elif hw == "cycleway":
                kind = (
                    "crossing"
                    if (
                        tags.get("cycleway") == "crossing"
                        or tags.get("path") == "crossing"
                        or tags.get("footway") == "crossing"
                    )
                    else "cycleway"
                )
            elif fw_sub == "crossing":
                kind = "crossing"
            elif fw_sub == "sidewalk":
                kind = "sidewalk"
            else:
                kind = "footway"
            pts = [to_local(p["lat"], p["lon"]) for p in el.get("geometry", [])]
            if len(pts) >= 2:
                path_obj: dict[str, Any] = {"kind": kind, "points": pts}
                if tags.get("name"):
                    path_obj["name"] = tags["name"]
                if kind == "footway":
                    # Street-View-verified unpaved woodland trails in Waterloo Park West lacking OSM surface tags
                    wp_dirt_ids = {806141251, 806141253, 1380125492, 1528925596}
                    if surf_raw in ("compacted", "gravel", "fine_gravel", "pebblestone"):
                        path_obj["surface"] = "gravel"
                    elif surf_raw in ("dirt", "ground", "unpaved", "earth", "woodchips", "sand") or el["id"] in wp_dirt_ids:
                        path_obj["surface"] = "dirt"
                    elif surf_raw == "asphalt":
                        path_obj["surface"] = "asphalt"
                if tags.get("bridge") in ("yes", "viaduct", "boardwalk"):
                    path_obj["bridge"] = True
                paths.append(path_obj)

        elif (tags.get("natural") == "water" or tags.get("landuse") in ("reservoir", "basin")) and el["type"] in ("way", "relation"):
            if el["type"] == "relation" and tags.get("type") != "multipolygon":
                continue
            polys = extract_polygons(el, min_area=100.0)
            name = tags.get("name")
            for i, (outer, holes) in enumerate(polys):
                wb: dict[str, Any] = {
                    "id": osm_key + (f"-{i}" if i else ""),
                    "footprint": outer,
                }
                if name:
                    wb["name"] = name
                if holes:
                    wb["holes"] = holes
                water.append(wb)

        elif tags.get("waterway") in ("river", "stream", "canal") and el["type"] == "way":
            if tags.get("intermittent") == "yes":
                continue
            pts = [to_local(p["lat"], p["lon"]) for p in el.get("geometry", [])]
            if len(pts) < 2:
                continue
            is_tunnel = tags.get("tunnel") in ("yes", "culvert")
            # Keep short road-crossing culverts so creeks connect seamlessly under roads, skip long buried storm sewers.
            if is_tunnel and polyline_length(pts) > 100.0:
                continue
            ww_obj: dict[str, Any] = {
                "kind": tags["waterway"],
                "points": pts,
            }
            if tags.get("name"):
                ww_obj["name"] = tags["name"]
            if is_tunnel:
                ww_obj["tunnel"] = True
            waterways.append(ww_obj)

        elif tags.get("railway") in ("rail", "light_rail", "tram", "narrow_gauge") and el["type"] == "way":
            pts = [to_local(p["lat"], p["lon"]) for p in el.get("geometry", [])]
            if len(pts) < 2:
                continue
            rw_raw = tags["railway"]
            rw_kind = "light_rail" if rw_raw in ("light_rail", "tram") else "rail"
            rw_obj: dict[str, Any] = {
                "kind": rw_kind,
                "points": pts,
            }
            if tags.get("name"):
                rw_obj["name"] = tags["name"]
            if tags.get("bridge") not in (None, "", "no"):
                rw_obj["bridge"] = True
            railways.append(rw_obj)

    # 3. Attach each building:part to its enclosing parent building (or emit standalone if outside all buildings, e.g. skybridges).
    outline_index: dict[str, list[int]] = {}
    for idx, (osm_key, _, _) in enumerate(building_meta):
        outline_index.setdefault(osm_key, []).append(idx)

    attached_parts: dict[int, list[dict[str, Any]]] = {}
    standalone_parts = 0

    for part_osm_key, part in raw_parts:
        px, py = interior_point(part["footprint"])
        parent_idx: int | None = None

        # Prefer explicit type=building relation membership when available.
        rel_outline = part_to_outline.get(part_osm_key)
        if rel_outline and rel_outline in outline_index:
            candidates = outline_index[rel_outline]
            parent_idx = candidates[0]
            for ci in candidates:
                b = buildings[ci]
                if point_in_poly_with_holes(px, py, b["footprint"], b.get("holes", [])):
                    parent_idx = ci
                    break

        # Fallback: smallest parent building containing the part's interior point.
        if parent_idx is None:
            best_area = float("inf")
            for idx, (_, (minx, miny, maxx, maxy), area) in enumerate(building_meta):
                if area >= best_area:
                    continue
                if minx <= px <= maxx and miny <= py <= maxy:
                    b = buildings[idx]
                    if point_in_poly_with_holes(px, py, b["footprint"], b.get("holes", [])):
                        best_area = area
                        parent_idx = idx

        if parent_idx is not None:
            attached_parts.setdefault(parent_idx, []).append(part)
        else:
            # Standalone building:part (commonly elevated skybridges between buildings).
            standalone_parts += 1
            sb: dict[str, Any] = {
                "id": f"p-{part_osm_key}-{standalone_parts}",
                "name": None,
                "kind": "academic",
                "height": part["height"],
                "footprint": part["footprint"],
            }
            for k in ("minHeight", "levels", "holes", "material", "colour", "roofShape", "roofHeight", "roofColour"):
                if k in part:
                    sb[k] = part[k]
            buildings.append(sb)

    # 4. Finalize multi-part buildings, keeping parent base when OSM parts only cover a subset of the footprint.
    for idx, parts in attached_parts.items():
        b = buildings[idx]
        p_area = building_meta[idx][2]
        ground_parts_area = sum(
            net_area(p["footprint"], p.get("holes", []))
            for p in parts
            if p.get("minHeight", 0.0) < 1.0
        )
        total_parts_area = sum(net_area(p["footprint"], p.get("holes", [])) for p in parts)
        has_elevated_part = any(p.get("minHeight", 0.0) >= 1.0 for p in parts)
        # Do not synthesize a solid ground-to-roof block under elevated skybridges/overpasses whose
        # ground + elevated parts already cover the full building outline (e.g., University Ave W overpass w1028284843).
        if p_area > 0 and ground_parts_area < 0.72 * p_area and not (has_elevated_part and total_parts_area >= 0.85 * p_area):
            base: dict[str, Any] = {
                "footprint": b["footprint"],
                "height": b["height"],
            }
            if b.get("holes"):
                base["holes"] = b["holes"]
            if b.get("minHeight"):
                base["minHeight"] = b["minHeight"]
            parts = [base, *parts]

        b["parts"] = parts
        b["height"] = round(max(b["height"], *(p["height"] for p in parts)), 1)

    # 5. Apply curated Waterloo overrides.
    n_overrides = apply_overrides(buildings)

    # 6. Chain contiguous Transit Plaza Road segments into one continuous mitered polyline
    #    so slight segment bends never open butt-cap green seams across the road asphalt.
    tpr_segs = [p["points"] for p in paths if p.get("name") == "Transit Plaza Road" and p.get("kind") == "road"]
    if len(tpr_segs) > 1:
        other_paths = [p for p in paths if not (p.get("name") == "Transit Plaza Road" and p.get("kind") == "road")]
        remaining = [list(seg) for seg in tpr_segs]
        merged_tpr: list[list[list[float]]] = []
        while remaining:
            chain = remaining.pop(0)
            changed = True
            while changed:
                changed = False
                for idx in range(len(remaining)):
                    seg = remaining[idx]
                    if chain[-1] == seg[0]:
                        chain.extend(seg[1:])
                    elif chain[-1] == seg[-1]:
                        chain.extend(reversed(seg[:-1]))
                    elif chain[0] == seg[-1]:
                        chain = seg[:-1] + chain
                    elif chain[0] == seg[0]:
                        chain = list(reversed(seg[1:])) + chain
                    else:
                        continue
                    remaining.pop(idx)
                    changed = True
                    break
            merged_tpr.append(chain)
        for chain in merged_tpr:
            other_paths.append({"kind": "road", "name": "Transit Plaza Road", "points": chain})
        paths = other_paths

    return {
        "origin": {"lat": ORIGIN[0], "lon": ORIGIN[1]},
        "buildings": buildings,
        "paths": paths,
        "parking": parking,
        "entrances": entrances,
        "water": water,
        "waterways": waterways,
        "railways": railways,
        "_stats": {
            "attached_buildings": len(attached_parts),
            "attached_parts": sum(len(v) for v in attached_parts.values()),
            "standalone_parts": standalone_parts,
            "holes": sum(
                len(b.get("holes", [])) + sum(len(p.get("holes", [])) for p in b.get("parts", []))
                for b in buildings
            ),
            "overrides": n_overrides,
            "parking": len(parking),
            "entrances": len(entrances),
            "water": len(water),
            "waterways": len(waterways),
            "railways": len(railways),
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch UW campus OSM data into world.json.")
    parser.add_argument("--cached", action="store_true", help="Reuse tools/.osm_cache.json instead of querying Overpass.")
    args = parser.parse_args()

    if args.cached and CACHE.exists():
        print(f"Loading cached Overpass data from {CACHE}...")
        data = json.loads(CACHE.read_text(encoding="utf-8"))
    else:
        print("Querying Overpass...")
        data = query()
        CACHE.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
        print(f"Saved raw Overpass cache to {CACHE} ({CACHE.stat().st_size // 1024} KB)")

    world = build_world(data)
    stats = world.pop("_stats")

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(world, separators=(",", ":")), encoding="utf-8")

    buildings = world["buildings"]
    named = sum(1 for b in buildings if b["name"])
    styled = sum(1 for b in buildings if any(k in b for k in ("material", "colour", "roofShape", "roofColour")))
    skybridges = sum(1 for b in buildings if b.get("minHeight", 0) > 0)
    print(
        f"Wrote {OUT} ({OUT.stat().st_size // 1024} KB): "
        f"{len(buildings)} buildings ({named} named, {styled} with style tags), "
        f"{stats['attached_buildings']} multi-part buildings ({stats['attached_parts']} OSM parts), "
        f"{stats['standalone_parts']} standalone parts, {skybridges} elevated spans, "
        f"{stats['holes']} courtyard holes, {stats['overrides']} overrides, "
        f"{stats['parking']} parking lots, {stats['entrances']} entrances, "
        f"{stats['water']} water bodies, {stats['waterways']} waterways, {stats['railways']} rail tracks, "
        f"{len(world['paths'])} paths"
    )


if __name__ == "__main__":
    main()
