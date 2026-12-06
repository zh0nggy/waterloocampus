import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import { MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import { WMS_BUILDING_IDS, WMS_HOUSE_ROOFS, WMS_SAT_TREES } from "./westmountSouthTrees";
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
  orientedRectRing,
  ringArea,
  ringCentroid,
  ringTerrainRange,
  type EastBuckets,
  type SurveyedTree,
  type TreeKind,
} from "./eastShared";

/**
 * District south of Westmount Rd N and west of University Ave W (Westmount South / Beechwood):
 * - 200 Shakespeare (w67691550, 10-storey brown brick + upper 2-storey buff-tan stucco tower + surface lot)
 * - Resurrection College (w43250613, iconic steep dark-shingle A-frame fieldstone chapel + 3-storey
 *   white-stucco / fieldstone / brown-mansard residence wings, east & west lots, garden beds, privacy hedge)
 * - Westmount / Old Post Rd stepped modernist 2-storey townhouses (w170098028, w170098019, w170098020,
 *   w799387242, w799387243)
 * - Beechwood Park Homes Association (BPHA) brick clubhouse (w760113242), 3 floodlit tennis courts,
 *   outdoor swimming pool & deck, and Shakespeare Dr lot (w1094403523)
 * - Beechwood 2 outdoor swimming pool, unmapped dark-brown gable pool house, and lot (w1341051016)
 * - Clair Lake north-shore limestone armourstone overlook & park benches
 * - 319 Beechwood / Westmount suburban detached homes (1- & 2-storey brick/siding with satellite-sampled
 *   pitched shingle roofs) & 22 garden sheds, Westmount Rd N backyard cedar privacy fences,
 *   satellite + Street-View surveyed mature tree canopy, and district lawn grass.
 */

const WMS_BLDG_SET = new Set<string>(WMS_BUILDING_IDS);

const WMS_PARKING_IDS = new Set<string>([
  "w256094975",  // 200 Shakespeare surface parking lot
  "w514357089",  // Resurrection College east lot
  "w799387244",  // Resurrection College west lot
  "w1094403523", // Beechwood Park Homes Association (BPHA) lot
  "w1341051016", // Beechwood 2 Pool lot
]);

const TOWNHOUSE_IDS = new Set<string>([
  "w170098028", // 8-unit terraced townhouse row south of Westmount Rd N (pano 3uPo4_GeeUz-bH8AufMQaA 2025-05)
  "w170098019", // 4-unit townhouse row on Old Post Rd N (pano i-9DKkULXp43pSh8IMgeHg 2025-05)
  "w170098020", // 7-unit diagonal townhouse row on Old Post Rd (pano i-9DKkULXp43pSh8IMgeHg 2025-05)
  "w799387242", // Townhouse complex south detached unit west
  "w799387243", // Townhouse complex south detached unit east
]);

const WMS_MIN_E = -1092, WMS_MAX_E = 128, WMS_MIN_N = -860, WMS_MAX_N = -135;

/**
 * Piecewise-linear Westmount Rd N centerline north bound N(e) from world.json arterial segments,
 * used to keep district grass & props strictly south of Westmount Rd N and west of University Ave W.
 */
const WESTMOUNT_NORTH_CURVE: [number, number][] = [
  [-1120, -70], [-1010, -134], [-927, -162], [-842, -168], [-713, -148],
  [-617, -138], [-554, -166], [-495, -200], [-458, -214], [-310, -427],
  [-229, -484], [-186, -521], [0, -642], [81, -684], [133, -694],
];

function westmountNorthAt(e: number): number {
  if (e <= WESTMOUNT_NORTH_CURVE[0][0]) return WESTMOUNT_NORTH_CURVE[0][1];
  const last = WESTMOUNT_NORTH_CURVE[WESTMOUNT_NORTH_CURVE.length - 1];
  if (e >= last[0]) return last[1];
  for (let i = 0; i < WESTMOUNT_NORTH_CURVE.length - 1; i++) {
    const [e0, n0] = WESTMOUNT_NORTH_CURVE[i];
    const [e1, n1] = WESTMOUNT_NORTH_CURVE[i + 1];
    if (e >= e0 && e <= e1) return n0 + ((n1 - n0) * (e - e0)) / (e1 - e0);
  }
  return last[1];
}

/** University Ave W centerline east bound E(n) south of Westmount Rd N. */
function univAveEastAt(n: number): number {
  // Runs from (125, -694) SSW to (69, -872)
  return 125.0 + ((n - -694.0) / (-872.0 - -694.0)) * (69.0 - 125.0);
}

export function isInWestmountSouth(e: number, n: number, margin = 5.0): boolean {
  if (e < WMS_MIN_E || e > WMS_MAX_E || n < WMS_MIN_N || n > WMS_MAX_N) return false;
  if (n >= westmountNorthAt(e) - margin) return false;
  if (n < -685 && e >= univAveEastAt(n) - margin) return false;
  return true;
}

/**
 * Unmapped-in-OSM Beechwood Park Homes Association (BPHA) 3 tennis courts + outdoor pool,
 * measured from zoom-17 Google Maps satellite (`west_south_satellite_grid.png` 2026) and
 * verified from Shakespeare Dr Street View (`MWVwMj_rS6NZlps5nXhnvw` 2025-05).
 */
const BPHA_TENNIS_COURTS = {
  minE: -810.5, maxE: -781.5,
  minN: -601.5, maxN: -568.5,
  courts: 3,
  floodlights: [
    [-811.2, -596.0],
    [-811.2, -574.0],
    [-780.8, -596.0],
    [-780.8, -574.0],
  ] as Vec2[],
  note: "west_south_satellite_grid.png 2026 + pano MWVwMj_rS6NZlps5nXhnvw 2025-05",
};

const BPHA_POOL = {
  deckMinE: -796.5, deckMaxE: -773.5,
  deckMinN: -564.0, deckMaxN: -548.5,
  waterMinE: -793.5, waterMaxE: -777.5,
  waterMinN: -561.5, waterMaxN: -551.5,
  note: "west_south_satellite_grid.png 2026",
};

/**
 * Unmapped-in-OSM Beechwood 2 outdoor pool & 1-storey gable pool house off Old Post Crossing,
 * verified from May 2025 Street View (`g5Q6GRcveznQfoHMdRfVAw`) and `west_north_satellite_grid.png`.
 */
const BEECHWOOD2_POOL_HOUSE = {
  ce: -1059.5,
  cn: -454.5,
  lenU: 10.6,
  widV: 5.8,
  yaw: 0.36, // aligned along the pool lot north edge
  note: "pano g5Q6GRcveznQfoHMdRfVAw 2025-05 + west_north_satellite_grid.png 2026",
};

const BEECHWOOD2_POOL = {
  deckMinE: -1090.0, deckMaxE: -1069.0,
  deckMinN: -482.0, deckMaxN: -466.5,
  waterMinE: -1087.5, waterMaxE: -1072.0,
  waterMinN: -479.5, waterMaxN: -469.0,
  note: "pano g5Q6GRcveznQfoHMdRfVAw 2025-05 + west_north_satellite_grid.png 2026",
};

/**
 * Resurrection College iconic steep A-frame chapel axis & community garden beds,
 * verified from May 2025 Street View (`iCIaazEHd-lZF2QX3CweDA`, `dwRsF8hkaPUeDmi-5fL8Ug`)
 * and `north_sat_grid.png` (2026).
 */
const RESURRECTION_CHAPEL_SPEC = {
  // Chapel protruding north wing runs from north gable (-555.0, -274.2) SSE to (-546.5, -295.5)
  northE: -555.0,
  northN: -274.2,
  southE: -546.5,
  southN: -295.5,
  halfW: 7.4,
  note: "panos iCIaazEHd-lZF2QX3CweDA & dwRsF8hkaPUeDmi-5fL8Ug 2025-05",
};

const RESURRECTION_GARDEN_BEDS = {
  minE: -566.0, maxE: -536.0,
  minN: -377.0, maxN: -362.0,
  note: "north_sat_grid.png 2026",
};

/**
 * Clair Lake north-shore limestone armourstone overlook & benches,
 * verified from photosphere `CAoSFkNJSE0wb2dLRUlDQWdJRDQ1b0hjYnc.` (2016-05).
 */
