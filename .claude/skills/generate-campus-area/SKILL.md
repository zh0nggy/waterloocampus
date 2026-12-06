---
name: generate-campus-area
description: Step-by-step workflow to generate a new campus area (landmark module) from OSM data, LiDAR terrain, and Google Street View research, then verify it. Use when asked to build, model, or add a new area/district of the campus. Pass the area name as the argument.
argument-hint: <AREA_NAME>
---

# Generate a New Campus Area (`$ARGUMENTS`)

Below, `<AREA_NAME>` means `$ARGUMENTS`. If no area name was given, ask for one before starting.

## Phase 1: Audit Existing Data & Terrain

1. **Locate OSM IDs & Bounding Box:** Inspect `client/public/data/world.json` to list all building IDs (including multi-part `parts` and courtyard `holes`), parking lot IDs, road/sidewalk/footway segments, and OSM `entrance` nodes inside `<AREA_NAME>`.
2. **Audit Terrain Elevations:** Sample the LiDAR heightmap (`Terrain.load("/data/terrain.json")`) across every building footprint, wing quadrant, entrance point, parking lot, and road junction in `<AREA_NAME>`:
   - Flag sprawling or multi-wing buildings whose terrain spread exceeds `~1.5 m` (candidates for stepped wing rooflines).
   - Record each parking lot's adjacent road-entry elevations (`roadEdgeY`) to confirm flat cut-and-fill grading without vertical cliffs.
   - Check direct footpath-to-building touches (`dist < 0.85 m`) and narrow recessed doorway notches (`edgeLen < 2.2 m`).
3. **Check `tools/overrides.json` / `tools/fetch_osm.py`:** Only if OSM footprints, missing lots, or building heights need data-level fixes, update `tools/overrides.json` and regenerate `world.json` (`npm run data`).

## Phase 2: Google Street View Visual Research (All Sides)

1. **Inspect Every Side of Every Building** in `<AREA_NAME>` on Google Street View (street level plus internal driveways/walkways) before writing geometry code. Fetch the images with `tools/fetch_streetview.py` and read them; see the Street View section of the `campus-area-verification` skill for coordinate conversion, the free metadata check, `--look-at`, and the usage cap.
2. **Document for each building:**
   - Exact storey count and approximate real height (including any stepped wings or 1-storey connectors).
   - Exact materials and color palette (brick tones, vertical ribbed siding, precast concrete bands, glass reflectivity, mullion/frame colors, roof coping).
   - Per-side facade differences: which walls have windows, which projecting end-walls are blank, and where curtain-wall atriums, service bays, or utility enclosures sit.
   - Verified entrances only: exact location and style of every real door (hero/main entrances with steps, canopies, columns, railings, ramps vs. brick links vs. recessed wing doors).
   - Site details: parking lot orientation, cut-in embankments, bike racks, waste enclosures, shrubs/planters, and trees.
   - Features OSM doesn't have: doors and brick entrance links with no OSM entrance node, stacked balconies, and differently colored wall sections. Locate each by ray-casting its pixel column against the footprints (see the verification skill) and note the pano ID and date.
   - Trees: for each trunk visible within ~40 m, its ray-cast ground position, kind (pine, spruce, columnar, broad, young) and height. Also pull OSM `natural=tree` nodes for the bbox from Overpass, since `tools/.osm_cache.json` doesn't include them.
3. **Record coverage gaps:** note every side where `--metadata-only` finds no panorama within ~25 m, so the final report can list it as unverified.

## Phase 3: Build the Procedural District Module

1. **Create a Landmark Module:** Create `client/src/landmarks/<area>.ts` following the structure of `client/src/landmarks/uwp.ts` (merged geometry buckets by material: brick, siding, panel, trim, glass, roof, asphalt, paint, car, foliage, glow) and register it in `client/src/landmarks/index.ts` so `world.ts` skips generic extrusion for handled building and parking lot IDs.
2. **Model Each Building Side-by-Side to Street View:**
   - Extend real siding/brick down to `foundationDrop` (no fake gray concrete skirts unless actually present on Street View).
   - Split multi-wing buildings on hills into stepped wings seated at their own local terrain height (`splitCourtIntoSteppedWings` pattern) while keeping true floor counts (never adding fake walk-out floors).
   - Model hero entrances in a local wall-aligned `(u, v)` frame so stairs, L-canopies, columns, continuous sloped handrails, glass doors, ramps, and flush corner plazas align cleanly with the real building corner.
   - Seat all doorways at the minimum terrain height across their threshold (`sampleDoorGroundY`) with compact terrain-draped flush thresholds (no protruding flat stoop boxes, no floating doors).
   - Omit building and lawn name signs.
   - Put Street-View-only features in named data tables at the top of the module, each with a pano ID/date comment (pattern: `FORCED_BRICK_LINKS`, `COURT_BALCONIES`, `COURT_WHITE_PANELS` in `uwp.ts`). Project each point onto its wing's own ring with `projectOntoRing` and skip regular windows that would overlap it.
3. **Model Parking Lots, Markings & Props:**
   - Render parking lots on the cut-and-fill flat pads graded by `terrain.gradePavementTerrain()` with continuous mitered curbs (`offsetRing`), opening only for roads and adjacent lots (never cutting curb gaps for sidewalks).
   - Align stall lines 90° perpendicular to each curbed edge, strictly inside the lot and clear of curbs, sidewalks, roads, buildings, and grass; scatter level parked cars.
   - Place lampposts with arms oriented toward the nearest road (or courtyard walkway) and keep all lampposts, benches, and trees clear of sidewalks, doorways, stairs, roads, and stalls.
   - Place trees only from a surveyed table (pattern: `UWP_TREES` in `uwp.ts`), never a random scatter. Shape each by kind, and let it shift up to 3 m to the nearest clear spot.
   - Add lawn grass as one instanced tuft mesh over the area's open ground (pattern: `buildUWPGrass` in `uwp.ts`), clear of paths, lots and buildings.

## Phase 4: Verify Against the `campus-area-verification` Skill

1. **Build & Geometry Checks:** Run `npm run typecheck`, `npm run build`, and Node scene validation (`0 NaN` vertices, zero pavement vertices below terrain, smooth lot-to-road transitions).
2. **Live Browser Verification:** Start the dev server (use the `client-alt` launch config on port 5174 if 5173 is busy) and navigate using `?pos=E,N&yaw=...&pitch=...&fp=1&overlay=0`, or drive the camera through `window.__game` at 640×640 / 90° FOV for exact Street View frames, to capture:
   - Every side of every building from the matching Google Street View camera angles.
   - Close-ups of parking-lot curb corners, diagonal sidewalk-to-road border connections (unbroken road border + flush non-overlapping sidewalk), doorway thresholds, and road surfaces (zero green bleed-through).
3. **Iterate Until Every Item in the `campus-area-verification` checklist Passes** (`.claude/skills/campus-area-verification/SKILL.md`), then re-run `npm run build` and stop the dev server.
