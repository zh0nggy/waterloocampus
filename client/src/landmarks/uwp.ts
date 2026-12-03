import * as THREE from "three";
import type { Building, Entrance, ParkingLot, Path, Vec2, WorldData } from "@wc/shared";
import { isAnyRoad, isWalkway, type PavementIndex } from "../pavement";

// University of Waterloo Place (UWP) OSM building IDs
const UWP_IDS = {
  cmh: "w382872689",
  eby: "w45845764",
  beck: "w143668849",
  grandCommons: "w143668848",
  wilmot: "w145078340",
  wellesley: "w145078401",
  waterloo: "w145078448",
  woolwich: "w145078454",
} as const;

const COURT_IDS = new Set<string>([
  UWP_IDS.wilmot,
  UWP_IDS.wellesley,
  UWP_IDS.waterloo,
  UWP_IDS.woolwich,
]);

// Bounding box of UWP dorms + parking lots (local campus metres)
const UWP_MIN_E = 430, UWP_MAX_E = 850, UWP_MIN_N = -125, UWP_MAX_N = 180;

/** Deterministic PRNG (Mulberry32). */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Accum {
  pos: number[] = [];
  norm: number[] = [];
  uv: number[] = [];
  col: number[] = [];

  v(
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

  tri(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    col: THREE.Color,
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
    this.v(a[0], a[1], a[2], nx, ny, nz, ua[0], ua[1], col.r, col.g, col.b);
    this.v(b[0], b[1], b[2], nx, ny, nz, ub[0], ub[1], col.r, col.g, col.b);
    this.v(c[0], c[1], c[2], nx, ny, nz, uc[0], uc[1], col.r, col.g, col.b);
  }

  quad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    col: THREE.Color,
    uSpan = 1,
    vSpan = 1,
  ): void {
    this.tri(a, b, c, col, [0, 0], [uSpan, 0], [uSpan, vSpan]);
    this.tri(a, c, d, col, [0, 0], [uSpan, vSpan], [0, vSpan]);
  }

  /**
   * Push a 3D box aligned to a horizontal tangent `(tE, tN)` and outward normal `(nE, nN) = (tN, -tE)`.
   * Extends `[-halfW, +halfW]` along tangent, `[y0, y1]` vertically, `[d0, d1]` along outward normal.
   */
  wallBox(
    midE: number, midN: number,
    tE: number, tN: number,
    y0: number, y1: number,
    halfW: number,
    d0: number, d1: number,
    col: THREE.Color,
    topCol: THREE.Color = col,
  ): void {
    const nE = tN, nN = -tE;
    const pt = (s: number, d: number, y: number): [number, number, number] => [
      midE + s * tE + d * nE,
      y,
      -(midN + s * tN + d * nN),
    ];
    const f0 = pt(-halfW, d1, y0), f1 = pt(halfW, d1, y0), f2 = pt(halfW, d1, y1), f3 = pt(-halfW, d1, y1);
    const b0 = pt(-halfW, d0, y0), b1 = pt(halfW, d0, y0), b2 = pt(halfW, d0, y1), b3 = pt(-halfW, d0, y1);
    const w = halfW * 2, h = y1 - y0, depth = d1 - d0;

    this.quad(f0, f1, f2, f3, col, w / 4, h / 4);
    this.quad(b1, b0, b3, b2, col, w / 4, h / 4);
    this.quad(f1, b1, b2, f2, col, depth / 4, h / 4);
    this.quad(b0, f0, f3, b3, col, depth / 4, h / 4);
    this.quad(f3, f2, b2, b3, topCol, w / 4, depth / 4);
    this.quad(b0, b1, f1, f0, col, w / 4, depth / 4);
  }

  /** Same as `wallBox` but omits the hidden back face (`d0`) flush against a solid wall. */
  wallRelief(
    midE: number, midN: number,
    tE: number, tN: number,
    y0: number, y1: number,
    halfW: number,
    d0: number, d1: number,
    col: THREE.Color,
    topCol: THREE.Color = col,
  ): void {
    const nE = tN, nN = -tE;
    const pt = (s: number, d: number, y: number): [number, number, number] => [
      midE + s * tE + d * nE,
      y,
      -(midN + s * tN + d * nN),
    ];
    const f0 = pt(-halfW, d1, y0), f1 = pt(halfW, d1, y0), f2 = pt(halfW, d1, y1), f3 = pt(-halfW, d1, y1);
    const b0 = pt(-halfW, d0, y0), b1 = pt(halfW, d0, y0), b2 = pt(halfW, d0, y1), b3 = pt(-halfW, d0, y1);
    const w = halfW * 2, h = y1 - y0, depth = d1 - d0;

    this.quad(f0, f1, f2, f3, col, w / 4, h / 4);
    this.quad(f1, b1, b2, f2, col, depth / 4, h / 4);
    this.quad(b0, f0, f3, b3, col, depth / 4, h / 4);
    this.quad(f3, f2, b2, b3, topCol, w / 4, depth / 4);
    this.quad(b0, b1, f1, f0, col, w / 4, depth / 4);
  }

  /** Vertical tapered prism/cylinder centered at `(e, y0..y1, -n)`. */
  prism(
    e: number, n: number, y0: number, y1: number,
    rBot: number, rTop: number, segs: number,
    col: THREE.Color,
    capTop = true,
  ): void {
    const topCol = col.clone().multiplyScalar(1.08);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const p0: [number, number, number] = [e + c0 * rBot, y0, -(n + s0 * rBot)];
      const p1: [number, number, number] = [e + c1 * rBot, y0, -(n + s1 * rBot)];
      const p2: [number, number, number] = [e + c1 * rTop, y1, -(n + s1 * rTop)];
      const p3: [number, number, number] = [e + c0 * rTop, y1, -(n + s0 * rTop)];
      this.quad(p0, p1, p2, p3, col);
      if (capTop && rTop > 0.01) this.tri(p3, p2, [e, y1, -n], topCol);
    }
  }

  /** Stylized faceted low-poly foliage blob. */
  canopyBlob(e: number, y: number, n: number, rx: number, ry: number, rz: number, col: THREE.Color): void {
    const segs = 7;
    const rings = [
      { yf: -0.95, rf: 0.25 },
      { yf: -0.35, rf: 0.96 },
      { yf: 0.35, rf: 0.88 },
      { yf: 0.98, rf: 0.2 },
    ];
    const ringPts = rings.map((r, ri) => {
      const pts: [number, number, number][] = [];
      const phase = ri * 0.45;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2 + phase;
        pts.push([e + Math.cos(a) * rx * r.rf, y + r.yf * ry, -(n + Math.sin(a) * rz * r.rf)]);
      }
      return pts;
    });

    for (let r = 0; r < rings.length - 1; r++) {
      const rc = col.clone().multiplyScalar(0.86 + (r / (rings.length - 1)) * 0.22);
      for (let i = 0; i < segs; i++) {
        const j = (i + 1) % segs;
        this.quad(ringPts[r][i], ringPts[r][j], ringPts[r + 1][j], ringPts[r + 1][i], rc);
      }
    }
    const topC = col.clone().multiplyScalar(1.1);
    const botC = col.clone().multiplyScalar(0.75);
    const topApex: [number, number, number] = [e, y + ry * 1.06, -n];
    const botApex: [number, number, number] = [e, y - ry * 1.04, -n];
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      this.tri(ringPts[rings.length - 1][i], ringPts[rings.length - 1][j], topApex, topC);
      this.tri(ringPts[0][j], ringPts[0][i], botApex, botC);
    }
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

interface UWPBuckets {
  brick: Accum;
  siding: Accum; // Vertical ribbed metal/stucco siding (Courts, Beck/Eby spandrels & piers)
  panel: Accum;  // Smooth architectural composite panels (CMH accents, Grand Commons)
  trim: Accum;
  glass: Accum;
  roof: Accum;
  asphalt: Accum;
  paint: Accum;  // Parking stall stripes & accessible bays
  car: Accum;    // Glossy painted low-poly vehicle bodies
  foliage: Accum;
  glow: Accum;
}

// ---------- Geometric utilities ----------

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
    if (l1 < 1e-4 || l2 < 1e-4) { out[i] = [curr[0], curr[1]]; continue; }
    const n1x = d1y / l1, n1y = -d1x / l1;
    const n2x = d2y / l2, n2y = -d2x / l2;
    let mx = n1x + n2x, my = n1y + n2y;
    const mLen = Math.hypot(mx, my);
    if (mLen < 1e-4) out[i] = [curr[0] + n1x * dist, curr[1] + n1y * dist];
    else {
      mx /= mLen; my /= mLen;
      const dot = Math.max(0.55, mx * n1x + my * n1y);
      const s = Math.min(1.55, 1 / dot) * dist;
      out[i] = [curr[0] + mx * s, curr[1] + my * s];
    }
  }
  return out;
}

function orientedBounds(ring: Vec2[]) {
  let bestLen = 0, ux = 1, uy = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const l = Math.hypot(x2 - x1, y2 - y1);
    if (l > bestLen) { bestLen = l; ux = (x2 - x1) / l; uy = (y2 - y1) / l; }
  }
  const vx = -uy, vy = ux;
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const [x, y] of ring) {
    const u = x * ux + y * uy, v = x * vx + y * vy;
    if (u < uMin) uMin = u; if (u > uMax) uMax = u;
    if (v < vMin) vMin = v; if (v > vMax) vMax = v;
  }
  return { ux, uy, vx, vy, uMin, uMax, vMin, vMax, uSpan: uMax - uMin, vSpan: vMax - vMin };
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
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

