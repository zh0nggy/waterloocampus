import * as THREE from "three";
import type { Building, ParkingLot, Path, Vec2, WorldData } from "@wc/shared";
import { isAnyRoad, MASK_ALL_PATHS, MASK_ANY_ROAD, type PavementIndex } from "../pavement";
import { Terrain } from "../terrain";

// Engineering East District OSM building IDs (E5, E7 Pearl Sullivan, E6 + E5–E3 Overpass part)
const ENG_IDS = {
  e5: "w51125806",
  e7: "w382735686",
  e6: "w158807251",
  e3: "w43250605", // Only part[0] (E5–E3 Overpass) is replaced via handledPartKeys
} as const;

const ENG_PARKING_IDS = new Set<string>([
  "w133945881", // North of E5 parking lot (Lot B)
  "w309783310", // East of E6 parking lot
]);

// Bounding box of Engineering East district (local campus metres)
const ENG_MIN_E = 158, ENG_MAX_E = 432, ENG_MIN_N = 152, ENG_MAX_N = 396;

type TreeKind = "pine" | "spruce" | "columnar" | "broad" | "young";

/**
 * Street-View-surveyed real tree positions around E5, E6, E7, and the E5–E3 overpass.
 * Located by ray-casting trunk bases from 640x640 / 90deg Street View panos onto the LiDAR terrain.
 */
const ENG_TREES: { e: number; n: number; kind: TreeKind; h: number; note: string }[] = [
  // South service drive lawn strip in front of E5 & E7 (panos U1y_GJTFtbTekDO4RnDaYA 2020-10 & KnwJFLJ__7_SudsVCOIXFA 2019-07)
  { e: 264.5, n: 207.2, kind: "broad", h: 7.4, note: "U1y_GJTFtbTekDO4RnDaYA 2020-10" },
  { e: 281.0, n: 213.8, kind: "broad", h: 8.6, note: "U1y_GJTFtbTekDO4RnDaYA 2020-10" },
  { e: 299.5, n: 220.4, kind: "broad", h: 6.4, note: "U1y_GJTFtbTekDO4RnDaYA 2020-10" },
  { e: 315.8, n: 226.5, kind: "young", h: 5.8, note: "U1y_GJTFtbTekDO4RnDaYA 2020-10" },
  // Between E7 SE and E6 SW (panos KnwJFLJ__7_SudsVCOIXFA 2019-07 & 97w0Wmcq0mjs-azSjOd_kA 2023-08)
  { e: 328.0, n: 233.5, kind: "broad", h: 7.6, note: "97w0Wmcq0mjs-azSjOd_kA 2023-08" },
  { e: 363.2, n: 242.5, kind: "broad", h: 6.8, note: "97w0Wmcq0mjs-azSjOd_kA 2023-08" },
  // North of E7 / beside E7–E6 bridge & NW corner (pano OmZEn7lhpDYDVpH8lDamaA 2019-07)
  { e: 303.5, n: 304.2, kind: "broad", h: 7.2, note: "OmZEn7lhpDYDVpH8lDamaA 2019-07" },
  { e: 296.2, n: 309.8, kind: "broad", h: 6.6, note: "OmZEn7lhpDYDVpH8lDamaA 2019-07" },
  { e: 266.8, n: 313.5, kind: "young", h: 4.8, note: "OmZEn7lhpDYDVpH8lDamaA 2019-07" },
  // West of E5 across Ring Rd lawn (pano SXY6TtZyymj6rCHpHvk0Kg 2025-05)
  { e: 201.5, n: 249.0, kind: "broad", h: 12.2, note: "SXY6TtZyymj6rCHpHvk0Kg 2025-05" },
  // NE embankment east of E6 parking lot along Phillip St (pano 8q6xIvLacHBB0bJ5pjul0g 2025-05)
  { e: 421.5, n: 318.0, kind: "broad", h: 9.8, note: "8q6xIvLacHBB0bJ5pjul0g 2025-05" },
  { e: 416.8, n: 329.0, kind: "broad", h: 9.4, note: "8q6xIvLacHBB0bJ5pjul0g 2025-05" },
];

/**
 * Street-View-only E5–E3 Overpass structural pier centers along the curved bridge centerline
 * (panos 5O660dOfwkOiLJ4tMjhELQ 2025-05 & U1y_GJTFtbTekDO4RnDaYA 2020-10).
 */
const OVERPASS_PIERS: Vec2[] = [
  [211.2, 165.4], // E3 Ring Road sidewalk pier (visible right in front of E3 brick wall)
  [225.4, 177.2], // ION LRT / Laurel Trail median pier
  [241.0, 189.9], // E5 south embankment pier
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
  chevron: Accum;   // E5 & E7 iconic silver-white diamond/chevron facade
  e6zinc: Accum;    // E6 dark slate-zinc panels with staggered barcode windows
  curtain: Accum;   // Teal-silver reflective curtain-wall glass (overpass, bridges, atriums, ribbons)
  ribbed: Accum;    // Dark charcoal vertical-ribbed metal (E5 NW bay, mechanical penthouses)
  trim: Accum;      // Concrete, aluminum mullions, piers, bollards, canopies, railings
  glass: Accum;     // Solid reflective dark glass (doors, recessed skylights, accents)
  roof: Accum;      // Roof membranes & gravel ballast
  asphalt: Accum;   // Parking lot asphalt
  paint: Accum;     // Parking lot stall stripes
  car: Accum;       // Parked cars
  foliage: Accum;   // Surveyed trees
  glow: Accum;      // Lamppost luminaires
}

function makeBuckets(): Buckets {
  return {
    chevron: new Accum(),
    e6zinc: new Accum(),
    curtain: new Accum(),
    ribbed: new Accum(),
    trim: new Accum(),
    glass: new Accum(),
    roof: new Accum(),
    asphalt: new Accum(),
    paint: new Accum(),
    car: new Accum(),
    foliage: new Accum(),
    glow: new Accum(),
  };
}

// ---------- Procedural Textures ----------

/**
 * E5 & E7 iconic silver-white architectural diamond/chevron facade.
 * 1 UV unit = 12 m horizontal x 4.0 m vertical (1 storey high, 2 diamond bays wide).
 */
function makeEngChevronTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 512, H = 256;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;

  // Base light silver-gray metallic/fritted glass backdrop
  ctx.fillStyle = "#cfd6dc";
  ctx.fillRect(0, 0, W, H);

  // Draw 2 wide diamond/chevron modules across W, 1 full storey across H
  const bays = 2;
  const bw = W / bays;
  for (let i = 0; i < bays; i++) {
    const x0 = i * bw;
    const xm = x0 + bw * 0.5;
    const x1 = x0 + bw;
    const ym = H * 0.52;

    // Upper-left bright white-silver facet
    ctx.fillStyle = "#e6ebef";
    ctx.beginPath();
    ctx.moveTo(x0, 0); ctx.lineTo(xm, 0); ctx.lineTo(x0, ym);
    ctx.closePath(); ctx.fill();

    // Upper-right bright white-silver facet
    ctx.fillStyle = "#dde3e8";
    ctx.beginPath();
    ctx.moveTo(xm, 0); ctx.lineTo(x1, 0); ctx.lineTo(x1, ym);
    ctx.closePath(); ctx.fill();

    // Central upper shaded diamond triangle (signature E5/E7 contrast!)
    const gradTop = ctx.createLinearGradient(xm, 0, xm, ym);
    gradTop.addColorStop(0, "#aeb8c0");
    gradTop.addColorStop(1, "#8f9ba5");
    ctx.fillStyle = gradTop;
    ctx.beginPath();
    ctx.moveTo(xm, 0); ctx.lineTo(x1, ym); ctx.lineTo(x0, ym);
    ctx.closePath(); ctx.fill();

    // Lower-left medium-light facet
    ctx.fillStyle = "#c4cdd4";
    ctx.beginPath();
    ctx.moveTo(x0, ym); ctx.lineTo(xm, H); ctx.lineTo(x0, H);
    ctx.closePath(); ctx.fill();

    // Lower-right medium-light facet
    ctx.fillStyle = "#bcc6ce";
    ctx.beginPath();
    ctx.moveTo(x1, ym); ctx.lineTo(x1, H); ctx.lineTo(xm, H);
    ctx.closePath(); ctx.fill();

    // Lower central bright diamond triangle
    const gradBot = ctx.createLinearGradient(xm, ym, xm, H);
    gradBot.addColorStop(0, "#e5eaee");
    gradBot.addColorStop(1, "#d5dce2");
    ctx.fillStyle = gradBot;
    ctx.beginPath();
    ctx.moveTo(x0, ym); ctx.lineTo(x1, ym); ctx.lineTo(xm, H);
    ctx.closePath(); ctx.fill();

    // Subtle diagonal crease lines
    ctx.strokeStyle = "rgba(70,82,92,0.22)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0, ym); ctx.lineTo(xm, 0); ctx.lineTo(x1, ym); ctx.lineTo(xm, H); ctx.closePath();
    ctx.stroke();
  }

  // Subtle vertical curtain-wall mullion seams (8 panels per tile)
  ctx.strokeStyle = "rgba(65,78,88,0.28)";
  ctx.lineWidth = 2;
  for (let k = 0; k < 8; k++) {
    const x = (k / 8) * W;
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
  }

  // Horizontal silver floor spandrel rail at top/bottom of each storey
  ctx.fillStyle = "#7a8690";
  ctx.fillRect(0, 0, W, 6);
  ctx.fillStyle = "#eef2f5";
  ctx.fillRect(0, 6, W, 5);
  ctx.fillStyle = "#6c7882";
  ctx.fillRect(0, H - 5, W, 5);

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * E6 dark slate-zinc architectural cladding with randomized staggered vertical barcode windows.
 * 1 UV unit = 16 m horizontal x 12 m vertical (3 storeys).
 */
