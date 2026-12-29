import * as THREE from "three";
import type { ParkingLot, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { A16_BUILDINGS, DATUM } from "../a16Plans";
import { A16_LOT_IDS, A16_ROWS, inA16, onCourt } from "../a16Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { liftWalls } from "./a07Kit";
import { buildMaths4 } from "./a16Building";
import { buildDavis } from "./a16Davis";
import { buildA16Grounds, isBedA16 } from "./a16Grounds";
import { buildExpansion, buildHallman, buildMatthews } from "./a16Health";
import { North } from "./a16Kit";
import { buildERC, buildM3 } from "./a16Maths";
import { buildCentral, buildCommissary, buildGeneral } from "./a16Services";
import { addCoreTrees, drawMarkedBays } from "./aCoreShared";
import { buildDistrictGrass, buildEastParkingLots, finalizeEastBuckets, makeEastBuckets, type TreeKind } from "./eastShared";

interface A16Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** Trees with a place of their own, in plot metres: [x, z, kind, height]. */
const PLANTED: [number, number, TreeKind, number][] = [
  [18.4, -329.1, "young", 4.6], [31.2, -293.6, "young", 5.4], [164.3, -77.5, "broad", 8], [163.6, -97.1, "broad", 7.6], [181.1, -95.6, "young", 6], [165.1, -104.2, "young", 6], [157.2, -103.9, "broad", 7], [153.5, -106.1, "broad", 7.4], [245.8, -163.9, "broad", 8],
];

/** Surveyed trees that are gone: around the new building of Applied Health Sciences, and on the open lawn west of Central Services. */
const BARE: [number, number][] = [[-43, -312], [-50, -280], [131, -291], [131, -276.4]];

/** Davis Centre, Mathematics 3 and 4, the energy and service buildings and the health buildings, with the lots north of them. */
export function buildA16Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A16Result {
  const group = new THREE.Group(), b = makeEastBuckets(), obstacles: Obstacle[] = [];
  group.name = "north-campus-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => e > -430 && e < 260 && n > 30 && n < 540)), lots = parking.filter(l => A16_LOT_IDS.has(l.id));
  const at = (datum: number): North => { const m = new North(b, group, terrain, datum); masses.push(m); return m; }, masses: North[] = [];
  buildDavis(at(DATUM.dc));
  buildM3(at(DATUM.m3)); buildERC(at(DATUM.erc));
  buildCentral(at(DATUM.plant)); buildCommissary(at(DATUM.plant)); buildGeneral(at(DATUM.stores));
  buildMaths4(at(DATUM.m4));
  buildMatthews(at(DATUM.health)); buildHallman(at(DATUM.health)); buildExpansion(at(DATUM.expansion));
  for (const { posts, solids, floor } of masses) {
    obstacles.push(...posts);
    for (const [a, c, d, e, top] of solids) obstacles.push({ footprint: [site(a, c), site(d, c), site(d, e), site(a, e)], maxY: floor + top });
  }
  liftWalls(b);
  buildEastParkingLots(lots, b, pavement, terrain, near, 1600611, [], A16_LOT_IDS);
  drawMarkedBays(A16_ROWS, world, b, pavement, terrain);

  addCoreTrees(
    b, pavement, terrain, near, lots, obstacles, PLANTED, onCourt,
    (e, n, paved, planted) => inA16(e, n) && !BARE.some(([x, z]) => { const [u, v] = toSite(e, n); return Math.hypot(u - x, v - z) < 6; }) && !paved(e, n, 1.6) && !planted.some(t => Math.hypot(t[0] - e, t[1] - n) < 6),
    160533, 160911, 0.6,
  );
  obstacles.push(...buildA16Grounds(b, pavement, terrain));
  finalizeEastBuckets(b, group, "north-campus", maxAnisotropy);
  const grass = buildDistrictGrass("north-campus-lawn-grass", -430, 250, 40, 530, 2, 1600533, world, near, parking, pavement, terrain, (e, n) => !inA16(e, n) || isBedA16(e, n) || onCourt(...toSite(e, n)));
  if (grass) group.add(grass);
  return { group, handledIds: A16_BUILDINGS, handledParkingIds: A16_LOT_IDS, obstacles };
}