function distToPolyline(x: number, y: number, pts: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
    const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

function centroid(ring: Vec2[]): Vec2 {
  let cx = 0, cy = 0;
  for (const [x, y] of ring) { cx += x; cy += y; }
  return [cx / ring.length, cy / ring.length];
}

interface WallHit {
  edgeIdx: number;
  projE: number;
  projN: number;
  tE: number;
  tN: number;
  edgeLen: number;
  dist: number;
}

/** Project a point `(px, py)` onto the closest edge of `ring`. */
function projectOntoRing(px: number, py: number, ring: Vec2[]): WallHit {
  let best: WallHit = { edgeIdx: 0, projE: px, projN: py, tE: 1, tN: 0, edgeLen: 0, dist: Infinity };
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 0.2) continue;
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (len * len)));
    const projE = x1 + t * dx, projN = y1 + t * dy;
    const dist = Math.hypot(px - projE, py - projN);
    if (dist < best.dist) {
      best = { edgeIdx: i, projE, projN, tE: dx / len, tN: dy / len, edgeLen: len, dist };
    }
  }
  return best;
}

/** Find the best wall edge facing a target point `(targetE, targetN)`. */
function findFacingEdge(ring: Vec2[], targetE: number, targetN: number, minLen = 4.5) {
  let best = { idx: 0, midE: 0, midN: 0, tE: 1, tN: 0, len: 0, score: -Infinity };
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < minLen) continue;
    const tE = dx / len, tN = dy / len;
    const nE = tN, nN = -tE;
    const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;
    const toE = targetE - midE, toN = targetN - midN;
    const d = Math.hypot(toE, toN) || 1;
    const align = (nE * toE + nN * toN) / d;
    const score = align * 2.0 - d * 0.008 + Math.min(len, 20) * 0.02;
    if (score > best.score) best = { idx: i, midE, midN, tE, tN, len, score };
  }
  return best;
}

// ---------- Shared 3D building primitives ----------

function addSolidWalls(
  acc: Accum,
  ring: Vec2[],
  y0: number,
  y1: number,
  col: THREE.Color,
  tileSize = 4.0,
  groundAO = true,
): void {
  const botAO = groundAO ? 0.87 : 0.96;
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const [x1, y1n] = ring[i], [x2, y2n] = ring[(i + 1) % n];
    const dx = x2 - x1, dy = y2n - y1n;
    const len = Math.hypot(dx, dy);
    if (len < 0.05) continue;
    const nx = dy / len, nz = dx / len;
    const u1 = len / tileSize, v1 = (y1 - y0) / tileSize;
    const br = col.r * botAO, bg = col.g * botAO, bb = col.b * botAO;
    acc.v(x1, y0, -y1n, nx, 0, nz, 0, 0, br, bg, bb);
    acc.v(x2, y0, -y2n, nx, 0, nz, u1, 0, br, bg, bb);
    acc.v(x2, y1, -y2n, nx, 0, nz, u1, v1, col.r, col.g, col.b);
    acc.v(x1, y0, -y1n, nx, 0, nz, 0, 0, br, bg, bb);
    acc.v(x2, y1, -y2n, nx, 0, nz, u1, v1, col.r, col.g, col.b);
    acc.v(x1, y1, -y1n, nx, 0, nz, 0, v1, col.r, col.g, col.b);
  }
}

function addFlatCap(acc: Accum, ring: Vec2[], y: number, col: THREE.Color, holes: Vec2[][] = []): void {
  const contour = ring.map(([x, ny]) => new THREE.Vector2(x, ny));
  const holeVecs = holes.map((h) => h.map(([x, ny]) => new THREE.Vector2(x, ny)));
  const faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
  const pts: Vec2[] = [...ring];
  for (const h of holes) pts.push(...h);
  for (const [ia, ib, ic] of faces) {
    const a = pts[ia], b = pts[ib], c = pts[ic];
    acc.tri(
      [a[0], y, -a[1]],
      [b[0], y, -b[1]],
      [c[0], y, -c[1]],
      col,
      [a[0] / 8, a[1] / 8],
      [b[0] / 8, b[1] / 8],
      [c[0] / 8, c[1] / 8],
    );
  }
}

function addPerimeterBand(
  acc: Accum,
  ring: Vec2[],
  y0: number,
  y1: number,
  outset: number,
  col: THREE.Color,
  topCol: THREE.Color = col.clone().multiplyScalar(1.08),
): void {
  const outer = offsetRing(ring, outset);
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ix1, iy1] = ring[i], [ix2, iy2] = ring[j];
    const [ox1, oy1] = outer[i], [ox2, oy2] = outer[j];
    if (Math.hypot(ox2 - ox1, oy2 - oy1) < 0.05) continue;
    acc.quad([ox1, y0, -oy1], [ox2, y0, -oy2], [ox2, y1, -oy2], [ox1, y1, -oy1], col);
    acc.quad([ox1, y1, -oy1], [ox2, y1, -oy2], [ix2, y1, -iy2], [ix1, y1, -iy1], topCol);
    if (y0 > 0.05) {
      const under = col.clone().multiplyScalar(0.74);
      acc.quad([ix1, y0, -iy1], [ix2, y0, -iy2], [ox2, y0, -oy2], [ox1, y0, -oy1], under);
    }
  }
}

function addParapet(acc: Accum, ring: Vec2[], roofY: number, height: number, width: number, col: THREE.Color): void {
  const inner = offsetRing(ring, -width);
  const topY = roofY + height;
  const capCol = col.clone().multiplyScalar(1.08);
  const innerCol = col.clone().multiplyScalar(0.8);
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [ox1, oy1] = ring[i], [ox2, oy2] = ring[j];
    const [ix1, iy1] = inner[i], [ix2, iy2] = inner[j];
    if (Math.hypot(ox2 - ox1, oy2 - oy1) < 0.08) continue;
    acc.quad([ox1, roofY, -oy1], [ox2, roofY, -oy2], [ox2, topY, -oy2], [ox1, topY, -oy1], col);
    acc.quad([ox1, topY, -oy1], [ox2, topY, -oy2], [ix2, topY, -iy2], [ix1, topY, -iy1], capCol);
    acc.quad([ix2, roofY, -iy2], [ix1, roofY, -iy1], [ix1, topY, -iy1], [ix2, topY, -iy2], innerCol);
  }
}

/** Crisp 3D recessed window assembly (frame relief + glossy glass + mullions + optional sill). */
function addWindow3D(
  buckets: UWPBuckets,
  midE: number, midN: number,
  tE: number, tN: number,
  y0: number, y1: number,
  width: number,
  opts: {
    frameCol: THREE.Color;
    mullionCol?: THREE.Color;
    sillCol?: THREE.Color;
    glassCol: THREE.Color;
    cols?: number;
    hasTransom?: boolean;
    baseOffset?: number;
  },
): void {
  const hw = width * 0.5;
  const f = 0.085;
  const dBase = opts.baseOffset ?? 0.0;
  const nE = tN, nN = -tE;
  const pt = (s: number, d: number, y: number): [number, number, number] => [
    midE + s * tE + d * nE,
    y,
    -(midN + s * tN + d * nN),
  ];

  buckets.trim.wallRelief(midE, midN, tE, tN, y0, y1, hw, dBase, dBase + 0.07, opts.frameCol);

  const ghw = hw - f;
  const gy0 = y0 + f, gy1 = y1 - f;
  buckets.glass.quad(
    pt(-ghw, dBase + 0.085, gy0),
    pt(ghw, dBase + 0.085, gy0),
    pt(ghw, dBase + 0.085, gy1),
    pt(-ghw, dBase + 0.085, gy1),
    opts.glassCol,
  );

  const mCol = opts.mullionCol ?? opts.frameCol;
  const cols = opts.cols ?? 2;
  for (let c = 1; c < cols; c++) {
    const off = -hw + (width * c) / cols;
    buckets.trim.quad(
      pt(off - 0.032, dBase + 0.10, gy0),
      pt(off + 0.032, dBase + 0.10, gy0),
      pt(off + 0.032, dBase + 0.10, gy1),
      pt(off - 0.032, dBase + 0.10, gy1),
      mCol,
    );
  }
  if (opts.hasTransom) {
    const ym = y0 + (y1 - y0) * 0.65;
    buckets.trim.quad(
      pt(-ghw, dBase + 0.10, ym - 0.032),
      pt(ghw, dBase + 0.10, ym - 0.032),
      pt(ghw, dBase + 0.10, ym + 0.032),
      pt(-ghw, dBase + 0.10, ym + 0.032),
      mCol,
    );
  }

  if (opts.sillCol) {
    buckets.trim.wallRelief(
      midE, midN, tE, tN,
      y0 - 0.12, y0,
      hw + 0.07, dBase, dBase + 0.16,
      opts.sillCol, opts.sillCol.clone().multiplyScalar(1.08),
    );
  }
}

/** Crisp glazed double entrance doors (white/silver aluminum frame + transom + concrete landing pad). */
function addGlazedDoubleDoor(
  buckets: UWPBuckets,
  midE: number, midN: number,
  tE: number, tN: number,
  width: number,
  height: number,
  baseOffset: number,
  frameCol: THREE.Color,
  glassCol: THREE.Color,
  landingDepth = 2.0,
): void {
  addWindow3D(buckets, midE, midN, tE, tN, 0.10, height, width, {
    frameCol,
    mullionCol: frameCol,
    glassCol,
    cols: 4,
    hasTransom: true,
    baseOffset,
  });
  // Horizontal push-bar handles on the central double doors
  const nE = tN, nN = -tE;
  const pt = (s: number, d: number, y: number): [number, number, number] => [
    midE + s * tE + d * nE, y, -(midN + s * tN + d * nN),
  ];
  const barCol = new THREE.Color(0xdadce0);
  const doorW = width * 0.22;
  for (const side of [-1, 1]) {
    const cx = side * doorW * 0.52;
    buckets.trim.quad(
      pt(cx - doorW * 0.38, baseOffset + 0.12, 1.02),
      pt(cx + doorW * 0.38, baseOffset + 0.12, 1.02),
      pt(cx + doorW * 0.38, baseOffset + 0.12, 1.08),
      pt(cx - doorW * 0.38, baseOffset + 0.12, 1.08),
      barCol,
    );
  }
  // Concrete entrance landing stoop connecting door cleanly to walkways
  if (landingDepth > 0) {
    buckets.trim.wallBox(
      midE, midN, tE, tN,
      0.0, 0.11,
      width * 0.65, baseOffset, baseOffset + landingDepth,
      new THREE.Color(0xd4d0c7), new THREE.Color(0xe0ddd5),
    );
  }
}

