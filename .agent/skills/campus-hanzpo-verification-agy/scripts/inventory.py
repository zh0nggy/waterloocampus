"""Start a review ledger from the current Waterloo checkout. Run from the repo root."""
import argparse
from collections import defaultdict
import json
import re
import subprocess
from math import atan2, degrees
from pathlib import Path

import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import orient

MAP = json.loads(Path(__file__).with_name("areas.json").read_text(encoding="utf-8-sig"))
MARGIN_M = 8
ROAD_KINDS = {"arterial", "road", "service"}


def boundary(area):
    # Hand-traced vertices from docs/campus_verification_areas.png (3200 x 2800).
    # Grid ticks give the origin and 200 metres per 268.2 pixels.
    outline = Polygon([((x - 1737) / 1.341, (1305 - y) / 1.341) for x, y in MAP[area]])
    source = Path("client/src/terrain.ts").read_text(encoding="utf8")
    match = re.search(r"export const " + area + r"_POLY\b[^=]*=\s*(\[.*?\])\s*;", source, re.S)
    if match:
        ring = json.loads(re.sub(r",\s*]", "]", match[1]))
        return Polygon(ring), "terrain.ts", outline
    return outline, "approximate map trace", outline


def local_world(survey=None):
    # Resolve project imports relative to the checkout even for a personal installation.
    build = """
const fs = require('node:fs');
const result = require('esbuild').buildSync({
    stdin: {contents: fs.readFileSync(process.argv[1], 'utf8'), resolveDir: process.cwd(), loader: 'js'},
    bundle: true, write: false, format: 'esm', platform: 'node'
});
process.stdout.write(result.outputFiles[0].contents);
"""
    script = Path(__file__).with_name("scene.mjs")
    bundle = subprocess.check_output(["node", "-e", build, str(script)])
    return json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-", json.dumps(survey, separators=(",", ":"))], input=bundle))


def face_list(item):
    shell = orient(Polygon(item["footprint"], item.get("holes") or []), sign=1)
    for k, ring in enumerate([shell.exterior, *shell.interiors]):
        for i, (a, b) in enumerate(zip(ring.coords, list(ring.coords)[1:])):
            dx, dy = b[0] - a[0], b[1] - a[1]
            if not dx and not dy:
                continue
            yield dict(ring=k, edge=i, start=a, end=b,
                       outward_deg=round(degrees(atan2(dy, -dx)) % 360, 1),
                       status="pending")


def reference_fit(file, world, extent):
    raw = json.loads(file.read_text(encoding="utf8"))["buildings"]
    # Use all unambiguous campus-wide matches, including for areas with no named buildings.
    src, dst = defaultdict(list), defaultdict(list)
    for b in raw:
        if b[1] and len(b[4]) >= 3:
            src[b[1]].append(Polygon(b[4]).centroid)
    for b in world["buildings"]:
        if b.get("name"):
            dst[b["name"]].append(Polygon(b["footprint"]).centroid)
    controls = sorted(n for n in src.keys() & dst.keys() if len(src[n]) == len(dst[n]) == 1)
    if len(controls) < 4:
        raise ValueError("Need at least four unambiguous controls for held-out alignment.")
    rows = [[src[n][0].x, src[n][0].y, 1, dst[n][0].x, dst[n][0].y] for n in controls]
    m = np.array(rows)
    x, y = m[:, :3], m[:, 3:]
    def fit(xx, yy):
        result, _, rank, _ = np.linalg.lstsq(xx, yy, rcond=None)
        if rank < 3:
            raise ValueError("Degenerate controls")
        return result
    errors = {}
    for i, name in enumerate(controls):
        keep = np.arange(len(x)) != i
        errors[name] = round(float(np.linalg.norm(x[i] @ fit(x[keep], y[keep]) - y[i])), 4)
    matrix = fit(x, y)
    if max(errors.values()) > 1 or np.linalg.det(matrix[:2]) >= 0:
        raise ValueError(f"Check the reference frame before projecting. Held-out errors in metres {errors}")
    candidates = []
    for i, b in enumerate(raw):
        if len(b[4]) < 3:
            continue
        p = Polygon(np.asarray(b[4]) @ matrix[:2] + matrix[2])
        if extent.intersects(p):
            candidates.append(dict(index=i, name=b[1], centre=list(p.centroid.coords[0])))
    return dict(x_z_one_to_east_north=matrix.tolist(), held_out_errors_m=errors,
                base_map_candidates=candidates)


