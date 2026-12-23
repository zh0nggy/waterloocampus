import type { Vec2 } from "@wc/shared";
import type { Terrain } from "./terrain";

/**
 * Shared Terrain-Conformal Smooth-Normal Clipping Engine.
 *
 * Clips any 2D triangle against the terrain mesh cells, including refined verges, and their SW->NE
 * diagonal (`fx >= fy` / `fx <= fy`, matching `Terrain.heightAt()` and `Terrain.buildGroundGroup()`).
 *
 * Every emitted sub-triangle is 100% coplanar with the single terrain triangle underneath it:
 * - Mathematically ZERO chord error / ZERO below-terrain triangles
 * - Mathematically ZERO T-junction spiderweb cracks
 * - Paired with smooth `terrain.normalAt()` vertex normals -> ZERO polygon facets or zig-zag shading!
 *
 * Uses pre-allocated depth-indexed Float64Array ping-pong buffers and specialized axis-aligned
 * half-plane clippers (zero heap allocations per clip).
 */

const MAX_CLIP_VERTS = 16;
const MAX_DEPTH = 4;

interface DepthBuffers {
  tri: Float64Array;
  rowTmp: Float64Array;
  rowOut: Float64Array;
  cellTmp: Float64Array;
  cellOut: Float64Array;
  halfOut: Float64Array;
}

const DEPTH_BUFS: DepthBuffers[] = Array.from({ length: MAX_DEPTH }, () => ({
  tri: new Float64Array(MAX_CLIP_VERTS * 2),
  rowTmp: new Float64Array(MAX_CLIP_VERTS * 2),
  rowOut: new Float64Array(MAX_CLIP_VERTS * 2),
  cellTmp: new Float64Array(MAX_CLIP_VERTS * 2),
  cellOut: new Float64Array(MAX_CLIP_VERTS * 2),
  halfOut: new Float64Array(MAX_CLIP_VERTS * 2),
}));

/** Clip polygon to y >= cy0. */
function clipMinY(src: Float64Array, n: number, dst: Float64Array, cy0: number): number {
  let outN = 0;
  let prevX = src[(n - 1) * 2], prevY = src[(n - 1) * 2 + 1];
  let prevD = prevY - cy0;
  for (let i = 0; i < n; i++) {
    const currX = src[i * 2], currY = src[i * 2 + 1];
    const currD = currY - cy0;
    if (currD >= -1e-6) {
      if (prevD < -1e-6) {
        const t = prevD / (prevD - currD);
        dst[outN * 2] = prevX + (currX - prevX) * t;
        dst[outN * 2 + 1] = prevY + (currY - prevY) * t;
        outN++;
      }
      dst[outN * 2] = currX;
      dst[outN * 2 + 1] = currY;
      outN++;
    } else if (prevD >= -1e-6) {
      const t = prevD / (prevD - currD);
      dst[outN * 2] = prevX + (currX - prevX) * t;
      dst[outN * 2 + 1] = prevY + (currY - prevY) * t;
      outN++;
    }
    prevX = currX; prevY = currY; prevD = currD;
  }
  return outN >= 3 ? outN : 0;
}

/** Clip polygon to y <= cy1. */
function clipMaxY(src: Float64Array, n: number, dst: Float64Array, cy1: number): number {
  let outN = 0;
  let prevX = src[(n - 1) * 2], prevY = src[(n - 1) * 2 + 1];
  let prevD = cy1 - prevY;
  for (let i = 0; i < n; i++) {
    const currX = src[i * 2], currY = src[i * 2 + 1];
    const currD = cy1 - currY;
    if (currD >= -1e-6) {
      if (prevD < -1e-6) {
        const t = prevD / (prevD - currD);
        dst[outN * 2] = prevX + (currX - prevX) * t;
        dst[outN * 2 + 1] = prevY + (currY - prevY) * t;
        outN++;
      }
      dst[outN * 2] = currX;
      dst[outN * 2 + 1] = currY;
      outN++;
    } else if (prevD >= -1e-6) {
      const t = prevD / (prevD - currD);
      dst[outN * 2] = prevX + (currX - prevX) * t;
      dst[outN * 2 + 1] = prevY + (currY - prevY) * t;
      outN++;
    }
    prevX = currX; prevY = currY; prevD = currD;
  }
  return outN >= 3 ? outN : 0;
}

