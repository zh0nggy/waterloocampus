import { diningDoors, diningFront } from "../a02Access";
import { addLotSurface } from "./lotSurface";
import * as THREE from "three";
import type { Building, ParkingLot, Path, Vec2, WorldData } from "@wc/shared";
import { isAnyRoad, isWalkway, MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import { Terrain } from "../terrain";

// University Shops Plaza (170 University Ave W) + 158 University Ave W corner strip OSM building IDs
const PLAZA_IDS = {
  // SW Wing (9-part retail strip along ION LRT / Ring Road) + SE utility/retail annex
  swWing: "w1389151534",
  swAnnex: "w1285660152",
  // West standalone pad (Lobster Burger Bar / former Patio Bar)
  westPad: "w39606053",
  // West-Center 5-part strip (iPotato, Lazeez, Williams Fresh Cafe)
  westCenter: "w1389151535",
  // North 11-unit contiguous retail strip (Mom's Pan Fried Bun -> Fantastic Wok!)
  northStrip: [
    "w39606038", // Mom's Pan Fried Bun
    "w39606039", // Phoenix Cannabis
    "w39606047", // Baba Chicken Grill
    "w39606049", // University Convenience
    "w39606036", // Fresh Burrito
    "w39606042", // Slap Burger
    "w39606041", // Dine Stination
    "w39606043", // Yunshang Rice Noodle
    "w1285259162", // Yang's Braised Chicken Rice
    "w1285259163", // The Friendly Vapour
    "w39606050", // Fantastic Wok!
  ],
  // Standalone NE pub (Molly Bloom's Irish Pub)
  mollys: "w39606016",
  // Center Spine (13-part strip + Souper Hot Pot facing Phillip St)
  centerSpine: "w1538000962",
  souperHotPot: "w39606011",
  // SE Wing (Aunty's Kitchen, Shawerma Plus, Rooster's / modern gray University Ave frontage)
  auntys: "w39606010",
  shawerma: "w520926519",
  roosters: "w39606008",
  // 158 University Ave W corner strip (Tikka Grill, University Vision Centre, Popeye's Supplements)
  corner158West: "w39606003",
  corner158Mid: "w39606004",
  corner158East: "w39606007",
} as const;

const PLAZA_PARKING_IDS = new Set<string>([
  "w194640137", // Main wrap-around University Shops Plaza parking lot
  "w39606000",  // 158 University Ave W rear lot facing Phillip St
  "w1285232019", // Small side lot west of West Pad
]);

// Bounding box of University Shops Plaza district (local campus metres)
const PLAZA_MIN_E = 262, PLAZA_MAX_E = 532, PLAZA_MIN_N = 96, PLAZA_MAX_N = 294;

type TreeKind = "pine" | "spruce" | "columnar" | "broad" | "young";

/**
 * Street-View-surveyed real tree positions inside & bordering University Shops Plaza.
 * Located by ray-casting trunk bases from 640x640 / 90deg Street View panos onto the LiDAR terrain
 * (hits within ~40 m only; Overpass returned 0 OSM natural=tree nodes in this bbox).
 */
const PLAZA_TREES: { e: number; n: number; kind: TreeKind; h: number; note: string }[] = [
  // Center Spine north mulch bed spruces & broadleaf (pano waRQrbj_ij7N8lu-wIFyFw & KwooYJZhi8bDezwgLjXgSw, 2023-08)
  { e: 458.3, n: 236.9, kind: "spruce", h: 11.5, note: "waRQrbj_ij7N8lu-wIFyFw 2023-08" },
  { e: 452.8, n: 235.9, kind: "spruce", h: 10.8, note: "waRQrbj_ij7N8lu-wIFyFw 2023-08" },
  { e: 434.0, n: 219.1, kind: "broad",  h: 9.5,  note: "waRQrbj_ij7N8lu-wIFyFw 2023-08" },
  { e: 423.7, n: 217.6, kind: "spruce", h: 12.5, note: "waRQrbj_ij7N8lu-wIFyFw 2023-08" },
  { e: 407.8, n: 215.4, kind: "spruce", h: 6.2,  note: "KwooYJZhi8bDezwgLjXgSw 2023-08" },
  { e: 397.1, n: 209.4, kind: "spruce", h: 11.5, note: "KwooYJZhi8bDezwgLjXgSw 2023-08" },
  { e: 387.5, n: 202.3, kind: "spruce", h: 11.0, note: "KwooYJZhi8bDezwgLjXgSw 2023-08" },
  // Central walkway landscaped island (pano JbcQSO32rca33Hk67md0Yg, 2023-08)
  { e: 382.9, n: 191.3, kind: "pine",   h: 10.8, note: "JbcQSO32rca33Hk67md0Yg 2023-08" },
  { e: 390.0, n: 174.8, kind: "broad",  h: 9.8,  note: "JbcQSO32rca33Hk67md0Yg 2023-08" },
  { e: 396.0, n: 171.7, kind: "pine",   h: 10.2, note: "JbcQSO32rca33Hk67md0Yg 2023-08" },
  { e: 388.7, n: 163.2, kind: "broad",  h: 11.2, note: "JbcQSO32rca33Hk67md0Yg 2023-08" },
  // Williams Fresh Cafe NE corner patio island (pano 97w0Wmcq0mjs-azSjOd_kA, 2023-08)
  { e: 355.6, n: 227.9, kind: "broad",  h: 7.2,  note: "97w0Wmcq0mjs-azSjOd_kA 2023-08" },
  // Molly Bloom's NE corner & patio edge (pano 6L69_pDcqU3lF6zoaeSX5w, 2023-08)
  { e: 463.3, n: 289.9, kind: "broad",  h: 9.5,  note: "6L69_pDcqU3lF6zoaeSX5w 2023-08" },
  { e: 454.2, n: 276.6, kind: "young",  h: 6.0,  note: "6L69_pDcqU3lF6zoaeSX5w 2023-08" },
  // Between Rooster's SE Wing and 158 University Ave W (pano 0fWK2sCsHA8ckf1dR28yhQ, 2025-05)
  { e: 489.1, n: 180.5, kind: "broad",  h: 10.8, note: "0fWK2sCsHA8ckf1dR28yhQ 2025-05" },
  // Shade tree on west plaza verge beside Rooster's patio (matching Hanzpo Image 6)
  { e: 462.5, n: 151.0, kind: "broad",  h: 9.8,  note: "Hanzpo Rooster's west shade tree" },
  // Shade tree beside Popeye's rear lot (matching Hanzpo Image 1)
  { e: 493.0, n: 212.5, kind: "broad",  h: 8.8,  note: "Hanzpo 158 Univ Ave north tree" },
  // Two tall spruces flanking the SW corner near University Ave W & Ring Road (pano FmnyR45OeFo052aS4xJcOg, 2025-05)
  { e: 382.5, n: 98.5,  kind: "spruce", h: 13.5, note: "FmnyR45OeFo052aS4xJcOg 2025-05" },
  { e: 390.5, n: 102.0, kind: "spruce", h: 12.2, note: "FmnyR45OeFo052aS4xJcOg 2025-05" },
];

/**
 * Street-View-confirmed low shrub / mulch planter clumps around plaza islands & edges.
 * - Phillip St entrance island hedge (pano 6L69_pDcqU3lF6zoaeSX5w, 2023-08)
 * - Central walkway island shrubs (pano JbcQSO32rca33Hk67md0Yg, 2023-08)
 * - University Ave W front lawn shrubs (pano FmnyR45OeFo052aS4xJcOg & 8PZS4z_OwluR8rCBGpkgnQ, 2025-05)
 * - SE Wing / 158 Univ Ave buffer shrubs (pano L4IrEbGtN3Ddhf1fOq1QRQ, 2018-10)
 */
const PLAZA_SHRUBS: { e: number; n: number; r: number; h: number }[] = [
  // Phillip St entrance island hedge (NE of Souper Hot Pot)
  { e: 477.5, n: 251.5, r: 1.6, h: 1.2 },
  { e: 479.8, n: 247.5, r: 1.7, h: 1.2 },
  { e: 482.0, n: 243.5, r: 1.5, h: 1.1 },
  // Molly Bloom's patio corner shrubs (kept well west of Phillip St asphalt bike path p=924)
  { e: 465.5, n: 267.0, r: 1.1, h: 0.9 },
  { e: 469.5, n: 274.5, r: 0.9, h: 0.8 },
  { e: 468.5, n: 279.0, r: 0.9, h: 0.8 },
  // Central walkway island shrubs
  { e: 382.0, n: 179.0, r: 1.8, h: 1.4 },
  { e: 386.5, n: 171.5, r: 1.9, h: 1.2 },
  { e: 392.0, n: 165.0, r: 1.5, h: 1.1 },
  // University Ave W frontage islands
  { e: 424.5, n: 118.0, r: 1.6, h: 1.1 },
  { e: 446.0, n: 132.0, r: 1.5, h: 1.1 },
  { e: 460.0, n: 141.5, r: 1.6, h: 1.0 },
  // Buffer between SE Wing east back wall and 158 Univ Ave parking lot
  { e: 486.0, n: 185.0, r: 1.5, h: 1.4 },
  { e: 481.5, n: 192.5, r: 1.4, h: 1.3 },
  { e: 477.5, n: 199.0, r: 1.4, h: 1.2 },
  // Williams Fresh Cafe patio border shrubs
  { e: 360.5, n: 215.5, r: 1.3, h: 1.0 },
  { e: 357.5, n: 221.0, r: 1.2, h: 0.95 },
];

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
  yOffset = 0;

  v(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    u: number, v: number,
    r: number, g: number, b: number,
  ): void {
    this.pos.push(x, y + this.yOffset, z);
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

  /** Emit a quad guaranteed to face upward (`ny >= 0`) regardless of horizontal tangent/normal handedness. */
  upQuad(
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    col: THREE.Color,
    uSpan = 1,
    vSpan = 1,
  ): void {
    const abx = b[0] - a[0], abz = b[2] - a[2];
    const acx = c[0] - a[0], acz = c[2] - a[2];
    const ny = abz * acx - abx * acz;
    if (ny >= 0) {
      this.quad(a, b, c, d, col, uSpan, vSpan);
    } else {
      this.quad(a, d, c, b, col, uSpan, vSpan);
    }
  }

  /**
   * 3D box aligned to horizontal tangent `(tE, tN)` and outward normal `(nE, nN) = (tN, -tE)`.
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

interface PlazaMeshes {
  brick: Accum;    // Vertical-grooved brown-red brick & terracotta rear masonry
  siding: Accum;   // Horizontal clapboard fascia siding (beige-tan, charcoal, taupe, white)
  panel: Accum;    // Smooth cream stucco (158 Univ Ave), corrugated metal (Rooster's S), stone base
  trim: Accum;     // Columns, dark storefront mullions, concrete aprons, curbs, wood fences, HVAC
  glass: Accum;    // Dark reflective storefront glass & entrance doors
  roof: Accum;     // Brown asphalt shingles & dark flat roof membranes
  asphalt: Accum;  // Parking lot asphalt
  paint: Accum;    // Yellow stall divider stripes & accessible blue bays
  car: Accum;      // Parked cars
  foliage: Accum;  // Surveyed trees & low planter shrubs
  glow: Accum;     // Warm lamppost lamps & headlights
}

interface PlazaBuckets extends PlazaMeshes {
  concretePads: Vec2[][];
}

function setBucketsYOffset(buckets: PlazaBuckets, yOffset: number): void {
  for (const batch of Object.values(buckets)) {
    if (batch instanceof Accum) batch.yOffset = yOffset;
  }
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

function pointInRing(x: number, y: number, ring: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distSqToRing(x: number, y: number, ring: Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    const ax = a[0], ay = a[1];
    const dx = b[0] - ax, dy = b[1] - ay, len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / len2 : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const ex = x - (ax + t * dx), ey = y - (ay + t * dy);
    const d2 = ex * ex + ey * ey;
    if (d2 < best) best = d2;
  }
  return best;
}

function distToRing(x: number, y: number, ring: Vec2[]): number {
  return Math.sqrt(distSqToRing(x, y, ring));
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

function ringArea(ring: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    a += x1 * y2 - x2 * y1;
  }
  return a * 0.5;
}

function ensureCCW(ring: Vec2[]): Vec2[] {
  return ringArea(ring) >= 0 ? ring : [...ring].reverse();
}

function ringTerrainStats(ring: Vec2[], terrain: Terrain): { minY: number; maxY: number; medianY: number } {
  if (terrain.isFlat) return { minY: 0, maxY: 0, medianY: 0 };
  const ys: number[] = [];
  for (let i = 0; i < ring.length; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % ring.length];
    ys.push(terrain.heightAt(x1, y1));
    ys.push(terrain.heightAt((x1 + x2) * 0.5, (y1 + y2) * 0.5));
  }
  const [cx, cy] = centroid(ring);
  ys.push(terrain.heightAt(cx, cy));
  ys.sort((a, b) => a - b);
  return { minY: ys[0], maxY: ys[ys.length - 1], medianY: ys[Math.floor(ys.length * 0.5)] };
}

/** Sample the minimum terrain height across a doorway threshold (local offset from building datumY). */
function sampleDoorGroundY(
  e: number, n: number, tE: number, tN: number, halfW: number,
  terrain: Terrain, datumY: number,
): number {
  if (terrain.isFlat) return 0;
  const nE = tN, nN = -tE;
  let minY = Infinity;
  for (const s of [-halfW, 0, halfW]) {
    for (const d of [0.05, 0.55]) {
      const y = terrain.heightAt(e + s * tE + d * nE, n + s * tN + d * nN) - datumY;
      if (y < minY) minY = y;
    }
  }
  return Math.max(-2.2, Math.min(0.6, minY));
}

// ---------- Shared 3D architectural primitives ----------

function addSolidWalls(
  acc: Accum,
  ring: Vec2[],
  y0: number,
  y1: number,
  col: THREE.Color,
  tileSize = 4.0,
  groundAO = true,
): void {
  const botAO = groundAO ? 0.88 : 0.96;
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
      [a[0] / 4, a[1] / 4],
      [b[0] / 4, b[1] / 4],
      [c[0] / 4, c[1] / 4],
    );
  }
}

/**
 * Add a clean low-pitched hipped/mansard shingled roof over any CCW footprint ring:
 * slopes inward on exterior edges from `eaveY` up to an inset deck at `ridgeY`.
 * Edges where `isPartyEdge` returns true stay flush (zero inset/overhang) so contiguous
 * strip-mall units join into ONE seamless continuous roofline!
 */
function addMansardHipRoof(
  acc: Accum,
  ring: Vec2[],
  eaveY: number,
  ridgeY: number,
  overhang: number,
  inset: number,
  shingleCol: THREE.Color,
  deckCol: THREE.Color,
  isPartyEdge?: (x1: number, y1: number, x2: number, y2: number) => boolean,
): void {
  const n = ring.length;
  // Clamp inset so narrow buildings don't self-intersect
  let minSpan = Infinity;
  const [cx, cy] = centroid(ring);
  for (let i = 0; i < n; i++) {
    const d = distToPolyline(cx, cy, [ring[i], ring[(i + 1) % n]]);
    if (d < minSpan) minSpan = d;
  }
  const safeInset = Math.min(inset, Math.max(0.5, minSpan * 0.72));

  // Compute per-edge outward offset (overhang) and inward offset (inset), 0 on shared party walls!
  const edgeOv = new Array<number>(n);
  const edgeIn = new Array<number>(n);
  for (let i = 0; i < n; i++) {
    const [x1, y1] = ring[i], [x2, y2] = ring[(i + 1) % n];
    const party = isPartyEdge ? isPartyEdge(x1, y1, x2, y2) : false;
    edgeOv[i] = party ? 0 : overhang;
    edgeIn[i] = party ? 0 : safeInset;
  }

  // Offset each vertex by intersecting its two adjacent shifted edge lines
  const shiftRing = (dists: number[]): Vec2[] => {
    const out: Vec2[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const pi = (i - 1 + n) % n;
      const a0 = ring[pi], a1 = ring[i];
      const b0 = ring[i], b1 = ring[(i + 1) % n];
      const d1x = a1[0] - a0[0], d1y = a1[1] - a0[1], l1 = Math.hypot(d1x, d1y);
      const d2x = b1[0] - b0[0], d2y = b1[1] - b0[1], l2 = Math.hypot(d2x, d2y);
      if (l1 < 1e-4 || l2 < 1e-4) { out[i] = [a1[0], a1[1]]; continue; }
      const n1x = d1y / l1, n1y = -d1x / l1;
      const n2x = d2y / l2, n2y = -d2x / l2;
      const p1x = a1[0] + n1x * dists[pi], p1y = a1[1] + n1y * dists[pi];
      const p2x = b0[0] + n2x * dists[i],  p2y = b0[1] + n2y * dists[i];
      const u1x = d1x / l1, u1y = d1y / l1;
      const u2x = d2x / l2, u2y = d2y / l2;
      const det = u1x * u2y - u1y * u2x;
      if (Math.abs(det) < 0.15) {
        const avgD = (dists[pi] + dists[i]) * 0.5;
        out[i] = [a1[0] + n2x * avgD, a1[1] + n2y * avgD];
      } else {
        const t = ((p2x - p1x) * u2y - (p2y - p1y) * u2x) / det;
        const clampedT = Math.max(-6, Math.min(6, t));
        out[i] = [p1x + u1x * clampedT, p1y + u1y * clampedT];
      }
    }
    return out;
  };

  const outer = shiftRing(edgeOv);
  const inner = shiftRing(edgeIn.map((d) => -d));

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (edgeIn[i] === 0 && edgeOv[i] === 0) continue; // Shared party wall — no interior slope!
    const o0 = outer[i], o1 = outer[j];
    const i0 = inner[i], i1 = inner[j];
    const len = Math.hypot(o1[0] - o0[0], o1[1] - o0[1]);
    if (len < 0.08) continue;
    const slope = Math.hypot(edgeIn[i] + edgeOv[i], ridgeY - eaveY);
    acc.quad(
      [o0[0], eaveY, -o0[1]],
      [o1[0], eaveY, -o1[1]],
      [i1[0], ridgeY, -i1[1]],
      [i0[0], ridgeY, -i0[1]],
      shingleCol,
      len / 3.2,
      slope / 3.2,
    );
    if (edgeOv[i] > 0.05) {
      const soffitCol = shingleCol.clone().multiplyScalar(0.66);
      acc.quad(
        [ring[i][0], eaveY, -ring[i][1]],
        [ring[j][0], eaveY, -ring[j][1]],
        [o1[0], eaveY, -o1[1]],
        [o0[0], eaveY, -o0[1]],
        soffitCol,
      );
    }
  }
  if (ringArea(inner) > 0.5) {
    addFlatCap(acc, inner, ridgeY, deckCol);
  }
}

