import type { Vec2 } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { A15_DATUM, C2, ESC, hall, LINK_POSTS, MC_FINS, NH, QNC, SLC, SLC_BRIDGE } from "../a15Plans";
import { MC_TWO, NH_ONE, NH_RAMP, NH_TWO, PAC_DOOR, PAC_TERRACE, a15Flights, BEDS, QNC_STRIP, CLAY, CLAY_WALK, inA15, MOUND, onCourt, RETAINING, WALL_RULES } from "../a15Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, pointInRing as inside, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addPrism, color } from "./a05Shell";
import { addDrapedCap, addDrapedStripe, addFlatCap, addLamppost, addRingWalls, type EastBuckets, type TreeKind } from "./eastShared";
import { DetailFrame } from "./ringRoadDetails";
import { bench, bikeRack, picnicTable } from "./ringRoadFurniture";

// Walls, rails, the rock garden and the furniture of the student, mathematics
// and science quarter (A15), in plot metres along the campus grid.

const CONCRETE = color(0xc6c0b3), PALE = color(0xd2ccc0), WHITE = color(0xe3e0d6), STONE = color(0xb9b3a6), ROCKS = [0xb7b0a3, 0xa9a297, 0xc4bdae, 0x9d978d].map(color), STEEL = color(0x9aa3a8), IRON = color(0x33373b), BARK = color(0x7a4b33), RUST_CLAY = color(0xb0694a), BUFF_WALK = color(0xd3bf9e), CEDAR = color(0xa8623c), TIMBER = color(0x9a5236), BLUE = color(0x2c5f9e), GREEN = color(0x3f7a45), YELLOW = color(0xe0b43c), BLACK = color(0x2b2c30);
const TURF = color(0x8fb562), LEAVES = [0x4d7a3c, 0x5f8641, 0x7a8a4e, 0x43693a].map(color), RED_LEAVES = [0x9a4a3a, 0xa8653a, 0x8a3f3f, 0x6d7a3c].map(color);

