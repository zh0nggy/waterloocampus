import * as THREE from "three";
import type { Building, ParkingLot, Path, Railway, Vec2, WorldData } from "@wc/shared";
import { forEachCurbRun, MASK_ALL_PATHS, MASK_ANY_ROAD, type PavementIndex } from "../pavement";
import { Terrain } from "../terrain";

// University of Waterloo Station Bus Terminus (Transit Plaza) OSM building IDs
const CANOPY_IDS = new Set<string>([
  "w1035250376", // West-North-West bay canopy
  "w1035250377", // West-North-East bay canopy
  "w1035250378", // West-South long bay canopy (~61 m)
  "w1035250380", // East-North-West bay canopy
  "w1035250381", // East-North-East bay canopy
  "w1035250382", // East-South-East bay canopy
  "w1035250383", // East-South-West bay canopy (front of AVRIL)
]);

const AVRIL_ID = "w731803685"; // Autonomous Vehicle Research and Intelligence Lab

const TERMINUS_PARKING_IDS = new Set<string>([
  "w175811073", // Paved/gravel lot east of AVRIL, south of east bus canopies
]);

// Bounding box for the Bus Terminus district (local campus metres)
const TERM_MIN_E = 115, TERM_MAX_E = 395, TERM_MIN_N = 345, TERM_MAX_N = 522;

// Transit Plaza Road axis (origin at west end of bus bays, +u toward Phillip St ENE, +v toward NNW)
const TPR_OX = 137.4, TPR_ON = 365.0;
const TPR_UX = 0.8841, TPR_UN = 0.4672;
const TPR_VX = -0.4672, TPR_VN = 0.8841;
const TPR_YAW = Math.atan2(TPR_UN, TPR_UX); // ~0.486 rad (~27.85 deg CCW from East)

function tprToEN(u: number, v: number): Vec2 {
  return [TPR_OX + u * TPR_UX + v * TPR_VX, TPR_ON + u * TPR_UN + v * TPR_VN];
}

function enToTpr(e: number, n: number): Vec2 {
  const de = e - TPR_OX, dn = n - TPR_ON;
  return [de * TPR_UX + dn * TPR_UN, de * TPR_VX + dn * TPR_VN];
}

type TreeKind = "pine" | "spruce" | "columnar" | "broad" | "young";

/**
 * Street-View & satellite surveyed real trees around the UW Station Bus Terminus.
 * Sources: panos v-_98-9HsKZcaR2EaLvsJg (2025-05), qOIz-Uldw1-Ae86R9uhAbg (2025-05),
 * tsXAp4fR5bYCZcwZWHLaWg (2025-05), mhTjioA0Hq-YN4hM6i0TGQ (2025-05), dZFzmhDQ305eDFhsq3BqWQ (2019-07).
 */
const TERMINUS_TREES: { e: number; n: number; kind: TreeKind; h: number; note: string }[] = [
  // SE corner of Phillip St & Transit Plaza Rd (east of lot w175811073)
  { e: 363.0, n: 462.0, kind: "broad", h: 12.4, note: "qOIz-Uldw1-Ae86R9uhAbg 2025-05" },
  { e: 366.5, n: 447.0, kind: "pine", h: 14.2, note: "tsXAp4fR5bYCZcwZWHLaWg 2025-05" },
  { e: 372.5, n: 451.0, kind: "pine", h: 10.6, note: "tsXAp4fR5bYCZcwZWHLaWg 2025-05" },
  { e: 379.5, n: 437.5, kind: "broad", h: 9.2, note: "tsXAp4fR5bYCZcwZWHLaWg 2025-05" },
  // NE corner of Phillip St & Transit Plaza Rd (north of GRT totem)
  { e: 344.5, n: 503.5, kind: "broad", h: 8.8, note: "mhTjioA0Hq-YN4hM6i0TGQ 2025-05" },
  { e: 339.0, n: 508.5, kind: "pine", h: 10.8, note: "mhTjioA0Hq-YN4hM6i0TGQ 2025-05" },
  { e: 333.5, n: 513.5, kind: "pine", h: 13.4, note: "mhTjioA0Hq-YN4hM6i0TGQ 2025-05" },
  // South of AVRIL & along south edge of lot w175811073
  { e: 263.5, n: 377.0, kind: "young", h: 5.4, note: "satellite + dZFzmhDQ305eDFhsq3BqWQ 2019-07" },
  { e: 288.0, n: 388.0, kind: "broad", h: 7.4, note: "satellite + dZFzmhDQ305eDFhsq3BqWQ 2019-07" },
  { e: 306.0, n: 394.5, kind: "broad", h: 8.2, note: "dZFzmhDQ305eDFhsq3BqWQ 2019-07" },
  { e: 337.5, n: 413.0, kind: "broad", h: 7.8, note: "dZFzmhDQ305eDFhsq3BqWQ 2019-07" },
  // Central intersection landscaped islands
  { e: 243.5, n: 377.5, kind: "young", h: 4.8, note: "satellite z19" },
  { e: 229.0, n: 382.5, kind: "young", h: 4.2, note: "satellite z19" },
];

/**
 * Street-View-only BEG Test Hut just south of AVRIL (visible on satellite z19 & roadmap).
 */
const BEG_TEST_HUT = {
  e: 274.2,
  n: 380.8,
  len: 5.8,
  wid: 3.8,
  wallH: 2.6,
  ridgeH: 3.6,
  yaw: TPR_YAW,
  note: "Maps Static satellite z19 / roadmap 2026",
};

/**
 * Concrete boarding platform slabs beneath the 4 bus terminus bay clusters.
 * Spans from road curb outer edge (|v|=4.26 m) to cycleway inner edge (|v|=10.65 m).
 */
const PLATFORM_SLABS: { u0: number; u1: number; v0: number; v1: number; curbV: number }[] = [
  { u0: -6.0, u1: 77.8, v0: 4.26, v1: 10.85, curbV: 4.26 },   // West-North (w1035250376 + w1035250377)
  { u0: 15.0, u1: 77.8, v0: -10.85, v1: -4.26, curbV: -4.26 }, // West-South (w1035250378)
  { u0: 122.8, u1: 206.4, v0: 4.26, v1: 10.85, curbV: 4.26 },  // East-North (w1035250380 + w1035250381)
  { u0: 122.8, u1: 206.4, v0: -10.85, v1: -4.26, curbV: -4.26 }, // East-South (w1035250383 + w1035250382)
];

/**
 * Street-View-verified GRT wayfinding totems at both ends of the bus terminus
 * (panos v-_98-9HsKZcaR2EaLvsJg 2025-05 & CAoSHENJQUJJaENtMU0wWjYxTVJ6RkI2X0xLNnBaVjI. 2026-10).
 */
const GRT_TOTEMS: { u: number; v: number; yaw: number; note: string }[] = [
  { u: 247.8, v: 9.2, yaw: TPR_YAW + Math.PI * 0.5, note: "v-_98-9HsKZcaR2EaLvsJg 2025-05" },
  { u: -11.5, v: 6.4, yaw: TPR_YAW + Math.PI * 0.5, note: "CAoSHENJQUJJaENtMU0wWjYxTVJ6RkI2X0xLNnBaVjI. 2026-10" },
];

/**
 * Street-View-verified double-arm T-truss silver Transit Plaza lampposts along both sides of Transit Plaza Rd
 * (panos v-_98-9HsKZcaR2EaLvsJg 2025-05 & CAoSHENJQUJJaENtMU0wWjYxTVJ6RkI2X0xLNnBaVjI. 2026-10).
 */