/** Test if an edge `(x1,y1)->(x2,y2)` is shared with any neighbor polygon in `others`. */
function makePartyEdgeTest(selfRing: Vec2[], neighborRings: Vec2[][]): (x1: number, y1: number, x2: number, y2: number) => boolean {
  return (x1, y1, x2, y2) => {
    const mx = (x1 + x2) * 0.5, my = (y1 + y2) * 0.5;
    for (const r of neighborRings) {
      if (r === selfRing) continue;
      if (distToRing(mx, my, r) < 0.55) return true;
    }
    return false;
  };
}

/** Add a triangular pitched gable pediment projecting slightly from a wall edge. */
function addGablePediment(
  buckets: PlazaBuckets,
  midE: number, midN: number,
  tE: number, tN: number,
  baseY: number,
  peakY: number,
  halfW: number,
  depth: number,
  sidingCol: THREE.Color,
  shingleCol: THREE.Color,
  trimCol: THREE.Color,
): void {
  const nE = tN, nN = -tE;
  const pt = (s: number, d: number, y: number): [number, number, number] => [
    midE + s * tE + d * nE,
    y,
    -(midN + s * tN + d * nN),
  ];
  const dF = depth;
  const dB = -Math.max(2.2, halfW * 0.55);
  // Front triangle
  const fl = pt(-halfW, dF, baseY);
  const fr = pt(halfW, dF, baseY);
  const fp = pt(0, dF, peakY);
  buckets.siding.tri(fl, fr, fp, sidingCol, [0, 0], [halfW * 2 / 3, 0], [halfW / 3, (peakY - baseY) / 3]);
  // Back triangle (closed)
  const bl = pt(-halfW, dB, baseY);
  const br = pt(halfW, dB, baseY);
  const bp = pt(0, dB, peakY);
  buckets.siding.tri(br, bl, bp, sidingCol);
  // Two shingled roof slopes extending slightly past gable face (both wound CCW facing +Y upward!)
  const ov = 0.22;
  const rl0 = pt(-(halfW + ov), dF + ov, baseY - 0.08);
  const rl1 = pt(-(halfW + ov), dB, baseY - 0.08);
  const rp0 = pt(0, dF + ov, peakY + 0.10);
  const rp1 = pt(0, dB, peakY + 0.10);
  const rr0 = pt(halfW + ov, dF + ov, baseY - 0.08);
  const rr1 = pt(halfW + ov, dB, baseY - 0.08);
  buckets.roof.upQuad(rl0, rl1, rp1, rp0, shingleCol, (dF - dB) / 3, Math.hypot(halfW, peakY - baseY) / 3);
  buckets.roof.upQuad(rr1, rr0, rp0, rp1, shingleCol, (dF - dB) / 3, Math.hypot(halfW, peakY - baseY) / 3);
  // Crisp raking fascia trim boards flush along gable face
  const raking = (a: [number, number, number], b: [number, number, number]) => {
    const a2: [number, number, number] = [a[0], a[1] - 0.14, a[2]];
    const b2: [number, number, number] = [b[0], b[1] - 0.14, b[2]];
    buckets.trim.quad(a2, b2, b, a, trimCol);
  };
  raking(rl0, rp0);
  raking(rp0, rr0);
}

/**
 * Add a continuous Plaza retail storefront + covered pedestrian arcade along one straight wall edge:
 * - Upper horizontal-siding fascia projecting `arcadeDepth` over the concrete walkway
 * - Square masonry/painted columns along the outer arcade edge
 * - Recessed floor-to-ceiling dark-framed glass storefronts & entrance door(s) seated on local terrain
 */
function addStorefrontEdge(
  buckets: PlazaBuckets,
  x1: number, y1n: number,
  x2: number, y2n: number,
  opts: {
    eaveY: number;
    fasciaBotY: number;
    arcadeDepth: number;
    fasciaCol: THREE.Color;
    colCol: THREE.Color;
    signBandCol?: THREE.Color;
    pierCol?: THREE.Color;
    frameCol?: THREE.Color;
    glassCol?: THREE.Color;
    hasColumns?: boolean;
    hasConcreteApron?: boolean;
    hasPlanters?: boolean;
    entrances?: Vec2[];
    terrain: Terrain;
    datumY: number;
    foundationDrop: number;
  },
): void {
  const dx = x2 - x1, dy = y2n - y1n;
  const len = Math.hypot(dx, dy);
  if (len < 2.2) return;
  const tE = dx / len, tN = dy / len;
  const midE = (x1 + x2) * 0.5, midN = (y1n + y2n) * 0.5;
  const frameCol = opts.frameCol ?? new THREE.Color(0x3a3e44);
  const glassCol = opts.glassCol ?? new THREE.Color(0x7393ab);
  const kickCol = new THREE.Color(0x4b4844);
  const soffitCol = new THREE.Color(0xc4b9a6);
  const dOut = opts.arcadeDepth;

  // 1. Projecting horizontal-siding fascia band & ceiling soffit
  if (dOut > 0.05) {
    buckets.siding.wallRelief(
      midE, midN, tE, tN,
      opts.fasciaBotY, opts.eaveY,
      len * 0.5 + 0.06,
      0.0, dOut,
      opts.fasciaCol,
      opts.fasciaCol,
    );
    // Clean architectural fascia sign backing strip (no text) tucked just below upper siding
    if (opts.signBandCol) {
      buckets.trim.wallRelief(
        midE, midN, tE, tN,
        opts.fasciaBotY + 0.06, opts.fasciaBotY + 0.60,
        Math.max(0.5, len * 0.5 - 0.30),
        dOut, dOut + 0.07,
        opts.signBandCol,
      );
    }
    // Arcade soffit ceiling trim
    buckets.trim.wallBox(
      midE, midN, tE, tN,
      opts.fasciaBotY - 0.06, opts.fasciaBotY + 0.02,
      len * 0.5 + 0.04,
      0.02, dOut - 0.05,
      soffitCol,
    );
  }

  // 2. Storefront glazing & entrance doors seated at local ground elevation
  const bayCount = Math.max(1, Math.round(len / 5.4));
  const bayW = len / bayCount;
  const glassTop = Math.min(opts.fasciaBotY - 0.08, 2.55);

  const entrances: Vec2[] = [];
  for (let b = 0; b < bayCount; b++) {
    const sMid = -len * 0.5 + (b + 0.5) * bayW;
    const be = midE + sMid * tE, bn = midN + sMid * tN;
    const gY = sampleDoorGroundY(be, bn, tE, tN, bayW * 0.42, opts.terrain, opts.datumY);
    const sillY = gY + 0.34;
    const usableW = Math.max(1.4, bayW - 0.55);

    // Optional brick pier separating bays
    if (opts.pierCol && b > 0) {
      const pe = midE + (sMid - bayW * 0.5) * tE, pn = midN + (sMid - bayW * 0.5) * tN;
      buckets.brick.wallRelief(pe, pn, tE, tN, opts.foundationDrop, opts.fasciaBotY, 0.28, 0, 0.12, opts.pierCol);
    }

    // Outer dark aluminum storefront frame (d=0..0.08) + glass proudly IN FRONT (d=0.07..0.11) + proud mullions (d=0.10..0.14)!
    buckets.trim.wallRelief(be, bn, tE, tN, gY - 0.12, glassTop + 0.08, usableW * 0.5, 0, 0.08, frameCol);
    buckets.trim.wallRelief(be, bn, tE, tN, gY - 0.08, sillY, usableW * 0.5 - 0.03, 0.07, 0.13, kickCol);
    // Reflective glass pane clearly visible in front of backing frame
    buckets.glass.wallRelief(be, bn, tE, tN, sillY, glassTop, usableW * 0.5 - 0.08, 0.07, 0.11, glassCol);
    // Vertical mullions + door leaf frame proud of glass
    const subPanes = Math.max(2, Math.round(usableW / 1.15));
    for (let m = 1; m < subPanes; m++) {
      const ms = -usableW * 0.5 + (m / subPanes) * usableW;
      buckets.trim.wallRelief(be + ms * tE, bn + ms * tN, tE, tN, gY + 0.05, glassTop, 0.036, 0.09, 0.14, frameCol);
    }
    // Horizontal transom bar at ~2.08m above local ground
    const transomY = Math.min(glassTop - 0.25, gY + 2.08);
    if (transomY > sillY + 0.5) {
      buckets.trim.wallRelief(be, bn, tE, tN, transomY - 0.034, transomY + 0.034, usableW * 0.5 - 0.04, 0.09, 0.14, frameCol);
    }
    // Full-height entrance pane interrupts the display-window kick plate.
    // Leave the centre of the arcade bay free for its supporting column.
    const doorS = Math.min(usableW * 0.25, usableW * 0.5 - 0.59);
    entrances.push([be + doorS * tE, bn + doorS * tN]);
  }
  for (const [de, dn] of opts.entrances ?? entrances) {
    const sill = opts.terrain.heightAt(de + 0.18 * tN, dn - 0.18 * tE) - opts.datumY + opts.terrain.parkingLift;
    const transomY = Math.min(glassTop - 0.25, sill + 2.08);
    buckets.trim.wallRelief(de, dn, tE, tN, sill - 0.1, transomY, 0.57, 0.12, 0.17, frameCol);
    buckets.glass.wallRelief(de, dn, tE, tN, sill + 0.08, transomY - 0.05, 0.5, 0.17, 0.19, glassCol);
    buckets.trim.wallRelief(
      de + 0.38 * tE, dn + 0.38 * tN, tE, tN,
      sill + 0.86, sill + 1.24, 0.028, 0.19, 0.24,
      new THREE.Color(0xe4e8ee),
    );
  }

  // 3. Arcade support columns (spaced cleanly with NO doubled end-columns on adjacent units!)
  if (opts.hasColumns && dOut > 0.8) {
    const colCount = Math.max(1, Math.round(len / 5.2));
    for (let c = 0; c < colCount; c++) {
      const s = -len * 0.5 + ((c + 0.5) / colCount) * len;
      const ce = midE + s * tE, cn = midN + s * tN;
      const gY = sampleDoorGroundY(ce, cn, tE, tN, 0.3, opts.terrain, opts.datumY);
      buckets.trim.wallBox(
        ce, cn, tE, tN,
        gY - 0.35, opts.fasciaBotY + 0.04,
        0.16, dOut - 0.40, dOut - 0.08,
        opts.colCol,
      );
      // Small square concrete block planter on sidewalk apron (matches North Strip SV!)
      if (opts.hasPlanters && c === 0) {
        const ple = ce + (dOut + 0.42) * tN;
        const pln = cn + (dOut + 0.42) * -tE;
        const ply = (opts.terrain.isFlat ? 0 : opts.terrain.heightAt(ple, pln) - opts.datumY);
        buckets.trim.wallBox(ple, pln, tE, tN, ply - 0.15, ply + 0.38, 0.55, -0.45, 0.45, new THREE.Color(0x9a9892));
        buckets.foliage.canopyBlob(ple, ply + 0.54, pln, 0.48, 0.28, 0.48, new THREE.Color(0x4d7438));
      }
    }
  }

  if (opts.hasConcreteApron && dOut > 0.6) {
    const depth = dOut + 2.45;
    buckets.concretePads.push([
      [x1, y1n], [x2, y2n], [x2 + depth * tN, y2n - depth * tE], [x1 + depth * tN, y1n - depth * tE],
    ]);
  }
}

/** Add a blank service rear wall detail: flush metal service doors + wall-mounted AC/exhaust boxes. */
function addServiceRearDetails(
  buckets: PlazaBuckets,
  x1: number, y1n: number,
  x2: number, y2n: number,
  opts: {
    doorCol: THREE.Color;
    acCount?: number;
    doorCount?: number;
    hasRearWindows?: boolean;
    terrain: Terrain;
    datumY: number;
  },
): void {
  const dx = x2 - x1, dy = y2n - y1n;
  const len = Math.hypot(dx, dy);
  if (len < 3.5) return;
  const tE = dx / len, tN = dy / len;
  const midE = (x1 + x2) * 0.5, midN = (y1n + y2n) * 0.5;
  const acCol = new THREE.Color(0x6d7074);
  const frameCol = new THREE.Color(0x3a3b3e);

  const doors = opts.doorCount ?? Math.max(1, Math.floor(len / 9.0));
  for (let i = 0; i < doors; i++) {
    const f = (i + 0.5) / doors;
    const s = (f - 0.5) * (len - 2.0);
    const de = midE + s * tE, dn = midN + s * tN;
    const gY = sampleDoorGroundY(de, dn, tE, tN, 0.55, opts.terrain, opts.datumY);
    buckets.trim.wallRelief(de, dn, tE, tN, gY - 0.08, gY + 2.12, 0.52, 0, 0.07, frameCol);
    buckets.trim.wallRelief(de, dn, tE, tN, gY - 0.05, gY + 2.06, 0.45, 0.03, 0.09, opts.doorCol);
  }

  const acs = opts.acCount ?? Math.max(1, Math.floor(len / 6.5));
  for (let i = 0; i < acs; i++) {
    const f = (i + 0.35) / acs;
    const s = (f - 0.5) * (len - 2.4);
    const ae = midE + s * tE, an = midN + s * tN;
    const gY = sampleDoorGroundY(ae, an, tE, tN, 0.4, opts.terrain, opts.datumY);
    buckets.trim.wallRelief(ae, an, tE, tN, gY + 2.15, gY + 2.82, 0.48, 0, 0.45, acCol);
  }

  if (opts.hasRearWindows && len > 8) {
    const we = midE + (len * 0.18) * tE, wn = midN + (len * 0.18) * tN;
    const gY = sampleDoorGroundY(we, wn, tE, tN, 0.7, opts.terrain, opts.datumY);
    buckets.trim.wallRelief(we, wn, tE, tN, gY + 1.3, gY + 2.35, 0.72, 0, 0.09, frameCol);
    buckets.glass.wallRelief(we, wn, tE, tN, gY + 1.38, gY + 2.27, 0.64, 0.03, 0.08, new THREE.Color(0x2a353d));
  }
}

/** Add realistic rooftop HVAC boxes & cylindrical kitchen exhaust fans. */
function addRooftopEquipment(
  buckets: PlazaBuckets,
  ring: Vec2[],
  roofY: number,
  seed: number,
  count = 3,
): void {
  const rand = rng(seed);
  const [cx, cy] = centroid(ring);
  const hvacCol = new THREE.Color(0x9a9fa5);
  const ventCol = new THREE.Color(0xb2b7bd);
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(rand() * ring.length);
    const [vx, vy] = ring[idx];
    const t = 0.25 + rand() * 0.45;
    const pe = cx + (vx - cx) * t, pn = cy + (vy - cy) * t;
    if (!pointInRing(pe, pn, ring)) continue;
    if (i % 2 === 0) {
      const hw = 0.65 + rand() * 0.45;
      const hd = 0.55 + rand() * 0.35;
      const hh = 0.75 + rand() * 0.45;
      buckets.trim.wallBox(pe, pn, 0.89, 0.45, roofY - 0.1, roofY + hh, hw, -hd, hd, hvacCol);
    } else {
      buckets.trim.prism(pe, pn, roofY - 0.1, roofY + 0.95, 0.32, 0.28, 7, ventCol, true);
      buckets.trim.prism(pe, pn, roofY + 0.95, roofY + 1.18, 0.44, 0.12, 7, ventCol, true);
    }
  }
}

