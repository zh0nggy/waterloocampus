import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import { isInColleges } from "./colleges";
import { WEST_RES_SAT_TREES } from "./westResidencesTrees";
import {
  addDrapedCap,
  addFlatCap,
  addPitchedRoof,
  addRingWalls,
  addRoofCoping,
  addWallBand,
  addWallBox,
  buildDistrictEntrances,
  buildDistrictGrass,
  buildEastParkingLots,
  buildSurveyedTrees,
  ensureCCW,
  finalizeEastBuckets,
  makeEastBuckets,
  offsetRing,
  orientedRectRing,
  pointInRing,
  ringCentroid,
  ringTerrainRange,
  type Accum,
  type EastBuckets,
  type SurveyedTree,
  type TreeKind,
} from "./eastShared";

/**
 * West Residences & Federation Hall District (REV, MKV, V1, Tutor's Houses, Federation Hall & Greenery):
 * Bounded by Columbia St W (N), Ring Rd West (E), V1 Green / Laurel Creek / Colleges boundary (SE),
 * Westmount Rd N (S), and Columbia Lake / MapBounds west edge (W).
 *
 * 55 OSM building IDs (51 modeled structures + 3 duplicate V1 cluster containers suppressed +
 * 1 OSM bus-shelter box suppressed and replaced by real GRT shelter in streetscape.ts), modeled
 * side-by-side to May 2025 / 2014–2019 Google Street View & 2026 Google Maps Satellite:
 *   - Ron Eydt Village (REV):
 *       * West/North Quad (w43250589) & East/South Quad (w43250588): 3-storey warm russet-brown brick,
 *         continuous horizontal ribbon windows on all 3 levels, pale concrete sills, dark charcoal coping,
 *         blank brick end-walls & ground-level brick pilasters with concrete caps.
 *       * Central Commons (w43250590, 2 parts): 1- & 2-storey stepped warm brown brick dining/commons
 *         block, rooftop mechanical penthouse, SW loading dock canopy & SE glass/white-fascia entrance.
 *       * Covered Glazed Footbridge over Laurel Creek (w1029186776): elevated concrete/steel deck,
 *         full-height green-tinted glass enclosure, dark charcoal columns & pale silver flat roof.
 *       * Park Utility Shed (w141718301): 1-storey warm brown brick shed beside REV Basketball Courts.
 *   - Tutor's Houses (w43250591): stepped 2-storey warm brown brick townhouses + west beech hedge.
 *   - Mackenzie King Village (MKV):
 *       * Main U-Shaped Residence (w148285604): 4-storey (5th walk-out on SW hill) alternating warm
 *         terracotta brick piers & recessed horizontal-ribbed sage-grey metal bays, curved NE/NW brick
 *         & full-height glass stairwell towers, and tall vertical east stairwell glazing.
 *       * South Commons Pavilion (w270412928): 1-storey brick/ribbed-metal & glass entrance commons
 *         topped by a galvanized picket rooftop terrace overlooking the courtyard & paver plaza.
 *   - Village 1 (V1):
 *       * 26 Residence Houses (West 1-6, North 1-6, East 1-6, South 1-8): 3-storey mottled warm brown
 *         brick with signature full-height vertical corner/recess window strips, white spandrel panels,
 *         pale concrete ground belt course on ravine slopes, and tall brick stair/service cores.
 *       * 15 Glazed Connecting Links: 3-storey white-mullion glass curtain-wall atrium bridges.
 *       * Student Village 1 Central Complex (w141712445): 2-storey stepped brick & bold pale-concrete
 *         fascia pavilion (Mudie's), V1 Rooftop terrace railings, NW loading dock, and the iconic 26 m
 *         slender pale-concrete slotted V1 chimney/exhaust spire.
 *       * 3 duplicate OSM cluster outlines (w141712451, w141712447, w141712436) cleanly suppressed.
 *   - Federation Hall (w43250640):
 *       * Warm golden-ochre / honey-tan brick 1-storey perimeter with curved SE rotunda, stepped central
 *         hall with dark charcoal standing-seam hipped roof, uphill NW khaki-stucco fly-loft/stage wing
 *         with dark hipped roof, SE dark-fascia clerestory monitor, east gabled brick/glass main portal
 *         with black tubular railings & concrete globe bollards, SE transformer pad & NE asphalt apron.
 *
 * Unmapped & Street-View-Verified Site Features:
 *   - REV Multi-Sport / Basketball & Ball-Hockey Rink (white hockey dasher boards, end chain-link fences,
 *     4 basketball hoops, 2 red hockey goals, 3 floodlight poles)
 *   - Rev Rd Laurel Creek Bridge 3-bar galvanized tubular aluminum railings
 *   - V1 Community Garden (12 raised cedar planter beds) & courtyard/trail benches & picnic tables
 *   - All 8 campus parking lots (Parking Lot V 4-bay strip + V1 Culdesac + Fed Hall S + MKV/REV small lots)
 *   - 482 Google-Maps-satellite surveyed trees + district lawn grass
 */

const REV_QUAD_IDS = new Set<string>(["w43250589", "w43250588"]);
const REV_COMMONS_ID = "w43250590";
const REV_BRIDGE_ID = "w1029186776";
const REV_SHED_ID = "w141718301";
const TUTORS_ID = "w43250591";
const MKV_MAIN_ID = "w148285604";
const MKV_SOUTH_ID = "w270412928";
const V1_CENTRAL_ID = "w141712445";
const FED_HALL_ID = "w43250640";
const RING_RD_SHELTER_ID = "w1488890715"; // Replaced by GRT bus shelter 1129 in streetscape.ts

/** Duplicate multi-house OSM union outlines in V1 (suppressed to prevent double extrusion). */
const V1_DUPLICATE_CONTAINERS = new Set<string>([
  "w141712451", // outer duplicate of West 3-6
  "w141712447", // outer duplicate of South 1-4
  "w141712436", // outer duplicate of South 5-6
]);

/** All 26 individual Village 1 residence houses. */
const V1_HOUSE_IDS = new Set<string>([
  // West 1-6
  "w293219222", "w141712434", "w293219225", "w293219226", "w293219227", "w293219228",
  // South 1-8
  "w293225023", "w293225024", "w293225025", "w293225026", "w293225027", "w293225028",
  "w350394202", "w141711588",
  // North 1-6
  "w182922421", "w182922418", "w182922417", "w182922411", "w141712440", "w182922401",
  // East 1-6
  "w182922415", "w141718251", "w182922400", "w182922407", "w141718267", "w182922404",
]);

/** All 15 glazed atrium / stair link connectors between Village 1 houses. */
const V1_LINK_IDS = new Set<string>([
  "w350394203", "w294030019", "w294030020", "w182922402", "w182922406",
  "w182922405", "w294030021", "w182922409", "w294269724", "w294269725",
  "w182922403", "w182922420", "w182922419", "w182922408", "w182922416",
]);

const WEST_RES_BLDG_SET = new Set<string>([
  ...REV_QUAD_IDS,
  REV_COMMONS_ID,
  REV_BRIDGE_ID,
  REV_SHED_ID,
  TUTORS_ID,
  MKV_MAIN_ID,
  MKV_SOUTH_ID,
  V1_CENTRAL_ID,
  FED_HALL_ID,
  RING_RD_SHELTER_ID,
  ...V1_DUPLICATE_CONTAINERS,
  ...V1_HOUSE_IDS,
  ...V1_LINK_IDS,
]);

/** All 8 parking lots in REV, MKV, V1 & Federation Hall. */
const WEST_RES_PARKING_IDS = new Set<string>([
  "w142431347", // Parking Lot V west (north of REV)
  "w142431350", // Parking Lot V center-west (north of REV/MKV)
  "w142431345", // Parking Lot V center-east (north of MKV/V1)
  "w142431348", // Parking Lot V east (north of V1 North)
  "w137280548", // Federation Hall south / V1 NE parking strip
  "w141718272", // V1 West Culdesac oval lot
  "w175808942", // Tutor's Houses / MKV small service lot
  "w573764362", // REV central small visitor lot
]);

// ---------- District Boundary Geometry (exported for streetscape.ts) ----------

const WESTMOUNT_CURVE: [number, number][] = [
  [-1120, -70], [-1010, -134], [-927, -162], [-842, -168],
  [-713, -148], [-617, -138], [-554, -166], [-495, -200],
];

const COLUMBIA_CURVE: [number, number][] = [
  [-1196, 7], [-1067, 84], [-844, 194], [-661, 284],
  [-412, 404], [-294, 463],
];

/** Eastern Ring Rd West boundary E(n) from V1 Green north past Federation Hall to Columbia St W. */
const RING_RD_EAST_CURVE: [number, number][] = [
  [90, -345], [130, -380], [170, -400], [210, -412],
  [250, -412], [290, -405], [330, -385], [365, -355], [405, -325],
];

