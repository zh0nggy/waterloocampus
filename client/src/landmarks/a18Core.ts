import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import { toSite } from "../a05Site";
import { A18_BUILDINGS, CLUB_DATUM, FED_DATUM, VILLAGE } from "../a18Plans";
import { A18_LOT_IDS, A18_ROWS, inA18, onCourt } from "../a18Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { site } from "../a05Site";
import { liftWalls } from "./a07Kit";
import { buildCentral } from "./a18Central";
import { buildClub } from "./a18Club";
import { buildFederation } from "./a18Federation";
import { buildA18Grounds } from "./a18Grounds";
import { buildHouses } from "./a18Houses";
import { buildA18Planting, villageTrees } from "./a18Planting";
import { Hall } from "./a18Kit";
import { drawMarkedBays } from "./aCoreShared";
import { buildDistrictGrass, buildEastParkingLots, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets, type SurveyedTree, type TreeKind } from "./eastShared";
import { WEST_RES_SAT_TREES } from "./westResidencesTrees";

/** The shelter beside Ring Road is drawn with the street. */
const SHELTER = "w1488890715", KINDS: TreeKind[] = ["broad", "pine", "spruce"];

/** Village 1, Federation Hall and the ground between them. */
export function buildA18Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] } {
  const group = new THREE.Group(), b = makeEastBuckets(), obstacles: Obstacle[] = []; group.name = "village-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => e > -760 && e < -330 && n > -60 && n < 430)), lots = parking.filter(l => A18_LOT_IDS.has(l.id));
  const village = new Hall(b, group, terrain, VILLAGE), federation = new Hall(b, group, terrain, FED_DATUM), club = new Hall(b, group, terrain, CLUB_DATUM);
  buildHouses(village); buildCentral(village); buildFederation(federation); buildClub(club);
  for (const { posts, solids, floor } of [village, federation, club]) { obstacles.push(...posts); for (const [p, q, r, s, top] of solids) obstacles.push({ footprint: [site(p, q), site(r, q), site(r, s), site(p, s)], maxY: floor + top }); }
  liftWalls(b);
  buildEastParkingLots(lots, b, pavement, terrain, near, 1800611, [], A18_LOT_IDS);
  drawMarkedBays(A18_ROWS, world, b, pavement, terrain);

  // Trees seen from above, clear of the courts and doors
  const clear = (e: number, n: number) => { const [x, z] = toSite(e, n); return ![[0, 0], [1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].some(([u, v]) => onCourt(x + u, z + v)); }, trunks: Vec2[] = [];
  const trees = WEST_RES_SAT_TREES.filter(([e, n]) => inA18(e, n) && clear(e, n)).map(([e, n, k, h]): SurveyedTree => ({ e, n, kind: KINDS[k] ?? "broad", h, note: "satellite" })), more = villageTrees(world, pavement);
  buildSurveyedTrees([...trees, ...more.surveyed], b, pavement, terrain, near, lots, 180533, trunks, true); buildA18Planting(b, world, pavement, terrain, trunks, more.own); trunks.push(...more.own.map(([x, z]) => site(x, z)));
  for (const [e, n] of trunks) obstacles.push({ footprint: [[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], maxY: terrain.heightAt(e, n) + 3 });
  obstacles.push(...buildA18Grounds(b, pavement, terrain));
  finalizeEastBuckets(b, group, "village", maxAnisotropy);
  const grass = buildDistrictGrass("village-lawn-grass", -760, -330, -60, 430, 2.6, 1800533, world, near, parking, pavement, terrain, (e, n) => !inA18(e, n) || onCourt(...toSite(e, n)));
  if (grass) group.add(grass);
  return { group, handledIds: new Set([...A18_BUILDINGS, SHELTER]), handledParkingIds: A18_LOT_IDS, obstacles };
}
