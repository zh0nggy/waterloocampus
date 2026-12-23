import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import { clearBays, drawBays } from "../a02Lots";
import { site, toSite } from "../a05Site";
import { A08_BLOCKS, A08_BUILDINGS } from "../a08Plans";
import { A08_LOT_IDS, A08_ROWS, inA08, onMap } from "../a08Site";
import type { Obstacle } from "../collision";
import { MASK_ANY_ROAD, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { Mass } from "./a04Walls";
import { color } from "./a05Shell";
import { liftWalls } from "./a07Kit";
import * as blocks from "./a08Blocks";
import { bareGround, buildA08Grounds } from "./a08Grounds";
import { buildA08Homes } from "./a08Homes";
import { addCar, addDrapedStripe, buildDistrictGrass, buildEastParkingLots, finalizeEastBuckets, makeEastBuckets } from "./eastShared";

export interface A08Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

const BLOCKS: Record<string, (m: Mass) => void> = {
  w181220347: blocks.lester350, w565144326: blocks.lester308, w767464770: blocks.batavia311, "a08-316": blocks.batavia316,
  w741767829: blocks.albert338, w741767828: blocks.albert302, w741767827: blocks.hemlock288, w1574008805: blocks.albert284,
  w1383473330: blocks.hemlock292, "a08-northdale": blocks.northdale,
};

/** Lester to the Northdale campus and Hickory to Columbia. */
export function buildA08Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A08Result {
  const group = new THREE.Group(), b = makeEastBuckets();
  group.name = "batavia-albert-landmarks";
  for (const [id, draw] of Object.entries(BLOCKS)) draw(new Mass(b, group, terrain, A08_BLOCKS[id].plot, A08_BLOCKS[id].floor));
  buildA08Homes(b, group, terrain);
  const obstacles = buildA08Grounds(b, group, pavement, terrain);

  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => inA08(e, n)));
  const lots = parking.filter(l => A08_LOT_IDS.has(l.id));
  buildEastParkingLots(lots, b, pavement, terrain, near, 880411, [], A08_LOT_IDS);
  const cars = [0xd8dce0, 0x3a424c, 0x9c2e2e, 0x6b747e, 0xf0efe9, 0x2c4b6e, 0x22252b, 0xb8b2a6].map(color), white = color(0xeeeadd), blue = color(0x2f66b0);
  drawBays(clearBays(A08_ROWS, pavement, world.buildings), (p, q, half, accessible) =>
    addDrapedStripe(b.paint, ...p, ...q, half, terrain, terrain.parkingLift + (accessible ? 0.012 : 0.014), accessible ? blue : white, 3),
    ([e, n], heading, seed) => addCar(b.car, e, n, terrain.heightAt(e, n) + terrain.parkingLift + 0.005, heading, cars[(seed * 3) % 8]));

  const bar = (p: Vec2, q: Vec2, half: number, col = white) => addDrapedStripe(b.paint, ...site(...p), ...site(...q), half, terrain, terrain.parkingLift + 0.016, col, 2);
  const onRoad = (p: Vec2, q: Vec2): boolean => [0, 0.5, 1].every(t => pavement.inPathMask(...site(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t), MASK_ANY_ROAD, -0.25));
  // Stop bars where Albert, Hemlock and Batavia give way
  for (const [p, q] of [[[1011.6, -193.4], [1016.4, -193.4]], [[1110.8, -196.6], [1115.2, -196.8]], [[912.6, -433.4], [916.4, -433.4]]] as [Vec2, Vec2][]) if (onRoad(p, q)) bar(p, q, 0.25);
  // Hatching where the walk meets lot 37, and at the ends of its middle rows
  for (let x = 1228.8; x < 1232; x += 0.9) bar([x, -290], [x, -284.6], 0.16);
  for (const [z0, z1] of [[-282.4, -278.4], [-253, -249]]) for (let k = 0; k < 5; k++) bar([1214.2 + k * 2, z0 + 0.3], [1215.8 + k * 2, z1 - 0.3], 0.08);
  liftWalls(b);
  finalizeEastBuckets(b, group, "batavia-albert", maxAnisotropy);

  const grass = buildDistrictGrass("batavia-albert-lawn-grass", 415, 969, 584, 902, 1.35, 880533, world, near, lots, pavement, terrain, (e, n) => {
    const [x, z] = toSite(e, n);
    return !inA08(e, n) || !onMap(x, z, 2) || bareGround(x, z);
  });
  if (grass) group.add(grass);
  return { group, handledIds: A08_BUILDINGS, handledParkingIds: A08_LOT_IDS, obstacles };
}
