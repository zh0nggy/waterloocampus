import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { site } from "../a05Site";
import { INNO_X, INNO_Z, STATION_RING, VALLEY } from "../a22Plans";
import { a22Flights, BOXES, COURT_WALL, HATCHES, onCourt, PLANTERS, RACKS, rackRing, STAIR_WALL, STATION_YARD, TRAIL_SIGNS, UPPER, WEST_WALL, wingLevel, WING_STEPS, YARDS } from "../a22Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { bar } from "./a01Millar";
import { addRail } from "./a05Homes";
import { addPrism, addRidgeRoof, color } from "./a05Shell";
import { makeGroundsCtx } from "./aCoreShared";
import { addFlatCap, addLamppost, addRingWalls, type EastBuckets } from "./eastShared";
import { DetailFrame } from "./ringRoadDetails";
import { bench, bikeRack, picnicTable } from "./ringRoadFurniture";

// Walls, rails, lamps, seats and yards round the School of Optometry, Bright
// Starts and innoTECH (A22), in plot metres along the campus grid.

const CONCRETE = color(0xbfb9ab), PALE = color(0x9fb4b4), CURB = color(0xbcb9ae), DARK = color(0x33373a), STEEL = color(0x9aa3a8), GREEN = color(0x55694e), GREY = color(0xb3b6b4), WHITE = color(0xe3e3de), MESH = color(0x2a2d2e), WOOD = color(0x8a5c38), ORANGE = color(0xd2622a), AQUA = color(0x4fa9ab), BRICK = color(0x8f5b41), SOIL = color(0x7b6248), ROOFING = color(0x5f5145), STONES = [0xb0a893, 0x9d9480, 0xbfb69f].map(color), RED = color(0xb4402f), MAROON = color(0x7d3f3f), BLUE = color(0x2f66b0), HATCH = color(0xa9b2b8);

