import type { Vec2, WorldData } from "@wc/shared";
import { site } from "../a05Site";
import { at, SHED } from "../a19Plans";
import { BOARDS, COURT_SHIFTS, FIELD, onCourt, onField } from "../a19Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { bar } from "./a01Millar";
import { addPrism, color } from "./a05Shell";
import { makeGroundsCtx } from "./aCoreShared";
import { addFlatCap, addRingWalls, addRoofCoping, ensureCCW, type EastBuckets } from "./eastShared";

// Playing courts, shed and the yards at the ends of the drives (A19), as Street View shows them. Places are in plot metres
// or in the axes of Ron Eydt Village.

const STEEL = color(0x9aa3a8), IRON = color(0x33373b), BRICK = color(0x8f5546), GLASS = color(0x8d9698), SLAB = color(0xe2e0da), BOARD = color(0xeceae4), KICK = color(0xd9b23a), CONCRETE = color(0xb1aca1);
const BIN = color(0x26292b), LID = color(0x3a3e41), BLUE = color(0x2c5a9c), RED = color(0xb3322c);
/** Dumpsters: place and way of their long side in the axes of Ron Eydt Village. They stand along the outer kerb of a yard. */
export const DUMPSTERS: [u: number, v: number, du: number, dv: number][] = [
  [-53.3, 71.6, 0, 1], [-53.4, 74.2, 0, 1], [-53.3, 76.8, 0, 1], [-53, 79.4, 0, 1], [-51.4, 81.9, 0.75, 0.66], [65.6, -75.6, 0.12, 1], [64.7, -78, 0.36, 0.93], [-28, -47.6, 0.91, -0.41], [-25.2, -48.9, 0.91, -0.41], [-35.4, -62.4, 0.98, -0.2],
];
/** Recycling carts on the lawn beside the north drive, and red hydrants: the same axes. */
export const CARTS: Vec2[] = [0, 1, 2, 3, 4].map(k => [65.9 + k * 0.24, -87.4 - k * 0.8]), HYDRANTS: Vec2[] = [[54.2, -84.2], [-33.4, 85.2]];
/** Middle of the hoops' posts, in plot metres. */
export const HOOPS: Vec2[] = COURT_SHIFTS.flatMap(w => [-1, 1].map(k => onField(k * (FIELD.long / 2 + 0.75), w)));
/** Lamps over the courts, just outside the surface. */
export const FLOODS: Vec2[] = [[-14.2, -7.05], [-14.2, 7.05], [14.2, -7.05], [14.2, 7.05]].map(([a, w]) => onField(a, w));

