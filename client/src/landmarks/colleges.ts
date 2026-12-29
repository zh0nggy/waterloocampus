import { site } from "../a05Site";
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
 * University Colleges District, Health Services, Minota Hagey Residence & Laurel Creek Green Belt:
 * Bounded by Westmount Rd N (SW), University Ave W (SE), Ring Road West/South (E/N), and V1 Green ravine (NW).
 *
 * 15 OSM building IDs modeled side-by-side to 2014–2025 Google Street View & 2026 Google Maps Satellite:
 *   - Renison University College (w1246717243, 3 parts): North Academic Centre (buff split-face limestone,
 *     smooth cream precast west wall, seafoam horizontal ribbon glass & 2-storey silver/glass entry pavilion),
 *     Central Great Hall / Lusi Wong Library (rustic fieldstone, light precast south academic wing & tall
 *     white-grey chimney), and East/SE Residence Wings (rustic fieldstone + vertical white window bays).
 *   - St. Jerome's University:
 *       * Residence Buildings (w440380006, 3 parts): 7-storey & 3-storey modern red-brown brick + dark charcoal
 *         horizontal spandrel bands, white-column ground-floor glass lobby, elevated charcoal mechanical core.
 *       * Academic Centre SJ2 (w382758901): 3-storey smooth terracotta-rust brick monolith (blank west wall),
 *         full-height dark-framed glass north atrium & 3 flagpoles.
 *       * Sweeney / Siegfried Hall (w43250612, 2 parts): 2- & 3-storey warm brown brick + central grey
 *         standing-seam curved barrel-vault roof.
 *       * SJ1 South Wing / Ryan Hall (w43250618): brown brick with bronze-taupe standing-seam mansard overhang
 *         over cream concrete piers & dark recessed glazing.
 *       * Notre Dame Chapel / East Hall (w43250623): 2-storey warm brown brick + low-pitched dark brown hip roof.
 *   - United College (formerly St. Paul's University College):
 *       * Main Building (w43250608, 3 parts): pale precast circular rotunda entry portico, 2-storey silver/glass
 *         atrium & dark chocolate-brown brick central/west wings (3-storey west wing with corner glass stairwell).
 *       * Graduate Apartments (w102691857, 2 parts): 6-storey 4-bay stepped hillside slab climbing 5.9 m from east
 *         (warm brown brick) to west (bright off-white stucco/panel over uphill brick base).
 *       * Green Wing (w423464593): 6-storey dark bronze-brown brick/panel modern tower with crisp white bands
 *         and east vertical glazed lounge strip.
 *   - Conrad Grebel University College:
 *       * Main Complex (w43250610): iconic pleated white folded-plate sawtooth gable roof over 2-storey glazed
 *         NW bar, projecting 1-storey red-brown brick commons, cantilevered 3-storey curved pale-limestone SW
 *         pavilion with narrow dark vertical windows over white columns, and 3-storey golden-tan brick east wing
 *         with alternating crisp white window bays & blank brick east end-wall.
 *       * North Apartments (w130345096): 2-storey warm buff brick with projecting white-stucco gabled central bay.
 *       * Heritage Fieldstone House (w144575020): Waterloo Mennonite fieldstone walls + dark shingle pitched roof.
 *   - Minota Hagey Residence (w43250609): 3-storey earthy-brown brick stepped cluster with horizontal clerestory
 *     ribbon windows, dark vertical corner slots, and SE concrete retaining-wall terrace & railing.
 *   - Health Services (w43250611): board-formed pale limestone/concrete south clinic wing with corrugated silver
 *     upper monitor, champagne-bronze & glass 2-storey atrium, tall west concrete elevator tower, and north
 *     bronze-fascia wing projecting on a concrete retaining wall above Strauss Lake.
 *   - Ring Rd / Laurel Creek Gazebo (w1584851119 & w1246720473): 1-storey white screened garden gazebo.
 *
 * Green Areas, Bridges & Site Features (2026 Google Maps Satellite + Street View):
 *   - 4 signature UW Laurel Creek pedestrian bridges (paver deck, outward-splayed galvanized steel stanchions,
 *     5 stainless horizontal rails & heavy angled cedar timber cap rails)
 *   - V1 Green recreation soccer pitch (terrain-draped white pitch markings + twin tubular steel goals)
 *   - Laurel Creek trail wooden park benches on concrete pads & wooden picnic tables
 *   - All 13 campus parking lots on 100% flat horizontal pads with continuous curbs, stall markings & cars
 *   - 321 Google-Maps-satellite surveyed trees + district lawn grass
 */

const COLLEGES_IDS = {
  renison: "w1246717243",
  sjuMain: "w43250612",
  sjuSouth: "w43250618",
  sjuChapel: "w43250623",
  sjuSJ2: "w382758901",
  sjuRes: "w440380006",
  unitedMain: "w43250608",
  unitedGrad: "w102691857",
  unitedGreen: "w423464593",
  grebelMain: "w43250610",
  grebelApt: "w130345096",
  grebelStone: "w144575020",
  minotaHagey: "w43250609",
  healthServices: "w43250611",
  gazeboA: "w1584851119",
  gazeboB: "w1246720473",
} as const;

const COLLEGES_BLDG_SET = new Set<string>(Object.values(COLLEGES_IDS));

const COLLEGES_PARKING_IDS = new Set<string>([
  "w137182373",  // Renison West / Westmount lot
  "w137182374",  // Renison South lot
  "w137280116",  // United College West lot
  "w130345072",  // United / Conrad Grebel shared lot
  "w137280131",  // Conrad Grebel East lot
  "w156032529",  // Minota Hagey Residence Lot N
  "w175807862",  // Health Services south lot
  "w573764364",  // Renison / UW Campus Ln north strip lot
  "w574197214",  // St. Jerome's NW lot
  "w574226601",  // Health Services SE strip lot
  "w574226614",  // St. Jerome's Lot B main
  "w574226615",  // St. Jerome's Lot B west bay
  "w1576201353", // St. Jerome's south-west small service lot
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

/** V1 Green open recreation soccer pitch (measured from 02_north_ren_sju_hs_satellite_overlay.png 2026 + pano IBQqhDPod_oNfB-UbDaKsg 2025-05). */
const V1_GREEN_PITCH = {
  ce: -355.0,
  cn: 43.0,
  /** Pitch long axis runs SSW->NNE at ~57 deg CCW from East (approx [-385,22]..[-325,62] -> direction [0.545, 0.839]). */
  yaw: 0.995, // rad CCW from East along length
  lenU: 74.0,
  widV: 38.0,
  note: "V1 Green soccer field & twin white goals (satellite 2026 + pano IBQqhDPod_oNfB-UbDaKsg 2025-05)",
};

/** Wooden park benches on concrete pads & wooden picnic tables along Laurel Creek green belt (panos XiuXF1UUY7qnVTDWPMiFAw 2025-05, N5etluKF_3FdZhQWdn8ECA 2014-09). */
const LAUREL_BENCHES: { e: number; n: number; yaw: number; note: string }[] = [
  { e: -80.0,  n: -252.0, yaw: 1.48, note: "Ring Rd west lawn bench facing Laurel Creek (XiuXF1UUY7qnVTDWPMiFAw 2025-05)" },
  { e: -102.0, n: -215.0, yaw: 1.55, note: "Laurel Creek east bank bench (XiuXF1UUY7qnVTDWPMiFAw 2025-05)" },
  { e: -158.0, n: -34.0,  yaw: 0.40, note: "Health Services / Laurel Creek lawn bench (N5etluKF_3FdZhQWdn8ECA 2014-09)" },
  { e: -193.0, n:  27.0,  yaw: 2.15, note: "Strauss Lake south trail bench (KgTAv9Brlx9mq8ggC0rktA 2014-09)" },
  { e: -149.0, n: -306.0, yaw: 0.15, note: "United College circular creek overlook bench (satellite 2026)" },
  { e: -42.0,  n: -508.0, yaw: 0.70, note: "Conrad Grebel / Laurel Lake south bench (satellite 2026)" },
  { e:  22.0,  n: -485.0, yaw: -0.60, note: "Minota Hagey north lawn bench (satellite 2026)" },
];

const LAUREL_PICNIC_TABLES: { e: number; n: number; yaw: number; note: string }[] = [
  { e: -95.0,  n: -268.0, yaw: 0.35, note: "Laurel Creek east lawn picnic table S (XiuXF1UUY7qnVTDWPMiFAw 2025-05)" },
  { e: -108.0, n: -258.0, yaw: -0.20, note: "Laurel Creek east lawn picnic table N (XiuXF1UUY7qnVTDWPMiFAw 2025-05)" },
  { e: -162.0, n: -212.0, yaw: 0.80, note: "St. Jerome's south chapel lawn picnic table" },
  { e: -222.0, n: -318.0, yaw: 0.50, note: "United College south lawn picnic table (-1eZwOYkUMcHV1zciDG3_Q 2014-09)" },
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

// ---------- Individual Landmark Builders ----------

/**
 * 1. Renison University College (w1246717243, 3 OSM parts)
 * Verified from May 2025 Street View (fZwugEEn4dSzcASkNgs-_g, IWpceKpT-9TCA9N00th-hw),
 * Oct 2020 (ZP4wV5Q4AW9L41iL8-M7vg), and July 2019 (m6ltr9jYRepKIoFQ-aOpqg).
 */
function buildRenison(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const parts = b.parts && b.parts.length >= 3 ? b.parts : [{ footprint: b.footprint, height: 10 }];
  const stoneWarm = new THREE.Color(0x9b8d7b);
  const limestoneLight = new THREE.Color(0xc9bfa9);
  const creamPrecast = new THREE.Color(0xe3dfd6);
  const southPanel = new THREE.Color(0xd2cdc3);
  const whiteTrim = new THREE.Color(0xe8e6e0);
  const silverTrim = new THREE.Color(0xc2c8ce);
  const glassCol = new THREE.Color(0x6e8b9c);
  const seafoamGlass = new THREE.Color(0x6c9691);
  const roofLight = new THREE.Color(0xd2d4d6);
  const roofMid = new THREE.Color(0x888b8e);

  for (let pi = 0; pi < parts.length; pi++) {
    const ring = ensureCCW(parts[pi].footprint);
    const { minY, medY, maxY } = ringTerrainRange(ring, terrain);

    if (pi === 2) {
      // North Academic Centre (modern 3-storey buff split-face limestone + cream precast west wall)
      const baseY = maxY + 0.04;
      const floors = 3;
      const floorH = 3.65;
      const roofY = baseY + floors * floorH;
      buildCustomMass(ring, baseY, minY - 2.4, roofY, buckets.brick, limestoneLight, roofMid, silverTrim, buckets, (a, b2, nx, _ny, len) => {
        if (len < 2.2) return;
        // West wall facing UW Campus Ln has smooth pale cream precast on its north half (ZP4wV5Q4AW9L41iL8-M7vg)
        if (nx < -0.65 && (a[1] + b2[1]) * 0.5 > -130) {
          addWallBand(buckets.panel, a, b2, 0, 1, minY - 1.0, roofY, 0.03, creamPrecast, 5, 4);
          return;
        }
        // Horizontal narrow seafoam-green spandrel ribbon windows on east/north/south faces
        addEdgeWindows(buckets, a, b2, baseY, floors, floorH, "ribbon", seafoamGlass, silverTrim, undefined, 0, 3.2);
      }, 0.45);

      // Street-View-verified 2-storey brushed-silver aluminum & glass projecting entrance pavilion on east loop
      // (pano m6ltr9jYRepKIoFQ-aOpqg 2019-07)
      const entE = -352.0, entN = -138.0;
      const entY = terrain.heightAt(entE, entN);
      const entRing = orientedRectRing(entE, entN, 7.6, 5.2, -0.17);
      buildCustomMass(entRing, entY, entY - 2.0, entY + 7.2, buckets.panel, silverTrim, roofMid, silverTrim, buckets, (a, b2, nx, ny, len) => {
        if ((nx > 0.3 || ny > 0.3) && len > 3.5) {
          // Ground floor double glass entrance + upper glazed foyer
          addWallBand(buckets.glass, a, b2, 0.12, 0.88, entY + 0.1, entY + 3.2, 0.07, glassCol, 2.0, 2.2);
          addWallBand(buckets.panel, a, b2, 0.02, 0.98, entY + 3.3, entY + 4.05, 0.18, silverTrim);
          addWallBand(buckets.glass, a, b2, 0.12, 0.88, entY + 4.15, entY + 6.7, 0.07, glassCol, 2.0, 2.0);
        }
      }, 0.36);
    } else if (pi === 1) {
      // West & Central Great Hall / Lusi Wong Library (sprawls across 5.6 m hill — step ground datum cleanly)
      const baseY = medY + 1.0;
      const floors = 3;
      const floorH = 3.35;
      const roofY = Math.max(maxY + 7.4, baseY + floors * floorH);
      buildCustomMass(ring, baseY, minY - 2.6, roofY, buckets.brick, stoneWarm, roofLight, whiteTrim, buckets, (a, b2, _nx, ny, len) => {
        if (len < 2.6) return;
        const midN = (a[1] + b2[1]) * 0.5;
        const locY = Math.max(terrain.heightAt(a[0], a[1]), terrain.heightAt(b2[0], b2[1])) + 0.1;
        const availH = roofY - locY;
        const fCount = Math.max(1, Math.min(3, Math.floor(availH / 3.3)));
        // South-facing academic facade has light grey precast panel bays (IWpceKpT-9TCA9N00th-hw 2025-05)
        if (ny < -0.55 && midN < -185) {
          addWallBand(buckets.panel, a, b2, 0.04, 0.96, locY, roofY - 0.1, 0.03, southPanel, 4, 3.5);
          addEdgeWindows(buckets, a, b2, locY, fCount, Math.min(3.35, availH / fCount), "punched", glassCol, whiteTrim, undefined, 0, 3.0);
        } else {
          addEdgeWindows(buckets, a, b2, locY, fCount, Math.min(3.35, availH / fCount), "punched", glassCol, whiteTrim, undefined, 0, 3.4);
        }
      }, 0.40);

      // Tall iconic white-grey masonry chimney visible from Westmount Rd N (fZwugEEn4dSzcASkNgs-_g & IWpceKpT-9TCA9N00th-hw)
      buckets.panel.box(-378.0, roofY + 3.2, 172.0, 2.2, 6.8, 1.9, 0.17, creamPrecast, 3, 3);
      buckets.trim.box(-378.0, roofY + 6.7, 172.0, 2.5, 0.3, 2.2, 0.17, silverTrim);
    } else {
      // part[0]: South-East & East Residence Wings (2-storey rustic fieldstone + vertical white window bays)
      const baseY = medY + 0.8;
      const roofY = Math.max(maxY + 6.8, baseY + 7.6);
      buildCustomMass(ring, baseY, minY - 2.6, roofY, buckets.brick, stoneWarm, roofLight, whiteTrim, buckets, (a, b2, _nx, _ny, len) => {
        if (len < 3.0) return;
        const locY = Math.max(terrain.heightAt(a[0], a[1]), terrain.heightAt(b2[0], b2[1])) + 0.1;
        const availH = roofY - locY;
        const fCount = Math.max(1, Math.min(2, Math.floor(availH / 3.2)));
        addEdgeWindows(buckets, a, b2, locY, fCount, Math.min(3.4, availH / fCount), "verticalStrips", glassCol, whiteTrim, whiteTrim, 0, 3.5);
      }, 0.38);
    }
  }
}

/**
 * 2. St. Jerome's University Residence Buildings (w440380006, 3 parts)
 * Verified from July 2019 (m6ltr9jYRepKIoFQ-aOpqg) and Oct 2020 (XrNe_lYMs_KTbDHnf9Xq1A).
 */
function buildSJUResidence(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const parts = b.parts && b.parts.length >= 3 ? b.parts : [{ footprint: b.footprint, height: 24.5 }];
  const redBrick = new THREE.Color(0xaa6250);
  const charcoal = new THREE.Color(0x3f454b);
  const darkTrim = new THREE.Color(0x34393f);
  const whiteCol = new THREE.Color(0xe6e5e0);
  const glassCol = new THREE.Color(0x698899);
  const roofCol = new THREE.Color(0x6c7176);

  for (let pi = 0; pi < parts.length; pi++) {
    const ring = ensureCCW(parts[pi].footprint);
    const { minY, maxY } = ringTerrainRange(ring, terrain);
    const baseY = maxY + 0.04;

    if (pi === 0) {
      // 7-storey main residence wing with white-column glass ground lobby & elevated charcoal central core
      const floors = 7;
      const floorH = 3.45;
      const roofY = baseY + floors * floorH;
      buildCustomMass(ring, baseY, minY - 2.4, roofY, buckets.brick, redBrick, roofCol, darkTrim, buckets, (a, b2, nx, ny, len) => {
        if (len < 3.0) return;
        // Ground floor full-height glass lobby along NE/SW long facades
        addWallBand(buckets.panel, a, b2, 0.01, 0.99, baseY, baseY + floorH * 0.95, 0.03, charcoal);
        addWallBand(buckets.glass, a, b2, 0.04, 0.96, baseY + 0.15, baseY + floorH * 0.88, 0.07, glassCol, 2.2, 2.4);
        // White lobby columns along NE facade facing Lot B (XrNe_lYMs_KTbDHnf9Xq1A)
        if (nx > 0.3 || ny > 0.3) {
          const cols = Math.max(2, Math.floor(len / 5.0));
          for (let c = 0; c <= cols; c++) {
            const t = 0.06 + (0.88 * c) / cols;
            const ce = a[0] + (b2[0] - a[0]) * t + nx * 0.28;
            const cn = a[1] + (b2[1] - a[1]) * t + ny * 0.28;
            buckets.panel.prism(ce, cn, baseY, baseY + floorH, 0.24, 0.24, 8, whiteCol, false);
          }
        }
        // Floors 2..7: continuous charcoal horizontal window bands with bright punched glass panes
        addEdgeWindows(buckets, a, b2, baseY, floors, floorH, "modernBand", glassCol, darkTrim, charcoal, 1, 3.4);
      }, 0.45);

      // Iconic tall dark charcoal-grey central mechanical/stair core rising ~4.2 m strictly inside the roof footprint
      const coreRing = orientedRectRing(-307.5, -125.5, 13.5, 6.8, -0.78);
      buildCustomMass(coreRing, roofY - 1.5, roofY - 1.5, roofY + 4.0, buckets.panel, charcoal, roofCol, darkTrim, buckets, undefined, 0.30);
    } else if (pi === 1) {
      // 1-storey glass & charcoal lobby link
      const roofY = baseY + 4.4;
      buildCustomMass(ring, baseY, minY - 2.4, roofY, buckets.panel, charcoal, roofCol, darkTrim, buckets, (a, b2, _nx, _ny, len) => {
        if (len < 3.0) return;
        addWallBand(buckets.glass, a, b2, 0.08, 0.92, baseY + 0.2, roofY - 0.45, 0.07, glassCol, 2.4, 2.8);
      }, 0.35);
    } else {
      // 3-storey SE residence wing
      const floors = 3;
      const floorH = 3.45;
      const roofY = baseY + floors * floorH;
      buildCustomMass(ring, baseY, minY - 2.4, roofY, buckets.brick, redBrick, roofCol, darkTrim, buckets, (a, b2, _nx, _ny, len) => {
        if (len < 3.0) return;
        addEdgeWindows(buckets, a, b2, baseY, floors, floorH, "modernBand", glassCol, darkTrim, charcoal, 0, 3.4);
      }, 0.40);
    }
  }
}

/**
 * 3. St. Jerome's Academic Centre SJ2 (w382758901)
 * Verified from Oct 2020 Street View (D5heSNit6O_yXsqwVRhA1w) & May 2025 (Yf_xzmo9f11gzn7YKyF_Uw).
 */
function buildSJUSJ2(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ring, terrain);
  const baseY = maxY + 0.04;
  const floors = 3;
  const floorH = 3.85;
  const roofY = baseY + floors * floorH;
  const rustBrick = new THREE.Color(0xb66854);
  const charcoal = new THREE.Color(0x3a3f45);
  const glassCol = new THREE.Color(0x6b8c9d);
  const roofCol = new THREE.Color(0x767a7e);

  buildCustomMass(ring, baseY, minY - 2.4, roofY, buckets.brick, rustBrick, roofCol, charcoal, buckets, (a, b2, nx, ny, len) => {
    if (len < 3.0) return;
    // West facade facing Lot B is a dramatic monolithic windowless rust-brick wall (D5heSNit6O_yXsqwVRhA1w)
    if (nx < -0.75) return;
    // North facade: west 55% is solid rust-brick auditorium block; east 45% is full-height recessed glass atrium!
    if (ny > 0.70 && len > 20) {
      addWallBand(buckets.panel, a, b2, 0.04, 0.36, baseY, roofY, 0.04, charcoal);
      addWallBand(buckets.glass, a, b2, 0.06, 0.34, baseY + 0.15, roofY - 0.3, 0.08, glassCol, 2.2, 3.2);
      return;
    }
    // East & south academic faces have dark charcoal ribbon glazing
    addEdgeWindows(buckets, a, b2, baseY, floors, floorH, "ribbon", glassCol, charcoal, undefined, 0, 3.5);
  }, 0.45);

  // 3 signature flagpoles on north entry plaza (D5heSNit6O_yXsqwVRhA1w 2020-10)
  const poleCol = new THREE.Color(0xd2d6da);
  const baseCol = new THREE.Color(0xbbbcb8);
  const flagCols = [new THREE.Color(0xc82c2c), new THREE.Color(0xdedbd2), new THREE.Color(0x28568a)];
  const poles: Vec2[] = [[-207.5, -52.5], [-210.5, -52.0], [-213.5, -51.5]];
  for (let i = 0; i < poles.length; i++) {
    const [pe, pn] = poles[i];
    const py = terrain.heightAt(pe, pn);
    buckets.trim.prism(pe, pn, py - 0.1, py + 0.5, 0.28, 0.24, 8, baseCol, true);
    buckets.trim.prism(pe, pn, py + 0.5, py + 9.2, 0.07, 0.045, 8, poleCol, true);
    buckets.panel.box(pe + 0.65, py + 8.3, -pn, 1.25, 0.75, 0.05, 0.15, flagCols[i]);
  }
}

/**
 * 4. St. Jerome's Main (w43250612, 2 parts), SJ1 South Wing (w43250618), and Notre Dame Chapel (w43250623).
 * Verified from Oct 2020 (XrNe_lYMs_KTbDHnf9Xq1A) and Sept 2014 (WtMHmvTARlhunvCWhebKJQ).
 */
function buildSJUHistoric(
  mainB: Building | undefined,
  southB: Building | undefined,
  chapelB: Building | undefined,
  buckets: EastBuckets,
  terrain: Terrain,
): void {
  const warmBrick = new THREE.Color(0xa07864);
  const creamPrecast = new THREE.Color(0xdcd6c8);
  const whiteTrim = new THREE.Color(0xe6e4de);
  const bronzeMansard = new THREE.Color(0x7c7061);
  const darkRoof = new THREE.Color(0x5d534a);
  const barrelRoof = new THREE.Color(0x888f96);
  const glassCol = new THREE.Color(0x6b8999);

  if (mainB) {
    const parts = mainB.parts && mainB.parts.length >= 2 ? mainB.parts : [{ footprint: mainB.footprint, height: 10 }];
    for (let pi = 0; pi < parts.length; pi++) {
      const ring = ensureCCW(parts[pi].footprint);
      const { minY, medY, maxY } = ringTerrainRange(ring, terrain);
      const baseY = pi === 0 ? medY + 0.7 : maxY + 0.04;
      const floors = pi === 0 ? 2 : 3;
      const floorH = 3.55;
      const roofY = Math.max(maxY + (pi === 0 ? 6.6 : 10.2), baseY + floors * floorH);
      buildCustomMass(ring, baseY, minY - 2.6, roofY, buckets.brick, warmBrick, new THREE.Color(0x7a7e82), whiteTrim, buckets, (a, b2, _nx, _ny, len) => {
        if (len < 2.6) return;
        const locY = Math.max(terrain.heightAt(a[0], a[1]), terrain.heightAt(b2[0], b2[1])) + 0.1;
        const availH = roofY - locY;
        const fCount = Math.max(1, Math.min(floors, Math.floor(availH / 3.1)));
        addEdgeWindows(buckets, a, b2, locY, fCount, Math.min(3.55, availH / fCount), "punched", glassCol, whiteTrim, undefined, 0, 3.2);
      }, 0.36);

      if (pi === 0) {
        // Signature curved standing-seam barrel-vault roof over central chapel/great hall spine (2026 satellite)
        const bx = -221.5, bn = -117.0, bLen = 28.0, bHalfW = 7.4, bYaw = 0.12;
        const c = Math.cos(bYaw), s = Math.sin(bYaw);
        const segs = 10;
        const archH = 2.6;
        for (let k = 0; k < segs; k++) {
          const a0 = (k / segs) * Math.PI;
          const a1 = ((k + 1) / segs) * Math.PI;
          const v0 = -Math.cos(a0) * bHalfW, y0 = roofY + Math.sin(a0) * archH;
          const v1 = -Math.cos(a1) * bHalfW, y1 = roofY + Math.sin(a1) * archH;
          const pt = (u: number, v: number, y: number): [number, number, number] => [
            bx + u * c - v * s, y, -(bn + u * s + v * c),
          ];
          const p00 = pt(-bLen * 0.5, v0, y0), p10 = pt(bLen * 0.5, v0, y0);
          const p11 = pt(bLen * 0.5, v1, y1), p01 = pt(-bLen * 0.5, v1, y1);
          buckets.roof.quad(p00, p10, p11, p01, barrelRoof, bLen / 3, 1.5);
          // End tympanum triangles
          const midS = pt(-bLen * 0.5, 0, roofY);
          const midN = pt(bLen * 0.5, 0, roofY);
          buckets.trim.tri(midS, p01, p00, whiteTrim);
          buckets.trim.tri(midN, p10, p11, whiteTrim);
        }
      }
    }
  }

  if (southB) {
    // SJ1 South Wing (w43250618): 2-3 storey brown brick with bronze-taupe standing-seam mansard overhang
    const ring = ensureCCW(southB.footprint);
    const { minY, maxY } = ringTerrainRange(ring, terrain);
    const baseY = maxY + 0.04;
    const mansardBaseY = baseY + 6.4;
    const roofY = baseY + 9.2;
    buildCustomMass(ring, baseY, minY - 2.6, mansardBaseY, buckets.brick, warmBrick, new THREE.Color(0x75787c), whiteTrim, buckets, (a, b2, nx, ny, len) => {
      if (len < 2.6) return;
      // Ground floor recessed glazing + cream concrete piers (WtMHmvTARlhunvCWhebKJQ)
      addWallBand(buckets.glass, a, b2, 0.06, 0.94, baseY + 0.4, baseY + 2.9, 0.06, glassCol, 2.4, 2.0);
      const piers = Math.max(2, Math.floor(len / 4.2));
      for (let k = 0; k <= piers; k++) {
        const t = 0.04 + (0.92 * k) / piers;
        addWallBox(buckets.panel, a[0] + (b2[0] - a[0]) * t + nx * 0.14, a[1] + (b2[1] - a[1]) * t + ny * 0.14, nx, ny, baseY, baseY + 3.2, 0.42, 0.34, creamPrecast);
      }
      addEdgeWindows(buckets, a, b2, baseY, 2, 3.2, "punched", glassCol, whiteTrim, undefined, 1, 3.2);
    }, 0.0);

    // Sloped bronze standing-seam mansard crown around top floor (closed soffit + angled slopes)
    const outer = offsetRing(ring, 0.45);
    const inner = offsetRing(ring, -0.65);
    for (let i = 0; i < ring.length; i++) {
      const o0 = outer[i], o1 = outer[(i + 1) % outer.length];
      const i0 = inner[i], i1 = inner[(i + 1) % inner.length];
      const r0 = ring[i], r1 = ring[(i + 1) % ring.length];
      buckets.siding.quad([o0[0], mansardBaseY, -o0[1]], [o1[0], mansardBaseY, -o1[1]], [i1[0], roofY, -i1[1]], [i0[0], roofY, -i0[1]], bronzeMansard, 3, 2);
      // Closed soffit underside
      buckets.trim.quad([r0[0], mansardBaseY, -r0[1]], [r1[0], mansardBaseY, -r1[1]], [o1[0], mansardBaseY, -o1[1]], [o0[0], mansardBaseY, -o0[1]], creamPrecast);
    }
    addFlatCap(buckets.roof, inner, roofY, new THREE.Color(0x74777b));
  }

  if (chapelB) {
    // Notre Dame Chapel / East Hall (w43250623): 2-storey warm brown brick + low-pitched dark brown hip roof
    const ring = ensureCCW(chapelB.footprint);
    const { minY, maxY } = ringTerrainRange(ring, terrain);
    const baseY = maxY + 0.04;
    const eaveY = baseY + 6.8;
    addRingWalls(buckets.brick, ring, minY - 2.4, eaveY, warmBrick, 4.0, 3.4);
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b2 = ring[(i + 1) % ring.length];
      if (Math.hypot(b2[0] - a[0], b2[1] - a[1]) >= 2.6) {
        addEdgeWindows(buckets, a, b2, baseY, 2, 3.25, "punched", glassCol, new THREE.Color(0xc5bdb0), undefined, 0, 3.6);
      }
    }
    addPitchedRoof(buckets.roof, ring, eaveY, 2.2, darkRoof);
  }
}

/**
 * 5. United College Main (w43250608, 3 parts), Graduate Apartments (w102691857, 2 parts), & Green Wing (w423464593).
 * Verified from May 2025 (Tyi42KnncLQYf6J9nzN4gA, j36dkrb2p2b9_SCwqXpbpA, XiuXF1UUY7qnVTDWPMiFAw) & Sept 2014 (-1eZwOYkUMcHV1zciDG3_Q, xwq4KbDaNGVLrnEN4B57SA).
 */
function buildUnitedCollege(
  mainB: Building | undefined,
  gradB: Building | undefined,
  greenB: Building | undefined,
  buckets: EastBuckets,
  terrain: Terrain,
): void {
  const chocBrick = new THREE.Color(0x8b6554);
  const warmBrick = new THREE.Color(0x987464);
  const offWhite = new THREE.Color(0xebe9e3);
  const precastRotunda = new THREE.Color(0xdad2c3);
  const silverPanel = new THREE.Color(0xc6ccd2);
  const bronzePanel = new THREE.Color(0x5c483d);
  const whiteTrim = new THREE.Color(0xeae8e2);
  const glassCol = new THREE.Color(0x6c8c9e);
  const roofDark = new THREE.Color(0x55595e);
  const roofLight = new THREE.Color(0xc8ccd0);

  if (mainB) {
    const parts = mainB.parts && mainB.parts.length >= 3 ? mainB.parts : [{ footprint: mainB.footprint, height: 11 }];
    for (let pi = 0; pi < parts.length; pi++) {
      const ring = ensureCCW(parts[pi].footprint);
      const { minY, medY, maxY } = ringTerrainRange(ring, terrain);

      if (pi === 0) {
        // Circular pale precast concrete rotunda entrance portico with round white columns (-1eZwOYkUMcHV1zciDG3_Q)
        const baseY = maxY + 0.04;
        const roofY = baseY + 4.9;
        const innerDrum = offsetRing(ring, -1.0);
        addRingWalls(buckets.glass, innerDrum, minY - 2.0, roofY - 0.9, glassCol, 2.2, 2.8);
        addRingWalls(buckets.panel, ring, roofY - 1.15, roofY, precastRotunda, 4, 2);
        addFlatCap(buckets.roof, ring, roofY, roofLight);
        // Colonade columns around rotunda perimeter
        for (let i = 0; i < ring.length; i += 2) {
          const [ce, cn] = ring[i];
          buckets.panel.prism(ce, cn, minY - 1.5, roofY - 1.1, 0.24, 0.24, 8, precastRotunda, false);
        }
      } else if (pi === 1) {
        // 2-storey central Alumni Hall / Watson Hall + NE silver-panel & glass atrium
        const baseY = medY + 0.7;
        const roofY = Math.max(maxY + 6.8, baseY + 8.4);
        buildCustomMass(ring, baseY, minY - 2.6, roofY, buckets.brick, chocBrick, roofDark, whiteTrim, buckets, (a, b2, _nx, ny, len) => {
          if (len < 2.6) return;
          const midE = (a[0] + b2[0]) * 0.5, midN = (a[1] + b2[1]) * 0.5;
          const locY = Math.max(terrain.heightAt(a[0], a[1]), terrain.heightAt(b2[0], b2[1])) + 0.1;
          // NE glass & silver atrium next to rotunda (-1eZwOYkUMcHV1zciDG3_Q)
          if (ny > 0.35 && midE > -288 && midN > -286) {
            addWallBand(buckets.panel, a, b2, 0, 1, roofY - 1.9, roofY, 0.06, silverPanel);
            addWallBand(buckets.glass, a, b2, 0.06, 0.94, locY + 0.1, roofY - 1.95, 0.07, glassCol, 2.0, 2.4);
            return;
          }
          const availH = roofY - locY;
          const fCount = Math.max(1, Math.min(2, Math.floor(availH / 3.2)));
          addEdgeWindows(buckets, a, b2, locY, fCount, Math.min(3.6, availH / fCount), "punched", glassCol, whiteTrim, undefined, 0, 3.2);
        }, 0.38);
      } else {
        // part[2]: 3-storey west residence wing on uphill Westmount ridge (j36dkrb2p2b9_SCwqXpbpA 2025-05)
        const baseY = maxY + 0.04;
        const floors = 3;
        const floorH = 3.55;
        const roofY = baseY + floors * floorH;
        buildCustomMass(ring, baseY, minY - 2.6, roofY, buckets.brick, chocBrick, roofDark, new THREE.Color(0x524b47), buckets, (a, b2, _nx, _ny, len) => {
          if (len < 2.6) return;
          addEdgeWindows(buckets, a, b2, baseY, floors, floorH, "punched", glassCol, whiteTrim, undefined, 0, 3.2);
        }, 0.42);
      }
    }
  }

  if (gradB) {
    // United College Graduate Apartments (w102691857): 6-storey 4-bay stepped hillside slab!
    // Climbs 5.9 m from East (warm brown brick) to West (bright off-white stucco over brick base) (xwq4KbDaNGVLrnEN4B57SA).
    const fullRing = ensureCCW(gradB.footprint);
    let minE = Infinity, maxE = -Infinity, sumN = 0;
    for (const [e, n] of fullRing) {
      if (e < minE) minE = e;
      if (e > maxE) maxE = e;
      sumN += n;
    }
    const midN = sumN / fullRing.length;
    const totalLen = maxE - minE;
    const yaw = 0.046; // gentle ~2.6 deg angle matching OSM rectangle
    const widV = 16.5;
    const numBays = 4;
    const bayLen = totalLen / numBays;

    for (let bi = 0; bi < numBays; bi++) {
      // bi=0 is West (uphill, white panel + brick base), bi=1 is Mid-West (white), bi=2 & bi=3 are East (warm brown brick)
      const ce = minE + (bi + 0.5) * bayLen;
      const cn = midN + (ce - (minE + maxE) * 0.5) * Math.sin(yaw);
      const bayRing = orientedRectRing(ce, cn, bayLen + 0.25, widV, yaw);
      const { minY, maxY } = ringTerrainRange(bayRing, terrain);
      const isWhiteBay = bi <= 1;
      const floors = bi === 3 ? 5 : 6;
      const floorH = 3.15;
      // Stepped roofline climbing cleanly uphill from East to West!
      const baseY = maxY + 0.04;
      const roofY = baseY + floors * floorH;
      const wallAcc = isWhiteBay ? buckets.panel : buckets.brick;
      const wallCol = isWhiteBay ? offWhite : warmBrick;
      buildCustomMass(bayRing, baseY, minY - 2.8, roofY, wallAcc, wallCol, roofLight, whiteTrim, buckets, (a, b2, _nx, ny, len) => {
        if (Math.abs(ny) < 0.5 || len < 5.0) return; // skip shared internal E-W party walls
        // Uphill west bay has brown brick ground storey underneath the white upper panels (xwq4KbDaNGVLrnEN4B57SA)
        if (bi === 0) {
          addWallBand(buckets.brick, a, b2, 0, 1, minY - 2.0, baseY + floorH, 0.03, warmBrick, 4, 3.2);
        }
        addEdgeWindows(buckets, a, b2, baseY, floors, floorH, "punched", glassCol, whiteTrim, undefined, 0, 3.0);
        // Narrow vertical ventilation grilles between window pairs (signature detail in xwq4KbDaNGVLrnEN4B57SA)
        const vents = Math.max(2, Math.floor(len / 4.2));
        const ventCol = new THREE.Color(isWhiteBay ? 0xa5a096 : 0x5c473e);
        for (let v = 0; v < vents; v++) {
          const tv = (v + 0.5) / vents;
          for (let f = 0; f < floors; f++) {
            const vy = baseY + f * floorH + 0.9;
            addWallBand(buckets.trim, a, b2, tv - 0.16 / len, tv + 0.16 / len, vy, vy + 0.85, 0.05, ventCol);
          }
        }
      }, 0.35);
    }
  }

  if (greenB) {
    // United College Green Wing (w423464593): 6-storey modern dark bronze-brown tower with crisp white band trims
    // & vertical glazed lounge strip on east end (XiuXF1UUY7qnVTDWPMiFAw 2025-05)
    const ring = ensureCCW(greenB.footprint);
    const { minY, medY, maxY } = ringTerrainRange(ring, terrain);
    const baseY = medY + 0.8;
    const floors = 6;
    const floorH = 3.4;
    const roofY = Math.max(maxY + 18.5, baseY + floors * floorH);
    buildCustomMass(ring, baseY, minY - 2.6, roofY, buckets.brick, bronzePanel, roofLight, whiteTrim, buckets, (a, b2, nx, _ny, len) => {
      if (len < 3.0) return;
      if (nx > 0.7) {
        // East end-wall: vertical recessed glass stairwell/lounge strip down center (XiuXF1UUY7qnVTDWPMiFAw)
        addWallBand(buckets.trim, a, b2, 0.34, 0.66, minY, roofY - 0.5, 0.04, whiteTrim);
        addWallBand(buckets.glass, a, b2, 0.37, 0.63, minY + 0.4, roofY - 0.8, 0.08, glassCol, 2.0, 2.4);
        return;
      }
      addEdgeWindows(buckets, a, b2, baseY, floors, floorH, "ribbon", glassCol, whiteTrim, whiteTrim, 0, 3.2);
    }, 0.42);
  }
}

/**
 * 6. Conrad Grebel University College (w43250610 main complex, w130345096 north apartments, w144575020 heritage stone house).
 * Verified from May 2025 (PyB8W0XbEi3obyJlukQsng), July 2025 (OzKw4gumQ-tU-dW6qaTJQA), and Sept 2014 (RGumMk5PMrKJTX4H2aTIyw, 8Gr_5FVfej_XLJ0v5Ob4aQ).
 */
function buildConradGrebel(
  mainB: Building | undefined,
  aptB: Building | undefined,
  stoneB: Building | undefined,
  buckets: EastBuckets,
  terrain: Terrain,
): void {
  const whiteConcrete = new THREE.Color(0xeeece6);
  const limestonePav = new THREE.Color(0xd7d2c7);
  const buffBrick = new THREE.Color(0xb68d67);
  const diningRedBrick = new THREE.Color(0x9a5d47);
  const fieldStone = new THREE.Color(0xab9782);
  const darkCharcoal = new THREE.Color(0x3a3f45);
  const glassCol = new THREE.Color(0x6b8d9f);
  const darkWindow = new THREE.Color(0x3d4d58);
  const roofWhite = new THREE.Color(0xe5e6e4);
  const roofShingle = new THREE.Color(0x524c48);

  if (mainB) {
    // Main complex spans 8.4 m vertical escarpment! Model its 3 true stepped architectural wings cleanly:
    // Wing A: NW long residence/academic bar with iconic pleated white folded-plate sawtooth gable roof
    // Runs from (-232.5, -403.8) SE to (-172.0, -448.2) — length ~75.5 m, width 14.5 m
    const barYaw = Math.atan2(-448.2 - (-403.8), -172.0 - (-232.5)); // ~ -0.633 rad
    const barRing = orientedRectRing(-202.0, -426.0, 74.0, 14.2, barYaw);
    const barStats = ringTerrainRange(barRing, terrain);
    const barBaseY = barStats.medY + 0.6;
    const barEaveY = Math.max(barStats.maxY + 6.6, barBaseY + 7.4);

    buildCustomMass(barRing, barBaseY, barStats.minY - 3.0, barEaveY, buckets.panel, whiteConcrete, roofWhite, whiteConcrete, buckets, (a, b2, nx, ny, len) => {
      if (len < 16) return;
      // Rhythmic 2-storey white vertical concrete fins framing large bay windows (PyB8W0XbEi3obyJlukQsng)
      const bays = 14;
      for (let k = 0; k < bays; k++) {
        const t0 = (k + 0.08) / bays, t1 = (k + 0.92) / bays;
        addWallBand(buckets.glass, a, b2, t0, t1, barEaveY - 6.6, barEaveY - 4.0, 0.06, glassCol, 2.2, 2.0);
        addWallBand(buckets.panel, a, b2, t0, t1, barEaveY - 3.95, barEaveY - 3.05, 0.08, whiteConcrete);
        addWallBand(buckets.glass, a, b2, t0, t1, barEaveY - 3.0, barEaveY - 0.25, 0.06, glassCol, 2.2, 2.2);
      }
      for (let k = 0; k <= bays; k++) {
        const t = k / bays;
        addWallBox(buckets.panel, a[0] + (b2[0] - a[0]) * t + nx * 0.22, a[1] + (b2[1] - a[1]) * t + ny * 0.22, nx, ny, barStats.minY - 2.0, barEaveY + 0.1, 0.36, 0.48, whiteConcrete);
      }
    }, 0.0);

    // Iconic pleated sawtooth folded-plate white concrete gable roof along the entire NW bar (14 gables!)
    const cB = Math.cos(barYaw), sB = Math.sin(barYaw);
    const gableCount = 14;
    const gableStep = 74.0 / gableCount;
    const halfW = 7.35;
    const ridgeH = 1.65;
    for (let g = 0; g < gableCount; g++) {
      const u0 = -37.0 + g * gableStep;
      const uMid = u0 + gableStep * 0.5;
      const u1 = u0 + gableStep;
      const wPt = (u: number, v: number, y: number): [number, number, number] => [
        -202.0 + u * cB - v * sB, y, -(-426.0 + u * sB + v * cB),
      ];
      // Two pitched roof facets meeting at ridge (uMid, v, barEaveY + ridgeH)
      const s0 = wPt(u0, -halfW, barEaveY), n0 = wPt(u0, halfW, barEaveY);
      const sM = wPt(uMid, -halfW, barEaveY + ridgeH), nM = wPt(uMid, halfW, barEaveY + ridgeH);
      const s1 = wPt(u1, -halfW, barEaveY), n1 = wPt(u1, halfW, barEaveY);
      buckets.roof.quad(s0, sM, nM, n0, roofWhite);
      buckets.roof.quad(sM, s1, n1, nM, roofWhite);
      // Glazed/white gable end triangles on SW & NE faces (PyB8W0XbEi3obyJlukQsng)
      buckets.glass.tri(s0, s1, sM, glassCol);
      buckets.glass.tri(n1, n0, nM, glassCol);
      // Crisp white folded-plate concrete fascia edge beams along the SW & NE gable peaks
      addSlopedBeam(buckets.panel, s0[0], s0[1], -s0[2], sM[0], sM[1], -sM[2], 0.24, 0.24, whiteConcrete);
      addSlopedBeam(buckets.panel, sM[0], sM[1], -sM[2], s1[0], s1[1], -s1[2], 0.24, 0.24, whiteConcrete);
      addSlopedBeam(buckets.panel, n0[0], n0[1], -n0[2], nM[0], nM[1], -nM[2], 0.24, 0.24, whiteConcrete);
      addSlopedBeam(buckets.panel, nM[0], nM[1], -nM[2], n1[0], n1[1], -n1[2], 0.24, 0.24, whiteConcrete);
    }

    // Projecting 1-storey warm red-brown brick dining/commons hall on SW front of NW bar (PyB8W0XbEi3obyJlukQsng)
    const dinRing = orientedRectRing(-193.0, -445.0, 26.0, 11.0, barYaw);
    const dinStats = ringTerrainRange(dinRing, terrain);
    const dinBaseY = dinStats.maxY + 0.04;
    const dinRoofY = dinBaseY + 4.4;
    buildCustomMass(dinRing, dinBaseY, dinStats.minY - 2.4, dinRoofY, buckets.brick, diningRedBrick, new THREE.Color(0x6e7175), darkCharcoal, buckets, (a, b2, _nx, ny, len) => {
      if (ny < -0.4 && len > 10) {
        addWallBand(buckets.glass, a, b2, 0.14, 0.72, dinBaseY + 0.35, dinBaseY + 2.25, 0.07, new THREE.Color(0x557770), 2.2, 1.8);
      }
    }, 0.32);

    // Wing B: SW Curved Cantilevered 3-storey Pale Limestone Academic Pavilion (PyB8W0XbEi3obyJlukQsng + OzKw4gumQ-tU-dW6qaTJQA)
    const pavRing: Vec2[] = [
      [-176.2, -476.0], [-176.2, -481.7], [-175.2, -484.5],
      [-160.9, -493.4], [-157.7, -492.2], [-153.6, -488.4],
      [-142.9, -477.2], [-143.7, -470.1], [-146.5, -455.0],
      [-158.0, -447.0], [-172.0, -458.0],
    ];
    const pavStats = ringTerrainRange(pavRing, terrain);
    const pavGroundY = pavStats.medY;
    const pavCantileverY = pavGroundY + 3.4;
    const pavRoofY = pavCantileverY + 7.6;
    // Recessed ground-floor terracotta brick core + white perimeter columns
    const pavInner = offsetRing(pavRing, -2.0);
    addRingWalls(buckets.brick, pavInner, pavStats.minY - 2.4, pavCantileverY, diningRedBrick, 4, 3);
    addRingWalls(buckets.glass, offsetRing(pavRing, -1.9), pavGroundY + 0.2, pavCantileverY - 0.3, glassCol, 2.5, 2.5);
    const ccwPav = ensureCCW(pavRing);
    for (let i = 0; i < ccwPav.length; i++) {
      const [ce, cn] = ccwPav[i];
      buckets.panel.prism(ce, cn, pavStats.minY - 1.5, pavCantileverY, 0.26, 0.26, 8, whiteConcrete, false);
    }
    // Cantilevered upper 2 storeys in crisp pale warm-grey limestone precast panels + tall dark vertical windows
    addFlatCap(buckets.panel, ccwPav, pavCantileverY, limestonePav, [], false);
    buildCustomMass(ccwPav, pavCantileverY, pavCantileverY, pavRoofY, buckets.panel, limestonePav, roofWhite, limestonePav, buckets, (a, b2, _nx, _ny, len) => {
      if (len < 2.2) return;
      addEdgeWindows(buckets, a, b2, pavCantileverY, 2, 3.8, "tallDark", darkWindow, darkCharcoal, new THREE.Color(0xbdb7ab), 0, 2.8);
    }, 0.38);

    // Wing C: East 3-storey Golden-Tan Brick Wing overlooking Laurel Lake (8Gr_5FVfej_XLJ0v5Ob4aQ)
    const eastRing: Vec2[] = [
      [-146.0, -453.9], [-144.0, -470.1], [-119.7, -465.3],
      [-119.3, -468.5], [-111.2, -467.3], [-112.2, -462.7],
      [-113.1, -462.8], [-115.5, -449.0],
    ];
    const eastStats = ringTerrainRange(eastRing, terrain);
    const eastBaseY = eastStats.medY + 0.4;
    const eastRoofY = Math.max(eastStats.maxY + 9.2, eastBaseY + 10.6);
    buildCustomMass(eastRing, eastBaseY, eastStats.minY - 2.6, eastRoofY, buckets.brick, buffBrick, roofWhite, whiteConcrete, buckets, (a, b2, nx, _ny, len) => {
      if (len < 2.5) return;
      // Blank tan-brick east end-wall with tall crisp white parapet band (8Gr_5FVfej_XLJ0v5Ob4aQ)
      if (nx > 0.70) {
        addWallBand(buckets.panel, a, b2, 0, 1, eastRoofY - 1.85, eastRoofY + 0.4, 0.04, whiteConcrete);
        return;
      }
      // South & north walls: alternating golden-tan brick piers & crisp white vertical window bays
      addWallBand(buckets.panel, a, b2, 0, 1, eastRoofY - 0.9, eastRoofY + 0.4, 0.04, whiteConcrete);
      addEdgeWindows(buckets, a, b2, eastBaseY, 3, (eastRoofY - 0.9 - eastBaseY) / 3, "verticalStrips", glassCol, whiteConcrete, whiteConcrete, 0, 3.3);
    }, 0.40);
  }

  if (aptB) {
    // Conrad Grebel North Apartments (w130345096): 2-storey warm buff brick + projecting white-stucco gabled central bay (RGumMk5PMrKJTX4H2aTIyw_h015.3)
    const ring = ensureCCW(aptB.footprint);
    const { minY, medY, maxY } = ringTerrainRange(ring, terrain);
    const baseY = medY + 0.6;
    const roofY = Math.max(maxY + 6.4, baseY + 7.2);
    buildCustomMass(ring, baseY, minY - 2.6, roofY, buckets.brick, buffBrick, roofWhite, buffBrick, buckets, (a, b2, nx, ny, len) => {
      if (len < 3.0) return;
      const locY = Math.max(terrain.heightAt(a[0], a[1]), terrain.heightAt(b2[0], b2[1])) + 0.1;
      const availH = roofY - locY;
      const fCount = Math.max(1, Math.min(2, Math.floor(availH / 3.0)));
      addEdgeWindows(buckets, a, b2, locY, fCount, Math.min(3.4, availH / fCount), "punched", glassCol, whiteConcrete, undefined, 0, 3.8);
      // Projecting white-stucco gabled central bay on the south-facing front wall (RGumMk5PMrKJTX4H2aTIyw_h015.3)
      if (ny < -0.55 && len > 10) {
        const me = (a[0] + b2[0]) * 0.5 + nx * 0.9;
        const mn = (a[1] + b2[1]) * 0.5 + ny * 0.9;
        const bayRing = orientedRectRing(me, mn, 6.2, 2.2, Math.atan2(b2[1] - a[1], b2[0] - a[0]));
        buildCustomMass(bayRing, locY, minY - 2.0, roofY + 0.6, buckets.panel, whiteConcrete, roofWhite, whiteConcrete, buckets, (ba, bb, _bnx, bny, blen) => {
          if (bny < -0.4 && blen > 4.0) {
            addWallBand(buckets.glass, ba, bb, 0.12, 0.88, locY + 0.5, locY + 2.6, 0.07, glassCol, 1.8, 1.8);
            addWallBand(buckets.glass, ba, bb, 0.12, 0.88, locY + 3.8, roofY + 0.3, 0.07, glassCol, 1.8, 2.0);
          }
        }, 0.0);
        addPitchedRoof(buckets.panel, bayRing, roofY + 0.6, 1.25, whiteConcrete);
      }
    }, 0.34);
  }

  if (stoneB) {
    // Conrad Grebel Heritage Fieldstone House (w144575020): Waterloo Mennonite fieldstone + dark pitched shingle roof (RGumMk5PMrKJTX4H2aTIyw_h157.9)
    const ring = ensureCCW(stoneB.footprint);
    const { minY, maxY } = ringTerrainRange(ring, terrain);
    const baseY = maxY + 0.04;
    const eaveY = baseY + 6.4;
    addRingWalls(buckets.brick, ring, minY - 2.6, eaveY, fieldStone, 3.6, 3.2);
    for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b2 = ring[(i + 1) % ring.length];
      if (Math.hypot(b2[0] - a[0], b2[1] - a[1]) >= 3.0) {
        addEdgeWindows(buckets, a, b2, baseY, 2, 3.0, "punched", glassCol, whiteConcrete, undefined, 0, 3.5);
      }
    }
    addPitchedRoof(buckets.roof, ring, eaveY, 2.8, roofShingle);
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
 * 8. Health Services (w43250611)
 * Verified from Oct 2020 (8qIn6MSbB3AAXUfxs74xXQ), Sept 2014 (11ZLyQAn29d6WlhxbNKB0A), and May 2025 (LVF4_AcYB7TLQRn8iCSrtg).
 */
function buildHealthServices(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ring, terrain);
  const paleLimestone = new THREE.Color(0xd8d3c8);
  const bronzePanel = new THREE.Color(0xb3a288);
  const taupeFascia = new THREE.Color(0x908270);
  const silverMonitor = new THREE.Color(0xbac0c7);
  const darkTrim = new THREE.Color(0x3a3f44);
  const glassCol = new THREE.Color(0x6e8fa0);
  const roofCol = new THREE.Color(0x7c8085);

  // Main 1-storey clinic footprint seated cleanly above south lot ground, with board-formed limestone extending
  // down into the Strauss Lake shore retaining wall on the north side (LVF4_AcYB7TLQRn8iCSrtg)
  const baseY = maxY + 0.04;
  const clinicRoofY = baseY + 4.4;
  buildCustomMass(ring, baseY, minY - 2.6, clinicRoofY, buckets.panel, paleLimestone, roofCol, darkTrim, buckets, (a, b2, _nx, ny, len) => {
    if (len < 2.2) return;
    const midN = (a[1] + b2[1]) * 0.5;
    if (midN > 5.0) {
      // North wing overlooking Strauss Lake: warm taupe-bronze fascia overhang + continuous recessed windows (LVF4_AcYB7TLQRn8iCSrtg)
      addWallBand(buckets.panel, a, b2, 0, 1, clinicRoofY - 1.15, clinicRoofY + 0.25, 0.14, taupeFascia);
      addWallBand(buckets.glass, a, b2, 0.04, 0.96, baseY + 0.5, clinicRoofY - 1.25, 0.07, glassCol, 2.4, 2.0);
    } else if (ny < -0.55 && len > 12) {
      // South clinic facade: solid board-formed limestone wall with narrow dark clerestory strip + recessed entrance
      addWallBand(buckets.glass, a, b2, 0.03, 0.97, clinicRoofY - 0.55, clinicRoofY - 0.08, 0.06, darkTrim, 2.2, 0.8);
      addWallBand(buckets.glass, a, b2, 0.64, 0.78, baseY + 0.1, clinicRoofY - 0.7, 0.07, glassCol, 2.0, 2.2);
    } else {
      addEdgeWindows(buckets, a, b2, baseY, 1, 3.8, "punched", glassCol, darkTrim, undefined, 0, 4.5);
    }
  }, 0.28);

  // Corrugated brushed-silver aluminum upper penthouse/monitor along south wing (8qIn6MSbB3AAXUfxs74xXQ)
  const monYaw = 0.22;
  const monRing = orientedRectRing(-254.0, -18.0, 26.0, 7.8, monYaw);
  buildCustomMass(monRing, clinicRoofY, clinicRoofY - 0.3, clinicRoofY + 3.2, buckets.siding, silverMonitor, roofCol, silverMonitor, buckets, undefined, 0.20);

  // 2-storey champagne-bronze & full-height glass east-center atrium rising above south clinic (8qIn6MSbB3AAXUfxs74xXQ)
  const atrRing = orientedRectRing(-232.0, -13.5, 16.5, 9.2, monYaw);
  buildCustomMass(atrRing, clinicRoofY, clinicRoofY - 0.3, clinicRoofY + 3.6, buckets.panel, bronzePanel, roofCol, silverMonitor, buckets, (a, b2, _nx, ny, len) => {
    if (Math.abs(ny) > 0.5 && len > 8) {
      addWallBand(buckets.glass, a, b2, 0.12, 0.68, clinicRoofY + 0.1, clinicRoofY + 3.4, 0.07, glassCol, 1.8, 2.6);
      addWallBand(buckets.panel, a, b2, 0.70, 0.96, clinicRoofY, clinicRoofY + 3.5, 0.05, new THREE.Color(0xe6e6e2));
    }
  }, 0.22);

  // Iconic tall board-formed limestone vertical elevator/stair tower at SW corner (11ZLyQAn29d6WlhxbNKB0A)
  const twrRing = orientedRectRing(-273.0, -24.5, 6.2, 5.2, monYaw);
  buildCustomMass(twrRing, baseY, minY - 2.4, clinicRoofY + 5.2, buckets.panel, paleLimestone, roofCol, darkTrim, buckets, undefined, 0.26);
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

/**
 * V1 Green recreation soccer pitch:
 * segmented terrain-draped white pitch markings (midpoint sag checked so 0 triangles dip below terrain)
 * and twin white tubular steel soccer goals (pano IBQqhDPod_oNfB-UbDaKsg 2025-05).
 */
function buildV1GreenSoccerPitch(buckets: EastBuckets, terrain: Terrain): void {
  const { ce, cn, yaw, lenU, widV } = V1_GREEN_PITCH;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const toEN = (u: number, v: number): Vec2 => [ce + u * c - v * s, cn + u * s + v * c];
  const lineCol = new THREE.Color(0xf2f4f0);
  const postCol = new THREE.Color(0xeef0ee);
  const hu = lenU * 0.5, hv = widV * 0.5;

  const drawDrapedLine = (u0: number, v0: number, u1: number, v1: number, halfW = 0.09) => {
    const [e0, n0] = toEN(u0, v0);
    const [e1, n1] = toEN(u1, v1);
    const dist = Math.hypot(e1 - e0, n1 - n0);
    const steps = Math.max(1, Math.ceil(dist / 2.5));
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps;
      const ae = e0 + (e1 - e0) * t0, an = n0 + (n1 - n0) * t0;
      const be = e0 + (e1 - e0) * t1, bn = n0 + (n1 - n0) * t1;
      addDrapedStripe(buckets.paint, ae, an, be, bn, halfW, terrain, 0.075, lineCol);
    }
  };

  // Touchlines, goal lines & halfway line
  drawDrapedLine(-hu, -hv, hu, -hv);
  drawDrapedLine(-hu, hv, hu, hv);
  drawDrapedLine(-hu, -hv, -hu, hv);
  drawDrapedLine(hu, -hv, hu, hv);
  drawDrapedLine(0, -hv, 0, hv);

  // Center circle (24 draped segments, radius 7.5 m)
  const cr = 7.5;
  for (let i = 0; i < 24; i++) {
    const a0 = (i / 24) * Math.PI * 2;
    const a1 = ((i + 1) / 24) * Math.PI * 2;
    drawDrapedLine(Math.cos(a0) * cr, Math.sin(a0) * cr, Math.cos(a1) * cr, Math.sin(a1) * cr, 0.08);
  }

  // Penalty boxes at both ends
  for (const side of [-1, 1]) {
    const gx = side * hu;
    const bx = side * (hu - 13.0);
    drawDrapedLine(gx, -14.0, bx, -14.0);
    drawDrapedLine(gx, 14.0, bx, 14.0);
    drawDrapedLine(bx, -14.0, bx, 14.0);

    // Tubular white soccer goal frame (width 6.8 m, height 2.4 m, depth 1.8 m)
    const [glE, glN] = toEN(gx, -3.4);
    const [grE, grN] = toEN(gx, 3.4);
    const [blE, blN] = toEN(gx + side * 1.8, -3.4);
    const [brE, brN] = toEN(gx + side * 1.8, 3.4);
    const gy = Math.min(terrain.heightAt(glE, glN), terrain.heightAt(grE, grN));
    const by = Math.min(terrain.heightAt(blE, blN), terrain.heightAt(brE, brN));
    // Front posts & crossbar
    addSlopedBeam(buckets.trim, glE, gy - 0.1, glN, glE, gy + 2.4, glN, 0.11, 0.11, postCol);
    addSlopedBeam(buckets.trim, grE, gy - 0.1, grN, grE, gy + 2.4, grN, 0.11, 0.11, postCol);
    addSlopedBeam(buckets.trim, glE, gy + 2.4, glN, grE, gy + 2.4, grN, 0.11, 0.11, postCol);
    // Rear ground bar & slanted net-support stays
    addSlopedBeam(buckets.trim, blE, by + 0.08, blN, brE, by + 0.08, brN, 0.09, 0.09, postCol);
    addSlopedBeam(buckets.trim, glE, gy + 2.38, glN, blE, by + 0.08, blN, 0.08, 0.08, postCol);
    addSlopedBeam(buckets.trim, grE, gy + 2.38, grN, brE, by + 0.08, brN, 0.08, 0.08, postCol);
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

  // 1. Renison University College
  const ren = bmap.get(COLLEGES_IDS.renison);
  if (ren) buildRenison(ren, buckets, terrain);

  // 2. St. Jerome's University
  const sjuRes = bmap.get(COLLEGES_IDS.sjuRes);
  if (sjuRes) buildSJUResidence(sjuRes, buckets, terrain);
  const sjuSJ2 = bmap.get(COLLEGES_IDS.sjuSJ2);
  if (sjuSJ2) buildSJUSJ2(sjuSJ2, buckets, terrain);
  buildSJUHistoric(
    bmap.get(COLLEGES_IDS.sjuMain),
    bmap.get(COLLEGES_IDS.sjuSouth),
    bmap.get(COLLEGES_IDS.sjuChapel),
    buckets,
    terrain,
  );

  // 3. United College
  buildUnitedCollege(
    bmap.get(COLLEGES_IDS.unitedMain),
    bmap.get(COLLEGES_IDS.unitedGrad),
    bmap.get(COLLEGES_IDS.unitedGreen),
    buckets,
    terrain,
  );

  // 4. Conrad Grebel University College
  buildConradGrebel(
    bmap.get(COLLEGES_IDS.grebelMain),
    bmap.get(COLLEGES_IDS.grebelApt),
    bmap.get(COLLEGES_IDS.grebelStone),
    buckets,
    terrain,
  );

  // 5. Minota Hagey Residence
  const mhr = bmap.get(COLLEGES_IDS.minotaHagey);
  if (mhr) buildMinotaHagey(mhr, buckets, terrain);

  // 6. Health Services
  const hs = bmap.get(COLLEGES_IDS.healthServices);
  if (hs) buildHealthServices(hs, buckets, terrain);

  // 7. Ring Rd / Laurel Creek Gazebo (merges overlapping w1584851119 & w1246720473)
  const gz = bmap.get(COLLEGES_IDS.gazeboA) ?? bmap.get(COLLEGES_IDS.gazeboB);
  if (gz) buildLaurelGazebo(gz, buckets, terrain);

  // 8. Verified building entrances (exclude tiny gazebo)
  const entranceBldgs = districtBuildings.filter((b) => b.id !== COLLEGES_IDS.gazeboA);
  const nearBldgs = world.buildings.filter((b) => {
    const [cx, cy] = ringCentroid(b.footprint);
    return cx >= -580 && cx <= 240 && cy >= -730 && cy <= 160;
  });
  buildDistrictEntrances(entranceBldgs, world, buckets, terrain, nearBldgs.map((b) => b.footprint));

  // 9. All 13 Colleges / Health Services / Minota Hagey parking lots on 100% flat pads
  const districtLots = parking.filter((l) => COLLEGES_PARKING_IDS.has(l.id));
  for (const l of districtLots) handledParkingIds.add(l.id);
  buildEastParkingLots(districtLots, buckets, pavement, terrain, world.buildings, 9401);

  // 10. Signature UW Laurel Creek pedestrian bridges, V1 Green soccer pitch & park furniture
  const obstacles = buildLaurelCreekBridges(buckets, terrain);
  buildV1GreenSoccerPitch(buckets, terrain);
  buildLaurelParkFurniture(buckets, terrain);

  // 11. 321 Google-Maps-satellite surveyed trees across colleges, ravine & Laurel Creek valley
  const kindMap: TreeKind[] = ["broad", "pine", "spruce"];
  const surveyedTrees: SurveyedTree[] = COLLEGES_SAT_TREES.map(([e, n, k, h]) => ({
    e,
    n,
    kind: kindMap[k] ?? "broad",
    h,
    note: "Colleges 2026 zoom-17 Google Maps satellite crown",
  }));
  buildSurveyedTrees(surveyedTrees, buckets, pavement, terrain, world.buildings, districtLots, 9507);

  finalizeEastBuckets(buckets, group, "colleges", maxAnisotropy);

  // 12. Open lawn grass across V1 Green, college quads, Laurel Creek slopes & Minota Hagey hills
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
      if (!isInColleges(e, n, 0)) return true;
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
