import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import { clearBays, drawBays, type BayRow } from "../a02Lots";
import { site, toSite } from "../a05Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, pointInRing, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { color } from "./a05Shell";
import {
  addCar,
  addDrapedStripe,
  addFlatCap,
  addRingWalls,
  addTree,
  buildSurveyedTrees,
  type Accum,
  type EastBuckets,
  type SurveyedTree,
  type TreeKind,
} from "./eastShared";
import { RING_ROAD_CORE_SAT_TREES } from "./ringRoadCoreTrees";

export const LOT_CARS = [0xd8dce0, 0x3a424c, 0x9c2e2e, 0x6b747e, 0xf0efe9, 0x2c4b6e, 0x22252b, 0xb8b2a6].map(color);
export const LOT_WHITE = color(0xeeeadd);
export const LOT_BLUE = color(0x2f66b0);
const TREE_KINDS = ["pine", "spruce", "columnar", "broad", "young"] as const;

export const boxRing = ([a, b, c, d]: [number, number, number, number]): Vec2[] => [[a, d], [c, d], [c, b], [a, b]];

/** A straight square bar between two points in world space. */
export function beam(b: EastBuckets, p: [number, number, number], q: [number, number, number], size: number, col: THREE.Color): void {
  const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
  const s = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(size / 2);
  const t = new THREE.Vector3().crossVectors(s, d).normalize().multiplyScalar(size / 2);
  const at = (o: [number, number, number], i: number, j: number): [number, number, number] => [o[0] + s.x * i + t.x * j, o[1] + s.y * i + t.y * j, o[2] + s.z * i + t.z * j];
  for (const [i, j, k, l] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) b.trim.quad(at(p, k, l), at(p, i, j), at(q, i, j), at(q, k, l), col);
}

export const turned = (e: number, n: number, w: number, d: number, yaw: number): Vec2[] =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [e + Math.cos(yaw) * i * w / 2 - Math.sin(yaw) * j * d / 2, n + Math.sin(yaw) * i * w / 2 + Math.cos(yaw) * j * d / 2]);

/** Draw parking bay stripes and deterministic parked cars for a surveyed area's `BayRow[]`. */
export function drawMarkedBays(
  rows: BayRow[],
  world: WorldData,
  b: EastBuckets,
  pavement: PavementIndex,
  terrain: Terrain,
): void {
  drawBays(
    clearBays(rows, pavement, world.buildings),
    (p, q, half, accessible) =>
      addDrapedStripe(b.paint, ...p, ...q, half, terrain, terrain.parkingLift + (accessible ? 0.012 : 0.014), accessible ? LOT_BLUE : LOT_WHITE, 3),
    ([e, n], heading, seed) => addCar(b.car, e, n, terrain.heightAt(e, n) + terrain.parkingLift + 0.005, heading, LOT_CARS[(seed * 3) % 8]),
  );
}

/** Place satellite-surveyed + area-planted trees and register 0.36 m trunk collision boxes for A13–A16. */
export function addCoreTrees(
  b: EastBuckets,
  pavement: PavementIndex,
  terrain: Terrain,
  near: Building[],
  lots: ParkingLot[],
  obstacles: Obstacle[],
  plantedPlot: [number, number, TreeKind, number][],
  onCourt: (x: number, z: number) => boolean,
  wildKeep: (e: number, n: number, paved: (e: number, n: number, reach: number) => boolean, planted: [number, number, TreeKind, number][]) => boolean,
  wildSeed: number,
  plantedSeed: number,
  plantedReach: number,
  skipMinHeightBuilding = false,
): void {
  const paved = (e: number, n: number, reach: number) => {
    const [x, z] = toSite(e, n);
    return pavement.inPathMask(e, n, MASK_ALL_PATHS, reach) || onCourt(x, z) || [[reach, 0], [-reach, 0], [0, reach], [0, -reach]].some(([u, v]) => onCourt(x + u, z + v));
  };
  const planted = plantedPlot.map(([x, z, kind, h]) => [...site(x, z), kind, h] as [number, number, TreeKind, number]);
  const wild: SurveyedTree[] = RING_ROAD_CORE_SAT_TREES
    .filter(([e, n]) => wildKeep(e, n, paved, planted))
    .map(([e, n, k, h]) => ({ e, n, kind: TREE_KINDS[k] ?? "broad", h, note: "satellite" }));
  const trunks: Vec2[] = [];
  buildSurveyedTrees(wild, b, pavement, terrain, near, lots, wildSeed, trunks);
  planted.forEach(([e, n, kind, h], i) => {
    if (paved(e, n, plantedReach) || lots.some(l => pointInRing(e, n, l.footprint)) || near.some(q => (!skipMinHeightBuilding || !q.minHeight) && pointInRing(e, n, q.footprint))) return;
    addTree(b, e, n, terrain.heightAt(e, n), kind, h, plantedSeed + i * 37);
    trunks.push([e, n]);
  });
  for (const [e, n] of trunks) obstacles.push({ footprint: [[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], maxY: terrain.heightAt(e, n) + 3 });
}

/** Shared site-frame helpers (`ground`, `ring`, `strip`, `wall`) for A13–A16 grounds builders. */
export function makeGroundsCtx(
  b: EastBuckets,
  pavement: PavementIndex,
  terrain: Terrain,
  onPaved: (x: number, z: number) => boolean,
  defaultCol: THREE.Color,
  elevatedMinY = false,
) {
  const obstacles: Obstacle[] = [];
  const ground = (x: number, z: number) => {
    const p = site(x, z);
    return terrain.heightAt(...p) + (pavement.inPathMask(...p, MASK_ALL_PATHS, 0) || onPaved(x, z) ? terrain.parkingLift : 0);
  };
  const ring = (...p: Vec2[]): Vec2[] => p.map(q => site(...q));
  const strip = (p: Vec2, q: Vec2, half: number): Vec2[] => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const d: Vec2 = [-(q[1] - p[1]) / len * half, (q[0] - p[0]) / len * half];
    return ring([p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]);
  };
  const wall = (p: Vec2, q: Vec2, half: number, y0: number, y1: number, col = defaultCol, solid = true, acc: Accum = b.panel) => {
    const r = strip(p, q, half);
    addRingWalls(acc, r, y0, y1, col);
    addFlatCap(acc, r, y1, col);
    if (solid) obstacles.push({ footprint: r, maxY: y1, ...(elevatedMinY && y0 > ground(...p) + 1.8 ? { minY: y0 } : {}) });
  };
  return { obstacles, ground, ring, strip, wall };
}
