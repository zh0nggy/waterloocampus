"""Export the built campus inside one verification area, with a repeatable camera list."""
import argparse
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile

import numpy as np
import shapely
from shapely.geometry import Polygon, LineString

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
for skills, name in [(ROOT / ".agents/skills", "campus-hanzpo-verification"),
                     (Path.home() / ".codex/skills", "campus-hanzpo-verification"),
                     (ROOT / ".agent/skills", "campus-hanzpo-verification-agy")]:
    folder = skills / name / "scripts"
    if (folder / "inventory.py").is_file():
        sys.path.insert(0, str(folder))
        break
from inventory import MAP, inventory, local_world, probe_inventory


def segments(data):
    for path in data["paths"]:
        for seg in path["segments"]:
            i = seg["index"]
            a, b = path["points"][i:i+2]
            yield path, f'p{path["index"]}-{i}', a, b


def mask(data, extra):
    # Conservative one-metre cells. Keep whole triangles crossing the outline,
    # the far curb and complete boundary buildings, even for campus-wide batches.
    parts = [Polygon(data["survey_outline"]).buffer(extra)]
    for building in data["buildings"]:
        for edges in [building["faces"], *building["parts"]]:
            ring = [f["start"] for f in edges if not f["ring"]]
            if len(ring) >= 3:
                parts.append(Polygon(ring).buffer(2))
    for lot in data["parking"] + data["pads"]:
        parts.append(Polygon(lot["footprint"]).buffer(2))
    for path, _, a, b in segments(data):
        parts.append(LineString([a, b]).buffer(path["half_width_m"] + 2))
    shape = shapely.union_all(parts)
    shapely.prepare(shape)
    e, n, right, top = shape.bounds
    e, n = math.floor(e), math.floor(n)
    x = np.arange(e, math.ceil(right))
    y = np.arange(n, math.ceil(top))[:, None]
    cells = shapely.intersects(shape, shapely.box(x, y, x+1, y+1))
    return dict(e=e, n=n, width=len(x), height=len(y)), cells


def cameras(data):
    """Horizontal EN coordinates. The scene builder resolves actual ground heights."""
    views = {}

    def overhead(key, points):
        x, y, u, v = Polygon(points).bounds
        views[key] = dict(centre=[(x+u)/2, (y+v)/2], span=max(u-x, v-y) * 1.1 + 4)

    overhead("plan", data["survey_outline"])
    for kind in ("parking", "pads"):
        for i, lot in enumerate(data[kind]):
            overhead(f"{kind}-{i}", lot["footprint"])
            views[f"{kind}-{i}"]["feature"] = lot["id"]
            lot["cameras"] = [f"{kind}-{i}"]

    footprints = [Polygon([f["start"] for f in b["faces"] if not f["ring"]]).buffer(0)
                  for b in data["buildings"]]
    for i, building in enumerate(data["buildings"]):
        for part, faces in enumerate([building["faces"], *building["parts"]]):
            for f in faces:
                f["cameras"] = []
                a, b = np.array(f["start"]), np.array(f["end"])
                angle = math.radians(f["outward_deg"])
                normal = np.array([math.sin(angle), math.cos(angle)])
                length = math.dist(a, b)
                count = math.ceil(length / 20)
                for j in range(count):
                    target = a + (b-a) * ((j+0.5)/count)
                    distance = max(7, length / count * 0.9)
                    sight = LineString([target + normal * 0.1, target + normal * distance])
                    for k, shape in enumerate(footprints):
                        if k != i and shape.intersects(sight):
                            hit = shape.intersection(sight)
                            distance = min(distance, shapely.distance(shapely.Point(target), hit) - 0.5)
                    key = f'b{i}-{part}-{f["ring"]}-{f["edge"]}-{j}'
                    f["cameras"].append(key)
                    views[key] = dict(feature=building["id"], name=building["name"],
                                      eye=(target + normal * max(0.7, distance)).tolist(),
                                      target=target.tolist(), yaw=math.pi-angle, pitch=0.12,
                                      height=2.7, obstructed=bool(distance < 1))
    planned = {}
    for path, key, a, b in segments(data):
        length = math.dist(a, b)
        for direction, (start, end) in enumerate([(a, b), (b, a)]):
            unit = (np.array(end) - start) / length
            for j in range(math.ceil(length/50)):
                eye = start + unit * (j*50 + min(0.5, (length-j*50)*0.1))
                label = f"{key}-{direction}-{j}"
                planned.setdefault(key, []).append(label)
                views[label] = dict(
                    eye=eye.tolist(), yaw=math.atan2(-unit[0], unit[1]), pitch=-0.17, height=1.6)
    for path in data["paths"]:
        for seg in path["segments"]:
            seg["profile"] = f'p{path["index"]}-{seg["index"]}'
            seg["cameras"] = planned[seg["profile"]]
    return views


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("area", choices=MAP, type=lambda s: s.upper()[:1]+s[1:].zfill(2))
    parser.add_argument("--out", type=Path, required=True, help="Fresh output directory")
    parser.add_argument("--context", type=float, default=12, help="Extra metres beyond the survey")
    parser.add_argument("--probe", action="store_true", help="Also run inventory pavement probes")
    parser.add_argument("--reference", type=Path, help="Optional Hanzpo campus.json for inventory fit")
    args = parser.parse_args()
    if not 0 <= args.context <= 500:
        parser.error("context must be between 0 and 500 metres")
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=False)
    data = inventory(args.area, local_world(), args.reference)
    if args.probe:
        probe_inventory(data)
    grid, cells = mask(data, args.context)
    views = cameras(data)
    (out / "ledger.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf8")
    config = dict(area=args.area, context=args.context, grid=grid, views=views)
    print(args.area, data["boundary_source"], len(views), "planned views", flush=True)
    bundle = subprocess.check_output(["node", "-e", """
const result = require('esbuild').buildSync({
  entryPoints: [process.argv[1]], bundle: true, write: false, format: 'esm', platform: 'node'
});
process.stdout.write(result.outputFiles[0].contents);
""", str(HERE / "scene.mjs")], cwd=ROOT)
    # Pass the mask and camera plan via stdin, avoiding shell quoting and command length limits.
    with tempfile.TemporaryDirectory() as scratch:
        script = Path(scratch) / "scene.mjs"
        script.write_bytes(bundle)
        payload = json.dumps(config).encode() + b"\n" + cells.tobytes()
        subprocess.run(["node", str(script), str(out)], cwd=ROOT, input=payload, check=True)
    print(out)


if __name__ == "__main__":
    main()
