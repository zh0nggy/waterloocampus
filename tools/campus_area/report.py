"""Create a local inspection sheet from Blender output. No network or image processing."""
import argparse
from html import escape
import json
from pathlib import Path


def read(path):
    return json.loads(path.read_text(encoding="utf8"))


def picture(folder, key, label):
    file = folder / (key + ".png")
    if not file.is_file():
        return f"<figure>{label} unavailable</figure>"
    url = file.resolve().as_uri()
    return (f'<figure><figcaption>{label}</figcaption><a href="{url}">'
            f'<img loading="lazy" src="{url}" alt="{label}"></a></figure>')


def coverage(lines, export, folder, cameras):
    if not (export / "ledger.json").exists():
        lines.append("<p>Supply --export DIR to include planned views and inventory flags.</p>")
        return
    ledger = read(export / "ledger.json")
    if ledger["area"] != cameras["area"]:
        raise ValueError("Ledger area differs from inspection")
    views = read(export / "views.json")
    rendered = {key for key in cameras["poses"] if (folder / (key+".png")).is_file()}
    lines.append('<h2 id="coverage">Coverage and inventory flags</h2>')
    if cameras.get("replay"):
        lines.append("<p>These images replay baseline keys. Match each pose by location before assigning it to a new feature.</p>")
        rendered.clear()
    else:
        lines.append(f"<p>{len(rendered.intersection(views))} of {len(views)} planned cameras rendered. "
                     "Additional elevations are separate. Visual review is pending.</p>")
    flags = ledger.get("probes", {}).get("issues")
    if flags is None:
        lines.append("<p>No inventory probes in this export. Use --probe for pavement checks.</p>")
    else:
        lines.append(f'<details open><summary>{len(flags)} inventory samples flagged</summary>'
                     '<table><thead><tr><th>Segment<th>Kind<th>Flag<th>East, north<th>Top − walk m<th>Surface</thead><tbody>')
        for issue in flags:
            key = f'p{issue["path"]}-{issue["segment"]}' if "path" in issue else "—"
            delta = issue.get("delta_m")
            cells = [key, issue["kind"], ", ".join(issue["flags"]),
                     f'{issue["e"]:.2f}, {issue["n"]:.2f}', "—" if delta is None else f"{delta:.4f}",
                     ", ".join(issue["surfaces"])]
            lines.append("<tr>" + "".join(f"<td>{escape(c)}</td>" for c in cells) + "</tr>")
        lines.append("</tbody></table></details>")
    names = {f'p{p["index"]}': p.get("name") or p["kind"] for p in ledger["paths"]}
    lines.append('<details><summary>All planned camera keys and game positions</summary>'
                 '<table><thead><tr><th>Camera<th>Feature<th>Rendered<th>Position or suggested local URL</thead><tbody>')
    for key, v in views.items():
        feature = v.get("name") or v.get("feature") or names.get(key.split("-")[0], "—")
        location = v.get("url") or "%.2f, %.2f" % tuple(v["centre"])
        status = "check replay" if cameras.get("replay") else ("yes" if key in rendered else "no")
        lines.append(f'<tr><td>{escape(key)}<td>{escape(str(feature))}<td>{status}'
                     f'<td style="overflow-wrap:anywhere">{escape(location)}</td></tr>')
    lines.append("</tbody></table></details>")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inspection", type=Path)
    parser.add_argument("--export", type=Path, help="Export directory if outside the inspection's parent")
    parser.add_argument("--before", type=Path, help="Earlier inspection folder with matching cameras")
    parser.add_argument("--reference", type=Path, help="Folder of manually matched <view-key>.png references")
    parser.add_argument("--out", type=Path, help="Fresh HTML file (default inspection/review.html)")
    args = parser.parse_args()
    folder = args.inspection
    cameras = read(folder / "cameras.json")
    area = escape(cameras["area"])
    routes = read(folder / "routes.json")
    faces = read(folder / "facades.json")
    totals = sum(3*len(x.get("heights", [])) for x in routes.values())
    missed = sum(x.get("missing", 0) for x in routes.values())
    bridges = sum("skipped" in x for x in routes.values())
    front = sum(not x["front"] for x in faces.values())
    old = {}
    if args.before:
        previous = read(args.before / "cameras.json")
        if previous["area"] != cameras["area"]:
            parser.error("Different areas")
        old = previous["poses"]
    lines = [f"""<!doctype html><html lang="en"><meta charset="utf-8">
<title>{area} · Campus inspection</title>
<style>
body{{font:16px/1.5 system-ui;color:#182d33;background:#f5f5f0;max-width:1240px;margin:auto;padding:3vw}}
h1{{font-size:2.2rem}}h2{{margin-top:2rem}}a{{color:#206361}}
section{{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(330px,100%),1fr));gap:1rem}}
figure{{margin:0}}figcaption{{font-weight:600;margin-bottom:.5rem}}img{{width:100%;max-width:820px}}
table{{font-size:.9rem;border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}}
th,td{{padding:.5rem;text-align:left;border-bottom:1px solid #ccd6d1}}
th{{background:#183739;color:white;position:sticky;top:0}}details{{margin-top:1rem}}
</style><h1>{area} · Blender inspection</h1>
<p>{len(cameras['poses'])} selected views · {len(faces)} facade samples · {len(routes)} route segments</p>
<p>{front} front rays and {missed} of {totals} pavement rays had no hit.
{bridges} bridge segments require separate checks. Review these against the game and reference.
A missed ray alone cannot establish a defect.</p>
<a href="#coverage">Coverage and inventory flags</a> · <a href="#routes">Route measurements</a> · <a href="#faces">Facade misses</a>"""]
    for key, pose in sorted(cameras["poses"].items(), key=lambda item: item[0] != "plan"):
        if not key.replace("-", "").isalnum():
            raise ValueError("Invalid camera key")
        lines.append(f"<h2>{key}</h2><section>")
        if args.before:
            lines.append(picture(args.before, key, "Before") if old.get(key) == pose
                         else "<figure>No identical baseline camera</figure>")
        lines.append(picture(folder, key, "After" if args.before else "Local"))
        if args.reference:
            lines.append(picture(args.reference, key, "Reference"))
        lines.append("</section>")
    coverage(lines, args.export or folder.parent, folder, cameras)
    lines.append('<h2 id="faces">Facade samples with no front hit</h2>')
    lines.append("<p>" + ", ".join(escape(k) for k,v in faces.items() if not v["front"]) + "</p>")
    lines.append("""<h2 id="routes">Route measurements</h2>
<p>Each column shows its own peak by absolute value. Kink is the second difference of three
consecutive heights. The location marks the peak kink where available. Inspect steps,
curbs and transitions before interpreting a large value.</p>
<table><thead><tr><th>Segment<th>Route<th>Scope<th>Misses<th>Crossfall %<th>Slope %
<th>Kink m<th>Top − walk m<th>East, north</thead><tbody>""")
    def peak(row, key):
        return row.get("peaks", {}).get(key, {})
    for key, r in sorted(routes.items(), key=lambda t: -abs(peak(t[1], "kink_m").get("value", 0))):
        en = peak(r, "kink_m").get("en")
        cells = [key, r.get("name") or r["kind"], r["scope"], str(r.get("missing", "bridge"))]
        for metric in ("crossfall_pct", "slope_pct", "kink_m", "surface_minus_walk_m"):
            val = peak(r, metric).get("value")
            cells.append("—" if val is None else f"{val:.4f}")
        cells.append("—" if en is None else "%.2f, %.2f" % tuple(en))
        lines.append("<tr>" + "".join(f"<td>{escape(c)}</td>" for c in cells) + "</tr>")
    lines.append("</tbody></table></html>")
    output = args.out or folder / "review.html"
    with output.open("x", encoding="utf8") as file:
        file.write("\n".join(lines))
    print(output.resolve())


if __name__ == "__main__":
    main()
