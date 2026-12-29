import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import { clearBays, drawBays } from "../a02Lots";
import { site, toSite } from "../a05Site";
import { A13_BUILDINGS, A13_DATUM } from "../a13Plans";
import { A13_LOT_IDS, A13_ROWS, inA13, isBedA13, onCourt, RACKS, SHED, SOUTH_LOT_IDS, SOUTH_ROWS } from "../a13Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, pointInRing, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { color } from "./a05Shell";
import { liftWalls } from "./a07Kit";
import { buildAL, buildML, buildTC } from "./a13Arts";
import { buildEV1, buildEV2, buildEV3, buildHouse } from "./a13Environment";
import { buildA13Grounds } from "./a13Grounds";
import { Hall } from "./a13Kit";
import { buildHagey, buildPAS, buildSCH } from "./a13South";
import { addCar, addDrapedStripe, addTree, buildDistrictGrass, buildEastParkingLots, buildSurveyedTrees, finalizeEastBuckets, makeEastBuckets, type SurveyedTree, type TreeKind } from "./eastShared";
import { RING_ROAD_CORE_SAT_TREES } from "./ringRoadCoreTrees";

export interface A13Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** Trees with a place of their own, in plot metres: broad ones, then pines. */
const BROAD: Vec2[] = [
  [-112.3, 290.7], [-114.4, 299.8], [-117.4, 307.6], [-117, 315.2], [-119, 319], [-122.6, 326.6], [-122.9, 336.6], [-123.1, 341], [-118.2, 368.9], [-110.4, 353.4], [-98.8, 358.6], [-87.9, 357], [-99.7, 261.7], [-80.8, 264.9], [-49.9, 275.4], [-56.5, 283.6], [-42.1, 276.4], [-30.5, 274.2],
  [-4.7, 281.7], [-56.3, 295.2], [-52.7, 302.6], [-50.2, 296.1], [-41.2, 295.1], [-37.9, 303], [-29.3, 300.3], [-29.5, 295.2], [-9.1, 299], [2.8, 299.1], [8.9, 298.3], [16.6, 311.6], [16.5, 328.5], [-50.5, 339.2], [-43.7, 339.2], [-37, 339.1], [-30.6, 338.9], [-9, 339], [0.1, 340.3], [-54.8, 347.4], [-46.7, 347.2], [-57, 354.3], [-38.3, 358.7],
  [188.2, 270.7], [246.6, 369.9], [242, 363.6], [237.4, 347.6], [113.9, 270.6], [135.2, 275.6], [116.2, 298.7], [117.9, 289.2], [113.9, 281.4], [213.9, 372.4], [222.2, 379.6], [225.8, 384.3], [-112.7, 370], [121.8, 306.7], [124.7, 316.1], [139, 295.6], [136.8, 290], [200.2, 277.7], [199.5, 288.9], [228.4, 311.1], [227.5, 325.7], [222, 326.7],
  [-51.2, 368.6], [-31, 381.7], [-31.6, 388.4], [-29.4, 418.9], [17.5, 443], [23, 441.6], [21, 447], [-28.5, 231.5], [-29.7, 219.3], [-37.8, 219.9], [-34.8, 226.7], [133.8, 384.8], [139, 385.7], [128.8, 383], [120, 371.3], [119.6, 360.4], [157.3, 344.5], [99.9, 364.3], [92.6, 360.2], [92, 384], [96, 389], [107, 385], [107, 363],
  [13, 424.6], [-6, 424], [1, 441], [2, 446], [27, 459], [33, 454.6], [38, 449], [48, 446], [54, 441], [68, 431], [46, 462], [38, 463.6], [45, 471], [4, 472], [7, 481], [13, 484], [20, 487], [-7, 472], [-8, 482], [-19, 493], [-22, 500], [74, 401.4], [78.8, 407], [96, 414], [103, 417],
];
const PINES: Vec2[] = [[-125.2, 345.3], [-126.6, 351.6], [-121.5, 349.5], [46, 436.6], [-43, 408], [-34, 412], [152.5, 341.4], [147, 338.6]];
const PLANTED: [number, number, TreeKind, number][] = [...BROAD.map(([x, z], i): [number, number, TreeKind, number] => [x, z, i % 6 === 4 ? "young" : "broad", 7 + i * 5 % 7 * 0.45]), ...PINES.map(([x, z], i): [number, number, TreeKind, number] => [x, z, "pine", 10 + i % 3 * 1.4])];

