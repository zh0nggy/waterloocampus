import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { plotPoint } from "../a04Site";
import { A09_PADS, BEDS, CORNERS, GARDENS, HALL_FLOOR, inA09, ISLANDS, onSeagramLine, RESIDENCE, ROUND_BED, seagramAt, SEAGRAM_LONG, SEAGRAM_SOUTH_WALK, seagramPoint } from "../a09Site";
import { site } from "../a05Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addPrism, color } from "./a05Shell";
import { addDrapedCap, addDrapedStripe, addFlatCap, addRingWalls, addTree, distSqToRing, type EastBuckets, pointInRing, type TreeKind } from "./eastShared";
import { WP_SAT_TREES } from "./waterlooParkTrees";

// Everything that stands on the ground between University and the light rail,
// in metres [u, v]: u north along University and v east along Seagram.

const white = color(0xf0efe9), yellow = color(0xe5c247), green = color(0x3f8468), concrete = color(0xbdb8ac), brick = color(0x9c6b55), steel = color(0x7d8488), black = color(0x2a2d30), signal = color(0xe8b72e), leaf = color(0x55803f), sage = color(0x7d8f56), timber = color(0x8a6a4a), panel = color(0xe4e1d8), stone = color(0xa39b8c);
const home = (u: number, v: number): Vec2 => site(...plotPoint(RESIDENCE, u, v));

/** The western track from University to Seagram, east and north. */
const RAIL: Vec2[] = [[424, 29.8], [485.3, -18.3], [542.9, -63.6], [586.3, -99.2], [637.2, -140.6], [650, -151.3]];

const CONES: Vec2[] = [[130.6, 158.4], [137.6, 166.8]], orange = color(0xe07a1f);

/** Trees beside the residence as [u, v, height, kind] in its own frame. */
const HALL_TREES: [number, number, number, TreeKind?][] = [
  [8.9, 19.5, 5.6, "young"], [10.8, 26.3, 5.4, "young"], [11.3, 33.2, 5.8, "young"], [12.4, 40.4, 5.6, "young"], [21.3, 14, 7.4], [22.4, 37.1, 6.4], [22.4, 29.7, 6.8], [25.9, 23.9, 6.2], [31.6, 20.2, 5.8], [36.7, 31.5, 6], [40.6, 38.3, 5.6], [43.9, 31.5, 6.2], [54.8, 31.5, 6], [59.7, 36.3, 5.8],
  [99.2, 32.5, 7.2], [23.3, -13.6, 7], [57.4, -15.4, 6.6], [66.7, -6.9, 6], [70.9, -4.4, 5.6], [80.2, -5.9, 6.2], [94.4, -4.9, 5.8],
];
/** Lamps of the lots as [u, v], each with four arms, or two on the narrow islands. */
const LOT_LAMPS: Vec2[] = [
  [133.1, 244.9], [143.6, 190.7], [157, 228.8], [173.7, 191.2], [174, 176.6], [187.4, 246.2], [193, 229.6], [212.4, 177.4], [214.2, 192.2], [233.6, 247.1],
  [-116.4, 154.8], [-94, 190.1], [-83.4, 155.6], [-78.9, 204.5], [-45.5, 156.4], [-41.7, 205.3], [-41.2, 240], [-34.8, 190.6], [-9.6, 240.7], [-6.2, 206], [-4.4, 157.3], [21.6, 157.9], [26.7, 206.8], [31.8, 177.4], [34.5, 241.6],
];
const ISLAND_LAMPS = [174, 212.4, -94, -34.8, 31.8];
/** Street lamps as [u, v, height, arm along u, arm along v]. */
const STREET_LAMPS: [number, number, number, number, number][] = [
  [86.8, 268, 10, 1, 0], [86.8, 268, 10, -1, 0], [87.6, 234.6, 10, 1, 0], [87.6, 234.6, 10, -1, 0], [90.1, 175.5, 9, -1, 0], [90.6, 200, 9, 1, 0], [91.4, 130, 9, 1, 0], [91, 116, 9, -1, 0],
  [124.0, 337.3, 9, 0.30, -0.95], [165.8, 350.8, 9, 0.31, -0.95], [204.6, 364.1, 9, 0.46, -0.89],
  [112.8, 316.9, 9, -0.65, 0.76], [148.8, 332.1, 9, -0.31, 0.95], [186.8, 344.5, 9, -0.31, 0.95], [212.1, 353.9, 9, -0.46, 0.89],
];
const sunny = (k: number) => [0xc8622a, 0x8d9396, 0xdedcd4, 0x5b4038, 0xa23a2e, 0x2f3a4a, 0x8d3a33, 0xc9c8c2][k % 8];

