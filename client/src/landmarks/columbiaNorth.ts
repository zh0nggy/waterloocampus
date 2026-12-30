import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import { MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import { CN_SAT_TREES } from "./columbiaNorthTrees";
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
  ringTerrainRange,
  type Accum,
  type EastBuckets,
  type SurveyedTree,
  type TreeKind,
} from "./eastShared";

/**
 * District north of Columbia Street West and west of the ION LRT / Waterloo Spur railroad
 * (UW North Campus / David Johnston Research + Technology Park / Columbia Icefield / Columbia Lake):
 *
 * 15 OSM buildings modeled side-by-side to May 2025 Google Street View & 2026 Google Maps Satellite:
 *   - School of Optometry & Vision Science (w43250638): 1970s dark brown brick cantilevered main building
 *     with white column clinic overhang + 2-storey seafoam-green horizontal glass-louver south clinic wing,
 *     3-storey west glazed clerestory box, glazed skybridge connector, and SW concrete retaining wall
 *   - Bright Starts Co-operative Early Learning Centre (w368656349): 1-storey crisp white panel daycare
 *     with warm amber wood-slat entrance recess, rooftop skylight clerestories & fenced playground
 *   - ION Traction Power Substation (w883462121): 1-storey pale steel-blue enclosure + black security fence
 *   - innoTECH Building / Stantec (w170097693): 3-storey cantilevered LEED celadon/glass curtain wall,
 *     limestone sloping base plinth, south aluminum brise-soleil sunshades & 3 circular roof rings
 *   - Accelerator Building (w28196791): 3-storey LEED sister building with recessed dark brick ground floor
 *     behind concrete pilotis columns, east brick accent wall, south sunshades & green sedum roof
 *   - OpenText Building 1 (w39277289): 4-storey alternating white panel / dark glass ribbon bands with
 *     sweeping curved full-glass SW facade & walkout dining patio with umbrellas
 *   - OpenText Building 2 (w306589249): 5-storey white-band corporate tower with bowed east/west glass arcs
 *   - OpenText Utility Enclosures (w966269132, w966269133)
 *   - Brubacher House (w141711583) & outbuildings (w727611560, w727611561): 1850 Mennonite fieldstone
 *     farmhouse with white louvered shutters, white gable porch, twin brick chimneys, roof cupola & sheds
 *   - Columbia Icefield (w43250639): buff-tan split-face masonry athletic complex with warm terracotta
 *     north ice-rink arena roof, grey clerestory gym box, NE wraparound glazing & dark entrance canopy
 *   - Feridun Hamdullahpur Field House (w692358718): 15.2 m vertical-ribbed beige indoor turf hall with
 *     pale-green upper polycarbonate clerestory band, north observation window & gold/black Warriors stripe
 *   - Warrior Field Press Box (w726382521): elevated black & Waterloo-gold press box over grandstand
 *
 * Unmapped structures & athletic facilities verified from 2026 satellite & May 2025 Street View:
 *   - Twin photovoltaic solar carport canopies in lot w302977200
 *   - OpenText 2-level concrete parking deck inside r1946461
 *   - Laurel Creek wooden pedestrian footbridge north of Columbia Lake
 *   - Warrior Field artificial turf stadium (end zones, yard lines, 8-tier grandstand bleachers,
 *     yellow goalposts, 6 floodlight towers, black perimeter fence, scoreboard & 3 flagpoles)
 *   - Beach volleyball sand courts, Field 7 soccer/rugby pitch, Columbia Lake baseball diamond,
 *     and 3 Columbia Lake grass soccer pitches
 */

const CN_IDS = {
  optometry: "w43250638",
  brightStarts: "w368656349",
  ionSubstation: "w883462121",
  innotech: "w170097693",
  accelerator: "w28196791",
  openText1: "w39277289",
  openText2: "w306589249",
  openTextUtilA: "w966269132",
  openTextUtilB: "w966269133",
  brubacher: "w141711583",
  brubacherShedW: "w727611560",
  brubacherShedE: "w727611561",
  cif: "w43250639",
  fieldHouse: "w692358718",
  pressBox: "w726382521",
} as const;

const CN_ALL_BLDG_IDS = new Set<string>(Object.values(CN_IDS));

const CN_PAVED_PARKING_IDS = new Set<string>([
  "w28196790",  // Accelerator Building lot
  "w133946118", // Lot OV south
  "w133946119", // Lot X north / Bright Starts north
  "w133946120", // Lot OV north
  "w133946121", // Lot X west (Hagey Blvd)
  "w141711586", // Field House west drive lot
  "w141718285", // Parking Lot W (CIF south)
  "w270412007", // innoTECH north lot
  "w302977200", // Solar carport lot north of Accelerator
  "w306589236", // OpenText south/east surface lot
  "w421396863", // Optometry clinic east small lot S
  "w421396864", // Optometry clinic east small lot N
  "r1946461",   // OpenText north/west lot & parking deck
]);

const CN_GRAVEL_PARKING_IDS = new Set<string>([
  "w167411357", // Brubacher House gravel lot (pano ODniI0AVW0E9E6jGQ2Ii1w 2020-10)
  "w170097756", // CIF north gravel overflow lot (satellite 02_center_cif_fields 2026)
  "w175807566", // CIF NW gravel/storage lot (satellite 02_center_cif_fields 2026)
]);

const CN_ALL_PARKING_IDS = new Set<string>([
  ...CN_PAVED_PARKING_IDS,
  ...CN_GRAVEL_PARKING_IDS,
]);

// ---------- Unmapped & Street-View-Verified Feature Tables ----------

/** Two photovoltaic solar carport arrays in lot w302977200 (2026 Google Maps satellite 02_center_cif_fields). */
const SOLAR_CARPORTS: { ce: number; cn: number; lenU: number; widV: number; yaw: number; note: string }[] = [
  { ce: -598.5, cn: 874.0, lenU: 60.0, widV: 16.5, yaw: 0.456, note: "w302977200 north solar carport (satellite 2026)" },
  { ce: -582.0, cn: 840.0, lenU: 58.0, widV: 16.5, yaw: 0.456, note: "w302977200 south solar carport (satellite 2026)" },
];

/** OpenText 2-level precast concrete parking deck inside r1946461 (pano xFXqq0_kc0YA9OtWvI0jdA 2025-05 + satellite 2026). */
const OPENTEXT_PARKING_DECK = {
  ce: -712.0,
  cn: 766.0,
  lenU: 66.0, // SW-NE length strictly inside flat concrete pad
  widV: 74.0, // NW-SE width strictly inside flat concrete pad
  yaw: 0.456,
  deckH: 3.75,
  note: "OpenText 2-level concrete parking deck (xFXqq0_kc0YA9OtWvI0jdA 2025-05)",
};

/** Laurel Creek footbridge north of Columbia Lake (world.json bridge=true footway, satellite 01_west_lake_opentext). */
const LAUREL_CREEK_FOOTBRIDGE = {
  a: [-855.39, 738.9] as Vec2,
  b: [-860.39, 732.13] as Vec2,
  width: 2.6,
  note: "Columbia Lake north trail wooden footbridge (world.json bridge footway + satellite 2026)",
};

/** Warrior Field artificial turf stadium & Field 7 / Columbia Lake sports fields (satellite 2026 + May 2025 SV). */
const WARRIOR_FIELD = {
  ce: -545.5,
  cn: 422.5,
  yaw: 0.458, // ~26.2 deg CCW from East (parallel to Columbia St W & Field House)
  turfLen: 120.0, // goal-to-goal + 2x 16m end zones
  turfWid: 58.0,
  endZoneDepth: 15.5,
  note: "Warrior Field stadium (panos Fvl4rpgjd_BHWvl7fcKFrA, doL_DJSHzX2RpYJDMJdcWw 2025-05 + satellite 2026)",
};

const BEACH_VOLLEYBALL = {
  ce: -648.0,
  cn: 495.5,
  yaw: 0.458,
  lenU: 20.0,
  widV: 44.0,
  note: "CIF beach volleyball sand courts west of Field House (satellite 02_center_cif_fields 2026)",
};

const FIELD_7 = {
  ce: -636.0,
  cn: 585.0,
  yaw: 0.458,
  lenU: 98.0,
  widV: 58.0,
  note: "Field 7 soccer/rugby pitch (pano soLJV8fqElroGwKdP-AmLA 2025-05 + satellite 2026)",
};

const COLUMBIA_BASEBALL = {
  homeE: -743.5,
  homeN: 517.5,
  yawCenter: -Math.PI * 0.68, // home at NE, outfield fanning SW
  infieldR: 25.0,
  note: "Columbia Lake baseball diamond south of Brubacher House (satellite 01_west_lake_opentext 2026)",
};

const COLUMBIA_SOCCER_FIELDS: { ce: number; cn: number; yaw: number; lenU: number; widV: number }[] = [
  { ce: -797.0, cn: 462.0, yaw: 0.458 + Math.PI * 0.5, lenU: 76.0, widV: 44.0 },
  { ce: -712.0, cn: 372.0, yaw: 0.458 + Math.PI * 0.5, lenU: 90.0, widV: 52.0 },
  { ce: -764.0, cn: 300.0, yaw: 0.458, lenU: 88.0, widV: 50.0 },
];

/** Outlines of the fields with a margin of 2 m, in [east, north]. No tufts of grass or bushes stand on them. */
export const columbiaFields = (): Vec2[][] => [
  ...[FIELD_7, ...COLUMBIA_SOCCER_FIELDS].map(f => orientedRectRing(f.ce, f.cn, f.lenU + 4, f.widV + 4, f.yaw)),
  orientedRectRing(WARRIOR_FIELD.ce, WARRIOR_FIELD.cn, WARRIOR_FIELD.turfLen, WARRIOR_FIELD.turfWid, WARRIOR_FIELD.yaw),
];

// ---------- District Boundary Geometry ----------

const CN_MIN_E = -1092, CN_MAX_E = 10, CN_MIN_N = 70, CN_MAX_N = 902;

/** Piecewise-linear Columbia Street West centerline N(e) from world.json. */
const COLUMBIA_SOUTH_CURVE: [number, number][] = [
  [-1196, 7], [-1067, 84], [-844, 194], [-661, 284],
  [-412, 404], [-294, 463], [-167, 525], [-18, 595], [124, 658],
];

function columbiaNorthAt(e: number): number {
  if (e <= COLUMBIA_SOUTH_CURVE[0][0]) return COLUMBIA_SOUTH_CURVE[0][1];
  const last = COLUMBIA_SOUTH_CURVE[COLUMBIA_SOUTH_CURVE.length - 1];
  if (e >= last[0]) return last[1];
  for (let i = 0; i < COLUMBIA_SOUTH_CURVE.length - 1; i++) {
    const [e0, n0] = COLUMBIA_SOUTH_CURVE[i];
    const [e1, n1] = COLUMBIA_SOUTH_CURVE[i + 1];
    if (e >= e0 && e <= e1) return n0 + ((n1 - n0) * (e - e0)) / (e1 - e0);
  }
  return last[1];
}

/** Piecewise-linear ION LRT / Waterloo Spur railroad centerline E(n) north of Columbia St W. */
const RAIL_EAST_CURVE: [number, number][] = [
  [550, 20.0], [587, 6.0], [674.5, -23.4], [758.1, -46.7], [1010.8, -143.1],
];

function railEastAt(n: number): number {
  if (n <= RAIL_EAST_CURVE[0][0]) return RAIL_EAST_CURVE[0][1];
  const last = RAIL_EAST_CURVE[RAIL_EAST_CURVE.length - 1];
  if (n >= last[0]) return last[1];
  for (let i = 0; i < RAIL_EAST_CURVE.length - 1; i++) {
    const [n0, e0] = RAIL_EAST_CURVE[i];
    const [n1, e1] = RAIL_EAST_CURVE[i + 1];
    if (n >= n0 && n <= n1) return e0 + ((e1 - e0) * (n - n0)) / (n1 - n0);
  }
  return last[1];
}

/**
 * True if `(e, n)` lies strictly north of Columbia Street West and west of the railroad
 * inside the playable campus bounds. Exported for streetscape.ts road/signal inclusion.
 */
export function isInColumbiaNorth(e: number, n: number, margin = 4.0): boolean {
  if (e < CN_MIN_E || e > CN_MAX_E || n < CN_MIN_N || n > CN_MAX_N) return false;
  if (n <= columbiaNorthAt(e) + margin) return false;
  if (e >= railEastAt(n) - margin) return false;
  return true;
}

// ---------- Local 3D Geometry Helpers ----------

