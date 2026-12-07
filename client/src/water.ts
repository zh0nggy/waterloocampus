import * as THREE from "three";
import type { Vec2, WaterBody, Waterway, WorldData } from "@wc/shared";
import { MASK_ANY_ROAD, MASK_WALKWAY, type PavementIndex } from "./pavement";
import type { Terrain, WaterTerrainInfo } from "./terrain";

const DEEP_WATER = new THREE.Color(0x2a79a3);
const SHALLOW_WATER = new THREE.Color(0x52a1c4);
const CREEK_CENTER = new THREE.Color(0x3487b0);
const CREEK_EDGE = new THREE.Color(0x58a6c7);

const WATER_UV_SCALE = 16.0; // metres per normal-map tile

/** Growable non-indexed BufferGeometry accumulator with positions, normals, UVs, and vertex colors. */
class WaterMeshBuilder {
  private cap: number;
  private count = 0;
  private pos: Float32Array;
  private norm: Float32Array;
  private uv: Float32Array;
  private col: Float32Array;

  constructor(initialVerts = 8192) {
    this.cap = initialVerts;
    this.pos = new Float32Array(initialVerts * 3);
    this.norm = new Float32Array(initialVerts * 3);
    this.uv = new Float32Array(initialVerts * 2);
    this.col = new Float32Array(initialVerts * 3);
  }

  private ensure(extra: number): void {
    const needed = this.count + extra;
    if (needed <= this.cap) return;
    let next = this.cap;
    while (next < needed) next *= 2;
    const grow = (src: Float32Array, stride: number) => {
      const dst = new Float32Array(next * stride);
      dst.set(src.subarray(0, this.count * stride));
      return dst;
    };
    this.pos = grow(this.pos, 3);
    this.norm = grow(this.norm, 3);
    this.uv = grow(this.uv, 2);
    this.col = grow(this.col, 3);
    this.cap = next;
  }

  pushTri(
    ax: number, ay: number, az: number, ca: THREE.Color,
    bx: number, by: number, bz: number, cb: THREE.Color,
    cx: number, cy: number, cz: number, cc: THREE.Color,
  ): void {
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const lenSq = nx * nx + ny * ny + nz * nz;
    if (lenSq < 1e-12) return;
    const inv = 1 / Math.sqrt(lenSq);
    nx *= inv; ny *= inv; nz *= inv;
    // Ensure upward-facing normal (+Y)
    if (ny < 0) {
      nx = -nx; ny = -ny; nz = -nz;
      this.pushTriRaw(ax, ay, az, ca, cx, cy, cz, cc, bx, by, bz, cb, nx, ny, nz);
      return;
    }
    this.pushTriRaw(ax, ay, az, ca, bx, by, bz, cb, cx, cy, cz, cc, nx, ny, nz);
  }

