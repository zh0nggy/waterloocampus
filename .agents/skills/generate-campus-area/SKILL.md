---
name: generate-campus-area
description: Step-by-step workflow to generate a new campus area (landmark module) using Google Maps (satellite, roadmap, Street View) first as ground truth, cross-checked with LiDAR terrain and OSM vector data, then verify it. Use when asked to build, model, or add a new area/district of the campus.
---

# Generate a New Campus Area

Below, `<AREA_NAME>` refers to the campus area or district requested by the user. If no area name was specified, ask for one before starting.

## Phase 1: Google Maps Visual Research First (Primary Source of Truth)

Always start with **Google Maps (Satellite, Roadmap, and Street View)** as the authoritative source of truth before trusting OSM. **For predominantly green/park areas (such as Waterloo Park or other parks), generate the area's tree canopies, trails, sports fields, courts, bridges, plazas, and park features directly from Google Maps rather than OSM.**

1. **Overhead Satellite & Roadmap Survey:** Fetch framed Google Maps `satellite` and `roadmap` PNGs via the Maps Static API (`maps.googleapis.com/maps/api/staticmap`, `scale=2`, `GOOGLE_MAPS_API_KEY`; never print the key or URL) covering `<AREA_NAME>`. Overlay `world.json` footprints, paths, water, and rail tracks onto the exact Web Mercator pixel grid to immediately identify:
   - **Structures & park features missing from OSM or coarsely tagged** (newly built buildings, bus terminals, transit canopies/shelters, kiosks, test huts, baseball diamonds, sports courts, splash pads, skateparks, pedestrian bridges, and paved aprons).
   - **OSM-only ghost or inaccurate paths** (unbuilt grass shortcuts, informal dirt tracks, or woodland loops that do not exist on Google Maps).
2. **Inspect Every Side of Every Building, Park Trail, Bridge, Crossing & Waterfront** in `<AREA_NAME>` on Google Street View (street level plus park trails/internal driveways) before writing geometry code. Fetch images with `tools/fetch_streetview.py` and read them; see Section 1 of the `campus-area-verification` skill for coordinate conversion, the free `--metadata-only` check, `--look-at`, telephoto `--fov 35` views, and monthly caps. Prefer newest panos (and check `source=default` for recent park/trail photospheres alongside `source=outdoor` for building exteriors).
3. **Document from Google Maps & Street View:**
   - Exact storey count and real height (including stepped wings, 1-storey connectors, or user-provided architectural templates for under-construction buildings).
   - Exact materials and color palette (brick tones, vertical ribbed siding, precast concrete bands, glass reflectivity, mullion/frame colors, roof shapes & coping).
   - Per-side facade differences, blank end-walls, curtain-wall atriums, service bays, and verified entrances only (exact location and style of every real door).
   - **Park trails, surfaces & bridges:** verify every park trail's real existence and surface (crushed-limestone gravel, asphalt, brushed concrete, dirt) and every creek/road bridge (deck elevation, abutments, railing style).
   - **Sports fields, courts & plazas:** measure exact coordinates, orientations, and radii (e.g. baseball diamond home plates, foul lines, infield/outfield radii, backstops, bleachers, floodlights, volleyball/tennis/basketball courts) directly from a labeled coordinate grid over the Google Maps satellite image.
   - **Trees:** extract real tree-canopy crown positions directly from Google Maps `satellite` imagery (verifying every point by plotting dots back onto the satellite PNG and keeping clear of roads, trails, creeks, sports fields, parking lots, and buildings) and supplement with Street View trunk-base ray-casting within ~40 m. Never use random scatter and do not rely on incomplete OSM tree tags.
4. **Record coverage gaps:** note every side where `--metadata-only` finds no panorama within ~25 m so the final report lists it as verified via satellite only / unverified at street level.

## Phase 2: Cross-Check OSM Vectors & Audit LiDAR Terrain

Use `world.json` as a secondary vector-coordinate index for collision (`FootprintCollider`), pavement indexing (`PavementIndex`), terrain grading (`Terrain`), and the 2D minimap (`map.ts`) — correcting or filtering OSM wherever it disagrees with Phase 1 Google Maps truth.

