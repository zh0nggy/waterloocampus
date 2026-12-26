import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { driveSide, front } from "../a01Access";
import { COLUMN, DECK, FRONT, garden, LOBBY, MILLAR_RAILS, millarObstacles, PIERS, RAIL_HEIGHT, TERRACE } from "../a01Millar";
import type { Obstacle } from "../collision";
import type { Terrain } from "../terrain";
import { addGlazedDoubleDoor, addWindow3D, type UWPBuckets } from "./uwp";

// Claudette Millar Hall close up: the corner entrance, the drive side with its
// bike row, and the garden behind. Front and side follow Street View (October
// 2020, panoramas -Z2X94QR6xYtKOgR2oXQ8w, 67x2uU9bECoTe5eUs0yhMw,
// maQZJ1NkJPcEvLTbbz1bGg and DxcdvPIJrab7vuVWZERGtQ). The garden follows the
// Hanzpo campus as seen on 22 December 2026. Heights here are absolute.

const color = (hex: number) => new THREE.Color(hex);
const brick = color(0x9f705f), concrete = color(0xc6c3bc), pale = color(0xd8d5cc), silver = color(0xcad0d8), panel = color(0xdfe3e8);
const frame = color(0xd9dde2), glass = color(0x91acbf), frosted = color(0x8d959b), steel = color(0x9ea4ab), dark = color(0x34383d);
const soffit = color(0xc6cbd2), seam = color(0x9aa1a9), cedar = color(0xc48850), gas = color(0xe0b93a), warm = color(0xfff1cc);
const fescue = color(0x5f7a45), plume = color(0xc4ab72), burgundy = color(0x6a3040), leaf = color(0x4d7a3c), wood = color(0x7d583c);

/** Length of the brick wall along the drive. */
const WALL = 15.77;
/** Cedar yard around the refuse containers. */
export const YARD: Vec2[] = [driveSide(-0.1, -0.1), driveSide(-0.1, 1.3), driveSide(-6.4, 0.6), driveSide(-6.4, -5)];

type Point = [number, number, number];
type Buckets = UWPBuckets;

/** Square bar between two points. */
export function bar(b: { trim: Pick<Buckets["trim"], "quad"> }, p: Point, q: Point, r: number, col: THREE.Color): void {
  const axis = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
  const side = new THREE.Vector3().crossVectors(axis, Math.abs(axis.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(side, axis);
  const at = (c: Point, i: number): Point => {
    const [x, y] = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i & 3];
    return [c[0] + (side.x * x + up.x * y) * r, c[1] + (side.y * x + up.y * y) * r, c[2] + (side.z * x + up.z * y) * r];
  };
  for (let i = 0; i < 4; i++) b.trim.quad(at(p, i + 1), at(p, i), at(q, i), at(q, i + 1), col);
}
const lift3 = ([e, n]: Vec2, y: number): Point => [e, y, -n];

/** Vertical prism over a ring, whichever way it winds. */
function block(b: Buckets, ring: Vec2[], y0: number, y1: number, col: THREE.Color, key: "trim" | "brick" | "panel" = "trim", top = col): void {
  const area = ring.reduce((sum, [e, n], i) => { const [x, y] = ring[(i + 1) % ring.length]; return sum + e * y - x * n; }, 0);
  const loop = area > 0 ? ring : [...ring].reverse();
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length], run = Math.hypot(q[0] - p[0], q[1] - p[1]);
    b[key].quad(lift3(p, y0), lift3(q, y0), lift3(q, y1), lift3(p, y1), col, run / 4, (y1 - y0) / 4);
  });
  for (let i = 1; i < loop.length - 1; i++) {
    b[key].tri(lift3(loop[0], y1), lift3(loop[i], y1), lift3(loop[i + 1], y1), top);
    b[key].tri(lift3(loop[0], y0), lift3(loop[i + 1], y0), lift3(loop[i], y0), col);
  }
}
const frontBox = (u0: number, v0: number, u1: number, v1: number): Vec2[] => [front(u0, v0), front(u1, v0), front(u1, v1), front(u0, v1)];
const gardenBox = (s0: number, d0: number, s1: number, d1: number): Vec2[] => [garden(s0, d0), garden(s1, d0), garden(s1, d1), garden(s0, d1)];
const sideBox = (s0: number, d0: number, s1: number, d1: number): Vec2[] => [driveSide(s0, d0), driveSide(s1, d0), driveSide(s1, d1), driveSide(s0, d1)];