const CLAIR_LAKE_OVERLOOK = {
  boulders: [
    [-846.5, -795.2, 1.9, 0.48, 1.15, 0.14],
    [-844.2, -794.8, 2.1, 0.52, 1.25, 0.08],
    [-841.8, -794.5, 1.8, 0.44, 1.10, -0.05],
    [-839.4, -794.4, 2.0, 0.50, 1.20, -0.10],
    [-837.0, -794.7, 1.7, 0.45, 1.05, -0.18],
    [-834.8, -795.1, 1.9, 0.46, 1.15, -0.24],
  ] as [number, number, number, number, number, number][],
  benches: [
    [-842.0, -787.2, -1.65],
    [-834.0, -787.8, -1.78],
  ] as [number, number, number][],
  note: "photosphere CAoSFkNJSE0wb2dLRUlDQWdJRDQ1b0hjYnc. 2016-05",
};

/**
 * Weathered cedar backyard privacy fences along Westmount Rd N south boulevard,
 * strictly behind the sidewalk & verge trees, confirmed on Street View
 * (`ZZouhcHio2BB3sGLqa_XxA` 2025-07 & `LXh4UdVPeG-MdqxNG2cV4w` 2025-05).
 */
const WESTMOUNT_PRIVACY_FENCES: { pts: Vec2[]; note: string }[] = [
  {
    pts: [[-188, -553], [-160, -572], [-130, -592], [-100, -610]],
    note: "pano ZZouhcHio2BB3sGLqa_XxA 2025-07 (backyard fence SE of Longfellow Dr)",
  },
  {
    pts: [[-1050, -174], [-990, -184], [-930, -190], [-865, -188]],
    note: "pano LXh4UdVPeG-MdqxNG2cV4w 2025-05 (Academy Cres north backyards)",
  },
];

/** Street-View-surveyed hero trees supplementing WMS_SAT_TREES. */
const WMS_SURVEYED_TREES: SurveyedTree[] = [
  // Resurrection College iconic Lombardy poplars flanking the stone chapel gable (pano iCIaazEHd-lZF2QX3CweDA 2025-05)
  { e: -545.2, n: -273.0, kind: "columnar", h: 14.5, note: "iCIaazEHd-lZF2QX3CweDA 2025-05" },
  { e: -543.5, n: -275.5, kind: "columnar", h: 13.8, note: "iCIaazEHd-lZF2QX3CweDA 2025-05" },
  { e: -563.5, n: -274.2, kind: "columnar", h: 14.2, note: "iCIaazEHd-lZF2QX3CweDA 2025-05" },
  { e: -565.4, n: -277.0, kind: "columnar", h: 13.4, note: "iCIaazEHd-lZF2QX3CweDA 2025-05" },
  { e: -561.8, n: -271.5, kind: "columnar", h: 12.8, note: "iCIaazEHd-lZF2QX3CweDA 2025-05" },
  // 200 Shakespeare front lawn mature pines along Westmount Rd N (panos hlb0K8NmvuNt7ykGzpqGTg & sPnkhmSKzYQbeUJyNHJ6IA 2025-07)
  { e: 40.5, n: -686.5, kind: "pine", h: 11.8, note: "hlb0K8NmvuNt7ykGzpqGTg 2025-07" },
  { e: 32.0, n: -683.0, kind: "pine", h: 12.6, note: "hlb0K8NmvuNt7ykGzpqGTg 2025-07" },
  { e: 21.5, n: -680.5, kind: "pine", h: 12.2, note: "hlb0K8NmvuNt7ykGzpqGTg 2025-07" },
  { e: 7.0, n: -688.0, kind: "pine", h: 11.4, note: "sPnkhmSKzYQbeUJyNHJ6IA 2025-07" },
  { e: 55.0, n: -718.0, kind: "spruce", h: 11.5, note: "yM1dWUczEpMnVNO6_AR1Dg 2025-05" },
  { e: 50.0, n: -706.0, kind: "broad", h: 13.5, note: "yM1dWUczEpMnVNO6_AR1Dg 2025-05" },
  // Old Post Rd & Westmount Rd N tall spruces (panos FuGyyWS0DqJrByvfoTf9mg & i-9DKkULXp43pSh8IMgeHg 2025-05)
  { e: -692.0, n: -171.0, kind: "spruce", h: 14.5, note: "FuGyyWS0DqJrByvfoTf9mg 2025-05" },
  { e: -686.0, n: -175.0, kind: "spruce", h: 13.8, note: "FuGyyWS0DqJrByvfoTf9mg 2025-05" },
  { e: -735.0, n: -175.0, kind: "spruce", h: 15.2, note: "FuGyyWS0DqJrByvfoTf9mg 2025-05" },
  { e: -701.0, n: -222.0, kind: "spruce", h: 8.5, note: "i-9DKkULXp43pSh8IMgeHg 2025-05" },
  { e: -696.0, n: -217.0, kind: "spruce", h: 7.8, note: "i-9DKkULXp43pSh8IMgeHg 2025-05" },
  // Westmount Rd N & Longfellow Dr corner spruces (pano ZZouhcHio2BB3sGLqa_XxA 2025-07)
  { e: -176.0, n: -545.0, kind: "spruce", h: 14.5, note: "ZZouhcHio2BB3sGLqa_XxA 2025-07" },
  { e: -165.0, n: -554.0, kind: "spruce", h: 13.8, note: "ZZouhcHio2BB3sGLqa_XxA 2025-07" },
  { e: -206.0, n: -548.0, kind: "spruce", h: 15.0, note: "ZZouhcHio2BB3sGLqa_XxA 2025-07" },
  // Townhouse north boulevard mature pines (pano 3uPo4_GeeUz-bH8AufMQaA 2025-05)
  { e: -592.0, n: -168.0, kind: "pine", h: 13.4, note: "3uPo4_GeeUz-bH8AufMQaA 2025-05" },
  { e: -584.0, n: -170.0, kind: "pine", h: 12.8, note: "3uPo4_GeeUz-bH8AufMQaA 2025-05" },
];

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * 200 Shakespeare (w67691550) — 10-storey residential apartment tower verified across all 4 sides
 * (May/July 2025 panos yM1dWUczEpMnVNO6_AR1Dg, hlb0K8NmvuNt7ykGzpqGTg, -JogNhyZ7yPJlIqyEnFCBw, sPnkhmSKzYQbeUJyNHJ6IA):
 * - Storeys 1-8 (0..25.6 m): warm medium reddish-brown brick
 * - Storeys 9-10 (25.6..32.4 m): warm buff-tan stucco/EIFS upper crown
 * - Dark-framed residential windows, stacked dark-glass corner & recessed mid-bay balconies
 * - Red-brown brick entrance vestibule facing the south parking lot at (22.8, -733.9)
 * - Rooftop mechanical penthouse & dark parapet coping
 */
