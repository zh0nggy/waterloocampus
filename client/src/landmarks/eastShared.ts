import { fillLot, type OpenBay } from "../parkedCars";
import * as THREE from "three";
import type { Building, ParkingLot, Path, Vec2, WorldData } from "@wc/shared";
import { isAnyRoad, MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import { addLotSurface } from "./lotSurface";
import { A04_LOT_IDS } from "../a04Site";
import { A07_LOT_IDS } from "../a07Site";
import { A08_LOT_IDS } from "../a08Site";
import { A09_LOT_IDS } from "../a09Site";
import { A10_LOT_IDS } from "../a10Site";
import { A11_LOT_IDS } from "../a11Site";
import { A12_LOT_IDS } from "../a12Site";
import { A13_LOT_IDS } from "../a13Site";
import { A14_LOT_IDS } from "../a14Site";
import { A15_LOT_IDS } from "../a15Site";
import { A16_LOT_IDS } from "../a16Site";
import { A17_LOT_IDS } from "../a17Site";
import { A18_LOT_IDS } from "../a18Site";
import { A19_LOT_IDS } from "../a19Site";
import { A20_LOT_IDS } from "../a20Site";
import { A21_LOT_IDS } from "../a21Site";
import { A22_LOT_IDS } from "../a22Site";
import { A23_LOT_IDS } from "../a23Site";
import { A06_JOINED_LOTS } from "../a06Site";
import { Terrain } from "../terrain";
import { forEachConformalTriLeaf } from "../conformal";

export type TreeKind = "pine" | "spruce" | "columnar" | "broad" | "young";

export interface SurveyedTree {
  e: number;
  n: number;
  kind: TreeKind;
  h: number;
  note: string;
}

/** Deterministic PRNG (Mulberry32). */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Accum {
  private cap: number;
  count = 0;
  pos: Float32Array;
  norm: Float32Array;
  uv: Float32Array;
  col: Float32Array;
  yOffset = 0;

  constructor(initialVerts = 512) {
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

  v(
    x: number, y: number, z: number,
    nx: number, ny: number, nz: number,
    u: number, v: number,
    r: number, g: number, b: number,
  ): void {
    this.ensure(1);
    const i3 = this.count * 3;
    const i2 = this.count * 2;
    this.pos[i3] = x; this.pos[i3 + 1] = y + this.yOffset; this.pos[i3 + 2] = z;
    this.norm[i3] = nx; this.norm[i3 + 1] = ny; this.norm[i3 + 2] = nz;
    this.uv[i2] = u; this.uv[i2 + 1] = v;
    this.col[i3] = r; this.col[i3 + 1] = g; this.col[i3 + 2] = b;
    this.count++;
  }

  triXYZ(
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
    const yo = this.yOffset;
    let i3 = this.count * 3;
    let i2 = this.count * 2;
    const pos = this.pos, norm = this.norm, uv = this.uv, col = this.col;

    pos[i3] = ax; pos[i3 + 1] = ay + yo; pos[i3 + 2] = az;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    uv[i2] = ua0; uv[i2 + 1] = ua1;

    i3 += 3; i2 += 2;
    pos[i3] = bx; pos[i3 + 1] = by + yo; pos[i3 + 2] = bz;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    uv[i2] = ub0; uv[i2 + 1] = ub1;

    i3 += 3; i2 += 2;
    pos[i3] = cx; pos[i3 + 1] = cy + yo; pos[i3 + 2] = cz;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    uv[i2] = uc0; uv[i2 + 1] = uc1;

    this.count += 3;
  }

  quadXYZ(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    r: number, g: number, b: number,
    uSpan = 1, vSpan = 1, uOff = 0, vOff = 0,
  ): void {
    const u1 = uOff + uSpan, v1 = vOff + vSpan;
    this.triXYZ(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b, uOff, vOff, u1, vOff, u1, v1);
    this.triXYZ(ax, ay, az, cx, cy, cz, dx, dy, dz, r, g, b, uOff, vOff, u1, v1, uOff, v1);
  }

  smoothTriXYZ(
    ax: number, ay: number, az: number, nax: number, nay: number, naz: number,
    bx: number, by: number, bz: number, nbx: number, nby: number, nbz: number,
    cx: number, cy: number, cz: number, ncx: number, ncy: number, ncz: number,
    r: number, g: number, b: number,
    ua0 = 0, ua1 = 0,
    ub0 = 1, ub1 = 0,
    uc0 = 0, uc1 = 1,
  ): void {
    const abx = bx - ax, abz = bz - az;
    const acx = cx - ax, acz = cz - az;
    if (Math.abs(abx * acz - abz * acx) < 1e-6) return;
    this.ensure(3);
    const yo = this.yOffset;
    let i3 = this.count * 3;
    let i2 = this.count * 2;
    const pos = this.pos, norm = this.norm, uv = this.uv, col = this.col;

    pos[i3] = ax; pos[i3 + 1] = ay + yo; pos[i3 + 2] = az;
    norm[i3] = nax; norm[i3 + 1] = nay; norm[i3 + 2] = naz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    uv[i2] = ua0; uv[i2 + 1] = ua1;

    i3 += 3; i2 += 2;
    pos[i3] = bx; pos[i3 + 1] = by + yo; pos[i3 + 2] = bz;
    norm[i3] = nbx; norm[i3 + 1] = nby; norm[i3 + 2] = nbz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    uv[i2] = ub0; uv[i2 + 1] = ub1;

    i3 += 3; i2 += 2;
    pos[i3] = cx; pos[i3 + 1] = cy + yo; pos[i3 + 2] = cz;
    norm[i3] = ncx; norm[i3 + 1] = ncy; norm[i3 + 2] = ncz;
    col[i3] = r; col[i3 + 1] = g; col[i3 + 2] = b;
    uv[i2] = uc0; uv[i2 + 1] = uc1;

    this.count += 3;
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
    this.triXYZ(
      a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2],
      col.r, col.g, col.b,
      ua[0], ua[1], ub[0], ub[1], uc[0], uc[1],
    );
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
    this.quadXYZ(
      a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2],
      col.r, col.g, col.b,
      uSpan, vSpan, uOff, vOff,
    );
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
    const xc = hx * c, xs = hx * s, zc = hz * c, zs = hz * s;
    const y0 = cy - hy, y1 = cy + hy;
    const x000 = cx - xc - zs, z000 = cz + xs - zc;
    const x100 = cx + xc - zs, z100 = cz - xs - zc;
    const x001 = cx - xc + zs, z001 = cz + xs + zc;
    const x101 = cx + xc + zs, z101 = cz - xs + zc;
    const r = col.r, g = col.g, b = col.b;
    const su = sx / uScale, sv = sy / vScale, szu = sz / uScale, szv = sz / vScale;
    this.quadXYZ(x001, y0, z001, x101, y0, z101, x101, y1, z101, x001, y1, z001, r, g, b, su, sv);
    this.quadXYZ(x100, y0, z100, x000, y0, z000, x000, y1, z000, x100, y1, z100, r, g, b, su, sv);
    this.quadXYZ(x101, y0, z101, x100, y0, z100, x100, y1, z100, x101, y1, z101, r, g, b, szu, sv);
    this.quadXYZ(x000, y0, z000, x001, y0, z001, x001, y1, z001, x000, y1, z000, r, g, b, szu, sv);
    this.quadXYZ(x001, y1, z001, x101, y1, z101, x100, y1, z100, x000, y1, z000, r, g, b, su, szv);
    this.quadXYZ(x000, y0, z000, x100, y0, z100, x101, y0, z101, x001, y0, z001, r, g, b, su, szv);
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
    const r = col.r, g = col.g, b = col.b;
    const step = (Math.PI * 2) / sides;
    let c0 = 1, s0 = 0;
    const cosS = Math.cos(step), sinS = Math.sin(step);
    for (let i = 0; i < sides; i++) {
      const c1 = i + 1 === sides ? 1 : c0 * cosS - s0 * sinS;
      const s1 = i + 1 === sides ? 0 : s0 * cosS + c0 * sinS;
      const b0x = e + c0 * r0, b0z = z + s0 * r0;
      const b1x = e + c1 * r0, b1z = z + s1 * r0;
      const t1x = e + c1 * r1, t1z = z + s1 * r1;
      const t0x = e + c0 * r1, t0z = z + s0 * r1;
      this.quadXYZ(b0x, y0, b0z, b1x, y0, b1z, t1x, y1, t1z, t0x, y1, t0z, r, g, b);
      if (capTop && r1 > 0.005) {
        this.triXYZ(t0x, y1, t0z, t1x, y1, t1z, e, y1, z, r, g, b);
      }
      c0 = c1; s0 = s1;
    }
  }

  toGeometry(): THREE.BufferGeometry | null {
    if (this.count === 0) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos.subarray(0, this.count * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(this.norm.subarray(0, this.count * 3), 3));
    g.setAttribute("uv", new THREE.BufferAttribute(this.uv.subarray(0, this.count * 2), 2));
    g.setAttribute("color", new THREE.BufferAttribute(this.col.subarray(0, this.count * 3), 3));
    return g;
  }
}

export interface EastBuckets {
  brick: Accum;
  siding: Accum;
  panel: Accum;
  trim: Accum;
  glass: Accum;
  roof: Accum;
  asphalt: Accum;
  paint: Accum;
  car: Accum;
  foliage: Accum;
  glow: Accum;
}

