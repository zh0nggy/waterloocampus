import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { A06_HOMES, homePoint, homeRing, homeUpper, OPEN_FLOORS, type Home } from "../a06Homes";
import type { Obstacle } from "../collision";
import type { Terrain } from "../terrain";
import { addRail } from "./a05Homes";
import { addRidgeRoof, addSoffit, color } from "./a05Shell";
import { ELEVATIONS, type Elevation, type Finish, type Glazing } from "./a06Facades";
import { addFlatCap, addRingWalls, addRoofCoping, addWallBand, ringTerrainRange, type EastBuckets } from "./eastShared";

// Apartments, row houses and shops between Phillip, Columbia and Lester.
// Each wall of a footprint has its own finishes and window schedule.

type Material = "brick" | "siding" | "panel" | "trim";
const finishes: Record<Finish, [Material, number]> = {
  russet: ["siding", 0x9a7468], bone: ["siding", 0xdad9d3], straw: ["panel", 0xc8b47c], ivory: ["panel", 0xdcd8c6],
  charcoal: ["panel", 0x4a4947], block: ["panel", 0xb3a995], white: ["panel", 0xe2e2de], red: ["brick", 0xd0917b],
  split: ["panel", 0xb8aa98], pebble: ["trim", 0x9b9282], silver: ["panel", 0xc4c4c6], steel: ["panel", 0x747e8c],
  buff: ["panel", 0xc9bba2], stone: ["brick", 0xd9d0bf], sand: ["panel", 0xcbbb9c], chestnut: ["brick", 0xc58673],
  cream: ["panel", 0xc9bcab], render: ["panel", 0xd2c9b5], putty: ["panel", 0xb2a68f], graphite: ["panel", 0x504c4c],
  oat: ["brick", 0xd0b096], boards: ["siding", 0xded9c8], brick: ["brick", 0x93766c], clap: ["siding", 0xdacdb8],
  concrete: ["trim", 0xb4a796], honey: ["brick", 0xd2b48e], rust: ["siding", 0x84442c], honeyblock: ["panel", 0xb9a78f],
  enamel: ["trim", 0xd01c14], grey: ["panel", 0xcacac4], black: ["trim", 0x262626],
};
const wallColors = Object.fromEntries(Object.entries(finishes).map(([k, [, hex]]) => [k, color(hex)])) as Record<Finish, THREE.Color>;
const glazing: Record<Glazing, THREE.Color> = {
  dark: color(0x43525c), blue: color(0x506a7c), stair: color(0x4f6f80), pale: color(0xd8cec0),
  dim: color(0x787574), pane: color(0x4a5a63), teal: color(0x33474c), win: color(0x3c4a54),
};