function interpCurve(curve: [number, number][], x: number): number {
  if (x <= curve[0][0]) return curve[0][1];
  const last = curve[curve.length - 1];
  if (x >= last[0]) return last[1];
  for (let i = 0; i < curve.length - 1; i++) {
    const [x0, y0] = curve[i], [x1, y1] = curve[i + 1];
    if (x >= x0 && x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return last[1];
}

/**
 * True if `(e, n)` lies inside the West Residences & Federation Hall district
 * (between Columbia St W, Ring Rd West, Colleges/Laurel Creek, and Westmount Rd N).
 * Negative `margin` expands slightly outward to include perimeter roads in streetscape.ts.
 */
export function isInWestResidences(e: number, n: number, margin = 4.0): boolean {
  if (e < -1094 - Math.max(0, -margin) || e > -325 + Math.max(0, -margin)) return false;
  if (n < -172 - Math.max(0, -margin) || n > 402 + Math.max(0, -margin)) return false;
  if (n < interpCurve(WESTMOUNT_CURVE, e) + margin) return false;
  if (n > interpCurve(COLUMBIA_CURVE, e) - margin) return false;
  if (e > interpCurve(RING_RD_EAST_CURVE, n) - margin) return false;
  if (margin >= 0 && isInColleges(e, n, 0)) return false;
  return true;
}

// ---------- Unmapped & Street-View-Verified Feature Tables ----------

/**
 * REV Multi-Sport / Basketball & Ball-Hockey Rink east of REV South Quad.
 * Verified on 2026 satellite (01_rev_west_sat_overlay.png) & Street View (pano XiOG-QS_nQiwemEXsFOFHg 2014-09).
 */
const REV_SPORTS_RINK = {
  ce: -746.5,
  cn: -87.5,
  lenU: 46.0, // East-West length along trail
  widV: 27.5, // North-South width
  yaw: 0.04,
  note: "REV Basketball & Ball-Hockey Rink (satellite 2026 + pano XiOG-QS_nQiwemEXsFOFHg 2014-09)",
};

/**
 * Rev Rd bridge over Laurel Creek (path[106]): 3-bar galvanized tubular aluminum railings.
 * Verified on Street View (pano AhlfPI_I6tw2pZf6Y89eTA 2014-09).
 */
const REV_RD_BRIDGE = {
  a: [-798.24, -52.26] as Vec2,
  b: [-806.17, -35.43] as Vec2,
  halfWidth: 2.69, // Matches service road hw (2.6) + half curb (0.09)
  note: "Rev Rd Laurel Creek road bridge railings (path[106], pano AhlfPI_I6tw2pZf6Y89eTA 2014-09)",
};

/**
 * V1 Community Garden raised wooden planter beds south of V1 East / west of V1 Green.
 * Verified on 2026 Google Maps satellite (03_v1_east_green_sat_overlay.png).
 */
const V1_COMMUNITY_GARDEN = {
  ce: -506.0,
  cn: 33.5,
  yaw: -0.25, // slight NNW tilt matching satellite layout
  cols: 2,
  rows: 6,
  bedW: 3.4,
  bedL: 2.2,
  gapX: 2.2,
  gapY: 1.6,
  note: "V1 Community Garden raised beds (satellite 03_v1_east_green 2026)",
};

/**
 * Federation Hall unmapped NE asphalt service/parking apron & SE electrical switchgear pad.
 * Verified on 2026 satellite (04_fedhall_north_sat_overlay.png) & May 2025 Street View
 * (panos Gj3Wtq6x6irSBElUn5DX9w & eDwjokz1kn0KBmITbMrt3g).
 */
const FED_HALL_NE_APRON: Vec2[] = [
  [-459.0, 333.5],
  [-444.5, 344.0],
  [-422.5, 323.0],
  [-433.5, 310.5],
];

/**
 * Federation Hall flat SW paved service court & stepped concrete retaining wall holding back the Columbia St W hill.
 * Verified on May 2025 Villages Rd Street View & 2026 satellite (04_fedhall_north_sat_overlay.png).
 */
const FED_HALL_SW_COURT: Vec2[] = [
  [-478.0, 292.9],
  [-485.0, 284.8],
  [-469.5, 270.8],
  [-461.8, 278.8],
];

const FED_HALL_RETAINING_WALL = {
  top: [-478.3, 293.3] as Vec2, // at Fed Hall west brick corner
  bot: [-487.2, 283.0] as Vec2, // descending SW to Villages Rd
  note: "Fed Hall SW stepped concrete retaining wall + galvanized fence (May 2025 Street View)",
};

const FED_HALL_SWITCHGEAR = {
  e: -436.2,
  n: 263.8,
  yaw: 0.42,
  note: "Fed Hall SE concrete transformer/switchgear pad & yellow bollard (pano eDwjokz1kn0KBmITbMrt3g 2025-05)",
};

/**
 * V1 Central Complex iconic 26 m slender pale-concrete chimney/exhaust spire.
 * Verified on Street View (panos r3gojSK6XeDawp40u_v6pA 2014-09, yszqnbEeb44exoI4zpTfvA 2015-08,
 * 4SuGXlEtFbI8ZaMFv20hiw 2019-07).
 */
const V1_CHIMNEY_SPIRE = {
  e: -553.0,
  n: 121.0,
  yaw: 0.46,
  height: 26.0,
  note: "V1 Great Hall tall pale-concrete slotted exhaust spire (panos r3gojSK6XeDawp40u_v6pA, yszqnbEeb44exoI4zpTfvA)",
};

/** Courtyard & trail park benches / picnic tables across REV, MKV, V1 & Federation Hall. */
const WEST_RES_BENCHES: { e: number; n: number; yaw: number; note: string }[] = [
  { e: -846.0, n: -40.5, yaw: 0.35, note: "REV creek north lawn bench (pano ZNHTcYte2Zo96YbZbmcUnQ)" },
  { e: -768.0, n: 85.0,  yaw: 1.50, note: "MKV inner courtyard lawn bench W (satellite 2026)" },
  { e: -746.0, n: 92.0,  yaw: -1.55, note: "MKV inner courtyard lawn bench E (satellite 2026)" },
  { e: -535.0, n: 64.0,  yaw: 0.45, note: "V1 south trail overlook bench (pano r3gojSK6XeDawp40u_v6pA)" },
  { e: -446.0, n: 96.0,  yaw: 0.65, note: "V1 Green NW trail bench (pano QNsMnThkeAhopx08C_tVyw)" },
  { e: -424.0, n: 266.0, yaw: -0.55, note: "Federation Hall SE lawn bench (pano eDwjokz1kn0KBmITbMrt3g)" },
];

const WEST_RES_PICNIC_TABLES: { e: number; n: number; yaw: number; note: string }[] = [
  { e: -904.0, n: 12.0,  yaw: 0.40, note: "REV North Quad inner courtyard picnic table (satellite 2026)" },
  { e: -894.0, n: 20.0,  yaw: 0.40, note: "REV North Quad inner courtyard picnic table 2 (satellite 2026)" },
  { e: -862.0, n: -96.0, yaw: -0.35, note: "REV South Quad courtyard picnic table (satellite 2026)" },
  { e: -758.0, n: 98.0,  yaw: 0.15, note: "MKV inner courtyard picnic table (satellite 2026)" },
  { e: -578.0, n: 125.0, yaw: 0.45, note: "V1 Central plaza picnic table (satellite 2026)" },
  { e: -512.0, n: 56.0,  yaw: 0.25, note: "V1 Community Garden north picnic table (satellite 2026)" },
];

// ---------- Shared Palette ----------

const COL_REV_BRICK = new THREE.Color(0x8c5c42);
const COL_REV_BRICK_DARK = new THREE.Color(0x764c36);
const COL_MKV_BRICK = new THREE.Color(0x9e563b);
const COL_MKV_METAL = new THREE.Color(0x8f968d);
const COL_MKV_FASCIA = new THREE.Color(0x52575c);
const COL_V1_BRICK = new THREE.Color(0x885840);
const COL_V1_BRICK_ALT = new THREE.Color(0x7c503a);
const COL_FED_BRICK = new THREE.Color(0xc59256);
const COL_FED_STUCCO = new THREE.Color(0xa69b80);
const COL_FED_ROOF = new THREE.Color(0x373a3e);
const COL_CONCRETE = new THREE.Color(0xc7c3ba);
const COL_CONCRETE_DARK = new THREE.Color(0x96938b);
const COL_TRIM_DARK = new THREE.Color(0x36393e);
const COL_TRIM_SILVER = new THREE.Color(0xb8bec2);
const COL_TRIM_WHITE = new THREE.Color(0xe4e6e2);
const COL_GLASS_SKY = new THREE.Color(0x6d8ea3);
const COL_GLASS_GREEN = new THREE.Color(0x5f8c82);
const COL_GLASS_DARK = new THREE.Color(0x4c6678);
const COL_ROOF_GRAVEL = new THREE.Color(0x73767b);
const COL_ROOF_DARK = new THREE.Color(0x4a4d52);
const COL_WHITE_BOARD = new THREE.Color(0xeaece9);
const COL_COURT_CONC = new THREE.Color(0xbdb9af);
const COL_RED_GOAL = new THREE.Color(0xc4362c);
const COL_ORANGE_RIM = new THREE.Color(0xd95f1e);
const COL_WOOD_CEDAR = new THREE.Color(0x8b623e);
const COL_SOIL_DARK = new THREE.Color(0x4f3e2e);
const COL_YELLOW_BOLLARD = new THREE.Color(0xe5b822);
// buckets.asphalt already applies a dark asphalt canvas texture, so tint near-white to match road asphalt
const COL_ASPHALT_APRON = new THREE.Color(0xd2d5d9);

// ---------- Local Geometry Helpers ----------

function distPointToSeg2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 1e-6 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const ex = px - (ax + t * dx), ey = py - (ay + t * dy);
  return ex * ex + ey * ey;
}

/** Sample median terrain height around a polygon perimeter (avoids single corner outliers). */
function ringMedianTerrainY(ring: Vec2[], terrain: Terrain): number {
  const ys: number[] = [];
  for (let i = 0; i < ring.length; i++) {
    ys.push(terrain.heightAt(ring[i][0], ring[i][1]));
  }
  ys.sort((a, b) => a - b);
  return ys[Math.floor(ys.length * 0.5)] ?? 0;
}

/** Edge-local box centered at distance `along` from `a` toward `b`, protruding outward by `depth`. */
function edgeBox(
  acc: Accum,
  a: Vec2,
  b: Vec2,
  along: number,
  y0: number,
  y1: number,
  width: number,
  depth: number,
  col: THREE.Color,
): void {
  const dx = b[0] - a[0], dn = b[1] - a[1];
  const len = Math.hypot(dx, dn);
  if (len < 1e-4) return;
  const ux = dx / len, un = dn / len;
  // CCW ring -> outward normal is (un, -ux)
  const nx = un, ny = -ux;
  const e = a[0] + ux * along + nx * depth * 0.5;
  const n = a[1] + un * along + ny * depth * 0.5;
  addWallBox(acc, e, n, nx, ny, y0, y1, width, depth, col);
}

/** Add a continuous horizontal ribbon window band with vertical mullions & pale sill ledge along edge a->b. */
function addRibbonWindowBand(
  buckets: EastBuckets,
  a: Vec2,
  b: Vec2,
  yBot: number,
  yTop: number,
  t0: number,
  t1: number,
  glassCol: THREE.Color,
  mullionStep = 1.6,
): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const spanLen = (t1 - t0) * len;
  if (spanLen < 1.2) return;
  addWallBand(buckets.glass, a, b, t0, t1, yBot, yTop, 0.04, glassCol);
  // Crisp sill & head trim
  edgeBox(buckets.trim, a, b, (t0 + t1) * 0.5 * len, yBot - 0.06, yBot + 0.05, spanLen + 0.08, 0.14, COL_CONCRETE);
  edgeBox(buckets.trim, a, b, (t0 + t1) * 0.5 * len, yTop - 0.04, yTop + 0.06, spanLen + 0.08, 0.09, COL_TRIM_DARK);
  // Vertical aluminum mullions
  const count = Math.max(1, Math.floor(spanLen / mullionStep));
  for (let i = 0; i <= count; i++) {
    const along = (t0 + ((t1 - t0) * i) / count) * len;
    edgeBox(buckets.trim, a, b, along, yBot, yTop, 0.09, 0.08, COL_TRIM_SILVER);
  }
}

