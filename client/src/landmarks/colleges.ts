import { site } from "../a05Site";
import { FIELD_LINES, GOALS, inA17 } from "../a17Site";
import { DOCK, dockAt } from "../a13Site";
import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import type { Obstacle } from "../collision";
import { BRIDGE_THICKNESS } from "./footbridge";
import { COLLEGES_SAT_TREES } from "./collegesTrees";
import {
  addDrapedCap,
  addDrapedStripe,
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
 * Minota Hagey Residence and the Laurel Creek green belt round the university colleges:
 *   - Minota Hagey Residence (w43250609): 3-storey earthy-brown brick stepped cluster with horizontal clerestory
 *     ribbon windows, dark vertical corner slots, and SE concrete retaining-wall terrace & railing.
 *   - Ring Rd / Laurel Creek Gazebo (w1584851119 & w1246720473): 1-storey white screened garden gazebo.
 *   - 4 Laurel Creek pedestrian bridges, the V1 Green soccer pitch, park benches and picnic tables,
 *     and the trees and lawn seen from above.
 * The colleges themselves, Health Services and their lots are drawn by a17Core.ts.
 */

const COLLEGES_IDS = {
  minotaHagey: "w43250609",
  gazeboA: "w1584851119",
  gazeboB: "w1246720473",
} as const;

const COLLEGES_BLDG_SET = new Set<string>(Object.values(COLLEGES_IDS));

const COLLEGES_PARKING_IDS = new Set<string>([
  "w156032529",  // Minota Hagey Residence Lot N
]);

/** Colleges district boundary polygon (CCW) matching Westmount Rd N, University Ave W, Ring Rd W & V1 Green ravine. */
const COLLEGES_BOUNDARY: Vec2[] = [
  [-525, -165],
  [-460, -210],
  [-370, -320],
  [-310, -420],
  [-190, -518],
  [  -5, -638],
  [ 125, -685],
  [ 195, -488],
  [ 105, -460],
  [  45, -448],
  [ -18, -385],
  [ -60, -295],
  [ -76, -165],
  [-105,  -45],
  [-140,   45],
  [-240,   78],
  [-360,  118],
  [-425,  105],
  [-485,   50],
  [-520,  -30],
  [-535, -110],
];

const COLLEGES_BOUNDARY_OUTER: Vec2[] = offsetRing(COLLEGES_BOUNDARY, 26);

export function isInColleges(e: number, n: number, margin = 0): boolean {
  if (e < -565 || e > 225 || n < -715 || n > 148) return false;
  if (margin < 0) return pointInRing(e, n, COLLEGES_BOUNDARY_OUTER);
  return pointInRing(e, n, COLLEGES_BOUNDARY);
}

// ---------- Street-View & Satellite Verified Feature Tables ----------

/**
 * 4 signature UW Laurel Creek pedestrian bridges in the Colleges district:
 * interlocking grey paver decks, outward-splayed galvanized steel stanchions, 5 stainless horizontal rails,
 * and angled cedar timber cap rails (panos KgTAv9Brlx9mq8ggC0rktA, N5etluKF_3FdZhQWdn8ECA, 3hul-1nDAIbH0LMRHNLfSQ 2014-09).
 */
interface LaurelBridgeSpec {
  a: Vec2;
  b: Vec2;
  width: number;
  note: string;
}

const LAUREL_CREEK_BRIDGES: LaurelBridgeSpec[] = [
  {
    a: [-184.61, 39.76],
    b: [-189.71, 51.26],
    width: 3.1,
    note: "Strauss Lake / Health Services East footbridge (path[66], pano KgTAv9Brlx9mq8ggC0rktA 2014-09)",
  },
  {
    a: [-141.70, -30.66],
    b: [-130.83, -28.51],
    width: 3.4,
    note: "Health Services / Needles Hall cycle-footbridge (path[146], pano N5etluKF_3FdZhQWdn8ECA 2014-09)",
  },
  {
    a: [-122.98, -242.46],
    b: [-113.14, -243.94],
    width: 3.1,
    note: "St. Jerome's / EV3 Laurel Creek footbridge (path[478], pano 3hul-1nDAIbH0LMRHNLfSQ 2014-09)",
  },
  {
    a: [-32.91, -520.88],
    b: [-26.59, -517.29],
    width: 2.8,
    note: "Conrad Grebel / Minota Hagey Laurel Creek footbridge (path[289], satellite 04_east_mhr_creek 2026)",
  },
];

/** Wooden park benches on concrete pads & wooden picnic tables along Laurel Creek green belt (panos XiuXF1UUY7qnVTDWPMiFAw 2025-05, N5etluKF_3FdZhQWdn8ECA 2014-09). */
const LAUREL_BENCHES: { e: number; n: number; yaw: number; note: string }[] = [
  { e: -80.0,  n: -252.0, yaw: 1.48, note: "Ring Rd west lawn bench facing Laurel Creek (XiuXF1UUY7qnVTDWPMiFAw 2025-05)" },
  { e: -102.0, n: -215.0, yaw: 1.55, note: "Laurel Creek east bank bench (XiuXF1UUY7qnVTDWPMiFAw 2025-05)" },
  // Those at the colleges (A17) stand with the other seats there, in a17Site.ts
  { e:  22.0,  n: -485.0, yaw: -0.60, note: "Minota Hagey north lawn bench (satellite 2026)" },
];

const LAUREL_PICNIC_TABLES: { e: number; n: number; yaw: number; note: string }[] = [
  { e: -95.0,  n: -268.0, yaw: 0.35, note: "Laurel Creek east lawn picnic table S (XiuXF1UUY7qnVTDWPMiFAw 2025-05)" },
  { e: -108.0, n: -258.0, yaw: -0.20, note: "Laurel Creek east lawn picnic table N (XiuXF1UUY7qnVTDWPMiFAw 2025-05)" },
];

// ---------- Local Helpers ----------

export function distPointToSeg2(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 1e-6 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const ex = px - (ax + t * dx), ey = py - (ay + t * dy);
  return ex * ex + ey * ey;
}

/** Add a continuous sloped 3D beam from world-data (e0,n0,y0) to (e1,n1,y1) of rectangular cross-section w x h. */
function addSlopedBeam(
  acc: Accum,
  e0: number, y0: number, n0: number,
  e1: number, y1: number, n1: number,
  w: number,
  h: number,
  col: THREE.Color,
): void {
  const ax = e0, ay = y0, az = -n0;
  const bx = e1, by = y1, bz = -n1;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  const tx = dx / len, ty = dy / len, tz = dz / len;
  // Side vector perpendicular to tangent and world +Y
  let sx = -tz, sz = tx;
  const sl = Math.hypot(sx, sz);
  if (sl < 1e-4) { sx = 1; sz = 0; } else { sx /= sl; sz /= sl; }
  // Up vector = side x tangent (orthonormal)
  const ux = -sz * ty;
  const uy = sz * tx - sx * tz;
  const uz = sx * ty;
  const hw = w * 0.5, hh = h * 0.5;
  const p = (ox: number, oy: number, oz: number, sw: number, uh: number): [number, number, number] => [
    ox + sx * sw + ux * uh,
    oy + uy * uh,
    oz + sz * sw + uz * uh,
  ];
  const a00 = p(ax, ay, az, -hw, -hh), a10 = p(ax, ay, az, hw, -hh);
  const a11 = p(ax, ay, az, hw, hh), a01 = p(ax, ay, az, -hw, hh);
  const b00 = p(bx, by, bz, -hw, -hh), b10 = p(bx, by, bz, hw, -hh);
  const b11 = p(bx, by, bz, hw, hh), b01 = p(bx, by, bz, -hw, hh);
  // Top, bottom, right, left, start cap, end cap
  acc.quad(a01, a11, b11, b01, col, 1, len);
  acc.quad(b00, b10, a10, a00, col, 1, len);
  acc.quad(a10, b10, b11, a11, col, len, 1);
  acc.quad(b00, a00, a01, b01, col, len, 1);
  acc.quad(a10, a00, a01, a11, col);
  acc.quad(b00, b10, b11, b01, col);
}

/** Add a clean ribbon or punched window pattern across one wall edge [a->b] between floor levels. */
function addEdgeWindows(
  buckets: EastBuckets,
  a: Vec2,
  b: Vec2,
  baseY: number,
  floors: number,
  floorH: number,
  style: "punched" | "ribbon" | "verticalStrips" | "clerestory" | "tallDark" | "modernBand",
  glassCol: THREE.Color,
  frameCol: THREE.Color,
  bandCol?: THREE.Color,
  startFloor = 0,
  bayTarget = 3.2,
): void {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 2.2) return;
  const nx = dy / len, ny = -dx / len;

  for (let f = startFloor; f < floors; f++) {
    const fy = baseY + f * floorH;
    if (style === "ribbon") {
      const wY0 = fy + floorH * 0.42;
      const wY1 = fy + floorH * 0.78;
      const m = Math.min(0.12, 0.55 / len);
      addWallBand(buckets.trim, a, b, m, 1 - m, wY0 - 0.08, wY1 + 0.08, 0.04, frameCol);
      addWallBand(buckets.glass, a, b, m + 0.01, 1 - m - 0.01, wY0, wY1, 0.08, glassCol, 2.2, 1.5);
      if (bandCol) {
        addWallBand(buckets.panel, a, b, 0.005, 0.995, fy, fy + 0.34, 0.03, bandCol);
      }
    } else if (style === "clerestory") {
      // Minota Hagey horizontal clerestory ribbon tucked tightly under each floor/roof slab
      const wY0 = fy + floorH * 0.62;
      const wY1 = fy + floorH * 0.88;
      const m = Math.min(0.14, 0.45 / len);
      addWallBand(buckets.trim, a, b, m, 1 - m, wY0 - 0.06, wY1 + 0.06, 0.04, frameCol);
      addWallBand(buckets.glass, a, b, m + 0.015, 1 - m - 0.015, wY0, wY1, 0.075, glassCol, 1.8, 1.0);
    } else if (style === "modernBand") {
      // St. Jerome's new residence: dark charcoal continuous horizontal band with bright punched glass panes
      const bY0 = fy + floorH * 0.24;
      const bY1 = fy + floorH * 0.80;
      addWallBand(buckets.panel, a, b, 0.005, 0.995, bY0, bY1, 0.04, bandCol ?? frameCol, 6, 3);
      const count = Math.max(1, Math.floor((len - 1.0) / bayTarget));
      for (let k = 0; k < count; k++) {
        const tc = (k + 0.5) / count;
        const halfT = Math.min(0.32 / count, 0.72 / len);
        addWallBand(buckets.glass, a, b, tc - halfT, tc + halfT, bY0 + 0.08, bY1 - 0.08, 0.08, glassCol, 1.8, 1.8);
      }
    } else if (style === "verticalStrips") {
      // Conrad Grebel east wing / Renison east wing: continuous vertical white panels with punched windows
      const count = Math.max(1, Math.floor((len - 1.4) / bayTarget));
      for (let k = 0; k < count; k++) {
        const tc = (k + 0.5) / count;
        const halfT = Math.min(0.28 / count, 0.72 / len);
        if (f === startFloor && bandCol) {
          addWallBand(buckets.panel, a, b, tc - halfT * 1.15, tc + halfT * 1.15, baseY, baseY + floors * floorH, 0.035, bandCol, 3, 4);
        }
        const wY0 = fy + floorH * 0.28;
        const wY1 = fy + floorH * 0.80;
        addWallBand(buckets.glass, a, b, tc - halfT * 0.82, tc + halfT * 0.82, wY0, wY1, 0.075, glassCol, 1.6, 1.6);
      }
    } else if (style === "tallDark") {
      // Conrad Grebel curved SW limestone pavilion: tall narrow dark punched vertical windows + precast band lines
      const count = Math.max(1, Math.floor((len - 0.8) / 2.9));
      if (bandCol) {
        addWallBand(buckets.trim, a, b, 0, 1, fy - 0.05, fy + 0.05, 0.04, bandCol);
      }
      for (let k = 0; k < count; k++) {
        const tc = (k + 0.5) / count;
        const halfT = Math.min(0.24 / count, 0.55 / len);
        const wY0 = fy + floorH * 0.20;
        const wY1 = fy + floorH * 0.84;
        addWallBand(buckets.trim, a, b, tc - halfT - 0.06 / len, tc + halfT + 0.06 / len, wY0 - 0.06, wY1 + 0.06, 0.04, frameCol);
        addWallBand(buckets.glass, a, b, tc - halfT, tc + halfT, wY0, wY1, 0.08, glassCol, 1.2, 2.0);
      }
    } else {
      // Standard crisp punched windows
      const count = Math.max(1, Math.floor((len - 1.2) / bayTarget));
      for (let k = 0; k < count; k++) {
        const tc = (k + 0.5) / count;
        const halfT = Math.min(0.30 / count, 0.78 / len);
        const wY0 = fy + floorH * 0.30;
        const wY1 = fy + floorH * 0.78;
        addWallBand(buckets.trim, a, b, tc - halfT - 0.07 / len, tc + halfT + 0.07 / len, wY0 - 0.08, wY1 + 0.08, 0.04, frameCol);
        addWallBand(buckets.glass, a, b, tc - halfT, tc + halfT, wY0, wY1, 0.08, glassCol, 1.8, 1.6);
        // Subtle projecting sill
        const we = a[0] + dx * tc + nx * 0.06;
        const wn = a[1] + dy * tc + ny * 0.06;
        addWallBox(buckets.trim, we, wn, nx, ny, wY0 - 0.11, wY0 - 0.03, halfT * 2 * len + 0.16, 0.14, frameCol);
      }
    }
  }
}

