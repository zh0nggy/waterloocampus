import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import { A11_BUILDINGS, A11_SOUTH } from "../a11Plans";
import { A11_LOT_IDS, A11_ROAD_LOTS, A11_ROWS, inA11 } from "../a11Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { liftWalls } from "./a07Kit";
import { A11Builder, buildA11Buildings } from "./a11Buildings";
import { A11_FIELDS, A11_TREES, DOG_RUN, buildA11Grounds } from "./a11Grounds";
import { drawMarkedBays } from "./aCoreShared";
import { buildDistrictGrass, buildEastParkingLots, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets } from "./eastShared";

interface A11Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** Westmount and Father David Bauer, from University to the south edge of the map. */
export function buildA11Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A11Result {
  const group = new THREE.Group(), b = makeEastBuckets(), kit = new A11Builder(b, group, terrain);
  group.name = "westmount-bauer-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => e > 60 && e < 520 && n < -460));
  const lots = parking.filter(l => A11_LOT_IDS.has(l.id));
  buildA11Buildings(kit);
  // Walls take a lighter tone here, before anything that keeps its own colour is added.
  liftWalls(b);
  const obstacles = buildA11Grounds(b, pavement, terrain);
  buildEastParkingLots(lots.filter(l => !A11_ROAD_LOTS.has(l.id)), b, pavement, terrain, near, 1100411, [], A11_LOT_IDS);
  drawMarkedBays(A11_ROWS, world, b, pavement, terrain);
  buildSurveyedTrees(A11_TREES.filter(t => t.n > -A11_SOUTH + 1.5), b, pavement, terrain, near, lots, 110533);
  kit.finish();
  finalizeEastBuckets(b, group, "westmount-bauer", maxAnisotropy);

  // The two fields are mown short
  const mown = (e: number, n: number) => [...A11_FIELDS, [...DOG_RUN].reverse(), DOG_RUN].some(ring => ring.every((p, i) => { const q: Vec2 = ring[(i + 1) % 4]; return (q[0] - p[0]) * (n - p[1]) - (q[1] - p[1]) * (e - p[0]) < 0; }));
  const wet = (world.waterways ?? []).filter(w => !w.tunnel).flatMap(({ points }) => points.slice(1).map((q, i) => [points[i], q]));
  const inWater = (e: number, n: number) => wet.some(([p, q]) => { const u = q[0] - p[0], v = q[1] - p[1], t = Math.max(0, Math.min(1, ((e - p[0]) * u + (n - p[1]) * v) / (u * u + v * v || 1))); return (p[0] + t * u - e) ** 2 + (p[1] + t * v - n) ** 2 < 24; });
  const grass = buildDistrictGrass("westmount-bauer-lawn-grass", 72, 496, -A11_SOUTH, -478, 1.45, 1100533, world, near, parking, pavement, terrain, (e, n) => !inA11(e, n) || mown(e, n) || inWater(e, n));
  if (grass) group.add(grass);
  return { group, handledIds: A11_BUILDINGS, handledParkingIds: A11_LOT_IDS, obstacles };
}