const PLAZA_LAMP_UVS: { u: number; v: number }[] = [
  { u: -14.0, v: 5.5 },
  { u: 36.0, v: 5.5 },
  { u: 36.0, v: -5.5 },
  { u: 80.5, v: 5.5 },
  { u: 80.5, v: -5.5 },
  { u: 120.5, v: 5.5 },
  { u: 120.5, v: -5.5 },
  { u: 164.6, v: 5.5 },
  { u: 164.6, v: -5.5 },
  { u: 208.5, v: 5.5 },
  { u: 208.5, v: -5.5 },
  { u: 241.5, v: 5.5 },
  { u: 241.5, v: -5.5 },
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
    uOff = 0,
    vOff = 0,
  ): void {
    this.tri(a, b, c, col, [uOff, vOff], [uOff + uSpan, vOff], [uOff + uSpan, vOff + vSpan]);
    this.tri(a, c, d, col, [uOff, vOff], [uOff + uSpan, vOff + vSpan], [uOff, vOff + vSpan]);
  }

  box(
    cx: number, cy: number, cz: number,
    sx: number, sy: number, sz: number,
    yaw: number,
    col: THREE.Color,
    uScale = 1,
    vScale = 1,
  ): void {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const pt = (lx: number, ly: number, lz: number): [number, number, number] => [
      cx + lx * c + lz * s,
      cy + ly,
      cz - lx * s + lz * c,
    ];
    const p000 = pt(-hx, -hy, -hz), p100 = pt(hx, -hy, -hz);
    const p110 = pt(hx, hy, -hz), p010 = pt(-hx, hy, -hz);
    const p001 = pt(-hx, -hy, hz), p101 = pt(hx, -hy, hz);
    const p111 = pt(hx, hy, hz), p011 = pt(-hx, hy, hz);
    this.quad(p001, p101, p111, p011, col, sx / uScale, sy / vScale);
    this.quad(p100, p000, p010, p110, col, sx / uScale, sy / vScale);
    this.quad(p101, p100, p110, p111, col, sz / uScale, sy / vScale);
    this.quad(p000, p001, p011, p010, col, sz / uScale, sy / vScale);
    this.quad(p011, p111, p110, p010, col, sx / uScale, sz / vScale);
    this.quad(p000, p100, p101, p001, col, sx / uScale, sz / vScale);
  }

  /** Tilted beam connecting two 3D points with square cross-section `thick`. */
  strut(
    a: [number, number, number],
    b: [number, number, number],
    thick: number,
    col: THREE.Color,
  ): void {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-4) return;
    const ux = dx / len, uy = dy / len, uz = dz / len;
    // Pick stable perpendicular basis
    const upX = Math.abs(uy) > 0.9 ? 1 : 0;
    const upY = Math.abs(uy) > 0.9 ? 0 : 1;
    const upZ = 0;
    let rx = uy * upZ - uz * upY, ry = uz * upX - ux * upZ, rz = ux * upY - uy * upX;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen; ry /= rLen; rz /= rLen;
    const tx = ry * uz - rz * uy, ty = rz * ux - rx * uz, tz = rx * uy - ry * ux;
    const h = thick * 0.5;
    const ring = (p: [number, number, number]): [number, number, number][] => [
      [p[0] + (-rx - tx) * h, p[1] + (-ry - ty) * h, p[2] + (-rz - tz) * h],
      [p[0] + (rx - tx) * h, p[1] + (ry - ty) * h, p[2] + (rz - tz) * h],
      [p[0] + (rx + tx) * h, p[1] + (ry + ty) * h, p[2] + (rz + tz) * h],
      [p[0] + (-rx + tx) * h, p[1] + (-ry + ty) * h, p[2] + (-rz + tz) * h],
    ];
    const r0 = ring(a), r1 = ring(b);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(r0[i], r0[j], r1[j], r1[i], col);
    }
  }

  prism(
    e: number, n: number,
    y0: number, y1: number,
    r0: number, r1: number,
    sides: number,
    col: THREE.Color,
    capTop = true,
  ): void {
    const z = -n;
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const b0: [number, number, number] = [e + c0 * r0, y0, z + s0 * r0];
      const b1: [number, number, number] = [e + c1 * r0, y0, z + s1 * r0];
      const t1: [number, number, number] = [e + c1 * r1, y1, z + s1 * r1];
      const t0: [number, number, number] = [e + c0 * r1, y1, z + s0 * r1];
      this.quad(b0, b1, t1, t0, col);
      if (capTop && r1 > 0.005) {
        this.tri(t0, t1, [e, y1, z], col);
      }
    }
  }

  canopyBlob(
    e: number, cy: number, n: number,
    rx: number, ry: number, rz: number,
    col: THREE.Color,
  ): void {
    // Smooth 3-tier ellipsoid blob
    const sides = 8;
    const z = -n;
    const tiers: [number, number][] = [
      [-ry, 0.25],
      [-ry * 0.35, 0.92],
      [ry * 0.35, 0.92],
      [ry, 0.20],
    ];
    for (let t = 0; t < tiers.length - 1; t++) {
      const [y0, s0] = tiers[t];
      const [y1, s1] = tiers[t + 1];
      for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * Math.PI * 2;
        const a1 = ((i + 1) / sides) * Math.PI * 2;
        const p00: [number, number, number] = [e + Math.cos(a0) * rx * s0, cy + y0, z + Math.sin(a0) * rz * s0];
        const p10: [number, number, number] = [e + Math.cos(a1) * rx * s0, cy + y0, z + Math.sin(a1) * rz * s0];
        const p11: [number, number, number] = [e + Math.cos(a1) * rx * s1, cy + y1, z + Math.sin(a1) * rz * s1];
        const p01: [number, number, number] = [e + Math.cos(a0) * rx * s1, cy + y1, z + Math.sin(a0) * rz * s1];
        this.quad(p00, p10, p11, p01, col);
      }
    }
  }

  toGeometry(): THREE.BufferGeometry | null {
    if (this.pos.length === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.norm, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

interface Buckets {
  fascia: Accum;    // Brushed aluminum canopy fascia & AVRIL vertical insulated panels
  soffit: Accum;    // Warm UW golden-amber paneled underside soffit of bus canopies
  platform: Accum;  // Brushed light-gray concrete boarding platforms & tactile strips
  trim: Accum;      // Architectural piers, mullions, totems, lampposts, curbs, signs, benches
  glass: Accum;     // Opaque/reflective dark glass (AVRIL windows, bus windows, displays)
  shelterGlass: Accum; // Semi-transparent architectural shelter windscreens
  roof: Accum;      // Roof membranes & gravel/metal roof caps
  asphalt: Accum;   // Parking lot asphalt (w175811073)
  paint: Accum;     // Stall stripes & tactile/platform markings
  vehicle: Accum;   // GRT buses, GO Transit coaches, parked cars
  foliage: Accum;   // Surveyed real trees
  glow: Accum;      // Canopy LED light strips, lamppost luminaires, digital bus signs
}

function makeBuckets(): Buckets {
  return {
    fascia: new Accum(),
    soffit: new Accum(),
    platform: new Accum(),
    trim: new Accum(),
    glass: new Accum(),
    shelterGlass: new Accum(),
    roof: new Accum(),
    asphalt: new Accum(),
    paint: new Accum(),
    vehicle: new Accum(),
    foliage: new Accum(),
    glow: new Accum(),
  };
}

// ---------- Procedural Textures ----------

/** Brushed silver architectural composite panel texture (canopy fascia & AVRIL walls). */
function makePanelTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 256, H = 256;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#dce2e6";
  ctx.fillRect(0, 0, W, H);
  // Subtle vertical brushed aluminum panel seams
  for (let i = 0; i < 8; i++) {
    const x = (i / 8) * W;
    const shade = 216 + ((i * 7) % 10);
    ctx.fillStyle = `rgb(${shade},${shade + 4},${shade + 8})`;
    ctx.fillRect(x, 0, W / 8 - 1, H);
    ctx.fillStyle = "rgba(85,95,105,0.30)";
    ctx.fillRect(x, 0, 2, H);
  }
  // Subtle horizontal seam
  ctx.fillStyle = "rgba(80,90,100,0.18)";
  ctx.fillRect(0, H * 0.5, W, 2);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Warm UW golden-amber architectural slat/panel soffit texture. */
function makeGoldSoffitTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 256, H = 256;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#e6a825";
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 16; i++) {
    const y = (i / 16) * H;
    const v = ((i * 11) % 14) - 7;
    ctx.fillStyle = `rgb(${232 + v},${168 + v},${36 + Math.floor(v * 0.5)})`;
    ctx.fillRect(0, y, W, H / 16 - 1);
    ctx.fillStyle = "rgba(120,76,12,0.22)";
    ctx.fillRect(0, y, W, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Light-gray brushed concrete platform paver texture. */
function makeConcreteTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 256, H = 256;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#d5d3cc";
  ctx.fillRect(0, 0, W, H);
  const r = rng(44109);
  for (let i = 0; i < 2400; i++) {
    const v = 195 + Math.floor(r() * 34);
    ctx.fillStyle = `rgb(${v},${v - 1},${v - 5})`;
    ctx.fillRect(r() * W, r() * H, 2, 2);
  }
  // Expansion joint grid
  ctx.strokeStyle = "rgba(110,108,102,0.26)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const p = (i / 4) * W;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(W, p); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Weathered parking-lot asphalt/gravel texture. */
function makeAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 256, H = 256;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#7b7a75";
  ctx.fillRect(0, 0, W, H);
  const r = rng(73192);
  for (let i = 0; i < 4000; i++) {
    const v = 96 + Math.floor(r() * 52);
    ctx.fillStyle = `rgb(${v},${v - 1},${v - 4})`;
    ctx.fillRect(r() * W, r() * H, 2, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

// ---------- 2D Geometry Helpers ----------

function signedArea(ring: Vec2[]): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  }
  return a * 0.5;
}

function ensureCCW(ring: Vec2[]): Vec2[] {
  const clean =
    ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1]
      ? ring.slice(0, -1)
      : ring.slice();
  return signedArea(clean) < 0 ? clean.reverse() : clean;
}

function pointInRing(x: number, y: number, ring: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distSqToSeg(x: number, y: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / len2 : 0;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const ex = x - (ax + t * dx), ey = y - (ay + t * dy);
  return ex * ex + ey * ey;
}

function distSqToRing(x: number, y: number, ring: Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const d2 = distSqToSeg(x, y, ring[j][0], ring[j][1], ring[i][0], ring[i][1]);
    if (d2 < best) best = d2;
  }
  return best;
}

function distSqToPolyline(x: number, y: number, pts: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const d2 = distSqToSeg(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
    if (d2 < best) best = d2;
  }
  return best;
}

function offsetRing(ring: Vec2[], dist: number): Vec2[] {
  const n = ring.length;
  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = ring[(i - 1 + n) % n];
    const curr = ring[i];
    const next = ring[(i + 1) % n];
    const dx1 = curr[0] - prev[0], dy1 = curr[1] - prev[1];
    const dx2 = next[0] - curr[0], dy2 = next[1] - curr[1];
    const l1 = Math.hypot(dx1, dy1) || 1;
    const l2 = Math.hypot(dx2, dy2) || 1;
    const n1x = dy1 / l1, n1y = -dx1 / l1;
    const n2x = dy2 / l2, n2y = -dx2 / l2;
    let bx = n1x + n2x, by = n1y + n2y;
    const bl = Math.hypot(bx, by);
    if (bl < 1e-4) {
      out.push([curr[0] + n1x * dist, curr[1] + n1y * dist]);
    } else {
      bx /= bl; by /= bl;
      const dot = Math.max(0.35, bx * n1x + by * n1y);
      const scale = Math.min(2.4, 1 / dot);
      out.push([curr[0] + bx * dist * scale, curr[1] + by * dist * scale]);
    }
  }
  return out;
}

/** Triangulate & subdivide a polygon cap draped over `terrain.heightAt + yOff` with depth 12 (zero below-terrain sag). */
function addDrapedCap(
  acc: Accum,
  ring: Vec2[],
  terrain: Terrain,
  yOff: number,
  col: THREE.Color,
  maxEdge = 2.4,
  uvScale = 6,
): void {
  const ccw = ensureCCW(ring);
  const shapes = THREE.ShapeUtils.triangulateShape(
    ccw.map(([e, n]) => new THREE.Vector2(e, n)),
    [],
  );

  const emitTri = (a: Vec2, b: Vec2, c: Vec2, depth: number): void => {
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
    if (depth < 12 && Math.max(ab, bc, ca) > maxEdge) {
      if (ab >= bc && ab >= ca) {
        const m: Vec2 = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
        emitTri(a, m, c, depth + 1);
        emitTri(m, b, c, depth + 1);
      } else if (bc >= ca) {
        const m: Vec2 = [(b[0] + c[0]) * 0.5, (b[1] + c[1]) * 0.5];
        emitTri(a, b, m, depth + 1);
        emitTri(a, m, c, depth + 1);
      } else {
        const m: Vec2 = [(c[0] + a[0]) * 0.5, (c[1] + a[1]) * 0.5];
        emitTri(a, b, m, depth + 1);
        emitTri(m, b, c, depth + 1);
      }
      return;
    }
    const pa: [number, number, number] = [a[0], terrain.heightAt(a[0], a[1]) + yOff, -a[1]];
    const pb: [number, number, number] = [b[0], terrain.heightAt(b[0], b[1]) + yOff, -b[1]];
    const pc: [number, number, number] = [c[0], terrain.heightAt(c[0], c[1]) + yOff, -c[1]];
    acc.tri(pa, pb, pc, col, [a[0] / uvScale, a[1] / uvScale], [b[0] / uvScale, b[1] / uvScale], [c[0] / uvScale, c[1] / uvScale]);
  };

  for (const [i0, i1, i2] of shapes) {
    emitTri(ccw[i0], ccw[i1], ccw[i2], 0);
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
  const dx = e1 - e0, dn = n1 - n0;
  const len = Math.hypot(dx, dn);
  if (len < 0.05) return;
  const nx = -dn / len * halfW, nn = dx / len * halfW;
  for (let s = 0; s < segs; s++) {
    const t0 = s / segs, t1 = (s + 1) / segs;
    const ae = e0 + dx * t0, an = n0 + dn * t0;
    const be = e0 + dx * t1, bn = n0 + dn * t1;
    const p0: [number, number, number] = [ae - nx, terrain.heightAt(ae - nx, an - nn) + yOff, -(an - nn)];
    const p1: [number, number, number] = [ae + nx, terrain.heightAt(ae + nx, an + nn) + yOff, -(an + nn)];
    const p2: [number, number, number] = [be + nx, terrain.heightAt(be + nx, bn + nn) + yOff, -(bn + nn)];
    const p3: [number, number, number] = [be - nx, terrain.heightAt(be - nx, bn - nn) + yOff, -(bn - nn)];
    acc.quad(p0, p3, p2, p1, col);
  }
}

// ---------- 1. Bus Terminus Boarding Platforms & 7 Architectural Canopies ----------

function buildBoardingPlatforms(buckets: Buckets, terrain: Terrain): void {
  const concCol = new THREE.Color(0xdad8d1);
  const skirtCol = new THREE.Color(0xbab8b0);
  const tactileCol = new THREE.Color(0xc98b2c); // Cast-iron/ochre tactile curb warning band

  for (const slab of PLATFORM_SLABS) {
    // Subdivided concrete slab strictly outside Transit Plaza Rd curb (|v|=4.26) & cycleway (|v|=10.65)
    const stepU = 2.0;
    const stepV = 1.6;
    const nu = Math.max(2, Math.ceil((slab.u1 - slab.u0) / stepU));
    const nv = Math.max(2, Math.ceil((slab.v1 - slab.v0) / stepV));

    for (let iu = 0; iu < nu; iu++) {
      const ua = slab.u0 + (slab.u1 - slab.u0) * (iu / nu);
      const ub = slab.u0 + (slab.u1 - slab.u0) * ((iu + 1) / nu);
      for (let iv = 0; iv < nv; iv++) {
        const va = slab.v0 + (slab.v1 - slab.v0) * (iv / nv);
        const vb = slab.v0 + (slab.v1 - slab.v0) * ((iv + 1) / nv);
        const [e00, n00] = tprToEN(ua, va);
        const [e10, n10] = tprToEN(ub, va);
        const [e11, n11] = tprToEN(ub, vb);
        const [e01, n01] = tprToEN(ua, vb);
        const p00: [number, number, number] = [e00, terrain.heightAt(e00, n00) + 0.056, -n00];
        const p10: [number, number, number] = [e10, terrain.heightAt(e10, n10) + 0.056, -n10];
        const p11: [number, number, number] = [e11, terrain.heightAt(e11, n11) + 0.056, -n11];
        const p01: [number, number, number] = [e01, terrain.heightAt(e01, n01) + 0.056, -n01];
        // Upward (+Y) winding: (+u) x (+v) = +Y -> (p00, p10, p11, p01)
        buckets.platform.quad(p00, p10, p11, p01, concCol, (ub - ua) / 4, (vb - va) / 4, ua / 4, va / 4);
      }
    }

    // Perimeter grounded concrete skirts along all 4 sides of the slab
    const addEdgeSkirt = (a: Vec2, b: Vec2, segs: number) => {
      for (let s = 0; s < segs; s++) {
        const t0 = s / segs, t1 = (s + 1) / segs;
        const e0 = a[0] + (b[0] - a[0]) * t0, n0 = a[1] + (b[1] - a[1]) * t0;
        const e1 = a[0] + (b[0] - a[0]) * t1, n1 = a[1] + (b[1] - a[1]) * t1;
        const y0 = terrain.heightAt(e0, n0), y1 = terrain.heightAt(e1, n1);
        buckets.trim.quad(
          [e0, y0 - 0.12, -n0],
          [e1, y1 - 0.12, -n1],
          [e1, y1 + 0.056, -n1],
          [e0, y0 + 0.056, -n0],
          skirtCol,
        );
      }
    };
    const c00 = tprToEN(slab.u0, slab.v0);
    const c10 = tprToEN(slab.u1, slab.v0);
    const c11 = tprToEN(slab.u1, slab.v1);
    const c01 = tprToEN(slab.u0, slab.v1);
    addEdgeSkirt(c00, c10, nu);
    addEdgeSkirt(c10, c11, nv);
    addEdgeSkirt(c11, c01, nu);
    addEdgeSkirt(c01, c00, nv);

    // Tactile warning band along the bus boarding curb edge
    const sign = slab.curbV > 0 ? 1 : -1;
    const tv = slab.curbV + sign * 0.42;
    const [ts0E, ts0N] = tprToEN(slab.u0 + 0.6, tv);
    const [ts1E, ts1N] = tprToEN(slab.u1 - 0.6, tv);
    addDrapedStripe(buckets.paint, ts0E, ts0N, ts1E, ts1N, 0.24, terrain, 0.064, tactileCol, Math.max(8, Math.ceil((slab.u1 - slab.u0) / 2.2)));
  }
}

/**
 * Build one University of Waterloo Station Bus Terminus canopy from its exact OSM footprint:
 * - Thick brushed-silver beveled roof fascia + light-silver membrane roof
 * - Iconic warm UW golden-amber underside soffit with recessed linear LED light strips
 * - Flat rectangular light-silver architectural structural piers
 * - Integrated semi-enclosed clear-glass heated waiting shelters, benches, digital next-bus screens,
 *   waste bins, and GRT royal-blue bus bay marker flags
 */
function buildBusCanopy(b: Building, buckets: Buckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  // Project all vertices into Transit Plaza Road (u, v) frame for exact alignment
  const uvs = ring.map(([e, n]) => enToTpr(e, n));
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const [u, v] of uvs) {
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }

  const lenU = uMax - uMin;
  const widV = vMax - vMin;
  const midV = (vMin + vMax) * 0.5;
  const isNorthSide = midV > 0; // North side of Transit Plaza Rd faces south (-v) toward buses

  // Smooth linear elevation grade from west end to east end matching Transit Plaza Road slope
  const [eStart, nStart] = tprToEN(uMin, midV);
  const [eEnd, nEnd] = tprToEN(uMax, midV);
  const yStart = terrain.heightAt(eStart, nStart);
  const yEnd = terrain.heightAt(eEnd, nEnd);
  const gradeY = (u: number): number => {
    const t = Math.max(0, Math.min(1, (u - uMin) / Math.max(lenU, 0.1)));
    return yStart + (yEnd - yStart) * t;
  };

  // Canopy vertical profile (matched to 2025-05 & 2026-10 telephoto Street View)
  const SOFFIT_H = 3.42;   // Clear headroom under golden soffit
  const BEVEL_H = 3.68;    // Bottom of outer silver fascia
  const ROOF_H = 4.46;     // Top of outer silver fascia
  const BEVEL_INSET = 0.42; // Bevel transition from outer fascia inward to flat gold soffit

  const fasciaCol = new THREE.Color(0xe4e9ed);
  const copingCol = new THREE.Color(0xc5cdd3);
  const goldCol = new THREE.Color(0xf0b22e);     // Warm UW gold underside soffit
  const goldBevelCol = new THREE.Color(0xe6a424);
  const roofCol = new THREE.Color(0xd2d6da);
  const pierCol = new THREE.Color(0xd2d4d0);
  const pierDarkCol = new THREE.Color(0x888f96);
  const mullionCol = new THREE.Color(0x525a62);
  const shelterGlassCol = new THREE.Color(0xc8dce6);
  const darkScreenCol = new THREE.Color(0x1c2228);
  const ledWhite = new THREE.Color(0xfff9ea);
  const ledAmber = new THREE.Color(0xffb830);
  const woodBenchCol = new THREE.Color(0x9e7146);
  const grtBlue = new THREE.Color(0x1e60b8);
  const binCol = new THREE.Color(0x363b40);

  // Build segmented beveled canopy roof along u so it tracks terrain grade cleanly
  const roofSegs = Math.max(4, Math.round(lenU / 6.0));
  const pt3 = (u: number, v: number, h: number): [number, number, number] => {
    const [e, n] = tprToEN(u, v);
    return [e, gradeY(u) + h, -n];
  };

  for (let s = 0; s < roofSegs; s++) {
    const ua = uMin + (lenU * s) / roofSegs;
    const ub = uMin + (lenU * (s + 1)) / roofSegs;
    const du = ub - ua;

    // Outer fascia edges (vMin = south edge, vMax = north edge)
    // South fascia (faces -v, outward normal toward south): (ua, vMin) -> (ub, vMin)
    buckets.fascia.quad(
      pt3(ua, vMin, BEVEL_H),
      pt3(ub, vMin, BEVEL_H),
      pt3(ub, vMin, ROOF_H),
      pt3(ua, vMin, ROOF_H),
      fasciaCol,
      du / 2.2,
      (ROOF_H - BEVEL_H) / 1.0,
    );
    // North fascia (faces +v, outward normal toward north)
    buckets.fascia.quad(
      pt3(ub, vMax, BEVEL_H),
      pt3(ua, vMax, BEVEL_H),
      pt3(ua, vMax, ROOF_H),
      pt3(ub, vMax, ROOF_H),
      fasciaCol,
      du / 2.2,
      (ROOF_H - BEVEL_H) / 1.0,
    );

    // Top roof membrane (faces +Y: (+u) x (+v) = +Y)
    buckets.roof.quad(
      pt3(ua, vMin, ROOF_H),
      pt3(ub, vMin, ROOF_H),
      pt3(ub, vMax, ROOF_H),
      pt3(ua, vMax, ROOF_H),
      roofCol,
      du / 6,
      widV / 6,
    );

    // Subtle slim roof coping trim along north & south top edges
    buckets.trim.quad(
      pt3(ua, vMin - 0.03, ROOF_H),
      pt3(ub, vMin - 0.03, ROOF_H),
      pt3(ub, vMin - 0.03, ROOF_H + 0.07),
      pt3(ua, vMin - 0.03, ROOF_H + 0.07),
      copingCol,
    );
    buckets.trim.quad(
      pt3(ub, vMax + 0.03, ROOF_H),
      pt3(ua, vMax + 0.03, ROOF_H),
      pt3(ua, vMax + 0.03, ROOF_H + 0.07),
      pt3(ub, vMax + 0.03, ROOF_H + 0.07),
      copingCol,
    );

    // Beveled golden soffit returns (sloping inward from outer fascia bottom to flat gold ceiling)
    const vInMin = vMin + BEVEL_INSET;
    const vInMax = vMax - BEVEL_INSET;
    // South bevel (faces downward & slightly south)
    buckets.soffit.quad(
      pt3(ua, vInMin, SOFFIT_H),
      pt3(ub, vInMin, SOFFIT_H),
      pt3(ub, vMin, BEVEL_H),
      pt3(ua, vMin, BEVEL_H),
      goldBevelCol,
      du / 2.5,
      0.5,
    );
    // North bevel (faces downward & slightly north)
    buckets.soffit.quad(
      pt3(ub, vInMax, SOFFIT_H),
      pt3(ua, vInMax, SOFFIT_H),
      pt3(ua, vMax, BEVEL_H),
      pt3(ub, vMax, BEVEL_H),
      goldBevelCol,
      du / 2.5,
      0.5,
    );

    // Main flat warm golden-amber soffit ceiling (faces -Y downward: (+v) x (+u) = -Y)
    buckets.soffit.quad(
      pt3(ua, vInMin, SOFFIT_H),
      pt3(ua, vInMax, SOFFIT_H),
      pt3(ub, vInMax, SOFFIT_H),
      pt3(ub, vInMin, SOFFIT_H),
      goldCol,
      (vInMax - vInMin) / 2.0,
      du / 3.0,
    );

    // Twin recessed continuous linear LED light strips under the gold soffit (faces -Y downward)
    for (const lv of [midV - 0.85, midV + 0.85]) {
      buckets.glow.quad(
        pt3(ua + 0.25, lv - 0.08, SOFFIT_H - 0.02),
        pt3(ua + 0.25, lv + 0.08, SOFFIT_H - 0.02),
        pt3(ub - 0.25, lv + 0.08, SOFFIT_H - 0.02),
        pt3(ub - 0.25, lv - 0.08, SOFFIT_H - 0.02),
        ledWhite,
      );
    }
  }

  // End caps of canopy (west uMin & east uMax fascia + beveled gold soffit ends)
  const vInMin = vMin + BEVEL_INSET;
  const vInMax = vMax - BEVEL_INSET;
  // West end fascia (faces -u)
  buckets.fascia.quad(
    pt3(uMin, vMax, BEVEL_H),
    pt3(uMin, vMin, BEVEL_H),
    pt3(uMin, vMin, ROOF_H),
    pt3(uMin, vMax, ROOF_H),
    fasciaCol,
    widV / 2.2,
    (ROOF_H - BEVEL_H) / 1.0,
  );
  // West end soffit bevel
  buckets.soffit.quad(
    pt3(uMin, vMax, BEVEL_H),
    pt3(uMin, vInMax, SOFFIT_H),
    pt3(uMin, vInMin, SOFFIT_H),
    pt3(uMin, vMin, BEVEL_H),
    goldBevelCol,
  );
  // East end fascia (faces +u)
  buckets.fascia.quad(
    pt3(uMax, vMin, BEVEL_H),
    pt3(uMax, vMax, BEVEL_H),
    pt3(uMax, vMax, ROOF_H),
    pt3(uMax, vMin, ROOF_H),
    fasciaCol,
    widV / 2.2,
    (ROOF_H - BEVEL_H) / 1.0,
  );
  // East end soffit bevel
  buckets.soffit.quad(
    pt3(uMax, vMin, BEVEL_H),
    pt3(uMax, vInMin, SOFFIT_H),
    pt3(uMax, vInMax, SOFFIT_H),
    pt3(uMax, vMax, BEVEL_H),
    goldBevelCol,
  );

  // Structural column line & back-wall position (offset slightly away from the bus curb so front boarding zone stays open)
  const backSign = isNorthSide ? 1 : -1;
  const colV = midV + backSign * 0.45;
  const backWallV = midV + backSign * 1.45;
  const frontGlassV = midV - backSign * 0.65;

  // Evenly spaced rectangular architectural piers (visible in 2025-05 telephoto h238.0_f35!)
  const numBays = lenU > 50 ? 8 : 5;
  const pierInset = 2.4;
  for (let i = 0; i <= numBays; i++) {
    const pu = uMin + pierInset + ((lenU - pierInset * 2) * i) / numBays;
    const [pe, pn] = tprToEN(pu, colV);
    const py = terrain.heightAt(pe, pn);
    const roofY = gradeY(pu) + SOFFIT_H + 0.08;
    const h = roofY - (py - 0.25);
    // Wide sleek light-silver structural pier + dark shadow reveal base
    buckets.trim.box(pe, (py - 0.25 + roofY) * 0.5, -pn, 0.34, h, 0.92, TPR_YAW, pierCol);
    buckets.trim.box(pe, py + 0.14, -pn, 0.40, 0.28, 0.98, TPR_YAW, pierDarkCol);
  }

  // Integrated heated glass waiting shelters & solid windbreak/info kiosks under the canopy
  const shelterCenters =
    lenU > 50
      ? [uMin + lenU * 0.22, uMin + lenU * 0.50, uMin + lenU * 0.78]
      : [uMin + lenU * 0.28, uMin + lenU * 0.72];

  for (const su of shelterCenters) {
    const sLen = 7.4;
    const [se, sn] = tprToEN(su, backWallV);
    const sy = terrain.heightAt(se, sn);
    const topY = gradeY(su) + SOFFIT_H - 0.04;
    const sH = topY - sy;

    // Rear glass windscreen wall + slim vertical mullions
    const glassH = sH - 0.30;
    buckets.shelterGlass.box(se, sy + 0.16 + glassH * 0.5, -sn, sLen, glassH, 0.05, TPR_YAW, shelterGlassCol);
    // Top & bottom aluminum rails
    buckets.trim.box(se, sy + 0.10, -sn, sLen + 0.08, 0.16, 0.10, TPR_YAW, mullionCol);
    buckets.trim.box(se, topY - 0.08, -sn, sLen + 0.08, 0.14, 0.10, TPR_YAW, mullionCol);
    for (let m = 0; m <= 4; m++) {
      const mu = su - sLen * 0.5 + (sLen * m) / 4;
      const [me, mn] = tprToEN(mu, backWallV);
      buckets.trim.box(me, sy + sH * 0.5, -mn, 0.07, sH, 0.10, TPR_YAW, mullionCol);
    }

    // Two glass side return walls creating a sheltered 3-sided heated waiting alcove
    const sideDepth = Math.abs(backWallV - frontGlassV);
    const sideMidV = (backWallV + frontGlassV) * 0.5;
    for (const endSign of [-1, 1]) {
      const eu = su + endSign * (sLen * 0.5);
      const [ee, en] = tprToEN(eu, sideMidV);
      buckets.shelterGlass.box(ee, sy + 0.16 + glassH * 0.5, -en, 0.05, glassH, sideDepth, TPR_YAW, shelterGlassCol);
      buckets.trim.box(ee, sy + 0.10, -en, 0.10, 0.16, sideDepth, TPR_YAW, mullionCol);
      buckets.trim.box(ee, topY - 0.08, -en, 0.10, 0.14, sideDepth, TPR_YAW, mullionCol);
      const [fe, fn] = tprToEN(eu, frontGlassV);
      buckets.trim.box(fe, sy + sH * 0.5, -fn, 0.09, sH, 0.09, TPR_YAW, mullionCol);
    }

    // Solid white-gray utility/info box pier on one end (matches Street View h238.0_f35!)
    const ku = su - sLen * 0.5 - 0.72;
    const [ke, kn] = tprToEN(ku, sideMidV);
    const ky = terrain.heightAt(ke, kn);
    buckets.trim.box(ke, (ky + topY) * 0.5, -kn, 1.15, topY - ky, 1.55, TPR_YAW, pierCol);
    // Digital next-bus display screen mounted on the road-facing side of the kiosk
    const [de, dn] = tprToEN(ku, sideMidV - backSign * 0.79);
    buckets.glass.box(de, ky + 1.85, -dn, 0.76, 1.05, 0.06, TPR_YAW, darkScreenCol);
    buckets.glow.box(de, ky + 2.08, -dn, 0.62, 0.10, 0.08, TPR_YAW, ledAmber);
    buckets.glow.box(de, ky + 1.84, -dn, 0.56, 0.08, 0.08, TPR_YAW, ledWhite);

    // Transit bench inside the heated shelter (wood slats + dark metal legs)
    const benchV = backWallV - backSign * 0.55;
    const [be, bn] = tprToEN(su, benchV);
    const by = terrain.heightAt(be, bn);
    buckets.trim.box(be, by + 0.46, -bn, 2.6, 0.07, 0.50, TPR_YAW, woodBenchCol);
    buckets.trim.box(be, by + 0.78, -bn + backSign * 0.18, 2.6, 0.24, 0.06, TPR_YAW, woodBenchCol);
    for (const lo of [-1.0, 0, 1.0]) {
      const [le, ln] = tprToEN(su + lo, benchV);
      buckets.trim.box(le, by + 0.23, -ln, 0.08, 0.46, 0.44, TPR_YAW, mullionCol);
    }

    // Dark-charcoal waste/recycling bin beside the shelter entrance
    const [we, wn] = tprToEN(su + sLen * 0.5 + 0.55, backWallV - backSign * 0.35);
    const wy = terrain.heightAt(we, wn);
    buckets.trim.box(we, wy + 0.52, -wn, 0.52, 1.04, 0.52, TPR_YAW, binCol);
    buckets.trim.box(we, wy + 1.06, -wn, 0.56, 0.07, 0.56, TPR_YAW, pierDarkCol);
  }

  // GRT royal-blue bus bay marker flag & sign post near each bay's boarding edge (visible on h238.0_f35!)
  const flagV = isNorthSide ? vMin - 0.55 : vMax + 0.55;
  for (const fu of [uMin + 4.0, uMax - 4.0]) {
    const [fe, fn] = tprToEN(fu, flagV);
    const fy = terrain.heightAt(fe, fn);
    buckets.trim.prism(fe, fn, fy - 0.1, fy + 2.95, 0.045, 0.045, 6, mullionCol, true);
    buckets.trim.box(fe, fy + 2.55, -fn, 0.46, 0.72, 0.06, TPR_YAW + Math.PI * 0.5, grtBlue);
    buckets.trim.box(fe, fy + 2.02, -fn, 0.36, 0.30, 0.06, TPR_YAW + Math.PI * 0.5, fasciaCol);
  }
}

// ---------- 2. AVRIL (w731803685) & BEG Test Hut ----------

function buildAVRIL(b: Building, buckets: Buckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  let minY = Infinity, maxY = -Infinity;
  for (const [e, n] of ring) {
    const y = terrain.heightAt(e, n);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const baseY = minY - 0.65; // Real vertical panels extend smoothly into terrain (no fake gray plinth!)
  const floorY = (minY + maxY) * 0.5;
  const roofY = floorY + 5.35; // Single-storey ~5.35 m modern research garage (pano 33aObxpcCjss-jhaHhcTlA 2020-10)

  const panelCol = new THREE.Color(0xcfd4d8);
  const copingCol = new THREE.Color(0x2e343a);
  const mullionCol = new THREE.Color(0x3a4048);
  const glassCol = new THREE.Color(0x3a5464);
  const doorGlassCol = new THREE.Color(0x283c48);
  const roofCol = new THREE.Color(0x888d92);
  const hvacCol = new THREE.Color(0x9ca2a8);

  // Build each facade wall individually matched to Street View (panos 2019-07 & 2020-10)
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length];
    const dx = c[0] - a[0], dn = c[1] - a[1];
    const len = Math.hypot(dx, dn);
    if (len < 1) continue;
    const ux = dx / len, un = dn / len;
    const nx = dn / len, nn = -dx / len; // outward normal for CCW ring
    const wallYaw = Math.atan2(dn, dx);

    // Main insulated metal panel wall
    const p0: [number, number, number] = [a[0], baseY, -a[1]];
    const p1: [number, number, number] = [c[0], baseY, -c[1]];
    const p2: [number, number, number] = [c[0], roofY, -c[1]];
    const p3: [number, number, number] = [a[0], roofY, -a[1]];
    buckets.fascia.quad(p0, p1, p2, p3, panelCol, len / 3.2, (roofY - baseY) / 3.2);

    // Slim dark charcoal roof parapet coping cap
    const copE = (a[0] + c[0]) * 0.5, copN = (a[1] + c[1]) * 0.5;
    buckets.trim.box(copE, roofY + 0.12, -copN, len + 0.24, 0.24, 0.34, wallYaw, copingCol);

    // Determine cardinal/site orientation of this edge
    // South edge (nx ≈ +0.47, nn ≈ -0.88): faces ECH service drive (pano dZFzmhDQ305eDFhsq3BqWQ 2019-07)
    // West edge  (nx ≈ -0.88, nn ≈ -0.47): faces central access road (pano 33aObxpcCjss-jhaHhcTlA 2020-10)
    // North edge (nx ≈ -0.47, nn ≈ +0.88): faces canopy w1035250383
    // East edge  (nx ≈ +0.88, nn ≈ +0.47): faces parking lot w175811073
    const addWindowBay = (sCenter: number, w: number, yBot: number, yTop: number, col = glassCol) => {
      const we = a[0] + ux * sCenter + nx * 0.05;
      const wn = a[1] + un * sCenter + nn * 0.05;
      const h = yTop - yBot;
      buckets.glass.box(we, yBot + h * 0.5, -wn, w, h, 0.08, wallYaw, col);
      // Slim dark frame perimeter
      buckets.trim.box(we, yTop + 0.04, -wn, w + 0.12, 0.08, 0.12, wallYaw, mullionCol);
      buckets.trim.box(we, yBot - 0.04, -wn, w + 0.12, 0.08, 0.12, wallYaw, mullionCol);
      for (const side of [-0.5, 0.5]) {
        const me = we + ux * (w * side), mn = wn + un * (w * side);
        buckets.trim.box(me, yBot + h * 0.5, -mn, 0.08, h + 0.12, 0.12, wallYaw, mullionCol);
      }
    };

    if (nn < -0.7) {
      // South facade (23.1 m): tall vertical slit windows + glazed entrance door + corner glass bay (pano 2019-07)
      addWindowBay(4.0, 0.75, floorY + 0.35, roofY - 0.55);
      addWindowBay(9.2, 0.75, floorY + 0.35, roofY - 0.55);
      addWindowBay(12.8, 0.75, floorY + 0.35, roofY - 0.55);
      // Verified glazed pedestrian door at ~16.5 m along south facade (pano dZFzmhDQ305eDFhsq3BqWQ 2019-07)
      const de = a[0] + ux * 16.5, dn_ = a[1] + un * 16.5;
      const doorGroundY = Math.min(
        terrain.heightAt(de - ux * 1.1, dn_ - un * 1.1),
        terrain.heightAt(de + ux * 1.1, dn_ + un * 1.1),
      );
      addWindowBay(16.5, 1.9, doorGroundY, roofY - 0.55, doorGlassCol);
      // Compact terrain-draped flush concrete door threshold (zero protruding stoop box)
      const thrPoly: Vec2[] = [
        [a[0] + ux * 15.1, a[1] + un * 15.1],
        [a[0] + ux * 17.9, a[1] + un * 17.9],
        [a[0] + ux * 17.9 + nx * 2.2, a[1] + un * 17.9 + nn * 2.2],
        [a[0] + ux * 15.1 + nx * 2.2, a[1] + un * 15.1 + nn * 2.2],
      ];
      addDrapedCap(buckets.platform, thrPoly, terrain, 0.048, new THREE.Color(0xd6d4cd), 1.4, 4);
      // Corner wide glazed lab bay
      addWindowBay(20.6, 2.8, floorY + 0.35, roofY - 0.55);
    } else if (nx < -0.7) {
      // West facade (26.3 m): 2 glazed overhead vehicle garage bays + vertical office glazing (pano 2020-10)
      for (const bayS of [6.5, 13.5]) {
        const be = a[0] + ux * bayS, bn = a[1] + un * bayS;
        const bayGroundY = Math.min(
          terrain.heightAt(be - ux * 2.2, bn - un * 2.2),
          terrain.heightAt(be + ux * 2.2, bn + un * 2.2),
        );
        // 4.2 m wide x 3.8 m tall sectional glazed garage bay door
        addWindowBay(bayS, 4.2, bayGroundY, bayGroundY + 3.8, doorGlassCol);
        // Horizontal sectional door rails
        for (let r = 1; r <= 4; r++) {
          const ry = bayGroundY + (3.8 * r) / 5;
          buckets.trim.box(be + nx * 0.08, ry, -(bn + nn * 0.08), 4.2, 0.07, 0.10, wallYaw, mullionCol);
        }
      }
      // Paved brushed-concrete garage driveway apron matching satellite z19 (connects both bays to west drive)
      const apronDepth = 4.6;
      const apronPoly: Vec2[] = [
        [a[0] + ux * 3.2, a[1] + un * 3.2],
        [a[0] + ux * 17.2, a[1] + un * 17.2],
        [a[0] + ux * 17.2 + nx * apronDepth, a[1] + un * 17.2 + nn * apronDepth],
        [a[0] + ux * 3.2 + nx * apronDepth, a[1] + un * 3.2 + nn * apronDepth],
      ];
      addDrapedCap(buckets.platform, apronPoly, terrain, 0.048, new THREE.Color(0xd2d0c8), 1.6, 4);
      // North-west corner glazed pedestrian entry & slit windows
      addWindowBay(19.5, 0.85, floorY + 0.35, roofY - 0.55);
      addWindowBay(22.6, 2.2, floorY + 0.35, roofY - 0.55);
    } else if (nn > 0.7) {
      // North facade (facing bus canopy w1035250383): clean panel wall with rhythm of vertical slit windows
      for (const s of [4.2, 8.8, 14.2, 18.8]) {
        addWindowBay(s, 0.80, floorY + 0.9, roofY - 0.65);
      }
    } else {
      // East facade (facing lot w175811073): vertical slit windows + service bay door
      for (const s of [5.0, 10.5, 16.5, 21.5]) {
        addWindowBay(s, 0.80, floorY + 0.9, roofY - 0.65);
      }
    }
  }

  // Flat roof membrane cap
  const shapes = THREE.ShapeUtils.triangulateShape(
    ring.map(([e, n]) => new THREE.Vector2(e, n)),
    [],
  );
  for (const [i0, i1, i2] of shapes) {
    const a = ring[i0], bPt = ring[i1], c = ring[i2];
    buckets.roof.tri(
      [a[0], roofY, -a[1]],
      [bPt[0], roofY, -bPt[1]],
      [c[0], roofY, -c[1]],
      roofCol,
    );
  }

  // Central rooftop mechanical penthouse screen (clearly visible on satellite z19!)
  const ce = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const cn = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  buckets.trim.box(ce, roofY + 0.95, -cn, 7.6, 1.9, 8.4, TPR_YAW, hvacCol);
  buckets.roof.box(ce, roofY + 1.92, -cn, 7.2, 0.08, 8.0, TPR_YAW, roofCol);

  // Adjacent BEG Test Hut (small dark-gabled test shed just south of AVRIL, seen on satellite z19)
  const h = BEG_TEST_HUT;
  const hy = terrain.heightAt(h.e, h.n);
  const hutWallCol = new THREE.Color(0xcacdc8);
  const hutRoofCol = new THREE.Color(0x3a4048);
  buckets.trim.box(h.e, hy - 0.3 + (h.wallH + 0.3) * 0.5, -h.n, h.len, h.wallH + 0.3, h.wid, h.yaw, hutWallCol);
  // Gabled roof (2 pitched planes + gable triangles)
  const cYaw = Math.cos(h.yaw), sYaw = Math.sin(h.yaw);
  const lpt = (lx: number, ly: number, lz: number): [number, number, number] => [
    h.e + lx * cYaw + lz * sYaw,
    hy + ly,
    -h.n - lx * sYaw + lz * cYaw,
  ];
  const hl = h.len * 0.5 + 0.22, hw = h.wid * 0.5 + 0.25;
  buckets.roof.quad(lpt(-hl, h.wallH, hw), lpt(hl, h.wallH, hw), lpt(hl, h.ridgeH, 0), lpt(-hl, h.ridgeH, 0), hutRoofCol);
  buckets.roof.quad(lpt(hl, h.wallH, -hw), lpt(-hl, h.wallH, -hw), lpt(-hl, h.ridgeH, 0), lpt(hl, h.ridgeH, 0), hutRoofCol);
  buckets.trim.tri(lpt(-hl + 0.2, h.wallH, hw - 0.2), lpt(-hl + 0.2, h.ridgeH, 0), lpt(-hl + 0.2, h.wallH, -hw + 0.2), hutWallCol);
  buckets.trim.tri(lpt(hl - 0.2, h.wallH, -hw + 0.2), lpt(hl - 0.2, h.ridgeH, 0), lpt(hl - 0.2, h.wallH, hw - 0.2), hutWallCol);
}

