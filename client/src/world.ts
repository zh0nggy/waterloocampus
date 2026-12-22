import { E5Stair, e5Point, IslandAccess, withA02Access } from "./a02Access";
import { CMH_PLAZA, SERVICE_APRONS } from "./landmarks/uwp";
import { DistrictPaving, inDistrict } from "./districtPaving";
import { withA03Access } from "./a03Access";
import { PHILLIP_WIDTH, REZ_ONE_PLAZA, wcriDeck, withA05Access } from "./a05Access";
import { CLAYFIELD_DECK, FORECOURTS, GALLERY_RING, LESTER_WIDTH, PHILLIP_LINES, SITE_EAST, SiteSteps, toSite, UNIVERSITY_LANE, UNIVERSITY_WIDTH } from "./a05Site";
import { a05Eases, a05GradeZones } from "./a05Grade";
import { withA01Access } from "./a01Access";
import * as THREE from "three";
import type { Building, BuildingPart, Entrance, ParkingLot, Path, PathKind, RoofShape, Vec2, WorldData } from "@wc/shared";
import {
  createBuildingMaterials,
  FACADE_TILE_H,
  FACADE_TILE_W,
  pickArchetype,
  type FacadeArchetype,
} from "./facades";
import { buildLandmarks } from "./landmarks";
import type { Obstacle } from "./collision";
import {
  adjustParkingLotsForSidewalks,
  connectParkingLotsToRoads,
  forEachCurbRun,
  isPavedWalk,
  pathHalfWidth,
  MASK_ANY_ROAD,
  MASK_MAIN_ROAD,
  PAVEMENT_HALF_W,
  MASK_WALKWAY,
  PavementIndex,
} from "./pavement";
import { Terrain } from "./terrain";
import { forEachConformalTri } from "./conformal";
import { buildWater } from "./water";
import { buildRailways, campusTracks } from "./railways";

// Local data coords are (x = east, y = north). Three.js world is (x = east, y = up, z = -north).

const ROOF_COLOR = 0x7a7d82;
const PITCHED_ROOF_COLOR = 0x5c4f49;
const PLINTH_COLOR = 0x6f6c66;
const COPING_COLOR = 0xcac6be;
const HVAC_COLOR = 0x9ca1a6;

const PLINTH_HEIGHT = 0.62;
const PLINTH_OFFSET = 0.09;
const PARAPET_HEIGHT = 0.42;
const PARAPET_WIDTH = 0.32;

// Priority hierarchy: parking lot (0.055) > main road (0.042 / 0.036) > small road (0.024).
// Sidewalks/footways are raised outside roads/lots and clipped so they never slice across pavement.
const PATH_STYLE: Record<
  PathKind,
  {
    color: number;
    y: number;
    curbW?: number;
    curbH?: number;
    skirt?: boolean;
  }
> = {
  arterial: { color: 0x4b4f56, y: 0.042, curbW: 0.28, curbH: 0.11 },
  road: { color: 0x54585f, y: 0.036, curbW: 0.24, curbH: 0.10 },
  service: { color: 0x676a6f, y: 0.024, curbW: 0.18, curbH: 0.075 },
  cycleway: { color: 0x5d666c, y: 0.046 },
  footway: { color: 0xd9d5cb, y: 0.060, skirt: true },
  sidewalk: { color: 0xe2e0d9, y: 0.068, skirt: true },
  crossing: { color: 0xefeee8, y: 0.050 },
};

export async function loadWorld(
  url: string,
  onProgress?: (loaded: number, total: number) => void,
): Promise<WorldData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  if (!onProgress || !res.body) {
    const data = (await res.json()) as WorldData;
    onProgress?.(1, 1);
    return withA05Access(withA03Access(withA02Access(withA01Access(data))));
  }
  const totalHeader = Number(res.headers.get("content-length") ?? 0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress(loaded, totalHeader || loaded);
  }
  const merged = new Uint8Array(loaded);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  const text = new TextDecoder().decode(merged);
  return withA05Access(withA03Access(withA02Access(withA01Access(JSON.parse(text) as WorldData))));
}

/** Deterministic hash in [0, 1). */
function hash01(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** Flat non-indexed triangle accumulator backed by growable Float32Arrays (zero JS array overhead). */
class MeshAccumulator {
  private cap: number;
  private count = 0;
  private pos: Float32Array;
  private norm: Float32Array;
  private uv: Float32Array;
  private col: Float32Array;

  constructor(initialVerts = 1024) {
    this.cap = initialVerts;
    this.pos = new Float32Array(initialVerts * 3);
    this.norm = new Float32Array(initialVerts * 3);
    this.uv = new Float32Array(initialVerts * 2);
    this.col = new Float32Array(initialVerts * 3);
  }

  private ensure(extraVerts: number): void {
    const needed = this.count + extraVerts;
    if (needed <= this.cap) return;
    let nextCap = this.cap;
    while (nextCap < needed) nextCap *= 2;
    const grow = (src: Float32Array, stride: number) => {
      const dst = new Float32Array(nextCap * stride);
      dst.set(src.subarray(0, this.count * stride));
      return dst;
    };
    this.pos = grow(this.pos, 3);
    this.norm = grow(this.norm, 3);
    this.uv = grow(this.uv, 2);
    this.col = grow(this.col, 3);
    this.cap = nextCap;
  }

  pushVertex(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    u: number, v: number,
    r: number, g: number, b: number,
  ): void {
    this.ensure(1);
    const i3 = this.count * 3;
    const i2 = this.count * 2;
    this.pos[i3] = x; this.pos[i3 + 1] = y; this.pos[i3 + 2] = z;
    this.norm[i3] = nx; this.norm[i3 + 1] = ny; this.norm[i3 + 2] = nz;
    this.uv[i2] = u; this.uv[i2 + 1] = v;
    this.col[i3] = r; this.col[i3 + 1] = g; this.col[i3 + 2] = b;
    this.count++;
  }

  pushFlatTriXYZ(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    r: number, g: number, b: number,
    ua0 = 0, ua1 = 0,
    ub0 = 1, ub1 = 0,
    uc0 = 0, uc1 = 1,
  ): void {
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const lenSq = nx * nx + ny * ny + nz * nz;
    if (lenSq < 1e-12) return;
    const invLen = 1 / Math.sqrt(lenSq);
    nx *= invLen; ny *= invLen; nz *= invLen;

    this.ensure(3);
    let i3 = this.count * 3;
    let i2 = this.count * 2;
    const pos = this.pos, norm = this.norm, uv = this.uv, col = this.col;

    pos[i3] = ax; pos[i3 + 1] = ay; pos[i3 + 2] = az;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    uv[i2] = ua0; uv[i2 + 1] = ua1;

    i3 += 3; i2 += 2;
    pos[i3] = bx; pos[i3 + 1] = by; pos[i3 + 2] = bz;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    uv[i2] = ub0; uv[i2 + 1] = ub1;

    i3 += 3; i2 += 2;
    pos[i3] = cx; pos[i3 + 1] = cy; pos[i3 + 2] = cz;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    uv[i2] = uc0; uv[i2 + 1] = uc1;

    this.count += 3;
  }

  pushSmoothTriXYZ(
    ax: number, ay: number, az: number, nax: number, nay: number, naz: number,
    bx: number, by: number, bz: number, nbx: number, nby: number, nbz: number,
    cx: number, cy: number, cz: number, ncx: number, ncy: number, ncz: number,
    r: number, g: number, b: number,
  ): void {
    const abx = bx - ax, abz = bz - az;
    const acx = cx - ax, acz = cz - az;
    if (Math.abs(abx * acz - abz * acx) < 1e-6) return;
    // A clipped sliver can collapse only after conversion to the GPU's
    // Float32 positions. Test the actual projected area there as well.
    const x = Math.fround(ax), z = Math.fround(az);
    if (Math.abs((Math.fround(bx) - x) * (Math.fround(cz) - z) -
      (Math.fround(bz) - z) * (Math.fround(cx) - x)) < 1e-6) return;

    this.ensure(3);
    let i3 = this.count * 3;
    let i2 = this.count * 2;
    const pos = this.pos, norm = this.norm, uv = this.uv, col = this.col;

    pos[i3] = ax; pos[i3 + 1] = ay; pos[i3 + 2] = az;
    norm[i3] = nax; norm[i3 + 1] = nay; norm[i3 + 2] = naz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    uv[i2] = 0; uv[i2 + 1] = 0;

    i3 += 3; i2 += 2;
    pos[i3] = bx; pos[i3 + 1] = by; pos[i3 + 2] = bz;
    norm[i3] = nbx; norm[i3 + 1] = nby; norm[i3 + 2] = nbz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    uv[i2] = 1; uv[i2 + 1] = 0;

    i3 += 3; i2 += 2;
    pos[i3] = cx; pos[i3 + 1] = cy; pos[i3 + 2] = cz;
    norm[i3] = ncx; norm[i3 + 1] = ncy; norm[i3 + 2] = ncz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    uv[i2] = 0; uv[i2 + 1] = 1;

    this.count += 3;
  }

  pushFlatQuadXYZ(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    r: number, g: number, b: number,
  ): void {
    this.pushFlatTriXYZ(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b);
    this.pushFlatTriXYZ(ax, ay, az, cx, cy, cz, dx, dy, dz, r, g, b);
  }

  pushFlatTri(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    color: THREE.Color,
    ua: [number, number] = [0, 0],
    ub: [number, number] = [1, 0],
    uc: [number, number] = [0, 1],
  ): void {
    this.pushFlatTriXYZ(
      a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2],
      color.r, color.g, color.b,
      ua[0], ua[1], ub[0], ub[1], uc[0], uc[1],
    );
  }

  pushFlatQuad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    color: THREE.Color,
  ): void {
    this.pushFlatQuadXYZ(
      a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2],
      color.r, color.g, color.b,
    );
  }

  toGeometry(): THREE.BufferGeometry | null {
    if (this.count === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos.subarray(0, this.count * 3), 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(this.norm.subarray(0, this.count * 3), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(this.uv.subarray(0, this.count * 2), 2));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col.subarray(0, this.count * 3), 3));
    return geo;
  }
}

interface OrientedBounds {
  ux: number; uy: number; vx: number; vy: number;
  uMin: number; uMax: number; vMin: number; vMax: number;
  uSpan: number; vSpan: number;
}

function orientedBounds(ring: Vec2[]): OrientedBounds {
  let bestLen = 0, ux = 1, uy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len > bestLen) { bestLen = len; ux = dx / len; uy = dy / len; }
  }
  const vx = -uy, vy = ux;
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const [x, y] of ring) {
    const u = x * ux + y * uy;
    const v = x * vx + y * vy;
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }
  return { ux, uy, vx, vy, uMin, uMax, vMin, vMax, uSpan: uMax - uMin, vSpan: vMax - vMin };
}

