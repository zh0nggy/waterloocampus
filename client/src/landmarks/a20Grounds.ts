import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { toSite } from "../a05Site";
import { SHORES } from "../a20Shore";
import { onCourt } from "../a20Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addPrism, color } from "./a05Shell";
import { makeGroundsCtx } from "./aCoreShared";
import { addDrapedStripe, addFlatCap, addLamppost, addRingWalls, type EastBuckets } from "./eastShared";
import { chance } from "./meadowKit";
import { DetailFrame } from "./ringRoadDetails";
import { bench, bikeRack, picnicTable } from "./ringRoadFurniture";

// Seats, signs, outlets, stone and the pole line round Columbia Lake and at the end of Wes Graham Way (A20), in local metres.

const CONCRETE = color(0xc9c5ba), GRAVEL = color(0xb6aea0), TIMBER = color(0x6d5641), METAL = color(0x7d8386), WIRE = color(0x26292c), PALE = color(0xe6e4dc), STONE = [0xa9a294, 0x97917f, 0xb7b0a2].map(color), IRON = color(0x33383d), RUST = color(0x8a4b35), POST = color(0x7c6a50), BARK = color(0x57483a), BARE = color(0x8d7d63), ASHES = color(0x34312e);

/** Slabs in the lawn, some with a bench: middle, half length and width, the way the long side runs, and the way the bench looks. */
export const PADS: { at: Vec2; half: Vec2; way: Vec2; bench?: Vec2 }[] = [
  { at: [-888.3, 696], half: [1.3, 1.25], way: [1, -0.05] }, { at: [-1012, 588.75], half: [1, 0.6], way: [1, -0.1], bench: [-0.1, -1] }, { at: [-960.7, 631.4], half: [0.6, 0.6], way: [1, 0] },
  { at: [-940, 605.7], half: [1.5, 0.9], way: [0.85, -0.53], bench: [0.53, 0.85] }, { at: [-931.4, 585.4], half: [1.5, 0.9], way: [0.95, -0.3], bench: [0.3, 0.95] }, { at: [-849.4, 371.3], half: [2.5, 1.4], way: [0.28, 0.96], bench: [-0.96, 0.28] },
  { at: [-1080.8, 754.6], half: [1.5, 0.9], way: [0.8, 0.6], bench: [0.45, -0.89] }, { at: [-1077.6, 616.9], half: [1.1, 0.7], way: [1, 0.15], bench: [0.15, -1] }, { at: [-1049.2, 652.9], half: [1.7, 1], way: [0.45, -0.89], bench: [0.89, 0.45] },
  { at: [-1077.6, 669.6], half: [1.9, 0.9], way: [0.35, -0.94], bench: [0.94, 0.35] },
  { at: [-897.4, 548.9], half: [1.05, 0.7], way: [0.1, 1], bench: [-1, 0.1] }, { at: [-905.2, 607], half: [1.1, 0.65], way: [0.95, -0.3] },
];
/** Benches without a slab of their own: place and the way they look. */
export const BENCHES: [e: number, n: number, de: number, dn: number][] = [[-951.6, 889.8, -0.9, -0.44], [-981.9, 598.1, 0.7, -0.7], [-927.1, 660.8, 0.17, -0.98]];
/** The two fire pits that the university lets for campfires, "Columbia Lake 1" and "Columbia Lake 2". */
export const PITS: Vec2[] = [[-816.9, 367.6], [-857.6, 514.3]];
/** Picnic tables on the lawns round the pits: place and the way the long side runs. */
export const PICNIC: { at: Vec2; way: Vec2 }[] = [{ at: [-819, 387.6], way: [1, -0.3] }, { at: [-813.4, 379.6], way: [0.6, 0.8] }, { at: [-862, 517.4], way: [0.9, 0.45] }];
/** Tree stumps to sit on beside the pits. */
export const STUMPS: Vec2[] = [[-818.2, 370.3], [-815.5, 365.6], [-857.6, 518.9], [-853.6, 519.9], [-853.8, 517.8], [-858.6, 517.4]];
/** Felled trunks: middle, half the length and the way they lie. The last one reaches from the bank into the lake. */
export const LOGS: { at: Vec2; half: number; way: Vec2; wet?: true }[] = [{ at: [-819.4, 368.2], half: 1.2, way: [0.58, -0.81] }, { at: [-853.2, 369.7], half: 0.85, way: [1, -0.25] }, { at: [-859.6, 372.4], half: 2.7, way: [1, 0.03], wet: true }];
/** A post with a square lid on the bank of the lake. */
export const POST_AT: Vec2 = [-846.2, 381.3];
/** A row of stones across the west end of the big pond, just above the water. */
export const ROW: Vec2[] = [[-945.2, 754], [-946.7, 766.7], [-949.5, 783.3], [-950.4, 787.6]];
/** Round tables on the terrace of the east offices. */
export const TABLES: Vec2[] = [[-963.6, 880.2], [-955.4, 887.2], [-955.2, 883], [-966.5, 883.2]];
/** Lamps: place and the way the arm points. */
export const LAMPS: [e: number, n: number, de: number, dn: number][] = [[-924.35, 886.8, 0.5, -0.87], [-876.6, 886.4, -0.43, 0.9], [-964.2, 868.6, -0.9, -0.43], [-909.4, 857.4, -0.44, 0.9]];
/** Signs on two posts, without lettering: middle, the way they face, width, height of the board and its colour. */
export const SIGNS: { at: Vec2; face: Vec2; width: number; high: number; low: number; col: number }[] = [{ at: [-941.6, 635], face: [0.86, -0.5], width: 1.7, high: 1.75, low: 0.75, col: 0x6b5a44 }, { at: [-907.6, 895.2], face: [0.45, -0.89], width: 1.3, high: 1.5, low: 0.25, col: 0x2b2e31 }];
/** Round lids and outlets of the ponds: place, radius and height. */
export const OUTLETS: [e: number, n: number, r: number, h: number][] = [[-902.6, 691.7, 0.95, 0.1], [-941.7, 671, 0.8, 0.9], [-1052, 668.4, 0.9, 0.6]];
/** Loose stone in the drains between the ponds and along their banks: from, to and half the width. */
export const RIPRAP: [Vec2, Vec2, number][] = [[[-992.8, 725.4], [-1000.4, 710.4], 1], [[-951.6, 702.2], [-964.4, 684], 1], [[-1065.6, 625], [-1074.5, 604.6], 1.2], [[-989.6, 757.7], [-985.4, 758.3], 1.6], [[-1052, 747], [-1053.5, 739], 2.2], [[-1006, 760], [-990, 763], 1.4],
  // Stone between the shrubs on the bank along Columbia Street
  [[-1055, 101], [-1052.2, 105.4], 1.4], [[-1065.6, 98.6], [-1062, 101.6], 1.8], [[-1088, 87.6], [-1082.6, 90.6], 1.5]];
