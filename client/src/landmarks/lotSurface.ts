import * as THREE from "three";
import type { ParkingLot, Vec2 } from "@wc/shared";
import { forEachConformalTriLeaf } from "../conformal";
import type { Terrain } from "../terrain";

type Vertex = [number, number, number];
interface LotBatch {
  tri(a: Vertex, b: Vertex, c: Vertex, color: THREE.Color, u: Vec2, v: Vec2, w: Vec2): void;
  triXYZ?(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    r: number, g: number, b: number,
    ua0: number, ua1: number, ub0: number, ub1: number, uc0: number, uc1: number,
  ): void;
}

// Clip the custom asphalt to the same triangles as the adjoining drives.
// Subdividing long edges and lifting their centroids left ridges in flat lots.
export function addLotSurface(batch: LotBatch, lot: ParkingLot, ground: Terrain, color: THREE.Color, tile = 8): void {
  const rings = [lot.footprint, ...(lot.holes ?? [])];
  const points = rings.flat();
  const [outline, ...holes] = rings.map(r => r.map(([x, y]) => new THREE.Vector2(x, y)));
  const lift = ground.parkingLift;
  const invTile = 1 / tile;
  const cr = color.r, cg = color.g, cb = color.b;
  const fastTri = batch.triXYZ ? batch.triXYZ.bind(batch) : null;
  const faces = THREE.ShapeUtils.triangulateShape(outline, holes);
  for (let fi = 0; fi < faces.length; fi++) {
    const [i, j, k] = faces[fi];
    const pi = points[i], pj = points[j], pk = points[k];
    forEachConformalTriLeaf(pi[0], pi[1], pj[0], pj[1], pk[0], pk[1], ground, (x0, y0, x1, y1, x2, y2, leaf, colIdx, rowIdx, isLowerRight) => {
      let h0: number, h1: number, h2: number;
      if (colIdx >= 0) {
        const m = leaf.meta, invE = leaf.invStepE, invN = leaf.invStepN, lCols = leaf.cols;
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
          h0 = h00 + u0 * d10 + v0 * d11_10 + lift;
          h1 = h00 + u1 * d10 + v1 * d11_10 + lift;
          h2 = h00 + u2 * d10 + v2 * d11_10 + lift;
        } else {
          const d11_01 = h11 - h01, d01 = h01 - h00;
          h0 = h00 + u0 * d11_01 + v0 * d01 + lift;
          h1 = h00 + u1 * d11_01 + v1 * d01 + lift;
          h2 = h00 + u2 * d11_01 + v2 * d01 + lift;
        }
      } else {
        h0 = ground.heightAt(x0, y0) + lift;
        h1 = ground.heightAt(x1, y1) + lift;
        h2 = ground.heightAt(x2, y2) + lift;
      }
      if (fastTri) {
        fastTri(
          x0, h0, -y0, x1, h1, -y1, x2, h2, -y2,
          cr, cg, cb,
          x0 * invTile, y0 * invTile, x1 * invTile, y1 * invTile, x2 * invTile, y2 * invTile,
        );
      } else {
        batch.tri(
          [x0, h0, -y0], [x1, h1, -y1], [x2, h2, -y2], color,
          [x0 * invTile, y0 * invTile], [x1 * invTile, y1 * invTile], [x2 * invTile, y2 * invTile],
        );
      }
    });
  }
}
