import * as THREE from "three";
import type { ParkingLot, WorldData } from "@wc/shared";
import { A09_LOT_IDS, A09_PADS, A09_ROWS, inA09, ROUND_BED, RESIDENCE } from "../a09Site";
import { plotPoint } from "../a04Site";
import { site } from "../a05Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { liftWalls } from "./a07Kit";
import { buildA09Grounds } from "./a09Grounds";
import { buildBridge, buildResidence } from "./a09Residence";
import { drawMarkedBays } from "./aCoreShared";
import { buildDistrictGrass, buildEastParkingLots, finalizeEastBuckets, makeEastBuckets, pointInRing } from "./eastShared";

interface A09Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }
const A09_BUILDINGS = new Set(["w1581001101", "w1028284843"]);

/** The Seagram lots, the New Residence and the corner of University and Seagram. */
export function buildA09Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A09Result {
  const group = new THREE.Group(), b = makeEastBuckets();
  group.name = "seagram-lots-landmarks";
  const near = world.buildings.filter(({ id, footprint }) => id !== "w1028284843" && footprint.some(([e, n]) => inA09(e, n)));
  const obstacles = [...buildResidence(b, group, terrain), ...buildA09Grounds(b, near.map(({ footprint }) => footprint), pavement, terrain), ...buildBridge(b, pavement, terrain)];
  const lots = parking.filter(l => A09_LOT_IDS.has(l.id));
  buildEastParkingLots(lots, b, pavement, terrain, near, 90411, [], A09_LOT_IDS);
  drawMarkedBays(A09_ROWS, world, b, pavement, terrain);
  liftWalls(b);
  finalizeEastBuckets(b, group, "seagram-lots", maxAnisotropy);
  const [bu, bv, br] = ROUND_BED, [be, bn] = site(...plotPoint(RESIDENCE, bu, bv));
  const grass = buildDistrictGrass("seagram-lots-lawn-grass", 220, 660, -440, 0, 1.4, 90533, world, near, lots, pavement, terrain,
    (e, n) => !inA09(e, n) || Math.hypot(e - be, n - bn) < br + 0.3 || A09_PADS.some(ring => pointInRing(e, n, ring)));
  if (grass) group.add(grass);
  return { group, handledIds: A09_BUILDINGS, handledParkingIds: A09_LOT_IDS, obstacles };
}