function addDrapedStripe(
  acc: Accum,
  e0: number, n0: number,
  e1: number, n1: number,
  halfW: number,
  terrain: Terrain,
  yOff: number,
  col: THREE.Color,
  segs = 3,
): void {
  const dx = e1 - e0, dn = n1 - n0, len = Math.hypot(dx, dn);
  if (len < 0.05) return;
  const px = (-dn / len) * halfW, pn = (dx / len) * halfW;
  const nSegs = terrain.isFlat ? 1 : Math.max(1, segs);
  for (let k = 0; k < nSegs; k++) {
    const t0 = k / nSegs, t1 = (k + 1) / nSegs;
    const x0 = e0 + dx * t0, y0 = n0 + dn * t0;
    const x1 = e0 + dx * t1, y1 = n0 + dn * t1;
    const a: Vec2 = [x0 + px, y0 + pn];
    const b: Vec2 = [x0 - px, y0 - pn];
    const c: Vec2 = [x1 - px, y1 - pn];
    const d: Vec2 = [x1 + px, y1 + pn];
    acc.quad(
      [a[0], terrain.heightAt(a[0], a[1]) + yOff, -a[1]],
      [b[0], terrain.heightAt(b[0], b[1]) + yOff, -b[1]],
      [c[0], terrain.heightAt(c[0], c[1]) + yOff, -c[1]],
      [d[0], terrain.heightAt(d[0], d[1]) + yOff, -d[1]],
      col,
    );
  }
}

// ---------- Plaza Colour Palette (Street-View matched) ----------

const COL_BRICK = new THREE.Color(0x8c5b48);         // Vertical-scored warm brown-red brick
const COL_BRICK_DARK = new THREE.Color(0x764c3d);    // Darker brown vertical brick (SE Wing / Souper)
const COL_TERRACOTTA = new THREE.Color(0xc97b58);    // Warm sunlit terracotta painted masonry (Center Spine N)
const COL_TAN_SIDING = new THREE.Color(0xc7b9a2);    // Signature University Shops Plaza beige horizontal siding
const COL_TAUPE_SIDING = new THREE.Color(0x9a9082);  // Darker taupe gable siding (Williams Fresh Cafe)
const COL_CHARCOAL_SIDING = new THREE.Color(0x44484e); // Dark charcoal horizontal fascia (SE Wing front)
const COL_CREAM_SIDING = new THREE.Color(0xe2ddd2);  // Crisp light cream fascia (West Pad patio front)
const COL_CORAL_GABLE = new THREE.Color(0xc97b68);   // Warm terracotta/coral gable (SW Wing SE corner)
const COL_SHINGLE = new THREE.Color(0x665446);       // Warm medium-dark brown asphalt shingles
const COL_ROOF_DECK = new THREE.Color(0x554c46);     // Flat upper roof deck
const COL_CREAM_STUCCO = new THREE.Color(0xdcd1bc);  // 158 University Ave W cream stucco
const COL_STONE_BASE = new THREE.Color(0xb4afa4);    // 158 University Ave W split-face stone wainscot
const COL_OCHRE_STUCCO = new THREE.Color(0xd4b37d);  // SW Wing SE corner ochre-tan stucco box & annex
const COL_BEIGE_COL = new THREE.Color(0xbcae98);     // Plaza arcade square columns
const COL_DARK_COL = new THREE.Color(0x32353a);      // Dark steel/painted columns
const COL_SILVER_METAL = new THREE.Color(0xb5bac0);  // Rooster's renovated silver-gray ribbed gable
const COL_GRAY_BASE = new THREE.Color(0x6d7278);     // Rooster's lower charcoal masonry base
const COL_WOOD_FENCE = new THREE.Color(0x9e7a54);    // Wood-slat dumpster & patio enclosures
const COL_PUB_GREEN = new THREE.Color(0x2c6340);     // Molly Bloom's Irish Pub hunter-green trim
const COL_PUB_RED = new THREE.Color(0x7c342e);       // Molly Bloom's lower red-brown wainscoting

// ---------- 1. SW Wing (w1389151534) + SE Annex (w1285660152) ----------

function buildSWWing(
  swWing: Building | undefined,
  swAnnex: Building | undefined,
  buckets: PlazaBuckets,
  terrain: Terrain,
): void {
  if (swWing) {
    const parts = swWing.parts ?? [];
    // Street View Photos 20, 23, 28, 29 confirm 3 stepped 1-storey tiers along the 1.71 m NW->SE slope:
    // Tier 0: parts [0, 1] (NW, y~4.70m)
    // Tier 1: parts [2, 3, 4] (Middle, y~4.55m, gable pediment at part[4] Kabob Hut)
    // Tier 2: parts [7, 8, 5, 6] (SE, y~4.00m, coral gable at part[5], hipped ochre pavilion at part[6])
    const partRings = parts.map((p) => ensureCCW(p.footprint));
    // Compute dynamic per-tier maximum terrain elevation so adjacent parts share seamless rooflines
    // AND zero storefronts/walls can EVER clip underground!
    const tierMaxY = new Map<number, number>();
    const tierOf = (partIdx: number) => (partIdx <= 1 ? 0 : partIdx <= 4 ? 1 : partIdx === 6 ? 3 : 2);
    for (let pi = 0; pi < partRings.length; pi++) {
      const t = tierOf(pi);
      const st = ringTerrainStats(partRings[pi], terrain);
      const prev = tierMaxY.get(t) ?? -Infinity;
      if (st.maxY > prev) tierMaxY.set(t, st.maxY);
    }
    const buildPart = (partRing: Vec2[], partIdx: number) => {
      const ring = ensureCCW(partRing);
      const stats = ringTerrainStats(ring, terrain);
      const tier = tierOf(partIdx);
      const datumY = terrain.isFlat ? 0 : Math.max(stats.maxY, tierMaxY.get(tier) ?? stats.maxY) + 0.04;
      const drop = terrain.isFlat ? 0 : Math.min(0, stats.minY - datumY) - 1.8;

      setBucketsYOffset(buckets, datumY);
      const eaveY = 3.45;
      const ridgeY = partIdx === 6 ? 5.25 : 5.05;
      const wallCol = partIdx === 6 ? COL_OCHRE_STUCCO : COL_BRICK;
      const wallBucket = partIdx === 6 ? buckets.panel : buckets.brick;

      const sameTierNeighbors = partRings.filter((_, oi) => {
        const ot = oi <= 1 ? 0 : oi <= 4 ? 1 : oi === 6 ? 3 : 2;
        return ot === tier;
      });
      const partyTest = makePartyEdgeTest(ring, sameTierNeighbors);

      addSolidWalls(wallBucket, ring, drop, eaveY - 0.85, wallCol, 3.6);
      addSolidWalls(buckets.siding, ring, eaveY - 0.85, eaveY, COL_TAN_SIDING, 3.2, false);
      addMansardHipRoof(buckets.roof, ring, eaveY, ridgeY, 0.35, 2.8, COL_SHINGLE, COL_ROOF_DECK, partyTest);

      // Classify each exterior edge: NE faces the plaza parking lot (+E, +N), SW faces ION LRT (-E, -N)
      for (let i = 0; i < ring.length; i++) {
        const [x1, y1n] = ring[i], [x2, y2n] = ring[(i + 1) % ring.length];
        const dx = x2 - x1, dy = y2n - y1n, len = Math.hypot(dx, dy);
        if (len < 3.5) continue;
        const nE = dy / len, nN = -dx / len;
        const tE = dx / len, tN = dy / len;
        const midE = (x1 + x2) * 0.5, midN = (y1n + y2n) * 0.5;

        if (nE > 0.35 && nN > 0.35) {
          // NE Front facing main plaza parking lot: covered arcade storefront!
          const swSigns = [0xd8d1c2, 0x3b6088, 0x8d3a34, 0x3f434a, 0xc4954c, 0x3a6a5e, 0xd8d1c2, 0x3b6088, 0x8d3a34];
          addStorefrontEdge(buckets, x1, y1n, x2, y2n, {
            eaveY,
            fasciaBotY: 2.58,
            arcadeDepth: 1.55,
            fasciaCol: COL_TAN_SIDING,
            colCol: COL_BEIGE_COL,
            signBandCol: new THREE.Color(swSigns[partIdx % swSigns.length]),
            hasColumns: true,
            hasConcreteApron: true,
            terrain,
            datumY,
            foundationDrop: drop,
          });
          // Iconic gable pediments confirmed on Street View: tan gable at part[4], coral/terracotta at part[5]
          if (partIdx === 4) {
            addGablePediment(buckets, midE, midN, tE, tN, eaveY - 0.35, ridgeY + 0.65, Math.min(4.6, len * 0.48), 1.65, COL_TAN_SIDING, COL_SHINGLE, COL_BEIGE_COL);
          } else if (partIdx === 5) {
            addGablePediment(buckets, midE, midN, tE, tN, eaveY - 0.35, ridgeY + 0.75, Math.min(4.4, len * 0.46), 1.65, COL_CORAL_GABLE, COL_SHINGLE, COL_CORAL_GABLE);
          }
        } else if (nE < -0.35 && nN < -0.35) {
          // SW Rear facing ION LRT / Ring Road (Photos 28-29): blank brick service rear + AC units!
          if (partIdx === 6) {
            // Far SE ochre-tan box shows two dark-framed gridded windows (Photo 29)
            for (const f of [-0.25, 0.25]) {
              const we = midE + f * len * tE, wn = midN + f * len * tN;
              const gY = sampleDoorGroundY(we, wn, tE, tN, 0.8, terrain, datumY);
              buckets.trim.wallRelief(we, wn, tE, tN, gY + 1.05, gY + 2.35, 0.78, 0, 0.08, new THREE.Color(0x282b2e));
              buckets.glass.wallRelief(we, wn, tE, tN, gY + 1.13, gY + 2.27, 0.70, 0.07, 0.11, new THREE.Color(0x628298));
            }
          } else {
            addServiceRearDetails(buckets, x1, y1n, x2, y2n, {
              doorCol: new THREE.Color(0xb8a894),
              acCount: 2,
              doorCount: 1,
              terrain,
              datumY,
            });
          }
        }
      }
      if (partIdx % 2 === 0) addRooftopEquipment(buckets, ring, ridgeY, 1389 + partIdx, 2);
      setBucketsYOffset(buckets, 0);
    };

    if (parts.length > 0) {
      parts.forEach((p, idx) => buildPart(p.footprint, idx));
    } else {
      buildPart(swWing.footprint, 0);
    }
  }

  // Tiny SE utility/retail annex w1285660152 (Photos 01, 21, 29): 1-storey ochre-tan stucco box, ~3.6m tall!
  if (swAnnex) {
    const ring = ensureCCW(swAnnex.footprint);
    const stats = ringTerrainStats(ring, terrain);
    const datumY = terrain.isFlat ? 0 : stats.maxY + 0.04;
    const drop = terrain.isFlat ? 0 : Math.min(0, stats.minY - datumY) - 1.6;
    setBucketsYOffset(buckets, datumY);
    const h = 3.55;
    addSolidWalls(buckets.panel, ring, drop, h, COL_OCHRE_STUCCO, 3.6);
    addFlatCap(buckets.roof, ring, h, COL_ROOF_DECK);
    addSolidWalls(buckets.trim, offsetRing(ring, 0.12), h - 0.15, h + 0.16, new THREE.Color(0x5c534a), 4, false);
    // Small dark-framed window facing SW/SE (Photo 29)
    for (let i = 0; i < ring.length; i++) {
      const [x1, y1n] = ring[i], [x2, y2n] = ring[(i + 1) % ring.length];
      const dx = x2 - x1, dy = y2n - y1n, len = Math.hypot(dx, dy);
      if (len < 3.0) continue;
      const nE = dy / len, nN = -dx / len;
      if (nN < -0.4 || nE > 0.5) {
        const midE = (x1 + x2) * 0.5, midN = (y1n + y2n) * 0.5;
        buckets.trim.wallRelief(midE, midN, dx / len, dy / len, 1.1, 2.3, 0.65, 0, 0.08, new THREE.Color(0x2c2e32));
        buckets.glass.wallRelief(midE, midN, dx / len, dy / len, 1.18, 2.22, 0.57, 0.07, 0.11, new THREE.Color(0x628298));
      }
    }
    setBucketsYOffset(buckets, 0);
  }
}

// ---------- 2. West Pad (w39606053 — Lobster Burger Bar / Patio Bar) ----------

function buildWestPad(b: Building | undefined, buckets: PlazaBuckets, terrain: Terrain): void {
  if (!b) return;
  const ring = ensureCCW(b.footprint);
  const stats = ringTerrainStats(ring, terrain);
  const datumY = terrain.isFlat ? 0 : stats.maxY + 0.04;
  const drop = terrain.isFlat ? 0 : Math.min(0, stats.minY - datumY) - 1.8;
  setBucketsYOffset(buckets, datumY);

  const eaveY = 3.55;
  const peakY = 5.95;

  // Lower vertical-scored warm brown brick walls + tan/cream horizontal siding upper fascia
  addSolidWalls(buckets.brick, ring, drop, eaveY - 0.85, COL_BRICK, 3.6);
  addSolidWalls(buckets.siding, ring, eaveY - 0.85, eaveY, COL_TAN_SIDING, 3.2, false);
  // Signature broad hipped/pyramidal brown shingled roof (Photos 23, 24, 25)
  addMansardHipRoof(buckets.roof, ring, eaveY, peakY, 0.55, 5.2, COL_SHINGLE, COL_ROOF_DECK);
  addRooftopEquipment(buckets, ring, peakY, 39606053, 4);

  // Clipped patio, with a clear opening to the drive between railing runs.
  const outer: Vec2[] = [[316.3, 174.07], [319.09, 182.68]];
  buckets.concretePads.push([diningFront[0], ...outer, diningFront[1]]);
  for (const [a, b] of [[diningFront[0], outer[0]], [outer[0], [318.05, 179.47]], [outer[1], diningFront[1]]]) {
    const dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy);
    const count = Math.ceil(length / 2);
    const level = (e: number, n: number) => terrain.heightAt(e, n) + terrain.parkingLift - datumY;
    for (let k = 0; k <= count; k++) {
      const e = a[0] + dx * k / count, n = a[1] + dy * k / count, y = level(e, n);
      buckets.trim.prism(e, n, y - 0.1, y + 1.06, 0.05, 0.05, 8, COL_DARK_COL, true);
      if (k === count) continue;
      const x = e + dx / (2 * count), z = n + dy / (2 * count), h = level(x, z);
      buckets.trim.wallBox(x, z, dx / length, dy / length, h + 0.96, h + 1.04, length / (2 * count), -0.04, 0.04, COL_DARK_COL);
    }
  }

  for (let i = 0; i < ring.length; i++) {
    const [x1, y1n] = ring[i], [x2, y2n] = ring[(i + 1) % ring.length];
    const dx = x2 - x1, dy = y2n - y1n, len = Math.hypot(dx, dy);
    if (len < 3.0) continue;
    const tE = dx / len, tN = dy / len;
    const nE = tN, nN = -tE;
    const midE = (x1 + x2) * 0.5, midN = (y1n + y2n) * 0.5;

    if (nE > 0.35 || nN < -0.65) {
      // East & South plaza-facing dining fronts (Photos 24 & 25): large dark-framed dining glass + crisp cream overhang
      addStorefrontEdge(buckets, x1, y1n, x2, y2n, {
        eaveY,
        fasciaBotY: 2.65,
        arcadeDepth: 0.75,
        fasciaCol: COL_CREAM_SIDING,
        colCol: COL_DARK_COL,
        signBandCol: new THREE.Color(0x2c323a),
        hasColumns: false,
        hasConcreteApron: false,
        entrances: x1 === diningFront[0][0] ? diningDoors : [],
        terrain,
        datumY,
        foundationDrop: drop,
      });

      // Prominent taller angled beige-siding entrance canopy on the main E front (Photos 24 & 25)
      if (x1 === diningFront[0][0]) {
        // Centre the projection on the two entrances.
        const midE = (diningDoors[0][0] + diningDoors[1][0]) / 2;
        const midN = (diningDoors[0][1] + diningDoors[1][1]) / 2;
        buckets.siding.wallRelief(midE, midN, tE, tN, 2.75, 5.05, Math.min(3.8, len * 0.48), 0, 1.95, COL_CREAM_SIDING);
        buckets.trim.wallRelief(midE, midN, tE, tN, 4.98, 5.14, Math.min(3.86, len * 0.49), 0, 2.02, COL_DARK_COL);
        for (const s of [-3.55, 3.55]) {
          const ce = midE + s * tE + 1.65 * nE, cn = midN + s * tN + 1.65 * nN;
          const gY = sampleDoorGroundY(ce, cn, tE, tN, 0.3, terrain, datumY);
          buckets.trim.prism(ce, cn, gY - 0.35, 2.82, 0.20, 0.20, 8, COL_DARK_COL, false);
        }
      }
    } else if (nE < -0.45 && nN > -0.6 && midN > 175 && midN < 192 && len >= 5.0) {
      // West service alcove (Photo 26): wood-slat dumpster enclosure!
      const gY = sampleDoorGroundY(midE, midN, tE, tN, 2.5, terrain, datumY);
      const boxD = 3.2;
      buckets.trim.wallBox(midE, midN, tE, tN, gY - 0.25, gY + 2.05, 2.6, boxD - 0.14, boxD, COL_WOOD_FENCE);
      buckets.trim.wallBox(midE - 2.6 * tE, midN - 2.6 * tN, -nE, -nN, gY - 0.25, gY + 2.05, boxD * 0.5, -0.07, 0.07, COL_WOOD_FENCE);
      buckets.trim.wallBox(midE + 2.6 * tE, midN + 2.6 * tN, -nE, -nN, gY - 0.25, gY + 2.05, boxD * 0.5, -0.07, 0.07, COL_WOOD_FENCE);
    } else if (len >= 6.0) {
      // North/West service rear walls (Photos 26 & 27): blank brown vertical-scored brick + service door
      addServiceRearDetails(buckets, x1, y1n, x2, y2n, {
        doorCol: new THREE.Color(0x4a3d35),
        acCount: 1,
        doorCount: 1,
        terrain,
        datumY,
      });
    }
  }
  setBucketsYOffset(buckets, 0);
}