type Tone = keyof typeof tones;
const tones = {
  mist: 0xc9ccca, unit: 0x9a9d9c, silver: 0xc4c4c6, steel: 0x747e8c, white: 0xe2e2de, hood: 0x3a4a48, graphite: 0x504c4c,
  bronze: 0x5c4a3c, buff: 0xc9bba2, pebble: 0x9b9282, precast: 0xc4bfb3, oat: 0xb8946f, split: 0xb8aa98, cream: 0xc9bcab, enamel: 0xd01c14,
};
const toneColors = Object.fromEntries(Object.entries(tones).map(([k, hex]) => [k, color(hex)])) as Record<Tone, THREE.Color>;
/** West, north, east and south on the plan, then bottom and top above the floor. */
type Block = [number, number, number, number, number, number, Tone];
/** Rooftop units, canopies, balcony slabs and planters. */
const details: Record<string, Block[]> = {
  w43250648: [
    [14.12, 7.8, 15.92, 9.2, 5, 12.4, "mist"], [5.02, 7.4, 6.52, 8.6, 5, 11.9, "mist"],
  ],
  w742358012: [
    [7.23, 13.25, 9.03, 15.05, 5, 12.1, "mist"], [5.83, 11.55, 7.73, 12.95, 5, 12.3, "mist"],
    [6.93, 19.15, 10.33, 20.75, 3.4, 3.7, "hood"],
  ],
  w742358011: [
    [9.91, 9.9, 11.81, 11.4, 4.6, 12.6, "mist"], [11.01, 11.9, 13.21, 13.5, 4.6, 11.9, "mist"],
    [19.11, 10.8, 20.41, 14.6, 3.6, 3.9, "hood"],
  ],
  w43250649: [
    [6.96, 10.64, 8.46, 12.24, 4.6, 12.5, "mist"], [8.86, 14.24, 10.56, 15.74, 4.6, 12.1, "mist"],
    [5.46, -0.26, 8.96, 1.34, 3.6, 3.9, "hood"],
  ],
  w718222524: [
    [42.78, 5.73, 48.88, 8.73, 29.6, 31.9, "unit"], [26.88, 5.83, 32.98, 8.63, 29.6, 31.9, "unit"],
    [58.38, 24.73, 61.18, 30.83, 29.6, 31.9, "unit"], [56.28, 10.13, 58.98, 15.93, 29.6, 31.9, "unit"],
    [57.48, 53.93, 60.38, 58.73, 29.6, 31.9, "unit"], [36.48, 67.03, 41.68, 69.83, 29.6, 31.9, "unit"],
    [49.58, 34.83, 63.08, 53.43, 29.6, 33.3, "silver"], [50.88, 37.03, 56.48, 47.93, 32.6, 35.8, "steel"],
  ],
  w461743253: [
    [12.83, 25.43, 14.46, 27.99, 20.6, 22.6, "unit"], [12.84, 21.43, 14.47, 23.98, 20.6, 22.6, "unit"],
    [10.39, 41.87, 12.14, 43.53, 17.6, 19.2, "unit"], [10.36, 6.06, 12.11, 7.71, 17.6, 19.2, "unit"],
    [22.14, 21.41, 24.86, 28.34, 3.35, 3.6, "hood"],
  ],
  w461743254: [
    [12.89, 25.47, 14.52, 28.03, 21.1, 22.5, "unit"], [12.9, 21.47, 14.53, 24.03, 21.1, 22.5, "unit"],
    [10.45, 41.92, 12.2, 43.57, 17.1, 19, "unit"], [10.42, 6.1, 12.17, 7.76, 17.1, 19, "unit"],
    [22.21, 21.35, 24.82, 28.28, 3.35, 3.6, "hood"],
  ],
  w191973443: [
    [10.73, 26.25, 16.38, 32, 20.5, 23.6, "unit"], [21.68, 20.9, 25.96, 29.19, 2.9, 3.2, "bronze"],
  ],
  w219960303: [
    [22.49, 5.18, 28.58, 10.04, 11.4, 13, "buff"], [26.98, 2.78, 29.13, 9.63, 3.45, 3.7, "graphite"],
  ],
  w219960304: [
    [12.18, 0.39, 22.56, 3.53, 17.9, 19.4, "pebble"], [23.58, 0, 24.25, 4.09, 3.8, 4, "graphite"],
    [24.55, 4.8, 25.12, 9.2, 3.65, 3.8, "precast"], [24.55, 4.8, 25.12, 9.2, 6.65, 6.8, "precast"],
    [24.55, 4.8, 25.12, 9.2, 9.25, 9.4, "precast"], [24.55, 4.8, 25.12, 9.2, 12.55, 12.7, "precast"],
    [24.55, 4.8, 25.12, 9.2, 15.55, 15.7, "precast"],
  ],
  w219960305: [
    [26.38, 4.37, 27.05, 15.56, 17.6, 18.7, "oat"], [26.31, 8.07, 27.23, 11.86, 18.5, 19.8, "oat"],
    [27.04, 1.73, 30.01, 7.97, -0.2, 1.3, "split"], [27.02, 11.93, 29.99, 18.17, -0.2, 1.3, "split"],
    [27.03, 7, 28.4, 12.97, 8.1, 8.3, "precast"],
  ],
  w219960306: [
    [27.01, 3.12, 27.99, 6.99, 12.2, 13.8, "cream"], [27.39, 0.52, 27.92, 2.9, 3.35, 3.5, "precast"],
    [27.38, 7.22, 27.9, 9.6, 3.35, 3.5, "precast"], [27.39, 0.52, 27.92, 2.9, 6.45, 6.6, "precast"],
    [27.38, 7.22, 27.9, 9.6, 6.45, 6.6, "precast"], [27.39, 0.52, 27.92, 2.9, 9.55, 9.7, "precast"],
    [27.38, 7.22, 27.9, 9.6, 9.55, 9.7, "precast"],
  ],
  w421349146: [
    [21.55, 3.62, 23.13, 8.78, 2.4, 2.6, "white"], [21.54, -0.11, 21.97, 7.38, 8.1, 8.3, "white"],
  ],
  w143670689: [
    [-0.2, 3.35, 19.7, 13.05, 3.7, 3.85, "enamel"], [7.5, 2.35, 9.4, 3.65, 0, 5, "enamel"],
    [6.6, 8.05, 8.8, 9.45, 3.6, 4.9, "unit"],
  ],
  w767464772: [
    [6.5, 13.55, 12.7, 17.65, 3.8, 7.4, "white"], [3.6, 6.55, 5.9, 8.45, 3.8, 4.9, "unit"],
    [0.8, -1.15, 7.7, 0.05, 2.45, 2.75, "white"],
  ],
};