/** Clip polygon to x >= cx0. */
function clipMinX(src: Float64Array, n: number, dst: Float64Array, cx0: number): number {
  let outN = 0;
  let prevX = src[(n - 1) * 2], prevY = src[(n - 1) * 2 + 1];
  let prevD = prevX - cx0;
  for (let i = 0; i < n; i++) {
    const currX = src[i * 2], currY = src[i * 2 + 1];
    const currD = currX - cx0;
    if (currD >= -1e-6) {
      if (prevD < -1e-6) {
        const t = prevD / (prevD - currD);
        dst[outN * 2] = prevX + (currX - prevX) * t;
        dst[outN * 2 + 1] = prevY + (currY - prevY) * t;
        outN++;
      }
      dst[outN * 2] = currX;
      dst[outN * 2 + 1] = currY;
      outN++;
    } else if (prevD >= -1e-6) {
      const t = prevD / (prevD - currD);
      dst[outN * 2] = prevX + (currX - prevX) * t;
      dst[outN * 2 + 1] = prevY + (currY - prevY) * t;
      outN++;
    }
    prevX = currX; prevY = currY; prevD = currD;
  }
  return outN >= 3 ? outN : 0;
}

/** Clip polygon to x <= cx1. */
function clipMaxX(src: Float64Array, n: number, dst: Float64Array, cx1: number): number {
  let outN = 0;
  let prevX = src[(n - 1) * 2], prevY = src[(n - 1) * 2 + 1];
  let prevD = cx1 - prevX;
  for (let i = 0; i < n; i++) {
    const currX = src[i * 2], currY = src[i * 2 + 1];
    const currD = cx1 - currX;
    if (currD >= -1e-6) {
      if (prevD < -1e-6) {
        const t = prevD / (prevD - currD);
        dst[outN * 2] = prevX + (currX - prevX) * t;
        dst[outN * 2 + 1] = prevY + (currY - prevY) * t;
        outN++;
      }
      dst[outN * 2] = currX;
      dst[outN * 2 + 1] = currY;
      outN++;
    } else if (prevD >= -1e-6) {
      const t = prevD / (prevD - currD);
      dst[outN * 2] = prevX + (currX - prevX) * t;
      dst[outN * 2 + 1] = prevY + (currY - prevY) * t;
      outN++;
    }
    prevX = currX; prevY = currY; prevD = currD;
  }
  return outN >= 3 ? outN : 0;
}

function clipDiagonal(
  src: Float64Array,
  n: number,
  dst: Float64Array,
  px: number,
  py: number,
  nx: number,
  ny: number,
): number {
  let outN = 0;
  let prevX = src[(n - 1) * 2], prevY = src[(n - 1) * 2 + 1];
  let prevD = (prevX - px) * nx + (prevY - py) * ny;
  for (let i = 0; i < n; i++) {
    const currX = src[i * 2], currY = src[i * 2 + 1];
    const currD = (currX - px) * nx + (currY - py) * ny;
    if (currD >= -1e-6) {
      if (prevD < -1e-6) {
        const t = prevD / (prevD - currD);
        dst[outN * 2] = prevX + (currX - prevX) * t;
        dst[outN * 2 + 1] = prevY + (currY - prevY) * t;
        outN++;
      }
      dst[outN * 2] = currX;
      dst[outN * 2 + 1] = currY;
      outN++;
    } else if (prevD >= -1e-6) {
      const t = prevD / (prevD - currD);
      dst[outN * 2] = prevX + (currX - prevX) * t;
      dst[outN * 2 + 1] = prevY + (currY - prevY) * t;
      outN++;
    }
    prevX = currX; prevY = currY; prevD = currD;
  }
  return outN >= 3 ? outN : 0;
}

export type ConformalPolyCallback = (
  poly: Float64Array,
  n: number,
  leaf: Terrain,
  col: number,
  row: number,
  isLowerRight: boolean,
) => void;

export type ConformalLeafCallback = (
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  leaf: Terrain,
  col: number,
  row: number,
  isLowerRight: boolean,
) => void;

