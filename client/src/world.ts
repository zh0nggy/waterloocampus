import * as THREE from "three";
import type { Building, BuildingPart, Path, RoofShape, Vec2, WorldData } from "@wc/shared";
import {
  createBuildingMaterials,
  FACADE_TILE_H,
  FACADE_TILE_W,
  pickArchetype,
  type FacadeArchetype,
} from "./facades";
import { buildLandmarks } from "./landmarks";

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

const PATH_STYLE = {
  footway: { width: 2.6, color: 0xd9d2c3, y: 0.03 },
  road: { width: 7, color: 0x5b5d60, y: 0.02 },
} as const;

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

    const v0 = 0;
    const v1a = (top1 - wallBase) / FACADE_TILE_H;
    const v1b = (top2 - wallBase) / FACADE_TILE_H;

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

/** Ground-level stone/concrete plinth around outer walls with a clean top bevel. */
function addBasePlinth(acc: MeshAccumulator, ring: Vec2[], tint: number): void {
  const outer = offsetRing(ring, PLINTH_OFFSET);
  const col = new THREE.Color(PLINTH_COLOR).offsetHSL(0, 0, (tint - 0.5) * 0.08);
  const topCol = col.clone().multiplyScalar(1.12);
  const n = ring.length;
  const bevelY = PLINTH_HEIGHT - 0.08;

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ix1, iy1] = ring[i], [ix2, iy2] = ring[j];
    const [ox1, oy1] = outer[i], [ox2, oy2] = outer[j];
    if (Math.hypot(ox2 - ox1, oy2 - oy1) < 0.05) continue;

    // Outer vertical face
    acc.pushFlatQuad(
      [ox1, 0, -oy1],
      [ox2, 0, -oy2],
      [ox2, bevelY, -oy2],
      [ox1, bevelY, -oy1],
      col,
    );
    // Sloped water-table top ledge back to wall face
    acc.pushFlatQuad(
      [ox1, bevelY, -oy1],
      [ox2, bevelY, -oy2],
      [ix2, PLINTH_HEIGHT, -iy2],
      [ix1, PLINTH_HEIGHT, -iy1],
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

function buildBuildings(buildings: Building[], maxAnisotropy: number, skipIds: Set<string>): THREE.Group {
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
    const parts: BuildingPart[] =
      b.parts && b.parts.length > 0
        ? b.parts
        : [{ footprint: b.footprint, holes: b.holes, height: b.height, minHeight: b.minHeight }];

    for (let pi = 0; pi < parts.length; pi++) {
      const part = parts[pi];
      const baseY = part.minHeight ?? 0;
      const totalDepth = Math.max(0.5, part.height - baseY);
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
      const hasPlinth = baseY === 0 && wallTop >= 3.2;
      const wallBase = hasPlinth ? PLINTH_HEIGHT - 0.04 : baseY;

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
      addWallRing(wallAcc, part.footprint, wallBase, topYAt, wallTint, baseY === 0);
      for (const hole of holes) {
        addWallRing(wallAcc, hole, wallBase, topYAt, wallTint, baseY === 0);
      }

      // 2. Ground-level architectural plinth
      if (hasPlinth) {
        addBasePlinth(trimAcc, part.footprint, tint);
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
      if (baseY > 0.1) {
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

/** Flat ribbon along a polyline, one quad per segment. */
function ribbon(points: Vec2[], width: number, y: number, out: number[]): void {
  const hw = width / 2;
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, n1] = points[i];
    const [x2, n2] = points[i + 1];
    const dx = x2 - x1, dn = n2 - n1;
    const len = Math.hypot(dx, dn);
    if (len < 0.01) continue;
    // Perpendicular in (east, north), extended slightly so segment joints overlap.
    const px = (-dn / len) * hw, pn = (dx / len) * hw;
    const ex = (dx / len) * hw * 0.5, en = (dn / len) * hw * 0.5;
    const a = [x1 - ex + px, n1 - en + pn], b = [x1 - ex - px, n1 - en - pn];
    const c = [x2 + ex + px, n2 + en + pn], d = [x2 + ex - px, n2 + en - pn];
    // Convert to world (x, y, -north); wind so the face points up.
    for (const [e, n] of [a, b, c, c, b, d]) out.push(e, y, -n);
  }
}

function buildPaths(paths: Path[]): THREE.Group {
  const group = new THREE.Group();
  for (const kind of ["road", "footway"] as const) {
    const style = PATH_STYLE[kind];
    const verts: number[] = [];
    for (const p of paths) if (p.kind === kind) ribbon(p.points, style.width, style.y, verts);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      color: style.color, roughness: 1, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: kind === "footway" ? -2 : -1, polygonOffsetUnits: -1,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

export function buildScene(scene: THREE.Scene, world: WorldData, maxAnisotropy = 8): void {
  scene.background = new THREE.Color(0xb9d3e8);
  scene.fog = new THREE.Fog(0xb9d3e8, 150, 1100);

  scene.add(new THREE.HemisphereLight(0xdfeeff, 0x6b7a4a, 1.1));

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(6000, 6000),
    new THREE.MeshStandardMaterial({ color: 0x7fa35a, roughness: 1 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const landmarks = buildLandmarks(world, maxAnisotropy);
  scene.add(landmarks.group);
  scene.add(buildBuildings(world.buildings, maxAnisotropy, landmarks.handledIds));
  scene.add(buildPaths(world.paths));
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
    sun.target.position.set(Math.round(focus.x), 0, Math.round(focus.z));
    sun.position.copy(sun.target.position).add(offset);
  };
}