/** Add a flat-topped stepped building mass over an arbitrary ring with per-edge callback for styling. */
function buildCustomMass(
  ring: Vec2[],
  _baseY: number,
  foundY: number,
  roofY: number,
  wallAcc: Accum,
  wallCol: THREE.Color,
  roofCol: THREE.Color,
  copingCol: THREE.Color,
  buckets: EastBuckets,
  onEdge?: (a: Vec2, b: Vec2, nx: number, ny: number, len: number, idx: number) => void,
  copingH = 0.42,
): void {
  const ccw = ensureCCW(ring);
  addRingWalls(wallAcc, ccw, foundY, roofY, wallCol, 4.0, 3.6);
  addFlatCap(buckets.roof, ccw, roofY, roofCol);
  if (copingH > 0.01) {
    addRoofCoping(buckets.trim, ccw, roofY, copingH, 0.32, copingCol);
  }
  if (onEdge) {
    for (let i = 0; i < ccw.length; i++) {
      const a = ccw[i], b = ccw[(i + 1) % ccw.length];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 0.25) continue;
      onEdge(a, b, dy / len, -dx / len, len, i);
    }
  }
}

/**
 * 7. Minota Hagey Residence (w43250609)
 * Verified from July 2019 (zizdqaP6prWpZUPaPEN3FA) and May 2025 (7LekxKVTOD7RTdG-erR7ew).
 */