function build200Shakespeare(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const floorH = 3.2;
  const brickTopY = baseY + 8 * floorH; // 25.6 m (storeys 1-8)
  const roofY = baseY + 10 * floorH;    // 32.0 m (storeys 9-10 crown)

  const brickCol = new THREE.Color(0x94624a);
  const crownCol = new THREE.Color(0xc2b698);
  const trimCol = new THREE.Color(0x4a4846);
  const balcSlabCol = new THREE.Color(0x6e6860);
  const balcGlassCol = new THREE.Color(0x3a4a58);
  const winGlassCol = new THREE.Color(0x465b6c);
  const roofCol = new THREE.Color(0x74777c);
  const phCol = new THREE.Color(0xb8b4aa);
  const vestBrickCol = new THREE.Color(0x88543e);

  // Lower 8 storeys warm brown brick + upper 2 storeys buff-tan stucco crown
  addRingWalls(buckets.brick, ccw, foundY, brickTopY, brickCol, 5, 4);
  addRingWalls(buckets.panel, ccw, brickTopY, roofY, crownCol, 5, 4);
  // Subtle stringcourse dividing brick & stucco crown
  addRoofCoping(buckets.trim, ccw, brickTopY, 0.18, 0.16, trimCol);
  // Roof cap + coping
  addFlatCap(buckets.roof, ccw, roofY, roofCol, [], true, 10);
  addRoofCoping(buckets.trim, ccw, roofY, 0.42, 0.34, trimCol);

  // Rooftop mechanical penthouse oriented along building long axis
  const [ce, cn] = ringCentroid(ccw);
  const longYaw = Math.atan2(-724.3 - -747.6, 43.6 - -7.3); // ~24.5 deg CCW from East
  buckets.panel.box(ce, roofY + 1.75, -cn, 18.0, 3.5, 9.2, longYaw, phCol, 4, 3);
  buckets.roof.box(ce, roofY + 3.56, -cn, 18.4, 0.16, 9.6, longYaw, roofCol, 4, 4);
  // Cellular mast poles on penthouse (visible on Street View yM1dWUczEpMnVNO6_AR1Dg)
  for (const du of [-7.5, 7.5]) {
    const me = ce + Math.cos(longYaw) * du;
    const mn = cn + Math.sin(longYaw) * du;
    buckets.trim.prism(me, mn, roofY + 3.5, roofY + 6.4, 0.08, 0.06, 6, trimCol, true);
  }

  // Facade windows & stacked balconies across all 10 storeys
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 4.0) continue;
    const nx = dy / len, ny = -dx / len;

    const bayCount = Math.max(2, Math.floor((len - 1.8) / 4.2));
    const baySpan = (len - 1.8) / bayCount;

    for (let f = 0; f < 10; f++) {
      const fy0 = baseY + f * floorH;
      const sill = fy0 + 0.92;
      const head = fy0 + floorH - 0.65;
      for (let k = 0; k < bayCount; k++) {
        const u0 = (0.9 + k * baySpan + 0.55) / len;
        const u1 = (0.9 + (k + 1) * baySpan - 0.55) / len;
        if (u1 <= u0 + 0.01) continue;
        addWallBand(buckets.glass, a, b_pt(ptB), u0, u1, sill, head, 0.07, winGlassCol, 2.4, 2.0);
        addWallBand(buckets.trim, a, ptB, u0, u1, sill - 0.10, sill, 0.10, trimCol, 3, 1);

        // Stacked balconies on storeys 2-10: corner bays + alternating mid bays on long walls
        const isCornerBay = k === 0 || k === bayCount - 1;
        const isBalc = f >= 1 && (isCornerBay || (len > 15 && k % 3 === 1));
        if (isBalc) {
          const um = (u0 + u1) * 0.5;
          const bw = (u1 - u0) * len * 1.08;
          const be = a[0] + dx * um + nx * 0.72;
          const bn = a[1] + dy * um + ny * 0.72;
          addWallBox(buckets.trim, be, bn, nx, ny, fy0 - 0.06, fy0 + 0.14, bw, 1.38, balcSlabCol);
          addWallBox(buckets.glass, be + nx * 0.62, bn + ny * 0.62, nx, ny, fy0 + 0.14, fy0 + 1.12, bw, 0.08, balcGlassCol);
          addWallBox(buckets.trim, be + nx * 0.62, bn + ny * 0.62, nx, ny, fy0 + 1.10, fy0 + 1.18, bw + 0.08, 0.10, trimCol);
        }
      }
    }
  }

  // Projecting reddish-brown brick main entrance vestibule facing parking lot at (22.8, -733.9)
  const entE = 22.8, entN = -733.9;
  const sNx = 0.415, sNy = -0.910; // outward normal of south-east facade
  const doorGroundY = Math.min(
    terrain.heightAt(entE, entN),
    terrain.heightAt(entE + sNx * 2.4, entN + sNy * 2.4),
  ) - 0.04;
  addWallBox(buckets.brick, entE + sNx * 1.15, entN + sNy * 1.15, sNx, sNy, doorGroundY, doorGroundY + 3.4, 7.2, 2.3, vestBrickCol);
  addWallBox(buckets.trim, entE + sNx * 1.20, entN + sNy * 1.20, sNx, sNy, doorGroundY + 3.4, doorGroundY + 3.68, 7.6, 2.6, trimCol);
  addWallBox(buckets.glass, entE + sNx * 2.28, entN + sNy * 2.28, sNx, sNy, doorGroundY + 0.08, doorGroundY + 2.75, 3.8, 0.14, winGlassCol);
  addWallBox(buckets.trim, entE + sNx * 2.34, entN + sNy * 2.34, sNx, sNy, doorGroundY + 0.08, doorGroundY + 2.78, 0.10, 0.12, trimCol);
}

function b_pt(p: Vec2): Vec2 { return p; }

/**
 * Resurrection College (w43250613) — verified on May 2025 Street View
 * (`iCIaazEHd-lZF2QX3CweDA`, `dwRsF8hkaPUeDmi-5fL8Ug`, `bldpm464huSivn49WBf27g`):
 * - 3-storey residence & academic wings: alternating off-white stucco panels, warm taupe spandrel
 *   bands, rustic fieldstone vertical piers, paired dark-framed windows, dark-brown shingled mansard fascia
 * - Iconic steep dark-brown shingled A-frame / gambrel Chapel on north wing with tall triangular
 *   rustic fieldstone front gable & stone bellcote cross-spire
 * - White projecting 2nd-floor balcony along the east academic wing facing the entry loop
 * - Manicured green privacy hedge along The Lions Gate & community garden raised beds south of complex
 */