/** Full-edge wrapper around eastShared.addWallBand (t0=0, t1=1). */
function edgeBand(
  acc: Accum,
  a: Vec2,
  b: Vec2,
  y0: number,
  y1: number,
  outOff: number,
  col: THREE.Color,
): void {
  addWallBand(acc, a, b, 0, 1, y0, y1, outOff, col);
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
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 0.05) return;
  const ux = dx / len, uy = dy / len;
  const nx = uy, ny = -ux;
  const e = a[0] + ux * along + nx * (depth * 0.5);
  const n = a[1] + uy * along + ny * (depth * 0.5);
  addWallBox(acc, e, n, nx, ny, y0, y1, width, depth, col);
}

/** Solid 3D rectangular beam from p0 to p1 in Three.js world (x, y, z) coordinates. */
function addBeam3D(
  acc: Accum,
  p0: [number, number, number],
  p1: [number, number, number],
  width: number,
  height: number,
  col: THREE.Color,
): void {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  const hLen = Math.hypot(dx, dz);
  const rx = hLen > 1e-4 ? -dz / hLen : 1;
  const rz = hLen > 1e-4 ? dx / hLen : 0;
  const hw = width * 0.5, hh = height * 0.5;
  const a0: [number, number, number] = [p0[0] - rx * hw, p0[1] - hh, p0[2] - rz * hw];
  const b0: [number, number, number] = [p0[0] + rx * hw, p0[1] - hh, p0[2] + rz * hw];
  const c0: [number, number, number] = [p0[0] + rx * hw, p0[1] + hh, p0[2] + rz * hw];
  const d0: [number, number, number] = [p0[0] - rx * hw, p0[1] + hh, p0[2] - rz * hw];
  const a1: [number, number, number] = [p1[0] - rx * hw, p1[1] - hh, p1[2] - rz * hw];
  const b1: [number, number, number] = [p1[0] + rx * hw, p1[1] - hh, p1[2] + rz * hw];
  const c1: [number, number, number] = [p1[0] + rx * hw, p1[1] + hh, p1[2] + rz * hw];
  const d1: [number, number, number] = [p1[0] - rx * hw, p1[1] + hh, p1[2] - rz * hw];
  acc.quad(d0, c0, c1, d1, col, width, len);
  acc.quad(a1, b1, b0, a0, col, width, len);
  acc.quad(b0, b1, c1, c0, col, len, height);
  acc.quad(a1, a0, d0, d1, col, len, height);
  acc.quad(a0, b0, c0, d0, col, width, height);
  acc.quad(b1, a1, d1, c1, col, width, height);
}

/** Segmented terrain-draped stripe quad with midpoint sag check (guaranteed > terrain everywhere). */
function addTerrainLine(
  acc: Accum,
  a: Vec2,
  b: Vec2,
  width: number,
  yOff: number,
  col: THREE.Color,
  terrain: Terrain,
  stepM = 2.5,
): void {
  const dx = b[0] - a[0], dn = b[1] - a[1];
  const len = Math.hypot(dx, dn);
  if (len < 0.1) return;
  const segs = Math.max(1, Math.ceil(len / stepM));
  const nx = (-dn / len) * (width * 0.5);
  const nn = (dx / len) * (width * 0.5);
  for (let k = 0; k < segs; k++) {
    const f0 = k / segs, f1 = (k + 1) / segs;
    const ax = a[0] + dx * f0, an = a[1] + dn * f0;
    const bx = a[0] + dx * f1, bn = a[1] + dn * f1;
    const p0: Vec2 = [ax - nx, an - nn], p1: Vec2 = [ax + nx, an + nn];
    const p2: Vec2 = [bx + nx, bn + nn], p3: Vec2 = [bx - nx, bn - nn];
    let y0 = terrain.heightAt(p0[0], p0[1]) + yOff;
    let y1 = terrain.heightAt(p1[0], p1[1]) + yOff;
    let y2 = terrain.heightAt(p2[0], p2[1]) + yOff;
    let y3 = terrain.heightAt(p3[0], p3[1]) + yOff;
    const me = (ax + bx) * 0.5, mn = (an + bn) * 0.5;
    const sag = terrain.heightAt(me, mn) + yOff - (y0 + y1 + y2 + y3) * 0.25;
    if (sag > 0.001) { y0 += sag; y1 += sag; y2 += sag; y3 += sag; }
    // Ensure upward +Y normal: p0 -> p1 -> p2 -> p3 in (e, -n)
    acc.quad([p0[0], y0, -p0[1]], [p3[0], y3, -p3[1]], [p2[0], y2, -p2[1]], [p1[0], y1, -p1[1]], col);
  }
}

/** Finely subdivided terrain-draped oriented rectangle with upward +Y CCW winding & midpoint sag check. */
function addDrapedRectGrid(
  acc: Accum,
  ce: number, cn: number,
  lenU: number, widV: number,
  yaw: number,
  yOff: number,
  col: THREE.Color,
  terrain: Terrain,
  cellSize = 3.0,
): void {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const nu = Math.max(2, Math.ceil(lenU / cellSize));
  const nv = Math.max(2, Math.ceil(widV / cellSize));
  const toEN = (u: number, v: number): Vec2 => [ce + u * c - v * s, cn + u * s + v * c];
  for (let iu = 0; iu < nu; iu++) {
    const u0 = -lenU * 0.5 + (iu / nu) * lenU;
    const u1 = -lenU * 0.5 + ((iu + 1) / nu) * lenU;
    for (let iv = 0; iv < nv; iv++) {
      const v0 = -widV * 0.5 + (iv / nv) * widV;
      const v1 = -widV * 0.5 + ((iv + 1) / nv) * widV;
      const q00 = toEN(u0, v0), q10 = toEN(u1, v0), q11 = toEN(u1, v1), q01 = toEN(u0, v1);
      let y00 = terrain.heightAt(q00[0], q00[1]) + yOff;
      let y10 = terrain.heightAt(q10[0], q10[1]) + yOff;
      let y11 = terrain.heightAt(q11[0], q11[1]) + yOff;
      let y01 = terrain.heightAt(q01[0], q01[1]) + yOff;
      const mid = toEN((u0 + u1) * 0.5, (v0 + v1) * 0.5);
      const sag = terrain.heightAt(mid[0], mid[1]) + yOff - (y00 + y10 + y11 + y01) * 0.25;
      if (sag > 0.001) { y00 += sag; y10 += sag; y11 += sag; y01 += sag; }
      acc.quad(
        [q00[0], y00, -q00[1]],
        [q10[0], y10, -q10[1]],
        [q11[0], y11, -q11[1]],
        [q01[0], y01, -q01[1]],
        col,
      );
    }
  }
}

// ---------- 1. School of Optometry & Vision Science (w43250638) ----------

