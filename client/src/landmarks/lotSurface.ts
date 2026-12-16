import * as THREE from "three";
import type { ParkingLot, Vec2 } from "@wc/shared";
import { forEachConformalTri } from "../conformal";
import type { Terrain } from "../terrain";

type Vertex = [number, number, number];
interface LotBatch {
  tri(a: Vertex, b: Vertex, c: Vertex, color: THREE.Color, u: Vec2, v: Vec2, w: Vec2): void;
}

// Clip the custom asphalt to the same triangles as the adjoining drives.
// Subdividing long edges and lifting their centroids left ridges in flat lots.
export function addLotSurface(batch: LotBatch, lot: ParkingLot, ground: Terrain, color: THREE.Color, tile = 8): void {
  const vertex = ([x, y]: Vec2): Vertex => [x, ground.heightAt(x, y) + ground.parkingLift, -y];
  const uv = ([x, y]: Vec2): Vec2 => [x / tile, y / tile];
  const rings = [lot.footprint, ...(lot.holes ?? [])];
  const points = rings.flat();
  const [outline, ...holes] = rings.map(r => r.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(outline, holes)) {
    forEachConformalTri(points[i], points[j], points[k], ground, (a, b, c) => {
      batch.tri(vertex(a), vertex(b), vertex(c), color, uv(a), uv(b), uv(c));
    });
  }
}