function buildResurrectionCollege(b: Building, buckets: EastBuckets, terrain: Terrain, pavement: PavementIndex): void {
  const fullCcw = ensureCCW(b.footprint);
  // Clip the protruding north Chapel wing (n > -296.5 && e in [-564, -539]) out of the 3-storey stucco
  // residence ring so the flat stucco box never pokes through the steep dark-shingle A-frame chapel roof!
  const ccw: Vec2[] = [];
  for (let i = 0; i < fullCcw.length; i++) {
    const p = fullCcw[i];
    if (p[1] > -296.5 && p[0] > -564.0 && p[0] < -539.8) continue;
    ccw.push(p);
  }
  const { minY, medY } = ringTerrainRange(fullCcw, terrain);
  const foundY = minY - 2.4;
  // Continuous level roofline across residence wings (~9.2 m above median ground = ~13.3 m)
  const wingRoofY = medY + 9.2;
  const mansardBotY = wingRoofY - 1.35;

  const stuccoCol = new THREE.Color(0xdedad0);
  const spandrelCol = new THREE.Color(0xa69b88);
  const stoneCol = new THREE.Color(0x888072);
  const mansardCol = new THREE.Color(0x524236);
  const trimCol = new THREE.Color(0x463d36);
  const glassCol = new THREE.Color(0x3f5260);
  const roofCol = new THREE.Color(0x6e6a64);
  const whiteBalcCol = new THREE.Color(0xeceae2);

  // Main residence/academic walls (stucco base + dark-brown shingled mansard fascia cap)
  addRingWalls(buckets.panel, ccw, foundY, mansardBotY, stuccoCol, 5, 4);
  addRingWalls(buckets.roof, ccw, mansardBotY, wingRoofY, mansardCol, 4, 2);
  addFlatCap(buckets.roof, ccw, wingRoofY, roofCol, [], true, 10);
  addRoofCoping(buckets.trim, ccw, wingRoofY, 0.28, 0.24, trimCol);

  // Facade articulation per wing edge (local ground-aware so downhill west wing shows 3 full storeys
  // and uphill south/east wings never clip windows underground)
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 3.6) continue;
    const nx = dy / len, ny = -dx / len;
    const me = (a[0] + ptB[0]) * 0.5, mn = (a[1] + ptB[1]) * 0.5;

    // Skip chapel north-wing walls (covered by custom A-frame chapel geometry below)
    if (mn > -296.5 && me < -538.0 && me > -564.0) continue;

    const edgeMaxGround = Math.max(
      terrain.heightAt(a[0], a[1]),
      terrain.heightAt(me, mn),
      terrain.heightAt(ptB[0], ptB[1]),
    );

    // Three fixed architectural floor levels anchored from roofY downward (3.0 m per floor)
    const floorH = 2.85;
    const bayCount = Math.max(1, Math.floor((len - 1.2) / 5.2));
    const baySpan = (len - 1.2) / bayCount;

    for (let k = 0; k < bayCount; k++) {
      const uPier = (0.6 + k * baySpan) / len;
      const pe = a[0] + dx * uPier + nx * 0.14;
      const pn = a[1] + dy * uPier + ny * 0.14;
      // Signature rustic fieldstone vertical pier every bay (verified in dwRsF8hkaPUeDmi-5fL8Ug)
      addWallBox(buckets.brick, pe, pn, nx, ny, foundY, wingRoofY + 0.12, 1.05, 0.32, stoneCol);

      // Paired taupe spandrel & dark-framed window bay between piers
      const u0 = (0.6 + k * baySpan + 0.95) / len;
      const u1 = (0.6 + (k + 1) * baySpan - 0.55) / len;
      if (u1 <= u0 + 0.02) continue;

      for (let f = 0; f < 3; f++) {
        const fy1 = mansardBotY - f * floorH;
        const fy0 = fy1 - floorH;
        if (fy0 < edgeMaxGround - 0.15) continue;
        // Taupe spandrel band + window strip
        addWallBand(buckets.panel, a, ptB, u0, u1, fy0 + 0.05, fy0 + 0.92, 0.06, spandrelCol, 3, 1.5);
        addWallBand(buckets.glass, a, ptB, u0, u1, fy0 + 0.92, fy1 - 0.35, 0.07, glassCol, 2.2, 2.0);
        addWallBand(buckets.trim, a, ptB, u0, u1, fy0 + 0.86, fy0 + 0.92, 0.10, trimCol, 3, 1);
      }
    }

    // White projecting 2nd-floor balcony along the east academic wing facing the entry driveway
    if (me > -536 && mn > -312 && len > 16 && nx < -0.2 && ny > 0.2) {
      addWallBand(buckets.panel, a, ptB, 0.10, 0.88, mansardBotY - floorH * 1.92, mansardBotY - floorH * 1.48, 1.15, whiteBalcCol, 6, 1);
    }
  }

  // --- Iconic Steep A-Frame / Gambrel Stone-and-Shingle Chapel ---
  const ch = RESURRECTION_CHAPEL_SPEC;
  const chDx = ch.southE - ch.northE;
  const chDn = ch.southN - ch.northN;
  const chLen = Math.hypot(chDx, chDn);
  const ux = chDx / chLen, un = chDn / chLen; // south along chapel axis
  const rx = -un, rn = ux;                    // right (east-northeast) perpendicular

  const chapelGround = Math.max(
    terrain.heightAt(ch.northE, ch.northN),
    terrain.heightAt(ch.southE, ch.southN),
  );
  const eaveY = chapelGround + 3.2;
  const ridgeY = chapelGround + 11.4; // Dramatic steep A-frame peak (~11.4 m above ground)
  const stoneRidgeY = ridgeY + 1.8;   // Rising stone front gable
  const spireTopY = stoneRidgeY + 2.2;
  const hw = ch.halfW;

  // Stone base sanctuary walls
  const pNL: Vec2 = [ch.northE - rx * hw, ch.northN - rn * hw];
  const pNR: Vec2 = [ch.northE + rx * hw, ch.northN + rn * hw];
  const pSR: Vec2 = [ch.southE + rx * hw, ch.southN + rn * hw];
  const pSL: Vec2 = [ch.southE - rx * hw, ch.southN - rn * hw];
  const chapelRing = ensureCCW([pNL, pNR, pSR, pSL]);
  addRingWalls(buckets.brick, chapelRing, foundY, eaveY + 0.2, stoneCol, 4, 3);

  // Steep shingled A-frame roof slopes (extended 0.45 m past eaves with closed soffit fascia)
  const oh = hw + 0.45;
  const nL: [number, number, number] = [ch.northE - rx * oh, eaveY, -(ch.northN - rn * oh)];
  const nR: [number, number, number] = [ch.northE + rx * oh, eaveY, -(ch.northN + rn * oh)];
  const sL: [number, number, number] = [ch.southE - rx * oh, eaveY, -(ch.southN - rn * oh)];
  const sR: [number, number, number] = [ch.southE + rx * oh, eaveY, -(ch.southN + rn * oh)];
  const nPeak: [number, number, number] = [ch.northE, ridgeY, -ch.northN];
  const sPeak: [number, number, number] = [ch.southE, ridgeY, -ch.southN];

  // Right roof slope & Left roof slope (outward normals)
  buckets.roof.quad(sR, nR, nPeak, sPeak, mansardCol, chLen / 4, 4);
  buckets.roof.quad(nL, sL, sPeak, nPeak, mansardCol, chLen / 4, 4);
  // Close roof end gables
  buckets.brick.tri(nR, nL, nPeak, stoneCol);
  buckets.brick.tri(sL, sR, sPeak, stoneCol);
  // Closed eave fascia strips
  const fasciaBot = eaveY - 0.30;
  buckets.trim.quad([sR[0], fasciaBot, sR[2]], [nR[0], fasciaBot, nR[2]], nR, sR, trimCol);
  buckets.trim.quad([nL[0], fasciaBot, nL[2]], [sL[0], fasciaBot, sL[2]], sL, nL, trimCol);

  // Signature tall protruding triangular fieldstone north gable wall + stone bellcote spire
  const gOff = -0.55; // slightly proud north of the shingle roof
  const gE = ch.northE + ux * gOff;
  const gN = ch.northN + un * gOff;
  const gBackE = ch.northE + ux * (gOff + 1.15);
  const gBackN = ch.northN + un * (gOff + 1.15);
  const gHW = hw * 0.92;
  const gTopW = 1.15;

  const fgBL: [number, number, number] = [gE - rx * gHW, eaveY - 0.2, -(gN - rn * gHW)];
  const fgBR: [number, number, number] = [gE + rx * gHW, eaveY - 0.2, -(gN + rn * gHW)];
  const fgTL: [number, number, number] = [gE - rx * gTopW, stoneRidgeY, -(gN - rn * gTopW)];
  const fgTR: [number, number, number] = [gE + rx * gTopW, stoneRidgeY, -(gN + rn * gTopW)];

  const bgBL: [number, number, number] = [gBackE - rx * gHW, eaveY - 0.2, -(gBackN - rn * gHW)];
  const bgBR: [number, number, number] = [gBackE + rx * gHW, eaveY - 0.2, -(gBackN + rn * gHW)];
  const bgTL: [number, number, number] = [gBackE - rx * gTopW, stoneRidgeY, -(gBackN - rn * gTopW)];
  const bgTR: [number, number, number] = [gBackE + rx * gTopW, stoneRidgeY, -(gBackN + rn * gTopW)];

  // Front, back, and angled side walls of stone gable monument
  buckets.brick.quad(fgBR, fgBL, fgTL, fgTR, stoneCol, 4, 4);
  buckets.brick.quad(bgBL, bgBR, bgTR, bgTL, stoneCol, 4, 4);
  buckets.brick.quad(fgBL, bgBL, bgTL, fgTL, stoneCol, 1, 4);
  buckets.brick.quad(bgBR, fgBR, fgTR, bgTR, stoneCol, 1, 4);
  buckets.trim.quad(fgTL, bgTL, bgTR, fgTR, trimCol);

  // Bellcote cross-arch spire at apex
  const spireYaw = Math.atan2(un, ux);
  const midSpireE = (gE + gBackE) * 0.5;
  const midSpireN = (gN + gBackN) * 0.5;
  buckets.brick.box(midSpireE - rx * 0.55, (stoneRidgeY + spireTopY) * 0.5, -(midSpireN - rn * 0.55), 0.95, spireTopY - stoneRidgeY, 0.42, spireYaw, stoneCol);
  buckets.brick.box(midSpireE + rx * 0.55, (stoneRidgeY + spireTopY) * 0.5, -(midSpireN + rn * 0.55), 0.95, spireTopY - stoneRidgeY, 0.42, spireYaw, stoneCol);
  buckets.brick.box(midSpireE, spireTopY + 0.18, -midSpireN, 1.05, 0.42, 1.55, spireYaw, stoneCol);

  // Manicured green privacy hedge along The Lions Gate in front of the west parking lot (pano dwRsF8hkaPUeDmi-5fL8Ug)
  const hedgePts: Vec2[] = [[-610, -282], [-596, -276], [-583, -271]];
  const hedgeCol = new THREE.Color(0x456e35);
  for (let i = 0; i < hedgePts.length - 1; i++) {
    const [e0, n0] = hedgePts[i], [e1, n1] = hedgePts[i + 1];
    const segLen = Math.hypot(e1 - e0, n1 - n0);
    const segs = Math.max(2, Math.ceil(segLen / 3.5));
    const yaw = Math.atan2(n1 - n0, e1 - e0);
    for (let s = 0; s < segs; s++) {
      const t = (s + 0.5) / segs;
      const he = e0 + (e1 - e0) * t, hn = n0 + (n1 - n0) * t;
      if (pavement.inPathMask(he, hn, MASK_ALL_PATHS, 1.0) || pavement.inParking(he, hn)) continue;
      const hy = terrain.heightAt(he, hn);
      buckets.foliage.box(he, hy + 0.85, -hn, segLen / segs + 0.15, 1.75, 1.05, yaw, hedgeCol);
    }
  }

  // Community garden timber raised beds in the sunny south meadow (north_sat_grid.png 2026)
  const woodCol = new THREE.Color(0x886c4e);
  const soilCol = new THREE.Color(0x5c4a3a);
  const plantCol = new THREE.Color(0x5b8642);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      const ge = -562 + c * 6.5;
      const gn = -374 + r * 4.5;
      const gy = terrain.heightAt(ge, gn);
      buckets.trim.box(ge, gy + 0.18, -gn, 4.6, 0.36, 2.2, 0.08, woodCol);
      buckets.roof.box(ge, gy + 0.34, -gn, 4.2, 0.08, 1.8, 0.08, soilCol);
      buckets.foliage.box(ge, gy + 0.48, -gn, 3.6, 0.24, 1.2, 0.08, plantCol);
    }
  }
}

