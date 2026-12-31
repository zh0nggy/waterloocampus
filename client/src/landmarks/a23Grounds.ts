import type { Vec2 } from "@wc/shared";
import { site } from "../a05Site";
import { onCourt, onLot, RACKS, rackRing } from "../a23Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addPrism, color } from "./a05Shell";
import { makeGroundsCtx } from "./aCoreShared";
import { addFlatCap, addLamppost, addRingWalls, type EastBuckets } from "./eastShared";
import { chance } from "./meadowKit";
import { DetailFrame } from "./ringRoadDetails";
import { bench, bikeRack, picnicTable } from "./ringRoadFurniture";

// Lamps, seats, tanks, transformers and rock beds round the OpenText buildings and the Accelerator Centre (A23), in plot
// metres along the campus grid.

const STEEL = color(0x9aa3a8), GREEN = color(0x55694e), GREY = color(0xb3b6b4), WHITE = color(0xe3e3de), CONCRETE = color(0xc6c0b3), CLOTH = color(0xe9e5da), DARK = color(0x43484a), RED = color(0xb4402f), YELLOW = color(0xd2ab3a), ROCKS = [0xaaa294, 0x958d80, 0xbab2a3].map(color);

/** Street and lot lamps: place, and the way the arm points. */
export const LAMPS: [x: number, z: number, dx: number, dz: number][] = [
  [-332.1, -787.6, 0, 1], [-285.8, -775.6, 0, -1], [-241.7, -787.6, 0, 1], [-199.4, -775.5, 0, -1], [-151.9, -787.2, 0, 1], [-108, -774.6, 0, -1], [-62, -786.4, 0, 1], [-20.2, -773.4, 0, -1],
  [-253.5, -835.2, 0, 1], [-253.9, -818.2, 0, 1], [-207, -835.2, 0, 1], [-207.2, -818.2, 0, 1], [-351, -834.1, 1, 0], [-348.4, -850.1, 1, 0], [-351, -808, 1, 0], [-286.1, -799.8, 0, -1], [-320.4, -799.8, 0, -1],
  [-327, -979.4, 0.35, 1], [-291.6, -990.2, 0.35, 1], [-258.4, -994.6, 0.35, 1], [-227.6, -1005.2, 0.35, 1], [-201.6, -1013.8, 0.35, 1], [-247.4, -973, 0, 1], [-212.8, -979.5, 0, 1],
  [-134, -887, 0, 1], [-134, -846.4, 0, 1], [-79, -887, 0, 1], [-79, -867.5, 0, 1], [-28.6, -887, 0, 1], [-9.6, -870, -1, 0], [-130, -995.6, 0, 1], [-112, -955.4, 0, 1], [-68.5, -955.4, 0, 1], [-152, -905.05, 0, 1], [-100.6, -905.05, 0, 1],
];
export const BENCHES: [x: number, z: number, dx: number, dz: number][] = [[-275.8 - 3.6, -833.3, 1, 0], [-279.4, -870, 1, 0]];
export const TABLES: [x: number, z: number, yaw: number][] = [[-21.4, -796.6, 0.46], [-17.6, -796.8, 0.46]];
/** Round tables under parasols on the terraces by the pond. */
export const PARASOLS: Vec2[] = [[-372.4, -884], [-369, -885.6], [-371.4, -890.2], [-368.4, -890.5], [-388.2, -908.4], [-390, -905.8], [-388.3, -899.7], [-393.6, -914.7], [-394.4, -907.4], [-390.5, -902.4]];
/** Tanks in the yard behind OpenText 1, and boxes for electricity: middle, half width, half depth, height. */
export const TANKS: Vec2[] = [[-337.2, -948.6], [-334.8, -949.4], [-332.4, -950.2], [-330, -951.1]];
export const BOXES: [x: number, z: number, w: number, d: number, h: number, white?: true][] = [[-335.6, -818.4, 1.3, 1, 1.7], [-332.05, -817.7, 0.8, 1.8, 2, true], [-208.6, -792.1, 1.2, 1, 1.5], [-90.85, -791.55, 1.1, 0.9, 1.5], [-43.4, -791, 1.1, 0.9, 1.4], [-2.4, -870.4, 1.2, 1.1, 1.5], [-2.2, -818.6, 1.2, 1.1, 1.5], [-55.3, -918.6, 1.9, 1.5, 2, true], [-1.6, -944.6, 1.1, 1.1, 1.5, true]];
/** Fenced plant beside the court of OpenText 1. */
export const PLANT_YARD: Vec2[] = [[-329.2, -937.6], [-313.8, -943.6], [-311.6, -938.6], [-317.4, -920.4], [-321, -919.4]];
/** Rock beds with low shrubs, south and east of the Accelerator Centre. */
export const ROCK_BEDS: Vec2[][] = [
  [[-91.4, -800], [-13.2, -800], [-11, -802], [-9.4, -809.2], [-4.2, -809], [-2, -804], [-2.4, -798.6], [-6, -794.8], [-12, -794.4], [-20, -795.2], [-28, -792.8], [-37, -791.8], [-46, -791.8], [-50, -793.4], [-54, -796], [-58, -793.4], [-62, -791.6], [-72, -792], [-80, -791.4], [-88, -791.6], [-91, -794]],
  [[-10.6, -843.4], [-1.4, -843.4], [-1, -838], [-3, -833.6], [-5.6, -829], [-6.6, -822], [-8.4, -816], [-9.4, -810.4], [-10.6, -810.4]],
];
export const MONUMENT: Vec2 = [-200.4, -793.2];
/** Low walls to sit on in the south bed. */
const SEATS: [Vec2, Vec2][] = [[[-31.6, -797], [-24.4, -797]]];
export const HYDRANTS: Vec2[] = [[-169.8, -786.4], [-29.4, -786.2]];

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
  for (const [x, z, w, d, h, white] of BOXES) { block(rect(x, z, w + 0.25, d + 0.25), 0.12, CONCRETE, false); block(rect(x, z, w, d), h, white ? GREY : GREEN); }
  // Chillers behind a fence of upright slats
  const fence = PLANT_YARD, top = Math.max(...fence.map(p => ground(...p))) + 2.4;
  fence.forEach((p, i) => { const q = fence[(i + 1) % fence.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(l / 0.3), foot = Math.min(ground(...p), ground(...q)); for (let k = 0; k < n; k++) { const s = (k + 0.5) / n, r = 0.1 / l, a: Vec2 = [p[0] + (q[0] - p[0]) * (s - r), p[1] + (q[1] - p[1]) * (s - r)], c: Vec2 = [p[0] + (q[0] - p[0]) * (s + r), p[1] + (q[1] - p[1]) * (s + r)]; wall(a, c, 0.03, foot + 0.02, top, STEEL, false); } for (const h of [0.4, 2.1]) wall(p, q, 0.045, foot + h, foot + h + 0.08, STEEL, false); obstacles.push({ footprint: ring(p, q, [q[0] + 0.1, q[1] + 0.1], [p[0] + 0.1, p[1] + 0.1]), maxY: top }); });
  for (const [x, z] of [[-322.4, -935.4], [-319.4, -929.6]] as Vec2[]) block(rect(x, z, 2.2, 1.3), 1.9, GREY);
  // Hydrants on Frank Tompa Drive
  for (const [x, z] of HYDRANTS) { const [e, n] = site(x, z), g = ground(x, z); addPrism(b.trim, e, n, g - 0.1, g + 0.62, 0.13, 0.12, 10, YELLOW); addPrism(b.trim, e, n, g + 0.62, g + 0.8, 0.16, 0.05, 10, RED); around(x, z, 0.18, 0.8); }
  // Rocks along the edge of the beds, with larger ones where the bed is wide
  const stone = (x: number, z: number, r: number, k: number) => { const [e, n] = site(x, z), y = ground(x, z); addPrism(b.panel, e, n, y - 0.15, y + r * 0.55, r, r * 0.86, 6, ROCKS[k % 3], false); addPrism(b.panel, e, n, y + r * 0.55, y + r * 0.85, r * 0.86, r * 0.4, 6, ROCKS[k % 3]); };
  for (const bed of ROCK_BEDS) bed.forEach((p, i) => { const q = bed[(i + 1) % bed.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (Math.max(p[1], q[1]) <= -799.9 && Math.abs(p[1] - q[1]) < 0.5 || Math.abs(p[0] + 10.6) < 0.1 && Math.abs(q[0] + 10.6) < 0.1) return; for (let s = 0.4; s < l; s += 0.95) { const x = p[0] + (q[0] - p[0]) * s / l, z = p[1] + (q[1] - p[1]) * s / l; if (!pavement.inPathMask(...site(x, z), MASK_ALL_PATHS, 0.5) && !BOXES.some(([u, v, w, d]) => Math.abs(x - u) < w + 0.75 && Math.abs(z - v) < d + 0.75)) stone(x, z, 0.3 + chance(x, z, 2) * 0.22, i + Math.round(s)); } });
  for (const [p, q] of SEATS) wall(p, q, 0.3, Math.min(ground(...p), ground(...q)) - 0.3, Math.max(ground(...p), ground(...q)) + 0.45, CONCRETE);
  // Stone at the entrance to the lot of OpenText. It carries no letters
  { const [x, z] = MONUMENT; block(rect(x, z, 0.28, 1.6), 1.35, color(0xb9b2a4)); block(rect(x, z, 0.4, 1.8), 0.25, CONCRETE, false); for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; stone(x + Math.cos(a) * 1.5, z + Math.sin(a) * 2.7, 0.32, k); } }
  return obstacles;
}