// ---------- 1. Claudette Millar Hall (CMH) — Street View matched ----------

function buildCMH(
  b: Building,
  entrances: Entrance[],
  buckets: UWPBuckets,
): void {
  const parts = b.parts && b.parts.length >= 2
    ? b.parts
    : [{ footprint: b.footprint, height: 4.8 }, { footprint: b.footprint, height: b.height }];
  const podium = parts[0].height < parts[1].height ? parts[0] : parts[1];
  const tower = parts[0].height >= parts[1].height ? parts[0] : parts[1];

  const podiumH = 5.6;
  const towerH = tower.height; // 46.6 m (12 storeys)

  // Street-View-verified CMH palette: dark chocolate brick + warm tan brick + precast gray + silver composite panels
  const darkBrick = new THREE.Color(0x6e4237);
  const tanBrick = new THREE.Color(0xb6936b);
  const precastGray = new THREE.Color(0xcfcac0);
  const silverPanel = new THREE.Color(0xdce0e4);
  const canopySilver = new THREE.Color(0xd0d5dc);
  const concreteCol = new THREE.Color(0xa6a8aa);
  const charcoal = new THREE.Color(0x3c4146);
  const silverMullion = new THREE.Color(0xd6dadf);
  const slateCore = new THREE.Color(0x5b626b);
  const glassCol = new THREE.Color(0x385266);
  const marketGlass = new THREE.Color(0x4f7288);
  const roofCol = new THREE.Color(0x6b6f75);

  // Podium (offset +0.05m to cleanly wrap tower base with zero z-fighting)
  const podiumRing = offsetRing(podium.footprint, 0.05);
  addSolidWalls(buckets.brick, podiumRing, 0.45, podiumH, darkBrick, 3.6, true);
  addPerimeterBand(buckets.trim, podiumRing, 0, 0.48, 0.10, concreteCol);
  addPerimeterBand(buckets.trim, podiumRing, podiumH - 0.35, podiumH + 0.05, 0.14, precastGray);
  addFlatCap(buckets.roof, podiumRing, podiumH, roofCol);
  addParapet(buckets.trim, podiumRing, podiumH, 0.45, 0.35, charcoal);

  // Podium: alternating warm tan brick bays + tall charcoal-framed Market windows with silver mullions
  for (let i = 0; i < podiumRing.length; i++) {
    const [x1, y1] = podiumRing[i], [x2, y2] = podiumRing[(i + 1) % podiumRing.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 3.4) continue;
    const tE = dx / len, tN = dy / len;

    // Warm tan brick upper accent panel on alternating podium walls
    if (i % 2 === 1) {
      buckets.brick.wallRelief((x1 + x2) * 0.5, (y1 + y2) * 0.5, tE, tN, 3.2, podiumH - 0.35, len * 0.48, 0, 0.05, tanBrick);
    }

    const bays = Math.max(1, Math.floor((len - 1.2) / 3.0));
    const step = (len - 1.2) / bays;
    for (let k = 0; k < bays; k++) {
      const s = 0.6 + (k + 0.5) * step;
      addWindow3D(buckets, x1 + s * tE, y1 + s * tN, tE, tN, 0.65, podiumH - 0.6, step - 0.36, {
        frameCol: charcoal,
        mullionCol: silverMullion,
        sillCol: precastGray,
        glassCol: marketGlass,
        cols: 2,
        hasTransom: true,
      });
    }
  }

  // Upper 12-storey tower: two-tone brick (dark chocolate + warm tan) + crisp off-white/silver vertical panel bands
  addSolidWalls(buckets.brick, tower.footprint, 0, towerH, tanBrick, 3.8, true);
  addFlatCap(buckets.roof, tower.footprint, towerH, roofCol);
  addParapet(buckets.trim, tower.footprint, towerH, 0.72, 0.40, charcoal);
  addPerimeterBand(buckets.trim, tower.footprint, towerH - 0.4, towerH + 0.72, 0.16, charcoal);

  const floorH = 3.50;
  const numFloors = Math.floor((towerH - 5.6) / floorH);
  // Precast horizontal bands every 3 floors + main podium transition band
  for (let fl = 0; fl <= numFloors; fl += 3) {
    const fy = 5.6 + fl * floorH;
    addPerimeterBand(buckets.trim, tower.footprint, fy - 0.16, fy + 0.18, 0.14, precastGray);
  }

  // Two-tone vertical bays + crisp silver/off-white vertical accent strips + slate stairwell bay
  for (let i = 0; i < tower.footprint.length; i++) {
    const [x1, y1] = tower.footprint[i], [x2, y2] = tower.footprint[(i + 1) % tower.footprint.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 2.8) continue;
    const tE = dx / len, tN = dy / len;
    const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;

    // Alternating dark chocolate brick bays on every other facade / half-bay (exact Street View two-tone CMH look)
    if (len > 12) {
      buckets.brick.wallRelief(x1 + len * 0.24 * tE, y1 + len * 0.24 * tN, tE, tN, 5.6, towerH - 0.4, len * 0.23, 0, 0.05, darkBrick);
      // Crisp off-white/silver composite metal vertical stripe dividing the brick tones!
      buckets.panel.wallRelief(midE, midN, tE, tN, 5.6, towerH - 0.35, 1.05, 0, 0.10, silverPanel);
      if (i % 3 === 0) {
        // Dark slate glazed/metal stairwell core bay on NE/north flank
        buckets.panel.wallRelief(x2 - 2.4 * tE, y2 - 2.4 * tN, tE, tN, 5.6, towerH, 1.7, 0, 0.12, slateCore);
      }
    } else if (i % 2 === 0) {
      buckets.brick.wallRelief(midE, midN, tE, tN, 5.6, towerH - 0.4, len * 0.48, 0, 0.05, darkBrick);
    }

    const usable = len - 1.4;
    const bays = Math.max(1, Math.floor(usable / 3.4));
    const step = usable / bays;
    for (let fl = 0; fl < numFloors; fl++) {
      const fy = 5.6 + fl * floorH;
      for (let k = 0; k < bays; k++) {
        const s = 0.7 + (k + 0.5) * step;
        // Skip window directly over the narrow silver accent stripe on long walls
        if (len > 12 && Math.abs(s - len * 0.5) < 1.15) continue;
        addWindow3D(buckets, x1 + s * tE, y1 + s * tN, tE, tN, fy + 0.75, fy + floorH - 0.55, Math.min(step - 0.58, 2.2), {
          frameCol: charcoal,
          mullionCol: silverMullion,
          sillCol: precastGray,
          glassCol,
          cols: 2,
          hasTransom: true,
          baseOffset: 0.05,
        });
      }
    }
  }

  // Rooftop mechanical penthouse
  const ob = orientedBounds(tower.footprint);
  const [tcx, tcy] = centroid(tower.footprint);
  if (pointInRing(tcx, tcy, tower.footprint) && distToRing(tcx, tcy, tower.footprint) > 4.5) {
    buckets.panel.wallBox(tcx, tcy, ob.ux, ob.uy, towerH, towerH + 3.8, 6.2, -3.8, 3.8, slateCore, roofCol);
    buckets.trim.wallBox(tcx, tcy, ob.ux, ob.uy, towerH + 3.6, towerH + 4.1, 6.45, -4.05, 4.05, silverPanel);
  }

  // Real Entrances from OSM entrance nodes (NW main at 540.7,-12.3 & SE at 608.5,-40.1)
  const cmhEntrances = entrances.filter((e) => distToRing(e.pos[0], e.pos[1], podiumRing) < 3.5);
  const mainNode = cmhEntrances.find((e) => e.kind === "main") ?? cmhEntrances[0];
  const mainHit = mainNode
    ? projectOntoRing(mainNode.pos[0], mainNode.pos[1], podiumRing)
    : (() => {
        const f = findFacingEdge(podiumRing, 540, -10, 5.0);
        return { edgeIdx: f.idx, projE: f.midE, projN: f.midN, tE: f.tE, tN: f.tN, edgeLen: f.len, dist: 0 };
      })();

  // CMH NW Main Entrance: silver composite canopy + concrete support column + steps + ramp + tactile strip + monument sign
  const canopyW = 8.4, canopyD = 3.2, canopyH = 3.85;
  addGlazedDoubleDoor(buckets, mainHit.projE, mainHit.projN, mainHit.tE, mainHit.tN, 4.4, 3.25, 0.04, silverMullion, marketGlass, 3.0);
  buckets.panel.wallBox(mainHit.projE, mainHit.projN, mainHit.tE, mainHit.tN, canopyH - 0.34, canopyH, canopyW * 0.5, 0, canopyD, canopySilver, silverPanel);
  buckets.glow.wallBox(mainHit.projE, mainHit.projN, mainHit.tE, mainHit.tN, canopyH - 0.37, canopyH - 0.33, canopyW * 0.36, 0.7, 1.8, new THREE.Color(0xfff1cc));
  const mnE = mainHit.tN, mnN = -mainHit.tE;
  // Raw gray concrete support column on right + slim steel post on left
  buckets.trim.prism(mainHit.projE + (canopyW * 0.42) * mainHit.tE + (canopyD - 0.35) * mnE, mainHit.projN + (canopyW * 0.42) * mainHit.tN + (canopyD - 0.35) * mnN, 0, canopyH - 0.34, 0.24, 0.24, 8, concreteCol, false);
  buckets.trim.prism(mainHit.projE - (canopyW * 0.42) * mainHit.tE + (canopyD - 0.35) * mnE, mainHit.projN - (canopyW * 0.42) * mainHit.tN + (canopyD - 0.35) * mnN, 0, canopyH - 0.34, 0.14, 0.14, 8, charcoal, false);
  // Wide concrete steps + accessibility tactile strip
  buckets.trim.wallBox(mainHit.projE, mainHit.projN, mainHit.tE, mainHit.tN, 0.0, 0.12, canopyW * 0.52, 0, 3.8, precastGray);
  buckets.trim.wallBox(mainHit.projE, mainHit.projN, mainHit.tE, mainHit.tN, 0.11, 0.14, 1.8, 3.2, 3.7, new THREE.Color(0xe6c133)); // yellow tactile strip

  // Secondary CMH entrances (e.g. SE door at 608.5,-40.1)
  for (const ent of cmhEntrances) {
    if (ent === mainNode) continue;
    const h = projectOntoRing(ent.pos[0], ent.pos[1], podiumRing);
    addGlazedDoubleDoor(buckets, h.projE, h.projN, h.tE, h.tN, 3.6, 3.0, 0.04, silverMullion, marketGlass, 2.2);
    buckets.panel.wallBox(h.projE, h.projN, h.tE, h.tN, 3.15, 3.45, 2.5, 0, 2.1, canopySilver, silverPanel);
  }
}

