---
name: campus-area-verification
description: Checklist for modeling and verifying a campus area (buildings, entrances, roads, sidewalks, parking lots, props) against Google Street View. Use when building, polishing, or verifying any area of the 3D campus, or before declaring an area finished.
---

# Campus Area Verification Checklist

## 1. Google Maps & Street View First (Primary Ground Truth)

- **Always use Google Maps (Satellite, Roadmap, and Street View) first** as the authoritative source of truth before relying on OpenStreetMap. Inspect every side of every building, transit structure, park trail, bridge, sports field, parking lot, road, water body, rail crossing, and entrance before and after modeling. **For predominantly green/park areas (such as Waterloo Park or other parks), derive park features (tree canopies, trails, sports fields/courts, bridges, plazas) from Google Maps rather than OSM**, and strip OSM-only ghost/grass/informal paths that do not exist on Google Maps.
- **Unmapped or Coarsely Tagged OSM Structures & Park Features:** OpenStreetMap frequently omits newer or smaller structures (newly built residences, bus terminals, transit plazas/shelters, operator kiosks, test huts/sheds, baseball diamonds, sports courts, paved boarding platforms/aprons) or tags open canopies only as `building=roof` without heights or architectural detail. Always start with Google Maps Static `satellite`/`roadmap` imagery and Google Street View (using recent panos, `source=default` for recent trail/park photospheres, `source=outdoor` for building exteriors, and telephoto `--fov 35` views when panos sit at corridor ends) to discover, measure, and verify every real-world structure and park feature.
- **Overhead Roadmap & Satellite Checks (Maps Static API):** Prefer fetching framed `roadmap` and `satellite` PNGs via `https://maps.googleapis.com/maps/api/staticmap` (`scale=2`, `GOOGLE_MAPS_API_KEY`, never printing the key or URL in tracebacks) over opening Google Maps in a browser tab. Overlay `world.json` footprints, water bodies, creeks, parking lots, and rail tracks onto the exact Web Mercator pixel grid to verify alignment.
  - **Monthly free caps (independent per SKU):** Maps Static API **10,000/mo**, Street View Static API **10,000/mo** (Metadata is **unlimited/free**), Elevation API **5,000/mo** (prefer the free 1 m NRCan LiDAR DTM in `tools/fetch_terrain.py`). **Aerial View API is US-only** (does not cover Canada/Waterloo — do not call it).