function clipPolyDepth(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  terrain: Terrain,
  depth: number,
  onPoly: ConformalPolyCallback,
): void {
  const bufs = DEPTH_BUFS[depth];
  const tri = bufs.tri;

  if (terrain.isFlat) {
    tri[0] = ax; tri[1] = ay; tri[2] = bx; tri[3] = by; tri[4] = cx; tri[5] = cy;
    onPoly(tri, 3, terrain, -1, -1, true);
    return;
  }

  const { minE, minN } = terrain.meta;
  const { stepE, stepN, invStepE, invStepN, cols, rows } = terrain;
  const rGrid = terrain.refinedGrid;

  const minX = ax < bx ? (ax < cx ? ax : cx) : (bx < cx ? bx : cx);
  const maxX = ax > bx ? (ax > cx ? ax : cx) : (bx > cx ? bx : cx);
  const minY = ay < by ? (ay < cy ? ay : cy) : (by < cy ? by : cy);
  const maxY = ay > by ? (ay > cy ? ay : cy) : (by > cy ? by : cy);

  // heightAt clamps each coordinate separately. Include one strip beyond each
  // map edge so an overhanging road still follows grid breaks along the edge.
  const c0Raw = Math.floor((minX - minE) * invStepE);
  const c1Raw = Math.floor((maxX - minE) * invStepE);
  const r0Raw = Math.floor((minY - minN) * invStepN);
  const r1Raw = Math.floor((maxY - minN) * invStepN);
  const c0 = Math.min(cols - 1, Math.max(-1, c0Raw));
  const c1 = Math.max(-1, Math.min(cols - 1, c1Raw));
  const r0 = Math.min(rows - 1, Math.max(-1, r0Raw));
  const r1 = Math.max(-1, Math.min(rows - 1, r1Raw));

  // Fast O(1) path: entire triangle fits inside a single terrain cell AND on one side of its diagonal!
  if (
    c0 >= 0 && c0 < cols - 1 && r0 >= 0 && r0 < rows - 1 &&
    c0 === c1 && r0 === r1 &&
    c0Raw === c0 && c1Raw === c0 && r0Raw === r0 && r1Raw === r0
  ) {
    const patch = rGrid !== null ? rGrid[r0 * cols + c0] : terrain.refinedCells.get(r0 * cols + c0);
    if (patch !== undefined) {
      clipPolyDepth(ax, ay, bx, by, cx, cy, patch, depth + 1, onPoly);
      return;
    }
    const cx0 = minE + c0 * stepE;
    const cy0 = minN + r0 * stepN;
    const da = (ax - cx0) * stepN - (ay - cy0) * stepE;
    const db = (bx - cx0) * stepN - (by - cy0) * stepE;
    const dc = (cx - cx0) * stepN - (cy - cy0) * stepE;
    if (da >= -1e-6 && db >= -1e-6 && dc >= -1e-6) {
      tri[0] = ax; tri[1] = ay; tri[2] = bx; tri[3] = by; tri[4] = cx; tri[5] = cy;
      onPoly(tri, 3, terrain, c0, r0, true);
      return;
    }
    if (da <= 1e-6 && db <= 1e-6 && dc <= 1e-6) {
      tri[0] = ax; tri[1] = ay; tri[2] = bx; tri[3] = by; tri[4] = cx; tri[5] = cy;
      onPoly(tri, 3, terrain, c0, r0, false);
      return;
    }
  }

  tri[0] = ax; tri[1] = ay;
  tri[2] = bx; tri[3] = by;
  tri[4] = cx; tri[5] = cy;

  for (let r = r0; r <= r1; r++) {
    let rowBuf: Float64Array;
    let rowN: number;
    if (r === r0 && r === r1 && r0Raw === r0 && r1Raw === r1) {
      rowBuf = tri;
      rowN = 3;
    } else {
      const cy0 = r < 0 ? minY : minN + r * stepN;
      const cy1 = r >= rows - 1 ? maxY : minN + (r + 1) * stepN;
      const n1 = clipMinY(tri, 3, bufs.rowTmp, cy0);
      if (n1 < 3) continue;
      rowN = clipMaxY(bufs.rowTmp, n1, bufs.rowOut, cy1);
      if (rowN < 3) continue;
      rowBuf = bufs.rowOut;
    }

    for (let colIdx = c0; colIdx <= c1; colIdx++) {
      let cellBuf: Float64Array;
      let cellN: number;
      if (colIdx === c0 && colIdx === c1 && c0Raw === c0 && c1Raw === c1) {
        cellBuf = rowBuf;
        cellN = rowN;
      } else {
        const cx0 = colIdx < 0 ? minX : minE + colIdx * stepE;
        const cx1 = colIdx >= cols - 1 ? maxX : minE + (colIdx + 1) * stepE;
        const n1 = clipMinX(rowBuf, rowN, bufs.cellTmp, cx0);
        if (n1 < 3) continue;
        cellN = clipMaxX(bufs.cellTmp, n1, bufs.cellOut, cx1);
        if (cellN < 3) continue;
        cellBuf = bufs.cellOut;
      }

      if (r < 0 || r >= rows - 1 || colIdx < 0 || colIdx >= cols - 1) {
        onPoly(cellBuf, cellN, terrain, -1, -1, true);
        continue;
      }

      const patch = rGrid !== null ? rGrid[r * cols + colIdx] : terrain.refinedCells.get(r * cols + colIdx);
      if (patch !== undefined) {
        const px0 = cellBuf[0], py0 = cellBuf[1];
        for (let k = 1; k + 1 < cellN; k++) {
          clipPolyDepth(
            px0, py0,
            cellBuf[k * 2], cellBuf[k * 2 + 1],
            cellBuf[(k + 1) * 2], cellBuf[(k + 1) * 2 + 1],
            patch, depth + 1, onPoly,
          );
        }
        continue;
      }

      const cx0 = minE + colIdx * stepE;
      const cy0 = minN + r * stepN;
      // Fast check: if all cellBuf vertices lie on one side of the diagonal, skip both diagonal clips!
      let allLR = true, allUL = true;
      for (let i = 0; i < cellN; i++) {
        const d = (cellBuf[i * 2] - cx0) * stepN - (cellBuf[i * 2 + 1] - cy0) * stepE;
        if (d < -1e-6) allLR = false;
        if (d > 1e-6) allUL = false;
      }
      if (allLR) {
        onPoly(cellBuf, cellN, terrain, colIdx, r, true);
      } else if (allUL) {
        onPoly(cellBuf, cellN, terrain, colIdx, r, false);
      } else {
        const lrN = clipDiagonal(cellBuf, cellN, bufs.halfOut, cx0, cy0, stepN, -stepE);
        if (lrN >= 3) onPoly(bufs.halfOut, lrN, terrain, colIdx, r, true);
        const ulN = clipDiagonal(cellBuf, cellN, bufs.halfOut, cx0, cy0, -stepN, stepE);
        if (ulN >= 3) onPoly(bufs.halfOut, ulN, terrain, colIdx, r, false);
      }
    }
  }
}

