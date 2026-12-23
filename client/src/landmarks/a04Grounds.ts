import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { a04Flights, FLEET, HUB_COURT, LAKES, PLANS, plotPoint } from "../a04Site";
import { site } from "../a05Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addBoardFence } from "./a05Lots";
import { addPrism, color } from "./a05Shell";
import { addFlatCap, addRingWalls, addTree, type EastBuckets, type TreeKind } from "./eastShared";

// Planting, walls, rails and street furniture north of Columbia, in site metres.

const steel = color(0x5e6466), concrete = color(0xb9b4a8), soil = color(0x54483a), stone = color(0x9c8468), timber = color(0xa88256), iron = color(0x2b2e31), leaf = color(0x4d7a3c);

/** Trees as [x, z, height, kind]. Those west of 160 come from Street View. */
export const A04_TREES: [number, number, number, TreeKind?][] = [
  [369.5, -468.2, 10.5, "spruce"], [376.8, -467.6, 11.5, "spruce"], [352, -469.2, 7.5], [360.5, -468.8, 7], [383.5, -466.6, 6],
  ...([[-3.6, -2.2, 9.5, "columnar"], [-3.8, -5.6, 8.5, "columnar"], [26.5, -2.1, 5.5], [32.5, -2.3, 5.8], [49.6, -66.4, 6], [49.6, -84, 6.4], [49.4, -101.5, 6.2]] as const).map(([u, v, h, kind]): [number, number, number, TreeKind?] => [...plotPoint(FLEET, u, v), h, kind as TreeKind]),
  ...([[7.8, 2.9, 4.6], [32.4, 2.8, 4.8], [-4.8, -5.4, 5.6], [-4.9, -19.5, 6], [1.8, -33.5, 4.8], [1.8, -52, 4.6], [1.9, -72, 4.8], [45, -9.5, 7], [45.2, -26.5, 7.8], [36.6, -57, 6], [36.8, -78, 6.2], [36.7, -93.5, 6.6]] as const).map(([u, v, h]): [number, number, number] => [...plotPoint(LAKES, u, v), h]),
  // Around Ford's lot: along the slab, on the islands and beside the railway
  ...([[53, -208, 8], [54.6, -199, 9], [54.4, -190, 8.4], [55, -181, 9.4], [53.4, -168, 7.6], [53, -157, 8.4], [53.2, -146, 7.4], [52.6, -134, 7], [15, -204.6, 5.2], [19.6, -205.4, 4.6], [14.9, -196, 5], [14.9, -187, 4.8], [5.8, -154, 4.6], [2, -137.4, 4.6], [-2, -122, 6.2],
    [-10.2, -182.6, 5.6], [-10, -173, 4.8], [0.9, -178, 4.6], [-6.4, -157.4, 5.6], [-7.6, -148, 5], [-41, -203.5, 6.4], [-61.5, -240, 9.5, "spruce"], [-61.6, -231, 8.4], [-61.5, -221, 10, "spruce"], [-61.7, -211, 8], [-61.5, -201, 9.6, "spruce"], [-61.6, -191, 7.6],
    [-61.5, -181, 9.8, "spruce"], [-61.6, -171, 8.6, "spruce"], [-61.6, -161, 7.8], [-61.5, -151, 9.4, "spruce"], [-61.6, -141, 8.2, "spruce"], [-61.6, -131, 8], [-61.5, -121, 9, "spruce"]] as [number, number, number, TreeKind?][]).map(([u, v, h, kind]): [number, number, number, TreeKind?] => [...plotPoint(LAKES, u, v), h, kind]),
  [463.7, -464.4, 6], [472.9, -464.2, 5.4], [483.5, -464.3, 5.5], [500, -469.2, 5.9], [497.9, -482.7, 7.9], [502.3, -493.1, 6], [519.9, -487.9, 6.1], [543.3, -464.1, 6.8], [550.5, -463.9, 6.9], [566.5, -465.6, 7.2],
  [571.8, -475.7, 7], [571.1, -466.8, 6.2], [575.9, -503.6, 9.6], [574.2, -508.7, 10.5, "spruce"], [573, -514.9, 11.5, "spruce"], [573, -531.2, 8.7], [573.2, -544, 7.5],
  [607.2, -527.1, 7.5], [608.4, -540.4, 7.6], [618.5, -523.1, 3.6], [608.2, -499.8, 6.5], [615.4, -501.2, 5.7], [639.5, -501, 5], [630.5, -462.4, 3.8], [643.1, -462.2, 4],
  [661.9, -479.2, 6.8], [668.6, -461.3, 6], [677, -461.6, 5.7], [684.4, -461.8, 5.7], [691.6, -461.1, 5.5], [715, -460.2, 5.2],
  [733.3, -465.1, 5.5], [748, -464.9, 4.5], [780.7, -465.3, 4.3], [785, -466.3, 5.9], [734.6, -478.2, 8.2], [735, -490.3, 8.9], [735.1, -502.3, 10.1], [783.2, -481.3, 7.1], [783.4, -489, 12, "spruce"], [783.2, -503.5, 8.2], [781.4, -516.4, 6.6], [742.2, -518, 5.5],
  [805.5, -459.5, 2.6], [809.8, -458.9, 3.1], [818.2, -459.4, 3.7], [823.5, -459.3, 3.1], [831.9, -459.2, 3], [839.7, -458.9, 3.4], [845.8, -472.9, 6.3], [845.6, -482, 6.1],
  [852.2, -458.3, 5], [850.4, -483.7, 9], [856.2, -458.6, 5.7], [870.2, -461.1, 4.4], [880.6, -460, 7.2], [883.2, -487.9, 8.1], [901.6, -463.7, 4.1], [913.1, -463.9, 5.7], [921.5, -462.2, 7], [926.2, -462.3, 8.3], [931.6, -482.8, 7.3],
  // Around the yard north of 368 and along the strip behind 140
  [608.5, -604, 9], [608, -582, 8.5], [610.5, -573, 8], [609.5, -552.5, 7.6], [635, -626, 7.5], [668, -609.5, 9.5, "spruce"], [656, -554.5, 7.5, "spruce"], [667, -552.5, 8.5, "spruce"], [676, -553, 5], [684, -552, 9, "spruce"], [696, -551.5, 6], [706, -550.4, 6.2],
  [715.5, -550.2, 6.5, "columnar"], [719, -550.2, 6.3, "columnar"], [722.5, -550.2, 6.6, "columnar"], [741.5, -553, 6.4, "columnar"], [744.5, -553.2, 6.6, "columnar"], [747.5, -553.4, 6.3, "columnar"], [750.5, -553.6, 6.5, "columnar"],
  [937, -459.2, 5.9], [941.7, -458.4, 3.6], [952.2, -461.4, 6], [977.3, -458.7, 5.7],
];
/** Trees standing in the planters of the pedestrian street. */
const STREET_TREES: [number, number, number][] = [[811.6, -517.5, 3.9], [817.7, -517.4, 5.4], [825.7, -518.1, 4], [834.8, -518.2, 4.5], [847.7, -511.4, 4.8], [859.8, -511.5, 4]];