function ringArea(ring: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

function pointInRing(x: number, y: number, ring: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distToRing(x: number, y: number, ring: Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j], [bx, by] = ring[i];
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

/**
 * Offset a CCW ring outward (`dist > 0`) or inward (`dist < 0`) with clamped miters
 * so acute corners never spike or self-explode.
 */
function offsetRing(ring: Vec2[], dist: number): Vec2[] {
  const n = ring.length;
  const out: Vec2[] = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = ring[(i - 1 + n) % n];
    const curr = ring[i];
    const next = ring[(i + 1) % n];
    const d1x = curr[0] - prev[0], d1y = curr[1] - prev[1];
    const d2x = next[0] - curr[0], d2y = next[1] - curr[1];
    const l1 = Math.hypot(d1x, d1y), l2 = Math.hypot(d2x, d2y);
    if (l1 < 1e-4 || l2 < 1e-4) {
      out[i] = [curr[0], curr[1]];
      continue;
    }
    // Right-hand (outward for CCW) unit normals in (east, north)
    const n1x = d1y / l1, n1y = -d1x / l1;
    const n2x = d2y / l2, n2y = -d2x / l2;
    let mx = n1x + n2x, my = n1y + n2y;
    const mLen = Math.hypot(mx, my);
    if (mLen < 1e-4) {
      out[i] = [curr[0] + n1x * dist, curr[1] + n1y * dist];
    } else {
      mx /= mLen; my /= mLen;
      const dot = Math.max(0.55, mx * n1x + my * n1y);
      const scale = Math.min(1.6, 1 / dot) * dist;
      out[i] = [curr[0] + mx * scale, curr[1] + my * scale];
    }
  }
  return out;
}

/** Compute subtle neutral vertex tint (preserving window glass colors) + optional curated color nudge. */
function wallVertexTint(b: Building, part: BuildingPart, tint: number): THREE.Color {
  const light = 0.93 + tint * 0.13; // [0.93, 1.06]
  const col = new THREE.Color(light, light, light);
  const rawColour = part.colour ?? b.colour;
  if (rawColour) {
    // Blend gently toward explicit building color so DP/MC/E2 vary subtly without tinting glass.
    col.lerp(new THREE.Color(rawColour), 0.18);
  }
  return col;
}

function resolveRoofColor(b: Building, part: BuildingPart, roofShape: RoofShape | undefined, tint: number): THREE.Color {
  const rawRoof = part.roofColour ?? b.roofColour;
  if (rawRoof) return new THREE.Color(rawRoof);
  if (roofShape === "round" && (part.material ?? b.material) === "glass") {
    const rawCol = part.colour ?? b.colour;
    return rawCol ? new THREE.Color(rawCol).offsetHSL(0, 0.05, 0.05) : new THREE.Color(0x4b7b8a);
  }
  const base = roofShape && roofShape !== "flat" ? PITCHED_ROOF_COLOR : ROOF_COLOR;
  return new THREE.Color(base).offsetHSL(0, 0, (tint - 0.5) * 0.08);
}

/** Add textured vertical walls for a single ring (CCW outer or CW hole) with metre-scale UVs and subtle ground AO. */
function addWallRing(
  acc: MeshAccumulator,
  ring: Vec2[],
  wallBase: number,
  topYAt: (x: number, y: number) => number,
  tintColor: THREE.Color,
  hasGroundAO: boolean,
  uvOriginY = wallBase,
): void {
  const n = ring.length;
  const botAO = hasGroundAO ? 0.84 : 0.93;
  let uCursor = 0;
  let prevDx = 0, prevDy = 0;

  for (let i = 0; i < n; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % n];
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.05) continue;

    const dirX = dx / len, dirY = dy / len;
    // Reset U at sharp architectural corners (> ~30 deg), keep continuous across curved segments.
    if (i === 0 || dirX * prevDx + dirY * prevDy < 0.86) uCursor = 0;
    prevDx = dirX; prevDy = dirY;

    const top1 = topYAt(x1, y1);
    const top2 = topYAt(x2, y2);
    if (top1 <= wallBase + 0.02 && top2 <= wallBase + 0.02) continue;

    // Outward normal in Three.js world (x = east, y = up, z = -north).
    const nx = dy / len;
    const nz = dx / len;

    const u0 = uCursor / FACADE_TILE_W;
    const u1 = (uCursor + len) / FACADE_TILE_W;
    uCursor += len;

    const v0 = (wallBase - uvOriginY) / FACADE_TILE_H;
    const v1a = (top1 - uvOriginY) / FACADE_TILE_H;
    const v1b = (top2 - uvOriginY) / FACADE_TILE_H;

    const br = tintColor.r * botAO, bg = tintColor.g * botAO, bb = tintColor.b * botAO;
    const tr = tintColor.r, tg = tintColor.g, tb = tintColor.b;

    // Tri 1: A -> B -> C
    acc.pushVertex(x1, wallBase, -y1, nx, 0, nz, u0, v0, br, bg, bb);
    acc.pushVertex(x2, wallBase, -y2, nx, 0, nz, u1, v0, br, bg, bb);
    acc.pushVertex(x2, top2, -y2, nx, 0, nz, u1, v1b, tr, tg, tb);
    // Tri 2: A -> C -> D
    acc.pushVertex(x1, wallBase, -y1, nx, 0, nz, u0, v0, br, bg, bb);
    acc.pushVertex(x2, top2, -y2, nx, 0, nz, u1, v1b, tr, tg, tb);
    acc.pushVertex(x1, top1, -y1, nx, 0, nz, u0, v1a, tr, tg, tb);
  }
}

/** Triangulate a polygon (with optional holes) as a horizontal or skillion-sloped cap. */
function addCap(
  acc: MeshAccumulator,
  outer: Vec2[],
  holes: Vec2[][],
  yAt: (x: number, y: number) => number,
  faceUp: boolean,
  color: THREE.Color,
): void {
  const contour = outer.map(([x, y]) => new THREE.Vector2(x, y));
  const holeVecs = holes.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y)));
  const faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
  if (faces.length === 0) return;

  const pts: Vec2[] = [...outer];
  for (const h of holes) pts.push(...h);

  for (const [ia, ib, ic] of faces) {
    const pa = pts[ia], pb = pts[ib], pc = pts[ic];
    const va: [number, number, number] = [pa[0], yAt(pa[0], pa[1]), -pa[1]];
    const vb: [number, number, number] = [pb[0], yAt(pb[0], pb[1]), -pb[1]];
    const vc: [number, number, number] = [pc[0], yAt(pc[0], pc[1]), -pc[1]];
    const ua: [number, number] = [pa[0] / 8, pa[1] / 8];
    const ub: [number, number] = [pb[0] / 8, pb[1] / 8];
    const uc: [number, number] = [pc[0] / 8, pc[1] / 8];

    // triangulateShape returns CCW in (east, north); mapping (e, y, -n) yields +Y normal directly.
    if (faceUp) acc.pushFlatTri(va, vb, vc, color, ua, ub, uc);
    else acc.pushFlatTri(va, vc, vb, color, ua, uc, ub);
  }
}

/** Ground-level stone/concrete plinth & hillside foundation skirt with a clean top bevel. */
function addBasePlinth(acc: MeshAccumulator, ring: Vec2[], bottomY: number, topY: number, tint: number): void {
  const outer = offsetRing(ring, PLINTH_OFFSET);
  const col = new THREE.Color(PLINTH_COLOR).offsetHSL(0, 0, (tint - 0.5) * 0.08);
  const topCol = col.clone().multiplyScalar(1.12);
  const n = ring.length;
  const bevelY = topY - 0.08;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ix1, iy1] = ring[i], [ix2, iy2] = ring[j];
    const [ox1, oy1] = outer[i], [ox2, oy2] = outer[j];
    if (Math.hypot(ox2 - ox1, oy2 - oy1) < 0.05) continue;

    // Outer vertical face extending down below the lowest terrain under the footprint
    acc.pushFlatQuad(
      [ox1, bottomY, -oy1],
      [ox2, bottomY, -oy2],
      [ox2, bevelY, -oy2],
      [ox1, bevelY, -oy1],
      col,
    );
    // Sloped water-table top ledge back to wall face
    acc.pushFlatQuad(
      [ox1, bevelY, -oy1],
      [ox2, bevelY, -oy2],
      [ix2, topY, -iy2],
      [ix1, topY, -iy1],
      topCol,
    );
  }
}

/** Raised coping parapet rim around a flat roof edge for crisp architectural silhouette. */
function addRoofParapet(acc: MeshAccumulator, ring: Vec2[], roofY: number, tint: number): void {
  const inner = offsetRing(ring, -PARAPET_WIDTH);
  const topY = roofY + PARAPET_HEIGHT;
  const wallCol = new THREE.Color(COPING_COLOR).offsetHSL(0, 0, (tint - 0.5) * 0.08);
  const capCol = wallCol.clone().multiplyScalar(1.07);
  const innerCol = wallCol.clone().multiplyScalar(0.80);
  const n = ring.length;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ox1, oy1] = ring[i], [ox2, oy2] = ring[j];
    const [ix1, iy1] = inner[i], [ix2, iy2] = inner[j];
    if (Math.hypot(ox2 - ox1, oy2 - oy1) < 0.08) continue;

    // Outer parapet face
    acc.pushFlatQuad(
      [ox1, roofY, -oy1],
      [ox2, roofY, -oy2],
      [ox2, topY, -oy2],
      [ox1, topY, -oy1],
      wallCol,
    );
    // Top coping lip (facing +Y)
    acc.pushFlatQuad(
      [ox1, topY, -oy1],
      [ox2, topY, -oy2],
      [ix2, topY, -iy2],
      [ix1, topY, -iy1],
      capCol,
    );
    // Inner parapet drop back down to roof membrane
    acc.pushFlatQuad(
      [ix2, roofY, -iy2],
      [ix1, roofY, -iy1],
      [ix1, topY, -iy1],
      [ix2, topY, -iy2],
      innerCol,
    );
  }
}

/** Place 1-2 deterministic rooftop mechanical/HVAC boxes safely inside large flat roofs. */
function addRooftopMechanical(acc: MeshAccumulator, ring: Vec2[], roofY: number, ob: OrientedBounds, seed: number): void {
  const area = Math.abs(ringArea(ring));
  if (area < 420) return;

  const uMid = (ob.uMin + ob.uMax) * 0.5;
  const vMid = (ob.vMin + ob.vMax) * 0.5;
  const bw = Math.min(8.5, Math.max(3.0, ob.uSpan * 0.22));
  const bd = Math.min(6.0, Math.max(2.6, ob.vSpan * 0.22));
  const bh = 1.6 + seed * 1.4;

  const cx = uMid * ob.ux + vMid * ob.vx;
  const cy = uMid * ob.uy + vMid * ob.vy;
  const margin = Math.hypot(bw * 0.5, bd * 0.5) + 1.8;
  if (!pointInRing(cx, cy, ring) || distToRing(cx, cy, ring) < margin) return;

  const col = new THREE.Color(HVAC_COLOR).offsetHSL(0, 0, (seed - 0.5) * 0.08);
  const topCol = col.clone().multiplyScalar(1.08);

  const hw = bw * 0.5, hd = bd * 0.5;
  const toW = (du: number, dv: number, y: number): [number, number, number] => [
    cx + du * ob.ux + dv * ob.vx,
    y,
    -(cy + du * ob.uy + dv * ob.vy),
  ];

  const b0 = toW(-hw, -hd, roofY), b1 = toW(hw, -hd, roofY), b2 = toW(hw, hd, roofY), b3 = toW(-hw, hd, roofY);
  const t0 = toW(-hw, -hd, roofY + bh), t1 = toW(hw, -hd, roofY + bh), t2 = toW(hw, hd, roofY + bh), t3 = toW(-hw, hd, roofY + bh);

  acc.pushFlatQuad(b0, b1, t1, t0, col);
  acc.pushFlatQuad(b1, b2, t2, t1, col);
  acc.pushFlatQuad(b2, b3, t3, t2, col);
  acc.pushFlatQuad(b3, b0, t0, t3, col);
  acc.pushFlatQuad(t0, t1, t2, t3, topCol);
}