  private pushTriRaw(
    ax: number, ay: number, az: number, ca: THREE.Color,
    bx: number, by: number, bz: number, cb: THREE.Color,
    cx: number, cy: number, cz: number, cc: THREE.Color,
    nx: number, ny: number, nz: number,
  ): void {
    this.ensure(3);
    let i3 = this.count * 3;
    let i2 = this.count * 2;
    const pos = this.pos, norm = this.norm, uv = this.uv, col = this.col;

    pos[i3] = ax; pos[i3 + 1] = ay; pos[i3 + 2] = az;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = ca.r; col[i3 + 1] = ca.g; col[i3 + 2] = ca.b;
    uv[i2] = ax / WATER_UV_SCALE; uv[i2 + 1] = -az / WATER_UV_SCALE;

    i3 += 3; i2 += 2;
    pos[i3] = bx; pos[i3 + 1] = by; pos[i3 + 2] = bz;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = cb.r; col[i3 + 1] = cb.g; col[i3 + 2] = cb.b;
    uv[i2] = bx / WATER_UV_SCALE; uv[i2 + 1] = -bz / WATER_UV_SCALE;

    i3 += 3; i2 += 2;
    pos[i3] = cx; pos[i3 + 1] = cy; pos[i3 + 2] = cz;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = cc.r; col[i3 + 1] = cc.g; col[i3 + 2] = cc.b;
    uv[i2] = cx / WATER_UV_SCALE; uv[i2 + 1] = -cz / WATER_UV_SCALE;

    this.count += 3;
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

/** Generate a seamless tileable subtle water-ripple normal map on an offscreen canvas. */
function createWaterNormalTexture(maxAnisotropy: number): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const twoPi = Math.PI * 2;
  const h = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Seamless multi-wave superposition (integer frequencies guarantee zero tile seam)
      const val =
        0.38 * Math.sin(twoPi * (2 * u + 1 * v) + 0.4) +
        0.28 * Math.sin(twoPi * (-3 * u + 2 * v) + 1.7) +
        0.20 * Math.sin(twoPi * (4 * u + 5 * v) + 2.9) +
        0.14 * Math.sin(twoPi * (-6 * u + 4 * v) + 0.9) +
        0.10 * Math.sin(twoPi * (7 * u - 5 * v) + 4.1);
      h[y * size + x] = val;
    }
  }

  const strength = 1.6;
  for (let y = 0; y < size; y++) {
    const yPrev = (y - 1 + size) % size;
    const yNext = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xPrev = (x - 1 + size) % size;
      const xNext = (x + 1) % size;
      const dhdx = (h[y * size + xNext] - h[y * size + xPrev]) * strength;
      const dhdy = (h[yNext * size + x] - h[yPrev * size + x]) * strength;
      const nx = -dhdx;
      const ny = -dhdy;
      const nz = 1.0;
      const inv = 1 / Math.hypot(nx, ny, nz);
      const i4 = (y * size + x) * 4;
      data[i4] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      data[i4 + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      data[i4 + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
      data[i4 + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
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
  let best2 = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ax = ring[j][0], ay = ring[j][1];
    const dx = ring[i][0] - ax, dy = ring[i][1] - ay;
    const l2 = dx * dx + dy * dy;
    let t = l2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const ex = x - (ax + t * dx), ey = y - (ay + t * dy);
    const d2 = ex * ex + ey * ey;
    if (d2 < best2) best2 = d2;
  }
  return Math.sqrt(best2);
}

function lerp2(a: Vec2, b: Vec2, t: number): Vec2 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function computeMiterVectors(pts: Vec2[]): Vec2[] {
  const n = pts.length;
  const segN: Vec2[] = [];
  for (let i = 0; i < n - 1; i++) {
    const dx = pts[i + 1][0] - pts[i][0], dn = pts[i + 1][1] - pts[i][1];
    const l = Math.hypot(dx, dn) || 1;
    segN.push([-dn / l, dx / l]);
  }
  const miters: Vec2[] = new Array(n);
  for (let i = 0; i < n; i++) {
    if (i === 0) miters[i] = segN[0];
    else if (i === n - 1) miters[i] = segN[n - 2];
    else {
      const a = segN[i - 1], b = segN[i];
      let mx = a[0] + b[0], mn = a[1] + b[1];
      const ml = Math.hypot(mx, mn);
      if (ml < 1e-4) miters[i] = a;
      else {
        mx /= ml; mn /= ml;
        const dot = Math.max(0.45, mx * a[0] + mn * a[1]);
        const scale = Math.min(1.5, 1 / dot);
        miters[i] = [mx * scale, mn * scale];
      }
    }
  }
  return miters;
}

/** Smooth shore-to-deep color for a point inside a lake polygon. */
function lakeColorAt(x: number, y: number, wb: WaterBody, out: THREE.Color): THREE.Color {
  let d = distToRing(x, y, wb.footprint);
  for (const h of wb.holes ?? []) {
    const hd = distToRing(x, y, h);
    if (hd < d) d = hd;
  }
  const t = Math.min(1, d / 9.0);
  const s = t * t * (3 - 2 * t);
  return out.copy(SHALLOW_WATER).lerp(DEEP_WATER, s);
}

/** Add a flat level lake triangle with subdivision for smooth shallow-to-deep shore shading. */
function pushFlatLakeTri(
  builder: WaterMeshBuilder,
  a: Vec2, b: Vec2, c: Vec2,
  waterY: number,
  wb: WaterBody,
  maxEdge = 10.0,
  depth = 0,
): void {
  const dab = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dbc = Math.hypot(c[0] - b[0], c[1] - b[1]);
  const dca = Math.hypot(a[0] - c[0], a[1] - c[1]);
  if (Math.max(dab, dbc, dca) > maxEdge && depth < 7) {
    if (dab >= dbc && dab >= dca) {
      const m = lerp2(a, b, 0.5);
      pushFlatLakeTri(builder, a, m, c, waterY, wb, maxEdge, depth + 1);
      pushFlatLakeTri(builder, m, b, c, waterY, wb, maxEdge, depth + 1);
    } else if (dbc >= dca) {
      const m = lerp2(b, c, 0.5);
      pushFlatLakeTri(builder, a, b, m, waterY, wb, maxEdge, depth + 1);
      pushFlatLakeTri(builder, a, m, c, waterY, wb, maxEdge, depth + 1);
    } else {
      const m = lerp2(c, a, 0.5);
      pushFlatLakeTri(builder, a, b, m, waterY, wb, maxEdge, depth + 1);
      pushFlatLakeTri(builder, m, b, c, waterY, wb, maxEdge, depth + 1);
    }
    return;
  }
  const ca = lakeColorAt(a[0], a[1], wb, new THREE.Color());
  const cb = lakeColorAt(b[0], b[1], wb, new THREE.Color());
  const cc = lakeColorAt(c[0], c[1], wb, new THREE.Color());
  builder.pushTri(a[0], waterY, -a[1], ca, b[0], waterY, -b[1], cb, c[0], waterY, -c[1], cc);
}

/** Add a draped water triangle (for border-straddling lakes like Columbia Lake / Silver Lake) with zero terrain poke-through. */
function pushDrapedLakeTri(
  builder: WaterMeshBuilder,
  a: Vec2, b: Vec2, c: Vec2,
  terrain: Terrain,
  wb: WaterBody,
  maxEdge = 4.5,
  depth = 0,
): void {
  const dab = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const dbc = Math.hypot(c[0] - b[0], c[1] - b[1]);
  const dca = Math.hypot(a[0] - c[0], a[1] - c[1]);
  if (!terrain.isFlat && Math.max(dab, dbc, dca) > maxEdge && depth < 10) {
    if (dab >= dbc && dab >= dca) {
      const m = lerp2(a, b, 0.5);
      pushDrapedLakeTri(builder, a, m, c, terrain, wb, maxEdge, depth + 1);
      pushDrapedLakeTri(builder, m, b, c, terrain, wb, maxEdge, depth + 1);
    } else if (dbc >= dca) {
      const m = lerp2(b, c, 0.5);
      pushDrapedLakeTri(builder, a, b, m, terrain, wb, maxEdge, depth + 1);
      pushDrapedLakeTri(builder, a, m, c, terrain, wb, maxEdge, depth + 1);
    } else {
      const m = lerp2(c, a, 0.5);
      pushDrapedLakeTri(builder, a, b, m, terrain, wb, maxEdge, depth + 1);
      pushDrapedLakeTri(builder, m, b, c, terrain, wb, maxEdge, depth + 1);
    }
    return;
  }

  const lift = terrain.isFlat ? 0.03 : 0.14;
  const ya = terrain.heightAt(a[0], a[1]) + lift;
  const yb = terrain.heightAt(b[0], b[1]) + lift;
  const yc = terrain.heightAt(c[0], c[1]) + lift;
  const ca = lakeColorAt(a[0], a[1], wb, new THREE.Color());
  const cb = lakeColorAt(b[0], b[1], wb, new THREE.Color());
  const cc = lakeColorAt(c[0], c[1], wb, new THREE.Color());

  if (!terrain.isFlat) {
    const mx = (a[0] + b[0] + c[0]) / 3;
    const my = (a[1] + b[1] + c[1]) / 3;
    const ym = Math.max(terrain.heightAt(mx, my) + lift + 0.03, (ya + yb + yc) / 3);
    if (ym > (ya + yb + yc) / 3 + 0.015) {
      const cm = lakeColorAt(mx, my, wb, new THREE.Color());
      builder.pushTri(a[0], ya, -a[1], ca, b[0], yb, -b[1], cb, mx, ym, -my, cm);
      builder.pushTri(b[0], yb, -b[1], cb, c[0], yc, -c[1], cc, mx, ym, -my, cm);
      builder.pushTri(c[0], yc, -c[1], cc, a[0], ya, -a[1], ca, mx, ym, -my, cm);
      return;
    }
  }
  builder.pushTri(a[0], ya, -a[1], ca, b[0], yb, -b[1], cb, c[0], yc, -c[1], cc);
}

/** Build 3D water meshes for all campus lakes, ponds, and open creeks/streams. */
export function buildWater(
  world: WorldData,
  pavement: PavementIndex,
  terrain: Terrain,
  waterInfo: WaterTerrainInfo,
  maxAnisotropy = 8,
): THREE.Group {
  const group = new THREE.Group();
  group.name = "campus-water";

  const waterBodies = world.water ?? [];
  const waterways = world.waterways ?? [];
  if (waterBodies.length === 0 && waterways.length === 0) return group;

  const builder = new WaterMeshBuilder(16384);

  // 1. Lakes and ponds (level basins inside campus DTM; smoothly draped over outer border feather).
  for (const wb of waterBodies) {
    if (wb.footprint.length < 3) continue;
    const holes = wb.holes ?? [];
    const contour = wb.footprint.map(([x, y]) => new THREE.Vector2(x, y));
    const holeVecs = holes.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y)));
    const faces = THREE.ShapeUtils.triangulateShape(contour, holeVecs);
    if (faces.length === 0) continue;

    const pts: Vec2[] = [...wb.footprint];
    for (const h of holes) pts.push(...h);

    const flatY = waterInfo.lakeHeights.get(wb.id);
    if (flatY !== undefined) {
      for (const [ia, ib, ic] of faces) {
        pushFlatLakeTri(builder, pts[ia], pts[ib], pts[ic], flatY, wb);
      }
    } else {
      for (const [ia, ib, ic] of faces) {
        pushDrapedLakeTri(builder, pts[ia], pts[ib], pts[ic], terrain, wb);
      }
    }
  }

  // Build quick bbox index of water bodies so open creek ribbons stop cleanly at lake edges (no double-alpha overlap).
  const waterBoxes = waterBodies.map((wb) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [x, y] of wb.footprint) {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    }
    return { wb, minX, maxX, minY, maxY };
  });
  const insideWaterBody = (x: number, y: number): boolean => {
    for (let i = 0; i < waterBoxes.length; i++) {
      const b = waterBoxes[i];
      if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
      if (pointInRing(x, y, b.wb.footprint) && !(b.wb.holes ?? []).some((h) => pointInRing(x, y, h))) return true;
    }
    return false;
  };

  // 2. Open streams, creeks & rivers (e.g. Laurel Creek, Clair Creek) seated cleanly in carved channels.
  const creekYAt = (x: number, y: number): number => {
    if (terrain.isFlat) return 0.025;
    const rawH = waterInfo.preCarveHeightAt(x, y);
    const bedH = terrain.heightAt(x, y);
    const target = rawH - 0.16;
    // Beneath crossing walkways, keep water cleanly tucked below the bridge deck; in open channels stay strictly above bed.
    if (pavement.inPathMask(x, y, MASK_WALKWAY, 0.35)) {
      return Math.min(target, bedH - 0.04);
    }
    return Math.max(target, bedH + 0.06);
  };

  for (const ww of waterways) {
    if (ww.tunnel) continue;
    const pts: Vec2[] = [];
    for (const pt of ww.points) {
      if (pts.length === 0 || Math.hypot(pt[0] - pts[pts.length - 1][0], pt[1] - pts[pts.length - 1][1]) >= 0.2) {
        pts.push(pt);
      }
    }
    if (pts.length < 2) continue;

    const hw = ww.kind === "river" ? 4.0 : 2.05;
    const miters = computeMiterVectors(pts);

    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const m0 = miters[i], m1 = miters[i + 1];
      const len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (len < 0.15) continue;

      const l0: Vec2 = [p0[0] + m0[0] * hw, p0[1] + m0[1] * hw];
      const r0: Vec2 = [p0[0] - m0[0] * hw, p0[1] - m0[1] * hw];
      const l1: Vec2 = [p1[0] + m1[0] * hw, p1[1] + m1[1] * hw];
      const r1: Vec2 = [p1[0] - m1[0] * hw, p1[1] - m1[1] * hw];

      const steps = Math.max(1, Math.ceil(len / 1.8));
      for (let k = 0; k < steps; k++) {
        const t0 = k / steps;
        const t1 = (k + 1) / steps;
        const tm = (t0 + t1) * 0.5;
        const cx = p0[0] + (p1[0] - p0[0]) * tm;
        const cn = p0[1] + (p1[1] - p0[1]) * tm;
        // Skip segments inside non-bridge roads, parking lots, or already covered by a lake polygon (zero double-alpha seams).
        // Under open road bridges (e.g. Rev Rd Bridge over Laurel Creek), keep the blue creek flowing cleanly beneath the deck!
        const underRoadBridge = terrain.isUnderRoadBridge(cx, cn);
        if (
          pavement.inParking(cx, cn) ||
          (!underRoadBridge && pavement.inPathMask(cx, cn, MASK_ANY_ROAD, 0.35)) ||
          insideWaterBody(cx, cn)
        ) continue;

        const al = lerp2(l0, l1, t0), ar = lerp2(r0, r1, t0);
        const bl = lerp2(l0, l1, t1), br = lerp2(r0, r1, t1);
        const am = lerp2(p0, p1, t0), bm = lerp2(p0, p1, t1);

        const y0 = creekYAt(am[0], am[1]);
        const y1 = creekYAt(bm[0], bm[1]);

        // Two lateral strips (left -> center -> right) for gentle shallow-bank-to-deep-center gradient
        builder.pushTri(al[0], y0, -al[1], CREEK_EDGE, am[0], y0, -am[1], CREEK_CENTER, bm[0], y1, -bm[1], CREEK_CENTER);
        builder.pushTri(al[0], y0, -al[1], CREEK_EDGE, bm[0], y1, -bm[1], CREEK_CENTER, bl[0], y1, -bl[1], CREEK_EDGE);

        builder.pushTri(am[0], y0, -am[1], CREEK_CENTER, ar[0], y0, -ar[1], CREEK_EDGE, br[0], y1, -br[1], CREEK_EDGE);
        builder.pushTri(am[0], y0, -am[1], CREEK_CENTER, br[0], y1, -br[1], CREEK_EDGE, bm[0], y1, -bm[1], CREEK_CENTER);
      }
    }
  }

  const geo = builder.toGeometry();
  if (!geo) return group;

  const normalMap = createWaterNormalTexture(maxAnisotropy);
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.16,
    metalness: 0.18,
    normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    transparent: true,
    opacity: 0.88,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = "water-surface";
  mesh.receiveShadow = true;
  group.add(mesh);

  return group;
}