/** Add a tall continuous vertical V1-style window slit spanning all storeys with white spandrel panels. */
function addVerticalWindowStrip(
  buckets: EastBuckets,
  a: Vec2,
  b: Vec2,
  alongCenter: number,
  width: number,
  baseY: number,
  floors: number,
  floorH: number,
): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const t0 = Math.max(0.02, (alongCenter - width * 0.5) / len);
  const t1 = Math.min(0.98, (alongCenter + width * 0.5) / len);
  if ((t1 - t0) * len < 0.6) return;
  const mid = (t0 + t1) * 0.5 * len;
  const w = (t1 - t0) * len;
  for (let f = 0; f < floors; f++) {
    const fy = baseY + f * floorH;
    // Tall casement window glass
    addWallBand(buckets.glass, a, b, t0, t1, fy + 0.38, fy + floorH - 0.35, 0.05, COL_GLASS_SKY);
    // White vertical side/center mullions
    edgeBox(buckets.trim, a, b, mid, fy + 0.38, fy + floorH - 0.35, 0.08, 0.09, COL_TRIM_WHITE);
    edgeBox(buckets.trim, a, b, t0 * len, fy + 0.35, fy + floorH - 0.30, 0.08, 0.09, COL_TRIM_WHITE);
    edgeBox(buckets.trim, a, b, t1 * len, fy + 0.35, fy + floorH - 0.30, 0.08, 0.09, COL_TRIM_WHITE);
    // Crisp white/concrete horizontal floor spandrel panel between storeys
    edgeBox(buckets.trim, a, b, mid, fy, fy + 0.38, w + 0.06, 0.10, COL_TRIM_WHITE);
  }
  // Top lintel cap
  const topY = baseY + floors * floorH;
  edgeBox(buckets.trim, a, b, mid, topY - 0.35, topY - 0.08, w + 0.06, 0.10, COL_TRIM_WHITE);
}

/** Add a solid 3D railing segment (posts + top/mid rails) between two 3D points. */
function addRailingSegment3D(
  acc: Accum,
  ax: number, ay: number, an: number,
  bx: number, by: number, bn: number,
  height: number,
  postSpacing: number,
  col: THREE.Color,
  railBars = 2,
): void {
  const dx = bx - ax, dn = bn - an;
  const len = Math.hypot(dx, dn);
  if (len < 0.2) return;
  const yaw = Math.atan2(dn, dx);
  const steps = Math.max(1, Math.round(len / postSpacing));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const e = ax + dx * t, n = an + dn * t, y = ay + (by - ay) * t;
    acc.box(e, y + height * 0.5, -n, 0.06, height, 0.06, yaw, col);
  }
  // Sloped horizontal rail bars using true sloped 3D quads (continuous sloped bars, never stepped)
  const ux = dx / len, un = dn / len;
  const px = -un * 0.03, pn = ux * 0.03;
  for (let b = 0; b < railBars; b++) {
    const frac = railBars === 1 ? 1.0 : 0.42 + (0.58 * b) / (railBars - 1);
    const ry0 = ay + height * frac, ry1 = by + height * frac;
    const h = 0.045;
    // Left, right, top faces of rail bar
    const aL: [number, number, number] = [ax + px, ry0, -(an + pn)];
    const bL: [number, number, number] = [bx + px, ry1, -(bn + pn)];
    const bLT: [number, number, number] = [bx + px, ry1 + h, -(bn + pn)];
    const aLT: [number, number, number] = [ax + px, ry0 + h, -(an + pn)];
    const aR: [number, number, number] = [ax - px, ry0, -(an - pn)];
    const bR: [number, number, number] = [bx - px, ry1, -(bn - pn)];
    const bRT: [number, number, number] = [bx - px, ry1 + h, -(bn - pn)];
    const aRT: [number, number, number] = [ax - px, ry0 + h, -(an - pn)];
    acc.quad(aL, bL, bLT, aLT, col);
    acc.quad(bR, aR, aRT, bRT, col);
    acc.quad(aLT, bLT, bRT, aRT, col);
    acc.quad(aR, bR, bL, aL, col);
  }
}

// ---------- 1. Ron Eydt Village (REV) ----------

function buildREVQuad(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ring, terrain);
  const baseY = maxY + 0.04;
  const wallBot = minY - 2.4;
  const floors = 3;
  const floorH = 3.15;
  const roofY = baseY + floors * floorH;

  // Main warm earthy-brown brick shell + gravel flat roof + crisp dark charcoal coping
  addRingWalls(buckets.brick, ring, wallBot, roofY, COL_REV_BRICK);
  addFlatCap(buckets.roof, ring, roofY, COL_ROOF_GRAVEL);
  addRoofCoping(buckets.trim, ring, roofY, 0.34, 0.24, COL_TRIM_DARK);

  // Per-edge facade: long sides get continuous 3-storey horizontal ribbon windows + ground pilasters;
  // short end-walls (< 12.5 m) stay solid blank warm-brown brick (Tvv7H06LVt3X3ix-vnAIEA & as0TadkOgdS9osSlMqkEsw)
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 12.5) continue; // blank brick end-wall
    const pad = Math.min(0.14, 1.35 / len);
    for (let f = 0; f < floors; f++) {
      const yBot = baseY + f * floorH + (f === 0 ? 0.55 : 0.85);
      const yTop = baseY + f * floorH + (f === 0 ? 2.25 : 2.38);
      addRibbonWindowBand(buckets, a, c, yBot, yTop, pad, 1 - pad, COL_GLASS_SKY, 1.85);
    }
    // Ground-floor brick buttress pilasters with small sloped concrete caps (as0TadkOgdS9osSlMqkEsw)
    const pilStep = 6.2;
    const pilN = Math.floor((len - 4.0) / pilStep);
    for (let k = 1; k <= pilN; k++) {
      const along = (k * len) / (pilN + 1);
      edgeBox(buckets.brick, a, c, along, wallBot, baseY + 2.55, 0.52, 0.24, COL_REV_BRICK_DARK);
      edgeBox(buckets.trim, a, c, along, baseY + 2.55, baseY + 2.72, 0.58, 0.28, COL_CONCRETE);
    }
  }

  // Rooftop brick stair/mechanical penthouses at quad interior bend points
  const [ce, cn] = ringCentroid(ring);
  buckets.brick.box(ce, roofY + 1.1, -cn, 7.5, 2.2, 5.0, 0.45, COL_REV_BRICK_DARK);
  buckets.roof.box(ce, roofY + 2.24, -cn, 7.7, 0.12, 5.2, 0.45, COL_ROOF_DARK);
}

function buildREVCommons(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const parts = b.parts && b.parts.length >= 2 ? b.parts : [{ footprint: b.footprint, height: 8.4 }];
  for (let pi = 0; pi < parts.length; pi++) {
    const p = parts[pi];
    const ring = ensureCCW(p.footprint);
    const { minY, maxY } = ringTerrainRange(ring, terrain);
    const baseY = maxY + 0.04;
    const wallBot = minY - 2.4;
    const isTall = (p.height ?? 5) > 6.5;
    const roofY = baseY + (isTall ? 8.2 : 4.7);

    addRingWalls(buckets.brick, ring, wallBot, roofY, COL_REV_BRICK);
    addFlatCap(buckets.roof, ring, roofY, COL_ROOF_GRAVEL);
    addRoofCoping(buckets.trim, ring, roofY, 0.36, 0.26, COL_TRIM_DARK);

    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len < 6.0) continue;
      // Wide ground-level dining/commons glazing
      addRibbonWindowBand(buckets, a, c, baseY + 0.8, baseY + 3.2, 0.12, 0.88, COL_GLASS_SKY, 2.4);
      if (isTall) {
        addRibbonWindowBand(buckets, a, c, baseY + 4.8, baseY + 6.9, 0.15, 0.85, COL_GLASS_DARK, 2.6);
      }
    }

    if (isTall) {
      // Dark mechanical penthouse box on roof (ZNHTcYte2Zo96YbZbmcUnQ)
      const [ce, cn] = ringCentroid(ring);
      buckets.panel.box(ce, roofY + 1.4, -cn, 11.5, 2.8, 8.0, 0.72, COL_ROOF_DARK);
    }
  }

  // SE main entrance glass canopy & white fascia leading toward REV covered bridge (ZNHTcYte2Zo96YbZbmcUnQ)
  const entE = -880.5, entN = -38.5;
  const ey = terrain.heightAt(entE, entN);
  buckets.trim.box(entE, ey + 3.35, -entN, 6.2, 0.42, 4.4, 0.72, COL_TRIM_WHITE);
  buckets.glass.box(entE, ey + 1.65, -entN, 5.2, 3.1, 3.4, 0.72, COL_GLASS_SKY);

  // SW loading dock steel canopy & concrete retaining wall (okSCYY6ksOFCflga6cUzgw 2025-05)
  const dockE = -936.0, dockN = -24.0;
  const dy = terrain.heightAt(dockE, dockN);
  buckets.trim.box(dockE, dy + 3.6, -dockN, 5.4, 0.24, 3.6, 0.72, COL_TRIM_DARK);
  buckets.trim.box(dockE - 2.1, dy + 1.8, -(dockN - 1.2), 0.18, 3.6, 0.18, 0, COL_TRIM_DARK);
  buckets.trim.box(dockE + 1.8, dy + 1.8, -(dockN - 1.8), 0.18, 3.6, 0.18, 0, COL_TRIM_DARK);
}

/**
 * REV Enclosed Glazed Pedestrian Footbridge over Laurel Creek (w1029186776).
 * Verified on Street View (pano hLm2Z3TRpfMLy6etlowRpg 2014-09): elevated concrete deck
 * on steel girders spanning cleanly over creek water, full-height green-tinted glass enclosure,
 * dark charcoal steel columns every ~4 m, and pale silver-grey flat metal roof fascia.
 */
