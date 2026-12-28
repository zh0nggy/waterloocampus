import type { Vec2 } from "@wc/shared";
import { a13Flights, BEDS, BRIDGEHEAD, FOOTBRIDGES, isBedA13, LAWNS, onCourt, PAS_TERRACE, RETAINING, ROUTES, SHED, YARD_FENCE } from "../a13Site";
import { A13_DATUM as D } from "../a13Plans";
import { site, toSite } from "../a05Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addPrism, color } from "./a05Shell";
import { addDrapedCap, addDrapedStripe, addFlatCap, addLamppost, addRingWalls, type EastBuckets } from "./eastShared";
import { DetailFrame } from "./ringRoadDetails";
import { bench, bikeRack } from "./ringRoadFurniture";

// Stairs, footbridges, walls, beds and furniture of the arts, environment and
// south campus quarter (A13), in plot metres along the campus grid.

const STEEL = color(0x9aa3a8), IRON = color(0x3a3f43), CONCRETE = color(0xc6c0b3), STONE = color(0xb9ae97), PALE = color(0xd9d3c6), SOIL = color(0x6a5746), GRAVEL = color(0xb3a487), LEAVES = [0x4d7a3c, 0x5e8a45, 0x6f9650, 0x3f6b39].map(color), RED = [0x9c4a3c, 0xa8584a].map(color);

/** Lamps along the walks, with the direction their arm points: [x, z, dx, dz]. */
export const LAMPS: [number, number, number, number][] = [
  [128.2, 472.1, 0.5, -0.85], [186, 419, -0.6, -0.8], [231, 286.2, -1, 0], [116.8, 246.6, 0, 1], [120.4, 263.9, 1, 0], [121.6, 275.3, 1, 0], [8.9, 452.4, -1, 0], [18.6, 471.8, 1, 0], [31.2, 485, 1, 0], [40.6, 431.4, 0, 1],
  [20.2, 300, 1, 0], [20.2, 334, 1, 0], [-32, 283.6, 0, 1], [-56, 285.4, 0, 1], [-118.4, 361.6, 0, 1], [-27.2, 372, 1, 0], [-27.2, 404, 1, 0], [79.8, 268, 1, 0], [79.8, 302, 1, 0], [79.4, 346, 1, 0], [79.4, 374, 1, 0], [79.4, 396, 1, 0], [142.4, 337.6, -1, 0], [150.4, 361.4, 0, -1], [190.4, 331.4, -1, 0], [-86.4, 211.4, 1, 0], [-50, 217.4, 0, -1],
];
/** Benches: [x, z, direction they face as dx, dz, length]. */
export const BENCHES: [number, number, number, number, number][] = [
  [-44.4, 297.6, 0, 1, 1.8], [-47.5, 302.8, 0, -1, 1.8], [-41.4, 297.6, 0.3, 0.95, 1.8], [126, 321.4, 0, 1, 1.8], [128.8, 321.4, 0, 1, 1.8], [-31.6, 395, 0.7, 0.7, 1.8], [-36.1, 399.6, 0.6, 0.6, 1.8], [-47.1, 377.7, 1, 0, 1.8], [-42.6, 379.1, -1, 0, 1.8], [81.2, 258, 1, 0, 1.8], [-68.4, 505, 0, 1, 1.8],
];
/** Bicycle racks: [x, z, direction as dx, dz, loops]. */
export const RACKS: [number, number, number, number, number][] = [
  [-68.1, 286.8, 1, 0, 5], [-14.6, 286.5, 0, 1, 4], [-68.1, 292, 1, 0, 6], [-68.1, 297.6, 1, 0, 5], [15, 342.4, 0, 1, 8], [20.2, 330, 1, 0, 4], [73.6, 327, 0, 1, 5], [90.2, 307, -1, 0, 5], [108.2, 329, 1, 0, 4], [193, 331.6, 0, 1, 4], [-114, 296.4, 0, 1, 3],
];
/** Stones to sit on, in rows across the slope: [from, to, count, rows, the way to the next row]. */
const STONES: [Vec2, Vec2, number][] = [
  [[131.8, 345.8], [135.3, 342.4], 3], [[137, 357.3], [142.8, 351.9], 5], [[140.7, 361.1], [147, 355.1], 5], [[143.5, 364.9], [152, 356.8], 7],
];
/** Boulders: [x, z, size]. */
const BOULDERS: [number, number, number][] = [[89, 397.4, 0.8], [90.7, 396.6, 0.6], [92.3, 397.6, 0.9], [102.4, 396.4, 0.9], [104.6, 395.6, 0.7], [106.6, 396.8, 1], [121.4, 392.2, 0.6], [127.6, 396, 0.7], [-114.4, 306.4, 0.5]];
/** Round planters under the canopy of Environment 3. */
const TUBS: Vec2[] = [[-109, 296.3], [-107.9, 299], [-107.9, 307], [-111, 305.6]];