- Verify the finished 3D area from the same camera positions and angles as Google Street View (plus close-ups of seams and corners) and confirm the generated scene visibly matches the Street View photos.
- **Get the photos yourself with `tools/fetch_streetview.py`** (needs `GOOGLE_MAPS_API_KEY`; never print or commit the key). Inspect each saved JPG with `read_file` to see it.
  - Convert local campus metres to lat/lng: `lat = 43.4705 + N / 110540`, `lng = -80.5430 + E / 80770` (same projection as `tools/fetch_osm.py`).
  - Run `--metadata-only` first (free) to confirm a panorama exists and note its capture `date`. Old imagery may predate renovations, so say so when it does.
  - Prefer `--look-at <building lat,lng>` to aim at a facade; use `--around 4` for a quick 360° survey of a junction or lot.
  - Billed images are capped at 200/day and 2,000/month and cached in `tools/.streetview_cache/`. Check `--usage` before a large batch, reuse cached views, and fetch only the angles you need.
  - Match the browser camera to the panorama: convert the printed pano lat/lng back to `pos=E,N`, and set `yaw = -heading × π / 180` (yaw is radians, 0 = north, positive turns west; Street View heading is degrees clockwise from north). Street View `pitch` is degrees; the URL `pitch` is radians.
  - **Three.js heading / yaw convention:** for props or instanced meshes oriented along a segment `(dx, dn)` in `(east, north)`, local `-Z` maps to `(-sin θ, +cos θ)` so `rotation.y = Math.atan2(-dx, dn)`, and local `+Z` faces `(fx, fn)` with `rotation.y = Math.atan2(fx, -fn)`.
  - For exact side-by-side frames, prefer `?pos=E,N&yaw=...&pitch=...&fp=1&overlay=0` when guest-page JS evaluation is unavailable in the browser tool; otherwise set the preview viewport to 640×640 and drive the camera directly through `window.__game` (dev builds only): stop the player with `__game.player.update = () => {}`, set `camera.fov = 90`, `camera.aspect = 1`, `updateProjectionMatrix()`, then place the camera at the pano's `E, N` with `y = terrain.heightAt(E, N) + 2.5` and `camera.rotation.set(pitch°→rad, -heading°→rad, 0, "YXZ")`. That frame lines up with the 640×640 / 90° Street View image.
  - **Locate a feature from a photo:** a pixel column `px` sits at heading `h + atan((px - 320) / 320)` (in degrees). Cast that ray from the pano position against the building footprints in `world.json` to find which wall edge and point it hits. Use that point, not a guess, when adding a door, balcony, or panel the photo shows.
  - Record each Street-View-only or unmapped-in-OSM structure/feature (whole structures absent from OSM, open transit canopies/platforms, kiosks, totems, doors, balconies, or accent panels) in a named data table at the top of the landmark module, with the pano ID and capture date (or satellite reference) in a comment, e.g. `FORCED_BRICK_LINKS`, `COURT_BALCONIES`, `COURT_WHITE_PANELS` in `uwp.ts` or `BEG_TEST_HUT`, `PLATFORM_SLABS`, `GRT_TOTEMS` in `terminus.ts`.
  - If `--metadata-only` returns `ZERO_RESULTS` within ~25 m, Google has no coverage there. List that side as unverified in the report instead of guessing it.

## 2. Buildings, Heights & Facades

- **True Heights, Storey Counts & Open Structures:** Match real-world heights, exact floor counts, and open-structure clearances to Google Maps/Street View. Never add extra or walk-out floors that don't exist (e.g. no 4th floor on 3-storey buildings), and never leave open-roof transit canopies/shelters (`building=roof`) as solid extruded boxes — model their true roof/soffit profile, piers, transparent glazing, and walkable `minHeight` clearance in `FootprintCollider`.
- **Unmapped Structures & Aprons:** Verify every structure visible on Google Street View or current satellite imagery (such as bus terminals, transit shelters, kiosks, test huts, and paved boarding/garage aprons) is present in the 3D scene even when absent from OSM, and confirm neighboring landmark modules' lawn grass does not poke through newly added aprons or platforms.
- **Stepped Wings on Sloped Terrain:** Where connected building halves/wings sit at different terrain heights (e.g. North vs. South wings), step their rooflines separately to match Street View instead of forcing one flat roof height across the whole footprint.
- **Per-Side Facade Accuracy:** Match each building side individually: wall materials, colors, window sizes/grouping/mullions, and blank windowless end-walls where they exist on Street View.
- **Balconies & Accent Panels:** Model stacked recessed balconies (recess, patio door, slab, railing on every storey) and differently colored wall sections (e.g. white panels) where Street View shows them, and skip regular windows that would overlap them.
- **Zero Underground Clipping & Dynamic Datums:** Never hardcode absolute terrain elevation datums (which break whenever terrain or adjacent parking lots are re-graded). Seat single-level buildings dynamically at `maxY + 0.04` (or per-tier max for contiguous strips) with foundations extending to `minY - 2.4 m`, and confirm `terrain.gradeBuildingTerrain()` aligns buildings bordering flat parking lots with their flat lot pad without leaving hillsides rising over storefronts or windows.
- **Multi-Part Inspection, Shared Party Walls & Closed Eaves:** Inspect every multi-part building's `parts` areas and `minHeight` before styling (never assume `part[0]` is the main volume), skip windows and roof overhangs on shared party walls between contiguous units, and close pitched-roof eaves with fascia lips and soffit undersides so upward street-level views never see a floating roof-edge sky sliver.
- **Readable Shaded Glass:** Keep glass materials readable in shadow (low metalness + bright canvas texture or subtle sky-tint emissive) so north/shaded facades never render as solid black voids.
- **Ground Contact (No Fake Gray Plinths):** Remove gray concrete base skirts where real siding or brick meets the grass/ground directly.
- **No Unnecessary Signage:** Omit building/lawn name signs unless explicitly requested.