def connections(result, extent, scope):
    # Broad-phase geometry only. Retain bridge contacts for separate grade review.
    shapes, ids = [], []
    ends = []
    for p in result["paths"]:
        pts, k, width = p["points"], p["index"], p["half_width_m"]
        p["segments"] = []
        for j, (a, b) in enumerate(zip(pts, pts[1:])):
            line = LineString([a, b])
            if not line.length:
                continue
            strip = line.buffer(width, cap_style="flat")
            if not extent.intersects(strip):
                continue
            p["segments"].append(dict(index=j, scope=scope(strip), status="pending"))
            ids.append(f"path/{k}/{j}")
            shapes.append(strip)
        if pts[0] != pts[-1]:
            for side, pos in [("start", pts[0]), ("end", pts[-1])]:
                if extent.covers(Point(pos)):
                    ends.append(dict(path=k, side=side, pos=pos, scope=scope(Point(pos)), status="pending"))
    for group in ["parking", "pads"]:
        for item in result[group]:
            ids.append(group + "/" + item["id"])
            poly = Polygon(item["footprint"], item.get("holes") or [])
            shapes.append(poly if poly.is_valid else poly.buffer(0))
    tree = STRtree(shapes)
    contacts = []
    for i, shape in enumerate(shapes):
        for j in sorted(tree.query(shape, predicate="intersects")):
            if j <= i:
                continue
            overlap = shape.intersection(shapes[j])
            if not extent.intersects(overlap):
                continue
            contacts.append(dict(pair=[ids[i], ids[j]], pos=list(overlap.representative_point().coords[0]),
                                 area_m2=round(overlap.area, 3), scope=scope(overlap), status="pending"))
    result.update(ends=ends, contacts=contacts)


def inventory(area, world, reference=None):
    core, source, trace = boundary(area)
    # Catch buildings crossed by a boundary, roads with both endpoints outside,
    # and the seam between the traced and runtime polygons.
    extent = trace.union(core).buffer(MARGIN_M)
    def scope(geom):
        if core.covers(geom):
            return "inside"
        return "boundary" if core.intersects(geom) else "neighbour"
    result = dict(area=area, boundary_source=source, outline=list(core.exterior.coords),
                  margin_m=MARGIN_M, survey_outline=list(extent.exterior.coords),
                  buildings=[], paths=[], parking=[], pads=[], entrances=[])
    for b in world["buildings"]:
        footprint = Polygon(b["footprint"])
        if extent.intersects(footprint):
            result["buildings"].append(dict(id=b["id"], name=b.get("name"), scope=scope(footprint),
                faces=list(face_list(b)), parts=[list(face_list(p)) for p in b.get("parts", [])]))
    for i, p in enumerate(world["paths"]):
        if len(p["points"]) < 2:
            continue
        line = LineString(p["points"])
        if extent.distance(line) <= p["half_width_m"]:
            result["paths"].append(dict(index=i, scope=scope(line), **p, status="pending"))
    for group in ["parking", "pads"]:
        for feature in world.get(group, []):
            poly = Polygon(feature["footprint"], feature.get("holes") or [])
            if extent.intersects(poly):
                result[group].append(dict(scope=scope(poly), **feature, status="pending"))
    connections(result, extent, scope)
    for e in world.get("entrances", []):
        if extent.covers(Point(e["pos"])):
            result["entrances"].append(dict(**e, status="pending"))
    if reference:
        result["reference"] = reference_fit(reference, world, extent)
    return result


def probe_inventory(data):
    # Select by pavement footprint, then sample both sides even if the far
    # curb lies beyond the margin. Share the exact segment list with Node.
    roads = [[p["index"], segment["index"]] for p in data["paths"] if p["kind"] in ROAD_KINDS
             for segment in p["segments"]]
    probes = local_world(dict(core=data["outline"], extent=data["survey_outline"], roads=roads))
    samples = probes.pop("roadSamples")
    for path in data["paths"]:
        if path["kind"] in ROAD_KINDS:
            for segment in path["segments"]:
                segment["probe_samples"] = samples.get(f'{path["index"]}/{segment["index"]}', 0)
    data["probes"] = probes


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("area", choices=MAP, type=lambda s: s.upper()[:1] + s[1:].zfill(2))
    parser.add_argument("--probe", action="store_true", help="Sample actual scene paving and sidewalk joints")
    parser.add_argument("--reference", type=Path, help="Hanzpo public/campus.json")
    parser.add_argument("--out", type=Path, required=True, help="New JSON file outside the checkout")
    args = parser.parse_args()
    data = inventory(args.area, local_world(), args.reference)
    if args.probe:
        probe_inventory(data)
    with args.out.open("x", encoding="utf8") as out:
        json.dump(data, out, ensure_ascii=False, indent=2)
    print(args.area, data["boundary_source"], args.out)
    for key in ["buildings", "paths", "parking", "pads", "entrances", "ends", "contacts"]:
        print(key, len(data[key]))
    if args.probe:
        print("Samples and review flags", data["probes"]["counts"])
    if args.reference:
        print("Maximum held-out error (m)", max(data["reference"]["held_out_errors_m"].values()))