function rails(b: Buckets): void {
  for (const { from, to, y0, y1, style } of MILLAR_RAILS) {
    const run = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const at = (t: number, h: number): Point => lift3([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t], y0 + (y1 - y0) * t + h);
    const col = style === "glass" ? steel : color(0xdadfe3), posts = Math.max(1, Math.round(run / 1.35));
    for (let i = 0; i <= posts; i++) bar(b, at(i / posts, -0.12), at(i / posts, RAIL_HEIGHT), 0.028, col);
    bar(b, at(0, RAIL_HEIGHT), at(1, RAIL_HEIGHT), 0.032, col);
    if (style === "bar") bar(b, at(0, 0.52), at(1, 0.52), 0.026, col);
    if (style === "glass") b.pane.quad(at(0.01, 0.12), at(0.99, 0.12), at(0.99, 0.92), at(0.01, 0.92), color(0xc4dcdf));
    if (style === "picket") {
      bar(b, at(0, 0.1), at(1, 0.1), 0.026, col);
      const count = Math.round(run / 0.18);
      for (let i = 1; i < count; i++) bar(b, at(i / count, 0.1), at(i / count, RAIL_HEIGHT), 0.022, col);
    }
  }
}

/** Parked bicycle with its wheels along `dir`. */
function bicycle(b: Buckets, [e, n]: Vec2, y: number, dir: Vec2, paint: THREE.Color): void {
  const p = (along: number, h: number): Point => [e + dir[0] * along, y + h, -(n + dir[1] * along)];
  const tyre = color(0x1e2026);
  for (const hub of [-0.52, 0.52]) for (let k = 0; k < 9; k++) {
    const [a, c] = [k, k + 1].map(i => i / 9 * Math.PI * 2);
    bar(b, p(hub + Math.cos(a) * 0.32, 0.34 + Math.sin(a) * 0.32), p(hub + Math.cos(c) * 0.32, 0.34 + Math.sin(c) * 0.32), 0.022, tyre);
  }
  for (const [q, r, w] of [[[-0.52, 0.34], [-0.09, 0.32], 0.016], [[-0.52, 0.34], [-0.2, 0.79], 0.016], [[-0.2, 0.86], [-0.09, 0.32], 0.02],
    [[-0.2, 0.79], [0.37, 0.8], 0.02], [[-0.09, 0.32], [0.37, 0.8], 0.022], [[0.52, 0.34], [0.33, 0.98], 0.018]] as [Vec2, Vec2, number][]) bar(b, p(...q), p(...r), w, paint);
  bar(b, p(-0.34, 0.9), p(-0.1, 0.9), 0.04, tyre);
  const [side, bars] = [[-dir[1] * 0.27, dir[0] * 0.27], p(0.32, 1)];
  bar(b, [bars[0] - side[0], bars[1], bars[2] + side[1]], [bars[0] + side[0], bars[1], bars[2] - side[1]], 0.02, dark);
}

const tuft = (b: Buckets, [e, n]: Vec2, y: number, size = 1) => {
  for (let i = 0; i < 15; i++) {
    const a = i * 2.4 + e, lean = (0.1 + (i % 5) * 0.075) * size, tall = (1.15 - (i % 5) * 0.11 - (i % 2) * 0.12) * size;
    const [x, z] = [Math.cos(a), Math.sin(a)], w = 0.05 * size, knee = 0.52;
    const at = (k: number, h: number, side: number): Point => [e + x * k - z * side, y + h, -(n + z * k + x * side)];
    const [p, q, tip] = [at(0.03, -0.05, -w), at(0.03, -0.05, w), at(lean, tall, 0)];
    const [m, o] = [at(lean * 0.35, tall * knee, -w), at(lean * 0.35, tall * knee, w)];
    for (const [c, d, f, col] of [[p, q, o, fescue], [p, o, m, fescue], [m, o, tip, plume]] as [Point, Point, Point, THREE.Color][]) {
      b.foliage.tri(c, d, f, col); b.foliage.tri(c, f, d, col);
    }
  }
};
const shrub = (b: Buckets, [e, n]: Vec2, y: number, r: number, col: THREE.Color) => b.foliage.canopyBlob(e, y + r * 0.62, n, r, r * 0.72, r, col);