/** Add non-flat pitched/vaulted roof cap sitting at `wallTop`. */
function addRoofCap(
  acc: MeshAccumulator,
  ring: Vec2[],
  wallTop: number,
  roofH: number,
  shape: RoofShape,
  roofColor: THREE.Color,
): void {
  if (roofH < 0.3 || ring.length < 3) return;

  if (shape === "round") {
    const ob = orientedBounds(ring);
    if (ob.uSpan < 1 || ob.vSpan < 1) return;
    const segs = 10;
    const toWorld = (u: number, v: number, y: number): [number, number, number] => [
      u * ob.ux + v * ob.vx,
      y,
      -(u * ob.uy + v * ob.vy),
    ];
    const archPt = (u: number, t: number): [number, number, number] =>
      toWorld(u, ob.vMin + t * ob.vSpan, wallTop + Math.sin(t * Math.PI) * roofH);
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs, t1 = (i + 1) / segs;
      const a = archPt(ob.uMin, t0), b = archPt(ob.uMax, t0);
      const c = archPt(ob.uMax, t1), d = archPt(ob.uMin, t1);
      acc.pushFlatQuad(a, b, c, d, roofColor);
      // End caps
      const baseMin0 = toWorld(ob.uMin, ob.vMin + t0 * ob.vSpan, wallTop);
      const baseMin1 = toWorld(ob.uMin, ob.vMin + t1 * ob.vSpan, wallTop);
      acc.pushFlatQuad(baseMin0, a, d, baseMin1, roofColor);
      const baseMax0 = toWorld(ob.uMax, ob.vMin + t0 * ob.vSpan, wallTop);
      const baseMax1 = toWorld(ob.uMax, ob.vMin + t1 * ob.vSpan, wallTop);
      acc.pushFlatQuad(baseMax0, baseMax1, c, b, roofColor);
    }
    return;
  }

  if (shape === "gabled" || shape === "hipped") {
    const ob = orientedBounds(ring);
    if (ob.uSpan < 1 || ob.vSpan < 1) return;
    const inset = shape === "hipped" ? Math.min(ob.vSpan * 0.45, ob.uSpan * 0.3) : 0;
    const vMid = (ob.vMin + ob.vMax) * 0.5;
    const uA = ob.uMin + inset, uB = ob.uMax - inset;
    const toWorld = (u: number, v: number, y: number): [number, number, number] => [
      u * ob.ux + v * ob.vx,
      y,
      -(u * ob.uy + v * ob.vy),
    ];
    const p00 = toWorld(ob.uMin, ob.vMin, wallTop);
    const p10 = toWorld(ob.uMax, ob.vMin, wallTop);
    const p11 = toWorld(ob.uMax, ob.vMax, wallTop);
    const p01 = toWorld(ob.uMin, ob.vMax, wallTop);
    const rA = toWorld(uA, vMid, wallTop + roofH);
    const rB = toWorld(uB, vMid, wallTop + roofH);
    acc.pushFlatQuad(p00, p10, rB, rA, roofColor);
    acc.pushFlatQuad(p11, p01, rA, rB, roofColor);
    acc.pushFlatTri(p01, p00, rA, roofColor);
    acc.pushFlatTri(p10, p11, rB, roofColor);
    return;
  }

  // Pyramidal / dome: fan from each perimeter edge to centroid apex.
  let cx = 0, cy = 0;
  for (const [x, y] of ring) { cx += x; cy += y; }
  cx /= ring.length; cy /= ring.length;
  const apex: [number, number, number] = [cx, wallTop + roofH, -cy];
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[(i + 1) % ring.length];
    acc.pushFlatTri([x1, wallTop, -y1], [x2, wallTop, -y2], apex, roofColor);
  }
}

function buildBuildings(
  buildings: Building[],
  terrain: Terrain,
  entrances: Entrance[] | undefined,
  maxAnisotropy: number,
  skipIds: Set<string>,
  skipPartKeys?: Set<string>,
): THREE.Group {
  const materials = createBuildingMaterials(maxAnisotropy);
  const facadeBuckets: Record<FacadeArchetype, MeshAccumulator> = {
    brutalist: new MeshAccumulator(),
    brick: new MeshAccumulator(),
    glass: new MeshAccumulator(),
    hightech: new MeshAccumulator(),
    highrise: new MeshAccumulator(),
    retail: new MeshAccumulator(),
    service: new MeshAccumulator(),
  };
  const flatRoofAcc = new MeshAccumulator();
  const trimAcc = new MeshAccumulator();
  const glassRoofAcc = new MeshAccumulator();

  for (const b of buildings) {
    if (skipIds.has(b.id)) continue;
    const tint = hash01(b.id);
    const stats = terrain.buildingStats(b, entrances);
    const datumY = stats.datumY;
    const foundationBottomY = terrain.isFlat ? 0 : Math.min(datumY, stats.minY) - 1.5;

    const parts: BuildingPart[] =
      b.parts && b.parts.length > 0
        ? b.parts
        : [{ footprint: b.footprint, holes: b.holes, height: b.height, minHeight: b.minHeight }];

    for (let pi = 0; pi < parts.length; pi++) {
      if (skipPartKeys?.has(`${b.id}:${pi}`)) continue;
      const part = parts[pi];
      const partMinOffset = part.minHeight ?? 0;
      const isGroundPart = partMinOffset <= 0.1;
      const baseY = datumY + partMinOffset;
      const topY = datumY + part.height;
      const totalDepth = Math.max(0.5, topY - baseY);
      const holes = part.holes ?? [];
      const hasHoles = holes.length > 0;
      const roofShape = part.roofShape ?? b.roofShape;
      const ob = orientedBounds(part.footprint);

      let roofH = 0;
      if (!hasHoles && roofShape && roofShape !== "flat") {
        const defaultRoofH = Math.min(Math.max(Math.min(ob.uSpan, ob.vSpan) * 0.25, 1.4), 4.2);
        roofH = Math.min(part.roofHeight ?? b.roofHeight ?? defaultRoofH, Math.max(0.8, totalDepth * 0.45));
      }

      const isPitchedCap = !hasHoles && !!roofShape && roofShape !== "flat" && roofShape !== "skillion" && roofH > 0;
      const isSkillion = !hasHoles && roofShape === "skillion" && ob.vSpan > 0.5 && roofH > 0;
      const isFlatRoof = !isPitchedCap && !isSkillion;

      const wallTop = isPitchedCap ? baseY + Math.max(1.5, totalDepth - roofH) : baseY + totalDepth;
      const hasPlinth = isGroundPart && (wallTop - baseY) >= 3.2;
      const plinthTopY = baseY + PLINTH_HEIGHT;
      const wallBase = hasPlinth ? plinthTopY - 0.04 : (isGroundPart ? foundationBottomY : baseY);
      const uvOriginY = hasPlinth ? plinthTopY - 0.04 : baseY;

      const archetype = pickArchetype(b, part, tint);
      const wallAcc = facadeBuckets[archetype];
      const wallTint = wallVertexTint(b, part, tint);

      const topYAt = isSkillion
        ? (x: number, y: number) => {
            const t = (x * ob.vx + y * ob.vy - ob.vMin) / ob.vSpan;
            return wallTop - roofH + t * roofH;
          }
        : () => wallTop;

      // 1. Exterior & courtyard walls with metre-scale UVs
      addWallRing(wallAcc, part.footprint, wallBase, topYAt, wallTint, isGroundPart, uvOriginY);
      const holeWallBase = isGroundPart ? Math.min(wallBase, foundationBottomY) : baseY;
      for (const hole of holes) {
        addWallRing(wallAcc, hole, holeWallBase, topYAt, wallTint, isGroundPart, uvOriginY);
      }

      // 2. Ground-level architectural plinth extending down into hillsides (zero floating corners)
      if (hasPlinth) {
        addBasePlinth(trimAcc, part.footprint, foundationBottomY, plinthTopY, tint);
      }

      // 3. Roof (flat membrane + parapet + HVAC, skillion cap, or pitched/barrel-vault cap)
      const roofCol = resolveRoofColor(b, part, roofShape, tint);
      if (isFlatRoof || isSkillion) {
        addCap(flatRoofAcc, part.footprint, holes, topYAt, true, roofCol);
        if (isFlatRoof && totalDepth >= 3.6 && Math.min(ob.uSpan, ob.vSpan) >= 3.0) {
          addRoofParapet(trimAcc, part.footprint, wallTop, tint);
          if (!hasHoles && part.height >= 8.0) {
            addRooftopMechanical(trimAcc, part.footprint, wallTop, ob, hash01(`${b.id}:${pi}`));
          }
        }
      } else {
        const capAcc = roofShape === "round" && (part.material ?? b.material) === "glass" ? glassRoofAcc : trimAcc;
        addRoofCap(capAcc, part.footprint, wallTop, roofH, roofShape!, roofCol);
      }

      // 4. Shaded underside cap for elevated skybridges & cantilevered upper floors
      if (partMinOffset > 0.1) {
        const underCol = new THREE.Color(0x6d6c69).offsetHSL(0, 0, (tint - 0.5) * 0.06);
        addCap(trimAcc, part.footprint, holes, () => baseY, false, underCol);
      }
    }
  }

  const group = new THREE.Group();
  const addMesh = (acc: MeshAccumulator, mat: THREE.Material, name: string) => {
    const geo = acc.toGeometry();
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  for (const key of Object.keys(facadeBuckets) as FacadeArchetype[]) {
    addMesh(facadeBuckets[key], materials.facades[key], `buildings-${key}`);
  }
  addMesh(flatRoofAcc, materials.flatRoof, "buildings-flat-roofs");
  addMesh(trimAcc, materials.trim, "buildings-trim");
  addMesh(glassRoofAcc, materials.glassRoof, "buildings-glass-roofs");

  return group;
}

/** Push a terrain-draped ribbon quad along a polyline segment into a `MeshAccumulator`. */
function pushRibbonSegment(
  acc: MeshAccumulator,
  x1: number, n1: number,
  x2: number, n2: number,
  halfW: number,
  yOff: number,
  col: THREE.Color,
  terrain: Terrain,
  extend = 0.45,
  lateralOffset = 0,
): void {
  const dx = x2 - x1, dn = n2 - n1;
  const len = Math.hypot(dx, dn);
  if (len < 0.05) return;
  const tx = dx / len, tn = dn / len;
  const px = -tn, pn = tx; // left perpendicular in (east, north)
  const ex = tx * halfW * extend, en = tn * halfW * extend;
  const ox = px * lateralOffset, on = pn * lateralOffset;

  const ax = x1 - ex + ox + px * halfW, an = n1 - en + on + pn * halfW;
  const bx = x1 - ex + ox - px * halfW, bn = n1 - en + on - pn * halfW;
  const cx = x2 + ex + ox - px * halfW, cn = n2 + en + on - pn * halfW;
  const dxp = x2 + ex + ox + px * halfW, dnp = n2 + en + on + pn * halfW;

  const pa: Vec2 = [ax, an], pb: Vec2 = [bx, bn], pc: Vec2 = [cx, cn], pd: Vec2 = [dxp, dnp];
  pushConformalSmoothTri(acc, pa, pb, pc, yOff, col, terrain);
  pushConformalSmoothTri(acc, pa, pc, pd, yOff, col, terrain);
}

/** Compute smooth clamped miter vectors (pointing left of travel direction) at each polyline vertex. */
function computeMiterVectors(pts: Vec2[]): Vec2[] {
  const n = pts.length;
  const segN: Vec2[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0], dn = pts[i + 1][1] - pts[i][1];
    const l = Math.hypot(dx, dn) || 1;
    segN.push([-dn / l, dx / l]); // left normal in (east, north)
  }
  const miters: Vec2[] = new Array(n);
  for (let i = 0; i < n; i++) {
    if (i === 0) miters[i] = segN[0];
    else if (i === n - 1) miters[i] = segN[n - 2];
    else {
      const a = segN[i - 1], b = segN[i];
      let mx = a[0] + b[0], mn = a[1] + b[1];
      const ml = Math.hypot(mx, mn);
      if (ml < 1e-4) {
        miters[i] = a;
      } else {
        mx /= ml; mn /= ml;
        const dot = Math.max(0.42, mx * a[0] + mn * a[1]);
        const scale = Math.min(1.55, 1 / dot);
        miters[i] = [mx * scale, mn * scale];
      }
    }
  }
  return miters;
}

function lerp2(a: Vec2, b: Vec2, t: number): Vec2 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

const _cnA = new THREE.Vector3();
const _cnB = new THREE.Vector3();
const _cnC = new THREE.Vector3();

/** Emit a terrain-conformal smooth-normal triangle clipped to exact `3 m` terrain triangles (zero facets, zero cracks!). */
function pushConformalSmoothTri(
  acc: MeshAccumulator,
  a: Vec2,
  b: Vec2,
  c: Vec2,
  yOff: number,
  col: THREE.Color,
  terrain: Terrain,
): void {
  const cr = col.r, cg = col.g, cb = col.b;
  if (terrain.isFlat) {
    acc.pushSmoothTriXYZ(
      a[0], yOff, -a[1], 0, 1, 0,
      b[0], yOff, -b[1], 0, 1, 0,
      c[0], yOff, -c[1], 0, 1, 0,
      cr, cg, cb,
    );
    return;
  }
  forEachConformalTri(a, b, c, terrain, (p0, p1, p2) => {
    // Sample at the actual Float32 mesh coordinates. A long clipped ear can
    // have two vertices only a single float apart near a terrain grid line.
    const y0 = terrain.heightAt(Math.fround(p0[0]), Math.fround(p0[1])) + yOff;
    const y1 = terrain.heightAt(Math.fround(p1[0]), Math.fround(p1[1])) + yOff;
    const y2 = terrain.heightAt(Math.fround(p2[0]), Math.fround(p2[1])) + yOff;
    terrain.normalAt(p0[0], p0[1], _cnA);
    terrain.normalAt(p1[0], p1[1], _cnB);
    terrain.normalAt(p2[0], p2[1], _cnC);
    acc.pushSmoothTriXYZ(
      p0[0], y0, -p0[1], _cnA.x, _cnA.y, _cnA.z,
      p1[0], y1, -p1[1], _cnB.x, _cnB.y, _cnB.z,
      p2[0], y2, -p2[1], _cnC.x, _cnC.y, _cnC.z,
      cr, cg, cb,
    );
  });
}

