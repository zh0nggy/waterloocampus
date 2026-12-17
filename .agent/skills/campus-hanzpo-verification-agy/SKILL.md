---
name: campus-hanzpo-verification-agy
description: >-
  Antigravity-only Waterloo campus verification workflow (A01 through A28).
  Establishes a basic Street View baseline, then repeatedly compares and repairs
  every exposed facade and road—including roads on and up to 8 m outside the
  border—against waterloo.hanzpo.com and its public repository. Use for Hanzpo
  repairs, full visual reviews, and audit-only comparisons in Antigravity.
---

# Verify a Campus Area Against Hanzpo (Antigravity)

First establish the basic layout from Google Street View. Then use [Hanzpo's 3D Waterloo campus](https://waterloo.hanzpo.com/) as the final visual target for every exposed facade and route. Keep the local Waterloo project's minimalist rendering style, navigation, and gameplay. Repeat repairs and complete visual sweeps until clean, then give the user a reproducible walkthrough for final sign-off. Only the user can confirm they see no remaining mistakes; silence is not acceptance.

> **Critical boundary:** The reviewer compares the two campuses visually and structurally. The **only** Hanzpo file `inventory.py` ever reads is `public/campus.json`, and only when `--reference` is explicitly supplied. A passing inventory, probe, or verifier run cannot certify that a window, door, path, or district looks like Hanzpo.

## Antigravity Execution Environment

Follow these runtime conventions throughout the workflow:

- **Skill paths:** This Antigravity-only skill is self-contained under `.agent/skills/campus-hanzpo-verification-agy/` (`scripts/inventory.py`, `scripts/scene.mjs`, `scripts/areas.json`, and `references/paving.md`). Do not modify `.agents/skills/campus-hanzpo-verification/` or any `~/.codex/` files.
- **PowerShell 5.1 sessions:** Each `run_command` call starts a fresh Windows PowerShell 5.1 session. Shell variables (`$area`, `$review`, `$before`, `$ref`) do **not** persist across separate `run_command` calls—either run related commands in one self-contained PowerShell block (using `;` and `$LASTEXITCODE` checks, never `&&` or `||`) or pass explicit literal paths in subsequent commands.
- **Scratch workspace:** Store ledgers, alignment JSONs, disposable audit copies, and read-only sparse clones of `hanzpo/waterloo` in the conversation scratch directory (`<Artifact Directory Path>/scratch/<area>/`) or `$env:TEMP\<area>-<guid>`, never inside the Waterloo repository.
- **Sandbox & network separation:** Run local commands (`git status`, `inventory.py`, `npm run typecheck`, `npm run verify`, `npm run build`) inside the standard sandbox (`BypassSandbox: false`). Run only the individual network command that requires outbound access (`git clone` of `hanzpo/waterloo`, or `tools/fetch_streetview.py` on a cache miss) with `BypassSandbox: true` if blocked—never elevate an entire multi-step command chain.
- **Browser inspection & local dev server:** Use the `browser` subagent (`invoke_subagent` with `TypeName: "browser"`, `Model: "flash"` by default; reuse via `send_message` for follow-ups on the same session) to inspect both `https://waterloo.hanzpo.com/` and the local app. On Windows, a server started inside the sandbox cannot be reached by later commands, the browser subagent, or the user's browser; start `npm run dev` with `IsDaemon: true` and `BypassSandbox: true`, read the actual printed port, and stop it with `manage_task` when done unless the user wants to browse it.

---

## 1. Set the Scope & Inspect the Checkout

- **Normalize area requests:** Accept natural prompts specifying an area ID or name (e.g., *"verify A03 against Hanzpo"*, *"audit only A03"*, *"audit only A03, just the EC4 main lobby and its route to the parking aisle"*). Normalize shorthand like `a1` to `A01`. If only a name is given, resolve it against `README.md`; ask if still ambiguous. Process multiple requested IDs separately, keeping separate ledgers and cross-referencing/deduplicating shared junctions.
- **Respect the requested mode:**
  - **Repair mode (default):** Compare, implement supported corrections, retest, and repeat full sweeps until clean.
  - **Audit-only mode (`audit only` or findings alone):** Leave project files completely untouched and produce a prioritized repair list. Run any file-producing tests (`npm run verify`, builds, etc.) in a disposable copy of the checkout that includes any working edits you intend to examine.
  - **Narrowed scope:** Respect an explicitly narrowed request. Otherwise, treat user screenshots as reproducible examples of a symptom—find **every** occurrence of that failure throughout the entire requested polygon (including unscreened streets, rear doors, and boundary connections) and trace each symptom to its data, builder, or shared rendering rule. Avoid unintended regressions in other districts when editing shared code.
- **Source priority when evidence disagrees:**
  1. Explicit user direction.
  2. Visible geometry on live [waterloo.hanzpo.com](https://waterloo.hanzpo.com/) (takes precedence over both Street View and older/differing Hanzpo repo revisions).
  3. Dated Street View imagery (provisional fill when Hanzpo view is unavailable; leave unconfirmed Hanzpo comparisons open and record disagreements).
- **Inspect git state and README metadata from the Waterloo checkout root:**

```powershell
git status --short
git rev-parse HEAD
git diff --stat
git diff --cached --stat
$area = 'A03'  # Replace with normalized ID
Select-String -Path README.md -SimpleMatch "**$area "
```

- Read relevant diffs and untracked files; preserve all ongoing edits. Keep changes within the requested area and necessary edge connections. Leave edits unstaged and uncommitted unless the user explicitly asks to commit.
- Record the area's row under `Campus Verification Areas (A01–A28)` in `README.md`, its starting view (`?pos=...`), listed modules under `client/src/landmarks/`, nearby landmarks, and boundary on `docs/campus_verification_areas.png`. Capture existing local baseline views before editing.

---

## 2. Build the Coverage Checklist & Baseline Ledger

### Verify Prerequisites

You need Python with NumPy and Shapely 2, Node with `fetch`, and installed project dependencies including `esbuild` (both inventory modes use Node and esbuild):

```powershell
python -c "import numpy, shapely; print(numpy.__version__, shapely.__version__)"
node -p "typeof fetch + ' / esbuild ' + require('esbuild').version"
```

Read [Pavement and entrance checks](references/paving.md) whenever routes, curbs, lots, transit platforms, or entrances are in scope.

### Generate a Fresh Baseline Ledger

`inventory.py` creates its output file exclusively (`x` mode), so always use a fresh path for every baseline and retest. Keep the baseline JSON even if you later run `--reference` alignment. Omit `--probe` for a fast structural inventory without Three.js surface sampling.

```powershell
$area = 'A03'
$inventory = '.agent/skills/campus-hanzpo-verification-agy/scripts/inventory.py'
$review = Join-Path $env:TEMP ("$area-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $review | Out-Null
$before = Join-Path $review 'before.json'

python $inventory $area --probe --out $before
if ($LASTEXITCODE -ne 0) { throw 'Baseline failed. Read the error above.' }

$data = Get-Content -Raw -Encoding utf8 $before | ConvertFrom-Json
$data.boundary_source
$data.buildings | Select-Object id, name, scope
$data.probes.counts
$data.probes.issues | Select-Object -First 10
```

### What `inventory.py` Does Internally

1. **Boundary selection (`boundary()`):** Converts hand-traced pixels in `scripts/areas.json` to metres and searches `client/src/terrain.ts` for an exported `<AREA>_POLY` array. If found, `terrain.ts` becomes the core (`boundary_source: "terrain.ts"`); otherwise the map trace is used (`"approximate map trace"`). Always inspect `boundary_source` before treating a border as exact.
2. **World loading (`local_world()`):** Bundles `scripts/scene.mjs` in memory with `esbuild` and executes `loadWorld("/data/world.json")` from `client/src/world.ts`, applying area access overrides (such as A01, A02, A03) in order, adjusting parking lots for sidewalks, connecting lots to roads, and computing path half-widths. Reading raw `world.json` alone misses these edits.
3. **Seam expansion (`8 m`):** Searches the union of the map trace and core expanded by **8 m** (`outline`, `survey_outline`, `margin_m`). Features are tagged `inside`, `boundary` (touching/crossing core), or `neighbour` (within the 8 m margin). Scope is computed separately for a path's centreline and each segment's pavement strip.
4. **Wall enumeration (`face_list()`):** Orients each building polygon and emits every nonzero edge. Ring `0` is the exterior; higher rings are holes/courtyards. Each face records endpoints, edge index, `outward_deg` (clockwise from north), and `status: "pending"`. Check `parts` separately—internal seams between parts may have no exposed wall.
5. **Route enumeration:** Segment `j` joins `points[j]` and `points[j+1]`, buffered by half-width with flat ends. Records open `ends` in range and `contacts` across path strips, adjusted lots, and known pads (each row has `pair`, representative `pos`, and approximate `area_m2`; zero area can mean an edge touch; near-miss gaps may produce no row at all).
6. **Reconciliation:** Cross-check the ledger against `client/src/landmarks/index.ts`, custom builders, suppression sets, `world.ts`, and the rendered scene. Known pads cover `SERVICE_APRONS`, `CMH_PLAZA`, `e7Court`, and `TransitPlaza` bays—manually add other slabs, elevated decks, independent upper volumes, bridge approaches, and Hanzpo-only structures/routes. Resolve duplicates and internal part seams explicitly, and verify each custom building replaces its generic counterpart exactly once. Expect ledger building counts to exceed the README count because `boundary` and `neighbour` buildings are included; one path entry can also contain many segments and junctions.

### Border Roads Rule (Include by Default)

Check **every** road, arterial, service drive, and parking aisle whose pavement touches, follows, or crosses the polygon or comes within **8 m** outside any edge—including north of the top boundary, diagonal borders, and corners.

- **Full cross-section example:** A road parallel to the north edge with its centreline 10 m outside and a 4 m half-width has its near pavement edge 6 m outside, so **the entire road width counts**—including the far curb 14 m away, both sidewalks, cycle lanes, curb cuts, medians, markings, lot mouths, and crossings.
- Include roads crossing the polygon with **both endpoints outside** and roads visible only in Hanzpo or Street View.
- Follow each qualifying stretch in both directions to the next stable intersection or real terminus even beyond 8 m (add continuations beyond automatic probe samples to review notes). Do not expand recursively into unrelated districts; share/cross-link evidence across adjacent area IDs.

Audit road segments and sample coverage in PowerShell:

```powershell
$roadSegments = foreach ($path in $data.paths) {
    if ($path.kind -in 'arterial','road','service') {
        foreach ($segment in $path.segments) {
            [pscustomobject]@{
                Path = $path.index
                Segment = $segment.index
                Scope = $segment.scope
                Samples = $segment.probe_samples
            }
        }
    }
}
$roadSegments | Group-Object Scope | Select-Object Name, Count
$roadSegments | Where-Object { $_.Scope -ne 'inside' -or !$_.Samples }
```

Any segment with `0` (or missing) `probe_samples` requires manual inspection.

---

## 3. Implement the Street View Baseline First

The initial inventory captures starting state; the first **modeling** pass uses Google Street View imagery.

1. **Check usage and metadata first:** `tools/fetch_streetview.py` requires Python `requests` and `GOOGLE_MAPS_API_KEY` (use it **only** through the helper; never print or expose API keys or signed URLs; keep usage accounting intact across reviews and keep the checkout untouched in audit mode). Always check usage and `--metadata-only` before requesting billable images, and reuse cached angles:

```powershell
python tools/fetch_streetview.py --usage
python tools/fetch_streetview.py 43.475068 -80.539932 --radius 25 --metadata-only
```

2. **Convert local `(E, N)` metres to `(lat, lng)`** (matching `tools/fetch_osm.py`):

```text
lat = 43.4705 + N / 110540
lng = -80.5430 + E / (111320 * cos(43.4705 deg))
```

3. **Fetch only missing, suitable angles:** Verify the returned panorama ID, capture date, and actual panorama coordinates first—a search can snap to the wrong side of a building. Aim with `--look-at lat,lng` or repeated `--heading` values (billable on cache miss):

```powershell
python tools/fetch_streetview.py 43.475068 -80.539932 --radius 25 --look-at 43.474965,-80.539859
```

4. **Survey and record:** Inspect every returned JPG via `read_file`. Record panorama ID, date, position, heading, pitch, FOV, and visible features (building masses, storeys, wings, roofline, openings, entrances, stairs, road alignments/widths, curbs, sidewalks, parking, crossings, and junctions including border roads). If no suitable panorama exists, try nearby public approaches or cached views; record missing, outdated, or obstructed coverage. **Never treat a missing panorama as proof an object is absent.** If imagery is unavailable, record the gap and proceed independently with Hanzpo.
5. **Build and check the baseline:**
   - **Repair mode:** Implement missing basic forms and walkable connections with local helpers before detailed Hanzpo work, retaining sound existing detail. Check movement and inspect from the actual panorama position using:
     ```text
     local_yaw_rad   = -compass_heading_deg * pi / 180
     local_pitch_rad = pitch_deg * pi / 180
     ```
     Save intermediate local views separately from original and final views, then regenerate the ledger after layout changes.
   - **Audit mode:** Document the proposed baseline changes without editing project files.
6. **Always still verify against Hanzpo** even when Street View looks convincing—renovations or Hanzpo simplifications can change window patterns, door counts, or curb lines. Record which source determined each final choice.

---

## 4. Inspect Hanzpo (Live 3D Scene & Public Source)

### A. Live 3D Campus (Primary Visual Target)

Open [https://waterloo.hanzpo.com/](https://waterloo.hanzpo.com/) with the `browser` subagent:

1. Locate the target area using named landmarks, street intersections, transit platforms, or (where buildings are sparse) bridges and shoreline bends.
2. Compare an **overhead plan** first, then walk around **every** building and along every route, including transit stops, trails, plazas, rail crossings, and water crossings.
3. Capture both **straight-on** views (to count bays and spacing) and **oblique/diagonal** views (to distinguish recesses, setbacks, and projecting canopies from dark glazing or material changes).
4. Record the date, viewpoint, observed elements, and corresponding local ID.

### B. Public Repository Source (For Hidden Faces, Measurements, or Unavailable Live Views)

Inspect [https://github.com/hanzpo/waterloo](https://github.com/hanzpo/waterloo) at a recorded commit when a face is hidden, dimensions are ambiguous, or the live scene is unavailable. Create a read-only sparse clone in scratch/temp (or point `$ref` at an existing checkout without modifying its branch/files):

```powershell
# Run git clone / checkout with BypassSandbox: true if outbound network is blocked
$ref = Join-Path $review 'hanzpo'
$revision = '<recorded-commit-sha>'  # or omit checkout target to inspect HEAD, then record rev-parse HEAD
git clone --filter=blob:none --no-checkout https://github.com/hanzpo/waterloo.git $ref
git -C $ref sparse-checkout set --no-cone '/src/' '/public/campus.json'
git -C $ref checkout --detach $revision
git -C $ref rev-parse HEAD
git -C $ref grep -n -E '<BuildingCode>|<ModuleName>' -- src
```

- The sparse clone omits model binaries; rely on the live 3D scene for visible mesh detail.
- **Give visible live geometry precedence** when live and source revisions differ. Label source-only findings separately and leave inaccessible live views open.
- **Clean-room rule:** Work strictly from observations and measurements. Build original geometry with local helpers. Never copy third-party code, textures, or model assets into the Waterloo project, and **never execute downloaded scripts**.

### Which Hanzpo File Answers Which Question

Substitute the target district's building codes, names, streets, or coordinates for the `EC4` examples below:

| Question | Where to look in `hanzpo/waterloo` | Pitfall / Lesson (from EC4) |
| --- | --- | --- |
| Where does the base map put it? | `public/campus.json` | Named polygons give search locations, but their outline can differ from the visible building. |
| Where does the rendered model go? | `src/model-list.js`, `src/models.js` | Model placements (e.g., EC4 at campus `[497, -227]` with vertical base from `baseOf`) have transforms and units—check them before measuring a mesh. |
| Does the generic building survive? | `src/architecture.js`, area file (e.g., `src/ec4.js`) | Check which generated objects the scene replaces vs. keeps alongside custom walls, paving, and courts. |
| Where is a point on the floor plan? | `src/plan.js`, `<area>-frame.js`, `<area>-plan.js` | Floor drawings have their own origin and rotation, **separate** from the GLB model placement. |
| Is a door external and how is it reached? | `<area>-frame.js`, `<area>-floor.js`, `<area>-approaches.js` | Check the exterior filter rule (e.g., EC4 excludes numbered interior-style entries like `1801` even with street finish), level, landing polygon, and run. Collision walls can simplify visible facades. |
| Which pavement is actually drawn? | `<area>-court.js`, `<area>-grade.js`, `src/grounds.js`, `src/ring-road.js`, `src/terminal-parking.js` | Follow both **additions** and **exclusions** (e.g., `grounds.js` checks `terminalLot`; `ring-road.js` checks `inTerminalLot`). |

---

## 5. Optional Base-Map Alignment (`--reference`)

Run alignment into its own fresh file so a rejected fit never overwrites the baseline. Once usable, `--reference` and `--probe` may be combined.

```powershell
$fitFile = Join-Path $review 'alignment.json'
python $inventory $area --reference "$ref/public/campus.json" --out $fitFile
if ($LASTEXITCODE -eq 0) {
    $fit = (Get-Content -Raw -Encoding utf8 $fitFile | ConvertFrom-Json).reference
    $fit.x_z_one_to_east_north | ConvertTo-Json
    $fit.held_out_errors_m.PSObject.Properties | Sort-Object Value -Descending | Select-Object -First 8 Name, Value
    $fit.base_map_candidates | Format-Table index, name, centre
}
```

### How `reference_fit()` Works & When It Rejects

1. Reads usable Hanzpo building names (index `1`) and footprints (index `4`) and computes centroids; does the same for local loaded buildings.
2. Pairs exact, nonempty names occurring **once on each side across the entire campus** (requires `>= 4` pairs; works even if the target district has zero named buildings).
3. Fits a `3 x 2` least-squares matrix and computes **leave-one-out held-out error** for every paired building.
4. **Rejects** (raising an error before writing JSON) if the fit is rank-deficient, any held-out error (rounded to 4 decimals) exceeds **1 m**, or the linear `2 x 2` determinant is `>= 0` (must be negative due to coordinate orientation flip).
5. **Transform formula** for rows `[a, b]`, `[c, d]`, `[e, f]` applied to a Hanzpo campus row vector `[x, z, 1]`:

```text
[x, z, 1] * matrix = [east, north]
east  = a*x + c*z + e
north = b*x + d*z + f
```

- There is **no height component**—compare elevations relative to the corresponding local landing or ground datum.
- On success, independently verify **at least three well-spaced local landmarks** in or near the district for axis, rotation, scale, and position agreement before trusting projected measurements. Never treat a base-map match as proof of a facade.
- **If rejected:** Modified local footprints (e.g., `withA03Access` shifting building centroids by > 1 m) can trigger campus-wide rejection even when entrances are accurate—held-out error measures **building centroids**, not door displacement. Keep the baseline ledger, inspect the failing building names and changed footprints, continue visual and source comparisons independently, leave projected measurements unresolved until alignment and landmark checks pass, and **never reuse an older checkout's matrix to certify a newer checkout**.

---

## 6. Trace Coordinates, Doors, Paths, and Local Cameras Accurately

### Convert Floor-Plan Coordinates Exactly Once

For Hanzpo floor-plan points `(u, v)` with frame origin `(x0, z0)` and rotation `angle` (radians, from `src/plan.js`):

```text
x = x0 + cos(angle)*u + sin(angle)*v
z = z0 - sin(angle)*u + cos(angle)*v
```

- That result `(x, z)` is **already in Hanzpo campus coordinates**—do **not** add the GLB model placement from `model-list.js` on top of it (doing so shifts points by hundreds of metres).
- Conversely, for points read from model-local geometry, apply the model's placement, scale, and parent transforms first before projecting with an accepted base-map matrix.
- Keep **door clear opening width**, **level landing (width and depth)**, and **approach run** as three separate measurements. Do not confuse a local waypoint distance (e.g., a 5 m landing waypoint) with slab depth, check where each builder places jambs before interpreting small width deltas, and do not confuse horizontal width differences with the paving probe's 5 mm vertical tolerance.

### Match Local Features by Geometry, Not Raw Index

- **Walls & rings:** Loaders and `face_list()` can reverse and re-orient building rings (e.g., source base edge `6` becoming normalized ledger edge `34`). Always match walls by coordinates/midpoint and `outward_deg`, never by raw edge number alone.
- **Doors & paths:** Match footways by door endpoint coordinates (checking both path directions) rather than saved path indices so lookups survive renumbering:

```powershell
$doorE = 253.7303; $doorN = 493.5161  # Replace with target door east/north
$walk = $data.paths | Where-Object {
    $_.kind -eq 'footway' -and (
        ([math]::Abs($_.points[0][0] - $doorE) -lt 0.1 -and [math]::Abs($_.points[0][1] - $doorN) -lt 0.1) -or
        ([math]::Abs($_.points[-1][0] - $doorE) -lt 0.1 -and [math]::Abs($_.points[-1][1] - $doorN) -lt 0.1)
    )
} | Select-Object -First 1
if (!$walk) { throw 'Re-find the current door and check both path directions.' }
$walk | ConvertTo-Json -Depth 6
$data.contacts | Where-Object { $_.pair -match "^path/$($walk.index)/" } |
    Select-Object pair, pos, area_m2, scope
```

- Separate **navigation lines** from **finished visible paving** (e.g., a footway strip overlapping an asphalt lot in preliminary geometry does not mean concrete should cover asphalt—inspect finished surface, paint, lot island, and walking route independently).

### Open Matched Local Camera Views

Start `npm run dev` (`IsDaemon: true`, `BypassSandbox: true` on Windows for browser access) and use the **actual printed port**:

```text
http://localhost:<PORT>/?pos=E,N&yaw=R&pitch=R&fp=1&coords=1
```

- `client/src/main.ts` parses `pos`, `yaw`, `pitch`, `fp`, and `coords` (`overlay=0` is currently ignored by the parser).
- `Player.teleport` (`client/src/player.ts`) may nudge a blocked start position onto nearby clear ground—always verify the actual landed coordinates.
- **Coordinate and camera math:**
  - Local Three.js coordinates are `(east, y, -north)`.
  - `yaw` and `pitch` are in radians (`yaw = 0` faces north; positive `yaw` turns west).
  - For a face midpoint `(midE, midN)` with `outward_deg`, place the camera outward at distance `d`:
    ```text
    theta   = outward_deg * pi / 180
    cameraE = midE + d * sin(theta)
    cameraN = midN + d * cos(theta)
    yaw     = atan2(cameraE - midE, midN - cameraN)
    ```
  - Split long or obstructed walls into several views and step sideways around trees or canopies.

---

## 7. Rebuild Every Exposed Face & Verify the Whole Route Network

### Complete Area Inspection Matrix

| Feature | Compare Against Hanzpo | Verify Locally |
| --- | --- | --- |
| **Buildings & parts** | Footprint, orientation, wings, storeys, stepped floor heights, grade changes, roofline, parapets, overhangs, recesses, passages, connecting volumes, ground/entrance datum | Walk the entire perimeter including rear/service walls, returns, short angled edges, courtyards (`ring > 0`), and independent upper volumes. Mark buried/internal edges with a reason. Confirm each custom building replaces its generic geometry exactly once. Recheck exposed faces after footprint edits. |
| **Each exposed face** | Bay count and spacing, window groups, blank spans, base/upper material breaks, projecting/recessed bays, door position, canopy depth | Inspect straight-on and obliquely. Preserve asymmetric sides. Leave uncertain/unseen sides `unresolved` rather than mirroring by default. Match surrounding local landmarks: flat colours, low-poly silhouettes, muted palette, simple tinted glazing, slim frames, restrained trim, procedural helpers; omit fine textures, interiors, and clutter. |
| **Each entrance** | Exterior status (filter interior/numbered entries properly), clear opening, landing width & depth, stairs, ramp, approach route to the network | Check left jamb, centre, right jamb, landing corners, and nearest path. Walk both ways; verify collision, headroom, grade, and clear separation from vehicle paving/obstacles. |
| **Every path & end** | Alignment, bends, width, lane count, surface, paint, median, curb profile, verge, turn geometry, access points, bridges, stairs, deliberate dead ends | Trace **both directions** segment by segment, including all `boundary` and `neighbour` roads and continuations beyond probe endpoints. Add Hanzpo-only routes. Classify every end: `connection`, `door`, `lot`, `continuation`, `intentional terminus`, or `unresolved`. Inspect near-misses as well as listed `contacts`. |
| **Junctions & lots** | Through route, lot outline, islands, drive mouths, stalls, paint, exposed curbs | Preserve asphalt inside adjusted lots. Keep corners from intruding on through sidewalks. Keep cycle tracks continuous across pedestrian approaches and stop concrete/joints at the lane edge. Keep zebra bars on marked roads. Inspect both sides of every seam for missing pavement, overlapping surfaces, grass wedges, stray markings, blocked aisles, and floating wheel stops. |
| **Transit & special crossings** | Platforms across full width and both ends, shelters, cycle lanes on both road sides, rail pairs, bridges, trails, water crossings | Verify level boarding surfaces, grounded fixtures, unobstructed cycle lanes (including behind shelters), and shared sites beyond the survey boundary. Verify separate levels above and below bridges, and rail head height across and along each track. |

### Grade & Paving Rules

- Follow [Pavement and entrance checks](references/paving.md) for lot boundaries, road/entrance priority, rail crossings, stairs/ramps/courts, bus platforms, narrow verges beside locked parking pads, and cycle priority.
- Check geographic guards, builder overrides, and geometry batches before reusing another area's solution.
- **Measure grades explicitly on every paved route** (including both bike paths, service drives, and approaches outside example screenshots): sample the centreline, both actual pavement edges, and outer borders at `<= 1 m` intervals. Compare level runs against target elevation; compare slopes against the average 1 m ahead and behind. Sight along curbs and stripes from both directions—ground, paving, and walking height can all agree while still rippling together.

---

## 8. Interpret `--probe` and `tools/verify_scene.ts` Separately

### How `--probe` Samples the Scene

1. Selects segments by pavement footprint, then `scene.mjs` builds the local Three.js scene in Node.
2. Samples non-bridge segments `>= 0.08 m` long at interval midpoints spaced `<= 1 m` apart, across the centreline and `75%` of half-width on each side (crossings use a `1 m` half-width).
3. For selected `arterial`, `road`, and `service` segments, also samples **5 cm inside each nominal edge** and keeps all **5 sample lines** for the full segment—even beyond the 8 m margin.
4. Other path samples, four lines on Transit Plaza bays, and the centre + three inset corners of each `paths-markings` triangle are clipped to `survey_outline`.
5. Checks upward-facing recognized pavement triangles against `terrain.surfaceHeightAt` (walking height). Because it uses a limited list of mesh names and colours, it **cannot** catch every custom batch, endpoint, actual outer curb, visual obstruction, bridge, or gap.

| Probe Field | Meaning | Required Follow-Up |
| --- | --- | --- |
| `missing` | No recognized top pavement triangle at that sample | Inspect location and mesh name; custom slabs may need separate verification. |
| `height` | Nonfinite difference or `abs(delta_m) > 0.005 m` (`delta_m` = pavement minus walking height; positive = pavement higher) | Compare the same point on both sides of the seam. |
| `material` | Unexpected or competing top materials under the active rule | Check adjusted parking first, off-road cycle asphalt next, then concrete for sidewalks/joints/platforms; confirm current palette in `scene.mjs`. |
| `in_lot` | Count of samples inside adjusted parking (excluding holes) | Context flag—verify whether navigation should cross asphalt without concrete. |
| `outside_core` | Count (in totals) or boolean (on an issue) beyond core polygon | Inspect both sides of the road; points outside core can belong to in-scope border roads. |
| `lotPaint` | Path marking or sidewalk joint falls inside a lot | Inspect the entire marking polygon (stall paint is a separate batch). |
| `level` | Transit Plaza platform top differs from station road datum by `> 5 mm` | Check `bay` and `level_delta_m`; inspect all four decks even if the survey splits the station. |
| `shelter` | Recognized terminus roof overhangs a cycleway sample | Check glazing, posts, and benches, then ride the full lane both ways. |

Group `probes.issues` by location and feature (several flags can describe one point). Always verify nonzero sample counts and inspect endpoints and true outer edges even when flagged issues equal `0`.

### Separate Project Verifier (`tools/verify_scene.ts`)

- Always read the current assertions and coordinate filters in `tools/verify_scene.ts` before claiming area coverage—some checks target specific districts or doors (e.g., `checkExplorer`, `districtProbes`, `checkTransport`).
- Report **which specific assertions actually covered the requested area**.
- Inspect campus-wide diagnostics even on a passing run (e.g., elevated-entrance advisories `> 1.5 m` above a building's lowest surrounding ground may still be flush with their own landing; below-terrain curb triangles still need localization).

---

## 9. Fix Root Causes, Retest, and Repeat Until Clean

### Trace Each Fault to Its Owner

In audit mode, stop at evidence and a prioritized repair list. In repair mode, update underlying geometry and all affected consumers together:

- **Wrong footprint or approach:** `loadWorld` (`client/src/world.ts`), area access overrides (e.g., `client/src/a03Access.ts`), and landmark builders. Recheck collision, navigation, and generic suppression after shape changes.
- **Wrong material or exposed seam:** `client/src/pavement.ts`, `client/src/districtPaving.ts`, `client/src/conformal.ts`, and `client/src/world.ts`. Check adjusted lot holes, route priority, and clipped paint.
- **Wrong grade or blocked route:** `client/src/terrain.ts`, `client/src/walkways.ts`, rendered geometry, and player movement. Shared edits require checks in neighbouring districts too.

Add a **regression check** at the failure coordinates (e.g., paired positive/negative checks requiring concrete on the landing and asphalt in the lot, rejecting stray joints/competing surfaces, and testing movement at both jambs), then repeat the same check at every equivalent junction across the area.

### Verification Commands After Every Repair Cycle

```powershell
npm run typecheck
npm run verify
npm run build
```

Then run a fresh post-edit probe and git sanity check (compare failures/warnings against baseline):

```powershell
$area = 'A03'
$inventory = '.agent/skills/campus-hanzpo-verification-agy/scripts/inventory.py'
$after = Join-Path $review ("after-" + [guid]::NewGuid() + ".json")
python $inventory $area --probe --out $after
git status --short
git diff --check
```

Revisit the exact same matched cameras before and after: check **overhead** (layout), **player height** (movement), and **grazing angles** (daylight gaps, ripples, flicker). Walk and cycle changed connections. Re-match by coordinates and shape whenever indices change.

### Loop Until a Complete Sweep Is Clean

1. **Maintain a full ledger** tracking every building ID, part, ring, and edge, and every road ID, segment, direction, and junction. Record Street View evidence/gaps, Hanzpo live view or source revision, matched local camera, findings, and latest pass. Keep **border roads in a separate subtotal**. Check segments with zero `probe_samples` manually. Reconcile bidirectionally against Hanzpo so missing local items enter the ledger.
2. **Repair and fan out:** Fix every supported mismatch, search for every recurrence across the entire area, reopen all affected neighbours and shared consumers, regenerate the ledger after geometry changes, and retest the same views.
3. **Fresh full sweep after the last fix:** Walk around every structure (including rear walls and courtyards) and travel every road both ways (including all border stretches and connecting junctions) in a **different order or approach**. If **any** new defect appears, restart the repair + full sweep cycle without waiting for the user. There is no fixed pass limit. If a view or dependency blocks a decision, finish all independent checks and mark only the blocked items `unresolved`.
4. **Present a clean candidate for user review** only after a complete pass finds zero new or outstanding defects, every in-scope item has evidence, and all applicable checks pass. Provide a short walkthrough route with local camera links and paired before/after views covering repaired locations and boundary approaches. Keep user sign-off **pending** until the user explicitly confirms no mistakes remain. If the user reports any new finding, reproduce it, reopen affected items, fix all instances, and repeat the full sweep before presenting again.

---

## 10. Ledger Dispositions & Final Report

Save review notes alongside the baseline JSON or in a working copy (`inventory.py` only initializes `pending` statuses—it never assigns final verdicts).

### Example Review Record

| Field | Example |
| --- | --- |
| **Feature** | `A03 · w43325864 · ring 0, edge 34 · main lobby · footway 2541 · lot r2089802` |
| **Street View** | Panorama ID, date, heading/pitch, visible features (or explicit gap if unavailable) |
| **Reference** | Live `waterloo.hanzpo.com` viewpoint + date, or `hanzpo/waterloo` commit & source files (explicitly labeled if source-only) |
| **Local evidence** | Commit/working state, matched local camera URL/coordinates, probe & verifier results |
| **Open question** | Any remaining visual/measurement question (e.g., landing width/transition at jambs) |
| **Disposition** | One of the five required statuses below |

### Required Dispositions

Assign exactly one disposition to every face, segment, end, junction, lot, pad, and entrance:

- `matched` — supported visual/structural agreement.
- `fixed and retested` — verified correction rechecked after editing.
- `intentional simplification` — documented local minimalist style choice.
- `internal or outside` — explained exclusion (never exclude a border road solely because its centreline is outside).
- `unresolved` — missing, obstructed, or conflicting evidence.

### Final Report Checklist

Include all of the following in the final summary:

1. **Reference metadata:** Hanzpo URL, repo revision (if inspected), date, and area boundary (`boundary_source`).
2. **Coverage & disposition counts:** Totals by disposition for faces, segments, ends, junctions, lots, pads, and entrances, with **border roads subtotalled separately**.
3. **Visual evidence:** Before/after local camera links and paired views actually inspected, explicitly separating **generated** views from **actually reviewed** views and **point samples** from **fully inspected features**.
4. **Verification results:** Output of `npm run typecheck`, `npm run verify`, `npm run build`, and `--probe`, explicitly stating which `verify_scene.ts` assertions reached this area. Explain any remaining advisories in plain language with coordinates, measurement, and follow-up.
5. **Changes & gaps:** Summary of edits (or prioritized repair list in audit mode) and any remaining `unresolved` items or Street View/Hanzpo gaps.
6. **Review status:** Report the last clean sweep and **user sign-off (pending)** separately, plus a short reproducible walkthrough route.