function buildREVCoveredBridge(buckets: EastBuckets, terrain: Terrain): void {
  const southE = -876.1, southN = -109.2;
  const northE = -879.5, northN = -39.6;
  const yS = terrain.heightAt(southE, southN);
  const yN = terrain.heightAt(northE, northN);
  const deckY = Math.max(yS, yN) + 0.12;
  const roofY = deckY + 3.35;

  const dx = northE - southE, dn = northN - southN;
  const len = Math.hypot(dx, dn);
  const ux = dx / len, un = dn / len;
  const px = -un, pn = ux; // perpendicular (east-west)
  const yaw = Math.atan2(dn, dx);
  const midE = (southE + northE) * 0.5;
  const midN = (southN + northN) * 0.5;
  const halfW = 1.85;

  // Concrete bridge deck slab & twin dark steel I-beam girders spanning over Laurel Creek
  buckets.trim.box(midE, deckY - 0.18, -midN, len, 0.36, halfW * 2 + 0.35, yaw, COL_CONCRETE);
  buckets.trim.box(midE + px * (halfW - 0.25), deckY - 0.62, -(midN + pn * (halfW - 0.25)), len - 4.0, 0.58, 0.28, yaw, COL_TRIM_DARK);
  buckets.trim.box(midE - px * (halfW - 0.25), deckY - 0.62, -(midN - pn * (halfW - 0.25)), len - 4.0, 0.58, 0.28, yaw, COL_TRIM_DARK);

  // Concrete abutments seated into north & south creek banks (never blocking water channel)
  for (const frac of [0.06, 0.22, 0.78, 0.94]) {
    const ae = southE + dx * frac, an = southN + dn * frac;
    const gy = terrain.heightAt(ae, an) - 1.2;
    const pierH = Math.max(0.4, deckY - 0.36 - gy);
    buckets.trim.box(ae, gy + pierH * 0.5, -an, 1.1, pierH, halfW * 2.0, yaw, COL_CONCRETE_DARK);
  }

  // Full-height green-tinted glass enclosure along both long sides
  const glassH = roofY - deckY - 0.55;
  buckets.glass.box(midE + px * (halfW - 0.08), deckY + 0.22 + glassH * 0.5, -(midN + pn * (halfW - 0.08)), len - 1.2, glassH, 0.08, yaw, COL_GLASS_GREEN);
  buckets.glass.box(midE - px * (halfW - 0.08), deckY + 0.22 + glassH * 0.5, -(midN - pn * (halfW - 0.08)), len - 1.2, glassH, 0.08, yaw, COL_GLASS_GREEN);

  // Dark charcoal steel columns every ~4.0 m along both sides (hLm2Z3TRpfMLy6etlowRpg)
  const colSteps = Math.max(8, Math.round(len / 4.0));
  for (let i = 0; i <= colSteps; i++) {
    const t = i / colSteps;
    const ce = southE + dx * t, cn = southN + dn * t;
    for (const s of [-1, 1]) {
      buckets.trim.box(ce + px * halfW * s, deckY + (roofY - deckY) * 0.5, -(cn + pn * halfW * s), 0.16, roofY - deckY, 0.16, yaw, COL_TRIM_DARK);
    }
  }

  // Pale silver-grey flat roof & overhanging fascia band
  buckets.panel.box(midE, roofY - 0.14, -midN, len + 0.4, 0.44, halfW * 2 + 0.55, yaw, COL_TRIM_SILVER);
  buckets.roof.box(midE, roofY + 0.10, -midN, len + 0.2, 0.08, halfW * 2 + 0.40, yaw, COL_ROOF_DARK);
}

function buildREVShed(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ring, terrain);
  const roofY = maxY + 3.4;
  addRingWalls(buckets.brick, ring, minY - 1.8, roofY, COL_REV_BRICK);
  addFlatCap(buckets.roof, ring, roofY, COL_ROOF_DARK);
  addRoofCoping(buckets.trim, ring, roofY, 0.24, 0.20, COL_TRIM_DARK);
}

// ---------- 2. Tutor's Houses (w43250591) ----------

function buildTutorsHouses(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ring, terrain);
  // 2-storey stepped warm brown brick townhouses (pano cACsIoWzVMjyXaw0cmNNwA 2025-05)
  const baseY = maxY + 0.04;
  const roofY = baseY + 6.4;

  addRingWalls(buckets.brick, ring, minY - 2.4, roofY, COL_REV_BRICK);
  addFlatCap(buckets.roof, ring, roofY, COL_ROOF_GRAVEL);
  addRoofCoping(buckets.trim, ring, roofY, 0.30, 0.22, COL_TRIM_DARK);

  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 3.6) continue;
    addRibbonWindowBand(buckets, a, c, baseY + 0.9, baseY + 2.3, 0.16, 0.84, COL_GLASS_SKY, 1.8);
    addRibbonWindowBand(buckets, a, c, baseY + 3.7, baseY + 5.2, 0.16, 0.84, COL_GLASS_SKY, 1.8);
  }

  // Iconic trimmed olive-bronze beech privacy hedge along west Rev Rd lawn (cACsIoWzVMjyXaw0cmNNwA 2025-05)
  const hStartE = -814.5, hStartN = 3.0;
  const hEndE = -819.5, hEndN = 25.5;
  const segs = 14;
  const hedgeColA = new THREE.Color(0x6e603c);
  const hedgeColB = new THREE.Color(0x5c6838);
  for (let i = 0; i < segs; i++) {
    const t = (i + 0.5) / segs;
    const e = hStartE + (hEndE - hStartE) * t;
    const n = hStartN + (hEndN - hStartN) * t;
    const gy = terrain.heightAt(e, n);
    const r = 0.82 + ((i * 37) % 5) * 0.05;
    const h = 1.65 + ((i * 29) % 4) * 0.12;
    const col = i % 2 === 0 ? hedgeColA : hedgeColB;
    buckets.trim.prism(e, n, gy, gy + 0.55, 0.08, 0.06, 5, COL_WOOD_CEDAR, false);
    buckets.foliage.prism(e, n, gy + 0.45, gy + 0.45 + h * 0.6, r * 0.85, r, 7, col, false);
    buckets.foliage.prism(e, n, gy + 0.45 + h * 0.6, gy + 0.45 + h, r, r * 0.45, 7, col, true);
  }
}

// ---------- 3. Mackenzie King Village (MKV) ----------

function buildMKV(
  mainBldg: Building | undefined,
  southBldg: Building | undefined,
  buckets: EastBuckets,
  terrain: Terrain,
): void {
  if (mainBldg) {
    const ring = ensureCCW(mainBldg.footprint);
    const { minY } = ringTerrainRange(ring, terrain);
    // Main U-shape sits on the upper north/east terrace with 4 residential storeys above the outer lawn;
    // sample BOTH the footprint and a 3.5 m outer ring along N>=80 so graded perimeter berms never bury floor 1.
    // SW corner drops downhill to Rev Rd exposing a real walk-out service floor (pano eiiLUvMrF-JkiwWHE_lIxA).
    const outerSampleRing = offsetRing(ring, 3.5);
    let northMaxY = -Infinity;
    for (const r of [ring, outerSampleRing]) {
      for (let i = 0; i < r.length; i++) {
        if (r[i][1] >= 80) {
          const hy = terrain.heightAt(r[i][0], r[i][1]);
          if (hy > northMaxY) northMaxY = hy;
        }
      }
    }
    const mainBaseY = (Number.isFinite(northMaxY) ? northMaxY : ringMedianTerrainY(ring, terrain)) + 0.04;
    const floors = 4;
    const floorH = 3.25;
    const roofY = mainBaseY + floors * floorH;
    const wallBot = minY - 2.4;

    // Warm terracotta/red-brown brick core + flat gravel roof + crisp metal coping
    addRingWalls(buckets.brick, ring, wallBot, roofY, COL_MKV_BRICK);
    addFlatCap(buckets.roof, ring, roofY, COL_ROOF_GRAVEL);
    addRoofCoping(buckets.trim, ring, roofY, 0.34, 0.24, COL_MKV_FASCIA);

    // Alternating brick projecting piers & horizontal-ribbed sage-grey metal window bays
    // (panos AMiyx5vAy0DZ7kepcRAS8w, eFItE9x2OcHgbzeO0hxYZg, lMxhfTY1IXhuB0hVLYyJLw, eiiLUvMrF-JkiwWHE_lIxA)
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len < 3.0) continue;

      const edgeMidE = (a[0] + c[0]) * 0.5, edgeMidN = (a[1] + c[1]) * 0.5;
      const edgeMidY = terrain.heightAt(edgeMidE, edgeMidN);
      const hasWalkout = edgeMidY < mainBaseY - 2.0;

      // Flush East facade twin-slot glazed stairwell feature directly on the real driveway wall
      // (edge[72] around (-723.9, 105.4), pano lMxhfTY1IXhuB0hVLYyJLw 2025-05)
      if (edgeMidE > -726.5 && edgeMidE < -719.0 && edgeMidN >= 100.0 && edgeMidN <= 109.0 && len >= 4.5) {
        addWallBand(buckets.siding, a, c, 0.04, 0.96, wallBot, roofY + 0.45, 0.08, COL_MKV_METAL);
        edgeBox(buckets.panel, a, c, len * 0.5, roofY - 0.4, roofY + 0.72, len + 0.2, 0.24, COL_MKV_FASCIA);
        addWallBand(buckets.glass, a, c, 0.16, 0.42, mainBaseY + 0.6, roofY - 0.5, 0.12, COL_GLASS_SKY);
        addWallBand(buckets.glass, a, c, 0.58, 0.84, mainBaseY + 0.6, roofY - 0.5, 0.12, COL_GLASS_SKY);
        edgeBox(buckets.trim, a, c, len * 0.5, mainBaseY + 0.4, roofY - 0.4, 0.22, 0.16, COL_TRIM_SILVER);
        continue;
      }

      // Subdivide long edges into alternating ~5.8 m brick/metal bays
      const bayCount = Math.max(1, Math.round(len / 6.0));
      const bayLen = len / bayCount;
      for (let bi = 0; bi < bayCount; bi++) {
        const bStart = bi * bayLen;
        const bMid = bStart + bayLen * 0.5;
        const isMetalBay = len >= 4.2 && (bayCount === 1 ? i % 2 === 0 : bi % 2 === 0);

        if (isMetalBay) {
          const panelW = Math.max(1.8, bayLen * 0.64);
          const t0 = (bMid - panelW * 0.5) / len;
          const t1 = (bMid + panelW * 0.5) / len;
          // Horizontal-ribbed sage-grey corrugated metal cladding panel spanning all 4 residential storeys
          addWallBand(buckets.siding, a, c, t0, t1, mainBaseY + 0.1, roofY - 0.1, 0.04, COL_MKV_METAL);
          // Dark charcoal rooftop metal fascia box above the bay
          edgeBox(buckets.panel, a, c, bMid, roofY - 0.45, roofY + 0.52, panelW + 0.16, 0.22, COL_MKV_FASCIA);

          // Paired white-framed residential windows on each of the 4 storeys
          for (let f = 0; f < floors; f++) {
            const fy = mainBaseY + f * floorH;
            const winW = Math.min(2.6, panelW * 0.78);
            const wt0 = (bMid - winW * 0.5) / len;
            const wt1 = (bMid + winW * 0.5) / len;
            addWallBand(buckets.glass, a, c, wt0, wt1, fy + 0.95, fy + 2.35, 0.07, COL_GLASS_SKY);
            edgeBox(buckets.trim, a, c, bMid, fy + 0.95, fy + 2.35, 0.10, 0.09, COL_TRIM_WHITE);
            edgeBox(buckets.trim, a, c, bMid, fy + 0.88, fy + 0.98, winW + 0.08, 0.12, COL_CONCRETE);
          }
        } else if (bayLen >= 4.4) {
          // Projecting brick pier with crisp concrete belt course at 1st floor
          edgeBox(buckets.brick, a, c, bMid, wallBot, roofY + 0.35, Math.min(3.2, bayLen * 0.55), 0.28, COL_MKV_BRICK);
          edgeBox(buckets.trim, a, c, bMid, mainBaseY + 3.05, mainBaseY + 3.22, Math.min(3.3, bayLen * 0.58), 0.34, COL_CONCRETE);
        }

        // Walk-out basement service windows on downhill SW Rev Rd facade
        if (hasWalkout && bi % 2 === 0 && bayLen >= 3.5) {
          const wt0 = (bMid - 1.0) / len;
          const wt1 = (bMid + 1.0) / len;
          addWallBand(buckets.glass, a, c, wt0, wt1, mainBaseY - 2.2, mainBaseY - 0.9, 0.06, COL_GLASS_DARK);
        }
      }
    }

    // Iconic semicircular curved brick + tall full-height glass stairwell towers at exact NE & NW corners
    // Verified on May 2025 Street View (panos eFItE9x2OcHgbzeO0hxYZg & AMiyx5vAy0DZ7kepcRAS8w) and w148285604 vertices
    const stairTowers: [number, number, number][] = [
      [-744.0, 134.0, 0.72],
      [-814.8, 105.8, 2.35],
    ];
    for (const [te, tn, ang] of stairTowers) {
      buckets.brick.prism(te, tn, wallBot, roofY + 1.65, 3.5, 3.5, 12, COL_MKV_BRICK, true);
      const gx = Math.cos(ang), gn = Math.sin(ang);
      buckets.glass.box(te + gx * 3.25, mainBaseY + (roofY - mainBaseY) * 0.5 + 0.4, -(tn + gn * 3.25), 2.3, roofY - mainBaseY + 0.5, 1.30, ang + Math.PI * 0.5, COL_GLASS_SKY);
      buckets.trim.box(te + Math.cos(ang + 0.55) * 3.35, mainBaseY + (roofY - mainBaseY) * 0.5 + 0.45, -(tn + Math.sin(ang + 0.55) * 3.35), 1.0, roofY - mainBaseY + 0.85, 1.0, ang, COL_CONCRETE);
    }
  }

  // MKV South 1-storey Commons Pavilion & Rooftop Terrace (w270412928, pano dBseMzY1NVmNaK24r8i-pg 2014-09)
  if (southBldg) {
    const ring = ensureCCW(southBldg.footprint);
    const { minY } = ringTerrainRange(ring, terrain);
    const baseY = ringMedianTerrainY(ring, terrain) + 0.02;
    const roofY = baseY + 4.35;

    addRingWalls(buckets.brick, ring, minY - 2.4, baseY + 2.75, COL_MKV_BRICK);
    addRingWalls(buckets.siding, ring, baseY + 2.75, roofY, COL_TRIM_SILVER);
    addFlatCap(buckets.roof, ring, roofY, COL_CONCRETE);
    addRoofCoping(buckets.trim, ring, roofY, 0.26, 0.16, COL_TRIM_SILVER);

    // Full-height silver-framed storefront glazing + galvanized rooftop picket terrace railings
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], c = ring[(i + 1) % ring.length];
      const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (len >= 4.0) {
        addRibbonWindowBand(buckets, a, c, baseY + 0.25, baseY + 3.45, 0.10, 0.90, COL_GLASS_SKY, 2.0);
      }
      // Rooftop terrace perimeter galvanized steel railing (dBseMzY1NVmNaK24r8i-pg)
      if (len >= 1.5) {
        addRailingSegment3D(buckets.trim, a[0], roofY + 0.16, a[1], c[0], roofY + 0.16, c[1], 1.05, 2.2, COL_TRIM_SILVER, 2);
      }
    }
  }
}