// ---------- 3. West-Center Strip (w1389151535 — iPotato, Lazeez, Williams Fresh Cafe) ----------

function buildWestCenterStrip(b: Building | undefined, buckets: PlazaBuckets, terrain: Terrain): void {
  if (!b) return;
  const parts = b.parts ?? [];
  const outerRing = ensureCCW(b.footprint);
  const stats = ringTerrainStats(outerRing, terrain);
  const datumY = terrain.isFlat ? 0 : stats.maxY + 0.04;
  const drop = terrain.isFlat ? 0 : Math.min(0, stats.minY - datumY) - 1.8;
  setBucketsYOffset(buckets, datumY);

  const eaveY = 3.45;
  const ridgeY = 5.15;

  // Main continuous 1-storey strip body + hipped brown shingled roof (Photos 16, 22, 24)
  addSolidWalls(buckets.brick, outerRing, drop, eaveY - 0.85, COL_BRICK, 3.6);
  addSolidWalls(buckets.siding, outerRing, eaveY - 0.85, eaveY, COL_TAN_SIDING, 3.2, false);
  addMansardHipRoof(buckets.roof, outerRing, eaveY, ridgeY, 0.4, 3.8, COL_SHINGLE, COL_ROOF_DECK);
  addRooftopEquipment(buckets, outerRing, ridgeY, 13891535, 4);

  for (let i = 0; i < outerRing.length; i++) {
    const [x1, y1n] = outerRing[i], [x2, y2n] = outerRing[(i + 1) % outerRing.length];
    const dx = x2 - x1, dy = y2n - y1n, len = Math.hypot(dx, dy);
    if (len < 3.5) continue;
    const tE = dx / len, tN = dy / len;
    const nE = tN, nN = -tE;
    const midE = (x1 + x2) * 0.5, midN = (y1n + y2n) * 0.5;

    if (nE > 0.25 && nN < -0.45) {
      // SE Front facing plaza parking lot (Photos 22 & 24): full covered arcade storefront!
      addStorefrontEdge(buckets, x1, y1n, x2, y2n, {
        eaveY,
        fasciaBotY: 2.55,
        arcadeDepth: 1.6,
        fasciaCol: COL_TAN_SIDING,
        colCol: COL_BEIGE_COL,
        signBandCol: new THREE.Color(0x2d3238),
        hasColumns: true,
        hasConcreteApron: true,
        terrain,
        datumY,
        foundationDrop: drop,
      });
    } else if (nE > 0.55 && nN > 0.25) {
      // NE End wall (Williams Fresh Cafe patio side, Photo 16): brick wall + patio glass door + wood pergola + black rail!
      const gY = sampleDoorGroundY(midE, midN, tE, tN, 2.5, terrain, datumY);
      // Patio glass door
      buckets.trim.wallRelief(midE, midN, tE, tN, gY - 0.08, gY + 2.25, 1.05, 0, 0.09, new THREE.Color(0xd2d6dc));
      buckets.glass.wallRelief(midE, midN, tE, tN, gY + 0.05, gY + 2.15, 0.94, 0.08, 0.12, new THREE.Color(0x64869e));
      // Black metal patio fence enclosure (4.2 m out)
      const pD = 4.0;
      const pHW = Math.min(5.2, len * 0.44);
      buckets.trim.wallBox(midE, midN, tE, tN, gY + 0.95, gY + 1.02, pHW, pD - 0.05, pD + 0.02, COL_DARK_COL);
      buckets.trim.wallBox(midE, midN, tE, tN, gY + 0.15, gY + 0.21, pHW, pD - 0.05, pD + 0.02, COL_DARK_COL);
      for (let k = 0; k < 7; k++) {
        const s = -pHW + (k / 6) * pHW * 2;
        buckets.trim.wallBox(midE + s * tE, midN + s * tN, tE, tN, gY - 0.2, gY + 1.04, 0.04, pD - 0.05, pD + 0.02, COL_DARK_COL);
      }
      // Wooden pergola posts & crossbeams along the left (SE) half of the patio (Photo 16)
      const pergS = -pHW * 0.45;
      const pergE = midE + pergS * tE, pergN = midN + pergS * tN;
      for (const s of [-1.8, 0, 1.8]) {
        buckets.trim.wallBox(pergE + s * tE, pergN + s * tN, tE, tN, gY - 0.25, gY + 2.65, 0.09, pD - 1.8, pD - 1.62, COL_WOOD_FENCE);
      }
      buckets.trim.wallBox(pergE, pergN, tE, tN, gY + 2.55, gY + 2.75, 2.2, 0.0, pD - 1.4, COL_WOOD_FENCE);
    } else if (nN > 0.45) {
      // NW Service rear facing E6 drive
      addServiceRearDetails(buckets, x1, y1n, x2, y2n, {
        doorCol: new THREE.Color(0x6e594c),
        acCount: 3,
        doorCount: 2,
        terrain,
        datumY,
      });
    }
  }

  // Broad dark-taupe horizontal-siding gable pediment crowning Williams Fresh Cafe (part[4], Photo 22)
  const williamsPart = parts[4];
  if (williamsPart) {
    const wr = ensureCCW(williamsPart.footprint);
    for (let i = 0; i < wr.length; i++) {
      const [x1, y1n] = wr[i], [x2, y2n] = wr[(i + 1) % wr.length];
      const dx = x2 - x1, dy = y2n - y1n, len = Math.hypot(dx, dy);
      if (len < 5.0) continue;
      const nE = dy / len, nN = -dx / len;
      if (nE > 0.25 && nN < -0.45) {
        addGablePediment(
          buckets,
          (x1 + x2) * 0.5, (y1n + y2n) * 0.5,
          dx / len, dy / len,
          eaveY - 0.55, ridgeY + 0.72,
          len * 0.52,
          1.72,
          COL_TAUPE_SIDING,
          COL_SHINGLE,
          COL_TAUPE_SIDING,
        );
      }
    }
  }

  setBucketsYOffset(buckets, 0);
}

// ---------- 4. North Strip (11 contiguous units) + Molly Bloom's (w39606016) ----------

function buildNorthStripAndMollys(
  byId: Map<string, Building>,
  buckets: PlazaBuckets,
  terrain: Terrain,
): void {
  const unitIds = PLAZA_IDS.northStrip;
  const unitRings = unitIds.map((id) => byId.get(id)).filter((b): b is Building => !!b);
  const allNorthRings = unitRings.map((u) => ensureCCW(u.footprint));

  // Build each contiguous unit in 2 clean level roofline tiers (West half idx 0..5, East half idx 6..10)
  // anchored dynamically to each tier's max terrain so zero units clip underground!
  const northTierMax = [
    Math.max(...allNorthRings.slice(0, 6).map((r) => ringTerrainStats(r, terrain).maxY)),
    Math.max(...allNorthRings.slice(6).map((r) => ringTerrainStats(r, terrain).maxY)),
  ];
  unitRings.forEach((b, idx) => {
    const ring = allNorthRings[idx];
    const stats = ringTerrainStats(ring, terrain);
    const tier = idx <= 5 ? 0 : 1;
    const datumY = terrain.isFlat ? 0 : Math.max(stats.maxY, northTierMax[tier] ?? stats.maxY) + 0.04;
    const drop = terrain.isFlat ? 0 : Math.min(0, stats.minY - datumY) - 1.8;
    setBucketsYOffset(buckets, datumY);

    const eaveY = 3.45;
    const ridgeY = 4.92;
    const isEastEnd = b.id === "w39606050";
    const sameTierNeighbors = allNorthRings.filter((_, oi) => (oi <= 5 ? 0 : 1) === tier);
    const partyTest = makePartyEdgeTest(ring, sameTierNeighbors);

    addSolidWalls(buckets.brick, ring, drop, eaveY - 0.88, COL_BRICK, 3.6);
    addSolidWalls(buckets.siding, ring, eaveY - 0.88, eaveY, COL_TAN_SIDING, 3.2, false);
    addMansardHipRoof(buckets.roof, ring, eaveY, ridgeY, 0.25, 2.2, COL_SHINGLE, COL_ROOF_DECK, partyTest);

    for (let i = 0; i < ring.length; i++) {
      const [x1, y1n] = ring[i], [x2, y2n] = ring[(i + 1) % ring.length];
      const dx = x2 - x1, dy = y2n - y1n, len = Math.hypot(dx, dy);
      if (len < 3.0) continue;
      const tE = dx / len, tN = dy / len;
      const nE = tN, nN = -tE;
      const midE = (x1 + x2) * 0.5, midN = (y1n + y2n) * 0.5;

      if (nE > 0.25 && nN < -0.55) {
        // SE Front facing the north parking aisle (Photos 10, 11, 13): continuous covered arcade!
        const signColors = [0x923630, 0x454950, 0x3d3834, 0xb87638, 0x3b6e5c, 0x454950, 0xdcd6c8, 0x46423d, 0x8f6b32, 0x2f5fa8, 0xe4dfd4];
        addStorefrontEdge(buckets, x1, y1n, x2, y2n, {
          eaveY,
          fasciaBotY: 2.55,
          arcadeDepth: 1.55,
          fasciaCol: COL_TAN_SIDING,
          colCol: COL_BEIGE_COL,
          signBandCol: new THREE.Color(signColors[idx % signColors.length]),
          hasColumns: true,
          hasConcreteApron: true,
          hasPlanters: idx % 3 === 1,
          terrain,
          datumY,
          foundationDrop: drop,
        });
      } else if (isEastEnd && nE > 0.65 && nN > 0.15) {
        // Fantastic Wok east brick gable end wall facing Molly Bloom's (Photo 11)
        const gY = sampleDoorGroundY(midE, midN, tE, tN, 1.0, terrain, datumY);
        buckets.trim.wallRelief(midE, midN, tE, tN, gY + 1.15, gY + 2.25, 0.65, 0, 0.10, new THREE.Color(0x2b2e32));
        buckets.glass.wallRelief(midE, midN, tE, tN, gY + 1.22, gY + 2.18, 0.58, 0.03, 0.08, new THREE.Color(0x283540));
      } else if (nE < -0.25 && nN > 0.55) {
        // NW Service rear (unverified from rear alley; matches plaza brick service rear standard)
        addServiceRearDetails(buckets, x1, y1n, x2, y2n, {
          doorCol: new THREE.Color(0x63554b),
          acCount: 1,
          doorCount: 1,
          terrain,
          datumY,
        });
      }
    }
    if (idx % 3 === 0) addRooftopEquipment(buckets, ring, ridgeY, 396060 + idx, 1);
    setBucketsYOffset(buckets, 0);
  });

  // Molly Bloom's Irish Pub (w39606016, Photos 08, 09, 11)
  const mollys = byId.get(PLAZA_IDS.mollys);
  if (mollys) {
    const ring = ensureCCW(mollys.footprint);
    const stats = ringTerrainStats(ring, terrain);
    const datumY = terrain.isFlat ? 0 : stats.maxY + 0.04;
    const drop = terrain.isFlat ? 0 : Math.min(0, stats.minY - datumY) - 1.8;
    setBucketsYOffset(buckets, datumY);

    const eaveY = 3.55;
    const ridgeY = 5.35;
    addSolidWalls(buckets.brick, ring, drop, eaveY - 0.82, COL_BRICK, 3.6);
    addSolidWalls(buckets.siding, ring, eaveY - 0.82, eaveY, COL_TAN_SIDING, 3.2, false);
    addMansardHipRoof(buckets.roof, ring, eaveY, ridgeY, 0.45, 3.5, COL_SHINGLE, COL_ROOF_DECK);
    addRooftopEquipment(buckets, ring, ridgeY, 39606016, 2);

    for (let i = 0; i < ring.length; i++) {
      const [x1, y1n] = ring[i], [x2, y2n] = ring[(i + 1) % ring.length];
      const dx = x2 - x1, dy = y2n - y1n, len = Math.hypot(dx, dy);
      if (len < 4.0) continue;
      const tE = dx / len, tN = dy / len;
      const nE = tN, nN = -tE;
      const midE = (x1 + x2) * 0.5, midN = (y1n + y2n) * 0.5;

      if (nE > 0.4 || nN < -0.5) {
        // East (Phillip St) & South (Plaza) fronts (Photos 08 & 11): signature hunter-green trim & red wainscoting!
        const gY = sampleDoorGroundY(midE, midN, tE, tN, len * 0.4, terrain, datumY);
        const hw = len * 0.44;
        // Overhanging tan siding fascia + triangular gabled pediment
        buckets.siding.wallRelief(midE, midN, tE, tN, 2.68, eaveY, len * 0.5, 0, 1.15, COL_TAN_SIDING);
        addGablePediment(buckets, midE, midN, tE, tN, eaveY - 0.25, ridgeY + 0.35, Math.min(4.6, len * 0.42), 1.22, COL_TAN_SIDING, COL_SHINGLE, COL_BEIGE_COL);
        // Hunter-green surround (d=0..0.09) + glass proudly in front (d=0.08..0.12) + red wainscoting & green mullions proud!
        buckets.trim.wallRelief(midE, midN, tE, tN, gY - 0.12, 2.66, hw, 0, 0.09, COL_PUB_GREEN);
        buckets.panel.wallRelief(midE, midN, tE, tN, gY + 0.06, gY + 0.96, hw - 0.12, 0.08, 0.14, COL_PUB_RED);
        buckets.glass.wallRelief(midE, midN, tE, tN, gY + 1.02, 2.54, hw - 0.14, 0.08, 0.12, new THREE.Color(0x64869e));
        // Vertical hunter-green window mullions
        const bays = 5;
        for (let k = 1; k < bays; k++) {
          const s = -hw + (k / bays) * hw * 2;
          buckets.trim.wallRelief(midE + s * tE, midN + s * tN, tE, tN, gY - 0.05, 2.64, 0.06, 0.10, 0.17, COL_PUB_GREEN);
        }
        // Outdoor wooden patio enclosure extending off the South edge (Photos 08, 09, 11) — kept clear of parking stalls!
        if (nN < -0.5) {
          const pD = 2.55;
          const pW = len * 0.44;
          const deckCol = new THREE.Color(0x8c6d4c);
          buckets.trim.wallBox(midE, midN, tE, tN, gY - 0.25, gY + 0.18, pW, 0.1, pD, deckCol);
          // Front green/wood patio wall + overhead wooden pergola stringer
          buckets.trim.wallBox(midE, midN, tE, tN, gY + 0.15, gY + 1.25, pW, pD - 0.12, pD, COL_PUB_GREEN);
          buckets.trim.wallBox(midE - pW * tE, midN - pW * tN, -nE, -nN, gY + 0.15, gY + 1.25, pD * 0.5, -0.07, 0.07, COL_WOOD_FENCE);
          buckets.trim.wallBox(midE + pW * tE, midN + pW * tN, -nE, -nN, gY + 0.15, gY + 1.25, pD * 0.5, -0.07, 0.07, COL_WOOD_FENCE);
          for (const s of [-pW + 0.2, 0, pW - 0.2]) {
            buckets.trim.wallBox(midE + s * tE, midN + s * tN, tE, tN, gY + 0.15, gY + 2.55, 0.08, pD - 0.18, pD - 0.02, COL_WOOD_FENCE);
          }
          buckets.trim.wallBox(midE, midN, tE, tN, gY + 2.48, gY + 2.64, pW, pD - 0.22, pD + 0.04, COL_WOOD_FENCE);
        }
      } else if (nE < -0.5) {
        // West brick gable facing Fantastic Wok alley (Photo 11) — small side pub window
        const gY = sampleDoorGroundY(midE, midN, tE, tN, 1.0, terrain, datumY);
        buckets.trim.wallRelief(midE, midN, tE, tN, gY + 1.1, gY + 2.2, 0.55, 0, 0.10, COL_DARK_COL);
        buckets.glass.wallRelief(midE, midN, tE, tN, gY + 1.18, gY + 2.12, 0.47, 0.03, 0.08, new THREE.Color(0x243138));
      }
    }
    setBucketsYOffset(buckets, 0);
  }
}

