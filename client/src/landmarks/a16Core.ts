import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { clearBays, drawBays } from "../a02Lots";
import { A16_BUILDINGS, DATUM } from "../a16Plans";
import { A16_LOT_IDS, A16_ROWS, inA16, onCourt } from "../a16Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, pointInRing, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { color } from "./a05Shell";
import { liftWalls } from "./a07Kit";
import { buildMaths4 } from "./a16Building";
import { buildDavis } from "./a16Davis";
import { buildA16Grounds, isBedA16 } from "./a16Grounds";
import { buildExpansion, buildHallman, buildMatthews } from "./a16Health";
import { North } from "./a16Kit";
import { buildERC, buildM3 } from "./a16Maths";
import { buildCentral, buildCommissary, buildGeneral } from "./a16Services";
import { addCar, addDrapedStripe, addTree, buildDistrictGrass, buildEastParkingLots, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets, type SurveyedTree, type TreeKind } from "./eastShared";
import { RING_ROAD_CORE_SAT_TREES } from "./ringRoadCoreTrees";

export interface A16Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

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
  const cars = [0xd8dce0, 0x3a424c, 0x9c2e2e, 0x6b747e, 0xf0efe9, 0x2c4b6e, 0x22252b, 0xb8b2a6].map(color), white = color(0xeeeadd), blue = color(0x2f66b0);
  drawBays(clearBays(A16_ROWS, pavement, world.buildings), (p, q, half, accessible) =>
    addDrapedStripe(b.paint, ...p, ...q, half, terrain, terrain.parkingLift + (accessible ? 0.012 : 0.014), accessible ? blue : white, 3),
    ([e, n], heading, seed) => addCar(b.car, e, n, terrain.heightAt(e, n) + terrain.parkingLift + 0.005, heading, cars[(seed * 3) % 8]));

  const paved = (e: number, n: number, reach: number) => { const [x, z] = toSite(e, n); return pavement.inPathMask(e, n, MASK_ALL_PATHS, reach) || onCourt(x, z) || [[reach, 0], [-reach, 0], [0, reach], [0, -reach]].some(([u, v]) => onCourt(x + u, z + v)); };
  const planted = PLANTED.map(([x, z, kind, h]) => [...site(x, z), kind, h] as [number, number, TreeKind, number]), kinds = ["pine", "spruce", "columnar", "broad", "young"] as const;
  const wild: SurveyedTree[] = RING_ROAD_CORE_SAT_TREES.filter(([e, n]) => inA16(e, n) && !BARE.some(([x, z]) => { const [u, v] = toSite(e, n); return Math.hypot(u - x, v - z) < 6; }) && !paved(e, n, 1.6) && !planted.some(t => Math.hypot(t[0] - e, t[1] - n) < 6)).map(([e, n, k, h]) => ({ e, n, kind: kinds[k] ?? "broad", h, note: "satellite" }));
  const trunks: Vec2[] = [];
  buildSurveyedTrees(wild, b, pavement, terrain, near, lots, 160533, trunks);
  planted.forEach(([e, n, kind, h], i) => { if (paved(e, n, 0.6) || lots.some(l => pointInRing(e, n, l.footprint)) || near.some(q => pointInRing(e, n, q.footprint))) return; addTree(b, e, n, terrain.heightAt(e, n), kind, h, 160911 + i * 37); trunks.push([e, n]); });
  for (const [e, n] of trunks) obstacles.push({ footprint: [[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], maxY: terrain.heightAt(e, n) + 3 });
  obstacles.push(...buildA16Grounds(b, pavement, terrain));
  finalizeEastBuckets(b, group, "north-campus", maxAnisotropy);
  const grass = buildDistrictGrass("north-campus-lawn-grass", -430, 250, 40, 530, 2, 1600533, world, near, parking, pavement, terrain, (e, n) => !inA16(e, n) || isBedA16(e, n) || onCourt(...toSite(e, n)));
  if (grass) group.add(grass);
  return { group, handledIds: A16_BUILDINGS, handledParkingIds: A16_LOT_IDS, obstacles };
}