function buildOptometry(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const fp = b.footprint;
  // Split footprint into the two Street-View-verified architectural wings:
  // South Seafoam Clinic Wing: v[0..8] + v[24]
  // North/Central 1970s Dark Brown Brick Main Building: v[8..24]
  const southWing = ensureCCW([fp[0], fp[1], fp[2], fp[3], fp[4], fp[5], fp[6], fp[7], fp[8], fp[24]]);
  const northWing = ensureCCW(fp.slice(8, 25));

  // --- South Seafoam Glass-Louver Clinic Wing (panos RsszW2q8buDHVAGcYuhQ4Q & MtcqWJ1i74N7syfct_tQ9A 2025-05) ---
  const sRange = ringTerrainRange(southWing, terrain);
  // Seated dynamically at medY + 0.35 (west corner sits into hill behind retaining wall while south facade meets flat lawn cleanly)
  const sBaseY = Math.max(sRange.medY, sRange.minY + 1.2) + 0.10;
  const sFoundY = sRange.minY - 3.2;
  const sRoofY = sBaseY + 8.6; // 2-storey modern clinic wing

  const seafoamCol = new THREE.Color(0xa6c9ba);
  const seafoamLouver = new THREE.Color(0xc2dcd0);
  const whiteFascia = new THREE.Color(0xe6e9ec);
  const clinicGlass = new THREE.Color(0x4a6672);
  const darkMullion = new THREE.Color(0x3a434a);
  const roofCol = new THREE.Color(0x7c8288);

  // Core glazing + seafoam louver cladding
  addRingWalls(buckets.glass, southWing, sFoundY, sRoofY - 0.55, clinicGlass, 3.2, 3.0);
  addRingWalls(buckets.panel, southWing, sRoofY - 0.58, sRoofY + 0.15, whiteFascia, 4, 2);
  addFlatCap(buckets.roof, southWing, sRoofY, roofCol);
  addRoofCoping(buckets.trim, southWing, sRoofY, 0.32, 0.28, whiteFascia);

  // Horizontal frosted seafoam louver strips & crisp white columns along south wing edges
  for (let i = 0; i < southWing.length; i++) {
    const a = southWing[i], ptB = southWing[(i + 1) % southWing.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 3.0) continue;
    // Skip internal shared edge with north brick wing
    if ((a[1] > 562 && ptB[1] > 562) && len > 25) continue;
    // Lower floor seafoam louver bands + upper spandrel
    edgeBand(buckets.panel, a, ptB, sFoundY, sBaseY + 0.35, 0.08, whiteFascia);
    edgeBand(buckets.panel, a, ptB, sBaseY + 0.35, sBaseY + 4.05, 0.12, seafoamCol);
    // Crisp white horizontal louver ribs across lower storey & upper spandrel
    for (let h = 0.7; h < 3.9; h += 0.52) {
      edgeBand(buckets.trim, a, ptB, sBaseY + h, sBaseY + h + 0.11, 0.18, seafoamLouver);
    }
    edgeBand(buckets.panel, a, ptB, sBaseY + 4.05, sBaseY + 4.85, 0.15, seafoamLouver);
    // Vertical white structural piers/mullions every ~7 m
    const bays = Math.max(2, Math.round(len / 7.2));
    for (let k = 0; k <= bays; k++) {
      const f = k / bays;
      edgeBox(buckets.panel, a, ptB, f * len, sBaseY, sRoofY - 0.4, 0.38, 0.24, whiteFascia);
    }
    // Recessed Level-1 lobby glass cutout on south Columbia St W facade
    if (len > 55) {
      edgeBox(buckets.glass, a, ptB, len * 0.56, sBaseY + 0.1, sBaseY + 3.8, 12.0, 0.20, clinicGlass);
      edgeBox(buckets.trim, a, ptB, len * 0.56, sBaseY + 0.1, sBaseY + 2.8, 3.6, 0.24, darkMullion);
    }
  }

  // 3-storey glazed clerestory atrium rising above west half of South Wing (MtcqWJ1i74N7syfct_tQ9A 2025-05)
  const clRing = orientedRectRing(-227.5, 540.5, 29.0, 14.5, 0.464);
  const clTop = sRoofY + 3.4;
  addRingWalls(buckets.glass, clRing, sRoofY - 0.2, clTop - 0.35, new THREE.Color(0x527a72), 3.0, 3.0);
  addRingWalls(buckets.panel, clRing, clTop - 0.35, clTop + 0.12, whiteFascia, 4, 2);
  addFlatCap(buckets.roof, clRing, clTop, roofCol);
  addRoofCoping(buckets.trim, clRing, clTop, 0.28, 0.22, whiteFascia);

  // SW concrete retaining wall along hillside lawn (MtcqWJ1i74N7syfct_tQ9A 2025-05)
  const retA: Vec2 = [-258.5, 527.5];
  const retB: Vec2 = [-243.5, 535.0];
  const retY = Math.max(terrain.heightAt(retA[0], retA[1]), terrain.heightAt(retB[0], retB[1]));
  edgeBand(buckets.panel, retA, retB, retY - 2.6, retY + 1.05, 0.45, new THREE.Color(0xc4bfb5));

  // --- North/Central 1970s Dark Brown Brick Main Building (panos W73k_hRH5-aZhohPDIEN6A & HYl_LJty15gLKD34Z2Mh9w) ---
  const nRange = ringTerrainRange(northWing, terrain);
  const nBaseY = nRange.medY + 0.05;
  const nFoundY = nRange.minY - 3.6;
  const nRoofY = nBaseY + 10.2; // 2-storey monumental brown brick massing

  const optBrick = new THREE.Color(0x84604e);
  const optBrickDark = new THREE.Color(0x765545);
  const optGlass = new THREE.Color(0x465c6b);
  const optTrim = new THREE.Color(0x4a4642);
  const colWhite = new THREE.Color(0xe6e3dc);

  // Recessed lower ground level + dramatic cantilevered upper brick storey
  const nInner = offsetRing(northWing, -1.6);
  addRingWalls(buckets.brick, nInner, nFoundY, nBaseY + 4.35, optBrickDark, 4, 3);
  addRingWalls(buckets.brick, northWing, nBaseY + 4.35, nRoofY, optBrick, 4, 3);
  addFlatCap(buckets.roof, northWing, nRoofY, roofCol);
  addRoofCoping(buckets.trim, northWing, nRoofY, 0.35, 0.32, optTrim);

  // Soffit underside of cantilevered upper storey
  const soffY = nBaseY + 4.35;
  for (let i = 0; i < northWing.length; i++) {
    const o0 = northWing[i], o1 = northWing[(i + 1) % northWing.length];
    const i0 = nInner[i], i1 = nInner[(i + 1) % nInner.length];
    buckets.panel.quad(
      [o0[0], soffY, -o0[1]],
      [i0[0], soffY, -i0[1]],
      [i1[0], soffY, -i1[1]],
      [o1[0], soffY, -o1[1]],
      colWhite,
    );
  }

  // Continuous Level-2 dark horizontal ribbon window band + ground-floor glass & white columns
  for (let i = 0; i < northWing.length; i++) {
    const a = northWing[i], ptB = northWing[(i + 1) % northWing.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    if (len < 3.5) continue;
    edgeBand(buckets.glass, a, ptB, nBaseY + 5.75, nBaseY + 7.55, 0.08, optGlass);
    edgeBand(buckets.trim, a, ptB, nBaseY + 5.65, nBaseY + 5.78, 0.14, optTrim);
    edgeBand(buckets.trim, a, ptB, nBaseY + 7.52, nBaseY + 7.66, 0.14, optTrim);
    // Vertical mullions along Level-2 ribbon
    const nMul = Math.max(1, Math.floor(len / 3.2));
    for (let m = 1; m < nMul; m++) {
      edgeBox(buckets.trim, a, ptB, (m / nMul) * len, nBaseY + 5.75, nBaseY + 7.55, 0.12, 0.14, optTrim);
    }
    // Ground-floor ribbon glass ONLY on flat clinic/driveway entrance edges (solid brown brick along rising hillside, HYl_LJty15gLKD34Z2Mh9w)
    const ia = nInner[i], ib = nInner[(i + 1) % nInner.length];
    const edgeMidY = terrain.heightAt((a[0] + ptB[0]) * 0.5, (a[1] + ptB[1]) * 0.5);
    const edgeMaxY = Math.max(terrain.heightAt(a[0], a[1]), terrain.heightAt(ptB[0], ptB[1]));
    if (edgeMidY < nBaseY + 0.6 && edgeMaxY < nBaseY + 1.4) {
      edgeBand(buckets.glass, ia, ib, nBaseY + 0.5, nBaseY + 3.4, 0.08, optGlass);
    }
  }

  // 3 white circular structural columns supporting the cantilevered east clinic entrance (HYl_LJty15gLKD34Z2Mh9w)
  for (const [ce, cn] of [[-171.6, 584.2], [-176.2, 593.6], [-181.2, 603.8]] as Vec2[]) {
    const gy = terrain.heightAt(ce, cn) - 0.8;
    buckets.panel.prism(ce, cn, gy, soffY + 0.08, 0.36, 0.36, 12, colWhite, false);
  }

  // Central rooftop mechanical penthouse visible on satellite & Street View
  const pentRing = orientedRectRing(-210.0, 604.0, 17.0, 15.0, 0.46);
  addRingWalls(buckets.brick, pentRing, nRoofY - 0.1, nRoofY + 3.6, optBrick, 4, 3);
  addFlatCap(buckets.roof, pentRing, nRoofY + 3.6, roofCol);
  addRoofCoping(buckets.trim, pentRing, nRoofY + 3.6, 0.25, 0.22, optTrim);
}

// ---------- 2. Bright Starts Co-operative Early Learning Centre (w368656349) ----------

function buildBrightStarts(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const roofY = baseY + 4.7; // 1-storey daycare (pano RmXIEU5nPAYAh2CFTo3vlw 2020-10)

  const whiteWall = new THREE.Color(0xeaecef);
  const amberWood = new THREE.Color(0xd58a3c);
  const glassCol = new THREE.Color(0x4b6a7c);
  const frameCol = new THREE.Color(0x3c434a);
  const roofCol = new THREE.Color(0x888d92);

  addRingWalls(buckets.panel, ccw, foundY, roofY, whiteWall, 5, 3);
  addFlatCap(buckets.roof, ccw, roofY, roofCol);
  addRoofCoping(buckets.trim, ccw, roofY, 0.26, 0.22, new THREE.Color(0xc8ccd0));

  // Asymmetrical punched classroom windows + warm amber wood-slat main entrance recess on south face
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    if (len < 3.5) continue;
    const isSouthEntryEdge = a[1] < 723 && ptB[1] < 723 && len > 14 && a[0] > -168 && ptB[0] < -125;
    const entryCenter = len * 0.25;
    const count = Math.max(1, Math.floor((len - 1.6) / 4.4));
    for (let k = 0; k < count; k++) {
      const along = ((k + 0.5) / count) * len;
      // Skip regular classroom windows where the amber wood entrance & glass door sit
      if (isSouthEntryEdge && Math.abs(along - entryCenter) < 5.2) continue;
      const wW = Math.min(2.1, len / count - 1.2);
      const y0 = baseY + (k % 2 === 0 ? 0.55 : 1.15);
      const y1 = baseY + 3.45;
      edgeBox(buckets.glass, a, ptB, along, y0, y1, wW, 0.09, glassCol);
      edgeBox(buckets.trim, a, ptB, along, y1, y1 + 0.12, wW + 0.14, 0.13, frameCol);
    }
    // Signature warm amber wood entrance accent wall & glass doorway on central south bay
    if (isSouthEntryEdge) {
      edgeBox(buckets.siding, a, ptB, entryCenter + 1.3, baseY, roofY - 0.5, 4.4, 0.14, amberWood);
      edgeBox(buckets.glass, a, ptB, entryCenter - 2.1, baseY + 0.05, baseY + 3.0, 2.2, 0.16, glassCol);
    }
  }

  // Raised white skylight clerestory boxes along the roof (RmXIEU5nPAYAh2CFTo3vlw 2020-10)
  for (const [ce, cn, lu, wv] of [
    [-168.0, 725.0, 14.0, 6.5],
    [-141.0, 729.0, 11.0, 5.5],
  ] as [number, number, number, number][]) {
    const r = orientedRectRing(ce, cn, lu, wv, 0.456);
    addRingWalls(buckets.panel, r, roofY - 0.1, roofY + 1.45, whiteWall, 4, 2);
    addFlatCap(buckets.roof, r, roofY + 1.45, roofCol);
  }

  // Enclosed east children's playground & tricycle loop (visible on satellite 03_east_optometry_rt)
  const pgRing = orientedRectRing(-116.5, 738.0, 16.0, 20.0, 0.456);
  const mulchCol = new THREE.Color(0xa68964);
  addDrapedRectGrid(buckets.roof, -116.5, 738.0, 14.5, 18.0, 0.456, 0.09, mulchCol, terrain, 3.0);
  // Perimeter dark playground fence
  const fenceCol = new THREE.Color(0x4a5056);
  for (let i = 0; i < pgRing.length; i++) {
    const a = pgRing[i], ptB = pgRing[(i + 1) % pgRing.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    const steps = Math.max(2, Math.round(len / 3.0));
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const pe = a[0] + (ptB[0] - a[0]) * f, pn = a[1] + (ptB[1] - a[1]) * f;
      const py = terrain.heightAt(pe, pn);
      buckets.trim.prism(pe, pn, py - 0.15, py + 1.35, 0.05, 0.05, 5, fenceCol);
      if (s < steps) {
        const f2 = (s + 1) / steps;
        const ne = a[0] + (ptB[0] - a[0]) * f2, nn = a[1] + (ptB[1] - a[1]) * f2;
        const ny = terrain.heightAt(ne, nn);
        addBeam3D(buckets.trim, [pe, py + 1.3, -pn], [ne, ny + 1.3, -nn], 0.06, 0.06, fenceCol);
        addBeam3D(buckets.trim, [pe, py + 0.65, -pn], [ne, ny + 0.65, -nn], 0.04, 0.04, fenceCol);
      }
    }
  }
  // Colorful kids' play structure (slide platform & shade canopy)
  const pyPlay = terrain.heightAt(-115.0, 737.0);
  buckets.siding.box(-115.0, pyPlay + 1.3, -737.0, 3.4, 2.2, 3.4, 0.456, new THREE.Color(0xd99b38), 2, 2);
  buckets.roof.box(-115.0, pyPlay + 2.75, -737.0, 4.0, 0.35, 4.0, 0.456, new THREE.Color(0x3a7ca5), 2, 2);
}

// ---------- 3. ION Traction Power Substation (w883462121) ----------

function buildIonSubstation(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.0;
  const roofY = baseY + 3.85; // 1-storey prefabricated substation (CAoSHENJQUJJaERMem96OEpGSlJfOGR2d1F1WGIzdVc. 2026-10)

  const steelBlue = new THREE.Color(0xa9becb);
  const ventDark = new THREE.Color(0x4c5862);
  const fenceBlack = new THREE.Color(0x282c30);

  addRingWalls(buckets.panel, ccw, foundY, roofY, steelBlue, 3, 2);
  addFlatCap(buckets.roof, ccw, roofY, new THREE.Color(0x8c969e));
  addRoofCoping(buckets.trim, ccw, roofY, 0.18, 0.16, ventDark);

  // Louver vents & electrical door on south end
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    if (len < 3.0) continue;
    edgeBox(buckets.trim, a, ptB, len * 0.5, baseY + 1.4, baseY + 2.8, Math.min(2.2, len * 0.4), 0.12, ventDark);
  }

  // Black wrought-iron security fence around perimeter (offset 2.2 m outward)
  const fRing = offsetRing(ccw, 2.2);
  for (let i = 0; i < fRing.length; i++) {
    const a = fRing[i], ptB = fRing[(i + 1) % fRing.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    const steps = Math.max(2, Math.round(len / 2.6));
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const pe = a[0] + (ptB[0] - a[0]) * f, pn = a[1] + (ptB[1] - a[1]) * f;
      const py = terrain.heightAt(pe, pn);
      buckets.trim.prism(pe, pn, py - 0.15, py + 2.25, 0.05, 0.05, 5, fenceBlack);
      if (s < steps) {
        const f2 = (s + 1) / steps;
        const ne = a[0] + (ptB[0] - a[0]) * f2, nn = a[1] + (ptB[1] - a[1]) * f2;
        const ny = terrain.heightAt(ne, nn);
        addBeam3D(buckets.trim, [pe, py + 2.18, -pn], [ne, ny + 2.18, -nn], 0.06, 0.06, fenceBlack);
        addBeam3D(buckets.trim, [pe, py + 0.35, -pn], [ne, ny + 0.35, -nn], 0.05, 0.05, fenceBlack);
      }
    }
  }
}

// ---------- 4. innoTECH Building / Stantec (w170097693) ----------