## 3. Entrances, Doorways & Split-Level Exceptions

- **Street-View-Confirmed Only:** Confirm every placed entrance actually exists on Google Street View. No fake extra doors on blank walls or triggered by passing sidewalks.
- **Split-Level / Elevated Entrance Exceptions:** Audit every building where an OSM `entrance` node or arriving `footway` sits `> 1.5 m` above the building's `minY` (reported automatically by `npm run verify`). Never flatten or carve away real multi-level entrance berms/staircases (`spreadPerim > 2.2 m`) or misclassify a real Level-2 landing as LiDAR roof bleed (e.g. E5's west grand staircase climbing from Level 1 at `~4.4 m` to Level 2 at `~8.5 m`). Model the full staircase, solid cheek walls, Level-2 landing terrace, and **true continuous sloped 3D handrails** (never stepped horizontal bars), and verify them in side-profile screenshots.
- **Missing OSM Entrances:** OSM often lacks entrance nodes. When a photo shows a door (or a brick entrance link) that the model doesn't place, add it from the ray-cast wall point, and use the same style as the photo (a 1-storey brick link is not a small canopy door).
- **Complete Path Coverage:** Every walkway that genuinely terminates at a building (including narrow recessed doorway notches) must end in an entrance.
- **Hero/Main Entrances:** Model distinctive entrances accurately to Street View (e.g. L-shaped canopies, wraparound steps, support columns, glass sliding doors, continuous sloped handrails, ramps, adjacent plazas/bins/railings/planters).
- **Zero Floating Doorways:** Seat every doorway at the lowest ground elevation across its full threshold width so no corner ever floats above sloped grass or walkways.
- **Flush Sidewalk Attachment:** Doorway thresholds must attach flush to arriving sidewalks with nothing protruding out (no overhanging rectangular stoop boxes or wedges sticking into grass/walkways).

## 4. Roads, Sidewalks & Seamless Borders

- **Pavement Priority:** Enforce `parking lot > main road > small road` with zero messy overlapping road surfaces.
- **Zero Green on Roads:** Roads and crosswalks must sit strictly above the terrain mesh with no green grass poking through anywhere.
- **Road & Sidewalk Separation:** Keep sidewalks clearly separated from main roads where they run parallel, never overlapping onto asphalt, and ensure sidewalks always show fully without being covered by parking lots.
- **Continuous Mitered Borders:** All road curbs, parking-lot borders, and sidewalk edges must form one continuous, cleanly mitered line following curves naturally with zero corner gaps or overlapping notches.
- **Sidewalk-to-Road / Sidewalk-to-Lot Connections:** Keep the road/parking-lot border fully extended across walkway junctions (no curb cutouts for sidewalks), and terminate the sidewalk flush against the outer edge of the border with zero overlap onto the curb/road and zero green triangle gaps at angled junctions.
- **Crosswalks:** Keep white zebra crossing bars strictly on road asphalt (never on grass or sidewalks).
- **Bridges & Overpasses (No Path Underneath):** Whenever a 3D footbridge or elevated pedestrian overpass is rendered, remove/skip the terrain-draped ground path underneath it (`p.bridge && p.kind === "footway"` in `world.ts`) so no phantom path dips into a creek bed or crosses road asphalt under the bridge. Use solid 3D rail beams/posts visible from all angles (never single-sided quads).
- **Park Trails & Sports Fields:** Verify every park trail's real existence and surface (crushed-stone gravel, asphalt, concrete, dirt) against Google Maps & Street View, layer surface elevations (`concrete > gravel > asphalt > dirt`) so intersecting trails never z-fight, and ensure sports fields/courts (e.g. baseball diamonds, volleyball courts) use finely draped upward-winding matte geometry with grounded bleachers and zero grass tufts poking through.

