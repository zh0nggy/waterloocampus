import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { site } from "../a05Site";
import type { Obstacle } from "../collision";
import type { Terrain } from "../terrain";
import { color } from "./a05Shell";
import type { EastBuckets } from "./eastShared";

// Two roofs of solar panels over the double rows of the lot north of the Accelerator Centre, each in two sections. They lean
// to the south on pairs of steel arms that rise from the planted median.

/** Outlines in plot metres, with the middle of the median that carries the arms. */
export const ROOFS: { x0: number; x1: number; z0: number; z1: number; median: number }[] = [
  { x0: -157.8, x1: -119.7, z0: -983.4, z1: -967.6, median: -975.7 }, { x0: -119.3, x1: -97, z0: -983.4, z1: -967.6, median: -975.7 }, { x0: -157.9, x1: -119.8, z0: -942.8, z1: -926.8, median: -934.8 }, { x0: -119.4, x1: -97.1, z0: -942.8, z1: -926.8, median: -934.8 },
];
/** Height of the roof over the lot at its north and south edge. */
export const ROOF_NORTH = 5.6, ROOF_SOUTH = 3.7;
/** Places of the feet along a roof. */
export const feet = ({ x0, x1 }: { x0: number; x1: number }): number[] => { const n = Math.max(2, Math.round((x1 - x0) / 9)), step = (x1 - x0) / n; return Array.from({ length: n }, (_, i) => x0 + step * (i + 0.5)); };

export function buildSolar(b: EastBuckets, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], CELL = color(0x24344e), FRAME = color(0xc9ccd0), STEEL = color(0xd5d8d9), BACK = color(0x5a6370), FOOT = color(0xb9b4a8);
  for (const roof of ROOFS) {
    const { x0, x1, z0, z1, median } = roof, base = terrain.heightAt(...site((x0 + x1) / 2, median)) + terrain.parkingLift, top = (z: number) => base + ROOF_NORTH + (ROOF_SOUTH - ROOF_NORTH) * (z - z0) / (z1 - z0);
    const p = (x: number, z: number, dy = 0): [number, number, number] => { const [e, n] = site(x, z); return [e, top(z) + dy, -n]; };
    b.glass.quad(p(x0, z1), p(x1, z1), p(x1, z0), p(x0, z0), CELL, (x1 - x0) / 4, 4); b.trim.quad(p(x0, z0, -0.14), p(x1, z0, -0.14), p(x1, z1, -0.14), p(x0, z1, -0.14), BACK);
    for (const [[a, c], [d, e]] of [[[x0, z1], [x1, z1]], [[x1, z1], [x1, z0]], [[x1, z0], [x0, z0]], [[x0, z0], [x0, z1]]] as [Vec2, Vec2][]) b.trim.quad(p(a, c, -0.14), p(d, e, -0.14), p(d, e, 0.02), p(a, c, 0.02), FRAME);
    // Joints between the panels
    for (let i = 1, n = Math.round((x1 - x0) / 1.05); i < n; i++) { const x = x0 + (x1 - x0) * i / n; b.trim.quad(p(x - 0.02, z1, 0.015), p(x + 0.02, z1, 0.015), p(x + 0.02, z0, 0.015), p(x - 0.02, z0, 0.015), FRAME); }
    for (let i = 1; i < 9; i++) { const z = z0 + (z1 - z0) * i / 9; b.trim.quad(p(x0, z + 0.025, 0.015), p(x1, z + 0.025, 0.015), p(x1, z - 0.025, 0.015), p(x0, z - 0.025, 0.015), FRAME); }
    // Purlins under the panels, and the pairs of arms
    const bar = (u: THREE.Vector3, v: THREE.Vector3, w: number) => { const along = v.clone().sub(u), l = along.length(); along.normalize(); const side = new THREE.Vector3().crossVectors(along, Math.abs(along.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(w), up = new THREE.Vector3().crossVectors(side, along).normalize().multiplyScalar(w);
      const c = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, t]) => side.clone().multiplyScalar(s).add(up.clone().multiplyScalar(t))), at = (o: THREE.Vector3, d: THREE.Vector3): [number, number, number] => { const q = o.clone().add(d); return [q.x, q.y, q.z]; };
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.trim.quad(at(u, c[j]), at(u, c[i]), at(v, c[i]), at(v, c[j]), STEEL, 1, l / 4); } };
    const at = (x: number, z: number, dy: number) => new THREE.Vector3(...p(x, z, dy));
    for (const z of [z0 + 1.6, median - 3, median + 3, z1 - 1.6]) bar(at(x0 + 0.1, z, -0.28), at(x1 - 0.1, z, -0.28), 0.09);
    for (const x of feet(roof)) {
      const [e, n] = site(x, median), y = terrain.heightAt(e, n), foot = new THREE.Vector3(e, y + 0.75, -n);
      b.panel.prism(e, n, y - 0.4, y + 0.8, 0.42, 0.42, 12, FOOT, true); obstacles.push({ footprint: [[e - 0.4, n - 0.4], [e + 0.4, n - 0.4], [e + 0.4, n + 0.4], [e - 0.4, n + 0.4]], maxY: y + 3 });
      bar(foot, at(x, z0 + 1.6, -0.42), 0.13); bar(foot, at(x, z1 - 1.6, -0.42), 0.13); bar(at(x, z0 + 0.5, -0.42), at(x, z1 - 0.5, -0.42), 0.11);
    }
  }
  return obstacles;
}