// ---------- 3. Parking Lot w175811073 (Mitered Curbs, 90° Stalls, Parked Cars) ----------

function addCar(acc: Accum, glass: Accum, e: number, n: number, y: number, yaw: number, col: THREE.Color): void {
  acc.box(e, y + 0.46, -n, 4.2, 0.62, 1.78, yaw, col);
  acc.box(e - Math.cos(yaw) * 0.15, y + 1.02, -(n - Math.sin(yaw) * 0.15), 2.15, 0.54, 1.54, yaw, col);
  glass.box(e - Math.cos(yaw) * 0.15, y + 1.00, -(n - Math.sin(yaw) * 0.15), 2.20, 0.40, 1.46, yaw, new THREE.Color(0x283440));
  const wheelCol = new THREE.Color(0x222528);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const lx of [-1.25, 1.25]) {
    for (const lz of [-0.82, 0.82]) {
      acc.box(e + lx * c + lz * s, y + 0.24, -(n + lx * s - lz * c), 0.52, 0.44, 0.22, yaw, wheelCol);
    }
  }
}

function buildTerminusParkingLot(
  lots: ParkingLot[],
  buckets: Buckets,
  pavement: PavementIndex,
  terrain: Terrain,
  nearBuildings: Building[],
): void {
  const asphaltCol = new THREE.Color(0xd2d0c8); // Light weathered lot tone matching satellite & Street View
  const curbCol = new THREE.Color(0xc2c4c0);
  const stripeCol = new THREE.Color(0xe6e4dc);
  const carPalette = [
    new THREE.Color(0xe2e5e8), // white service van / sedan
    new THREE.Color(0xd0d4d8),
    new THREE.Color(0x3a424c),
    new THREE.Color(0x6b747e),
    new THREE.Color(0x2c4b6e),
    new THREE.Color(0x8f3232),
  ];
  const rand = rng(928173);

  for (const lot of lots) {
    const ring = ensureCCW(lot.footprint);
    const lotTerrain = terrain.parkingSurface(lot.id);
    addDrapedCap(buckets.asphalt, ring, lotTerrain, terrain.parkingLift, asphaltCol, 2.4);
    const placedCars: Vec2[] = [];

    // Continuous mitered curbs opening ONLY for entering roads/service drives
    const outer = offsetRing(ring, 0.22);
    const inner = offsetRing(ring, 0.0);
    const nPts = ring.length;
    for (let i = 0; i < nPts; i++) {
      const a = ring[i], b = ring[(i + 1) % nPts];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 0.4) continue;
      const nx = dy / len, ny = -dx / len;

      const j = (i + 1) % nPts;
      const blocked = (_t: number, e: number, n: number) =>
        pavement.inParking(e, n, lot.id) || pavement.inPathMask(e, n, MASK_ANY_ROAD, 0.05);
      forEachCurbRun(inner[i], outer[i], inner[j], outer[j], len, lotTerrain === terrain ? 2.1 : 0.7, blocked, (t0, t1) => {
        const i0E = inner[i][0] + (inner[j][0] - inner[i][0]) * t0;
        const i0N = inner[i][1] + (inner[j][1] - inner[i][1]) * t0;
        const i1E = inner[i][0] + (inner[j][0] - inner[i][0]) * t1;
        const i1N = inner[i][1] + (inner[j][1] - inner[i][1]) * t1;
        const o0E = outer[i][0] + (outer[j][0] - outer[i][0]) * t0;
        const o0N = outer[i][1] + (outer[j][1] - outer[i][1]) * t0;
        const o1E = outer[i][0] + (outer[j][0] - outer[i][0]) * t1;
        const o1N = outer[i][1] + (outer[j][1] - outer[i][1]) * t1;

        const y0 = lotTerrain.heightAt(i0E, i0N);
        const y1 = lotTerrain.heightAt(i1E, i1N);
        const top0 = y0 + terrain.parkingLift + 0.11, top1 = y1 + terrain.parkingLift + 0.11;
        const bot0 = y0 - 0.15, bot1 = y1 - 0.15;

        buckets.trim.quad([i0E, top0, -i0N], [o0E, top0, -o0N], [o1E, top1, -o1N], [i1E, top1, -i1N], curbCol);
        buckets.trim.quad([i1E, bot1, -i1N], [i0E, bot0, -i0N], [i0E, top0, -i0N], [i1E, top1, -i1N], curbCol);
        buckets.trim.quad([o0E, bot0, -o0N], [o1E, bot1, -o1N], [o1E, top1, -o1N], [o0E, top0, -o0N], curbCol);
      });

      // 90° perpendicular stall lines strictly inside curbed edges >= 18 m (6 m corner margin keeps turning lanes clear)
      if (len >= 18) {
        const inNx = -nx, inNy = -ny;
        const stallW = 2.8;
        const stallD = 4.8;
        const margin = 6.0;
        const count = Math.floor((len - margin * 2) / stallW);
        for (let k = 0; k <= count; k++) {
          const distAlong = margin + k * stallW;
          const p0E = a[0] + (dx / len) * distAlong + inNx * 0.45;
          const p0N = a[1] + (dy / len) * distAlong + inNy * 0.45;
          const p1E = p0E + inNx * stallD;
          const p1N = p0N + inNy * stallD;
          const midE = (p0E + p1E) * 0.5, midN = (p0N + p1N) * 0.5;
          if (!pointInRing(p0E, p0N, ring) || !pointInRing(p1E, p1N, ring)) continue;
          if (pavement.inPathMask(midE, midN, MASK_ALL_PATHS, 0.55)) continue;
          if (nearBuildings.some((nb) => distSqToRing(midE, midN, nb.footprint) < 2.25)) continue;

          addDrapedStripe(buckets.paint, p0E, p0N, p1E, p1N, 0.055, lotTerrain, terrain.parkingLift + 0.014, stripeCol, 2);

          if (k < count && rand() < 0.42) {
            const cDist = distAlong + stallW * 0.5;
            const ce = a[0] + (dx / len) * cDist + inNx * (0.45 + stallD * 0.52);
            const cn = a[1] + (dy / len) * cDist + inNy * (0.45 + stallD * 0.52);
            if (
              pointInRing(ce, cn, ring) &&
              !pavement.inPathMask(ce, cn, MASK_ALL_PATHS, 0.9) &&
              !nearBuildings.some((nb) => distSqToRing(ce, cn, nb.footprint) < 4.0) &&
              !placedCars.some(([pe, pn]) => (pe - ce) ** 2 + (pn - cn) ** 2 < 11.56)
            ) {
              placedCars.push([ce, cn]);
              const carYaw = Math.atan2(inNy, inNx) + (rand() < 0.5 ? 0 : Math.PI);
              const carY = lotTerrain.heightAt(ce, cn) + terrain.parkingLift + 0.005;
              addCar(buckets.vehicle, buckets.glass, ce, cn, carY, carYaw, carPalette[Math.floor(rand() * carPalette.length)]);
            }
          }
        }
      }
    }
  }
}