/** Backless bench on two blocks. Returns its footprint. */
function bench(b: Buckets, [e, n]: Vec2, y: number, dir: Vec2): Obstacle {
  const at = (s: number, d: number): Vec2 => [e + dir[0] * s - dir[1] * d, n + dir[1] * s + dir[0] * d];
  const box = (s0: number, s1: number, d: number): Vec2[] => [at(s0, -d), at(s1, -d), at(s1, d), at(s0, d)];
  for (const s of [-0.72, 0.72]) block(b, box(s - 0.12, s + 0.12, 0.22), y - 0.25, y + 0.4, concrete);
  block(b, box(-1, 1, 0.26), y + 0.4, y + 0.5, wood);
  return { footprint: box(-1, 1, 0.26), maxY: y + 0.5 };
}

/** Corner entrance: walls of the recess, canopy, column, grasses and bins. */
function entrance(b: Buckets, terrain: Terrain): Obstacle[] {
  const window = (at: Vec2, t: Vec2, y0: number, y1: number, width: number, cols: number, out = 0.06) =>
    addWindow3D(b, ...at, ...t, y0, y1, width, { frameCol: frame, mullionCol: frame, glassCol: glass, cols, hasTransom: true, baseOffset: out });
  const alongDrive: Vec2 = [-0.6251, -0.7805], alongRail: Vec2 = [0.7805, -0.6251];
  // Drive side: the lounge's wide window, a narrow one by the corner, then the doors in the recess.
  window(front(-1.4, 6.1), alongDrive, LOBBY + 0.12, LOBBY + 3, 4.3, 3);
  window(front(-1.4, 2.35), alongDrive, LOBBY + 0.12, LOBBY + 3, 1.35, 1);
  // Steel service doors and a louvre past the ramp landing.
  const service: Vec2 = [-0.7834, -0.6215], at = front(-0.55, 14.6), sill = terrain.surfaceHeightAt(...front(-1.2, 14.6));
  b.trim.wallBox(...at, ...service, sill, sill + 2.3, 0.95, 0.05, 0.13, color(0x9da3a8));
  b.trim.wallBox(...at, ...service, sill + 0.03, sill + 2.24, 0.012, 0.13, 0.14, dark);
  for (const s of [-0.12, 0.12]) b.trim.wallBox(at[0] + service[0] * s, at[1] + service[1] * s, ...service, sill + 0.95, sill + 1.2, 0.025, 0.13, 0.18, steel);
  for (let k = 0; k < 7; k++) b.trim.wallBox(...at, ...service, sill + 2.4 + k * 0.2, sill + 2.52 + k * 0.2, 0.95, 0.04, 0.12, color(0x5b6066));
  addGlazedDoubleDoor(b, ...front(-0.03, 0.06), ...alongDrive, 2.05, 2.9, 0.08, frame, glass, 0, LOBBY - 0.4, LOBBY);
  addGlazedDoubleDoor(b, ...front(1.6, -1.06), ...alongRail, 2.9, 2.9, 0.08, frame, glass, 0, LOBBY - 0.4, LOBBY);
  window(front(3.22, -2.15), alongDrive, LOBBY + 0.12, LOBBY + 3, 1.45, 1);
  window(front(4.25, -3.2), alongRail, LOBBY + 0.12, LOBBY + 3, 1.3, 1);

  // One silver canopy turns the corner and runs back over the ramp.
  const y0 = LOBBY + 3.2, y1 = LOBBY + 4.5;
  const arms = [frontBox(-3.15, -5.12, 5.24, 0.3), frontBox(-3.15, 0.3, 0.6, 17.3)];
  for (const arm of arms) {
    block(b, arm, y0, y1, silver, "trim", panel);
    block(b, arm, y0 - 0.03, y0 + 0.01, soffit);
  }
  for (const y of [y0 + 0.02, y1 - 0.06]) {
    bar(b, lift3(front(-3.17, -5.14), y), lift3(front(-3.17, 17.3), y), 0.02, seam);
    bar(b, lift3(front(-3.17, -5.14), y), lift3(front(5.24, -5.14), y), 0.02, seam);
  }
  for (let v = -3.6; v < 17; v += 1.5) bar(b, lift3(front(-3.16, v), y0), lift3(front(-3.16, v), y1), 0.012, seam);
  for (let u = -1.7; u < 5; u += 1.5) bar(b, lift3(front(u, -5.13), y0), lift3(front(u, -5.13), y1), 0.012, seam);
  for (const [u, v] of [[-1.2, -3.4], [1.4, -3.2], [4, -4.2], [-2.2, -0.6], [-2.3, 2.6], [-2.3, 5.8], [-2.3, 9], [-2.3, 12.2]]) {
    b.glow.wallBox(...front(u, v), 0.7805, -0.6251, y0 - 0.06, y0 - 0.03, 0.13, -0.13, 0.13, warm);
  }
  block(b, COLUMN, LOBBY - 0.2, y0, concrete);

  // Ornamental grasses between the ramps and beside the steps.
  for (let i = 0; i < 9; i++) {
    const v = -1 + i * 1.28, u = -3.4 + (i % 2 ? 0.14 : -0.14);
    tuft(b, front(u, v), terrain.surfaceHeightAt(...front(-3.4, v)), 0.92 + (i % 3) * 0.08);
  }
  // Recycling station beside the steps.
  const foot = (u: number, v: number) => terrain.surfaceHeightAt(...front(u, v));
  const bins = frontBox(-5.75, -1.35, -5.05, 0.15), y = foot(-5.4, -0.6);
  block(b, bins, y, y + 1.06, dark);
  for (const [i, col] of [0x50555c, 0x2c6eb8, 0x3b7a4c].entries()) block(b, frontBox(-5.79, -1.28 + i * 0.5, -5.74, -0.86 + i * 0.5), y + 0.2, y + 0.86, color(col));

  // Along the rail side: bench, area railing down to the basement, and the clipped bed.
  const obstacles: Obstacle[] = [{ footprint: bins, maxY: y + 1.06 }];
  const g = foot(11.2, -5.6);
  block(b, frontBox(9.8, -5.75, 11.7, -5.25), g + 0.42, g + 0.5, dark);
  for (const u of [10, 11.5]) block(b, frontBox(u - 0.05, -5.7, u + 0.05, -5.3), g - 0.1, g + 0.42, dark);
  obstacles.push({ footprint: frontBox(9.8, -5.75, 11.7, -5.25), maxY: g + 0.5 });
  const well: Vec2[] = [front(12.8, -4.95), front(12.8, -6.1), front(16.2, -6.1), front(16.2, -3.4)];
  block(b, [front(12.9, -4.95), front(12.9, -6), front(16.1, -6), front(16.1, -3.4), front(13.96, -3.4), front(13.96, -4.95)], g - 0.02, g + 0.03, color(0x3c3f43));
  for (let i = 1; i < well.length; i++) {
    const [p, q] = [well[i - 1], well[i]], run = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(2, Math.round(run / 0.3));
    for (const h of [0.1, 1]) bar(b, lift3(p, g + h), lift3(q, g + h), 0.025, steel);
    for (let k = 0; k <= n; k++) { const m: Vec2 = [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]; bar(b, lift3(m, g - 0.05), lift3(m, g + 1), 0.018, steel); }
  }
  obstacles.push({ footprint: [...well, front(12.8, -3.4)], maxY: g + 1.02 });
  const bed = frontBox(16.6, -5.7, 28.6, -3.4);
  block(b, bed, g - 0.5, g + 0.14, pale, "trim", color(0x55493b));
  for (let i = 0; i < 12; i++) {
    const u = 17.1 + i * 0.98;
    shrub(b, front(u, -4.3 + (i % 2) * 0.2), g + 0.1, 0.72, burgundy);
    if (i % 2 === 0) shrub(b, front(u + 0.4, -5.3), g + 0.12, 0.36, leaf);
  }
  obstacles.push({ footprint: bed, maxY: g + 1.1 });
  return obstacles;
}

