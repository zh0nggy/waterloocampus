import type { Vec2 } from "@wc/shared";

const RING_BOX_CACHE = new WeakMap<Vec2[], [number, number, number, number]>();

/** Ray-casting point-in-polygon test for a 2D ring (with cached AABB reject for 6+ vertex rings). */
export function pointInRing(x: number, y: number, ring: Vec2[]): boolean {
  const n = ring.length;
  if (n >= 6) {
    let box = RING_BOX_CACHE.get(ring);
    if (!box) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (let i = 0; i < n; i++) {
        const px = ring[i][0], py = ring[i][1];
        if (px < minX) minX = px; if (px > maxX) maxX = px;
        if (py < minY) minY = py; if (py > maxY) maxY = py;
      }
      box = [minX, maxX, minY, maxY];
      RING_BOX_CACHE.set(ring, box);
    }
    if (x < box[0] || x > box[1] || y < box[2] || y > box[3]) return false;
  }
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const yi = ring[i][1], yj = ring[j][1];
    if ((yi > y) === (yj > y)) continue;
    const xi = ring[i][0], xj = ring[j][0];
    if (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Squared Euclidean distance from `(x, y)` to the boundary of `ring`. */
export function distSqToRing(x: number, y: number, ring: Vec2[]): number {
  let best = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[j], b = ring[i];
    const ax = a[0], ay = a[1];
    const dx = b[0] - ax, dy = b[1] - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / len2 : 0;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    const ex = x - (ax + t * dx), ey = y - (ay + t * dy);
    const d2 = ex * ex + ey * ey;
    if (d2 < best) best = d2;
  }
  return best;
}

/** Euclidean distance from `(x, y)` to the boundary of `ring`. */
export function distToRing(x: number, y: number, ring: Vec2[]): number {
  return Math.sqrt(distSqToRing(x, y, ring));
}

export function lerp2(a: Vec2, b: Vec2, t: number): Vec2 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Smooth clamped left-pointing miter vectors at each polyline vertex in `(east, north)`. */
export function computeMiterVectors(pts: Vec2[], minDot = 0.45, maxScale = 1.5): Vec2[] {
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
      if (ml < 1e-4) {
        miters[i] = a;
      } else {
        mx /= ml; mn /= ml;
        const dot = Math.max(minDot, mx * a[0] + mn * a[1]);
        const scale = Math.min(maxScale, 1 / dot);
        miters[i] = [mx * scale, mn * scale];
      }
    }
  }
  return miters;
}
