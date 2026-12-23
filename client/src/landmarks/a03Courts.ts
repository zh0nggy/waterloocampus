import * as THREE from "three";
import type { Building, ParkingLot, Vec2 } from "@wc/shared";
import { ec4Point, ec5Point, eastPlans } from "../a03Access";
import { ec1Court } from "../a03Lots";
import { site } from "../a05Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addDrapedCap, addDrapedStripe, addTree, addWallBox, buildSurveyedTrees, type EastBuckets, type SurveyedTree, type TreeKind } from "./eastShared";

const color = (hex: number) => new THREE.Color(hex);
const STEEL = color(0x9a9d9e), DARK = color(0x33353a), GOLD = color(0xf2c230), CONCRETE = color(0xbdb9ac), LIT = color(0xfff4d6), LEAF = color(0x4c7a35);
/** Along and across the campus grid. */
const U: Vec2 = [0.8944, 0.4472], V: Vec2 = [0.4472, -0.8944];

/** [x, z, kind, scale] in site metres, by building. */
type Planted = [number, number, number, number];
const PLANTED: Planted[] = [
  // EC1
  [562.05, -371.32, 2, 0.755], [562.34, -350.01, 0, 0.893], [561.82, -341.03, 1, 0.581], [552.78, -382.61, 0, 0.651], [524.81, -411.65, 2, 0.814],
  [505.41, -373.58, 0, 0.537], [519.17, -365.94, 1, 0.557], [525.23, -348.67, 2, 0.791], [490.88, -383.13, 1, 0.63],
  // EC2
  [391.62, -271.94, 0, 0.441], [383.05, -282.14, 1, 0.452], [345.04, -282.36, 2, 0.804], [344.62, -263.05, 0, 0.529], [344.23, -256.74, 1, 0.425],
  // EC5: conifers along the court, broadleaves by the service walk and on the bend
  [493.16, -345, 2, 0.477], [494.57, -342.25, 2, 0.421], [496.15, -339.46, 2, 0.503], [496.76, -336.17, 2, 0.381], [497.28, -333.35, 2, 0.461], [497.72, -330.17, 2, 0.541],
  [474.83, -352.4, 0, 0.348], [479.97, -353.73, 1, 0.263], [455.5, -290.32, 0, 0.616], [448.81, -289.88, 1, 0.469], [434.85, -305.72, 0, 0.526],
];
const TREES: SurveyedTree[] = [
  ...PLANTED.map(([x, z, kind, scale]): SurveyedTree => ({ e: site(x, z)[0], n: site(x, z)[1], kind: (["broad", "young", "spruce"] as TreeKind[])[kind], h: 4.5 + 10 * scale, note: "Hanzpo" })),
  ...([[5.478, 35.631, 0.405], [17.998, 37.22, 0.562], [24.492, 36.493, 0.621], [80.735, 23.701, 0.487], [80.855, 31.885, 0.349]] as const).map(([u, v, s]): SurveyedTree => {
    const [e, n] = ec4Point(u, v);
    return { e, n, kind: s > 0.5 ? "broad" : "young", h: 4.5 + 10 * s, note: "Hanzpo" };
  }),
  // Verges along Columbia and Phillip, from Street View (May 2025)
  ...([[120, 639.5, "young", 7.5], [143, 650.6, "broad", 8.5], [166, 661.8, "broad", 8], [189, 673, "young", 7.5], [212, 684.2, "broad", 8.5], [55, 607.5, "broad", 8.8], [36, 598, "broad", 9],
    [288.5, 606, "pine", 13.5], [278.5, 626, "broad", 9.5], [268.5, 646, "pine", 14], [254, 675, "broad", 8]] as [number, number, TreeKind, number][]).map(([e, n, kind, h]) => ({ e, n, kind, h, note: "Street View 2025-05" })),
];

/** Lamps with two heads over the double rows. */
const TWIN_LAMPS: Vec2[] = [[341.207, -211.314], [375.362, -211.238], [405.913, -210.143], [440.02, -209.744], [440.374, -246.281], [406.091, -246.667],
  [432.648, -272.817], [468.07, -267.072], [496.802, -266.867], [524.607, -266.635], [559.963, -253.07], [560.086, -207.39]];
/** Single lamps and post lamps, as [x, z, bearing of the arm]. */
const LAMPS: [number, number, number][] = [[388.33, -237.545, 0], [344.97, -268.134, -Math.PI / 2], [344.82, -255.127, -Math.PI / 2]];
const GLOBES: Vec2[] = [[488.316, -348.823], [490.442, -343.885], [446.045, -310.756], [453.626, -303.212]];
const CHARGERS: Vec2[] = [[370.681, -237.712], [376.198, -237.657], [381.642, -237.602], [523.736, -213.245], [526.537, -213.222], [529.369, -213.215]];

