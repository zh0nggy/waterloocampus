import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { a04Flights, plotPoint } from "../a04Site";
import { a08Flights } from "../a08Site";
import { site, toSite } from "../a05Site";
import { A07_PLANS } from "../a07Plans";
import { A07_WALLS, a07Flights, edgeX } from "../a07Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addBoardFence } from "./a05Lots";
import { addPrism, color } from "./a05Shell";
import { board, sign } from "./a04Walls";
import { addCar, addDrapedCap, addFlatCap, addLamppost, addRingWalls, addTree, type EastBuckets, type TreeKind } from "./eastShared";

// Planting, walls, fences, Sunview Park and the building site on Albert, in site metres.

const steel = color(0x5e6466), concrete = color(0xb9b4a8), stone = color(0x9d9484), iron = color(0x2b2e31), leaf = color(0x55803f), timber = color(0x8a6646), soil = color(0x9a8e7c), gravel = color(0xb3ac9e), green = color(0x6d8f3c);

/** Trees as [x, z, height, kind], from the satellite view and Street View. */
export const A07_TREES: [number, number, number, TreeKind?][] = [
  // Lester, and the gardens behind it
  [812.1, -165.2, 6.2], [812.5, -149.2, 6], [812.8, -133.4, 6.2], [813.2, -115.7, 5.8], [822, -15.2, 5, "columnar"], [823.6, -13.6, 5.2, "columnar"], [845.8, -34, 9], [846.6, -14, 8.4], [848, -27, 7.6, "spruce"], [824.8, 119.6, 5], [834, 119.4, 5.2], [856.6, 119, 5],
  // Sunview Park
  [870.8, -169, 10.5], [868.8, -160.5, 9], [900.6, -168.4, 5], [904.6, -160, 5.2], [902.8, -174.8, 4.6], [903.6, -152.4, 5], [898.4, -138.6, 4.8], [903.4, -132, 5.2], [889, -129, 5], [876.4, -131, 5.4], [869.4, -140.4, 7.4], [869.8, -124.6, 8.6], [877.6, -122.8, 8.2], [885.8, -122.4, 9], [895.4, -122.6, 8.6], [904, -122.4, 7],
  // Sunview, west side
  [906.6, -106, 9], [905.8, -98, 8.6], [872.8, -109, 11], [876.4, -97, 10], [882, -101, 9], [906.4, -40, 8], [905.8, -23.4, 9.4], [874.6, -37, 10.5], [872, -28, 9.6], [871.6, -8, 9], [881.6, 73, 9], [875.4, 91.4, 10], [883.4, 96, 8.8], [881.8, 106, 9.4], [905.6, 97.4, 7.6], [886, 88.6, 8],
  [896, 134.6, 8.6, "spruce"], [896.6, 141.6, 8, "spruce"], [901, 133, 7.2], [908.2, 161.6, 5],
  // Sunview, east side
  [931.6, -172, 9], [931, -146.4, 10.4], [952.4, -146, 11], [958.6, -139.4, 10], [951.4, -122, 9.4], [957.6, -110, 10.6], [954.4, -94, 9.6], [958.8, -78, 10.2], [955.8, -61, 9], [930.8, -99.4, 7.4], [932.4, -66.4, 7.6], [961.4, -159, 9], [969.8, -152, 10], [965.4, -123.4, 9.6], [966.4, -98, 9],
  [933.4, 137, 6.4], [954.4, 161.4, 6], [971.6, 162, 6.2], [985, 161.4, 5.4], [996.6, 160.5, 5.4],
  // Albert, west side
  [1005.4, -161.4, 10.8], [1007.4, -148.6, 9.8], [1006.6, -134, 14, "pine"], [1003.4, -128, 8], [1007.8, -119.4, 8.6], [979.8, -147, 9], [976.4, -128, 10], [983.4, -120.4, 8.4], [1010.4, -94, 5], [1010.6, -57.6, 5], [1011.4, -40, 5], [1011.8, -22, 5],
  [984.4, 28.4, 7.4, "spruce"], [987.4, 31.4, 7, "spruce"], [991, 32.4, 7.2, "spruce"], [995, 32.6, 7, "spruce"], [1009.6, 30.6, 9], [1002.6, 35, 8.4], [986.8, 0.8, 8],
  // Albert, east side: two old trees at 260 and the belt behind the building site
  [1033.8, -53.6, 11.4], [1031.6, -39.6, 11], [1063, -50, 9.4], [1061.6, -66, 10], [1059.6, -38.4, 8.6], [1067, -150, 10], [1069.4, -138, 11], [1066.6, -126, 9.6], [1070.4, -114, 10.4], [1074, -146, 9], [1077.6, -132, 10.6], [1076.4, -119.6, 9.4], [1078, -107, 9],
  [1028.4, 20.2 - 8.4, 5], [1031.4, 57.4, 5], [1069.4, 12, 7], [1069.6, -10, 7.4],
  // Hemlock
  [1111, -152, 9.6], [1111.4, -139, 10.4], [1108.2, -119.6, 10.8], [1082.6, -143, 9.4], [1081, -153, 9], [1110.4, -174, 9], [1086, -121.6, 10], [1110.8, 25.4 - 5, 5], [1114.8, 48, 5.2], [1115.2, 64, 5.2], [1115.4, 77.4, 5], [1107.6, 124.4, 10], [1102.6, 110.2, 11, "spruce"], [1075.6, 112, 9.4], [1080.4, 122.4, 8.8], [1077.4, 137, 9], [1074.8, 147, 8.4],
  [1129, -112.6, 5], [1129.6, -86, 5], [1127.2, -150, 5.2], [1127.4, -134, 5.2], [1170.1, -174.2, 5], [1187, -170.4, 5], [1205, -167, 5],
  // South of University
  [836, 194, 8.6], [881, 211, 9.4], [897, 213, 9], [914.8, 201, 9, "spruce"], [916.4, 194.6, 8.4, "spruce"], [889.4, 219, 8], [838.6, 224.6, 7.6], [841, 255.4, 7.4], [897.6, 229.4, 9], [900.4, 243, 8.6], [905, 262, 9.2],
  [936.5, 257.3, 6], [946.6, 272, 4.8], [951.4, 274.6, 4.4], [929, 288, 9.6], [926, 300, 11, "pine"], [931.6, 303, 12, "pine"], [936.4, 299.4, 11.4, "pine"], [912, 306, 10], [902, 318, 8.6], [926, 336, 10.4], [938, 350, 9.6], [951, 342, 10], [944, 368, 9], [971, 303.6, 7.6], [976.6, 318, 8.4], [983.4, 338, 9], [991, 360, 9.4], [964.4, 347, 8.6],
  [865.3, 322.5, 8], [858.4, 314, 7.6], [871.4, 340.6, 8.8], [876.4, 351, 7.2], [917, 390, 5.4], [889.6, 433.4, 12.5, "spruce"], [876, 392, 8.4], [878, 404.6, 8], [942, 424, 9, "spruce"], [948, 393, 8.6], [946, 408.6, 8], [975.6, 386, 9], [982.6, 283, 9.4], [990, 296, 9], [986, 270, 9.8], [994, 262, 8], [1008, 293, 8.4],
];