export function buildA09Grounds(b: EastBuckets, buildings: Vec2[][], pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], lift = terrain.parkingLift, P = seagramPoint, ground = (p: Vec2) => terrain.heightAt(...p), paved = (p: Vec2) => ground(p) + lift;
  pavement.concretePads.push(...A09_PADS);
  const disc = ([e, n]: Vec2, r: number, k = 16): Vec2[] => Array.from({ length: k }, (_, i) => [e + r * Math.cos(i / k * 2 * Math.PI), n + r * Math.sin(i / k * 2 * Math.PI)]);
  const stop = (ring: Vec2[], maxY: number) => obstacles.push({ footprint: ring, maxY });
  const box = (acc: EastBuckets["trim"], ring: Vec2[], y0: number, y1: number, col: THREE.Color, solid = true) => { addRingWalls(acc, ring, y0, y1, col); addFlatCap(acc, ring, y1, col); if (solid) stop(ring, y1); };
  const rect = (at: (x: number, y: number) => Vec2, l: number, t: number, r: number, s: number): Vec2[] => [at(l, t), at(l, s), at(r, s), at(r, t)];
  const mix = (p: Vec2, q: Vec2, t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const yawOf = (du: number, dv: number, at: Vec2 = [0, 0]): number => { const [a, c] = [P(...at), P(at[0] + du, at[1] + dv)]; return Math.atan2(c[1] - a[1], c[0] - a[0]); };

  // Islands: a curb all round and a top that follows the street
  for (const { ring, brick: laid } of ISLANDS) {
    const loop = ring.map(p => P(...p)), area = loop.reduce((sum, [x, y], i) => { const [s, t] = loop[(i + 1) % loop.length]; return sum + x * t - s * y; }, 0), side = area < 0 ? [...loop].reverse() : loop;
    side.forEach((p, i) => { const q = side[(i + 1) % side.length], y = (c: Vec2, up: number): [number, number, number] => [c[0], paved(c) + up, -c[1]]; b.trim.quad(y(p, -0.3), y(q, -0.3), y(q, 0.15), y(p, 0.15), concrete); });
    addDrapedCap(b.trim, loop, terrain, lift + 0.15, concrete);
    if (laid) addDrapedCap(b.trim, inset(ring, 0.28).map(p => P(...p)), terrain, lift + 0.156, brick);
  }

  paint(b, terrain);

  /** A tall pole with flat heads on short arms. */
  const lamp = (at: Vec2, h: number, arms: number[], base = false) => {
    const y = ground(at) + (pavement.inParking(...at) ? lift : 0), r = base ? 0.3 : 0.2;
    addPrism(b.trim, ...at, y - 0.3, y + (base ? 0.75 : 0.25), r, r - 0.02, 10, concrete); addPrism(b.trim, ...at, y + 0.2, y + h, 0.11, 0.07, 8, steel);
    for (const yaw of arms) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      b.trim.box(at[0] + c * 0.8, y + h - 0.06, -(at[1] + s * 0.8), 1.6, 0.08, 0.08, yaw, steel);
      b.trim.box(at[0] + c * 1.75, y + h - 0.04, -(at[1] + s * 1.75), 0.75, 0.12, 0.34, yaw, steel); b.glow.box(at[0] + c * 1.75, y + h - 0.12, -(at[1] + s * 1.75), 0.55, 0.04, 0.24, yaw, color(0xfff4d6));
    }
    stop(disc(at, base ? 0.3 : 0.22, 8), y + h);
  };
  for (const [u, v] of LOT_LAMPS) lamp(P(u, v), 12, ISLAND_LAMPS.includes(u) ? [yawOf(0, 1), yawOf(0, -1)] : [yawOf(0, 1), yawOf(0, -1), yawOf(1, 0), yawOf(-1, 0)], true);
  for (const [u, v, h, du, dv] of STREET_LAMPS) lamp(P(u, v), h, [yawOf(du, dv)]);

  // Keep-right posts at the noses of the medians, and plain black and yellow posts at the walks
  const post = (at: Vec2, h: number, r: number, col: THREE.Color, top?: THREE.Color) => { const y = ground(at) + (pavement.inParking(...at) || pavement.inPathMask(...at, 0xffff, 0) ? lift : 0); addPrism(b.trim, ...at, y - 0.2, y + h, r, r, 8, col); if (top) addPrism(b.trim, ...at, y + h - 0.3, y + h + 0.02, r + 0.01, r + 0.01, 8, top); stop(disc(at, r + 0.03, 6), y + h); };
  const board = (at: Vec2, facing: number, y0: number, w: number, h: number, col: THREE.Color, edge = steel) => {
    const y = ground(at) + lift, yaw = facing + Math.PI / 2, f: Vec2 = [Math.cos(facing), Math.sin(facing)];
    addPrism(b.trim, ...at, y - 0.2, y + y0 + h, 0.035, 0.035, 6, steel);
    b.trim.box(at[0] + f[0] * 0.05, y + y0 + h / 2, -(at[1] + f[1] * 0.05), w, h, 0.03, yaw, edge); b.trim.box(at[0] + f[0] * 0.07, y + y0 + h / 2, -(at[1] + f[1] * 0.07), w - 0.06, h - 0.06, 0.02, yaw, col);
    stop(disc(at, 0.06, 6), y + y0 + h);
  };
  board(P(86.8, 271.6), yawOf(0, 1), 1, 0.45, 0.6, white); board(P(86.8, 271.4), yawOf(0, 1), 0.3, 0.3, 0.6, signal);
  board(P(88.2, 223), yawOf(0, -1), 1, 0.45, 0.6, white); board(P(88.2, 223.2), yawOf(0, -1), 0.3, 0.3, 0.6, signal);
  board(P(91, 97.2), yawOf(0, -1), 1, 0.45, 0.6, white);
  for (const p of [[-117.3, 170.2], [-111.8, 170.6], [-110.3, 190.7], [-70.4, 170.6], [-66.4, 194], [-0.8, 195.4], [-2.8, 172.8]] as Vec2[]) post(P(...p), 1.5, 0.13, black, signal);
  for (const p of [[126.9, 141.6], [168.4, 172], [171.6, 172]] as Vec2[]) post(P(...p), 1, 0.07, signal);
  // Barriers at the mouths of both lots: a cabinet with a raised arm
  for (const [u, v, du] of [[119.4, 214.9, 1], [66.2, 206.4, -1], [66.2, 153.2, -1]] as const) {
    const at = P(u, v), y = paved(at), yaw = yawOf(du, 0, [u, v]);
    b.trim.box(at[0], y + 0.5, -at[1], 0.4, 1.1, 0.35, yaw, signal); stop(disc(at, 0.3, 6), y + 1.05);
    const tip = P(u + du * 0.5, v), far: [number, number, number] = [tip[0], y + 4, -tip[1]]; for (const o of [-0.05, 0.05]) b.trim.quad([at[0] + o, y + 0.9, -at[1] + o], [at[0] - o, y + 0.9, -at[1] - o], [far[0] - o, far[1], far[2] - o], [far[0] + o, far[1], far[2] + o], white);
  }
  for (const [u, v, du, dv] of [[64.6, 206.6, 0, -1], [65.4, 133.8, 0, -1], [135.1, 170.4, -1, 0], [186.2, 181.6, 0, -1], [230.7, 180.6, 0, -1], [103.4, 213.8, 0, -1], [103, 153.4, 0, -1]] as const) board(P(u, v), yawOf(du, dv, [u, v]), 1.1, 0.9, 0.7, color(0x3a5a78));

  // A row of traffic cones across the corner by the south curb
  for (let i = 0; i < 8; i++) { const at = P(CONES[0][0] + (CONES[1][0] - CONES[0][0]) * i / 7, CONES[0][1] + (CONES[1][1] - CONES[0][1]) * i / 7), y = paved(at); for (const [r, y0, y1, col] of [[0.2, 0, 0.06, black], [0.12, 0.06, 0.42, orange], [0.1, 0.42, 0.66, white], [0.075, 0.66, 0.9, orange]] as const) addPrism(b.trim, ...at, y + y0, y + y1, r, r * 0.88, 8, col); stop(disc(at, 0.2, 6), y + 0.9); }
  // Shipping containers and site cabins on the north side of the Seagram lot
  [200.7, 203.3, 205.9, 208.4, 211, 213.5, 216.1, 218.8].forEach((u, i) => {
    const ring = rect(P, u, 144.1, u + 2.38, 150), y = Math.min(...ring.map(paved)), col = color(sunny(i));
    box(b.panel, ring, y - 0.05, y + 2.6, col);
    for (const [v, n] of [[144.05, -1], [150.05, 1]] as const) { const at = P(u + 1.19, v); for (const k of [-0.55, 0.55]) { const c = P(u + 1.19 + k, v + n * 0.03); b.trim.box(c[0], y + 1.3, -c[1], 0.05, 2.3, 0.05, yawOf(1, 0), steel); } b.trim.box(at[0], y + 1.3, -at[1], 0.04, 2.4, 0.04, yawOf(1, 0), black); }
    for (let v = 144.6; v < 149.8; v += 0.6) for (const side of [u - 0.015, u + 2.395]) { const c = P(side, v); b.trim.box(c[0], y + 1.3, -c[1], 0.03, 2.3, 0.16, yawOf(1, 0), col.clone().multiplyScalar(0.8)); }
  });
  ([[201.1, 158.4, 203.9, 166.8], [204.9, 158.2, 209.1, 169.1], [209.7, 157.6, 213.3, 168.3], [214.5, 156.6, 218.6, 169], [220.3, 156.4, 224.4, 168.5], [225.9, 156.6, 229.3, 168.2]] as const).forEach(([l, t, r, s], i) => {
    const ring = rect(P, l, t, r, s), y = Math.min(...ring.map(paved)), wall = color(i === 3 ? 0xe0d6bd : 0x3a3634), yaw = yawOf(1, 0);
    box(b.siding, ring, y + 0.3, y + 2.75, wall); box(b.trim, rect(P, l + 0.3, t + 0.3, r - 0.3, s - 0.3), y - 0.1, y + 0.3, black, false);
    box(b.roof, rect(P, l - 0.12, t - 0.12, r + 0.12, s + 0.12), y + 2.75, y + 2.88, color(0x4b4f52), false);
    const part = (u: number, v: number, w: number, d: number, y0: number, h: number, col: THREE.Color, acc = b.trim) => { const c = P(u, v); acc.box(c[0], y + y0 + h / 2, -c[1], w, h, d, yaw, col); };
    for (const v of [t + 1.6, (t + s) / 2, s - 1.6]) for (const u of [l, r]) { part(u, v, 0.06, 1.3, 1.25, 0.95, white); part(u, v, 0.1, 1.14, 1.32, 0.8, color(0x46596a), b.glass); }
    part((l + r) / 2, s, 0.95, 0.08, 0.35, 2.05, color(0x6b7176)); part((l + r) / 2, s + 0.55, 1.3, 1, 0, 0.32, steel); part((l + r) / 2, t, 1.2, 0.06, 1.25, 0.95, white); part((l + r) / 2, t, 1.04, 0.1, 1.32, 0.8, color(0x46596a), b.glass);
  });

  // Forecourt of the residence
  const [bu, bv, br] = ROUND_BED, round = disc(home(bu, bv), br, 24), floor = HALL_FLOOR;
  addRingWalls(b.trim, round, floor - 0.4, floor + 0.38, concrete); addFlatCap(b.trim, round, floor + 0.38, concrete); addFlatCap(b.foliage, disc(home(bu, bv), br - 0.32, 24), floor + 0.4, color(0x5f7f42)); stop(round, floor + 0.38);
  for (let i = 0; i < 9; i++) addLeafyShrub(b, ...home(bu + 2.1 * Math.cos(i * 0.7), bv + 2.1 * Math.sin(i * 0.7)), floor + 0.36, 0.5, 0.6, i % 2 ? leaf : sage);
  for (let i = 0; i < 18; i++) post(home(35.3 + i * 30.5 / 17, 19.6), 0.95, 0.075, steel);
  const seat = ([u, v]: Vec2, along: boolean) => { const ring = rect(home, u - (along ? 0.9 : 0.25), v - (along ? 0.25 : 0.9), u + (along ? 0.9 : 0.25), v + (along ? 0.25 : 0.9)), y = Math.max(...ring.map(paved)); box(b.siding, ring, y + 0.38, y + 0.47, timber, false); for (const t of [0.15, 0.85]) { const [p, q] = along ? [mix(ring[0], ring[3], t), mix(ring[1], ring[2], t)] : [mix(ring[0], ring[1], t), mix(ring[3], ring[2], t)], c = mix(p, q, 0.5); b.trim.box(c[0], y + 0.12, -c[1], 0.36, 0.55, 0.08, Math.atan2(q[1] - p[1], q[0] - p[0]), black); } stop(ring, y + 0.47); };
  seat([16.9, 14.2], true); seat([19.6, 25.6], false); seat([17.6, 38.4], false);
  for (const [u, v, count] of [[2.4, -9.6, 3], [50.6, -8.6, 4], [101.5, 9, 2]] as const) for (let i = 0; i < count; i++) {
    const [p, q] = [home(u + i * 0.95, v - 0.4), home(u + i * 0.95, v + 0.4)], y = Math.max(paved(p), paved(q)), yaw = Math.atan2(q[1] - p[1], q[0] - p[0]), c = mix(p, q, 0.5);
    for (const e of [p, q]) addPrism(b.trim, ...e, y - 0.1, y + 0.85, 0.03, 0.03, 6, steel); b.trim.box(c[0], y + 0.83, -c[1], 0.84, 0.06, 0.06, yaw, steel); stop([p, q, mix(q, c, 0.1), mix(p, c, 0.1)].map((e, k): Vec2 => k > 1 ? [e[0] + 0.05, e[1] + 0.05] : e), y + 0.85);
  }
  // Grey pavers under the canopy
  addDrapedCap(b.trim, rect(home, 33.6, 5.8, 47.2, 11.9), terrain, lift + 0.01, color(0x9a9894));
  // The fence between the trail and the light rail, in line with the one south of Seagram
  RAIL.slice(1).forEach((q, i) => {
    const p = RAIL[i], len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(len / 3), off: Vec2 = [(q[1] - p[1]) / len * 3.2, -(q[0] - p[0]) / len * 3.2], at = (k: number): Vec2 => [p[0] + (q[0] - p[0]) * k / n + off[0], p[1] + (q[1] - p[1]) * k / n + off[1]];
    for (let k = 0; k < n; k++) {
      const [c, d] = [at(k), at(k + 1)]; if ([0, 0.5, 1].some(t => pavement.inPathMask(...mix(c, d, t), 0xffff, 0.6))) continue;
      addRail(b, c, d, ground(c), ground(d), 1.2, black, 1.5, 0.03); stop([c, d, [d[0] + 0.05, d[1] + 0.05], [c[0] + 0.05, c[1] + 0.05]], Math.min(ground(c), ground(d)) + 1.2);
    }
  });
  // Two rain gardens full of grasses, and a strip of darker paving along the drive
  GARDENS.slice(0, 2).forEach((ring, g) => { const [us, vs] = [0, 1].map(k => ring.map(p => p[k])); for (let u = Math.min(...us) + 1.2, i = 0; u < Math.max(...us) - 0.8; u += 1.7) for (let v = Math.min(...vs) + 1.2; v < Math.max(...vs) - 0.8; v += 1.75, i++) { const at: Vec2 = [u + ((i * 7) % 5 - 2) * 0.16, v + ((i * 11) % 5 - 2) * 0.16]; if (!pointInRing(...at, inset(ring, 0.8)) || (i * 5 + g) % 7 === 0) continue; const p = home(...at); addLeafyShrub(b, ...p, ground(p) - 0.05, 0.42 + (i % 3) * 0.1, 0.55 + (i % 4) * 0.12, [leaf, sage, color(0xa3a05c), color(0x6c8c4a)][i % 4]); } });
  addDrapedCap(b.trim, rect(home, 34.6, 19.05, 66.1, 19.4), terrain, lift + 0.012, color(0x8f8a80)); addDrapedCap(b.trim, rect(home, 2.85, 2.2, 3.4, 14.5), terrain, lift + 0.012, color(0x9c968a));
  // Shrubs in the two beds of the median
  for (const ring of BEDS) for (let v = Math.min(...ring.map(p => p[1])) + 1.6, i = 0; v < Math.max(...ring.map(p => p[1])) - 1.4; v += 1.5, i++) { const u = 87.5 + (i % 2 ? 0.75 : -0.75); if (!pointInRing(u, v, inset(ring, 0.55)) || ([268, 234.6].some(l => Math.abs(l - v) < 1.1) || Math.abs(238 - v) < 2.1)) continue; const p = P(u, v); addLeafyShrub(b, ...p, ground(p), 0.5, 0.6 + (i % 3) * 0.12, i % 3 ? leaf : sage); }
  // Boulders beside the gravel loop, a hydrant, wooden hydro poles and low scrub along Seagram Bend
  for (const [u, v, r] of [[63.6, 332, 0.6], [66, 336.4, 0.5], [68.6, 342.6, 0.7], [62, 344, 0.55]]) { const p = P(u, v), y = ground(p); addPrism(b.brick, ...p, y - 0.2, y + r * 0.8, r, r * 0.6, 7, stone); stop(disc(p, r * 0.9, 7), y + r * 0.8); }
  post(P(74.5, 285.8), 0.9, 0.16, signal); post(P(74.5, 281.4), 6.4, 0.13, timber);
  for (const [u, v, h, du, dv] of HYDRO_POLES) {
    const p = P(u, v);
    if (pavement.inPathMask(...p, 0xffff, 0.35) || pavement.inParking(...p)) continue;
    const y = ground(p), yaw = yawOf(du, dv, [u, v]);
    addPrism(b.siding, ...p, y - 0.3, y + h, 0.17, 0.12, 8, color(0x634b35));
    b.siding.box(p[0], y + h - 0.55, -p[1], 2.2, 0.14, 0.14, yaw, color(0x634b35));
    stop(disc(p, 0.2, 6), y + h);
  }
  for (let i = 0; i < BEND_BRUSH.length; i++) {
    const [s, side, spread] = BEND_BRUSH[i], p = P(...seagramAt(s, side));
    if (pavement.inPathMask(...p, 0xffff, 0.7) || pavement.inParking(...p) || A09_PADS.some(ring => pointInRing(...p, ring))) continue;
    addLeafyShrub(b, ...p, ground(p) - 0.05, Math.min(2.1, spread * 0.36), Math.min(2.2, 0.85 + spread * 0.24), [leaf, sage, color(0x4a7538), color(0x6c8c4a)][i % 4]);
  }

  // Trees keep clear of paving, buildings, lamps and each other
  const busy = (p: Vec2, r: number) => pavement.inPathMask(...p, 0xffff, r) || pavement.inParking(...p) || [0, 1, 2, 3, 4, 5, 6, 7].some(i => pavement.inParking(p[0] + r * Math.cos(i * 0.785), p[1] + r * Math.sin(i * 0.785))) || A09_PADS.some(ring => pointInRing(...p, ring) || distSqToRing(...p, ring) < r * r) || buildings.some(ring => pointInRing(...p, ring) || distSqToRing(...p, ring) < 11);
  const planted: Vec2[] = [], tree = (p: Vec2, kind: TreeKind, h: number) => { const y = ground(p); addTree(b, ...p, y, kind, h, Math.round(p[0] * 37 + p[1] * 53) >>> 0); planted.push(p); stop(disc(p, 0.24, 6), y + 2.6); };
  const [round0, ...rest] = [HALL_TREES[4], ...HALL_TREES.filter((_, i) => i !== 4)];
  { const p = home(round0[0], round0[1]); addTree(b, ...p, floor + 0.36, "broad", round0[2], 14); planted.push(p); }
  for (const [u, v, h, kind = "broad"] of rest) { const p = home(u, v); if (!pavement.inPathMask(...p, 0xffff, 0.5) && !pavement.inParking(...p)) tree(p, kind, h); }
  const kinds: TreeKind[] = ["broad", "pine", "spruce"];
  for (const [e, n, kind, h] of WP_SAT_TREES) {
    if (!inA09(e, n) || busy([e, n], 1.9)) continue;
    if (planted.some(q => Math.hypot(q[0] - e, q[1] - n) < 5)) continue;
    tree([e, n], kinds[kind] ?? "broad", h);
  }
  // The banks beside University and the wood round the bend, filled in from the satellite view
  for (const [u, v, kind, h] of BANK_TREES) { const p = P(u, v); if (!busy(p, 1.9) && !planted.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 4.4)) tree(p, kind, h); }
  return obstacles;
}