// ---------- 5. Center Spine (w1538000962 parts 0..12 + w39606011 Souper Hot Pot) ----------

function buildCenterSpine(
  spine: Building | undefined,
  souper: Building | undefined,
  buckets: PlazaBuckets,
  terrain: Terrain,
): void {
  // Helper to build the Center Spine's 12 non-overlapping retail bays (parts 0..11) + Souper Hot Pot (w39606011)
  // NOTE: part[12] of w1538000962 is the south arcade overhang zone — we render the arcade directly on the south
  // faces of parts 3..11 so there is ZERO double-wall overlap!
  if (spine) {
    const parts = spine.parts ?? [];
    const westPartRings = parts.slice(3, 12).map((p) => ensureCCW(p.footprint));
    const eastPartRings = [parts[0], parts[1], parts[2]].filter(Boolean).map((p) => ensureCCW(p.footprint));
    if (souper) eastPartRings.push(ensureCCW(souper.footprint));
    const spineEastDatum = Math.max(...eastPartRings.map((r) => ringTerrainStats(r, terrain).maxY)) + 0.04;
    const spineWestDatum = Math.max(...westPartRings.map((r) => ringTerrainStats(r, terrain).maxY)) + 0.04;

    for (let idx = 0; idx < parts.length; idx++) {
      if (idx === 12) continue; // Arcade overhang strip handled directly on south storefront edges
      const ring = idx <= 2 ? eastPartRings[idx] : westPartRings[idx - 3];
      const stats = ringTerrainStats(ring, terrain);
      const isEastTall = idx <= 2;
      const datumY = terrain.isFlat ? 0 : Math.max(stats.maxY + 0.04, isEastTall ? spineEastDatum : spineWestDatum);
      const drop = terrain.isFlat ? 0 : Math.min(0, stats.minY - datumY) - 1.9;
      setBucketsYOffset(buckets, datumY);

      const eaveY = 3.50;
      // Seamless roof height across Souper Hot Pot + parts 0, 1, 2 (5.85m, rising to 6.55m on NE peak part[1])
      const ridgeY = idx === 1 ? 6.55 : idx === 0 || idx === 2 ? 5.85 : 4.98;
      const partyTest = makePartyEdgeTest(ring, isEastTall ? eastPartRings : westPartRings);

      // Classify walls per side: North rear is TERRACOTTA painted masonry (Photos 12 & 14), East/South is brown brick!
      for (let i = 0; i < ring.length; i++) {
        const [x1, y1n] = ring[i], [x2, y2n] = ring[(i + 1) % ring.length];
        const dx = x2 - x1, dy = y2n - y1n, len = Math.hypot(dx, dy);
        if (len < 0.2) continue;
        const tE = dx / len, tN = dy / len;
        const nE = tN, nN = -tE;
        const midE = (x1 + x2) * 0.5, midN = (y1n + y2n) * 0.5;
        const isNorthRear = nE < -0.25 && nN > 0.65;
        const isEastFront = nE > 0.65 && Math.abs(nN) < 0.60;
        const isSouthFront = nE > 0.25 && nN < -0.65;

        const wallTop = isEastTall && isNorthRear ? ridgeY - 0.35 : eaveY - 0.85;
        const wallCol = isNorthRear ? COL_TERRACOTTA : COL_BRICK_DARK;
        const acc = isNorthRear ? buckets.panel : buckets.brick;

        // Solid wall segment
        const u1 = len / 3.8, v1 = (wallTop - drop) / 3.8;
        const nx = nE, nz = -nN;
        const br = wallCol.r * 0.88, bg = wallCol.g * 0.88, bb = wallCol.b * 0.88;
        acc.v(x1, drop, -y1n, nx, 0, nz, 0, 0, br, bg, bb);
        acc.v(x2, drop, -y2n, nx, 0, nz, u1, 0, br, bg, bb);
        acc.v(x2, wallTop, -y2n, nx, 0, nz, u1, v1, wallCol.r, wallCol.g, wallCol.b);
        acc.v(x1, drop, -y1n, nx, 0, nz, 0, 0, br, bg, bb);
        acc.v(x2, wallTop, -y2n, nx, 0, nz, u1, v1, wallCol.r, wallCol.g, wallCol.b);
        acc.v(x1, wallTop, -y1n, nx, 0, nz, 0, v1, wallCol.r, wallCol.g, wallCol.b);

        // Upper siding fascia band
        if (!isNorthRear || !isEastTall) {
          const fCol = isNorthRear ? COL_TERRACOTTA.clone().multiplyScalar(0.92) : COL_TAN_SIDING;
          const fAcc = isNorthRear ? buckets.panel : buckets.siding;
          const fu = len / 3.2, fv = (eaveY - wallTop) / 3.2;
          fAcc.v(x1, wallTop, -y1n, nx, 0, nz, 0, 0, fCol.r, fCol.g, fCol.b);
          fAcc.v(x2, wallTop, -y2n, nx, 0, nz, fu, 0, fCol.r, fCol.g, fCol.b);
          fAcc.v(x2, eaveY, -y2n, nx, 0, nz, fu, fv, fCol.r, fCol.g, fCol.b);
          fAcc.v(x1, wallTop, -y1n, nx, 0, nz, 0, 0, fCol.r, fCol.g, fCol.b);
          fAcc.v(x2, eaveY, -y2n, nx, 0, nz, fu, fv, fCol.r, fCol.g, fCol.b);
          fAcc.v(x1, eaveY, -y1n, nx, 0, nz, 0, fv, fCol.r, fCol.g, fCol.b);
        }

        if (partyTest(x1, y1n, x2, y2n)) continue;
        if (isSouthFront && len >= 3.5) {
          // South arcade storefronts (Photo 17: Nuri Village, Dental Clinic, D Spot Desserts!)
          if (idx === 2) {
            // South face of part[2] (Photo 17 right!): storefront on west half + blank vertical brown brick on east half + concrete apron!
            addStorefrontEdge(buckets, x1, y1n, x2, y2n, {
              eaveY,
              fasciaBotY: 2.55,
              arcadeDepth: 1.75,
              fasciaCol: COL_TAN_SIDING,
              colCol: COL_BEIGE_COL,
              signBandCol: new THREE.Color(0x3a4a58),
              pierCol: COL_BRICK_DARK,
              hasColumns: true,
              hasConcreteApron: true,
              terrain,
              datumY,
              foundationDrop: drop,
            });
          } else {
            const spineSigns = [0x3c7ab8, 0xddd6c8, 0x454950, 0xcca84a, 0x8b3a34, 0x3b6a60, 0xddd6c8, 0x454950, 0x3c7ab8];
            addStorefrontEdge(buckets, x1, y1n, x2, y2n, {
              eaveY,
              fasciaBotY: 2.55,
              arcadeDepth: 1.75,
              fasciaCol: COL_TAN_SIDING,
              colCol: COL_BEIGE_COL,
              signBandCol: new THREE.Color(spineSigns[(idx - 3 + 9) % spineSigns.length]),
              hasColumns: true,
              hasConcreteApron: true,
              terrain,
              datumY,
              foundationDrop: drop,
            });
          }
        } else if (idx === 2 && nE < -0.65 && nN < 0.0 && len >= 7.0 && len <= 12.0) {
          // ICONIC D Spot soaring asymmetric triangular "sail" canopy fin on part[2]'s SW corner notch (Photo 17!)
          // Edge (452.6, 210.9) -> (456.7, 202.7) faces the SE parking bay where Photo 17 looks straight at it!
          addStorefrontEdge(buckets, x1, y1n, x2, y2n, {
            eaveY,
            fasciaBotY: 2.55,
            arcadeDepth: 1.6,
            fasciaCol: COL_TAN_SIDING,
            colCol: COL_BEIGE_COL,
            signBandCol: new THREE.Color(0x2d4e6e),
            hasColumns: true,
            hasConcreteApron: true,
            terrain,
            datumY,
            foundationDrop: drop,
          });
          // Soaring beige-siding triangular sail fin projecting south from the corner (452.6, 210.9)!
          const finE = x1 + 0.5 * tE, finN = y1n + 0.5 * tN;
          const sDirE = 0.44, sDirN = -0.90; // Points straight toward Photo 17 camera
          const eDirE = 0.90, eDirN = 0.44;  // Tangent along main Center Spine
          const gY = sampleDoorGroundY(finE, finN, eDirE, eDirN, 0.5, terrain, datumY);
          const dOut = 3.8;
          const p0: [number, number, number] = [finE, gY - 0.3, -finN];
          const p1: [number, number, number] = [finE + dOut * sDirE, gY - 0.3, -(finN + dOut * sDirN)];
          const p2: [number, number, number] = [finE + dOut * sDirE, 7.25, -(finN + dOut * sDirN)];
          const p3: [number, number, number] = [finE, 4.05, -finN];
          const th = 0.42;
          const p0b: [number, number, number] = [p0[0] + th * eDirE, p0[1], p0[2] - th * eDirN];
          const p1b: [number, number, number] = [p1[0] + th * eDirE, p1[1], p1[2] - th * eDirN];
          const p2b: [number, number, number] = [p2[0] + th * eDirE, p2[1], p2[2] - th * eDirN];
          const p3b: [number, number, number] = [p3[0] + th * eDirE, p3[1], p3[2] - th * eDirN];
          buckets.siding.quad(p1, p0, p3, p2, COL_TAN_SIDING, 1.3, 2.2);
          buckets.siding.quad(p0b, p1b, p2b, p3b, COL_TAN_SIDING, 1.3, 2.2);
          buckets.siding.quad(p1b, p1, p2, p2b, COL_TAN_SIDING, 0.2, 2.2);
          buckets.trim.quad(p3, p3b, p2b, p2, COL_BEIGE_COL);
          // Open horizontal beam portal spanning east from the sail fin (Photo 17)
          buckets.trim.wallBox(finE + 3.8 * eDirE + dOut * sDirE, finN + 3.8 * eDirN + dOut * sDirN, eDirE, eDirN, 5.25, 5.55, 3.8, -0.22, 0.10, COL_TAN_SIDING);
          buckets.trim.wallBox(finE + 7.4 * eDirE + dOut * sDirE, finN + 7.4 * eDirN + dOut * sDirN, eDirE, eDirN, gY - 0.3, 5.55, 0.18, -0.22, 0.10, COL_BEIGE_COL);
        } else if (isEastFront && idx <= 1 && len >= 4.0) {
          // East arcade storefronts facing Phillip St (Photo 07!)
          addStorefrontEdge(buckets, x1, y1n, x2, y2n, {
            eaveY,
            fasciaBotY: 2.58,
            arcadeDepth: 1.75,
            fasciaCol: COL_TAN_SIDING,
            colCol: COL_DARK_COL,
            signBandCol: new THREE.Color(0x282a2e),
            pierCol: COL_BRICK_DARK,
            hasColumns: true,
            hasConcreteApron: true,
            terrain,
            datumY,
            foundationDrop: drop,
          });
        } else if (isNorthRear && len >= 4.0) {
          // North terracotta rear wall (Photos 12 & 14): service doors, HVAC boxes, small rear window!
          addServiceRearDetails(buckets, x1, y1n, x2, y2n, {
            doorCol: COL_TERRACOTTA.clone().multiplyScalar(0.88),
            acCount: 1,
            doorCount: 1,
            hasRearWindows: idx === 2 || idx === 3,
            terrain,
            datumY,
          });
          // Small wooden dumpster shed tucked against the NE corner (Photo 09)
          if (idx === 1) {
            const gY = sampleDoorGroundY(midE, midN, tE, tN, 2.0, terrain, datumY);
            buckets.trim.wallBox(midE + 2.2 * tE, midN + 2.2 * tN, tE, tN, gY - 0.25, gY + 2.45, 2.4, 0.0, 2.8, COL_WOOD_FENCE);
          }
        }
      }

      addMansardHipRoof(buckets.roof, ring, eaveY, ridgeY, 0.28, 2.6, COL_SHINGLE, COL_ROOF_DECK, partyTest);
      if (idx % 2 === 0) addRooftopEquipment(buckets, ring, ridgeY, 153800 + idx, 2);
      setBucketsYOffset(buckets, 0);
    }
  }

  // Souper Hot Pot (w39606011 — east end of Center Spine facing Phillip St, Photo 07!)
  if (souper) {
    const ring = ensureCCW(souper.footprint);
    const stats = ringTerrainStats(ring, terrain);
    const souperNeighbors = spine ? (spine.parts ?? []).slice(0, 3).map((p) => ensureCCW(p.footprint)) : [];
    const eastMax = Math.max(stats.maxY, ...souperNeighbors.map((r) => ringTerrainStats(r, terrain).maxY));
    const datumY = terrain.isFlat ? 0 : eastMax + 0.04;
    const drop = terrain.isFlat ? 0 : Math.min(0, stats.minY - datumY) - 1.8;
    setBucketsYOffset(buckets, datumY);

    const eaveY = 3.50;
    const ridgeY = 5.85;
    addSolidWalls(buckets.brick, ring, drop, eaveY - 0.85, COL_BRICK_DARK, 3.6);
    addSolidWalls(buckets.siding, ring, eaveY - 0.85, eaveY, COL_TAN_SIDING, 3.2, false);
    const souperParty = makePartyEdgeTest(ring, souperNeighbors);
    addMansardHipRoof(buckets.roof, ring, eaveY, ridgeY, 0.30, 2.6, COL_SHINGLE, COL_ROOF_DECK, souperParty);
    addRooftopEquipment(buckets, ring, ridgeY, 39606011, 2);

    for (let i = 0; i < ring.length; i++) {
      const [x1, y1n] = ring[i], [x2, y2n] = ring[(i + 1) % ring.length];
      const dx = x2 - x1, dy = y2n - y1n, len = Math.hypot(dx, dy);
      if (len < 4.0) continue;
      const nE = dy / len, nN = -dx / len;
      if (nE > 0.65) {
        // East storefront facing Phillip St (Photo 07)
        addStorefrontEdge(buckets, x1, y1n, x2, y2n, {
          eaveY,
          fasciaBotY: 2.58,
          arcadeDepth: 1.75,
          fasciaCol: COL_TAN_SIDING,
          colCol: COL_DARK_COL,
          signBandCol: new THREE.Color(0xece9e2),
          pierCol: COL_BRICK_DARK,
          hasColumns: true,
          hasConcreteApron: true,
          terrain,
          datumY,
          foundationDrop: drop,
        });
      }
    }
    setBucketsYOffset(buckets, 0);
  }
}

// ---------- 6. SE Wing (Aunty's Kitchen, Shawerma Plus, Rooster's / University Ave front) ----------

