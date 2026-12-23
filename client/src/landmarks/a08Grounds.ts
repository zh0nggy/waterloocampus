import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { a04Flights, plotPoint } from "../a04Site";
import { site } from "../a05Site";
import { A08_PLANS } from "../a08Plans";
import { A08_WALLS, a08Flights, BULB, onMap } from "../a08Site";
import type { Obstacle } from "../collision";
import { type PavementIndex, pointInRing } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addBoardFence } from "./a05Lots";
import { addPrism, color } from "./a05Shell";
import { addDrapedCap, addFlatCap, addLamppost, addRingWalls, addTree, type EastBuckets, type TreeKind } from "./eastShared";

// Planting, fences and Hemlock Park, in site metres.

const steel = color(0x5e6466), concrete = color(0xb9b4a8), stone = color(0xa39b8c), iron = color(0x2b2e31), leaf = color(0x55803f), timber = color(0x6f5f50), gravel = color(0xb3ac9e), lime = color(0x7fae45), brick = color(0x9a5a44);

/** Trees as [x, z, height, kind], from the satellite view and Street View. */
export const A08_TREES: [number, number, number, TreeKind?][] = [
  // Lester, and the gardens behind it
  [809.6, -423.4, 6.4], [809.2, -411, 6], [809.6, -404.4, 5.6], [815.6, -432.4, 5.1, "young"], [826.6, -432.2, 5.8, "young"], [821.4, -399.8, 8.4], [811.4, -377.6, 9.6], [811.6, -365, 9.8], [811.6, -347.4, 9.4], [811.8, -334, 11], [814.8, -322.2, 6], [812.6, -300.6, 5.9, "young"], [818.4, -286.6, 4.1, "young"], [812.4, -258, 5.4, "young"], [812.8, -245.6, 5.4, "young"], [813, -239, 5.4, "young"], [813.6, -214, 5.6, "young"], [844.4, -204.2, 5.2, "young"], [845.6, -200.8, 5.2, "young"],
  [832.4, -400.8, 8.6, "spruce"], [857.6, -404, 8, "spruce"], [856.6, -398.4, 9, "spruce"], [861, -395, 11.5], [842.8, -379, 10.6], [841.5, -364.6, 13.2], [839.5, -392.5, 6.4], [837, -297.2, 5.3], [853, -385, 9], [868, -377, 12], [857, -368, 9.6], [847, -358, 8], [842.6, -347.5, 12.8], [853, -347, 8.6], [841.3, -328.2, 7.4], [856, -331, 9], [871, -355.6, 8.6], [869.6, -345, 9, "spruce"], [858.4, -308, 12], [860, -299, 9], [864.4, -281.6, 9], [854.4, -268, 7.6], [859, -262, 8.4], [856.6, -236, 8], [868, -223, 11.5], [866, -240, 8.6], [874, -251, 8, "spruce"], [879.6, -236.6, 7],
  // Columbia and Batavia
  [873.4, -429.4, 6], [899.6, -429, 8.6], [901, -414, 6.4], [898.6, -414.8, 8, "spruce"], [897.6, -400.4, 11], [902.4, -368.6, 8], [903.4, -348.4, 7.6], [902.6, -331.6, 9, "spruce"], [903.8, -323.6, 9.6, "spruce"], [902.2, -305.4, 8.4, "spruce"], [885, -287.6, 7.4], [894, -276.1, 7, "spruce"],
  [921.4, -425.8, 9.8], [919.6, -404.6, 9.6], [921, -388, 6.4], [921.4, -376, 11, "spruce"], [920.8, -356.8, 11], [921.6, -343, 6.8], [922, -331.6, 8.6], [943.6, -431, 6], [952.4, -431.4, 9.4, "spruce"], [959.4, -430.6, 7.8, "spruce"], [962.8, -431.6, 5.2, "young"], [948.6, -399.4, 9.4], [955.4, -385.6, 9], [961.6, -377.6, 8.6], [968.6, -393.4, 9.4, "spruce"], [975.6, -386.4, 13.4, "spruce"], [979, -361.6, 8], [957, -365.4, 7.6], [956, -354, 8, "spruce"], [968, -412, 8.4],
  // Hickory
  [861.8, -197.8, 6.6], [877.6, -201.6, 9.6], [889.2, -200.8, 9.8], [919.4, -200.6, 6.2], [936.4, -198.6, 6], [946.4, -199.4, 6.6], [954.6, -233.6, 11.4], [977, -224, 11], [970, -240, 9], [962.4, -254, 8.4, "spruce"], [1000.8, -206, 7], [1001.6, -225.2, 10.4], [1002.8, -213.6, 9.8], [998.4, -238.6, 7.2], [986.6, -270.6, 8.2], [904, -228, 7.6], [889, -228, 8],
  // The gardens of the empty homes beside 316 Batavia
  [966, -331, 11.4, "spruce"], [971.6, -345, 10.6, "spruce"], [961, -319, 9], [952.6, -306.8, 8], [970, -309.6, 8.6], [926.4, -326.8, 5.6],
  // Albert
  [999.6, -424.6, 11.4, "spruce"], [1002.6, -419.4, 6.6], [998, -391.8, 5.6], [1001.8, -376.8, 10.4], [992, -269.8, 7.2], [1003.2, -238.8, 11],
  [1025.4, -334.4, 13.5, "spruce"], [1027.4, -322, 12.4, "spruce"], [1028.4, -311, 12, "spruce"], [1026.6, -299.6, 13, "spruce"], [1024.6, -292.6, 11.4, "spruce"], [1054.6, -318, 9], [1060, -302, 8.4], [1053.4, -296.6, 11], [1074.8, -310, 9.4], [1080, -298, 8.6], [1062, -335.4, 8.8], [1056, -394.6, 7.4], [1076.4, -392.6, 7.6],
  // Hemlock
  [1099, -338.6, 8.4], [1109.4, -334.4, 11.6], [1108.6, -327.6, 7], [1111.4, -311.6, 7.4], [1113, -294.4, 7.6], [1110.4, -288, 6.6], [1118.6, -389.6, 8.6], [1127.4, -379.6, 8.4], [1144.6, -352.4, 7.8], [1149.8, -363.2, 9, "spruce"],
  [1126.4, -272, 4.6, "young"], [1137.8, -290, 4.6, "young"], [1136.4, -301.9, 4.6, "young"], [1137.6, -313, 4.6, "young"], [1125.4, -251.4, 4.8, "young"], [1108.8, -241.4, 4.8, "young"],
  // Hemlock Park and the edge of lot 37
  [1131.6, -206.6, 4.8, "young"], [1156, -243, 5, "young"], [1156.4, -221.4, 7.4], [1171.8, -216, 8.6], [1177.2, -309, 8.6], [1178, -291, 8], [1178.4, -276, 8.4], [1178.6, -261, 8], [1179, -246, 7.6], [1175.8, -232, 9], [1186.6, -229, 8.4],
  [1192.8, -181.4, 5, "young"], [1172, -190, 9.4], [1200, -188.6, 6.6], [1215.4, -196.2, 8.6], [1223, -189, 9.4], [1232.4, -195.4, 8.6], [1241.4, -187.2, 9.6], [1248.4, -190, 8.4], [1216.6, -226.6, 7.6],
  [1235.4, -278.6, 5.4, "columnar"], [1235.4, -271, 5.4, "columnar"], [1235.5, -263, 5.2, "columnar"], [1235.6, -247, 5.4, "columnar"], [1235.6, -241, 5.2, "columnar"],
  [1279, -278.6, 7.4], [1279.6, -272, 7], [1280, -262, 7.6], [1280.4, -251, 7.2], [1281, -240, 7], [1281.2, -230, 7.2], [1194.6, -318, 7], [1204, -318.6, 7.2], [1213.6, -318.4, 7], [1240.6, -320.6, 7.6], [1256, -322, 8],
];