/** Condenser yards outside EC5's receiving court, in its plan: [u0, v0, u1, v1]. The
 * second stops short of the walk to the receiving door. */
export const EC5_YARDS: [number, number, number, number][] = [[58, 27.9, 61.5, 37.1], [58, 43.7, 61.5, 53.6]];

export function buildA03Courts(buckets: EastBuckets, pavement: PavementIndex, terrain: Terrain, buildings: Building[], lots: ParkingLot[]): Obstacle[] {
  const obstacles: Obstacle[] = [], lift = terrain.parkingLift;
  const ground = ([e, n]: Vec2) => terrain.heightAt(e, n) + (pavement.inParking(e, n) ? lift : 0);
  /** Box on the campus grid unless given its own facing. */
  const box = ([e, n]: Vec2, y: number, h: number, along: number, deep: number, c: THREE.Color, face: Vec2 = V) =>
    addWallBox(buckets.trim, e, n, ...face, y, y + h, along, deep, c);
  const solid = ([e, n]: Vec2, along: number, deep: number, maxY: number, [nx, ny]: Vec2 = V) => {
    const at = (a: number, d: number): Vec2 => [e - ny * a + nx * d, n + nx * a + ny * d];
    obstacles.push({ footprint: [at(-along / 2, -deep / 2), at(along / 2, -deep / 2), at(along / 2, deep / 2), at(-along / 2, deep / 2)], maxY });
  };

  // Clay pavers in front of EC1's glazed hall.
  const { base } = eastPlans.w43325856, terrace = [base[10], base[11], base[12], base[9]], clay = color(0xc07a58), pale = color(0xe3c9b4);
  addDrapedCap(buckets.paint, terrace, terrain, lift + 0.02, clay);
  const across = (t: number, s: number): Vec2 => [0, 1].map(k => (terrace[0][k] * (1 - s) + terrace[1][k] * s) * (1 - t) + (terrace[3][k] * (1 - s) + terrace[2][k] * s) * t) as Vec2;
  for (const t of [0.25, 0.5, 0.75]) addDrapedStripe(buckets.paint, ...across(t, 0), ...across(t, 1), 0.03, terrain, lift + 0.026, pale);
  for (let k = 1; k < 7; k++) addDrapedStripe(buckets.paint, ...across(0, k / 7), ...across(1, k / 7), 0.03, terrain, lift + 0.026, pale);

  // Flags on the kerbed island north of the accessible bays.
  const island = [[655, -74], [909, -74], [909, -37], [655, -37]].map(([u, v]) => site(...ec1Court(u, v)));
  addDrapedCap(buckets.paint, island, terrain, lift + 0.03, color(0x86ae52));
  island.forEach((a, i) => {
    const b = island[(i + 1) % 4], len = Math.hypot(b[0] - a[0], b[1] - a[1]), mid: Vec2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    box(mid, ground(mid) - 0.1, 0.2, len + 0.2, 0.2, color(0xc2c4c0), [(b[1] - a[1]) / len, (a[0] - b[0]) / len]);
  });
  [[688, 9.4], [741, 10.35], [828, 9.4]].forEach(([u, h], i) => {
    const p = site(...ec1Court(u, -55)), y = ground(p), [e, n] = p;
    buckets.trim.prism(e, n, y - 0.2, y + 0.35, 0.36, 0.34, 8, CONCRETE, true);
    buckets.trim.prism(e, n, y + 0.3, y + h, 0.07, 0.05, 8, color(0xc9cdc9), true);
    const red = color(0xc8262c), white = color(0xf4f1ea), parts = i === 1 ? [red, white, red] : i ? [DARK, GOLD, DARK] : [red, red, white];
    parts.forEach((c, k) => box([e + U[0] * (0.36 + k * 0.6), n + U[1] * (0.36 + k * 0.6)], y + h - 1.15, 1.05, 0.6, 0.03, c));
    solid(p, 0.5, 0.5, y + 2);
  });

  // Bike hoops beside EC1's hall and on the pad east of EC2.
  const hoop = (p: Vec2, face: Vec2) => {
    const y = ground(p), side = (d: number): Vec2 => [p[0] - face[1] * d, p[1] + face[0] * d];
    for (const d of [-0.36, 0.36]) box(side(d), y - 0.05, 0.85, 0.05, 0.05, STEEL, face);
    box(p, y + 0.76, 0.05, 0.77, 0.05, STEEL, face);
  };
  const court = site(...ec1Court(676, 200)), wing = site(...ec1Court(874, 200)), run = Math.hypot(wing[0] - court[0], wing[1] - court[1]);
  const beside: Vec2 = [(wing[0] - court[0]) / run, (wing[1] - court[1]) / run];
  for (const u of [676, 874]) for (const v of [194, 208]) hoop(site(...ec1Court(u, v)), beside);
  for (let i = 0; i < 8; i++) hoop(site(392.38, -265.88 + i * 1.052 + (i > 3 ? 0.36 : 0)), V);

  // Cedar-screened condensers.
  const cedar = color(0xa8683a), gap = color(0x4a2f1f);
  for (const [u0, v0, u1, v1] of EC5_YARDS) {
    const mid = ec5Point((u0 + u1) / 2, (v0 + v1) / 2), y = Math.min(...[[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => ground(ec5Point(u, v))));
    const top = Math.max(...[[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => ground(ec5Point(u, v)))) + 2.8, wide = u1 - u0, long = v1 - v0;
    for (const [u, v, len, face] of [[u0, (v0 + v1) / 2, long, U], [u1, (v0 + v1) / 2, long, U], [(u0 + u1) / 2, v0, wide, V], [(u0 + u1) / 2, v1, wide, V]] as [number, number, number, Vec2][]) {
      const p = ec5Point(u, v);
      box(p, y - 0.2, top - y + 0.2, len, 0.1, gap, face);
      const slats = Math.round(len / 0.62);
      for (let k = 0; k < slats; k++) {
        const d = (k + 0.5) / slats * len - len / 2;
        box([p[0] - face[1] * d, p[1] + face[0] * d], y - 0.1, top - y + 0.1, len / slats - 0.13, 0.16, cedar, face);
      }
      box(p, top, 0.09, len + 0.18, 0.2, STEEL, face);
    }
    for (let v = v0 + 1.6; v < v1 - 1; v += 2.35) {
      const p = ec5Point((u0 + u1) / 2, v);
      box(p, y + 0.1, top - y - 0.25, 2.5, 2.1, STEEL);
      buckets.trim.prism(...p, top - 0.15, top + 0.12, 0.85, 0.85, 12, DARK, true);
    }
    solid(mid, wide + 0.2, long + 0.2, top);
  }

  // Building signs: a slab on the terminal walk, a panel on EC4's splay.
  const sign = (p: Vec2, face: Vec2, y: number, w: number, h: number) => {
    const out = (d: number): Vec2 => [p[0] + face[0] * d, p[1] + face[1] * d];
    box(p, y, h, w, 0.13, DARK, face);
    box(out(0.075), y + 0.05, h * 0.13, w * 0.94, 0.02, GOLD, face);
    box(out(0.075), y + h * 0.76, h * 0.035, w * 0.94, 0.02, GOLD, face);
    box(out(0.075), y + h * 0.5, h * 0.17, w * 0.62, 0.02, color(0xf4f2ea), face);
    box(out(0.075), y + h * 0.85, h * 0.06, w * 0.8, 0.02, color(0xf4f2ea), face);
  };
  const facing = (a: number): Vec2 => { const [e, n] = site(0, 0), [x, y] = site(Math.sin(a), Math.cos(a)), l = Math.hypot(x - e, y - n); return [(x - e) / l, (y - n) / l]; };
  const totem = site(446.588, -311.541), foot = ground(totem), front = facing(-0.8422);
  box(totem, foot - 0.2, 0.5, 1.2, 0.3, CONCRETE, front);
  sign(totem, front, foot + 0.25, 1.09, 2.35);
  solid(totem, 1.2, 0.35, foot + 2.5, front);
  const splay = ec4Point(34.25, 1.5), slant = facing(-0.00458 + Math.PI - Math.atan2(3.171, 2.979));
  sign([splay[0] + slant[0] * 0.14, splay[1] + slant[1] * 0.14], slant, terrain.heightAt(...ec4Point(38.8, 1)) + lift + 0.45, 1.05, 2);

  // Lamps
  const post = (p: Vec2, h: number, size: number, base = 0.26) => {
    const y = ground(p);
    buckets.trim.prism(...p, y - 0.2, y + 0.55, base, base, 8, CONCRETE, true);
    buckets.trim.prism(...p, y + 0.5, y + h, size, size, 6, color(0x4b4f52), true);
    solid(p, base * 2, base * 2, y + 2.2);
    return y + h;
  };
  for (const [x, z] of TWIN_LAMPS) {
    const p = site(x, z), y = post(p, 8.3, 0.08);
    box(p, y - 0.06, 0.09, 1.1, 0.09, color(0x4b4f52));
    for (const s of [-0.7, 0.7]) {
      const q: Vec2 = [p[0] + U[0] * s, p[1] + U[1] * s];
      box(q, y - 0.05, 0.12, 0.48, 0.32, color(0x4b4f52));
      buckets.glow.box(q[0], y - 0.07, -q[1], 0.4, 0.03, 0.26, Math.atan2(U[1], U[0]), LIT);
    }
  }
  for (const [x, z, a] of LAMPS) {
    const p = site(x, z), y = post(p, 6, 0.07), arm = facing(a), q: Vec2 = [p[0] + arm[0] * 0.5, p[1] + arm[1] * 0.5];
    box(q, y - 0.08, 0.15, 0.28, 1, color(0x4b4f52), arm);
    buckets.glow.box(q[0], y - 0.1, -q[1], 0.6, 0.03, 0.22, Math.atan2(arm[1], arm[0]), LIT);
  }
  for (const at of GLOBES) {
    const p = site(...at), y = post(p, 3.85, 0.06, 0.18);
    buckets.glow.prism(...p, y, y + 0.28, 0.26, 0.26, 10, LIT, true);
    buckets.trim.prism(...p, y + 0.28, y + 0.38, 0.3, 0.3, 10, DARK, true);
  }

  // Car chargers at the kerbs south of EC2 and beside the bus lane.
  CHARGERS.forEach((at, i) => {
    const p = site(...at), y = ground(p);
    box(p, y - 0.1, 1.1, 0.18, 0.16, STEEL);
    box(p, y + 0.95, 0.6, 0.3, 0.26, i < 3 ? DARK : color(0x4f8089));
    box([p[0] + V[0] * 0.14, p[1] + V[1] * 0.14], y + 1.25, 0.16, 0.2, 0.03, color(0x9ed0cc));
    solid(p, 0.35, 0.3, y + 1.55);
  });

  // Planters beside EC4's lobby and the standby cabinet behind it.
  [18.963, 27.812, 49.781, 58.71].forEach((u, i) => {
    const p = ec4Point(u, 1.75), y = ground(p);
    box(p, y - 0.25, 0.55, 2.98, 2.3, color(0xb5a998));
    box(p, y + 0.28, 0.05, 2.7, 2.05, color(0x5b4637));
    addTree(buckets, ...p, y + 0.3, "young", 5.4, 7013 + i * 41);
    solid(p, 2.98, 2.3, y + 0.35);
  });
  const cabinet = ec4Point(12.833, 35.431), cy = ground(cabinet);
  box(cabinet, cy - 0.2, 0.4, 4.2, 3, CONCRETE);
  box(cabinet, cy + 0.2, 1.4, 3.04, 1.44, color(0xcfc4a8));
  box(cabinet, cy + 1.58, 0.08, 3.12, 1.52, color(0xe6dcc0));
  for (let k = 0; k < 5; k++) box([cabinet[0] - U[0] * 0.85 + V[0] * 0.73, cabinet[1] - U[1] * 0.85 + V[1] * 0.73], cy + 0.5 + k * 0.17, 0.09, 0.9, 0.04, DARK);
  solid(cabinet, 3.1, 1.5, cy + 1.6);

  // Low planting under EC5's curved windows and along the court.
  const shrubs: Vec2[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i < 9 ? 150.77 + i * 3.01 : 104.1 + (i - 9) * 3.1) * Math.PI / 180;
    shrubs.push([470.14 + 27.151 * Math.cos(a), -327.27 + 27.151 * Math.sin(a)]);
  }
  for (const [x, z, u, v, n] of [[471.06, -298.5, 478.14, -298.51, 6], [480.96, -299.49, 491.43, -299.49, 8], [470.44, -346.49, 470.54, -338.21, 6], [472.03, -336.42, 474.28, -334.3, 3], [480.89, -327.88, 488.55, -327.89, 6]]) {
    for (let i = 0; i < n; i++) shrubs.push([x + (u - x) * i / (n - 1), z + (v - z) * i / (n - 1)]);
  }
  shrubs.forEach((at, i) => {
    const p = site(...at), size = 0.42 + 0.09 * Math.sin(i * 2.1);
    if (pavement.inParking(...p) || pavement.concretePads.some(ring => inside(p, ring))) return;
    const y = terrain.heightAt(...p);
    buckets.foliage.prism(...p, y - 0.05, y + size, size * 0.8, size * 1.15, 6, LEAF, true);
    buckets.foliage.prism(...p, y + size, y + size * 1.7, size * 1.15, size * 0.4, 6, LEAF.clone().multiplyScalar(1.15), true);
  });

  buildSurveyedTrees(TREES, buckets, pavement, terrain, buildings, lots, 43300);
  return obstacles;
}

function inside([x, y]: Vec2, ring: Vec2[]): boolean {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i], [c, d] = ring[j];
    if (b > y !== d > y && x < (c - a) * (y - b) / (d - b) + a) hit = !hit;
  }
  return hit;
}
