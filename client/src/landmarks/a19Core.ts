import * as THREE from "three";
import type { Building, ParkingLot, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { A18_PLANS } from "../a18Plans";
import { inA18 } from "../a18Site";
import { A19_BUILDINGS, SHED } from "../a19Plans";
import { A19_LOT_IDS, A19_ROAD_LOTS, A19_ROWS, COURTS, inA19, onCourt, YARDS } from "../a19Site";
import type { Obstacle } from "../collision";
import { pointInRing, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { liftWalls } from "./a07Kit";
import { buildA19Grounds } from "./a19Grounds";
import { West } from "./a19Kit";
import { buildMkv } from "./a19Mkv";
import { buildRev } from "./a19Rev";
import { buildA19Planting, meadowTrees, woodTrees } from "./a19Planting";
import { buildTutors } from "./a19Tutors";
import { buildA19Yards } from "./a19Yards";
import { drawMarkedBays } from "./aCoreShared";
import { buildEastParkingLots, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets, type TreeKind } from "./eastShared";
import { WEST_RES_SAT_TREES } from "./westResidencesTrees";

interface A19Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** Ground of A19 that stays free of trees and grass. */
export const isBuiltA19 = (e: number, n: number, reach = 0): boolean => {
  const [x, z] = toSite(e, n), spots: [number, number][] = [[x, z], ...(reach ? [[x + reach, z], [x - reach, z], [x, z + reach], [x, z - reach]] as [number, number][] : [])];
  return spots.some(([u, v]) => onCourt(u, v) || YARDS.some(r => pointInRing(u, v, r)));
};

/** Ron Eydt Village, Mackenzie King Village and the Tutor's Houses. */
export function buildA19Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A19Result {
  const group = new THREE.Group(), b = makeEastBuckets(), obstacles: Obstacle[] = [];
  group.name = "residence-west-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => e > -1100 && e < -660 && n > -190 && n < 260)), lots = parking.filter(l => A19_LOT_IDS.has(l.id));
  const [rev, mkv, tutors] = [new West(b, group, terrain, "rev"), new West(b, group, terrain, "mkv"), new West(b, group, terrain, "tutor")];
  buildRev(rev); buildMkv(mkv); obstacles.push(...buildTutors(tutors));
  for (const m of [rev, mkv, tutors]) {
    obstacles.push(...m.posts);
    for (const [a, c, d, e, top] of m.solids) obstacles.push({ footprint: [m.at(a, c), m.at(d, c), m.at(d, e), m.at(a, e)], maxY: m.floor + top });
  }
  liftWalls(b);
  buildEastParkingLots(lots.filter(l => !A19_ROAD_LOTS.has(l.id)), b, pavement, terrain, near, 1900611, [], A19_LOT_IDS);
  drawMarkedBays(A19_ROWS, world, b, pavement, terrain);
  // Every crown keeps clear of the walls: a tree steps back, or grows less tall, or is left out. The upper floors of the
  // houses next door reach past their outlines on the map.
  const village = Object.values(A18_PLANS).map(({ ring }) => ({ footprint: ring.map(p => site(...p)) } as Building));
  const kinds: TreeKind[] = ["broad", "pine", "spruce"], trunks: [number, number][] = [], mapped = WEST_RES_SAT_TREES.filter(([e, n]) => inA19(e, n) && !inA18(e, n) && !isBuiltA19(e, n, 1.6)).map(([e, n, k, h]) => ({ e, n, kind: kinds[k] ?? "broad", h, note: "satellite" }));
  buildSurveyedTrees(mapped, b, pavement, terrain, [...near, ...village], [...lots, ...COURTS.map(({ ring }) => ({ footprint: ring.map(p => site(...p)) } as ParkingLot))], 190533, trunks, true);
  const willows = meadowTrees(world, pavement, trunks);
  buildSurveyedTrees(woodTrees(world, pavement, trunks, willows), b, pavement, terrain, [...near, ...village], lots, 190811, trunks, true);
  for (const [e, n] of trunks) obstacles.push({ footprint: [[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], maxY: terrain.heightAt(e, n) + 3 });
  obstacles.push(...buildA19Grounds(b, world, pavement, terrain), ...buildA19Yards(b, world, pavement, terrain));
  obstacles.push(...buildA19Planting(b, world, pavement, terrain, trunks, willows));
  finalizeEastBuckets(b, group, "residence-west", maxAnisotropy);
  return { group, handledIds: new Set([...A19_BUILDINGS, SHED]), handledParkingIds: A19_LOT_IDS, obstacles };
}