/** Wooden hydro poles along Seagram Bend as [u, v, height, crossarm du, dv]. */
const HYDRO_POLES: [number, number, number, number, number][] = [
  [103.6, 303.1, 10.4, 0.86, -0.51], [129.7, 325.9, 10.4, 0.30, -0.95], [167.8, 338.3, 10.4, 0.31, -0.95], [205.0, 350.8, 10.4, 0.34, -0.94], [74.8, 289.2, 8.6, 0.95, 0.3],
];
/** Scrub and low brush along both outer banks of Seagram Bend as [s along road, metres north (+)/south (-), spread]. */
const BEND_BRUSH: [number, number, number][] = [
  [193, -16.4, 2.9], [197, -17.6, 3.3], [201, -18.5, 3.4], [208, -16.0, 2.5], [211, -16.4, 4.4], [216, -14.9, 4.5], [219, -14.4, 4.6], [224, -14.9, 5.0], [229, -16.6, 4.8], [234, -15.5, 5.2], [239, -14.4, 4.5], [245, -14.3, 4.1], [252, -13.0, 4.8], [255, -12.4, 4.4], [263, -12.9, 3.8], [269, -12.7, 4.0], [276, -12.6, 4.2], [283, -13.7, 3.8],
  [210, 15.5, 3.0], [213, 14.4, 4.1], [219, 14.8, 4.3], [222, 15.0, 4.2], [226, 14.6, 4.4], [231, 15.1, 3.8], [234, 15.6, 4.1], [238, 15.1, 4.8], [242, 13.6, 4.5], [249, 13.4, 4.0], [251, 14.0, 3.3], [258, 14.6, 3.2], [261, 13.0, 3.7], [266, 12.6, 3.6], [270, 11.9, 3.2],
];

