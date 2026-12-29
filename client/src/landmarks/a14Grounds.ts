import type { Vec2 } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { A14_DATUM } from "../a14Plans";
import { a14Flights, besideSteps, BUILDING_WALLS, DOCK, KERB_WALL, onCourt, PATIO, PATIO_WALLS, POOLS, POOL_WATER, QUAD_STEPS, RETAINING, STAIR_SLOPES, STEP_BAND } from "../a14Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { bar } from "./a01Millar";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addPrism, color } from "./a05Shell";
import { addFlatCap, addLamppost, addRingWalls, type EastBuckets } from "./eastShared";
import { DetailFrame } from "./ringRoadDetails";
import { bench, bikeRack } from "./ringRoadFurniture";

// Stairs, walls, pools, beds and furniture round Engineering 2 (A14), in plot
// metres along the campus grid.

const STOCK = color(0x8c3f33), STEEL = color(0x9aa3a8), IRON = color(0x3a3f43), CONCRETE = color(0xc6c0b3), BRICK = color(0xeac393), WATER = color(0x3f9ea3), BUFF = color(0xe0b88a), STONE = color(0xb3aea2), CEDAR = color(0x9c7a5a), PALE = color(0xd2ccc0), ORANGE = color(0xb8573a), BOARDS = color(0x7d7368), GOLD = color(0xd9a02e), YELLOW = color(0xe6b52c), CREAM = color(0xe4dac6), BLUE = color(0x2f5f9e), TREAD = color(0xae967d), RISER = color(0x3b3d43), NOSING = color(0xc9b797), LEAVES = [0x4d7a3c, 0x5f8641, 0x7a8a4e, 0x43693a].map(color);

/** Places with planting of their own, kept clear of lawn grass. */
export const isBedA14 = (e: number, n: number): boolean => { const [x, z] = toSite(e, n); return BEDS.some(ring => inside(x, z, ring)) || x > 310 && x < 323 && z > 193 && z < 210 || x > 123 && x < 142.8 && z > 15 && z < 44; };
const BEDS: Vec2[][] = [...POOLS.map(([a, b, c, d]): Vec2[] => [[a, b], [c, b], [c, d], [a, d]])];
const inside = (x: number, z: number, ring: Vec2[]): boolean => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > z !== d > z && x < (c - a) * (z - b) / (d - b) + a) odd = !odd; } return odd; };

/** Lamps along the walks, with the direction their arm points: [x, z, dx, dz]. */
export const LAMPS: [number, number, number, number][] = [
  [186.4, 217.4, 1, 0], [200.6, 157.6, -1, 0], [222.6, 212.4, 0, 1], [246.4, 168, 1, 0], [250.4, 183, -1, 0], [249.6, 219, -1, 0], [276.6, 168.6, 1, 0], [279.7, 196, -1, 0], [292.8, 213.4, -1, 0], [294.2, 191.4, -1, 0], [325.4, 231.4, 0, -1],
  [153.2, 160.6, -1, 0], [122, 140.2, 0, -1], [101.6, 132.6, 0, 1], [109.6, 156.4, 0, 1], [105.4, 112, 1, 0], [119.4, 88.9, 0, -1], [133.2, 75.4, -1, 0], [209, 126.4, 0, -1], [240.6, 129.4, 0, -1], [193.6, 266, 0, 1], [217.4, 268.6, 0, 1], [364.4, 156.8, 0, 1], [115.5, 245.3, 0.18, 0.98], [113.2, 232.7, -0.18, -0.98],
];
/** Middle of Ring Road from the north crossing to the bend by Douglas Wright. */
const STREET: Vec2[] = [[306.5, -16.2], [318.5, 24], [320.8, 31.5], [321.9, 34.3], [332.4, 62.5], [337.8, 77], [357.8, 124.7], [363.3, 135.9], [382.5, 176.7], [385.7, 184.7], [388.4, 191.8], [390.3, 199.5], [391.1, 205.5], [391, 210.4], [390, 220.5]];
/** Benches: [x, z, direction they face as dx, dz, length]. */
export const BENCHES: [number, number, number, number, number][] = [
  [134.4, 62.6, 0.22, -0.98, 1.8], [249, 200, -1, 0, 2], [249, 206, -1, 0, 2], [234, 170.5, 0, 1, 1.9], [291.4, 199.8, -0.92, -0.39, 2.2], [271.9, 180, 1, 0, 1.9], [271.9, 196, 1, 0, 1.9], [271.9, 212, 1, 0, 1.9],
  [50, 123, 0, 1, 1.8], [112, 110, 0, 1, 1.8], [117, 114, -1, 0, 1.8], [112, 119, 0, -1, 1.8], [372, 209, -0.5, 0.86, 1.8], [376.5, 200, -1, 0, 1.8], [373, 215, -0.8, -0.6, 1.8],
];
/** Bicycle racks: [x, z, direction as dx, dz, loops]. */
export const RACKS: [number, number, number, number, number][] = [
  [279.6, 97.6, 0, -1, 4], [270.6, 233.6, 0, 1, 3], [349, 240.6, 0, 1, 4], [160, 164.6, 0, 1, 6], [166, 164.6, 0, 1, 6], [171.2, 164.6, 0, 1, 6], [175.6, 164.6, 0, 1, 4], [182.1, 158.2, 0, 1, 5], [190.2, 158.2, 0, 1, 3], [152.6, 143, -1, 0, 4], [153, 148, -1, 0, 3],
  [195.5, 39, -1, 0, 4], [195.6, 33.5, -1, 0, 5], [195.6, 28.8, -1, 0, 5], [195.8, 23.6, -1, 0, 4], [318.5, 57.4, 1, 0, 3], [265.3, -11.8, 0, -1, 3],
  [70.8, 234.8, 1, 0, 6], [70.1, 241, 1, 0, 6], [69, 247.3, 1, 0, 5], [73, 236.4, 1, 0, 5],
];