function buildMinotaHagey(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const { minY, medY, maxY } = ringTerrainRange(ring, terrain);
  const baseY = medY + 0.4;
  const floors = 3;
  const floorH = 3.45;
  const roofY = Math.max(maxY + 9.4, baseY + floors * floorH);
  const earthyBrick = new THREE.Color(0x9f765f);
  const darkTrim = new THREE.Color(0x3a3b3e);
  const glassCol = new THREE.Color(0x6c8896);
  const roofCol = new THREE.Color(0x6e7175);
  // The loading dock with its terrace in front of the south-east wall is built with the grounds of A13
  buildCustomMass(ring, baseY, minY - 2.4, roofY, buckets.brick, earthyBrick, roofCol, darkTrim, buckets, (a, b2, _nx, _ny, len) => {
    if (len < 2.2) return;
    const locY = Math.max(terrain.heightAt(a[0], a[1]), terrain.heightAt(b2[0], b2[1])) + 0.08;
    const availH = roofY - locY;
    const fCount = Math.max(1, Math.min(3, Math.floor(availH / 3.1)));
    // Signature 1969 UW horizontal clerestory ribbon windows tucked directly below floor/roof slabs
    // The lowest row stops at the dock's terrace, so no window stands behind it
    const along = (s: number): [number, number] => { const [e, n] = site(...dockAt(s, 0)), u = (b2[0] - a[0]) / len, v = (b2[1] - a[1]) / len; return [(e - a[0]) * u + (n - a[1]) * v, Math.abs((e - a[0]) * v - (n - a[1]) * u)]; };
    const [p, q] = [along(DOCK.from), along(DOCK.to)], from = Math.max(0, Math.min(p[0], q[0])), to = Math.min(len, Math.max(p[0], q[0])), docked = p[1] < 0.6 && q[1] < 0.6 && to - from > 2;
    addEdgeWindows(buckets, a, b2, locY, fCount, availH / fCount, "clerestory", glassCol, darkTrim, undefined, docked ? 1 : 0, 3.2);
    if (docked) {
      const spot = (s: number): Vec2 => [a[0] + (b2[0] - a[0]) * s / len, a[1] + (b2[1] - a[1]) * s / len];
      for (const [s0, s1] of [[0, from], [to, len]]) addEdgeWindows(buckets, spot(s0), spot(s1), locY, 1, availH / fCount, "clerestory", glassCol, darkTrim, undefined, 0, 3.2);
    }
    // Narrow vertical recessed dark-framed corner window slots on short bay walls (zizdqaP6prWpZUPaPEN3FA)
    if (len >= 2.2 && len <= 4.8) {
      addWallBand(buckets.trim, a, b2, 0.25, 0.75, locY + 0.2, roofY - 0.35, 0.04, darkTrim);
      addWallBand(buckets.glass, a, b2, 0.30, 0.70, locY + 0.35, roofY - 0.5, 0.075, glassCol, 1.4, 2.6);
    }
  }, 0.36);
}