function buildInnoTech(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  // Seated dynamically on high west end while pale limestone plinth steps cleanly down sloping south/east lawn
  const baseY = maxY + 0.04;
  const foundY = minY - 2.6;
  const l1Top = baseY + 4.2;
  const roofY = baseY + 12.6; // 3-storey LEED building (panos A6szQ-n1baLrOXSB2JavlQ, HAwT7wvJwJ-WxXrkvxTZnw 2025-05)

  const limestone = new THREE.Color(0xd5cfc2);
  const celadonSpandrel = new THREE.Color(0xb6c5be);
  const silverMetal = new THREE.Color(0xcbd1d4);
  const darkGlass = new THREE.Color(0x394b57);
  const louverCol = new THREE.Color(0xd8dee0);
  const whiteRoof = new THREE.Color(0xdadce0);

  // Recessed Level 1 with limestone plinth below dark ground-floor curtain wall
  const innerL1 = offsetRing(ccw, -1.8);
  addRingWalls(buckets.panel, innerL1, foundY, baseY + 0.5, limestone, 4, 2);
  addRingWalls(buckets.glass, innerL1, baseY + 0.45, l1Top, darkGlass, 3.2, 3.2);
  // Exposed limestone retaining plinth on south sloping lawn
  addRingWalls(buckets.panel, ccw, foundY, baseY + 0.15, limestone, 5, 2);

  // Cantilevered Levels 2 & 3 curtain wall
  addRingWalls(buckets.panel, ccw, l1Top, roofY, celadonSpandrel, 4, 3);
  addFlatCap(buckets.roof, ccw, roofY, whiteRoof);
  addRoofCoping(buckets.trim, ccw, roofY, 0.35, 0.28, silverMetal);

  // Soffit underside of cantilevered Level 2 overhang
  for (let i = 0; i < ccw.length; i++) {
    const o0 = ccw[i], o1 = ccw[(i + 1) % ccw.length];
    const i0 = innerL1[i], i1 = innerL1[(i + 1) % innerL1.length];
    buckets.panel.quad([o0[0], l1Top, -o0[1]], [i0[0], l1Top, -i0[1]], [i1[0], l1Top, -i1[1]], [o1[0], l1Top, -o1[1]], silverMetal);
  }

  // Per-facade glazing, projecting south aluminum sunshades, and east/west vertical aluminum fins
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 4) continue;
    const nx = dy / len, ny = -dx / len; // outward normal
    const isSouth = ny < -0.5;
    const isEnd = Math.abs(nx) > 0.65;

    // Level 2 & Level 3 horizontal ribbon glass bands
    edgeBand(buckets.glass, a, ptB, l1Top + 1.15, l1Top + 3.45, 0.08, darkGlass);
    edgeBand(buckets.glass, a, ptB, l1Top + 5.15, l1Top + 7.45, 0.08, darkGlass);

    if (isSouth) {
      // Iconic projecting horizontal aluminum brise-soleil sunshade shelves along Levels 2 & 3
      edgeBand(buckets.trim, a, ptB, l1Top + 3.42, l1Top + 3.58, 1.35, louverCol);
      edgeBand(buckets.trim, a, ptB, l1Top + 7.42, l1Top + 7.58, 1.35, louverCol);
    }
    if (isEnd) {
      // Dense vertical aluminum privacy/sun fins on west & east end walls (HAwT7wvJwJ-WxXrkvxTZnw)
      const nFins = Math.max(6, Math.floor(len / 1.55));
      for (let f = 1; f < nFins; f++) {
        edgeBox(buckets.trim, a, ptB, (f / nFins) * len, l1Top + 0.1, roofY - 0.1, 0.14, 0.42, silverMetal);
      }
      // Central recessed full-height vertical stairwell glazing slot
      edgeBox(buckets.glass, a, ptB, len * 0.5, baseY, roofY - 0.2, 3.2, 0.22, darkGlass);
    } else {
      // Crisp vertical curtain-wall mullions
      const nMul = Math.max(4, Math.floor(len / 4.2));
      for (let m = 1; m < nMul; m++) {
        edgeBox(buckets.trim, a, ptB, (m / nMul) * len, l1Top, roofY, 0.16, 0.20, silverMetal);
      }
    }
  }

  // 3 signature circular rooftop skylight/mechanical rings visible on satellite (02_center_cif_fields)
  const c0 = Math.cos(0.456), s0 = Math.sin(0.456);
  for (const uOff of [-22, 0, 22]) {
    const re = -371.5 + uOff * c0, rn = 824.3 + uOff * s0;
    buckets.trim.prism(re, rn, roofY, roofY + 1.15, 6.4, 6.4, 18, silverMetal, true);
    buckets.glass.prism(re, rn, roofY + 1.12, roofY + 1.24, 5.2, 5.2, 18, darkGlass, true);
  }
}

// ---------- 5. Accelerator Building (w28196791) ----------

function buildAccelerator(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const l1Top = baseY + 4.3;
  const roofY = baseY + 12.6; // 3-storey sister LEED building (panos 4r_uYQx_d89zyrHnNTGydA, XPNto5O0mNSrmH7HDtIIBQ 2025-05)

  const darkBrick = new THREE.Color(0x744b43);
  const celadonSpandrel = new THREE.Color(0xb8c8c2);
  const silverMetal = new THREE.Color(0xced4d6);
  const darkGlass = new THREE.Color(0x3d515e);
  const pilotisCol = new THREE.Color(0xb4b2ab);
  const sedumRoof = new THREE.Color(0x63784d); // real green planted roof visible on satellite!

  // Recessed ground floor in dark reddish-brown brick + ribbon glass
  const innerL1 = offsetRing(ccw, -2.2);
  addRingWalls(buckets.brick, innerL1, foundY, l1Top, darkBrick, 4, 3);
  for (let i = 0; i < innerL1.length; i++) {
    const a = innerL1[i], ptB = innerL1[(i + 1) % innerL1.length];
    if (Math.hypot(ptB[0] - a[0], ptB[1] - a[1]) < 4.0) continue;
    edgeBand(buckets.glass, a, ptB, baseY + 0.55, baseY + 3.45, 0.09, darkGlass);
  }

  // Cantilevered Levels 2 & 3 glass & celadon-silver curtain wall + green sedum roof
  addRingWalls(buckets.panel, ccw, l1Top, roofY, celadonSpandrel, 4, 3);
  addFlatCap(buckets.roof, ccw, roofY, sedumRoof);
  addRoofCoping(buckets.trim, ccw, roofY, 0.40, 0.32, silverMetal);

  // Soffit underside + cylindrical concrete pilotis columns along overhangs (4r_uYQx_d89zyrHnNTGydA)
  for (let i = 0; i < ccw.length; i++) {
    const o0 = ccw[i], o1 = ccw[(i + 1) % ccw.length];
    const i0 = innerL1[i], i1 = innerL1[(i + 1) % innerL1.length];
    buckets.panel.quad([o0[0], l1Top, -o0[1]], [i0[0], l1Top, -i0[1]], [i1[0], l1Top, -i1[1]], [o1[0], l1Top, -o1[1]], silverMetal);

    const dx = o1[0] - o0[0], dy = o1[1] - o0[1];
    const len = Math.hypot(dx, dy);
    if (len < 6.0) continue;
    const nx = dy / len, ny = -dx / len;
    const isSouth = ny < -0.5;
    const isEast = nx > 0.65;
    const isWest = nx < -0.65;

    // Cylindrical concrete pilotis columns along south, north & west overhangs
    if (isSouth || isWest || ny > 0.5) {
      const nCols = Math.max(2, Math.round(len / 9.5));
      for (let c = 0; c <= nCols; c++) {
        const f = c / nCols;
        const pe = o0[0] + dx * f - nx * 0.75;
        const pn = o0[1] + dy * f - ny * 0.75;
        const gy = terrain.heightAt(pe, pn) - 0.35;
        buckets.panel.prism(pe, pn, gy, l1Top + 0.05, 0.42, 0.42, 10, pilotisCol, false);
      }
    }

    // Curtain-wall ribbon glazing on Levels 2 & 3
    if (isEast) {
      // Iconic 2-storey dark brick accent block in center of east Hagey Blvd facade (XPNto5O0mNSrmH7HDtIIBQ 2025-05)
      // Protrudes cleanly past curtain wall to avoid any coplanar z-fighting with corner glass
      edgeBox(buckets.brick, o0, o1, len * 0.5, baseY - 0.4, baseY + 8.6, len * 0.56, 0.30, darkBrick);
      edgeBox(buckets.glass, o0, o1, len * 0.5, baseY + 1.0, baseY + 1.9, len * 0.44, 0.36, darkGlass);
      // Flanking glass corners (strictly outside brick block) & Level 3 full ribbon
      edgeBand(buckets.glass, o0, o1, l1Top + 5.15, l1Top + 7.45, 0.10, darkGlass);
      edgeBox(buckets.glass, o0, o1, len * 0.10, baseY + 0.2, l1Top + 4.35, len * 0.16, 0.16, darkGlass);
      edgeBox(buckets.glass, o0, o1, len * 0.90, baseY + 0.2, l1Top + 4.35, len * 0.16, 0.16, darkGlass);
    } else {
      edgeBand(buckets.glass, o0, o1, l1Top + 1.10, l1Top + 3.45, 0.08, darkGlass);
      edgeBand(buckets.glass, o0, o1, l1Top + 5.10, l1Top + 7.45, 0.08, darkGlass);
      if (isSouth) {
        edgeBand(buckets.trim, o0, o1, l1Top + 3.42, l1Top + 3.58, 1.35, silverMetal);
        edgeBand(buckets.trim, o0, o1, l1Top + 7.42, l1Top + 7.58, 1.35, silverMetal);
      }
      const nMul = Math.max(3, Math.floor(len / 3.8));
      for (let m = 1; m < nMul; m++) {
        edgeBox(buckets.trim, o0, o1, (m / nMul) * len, l1Top, roofY, 0.14, 0.18, silverMetal);
      }
    }

    // West parking-lot projecting steel entrance canopy (Fc57VylQ0S2ldg4gCZOUxQ)
    if (isWest && len > 25) {
      edgeBox(buckets.trim, o0, o1, len * 0.35, baseY + 3.3, baseY + 3.65, 8.5, 4.2, new THREE.Color(0x555c62));
    }
  }

  // 3 circular roof rings matching satellite 02_center_cif_fields
  const c0 = Math.cos(0.456), s0 = Math.sin(0.456);
  for (const uOff of [-22, 0, 22]) {
    const re = -494.5 + uOff * c0, rn = 762.5 + uOff * s0;
    buckets.trim.prism(re, rn, roofY, roofY + 1.1, 6.2, 6.2, 18, silverMetal, true);
    buckets.glass.prism(re, rn, roofY + 1.08, roofY + 1.2, 5.0, 5.0, 18, darkGlass, true);
  }
}

// ---------- 6 & 7. OpenText Building 1 (w39277289) & Building 2 (w306589249) ----------

function buildOpenTextTower(
  b: Building,
  floors: number,
  isBldg1: boolean,
  buckets: EastBuckets,
  terrain: Terrain,
): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  // Bldg 1 walks out down to meadow level on SW curved patio while entering at parking level on NE
  const baseY = isBldg1 ? minY + 0.10 : maxY + 0.04;
  const foundY = minY - 2.6;
  const floorH = isBldg1 ? 4.05 : 4.0;
  const totalFloors = isBldg1 ? floors + 1 : floors; // Bldg 1 has walkout ground terrace on SW + 4 main floors above
  const roofY = baseY + totalFloors * floorH;

  const whitePanel = new THREE.Color(0xe0e3e7);
  const darkGlass = new THREE.Color(0x3a5266);
  const curvedGlass = new THREE.Color(0x364f64);
  const silverMullion = new THREE.Color(0xc4ccd2);
  const roofCol = new THREE.Color(0x888d92);

  addRingWalls(buckets.panel, ccw, foundY, roofY, whitePanel, 5, 3);
  addFlatCap(buckets.roof, ccw, roofY, roofCol);
  addRoofCoping(buckets.trim, ccw, roofY, 0.34, 0.30, whitePanel);

  // Per-edge alternating white spandrel / dark ribbon glass OR full-height curved dark glass arc!
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    if (len < 1.5) continue;
    // Detect curved arc segments (short polygonal chords between 6m and 16m on Bldg 1 SW & Bldg 2 E/W)
    const isCurvedArc = isBldg1
      ? (a[1] < 714 && ptB[1] < 714 && len < 22)
      : (len < 16.5);

    if (isCurvedArc) {
      // Sweeping full-height dark blue-charcoal glass curtain wall with crisp silver horizontal spandrel stripes
      edgeBand(buckets.glass, a, ptB, baseY + 0.15, roofY - 0.35, 0.10, curvedGlass);
      for (let f = 1; f < totalFloors; f++) {
        const fy = baseY + f * floorH;
        edgeBand(buckets.trim, a, ptB, fy - 0.14, fy + 0.14, 0.16, silverMullion);
      }
    } else {
      // Crisp alternating white horizontal composite panels and dark smoked ribbon glass on every storey
      for (let f = 0; f < totalFloors; f++) {
        const fy = baseY + f * floorH;
        edgeBand(buckets.glass, a, ptB, fy + 1.05, fy + floorH - 0.95, 0.08, darkGlass);
      }
      const nMul = Math.max(2, Math.floor(len / 3.6));
      for (let m = 1; m < nMul; m++) {
        edgeBox(buckets.trim, a, ptB, (m / nMul) * len, baseY, roofY, 0.11, 0.12, silverMullion);
      }
    }
  }

  // Rooftop mechanical penthouses (matching satellite 01_west_lake_opentext)
  if (isBldg1) {
    const pRing = orientedRectRing(-807.0, 715.0, 26.0, 18.0, -0.62);
    addRingWalls(buckets.panel, pRing, roofY - 0.1, roofY + 2.4, new THREE.Color(0xc2c6ca), 4, 2);
    addFlatCap(buckets.roof, pRing, roofY + 2.4, roofCol);

    // SW walkout concrete dining patio & patio umbrellas (CAoSFkNJSE0wb2dLRUlDQWdJRHF2ZmV2VGc. 2017-06)
    // Raised +0.32 m with fine 1.5 m cell subdivision so sloped terrain never pokes through
    addDrapedRectGrid(buckets.panel, -823.0, 685.0, 24.0, 9.5, -0.62, 0.32, new THREE.Color(0xd0ccc2), terrain, 1.5);
    for (const [ue, un] of [[-829.5, 689.0], [-823.5, 685.0], [-817.5, 681.5]] as Vec2[]) {
      const uy = terrain.heightAt(ue, un) + 0.28;
      buckets.trim.prism(ue, un, uy - 0.2, uy + 2.35, 0.05, 0.05, 6, new THREE.Color(0x4a4f54));
      buckets.panel.prism(ue, un, uy + 2.15, uy + 2.55, 1.45, 0.12, 8, new THREE.Color(0xf0eee6), true);
      buckets.panel.prism(ue, un, uy + 2.08, uy + 2.16, 1.44, 1.44, 8, new THREE.Color(0xe8e5dc), true);
    }
  } else {
    const pRing = orientedRectRing(-733.0, 679.0, 14.0, 24.0, 0.34);
    addRingWalls(buckets.panel, pRing, roofY - 0.1, roofY + 2.5, new THREE.Color(0xc4c8cc), 4, 2);
    addFlatCap(buckets.roof, pRing, roofY + 2.5, roofCol);
  }
}