/** Clipped hedges and shrub beds as [x0, z0, x1, z1, height, half width]. */
const HEDGES: [number, number, number, number, number, number][] = [
  [927.2, -168.6, 927.4, -160.8, 1.8, 0.5], [927.4, -158, 927.6, -149.4, 1.8, 0.5], [966, -178, 978, -178, 2.1, 0.55], [984.4, -176.9, 1010.4, -177.2, 2.2, 0.55], [999, -161.2, 1008.6, -161.4, 1.3, 0.45],
  [936.6, 127.6, 936.6, 132.4, 1, 0.6], [934.9, 127.8, 934.9, 132.6, 0.7, 0.6],
  [894, -176.6, 906.4, -171.4, 0.7, 1], [899.6, -9.8, 899.6, -5.2 - 3, 0.6, 0.35], [829, -61.5 + 21.4, 829.2, -39.6, 0.7, 0.35], [1036.4, -51.4, 1037.4, -49.6, 0.8, 0.4], [1036.6, -44.6, 1037.4, -42.6, 0.8, 0.4], [931.8, 134.4, 931.8, 139.4, 0.8, 0.4],
  [992, 1.9, 1010.6, 2, 2.4, 0.55],
  [1100.2, -170.4, 1100.4, -168.2, 0.8, 0.4], [1108.2, -92, 1108.4, -88.8, 0.6, 0.35], [1108.9, -60, 1109, -55.4, 0.6, 0.35], [831, 159.6, 838.6, 159.7, 0.7, 0.4], [880.6, 158.8, 888.6, 158.9, 0.8, 0.5], [862.6, 158.8, 869.6, 158.9, 0.8, 0.5],
  [957, 160, 962.4, 160.1, 0.8, 0.5], [966.6, 160.1, 971.6, 160.2, 0.8, 0.5], [978.6, 159.4, 1001.6, 159.6, 0.7, 0.5],
];
const FENCES: Vec2[][] = [
  [[822.6, -40.6], [846.4, -40.8], [847, -1]], [[866.6, -83.4], [886.6, -83.4], [886.8, -117]], [[867.4, -40], [867.8, 0.4], [902, 0.2]], [[878.6, 65.8], [878.9, 112.4], [888.6, 112.4]],
  [[950.6, -146.6], [970.6, -146.2], [970.4, -108]], [[952, -34.6], [957.4, -34.8], [956.8, -104]], [[1086.6, -120.4], [1104, -120.2]], [[1109.6, -174.6], [1109.8, -158]], [[1103.6, 94.6], [1113.9, 94.4]], [[1078.6, 95], [1078.8, 128]],
  [[851, 191], [838.7, 191.3], [839, 208.2]], [[1026, 268.4], [1038, 265.8]],
];
/** Black iron railings round the front gardens of Ivytown Terrace, open at its five walks. */
const RAILINGS: [Vec2, Vec2][] = [[[1009.3, -93], [1009.4, -85.4]], [[1009.5, -82.4], [1009.7, -67.8]], [[1009.8, -64.8], [1010, -50.2]], [[1010.1, -47.2], [1010.3, -32.6]], [[1010.4, -29.6], [1010.6, -15]], [[1010.7, -12], [1010.8, -6]]];
/** Street lamps as [x, z, direction of the arm along x]. */
const LAMPS: [number, number, number][] = [
  [924.3, -150, -1], [925.1, -104, -1], [926.1, -52, -1], [927.3, 30, -1], [928.2, 92, -1], [1024.4, -168, -1], [1025.6, -120, -1], [1027, -66, -1], [1028.8, 4, -1], [1030.2, 60, -1], [1031.6, 112, -1],
  [1109.6, -158, 1], [1110.6, -112, 1], [1112.2, -66, 1], [1114.4, -8, 1], [1115.4, 44, 1], [933.4, 208, -1], [941, 240, -1], [861.4, 292, -1], [874.6, 352, -1], [885.4, 402, -1], [958, 283, -1],
];
/** The two playground mounds and the plaza in Sunview Park. */
const PARK = { circle: [882, -153, 5.2], plaza: [883.5, -136.4, 6.4], mounds: [[886.4, -166.6, 5], [893, -142.4 + 0.6, 3.6]] } as const;
const SITE_RING: Vec2[] = [[1024.4, -177.6], [1050.6, -178.8], [1050.8, -174], [1065.4, -172], [1064.6, -82], [1026.6, -79]];
const GRAVEL: Vec2[] = [[955, 256.4], [969.8, 252.6], [984, 262], [986, 290], [975, 301.6], [966, 297], [962, 286]];