/**
 * Westmount / Old Post Rd 2-storey modernist condo townhouses (w170098028, w170098019, w170098020,
 * w799387242, w799387243) — verified on May 2025 Street View (`3uPo4_GeeUz-bH8AufMQaA` & `i-9DKkULXp43pSh8IMgeHg`):
 * - Ground floor (0..3.0 m): warm light cream-beige stucco/brick + tan double garage doors + dark-brown eave fascia
 * - Second floor (3.0..6.2 m): warm taupe-brown siding/stucco + paired casement windows + dark-brown mansard cap
 */
function buildTownhouseRow(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const gfTopY = baseY + 3.0;
  const mansardBotY = baseY + 5.25;
  const roofY = baseY + 6.2;

  const creamCol = new THREE.Color(0xd2cbb8);
  const taupeCol = new THREE.Color(0x8e816f);
  const mansardCol = new THREE.Color(0x4e3f34);
  const garageCol = new THREE.Color(0xbdb4a2);
  const trimCol = new THREE.Color(0x463a30);
  const winTrimCol = new THREE.Color(0xe4e0d8);
  const glassCol = new THREE.Color(0x425666);
  const roofCol = new THREE.Color(0x666460);

  // Ground floor cream stucco, 2nd floor taupe siding, dark-brown mansard roof fascia
  addRingWalls(buckets.panel, ccw, foundY, gfTopY, creamCol, 4, 3);
  addRingWalls(buckets.siding, ccw, gfTopY, mansardBotY, taupeCol, 4, 2.5);
  addRingWalls(buckets.roof, ccw, mansardBotY, roofY, mansardCol, 4, 1.5);
  addFlatCap(buckets.roof, ccw, roofY, roofCol, [], true, 10);
  addRoofCoping(buckets.trim, ccw, roofY, 0.26, 0.22, trimCol);

  // Garage doors on projecting bays & paired 2nd-storey windows
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 3.0) continue;

    // Dark brown horizontal fascia separating ground & 2nd floor
    addWallBand(buckets.trim, a, ptB, 0, 1, gfTopY - 0.16, gfTopY + 0.12, 0.14, mansardCol, 4, 1);

    // Projecting front garage bay (~5-8 m wide): place tan double garage door
    if (len >= 4.4 && len <= 8.5) {
      addWallBand(buckets.panel, a, ptB, 0.14, 0.86, baseY + 0.05, baseY + 2.25, 0.08, garageCol, 2, 2);
      addWallBand(buckets.trim, a, ptB, 0.12, 0.88, baseY + 2.25, baseY + 2.38, 0.11, trimCol, 2, 1);
    }

    // 2nd-floor paired casement windows
    const nWins = Math.max(1, Math.floor((len - 1.0) / 3.8));
    const span = (len - 1.0) / nWins;
    for (let k = 0; k < nWins; k++) {
      const u0 = (0.5 + k * span + 0.65) / len;
      const u1 = (0.5 + (k + 1) * span - 0.65) / len;
      if (u1 <= u0 + 0.02) continue;
      addWallBand(buckets.trim, a, ptB, u0 - 0.015, u1 + 0.015, gfTopY + 0.58, mansardBotY - 0.28, 0.05, winTrimCol, 2, 2);
      addWallBand(buckets.glass, a, ptB, u0, u1, gfTopY + 0.66, mansardBotY - 0.36, 0.08, glassCol, 2, 1.5);
    }
  }
}

/**
 * Beechwood Park Homes Association (BPHA) Clubhouse (w760113242), 3 floodlit tennis courts,
 * outdoor swimming pool & deck, and Shakespeare Dr entry railings/bench.
 */
function buildBPHAComplex(clubhouse: Building | undefined, buckets: EastBuckets, terrain: Terrain): void {
  // 1. Brick clubhouse pavilion (pano MWVwMj_rS6NZlps5nXhnvw 2025-05)
  if (clubhouse) {
    const ccw = ensureCCW(clubhouse.footprint);
    const { minY, maxY } = ringTerrainRange(ccw, terrain);
    const baseY = maxY + 0.04;
    const foundY = minY - 2.4;
    const eaveY = baseY + 3.25;
    const brickCol = new THREE.Color(0x8c5742);
    const roofCol = new THREE.Color(0x3e4246);
    const shutterCol = new THREE.Color(0xe6e4dc);
    const glassCol = new THREE.Color(0x425666);

    addRingWalls(buckets.brick, ccw, foundY, eaveY, brickCol, 4, 3);
    addPitchedRoof(buckets.roof, ccw, eaveY, 1.55, roofCol);

    for (let i = 0; i < ccw.length; i++) {
      const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
      const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
      if (len < 4.0) continue;
      // Two paired white-shuttered windows per facade
      for (const frac of [0.30, 0.70]) {
        const hw = 0.85 / len;
        addWallBand(buckets.panel, a, ptB, frac - hw * 1.45, frac + hw * 1.45, baseY + 0.95, baseY + 2.35, 0.05, shutterCol, 2, 2);
        addWallBand(buckets.glass, a, ptB, frac - hw * 0.85, frac + hw * 0.85, baseY + 1.02, baseY + 2.28, 0.08, glassCol, 1.5, 1.5);
      }
    }
  }

  // 2. Three side-by-side terrain-draped tennis courts (west_south_satellite_grid.png 2026)
  const tc = BPHA_TENNIS_COURTS;
  const apronRing: Vec2[] = [
    [tc.minE, tc.minN],
    [tc.maxE, tc.minN],
    [tc.maxE, tc.maxN],
    [tc.minE, tc.maxN],
  ];
  const outerCol = new THREE.Color(0x4b635a);
  const innerCol = new THREE.Color(0x387054);
  const lineCol = new THREE.Color(0xf2f4f0);
  const fenceCol = new THREE.Color(0x363a3e);
  const netCol = new THREE.Color(0x282c30);

  // Outer slate-green acrylic apron (matte roof bucket, upward +Y winding)
  addDrapedCap(buckets.roof, apronRing, terrain, 0.055, outerCol, 2.5);

  // Three parallel N-S tennis courts
  const spanE = tc.maxE - tc.minE;
  const courtSlotW = spanE / tc.courts;
  const courtW = 7.6; // doubles court width ~8.2 m scaled slightly to fit 29 m / 3 cleanly
  const courtL = 23.6;
  const midN = (tc.minN + tc.maxN) * 0.5;
  const cN0 = midN - courtL * 0.5;
  const cN1 = midN + courtL * 0.5;
  const srvN0 = midN - 6.4;
  const srvN1 = midN + 6.4;

  for (let c = 0; c < tc.courts; c++) {
    const ce = tc.minE + (c + 0.5) * courtSlotW;
    const e0 = ce - courtW * 0.5;
    const e1 = ce + courtW * 0.5;
    addDrapedCap(buckets.roof, [[e0, cN0], [e1, cN0], [e1, cN1], [e0, cN1]], terrain, 0.070, innerCol, 2.5);

    // Crisp terrain-draped white court markings (yOff >= 0.088 m)
    addDrapedStripe(buckets.paint, e0, cN0, e1, cN0, 0.05, terrain, 0.090, lineCol, 4);
    addDrapedStripe(buckets.paint, e0, cN1, e1, cN1, 0.05, terrain, 0.090, lineCol, 4);
    addDrapedStripe(buckets.paint, e0, cN0, e0, cN1, 0.05, terrain, 0.090, lineCol, 8);
    addDrapedStripe(buckets.paint, e1, cN0, e1, cN1, 0.05, terrain, 0.090, lineCol, 8);
    addDrapedStripe(buckets.paint, e0 + 0.9, srvN0, e1 - 0.9, srvN0, 0.045, terrain, 0.090, lineCol, 3);
    addDrapedStripe(buckets.paint, e0 + 0.9, srvN1, e1 - 0.9, srvN1, 0.045, terrain, 0.090, lineCol, 3);
    addDrapedStripe(buckets.paint, ce, srvN0, ce, srvN1, 0.045, terrain, 0.090, lineCol, 5);

    // Tennis net posts + dark net + white top tape
    const nyL = terrain.heightAt(e0 - 0.3, midN);
    const nyR = terrain.heightAt(e1 + 0.3, midN);
    const nyM = (nyL + nyR) * 0.5;
    buckets.trim.prism(e0 - 0.3, midN, nyL, nyL + 1.07, 0.045, 0.045, 6, fenceCol, true);
    buckets.trim.prism(e1 + 0.3, midN, nyR, nyR + 1.07, 0.045, 0.045, 6, fenceCol, true);
    buckets.trim.box(ce, nyM + 0.52, -midN, courtW + 0.6, 0.84, 0.04, 0, netCol);
    buckets.panel.box(ce, nyM + 0.98, -midN, courtW + 0.6, 0.08, 0.06, 0, lineCol);
  }

  // Chain-link perimeter fence posts + top/mid rails around courts (3.0 m high)
  addPerimeterFence(buckets, apronRing, terrain, 3.0, 4.2, fenceCol);

  // 4 tall tennis court floodlight poles (visible in MWVwMj_rS6NZlps5nXhnvw)
  const lightCol = new THREE.Color(0xfff6dc);
  for (const [fe, fn] of tc.floodlights) {
    const fy = terrain.heightAt(fe, fn);
    buckets.trim.prism(fe, fn, fy - 0.1, fy + 8.6, 0.11, 0.075, 8, fenceCol, true);
    buckets.trim.box(fe, fy + 8.65, -fn, 0.18, 0.16, 1.45, 0, fenceCol);
    buckets.glow.box(fe + (fe < -795 ? 0.14 : -0.14), fy + 8.55, -fn, 0.12, 0.24, 1.15, 0, lightCol);
  }

  // 3. BPHA Outdoor Swimming Pool & Concrete Deck (west_south_satellite_grid.png 2026)
  buildOutdoorPool(buckets, terrain, BPHA_POOL);

  // 4. Shakespeare Dr lot entry safety railings & bench (MWVwMj_rS6NZlps5nXhnvw)
  const railCol = new THREE.Color(0x2c3034);
  const benchCol = new THREE.Color(0x3a6446);
  for (const [e0, n0, e1, n1] of [
    [-754.5, -603.5, -759.5, -602.0],
    [-752.0, -590.5, -756.5, -589.0],
  ]) {
    const rLen = Math.hypot(e1 - e0, n1 - n0);
    const yaw = Math.atan2(n1 - n0, e1 - e0);
    const ym = terrain.heightAt((e0 + e1) * 0.5, (n0 + n1) * 0.5);
    buckets.trim.box((e0 + e1) * 0.5, ym + 0.95, -((n0 + n1) * 0.5), rLen, 0.08, 0.08, yaw, railCol);
    buckets.trim.box((e0 + e1) * 0.5, ym + 0.48, -((n0 + n1) * 0.5), rLen, 0.06, 0.06, yaw, railCol);
    for (let k = 0; k <= 3; k++) {
      const pe = e0 + ((e1 - e0) * k) / 3, pn = n0 + ((n1 - n0) * k) / 3;
      const py = terrain.heightAt(pe, pn);
      buckets.trim.box(pe, py + 0.48, -pn, 0.08, 1.0, 0.08, yaw, railCol);
    }
  }
  const by = terrain.heightAt(-753.0, -605.0);
  buckets.trim.box(-753.0, by + 0.44, 605.0, 1.7, 0.10, 0.52, -0.35, benchCol);
  buckets.trim.box(-753.2, by + 0.78, 605.2, 1.7, 0.36, 0.08, -0.35, benchCol);
}

