import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import { clearBays, drawBays } from "../a02Lots";
import { A04_BUILDINGS, A04_LOT_IDS, A04_ROWS, inA04, PHILLIP_TAPER } from "../a04Site";
import { site } from "../a05Site";
import type { Obstacle } from "../collision";
import { type PavementIndex, pointInRing } from "../pavement";
import type { Terrain } from "../terrain";
import { buildA04East } from "./a04East";
import { buildA04Grounds } from "./a04Grounds";
import { buildA04Homes } from "./a04Homes";
import { buildA04West } from "./a04West";
import { color } from "./a05Shell";
import { addCar, addDrapedStripe, buildDistrictGrass, buildEastParkingLots, finalizeEastBuckets, makeEastBuckets } from "./eastShared";

export interface A04Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** North side of Columbia from the railway to Batavia. */
export function buildA04Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A04Result {
  const group = new THREE.Group(), b = makeEastBuckets();
  group.name = "columbia-north-landmarks";
  buildA04West(b, group, terrain);
  buildA04East(b, group, terrain);
  buildA04Homes(b, group, terrain);
  const obstacles = buildA04Grounds(b, group, pavement, terrain);

  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => inA04(e, n)));
  const lots = parking.filter(l => A04_LOT_IDS.has(l.id));
  buildEastParkingLots(lots, b, pavement, terrain, near, 740411, [], A04_LOT_IDS);
  const cars = [0xd8dce0, 0x3a424c, 0x9c2e2e, 0x6b747e, 0xf0efe9, 0x2c4b6e, 0x22252b, 0xb8b2a6].map(color), white = color(0xeeeadd), blue = color(0x2f66b0), yellow = color(0xe3b93f);
  drawBays(clearBays(A04_ROWS, pavement, world.buildings), (p, q, half, accessible) =>
    addDrapedStripe(b.paint, ...p, ...q, half, terrain, terrain.parkingLift + (accessible ? 0.012 : 0.014), accessible ? blue : white, 3),
    ([e, n], heading, seed) => addCar(b.car, e, n, terrain.heightAt(e, n) + terrain.parkingLift + 0.005, heading, cars[(seed * 3) % 8]));

  // Crossing bars at the mouths of the lots, with yellow tactile strips by the Hub.
  const bar = (p: Vec2, q: Vec2, half: number, col = white) => addDrapedStripe(b.paint, ...site(...p), ...site(...q), half, terrain, terrain.parkingLift + 0.016, col, 2);
  for (let i = 0; i < 10; i++) bar([793.7 + 0.855 * i, -464], [793.7 + 0.855 * i, -461.9], 0.21);
  for (let i = 0; i < 8; i++) bar([799.5, -493.4 + 0.853 * i], [801.7, -493.4 + 0.853 * i], 0.21);
  for (let i = 0; i < 6; i++) bar([799.1, -511.6 + 0.863 * i], [801.2, -511.6 + 0.863 * i], 0.21);
  bar([798.66, -512], [798.66, -507], 0.22, yellow);
  bar([799.07, -493.9], [799.07, -487.2], 0.22, yellow);

  // Phillip north of Columbia: bike lanes on both sides and a left turn lane at the lights.
  for (const side of [-0.13, 0.13]) for (const [p, q] of [[[593.29, -560.75], [591.36, -528.77]], [[591.36, -528.77], [590.93, -489.91]], [[590.93, -489.91], [590.85, -466.2]]] as [Vec2, Vec2][])
    bar([p[0] + side, p[1]], [q[0] + side, q[1]], 0.055, yellow);
  for (const [p, q] of [[[588.42, -502.64], [588.25, -466.2]], [[586.26, -528.27], [585.9, -466.2]], [[598.1, -535.39], [597.5, -465]], [[599.82, -532.38], [599.65, -465]]] as [Vec2, Vec2][]) bar(p, q, 0.055);
  bar([583.4, -465.7], [590.6, -465.7], 0.25);
  // Arrows on the southbound lanes: ahead and left.
  const head = (x: number, z: number, u: number, v: number) => {
    const at = (a: number, c: number): [number, number, number] => { const [e, n] = site(x + u * a - v * c, z + v * a + u * c); return [e, terrain.heightAt(e, n) + terrain.parkingLift + 0.016, -n]; };
    const [tip, l, r] = [at(1, 0), at(0, -0.42), at(0, 0.42)];
    b.paint.tri(tip, l, r, white);
    b.paint.tri(tip, r, l, white);
  };
  for (const z of [-474, -492]) {
    bar([587.05, z - 1.5], [587.05, z + 0.4], 0.08);
    head(587.05, z + 0.4, 0, 1);
    bar([589.4, z - 1.5], [589.4, z], 0.08);
    bar([589.36, z], [589.95, z], 0.08);
    head(589.9, z, 1, 0);
  }

  finalizeEastBuckets(b, group, "columbia-north", maxAnisotropy);
  const corners = [site(330, -620), site(330, -450), site(1010, -620), site(1010, -450)], es = corners.map(c => c[0]), ns = corners.map(c => c[1]);
  const grass = buildDistrictGrass("columbia-north-lawn-grass", Math.min(...es), Math.max(...es), Math.min(...ns), Math.min(900, Math.max(...ns)), 1.3, 740533,
    world, near, lots, pavement, terrain, (e, n) => !inA04(e, n) || pointInRing(e, n, PHILLIP_TAPER));
  if (grass) group.add(grass);
  return { group, handledIds: A04_BUILDINGS, handledParkingIds: A04_LOT_IDS, obstacles };
}