/** Stones of the rock garden: [x, z, long, deep, high, turn]. */
const STONES: [number, number, number, number, number, number][] = [
  [47.8, -34.4, 1.65, 1, 1.1, -1.3], [47.9, -33.3, 1, 0.8, 0.65, -1.8], [49.3, -34, 0.7, 0.6, 0.8, -2.7], [51.8, -30.1, 1.4, 0.9, 0.6, 2.8], [51.3, -26.7, 2.5, 1.3, 0.8, 1.1], [47.9, -24.8, 1.7, 0.9, 0.7, -1.7], [47.7, -18.9, 1, 0.8, 0.7, -1.5], [49.2, -18.3, 1.35, 1, 0.9, -0.6], [50.7, -23.1, 1.4, 1, 0.45, -0.4], [48, -16.3, 1.2, 0.9, 0.65, -1.2], [48.7, -14.6, 1.4, 0.9, 1, -0.9], [47.8, -12.7, 1.6, 0.9, 0.8, -1.4],
  [47.8, -7.1, 1, 1, 0.9, -1.5], [49.4, -10.4, 1, 0.6, 0.75, -0.4], [50.8, -10.1, 1.1, 0.9, 0.8, -0.8], [52.5, -8.9, 1.3, 0.7, 0.45, -0.8], [52.1, -10.2, 0.9, 0.6, 0.7, 1.4], [48, -6, 1.1, 0.8, 0.7, -1.3], [48.4, -4.3, 1.5, 1, 0.8, -1.2], [49.7, -3.6, 1.25, 0.7, 1.1, -0.3], [51.1, -3.6, 1.6, 0.9, 0.7, -0.3], [53.4, -3.3, 2.3, 1, 0.7, -0.1], [55.8, -3.8, 1.5, 0.8, 0.8, 0.3], [57.7, -4, 2.6, 0.9, 0.8, -0.1],
  [60, -2.4, 1.2, 0.8, 0.75, 0.2], [61.8, -2.2, 1.9, 1, 0.6, -0.1], [64.1, -2.4, 1.7, 1.1, 0.6, 0.3], [64, -9.6, 2.1, 1.6, 1, 2.9], [65.8, -2.9, 1.3, 0.8, 0.7, 0.1], [66.5, -4.3, 0.9, 0.8, 0.5, 0.4], [67.6, -2.3, 1.7, 0.8, 0.6, 0], [64.7, -7.7, 1.9, 1.3, 0.7, 1.4], [66.3, -6.6, 1.25, 0.8, 0.9, 2.3], [68.9, -5.5, 1.1, 0.9, 1.1, -1.9], [69.9, -2.5, 1.9, 0.9, 0.6, 0.2], [71.1, -4.3, 1.7, 1.2, 0.9, -0.3],
  [73.2, -2.4, 1.8, 0.9, 0.8, 0.3], [75, -3.8, 1.1, 0.9, 0.6, 0.7], [76.7, -3.2, 1.3, 0.9, 0.9, -0.1], [78, -1.9, 1.8, 1, 0.6, 0.1], [71.8, -8.3, 1.6, 1, 0.7, 2.5], [68, -10.2, 1.8, 1.3, 0.9, -0.3], [69.5, -11.6, 1.4, 1, 0.7, 1.9], [68.2, -13, 1.5, 0.8, 0.8, 2.4], [65.8, -12.4, 1, 0.9, 0.65, -0.4], [66.4, -15.1, 1.5, 1.1, 1.1, 2.4], [65.4, -16.5, 0.8, 0.8, 0.6, 1.9], [64, -17.6, 1.2, 0.8, 0.8, 2.2],
  [57.7, -23.5, 1.1, 0.7, 0.7, 1.2], [56.3, -21.3, 1.4, 1, 0.9, 0.8], [56.9, -25.4, 1.6, 0.7, 0.8, 2.3], [51.7, -20.2, 1.7, 1, 0.7, 0.5], [52.8, -23.4, 1.4, 0.9, 0.75, 2.3], [54.3, -26.2, 1.8, 0.9, 1.1, 2.3], [71.8, -21.2, 1.7, 1.1, 1, -0.7], [66.4, -28.5, 1.4, 0.8, 0.8, -1.9], [72.4, -23, 1.4, 1, 1.4, 0.4], [78.7, -27.2, 1.5, 1, 1.2, 1.4], [83.4, -31.6, 1.9, 1.3, 1, 1.9], [65.8, -34.5, 0.9, 0.6, 0.95, 0.8],
  [65.4, -38.1, 1.3, 0.9, 0.8, 0.6], [68.7, -43.6, 1.4, 1.1, 1.1, -1.5], [54.3, -51, 1.8, 1.25, 0.7, -2.8], [54.8, -38.6, 1.4, 1.1, 0.85, -2.4], [54.4, -36.7, 0.8, 0.8, 0.75, -1], [55.2, -35.1, 1.3, 0.9, 0.75, -0.5], [57.2, -32.7, 1.5, 0.85, 0.8, -0.7], [60.9, -31.8, 1.2, 0.7, 0.6, 1.2], [77, -42.7, 1.4, 1.2, 0.85, 1.2], [81.3, -24.9, 1.1, 0.9, 0.9, 0.4], [79.9, -25, 1.1, 0.8, 0.85, -0.3], [62.7, -44.8, 1.9, 0.9, 0.75, -0.2],
  [73.7, -47.9, 1.45, 1.1, 1.2, 2.9], [58, -45.4, 1.5, 1, 0.85, -0.4], [58.2, -50.5, 1.65, 1.3, 1.4, -2.7], [73.1, -42.3, 1.1, 0.65, 0.65, 0.5], [62.3, -50.5, 1.6, 0.8, 0.6, -3.1], [60.3, -49.4, 1.4, 0.85, 0.75, 2.7], [62.5, -34.4, 1.4, 1, 1.1, 0.8], [64.4, -34.7, 1.2, 1.1, 0.9, -0.5], [62.7, -13.7, 1.4, 1, 0.95, 2.6], [62.2, -16.6, 1.2, 0.8, 0.8, 2.2], [60.3, -11.9, 1.75, 1, 0.8, 2.6], [51.4, -24.7, 1.1, 0.7, 0.5, -0.8], [68.3, -26.8, 1.2, 0.8, 0.65, -2],
];
/** Trees of the garden and the lawns: [x, z, kind, height]. */
export const PLANTED: [number, number, TreeKind, number][] = [
  [49.8, -32.6, "pine", 7.4], [54, -28.4, "broad", 6], [49.2, -23.4, "pine", 7.6], [50.9, -17.5, "broad", 6.2], [50.1, -5.7, "pine", 9], [57.7, -6.7, "broad", 7], [67.7, -4.4, "pine", 8.6], [73.9, -5.2, "spruce", 6.6], [55.6, -23.8, "pine", 7.4], [57.4, -36.8, "pine", 8.6], [64.9, -36.1, "broad", 6.8], [54.2, -48, "pine", 8], [61.1, -47.8, "broad", 7], [69.7, -47.2, "pine", 8.2], [70.3, -38.8, "broad", 7.4], [79.3, -31.9, "pine", 8.2], [82.6, -26.6, "broad", 7], [71, -26.7, "pine", 8.2], [68.8, -22.5, "broad", 6.4],
  [10, -121.8, "broad", 8], [10.5, -129.5, "broad", 7.6], [10.8, -109.8, "broad", 8.2], [7.6, -104.4, "broad", 7.4], [10.5, -95.2, "broad", 8], [9.9, -148.9, "broad", 8.4], [25, -202.3, "broad", 8], [8.8, -167.4, "broad", 8], [11, -159.7, "broad", 7.6], [31.5, -209.9, "broad", 8], [21.3, -113.2, "broad", 8], [38.2, -194.3, "broad", 7.6], [24.9, -183.3, "broad", 8], [21.8, -122.6, "broad", 7.8], [22.2, -105, "broad", 8.2], [23.6, -167.4, "broad", 8], [21.2, -95.6, "broad", 8], [22.6, -86.9, "broad", 7.4], [23.6, -132.5, "broad", 8], [30.2, -190.1, "broad", 7.6], [28.4, -158.5, "broad", 8],
];
/** The rock garden, where only its own trees stand. */
export const inGarden = (x: number, z: number): boolean => x > 46.5 && x < 86 && z > -55 && z < 0;
/** Lamps, with the direction their arm points: [x, z, dx, dz]. */
export const LAMPS: [number, number, number, number][] = [
  [-178.9, -136.5, 0.7, -0.7], [-141.3, -97.8, 0.7, -0.7], [-104.5, -59.9, 0.7, -0.7], [-65.2, 0.4, 1, 0], [-68.9, 91.5, 1, 0], [-78.8, 119.7, 1, 0], [-87.8, 156.3, 1, 0], [-43.2, 35.8, 0.5, 0.86], [121, -96.4, 0, 1], [139, -96.4, 0, 1], [99.3, -76.7, -1, 0], [29.8, -204, 0.4, 0.9], [-29.8, -252, 0, 1], [48.4, -56.9, 0, 1], [79.6, -16.2, 0, 1], [-13.2, -110.6, -1, 0], [76.4, 60, 1, 0], [46.4, 104, -1, 0],
];
/** Benches: [x, z, direction they face as dx, dz, length]. */
export const BENCHES: [number, number, number, number, number][] = [
  [-0.6, -192.95, -0.41, -0.91, 1.5], [2.9, -190.9, 0.69, -0.72, 1.5], [0.9, 167.5, 0, 1, 1.9], [-143.1, -158.9, 0, 1, 1.9], [-136.3, -159.4, 0, 1, 1.9], [-139, -168.1, 0, 1, 1.9], [-148.7, -171, 0, 1, 1.9], [-150.7, -168.6, 0, 1, 1.9], [-145.7, -168.4, 0, 1, 1.9], [-138.1, -161.6, 0, 1, 1.9], [-146.6, -173.2, 0, 1, 1.9], [-98.9, -128.3, 0, 1, 1.9], [92.1, -30.6, -1, 0, 1.9], [95.5, -14.7, -1, 0, 1.5],
];
/** Cedar seats of the rock garden: [x, z, turn]. */
const SEATS: [number, number, number][] = [[47.6, -22.8, -1.57], [50.2, -30.9, 2.31], [50.7, -16.2, 0.83], [54.1, -19.1, 0.77], [61.2, -15, -2.4], [63.4, -32.3, 0.57], [78.2, -23.8, 1.31], [73, -20.5, 0.85], [76.1, -32.1, 0.38], [53.4, -43.7, -0.1], [60.4, -43.6, 0], [73.8, -40.2, 0.39], [56.4, 7.2, 3.14]];
/** Bicycle racks: [x, z, direction as dx, dz, loops]. */
export const RACKS: [number, number, number, number, number][] = [
  [68, -57.4, 0, 1, 5], [72.8, -57.4, 0, 1, 5], [78.6, -57.4, 0, 1, 5], [83, -57.4, 0, 1, 4], [86.3, -62.5, 1, 0, 6], [96.4, -40, 0, 1, 3], [32.6, -61.4, 1, 0, 6], [48.6, -57.4, 0, 1, 3], [53.6, -57.4, 0, 1, 4], [-39.4, -30.2, 0, 1, 7], [-47.8, -35.4, 0, 1, 5], [-35, -59.4, 0, 1, 7], [-38.6, 44.4, 0.4, 0.9, 6], [-33.4, 46.7, 0.4, 0.9, 5],
];
/** Tables with benches: in the court between both student buildings and on the lower patio. */
const TABLES: [number, number, number][] = [[-54.5, -169.2, 0.8], [-57.7, -165.4, 0.8], [-61.4, -161.5, 0.8], [-64.3, -158, 0.8], [-49.6, -160.2, 0.8], [-45, -163.4, 0.8], [-57.4, -156.2, 0.8], [-60.8, -152.6, 0.8], [-64.1, -149.4, 0.8], [-29.1, -89.1, 0], [-29.1, -86, 0], [-29.1, -82.6, 0], [-40.6, -83.6, -0.75]];
const CHAR = color(0x4b4441);
/** Rows of white stones between the walk and the plaza of the Science Teaching Complex. */
const STONE_ROWS: [Vec2, Vec2, number][] = [[[-46.1, 44.5], [-31.2, 51.1], 11], [[-27.6, 53.4], [-19.6, 56.8], 6]];
/** Wheeled bins behind Chemistry 2. */
const BINS: [number, number][] = [[119, -47.2], [119.9, -47.2], [120.8, -47.2], [121.7, -47.2], [127.6, -48.8], [128.5, -48.8], [129.4, -48.8]];