// ---------- 2. Beck Hall & Eby Hall — Street View matched (cream piers + khaki spandrels + brick ground base) ----------

function buildTowerHall(
  b: Building,
  entranceTargets: Vec2[],
  buckets: UWPBuckets,
): void {
  const ring = b.footprint;
  const h = b.height; // 50.4 m (13 storeys)

  // Exact Street View palette from 104 Seagram Dr (final_step_92.png)
  const baseBrick = new THREE.Color(0x6e4539);      // 1-storey reddish-brown brick ground base
  const darkFascia = new THREE.Color(0x3d342e);     // dark brown/charcoal fascia over base
  const creamPier = new THREE.Color(0xe9e3d2);      // warm off-white/cream vertical concrete end piers & top cap
  const khakiSpandrel = new THREE.Color(0xa38560);  // warm tan/khaki-brown vertical-ribbed spandrel panels
  const cornerNotch = new THREE.Color(0x6d4539);    // small reddish-brown floor-level corner blocks
  const whiteMullion = new THREE.Color(0xe4e6e8);   // crisp white/light-gray mullions
  const darkFrame = new THREE.Color(0x3a3e44);
  const glassCol = new THREE.Color(0x344958);
  const lobbyGlass = new THREE.Color(0x4f7185);
  const roofCol = new THREE.Color(0x73767b);

  const baseH = 4.2;

  // 1-storey reddish-brown brick base + dark brown fascia
  addSolidWalls(buckets.brick, ring, 0.35, baseH - 0.55, baseBrick, 3.6, true);
  addPerimeterBand(buckets.trim, ring, 0, 0.38, 0.10, new THREE.Color(0x8a857c));
  addPerimeterBand(buckets.trim, ring, baseH - 0.60, baseH + 0.05, 0.24, darkFascia);

  // Upper 12-storey shaft: warm khaki-tan vertical-ribbed siding + cream concrete crown & roof
  addSolidWalls(buckets.siding, ring, baseH, h - 1.3, khakiSpandrel, 4.0, false);
  addSolidWalls(buckets.siding, ring, h - 1.3, h, creamPier, 4.0, false);
  addFlatCap(buckets.roof, ring, h, roofCol);
  addParapet(buckets.trim, ring, h, 0.75, 0.42, creamPier);
  addPerimeterBand(buckets.trim, ring, h - 0.25, h + 0.75, 0.20, creamPier);

  const upperFloors = 12;
  const floorH = (h - baseH - 1.4) / upperFloors;

  // Vertical cream concrete end piers, tiny dark-brown floor corner blocks, & ribbon windows with white mullions
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 1.0) continue;
    const tE = dx / len, tN = dy / len;
    const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;

    // Short notch/corner walls (< 5 m) get the iconic cream vertical concrete end pier + tiny dark-brown corner blocks!
    if (len < 5.0) {
      buckets.siding.wallRelief(midE, midN, tE, tN, baseH, h, len * 0.5, 0, 0.14, creamPier);
      for (let fl = 0; fl < upperFloors; fl++) {
        const fy = baseH + fl * floorH;
        buckets.trim.wallRelief(midE, midN, tE, tN, fy + 0.15, fy + 0.75, Math.min(len * 0.32, 0.55), 0.12, 0.20, cornerNotch);
      }
      continue;
    }

    // Long suite walls: wide cream vertical concrete corner piers at each end + continuous ribbon windows across every floor!
    const pierW = Math.min(2.1, len * 0.13);
    buckets.siding.wallRelief(x1 + pierW * 0.5 * tE, y1 + pierW * 0.5 * tN, tE, tN, baseH, h, pierW * 0.5, 0, 0.16, creamPier);
    buckets.siding.wallRelief(x2 - pierW * 0.5 * tE, y2 - pierW * 0.5 * tN, tE, tN, baseH, h, pierW * 0.5, 0, 0.16, creamPier);

    // Center cream concrete divider pier on very long facades (>= 18 m)
    const hasCenterPier = len >= 18;
    const segments: [number, number][] = hasCenterPier
      ? [[pierW + 0.25, len * 0.5 - 0.65], [len * 0.5 + 0.65, len - pierW - 0.25]]
      : [[pierW + 0.25, len - pierW - 0.25]];

    if (hasCenterPier) {
      buckets.siding.wallRelief(midE, midN, tE, tN, baseH, h, 0.55, 0, 0.15, creamPier);
    }

    for (let fl = 0; fl < upperFloors; fl++) {
      const fy = baseH + fl * floorH;
      for (const [s0, s1] of segments) {
        const segW = s1 - s0;
        if (segW < 1.6) continue;
        const sm = (s0 + s1) * 0.5;
        addWindow3D(buckets, x1 + sm * tE, y1 + sm * tN, tE, tN, fy + 1.45, fy + floorH - 0.22, segW, {
          frameCol: darkFrame,
          mullionCol: whiteMullion,
          sillCol: creamPier,
          glassCol,
          cols: Math.max(2, Math.round(segW / 1.85)),
          hasTransom: false,
        });
      }
    }
  }

  // Rooftop mechanical penthouse (cream/khaki matching the tower crown)
  const ob = orientedBounds(ring);
  const [cx, cy] = centroid(ring);
  buckets.siding.wallBox(cx, cy, ob.ux, ob.uy, h, h + 4.2, 5.2, -4.4, 4.4, creamPier, roofCol);
  buckets.trim.wallBox(cx, cy, ob.ux, ob.uy, h + 4.0, h + 4.5, 5.45, -4.65, 4.65, darkFascia);

  // Real Ground-Floor Entrances on the reddish-brown brick base
  for (const target of entranceTargets) {
    const face = findFacingEdge(ring, target[0], target[1], 8.0);
    addGlazedDoubleDoor(buckets, face.midE, face.midN, face.tE, face.tN, 4.2, 3.0, 0.05, whiteMullion, lobbyGlass, 2.6);
  }
}

// ---------- 3. UW Place Grand Commons — Street View matched ----------

function buildGrandCommons(b: Building, buckets: UWPBuckets): void {
  const ring = b.footprint;
  const h = 5.0;

  const brickCol = new THREE.Color(0x6e4539);     // reddish-brown brick connector wings
  const creamFascia = new THREE.Color(0xd8d2c0);  // thick light-cream precast roof fascia
  const darkTrim = new THREE.Color(0x3a3e44);
  const silverFrame = new THREE.Color(0xd6dadf);
  const glassCol = new THREE.Color(0x4b6e82);
  const roofCol = new THREE.Color(0x6d7076);

  addSolidWalls(buckets.brick, ring, 0.35, h - 1.1, brickCol, 3.6, true);
  addPerimeterBand(buckets.trim, ring, 0, 0.38, 0.10, new THREE.Color(0x88847c));
  addFlatCap(buckets.roof, ring, h, roofCol);

  // Thick light-cream precast concrete roof fascia band (Street View hallmark of Grand Commons)
  addPerimeterBand(buckets.panel, ring, h - 1.15, h + 0.12, 0.35, creamFascia, roofCol);
  addPerimeterBand(buckets.trim, ring, h + 0.08, h + 0.22, 0.38, darkTrim);

  // Storefront glass curtain walls on long facades
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 4.5) continue;
    const tE = dx / len, tN = dy / len;
    const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;
    addWindow3D(buckets, midE, midN, tE, tN, 0.55, h - 1.25, len - 2.2, {
      frameCol: silverFrame,
      mullionCol: silverFrame,
      glassCol,
      cols: Math.max(2, Math.round((len - 2.2) / 1.9)),
      hasTransom: true,
    });
  }

  // Real glazed double entrance doors facing NW (Eby/driveway) and SE (courtyard)
  const frontNW = findFacingEdge(ring, 622, 42, 6.0);
  addGlazedDoubleDoor(buckets, frontNW.midE, frontNW.midN, frontNW.tE, frontNW.tN, 3.8, 3.0, 0.06, silverFrame, glassCol, 2.4);

  const frontSW = findFacingEdge(ring, 595, -5, 6.0);
  addGlazedDoubleDoor(buckets, frontSW.midE, frontSW.midN, frontSW.tE, frontSW.tN, 3.8, 3.0, 0.06, silverFrame, glassCol, 2.4);

  // Iconic small muted-purple mechanical rooftop unit visible on Street View
  const ob = orientedBounds(ring);
  const [cx, cy] = centroid(ring);
  buckets.panel.wallBox(cx, cy, ob.ux, ob.uy, h, h + 1.85, 3.2, -2.2, 2.2, new THREE.Color(0x6a5273), new THREE.Color(0x5a4562));
}