function buildSEWing(
  byId: Map<string, Building>,
  buckets: PlazaBuckets,
  terrain: Terrain,
): void {
  const ids = [PLAZA_IDS.auntys, PLAZA_IDS.shawerma, PLAZA_IDS.roosters];
  const bldgs = ids.map((id) => byId.get(id)).filter((b): b is Building => !!b);
  if (bldgs.length === 0) return;

  // Compute one shared smooth datum across the 3 attached units (terrain spread is only 0.45m!)
  const allPts: Vec2[] = bldgs.flatMap((b) => b.footprint);
  const stats = ringTerrainStats(allPts, terrain);
  const datumY = terrain.isFlat ? 0 : stats.maxY + 0.04;
  const drop = terrain.isFlat ? 0 : Math.min(0, stats.minY - datumY) - 1.8;
  setBucketsYOffset(buckets, datumY);

  const eaveY = 3.55;
  const ridgeY = 5.45;
  const seRings = bldgs.map((b) => ensureCCW(b.footprint));

  for (let bi = 0; bi < bldgs.length; bi++) {
    const b = bldgs[bi];
    const ring = seRings[bi];
    const isRoosters = b.id === PLAZA_IDS.roosters;
    const partyTest = makePartyEdgeTest(ring, seRings);

    // Give Rooster's its own flat south-terrace datum so its patio & windows sit 100% level
    // (never pulled down to the lower western lot w194640137 and never cut off by sloped concrete).
    const unitStats = ringTerrainStats(ring, terrain);
    const unitDatum = terrain.isFlat
      ? 0
      : isRoosters
        ? Math.max(terrain.heightAt(481.4, 162.5), terrain.heightAt(486.0, 164.5), unitStats.medianY) + terrain.parkingLift
        : unitStats.maxY + 0.04;
    const unitDrop = terrain.isFlat ? 0 : Math.min(0, unitStats.minY - unitDatum) - 2.2;
    setBucketsYOffset(buckets, unitDatum);

    // Dark brown vertical-grooved brick main walls + charcoal upper fascia (Photos 06 & 18)
    addSolidWalls(buckets.brick, ring, unitDrop, eaveY - 0.85, COL_BRICK_DARK, 3.6);
    addSolidWalls(buckets.siding, ring, eaveY - 0.85, eaveY, COL_CHARCOAL_SIDING, 3.2, false);
    addMansardHipRoof(buckets.roof, ring, eaveY, ridgeY, 0.30, 3.2, COL_SHINGLE, COL_ROOF_DECK, partyTest);
    addRooftopEquipment(buckets, ring, ridgeY, isRoosters ? 39606008 : 520926, 2);

    for (let i = 0; i < ring.length; i++) {
      const [x1, y1n] = ring[i], [x2, y2n] = ring[(i + 1) % ring.length];
      const dx = x2 - x1, dy = y2n - y1n, len = Math.hypot(dx, dy);
      if (len < 4.0) continue;
      const tE = dx / len, tN = dy / len;
      const nE = tN, nN = -tE;
      const midE = (x1 + x2) * 0.5, midN = (y1n + y2n) * 0.5;

      if (nE < -0.65 && nN < 0.0) {
        // SW Front facing SE parking bay (Photo 18): DARK CHARCOAL horizontal siding fascia + brown brick piers!
        addStorefrontEdge(buckets, x1, y1n, x2, y2n, {
          eaveY,
          fasciaBotY: 2.55,
          arcadeDepth: 1.55,
          fasciaCol: COL_CHARCOAL_SIDING,
          colCol: COL_DARK_COL,
          signBandCol: new THREE.Color(0x36393f),
          pierCol: COL_BRICK_DARK,
          hasColumns: true,
          hasConcreteApron: true,
          terrain,
          datumY: unitDatum,
          foundationDrop: unitDrop,
        });
      } else if (isRoosters && nE > 0.25 && nN < -0.65) {
        // South gable end facing University Ave W (matching Hanzpo Image 6):
        // Warm cream/ivory walls + wide cream gable with warm brown eaves + circular orange "R" emblem +
        // 4 white-mullioned storefront bays + 100% FLAT solid white patio enclosure, pergola, & patio tables!
        const pD = 4.2;
        const gY = 0.0;
        const creamWall = new THREE.Color(0xf2ecdf);
        const brownTrim = new THREE.Color(0x785038);
        const patioWhite = new THREE.Color(0xeeece6);
        const tableCol = new THREE.Color(0x4a4e54);
        const chairCol = new THREE.Color(0x6e5442);
        buckets.panel.wallRelief(midE, midN, tE, tN, unitDrop, eaveY, len * 0.5, 0, 0.16, creamWall);
        // Wide low-pitched cream front gable with warm brown roof fascia
        addGablePediment(
          buckets, midE, midN, tE, tN,
          eaveY - 0.12, ridgeY + 0.72,
          len * 0.50, 0.24,
          creamWall, brownTrim, brownTrim,
        );
        // Clean low-poly circular orange-and-white emblem relief in Rooster's gable (no text)
        buckets.trim.wallRelief(midE, midN, tE, tN, eaveY + 0.55, eaveY + 1.95, 0.72, 0.24, 0.30, new THREE.Color(0x282b30));
        buckets.trim.wallRelief(midE, midN, tE, tN, eaveY + 0.62, eaveY + 1.88, 0.65, 0.28, 0.33, patioWhite);
        buckets.panel.wallRelief(midE, midN, tE, tN, eaveY + 0.72, eaveY + 1.78, 0.54, 0.31, 0.36, new THREE.Color(0xdf642a));
        // 4 crisp white-mullioned storefront bays sitting cleanly ABOVE the flat patio floor (0% cutoff!)
        for (const f of [-0.36, -0.13, 0.13, 0.36]) {
          const we = midE + f * len * tE, wn = midN + f * len * tN;
          buckets.trim.wallRelief(we, wn, tE, tN, gY + 0.28, gY + 2.48, 1.55, 0.14, 0.20, patioWhite);
          buckets.glass.wallRelief(we, wn, tE, tN, gY + 0.38, gY + 2.38, 1.44, 0.19, 0.24, new THREE.Color(0x526e82));
          for (const ms of [-0.72, 0, 0.72]) {
            buckets.trim.wallRelief(we + ms * tE, wn + ms * tN, tE, tN, gY + 0.32, gY + 2.42, 0.04, 0.22, 0.27, patioWhite);
          }
        }
        // Full-width 100% FLAT horizontal concrete patio slab + solid white surround wall + slim white pergola + patio tables
        const pHalf = len * 0.48;
        buckets.trim.wallBox(midE, midN, tE, tN, unitDrop, gY + 0.04, pHalf, 0.0, pD, new THREE.Color(0xd8d4cc));
        buckets.trim.wallBox(midE, midN, tE, tN, gY, gY + 0.92, pHalf, pD - 0.14, pD, patioWhite);
        buckets.trim.wallBox(midE - pHalf * tE, midN - pHalf * tN, -nE, -nN, gY, gY + 0.92, pD * 0.5, -0.07, 0.07, patioWhite);
        buckets.trim.wallBox(midE + pHalf * tE, midN + pHalf * tN, -nE, -nN, gY, gY + 0.92, pD * 0.5, -0.07, 0.07, patioWhite);
        // Slim white pergola beam & posts across the patio
        buckets.trim.wallBox(midE, midN, tE, tN, gY + 2.65, gY + 2.80, pHalf, pD - 0.14, pD, patioWhite);
        for (let pk = 0; pk <= 5; pk++) {
          const s = -pHalf + (pk / 5) * pHalf * 2;
          buckets.trim.wallBox(midE + s * tE, midN + s * tN, tE, tN, gY + 0.85, gY + 2.75, 0.06, pD - 0.14, pD, patioWhite);
          buckets.trim.wallBox(midE + s * tE, midN + s * tN, tE, tN, gY + 2.65, gY + 2.76, 0.06, 0.16, pD, patioWhite);
        }
        // 4 outdoor patio tables & chairs inside the white patio enclosure (matching Hanzpo Image 6!)
        for (const f of [-0.34, -0.11, 0.11, 0.34]) {
          const te = midE + f * len * tE + 2.1 * nE, tn = midN + f * len * tN + 2.1 * nN;
          buckets.trim.wallBox(te, tn, tE, tN, gY + 0.72, gY + 0.78, 0.55, -0.45, 0.45, tableCol);
          buckets.trim.wallBox(te, tn, tE, tN, gY + 0.04, gY + 0.72, 0.08, -0.08, 0.08, tableCol);
          for (const cs of [-0.72, 0.72]) {
            buckets.trim.wallBox(te + cs * tE, tn + cs * tN, tE, tN, gY + 0.42, gY + 0.48, 0.24, -0.24, 0.24, chairCol);
            buckets.trim.wallBox(te + cs * tE, tn + cs * tN, tE, tN, gY + 0.04, gY + 0.42, 0.06, -0.06, 0.06, tableCol);
          }
        }
      } else if (nE > 0.65 && nN > 0.15) {
        // NE Back wall facing lot w39606000 (Photo 06): blank dark brown vertical brick + exhaust ducts
        addServiceRearDetails(buckets, x1, y1n, x2, y2n, {
          doorCol: COL_BRICK_DARK,
          acCount: 2,
          doorCount: 1,
          terrain,
          datumY: unitDatum,
        });
      }
    }
  }
  setBucketsYOffset(buckets, 0);
}

// ---------- 7. 158 University Ave W Corner Strip (Tikka Grill, Vision Centre, Popeye's Tower) ----------

function build158CornerStrip(
  byId: Map<string, Building>,
  buckets: PlazaBuckets,
  terrain: Terrain,
): void {
  const bW = byId.get(PLAZA_IDS.corner158West);
  const bM = byId.get(PLAZA_IDS.corner158Mid);
  const bE = byId.get(PLAZA_IDS.corner158East);
  const bldgs = [bW, bM, bE].filter((b): b is Building => !!b);
  if (bldgs.length === 0) return;

  const allPts: Vec2[] = bldgs.flatMap((b) => b.footprint);
  const stats = ringTerrainStats(allPts, terrain);
  const datumY = terrain.isFlat ? 0 : stats.maxY + 0.04;
  const drop = terrain.isFlat ? 0 : Math.min(0, stats.minY - datumY) - 1.8;
  setBucketsYOffset(buckets, datumY);

  const eaveY = 4.15;
  const ridgeY = 5.65;

  const rings158 = [bW, bM].filter((b): b is Building => !!b).map((b) => ensureCCW(b.footprint));
  for (const b of bldgs) {
    const ring = ensureCCW(b.footprint);
    const isWest = b.id === PLAZA_IDS.corner158West;
    const isEastTower = b.id === PLAZA_IDS.corner158East;
    const localEave = isEastTower ? 5.65 : eaveY;
    const localRidge = isEastTower ? 8.35 : ridgeY;

    // Warm cream stucco walls + light split-face stone wainscot base (Photos 04 & 05!)
    addSolidWalls(buckets.panel, ring, drop, 0.72, COL_STONE_BASE, 2.8);
    addSolidWalls(buckets.panel, ring, 0.72, localEave, COL_CREAM_STUCCO, 4.0, false);
    // Cream stucco cornice band
    addSolidWalls(buckets.trim, offsetRing(ring, 0.14), localEave - 0.22, localEave + 0.06, COL_CREAM_STUCCO.clone().multiplyScalar(0.95), 4.0, false);

    if (isEastTower) {
      // Signature Popeye's steep pyramidal brown shingled corner tower (Photo 04!)
      addMansardHipRoof(buckets.roof, ring, localEave, localRidge, 0.35, 3.2, COL_SHINGLE, COL_SHINGLE);
    } else {
      const party158 = makePartyEdgeTest(ring, rings158);
      addMansardHipRoof(buckets.roof, ring, localEave, localRidge, 0.35, 3.0, COL_SHINGLE, COL_ROOF_DECK, party158);
    }

    for (let i = 0; i < ring.length; i++) {
      const [x1, y1n] = ring[i], [x2, y2n] = ring[(i + 1) % ring.length];
      const dx = x2 - x1, dy = y2n - y1n, len = Math.hypot(dx, dy);
      if (len < 4.5) continue;
      const tE = dx / len, tN = dy / len;
      const nE = tN, nN = -tE;
      const midE = (x1 + x2) * 0.5, midN = (y1n + y2n) * 0.5;

      const isFrontUniv = nE > 0.25 && nN < -0.65; // SE facing University Ave W (Photo 04)
      const isRearLot = nE < -0.25 && nN > 0.65;   // NW facing lot w39606000 (Photo 05)
      const isEastPhillip = isEastTower && nE > 0.70; // NE facing Phillip St

      if (isFrontUniv || isRearLot || isEastPhillip) {
        // Both rows of doors share a continuous walk around the Phillip corner.
        const depth = isRearLot ? 3.4 : 4.1;
        buckets.concretePads.push([[x1, y1n], [x2, y2n],
          [x2 + depth * nE, y2n + depth * nN], [x1 + depth * nE, y1n + depth * nN]]);
        // Storefronts on BOTH SE (University Ave) AND NW (parking lot w39606000) sides — glass proud of frame!
        const gY = sampleDoorGroundY(midE, midN, tE, tN, len * 0.4, terrain, datumY);
        const hw = Math.max(1.6, len * 0.44);
        const glassTop = 2.85;
        buckets.trim.wallRelief(midE, midN, tE, tN, gY - 0.12, glassTop + 0.10, hw, 0, 0.09, new THREE.Color(0x2c2f34));
        buckets.glass.wallRelief(midE, midN, tE, tN, gY + 0.22, glassTop, hw - 0.10, 0.08, 0.12, new THREE.Color(0x7092aa));
        const panes = Math.max(3, Math.round((hw * 2) / 1.1));
        for (let m = 1; m < panes; m++) {
          const s = -hw + (m / panes) * hw * 2;
          buckets.trim.wallRelief(midE + s * tE, midN + s * tN, tE, tN, gY + 0.08, glassTop, 0.036, 0.10, 0.15, new THREE.Color(0x2c2f34));
        }
        // Horizontal transom
        buckets.trim.wallRelief(midE, midN, tE, tN, gY + 2.12, gY + 2.18, hw - 0.05, 0.10, 0.15, new THREE.Color(0x2c2f34));
        if (isFrontUniv || isRearLot) {
          const shift = isFrontUniv ? (isWest ? 1.65 : 1.05) : (isWest ? 1.85 : isEastTower ? 1.65 : 0);
          const de = midE + shift * tE, dn = midN + shift * tN;
          const sill = terrain.heightAt(de, dn) + terrain.parkingLift - datumY;
          buckets.trim.wallRelief(de, dn, tE, tN, sill - 0.08, sill + 2.15, 0.66, 0.14, 0.19, COL_DARK_COL);
          buckets.glass.wallRelief(de, dn, tE, tN, sill + 0.07, sill + 2.06, 0.59, 0.19, 0.22, new THREE.Color(0x598097));
          buckets.trim.wallRelief(de + 0.46 * tE, dn + 0.46 * tN, tE, tN, sill + 0.85, sill + 1.24, 0.03, 0.22, 0.28, COL_SILVER_METAL);
        }
        // Authentic tenant fascia bands & window panels matching Hanzpo Images 1 & 5:
        const popeyeBlue = new THREE.Color(0x1652a8);
        const posterCoral = new THREE.Color(0xd85c4a);
        const posterWhite = new THREE.Color(0xf0eee8);
        const visionCyan = new THREE.Color(0x286ca0);
        const blackFascia = new THREE.Color(0x1e2024);
        if (isEastTower) {
          // Popeye's Supplements royal-blue fascia band + bold blue window graphic panels (clean low-poly style, no text!)
          buckets.panel.wallRelief(midE, midN, tE, tN, 3.05, 3.82, hw, 0, 0.12, popeyeBlue);
          if (isEastPhillip) {
            // 4 royal-blue poster panels with white/coral vertical accents along Phillip St
            buckets.panel.wallRelief(midE, midN, tE, tN, gY + 0.55, glassTop - 0.05, hw - 0.12, 0.11, 0.17, popeyeBlue);
            for (const f of [-0.62, -0.21, 0.21, 0.62]) {
              const pe = midE + f * hw * tE, pn = midN + f * hw * tN;
              buckets.trim.wallRelief(pe, pn, tE, tN, gY + 1.10, glassTop - 0.50, 0.36, 0.16, 0.21, f === -0.21 || f === 0.21 ? posterCoral : posterWhite);
            }
            // Signature pink wooden picnic table on Popeye's NE Phillip St corner apron
            const pte = midE + (hw - 0.85) * tE + 1.55 * nE;
            const ptn = midN + (hw - 0.85) * tN + 1.55 * nN;
            const ptY = terrain.heightAt(pte, ptn) + terrain.parkingLift - datumY;
            const pinkCol = new THREE.Color(0xe892a8);
            buckets.trim.wallBox(pte, ptn, tE, tN, ptY + 0.72, ptY + 0.79, 0.92, -0.40, 0.40, pinkCol);
            buckets.trim.wallBox(pte, ptn, tE, tN, ptY + 0.42, ptY + 0.48, 0.92, -0.78, -0.50, pinkCol);
            buckets.trim.wallBox(pte, ptn, tE, tN, ptY + 0.42, ptY + 0.48, 0.92, 0.50, 0.78, pinkCol);
            for (const ls of [-0.62, 0.62]) {
              buckets.trim.wallBox(pte + ls * tE, ptn + ls * tN, tE, tN, ptY, ptY + 0.74, 0.06, -0.68, 0.68, pinkCol);
            }
          } else if (isFrontUniv) {
            // Left royal-blue graphic bay next to storefront entry
            buckets.panel.wallRelief(midE - hw * 0.68 * tE, midN - hw * 0.68 * tN, tE, tN, gY + 0.50, glassTop - 0.05, hw * 0.28, 0.11, 0.17, popeyeBlue);
          }
          // Raised cream rectangular parapet above roofline on University Ave & Phillip St faces
          if (isFrontUniv || isEastPhillip) {
            const pW = Math.min(4.2, len * 0.44);
            buckets.panel.wallRelief(midE, midN, tE, tN, localEave - 0.05, localEave + 1.45, pW, 0, 0.22, new THREE.Color(0xf4eee2));
            buckets.trim.wallRelief(midE, midN, tE, tN, localEave + 1.42, localEave + 1.56, pW + 0.15, 0, 0.28, new THREE.Color(0x8c5a3c));
          } else if (isRearLot) {
            // Brown-trimmed cream gable with blue emblem relief on NW parking-lot face
            addGablePediment(
              buckets, midE, midN, tE, tN,
              localEave - 0.25, localEave + 1.65,
              len * 0.46, 0.24,
              COL_TAN_SIDING, COL_SHINGLE, COL_CREAM_STUCCO,
            );
            buckets.panel.wallRelief(midE, midN, tE, tN, localEave + 0.35, localEave + 1.15, 0.42, 0.24, 0.30, popeyeBlue);
          }
        } else {
          // University Vision Centre & Tandoori Zaika crisp black fascia band (clean low-poly style, no text!)
          buckets.trim.wallRelief(midE, midN, tE, tN, 3.02, 3.72, hw, 0, 0.10, blackFascia);
          if (!isWest && isFrontUniv) {
            // University Vision Centre cyan/blue left graphic window panel
            buckets.panel.wallRelief(midE - hw * 0.56 * tE, midN - hw * 0.56 * tN, tE, tN, gY + 0.25, glassTop - 0.10, hw * 0.36, 0.11, 0.17, visionCyan);
          }
          if (isWest && (isFrontUniv || isRearLot)) {
            addGablePediment(
              buckets, midE, midN, tE, tN,
              localEave - 0.25, localRidge + 0.48,
              len * 0.49, 0.28,
              COL_TAN_SIDING, COL_SHINGLE, COL_CREAM_STUCCO,
            );
            // Solid backing roof extension behind gable so no sky slit appears at the valley
            buckets.roof.wallBox(midE, midN, tE, tN, localEave - 0.25, localRidge + 0.15, len * 0.48, -2.4, 0.22, COL_SHINGLE);
            buckets.panel.wallRelief(midE, midN, tE, tN, localEave + 0.30, localEave + 1.05, 0.38, 0.28, 0.34, new THREE.Color(0xdf642a));
          }
        }
      }
    }
  }
  setBucketsYOffset(buckets, 0);
}