/** Clipped hedges as [x, z, x, z, height, half width]. */
const HEDGES: [number, number, number, number, number, number][] = [
  [812.6, -284.6, 833.6, -285, 1, 0.35], [903.6, -412.4, 896.6, -412.6, 1.6, 0.8], [920.6, -412.6, 929.6, -412.4, 1.7, 0.7], [969.4, -432.4, 969.4, -421, 1.6, 0.35], [921, -372.4, 928, -372.6, 1.2, 0.5], [1204.4, -209.4, 1204.4, -190, 2, 0.6], [817, -329.4, 817.8, -329.6, 1, 0.4],
  [998.6, -259.6, 1000.4, -259.6, 0.9, 0.5], [995.4, -267.6, 1006, -267.8, 1.3, 0.4], [1036, -293, 1046, -293.2, 1.4, 0.5],
];
/** Board fences along the backs of the lots. */
const FENCES: Vec2[][] = [
  [[854.4, -432], [854.4, -410]], [[854.2, -302.8], [854.2, -318.6]], [[852.4, -284.6], [852.8, -240.4], [851.2, -216.4]],
  [[1024.6, -385.4], [1080.4, -385.2]], [[1080.4, -385.2], [1080.4, -402.2], [1100.4, -402.8], [1100.6, -378], [1122.6, -377.8], [1122.8, -374.2]], [[1026.4, -289.6], [1063.4, -290], [1063.6, -292], [1078.2, -291.8], [1078.4, -277], [1090.6, -276.6]], [[1026.8, -232.8], [1060.4, -232.2], [1061, -241.8], [1100, -240.6]],
  [[1107, -345.4], [1107.2, -355]], [[1172, -356.8], [1172, -304]], [[928.6, -267], [945, -245.6], [945, -235.2], [910.6, -235]], [[944.6, -328.6], [944.6, -345]], [[965, -334.4], [965, -356], [980.6, -356.2]], [[986, -413.4], [1003, -413.6]], [[1142.6, -351], [1160.4, -356.8], [1171.6, -356.8]],
];
/** Street lamps as [x, z, direction of the arm along x and z]. */
export const LAMPS: [number, number, number, number][] = [
  [903.2, -424, 1, 0], [903.8, -380, 1, 0], [903.8, -336.4, 1, 0], [905.2, -318.6, 1, 0], [1022.2, -330.4, -1, 0], [1024.6, -290.8, -1, 0], [1025.4, -231.6, -1, 0], [1108.6, -230, 1, 0], [1114.8, -271.6, 1, 0], [1120.6, -298, 1, 0],
  [857, -193.4, 0, 1], [921.6, -193.4, 0, 1], [988, -193.4, 0, 1], [1046, -194.8, 0, 1], [1088, -195.8, 0, 1], [1168.4, -184.4, 0, 1], [1230.4, -172.2, 0, 1], [1201.6, -272, 1, 0], [1201.6, -272, -1, 0], [1201.4, -292.6, 1, 0], [1279, -286.4, -1, 0], [1279.8, -245.6, -1, 0],
];
/** The empty corner of Columbia and Albert. */
const EMPTY: Vec2[] = [[1020.4, -434], [1020.4, -404.6], [1086, -404.4], [1033, -432.4]];
const GRAVEL: Vec2[] = [[1182, -313.6], [1182, -298.4], [1261.4, -297], [1261.4, -305.2], [1267.6, -305.4], [1267.6, -313.6]];
const PARK = { court: [1134.6, -243.6, 7.6], arc: [[1143.4, -237.6], [1147, -231.2], [1149.4, -224.4], [1151, -217.2]] } as const;
/** Ground without grass. */
export const bareGround = (x: number, z: number): boolean => pointInRing(x, z, EMPTY) || pointInRing(x, z, GRAVEL) || Math.hypot(x - PARK.court[0], z - PARK.court[1]) < PARK.court[2] + 0.5 || x > 1193 && x < 1217 && z > -343 && z < -331;