// ---------- 8. Brubacher House (w141711583) & Outbuildings (w727611560, w727611561) ----------

function buildBrubacherHouse(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const eaveY = baseY + 6.4;  // 2-storey historic 1850 Mennonite stone farmhouse (pano 8kdXZ_0Y2EQM5kfQqDo-Vg 2020-10)
  const ridgeH = 3.2;

  const fieldstone = new THREE.Color(0xa69b8d);
  const shingleRoof = new THREE.Color(0x6b6056);
  const whiteTrim = new THREE.Color(0xf2f0ea);
  const darkWindow = new THREE.Color(0x425666);
  const chimneyBrick = new THREE.Color(0x965142);

  addRingWalls(buckets.brick, ccw, foundY, eaveY, fieldstone, 3.2, 2.4);
  addPitchedRoof(buckets.roof, ccw, eaveY, ridgeH, shingleRoof);

  // Close pitched-roof eaves with crisp white wooden fascia + soffit underside
  const outEave = offsetRing(ccw, 0.55);
  addRingWalls(buckets.trim, outEave, eaveY - 0.22, eaveY + 0.06, whiteTrim, 4, 1);
  for (let i = 0; i < ccw.length; i++) {
    const i0 = ccw[i], i1 = ccw[(i + 1) % ccw.length];
    const o0 = outEave[i], o1 = outEave[(i + 1) % outEave.length];
    buckets.trim.quad([o0[0], eaveY - 0.20, -o0[1]], [i0[0], eaveY - 0.20, -i0[1]], [i1[0], eaveY - 0.20, -i1[1]], [o1[0], eaveY - 0.20, -o1[1]], whiteTrim);
  }

  // Multi-pane windows with iconic white louvered shutters on all 4 facades (3 bays N/S, 2 bays E/W)
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    const nx = (ptB[1] - a[1]) / len, ny = -(ptB[0] - a[0]) / len;
    const isNorthFront = ny > 0.6;
    const bays = Math.abs(ny) > 0.5 ? 3 : 2;
    for (let floor = 0; floor < 2; floor++) {
      const y0 = baseY + 0.95 + floor * 3.05;
      const y1 = y0 + 1.85;
      for (let k = 0; k < bays; k++) {
        // Skip lower-middle window on north front where front door sits
        if (isNorthFront && floor === 0 && k === 1) continue;
        const along = ((k + 0.5) / bays) * len;
        edgeBox(buckets.glass, a, ptB, along, y0, y1, 1.05, 0.08, darkWindow);
        // White louvered shutters left & right of each window
        edgeBox(buckets.trim, a, ptB, along - 0.80, y0, y1, 0.42, 0.11, whiteTrim);
        edgeBox(buckets.trim, a, ptB, along + 0.80, y0, y1, 0.42, 0.11, whiteTrim);
        edgeBox(buckets.trim, a, ptB, along, y0 - 0.10, y0, 1.25, 0.14, whiteTrim);
      }
    }

    // White gable-roofed wooden front porch on north facade (8kdXZ_0Y2EQM5kfQqDo-Vg 2020-10)
    if (isNorthFront) {
      const midE = (a[0] + ptB[0]) * 0.5, midN = (a[1] + ptB[1]) * 0.5;
      const porchE = midE + nx * 1.35, porchN = midN + ny * 1.35;
      const yaw = Math.atan2(ptB[1] - a[1], ptB[0] - a[0]);
      // Front door & sidelights
      edgeBox(buckets.trim, a, ptB, len * 0.5, baseY, baseY + 2.45, 1.5, 0.12, whiteTrim);
      // Porch floor deck, roof slab, gable pediment & 4 white square posts
      buckets.panel.box(porchE, baseY + 0.12, -porchN, 3.6, 0.28, 2.5, yaw, new THREE.Color(0xc4bfb6), 2, 1);
      buckets.trim.box(porchE, baseY + 2.85, -porchN, 3.9, 0.22, 2.7, yaw, whiteTrim, 2, 1);
      const pRing = orientedRectRing(porchE, porchN, 3.9, 2.7, yaw);
      addPitchedRoof(buckets.roof, pRing, baseY + 2.95, 1.15, shingleRoof);
      const ux = (ptB[0] - a[0]) / len, uy = (ptB[1] - a[1]) / len;
      for (const s of [-1.55, -0.65, 0.65, 1.55]) {
        const pe = midE + nx * 2.35 + ux * s;
        const pn = midN + ny * 2.35 + uy * s;
        buckets.trim.box(pe, baseY + 1.5, -pn, 0.18, 2.8, 0.18, yaw, whiteTrim);
      }
    }
  }

  // Twin red-brick end chimneys (extended deep into roof slope so zero floating!) + central white roof cupola
  const cE = -752.88, cN = 558.08;
  const ridgeYaw = 0.355;
  const rCos = Math.cos(ridgeYaw), rSin = Math.sin(ridgeYaw);
  for (const off of [-3.6, 3.6]) {
    const chBot = eaveY - 0.4;
    const chTop = eaveY + ridgeH + 1.05;
    buckets.brick.box(cE + off * rCos, (chBot + chTop) * 0.5, -(cN + off * rSin), 0.95, chTop - chBot, 0.85, ridgeYaw, chimneyBrick);
  }
  // White cupola seated firmly into roof peak
  buckets.trim.box(cE, eaveY + ridgeH - 0.05, -cN, 1.45, 1.65, 1.45, ridgeYaw, whiteTrim);
  buckets.roof.box(cE, eaveY + ridgeH + 0.90, -cN, 1.75, 0.35, 1.75, ridgeYaw, shingleRoof);

  // Historic split-rail wooden fence east of Brubacher House (8kdXZ_0Y2EQM5kfQqDo-Vg)
  const fenceWood = new THREE.Color(0x7c6a55);
  const fPts: Vec2[] = [[-744.0, 560.0], [-734.0, 564.0], [-724.0, 568.0]];
  for (let i = 0; i < fPts.length - 1; i++) {
    const a = fPts[i], ptB = fPts[i + 1];
    const ya = terrain.heightAt(a[0], a[1]), yb = terrain.heightAt(ptB[0], ptB[1]);
    buckets.trim.prism(a[0], a[1], ya - 0.15, ya + 1.15, 0.08, 0.08, 5, fenceWood);
    addBeam3D(buckets.trim, [a[0], ya + 0.95, -a[1]], [ptB[0], yb + 0.95, -ptB[1]], 0.08, 0.10, fenceWood);
    addBeam3D(buckets.trim, [a[0], ya + 0.50, -a[1]], [ptB[0], yb + 0.50, -ptB[1]], 0.08, 0.10, fenceWood);
  }
}

function buildSmallShed(b: Building, buckets: EastBuckets, terrain: Terrain, isUtility: boolean): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.0;
  if (isUtility) {
    // OpenText utility enclosures w966269132/3 (~3.0 m dark concrete/metal)
    const roofY = baseY + 3.0;
    addRingWalls(buckets.panel, ccw, foundY, roofY, new THREE.Color(0x6e7378), 3, 2);
    addFlatCap(buckets.roof, ccw, roofY, new THREE.Color(0x55595e));
    addRoofCoping(buckets.trim, ccw, roofY, 0.16, 0.14, new THREE.Color(0x404448));
  } else {
    // Brubacher dark timber sheds w727611560/1 (~3.0 m eave + closed gable metal roof)
    const eaveY = baseY + 2.9;
    addRingWalls(buckets.siding, ccw, foundY, eaveY, new THREE.Color(0x5e5348), 2.5, 2);
    addPitchedRoof(buckets.roof, ccw, eaveY, 1.45, new THREE.Color(0x63686d));
    const outEave = offsetRing(ccw, 0.32);
    addRingWalls(buckets.trim, outEave, eaveY - 0.18, eaveY + 0.04, new THREE.Color(0x4c453e), 2, 1);
  }
}

// ---------- 9. Columbia Icefield (CIF, w43250639) ----------

function buildCIF(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 3.0;
  const lowRoofY = baseY + 7.4;  // main buff-tan split-face masonry athletic building (panos CaYQ5KAJRvR-uSvIe9i1zA & 6eySewBZQDrMjYH7Qe31lA 2025-05)

  const buffMasonry = new THREE.Color(0xcab692);
  const tanTrim = new THREE.Color(0xb29d7a);
  const greyClerestory = new THREE.Color(0xa6aeb4);
  const arenaRoofTerracotta = new THREE.Color(0xb27b5b); // iconic warm terracotta ice rink roof (satellite 02_center_cif_fields)
  const darkCanopy = new THREE.Color(0x363b40);
  const gymGlass = new THREE.Color(0x445e6c);
  const roofCol = new THREE.Color(0x7c8186);

  // Full footprint base buff-tan masonry shell
  addRingWalls(buckets.panel, ccw, foundY, lowRoofY, buffMasonry, 5, 3);
  addFlatCap(buckets.roof, ccw, lowRoofY, roofCol);
  addRoofCoping(buckets.trim, ccw, lowRoofY, 0.34, 0.28, tanTrim);

  // East/NE fitness center large corner wraparound glazing + south/north clerestory strips (6eySewBZQDrMjYH7Qe31lA)
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    if (len < 6.0) continue;
    const isEastGym = a[0] > -415 && ptB[0] > -415 && a[1] > 522;
    if (isEastGym) {
      edgeBand(buckets.glass, a, ptB, baseY + 1.0, baseY + 4.8, 0.09, gymGlass);
      const nMul = Math.max(2, Math.floor(len / 3.2));
      for (let m = 1; m < nMul; m++) {
        edgeBox(buckets.trim, a, ptB, (m / nMul) * len, baseY + 1.0, baseY + 4.8, 0.14, 0.14, darkCanopy);
      }
    } else if (len > 14) {
      edgeBand(buckets.trim, a, ptB, baseY + 5.2, baseY + 5.5, 0.14, tanTrim);
    }
  }

  // North Ice Rink Arena stepped higher volume + warm terracotta hipped metal roof (strictly seated to foundation!)
  const arenaRing = orientedRectRing(-464.0, 564.5, 52.0, 26.0, 0.456);
  const arenaEaveY = lowRoofY + 2.0;
  addRingWalls(buckets.panel, arenaRing, foundY, arenaEaveY, buffMasonry, 5, 3);
  addPitchedRoof(buckets.roof, arenaRing, arenaEaveY, 3.8, arenaRoofTerracotta);

  // Central taller multi-purpose gymnasium grey clerestory box rising behind south wing (seated cleanly inside shell)
  const gymRing = orientedRectRing(-430.0, 526.0, 32.0, 30.0, 0.456);
  const gymTopY = lowRoofY + 3.8;
  addRingWalls(buckets.siding, gymRing, foundY, gymTopY, greyClerestory, 4, 3);
  addFlatCap(buckets.roof, gymRing, gymTopY, roofCol);
  addRoofCoping(buckets.trim, gymRing, gymTopY, 0.28, 0.24, darkCanopy);

  // Dark charcoal cantilevered main entrance canopy facing north drop-off circle (6eySewBZQDrMjYH7Qe31lA 2025-05)
  const canE = -418.0, canN = 562.0;
  const canY = terrain.heightAt(canE, canN);
  buckets.trim.box(canE, canY + 3.8, -canN, 16.0, 0.55, 5.2, 0.456, darkCanopy, 4, 1);
  for (const u of [-6.5, 0, 6.5]) {
    const pe = canE + u * Math.cos(0.456), pn = canN + u * Math.sin(0.456);
    buckets.trim.prism(pe, pn, canY - 0.2, canY + 3.8, 0.16, 0.16, 8, darkCanopy);
  }
}

// ---------- 10. Feridun Hamdullahpur Field House (w692358718) & Press Box (w726382521) ----------