1. **Locate Vector IDs & Bounding Box:** Inspect `client/public/data/world.json` to list all building IDs (including multi-part `parts` and courtyard `holes`), parking lot IDs, road/sidewalk/trail segments, OSM `entrance` nodes, water bodies/waterways (`water`, `waterways`), and railway segments (`railways`) inside `<AREA_NAME>`.
2. **Audit Terrain Elevations:** Sample the LiDAR heightmap (`Terrain.load("/data/terrain.json")`) across every building footprint, wing quadrant, entrance point, parking lot, water body/creek bank, rail corridor, and road junction in `<AREA_NAME>`:
   - Flag sprawling or multi-wing buildings whose terrain spread exceeds `~1.5 m` (candidates for stepped wing rooflines).
   - **Flag split-level / elevated entrance exceptions:** compare `terrain.heightAt` at every OSM `entrance` node and arriving `footway`/`sidewalk` endpoint against the building's `minY`. Never dismiss a localized high terrain spike at a doorway as "LiDAR roof bleed" without checking Street View first — it may be a real Level-2 grand staircase or raised entrance terrace (like E5's west entrance at `8.43 m` above its `4.38 m` Level-1 floor).
   - Record each parking lot's adjacent road-entry elevations (`roadEdgeY`) and confirm every lot is graded 100% flat horizontal (`0.0 cm` spread) by `terrain.gradePavementTerrain()`.
   - Check buildings bordering flat-graded parking lots, interior lakes/ponds or open creeks (`terrain.gradeWaterTerrain`), railway corridors, direct footpath-to-building touches (`dist < 0.85 m`), and narrow recessed doorway notches (`edgeLen < 2.2 m`).
3. **Update `tools/overrides.json` / `tools/fetch_osm.py` to Match Google Maps:**
   - Filter out unbuilt `surface=grass`, `informal=yes`, and OSM-only ghost park trails that do not exist on Google Maps; tag verified park trail surfaces (`gravel`, `dirt`, `asphalt`) and `bridge: true` on `Path`.
   - Ensure elevated skybridges/overpasses (`building:part` with `minHeight >= 1.0`) never get a bogus solid ground-to-roof synthetic base blocking streets in `FootprintCollider`.
   - Fix missing lots, open-roof shelters (`building=roof` with walkable `minHeight >= 3.2 m`), building names/heights, crossing tags, or multi-segment road seams, then regenerate `world.json` (`python tools/fetch_osm.py --cached`).

## Phase 3: Build the Procedural District Module

1. **Create a Landmark Module:** Create `client/src/landmarks/<area>.ts` following the structure of `client/src/landmarks/uwp.ts` or reusing `client/src/landmarks/eastShared.ts` (merged geometry buckets by material: brick, siding, panel, trim, glass, roof, asphalt, paint, car, foliage, glow) and register it in `client/src/landmarks/index.ts` so `world.ts` skips generic extrusion for handled building and parking lot IDs. Always pass `unclaimedParking()` (and check `handledIds`) in `index.ts` so no two modules can ever double-render the same building, parking lot, or cars (some modules claim lots dynamically by bounding box rather than hardcoded IDs).
2. **Model Each Building Side-by-Side to Street View:**
   - **Never hardcode absolute elevation datums** (like `4.70` or `7.25`) and never seat a normal single-level building below `terrain.footprintStats(ring).maxY + 0.04` (which buries ground-floor storefronts/windows underground after terrain grading). Extend real siding/brick down to `minY - 2.4` foundationDrop (no fake gray concrete skirts unless actually present on Street View).
   - **Inspect multi-part OSM `parts` areas and `minHeight` before styling** (e.g. don't assume `part[0]` is always the main volume — check area and `minHeight`), and skip windows/overhangs on shared party walls between contiguous attached units.
   - **Close pitched-roof eaves** with a fascia lip and soffit underside so street-level upward views never see a detached floating roof-edge sliver of sky.
   - **Handle split-level / elevated entrance exceptions explicitly:** when Street View confirms a building's main entrance is one floor above its base (like E5's Level-2 west entrance), seat the building at its true Level-1 base and model the monumental stairs, solid cheek walls, Level-2 landing terrace, and **true continuous sloped 3D handrails** (never stepped horizontal boxes).
   - Split multi-wing buildings on hills into stepped wings seated at their own local terrain height (`splitCourtIntoSteppedWings` pattern) while keeping true floor counts (never adding fake walk-out floors).
   - Model hero entrances in a local wall-aligned `(u, v)` frame so stairs, L-canopies, columns, continuous sloped handrails, glass doors, ramps, and flush corner plazas align cleanly with the real building corner.
   - Seat all doorways at the minimum terrain height across their threshold (`sampleDoorGroundY`) with compact terrain-draped flush thresholds (no protruding flat stoop boxes, no floating doors).
   - Keep shaded glass materials readable (low `metalness`, subtle sky-tint emissive or bright glass canvas texture) so shadow-side windows never turn pitch-black.
   - Omit building and lawn name signs.
   - Put Street-View-only and unmapped-in-OSM structures/features in named data tables at the top of the module, each with its pano ID/date or satellite reference comment (e.g., `FORCED_BRICK_LINKS`, `COURT_BALCONIES`, `COURT_WHITE_PANELS` in `uwp.ts`; `BEG_TEST_HUT`, `PLATFORM_SLABS`, `GRT_TOTEMS` in `terminus.ts`). For facade attachments on existing footprints, project each point onto its wing's own ring with `projectOntoRing` and skip regular windows that would overlap it. For open walkable canopies/shelters (`building=roof`), ensure `FootprintCollider` allows walking underneath (`minHeight >= 3.2 m`) and keep adjacent landmark modules' lawn grass excluded from any newly added concrete platforms or aprons.