/** Modern Languages, the lecture hall, the three Environment buildings, PAS, Hagey Hall, Tatham Centre and South Campus Hall, with their grounds. */
export function buildA13Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A13Result {
  const group = new THREE.Group(), b = makeEastBuckets(), m = new Hall(b, group, terrain, A13_DATUM);
  group.name = "south-campus-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => { const [x, z] = toSite(e, n); return x > -200 && x < 290 && z > 170 && z < 570; })), lots = parking.filter(l => A13_LOT_IDS.has(l.id));
  for (const build of [buildML, buildAL, buildTC, buildEV1, buildEV2, buildEV3, buildHouse, buildPAS, buildHagey, buildSCH]) build(m);
  liftWalls(b);
  const obstacles = buildA13Grounds(b, pavement, terrain);
  buildEastParkingLots(lots, b, pavement, terrain, near, 1300611, [], A13_LOT_IDS);
  buildEastParkingLots(parking.filter(l => SOUTH_LOT_IDS.has(l.id)), b, pavement, terrain, near, 1300617, [], SOUTH_LOT_IDS);
  const cars = [0xd8dce0, 0x3a424c, 0x9c2e2e, 0x6b747e, 0xf0efe9, 0x2c4b6e, 0x22252b, 0xb8b2a6].map(color), white = color(0xeeeadd), blue = color(0x2f66b0);
  drawBays(clearBays([...A13_ROWS, ...SOUTH_ROWS], pavement, world.buildings), (p, q, half, accessible) =>
    addDrapedStripe(b.paint, ...p, ...q, half, terrain, terrain.parkingLift + (accessible ? 0.012 : 0.014), accessible ? blue : white, 3),
    ([e, n], heading, seed) => addCar(b.car, e, n, terrain.heightAt(e, n) + terrain.parkingLift + 0.005, heading, cars[(seed * 3) % 8]));

  const paved = (e: number, n: number, reach: number) => { const [x, z] = toSite(e, n); return pavement.inPathMask(e, n, MASK_ALL_PATHS, reach) || [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]].some(([u, v]) => onCourt(x + u, z + v)); };
  const planted = PLANTED.map(([x, z, kind, h]) => [...site(x, z), kind, h] as [number, number, TreeKind, number]), kinds = ["pine", "spruce", "columnar", "broad", "young"] as const;
  const shed = site((SHED[0][0] + SHED[2][0]) / 2, (SHED[0][1] + SHED[2][1]) / 2);
  const wild: SurveyedTree[] = RING_ROAD_CORE_SAT_TREES.filter(([e, n]) => inA13(e, n) && !paved(e, n, 1.6) && !isBedA13(...toSite(e, n)) && Math.hypot(e - shed[0], n - shed[1]) > 6 && !planted.some(t => Math.hypot(t[0] - e, t[1] - n) < 6)).map(([e, n, k, h]) => ({ e, n, kind: kinds[k] ?? "broad", h, note: "satellite" }));
  const trunks: Vec2[] = [];
  buildSurveyedTrees(wild, b, pavement, terrain, near, lots, 130533, trunks);
  planted.forEach(([e, n, kind, h], i) => { if (paved(e, n, 0.7) || lots.some(l => pointInRing(e, n, l.footprint)) || near.some(q => pointInRing(e, n, q.footprint))) return; addTree(b, e, n, terrain.heightAt(e, n), kind, h, 130911 + i * 37); trunks.push([e, n]); });
  for (const [e, n] of trunks) obstacles.push({ footprint: [[e - 0.18, n - 0.18], [e + 0.18, n - 0.18], [e + 0.18, n + 0.18], [e - 0.18, n + 0.18]], maxY: terrain.heightAt(e, n) + 3 });
  finalizeEastBuckets(b, group, "south-campus", maxAnisotropy);
  const onRack = (x: number, z: number) => RACKS.some(([a, c, dx, dz, n]) => Math.abs((x - a) * dz - (z - c) * dx) < n * 0.4 + 0.5 && Math.abs((x - a) * dx + (z - c) * dz) < 1.2);
  const grass = buildDistrictGrass("south-campus-lawn-grass", -170, 350, -500, -20, 2, 1300533, world, near, parking, pavement, terrain, (e, n) => !inA13(e, n) || isBedA13(...toSite(e, n)) || onCourt(...toSite(e, n)) || onRack(...toSite(e, n)));
  if (grass) group.add(grass);
  return { group, handledIds: A13_BUILDINGS, handledParkingIds: new Set([...A13_LOT_IDS, ...SOUTH_LOT_IDS]), obstacles };
}
