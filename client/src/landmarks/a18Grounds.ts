import type { Vec2 } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { VILLAGE } from "../a18Plans";
import { a18Flights, onCourt } from "../a18Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addRail } from "./a05Homes";
import { CAP, CONCRETE, RIM } from "./a18Kit";
import { makeGroundsCtx } from "./aCoreShared";
import { addTree, type EastBuckets } from "./eastShared";
import { DetailFrame } from "./ringRoadDetails";
import { bench, bikeRack, bin } from "./ringRoadFurniture";

// Rails, seats, racks and bins of Village 1 and Federation Hall (A18), in plot metres.

const V = VILLAGE, UP = V + 1.92, MID = V + 0.71, WEST = V + 1.95, HIGH = V + 3.3;
/** Rails round the landings of the stairs: both ends and the level they stand on. */
const RAILS: [Vec2, Vec2, number][] = [
  [[-403.68, -242.1], [-402.45, -242.1], UP], [[-396.05, -242.1], [-383.16, -242.1], UP], [[-403.68, -242.1], [-403.68, -235.84], UP], [[-383.16, -242.1], [-383.16, -235.84], UP], [[-403.68, -235.84], [-389.6, -235.84], UP],
  [[-389.51, -230.46], [-389.51, -223.55], MID], [[-376.78, -230.46], [-376.78, -223.55], MID], [[-383.25, -230.46], [-376.78, -230.46], MID], [[-389.51, -223.55], [-382.5, -223.55], MID],
  [[-451, -262.36], [-451, -260.04], WEST], [[-451, -260.04], [-449, -260.04], WEST], [[-446.6, -260.04], [-444.28, -260.04], HIGH], [[-368.22, -299.24], [-365.45, -299.24], HIGH],
];
/** Benches: [x, z, direction they face as dx, dz, length]. */
export const BENCHES: [number, number, number, number, number][] = [[-407.1, -208.9, 0, -1, 1.8], [-303.4, -207.6, 0.25, 0.95, 1.8], [-212.8, -343.2, 0.8, 0.5, 1.8], [-353.5, -301, -1, 0, 1.8], [-353.5, -295.6, -1, 0, 1.8]];
/** Bicycle racks: [x, z, direction as dx, dz, loops]. */
export const RACKS: [number, number, number, number, number][] = [[-455.2, -267.6, 1, 0, 4], [-455.2, -262, 1, 0, 4], [-411.3, -237.9, 0, 1, 5]];
export const BINS: [number, number][] = [[-487.8, -275.4], [-487.8, -269.9], [-522.6, -295.2], [-353.5, -298.3]];

export function buildA18Grounds(b: EastBuckets, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const { obstacles, ground, ring } = makeGroundsCtx(b, pavement, terrain, onCourt, CONCRETE);
  // Rails on every stair, with a slab where its foot meets the lawn
  const all = terrain.a05Steps?.flights ?? [], stairs = a18Flights.filter(f => f.run);
  for (const s of stairs) {
    const [sx, sz] = [s.x, s.z], flight = all.find(f => { const [x, z] = toSite(...f.origin); return Math.hypot(x - sx, z - sz) < 0.05 && Math.abs(f.top - s.top) < 0.05; }); if (!flight) continue;
    const { origin: [e, n], dir: [u, v], half, top, foot, length, landing } = flight, at = (k: number, side: number): Vec2 => [e + k * u - side * v, n + k * v + side * u], end = toSite(...at(length + 0.5, 0));
    if (!onCourt(...end) && !a18Flights.some(f => !f.run && end[0] > f.x - f.width / 2 && end[0] < f.x + f.width / 2 && end[1] > f.z - f.landing && end[1] < f.z)) pavement.concretePads.push([at(length - 0.04, -half), at(length + 0.95, -half), at(length + 0.95, half), at(length - 0.04, half)]);
    if (top - foot < 0.3) continue;
    const col = s.x > -400 && s.x < -375 && s.z > -240 ? CAP : RIM, wide = half > 2.5 ? [0.06 - half, 0, half - 0.06] : [0.06 - half, half - 0.06], joined = [[-446.6, -261.17], [-450.01, -262.36], [-365.45, -298.07], [-412.66, -246.47]].some(([x, z]) => Math.hypot(x - s.x, z - s.z) < 0.1);
    for (const side of wide) { addRail(b, at(0, side), at(length, side), top, foot + 0.05, 0.95, col, 1.2, 0.025); if (landing > 1.05 && side && !joined) addRail(b, at(-landing + 0.1, side), at(0, side), top, top, 0.95, col, 1.2, 0.025); }
  }
  for (const [p, q, y] of RAILS) { addRail(b, site(...p), site(...q), y, y, 0.95, y > MID && p[0] < -400 && y !== UP ? RIM : CAP, 1.4, 0.025); const l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (q[0] - p[0]) / l * 0.05, v = (q[1] - p[1]) / l * 0.05; obstacles.push({ footprint: ring([p[0] - v, p[1] + u], [q[0] - v, q[1] + u], [q[0] + v, q[1] - u], [p[0] + v, p[1] - u]), maxY: y + 0.95 }); }

  const place = (x: number, z: number, dx: number, dz: number) => { const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz); return { e, n, y: ground(x, z), yaw: Math.atan2(e1 - e, -(n1 - n)) }; };
  const stop = (x: number, z: number, w: number, d: number, dx: number, dz: number, h: number) => { const l = Math.hypot(dx, dz), u = dx / l, v = dz / l; obstacles.push({ footprint: ring(...([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([p, q]): Vec2 => [x - v * p / 2 + u * q / 2, z + u * p / 2 + v * q / 2])), maxY: ground(x, z) + h }); };
  for (const [x, z, dx, dz, w] of BENCHES) { const p = place(x, z, dx, dz); bench(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), { back: true }, w); stop(x, z, w, 0.55, dx, dz, 0.9); }
  for (const [x, z, dx, dz, n] of RACKS) { const p = place(x, z, dx, dz); bikeRack(new DetailFrame(b.trim, p.e, p.n, p.y + 0.06, p.yaw), n, Math.round(x), 0.2); stop(x, z, n * 0.8, 1.86, dx, dz, 1); }
  for (const [x, z] of BINS) { const p = place(x, z, 0, 1); bin(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw)); stop(x, z, 0.6, 0.6, 0, 1, 1); }
  // Wheel stops at the island of West Culdesac
  for (const [head, way] of [[-271.43, -1], [-268.31, 1]]) for (let i = 0; i < 6; i++) { const p = place(i === 5 ? -501.96 : -517.423 + i * 3.036, head + way * 0.61, 0, 1); new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw).box(0, 0.06, 0, 1.86, 0.2, 0.19, RIM); }
  // Trees on the island before the University Club
  [[-188.4, -289.4], [-184.6, -290.8], [-181.4, -289.2], [-158.6, -291.6]].forEach(([x, z], i) => { const [e, n] = site(x, z); addTree(b, e, n, ground(x, z), "broad", 6.8 + i % 2 * 1.2, i * 41 + 7); stop(x, z, 0.36, 0.36, 0, 1, 3); });
  obstacles.push({ footprint: ring([-447.15, -268.75], [-446.6, -268.75], [-446.6, -267.35], [-447.15, -267.35]), maxY: V + 1.8 });
  return obstacles;
}