function makeE6ZincBarcodeTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 512, H = 384;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;

  // Dark slate-zinc metal panels (balanced for sunlit & shaded facades)
  ctx.fillStyle = "#747e86";
  ctx.fillRect(0, 0, W, H);

  const rand = rng(60606);
  const cols = 16;
  const rows = 3;
  const cw = W / cols;
  const rh = H / rows;

  // Subtle panel tone variation
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const v = 110 + Math.floor(rand() * 16);
      ctx.fillStyle = `rgb(${v - 4},${v + 2},${v + 6})`;
      ctx.fillRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
    }
  }

  // Staggered vertical barcode windows (mix of narrow 1-col and wide 2-col tall windows)
  for (let r = 0; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      const roll = rand();
      if (roll < 0.36) {
        // 1-col narrow vertical window
        const wx = c * cw + 3;
        const wy = r * rh + 12;
        const ww = cw - 6;
        const wh = rh - 22;
        const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        g.addColorStop(0, "#466270");
        g.addColorStop(0.45, "#678594");
        g.addColorStop(1, "#354b56");
        ctx.fillStyle = g;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.strokeStyle = "#2b3238";
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, ww, wh);
        c += 1;
      } else if (roll < 0.56 && c + 1 < cols) {
        // 2-col wide window with dark spandrel bar
        const wx = c * cw + 3;
        const wy = r * rh + 12;
        const ww = cw * 2 - 6;
        const wh = rh - 22;
        const g = ctx.createLinearGradient(wx, wy, wx, wy + wh);
        g.addColorStop(0, "#4c6a78");
        g.addColorStop(0.5, "#7291a0");
        g.addColorStop(1, "#374f5b");
        ctx.fillStyle = g;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = "#3c4a52";
        ctx.fillRect(wx, wy + wh * 0.62, ww, 5);
        ctx.strokeStyle = "#2b3238";
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, ww, wh);
        c += 2;
      } else {
        c += 1;
      }
    }
  }

  // Crisp architectural panel grid seams
  ctx.strokeStyle = "rgba(32,38,42,0.55)";
  ctx.lineWidth = 2;
  for (let c = 0; c <= cols; c++) {
    ctx.beginPath(); ctx.moveTo(c * cw, 0); ctx.lineTo(c * cw, H); ctx.stroke();
  }
  for (let r = 0; r <= rows; r++) {
    ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(W, r * rh); ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Teal-silver reflective curtain wall with vertical & horizontal aluminum mullions.
 * 1 UV unit = 6 m horizontal x 4 m vertical.
 */
function makeCurtainWallTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 256, H = 256;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;

  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#5e7f90");
  g.addColorStop(0.35, "#8aa8b8");
  g.addColorStop(0.65, "#4c6b7c");
  g.addColorStop(1, "#3a5464");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical reflection streaks
  const cols = 4;
  const cw = W / cols;
  for (let i = 0; i < cols; i++) {
    ctx.fillStyle = i % 2 === 0 ? "rgba(220,240,250,0.08)" : "rgba(20,35,45,0.08)";
    ctx.fillRect(i * cw, 0, cw, H);
  }

  // Crisp silver-aluminum vertical mullions
  ctx.fillStyle = "#c4ccd2";
  for (let i = 0; i < cols; i++) {
    ctx.fillRect(i * cw, 0, 5, H);
  }
  // Horizontal transom rails
  ctx.fillStyle = "#b4bec6";
  ctx.fillRect(0, 0, W, 6);
  ctx.fillRect(0, Math.round(H * 0.72), W, 4);
  ctx.fillRect(0, H - 6, W, 6);

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Dark charcoal vertical-ribbed metal cladding (E5 NW bay & rooftop mechanical penthouses). */
function makeDarkRibbedMetalTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 128, H = 128;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#545c64";
  ctx.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 8) {
    ctx.fillStyle = "#66707a";
    ctx.fillRect(x, 0, 3, H);
    ctx.fillStyle = "#40474e";
    ctx.fillRect(x + 4, 0, 2, H);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const W = 256, H = 256;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#484b4f";
  ctx.fillRect(0, 0, W, H);
  const rand = rng(4242);
  for (let i = 0; i < 4000; i++) {
    const x = rand() * W, y = rand() * H;
    const v = 58 + Math.floor(rand() * 34);
    ctx.fillStyle = `rgb(${v},${v + 1},${v + 2})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

// ---------- Polygon & Geometry Helpers ----------

function ringArea(ring: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i];
    const [x1, y1] = ring[(i + 1) % ring.length];
    a += x0 * y1 - x1 * y0;
  }
  return a * 0.5;
}

function ensureCCW(ring: Vec2[]): Vec2[] {
  return ringArea(ring) < 0 ? [...ring].reverse() : ring;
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
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((x - a[0]) * dx + (y - a[1]) * dy) / l2 : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const ex = x - (a[0] + t * dx), ey = y - (a[1] + t * dy);
    const d2 = ex * ex + ey * ey;
    if (d2 < best) best = d2;
  }
  return best;
}

function ringCentroid(ring: Vec2[]): Vec2 {
  let sx = 0, sy = 0;
  for (const [x, y] of ring) { sx += x; sy += y; }
  return [sx / ring.length, sy / ring.length];
}

/** Robust median terrain elevation around a ring (preserves E5's true Level-1 base below its Level-2 west entrance landing). */
function ringMedianTerrainY(ring: Vec2[], terrain: Terrain): number {
  const ys = ring.map(([e, n]) => terrain.heightAt(e, n)).sort((a, b) => a - b);
  return ys[Math.floor(ys.length * 0.5)] ?? 0;
}

/** Offset a CCW ring outward (>0) or inward (<0) with miter clamping. */
function offsetRing(ring: Vec2[], dist: number): Vec2[] {
  const r = ensureCCW(ring);
  const n = r.length;
  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = r[(i - 1 + n) % n];
    const curr = r[i];
    const next = r[(i + 1) % n];
    const dx0 = curr[0] - prev[0], dy0 = curr[1] - prev[1];
    const l0 = Math.hypot(dx0, dy0) || 1;
    const nx0 = dy0 / l0, ny0 = -dx0 / l0; // outward normal for CCW
    const dx1 = next[0] - curr[0], dy1 = next[1] - curr[1];
    const l1 = Math.hypot(dx1, dy1) || 1;
    const nx1 = dy1 / l1, ny1 = -dx1 / l1;
    let bx = nx0 + nx1, by = ny0 + ny1;
    const bl = Math.hypot(bx, by);
    if (bl < 1e-4) {
      out.push([curr[0] + nx0 * dist, curr[1] + ny0 * dist]);
    } else {
      bx /= bl; by /= bl;
      const dot = Math.max(0.35, bx * nx0 + by * ny0);
      const scale = Math.min(2.2, 1 / dot) * dist;
      out.push([curr[0] + bx * scale, curr[1] + by * scale]);
    }
  }
  return out;
}

/** Add a flat horizontal polygon cap (CCW ring -> upward facing if up=true, downward if up=false). */
function addFlatCap(
  acc: Accum,
  ring: Vec2[],
  y: number,
  col: THREE.Color,
  up = true,
  uvScale = 8,
): void {
  const ccw = ensureCCW(ring);
  const contour = ccw.map(([x, ny]) => new THREE.Vector2(x, ny));
  const faces = THREE.ShapeUtils.triangulateShape(contour, []);
  for (const [ia, ib, ic] of faces) {
    const a = ccw[ia], b = ccw[ib], c = ccw[ic];
    const va: [number, number, number] = [a[0], y, -a[1]];
    const vb: [number, number, number] = [b[0], y, -b[1]];
    const vc: [number, number, number] = [c[0], y, -c[1]];
    if (up) {
      acc.tri(va, vb, vc, col, [a[0] / uvScale, a[1] / uvScale], [b[0] / uvScale, b[1] / uvScale], [c[0] / uvScale, c[1] / uvScale]);
    } else {
      acc.tri(va, vc, vb, col, [a[0] / uvScale, a[1] / uvScale], [c[0] / uvScale, c[1] / uvScale], [b[0] / uvScale, b[1] / uvScale]);
    }
  }
}

/** Extrude vertical walls around a CCW ring from y0 to y1. */
function addRingWalls(
  acc: Accum,
  ring: Vec2[],
  y0: number,
  y1: number,
  col: THREE.Color,
  uTile: number,
  vTile: number,
  edgeFilter?: (a: Vec2, b: Vec2, nx: number, ny: number, len: number) => boolean,
): void {
  const ccw = ensureCCW(ring);
  const h = y1 - y0;
  if (h <= 0.01) return;
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], b = ccw[(i + 1) % ccw.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.05) continue;
    const nx = dy / len, ny = -dx / len;
    if (edgeFilter && !edgeFilter(a, b, nx, ny, len)) continue;
    const p0: [number, number, number] = [a[0], y0, -a[1]];
    const p1: [number, number, number] = [b[0], y0, -b[1]];
    const p2: [number, number, number] = [b[0], y1, -b[1]];
    const p3: [number, number, number] = [a[0], y1, -a[1]];
    acc.quad(p0, p1, p2, p3, col, len / uTile, h / vTile);
  }
}

/** Add a slim roof parapet/coping band around a CCW ring. */
function addRoofCoping(
  acc: Accum,
  ring: Vec2[],
  roofY: number,
  height: number,
  thickness: number,
  col: THREE.Color,
): void {
  const outer = offsetRing(ring, 0.08);
  const inner = offsetRing(ring, -thickness);
  addRingWalls(acc, outer, roofY - 0.12, roofY + height, col, 4, 2);
  // Top rim
  const ccwO = ensureCCW(outer);
  const ccwI = ensureCCW(inner);
  const yTop = roofY + height;
  for (let i = 0; i < ccwO.length; i++) {
    const o0 = ccwO[i], o1 = ccwO[(i + 1) % ccwO.length];
    const i0 = ccwI[i], i1 = ccwI[(i + 1) % ccwI.length];
    acc.quad(
      [o0[0], yTop, -o0[1]],
      [o1[0], yTop, -o1[1]],
      [i1[0], yTop, -i1[1]],
      [i0[0], yTop, -i0[1]],
      col,
    );
  }
}

/** Add a wall-aligned architectural feature (panel, window band, recess, door, canopy) on segment a->b. */
function addWallBand(
  acc: Accum,
  a: Vec2,
  b: Vec2,
  t0: number,
  t1: number,
  y0: number,
  y1: number,
  outOff: number,
  col: THREE.Color,
  uTile = 6,
  vTile = 4,
): void {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy);
  if (len < 0.05) return;
  const nx = dy / len, ny = -dx / len;
  const ax = a[0] + dx * t0 + nx * outOff;
  const ay = a[1] + dy * t0 + ny * outOff;
  const bx = a[0] + dx * t1 + nx * outOff;
  const by = a[1] + dy * t1 + ny * outOff;
  const segLen = len * (t1 - t0);
  acc.quad(
    [ax, y0, -ay],
    [bx, y0, -by],
    [bx, y1, -by],
    [ax, y1, -ay],
    col,
    segLen / uTile,
    (y1 - y0) / vTile,
  );
}

/** Add a 3D wall-aligned box centered at (e, n) with outward normal (nx, ny). */
function addWallBox(
  acc: Accum,
  e: number,
  n: number,
  nx: number,
  ny: number,
  y0: number,
  y1: number,
  width: number,
  depth: number,
  col: THREE.Color,
): void {
  // Local +x along tangent (-ny, nx), local +z along outward Three.js normal (nx, -ny)
  const yaw = Math.atan2(nx, -ny);
  acc.box(e, (y0 + y1) * 0.5, -n, width, y1 - y0, depth, yaw, col, 4, 4);
}

/** Drape a triangulated polygon cleanly onto graded terrain (depth limit 12 so every triangle hits maxEdge). */
function addDrapedCap(
  acc: Accum,
  ring: Vec2[],
  terrain: Terrain,
  yOff: number,
  col: THREE.Color,
  maxEdge = 2.6,
): void {
  const ccw = ensureCCW(ring);
  if (terrain.isFlat) {
    addFlatCap(acc, ccw, yOff, col, true, 8);
    return;
  }
  const contour = ccw.map(([x, ny]) => new THREE.Vector2(x, ny));
  const faces = THREE.ShapeUtils.triangulateShape(contour, []);

  const emitTri = (a: Vec2, b: Vec2, c: Vec2, depth: number): void => {
    const ab = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const ca = Math.hypot(a[0] - c[0], a[1] - c[1]);
    if (depth < 12 && Math.max(ab, bc, ca) > maxEdge) {
      if (ab >= bc && ab >= ca) {
        const m: Vec2 = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
        emitTri(a, m, c, depth + 1);
        emitTri(m, b, c, depth + 1);
      } else if (bc >= ab && bc >= ca) {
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
    const ya = terrain.heightAt(a[0], a[1]) + yOff;
    const yb = terrain.heightAt(b[0], b[1]) + yOff;
    const yc = terrain.heightAt(c[0], c[1]) + yOff;
    const mx = (a[0] + b[0] + c[0]) / 3;
    const my = (a[1] + b[1] + c[1]) / 3;
    const ym = terrain.heightAt(mx, my) + yOff + 0.014;
    const va: [number, number, number] = [a[0], ya, -a[1]];
    const vb: [number, number, number] = [b[0], yb, -b[1]];
    const vc: [number, number, number] = [c[0], yc, -c[1]];
    if (ym > (ya + yb + yc) / 3 + 0.005) {
      const vm: [number, number, number] = [mx, ym, -my];
      acc.tri(va, vb, vm, col, [a[0] / 8, a[1] / 8], [b[0] / 8, b[1] / 8], [mx / 8, my / 8]);
      acc.tri(vb, vc, vm, col, [b[0] / 8, b[1] / 8], [c[0] / 8, c[1] / 8], [mx / 8, my / 8]);
      acc.tri(vc, va, vm, col, [c[0] / 8, c[1] / 8], [a[0] / 8, a[1] / 8], [mx / 8, my / 8]);
    } else {
      acc.tri(va, vb, vc, col, [a[0] / 8, a[1] / 8], [b[0] / 8, b[1] / 8], [c[0] / 8, c[1] / 8]);
    }
  };

  for (const [ia, ib, ic] of faces) {
    emitTri(ccw[ia], ccw[ib], ccw[ic], 0);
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
    const aE = x0 + px, aN = y0 + pn;
    const bE = x0 - px, bN = y0 - pn;
    const cE = x1 - px, cN = y1 - pn;
    const dE = x1 + px, dN = y1 + pn;
    acc.quad(
      [aE, terrain.heightAt(aE, aN) + yOff, -aN],
      [bE, terrain.heightAt(bE, bN) + yOff, -bN],
      [cE, terrain.heightAt(cE, cN) + yOff, -cN],
      [dE, terrain.heightAt(dE, dN) + yOff, -dN],
      col,
    );
  }
}

// ---------- 1. Engineering 5 (E5) ----------

function buildE5(b: Building, buckets: Buckets, terrain: Terrain): void {
  // Clean median terrain height (~4.38 m), ignoring the 8.43 m LiDAR roof-bleed spike at [230.8, 246.5]
  const baseY = ringMedianTerrainY(b.footprint, terrain);
  const foundY = baseY - 2.4;

  const mainPart = b.parts?.[1] ?? { footprint: b.footprint, height: 23.8 };
  const nwPart = b.parts?.[0];

  const mainRing = ensureCCW(mainPart.footprint);
  const topY = baseY + 23.8; // 6 storeys
  const gfTop = baseY + 4.2;

  const whiteCol = new THREE.Color(0xffffff);
  const glassTint = new THREE.Color(0xdbe8f0);
  const darkMetal = new THREE.Color(0x3a4046);
  const copingCol = new THREE.Color(0xc4ccd2);
  const roofCol = new THREE.Color(0x6e7378);
  const darkRecess = new THREE.Color(0x1f2830);

  // Main 6-storey volume: ground floor glass curtain wall + upper 5 storeys iconic diamond/chevron facade
  addRingWalls(buckets.curtain, mainRing, foundY, gfTop, glassTint, 6.0, 4.2);
  addRingWalls(buckets.chevron, mainRing, gfTop, topY, whiteCol, 12.0, 3.92);
  addFlatCap(buckets.roof, mainRing, topY, roofCol, true, 12);
  addRoofCoping(buckets.trim, mainRing, topY, 0.55, 0.45, copingCol);

  // Rooftop mechanical penthouse setback (dark charcoal ribbed metal, seen in 01, 04, 15)
  const pentRing = offsetRing(mainRing, -6.5);
  if (ringArea(pentRing) > 40) {
    addRingWalls(buckets.ribbed, pentRing, topY, topY + 3.2, new THREE.Color(0xd8dde2), 4, 4);
    addFlatCap(buckets.roof, pentRing, topY + 3.2, new THREE.Color(0x52575c), true, 10);
    addRoofCoping(buckets.trim, pentRing, topY + 3.2, 0.25, 0.3, darkMetal);
  }

  // Per-facade Street View details on E5 main ring
  for (let i = 0; i < mainRing.length; i++) {
    const a = mainRing[i], c = mainRing[(i + 1) % mainRing.length];
    const dx = c[0] - a[0], dy = c[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1.0) continue;
    const nx = dy / len, ny = -dx / len;

    // West facade facing Ring Rd / ION LRT (long segments facing WNW: nx < -0.6)
    if (nx < -0.6 && len > 25) {
      // Southern half: protruding 2nd-floor continuous glass ribbon connecting to E5-E3 overpass (01, 15)
      const isSouthWest = (a[1] + c[1]) * 0.5 < 252;
      if (isSouthWest) {
        addWallBand(buckets.curtain, a, c, 0.0, 1.0, gfTop, baseY + 8.6, 0.32, glassTint, 5.5, 4.4);
        // Slim silver top & bottom fascia rails on the 2nd-floor glass ribbon
        addWallBand(buckets.trim, a, c, 0.0, 1.0, baseY + 8.55, baseY + 8.85, 0.36, copingCol);
        addWallBand(buckets.trim, a, c, 0.0, 1.0, gfTop - 0.15, gfTop + 0.15, 0.36, copingCol);
      }

      // Iconic double-height recessed dark courtyard cutout right above West main entrance (230.8, 246.5)
      if (isSouthWest) {
        // Near the north end of the SW segment (right at 230.8, 246.5)
        addWallBand(buckets.glass, a, c, 0.02, 0.24, baseY + 8.85, baseY + 16.4, 0.12, darkRecess, 4, 4);
        // Dark steel reveal frame around the cutout
        addWallBand(buckets.trim, a, c, 0.02, 0.24, baseY + 16.25, baseY + 16.55, 0.26, darkMetal);
        addWallBand(buckets.trim, a, c, 0.02, 0.04, baseY + 8.85, baseY + 16.4, 0.26, darkMetal);
        addWallBand(buckets.trim, a, c, 0.22, 0.24, baseY + 8.85, baseY + 16.4, 0.26, darkMetal);

        // Main West Level-2 Entrance Doors + Monumental Concrete Grand Staircase (Oct 2026 Street View!)
        // E5's west main entrance sits ONE FULL FLOOR UP at Level 2 (gfTop = baseY + 4.2 m, ~8.5 m)
        // directly beneath the 2-storey recessed dark cutout, reached by a wide concrete staircase from the LRT crossing!
        const mx = a[0] + dx * 0.13, my = a[1] + dy * 0.13;
        const tx = dx / len, ty = dy / len;
        const landingY = gfTop + 0.05; // Level-2 terrace flush with 2nd-floor glass band (~8.5 m)
        const concreteCol = new THREE.Color(0xd2cfc6);
        const cheekCol = new THREE.Color(0xb8b5ac);
        const railCol = new THREE.Color(0x3a4046);
        const doorFrameCol = new THREE.Color(0xb8c0c6);

        // Triple silver-framed double glass doors at Level 2 + overhanging slim canopy
        addWallBox(buckets.trim, mx + nx * 0.48, my + ny * 0.48, nx, ny, landingY + 2.85, landingY + 3.18, 7.6, 1.0, copingCol);
        addWallBand(buckets.glass, a, c, 0.04, 0.22, landingY, landingY + 2.85, 0.36, new THREE.Color(0x2a3e4c), 2.5, 3);
        for (const ds of [-3.4, -1.15, 1.15, 3.4]) {
          addWallBox(buckets.trim, mx + tx * ds + nx * 0.40, my + ty * ds + ny * 0.40, nx, ny, landingY, landingY + 2.85, 0.14, 0.16, doorFrameCol);
        }

        // Level-2 concrete terrace landing projecting 3.4 m out from the wall (solid foundation down to foundY!)
        const landDepth = 3.4;
        const stairW = 8.4;
        addWallBox(
          buckets.trim,
          mx + nx * (landDepth * 0.5),
          my + ny * (landDepth * 0.5),
          nx, ny,
          foundY, landingY,
          stairW + 0.9, landDepth,
          concreteCol,
        );

        // Monumental 20-step concrete grand staircase descending outward from Level-2 landing to ION LRT crossing plaza!
        const stairRun = 11.2;
        const footDist = landDepth + stairRun;
        const footE = mx + nx * footDist, footN = my + ny * footDist;
        const footY = Math.min(landingY - 1.2, terrain.heightAt(footE, footN) + 0.06);
        const nSteps = 20;
        const stepRun = stairRun / nSteps;
        const stepRise = (landingY - footY) / nSteps;

        for (let s = 0; s < nSteps; s++) {
          const d0 = landDepth + s * stepRun;
          const dMid = d0 + stepRun * 0.5;
          const yTop = landingY - (s + 1) * stepRise;
          const yBot = Math.min(foundY, footY - 1.2);
          addWallBox(
            buckets.trim,
            mx + nx * dMid,
            my + ny * dMid,
            nx, ny,
            yBot, yTop,
            stairW, stepRun + 0.06,
            s % 2 === 0 ? concreteCol : new THREE.Color(0xc8c5bc),
          );
        }

        // Solid sloped cheek / retaining walls flanking both sides of the grand stairs + 3 handrails (left, center, right)
        for (const side of [-1, 1]) {
          const lat = side * (stairW * 0.5 + 0.25);
          for (let k = 0; k < 5; k++) {
            const f0 = k / 5, f1 = (k + 1) / 5;
            const dm = landDepth + ((f0 + f1) * 0.5) * stairRun;
            const yTop = landingY - ((f0 + f1) * 0.5) * (landingY - footY) + 0.45;
            addWallBox(
              buckets.trim,
              mx + tx * lat + nx * dm,
              my + ty * lat + ny * dm,
              nx, ny,
              foundY, yTop,
              0.48, (stairRun / 5) + 0.08,
              cheekCol,
            );
          }
        }
        // Continuous sloped handrails + stanchion posts (left, center, right) — true sloped 3D rail beams!
        const rHW = 0.032;
        const rHH = 0.032;
        for (const lat of [-stairW * 0.46, 0, stairW * 0.46]) {
          for (let k = 0; k <= 4; k++) {
            const f = k / 4;
            const d = landDepth + f * stairRun;
            const yBase = landingY - f * (landingY - footY);
            const pe = mx + tx * lat + nx * d;
            const pn = my + ty * lat + ny * d;
            buckets.trim.prism(pe, pn, yBase, yBase + 0.96, 0.030, 0.030, 6, railCol, true);
          }
          // One continuous sloped 4-sided rail bar from top post (d = landDepth) to bottom post (d = footDist)
          const tE = mx + tx * lat + nx * landDepth;
          const tN = my + ty * lat + ny * landDepth;
          const bE = mx + tx * lat + nx * footDist;
          const bN = my + ty * lat + ny * footDist;
          const tY = landingY + 0.95;
          const bY = footY + 0.95;
          const ox = tx * rHW, on = ty * rHW;
          const pTLB: [number, number, number] = [tE - ox, tY - rHH, -(tN - on)];
          const pTRB: [number, number, number] = [tE + ox, tY - rHH, -(tN + on)];
          const pTLT: [number, number, number] = [tE - ox, tY + rHH, -(tN - on)];
          const pTRT: [number, number, number] = [tE + ox, tY + rHH, -(tN + on)];
          const pBLB: [number, number, number] = [bE - ox, bY - rHH, -(bN - on)];
          const pBRB: [number, number, number] = [bE + ox, bY - rHH, -(bN + on)];
          const pBLT: [number, number, number] = [bE - ox, bY + rHH, -(bN - on)];
          const pBRT: [number, number, number] = [bE + ox, bY + rHH, -(bN + on)];
          buckets.trim.quad(pTLT, pTRT, pBRT, pBLT, railCol); // top
          buckets.trim.quad(pBRB, pTRB, pTLB, pBLB, railCol); // bottom
          buckets.trim.quad(pTLB, pTLT, pBLT, pBLB, railCol); // left side
          buckets.trim.quad(pTRT, pTRB, pBRB, pBRT, railCol); // right side
        }
        // Lower flat concrete landing apron seamlessly meeting the ION LRT crossing walkway
        addWallBox(
          buckets.trim,
          mx + nx * (footDist + 1.4),
          my + ny * (footDist + 1.4),
          nx, ny,
          footY - 0.6, footY + 0.04,
          stairW + 0.6, 2.8,
          concreteCol,
        );
      }
    }

    // South facade facing Plaza service road (ny < -0.6, len > 12)
    if (ny < -0.6 && len > 10) {
      // 2nd-floor glass ribbon wrapping from SW overpass corner across west half (03, 04)
      addWallBand(buckets.curtain, a, c, 0.0, 0.56, gfTop, baseY + 8.6, 0.22, glassTint, 5.5, 4.4);
      addWallBand(buckets.trim, a, c, 0.0, 0.56, baseY + 8.55, baseY + 8.85, 0.26, copingCol);
      // Narrow full-height vertical dark-glass slot near SE corner (04)
      addWallBand(buckets.glass, a, c, 0.78, 0.85, gfTop, topY - 0.6, 0.12, new THREE.Color(0x2c424e), 3, 4);
      // Low 1-storey dark-gray metal utility enclosure at SW south base (03, 04)
      const ux = a[0] + dx * 0.24 + nx * 2.1;
      const uy = a[1] + dy * 0.24 + ny * 2.1;
      addWallBox(buckets.trim, ux, uy, nx, ny, baseY - 0.6, baseY + 3.4, len * 0.46, 4.2, new THREE.Color(0x70767c));
      addWallBox(buckets.trim, ux + nx * 2.12, uy + ny * 2.12, nx, ny, baseY, baseY + 2.5, 1.3, 0.12, new THREE.Color(0xa8aeb4));
    }
  }

  // NW 2-storey dark-charcoal vertical-ribbed Student Design Centre bay (part[0], seen in 10 & 14)
  if (nwPart) {
    const nwRing = ensureCCW(nwPart.footprint);
    const nwTop = baseY + 8.6;
    addRingWalls(buckets.ribbed, nwRing, foundY, nwTop, new THREE.Color(0xd2d6da), 3.2, 4.0);
    addFlatCap(buckets.roof, nwRing, nwTop, new THREE.Color(0x4a4f54), true, 8);
    addRoofCoping(buckets.trim, nwRing, nwTop, 0.35, 0.32, new THREE.Color(0x2c3035));
  }
}

// ---------- 2. Engineering 7 (Pearl Sullivan) + E5–E7 Atrium + E7–E6 Skybridge ----------

function buildE7(b: Building, buckets: Buckets, terrain: Terrain): void {
  const baseY = ringMedianTerrainY(b.footprint, terrain);
  const foundY = baseY - 2.4;

  // Cleanly separate E7 main tower footprint from the protruding E7–E6 bridge peninsula
  // (vertices with E > 300 && N > 275 belong to the skybridge peninsula in OSM)
  const mainTowerRaw: Vec2[] = b.footprint.filter(([e, n]) => !(e > 299.5 && n > 275.5));
  const mainRing = ensureCCW(mainTowerRaw);

  const parapetY = baseY + 28.0; // 7 full storeys
  const gfTop = baseY + 4.3;

  const whiteCol = new THREE.Color(0xffffff);
  const glassTint = new THREE.Color(0xdceaf2);
  const copingCol = new THREE.Color(0xc8d0d6);
  const darkMetal = new THREE.Color(0x32373d);
  const roofCol = new THREE.Color(0x6c7278);

  // Main E7 tower: ground-floor clear curtain wall + 6 upper storeys of iconic diamond/chevron cladding
  // Skip chevron on the recessed E5-E7 connecting glass atrium segments (south: E 270..284, N 232..241; north: E 239..252, N 290..304)
  const isAtriumFace = (a: Vec2, b: Vec2): boolean => {
    const mx = (a[0] + b[0]) * 0.5, my = (a[1] + b[1]) * 0.5;
    if (mx >= 269 && mx <= 285 && my >= 231 && my <= 242) return true;
    if (mx >= 238 && mx <= 253 && my >= 290 && my <= 305) return true;
    return false;
  };
  addRingWalls(buckets.curtain, mainRing, foundY, gfTop, glassTint, 6.0, 4.3);
  addRingWalls(buckets.chevron, mainRing, gfTop, parapetY, whiteCol, 12.0, 3.95, (a, b) => !isAtriumFace(a, b));
  addRingWalls(buckets.curtain, mainRing, gfTop, parapetY - 2.0, new THREE.Color(0xd0e6f4), 5.0, 4.0, (a, b) => isAtriumFace(a, b));
  addFlatCap(buckets.roof, mainRing, parapetY, roofCol, true, 12);
  addRoofCoping(buckets.trim, mainRing, parapetY, 0.55, 0.45, copingCol);

  // Rooftop mechanical penthouse setback (dark charcoal, seen in 04, 05, 08)
  const pentRing = offsetRing(mainRing, -6.0);
  if (ringArea(pentRing) > 40) {
    addRingWalls(buckets.ribbed, pentRing, parapetY, parapetY + 3.4, new THREE.Color(0xd4d8dc), 4, 4);
    addFlatCap(buckets.roof, pentRing, parapetY + 3.4, new THREE.Color(0x4e5358), true, 10);
    addRoofCoping(buckets.trim, pentRing, parapetY + 3.4, 0.25, 0.3, darkMetal);
  }

  // Per-facade Street View details on E7
  for (let i = 0; i < mainRing.length; i++) {
    const a = mainRing[i], c = mainRing[(i + 1) % mainRing.length];
    const dx = c[0] - a[0], dy = c[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1.0) continue;
    const nx = dy / len, ny = -dx / len;

    // South projecting wing facade (E: 292.3..318.6, N: 224.0..237.6, facing SSE: ny < -0.6, len > 24)
    if (ny < -0.6 && len > 24) {
      // 3 iconic horizontal reflective curtain-wall window bands on floors 3, 4, 5 (04, 05)
      const bandSpecs: [number, number][] = [
        [baseY + 8.3, baseY + 11.7],
        [baseY + 12.3, baseY + 15.7],
        [baseY + 16.3, baseY + 19.7],
      ];
      for (const [y0, y1] of bandSpecs) {
        addWallBand(buckets.curtain, a, c, 0.16, 0.84, y0, y1, 0.14, new THREE.Color(0xe4f0f8), 6.0, 3.4);
        addWallBand(buckets.trim, a, c, 0.16, 0.84, y0 - 0.12, y0 + 0.04, 0.18, copingCol);
        addWallBand(buckets.trim, a, c, 0.16, 0.84, y1 - 0.04, y1 + 0.12, 0.18, copingCol);
      }

      // Recessed dark loading/service bay doors on SE corner (05)
      addWallBand(buckets.glass, a, c, 0.82, 0.94, baseY, baseY + 3.4, 0.10, new THREE.Color(0x25282c), 3, 3);

      // Wide light-gray concrete south plaza extending toward service road + stainless bollards (04, 05)
      const plazaDepth = 11.0;
      const pRing: Vec2[] = [
        [a[0] + nx * 0.2, a[1] + ny * 0.2],
        [c[0] + nx * 0.2, c[1] + ny * 0.2],
        [c[0] + nx * plazaDepth, c[1] + ny * plazaDepth],
        [a[0] + nx * plazaDepth, a[1] + ny * plazaDepth],
      ];
      addDrapedCap(buckets.trim, pRing, terrain, 0.045, new THREE.Color(0xd2d5d8), 3.0);

      // Stainless steel bollards along south glass frontage (05)
      for (let k = 0; k < 5; k++) {
        const t = 0.08 + k * 0.18;
        const be = a[0] + dx * t + nx * 1.4;
        const bn = a[1] + dy * t + ny * 1.4;
        const by = terrain.heightAt(be, bn);
        buckets.trim.prism(be, bn, by, by + 0.92, 0.09, 0.09, 8, new THREE.Color(0xbac2c8), true);
      }
    }

    // North facade facing service drive (N: 303.9..318.3, ny > 0.6, len > 24)
    if (ny > 0.6 && len > 24) {
      // Crisp full-height vertical clear-glass slot off-center east (09)
      addWallBand(buckets.curtain, a, c, 0.26, 0.37, gfTop, parapetY - 0.5, 0.12, new THREE.Color(0xe6f2fa), 3.6, 4.0);
      // Protruding silver-framed vestibule double-door box at ground level (09)
      const vx = a[0] + dx * 0.31 + nx * 0.7;
      const vy = a[1] + dy * 0.31 + ny * 0.7;
      addWallBox(buckets.trim, vx, vy, nx, ny, baseY - 0.2, baseY + 3.1, 4.6, 1.4, new THREE.Color(0xd4dade));
      addWallBand(buckets.glass, a, c, 0.24, 0.38, baseY + 0.1, baseY + 2.8, 1.44, new THREE.Color(0x2d4350), 2.5, 3);
    }

    // East facade facing E6 (nx > 0.6, len > 30)
    if (nx > 0.6 && len > 30) {
      // Tall dark recessed vertical notch directly above where the E7–E6 skybridge docks (N=276..282, seen in 08 & 09)
      const tBr0 = (276.4 - a[1]) / (c[1] - a[1]);
      const tBr1 = (281.6 - a[1]) / (c[1] - a[1]);
      const tMin = Math.max(0.05, Math.min(tBr0, tBr1));
      const tMax = Math.min(0.95, Math.max(tBr0, tBr1));
      if (tMax > tMin + 0.02) {
        addWallBand(buckets.glass, a, c, tMin, tMax, baseY + 9.2, baseY + 18.2, 0.14, new THREE.Color(0x1f2b33), 4, 4);
      }
    }
  }

  // E5–E7 Connecting Full-Height Glass Atrium (seen in 04, 05, 14)
  // Bridges E5 east wall [270.4, 232.9] -> [239.4, 291.0] and E7 west wall
  const atrS1: Vec2 = [270.4, 232.9];
  const atrS2: Vec2 = [282.8, 239.4];
  const atrN2: Vec2 = [249.5, 302.5];
  const atrN1: Vec2 = [239.4, 291.0];
  const atrRing = ensureCCW([atrS1, atrS2, atrN2, atrN1]);
  const atrTop = baseY + 23.2;
  addRingWalls(buckets.curtain, atrRing, foundY, atrTop, new THREE.Color(0xd0e4ef), 5.0, 4.0);
  addFlatCap(buckets.roof, atrRing, atrTop, new THREE.Color(0x5c666e), true, 10);
  addRoofCoping(buckets.trim, atrRing, atrTop, 0.4, 0.35, darkMetal);

  // South atrium entrance canopy & double glass doors (276.6, 236.2, seen in 04 & 05)
  const sAtrDx = atrS2[0] - atrS1[0], sAtrDy = atrS2[1] - atrS1[1];
  const sAtrL = Math.hypot(sAtrDx, sAtrDy);
  const sAtrNx = sAtrDy / sAtrL, sAtrNy = -sAtrDx / sAtrL;
  const sAtrMidE = (atrS1[0] + atrS2[0]) * 0.5;
  const sAtrMidN = (atrS1[1] + atrS2[1]) * 0.5;
  addWallBox(buckets.trim, sAtrMidE + sAtrNx * 1.4, sAtrMidN + sAtrNy * 1.4, sAtrNx, sAtrNy, baseY + 3.4, baseY + 3.85, sAtrL * 0.85, 2.8, copingCol);

  // Long Covered Bike Shelter Canopy along NW plaza between E7 & E5 NW bay (10, 14)
  // Runs from ~(252, 307) to ~(230, 319) parallel to the service drive
  const bikeStart: Vec2 = [253.5, 308.5];
  const bikeEnd: Vec2 = [229.0, 321.5];
  const bDx = bikeEnd[0] - bikeStart[0], bDn = bikeEnd[1] - bikeStart[1];
  const bLen = Math.hypot(bDx, bDn);
  const bYaw = Math.atan2(bDn, bDx);
  const bMidE = (bikeStart[0] + bikeEnd[0]) * 0.5;
  const bMidN = (bikeStart[1] + bikeEnd[1]) * 0.5;
  const bBaseY = terrain.heightAt(bMidE, bMidN);
  // Canopy roof slab + dark fascia
  buckets.trim.box(bMidE, bBaseY + 2.85, -bMidN, bLen, 0.24, 3.4, bYaw, darkMetal, 4, 4);
  buckets.glass.box(bMidE, bBaseY + 2.98, -bMidN, bLen - 0.3, 0.06, 3.0, bYaw, new THREE.Color(0x526e7c), 4, 4);
  // Support posts (pairs along length)
  const nPosts = 6;
  const pPerpE = -bDn / bLen, pPerpN = bDx / bLen;
  for (let k = 0; k < nPosts; k++) {
    const t = k / (nPosts - 1);
    const pe = bikeStart[0] + bDx * t;
    const pn = bikeStart[1] + bDn * t;
    const py = terrain.heightAt(pe, pn);
    for (const side of [-1.25, 1.25]) {
      const ce = pe + pPerpE * side;
      const cn = pn + pPerpN * side;
      buckets.trim.box(ce, py + 1.42, -cn, 0.16, 2.85, 0.16, bYaw, darkMetal);
    }
  }
  // Bike rack loops under shelter
  for (let k = 0; k < 14; k++) {
    const t = 0.06 + (k / 13) * 0.88;
    const re = bikeStart[0] + bDx * t;
    const rn = bikeStart[1] + bDn * t;
    const ry = terrain.heightAt(re, rn);
    buckets.trim.box(re, ry + 0.42, -rn, 0.06, 0.84, 0.72, bYaw, new THREE.Color(0x8a9298));
  }

  // E7–E6 Elevated Glass Skybridge (w382735686 part[1], seen in 07, 08, 09, 11)
  const bridgePart = b.parts?.[1];
  if (bridgePart) {
    const brRing = ensureCCW(bridgePart.footprint);
    const brBot = baseY + 5.0; // Clears service drive cleanly
    const brSlabTop = brBot + 0.48;
    const brGlassTop = brSlabTop + 3.65;
    const brRoofTop = brGlassTop + 0.35;

    // Flat light-gray soffit & floor deck
    addFlatCap(buckets.trim, brRing, brBot, new THREE.Color(0xb8bec2), false, 6);
    addRingWalls(buckets.trim, brRing, brBot, brSlabTop, copingCol, 4, 1);
    // Full-height enclosed teal-silver curtain wall glass
    addRingWalls(buckets.curtain, brRing, brSlabTop, brGlassTop, new THREE.Color(0xd8eaf2), 4.8, 3.65);
    // Slim roof fascia & roof membrane
    addRingWalls(buckets.trim, brRing, brGlassTop, brRoofTop, copingCol, 4, 1);
    addFlatCap(buckets.roof, brRing, brRoofTop, roofCol, true, 6);

    // Cylindrical concrete pier under E7 end of skybridge (seen in 09_E7_N_facade)
    const pierE = 301.2, pierN = 280.4;
    const pierBaseY = terrain.heightAt(pierE, pierN) - 0.4;
    buckets.trim.prism(pierE, pierN, pierBaseY, brBot + 0.1, 0.48, 0.48, 16, new THREE.Color(0xc4c2ba), true);
  }
}

// ---------- 3. Engineering 6 (E6) ----------

function buildE6(b: Building, buckets: Buckets, terrain: Terrain): void {
  const baseY = ringMedianTerrainY(b.footprint, terrain);
  const foundY = baseY - 2.0;
  const ring = ensureCCW(b.footprint);

  const parapetY = baseY + 21.6; // 5 full storeys (seen in 07, 08)
  const whiteCol = new THREE.Color(0xffffff);
  const copingCol = new THREE.Color(0x464e54);
  const roofCol = new THREE.Color(0x646a70);

  // Full 5-storey dark slate-zinc cladding with staggered vertical barcode windows
  addRingWalls(buckets.e6zinc, ring, foundY, parapetY, whiteCol, 16.0, 12.8);
  addFlatCap(buckets.roof, ring, parapetY, roofCol, true, 12);
  addRoofCoping(buckets.trim, ring, parapetY, 0.45, 0.38, copingCol);

  // Rooftop mechanical penthouse (lighter horizontally-louvered/ribbed gray screen, seen in 07, 08)
  const pentRing = offsetRing(ring, -5.2);
  if (ringArea(pentRing) > 30) {
    addRingWalls(buckets.ribbed, pentRing, parapetY, parapetY + 3.4, new THREE.Color(0x9ca4aa), 3.6, 3.4);
    addFlatCap(buckets.roof, pentRing, parapetY + 3.4, new THREE.Color(0x5c6268), true, 10);
    addRoofCoping(buckets.trim, pentRing, parapetY + 3.4, 0.25, 0.25, new THREE.Color(0x6e767c));
    // Twin stainless steel exhaust stacks on roof (seen in 05 & 06)
    const [ce, cn] = ringCentroid(pentRing);
    buckets.trim.prism(ce - 2.2, cn - 1.5, parapetY + 3.4, parapetY + 5.8, 0.36, 0.32, 10, new THREE.Color(0xc2c8cc), true);
    buckets.trim.prism(ce + 0.6, cn - 2.2, parapetY + 3.4, parapetY + 5.6, 0.36, 0.32, 10, new THREE.Color(0xc2c8cc), true);
  }

  // SW Corner Entrance (342.1, 250.4 — recessed dark doors, yellow bollards, steps & handrail, seen in 07)
  const entE = 345.0, entN = 248.6;
  const entY = terrain.heightAt(entE, entN);
  // Yellow safety bollards
  for (const [be, bn] of [[341.2, 249.4], [343.6, 247.0], [347.8, 248.2]] as Vec2[]) {
    const by = terrain.heightAt(be, bn);
    buckets.paint.prism(be, bn, by, by + 0.95, 0.08, 0.08, 8, new THREE.Color(0xe6b822), true);
  }

  // SW Utility Yard between E7 & E6 (white cylindrical liquid-nitrogen tank, seen in 06, 07, 08)
  const tankE = 327.6, tankN = 247.5;
  const tankY = terrain.heightAt(tankE, tankN);
  buckets.trim.prism(tankE, tankN, tankY, tankY + 4.4, 1.05, 1.05, 16, new THREE.Color(0xe6e8ea), true);
  buckets.trim.prism(tankE, tankN, tankY + 4.4, tankY + 4.9, 1.05, 0.45, 16, new THREE.Color(0xdce0e4), true);
}

// ---------- 4. Iconic E5–E3 Curved Glass Overpass (w43250605 part[0]) ----------

function buildE5E3Overpass(e3: Building, buckets: Buckets, terrain: Terrain): void {
  const part = e3.parts?.[0];
  if (!part) return;
  const ring = ensureCCW(part.footprint);

  // World elevation aligned flush with E5's 2nd-floor glass ribbon (E5 base ~4.38 m -> 2nd floor 8.45..13.25 m)
  // Gives ~5.67 m clearance over Ring Road (terrain ~2.78 m), matching Street View photos 01, 02, 03!
  const soffitY = 8.45;
  const slabTopY = 8.95;
  const glassTopY = 12.85;
  const roofTopY = 13.25;

  const soffitCol = new THREE.Color(0xb8bcb8);
  const fasciaCol = new THREE.Color(0xd0d6da);
  const glassTint = new THREE.Color(0xd8eaf4);
  const roofCol = new THREE.Color(0x6c7278);
  const pierCol = new THREE.Color(0xc8c6be);

  // Segmented light-gray underside soffit & structural floor slab
  addFlatCap(buckets.trim, ring, soffitY, soffitCol, false, 6);
  addRingWalls(buckets.trim, ring, soffitY, slabTopY, fasciaCol, 4, 1);

  // Full-height curved reflective blue-silver curtain-wall glass on both sides
  addRingWalls(buckets.curtain, ring, slabTopY, glassTopY, glassTint, 5.2, 3.9);

  // Slim white-silver roof fascia & flat roof cap
  addRingWalls(buckets.trim, ring, glassTopY, roofTopY, fasciaCol, 4, 1);
  addFlatCap(buckets.roof, ring, roofTopY, roofCol, true, 8);

  // 3 massive smooth cylindrical concrete support piers underneath the centerline (01, 02, 03)
  for (const [pe, pn] of OVERPASS_PIERS) {
    const py = terrain.heightAt(pe, pn) - 0.5;
    buckets.trim.prism(pe, pn, py, soffitY + 0.12, 0.62, 0.62, 20, pierCol, true);
  }

  // Dark-charcoal panel & glass E3 stair/elevator landing tower (seen in 02_overpass_E3_end)
  const towE = 201.8, towN = 157.8;
  const towBaseY = terrain.heightAt(towE, towN) - 0.6;
  const towYaw = 0.62;
  buckets.ribbed.box(towE, (towBaseY + roofTopY + 0.8) * 0.5, -towN, 4.4, roofTopY + 0.8 - towBaseY, 5.4, towYaw, new THREE.Color(0x4a5056), 4, 4);
  buckets.curtain.box(towE + 1.8, (towBaseY + roofTopY + 0.6) * 0.5, -(towN - 1.5), 1.8, roofTopY + 0.4 - towBaseY, 2.2, towYaw, new THREE.Color(0xc8dce8), 3, 4);

  // Galvanized pedestrian guardrail along Ring Road sidewalk under overpass (seen in 01 & 15)
  const railPts: Vec2[] = [[206, 174], [213, 181], [220, 188]];
  for (let i = 0; i < railPts.length - 1; i++) {
    const a = railPts[i], b = railPts[i + 1];
    const rDx = b[0] - a[0], rDn = b[1] - a[1], rLen = Math.hypot(rDx, rDn);
    const rYaw = Math.atan2(rDn, rDx);
    const rMidE = (a[0] + b[0]) * 0.5, rMidN = (a[1] + b[1]) * 0.5;
    const rY = terrain.heightAt(rMidE, rMidN);
    buckets.trim.box(rMidE, rY + 0.95, -rMidN, rLen, 0.08, 0.08, rYaw, new THREE.Color(0x9ca4aa));
    buckets.trim.box(rMidE, rY + 0.48, -rMidN, rLen, 0.06, 0.06, rYaw, new THREE.Color(0x9ca4aa));
    for (const t of [0, 0.5, 1]) {
      const pe = a[0] + rDx * t, pn = a[1] + rDn * t;
      const py = terrain.heightAt(pe, pn);
      buckets.trim.box(pe, py + 0.5, -pn, 0.08, 1.0, 0.08, rYaw, new THREE.Color(0x9ca4aa));
    }
  }
}

// ---------- 5. Parking Lots (Mitered Curbs, 90° Stalls, Parked Cars) ----------

function addCar(acc: Accum, e: number, n: number, y: number, yaw: number, col: THREE.Color): void {
  // Lower chassis
  acc.box(e, y + 0.46, -n, 4.2, 0.62, 1.78, yaw, col, 4, 4);
  // Cabin
  acc.box(e - Math.cos(yaw) * 0.15, y + 1.02, -(n - Math.sin(yaw) * 0.15), 2.15, 0.54, 1.54, yaw, col, 4, 4);
  // Dark wheels
  const wheelCol = new THREE.Color(0x222528);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const lx of [-1.25, 1.25]) {
    for (const lz of [-0.82, 0.82]) {
      const we = e + lx * c + lz * s;
      const wn = n + lx * s - lz * c;
      acc.box(we, y + 0.24, -wn, 0.52, 0.44, 0.22, yaw, wheelCol);
    }
  }
}

function buildEngParkingLots(
  lots: ParkingLot[],
  buckets: Buckets,
  pavement: PavementIndex,
  terrain: Terrain,
  nearBuildings: Building[],
): void {
  const asphaltCol = new THREE.Color(0xc8ccd0); // Neutral multiplier so weathered asphalt texture matches road gray
  const curbCol = new THREE.Color(0xc2c4c0);
  const stripeCol = new THREE.Color(0xe6e4dc);
  const carPalette = [
    new THREE.Color(0xd8dce0),
    new THREE.Color(0x3a424c),
    new THREE.Color(0x6b747e),
    new THREE.Color(0x9c2e2e),
    new THREE.Color(0x2c4b6e),
    new THREE.Color(0xb8b2a6),
  ];
  const rand = rng(567001);
  const placedCars: [number, number][] = [];

  for (const lot of lots) {
    const ring = ensureCCW(lot.footprint);
    // Draped asphalt cap (depth 12 subdivision -> zero below-terrain sag!)
    addDrapedCap(buckets.asphalt, ring, terrain, 0.055, asphaltCol, 2.6);

    // Continuous mitered curb around the lot, opening ONLY for adjacent roads/service drives
    const outer = offsetRing(ring, 0.22);
    const inner = offsetRing(ring, 0.0);
    const nPts = ring.length;
    for (let i = 0; i < nPts; i++) {
      const a = ring[i], b = ring[(i + 1) % nPts];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 0.4) continue;
      const nx = dy / len, ny = -dx / len;

      // Subdivide edge into ~2 m curb runs, skipping only where a road enters the lot
      const steps = Math.max(1, Math.ceil(len / 2.2));
      for (let s = 0; s < steps; s++) {
        const t0 = s / steps, t1 = (s + 1) / steps;
        const tm = (t0 + t1) * 0.5;
        const me = a[0] + dx * tm + nx * 0.45;
        const mn = a[1] + dy * tm + ny * 0.45;
        if (pavement.inPathMask(me, mn, MASK_ANY_ROAD, 0.8)) continue;

        const i0E = inner[i][0] + (inner[(i + 1) % nPts][0] - inner[i][0]) * t0;
        const i0N = inner[i][1] + (inner[(i + 1) % nPts][1] - inner[i][1]) * t0;
        const i1E = inner[i][0] + (inner[(i + 1) % nPts][0] - inner[i][0]) * t1;
        const i1N = inner[i][1] + (inner[(i + 1) % nPts][1] - inner[i][1]) * t1;
        const o0E = outer[i][0] + (outer[(i + 1) % nPts][0] - outer[i][0]) * t0;
        const o0N = outer[i][1] + (outer[(i + 1) % nPts][1] - outer[i][1]) * t0;
        const o1E = outer[i][0] + (outer[(i + 1) % nPts][0] - outer[i][0]) * t1;
        const o1N = outer[i][1] + (outer[(i + 1) % nPts][1] - outer[i][1]) * t1;

        const y0 = terrain.heightAt(i0E, i0N);
        const y1 = terrain.heightAt(i1E, i1N);
        const top0 = y0 + 0.19, top1 = y1 + 0.19;
        const bot0 = y0 - 0.15, bot1 = y1 - 0.15;

        // Top face
        buckets.trim.quad([i0E, top0, -i0N], [i1E, top1, -i1N], [o1E, top1, -o1N], [o0E, top0, -o0N], curbCol);
        // Inner face
        buckets.trim.quad([i1E, bot1, -i1N], [i0E, bot0, -i0N], [i0E, top0, -i0N], [i1E, top1, -i1N], curbCol);
        // Outer face
        buckets.trim.quad([o0E, bot0, -o0N], [o1E, bot1, -o1N], [o1E, top1, -o1N], [o0E, top0, -o0N], curbCol);
      }

      // 90° perpendicular stall lines strictly inside curbed edges >= 14 m
      if (len >= 14) {
        const inNx = -nx, inNy = -ny;
        const stallW = 2.75;
        const stallD = 4.9;
        const margin = 5.6;
        const count = Math.floor((len - margin * 2) / stallW);
        for (let k = 0; k <= count; k++) {
          const distAlong = margin + k * stallW;
          const p0E = a[0] + (dx / len) * distAlong + inNx * 0.45;
          const p0N = a[1] + (dy / len) * distAlong + inNy * 0.45;
          const p1E = p0E + inNx * stallD;
          const p1N = p0N + inNy * stallD;
          const midE = (p0E + p1E) * 0.5, midN = (p0N + p1N) * 0.5;
          if (!pointInRing(p0E, p0N, ring) || !pointInRing(p1E, p1N, ring)) continue;
          if (pavement.inPathMask(midE, midN, MASK_ALL_PATHS, 0.5)) continue;
          if (nearBuildings.some((nb) => distSqToRing(midE, midN, nb.footprint) < 2.25)) continue;

          addDrapedStripe(buckets.paint, p0E, p0N, p1E, p1N, 0.06, terrain, 0.072, stripeCol, 2);

          // Scatter level parked cars inside ~42% of stalls (zero overlapping cars)
          if (k < count && rand() < 0.42) {
            const cDist = distAlong + stallW * 0.5;
            const ce = a[0] + (dx / len) * cDist + inNx * (0.45 + stallD * 0.52);
            const cn = a[1] + (dy / len) * cDist + inNy * (0.45 + stallD * 0.52);
            if (
              pointInRing(ce, cn, ring) &&
              !pavement.inPathMask(ce, cn, MASK_ALL_PATHS, 0.9) &&
              !nearBuildings.some((nb) => distSqToRing(ce, cn, nb.footprint) < 4.0) &&
              placedCars.every(([pe, pn]) => Math.hypot(pe - ce, pn - cn) > 4.6)
            ) {
              placedCars.push([ce, cn]);
              const carYaw = Math.atan2(inNy, inNx) + (rand() < 0.5 ? 0 : Math.PI);
              const carY = terrain.heightAt(ce, cn) + 0.06;
              addCar(buckets.car, ce, cn, carY, carYaw, carPalette[Math.floor(rand() * carPalette.length)]);
            }
          }
        }
      }
    }
  }
}

// ---------- 6. Lampposts, Surveyed Trees & Lawn Grass ----------

function addLamppost(buckets: Buckets, e: number, n: number, y: number, armYaw: number): void {
  const poleCol = new THREE.Color(0x5a6066);
  // Concrete base + slender metal pole
  buckets.trim.prism(e, n, y - 0.1, y + 0.65, 0.22, 0.20, 8, new THREE.Color(0xb6b8b4), true);
  buckets.trim.prism(e, n, y + 0.65, y + 6.4, 0.09, 0.065, 8, poleCol, true);
  // Arm pointing toward nearest road
  const armLen = 1.45;
  const ae = e + Math.cos(armYaw) * (armLen * 0.5);
  const an = n + Math.sin(armYaw) * (armLen * 0.5);
  buckets.trim.box(ae, y + 6.32, -an, armLen, 0.08, 0.08, armYaw, poleCol);
  // Luminaire head
  const le = e + Math.cos(armYaw) * (armLen - 0.15);
  const ln = n + Math.sin(armYaw) * (armLen - 0.15);
  buckets.trim.box(le, y + 6.26, -ln, 0.55, 0.12, 0.24, armYaw, poleCol);
  buckets.glow.box(le, y + 6.18, -ln, 0.42, 0.04, 0.18, armYaw, new THREE.Color(0xfff4d6));
}

function buildEngLampposts(
  buckets: Buckets,
  paths: Path[],
  pavement: PavementIndex,
  terrain: Terrain,
  nearBuildings: Building[],
): void {
  const spots: Vec2[] = [
    // South service drive along E5 & E7
    [270.0, 211.0],
    [292.0, 217.5],
    [314.0, 224.0],
    [340.0, 236.5],
    // North service drive along E7
    [272.0, 326.0],
    [298.0, 322.0],
    [252.0, 336.0],
  ];

  // Collect road segments to orient arms toward nearest road
  const roadPts: Vec2[] = [];
  for (const p of paths) {
    if (!isAnyRoad(p.kind)) continue;
    for (const pt of p.points) {
      if (pt[0] >= ENG_MIN_E && pt[0] <= ENG_MAX_E && pt[1] >= ENG_MIN_N && pt[1] <= ENG_MAX_N) {
        roadPts.push(pt);
      }
    }
  }

  for (const [e, n] of spots) {
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.55)) continue;
    if (pavement.inParking(e, n)) continue;
    if (nearBuildings.some((b) => pointInRing(e, n, b.footprint) || distSqToRing(e, n, b.footprint) < 2.5)) continue;
    let bestD = Infinity, bestPt: Vec2 = [e, n - 5];
    for (const rp of roadPts) {
      const d = (rp[0] - e) ** 2 + (rp[1] - n) ** 2;
      if (d < bestD) { bestD = d; bestPt = rp; }
    }
    const armYaw = Math.atan2(bestPt[1] - n, bestPt[0] - e);
    addLamppost(buckets, e, n, terrain.heightAt(e, n), armYaw);
  }
}

function addTree(buckets: Buckets, e: number, n: number, y: number, kind: TreeKind, h: number, seed: number): void {
  const rand = rng(seed);
  const trunkCol = new THREE.Color(0x5c4a3a);
  const trunkH = kind === "young" ? h * 0.38 : h * 0.36;
  const trunkR = Math.max(0.09, h * 0.021);
  buckets.trim.prism(e, n, y - 0.15, y + trunkH, trunkR * 1.25, trunkR * 0.78, 7, trunkCol, false);

  const greenBase = kind === "young" ? new THREE.Color(0x6b944e) : new THREE.Color(0x5a8242);
  const crownR = kind === "young" ? h * 0.30 : h * 0.35;
  const crownBase = y + trunkH * 0.85;
  const crownH = h - trunkH * 0.85;

  // Rounded multi-lobe broadleaf crown (each lobe swells outward at equator then tapers cleanly to dome)
  const addLobe = (le: number, ln: number, cy: number, rx: number, ry: number, col: THREE.Color) => {
    buckets.foliage.prism(le, ln, cy - ry, cy - ry * 0.15, rx * 0.45, rx, 9, col, false);
    buckets.foliage.prism(le, ln, cy - ry * 0.15, cy + ry * 0.55, rx, rx * 0.72, 9, col, false);
    buckets.foliage.prism(le, ln, cy + ry * 0.55, cy + ry, rx * 0.72, rx * 0.18, 9, col, true);
  };

  // Central dome + 4 organic side lobes
  addLobe(e, n, crownBase + crownH * 0.54, crownR * 0.88, crownH * 0.48, greenBase);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + rand() * 0.5;
    const dist = crownR * (0.36 + rand() * 0.16);
    const ox = Math.cos(ang) * dist;
    const on = Math.sin(ang) * dist;
    const col = greenBase.clone().offsetHSL((rand() - 0.5) * 0.035, (rand() - 0.5) * 0.06, (rand() - 0.4) * 0.06);
    addLobe(e + ox, n + on, crownBase + crownH * (0.42 + rand() * 0.18), crownR * 0.62, crownH * 0.34, col);
  }
}

function buildEngTrees(
  buckets: Buckets,
  pavement: PavementIndex,
  terrain: Terrain,
  nearBuildings: Building[],
  lots: ParkingLot[],
): void {
  const isClear = (e: number, n: number): boolean => {
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.85)) return false;
    if (pavement.inParking(e, n)) return false;
    if (lots.some((l) => pointInRing(e, n, l.footprint) || distSqToRing(e, n, l.footprint) < 1.2)) return false;
    if (nearBuildings.some((b) => pointInRing(e, n, b.footprint) || distSqToRing(e, n, b.footprint) < 4.5)) return false;
    return true;
  };

  for (let i = 0; i < ENG_TREES.length; i++) {
    const tr = ENG_TREES[i];
    let pe = tr.e, pn = tr.n;
    if (!isClear(pe, pn)) {
      // Shift up to 3 m to nearest clear spot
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
    addTree(buckets, pe, pn, terrain.heightAt(pe, pn), tr.kind, tr.h, 9100 + i * 37);
  }
}

function buildEngGrass(
  nearBuildings: Building[],
  lots: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
): THREE.InstancedMesh | null {
  const rand = rng(765431);
  const SPACING = 0.90;
  const base = new THREE.Color(0x88ae5e);
  const tmpCol = new THREE.Color();

  // Precompute padded AABBs so grass points skip distant building/lot polygon loops.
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
  const lotBoxes = makeBoxes(lots.map((l) => l.footprint), Math.sqrt(0.35));
  const bldgBoxes = makeBoxes(nearBuildings.map((b) => b.footprint), Math.sqrt(2.2));

  const blocked = (e: number, n: number): boolean => {
    // Avoid double-density overlap with Plaza's grass bbox (E >= 262 && N <= 294 where Plaza retail sits)
    if (e >= 262 && n <= 232) return true;
    if (e >= 370 && n <= 265) return true;
    // Skip E5 west grand concrete staircase & Level-2 landing, E7 south concrete plaza, and AVRIL west apron
    if (e >= 214 && e <= 238 && n >= 232 && n <= 252) return true;
    if (e >= 278 && e <= 328 && n >= 210 && n <= 244) return true;
    if (e >= 246 && e <= 284 && n >= 378) return true;
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.45)) return true;
    if (pavement.inParking(e, n)) return true;
    for (let i = 0; i < lotBoxes.length; i++) {
      const lb = lotBoxes[i];
      if (e < lb.minX || e > lb.maxX || n < lb.minY || n > lb.maxY) continue;
      if (pointInRing(e, n, lb.ring) || distSqToRing(e, n, lb.ring) < 0.35) return true;
    }
    for (let i = 0; i < bldgBoxes.length; i++) {
      const bb = bldgBoxes[i];
      if (e < bb.minX || e > bb.maxX || n < bb.minY || n > bb.maxY) continue;
      if (pointInRing(e, n, bb.ring) || distSqToRing(e, n, bb.ring) < 2.2) return true;
    }
    return false;
  };

  const maxTufts = Math.ceil((ENG_MAX_E - ENG_MIN_E) / SPACING) * Math.ceil((ENG_MAX_N - ENG_MIN_N) / SPACING);
  const matBuf = new Float32Array(maxTufts * 16);
  const colBuf = new Float32Array(maxTufts * 3);
  let count = 0;

  for (let e = ENG_MIN_E; e < ENG_MAX_E; e += SPACING) {
    for (let n = ENG_MIN_N; n < ENG_MAX_N; n += SPACING) {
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
  // so back-faces never flip normals downward and turn into dark spikes!
  const pos: number[] = [];
  const norm: number[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI;
    const cx = Math.cos(a) * 0.12, cz = Math.sin(a) * 0.12;
    // Front face
    pos.push(-cx, 0, -cz, cx, 0, cz, 0, 0.16, 0);
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
    // Back face (reversed winding, SAME upward normal!)
    pos.push(cx, 0, cz, -cx, 0, -cz, 0, 0.16, 0);
    norm.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));

  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.FrontSide });
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.name = "engineering-lawn-grass";
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.array.set(matBuf.subarray(0, count * 16));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(colBuf.subarray(0, count * 3), 3);
  mesh.frustumCulled = false;
  return mesh;
}

// ---------- Entry Point ----------

export interface EngineeringLandmarkResult {
  group: THREE.Group;
  handledIds: Set<string>;
  handledPartKeys: Set<string>;
  handledParkingIds: Set<string>;
}

export function buildEngineeringLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain = Terrain.flat(),
  _lotHeights: Map<string, number> = new Map(),
  maxAnisotropy = 8,
): EngineeringLandmarkResult {
  const group = new THREE.Group();
  group.name = "engineering-east-landmarks";

  const handledIds = new Set<string>([ENG_IDS.e5, ENG_IDS.e7, ENG_IDS.e6]);
  const handledPartKeys = new Set<string>([`${ENG_IDS.e3}:0`]);
  const handledParkingIds = new Set<string>(ENG_PARKING_IDS);

  const buckets = makeBuckets();

  const byId = new Map<string, Building>();
  for (const b of world.buildings) byId.set(b.id, b);

  const e5 = byId.get(ENG_IDS.e5);
  const e7 = byId.get(ENG_IDS.e7);
  const e6 = byId.get(ENG_IDS.e6);
  const e3 = byId.get(ENG_IDS.e3);

  if (e5) buildE5(e5, buckets, terrain);
  if (e7) buildE7(e7, buckets, terrain);
  if (e6) buildE6(e6, buckets, terrain);
  if (e3) buildE5E3Overpass(e3, buckets, terrain);

  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= ENG_MIN_E - 20 && e <= ENG_MAX_E + 20 && n >= ENG_MIN_N - 20 && n <= ENG_MAX_N + 20),
  );
  const engLots = parking.filter((p) => ENG_PARKING_IDS.has(p.id));

  buildEngParkingLots(engLots, buckets, pavement, terrain, nearBuildings);
  buildEngLampposts(buckets, world.paths, pavement, terrain, nearBuildings);
  buildEngTrees(buckets, pavement, terrain, nearBuildings, engLots);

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
    "eng-chevron-facade",
    buckets.chevron,
    new THREE.MeshStandardMaterial({
      map: makeEngChevronTexture(maxAnisotropy),
      vertexColors: true,
      roughness: 0.34,
      metalness: 0.28,
    }),
  );
  addBucket(
    "eng-e6-zinc",
    buckets.e6zinc,
    new THREE.MeshStandardMaterial({
      map: makeE6ZincBarcodeTexture(maxAnisotropy),
      vertexColors: true,
      roughness: 0.42,
      metalness: 0.25,
    }),
  );
  addBucket(
    "eng-curtain-wall",
    buckets.curtain,
    new THREE.MeshStandardMaterial({
      map: makeCurtainWallTexture(maxAnisotropy),
      vertexColors: true,
      roughness: 0.16,
      metalness: 0.48,
    }),
  );
  addBucket(
    "eng-dark-ribbed",
    buckets.ribbed,
    new THREE.MeshStandardMaterial({
      map: makeDarkRibbedMetalTexture(maxAnisotropy),
      vertexColors: true,
      roughness: 0.58,
      metalness: 0.32,
    }),
  );
  addBucket(
    "eng-trim",
    buckets.trim,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.12,
    }),
  );
  addBucket(
    "eng-glass",
    buckets.glass,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.14,
      metalness: 0.55,
    }),
  );
  addBucket(
    "eng-roof",
    buckets.roof,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
    }),
    false,
    true,
  );
  addBucket(
    "eng-asphalt",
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
    "eng-paint",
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
    "eng-cars",
    buckets.car,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.32,
      metalness: 0.35,
    }),
  );
  addBucket(
    "eng-foliage",
    buckets.foliage,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
    }),
  );
  addBucket(
    "eng-glow",
    buckets.glow,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
    }),
    false,
    false,
  );

  const grass = buildEngGrass(nearBuildings, engLots, pavement, terrain);
  if (grass) group.add(grass);

  return { group, handledIds, handledPartKeys, handledParkingIds };
}