/**
 * 9. Ring Rd / Laurel Creek Garden Gazebo (w1584851119 & w1246720473)
 * Verified from June 2023 Street View (CAoSFkNJSE0wb2dLRUlDQWdJRHhxN21OTmc.).
 */
function buildLaurelGazebo(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const [ce, cn] = ringCentroid(ring);

  const whiteCol = new THREE.Color(0xeceae4);
  const screenCol = new THREE.Color(0x586872);
  const roofCol = new THREE.Color(0x635b54);

  const gzRing = orientedRectRing(ce, cn, 5.4, 5.4, 0.15);
  // It stands at the top of the creek bank, on a concrete base that reaches down to the lowest ground round it
  const { minY, maxY } = ringTerrainRange(offsetRing(gzRing, 0.4), terrain), baseY = maxY - 0.05;
  addRingWalls(buckets.panel, offsetRing(gzRing, 0.12), minY - 0.6, baseY + 0.12, new THREE.Color(0xb3ada1), 3, 2);
  addFlatCap(buckets.panel, offsetRing(gzRing, 0.12), baseY + 0.12, new THREE.Color(0xb3ada1));
  // Lower white solid knee wall + screened glass upper band + corner white posts + pitched hip roof
  addRingWalls(buckets.panel, gzRing, baseY, baseY + 0.95, whiteCol, 3, 2);
  addRingWalls(buckets.glass, offsetRing(gzRing, -0.06), baseY + 0.95, baseY + 2.75, screenCol, 2, 2);
  for (const [pe, pn] of gzRing) {
    buckets.panel.box(pe, baseY + 1.85, -pn, 0.22, 1.85, 0.22, 0.15, whiteCol);
  }
  addPitchedRoof(buckets.roof, gzRing, baseY + 2.75, 1.45, roofCol);
}

