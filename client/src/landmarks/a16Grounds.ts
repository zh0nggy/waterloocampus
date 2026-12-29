import type { Vec2 } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { a16Flights, onCourt, THROAT_BEDS } from "../a16Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { bar } from "./a01Millar";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addPrism, color } from "./a05Shell";
import { addFlatCap, addLamppost, addRingWalls, type EastBuckets } from "./eastShared";
import { DetailFrame } from "./ringRoadDetails";
import { bench, bikeRack, bin } from "./ringRoadFurniture";

// Beds, lamps, seats, racks and fences between Columbia Street and Davis
// Centre (A16), in plot metres along the campus grid.

const CART = color(0x2c62b4), STEEL = color(0x9aa3a8), IRON = color(0x33373b), CONCRETE = color(0xc6c0b3), STONE = color(0xb9a98c), BRICK = color(0xa4533c), MULCH = color(0x7a4b33), MESH = color(0x8a9193), GREEN = color(0x3f8a3a), LEAVES = [0xb8412f, 0xd9a53a, 0x5d7d35, 0xc96a35, 0x7b2f35].map(color), HEDGE = [0x4d7038, 0x587a3e].map(color), PETALS = [0xc7b8dc, 0xe6d38a, 0xdfe2ea].map(color);

/** Flower beds beside and between the lanes of the gate, as strips from north to south. */
export const GATE_BEDS: [number, number, number, number][] = [[-5.8, -428, -2.4, -407], [-5.4, -399, -2.6, -388], [31, -428, 34.4, -407], [31.2, -399, 34, -388], [12.6, -435, 17, -418], [12.8, -411, 16.8, -389]];
export const isBedA16 = (e: number, n: number): boolean => { const [x, z] = toSite(e, n); return GATE_BEDS.some(([a, b, c, d]) => x > a - 0.3 && x < c + 0.3 && z > b - 0.3 && z < d + 0.3); };

/** Low kerbed islands in the middle of three ways into the lots. */
export const ISLANDS: [number, number][] = [[-85.9, -400], [95.1, -400], [202.5, -358.6]];

/** Lamps along the streets and walks, with the direction their arm points: [x, z, dx, dz]. */
export const LAMPS: [number, number, number, number][] = [
  [-140.5, -377.6, 0.25, 0.97], [-108, -381, 0, 1], [-62, -380.8, 0, 1], [-30, -380.4, 0, 1], [54, -380, 0, 1], [82, -380.2, 0, 1], [124, -380, 0, 1], [156, -379.8, 0, 1], [186, -379.6, 0, 1], [224, -376, -0.35, 0.94], [258.6, -357.8, -0.7, 0.7], [275, -336.8, -0.93, 0.36], [283, -300, -1, 0], [283, -264, -1, 0], [283.4, -220, -1, 0],
  [287.4, -158, -1, 0.05], [289.8, -124, -1, 0.1], [294.6, -94, -1, 0.15], [300.6, -64, -1, 0.2], [227.2, -170.2, 0, -1], [213.9, -170, 0, -1], [241, -168.7, 0, -1], [240.9, -28.3, 0, 1], [189.6, -187.4, 0, 1], [148, -187.8, 0, 1], [107.5, -188, 0, 1], [71, -187.8, 0, 1],
  [66.4, -353, 0.8, -0.55], [129.8, -270, -1, 0], [80.6, -297.6, 1, 0], [-12.6, -318.4, 1, 0], [42.4, -298, -1, 0], [14.4, -331.7, 0, -1], [34.2, -350.4, 0, -1],
];
/** Benches: [x, z, direction they face as dx, dz, length]. */
export const BENCHES: [number, number, number, number, number][] = [
  [77.6, -221.4, -1, 0, 1.8], [77.6, -216.4, -1, 0, 1.8], [77.6, -211.4, -1, 0, 1.8], [102.6, -192.2, 0, 1, 1.8], [5.7, -338.6, 0, 1, 1.8], [15, -338.6, 0, 1, 1.8], [22.1, -338.6, 0, 1, 1.8], [17.5, -332.5, -0.1, -1, 1.8], [30.5, -302.5, 0, 1, 1.4], [15.2, -364.4, 0, -1, 1.8], [4.6, -364.4, 0, -1, 1.8],
];
/** Bicycle racks: [x, z, direction as dx, dz, loops]. */
export const RACKS: [number, number, number, number, number][] = [
  [177.9, -117.6, 0.2, -1, 5], [183.1, -116.6, 0.2, -1, 5], [188.1, -115.4, 0.2, -1, 3], [184.4, -103.3, 0, 1, 7], [245.8, -113, 0, 1, 5], [250.8, -113, 0, 1, 5], [246.4, -103.4, 0, 1, 5], [251.2, -103.4, 0, 1, 4],
  [82.4, -248, 0, 1, 3], [82.4, -250.4, 0, 1, 3], [79.8, -248, 0, 1, 3], [79.8, -250.4, 0, 1, 3], [85.6, -298.8, 0, 1, 2],
];
/** Litter bins. */
export const BINS: [number, number][] = [[12.1, -332.4], [29.3, -302.5], ];
/** Black boxes with flowers along the bus lay-by, and the blue bins at the service doors of Matthews Hall. */
const BOXES: [number, number][] = [[14.1, -365.9], [5.1, -365.9], [-4.4, -365.9]], CARTS: [number, number][] = [[74, -331.3], [74.8, -331.3], [75.6, -331.3], [76.4, -331.3]];
/** Round tubs with flowers. */
export const TUBS: [number, number][] = [[167.4, -110.7], [168.1, -109.2], [170, -107.2], [171.4, -106], [262.7, -311.4]];
/** Fences round the building site: along the lane on a concrete barrier, and round its yard. */
export const SITE_FENCES: { line: Vec2[]; barrier?: true }[] = [
  { line: [[88.4, -147.4], [84.06, -159.88], [84.32, -168.76], [85.89, -176.3]] }, { line: [[85.89, -176.3], [188.29, -176.3]], barrier: true }, { line: [[188.29, -176.3], [194.9, -175.2], [194.9, -161.65], [194.6, -157.4]] },
  { line: [[97, -135.4], [97.2, -132.8], [107.998, -132.53], [113.86, -129.046], [116.68, -119.5], [118.63, -112.76], [121.98, -106.7], [145.96, -107.9], [159.89, -108.98], [165.21, -111.2], [168.2, -114.6], [168.8, -119.5], [168.8, -136.4], [172.6, -136.6]] },
];

