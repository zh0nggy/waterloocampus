# Campus area inspection

Run from the Waterloo checkout with the project dependencies installed, Python with NumPy and Shapely 2, and Blender. The exporter uses the inventory scripts in the project Codex skill, then the personal Codex installation or the repository's tracked area skill as a fallback. The commands below use PowerShell and Blender 5.3 on Windows.

## Save the baseline

```powershell
$area = 'A05'
$run = Join-Path $env:TEMP ("campus-" + [guid]::NewGuid())
$before = Join-Path $run 'before'
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
$inspect = 'tools/campus_area/inspect_area.py'
npm run export:area -- $area --probe --out $before
& $blender --background --factory-startup --python-exit-code 1 --python $inspect -- $before
```

Choose a fresh directory for each export. Omit `--probe` for a geometry-only pass with the ordinary ledger. Use `--reference PATH` for the inventory's optional fit to a local Hanzpo campus.json. Check alignment independently. The exporter reads local files and never fetches reference assets.

- `ledger.json` contains the inventory and planned camera keys. Record actual evidence and dispositions separately from the generated entries. The inventory uses the loaded world before map clipping. Compare features by coordinates when the runtime splits paths. A traced boundary remains approximate.
- `A05.glb` and `manifest.json` contain the static game geometry and batch names. The exporter applies map clipping, terrain grading, parking adjustments, landmark replacements, world transforms and instancing. It keeps triangles whose projected bounding boxes touch occupied one-metre cells. Expect some cut geometry outside the mask. The mask includes the survey margin, 12 m extra context by default, selected buildings and lots, and the full selected strips. Increase `--context` for longer approaches. Follow branches to real junctions in the game.
- Units are metres. Three.js and glTF use (east, height, −north). Blender uses (east, north, height). Materials carry base and vertex colours. The inspection excludes canvas textures, game shaders, dynamic actors, sky and boundary effects. Expect differences in glass, signs, markings, shadows and depth bias. Check apparent conflicts and colours in the actual game.
- `inspection/` holds an isolated .blend, rendered PNGs, exact camera poses and ray measurements. Opening the .blend is optional. Never clear or replace a user's active scene to inspect an export.

## Choose views and replay them

Read `views.json`. Choose keys by name, position and ledger ID. Replace the A05 examples below for other areas. Use `--out` to render another selection without overwriting a previous inspection.

```powershell
$base = Join-Path $before 'selected'
& $blender --background --factory-startup --python-exit-code 1 --python $inspect -- $before --out $base --views plan b16-0-0-6-0 elev-b16-0-0-6-0 p664-5-0-0 p664-5-0-1 p664-5-1-0 p664-5-1-1 parking-1
python tools/campus_area/report.py $base
```

- `b16-0-0-6-0` means ledger building index 16, main shell (parts start at 1), ring 0, edge 6, sample 0. Long faces are split into spans up to 20 m. The sightline estimate only considers other main footprints. Inspect blocked views, internal seams, overhangs, courtyard walls and upper parts manually. The `elev-` prefix creates a straight-on orthographic section with a near plane 5 m outside the target. Check for clipped projections, missed roof steps and foreground objects.
- `p664-5-0-0` identifies path 664, segment 5, forward direction (1 is reverse), sample 0. Long runs get additional views. `parking-1` and `pads-0` refer to ledger indices. Add close-ups for every doorway, entrance, island, bend, paint edge and junction the generated views miss.
- Prefix the suggested `url` with the actual local dev server. Browser teleport can move a blocked position and uses the player's eye height and aspect ratio. Check the actual camera before calling views matched. Blender uses square frames and a 70° vertical field of view. Capture separate in-game before and after views with identical framing, resolution and overlay settings.
- For a large sweep render manageable groups, retain a key-to-evidence table and inspect full-resolution crops. A sheet helps locate issues. A generated thumbnail or a source-code comparison does not establish visual agreement.

After repairs, regenerate the inventory and use the saved baseline poses. Use the same area and adjust the context if a view falls outside the new export.

```powershell
$after = Join-Path $run 'after'
npm run export:area -- $area --probe --out $after
& $blender --background --factory-startup --python-exit-code 1 --python $inspect -- $after --replay "$base/cameras.json"
python tools/campus_area/report.py "$after/inspection" --before $base
```

Open `review.html` beside its source folders. The coverage section lists inventory flags and planned cameras, including keys without images. Supply `--export DIR` if the ledger is outside the inspection folder's parent. For three-way comparison add `--reference DIR` to the report command with independently matched reference PNGs named by camera key. Check viewpoint and provenance for each. Replay retains the old keys and absolute heights. Reconcile by feature and position with the new ledger, then inspect newly exposed geometry and repeat the sweep in a different order.