// ---------- 4. The 4 UWP Courts — Street View matched (cream ribbed siding + brick entrance links + mustard accents) ----------

function buildUWPCourt(
  b: Building,
  entrances: Entrance[],
  nearFootways: Path[],
  buckets: UWPBuckets,
): void {
  const ring = b.footprint;
  const h = b.height; // 12.4 m (3 storeys)
  const [cx, cy] = centroid(ring);

  // Exact Street View palette from 104 Seagram Dr (final_step_92.png)
  const creamSiding = new THREE.Color(0xdfd7bd);   // warm cream/beige vertical ribbed cladding
  const mustardAccent = new THREE.Color(0xbfa858); // mustard-ochre stairwell accent bands
  const bronzeCoping = new THREE.Color(0x3f352e);  // thin dark-bronze roof coping fascia
  const bronzeFrame = new THREE.Color(0x3a322c);   // dark bronze window frames
  const linkBrick = new THREE.Color(0x6e4539);     // 1-storey reddish-brown brick entrance links
  const linkFascia = new THREE.Color(0x3d342e);    // dark brown/charcoal metal fascia on brick links
  const whiteFrame = new THREE.Color(0xe5e7ea);    // white/silver glazed entrance doors
  const plinthCol = new THREE.Color(0x9b968d);
  const glassCol = new THREE.Color(0x2d3f4d);
  const doorGlass = new THREE.Color(0x527387);
  const roofCol = new THREE.Color(0x74777c);

  const floors = 3;
  const plinthH = 0.42;
  const copingH = 0.34;
  const floorH = (h - plinthH - copingH) / floors;

  // Warm cream vertical ribbed metal siding on all 3 storeys + concrete plinth + thin dark bronze roof coping
  addSolidWalls(buckets.siding, ring, plinthH - 0.04, h - copingH + 0.04, creamSiding, 3.6, true);
  addPerimeterBand(buckets.trim, ring, 0, plinthH, 0.09, plinthCol);
  addFlatCap(buckets.roof, ring, h, roofCol);
  addPerimeterBand(buckets.trim, ring, h - copingH, h + 0.08, 0.14, bronzeCoping, roofCol);
  addParapet(buckets.trim, ring, h, 0.25, 0.24, bronzeCoping);

  // Collect real entrance positions: OSM entrance nodes + footway endpoints touching this Court
  const entryHits: WallHit[] = [];
  const pushUniqueEntry = (hit: WallHit) => {
    if (hit.edgeLen < 2.4) return;
    if (entryHits.some((e) => Math.hypot(e.projE - hit.projE, e.projN - hit.projN) < 9.0)) return;
    entryHits.push(hit);
  };

  for (const ent of entrances) {
    const h0 = projectOntoRing(ent.pos[0], ent.pos[1], ring);
    if (h0.dist < 3.0) pushUniqueEntry(h0);
  }
  for (const p of nearFootways) {
    for (const endPt of [p.points[0], p.points[p.points.length - 1]]) {
      const h0 = projectOntoRing(endPt[0], endPt[1], ring);
      if (h0.dist < 2.8) pushUniqueEntry(h0);
    }
  }
  // Ensure Waterloo Court South always has its iconic Seagram Dr brick entrance link (visible in final_step_92.png!)
  if (b.id === UWP_IDS.waterloo) {
    const seagramFace = findFacingEdge(ring, 710, -82, 5.0);
    pushUniqueEntry({
      edgeIdx: seagramFace.idx,
      projE: seagramFace.midE,
      projN: seagramFace.midN,
      tE: seagramFace.tE,
      tN: seagramFace.tN,
      edgeLen: seagramFace.len,
      dist: 0,
    });
  }
  // Fallback if any court has fewer than 2 entries: add courtyard-facing alcove entries
  if (entryHits.length < 2) {
    const fallback = findFacingEdge(ring, cx, cy, 3.0);
    pushUniqueEntry({
      edgeIdx: fallback.idx,
      projE: fallback.midE,
      projN: fallback.midN,
      tE: fallback.tE,
      tN: fallback.tN,
      edgeLen: fallback.len,
      dist: 0,
    });
  }

  const entryEdgeSet = new Set(entryHits.map((e) => e.edgeIdx));

  // Build 1-storey reddish-brown brick entrance links with dark brown fascia & white-framed glazed double doors
  for (const eh of entryHits) {
    const linkW = Math.min(eh.edgeLen - 0.6, 8.6);
    const linkH = 3.65;
    const linkD = 1.45;
    // Protruding 1-storey reddish-brown brick entrance link box
    buckets.brick.wallRelief(eh.projE, eh.projN, eh.tE, eh.tN, 0, linkH - 0.55, linkW * 0.5, 0, linkD, linkBrick);
    // Thick dark brown/charcoal metal fascia overhang cap
    buckets.trim.wallBox(eh.projE, eh.projN, eh.tE, eh.tN, linkH - 0.60, linkH, linkW * 0.5 + 0.16, 0, linkD + 0.24, linkFascia, roofCol);
    // Crisp white-framed glazed double doors + transom
    addGlazedDoubleDoor(buckets, eh.projE, eh.projN, eh.tE, eh.tN, Math.min(linkW - 1.2, 3.2), 2.75, linkD, whiteFrame, doorGlass, 2.2);
  }

  // Grouped dark-bronze windows + occasional mustard-ochre stairwell accent bands on all 3 storeys
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 2.6) continue;
    const tE = dx / len, tN = dy / len;
    const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;

    // Subtle vertical mustard-ochre accent strip on narrow corner stairwell wings (Street View detail!)
    if (len >= 3.2 && len <= 5.8 && i % 5 === 0 && !entryEdgeSet.has(i)) {
      buckets.siding.wallRelief(midE, midN, tE, tN, plinthH, h - copingH, 0.85, 0, 0.06, mustardAccent);
    }

    const usable = len - 1.2;
    const bays = Math.max(1, Math.floor(usable / 3.3));
    const step = usable / bays;
    const winW = Math.min(step - 0.85, 1.95);
    const startFloor = entryEdgeSet.has(i) ? 1 : 0; // don't overlap 1-storey brick entrance links

    for (let fl = startFloor; fl < floors; fl++) {
      const fy = plinthH + fl * floorH;
      for (let k = 0; k < bays; k++) {
        const s = 0.6 + (k + 0.5) * step;
        addWindow3D(buckets, x1 + s * tE, y1 + s * tN, tE, tN, fy + 1.05, fy + floorH - 0.55, winW, {
          frameCol: bronzeFrame,
          mullionCol: bronzeFrame,
          glassCol,
          cols: 2,
          hasTransom: false,
        });
      }
    }
  }
}

// ---------- 5. Stylized Low-Poly Parked Cars & UWP Parking Lots ----------

/**
 * Push a crisp stylized low-poly parked vehicle (sedan, hatchback, or SUV) at `(e, n)`
 * facing unit direction `(fE, fN)` in `(east, north)` local metres.
 */