/** Trees on the banks as [u, v, kind, height]. */
const BANK_TREES: [number, number, TreeKind, number][] = [
  [118, 116, "spruce", 10.4], [121, 124, "spruce", 11.6], [116, 131, "broad", 8.6], [112, 122, "broad", 7.4], [109, 135, "spruce", 9.4], [136, 101, "broad", 8.4], [143, 107, "spruce", 11.4], [149, 113, "spruce", 12.2], [154, 103, "broad", 9.2], [160, 111, "spruce", 11.2], [166, 104, "broad", 8.6], [172, 112, "spruce", 12.4], [178, 105, "broad", 9.6], [184, 113, "spruce", 11.8], [190, 104, "broad", 9], [196, 111, "spruce", 12], [203, 105, "broad", 8.8], [209, 113, "spruce", 11.4], [216, 105, "broad", 9.4], [222, 112, "spruce", 11], [229, 104, "broad", 8.2],
  [141, 122, "broad", 9.4], [152, 126, "spruce", 11.4], [163, 124, "broad", 9.8], [175, 127, "spruce", 12.4], [187, 125, "broad", 10.2], [199, 127, "spruce", 11.6], [211, 125, "broad", 9.2], [146, 135, "broad", 8.8], [158, 136, "spruce", 10.8], [170, 136, "broad", 9.2], [182, 136, "broad", 8.4], [194, 136, "spruce", 11.2], [206, 136, "broad", 9],
  [108, 163, "broad", 7.6], [115, 170, "spruce", 9.6], [122, 163, "broad", 7.2], [109, 178, "broad", 8], [118, 184, "spruce", 10], [109, 194, "broad", 8.4], [117, 201, "broad", 7.6], [107, 236, "broad", 8.2], [111, 246, "spruce", 10.2], [106, 257, "broad", 8.6], [112, 267, "broad", 9], [107, 279, "spruce", 10.4], [113, 291, "broad", 9.2], [118, 300, "spruce", 11.2], [126, 309, "broad", 9.6], [138, 316, "broad", 8.8], [151, 322, "spruce", 11.4], [164, 326, "broad", 9.8], [177, 331, "broad", 9], [190, 334, "spruce", 10.8], [203, 338, "broad", 8.8], [214, 343, "broad", 8.4],
  [128, 296, "broad", 10], [142, 301, "spruce", 12], [156, 305, "broad", 10.4], [170, 309, "broad", 9.6], [184, 313, "spruce", 11.6], [198, 317, "broad", 9.4], [134, 306, "broad", 8.8], [160, 294, "broad", 9], [176, 296, "spruce", 11], [192, 299, "broad", 9.6],
  [66, 98, "broad", 7.8], [50, 97, "broad", 7.4], [32, 96, "broad", 8], [14, 96, "spruce", 9.4], [-4, 95, "broad", 7.6], [-22, 95, "broad", 8.2], [-42, 95, "spruce", 9.8], [-62, 94, "broad", 7.6], [-82, 94, "broad", 8.4], [-104, 94, "broad", 7.8],
  [62, 165, "broad", 7.4], [69, 172, "spruce", 9.4], [63, 182, "broad", 7.8], [70, 192, "broad", 7.2], [62, 146, "broad", 6.8],
  [72, 336, "broad", 9.2], [80, 330, "broad", 8.6], [86, 338, "spruce", 10.4], [94, 344, "broad", 9], [104, 346, "broad", 8.6], [118, 351, "broad", 9.4],
];