/**
 * Beechwood 2 outdoor swimming pool & unmapped 1-storey gable pool house off Old Post Crossing
 * (pano g5Q6GRcveznQfoHMdRfVAw 2025-05 + west_north_satellite_grid.png 2026).
 */
function buildBeechwood2Pool(buckets: EastBuckets, terrain: Terrain): void {
  const ph = BEECHWOOD2_POOL_HOUSE;
  const ring = orientedRectRing(ph.ce, ph.cn, ph.lenU, ph.widV, ph.yaw);
  const { minY, maxY } = ringTerrainRange(ring, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const eaveY = baseY + 3.0;
  const wallCol = new THREE.Color(0x7c705e);
  const roofCol = new THREE.Color(0x464440);
  const doorCol = new THREE.Color(0x3a4044);
  addRingWalls(buckets.siding, ring, foundY, eaveY, wallCol, 4, 2.5);
  addPitchedRoof(buckets.roof, ring, eaveY, 1.45, roofCol);
  // Front clerestory window & dark door facing the parking lot
  addWallBand(buckets.glass, ring[0], ring[1], 0.16, 0.56, baseY + 1.85, baseY + 2.65, 0.07, new THREE.Color(0x3c4e5c), 2, 1);
  addWallBand(buckets.trim, ring[0], ring[1], 0.66, 0.84, baseY + 0.04, baseY + 2.25, 0.08, doorCol, 1, 2);

  buildOutdoorPool(buckets, terrain, BEECHWOOD2_POOL);
}

function buildOutdoorPool(
  buckets: EastBuckets,
  terrain: Terrain,
  spec: {
    deckMinE: number; deckMaxE: number; deckMinN: number; deckMaxN: number;
    waterMinE: number; waterMaxE: number; waterMinN: number; waterMaxN: number;
  },
): void {
  const deckRing: Vec2[] = [
    [spec.deckMinE, spec.deckMinN],
    [spec.deckMaxE, spec.deckMinN],
    [spec.deckMaxE, spec.deckMaxN],
    [spec.deckMinE, spec.deckMaxN],
  ];
  const waterRing: Vec2[] = [
    [spec.waterMinE, spec.waterMinN],
    [spec.waterMaxE, spec.waterMinN],
    [spec.waterMaxE, spec.waterMaxN],
    [spec.waterMinE, spec.waterMaxN],
  ];
  addDrapedCap(buckets.roof, deckRing, terrain, 0.055, new THREE.Color(0xd2cec4), 2.5);
  addDrapedCap(buckets.roof, waterRing, terrain, 0.078, new THREE.Color(0x38a8d4), 2.2);
  addPerimeterFence(buckets, deckRing, terrain, 1.85, 3.8, new THREE.Color(0x32363a));
}

function addSlopedRail(
  buckets: EastBuckets,
  e0: number, y0: number, n0: number,
  e1: number, y1: number, n1: number,
  halfW: number,
  halfH: number,
  col: THREE.Color,
): void {
  const dx = e1 - e0, dn = n1 - n0;
  const len = Math.hypot(dx, dn);
  if (len < 0.05) return;
  const px = (-dn / len) * halfW, pn = (dx / len) * halfW;
  const a0: [number, number, number] = [e0 + px, y0 - halfH, -(n0 + pn)];
  const b0: [number, number, number] = [e0 - px, y0 - halfH, -(n0 - pn)];
  const c0: [number, number, number] = [e0 - px, y0 + halfH, -(n0 - pn)];
  const d0: [number, number, number] = [e0 + px, y0 + halfH, -(n0 + pn)];
  const a1: [number, number, number] = [e1 + px, y1 - halfH, -(n1 + pn)];
  const b1: [number, number, number] = [e1 - px, y1 - halfH, -(n1 - pn)];
  const c1: [number, number, number] = [e1 - px, y1 + halfH, -(n1 - pn)];
  const d1: [number, number, number] = [e1 + px, y1 + halfH, -(n1 + pn)];
  // 4 long faces of a true continuous sloped 3D rail beam (zero stair-stepping on hills!)
  buckets.trim.quad(d0, c0, c1, d1, col);
  buckets.trim.quad(b0, a0, a1, b1, col);
  buckets.trim.quad(a0, d0, d1, a1, col);
  buckets.trim.quad(c0, b0, b1, c1, col);
}

function addPerimeterFence(
  buckets: EastBuckets,
  ring: Vec2[],
  terrain: Terrain,
  height: number,
  postSpacing: number,
  col: THREE.Color,
): void {
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.round(len / postSpacing));
    for (let k = 0; k < steps; k++) {
      const t0 = k / steps, t1 = (k + 1) / steps;
      const e0 = a[0] + (b[0] - a[0]) * t0, n0 = a[1] + (b[1] - a[1]) * t0;
      const e1 = a[0] + (b[0] - a[0]) * t1, n1 = a[1] + (b[1] - a[1]) * t1;
      const y0 = terrain.heightAt(e0, n0);
      const y1 = terrain.heightAt(e1, n1);
      buckets.trim.prism(e0, n0, y0 - 0.1, y0 + height, 0.04, 0.04, 6, col, true);
      addSlopedRail(buckets, e0, y0 + height - 0.06, n0, e1, y1 + height - 0.06, n1, 0.03, 0.03, col);
      addSlopedRail(buckets, e0, y0 + height * 0.5, n0, e1, y1 + height * 0.5, n1, 0.025, 0.025, col);
    }
  }
}

