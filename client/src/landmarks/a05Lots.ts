import { fillLot, type OpenBay } from "../parkedCars";
import { addPrism } from "./a05Shell";
import * as THREE from "three";
import type { Building, Vec2 } from "@wc/shared";
import { A05_BOULDERS, LESTER_FENCE, LESTER_LOTS, site } from "../a05Site";
import { A06_BAY_ROWS } from "../a06Site";
import type { Obstacle } from "../collision";
import { MASK_ANY_ROAD, MASK_WALKWAY, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addCar, addDrapedStripe, addWallBox, distSqToRing, pointInRing, type EastBuckets } from "./eastShared";

// Parking bays, lights and railings around A05, laid out in site metres.
// Each row lists its first divider, the step to the next and the bay depth.
export interface BayRow { x: number; z: number; bays: number; step: [number, number]; depth: [number, number]; paint: "white" | "yellow" }

const line = (axis: "x" | "z", first: number, last: number, bays: number, from: number, to: number): BayRow => {
  const step = (last - first) / bays, depth = to - from;
  return axis === "x"
    ? { x: first, z: from, bays, step: [step, 0], depth: [0, depth], paint: "yellow" }
    : { x: from, z: first, bays, step: [0, step], depth: [depth, 0], paint: "yellow" };
};
/** A row given by the middle of its first divider and its heading. */
const angled = (x: number, z: number, bays: number, pitch: number, heading: number, long = 4.75): BayRow => {
  const u = Math.cos(heading), v = Math.sin(heading);
  return { x: x - v * long / 2, z: z - u * long / 2, bays, step: [pitch * u, -pitch * v], depth: [long * v, long * u], paint: "white" };
};
/** A row that backs onto the rear property line. */
const behind = (x: number, z: number, bays: number, pitch: number, long: number): BayRow =>
  ({ x, z, bays, step: [0, pitch], depth: [long, 0], paint: "white" });

export const A05_BAY_ROWS: BayRow[] = [
  // Campus Court
  line("x", 623.19, 645.12, 8, 80.05, 85.33), line("x", 650.03, 702.25, 19, 80.53, 85.73),
  line("x", 632.76, 654.74, 8, 93.2, 98.72), line("z", 95.12, 127.87, 12, 623.24, 628.33),
  line("z", 99.75, 127.24, 10, 635.54, 640.74), line("z", 101.12, 134.03, 12, 666.16, 671.46),
  line("z", 101.12, 128.53, 10, 676.22, 681.63), line("z", 101.12, 128.53, 10, 687.08, 681.63),
  line("z", 101.12, 120.31, 7, 699.42, 694.1), line("x", 705.4, 708.17, 1, 122.19, 127.36),
  line("x", 709.55, 728.72, 7, 122.19, 127.36), line("x", 698.43, 728.5, 11, 133.48, 138.79),
  line("x", 698.43, 728.5, 11, 144.19, 138.79), line("x", 698.43, 734.01, 13, 155.78, 150.43),
  // Rez-One
  // The row between Blair's two beds starts and ends at their edges.
  angled(662.35, -23.53, 6, 2.66, 0.026), angled(661.83, -10.6, 7, 2.94, 0.026), angled(678.89, -38.45, 20, 2.8, 0.024),
  angled(659.66, 43.8, 9, 2.89, 0.026), angled(668.56, 71.63, 24, 2.89, 0.027), angled(736.74, -23.76, 14, 2.88, -1.543),
  angled(737.86, 21.12, 13, 2.88, -1.543), angled(747.57, -34.32, 6, 2.87, -1.543),
  ...[[672.24, 53.1], [672.37, 58.69]].map(([x, z]) => angled(x, z, 2, 2.76, -1.544)),
  // WCRI
  angled(627.09, -123.1, 29, 2.66, -0.034), angled(627.09, -134.15, 19, 2.66, -0.037), angled(628.58, -63.35, 30, 2.66, 0.012),
  angled(722.9, -117.21, 7, 2.566, -1.571), angled(722.9, -87.82, 9, 2.566, -1.571),
  // Behind Lester
  behind(758.9, -89.98, 9, 2.717, 4.8), behind(760.2, -46.48, 4, 2.717, 4.9), behind(763.1, 8.2, 5, 2.823, 4.72), behind(765.95, 43.07, 6, 2.729, 4.62),
  behind(766.9, 65.3, 14, 2.684, 4.8), behind(786.5, 69.67, 5, 7.429, -5.4),
  { x: 772.61, z: 105.4, bays: 4, step: [2.713, 0], depth: [0, 4.9], paint: "yellow" },
];
/** Lots whose bays come from the rows above instead of the generic layout. */
export const A05_MARKED_LOTS = new Set([
  "w267330457", "w267330463", "w406327161", "w406327162", "w406327163", "w466403499", "w1282470747",
  "w1282470749", "w1282470750", "w1282470751", "w1282470752", "w1455699343", "w1455699344",
  "w362663478", ...Object.keys(LESTER_LOTS),
]);