/** The gravel spillway between the wetland and the trail. */
export const SPILLWAY: [Vec2, Vec2, number] = [[-984.4, 701.8], [-971.4, 688.4], 1.5];
/** Wooden poles with the wires and lamps of Columbia Street, right behind the sidewalk on the side of the lake: metres east. */
const POLE_EAST = [-1090, -1053.5, -1016.6, -974.7, -934, -893.6, -854.3, -814.3, -772.9, -733];
/** The gap in the median where people cross, and both kerbs. */
const TACTILE: [Vec2, Vec2][] = [[[-1013.75, 116.45], [0.43, -0.9]]];

export const poles = (world: WorldData): Vec2[] => {
  const line = world.paths.filter(p => p.kind === "sidewalk").flatMap(p => p.points.slice(1).map((q, i): [Vec2, Vec2] => [p.points[i], q]));
  return POLE_EAST.flatMap((e): Vec2[] => {
    // The sidewalk on the north side is the one that lies furthest north there
    let best: Vec2 | undefined, north = -Infinity; for (const [a, b] of line) { const lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]); if (e < lo || e > hi || hi - lo < 1) continue; const n = a[1] + (b[1] - a[1]) * (e - a[0]) / (b[0] - a[0]); if (n > north && n < 90 + (e + 1090) * 0.5 + 25) { north = n; const l = Math.hypot(b[0] - a[0], b[1] - a[1]), s = Math.sign(b[0] - a[0]) || 1; best = [e - (b[1] - a[1]) / l * s * 1.85, n + (b[0] - a[0]) / l * s * 1.85]; } }
    return best ? [best] : [];
  });
};