/** Clair Lake north-shore limestone armourstone overlook & benches + Westmount Rd N cedar backyard fences. */
function buildParkAndBoulevardFeatures(buckets: EastBuckets, terrain: Terrain, pavement: PavementIndex): void {
  // Smooth matte limestone armourstone slabs along Clair Lake shore (roof bucket -> no concrete panel grid!)
  const stoneCol = new THREE.Color(0xc4c2b8);
  for (const [e, n, sx, sy, sz, yaw] of CLAIR_LAKE_OVERLOOK.boulders) {
    const y = terrain.heightAt(e, n);
    buckets.roof.box(e, y + sy * 0.32, -n, sx, sy, sz, yaw, stoneCol, 2, 2);
  }

  const woodCol = new THREE.Color(0x8a6c4c);
  const legCol = new THREE.Color(0x3a3d40);
  for (const [e, n, yaw] of CLAIR_LAKE_OVERLOOK.benches) {
    const y = terrain.heightAt(e, n);
    buckets.trim.box(e, y + 0.44, -n, 1.8, 0.09, 0.52, yaw, woodCol);
    buckets.trim.box(e - Math.sin(yaw) * 0.22, y + 0.78, -(n + Math.cos(yaw) * 0.22), 1.8, 0.34, 0.08, yaw, woodCol);
    for (const s of [-0.68, 0.68]) {
      buckets.trim.box(e + Math.cos(yaw) * s, y + 0.22, -(n + Math.sin(yaw) * s), 0.10, 0.44, 0.46, yaw, legCol);
    }
  }

  // Weathered cedar wooden backyard privacy fences along Westmount Rd N (strictly clear of roads & sidewalks)
  const fenceWood = new THREE.Color(0x9a8872);
  const fencePost = new THREE.Color(0x7a6a58);
  for (const f of WESTMOUNT_PRIVACY_FENCES) {
    for (let i = 0; i < f.pts.length - 1; i++) {
      const [e0, n0] = f.pts[i], [e1, n1] = f.pts[i + 1];
      const len = Math.hypot(e1 - e0, n1 - n0);
      const segs = Math.max(2, Math.ceil(len / 3.2));
      const yaw = Math.atan2(n1 - n0, e1 - e0);
      for (let k = 0; k < segs; k++) {
        const t0 = k / segs, t1 = (k + 1) / segs;
        const se = e0 + (e1 - e0) * ((t0 + t1) * 0.5);
        const sn = n0 + (n1 - n0) * ((t0 + t1) * 0.5);
        if (pavement.inPathMask(se, sn, MASK_ALL_PATHS, 3.5)) continue;
        const sy = terrain.heightAt(se, sn);
        buckets.siding.box(se, sy + 0.92, -sn, len / segs + 0.06, 1.95, 0.12, yaw, fenceWood, 2, 2);
        const pe = e0 + (e1 - e0) * t0, pn = n0 + (n1 - n0) * t0;
        const py = terrain.heightAt(pe, pn);
        buckets.trim.box(pe, py + 0.98, -pn, 0.16, 2.08, 0.16, yaw, fencePost);
      }
    }
  }
}

/**
 * Beechwood / Westmount executive suburban detached houses & backyard sheds, styled from
 * May 2025 Street View across Academy Cres, Old Post Rd, Longfellow Dr, Shakespeare Dr,
 * Lions Ct, and Algonquin Dr, using per-house roof colors sampled from zoom-17 Google Maps satellite.
 */
function buildSuburbanHouse(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const area = Math.abs(ringArea(ccw));
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const h = hashId(b.id);
  const roofHex = WMS_HOUSE_ROOFS[b.id] ?? 0x4e4a46;
  const roofCol = new THREE.Color(roofHex);

  // Small backyard sheds / detached garages (< 45 m2)
  if (area < 45) {
    const shedCols = [0x9e8d78, 0x8d887e, 0xb8b2a6, 0x7a6c5e];
    const eaveY = baseY + (area < 18 ? 2.35 : 2.85);
    addRingWalls(buckets.siding, ccw, foundY, eaveY, new THREE.Color(shedCols[h % shedCols.length]), 3, 2.5);
    addPitchedRoof(buckets.roof, ccw, eaveY, area < 18 ? 0.85 : 1.15, roofCol);
    return;
  }

  const [ce, cn] = ringCentroid(ccw);
  const isLionsCt = ce > -710 && ce < -590 && cn > -455 && cn < -290;
  // Lions Ct is almost entirely newer 2-storey brick homes; broader Beechwood is ~65% 2-storey, ~35% 1-storey ranch/split
  const isTwoStorey = isLionsCt || area > 205 || (h % 100) < 62;
  const floors = isTwoStorey ? 2 : 1;
  const eaveH = isTwoStorey ? (5.7 + ((h >> 4) % 8) * 0.10) : (3.65 + ((h >> 4) % 6) * 0.12);
  const eaveY = baseY + eaveH;
  const ridgeH = Math.min(3.1, Math.max(1.75, Math.sqrt(area) * 0.165));

  const brickCols = [0xa4664e, 0xc2a282, 0xb28662, 0x90604c, 0xab745c, 0xccb494];
  const sidingCols = [0xd8d2c4, 0xc4c0b4, 0xb8c0c6, 0xb4bca8, 0xe2dcd0];
  const trimCols = [0xe8e5dc, 0x4c443c, 0xd8d2c4, 0x5c544c];
  const garageCols = [0xdcd6ca, 0xc8c0b0, 0x8e7c6a, 0xe4e0d8];
  const glassCol = new THREE.Color(0x425666);

  const brickCol = new THREE.Color(brickCols[h % brickCols.length]);
  const sidingCol = new THREE.Color(sidingCols[(h >> 3) % sidingCols.length]);
  const trimCol = new THREE.Color(trimCols[(h >> 6) % trimCols.length]);
  const garageCol = new THREE.Color(garageCols[(h >> 8) % garageCols.length]);

  const styleKind = (h >> 10) % 4;
  // 0, 1: full brick | 2: brick 1st floor + light siding/tudor 2nd floor | 3: full siding
  if (isTwoStorey && styleKind === 2) {
    const splitY = baseY + 2.95;
    addRingWalls(buckets.brick, ccw, foundY, splitY, brickCol, 4.5, 3);
    addRingWalls(buckets.siding, ccw, splitY, eaveY, sidingCol, 4.5, 3);
    addRoofCoping(buckets.trim, ccw, splitY, 0.12, 0.10, trimCol);
  } else if (styleKind === 3 && !isLionsCt) {
    addRingWalls(buckets.siding, ccw, foundY, eaveY, sidingCol, 4.5, 3);
  } else {
    addRingWalls(buckets.brick, ccw, foundY, eaveY, brickCol, 4.5, 3);
  }

  // Closed-eave pitched shingle roof matching real Google Maps satellite color
  addPitchedRoof(buckets.roof, ccw, eaveY, ridgeH, roofCol);

  // Subtle brick chimney on ~45% of houses
  if ((h & 1) === 0 && area > 130) {
    buckets.brick.box(ce + 1.2, eaveY + ridgeH * 0.55, -(cn - 0.8), 0.78, ridgeH + 1.35, 0.78, 0, brickCol, 2, 2);
  }

  // Residential windows & one attached double garage door on the longest street-side edge
  let bestGarageEdge = -1, bestGarageLen = 0;
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    if (len > bestGarageLen && len >= 5.2) {
      bestGarageLen = len;
      bestGarageEdge = i;
    }
  }

  const floorH = eaveH / floors;
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    if (len < 3.8) continue;

    const isGarageFace = i === bestGarageEdge && area >= 120;
    const bayW = 3.5;
    const bayCount = Math.max(1, Math.floor((len - 1.2) / bayW));
    const baySpan = (len - 1.2) / bayCount;

    for (let f = 0; f < floors; f++) {
      const fy0 = baseY + f * floorH;
      const sill = fy0 + 0.95;
      const head = fy0 + floorH - 0.58;
      if (head <= sill + 0.35) continue;

      for (let k = 0; k < bayCount; k++) {
        // Place double garage door on ground-floor outer bay of the garage face
        if (isGarageFace && f === 0 && k === 0 && len >= 6.8) {
          const gU0 = 0.75 / len;
          const gU1 = Math.min(0.46, (0.75 + 4.4) / len);
          if (gU1 > gU0 + 0.05) {
            addWallBand(buckets.panel, a, ptB, gU0, gU1, baseY + 0.04, baseY + 2.25, 0.07, garageCol, 2, 2);
            addWallBand(buckets.trim, a, ptB, gU0 - 0.01, gU1 + 0.01, baseY + 2.25, baseY + 2.38, 0.10, trimCol, 2, 1);
            continue;
          }
        }
        const u0 = (0.6 + k * baySpan + 0.72) / len;
        const u1 = (0.6 + (k + 1) * baySpan - 0.72) / len;
        if (u1 <= u0 + 0.02) continue;
        addWallBand(buckets.trim, a, ptB, u0 - 0.012, u1 + 0.012, sill - 0.08, head + 0.08, 0.045, trimCol, 2, 2);
        addWallBand(buckets.glass, a, ptB, u0, u1, sill, head, 0.07, glassCol, 1.8, 1.8);
      }
    }
  }
}