function buildFieldHouse(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.6;
  const roofY = baseY + 15.2; // Monumental 15.2 m indoor turf hall (Fvl4rpgjd_BHWvl7fcKFrA, soLJV8fqElroGwKdP-AmLA 2025-05)

  const champRibbed = new THREE.Color(0xbdb7aa);
  const polyClerestory = new THREE.Color(0x9ec0b4); // continuous translucent pale-green upper clerestory band
  const obsGlass = new THREE.Color(0x364a56);
  const roofCol = new THREE.Color(0xc4c6c8);
  const trimCol = new THREE.Color(0x7c8084);
  const warriorGold = new THREE.Color(0xdca91e);
  const warriorBlack = new THREE.Color(0x22262a);

  // Main vertical-ribbed light grey-beige metal/precast panels
  addRingWalls(buckets.siding, ccw, foundY, roofY - 3.3, champRibbed, 2.2, 4.0);
  // Continuous translucent pale-greenish-white polycarbonate clerestory band near top
  addRingWalls(buckets.panel, ccw, roofY - 3.3, roofY - 0.35, polyClerestory, 3.0, 2.0);
  addRingWalls(buckets.trim, ccw, roofY - 0.35, roofY + 0.15, trimCol, 4, 1);
  addFlatCap(buckets.roof, ccw, roofY, roofCol);

  // Facade details matched to Street View:
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 15.0) continue;
    const ny = -dx / len; // outward normal N component
    if (ny > 0.6) {
      // North facade facing Field 7: horizontal dark observation ribbon window (soLJV8fqElroGwKdP-AmLA 2025-05)
      edgeBand(buckets.glass, a, ptB, baseY + 4.4, baseY + 6.9, 0.10, obsGlass);
      edgeBand(buckets.trim, a, ptB, baseY + 4.3, baseY + 4.45, 0.15, trimCol);
      edgeBand(buckets.trim, a, ptB, baseY + 6.85, baseY + 7.0, 0.15, trimCol);
    } else if (ny < -0.6) {
      // South facade overlooking Warrior Field: Waterloo Warriors gold & black accent mural near SE end (Fvl4rpgjd_BHWvl7fcKFrA)
      edgeBox(buckets.panel, a, ptB, len * 0.72, baseY, baseY + 5.6, 22.0, 0.14, warriorGold);
      edgeBox(buckets.trim, a, ptB, len * 0.72, baseY + 0.6, baseY + 5.0, 10.0, 0.18, warriorBlack);
    }
  }
}

function buildPressBox(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.0;
  const roofY = baseY + 6.8; // Elevated press box over grandstand (Fvl4rpgjd_BHWvl7fcKFrA 2025-05)

  const blackWall = new THREE.Color(0x24282c);
  const goldBand = new THREE.Color(0xdca91e);
  const glassCol = new THREE.Color(0x3a5262);

  addRingWalls(buckets.trim, ccw, foundY, roofY, blackWall, 3, 3);
  addFlatCap(buckets.roof, ccw, roofY, new THREE.Color(0x4a4e52));
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    edgeBand(buckets.panel, a, ptB, baseY + 3.4, baseY + 4.1, 0.08, goldBand);
    edgeBand(buckets.glass, a, ptB, baseY + 4.2, baseY + 6.1, 0.08, glassCol);
  }
}

// ---------- 11. Unmapped Structures: Solar Carports, OpenText Deck, Laurel Creek Footbridge, Roundabout Art ----------

function buildUnmappedStructures(buckets: EastBuckets, terrain: Terrain): void {
  // 1. Twin photovoltaic solar carport arrays in lot w302977200 (satellite 02_center_cif_fields 2026)
  const pvBlue = new THREE.Color(0x284364);
  const pvFrame = new THREE.Color(0xb8c0c6);
  const steelPier = new THREE.Color(0x7c848a);
  for (const sc of SOLAR_CARPORTS) {
    const c = Math.cos(sc.yaw), s = Math.sin(sc.yaw);
    const toEN = (u: number, v: number): Vec2 => [sc.ce + u * c - v * s, sc.cn + u * s + v * c];
    const baseY = terrain.heightAt(sc.ce, sc.cn);
    const lowY = baseY + 3.7;
    const highY = baseY + 4.9; // gentle south-facing solar tilt

    // Steel H-frame support columns (2 rows along length, spaced every ~10 m)
    const nBays = Math.max(4, Math.round(sc.lenU / 10.0));
    for (let k = 0; k <= nBays; k++) {
      const u = -sc.lenU * 0.5 + 2.0 + (k / nBays) * (sc.lenU - 4.0);
      const [pe, pn] = toEN(u, 0);
      const gy = terrain.heightAt(pe, pn) - 0.25;
      buckets.trim.box(pe, (gy + lowY + 0.5) * 0.5, -pn, 0.36, lowY + 0.5 - gy, 0.36, sc.yaw, steelPier);
      // Cross-rafter supporting tilted solar deck
      const [sE, sN] = toEN(u, -sc.widV * 0.48);
      const [nE, nN] = toEN(u, sc.widV * 0.48);
      addBeam3D(buckets.trim, [sE, lowY - 0.12, -sN], [nE, highY - 0.12, -nN], 0.24, 0.28, steelPier);
    }

    // Tilted photovoltaic panel deck (top solar blue + silver underside soffit + bright silver grid lines)
    const pSW = toEN(-sc.lenU * 0.5, -sc.widV * 0.5);
    const pSE = toEN(sc.lenU * 0.5, -sc.widV * 0.5);
    const pNE = toEN(sc.lenU * 0.5, sc.widV * 0.5);
    const pNW = toEN(-sc.lenU * 0.5, sc.widV * 0.5);
    buckets.glass.quad(
      [pSW[0], lowY, -pSW[1]], [pSE[0], lowY, -pSE[1]],
      [pNE[0], highY, -pNE[1]], [pNW[0], highY, -pNW[1]],
      pvBlue, 12, 4,
    );
    // Underside soffit (facing downward so visible from below!)
    buckets.panel.quad(
      [pSW[0], lowY - 0.08, -pSW[1]], [pNW[0], highY - 0.08, -pNW[1]],
      [pNE[0], highY - 0.08, -pNE[1]], [pSE[0], lowY - 0.08, -pSE[1]],
      pvFrame, 6, 2,
    );
    // Silver perimeter edge beams
    addBeam3D(buckets.trim, [pSW[0], lowY, -pSW[1]], [pSE[0], lowY, -pSE[1]], 0.24, 0.22, pvFrame);
    addBeam3D(buckets.trim, [pNW[0], highY, -pNW[1]], [pNE[0], highY, -pNE[1]], 0.24, 0.22, pvFrame);
  }

  // 2. OpenText 2-level precast concrete parking deck (xFXqq0_kc0YA9OtWvI0jdA 2025-05 + satellite 2026)
  {
    const d = OPENTEXT_PARKING_DECK;
    const deckRing = orientedRectRing(d.ce, d.cn, d.lenU, d.widV, d.yaw);
    const dRange = ringTerrainRange(deckRing, terrain);
    const deckY = dRange.maxY + d.deckH;
    const deckFoundY = dRange.minY - 2.6;
    const precastCol = new THREE.Color(0xd5cec0);
    const deckTopCol = new THREE.Color(0xc8c0b2);
    const darkInterior = new THREE.Color(0x52575e);

    // Shadowed recessed open lower-level core founded deep below terrain (zero floating gap!)
    const innerCore = offsetRing(deckRing, -2.2);
    addRingWalls(buckets.trim, innerCore, deckFoundY, deckY - 0.3, darkInterior, 6, 3);
    // Upper concrete deck slab + parapet wall
    addRingWalls(buckets.panel, deckRing, deckY - 0.55, deckY + 1.15, precastCol, 6, 2);
    addFlatCap(buckets.roof, deckRing, deckY, deckTopCol);
    addRoofCoping(buckets.trim, deckRing, deckY + 1.15, 0.35, 0.22, new THREE.Color(0xe0dad0));

    // Perimeter concrete support columns grounded individually into terrain below every column!
    for (let i = 0; i < deckRing.length; i++) {
      const a = deckRing[i], ptB = deckRing[(i + 1) % deckRing.length];
      const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
      const nCols = Math.max(3, Math.round(len / 8.5));
      for (let k = 0; k <= nCols; k++) {
        const f = k / nCols;
        const pe = a[0] + (ptB[0] - a[0]) * f, pn = a[1] + (ptB[1] - a[1]) * f;
        const colBot = terrain.heightAt(pe, pn) - 2.2;
        buckets.panel.box(pe, (colBot + deckY) * 0.5, -pn, 0.55, deckY - colBot, 0.55, d.yaw, precastCol);
      }
    }
    // Small roofed stair tower on SW deck face
    const stRing = orientedRectRing(-718.0, 748.0, 9.0, 7.0, d.yaw);
    addRingWalls(buckets.panel, stRing, deckY - 0.1, deckY + 3.4, precastCol, 4, 2);
    addFlatCap(buckets.roof, stRing, deckY + 3.4, new THREE.Color(0x888c90));
  }

  // 3. Laurel Creek Wooden Pedestrian Footbridge north of Columbia Lake (world.json bridge=true footway)
  {
    const fb = LAUREL_CREEK_FOOTBRIDGE;
    const dx = fb.b[0] - fb.a[0], dn = fb.b[1] - fb.a[1];
    const len = Math.hypot(dx, dn);
    const ux = dx / len, un = dn / len;
    const nx = -un, nn = ux;
    const hw = fb.width * 0.5;
    // Sample all 4 corner terrain heights at both ends so the deck clears the uphill approach cleanly
    const maxEndY = Math.max(
      terrain.heightAt(fb.a[0] - nx * hw, fb.a[1] - nn * hw),
      terrain.heightAt(fb.a[0] + nx * hw, fb.a[1] + nn * hw),
      terrain.heightAt(fb.b[0] - nx * hw, fb.b[1] - nn * hw),
      terrain.heightAt(fb.b[0] + nx * hw, fb.b[1] + nn * hw),
    );
    const deckY = maxEndY + 0.24;
    const woodDeck = new THREE.Color(0x9a7d5c);
    const woodRail = new THREE.Color(0x7c6144);
    const ce = (fb.a[0] + fb.b[0]) * 0.5, cn = (fb.a[1] + fb.b[1]) * 0.5;
    const yaw = Math.atan2(dn, dx);

    // Timber deck slab + concrete abutments recessed strictly below deck planks
    buckets.siding.box(ce, deckY - 0.11, -cn, len + 0.2, 0.22, fb.width, yaw, woodDeck, 2, 2);
    buckets.panel.box(fb.a[0], deckY - 0.85, -fb.a[1], 0.65, 1.2, fb.width + 0.12, yaw, new THREE.Color(0xb8b5ae));
    buckets.panel.box(fb.b[0], deckY - 0.85, -fb.b[1], 0.65, 1.2, fb.width + 0.12, yaw, new THREE.Color(0xb8b5ae));

    // Per-corner terrain-matched timber approach ramps at both ends (zero clipping or diagonal artifacts)
    for (const [endPt, dirSign] of [[fb.a, -1], [fb.b, 1]] as [Vec2, number][]) {
      const rLen = 1.8;
      const inE = endPt[0] + ux * dirSign * 0.08, inN = endPt[1] + un * dirSign * 0.08;
      const outE = endPt[0] + ux * dirSign * rLen, outN = endPt[1] + un * dirSign * rLen;
      const oL: Vec2 = [outE - nx * hw, outN - nn * hw];
      const oR: Vec2 = [outE + nx * hw, outN + nn * hw];
      const yOL = terrain.heightAt(oL[0], oL[1]) + 0.05;
      const yOR = terrain.heightAt(oR[0], oR[1]) + 0.05;
      const q0: [number, number, number] = [inE - nx * hw, deckY + 0.005, -(inN - nn * hw)];
      const q1: [number, number, number] = [inE + nx * hw, deckY + 0.005, -(inN + nn * hw)];
      const q2: [number, number, number] = [oR[0], yOR, -oR[1]];
      const q3: [number, number, number] = [oL[0], yOL, -oL[1]];
      if (dirSign < 0) buckets.siding.quad(q0, q3, q2, q1, woodDeck, 2, 1);
      else buckets.siding.quad(q0, q1, q2, q3, woodDeck, 2, 1);
    }

    // Solid 3D timber side railings & posts on both sides (visible from every angle)
    for (const side of [-1, 1]) {
      const off = side * (fb.width * 0.5 - 0.10);
      const p0: [number, number, number] = [fb.a[0] + nx * off, deckY + 1.05, -(fb.a[1] + nn * off)];
      const p1: [number, number, number] = [fb.b[0] + nx * off, deckY + 1.05, -(fb.b[1] + nn * off)];
      addBeam3D(buckets.trim, p0, p1, 0.12, 0.10, woodRail);
      addBeam3D(buckets.trim, [p0[0], deckY + 0.55, p0[2]], [p1[0], deckY + 0.55, p1[2]], 0.08, 0.08, woodRail);
      for (let k = 0; k <= 4; k++) {
        const f = k / 4;
        const pe = fb.a[0] + dx * f + nx * off, pn = fb.a[1] + dn * f + nn * off;
        buckets.trim.box(pe, deckY + 0.55, -pn, 0.11, 1.15, 0.11, yaw, woodRail);
      }
    }
  }

  // 4. Hagey Blvd & Frank Tompa Dr Roundabout sculptural red-corten marker (clear of twin spruces, wwiFQe8ZNy0WgDFMeio0oA 2025-05)
  {
    const re = -417.5, rn = 755.5;
    const ry = terrain.heightAt(re, rn);
    const cortenRed = new THREE.Color(0x8e3a32);
    buckets.trim.box(re, ry + 1.8, -rn, 0.35, 3.6, 0.35, 0.45, cortenRed);
    buckets.trim.box(re, ry + 3.0, -rn, 2.2, 0.25, 0.25, 0.45, cortenRed);
  }
}