// ---------- Bridges, V1 Green Soccer Pitch & Park Furniture ----------

/**
 * Signature UW Laurel Creek pedestrian footbridge:
 * interlocking grey brick-paver deck, concrete abutments, outward-splayed galvanized steel stanchions,
 * 5 horizontal stainless rails (solid 3D beams), and heavy angled cedar timber cap rails.
 */
function buildLaurelCreekBridges(buckets: EastBuckets, terrain: Terrain): Obstacle[] {
  const rails: Obstacle[] = [];
  const paverCol = new THREE.Color(0xbab7b0);
  const concreteCol = new THREE.Color(0xc8c5bd);
  const steelCol = new THREE.Color(0xa6aeb6);
  const cedarCol = new THREE.Color(0xab8e6c);

  for (const br of LAUREL_CREEK_BRIDGES) {
    const [e0, n0] = br.a;
    const [e1, n1] = br.b;
    const dx = e1 - e0, dn = n1 - n0;
    const span = Math.hypot(dx, dn);
    if (span < 1.0) continue;
    const ux = dx / span, un = dn / span;
    const px = -un, pn = ux; // perpendicular
    const halfW = br.width * 0.5;

    // Anchor deck cleanly to bank terrain at both ends and arch cleanly above creek & terrain
    // The path in front of each end lies at this level, so the two meet flush
    const yA = terrain.heightAt(e0, n0) + terrain.parkingLift;
    const yB = terrain.heightAt(e1, n1) + terrain.parkingLift;
    let maxMidTerr = -Infinity;
    for (let s = 1; s < 8; s++) {
      const t = s / 8;
      const ty = terrain.heightAt(e0 + dx * t, n0 + dn * t);
      if (ty > maxMidTerr) maxMidTerr = ty;
    }
    const baseMidY = (yA + yB) * 0.5;
    const archRise = Math.max(0.28, maxMidTerr + 0.24 - baseMidY);
    const deckAt = (t: number): number => yA + (yB - yA) * t + Math.sin(t * Math.PI) * archRise;

    const segs = 8;
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const ae = e0 + dx * t0, an = n0 + dn * t0, ay = deckAt(t0);
      const be = e0 + dx * t1, bn = n0 + dn * t1, by = deckAt(t1);
      // Upward-facing (+Y CCW) interlocking grey brick-paver deck + underside slab
      const al: [number, number, number] = [ae - px * halfW, ay, -(an - pn * halfW)];
      const ar: [number, number, number] = [ae + px * halfW, ay, -(an + pn * halfW)];
      const brp: [number, number, number] = [be + px * halfW, by, -(bn + pn * halfW)];
      const blp: [number, number, number] = [be - px * halfW, by, -(bn - pn * halfW)];
      buckets.panel.quad(al, blp, brp, ar, paverCol, (span / segs) / 1.4, br.width / 1.4);
      const alB: [number, number, number] = [al[0], ay - BRIDGE_THICKNESS, al[2]];
      const arB: [number, number, number] = [ar[0], ay - BRIDGE_THICKNESS, ar[2]];
      const brB: [number, number, number] = [brp[0], by - BRIDGE_THICKNESS, brp[2]];
      const blB: [number, number, number] = [blp[0], by - BRIDGE_THICKNESS, blp[2]];
      buckets.trim.quad(alB, arB, brB, blB, concreteCol);
      terrain.addDeck([ae, an], [be, bn], halfW, ay, by);
      for (const side of [-1, 1]) {
        const p0: Vec2 = [ae + px * side * (halfW - 0.05), an + pn * side * (halfW - 0.05)], p1: Vec2 = [be + px * side * (halfW - 0.05), bn + pn * side * (halfW - 0.05)], out: Vec2 = [px * side * 0.2, pn * side * 0.2];
        rails.push({ footprint: ensureCCW([p0, p1, [p1[0] + out[0], p1[1] + out[1]], [p0[0] + out[0], p0[1] + out[1]]]), minY: Math.min(ay, by) - BRIDGE_THICKNESS, maxY: Math.max(ay, by) + 1.08 });
      }
      // Thick concrete edge girders on left & right sides
      addSlopedBeam(buckets.trim, ae - px * (halfW + 0.06), ay - 0.3, an - pn * (halfW + 0.06), be - px * (halfW + 0.06), by - 0.3, bn - pn * (halfW + 0.06), 0.20, 0.62, concreteCol);
      addSlopedBeam(buckets.trim, ae + px * (halfW + 0.06), ay - 0.3, an + pn * (halfW + 0.06), be + px * (halfW + 0.06), by - 0.3, bn + pn * (halfW + 0.06), 0.20, 0.62, concreteCol);

      // Outward-splayed railings on both sides: 5 horizontal stainless bars + heavy cedar timber top cap rail
      const splayOut = 0.26;
      const railTopH = 1.08;
      for (const side of [-1, 1]) {
        const capA_e = ae + px * side * (halfW + splayOut);
        const capA_n = an + pn * side * (halfW + splayOut);
        const capB_e = be + px * side * (halfW + splayOut);
        const capB_n = bn + pn * side * (halfW + splayOut);
        // Heavy natural cedar timber cap rail
        addSlopedBeam(buckets.siding, capA_e, ay + railTopH, capA_n, capB_e, by + railTopH, capB_n, 0.18, 0.12, cedarCol);
        // 5 horizontal galvanized tubular steel rails
        for (let r = 1; r <= 5; r++) {
          const frac = r / 6;
          const off = halfW + splayOut * frac;
          const rh = railTopH * frac;
          addSlopedBeam(
            buckets.trim,
            ae + px * side * off, ay + rh, an + pn * side * off,
            be + px * side * off, by + rh, bn + pn * side * off,
            0.045, 0.045, steelCol,
          );
        }
      }
    }

    // Outward-splayed galvanized steel stanchion posts every ~1.8 m
    const postCount = Math.max(4, Math.round(span / 1.8));
    for (let k = 0; k <= postCount; k++) {
      const t = k / postCount;
      const pe = e0 + dx * t, pn2 = n0 + dn * t, py = deckAt(t);
      for (const side of [-1, 1]) {
        addSlopedBeam(
          buckets.trim,
          pe + px * side * halfW, py, pn2 + pn * side * halfW,
          pe + px * side * (halfW + 0.26), py + 1.06, pn2 + pn * side * (halfW + 0.26),
          0.07, 0.07, steelCol,
        );
      }
    }

    // Solid concrete bank abutments grounding both bridge ends cleanly into creek slopes
    for (const [ae, an, ay] of [[e0 + ux * 0.62, n0 + un * 0.62, yA], [e1 - ux * 0.62, n1 - un * 0.62, yB]] as [number, number, number][]) {
      const yaw = Math.atan2(-ux, un);
      buckets.panel.box(ae, ay - 0.8, -an, br.width + 0.6, 1.5, 1.2, yaw, concreteCol);
    }
  }
  return rails;
}

