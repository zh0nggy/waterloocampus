import { addRail } from "./a05Homes";
import { addPrism } from "./a05Shell";
import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { bankLevel, CHUTE, CHUTE_LEVEL, COURT_EDGE, EAST_LEVEL, phillipLevel, plazaRamp, WALL_WEST } from "../a05Grade";
import { BLAIR_STREET, ELORA_STREET, GATE_LANDING, GATE_STREET, ISLAND_BEDS, PLANTERS, REZ_COURT, site, SITE_EAST } from "../a05Site";
import type { Obstacle } from "../collision";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addTree, type EastBuckets } from "./eastShared";

// Phillip Square: the paved frontage of Rez-One, the stepped beds beside
// its stairs, and the pole line along the east side of Phillip.
const col = (hex: number) => new THREE.Color(hex);
const smoke = col(0x34373b), concrete = col(0xb0aa9c), stone = col(0xc4c0b5), soil = col(0x5b4d3d), block = col(0x968e80), hoop = col(0x2c4a85), timber = col(0x6d5a48);
const metal = col(0x828986), wire = col(0x2f3133), pale = col(0xe6e3da), badge = col(0xb02233);
const leaves = [0x4f7040, 0x5d7c48, 0x466638].map(col);
const YAW = Math.atan2(SITE_EAST[1], SITE_EAST[0]);

/** Beds beside the stairs as [x, z, width, depth, bottom, top]. They stand against the walls below. */
const TERRACE_BEDS: [number, number, number, number, number, number][] = [
  [626.6, 12.1, 4.42, 5.3, GATE_STREET, GATE_STREET + 0.83], [631.13, 12.1, 4.45, 5.3, GATE_STREET, GATE_LANDING + 0.58],
  [639.95, 11.9, 12.6, 5.2, GATE_LANDING - 0.6, REZ_COURT + 0.4], [648.72, 11.65, 4.56, 5.2, GATE_LANDING - 0.6, REZ_COURT + 0.5],
  [631.2, 22.45, 4.2, 7.5, GATE_STREET, GATE_STREET + 0.83],
];
export interface Wall { from: Vec2; to: Vec2; base: number; top: [number, number]; rail?: boolean; thick?: number }
/** Walls wherever two levels meet: around the gate, Blair's north stair and chute, and beside the trail. */
export const RETAINING_WALLS: Wall[] = (() => {
  const { stairs, gate, lawn, landing: [north, south], top } = COURT_EDGE, court = REZ_COURT + 0.2, [west, cn, east, cs] = CHUTE;
  const bank = (x: number) => bankLevel(x) + 0.25;
  return [
    { from: [gate, 7.35], to: [gate, north], base: GATE_STREET, top: [court, court], rail: true },
    { from: [gate, north - 0.25], to: [gate, 15.3], base: GATE_STREET, top: [GATE_LANDING + 0.25, GATE_LANDING + 0.25] },
    { from: [gate, 18.42], to: [gate, 26.5], base: GATE_STREET, top: [GATE_LANDING + 0.25, GATE_LANDING + 0.25], rail: true },
    { from: [gate, north], to: [top + 0.25, north], base: GATE_LANDING, top: [court, court] },
    { from: [lawn, south], to: [top + 0.25, south], base: GATE_LANDING, top: [court, court], rail: true },
    { from: [lawn, south - 0.25], to: [lawn, 26.5], base: GATE_LANDING, top: [court, court], rail: true },
    { from: [stairs, -33.8], to: [stairs, -31.5], base: BLAIR_STREET, top: [court, court], rail: true },
    { from: [634, cs], to: [east + 0.3, cs], base: CHUTE_LEVEL, top: [bank(634), court] },
    { from: [east + 0.3, cs], to: [stairs + 0.3, cs], base: CHUTE_LEVEL, top: [court, court], rail: true },
    { from: [west - 6, cn], to: [west, cn], base: CHUTE_LEVEL, top: [bank(west - 6), bank(west)] },
    { from: [west, cn], to: [east + 0.3, cn], base: CHUTE_LEVEL, top: [bank(west), court] },
    { from: [east, cn - 0.3], to: [east, cs + 0.3], base: CHUTE_LEVEL, top: [court, court], rail: true },
    { from: WALL_WEST[0], to: WALL_WEST[1], base: EAST_LEVEL, top: [phillipLevel(85.6) + 0.25, phillipLevel(109.6) + 0.25], rail: true },
    { from: [WALL_WEST[1][0] + 0.25, 109.6], to: [593.2, 109.6], base: EAST_LEVEL, top: [plazaRamp(113, 599.2) + 0.25, plazaRamp(113, 593.2) + 0.25], rail: true },
  ];
})();
// Trees in the beds as [x, z, soil level].
const BED_TREES: [number, number, number][] = [
  [617.44, -30.93, BLAIR_STREET + 0.62], [617.67, -22.47, BLAIR_STREET + 0.62], [618.27, -3.6, BLAIR_STREET + 0.62], [618.48, 3.29, BLAIR_STREET + 0.62],
  [618.3, 29.68, ELORA_STREET + 0.62], [618.4, 35.91, ELORA_STREET + 0.62], [618.7, 55.43, ELORA_STREET + 0.62], [618.8, 60.94, ELORA_STREET + 0.62],
  [625.82, 11.99, GATE_STREET + 0.83], [631.9, 11.75, GATE_LANDING + 0.58], [642.13, 11.55, REZ_COURT + 0.4],
];
const COURT_TREES: Vec2[] = [
  [690.4, 11.78], [700.17, 6.42], [704.21, 4.24], [717.21, 9.92], [721.56, 18.24], [711.66, 22.88], [700.02, 27.38], [695.03, 29.54], [702.13, 30.26],
];
export const PHILLIP_POLES: Vec2[] = [
  [600.26, -388.88], [601.49, -343.16], [603.49, -289.03], [604.71, -250.82], [605.82, -212.25],
  [606.89, -173.98], [608.15, -137.45], [609.52, -100.48], [610.97, -66.64], [611.97, -31.37], [613.11, 5.89],
  [614.34, 43.98], [615.55, 80.27], [616.83, 116.27], [617.73, 147.98],
];
/** Poles on the north verge of University. */
export const UNIVERSITY_POLES: Vec2[] = [[666.96, 164.5], [702.77, 164.6], [738.64, 165.5], [767.09, 166.1], [795.74, 166.7]];