3. **Model Parking Lots, Markings & Props:**
   - Render parking lots on the **100% flat horizontal pads** (`0.0 cm` spread) graded by `terrain.gradePavementTerrain()` with chord-error draped caps (`addDrapedCap`), continuous mitered curbs (`offsetRing`), opening only for roads and adjacent lots (never cutting curb gaps for sidewalks).
   - Align stall lines 90° perpendicular to each curbed edge (`yOff >= 0.09 m` cleanly above lifted asphalt, `margin >= 5.6 m` at corners so perpendicular edges never cross), strictly inside the lot and clear of curbs, sidewalks, roads, buildings, and grass.
   - Enforce **exact 2D SAT OBB car-to-car separation** (plus 4-corner inside-lot/curb/path/building clearance) across every lot in the district so zero parked cars ever overlap.
   - Place lampposts with arms oriented toward the nearest road (or courtyard walkway) and keep all lampposts, benches, and trees clear of sidewalks, doorways, stairs, roads, stalls, water bodies/creeks (`client/src/water.ts`), and railway ballast/tracks/crossing signals (`client/src/railways.ts`).
   - **Bridges & Overpasses:** Whenever a 3D pedestrian bridge or elevated overpass is modeled, **remove/skip the terrain-draped ground path underneath it** in `world.ts` (`p.bridge && p.kind === "footway"`) so no phantom path dips into a creek or across a road beneath the bridge. Build bridge railings with solid 3D beams/boxes (never single-sided quads) so they stay visible from both sides.
   - **Park Trails, Sports Fields & Courts:** Layer intersecting trail surfaces (`concrete > gravel > asphalt > dirt`) in `world.ts` so junctions never z-fight. For sports fields (e.g. baseball diamonds, volleyball/tennis courts), finely subdivide terrain-draped surfaces (`~3 m` spacing) with **upward `+Y` counter-clockwise winding** using smooth matte material (`roof` bucket, not gridded `panel` texture), exclude lawn grass tufts across the full field/court, and ground all bleachers with vertical support legs.
   - Place trees only from a Google-Maps-satellite / Street-View surveyed table (pattern: `UWP_TREES` in `uwp.ts` or `WP_SAT_TREES` in `waterlooParkTrees.ts`), never a random scatter. Shape each by kind, keep clear of trails/creeks/sports fields/pavement, and let it shift up to 3 m to the nearest clear spot.
   - Add lawn grass as one instanced tuft mesh over the area's open ground (pattern: `buildUWPGrass` in `uwp.ts`), clear of paths, lots, stairs/plazas, water, rail beds, and buildings.
   - When orienting props or instanced meshes along a `(dx, dn)` segment in `(east, north)`, remember Three.js local `-Z` maps to `(-sin θ, +cos θ)` (`rotation.y = Math.atan2(-dx, dn)`).

## Phase 4: Verify Against the `campus-area-verification` Skill

1. **Build & Automated Scene Checks:** Run `npm run typecheck`, `npm run build`, and `npm run verify` (`tools/verify_scene.ts` — asserts `0 NaN` vertices, `0` non-flat parking lots across all 177 campus lots, `0` within-district AND global cross-district SAT OBB car overlaps, `0` upward-facing asphalt/paint/path triangles below terrain, and prints any steep/torn sidewalk or split-level entrance advisories).
2. **Live Browser Verification:** Start the dev server (start Vite on port 5174 with `npx vite client --port 5174 --strictPort` if 5173 is busy) and navigate using `?pos=E,N&yaw=...&pitch=...&fp=1&overlay=0` (prefer URL query parameters whenever guest-page JS evaluation is unavailable in the browser tool; otherwise drive `window.__game` at 640×640 / 90° FOV for exact Street View frames) to capture:
   - Every side of every building from the matching Google Street View camera angles, plus **side-profile** views of any staircases, handrails, or pitched-roof eaves.
   - Close-ups of parking-lot curb corners, diagonal sidewalk-to-road border connections (unbroken road border + flush non-overlapping sidewalk), doorway thresholds, road surfaces (zero green bleed-through), and any water shorelines, creek crossings, or ION LRT/rail crossings in the area (plus the overview map `M` if footprints/water/rail changed).
   - **Regression check on adjacent already-built districts** whenever `terrain.ts` or `world.ts` was touched (e.g. University Shops Plaza, E5 west stairs, UWP lots).
3. **Iterate Until Every Item in the `campus-area-verification` checklist Passes** (`.agents/skills/campus-area-verification/SKILL.md`), then re-run `npm run verify` and `npm run build` and stop the dev server.