/** Brick wall along the drive: frosted opening, bike row, gas meter and cedar yard. */
function drive(b: Buckets, terrain: Terrain): Obstacle[] {
  const t: Vec2 = [-0.7299, -0.6836], ground = (s: number, d: number) => terrain.surfaceHeightAt(...driveSide(s, d));
  const low = Math.min(ground(0.5, 0.6), ground(8, 0.6), ground(15, 0.6)), base = Math.max(ground(1, 0.6), ground(8, 0.6), ground(15, 0.6)) + 0.38;
  // Concrete base under the brick.
  block(b, sideBox(-0.02, 0, WALL + 0.05, 0.12), low - 0.6, base, concrete, "trim", pale);
  // Tall opening with frosted lower panes, clear lights above and a slim top row.
  const s = 4.05, y = ground(s, 0.6) + 0.12, width = 2.5;
  const row = (y0: number, y1: number, col: THREE.Color) => addWindow3D(b, ...driveSide(s, 0), ...t, y0, y1, width, { frameCol: frame, mullionCol: frame, glassCol: col, cols: 2, baseOffset: 0.13 });
  block(b, sideBox(s - width / 2, 0.1, s + width / 2, 0.16), y, y + 2.2, frosted);
  for (const k of [-width / 2 + 0.05, 0, width / 2 - 0.05]) block(b, sideBox(s + k - 0.05, 0.1, s + k + 0.05, 0.21), y, y + 2.2, frame);
  block(b, sideBox(s - width / 2, 0.1, s + width / 2, 0.22), y - 0.06, y + 0.05, frame);
  row(y + 2.2, y + 3.2, glass);
  row(y + 3.2, y + 3.65, glass);
  // Small wall lights either side of it and further along.
  for (const at of [1.7, 6.7, 11.4]) {
    b.trim.wallBox(...driveSide(at, 0), ...t, y + 2.62, y + 2.95, 0.09, 0.05, 0.2, dark);
    b.glow.wallBox(...driveSide(at, 0), ...t, y + 2.5, y + 2.62, 0.075, 0.06, 0.19, warm);
  }
  // Gas pipes climb the wall beside the canopy, above the meter.
  for (const at of [14.55, 14.8]) bar(b, lift3(driveSide(at, 0.14), base + 0.7), lift3(driveSide(at, 0.14), 8.5), 0.035, gas);
  bar(b, lift3(driveSide(14.55, 0.14), base + 0.7), lift3(driveSide(15.4, 0.4), base + 0.7), 0.035, gas);
  const meter = ground(15, 0.6);
  bar(b, lift3(driveSide(13.6, 0.45), meter + 0.75), lift3(driveSide(15.5, 0.45), meter + 0.75), 0.05, steel);
  b.trim.prism(...driveSide(14.2, 0.45), meter + 0.5, meter + 1, 0.2, 0.2, 8, color(0xa4a9ab));
  b.trim.prism(...driveSide(15.3, 0.45), meter, meter + 1.35, 0.09, 0.09, 6, gas);
  block(b, sideBox(14.65, 0.25, 15.1, 0.65), meter + 0.35, meter + 1.05, color(0x8f9598));
  const obstacles: Obstacle[] = [{ footprint: sideBox(13.5, 0, 15.7, 0.75), maxY: meter + 1.4 }];

  // Racks and bikes stand square to the wall.
  const out: Vec2 = [-0.6836, 0.7299], paints = [0x2c4c9a, 0x33363b, 0x2f6fb5, 0x8e2d2c, 0x4a8a78, 0xb9bcc0, 0x3a7a46, 0xc7772c];
  for (let i = 0; i < 12; i++) {
    const at = 2.1 + i * 0.92, h = ground(at, 1.45);
    if (i % 2 === 0) {
      for (const d of [1.15, 1.75]) bar(b, lift3(driveSide(at + 0.46, d), h - 0.1), lift3(driveSide(at + 0.46, d), h + 0.82), 0.028, dark);
      bar(b, lift3(driveSide(at + 0.46, 1.15), h + 0.82), lift3(driveSide(at + 0.46, 1.75), h + 0.82), 0.028, dark);
    }
    if (i === 6 || i === 9) continue;
    const swing = [0.12, -0.08, 0.2, 0, -0.16][i % 5], dir: Vec2 = [out[0] + t[0] * swing, out[1] + t[1] * swing];
    bicycle(b, driveSide(at + 0.22, 1.35), h, i % 3 ? dir : [-dir[0], -dir[1]], color(paints[(i * 3 + 1) % paints.length]));
  }
  obstacles.push({ footprint: sideBox(2, 0.5, 13.1, 2.2), maxY: ground(7, 1.4) + 1.1 });

  // Cedar yard at the far corner, with galvanized posts and a bollard.
  const boards = YARD, tall = 2.35;
  for (let i = 0; i < boards.length - 1; i++) {
    const [p, q] = [boards[i], boards[i + 1]], run = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(run / 2.1));
    const at = (k: number): Vec2 => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    const w: Vec2 = [-(q[1] - p[1]) / run, (q[0] - p[0]) / run], foot = Math.min(terrain.surfaceHeightAt(...p), terrain.surfaceHeightAt(...q));
    const strip = (k0: number, k1: number, d: number): Vec2[] => [[at(k0), d], [at(k0), -d], [at(k1), -d], [at(k1), d]].map(([c, o]) => [(c as Vec2)[0] + w[0] * (o as number), (c as Vec2)[1] + w[1] * (o as number)]);
    block(b, strip(0, 1, 0.03), foot - 0.05, foot + tall - 0.1, cedar);
    const slats = Math.round(run / 0.42);
    for (let k = 1; k < slats; k++) block(b, strip((k - 0.04) / slats, (k + 0.04) / slats, 0.036), foot - 0.05, foot + tall - 0.12, color(0x8a5a30));
    block(b, strip(0, 1, 0.07), foot + tall - 0.12, foot + tall, steel);
    for (let k = 0; k <= n; k++) block(b, strip(k / n - 0.07 / run, k / n + 0.07 / run, 0.085), foot - 0.3, foot + tall + 0.05, steel);
  }
  obstacles.push({ footprint: YARD, maxY: ground(-2, 1.6) + tall });
  const post = driveSide(0.35, 1.75), h = terrain.surfaceHeightAt(...post);
  b.trim.prism(...post, h - 0.3, h + 1.1, 0.09, 0.09, 8, steel);
  obstacles.push({ footprint: sideBox(0.25, 1.65, 0.45, 1.85), maxY: h + 1.1 });
  return obstacles;
}