const inset = (ring: Vec2[], by: number): Vec2[] => {
  const area = ring.reduce((s, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return s + x * v - u * y; }, 0), sign = Math.sign(area) * by;
  return ring.map((p, i) => {
    const a = ring[(i + ring.length - 1) % ring.length], c = ring[(i + 1) % ring.length], [l, m] = [[p[0] - a[0], p[1] - a[1]], [c[0] - p[0], c[1] - p[1]]].map(d => { const k = Math.hypot(d[0], d[1]) || 1; return [-d[1] / k, d[0] / k]; }), s = [l[0] + m[0], l[1] + m[1]], k = Math.max(0.6, (s[0] ** 2 + s[1] ** 2) / 2);
    return [p[0] + s[0] / k * sign, p[1] + s[1] / k * sign];
  });
};

/** Centre lines of the drives through the lots. */
const DRIVES: Vec2[][] = [
  [[82, 144.6], [77, 146.6], [66, 146.9], [58.6, 148.6], [52.6, 152.4], [49.4, 157.8], [48.7, 170], [47.6, 178], [43.8, 183], [36, 185], [-106, 181.9]], [[79.4, 212.8], [60, 212.8], [55.4, 210], [53.1, 204], [53.1, 197], [50.8, 190.6], [46.6, 187.2], [41, 185.2]],
  [[97.4, 150.4], [127, 151.2], [152, 152.4]], [[97, 220.4], [114.6, 220], [121.6, 218.2], [127, 213.6], [130.2, 207.4], [131.1, 199], [131.4, 191.8], [134.4, 186.8], [139.6, 184], [228, 185.4]],
];
const STOPS: [Vec2, Vec2][] = [[[78.6, 137.8], [78.6, 145.2]], [[78.8, 203.8], [78.8, 212.4]], [[101.6, 150.9], [101.6, 154.8]], [[100.4, 220.7], [100.4, 228]]];

