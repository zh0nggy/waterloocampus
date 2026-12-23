import type { Vec2 } from "@wc/shared";
import { a04Flights } from "../a04Site";
import { a06Flights, GARDEN, GARDEN_RING, society } from "../a06Site";
import { site, toSite } from "../a05Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addBoardFence } from "./a05Lots";
import { addPrism, color } from "./a05Shell";
import { addFlatCap, addRingWalls, addTree, type EastBuckets, type TreeKind } from "./eastShared";

// Fenwick's raised garden, stair rails and planting between Phillip,
// Columbia and Lester. Positions are in site metres.

const timber = color(0xb79a78), soil = color(0x54483a), steel = color(0x5e6466), wallCol = color(0xb6afa5), lawn = color(0x7fa653);

/** Planters as [west, north, east, south, bench side]. */
const BEDS: [number, number, number, number, (-1 | 1)?][] = [
  [660.6, -213.5, 662.4, -209.7], [664.4, -206.2, 668.5, -201.6], [671.1, -212.3, 675.5, -207.9],
  [668.5, -199.3, 672.9, -197.1, 1], [677.6, -199.3, 682, -197.1, 1], [686.5, -199.4, 691, -197.1, 1],
  [664.3, -186.1, 668.7, -181.9, -1], [660.6, -179.8, 662.4, -175.4], [670.9, -179.8, 687.9, -175.4, -1],
  [691.7, -186.2, 696.1, -181.9, -1], [697.1, -186.2, 701.3, -175.4, -1], [701.3, -179.8, 705.7, -175.4],
  [707.4, -186.2, 710, -175.4], [710.1, -212, 712.2, -203],
];
/** Lawn panels set into the paving. */
export const GARDEN_LAWNS: Vec2[][] = [
  [[670.9, -193.8], [670.9, -184.1], [687.9, -184.1], [687.9, -193.8]],
  [[697.2, -212.5], [697.2, -202], [701.2, -202], [701.2, -208], [708, -208], [708, -212.5]],
];
const GAZEBO = { x: 679.83, z: -203.69, r: 2.11 };

/** Trees as [x, z, height, kind]. */
const TREES: [number, number, number, TreeKind][] = [
  // WCRI lawns
  [615.9, -228.1, 9, "spruce"], [620.2, -222.7, 7.6, "broad"], [619.6, -215.6, 7, "broad"], [618.4, -210.8, 9, "spruce"], [617.9, -205.9, 6, "broad"], [616.5, -200.4, 5, "young"],
  [616.8, -188.6, 9.4, "spruce"], [618.1, -184.6, 11, "spruce"], [621.6, -180.7, 11.5, "spruce"], [626.8, -181.8, 6.2, "broad"], [627.4, -170.4, 5.8, "broad"], [624.8, -168.6, 5.4, "young"],
  [622.1, -163.4, 9.7, "spruce"], [626.4, -156.8, 11.5, "spruce"], [631.2, -152.4, 7, "broad"], [649.6, -207.1, 4.2, "young"], [654.6, -197.8, 5.5, "broad"],
  // Garden
  [666.3, -203.9, 4.2, "young"], [673.3, -210.4, 4, "young"], [673.3, -177.7, 4.1, "young"], [681.9, -177.7, 3.8, "young"], [685.4, -177.5, 4.7, "young"], [699.2, -183.6, 4.4, "young"], [708.8, -182, 4.7, "young"], [711.1, -205.5, 4.5, "young"],
  // Columbia rows
  [740.8, -431.6, 4, "young"], [763.9, -432.6, 3.8, "young"], [781, -430.2, 4.8, "young"], [784.5, -421.3, 8.6, "broad"], [744.1, -407.1, 8.2, "broad"], [757.2, -407.6, 8, "broad"],
  [748.6, -331, 6, "broad"], [748.3, -295.3, 7.4, "broad"], [709.4, -291.8, 8, "broad"], [705.1, -283, 8.4, "broad"], [713.4, -255.7, 5.4, "broad"], [734.2, -255.4, 5.8, "broad"],
  // Lester: young trees between the sidewalk and the apartments
  [786.8, -392.3, 6.4, "broad"], [787.8, -348.3, 8.2, "broad"], [788.3, -361.4, 7, "broad"], [790, -332.4, 4, "young"], [789, -302, 6, "broad"],
  [793.4, -314.8, 4.2, "young"], [794.4, -285.8, 5.9, "young"], [794.8, -270.6, 5, "young"], [794.9, -262.6, 4.7, "young"], [795.2, -249.8, 4.1, "young"], [795.6, -240.5, 5.3, "young"], [796, -231.3, 4.3, "young"],
  [796.1, -216.6, 5.2, "young"], [796.4, -206.9, 4.6, "young"], [797.3, -184.7, 5, "young"], [798, -160.3, 4.7, "young"], [798.4, -151.3, 5.6, "young"], [798.8, -141.7, 4.6, "young"],
  // Lester, east side
  [818.7, -432, 5.1, "young"], [825.8, -432.4, 5.8, "young"], [817.2, -370, 10.3, "broad"], [818, -325.1, 5.9, "young"], [818.2, -293.4, 4.9, "young"], [818.4, -288.6, 4.1, "young"],
  [839.5, -392.5, 6.4, "broad"], [842.3, -379.2, 10.6, "broad"], [841.5, -364.6, 13.2, "broad"], [842.6, -347.5, 12.8, "broad"], [841.3, -328.2, 7.4, "broad"], [839.6, -298.2, 5.3, "broad"],
];
/** Clipped hedges as [x0, z0, x1, z1, height]. */
const HEDGES: [number, number, number, number, number][] = [
  [781, -412.5, 783.4, -412.5, 0.9], [747.7, -385, 748.4, -351, 0.95], [747, -305.2, 747.5, -288.9, 0.9], [713.7, -276.2, 715.9, -276.2, 0.85],
];