/** Concrete retaining walls with a cap, and a railing where people could step off the top. */
export function addWalls(b: EastBuckets, terrain: Terrain, walls: Wall[]): Obstacle[] {
  const obstacles: Obstacle[] = [];
  // Each wall is thick enough to hide the step in the ground below it.
  for (const { from, to, base, top, rail, thick = 0.6 } of walls) {
    const p = site(...from), q = site(...to), length = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const ox = -(q[1] - p[1]) / length, oy = (q[0] - p[0]) / length;
    const lift = terrain.parkingLift, [y0, y1] = top.map(h => h + lift), foot = base - 0.6;
    const block = (half: number, lo: [number, number], hi: [number, number], c: THREE.Color): void => {
      const at = (r: Vec2, h: number, s: number): [number, number, number] => [r[0] + s * half * ox, h, -(r[1] + s * half * oy)];
      b.trim.quad(at(p, lo[0], -1), at(q, lo[1], -1), at(q, hi[1], -1), at(p, hi[0], -1), c);
      b.trim.quad(at(q, lo[1], 1), at(p, lo[0], 1), at(p, hi[0], 1), at(q, hi[1], 1), c);
      b.trim.quad(at(p, hi[0], -1), at(q, hi[1], -1), at(q, hi[1], 1), at(p, hi[0], 1), c);
      b.trim.quad(at(p, lo[0], -1), at(p, lo[0], 1), at(q, lo[1], 1), at(q, lo[1], -1), c);
      b.trim.quad(at(p, lo[0], 1), at(p, lo[0], -1), at(p, hi[0], -1), at(p, hi[0], 1), c);
      b.trim.quad(at(q, lo[1], -1), at(q, lo[1], 1), at(q, hi[1], 1), at(q, hi[1], -1), c);
    };
    block(thick / 2, [foot, foot], [y0 - 0.12, y1 - 0.12], concrete);
    block(thick / 2 + 0.04, [y0 - 0.12, y1 - 0.12], [y0, y1], stone);
    if (rail) addRail(b, p, q, y0, y1, 1, smoke, 1.6, 0.03);
    const half = thick / 2, corner = (r: Vec2, s: number): Vec2 => [r[0] + s * half * ox, r[1] + s * half * oy];
    obstacles.push({ footprint: [corner(p, -1), corner(q, -1), corner(q, 1), corner(p, 1)], maxY: Math.max(y0, y1) + (rail ? 1 : 0) });
  }
  return obstacles;
}