/** Lamps over streets and lots: place, and the way the arm points. */
export const LAMPS: [x: number, z: number, dx: number, dz: number][] = [
  // Hagey Boulevard
  [28, -704.2, -1, 0], [28, -665.4, -1, 0], [2.7, -706.5, 1, 0], [2.4, -665.6, 1, 0], [2.65, -625.5, 1, 0], [28.3, -624.7, -1, 0], [-2.5, -586.2, 1, 0], [28.3, -585.5, -1, 0], [-0.6, -550.9, 1, 0], [27.7, -545.1, -1, 0], [-1, -510.7, 1, 0], [27.3, -512, -1, 0], [28.6, -838.6, -1, 0], [29.4, -880, -1, 0], [3.8, -839, 1, 0], [4, -880, 1, 0],
  // Drive to the school, the loop and the lots
  [94.6, -614.4, 0, 1], [134, -614.4, 0, 1], [199.6, -601.4, 0, -1], [146.9, -503.4, 1, 0], [168.99, -479.9, 0, -1], [208.4, -517.5, -1, 0], [238.35, -529.4, 0, 1], [277.93, -529.4, 0, 1],
  [71.4, -690.6, 0, -1], [70, -672.4, 0, -1], [65, -640.4, 0, -1], [90, -728.8, 0, 1], [78.8, -728.8, 0, 1], [125.4, -699, -1, 0], [141.6, -694.4, 1, 0], [132.3, -668, -1, 0],
  [181.5, -744.1, 0, 1], [220.5, -744.1, 0, 1], [259.5, -744.1, 0, 1], [189, -708.1, 0, 1], [228.1, -708.1, 0, 1], [267.1, -708.1, 0, 1], [196.4, -671.8, 0, 1], [235.6, -671.8, 0, 1], [274.4, -671.8, 0, 1], [288, -717.5, -1, 0], [157.4, -743, 1, 0], [165.4, -714, 1, 0],
  [238.35, -595.4, 0, -1], [266.28, -595.4, 0, -1], [58.4, -899, 0, 1], [93, -899, 0, 1], [54, -864.7, 0, 1], [93.6, -864.7, 0, 1], [123.4, -864.7, 0, 1], [158, -823.2, 0, 1],
  // Frank Tompa Drive and the trail along the light rail
  [91.4, -785.2, 0, 1], [138, -785.2, 0, 1], [288.6, -779.8, 0, 1], [337.4, -744, -1, 0], [331, -702, -1, 0], [316.8, -578.7, -1, 0], [312, -541.4, -1, 0], [302, -505, 1, 0],
];
export const BENCHES: [x: number, z: number, dx: number, dz: number][] = [[159.4, -515.8, 0, 1], [185.8, -515.4, 0, 1], [191, -516.2, 0, 1], [118.1, -599.8, 0, -1], [131.5, -599.8, 0, -1], [142.3, -599.8, 0, -1]];
/** Roofs with a table below them in the yards, and the places to climb: middle, and half the width of the roof. */
export const GAZEBOS: [x: number, z: number, half: number][] = [[178.95, -653.6, 1.7], [192.6, -635.1, 1.5], [282.9, -636.2, 1.15], [270.8, -623.6, 1.75]];
const CLIMBERS: [Vec2, Vec2][] = [[[185.9, -636.6], [1, 0]], [[281.2, -624.6], [1, 0]]], SEATS: Vec2[] = [[185.4, -653.8], [186.3, -645.2], [185, -641.8], [187.6, -631.8], [283.6, -641.3], [284.8, -632.3], [281, -628.6], [282.6, -620.2]];
/** Limestone blocks along the walk on Columbia Street. */
export const BLOCKS: Vec2[] = [222, 225.8, 229.8, 234, 237.6, 241.2, 246.8, 283, 286.6, 290.4].map((x, i): Vec2 => [x, -470.3 + (i % 2) * 0.35]);
/** Pale slabs in the grass beside the trail on Hagey Boulevard, three in each place. */
export const SLABS: Vec2[] = ([[31.95, -531], [32.65, -671.4], [33.5, -813.2], [34.35, -893]] as Vec2[]).flatMap(([x, z]) => [0, 1.6, 3.2].map((d): Vec2 => [x, z + d]));
/** Small huts with a pitched roof: middle, half width, half depth, height of the walls and whether they are of glass. */
export const HUTS: [x: number, z: number, w: number, d: number, h: number, glass: boolean][] = [[94.6, -599.6, 0.95, 1, 1.75, true], [97, -599.9, 0.95, 1, 1.75, true], [99.8, -600.4, 0.95, 1, 1.75, true], [102.7, -600.5, 0.95, 1, 1.75, true], [162, -633, 1.6, 1.5, 2.2, false], [252.4, -651.4, 1.4, 1.05, 2, false]];
/** Thin posts beside the trail and on the lawn north of Bright Starts. */
export const POSTS: Vec2[] = [[201.2, -779.6], [250, -653.2], [254.6, -653.2], [250, -649.7], [254.6, -649.7]];
/** Arches over the paving at Columbia Street and Hagey Boulevard and on the island of the roundabout: foot of the tall post and of the low one. */
export const ARCHES: [Vec2, Vec2][] = [[[31.3, -476.9], [33.9, -480.2]], [[36.5, -472], [39.9, -474.8]], [[11.3, -784.4], [14, -781.7]], [[21.9, -784.1], [19.1, -781.2]]];
/** Low walls of stone round the planting on both sides of the stairs there. */
const STONE_WALLS: Vec2[][] = [[[32.4, -485], [36.4, -482.2], [40.6, -482.1]], [[43.2, -479.6], [44.2, -473.6], [46.4, -471.7], [53, -471.6]]];
/** Large stones round the gravel bed south of innoTECH, and before its west end. */
const EDGING: Vec2[] = ([[-47.66, 20.98], [-43.82, 23.93], [-39.4, 25.24], [-36.32, 28.72], [-31.58, 29.89], [-26.46, 28.73], [-22.77, 26.23], [-13.96, 25.58]] as Vec2[]).map(([u, v]): Vec2 => [INNO_X + u, INNO_Z + v]);
export const TOTEM: Vec2 = [188.7, -515.2], SIGN: [Vec2, Vec2] = [[INNO_X - 31.65, INNO_Z + 24.5], [INNO_X - 15.15, INNO_Z + 24.5]], DISC: Vec2 = [159, -634], STONES_AT: Vec2 = [130, -746.5], DAM: Vec2 = [257, -807.2];
/** Fences round the bins at innoTECH, open to the lane, and round the plant beside the building. */
const INNO_BINS: Vec2[] = [[173, -816.4], [177.4, -816.4], [177.4, -811.3], [173, -811.3]], INNO_YARD: Vec2[] = [[128.3, -812.6], [128.3, -806.2], [122.2, -806.2]];
/** Fenced corner for the bins at the lot of Bright Starts, and the shelter at the lot of the school. */
const BINS: Vec2[] = [[258.4, -659.4], [258.4, -655.2], [263.6, -655.2], [263.6, -659.4]], SHELTER: [number, number, number, number] = [147, -675.4, 151, -672.4];
export const HYDRANTS: Vec2[] = [[205.6, -612.4], [96.4, -601.4]];
export const STOP_AT: Vec2[] = [];
/** Railings of the last build. The checks read this. */
export const RAILS: [Vec2, Vec2][] = [];