export function makeEastBuckets(): EastBuckets {
  return {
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
}

// ---------- Procedural Canvas Textures ----------

function makeBrickTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#c8c2b8";
  ctx.fillRect(0, 0, 256, 256);
  const rows = 16, cols = 8;
  const rh = 256 / rows, cw = 256 / cols;
  const r = rng(101);
  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = 225 + Math.floor((r() - 0.5) * 36);
      ctx.fillStyle = `rgb(${shade},${shade - 4},${shade - 8})`;
      ctx.fillRect(col * cw + off + 1.5, row * rh + 1.5, cw - 3, rh - 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeSidingTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#e6e6e4";
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = "rgba(0,0,0,0.10)";
    ctx.fillRect(x, 0, 2, 256);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(x + 2, 0, 2, 256);
  }
  for (let y = 0; y < 256; y += 64) {
    ctx.fillStyle = "rgba(0,0,0,0.06)";
    ctx.fillRect(0, y, 256, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makePanelTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ebebea";
  ctx.fillRect(0, 0, 256, 256);
  const r = rng(202);
  for (let y = 0; y < 256; y += 64) {
    for (let x = 0; x < 256; x += 64) {
      const v = 235 + Math.floor((r() - 0.5) * 14);
      ctx.fillStyle = `rgb(${v},${v},${v - 2})`;
      ctx.fillRect(x + 1, y + 1, 62, 62);
    }
  }
  ctx.strokeStyle = "rgba(0,0,0,0.14)";
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeGlassTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d")!;
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#e4f0fa");
  grad.addColorStop(0.5, "#c6dcf0");
  grad.addColorStop(1, "#a4c2dc");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = "rgba(35,44,54,0.42)";
  for (let x = 0; x < 256; x += 64) ctx.fillRect(x, 0, 3, 256);
  for (let y = 0; y < 256; y += 128) ctx.fillRect(0, y, 256, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256; c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#5c6066";
  ctx.fillRect(0, 0, 256, 256);
  const r = rng(909);
  for (let i = 0; i < 4200; i++) {
    const x = Math.floor(r() * 256), y = Math.floor(r() * 256);
    const v = 78 + Math.floor(r() * 34);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, 2, 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

let cachedMats: Record<keyof EastBuckets, THREE.Material> | null = null;

function getEastMaterials(maxAnisotropy: number): Record<keyof EastBuckets, THREE.Material> {
  if (cachedMats) return cachedMats;
  const brickTex = makeBrickTexture(maxAnisotropy);
  const sidingTex = makeSidingTexture(maxAnisotropy);
  const panelTex = makePanelTexture(maxAnisotropy);
  const glassTex = makeGlassTexture(maxAnisotropy);
  const asphaltTex = makeAsphaltTexture(maxAnisotropy);

  cachedMats = {
    brick: new THREE.MeshStandardMaterial({ vertexColors: true, map: brickTex, roughness: 0.88, metalness: 0.02 }),
    siding: new THREE.MeshStandardMaterial({ vertexColors: true, map: sidingTex, roughness: 0.62, metalness: 0.22 }),
    panel: new THREE.MeshStandardMaterial({ vertexColors: true, map: panelTex, roughness: 0.72, metalness: 0.08 }),
    trim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.14 }),
    glass: new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: glassTex,
      roughness: 0.26,
      metalness: 0.08,
      emissive: new THREE.Color(0x1c2e3e),
      emissiveIntensity: 0.55,
    }),
    roof: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.90, metalness: 0.03 }),
    asphalt: new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: asphaltTex,
      roughness: 0.92,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -5,
      polygonOffsetUnits: -5,
    }),
    paint: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -8,
      polygonOffsetUnits: -8,
    }),
    car: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.35 }),
    foliage: new THREE.MeshLambertMaterial({ vertexColors: true }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  return cachedMats;
}