## Read the measurements

- `inspection/facades.json` reports the first selected wall-batch hit at the camera height and an overhead ray 1.2 m inside the nominal edge. A positive setback is behind that edge. These samples can hit trim, adjacent wings, balconies or other structures. Confirm with sections, several heights and a clear side view. No hit can indicate an opening, a missing batch or an obstructed view.
- `profiles.json` lists east, north and movement height at both nominal edges inset 5 cm and the centre, at most 1 m apart including endpoints. `inspection/routes.json` has the corresponding Blender top heights and signed peaks with coordinates. Compare crossfall, longitudinal slope, second differences (kink), walk mismatch and terrain penetration against the baseline. Check the step distance before comparing second differences. Check the last and first slopes across segment joins separately.
- These rays select paths-surfaces, campus-parking-lots and batches ending in -asphalt. Terrain checks use terrain-campus. A null top is a miss. Bridges are skipped. Review custom paving, stairs, overpasses, level changes, curbs, doors, lot edges, true road widths and any competing surfaces separately. A slope peak is a lead for investigation. Ground and movement may agree on a distorted surface.
- Compare Hanzpo live screenshots, measured dimensions and local results separately. Record the source, date or revision, viewing direction, exact feature, discrepancy, retest and unresolved gaps. Require positive and negative geometry tests as well as movement and visible evidence.

## Targeted Blender MCP inspection

Start with the add-on status and scene information. Use `execute_blender_code` with the user's request and the local helper below. Replace the paths, batch names from `manifest.json`, and rays. Only inspect .blend files produced by this workflow. Use one or a few relevant batches at a time. The helper loads temporary data and frees it on exit. It leaves the open file, scene, selection and view alone.

```python
import runpy
cast = runpy.run_path(r"C:/Users/asian/waterloocampus/tools/campus_area/blender_mcp.py")["cast"]
hits = cast(r"C:/path/to/inspection/A05.blend",
            ["0027-phillip-corridor-roof", "0075-paths-surfaces"],
            [((480, 345, 150), (0, 0, -1), 200),
             ((412.736, 411.324, 150), (0, 0, -1), 200)])
print(hits)
```

Each ray takes an origin, direction and maximum distance in Blender coordinates. A hit includes the batch, triangle index, point, normal and distance. Use opposing horizontal rays for recesses and passage clearances. Cast across whole thresholds and both edges of ramps. Check competing batches separately so a top layer cannot conceal a defect. The optional `batches` context manager exposes mesh data for custom sections. If MCP is unavailable, the background inspection still runs. If Blender is unavailable, keep the GLB, use the game and Three.js checks and report the gap.

For example, an A05 sample at E468.187, N309.401 showed a 15 cm difference between the road and walking surface. Separate casts found asphalt at 6.884 m and a raised pedestrian refuge in the Phillip trim batch at 7.034 m. Check the actual upper surface and confirm the crossing opening before recording a defect or an intentional step.

## Applying the A05 method elsewhere

1. Fit the site grid from independent landmarks, then establish each building's own axes. A05's towers and Lester houses illustrate why a single district rotation can misplace a narrow projection. Use separate vertical datums for the street, lobby, courtyard and roof. Record bays, wall and opening intervals, blank faces and exceptions in per-side schedules like `a05HomeSpecs.ts`.
2. Compare each group with a plan, straight elevations, obliques and a live walk. Check hidden drives under upper floors, stepped podiums and roof structures. For example, test both the presence of the upper floor and the absence of a wall blocking the drive below it.
3. Design connected levels before tuning individual vertices. Check flat landings, stair risers, ramp endpoints, transverse tilt and longitudinal smoothness independently. Verify the neighbouring district after changing a shared grade. A05's Phillip section reaches the A02 transit approaches.
4. Fit parking rows, street furniture, fencing, plantings and markings to measured anchors. Search for duplicate builders, floating fixtures and differently coloured coplanar faces. Read the coordinate filters in `checkPhillipLester`, `checkFinishedGrade` and `sharedPlaneArea` in `tools/verify_scene.ts` when present. Extend the relevant assertion to the new area. A passing A05 test says nothing about an untested district.

After changing the exporter, run `python -B tools/campus_area/test_export.py` to check camera headings and spatial coverage across all 28 areas. Also export and inspect an affected area, then replay identical cameras and compare geometry measurements and images.