export function buildA16Grounds(b: EastBuckets, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], ground = (x: number, z: number) => { const p = site(x, z); return terrain.heightAt(...p) + (pavement.inPathMask(...p, MASK_ALL_PATHS, 0) || onCourt(x, z) ? terrain.parkingLift : 0); };
  const ring = (...p: Vec2[]): Vec2[] => p.map(q => site(...q)), v3 = (x: number, y: number, z: number): [number, number, number] => { const [e, n] = site(x, z); return [e, y, -n]; };
  const strip = (p: Vec2, q: Vec2, half: number): Vec2[] => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d: Vec2 = [-(q[1] - p[1]) / l * half, (q[0] - p[0]) / l * half]; return ring([p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]); };
  const around = (x: number, z: number, r: number, h: number) => obstacles.push({ footprint: ring([x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]), maxY: ground(x, z) + h });
  const tube = (p: Vec2, h0: number, q: Vec2, h1: number, r: number, col = STEEL) => bar(b, v3(p[0], h0, p[1]), v3(q[0], h1, q[1]), r, col);

  // Rails on every stair, with a slab where its foot meets the lawn
  const own = terrain.a05Steps?.flights.slice() ?? [], first = own.findIndex(f => { const [x, z] = toSite(...f.origin); return Math.hypot(x - a16Flights[0].x, z - a16Flights[0].z) < 0.05; });
  if (first >= 0) for (const { origin: [e, n], dir: [u, v], half, top, foot, length, landing, ramp } of own.slice(first, first + a16Flights.length)) {
    const at = (s: number, side: number): Vec2 => [e + s * u - side * v, n + s * v + side * u], [cx, cz] = toSite(...at(length + 0.5, 0));
    if (!onCourt(cx, cz)) pavement.concretePads.push([at(length - 0.04, -half), at(length + 0.95, -half), at(length + 0.95, half), at(length - 0.04, half)]);
    if (top - foot < 0.3) continue;
    for (const side of [0.06 - half, half - 0.06]) { addRail(b, at(0, side), at(length, side), top, foot + 0.1, 0.95, STEEL, 1.2, 0.025); if (!ramp && landing > 1) addRail(b, at(-landing + 0.1, side), at(0, side), top, top, 0.95, STEEL, 1.2, 0.025); }
  }

  // Bark beds at the gate, laid over the slope in short lengths, with low flowers in drifts
  GATE_BEDS.forEach(([x0, z0, x1, z1], k) => {
    const n = Math.round((z1 - z0) / 1.5), half = (x1 - x0) / 2, mid = (x0 + x1) / 2, wide = (z: number) => half * Math.sqrt(Math.max(0.04, 1 - ((z - (z0 + z1) / 2) / ((z1 - z0) / 2)) ** 6)), up = (x: number, z: number) => ground(x, z) + 0.09;
    for (let i = 0; i < n; i++) { const a = z0 + (z1 - z0) * i / n, c = z0 + (z1 - z0) * (i + 1) / n, [p, q] = [wide(a), wide(c)];
      for (const s of [-1, 0]) b.foliage.quad(v3(mid + p * s, up(mid + p * s, a), a), v3(mid + q * s, up(mid + q * s, c), c), v3(mid + q * (s + 1), up(mid + q * (s + 1), c), c), v3(mid + p * (s + 1), up(mid + p * (s + 1), a), a), MULCH); }
    let i = 0; for (let z = z0 + 0.9; z < z1 - 0.6; z += 0.95) for (const s of [-0.62, 0, 0.62]) { i++; if ((i * 7 + k) % 5 === 0) continue; const x = mid + wide(z) * s + (i % 3 - 1) * 0.12, front = k === 4 && z < z0 + 4; addLeafyShrub(b, ...site(x, z), up(x, z) - 0.08, 0.42 + i % 3 * 0.05, 0.36 + i % 4 * 0.06, front ? PETALS[i % 3] : LEAVES[(Math.floor(i / 5) + k) % 5]); }
  });
  // Stone blocks along the outer edges of the rounded beds in the western lot, and small islands in three ways in
  for (const bed of THROAT_BEDS) { const x = bed[0][0] + Math.sign(bed[2][0] - bed[0][0]) * 0.65; for (let z = -405; z < -387; z += 3) { const y = ground(x, z), ringed = strip([x, z - 0.75], [x, z + 0.75], 0.3); addRingWalls(b.panel, ringed, y - 0.3, y + 0.45, STONE); addFlatCap(b.panel, ringed, y + 0.45, STONE); obstacles.push({ footprint: ringed, maxY: y + 0.45 }); } }
  for (const [x, z] of ISLANDS) { const y = Math.max(ground(x, z - 1.8), ground(x, z + 1.8)), r = site(x, z), flat = strip([x, z - 1.8], [x, z + 1.8], 0.42); addRingWalls(b.panel, flat, terrain.heightAt(...r) - 0.3, y + 0.14, CONCRETE); addFlatCap(b.panel, flat, y + 0.14, CONCRETE); }
  // Brick parapet with a pale coping along the way down between Hallman and Matthews
  for (let z = -299; z < -287.2; z += 1.95) { const a: Vec2 = [-21.1, z], c: Vec2 = [-21.1, Math.min(-287, z + 1.95)], [y0, y1] = [ground(-22, a[1]) + 1.05, ground(-22, c[1]) + 1.05];
    for (const [acc, h, d, col, half] of [[b.brick, 0, -1.6, BRICK, 0.12], [b.panel, 0.12, 0, CONCRETE, 0.17]] as const) { const p = (q: Vec2, s: number, y: number) => v3(q[0] + s * half, y, q[1]);
      acc.quad(p(a, -1, y0 + d), p(c, -1, y1 + d), p(c, -1, y1 + h), p(a, -1, y0 + h), col, 0.5, 0.4); acc.quad(p(c, 1, y1 + d), p(a, 1, y0 + d), p(a, 1, y0 + h), p(c, 1, y1 + h), col, 0.5, 0.4); acc.quad(p(a, -1, y0 + h), p(c, -1, y1 + h), p(c, 1, y1 + h), p(a, 1, y0 + h), col); }
    obstacles.push({ footprint: strip(a, c, 0.17), maxY: Math.max(y0, y1) }); }

  // Fences of the building site
  for (const { line, barrier } of SITE_FENCES) line.slice(1).forEach((q0, i) => {
    const p0 = line[i], len = Math.hypot(q0[0] - p0[0], q0[1] - p0[1]), n = Math.max(1, Math.round(len / 3)), at = (k: number): Vec2 => [p0[0] + (q0[0] - p0[0]) * k / n, p0[1] + (q0[1] - p0[1]) * k / n], foot = barrier ? 0.78 : 0.08, top = barrier ? 2.3 : 2, col = barrier ? GREEN : MESH;
    for (let k = 0; k < n; k++) {
      const p = at(k), q = at(k + 1), y0 = ground(...p), y1 = ground(...q);
      if (barrier) { const r = strip(p, q, 0.24); addRingWalls(b.panel, r, Math.min(y0, y1) - 0.3, Math.max(y0, y1) + 0.78, CONCRETE); addFlatCap(b.panel, r, Math.max(y0, y1) + 0.78, CONCRETE); }
      tube(p, y0 - 0.2, p, y0 + top + 0.05, 0.035, col); if (k === n - 1) tube(q, y1 - 0.2, q, y1 + top + 0.05, 0.035, col);
      for (const h of [foot + 0.05, top]) tube(p, y0 + h, q, y1 + h, 0.025, col); const rows = 5; for (let r = 1; r < rows; r++) { const h = foot + (top - foot) * r / rows; tube(p, y0 + h, q, y1 + h, 0.008, col); }
      for (let r = 1; r < 8; r++) { const t = r / 8, c: Vec2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], y = y0 + (y1 - y0) * t; tube(c, y + foot, c, y + top, 0.008, col); }
      obstacles.push({ footprint: strip(p, q, barrier ? 0.26 : 0.08), maxY: Math.max(y0, y1) + top });
    }
  });

  const place = (x: number, z: number, dx: number, dz: number) => { const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz); return { e, n, y: ground(x, z), yaw: Math.atan2(e1 - e, -(n1 - n)) }; };
  const box = (x: number, z: number, w: number, d: number, dx: number, dz: number, h: number) => { const l = Math.hypot(dx, dz), u = dx / l, v = dz / l; obstacles.push({ footprint: ring(...([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([p, q]): Vec2 => [x - v * p / 2 + u * q / 2, z + u * p / 2 + v * q / 2])), maxY: ground(x, z) + h }); };
  for (const [x, z, dx, dz, w] of BENCHES) { const p = place(x, z, dx, dz); bench(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), { back: true }, w); box(x, z, w, 0.55, dx, dz, 0.9); }
  for (const [x, z, dx, dz, n] of RACKS) { const p = place(x, z, dx, dz); bikeRack(new DetailFrame(b.trim, p.e, p.n, p.y + 0.06, p.yaw), n, Math.round(x), 0.2); box(x, z, n * 0.8, 1.86, dx, dz, 1); }
  for (const [x, z] of BINS) { const p = place(x, z, 0, 1); bin(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw)); around(x, z, 0.3, 1); }
  for (const [x, z] of BOXES) { const y = ground(x, z), flat = strip([x - 0.62, z], [x + 0.62, z], 0.32); addRingWalls(b.trim, flat, y - 0.2, y + 0.6, IRON); addFlatCap(b.trim, flat, y + 0.56, MULCH); for (const [i, u] of [-0.36, 0, 0.36].entries()) addLeafyShrub(b, ...site(x + u, z), y + 0.5, 0.24, 0.34, LEAVES[(i + Math.round(Math.abs(x))) % LEAVES.length]); box(x, z, 1.24, 0.64, 0, 1, 0.9); }
  for (const [x, z] of CARTS) { const y = terrain.heightAt(...site(x, z)), flat = strip([x - 0.26, z - 0.26], [x + 0.26, z + 0.26], 0.36); addRingWalls(b.panel, flat, y - 0.2, y + 1.2, CART); addFlatCap(b.panel, flat, y + 1.2, CART); }
  box(71.4, -156.7, 5.8, 8.2, 0, 1, 7.8);
  // Dark boards on the lawns of the Hallman Institute and before the south court, and cooling units on the pad of the research centre
  for (const [x, z, half, top] of [[9.2, -362.3, 1.1, 1.9], [32.2, -290.4, 0.7, 2.4]] as const) { const y = ground(x, z), flat = strip([x - half, z], [x + half, z], 0.08); addRingWalls(b.trim, flat, y - 0.2, y + top, IRON); addFlatCap(b.trim, flat, y + top, IRON); box(x, z, half * 2, 0.16, 0, 1, top); }
  for (const x of [121.6, 123.4]) { const y = ground(x, -280.4), flat = strip([x - 0.6, -280.4], [x + 0.6, -280.4], 0.6); addRingWalls(b.panel, flat, y - 0.2, y + 1.3, STEEL); addFlatCap(b.panel, flat, y + 1.3, STEEL); addPrism(b.trim, ...site(x, -280.4), y + 1.3, y + 1.36, 0.45, 0.45, 12, IRON); box(x, -280.4, 1.2, 1.2, 0, 1, 1.3); }
  for (const [x, z] of TUBS) { const [e, n] = site(x, z), y = ground(x, z); addPrism(b.panel, e, n, y - 0.3, y + 0.55, 0.42, 0.52, 14, CONCRETE); addLeafyShrub(b, e, n, y + 0.45, 0.46, 0.5, HEDGE[Math.round(x) & 1]); around(x, z, 0.45, 0.9); }
  for (const [x, z, dx, dz] of LAMPS) { const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz); addLamppost(b, e, n, ground(x, z), Math.atan2(n1 - n, e1 - e)); around(x, z, 0.2, 6); }
  // Low shrubs along the front of Mathematics 3 and beside the south court of Matthews Hall
  [...Array.from({ length: 9 }, (_, i): Vec2 => [105.2 + i * 0.66, -191.4 + i % 2 * 0.12]), [41.2, -302.2], [42.6, -301.3], [44.2, -300.2]].forEach(([x, z], i) => { if (!onCourt(x, z)) addLeafyShrub(b, ...site(x, z), ground(x, z) - 0.05, 0.55, 0.7, HEDGE[i % 2]); });
  return obstacles;
}