export function finalizeEastBuckets(
  buckets: EastBuckets,
  group: THREE.Group,
  prefix: string,
  maxAnisotropy: number,
): void {
  const mats = getEastMaterials(maxAnisotropy);
  const keys = Object.keys(buckets) as (keyof EastBuckets)[];
  for (const k of keys) {
    const geo = buckets[k].toGeometry();
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, mats[k]);
    mesh.name = `${prefix}-${k}`;
    const isGround = k === "asphalt" || k === "paint";
    mesh.castShadow = !isGround && k !== "glow";
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

// ---------- Ring & Geometry Helpers ----------

export function ringArea(ring: Vec2[]): number {
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a * 0.5;
}

export function ensureCCW(ring: Vec2[]): Vec2[] {
  return ringArea(ring) >= 0 ? ring : [...ring].reverse();
}

export function pointInRing(x: number, y: number, ring: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function distSqToRing(x: number, y: number, ring: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy;
    let t = l2 > 1e-8 ? ((x - a[0]) * dx + (y - a[1]) * dy) / l2 : 0;
    t = Math.max(0, Math.min(1, t));
    const px = a[0] + dx * t - x;
    const py = a[1] + dy * t - y;
    const d2 = px * px + py * py;
    if (d2 < best) best = d2;
  }
  return best;
}

export function ringCentroid(ring: Vec2[]): Vec2 {
  let sx = 0, sy = 0;
  for (const p of ring) { sx += p[0]; sy += p[1]; }
  return [sx / Math.max(1, ring.length), sy / Math.max(1, ring.length)];
}

export function ringTerrainRange(ring: Vec2[], terrain: Terrain): { minY: number; medY: number; maxY: number } {
  const stats = terrain.footprintStats(ring);
  return {
    minY: stats.minY,
    medY: stats.medianY,
    maxY: stats.maxY,
  };
}

export function offsetRing(ring: Vec2[], dist: number): Vec2[] {
  const r = ensureCCW(ring);
  const n = r.length;
  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = r[(i - 1 + n) % n];
    const curr = r[i];
    const next = r[(i + 1) % n];
    const dx0 = curr[0] - prev[0], dy0 = curr[1] - prev[1];
    const l0 = Math.hypot(dx0, dy0) || 1;
    const nx0 = dy0 / l0, ny0 = -dx0 / l0;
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

export function addFlatCap(
  acc: Accum,
  ring: Vec2[],
  y: number,
  col: THREE.Color,
  holes: Vec2[][] = [],
  up = true,
  uvScale = 8,
): void {
  const ccw = ensureCCW(ring);
  const contour = ccw.map(([x, ny]) => new THREE.Vector2(x, ny));
  const holeContours = holes.map((h) => ensureCCW(h).reverse().map(([x, ny]) => new THREE.Vector2(x, ny)));
  const allPts: Vec2[] = [...ccw];
  for (const h of holes) {
    const cw = ensureCCW(h).reverse();
    allPts.push(...cw);
  }
  const faces = THREE.ShapeUtils.triangulateShape(contour, holeContours);
  for (const [ia, ib, ic] of faces) {
    const a = allPts[ia], b = allPts[ib], c = allPts[ic];
    if (!a || !b || !c) continue;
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

export function addRingWalls(
  acc: Accum,
  ring: Vec2[],
  y0: number,
  y1: number,
  col: THREE.Color,
  uTile = 4,
  vTile = 4,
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
    acc.quad(
      [a[0], y0, -a[1]],
      [b[0], y0, -b[1]],
      [b[0], y1, -b[1]],
      [a[0], y1, -a[1]],
      col,
      len / uTile,
      h / vTile,
    );
  }
}

export function addRoofCoping(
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
  const ccwO = ensureCCW(outer);
  const ccwI = ensureCCW(inner);
  const yTop = roofY + height;
  for (let i = 0; i < ccwO.length; i++) {
    const o0 = ccwO[i], o1 = ccwO[(i + 1) % ccwO.length];
    const i0 = ccwI[i], i1 = ccwI[(i + 1) % ccwI.length];
    acc.quad([o0[0], yTop, -o0[1]], [o1[0], yTop, -o1[1]], [i1[0], yTop, -i1[1]], [i0[0], yTop, -i0[1]], col);
  }
  // It stands out from the wall, so the sky would show between them from below
  const wall = ensureCCW(offsetRing(ring, -0.01)), low = roofY - 0.12;
  for (let i = 0; i < ccwO.length; i++) {
    const j = (i + 1) % ccwO.length, [o0, o1, w0, w1] = [ccwO[i], ccwO[j], wall[i], wall[j]];
    acc.quad([w0[0], low, -w0[1]], [w1[0], low, -w1[1]], [o1[0], low, -o1[1]], [o0[0], low, -o0[1]], col);
  }
}

export function addWallBand(
  acc: Pick<Accum, "quad">,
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

export function addWallBox(
  acc: Pick<Accum, "box">,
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
  const yaw = Math.atan2(nx, -ny);
  acc.box(e, (y0 + y1) * 0.5, -n, width, y1 - y0, depth, yaw, col, 4, 4);
}

/** Add a pitched hip/gable roof over a rectangular-ish building footprint (for residential houses & sloped roofs). */
export function addPitchedRoof(
  acc: Accum,
  ring: Vec2[],
  eaveY: number,
  ridgeH: number,
  col: THREE.Color,
  sharedEdges?: boolean[],
): void {
  const ccw = ensureCCW(ring);
  const [ce, cn] = ringCentroid(ccw);
  const overhang = offsetRing(ccw, 0.24);
  const peak: [number, number, number] = [ce, eaveY + ridgeH, -cn];
  const fasciaCol = col.clone().multiplyScalar(0.82);
  const eaveBot = eaveY - 0.22;
  for (let i = 0; i < overhang.length; i++) {
    const isShared = sharedEdges?.[i] ?? false;
    const prevShared = sharedEdges?.[(i - 1 + overhang.length) % overhang.length] ?? false;
    const nextShared = sharedEdges?.[(i + 1) % overhang.length] ?? false;
    const a = isShared || prevShared ? ccw[i] : overhang[i];
    const b = isShared || nextShared ? ccw[(i + 1) % ccw.length] : overhang[(i + 1) % overhang.length];
    const ia = ccw[i], ib = ccw[(i + 1) % ccw.length];
    // Sloped roof face
    acc.tri([a[0], eaveY, -a[1]], [b[0], eaveY, -b[1]], peak, col);
    if (!isShared) {
      // Closed eave fascia lip & soffit underside so street-level views never see a sky gap
      acc.quad([a[0], eaveBot, -a[1]], [b[0], eaveBot, -b[1]], [b[0], eaveY, -b[1]], [a[0], eaveY, -a[1]], fasciaCol);
      acc.quad([ia[0], eaveBot, -ia[1]], [ib[0], eaveBot, -ib[1]], [b[0], eaveBot, -b[1]], [a[0], eaveBot, -a[1]], fasciaCol);
    }
  }
}

/**
 * Reusable architectural building builder supporting brick, siding, panel, glass curtain wall,
 * horizontal spandrel bands, punched windows, balconies, rooftop mechanical penthouses, and pitched roofs.
 */
interface BuildingStyle {
  wallBucket: "brick" | "siding" | "panel";
  wallColor: number;
  accentColor?: number;
  trimColor: number;
  glassColor: number;
  roofColor: number;
  floors: number;
  floorH?: number;
  /** Override total height above median ground. */
  height?: number;
  windowStyle: "ribbon" | "punched" | "curtain" | "retail" | "residential";
  balconies?: boolean;
  pitchedRoof?: boolean;
  penthouse?: boolean;
  /** Skip windows on short blank end-walls (< minWindowEdge). */
  minWindowEdge?: number;
  /** Optional entrance canopy on the edge facing this compass vector [nx, ny]. */
  canopyDir?: Vec2;
}

export function buildStyledBuilding(
  ring: Vec2[],
  holes: Vec2[][],
  style: BuildingStyle,
  buckets: EastBuckets,
  terrain: Terrain,
  minHeight = 0,
  neighborRings?: Vec2[][],
): void {
  const ccw = ensureCCW(ring);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const floorH = style.floorH ?? 3.4;
  const totalH = style.height ?? style.floors * floorH;
  // Anchor ground floor strictly above max terrain around footprint so storefronts/windows NEVER clip underground!
  const baseY = maxY + 0.04 + minHeight;
  const foundY = minHeight > 0.1 ? baseY : minY - 2.4;
  const roofY = baseY + totalH;

  const wallCol = new THREE.Color(style.wallColor);
  const trimCol = new THREE.Color(style.trimColor);
  const glassCol = new THREE.Color(style.glassColor);
  const roofCol = new THREE.Color(style.roofColor);
  const accentCol = new THREE.Color(style.accentColor ?? style.trimColor);
  const wallAcc = buckets[style.wallBucket];

  // Detect shared party walls touching neighboring attached buildings (skip windows/overhangs there)
  const sharedEdges: boolean[] = ccw.map((a, i) => {
    if (!neighborRings || neighborRings.length === 0) return false;
    const b = ccw[(i + 1) % ccw.length];
    const me = (a[0] + b[0]) * 0.5, mn = (a[1] + b[1]) * 0.5;
    for (let k = 0; k < neighborRings.length; k++) {
      const nr = neighborRings[k];
      if (nr === ring) continue;
      if (distSqToRing(me, mn, nr) < 0.65 * 0.65 || pointInRing(me, mn, nr)) return true;
    }
    return false;
  });

  // Outer walls extended cleanly to foundationDrop (no fake gray plinth)
  addRingWalls(wallAcc, ccw, foundY, roofY, wallCol, 5, 4);
  for (const h of holes) {
    addRingWalls(wallAcc, ensureCCW(h).reverse(), foundY, roofY, wallCol, 5, 4);
  }

  // Roof cap + coping or pitched roof
  if (style.pitchedRoof) {
    addPitchedRoof(buckets.roof, ccw, roofY, Math.min(3.2, Math.max(1.6, totalH * 0.28)), roofCol, sharedEdges);
  } else {
    addFlatCap(buckets.roof, ccw, roofY, roofCol, holes, true, 10);
    addRoofCoping(buckets.trim, ccw, roofY, 0.42, 0.30, trimCol);
    if (style.penthouse && Math.abs(ringArea(ccw)) > 260) {
      const inner = offsetRing(ccw, -3.5);
      if (Math.abs(ringArea(inner)) > 35) {
        const [ce, cn] = ringCentroid(ccw);
        const phW = Math.min(14, Math.sqrt(Math.abs(ringArea(ccw))) * 0.32);
        const phD = Math.min(10, phW * 0.72);
        buckets.panel.box(ce, roofY + 1.8, -cn, phW, 3.6, phD, 0, accentCol, 4, 4);
      }
    }
  }

  // Facade articulation per edge
  const minWinEdge = style.minWindowEdge ?? 4.2;
  const nFloors = Math.max(1, style.floors);
  const actFloorH = totalH / nFloors;
  let canopyPlaced = false;

  for (let i = 0; i < ccw.length; i++) {
    if (sharedEdges[i]) continue;
    const a = ccw[i], b = ccw[(i + 1) % ccw.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < minWinEdge) continue;
    const nx = dy / len, ny = -dx / len;

    // Optional entrance canopy on matching street-facing edge
    if (style.canopyDir && !canopyPlaced && len >= 7) {
      const dot = nx * style.canopyDir[0] + ny * style.canopyDir[1];
      if (dot > 0.55) {
        canopyPlaced = true;
        const me = (a[0] + b[0]) * 0.5, mn = (a[1] + b[1]) * 0.5;
        const doorY = Math.min(terrain.heightAt(me, mn), terrain.heightAt(me + nx * 1.2, mn + ny * 1.2));
        const cw = Math.min(5.2, len * 0.35);
        addWallBox(buckets.trim, me + nx * 1.1, mn + ny * 1.1, nx, ny, doorY + 2.85, doorY + 3.15, cw, 2.2, trimCol);
        addWallBand(buckets.glass, a, b, 0.5 - cw / (2.5 * len), 0.5 + cw / (2.5 * len), doorY, doorY + 2.75, 0.08, glassCol, 2, 3);
      }
    }

    if (style.windowStyle === "curtain") {
      // Full glass curtain wall with horizontal spandrel floor bands
      for (let f = 0; f < nFloors; f++) {
        const fy0 = baseY + f * actFloorH;
        const fy1 = fy0 + actFloorH;
        const pad = Math.min(0.6 / len, 0.08);
        addWallBand(buckets.glass, a, b, pad, 1 - pad, fy0 + 0.35, fy1 - 0.35, 0.07, glassCol, 4.5, actFloorH);
        addWallBand(buckets.trim, a, b, 0, 1, fy1 - 0.35, fy1, 0.11, accentCol, 6, 1);
      }
    } else if (style.windowStyle === "ribbon") {
      // Continuous horizontal ribbon windows per floor (modern institutional / office / EC buildings)
      const pad = Math.min(0.9 / len, 0.10);
      for (let f = 0; f < nFloors; f++) {
        const fy0 = baseY + f * actFloorH;
        const sill = fy0 + (f === 0 ? 0.85 : 0.95);
        const head = fy0 + actFloorH - 0.65;
        if (head > sill + 0.5) {
          addWallBand(buckets.glass, a, b, pad, 1 - pad, sill, head, 0.06, glassCol, 4.0, 2.5);
          addWallBand(buckets.trim, a, b, pad, 1 - pad, sill - 0.12, sill, 0.09, trimCol, 6, 1);
        }
      }
    } else if (style.windowStyle === "retail") {
      // Ground-floor continuous storefront glazing + upper fascia or upper apartments
      const gfH = Math.min(3.8, actFloorH);
      const pad = Math.min(0.7 / len, 0.08);
      addWallBand(buckets.glass, a, b, pad, 1 - pad, baseY + 0.35, baseY + gfH - 0.55, 0.07, glassCol, 3.2, 3.0);
      addWallBand(buckets.trim, a, b, 0, 1, baseY + gfH - 0.55, baseY + gfH + 0.15, 0.12, accentCol, 6, 1);
      for (let f = 1; f < nFloors; f++) {
        const fy0 = baseY + f * actFloorH;
        const bayCount = Math.max(1, Math.floor((len - 1.6) / 3.4));
        const baySpan = (len - 1.6) / bayCount;
        for (let k = 0; k < bayCount; k++) {
          const u0 = (0.8 + k * baySpan + 0.45) / len;
          const u1 = (0.8 + (k + 1) * baySpan - 0.45) / len;
          if (u1 <= u0) continue;
          addWallBand(buckets.glass, a, b, u0, u1, fy0 + 0.95, fy0 + actFloorH - 0.65, 0.06, glassCol, 2.5, 2.2);
        }
      }
    } else {
      // "punched" or "residential"
      const bayW = style.windowStyle === "residential" ? 3.2 : 3.8;
      const bayCount = Math.max(1, Math.floor((len - 1.4) / bayW));
      const baySpan = (len - 1.4) / bayCount;
      const winInset = style.windowStyle === "residential" ? 0.65 : 0.55;
      for (let f = 0; f < nFloors; f++) {
        const fy0 = baseY + f * actFloorH;
        const sill = fy0 + (f === 0 && style.windowStyle === "residential" ? 1.0 : 0.92);
        const head = fy0 + actFloorH - 0.62;
        if (head <= sill + 0.4) continue;
        for (let k = 0; k < bayCount; k++) {
          const u0 = (0.7 + k * baySpan + winInset) / len;
          const u1 = (0.7 + (k + 1) * baySpan - winInset) / len;
          if (u1 <= u0 + 0.01) continue;
          addWallBand(buckets.glass, a, b, u0, u1, sill, head, 0.06, glassCol, 2.4, 2.2);
          // Optional projecting balcony slab + rail on towers >= 4 floors
          if (style.balconies && f >= 1 && len >= 9 && (k % 2 === 0)) {
            const um = (u0 + u1) * 0.5;
            const bw = (u1 - u0) * len * 1.15;
            const be = a[0] + dx * um + nx * 0.65;
            const bn = a[1] + dy * um + ny * 0.65;
            addWallBox(buckets.trim, be, bn, nx, ny, fy0 - 0.08, fy0 + 0.14, bw, 1.25, accentCol);
            addWallBox(buckets.glass, be + nx * 0.55, bn + ny * 0.55, nx, ny, fy0 + 0.14, fy0 + 1.12, bw, 0.08, glassCol);
          }
        }
      }
    }
  }
}

// ---------- Draped Parking Lots, Curbs, Stalls & Cars ----------

const _eastNA = new THREE.Vector3();
const _eastNB = new THREE.Vector3();
const _eastNC = new THREE.Vector3();

function emitDrapedTri(
  acc: Accum,
  ax: number, ay: number,
  bx: number, by: number,
  cx: number, cy: number,
  terrain: Terrain,
  yOff: number,
  cr: number, cg: number, cb: number,
  uvScale: number,
): void {
  const invUv = uvScale > 0 ? 1 / uvScale : 0;
  forEachConformalTriLeaf(ax, ay, bx, by, cx, cy, terrain, (x0, y0, x1, y1, x2, y2, leaf, colIdx, rowIdx, isLowerRight) => {
    if (Math.abs((x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0)) < 1e-6) return;
    let h0: number, h1: number, h2: number;
    let n0x: number, n0y: number, n0z: number;
    let n1x: number, n1y: number, n1z: number;
    let n2x: number, n2y: number, n2z: number;

    if (colIdx >= 0) {
      const m = leaf.meta;
      const invE = leaf.invStepE, invN = leaf.invStepN;
      const lCols = leaf.cols;
      const lh = leaf.getRawHeights();
      const i00 = rowIdx * lCols + colIdx;
      const h00 = lh[i00], h10 = lh[i00 + 1], h01 = lh[i00 + lCols], h11 = lh[i00 + lCols + 1];
      let u0 = (x0 - m.minE) * invE - colIdx, v0 = (y0 - m.minN) * invN - rowIdx;
      let u1 = (x1 - m.minE) * invE - colIdx, v1 = (y1 - m.minN) * invN - rowIdx;
      let u2 = (x2 - m.minE) * invE - colIdx, v2 = (y2 - m.minN) * invN - rowIdx;
      if (u0 < 0) u0 = 0; else if (u0 > 1) u0 = 1;
      if (v0 < 0) v0 = 0; else if (v0 > 1) v0 = 1;
      if (u1 < 0) u1 = 0; else if (u1 > 1) u1 = 1;
      if (v1 < 0) v1 = 0; else if (v1 > 1) v1 = 1;
      if (u2 < 0) u2 = 0; else if (u2 > 1) u2 = 1;
      if (v2 < 0) v2 = 0; else if (v2 > 1) v2 = 1;
      if (isLowerRight) {
        const d10 = h10 - h00, d11_10 = h11 - h10;
        h0 = h00 + u0 * d10 + v0 * d11_10 + yOff;
        h1 = h00 + u1 * d10 + v1 * d11_10 + yOff;
        h2 = h00 + u2 * d10 + v2 * d11_10 + yOff;
      } else {
        const d11_01 = h11 - h01, d01 = h01 - h00;
        h0 = h00 + u0 * d11_01 + v0 * d01 + yOff;
        h1 = h00 + u1 * d11_01 + v1 * d01 + yOff;
        h2 = h00 + u2 * d11_01 + v2 * d01 + yOff;
      }
      const vn = leaf === terrain ? leaf.getVertexNormals() : leaf.getCachedVertexNormals();
      if (vn !== null) {
        const p00 = i00 * 3, p10 = p00 + 3, p01 = (i00 + lCols) * 3, p11 = p01 + 3;
        const n00x = vn[p00], n00y = vn[p00 + 1], n00z = vn[p00 + 2];
        let dux: number, duy: number, duz: number, dvx: number, dvy: number, dvz: number;
        if (isLowerRight) {
          dux = vn[p10] - n00x; duy = vn[p10 + 1] - n00y; duz = vn[p10 + 2] - n00z;
          dvx = vn[p11] - vn[p10]; dvy = vn[p11 + 1] - vn[p10 + 1]; dvz = vn[p11 + 2] - vn[p10 + 2];
        } else {
          dux = vn[p11] - vn[p01]; duy = vn[p11 + 1] - vn[p01 + 1]; duz = vn[p11 + 2] - vn[p01 + 2];
          dvx = vn[p01] - n00x; dvy = vn[p01 + 1] - n00y; dvz = vn[p01 + 2] - n00z;
        }
        n0x = n00x + u0 * dux + v0 * dvx; n0y = n00y + u0 * duy + v0 * dvy; n0z = n00z + u0 * duz + v0 * dvz;
        const l0 = 1 / (Math.sqrt(n0x * n0x + n0y * n0y + n0z * n0z) || 1);
        n0x *= l0; n0y *= l0; n0z *= l0;
        n1x = n00x + u1 * dux + v1 * dvx; n1y = n00y + u1 * duy + v1 * dvy; n1z = n00z + u1 * duz + v1 * dvz;
        const l1 = 1 / (Math.sqrt(n1x * n1x + n1y * n1y + n1z * n1z) || 1);
        n1x *= l1; n1y *= l1; n1z *= l1;
        n2x = n00x + u2 * dux + v2 * dvx; n2y = n00y + u2 * duy + v2 * dvy; n2z = n00z + u2 * duz + v2 * dvz;
        const l2 = 1 / (Math.sqrt(n2x * n2x + n2y * n2y + n2z * n2z) || 1);
        n2x *= l2; n2y *= l2; n2z *= l2;
      } else {
        terrain.normalAt(x0, y0, _eastNA); n0x = _eastNA.x; n0y = _eastNA.y; n0z = _eastNA.z;
        terrain.normalAt(x1, y1, _eastNB); n1x = _eastNB.x; n1y = _eastNB.y; n1z = _eastNB.z;
        terrain.normalAt(x2, y2, _eastNC); n2x = _eastNC.x; n2y = _eastNC.y; n2z = _eastNC.z;
      }
    } else {
      h0 = terrain.heightAt(x0, y0) + yOff;
      h1 = terrain.heightAt(x1, y1) + yOff;
      h2 = terrain.heightAt(x2, y2) + yOff;
      terrain.normalAt(x0, y0, _eastNA); n0x = _eastNA.x; n0y = _eastNA.y; n0z = _eastNA.z;
      terrain.normalAt(x1, y1, _eastNB); n1x = _eastNB.x; n1y = _eastNB.y; n1z = _eastNB.z;
      terrain.normalAt(x2, y2, _eastNC); n2x = _eastNC.x; n2y = _eastNC.y; n2z = _eastNC.z;
    }

    if (invUv > 0) {
      acc.smoothTriXYZ(
        x0, h0, -y0, n0x, n0y, n0z,
        x1, h1, -y1, n1x, n1y, n1z,
        x2, h2, -y2, n2x, n2y, n2z,
        cr, cg, cb,
        x0 * invUv, y0 * invUv, x1 * invUv, y1 * invUv, x2 * invUv, y2 * invUv,
      );
    } else {
      acc.smoothTriXYZ(
        x0, h0, -y0, n0x, n0y, n0z,
        x1, h1, -y1, n1x, n1y, n1z,
        x2, h2, -y2, n2x, n2y, n2z,
        cr, cg, cb,
      );
    }
  });
}

export function addDrapedCap(
  acc: Accum,
  ring: Vec2[],
  terrain: Terrain,
  yOff: number,
  col: THREE.Color,
  _maxEdge = 1.8,
): void {
  const ccw = ensureCCW(ring);
  if (terrain.isFlat) {
    addFlatCap(acc, ccw, yOff, col, [], true, 8);
    return;
  }
  const contour = ccw.map(([x, ny]) => new THREE.Vector2(x, ny));
  const faces = THREE.ShapeUtils.triangulateShape(contour, []);
  const cr = col.r, cg = col.g, cb = col.b;
  for (let i = 0; i < faces.length; i++) {
    const [ia, ib, ic] = faces[i];
    const pa = ccw[ia], pb = ccw[ib], pc = ccw[ic];
    emitDrapedTri(acc, pa[0], pa[1], pb[0], pb[1], pc[0], pc[1], terrain, yOff, cr, cg, cb, 8);
  }
}

export function addDrapedStripe(
  acc: Accum,
  e0: number, n0: number,
  e1: number, n1: number,
  halfW: number,
  terrain: Terrain,
  yOff: number,
  col: THREE.Color,
  _segs = 5,
): void {
  const dx = e1 - e0, dn = n1 - n0, len = Math.hypot(dx, dn);
  if (len < 0.05) return;
  const px = (-dn / len) * halfW, pn = (dx / len) * halfW;
  const ax = e0 + px, ay = n0 + pn;
  const bx = e0 - px, by = n0 - pn;
  const cx = e1 - px, cy = n1 - pn;
  const dpx = e1 + px, dpy = n1 + pn;
  const cr = col.r, cg = col.g, cb = col.b;
  emitDrapedTri(acc, ax, ay, bx, by, cx, cy, terrain, yOff, cr, cg, cb, 0);
  emitDrapedTri(acc, ax, ay, cx, cy, dpx, dpy, terrain, yOff, cr, cg, cb, 0);
}

export function addCar(acc: Accum, e: number, n: number, y: number, yaw: number, col: THREE.Color): void {
  const glassCol = new THREE.Color(0x283440);
  const wheelCol = new THREE.Color(0x222428);
  acc.box(e, y + 0.52, -n, 4.3, 0.72, 1.82, yaw, col);
  acc.box(e - Math.cos(yaw) * 0.2, y + 1.12, -(n - Math.sin(yaw) * 0.2), 2.35, 0.56, 1.56, yaw, col);
  acc.box(e - Math.cos(yaw) * 0.2, y + 1.12, -(n - Math.sin(yaw) * 0.2), 2.1, 0.44, 1.60, yaw, glassCol);
  for (const dx of [-1.35, 1.35]) {
    for (const dz of [-0.82, 0.82]) {
      const wx = e + dx * Math.cos(yaw) - dz * Math.sin(yaw);
      const wn = n + dx * Math.sin(yaw) + dz * Math.cos(yaw);
      acc.box(wx, y + 0.30, -wn, 0.62, 0.60, 0.24, yaw, wheelCol);
    }
  }
}

interface PlacedCar {
  e: number;
  n: number;
  cos: number;
  sin: number;
}

/** Exact 2D Separating Axis Theorem (SAT) overlap test for two oriented cars with generous clearance. */
function carsOverlapOBB(a: PlacedCar, b: PlacedCar, halfL = 2.48, halfW = 1.24): boolean {
  const de = b.e - a.e, dn = b.n - a.n;
  // Fast bounding-circle reject
  if (de * de + dn * dn > (halfL * 2 + 1.0) ** 2) return false;
  const axes: [number, number][] = [
    [a.cos, a.sin],
    [-a.sin, a.cos],
    [b.cos, b.sin],
    [-b.sin, b.cos],
  ];
  for (const [ax, ay] of axes) {
    const dist = Math.abs(de * ax + dn * ay);
    const rA = halfL * Math.abs(a.cos * ax + a.sin * ay) + halfW * Math.abs(-a.sin * ax + a.cos * ay);
    const rB = halfL * Math.abs(b.cos * ax + b.sin * ay) + halfW * Math.abs(-b.sin * ax + b.cos * ay);
    if (dist >= rA + rB) return false;
  }
  return true;
}

function distSqPointToSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 1e-8 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const rx = ax + dx * t - px, ry = ay + dy * t - py;
  return rx * rx + ry * ry;
}

export function buildEastParkingLots(
  lots: ParkingLot[],
  buckets: EastBuckets,
  pavement: PavementIndex,
  terrain: Terrain,
  nearBuildings: Building[],
  seed: number,
  entrancePads: Vec2[][] = [],
  markedLots?: Set<string>, // bays drawn by the district itself
): void {
  const asphaltCol = new THREE.Color(0xc8ccd0);
  const driveCol = asphaltCol.clone().multiplyScalar(1.9);
  const stripeCol = new THREE.Color(0xe6e4dc);
  const carPalette = [
    new THREE.Color(0xd8dce0),
    new THREE.Color(0x3a424c),
    new THREE.Color(0x6b747e),
    new THREE.Color(0x9c2e2e),
    new THREE.Color(0x2c4b6e),
    new THREE.Color(0xb8b2a6),
  ];
  const rand = rng(seed);
  // Shared across all lots in the district so even adjacent/touching lots never collide cars!
  const placedCars: PlacedCar[] = [];
  const makeRingBoxes = (rings: Vec2[][]) =>
    rings.map((ring) => {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < ring.length; i++) {
        const x = ring[i][0], y = ring[i][1];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      return { ring, minX, maxX, minY, maxY };
    });
  const nearBldgBoxes = makeRingBoxes(nearBuildings.map((b) => b.footprint));
  const entPadBoxes = makeRingBoxes(entrancePads);
  const nearAnyBuilding = (x: number, y: number, pad: number, pad2: number, checkIn: boolean): boolean => {
    for (let i = 0; i < nearBldgBoxes.length; i++) {
      const bb = nearBldgBoxes[i];
      if (x < bb.minX - pad || x > bb.maxX + pad || y < bb.minY - pad || y > bb.maxY + pad) continue;
      if ((checkIn && pointInRing(x, y, bb.ring)) || distSqToRing(x, y, bb.ring) < pad2) return true;
    }
    return false;
  };
  const nearAnyEntPad = (x: number, y: number, pad: number, pad2: number): boolean => {
    for (let i = 0; i < entPadBoxes.length; i++) {
      const ep = entPadBoxes[i];
      if (x < ep.minX - pad || x > ep.maxX + pad || y < ep.minY - pad || y > ep.maxY + pad) continue;
      if (pointInRing(x, y, ep.ring) || distSqToRing(x, y, ep.ring) < pad2) return true;
    }
    return false;
  };

  for (const lot of lots) {
    const ring = ensureCCW(lot.footprint);
    const lotTerrain = terrain.parkingSurface(lot.id);
    // District lots share the tone of the drives that open onto them.
    if ((A21_LOT_IDS.has(lot.id) || A22_LOT_IDS.has(lot.id) || A23_LOT_IDS.has(lot.id) || A06_JOINED_LOTS.has(lot.id) || A04_LOT_IDS.has(lot.id) || A07_LOT_IDS.has(lot.id) || A08_LOT_IDS.has(lot.id) || A09_LOT_IDS.has(lot.id) || A10_LOT_IDS.has(lot.id) || A11_LOT_IDS.has(lot.id) || A12_LOT_IDS.has(lot.id) || A13_LOT_IDS.has(lot.id) || A14_LOT_IDS.has(lot.id) || A15_LOT_IDS.has(lot.id) || A16_LOT_IDS.has(lot.id) || A17_LOT_IDS.has(lot.id) || A18_LOT_IDS.has(lot.id) || A19_LOT_IDS.has(lot.id) || A20_LOT_IDS.has(lot.id))) { /* paved together with its drives */ }
    else addLotSurface(buckets.asphalt, lot, terrain, markedLots?.has(lot.id) ? driveCol : asphaltCol, 1.8);
    const nPts = ring.length;
    // Track placed stall centers from prior edges of this lot so opposite/corner edges never collide
    const placedStallBoxes: PlacedCar[] = [];
    const openBays: OpenBay[] = [];

    // Determine the lot's primary long-axis orientation & perpendicular width so compact/narrow
    // parking lots ONLY paint stalls along one uniform axis (never 90°-colliding cars in the same lot!)
    const lotArea = Math.abs(ringArea(ring));
    let maxEdgeLen = 0, mainUx = 1, mainUy = 0;
    for (let ei = 0; ei < nPts; ei++) {
      const ea = ring[ei], eb = ring[(ei + 1) % nPts];
      const el = Math.hypot(eb[0] - ea[0], eb[1] - ea[1]);
      if (el > maxEdgeLen) {
        maxEdgeLen = el;
        mainUx = (eb[0] - ea[0]) / el;
        mainUy = (eb[1] - ea[1]) / el;
      }
    }
    let minPerp = Infinity, maxPerp = -Infinity;
    for (const [px, py] of ring) {
      const p = -px * mainUy + py * mainUx;
      if (p < minPerp) minPerp = p;
      if (p > maxPerp) maxPerp = p;
    }
    const perpSpan = maxPerp - minPerp;
    const isCompactLot = lotArea < 900 || perpSpan < 19.5;
    const isSingleRowLot = isCompactLot && perpSpan < 14.5;
    let singleRowPlaced = false;

    for (let i = 0; i < nPts; i++) {
      const a = ring[i], b = ring[(i + 1) % nPts];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 0.4) continue;
      const nx = dy / len, ny = -dx / len;

      // 90° perpendicular stalls: compact/narrow lots strictly align stalls along their long axis!
      if (markedLots?.has(lot.id)) continue;
      const ux = dx / len, uy = dy / len;
      const alignedWithLongAxis = Math.abs(ux * mainUx + uy * mainUy) > 0.85;
      if (len >= 8.5 && (!isCompactLot || alignedWithLongAxis) && (!isSingleRowLot || !singleRowPlaced)) {
        const inNx = -nx, inNy = -ny;
        const stallW = 2.75;
        const stallD = 4.9;
        const margin = isCompactLot ? 1.35 : len >= 18 ? 4.2 : 1.65;
        const count = Math.floor((len - margin * 2) / stallW);
        if (count < 1) continue;

        const distSqToOtherLotEdges = (px: number, py: number): number => {
          let best = Infinity;
          for (let eIdx = 0; eIdx < nPts; eIdx++) {
            if (eIdx === i) continue;
            const ea = ring[eIdx], eb = ring[(eIdx + 1) % nPts];
            const d2 = distSqPointToSeg(px, py, ea[0], ea[1], eb[0], eb[1]);
            if (d2 < best) best = d2;
          }
          return best;
        };

        const validStall: boolean[] = [];
        const edgeStallBoxes: PlacedCar[] = [];
        for (let k = 0; k < count; k++) {
          const cDist = margin + (k + 0.5) * stallW;
          const ce = a[0] + ux * cDist + inNx * (0.45 + stallD * 0.52);
          const cn = a[1] + uy * cDist + inNy * (0.45 + stallD * 0.52);
          const p0E = a[0] + ux * cDist + inNx * 0.45;
          const p0N = a[1] + uy * cDist + inNy * 0.45;
          const p1E = p0E + inNx * stallD;
          const p1N = p0N + inNy * stallD;
          const candBox: PlacedCar = { e: ce, n: cn, cos: inNx, sin: inNy };

          const ok =
            !lot.holes?.some(h => pointInRing(ce, cn, h) || distSqToRing(ce, cn, h) < 9) &&
            pointInRing(p0E, p0N, ring) &&
            pointInRing(p1E, p1N, ring) &&
            pointInRing(ce, cn, ring) &&
            distSqToOtherLotEdges(p1E, p1N) >= (isCompactLot ? 1.2 : 1.5) ** 2 &&
            !nearAnyEntPad(p0E, p0N, stallW * 0.5, (stallW * 0.5) ** 2) &&
            !pavement.inPathMask(ce, cn, MASK_ALL_PATHS, 1.35) &&
            !pavement.inPathMask(p0E, p0N, MASK_ALL_PATHS, 0.65) &&
            !pavement.inPathMask(p1E, p1N, MASK_ALL_PATHS, 0.65) &&
            !nearAnyBuilding(ce, cn, 1.85, 1.85 * 1.85, false) &&
            !placedStallBoxes.some((sb) => carsOverlapOBB(sb, candBox, 2.55, 1.32));

          validStall.push(ok);
          if (ok) edgeStallBoxes.push(candBox);
        }
        if (edgeStallBoxes.length > 0 && isSingleRowLot) singleRowPlaced = true;

        // Emit crisp perpendicular divider lines around valid stalls only
        for (let k = 0; k <= count; k++) {
          const leftOk = k > 0 && validStall[k - 1];
          const rightOk = k < count && validStall[k];
          if (!leftOk && !rightOk) continue;
          const distAlong = margin + k * stallW;
          const p0E = a[0] + ux * distAlong + inNx * 0.45;
          const p0N = a[1] + uy * distAlong + inNy * 0.45;
          const p1E = p0E + inNx * stallD;
          const p1N = p0N + inNy * stallD;
          if (!pointInRing(p0E, p0N, ring) || !pointInRing(p1E, p1N, ring)) continue;
          if (pavement.inPathMask((p0E + p1E) * 0.5, (p0N + p1N) * 0.5, MASK_ALL_PATHS, 0.6)) continue;
          addDrapedStripe(buckets.paint, p0E, p0N, p1E, p1N, 0.075, lotTerrain, terrain.parkingLift + 0.014, stripeCol, 5);
        }

        // Place non-overlapping parked cars inside valid stalls with full 4-corner & SAT OBB checks
        for (let k = 0; k < count; k++) {
          if (!validStall[k]) continue;
          const cDist = margin + (k + 0.5) * stallW;
          const ce = a[0] + ux * cDist + inNx * (0.45 + stallD * 0.52);
          const cn = a[1] + uy * cDist + inNy * (0.45 + stallD * 0.52);
          const carYaw = Math.atan2(inNy, inNx) + (rand() < 0.5 ? 0 : Math.PI);
          const candCar: PlacedCar = { e: ce, n: cn, cos: Math.cos(carYaw), sin: Math.sin(carYaw) };

          // Check all 4 car corners are inside lot, clear of curbs, clear of paths, and clear of buildings
          let cornersOk = true;
          for (const sx of [-2.15, 2.15]) {
            for (const sz of [-0.95, 0.95]) {
              const ke = ce + sx * candCar.cos - sz * candCar.sin;
              const kn = cn + sx * candCar.sin + sz * candCar.cos;
              if (
                !pointInRing(ke, kn, ring) ||
                distSqToRing(ke, kn, ring) < 0.30 * 0.30 ||
                pavement.inPathMask(ke, kn, MASK_ALL_PATHS, 0.55) ||
                nearAnyBuilding(ke, kn, 1.2, 1.44, true)
              ) {
                cornersOk = false;
                break;
              }
            }
            if (!cornersOk) break;
          }
          openBays.push({ at: [ce, cn], park: () => {
            if (!cornersOk || placedCars.some((pc) => carsOverlapOBB(pc, candCar, 2.52, 1.26))) return false;
            placedCars.push(candCar);
            const carY = lotTerrain.heightAt(ce, cn) + terrain.parkingLift + 0.005;
            addCar(buckets.car, ce, cn, carY, carYaw, carPalette[Math.floor(rand() * carPalette.length)]);
          } });
        }

        for (const sb of edgeStallBoxes) placedStallBoxes.push(sb);
      }
    }
    fillLot(lot.id, openBays);
  }
}

/**
 * Place flush terrain-seated glazed doorways at every verified OSM entrance node and
 * direct walkway-terminating wall point (`dist < 0.85 m`) on buildings in a district.
 */
export function buildDistrictEntrances(
  districtBuildings: Building[],
  world: WorldData,
  buckets: EastBuckets,
  terrain: Terrain,
  neighborRings: Vec2[][],
): void {
  const frameCol = new THREE.Color(0x3a3f46);
  const glassCol = new THREE.Color(0x4b6a82);
  const canopyCol = new THREE.Color(0x52575e);
  const threshCol = new THREE.Color(0xd2cfc6);

  // Collect candidate entrance locations: OSM entrances + footway/sidewalk endpoints
  const candidates: Vec2[] = [];
  for (const ent of world.entrances ?? []) candidates.push(ent.pos);
  for (const p of world.paths) {
    if (p.kind !== "footway" && p.kind !== "sidewalk") continue;
    if (p.points.length < 2) continue;
    candidates.push(p.points[0], p.points[p.points.length - 1]);
  }

  const neighborBoxes = neighborRings.map((ring) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < ring.length; i++) {
      const x = ring[i][0], y = ring[i][1];
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    return { ring, minX: minX - 0.65, maxX: maxX + 0.65, minY: minY - 0.65, maxY: maxY + 0.65 };
  });

  for (const b of districtBuildings) {
    const ccw = ensureCCW(b.footprint);
    let bMinX = Infinity, bMaxX = -Infinity, bMinY = Infinity, bMaxY = -Infinity;
    for (let i = 0; i < ccw.length; i++) {
      const x = ccw[i][0], y = ccw[i][1];
      if (x < bMinX) bMinX = x; if (x > bMaxX) bMaxX = x;
      if (y < bMinY) bMinY = y; if (y > bMaxY) bMaxY = y;
    }
    bMinX -= 1.05; bMaxX += 1.05; bMinY -= 1.05; bMaxY += 1.05;
    const placedOnBldg: Vec2[] = [];

    for (let ci = 0; ci < candidates.length; ci++) {
      const cx = candidates[ci][0], cy = candidates[ci][1];
      if (cx < bMinX || cx > bMaxX || cy < bMinY || cy > bMaxY) continue;
      // The path junction below the E3 overpass touches its plan outline,
      // but the glazing and landing are a storey above the walk.
      // Find closest wall edge on this building
      let bestDist2 = Infinity;
      let bestEdge = -1;
      let bestT = 0.5;
      let bestPtX = cx, bestPtY = cy;
      const inset = b.id === "w43250646" || b.id === "w43325857" ? 0 : 0.08;
      for (let i = 0; i < ccw.length; i++) {
        const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
        const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
        const l2 = dx * dx + dy * dy;
        if (l2 < 1.8 * 1.8) continue;
        // ECH's mapped entrances split otherwise straight walls. A percentage
        // inset from those vertices moves the frame off the path on long runs.
        let t = ((cx - a[0]) * dx + (cy - a[1]) * dy) / l2;
        if (t < inset) t = inset; else if (t > 1 - inset) t = 1 - inset;
        const px = a[0] + dx * t, py = a[1] + dy * t;
        const rx = px - cx, ry = py - cy;
        const d2 = rx * rx + ry * ry;
        if (d2 < bestDist2) {
          bestDist2 = d2;
          bestEdge = i;
          bestT = t;
          bestPtX = px;
          bestPtY = py;
        }
      }
      if (bestEdge < 0 || bestDist2 > 0.95 * 0.95) continue;
      let tooClose = false;
      for (let pi = 0; pi < placedOnBldg.length; pi++) {
        const rx = placedOnBldg[pi][0] - bestPtX, ry = placedOnBldg[pi][1] - bestPtY;
        if (rx * rx + ry * ry < 3.6 * 3.6) { tooClose = true; break; }
      }
      if (tooClose) continue;
      const bestPt: Vec2 = [bestPtX, bestPtY];

      const a = ccw[bestEdge], ptB = ccw[(bestEdge + 1) % ccw.length];
      const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
      const len = Math.hypot(dx, dy);
      const nx = dy / len, ny = -dx / len;
      const ux = dx / len, uy = dy / len;

      // Skip shared party walls
      const me = bestPt[0] + nx * 0.35, mn = bestPt[1] + ny * 0.35;
      let sharedParty = false;
      for (let ni = 0; ni < neighborBoxes.length; ni++) {
        const nb = neighborBoxes[ni];
        if (nb.ring === b.footprint) continue;
        if (me < nb.minX || me > nb.maxX || mn < nb.minY || mn > nb.maxY) continue;
        if (pointInRing(me, mn, nb.ring) || distSqToRing(me, mn, nb.ring) < 0.35) { sharedParty = true; break; }
      }
      if (sharedParty) continue;

      placedOnBldg.push(bestPt);
      const doorW = Math.min(2.4, len * 0.48);
      const halfW = doorW * 0.5;
      const grade = terrain.entranceGrade(bestPt[0] + nx * 0.65, bestPt[1] + ny * 0.65);
      // Seat doorway at minimum terrain height across full threshold width (zero floating corners!)
      const yL = grade.surface.heightAt(bestPt[0] - ux * halfW + nx * 0.15, bestPt[1] - uy * halfW + ny * 0.15);
      const yC = grade.surface.heightAt(bestPt[0] + nx * 0.15, bestPt[1] + ny * 0.15);
      const yR = grade.surface.heightAt(bestPt[0] + ux * halfW + nx * 0.15, bestPt[1] + uy * halfW + ny * 0.15);
      const doorY = Math.min(yL, yC, yR) + grade.lift - 0.08;
      const doorH = 2.55;

      // Outer frame, recessed double glass door, slim canopy, and flush terrain-draped threshold pad
      addWallBox(buckets.trim, bestPt[0] + nx * 0.08, bestPt[1] + ny * 0.08, nx, ny, doorY, doorY + doorH + 0.14, doorW + 0.24, 0.18, frameCol);
      addWallBox(buckets.glass, bestPt[0] + nx * 0.13, bestPt[1] + ny * 0.13, nx, ny, doorY + 0.06, doorY + doorH - 0.06, doorW - 0.12, 0.10, glassCol);
      // Center vertical mullion
      addWallBox(buckets.trim, bestPt[0] + nx * 0.18, bestPt[1] + ny * 0.18, nx, ny, doorY + 0.06, doorY + doorH, 0.08, 0.08, frameCol);
      // Slim modern entrance canopy
      addWallBox(buckets.trim, bestPt[0] + nx * 0.72, bestPt[1] + ny * 0.72, nx, ny, doorY + doorH + 0.14, doorY + doorH + 0.30, doorW + 0.65, 1.35, canopyCol);
      // Compact flush threshold strip seated to local terrain
      addDrapedStripe(
        buckets.trim,
        bestPt[0] - ux * halfW + nx * 0.35,
        bestPt[1] - uy * halfW + ny * 0.35,
        bestPt[0] + ux * halfW + nx * 0.35,
        bestPt[1] + uy * halfW + ny * 0.35,
        0.38,
        grade.surface,
        grade.lift - 0.004,
        threshCol,
        3,
      );
      void bestT;
    }
  }
}

// ---------- Lampposts, Trees & Lawn Grass ----------

export function addLamppost(buckets: EastBuckets, e: number, n: number, y: number, armYaw: number): void {
  const poleCol = new THREE.Color(0x5a6066);
  buckets.trim.prism(e, n, y - 0.1, y + 0.65, 0.22, 0.20, 8, new THREE.Color(0xb6b8b4), true);
  buckets.trim.prism(e, n, y + 0.65, y + 6.4, 0.09, 0.065, 8, poleCol, true);
  const armLen = 1.45;
  const ae = e + Math.cos(armYaw) * (armLen * 0.5);
  const an = n + Math.sin(armYaw) * (armLen * 0.5);
  buckets.trim.box(ae, y + 6.32, -an, armLen, 0.08, 0.08, armYaw, poleCol);
  const le = e + Math.cos(armYaw) * (armLen - 0.15);
  const ln = n + Math.sin(armYaw) * (armLen - 0.15);
  buckets.trim.box(le, y + 6.26, -ln, 0.55, 0.12, 0.24, armYaw, poleCol);
  buckets.glow.box(le, y + 6.18, -ln, 0.42, 0.04, 0.18, armYaw, new THREE.Color(0xfff4d6));
}

export function buildRoadLampposts(
  spots: Vec2[],
  buckets: EastBuckets,
  paths: Path[],
  pavement: PavementIndex,
  terrain: Terrain,
  nearBuildings: Building[],
  minE: number, maxE: number, minN: number, maxN: number,
): void {
  const roadPts: Vec2[] = [];
  for (const p of paths) {
    if (!isAnyRoad(p.kind)) continue;
    for (const pt of p.points) {
      if (pt[0] >= minE - 25 && pt[0] <= maxE + 25 && pt[1] >= minN - 25 && pt[1] <= maxN + 25) {
        roadPts.push(pt);
      }
    }
  }
  for (const [e, n] of spots) {
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.55)) continue;
    if (pavement.inParking(e, n)) continue;
    if (nearBuildings.some((b) => pointInRing(e, n, b.footprint) || distSqToRing(e, n, b.footprint) < 2.5)) continue;
    let bestD = Infinity, bestPt: Vec2 = [e + 5, n];
    for (const rp of roadPts) {
      const d = (rp[0] - e) ** 2 + (rp[1] - n) ** 2;
      if (d < bestD) { bestD = d; bestPt = rp; }
    }
    const armYaw = Math.atan2(bestPt[1] - n, bestPt[0] - e);
    addLamppost(buckets, e, n, terrain.heightAt(e, n), armYaw);
  }
}