// ---------- 12. Warrior Field Stadium, Beach Volleyball, Field 7, Baseball Diamond & Soccer Pitches ----------

function buildSportsFacilities(buckets: EastBuckets, terrain: Terrain): void {
  const chalkCol = new THREE.Color(0xf2f0e8);
  const goalYellow = new THREE.Color(0xe6b81c);
  const goalWhite = new THREE.Color(0xeef0f2);
  const fenceBlack = new THREE.Color(0x282d32);
  const poleCol = new THREE.Color(0x9ea4aa);
  const lampHeadCol = new THREE.Color(0xe6e8ec);
  const bleacherCol = new THREE.Color(0xc4c8cc);

  // --- A. Warrior Field Artificial Turf Stadium (satellite 02_center_cif_fields + May 2025 SV) ---
  {
    const wf = WARRIOR_FIELD;
    const c = Math.cos(wf.yaw), s = Math.sin(wf.yaw);
    const toEN = (u: number, v: number): Vec2 => [wf.ce + u * c - v * s, wf.cn + u * s + v * c];

    // Dark charcoal perimeter track/apron border
    addDrapedRectGrid(buckets.asphalt, wf.ce, wf.cn, wf.turfLen + 11.0, wf.turfWid + 10.0, wf.yaw, 0.08, new THREE.Color(0x464b50), terrain, 3.2);

    // Alternating mowed artificial turf bands (10 bands along playing field)
    const playLen = wf.turfLen - wf.endZoneDepth * 2;
    const nStripes = 10;
    const stripeW = playLen / nStripes;
    const turfA = new THREE.Color(0x2f6d46);
    const turfB = new THREE.Color(0x36794f);
    for (let i = 0; i < nStripes; i++) {
      const uMid = -playLen * 0.5 + (i + 0.5) * stripeW;
      const [se, sn] = toEN(uMid, 0);
      addDrapedRectGrid(buckets.roof, se, sn, stripeW + 0.05, wf.turfWid, wf.yaw, 0.13, i % 2 === 0 ? turfA : turfB, terrain, 3.0);
    }

    // Black & Waterloo-Gold End Zones (WARRIORS west / WATERLOO east)
    const ezBlack = new THREE.Color(0x22272c);
    const ezGold = new THREE.Color(0xd9a81e);
    for (const side of [-1, 1]) {
      const uEz = side * (playLen * 0.5 + wf.endZoneDepth * 0.5);
      const [ee, en] = toEN(uEz, 0);
      addDrapedRectGrid(buckets.roof, ee, en, wf.endZoneDepth, wf.turfWid, wf.yaw, 0.13, ezBlack, terrain, 3.0);
      // Gold accent stripe inside each end zone
      addDrapedRectGrid(buckets.roof, ee, en, 4.2, wf.turfWid - 10.0, wf.yaw, 0.155, ezGold, terrain, 3.0);
    }

    // Center Waterloo Warrior gold circle logo
    const [midE, midN] = toEN(0, 0);
    addDrapedRectGrid(buckets.roof, midE, midN, 8.5, 8.5, wf.yaw, 0.155, ezGold, terrain, 2.5);

    // Segmented terrain-draped white stadium sidelines, end lines & yard lines (0 below-terrain guaranteed!)
    const hw = wf.turfLen * 0.5, hd = wf.turfWid * 0.5;
    addTerrainLine(buckets.paint, toEN(-hw, -hd), toEN(hw, -hd), 0.35, 0.18, chalkCol, terrain, 2.5);
    addTerrainLine(buckets.paint, toEN(-hw, hd), toEN(hw, hd), 0.35, 0.18, chalkCol, terrain, 2.5);
    addTerrainLine(buckets.paint, toEN(-hw, -hd), toEN(-hw, hd), 0.35, 0.18, chalkCol, terrain, 2.5);
    addTerrainLine(buckets.paint, toEN(hw, -hd), toEN(hw, hd), 0.35, 0.18, chalkCol, terrain, 2.5);
    for (let i = 0; i <= nStripes; i++) {
      const u = -playLen * 0.5 + i * stripeW;
      addTerrainLine(buckets.paint, toEN(u, -hd), toEN(u, hd), 0.24, 0.18, chalkCol, terrain, 2.5);
    }

    // Yellow Canadian-football H-shaped goalposts at both goal lines (doL_DJSHzX2RpYJDMJdcWw 2025-05)
    for (const side of [-1, 1]) {
      const [ge, gn] = toEN(side * (playLen * 0.5), 0);
      const gy = terrain.heightAt(ge, gn);
      buckets.trim.prism(ge, gn, gy - 0.2, gy + 3.1, 0.12, 0.11, 8, goalYellow);
      const [lE, lN] = toEN(side * (playLen * 0.5), -2.85);
      const [rE, rN] = toEN(side * (playLen * 0.5), 2.85);
      addBeam3D(buckets.trim, [lE, gy + 3.05, -lN], [rE, gy + 3.05, -rN], 0.16, 0.16, goalYellow);
      buckets.trim.prism(lE, lN, gy + 3.0, gy + 9.8, 0.09, 0.08, 6, goalYellow);
      buckets.trim.prism(rE, rN, gy + 3.0, gy + 9.8, 0.09, 0.08, 6, goalYellow);
    }

    // North Grandstand Bleachers (8 aluminum tiers grounded with vertical steel support legs!)
    for (let tier = 0; tier < 8; tier++) {
      const vOff = hd + 6.5 + tier * 0.85;
      const [be, bn] = toEN(-14.0, vOff);
      const by = terrain.heightAt(be, bn);
      const topY = by + 0.55 + tier * 0.44;
      buckets.panel.box(be, topY, -bn, 42.0, 0.16, 0.72, wf.yaw, bleacherCol, 6, 1);
      for (const along of [-19, -9.5, 0, 9.5, 19]) {
        const [le, ln] = toEN(-14.0 + along, vOff);
        const gY = terrain.heightAt(le, ln) - 0.25;
        buckets.trim.box(le, (gY + topY) * 0.5, -ln, 0.14, topY - gY, 0.14, wf.yaw, fenceBlack);
      }
    }

    // 6 tall tapered steel stadium floodlight towers (3 south berm + 3 north side, Fvl4rpgjd_BHWvl7fcKFrA 2025-05)
    for (const [uPole, vPole] of [
      [-42, -hd - 9.5], [0, -hd - 9.5], [42, -hd - 9.5],
      [-48, hd + 11.5], [8, hd + 13.5], [48, hd + 11.5],
    ] as [number, number][]) {
      const [pe, pn] = toEN(uPole, vPole);
      const py = terrain.heightAt(pe, pn);
      buckets.trim.prism(pe, pn, py - 0.5, py + 21.5, 0.26, 0.14, 8, poleCol);
      buckets.panel.box(pe, py + 21.2, -pn, 3.4, 0.85, 0.42, wf.yaw, lampHeadCol, 2, 1);
      buckets.panel.box(pe, py + 22.2, -pn, 3.0, 0.65, 0.38, wf.yaw, lampHeadCol, 2, 1);
    }

    // Black stadium scoreboard + 3 flagpoles at SW corner (CctoXid33_E42h-7PCtVmg 2025-05)
    {
      const [sbE, sbN] = toEN(-hw - 8.0, hd + 4.0);
      const sbY = terrain.heightAt(sbE, sbN);
      buckets.trim.prism(sbE - 2.2 * c, sbN - 2.2 * s, sbY - 0.3, sbY + 6.8, 0.16, 0.16, 6, fenceBlack);
      buckets.trim.prism(sbE + 2.2 * c, sbN + 2.2 * s, sbY - 0.3, sbY + 6.8, 0.16, 0.16, 6, fenceBlack);
      buckets.trim.box(sbE, sbY + 5.4, -sbN, 6.2, 2.8, 0.35, wf.yaw, fenceBlack);
      buckets.panel.box(sbE, sbY + 6.5, -sbN, 6.0, 0.45, 0.38, wf.yaw, ezGold);
      for (let f = 0; f < 3; f++) {
        const [fe, fn] = toEN(-hw - 12.0, hd - 4.0 + f * 3.8);
        const fy = terrain.heightAt(fe, fn);
        buckets.trim.prism(fe, fn, fy - 0.2, fy + 9.5, 0.08, 0.05, 6, poleCol);
      }
    }

    // Black chain-link perimeter fence along south Columbia St W berm (Fvl4rpgjd_BHWvl7fcKFrA 2025-05)
    const fStart = toEN(-hw - 6.0, -hd - 12.0);
    const fEnd = toEN(hw + 6.0, -hd - 12.0);
    const fSteps = 34;
    for (let k = 0; k <= fSteps; k++) {
      const f = k / fSteps;
      const pe = fStart[0] + (fEnd[0] - fStart[0]) * f;
      const pn = fStart[1] + (fEnd[1] - fStart[1]) * f;
      const py = terrain.heightAt(pe, pn);
      buckets.trim.prism(pe, pn, py - 0.2, py + 1.85, 0.05, 0.05, 5, fenceBlack);
      if (k < fSteps) {
        const f2 = (k + 1) / fSteps;
        const ne = fStart[0] + (fEnd[0] - fStart[0]) * f2;
        const nn = fStart[1] + (fEnd[1] - fStart[1]) * f2;
        const ny = terrain.heightAt(ne, nn);
        addBeam3D(buckets.trim, [pe, py + 1.80, -pn], [ne, ny + 1.80, -nn], 0.06, 0.06, fenceBlack);
        addBeam3D(buckets.trim, [pe, py + 0.90, -pn], [ne, ny + 0.90, -nn], 0.04, 0.04, fenceBlack);
      }
    }
  }

  // --- B. Beach Volleyball Sand Courts west of Field House (satellite 02_center_cif_fields) ---
  {
    const bv = BEACH_VOLLEYBALL;
    const sandCol = new THREE.Color(0xdcb48a);
    addDrapedRectGrid(buckets.roof, bv.ce, bv.cn, bv.lenU, bv.widV, bv.yaw, 0.14, sandCol, terrain, 2.8);
    const c = Math.cos(bv.yaw), s = Math.sin(bv.yaw);
    for (const vOff of [-12.5, 0.0, 12.5]) {
      const aE = bv.ce - 5.2 * c - vOff * s, aN = bv.cn - 5.2 * s + vOff * c;
      const bE = bv.ce + 5.2 * c - vOff * s, bN = bv.cn + 5.2 * s + vOff * c;
      const yA = terrain.heightAt(aE, aN), yB = terrain.heightAt(bE, bN);
      buckets.trim.prism(aE, aN, yA - 0.1, yA + 2.45, 0.06, 0.06, 6, fenceBlack);
      buckets.trim.prism(bE, bN, yB - 0.1, yB + 2.45, 0.06, 0.06, 6, fenceBlack);
      addBeam3D(buckets.paint, [aE, yA + 2.38, -aN], [bE, yB + 2.38, -bN], 0.06, 0.10, chalkCol);
      addBeam3D(buckets.trim, [aE, yA + 1.75, -aN], [bE, yB + 1.75, -bN], 0.04, 0.55, new THREE.Color(0x4a4f55));
    }
  }

  // --- C. Field 7 + 3 Columbia Lake Grass Soccer Pitches ---
  const allPitches = [FIELD_7, ...COLUMBIA_SOCCER_FIELDS];
  for (const pitch of allPitches) {
    const c = Math.cos(pitch.yaw), s = Math.sin(pitch.yaw);
    const toEN = (u: number, v: number): Vec2 => [pitch.ce + u * c - v * s, pitch.cn + u * s + v * c];
    const hw = pitch.lenU * 0.5, hd = pitch.widV * 0.5;
    addTerrainLine(buckets.paint, toEN(-hw, -hd), toEN(hw, -hd), 0.22, 0.15, chalkCol, terrain, 2.8);
    addTerrainLine(buckets.paint, toEN(-hw, hd), toEN(hw, hd), 0.22, 0.15, chalkCol, terrain, 2.8);
    addTerrainLine(buckets.paint, toEN(-hw, -hd), toEN(-hw, hd), 0.22, 0.15, chalkCol, terrain, 2.8);
    addTerrainLine(buckets.paint, toEN(hw, -hd), toEN(hw, hd), 0.22, 0.15, chalkCol, terrain, 2.8);
    addTerrainLine(buckets.paint, toEN(0, -hd), toEN(0, hd), 0.22, 0.15, chalkCol, terrain, 2.8);
    // White aluminum soccer goal frames at each end
    for (const side of [-1, 1]) {
      const gA = toEN(side * hw, -3.4), gB = toEN(side * hw, 3.4);
      const yA = terrain.heightAt(gA[0], gA[1]), yB = terrain.heightAt(gB[0], gB[1]);
      buckets.panel.prism(gA[0], gA[1], yA - 0.1, yA + 2.45, 0.07, 0.07, 6, goalWhite);
      buckets.panel.prism(gB[0], gB[1], yB - 0.1, yB + 2.45, 0.07, 0.07, 6, goalWhite);
      addBeam3D(buckets.panel, [gA[0], yA + 2.42, -gA[1]], [gB[0], yB + 2.42, -gB[1]], 0.12, 0.12, goalWhite);
    }
  }

  // --- D. Columbia Lake Baseball / Softball Diamond (satellite 01_west_lake_opentext) ---
  {
    const bd = COLUMBIA_BASEBALL;
    const clayCol = new THREE.Color(0xcfa882);
    const polarPt = (r: number, dAng: number): Vec2 => {
      const a = bd.yawCenter + dAng;
      return [bd.homeE + r * Math.cos(a), bd.homeN + r * Math.sin(a)];
    };
    // Subdivided clay infield fan (upward +Y CCW winding with midpoint sag check!)
    const rSteps = 7, aSteps = 12;
    for (let ir = 0; ir < rSteps; ir++) {
      const r0 = (ir / rSteps) * bd.infieldR;
      const r1 = ((ir + 1) / rSteps) * bd.infieldR;
      for (let ia = 0; ia < aSteps; ia++) {
        const a0 = -Math.PI * 0.26 + (ia / aSteps) * (Math.PI * 0.52);
        const a1 = -Math.PI * 0.26 + ((ia + 1) / aSteps) * (Math.PI * 0.52);
        const p00 = polarPt(r0, a0), p10 = polarPt(r1, a0), p11 = polarPt(r1, a1), p01 = polarPt(r0, a1);
        let y00 = terrain.heightAt(p00[0], p00[1]) + 0.14;
        let y10 = terrain.heightAt(p10[0], p10[1]) + 0.14;
        let y11 = terrain.heightAt(p11[0], p11[1]) + 0.14;
        let y01 = terrain.heightAt(p01[0], p01[1]) + 0.14;
        const m = polarPt((r0 + r1) * 0.5, (a0 + a1) * 0.5);
        const sag = terrain.heightAt(m[0], m[1]) + 0.14 - (y00 + y10 + y11 + y01) * 0.25;
        if (sag > 0.001) { y00 += sag; y10 += sag; y11 += sag; y01 += sag; }
        buckets.roof.quad(
          [p00[0], y00, -p00[1]], [p10[0], y10, -p10[1]],
          [p11[0], y11, -p11[1]], [p01[0], y01, -p01[1]],
          clayCol,
        );
      }
    }
    // Foul lines (segmented terrain-draped chalk)
    addTerrainLine(buckets.paint, [bd.homeE, bd.homeN], polarPt(56.0, -Math.PI * 0.25), 0.18, 0.18, chalkCol, terrain, 2.5);
    addTerrainLine(buckets.paint, [bd.homeE, bd.homeN], polarPt(56.0, Math.PI * 0.25), 0.18, 0.18, chalkCol, terrain, 2.5);
    // Curved chain-link backstop behind home plate
    const bSegs = 6;
    for (let k = 0; k <= bSegs; k++) {
      const ang = Math.PI - 0.95 + (k / bSegs) * 1.9;
      const [pe, pn] = polarPt(5.2, ang);
      const py = terrain.heightAt(pe, pn);
      buckets.trim.prism(pe, pn, py - 0.15, py + 4.2, 0.06, 0.06, 6, fenceBlack);
      if (k < bSegs) {
        const angN = Math.PI - 0.95 + ((k + 1) / bSegs) * 1.9;
        const [ne, nn] = polarPt(5.2, angN);
        const ny = terrain.heightAt(ne, nn);
        addBeam3D(buckets.trim, [pe, py + 4.15, -pn], [ne, ny + 4.15, -nn], 0.07, 0.07, fenceBlack);
        addBeam3D(buckets.trim, [pe, py + 2.1, -pn], [ne, ny + 2.1, -nn], 0.05, 0.05, fenceBlack);
      }
    }
  }
}

