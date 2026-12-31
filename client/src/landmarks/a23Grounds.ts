import type { Vec2 } from "@wc/shared";
import { site } from "../a05Site";
import { ringAt } from "../a23Plans";
import { onCourt, onLot, RACKS, rackRing, onSoil, ROCK_BEDS, STONE_ROW } from "../a23Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addPrism, color } from "./a05Shell";
import { makeGroundsCtx } from "./aCoreShared";
import { addFlatCap, addLamppost, addRingWalls, type EastBuckets } from "./eastShared";
import { chance } from "./meadowKit";
import { DetailFrame } from "./ringRoadDetails";
import { bench, bikeRack, picnicTable } from "./ringRoadFurniture";
import { straightTops } from "./straightFence";

// Lamps, seats, tanks, transformers and rock beds round the OpenText buildings and the Accelerator Centre (A23), in plot
// metres along the campus grid.

const STEEL = color(0x9aa3a8), GREEN = color(0x55694e), GREY = color(0xb3b6b4), WHITE = color(0xe3e3de), CONCRETE = color(0xc6c0b3), CLOTH = color(0xe9e5da), DARK = color(0x43484a), BLUE = color(0x3c5260), HATCH = color(0xa9b2b8), RUST = color(0x7c4434), POST = color(0x9b8465), ORANGE = color(0xe0983a), ROCKS = [0xaaa294, 0x958d80, 0xbab2a3].map(color);

/** Street and lot lamps: place, and the way the arm points. */
export const LAMPS: [x: number, z: number, dx: number, dz: number][] = [
  [-332.1, -787.6, 0, 1], [-285.8, -775.6, 0, -1], [-241.7, -787.6, 0, 1], [-199.4, -775.5, 0, -1], [-151.9, -787.2, 0, 1], [-108, -774.6, 0, -1], [-62, -786.4, 0, 1], [-20.2, -773.4, 0, -1],
  [-253.5, -835.2, 0, 1], [-253.9, -818.2, 0, 1], [-207, -835.2, 0, 1], [-207.2, -818.2, 0, 1], [-351, -834.1, 1, 0], [-348.4, -850.1, 1, 0], [-351, -808, 1, 0], [-286.1, -799.8, 0, -1], [-320.4, -799.8, 0, -1],
  [-327, -979.4, 0.35, 1], [-291.6, -990.2, 0.35, 1], [-258.4, -994.6, 0.35, 1], [-227.6, -1005.2, 0.35, 1], [-201.6, -1013.8, 0.35, 1], [-247.4, -973, 0, 1], [-212.8, -979.5, 0, 1],
  [-134, -887, 0, 1], [-134, -846.4, 0, 1], [-79, -887, 0, 1], [-79, -867.5, 0, 1], [-28.6, -887, 0, 1], [-9.6, -870, -1, 0], [-130, -995.6, 0, 1], [-112, -955.4, 0, 1], [-68.5, -955.4, 0, 1], [-152, -905.05, 0, 1], [-100.6, -905.05, 0, 1],
];
export const BENCHES: [x: number, z: number, dx: number, dz: number][] = [[-275.8 - 3.6, -833.3, 1, 0], [-279.4, -870, 1, 0]];
export const TABLES: [x: number, z: number, yaw: number][] = [[-57, -917.4, 0.46], [-54.7, -917.4, 0.46], [-57, -915.2, 0.46], [-54.7, -915.2, 0.46]];
/** Round tables under parasols on the terraces by the pond. */
export const PARASOLS: Vec2[] = [[-372.4, -884], [-369, -885.6], [-371.4, -890.2], [-368.4, -890.5], [-388.2, -908.4], [-390, -905.8], [-388.3, -899.7], [-393.6, -914.7], [-394.4, -907.4], [-390.5, -902.4]];
/** Tanks in the yard behind OpenText 1, and boxes for electricity: middle, half width, half depth, height. */
export const TANKS: Vec2[] = [[-337.2, -948.6], [-334.8, -949.4], [-332.4, -950.2], [-330, -951.1]];
export const BOXES: [x: number, z: number, w: number, d: number, h: number, tone?: "white" | "blue"][] = [[-332.05, -817.7, 0.8, 1.8, 2, "white"], [-3.1, -809.6, 0.4, 0.4, 1.15, "blue"], [-2.8, -813, 0.5, 0.45, 0.8]];
/** Steel hatches on a low rim of concrete, and flat concrete covers in the lawn beside the walk (Street View, 2025-05): middle, half width, half depth, height. */
export const HATCHES: [x: number, z: number, w: number, d: number, h: number][] = [
  ...([[-335, -817.95], [-208.6, -792.1], [-90.85, -791.9], [-43.25, -791.6], [-2.4, -870.4], [-2, -818.8], [-1.6, -944.6]] as Vec2[]).map(([x, z]): [number, number, number, number, number] => [x, z, 1.05, 1.05, 0.26]),
  ...[-169.5, -167.75, -166, -36.1, -34.4, -32.7].map((x): [number, number, number, number, number] => [x, x < -100 ? -789.7 : -788.8, 0.58, 0.36, 0.06])];