/** Clipped hedges as [x0, z0, x1, z1, height]. */
const HEDGES: [number, number, number, number, number][] = [
  [468.6, -462.1, 471.4, -462.5, 0.8], [481.8, -466.4, 486.4, -466.2, 0.85], [524.6, -465.8, 527.9, -465, 0.8], [537.7, -465.4, 540.6, -465.1, 0.95], [544.3, -465.3, 548.2, -465.2, 0.95], [552.4, -465.4, 558.5, -465.4, 0.8],
  [568.5, -478.5, 568.7, -486.5, 0.6], [665.4, -470.1, 665.3, -480.1, 0.8], [666.1, -462.7, 670.7, -462.6, 0.9], [680.8, -462.7, 686.5, -462.5, 0.85], [689, -462.8, 693.8, -462.8, 0.8],
  [739.5, -466.7, 747.9, -466.6, 1.2], [774.7, -467, 781.4, -466.9, 1.3], [750.4, -473, 750.6, -494.1, 0.9], [750.6, -500.2, 750.5, -509.1, 0.9],
  [805.3, -460.5, 810.5, -460.5, 0.65], [816.2, -460.4, 822.8, -460.4, 0.7], [832.4, -460.3, 840.9, -460.2, 0.6], [846.3, -491.1, 895.9, -491.2, 1],
  [880.5, -465.2, 884.9, -465.7, 0.95], [903.3, -466.8, 903.6, -464.5, 1.4], [912.8, -464, 915.4, -466.1, 1.5], [937, -460.6, 941.8, -460, 1.5], [951.9, -460, 952.4, -466, 1.5], [902.4, -488.3, 904, -471.4, 1.5],
  [972.4, -459.8, 979.4, -460.1, 1.1],
  // Between Ford's lot and its neighbours to the south
  ...([[2, -117.2, 43.6, -117.2, 0.7], [-55, -113.9, -23.5, -113.9, 0.8], [-9.9, -161, -9.9, -141, 0.8]] as const).map(([u, v, p, q, h]): [number, number, number, number, number] => [...plotPoint(LAKES, u, v), ...plotPoint(LAKES, p, q), h]),
  // Lakes Software and FleetComplete
  ...([[1.5, 12.6], [16.7, 24.6], [27.2, 40]] as const).map(([l, r]): [number, number, number, number, number] => [...plotPoint(LAKES, l, 1.1), ...plotPoint(LAKES, r, 1.1), 0.7]),
];
/** Concrete planters along the pedestrian street and the terrace. */
const PLANTERS: [number, number, number, number][] = [
  [809.9, -518.4, 813.1, -516.9], [814.5, -518.2, 820.3, -516.7], [824, -519.8, 827.3, -517.2], [832.2, -519.3, 837.8, -517.4], [844.8, -512.2, 850.9, -510.6], [858, -512.4, 861.4, -510.5], [869.5, -512.4, 873.8, -511],
  [804.2, -506.9, 807.4, -505.6], [807.8, -506.9, 811, -505.6], [811.4, -506.9, 814.6, -505.6],
];
const LAMPS: Vec2[] = [[803.3, -508], [818.7, -508.9], [831.5, -518.2], [845.1, -518.2], [862.3, -510.9]];
const BENCHES: [number, number, number][] = [[818.4, -489.6, 1.9], [821.8, -489.6, 1.9], [806.9, -462.7, 1.9], [811.6, -462.7, 1.9], [830.6, -462.5, 1.9], [837.3, -462.5, 1.9], [841.8, -520.6, 1.8], [853, -508.6, 1.8]];

