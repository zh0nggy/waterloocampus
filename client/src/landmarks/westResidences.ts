import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import { distPointToSeg2, isInColleges } from "./colleges";
import { inA18 } from "../a18Site";
import { inA19 } from "../a19Site";
import { isBuiltA19 } from "./a19Core";
import { WEST_RES_SAT_TREES } from "./westResidencesTrees";
import { addDrapedCap, buildDistrictGrass, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets, offsetRing, orientedRectRing, pointInRing, ringCentroid, type Accum, type EastBuckets, type SurveyedTree, type TreeKind } from "./eastShared";

/**
 * Open ground around the western residences and Federation Hall: the railings of the
 * Rev Road bridge, the community garden of Village 1, trees outside A18 and A19, and
 * the lawns. The buildings are in a18Core.ts and a19Core.ts.
 */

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

/** Picnic tables outside A18 and A19. */
const WEST_RES_PICNIC_TABLES: { e: number; n: number; yaw: number; note: string }[] = [
  { e: -512.0, n: 56.0,  yaw: 0.25, note: "V1 Community Garden north picnic table (satellite 2026)" },
];

// ---------- Shared Palette ----------

const COL_TRIM_SILVER = new THREE.Color(0xb8bec2);
const COL_WOOD_CEDAR = new THREE.Color(0x8b623e);
const COL_SOIL_DARK = new THREE.Color(0x4f3e2e);

// ---------- Local Geometry Helpers ----------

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

// ---------- 6. Unmapped Recreation, Bridge Railings & Park Furniture ----------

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
  const nearBldgs = world.buildings.filter((b) => {
    const [cx, cy] = ringCentroid(b.footprint);
    return cx >= -1110 && cx <= -310 && cy >= -190 && cy <= 420;
  });
  buildRevRdBridgeRailings(buckets, terrain);
  buildV1CommunityGarden(buckets, terrain);
  buildWestResParkFurniture(buckets, terrain);

  // 9. 482 Google-Maps-satellite surveyed trees across REV, MKV, V1, Fed Hall & Laurel Creek green belts
  const kindMap: TreeKind[] = ["broad", "pine", "spruce"];
  const surveyedTrees: SurveyedTree[] = WEST_RES_SAT_TREES.filter(([e, n]) => !inA18(e, n) && !inA19(e, n)).map(([e, n, k, h]) => ({
    e,
    n,
    kind: kindMap[k] ?? "broad",
    h,
    note: "West Residences & Fed Hall 2026 zoom-17 Google Maps satellite crown",
  }));
  buildSurveyedTrees(surveyedTrees, buckets, pavement, terrain, nearBldgs, parking, 9857);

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
  const gardenExclusionRing = offsetRing(
    orientedRectRing(V1_COMMUNITY_GARDEN.ce, V1_COMMUNITY_GARDEN.cn, 12.2, 24.4, V1_COMMUNITY_GARDEN.yaw),
    0.8,
  );

  const grass = buildDistrictGrass(
    "westResidences-grass",
    -1092, -335, -168, 395,
    2.6,
    9907,
    world,
    nearBldgs,
    parking,
    pavement,
    terrain,
    (e, n) => {
      if (!isInWestResidences(e, n, 2.0) || inA18(e, n)) return true;
      // Keep grass clear of Laurel Creek channel
      for (let i = 0; i < creekSegs.length; i++) {
        const [a, b2] = creekSegs[i];
        if (distPointToSeg2(e, n, a[0], a[1], b2[0], b2[1]) < 9.0) return true;
      }
      // Keep grass clear of the courts and yards of A19 and of the garden
      if (isBuiltA19(e, n, 0.6)) return true;
      if (pointInRing(e, n, gardenExclusionRing)) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
