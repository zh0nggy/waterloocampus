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
import {
  adjustParkingLotsForSidewalks,
  connectParkingLotsToRoads,
  isAnyRoad,
  isCrossing,
  isMainRoad,
  isWalkway,
  PavementIndex,
} from "./pavement";
import { Terrain } from "./terrain";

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
    width: number;
    color: number;
    y: number;
    curbW?: number;
    curbH?: number;
    skirt?: boolean;
  }
> = {
  arterial: { width: 12.4, color: 0x4b4f56, y: 0.042, curbW: 0.28, curbH: 0.11 },
  road: { width: 8.0, color: 0x54585f, y: 0.036, curbW: 0.24, curbH: 0.10 },
  service: { width: 5.2, color: 0x676a6f, y: 0.024, curbW: 0.18, curbH: 0.075 },
  cycleway: { width: 2.8, color: 0x5d666c, y: 0.046 },
  footway: { width: 2.1, color: 0xd9d5cb, y: 0.060, skirt: true },
  sidewalk: { width: 2.0, color: 0xe2e0d9, y: 0.068, skirt: true },
  crossing: { width: 3.2, color: 0xefeee8, y: 0.050 },
};

export async function loadWorld(url: string): Promise<WorldData> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return res.json();
}

/** Deterministic hash in [0, 1). */
function hash01(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

/** Flat non-indexed triangle accumulator that builds a single BufferGeometry per material. */
class MeshAccumulator {
  pos: number[] = [];
  norm: number[] = [];
  uv: number[] = [];
  col: number[] = [];

  pushVertex(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    u: number, v: number,
    r: number, g: number, b: number,
  ): void {
    this.pos.push(x, y, z);
    this.norm.push(nx, ny, nz);
    this.uv.push(u, v);
    this.col.push(r, g, b);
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
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-6) return;
    nx /= len; ny /= len; nz /= len;
    this.pushVertex(a[0], a[1], a[2], nx, ny, nz, ua[0], ua[1], color.r, color.g, color.b);
    this.pushVertex(b[0], b[1], b[2], nx, ny, nz, ub[0], ub[1], color.r, color.g, color.b);
    this.pushVertex(c[0], c[1], c[2], nx, ny, nz, uc[0], uc[1], color.r, color.g, color.b);
  }

  pushFlatQuad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    color: THREE.Color,
  ): void {
    this.pushFlatTri(a, b, c, color);
    this.pushFlatTri(a, c, d, color);
  }

  toGeometry(): THREE.BufferGeometry | null {
    if (this.pos.length === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(this.norm, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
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

  const a: [number, number, number] = [ax, terrain.heightAt(ax, an) + yOff, -an];
  const b: [number, number, number] = [bx, terrain.heightAt(bx, bn) + yOff, -bn];
  const c: [number, number, number] = [cx, terrain.heightAt(cx, cn) + yOff, -cn];
  const d: [number, number, number] = [dxp, terrain.heightAt(dxp, dnp) + yOff, -dnp];
  // Wind upward (+Y)
  acc.pushFlatQuad(a, b, c, d, col);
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

/**
 * Push a terrain-draped mitered quad from `(l0, r0)` to `(l1, r1)` facing +Y.
 * `lateralSubdivs > 1` splits wide roads across their cross-section so they hug hills without poking or sagging.
 */
function pushMiterQuad(
  acc: MeshAccumulator,
  l0: Vec2, r0: Vec2,
  l1: Vec2, r1: Vec2,
  yOff0: number, yOff1: number,
  col: THREE.Color,
  terrain: Terrain,
  lateralSubdivs = 1,
): void {
  if (lateralSubdivs <= 1 || terrain.isFlat) {
    acc.pushFlatQuad(
      [l0[0], terrain.heightAt(l0[0], l0[1]) + yOff0, -l0[1]],
      [r0[0], terrain.heightAt(r0[0], r0[1]) + yOff0, -r0[1]],
      [r1[0], terrain.heightAt(r1[0], r1[1]) + yOff1, -r1[1]],
      [l1[0], terrain.heightAt(l1[0], l1[1]) + yOff1, -l1[1]],
      col,
    );
    return;
  }

  for (let s = 0; s < lateralSubdivs; s++) {
    const f0 = s / lateralSubdivs;
    const f1 = (s + 1) / lateralSubdivs;
    const sl0 = lerp2(l0, r0, f0), sr0 = lerp2(l0, r0, f1);
    const sl1 = lerp2(l1, r1, f0), sr1 = lerp2(l1, r1, f1);
    acc.pushFlatQuad(
      [sl0[0], terrain.heightAt(sl0[0], sl0[1]) + yOff0, -sl0[1]],
      [sr0[0], terrain.heightAt(sr0[0], sr0[1]) + yOff0, -sr0[1]],
      [sr1[0], terrain.heightAt(sr1[0], sr1[1]) + yOff1, -sr1[1]],
      [sl1[0], terrain.heightAt(sl1[0], sl1[1]) + yOff1, -sl1[1]],
      col,
    );
  }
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
  const topCol = col.clone().multiplyScalar(1.06);
  const sideCol = col.clone().multiplyScalar(0.84);
  const gl0 = terrain.heightAt(left0[0], left0[1]);
  const gr0 = terrain.heightAt(right0[0], right0[1]);
  const gl1 = terrain.heightAt(left1[0], left1[1]);
  const gr1 = terrain.heightAt(right1[0], right1[1]);

  // Top face (+Y)
  acc.pushFlatQuad(
    [left0[0], gl0 + yTopOff, -left0[1]],
    [right0[0], gr0 + yTopOff, -right0[1]],
    [right1[0], gr1 + yTopOff, -right1[1]],
    [left1[0], gl1 + yTopOff, -left1[1]],
    topCol,
  );
  // Left vertical face
  acc.pushFlatQuad(
    [left0[0], gl0 + yBotOff, -left0[1]],
    [left0[0], gl0 + yTopOff, -left0[1]],
    [left1[0], gl1 + yTopOff, -left1[1]],
    [left1[0], gl1 + yBotOff, -left1[1]],
    sideCol,
  );
  // Right vertical face
  acc.pushFlatQuad(
    [right1[0], gr1 + yBotOff, -right1[1]],
    [right1[0], gr1 + yTopOff, -right1[1]],
    [right0[0], gr0 + yTopOff, -right0[1]],
    [right0[0], gr0 + yBotOff, -right0[1]],
    sideCol,
  );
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
  const l0: Vec2 = [p0[0] + m0[0] * (lat + hw), p0[1] + m0[1] * (lat + hw)];
  const r0: Vec2 = [p0[0] + m0[0] * (lat - hw), p0[1] + m0[1] * (lat - hw)];
  const l1: Vec2 = [p1[0] + m1[0] * (lat + hw), p1[1] + m1[1] * (lat + hw)];
  const r1: Vec2 = [p1[0] + m1[0] * (lat - hw), p1[1] + m1[1] * (lat - hw)];

  if (gapLen <= 0) {
    const steps = Math.max(1, Math.ceil(len / 1.5));
    for (let k = 0; k < steps; k++) {
      const t0 = k / steps, t1 = (k + 1) / steps, tm = (t0 + t1) * 0.5;
      const cx = p0[0] + (p1[0] - p0[0]) * tm + (m0[0] + (m1[0] - m0[0]) * tm) * lat;
      const cn = p0[1] + (p1[1] - p0[1]) * tm + (m0[1] + (m1[1] - m0[1]) * tm) * lat;
      if (shouldSkip(cx, cn)) continue;
      pushMiterQuad(acc, lerp2(l0, l1, t0), lerp2(r0, r1, t0), lerp2(l0, l1, t1), lerp2(r0, r1, t1), yOff, yOff, col, terrain);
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
    pushMiterQuad(acc, lerp2(l0, l1, t0), lerp2(r0, r1, t0), lerp2(l0, l1, t1), lerp2(r0, r1, t1), yOff, yOff, col, terrain);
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
  if (segLen < 0.2) return;
  const steps = Math.max(1, Math.ceil(segLen / 0.85));
  const maxRunSteps = terrain.isFlat ? steps : 1; // <= 0.85 m per curb span so curbs follow hills tightly
  let runStart = -1;

  const flush = (runEnd: number) => {
    if (runStart < 0) return;
    const t0 = runStart / steps, t1 = runEnd / steps;
    if ((t1 - t0) * segLen >= 0.28) {
      pushMiterBar(
        acc,
        lerp2(left0, left1, t0), lerp2(right0, right1, t0),
        lerp2(left0, left1, t1), lerp2(right0, right1, t1),
        yBotOff, yTopOff, col, terrain,
      );
    }
    runStart = -1;
  };

  for (let k = 0; k < steps; k++) {
    const tm = (k + 0.5) / steps;
    const ml = lerp2(left0, left1, tm), mr = lerp2(right0, right1, tm);
    const cx = (ml[0] + mr[0]) * 0.5, cn = (ml[1] + mr[1]) * 0.5;
    if (shouldSkip(tm, cx, cn)) {
      flush(k);
    } else {
      if (runStart < 0) runStart = k;
      if (k + 1 - runStart >= maxRunSteps) flush(k + 1);
    }
  }
  flush(steps);
}

function buildPaths(paths: Path[], pavement: PavementIndex, terrain: Terrain): THREE.Group {
  const group = new THREE.Group();
  group.name = "campus-roads-and-sidewalks";

  const surfaceAcc = new MeshAccumulator();
  const curbAcc = new MeshAccumulator();
  const markingAcc = new MeshAccumulator();

  const curbCol = new THREE.Color(0xcbc7be);
  const sidewalkEdgeCol = new THREE.Color(0xc5c1b8);
  const jointCol = new THREE.Color(0xbdb9b0);
  const yellowPaint = new THREE.Color(0xe5c247);
  const whitePaint = new THREE.Color(0xf0efe9);

  // Minimal clearance above exact triangulated terrain mesh; downward curb/edge skirts seat solidly into grass.
  const lift = terrain.isFlat ? 0 : 0.035;
  const skirtBotOff = terrain.isFlat ? 0 : -0.32;

  for (let pathIdx = 0; pathIdx < paths.length; pathIdx++) {
    const p = paths[pathIdx];
    const style = PATH_STYLE[p.kind] ?? PATH_STYLE.footway;
    const styleY = style.y + lift;
    const surfCol = new THREE.Color(style.color);
    const hw = style.width * 0.5;
    const lateralSubdivs = p.kind === "arterial" ? 4 : p.kind === "road" ? 2 : 1;

    // Deduplicate near-identical consecutive points so miters stay clean
    const pts: Vec2[] = [];
    for (const pt of p.points) {
      if (pts.length === 0 || Math.hypot(pt[0] - pts[pts.length - 1][0], pt[1] - pts[pts.length - 1][1]) >= 0.08) {
        pts.push(pt);
      }
    }
    if (pts.length < 2) continue;

    if (p.kind === "crossing") {
      // 1. Concrete curb-ramp apron on the boulevard BETWEEN sidewalk and road curb (zero grass gap!)
      // 2. Painted white zebra crosswalk bars STRICTLY on road asphalt (never on grass or sidewalks!)
      const apronCol = new THREE.Color(PATH_STYLE.sidewalk.color);
      const apronHW = 1.0;
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i], p1 = pts[i + 1];
        const [x1, n1] = p0, [x2, n2] = p1;
        const len = Math.hypot(x2 - x1, n2 - n1);
        if (len < 0.3) continue;
        const tx = (x2 - x1) / len, tn = (n2 - n1) / len;
        const px = -tn, pn = tx;

        // Concrete boulevard curb-ramp apron wherever crossing is off the road asphalt
        const clampOffRoad = (pt: Vec2): Vec2 => {
          const nr = pavement.nearestPath(pt[0], pt[1], isAnyRoad, 8.0);
          if (!nr || nr.dist >= nr.halfW + 0.02) return pt;
          const dx = pt[0] - nr.cx, dy = pt[1] - nr.cy;
          const d = Math.hypot(dx, dy);
          if (d < 1e-4) return pt;
          const target = nr.halfW + 0.02;
          return [nr.cx + (dx / d) * target, nr.cy + (dy / d) * target];
        };
        const l0: Vec2 = [x1 + px * apronHW, n1 + pn * apronHW];
        const r0: Vec2 = [x1 - px * apronHW, n1 - pn * apronHW];
        const l1: Vec2 = [x2 + px * apronHW, n2 + pn * apronHW];
        const r1: Vec2 = [x2 - px * apronHW, n2 - pn * apronHW];
        const steps = Math.max(1, Math.ceil(len / 0.35));
        for (let k = 0; k < steps; k++) {
          const t0 = k / steps, t1 = (k + 1) / steps, tm = (t0 + t1) * 0.5;
          const cx = x1 + (x2 - x1) * tm, cn = n1 + (n2 - n1) * tm;
          if (pavement.inParking(cx, cn)) continue;
          if (pavement.inPath(cx, cn, isAnyRoad, 0.02)) continue;
          const cl0 = clampOffRoad(lerp2(l0, l1, t0)), cr0 = clampOffRoad(lerp2(r0, r1, t0));
          const cl1 = clampOffRoad(lerp2(l0, l1, t1)), cr1 = clampOffRoad(lerp2(r0, r1, t1));
          const yOffAt = (ax: number, an: number) =>
            (pavement.inPath(ax, an, isAnyRoad, 0.85) ? 0.044 : PATH_STYLE.sidewalk.y) + lift;
          pushMiterQuad(
            surfaceAcc,
            cl0, cr0, cl1, cr1,
            yOffAt((cl0[0] + cr0[0]) * 0.5, (cl0[1] + cr0[1]) * 0.5),
            yOffAt((cl1[0] + cr1[0]) * 0.5, (cl1[1] + cr1[1]) * 0.5),
            apronCol,
            terrain,
          );
        }

        // White zebra crosswalk bars strictly inside road asphalt
        const barW = 0.44, step = 0.92, halfBar = 1.35;
        for (let d = 0.45; d < len - 0.35; d += step) {
          const cx = x1 + tx * d, cn = n1 + tn * d;
          const ax = cx - px * halfBar, an = cn - pn * halfBar;
          const bx = cx + px * halfBar, bn = cn + pn * halfBar;
          if (pavement.inParking(cx, cn) || pavement.inParking(ax, an) || pavement.inParking(bx, bn)) continue;
          if (
            !pavement.inPath(cx, cn, isAnyRoad, -0.45) ||
            !pavement.inPath(ax, an, isAnyRoad, -0.30) ||
            !pavement.inPath(bx, bn, isAnyRoad, -0.30)
          ) continue;
          pushRibbonSegment(markingAcc, ax, an, bx, bn, barW * 0.5, styleY, whitePaint, terrain, 0);
        }
      }
      continue;
    }

    const miters = computeMiterVectors(pts);
    const isWalk = isWalkway(p.kind);

    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const m0 = miters[i], m1 = miters[i + 1];
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (len < 0.08) continue;

      const l0: Vec2 = [p0[0] + m0[0] * hw, p0[1] + m0[1] * hw];
      const r0: Vec2 = [p0[0] - m0[0] * hw, p0[1] - m0[1] * hw];
      const l1: Vec2 = [p1[0] + m1[0] * hw, p1[1] + m1[1] * hw];
      const r1: Vec2 = [p1[0] - m1[0] * hw, p1[1] - m1[1] * hw];

      // Priority rule: parking lot > main road (arterial / road) > small road (service).
      // Walkways stop FLUSH at the exact road asphalt edge (margin 0.0) so they never overlap onto asphalt
      // AND never leave a green grass gap!
      const skipSurfaceAt = (cx: number, cn: number): boolean => {
        if (pavement.inParking(cx, cn)) return true;
        if (p.kind === "service") {
          return pavement.inPath(cx, cn, isMainRoad, -0.35, pathIdx, i);
        }
        if (isWalk) {
          return pavement.inPath(cx, cn, isAnyRoad, 0.02, pathIdx, i);
        }
        return false;
      };

      // Fine chunking (0.35m for walkways, 1.4m for roads) with exact corner projection at road edges!
      const chunkLen = isWalk ? 0.35 : 1.4;
      const steps = Math.max(1, Math.ceil(len / chunkLen));
      const drawnChunk = new Uint8Array(steps);
      const maxRunChunks = terrain.isFlat ? steps : Math.max(1, Math.round((isWalk ? 1.05 : 1.4) / chunkLen));

      // Smooth ramp-down apron height right before a road curb (matches road surface cleanly without overlapping)
      const chunkY = (t: number): number => {
        if (!isWalk) return styleY;
        const cx = p0[0] + (p1[0] - p0[0]) * t, cn = p0[1] + (p1[1] - p0[1]) * t;
        if (pavement.inPath(cx, cn, isAnyRoad, 0.45, pathIdx, i)) return 0.042 + lift;
        if (pavement.inPath(cx, cn, isAnyRoad, 1.15, pathIdx, i)) return (style.y + 0.044) * 0.5 + lift;
        return styleY;
      };

      /** Clamp a walkway edge point so angled corners NEVER poke past the road curb onto asphalt. */
      const clampEdgeOffRoad = (pt: Vec2): Vec2 => {
        if (!isWalk) return pt;
        const nr = pavement.nearestPath(pt[0], pt[1], isAnyRoad, 8.0);
        if (!nr || nr.dist >= nr.halfW + 0.02) return pt;
        const dx = pt[0] - nr.cx, dy = pt[1] - nr.cy;
        const d = Math.hypot(dx, dy);
        if (d < 1e-4) return pt;
        const target = nr.halfW + 0.02;
        return [nr.cx + (dx / d) * target, nr.cy + (dy / d) * target];
      };

      // Coalesce consecutive chunks up to ~2 m on sloped terrain so ribbons hug hills cleanly!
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

      for (let k = 0; k < steps; k++) {
        const t0 = k / steps, t1 = (k + 1) / steps, tm = (t0 + t1) * 0.5;
        const cx = p0[0] + (p1[0] - p0[0]) * tm, cn = p0[1] + (p1[1] - p0[1]) * tm;
        if (skipSurfaceAt(cx, cn)) {
          flushFlatRun(k);
          continue;
        }
        drawnChunk[k] = 1;
        const y0 = chunkY(t0), y1 = chunkY(t1);
        const nearRoad = isWalk && pavement.inPath(cx, cn, isAnyRoad, 1.35, pathIdx, i);
        if (!nearRoad && y0 === styleY && y1 === styleY) {
          if (runStart < 0) runStart = k;
          if (k + 1 - runStart >= maxRunChunks) flushFlatRun(k + 1);
        } else {
          flushFlatRun(k);
          pushMiterQuad(
            surfaceAcc,
            clampEdgeOffRoad(lerp2(l0, l1, t0)), clampEdgeOffRoad(lerp2(r0, r1, t0)),
            clampEdgeOffRoad(lerp2(l0, l1, t1)), clampEdgeOffRoad(lerp2(r0, r1, t1)),
            y0, y1,
            surfCol,
            terrain,
            lateralSubdivs,
          );
        }
      }
      flushFlatRun(steps);

      // Continuous mitered road curbs along curves — open cleanly for sidewalks, crossings, other roads, and parking lots!
      if (style.curbW && style.curbH && len >= 0.4) {
        const cw = style.curbW;
        const lOut0: Vec2 = [p0[0] + m0[0] * (hw + cw), p0[1] + m0[1] * (hw + cw)];
        const lOut1: Vec2 = [p1[0] + m1[0] * (hw + cw), p1[1] + m1[1] * (hw + cw)];
        const rOut0: Vec2 = [p0[0] - m0[0] * (hw + cw), p0[1] - m0[1] * (hw + cw)];
        const rOut1: Vec2 = [p1[0] - m1[0] * (hw + cw), p1[1] - m1[1] * (hw + cw)];

        const skipRoadCurb = (_tm: number, cx: number, cn: number): boolean =>
          pavement.inParking(cx, cn) ||
          pavement.inPath(cx, cn, isAnyRoad, 0.35, pathIdx, i) ||
          pavement.inPath(cx, cn, isWalkway, 0.15, pathIdx, i) ||
          pavement.inPath(cx, cn, isCrossing, 0.15, pathIdx, i);

        // Left curb (outer is left of inner -> left0=lOut0, right0=l0)
        pushClippedMiterBar(curbAcc, lOut0, l0, lOut1, l1, len, skirtBotOff, style.curbH + lift, curbCol, terrain, skipRoadCurb);
        // Right curb (inner is left of outer -> left0=r0, right0=rOut0)
        pushClippedMiterBar(curbAcc, r0, rOut0, r1, rOut1, len, skirtBotOff, style.curbH + lift, curbCol, terrain, skipRoadCurb);
      }

      // Sidewalk/footway/cycleway edge skirts — strictly tied to drawn surface chunks so edges seat cleanly into hillsides!
      if ((style.skirt || (p.kind === "cycleway" && !terrain.isFlat)) && len >= 0.4) {
        const sw = 0.08;
        const lOut0: Vec2 = [p0[0] + m0[0] * (hw + sw), p0[1] + m0[1] * (hw + sw)];
        const lOut1: Vec2 = [p1[0] + m1[0] * (hw + sw), p1[1] + m1[1] * (hw + sw)];
        const rOut0: Vec2 = [p0[0] - m0[0] * (hw + sw), p0[1] - m0[1] * (hw + sw)];
        const rOut1: Vec2 = [p1[0] - m1[0] * (hw + sw), p1[1] - m1[1] * (hw + sw)];

        const skipSkirt = (tm: number, cx: number, cn: number): boolean => {
          const ci = Math.min(steps - 1, Math.floor(tm * steps));
          if (!drawnChunk[ci]) return true; // never stick out beyond drawn concrete!
          return (
            pavement.inParking(cx, cn) ||
            pavement.inPath(cx, cn, isAnyRoad, 0.9, pathIdx, i) ||
            pavement.inPath(cx, cn, isWalkway, 0.16, pathIdx, i)
          );
        };

        const edgeCol = p.kind === "cycleway" ? surfCol : sidewalkEdgeCol;
        pushClippedMiterBar(curbAcc, lOut0, l0, lOut1, l1, len, skirtBotOff, styleY, edgeCol, terrain, skipSkirt);
        pushClippedMiterBar(curbAcc, r0, rOut0, r1, rOut1, len, skirtBotOff, styleY, edgeCol, terrain, skipSkirt);

        if (p.kind === "sidewalk") {
          for (let d = 1.8; d < len - 0.4; d += 1.8) {
            const tm = d / len;
            const ci = Math.min(steps - 1, Math.floor(tm * steps));
            if (!drawnChunk[ci]) continue;
            const cx = p0[0] + (p1[0] - p0[0]) * tm, cn = p0[1] + (p1[1] - p0[1]) * tm;
            if (pavement.inPath(cx, cn, isAnyRoad, 0.8, pathIdx, i) || pavement.inPath(cx, cn, isWalkway, 0.0, pathIdx, i)) continue;
            const jl = lerp2(l0, l1, tm), jr = lerp2(r0, r1, tm);
            pushRibbonSegment(markingAcc, jl[0], jl[1], jr[0], jr[1], 0.022, styleY + 0.005, jointCol, terrain, 0);
          }
        }
      }

      // Mitered painted road markings (following road curves smoothly & clipped out of parking lots)
      const skipMark = (cx: number, cn: number) =>
        pavement.inParking(cx, cn) || pavement.inPath(cx, cn, isMainRoad, -0.5, pathIdx, i);

      if (p.kind === "arterial") {
        pushMiterStripe(markingAcc, p0, p1, m0, m1, -0.14, 0.12, styleY + 0.009, 0, 0, yellowPaint, terrain, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, 0.14, 0.12, styleY + 0.009, 0, 0, yellowPaint, terrain, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, 3.1, 0.12, styleY + 0.009, 3.0, 4.5, whitePaint, terrain, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, -3.1, 0.12, styleY + 0.009, 3.0, 4.5, whitePaint, terrain, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, hw - 0.35, 0.12, styleY + 0.009, 0, 0, whitePaint, terrain, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, -(hw - 0.35), 0.12, styleY + 0.009, 0, 0, whitePaint, terrain, skipMark);
      } else if (p.kind === "road") {
        pushMiterStripe(markingAcc, p0, p1, m0, m1, 0, 0.12, styleY + 0.008, 3.2, 3.2, yellowPaint, terrain, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, hw - 0.30, 0.11, styleY + 0.008, 0, 0, whitePaint, terrain, skipMark);
        pushMiterStripe(markingAcc, p0, p1, m0, m1, -(hw - 0.30), 0.11, styleY + 0.008, 0, 0, whitePaint, terrain, skipMark);
      } else if (p.kind === "cycleway") {
        pushMiterStripe(markingAcc, p0, p1, m0, m1, 0, 0.08, styleY + 0.008, 2.0, 2.8, whitePaint, terrain, skipSurfaceAt);
      }
    }
  }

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

  add(surfaceAcc, "paths-surfaces", 0.96, -1);
  add(curbAcc, "paths-curbs", 0.9, -2);
  add(markingAcc, "paths-markings", 0.85, -4);
  return group;
}

/** Clip a 2D convex polygon against an axis-aligned rectangle via Sutherland-Hodgman. */
function clipConvexToRect(poly: Vec2[], minX: number, maxX: number, minY: number, maxY: number): Vec2[] {
  const clipHalf = (
    pts: Vec2[],
    inside: (p: Vec2) => boolean,
    intersect: (a: Vec2, b: Vec2) => Vec2,
  ): Vec2[] => {
    if (pts.length === 0) return [];
    const out: Vec2[] = [];
    let prev = pts[pts.length - 1];
    let prevIn = inside(prev);
    for (const curr of pts) {
      const currIn = inside(curr);
      if (currIn) {
        if (!prevIn) out.push(intersect(prev, curr));
        out.push(curr);
      } else if (prevIn) {
        out.push(intersect(prev, curr));
      }
      prev = curr;
      prevIn = currIn;
    }
    return out;
  };

  let res = clipHalf(poly, (p) => p[0] >= minX, (a, b) => {
    const t = (minX - a[0]) / (b[0] - a[0]);
    return [minX, a[1] + (b[1] - a[1]) * t];
  });
  res = clipHalf(res, (p) => p[0] <= maxX, (a, b) => {
    const t = (maxX - a[0]) / (b[0] - a[0]);
    return [maxX, a[1] + (b[1] - a[1]) * t];
  });
  res = clipHalf(res, (p) => p[1] >= minY, (a, b) => {
    const t = (minY - a[1]) / (b[1] - a[1]);
    return [a[0] + (b[0] - a[0]) * t, minY];
  });
  res = clipHalf(res, (p) => p[1] <= maxY, (a, b) => {
    const t = (maxY - a[1]) / (b[1] - a[1]);
    return [a[0] + (b[0] - a[0]) * t, maxY];
  });
  return res;
}

/**
 * Watertight terrain-draped polygon (with holes): clips every triangulated face to a regular
 * 4 m grid so large parking lots conform smoothly to hills without T-junctions or poke-through.
 */
function addTerrainDrapedPolygon(
  acc: MeshAccumulator,
  outer: Vec2[],
  holes: Vec2[][],
  terrain: Terrain,
  yOffset: number,
  color: THREE.Color,
  gridStep = 4.0,
): void {
  if (terrain.isFlat) {
    addCap(acc, outer, holes, () => yOffset, true, color);
    return;
  }

  const contour = outer.map(([x, y]) => new THREE.Vector2(x, y));
  const holeVecs = holes.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y)));
  const faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
  if (faces.length === 0) return;

  const pts: Vec2[] = [...outer];
  for (const h of holes) pts.push(...h);

  for (const [ia, ib, ic] of faces) {
    const pa = pts[ia], pb = pts[ib], pc = pts[ic];
    const minX = Math.min(pa[0], pb[0], pc[0]);
    const maxX = Math.max(pa[0], pb[0], pc[0]);
    const minY = Math.min(pa[1], pb[1], pc[1]);
    const maxY = Math.max(pa[1], pb[1], pc[1]);

    const cx0 = Math.floor(minX / gridStep);
    const cx1 = Math.floor(maxX / gridStep);
    const cy0 = Math.floor(minY / gridStep);
    const cy1 = Math.floor(maxY / gridStep);

    for (let cx = cx0; cx <= cx1; cx++) {
      const gx0 = cx * gridStep, gx1 = (cx + 1) * gridStep;
      for (let cy = cy0; cy <= cy1; cy++) {
        const gy0 = cy * gridStep, gy1 = (cy + 1) * gridStep;
        const clipped = clipConvexToRect([pa, pb, pc], gx0, gx1, gy0, gy1);
        if (clipped.length < 3) continue;
        const p0 = clipped[0];
        const v0: [number, number, number] = [p0[0], terrain.heightAt(p0[0], p0[1]) + yOffset, -p0[1]];
        for (let k = 1; k < clipped.length - 1; k++) {
          const p1 = clipped[k], p2 = clipped[k + 1];
          const v1: [number, number, number] = [p1[0], terrain.heightAt(p1[0], p1[1]) + yOffset, -p1[1]];
          const v2: [number, number, number] = [p2[0], terrain.heightAt(p2[0], p2[1]) + yOffset, -p2[1]];
          acc.pushFlatTri(v0, v1, v2, color);
        }
      }
    }
  }

  // Downward perimeter edge skirt so parking lot borders seat solidly into sloped grass.
  const skirtCol = color.clone().multiplyScalar(0.82);
  const pushRingSkirt = (ring: Vec2[]) => {
    const n = ring.length;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.08) continue;
      const steps = Math.max(1, Math.ceil(len / 3.0));
      for (let k = 0; k < steps; k++) {
        const p0 = lerp2(a, b, k / steps);
        const p1 = lerp2(a, b, (k + 1) / steps);
        const g0 = terrain.heightAt(p0[0], p0[1]);
        const g1 = terrain.heightAt(p1[0], p1[1]);
        acc.pushFlatQuad(
          [p0[0], g0 - 0.30, -p0[1]],
          [p1[0], g1 - 0.30, -p1[1]],
          [p1[0], g1 + yOffset, -p1[1]],
          [p0[0], g0 + yOffset, -p0[1]],
          skirtCol,
        );
      }
    }
  };
  pushRingSkirt(outer);
  for (const h of holes) pushRingSkirt(h);
}