export function buildA22Grounds(b: EastBuckets, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  RAILS.length = 0;
  const { obstacles, ground, ring, strip, wall } = makeGroundsCtx(b, pavement, terrain, onCourt, CONCRETE), low = (r: Vec2[]) => Math.min(...r.map(p => ground(...p)));
  const around = (x: number, z: number, r: number, h: number) => obstacles.push({ footprint: ring([x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]), maxY: ground(x, z) + h });
  const rect = (x: number, z: number, w: number, d: number): Vec2[] => [[x - w, z - d], [x + w, z - d], [x + w, z + d], [x - w, z + d]];
  const block = (r: Vec2[], h: number, col: THREE.Color, solid = true, from = 0) => { const f = ring(...r), y = low(r) + from; addRingWalls(b.panel, f, y - (from ? 0 : 0.4), y + h, col); addFlatCap(b.panel, f, y + h, col); if (solid) obstacles.push({ footprint: f, maxY: y + h }); };
  const place = (px: number, pz: number, dx: number, dz: number) => { const [e, n] = site(px, pz), [e1, n1] = site(px + dx, pz + dz); return { e, n, y: ground(px, pz), yaw: Math.atan2(e1 - e, -(n1 - n)) }; };
  const v3 = ([x, z]: Vec2, y: number): [number, number, number] => { const [e, n] = site(x, z); return [e, y, -n]; };
  const mid = (p: Vec2, q: Vec2, t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  /** A wall whose top runs evenly from one level to another. */
  const leaning = (p: Vec2, q: Vec2, half: number, y0: number, y1: number, foot: number) => {
    const [a, c, d, e] = strip(p, q, half), at = ([u, v]: Vec2, y: number): [number, number, number] => [u, y, -v], side = (g: Vec2, h: Vec2, l: number, r: number) => { b.panel.quad(at(g, foot), at(h, foot), at(h, r), at(g, l), CONCRETE, 1, 1); b.panel.quad(at(h, foot), at(g, foot), at(g, l), at(h, r), CONCRETE, 1, 1); };
    side(a, c, y0, y1); side(e, d, y0, y1); side(a, e, y0, y0); side(c, d, y1, y1); b.panel.quad(at(a, y0), at(e, y0), at(d, y1), at(c, y1), CONCRETE, 1, 1); b.panel.quad(at(a, y0), at(c, y1), at(d, y1), at(e, y0), CONCRETE, 1, 1);
    for (let i = 0; i < 4; i++) obstacles.push({ footprint: strip(mid(p, q, i / 4), mid(p, q, (i + 1) / 4), half), maxY: y0 + (y1 - y0) * (i + 0.5) / 4 });
  };
  const rail = (p: Vec2, q: Vec2, y0: number, y1: number, solid = true) => { RAILS.push([p, q]); addRail(b, site(...p), site(...q), y0, y1, 1.05, DARK, 1.4, 0.03); if (solid) obstacles.push({ footprint: strip(p, q, 0.06), maxY: Math.max(y0, y1) + 1.05, minY: Math.min(y0, y1) - 0.2 }); };

  for (const [x, z, dx, dz] of LAMPS) { const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz); addLamppost(b, e, n, ground(x, z), Math.atan2(n1 - n, e1 - e)); around(x, z, 0.2, 6); }
  for (const [x, z, dx, dz] of BENCHES) { const p = place(x, z, dx, dz); bench(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), { back: true }, 1.6); obstacles.push({ footprint: ring(...rect(x, z, 0.8, 0.3)), maxY: p.y + 0.9 }); }
  for (const rack of RACKS) { const [[x, z], [dx, dz], n] = rack, p = place(x, z, dx, dz); bikeRack(new DetailFrame(b.trim, p.e, p.n, p.y + 0.06, p.yaw), n, Math.abs(Math.round(x)), 0.2); obstacles.push({ footprint: ring(...rackRing(rack)), maxY: p.y + 1 }); }

  // Stairs along the wing: the wall beside them carries a rail and climbs with the steps
  const lift = 0.12, strips = VALLEY + 3, line = [...WING_STEPS.flatMap((x, i): [number, number][] => [[x - 0.4, wingLevel(i)], [x + 0.4, wingLevel(i + 1)]]), [103.61, UPPER] as [number, number]], face = STAIR_WALL[0][1] - 0.12, mids = -519.05, broad = 0.72;
  line.slice(1).forEach(([x, y], i) => { const [u, w] = line[i]; leaning([u, mids], [x, mids], broad, w + lift, y + lift, strips); rail([u, face], [x, face], w + lift, y + lift); if (x < 97) rail([u, -523], [x, -523], w, y); });
  leaning([103.2, mids - broad], [103.2, STAIR_WALL[2][1]], 0.52, UPPER + lift, UPPER + lift, strips); rail([STAIR_WALL[1][0], face], [COURT_WALL[0][0], COURT_WALL[0][1] - 0.13], UPPER + lift, UPPER + lift);
  leaning([COURT_WALL[0][0], COURT_WALL[0][1] - 0.13], [COURT_WALL[1][0], COURT_WALL[1][1] - 0.13], 0.12, UPPER + lift, UPPER + lift, strips); rail([COURT_WALL[0][0], COURT_WALL[0][1] - 0.13], [COURT_WALL[1][0] - 0.1, COURT_WALL[1][1] - 0.13], UPPER + lift, UPPER + lift);
  // The wall in the west holds the lawn above the front on Columbia Street
  { const [p, q] = WEST_WALL, high = (t: number) => { const c = mid(p, q, t), l = Math.hypot(q[0] - p[0], q[1] - p[1]), n: Vec2 = [(q[1] - p[1]) / l * 0.7, -(q[0] - p[0]) / l * 0.7]; return Math.max(ground(c[0] + n[0], c[1] + n[1]), ground(c[0] - n[0], c[1] - n[1])) + 0.25; }; for (let i = 0; i < 6; i++) leaning(mid(p, q, i / 6), mid(p, q, (i + 1) / 6), 0.2, high(i / 6), high((i + 1) / 6), VALLEY - 1); }
  // The curb of the walks stops 13 cm before a stair, so it is closed by hand up to the steps
  for (const [i, { x, z, dx, dz, width, landing, top, foot = top, run = 0 }] of a22Flights.entries()) for (const side of [-1, 1]) for (const [s0, s1, y] of i ? [[-landing - 0.18, 0, top], [run, run + 0.19, foot]] : [[-landing - 0.18, -landing, top], [run - 0.02, run + 0.3, foot - 0.006]]) {
    const inner = i || s0 > 0 ? width / 2 : width / 2 - 0.1, at = (s: number, w: number): Vec2 => [x + dx * s - dz * w * side, z + dz * s + dx * w * side], r = ring(at(s0, inner), at(s1, inner), at(s1, inner + 0.1), at(s0, inner + 0.1));
    addRingWalls(b.panel, r, y - 0.5, y - 0.004, CURB); addFlatCap(b.panel, r, y - 0.004, CURB);
  }
  // Terrace at the door in the north-east
  for (const x of [151.16, 158.54]) rail([x, -573.3], [x, -569.4], VALLEY + 3.92, VALLEY + 3.92);

  // Round planters before the Eye Institute, and the dark board beside them
  for (const [x, z, r] of PLANTERS) { const [e, n] = site(x, z), y = ground(x, z); addPrism(b.panel, e, n, y - 0.3, y + 0.55, r, r, 20, CONCRETE); addPrism(b.panel, e, n, y + 0.55, y + 0.6, r - 0.16, r - 0.16, 20, SOIL); around(x, z, r * 0.86, 0.6); }
  block(rect(...TOTEM, 0.16, 0.6), 3, DARK);

  // Yards of Bright Starts: a mesh fence between posts, a roof over a table, a small climber and seats along the track
  const house = (p: Vec2, q: Vec2) => Math.abs(p[0] - 195.83) < 0.02 && Math.abs(q[0] - 195.83) < 0.02 || [p, q].every(([x, z]) => Math.abs(x - 273.13) < 0.02 && z <= -628.2 || Math.abs(z + 628.25) < 0.02 || Math.abs(x - 268.01) < 0.02 && z <= -619.6);
  const done = new Set<string>();
  for (const yard of YARDS) yard.forEach((p, i) => {
    let q = yard[(i + 1) % yard.length]; const key = [p, q].map(String).sort().join("|"); if (done.has(key) || house(p, q)) return; done.add(key);
    if (p[0] === 268.01 && q[0] === 268.01) q = q[1] < p[1] ? [q[0], -619.7] : q;
    const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.4));
    for (let k = 0; k < n; k++) { const [c, d] = [mid(p, q, k / n), mid(p, q, (k + 1) / n)], y = Math.min(ground(...c), ground(...d)); wall(c, d, 0.02, y + 0.03, y + 1.55, MESH, false); bar(b, v3(c, y - 0.2), v3(c, y + 1.65), 0.035, DARK); }
    const y = ground(...q); bar(b, v3(q, y - 0.2), v3(q, y + 1.65), 0.035, DARK); obstacles.push({ footprint: strip(p, q, 0.08), maxY: Math.max(ground(...p), y) + 1.65 });
  });
  for (const [x, z, half] of GAZEBOS) {
    const y = ground(x, z), [e, n] = site(x, z); for (const u of [-1, 1]) for (const v of [-1, 1]) { const p: Vec2 = [x + u * (half - 0.2), z + v * (half - 0.2)]; bar(b, v3(p, y - 0.2), v3(p, y + 2.35), 0.06, WOOD); around(...p, 0.08, 2.3); }
    addRidgeRoof(b, ring([x - half, z + half], [x + half, z + half], [x + half, z - half], [x - half, z - half]), y + 2.3, y + 3, ROOFING, { over: 0.15, fascia: WOOD, gable: true, wall: b.panel, wallCol: WOOD });
    picnicTable(new DetailFrame(b.trim, e, n, y, 0.46), WOOD); around(x, z, 0.75, 0.8);
  }
  for (const [[x, z], [dx]] of CLIMBERS) {
    const y = ground(x, z), top = 1.05; for (const u of [-0.65, 0.65]) for (const v of [-0.65, 0.65]) bar(b, v3([x + u, z + v], y - 0.1), v3([x + u, z + v], y + 1.95), 0.055, WOOD);
    block(rect(x, z, 0.72, 0.72), 0.1, WOOD, false, top); for (const v of [-0.65, 0.65]) bar(b, v3([x - 0.65, z + v], y + 1.8), v3([x + 0.65, z + v], y + 1.8), 0.04, WOOD);
    const slope = (from: number, to: number, col: THREE.Color) => { const w = 0.32, p = (u: number, v: number, h: number) => v3([x + u * dx, z + v], y + h); b.panel.quad(p(from, w, top + 0.08), p(to, w, 0.08), p(to, -w, 0.08), p(from, -w, top + 0.08), col, 1, 1); b.panel.quad(p(from, -w, top + 0.08), p(to, -w, 0.08), p(to, w, 0.08), p(from, w, top + 0.08), col, 1, 1); for (const v of [-w, w]) bar(b, p(from, v, top + 0.16), p(to, v, 0.16), 0.04, col); };
    slope(0.72, 2.5, ORANGE); slope(-0.72, -2.1, AQUA); around(x, z, 0.75, 1.9);
  }
  for (const [x, z] of SEATS) { block(rect(x, z, 0.62, 0.3), 0.5, BRICK); block(rect(x, z, 0.7, 0.38), 0.12, WHITE, false, 0.5); }

  // Boxes, bins, stones and a shelter
  for (const [x, z, w, d, h] of BOXES) { const pad = rect(x, z, w + 0.25, d + 0.25); block(pad, Math.max(...pad.map(p => ground(...p))) - low(pad) + 0.1, CONCRETE, false); block(rect(x, z, w, d), h, x > 290 ? BLUE : z === -763 ? GREEN : GREY); }
  for (const yard of [BINS, INNO_BINS, INNO_YARD]) yard.slice(1).forEach((q, i) => { const p = yard[i], y = Math.min(ground(...p), ground(...q)); wall(p, q, 0.06, y - 0.2, y + 1.9, BRICK); }); block(rect(261, -657, 1.1, 0.8), 1.2, GREEN); block(rect(175.6, -813.8, 0.9, 1.5), 1.3, GREEN); block(rect(126.6, -808.4, 1.1, 1), 1.4, GREY);
  { const [x0, z0, x1, z1] = SHELTER, r = rect((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2, (z1 - z0) / 2), y = low(r); for (const p of rect((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / 2 - 0.2, (z1 - z0) / 2 - 0.2)) { bar(b, v3(p, y - 0.3), v3(p, y + 2.4), 0.05, DARK); around(...p, 0.08, 2.3); } const f = ring(...r); addRingWalls(b.panel, f, y + 2.35, y + 2.55, GREEN); addFlatCap(b.panel, f, y + 2.55, GREEN); addFlatCap(b.panel, [...f].reverse(), y + 2.35, GREEN); }
  for (const [x, z] of BLOCKS) block(rect(x, z, 0.62, 0.36), 0.55, STONES[Math.round(x) % 3]);
  for (const edge of [EDGING, ...STONE_WALLS]) edge.slice(1).forEach((q, i) => { const p = edge[i], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 1.25)); for (let k = 0; k < n; k++) { const c = mid(p, q, (k + 0.04) / n), d = mid(p, q, (k + 0.96) / n), y = Math.min(ground(...c), ground(...d)); wall(c, d, 0.28, y - 0.3, y + 0.34 + (k % 3) * 0.06, STONES[(k + i) % 3]); } });
  const high = (r: Vec2[]) => Math.max(...r.flatMap((p, i) => [0, 0.25, 0.5, 0.75].map(t => ground(...mid(p, r[(i + 1) % r.length], t)))));
  // Slabs and hatches lie in the lawn and lean with it
  const lying = (r: Vec2[], h: number, col: THREE.Color, solid = false) => {
    const c = [0, 1].map(k => r.reduce((t, p) => t + p[k], 0) / 4) as Vec2, y = r.map(p => ground(...p)), edge = (i: number, t: number) => ground(...mid(r[i], r[(i + 1) % 4], t)) - y[i] - (y[(i + 1) % 4] - y[i]) * t;
    const up = h + Math.max(0, ground(...c) - y.reduce((a, v) => a + v, 0) / 4, ...[0, 1, 2, 3].flatMap(k => [0.25, 0.5, 0.75].map(t => edge(k, t)))), top = r.map((p, k) => v3(p, y[k] + up)), foot = r.map((p, k) => v3(p, y[k] - 0.3));
    const face = (a: [number, number, number], q: [number, number, number], d: [number, number, number], e: [number, number, number]) => { b.panel.quad(a, q, d, e, col, 1, 1); b.panel.quad(e, d, q, a, col, 1, 1); };
    face(top[0], top[1], top[2], top[3]); for (let k = 0; k < 4; k++) face(foot[k], foot[(k + 1) % 4], top[(k + 1) % 4], top[k]);
    if (solid) obstacles.push({ footprint: ring(...r), maxY: Math.max(...y) + up });
  };
  for (const [x, z] of SLABS) lying(rect(x, z, 0.43, 0.67), 0.05, CONCRETE);
  for (const [x, z, w, d, h] of HATCHES) { lying(rect(x, z, w, d), h, CONCRETE, h > 0.1); if (h > 0.1) lying(rect(x, z, w - 0.12, d - 0.12), h + 0.03, HATCH); }
  // Along the trail: boards with its map, a blue post, a signpost with two pairs of arms, and barriers that stand open
  for (const [[x, z], [u, v]] of TRAIL_SIGNS) { const y = ground(x, z); bar(b, v3([x, z], y - 0.3), v3([x, z], y + 1.6), 0.08, WOOD); wall([x - u * 0.24, z - v * 0.24], [x + u * 0.24, z + v * 0.24], 0.1, y + 0.95, y + 1.95, BLUE, false); around(x, z, 0.15, 1.9); }
  { const p: Vec2 = [201, -775.2], y = ground(...p); bar(b, v3(p, y - 0.3), v3(p, y + 1.2), 0.08, BLUE); around(...p, 0.1, 1.2); }
  { const p: Vec2 = [294.7, -471], y = ground(...p); bar(b, v3(p, y - 0.3), v3(p, y + 3.5), 0.045, STEEL); around(...p, 0.08, 3.4); for (const [u, v, h] of [[0.85, 0, 2.6], [0, 0.85, 2.95]]) wall([p[0] - u, p[1] - v], [p[0] + u, p[1] + v], 0.03, y + h, y + h + 0.28, BLUE, false); }
  for (const [p, q] of [[[172.1, -617.5], [170.9, -616.3]], [[176, -618.3], [175.8, -620]]] as [Vec2, Vec2][]) { const y = ground(...p), end = ground(...q); bar(b, v3(p, y - 0.3), v3(p, y + 1.1), 0.05, STEEL); bar(b, v3(p, y + 1.05), v3(q, end + 0.95), 0.035, STEEL); bar(b, v3(p, y + 0.35), v3(q, end + 0.95), 0.03, STEEL); obstacles.push({ footprint: strip(p, q, 0.06), maxY: Math.max(y, end) + 1.05 }); }
  for (const [x, z] of POSTS) { const y = ground(x, z); bar(b, v3([x, z], y - 0.3), v3([x, z], y + 2), 0.05, STEEL); around(x, z, 0.08, 2); }
  for (const [x, z, w, d, h, glass] of HUTS) {
    const r = rect(x, z, w, d), y = high(rect(x, z, w + 0.15, d + 0.15)) + 0.06, wallTop = y + h, crest = wallTop + w * 0.62, f = ring(...r), skin = glass ? b.glass : b.panel, tone = glass ? PALE : GREY, walls = glass ? PALE : WHITE;
    { const foot = rect(x, z, w + 0.15, d + 0.15); block(foot, y - low(foot), CONCRETE, false); }
    addRingWalls(skin, f, y, wallTop, walls); obstacles.push({ footprint: f, maxY: crest });
    const face = (tint: THREE.Color, ...p: [number, number, number][]) => { skin.quad(p[0], p[1], p[2], p[3], tint, 1, 1); skin.quad(p[3], p[2], p[1], p[0], tint, 1, 1); };
    for (const s of [-1, 1]) {
      face(tone, v3([x + s * (w + 0.12), z - d - 0.1], wallTop - 0.07), v3([x + s * (w + 0.12), z + d + 0.1], wallTop - 0.07), v3([x, z + d + 0.1], crest), v3([x, z - d - 0.1], crest));
      face(walls, v3([x - w, z + s * d], wallTop), v3([x + w, z + s * d], wallTop), v3([x, z + s * d], crest), v3([x, z + s * d], crest));
      for (const t of [-1, 1]) { bar(b, v3([x + s * w, z + t * d], y), v3([x + s * w, z + t * d], wallTop), 0.045, DARK); bar(b, v3([x + s * w, z + t * d], wallTop), v3([x, z + t * d], crest), 0.045, DARK); }
      bar(b, v3([x + s * w, z - d], wallTop), v3([x + s * w, z + d], wallTop), 0.045, DARK);
    }
    bar(b, v3([x, z - d - 0.1], crest), v3([x, z + d + 0.1], crest), 0.05, DARK);
  }
  block(rect(168.2, -620.5, 0.35, 0.35), 0.95, HATCH); block(rect(257.3, -653.9, 0.8, 0.7), 1.3, GREEN); block(rect(341.5, -775.4, 0.65, 1.1), 0.14, CONCRETE, false);
  // Low wall round the hatches on Columbia Street with a railing on it and two markers before it, and the three bins at the trail junction
  for (const [p, q] of [[[272.8, -476.1], [283, -476.1]], [[283, -476.1], [283, -471.8]]] as [Vec2, Vec2][]) for (let i = 0; i < 4; i++) { const c = mid(p, q, i / 4), d = mid(p, q, (i + 1) / 4); wall(c, d, 0.13, Math.min(ground(...c), ground(...d)) - 0.3, Math.max(ground(272.8, -476.1), ground(283, -476.1), ground(283, -471.8)) + 0.45, CONCRETE); }
  { const top = Math.max(ground(272.8, -476.1), ground(283, -476.1), ground(283, -471.8)) + 0.45; rail([272.8, -476.1], [283, -476.1], top, top); rail([283, -476.1], [283, -471.8], top, top); for (const x of [275.1, 281.8]) { const y = ground(x, -475.7); bar(b, v3([x, -475.7], y - 0.2), v3([x, -475.7], y + 1.3), 0.05, AQUA); } }
  { const [p, q]: Vec2[] = [[332.9, -773.8], [334.4, -772.6]], out: Vec2 = [0.22, -0.28], y = Math.max(ground(...p), ground(...q)); wall(p, q, 0.34, Math.min(ground(...p), ground(...q)) - 0.2, y + 1.25, DARK); for (let i = 0; i < 3; i++) { const [c, d] = [mid(p, q, i / 3 + 0.05), mid(p, q, i / 3 + 0.28)]; wall([c[0] + out[0], c[1] + out[1]], [d[0] + out[0], d[1] + out[1]], 0.02, y + 0.2, y + 0.85, i === 2 ? BLUE : GREY, false); } }
  for (const [p, q] of ARCHES) {
    const y = Math.min(ground(...p), ground(...q)), l = Math.hypot(q[0] - p[0], q[1] - p[1]), side: Vec2 = [-(q[1] - p[1]) / l * 0.2, (q[0] - p[0]) / l * 0.2];
    for (const [c, h] of [[p, 5.9], [q, 4.2]] as [Vec2, number][]) { block(rect(...c, 0.38, 0.38), 0.55, STONES[2]); for (const s of [-1, 1]) bar(b, v3([c[0] + side[0] * s, c[1] + side[1] * s], y), v3([c[0] + side[0] * s, c[1] + side[1] * s], y + h), 0.09, MAROON); }
    const beam = (t: number): [Vec2, number] => [mid(p, q, -0.12 + t * 1.2), y + 5.95 - 1.85 * Math.max(0, t - 0.08) ** 1.8];
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) { const [u, g] = beam(i / 8), [v, h] = beam((i + 1) / 8); for (const down of [0, 0.34]) bar(b, v3([u[0] + side[0] * s, u[1] + side[1] * s], g - down), v3([v[0] + side[0] * s, v[1] + side[1] * s], h - down), 0.08, MAROON); if (s > 0) bar(b, v3([u[0] - side[0], u[1] - side[1]], g), v3([u[0] + side[0], u[1] + side[1]], g), 0.06, MAROON); }
  }
  { const [p, q] = SIGN, y = Math.min(ground(...p), ground(...q)); wall(p, q, 0.2, y - 0.4, y + 1.15, CONCRETE); }
  { const [x, z] = DISC, [e, n] = site(x, z), y = ground(x, z); addPrism(b.panel, e, n, y - 0.2, y + 1.1, 1.15, 1.15, 18, WHITE); addPrism(b.panel, e, n, y + 1.1, y + 1.2, 0.4, 0.35, 12, GREY); around(x, z, 1, 1.1); }
  { const [x, z] = DAM; block(rect(x, z, 2, 0.35), 0.5, CONCRETE); const y = low(rect(x, z, 2, 0.35)) + 0.5; rail([x - 1.9, z], [x + 1.9, z], y, y); }
  for (let k = 0; k < 40; k++) { const a = k * 2.4, d = 3.6 * Math.sqrt((k + 0.5) / 40), x = STONES_AT[0] + Math.cos(a) * d, z = STONES_AT[1] + Math.sin(a) * d * 1.15, r = 0.42 + (k % 4) * 0.08, [e, n] = site(x, z), y = ground(x, z); addPrism(b.panel, e, n, y - 0.15, y + r * 0.42, r, r * 0.8, 6, STONES[k % 3], false); addPrism(b.panel, e, n, y + r * 0.42, y + r * 0.62, r * 0.8, r * 0.3, 6, STONES[k % 3]); }
  for (const [x, z] of HYDRANTS) { const [e, n] = site(x, z), g = ground(x, z); addPrism(b.trim, e, n, g - 0.1, g + 0.62, 0.13, 0.12, 10, RED); addPrism(b.trim, e, n, g + 0.62, g + 0.8, 0.16, 0.05, 10, RED); around(x, z, 0.18, 0.8); }
  // Wheel stops at the heads of the bays before Bright Starts
  for (let i = 0; i < 25; i++) { if (i === 2) continue; const x = 220.6 + (i + 0.5) * 2.64; block(rect(x, -613.35, 0.85, 0.08), 0.13, CONCRETE, false); }

  // Hut beside the light rail: ribbed white walls and a pale roof inside a black picket fence, with a pale cabinet south of it
  {
    const f = ring(...STATION_RING), y = Math.max(...STATION_RING.map(p => ground(...p))) + 0.05, top = y + 3.1; addRingWalls(b.siding, f, y - 0.6, top, WHITE); addFlatCap(b.roof, f, top, GREY); obstacles.push({ footprint: f, maxY: top });
    const [p, q] = [STATION_RING[3], STATION_RING[0]]; for (const t of [0.25, 0.7]) { const a = mid(p, q, t - 0.045), c = mid(p, q, t + 0.045); wall([a[0] - 0.03, a[1]], [c[0] - 0.03, c[1]], 0.03, y, y + 2.15, GREY, false); }
    block(rect(308.9, -501.8, 0.5, 1), 1.7, WHITE);
    const fence = STATION_YARD;
    fence.forEach((c, i) => { const d = fence[(i + 1) % 4], n = Math.round(Math.hypot(d[0] - c[0], d[1] - c[1]) / 2.6), y0 = ground(...c), y1 = ground(...d); for (const h of [0.15, 1.1, 2.1]) bar(b, v3(c, y0 + h), v3(d, y1 + h), 0.02, DARK); for (let k = 0; k < n; k++) { const g = mid(c, d, k / n), h = y0 + (y1 - y0) * k / n; bar(b, v3(g, h - 0.3), v3(g, h + 2.15), 0.035, DARK); } for (let k = 0; k < n * 8; k++) { const g = mid(c, d, k / n / 8), h = y0 + (y1 - y0) * k / n / 8; bar(b, v3(g, h + 0.1), v3(g, h + 2.1), 0.014, DARK); } obstacles.push({ footprint: strip(c, d, 0.08), maxY: Math.max(y0, y1) + 2.1 }); });
  }
  return obstacles;
}