export function buildA08Grounds(b: EastBuckets, group: THREE.Group, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], lift = terrain.parkingLift;
  const ground = (x: number, z: number) => terrain.heightAt(...site(x, z)), paved = (x: number, z: number) => ground(x, z) + lift;
  const solidRing = (acc: EastBuckets["trim"], ring: Vec2[], y0: number, y1: number, col: THREE.Color, solid = true) => {
    addRingWalls(acc, ring, y0, y1, col);
    addFlatCap(acc, ring, y1, col);
    if (solid) obstacles.push({ footprint: ring, maxY: y1 });
  };
  const block = (l: number, t: number, r: number, s: number, y0: number, y1: number, col: THREE.Color, solid = true, acc = b.trim) =>
    solidRing(acc, [site(l, t), site(l, s), site(r, s), site(r, t)], y0, y1, col, solid);
  /** A straight piece of wall, hedge or beam between two points. */
  const strip = (p: Vec2, q: Vec2, half: number, y0: number, y1: number, col: THREE.Color, acc = b.trim, solid = true) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d: Vec2 = [-(q[1] - p[1]) / len * half, (q[0] - p[0]) / len * half];
    solidRing(acc, ([[p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]] as Vec2[]).map(c => site(...c)), y0, y1, col, solid);
  };
  const disc = (x: number, z: number, r: number, n = 20): Vec2[] => Array.from({ length: n }, (_, i) => site(x + r * Math.cos(-i / n * 2 * Math.PI), z + r * Math.sin(-i / n * 2 * Math.PI)));
  const along = (line: readonly (readonly [number, number])[], step: number, run: (p: Vec2, q: Vec2) => void) => line.slice(1).forEach((c, i) => {
    const a = line[i], n = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / step)), at = (k: number): Vec2 => [a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n];
    for (let k = 0; k < n; k++) run(at(k), at(k + 1));
  });
  /** A wire or iron fence that stops people. */
  const wire = (line: Vec2[], h: number, col: THREE.Color, step = 3, bar = 0.03) => along(line, step, (p, q) => {
    const [y0, y1] = [ground(...p), ground(...q)], len = Math.hypot(q[0] - p[0], q[1] - p[1]), d: Vec2 = [-(q[1] - p[1]) / len * 0.06, (q[0] - p[0]) / len * 0.06];
    addRail(b, site(...p), site(...q), y0, y1, h, col, 1.5, bar);
    obstacles.push({ footprint: ([[p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]] as Vec2[]).map(c => site(...c)), maxY: Math.min(y0, y1) + h });
  });
  const boulder = (x: number, z: number, r: number, i = 0) => { const y = ground(x, z); addPrism(b.brick, ...site(x, z), y - 0.2, y + r * 0.8, r, r * 0.62, 6 + i % 2, stone); obstacles.push({ footprint: disc(x, z, r * 0.9, 7), maxY: y + r * 0.8 }); };
  const shrub = (x: number, z: number, r = 0.5, h = 0.8, col = leaf) => addLeafyShrub(b, ...site(x, z), ground(x, z) - 0.05, r, h, col);

  // A slab joins the foot of each stair to its walk, and taller stairs have rails.
  const own = terrain.a05Steps?.flights.slice(-a08Flights.length - a04Flights.length, -a04Flights.length) ?? [];
  for (const { origin: [e, n], dir: [u, v], half, top, foot, length, landing } of own) {
    const at = (s: number, side: number): Vec2 => [e + s * u - side * v, n + s * v + side * u];
    if (!pavement.inParking(...at(length + 0.5, 0))) pavement.concretePads.push([at(length - 0.04, -half), at(length + 0.95, -half), at(length + 0.95, half), at(length - 0.04, half)]);
    if (top - foot < 0.5) continue;
    for (const side of [0.05 - half, half - 0.05]) {
      addRail(b, at(0, side), at(length, side), top, foot + 0.12, 0.95, iron, 1.2, 0.025);
      if (landing > 1) addRail(b, at(-landing + 0.1, side), at(0, side), top, top, 0.95, iron, 1.2, 0.025);
    }
  }

  // The mound at 342 Albert is held by two tiers of heavy timbers. The wall stands
  // at the foot of the bank, with gravel filling the gap behind it.
  for (const line of A08_WALLS) along(line, 2.5, (p, q) => {
    const corner = (c: Vec2) => line.some(([x, z], i) => i > 0 && i < line.length - 1 && Math.hypot(x - c[0], z - c[1]) < 0.01);
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), d: Vec2 = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len];
    const side = (s: number) => [p, q].map(([x, z]) => ground(x + d[0] * s, z + d[1] * s)), [left, right] = [side(-1.1), side(1.1)];
    const down = left[0] + left[1] < right[0] + right[1] ? -1 : 1, high = Math.max(...left, ...right), low = Math.min(...left, ...right);
    if (high - low < 0.25) return;
    // The outer face runs on past a corner so that the two walls meet
    const at = (c: Vec2, s: number): Vec2 => { const on = corner(c) ? (c === p ? -1 : 1) * Math.max(0, s + 0.1) : 0; return [c[0] + d[0] * s * down + d[1] * on, c[1] + d[1] * s * down - d[0] * on]; };
    for (let y = low - 0.3; y < high + 0.1; y += 0.24) strip(at(p, 0.75), at(q, 0.75), y > high - 0.14 ? 0.19 : 0.16, y, y + 0.215, timber, b.siding, false);
    solidRing(b.trim, [at(p, 0.7), at(q, 0.7), at(q, -1), at(p, -1)].map(c => site(...c)), low - 0.2, high + 0.03, gravel, false);
    obstacles.push({ footprint: [at(p, 0.95), at(q, 0.95), at(q, 0.4), at(p, 0.4)].map(c => site(...c)), maxY: high + 0.15 });
  });
  along([[1024, -401.6], [1024, -391.4]], 3.4, (p, q) => { const y = Math.max(ground(...p), ground(...q)); strip(p, q, 0.16, y - 0.6, y + 0.4, timber, b.siding); });
  for (const z of [-401.4, -397.8, -394.4, -391.4]) block(1023.86, z - 0.12, 1024.14, z + 0.12, ground(1024, z), ground(1024, z) + 1.3, timber, true, b.siding);

  for (const [x0, z0, x1, z1, h, half] of HEDGES) along([[x0, z0], [x1, z1]], 2, (p, q) => strip(p, q, half, Math.min(ground(...p), ground(...q)) - 0.2, Math.min(ground(...p), ground(...q)) + h, leaf, b.foliage));
  for (const line of FENCES) obstacles.push(...addBoardFence(b, terrain, line, 1.7));
  // Iron screens at the Hickory end of the lot behind 308 Lester
  wire([[839.8, -202.6], [850.8, -202.6], [851.4, -215.4]], 1.5, iron, 2.6);

  // Paving below the open corners, and in front of the shops at 308 Lester
  const floor = (id: string, l: number, t: number, r: number, s: number) => pavement.concretePads.push(([[l, t], [l, s], [r, s], [r, t]] as Vec2[]).map(p => site(...plotPoint(A08_PLANS[id].plot, ...p))));
  floor("w565144326", -11.3, -36.6, 0.3, -21.9); floor("w565144326", -14.4, 7, -10.8, 36.6); floor("w181220347", -10.6, -13.8, -4.5, -7.3); floor("w741767828", -20.2, -25, -13, -21.5); floor("w741767828", -20.2, 23.1, -13, 25.9);

  // Brick planters either side of the way in to 350 Lester, boulders and a bench on its lawns
  for (const [p, q] of [[[831.6, -431.4], [838.4, -433]], [[848, -433], [853, -432.2]]] as [Vec2, Vec2][]) {
    const y = Math.min(ground(...p), ground(...q));
    strip(p, q, 0.4, y - 0.4, y + 0.8, brick, b.brick); strip(p, q, 0.48, y + 0.8, y + 0.92, concrete, b.trim, false);
  }
  [[818.4, -432.2, 0.75], [820.6, -432.4, 0.8], [822.8, -432.4, 0.7]].forEach(([x, z, r], i) => boulder(x, z, r, i));
  { const y = ground(809.8, -416.6); block(809.4, -417.5, 809.9, -415.7, y - 0.2, y + 0.45, timber); block(809.86, -417.5, 809.94, -415.7, y + 0.5, y + 0.9, timber, false); }
  for (let z = -424; z < -405; z += 2.1) if (z < -418 || z > -415) shrub(811.6, z, 0.6, 1);
  for (let x = 816.6; x < 831; x += 2) shrub(x, -430.6, 0.55, 0.9);
  for (const [z0, z1] of [[-270, -254], [-251, -243], [-228, -216], [-213, -202]]) {
    const x = z0 > -260 && z0 < -240 ? 813 : 814.4;
    for (let z = z0; z < z1; z += 1.8) if (!pavement.inPathMask(...site(x, z), 0xffff, 0.5)) shrub(x, z, 0.5, 0.8);
  }
  // Iron fences round the terraces of the ground floor homes
  for (const [z0, z1] of [[-253.5, -249.4], [-246.4, -239.6]]) wire([[815, z0], [813.8, z0], [813.9, z1], [815.2, z1]], 1.05, iron, 1.4);

  // Planters, painted utility boxes and stones on Hemlock
  for (const [z0, z1] of [[-255.6, -252.6], [-248.2, -245.2]]) { const y = ground(1103.4, (z0 + z1) / 2); block(1103, z0, 1104.2, z1, y - 0.3, y + 0.85, color(0x8a4f38)); for (let z = z0 + 0.6; z < z1; z += 0.9) addLeafyShrub(b, ...site(1103.6, z), y + 0.8, 0.35, 0.5, leaf); }
  for (const [i, z] of [-252.2, -250.4, -248.6].entries()) { const y = ground(1108.5, z); block(1107.7, z - 0.65, 1108.5, z + 0.65, y - 0.2, y + 1.3, color(i === 1 ? 0x8fa58c : 0x9db39b), true, b.panel); block(1107.6, z - 0.72, 1108.6, z + 0.72, y - 0.2, y + 0.1, concrete, false); }
  const slab = (id: string, u0: number, v0: number, u1: number, v1: number, h: number, col: THREE.Color) => {
    const { plot } = A08_PLANS[id], ring = ([[u0, v0], [u0, v1], [u1, v1], [u1, v0]] as Vec2[]).map(c => plotPoint(plot, ...c)), y = Math.min(...ring.map(p => ground(...p)));
    solidRing(b.trim, ring.map(p => site(...p)), y - 0.4, y + h, col);
    for (let k = 0.5; k < Math.abs(v1 - v0) - 0.3; k += 1.3) addLeafyShrub(b, ...site(...plotPoint(plot, (u0 + u1) / 2, Math.min(v0, v1) + k)), y + h - 0.06, 0.38, 0.55, leaf);
  };
  for (const [v0, v1] of [[-31.6, -26.4], [-22.6, -16.4], [-12.6, -8.6], [11, 15.6]]) slab("w1383473330", -16.4, v0, -15.2, v1, 0.5, concrete);

  // Hemlock Park: a ball court, a crescent of steel and green panels, boulders and leaning masts
  const [cx, cz, cr] = PARK.court;
  pavement.concretePads.push(disc(cx, cz, cr));
  addDrapedCap(b.trim, disc(cx, cz, cr * 0.62), terrain, lift + 0.02, color(0x7f9a72), 1.5);
  { const y = paved(cx - 5.6, cz); block(cx - 6.6, cz - 0.09, cx - 6.4, cz + 0.09, y - 0.3, y + 3.4, steel); block(cx - 6.3, cz - 0.9, cx - 6.2, cz + 0.9, y + 2.8, y + 3.9, color(0xe9e8e3), false); }
  const frames = PARK.arc.map(([x, z], i): [Vec2, Vec2, number] => { const a = PARK.arc[Math.max(0, i - 1)], c = PARK.arc[Math.min(3, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]), o: Vec2 = [-(c[1] - a[1]) / l * 1.9, (c[0] - a[0]) / l * 1.9]; return [[x - o[0], z - o[1]], [x + o[0], z + o[1]], paved(x, z)]; });
  const deck = Math.max(...frames.map(f => f[2]));
  frames.forEach(([p, q], i) => {
    for (const [x, z] of [p, q]) block(x - 0.1, z - 0.1, x + 0.1, z + 0.1, ground(x, z) - 0.3, deck + 3.4, iron);
    strip(p, q, 0.08, deck + 3.2, deck + 3.42, iron, b.trim, false);
    const next = frames[i + 1];
    if (!next) return;
    for (const [a, c] of [[p, next[0]], [q, next[1]]]) strip(a, c, 0.08, deck + 3.42, deck + 3.6, iron, b.trim, false);
    const mix = (a: Vec2, c: Vec2, t: number): Vec2 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
    for (let k = 0; k < 6; k++) { const [t0, t1] = [k / 6 + 0.02, (k + 0.7) / 6], ring = [mix(p, next[0], t0), mix(p, next[0], t1), mix(q, next[1], t1), mix(q, next[1], t0)].map(c => site(...c)); addRingWalls(b.panel, ring, deck + 3.62, deck + 3.7, k % 3 === 1 ? lime : color(0x4d6a43)); addFlatCap(b.panel, ring, deck + 3.7, k % 3 === 1 ? lime : color(0x4d6a43)); addFlatCap(b.panel, ring, deck + 3.62, color(0x3f5638), [], false); }
    // Red paving under the crescent, with seats
    pavement.concretePads.push([p, q, next[1], next[0]].map(c => site(...c)));
    addDrapedCap(b.trim, [p, next[0], next[1], q].map(c => site(...c)), terrain, lift + 0.02, color(0xa56f5a), 1.5);
    const seat = mix(mix(p, q, 0.72), mix(next[0], next[1], 0.72), 0.5), y = paved(...seat);
    block(seat[0] - 0.25, seat[1] - 0.9, seat[0] + 0.25, seat[1] + 0.9, y - 0.2, y + 0.45, timber);
  });
  [[1128, -206.4, 0.7], [1129.4, -205.6, 0.55], [1137.6, -203.4, 0.6], [1125.2, -233.4, 0.5], [1139, -219.6, 0.5], [1140.6, -216.4, 0.6], [1139.4, -211.8, 0.5]].forEach(([x, z, r], i) => boulder(x, z, r, i));
  addDrapedCap(b.trim, [[1120.6, -203.6], [1120.6, -200], [1126.6, -199.4], [1127, -203]].map(p => site(...p as Vec2)), terrain, lift, color(0xa56f5a), 1.5);
  for (const [i, [x, z, lean]] of ([[1145.4, -198.8, 0.5], [1146.4, -198.6, -0.25], [1147.2, -198.2, 0.12], [1148.8, -197.6, -0.1]] as const).entries()) {
    // Four black masts, two of them leaning, one with a green board
    const y = ground(x, z), [e, n] = site(x, z), [f, m] = site(x + lean, z), h = 4.6 + (i % 2) * 0.8;
    for (const [dx, dn] of [[0.12, 0], [0, 0.12]]) { b.trim.quad([e - dx, y - 0.3, -n + dn], [e + dx, y - 0.3, -n - dn], [f + dx, y + h, -m - dn], [f - dx, y + h, -m + dn], iron); b.trim.quad([e + dx, y - 0.3, -n - dn], [e - dx, y - 0.3, -n + dn], [f - dx, y + h, -m + dn], [f + dx, y + h, -m - dn], iron); }
    obstacles.push({ footprint: disc(x, z, 0.2, 6), maxY: y + h });
  }
  { const y = ground(1147.2, -198.2); block(1147.36, -198.25, 1147.84, -198.15, y + 2.2, y + 4.6, lime, false); }

  // Turning circle at the end of Hemlock: a lamp with two arms on a ring of grass
  { const [x, z] = BULB, [e, n] = site(x, z), y = ground(x, z); for (const turn of [0, Math.PI]) addLamppost(b, e, n, y, turn); obstacles.push({ footprint: disc(x, z, 0.2, 6), maxY: y + 6 }); }

  // The wire fence round the empty homes beside 316 Batavia, open at their drives
  for (const line of [[[919.8, -329], [919.8, -320.2]], [[919.8, -315.4], [919.8, -305.2]], [[919.8, -300.4], [919.8, -298.6], [932, -298.4], [1003.4, -297.8], [1003.4, -309.2]], [[1003.4, -314.6], [1003.4, -329.8]], [[1003.4, -335], [1003.4, -339.8]], [[1003.4, -345.8], [1003.4, -357.4]]] as Vec2[][]) wire(line, 1.8, color(0xc4c9ca), 3, 0.016);

  // The empty corner of Columbia and Albert: rough ground behind a wire fence
  addDrapedCap(b.foliage, EMPTY.map(p => site(...p)), terrain, 0.04, color(0x8d8a5c), 2);
  wire([[1020, -404.2], [1020, -434.4], [1031.6, -434.4]], 1.6, steel);
  [[1024, -412, 0.8], [1025.6, -411.4, 0.6], [1032, -424, 0.7], [1050, -410, 0.8], [1052, -409, 0.6]].forEach(([x, z, r], i) => boulder(x, z, r, i));
  for (let i = 0; i < 26; i++) { const x = 1022 + (i * 37) % 60, z = -430 + (i * 53) % 25; if (pointInRing(x, z, EMPTY)) shrub(x, z, 0.4, 0.55, color(0x9a9a58)); }

  // Gravel overflow parking and the community garden above lot 37
  addDrapedCap(b.trim, GRAVEL.map(p => site(...p)), terrain, 0.05, gravel, 2);
  for (let x = 1195; x < 1216; x += 4.4) for (const z of [-340.4, -336.8, -333.2]) if (onMap(x, z, 3)) { const y = ground(x + 1.6, z); block(x, z - 0.6, x + 3.2, z + 0.6, y - 0.2, y + 0.42, timber, true, b.siding); block(x + 0.1, z - 0.5, x + 3.1, z + 0.5, y + 0.4, y + 0.46, color(0x5b4a36), false); for (const s of [0.7, 1.6, 2.5]) addLeafyShrub(b, ...site(x + s, z), y + 0.4, 0.28, 0.45, leaf); }

  // Thick brush at the corner of Columbia and Batavia and beside the drive to 335
  for (const [l, t, r, u] of [[888, -423, 900, -416], [893, -396.6, 903.6, -391.6]]) for (let x = l; x < r; x += 1.5) for (let z = t; z < u; z += 1.5) {
    const k = Math.abs(Math.sin(x * 12.9 + z * 78.2)), [e, n] = site(x + k, z + k);
    if (k > 0.2 && !pavement.inPathMask(e, n, 0xffff, 0.9) && !pavement.inParking(e, n)) shrub(x + k, z + k, 0.7 + k * 0.4, 1.2 + k * 1.1, color(k > 0.6 ? 0x7d8a52 : 0x6b7a45));
  }
  // Flagpole on the lawn at the front of the school
  { const [x, z] = [1251.6, -199], y = ground(x, z); addPrism(b.trim, ...site(x, z), y - 0.2, y + 7.4, 0.07, 0.05, 6, color(0xd9dcdd)); block(x - 0.3, z - 0.3, x + 0.3, z + 0.3, y - 0.2, y + 0.12, concrete); }

  for (const [x, z, dx, dz] of LAMPS) {
    const [e, n] = site(x, z), [f, m] = site(x + dx, z + dz);
    if (pavement.inPathMask(e, n, 0xffff, 0.15) || pavement.inParking(e, n)) continue;
    addLamppost(b, e, n, terrain.heightAt(e, n), Math.atan2(m - n, f - e));
    obstacles.push({ footprint: disc(x, z, 0.16, 6), maxY: terrain.heightAt(e, n) + 6 });
  }
  A08_TREES.forEach(([x, z, h, kind = h < 5.6 ? "young" : "broad"], i) => {
    const [e, n] = site(x, z), y = terrain.heightAt(e, n);
    addTree(b, e, n, y, kind, h, 80211 + i * 17);
    obstacles.push({ footprint: disc(x, z, Math.max(0.14, h * 0.022), 6), maxY: y + h * 0.4 });
  });
  return obstacles;
}
