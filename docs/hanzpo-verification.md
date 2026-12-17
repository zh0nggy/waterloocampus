# How the Hanzpo verification skill checks a campus area

**Build the basic area from Street View first. Then compare every exposed building face and every road against Hanzpo, fix differences and repeat the full review.** Include roads on the boundary and up to 8 m outside it on every side. Once a complete sweep is clean, you get a walkthrough for final sign-off.

The reviewer compares the two campuses. The only Hanzpo file the inventory script reads is `public/campus.json`, and only when you supply `--reference`. A successful run cannot tell you that a window, door, path or entire district looks like Hanzpo.

This guide follows `campus-hanzpo-verification` as inspected on 2026-12-17. It uses **A03, East Campus South & Bus Terminus**, and follows **East Campus 4 (EC4)** down to one doorway. The examples distinguish the working files, which include uncommitted A03 changes, from local commit `7cc18b6`. Hanzpo examples use [revision `c237f94`](https://github.com/hanzpo/waterloo/tree/c237f945df6870f79e732f06eaafb5b1c4a7f972). These are source and measurement examples. A live visual review is still required.

| If you want to… | Start here |
| --- | --- |
| Run the skill and understand the JSON | [Choose the area](#1-choose-the-workflow-and-define-the-area) · [Make a baseline](#2-find-the-skill-and-make-a-baseline) |
| Check what the first implementation includes | [Border roads](#which-roads-count) · [Street View model](#build-the-basic-street-view-model) |
| See exactly how the repository is used | [Read Hanzpo's source](#3-read-hanzpo-from-the-outside-in) · [Align the maps](#4-optionally-align-the-two-base-maps) |
| Work through a real example | [Trace the EC4 lobby](#5-follow-one-entrance-all-the-way-through) · [Repeat across the area](#6-repeat-the-review-across-the-area) |
| Decide whether a feature passes | [Interpret the checks](#7-interpret-the-probe-and-the-project-verifier-separately) · [Retest and report](#8-fix-the-cause-retest-and-record-the-decision) |

## 1. Choose the workflow and define the area

In Codex, use one of these prompts.

```text
$campus-hanzpo-verification A03 audit only
$campus-hanzpo-verification A03
$campus-hanzpo-verification A03 audit only, just the EC4 main lobby and its route to the parking aisle
```

The first requests findings and a prioritized repair list. The second also authorizes supported corrections and retesting. The third narrows the review. By default a screenshot identifies a symptom to look for across the whole area. With multiple IDs, keep separate records and cross-reference shared junctions.

The `campus-hanzpo-verification` skill starts with Street View, uses the [live 3D campus](https://waterloo.hanzpo.com/) as the final visual reference and keeps the Waterloo project's minimalist style, navigation and gameplay. If the sources disagree, record both observations, respect any explicit user direction and otherwise follow visible Hanzpo geometry. Treat details supported only by Street View as provisional when the Hanzpo view is unavailable.

Run the local commands from the Waterloo project root in PowerShell. For an audit, keep the checkout untouched and use a disposable copy for file-producing tests. Include any working edits you intend to examine in that copy.

```powershell
git status --short
git rev-parse HEAD
git diff --stat
git diff --cached --stat
$area = 'A03'
Select-String -Path README.md -SimpleMatch "**$area "
```

Read relevant diffs and untracked files too. Record the [README area row](../README.md#campus-verification-areas-a01a28), [map boundary](campus_verification_areas.png), nearby landmarks, modules and starting view. A03 starts at `?pos=181,530`. Start with `terminus.ts`, `eastCampus.ts` and `streetscape.ts` under [client/src/landmarks](../client/src/landmarks/). Capture the local scene before changing anything.

## 2. Find the skill and make a baseline

The repository ignores `.agents/`. A fresh clone may need the personal installation. The two copies on the machine used for this guide had identical instructions, paving notes, scripts and area data.

```powershell
$skill = '.agents/skills/campus-hanzpo-verification'
if (!(Test-Path "$skill/scripts/inventory.py")) {
    $skill = Join-Path $HOME '.codex/skills/campus-hanzpo-verification'
}
$inventory = Join-Path $skill 'scripts/inventory.py'
Get-Content "$skill/SKILL.md"
Get-Content "$skill/references/paving.md"
python -c "import numpy, shapely; print(numpy.__version__, shapely.__version__)"
node -p "typeof fetch + ' / esbuild ' + require('esbuild').version"
```

You need Python with NumPy and Shapely 2, Node with `fetch`, and the Waterloo project's dependencies. Both inventory modes use Node and esbuild. Keep the commands in the same PowerShell session.

```powershell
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

The JSON is the **ledger**, a list of things to review. Omit `--probe` for a faster list without surface measurements. The helper creates a new file exclusively, so choose a fresh filename on every run. Keep the baseline even if you subsequently try alignment.

### What happens inside the helper

1. **Choose the boundary.** In `scripts/inventory.py`, `boundary()` converts the hand-traced pixels in `scripts/areas.json` to metres. It looks for an exported `A03_POLY` array in [terrain.ts](../client/src/terrain.ts). If found, that becomes the core. Otherwise the map trace becomes the core. Check `boundary_source` before treating a border as precise.
2. **Load the local world.** `local_world()` bundles `scripts/scene.mjs` in memory. Node reads the local data through [loadWorld](../client/src/world.ts). In the working files the loader applies A01, A02 and A03 access changes in order. The helper adjusts lots for sidewalks, connects them to roads and computes path widths. Reading raw `world.json` alone misses edits such as the EC4 door paths.
3. **Include the seams.** The inventory searches the union of the map trace and core, expanded by **8 m**. The JSON stores the core as `outline`, the expanded polygon as `survey_outline` and the margin as `margin_m`. A feature can be `inside`, touch or cross the core as `boundary`, or sit nearby as `neighbour`. Scope is computed separately for a path's centreline and each segment's pavement strip.
4. **Enumerate walls.** `face_list()` orients each polygon and emits every nonzero edge. Ring 0 is the exterior. Higher rings bound holes such as courtyards. Each face has endpoints, an edge index, an outward bearing and a pending status. Check `parts` separately. An internal seam between two parts may have no exposed wall.
5. **Enumerate routes.** A segment with index `j` joins `points[j]` and `points[j+1]`. The helper buffers it by the half-width with flat ends. It records open path ends in range and searches for intersections among strips, adjusted lots and known pads. Each `contacts` row has a pair, a representative point and an approximate overlap area. A zero area may mean a touch. A gap may generate no row at all.
6. **Reconcile the list.** Check [landmark registration](../client/src/landmarks/index.ts), custom builders, suppressed generic objects and the rendered scene. Explicit pads cover service aprons, CMH plaza, E7 court and Transit Plaza bays. Add other slabs, elevated decks, upper volumes, bridge approaches and anything seen only in Hanzpo. Check each custom replacement appears exactly once.

For the working A03 snapshot the helper returned **12 buildings, 132 paths containing 419 selected segments, 8 lots, 4 pads, 25 entrances, 225 ends and 848 contact pairs**. Nine buildings were inside, one crossed the boundary and two were neighbours. That explains why simply comparing 12 with the README's nine would give a misleading result.

### Which roads count?

Imagine a road running parallel to the north edge with its centreline 10 m beyond it and a half-width of 4 m. The near pavement edge is only 6 m outside, so **the whole road width counts**, including the far curb 14 m away. The same rule applies to every edge, including diagonal borders and corners. Include roads crossing the area with both endpoints outside. Check for roads visible only in Hanzpo or Street View too.

Follow the qualifying stretch in both directions to the next stable intersection or real end. Inspect both sidewalks, bike lanes, curb cuts, median, markings, parking entrances and crossings. Add any continuation beyond the automatic samples to the review notes. Keep unrelated branches for their own area. When two areas share a road, link the same evidence from both ledgers.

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

The A03 test returned **178 inside, 24 boundary and 19 neighbour road segments**. All 221 had samples. Service segment `71/27`, for example, lay outside the core and received 65 samples. A zero count calls for separate inspection. Without `--probe`, the sample field is absent.

### Build the basic Street View model

The first inventory records the starting state. The first **modeling** pass uses actual Street View images. For an audit, record the proposed baseline and keep project files unchanged. Reuse existing observations and cached views. Check usage before new requests. The [Street View helper](../tools/fetch_streetview.py) needs Python `requests` and a configured `GOOGLE_MAPS_API_KEY` for network requests. Never paste the key into commands, logs or reports. Keep usage accounting intact across reviews.

Use the projection in [fetch_osm.py](../tools/fetch_osm.py). For local metres `(E,N)`, latitude is `43.4705 + N / 110540` and longitude is `-80.5430 + E / (111320 × cos(43.4705°))`. For example, start from the EC4 aisle at approximately `(247.818,504.964)` and aim toward the main entrance.

```powershell
python tools/fetch_streetview.py --usage
python tools/fetch_streetview.py 43.475068 -80.539932 --radius 25 --metadata-only
```

Check the returned panorama ID, date and actual position. A search can land on the wrong side of a building. If the panorama is suitable and image requests are authorized, fetch the missing angle. This example can request a billable image on a cache miss.

```powershell
python tools/fetch_streetview.py 43.475068 -80.539932 --radius 25 --look-at 43.474965,-80.539859
```

1. Open the returned JPG. Record the panorama ID, date, position, heading, pitch, field of view and visible features. Reuse the angle for retesting. If there is no suitable panorama, try a nearby public approach or an existing cached view. Record gaps, old imagery and obstructions. Continue the Hanzpo checks independently if Street View is unavailable.
2. Establish the building footprint, orientation, major wings, storeys, roof shape, openings, entrances and stairs. Lay out the roads, widths, bends, sidewalks, crossings, service drives and parking access, including the expanded border. Preserve correct existing geometry. Model basic shapes with local helpers and keep walkable surfaces connected.
3. Check the first implementation from the actual panorama position. For a compass heading in degrees, local yaw is `-heading × π / 180`. Convert pitch to radians too. Save intermediate views separately from the original and final views. Regenerate the ledger after layout changes.
4. Compare the result with Hanzpo even when the Street View match looks convincing. A newer renovation or a simplification in the reference can change a window pattern, door count or curb line. Record which evidence determined the final choice.

## 3. Read Hanzpo from the outside in

Start on the [live campus](https://waterloo.hanzpo.com/). Locate the same district using a street intersection, transit platforms and distinctive buildings. Compare an overhead view first. Then walk around each building, recording the date, viewpoint, landmark, local ID and what is visible. A straight-on view helps count bays. A diagonal view reveals whether a dark band is glazing, a recess or a projecting canopy.

Use the [public repository](https://github.com/hanzpo/waterloo) to investigate hidden faces, ambiguous measurements or an unavailable live view. Record the commit. If a source revision and the visible live scene disagree, the skill gives the visible scene priority. Label evidence available only in source and leave inaccessible views open.

Use an existing reference checkout, or create a small read-only reference for the example. These commands fetch source and the base map without installing or running the Hanzpo application.

```powershell
$ref = Join-Path $review 'hanzpo'
$revision = 'c237f945df6870f79e732f06eaafb5b1c4a7f972'
git clone --filter=blob:none --no-checkout https://github.com/hanzpo/waterloo.git $ref
git -C $ref sparse-checkout set --no-cone '/src/' '/public/campus.json'
git -C $ref checkout --detach $revision
git -C $ref rev-parse HEAD
git -C $ref grep -n -E 'EC4|eastCampusFour|ec4Frame' -- src
```

For an existing checkout, set `$ref` to its path and record its actual revision and status. Leave its branch and files alone. The sparse example omits model binaries. Use the live scene to check visible detail. Keep third-party scripts, models and textures out of the Waterloo project and do not execute downloaded scripts.

### Which reference file answers which question?

Follow the calls in the pinned [Hanzpo source directory](https://github.com/hanzpo/waterloo/tree/c237f945df6870f79e732f06eaafb5b1c4a7f972/src). For another district, substitute its building code, name, street or nearby coordinates.

| Question | Where to look | What EC4 teaches |
| --- | --- | --- |
| Where does the base map put it? | `public/campus.json` | A named polygon gives a search location. Its outline can differ from the visible building. |
| Where does the rendered model go? | [model-list.js](https://github.com/hanzpo/waterloo/blob/c237f945df6870f79e732f06eaafb5b1c4a7f972/src/model-list.js), `models.js` | The EC4 model is placed at campus `[497, -227]` with its vertical base from `baseOf`. Check model transforms and units before measuring a mesh. |
| Does the generic building survive? | `architecture.js`, `ec4.js` | The EC4 branch calls `eastCampusFour` and continues past the generic branch. Follow its walls, paving and court calls alongside the loaded model. |
| Where is a point on the floor plan? | `plan.js`, `ec4-frame.js`, `ec4-plan.js` | The floor drawing has its own origin and rotation. The model placement and floor origin are different. |
| Is a door external and how is it reached? | `ec4-frame.js`, `ec4-floor.js`, `ec4-approaches.js` | Check the exterior filter, level, landing polygon and run. A collision wall alone can simplify the visible facade. |
| Which pavement is actually drawn? | `ec4-court.js`, `east-grade.js`, `grounds.js`, `ring-road.js`, `terminal-parking.js` | Follow both additions and exclusions. For instance, `grounds.js` checks `terminalLot` before drawing a generic lot, and `ring-road.js` checks `inTerminalLot` when filtering segments. |

## 4. Optionally align the two base maps

Run alignment separately so a rejected fit leaves the baseline available. You can combine `--reference` and `--probe` once the reference is usable.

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

Here is what `reference_fit()` actually tests.

1. Read each usable Hanzpo building's name at index 1 and footprint at index 4. Compute polygon centroids. Do the same for the local loaded buildings.
2. Pair exact, nonempty names that occur once on each side **across the entire campus**. At least four pairs are required. The selected area can have no named buildings.
3. Fit a 3-by-2 matrix by least squares. Leave one pair out, fit the others and measure the distance between the predicted and actual local centre for the omitted building. Repeat for every pair. This tests how well the other buildings predict that one.
4. Reject a rank-deficient fit, any reported held-out error above **1 m**, or a nonnegative determinant for the linear part. The expected sign reflects the change of coordinate orientation. The script rounds errors to four decimal places before testing the maximum.
5. On success, transform the base polygons and return the index, name and centre of those intersecting the search extent. Independently confirm at least three well-spaced landmarks in or near the district. Look for rotation, scale and axis mistakes before using a projected measurement.

For a matrix with rows `[a,b]`, `[c,d]`, `[e,f]`, the input is a **row** in Hanzpo campus coordinates.

```text
[x, z, 1] × matrix = [east, north]
east  = a*x + c*z + e
north = b*x + d*z + f
```

The matrix has no height component. Compare vertical dimensions relative to a corresponding landing or ground level. A good fit establishes base-map alignment only.

### What happened when we ran it

| Waterloo input with the same Hanzpo revision | Result |
| --- | --- |
| Disposable copy of committed `7cc18b6` | Passed with 153 controls, a maximum held-out error of 0.009 m and six A03 base-map candidates. The helper used the approximate map trace. |
| Working files including A03 access changes | Rejected. Held-out errors included East Campus 2 at 2.6447 m, East Campus 4 at 1.2051 m and East Campus 5 at 1.5722 m. The core came from `terrain.ts`. |

The working `withA03Access` replaces several local footprints before matching. Changing a footprint can move its centroid even when the intended entrance is correct. The errors above measure **building centres**, never the displacement of a specific door. Because controls are campus-wide, switching to another area can produce the same failure.

On rejection the helper raises an error before writing the JSON. Keep the local ledger, inspect the failing names and changed footprints, check both revisions and re-establish the coordinate frame. Continue visual and source comparisons independently. Leave projected measurements unresolved until the fit and local landmark checks hold. Do not reuse the older matrix as certification for a newer checkout.

## 5. Follow one entrance all the way through

### A. Find the real exterior opening in Hanzpo

In [ec4-plan.js](https://github.com/hanzpo/waterloo/blob/c237f945df6870f79e732f06eaafb5b1c4a7f972/src/ec4-plan.js), find `Main lobby` in `entries`. Its plan coordinates are `(38.803, 3.168)`, level 3.557 m and clear frame width 1.935 m. Another entry called `1801` has the same first coordinate and the same street finish. Should that count as a second outside door?

Read [ec4-frame.js](https://github.com/hanzpo/waterloo/blob/c237f945df6870f79e732f06eaafb5b1c4a7f972/src/ec4-frame.js). It classifies a door as outside only for a street finish and a name that does **not** start with a digit. That excludes `1801`. Applying the rule gives six outside entries. Compare their positions one at a time. Matching the total could conceal a missing west exit and a duplicated lobby.

### B. Convert the plan point exactly once

EC4's floor frame uses origin `(457.855, -247.3)` and angle `-0.00458` radians. [plan.js](https://github.com/hanzpo/waterloo/blob/c237f945df6870f79e732f06eaafb5b1c4a7f972/src/plan.js) gives the following conversion for a plan point `(u,v)`.

```text
x = x0 + cos(angle)*u + sin(angle)*v
z = z0 - sin(angle)*u + cos(angle)*v

Main lobby (38.803, 3.168) → Hanzpo campus (496.6431, -243.9543)
```

That point is already in the Hanzpo campus frame. Adding the GLB placement `[497, -227]` again would move it hundreds of metres. For a point read from model-local geometry instead, apply the relevant model and parent transforms first. Only after reaching campus coordinates may you apply an accepted base-map matrix from step 4.

Now read [ec4-approaches.js](https://github.com/hanzpo/waterloo/blob/c237f945df6870f79e732f06eaafb5b1c4a7f972/src/ec4-approaches.js). The lobby landing spans plan `u = 36.363…41.243` and `v = 1.789…3.168`. That gives **4.88 m of landing width** and **1.379 m of depth**. A 3.731 m run continues from the outer lip. Keep the door opening, level landing and approach as three separate measurements.

### C. Find the corresponding local wall and door

In the working [a03Access.ts](../client/src/a03Access.ts), `eastPlans` maps EC4 to `w43325864`. The `eastDoors` call for the main door selects base edge 6, halfway along, with width 1.95 m and a landing waypoint 5 m outward. [eastCampus.ts](../client/src/landmarks/eastCampus.ts) uses that record to place the frame, glazing and canopy. The 5 m is a distance to a waypoint. It does not say that the level slab is 5 m deep.

```powershell
$ec4 = $data.buildings | Where-Object id -eq 'w43325864'
$ec4.faces | Where-Object { $_.ring -eq 0 -and $_.edge -eq 34 } | Format-List
$data.entrances | Where-Object {
    [math]::Abs($_.pos[0] - 253.7303) -lt 0.1 -and [math]::Abs($_.pos[1] - 493.5161) -lt 0.1
} | Format-List
```

**Why edge 34 when the code says 6?** The working loader reverses the 42-point EC4 base ring. The helper also normalizes orientation. In this ledger the endpoints are `(256.503, 494.902)` and `(250.958, 492.130)`. Their midpoint is `(253.730, 493.516)`, the local main entrance. Always match geometry and direction before using an edge number.

The local width parameter exceeds the reference clear frame by 15 mm. Check where each builder puts its jambs before interpreting that as a clear-opening difference. The paving probe's 5 mm height threshold has no bearing on this width comparison.

### D. Trace the footway to its receiving surface

Find the path by its door endpoint. This survives path renumbering better than looking up a saved index.

```powershell
$walk = $data.paths | Where-Object {
    $_.kind -eq 'footway' -and
    [math]::Abs($_.points[0][0] - 253.7303) -lt 0.1 -and
    [math]::Abs($_.points[0][1] - 493.5161) -lt 0.1
} | Select-Object -First 1
if (!$walk) { throw 'Re-find the current door and check both path directions.' }
$walk | ConvertTo-Json -Depth 6
$data.contacts | Where-Object { $_.pair -match "^path/$($walk.index)/" } |
    Select-Object pair, pos, area_m2, scope
```

The working example gives the following chain, in local east/north metres.

```text
EC4 main door       (253.730, 493.516)
  ↓ footway 2541, segment 0
landing waypoint    (251.494, 497.988)
  ↓ footway 2541, segment 1
aisle connection    (247.818, 504.964) → service path 570
```

Seven contact pairs include the bend between the footway segments, four contacts with service path 570 and two with lot `r2089802`. The second footway strip overlaps the lot by about 28.388 m² in the preliminary geometry. **How much concrete actually covers the asphalt?** A navigation line may continue across asphalt after visible concrete stops. Check the finished surface, paint, lot island and walking route independently.

### E. Open the matching local view

Run `npm run dev` and use the port it prints. For the working example try this first-person URL, substituting the actual port.

```text
http://localhost:5173/?pos=251.494,497.988&yaw=-2.678&pitch=0&fp=1&overlay=0&coords=1
```

This is a calculated starting view from the landing toward the door. Confirm the actual position. [Player.teleport](../client/src/player.ts) can move a blocked start to nearby clear ground. [main.ts](../client/src/main.ts) reads `pos`, `yaw`, `pitch`, `fp` and `coords`. The skill includes `overlay=0` in its example, but this version of the URL parser does not use that switch.

For any other face, let `θ = outward_deg × π / 180`. From the midpoint move a distance `d` by `(d sin θ, d cos θ)` in east/north. Look back with `yaw = atan2(cameraEast − targetEast, targetNorth − cameraNorth)`. Yaw zero faces north, and positive yaw turns west. Three.js stores the point as `(east, height, -north)`. Split a long wall into several views and move sideways if a tree or canopy hides the return.

## 6. Repeat the review across the area

| Item | What to compare with Hanzpo | What to test locally |
| --- | --- | --- |
| Building and parts | Footprint, orientation, storeys, stepped wings, roofline, passages and ground level | Walk around the entire perimeter. Check independent upper floors, service walls, corners and courtyards. Mark buried or internal edges with a reason. |
| Each exposed face | Count bays, blank spans, window groups, material changes, setbacks and canopies | Compare straight on and obliquely. Preserve asymmetric sides. Leave an unseen rear face unresolved. |
| Each entrance | Exterior status, opening, landing, stairs, ramp and route to the street | Check left jamb, centre, right jamb, landing corners and nearest path. Walk both ways and check collision, grade and headroom. |
| Every path and end | Street, drive, sidewalk, crossing, trail or cycle lane, including deliberate dead ends | Follow both directions. Classify the end as connection, door, lot, continuation, intentional terminus or unresolved. Inspect near misses as well as listed contacts. |
| Junctions and lots | Through route, lot outline, islands, access, stalls, paint and exposed curbs | Check both edges of each opening. Look for missing pavement, overlapping surfaces, grass wedges, stray markings, blocked aisles and floating wheel stops. |
| Transit and special crossings | Platforms, shelter positions, both cycle lanes, rail pairs, bridges, trails and water crossings | Check platform ends and width, bike clearance and the road crossing. Verify separate levels above and below bridges. Check rail height across and along each track. |

For grades, sample the centre, both actual edges and outer borders at intervals of 1 m or less. On level surfaces compare against the target elevation. On slopes compare each height with the average 1 m ahead and behind. Repeated deviations can expose a ripple even when the player follows the mesh perfectly. Sight along the curb from both directions and inspect narrow grass strips beside locked parking pads.

## 7. Interpret the probe and the project verifier separately

With `--probe`, the helper first selects segments by pavement footprint, then `scene.mjs` builds the local Three.js scene in Node. It samples non-bridge segments at least 0.08 m long at interval midpoints spaced at most 1 m apart. Each station samples the centre and 75% of the half-width on either side. Crossings use a 1 m half-width. For each selected arterial, road and service segment, it also samples **5 cm inside each nominal edge** and keeps all five lines for the whole segment, even beyond the margin. Other path samples, four lines on Transit Plaza bays and the centre and three inset corners of each `paths-markings` triangle are limited to the expanded survey polygon.

The script checks selected upward-facing triangles at each sample, interpolates their heights and records the top materials. It compares the top with `terrain.surfaceHeightAt`, the walking height. This is a geometry test with a limited list of mesh names and colours. It cannot see every custom batch, endpoint, outer curb, visual obstruction or gap.

| Field | Meaning | First follow-up |
| --- | --- | --- |
| `missing` | No recognized top pavement at that sample | Inspect the location and mesh name. A custom slab may need a separate check. |
| `height` | Nonfinite difference or absolute difference over 0.005 m | `delta_m` is pavement minus walking height. Positive means the pavement is higher. Compare the same spot on both sides of the seam. |
| `material` | Unexpected or competing top materials under the applicable rule | Check adjusted parking first, cycle asphalt off-road next, then concrete for sidewalks, joints and platforms. Confirm the current palette. |
| `in_lot` | Count of samples inside adjusted parking, excluding holes | This is context. Check whether the navigation route should continue across asphalt. |
| `outside_core` | Count of samples beyond the original polygon, or a true/false marker on one issue | Review the location and both sides of the road. A point outside the core can be on an in-scope border road. |
| `lotPaint` | A path marking or sidewalk joint lies in a lot | Inspect the entire marking polygon. Stall paint is a separate batch. |
| `level` | Platform top differs from the station road datum by more than 5 mm | Check `bay` and `level_delta_m`. Inspect all four decks even if the survey splits the station. |
| `shelter` | A recognized terminus roof is above a cycleway sample | Check glazing, posts and benches, then ride the full lane in both directions. |

Group `probes.issues` by location and feature. Several flags can describe one point. Confirm the route actually has samples. Inspect the endpoints and true outer edges separately even when there are zero issues.

The separate [project verifier](../tools/verify_scene.ts) builds the local scene and runs assertions. Read the current coordinate filters and named checks before claiming coverage. In the example working files, `checkExplorer` expects 25 East Campus doors, tests routes from Transit Plaza to each landing, checks landing clearance and measures the sill at three positions 0.25 m outside the wall. `districtProbes` adds pavement samples 0.28 m outside the doors. `checkTransport` also checks the EC4 lobby island at `(252,497)` for parking intrusion.

| Measurement from the working snapshot | Result | What remains open |
| --- | --- | --- |
| Expanded skill probe for A03 | 69,247 samples, including 22,975 outside the core, zero flagged points | Visual coverage, missing reference-only features, actual curbs, bridges, continuations and custom geometry |
| Project scene verifier in a disposable copy | Passed, with 14,855 A03 pavement samples matching movement within 5 mm | This uses a different sample set. Neither count measures facade coverage. |
| Campus-wide diagnostics on that passing run | 47 elevated-entrance advisories and two below-terrain curb triangles | Locate each relevant warning. A threshold more than 1.5 m above a building's lowest surrounding ground may still be flush with its own landing. |

## 8. Fix the cause, retest and record the decision

For an audit, stop at evidence and prioritized recommendations. For a repair, use the local project's procedural helpers and minimalist palette. Preserve the identifying proportions. Trace a fault back to its owner.

- **Wrong footprint or approach.** Check `loadWorld`, area access overrides and the landmark builder. Recheck collision, navigation and generic suppression after changing the shape.
- **Wrong material or exposed seam.** Follow [pavement.ts](../client/src/pavement.ts), [districtPaving.ts](../client/src/districtPaving.ts), [conformal.ts](../client/src/conformal.ts) and [world.ts](../client/src/world.ts). Check adjusted lot holes, route priority and clipped paint.
- **Wrong grade or blocked route.** Compare [terrain.ts](../client/src/terrain.ts), [walkways.ts](../client/src/walkways.ts), rendered geometry and actual movement. Shared changes require checks in neighbouring districts too.

Add a regression check at the failure coordinates. For example, require concrete on the landing and asphalt inside the lot, reject stray joints and competing surfaces, and test movement at both jambs. Repeat the same check at equivalent junctions. After editing, run each command and investigate any failures against the baseline.

```powershell
npm run typecheck
npm run verify
npm run build
$after = Join-Path $review ("after-" + [guid]::NewGuid() + ".json")
python $inventory $area --probe --out $after
git status --short
git diff --check
```

Revisit the same cameras before and after. Check overhead for layout, at player height for movement, and at grazing angles for gaps or flicker. Walk and cycle through the changed connections. Match by coordinates and shape when indices change. Keep changes unstaged and uncommitted unless requested.

### Keep going until the visual review is clean

1. Record each pass by building, part, ring and face, and by path, segment and direction. Include source evidence, actual local views, findings, changes and remaining uncertainty. Count border roads separately. Reconcile against Hanzpo in both directions to find anything missing from the local list.
2. Fix every supported mismatch and check for the same mistake elsewhere. Reopen affected neighbours and anything sharing the changed builder. Repeat the tests above and review the same views again.
3. After the last fix, do another **complete** sweep in a different order. Walk around every structure, including its rear and courtyard. Travel every road both ways, including all border stretches and the connecting junctions. Any new defect restarts the repair and full review cycle. There is no fixed number of passes.
4. If a view or dependency remains unavailable, finish the other checks and list the unresolved items. Once a full pass finds no outstanding or new defects, all items have evidence and the checks pass, present a candidate for your review. Include local camera links, paired views and a short route covering repaired locations and border roads.
5. You have the final say. If you spot a mistake, the next pass starts by reproducing it, checking for repeated instances and rerunning the full sweep after correction. The area stays pending your review until you explicitly confirm you see no remaining mistakes.

### Example review record

Save review notes alongside the original JSON or update a separate working copy. The helper initializes pending items. It never assigns a final verdict. This example records only what the source and measurements support.

| Field | EC4 example |
| --- | --- |
| Feature | A03 · `w43325864` · ring 0, edge 34 · main lobby · footway 2541 · lot `r2089802` |
| Street View | Example camera coordinates only. No panorama inspected for this guide. |
| Reference | Hanzpo `c237f94` · `ec4-plan.js`, `ec4-frame.js`, `ec4-approaches.js` · source only |
| Local evidence | Working files based on `7cc18b6` · door at `(253.730,493.516)` · route and sill assertions passed |
| Open question | Does the visible landing keep its width and transition cleanly into the aisle, including at the jambs? |
| Disposition | **Unresolved** pending paired live views and a walk from the aisle. The working base-map fit was rejected. |

Use one of the skill's dispositions for every face, segment, end, junction, lot, pad and entrance. Choose **matched** for supported agreement, **fixed and retested** for a verified correction, **intentional simplification** for a documented design choice, **internal or outside** for an explained exclusion, or **unresolved** for missing or conflicting evidence.

The final report should give the reference URL and revision, date, area boundary, counts by disposition, before/after views actually inspected, tests that reached the area, changes and remaining gaps. Separate generated screenshots from reviewed views and point samples from fully inspected features. Report the last clean sweep and your sign-off separately.