// ---------- 8. Parking Lots (Cut-and-Fill Pads, Mitered Curbs, Yellow Stalls, Parked Cars) ----------

function addParkedCar(
  buckets: PlazaBuckets,
  e: number, n: number,
  fE: number, fN: number,
  style: "sedan" | "hatch" | "suv",
  bodyCol: THREE.Color,
  terrain: Terrain,
  lotOffset: number,
): void {
  const carBuckets = [buckets.car, buckets.trim, buckets.glass, buckets.glow];
  const starts = carBuckets.map((b) => b.pos.length);

  const tE = -fN, tN = fE;
  const isSUV = style === "suv";
  const isHatch = style === "hatch";
  const halfW = isSUV ? 0.92 : 0.86;
  const halfL = isSUV ? 2.15 : isHatch ? 1.86 : 2.08;
  const chassisY0 = isSUV ? 0.28 : 0.22;
  const beltY = isSUV ? 0.92 : 0.76;
  const roofY = isSUV ? 1.56 : isHatch ? 1.34 : 1.30;
  const roofCol = bodyCol.clone().multiplyScalar(1.06);
  const glassCol = new THREE.Color(0x283642);
  const tireCol = new THREE.Color(0x222428);
  const rimCol = new THREE.Color(0xbcc0c6);
  const bumperCol = new THREE.Color(0x2e3136);
  const headLight = new THREE.Color(0xf7f5e8);
  const tailLight = new THREE.Color(0xc8322c);

  buckets.trim.wallBox(e, n, tE, tN, 0.005, 0.011, halfW + 0.08, -(halfL + 0.08), halfL + 0.08, new THREE.Color(0x3a3c40));
  buckets.car.wallBox(e, n, tE, tN, chassisY0, beltY, halfW, -halfL, halfL, bodyCol, roofCol);
  buckets.trim.wallBox(e, n, tE, tN, chassisY0 - 0.04, chassisY0 + 0.20, halfW + 0.02, halfL - 0.14, halfL + 0.04, bumperCol);
  buckets.trim.wallBox(e, n, tE, tN, chassisY0 - 0.04, chassisY0 + 0.20, halfW + 0.02, -(halfL + 0.04), -(halfL - 0.14), bumperCol);

  const cabBack = isSUV ? -halfL + 0.22 : isHatch ? -halfL + 0.26 : -halfL + 0.60;
  const cabFront = isSUV ? halfL - 0.90 : halfL - 0.88;
  const cabHalfW = halfW - 0.11;
  buckets.glass.wallBox(e, n, tE, tN, beltY - 0.02, roofY - 0.08, cabHalfW, cabBack, cabFront, glassCol);
  buckets.car.wallBox(e, n, tE, tN, roofY - 0.09, roofY, cabHalfW - 0.02, cabBack + 0.08, cabFront - 0.08, roofCol, roofCol);

  for (const side of [-1, 1]) {
    const lx = side * (halfW - 0.24);
    buckets.glow.wallBox(e + lx * tE, n + lx * tN, tE, tN, beltY - 0.26, beltY - 0.10, 0.18, halfL - 0.02, halfL + 0.03, headLight);
    buckets.trim.wallBox(e + lx * tE, n + lx * tN, tE, tN, beltY - 0.26, beltY - 0.10, 0.20, -(halfL + 0.03), -(halfL - 0.02), tailLight);
  }

  const wheelR = isSUV ? 0.32 : 0.27;
  const wheelX = halfW - 0.06;
  const wheelFront = halfL - 0.64;
  const wheelRear = -(halfL - 0.64);
  for (const wy of [wheelFront, wheelRear]) {
    for (const side of [-1, 1]) {
      const we = e + side * wheelX * tE + wy * fE;
      const wn = n + side * wheelX * tN + wy * fN;
      buckets.trim.wallBox(we, wn, tE, tN, 0, wheelR * 2, 0.12, -wheelR, wheelR, tireCol);
      buckets.trim.wallBox(we + side * 0.05 * tE, wn + side * 0.05 * tN, tE, tN, wheelR * 0.55, wheelR * 1.45, 0.09, -wheelR * 0.45, wheelR * 0.45, rimCol);
    }
  }

  const gy = terrain.heightAt(e, n) + lotOffset;
  let dhde = 0, dhdn = 0;
  if (!terrain.isFlat) {
    const eps = 1.5;
    dhde = (terrain.heightAt(e + eps, n) - terrain.heightAt(e - eps, n)) / (2 * eps);
    dhdn = (terrain.heightAt(e, n + eps) - terrain.heightAt(e, n - eps)) / (2 * eps);
  }
  for (let bi = 0; bi < carBuckets.length; bi++) {
    const pos = carBuckets[bi].pos;
    for (let idx = starts[bi]; idx < pos.length; idx += 3) {
      const vx = pos[idx];
      const vz = pos[idx + 2];
      pos[idx + 1] += gy + (vx - e) * dhde + (-vz - n) * dhdn;
    }
  }
}

function buildPlazaParking(
  plazaLots: ParkingLot[],
  nearBuildings: Building[],
  nearPaths: Path[],
  pavement: PavementIndex,
  terrain: Terrain,
  buckets: PlazaBuckets,
): void {
  const rand = rng(1702026);
  const LOT_OFFSET = terrain.parkingLift;
  const asphaltCol = new THREE.Color(0x66696e);
  const yellowLine = new THREE.Color(0xe5c349); // Street View confirms YELLOW stall lines throughout the Plaza!
  const blueBay = new THREE.Color(0x2f74c0);
  const stopCol = new THREE.Color(0xd0ccc3);

  const carPalette = [
    new THREE.Color(0x2e333a),
    new THREE.Color(0x4b5868),
    new THREE.Color(0xd5d8dc),
    new THREE.Color(0xf0efe9),
    new THREE.Color(0x1f2226),
    new THREE.Color(0x9a2e2c),
    new THREE.Color(0x2d4a6e),
    new THREE.Color(0x485e4c),
    new THREE.Color(0x9c9384),
  ];
  const carStyles: ("sedan" | "hatch" | "suv")[] = ["suv", "sedan", "hatch", "suv", "sedan"];

  for (let li = 0; li < plazaLots.length; li++) {
    const lot = plazaLots[li];
    const ring = ensureCCW(lot.footprint);
    const holes = lot.holes ?? [];

    addLotSurface(buckets.asphalt, lot, terrain, asphaltCol);

    const placedStalls: { x: number; y: number; inE: number; inN: number }[] = [];
    const parkedCars: Vec2[] = [];

    const edges = ring
      .map((p1, i) => {
        const p2 = ring[(i + 1) % ring.length];
        const dx = p2[0] - p1[0], dy = p2[1] - p1[1], len = Math.hypot(dx, dy);
        return { x1: p1[0], y1: p1[1], dx, dy, len };
      })
      .filter((e) => e.len >= 6.5)
      .sort((a, b) => b.len - a.len);

    const insideLot = (px: number, py: number) =>
      pointInRing(px, py, ring) && !holes.some((h) => pointInRing(px, py, h));

    for (const edge of edges) {
      const tE = edge.dx / edge.len, tN = edge.dy / edge.len;
      const inE = -tN, inN = tE;

      const edgeMidE = edge.x1 + edge.dx * 0.5, edgeMidN = edge.y1 + edge.dy * 0.5;
      if (pavement.inPath(edgeMidE, edgeMidN, isAnyRoad, 0.9)) continue;

      const stallW = 2.65;
      const stallD = 4.75;
      const count = Math.floor((edge.len - 2.0) / stallW);
      if (count < 2) continue;

      const startOff = (edge.len - count * stallW) * 0.5;
      const validIndices: number[] = [];

      const lineClear = (baseE: number, baseN: number): boolean => {
        for (const d of [0.30, 1.65, 3.1, stallD - 0.12]) {
          const px = baseE + d * inE, py = baseN + d * inN;
          if (!insideLot(px, py)) return false;
          if (pavement.inPath(px, py, isWalkway, 0.25)) return false;
          if (pavement.inPath(px, py, isAnyRoad, 0.15)) return false;
          if (nearBuildings.some((b) => pointInRing(px, py, b.footprint) || distToRing(px, py, b.footprint) < 0.7)) return false;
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

        if (pavement.inPath(cE, cN, isWalkway, 1.0)) continue;
        if (nearBuildings.some((b) => {
          const minClr = b.id === PLAZA_IDS.mollys ? 3.8 : 1.6;
          return pointInRing(cE, cN, b.footprint) || distToRing(cE, cN, b.footprint) < minClr;
        })) continue;
        if (nearPaths.some((r) => (r.kind === "arterial" || r.kind === "road") && distToPolyline(cE, cN, r.points) < 6.4)) continue;
        if (nearPaths.some((r) => r.kind === "service" && distToPolyline(cE, cN, r.points) < 3.4)) continue;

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

      for (const k of validIndices) {
        const sLeft = startOff + k * stallW;
        const sCenter = sLeft + stallW * 0.5;
        const sRight = sLeft + stallW;

        const lBaseE = edge.x1 + sLeft * tE, lBaseN = edge.y1 + sLeft * tN;
        addDrapedStripe(
          buckets.paint,
          lBaseE + 0.25 * inE, lBaseN + 0.25 * inN,
          lBaseE + stallD * inE, lBaseN + stallD * inN,
          0.055, terrain, LOT_OFFSET + 0.014, yellowLine, 3,
        );
        if (!validSet.has(k + 1)) {
          const rBaseE = edge.x1 + sRight * tE, rBaseN = edge.y1 + sRight * tN;
          addDrapedStripe(
            buckets.paint,
            rBaseE + 0.25 * inE, rBaseN + 0.25 * inN,
            rBaseE + stallD * inE, rBaseN + stallD * inN,
            0.055, terrain, LOT_OFFSET + 0.014, yellowLine, 3,
          );
        }

        // Low concrete wheel stop
        const wsE = edge.x1 + sCenter * tE + 0.85 * inE;
        const wsN = edge.y1 + sCenter * tN + 0.85 * inN;
        const wsY = terrain.heightAt(wsE, wsN) + LOT_OFFSET;
        buckets.trim.wallBox(wsE, wsN, tE, tN, wsY - 0.04, wsY + 0.11, 0.82, -0.10, 0.10, stopCol);

        // Occasional accessible blue stall marker
        if (k === validIndices[0] && edge.len > 25) {
          const bBaseE = edge.x1 + sCenter * tE, bBaseN = edge.y1 + sCenter * tN;
          addDrapedStripe(
            buckets.paint,
            bBaseE + 1.55 * inE, bBaseN + 1.55 * inN,
            bBaseE + 3.00 * inE, bBaseN + 3.00 * inN,
            0.72, terrain, LOT_OFFSET + 0.012, blueBay, 2,
          );
        }

        // Busy student plaza: park cars in ~62% of valid stalls (matching Hanzpo Images 1, 4, 6!)
        const cE = edge.x1 + sCenter * tE + (stallD * 0.54) * inE;
        const cN = edge.y1 + sCenter * tN + (stallD * 0.54) * inN;
        if (rand() < 0.62 && parkedCars.every(([pe, pn]) => Math.hypot(pe - cE, pn - cN) > 4.6)) {
          parkedCars.push([cE, cN]);
          const backedIn = rand() < 0.38;
          const fE = backedIn ? inE : -inE;
          const fN = backedIn ? inN : -inN;
          const col = carPalette[Math.floor(rand() * carPalette.length)];
          const style = carStyles[Math.floor(rand() * carStyles.length)];
          addParkedCar(buckets, cE, cN, fE, fN, style, col, terrain, LOT_OFFSET);
        }
      }
    }
  }
}

// ---------- 9. Surveyed Trees, Shrubs & Plaza Lampposts ----------

function buildPlazaProps(
  nearBuildings: Building[],
  nearPaths: Path[],
  plazaLots: ParkingLot[],
  terrain: Terrain,
  buckets: PlazaBuckets,
): void {
  const rand = rng(1708826);
  const bury = terrain.isFlat ? 0 : 0.30;

  const isClear = (e: number, n: number, bldgClear: number, pathClear: number, lotClear = 1.0): boolean => {
    for (const b of nearBuildings) {
      if (pointInRing(e, n, b.footprint) || distToRing(e, n, b.footprint) < bldgClear) return false;
    }
    for (const lot of plazaLots) {
      if (pointInRing(e, n, lot.footprint) || distToRing(e, n, lot.footprint) < lotClear) return false;
    }
    for (const p of nearPaths) {
      const clear =
        p.kind === "arterial" ? pathClear + 6.8 :
        p.kind === "road" ? pathClear + 4.5 :
        p.kind === "service" ? pathClear + 3.0 :
        p.kind === "cycleway" || p.surface === "asphalt" ? pathClear + 2.2 :
        pathClear + 1.4;
      if (distToPolyline(e, n, p.points) < clear) return false;
    }
    return true;
  };

  const trunkCol = new THREE.Color(0x634b38);
  const pineGreen = new THREE.Color(0x3f6a3c);
  const spruceGreen = new THREE.Color(0x3a6144);
  const broadPalette = [
    new THREE.Color(0x4b773c),
    new THREE.Color(0x5a8644),
    new THREE.Color(0x3f6b35),
    new THREE.Color(0x6c9049),
  ];
  const shrubCol = new THREE.Color(0x466e36);

  const settle = (e: number, n: number, bClr = 1.0, pClr = 0.6, lClr = 0.5): Vec2 | null => {
    if (isClear(e, n, bClr, pClr, lClr)) return [e, n];
    for (const r of [0.75, 1.5, 2.25, 3.0]) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const pe = e + Math.cos(a) * r, pn = n + Math.sin(a) * r;
        if (isClear(pe, pn, bClr, pClr, lClr)) return [pe, pn];
      }
    }
    return null;
  };

  const vary = (c: THREE.Color) => c.clone().offsetHSL((rand() - 0.5) * 0.03, 0, (rand() - 0.5) * 0.07);

  // 1. Surveyed trees only (zero random scatter!)
  for (const t of PLAZA_TREES) {
    const spot = settle(t.e, t.n, 1.1, 0.7, 0.5);
    if (!spot) continue;
    const [e, n] = spot;
    const gy = terrain.heightAt(e, n);
    const H = t.h;

    if (t.kind === "pine") {
      const trunkTop = gy + H * 0.8;
      buckets.trim.prism(e, n, gy - bury, trunkTop, 0.28, 0.15, 7, trunkCol, false);
      for (let k = 0; k < 8; k++) {
        const f = k / 7;
        const y = gy + H * (0.36 + f * 0.56);
        const spread = H * (0.20 - f * 0.10);
        const ang = rand() * Math.PI * 2, off = spread * (0.3 + rand() * 0.6);
        const r = H * (0.17 - f * 0.07) * (0.8 + rand() * 0.4);
        buckets.foliage.canopyBlob(e + Math.cos(ang) * off, y, n + Math.sin(ang) * off, r, r * 0.6, r * 0.85, vary(pineGreen));
      }
    } else if (t.kind === "spruce") {
      // Lush 4-tiered natural conifer silhouette (matches Street View blue-green spruces!)
      buckets.trim.prism(e, n, gy - bury, gy + 1.3, 0.22, 0.16, 6, trunkCol, false);
      const tiers = 4;
      for (let k = 0; k < tiers; k++) {
        const f = k / tiers;
        const y0 = gy + 0.8 + f * (H - 1.4) * 0.72;
        const y1 = gy + 0.8 + (f + 0.44) * (H - 1.0);
        const rBot = H * (0.25 - f * 0.055);
        const rTop = k === tiers - 1 ? 0.06 : rBot * 0.26;
        buckets.foliage.prism(e, n, y0, Math.min(gy + H, y1), rBot, rTop, 8, vary(spruceGreen), true);
      }
    } else {
      const trunkH = H * (t.kind === "young" ? 0.40 : 0.35);
      const rMain = H * (t.kind === "young" ? 0.30 : 0.32);
      buckets.trim.prism(e, n, gy - bury, gy + trunkH, t.kind === "young" ? 0.09 : 0.22, 0.12, 6, trunkCol, false);
      const baseCol = broadPalette[Math.floor(rand() * broadPalette.length)];
      buckets.foliage.canopyBlob(e, gy + trunkH + rMain * 0.85, n, rMain, rMain * 0.82, rMain, baseCol);
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2 + rand() * 0.8;
        const dist = rMain * (0.45 + rand() * 0.25);
        const sr = rMain * (0.58 + rand() * 0.2);
        buckets.foliage.canopyBlob(
          e + Math.cos(ang) * dist,
          gy + trunkH + rMain * (0.55 + rand() * 0.55),
          n + Math.sin(ang) * dist,
          sr, sr * 0.78, sr,
          vary(baseCol),
        );
      }
    }
  }

  // 2. Surveyed low shrubs in planter beds & islands
  for (const s of PLAZA_SHRUBS) {
    const spot = settle(s.e, s.n, 0.7, 0.6, 0.35);
    if (!spot) continue;
    const [e, n] = spot;
    const gy = terrain.heightAt(e, n);
    buckets.foliage.canopyBlob(e, gy + s.h * 0.45, n, s.r, s.h * 0.52, s.r * 0.92, vary(shrubCol));
  }

  // 3. Tall dark-bronze plaza pole lights on concrete bases (Photos 09, 15, 19, 23), oriented toward nearest road/aisle!
  const poleCol = new THREE.Color(0x3a322c);
  const baseCol = new THREE.Color(0xc5c1b8);
  const warmGlow = new THREE.Color(0xfff0be);
  const placedLamps: Vec2[] = [];
  const nearRoadsOnly = nearPaths.filter((p) => isAnyRoad(p.kind));

  const closestRoadDir = (px: number, py: number, fallbackE: number, fallbackN: number): Vec2 => {
    let bestD2 = 28 * 28;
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
      if (midE < PLAZA_MIN_E + 10 || midE > PLAZA_MAX_E - 10 || midN < PLAZA_MIN_N + 10 || midN > PLAZA_MAX_N - 10) continue;

      const tE = dx / len, tN = dy / len;
      const nE = tN, nN = -tE;
      const side = i % 2 === 0 ? 1 : -1;
      const lx = midE + nE * 2.2 * side, ly = midN + nN * 2.2 * side;

      if (placedLamps.every(([e, n]) => Math.hypot(e - lx, n - ly) > 26) && isClear(lx, ly, 3.2, 1.9, 1.0)) {
        placedLamps.push([lx, ly]);
        const gy = terrain.heightAt(lx, ly);
        const [aimE, aimN] = closestRoadDir(lx, ly, midE, midN);
        const ltE = -aimN, ltN = aimE;
        buckets.trim.prism(lx, ly, gy - bury, gy + 0.78, 0.24, 0.22, 8, baseCol, true);
        buckets.trim.prism(lx, ly, gy + 0.78, gy + 5.6, 0.09, 0.065, 6, poleCol, false);
        buckets.trim.wallBox(lx, ly, ltE, ltN, gy + 5.48, gy + 5.64, 0.15, 0, 0.80, poleCol);
        buckets.glow.wallBox(lx, ly, ltE, ltN, gy + 5.44, gy + 5.50, 0.13, 0.40, 0.76, warmGlow);
      }
    }
  }
}

