import * as THREE from "three";
import type { ParkingLot, WorldData } from "@wc/shared";
import { toSite } from "../a05Site";
import { A14_BUILDINGS, A14_DATUM, LIBRARY_DATUM } from "../a14Plans";
import { A14_LOT_IDS, A14_ROWS, inA14, onCourt } from "../a14Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { liftWalls } from "./a07Kit";
import { buildBridges, buildCPH, buildDWE, buildE2, buildE3 } from "./a14Engineering";
import { buildA14Grounds, isBedA14 } from "./a14Grounds";
import { buildHouse } from "./a14House";
import { Block } from "./a14Kit";
import { buildLibrary } from "./a14Library";
import { buildEIT, buildPhysics, buildRCH } from "./a14Science";
import { addCoreTrees, drawMarkedBays } from "./aCoreShared";
import { buildDistrictGrass, buildEastParkingLots, finalizeEastBuckets, makeEastBuckets, type TreeKind } from "./eastShared";

interface A14Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** Trees in the courts and islands, in plot metres: [x, z, kind, height]. */
const PLANTED: [number, number, TreeKind, number][] = [
  [229.6, 168, "young", 6], [235.6, 173.4, "broad", 7], [239.4, 182, "broad", 7], [239.6, 190.4, "young", 6], [239, 203.6, "broad", 7], [232.6, 207.4, "young", 6], [240, 219.4, "broad", 7],
  [274, 176, "broad", 8], [274.4, 196, "broad", 8.4], [274.6, 215, "broad", 8],
  [283, 176, "spruce", 15], [284, 186, "spruce", 12], [283.6, 197, "spruce", 14], [286, 208, "spruce", 16], [285, 218, "broad", 8.5], [296, 216, "broad", 7.6], [301.4, 197, "young", 6],
  [209.4, 128.6, "broad", 8], [219.6, 129, "broad", 8.4], [230, 129.4, "broad", 8], [213.6, 226, "young", 6], [222, 230.6, "young", 6],
];

/** The Dana Porter Library, Physics, EIT, Engineering 2 and 3, Douglas Wright, Pollock Hall, the lecture hall and the Graduate House. */
export function buildA14Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A14Result {
  const group = new THREE.Group(), b = makeEastBuckets(), m = new Block(b, group, terrain, A14_DATUM);
  group.name = "engineering-quad-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => e > -120 && e < 420 && n > -290 && n < 260)), lots = parking.filter(l => A14_LOT_IDS.has(l.id));
  buildE2(m); buildBridges(m); buildDWE(m); buildCPH(m); buildE3(m); buildPhysics(m); buildEIT(m); buildRCH(m);
  buildLibrary(new Block(b, group, terrain, LIBRARY_DATUM)); buildHouse(b, group, terrain);
  liftWalls(b);
  const obstacles = buildA14Grounds(b, pavement, terrain);
  buildEastParkingLots(lots, b, pavement, terrain, near, 1400611, [], A14_LOT_IDS);
  drawMarkedBays(A14_ROWS, world, b, pavement, terrain);

  addCoreTrees(
    b, pavement, terrain, near, lots, obstacles, PLANTED, onCourt,
    (e, n, paved, planted) => inA14(e, n) && !paved(e, n, 1.6) && !isBedA14(e, n) && !planted.some(t => Math.hypot(t[0] - e, t[1] - n) < 6),
    140533, 140911, 0.6,
  );
  finalizeEastBuckets(b, group, "engineering-quad", maxAnisotropy);

  const grass = buildDistrictGrass("engineering-quad-lawn-grass", -60, 400, -290, 215, 2, 1400533, world, near, parking, pavement, terrain, (e, n) => !inA14(e, n) || isBedA14(e, n) || onCourt(...toSite(e, n)));
  if (grass) group.add(grass);
  return { group, handledIds: A14_BUILDINGS, handledParkingIds: A14_LOT_IDS, obstacles };
}