export interface WestmountSouthResult {
  group: THREE.Group;
  handledIds: Set<string>;
  handledParkingIds: Set<string>;
}

export function buildWestmountSouthLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  maxAnisotropy = 8,
): WestmountSouthResult {
  const group = new THREE.Group();
  group.name = "westmount-south-landmarks";
  const handledIds = new Set<string>(WMS_BLDG_SET);
  const handledParkingIds = new Set<string>(WMS_PARKING_IDS);
  const buckets = makeEastBuckets();

  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= WMS_MIN_E - 20 && e <= WMS_MAX_E + 20 && n >= WMS_MIN_N - 20 && n <= WMS_MAX_N + 20),
  );
  const neighborRings = nearBuildings.map((b) => b.footprint);
  const districtBuildings: Building[] = [];
  let bphaClubhouse: Building | undefined;

  for (const b of world.buildings) {
    if (!WMS_BLDG_SET.has(b.id)) continue;
    districtBuildings.push(b);

    if (b.id === "w67691550") {
      build200Shakespeare(b, buckets, terrain);
    } else if (b.id === "w43250613") {
      buildResurrectionCollege(b, buckets, terrain, pavement);
    } else if (TOWNHOUSE_IDS.has(b.id)) {
      buildTownhouseRow(b, buckets, terrain);
    } else if (b.id === "w760113242") {
      bphaClubhouse = b;
    } else {
      buildSuburbanHouse(b, buckets, terrain);
    }
  }

  // Unmapped-in-OSM park & recreation features verified on Google Maps satellite + Street View
  buildBPHAComplex(bphaClubhouse, buckets, terrain);
  buildBeechwood2Pool(buckets, terrain);
  buildParkAndBoulevardFeatures(buckets, terrain, pavement);

  // Entrances on OSM-connected buildings (Resurrection College main entry + 200 Shakespeare west exit;
  // skip 200 Shakespeare's main entrance at (22.8, -733.9) which already has its bespoke brick vestibule)
  const entranceBldgs = districtBuildings.filter((b) => b.id === "w43250613" || b.id === "w67691550");
  const filteredWorld: WorldData = {
    ...world,
    entrances: (world.entrances ?? []).filter((ent) => Math.hypot(ent.pos[0] - 22.8, ent.pos[1] - -733.9) > 3.0),
    paths: world.paths.filter((p) => !p.points.some(([pe, pn]) => Math.hypot(pe - 22.8, pn - -733.9) < 2.0)),
  };
  buildDistrictEntrances(entranceBldgs, filteredWorld, buckets, terrain, neighborRings);

  // All 5 parking lots on flat horizontal pads with continuous curbs, 90-deg stall lines & SAT-separated cars
  const wmsLots = parking.filter((l) => WMS_PARKING_IDS.has(l.id));
  buildEastParkingLots(wmsLots, buckets, pavement, terrain, nearBuildings, 742100);

  // Combine Street-View-surveyed hero trees + zoom-17 Google Maps satellite tree crowns
  const inRecFeature = (e: number, n: number): boolean => {
    // BPHA tennis courts & pool deck
    if (e >= BPHA_TENNIS_COURTS.minE - 3 && e <= BPHA_POOL.deckMaxE + 3 && n >= BPHA_TENNIS_COURTS.minN - 3 && n <= BPHA_POOL.deckMaxN + 3) {
      return true;
    }
    // Beechwood 2 pool & unmapped pool house
    if (e >= BEECHWOOD2_POOL.deckMinE - 3 && e <= -1052 && n >= BEECHWOOD2_POOL.deckMinN - 3 && n <= -448) {
      return true;
    }
    // Resurrection College community garden beds
    if (e >= RESURRECTION_GARDEN_BEDS.minE - 2 && e <= RESURRECTION_GARDEN_BEDS.maxE + 2 && n >= RESURRECTION_GARDEN_BEDS.minN - 2 && n <= RESURRECTION_GARDEN_BEDS.maxN + 2) {
      return true;
    }
    // Keep Westmount Rd N & Longfellow Dr SE traffic signal & overhead green sign unobstructed
    if (Math.hypot(e - -186.0, n - -542.0) < 9.0) {
      return true;
    }
    return false;
  };

  const kindByCode: TreeKind[] = ["broad", "pine", "spruce"];
  const allTrees: SurveyedTree[] = WMS_SURVEYED_TREES.filter(
    (t) => !pavement.inPathMask(t.e, t.n, MASK_ALL_PATHS, 2.0) && !inRecFeature(t.e, t.n),
  );
  for (const [e, n, kc, h] of WMS_SAT_TREES) {
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 2.2)) continue;
    if (inRecFeature(e, n)) continue;
    if (allTrees.some((t) => Math.hypot(t.e - e, t.n - n) < 8.5)) continue;
    allTrees.push({ e, n, kind: kindByCode[kc] ?? "broad", h, note: "Google Maps satellite canopy 2026" });
  }
  buildSurveyedTrees(allTrees, buckets, pavement, terrain, nearBuildings, wmsLots, 913400);

  finalizeEastBuckets(buckets, group, "westmount-south", maxAnisotropy);

  // Precompute open creek segments (Clair Creek) so lawn grass stays off creek channels
  const creekSegs: [Vec2, Vec2][] = [];
  for (const ww of world.waterways ?? []) {
    if (ww.tunnel) continue;
    for (let i = 0; i < ww.points.length - 1; i++) {
      const a = ww.points[i], b = ww.points[i + 1];
      if (Math.max(a[0], b[0]) < WMS_MIN_E - 10 || Math.min(a[0], b[0]) > WMS_MAX_E + 10) continue;
      if (Math.max(a[1], b[1]) < WMS_MIN_N - 10 || Math.min(a[1], b[1]) > WMS_MAX_N + 10) continue;
      creekSegs.push([a, b]);
    }
  }
  const nearCreek = (e: number, n: number): boolean => {
    for (let i = 0; i < creekSegs.length; i++) {
      const [a, b] = creekSegs[i];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const l2 = dx * dx + dy * dy;
      let t = l2 > 1e-6 ? ((e - a[0]) * dx + (n - a[1]) * dy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      const px = a[0] + dx * t - e, py = a[1] + dy * t - n;
      if (px * px + py * py < 20.0) return true;
    }
    return false;
  };

  // District lawn grass strictly south of Westmount Rd N & west of University Ave W
  const grass = buildDistrictGrass(
    "westmount-south-lawn-grass",
    WMS_MIN_E, WMS_MAX_E, WMS_MIN_N, WMS_MAX_N,
    1.95, 773917, world, nearBuildings, wmsLots, pavement, terrain,
    (e, n) => {
      if (!isInWestmountSouth(e, n, 4.0)) return true;
      if (inRecFeature(e, n)) return true;
      if (nearCreek(e, n)) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