export function buildA05Forecourt(b: EastBuckets, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [];
  const tilt = YAW + 0.026, [u, v]: Vec2 = [Math.cos(tilt), Math.sin(tilt)];
  const slab = ([e, n]: Vec2, w: number, d: number, y0: number, y1: number, c: THREE.Color): void =>
    b.trim.box(e, (y0 + y1) / 2, -n, w, y1 - y0, d, tilt, c);
  const solid = ([e, n]: Vec2, w: number, d: number, maxY: number): void => {
    obstacles.push({ maxY, footprint: ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as Vec2[]).map(([s, t]): Vec2 =>
      [e + s * w / 2 * u - t * d / 2 * v, n + s * w / 2 * v + t * d / 2 * u]) });
  };
  const bed = (x: number, z: number, w: number, d: number, y0: number, y1: number, planted = true): void => {
    const c = site(x, z);
    slab(c, w, d, y0 - 0.4, y1, stone);
    slab(c, w - 0.4, d - 0.4, y1 - 0.02, y1 + 0.02, soil);
    solid(c, w, d, y1);
    if (!planted) return;
    const long = Math.max(w, d), count = Math.round(long / 1.6), across = Math.min(w, d) * 0.2;
    for (let i = 0; i < count; i++) {
      const s = (i + 0.5) * long / count - long / 2, t = i % 2 ? across : -across;
      addLeafyShrub(b, ...site(x + (d > w ? t : s), z + (d > w ? s : t)), y1, 0.5, 0.5 + 0.1 * (i % 3), leaves[i % 3]);
    }
  };
  for (const [x0, z0, x1, z1, y] of PLANTERS) bed((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, y, y + 0.62, y === BLAIR_STREET);
  for (const args of TERRACE_BEDS) bed(...args);
  obstacles.push(...addWalls(b, terrain, RETAINING_WALLS));
  // Garage door at the end of the chute.
  {
    const p = site(CHUTE[2] - 0.32, (CHUTE[1] + CHUTE[3]) / 2), y = CHUTE_LEVEL + terrain.parkingLift;
    b.trim.box(p[0], y + 1.4, -p[1], 0.16, 2.9, 3.3, YAW, smoke);
    b.panel.box(p[0], y + 1.32, -p[1], 0.22, 2.64, 3, YAW, col(0x8d9296));
    for (let i = 1; i < 5; i++) b.trim.box(p[0], y + i * 0.53, -p[1], 0.25, 0.03, 3, YAW, smoke);
  }
  for (const [x, z] of ISLAND_BEDS) bed(x, z, 2.86, 9.92, REZ_COURT, REZ_COURT + 0.44, false);
  addTree(b, ...site(665.12, 56.28), REZ_COURT + 0.44, "young", 7.4, 52600);
  BED_TREES.forEach(([x, z, y], i) => addTree(b, ...site(x, z), y, "young", 6.2 + 0.5 * (i % 3), 52400 + i));
  COURT_TREES.forEach((p, i) => { const q = site(...p); addTree(b, ...q, terrain.heightAt(...q), "young", 6.8 + 0.6 * (i % 3), 52500 + i); });

  // Stone blocks and bike hoops between Blair's two beds.
  for (const z of [-15.05, -10.03]) {
    const p = site(616.7 + 0.024 * z, z), y = terrain.heightAt(...p) + terrain.parkingLift;
    slab(p, 0.52, 1.22, y - 0.1, y + 0.42, block);
    solid(p, 0.52, 1.22, y + 0.42);
  }
  for (const z of [-18.14, -13.26, -7.86]) {
    const x = 616.91 + 0.024 * z, y = terrain.heightAt(...site(x, z)) + terrain.parkingLift;
    for (const s of [-0.35, 0.35]) {
      addPrism(b.trim, ...site(x, z + s), y - 0.05, y + 0.7, 0.035, 0.035, 5, hoop);
      slab(site(x, z + s * 0.75), 0.07, 0.24, y + 0.66, y + 0.8, hoop);
    }
    slab(site(x, z), 0.07, 0.36, y + 0.78, y + 0.86, hoop);
  }

  // Wooden poles carry three wires on a crossarm, two lower cables and a
  // street light that reaches out over the road.
  const cable = (p: Vec2, h: number, q: Vec2, k: number, half: number): void => {
    const steps = 6, sag = Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.014;
    const at = (i: number, dy: number): [number, number, number] => {
      const t = i / steps;
      return [p[0] + (q[0] - p[0]) * t, h + (k - h) * t - 4 * sag * t * (1 - t) + dy, -(p[1] + (q[1] - p[1]) * t)];
    };
    for (let i = 0; i < steps; i++) {
      b.trim.quad(at(i, -half), at(i + 1, -half), at(i + 1, half), at(i, half), wire);
      b.trim.quad(at(i + 1, -half), at(i, -half), at(i, half), at(i + 1, half), wire);
    }
  };
  // The line on University carries its crossarms across the road and has no lights.
  const univ = UNIVERSITY_POLES.map(p => terrain.heightAt(...site(...p)));
  UNIVERSITY_POLES.forEach(([x, z], i) => {
    const p = site(x, z), y = univ[i], next = UNIVERSITY_POLES[i + 1];
    addPrism(b.trim, ...p, y - 0.3, y + 14, 0.19, 0.12, 8, timber, true);
    solid(p, 0.36, 0.36, y + 13);
    slab(p, 0.11, 2.35, y + 13.3, y + 13.44, timber);
    for (const s of [-0.96, 0, 0.96]) addPrism(b.trim, ...site(x, z + s), y + 13.44, y + 13.64, 0.06, 0.05, 5, metal, true);
    if (!next) return;
    for (const s of [-0.96, 0, 0.96]) cable(site(x, z + s), y + 13.64, site(next[0], next[1] + s), univ[i + 1] + 13.64, 0.016);
    for (const h of [8.6, 8.35]) cable(p, y + h, site(...next), univ[i + 1] + h, 0.024);
  });

  const feet = PHILLIP_POLES.map(p => terrain.heightAt(...site(...p)));
  PHILLIP_POLES.forEach(([x, z], i) => {
    const p = site(x, z), y = feet[i], next = PHILLIP_POLES[i + 1];
    addPrism(b.trim, ...p, y - 0.3, y + 12.39, 0.18, 0.11, 8, timber, true);
    solid(p, 0.34, 0.34, y + 12);
    slab(p, 2.35, 0.11, y + 11.73, y + 11.87, timber);
    for (const s of [-0.96, 0, 0.96]) addPrism(b.trim, ...site(x + s, z), y + 11.87, y + 12.07, 0.06, 0.05, 5, metal, true);
    slab(site(x - 1.75, z), 3.5, 0.09, y + 10.24, y + 10.33, metal);
    slab(site(x - 3.7, z), 0.63, 0.26, y + 10.22, y + 10.36, metal);
    b.glow.box(site(x - 3.8, z)[0], y + 10.2, -site(x - 3.8, z)[1], 0.42, 0.04, 0.2, tilt, pale);
    if (!next) return;
    for (const s of [-0.96, 0, 0.96]) cable(site(x + s, z), y + 12.07, site(next[0] + s, next[1]), feet[i + 1] + 12.07, 0.016);
    for (const h of [8.15, 7.93]) cable(p, y + h, site(...next), feet[i + 1] + h, 0.024);
  });

  // Tenant sign at the south end of Elora's beds.
  {
    const p = site(617.7, 62.2), y = ELORA_STREET + terrain.parkingLift, faces = [0xe6e2d8, 0xded9ce];
    slab(p, 0.2, 0.47, y + 0.3, y + 1.52, new THREE.Color(0x655955));
    slab(p, 0.26, 1.6, y + 1.5, y + 5.06, new THREE.Color(0x3b4148));
    for (let i = 0; i < 5; i++) slab(p, 0.3, 1.42, y + 1.6 + i * 0.56, y + 2.09 + i * 0.56, new THREE.Color(faces[i % 2]));
    slab(p, 0.3, 0.6, y + 4.55, y + 4.85, pale);
    solid(p, 0.3, 1.6, y + 5.06);
  }

  // House names stand on the podium: a red badge and a pale strip for each word.
  for (const [x, z, y] of [[619.8, -13.5, BLAIR_STREET], [622.13, 47.1, ELORA_STREET]]) {
    slab(site(x, z - 4.6), 0.1, 0.95, y + 8.6, y + 9.55, badge);
    for (const s of [-1.75, 2.75]) slab(site(x, z + s), 0.1, 3.9, y + 8.78, y + 9.32, pale);
  }
  // Street numbers beside them.
  for (const [x, z, w, y] of [[619.35, -29.1, 5.8, BLAIR_STREET], [622.5, 61, 8.2, ELORA_STREET]]) {
    slab(site(x, z - w * 0.36), 0.1, w * 0.26, y + 8.72, y + 9.26, pale);
    slab(site(x, z + w * 0.16), 0.1, w * 0.64, y + 8.72, y + 9.26, pale);
  }
  return obstacles;
}