export function buildA19Yards(b: EastBuckets, world: WorldData, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const { obstacles, ground, ring, strip } = makeGroundsCtx(b, pavement, terrain, onCourt, CONCRETE);
  const v3 = ([x, z]: Vec2, y: number): [number, number, number] => { const [e, n] = site(x, z); return [e, y, -n]; };
  const tube = (p: Vec2, h0: number, q: Vec2, h1: number, r: number, col = STEEL) => bar(b, v3(p, h0), v3(q, h1), r, col);
  const around = ([x, z]: Vec2, r: number, h: number) => obstacles.push({ footprint: ring([x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]), maxY: ground(x, z) + h });
  const block = (r: Vec2[], y0: number, y1: number, col: typeof BIN, acc = b.panel) => { addRingWalls(acc, r, y0, y1, col); addFlatCap(acc, r, y1, col); };

  // Two hoops for each of the three courts
  COURT_SHIFTS.forEach((w, i) => [-1, 1].forEach((k, j) => {
    const post = HOOPS[i * 2 + j], arm = onField(k * (FIELD.long / 2 - 0.95), w), hoop = onField(k * (FIELD.long / 2 - 1.45), w), g = ground(...post);
    tube(post, g - 0.3, post, g + 3.3, 0.08, IRON); tube(post, g + 3.25, arm, g + 3.45, 0.05, IRON); tube(post, g + 2.6, arm, g + 3.2, 0.04, IRON); around(post, 0.12, 3.3);
    block(strip(onField(k * (FIELD.long / 2 - 1), w - 0.9), onField(k * (FIELD.long / 2 - 1), w + 0.9), 0.03), g + 2.9, g + 3.95, SLAB);
    for (let n = 0; n < 10; n++) { const p = (t: number): Vec2 => [hoop[0] + 0.23 * Math.cos(t * Math.PI / 5), hoop[1] + 0.23 * Math.sin(t * Math.PI / 5)]; tube(p(n), g + 3.05, p(n + 1), g + 3.05, 0.02, color(0xd8622a)); }
  }));
  // White boards round both ends of the surface, with a wire fence on top of them
  for (const line of BOARDS) {
    const g = ground(...line[0]); let walked = 0;
    line.slice(1).forEach((q, i) => {
      const p = line[i], long = Math.hypot(q[0] - p[0], q[1] - p[1]); block(strip(p, q, 0.05), g - 0.2, g + 1.15, BOARD); block(strip(p, q, 0.065), g, g + 0.2, KICK);
      obstacles.push({ footprint: strip(p, q, 0.1), maxY: g + 3.4 });
      for (const h of [1.7, 2.25, 2.8, 3.35]) tube(p, g + h, q, g + h, h > 3 ? 0.03 : 0.012, STEEL);
      const posts = Math.max(1, Math.round(long / 2.4)); if (long > 1.5 || (walked += long) > 1.4) { walked = 0; for (let n = 1; n <= posts; n++) { const s = n / posts, r: Vec2 = [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]; tube(r, g, r, g + 3.4, 0.04, STEEL); } }
    });
    tube(line[0], g, line[0], g + 3.4, 0.05, STEEL);
  }
  for (const p of FLOODS) { const g = ground(...p), [x, z] = p, to = onField(0, 0), l = Math.hypot(to[0] - x, to[1] - z), head: Vec2 = [x + (to[0] - x) / l * 0.5, z + (to[1] - z) / l * 0.5]; tube(p, g - 0.3, p, g + 8.4, 0.09, IRON); tube(p, g + 8.3, head, g + 8.4, 0.05, IRON); block(strip(p, head, 0.3), g + 8.3, g + 8.5, IRON); around(p, 0.12, 8); }

  // The shed: brick with a grey glazed band, a double door towards Rev Road and a roller door at the trail
  const shed = world.buildings.find(o => o.id === SHED);
  if (shed) {
    const base = ensureCCW(shed.footprint), levels = base.map(p => terrain.heightAt(...p) + terrain.parkingLift), low = Math.min(...levels), high = Math.max(...levels), top = high + 3.3;
    addRingWalls(b.brick, base, low - 0.6, high + 2.35, BRICK); addRingWalls(b.glass, base, high + 2.35, top - 0.2, GLASS); addRingWalls(b.trim, base, top - 0.25, top, IRON); addFlatCap(b.roof, base, top, color(0x5b5754)); addRoofCoping(b.trim, base, top, 0.12, 0.3, IRON);
    for (const [e, n, half, tall] of [[-782.69, -64.14, 0.85, 2], [-778.38, -66.07, 1.35, 2.2]] as const) {
      const middle = ([p, q]: [Vec2, Vec2]) => Math.hypot((p[0] + q[0]) / 2 - e, (p[1] + q[1]) / 2 - n), [p, q] = base.map((p, i): [Vec2, Vec2] => [p, base[(i + 1) % base.length]]).sort((a, c) => middle(a) - middle(c))[0];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]), out: Vec2 = [(q[1] - p[1]) / len, (p[0] - q[0]) / len], mid: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], y = terrain.heightAt(mid[0] + out[0] * 0.5, mid[1] + out[1] * 0.5) + terrain.parkingLift, u = (q[0] - p[0]) / len, v = (q[1] - p[1]) / len;
      const pane = (a: number, d: number, y0: number, y1: number, o: number, col = IRON) => { const g = (t: number, h: number): [number, number, number] => [mid[0] + u * t + out[0] * o, h, -(mid[1] + v * t + out[1] * o)]; b.trim.quad(g(a, y0), g(d, y0), g(d, y1), g(a, y1), col); };
      pane(-half - 0.08, half + 0.08, y, y + tall + 0.08, 0.03, STEEL);
      if (half < 1) for (const k of [-1, 1]) pane(Math.min(0.02 * k, half * k), Math.max(0.02 * k, half * k), y + 0.03, y + tall, 0.05, color(0x4a5055));
      else for (let k = 0; k < 5; k++) pane(-half, half, y + 0.03 + tall / 5 * k, y + tall / 5 * (k + 1) - 0.02, 0.05, color(0xd6d3c9));
    }
  }

  // Black dumpsters with sloping lids along the kerbs
  for (const [u, v, du, dv] of DUMPSTERS) {
    const l = Math.hypot(du, dv), p = at("rev", u - du / l * 0.95, v - dv / l * 0.95), q = at("rev", u + du / l * 0.95, v + dv / l * 0.95), g = ground(...at("rev", u, v)), body = strip(p, q, 0.72);
    block(body, g + 0.08, g + 1.2, BIN); block(strip(p, q, 0.55), g + 1.2, g + 1.36, LID); block(strip(p, q, 0.8), g + 0.72, g + 0.86, LID); obstacles.push({ footprint: body, maxY: g + 1.36 });
    for (const w of [p, q]) block(strip(w, [w[0] + 0.01, w[1] + 0.12], 0.6), g, g + 0.09, IRON);
  }
  for (const c of CARTS) { const [x, z] = at("rev", ...c), g = ground(x, z), r = ring([x - 0.3, z - 0.32], [x + 0.3, z - 0.32], [x + 0.3, z + 0.32], [x - 0.3, z + 0.32]); block(r, g, g + 1, BLUE); block(ring([x - 0.34, z - 0.36], [x + 0.34, z - 0.36], [x + 0.34, z + 0.36], [x - 0.34, z + 0.36]), g + 1, g + 1.08, color(0x244b83)); around([x, z], 0.34, 1.1); }
  for (const h of HYDRANTS) { const p = at("rev", ...h), [e, n] = site(...p), g = ground(...p); addPrism(b.trim, e, n, g - 0.1, g + 0.62, 0.13, 0.12, 10, RED); addPrism(b.trim, e, n, g + 0.62, g + 0.8, 0.16, 0.05, 10, RED); tube([p[0] - 0.24, p[1]], g + 0.45, [p[0] + 0.24, p[1]], g + 0.45, 0.06, RED); around(p, 0.18, 0.8); }
  // Concrete wall that holds the lawn beside the loading yard, lower towards its end
  const [a, z] = [[-18.8, -50.85], [-26.4, -47.5]] as Vec2[], steps = 6;
  for (let k = 0; k < steps; k++) { const on = (t: number): Vec2 => at("rev", a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t), p = on(k / steps), q = on((k + 1) / steps), g = ground(...on((k + 0.5) / steps)), r = strip(p, q, 0.15), top = g + 1.5 - 1.1 * Math.max(0, k - 2) / 3; block(r, g - 0.8, top, CONCRETE); obstacles.push({ footprint: r, maxY: top }); }
  return obstacles;
}
