import * as THREE from "three";
import type { ParkingLot, WorldData } from "@wc/shared";
import { clearBays, drawBays } from "../a02Lots";
import { A10_BUILDINGS, A10_LOT_IDS, A10_ROWS, EDGE, inA10 } from "../a10Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { a10Homes, dome, graniteClub } from "./a10Buildings";
import { bareGround, buildA10Grounds } from "./a10Grounds";
import { color } from "./a05Shell";
import { liftWalls } from "./a07Kit";
import { addCar, addDrapedStripe, buildDistrictGrass, buildEastParkingLots, finalizeEastBuckets, makeEastBuckets } from "./eastShared";

export interface A10Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** Seagram east of the light rail, the Granite Club and the north-east of Waterloo Park. */
export function buildA10Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A10Result {
  const group = new THREE.Group(), b = makeEastBuckets();
  group.name = "seagram-park-landmarks";
  graniteClub(b, group, terrain); a10Homes(b, group, terrain); dome(b, terrain.heightAt(940, -80));
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => inA10(e, n)));
  const obstacles = buildA10Grounds(b, near.map(({ footprint }) => footprint), pavement, terrain);
  const lots = parking.filter(l => A10_LOT_IDS.has(l.id));
  buildEastParkingLots(lots, b, pavement, terrain, near, 100411, [], A10_LOT_IDS);
  const cars = [0xd8dce0, 0x3a424c, 0x9c2e2e, 0x6b747e, 0xf0efe9, 0x2c4b6e, 0x22252b, 0xb8b2a6].map(color), white = color(0xeeeadd), blue = color(0x2f66b0);
  drawBays(clearBays(A10_ROWS, pavement, world.buildings), (p, q, half, accessible) =>
    addDrapedStripe(b.paint, ...p, ...q, half, terrain, terrain.parkingLift + (accessible ? 0.012 : 0.014), accessible ? blue : white, 3),
    ([e, n], heading, seed) => addCar(b.car, e, n, terrain.heightAt(e, n) + terrain.parkingLift + 0.005, heading, cars[(seed * 3) % 8]));
  liftWalls(b);
  finalizeEastBuckets(b, group, "seagram-park", maxAnisotropy);
  const grass = buildDistrictGrass("seagram-park-lawn-grass", 650, EDGE - 0.6, -468, 108, 1.35, 100533, world, near, lots, pavement, terrain, (e, n) => !inA10(e, n) || bareGround(e, n));
  if (grass) group.add(grass);
  return { group, handledIds: A10_BUILDINGS, handledParkingIds: A10_LOT_IDS, obstacles };
}
