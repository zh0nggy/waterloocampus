import * as THREE from "three";
import type { ParkingLot, WorldData } from "@wc/shared";
import { site } from "../a05Site";
import { A20_BUILDINGS } from "../a20Plans";
import { A20_LOT_IDS, A20_ROAD_LOTS, A20_ROWS, COURTS } from "../a20Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { liftWalls } from "./a07Kit";
import { buildA20Grounds } from "./a20Grounds";
import { buildA20Offices } from "./a20Offices";
import { a20Trees, buildA20Planting } from "./a20Planting";
import { drawMarkedBays } from "./aCoreShared";
import { buildEastParkingLots, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets } from "./eastShared";

interface A20Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** Columbia Lake, the ponds north of it, and the offices at the west end of Wes Graham Way. */
export function buildA20Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A20Result {
  const group = new THREE.Group(), b = makeEastBuckets(), obstacles: Obstacle[] = []; group.name = "columbia-lake-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => e < -780 && n > 40)), lots = parking.filter(l => A20_LOT_IDS.has(l.id)), trunks: [number, number][] = [];
  obstacles.push(...buildA20Offices(b, group, terrain));
  liftWalls(b);
  buildEastParkingLots(lots.filter(l => !A20_ROAD_LOTS.has(l.id)), b, pavement, terrain, near, 2000611, [], A20_LOT_IDS);
  drawMarkedBays(A20_ROWS, world, b, pavement, terrain);
  buildSurveyedTrees(a20Trees(world, pavement), b, pavement, terrain, near, [...lots, ...COURTS.map(({ ring }) => ({ footprint: ring.map(p => site(...p)) } as ParkingLot))], 200533, trunks, true);
  for (const [e, n] of trunks) obstacles.push({ footprint: [[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], maxY: terrain.heightAt(e, n) + 3 });
  obstacles.push(...buildA20Grounds(b, world, pavement, terrain));
  buildA20Planting(b, world, pavement, terrain, trunks);
  finalizeEastBuckets(b, group, "columbia-lake", maxAnisotropy);
  return { group, handledIds: new Set(A20_BUILDINGS), handledParkingIds: A20_LOT_IDS, obstacles };
}