## 5. Parking Lots, Markings & Cars

- **Real Placement, Unique Ownership & Road Access:** Confirm every real parking lot is present in its true location (not shifted onto grass or deleted), connected to the main/service road so cars can enter and exit, and owned by **at most one landmark module** (`unclaimedParking()` in `client/src/landmarks/index.ts` — never double-rendered by two districts).
- **100% Flat Parking Lots (Cut-and-Fill, Cave Into Ground):** Every parking lot across the entire campus must be **100% dead-flat horizontal** (`maxY - minY <= 5 mm`, verified automatically by `npm run verify`). Cluster adjacent lots within `8 m` onto one shared horizontal elevation so neighboring lots never tilt each other, anchor `c0` low so uphill hillsides cave cleanly into the ground instead of forming elevated cliffs or burying downhill buildings, and protect adjacent road/sidewalk crests from dipping below the curved embankment.
- **Straight, Non-Overlapping Lines:** Stall divider lines (white and yellow) must be razor-straight, perpendicular (90°) to their curb with `>= 5.6 m` corner margins (so perpendicular edges never cross), raised cleanly above lifted asphalt (`yOff >= 0.09 m` so they stay crisp at grazing angles), and clear of curbs, sidewalks, roads, buildings, and grass.
- **Zero Overlapping Parked Cars (Within & Across Districts):** Enforce exact **2D SAT OBB** separation (`>= 0.5 m` physical air gap) and 4-corner inside-lot/curb/path/building clearance for every parked car, verified globally across **all** car meshes combined via `npm run verify` (`0` within-mesh overlaps, `0` cross-mesh overlaps).

## 6. Street Props, Trees & Grass

- **Lamppost Orientation:** All lamppost arms must point toward the road (or toward the walkway deep inside pedestrian courtyards).
- **Clean Clearance:** Keep lampposts, benches, and trees off sidewalks, doorway thresholds, stairs, roads, parking stalls, water bodies/creeks, and railway ballast/tracks/crossing signals.
- **Real Tree Positions Only (Google Maps Satellite & Street View):** No random tree scatter. Place trees only where Google Maps satellite imagery or Street View photos show real canopies/trunks:
  - **From Google Maps satellite (especially for parks & woodlands):** extract real canopy crown centers directly from the framed satellite PNG (distinguishing textured dark-green tree crowns from flat mowed grass), verify by plotting dots back onto the satellite PNG, and filter strictly clear of trails, roads, creeks, sports fields, parking lots, and buildings.
  - **From Street View photos:** take the trunk-base pixel `(px, py)`, cast the ray from the pano camera (eye 2.5 m, 90° FOV, 640 px) until it meets `terrain.heightAt`, and keep hits within ~40 m. The treetop pixel gives the height when in frame.
  - Store surveyed trees in a table (e.g. `UWP_TREES` in `uwp.ts` or `WP_SAT_TREES` in `waterlooParkTrees.ts`) with `kind` (`pine`, `spruce`, `columnar`, `broad`, `young`) and height. Let each tree shift up to 3 m to the nearest clear spot if it lands near pavement or a wall.
  - Match the tree kind to the photo/canopy (mature pines with bare lower trunks, spruce, Lombardy poplars, round broadleaf crowns), not one generic tree.
- **Lawn Grass:** Cover open lawns with instanced grass tufts (one `InstancedMesh`, upward normals, colors close to the terrain green) kept 0.35–0.7 m clear of paths, lots, water, rail beds, and buildings and seated on `terrain.heightAt`. Check up close that they read as grass texture, not dark spikes.

## 7. Water Bodies, Creeks & Train Tracks (3D & Overview Map)