/** Emit a smooth terrain-conformal circular junction cap (eliminates square butt-end notches at T/Y intersections!). */
function pushConformalDisc(
  acc: MeshAccumulator,
  cx: number,
  cn: number,
  radius: number,
  yOff: number,
  col: THREE.Color,
  terrain: Terrain,
  segs = 10,
): void {
  const center: Vec2 = [cx, cn];
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    // CCW in (east, north) -> +Y upward normal in Three.js
    const p0: Vec2 = [cx + Math.cos(a0) * radius, cn + Math.sin(a0) * radius];
    const p1: Vec2 = [cx + Math.cos(a1) * radius, cn + Math.sin(a1) * radius];
    pushConformalSmoothTri(acc, center, p0, p1, yOff, col, terrain);
  }
}

/**
 * Push a terrain-conformal smooth-shaded mitered quad from `(l0, r0)` to `(l1, r1)` facing +Y.
 * Clips directly to the exact `3 m` terrain mesh triangles with continuous smooth `terrain.normalAt()`
 * vertex normals so ALL roads, light-grey walkways, dark-grey cycleways/trails, and crosswalks have
 * ZERO polygon facets, ZERO zig-zag shading, ZERO T-junction cracks, and ZERO below-terrain dips!
 */
function pushMiterQuad(
  acc: MeshAccumulator,
  l0: Vec2, r0: Vec2,
  l1: Vec2, r1: Vec2,
  yOff0: number, yOff1: number,
  col: THREE.Color,
  terrain: Terrain,
  _lateralSubdivs = 1,
): void {
  const yOff = (yOff0 + yOff1) * 0.5;
  pushConformalSmoothTri(acc, l0, r0, r1, yOff, col, terrain);
  pushConformalSmoothTri(acc, l0, r1, l1, yOff, col, terrain);
}

/** Push a terrain-draped 3D mitered curb / skirt bar between inner and outer edges. */
function pushMiterBar(
  acc: MeshAccumulator,
  left0: Vec2, right0: Vec2,
  left1: Vec2, right1: Vec2,
  yBotOff: number, yTopOff: number,
  col: THREE.Color,
  terrain: Terrain,
): void {
  // Use the same triangles as the adjacent pavement. Lifting a whole bar to
  // clear its highest point creates a step where two adjacent bars meet.
  const top = col.clone().multiplyScalar(1.06);
  pushMiterQuad(acc, left0, right0, left1, right1, yTopOff, yTopOff, top, terrain);
  pushPavementWall(acc, left0, left1, yBotOff, yTopOff, col, terrain);
  pushPavementWall(acc, right1, right0, yBotOff, yTopOff, col, terrain);
}

function pushPavementWall(
  acc: MeshAccumulator, a: Vec2, b: Vec2, yBotOff: number, yTopOff: number, col: THREE.Color, terrain: Terrain,
): void {
  const cuts = [1];
  if (!terrain.isFlat) {
    // The height field changes slope only on cell boundaries and SW-NE diagonals.
    const u0 = (a[0] - terrain.meta.minE) / terrain.stepE, u1 = (b[0] - terrain.meta.minE) / terrain.stepE;
    const v0 = (a[1] - terrain.meta.minN) / terrain.stepN, v1 = (b[1] - terrain.meta.minN) / terrain.stepN;
    const split = (start: number, end: number, div = 1, lo = 0, hi = 1) => {
      const s = (start + lo * (end - start)) * div, t = (start + hi * (end - start)) * div;
      for (let k = Math.floor(Math.min(s, t)) + 1; k < Math.max(s, t); k++) {
        cuts.push((k / div - start) / (end - start));
      }
    };
    split(u0, u1);
    split(v0, v1);
    split(u0 - v0, u1 - v1);
    cuts.sort((x, y) => x - y);
    // Each run now lies in a single coarse triangle. Subdivide its wall
    // on the same fine grid as the curb top where the verge is narrow.
    if (terrain.refinedCells.size) {
      let lo = 0;
      const count = cuts.length;
      for (let i = 0; i < count; i++) {
        const hi = cuts[i], mid = (lo + hi) / 2;
        const c = Math.floor(u0 + (u1 - u0) * mid), r = Math.floor(v0 + (v1 - v0) * mid);
        const patch = terrain.refinedCells.get(r * terrain.cols + c);
        if (patch) {
          const div = patch.cols - 1;
          split(u0, u1, div, lo, hi);
          split(v0, v1, div, lo, hi);
          split(u0 - v0, u1 - v1, div, lo, hi);
        }
        lo = hi;
      }
      if (cuts.length > count) cuts.sort((x, y) => x - y);
    }
  }
  let prev = a, h = terrain.heightAt(...a);
  for (const t of cuts) {
    const next = lerp2(a, b, t), y = terrain.heightAt(...next);
    acc.pushFlatQuadXYZ(
      prev[0], h + yBotOff, -prev[1], prev[0], h + yTopOff, -prev[1],
      next[0], y + yTopOff, -next[1], next[0], y + yBotOff, -next[1],
      col.r * 0.84, col.g * 0.84, col.b * 0.84,
    );
    prev = next;
    h = y;
  }
}

/** Paint dashed or solid lane lines cleanly following mitered curves and terrain height. */
function pushMiterStripe(
  acc: MeshAccumulator,
  p0: Vec2, p1: Vec2,
  m0: Vec2, m1: Vec2,
  lat: number,
  width: number,
  yOff: number,
  dashLen: number,
  gapLen: number,
  col: THREE.Color,
  terrain: Terrain,
  shouldSkip: (cx: number, cn: number) => boolean,
): void {
  const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  if (len < 0.4) return;
  const hw = width * 0.5;
  const l0x = p0[0] + m0[0] * (lat + hw), l0y = p0[1] + m0[1] * (lat + hw);
  const r0x = p0[0] + m0[0] * (lat - hw), r0y = p0[1] + m0[1] * (lat - hw);
  const l1x = p1[0] + m1[0] * (lat + hw), l1y = p1[1] + m1[1] * (lat + hw);
  const r1x = p1[0] + m1[0] * (lat - hw), r1y = p1[1] + m1[1] * (lat - hw);
  const dlx = l1x - l0x, dly = l1y - l0y;
  const drx = r1x - r0x, dry = r1y - r0y;

  const emitQuad = (t0: number, t1: number) => {
    const a: Vec2 = [l0x + dlx * t0, l0y + dly * t0];
    const b: Vec2 = [r0x + drx * t0, r0y + dry * t0];
    const c: Vec2 = [r0x + drx * t1, r0y + dry * t1];
    const d: Vec2 = [l0x + dlx * t1, l0y + dly * t1];
    pushConformalSmoothTri(acc, a, b, c, yOff, col, terrain);
    pushConformalSmoothTri(acc, a, c, d, yOff, col, terrain);
  };

  if (gapLen <= 0) {
    const steps = Math.max(1, Math.ceil(len / 2.4));
    for (let k = 0; k < steps; k++) {
      const t0 = k / steps, t1 = (k + 1) / steps, tm = (t0 + t1) * 0.5;
      const cx = p0[0] + (p1[0] - p0[0]) * tm + (m0[0] + (m1[0] - m0[0]) * tm) * lat;
      const cn = p0[1] + (p1[1] - p0[1]) * tm + (m0[1] + (m1[1] - m0[1]) * tm) * lat;
      if (shouldSkip(cx, cn)) continue;
      emitQuad(t0, t1);
    }
    return;
  }

  const period = dashLen + gapLen;
  for (let d = 0.4; d < len - 0.4; d += period) {
    const dEnd = Math.min(len - 0.2, d + dashLen);
    if (dEnd - d < 0.3) break;
    const t0 = d / len, t1 = dEnd / len, tm = (t0 + t1) * 0.5;
    const cx = p0[0] + (p1[0] - p0[0]) * tm + (m0[0] + (m1[0] - m0[0]) * tm) * lat;
    const cn = p0[1] + (p1[1] - p0[1]) * tm + (m0[1] + (m1[1] - m0[1]) * tm) * lat;
    if (shouldSkip(cx, cn)) continue;
    emitQuad(t0, t1);
  }
}

/** Helper to draw a continuous mitered curb/skirt along one side, skipping chunks inside intersections. */
function pushClippedMiterBar(
  acc: MeshAccumulator,
  left0: Vec2, right0: Vec2,
  left1: Vec2, right1: Vec2,
  segLen: number,
  yBotOff: number, yTopOff: number,
  col: THREE.Color,
  terrain: Terrain,
  shouldSkip: (tMid: number, cx: number, cn: number) => boolean,
): void {
  forEachCurbRun(left0, right0, left1, right1, segLen, terrain.isFlat ? Infinity : 3, shouldSkip,
    (start, end) => {
      pushMiterBar(acc, lerp2(left0, left1, start), lerp2(right0, right1, start),
        lerp2(left0, left1, end), lerp2(right0, right1, end), yBotOff, yTopOff, col, terrain);
    });
}

const CONCRETE_OFFSET = 0.004;
const ASPHALT_OFFSET = 0.014;
const ROAD_CAP_SEGMENTS = 12;

// Prepare before landmarks so thresholds, pavement and player movement use the same heights.
function preparePavement(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain): void {
  const lift = terrain.isFlat ? 0 : 0.11;
  terrain.buildWalkwaySurface(world.paths, pavement, {
    arterial: PATH_STYLE.arterial.y + lift,
    road: PATH_STYLE.road.y + lift,
    service: PATH_STYLE.service.y + lift,
    cycleway: PATH_STYLE.cycleway.y + lift,
    crossing: PATH_STYLE.crossing.y + lift,
    sidewalk: PATH_STYLE.sidewalk.y + lift,
    footway: PATH_STYLE.footway.y + lift + CONCRETE_OFFSET,
    asphalt: PATH_STYLE.footway.y + lift + ASPHALT_OFFSET,
  });
  terrain.gradeSite(a05GradeZones(parking, world.buildings, terrain), a05Eases);
  terrain.island = new IslandAccess((e, n) => terrain.heightAt(e, n), terrain.parkingLift);
  terrain.e5Stair = new E5Stair(
    terrain.heightAt(...e5Point(0, 0)) + terrain.parkingLift,
    terrain.heightAt(...e5Point(12.8, 40)) + terrain.parkingLift,
  );
  terrain.a05Steps = new SiteSteps((e, n) => terrain.heightAt(e, n) + terrain.parkingLift);
}

const TRAIL_ASPHALT = 0x5c6168;