/** Places with planting or paving of their own, kept clear of lawn grass. */
export const isBedA15 = (x: number, z: number): boolean => [...BEDS, QNC_STRIP, ...CLAY, MOUND].some(ring => inside(x, z, ring)) || STONES.some(([a, c, w]) => Math.hypot(a - x, c - z) < w * 0.6);

export function buildA15Grounds(b: EastBuckets, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], ground = (x: number, z: number) => { const p = site(x, z); return terrain.heightAt(...p) + (pavement.inPathMask(...p, MASK_ALL_PATHS, 0) || onCourt(x, z) ? terrain.parkingLift : 0); };
  const ring = (...p: Vec2[]): Vec2[] => p.map(q => site(...q)), square = (x: number, z: number, r: number) => ring([x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]);
  const strip = (p: Vec2, q: Vec2, half: number): Vec2[] => { const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d: Vec2 = [-(q[1] - p[1]) / len * half, (q[0] - p[0]) / len * half]; return ring([p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]); };
  const wall = (p: Vec2, q: Vec2, half: number, y0: number, y1: number, col = CONCRETE, solid = true, acc = b.panel) => { const r = strip(p, q, half); addRingWalls(acc, r, y0, y1, col); addFlatCap(acc, r, y1, col); if (solid) obstacles.push({ footprint: r, maxY: y1 }); };
  /** A straight wall whose top runs from one height to another. */
  const sloped = (p: Vec2, q: Vec2, half: number, y0: number, y1: number, y2: number) => {
    const r = strip(p, q, half), tops = [y1, y2, y2, y1], area = r.reduce((s, [e, n], i) => { const [u, v] = r[(i + 1) % 4]; return s + e * v - u * n; }, 0), order = area > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0];
    const at = (i: number, y: number): [number, number, number] => [r[i][0], y, -r[i][1]];
    order.forEach((i, k) => { const j = order[(k + 1) % 4]; b.panel.quad(at(i, y0), at(j, y0), at(j, tops[j]), at(i, tops[i]), PALE); });
    const [i, j, k, l] = order; b.panel.quad(at(i, tops[i]), at(j, tops[j]), at(k, tops[k]), at(l, tops[l]), PALE);
    obstacles.push({ footprint: r, maxY: Math.max(y1, y2) });
  };
  const block = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, col = CONCRETE, solid = true, acc = b.panel) => wall([x0, (z0 + z1) / 2], [x1, (z0 + z1) / 2], (z1 - z0) / 2, y0, y1, col, solid, acc);
  const shrub = (x: number, z: number, r: number, h: number, i: number, set = LEAVES) => addLeafyShrub(b, ...site(x, z), ground(x, z) - 0.05, r, h, set[i % 4]);

  // ---- Rails on every stair and ramp, and a slab where its foot meets the lawn ----
  const own = terrain.a05Steps?.flights.slice() ?? [], first = own.findIndex(f => { const [x, z] = toSite(...f.origin); return Math.hypot(x - a15Flights[0].x, z - a15Flights[0].z) < 0.05; });
  if (first >= 0) for (const { origin: [e, n], dir: [u, v], half, top, foot, length, landing, ramp, paved } of own.slice(first, first + a15Flights.length)) {
    const at = (s: number, side: number): Vec2 => [e + s * u - side * v, n + s * v + side * u], [cx, cz] = toSite(...at(length + 0.5, 0));
    if (length < 0.05) continue;
    if (!ramp && !onCourt(cx, cz) && !pavement.inPathMask(...at(length + 0.5, 0), MASK_ALL_PATHS)) pavement.concretePads.push([at(length - 0.04, -half), at(length + 0.95, -half), at(length + 0.95, half), at(length - 0.04, half)]);
    if (top - foot < 0.3 || paved && half > 9) continue;
    const sides = [0.06 - half, half - 0.06], col = half > 2 ? STEEL : IRON; for (let k = 1, extra = paved ? 0 : Math.floor(half * 2 / 4.6); k <= extra; k++) sides.push(-half + half * 2 * k / (extra + 1));
    for (const side of sides) {
      // No rail where the paving beside the steps stays as high as their top
      if (paved && ground(...toSite(...at(length / 2, side + Math.sign(side) * 1.6))) > top - 0.15) continue;
      addRail(b, at(0, side), at(length, side), top, foot + (ramp ? 0 : 0.12), 0.95, col, 1.2, 0.025);
      if (Math.abs(side) > half - 0.1) { for (let k = 0, n = Math.max(1, Math.round(length / 1.5)); k < n; k++) { const [s0, s1] = [length * k / n, length * (k + 1) / n], y = top + (foot - top) * k / n; obstacles.push({ footprint: [at(s0, side - 0.05), at(s1, side - 0.05), at(s1, side + 0.05), at(s0, side + 0.05)], minY: y - 0.9, maxY: y + 0.9 }); }
        if (!ramp && landing > 0.9 && landing < 3) { addRail(b, at(-landing + 0.1, side), at(0, side), top, top, 0.95, col, 1.2, 0.025); obstacles.push({ footprint: [at(-landing + 0.1, side - 0.05), at(0, side - 0.05), at(0, side + 0.05), at(-landing + 0.1, side + 0.05)], minY: top - 0.6, maxY: top + 0.9 }); } }
    }
  }

  // Rails round the edges of the raised landings that no stair closes
  // Rail along the lawn above the patio
  for (const [p, q] of [[[-26.25, -79.7], [-26.22, -76.9]], [[-26.22, -76.9], [-26.2, -74.1]], ...[0, 1, 2, 3, 4].map(i => [[-26.2 - i * 5.04, -74.1], [-31.24 - i * 5.04, -74.1]])] as [Vec2, Vec2][]) { const [y, w] = [ground(...p) + 0.03, ground(...q) + 0.03]; addRail(b, site(...p), site(...q), y, w, 0.95, IRON, 1.6); obstacles.push({ footprint: strip(p, q, 0.05), minY: Math.min(y, w) - 0.4, maxY: Math.max(y, w) + 0.95 }); }
  for (const [p, q, y] of [[[1.55, 163.5], [1.55, 166.75], NH_ONE], [[1.55, 166.75], [-1.45, 166.75], NH_ONE], [[-6.75, 160.02], [-0.5, 160.02], NH_TWO], [[33.6, -65.4], [42.7, -65.4], MC_TWO],
    // Every open edge of the ramp before the west front of Needles Hall, and of the landings at the east door of Biology 1 and at the steps north of the gym
    [[-37.85, 112.46], [-41.24, 112.46], NH_ONE], [[-41.24, 117.32], [-37.85, 117.32], NH_ONE], [[-41.24, 112.46], [-41.24, 115.64], NH_ONE], [[-41.3, 112.46], [-43.3, 112.46], NH_RAMP[1]], [[-50.3, 117.34], [-52.24, 117.34], NH_RAMP[0]], [[-52.24, 117.34], [-52.24, 114.11], NH_RAMP[0]], [[-52.24, 114.11], [-50.3, 114.11], NH_RAMP[0]],
    [[72.85, 17.86], [74.36, 17.86], A15_DATUM - 0.1], [[74.36, 17.86], [74.36, 23.16], A15_DATUM - 0.1], [hall(-228.73, -126.3), hall(-228.73, -123.1), PAC_DOOR], [[74.36, 23.16], [74.7, 23.16], A15_DATUM - 0.1], [[72.85, 25.64], [74.7, 25.64], A15_DATUM - 0.1]] as [Vec2, Vec2, number][]) { addRail(b, site(...p), site(...q), y, y, 0.95, IRON, 1.3, 0.025); obstacles.push({ footprint: strip(p, q, 0.05), minY: y - 0.6, maxY: y + 0.9 }); }

  // ---- Walls that hold one level above another ----
  for (const [index, [p, q]] of RETAINING.entries()) {
    const { top: rim, bare, piece = 2.4, thin, sill, near: room = 0.22, crown } = WALL_RULES[index] ?? {}, tall = rim !== undefined, len = Math.hypot(q[0] - p[0], q[1] - p[1]), t: Vec2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], d: Vec2 = [-t[1], t[0]], at = (s: number): Vec2 => [p[0] + t[0] * s, p[1] + t[1] * s];
    // Stairs that run along the wall: where each starts and ends, how far off its nearer side is, and which way it lies
    const along = a15Flights.flatMap(({ x, z, dx, dz, width, landing, run = 0 }) => {
      if (run < 0.5 || Math.abs(dx * d[0] + dz * d[1]) > 0.05) return [];
      const s = (x - p[0]) * t[0] + (z - p[1]) * t[1], off = (x - p[0]) * d[0] + (z - p[1]) * d[1], way = Math.sign(off), side = off - way * width / 2, down = Math.sign(dx * t[0] + dz * t[1]), end = s + (run + 3.5) * down, start = s - Math.min(landing, 4) * down;
      return Math.abs(side) < 1 && Math.max(start, end) > 0.1 && Math.min(start, end) < len - 0.1 ? [{ from: Math.min(start, end), to: Math.max(start, end), side, way }] : [];
    });
    const cuts = [0, ...along.flatMap(f => [f.from, f.to]).filter(s => s > 0.1 && s < len - 0.1).sort((a, c) => a - c), len], stops = cuts.slice(1).flatMap((to, i) => { const from = cuts[i], n = Math.max(1, Math.round((to - from) / piece)); return Array.from({ length: n }, (_, k) => from + (to - from) * k / n); });
    // Where the ground levels out, a tall wall keeps the thickness of the piece nearest to it, so its sides run straight to the end
    const reach = 1.35, sides = (from: number, to: number) => [at(from), at(to)].flatMap(([x, z]) => [ground(x + d[0] * reach, z + d[1] * reach), ground(x - d[0] * reach, z - d[1] * reach)]);
    const drops = stops.map((from, i) => { const ys = sides(from, stops[i + 1] ?? len); return Math.max(...ys) - Math.min(...ys) < 0.25 ? 0 : ys[0] + ys[2] < ys[1] + ys[3] ? 1 : -1; });
    const nearest = (i: number) => { for (let k = 0; k < drops.length; k++) { const side = drops[i - k] || drops[i + k]; if (side) return side; } return 0; };
    for (const [i, from] of stops.entries()) {
      const to = stops[i + 1] ?? len; if (to - from < 0.02) continue;
      const [g, h] = [at(from), at(to)], stairs = along.filter(f => f.from < (from + to) / 2 && f.to > (from + to) / 2), ys = sides(from, to), hi = Math.max(...ys), lo = Math.min(...ys), flush = !drops[i]; if (thin || flush && !tall) continue;
      // The lattice changes level within a metre, so the wall is thick enough on its lower side to cover that
      const low = nearest(i) || (ys[0] + ys[2] < ys[1] + ys[3] ? 1 : -1), slant = Math.min(Math.abs(d[0]), Math.abs(d[1])) > 0.2, across = Math.abs(d[0]) > 0.5 ? 0 : 1, way = Math.sign(d[across]) * low, deep = slant ? (tall ? 1.35 : 1.05) : (way > 0 ? Math.floor(g[across]) + 1.05 - g[across] : g[across] - Math.ceil(g[across]) + 1.05), near = -room * low, beyond = deep * low;
      let [a, c] = flush && !nearest(i) ? [-0.15, 0.15] : [Math.min(near, beyond), Math.max(near, beyond)];
      // Beside a stair the ground already lies under the treads, so the wall stays clear of them
      for (const { side, way } of stairs) if (way > 0) { c = Math.min(c, side - 0.02); a = Math.min(a, c - (stairs.length > 1 ? 0.06 : 0.3)); } else { a = Math.max(a, side + 0.02); c = Math.max(c, a + (stairs.length > 1 ? 0.06 : 0.3)); }
      const move = (a + c) / 2, half = (c - a) / 2;
      const [u, w] = [g, h].map((c): Vec2 => [c[0] + d[0] * move, c[1] + d[1] * move]); if (crown) {
        const ends = [Math.max(ys[0], ys[1]) + 0.05, Math.max(ys[2], ys[3]) + 0.05]; sloped(u, w, half, lo - 0.5, ends[0], ends[1]);
        const upper = (low > 0 ? a : c) + 0.15 * low, tops = [from, to].map((s, k) => Math.max(ends[k] + 0.03, A15_DATUM + crown(s))), [m, o] = [g, h].map((c): Vec2 => [c[0] + d[0] * upper, c[1] + d[1] * upper]);
        sloped(m, o, 0.15, lo - 0.5, tops[0], tops[1]); obstacles.push({ footprint: strip(m, o, 0.15), maxY: Math.max(...tops) }); continue;
      }
      const crest = Math.max(hi + (sill ? 0.04 : 0.14), A15_DATUM + (rim ?? -9)); wall(u, w, half, lo - 0.5, crest, PALE);
      if (!bare && hi - lo > 0.6 && crest < hi + 0.8) { addRail(b, site(...g), site(...h), crest, crest, 0.95, IRON, 1.3); obstacles[obstacles.length - 1].maxY = crest + 0.91; }
    }
  }

  // Kerbs round the lawn before the north entrance of the Quantum-Nano Centre, and its free-standing columns and bin
  for (let x = -38.3; x < -26; x += 2.05) { const y = ground(x + 1, -62.7) + 0.16; wall([x, -62.3], [Math.min(x + 2.05, -26), -62.3], 0.14, y - 0.7, y, PALE); }
  wall([-26.12, -65.9], [-26.12, -62.16], 0.14, A15_DATUM - 0.4, A15_DATUM + 0.76, PALE);
  for (let z = -65.9; z < -58.5; z += 0.75) { const y = A15_DATUM + 0.82 - (-58.8 - z) * 0.03; wall([-21.8, z], [-21.8, z + 0.75], 0.2, y - 1.1, y, PALE); }
  for (const [x, z] of QNC.columns) obstacles.push({ footprint: square(x, z, 0.36), maxY: A15_DATUM + 7.8 });
  for (const [posts, half, top] of [[SLC_BRIDGE.posts, 0.35, 4.5], [C2.posts, 0.33, 0.5], [NH.posts, 0.24, 1.4], [ESC.posts, 0.2, 0.6], [SLC.posts.map(([u, v]) => hall(u, v)), 0.1, 3]] as [Vec2[], number, number][]) for (const [x, z] of posts) obstacles.push({ footprint: square(x, z, half), maxY: A15_DATUM + top });
  { const y = ground(-28.6, -57.7); block(-29, -58.1, -28.2, -57.3, y, y + 0.9, STONE); block(-29.04, -58.14, -28.16, -57.26, y + 0.9, y + 1, IRON, false); }
  // The parapet of the sunken court of Needles Hall, on the sides where the ground outside lies no higher
  for (const [p, q] of [[[-7, 140.45], [-11.2, 140.45]], [[-11, 140.3], [-13.2, 142.5]]] as [Vec2, Vec2][]) wall(p, q, 0.45, A15_DATUM - 2.6, A15_DATUM + 1.4, PALE);
  // The raised lawn between both doors of the Physical Activities Complex, held by a low concrete wall
  { const bed: Vec2[] = [[-181.7, -47], [-173.6, -47], [-173.6, -51.4], [-168.2, -51.4], [-168.2, -41.7], [-181.7, -41.7]].map(([u, v]) => hall(u, v)), y = PAC_TERRACE + 0.72, outline = bed.map(p => site(...p));
    addFlatCap(b.roof, outline, y, TURF); obstacles.push({ footprint: outline, maxY: y });
    for (const i of [2, 3, 4, 5]) wall(bed[i], bed[(i + 1) % 6], 0.17, PAC_TERRACE - 0.6, y + 0.1, PALE); }

  // Railed feet of the flue and the pipes behind Chemistry 2
  for (const [l, n, r, o] of [[134.6, -52, 138.9, -48.9], [144.7, -52, 149.6, -49.2]]) obstacles.push({ footprint: ring([l, n], [r, n], [r, o], [l, o]), maxY: ground((l + r) / 2, o + 0.3) + 1.05 });

  // Round planter with a brick seat west of Chemistry 2
  { const [x, z] = [99.2, -74.6], y = ground(x, z), round = (r: number, n = 18): Vec2[] => Array.from({ length: n }, (_, k) => site(x + r * Math.cos(k * 2 * Math.PI / n), z + r * Math.sin(k * 2 * Math.PI / n))), [low, rim, hole] = [round(1.02), round(1.2), round(0.72)];
    addRingWalls(b.panel, low, y - 0.3, y + 0.34, STONE); addRingWalls(b.trim, rim, y + 0.34, y + 0.46, CEDAR); addFlatCap(b.trim, rim, y + 0.46, CEDAR); addFlatCap(b.roof, hole, y + 0.475, BARK); obstacles.push({ footprint: rim, maxY: y + 0.46 }); }
  // Fins of Mathematics & Computer, and the concrete strip the eastern ones stand on
  for (const [l, n, r, o] of MC_FINS) obstacles.push({ footprint: ring([l, n], [r, n], [r, o], [l, o]), maxY: ground((l + r) / 2, (n + o) / 2) + 12 });
  for (let z = -129.2; z < -85.8; z += 1.55) { const y = [z, z + 1.55].map(s => ground(90.5, s)); wall([90.5, z], [90.5, z + 1.55], 0.42, Math.min(...y) - 0.6, (y[0] + y[1]) / 2 + 0.07, PALE, false); }
  // Posts of the bridge between the Physical Activities Complex and the Student Life Centre
  for (const [l, n, r, o] of LINK_POSTS) obstacles.push({ footprint: ([[l, n], [r, n], [r, o], [l, o]] as Vec2[]).map(([u, v]) => site(...hall(u, v))), maxY: ground(...hall((l + r) / 2, (n + o) / 2)) + 4 });
  // Trestle across the walk under the bridge
  { const y = ground(162, -84.2); wall([160.4, -84.2], [163.5, -84.2], 0.07, y + 0.75, y + 0.9, color(0xd9a02c), true, b.trim); for (const x of [160.9, 163]) wall([x, -84.4], [x, -84], 0.03, y, y + 0.75, WHITE, false, b.trim); }

  // ---- Beds ----
  const soil = (bed: Vec2[], col: typeof BARK, lift = 0.03) => addDrapedCap(b.roof, bed.map(p => site(...p)), terrain, terrain.parkingLift + lift, col, 1);
  [...BEDS, QNC_STRIP].forEach(bed => soil(bed, BARK)); soil(MOUND, BARK); CLAY.forEach(bed => soil(bed, BARK)); soil(CLAY_WALK, BUFF_WALK, 0.055);
  // The floor of the pavilion reaches past its pillars, up to both walks and the bed
  soil(Array.from({ length: 40 }, (_, k): Vec2 => [8 + 7.7 * Math.cos(k * Math.PI / 20), -206 + 7.7 * Math.sin(k * Math.PI / 20)]), RUST_CLAY, 0.045);
  let i = 0; for (const bed of BEDS) { const xs = bed.map(p => p[0]), zs = bed.map(p => p[1]); for (let z = Math.min(...zs) + 0.6, row = 0; z < Math.max(...zs); z += 1.7, row++) for (let x = Math.min(...xs) + 0.6 + row % 2 * 0.8; x < Math.max(...xs); x += 1.6) if ([[0.45, 0], [-0.45, 0], [0, 0.45], [0, -0.45]].every(([u, v]) => inside(x + u, z + v, bed))) shrub(x, z, 0.4 + i * 7 % 5 * 0.06, 0.4 + i * 3 % 4 * 0.1, i++, i % 7 === 3 ? RED_LEAVES : LEAVES); }
  for (const [x, z, s] of [[70.5, -49.8, 0.8], [72.4, -50.4, 1], [74.4, -50.3, 0.8], [76.3, -50.7, 0.9], [77.3, -49.9, 0.9], [78.2, -48.6, 1], [78.9, -47.2, 0.85], [79.9, -46.1, 0.9], [75.3, -46.3, 1.1], [73, -44.3, 1], [72.8, -38.9, 0.7], [81.4, -40.4, 0.7], [81.9, -39.1, 0.9], [83.4, -34.8, 0.5], [84.7, -33.5, 0.6], [84.5, -30.7, 0.7], [84.4, -27.8, 0.9]]) if (!onCourt(x, z)) shrub(x, z, 0.62 * s, 0.75 * s, i++, i % 3 ? RED_LEAVES : LEAVES);
  // White kerbs round the long bed in the western yard, and the raised bed beside the bicycle racks
  const kerb = (bed: Vec2[], half: number, h: number, col = WHITE) => bed.forEach((p, k) => { const q = bed[(k + 1) % bed.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 6)); for (let j = 0; j < n; j++) { const g: Vec2 = [p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n], c: Vec2 = [p[0] + (q[0] - p[0]) * (j + 1) / n, p[1] + (q[1] - p[1]) * (j + 1) / n], y = Math.max(ground(...g), ground(...c)); wall(g, c, half, Math.min(ground(...g), ground(...c)) - 0.4, y + h, col); } });
  kerb(BEDS[0], 0.14, 0.3);
  { const [x0, z0, x1, z1] = [33.7, -65.2, 35.6, -58.3], bed: Vec2[] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]; soil(bed, BARK, 0.05); kerb(bed, 0.12, 0.3, CONCRETE); for (let z = z0 + 0.8; z < z1 - 0.4; z += 1) for (const x of [x0 + 0.55, x1 - 0.55]) shrub(x, z, 0.42, 0.6, i++); }

  // ---- Rock garden ----
  STONES.forEach(([x, z, w, d, h, turn], k) => {
    // Irregular stones: three rings of seven corners, widest near the ground, with a tilted crown
    const y = ground(x, z), c = Math.cos(turn), s = Math.sin(turn), n = 7, spin = k * 1.7, loop = (grow: number, up: number) => Array.from({ length: n }, (_, j): [number, number, number] => { const a = spin + j * 2 * Math.PI / n, r = grow * (0.86 + ((j * 5 + k * 3) % 7) * 0.045), u = Math.cos(a) * w / 2 * r, v = Math.sin(a) * d / 2 * r, [e, m] = site(x + u * c + v * s, z - u * s + v * c); return [e, y + up * h + (up > 0.5 ? ((j * 3 + k) % 4) * 0.05 * h : 0), -m]; });
    const rows = [loop(0.95, -0.25), loop(1.08, 0.32), loop(0.68, 0.86)], col = ROCKS[k % 4]; for (let r = 0; r < 2; r++) for (let j = 0; j < n; j++) { const q = (j + 1) % n; b.trim.quad(rows[r][q], rows[r][j], rows[r + 1][j], rows[r + 1][q], col); }
    const [e, m] = site(x, z), peak: [number, number, number] = [e, y + h * 1.02, -m]; for (let j = 0; j < n; j++) b.trim.tri(rows[2][(j + 1) % n], rows[2][j], peak, col);
    obstacles.push({ footprint: strip([x - c * w * 0.4, z + s * w * 0.4], [x + c * w * 0.4, z - s * w * 0.4], d * 0.4), maxY: y + h });
  });
  {
    // Pergola over the diagonal walk
    const c = Math.cos(0.795), s = Math.sin(0.795), at = (u: number, v: number): Vec2 => [62.61 + u * c + v * s, -21.83 - u * s + v * c], us = [-14.61, -8.21, -1.81, 4.59], floor = Math.max(...us.map(u => ground(...at(u, 0)))), top = floor + 3;
    for (const v of [-1.884, 1.884]) { for (const u of us) { const [x, z] = at(u, v), [e, n] = site(x, z), y = ground(x, z); addPrism(b.trim, e, n, y - 0.2, top, 0.11, 0.11, 4, TIMBER); obstacles.push({ footprint: square(x, z, 0.12), maxY: top }); } wall(at(-15.2, v), at(5.2, v), 0.07, top - 0.02, top + 0.22, TIMBER, false, b.trim); for (const u of [-11.2, -4.97, 1.75]) { const [p, q] = [at(u - 1.1, v), at(u + 1.1, v)], y = ground(...at(u, v)); wall(p, q, 0.3, y - 0.2, y + 0.42, CEDAR, true, b.trim); for (const t of [-0.6, 0, 0.6]) addLeafyShrub(b, ...site(...at(u + t, v)), y + 0.32, 0.3, 0.45, LEAVES[i++ % 4]); } }
    for (let u = -15; u < 5.2; u += 0.64) wall(at(u, -2.3), at(u, 2.3), 0.04, top + 0.22, top + 0.36, TIMBER, false, b.trim); for (const v of [-1.1, 0, 1.1]) wall(at(-15.2, v), at(5.2, v), 0.035, top + 0.36, top + 0.42, TIMBER, false, b.trim);
  }
  const place = (x: number, z: number, dx: number, dz: number) => { const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz); return { e, n, y: ground(x, z), yaw: Math.atan2(e1 - e, -(n1 - n)) }; };
  const box = (x: number, z: number, w: number, d: number, dx: number, dz: number, h: number) => { const l = Math.hypot(dx, dz), u = dx / l, v = dz / l; obstacles.push({ footprint: ring(...([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([p, q]): Vec2 => [x - v * p / 2 + u * q / 2, z + u * p / 2 + v * q / 2])), maxY: ground(x, z) + h }); };
  for (const [x, z, turn] of SEATS) { const [dx, dz] = [Math.sin(turn), Math.cos(turn)], p = place(x, z, dx, dz); bench(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), { back: true }, 2.05); box(x, z, 2.05, 0.6, dx, dz, 0.9); }

  // ---- Four low seats round the Egg ----
  for (const [x, z, dx, dz, long] of [[86.46, -52.3, 0, 1, 4], [90.33, -45.6, 0, 1, 3.8], [84.7, -48.27, 1, 0, 4.6], [92.15, -50.5, 1, 0, 4.4]]) { const p: Vec2 = [x - dz * long / 2, z - dx * long / 2], q: Vec2 = [x + dz * long / 2, z + dx * long / 2], y = Math.max(ground(...p), ground(...q)); wall(p, q, 0.26, y - 0.4, y + 0.42, STONE); wall(p, q, 0.3, y + 0.42, y + 0.5, CEDAR, false, b.trim); }
  for (const [x, z] of [[97.2, -46.15], [97.2, -40.7]]) { const [e, n] = site(x, z), y = ground(x, z); addPrism(b.panel, e, n, y - 0.2, y + 0.6, 0.42, 0.55, 14, CONCRETE); addLeafyShrub(b, e, n, y + 0.5, 0.52, 0.75, LEAVES[1]); obstacles.push({ footprint: square(x, z, 0.5), maxY: y + 1 }); }

  // ---- Plaza and lane of the Science Teaching Complex ----
  for (const [p, q, count] of STONE_ROWS) { const len = Math.hypot(q[0] - p[0], q[1] - p[1]), u: Vec2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], each = len / count; for (let k = 0; k < count; k++) { const c: Vec2 = [p[0] + u[0] * each * (k + 0.5), p[1] + u[1] * each * (k + 0.5)], y = ground(...c), l = each / 2 - 0.09; wall([c[0] - u[0] * l, c[1] - u[1] * l], [c[0] + u[0] * l, c[1] + u[1] * l], 0.33, y - 0.3, y + 0.45 + k % 3 * 0.04, k % 3 ? WHITE : PALE); } }
  // Island with the parking booth in the lane, and the gate of the yard behind the Quantum-Nano Centre
  { const p: Vec2 = [-36.6, 60.1], q: Vec2 = [-29.8, 63.1], y = Math.max(ground(...p), ground(...q)); wall(p, q, 0.6, y - 0.4, y + 0.14, WHITE); for (const [t, h, r, col] of [[0.2, 1.2, 0.27, color(0x6d747c)], [0.38, 1.2, 0.27, color(0x4f7466)], [0.6, 1.2, 0.27, color(0x8f918c)], [0.8, 1.2, 0.27, color(0x5b7396)], [0.05, 0.95, 0.09, YELLOW], [0.95, 0.95, 0.09, YELLOW], [0.1, 0.95, 0.09, YELLOW], [0.91, 0.95, 0.09, YELLOW]] as const) { const x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; addPrism(b.trim, ...site(x, z), y + 0.1, y + 0.14 + h, r, r, r > 0.2 ? 4 : 8, col); } obstacles[obstacles.length - 1].maxY = y + 1.6; }
  { const y = ground(-32.3, 0.1); addPrism(b.trim, ...site(-32.3, 0.1), y, y + 1.1, 0.22, 0.22, 4, YELLOW); obstacles.push({ footprint: square(-32.3, 0.1, 0.25), maxY: y + 1.1 }); wall([-37.2, 0.1], [-32.3, 0.1], 0.04, y + 0.92, y + 1.02, WHITE, false, b.trim); for (const x of [-36.6, -35.2, -33.8]) wall([x, 0.1], [x + 0.5, 0.1], 0.046, y + 0.915, y + 1.025, color(0xb8392f), false, b.trim); }

  // Timber board and two pale boxes on the low east wing of Chemistry 2
  { const y = ground(163.9, -61.2), wood = color(0xb07a3c); for (const z of [-61.72, -60.68]) wall([163.62, z - 0.05], [163.62, z + 0.05], 0.06, y, y + 1.75, wood, false, b.trim); for (const h of [0.55, 1.62]) wall([163.62, -61.72], [163.62, -60.68], 0.05, y + h, y + h + 0.1, wood, false, b.trim); wall([163.6, -61.5], [163.6, -60.9], 0.04, y + 0.75, y + 1.5, color(0x5a4030), false, b.trim); for (const z of [-60.05, -62.9]) wall([163.23, z - 0.25], [163.23, z + 0.25], 0.12, y + 1.2, y + 1.65, WHITE, false, b.trim); }
  // Blank panels: over the booth, the tall slab by the lane, the pillar by the bridge and the board on two posts north of the Quantum-Nano Centre
  { const y = ground(-35.4, 60.5); wall([-35.27, 60.2], [-35.56, 60.85], 0.05, y + 1.45, y + 2.65, BLACK, false, b.trim); wall([-35.38, 60.49], [-35.44, 60.57], 0.04, y, y + 1.5, BLACK, false, b.trim); }
  wall([-54.08, 78.35], [-54.21, 79.35], 0.12, ground(-54.15, 78.85) - 0.1, ground(-54.15, 78.85) + 3.3, BLACK, true, b.trim);
  { const y = ground(-91.28, -146.25); wall([-91.53, -146.5], [-91.03, -146], 0.33, y - 0.1, y + 2.4, color(0x8d949b), true, b.trim); wall([-91.55, -146.52], [-91.01, -145.98], 0.36, y - 0.1, y + 0.12, BLACK, false, b.trim); }
  { const y = ground(19.7, -81.3); wall([19.1, -81.93], [20.34, -80.64], 0.04, y + 0.74, y + 1.54, color(0x9a5f45), true, b.trim); for (const [x, z] of [[19.1, -81.93], [20.34, -80.64]]) wall([x - 0.05, z], [x + 0.05, z], 0.05, y - 0.1, y + 1.6, CEDAR, false, b.trim); }

  // ---- Furniture ----
  box(-41, -36.33, 12.6, 0.62, 0, 1, 0.48);
  for (const [x, z, dx, dz, w] of BENCHES) { const p = place(x, z, dx, dz); bench(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), { back: true }, w); box(x, z, w, 0.55, dx, dz, 0.9); }
  { const [x, z] = hall(-241, -132), [u, v] = hall(0, -1), p = place(x, z, u, v); bench(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), { back: true }, 1.9); box(x, z, 1.9, 0.55, u, v, 0.9); const [c, d] = hall(-239.3, -132); addPrism(b.trim, ...site(c, d), ground(c, d), ground(c, d) + 0.85, 0.24, 0.28, 10, GREEN); }
  for (const [x, z, dx, dz, n] of RACKS) { const p = place(x, z, dx, dz); bikeRack(new DetailFrame(b.trim, p.e, p.n, p.y + 0.06, p.yaw), n, Math.abs(Math.round(x)), 0.2); box(x, z, n * 0.8, 1.86, dx, dz, 1); }
  for (const [x, z, turn] of TABLES) { const [dx, dz] = [Math.sin(turn), Math.cos(turn)], p = place(x, z, dx, dz); picnicTable(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), CHAR); box(x, z, 1.85, 1.7, dx, dz, 0.8); }
  // Under the sail: tables with something to eat on them, benches along the open side and a counter with food and drinks
  { const y = A15_DATUM + 0.1, set = (x: number, z: number, r: number, h: number, col: typeof CHAR, up = 0.785, n = 10) => addPrism(b.trim, ...site(x, z), y + up, y + up + h, r, r * 0.92, n, col), CRUST = color(0xd9a55a), TOMATO = color(0xb8392f);
    for (const [k, [x, z]] of ([[-10.3, -130.6], [-6.9, -130.6], [-10.3, -125.5], [-6.9, -125.5], [-10.3, -120.4], [-6.9, -120.4]] as Vec2[]).entries()) {
      const p = place(x, z, 0, 1); picnicTable(new DetailFrame(b.trim, p.e, p.n, y, p.yaw), CEDAR); box(x, z, 1.85, 1.7, 0, 1, 0.8);
      for (const [u, v] of [[-0.55, 0.16], [0.5, -0.16]]) { set(x + u, z + v, 0.13, 0.015, WHITE); set(x + u, z + v, 0.085, 0.06, k % 2 ? CRUST : GREEN); set(x + u + 0.22, z + v, 0.04, 0.11, k % 3 ? BLUE : TOMATO); }
      if (k % 2 === 0) { set(x, z, 0.2, 0.03, STEEL, 0.785, 14); set(x, z, 0.17, 0.025, CRUST, 0.815, 14); for (const [u, v] of [[0.06, 0.05], [-0.07, 0.03], [0.01, -0.08]]) set(x + u, z + v, 0.03, 0.01, TOMATO, 0.84, 6); }
    }
    for (const z of [-128, -123]) { const p = place(-4.2, z, -1, 0); bench(new DetailFrame(b.trim, p.e, p.n, y, p.yaw), { back: true }, 1.9); box(-4.2, z, 1.9, 0.55, -1, 0, 0.9); }
    block(-10.8, -115.2, -5.4, -114.5, y, y + 0.88, PALE, true, b.trim); block(-10.9, -115.35, -5.3, -114.4, y + 0.88, y + 0.94, CEDAR, false, b.trim);
    for (let k = 0; k < 4; k++) { const x = -10.2 + k * 0.85; block(x - 0.32, -115.1, x + 0.32, -114.65, y + 0.94, y + 0.98, STEEL, false, b.trim); for (const u of [-0.18, 0, 0.18]) set(x + u, -114.88, 0.075, 0.08, [CRUST, TOMATO, GREEN, YELLOW][k], 0.98, 8); }
    for (const [x, col] of [[-6.7, BLUE], [-6.3, YELLOW]] as const) { set(x, -114.88, 0.13, 0.34, col, 0.94); set(x, -114.88, 0.05, 0.06, BLACK, 1.28, 6); } for (let k = 0; k < 3; k++) set(-5.85 + k % 2 * 0.12, -114.98 + k * 0.1, 0.04, 0.11, WHITE, 0.94, 8); }
  for (const [x, z] of BINS) { const y = ground(x, z); block(x - 0.32, z - 0.38, x + 0.32, z + 0.38, y, y + 0.98, BLUE, true, b.trim); block(x - 0.35, z - 0.42, x + 0.35, z + 0.42, y + 0.98, y + 1.08, color(0x234a7d), false, b.trim); }
  for (const [x, z, dx, dz] of LAMPS) { const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz); if (!inA15(e, n)) continue; addLamppost(b, e, n, ground(x, z), Math.atan2(n1 - n, e1 - e)); obstacles.push({ footprint: square(x, z, 0.2), maxY: ground(x, z) + 6 }); }
  return obstacles;
}