/** The painted lines on V1 Green and its two small white goals (satellite 2026, pano IBQqhDPod_oNfB-UbDaKsg 2025-05). */
function buildV1GreenSoccerPitch(buckets: EastBuckets, terrain: Terrain): void {
  const lineCol = new THREE.Color(0xf2f4f0);
  const postCol = new THREE.Color(0xeef0ee);
  for (const line of FIELD_LINES) {
    line.slice(1).forEach((q, i) => {
      const a = site(...line[i]), b = site(...q);
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2.5));
      const at = (t: number): Vec2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      for (let k = 0; k < steps; k++) addDrapedStripe(buckets.paint, ...at(k / steps), ...at((k + 1) / steps), 0.08, terrain, 0.075, lineCol);
    });
  }
  // Goals about four metres wide and two high
  const high = 2, deep = 2;
  for (const { mouth, back } of GOALS) {
    const [l, r] = mouth.map(p => site(...p));
    const [bl, br] = mouth.map(p => site(p[0] + back[0] * deep, p[1] + back[1] * deep));
    const y = Math.min(terrain.heightAt(...l), terrain.heightAt(...r));
    const floor = Math.min(terrain.heightAt(...bl), terrain.heightAt(...br)) + 0.08;
    const beam = (p: Vec2, y0: number, q: Vec2, y1: number, w = 0.1) => addSlopedBeam(buckets.trim, p[0], y0, p[1], q[0], y1, q[1], w, w, postCol);
    beam(l, y - 0.1, l, y + high); beam(r, y - 0.1, r, y + high); beam(l, y + high, r, y + high);
    beam(bl, floor, br, floor, 0.08);
    for (const [p, q] of [[l, bl], [r, br]]) { beam(p, y + 0.08, q, floor, 0.08); beam(p, y + high, q, floor, 0.07); }
  }
}