function buildPaths(paths: Path[], parking: ParkingLot[], pavement: PavementIndex, ground: Terrain): THREE.Group {
  const group = new THREE.Group();
  group.name = "campus-roads-and-sidewalks";

  const district = new DistrictPaving(parking, ground.railways);
  const concrete = PATH_STYLE.footway.color;
  const surfaceAcc = new MeshAccumulator(65536);
  const curbAcc = new MeshAccumulator(65536);
  const markingAcc = new MeshAccumulator(32768);

  const curbCol = new THREE.Color(0xcbc7be);
  const sidewalkEdgeCol = new THREE.Color(0xc5c1b8);
  const jointCol = new THREE.Color(0xbdb9b0);
  const yellowPaint = new THREE.Color(0xe5c247);
  const whitePaint = new THREE.Color(0xf0efe9);

  // Clean clearance strictly above terrain mesh so ZERO green grass can ever poke through roads or sidewalks.
  const lift = ground.isFlat ? 0 : 0.11;
  const skirtBotOff = ground.isFlat ? 0 : -0.35;
  const LOT_CURB_W = 0.22;

  /** True if point `(x, y)` lies inside any road's asphalt+border curb or any parking lot's pad+border curb. */
  const insideRoadOrLotBorderXY = (x: number, y: number): boolean => {
    const nr = pavement.nearestPathMask(x, y, MASK_ANY_ROAD, 8.0);
    if (nr) {
      // Side curbs stop at the last cross-section. Beyond it, meet the
      // inscribed polygon of the asphalt cap so grass cannot show at the join.
      const outer = nr.beyondEnd
        ? nr.halfW * Math.cos(Math.PI / ROAD_CAP_SEGMENTS)
        : nr.halfW + (PATH_STYLE[nr.kind]?.curbW ?? 0);
      if (nr.dist < outer - 0.01) return true;
    }
    const np = pavement.nearestParkingEdge(x, y, 4.0);
    if (np && (np.inside || np.dist < LOT_CURB_W - 0.01)) return true;
    return false;
  };

  // Clip along the original edges. Projecting buried corners onto the nearest
  // curb can fold an angled approach back across itself at a driveway.
  const clipApproach = (corners: Vec2[], inside: boolean[], y: number, color: THREE.Color, surface: Terrain) => {
    const poly: Vec2[] = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      if (!inside[i]) poly.push(corners[i]);
      if (inside[i] === inside[j]) continue;
      let lo = 0, hi = 1;
      for (let k = 0; k < 11; k++) {
        const mid = (lo + hi) / 2;
        if (insideRoadOrLotBorderXY(...lerp2(corners[i], corners[j], mid)) === inside[i]) lo = mid;
        else hi = mid;
      }
      poly.push(lerp2(corners[i], corners[j], (lo + hi) / 2));
    }
    for (let i = 2; i < poly.length; i++) {
      pushConformalSmoothTri(surfaceAcc, poly[0], poly[i - 1], poly[i], y, color, surface);
    }
  };

  // OSM often splits a continuous drive at a lot boundary. Join equal-width
  // pairs with the same cross-section as an internal bend, without a round cap.
  const ends = new Map<string, Vec2[]>();
  const bikeEnds = new Set<string>();
  const key = (q: Vec2, p: Path) => {
    // At a change of paving material the end sections must still coincide.
    const surface = inDistrict(q) ? "" : p.kind + (p.surface ?? "");
    return [q[0], q[1], surface, pathHalfWidth(p)].join("/");
  };
  for (const p of paths) {
    const pts = p.points, last = pts.length - 1;
    if (last < 1 || p.bridge || p.kind === "crossing") continue;
    for (const [i, j] of [[0, 1], [last, last - 1]]) {
      if (p.kind === "cycleway") bikeEnds.add(pts[i].join("/"));
      const id = key(pts[i], p);
      const neighbours = ends.get(id) ?? [];
      neighbours.push(pts[j]);
      ends.set(id, neighbours);
    }
  }

  for (let pathIdx = 0; pathIdx < paths.length; pathIdx++) {
    const p = paths[pathIdx];
    const terrain = isPavedWalk(p) ? ground.walkwaySurface : ground;
    // Skip terrain-draped ground paths underneath 3D pedestrian bridges & overpasses in Waterloo Park / NRB
    // and the 4 Laurel Creek pedestrian bridges in the University Colleges district
    if (p.bridge && (p.kind === "footway" || p.kind === "cycleway") && p.points.length >= 2) {
      const mid = p.points[Math.floor(p.points.length / 2)];
      if (p.kind === "footway" && mid[0] >= 110 && mid[0] <= 940 && mid[1] >= -835 && mid[1] <= 25) {
        continue;
      }
      // 4 Colleges Laurel Creek bridges: (-187,45), (-136,-30), (-118,-243), (-30,-519)
      // plus REV enclosed glazed footbridge over Laurel Creek: (-877.9, -74.5)
      // plus Ring Road Core elevated skybridges & CPH–University Ave W Pedestrian Overpass (path[231]: [372.4, -8.2])
      const cxBridge = (p.points[0][0] + p.points[p.points.length - 1][0]) * 0.5;
      const cyBridge = (p.points[0][1] + p.points[p.points.length - 1][1]) * 0.5;
      if (
        Math.hypot(mid[0] - -187.2, mid[1] - 45.5) < 10 ||
        Math.hypot(mid[0] - -136.3, mid[1] - -29.6) < 10 ||
        Math.hypot(mid[0] - -118.1, mid[1] - -243.2) < 10 ||
        Math.hypot(mid[0] - -29.8, mid[1] - -519.1) < 10 ||
        Math.hypot(cxBridge - -877.9, cyBridge - -74.5) < 12 ||
        Math.hypot(cxBridge - 372.4, cyBridge - -8.2) < 16 ||   // CPH–University Ave W Overpass
        Math.hypot(cxBridge - -139.2, cyBridge - 187.7) < 12 || // SLC–MC skybridge
        Math.hypot(cxBridge - 33.3, cyBridge - 205.0) < 10 ||   // C2–DC skybridge
        Math.hypot(cxBridge - -79.0, cyBridge - 127.7) < 10 ||  // MC–QNC skybridge
        Math.hypot(cxBridge - -57.5, cyBridge - -16.2) < 10 ||  // STC–NH skybridge
        Math.hypot(cxBridge - 261.7, cyBridge - -33.8) < 10 ||  // E2–DWE skybridge
        Math.hypot(cxBridge - -2.2, cyBridge - 142.6) < 8 ||    // C2–ESC skybridge
        Math.hypot(cxBridge - 221.8, cyBridge - 93.0) < 8 ||    // E2–E3 skybridge
        p.name === "E6 Bridge" || // The elevated link is built with E7. The ground walk has its own route.
        Math.hypot(cxBridge - -221.0, cyBridge - 287.9) < 8     // LHI–BMH skybridge
      ) {
        continue;
      }
    }
    const baseStyle = PATH_STYLE[p.kind] ?? PATH_STYLE.footway;
    const hw = pathHalfWidth(p);
    let pathColor = baseStyle.color;
    let surfYOff = CONCRETE_OFFSET;
    if (p.kind === "footway" && p.surface) {
      if (p.surface === "gravel") {
        pathColor = 0xb6aea0; // compacted crushed-limestone park trail (Waterloo Park Street View 2026-10)
        surfYOff = 0.0;
      } else if (p.surface === "dirt") {
        pathColor = 0x8e7c66; // natural woodland dirt footpath
        surfYOff = -0.012;
      } else if (p.surface === "asphalt") {
        pathColor = TRAIL_ASPHALT; // paved multi-use asphalt park trail
        surfYOff = ASPHALT_OFFSET; // through asphalt covers concrete branch caps on the shared grade
      }
    }
    const style = baseStyle;
    const styleY = style.y + lift + (p.kind === "footway" ? surfYOff : 0);
    const surfCol = new THREE.Color(pathColor);
    // Match lateral cell width (~2.5-3.1 m) to the 3.0 m terrain grid; center-point lifting prevents grass poke-through.
    const lateralSubdivs =
      p.kind === "arterial" ? 4 : p.kind === "road" ? 3 : p.kind === "service" ? 2 : 1;

    // Deduplicate near-identical consecutive points so miters stay clean
    const pts: Vec2[] = [];
    for (const pt of p.points) {
      if (pts.length === 0 || Math.hypot(pt[0] - pts[pts.length - 1][0], pt[1] - pts[pts.length - 1][1]) >= 0.08) {
        pts.push(pt);
      }
    }
    if (pts.length < 2) continue;

    // Flat elevated 3D bridge deck for ANY road bridge (arterial, road, service) so bridges never sag into creeks!
    if (p.bridge && (p.kind === "arterial" || p.kind === "road" || p.kind === "service")) {
      const a0 = pts[0], bEnd = pts[pts.length - 1];
      // Lift deck slightly (+0.04 m) above the endpoint samples & approach chord so 3 m terrain triangles never poke through near abutments
      const yStart = Math.max(
        terrain.heightAt(a0[0], a0[1]),
        terrain.heightAt(a0[0] + (bEnd[0] - a0[0]) * 0.08, a0[1] + (bEnd[1] - a0[1]) * 0.08),
      ) + styleY + 0.03;
      const yEnd = Math.max(
        terrain.heightAt(bEnd[0], bEnd[1]),
        terrain.heightAt(a0[0] + (bEnd[0] - a0[0]) * 0.92, a0[1] + (bEnd[1] - a0[1]) * 0.92),
      ) + styleY + 0.03;
      const mitersBr = computeMiterVectors(pts);
      const cw = style.curbW ?? 0.20;
      const ch = style.curbH ?? 0.10;
      const deckThick = 0.48;
      let totalLen = 0;
      const cumLen: number[] = [0];
      for (let i = 0; i < pts.length - 1; i++) {
        totalLen += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        cumLen.push(totalLen);
      }
      if (totalLen < 0.2) continue;
      const yDeckAt = (s: number) => yStart + (yEnd - yStart) * (s / totalLen);
      const deckSideCol = new THREE.Color(0x9a978f);
      const deckUnderCol = new THREE.Color(0x6e6c67);
      const cr = surfCol.r, cg = surfCol.g, cb = surfCol.b;
      const kr = curbCol.r, kg = curbCol.g, kb = curbCol.b;
      const sr = deckSideCol.r, sg = deckSideCol.g, sb = deckSideCol.b;
      const ur = deckUnderCol.r, ug = deckUnderCol.g, ub = deckUnderCol.b;

      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i], p1 = pts[i + 1];
        const m0 = mitersBr[i], m1 = mitersBr[i + 1];
        const y0 = yDeckAt(cumLen[i]), y1 = yDeckAt(cumLen[i + 1]);
        const l0: Vec2 = [p0[0] + m0[0] * hw, p0[1] + m0[1] * hw];
        const r0: Vec2 = [p0[0] - m0[0] * hw, p0[1] - m0[1] * hw];
        const l1: Vec2 = [p1[0] + m1[0] * hw, p1[1] + m1[1] * hw];
        const r1: Vec2 = [p1[0] - m1[0] * hw, p1[1] - m1[1] * hw];
        const lo0: Vec2 = [p0[0] + m0[0] * (hw + cw), p0[1] + m0[1] * (hw + cw)];
        const ro0: Vec2 = [p0[0] - m0[0] * (hw + cw), p0[1] - m0[1] * (hw + cw)];
        const lo1: Vec2 = [p1[0] + m1[0] * (hw + cw), p1[1] + m1[1] * (hw + cw)];
        const ro1: Vec2 = [p1[0] - m1[0] * (hw + cw), p1[1] - m1[1] * (hw + cw)];

        // 1. Flat elevated road asphalt deck (top +Y upward winding)
        surfaceAcc.pushFlatQuadXYZ(l0[0], y0, -l0[1], r0[0], y0, -r0[1], r1[0], y1, -r1[1], l1[0], y1, -l1[1], cr, cg, cb);

        // 2. Elevated concrete curbs (top + inner + outer faces) & concrete girder slab sides + soffit
        const yc0 = y0 + ch, yc1 = y1 + ch;
        const yb0 = y0 - deckThick, yb1 = y1 - deckThick;
        // Left curb top & inner face
        curbAcc.pushFlatQuadXYZ(lo0[0], yc0, -lo0[1], l0[0], yc0, -l0[1], l1[0], yc1, -l1[1], lo1[0], yc1, -lo1[1], kr, kg, kb);
        curbAcc.pushFlatQuadXYZ(l0[0], y0, -l0[1], l1[0], y1, -l1[1], l1[0], yc1, -l1[1], l0[0], yc0, -l0[1], kr, kg, kb);
        // Left outer girder vertical wall (curb top down to deck soffit)
        curbAcc.pushFlatQuadXYZ(lo1[0], yb1, -lo1[1], lo0[0], yb0, -lo0[1], lo0[0], yc0, -lo0[1], lo1[0], yc1, -lo1[1], sr, sg, sb);
        // Right curb top & inner face
        curbAcc.pushFlatQuadXYZ(r0[0], yc0, -r0[1], ro0[0], yc0, -ro0[1], ro1[0], yc1, -ro1[1], r1[0], yc1, -r1[1], kr, kg, kb);
        curbAcc.pushFlatQuadXYZ(r1[0], y1, -r1[1], r0[0], y0, -r0[1], r0[0], yc0, -r0[1], r1[0], yc1, -r1[1], kr, kg, kb);
        // Right outer girder vertical wall (curb top down to deck soffit)
        curbAcc.pushFlatQuadXYZ(ro0[0], yb0, -ro0[1], ro1[0], yb1, -ro1[1], ro1[0], yc1, -ro1[1], ro0[0], yc0, -ro0[1], sr, sg, sb);
        // Underside concrete soffit (-Y downward facing)
        curbAcc.pushFlatQuadXYZ(lo0[0], yb0, -lo0[1], lo1[0], yb1, -lo1[1], ro1[0], yb1, -ro1[1], ro0[0], yb0, -ro0[1], ur, ug, ub);
      }

      // 3. Concrete bank abutments seated into both approaches (t = 0..0.11 & 0.89..1.00)
      const abSpan = Math.min(2.2, totalLen * 0.12);
      const abDirX = (bEnd[0] - a0[0]) / totalLen, abDirN = (bEnd[1] - a0[1]) / totalLen;
      const abPx = -abDirN * (hw + cw), abPn = abDirX * (hw + cw);
      for (const isStart of [true, false]) {
        const s0 = isStart ? 0 : totalLen - abSpan;
        const s1 = isStart ? abSpan : totalLen;
        const e0 = a0[0] + abDirX * s0, n0 = a0[1] + abDirN * s0;
        const e1 = a0[0] + abDirX * s1, n1 = a0[1] + abDirN * s1;
        const yt0 = yDeckAt(s0) - deckThick, yt1 = yDeckAt(s1) - deckThick;
        const yg = Math.min(terrain.heightAt(e0, n0), terrain.heightAt(e1, n1)) - 1.6;
        const al0: Vec2 = [e0 + abPx, n0 + abPn], ar0: Vec2 = [e0 - abPx, n0 - abPn];
        const al1: Vec2 = [e1 + abPx, n1 + abPn], ar1: Vec2 = [e1 - abPx, n1 - abPn];
        curbAcc.pushFlatQuadXYZ(al1[0], yg, -al1[1], al0[0], yg, -al0[1], al0[0], yt0, -al0[1], al1[0], yt1, -al1[1], ur, ug, ub);
        curbAcc.pushFlatQuadXYZ(ar0[0], yg, -ar0[1], ar1[0], yg, -ar1[1], ar1[0], yt1, -ar1[1], ar0[0], yt0, -ar0[1], ur, ug, ub);
        curbAcc.pushFlatQuadXYZ(al0[0], yg, -al0[1], ar0[0], yg, -ar0[1], ar0[0], yt0, -ar0[1], al0[0], yt0, -al0[1], ur, ug, ub);
        curbAcc.pushFlatQuadXYZ(ar1[0], yg, -ar1[1], al1[0], yg, -al1[1], al1[0], yt1, -al1[1], ar1[0], yt1, -ar1[1], ur, ug, ub);
      }
      continue;
    }

    if (p.kind === "crossing") {
      // 1. Concrete curb-ramp apron on the boulevard BETWEEN sidewalk and road curb (zero grass gap!)
      // 2. Painted white zebra crosswalk bars STRICTLY on road asphalt (never on grass or sidewalks!)
      const apronCol = new THREE.Color(PATH_STYLE.sidewalk.color);
      // A crossing joining two cycleways keeps the lane width and finish
      // right up to the road. The road still carries the zebra bars.
      const cycling = bikeEnds.has(pts[0].join("/")) && bikeEnds.has(pts[pts.length - 1].join("/"));
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i], p1 = pts[i + 1];
        const [x1, n1] = p0, [x2, n2] = p1;
        const len = Math.hypot(x2 - x1, n2 - n1);
        if (len < 0.3) continue;
        const tx = (x2 - x1) / len, tn = (n2 - n1) / len;
        const px = -tn, pn = tx;

        const merged = inDistrict(p0, p1);
        const apronHW = cycling && merged ? PAVEMENT_HALF_W.cycleway : 1.0;
        const l0: Vec2 = [x1 + px * apronHW, n1 + pn * apronHW];
        const r0: Vec2 = [x1 - px * apronHW, n1 - pn * apronHW];
        const l1: Vec2 = [x2 + px * apronHW, n2 + pn * apronHW];
        const r1: Vec2 = [x2 - px * apronHW, n2 - pn * apronHW];
        if (merged) district.segment(p0, p1, [l0, r0, r1, l1],
          cycling ? PATH_STYLE.cycleway.color : concrete, false, apronHW, !cycling);
        const steps = merged ? 0 : Math.max(1, Math.ceil(len / 0.35));
        let prevA = l0, prevB = r0;
        let prevInA = insideRoadOrLotBorderXY(prevA[0], prevA[1]);
        let prevInB = insideRoadOrLotBorderXY(prevB[0], prevB[1]);
        for (let k = 0; k < steps; k++) {
          const t1 = (k + 1) / steps;
          const a1 = lerp2(l0, l1, t1), b1 = lerp2(r0, r1, t1);
          const inA1 = insideRoadOrLotBorderXY(a1[0], a1[1]);
          const inB1 = insideRoadOrLotBorderXY(b1[0], b1[1]);
          if (!(prevInA && prevInB && inA1 && inB1)) {
            clipApproach([prevA, prevB, b1, a1], [prevInA, prevInB, inB1, inA1],
              PATH_STYLE.sidewalk.y + lift, apronCol, ground.walkwaySurface);
          }
          prevA = a1; prevB = b1; prevInA = inA1; prevInB = inB1;
        }

        // White zebra crosswalk bars strictly inside road asphalt
        const barW = 0.44, step = 0.92, halfBar = 1.35;
        for (let d = 0.45; d < len - 0.35; d += step) {
          const cx = x1 + tx * d, cn = n1 + tn * d;
          const ax = cx - px * halfBar, an = cn - pn * halfBar;
          const bx = cx + px * halfBar, bn = cn + pn * halfBar;
          if (pavement.inParking(cx, cn) || pavement.inParking(ax, an) || pavement.inParking(bx, bn)) continue;
          if (
            !pavement.inPathMask(cx, cn, MASK_ANY_ROAD, -0.45) ||
            !pavement.inPathMask(ax, an, MASK_ANY_ROAD, -0.30) ||
            !pavement.inPathMask(bx, bn, MASK_ANY_ROAD, -0.30)
          ) continue;
          pushMiterQuad(
            markingAcc,
            [ax - tx * (barW * 0.5), an - tn * (barW * 0.5)],
            [ax + tx * (barW * 0.5), an + tn * (barW * 0.5)],
            [bx - tx * (barW * 0.5), bn - tn * (barW * 0.5)],
            [bx + tx * (barW * 0.5), bn + tn * (barW * 0.5)],
            merged ? ground.parkingLift + 0.012 : styleY + 0.016,
            merged ? ground.parkingLift + 0.012 : styleY + 0.016,
            whitePaint,
            merged ? ground : terrain,
            1,
          );
        }
      }
      continue;
    }

    const miters = computeMiterVectors(pts);
    const joined = new Set<number>();
    const last = pts.length - 1;
    for (const [i, j] of [[0, 1], [last, last - 1]]) {
      const neighbours = ends.get(key(pts[i], p));
      if (neighbours?.length !== 2) continue;
      const other = neighbours.find(q => q !== pts[j]);
      if (!other) continue;
      // At acute forks a clamped miter narrows both approaches before
      // their meeting point. Let the district join their full-width ends.
      const [x, y] = pts[i];
      if (inDistrict(pts[i]) && (other[0] - x) * (pts[j][0] - x) + (other[1] - y) * (pts[j][1] - y) > 0) continue;
      const bend = i === 0 ? [other, pts[i], pts[j]] : [pts[j], pts[i], other];
      miters[i] = computeMiterVectors(bend)[1];
      joined.add(i);
    }
    const isWalk = p.kind === "sidewalk" || p.kind === "footway" || p.kind === "cycleway";

    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const m0 = miters[i], m1 = miters[i + 1];
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (len < 0.08) continue;

      const l0: Vec2 = [p0[0] + m0[0] * hw, p0[1] + m0[1] * hw];
      const r0: Vec2 = [p0[0] - m0[0] * hw, p0[1] - m0[1] * hw];
      const l1: Vec2 = [p1[0] + m1[0] * hw, p1[1] + m1[1] * hw];
      const r1: Vec2 = [p1[0] - m1[0] * hw, p1[1] - m1[1] * hw];
      const merged = !p.bridge && inDistrict(p0, p1);
      if (merged) {
        district.segment(p0, p1, [l0, r0, r1, l1], p.kind === "sidewalk" ? concrete : pathColor, !isWalk, hw, p.kind === "sidewalk");
      } else if (!p.bridge && ((i > 0 && inDistrict(pts[i - 1], p0)) ||
                 (i + 2 < pts.length && inDistrict(p1, pts[i + 2])))) {
        district.continuation([l0, r0, r1, l1]);
      }

      const walkNearRoadOrLot = isWalk
        ? pavement.hasRoadOrLotInBox(
            Math.min(l0[0], r0[0], l1[0], r1[0]) - 2.0,
            Math.min(l0[1], r0[1], l1[1], r1[1]) - 2.0,
            Math.max(l0[0], r0[0], l1[0], r1[0]) + 2.0,
            Math.max(l0[1], r0[1], l1[1], r1[1]) + 2.0,
          )
        : false;

      const paintHeight = merged ? ground.parkingLift : styleY;
      const paintSurface = merged ? ground : terrain;
      // Mitered painted road markings (following road curves smoothly & clipped out of parking lots)
      const skipMark = (cx: number, cn: number) =>
        pavement.inParking(cx, cn) || pavement.inPathMask(cx, cn, MASK_MAIN_ROAD, -0.5, pathIdx, i);

      if (p.kind === "arterial" && p.width === UNIVERSITY_WIDTH) {
        // Its surveyed lines are drawn with the street details of A05.
      } else if (p.kind === "arterial") {
        pushMiterStripe(markingAcc, p0, p1, m0, m1, -0.14, 0.12, paintHeight + 0.009, 0, 0, yellowPaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, 0.14, 0.12, paintHeight + 0.009, 0, 0, yellowPaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, 3.1, 0.12, paintHeight + 0.009, 3.0, 4.5, whitePaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, -3.1, 0.12, paintHeight + 0.009, 3.0, 4.5, whitePaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, hw - 0.35, 0.12, paintHeight + 0.009, 0, 0, whitePaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, -(hw - 0.35), 0.12, paintHeight + 0.009, 0, 0, whitePaint, paintSurface, skipMark);
      } else if (p.kind === "road" && p.name === "Phillip Street" && p.width === PHILLIP_WIDTH) {
        const z0 = toSite(...p0)[1], z1 = toSite(...p1)[1];
        const east = m0[0] * SITE_EAST[0] + m0[1] * SITE_EAST[1] < 0 ? -1 : 1;
        const shift = (z: number, offset: number): [Vec2, Vec2] => {
          const t = (z - z0) / (z1 - z0), [x, y] = lerp2(p0, p1, t), m = lerp2(m0, m1, t);
          return [[x + east * offset * m[0], y + east * offset * m[1]], m];
        };
        for (const { line, white } of PHILLIP_LINES) for (let k = 1; k < line.length; k++) {
          const [za, a] = line[k - 1], [zb, b] = line[k];
          const from = Math.max(za, Math.min(z0, z1)), to = Math.min(zb, Math.max(z0, z1));
          if (to - from < 0.1) continue;
          const [q0, n0] = shift(from, a + (b - a) * (from - za) / (zb - za));
          const [q1, n1] = shift(to, a + (b - a) * (to - za) / (zb - za));
          pushMiterStripe(markingAcc, q0, q1, n0, n1, 0, 0.11,
            paintHeight + 0.008, 0, 0, white ? whitePaint : yellowPaint, paintSurface, skipMark);
        }
      } else if (p.kind === "road" && p.width !== LESTER_WIDTH) {
        pushMiterStripe(markingAcc, p0, p1, m0, m1, 0, 0.12, paintHeight + 0.008, 3.2, 3.2, yellowPaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, hw - 0.30, 0.11, paintHeight + 0.008, 0, 0, whitePaint, paintSurface, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, -(hw - 0.30), 0.11, paintHeight + 0.008, 0, 0, whitePaint, paintSurface, skipMark);
      } else if (p.kind === "cycleway" && p.width !== UNIVERSITY_LANE) {
        pushMiterStripe(markingAcc, p0, p1, m0, m1, 0, 0.08, paintHeight + 0.008, 2.0, 2.8, whitePaint, paintSurface, (cx, cn) => walkNearRoadOrLot && insideRoadOrLotBorderXY(cx, cn));
      }
      if (p.kind === "sidewalk") {
        for (let d = 1.8; d < len - 0.4; d += 1.8) {
          const tm = d / len;
          const cx = p0[0] + (p1[0] - p0[0]) * tm, cn = p0[1] + (p1[1] - p0[1]) * tm;
          if (pavement.inPathMask(cx, cn, MASK_ANY_ROAD, 0.8, pathIdx, i) ||
              pavement.inPathMask(cx, cn, MASK_WALKWAY, 0.0, pathIdx, i) ||
              (walkNearRoadOrLot && insideRoadOrLotBorderXY(cx, cn))) continue;
          if (merged) {
            const dt = 0.022 / len;
            district.joint([lerp2(l0, l1, tm - dt), lerp2(r0, r1, tm - dt),
              lerp2(r0, r1, tm + dt), lerp2(l0, l1, tm + dt)]);
          } else {
            const jl = lerp2(l0, l1, tm), jr = lerp2(r0, r1, tm);
            pushRibbonSegment(markingAcc, jl[0], jl[1], jr[0], jr[1], 0.022, paintHeight + 0.005, jointCol, paintSurface, 0);
          }
        }
      }
      if (merged) continue;

      // Test the actual miter corners, including both ends. Centreline tests
      // miss the outside of a turn and leave triangular holes in driveways.
      const skipRoadSurfaceAt = (start: number, end: number): boolean => {
        const middle = lerp2(p0, p1, (start + end) / 2);
        const lot = pavement.inParkingDeep(...middle, 0.55);
        const main = p.kind === "service" && pavement.inPathMask(...middle, MASK_MAIN_ROAD, -0.35, pathIdx, i);
        if (!lot && !main) return false;
        const corners = [lerp2(l0, l1, start), lerp2(r0, r1, start), lerp2(l0, l1, end), lerp2(r0, r1, end)];
        return (lot && corners.every(q => pavement.inParkingDeep(...q, 0.05))) ||
          (main && corners.every(q => pavement.inPathMask(...q, MASK_MAIN_ROAD, -0.05, pathIdx, i)));
      };

      // Fine chunking (0.35m for walkways near roads/lots, 1.4m for roads) with edge clipping at road and lot borders.
      const chunkLen = isWalk ? (walkNearRoadOrLot ? 0.35 : 2.4) : 1.4;
      const steps = Math.max(1, Math.ceil(len / chunkLen));
      const drawnChunk = new Uint8Array(steps);
      const maxRunChunks = terrain.isFlat ? steps : Math.max(1, Math.round(2.4 / chunkLen));

      // Coalesce consecutive unobstructed chunks up to ~2.4 m on sloped terrain (terrain triangles are 3.0 m).
      let runStart = -1;
      const flushFlatRun = (runEnd: number) => {
        if (runStart < 0) return;
        const t0 = runStart / steps, t1 = runEnd / steps;
        pushMiterQuad(
          surfaceAcc,
          lerp2(l0, l1, t0), lerp2(r0, r1, t0),
          lerp2(l0, l1, t1), lerp2(r0, r1, t1),
          styleY, styleY,
          surfCol,
          terrain,
          lateralSubdivs,
        );
        runStart = -1;
      };

      if (isWalk && !walkNearRoadOrLot) {
        drawnChunk.fill(1);
        for (let k = 0; k < steps; k++) {
          if (runStart < 0) runStart = k;
          if (k + 1 - runStart >= maxRunChunks) flushFlatRun(k + 1);
        }
        flushFlatRun(steps);
      } else if (isWalk) {
        let prevA = l0, prevB = r0;
        let prevInA = insideRoadOrLotBorderXY(prevA[0], prevA[1]);
        let prevInB = insideRoadOrLotBorderXY(prevB[0], prevB[1]);
        for (let k = 0; k < steps; k++) {
          const t1 = (k + 1) / steps;
          const a1 = lerp2(l0, l1, t1), b1 = lerp2(r0, r1, t1);
          const inA1 = insideRoadOrLotBorderXY(a1[0], a1[1]);
          const inB1 = insideRoadOrLotBorderXY(b1[0], b1[1]);
          // Only skip when ALL 4 corners have crossed inside the road/lot border (eliminates angled grass triangles!)
          if (prevInA && prevInB && inA1 && inB1) {
            flushFlatRun(k);
          } else {
            drawnChunk[k] = 1;
            if (!prevInA && !prevInB && !inA1 && !inB1) {
              if (runStart < 0) runStart = k;
              if (k + 1 - runStart >= maxRunChunks) flushFlatRun(k + 1);
            } else {
              flushFlatRun(k);
              clipApproach([prevA, prevB, b1, a1], [prevInA, prevInB, inB1, inA1], styleY, surfCol, terrain);
            }
          }
          prevA = a1; prevB = b1; prevInA = inA1; prevInB = inB1;
        }
        flushFlatRun(steps);
      } else {
        for (let k = 0; k < steps; k++) {
          if (skipRoadSurfaceAt(k / steps, (k + 1) / steps)) {
            flushFlatRun(k);
            continue;
          }
          drawnChunk[k] = 1;
          if (runStart < 0) runStart = k;
          if (k + 1 - runStart >= maxRunChunks) flushFlatRun(k + 1);
        }
        flushFlatRun(steps);
      }

      // Leave openings through the curb at drives, lots and rail crossings.
      if (style.curbW && style.curbH && len >= 0.4) {
        const cw = style.curbW;
        const lOut0: Vec2 = [p0[0] + m0[0] * (hw + cw), p0[1] + m0[1] * (hw + cw)];
        const lOut1: Vec2 = [p1[0] + m1[0] * (hw + cw), p1[1] + m1[1] * (hw + cw)];
        const rOut0: Vec2 = [p0[0] - m0[0] * (hw + cw), p0[1] - m0[1] * (hw + cw)];
        const rOut1: Vec2 = [p1[0] - m1[0] * (hw + cw), p1[1] - m1[1] * (hw + cw)];

        const skipRoadCurb = (_tm: number, cx: number, cn: number): boolean =>
          district.onTrack(cx, cn) || pavement.inParking(cx, cn) ||
          pavement.inPathMask(cx, cn, MASK_ANY_ROAD, 0.04, pathIdx, i);

        // Left curb (outer is left of inner -> left0=lOut0, right0=l0)
        pushClippedMiterBar(curbAcc, lOut0, l0, lOut1, l1, len, skirtBotOff, style.curbH + lift, curbCol, terrain, skipRoadCurb);
        // Right curb (inner is left of outer -> left0=r0, right0=rOut0)
        pushClippedMiterBar(curbAcc, r0, rOut0, r1, rOut1, len, skirtBotOff, style.curbH + lift, curbCol, terrain, skipRoadCurb);
      }

      // Sidewalk/footway/cycleway edge skirts — stop cleanly at the outer face of road/lot borders (zero overlap!)
      if ((style.skirt || (p.kind === "cycleway" && !terrain.isFlat)) && len >= 0.4) {
        const sw = 0.08;
        const lOut0: Vec2 = [p0[0] + m0[0] * (hw + sw), p0[1] + m0[1] * (hw + sw)];
        const lOut1: Vec2 = [p1[0] + m1[0] * (hw + sw), p1[1] + m1[1] * (hw + sw)];
        const rOut0: Vec2 = [p0[0] - m0[0] * (hw + sw), p0[1] - m0[1] * (hw + sw)];
        const rOut1: Vec2 = [p1[0] - m1[0] * (hw + sw), p1[1] - m1[1] * (hw + sw)];

        const skipSkirt = (tm: number, cx: number, cn: number): boolean => {
          const ci = Math.min(steps - 1, Math.floor(tm * steps));
          if (!drawnChunk[ci]) return true; // never stick out beyond drawn concrete!
          if (walkNearRoadOrLot && insideRoadOrLotBorderXY(cx, cn)) return true;
          // The rounded end of a 2.1 m door approach can just reach the far
          // edge of a 2 m sidewalk. Only open that skirt for a crossing path.
          const margin = p.kind === "sidewalk" ? -sw / 2 : 0.02;
          return pavement.inPathMask(cx, cn, MASK_WALKWAY, margin, pathIdx, i);
        };

        const edgeCol = p.kind === "cycleway" || (p.kind === "footway" && p.surface) ? surfCol : sidewalkEdgeCol;
        pushClippedMiterBar(curbAcc, lOut0, l0, lOut1, l1, len, skirtBotOff, styleY, edgeCol, terrain, skipSkirt);
        pushClippedMiterBar(curbAcc, r0, rOut0, r1, rOut1, len, skirtBotOff, styleY, edgeCol, terrain, skipSkirt);
      }
    }

    // A miter already closes the outside of a bend. Full discs at interior
    // vertices protrude on both sides of an acute turn.
    for (const vi of [0, last]) {
      if (joined.has(vi) || inDistrict(pts[vi], pts[vi === 0 ? 1 : last - 1])) continue;
      const [px, pn] = pts[vi];
      if (isWalk) {
        // Keep walkway junction caps strictly outside road/parking curb borders so they never poke onto roads!
        if (insideRoadOrLotBorderXY(px, pn)) continue;
        const nr = pavement.nearestPathMask(px, pn, MASK_ANY_ROAD, hw + 6.8);
        if (nr && nr.dist < nr.halfW + (PATH_STYLE[nr.kind]?.curbW ?? 0) + hw - 0.04) continue;
        const np = pavement.nearestParkingEdge(px, pn, hw + 0.5);
        if (np && (np.inside || np.dist < LOT_CURB_W + hw - 0.04)) continue;
        pushConformalDisc(surfaceAcc, px, pn, hw, styleY, surfCol, terrain, 10);
      } else {
        // Road/service junction cap: skip if deep inside a parking lot or higher-priority main road.
        if (pavement.inParkingDeep(px, pn, 0.55)) continue;
        if (p.kind === "service" && pavement.inPathMask(px, pn, MASK_MAIN_ROAD, -0.35, pathIdx)) continue;
        pushConformalDisc(surfaceAcc, px, pn, hw, styleY, surfCol, terrain, ROAD_CAP_SEGMENTS);
      }
    }

  }

  for (const pad of pavement.concretePads) district.add(pad, concrete, false);
  district.add(CMH_PLAZA, concrete, false);
  district.add(REZ_ONE_PLAZA, concrete, false);
  for (const court of FORECOURTS) district.add(court, concrete, false);
  // The shared drive and parallel asphalt trail form a single paved
  // frontage. Fill the narrow median between their surveyed centrelines.
  district.add([[288.17, 205.88], [330.25, 229.37], [344.72, 235.76],
    [346.02, 232.99], [322.19, 220.09], [290.04, 202.52]], TRAIL_ASPHALT, false);
  const slabs = ground.e5Stair?.slabs ?? [];
  const elevated = slabs.map(s => [e5Point(s.start, s.left), e5Point(s.start, s.right),
    e5Point(s.end, s.right), e5Point(s.end, s.left)]);
  pavement.districtRiseAt = district.render((rings, color, rise, layer) => {
    const vectors = rings.map(r => r.map(([e, n]) => new THREE.Vector2(e, n)));
    const points = rings.flat();
    // Distinguish the drive from the slightly lighter parking bays.
    const col = new THREE.Color(color === PATH_STYLE.service.color ? TRAIL_ASPHALT : color);
    const top = ground.parkingLift + rise;
    const acc = layer === "joint" ? markingAcc : layer === "border" ? curbAcc : surfaceAcc;
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(vectors[0], vectors.slice(1))) {
      pushConformalSmoothTri(acc, points[a], points[b], points[c], top, col, ground);
    }
    if (layer === "border") {
      for (const ring of rings) {
        for (let i = 0; i < ring.length; i++) {
          pushPavementWall(acc, ring[(i + 1) % ring.length], ring[i], skirtBotOff, top, col, ground);
        }
      }
    }
  }, {
    roadPriority: [PATH_STYLE.arterial.color, PATH_STYLE.road.color, PATH_STYLE.service.color],
    asphalt: TRAIL_ASPHALT, cycle: PATH_STYLE.cycleway.color, boardwalk: wcriDeck,
    elevated: elevated.concat(ground.island?.ramps.map(r => r.outline) ?? [],
      ground.a05Steps?.flights.flatMap(f => f.steps.map(step => step.ring)) ?? [], [GALLERY_RING]),
    aprons: SERVICE_APRONS, service: PATH_STYLE.service.color, concrete, joint: jointCol.getHex(),
  });

  // The approach, tactile edges and cheeks share both end sections.
  const island = ground.island;
  if (island) {
    const yellow = new THREE.Color(0xe6b41c), panel = new THREE.Color(0xc8c5bc);
    const side = new THREE.Color(0x929490);
    for (const { at, base } of island.ramps) {
      const vertex = (t: number, s: number, inset: number, bottom = false): [number, number, number] => {
        const [x, n] = at(t, s, inset);
        return [x, bottom ? ground.heightAt(x, n) - 0.5 : t ? island.deck : base, -n];
      };
      surfaceAcc.pushFlatQuad(vertex(0, 1, 0.22), vertex(0, -1, 0.22),
        vertex(1, -1, 0.22), vertex(1, 1, 0.22), panel);
      for (const sign of [1, -1]) {
        const a = sign > 0 ? 0 : 1, b = 1 - a;
        surfaceAcc.pushFlatQuad(vertex(a, sign, 0), vertex(a, sign, 0.22),
          vertex(b, sign, 0.22), vertex(b, sign, 0), yellow);
        curbAcc.pushFlatQuad(vertex(a, sign, 0, true), vertex(a, sign, 0),
          vertex(b, sign, 0), vertex(b, sign, 0, true), side);
      }
      curbAcc.pushFlatQuad(vertex(0, 1, 0, true), vertex(0, -1, 0, true),
        vertex(0, -1, 0), vertex(0, 1, 0), side);
    }
  }

  // E5 has two flights and a long sloping return. Put the tops in the
  // pavement batch so coverage checks measure the same steps the player uses.
  const trim = new THREE.Color(0xbcb9ae);
  const slab = new THREE.Color(0xd2cfc6);
  for (const [i, s] of slabs.entries()) {
    const [a, b, c, d] = elevated[i];
    const topStrip = (u: number, w: number, v: number, z: number, color: THREE.Color) => {
      const [p, q, r, t] = [e5Point(u, v), e5Point(u, z), e5Point(w, z), e5Point(w, v)];
      const h = (k: number) => s.y0 + (s.y1 - s.y0) * (k - s.left) / (s.right - s.left);
      surfaceAcc.pushFlatQuadXYZ(p[0], h(v), -p[1], q[0], h(z), -q[1],
        r[0], h(z), -r[1], t[0], h(v), -t[1], color.r, color.g, color.b);
    };
    // Split the actual treads and the sloping return into adjoining strips.
    // Leave the turn onto the landing open.
    const edge = 0.095;
    if (s.y0 !== s.y1) {
      topStrip(s.start, s.start + edge, s.left, s.right, trim);
      topStrip(s.start + edge, s.end - edge, s.left, s.right, slab);
      topStrip(s.end - edge, s.end, s.left, s.right, trim);
    } else {
      const right = s.start < 11.6 ? s.right - edge : s.right;
      topStrip(s.start, s.end, s.left, s.left + edge, trim);
      topStrip(s.start, s.end, s.left + edge, right, slab);
      if (right < s.right) topStrip(s.start, s.end, right, s.right, trim);
    }
    const side = (p: Vec2, q: Vec2, y: number, h: number) => {
      curbAcc.pushFlatQuadXYZ(p[0], y, -p[1], p[0], ground.heightAt(...p) - 0.6, -p[1],
        q[0], ground.heightAt(...q) - 0.6, -q[1], q[0], h, -q[1], 0.37, 0.35, 0.32);
    };
    side(a, b, s.y0, s.y1);
    side(b, c, s.y1, s.y1);
    side(c, d, s.y1, s.y0);
    side(d, a, s.y0, s.y0);
  }
  // Rez-One, WCRI and the office gallery use level treads throughout.
  const block = (ring: Vec2[], y: number) => {
    const [a, b, c, d] = ring;
    surfaceAcc.pushFlatQuadXYZ(a[0], y, -a[1], b[0], y, -b[1], c[0], y, -c[1], d[0], y, -d[1], slab.r, slab.g, slab.b);
    for (const [i, p] of ring.entries()) {
      const q = ring[(i + 1) % ring.length];
      curbAcc.pushFlatQuadXYZ(p[0], y, -p[1], p[0], Math.min(y, ground.heightAt(...p)) - 0.6, -p[1],
        q[0], Math.min(y, ground.heightAt(...q)) - 0.6, -q[1], q[0], y, -q[1], 0.56, 0.54, 0.49);
    }
  };
  for (const flight of ground.a05Steps?.flights ?? []) for (const { ring, y } of flight.steps) block(ring, y);
  if (ground.a05Steps && !ground.isFlat) block(GALLERY_RING, CLAYFIELD_DECK);

  const add = (acc: MeshAccumulator, name: string, roughness: number, polyOffset: number) => {
    const geo = acc.toGeometry();
    if (!geo) return;
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      polygonOffset: true,
      polygonOffsetFactor: polyOffset,
      polygonOffsetUnits: polyOffset,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  add(surfaceAcc, "paths-surfaces", 0.96, -4);
  add(curbAcc, "paths-curbs", 0.9, -5);
  add(markingAcc, "paths-markings", 0.85, -7);
  return group;
}