/** Glass wall, deep canopy, piers and planting around the garden terrace. */
function courtyard(b: Buckets, terrain: Terrain): Obstacle[] {
  const t: Vec2 = [-0.647, 0.7626], floor = TERRACE;
  const door = 13.28;
  for (const [s0, s1, cols] of [[1.6, 5.8, 3], [6.2, 11.6, 4], [15, 17, 2], [17.4, 24.6, 6]]) {
    addWindow3D(b, ...garden((s0 + s1) / 2, 0.05), ...t, floor + 0.28, floor + 4.35, s1 - s0, { frameCol: frame, mullionCol: frame, glassCol: glass, cols, hasTransom: true });
    block(b, gardenBox(s0, 0.08, s1, 0.2), floor + 1.55, floor + 1.62, frame);
  }
  addGlazedDoubleDoor(b, ...garden(door, 0.05), ...t, 2.3, 2.45, 0.06, frame, glass, 0, floor - 0.4, floor);
  addWindow3D(b, ...garden(door, 0.05), ...t, floor + 2.75, floor + 4.35, 2.3, { frameCol: frame, glassCol: glass, cols: 2 });

  // Low base course where the walk slopes past the brick.
  for (let s = -0.05; s < DECK.start; s += 0.65) {
    const y = terrain.surfaceHeightAt(...garden(s + 0.32, 0.5));
    block(b, gardenBox(s, 0, Math.min(s + 0.65, DECK.start), 0.2), y - 0.5, y + 0.1, concrete);
  }

  // Canopy over the terrace on three brick piers.
  const y0 = 7.05, y1 = 8.36, slab = color(0xb7aea2);
  block(b, gardenBox(1, 0, 26.2, 5.1), y0, y1, slab, "trim", color(0x8f8a82));
  for (let s = 2.4; s < 26; s += 1.55) bar(b, lift3(garden(s, 5.11), y0), lift3(garden(s, 5.11), y1), 0.012, color(0x857d72));
  bar(b, lift3(garden(1, 5.11), y1 - 0.1), lift3(garden(26.2, 5.11), y1 - 0.1), 0.02, color(0x857d72));
  for (const pier of PIERS) block(b, pier, floor - 0.2, y0, brick, "brick");
  for (let s = 3.2; s < 26; s += 3.2) b.glow.wallBox(...garden(s, 2.4), ...t, y0 - 0.03, y0, 0.2, -0.13, 0.13, warm);

  const obstacles: Obstacle[] = [], dir: Vec2 = [0.647, -0.7626];
  // Benches look out from the terrace over the grass steps.
  for (const [s, d] of [[10.6, 9.2], [15.4, 8.3], [21.6, 3.9]]) obstacles.push(bench(b, garden(s, d), floor, dir));
  const planter = (ring: Vec2[], y: number, plant: (k: number) => Vec2, count: number) => {
    block(b, ring, y - 0.4, y + 0.45, concrete, "trim", color(0x55493b));
    for (let k = 0; k < count; k++) k % 2 ? tuft(b, plant(k), y + 0.42, 0.85) : shrub(b, plant(k), y + 0.42, 0.42, k % 4 ? burgundy : leaf);
    obstacles.push({ footprint: ring, maxY: y + 1.3 });
  };
  planter(gardenBox(4.8, 3.7, 7.4, 4.5), floor, k => garden(5.15 + k * 0.48, 4.1), 5);
  planter(gardenBox(24.4, 0.5, 25.2, 3.6), floor, k => garden(24.8, 0.85 + k * 0.6), 5);

  // Mixed bed softens the wall below the terrace, and hedges edge the lawn.
  for (let i = 0; i < 9; i++) {
    const p = garden(DECK.end + 0.75 + (i % 2) * 0.45, 0.4 + i * 0.6), y = terrain.heightAt(...p);
    i % 3 === 1 ? tuft(b, p, y, 1.15) : shrub(b, p, y, 0.62, i % 3 ? burgundy : leaf);
  }
  for (let i = 0; i < 6; i++) {
    const p = garden(22.6 + i * 0.62, DECK.depth + 0.75 + (i % 2) * 0.35), y = terrain.surfaceHeightAt(...p);
    i % 2 ? tuft(b, p, y, 1.05) : shrub(b, p, y, 0.55, leaf);
  }
  return obstacles;
}