// ---------- 4. Transit Fleet (GRT City Buses & GO Transit Coaches) ----------

/**
 * Detailed 40 ft GRT city bus or 45 ft GO Transit highway coach seated cleanly on the road.
 */
function addTransitBus(
  buckets: Buckets,
  e: number, n: number,
  terrain: Terrain,
  yaw: number,
  livery: "grt" | "go",
): void {
  const len = livery === "go" ? 13.4 : 12.1;
  const wid = 2.55;
  const bodyH = livery === "go" ? 3.25 : 2.85;
  const y = terrain.heightAt(e, n) + 0.04;

  const whiteCol = new THREE.Color(0xedf0f2);
  const accentCol = livery === "go" ? new THREE.Color(0x287838) : new THREE.Color(0x1f64ba); // GO emerald green vs GRT royal blue
  const darkTrim = new THREE.Color(0x262a2e);
  const winCol = new THREE.Color(0x202d38);
  const ledCol = new THREE.Color(0xffb628);
  const tailCol = new THREE.Color(0xd9362e);

  const c = Math.cos(yaw), s = Math.sin(yaw);
  const pos = (lx: number, ly: number, lz: number): [number, number, number] => [
    e + lx * c + lz * s,
    y + ly,
    -(n + lx * s - lz * c),
  ];

  // Lower skirt in agency livery color (y = 0.34 .. 1.18)
  const [le, ly, lz] = pos(0, 0.76, 0);
  buckets.vehicle.box(le, ly, lz, len, 0.84, wid, yaw, accentCol);

  // Upper body in crisp white (y = 1.18 .. bodyH)
  const upperH = bodyH - 1.18;
  const [ue, uy, uz] = pos(0, 1.18 + upperH * 0.5, 0);
  buckets.vehicle.box(ue, uy, uz, len - 0.08, upperH, wid - 0.02, yaw, whiteCol);

  // Roof accent stripe + HVAC pod(s)
  const [re, ry, rz] = pos(-0.6, bodyH + 0.16, 0);
  buckets.vehicle.box(re, ry, rz, 3.2, 0.30, 1.75, yaw, whiteCol);
  if (livery === "go") {
    const [re2, ry2, rz2] = pos(2.8, bodyH + 0.16, 0);
    buckets.vehicle.box(re2, ry2, rz2, 2.4, 0.28, 1.70, yaw, whiteCol);
    // Signature GO green top fascia strip
    const [te, ty, tz] = pos(0, bodyH - 0.14, 0);
    buckets.vehicle.box(te, ty, tz, len - 0.06, 0.24, wid + 0.02, yaw, accentCol);
  }

  // Continuous flush dark-tinted side passenger window band (both sides)
  const winH = livery === "go" ? 1.18 : 1.05;
  const winY = 1.32 + winH * 0.5;
  const [we, wy, wz] = pos(-0.15, winY, 0);
  buckets.glass.box(we, wy, wz, len - 0.9, winH, wid + 0.04, yaw, winCol);

  // Panoramic front windshield (+lx) with crisp side pillars & glowing amber LED destination sign
  const [fe, fy, fz] = pos(len * 0.5 - 0.02, 1.68, 0);
  buckets.glass.box(fe, fy, fz, 0.08, 1.48, wid - 0.30, yaw, winCol);
  for (const side of [-wid * 0.46, wid * 0.46]) {
    const [pe, py, pz] = pos(len * 0.5 - 0.01, 1.68, side);
    buckets.vehicle.box(pe, py, pz, 0.10, 1.56, 0.14, yaw, whiteCol);
  }
  const [de, dy, dz] = pos(len * 0.5 + 0.01, bodyH - 0.34, 0);
  buckets.glow.box(de, dy, dz, 0.06, 0.22, 1.48, yaw, ledCol);

  // Headlights & taillights
  for (const side of [-0.88, 0.88]) {
    const [he, hy, hz] = pos(len * 0.5 + 0.01, 0.68, side);
    buckets.glow.box(he, hy, hz, 0.05, 0.16, 0.32, yaw, new THREE.Color(0xfff7dc));
    const [be, by, bz] = pos(-len * 0.5 - 0.01, 0.78, side);
    buckets.glow.box(be, by, bz, 0.05, 0.22, 0.26, yaw, tailCol);
  }

  // Front & rear dark bumpers + tires
  const [b1e, b1y, b1z] = pos(len * 0.5 + 0.03, 0.42, 0);
  buckets.trim.box(b1e, b1y, b1z, 0.14, 0.24, wid, yaw, darkTrim);
  const [b2e, b2y, b2z] = pos(-len * 0.5 - 0.03, 0.42, 0);
  buckets.trim.box(b2e, b2y, b2z, 0.14, 0.24, wid, yaw, darkTrim);

  const axles = livery === "go" ? [-4.2, -2.7, 3.6] : [-3.5, 3.3];
  for (const ax of axles) {
    for (const side of [-wid * 0.48, wid * 0.48]) {
      const [xe, xy, xz] = pos(ax, 0.44, side);
      buckets.trim.box(xe, xy, xz, 0.88, 0.86, 0.28, yaw, darkTrim);
    }
  }
}