/** Clip & drape a parking-lot triangle smoothly onto the exact `3 m` terrain mesh with smooth normals. */
function pushDrapedTri(
  acc: MeshAccumulator,
  a: Vec2, b: Vec2, c: Vec2,
  yOff: number,
  terrain: Terrain,
  col: THREE.Color,
  _maxEdge = 2.8,
  _depth = 0,
): void {
  pushConformalSmoothTri(acc, a, b, c, yOff, col, terrain);
}

/** Generic campus parking lots draped smoothly on graded terrain (no retaining-wall cliffs!). */
function buildParkingLots(
  lots: ParkingLot[],
  terrain: Terrain,
  skipIds: Set<string>,
): THREE.Mesh | null {
  const acc = new MeshAccumulator();
  const asphalt = new THREE.Color(0x63666b);
  const yOffset = terrain.parkingLift;
  for (const lot of lots) {
    if (skipIds.has(lot.id)) continue;
    const lotTerrain = terrain.parkingSurface(lot.id);
    const holes = lot.holes ?? [];
    const contour = lot.footprint.map(([x, y]) => new THREE.Vector2(x, y));
    const holeVecs = holes.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y)));
    const faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
    const pts: Vec2[] = [...lot.footprint];
    for (const h of holes) pts.push(...h);
    for (const [ia, ib, ic] of faces) {
      pushDrapedTri(acc, pts[ia], pts[ib], pts[ic], yOffset, lotTerrain, asphalt);
    }
  }
  const geo = acc.toGeometry();
  if (!geo) return null;
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
  );
  mesh.name = "campus-parking-lots";
  mesh.receiveShadow = true;
  return mesh;
}