// ---------- 4. Village 1 (V1) Houses, Links & Central Complex ----------

function buildV1House(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ring, terrain);
  const baseY = maxY + 0.04;
  const wallBot = minY - 2.4;
  const floors = 3;
  const floorH = 3.30;
  const roofY = baseY + floors * floorH;

  // Deterministic slight brick tone variation across the 26 houses
  const brickCol = (b.id.charCodeAt(b.id.length - 1) & 1) === 0 ? COL_V1_BRICK : COL_V1_BRICK_ALT;
  addRingWalls(buckets.brick, ring, wallBot, roofY, brickCol);
  addFlatCap(buckets.roof, ring, roofY, COL_ROOF_GRAVEL);
  addRoofCoping(buckets.trim, ring, roofY, 0.26, 0.18, COL_TRIM_DARK);

  // Pale concrete ground/walk-out belt course on sloped ravine houses (lvtBJn2U_NRy8neDG-SU6g)
  const hasSlopeBase = maxY - minY > 1.1;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (hasSlopeBase && len >= 1.5) {
      edgeBox(buckets.trim, a, c, len * 0.5, baseY - 0.18, baseY + 0.04, len + 0.06, 0.10, COL_CONCRETE);
    }

    // V1 signature architecture: mostly solid blank warm brown brick walls with crisp tall
    // vertical 3-storey corner & recess window strips (panos 1jTCnnWm7VyyyZvzmv7SKA, reGVtxMT9t5H70HrEYWs0w)
    if (len >= 5.2) {
      addVerticalWindowStrip(buckets, a, c, 1.05, 1.25, baseY, floors, floorH);
      if (len >= 9.0) {
        addVerticalWindowStrip(buckets, a, c, len - 1.05, 1.25, baseY, floors, floorH);
      }
      if (len >= 15.0) {
        addVerticalWindowStrip(buckets, a, c, len * 0.5, 1.35, baseY, floors, floorH);
      }
    } else if (len >= 2.2 && len < 4.2) {
      // Short recessed notch bay -> single centered vertical window slot
      addVerticalWindowStrip(buckets, a, c, len * 0.5, Math.min(1.2, len * 0.52), baseY, floors, floorH);
    }
  }

  // Tall brick rooftop stair/service core on selected quad houses (panos WPiekpFJq93GJMBJp-HHCw, 4SuGXlEtFbI8ZaMFv20hiw)
  const [ce, cn] = ringCentroid(ring);
  const hash = b.id.charCodeAt(b.id.length - 1) + b.id.charCodeAt(b.id.length - 2);
  if (hash % 3 === 0) {
    buckets.brick.box(ce, roofY + 1.25, -cn, 4.4, 2.5, 4.4, 0.46, brickCol);
    buckets.trim.box(ce, roofY + 2.56, -cn, 4.55, 0.16, 4.55, 0.46, COL_TRIM_DARK);
  }
}

function buildV1GlazedLink(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ring, terrain);
  const baseY = maxY + 0.04;
  const roofY = baseY + 9.4;

  // Glazed white-mullion 3-storey connecting atrium link (panos reGVtxMT9t5H70HrEYWs0w, QNsMnThkeAhopx08C_tVyw)
  addRingWalls(buckets.brick, ring, minY - 2.2, roofY, COL_V1_BRICK);
  addFlatCap(buckets.roof, ring, roofY, COL_ROOF_GRAVEL);
  addRoofCoping(buckets.trim, ring, roofY, 0.22, 0.16, COL_TRIM_DARK);

  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 2.2) continue;
    addRibbonWindowBand(buckets, a, c, baseY + 0.35, baseY + 3.0, 0.08, 0.92, COL_GLASS_SKY, 1.3);
    addRibbonWindowBand(buckets, a, c, baseY + 3.35, baseY + 6.1, 0.08, 0.92, COL_GLASS_SKY, 1.3);
    addRibbonWindowBand(buckets, a, c, baseY + 6.45, baseY + 9.0, 0.08, 0.92, COL_GLASS_SKY, 1.3);
  }
}