/** Crowns of all trees drawn here, as [east, north, foot, top, radius]. The checks read this. */
export const CROWNS: [e: number, n: number, y0: number, y1: number, r: number][] = [];
/** How far the leaves of a tree reach from its trunk. */
export const crownRadius = (kind: TreeKind, h: number): number => h * (kind === "broad" ? 0.39 : kind === "young" ? 0.33 : kind === "pine" ? 0.26 : kind === "spruce" ? 0.24 : 0.14);

export function addTree(buckets: EastBuckets, e: number, n: number, y: number, kind: TreeKind, h: number, seed: number): void {
  const rand = rng(seed);
  CROWNS.push([e, n, y + h * (kind === "pine" ? 0.45 : kind === "broad" || kind === "young" ? 0.3 : 0.2), y + h, crownRadius(kind, h)]);
  const trunkCol = new THREE.Color(0x5c4a3a);

  if (kind === "spruce" || kind === "pine") {
    const trunkH = kind === "pine" ? h * 0.45 : h * 0.22;
    const trunkR = Math.max(0.11, h * 0.022);
    buckets.trim.prism(e, n, y - 0.55, y + trunkH + 0.5, trunkR * 1.25, trunkR * 0.75, 7, trunkCol, false);
    const col = new THREE.Color(kind === "pine" ? 0x3b6036 : 0x345834);
    const tiers = 4;
    const baseY = y + trunkH;
    const crownH = h - trunkH;
    const maxR = h * (kind === "pine" ? 0.26 : 0.24);
    for (let t = 0; t < tiers; t++) {
      const f0 = t / tiers;
      const ty0 = baseY + crownH * f0 * 0.82;
      const ty1 = baseY + crownH * Math.min(1, f0 * 0.82 + 0.38);
      const r0 = maxR * (1 - f0 * 0.72);
      const r1 = t === tiers - 1 ? 0.05 : r0 * 0.25;
      buckets.foliage.prism(e, n, ty0, ty1, r0, r1, 8, col, true);
    }
    return;
  }

  if (kind === "columnar") {
    const trunkH = h * 0.24;
    const trunkR = Math.max(0.09, h * 0.018);
    buckets.trim.prism(e, n, y - 0.55, y + trunkH, trunkR * 1.25, trunkR * 0.8, 7, trunkCol, false);
    const col = new THREE.Color(0x557e3e);
    const r = h * 0.14;
    buckets.foliage.prism(e, n, y + trunkH * 0.85, y + h * 0.78, r * 0.75, r, 8, col, false);
    buckets.foliage.prism(e, n, y + h * 0.78, y + h, r, 0.12, 8, col, true);
    return;
  }

  const trunkH = kind === "young" ? h * 0.38 : h * 0.36;
  const trunkR = Math.max(0.09, h * 0.021);
  buckets.trim.prism(e, n, y - 0.55, y + trunkH, trunkR * 1.3, trunkR * 0.78, 7, trunkCol, false);

  const greenBase = kind === "young" ? new THREE.Color(0x6b944e) : new THREE.Color(0x5a8242);
  const crownR = kind === "young" ? h * 0.30 : h * 0.35;
  const crownBase = y + trunkH * 0.85;
  const crownH = h - trunkH * 0.85;

  const addLobe = (le: number, ln: number, cy: number, rx: number, ry: number, col: THREE.Color) => {
    buckets.foliage.prism(le, ln, cy - ry, cy - ry * 0.15, rx * 0.45, rx, 9, col, false);
    buckets.foliage.prism(le, ln, cy - ry * 0.15, cy + ry * 0.55, rx, rx * 0.72, 9, col, false);
    buckets.foliage.prism(le, ln, cy + ry * 0.55, cy + ry, rx * 0.72, rx * 0.18, 9, col, true);
  };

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

/** The nearest place for a tree where its crown stands clear of every wall, with the height that fits there. */
function crownSpot({ e, n, kind, h }: SurveyedTree, isClear: (e: number, n: number) => boolean, buildings: Building[]): [number, number, number] | null {
  const GAP = 0.35, need = crownRadius(kind, h) + GAP, rings = buildings.map(b => b.footprint).filter(r => r.some(p => Math.hypot(p[0] - e, p[1] - n) < 60));
  const room = (x: number, y: number) => { let d = need * need; for (const r of rings) { if (pointInRing(x, y, r)) return 0; d = Math.min(d, distSqToRing(x, y, r)); } return Math.sqrt(d); };
  let best: [number, number, number] | null = null;
  for (let far = 0; far <= 5; far += 0.5) for (let k = 0; k < (far ? 16 : 1); k++) {
    const x = e + Math.cos(k * Math.PI / 8) * far, y = n + Math.sin(k * Math.PI / 8) * far; if (!isClear(x, y)) continue;
    const d = room(x, y); if (d >= need - 1e-6) return [x, y, h];
    if (far <= 3 && (!best || d > best[2] + 0.1)) best = [x, y, d];
  }
  if (!best) return null;
  const less = (best[2] - GAP) / crownRadius(kind, 1);
  return less >= Math.max(3, h * 0.5) ? [best[0], best[1], less] : null;
}

export function buildSurveyedTrees(
  trees: SurveyedTree[],
  buckets: EastBuckets,
  pavement: PavementIndex,
  terrain: Terrain,
  nearBuildings: Building[],
  lots: ParkingLot[],
  seedBase: number,
  placedTrunks?: Vec2[],
  /** Gives every crown room beside the walls: a tree steps back, or grows less tall, or is left out. */
  clearCrowns = false,
): void {
  const isClear = (e: number, n: number): boolean => {
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.85)) return false;
    if (pavement.inParking(e, n)) return false;
    if (lots.some((l) => pointInRing(e, n, l.footprint) || distSqToRing(e, n, l.footprint) < 1.2)) return false;
    if (nearBuildings.some((b) => pointInRing(e, n, b.footprint) || distSqToRing(e, n, b.footprint) < 4.0)) return false;
    return true;
  };

  for (let i = 0; i < trees.length; i++) {
    const tr = trees[i];
    let pe = tr.e, pn = tr.n, h = tr.h;
    if (clearCrowns) {
      const spot = crownSpot(tr, isClear, nearBuildings);
      if (!spot) continue;
      [pe, pn, h] = spot;
    } else if (!isClear(pe, pn)) {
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
    addTree(buckets, pe, pn, terrain.heightAt(pe, pn), tr.kind, h, seedBase + i * 37);
    placedTrunks?.push([pe, pn]);
  }
}