export function buildA06Grounds(b: EastBuckets, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], lift = terrain.parkingLift;
  const ground = (x: number, z: number) => terrain.heightAt(...site(x, z));
  const rect = (l: number, t: number, r: number, s: number): Vec2[] => [site(l, t), site(l, s), site(r, s), site(r, t)];
  const block = (l: number, t: number, r: number, s: number, y0: number, y1: number, col = timber, solid = true) => {
    const ring = rect(l, t, r, s);
    addRingWalls(b.trim, ring, y0, y1, col);
    addFlatCap(b.trim, ring, y1, col);
    if (solid) obstacles.push({ footprint: ring, maxY: y1 });
  };

  // Garden paving, then the wall that holds it above the lawns.
  pavement.concretePads.push(GARDEN_RING.map(([x, z]) => site(x + (x < 661 ? 0.25 : 0), z - (z > -172 ? 0.25 : 0))));
  for (const ring of GARDEN_LAWNS) addFlatCap(b.trim, ring.map(p => site(...p)), GARDEN + 0.1, lawn);
  const edges: [Vec2, Vec2][] = [
    [[660.17, -230.8], [660.17, -192.42]], [[660.17, -190.98], [660.17, -171.4]], [[660.1, -171.44], [678.48, -171.44]], [[681.26, -171.44], [682.1, -171.44]],
  ];
  for (const [[l, t], [r, s]] of edges) {
    const wide = r - l > s - t, n = Math.max(1, Math.ceil(Math.hypot(r - l, s - t) / 4));
    let low = Infinity;
    for (let i = 0; i <= n; i++) low = Math.min(low, wide ? ground(l + (r - l) * i / n, s + 0.6) : ground(l - 0.6, t + (s - t) * i / n));
    // The outer face covers the kerb around the paving.
    const [w, d] = wide ? [0, 0.17] : [0.17, 0];
    block(l - 2.4 * w, t - d, r + w, s + 2.4 * d, low - 0.6, GARDEN + 0.12, wallCol, false);
    addRail(b, site(l, t), site(r, s), GARDEN + 0.12, GARDEN + 0.12, 1.02, steel, 1.5, 0.035);
    obstacles.push({ footprint: rect(l - 0.17 - 1.4 * w, t - 0.17, r + 0.17, s + 0.17 + 1.4 * d), maxY: GARDEN + 1.1 });
  }
  BEDS.forEach(([l, t, r, s, bench], i) => {
    block(l, t, r, s, GARDEN - 0.05, GARDEN + 0.62);
    addFlatCap(b.trim, rect(l + 0.14, t + 0.14, r - 0.14, s - 0.14), GARDEN + 0.635, soil);
    if (bench) {
      const run = Math.min(3.2, r - l - 0.3) / 2, x = (l + r) / 2, z = bench > 0 ? s : t - 0.45;
      block(x - run, z, x + run, z + 0.45, GARDEN, GARDEN + 0.46, color(0xd0b997));
    }
    const nx = Math.max(1, Math.round((r - l) / 1.6)), nz = Math.max(1, Math.round((s - t) / 1.6));
    for (let u = 0; u < nx; u++) for (let v = 0; v < nz; v++) if ((u * 3 + v * 5 + i) % 4) {
      addLeafyShrub(b, ...site(l + (r - l) * (u + 0.5) / nx, t + (s - t) * (v + 0.5) / nz), GARDEN + 0.6, 0.42, 0.55, color([0x4d7a3c, 0x6b8c45, 0x7a7f4e][(u + v + i) % 3]));
    }
  });
  // Two picnic tables.
  for (const [x, z] of [[666, -198.4], [684, -204.2]]) {
    block(x - 0.4, z - 0.9, x + 0.4, z + 0.9, GARDEN + 0.68, GARDEN + 0.76);
    for (const side of [-0.75, 0.75]) block(x + side - 0.14, z - 0.9, x + side + 0.14, z + 0.9, GARDEN + 0.4, GARDEN + 0.46);
    for (const end of [-0.6, 0.6]) block(x - 0.7, z + end - 0.05, x + 0.7, z + end + 0.05, GARDEN, GARDEN + 0.4, timber, false);
  }
  // Gazebo, open on its east and west sides.
  const corner = (i: number, r: number): Vec2 => {
    const a = Math.PI / 8 + i * Math.PI / 4;
    return site(GAZEBO.x + Math.cos(a) * r, GAZEBO.z + Math.sin(a) * r);
  };
  const [ge, gn] = site(GAZEBO.x, GAZEBO.z), roof = color(0x6b6259);
  for (let i = 0; i < 8; i++) {
    const [e, n] = corner(i, GAZEBO.r), p = corner(i, GAZEBO.r + 0.35), q = corner(i + 1, GAZEBO.r + 0.35);
    addPrism(b.trim, e, n, GARDEN, GARDEN + 2.45, 0.07, 0.07, 6, timber, false);
    b.roof.tri([q[0], GARDEN + 2.4, -q[1]], [p[0], GARDEN + 2.4, -p[1]], [ge, GARDEN + 3.5, -gn], roof);
    b.trim.tri([p[0], GARDEN + 2.4, -p[1]], [q[0], GARDEN + 2.4, -q[1]], [ge, GARDEN + 2.4, -gn], timber);
    if (i !== 3 && i !== 7) {
      const next = corner(i + 1, GAZEBO.r);
      addRail(b, [e, n], next, GARDEN, GARDEN, 0.9, timber, 0.3);
      const d: Vec2 = [(next[0] - e) * 0.02, (next[1] - n) * 0.02];
      obstacles.push({ footprint: [[e - d[1], n + d[0]], [next[0] - d[1], next[1] + d[0]], [next[0] + d[1], next[1] - d[0]], [e + d[1], n - d[0]]], maxY: GARDEN + 0.95 });
    }
  }

  // Rails beside every stair with four or more steps.
  const own = terrain.a05Steps?.flights.slice(-a06Flights.length - a04Flights.length, -a04Flights.length) ?? [];
  for (const { origin: [e, n], dir: [u, v], half, top, foot, length, landing } of own) {
    if (top - foot < 0.6) continue;
    for (const side of [-1, 1]) {
      const at = (s: number): Vec2 => [e + s * u - side * (half - 0.05) * v, n + s * v + side * (half - 0.05) * u];
      addRail(b, at(0), at(length), top, foot + 0.12, 0.95, steel, 1.2, 0.03);
      if (landing > 1) addRail(b, at(-landing + 0.1), at(0), top, top, 0.95, steel, 1.2, 0.03);
    }
  }

  // Board fences along the property lines behind Lester and beside Society.
  const fromSociety = (x: number, z: number) => toSite(...society.point(x, z));
  for (const line of [
    [[748.42, -404.13], [752.21, -252.57], [752.27, -198.73], [755.3, -120]], [[682.2, -254.26], [680.95, -299.63], [715.84, -299.34]],
  ] as Vec2[][]) obstacles.push(...addBoardFence(b, terrain, line));
  for (const line of [[fromSociety(13.22, 3.4), fromSociety(13.22, 128.6)], [fromSociety(-17.67, 24.6), fromSociety(-17.67, 30.3)]]) obstacles.push(...addBoardFence(b, terrain, line, 1.4));
  // Steel fence at the top of the bank between ICON's ramp and the WCRI drive.
  for (const [[x0, z0], [x1, z1]] of [[[618.6, -253.63], [681.98, -254.14]], [[681.98, -254.14], [752.05, -252.57]]]) {
    const n = Math.round((x1 - x0) / 2.44);
    for (let i = 0; i < n; i++) {
      const at = (t: number) => site(x0 + (x1 - x0) * t / n, z0 + (z1 - z0) * t / n), p = at(i), q = at(i + 1);
      addRail(b, p, q, terrain.heightAt(...p), terrain.heightAt(...q), 1.7, color(0x26282a), 0.4, 0.012);
      const d: Vec2 = [-(q[1] - p[1]) * 0.02, (q[0] - p[0]) * 0.02];
      obstacles.push({ footprint: [[p[0] + d[0], p[1] + d[1]], [p[0] - d[0], p[1] - d[1]], [q[0] - d[0], q[1] - d[1]], [q[0] + d[0], q[1] + d[1]]], maxY: terrain.heightAt(...p) + 1.7 });
    }
  }
  // Rental office board at the first row.
  {
    const y = ground(721.9, -432.6);
    for (const x of [720.8, 723]) block(x - 0.06, -432.66, x + 0.06, -432.54, y - 0.4, y + 1.7, color(0xe4e2da));
    block(720.8, -432.65, 723, -432.55, y + 0.5, y + 1.6, color(0xe6cf4a), false);
    block(720.8, -432.67, 723, -432.53, y + 1.05, y + 1.35, color(0x5c3f7a), false);
  }

  // Address sign at the north drive.
  const sign = { x: 616.33, z: -232.28 }, y = ground(sign.x, sign.z);
  for (const z of [-1.27, 1.27]) block(sign.x - 0.07, sign.z + z - 0.07, sign.x + 0.07, sign.z + z + 0.07, y - 0.4, y + 1.77, color(0x344848));
  block(sign.x - 0.06, sign.z - 1.24, sign.x + 0.06, sign.z + 1.24, y + 0.98, y + 1.68, color(0x2d4844));
  const line = (z0: number, z1: number, lo: number, hi: number) => block(sign.x - 0.08, sign.z + z0, sign.x + 0.08, sign.z + z1, y + lo, y + hi, color(0xe8e5df), false);
  line(-1.05, -0.5, 1.26, 1.52);
  line(-0.3, 1.0, 1.32, 1.46);
  line(-1.18, 1.18, 1.1, 1.13);

  HEDGES.forEach(([x0, z0, x1, z1, h]) => {
    const [e, n] = site((x0 + x1) / 2, (z0 + z1) / 2), [p, q] = [site(x0, z0), site(x1, z1)], count = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 6);
    const yaw = Math.atan2(q[1] - p[1], q[0] - p[0]), length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count, x = p[0] + (q[0] - p[0]) * t, m = p[1] + (q[1] - p[1]) * t, base = terrain.heightAt(x, m);
      b.foliage.box(x, base + h / 2 - 0.15, -m, length / count + 0.02, h + 0.3, 0.75, yaw, color(0x4d7a3c));
    }
    const [c, s] = [Math.cos(yaw) * length / 2, Math.sin(yaw) * length / 2], [cx, sy] = [-Math.sin(yaw) * 0.38, Math.cos(yaw) * 0.38];
    obstacles.push({ footprint: [[e - c - cx, n - s - sy], [e + c - cx, n + s - sy], [e + c + cx, n + s + sy], [e - c + cx, n - s + sy]], maxY: terrain.heightAt(e, n) + h });
  });
  TREES.forEach(([x, z, h, kind], i) => {
    const [e, n] = site(x, z), garden = x > 660 && x < 713 && z > -217 && z < -171;
    addTree(b, e, n, garden ? GARDEN + 0.55 : terrain.heightAt(e, n), kind, h, 61000 + i * 17);
    obstacles.push({ footprint: [[e - 0.15, n - 0.15], [e + 0.15, n - 0.15], [e + 0.15, n + 0.15], [e - 0.15, n + 0.15]], maxY: terrain.heightAt(e, n) + 2 + lift });
  });
  return obstacles;
}

/** Whether loose grass should stay off this point. */
export function onA06Garden(e: number, n: number): boolean {
  const [x, z] = toSite(e, n);
  return x > 659.8 && x < 713.4 && z > -231 && z < -171;
}
/** Older tree and lamp positions that the plan above replaces. */
export function inA06Planting(e: number, n: number): boolean {
  const [x, z] = toSite(e, n);
  return z > -434 && z < -139 && (x > 611 && x < 660 && z > -253 || x > 700 && x < 803);
}