// ---------- 10. Lawn grass tufts ----------

function buildPlazaGrass(
  nearBuildings: Building[],
  plazaLots: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
): THREE.InstancedMesh | null {
  const rand = rng(170511);
  const SPACING = 0.85;
  const base = new THREE.Color(0x7fa35a);
  const tmpCol = new THREE.Color();

  // Spatial grid of padded building & lot footprints so each grass cell only tests overlapping polygons.
  type PadPoly = { ring: Vec2[]; minX: number; maxX: number; minY: number; maxY: number; padSq: number; checkInside: boolean };
  const CELL = 16;
  const gCols = Math.ceil((PLAZA_MAX_E - PLAZA_MIN_E + 2) / CELL) + 1;
  const gRows = Math.ceil((PLAZA_MAX_N - PLAZA_MIN_N + 2) / CELL) + 1;
  const grid: (PadPoly[] | null)[] = new Array(gCols * gRows).fill(null);

  const insertPoly = (ring: Vec2[], pad: number, checkInside: boolean) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < ring.length; i++) {
      const x = ring[i][0], y = ring[i][1];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    const item: PadPoly = {
      ring,
      minX: minX - pad, maxX: maxX + pad,
      minY: minY - pad, maxY: maxY + pad,
      padSq: pad * pad,
      checkInside,
    };
    const c0 = Math.max(0, Math.floor((item.minX - PLAZA_MIN_E) / CELL));
    const c1 = Math.min(gCols - 1, Math.floor((item.maxX - PLAZA_MIN_E) / CELL));
    const r0 = Math.max(0, Math.floor((item.minY - PLAZA_MIN_N) / CELL));
    const r1 = Math.min(gRows - 1, Math.floor((item.maxY - PLAZA_MIN_N) / CELL));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const idx = r * gCols + c;
        let bucket = grid[idx];
        if (!bucket) { bucket = []; grid[idx] = bucket; }
        bucket.push(item);
      }
    }
  };

  for (const lot of plazaLots) insertPoly(lot.footprint, 0.45, false);
  for (const b of nearBuildings) insertPoly(b.footprint, b.id === PLAZA_IDS.roosters ? 5.2 : 2.55, true);
  for (const pad of pavement.concretePads) insertPoly(pad, 0.35, true);

  const blocked = (e: number, n: number): boolean => {
    // Avoid double-density overlap with UWP's existing grass bbox (E >= 430 && N <= 180)
    if (e >= 430 && n <= 180) return true;
    // Keep Plaza grass off Engineering 7's south concrete plaza (E: 278..328, N: 210..244)
    if (e >= 278 && e <= 328 && n >= 210 && n <= 244) return true;
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.40)) return true;
    if (pavement.inParking(e, n)) return true;
    const gc = Math.floor((e - PLAZA_MIN_E) / CELL);
    const gr = Math.floor((n - PLAZA_MIN_N) / CELL);
    if (gc >= 0 && gc < gCols && gr >= 0 && gr < gRows) {
      const list = grid[gr * gCols + gc];
      if (list) {
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          if (e < p.minX || e > p.maxX || n < p.minY || n > p.maxY) continue;
          if (p.checkInside && pointInRing(e, n, p.ring)) return true;
          if (distSqToRing(e, n, p.ring) < p.padSq) return true;
        }
      }
    }
    return false;
  };

  const maxTufts = Math.ceil((PLAZA_MAX_E - PLAZA_MIN_E) / SPACING) * Math.ceil((PLAZA_MAX_N - PLAZA_MIN_N) / SPACING);
  const matBuf = new Float32Array(maxTufts * 16);
  const colBuf = new Float32Array(maxTufts * 3);
  let count = 0;

  for (let e = PLAZA_MIN_E; e < PLAZA_MAX_E; e += SPACING) {
    for (let n = PLAZA_MIN_N; n < PLAZA_MAX_N; n += SPACING) {
      const pe = e + rand() * SPACING, pn = n + rand() * SPACING;
      if (blocked(pe, pn)) continue;
      const s = 0.75 + rand() * 0.55;
      const rotY = rand() * Math.PI;
      const sy = s * (0.8 + rand() * 0.45);
      const y = terrain.heightAt(pe, pn) - 0.02;
      const cosR = Math.cos(rotY), sinR = Math.sin(rotY);

      const mOff = count * 16;
      matBuf[mOff] = cosR * s;
      matBuf[mOff + 2] = -sinR * s;
      matBuf[mOff + 5] = sy;
      matBuf[mOff + 8] = sinR * s;
      matBuf[mOff + 10] = cosR * s;
      matBuf[mOff + 12] = pe;
      matBuf[mOff + 13] = y;
      matBuf[mOff + 14] = -pn;
      matBuf[mOff + 15] = 1;

      tmpCol.copy(base).offsetHSL((rand() - 0.5) * 0.04, (rand() - 0.5) * 0.1, (rand() - 0.5) * 0.12);
      const cOff = count * 3;
      colBuf[cOff] = tmpCol.r;
      colBuf[cOff + 1] = tmpCol.g;
      colBuf[cOff + 2] = tmpCol.b;
      count++;
    }
  }
  if (count === 0) return null;

  const pos: number[] = [];
  const col: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const ca = Math.cos(a) * 0.09, sa = Math.sin(a) * 0.09;
    const lean = (k - 1) * 0.05;
    const tip: [number, number, number] = [lean * sa, 0.2, lean * ca];
    pos.push(-ca, 0, -sa, ca, 0, sa, tip[0], tip[1], tip[2]);
    pos.push(ca, 0, sa, -ca, 0, -sa, tip[0], tip[1], tip[2]);
    for (let t = 0; t < 2; t++) col.push(0.92, 0.92, 0.92, 0.92, 0.92, 0.92, 1.1, 1.1, 1.1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const nrm = geo.getAttribute("normal");
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0);

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  (mesh.instanceMatrix.array as Float32Array).set(matBuf.subarray(0, count * 16));
  mesh.instanceColor = new THREE.InstancedBufferAttribute(colBuf.slice(0, count * 3), 3);
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor.needsUpdate = true;
  mesh.name = "plaza-grass";
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

// ---------- Procedural textures (Street-View matched) ----------

/** Vertical-scored split-face brown masonry brick texture (exact match to University Shops Plaza walls!). */
function createVerticalScoredBrickTexture(aniso: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const rand = rng(1701);

  g.fillStyle = "#c8c0b6";
  g.fillRect(0, 0, S, S);
  const rows = 16, cols = 12;
  const bh = S / rows, bw = S / cols;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const v = Math.round(230 + (rand() - 0.5) * 28);
      g.fillStyle = `rgb(${v},${v - 5},${v - 9})`;
      g.fillRect(col * bw + 1.5, r * bh + 1.0, bw - 3.0, bh - 2.0);
      // Signature vertical fluted grooves on plaza masonry blocks
      g.fillStyle = "rgba(55,40,32,0.16)";
      g.fillRect(col * bw + bw * 0.45, r * bh + 1.0, 1.5, bh - 2.0);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(aniso, 8);
  return tex;
}

/** Horizontal clapboard lap-siding texture (matches University Shops Plaza overhang fascia & gables!). */
function createHorizontalSidingTexture(aniso: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  g.fillStyle = "#eeeeee";
  g.fillRect(0, 0, S, S);

  const plank = 16;
  for (let y = 0; y < S; y += plank) {
    g.fillStyle = "rgba(255,255,255,0.22)";
    g.fillRect(0, y, S, 3);
    g.fillStyle = "rgba(50,44,36,0.22)";
    g.fillRect(0, y + plank - 3, S, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(aniso, 8);
  return tex;
}

/** Warm asphalt shingle roof texture (matches University Shops Plaza mansard & pitched roofs!). */
function createShingleRoofTexture(aniso: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const rand = rng(1709);

  g.fillStyle = "#d8d4ce";
  g.fillRect(0, 0, S, S);
  const rows = 20, cols = 8;
  const rh = S / rows, cw = S / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const v = Math.round(224 + (rand() - 0.5) * 32);
      g.fillStyle = `rgb(${v},${v - 3},${v - 6})`;
      g.fillRect(col * cw + off + 1, r * rh + 1, cw - 2, rh - 2);
    }
    g.fillStyle = "rgba(35,28,22,0.24)";
    g.fillRect(0, (r + 1) * rh - 1.5, S, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(aniso, 8);
  return tex;
}

function createSubtleStuccoTexture(aniso: number): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  const rand = rng(1580);
  g.fillStyle = "#eceae4";
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 1600; i++) {
    const v = Math.round(230 + (rand() - 0.5) * 26);
    g.fillStyle = `rgba(${v},${v},${v},0.45)`;
    g.fillRect(rand() * S, rand() * S, 3, 3);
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
  grad.addColorStop(1, "#9ab2c6");
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  g.fillStyle = "rgba(255, 255, 255, 0.28)";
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

export function buildPlazaLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain = Terrain.flat(),
  _lotHeights: Map<string, number> = new Map(),
  maxAnisotropy = 8,
): { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string> } {
  const wantedIds = new Set<string>([
    PLAZA_IDS.swWing,
    PLAZA_IDS.swAnnex,
    PLAZA_IDS.westPad,
    PLAZA_IDS.westCenter,
    ...PLAZA_IDS.northStrip,
    PLAZA_IDS.mollys,
    PLAZA_IDS.centerSpine,
    PLAZA_IDS.souperHotPot,
    PLAZA_IDS.auntys,
    PLAZA_IDS.shawerma,
    PLAZA_IDS.roosters,
    PLAZA_IDS.corner158West,
    PLAZA_IDS.corner158Mid,
    PLAZA_IDS.corner158East,
  ]);

  const byId = new Map<string, Building>();
  for (const b of world.buildings) {
    if (wantedIds.has(b.id)) byId.set(b.id, b);
  }

  const nearBuildings = world.buildings.filter((b) => {
    const [cx, cy] = centroid(b.footprint);
    return cx >= PLAZA_MIN_E - 50 && cx <= PLAZA_MAX_E + 50 && cy >= PLAZA_MIN_N - 50 && cy <= PLAZA_MAX_N + 50;
  });
  const nearPaths = world.paths.filter((p) =>
    p.points.some(([x, y]) => x >= PLAZA_MIN_E - 25 && x <= PLAZA_MAX_E + 25 && y >= PLAZA_MIN_N - 25 && y <= PLAZA_MAX_N + 25),
  );
  const plazaLots = parking.filter((lot) => PLAZA_PARKING_IDS.has(lot.id));

  const buckets: PlazaBuckets = {
    concretePads: pavement.concretePads,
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

  const group = new THREE.Group();
  group.name = "university-shops-plaza-district";

  buildSWWing(byId.get(PLAZA_IDS.swWing), byId.get(PLAZA_IDS.swAnnex), buckets, terrain);
  buildWestPad(byId.get(PLAZA_IDS.westPad), buckets, terrain);
  buildWestCenterStrip(byId.get(PLAZA_IDS.westCenter), buckets, terrain);
  buildNorthStripAndMollys(byId, buckets, terrain);
  buildCenterSpine(byId.get(PLAZA_IDS.centerSpine), byId.get(PLAZA_IDS.souperHotPot), buckets, terrain);
  buildSEWing(byId, buckets, terrain);
  build158CornerStrip(byId, buckets, terrain);

  buildPlazaParking(plazaLots, nearBuildings, nearPaths, pavement, terrain, buckets);
  buildPlazaProps(nearBuildings, nearPaths, plazaLots, terrain, buckets);

  const mats: Record<keyof PlazaMeshes, THREE.Material> = {
    brick: new THREE.MeshStandardMaterial({
      map: createVerticalScoredBrickTexture(maxAnisotropy),
      roughness: 0.92,
      vertexColors: true,
    }),
    siding: new THREE.MeshStandardMaterial({
      map: createHorizontalSidingTexture(maxAnisotropy),
      roughness: 0.85,
      metalness: 0.05,
      vertexColors: true,
    }),
    panel: new THREE.MeshStandardMaterial({
      map: createSubtleStuccoTexture(maxAnisotropy),
      roughness: 0.88,
      metalness: 0.04,
      vertexColors: true,
    }),
    trim: new THREE.MeshStandardMaterial({
      roughness: 0.86,
      metalness: 0.06,
      vertexColors: true,
    }),
    glass: new THREE.MeshStandardMaterial({
      map: createGlassSheenTexture(maxAnisotropy),
      emissive: new THREE.Color(0x283a48),
      emissiveIntensity: 0.42,
      roughness: 0.24,
      metalness: 0.12,
      vertexColors: true,
    }),
    roof: new THREE.MeshStandardMaterial({
      map: createShingleRoofTexture(maxAnisotropy),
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

  for (const key of Object.keys(mats) as (keyof PlazaMeshes)[]) {
    const geo = buckets[key].toGeometry();
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, mats[key]);
    mesh.name = `plaza-${key}`;
    mesh.castShadow = key !== "glow" && key !== "asphalt" && key !== "paint";
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  const grass = buildPlazaGrass(nearBuildings, plazaLots, pavement, terrain);
  if (grass) group.add(grass);

  return {
    group,
    handledIds: new Set(byId.keys()),
    handledParkingIds: new Set(plazaLots.map((l) => l.id)),
  };
}