export function buildA13Grounds(b: EastBuckets, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], ring = (...p: Vec2[]): Vec2[] => p.map(q => site(...q));
  const ground = (x: number, z: number) => { const p = site(x, z); return terrain.heightAt(...p) + (pavement.inPathMask(...p, MASK_ALL_PATHS, 0) || onCourt(x, z) ? terrain.parkingLift : 0); };
  /** An upright wall between two points. */
  const wall = (p: Vec2, q: Vec2, half: number, y0: number, y1: number, col = CONCRETE, solid = true, acc = b.panel) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), d: Vec2 = [-(q[1] - p[1]) / len * half, (q[0] - p[0]) / len * half], r = ring([p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]);
    addRingWalls(acc, r, y0, y1, col); addFlatCap(acc, r, y1, col); if (solid) obstacles.push({ footprint: r, maxY: y1, ...y0 > ground(...p) + 1.8 ? { minY: y0 } : {} });
  };
  const block = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, col = CONCRETE, solid = true, acc = b.panel) => wall([x0, (z0 + z1) / 2], [x1, (z0 + z1) / 2], (z1 - z0) / 2, y0, y1, col, solid, acc);
  const shrub = (x: number, z: number, r: number, h: number, i: number, tones = LEAVES) => addLeafyShrub(b, ...site(x, z), ground(x, z) - 0.05, r, h, tones[i % tones.length]);
  const inBed = (x: number, z: number, bed: Vec2[]): boolean => { let odd = false; for (let i = 0, j = bed.length - 1; i < bed.length; j = i++) { const [a, c] = bed[i], [d, e] = bed[j]; if (c > z !== e > z && x < (d - a) * (z - c) / (e - c) + a) odd = !odd; } return odd; };

  // ---- Stairs ----
  // Rails on every stair, and a slab where its foot meets the ground
  const all = terrain.a05Steps?.flights ?? [];
  for (const spec of a13Flights) {
    const flight = all.find(f => { const [x, z] = toSite(...f.origin); return Math.hypot(x - spec.x, z - spec.z) < 0.02 && Math.abs(f.top - spec.top) < 0.01; }); if (!flight) continue;
    const { origin: [e, n], dir: [u, v], half, top, foot, length, landing } = flight, at = (s: number, side: number): Vec2 => [e + s * u - side * v, n + s * v + side * u], [cx, cz] = toSite(...at(length + 0.5, 0)), wide = half + (spec.flare ?? 0);
    if (length < 0.05) continue;
    if (!spec.ramp && !onCourt(cx, cz) && !pavement.inPathMask(...at(length + 0.5, 0), MASK_ALL_PATHS)) pavement.concretePads.push([at(length - 0.04, -wide), at(length + 0.95, -wide), at(length + 0.95, wide), at(length - 0.04, wide)]);
    if (top - foot < 0.5 && !spec.ramp) continue;
    const sides = [0.06 - half, half - 0.06]; if (half > 2) sides.push(...half > 3 ? [-half / 3, half / 3] : [0]); else if (half > 1.5 && spec.rest) sides.push(0);
    for (const side of sides) {
      const spread = Math.abs(side) > half - 0.1 ? Math.sign(side) * (spec.flare ?? 0) : 0;
      addRail(b, at(0, side), at(length, side + spread), top, foot + 0.12, 0.95, spec.pale ? STEEL : IRON, 1.2, 0.025);
      if (landing > 1 && landing < 3 && Math.abs(side) > half - 0.1 && !(spec.z === BRIDGEHEAD && side > 0)) addRail(b, at(-landing + 0.1, side), at(0, side), top, top, 0.95, spec.pale ? STEEL : IRON, 1.2, 0.025);
    }
  }

  // ---- Footbridges ----
  for (const { a, b: c, half, y0, y1 } of FOOTBRIDGES) {
    const [p, q] = [site(...a), site(...c)], len = Math.hypot(c[0] - a[0], c[1] - a[1]), lo = y0 + D, hi = y1 + D, r = ring([a[0] - half, a[1]], [a[0] + half, a[1]], [c[0] + half, c[1]], [c[0] - half, c[1]]);
    terrain.addDeck(p, q, half, lo, hi);
    const v3 = ([e, n]: Vec2, y: number): [number, number, number] => [e, y, -n], [n0, n1, f1, f0] = r;
    b.panel.quad(v3(f0, hi), v3(f1, hi), v3(n1, lo), v3(n0, lo), CONCRETE); b.panel.quad(v3(n0, lo - 0.55), v3(n1, lo - 0.55), v3(f1, hi - 0.55), v3(f0, hi - 0.55), STONE);
    b.panel.quad(v3(n0, lo - 0.55), v3(n0, lo), v3(f0, hi), v3(f0, hi - 0.55), PALE); b.panel.quad(v3(f1, hi - 0.55), v3(f1, hi), v3(n1, lo), v3(n1, lo - 0.55), PALE);
    for (const s of [-1, 1]) {
      const [g, h] = [site(a[0] + s * (half - 0.08), a[1]), site(c[0] + s * (half - 0.08), c[1])], x = a[0] + s * (half - 0.08);
      addRail(b, g, h, lo, hi, 1.08, IRON, 0.32, 0.018); addRail(b, g, h, lo - 0.3, hi - 0.3, 0.42, IRON, 40);
      for (let i = 0, k = Math.max(1, Math.round(len / 4)); i < k; i++) { const [z0, z1] = [a[1] + len * i / k, a[1] + len * (i + 1) / k]; obstacles.push({ footprint: ring([x - 0.06, z0], [x + 0.06, z0], [x + 0.06, z1], [x - 0.06, z1]), minY: Math.min(lo + (hi - lo) * i / k, lo + (hi - lo) * (i + 1) / k) - 0.5, maxY: Math.max(lo + (hi - lo) * i / k, lo + (hi - lo) * (i + 1) / k) + 1 }); }
    }
  }
  for (const [x, z] of [[-68.2, 352.4], [-63.2, 352.4]]) block(x - 0.3, z - 0.3, x + 0.3, z + 0.3, ground(x, z) - 0.5, D + 0.95, STONE);
  // The footbridge over the loading dock stands on two posts, with a rail across the end of its landing
  for (const x of [207.95, 208.95]) block(x - 0.17, 292.3, x + 0.17, 292.7, D, D + 3.6, PALE);
  { const y = 3.98 + D, x = 209.34, [z0, z1] = [BRIDGEHEAD - 0.9, BRIDGEHEAD + 0.95]; addRail(b, site(x, z0), site(x, z1), y, y, 1.08, IRON, 0.32, 0.018); obstacles.push({ footprint: ring([x - 0.06, z0], [x + 0.06, z0], [x + 0.06, z1], [x - 0.06, z1]), minY: y - 0.5, maxY: y + 1 }); }
  // Walls beside the stairs down to the lower doors of PAS
  for (const [p, q, end] of [[[-96.05, 472.25], [-92.5, 468.7], [-97.55, 473.75]], [[-91.6, 476.9], [-88, 473.3], [-93.15, 478.45]]] as [Vec2, Vec2, Vec2][]) {
    wall(p, q, 0.13, D - 2.4, D + 0.95, PALE);
    // Beside the apron the top slopes down to the end of the wall
    const k = 0.13 * Math.SQRT1_2, low = D - 0.6, a = D + 0.6, c = D + 0.95, [p0, p1, e1, e0] = ring([p[0] - k, p[1] - k], [p[0] + k, p[1] + k], [end[0] + k, end[1] + k], [end[0] - k, end[1] - k]), v3 = ([e, n]: Vec2, y: number): [number, number, number] => [e, y, -n];
    b.panel.quad(v3(e0, a), v3(e1, a), v3(p1, c), v3(p0, c), PALE); b.panel.quad(v3(e0, low), v3(e1, low), v3(e1, a), v3(e0, a), PALE);
    b.panel.quad(v3(e1, low), v3(p1, low), v3(p1, c), v3(e1, a), PALE); b.panel.quad(v3(p0, low), v3(e0, low), v3(e0, a), v3(p0, c), PALE);
    obstacles.push({ footprint: [p0, p1, e1, e0], maxY: c });
  }

  // ---- Walls that hold one level above another ----
  for (const [p, q] of RETAINING) {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), d: Vec2 = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len], count = Math.max(1, Math.round(len / 3)), at = (i: number): Vec2 => [p[0] + (q[0] - p[0]) * i / count, p[1] + (q[1] - p[1]) * i / count];
    for (let i = 0; i < count; i++) {
      const [g, h] = [at(i), at(i + 1)], ys = [g, h].flatMap(([x, z]) => [ground(x + d[0] * 1.1, z + d[1] * 1.1), ground(x - d[0] * 1.1, z - d[1] * 1.1)]), hi = Math.max(...ys), lo = Math.min(...ys); if (hi - lo < 0.3) continue;
      // The lattice changes level within a metre, so the wall is thick enough to cover that
      const low = Math.max(ys[0], ys[2]) < Math.max(ys[1], ys[3]) ? 1 : -1, across = Math.abs(d[0]) > 0.5 ? 0 : 1, way = Math.sign(d[across]) * low, deep = (way > 0 ? Math.floor(g[across]) + 1.05 - g[across] : g[across] - Math.ceil(g[across]) + 1.05), move = low * (deep - 0.2) / 2, half = (deep + 0.2) / 2, [u, w] = [g, h].map((c): Vec2 => [c[0] + d[0] * move, c[1] + d[1] * move]);
      wall(u, w, half, lo - 0.4, hi + 0.15, PALE); if (hi - lo > 1) addRail(b, site(...g), site(...h), hi + 0.15, hi + 0.15, 1, IRON, 1.3);
    }
  }
  // Rails round the terrace of PAS
  { const y = 2.4 + D, edge = (p: Vec2, q: Vec2) => { addRail(b, site(...p), site(...q), y, y, 1.05, IRON, 1.2); wall(p, q, 0.05, y, y + 0.08, CONCRETE, false); obstacles.push({ footprint: ring([p[0] - 0.06, p[1] - 0.06], [q[0] + 0.06, p[1] - 0.06], [q[0] + 0.06, q[1] + 0.06], [p[0] - 0.06, q[1] + 0.06]), minY: y - 0.4, maxY: y + 1 }); };
    const [a, , , , e] = PAS_TERRACE; edge([a[0], a[1] + 0.1], [a[2] - 0.1, a[1] + 0.1]); edge([a[2] - 0.1, a[1] + 0.1], [a[2] - 0.1, a[3]]);
    edge([e[0], e[1] + 0.1], [e[2] - 0.1, e[1] + 0.1]); edge([-29.4, 471.4], [-29.4, 481.9]); edge([-50.5, 481.9], [-32, 481.9]); }

  // ---- Beds ----
  const beds = [...BEDS, ...LAWNS];
  beds.forEach((bed, k) => {
    addDrapedCap(b.roof, bed.map(p => site(...p)), terrain, terrain.parkingLift + 0.03, SOIL, 2);
    const xs = bed.map(p => p[0]), zs = bed.map(p => p[1]), wide = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs)), step = wide > 200 ? 2.3 : 1.35; let i = 0;
    for (let z = Math.min(...zs) + 0.6, row = 0; z < Math.max(...zs); z += step * 0.87, row++) for (let x = Math.min(...xs) + 0.6 + row % 2 * step / 2; x < Math.max(...xs); x += step) {
      const p = site(x, z); if (![[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].every(([u, v]) => inBed(x + u, z + v, bed)) || pavement.inPathMask(...p, MASK_ALL_PATHS, 0.7)) continue;
      shrub(x, z, 0.45 + (i * 7 % 5) * 0.06, 0.45 + (i * 3 % 4) * 0.12, i++, k % 5 === 3 ? RED : LEAVES);
    }
  });
  // The gravel walks lie over the soil of the garden they cross
  for (const [, line, options] of ROUTES) if (options?.surface === "gravel") line.slice(1).forEach((q, i) => {
    const p = line[i], len = Math.hypot(q[0] - p[0], q[1] - p[1]), over = i < line.length - 2 ? 0.3 : 0, end: Vec2 = [q[0] + (q[0] - p[0]) / len * over, q[1] + (q[1] - p[1]) / len * over];
    addDrapedStripe(b.paint, ...site(...p), ...site(...end), (options.width ?? 1.5) / 2, terrain, terrain.parkingLift + 0.05 + i * 0.003, GRAVEL, 1.5);
  });
  // Hedge between the walk round the seats and Ring Road
  for (let i = 0, n = 15; i <= n; i++) shrub(146.2 + 14.6 * i / n, 374.7 - 14.6 * i / n, 0.55, 0.9, i, RED);

  // ---- Stones ----
  const stone = ([x, z]: Vec2, [dx, dz]: Vec2, long: number, deep: number, high: number) => { const w: Vec2 = [dx * long / 2, dz * long / 2], y = ground(x, z); wall([x - w[0], z - w[1]], [x + w[0], z + w[1]], deep / 2, y - 0.3, y + high, STONE); };
  for (const [p, q, count] of STONES) { const len = Math.hypot(q[0] - p[0], q[1] - p[1]), u: Vec2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], each = len / count; for (let i = 0; i < count; i++) stone([p[0] + u[0] * each * (i + 0.5), p[1] + u[1] * each * (i + 0.5)], u, each - 0.12, 0.55, 0.45); }
  // Two rows of stones on both sides of the crescent
  const arcs: Vec2[][] = [[[-115.6, 359.3], [-111.9, 357.2], [-107.4, 356.7], [-103.2, 358.1], [-100.3, 360.8], [-99.2, 364]], [[-113.4, 362.4], [-110, 361.1], [-106.8, 361.3], [-104.4, 362.7], [-103, 364.7]]];
  for (const arc of arcs) arc.slice(1).forEach((q, i) => { const p = arc[i], len = Math.hypot(q[0] - p[0], q[1] - p[1]), u: Vec2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], n = Math.round(len / 1.1); for (let k = 0; k < n; k++) stone([p[0] + u[0] * len * (k + 0.5) / n, p[1] + u[1] * len * (k + 0.5) / n], u, len / n - 0.08, 0.7, 0.42); });
  // A long wedge of stone on the lawn west of South Campus Hall
  { const r = ring([151.2, 339.6], [154, 339.6], [152.3, 333], [151.6, 333]), y = 0.74 + D; addRingWalls(b.panel, r, -0.6 + D, y, PALE); addFlatCap(b.panel, r, y, STONE); obstacles.push({ footprint: r, maxY: y }); }
  // Rails beside the slab west of Environment 3
  for (const [p, q] of [[[-127.4, 353.5], [-124.4, 356.6]], [[-129.2, 355.2], [-126.2, 358.3]]] as [Vec2, Vec2][]) { addRail(b, site(...p), site(...q), ground(...p), ground(...q), 1.05, IRON, 0.32, 0.018); obstacles.push({ footprint: ring([p[0] - 0.06, p[1]], [p[0], p[1] - 0.06], [q[0] + 0.06, q[1]], [q[0], q[1] + 0.06]), maxY: Math.max(ground(...p), ground(...q)) + 1 }); }
  BOULDERS.forEach(([x, z, r], i) => { const [e, n] = site(x, z), y = ground(x, z); addPrism(b.panel, e, n, y - 0.2, y + r * 0.6, r * 0.8, r * 0.45, 7, i % 2 ? STONE : color(0x8f8a80)); obstacles.push({ footprint: ring([x - r * 0.6, z - r * 0.6], [x + r * 0.6, z - r * 0.6], [x + r * 0.6, z + r * 0.6], [x - r * 0.6, z + r * 0.6]), maxY: y + r * 0.6 }); });
  for (const [x, z] of TUBS) { const [e, n] = site(x, z), y = ground(x, z); addPrism(b.panel, e, n, y - 0.2, y + 0.62, 0.42, 0.55, 14, CONCRETE); addLeafyShrub(b, e, n, y + 0.5, 0.5, 0.6, LEAVES[2]); obstacles.push({ footprint: ring([x - 0.45, z - 0.45], [x + 0.45, z - 0.45], [x + 0.45, z + 0.45], [x - 0.45, z + 0.45]), maxY: y + 1 }); }

  // Sloping glass over the way down to the tunnel west of South Campus Hall, between two concrete walls
  { const [x0, x1, x2] = [148.4, 151.8, 153.6], [low, high, deep] = [1.6 + D, 3.7 + D, D - 0.5], v3 = (x: number, y: number, z: number): [number, number, number] => { const [e, n] = site(x, z); return [e, y, -n]; };
    for (const [z, s] of [[320.6, -1], [323.7, 1]]) { const f = (p: [number, number, number][]) => s > 0 ? p : [...p].reverse(); for (const [a, c, ya, yc] of [[x0, x1, low, high], [x1, x2, high, high]]) { const [p, q, r, t] = f([v3(a, deep, z), v3(c, deep, z), v3(c, yc, z), v3(a, ya, z)]); b.panel.quad(p, q, r, t, PALE); } }
    b.panel.quad(v3(x0, deep, 320.6), v3(x0, deep, 323.7), v3(x0, low, 323.7), v3(x0, low, 320.6), PALE); b.panel.quad(v3(x0, low, 320.6), v3(x0, low, 323.7), v3(x1, high, 323.7), v3(x1, high, 320.6), PALE); b.panel.quad(v3(x1, high, 320.6), v3(x1, high, 323.7), v3(x2, high, 323.7), v3(x2, high, 320.6), PALE);
    const on = (t: number, z: number, up: number) => v3(x0 + (x1 - x0) * t, low + (high - low) * t + up, z), cell = (t0: number, t1: number, z0: number, z1: number, up: number) => [on(t0, z0, up), on(t0, z1, up), on(t1, z1, up), on(t1, z0, up)] as const;
    b.trim.quad(...cell(0.03, 0.97, 320.85, 323.45, 0.02), STEEL); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) b.glass.quad(...cell(0.06 + i * 0.3, 0.33 + i * 0.3, 320.97 + j * 0.83, 321.7 + j * 0.83, 0.05), color(0x6f8f9d));
    obstacles.push({ footprint: ring([x0, 320.6], [x2, 320.6], [x2, 323.7], [x0, 323.7]), maxY: high }); }

  // Three low panes over the basement south of Hagey Hall
  { const y = ground(62.2, 377) + 0.42; block(59.9, 370.1, 64.5, 376.1, y - 0.9, y, PALE); for (let i = 0; i < 3; i++) block(60.05, 370.3 + i * 1.95, 64.35, 372.05 + i * 1.95, y - 0.1, y + 0.03, color(0x7f9ba3), false, b.glass); }

  // The shed west of PAS under its pitched roof, inside a wire fence
  { const [a, c, d, e] = SHED, wood = color(0x6e4c3a), dark = color(0x3b2a21), felt = color(0xa08c78), base = Math.min(...SHED.map(p => ground(...p))) - 0.3, eave = base + 2.5, top = eave + 0.85, r = ring(a, c, d, e), mid = (p: Vec2, q: Vec2): Vec2 => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], v3 = ([x, z]: Vec2, y: number): [number, number, number] => { const [e0, n0] = site(x, z); return [e0, y, -n0]; };
    addRingWalls(b.siding, r, base, eave, wood); obstacles.push({ footprint: r, maxY: top });
    // The ridge runs along the longer way, with the eaves a little over the walls
    const c0 = mid(mid(a, c), mid(d, e)), out = ([x, z]: Vec2, by: number): Vec2 => [c0[0] + (x - c0[0]) * by, c0[1] + (z - c0[1]) * by], [a1, c1, d1, e1] = [a, c, d, e].map(p => out(p, 1.1)), g = mid(a1, c1), h = mid(d1, e1);
    const roof = (p: Vec2, q: Vec2, u: Vec2, v: Vec2) => { b.panel.quad(v3(p, eave - 0.08), v3(q, eave - 0.08), v3(u, top), v3(v, top), felt); b.panel.quad(v3(v, top - 0.12), v3(u, top - 0.12), v3(q, eave - 0.2), v3(p, eave - 0.2), dark); };
    roof(e1, a1, g, h); roof(c1, d1, h, g);
    for (const [p, q] of [[a, c], [d, e]] as [Vec2, Vec2][]) { const m = v3(mid(p, q), top - 0.12); b.siding.tri(v3(p, eave), v3(q, eave), m, wood); b.siding.tri(v3(q, eave), v3(p, eave), m, wood); }
  }
  YARD_FENCE.slice(1).forEach((q, i) => { const p = YARD_FENCE[i], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 3)), at = (k: number): Vec2 => [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n];
    for (let k = 0; k < n; k++) { const [g, h] = [at(k), at(k + 1)]; addRail(b, site(...g), site(...h), ground(...g), ground(...h), 1.45, IRON, 3); addRail(b, site(...g), site(...h), ground(...g), ground(...h), 0.4, IRON, 40); const l = Math.hypot(h[0] - g[0], h[1] - g[1]), u = -(h[1] - g[1]) / l * 0.05, w = (h[0] - g[0]) / l * 0.05; obstacles.push({ footprint: ring([g[0] + u, g[1] + w], [h[0] + u, h[1] + w], [h[0] - u, h[1] - w], [g[0] - u, g[1] - w]), maxY: Math.max(ground(...g), ground(...h)) + 1.45 }); } });

  // ---- Furniture ----
  const place = (x: number, z: number, dx: number, dz: number) => { const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz); return { e, n, y: ground(x, z), yaw: Math.atan2(e1 - e, -(n1 - n)) }; };
  const solid = (x: number, z: number, w: number, d: number, dx: number, dz: number, h: number) => { const l = Math.hypot(dx, dz), [p, q] = [dx / l, dz / l]; obstacles.push({ footprint: ring(...([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([u, v]): Vec2 => [x - q * u / 2 + p * v / 2, z + p * u / 2 + q * v / 2])), maxY: ground(x, z) + h }); };
  for (const [x, z, dx, dz, w] of BENCHES) { const p = place(x, z, dx, dz); bench(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), { back: true }, w); solid(x, z, w, 0.55, dx, dz, 0.9); }
  for (const [x, z, dx, dz, n] of RACKS) { const p = place(x, z, dx, dz); bikeRack(new DetailFrame(b.trim, p.e, p.n, p.y + 0.06, p.yaw), n, Math.round(x), 0.2); solid(x, z, n * 0.8, 1.86, dx, dz, 1); }
  for (const [x, z, dx, dz] of LAMPS) { const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz); if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 0.2) || isBedA13(x, z)) continue; addLamppost(b, e, n, ground(x, z), Math.atan2(n1 - n, e1 - e)); obstacles.push({ footprint: ring([x - 0.2, z - 0.2], [x + 0.2, z - 0.2], [x + 0.2, z + 0.2], [x - 0.2, z + 0.2]), maxY: ground(x, z) + 6 }); }
  return obstacles;
}