/** Keep faces, clothing and lettering readable on the shaded side of a building. */
function daylight(scene: THREE.Scene): void {
  scene.background = new THREE.Color(0xd5e7f0);
  scene.fog = new THREE.Fog(scene.background, 150, 950);
  scene.add(new THREE.HemisphereLight(0xf0f7ff, 0x9b9e84, 1.45));
}

export function buildScene(
  scene: THREE.Scene,
  world: WorldData,
  terrain: Terrain = Terrain.flat(),
  maxAnisotropy = 8,
): Obstacle[] {
  daylight(scene);

  const parking = connectParkingLotsToRoads(
    adjustParkingLotsForSidewalks(world.parking ?? [], world.paths),
    world.paths,
  );
  const pavement = new PavementIndex(world.paths, parking);
  // Smoothly grade terrain across road & rail corridors, parking lots, and water basins/creeks.
  const lotHeights = terrain.gradePavementTerrain(parking, world.paths, pavement, campusTracks(world, terrain));
  terrain.gradeBuildingTerrain(world.buildings, pavement);
  terrain.softenPavementTransitions(pavement, world.paths);
  const waterInfo = terrain.gradeWaterTerrain(world.water ?? [], world.waterways ?? [], pavement);
  preparePavement(world, parking, pavement, terrain);
  scene.add(terrain.buildGroundGroup());
  scene.add(buildWater(world, pavement, terrain, waterInfo, maxAnisotropy));

  const landmarks = buildLandmarks(world, parking, pavement, terrain, lotHeights, maxAnisotropy);
  scene.add(landmarks.group);
  scene.add(buildBuildings(world.buildings, terrain, world.entrances, maxAnisotropy, landmarks.handledIds, landmarks.handledPartKeys));
  scene.add(buildPaths(world.paths, parking, pavement, terrain));
  scene.add(buildRailways(terrain.railways, pavement, terrain, maxAnisotropy));
  if (parking.length) {
    const parkingMesh = buildParkingLots(parking, terrain, landmarks.handledParkingIds);
    if (parkingMesh) scene.add(parkingMesh);
  }
  return landmarks.obstacles;
}