export function buildA20Grounds(b: EastBuckets, world: WorldData, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const { obstacles } = makeGroundsCtx(b, pavement, terrain, onCourt, CONCRETE), lift = terrain.parkingLift;
  const lawn = (e: number, n: number) => terrain.heightAt(e, n), paved = (e: number, n: number) => lawn(e, n) + lift;
  const turned = ([e, n]: Vec2, [hu, hv]: Vec2, way: Vec2): Vec2[] => { const l = Math.hypot(...way), u = way[0] / l, v = way[1] / l; return ([[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]] as Vec2[]).map(([p, q]) => [e + u * p - v * q, n + v * p + u * q]); };
  const block = (ring: Vec2[], y0: number, y1: number, col: THREE.Color, solid = false) => { addRingWalls(b.trim, ring, y0, y1, col); addFlatCap(b.trim, ring, y1, col); if (solid) obstacles.push({ footprint: ring, maxY: y1 }); };
  const seat = (e: number, n: number, y: number, [u, v]: Vec2) => { bench(new DetailFrame(b.trim, e, n, y, Math.atan2(u, -v)), { back: true }, 1.8); obstacles.push({ footprint: turned([e, n], [0.9, 0.3], [-v, u]), maxY: y + 0.9 }); };

  for (const { at, half, way, bench: look } of PADS) {
    // The slab lies level on the highest ground under it
    const ring = turned(at, half, way), y = Math.max(...ring.map(p => lawn(...p)), lawn(...at)) + 0.05; block(ring, y - 0.7, y, CONCRETE);
    if (look) seat(...at, y, look);
  }
  for (const [e, n, u, v] of BENCHES) seat(e, n, onCourt(...toSite(e, n)) ? paved(e, n) : lawn(e, n), [u, v]);
  for (const [e, n] of TABLES) {
    const y = paved(e, n); addPrism(b.trim, e, n, y - 0.05, y + 0.7, 0.07, 0.07, 8, IRON); addPrism(b.trim, e, n, y + 0.7, y + 0.76, 0.6, 0.6, 14, IRON);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4, p = e + Math.cos(a) * 0.95, q = n + Math.sin(a) * 0.95; addPrism(b.trim, p, q, y - 0.05, y + 0.42, 0.04, 0.04, 6, IRON); addPrism(b.trim, p, q, y + 0.42, y + 0.47, 0.22, 0.22, 10, IRON); }
    obstacles.push({ footprint: turned([e, n], [0.7, 0.7], [1, 0]), maxY: y + 0.8 });
  }
  for (const [e, n, u, v] of LAMPS) { addLamppost(b, e, n, lawn(e, n), Math.atan2(v, u)); obstacles.push({ footprint: turned([e, n], [0.2, 0.2], [1, 0]), maxY: lawn(e, n) + 6 }); }
  for (const { at, face: [u, v], width, high, low, col } of SIGNS) {
    const l = Math.hypot(u, v), s: Vec2 = [-v / l, u / l], y = lawn(...at), ends = [-1, 1].map((k): Vec2 => [at[0] + s[0] * k * width / 2, at[1] + s[1] * k * width / 2]);
    for (const p of ends) addPrism(b.trim, ...p, lawn(...p) - 0.3, y + high + 0.08, 0.06, 0.06, 6, TIMBER);
    block(turned(at, [width / 2, 0.04], s), y + low, y + high, color(col)); addFlatCap(b.trim, turned(at, [width / 2, 0.04], s), y + low, color(col), [], false); obstacles.push({ footprint: turned(at, [width / 2 + 0.05, 0.1], s), maxY: y + high });
  }
  for (const [e, n, r, h] of OUTLETS) { const y = lawn(e, n); addPrism(b.trim, e, n, y - 1.2, y + h, r, r, 18, CONCRETE); if (h > 0.3) { addPrism(b.trim, e, n, y + h, y + h + 0.05, r * 0.72, r * 0.72, 14, IRON); obstacles.push({ footprint: turned([e, n], [r * 0.85, r * 0.85], [1, 0]), maxY: y + h }); } }

  // Fire pits: a ring of stones round the ashes, on ground worn bare by the people who sit there
  const disc = (e: number, n: number, r: number, up: number, col: THREE.Color) => { const at = (k: number, w: number): [number, number, number] => { const t = k / 18 * Math.PI * 2, p = e + w * Math.cos(t), q = n + w * Math.sin(t); return [p, lawn(p, q) + up, -q]; };
    for (let k = 0; k < 18; k++) for (const [w0, w1] of [[0, r / 2], [r / 2, r]]) { if (w0) b.paint.triXYZ(...at(k, w0), ...at(k + 1, w1), ...at(k + 1, w0), col.r, col.g, col.b); b.paint.triXYZ(...at(k, w0), ...at(k, w1), ...at(k + 1, w1), col.r, col.g, col.b); } };
  for (const [e, n] of PITS) {
    disc(e, n, 2.1, 0.03, BARE); disc(e, n, 0.8, 0.05, ASHES);
    for (let k = 0; k < 11; k++) { const t = k / 11 * Math.PI * 2, j = chance(e, n, k), p = e + 0.92 * Math.cos(t), q = n + 0.92 * Math.sin(t), y = lawn(p, q); addPrism(b.trim, p, q, y - 0.15, y + 0.2 + j * 0.1, 0.24, 0.17, 6, STONE[Math.floor(j * 3)]); }
    obstacles.push({ footprint: turned([e, n], [0.95, 0.95], [1, 0]), maxY: lawn(e, n) + 0.3 });
  }
  for (const { at, way: [u, v] } of PICNIC) { picnicTable(new DetailFrame(b.trim, ...at, lawn(...at), Math.atan2(v, u))); obstacles.push({ footprint: turned(at, [0.95, 0.85], [u, v]), maxY: lawn(...at) + 0.8 }); }
  for (const [e, n] of STUMPS) { const y = lawn(e, n); addPrism(b.trim, e, n, y - 0.2, y + 0.42, 0.24, 0.21, 9, BARK, false); addPrism(b.trim, e, n, y + 0.42, y + 0.43, 0.21, 0.21, 9, TIMBER); obstacles.push({ footprint: turned([e, n], [0.2, 0.2], [1, 0]), maxY: y + 0.43 }); }
  for (const { at, half, way, wet } of LOGS) { const y = wet ? SHORES.r224955.level - 0.1 : lawn(...at); block(turned(at, [half, 0.17], way), y - 0.3, y + 0.3, BARK, !wet); }
  { const y = lawn(...POST_AT); addPrism(b.trim, ...POST_AT, y - 0.3, y + 1.2, 0.06, 0.06, 6, TIMBER); block(turned(POST_AT, [0.3, 0.3], [1, -0.2]), y + 1.2, y + 1.26, PALE); addFlatCap(b.trim, turned(POST_AT, [0.3, 0.3], [1, -0.2]), y + 1.2, PALE, [], false); obstacles.push({ footprint: turned(POST_AT, [0.3, 0.3], [1, 0]), maxY: y + 1.3 }); }
  const { level } = SHORES.w176107742;
  ROW.slice(1).forEach((q, i) => { const p = ROW[i], len = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let s = 0; s < len; s += 0.95) { const j = chance(s, p[0], 5), k = chance(s, p[1], 6), e = p[0] + (q[0] - p[0]) * s / len + (j - 0.5) * 0.9, n = p[1] + (q[1] - p[1]) * s / len; addPrism(b.trim, e, n, level - 0.9, level + 0.1 + k * 0.22, 0.42 + j * 0.2, 0.24 + j * 0.12, 6, STONE[Math.floor(k * 3)]); } });

  // Loose stone, larger in the middle, half sunk into the ground
  for (const [p, q, half] of RIPRAP) {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (q[0] - p[0]) / len, v = (q[1] - p[1]) / len; addDrapedStripe(b.trim, ...p, ...q, half * 0.8, terrain, 0.03, STONE[1], Math.ceil(len / 1.5));
    for (let s = 0.2; s < len; s += 0.62) for (let w = -half; w <= half; w += 0.62) { const j = chance(s, w, p[0]), k = chance(w, s, p[1]), r = 0.2 + j * 0.24, e = p[0] + u * s - v * w + (k - 0.5) * 0.4, n = p[1] + v * s + u * w + (j - 0.5) * 0.4; if (pavement.inPathMask(e, n, 0xffff, r + 0.15)) continue; const y = lawn(e, n); addPrism(b.trim, e, n, y - 0.25, y + r * (0.55 + k * 0.5), r, r * 0.55, 5, STONE[Math.floor(k * 3)]); }
  }
  addDrapedStripe(b.trim, ...SPILLWAY[0], ...SPILLWAY[1], SPILLWAY[2], terrain, 0.035, GRAVEL, 16);

  // The creek passes below the pond trail in a culvert between two walls of concrete
  const [ce, cn] = [-857.9, 735.5], along: Vec2 = [0.594, 0.804];
  for (const s of [-1, 1]) { const at: Vec2 = [ce - along[1] * s * 2.15, cn + along[0] * s * 2.15], y = paved(ce, cn); block(turned(at, [1.9, 0.16], along), Math.min(lawn(...at), y) - 1.4, y + 0.16, CONCRETE, true); }

  // Bicycle loops beside the walk round the circle
  { const at: Vec2 = [-932.5, 878.8], way: Vec2 = [Math.cos(1.1), Math.sin(1.1)], y = Math.max(...[at, ...turned(at, [1.6, 1.5], way)].map(p => lawn(...p))) + 0.05; bikeRack(new DetailFrame(b.trim, ...at, y, 1.1), 3, 7, 0.3); obstacles.push({ footprint: turned(at, [1.2, 0.9], way), maxY: y + 0.95 }); }
  // Two rocks in the bed beside the circle, and a hydrant by the drive
  for (const [e, n, r] of [[-938.4, 870.1, 0.5], [-936.7, 870.9, 0.38]]) addPrism(b.trim, e, n, lawn(e, n) - 0.2, lawn(e, n) + r, r, r * 0.6, 6, STONE[0]);
  { const [e, n] = [-906.6, 892.9], y = lawn(e, n); addPrism(b.trim, e, n, y - 0.1, y + 0.62, 0.11, 0.1, 8, color(0xc23a2e)); addPrism(b.trim, e, n, y + 0.62, y + 0.76, 0.13, 0.05, 8, color(0xc23a2e)); addPrism(b.trim, e, n, y + 0.36, y + 0.5, 0.17, 0.17, 8, color(0xd9d5c8)); obstacles.push({ footprint: turned([e, n], [0.2, 0.2], [1, 0]), maxY: y + 0.8 }); }

  // Poles with three wires on a crossarm, cables below them and a lamp over the street
  const line = poles(world), foot = line.map(p => lawn(...p));
  const cable = (p: Vec2, h: number, q: Vec2, k: number, half: number) => {
    const steps = 6, sag = Math.hypot(q[0] - p[0], q[1] - p[1]) * 0.013, at = (i: number, dy: number): [number, number, number] => { const t = i / steps; return [p[0] + (q[0] - p[0]) * t, h + (k - h) * t - 4 * sag * t * (1 - t) + dy, -(p[1] + (q[1] - p[1]) * t)]; };
    for (let i = 0; i < steps; i++) { b.trim.quad(at(i, -half), at(i + 1, -half), at(i + 1, half), at(i, half), WIRE); b.trim.quad(at(i + 1, -half), at(i, -half), at(i, half), at(i + 1, half), WIRE); }
  };
  line.forEach((p, i) => {
    const y = foot[i], q = line[i + 1] ?? line[i - 1], s = line[i + 1] ? 1 : -1, l = Math.hypot(q[0] - p[0], q[1] - p[1]), way: Vec2 = [(q[0] - p[0]) / l * s, (q[1] - p[1]) / l * s], over: Vec2 = [way[1], -way[0]], to = (r: Vec2, w: number): Vec2 => [r[0] + over[0] * w, r[1] + over[1] * w];
    addPrism(b.trim, ...p, y - 0.4, y + 12.4, 0.18, 0.11, 8, TIMBER); obstacles.push({ footprint: turned(p, [0.2, 0.2], way), maxY: y + 12 });
    block(turned(p, [1.2, 0.055], over), y + 11.7, y + 11.84, TIMBER); addFlatCap(b.trim, turned(p, [1.2, 0.055], over), y + 11.7, TIMBER, [], false);
    for (const w of [-1, 0, 1]) addPrism(b.trim, ...to(p, w), y + 11.84, y + 12.02, 0.06, 0.05, 5, METAL);
    // The arm rises a little to the lamp over the kerb lane
    const arm = [[0, 8.4], [0.9, 8.95], [2.6, 9.15]]; arm.slice(1).forEach(([w, h], k) => { const [w0, h0] = arm[k], a = to(p, w0), c = to(p, w); for (const f of [1, -1]) b.trim.quad(...([[a, h0 - 0.05], [c, h - 0.05], [c, h + 0.05], [a, h0 + 0.05]] as [Vec2, number][]).map(([r, t]): [number, number, number] => [r[0], y + t, -r[1]])[f > 0 ? "slice" : "reverse"]() as [[number, number, number], [number, number, number], [number, number, number], [number, number, number]], METAL); addFlatCap(b.trim, turned([(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], [(w - w0) / 2, 0.04], over), y + Math.max(h, h0) + 0.03, METAL); });
    const head = to(p, 2.85); block(turned(head, [0.34, 0.14], over), y + 9.08, y + 9.22, METAL); addFlatCap(b.glow, turned(head, [0.26, 0.1], over), y + 9.07, PALE, [], false);
    const next = line[i + 1]; if (!next) return;
    for (const w of [-1, 0, 1]) cable(to(p, w), y + 12.02, to(next, w), foot[i + 1] + 12.02, 0.016);
    for (const h of [7.6, 7.25]) cable(p, y + h, next, foot[i + 1] + h, 0.026);
  });

  // Posts with two wires where the sidewalk passes close to the water
  const side = (t: number): Vec2 => { const [a, c] = [line[0], line[1]]; return a && c ? [a[0] + (c[0] - a[0]) * t - 0.46 * 0.9, a[1] + (c[1] - a[1]) * t + 0.89 * 0.9] : [0, 0]; };
  if (line.length > 1) for (let k = 0; k < 10; k++) {
    const p = side(0.03 + k * 0.07), y = lawn(...p); addPrism(b.trim, ...p, y - 0.4, y + 1.05, 0.06, 0.055, 6, POST); if (k === 9) continue;
    const q = side(0.03 + (k + 1) * 0.07); for (const h of [0.5, 0.95]) cable(p, y + h, q, lawn(...q) + h, 0.012); obstacles.push({ footprint: turned([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], [Math.hypot(q[0] - p[0], q[1] - p[1]) / 2, 0.05], [q[0] - p[0], q[1] - p[1]]), maxY: y + 1.05 });
  }
  for (const [at, way] of TACTILE) { const r = turned(at, [0.3, 0.75], way), y = Math.max(...r.map(p => paved(...p))) + 0.012; addFlatCap(b.trim, r, y, RUST); }
  return obstacles;
}