interface Recess { edge: number; u: Vec2; y: Vec2; depth: number; open?: "left" | "right"; slabs?: number[] }
interface PitchedRoof { rect: [number, number, number, number]; eave: number; ridge: number; gable?: boolean; east?: boolean; over?: number }
interface Style {
  frame: number;
  trim: number;
  /** Shingled roofs over parts of the plan. The rest of the home is flat. */
  roofs?: PitchedRoof[];
  shingles?: number;
  recesses?: Recess[];
  /** Edges with a small roof over each pair of doors. */
  hoods?: number[];
  /** White front doors with a small light, in place of glass ones. */
  panelDoors?: boolean;
  /** Low wings beside the main block, as [west, north, east, south, top]. */
  wings?: [number, number, number, number, number][];
  /** Window bays that project 0.8 m, as [edge, left, right, bottom, top]. */
  bays?: [number, number, number, number, number][];
  /** Columns under an open floor, as [edge, spacing, first]. */
  columns?: [number, number, number][];
}
const doorColor = color(0xe9e7df);
const slate = 0x5d5a57, shingle = 0x6b6259;
/** Three gabled blocks in a row. The middle one steps back by the jog. */
const row = (width: number, depth: number, a: number, b: number, north: number, south: number, eave: number, ridge: number): PitchedRoof[] => [
  { rect: [0, north, a, depth], eave, ridge, gable: true, east: true, over: 0.35 },
  { rect: [a, 0, b, depth - south], eave, ridge, gable: true, east: true, over: 0.35 },
  { rect: [b, north, width, depth], eave, ridge, gable: true, east: true, over: 0.35 },
];
const wcri: Style = { frame: 0xe4e2da, trim: 0xe2e2de };
const mews = (roofs: PitchedRoof[], hoods: number[], trim = 0x5c4a3c): Style => ({ frame: 0xe0dbcf, trim, shingles: shingle, roofs, hoods, panelDoors: true });
const ensuites: Style = {
  frame: 0x3a3d3f, trim: 0xc9bba2,
  bays: [16, 20].flatMap(edge => [[edge, 0.05, 2.65, 3.75, 18.2], [edge, 5.6, 8.35, 3.75, 18.2]] as [number, number, number, number, number][]),
};
const styles: Record<string, Style> = {
  w43250648: wcri,
  w742358012: { ...wcri, wings: [[-5.17, 9.45, 0.03, 18.55, 2.6]] },
  w742358011: { ...wcri, wings: [[9.71, 20.9, 18.01, 26.1, 2.7]] },
  w43250649: wcri,
  w718222524: { frame: 0x3f4447, trim: 0xc4c4c6 },
  w461743253: ensuites,
  w461743254: ensuites,
  w191973443: { ...ensuites, bays: undefined, recesses: [
    { edge: 10, u: [0, 7.75], y: [3.2, 18.45], depth: 1.12, open: "left", slabs: [3.2, 6.3, 9.3, 12.3, 15.3] },
    { edge: 10, u: [21, 28.72], y: [3.2, 18.45], depth: 1.12, open: "right", slabs: [3.2, 6.3, 9.3, 12.3, 15.3] },
    { edge: 9, u: [0, 1.13], y: [3.2, 18.45], depth: 0 }, { edge: 11, u: [0, 1.13], y: [3.2, 18.45], depth: 0 },
  ] },
  w219960303: { frame: 0xe2ded1, trim: 0x57514b, shingles: slate, columns: [[7, 6.75, 6.5]],
    roofs: [{ rect: [0, 0, 26.52, 8.96], eave: 11.6, ridge: 13.5 }] },
  w219960304: { frame: 0x3a3d3f, trim: 0x57514b, columns: [[1, 5.75, 0.25]] },
  w219960305: { frame: 0xe2ded1, trim: 0xb2a68f, shingles: slate, roofs: [{ rect: [0, 0, 27.06, 20.02], eave: 17.9, ridge: 21.5 }],
    recesses: [{ edge: 2, u: [7.25, 12.75], y: [-3, 14.7], depth: 1.3 }] },
  w219960306: { frame: 0xe2ded1, trim: 0xe2ded1, shingles: slate,
    roofs: [{ rect: [0, 0, 27.25, 10.14], eave: 12.5, ridge: 14.5 }, { rect: [26.6, 3, 29.3, 7.1], eave: 3, ridge: 4, gable: true, east: true, over: 0.15 }] },
  w219960307: { frame: 0xe2ded1, trim: 0xe2ded1, shingles: slate, roofs: [{ rect: [0, 0, 27.57, 8.2], eave: 9.7, ridge: 11.2 }] },
  w421349146: { frame: 0xe2ded1, trim: 0xe2e2de, shingles: slate, roofs: [{ rect: [0, 0, 21.62, 8.75], eave: 11, ridge: 12.7 }] },
  w140247907: mews(row(23.13, 10.68, 9.25, 18.5, 1.08, 1.11, 5.2, 6.9), [7, 9, 11]),
  w157491219: mews(row(23.15, 10.81, 9.28, 18.55, 1.08, 1.11, 5.2, 6.9), [7, 9, 11]),
  w133945839: mews(row(23.15, 11.3, 9.27, 18.55, 1.08, 1.11, 5.05, 6.75), [7, 9, 11]),
  w133945842: mews([
    { rect: [1.1, 0, 10.94, 4.82], eave: 5.05, ridge: 6.85, gable: true, over: 0.35 }, { rect: [0, 4.82, 9.82, 14.48], eave: 5.05, ridge: 6.85, gable: true, over: 0.35 },
    { rect: [1.1, 14.48, 10.94, 24.16], eave: 5.05, ridge: 6.85, gable: true, over: 0.35 },
  ], [0, 2, 10]),
  w133945857: mews([
    { rect: [0, 0, 10.6, 10.84], eave: 7.65, ridge: 9.65, gable: true, east: true, over: 0.35 }, { rect: [10.6, 0.94, 31.76, 11.77], eave: 7.65, ridge: 9.65, gable: true, east: true, over: 0.35 },
    { rect: [31.76, 0, 42.34, 10.84], eave: 7.65, ridge: 9.65, gable: true, east: true, over: 0.35 },
  ], [7, 9, 11]),
  w219960301: mews([{ rect: [0, 0, 13.64, 8.95], eave: 5.2, ridge: 7.1, over: 0.55 }], [], 0xe2e2de),
  w219960302: mews([
    { rect: [0, 1.66, 12.78, 9.11], eave: 2.2, ridge: 4, over: 0.45 }, { rect: [0, 1.66, 8.88, 14.89], eave: 2.2, ridge: 4, over: 0.45 },
    { rect: [0.2, 1.1, 3.3, 5], eave: 2.25, ridge: 3.4, gable: true, over: 0.2 }, { rect: [9.5, 1.1, 12.6, 5], eave: 2.25, ridge: 3.4, gable: true, over: 0.2 },
  ], [], 0x6a5f54),
  w143670689: { frame: 0xdedfdd, trim: 0xe2e2de },
  w767464772: { frame: 0x34383a, trim: 0x262626 },
};