/** Fenced plant beside the court of OpenText 1. */
export const PLANT_YARD: Vec2[] = [[-329.2, -937.6], [-313.5, -943.9], [-312.6, -943.5], [-304.9, -929.8], [-304.8, -927.1], [-317.8, -920.8], [-321.3, -920.8]];
/** Units in that yard, in line with the building: middle, half length, half depth, height, and fans on top. */
const PLANT: [x: number, z: number, w: number, d: number, h: number, fans?: number][] = [[-318.4, -930.1, 2.6, 0.8, 2.1], [-312.3, -934, 2.4, 0.9, 2.1], [-317.1, -926.7, 2.5, 0.75, 1.7, 5], [-308.6, -927.4, 2.5, 0.75, 1.7, 5], [-314.6, -924, 2.5, 0.75, 1.7, 5], [-322, -933, 0.8, 2.3, 2.3]];
export const MONUMENT: Vec2 = [-200.4, -793.2];
/** Sign wall of the Accelerator Centre in the south bed: a low part of concrete, a taller one of rusty steel and three white boards before it. */
export const SIGN_WALL: Vec2[] = [[-31.75, -796.45], [-24, -796.45], [-16, -796.45]];
const BOARDS = [-21.9, -19.9, -17.8];
/** Signs with arrows on the island of the roundabout, and the place that each one faces. */
export const ARROWS: [at: Vec2, to: Vec2][] = [[[20.9, -775.6], [26.4, -768.3]], [[12.1, -773.7], [5, -768.5]]];

