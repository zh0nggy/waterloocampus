import * as THREE from "three";
import type { ParkingLot, WorldData } from "@wc/shared";
import { A10_BUILDINGS, A10_LOT_IDS, A10_ROWS, EDGE, inA10 } from "../a10Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { a10Homes, dome, graniteClub } from "./a10Buildings";
import { bareGround, buildA10Grounds } from "./a10Grounds";
import { liftWalls } from "./a07Kit";
import { drawMarkedBays } from "./aCoreShared";
import { buildDistrictGrass, buildEastParkingLots, finalizeEastBuckets, makeEastBuckets } from "./eastShared";

interface A10Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** Seagram east of the light rail, the Granite Club and the north-east of Waterloo Park. */
export function buildA10Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A10Result {
  const group = new THREE.Group(), b = makeEastBuckets();
  group.name = "seagram-park-landmarks";
  graniteClub(b, group, terrain); a10Homes(b, group, terrain); dome(b, terrain.heightAt(940, -80));
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => inA10(e, n)));
  const obstacles = buildA10Grounds(b, near.map(({ footprint }) => footprint), pavement, terrain);
  const lots = parking.filter(l => A10_LOT_IDS.has(l.id));
  buildEastParkingLots(lots, b, pavement, terrain, near, 100411, [], A10_LOT_IDS);
  drawMarkedBays(A10_ROWS, world, b, pavement, terrain);
  liftWalls(b);
  finalizeEastBuckets(b, group, "seagram-park", maxAnisotropy);
  const grass = buildDistrictGrass("seagram-park-lawn-grass", 650, EDGE - 0.6, -468, 108, 1.35, 100533, world, near, lots, pavement, terrain, (e, n) => !inA10(e, n) || bareGround(e, n));
  if (grass) group.add(grass);
  return { group, handledIds: A10_BUILDINGS, handledParkingIds: A10_LOT_IDS, obstacles };
}