const LOT_LIGHTS: Vec2[] = [[681.63, 113.48], [709.53, 138.79]];
const PLAZA_LAMPS: Vec2[] = [[647.91, 82.98], [730.13, 82.57], [634.91, 158.76], [674.11, 158.81]];
const COURT_LAMPS: Vec2[] = [
  [620.12, 13.95], [653.67, 13.5], [684.74, 3.35], [685.32, 26.14], [696.75, 10.88],
  [703.52, 25.07], [706.34, 30.39], [720.19, 5.44], [731.95, 4.12], [732.41, 27.79],
];
const LOUNGE_BEDS: Vec2[] = [[698.3, -2.03], [723.53, -2.6], [699.06, 34.48], [724.93, 33.75]];
const RAILING: Vec2[] = [
  [623.58, 76.22], [628.47, 76.22], [638.61, 76.22], [646.64, 76.22], [652, 76.22], [658, 76.21],
  [664.98, 76.17], [680, 75.8], [695, 75.42], [710, 75.04], [721, 74.76], [732.06, 74.49], [747.13, 74.11],
];
const carColours = [0x393a43, 0xc6c5ba, 0x982321, 0xf2f0de, 0x304056, 0x707784, 0x22252b, 0xe7e7e1, 0x8c9399].map(c => new THREE.Color(c));

/** Board fence along a line of site points, one panel per 2.44 m between posts. */
export function addBoardFence(b: EastBuckets, terrain: Terrain, line: Vec2[], height = 1.8): Obstacle[] {
  const board = new THREE.Color(0x876a55), post = new THREE.Color(0x6f5644), obstacles: Obstacle[] = [];
  for (let j = 1; j < line.length; j++) {
    const [a, c] = [line[j - 1], line[j]], panels = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 2.44));
    const at = (i: number): Vec2 => site(a[0] + (c[0] - a[0]) * i / panels, a[1] + (c[1] - a[1]) * i / panels);
    for (let i = 0; i <= panels; i++) {
      const p = at(i), y = terrain.heightAt(...p);
      if (i || j === 1) addPrism(b.trim, ...p, y - 0.3, y + height + 0.1, 0.08, 0.08, 4, post, true);
      if (i === panels) break;
      const q = at(i + 1), k = terrain.heightAt(...q), length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const nx = -(q[1] - p[1]) / length, ny = (q[0] - p[0]) / length;
      const v = (r: Vec2, h: number, s: number): [number, number, number] => [r[0] + s * 0.03 * nx, h, -(r[1] + s * 0.03 * ny)];
      b.trim.quad(v(p, y - 0.15, -1), v(q, k - 0.15, -1), v(q, k + height, -1), v(p, y + height, -1), board);
      b.trim.quad(v(q, k - 0.15, 1), v(p, y - 0.15, 1), v(p, y + height, 1), v(q, k + height, 1), board);
      b.trim.quad(v(p, y + height, -1), v(q, k + height, -1), v(q, k + height, 1), v(p, y + height, 1), post);
      const w = 0.06, end = (r: Vec2, s: number): Vec2 => [r[0] + s * w * nx, r[1] + s * w * ny];
      obstacles.push({ footprint: [end(p, 1), end(p, -1), end(q, -1), end(q, 1)], maxY: Math.max(y, k) + height });
    }
  }
  return obstacles;
}