/** Lane lines, zebras, arrows and bike lanes. */
function paint(b: EastBuckets, terrain: Terrain): void {
  const up = terrain.parkingLift + 0.016, line = (p: Vec2, q: Vec2, half = 0.06, col = white, over = 0) => addDrapedStripe(b.paint, ...seagramPoint(...p), ...seagramPoint(...q), half, terrain, up + over, col, 2);
  const dashes = (p: Vec2, q: Vec2, on: number, off: number, half = 0.06, col = white) => { const len = Math.hypot(q[0] - p[0], q[1] - p[1]), at = (s: number): Vec2 => [p[0] + (q[0] - p[0]) * s / len, p[1] + (q[1] - p[1]) * s / len]; for (let s = 0; s + 0.5 < len; s += on + off) line(at(s), at(Math.min(len, s + on)), half, col); };
  /** Marks along a direction: f(right, ahead). */
  const facing = ([u, v]: Vec2, du: number, dv: number) => { const k = Math.hypot(du, dv); return (side: number, ahead: number): Vec2 => [u + (du * ahead - dv * side) / k, v + (dv * ahead + du * side) / k]; };
  const head = (...tri: Vec2[]) => addDrapedCap(b.paint, tri.map(p => seagramPoint(...p)), terrain, up, white);
  const ahead = (at: Vec2, du: number, dv: number) => { const f = facing(at, du, dv); line(f(0, -1.6), f(0, 0.8), 0.08); head(f(-0.42, 0.75), f(0.42, 0.75), f(0, 1.75)); };
  const turn = (at: Vec2, du: number, dv: number, way: 1 | -1) => { const f = facing(at, du, dv); line(f(0, -1.6), f(0, 0.7), 0.08); line(f(0, 0.66), f(way * 0.4, 0.95), 0.08); head(f(way * 0.35, 0.52), f(way * 0.35, 1.4), f(way * 1.13, 0.98)); };
  const lerp2 = (a: Vec2, c: Vec2, t: number): Vec2 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t];
  /** Two parallel white lines with cross-ties every `step` m for a buffered bike lane. */
  const buffer = (pts: Vec2[], halfGap = 0.23, tieStep = 7.8) => {
    const normals: Vec2[] = pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
      const dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return [-dy / l, dx / l];
    });
    const off = (i: number, side: number): Vec2 => [pts[i][0] + normals[i][0] * halfGap * side, pts[i][1] + normals[i][1] * halfGap * side];
    let past = 0;
    for (let i = 1; i < pts.length; i++) {
      for (const s of [-1, 1]) line(off(i - 1, s), off(i, s), 0.055);
      const len = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      for (let d = tieStep / 2 - (past % tieStep); d < len; d += tieStep) {
        if (d > 0.2 && d < len - 0.2) line(lerp2(off(i - 1, -1), off(i, -1), d / len), lerp2(off(i - 1, 1), off(i, 1), d / len), 0.05);
      }
      past += len;
    }
  };
  const diamond = (s: number, side: number) => {
    const p0 = seagramAt(s - 3.6, side), p1 = seagramAt(s, side + 0.95), p2 = seagramAt(s + 3.6, side), p3 = seagramAt(s, side - 0.95);
    line(p0, p1, 0.09); line(p1, p2, 0.09); line(p2, p3, 0.09); line(p3, p0, 0.09);
  };
  const bike = (at: Vec2, du: number, dv: number) => {
    const f = facing(at, du, dv);
    for (const wheel of [-0.42, 0.42]) for (let i = 0; i < 8; i++) { const p = (k: number): Vec2 => f(wheel + 0.27 * Math.cos(k * Math.PI / 4), 0.3 * Math.sin(k * Math.PI / 4)); line(p(i), p(i + 1), 0.035); }
    const frame: Vec2[] = [[-0.42, 0], [-0.16, 0.5], [0.26, 0.5], [0.04, 0], [-0.42, 0]]; for (let i = 1; i < 5; i++) line(f(...frame[i - 1]), f(...frame[i]), 0.035); line(f(0.42, 0), f(0.22, 0.72), 0.035);
    for (const s of [1.1, 1.5]) for (const side of [-1, 1]) line(f(side * 0.42, s), f(0, s + 0.32), 0.055);
  };

  // Zebras on all four sides
  const { southWest, northEast } = CORNERS;
  for (let v = 64.4; v < 85.8; v += 0.94) line([southWest[0] - 1.1, v], [southWest[0] + 1.1, v], 0.24);
  for (let v = 65.6; v < 87.4; v += 0.94) line([northEast[0] - 0.95, v], [northEast[0] + 1.15, v], 0.24);
  for (let u = 82.6; u < 101.6; u += 0.94) line([u, 87.5], [u, 89.9], 0.24);
  for (let u = 82.4; u < 103.6; u += 0.94) line([u, 61.1], [u, 63.5], 0.24);
  // The far half of the zebra over Ring Road, in step with the bars on the road's own half
  for (let s = 0.3; s < 3.6; s += 0.92) line([115.2 - 0.33 * s - 1.23, 15.5 + 0.944 * s - 0.43], [115.2 - 0.33 * s + 1.23, 15.5 + 0.944 * s + 0.43], 0.23);
  // Stop bars
  line([73.2, 74.9], [72.8, 86.1], 0.2); line([109.6, 65.2], [109.8, 74.2], 0.2); line([82, 57.6], [91.4, 57.6], 0.2); line([92, 92.6], [100.8, 92.6], 0.2);

  // University south of the lights, then north of them
  dashes([10, 67.2], [66, 68.4], 3.1, 3, 0.06); dashes([-116, 66.6], [4, 67.1], 3.1, 3, 0.06);
  dashes([-116, 80.4], [70, 81.4], 3.1, 3, 0.06); line([-96, 82.9], [21.9, 84.1 - 0.5], 0.06); line([21.9, 83.6], [69.1, 84.7], 0.06); line([48, 77.4], [70, 77.9], 0.06);
  dashes([-96, 62.6], [60, 64.5], 3.1, 3, 0.06);
  dashes([112, 81.3], [165, 83.4], 3.1, 3, 0.06); line([108.9, 86.5], [165, 88.48], 0.06); line([111.4, 65.9], [138, 65.68], 0.06); line([138, 65.68], [165, 66.25], 0.06); dashes([114, 70.2], [165, 71.3], 3.1, 3, 0.06);
  ahead([62, 80], 1, 0); ahead([62, 83], 1, 0); turn([62, 75.8], 1, 0, -1); ahead([20.5, 78.6], 1, 0); turn([20.5, 75.2], 1, 0, -1);
  ahead([118.6, 68.4], -1, 0); turn([118.6, 73.2], -1, 0, -1);
  // The way in from Ring Road
  line([87, 56.8], [87.3, 40], 0.06); turn([89.8, 50.6], 0, 1, -1); ahead([86.6, 50.6], 0, 1); turn([83.6, 50.6], 0, 1, 1);
  dashes([87.3, 40], [88, 24], 3, 3, 0.06);

  // The way out to Ring Road
  line([97.5, 19.3], [108.5, 22.1], 0.17); line([102.6, 20.9], [100.7, 27.5], 0.06); line([100.3, 30.0], [99.9, 32.7], 0.06); line([99.4, 36.8], [99.1, 39.7], 0.06); line([99.0, 43.4], [98.9, 46.6], 0.06); line([98.8, 50.4], [98.6, 53.3], 0.06); turn([98.0, 28.3], 0, -1, -1); turn([102.9, 29.4], 0, -1, 1);

  // Seagram as far as the bend: buffered bike lanes along both curbs, turning lanes beside the islands
  for (const [u, v, x, y] of [[95.8, 93.2, 95.4, 111.2], [95.4, 111.2, 96.3, 119.1], [98, 93.2, 97.4, 110.9], [97.4, 110.9, 98.6, 119.2]]) line([u, v], [x, y], 0.06);
  buffer([[97.6, 119.2], [97.7, 143.2]]); buffer([[97.8, 156.7], [96.3, 209.2]]); buffer([[96, 232], [95.2, 270]]);
  buffer([[84.4, 116.3], [84, 135.5]]); buffer([[83.2, 153.8], [82.2, 201.1]]); buffer([[81.6, 223.7], [81.3, 270]]);
  dashes([94.6, 177], [93.8, 206], 2.9, 3.3); dashes([86, 177], [85.4, 200], 2.9, 3.3); dashes([87.4, 100], [87.5, 111], 1.6, 2.9); line([80.9 + 0.6, 99.8], [81.5, 110], 0.06, yellow);
  turn([87.4, 126], 0, 1, -1); turn([87.4, 196.6], 0, 1, -1); turn([92.6, 168.6], 0, -1, -1); ahead([95.4, 128], 0, -1); turn([93.4, 103], 0, -1, -1); turn([98.8, 101], 0, -1, 1);
  for (const [u, v, dv] of [[97.6, 196, -1], [98.6, 162, -1], [96.7, 246.5, -1], [81.1, 196, 1], [82, 162, 1], [80.4, 246.5, 1]] as const) bike([u, v], 0, dv);
  // Both bike lanes run on as double dots across the mouths of the lots
  for (const [u, v, x, y] of [[97.7, 143.8, 97.8, 156.4], [96.3, 209.8, 96, 231.6], [84, 136, 83.2, 153.4], [82.2, 201.6, 81.6, 223.2]]) {
    dashes([u - 0.23, v], [x - 0.23, y], 0.6, 0.7, 0.06);
    dashes([u + 0.23, v], [x + 0.23, y], 0.6, 0.7, 0.06);
  }
  // The drives through the two lots
  for (const way of DRIVES) way.slice(1).forEach((q, i) => line(way[i], q, 0.055, yellow));
  for (const [p, q] of STOPS) line(p, q, 0.2);
  for (const [u, v, du, dv] of [[72.6, 209.6, 0.2, 1], [104, 152.6, 0, 1], [102, 223.6, 0, 1], [102, 216, 0, -1], [30, 187.6, 1, 0], [28, 182.6, -1, 0], [-20, 186.4, 1, 0], [-22, 181.4, -1, 0], [-70, 185.4, 1, 0], [-72, 180.4, -1, 0], [160, 187.4, 1, 0], [158, 182.2, -1, 0], [205, 188.2, 1, 0], [203, 183.2, -1, 0]] as const) ahead([u, v], du, dv);
  // Green where bikes and turning cars cross
  const box = (ring: Vec2[]) => { addDrapedCap(b.paint, ring.map(p => seagramPoint(...p)), terrain, up - 0.003, green); };
  box([[95.8, 93.2], [98, 93.2], [97.4, 110.9], [98.6, 119.2], [96.3, 119.1], [95.4, 111.2]]); bike([96.7, 104], 0, -1); box([[230.8, 377.9], [237.7, 381.5], [238.3, 380.1], [231.4, 376.5]]);
  // Chevrons from the median to the bend, then one street with a yellow centre line and buffered bike lanes
  const at = (s: number, side: number) => seagramAt(s, side), long = SEAGRAM_LONG, start = onSeagramLine(88.2, 270)[0], end = start + 64, tail = long - 6;
  const run = (from: number, to: number, side: (s: number) => number, half: number, col: THREE.Color, step = 1.8) => { for (let s = from; s < to - 0.1; s += step) line(at(s, side(s)), at(Math.min(to, s + step), side(Math.min(to, s + step))), half, col); };
  const smooth = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
  const chevHi = (s: number) => 1.35 * (1 - smooth((s - start) / (end - start)));
  const chevLo = (s: number) => -4.15 * (1 - smooth((s - start) / (end - start)));
  run(start + 1.5, end, chevHi, 0.065, yellow, 1.5);
  run(start + 1.5, end, chevLo, 0.065, yellow, 1.5);
  for (let s = start + 3.2; s < end - 6; s += 3.8) {
    const lo = chevLo(s) + 0.12, hi = chevHi(s) - 0.12;
    if (hi - lo > 0.35) line(at(s - 0.85, lo), at(s + 0.85, hi), 0.13, yellow);
  }
  run(end, tail, () => 0, 0.07, yellow, 2);
  // Seamless buffered bike lanes from v=270 through the bend to the LRT crossing
  const laneN = (s: number) => 7.0 - 3.35 * smooth((s - start) / 76);
  const laneS = (s: number) => -(6.9 - 3.1 * smooth((s - start) / 76));
  const sample = (from: number, to: number, side: (s: number) => number, step = 2.5): Vec2[] => {
    const out: Vec2[] = [];
    for (let s = from; s < to; s += step) out.push(at(s, side(s)));
    out.push(at(to, side(to)));
    return out;
  };
  buffer(sample(start, tail - 6, laneN));
  buffer(sample(start, tail - 6, laneS));
  diamond(294.5, -3.54);
  // Yellow dashed centerline along the south multi-use path around the bend (exact centerline of SEAGRAM_SOUTH_WALK)
  const mut = SEAGRAM_SOUTH_WALK.slice(14, 29);
  for (let i = 1; i < mut.length; i++) dashes(mut[i - 1], mut[i], 3.0, 2.5, 0.055, yellow);
  for (const [s, dir] of [[start + 32, 1], [start + 78, 1], [start + 124, 1]] as const) for (const side of [-1, 1]) { const [p, q] = [at(s, side * 5.2), at(s + 1, side * 5.2)], k = side < 0 ? 1 : -1; bike(p, (q[0] - p[0]) * k * dir, (q[1] - p[1]) * k * dir); }
}