const area = ([, l, r, lo, hi]: Elevation["walls"][number]) => (r - l) * (hi - lo);
/** The finish covering most of a wall. */
const main = (e: Elevation): Finish => {
  const sums = new Map<Finish, number>();
  for (const w of e.walls) sums.set(w[0], (sums.get(w[0]) ?? 0) + area(w));
  return [...sums].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "buff";
};

function buildHome(id: string, home: Home, b: EastBuckets, terrain: Terrain): Obstacle[] {
  const style = styles[id], ring = homeRing(home), y0 = home.floor, [wallTop, roofTop] = home.roof;
  const low = ringTerrainRange(ring, terrain).minY - 1.2 - y0, open = OPEN_FLOORS[id], bottom = open?.clear ?? low;
  const frame = color(style.frame), trim = color(style.trim), roofCol = color(0x74767a), obstacles: Obstacle[] = [];
  const plan = (u: number, v: number) => homePoint(home, u, v);
  const rect = ([l, t, r, s]: [number, number, number, number]): Vec2[] => [plan(l, t), plan(l, s), plan(r, s), plan(r, t)];

  const facade = (loop: Vec2[], sides: Elevation[], from: number, top: number, recesses: Recess[] = [], bays: Style["bays"] = []) => loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length], length = Math.hypot(q[0] - p[0], q[1] - p[1]), side = sides[i];
    if (!side) return;
    const out: Vec2 = [(q[1] - p[1]) / length, -(q[0] - p[0]) / length], base = main(side);
    const holes = recesses.filter(r => r.edge === i);
    const at = (u: number, d: number): Vec2 => [p[0] + (q[0] - p[0]) * u / length + out[0] * d, p[1] + (q[1] - p[1]) * u / length + out[1] * d];
    const band = (finish: Finish, l: number, r: number, lo: number, hi: number, off: number) => {
      if (r - l > 0.04 && hi - lo > 0.04) addWallBand(b[finishes[finish][0]], p, q, l / length, r / length, y0 + lo, y0 + hi, off, wallColors[finish]);
    };
    /** Depth of the recess around a point on the wall. */
    const depth = (u: number, y: number) => bays.some(([edge, l, r, lo]) => edge === i && u > l && u < r && y > lo) ? -0.8 : holes.find(h => u > h.u[0] && u < h.u[1] && y > h.y[0] && y < h.y[1])?.depth ?? 0;

    const cuts = [...new Set([0, length, ...holes.flatMap(h => h.u).filter(u => u > 0 && u < length)])].sort((a, c) => a - c);
    for (let k = 1; k < cuts.length; k++) {
      const mid = (cuts[k - 1] + cuts[k]) / 2, gap = holes.find(h => mid > h.u[0] && mid < h.u[1]);
      if (!gap) band(base, cuts[k - 1], cuts[k], from, top, 0);
      else {
        band(base, cuts[k - 1], cuts[k], from, Math.max(from, gap.y[0]), 0);
        band(base, cuts[k - 1], cuts[k], gap.y[1], top, 0);
      }
    }
    for (const [finish, l, r, lo, hi] of side.walls) {
      if (finish === base) continue;
      // Bands at the foot of a wall carry on into the ground.
      const y = Math.max(from, lo < -0.5 ? low : lo), end = Math.min(length, r);
      for (let k = 1; k < cuts.length; k++) {
        const a = Math.max(l, cuts[k - 1]), c = Math.min(end, cuts[k]);
        if (c - a > 0.04) band(finish, a, c, y, Math.min(top, hi), 0.03 - Math.max(0, depth((a + c) / 2, (Math.max(y, lo) + hi) / 2)));
      }
    }
    for (const h of holes) if (h.depth) {
      const lo = Math.max(low, h.y[0]), hi = Math.min(top, h.y[1]), [a, c] = [Math.max(0, h.u[0]), Math.min(length, h.u[1])];
      band(base, a, c, lo, hi, -h.depth);
      const col = wallColors[base], wall = b[finishes[base][0]];
      if (h.open !== "left") addWallBand(wall, at(a, 0), at(a, -h.depth), 0, 1, y0 + lo, y0 + hi, 0, col);
      if (h.open !== "right") addWallBand(wall, at(c, -h.depth), at(c, 0), 0, 1, y0 + lo, y0 + hi, 0, col);
      addSoffit(b.trim, [at(a, 0), at(a, -h.depth), at(c, -h.depth), at(c, 0)].reverse(), y0 + hi, trim);
      for (const slab of h.slabs ?? []) {
        const loop = [at(a, 0.08), at(c, 0.08), at(c, -h.depth), at(a, -h.depth)].reverse();
        addRingWalls(b.trim, loop, y0 + slab - 0.2, y0 + slab, toneColors.precast);
        addFlatCap(b.trim, loop, y0 + slab, toneColors.precast);
        addSoffit(b.trim, loop, y0 + slab - 0.2, toneColors.precast);
        const rail = (e: Vec2, f: Vec2) => addRail(b, e, f, y0 + slab, y0 + slab, 1.05, toneColors.graphite, 0.6);
        rail(at(a, 0), at(c, 0));
        if (h.open === "left") rail(at(a, -h.depth), at(a, 0));
        if (h.open === "right") rail(at(c, 0), at(c, -h.depth));
      }
    }
    for (const [edge, l, r, lo, hi] of bays) if (edge === i) {
      const loop = [at(l, 0), at(l, 0.8), at(r, 0.8), at(r, 0)];
      addRingWalls(b.panel, loop, y0 + lo, y0 + hi, wallColors.steel);
      addFlatCap(b.trim, loop, y0 + hi, wallColors.steel);
      addSoffit(b.trim, loop, y0 + lo, wallColors.steel);
    }
    for (const [kind, width, height, lefts, sills] of side.windows) for (const sill of sills) for (const l of lefts) {
      const mid = l + width / 2, off = -depth(mid, sill + height / 2);
      if (sill + height > top + 0.05 || sill + height < from) continue;
      const pane = (x0: number, x1: number, lo: number, hi: number, d: number, acc: EastBuckets["trim"], col: THREE.Color) =>
        addWallBand(acc, p, q, x0 / length, x1 / length, y0 + lo, y0 + hi, off + d, col);
      if (style.panelDoors && kind === "pane" && height > 1.9 && height < 2.2 && sill < 0.1) {
        // The survey rectangle includes the letter box and light beside the door.
        const x = l + Math.max(0, (width - 0.98) / 2), end = x + Math.min(width, 0.98);
        pane(x - 0.08, end + 0.08, sill, sill + height + 0.08, 0.05, b.trim, toneColors.white);
        pane(x, end, sill + 0.02, sill + height, 0.09, b.trim, doorColor);
        pane(x + 0.18, end - 0.18, sill + height * 0.52, sill + height - 0.22, 0.11, b.glass, glazing[kind]);
        continue;
      }
      // Shutters beside the upper windows on brick.
      if (style.panelDoors && style.hoods?.includes(i) && sill > 2.6 && side.walls.some(w => w[0] === "brick" && w[4] > 4)) {
        for (const s of [l - 0.42, l + width + 0.08]) pane(s, s + 0.34, sill, sill + height, 0.06, b.trim, toneColors.cream);
      }
      const flat = kind === "pale" || kind === "dim", lip = Math.min(0.07, Math.max(0, l), Math.max(0, length - l - width));
      if (!flat) pane(l - lip, l + width + lip, sill - 0.07, sill + height + 0.07, 0.06, b.trim, frame);
      pane(l, l + width, sill, sill + height, flat ? 0.05 : 0.09, flat ? b.panel : b.glass, glazing[kind]);
      // One mullion through each wide window.
      if (!flat && width > 1.3) for (let k = 1, n = Math.round(width / 1.1); k < n; k++) {
        const x = l + width * k / n;
        pane(x - 0.03, x + 0.03, sill, sill + height, 0.1, b.trim, frame);
      }
    }
    // Shallow roofs over the paired back doors.
    if (loop === ring && style.hoods?.includes(i)) {
      const doors = side.windows.filter(w => w[0] === "pane" && w[2] > 2 && w[1] > 1.4).flatMap(w => w[3].map((l): Vec2 => [l, l + w[1]])).sort((a, c) => a[0] - c[0]);
      const spans: Vec2[] = [];
      for (const d of doors) {
        const last = spans.at(-1);
        if (last && d[0] - last[1] < 1.8) last[1] = d[1]; else spans.push([...d]);
      }
      for (const [l, r] of spans) {
        const loop = [at(l - 0.05, 0), at(l - 0.05, 0.9), at(r + 0.05, 0.9), at(r + 0.05, 0)];
        const v = ([e, n]: Vec2, y: number): [number, number, number] => [e, y0 + y, -n], [A, B, C, D] = loop;
        b.roof.quad(v(B, 2.45), v(C, 2.45), v(D, 2.62), v(A, 2.62), color(shingle));
        addRingWalls(b.trim, loop, y0 + 2.33, y0 + 2.45, trim);
        addSoffit(b.trim, loop, y0 + 2.33, trim);
      }
    }
  });

  facade(ring, ELEVATIONS[id], bottom, wallTop, style.recesses, style.bays);
  if (open) {
    const core = open.core.map(([u, v]) => plan(u, v)), base = id === "w219960304" ? "red" : "chestnut";
    addRingWalls(b.brick, core, y0 + low, y0 + bottom, wallColors[base]);
    addSoffit(b.trim, ring, y0 + bottom, toneColors.cream);
    // Doors and windows in the part of the ground floor that lines up with the walls above.
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (const [kind, width, height, lefts, sills] of ELEVATIONS[id][i].windows) for (const sill of sills) for (const l of lefts) if (sill + height < bottom) {
        addWallBand(b.trim, p, q, (l - 0.07) / length, (l + width + 0.07) / length, y0 + sill - 0.07, y0 + sill + height + 0.07, 0.06, frame);
        addWallBand(b.glass, p, q, l / length, (l + width) / length, y0 + sill, y0 + sill + height, 0.09, glazing[kind]);
      }
    });
    for (const [edge, step, first] of style.columns ?? []) {
      const p = ring[edge], q = ring[(edge + 1) % ring.length], length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const u: Vec2 = [(q[0] - p[0]) / length, (q[1] - p[1]) / length];
      for (let s = first; s < length; s += step) {
        const e = p[0] + u[0] * s - u[1] * 0.3, n = p[1] + u[1] * s + u[0] * 0.3;
        b.trim.box(e, y0 + (low + bottom) / 2, -n, 0.45, bottom - low, 0.45, Math.atan2(u[1], u[0]), toneColors.cream);
        obstacles.push({ footprint: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, c]): Vec2 => [e + 0.22 * (a * u[0] - c * u[1]), n + 0.22 * (a * u[1] + c * u[0])]), maxY: y0 + bottom });
      }
    }
  }

  // Roofs. A pitched part sits on a flat cap that closes the attic.
  addFlatCap(b.roof, ring, y0 + wallTop, roofCol);
  for (const r of style.roofs ?? []) {
    const [l, t, e, s] = r.rect, corners = rect(r.rect), long = r.east ?? e - l >= s - t;
    const dir: Vec2 = long ? [corners[2][0] - corners[1][0], corners[2][1] - corners[1][1]] : [corners[1][0] - corners[0][0], corners[1][1] - corners[0][1]];
    const len = Math.hypot(...dir), gable: Finish = style.panelDoors ? "clap" : main(ELEVATIONS[id][0]);
    addRidgeRoof(b, corners, y0 + r.eave, y0 + r.ridge, color(style.shingles ?? slate), {
      gable: r.gable, ridge: [dir[0] / len, dir[1] / len], over: r.over ?? 0.5, end: 0.2, fascia: trim,
      wall: b[finishes[gable][0]], wallCol: wallColors[gable],
    });
  }
  if (!style.roofs) addRoofCoping(b.trim, ring, y0 + wallTop, roofTop - wallTop, 0.3, trim);
  if (home.upper) {
    const upper = homeUpper(home), top = id === "w191973443" ? 21.3 : 21.5 - (id === "w461743254" ? 0.2 : 0);
    addRingWalls(b.panel, upper, y0 + wallTop - 0.1, y0 + top, wallColors.sand);
    const sides = ELEVATIONS[`${id}-upper`];
    if (sides) facade(upper, sides, wallTop, top);
    addFlatCap(b.roof, upper, y0 + top, roofCol);
    addRoofCoping(b.trim, upper, y0 + top, 0.25, 0.3, trim);
  }

  const [ox, oy] = plan(0, 0), [ex, ey] = plan(1, 0), yaw = Math.atan2(ey - oy, ex - ox);
  for (const [l, t, r, s, lo, hi, tone] of details[id] ?? []) {
    const [e, n] = plan((l + r) / 2, (t + s) / 2), foot = lo < 1 ? low : lo;
    b[tone === "oat" || tone === "split" ? "brick" : "trim"].box(e, y0 + (foot + hi) / 2, -n, r - l, hi - foot, s - t, yaw, toneColors[tone]);
    if (lo < 1) obstacles.push({ footprint: rect([l, t, r, s]), maxY: y0 + hi });
  }
  for (const [l, t, r, s, top] of style.wings ?? []) {
    const loop = rect([l, t, r, s]);
    addRingWalls(b.siding, loop, y0 + low - 0.6, y0 + top, wallColors.russet);
    addFlatCap(b.roof, loop, y0 + top, roofCol);
    addRoofCoping(b.trim, loop, y0 + top, 0.2, 0.25, trim);
    obstacles.push({ footprint: loop, maxY: y0 + top });
  }
  if (id === "w742358012") {
    // Bin store doors facing the drive from Phillip.
    const [p, q] = [plan(-5.17, 9.45), plan(-5.17, 18.55)];
    addWallBand(b.trim, p, q, 0.32, 0.68, y0 - 1, y0 + 1.6, 0.05, color(0x9a9d9c));
    addWallBand(b.trim, p, q, 0.495, 0.505, y0 - 1, y0 + 1.6, 0.07, color(0x5c6062));
  }
  if (id === "w219960307") {
    // Porch roof on two posts.
    const [A, B, C, D] = [plan(27.5, 0.25), plan(27.5, 7.95), plan(29.6, 7.95), plan(29.6, 0.25)], v = ([e, n]: Vec2, y: number): [number, number, number] => [e, y0 + y, -n];
    b.roof.quad(v(C, 3.4), v(D, 3.4), v(A, 4.1), v(B, 4.1), color(slate));
    addRingWalls(b.trim, [A, B, C, D], y0 + 3.2, y0 + 3.4, trim);
    addSoffit(b.trim, [A, B, C, D], y0 + 3.2, trim);
    b.siding.tri(v(D, 3.4), v(A, 4.1), v(A, 3.4), wallColors.clap);
    b.siding.tri(v(C, 3.4), v(B, 3.4), v(B, 4.1), wallColors.clap);
    for (const u of [0.45, 7.75]) { const [e, n] = plan(29.4, u); b.trim.box(e, y0 + (low + 3.2) / 2, -n, 0.2, 3.2 - low, 0.2, yaw, trim); }
  }
  if (id === "w219960306") for (const v of [3.15, 6.95]) { const [e, n] = plan(29.1, v); b.trim.box(e, y0 + (low + 3) / 2, -n, 0.22, 3 - low, 0.22, yaw, trim); }
  if (id === "w191973443") for (const v of [19.5, 27.1]) { const [e, n] = plan(25.9, v); b.trim.box(e, y0 + (low + 2.95) / 2, -n, 0.2, 2.95 - low, 0.2, yaw, toneColors.bronze); }
  return obstacles;
}

export function buildA06Homes(b: EastBuckets, terrain: Terrain): Obstacle[] {
  return Object.entries(A06_HOMES).flatMap(([id, home]) => buildHome(id, home, b, terrain));
}
