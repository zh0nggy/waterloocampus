import * as THREE from "three";
import type { Building, ParkingLot, WorldData } from "@wc/shared";
import { site } from "../a05Site";
import { A23_BUILDINGS, A23_SHEDS, DECK_RING, ringAt } from "../a23Plans";
import { A23_LOT_IDS, A23_ROWS, COURTS } from "../a23Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { liftWalls } from "./a07Kit";
import { buildAccelerator } from "./a23Accelerator";
import { buildDeck } from "./a23Deck";
import { buildA23Grounds } from "./a23Grounds";
import { Park } from "./a23Kit";
import { buildOpenText } from "./a23OpenText";
import { buildA23Planting, surveyedTrees } from "./a23Planting";
import { buildSolar } from "./a23Solar";
import { drawMarkedBays } from "./aCoreShared";
import { buildEastParkingLots, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets } from "./eastShared";

interface A23Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** OpenText 1 and 2 with their parking deck, the Accelerator Centre and the lot with the solar roofs. */
export function buildA23Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A23Result {
  const group = new THREE.Group(), b = makeEastBuckets(), obstacles: Obstacle[] = [];
  group.name = "technology-park-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => e > -880 && e < -340 && n > 530 && n < 960)), lots = parking.filter(l => A23_LOT_IDS.has(l.id));
  const [one, two, deck, acc] = (["ot1", "ot2", "deck", "acc"] as const).map(frame => new Park(b, group, terrain, frame));
  obstacles.push(...buildOpenText(one, two), ...buildAccelerator(acc), ...buildDeck(deck));
  for (const m of [one, two, deck, acc]) {
    obstacles.push(...m.posts);
    for (const [a, c, d, e, top] of m.solids) obstacles.push({ footprint: [m.at(a, c), m.at(d, c), m.at(d, e), m.at(a, e)], maxY: m.floor + top });
  }
  liftWalls(b);
  obstacles.push(...buildSolar(b, terrain));
  buildEastParkingLots(lots, b, pavement, terrain, near, 2300611, [], A23_LOT_IDS);
  drawMarkedBays(A23_ROWS, world, b, pavement, terrain);
  // Every crown keeps clear of the walls: a tree steps back, or grows less tall, or is left out
  const solid = [...near, { footprint: ringAt("deck", DECK_RING).map(p => site(...p)) } as Building], trunks: [number, number][] = [];
  buildSurveyedTrees(surveyedTrees(), b, pavement, terrain, solid, COURTS.map(({ ring, lawns = [] }) => ({ footprint: [...ring, ...lawns.flatMap(l => [ring[0], ...l, l[0]]), ring[0]].map(p => site(...p)) } as ParkingLot)), 230533, trunks, true);
  for (const [e, n] of trunks) obstacles.push({ footprint: [[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], maxY: terrain.heightAt(e, n) + 3 });
  obstacles.push(...buildA23Grounds(b, pavement, terrain), ...buildA23Planting(b, world, pavement, terrain, trunks));
  finalizeEastBuckets(b, group, "technology-park", maxAnisotropy);
  return { group, handledIds: new Set([...A23_BUILDINGS, ...A23_SHEDS]), handledParkingIds: A23_LOT_IDS, obstacles };
}