/** Wooden park benches on concrete pads & picnic tables along Laurel Creek green belt. */
function buildLaurelParkFurniture(buckets: EastBuckets, terrain: Terrain): void {
  const padCol = new THREE.Color(0xcbc8c0);
  const woodCol = new THREE.Color(0xb28252);
  const frameCol = new THREE.Color(0x2c3035);

  for (const b of LAUREL_BENCHES) {
    const y = terrain.heightAt(b.e, b.n);
    const padRing = orientedRectRing(b.e, b.n, 2.3, 1.15, b.yaw);
    addDrapedCap(buckets.panel, padRing, terrain, 0.055, padCol);
    // Seat & backrest slats
    buckets.siding.box(b.e, y + 0.48, -b.n, 1.85, 0.08, 0.44, b.yaw, woodCol);
    const bx = b.e - Math.sin(b.yaw) * 0.22;
    const bn = b.n - Math.cos(b.yaw) * 0.22;
    buckets.siding.box(bx, y + 0.84, -bn, 1.85, 0.36, 0.07, b.yaw, woodCol);
    // 3 black metal legs grounded cleanly
    for (const off of [-0.72, 0, 0.72]) {
      const lx = b.e + Math.cos(b.yaw) * off;
      const ln = b.n + Math.sin(b.yaw) * off;
      buckets.trim.box(lx, y + 0.24, -ln, 0.07, 0.48, 0.40, b.yaw, frameCol);
    }
  }

  for (const t of LAUREL_PICNIC_TABLES) {
    const y = terrain.heightAt(t.e, t.n);
    buckets.siding.box(t.e, y + 0.74, -t.n, 2.1, 0.07, 0.82, t.yaw, woodCol);
    for (const side of [-0.68, 0.68]) {
      const sx = t.e - Math.sin(t.yaw) * side;
      const sn = t.n - Math.cos(t.yaw) * side;
      buckets.siding.box(sx, y + 0.44, -sn, 2.1, 0.06, 0.28, t.yaw, woodCol);
    }
    for (const off of [-0.75, 0.75]) {
      const lx = t.e + Math.cos(t.yaw) * off;
      const ln = t.n + Math.sin(t.yaw) * off;
      buckets.trim.box(lx, y + 0.36, -ln, 0.09, 0.72, 1.48, t.yaw, frameCol);
    }
  }
}

// ---------- Main District Entrypoint ----------