- **Water Bodies & Shorelines (`client/src/water.ts`, `terrain.gradeWaterTerrain`):**
  - Interior lakes/ponds sit completely level in carved underwater basins with a smooth shoreline bank collar and sandy-to-deep bed tinting; zero green terrain triangles may poke through the water surface.
  - Border-straddling or outer lakes (e.g., Columbia Lake crossing the DTM outer feather) drape cleanly over terrain so there is no step at the DTM border.
  - Preserve island cutouts (`holes`) in both 3D triangulation and 2D overview map fills (fill each `WaterBody` individually with `"evenodd"` in `map.ts` so overlapping water polygons never punch false holes).
  - Clip open creek ribbons inside `WaterBody` polygons (no double-alpha overlap patches) and skip underground road culverts (`tunnel: true` or inside roads/parking lots) so water never floods pavement; keep creek water cleanly below crossing walkways.
- **Train & ION LRT Tracks (`client/src/railways.ts`, `client/src/map.ts`):**
  - Grade railway corridors smoothly in `terrain.gradePavementTerrain` and lay crushed-granite gravel ballast beds (with ground-hugging sloped shoulders), instanced ties pitched to terrain slope, and twin standard-gauge (`1.435 m`) 3D steel rails on open right-of-way.
  - At road and sidewalk level crossings, suppress ballast/ties and use flush precast concrete crossing panels with dark flangeway grooves and embedded flush rails seated cleanly above road asphalt/curbs (zero dark clipping triangles or z-fighting).
  - Center galvanized overhead catenary masts with twin cantilever arms in the median on double-track sections (side mast on single-track), compute overhead wire heights from smooth terrain (zero vertical wire jogs at crossing edges), and place level-crossing signal masts (white X crossbucks, dual red lamps, upright striped gate arms) on the **outer boulevard edges** away from parallel tracks (never in the center median).
- **Overview Map & Minimap Alignment (`client/src/map.ts`):**
  - Verify lakes (with islands), creeks (beneath roads/bridges), and train/LRT tracks (with cross-ties over bridges and at-grade crossings) match Google Maps roadmap and satellite imagery.

## 8. Build & Visual Verification Gate

- Run `npm run typecheck`, `npm run build`, and **`npm run verify`** (`tools/verify_scene.ts`), which validates the real `Terrain.load` + `buildScene` output in Node and enforces:
  - `0 NaN` / non-finite vertices across all meshes.
  - `0` non-flat parking lots (`maxY - minY <= 5 mm` across all perimeter, midpoint, and interior samples of all 177 campus lots).
  - `0` overlapping parked cars (exact 2D SAT OBB intersection both within each district and **globally across all car meshes combined**).
  - `0` upward-facing (`|normal.y| ≥ 0.7`) triangles more than 5 mm below `terrain.heightAt` on `paths-surfaces`, `campus-parking-lots`, `rail-crossing-panels`, and every district's `*-asphalt` and `*-paint` meshes. Curb side faces and ballast shoulders dip into the ground on purpose and are excluded.
  - Advisory scan for **steep/torn sidewalk triangles** (`paths-surfaces` slope > 35°) and **split-level / elevated entrance exceptions** (access walkways/entrances > 1.5 m above a building's `minY`), which must be inspected visually against Street View.
  - Keep `addDrapedCap`'s chord-error subdivision depth high enough (12–14) so every triangle clears terrain ridges cleanly.
  - Zero console errors in the browser (entries tagged "from an earlier page load" are stale — reload and re-check before reporting them).
- If port 5173 is already taken by the user's own dev server, start Vite on port 5174 (`npx vite client --port 5174 --strictPort`) instead of stopping theirs.
- Capture and visually inspect live browser screenshots covering:
  1. Each side of every building matched against its Google Street View angle, plus **side-profile** shots of staircases, handrails, and pitched-roof eaves.
  2. Close-ups of parking lot corners, stall lines at grazing angles, non-overlapping cars, sidewalk-to-road border connections, doorway thresholds, and road/lot seams.
  3. Any flagged split-level entrances, water bodies, creeks, and train/LRT track crossings in the area (and the overview map `M` if water/rail/footprints changed).
  4. **Adjacent-district regression views** whenever `terrain.ts` or `world.ts` was modified (e.g. University Shops Plaza SW Wing, E5 west grand staircase, UWP parking lots).