function buildV1CentralComplex(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ring, terrain);
  // True height is 2 storeys (~8.4 m), NOT OSM's 27.6 m (caused by the tall chimney spire!)
  // Verified on Street View (panos 17F3yl7yLRHaDKCfWdPcOQ 2015-08 & r3gojSK6XeDawp40u_v6pA 2014-09)
  const baseY = maxY + 0.04;
  const wallBot = minY - 2.4;
  const roofY = baseY + 8.3;

  addRingWalls(buckets.brick, ring, wallBot, roofY, COL_V1_BRICK);
  addFlatCap(buckets.roof, ring, roofY, COL_ROOF_GRAVEL);
  addRoofCoping(buckets.trim, ring, roofY, 0.42, 0.34, COL_CONCRETE);

  // Bold pale-concrete horizontal fascia band & concrete parapet piers (17F3yl7yLRHaDKCfWdPcOQ)
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 2.5) continue;
    edgeBox(buckets.trim, a, c, len * 0.5, baseY + 4.05, baseY + 4.75, len + 0.08, 0.16, COL_CONCRETE);
    edgeBox(buckets.trim, a, c, len * 0.5, roofY - 0.55, roofY + 0.05, len + 0.08, 0.16, COL_CONCRETE);
    if (len >= 7.0) {
      addRibbonWindowBand(buckets, a, c, baseY + 0.9, baseY + 3.6, 0.10, 0.90, COL_GLASS_SKY, 2.2);
      addRibbonWindowBand(buckets, a, c, baseY + 5.1, baseY + 7.4, 0.12, 0.88, COL_GLASS_DARK, 2.4);
    }
    // Galvanized rooftop terrace railings on NW/west "V1 Rooftop" deck (17F3yl7yLRHaDKCfWdPcOQ)
    if ((a[0] < -555 || c[0] < -555) && len >= 3.0) {
      addRailingSegment3D(buckets.trim, a[0], roofY + 0.34, a[1], c[0], roofY + 0.34, c[1], 1.1, 2.4, COL_TRIM_SILVER, 2);
    }
  }

  // Stepped brick mechanical/great-hall upper volume + NW brick elevator/stair tower (17F3yl7yLRHaDKCfWdPcOQ)
  const [ce, cn] = ringCentroid(ring);
  buckets.brick.box(ce + 6.0, roofY + 1.8, -(cn - 4.0), 22.0, 3.6, 15.0, 0.46, COL_V1_BRICK_ALT);
  buckets.roof.box(ce + 6.0, roofY + 3.66, -(cn - 4.0), 22.4, 0.14, 15.4, 0.46, COL_ROOF_DARK);
  // NW brick stair/dock tower right beside V1 loading dock (-583, 138)
  buckets.brick.box(-583.0, baseY + 5.8, -138.0, 6.2, 11.6, 5.4, 0.46, COL_V1_BRICK);
  buckets.trim.box(-583.0, baseY + 11.68, -138.0, 6.4, 0.22, 5.6, 0.46, COL_TRIM_DARK);

  // Iconic 26 m tall slender pale-concrete slotted V1 Chimney / Exhaust Spire (r3gojSK6XeDawp40u_v6pA)
  const spE = V1_CHIMNEY_SPIRE.e, spN = V1_CHIMNEY_SPIRE.n;
  const spH = V1_CHIMNEY_SPIRE.height;
  // Twin slender tapered concrete blades with recessed dark upper vent slot
  buckets.trim.box(spE, baseY + spH * 0.5, -spN, 2.1, spH, 1.35, V1_CHIMNEY_SPIRE.yaw, COL_CONCRETE);
  buckets.panel.box(spE, baseY + spH - 3.2, -spN, 0.9, 4.4, 1.44, V1_CHIMNEY_SPIRE.yaw, COL_TRIM_DARK);
  buckets.trim.box(spE, baseY + spH + 0.35, -spN, 2.25, 0.7, 1.48, V1_CHIMNEY_SPIRE.yaw, COL_CONCRETE);
}

// ---------- 5. Federation Hall (w43250640) ----------

function buildFederationHall(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ring, terrain);
  // Main floor sits on lower east/south level (~12.6 m median), while NW berm rises to ~15.8 m
  // behind the uphill west stage/fly-loft wing (panos 1pPru6oUP2WPv7qtSt61Yw, eDwjokz1kn0KBmITbMrt3g, bzc3ojiBFGbaXzxXXdBhyg)
  const baseY = ringMedianTerrainY(ring, terrain) + 0.05;
  const wallBot = minY - 2.4;
  const perimRoofY = baseY + 4.95;

  // 1. Warm golden-ochre / honey-tan brick 1-storey perimeter shell (including curved SE rotunda)
  addRingWalls(buckets.brick, ring, wallBot, perimRoofY, COL_FED_BRICK);
  addFlatCap(buckets.roof, ring, perimRoofY, COL_ROOF_GRAVEL);
  addRoofCoping(buckets.trim, ring, perimRoofY, 0.30, 0.24, COL_TRIM_DARK);

  // Per-edge windows: small square dark-framed windows on south/north wings, wider glazed openings on SE rotunda & east portal
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const midE = (a[0] + c[0]) * 0.5, midN = (a[1] + c[1]) * 0.5;

    // Curved SE rotunda arc (verts with E > -443 and N < 292)
    if (midE > -443 && midN < 292 && len >= 2.0 && len <= 4.0) {
      addRibbonWindowBand(buckets, a, c, baseY + 1.0, baseY + 3.4, 0.12, 0.88, COL_GLASS_SKY, 1.4);
      continue;
    }

    // East main gabled entrance portal (strictly east-facing doorway edge [10]->[11], pano bzc3ojiBFGbaXzxXXdBhyg)
    if (midE > -422.5 && midN >= 297 && midN <= 304 && len >= 4.5) {
      // Solid golden-tan brick portal pavilion rising cleanly above perimeter roofline (capped, no thin fin)
      const portalE = -422.8, portalN = 302.5;
      buckets.brick.box(portalE, perimRoofY + 1.25, -portalN, 6.2, 2.5, 6.8, 0.51, COL_FED_BRICK);
      buckets.roof.box(portalE, perimRoofY + 2.58, -portalN, 6.5, 0.20, 7.1, 0.51, COL_TRIM_DARK);
      // Tall dark-framed glass atrium entrance
      addRibbonWindowBand(buckets, a, c, baseY + 0.15, perimRoofY + 1.5, 0.16, 0.84, COL_GLASS_SKY, 1.5);
      continue;
    }

    // Main SW service-court golden-brick facade (v[24] (-478.0,292.9) -> v[25] (-456.9,274.6), May 2025 Street View):
    // single dark door, wide 4-pane ground-to-lintel glass storefront, vertical dark downspout, wide 3-pane & square windows
    if (midE < -455 && midE > -480 && midN > 272 && midN < 296 && len > 20) {
      // Single dark service door (around 6.5 m from NW corner)
      addWallBand(buckets.glass, a, c, 5.8 / len, 7.1 / len, baseY + 0.05, baseY + 2.55, 0.06, COL_GLASS_DARK);
      edgeBox(buckets.trim, a, c, 6.45, baseY + 0.05, baseY + 2.62, 1.42, 0.09, COL_TRIM_DARK);
      // Wide 4-pane ground-level glass storefront (around 9.0..14.4 m)
      addRibbonWindowBand(buckets, a, c, baseY + 0.12, baseY + 2.85, 9.0 / len, 14.4 / len, COL_GLASS_SKY, 1.35);
      // Vertical black downspout pipe (around 15.6 m)
      edgeBox(buckets.trim, a, c, 15.6, baseY, perimRoofY + 0.05, 0.24, 0.22, COL_TRIM_DARK);
      // Wide 3-pane window (around 18.2..22.2 m)
      addRibbonWindowBand(buckets, a, c, baseY + 1.15, baseY + 2.85, 18.2 / len, 22.2 / len, COL_GLASS_SKY, 1.35);
      // Square dark-framed window (around 24.4..26.0 m)
      addWallBand(buckets.glass, a, c, 24.4 / len, 26.0 / len, baseY + 1.20, baseY + 2.80, 0.06, COL_GLASS_SKY);
      edgeBox(buckets.trim, a, c, 25.2, baseY + 1.12, baseY + 1.22, 1.72, 0.10, COL_TRIM_DARK);
      edgeBox(buckets.trim, a, c, 25.2, baseY + 2.78, baseY + 2.88, 1.72, 0.10, COL_TRIM_DARK);
      continue;
    }

    if (len < 6.0) continue;
    // South / West / North golden brick walls with spaced dark-framed rectangular windows (eDwjokz1kn0KBmITbMrt3g & Gj3Wtq6x6irSBElUn5DX9w)
    const winStep = 5.4;
    const count = Math.max(1, Math.floor((len - 3.0) / winStep));
    for (let k = 1; k <= count; k++) {
      const along = (k * len) / (count + 1);
      const t0 = Math.max(0.08, (along - 0.85) / len);
      const t1 = Math.min(0.92, (along + 0.85) / len);
      // Reflective sky-tinted glass sitting cleanly in front of thin dark sill/lintel/mullion trim
      addWallBand(buckets.glass, a, c, t0, t1, baseY + 1.25, baseY + 2.85, 0.06, COL_GLASS_SKY);
      edgeBox(buckets.trim, a, c, along, baseY + 1.16, baseY + 1.26, 1.84, 0.10, COL_TRIM_DARK);
      edgeBox(buckets.trim, a, c, along, baseY + 2.84, baseY + 2.94, 1.84, 0.10, COL_TRIM_DARK);
      edgeBox(buckets.trim, a, c, along, baseY + 1.25, baseY + 2.85, 0.08, 0.09, COL_TRIM_DARK);
    }
  }

  // 2. Stepped 2-storey Central Banquet Hall with dark charcoal standing-seam hipped roof
  // (panos 1pPru6oUP2WPv7qtSt61Yw, bzc3ojiBFGbaXzxXXdBhyg)
  const hallRing = orientedRectRing(-447.0, 297.5, 25.0, 17.0, 0.56);
  const hallWallTop = baseY + 7.4;
  addRingWalls(buckets.brick, hallRing, perimRoofY - 0.5, hallWallTop, COL_FED_BRICK);
  addPitchedRoof(buckets.roof, hallRing, hallWallTop, 2.35, COL_FED_ROOF);

  // 3. Uphill West/NW Stage & Fly-Loft Wing: khaki-taupe stucco upper box + dark standing-seam hipped roof
  // Seated cleanly above uphill maxY (~15.8 m) so Columbia St W berm hugs it naturally (1pPru6oUP2WPv7qtSt61Yw)
  const stageRing = orientedRectRing(-468.5, 311.5, 19.5, 14.5, 0.72);
  const stageTop = Math.max(maxY + 4.4, baseY + 8.6);
  addRingWalls(buckets.panel, stageRing, perimRoofY - 0.5, stageTop, COL_FED_STUCCO);
  addPitchedRoof(buckets.roof, stageRing, stageTop, 2.25, COL_FED_ROOF);

  // 4. SE Glazed Clerestory Monitor Box with overhanging dark charcoal fascia (eDwjokz1kn0KBmITbMrt3g)
  const monE = -436.0, monN = 281.5;
  buckets.glass.box(monE, perimRoofY + 0.9, -monN, 7.2, 1.8, 5.4, 0.56, COL_GLASS_DARK);
  buckets.trim.box(monE, perimRoofY + 1.98, -monN, 7.8, 0.42, 6.0, 0.56, COL_TRIM_DARK);

  // 5. East main entrance walkway black tubular metal railings & concrete globe bollard lamps (bzc3ojiBFGbaXzxXXdBhyg)
  const railA: Vec2 = [-419.0, 300.5];
  const railB: Vec2 = [-402.5, 293.0];
  const rY0 = terrain.heightAt(railA[0], railA[1]);
  const rY1 = terrain.heightAt(railB[0], railB[1]);
  addRailingSegment3D(buckets.trim, railA[0], rY0, railA[1], railB[0], rY1, railB[1], 0.95, 2.4, COL_TRIM_DARK, 3);
  for (const frac of [0.25, 0.62, 0.96]) {
    const be = railA[0] + (railB[0] - railA[0]) * frac;
    const bn = railA[1] + (railB[1] - railA[1]) * frac;
    const by = terrain.heightAt(be, bn);
    buckets.trim.prism(be, bn, by, by + 2.35, 0.14, 0.11, 8, COL_CONCRETE_DARK, true);
    buckets.glow.prism(be, bn, by + 2.35, by + 2.68, 0.17, 0.15, 8, COL_TRIM_WHITE, true);
  }

  // 6. Unmapped NE & SW asphalt service/parking aprons + SW stepped concrete retaining wall & fence
  // (satellite 04_fedhall_north + May 2025 Street View)
  addDrapedCap(buckets.asphalt, FED_HALL_NE_APRON, terrain, 0.04, COL_ASPHALT_APRON, 3.0);
  addDrapedCap(buckets.asphalt, FED_HALL_SW_COURT, terrain, 0.045, COL_ASPHALT_APRON, 2.0);

  // Stepped concrete retaining wall + galvanized chain-link fence holding back the Columbia St W berm on NW side of SW court
  {
    const rwA = FED_HALL_RETAINING_WALL.top, rwB = FED_HALL_RETAINING_WALL.bot;
    const rdx = rwB[0] - rwA[0], rdn = rwB[1] - rwA[1];
    const rLen = Math.hypot(rdx, rdn);
    const rYaw = Math.atan2(rdn, rdx);
    const steps = 6;
    const courtFloorY = terrain.heightAt(-473.0, 282.0) - 0.5;
    for (let s = 0; s < steps; s++) {
      const t0 = s / steps, t1 = (s + 1) / steps, tm = (t0 + t1) * 0.5;
      const se = rwA[0] + rdx * tm, sn = rwA[1] + rdn * tm;
      // Top of each retaining step matches the natural grassy hill slope just NW of the wall
      const hillY = terrain.heightAt(se - 1.4, sn + 1.2);
      const wallTopY = Math.max(courtFloorY + 0.85, hillY + 0.25);
      const wallH = wallTopY - courtFloorY;
      buckets.trim.box(se, courtFloorY + wallH * 0.5, -sn, rLen / steps + 0.08, wallH, 0.42, rYaw, COL_CONCRETE);
      // Galvanized fence posts & top/mid rails stepped neatly above each concrete tier
      const p0e = rwA[0] + rdx * t0, p0n = rwA[1] + rdn * t0;
      const p1e = rwA[0] + rdx * t1, p1n = rwA[1] + rdn * t1;
      addRailingSegment3D(buckets.trim, p0e, wallTopY, p0n, p1e, wallTopY, p1n, 1.35, 1.8, COL_TRIM_SILVER, 2);
    }
    // Black commercial dumpster sitting inside the flat SW service court near the retaining wall (May 2025 Street View)
    const dE = -478.2, dN = 287.2;
    const dY = terrain.heightAt(dE, dN);
    buckets.panel.box(dE, dY + 0.78, -dN, 2.1, 1.45, 1.55, rYaw, COL_TRIM_DARK);
  }

  // 7. SE Concrete Electrical Switchgear Pad & Yellow Safety Bollard (eDwjokz1kn0KBmITbMrt3g)
  const sw = FED_HALL_SWITCHGEAR;
  const swY = terrain.heightAt(sw.e, sw.n);
  buckets.trim.box(sw.e, swY + 0.15, -sw.n, 4.2, 0.45, 2.2, sw.yaw, COL_CONCRETE);
  buckets.panel.box(sw.e, swY + 1.25, -sw.n, 3.6, 1.75, 1.45, sw.yaw, COL_TRIM_SILVER);
  buckets.trim.prism(sw.e - 2.3, sw.n - 0.6, swY, swY + 1.15, 0.11, 0.11, 8, COL_YELLOW_BOLLARD, true);
}