function buildTransitFleet(buckets: Buckets, terrain: Terrain): void {
  // 3 GRT 40-ft buses stopped cleanly inside the 8 m Transit Plaza Road lanes beside boarding bays
  // (matches satellite terminus_grid.png!)
  const [b1e, b1n] = tprToEN(185.0, -2.45); // Eastbound at East-South bay w1035250382
  addTransitBus(buckets, b1e, b1n, terrain, TPR_YAW, "grt");

  const [b2e, b2n] = tprToEN(56.0, 2.45); // Westbound at West-North bay w1035250377
  addTransitBus(buckets, b2e, b2n, terrain, TPR_YAW + Math.PI, "grt");

  const [b3e, b3n] = tprToEN(45.0, -2.45); // Eastbound at West-South bay w1035250378
  addTransitBus(buckets, b3e, b3n, terrain, TPR_YAW, "grt");

  // 2 GO Transit highway coaches in the north bus layover lane (exact spots of buses #8469 & #8503 on satellite z19!)
  // Layover lane runs roughly from (211.7, 437.2) to (193.1, 500.6) -> heading NNW
  const layYaw = Math.atan2(486.0 - 442.0, 194.5 - 208.5);
  addTransitBus(buckets, 203.8, 449.5, terrain, layYaw + Math.PI, "go");
  addTransitBus(buckets, 197.8, 467.8, terrain, layYaw + Math.PI, "go");
}