export function buildA04Grounds(b: EastBuckets, group: THREE.Group, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], lift = terrain.parkingLift;
  const ground = (x: number, z: number) => terrain.heightAt(...site(x, z)), paved = (x: number, z: number) => ground(x, z) + lift;
  const rect = (l: number, t: number, r: number, s: number): Vec2[] => [site(l, t), site(l, s), site(r, s), site(r, t)];
  const block = (l: number, t: number, r: number, s: number, y0: number, y1: number, col: THREE.Color, solid = true) => {
    const ring = rect(l, t, r, s);
    addRingWalls(b.trim, ring, y0, y1, col);
    addFlatCap(b.trim, ring, y1, col);
    if (solid) obstacles.push({ footprint: ring, maxY: y1 });
  };
  const post = (x: number, z: number, y0: number, y1: number, r: number, col: THREE.Color) => {
    addPrism(b.trim, ...site(x, z), y0, y1, r, r, 8, col);
    obstacles.push({ footprint: rect(x - r, z - r, x + r, z + r), maxY: y1 });
  };
  const line = (p: Vec2, q: Vec2, y: number, h: number, thick = 0.08) => {
    const [a, c] = [site(...p), site(...q)], len = Math.hypot(c[0] - a[0], c[1] - a[1]), d: Vec2 = [-(c[1] - a[1]) / len * thick, (c[0] - a[0]) / len * thick];
    addRail(b, a, c, y, y, h, steel, 1.5, 0.03);
    obstacles.push({ footprint: [[a[0] + d[0], a[1] + d[1]], [a[0] - d[0], a[1] - d[1]], [c[0] - d[0], c[1] - d[1]], [c[0] + d[0], c[1] + d[1]]], maxY: y + h });
  };

  // The pedestrian street carries on beside 130-2 as far as the border of the map.
  pavement.concretePads.push([[857.5, -522.3], [857.5, -505.6], [890.5, -505.6]].map(([x, z]) => site(x, z)));

  // The covered passage below the Hub on both sides of its stairs, the corner beside the garage gate and the recess in front of 140.
  pavement.concretePads.push(rect(822.85, -469.25, 831.05, -463), rect(822.85, -484.9, 831.05, -474.55), rect(692.45, -472.35, 710.15, -465.7), rect(692.45, -465.75, 698.2, -463.5), rect(703.9, -465.75, 710.15, -463.5), [[801.9, -493.2], [809.5, -493.2], [809.5, -494.3], [802.8, -500.9], [801.9, -500.9]].map(([x, z]) => site(x, z)));

  // Paved patch for the picnic tables behind Lakes Software.
  pavement.concretePads.push([[-6.4, -85.6], [-6.4, -79], [-2.2, -79], [-2.2, -85.6]].map(([u, v]) => site(...plotPoint(LAKES, u, v))));

  // A slab at the foot of the back steps of the homes.
  for (const { origin: [e, n], dir: [u, v], half, length } of terrain.a05Steps?.flights.slice(-7) ?? []) {
    const at = (s: number, side: number): Vec2 => [e + s * u - side * half * v, n + s * v + side * half * u];
    pavement.concretePads.push([at(length - 0.04, -1.1), at(length + 0.95, -1.1), at(length + 0.95, 1.1), at(length - 0.04, 1.1)]);
  }

  // Rails beside the entrance stairs.
  for (const { origin: [e, n], dir: [u, v], half, top, foot, length, landing } of terrain.a05Steps?.flights.slice(-a04Flights.length) ?? []) {
    if (top - foot < 0.45) continue;
    const rows = half > 3.5 ? [-1, -0.5, 0, 0.5, 1] : [-1, 1];
    for (const side of rows) {
      const at = (s: number): Vec2 => [e + s * u - side * (half - 0.08) * v, n + s * v + side * (half - 0.08) * u];
      addRail(b, at(0), at(length), top, foot + 0.12, 0.95, steel, 1.2, 0.025);
      if (Math.abs(side) === 1 && landing > 1 && landing < 2) addRail(b, at(-landing + 0.1), at(0), top, top, 0.95, steel, 1.2, 0.025);
    }
  }

  // Walls that hold the terrace behind the Hub.
  const low = Math.min(...[-494, -490, -485].map(z => ground(843.2, z)));
  block(841.7, -493.6, 842, -484.3, low - 0.6, HUB_COURT + 0.14, concrete);
  line([841.85, -493.6], [841.85, -484.3], HUB_COURT + 0.14, 1.05);
  for (const x of [822.95, 830.95]) line([x, -484], [x, -474.6], HUB_COURT, 1.05);
  block(815.3, -494.1, 815.55, -484.4, 7.6, HUB_COURT + 0.14, concrete);

  PLANTERS.forEach(([l, t, r, s], i) => {
    const y = Math.min(paved(l, t), paved(r, s), paved(l, s), paved(r, t)), top = y + 0.75;
    block(l, t, r, s, y - 0.3, top, color(0xcfccc4));
    addFlatCap(b.trim, rect(l + 0.14, t + 0.14, r - 0.14, s - 0.14), top + 0.012, soil);
    const count = Math.max(2, Math.round((r - l) / 0.9));
    for (let k = 0; k < count; k++) addLeafyShrub(b, ...site(l + (r - l) * (k + 0.5) / count, (t + s) / 2), top - 0.05, 0.36, 0.5, color([0x4d7a3c, 0x6b8c45, 0x7a7f4e][(k + i) % 3]));
  });
  for (const [x, z] of LAMPS) {
    const y = paved(x, z);
    post(x, z, y - 0.3, y + 4.4, 0.07, iron);
    addPrism(b.trim, ...site(x, z), y - 0.1, y + 0.55, 0.15, 0.13, 8, iron);
    for (const side of [-1, 1]) {
      block(x + side * 0.55 - 0.35, z - 0.14, x + side * 0.55 + 0.35, z + 0.14, y + 4.36, y + 4.46, iron, false);
      addFlatCap(b.glow, rect(x + side * 0.55 - 0.28, z - 0.1, x + side * 0.55 + 0.28, z + 0.1), y + 4.35, color(0xfff1cf), [], false);
    }
  }
  for (const [x, z, w] of BENCHES) {
    const y = paved(x, z);
    block(x - w / 2, z - 0.22, x + w / 2, z + 0.22, y + 0.4, y + 0.47, color(0x8a4f38));
    for (const side of [-1, 1]) block(x + side * w * 0.36 - 0.04, z - 0.18, x + side * w * 0.36 + 0.04, z + 0.18, y - 0.1, y + 0.4, iron, false);
  }
  for (const [x, z] of [[804.6, -520.6], [829.8, -520.4], [847, -520.4]]) post(x, z, paved(x, z) - 0.1, paved(x, z) + 1, 0.27, iron);

  // Stone gate walls on both sides of the drive to 134.
  for (const [l, r] of [[748.4, 750.6], [753.3, 757.4], [765, 769.4], [772.9, 774.8]]) {
    const y = ground((l + r) / 2, -466.4);
    block(l, -466.65, r, -466.3, y - 0.5, y + 1.15, stone);
    for (const x of [l, r]) { block(x - 0.27, -466.75, x + 0.27, -466.2, y - 0.5, y + 1.45, stone); block(x - 0.33, -466.81, x + 0.33, -466.14, y + 1.45, y + 1.55, color(0xc9bfae), false); }
  }

  // Parts of buildings that stand clear of their walls.
  const plotBox = (id: string, l: number, t: number, r: number, s: number, h: number) => {
    const { plot, floor } = PLANS[id];
    obstacles.push({ footprint: [[l, t], [l, s], [r, s], [r, t]].map(([u, v]) => site(...plotPoint(plot, u, v))), maxY: floor + h });
  };
  for (const x of [696.18, 701.03, 705.94]) plotBox("w170098021", x - 0.29, -464.36, x + 0.29, -463.78, 3.6);
  for (const x of [626.3, 635.2, 644.1]) plotBox("w133938882", x - 0.27, -474.3, x + 0.27, -473.76, 4.7);
  for (const x of [624.34, 633.32, 642.41]) plotBox("w133938882", x - 2.1, -474.75, x + 1.15, -473.3, 2.4);
  plotBox("w133938882", 656.35, -462.62, 657.95, -462.42, 6);
  for (const [x, z] of [[637.3, -491.2], [637.3, -496.7], [612.8, -491.2], [612.8, -496.7]]) plotBox("w133938882", x - 0.1, z - 0.1, x + 0.1, z + 0.1, 1);
  for (const v of [-20.1, -16.2, -12.3, -8.4, -4.5, -1.25]) plotBox("a04-118", -5.5, v - 0.28, -4.95, v + 0.28, 2.4);
  for (const [l, t, r, s] of [[0.35, 2.85, 4.95, 3.05], [0.35, 0.1, 0.55, 3.05], [4.75, 0.1, 4.95, 3.05]]) plotBox("a04-118", l, t, r, s, 0.1);
  for (const u of [-1.35, 1.6]) plotBox("a04-112", u - 0.04, 0.1, u + 0.04, 2.5, 0.9);
  for (const [u, v] of [[20.6, -1.5], [42.4, -24.2]]) plotBox("w133938873", u - 0.4, v - 0.4, u + 0.4, v + 0.4, 3.2);
  for (const u of [-6.2, -0.1]) plotBox("a04-120", u - 0.06, 1.49, u + 0.06, 1.61, 2.1);

  // The fenced compound beside the yard, with a shed in its corner.
  block(715.5, -573.6, 725, -569.8, ground(720, -572) - 0.3, paved(720, -572) + 2.9, color(0x9da3a4));
  for (const [p, q] of [[[714.8, -569.9], [715.4, -569.9]], [[714.8, -594], [714.8, -582]], [[714.8, -582], [714.8, -569.9]], [[725.1, -569.9], [735.5, -569.9]], [[735.5, -569.9], [746, -569.9]], [[746, -569.9], [756.6, -569.9]]] as [Vec2, Vec2][])
    line(p, q, (paved(...p) + paved(...q)) / 2, 1.8);
  // Board fences between the lots.
  const near120 = (u: number, v: number) => plotPoint(PLANS["a04-120"].plot, u, v);
  for (const fence of [[[784, -511], [784.1, -469.5]], [[852.2, -473.2], [852.3, -460.4]], [near120(6.4, -10.9), near120(6.7, -14.9)]] as Vec2[][]) obstacles.push(...addBoardFence(b, terrain, fence));

  // Picnic tables behind Lakes Software and bike racks beside FleetComplete.
  for (const [u, v] of [[-4.5, -83.8], [-4.5, -80.9], [-5, -178], [-4.6, -169]]) {
    const [x, z] = plotPoint(LAKES, u, v);
    const y = paved(x, z);
    block(x - 0.4, z - 0.9, x + 0.4, z + 0.9, y + 0.68, y + 0.76, timber);
    for (const side of [-0.75, 0.75]) block(x + side - 0.14, z - 0.9, x + side + 0.14, z + 0.9, y + 0.4, y + 0.46, timber);
    for (const end of [-0.6, 0.6]) block(x - 0.7, z + end - 0.05, x + 0.7, z + end + 0.05, y - 0.1, y + 0.4, timber, false);
  }

  HEDGES.forEach(([x0, z0, x1, z1, h]) => {
    const [p, q] = [site(x0, z0), site(x1, z1)], length = Math.hypot(q[0] - p[0], q[1] - p[1]), count = Math.max(1, Math.ceil(length / 3)), yaw = Math.atan2(q[1] - p[1], q[0] - p[0]);
    let top = -Infinity;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count, x = p[0] + (q[0] - p[0]) * t, n = p[1] + (q[1] - p[1]) * t, base = terrain.heightAt(x, n);
      top = Math.max(top, base + h);
      b.foliage.box(x, base + h / 2 - 0.15, -n, length / count + 0.02, h + 0.3, 0.75, yaw, leaf);
    }
    const [cx, sy] = [-Math.sin(yaw) * 0.38, Math.cos(yaw) * 0.38];
    obstacles.push({ footprint: [[p[0] - cx, p[1] - sy], [q[0] - cx, q[1] - sy], [q[0] + cx, q[1] + sy], [p[0] + cx, p[1] + sy]], maxY: top });
  });
  A04_TREES.forEach(([x, z, h, kind], i) => {
    const [e, n] = site(x, z), y = terrain.heightAt(e, n);
    addTree(b, e, n, y, kind ?? (h > 5.4 ? "broad" : "young"), h, 74000 + i * 17);
    obstacles.push({ footprint: rect(x - 0.15, z - 0.15, x + 0.15, z + 0.15), maxY: y + 2.2 });
  });
  STREET_TREES.forEach(([x, z, h], i) => addTree(b, ...site(x, z), paved(x, z) + 0.65, "young", h, 75000 + i * 17));
  return obstacles;
}