// ---------- 13. Gravel Overflow Lots (Brubacher & CIF North) ----------

function buildGravelLots(
  lots: ParkingLot[],
  buckets: EastBuckets,
  terrain: Terrain,
): void {
  const gravelCol = new THREE.Color(0xc5baa8);
  const borderCol = new THREE.Color(0x9a9488);
  for (const lot of lots) {
    const ring = ensureCCW(lot.footprint);
    addDrapedCap(buckets.asphalt, ring, terrain, terrain.parkingLift, gravelCol, 2.0);
    // Low timber/stone bumper edge along perimeter
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 3.0) continue;
      const ya = terrain.heightAt(a[0], a[1]), yb = terrain.heightAt(b[0], b[1]);
      addBeam3D(buckets.trim, [a[0], ya + terrain.parkingLift + 0.06, -a[1]], [b[0], yb + terrain.parkingLift + 0.06, -b[1]], 0.22, 0.16, borderCol);
    }
  }
}

// ---------- Main District Entrypoint ----------

export function buildColumbiaNorthLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  maxAnisotropy = 8,
): { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string> } {
  const group = new THREE.Group();
  group.name = "columbia-north-landmarks";
  const handledIds = new Set<string>();
  const handledParkingIds = new Set<string>();

  const buckets = makeEastBuckets();
  const bldgMap = new Map<string, Building>();
  for (const b of world.buildings) {
    if (CN_ALL_BLDG_IDS.has(b.id)) {
      bldgMap.set(b.id, b);
      handledIds.add(b.id);
    }
  }

  // Build all 15 bespoke buildings
  const opt = bldgMap.get(CN_IDS.optometry);
  if (opt) buildOptometry(opt, buckets, terrain);

  const bs = bldgMap.get(CN_IDS.brightStarts);
  if (bs) buildBrightStarts(bs, buckets, terrain);

  const sub = bldgMap.get(CN_IDS.ionSubstation);
  if (sub) buildIonSubstation(sub, buckets, terrain);

  const inno = bldgMap.get(CN_IDS.innotech);
  if (inno) buildInnoTech(inno, buckets, terrain);

  const acc = bldgMap.get(CN_IDS.accelerator);
  if (acc) buildAccelerator(acc, buckets, terrain);

  const ot1 = bldgMap.get(CN_IDS.openText1);
  if (ot1) buildOpenTextTower(ot1, 4, true, buckets, terrain);

  const ot2 = bldgMap.get(CN_IDS.openText2);
  if (ot2) buildOpenTextTower(ot2, 5, false, buckets, terrain);

  for (const uid of [CN_IDS.openTextUtilA, CN_IDS.openTextUtilB]) {
    const u = bldgMap.get(uid);
    if (u) buildSmallShed(u, buckets, terrain, true);
  }

  const brub = bldgMap.get(CN_IDS.brubacher);
  if (brub) buildBrubacherHouse(brub, buckets, terrain);

  for (const sid of [CN_IDS.brubacherShedW, CN_IDS.brubacherShedE]) {
    const s = bldgMap.get(sid);
    if (s) buildSmallShed(s, buckets, terrain, false);
  }

  const cif = bldgMap.get(CN_IDS.cif);
  if (cif) buildCIF(cif, buckets, terrain);

  const fh = bldgMap.get(CN_IDS.fieldHouse);
  if (fh) buildFieldHouse(fh, buckets, terrain);

  const pb = bldgMap.get(CN_IDS.pressBox);
  if (pb) buildPressBox(pb, buckets, terrain);

  // Unmapped structures (solar carports, OpenText concrete deck, Laurel Creek footbridge, roundabout marker)
  buildUnmappedStructures(buckets, terrain);

  // Sports facilities (Warrior Field stadium, beach volleyball, Field 7, baseball diamond, soccer pitches)
  buildSportsFacilities(buckets, terrain);

  // Verified OSM & walkway-terminating doorways (skipping small utility sheds, press box & substation)
  const entranceBldgs = [...bldgMap.values()].filter(
    (b) =>
      b.id !== CN_IDS.ionSubstation &&
      b.id !== CN_IDS.pressBox &&
      b.id !== CN_IDS.openTextUtilA &&
      b.id !== CN_IDS.openTextUtilB &&
      b.id !== CN_IDS.brubacherShedW &&
      b.id !== CN_IDS.brubacherShedE,
  );
  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= CN_MIN_E - 20 && e <= CN_MAX_E + 20 && n >= CN_MIN_N - 20 && n <= CN_MAX_N + 20),
  );
  // Add OpenText parking deck as a synthetic building collider for car clearance inside r1946461
  const deckFootprint = orientedRectRing(
    OPENTEXT_PARKING_DECK.ce,
    OPENTEXT_PARKING_DECK.cn,
    OPENTEXT_PARKING_DECK.lenU + 2.0,
    OPENTEXT_PARKING_DECK.widV + 2.0,
    OPENTEXT_PARKING_DECK.yaw,
  );
  const carClearBuildings: Building[] = [
    ...nearBuildings,
    { id: "synthetic-opentext-deck", name: "OpenText Parking Deck", footprint: deckFootprint, height: 4.5, kind: "other" },
  ];

  buildDistrictEntrances(entranceBldgs, world, buckets, terrain, nearBuildings.map((b) => b.footprint));

  // Parking lots (13 paved lots with curbs/stalls/cars + 3 crushed-stone gravel overflow lots)
  const pavedLots: ParkingLot[] = [];
  const gravelLots: ParkingLot[] = [];
  for (const l of parking) {
    if (!CN_ALL_PARKING_IDS.has(l.id)) continue;
    handledParkingIds.add(l.id);
    if (CN_GRAVEL_PARKING_IDS.has(l.id)) gravelLots.push(l);
    else pavedLots.push(l);
  }
  buildEastParkingLots(pavedLots, buckets, pavement, terrain, carClearBuildings, 941023);
  buildGravelLots(gravelLots, buckets, terrain);

  // 280 satellite + Street-View surveyed trees (columbiaNorthTrees.ts)
  const KIND_MAP: TreeKind[] = ["broad", "pine", "spruce"];
  const surveyedTrees: SurveyedTree[] = CN_SAT_TREES.map(([e, n, k, h]) => ({
    e,
    n,
    kind: KIND_MAP[k] ?? "broad",
    h,
    note: "Google Maps satellite 2026 / Street View 2025",
  }));
  const allLots = [...pavedLots, ...gravelLots];
  buildSurveyedTrees(surveyedTrees, buckets, pavement, terrain, carClearBuildings, allLots, 942100);

  finalizeEastBuckets(buckets, group, "columbia-north", maxAnisotropy);

  // District instanced lawn grass — strictly inside Columbia North, clear of all sports surfaces & playgrounds
  const wfExclude = orientedRectRing(WARRIOR_FIELD.ce, WARRIOR_FIELD.cn, WARRIOR_FIELD.turfLen + 13.0, WARRIOR_FIELD.turfWid + 12.0, WARRIOR_FIELD.yaw);
  const bvExclude = orientedRectRing(BEACH_VOLLEYBALL.ce, BEACH_VOLLEYBALL.cn, BEACH_VOLLEYBALL.lenU + 2.5, BEACH_VOLLEYBALL.widV + 2.5, BEACH_VOLLEYBALL.yaw);
  const pgExclude = orientedRectRing(-116.5, 738.0, 17.5, 21.5, 0.456);
  const patioExclude = orientedRectRing(-823.0, 685.0, 26.0, 11.0, -0.62);

  const fields = columbiaFields();
  const grass = buildDistrictGrass(
    "columbia-north-lawn-grass",
    CN_MIN_E, CN_MAX_E, CN_MIN_N, CN_MAX_N,
    1.65, 943107, world, carClearBuildings, allLots, pavement, terrain,
    (e, n) => {
      if (!isInColumbiaNorth(e, n, 4.5)) return true;
      if (pointInRing(e, n, wfExclude)) return true;
      if (pointInRing(e, n, bvExclude) || fields.some(ring => pointInRing(e, n, ring))) return true;
      if (pointInRing(e, n, pgExclude)) return true;
      if (pointInRing(e, n, patioExclude)) return true;
      // Exclude clay baseball infield fan
      if (Math.hypot(e - COLUMBIA_BASEBALL.homeE, n - COLUMBIA_BASEBALL.homeN) < COLUMBIA_BASEBALL.infieldR + 2.0) return true;
      // Exclude paved/gravel paths with slightly generous margin
      if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.55)) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