// ---------- 5. Wayfinding Totems, T-Truss Lampposts & Phillip St Entrance Props ----------

function addGRTTotem(buckets: Buckets, e: number, n: number, y: number, yaw: number): void {
  const silverCol = new THREE.Color(0xd2d6d8);
  const spineCol = new THREE.Color(0x525860);
  const grtBlue = new THREE.Color(0x1f64ba);
  const plinthCol = new THREE.Color(0xb8bab6);

  // Concrete plinth base
  buckets.trim.box(e, y + 0.08, -n, 1.05, 0.24, 0.44, yaw, plinthCol);
  // Tall brushed-silver monolith body (~4.1 m tall, matching 2025-05 pano h248.0_f35!)
  buckets.trim.box(e, y + 2.22, -n, 0.86, 4.10, 0.26, yaw, silverCol);
  // Dark charcoal vertical side accent spine
  const c = Math.cos(yaw), s = Math.sin(yaw);
  buckets.trim.box(e + 0.34 * c, y + 2.22, -(n + 0.34 * s), 0.22, 4.12, 0.28, yaw, spineCol);
  // Blue "GRT" top header strip on both faces
  buckets.trim.box(e - 0.08 * c, y + 3.92, -(n - 0.08 * s), 0.56, 0.34, 0.28, yaw, grtBlue);
  // Subtle dark route-info header strip mid-height
  buckets.trim.box(e - 0.08 * c, y + 3.40, -(n - 0.08 * s), 0.56, 0.38, 0.28, yaw, spineCol);
}