// ---------- 6. Unmapped Recreation, Bridge Railings & Park Furniture ----------

/**
 * REV Outdoor Multi-Sport / Basketball & Ball-Hockey Rink (satellite 2026 + pano XiOG-QS_nQiwemEXsFOFHg 2014-09):
 * Terrain-draped matte court slab, 1.2 m white hockey dasher boards, end chain-link fences,
 * 4 basketball hoops, 2 red ball-hockey goals, and 3 north-edge floodlight poles.
 */
function buildREVSportsRink(buckets: EastBuckets, terrain: Terrain): void {
  const { ce, cn, lenU, widV, yaw } = REV_SPORTS_RINK;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const toWorld = (u: number, v: number): Vec2 => [ce + u * c - v * s, cn + u * s + v * c];
  const halfU = lenU * 0.5, halfV = widV * 0.5;

  // Finely subdivided terrain-draped court surface using smooth matte roof bucket (upward +Y CCW)
  const courtRing = orientedRectRing(ce, cn, lenU, widV, yaw);
  addDrapedCap(buckets.roof, courtRing, terrain, 0.055, COL_COURT_CONC, 2.5);

  // Smooth crisp white hockey dasher boards (1.18 m tall, level top across rink) with 3.5 m north entry gap
  const { minY: rinkMinY, maxY: rinkMaxY } = ringTerrainRange(courtRing, terrain);
  const boardTopY = rinkMaxY + 1.22;
  const boardBotY = rinkMinY - 0.35;
  const boardH = boardTopY - boardBotY;
  const emitBoardWall = (u0: number, v0: number, u1: number, v1: number, col: THREE.Color) => {
    const p0 = toWorld(u0, v0), p1 = toWorld(u1, v1);
    const mx = (p0[0] + p1[0]) * 0.5, mn = (p0[1] + p1[1]) * 0.5;
    const segLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const segYaw = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]);
    buckets.trim.box(mx, boardBotY + boardH * 0.5, -mn, segLen + 0.08, boardH, 0.16, segYaw, col);
    buckets.trim.box(mx, boardTopY + 0.04, -mn, segLen + 0.10, 0.08, 0.20, segYaw, COL_TRIM_DARK);
  };
  emitBoardWall(-halfU, -halfV, halfU, -halfV, COL_WHITE_BOARD); // south boards
  emitBoardWall(-halfU, halfV, -6.0, halfV, COL_WHITE_BOARD);    // north boards W
  emitBoardWall(-1.5, halfV, halfU, halfV, COL_WHITE_BOARD);     // north boards E (entry gap at u=-6..-1.5)
  emitBoardWall(-halfU, -halfV, -halfU, halfV, COL_WHITE_BOARD); // west end boards
  emitBoardWall(halfU, -halfV, halfU, halfV, COL_WHITE_BOARD);   // east end boards

  // Tall galvanized fence posts & rails above west & east end boards (chain-link backstop, XiOG-QS_nQiwemEXsFOFHg)
  for (const endU of [-halfU, halfU]) {
    const pA = toWorld(endU, -halfV), pB = toWorld(endU, halfV);
    addRailingSegment3D(buckets.trim, pA[0], boardTopY + 0.05, pA[1], pB[0], boardTopY + 0.05, pB[1], 2.2, 3.5, COL_TRIM_SILVER, 3);
  }

  // 4 Basketball Hoops (dark steel dual posts, white fan backboards, orange rims)
  const hoopSpecs: [number, number, number][] = [
    [-11.0, halfV - 0.5, -Math.PI * 0.5],
    [11.0,  halfV - 0.5, -Math.PI * 0.5],
    [-11.0, -halfV + 0.5, Math.PI * 0.5],
    [11.0,  -halfV + 0.5, Math.PI * 0.5],
  ];
  for (const [hu, hv, localDir] of hoopSpecs) {
    const [he, hn] = toWorld(hu, hv);
    const gy = terrain.heightAt(he, hn);
    const dir = yaw + localDir;
    const fx = Math.cos(dir), fn = Math.sin(dir);
    buckets.trim.prism(he, hn, gy, gy + 3.45, 0.08, 0.07, 6, COL_TRIM_DARK, true);
    // White backboard + orange rim projecting inward over court
    const bE = he + fx * 0.75, bN = hn + fn * 0.75;
    buckets.panel.box(bE, gy + 3.45, -bN, 0.10, 1.05, 1.55, dir, COL_WHITE_BOARD);
    buckets.trim.box(bE + fx * 0.32, gy + 3.05, -(bN + fn * 0.32), 0.46, 0.06, 0.46, dir, COL_ORANGE_RIM);
  }

  // 2 Red Ball-Hockey Goals near west & east end boards
  for (const gu of [-halfU + 2.2, halfU - 2.2]) {
    const [ge, gn] = toWorld(gu, 0);
    const gy = terrain.heightAt(ge, gn);
    const gYaw = gu < 0 ? yaw : yaw + Math.PI;
    buckets.trim.box(ge, gy + 0.65, -gn, 0.85, 1.25, 1.85, gYaw, COL_RED_GOAL);
  }

  // 3 Tall dark floodlight poles seated cleanly on the grass verge right outside north dasher boards (off trail!)
  for (const lu of [-16.0, 0.0, 16.0]) {
    const [le, ln] = toWorld(lu, halfV + 0.55);
    const gy = terrain.heightAt(le, ln);
    buckets.trim.prism(le, ln, gy, gy + 9.2, 0.14, 0.09, 8, COL_TRIM_DARK, true);
    buckets.trim.box(le, gy + 9.3, -ln, 1.5, 0.16, 0.25, yaw, COL_TRIM_DARK);
    buckets.glow.box(le, gy + 9.18, -ln, 1.2, 0.18, 0.35, yaw, COL_TRIM_WHITE);
  }
}

/** Rev Rd Laurel Creek Bridge 3-bar galvanized tubular aluminum railings seated directly on the flat 3D bridge deck curbs (pano AhlfPI_I6tw2pZf6Y89eTA 2014-09). */
function buildRevRdBridgeRailings(buckets: EastBuckets, terrain: Terrain): void {
  const { a, b, halfWidth } = REV_RD_BRIDGE;
  const dx = b[0] - a[0], dn = b[1] - a[1];
  const len = Math.hypot(dx, dn);
  const px = -dn / len, pn = dx / len;
  // Matches world.ts flat service road bridge curb top (service y=0.024 + curbH=0.075)
  const yA = terrain.heightAt(a[0], a[1]) + 0.10;
  const yB = terrain.heightAt(b[0], b[1]) + 0.10;

  for (const s of [-1, 1]) {
    const aE = a[0] + px * halfWidth * s, aN = a[1] + pn * halfWidth * s;
    const bE = b[0] + px * halfWidth * s, bN = b[1] + pn * halfWidth * s;
    // 3 horizontal silver tubular aluminum rails mounted right on the bridge deck curb
    addRailingSegment3D(buckets.trim, aE, yA, aN, bE, yB, bN, 0.98, 2.3, COL_TRIM_SILVER, 3);
  }
}