/** Yield a browser paint frame so loading progress UI updates smoothly between heavy build phases. */
function yieldFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => setTimeout(resolve, 0));
    } else {
      setTimeout(resolve, 0);
    }
  });
}

/**
 * Staged async version of `buildScene` that yields between major build phases and reports
 * `(fraction in [0, 1], label)` so the loading bar animates accurately in real time.
 */
export async function buildSceneAsync(
  scene: THREE.Scene,
  world: WorldData,
  terrain: Terrain = Terrain.flat(),
  maxAnisotropy = 8,
  onProgress?: (fraction: number, label: string) => void,
): Promise<Obstacle[]> {
  daylight(scene);

  onProgress?.(0.05, "Grading terrain and elevation mesh…");
  await yieldFrame();
  const parking = connectParkingLotsToRoads(
    adjustParkingLotsForSidewalks(world.parking ?? [], world.paths),
    world.paths,
  );
  const pavement = new PavementIndex(world.paths, parking);
  const lotHeights = terrain.gradePavementTerrain(parking, world.paths, pavement, campusTracks(world, terrain));
  terrain.gradeBuildingTerrain(world.buildings, pavement);
  terrain.softenPavementTransitions(pavement, world.paths);
  const waterInfo = terrain.gradeWaterTerrain(world.water ?? [], world.waterways ?? [], pavement);
  preparePavement(world, parking, pavement, terrain);
  scene.add(terrain.buildGroundGroup());

  onProgress?.(0.24, "Filling lakes, ponds, and creeks…");
  await yieldFrame();
  scene.add(buildWater(world, pavement, terrain, waterInfo, maxAnisotropy));

  onProgress?.(0.36, "Building campus landmarks…");
  await yieldFrame();
  const landmarks = buildLandmarks(world, parking, pavement, terrain, lotHeights, maxAnisotropy);
  scene.add(landmarks.group);

  onProgress?.(0.55, "Constructing campus buildings…");
  await yieldFrame();
  scene.add(buildBuildings(world.buildings, terrain, world.entrances, maxAnisotropy, landmarks.handledIds, landmarks.handledPartKeys));

  onProgress?.(0.75, "Laying roads, sidewalks, train tracks, and parking lots…");
  await yieldFrame();
  scene.add(buildPaths(world.paths, parking, pavement, terrain));
  scene.add(buildRailways(terrain.railways, pavement, terrain, maxAnisotropy));
  if (parking.length) {
    const parkingMesh = buildParkingLots(parking, terrain, landmarks.handledParkingIds);
    if (parkingMesh) scene.add(parkingMesh);
  }

  onProgress?.(1.0, "Finalizing scene…");
  return landmarks.obstacles;
}

/** Sun whose shadow frustum follows the player, so shadows stay sharp near you. */
export function createSun(scene: THREE.Scene): (focus: THREE.Vector3) => void {
  const dome = new THREE.SphereGeometry(1070, 32, 32);
  const pos = dome.getAttribute("position");
  const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
  const horizon = new THREE.Color(0xd5e7f0), blue = new THREE.Color(0x67abe7);
  for (let i = 0; i < pos.count; i++) {
    const tint = horizon.clone().lerp(blue, Math.max(0, pos.getY(i) / 1070) ** 0.65);
    colors.setXYZ(i, tint.r, tint.g, tint.b);
  }
  dome.setAttribute("color", colors);
  const sky = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false,
  }));
  sky.renderOrder = -1;
  scene.add(sky);

  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  const offset = new THREE.Vector3(-120, 200, 80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera;
  s.left = -120; s.right = 120; s.top = 120; s.bottom = -120; s.near = 10; s.far = 600;
  // A half-metre offset visibly detaches shoes and wheels from the ground.
  sun.shadow.bias = -0.000065;
  sun.shadow.normalBias = 0.07;
  scene.add(sun, sun.target);
  return (focus) => {
    sky.position.copy(focus);
    sun.target.position.set(Math.round(focus.x), Math.round(focus.y), Math.round(focus.z));
    sun.position.copy(sun.target.position).add(offset);
  };
}
