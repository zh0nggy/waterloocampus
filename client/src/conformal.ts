import type { Vec2 } from "@wc/shared";
import type { Terrain } from "./terrain";

/**
 * Shared Terrain-Conformal Smooth-Normal Clipping Engine.
 *
 * Clips any 2D triangle against the exact `3 m × 3 m` terrain mesh cells and their SW->NE
 * diagonal (`fx >= fy` / `fx <= fy`, matching `Terrain.heightAt()` and `Terrain.buildGroundGroup()`).
 *
 * Every emitted sub-triangle is 100% coplanar with the single terrain triangle underneath it:
 * - Mathematically ZERO chord error / ZERO below-terrain triangles
 * - Mathematically ZERO T-junction spiderweb cracks
 * - Paired with smooth `terrain.normalAt()` vertex normals -> ZERO polygon facets or zig-zag shading!
 */

function clipPolyHalfPlane(poly: Vec2[], px: number, py: number, nx: number, ny: number): Vec2[] {
  const n = poly.length;
  if (n < 3) return [];
  const out: Vec2[] = [];
  let prev = poly[n - 1];
  let prevD = (prev[0] - px) * nx + (prev[1] - py) * ny;
  for (let i = 0; i < n; i++) {
    const curr = poly[i];
    const currD = (curr[0] - px) * nx + (curr[1] - py) * ny;
    if (currD >= -1e-6) {
      if (prevD < -1e-6) {
        const t = prevD / (prevD - currD);
        out.push([prev[0] + (curr[0] - prev[0]) * t, prev[1] + (curr[1] - prev[1]) * t]);
      }
      out.push(curr);
    } else if (prevD >= -1e-6) {
      const t = prevD / (prevD - currD);
      out.push([prev[0] + (curr[0] - prev[0]) * t, prev[1] + (curr[1] - prev[1]) * t]);
    }
    prev = curr;
    prevD = currD;
  }
  return out.length >= 3 ? out : [];
}

/**
 * Clip a 2D triangle `(a, b, c)` (in `(east, north)`) against the exact terrain grid triangles
 * and invoke `onTri(p0, p1, p2)` for every resulting coplanar sub-triangle (preserving winding).
 */
export function forEachConformalTri(
  a: Vec2,
  b: Vec2,
  c: Vec2,
  terrain: Terrain,
  onTri: (p0: Vec2, p1: Vec2, p2: Vec2) => void,
): void {
  if (terrain.isFlat) {
    onTri(a, b, c);
    return;
  }

  const { minE, minN } = terrain.meta;
  const { stepE, stepN, cols, rows } = terrain;
  const invStepE = 1 / stepE;
  const invStepN = 1 / stepN;

  const minX = Math.min(a[0], b[0], c[0]);
  const maxX = Math.max(a[0], b[0], c[0]);
  const minY = Math.min(a[1], b[1], c[1]);
  const maxY = Math.max(a[1], b[1], c[1]);

  // If triangle lies completely outside terrain heightmap bounds, emit directly (Terrain.heightAt clamps to edge)
  const c0Raw = Math.floor((minX - minE) * invStepE);
  const c1Raw = Math.floor((maxX - minE) * invStepE);
  const r0Raw = Math.floor((minY - minN) * invStepN);
  const r1Raw = Math.floor((maxY - minN) * invStepN);
  if (c1Raw < 0 || c0Raw > cols - 2 || r1Raw < 0 || r0Raw > rows - 2) {
    onTri(a, b, c);
    return;
  }

  const c0 = Math.max(0, c0Raw);
  const c1 = Math.min(cols - 2, c1Raw);
  const r0 = Math.max(0, r0Raw);
  const r1 = Math.min(rows - 2, r1Raw);

  // Fast O(1) path: entire triangle fits inside a single terrain cell AND on one side of its diagonal!
  if (c0 === c1 && r0 === r1 && c0Raw === c0 && c1Raw === c0 && r0Raw === r0 && r1Raw === r0) {
    const cx0 = minE + c0 * stepE;
    const cy0 = minN + r0 * stepN;
    const da = (a[0] - cx0) * stepN - (a[1] - cy0) * stepE;
    const db = (b[0] - cx0) * stepN - (b[1] - cy0) * stepE;
    const dc = (c[0] - cx0) * stepN - (c[1] - cy0) * stepE;
    if ((da >= -1e-6 && db >= -1e-6 && dc >= -1e-6) || (da <= 1e-6 && db <= 1e-6 && dc <= 1e-6)) {
      onTri(a, b, c);
      return;
    }
  }

  const tri: Vec2[] = [a, b, c];
  const fan = (poly: Vec2[]) => {
    const p0 = poly[0];
    for (let k = 1; k < poly.length - 1; k++) {
      onTri(p0, poly[k], poly[k + 1]);
    }
  };

  for (let r = r0; r <= r1; r++) {
    const cy0 = minN + r * stepN;
    const cy1 = cy0 + stepN;
    const rowClip =
      r === r0 && r === r1 && r0Raw === r0 && r1Raw === r1
        ? tri
        : clipPolyHalfPlane(clipPolyHalfPlane(tri, 0, cy0, 0, 1), 0, cy1, 0, -1);
    if (rowClip.length < 3) continue;

    for (let colIdx = c0; colIdx <= c1; colIdx++) {
      const cx0 = minE + colIdx * stepE;
      const cx1 = cx0 + stepE;
      const cellClip =
        colIdx === c0 && colIdx === c1 && c0Raw === c0 && c1Raw === c1
          ? rowClip
          : clipPolyHalfPlane(clipPolyHalfPlane(rowClip, cx0, 0, 1, 0), cx1, 0, -1, 0);
      if (cellClip.length < 3) continue;

      // Exact SW->NE diagonal split matching Terrain.heightAt(): (x - cx0)*stepN - (y - cy0)*stepE >= 0
      const lowerRight = clipPolyHalfPlane(cellClip, cx0, cy0, stepN, -stepE);
      if (lowerRight.length >= 3) fan(lowerRight);
      const upperLeft = clipPolyHalfPlane(cellClip, cx0, cy0, -stepN, stepE);
      if (upperLeft.length >= 3) fan(upperLeft);
    }
  }
}
