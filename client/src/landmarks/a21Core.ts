import * as THREE from "three";
import type { ParkingLot, WorldData } from "@wc/shared";
import { site } from "../a05Site";
import { A21_BUILDINGS } from "../a21Plans";
import { A21_GRAVEL_LOTS, A21_LOT_IDS, A21_ROWS, COURTS } from "../a21Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { liftWalls } from "./a07Kit";
import { buildBrubacher, buildGarden, buildOldShed, buildShed } from "./a21Brubacher";
import { buildFieldHouse } from "./a21FieldHouse";
import { buildA21Grounds } from "./a21Grounds";
import { buildIcefield } from "./a21Icefield";
import { Court } from "./a21Kit";
import { buildA21Planting, surveyedTrees } from "./a21Planting";
import { buildStadium } from "./a21Stadium";
import { buildYard } from "./a21Yard";
import { drawMarkedBays } from "./aCoreShared";
import { buildEastParkingLots, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets } from "./eastShared";

interface A21Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** Columbia Icefield, the Field House with Warrior Field, the sports fields and Brubacher House. */
export function buildA21Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A21Result {
  const group = new THREE.Group(), b = makeEastBuckets(), obstacles: Obstacle[] = [];
  group.name = "icefield-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => e > -880 && e < -250 && n > 200 && n < 660)), paved = parking.filter(l => A21_LOT_IDS.has(l.id) && !A21_GRAVEL_LOTS.has(l.id));
  const main = new Court(b, group, terrain, "main"), house = new Court(b, group, terrain, "brh"), shed = new Court(b, group, terrain, "shed");
  buildIcefield(main); buildFieldHouse(main); buildShed(shed); buildOldShed(main); obstacles.push(...buildBrubacher(house));
  liftWalls(b);
  obstacles.push(...buildStadium(main), ...buildGarden(main, (x, z) => terrain.heightAt(...site(x, z)) - main.floor), ...buildYard(main));
  buildEastParkingLots(paved, b, pavement, terrain, near, 2100421, [], A21_LOT_IDS);
  drawMarkedBays(A21_ROWS, world, b, pavement, terrain);
  const trunks: [number, number][] = [];
  buildSurveyedTrees(surveyedTrees(), b, pavement, terrain, near, [...COURTS.map(({ ring }) => ({ footprint: ring.map(p => site(...p)) } as ParkingLot)), ...parking.filter(l => A21_LOT_IDS.has(l.id))], 210533, trunks, true);
  for (const [e, n] of trunks) obstacles.push({ footprint: [[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], maxY: terrain.heightAt(e, n) + 3 });
  obstacles.push(...buildA21Grounds(b, pavement, terrain)); buildA21Planting(b, pavement, terrain, trunks);
  finalizeEastBuckets(b, group, "icefield", maxAnisotropy);
  return { group, handledIds: new Set(A21_BUILDINGS), handledParkingIds: A21_LOT_IDS, obstacles };
}