function addParkedCar(
  buckets: UWPBuckets,
  e: number, n: number,
  fE: number, fN: number,
  style: "sedan" | "hatch" | "suv",
  bodyCol: THREE.Color,
): void {
  // Use `f` (forward) as outward normal `n` and `r = (-fN, fE)` as tangent `t` so wallBox aligns cleanly:
  // wallBox: tangent `(tE, tN)`, outward normal `(tN, -tE)`. Setting `tE = -fN, tN = fE` gives outward normal `(fE, fN)`!
  const tE = -fN, tN = fE;

  const LOT_Y = 0.055;
  const isSUV = style === "suv";
  const isHatch = style === "hatch";
  const halfW = isSUV ? 0.92 : 0.86;
  const halfL = isSUV ? 2.15 : isHatch ? 1.86 : 2.08;
  const chassisY0 = LOT_Y + (isSUV ? 0.28 : 0.22);
  const beltY = LOT_Y + (isSUV ? 0.92 : 0.76);
  const roofY = LOT_Y + (isSUV ? 1.56 : isHatch ? 1.34 : 1.30);
  const roofCol = bodyCol.clone().multiplyScalar(1.06);
  const glassCol = new THREE.Color(0x283642);
  const tireCol = new THREE.Color(0x222428);
  const rimCol = new THREE.Color(0xbcc0c6);
  const bumperCol = new THREE.Color(0x2e3136);
  const headLight = new THREE.Color(0xf7f5e8);
  const tailLight = new THREE.Color(0xc8322c);

  // Subtle dark contact shadow pad sitting cleanly on top of the parking lot asphalt
  buckets.asphalt.wallBox(e, n, tE, tN, LOT_Y + 0.004, LOT_Y + 0.009, halfW + 0.08, -(halfL + 0.08), halfL + 0.08, new THREE.Color(0x3a3c40));

  // Main lower body + subtle dark bumpers
  buckets.car.wallBox(e, n, tE, tN, chassisY0, beltY, halfW, -halfL, halfL, bodyCol, roofCol);
  buckets.trim.wallBox(e, n, tE, tN, chassisY0 - 0.04, chassisY0 + 0.20, halfW + 0.02, halfL - 0.14, halfL + 0.04, bumperCol);
  buckets.trim.wallBox(e, n, tE, tN, chassisY0 - 0.04, chassisY0 + 0.20, halfW + 0.02, -(halfL + 0.04), -(halfL - 0.14), bumperCol);

  // Upper greenhouse cabin (inset slightly from hood & trunk)
  const cabBack = isSUV ? -halfL + 0.22 : isHatch ? -halfL + 0.26 : -halfL + 0.60;
  const cabFront = isSUV ? halfL - 0.90 : halfL - 0.88;
  const cabHalfW = halfW - 0.11;
  buckets.glass.wallBox(e, n, tE, tN, beltY - 0.02, roofY - 0.08, cabHalfW, cabBack, cabFront, glassCol);
  // Roof cap
  buckets.car.wallBox(e, n, tE, tN, roofY - 0.09, roofY, cabHalfW - 0.02, cabBack + 0.08, cabFront - 0.08, roofCol, roofCol);

  // Headlights (front) & taillights (rear)
  for (const side of [-1, 1]) {
    const lx = side * (halfW - 0.24);
    buckets.glow.wallBox(e + lx * tE, n + lx * tN, tE, tN, beltY - 0.26, beltY - 0.10, 0.18, halfL - 0.02, halfL + 0.03, headLight);
    buckets.trim.wallBox(e + lx * tE, n + lx * tN, tE, tN, beltY - 0.26, beltY - 0.10, 0.20, -(halfL + 0.03), -(halfL - 0.02), tailLight);
  }

  // 4 tires + hubcaps sitting squarely on LOT_Y
  const wheelR = isSUV ? 0.32 : 0.27;
  const wheelX = halfW - 0.06;
  const wheelFront = halfL - 0.64;
  const wheelRear = -(halfL - 0.64);
  for (const wy of [wheelFront, wheelRear]) {
    for (const side of [-1, 1]) {
      const we = e + side * wheelX * tE + wy * fE;
      const wn = n + side * wheelX * tN + wy * fN;
      buckets.trim.wallBox(we, wn, tE, tN, LOT_Y, LOT_Y + wheelR * 2, 0.12, -wheelR, wheelR, tireCol);
      buckets.trim.wallBox(we + side * 0.05 * tE, wn + side * 0.05 * tN, tE, tN, LOT_Y + wheelR * 0.55, LOT_Y + wheelR * 1.45, 0.09, -wheelR * 0.45, wheelR * 0.45, rimCol);
    }
  }
}

/** Add a clipped perimeter curb around a parking lot, leaving open gaps wherever a road or walkway enters. */
function addClippedLotCurb(
  acc: Accum,
  ring: Vec2[],
  lotId: string,
  pavement: PavementIndex,
  col: THREE.Color,
): void {
  const topCol = col.clone().multiplyScalar(1.07);
  const curbW = 0.22;
  const curbH = 0.12;
  const n = ring.length;

  for (let i = 0; i < n; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % n];
    const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
    if (len < 0.4) continue;
    const tE = dx / len, tN = dy / len;
    const outE = tN, outN = -tE; // outward normal of CCW lot ring
    const steps = Math.max(1, Math.ceil(len / 1.2));
    const stepLen = len / steps;

    let runStart = -1;
    const flush = (runEnd: number) => {
      if (runStart < 0) return;
      const d0 = runStart * stepLen, d1 = runEnd * stepLen;
      if (d1 - d0 >= 0.4) {
        const dm = (d0 + d1) * 0.5;
        acc.wallBox(x1 + tE * dm, y1 + tN * dm, tE, tN, 0, curbH, (d1 - d0) * 0.5, 0, curbW, col, topCol);
      }
      runStart = -1;
    };

    for (let k = 0; k < steps; k++) {
      const dm = (k + 0.5) * stepLen;
      const cx = x1 + tE * dm + outE * (curbW * 0.5);
      const cn = y1 + tN * dm + outN * (curbW * 0.5);
      const blocked =
        pavement.inParking(cx, cn, lotId) ||
        pavement.inPath(cx, cn, isAnyRoad, 0.55) ||
        pavement.inPath(cx, cn, isWalkway, 0.20);
      if (blocked) flush(k);
      else if (runStart < 0) runStart = k;
    }
    flush(steps);
  }
}

/**
 * Render all UWP parking lots at Priority 1 (`parking lot > main road > small road`):
 * curbed gray asphalt pads, razor-straight parallel stall lines aligned to each lot's primary axis,
 * concrete wheel stops, accessible blue bays, and stylized low-poly parked cars.
 */
function buildUWPParking(
  uwpLots: ParkingLot[],
  nearBuildings: Building[],
  nearRoads: Path[],
  pavement: PavementIndex,
  buckets: UWPBuckets,
): void {
  const rand = rng(202505);
  const LOT_Y = 0.055;
  const asphaltCol = new THREE.Color(0x65686d);
  const curbCol = new THREE.Color(0xcfcbc2);
  const yellowLine = new THREE.Color(0xe5c349);
  const whiteLine = new THREE.Color(0xeeece4);
  const blueBay = new THREE.Color(0x2f74c0);
  const stopCol = new THREE.Color(0xd0ccc3);

  const carPalette = [
    new THREE.Color(0x32373e),
    new THREE.Color(0x4b5868),
    new THREE.Color(0xd5d8dc),
    new THREE.Color(0xedece6),
    new THREE.Color(0x1f2226),
    new THREE.Color(0x8e2d2c),
    new THREE.Color(0x2d4a6e),
    new THREE.Color(0x3f5745),
    new THREE.Color(0xa69b88),
  ];
  const carStyles: ("sedan" | "hatch" | "suv")[] = ["suv", "sedan", "hatch", "suv", "sedan"];

  for (let li = 0; li < uwpLots.length; li++) {
    const lot = uwpLots[li];
    const ring = lot.footprint;
    const holes = lot.holes ?? [];

    // 1. Priority-1 asphalt pad + clipped perimeter curb (open at driveway/road entries!)
    addFlatCap(buckets.asphalt, ring, LOT_Y, asphaltCol, holes);
    addClippedLotCurb(buckets.trim, ring, lot.id, pavement, curbCol);

    const stripeCol = li % 3 === 0 ? whiteLine : yellowLine;

    // Track accepted stalls across this lot so opposing or corner edges NEVER cross or double-stripe!
    const placedStalls: { x: number; y: number; inE: number; inN: number }[] = [];
    const parkedCars: Vec2[] = [];

    // Sort edges longest-first so primary parking rows always take priority over short end edges
    const edges = ring
      .map((p1, i) => {
        const p2 = ring[(i + 1) % ring.length];
        const dx = p2[0] - p1[0], dy = p2[1] - p1[1], len = Math.hypot(dx, dy);
        return { x1: p1[0], y1: p1[1], dx, dy, len };
      })
      .filter((e) => e.len >= 6.5)
      .sort((a, b) => b.len - a.len);

    for (const edge of edges) {
      // Use each straight edge's OWN exact unit tangent & inward normal so EVERY stall is 100% perpendicular (90°)
      // to its own curb—including curved/multi-segment lots like Wilmot Court North!
      const tE = edge.dx / edge.len, tN = edge.dy / edge.len;
      const inE = -tN, inN = tE; // CCW left normal = inward into the parking lot

      // Skip open road-facing driveway edges (cars drive in/out across these; stalls go on curbed sides!)
      const edgeMidE = edge.x1 + edge.dx * 0.5, edgeMidN = edge.y1 + edge.dy * 0.5;
      if (pavement.inPath(edgeMidE, edgeMidN, isAnyRoad, 0.9)) continue;

      const stallW = 2.65;
      const stallD = 4.75;
      const count = Math.floor((edge.len - 2.0) / stallW);
      if (count < 2) continue;

      const startOff = (edge.len - count * stallW) * 0.5;
      const validIndices: number[] = [];

      const insideLot = (px: number, py: number) =>
        pointInRing(px, py, ring) && !holes.some((h) => pointInRing(px, py, h));

      /** Strict clearance check so no stall stripe (yellow or white) ever touches grass, sidewalks, roads, or buildings. */
      const lineClear = (baseE: number, baseN: number): boolean => {
        for (const d of [0.30, 1.65, 3.1, stallD - 0.12]) {
          const px = baseE + d * inE, py = baseN + d * inN;
          if (!insideLot(px, py)) return false;
          if (pavement.inPath(px, py, isWalkway, 0.25)) return false;
          if (pavement.inPath(px, py, isAnyRoad, 0.15)) return false;
          if (nearBuildings.some((b) => pointInRing(px, py, b.footprint) || distToRing(px, py, b.footprint) < 0.6)) return false;
        }
        return true;
      };

      for (let k = 0; k < count; k++) {
        const sLeft = startOff + k * stallW;
        const sCenter = sLeft + stallW * 0.5;
        const sRight = sLeft + stallW;
        const baseE = edge.x1 + sCenter * tE;
        const baseN = edge.y1 + sCenter * tN;
        const cE = baseE + (stallD * 0.52) * inE;
        const cN = baseN + (stallD * 0.52) * inN;

        // Verify ALL 4 corners of the stall + both boundary lines sit strictly inside the lot and clear of everything else
        const hw = stallW * 0.48;
        const corners: Vec2[] = [
          [baseE - hw * tE + 0.30 * inE, baseN - hw * tN + 0.30 * inN],
          [baseE + hw * tE + 0.30 * inE, baseN + hw * tN + 0.30 * inN],
          [baseE - hw * tE + (stallD - 0.05) * inE, baseN - hw * tN + (stallD - 0.05) * inN],
          [baseE + hw * tE + (stallD - 0.05) * inE, baseN + hw * tN + (stallD - 0.05) * inN],
        ];
        if (!corners.every(([qx, qy]) => insideLot(qx, qy))) continue;
        if (!lineClear(edge.x1 + sLeft * tE, edge.y1 + sLeft * tN)) continue;
        if (!lineClear(edge.x1 + sRight * tE, edge.y1 + sRight * tN)) continue;

        // Keep stalls clear of buildings, sidewalks, & main/service drive aisles
        if (pavement.inPath(cE, cN, isWalkway, 1.0)) continue;
        if (nearBuildings.some((b) => pointInRing(cE, cN, b.footprint) || distToRing(cE, cN, b.footprint) < 1.6)) continue;
        if (nearRoads.some((r) => (r.kind === "arterial" || r.kind === "road") && distToPolyline(cE, cN, r.points) < 6.4)) continue;
        if (nearRoads.some((r) => r.kind === "service" && distToPolyline(cE, cN, r.points) < 3.4)) continue;

        // Strictly prevent overlapping stalls from opposing or angled edges
        const overlapsExisting = placedStalls.some((st) => {
          const d = Math.hypot(st.x - cE, st.y - cN);
          const sameDir = st.inE * inE + st.inN * inN > 0.85;
          return d < (sameDir ? 2.45 : 5.5);
        });
        if (overlapsExisting) continue;

        placedStalls.push({ x: cE, y: cN, inE, inN });
        validIndices.push(k);
      }

      if (validIndices.length === 0) continue;
      const validSet = new Set(validIndices);

      // Draw ONE crisp single divider line on each valid stall boundary + wheel stop + optional car
      for (const k of validIndices) {
        const sLeft = startOff + k * stallW;
        const sCenter = sLeft + stallW * 0.5;
        const sRight = sLeft + stallW;

        buckets.paint.wallBox(
          edge.x1 + sLeft * tE, edge.y1 + sLeft * tN,
          tE, tN,
          LOT_Y + 0.004, LOT_Y + 0.009,
          0.055,
          -stallD, -0.25,
          stripeCol,
        );
        if (!validSet.has(k + 1)) {
          buckets.paint.wallBox(
            edge.x1 + sRight * tE, edge.y1 + sRight * tN,
            tE, tN,
            LOT_Y + 0.004, LOT_Y + 0.009,
            0.055,
            -stallD, -0.25,
            stripeCol,
          );
        }

        // Low concrete wheel stop parallel to the curb
        buckets.trim.wallBox(
          edge.x1 + sCenter * tE, edge.y1 + sCenter * tN,
          tE, tN,
          LOT_Y, LOT_Y + 0.11,
          0.85,
          -0.95, -0.75,
          stopCol,
        );

        // Occasional blue accessible stall marker
        if (k === validIndices[0] && li % 3 === 1) {
          buckets.paint.wallBox(
            edge.x1 + sCenter * tE, edge.y1 + sCenter * tN,
            tE, tN,
            LOT_Y + 0.003, LOT_Y + 0.008,
            0.72,
            -3.0, -1.55,
            blueBay,
          );
        }

        // Park a stylized low-poly car in ~26% of valid stalls
        const cE = edge.x1 + sCenter * tE + (stallD * 0.54) * inE;
        const cN = edge.y1 + sCenter * tN + (stallD * 0.54) * inN;
        if (rand() < 0.26 && parkedCars.every(([pe, pn]) => Math.hypot(pe - cE, pn - cN) > 3.1)) {
          parkedCars.push([cE, cN]);
          const backedIn = rand() < 0.42;
          const fE = backedIn ? inE : -inE;
          const fN = backedIn ? inN : -inN;
          const col = carPalette[Math.floor(rand() * carPalette.length)];
          const style = carStyles[Math.floor(rand() * carStyles.length)];
          addParkedCar(buckets, cE, cN, fE, fN, style, col);
        }
      }
    }
  }
}