let sharedGrassGeo: THREE.BufferGeometry | null = null;
let sharedGrassMat: THREE.MeshLambertMaterial | null = null;

export function hue2rgb(p: number, q: number, t: number): number {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 0.5) return q;
  if (t < 2 / 3) return p + (q - p) * 6 * (2 / 3 - t);
  return p;
}

export function buildDistrictGrass(
  name: string,
  minE: number, maxE: number, minN: number, maxN: number,
  spacing: number,
  seed: number,
  world: WorldData,
  nearBuildings: Building[],
  lots: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  extraExclude?: (e: number, n: number) => boolean,
): THREE.InstancedMesh | null {
  const rand = rng(seed);
  const baseHsl = { h: 0, s: 0, l: 0 };
  new THREE.Color(0x88ae5e).getHSL(baseHsl);
  const baseH = baseHsl.h, baseS = baseHsl.s, baseL = baseHsl.l;

  // Flat 16 m 2D spatial grid covering the district so each grass tuft only checks
  // overlapping water/lot/building/rail primitives in its single cell instead of linear scans.
  const cellSz = 16;
  const invCell = 1 / cellSz;
  const gMinX = Math.floor(minE * invCell);
  const gMaxX = Math.floor(maxE * invCell);
  const gMinY = Math.floor(minN * invCell);
  const gMaxY = Math.floor(maxN * invCell);
  const gCols = Math.max(1, gMaxX - gMinX + 1);
  const gRows = Math.max(1, gMaxY - gMinY + 1);
  const gSize = gCols * gRows;

  type RingBox = { ring: Vec2[]; minX: number; maxX: number; minY: number; maxY: number };
  const makeGrid = (rings: Vec2[][], pad: number): (RingBox[] | undefined)[] => {
    const grid: (RingBox[] | undefined)[] = new Array(gSize);
    for (let ri = 0; ri < rings.length; ri++) {
      const ring = rings[ri];
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < ring.length; i++) {
        const x = ring[i][0], y = ring[i][1];
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      const bx0 = minX - pad, bx1 = maxX + pad, by0 = minY - pad, by1 = maxY + pad;
      if (bx1 < minE || bx0 > maxE || by1 < minN || by0 > maxN) continue;
      const box: RingBox = { ring, minX: bx0, maxX: bx1, minY: by0, maxY: by1 };
      const c0 = Math.max(0, Math.floor(bx0 * invCell) - gMinX);
      const c1 = Math.min(gCols - 1, Math.floor(bx1 * invCell) - gMinX);
      const r0 = Math.max(0, Math.floor(by0 * invCell) - gMinY);
      const r1 = Math.min(gRows - 1, Math.floor(by1 * invCell) - gMinY);
      for (let gy = r0; gy <= r1; gy++) {
        const row = gy * gCols;
        for (let gx = c0; gx <= c1; gx++) {
          let list = grid[row + gx];
          if (!list) { list = []; grid[row + gx] = list; }
          list.push(box);
        }
      }
    }
    return grid;
  };

  const lotGrid = makeGrid(lots.map((l) => l.footprint), 0.7);
  const bldgGrid = makeGrid(nearBuildings.map((b) => b.footprint), 1.6);
  const waterGrid = makeGrid((world.water ?? []).map((w) => w.footprint), 1.5);

  // Index railway segments into the same 16 m spatial grid (4 m ballast exclusion radius).
  type RailSeg = { ax: number; ay: number; dx: number; dy: number; invL2: number };
  const railGrid: (RailSeg[] | undefined)[] = new Array(gSize);
  let hasRails = false;
  for (const r of world.railways ?? []) {
    for (let i = 0; i < r.points.length - 1; i++) {
      const a = r.points[i], b = r.points[i + 1];
      const rx0 = (a[0] < b[0] ? a[0] : b[0]) - 4.1;
      const rx1 = (a[0] > b[0] ? a[0] : b[0]) + 4.1;
      const ry0 = (a[1] < b[1] ? a[1] : b[1]) - 4.1;
      const ry1 = (a[1] > b[1] ? a[1] : b[1]) + 4.1;
      if (rx1 < minE || rx0 > maxE || ry1 < minN || ry0 > maxN) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
      const seg: RailSeg = { ax: a[0], ay: a[1], dx, dy, invL2: l2 > 1e-6 ? 1 / l2 : 0 };
      hasRails = true;
      const c0 = Math.max(0, Math.floor(rx0 * invCell) - gMinX);
      const c1 = Math.min(gCols - 1, Math.floor(rx1 * invCell) - gMinX);
      const r0 = Math.max(0, Math.floor(ry0 * invCell) - gMinY);
      const r1 = Math.min(gRows - 1, Math.floor(ry1 * invCell) - gMinY);
      for (let gy = r0; gy <= r1; gy++) {
        const row = gy * gCols;
        for (let gx = c0; gx <= c1; gx++) {
          let list = railGrid[row + gx];
          if (!list) { list = []; railGrid[row + gx] = list; }
          list.push(seg);
        }
      }
    }
  }

  const maxTufts = Math.ceil((maxE - minE) / spacing) * Math.ceil((maxN - minN) / spacing);
  const matBuf = new Float32Array(maxTufts * 16);
  const colBuf = new Float32Array(maxTufts * 3);
  let count = 0;

  for (let e = minE; e < maxE; e += spacing) {
    for (let n = minN; n < maxN; n += spacing) {
      const pe = e + rand() * spacing;
      const pn = n + rand() * spacing;
      if (extraExclude && extraExclude(pe, pn)) continue;
      if (pavement.inPathMask(pe, pn, MASK_ALL_PATHS, 0.45)) continue;
      if (pavement.inParking(pe, pn)) continue;

      const gx = Math.floor(pe * invCell) - gMinX;
      const gy = Math.floor(pn * invCell) - gMinY;
      if (gx >= 0 && gx < gCols && gy >= 0 && gy < gRows) {
        const gi = gy * gCols + gx;
        if (hasRails) {
          const rList = railGrid[gi];
          if (rList) {
            let hitRail = false;
            for (let i = 0; i < rList.length; i++) {
              const seg = rList[i];
              let t = seg.invL2 > 0 ? ((pe - seg.ax) * seg.dx + (pn - seg.ay) * seg.dy) * seg.invL2 : 0;
              if (t < 0) t = 0; else if (t > 1) t = 1;
              const px = seg.ax + seg.dx * t - pe, py = seg.ay + seg.dy * t - pn;
              if (px * px + py * py < 16.0) { hitRail = true; break; }
            }
            if (hitRail) continue;
          }
        }
        const wList = waterGrid[gi];
        if (wList) {
          let hit = false;
          for (let i = 0; i < wList.length; i++) {
            const wb = wList[i];
            if (pe < wb.minX || pe > wb.maxX || pn < wb.minY || pn > wb.maxY) continue;
            if (pointInRing(pe, pn, wb.ring) || distSqToRing(pe, pn, wb.ring) < 2.25) { hit = true; break; }
          }
          if (hit) continue;
        }
        const lList = lotGrid[gi];
        if (lList) {
          let hit = false;
          for (let i = 0; i < lList.length; i++) {
            const lb = lList[i];
            if (pe < lb.minX || pe > lb.maxX || pn < lb.minY || pn > lb.maxY) continue;
            if (pointInRing(pe, pn, lb.ring) || distSqToRing(pe, pn, lb.ring) < 0.42) { hit = true; break; }
          }
          if (hit) continue;
        }
        const bList = bldgGrid[gi];
        if (bList) {
          let hit = false;
          for (let i = 0; i < bList.length; i++) {
            const bb = bList[i];
            if (pe < bb.minX || pe > bb.maxX || pn < bb.minY || pn > bb.maxY) continue;
            if (pointInRing(pe, pn, bb.ring) || distSqToRing(pe, pn, bb.ring) < 2.0) { hit = true; break; }
          }
          if (hit) continue;
        }
      }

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

      let h = baseH + (rand() - 0.5) * 0.03;
      h = ((h % 1) + 1) % 1;
      let sat = baseS + (rand() - 0.5) * 0.06;
      if (sat < 0) sat = 0; else if (sat > 1) sat = 1;
      let lum = baseL + (rand() - 0.5) * 0.06;
      if (lum < 0) lum = 0; else if (lum > 1) lum = 1;
      const q = lum <= 0.5 ? lum * (1 + sat) : lum + sat - lum * sat;
      const p = 2 * lum - q;
      const cOff = count * 3;
      colBuf[cOff] = hue2rgb(p, q, h + 1 / 3);
      colBuf[cOff + 1] = hue2rgb(p, q, h);
      colBuf[cOff + 2] = hue2rgb(p, q, h - 1 / 3);
      count++;
    }
  }

  if (count === 0) return null;

  if (!sharedGrassGeo) {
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
    sharedGrassGeo = new THREE.BufferGeometry();
    sharedGrassGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    sharedGrassGeo.setAttribute("normal", new THREE.Float32BufferAttribute(norm, 3));
    sharedGrassMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.FrontSide });
  }

  const mesh = new THREE.InstancedMesh(sharedGrassGeo, sharedGrassMat!, count);
  mesh.name = name;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.array.set(matBuf.subarray(0, count * 16));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.instanceColor = new THREE.InstancedBufferAttribute(colBuf.subarray(0, count * 3), 3);
  mesh.frustumCulled = false;
  return mesh;
}

