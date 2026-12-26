import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { A14_BUILDINGS, A14_DATUM, LIBRARY_DATUM } from "../a14Plans";
import { clearBays, drawBays } from "../a02Lots";
import { A14_LOT_IDS, A14_ROWS, inA14, onCourt } from "../a14Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { color } from "./a05Shell";
import { liftWalls } from "./a07Kit";
import { buildBridges, buildCPH, buildDWE, buildE2, buildE3 } from "./a14Engineering";
import { buildA14Grounds, isBedA14 } from "./a14Grounds";
import { buildHouse } from "./a14House";
import { Block } from "./a14Kit";
import { buildLibrary } from "./a14Library";
import { buildEIT, buildPhysics, buildRCH } from "./a14Science";
import { addCar, addDrapedStripe, addTree, buildDistrictGrass, buildEastParkingLots, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets, type SurveyedTree, type TreeKind } from "./eastShared";
import { RING_ROAD_CORE_SAT_TREES } from "./ringRoadCoreTrees";

export interface A14Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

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
  const cars = [0xd8dce0, 0x3a424c, 0x9c2e2e, 0x6b747e, 0xf0efe9, 0x2c4b6e, 0x22252b, 0xb8b2a6].map(color), white = color(0xeeeadd), blue = color(0x2f66b0);
  drawBays(clearBays(A14_ROWS, pavement, world.buildings), (p, q, half, accessible) =>
    addDrapedStripe(b.paint, ...p, ...q, half, terrain, terrain.parkingLift + (accessible ? 0.012 : 0.014), accessible ? blue : white, 3),
    ([e, n], heading, seed) => addCar(b.car, e, n, terrain.heightAt(e, n) + terrain.parkingLift + 0.005, heading, cars[(seed * 3) % 8]));

  const paved = (e: number, n: number, reach: number) => { const [x, z] = toSite(e, n); return pavement.inPathMask(e, n, MASK_ALL_PATHS, reach) || onCourt(x, z) || [[reach, 0], [-reach, 0], [0, reach], [0, -reach]].some(([u, v]) => onCourt(x + u, z + v)); };
  const planted = PLANTED.map(([x, z, kind, h]) => [...site(x, z), kind, h] as [number, number, TreeKind, number]), kinds = ["pine", "spruce", "columnar", "broad", "young"] as const;
  const wild: SurveyedTree[] = RING_ROAD_CORE_SAT_TREES.filter(([e, n]) => inA14(e, n) && !paved(e, n, 1.6) && !isBedA14(e, n) && !planted.some(t => Math.hypot(t[0] - e, t[1] - n) < 6)).map(([e, n, k, h]) => ({ e, n, kind: kinds[k] ?? "broad", h, note: "satellite" }));
  const trunks: Vec2[] = [];
  buildSurveyedTrees(wild, b, pavement, terrain, near, lots, 140533, trunks);
  planted.forEach(([e, n, kind, h], i) => { if (paved(e, n, 0.6) || lots.some(l => inside(e, n, l.footprint)) || near.some(q => inside(e, n, q.footprint))) return; addTree(b, e, n, terrain.heightAt(e, n), kind, h, 140911 + i * 37); trunks.push([e, n]); });
  for (const [e, n] of trunks) obstacles.push({ footprint: [[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], maxY: terrain.heightAt(e, n) + 3 });
  finalizeEastBuckets(b, group, "engineering-quad", maxAnisotropy);

  const grass = buildDistrictGrass("engineering-quad-lawn-grass", -60, 400, -290, 215, 2, 1400533, world, near, parking, pavement, terrain, (e, n) => !inA14(e, n) || isBedA14(e, n) || onCourt(...toSite(e, n)));
  if (grass) group.add(grass);
  return { group, handledIds: A14_BUILDINGS, handledParkingIds: A14_LOT_IDS, obstacles };
}
const inside = (e: number, n: number, ring: Vec2[]): boolean => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > n !== d > n && e < (c - a) * (n - b) / (d - b) + a) odd = !odd; } return odd; };
