import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import { clearBays, drawBays } from "../a02Lots";
import { site, toSite } from "../a05Site";
import { A07_BLOCKS, A07_BUILDINGS } from "../a07Plans";
import { A07_LOT_IDS, A07_ROWS, inA07 } from "../a07Site";
import type { Obstacle } from "../collision";
import { MASK_ANY_ROAD, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { Mass } from "./a04Walls";
import { color } from "./a05Shell";
import * as albert from "./a07AlbertBlocks";
import { buildA07Grounds } from "./a07Grounds";
import { buildA07Homes } from "./a07Homes";
import { liftWalls } from "./a07Kit";
import * as lester from "./a07LesterBlocks";
import { addCar, addDrapedStripe, buildDistrictGrass, buildEastParkingLots, finalizeEastBuckets, makeEastBuckets } from "./eastShared";

export interface A07Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

const BLOCKS: Record<string, (m: Mass) => void> = {
  w553423729: lester.sage5, w556537849: lester.lester268, w1200703036: lester.lester256, w553423732: lester.lester250, w760090114: lester.lester246, w204014208: lester.lester214,
  w1200702599: lester.sunview269, w553423730: lester.sunview247, w204014204: lester.university116, w219955619: lester.university110,
  w741764663: albert.sunview256, w741764664: albert.sunview250, w741764665: albert.sunview240, w219962474: albert.sunview232, w219962473: albert.university104, w219962471: albert.university100, w309843501: albert.university96, w451913512: albert.sunview205,
  w1173519103: albert.albert239, w627465175: albert.ivytown, w1086329663: albert.albert203, w741767825: albert.albert250, w741767824: albert.albert246, w438272086: albert.albert228, "a07-222": albert.albert222, "a07-199": albert.albert199,
  w760090115: albert.hemlock255, w563363874: albert.sage6, w438272609: albert.hemlock256, w729397106: albert.hickoryEast, w729397108: albert.hemlockNorth, "a07-239": albert.hemlock239, w193324865: albert.beckett, w193324874: albert.collegeHall,
};

/** Lester to Hemlock and Hickory to Seagram. */
export function buildA07Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A07Result {
  const group = new THREE.Group(), b = makeEastBuckets();
  group.name = "lester-albert-landmarks";
  for (const [id, draw] of Object.entries(BLOCKS)) draw(new Mass(b, group, terrain, A07_BLOCKS[id].plot, A07_BLOCKS[id].floor));
  buildA07Homes(b, group, terrain);
  const obstacles = buildA07Grounds(b, group, pavement, terrain);

  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => inA07(e, n)));
  const lots = parking.filter(l => A07_LOT_IDS.has(l.id));
  buildEastParkingLots(lots, b, pavement, terrain, near, 770411, [], A07_LOT_IDS);
  const cars = [0xd8dce0, 0x3a424c, 0x9c2e2e, 0x6b747e, 0xf0efe9, 0x2c4b6e, 0x22252b, 0xb8b2a6].map(color), white = color(0xeeeadd), blue = color(0x2f66b0), green = color(0x79b06a);
  drawBays(clearBays(A07_ROWS, pavement, world.buildings), (p, q, half, accessible) =>
    addDrapedStripe(b.paint, ...p, ...q, half, terrain, terrain.parkingLift + (accessible ? 0.012 : 0.014), accessible ? blue : white, 3),
    ([e, n], heading, seed) => addCar(b.car, e, n, terrain.heightAt(e, n) + terrain.parkingLift + 0.005, heading, cars[(seed * 3) % 8]));

  const bar = (p: Vec2, q: Vec2, half: number, col = white, up = 0.016) => addDrapedStripe(b.paint, ...site(...p), ...site(...q), half, terrain, terrain.parkingLift + up, col, 2);
  // Paint on the roadway only, so nothing strays over a kerb
  const onRoad = (p: Vec2, q: Vec2): boolean => [0, 0.5, 1].every(t => pavement.inPathMask(...site(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t), MASK_ANY_ROAD, -0.25));
  // Green paint where the bike lanes cross Albert, broken up like the lane lines
  for (const z of [164.6, 185.8]) for (let x = 1019; x < 1037; x += 2.4) if (onRoad([x, z], [x + 1.5, z])) bar([x, z], [x + 1.5, z], 0.75, green, 0.013);
  // Lane lines on Albert below University
  for (const s of [-0.13, 0.13]) bar([1032.4 + s, 194], [1040.4 + s, 231], 0.055, color(0xe3b93f));
  bar([1026.4, 192.8], [1032, 192.6], 0.25);
  // Red gravel on the drive of 268 Albert
  addDrapedStripe(b.paint, ...site(1027.6, -47), ...site(1038.5, -47), 1.72, terrain, terrain.parkingLift + 0.016, color(0x99604c), 4);
  // Bike lanes beside the curbs of University east of Albert
  for (const z of [167.1, 181.6]) bar([1045.5, z], [1085, z], 0.055);
  bar([1045.4, 167.4], [1045.4, 174], 0.25);
  liftWalls(b);
  finalizeEastBuckets(b, group, "lester-albert", maxAnisotropy);

  const ring: Vec2[] = [[810, -181], [1255, -181], [1255, 170], [965, 452], [820, 452]], corners = ring.map(p => site(...p)), es = corners.map(c => c[0]), ns = corners.map(c => c[1]);
  const grass = buildDistrictGrass("lester-albert-lawn-grass", Math.min(...es), Math.min(969, Math.max(...es)), Math.min(...ns), Math.max(...ns), 1.35, 770533, world, near, lots, pavement, terrain, (e, n) => {
    if (!inA07(e, n)) return true;
    const [x, z] = toSite(e, n);
    // Bare ground, playground surfaces and gravel
    return x > 1024 && x < 1067 && z < -78 && z > -180 || x > 876 && x < 898 && z > -173 && z < -129 || x > 954 && x < 987 && z > 251 && z < 302;
  });
  if (grass) group.add(grass);
  return { group, handledIds: A07_BUILDINGS, handledParkingIds: A07_LOT_IDS, obstacles };
}