/**
 * Zero-allocation terrain-conformal clipper passing each leaf convex sub-polygon (3..8 vertices)
 * along with its owning leaf `Terrain` triangle `(col, row, isLowerRight)`, so callers can compute
 * per-vertex heights & smooth normals ONCE per polygon vertex before fanning into triangles.
 */
export function forEachConformalPolyLeaf(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  terrain: Terrain,
  onPoly: ConformalPolyCallback,
): void {
  clipPolyDepth(ax, ay, bx, by, cx, cy, terrain, 0, onPoly);
}

/**
 * Zero-allocation terrain-conformal clipper passing each leaf coplanar sub-triangle along with
 * its exact owning leaf `Terrain` cell `(col, row, isLowerRight)`.
 */
export function forEachConformalTriLeaf(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  terrain: Terrain,
  onTri: ConformalLeafCallback,
): void {
  clipPolyDepth(ax, ay, bx, by, cx, cy, terrain, 0, (poly, n, leaf, col, row, isLowerRight) => {
    const x0 = poly[0], y0 = poly[1];
    for (let k = 1; k < n - 1; k++) {
      onTri(x0, y0, poly[k * 2], poly[k * 2 + 1], poly[(k + 1) * 2], poly[(k + 1) * 2 + 1], leaf, col, row, isLowerRight);
    }
  });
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
  const p0: Vec2 = [0, 0];
  const p1: Vec2 = [0, 0];
  const p2: Vec2 = [0, 0];
  clipPolyDepth(a[0], a[1], b[0], b[1], c[0], c[1], terrain, 0, (poly, n) => {
    p0[0] = poly[0]; p0[1] = poly[1];
    for (let k = 1; k < n - 1; k++) {
      p1[0] = poly[k * 2]; p1[1] = poly[k * 2 + 1];
      p2[0] = poly[(k + 1) * 2]; p2[1] = poly[(k + 1) * 2 + 1];
      onTri(p0, p1, p2);
    }
  });
}