export function buildA07Grounds(b: EastBuckets, group: THREE.Group, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], lift = terrain.parkingLift;
  const ground = (x: number, z: number) => terrain.heightAt(...site(x, z)), paved = (x: number, z: number) => ground(x, z) + lift;
  const rect = (l: number, t: number, r: number, s: number): Vec2[] => [site(l, t), site(l, s), site(r, s), site(r, t)];
  const block = (l: number, t: number, r: number, s: number, y0: number, y1: number, col: THREE.Color, solid = true, acc = b.trim) => {
    const ring = rect(l, t, r, s);
    addRingWalls(acc, ring, y0, y1, col);
    addFlatCap(acc, ring, y1, col);
    if (solid) obstacles.push({ footprint: ring, maxY: y1 });
  };
  /** A straight piece of wall, hedge or rail between two points. */
  const strip = (p: Vec2, q: Vec2, half: number, y0: number, y1: number, col: THREE.Color, acc = b.trim, solid = true): Vec2[] => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d: Vec2 = [-(q[1] - p[1]) / len * half, (q[0] - p[0]) / len * half];
    const ring = [[p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]].map(([x, z]) => site(x, z));
    addRingWalls(acc, ring, y0, y1, col);
    addFlatCap(acc, ring, y1, col);
    if (solid) obstacles.push({ footprint: ring, maxY: y1 });
    return ring;
  };
  const disc = (x: number, z: number, r: number, n = 20): Vec2[] => Array.from({ length: n }, (_, i) => site(x + r * Math.cos(-i / n * 2 * Math.PI), z + r * Math.sin(-i / n * 2 * Math.PI)));
  const along = (line: Vec2[], step: number, run: (p: Vec2, q: Vec2) => void) => line.slice(1).forEach((c, i) => {
    const a = line[i], n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / step)), at = (k: number): Vec2 => [a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n];
    for (let k = 0; k < n; k++) run(at(k), at(k + 1));
  });
  const rail = (p: Vec2, q: Vec2, y: number, h = 1.05, col = iron) => { addRail(b, site(...p), site(...q), y, y, h, col, 1.5, 0.03); };

  // Rails beside the stairs that have four or more steps
  const own = terrain.a05Steps?.flights.slice(-a07Flights.length - a08Flights.length - a04Flights.length, -a08Flights.length - a04Flights.length) ?? [];
  for (const { origin: [e, n], dir: [u, v], half, top, foot, length, landing } of own) {
    // A slab joins the bottom step to its walk
    const slab = (s: number, side: number): Vec2 => [e + s * u - side * half * v, n + s * v + side * half * u];
    if (!pavement.inParking(...slab(length + 0.5, 0))) pavement.concretePads.push([slab(length - 0.04, -1), slab(length + 0.95, -1), slab(length + 0.95, 1), slab(length - 0.04, 1)]);
    if (top - foot < 0.5) continue;
    for (const side of half > 1.6 ? [-1, 0, 1] : [-1, 1]) {
      const at = (s: number): Vec2 => [e + s * u - side * (half - 0.05) * v, n + s * v + side * (half - 0.05) * u];
      addRail(b, at(0), at(length), top, foot + 0.12, 0.95, steel, 1.2, 0.03);
      // The long terrace on Hickory has its building on one side
      const outer = landing < 10 || toSite(...at(-1))[1] < toSite(e - u, n - v)[1];
      if (landing > 10 && outer) addRail(b, at(-landing + 0.05), [e - landing * u + side * (half - 0.4) * v, n - landing * v - side * (half - 0.4) * u], top, top, 0.95, steel, 1.2, 0.03);
      if (side && landing > 1 && half < 1.4 && outer) addRail(b, at(-landing + 0.1), at(0), top, top, 0.95, steel, 1.2, 0.03);
    }
  }

  // Retaining walls stand from the low ground to just above the high side, with a rail on top.
  for (const line of A07_WALLS) along(line, 3.4, (p, q) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), d: Vec2 = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len];
    const levels = [p, q].flatMap(([x, z]) => [-0.8, 0.8].map(s => ground(x + d[0] * s, z + d[1] * s))), high = Math.max(...levels), low = Math.min(...levels);
    if (high - low < 0.35) return;
    strip(p, q, 0.2, low - 0.6, high + 0.22, concrete);
    if (high - low > 0.7) rail(p, q, high + 0.22, 0.95);
  });
  // The long dry-stone wall in front of Chabad House, open at the steps
  for (const line of [[[1012.6, 2.6], [1012.8, 27.6]], [[1012.9, 33.4], [1013, 35.6]]] as Vec2[][]) along(line, 3.2, (p, q) => {
    const y = Math.min(ground(...p), ground(...q)); strip(p, q, 0.28, y - 0.5, y + 0.85, stone, b.brick);
  });
  for (const [x, z] of [[1012.9, 28.1], [1012.9, 32.9]]) block(x - 0.35, z - 0.35, x + 0.35, z + 0.35, ground(x, z) - 0.4, ground(x, z) + 1.15, stone, true, b.brick);
  // Planting beds between the shops of 256 Lester and the sidewalk, with a low curb round them
  for (const [z0, z1] of [[5.4, 8.6], [11.4, 16], [18.4, 22.6], [25.2, 31.6]]) {
    const x = 821.5 + (z0 - 5) * 0.03, y = ground(x, z0);
    block(x - 0.95, z0, x + 0.95, z1, y - 0.3, y + 0.32, stone, true, b.brick); block(x - 0.75, z0 + 0.2, x + 0.75, z1 - 0.2, y, y + 0.36, color(0x5d4a3a), false);
    for (let z = z0 + 0.8; z < z1 - 0.4; z += 1.3) addLeafyShrub(b, ...site(x, z), y + 0.3, 0.4, 0.75, leaf);
  }
  // The raised planter on the University side of 205 Sunview
  { const { plot, floor } = A07_PLANS.w451913512, at = (u: number, v: number): Vec2 => plotPoint(plot, u, v), box = (l: number, t: number, r: number, s: number, y0: number, y1: number, col: THREE.Color, solid: boolean) => {
      const shape = [at(l, s), at(r, s), at(r, t), at(l, t)].map(p => site(...p)); addRingWalls(b.trim, shape, y0, y1, col); addFlatCap(b.trim, shape, y1, col); if (solid) obstacles.push({ footprint: shape, maxY: y1 });
    };
    box(-9.6, -26.4, 3, -23.4, floor - 1.6, floor - 0.05, concrete, true); box(-9.3, -26.1, 2.7, -23.7, floor - 0.1, floor, color(0x5d4a3a), false);
    for (let u = -8.6; u < 2.4; u += 1.5) addLeafyShrub(b, ...site(...at(u, -24.9)), floor - 0.05, 0.75, 1, leaf); }
  // Spruces and shrubs along the glass base of 205 Sunview
  for (const [v, tall] of [[-1.5, 6.4], [1.4, 5.4], [6, 3.4]]) { const [x, z] = plotPoint(A07_PLANS.w451913512.plot, -12.4, v), [e, n] = site(x, z); addTree(b, e, n, terrain.heightAt(e, n), "spruce", tall, 81000 + v * 10); obstacles.push({ footprint: disc(x, z, 0.2, 6), maxY: ground(x, z) + tall * 0.4 }); }
  for (let v = -17; v < 18; v += 1.6) if (v < -3 || v > 8) addLeafyShrub(b, ...site(...plotPoint(A07_PLANS.w451913512.plot, -11.4, v)), ground(...plotPoint(A07_PLANS.w451913512.plot, -11.4, v)) - 0.05, 0.5, 0.8, leaf);
  // Low walls in front of 250 and 240 Sunview, and the garden wall at 262 Lester
  for (const line of [[[928.8, 5.6], [929.4, 26]], [[929.6, 31], [930, 51.6]], [[930.3, 68.4], [930.8, 88]], [[930.9, 93.4], [931.3, 112.8]]] as Vec2[][]) along(line, 4, (p, q) => {
    const y = Math.min(ground(...p), ground(...q)); strip(p, q, 0.3, y - 0.5, y + 0.6, stone, b.brick);
    for (let k = 0; k < 3; k++) addLeafyShrub(b, ...site(p[0] + 0.7 + (q[0] - p[0]) * (k + 0.5) / 3, p[1] + (q[1] - p[1]) * (k + 0.5) / 3), ground(...p) - 0.05, 0.45, 0.8, leaf);
  });
  along([[821.6, -29.4], [822, -25.4]], 2, (p, q) => { const y = ground(...p); strip(p, q, 0.22, y - 0.4, y + 0.55, stone, b.brick); });

  for (const [x0, z0, x1, z1, h, half] of HEDGES) along([[x0, z0], [x1, z1]], 2, (p, q) => {
    const y = Math.min(ground(...p), ground(...q));
    strip(p, q, half, y - 0.2, y + h, leaf, b.foliage);
  });
  for (const [from, to] of RAILINGS) along([from, to], 3, (p, q) => {
    const y = Math.min(ground(...p), ground(...q)); rail(p, q, y, 1.15); strip(p, q, 0.03, y + 0.12, y + 0.18, iron);
    for (let k = 1; k < 12; k++) { const [e, n] = site(p[0] + (q[0] - p[0]) * k / 12, p[1] + (q[1] - p[1]) * k / 12); b.trim.box(e, y + 0.6, -n, 0.03, 1.1, 0.03, 0, iron); }
    for (const t of [0.3, 0.7]) { const at: Vec2 = [p[0] - 0.7 + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; addLeafyShrub(b, ...site(...at), ground(...at) - 0.05, 0.4, 0.7, leaf); }
  });
  for (const line of FENCES) obstacles.push(...addBoardFence(b, terrain, line, 1.7));

  // Paving below buildings that stand on columns
  const floor = (id: string, l: number, t: number, r: number, s: number) => pavement.concretePads.push([[l, t], [l, s], [r, s], [r, t]].map(([u, v]) => site(...plotPoint(A07_PLANS[id].plot, u, v))));
  floor("w556537849", 1, -10.8, 16.3, 10.8); floor("w741764663", -12, -13.5, 12, -5); floor("w741764663", -12, -5, -10.6, 13.5); floor("w219962473", -6.1, -8.7, 6.1, 2.5); floor("w204014204", -4.9, -9, -1.6, 9);

  // Sunview Park: green mounds, a brick circle with its climbing frame, and a round plaza
  const [cx, cz, cr] = PARK.circle, [px, pz, pr] = PARK.plaza;
  addDrapedCap(b.trim, disc(cx, cz, cr), terrain, lift, color(0xa66f57), 1.5);
  pavement.concretePads.push(disc(px, pz, pr));
  for (const [x, z, r] of PARK.mounds) {
    const y = ground(x, z);
    [[1, 0.42], [0.72, 0.85], [0.4, 1.15]].forEach(([k, h], i) => addPrism(b.foliage, ...site(x, z), y - 0.3, y + h, r * k, r * k * 0.82, 18, i % 2 ? color(0x8fae4a) : green));
    obstacles.push({ footprint: disc(x, z, r * 0.92, 12), maxY: y + 0.42 }, { footprint: disc(x, z, r * 0.62, 10), maxY: y + 0.85 });
  }
  const y0 = paved(cx, cz);
  for (let i = 0; i < 6; i++) {
    // Leaning masts carry a net between them
    const a = i / 6 * 2 * Math.PI, foot: Vec2 = [cx + 3.6 * Math.cos(a), cz + 3.6 * Math.sin(a)], head: Vec2 = [cx + 4.6 * Math.cos(a + 0.35), cz + 4.6 * Math.sin(a + 0.35)], [e, n] = site(...foot), [f, m] = site(...head);
    for (const [dx, dz] of [[0.07, 0], [0, 0.07]]) {
      b.trim.quad([e - dx, y0, -n - dz], [e + dx, y0, -n + dz], [f + dx, y0 + 5, -m + dz], [f - dx, y0 + 5, -m - dz], iron);
      b.trim.quad([e + dx, y0, -n + dz], [e - dx, y0, -n - dz], [f - dx, y0 + 5, -m - dz], [f + dx, y0 + 5, -m + dz], iron);
    }
    obstacles.push({ footprint: disc(foot[0], foot[1], 0.14, 6), maxY: y0 + 5 });
    const b1 = (i + 1) / 6 * 2 * Math.PI, next: Vec2 = [cx + 4.2 * Math.cos(b1 + 0.2), cz + 4.2 * Math.sin(b1 + 0.2)], from: Vec2 = [cx + 4.2 * Math.cos(a + 0.2), cz + 4.2 * Math.sin(a + 0.2)];
    for (const h of [2.7, 3.4]) strip(from, next, 0.05, y0 + h, y0 + h + 0.09, green, b.trim, false);
    strip(from, [cx, cz], 0.05, y0 + 3.4, y0 + 3.49, green, b.trim, false);
  }
  for (const [x, z, w, d] of [[891.4, -173.6, 1.9, 0.5], [897.8, -164.6, 0.5, 1.9], [887.4, -132.6, 1.9, 0.5], [879.6, -132, 1.9, 0.5], [877.8, -139.6, 0.5, 1.9]]) {
    const y = paved(x, z);
    block(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y - 0.2, y + 0.45, timber);
  }

  // The building site at 264 to 280 Albert: bare earth, containers and a wire fence
  addDrapedCap(b.trim, SITE_RING.map(p => site(...p)), terrain, 0.05, soil, 2);
  for (const [l, t, r, s, h, col] of [[1052, -174, 1058, -162, 2.6, 0xc9bfae], [1052.4, -160.4, 1054.9, -148.2, 2.6, 0x4f6d8c], [1056, -160.4, 1058.5, -148.2, 2.6, 0xa7553c], [1028.4, -88, 1034.6, -82.4, 2.7, 0x8f9496], [1057, -82.4 - 5.6, 1063, -84.2, 2.7, 0x4f6d8c]] as const) {
    const y = Math.min(ground(l, t), ground(r, s)); block(l, t, r, s, y - 0.4, y + h, color(col), true, b.panel);
  }
  along([[1050.7, -178.6], [1050.9, -174.2], [1065.4, -172.4], [1064.8, -82]], 5, (p, q) => rail(p, q, Math.min(ground(...p), ground(...q)), 1.8, steel));
  // Cars stand on the gravel behind the fence, with stacks under blue tarps
  const paints = [0xd8dce0, 0x3a424c, 0xb8b2a6, 0x6b747e, 0x22252b, 0x9c2e2e].map(color);
  for (let i = 0; i < 24; i++) if (i % 7 !== 3 && i % 11 !== 8) {
    const z = -172 + i * 3.6, [e, n] = site(1030.6 + (z + 172) * 0.022, z), [f, m] = site(1029, z);
    addCar(b.car, e, n, terrain.heightAt(e, n) + 0.06, Math.atan2(m - n, f - e), paints[i * 5 % 6]);
  }
  for (const [x, z, w, d, h] of [[1039, -160, 6, 5, 1.6], [1042, -146, 6, 9, 1.3], [1041.4, -128, 7, 6, 1.8], [1043, -112, 9, 5, 1.4], [1042, -97, 6, 7, 1.6]]) {
    const y = ground(x, z); for (const [k, t] of [[1, 0.7], [0.78, 1]]) block(x - w / 2 * k, z - d / 2 * k, x + w / 2 * k, z + d / 2 * k, y - 0.3, y + h * t, color(0x3f7fb4), k === 1, b.panel);
  }
  for (const line of [[[1026.6, -79], [1024.4, -177.6], [1043.6, -178.5]], [[1049.8, -178.8], [1050.6, -178.8]]] as Vec2[][]) along(line, 5, (p, q) => {
    const y = Math.min(ground(...p), ground(...q)); rail(p, q, y, 1.4, color(0xd9713a));
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), d: Vec2 = [-(q[1] - p[1]) / len * 0.06, (q[0] - p[0]) / len * 0.06];
    obstacles.push({ footprint: [[p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]].map(([x, z]) => site(x, z)), maxY: y + 1.4 });
  });

  // South of the turning circle: gravel, a fabric shelter on concrete blocks and a pile of brush
  addDrapedCap(b.trim, GRAVEL.map(p => site(...p)), terrain, 0.05, gravel, 2);
  {
    const c: Vec2 = [964.6, 259], y = ground(...c), half = 4.6, length = 9.6, arc = 8, dir: Vec2 = [0.978, -0.21], out: Vec2 = [0.21, 0.978];
    const at = (s: number, t: number, h: number): [number, number, number] => { const [e, n] = site(c[0] + dir[0] * s + out[0] * t, c[1] + dir[1] * s + out[1] * t); return [e, y + h, -n]; };
    for (const t of [-half, half]) strip([c[0] - dir[0] * length / 2 + out[0] * t, c[1] - dir[1] * length / 2 + out[1] * t], [c[0] + dir[0] * length / 2 + out[0] * t, c[1] + dir[1] * length / 2 + out[1] * t], 0.35, y - 0.4, y + 1.7, concrete);
    for (let i = 0; i < arc; i++) {
      const [a, q] = [i, i + 1].map(k => Math.PI * k / arc), p = (s: number, g: number) => at(s, -half * Math.cos(g), 1.7 + 3.2 * Math.sin(g)), white = color(0xf0efea);
      b.panel.quad(p(-length / 2, a), p(length / 2, a), p(length / 2, q), p(-length / 2, q), white);
      b.panel.quad(p(-length / 2, q), p(length / 2, q), p(length / 2, a), p(-length / 2, a), white);
      b.panel.tri(p(-length / 2, a), p(-length / 2, q), at(-length / 2, 0, 1.7), white);
      b.panel.tri(p(-length / 2, q), p(-length / 2, a), at(-length / 2, 0, 1.7), white);
    }
    strip([c[0] - dir[0] * length / 2 - out[0] * half, c[1] - dir[1] * length / 2 - out[1] * half], [c[0] - dir[0] * length / 2 + out[0] * half, c[1] - dir[1] * length / 2 + out[1] * half], 0.3, y - 0.4, y + 1.7, concrete);
    addPrism(b.foliage, ...site(977, 273), ground(977, 273) - 0.2, ground(977, 273) + 1.4, 4, 1.4, 9, color(0x7c6a4d));
    obstacles.push({ footprint: disc(977, 273, 3.2, 9), maxY: ground(977, 273) + 1.4 });
  }

  // Numbered or plain signs on the lawns
  const lawnSign = (x: number, z: number, w: number, h: number, angle: number, draw: ReturnType<typeof sign>, back = draw, col = concrete, thick = 0.18) => {
    const y = ground(x, z), c = Math.cos(angle), s = Math.sin(angle), o = thick / 2 + 0.02, [a, q] = [site(x, z), site(x + c, z - s)], yaw = Math.atan2(q[1] - a[1], q[0] - a[0]);
    b.trim.box(a[0], y + h / 2, -a[1], w, h + 0.6, thick, yaw, col);
    group.add(board(site(x + s * o, z + c * o), y + h / 2 + 0.16, w - 0.1, h * 0.8, yaw, draw), board(site(x - s * o, z - c * o), y + h / 2 + 0.16, w - 0.1, h * 0.8, yaw + Math.PI, back));
    const [u, v] = [Math.cos(yaw) * w / 2, Math.sin(yaw) * w / 2], [p, r] = [-Math.sin(yaw) * 0.12, Math.cos(yaw) * 0.12];
    obstacles.push({ footprint: [[a[0] - u - p, a[1] - v - r], [a[0] + u - p, a[1] + v - r], [a[0] + u + p, a[1] + v + r], [a[0] - u + p, a[1] - v + r]], maxY: y + h + 0.3 });
  };
  const plain = (ground: string, band: string): ReturnType<typeof sign> => (g, w, h) => { g.fillStyle = ground; g.fillRect(0, 0, w, h); g.fillStyle = band; g.fillRect(0, h * 0.72, w, h * 0.28); };
  lawnSign(889.6, 434.6, 5.2, 1.5, 0.05, plain("#d8d5cb", "#3d2a63")); lawnSign(1110.4, 27, 5.4, 1.5, Math.PI / 2, sign("#c9c5ba", [["251", 0.7, "#26292c"]]));
  lawnSign(1129, -99, 1.8, 1.7, -Math.PI / 2, sign("#e9e8e4", [["258", 0.5, "#3b4f86"]])); lawnSign(1011.4, -98, 1.4, 1.4, Math.PI / 2, plain("#2f3437", "#8b9296")); lawnSign(1012.4, -8.6, 1.4, 1.4, Math.PI / 2, plain("#2f3437", "#8b9296"));

  for (const [x, z, way] of LAMPS) {
    const [e, n] = site(x, z), [f, m] = site(x + way, z);
    if (x > edgeX(z) - 1 || pavement.inPathMask(e, n, 0xffff, 0.1)) continue;
    addLamppost(b, e, n, terrain.heightAt(e, n), Math.atan2(m - n, f - e));
    obstacles.push({ footprint: disc(x, z, 0.16, 6), maxY: terrain.heightAt(e, n) + 6 });
  }
  A07_TREES.forEach(([x, z, h, kind = h < 5.6 ? "young" : "broad"], i) => {
    const [e, n] = site(x, z), y = terrain.heightAt(e, n);
    addTree(b, e, n, y, kind, h, 70211 + i * 17);
    obstacles.push({ footprint: disc(x, z, Math.max(0.14, h * 0.022), 6), maxY: y + h * 0.4 });
  });

  return obstacles;
}