/** Beds on the lawns around the terrace, clear of the walks. */
export const GARDEN_BEDS: { at: Vec2; r: [number, number]; turn: number }[] = [
  { at: [618.9, -1.6], r: [2.3, 0.9], turn: 0.67 }, { at: [625.8, 1.1], r: [2.4, 1.7], turn: 0.3 },
  { at: [634.2, 0.6], r: [2.6, 1.1], turn: 1.2 }, { at: [641.5, 5.2], r: [2.6, 1.1], turn: 0.7 }, { at: [634.6, -8.6], r: [2.2, 1], turn: 1.4 },
];
function beds(b: Buckets, terrain: Terrain): void {
  for (const { at: [e, n], r: [a, c], turn } of GARDEN_BEDS) {
    const point = (k: number, scale: number): Vec2 => {
      const x = Math.cos(k) * a * scale, y = Math.sin(k) * c * scale;
      return [e + x * Math.cos(turn) - y * Math.sin(turn), n + x * Math.sin(turn) + y * Math.cos(turn)];
    };
    const rim = Array.from({ length: 18 }, (_, i) => point(i / 18 * Math.PI * 2, 1));
    rim.forEach((p, i) => {
      const q = rim[(i + 1) % rim.length], h = (w: Vec2) => terrain.heightAt(...w) + 0.07;
      b.trim.tri(lift3(p, h(p)), lift3(q, h(q)), lift3([e, n], h([e, n]) + 0.05), color(0x5a4c3c));
    });
    const count = Math.round(a * 6);
    for (let i = 0; i < count; i++) {
      const p = point(i * 2.4, 0.25 + 0.6 * Math.sqrt((i + 0.5) / count)), y = terrain.heightAt(...p) + 0.04;
      if (i % 3 === 0) tuft(b, p, y, 0.95); else shrub(b, p, y, 0.38 + (i % 2) * 0.12, [leaf, burgundy, color(0x8a9a4c)][i % 3]);
    }
  }
}

export function buildMillar(buckets: Buckets, terrain: Terrain): Obstacle[] {
  if (terrain.isFlat) return [];
  rails(buckets);
  const obstacles = [...entrance(buckets, terrain), ...drive(buckets, terrain), ...courtyard(buckets, terrain)];
  beds(buckets, terrain);
  return [...millarObstacles(), ...obstacles];
}