// ---------- 6. UWP Courtyards: Trees, Lamp Posts, Benches ----------

function buildUWPProps(
  uwpBuildings: Building[],
  nearBuildings: Building[],
  nearPaths: Path[],
  uwpLots: ParkingLot[],
  buckets: UWPBuckets,
): void {
  const rand = rng(772026);

  const isClear = (e: number, n: number, bldgClear: number, pathClear: number, lotClear = 2.0): boolean => {
    for (const b of nearBuildings) {
      if (pointInRing(e, n, b.footprint) || distToRing(e, n, b.footprint) < bldgClear) return false;
    }
    for (const lot of uwpLots) {
      if (pointInRing(e, n, lot.footprint) || distToRing(e, n, lot.footprint) < lotClear) return false;
    }
    for (const p of nearPaths) {
      const clear = p.kind === "arterial" ? pathClear + 6.8 : p.kind === "road" ? pathClear + 4.5 : p.kind === "service" ? pathClear + 3.0 : pathClear;
      if (distToPolyline(e, n, p.points) < clear) return false;
    }
    return true;
  };

  const trunkCol = new THREE.Color(0x634b38);
  const foliagePalette = [
    new THREE.Color(0x4b773c),
    new THREE.Color(0x5a8644),
    new THREE.Color(0x3f6b35),
    new THREE.Color(0x6c9049),
    new THREE.Color(0x8a8742),
  ];

  const placedTrees: Vec2[] = [];
  const tryPlaceTree = (e: number, n: number, minTreeSpacing = 8.8): boolean => {
    if (!isClear(e, n, 4.5, 2.5, 2.4)) return false;
    if (placedTrees.some(([te, tn]) => Math.hypot(e - te, n - tn) < minTreeSpacing)) return false;
    placedTrees.push([e, n]);

    const scale = 0.85 + rand() * 0.55;
    const trunkH = 2.6 * scale;
    buckets.trim.prism(e, n, 0, trunkH, 0.22 * scale, 0.14 * scale, 6, trunkCol, false);

    const baseCol = foliagePalette[Math.floor(rand() * foliagePalette.length)];
    const rMain = 2.4 * scale;
    buckets.foliage.canopyBlob(e, trunkH + rMain * 0.85, n, rMain, rMain * 0.82, rMain, baseCol);
    const subCount = 2 + Math.floor(rand() * 2);
    for (let k = 0; k < subCount; k++) {
      const ang = (k / subCount) * Math.PI * 2 + rand() * 0.8;
      const dist = rMain * (0.45 + rand() * 0.25);
      const sr = rMain * (0.58 + rand() * 0.2);
      buckets.foliage.canopyBlob(
        e + Math.cos(ang) * dist,
        trunkH + rMain * (0.55 + rand() * 0.55),
        n + Math.sin(ang) * dist,
        sr, sr * 0.78, sr,
        baseCol.clone().offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.08),
      );
    }
    return true;
  };

  const courtZones: { c: Vec2; radius: number; target: number }[] = [];
  for (const b of uwpBuildings) {
    if (COURT_IDS.has(b.id)) courtZones.push({ c: centroid(b.footprint), radius: 34, target: 11 });
  }
  courtZones.push({ c: [705, 58], radius: 28, target: 12 });
  courtZones.push({ c: [615, -18], radius: 34, target: 9 });
  courtZones.push({ c: [535, -35], radius: 36, target: 9 });

  for (const zone of courtZones) {
    let placed = 0;
    for (let tries = 0; tries < 140 && placed < zone.target; tries++) {
      const ang = rand() * Math.PI * 2;
      const rad = Math.sqrt(rand()) * zone.radius;
      if (tryPlaceTree(zone.c[0] + Math.cos(ang) * rad, zone.c[1] + Math.sin(ang) * rad, 8.5)) placed++;
    }
  }

  // Tall black campus pole lights on cylindrical concrete bases (matches final_step_92.png!) + benches
  const poleCol = new THREE.Color(0x282c31);
  const baseCol = new THREE.Color(0xc9c6be);
  const warmGlow = new THREE.Color(0xfff0be);
  const woodCol = new THREE.Color(0x8e6140);
  const placedLamps: Vec2[] = [];
  const placedBenches: Vec2[] = [];

  // Helper: find closest point on any nearby road so lampposts ALWAYS orient toward the road (falling back to walkway).
  const nearRoadsOnly = nearPaths.filter((p) => isAnyRoad(p.kind));
  const closestRoadDir = (px: number, py: number, fallbackE: number, fallbackN: number): Vec2 => {
    let bestD2 = 24 * 24;
    let aimE = fallbackE, aimN = fallbackN;
    for (const r of nearRoadsOnly) {
      for (let j = 0; j < r.points.length - 1; j++) {
        const [ax, ay] = r.points[j], [bx, by] = r.points[j + 1];
        const rdx = bx - ax, rdy = by - ay, l2 = rdx * rdx + rdy * rdy;
        const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * rdx + (py - ay) * rdy) / l2)) : 0;
        const cx = ax + t * rdx, cy = ay + t * rdy;
        const d2 = (cx - px) * (cx - px) + (cy - py) * (cy - py);
        if (d2 < bestD2) { bestD2 = d2; aimE = cx; aimN = cy; }
      }
    }
    const dx = aimE - px, dy = aimN - py, l = Math.hypot(dx, dy);
    return l > 0.05 ? [dx / l, dy / l] : [1, 0];
  };

  for (const p of nearPaths) {
    if (p.kind !== "footway" && p.kind !== "sidewalk") continue;
    for (let i = 0; i < p.points.length - 1; i++) {
      const [x1, y1] = p.points[i], [x2, y2] = p.points[i + 1];
      const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy);
      if (len < 6) continue;
      const midE = (x1 + x2) * 0.5, midN = (y1 + y2) * 0.5;
      if (midE < UWP_MIN_E + 15 || midE > UWP_MAX_E - 15 || midN < UWP_MIN_N + 15 || midN > UWP_MAX_N - 15) continue;

      const tE = dx / len, tN = dy / len;
      const nE = tN, nN = -tE;
      const side = i % 2 === 0 ? 1 : -1;
      const lx = midE + nE * 2.1 * side, ly = midN + nN * 2.1 * side;

      if (placedLamps.every(([e, n]) => Math.hypot(e - lx, n - ly) > 24) && isClear(lx, ly, 2.2, 1.4, 0.8)) {
        placedLamps.push([lx, ly]);
        // Orient arm directly toward the nearest road (or walkway if deep in a courtyard)
        const [aimE, aimN] = closestRoadDir(lx, ly, midE, midN);
        const ltE = -aimN, ltN = aimE; // wallBox outward normal = (ltN, -ltE) = (aimE, aimN)!
        buckets.trim.prism(lx, ly, 0, 0.72, 0.24, 0.22, 8, baseCol, true);
        buckets.trim.prism(lx, ly, 0.72, 4.6, 0.085, 0.065, 6, poleCol, false);
        buckets.trim.wallBox(lx, ly, ltE, ltN, 4.48, 4.62, 0.14, 0, 0.72, poleCol);
        buckets.glow.wallBox(lx, ly, ltE, ltN, 4.44, 4.50, 0.12, 0.36, 0.68, warmGlow);
      }

      if (p.kind === "footway") {
        const bx = midE - nE * 2.2 * side, by = midN - nN * 2.2 * side;
        if (placedBenches.every(([e, n]) => Math.hypot(e - bx, n - by) > 32) && isClear(bx, by, 2.4, 1.5, 1.8)) {
          placedBenches.push([bx, by]);
          buckets.trim.wallBox(bx, by, tE, tN, 0.42, 0.50, 0.85, -0.24, 0.24, woodCol);
          buckets.trim.wallBox(bx, by, tE, tN, 0.54, 0.86, 0.85, -0.24 * side - 0.04, -0.24 * side + 0.04, woodCol);
          for (const s of [-0.68, 0.68]) {
            buckets.trim.wallBox(bx + s * tE, by + s * tN, tE, tN, 0, 0.44, 0.06, -0.22, 0.22, poleCol);
          }
        }
      }
    }
  }
}