/** V1 Community Garden (12 raised wooden planter beds on soil/mulch pad, satellite 03_v1_east_green 2026). */
function buildV1CommunityGarden(buckets: EastBuckets, terrain: Terrain): void {
  const g = V1_COMMUNITY_GARDEN;
  const c = Math.cos(g.yaw), s = Math.sin(g.yaw);
  const toWorld = (u: number, v: number): Vec2 => [g.ce + u * c - v * s, g.cn + u * s + v * c];

  const totalW = g.cols * g.bedW + (g.cols - 1) * g.gapX + 3.0;
  const totalL = g.rows * g.bedL + (g.rows - 1) * g.gapY + 3.0;
  const padRing = orientedRectRing(g.ce, g.cn, totalW, totalL, g.yaw);
  addDrapedCap(buckets.roof, padRing, terrain, 0.04, new THREE.Color(0x9e8c72), 2.5);

  for (let col = 0; col < g.cols; col++) {
    for (let row = 0; row < g.rows; row++) {
      const u = (col - (g.cols - 1) * 0.5) * (g.bedW + g.gapX);
      const v = (row - (g.rows - 1) * 0.5) * (g.bedL + g.gapY);
      const [be, bn] = toWorld(u, v);
      const gy = terrain.heightAt(be, bn);
      buckets.trim.box(be, gy + 0.28, -bn, g.bedW, 0.52, g.bedL, g.yaw, COL_WOOD_CEDAR);
      buckets.roof.box(be, gy + 0.51, -bn, g.bedW - 0.24, 0.08, g.bedL - 0.24, g.yaw, COL_SOIL_DARK);
    }
  }
}

function buildWestResParkFurniture(buckets: EastBuckets, terrain: Terrain): void {
  for (const b of WEST_RES_BENCHES) {
    const gy = terrain.heightAt(b.e, b.n);
    buckets.trim.box(b.e, gy + 0.04, -b.n, 2.2, 0.12, 1.15, b.yaw, COL_CONCRETE);
    buckets.trim.box(b.e, gy + 0.45, -b.n, 1.8, 0.08, 0.46, b.yaw, COL_WOOD_CEDAR);
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw);
    buckets.trim.box(b.e - s * 0.20, gy + 0.72, -(b.n + c * 0.20), 1.8, 0.34, 0.07, b.yaw, COL_WOOD_CEDAR);
    for (const dx of [-0.68, 0.68]) {
      buckets.trim.box(b.e + c * dx, gy + 0.24, -(b.n + s * dx), 0.10, 0.42, 0.42, b.yaw, COL_TRIM_DARK);
    }
  }
  for (const pt of WEST_RES_PICNIC_TABLES) {
    const gy = terrain.heightAt(pt.e, pt.n);
    const c = Math.cos(pt.yaw), s = Math.sin(pt.yaw);
    buckets.trim.box(pt.e, gy + 0.74, -pt.n, 2.0, 0.09, 0.84, pt.yaw, COL_WOOD_CEDAR);
    for (const side of [-0.66, 0.66]) {
      buckets.trim.box(pt.e - s * side, gy + 0.44, -(pt.n + c * side), 2.0, 0.08, 0.30, pt.yaw, COL_WOOD_CEDAR);
    }
    for (const dx of [-0.65, 0.65]) {
      buckets.trim.box(pt.e + c * dx, gy + 0.36, -(pt.n + s * dx), 0.10, 0.72, 1.35, pt.yaw, COL_WOOD_CEDAR);
    }
  }
}

// ---------- District Entry Point ----------

export function buildWestResidencesLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain = Terrain.flat(),
  maxAnisotropy = 8,
): {
  group: THREE.Group;
  handledIds: Set<string>;
  handledParkingIds: Set<string>;
} {
  const group = new THREE.Group();
  group.name = "west-residences-landmarks";
  const handledIds = new Set<string>();
  const handledParkingIds = new Set<string>();

  const buckets = makeEastBuckets();
  const bmap = new Map<string, Building>();
  const districtBuildings: Building[] = [];

  for (const b of world.buildings) {
    if (WEST_RES_BLDG_SET.has(b.id)) {
      bmap.set(b.id, b);
      handledIds.add(b.id);
      if (
        !V1_DUPLICATE_CONTAINERS.has(b.id) &&
        b.id !== RING_RD_SHELTER_ID &&
        b.id !== REV_BRIDGE_ID &&
        b.id !== REV_SHED_ID
      ) {
        districtBuildings.push(b);
      }
    }
  }

  // 1. Ron Eydt Village (REV Quads, Central Commons, Covered Glazed Bridge & Park Shed)
  for (const qid of REV_QUAD_IDS) {
    const qb = bmap.get(qid);
    if (qb) buildREVQuad(qb, buckets, terrain);
  }
  const revCommons = bmap.get(REV_COMMONS_ID);
  if (revCommons) buildREVCommons(revCommons, buckets, terrain);
  buildREVCoveredBridge(buckets, terrain);
  const revShed = bmap.get(REV_SHED_ID);
  if (revShed) buildREVShed(revShed, buckets, terrain);

  // 2. Tutor's Houses + beech privacy hedge
  const tutors = bmap.get(TUTORS_ID);
  if (tutors) buildTutorsHouses(tutors, buckets, terrain);

  // 3. Mackenzie King Village (Main U-shaped residence + 1-storey south commons & terrace)
  buildMKV(bmap.get(MKV_MAIN_ID), bmap.get(MKV_SOUTH_ID), buckets, terrain);

  // 4. Village 1 (26 houses + 15 glazed links + Central Complex & 26 m chimney spire)
  for (const hid of V1_HOUSE_IDS) {
    const hb = bmap.get(hid);
    if (hb) buildV1House(hb, buckets, terrain);
  }
  for (const lid of V1_LINK_IDS) {
    const lb = bmap.get(lid);
    if (lb) buildV1GlazedLink(lb, buckets, terrain);
  }
  const v1Central = bmap.get(V1_CENTRAL_ID);
  if (v1Central) buildV1CentralComplex(v1Central, buckets, terrain);

  // 5. Federation Hall (w43250640) — golden-ochre brick, hipped dark roofs, curved rotunda & east portal
  const fedHall = bmap.get(FED_HALL_ID);
  if (fedHall) buildFederationHall(fedHall, buckets, terrain);

  // 6. Verified building entrances (exclude duplicate containers, bus shelter, covered bridge & tiny shed)
  const nearBldgs = world.buildings.filter((b) => {
    if (V1_DUPLICATE_CONTAINERS.has(b.id)) return false;
    const [cx, cy] = ringCentroid(b.footprint);
    return cx >= -1110 && cx <= -310 && cy >= -190 && cy <= 420;
  });
  buildDistrictEntrances(
    districtBuildings,
    world,
    buckets,
    terrain,
    nearBldgs.map((b) => b.footprint),
  );

  // 7. All 8 campus parking lots on 100% flat pads with continuous curbs, straight stalls & SAT-separated cars
  const districtLots = parking.filter((l) => WEST_RES_PARKING_IDS.has(l.id));
  for (const l of districtLots) handledParkingIds.add(l.id);
  buildEastParkingLots(districtLots, buckets, pavement, terrain, nearBldgs, 9803);

  // 8. Unmapped recreation & site features (REV Rink, Rev Rd bridge railings, V1 Garden & furniture)
  buildREVSportsRink(buckets, terrain);
  buildRevRdBridgeRailings(buckets, terrain);
  buildV1CommunityGarden(buckets, terrain);
  buildWestResParkFurniture(buckets, terrain);

  // 9. 482 Google-Maps-satellite surveyed trees across REV, MKV, V1, Fed Hall & Laurel Creek green belts
  const kindMap: TreeKind[] = ["broad", "pine", "spruce"];
  const surveyedTrees: SurveyedTree[] = WEST_RES_SAT_TREES.map(([e, n, k, h]) => ({
    e,
    n,
    kind: kindMap[k] ?? "broad",
    h,
    note: "West Residences & Fed Hall 2026 zoom-17 Google Maps satellite crown",
  }));
  buildSurveyedTrees(surveyedTrees, buckets, pavement, terrain, nearBldgs, districtLots, 9857);

  finalizeEastBuckets(buckets, group, "westResidences", maxAnisotropy);

  // 10. Open lawn grass across REV, MKV, V1, Federation Hall & Laurel Creek green slopes
  const creekSegs: [Vec2, Vec2][] = [];
  for (const ww of world.waterways ?? []) {
    for (let i = 0; i < ww.points.length - 1; i++) {
      const a = ww.points[i], b2 = ww.points[i + 1];
      if (
        Math.max(a[0], b2[0]) < -1110 || Math.min(a[0], b2[0]) > -320 ||
        Math.max(a[1], b2[1]) < -190 || Math.min(a[1], b2[1]) > 420
      ) continue;
      creekSegs.push([a, b2]);
    }
  }
  const rinkExclusionRing = offsetRing(
    orientedRectRing(REV_SPORTS_RINK.ce, REV_SPORTS_RINK.cn, REV_SPORTS_RINK.lenU, REV_SPORTS_RINK.widV, REV_SPORTS_RINK.yaw),
    1.2,
  );
  const gardenExclusionRing = offsetRing(
    orientedRectRing(V1_COMMUNITY_GARDEN.ce, V1_COMMUNITY_GARDEN.cn, 12.2, 24.4, V1_COMMUNITY_GARDEN.yaw),
    0.8,
  );
  const fedApronExclusion = offsetRing(FED_HALL_NE_APRON, 0.8);
  const fedSwCourtExclusion = offsetRing(FED_HALL_SW_COURT, 0.8);

  const grass = buildDistrictGrass(
    "westResidences-grass",
    -1092, -335, -168, 395,
    2.6,
    9907,
    world,
    nearBldgs,
    districtLots,
    pavement,
    terrain,
    (e, n) => {
      if (!isInWestResidences(e, n, 2.0)) return true;
      // Keep grass clear of Laurel Creek channel
      for (let i = 0; i < creekSegs.length; i++) {
        const [a, b2] = creekSegs[i];
        if (distPointToSeg2(e, n, a[0], a[1], b2[0], b2[1]) < 9.0) return true;
      }
      // Keep grass clear of REV Basketball Rink, V1 Community Garden & Fed Hall NE/SW asphalt aprons
      if (pointInRing(e, n, rinkExclusionRing)) return true;
      if (pointInRing(e, n, gardenExclusionRing)) return true;
      if (pointInRing(e, n, fedApronExclusion)) return true;
      if (pointInRing(e, n, fedSwCourtExclusion)) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