export function buildA23Grounds(b: EastBuckets, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const { obstacles, ground, ring, wall } = makeGroundsCtx(b, pavement, terrain, onCourt, CONCRETE), low = (r: Vec2[]) => Math.min(...r.map(p => ground(...p))), high = (r: Vec2[]) => Math.max(...r.map(p => ground(...p)));
  const around = (x: number, z: number, r: number, h: number) => obstacles.push({ footprint: ring([x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]), maxY: ground(x, z) + h });
  const block = (r: Vec2[], h: number, col: ReturnType<typeof color>, solid = true) => { const f = ring(...r), y = high(r); addRingWalls(b.panel, f, low(r) - 0.4, y + h, col); addFlatCap(b.panel, f, y + h, col); if (solid) obstacles.push({ footprint: f, maxY: y + h }); };
  const rect = (x: number, z: number, w: number, d: number): Vec2[] => [[x - w, z - d], [x + w, z - d], [x + w, z + d], [x - w, z + d]];
  const place = (px: number, pz: number, dx: number, dz: number) => { const [e, n] = site(px, pz), [e1, n1] = site(px + dx, pz + dz); return { e, n, y: ground(px, pz), yaw: Math.atan2(e1 - e, -(n1 - n)) }; };

  for (const [x, z, dx, dz] of LAMPS) { const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz); addLamppost(b, e, n, ground(x, z), Math.atan2(n1 - n, e1 - e)); around(x, z, onLot(x, z) ? 0.35 : 0.2, 6); if (onLot(x, z)) addPrism(b.panel, e, n, ground(x, z) - 0.3, ground(x, z) + 0.7, 0.36, 0.36, 12, CONCRETE); }
  for (const [x, z, dx, dz] of BENCHES) { const p = place(x, z, dx, dz); bench(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), { back: true }, 1.8); obstacles.push({ footprint: ring(...rect(x, z, 0.3, 0.9)), maxY: p.y + 0.9 }); }
  for (const [x, z, yaw] of TABLES) { const [e, n] = site(x, z), y = ground(x, z); picnicTable(new DetailFrame(b.trim, e, n, y, yaw)); around(x, z, 0.85, 0.8); }
  for (const rack of RACKS) { const [[x, z], [dx, dz], n] = rack, p = place(x, z, dx, dz); bikeRack(new DetailFrame(b.trim, p.e, p.n, p.y + 0.06, p.yaw), n, Math.abs(Math.round(x)), 0.2); obstacles.push({ footprint: ring(...rackRing(rack)), maxY: p.y + 1 }); }
  for (const [x, z] of PARASOLS) {
    const [e, n] = site(x, z), y = ground(x, z); addPrism(b.trim, e, n, y, y + 2.35, 0.035, 0.035, 6, STEEL, false); addPrism(b.trim, e, n, y + 0.7, y + 0.76, 0.5, 0.5, 12, WHITE); addPrism(b.trim, e, n, y, y + 0.06, 0.3, 0.3, 8, DARK);
    addPrism(b.siding, e, n, y + 2.1, y + 2.55, 1.3, 0.06, 8, CLOTH, true); addPrism(b.siding, e, n, y + 2.02, y + 2.1, 1.3, 1.3, 8, CLOTH, false);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + chance(x, z, 3), [p, q] = [e + Math.cos(a) * 0.85, n + Math.sin(a) * 0.85]; addPrism(b.trim, p, q, y + 0.4, y + 0.46, 0.21, 0.21, 8, STEEL); addPrism(b.trim, p, q, y, y + 0.4, 0.05, 0.05, 5, STEEL, false); }
    around(x, z, 0.5, 0.8);
  }
  // Four white tanks on a slab
  for (const [x, z] of TANKS) { const [e, n] = site(x, z), y = ground(x, z); addPrism(b.panel, e, n, y - 0.1, y + 2.2, 0.72, 0.72, 14, WHITE); addPrism(b.panel, e, n, y + 2.2, y + 2.5, 0.72, 0.25, 14, WHITE); around(x, z, 0.6, 2.5); }
  for (const [x, z, w, d, h, tone] of BOXES) { block(rect(x, z, w + 0.25, d + 0.25), 0.12, CONCRETE, false); block(rect(x, z, w, d), h, tone === "white" ? WHITE : tone === "blue" ? BLUE : GREEN); }
  for (const [x, z, w, d, h] of HATCHES) { block(rect(x, z, w, d), h, CONCRETE, h > 0.1); if (h > 0.1) block(rect(x, z, w - 0.12, d - 0.12), h + 0.03, HATCH, false); }
  // Chillers behind a fence of upright slats
  // Its top edge runs straight over the gentle slope of the yard, and the slats reach down to the ground
  const posts = straightTops([...PLANT_YARD, PLANT_YARD[0]], 2.4, ground);
  posts.slice(1).forEach((q, i) => {
    const p = posts[i], l = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.round(l / 0.3)), at = (t: number): Vec2 => [p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t], half = 0.1 / l;
    for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, top = p.top + (q.top - p.top) * t; wall(at(t - half), at(t + half), 0.03, ground(...at(t)) - 0.05, top, STEEL, false); wall(at(k / n), at((k + 1) / n), 0.045, top - 0.3, top - 0.22, STEEL, false); }
    obstacles.push({ footprint: ring(at(0), at(1), [q.x + 0.1, q.z + 0.1], [p.x + 0.1, p.z + 0.1]), maxY: Math.max(p.top, q.top) });
  });
  const [[ox, oz], [px, pz]] = ringAt("ot1", [[0, 0], [1, 0]]), [u, v] = [px - ox, pz - oz];
  for (const [x, z, w, d, h, fans = 0] of PLANT) {
    const spot = (s: number, t: number): Vec2 => [x + u * s - v * t, z + v * s + u * t], r = [spot(-w, -d), spot(w, -d), spot(w, d), spot(-w, d)]; block(r, h, fans ? WHITE : GREY);
    for (let k = 0; k < fans; k++) { const [e, n] = site(...spot((k + 0.5) / fans * 2 * w - w, 0)), y = high(r) + h; addPrism(b.panel, e, n, y - 0.02, y + 0.12, 0.38, 0.38, 10, DARK); }
  }
  for (const [[x, z], [p, q]] of ARROWS) {
    const l = Math.hypot(p - x, q - z), [u, v] = [(p - x) / l, (q - z) / l], y = ground(x, z), at = (s: number, t: number): Vec2 => [x - v * s + u * t, z + u * s + v * t];
    for (const s of [-0.4, 0.4]) wall(at(s - 0.05, -0.07), at(s + 0.05, -0.07), 0.05, y - 0.2, y + 1.75, POST);
    wall(at(-0.6, 0), at(0.6, 0), 0.03, y + 0.75, y + 1.35, ORANGE); wall(at(-0.6, 0), at(0.6, 0), 0.03, y + 1.4, y + 1.85, DARK);
    for (const s of [-0.4, 0, 0.4]) wall(at(s - 0.09, 0.03), at(s + 0.09, 0.03), 0.02, y + 0.75, y + 1.35, DARK);
    wall(at(-0.4, 0.03), at(0.4, 0.03), 0.02, y + 1.56, y + 1.69, WHITE);
  }
  // Rocks along the edge of the beds, with larger ones where the bed is wide
  const stone = (x: number, z: number, r: number, k: number) => { const [e, n] = site(x, z), y = ground(x, z) + (onSoil(x, z) ? terrain.parkingLift : 0); addPrism(b.panel, e, n, y - 0.15, y + r * 0.55, r, r * 0.86, 6, ROCKS[k % 3], false); addPrism(b.panel, e, n, y + r * 0.55, y + r * 0.85, r * 0.86, r * 0.4, 6, ROCKS[k % 3]); };
  for (const bed of ROCK_BEDS) bed.forEach((p, i) => { const q = bed[(i + 1) % bed.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (Math.max(p[1], q[1]) <= -799.9 && Math.abs(p[1] - q[1]) < 0.5 || Math.abs(p[0] + 10.6) < 0.1 && Math.abs(q[0] + 10.6) < 0.1) return; for (let s = 0.4; s < l; s += 0.95) { const x = p[0] + (q[0] - p[0]) * s / l, z = p[1] + (q[1] - p[1]) * s / l; if (!pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, 0.5) && !BOXES.some(([u, v, w, d]) => Math.abs(x - u) < w + 0.75 && Math.abs(z - v) < d + 0.75)) stone(x, z, 0.3 + chance(x, z, 2) * 0.22, i + Math.round(s)); } });
  STONE_ROW.slice(1).forEach((q, i) => { const p = STONE_ROW[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]); for (let s = 0.4; s < l; s += 0.85) { const x = p[0] + (q[0] - p[0]) * s / l, z = p[1] + (q[1] - p[1]) * s / l; stone(x, z, 0.28 + chance(x, z, 2) * 0.18, i + Math.round(s)); } });
  { const [p, q, r] = SIGN_WALL, y = high(SIGN_WALL) + terrain.parkingLift, foot = low(SIGN_WALL) - 0.3, front = p[1] + 0.2; wall(p, q, 0.2, foot, y + 1.1, CONCRETE); wall(q, r, 0.2, foot, y + 1.5, RUST); wall([p[0] + 1.1, front], [q[0], front], 0.03, foot, y + 0.75, RUST); for (const x of BOARDS) wall([x - 0.8, front + 0.1], [x + 0.8, front + 0.1], 0.1, y + 0.75, y + 3.9, WHITE); }
  // Stone at the entrance to the lot of OpenText. It carries no letters
  { const [x, z] = MONUMENT; block(rect(x, z, 0.28, 1.6), 1.35, color(0xb9b2a4)); block(rect(x, z, 0.4, 1.8), 0.25, CONCRETE, false); for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; stone(x + Math.cos(a) * 1.5, z + Math.sin(a) * 2.7, 0.32, k); } }
  return obstacles;
}