/** Build a CCW rectangular Vec2 ring centered at (ce, cn) with dimensions (lenU x widV) rotated by yaw (rad CCW from East). */
export function orientedRectRing(ce: number, cn: number, lenU: number, widV: number, yaw: number): Vec2[] {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const hu = lenU * 0.5, hv = widV * 0.5;
  return [
    [ce - hu * c + hv * s, cn - hu * s - hv * c],
    [ce + hu * c + hv * s, cn + hu * s - hv * c],
    [ce + hu * c - hv * s, cn + hu * s + hv * c],
    [ce - hu * c - hv * s, cn - hu * s + hv * c],
  ];
}

/**
 * Build an open-roof gas station fuel canopy (verified on Street View for Shell & Esso at
 * Columbia/Phillip and Shell at Westmount/FDB): white soffit, steel support piers, brand fascia
 * (primary + lower stripe), recessed LED canopy lights, and concrete fuel pump islands.
 */
export function buildGasStationCanopy(
  footprint: Vec2[],
  buckets: EastBuckets,
  terrain: Terrain,
  brand: "shell" | "esso",
): void {
  const ccw = ensureCCW(footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const clearY = baseY + 4.45;
  const topY = clearY + 0.92;

  const fasciaMain = new THREE.Color(brand === "shell" ? 0xf2c629 : 0xc82c2c);
  const fasciaStripe = new THREE.Color(brand === "shell" ? 0xd42b24 : 0xedeff2);
  const roofCol = new THREE.Color(0xc8ccd0);
  const soffitCol = new THREE.Color(0xeaecef);
  const colCol = new THREE.Color(brand === "shell" ? 0xd8dce0 : 0xc82c2c);
  const islandCol = new THREE.Color(0x9a9ea4);
  const pumpCol = new THREE.Color(brand === "shell" ? 0xf0c224 : 0xc42828);
  const pumpBodyCol = new THREE.Color(0xe6e8ec);
  const ledCol = new THREE.Color(0xfff8e8);

  // Canopy roof fascia (two horizontal brand color bands) + top cap + bright white soffit underside
  addRingWalls(buckets.panel, ccw, clearY + 0.24, topY, fasciaMain, 6, 1);
  addRingWalls(buckets.trim, ccw, clearY, clearY + 0.24, fasciaStripe, 6, 1);
  addFlatCap(buckets.roof, ccw, topY, roofCol, [], true, 6);
  addFlatCap(buckets.panel, ccw, clearY, soffitCol, [], false, 6);

  // Compute oriented axes of canopy for evenly spaced piers & pump islands
  let bestLen = 0, ux = 1, un = 0;
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], b = ccw[(i + 1) % ccw.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len > bestLen) {
      bestLen = len;
      ux = (b[0] - a[0]) / len;
      un = (b[1] - a[1]) / len;
    }
  }
  const vx = -un, vn = ux;
  const [ce, cn] = ringCentroid(ccw);
  let uMin = Infinity, uMax = -Infinity, vMin = Infinity, vMax = -Infinity;
  for (const [e, n] of ccw) {
    const u = (e - ce) * ux + (n - cn) * un;
    const v = (e - ce) * vx + (n - cn) * vn;
    if (u < uMin) uMin = u;
    if (u > uMax) uMax = u;
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }
  const uSpan = uMax - uMin, vSpan = vMax - vMin;
  const yaw = Math.atan2(un, ux);
  const nIslands = Math.max(2, Math.min(4, Math.round(uSpan / 5.5)));

  for (let i = 0; i < nIslands; i++) {
    const f = (i + 0.5) / nIslands;
    const u = uMin + uSpan * (0.12 + f * 0.76);
    const v = (vMin + vMax) * 0.5;
    const ie = ce + u * ux + v * vx;
    const inN = cn + u * un + v * vn;
    const gY = Math.min(minY, terrain.heightAt(ie, inN));

    // Steel canopy support column at island center
    buckets.trim.box(ie, (gY + clearY) * 0.5, -inN, 0.44, clearY - gY + 0.3, 0.44, yaw, colCol, 1, 2);
    // Raised concrete pump island
    const islLen = Math.min(4.8, Math.max(2.6, vSpan * 0.52));
    buckets.panel.box(ie, gY + 0.14, -inN, 1.05, 0.28, islLen, yaw, islandCol, 1, 2);
    // Twin fuel dispenser pumps flanking the column
    for (const s of [-1, 1]) {
      const pe = ie + vx * (s * Math.min(1.55, islLen * 0.34));
      const pn = inN + vn * (s * Math.min(1.55, islLen * 0.34));
      buckets.panel.box(pe, gY + 0.92, -pn, 0.72, 1.45, 0.54, yaw, pumpBodyCol, 1, 1);
      buckets.trim.box(pe, gY + 1.72, -pn, 0.78, 0.26, 0.58, yaw, pumpCol, 1, 1);
    }
    // Recessed bright canopy soffit LED panel
    buckets.glow.box(ie, clearY - 0.03, -inN, 1.1, 0.04, 1.1, yaw, ledCol);
  }
}