export function buildA05Lots(b: EastBuckets, pavement: PavementIndex, terrain: Terrain, buildings: Building[]): Obstacle[] {
  const white = new THREE.Color(0xe6e4dc), yellow = new THREE.Color(0xd6aa52);
  const near = buildings
    .filter(q => q.footprint.some(([e, n]) => e > 300 && e < 720 && n > 170 && n < 790))
    .map(q => {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [e, n] of q.footprint) { if (e < x0) x0 = e; if (e > x1) x1 = e; if (n < y0) y0 = n; if (n > y1) y1 = n; }
      return { ring: q.footprint, x0: x0 - 1.2, x1: x1 + 1.2, y0: y0 - 1.2, y1: y1 + 1.2 };
    });
  const pads = pavement.concretePads.map(ring => {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [e, n] of ring) { if (e < x0) x0 = e; if (e > x1) x1 = e; if (n < y0) y0 = n; if (n > y1) y1 = n; }
    return { ring, x0, x1, y0, y1 };
  });
  const open = ([e, n]: Vec2, pad: number): boolean => {
    if (!pavement.inParking(e, n) || pavement.inPathMask(e, n, MASK_WALKWAY, pad)) return false;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (e >= p.x0 && e <= p.x1 && n >= p.y0 && n <= p.y1 && pointInRing(e, n, p.ring)) return false;
    }
    return true;
  };
  const lots = new Map<string, { bays: number; open: OpenBay[] }>();
  [...A05_BAY_ROWS, ...A06_BAY_ROWS].forEach((row, r) => {
    const at = (i: number, d: number): Vec2 => site(row.x + i * row.step[0] + d * row.depth[0], row.z + i * row.step[1] + d * row.depth[1]);
    const clear = Array.from({ length: row.bays }, (_, i) => [0.12, 0.5, 0.88].every(d => open(at(i + 0.5, d), 0.3)) &&
      !pavement.inPathMask(...at(i + 0.5, 0.5), MASK_ANY_ROAD, 0.3));
    for (let i = 0; i <= row.bays; i++) {
      if (!clear[i - 1] && !clear[i]) continue;
      addDrapedStripe(b.paint, ...at(i, 0), ...at(i, 1), 0.05, terrain, terrain.parkingLift + 0.014, row.paint === "yellow" ? yellow : white, 5);
    }
    for (let i = 0; i < row.bays; i++) {
      if (!clear[i]) continue;
      const mid = at(i + 0.5, 0.5), id = pavement.parkingIdAt(...mid) ?? "", lot = lots.get(id) ?? { bays: 0, open: [] }, a = at(i + 0.5, 0), c = at(i + 0.5, 1);
      lots.set(id, lot);
      lot.bays++;
      const length = Math.hypot(c[0] - a[0], c[1] - a[1]), u = (c[0] - a[0]) / length, v = (c[1] - a[1]) / length;
      const body = [-1.9, 1.9].flatMap(s => [-0.95, 0.95].map((w): Vec2 => [mid[0] + s * u - w * v, mid[1] + s * v + w * u]));
      if (!body.every(q => open(q, 0.15))) continue;
      let hitBldg = false;
      for (let ni = 0; ni < near.length; ni++) {
        const nb = near[ni];
        if (mid[0] < nb.x0 - 2.2 || mid[0] > nb.x1 + 2.2 || mid[1] < nb.y0 - 2.2 || mid[1] > nb.y1 + 2.2) continue;
        if (pointInRing(mid[0], mid[1], nb.ring) || body.some(p => distSqToRing(p[0], p[1], nb.ring) < 0.8)) { hitBldg = true; break; }
      }
      if (hitBldg) continue;
      lot.open.push({ at: mid, park: () =>
        addCar(b.car, ...mid, terrain.heightAt(...mid) + terrain.parkingLift + 0.005, Math.atan2(v, u) + ((i * 7 + r * 5) % 11 % 2 ? Math.PI : 0), carColours[(i * 4 + r) % carColours.length]) });
    }
  });
  for (const [id, { bays, open: free }] of lots) fillLot(id, free, bays);
  // Centre lines between the two banks that park nose to nose.
  for (const [p, q] of [[[681.63, 101.12], [681.63, 128.53]], [[698.43, 138.79], [728.5, 138.79]]]) {
    addDrapedStripe(b.paint, ...site(p[0], p[1]), ...site(q[0], q[1]), 0.05, terrain, terrain.parkingLift + 0.014, yellow, 5);
  }

  const dark = new THREE.Color(0x3b3c3d), stone = new THREE.Color(0xb9a076), glow = new THREE.Color(0xf4eee4), concrete = new THREE.Color(0xc4c0b5);
  const east = site(1, 0).map((v, i) => v - site(0, 0)[i]) as Vec2, yaw = Math.atan2(east[1], east[0]);
  for (const p of LOT_LIGHTS) {
    const [e, n] = site(...p), y = terrain.heightAt(e, n) + terrain.parkingLift;
    b.trim.box(e, y + 0.27, -n, 0.73, 0.54, 0.73, yaw, stone);
    addPrism(b.trim, e, n, y + 0.5, y + 7.4, 0.08, 0.07, 6, dark, true);
    for (const s of [-1, 1]) {
      const [x, m] = site(p[0] + s * 0.45, p[1]);
      b.trim.box(x, y + 7.47, -m, 0.84, 0.19, 0.42, yaw, dark);
      b.glow.box(x, y + 7.36, -m, 0.68, 0.04, 0.33, yaw, glow);
    }
  }
  for (const p of PLAZA_LAMPS) {
    const [e, n] = site(...p), y = terrain.heightAt(e, n);
    addPrism(b.trim, e, n, y - 0.1, y + 4.2, 0.06, 0.05, 6, dark, true);
    b.trim.box(e, y + 3.82, -n, 0.8, 0.08, 0.08, yaw, dark);
    for (const s of [-0.35, 0, 0.35]) {
      const [x, m] = site(p[0] + s, p[1]);
      addPrism(b.glow, x, m, y + (s ? 3.86 : 4.2), y + (s ? 4.12 : 4.46), 0.12, 0.15, 7, glow);
    }
  }
  for (const p of COURT_LAMPS) {
    const [e, n] = site(...p), y = terrain.heightAt(e, n);
    addPrism(b.trim, e, n, y - 0.1, y + 0.6, 0.18, 0.18, 8, concrete, true);
    addPrism(b.trim, e, n, y + 0.6, y + 4, 0.05, 0.05, 6, dark, true);
    addPrism(b.glow, e, n, y + 4, y + 4.28, 0.13, 0.13, 8, glow);
    addPrism(b.trim, e, n, y + 4.28, y + 4.38, 0.21, 0.21, 8, dark, true);
  }

  // Low beds in front of the four lounge corners.
  const leaves = [0x4f7040, 0x5d7c48, 0x466638].map(c => new THREE.Color(c)), soil = new THREE.Color(0x5b4d3d);
  for (const [x, z] of LOUNGE_BEDS) {
    const [e, n] = site(x, z), y = terrain.heightAt(e, n);
    b.trim.box(e, y + 0.14, -n, 9.93, 0.48, 1.1, yaw + 0.028, concrete);
    b.trim.box(e, y + 0.38, -n, 9.6, 0.04, 0.8, yaw + 0.028, soil);
    for (let i = 0; i < 7; i++) addLeafyShrub(b, ...site(x - 4.2 + i * 1.4, z - 0.028 * (i * 1.4 - 4.2)), y + 0.36, 0.45, 0.45 + 0.08 * (i % 3), leaves[i % 3]);
  }

  // Supermarket pylon beside University Avenue.
  {
    const [e, n] = site(731.07, 158.76), y = terrain.heightAt(e, n);
    const south = site(0, 1).map((v, i) => v - site(0, 0)[i]) as Vec2, frame = new THREE.Color(0x504c44);
    for (const s of [-1.04, 1.04]) b.trim.box(e + s * east[0], y + 2.6, -(n + s * east[1]), 0.16, 5.4, 0.18, yaw, frame);
    addWallBox(b.trim, e, n, ...south, y + 1.28, y + 5.47, 2.23, 0.18, frame);
    const rows = [0xe8e0d1, 0x723d72, 0x27633f, 0xe8e0d1, 0xbd3b2a, 0xe8e0d1];
    rows.forEach((c, i) => addWallBox(b.panel, e, n, ...south, y + 4.72 - i * 0.67, y + 5.35 - i * 0.67, 2.08, 0.26, new THREE.Color(c)));
  }

  const obstacles: Obstacle[] = [];
  const solid = (p: Vec2, q: Vec2, half: number, maxY: number): void => {
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]), u = half * (q[0] - p[0]) / length, v = half * (q[1] - p[1]) / length;
    obstacles.push({ footprint: [[p[0] - v, p[1] + u], [q[0] - v, q[1] + u], [q[0] + v, q[1] - u], [p[0] + v, p[1] - u]], maxY });
  };
  obstacles.push(...addBoardFence(b, terrain, LESTER_FENCE));
  // Number wall in front of 285 and boulders on the front lawns.
  {
    const p = site(797.5, -41.45), y = terrain.heightAt(...p);
    b.brick.box(p[0], y + 0.35, -p[1], 0.4, 1.4, 4.5, yaw, new THREE.Color(0x985747));
    b.trim.box(p[0], y + 1.1, -p[1], 0.5, 0.1, 4.6, yaw, new THREE.Color(0xc9c3b4));
    b.panel.box(p[0] + east[0] * 0.21, y + 0.5, -(p[1] + east[1] * 0.21), 0.04, 0.45, 2, yaw, new THREE.Color(0x4a3a34));
    solid(site(797.5, -43.7), site(797.5, -39.2), 0.2, y + 1.2);
  }
  for (const [x, z, r, h] of A05_BOULDERS) {
    const p = site(x, z), y = terrain.heightAt(...p);
    addPrism(b.trim, ...p, y - 0.3, y + h * 0.53, r, r * 1.08, 6, new THREE.Color(0xc4bfb4), false);
    addPrism(b.trim, ...p, y + h * 0.53, y + h, r * 1.08, r * 0.6, 6, new THREE.Color(0xb7b3a8), true);
  }

  // Fenced patio in front of the arcade, open at its west end. Banners hang on the street side.
  {
    const level = (p: Vec2) => terrain.surfaceHeightAt(...p), green = 0x1f5c42;
    for (const run of [[[777.7, 156], [777.7, 157.6]], [[777.7, 159.2], [777.7, 160.3], [793.9, 160.2], [793.9, 156]]] as Vec2[][]) {
      for (let i = 1; i < run.length; i++) {
        const p = site(...run[i - 1]), q = site(...run[i]), [y0, y1] = [level(p), level(q)];
        addRail(b, p, q, y0, y1, 1.2, dark, 1);
        solid(p, q, 0.05, Math.max(y0, y1) + 1.2);
      }
    }
    const part = (x: number, z: number, h0: number, h1: number, w: number, d: number, col: number): void => {
      const p = site(x, z), y = level(p);
      b.trim.box(p[0], y + (h0 + h1) / 2, -p[1], w, h1 - h0, d, yaw, new THREE.Color(col));
    };
    for (const [x, col] of [[779.6, green], [782.8, 0xe7e2d6], [786, green], [789.2, green], [792.2, green]]) part(x, 160.34, 0.22, 1.08, 2.7, 0.04, col);
    for (const x of [783.2, 786.7, 791.8]) {
      part(x, 158.1, 0.68, 0.76, 0.8, 1.1, 0x80573a);
      part(x, 158.1, 0, 0.68, 0.1, 0.6, 0x2a2b2c);
      for (const s of [-0.68, 0.68]) {
        part(x + s, 158.1, 0.1, 0.48, 0.42, 1.1, green);
        part(x + s * 1.28, 158.1, 0.48, 0.9, 0.08, 1.1, green);
      }
      solid(site(x - 0.9, 158.1), site(x + 0.9, 158.1), 0.5, level(site(x, 158.1)) + 0.9);
    }
  }
  // Two benches face each other across the entrance of 265. Each has a sign for a back.
  for (const [z, back] of [[84.98, -1], [91.93, 1]]) {
    const p = site(799.8, z), y = terrain.heightAt(...p) + 0.05;
    const part = (dx: number, dz: number, h0: number, h1: number, w: number, d: number, col: number): void => {
      const q = site(799.8 + dx, z + dz);
      b.trim.box(q[0], y + (h0 + h1) / 2, -q[1], w, h1 - h0, d, yaw, new THREE.Color(col));
    };
    for (const end of [-0.66, 0.66]) {
      part(end, 0, -0.3, 0.6, 0.1, 0.45, 0xb9b4a8);
      part(end, back * 0.19, 0.6, 1, 0.08, 0.08, 0xb9b4a8);
    }
    part(0, 0, 0.42, 0.5, 1.55, 0.4, 0x80573a);
    part(0, back * 0.23, 0.78, 1.15, 1.6, 0.12, 0xe6e4dc);
    solid(site(799, z), site(800.6, z), 0.25, y + 1.1);
  }
  // Utility box between 281 and 285, and two bins behind 261.
  for (const [x, z, w, d, h, col] of [[795.5, -28.8, 1, 2, 1.7, 0x4b6152], [785.9, 19.6, 0.45, 0.6, 1, 0x2f4d7a], [786.6, 19.6, 0.45, 0.6, 1, 0x2f4d7a]]) {
    const p = site(x, z), y = terrain.heightAt(...p);
    b.trim.box(p[0], y + h / 2 - 0.1, -p[1], w, h + 0.2, d, yaw, new THREE.Color(col));
    if (w > 0.9) solid(site(x, z - d / 2), site(x, z + d / 2), w / 2, y + h);
  }

  // The railing follows the top of the bank behind Campus Court.
  for (let i = 1; i < RAILING.length; i++) {
    const p = site(...RAILING[i - 1]), q = site(...RAILING[i]), [y0, y1] = [p, q].map(r => terrain.heightAt(...r));
    addRail(b, p, q, y0, y1, 1.06, dark, 2.86, 0.055);
    solid(p, q, 0.05, Math.max(y0, y1) + 1.1);
  }
  return obstacles;
}