/** Generic campus parking lots (non-UWP lots; UWP lots get full stalls + parked cars in landmarks/uwp.ts). */
function buildParkingLots(lots: ParkingLot[], terrain: Terrain, skipIds: Set<string>): THREE.Mesh | null {
  const acc = new MeshAccumulator();
  const asphalt = new THREE.Color(0x63666b);
  const yOffset = 0.055 + (terrain.isFlat ? 0 : 0.035);
  for (const lot of lots) {
    if (skipIds.has(lot.id)) continue;
    addTerrainDrapedPolygon(acc, lot.footprint, lot.holes ?? [], terrain, yOffset, asphalt, 4.0);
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

export function buildScene(
  scene: THREE.Scene,
  world: WorldData,
  terrain: Terrain = Terrain.flat(),
  maxAnisotropy = 8,
): void {
  scene.background = new THREE.Color(0xb9d3e8);
  scene.fog = new THREE.Fog(0xb9d3e8, 150, 1100);

  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x6b7a4a, 1.1));
  scene.add(terrain.buildGroundGroup());

  const parking = connectParkingLotsToRoads(
    adjustParkingLotsForSidewalks(world.parking ?? [], world.paths),
    world.paths,
  );
  const pavement = new PavementIndex(world.paths, parking);
  const landmarks = buildLandmarks(world, parking, pavement, maxAnisotropy);
  scene.add(landmarks.group);
  scene.add(buildBuildings(world.buildings, terrain, world.entrances, maxAnisotropy, landmarks.handledIds));
  scene.add(buildPaths(world.paths, pavement, terrain));
  if (parking.length) {
    const parkingMesh = buildParkingLots(parking, terrain, landmarks.handledParkingIds);
    if (parkingMesh) scene.add(parkingMesh);
  }
}

/** Sun whose shadow frustum follows the player, so shadows stay sharp near you. */
export function createSun(scene: THREE.Scene): (focus: THREE.Vector3) => void {
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  const offset = new THREE.Vector3(-120, 200, 80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera;
  s.left = -120; s.right = 120; s.top = 120; s.bottom = -120; s.near = 10; s.far = 600;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.5;
  scene.add(sun, sun.target);
  return (focus) => {
    sun.target.position.set(Math.round(focus.x), Math.round(focus.y), Math.round(focus.z));
    sun.position.copy(sun.target.position).add(offset);
  };
}
