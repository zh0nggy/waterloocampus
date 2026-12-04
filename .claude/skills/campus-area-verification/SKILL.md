---
name: campus-area-verification
description: Checklist for modeling and verifying a campus area (buildings, entrances, roads, sidewalks, parking lots, props) against Google Street View. Use when building, polishing, or verifying any area of the 3D campus, or before declaring an area finished.
---

# Campus Area Verification Checklist

## 1. Google Street View Reference & Side-by-Side Comparison

- Inspect every side of every building, parking lot, road, and entrance in the area on Google Street View before and after modeling. Never guess unseen facades.
- Verify the finished 3D area from the same camera positions and angles as Google Street View (plus close-ups of seams and corners) and confirm the generated scene visibly matches the Street View photos.
- **Get the photos yourself with `tools/fetch_streetview.py`** (needs `GOOGLE_MAPS_API_KEY`; never print or commit the key). Read each saved JPG with the Read tool to see it.
  - Convert local campus metres to lat/lng: `lat = 43.4705 + N / 110540`, `lng = -80.5430 + E / 80770` (same projection as `tools/fetch_osm.py`).
  - Run `--metadata-only` first (free) to confirm a panorama exists and note its capture `date`. Old imagery may predate renovations, so say so when it does.
  - Prefer `--look-at <building lat,lng>` to aim at a facade; use `--around 4` for a quick 360° survey of a junction or lot.
  - Billed images are capped at 200/day and 2,000/month and cached in `tools/.streetview_cache/`. Check `--usage` before a large batch, reuse cached views, and fetch only the angles you need.
  - Match the browser camera to the panorama: convert the printed pano lat/lng back to `pos=E,N`, and set `yaw = -heading × π / 180` (yaw is radians, 0 = north, positive turns west; Street View heading is degrees clockwise from north). Street View `pitch` is degrees; the URL `pitch` is radians.

## 2. Buildings, Heights & Facades

- **True Heights & Storey Counts:** Match real-world heights and exact floor counts to Google Maps/Street View. Never add extra or walk-out floors that don't exist (e.g. no 4th floor on 3-storey buildings).
- **Stepped Wings on Sloped Terrain:** Where connected building halves/wings sit at different terrain heights (e.g. North vs. South wings), step their rooflines separately to match Street View instead of forcing one flat roof height across the whole footprint.
- **Per-Side Facade Accuracy:** Match each building side individually: wall materials, colors, window sizes/grouping/mullions, and blank windowless end-walls where they exist on Street View.
- **Ground Contact (No Fake Gray Plinths):** Remove gray concrete base skirts where real siding or brick meets the grass/ground directly.
- **No Unnecessary Signage:** Omit building/lawn name signs unless explicitly requested.

## 3. Entrances & Doorways

- **Street-View-Confirmed Only:** Confirm every placed entrance actually exists on Google Street View. No fake extra doors on blank walls or triggered by passing sidewalks.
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

## 5. Parking Lots, Markings & Cars

- **Real Placement & Road Access:** Confirm every real parking lot is present in its true location (not shifted onto grass or deleted) and connected to the main/service road so cars can enter and exit.
- **Flat Parking Lots (Cut-and-Fill):** Keep parking lots flat and flush with their road-entry elevation (no vertical retaining cliffs against roads). Where a flat lot overlaps higher terrain, let it dig cleanly into the hillside with a smooth grassy embankment behind the curb like Street View.
- **Straight, Non-Overlapping Lines:** Stall divider lines (white and yellow) must be razor-straight and perpendicular (90°) to their curb and must never overlap curbs, sidewalks, roads, buildings, or grass.
- **Parked Cars:** Add a realistic scatter of parked cars sitting level on the stalls.

## 6. Street Props

- **Lamppost Orientation:** All lamppost arms must point toward the road (or toward the walkway deep inside pedestrian courtyards).
- **Clean Clearance:** Keep lampposts, benches, and trees off sidewalks, doorway thresholds, stairs, roads, and parking stalls.

## 7. Build & Visual Verification Gate

- Run `npm run typecheck`, `npm run build`, and geometry validation (`0 NaN` vertices, zero pavement vertices below terrain, zero console errors in the browser).
- Capture and visually inspect live browser screenshots covering:
  1. Each side of every building matched against its Google Street View angle.
  2. Close-ups of parking lot corners, sidewalk-to-road border connections, doorway thresholds, and road/lot seams.
