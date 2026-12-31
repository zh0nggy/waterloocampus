import * as THREE from "three";
import type { ParkingLot, WorldData } from "@wc/shared";
import { site } from "../a05Site";
import { A22_BUILDINGS, INNO_DATUM, VALLEY } from "../a22Plans";
import { A22_LOT_IDS, A22_ROAD_LOTS, A22_ROWS, COURTS } from "../a22Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { liftWalls } from "./a07Kit";
import { buildBrightStarts } from "./a22BrightStarts";
import { buildA22Grounds } from "./a22Grounds";
import { buildInnoTech } from "./a22InnoTech";
import { Valley } from "./a22Kit";
import { buildOptometry } from "./a22Optometry";
import { buildA22Planting, surveyedTrees } from "./a22Planting";
import { drawMarkedBays } from "./aCoreShared";
import { buildEastParkingLots, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets } from "./eastShared";

interface A22Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** School of Optometry with the Eye Institute, Bright Starts, innoTECH and Lot X. */
export function buildA22Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A22Result {
  const group = new THREE.Group(), b = makeEastBuckets(), obstacles: Obstacle[] = [];
  group.name = "optometry-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => e > -500 && e < 40 && n > 440 && n < 960)), lots = parking.filter(l => A22_LOT_IDS.has(l.id));
  const [school, bright, inno] = [VALLEY, VALLEY, INNO_DATUM].map(datum => new Valley(b, group, terrain, datum));
  buildOptometry(school); buildBrightStarts(bright); buildInnoTech(inno);
  for (const m of [school, bright, inno]) {
    obstacles.push(...m.posts);
    for (const [a, c, d, e, top] of m.solids) obstacles.push({ footprint: [m.at(a, c), m.at(d, c), m.at(d, e), m.at(a, e)], maxY: m.floor + top });
  }
  liftWalls(b);
  buildEastParkingLots(lots.filter(l => !A22_ROAD_LOTS.has(l.id)), b, pavement, terrain, near, 2200611, [], A22_LOT_IDS);
  drawMarkedBays(A22_ROWS, world, b, pavement, terrain);
  // Every crown keeps clear of the walls: a tree steps back, or grows less tall, or is left out
  const trunks: [number, number][] = [];
  buildSurveyedTrees(surveyedTrees(), b, pavement, terrain, near, [...lots, ...COURTS.map(({ ring }) => ({ footprint: ring.map(p => site(...p)) } as ParkingLot))], 220533, trunks, true);
  for (const [e, n] of trunks) obstacles.push({ footprint: [[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], maxY: terrain.heightAt(e, n) + 3 });
  obstacles.push(...buildA22Grounds(b, pavement, terrain), ...buildA22Planting(b, world, pavement, terrain, trunks));
  finalizeEastBuckets(b, group, "optometry", maxAnisotropy);
  return { group, handledIds: A22_BUILDINGS, handledParkingIds: A22_LOT_IDS, obstacles };
}