export function buildCollegesLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  maxAnisotropy = 8,
): { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] } {
  const group = new THREE.Group();
  group.name = "colleges-landmarks";
  const buckets = makeEastBuckets();
  const handledIds = new Set<string>();
  const handledParkingIds = new Set<string>();

  const bmap = new Map<string, Building>();
  const districtBuildings: Building[] = [];
  for (const b of world.buildings) {
    if (COLLEGES_BLDG_SET.has(b.id)) {
      bmap.set(b.id, b);
      handledIds.add(b.id);
      // Skip duplicate overlapping OSM gazebo way from entrance scan
      if (b.id !== COLLEGES_IDS.gazeboB) {
        districtBuildings.push(b);
      }
    }
  }

  // 1. Minota Hagey Residence
  const mhr = bmap.get(COLLEGES_IDS.minotaHagey);
  if (mhr) buildMinotaHagey(mhr, buckets, terrain);

  // 2. Ring Rd / Laurel Creek Gazebo (merges overlapping w1584851119 & w1246720473)
  const gz = bmap.get(COLLEGES_IDS.gazeboA) ?? bmap.get(COLLEGES_IDS.gazeboB);
  if (gz) buildLaurelGazebo(gz, buckets, terrain);

  // 3. Verified building entrances (exclude tiny gazebo)
  const entranceBldgs = districtBuildings.filter((b) => b.id !== COLLEGES_IDS.gazeboA);
  const nearBldgs = world.buildings.filter((b) => {
    const [cx, cy] = ringCentroid(b.footprint);
    return cx >= -580 && cx <= 240 && cy >= -730 && cy <= 160;
  });
  buildDistrictEntrances(entranceBldgs, world, buckets, terrain, nearBldgs.map((b) => b.footprint));

  // 4. Minota Hagey parking lot on a flat pad
  const districtLots = parking.filter((l) => COLLEGES_PARKING_IDS.has(l.id));
  for (const l of districtLots) handledParkingIds.add(l.id);
  buildEastParkingLots(districtLots, buckets, pavement, terrain, world.buildings, 9401);

  // 5. Signature UW Laurel Creek pedestrian bridges, V1 Green soccer pitch & park furniture
  const obstacles = buildLaurelCreekBridges(buckets, terrain);
  buildV1GreenSoccerPitch(buckets, terrain);
  buildLaurelParkFurniture(buckets, terrain);

  // 6. Google-Maps-satellite surveyed trees round Laurel Creek. Those at the colleges are planted by a17Core.ts
  const kindMap: TreeKind[] = ["broad", "pine", "spruce"];
  const surveyedTrees: SurveyedTree[] = COLLEGES_SAT_TREES.filter(([e, n]) => !inA17(e, n)).map(([e, n, k, h]) => ({
    e,
    n,
    kind: kindMap[k] ?? "broad",
    h,
    note: "Colleges 2026 zoom-17 Google Maps satellite crown",
  }));
  buildSurveyedTrees(surveyedTrees, buckets, pavement, terrain, world.buildings, districtLots, 9507);

  finalizeEastBuckets(buckets, group, "colleges", maxAnisotropy);

  // 7. Open lawn grass on Laurel Creek slopes & Minota Hagey hills
  // Pre-collect Laurel Creek waterway segments inside district bbox to keep grass clear of creek channel
  const creekSegs: [Vec2, Vec2][] = [];
  for (const ww of world.waterways ?? []) {
    for (let i = 0; i < ww.points.length - 1; i++) {
      const a = ww.points[i], b2 = ww.points[i + 1];
      if (
        Math.max(a[0], b2[0]) < -560 || Math.min(a[0], b2[0]) > 220 ||
        Math.max(a[1], b2[1]) < -710 || Math.min(a[1], b2[1]) > 140
      ) continue;
      creekSegs.push([a, b2]);
    }
  }

  const grass = buildDistrictGrass(
    "colleges-grass",
    -535, 195, -688, 120,
    2.6,
    9613,
    world,
    nearBldgs,
    districtLots,
    pavement,
    terrain,
    (e, n) => {
      if (!isInColleges(e, n, 0) || inA17(e, n)) return true;
      // Keep grass clear of Laurel Creek channel
      for (let i = 0; i < creekSegs.length; i++) {
        const [a, b2] = creekSegs[i];
        if (distPointToSeg2(e, n, a[0], a[1], b2[0], b2[1]) < 9.0) return true;
      }
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds, obstacles };
}