/**
 * Iconic University of Waterloo Station double-arm T-truss silver lamppost
 * (seen along both sides of Transit Plaza Rd in 2025-05 & 2026-10 Street View).
 */
function addTransitLamppost(buckets: Buckets, e: number, n: number, y: number, armYaw: number): void {
  const poleCol = new THREE.Color(0x8c949c);
  const baseCol = new THREE.Color(0xb6b8b4);
  const ledCol = new THREE.Color(0xfff6dc);

  // Square concrete pedestal + tall galvanized silver tapered pole
  buckets.trim.box(e, y + 0.30, -n, 0.44, 0.72, 0.44, armYaw, baseCol);
  buckets.trim.prism(e, n, y + 0.62, y + 7.25, 0.11, 0.075, 8, poleCol, true);

  // Twin symmetrical horizontal arms perpendicular to Transit Plaza Rd (extending +-2.1 m)
  const armSpan = 4.2;
  buckets.trim.box(e, y + 6.55, -n, armSpan, 0.08, 0.08, armYaw, poleCol);

  // Angled diagonal truss stay struts from pole apex (y+7.15) to both arm tips (iconic UW Station detail!)
  const c = Math.cos(armYaw), s = Math.sin(armYaw);
  const apex: [number, number, number] = [e, y + 7.15, -n];
  for (const dir of [-1, 1]) {
    const tipE = e + dir * 1.95 * c;
    const tipN = n + dir * 1.95 * s;
    buckets.trim.strut(apex, [tipE, y + 6.58, -tipN], 0.045, poleCol);
    // Flat sleek LED luminaire head at each arm tip
    buckets.trim.box(tipE, y + 6.50, -tipN, 0.52, 0.10, 0.26, armYaw, poleCol);
    buckets.glow.box(tipE, y + 6.43, -tipN, 0.42, 0.04, 0.20, armYaw, ledCol);
  }
}

function buildTerminusProps(
  buckets: Buckets,
  pavement: PavementIndex,
  terrain: Terrain,
  nearBuildings: Building[],
  railways: Railway[],
): void {
  const isClearProp = (e: number, n: number, minPad = 0.55): boolean => {
    if (pavement.inPathMask(e, n, MASK_ANY_ROAD, 0.5)) return false;
    if (pavement.inParking(e, n)) return false;
    for (const r of railways) {
      if (distSqToPolyline(e, n, r.points) < 16.0) return false;
    }
    for (const b of nearBuildings) {
      if (CANOPY_IDS.has(b.id)) continue;
      if (pointInRing(e, n, b.footprint) || distSqToRing(e, n, b.footprint) < minPad * minPad) return false;
    }
    return true;
  };

  // 1. GRT Wayfinding Totems
  for (const t of GRT_TOTEMS) {
    const [te, tn] = tprToEN(t.u, t.v);
    if (isClearProp(te, tn, 0.6)) {
      addGRTTotem(buckets, te, tn, terrain.heightAt(te, tn), t.yaw);
    }
  }

  // 2. Signature Double-Arm T-Truss Silver Lampposts along Transit Plaza Rd
  const armYaw = TPR_YAW + Math.PI * 0.5; // Arms reach toward Transit Plaza Rd & platform/cycleway
  for (const lp of PLAZA_LAMP_UVS) {
    const [le, ln] = tprToEN(lp.u, lp.v);
    if (!isClearProp(le, ln, 0.8)) continue;
    addTransitLamppost(buckets, le, ln, terrain.heightAt(le, ln), armYaw);
  }

  // 3. Phillip Street Entrance Props (verified in 2025-05 panos v-_98-9HsKZcaR2EaLvsJg & mhTjioA0Hq-YN4hM6i0TGQ)
  // Yellow fire hydrant with blue bonnet on NW corner of Phillip St & Transit Plaza Rd
  const [he, hn] = tprToEN(252.5, 6.2);
  if (!pavement.inPathMask(he, hn, MASK_ANY_ROAD, 0.3)) {
    const hy = terrain.heightAt(he, hn);
    buckets.trim.prism(he, hn, hy - 0.05, hy + 0.68, 0.14, 0.12, 8, new THREE.Color(0xe8b824), true);
    buckets.trim.prism(he, hn, hy + 0.68, hy + 0.82, 0.14, 0.06, 8, new THREE.Color(0x1f64ba), true);
  }

  // "Do Not Enter / BUSES EXCEPTED" sign posts on north & south corners at Phillip St
  const signPostCol = new THREE.Color(0x7c8288);
  const redCol = new THREE.Color(0xc82828);
  const whiteCol = new THREE.Color(0xf0f0ec);
  const blackCol = new THREE.Color(0x202428);
  for (const sv of [5.2, -5.2]) {
    const [se, sn] = tprToEN(250.0, sv);
    if (pavement.inPathMask(se, sn, MASK_ANY_ROAD, 0.3)) continue;
    const sy = terrain.heightAt(se, sn);
    buckets.trim.prism(se, sn, sy - 0.05, sy + 2.45, 0.035, 0.035, 6, signPostCol, true);
    // Red-and-white Do Not Enter sign + black "BUSES EXCEPTED" tab facing Phillip St (+u)
    buckets.trim.box(se, sy + 2.18, -sn, 0.04, 0.56, 0.56, TPR_YAW, whiteCol);
    buckets.trim.box(se + TPR_UX * 0.02, sy + 2.18, -(sn + TPR_UN * 0.02), 0.03, 0.42, 0.42, TPR_YAW, redCol);
    buckets.trim.box(se + TPR_UX * 0.03, sy + 2.18, -(sn + TPR_UN * 0.03), 0.02, 0.10, 0.34, TPR_YAW, whiteCol);
    buckets.trim.box(se, sy + 1.72, -sn, 0.04, 0.28, 0.52, TPR_YAW, blackCol);
  }

  // Dark-green pad-mounted electrical transformer box NE of Phillip St entrance (pano mhTjioA0Hq-YN4hM6i0TGQ 2025-05)
  const txE = 351.2, txN = 502.5;
  if (!pavement.inPathMask(txE, txN, MASK_ALL_PATHS, 0.6)) {
    const ty = terrain.heightAt(txE, txN);
    buckets.trim.box(txE, ty + 0.08, -txN, 2.5, 0.24, 2.0, TPR_YAW, new THREE.Color(0xbabbb6));
    buckets.trim.box(txE, ty + 0.92, -txN, 1.95, 1.48, 1.45, TPR_YAW, new THREE.Color(0x284a34));
  }

  // Inverted-U galvanized bike racks at central plaza & Phillip St north entrance
  const bikeSpots: [number, number][] = [
    [244.0, 9.8],
    [116.0, 9.5],
    [116.0, -9.5],
  ];
  for (const [bu, bv] of bikeSpots) {
    const [be, bn] = tprToEN(bu, bv);
    if (pavement.inPathMask(be, bn, MASK_ALL_PATHS, 0.45)) continue;
    const by = terrain.heightAt(be, bn);
    for (let k = -2; k <= 2; k++) {
      const [re, rn] = tprToEN(bu + k * 0.85, bv);
      buckets.trim.box(re, by + 0.40, -rn, 0.06, 0.80, 0.68, TPR_YAW, new THREE.Color(0x525860));
    }
  }
}

// ---------- 6. Surveyed Real Trees & Instanced Lawn Grass ----------

function addTree(buckets: Buckets, e: number, n: number, y: number, kind: TreeKind, h: number, seed: number): void {
  const rand = rng(seed);
  const trunkCol = new THREE.Color(0x5e4a38);
  const bury = 0.22;

  if (kind === "pine") {
    // Mature pine: tall bare lower trunk + irregular clustered conifer needle boughs
    const pineGreen = new THREE.Color(0x3e693b);
    buckets.trim.prism(e, n, y - bury, y + h * 0.78, 0.28, 0.14, 7, trunkCol, false);
    const clumps = 9;
    for (let k = 0; k < clumps; k++) {
      const f = k / (clumps - 1);
      const cy = y + h * (0.36 + f * 0.56);
      const spread = h * (0.20 - f * 0.10);
      const ang = rand() * Math.PI * 2;
      const off = spread * (0.3 + rand() * 0.55);
      const r = h * (0.17 - f * 0.065) * (0.82 + rand() * 0.36);
      const col = pineGreen.clone().offsetHSL((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.05, (rand() - 0.5) * 0.05);
      buckets.foliage.canopyBlob(e + Math.cos(ang) * off, cy, n + Math.sin(ang) * off, r, r * 0.62, r * 0.88, col);
    }
    return;
  }

  // Broadleaf / young tree: multi-lobe rounded crown
  const trunkH = kind === "young" ? h * 0.38 : h * 0.36;
  const trunkR = Math.max(0.08, h * 0.021);
  buckets.trim.prism(e, n, y - bury, y + trunkH, trunkR * 1.25, trunkR * 0.78, 7, trunkCol, false);

  const greenBase = kind === "young" ? new THREE.Color(0x6b944e) : new THREE.Color(0x5c8743);
  const crownR = kind === "young" ? h * 0.30 : h * 0.35;
  const crownBase = y + trunkH * 0.84;
  const crownH = h - trunkH * 0.84;

  const addLobe = (le: number, ln: number, cy: number, rx: number, ry: number, col: THREE.Color) => {
    buckets.foliage.prism(le, ln, cy - ry, cy - ry * 0.15, rx * 0.45, rx, 9, col, false);
    buckets.foliage.prism(le, ln, cy - ry * 0.15, cy + ry * 0.55, rx, rx * 0.72, 9, col, false);
    buckets.foliage.prism(le, ln, cy + ry * 0.55, cy + ry, rx * 0.72, rx * 0.18, 9, col, true);
  };

  addLobe(e, n, crownBase + crownH * 0.54, crownR * 0.88, crownH * 0.48, greenBase);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + rand() * 0.5;
    const dist = crownR * (0.36 + rand() * 0.16);
    const col = greenBase.clone().offsetHSL((rand() - 0.5) * 0.035, (rand() - 0.5) * 0.06, (rand() - 0.4) * 0.06);
    addLobe(
      e + Math.cos(ang) * dist,
      n + Math.sin(ang) * dist,
      crownBase + crownH * (0.42 + rand() * 0.18),
      crownR * 0.62,
      crownH * 0.34,
      col,
    );
  }
}