export function buildA14Grounds(b: EastBuckets, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], ground = (x: number, z: number) => { const p = site(x, z); return terrain.heightAt(...p) + (pavement.inPathMask(...p, MASK_ALL_PATHS, 0) || onCourt(x, z) ? terrain.parkingLift : 0); };
  const ring = (...p: Vec2[]): Vec2[] => p.map(q => site(...q));
  const wall = (p: Vec2, q: Vec2, half: number, y0: number, y1: number, col = CONCRETE, solid = true, acc = b.panel) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), d: Vec2 = [-(q[1] - p[1]) / len * half, (q[0] - p[0]) / len * half], r = ring([p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]);
    addRingWalls(acc, r, y0, y1, col); addFlatCap(acc, r, y1, col); if (solid) obstacles.push({ footprint: r, maxY: y1 });
  };
  /** A low wall along a line, whose top follows the ground. */
  const low = (line: Vec2[], half: number, h: number) => {
    const unit = (p: Vec2, q: Vec2): Vec2 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
    const rows = line.map((c, i) => {
      const a = unit(line[Math.max(0, i - 1)], line[Math.max(1, i)]), b2 = unit(line[Math.min(i, line.length - 2)], line[Math.min(i + 1, line.length - 1)]), m = unit([0, 0], [a[0] + b2[0], a[1] + b2[1]]), w = half / Math.max(0.5, m[0] * a[0] + m[1] * a[1]), y = ground(...c);
      return { l: site(c[0] - m[1] * w, c[1] + m[0] * w), r: site(c[0] + m[1] * w, c[1] - m[0] * w), lo: y - 0.4, hi: y + h };
    });
    /** Four corners in order round a face, turned to look away from the given point. */
    const face = (inner: Vec2, ...c: [Vec2, number][]) => {
      const v = c.map(([[e, n], y]) => [e, y, -n] as [number, number, number]), [p, q, , s] = v, u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], t = [s[0] - p[0], s[1] - p[1], s[2] - p[2]];
      const nx = u[1] * t[2] - u[2] * t[1], ny = u[2] * t[0] - u[0] * t[2], nz = u[0] * t[1] - u[1] * t[0], out = Math.abs(ny) > Math.hypot(nx, nz) ? ny : nx * (p[0] - inner[0]) + nz * (p[2] + inner[1]);
      if (out > 0) b.panel.quad(v[0], v[1], v[2], v[3], PALE); else b.panel.quad(v[3], v[2], v[1], v[0], PALE);
    };
    rows.slice(1).forEach((q, i) => {
      const p = rows[i], mid: Vec2 = [(p.l[0] + p.r[0] + q.l[0] + q.r[0]) / 4, (p.l[1] + p.r[1] + q.l[1] + q.r[1]) / 4];
      face(mid, [p.l, p.hi], [q.l, q.hi], [q.r, q.hi], [p.r, p.hi]);
      for (const s of ["l", "r"] as const) face(mid, [p[s], p.lo], [q[s], q.lo], [q[s], q.hi], [p[s], p.hi]);
      if (!i) face(mid, [p.l, p.lo], [p.r, p.lo], [p.r, p.hi], [p.l, p.hi]);
      if (i === rows.length - 2) face(mid, [q.l, q.lo], [q.r, q.lo], [q.r, q.hi], [q.l, q.hi]);
      obstacles.push({ footprint: [p.l, q.l, q.r, p.r], maxY: Math.max(p.hi, q.hi) });
    });
  };
  const block = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, col = CONCRETE, solid = true, acc = b.panel) => wall([x0, (z0 + z1) / 2], [x1, (z0 + z1) / 2], (z1 - z0) / 2, y0, y1, col, solid, acc);
  const shrub = (x: number, z: number, r: number, h: number, i: number) => addLeafyShrub(b, ...site(x, z), ground(x, z) - 0.05, r, h, LEAVES[i % 4]);
  /** Shrubs in staggered rows that fill a bed. */
  const plant = (bed: Vec2[], step: number, r: number, h: number) => {
    const xs = bed.map(p => p[0]), zs = bed.map(p => p[1]); let i = 0;
    for (let z = Math.min(...zs) + 0.7, row = 0; z < Math.max(...zs) - 0.4; z += step * 0.87, row++) for (let x = Math.min(...xs) + 0.7 + row % 2 * step / 2; x < Math.max(...xs) - 0.4; x += step) if ([[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].every(([u, v]) => inside(x + u, z + v, bed))) shrub(x, z, r, h * (0.85 + (i * 7 % 5) * 0.08), i++);
  };

  // Rails on every stair, and a slab where its foot meets the walk. The narrow stair of Douglas Wright ends on its walk
  const ON_LAWN: Vec2[] = [[272.6, 300.1]];
  const own = terrain.a05Steps?.flights.slice() ?? [], first = own.findIndex(f => { const [x, z] = toSite(...f.origin); return Math.hypot(x - a14Flights[0].x, z - a14Flights[0].z) < 0.05; });
  own.slice(first, first + a14Flights.length).forEach(({ origin: [e, n], dir: [u, v], half, top, foot, length, landing, steps, timber, ramp, asphalt, pale }, i) => {
    const at = (s: number, side: number): Vec2 => [e + s * u - side * v, n + s * v + side * u], [cx, cz] = toSite(...at(length + 0.5, 0)), wood = !!timber, col = wood ? CEDAR : pale || i >= a14Flights.length - 5 ? STEEL : IRON, post = wood ? 0.045 : 0.025;
    if (length > 0.05 && !onCourt(cx, cz) && !ON_LAWN.some(p => Math.hypot(p[0] - cx, p[1] - cz) < 1.6) && !pavement.inParking(...at(length + 0.5, 0))) pavement.concretePads.push([at(length - 0.04, -half), at(length + 0.95, -half), at(length + 0.95, half), at(length - 0.04, half)]);
    if (wood) {
      // Planks on stepped beams, open underneath, with posts under the landing and halfway down
      const yaw = Math.atan2(v, u);
      for (const { s0, s1, y } of steps) {
        const [px, pn] = at((s0 + s1) / 2, 0); b.trim.box(px, y - 0.04, -pn, s1 - s0 + 0.03, 0.08, half * 2, yaw, CEDAR);
        for (const side of [0.08 - half, half - 0.08]) { const [qx, qn] = at((s0 + s1) / 2, side); b.trim.box(qx, y - 0.22, -qn, s1 - s0 + 0.02, 0.3, 0.09, yaw, CEDAR); }
      }
      for (const s of [-landing + 0.12, -0.12, length * 0.5]) for (const side of [0.12 - half, half - 0.12]) { const [px, pn] = at(s, side), low = terrain.heightAt(px, pn) - 0.3, high = s < 0 ? top - 0.1 : (top + foot) / 2 - 0.2; if (high - low > 0.35) b.trim.box(px, (low + high) / 2, -pn, 0.14, high - low, 0.14, yaw, CEDAR); }
    }
    if (asphalt || top - foot < (ramp ? 0.3 : 0.18) || STAIR_SLOPES.includes(a14Flights[i])) return;
    const sides = [0.06 - half, half - 0.06]; if (half > 2.6) sides.push(0);
    for (const side of sides) {
      addRail(b, at(0, side), at(length, side), top, foot + 0.12, 0.95, col, 1.2, post);
      const outer = Math.abs(side) > half - 0.1; if (outer && !ramp && landing > 1 && landing < 3 && half < 1.6 && !(wood && half > 1)) addRail(b, at(-landing + 0.1, side), at(0, side), top, top, 0.95, col, 1.2, post);
    }
    // The stairs beside the lecture hall run between low sloping cheeks
    if (i < 2) for (const side of [-half - 0.12, half + 0.12]) {
      const [p, q, r, o] = [at(-0.2, side - 0.12), at(length + 0.2, side - 0.12), at(length + 0.2, side + 0.12), at(-0.2, side + 0.12)], hi = top + 0.18, lo = foot + 0.34, v3 = ([x, y]: Vec2, h: number): [number, number, number] => [x, h, -y];
      b.panel.quad(v3(p, hi), v3(q, lo), v3(r, lo), v3(o, hi), CONCRETE); b.panel.quad(v3(p, foot - 0.6), v3(q, foot - 0.6), v3(q, lo), v3(p, hi), CONCRETE); b.panel.quad(v3(r, foot - 0.6), v3(o, foot - 0.6), v3(o, hi), v3(r, lo), CONCRETE); b.panel.quad(v3(q, foot - 0.6), v3(r, foot - 0.6), v3(r, lo), v3(q, lo), CONCRETE);
    }
  });

  // Walls that hold the upper terraces, with a rail where the drop is more than a step
  for (const held of RETAINING) {
    if (BUILDING_WALLS.includes(held) || held[0][1] === 292.6) continue; // the wall at the dock of South Campus Hall is drawn in a13Grounds.ts
    const [p, q] = held, kerb = held === KERB_WALL;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), d: Vec2 = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len], gaps = a14Flights.filter(f => f.landing < 1).map(f => { const s = ((f.x - p[0]) * (q[0] - p[0]) + (f.z - p[1]) * (q[1] - p[1])) / len, off = Math.abs((f.x - p[0]) * d[0] + (f.z - p[1]) * d[1]); return off < 0.8 ? [s - f.width / 2, s + f.width / 2] : [0, 0]; }).filter(([a, c]) => c > 0 && a < len && c > a);
    let from = 0; for (const [a, c] of [...gaps.sort((x, y) => x[0] - y[0]), [len, len]]) {
      if (a - from > 0.25) { const at = (s: number): Vec2 => [p[0] + (q[0] - p[0]) * s / len, p[1] + (q[1] - p[1]) * s / len], n = kerb ? 1 : Math.max(1, Math.round((a - from) / 3));
        for (let i = 0; i < n; i++) { const g = at(from + (a - from) * i / n), h = at(from + (a - from) * (i + 1) / n), ys = [g, h].flatMap(c => [ground(c[0] + d[0] * 0.8, c[1] + d[1] * 0.8), ground(c[0] - d[0] * 0.8, c[1] - d[1] * 0.8)]), hi = Math.max(...ys), lo = Math.min(...ys); if (hi - lo < 0.25) continue;
          // The ground falls between two metre marks, so the wall is thick enough on its lower side to cover all of that
          const low = Math.max(ys[0], ys[2]) < Math.max(ys[1], ys[3]) ? 1 : -1, across = Math.abs(d[0]) > 0.5 ? 0 : 1, way = Math.sign(d[across]) * low, deep = (kerb ? 0.75 : 0) + (way > 0 ? Math.floor(g[across]) + 1.05 - g[across] : g[across] - Math.ceil(g[across]) + 1.05), move = low * (deep - 0.17) / 2, half = (deep + 0.17) / 2, [u, w] = [g, h].map((c): Vec2 => [c[0] + d[0] * move, c[1] + d[1] * move]);
          wall(u, w, half, lo - 0.4, hi + 0.12, kerb ? PALE : BRICK, true, kerb ? b.panel : b.brick); wall(u, w, half + (kerb ? 0 : 0.04), hi + 0.12, hi + 0.2, CONCRETE, false); if (kerb) { wall(g, h, 0.04, hi + 1, hi + 1.12, STEEL, false); for (const t of [0.02, 0.35, 0.68, 0.98]) { const c = at(len * t), e: Vec2 = [c[0] + (q[0] - p[0]) / len * 0.06, c[1] + (q[1] - p[1]) / len * 0.06]; wall(c, e, 0.03, hi + 0.2, hi + 1, STEEL, false); } obstacles[obstacles.length - 1].maxY = hi + 1.1; } else if (hi - lo > 0.6) { addRail(b, site(...g), site(...h), hi + 0.2, hi + 0.2, 0.95, IRON, 1.4); obstacles[obstacles.length - 1].maxY = hi + 1.1; } } }
      from = Math.max(from, c); }
  }

  // Still pools with a low stone edge
  for (const [x0, z0, x1, z1] of POOLS) {
    const rim = POOL_WATER + 0.12; for (const [a, c, d, e] of [[x0, z0, x1, z0 + 0.35], [x0, z1 - 0.35, x1, z1], [x0, z0 + 0.35, x0 + 0.35, z1 - 0.35], [x1 - 0.35, z0 + 0.35, x1, z1 - 0.35]]) block(a, c, d, e, POOL_WATER - 0.6, rim, CONCRETE);
    addFlatCap(b.trim, ring([x0 + 0.35, z0 + 0.35], [x1 - 0.35, z0 + 0.35], [x1 - 0.35, z1 - 0.35], [x0 + 0.35, z1 - 0.35]), rim - 0.07, WATER); obstacles.push({ footprint: ring([x0, z0], [x1, z0], [x1, z1], [x0, z1]), maxY: rim });
  }
  plant([[133.6, 15.8], [138.6, 15.8], [138.6, 38.4], [133.6, 38.4]], 1.4, 0.45, 0.4); plant([[123.9, 21.8], [132.9, 21.8], [132.9, 37], [123.9, 37]], 1.6, 0.5, 0.45);

  // Patio of Pollock Hall: low walls round the deck, long seats, tables and an open timber roof
  { const y = PATIO, cap = y + 0.92; for (const [a, c, d, e] of PATIO_WALLS) { obstacles.push({ footprint: ring([a, c], [d, c], [d, e], [a, e]), maxY: cap }); block(a - 0.11, c - 0.11, d + 0.11, e + 0.11, cap, cap + 0.05, STONE, false); }
    for (const [z0, z1] of [[197.2, 199.6], [200, 202.5], [203, 205.5], [205.8, 208.2]]) { block(310.45, z0, 311.05, z1, y + 0.42, y + 0.52, ORANGE); for (const z of [z0 + 0.3, z1 - 0.5]) block(310.55, z, 310.95, z + 0.2, y, y + 0.42, PALE, false); }
    for (const [x, z] of [[314.8, 195.3], [317.4, 197.3], [320.9, 195.9], [313.6, 201.2], [314, 205.3], [318.8, 207.1]]) {
      block(x - 0.7, z - 0.5, x + 0.7, z + 0.5, y + 0.68, y + 0.75, BUFF); block(x - 0.08, z - 0.08, x + 0.08, z + 0.08, y, y + 0.68, IRON, false);
      for (const w of [-1, 1]) { const c = z + w * 0.85; block(x - 0.7, c - 0.22, x + 0.7, c + 0.22, y + 0.4, y + 0.47, ORANGE, false); block(x - 0.7, c + w * 0.22 - 0.03, x + 0.7, c + w * 0.22 + 0.03, y + 0.4, y + 0.84, ORANGE, false); for (const u of [-0.5, 0.5]) block(x + u - 0.04, c - 0.04, x + u + 0.04, c + 0.04, y, y + 0.4, IRON, false); } }
    for (const [x, z] of [[312.9, 194], [318.4, 194], [312.9, 198.3], [318.4, 198.3]]) block(x - 0.08, z - 0.08, x + 0.08, z + 0.08, y, y + 2.45, ORANGE);
    for (const z of [194, 198.3]) block(312.6, z - 0.06, 318.7, z + 0.06, y + 2.3, y + 2.5, ORANGE, false);
    for (let x = 312.7; x < 318.7; x += 0.35) block(x - 0.05, 193.5, x + 0.05, 198.8, y + 2.5, y + 2.62, BUFF, false, b.siding); }
  // Low curved steps through the quad: each tread lies on the slope and has a pale nosing
  for (const line of QUAD_STEPS) {
    const at = (i: number, off: number): Vec2 => besideSteps(line, i, off);
    const ends = line.map((_, i) => [ground(...at(i, -STEP_BAND - 0.6)), ground(...at(i, STEP_BAND + 0.6))]), run = 2 * STEP_BAND / 3, v3 = (p: Vec2, h: number): [number, number, number] => { const [e, n] = site(...p); return [e, h, -n]; };
    for (let i = 1; i < line.length; i++) for (let k = 0; k < 3; k++) {
      const [a, c] = [ends[i - 1], ends[i]].map(([lo, hi]) => lo + (hi - lo) * (k + 1) / 3 + 0.015), low = [ends[i - 1], ends[i]].map(([lo, hi]) => lo + (hi - lo) * k / 3 - 0.25), x0 = -STEP_BAND + k * run, x1 = x0 + run + 0.02;
      b.panel.quad(v3(at(i - 1, x0 + 0.07), a), v3(at(i, x0 + 0.07), c), v3(at(i, x1), c), v3(at(i - 1, x1), a), TREAD);
      b.panel.quad(v3(at(i - 1, x0), a), v3(at(i, x0), c), v3(at(i, x0 + 0.07), c), v3(at(i - 1, x0 + 0.07), a), NOSING);
      b.panel.quad(v3(at(i - 1, x0), low[0]), v3(at(i, x0), low[1]), v3(at(i, x0), c), v3(at(i - 1, x0), a), RISER);
    }
  }
  // Two blue tables for table tennis on that quad, with a net across
  for (const x of [35, 38]) { const y = ground(x, 240); block(x - 0.76, 238.63, x + 0.76, 241.37, y + 0.7, y + 0.78, BLUE); block(x - 0.86, 239.97, x + 0.86, 240.03, y + 0.78, y + 0.93, STONE, false); for (const z of [239.1, 240.6]) block(x - 0.4, z, x + 0.4, z + 0.3, y - 0.1, y + 0.7, STEEL, false); }
  // Square under three yellow umbrellas, with cream chairs, a long seat wall and planters
  { for (const [x, z] of [[97, 234.2], [103.6, 233.8], [99, 239]]) {
      const [e, n] = site(x, z), y = ground(x, z); addPrism(b.trim, e, n, y - 0.2, y + 2.9, 0.05, 0.05, 8, IRON); addPrism(b.trim, e, n, y + 2.2, y + 3, 3.2, 0.03, 4, YELLOW); addPrism(b.trim, e, n, y + 2.12, y + 2.2, 3.2, 3.2, 4, YELLOW); addPrism(b.panel, e, n, y - 0.1, y + 0.12, 0.42, 0.42, 10, STONE);
      obstacles.push({ footprint: ring([x - 0.3, z - 0.3], [x + 0.3, z - 0.3], [x + 0.3, z + 0.3], [x - 0.3, z + 0.3]), maxY: y + 2 });
      for (let i = 0; i < 5; i++) { const a = i * 1.2566 + x, u: Vec2 = [Math.cos(a), Math.sin(a)], c: Vec2 = [x + u[0] * 1.7, z + u[1] * 1.7], part = (off: number, deep: number, wide: number, y0: number, y1: number, side = 0) => wall([c[0] + u[0] * (off - deep) - u[1] * side, c[1] + u[1] * (off - deep) + u[0] * side], [c[0] + u[0] * (off + deep) - u[1] * side, c[1] + u[1] * (off + deep) + u[0] * side], wide, y + y0, y + y1, CREAM, false);
        part(0, 0.3, 0.28, 0.3, 0.36); part(0.33, 0.04, 0.28, 0.2, 0.98); for (const s of [-0.36, 0.36]) { part(0, 0.36, 0.06, 0.54, 0.58, s); part(-0.28, 0.04, 0.04, 0, 0.54, s); part(0.24, 0.04, 0.04, 0, 0.54, s); }
        obstacles.push({ footprint: ring([c[0] - 0.36, c[1] - 0.36], [c[0] + 0.36, c[1] - 0.36], [c[0] + 0.36, c[1] + 0.36], [c[0] - 0.36, c[1] + 0.36]), maxY: y + 0.9 }); } }
    const seat: Vec2[] = [[109.8, 229.8], [104.8, 244.2], [111.6, 247.7]]; low(seat.slice(1).flatMap((q, i): Vec2[] => Array.from({ length: 6 }, (_, k): Vec2 => [seat[i][0] + (q[0] - seat[i][0]) * k / 6, seat[i][1] + (q[1] - seat[i][1]) * k / 6])).concat([seat[2]]), 0.25, 0.4);
    for (const [bed, h] of [[[[109.6, 227.8], [113.8, 226.5], [114.5, 229.9], [113.2, 231.2], [110.2, 230]], 0.4], [[[111.3, 247.8], [113.5, 248.8], [117.4, 248.6], [117.2, 251.6], [115.6, 251.3], [111.3, 249.5]], 0.45]] as [Vec2[], number][]) { const r = ring(...bed), ys = bed.map(p => ground(...p)), top = Math.max(...ys) + h; addRingWalls(b.panel, r, Math.min(...ys) - 0.3, top, CREAM); addFlatCap(b.panel, r, top, GOLD); obstacles.push({ footprint: r, maxY: top }); } }
  // Climbing shrubs along the end wall of Physics
  for (let x = 156.9, i = 0; x < 177; x += 0.9, i++) shrub(x, 163.15, 0.5, x < 160 ? 3 : 1.1 + (i * 5 % 4) * 0.45, i);
  // Two round tubs in front of the covered way of EIT, and the two loading platforms in the lane
  for (const [x, z] of [[146.6, 57.6], [145.5, 60.4]]) { const [e, n] = site(x, z), y = ground(x, z); addPrism(b.panel, e, n, y - 0.3, y + 0.6, 0.38, 0.5, 14, CONCRETE); addLeafyShrub(b, e, n, y + 0.5, 0.45, 0.55, LEAVES[2]); obstacles.push({ footprint: ring([x - 0.4, z - 0.4], [x + 0.4, z - 0.4], [x + 0.4, z + 0.4], [x - 0.4, z + 0.4]), maxY: y + 0.9 }); }
  // The wall that holds the yard of the EIT dock above the lane, its handrail and the yellow post at its end, and the rails round the dock
  { const x = 197.88, half = 0.17, up = (z: number) => (terrain.a05Steps?.height(...site(197.5, z)) ?? ground(197.5, z)) + 0.04, v3 = (u: number, z: number, y: number): [number, number, number] => { const [e, n] = site(u, z); return [e, y, -n]; };
    const ends = [46.1, 48.4, 59.9]; ends.slice(1).forEach((z1, i) => { const z0 = ends[i], [y0, y1] = [up(z0 + 0.02), up(z1 - 0.02)], f0 = ground(199, z0) - 0.4, f1 = ground(199, z1) - 0.4, [l, r] = [x - half, x + half];
      b.panel.quad(v3(l, z1, y1), v3(r, z1, y1), v3(r, z0, y0), v3(l, z0, y0), CONCRETE); b.panel.quad(v3(r, z1, f1), v3(r, z0, f0), v3(r, z0, y0), v3(r, z1, y1), CONCRETE); b.panel.quad(v3(l, z0, f0), v3(l, z1, f1), v3(l, z1, y1), v3(l, z0, y0), CONCRETE);
      if (i) b.panel.quad(v3(l, z1, f1), v3(r, z1, f1), v3(r, z1, y1), v3(l, z1, y1), CONCRETE);
      addRail(b, site(x, z0), site(x, z1 - (i ? 0.15 : 0)), y0, y1, 1, STEEL, 1.9, 0.03); obstacles.push({ footprint: ring([l, z0], [r, z0], [r, z1], [l, z1]), maxY: Math.max(y0, y1) + 1 }); });
    const [e, n] = site(x, 60.5), g = ground(x, 60.5); addPrism(b.trim, e, n, g - 0.2, g + 1.1, 0.09, 0.09, 10, color(0xdba62f)); addPrism(b.trim, e, n, g + 1.1, g + 1.16, 0.095, 0.095, 10, IRON); obstacles.push({ footprint: ring([x - 0.1, 60.4], [x + 0.1, 60.4], [x + 0.1, 60.6], [x - 0.1, 60.6]), maxY: g + 1.1 });
    for (const [p, q] of [[[191.5, 46], [195.3, 46]], [[197, 46], [197.95, 46]], [[197.95, 46], [197.95, 42.05]], [[197.95, 42.05], [194.25, 42.05]]] as [Vec2, Vec2][]) { addRail(b, site(...p), site(...q), DOCK, DOCK, 1.05, STEEL, 1.3, 0.03); const [a, c] = [Math.min(p[0], q[0]) - 0.04, Math.max(p[0], q[0]) + 0.04], [d, f] = [Math.min(p[1], q[1]) - 0.04, Math.max(p[1], q[1]) + 0.04]; obstacles.push({ footprint: ring([a, d], [c, d], [c, f], [a, f]), maxY: DOCK + 1.05 }); } }
  // A low wall parts the lane between EIT and Engineering 3 from its north mouth
  for (const [x, z0, z1, rise] of [[204.75, -5, 11.6, 0.16]]) for (let z = z0; z < z1 - 0.1; z += 2) { const to = Math.min(z1, z + 2), y0 = ground(x, z), y1 = ground(x, to); block(x - 0.16, z, x + 0.16, to, Math.min(y0, y1) - 0.3, Math.max(y0, y1) + rise, CONCRETE, false); }
  // Steel stock along the shops: beams on skids, and pipes on a rack
  for (const [x, z0, z1] of [[205.7, 28.1, 31.8], [205.4, 46.9, 53.5], [205.6, 56.1, 59.1]]) { const y = Math.max(ground(x, z0), ground(x, z1)); for (const [o, up] of [[-0.18, 0.12], [0.18, 0.12], [0, 0.42]]) block(x + o - 0.15, z0, x + o + 0.15, z1, y + up, y + up + 0.26, STOCK, false); for (const z of [z0 + 0.5, z1 - 0.6]) block(x - 0.38, z, x + 0.38, z + 0.12, y - 0.3, y + 0.12, IRON, false); obstacles.push({ footprint: ring([x - 0.38, z0], [x + 0.38, z0], [x + 0.38, z1], [x - 0.38, z1]), maxY: y + 0.7 }); }
  { const x = 205.65, z0 = 39.5, z1 = 46.1, y = Math.max(ground(x, z0), ground(x, z1)); for (const z of [z0 + 0.4, 41.8, 43.8, z1 - 0.4]) for (const o of [-0.3, 0.3]) block(x + o - 0.04, z, x + o + 0.04, z + 0.08, y - 0.3, y + 1.15, IRON, false); for (let i = 0; i < 6; i++) block(x - 0.24, z0 + i % 3 * 0.15, x + 0.24, z1 - i % 2 * 0.2, y + 0.2 + i * 0.15, y + 0.31 + i * 0.15, i < 3 ? color(0x5b87a6) : color(0xb9c3c8), false); obstacles.push({ footprint: ring([x - 0.36, z0], [x + 0.36, z0], [x + 0.36, z1], [x - 0.36, z1]), maxY: y + 1.2 }); }
  // Lay-by of Engineering 3: its curb, three bins and a yellow rail by the doors, a rail along the walk, and the bed in the corner of the annex
  { const curb: Vec2[][] = [[[309, 35.2], [312, 35.1], [314.8, 34.85]], [[316.5, 50.3], [320.4, 50]]];
    for (const line of curb) line.slice(1).forEach((q, i) => { const p = line[i], y0 = ground(...p), y1 = ground(...q); wall(p, q, 0.09, Math.min(y0, y1) - 0.3, Math.max(y0, y1) + 0.1, CONCRETE, false); });
    [35.7, 36.55, 37.4].forEach((z, i) => { const y = ground(305.4, z); block(305, z - 0.33, 305.75, z + 0.33, y, y + 1.05, i === 1 ? color(0x2f6fb5) : IRON); });
    const y = ground(307, 36); addRail(b, site(306.2, 35.75), site(308.1, 35.75), y, y, 1.05, color(0xdba62f), 0.95, 0.05); obstacles.push({ footprint: ring([306.2, 35.65], [308.1, 35.65], [308.1, 35.85], [306.2, 35.85]), maxY: y + 1.1 });
    const p: Vec2 = [319.8, 51.7], q: Vec2 = [321.6, 56.9]; addRail(b, site(...p), site(...q), ground(...p), ground(...q), 1.05, STEEL, 1.7, 0.04); obstacles.push({ footprint: ring([p[0] - 0.05, p[1]], [p[0] + 0.05, p[1]], [q[0] + 0.05, q[1]], [q[0] - 0.05, q[1]]), maxY: ground(...p) + 1.1 });
    for (const [x, z] of [[332.5, 80], [332.8, 80.9], [333.1, 81.8]]) { const g = ground(x, z), [e, n] = site(x, z); addPrism(b.trim, e, n, g - 0.2, g + 1.05, 0.09, 0.09, 10, color(0xdba62f)); addPrism(b.trim, e, n, g, g + 0.4, 0.095, 0.095, 10, IRON); obstacles.push({ footprint: ring([x - 0.1, z - 0.1], [x + 0.1, z - 0.1], [x + 0.1, z + 0.1], [x - 0.1, z + 0.1]), maxY: g + 1.05 }); } }
  // Car park of Douglas Wright: yellow bins with ribbed lids on its east island, three large bins and a row of small ones by its south side
  { const bin = (x0: number, z0: number, x1: number, z1: number, h: number, body = IRON, lid = IRON): void => { const y = Math.max(ground(x0, z0), ground(x1, z1)); block(x0, z0, x1, z1, y - 0.3, y + h, body); block(x0 - 0.04, z0 - 0.04, x1 + 0.04, z1 + 0.04, y + h, y + h + 0.1, lid, false); };
    for (let i = 0; i < 6; i++) bin(255.2, 284.3 + i * 1.02, 256.6, 285.2 + i * 1.02, 1.15, color(0xcf9430));
    for (const x of [223.2, 225.6, 228]) bin(x, 301.4, x + 2, 302.9, 1.3, color(0x3d4245));
    for (let i = 0; i < 7; i++) bin(215.1 + i * 0.9, 301.1, 215.75 + i * 0.9, 301.75, 1, color(i < 5 ? 0x2f62a8 : 0x2f5a45)); }
  // Ring Road: a railing with slanted bars and planters along its far curb, tall lamps behind it, and bollards at the north crossing
  { const at = (s: number, off: number): Vec2 => { let past = 0; for (let i = 1; i < STREET.length; i++) { const [a, c] = [STREET[i - 1], STREET[i]], len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (s <= past + len || i === STREET.length - 1) { const u = (c[0] - a[0]) / len, v = (c[1] - a[1]) / len, t = s - past; return [a[0] + u * t + v * off, a[1] + v * t - u * off]; } past += len; } return STREET[0]; };
    const along = (z: number): number => { let past = 0; for (let i = 1; i < STREET.length; i++) { const [a, c] = [STREET[i - 1], STREET[i]], len = Math.hypot(c[0] - a[0], c[1] - a[1]); if (z <= c[1]) return past + len * (z - a[1]) / (c[1] - a[1]); past += len; } return past; };
    const tube = (p: Vec2, h0: number, q: Vec2, h1: number, r: number) => { const [e, n] = site(...p), [f, m] = site(...q); bar(b, [e, h0, -n], [f, h1, -m], r, STEEL); };
    for (const [from, to] of [[-13, 17], [76, 172], [180, 198]]) for (let s = along(from), end = along(to), i = 1; s < end - 1; i++) {
      const next = Math.min(end, s + 2.1), p = at(s, 5.1), q = at(next, 5.1), y0 = ground(...p), y1 = ground(...q);
      if (i % 6 === 0) { const c = at(s + 0.75, 5.1), [e, n] = site(...c), g = ground(...c); addPrism(b.trim, e, n, g - 0.2, g + 0.95, 0.42, 0.42, 14, color(0x59626b)); addPrism(b.trim, e, n, g + 0.95, g + 1, 0.34, 0.34, 14, color(0x6b4a36)); obstacles.push({ footprint: ring([c[0] - 0.4, c[1] - 0.4], [c[0] + 0.4, c[1] - 0.4], [c[0] + 0.4, c[1] + 0.4], [c[0] - 0.4, c[1] + 0.4]), maxY: g + 1 }); s += 1.5; continue; }
      tube(p, y0 + 1.08, q, y1 + 1.08, 0.035); tube(p, y0 + 0.16, q, y1 + 0.16, 0.025); tube(p, y0 - 0.2, p, y0 + 1.1, 0.04); tube(q, y1 - 0.2, q, y1 + 1.1, 0.04);
      const on = (t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], lift = (t: number) => y0 + (y1 - y0) * t, lean = i % 2 ? 0.3 : -0.3;
      for (const t of [0.05, 0.25, 0.45, 0.65]) { const a = lean > 0 ? t : t + 0.3; tube(on(a), lift(a) + 0.16, on(a + lean), lift(a + lean) + 1.08, 0.018); }
      const w = 0.06, d: Vec2 = [(q[1] - p[1]) / (next - s) * w, -(q[0] - p[0]) / (next - s) * w]; obstacles.push({ footprint: ring([p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]), maxY: Math.max(y0, y1) + 1.1 });
      s = next;
    }
    for (const [from, to] of [[20.5, 28], [34.6, 43.6]]) { const p = at(along(from), 4.9), q = at(along(to), 4.9); addRail(b, site(...p), site(...q), ground(...p), ground(...q), 1, STEEL, 2.4, 0.03); const w = 0.05; obstacles.push({ footprint: ring([p[0] - w, p[1]], [p[0] + w, p[1]], [q[0] + w, q[1]], [q[0] - w, q[1]]), maxY: ground(...p) + 1 }); }
    for (let s = along(46.1), i = 0; i < 9; i++, s += 22.5) { const c = at(s, 6.1), head = at(s, 3.6), [e, n] = site(...c), g = ground(...c); if (c[1] > 172 && c[1] < 181) continue; addPrism(b.trim, e, n, g - 0.2, g + 7.2, 0.1, 0.075, 10, STEEL); tube(c, g + 7.2, at(s, 5.4), g + 8.1, 0.06); tube(at(s, 5.4), g + 8.1, head, g + 8.35, 0.05); tube(at(s, 3.9), g + 8.33, at(s, 3.2), g + 8.38, 0.13); obstacles.push({ footprint: ring([c[0] - 0.12, c[1] - 0.12], [c[0] + 0.12, c[1] - 0.12], [c[0] + 0.12, c[1] + 0.12], [c[0] - 0.12, c[1] + 0.12]), maxY: g + 7 }); }
    for (const [x, z] of [[307.1, -30.2], [307.6, -28.6], [308, -26.9], [308.5, -25.1], [308.9, -23.3], [309.4, -21.4], [309.9, -19.7]]) { const [e, n] = site(x, z), g = ground(x, z); addPrism(b.trim, e, n, g - 0.2, g + 0.95, 0.09, 0.09, 10, IRON); obstacles.push({ footprint: ring([x - 0.1, z - 0.1], [x + 0.1, z - 0.1], [x + 0.1, z + 0.1], [x - 0.1, z + 0.1]), maxY: g + 0.95 }); } }
  // Low seat wall round the lawn of the Graduate House: loose blocks at its north end, then one curve
  low([[147.9, 241.7], [148.2, 243], [149, 246.3], [150.2, 248], [151.6, 249.1], [153.6, 249.85], [155.2, 249.95], [156.6, 249.6], [157.8, 248.8]], 0.17, 0.45);
  for (const [p, q] of [[[146, 238.6], [146.6, 239]], [[146.9, 239.3], [147.3, 239.9]], [[147.5, 240.3], [147.75, 241.1]]] as [Vec2, Vec2][]) low([p, q], 0.17, 0.45);
  // Barrier along the middle of the lane, up to the column of the bridge
  low([[204.6, -5.4], [204.6, -4.7]], 0.34, 0.5); low([[204.6, -4.7], [204.6, -1], [204.6, 3], [204.6, 7], [204.6, 11.4]], 0.2, 0.32);
  // Tables along the rainbow walk in the quad, and a low stack of boards on the green
  for (const [x, z] of [[78.1, 239], [77.3, 242.1], [76.2, 245.3], [74.9, 248.7], [73.9, 251.9], [82.7, 240.3], [81.7, 243.6], [80.6, 246.8], [79.6, 250], [78.6, 253.3]]) {
    const u: Vec2 = [-0.3, 0.954], v: Vec2 = [0.954, 0.3], y = ground(x, z), plank = (off: number, half: number, long: number, y0: number, y1: number, col: ReturnType<typeof color>, at = 0) => wall([x + v[0] * off + u[0] * (at - long), z + v[1] * off + u[1] * (at - long)], [x + v[0] * off + u[0] * (at + long), z + v[1] * off + u[1] * (at + long)], half, y + y0, y + y1, col, false);
    plank(0, 0.36, 1.35, 0.7, 0.78, BOARDS); for (const s of [-0.68, 0.68]) plank(s, 0.15, 1.35, 0.42, 0.49, BOARDS); for (const at of [-0.95, 0.95]) { plank(0, 0.78, 0.04, 0.32, 0.42, GOLD, at); for (const s of [-0.3, 0.3]) plank(s, 0.05, 0.05, 0, 0.7, GOLD, at); }
    obstacles.push({ footprint: ring([x + u[0] * 1.35 + v[0] * 0.8, z + u[1] * 1.35 + v[1] * 0.8], [x - u[0] * 1.35 + v[0] * 0.8, z - u[1] * 1.35 + v[1] * 0.8], [x - u[0] * 1.35 - v[0] * 0.8, z - u[1] * 1.35 - v[1] * 0.8], [x + u[0] * 1.35 - v[0] * 0.8, z + u[1] * 1.35 - v[1] * 0.8]), maxY: y + 0.8 });
  }
  for (let i = 0; i < 4; i++) { const z = 244.2 + i * 0.92, y = ground(56, z); block(54.9, z - 0.38, 57.1, z + 0.38, y - 0.1, y + 0.4, BOARDS); }

  // Seats under a timber roof at the lower doors of the library, its bins, and two dark sign posts without lettering
  { const g = ground(34.8, 197.4); for (const [x, z] of [[33.9, 194.5], [36, 194.5], [33.9, 200.2], [36, 200.2]]) block(x - 0.08, z - 0.08, x + 0.08, z + 0.08, g - 0.3, g + 2.5, CEDAR, true, b.siding); for (let z = 194.3; z < 200.6; z += 0.5) block(33.6, z, 36.2, z + 0.1, g + 2.5, g + 2.65, CEDAR, false, b.siding);
    for (let i = 0; i < 5; i++) { const x = 27.8 + i * 0.85, z = 173 + Math.min(i, 2) * 0.3, y = ground(x, z); block(x - 0.31, z - 0.33, x + 0.31, z + 0.33, y, y + 1, color(i < 3 ? 0x2f62a3 : 0x45594b)); block(x - 0.34, z - 0.36, x + 0.34, z + 0.36, y + 1, y + 1.08, IRON, false); }
    { const y = ground(29.6, 172.4); block(27.1, 172.25, 32.1, 172.45, y - 0.4, y + 1.3, PALE); }
    // A low wall holds the lawn beside the lower doors
    low([[28.9, 189.35], [33, 189.3], [33.6, 189.9], [33.85, 191], [33.85, 196], [33.85, 200], [34.4, 201.7], [36.2, 202.9]], 0.1, 0.42);
    // Shrubs under the terrace, and backless benches on concrete feet
    for (const [x0, x1, z] of [[48, 55.2, 218.5], [79.2, 86.4, 219.3]]) for (let x = x0, i = 0; x <= x1; x += 0.8, i++) shrub(x, z + (i % 2) * 0.15, 0.55, 0.85, i);
    for (const [x, z, w, d] of [[55.8, 220.8, 2.4, 0.5], [69.7, 221.8, 2.4, 0.5], [80.7, 222.45, 2.4, 0.5], [80.5, 223.6, 2.2, 0.5], [85, 223.6, 2.2, 0.5], [95.8, 194.6, 2.2, 0.5], [99.8, 194.9, 2.2, 0.5]]) { const y = ground(x, z); block(x - w / 2, z - d / 2, x + w / 2, z + d / 2, y + 0.38, y + 0.48, ORANGE); for (const s of [-0.34, 0.34]) block(x + w * s - 0.18, z - 0.19, x + w * s + 0.18, z + 0.19, y - 0.1, y + 0.38, PALE, false); }
    for (const [x, z] of [[140.2, 144.2], [56.6, 222.6]]) { const y = ground(x, z); block(x - 0.45, z - 0.09, x + 0.45, z + 0.09, y - 0.2, y + 2.1, IRON); } }

  const place = (x: number, z: number, dx: number, dz: number) => { const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz); return { e, n, y: ground(x, z), yaw: Math.atan2(e1 - e, -(n1 - n)) }; };
  const box = (x: number, z: number, w: number, d: number, dx: number, dz: number, h: number) => obstacles.push({ footprint: ring(...([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([u, v]): Vec2 => [x - dz * u / 2 + dx * v / 2, z + dx * u / 2 + dz * v / 2])), maxY: ground(x, z) + h });
  for (const [x, z, dx, dz, w] of BENCHES) { const p = place(x, z, dx, dz); bench(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), { back: true }, w); box(x, z, w, 0.55, dx, dz, 0.9); }
  for (const [x, z, dx, dz, n] of RACKS) { const p = place(x, z, dx, dz); bikeRack(new DetailFrame(b.trim, p.e, p.n, p.y + 0.06, p.yaw), n, Math.round(x), 0.2); box(x, z, n * 0.8, 1.86, dx, dz, 1); }
  for (const [x, z, dx, dz] of LAMPS) { const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz); addLamppost(b, e, n, ground(x, z), Math.atan2(n1 - n, e1 - e)); obstacles.push({ footprint: ring([x - 0.2, z - 0.2], [x + 0.2, z - 0.2], [x + 0.2, z + 0.2], [x - 0.2, z + 0.2]), maxY: ground(x, z) + 6 }); }

  // Split-rail fence on the lawn side of the Graduate House
  for (const [p, q] of [[[140.6, 226.7], [140.6, 229.3]], [[140.6, 229.3], [141.8, 237]], [[166.5, 223.7], [167.5, 231]], [[167.5, 231], [168.1, 233.7]], [[168.6, 242.4], [169.2, 246]], [[169.2, 246], [170.3, 252.5]]] as [Vec2, Vec2][]) { const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 2.4)), at = (i: number): Vec2 => [p[0] + (q[0] - p[0]) * i / n, p[1] + (q[1] - p[1]) * i / n];
    for (let i = 0; i <= n; i++) { const [x, z] = at(i), y = ground(x, z), [e, n1] = site(x, z); addPrism(b.siding, e, n1, y - 0.3, y + 1.05, 0.08, 0.08, 6, CEDAR); if (i < n) { const [u, w] = at(i + 1), y1 = ground(u, w); addRail(b, site(x, z), site(u, w), y - 0.1, y1 - 0.1, 1, CEDAR, 9, 0.05); wall([x, z], [u, w], 0.05, Math.min(y, y1) + 0.42, Math.min(y, y1) + 0.52, CEDAR, false, b.siding); obstacles.push({ footprint: ring([x - 0.06, z], [x + 0.06, z], [u + 0.06, w], [u - 0.06, w]), maxY: Math.min(y, y1) + 1 }); } } }
  return obstacles;
}