// ---------- Subtle procedural materials ----------

function createSubtleBrickTexture(aniso: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const rand = rng(1970);

  g.fillStyle = "#cbc3b8";
  g.fillRect(0, 0, S, S);
  const rows = 24, cols = 8;
  const bh = S / rows, bw = S / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (bw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const v = Math.round(234 + (rand() - 0.5) * 28);
      g.fillStyle = `rgb(${v},${v - 4},${v - 8})`;
      g.fillRect(col * bw + off + 1.2, r * bh + 1.2, bw - 2.4, bh - 2.4);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(aniso, 8);
  return tex;
}

/** Vertical ribbed metal/composite siding texture (exact match to UWP Courts & Beck/Eby spandrels). */
function createVerticalRibbedSidingTexture(aniso: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#efefef";
  g.fillRect(0, 0, S, S);

  const rib = 12;
  for (let x = 0; x < S; x += rib) {
    g.fillStyle = "rgba(255,255,255,0.22)";
    g.fillRect(x, 0, 3, S);
    g.fillStyle = "rgba(65,58,48,0.16)";
    g.fillRect(x + 5, 0, 3, S);
  }
  // Subtle horizontal panel seam
  g.fillStyle = "rgba(65,58,48,0.12)";
  g.fillRect(0, 0, S, 2);
  g.fillRect(0, S / 2, S, 2);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(aniso, 8);
  return tex;
}

function createSubtlePanelTexture(aniso: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const rand = rng(2017);

  g.fillStyle = "#ececec";
  g.fillRect(0, 0, S, S);
  const step = 64;
  for (let y = 0; y < S; y += step) {
    for (let x = 0; x < S; x += step) {
      const v = Math.round(242 + (rand() - 0.5) * 12);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x + 1, y + 1, step - 2, step - 2);
      g.strokeStyle = "rgba(75, 80, 86, 0.20)";
      g.lineWidth = 2;
      g.strokeRect(x + 1, y + 1, step - 2, step - 2);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(aniso, 8);
  return tex;
}

function createGlassSheenTexture(aniso: number): THREE.CanvasTexture {
  const S = 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, S);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(1, "#a6bccf");
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  g.fillStyle = "rgba(255, 255, 255, 0.26)";
  g.beginPath();
  g.moveTo(-20, S * 0.78);
  g.lineTo(S * 0.85, -10);
  g.lineTo(S * 1.15, -10);
  g.lineTo(10, S * 1.02);
  g.closePath();
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(aniso, 8);
  return tex;
}

// ---------- Entry point ----------

export function buildUWPLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  maxAnisotropy = 8,
): { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string> } {
  const wantedIds = new Set<string>(Object.values(UWP_IDS));
  const byId = new Map<string, Building>();
  for (const b of world.buildings) {
    if (wantedIds.has(b.id)) byId.set(b.id, b);
  }

  const nearBuildings = world.buildings.filter((b) => {
    const [cx, cy] = centroid(b.footprint);
    return cx >= UWP_MIN_E - 60 && cx <= UWP_MAX_E + 60 && cy >= UWP_MIN_N - 60 && cy <= UWP_MAX_N + 60;
  });
  const nearPaths = world.paths.filter((p) =>
    p.points.some(([x, y]) => x >= UWP_MIN_E - 30 && x <= UWP_MAX_E + 30 && y >= UWP_MIN_N - 30 && y <= UWP_MAX_N + 30),
  );
  const nearFootways = nearPaths.filter((p) => p.kind === "footway" || p.kind === "sidewalk");
  const uwpEntrances = (world.entrances ?? []).filter(
    (e) => e.pos[0] >= UWP_MIN_E && e.pos[0] <= UWP_MAX_E && e.pos[1] >= UWP_MIN_N && e.pos[1] <= UWP_MAX_N,
  );
  const uwpLots = parking.filter((lot) => {
    const [cx, cy] = centroid(lot.footprint);
    return cx >= UWP_MIN_E && cx <= UWP_MAX_E && cy >= UWP_MIN_N && cy <= UWP_MAX_N;
  });

  const buckets: UWPBuckets = {
    brick: new Accum(),
    siding: new Accum(),
    panel: new Accum(),
    trim: new Accum(),
    glass: new Accum(),
    roof: new Accum(),
    asphalt: new Accum(),
    paint: new Accum(),
    car: new Accum(),
    foliage: new Accum(),
    glow: new Accum(),
  };

  const cmh = byId.get(UWP_IDS.cmh);
  if (cmh) buildCMH(cmh, uwpEntrances, buckets);

  const eby = byId.get(UWP_IDS.eby);
  if (eby) buildTowerHall(eby, [[625, 30], [580, 15]], buckets);

  const beck = byId.get(UWP_IDS.beck);
  if (beck) buildTowerHall(beck, [[690, 5], [645, 25]], buckets);

  const commons = byId.get(UWP_IDS.grandCommons);
  if (commons) buildGrandCommons(commons, buckets);

  for (const id of [UWP_IDS.wilmot, UWP_IDS.wellesley, UWP_IDS.waterloo, UWP_IDS.woolwich]) {
    const court = byId.get(id);
    if (court) buildUWPCourt(court, uwpEntrances, nearFootways, buckets);
  }

  buildUWPParking(uwpLots, nearBuildings, nearPaths, pavement, buckets);
  buildUWPProps([...byId.values()], nearBuildings, nearPaths, uwpLots, buckets);

  const group = new THREE.Group();
  group.name = "uwp-dorms-district";

  const mats: Record<keyof UWPBuckets, THREE.Material> = {
    brick: new THREE.MeshStandardMaterial({
      map: createSubtleBrickTexture(maxAnisotropy),
      roughness: 0.92,
      vertexColors: true,
    }),
    siding: new THREE.MeshStandardMaterial({
      map: createVerticalRibbedSidingTexture(maxAnisotropy),
      roughness: 0.85,
      metalness: 0.05,
      vertexColors: true,
    }),
    panel: new THREE.MeshStandardMaterial({
      map: createSubtlePanelTexture(maxAnisotropy),
      roughness: 0.82,
      metalness: 0.08,
      vertexColors: true,
    }),
    trim: new THREE.MeshStandardMaterial({
      roughness: 0.86,
      metalness: 0.05,
      vertexColors: true,
    }),
    glass: new THREE.MeshStandardMaterial({
      map: createGlassSheenTexture(maxAnisotropy),
      roughness: 0.24,
      metalness: 0.26,
      vertexColors: true,
    }),
    roof: new THREE.MeshStandardMaterial({
      roughness: 0.95,
      vertexColors: true,
    }),
    asphalt: new THREE.MeshStandardMaterial({
      roughness: 0.96,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    paint: new THREE.MeshStandardMaterial({
      roughness: 0.84,
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    }),
    car: new THREE.MeshStandardMaterial({
      roughness: 0.34,
      metalness: 0.28,
      vertexColors: true,
    }),
    foliage: new THREE.MeshStandardMaterial({
      roughness: 0.9,
      flatShading: true,
      vertexColors: true,
    }),
    glow: new THREE.MeshStandardMaterial({
      emissive: new THREE.Color(0xffe6a8),
      emissiveIntensity: 0.75,
      roughness: 0.4,
      vertexColors: true,
    }),
  };

  for (const key of Object.keys(buckets) as (keyof UWPBuckets)[]) {
    const geo = buckets[key].toGeometry();
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, mats[key]);
    mesh.name = `uwp-${key}`;
    mesh.castShadow = key !== "glow" && key !== "asphalt" && key !== "paint";
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  return {
    group,
    handledIds: new Set(byId.keys()),
    handledParkingIds: new Set(uwpLots.map((l) => l.id)),
  };
}