function buildTerminusTrees(
  buckets: Buckets,
  pavement: PavementIndex,
  terrain: Terrain,
  nearBuildings: Building[],
  lots: ParkingLot[],
  railways: Railway[],
): void {
  const isClear = (e: number, n: number): boolean => {
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.95)) return false;
    if (pavement.inParking(e, n)) return false;
    for (const slab of PLATFORM_SLABS) {
      const [u, v] = enToTpr(e, n);
      if (u >= slab.u0 - 1.2 && u <= slab.u1 + 1.2 && v >= slab.v0 - 1.2 && v <= slab.v1 + 1.2) return false;
    }
    for (const r of railways) {
      if (distSqToPolyline(e, n, r.points) < 25.0) return false;
    }
    if (lots.some((l) => pointInRing(e, n, l.footprint) || distSqToRing(e, n, l.footprint) < 1.5)) return false;
    if (nearBuildings.some((b) => pointInRing(e, n, b.footprint) || distSqToRing(e, n, b.footprint) < 4.5)) return false;
    return true;
  };

  for (let i = 0; i < TERMINUS_TREES.length; i++) {
    const tr = TERMINUS_TREES[i];
    let pe = tr.e, pn = tr.n;
    if (!isClear(pe, pn)) {
      let found = false;
      for (const rad of [1.0, 2.0, 3.0]) {
        for (let a = 0; a < 12; a++) {
          const ang = (a / 12) * Math.PI * 2;
          const ce = tr.e + Math.cos(ang) * rad;
          const cn = tr.n + Math.sin(ang) * rad;
          if (isClear(ce, cn)) { pe = ce; pn = cn; found = true; break; }
        }
        if (found) break;
      }
      if (!found) continue;
    }
    addTree(buckets, pe, pn, terrain.heightAt(pe, pn), tr.kind, tr.h, 88100 + i * 43);
  }
}

function buildTerminusGrass(
  nearBuildings: Building[],
  lots: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  railways: Railway[],
): THREE.InstancedMesh | null {
  const rand = rng(612399);
  const SPACING = 0.92;
  const base = new THREE.Color(0x88ae5e);
  const tmpCol = new THREE.Color();

  const makeBoxes = (rings: Vec2[][], pad: number) =>
    rings.map((ring) => {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < ring.length; i++) {
        const x = ring[i][0], y = ring[i][1];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      return { ring, minX: minX - pad, maxX: maxX + pad, minY: minY - pad, maxY: maxY + pad };
    });
  const railBoxes = makeBoxes(railways.map((r) => r.points), 4.6);
  const lotBoxes = makeBoxes(lots.map((l) => l.footprint), Math.sqrt(0.45));
  const bldgBoxes = makeBoxes(nearBuildings.map((b) => b.footprint), Math.sqrt(1.8));

  const blocked = (e: number, n: number): boolean => {
    // Avoid double-density overlap with engineering.ts grass bbox (E in [158, 432], N in [152, 396])
    if (e >= 158 && n <= 396) return true;
    // Skip concrete boarding platforms
    const [u, v] = enToTpr(e, n);
    if (u < -25 || u > 268 || Math.abs(v) > 58) return true;
    for (const slab of PLATFORM_SLABS) {
      if (u >= slab.u0 - 0.5 && u <= slab.u1 + 0.5 && v >= slab.v0 - 0.5 && v <= slab.v1 + 0.5) return true;
    }
    // Keep strictly clear of railway ballast/tracks
    for (let i = 0; i < railBoxes.length; i++) {
      const rb = railBoxes[i];
      if (e < rb.minX || e > rb.maxX || n < rb.minY || n > rb.maxY) continue;
      if (distSqToPolyline(e, n, rb.ring) < 20.25) return true;
    }
    // Keep clear of BEG Test Hut & AVRIL west concrete garage apron
    if (Math.hypot(e - BEG_TEST_HUT.e, n - BEG_TEST_HUT.n) < 4.5) return true;
    if (u >= 114.5 && u <= 122.0 && v >= -40.0 && v <= -19.0) return true;
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.52)) return true;
    if (pavement.inParking(e, n)) return true;
    for (let i = 0; i < lotBoxes.length; i++) {
      const lb = lotBoxes[i];
      if (e < lb.minX || e > lb.maxX || n < lb.minY || n > lb.maxY) continue;
      if (pointInRing(e, n, lb.ring) || distSqToRing(e, n, lb.ring) < 0.45) return true;
    }
    for (let i = 0; i < bldgBoxes.length; i++) {
      const bb = bldgBoxes[i];
      if (e < bb.minX || e > bb.maxX || n < bb.minY || n > bb.maxY) continue;
      if (pointInRing(e, n, bb.ring) || distSqToRing(e, n, bb.ring) < 1.8) return true;
    }
    return false;
  };

  const maxTufts = Math.ceil((TERM_MAX_E - TERM_MIN_E) / SPACING) * Math.ceil((TERM_MAX_N - TERM_MIN_N) / SPACING);
  const matBuf = new Float32Array(maxTufts * 16);
  const colBuf = new Float32Array(maxTufts * 3);
  let count = 0;

  for (let e = TERM_MIN_E; e < TERM_MAX_E; e += SPACING) {
    for (let n = TERM_MIN_N; n < TERM_MAX_N; n += SPACING) {
      const pe = e + rand() * SPACING;
      const pn = n + rand() * SPACING;
      if (blocked(pe, pn)) continue;
      const s = 0.72 + rand() * 0.52;
      const rotY = rand() * Math.PI;
      const sy = s * (0.78 + rand() * 0.42);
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

      tmpCol.copy(base).offsetHSL((rand() - 0.5) * 0.03, (rand() - 0.5) * 0.06, (rand() - 0.5) * 0.06);
      const cOff = count * 3;
      colBuf[cOff] = tmpCol.r;
      colBuf[cOff + 1] = tmpCol.g;
      colBuf[cOff + 2] = tmpCol.b;
      count++;
    }
  }

  if (count === 0) return null;

  // Crossed 3-blade tuft geometry: emit BOTH faces as FrontSide with upward normals (0,1,0)
  const pos: number[] = [];
  const norm: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const cx = Math.cos(a) * 0.12, cz = Math.sin(a) * 0.12;
    pos.push(-cx, 0, -cz, cx, 0, cz, 0, 0.16, 0);
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    pos.push(cx, 0, cz, -cx, 0, -cz, 0, 0.16, 0);
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));

  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.FrontSide });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = "terminus-lawn-grass";
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.array.set(matBuf.subarray(0, count * 16));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(colBuf.subarray(0, count * 3), 3);
  mesh.frustumCulled = false;
  return mesh;
}

// ---------- Entry Point ----------

export interface TerminusLandmarkResult {
  group: THREE.Group;
  handledIds: Set<string>;
  handledParkingIds: Set<string>;
}

export function buildTerminusLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain = Terrain.flat(),
  _lotHeights: Map<string, number> = new Map(),
  maxAnisotropy = 8,
): TerminusLandmarkResult {
  const group = new THREE.Group();
  group.name = "bus-terminus-landmarks";

  const handledIds = new Set<string>([...CANOPY_IDS, AVRIL_ID]);
  const handledParkingIds = new Set<string>(TERMINUS_PARKING_IDS);

  const buckets = makeBuckets();

  // 1. Concrete boarding platforms beneath all 4 bus bay clusters
  buildBoardingPlatforms(buckets, terrain);

  // 2. All 7 Bus Terminus canopies + AVRIL research lab
  for (const b of world.buildings) {
    if (CANOPY_IDS.has(b.id)) {
      buildBusCanopy(b, buckets, terrain);
    } else if (b.id === AVRIL_ID) {
      buildAVRIL(b, buckets, terrain);
    }
  }

  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= TERM_MIN_E - 25 && e <= TERM_MAX_E + 25 && n >= TERM_MIN_N - 25 && n <= TERM_MAX_N + 25),
  );
  const nearLots = parking.filter((p) =>
    p.footprint.some(([e, n]) => e >= TERM_MIN_E - 25 && e <= TERM_MAX_E + 25 && n >= TERM_MIN_N - 25 && n <= TERM_MAX_N + 25),
  );
  const termLots = parking.filter((p) => TERMINUS_PARKING_IDS.has(p.id));
  const railways = world.railways ?? [];

  // 3. Parking lot w175811073, transit fleet, streetscape props & surveyed trees
  buildTerminusParkingLot(termLots, buckets, pavement, terrain, nearBuildings);
  buildTransitFleet(buckets, terrain);
  buildTerminusProps(buckets, pavement, terrain, nearBuildings, railways);
  buildTerminusTrees(buckets, pavement, terrain, nearBuildings, nearLots, railways);

  const addBucket = (name: string, acc: Accum, mat: THREE.Material, cast = true, receive = true) => {
    const geo = acc.toGeometry();
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    group.add(mesh);
  };

  addBucket(
    "terminus-fascia",
    buckets.fascia,
    new THREE.MeshStandardMaterial({
      map: makePanelTexture(maxAnisotropy),
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.28,
    }),
  );
  addBucket(
    "terminus-soffit",
    buckets.soffit,
    new THREE.MeshStandardMaterial({
      map: makeGoldSoffitTexture(maxAnisotropy),
      vertexColors: true,
      roughness: 0.48,
      metalness: 0.10,
      // Warm ground-bounce fill so the downward-facing UW gold soffit glows naturally like Street View
      emissive: new THREE.Color(0xc88416),
      emissiveIntensity: 0.48,
    }),
  );
  addBucket(
    "terminus-platforms",
    buckets.platform,
    new THREE.MeshStandardMaterial({
      map: makeConcreteTexture(maxAnisotropy),
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    false,
    true,
  );
  addBucket(
    "terminus-trim",
    buckets.trim,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.65,
      metalness: 0.18,
    }),
  );
  addBucket(
    "terminus-glass",
    buckets.glass,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.14,
      metalness: 0.52,
    }),
  );
  addBucket(
    "terminus-shelter-glass",
    buckets.shelterGlass,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.10,
      metalness: 0.30,
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    }),
    false,
    true,
  );
  addBucket(
    "terminus-roof",
    buckets.roof,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.84,
      metalness: 0.06,
    }),
    false,
    true,
  );
  addBucket(
    "terminus-asphalt",
    buckets.asphalt,
    new THREE.MeshStandardMaterial({
      map: makeAsphaltTexture(maxAnisotropy),
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    false,
    true,
  );
  addBucket(
    "terminus-paint",
    buckets.paint,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
    false,
    true,
  );
  addBucket(
    "terminus-vehicles",
    buckets.vehicle,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.30,
      metalness: 0.32,
    }),
  );
  addBucket(
    "terminus-foliage",
    buckets.foliage,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
    }),
  );
  addBucket(
    "terminus-glow",
    buckets.glow,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
    }),
    false,
    false,
  );

  const grass = buildTerminusGrass(nearBuildings, nearLots, pavement, terrain, railways);
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
