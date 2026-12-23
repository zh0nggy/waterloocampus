import * as THREE from "three";
import type { Building, Vec2 } from "@wc/shared";
import { campusDoors, ec2Point, ec4Point, ec5Point, eastPlans } from "../a03Access";
import type { Terrain } from "../terrain";
import { addFlatCap, addRingWalls, addRoofCoping, addWallBand, addWallBox, ensureCCW, ringTerrainRange, type EastBuckets } from "./eastShared";

// East Campus 1 to 5. Every wall below is listed by its edge in the plans of
// a03Access. A span runs in metres from the end of the edge (the left-hand side
// seen from outside) to its start.

type Span = [number, number];
type Spans = Record<number, Span[]>;
type OfficeId = keyof typeof eastPlans;
const EC1: OfficeId = "w43325856", EC2: OfficeId = "w43325858", EC4: OfficeId = "w43325864", EC5: OfficeId = "w59036407";

interface Facade {
  /** Floor to floor. */
  step: number;
  floors: number;
  /** Sill and head of a window above its floor. */
  window: Span;
  /** Shallow ground-floor windows under a high sill. */
  clerestory: Span;
  /** Glazing on the ground floor, on the base plan, and above it, on the upper plan. */
  low: Spans;
  high: Spans;
  shallow: Spans;
  clear: Spans;
  /** Width of a pane. */
  pane: number;
  stone: number;
  band: number;
  glass: number;
}

/** Glazing measured on every exposed wall. */
export const EAST_FACADES: Record<OfficeId, Facade> = {
  [EC1]: (() => {
    const both: Spans = {
      1: [[0, 12.2]], 5: [[0, 12.7]], 15: [[0, 12.7]], 19: [[0, 12.25]], 7: [[5.2, 19.8]], 13: [[1.7, 16.2]],
      0: [[2.7, 17.8]], 27: [[0, 7.9]], 20: [[0, 14.6]], 21: [[4.1, 11.9]], 6: [[3.3, 16.8], [21.8, 32.7]],
    };
    return { step: 4.125, floors: 2, window: [0.71, 2.55], clerestory: [0, 0], low: { ...both, 14: [[2.7, 13.55], [18.6, 24.35], [25.75, 32.1]] },
      high: { ...both, 14: [[2.7, 13.55], [18.6, 32.1]] }, shallow: {}, clear: {}, pane: 1.5, stone: 0xe6dfd0, band: 0x574539, glass: 0xb4bcb8 };
  })(),
  [EC2]: (() => {
    const both: Spans = { 21: [[2, 4.75]], 20: [[1.95, 4.65]], 18: [[0.1, 13.3]], 16: [[2.05, 4.75]], 4: [[1.9, 4.6]], 2: [[0.1, 13.3]], 0: [[2.2, 4.95]], 33: [[1.9, 4.6]] };
    const { 33: corner, ...rest } = both;
    return { step: 4.05, floors: 4, window: [0.95, 2.75], clerestory: [0, 0], low: { ...both, 31: [[0.15, 19.65], [22.95, 26.45]], 23: [[6.85, 26.6]] },
      high: { ...rest, 30: corner, 28: [[0.15, 26.6]], 23: [[0.15, 26.6]] }, shallow: {}, clear: {}, pane: 0.95, stone: 0xe4ddcf, band: 0xcfc6b5, glass: 0x5b5351 };
  })(),
  [EC4]: (() => {
    const both: Spans = {
      39: [[0, 9]], 35: [[0, 9.4]], 32: [[3.1, 16.05]], 22: [[0, 12.7]], 19: [[0, 8.7]], 15: [[0, 9.05]], 12: [[3.35, 14.7]],
      10: [[0, 14.43]], 9: [[0, 2.25]], 3: [[1.8, 4.1]], 2: [[0, 14.52]], 0: [[2.05, 13.4]],
    };
    // The upper plan skips the six corners of the south annex.
    const high: Spans = { 24: [[1.83, 43]] };
    for (const [i, spans] of Object.entries(both)) high[+i > 30 ? +i - 6 : +i] = spans;
    return { step: 4.02, floors: 2, window: [0.55, 2.55], clerestory: [0, 0], low: { ...both, 30: [[1.83, 16.5]], 24: [[1.75, 18.15]] },
      high, shallow: {}, clear: {}, pane: 1.45, stone: 0xe2dacb, band: 0xb79473, glass: 0x5f473b };
  })(),
  [EC5]: (() => {
    const both: Spans = { 13: [[0.65, 8.8]], 7: [[0.65, 7.8]], 5: [[0.25, 2.15], [3.2, 10.25]] };
    const walls: Spans = { ...both, 11: [[0.4, 8.4], [9.35, 11.45]], 9: [[0.45, 7.5]], 8: [[0.8, 9.1], [10.1, 18.35], [19.4, 27.7]], 4: [[0.7, 3.65], [4.7, 9.2], [10.25, 13.8]],
      3: [[2.05, 8.7], [9.65, 11.8]], 1: [[0.55, 5.95]], 0: [[0.55, 4.65], [10.1, 18.35], [19.4, 27.65]],
      32: [[0.4, 5.75]], 34: [[0.25, 2.3], [3.25, 11.5], [12.45, 14.75]], 36: [[0.55, 6.25]] };
    // The curtain wall on the curve is broken by one broad stone pier over the entrance.
    const low: Spans = { ...both, 7: [[0.6, 4.75]] };
    for (let i = 15; i < 31; i++) walls[i] = [[0, 2.6]];
    for (const i of [15, 16, 17, 18, 19, 20, 24, 25, 26, 27, 28, 29]) low[i] = [[0.1, i === 20 ? 1.15 : 2.5]];
    walls[22] = [[1.9, 2.6]];
    delete walls[23];
    delete walls[24];
    return { step: 4.56, floors: 4, window: [0.62, 3.02], clerestory: [1.94, 2.66], low, high: walls,
      shallow: { 11: [[0.4, 6.1], [6.95, 10.6]], 0: [[11.2, 18.35], [19.4, 27.65]], 31: [[0.4, 5.75]], 33: [[0.25, 2.3], [3.25, 11.5], [12.45, 14.75]], 35: [[0.55, 6.25]] },
      clear: { 4: [[0.35, 4.3], [5, 9.3], [10, 14]], 3: [[0.2, 6.2]], 22: [[0.2, 2.6], [5.1, 7.6]] }, pane: 1.7, stone: 0xddd2c1, band: 0x463a3b, glass: 0x5a4238 };
  })(),
};

const FRAME = new THREE.Color(0x2b2826), LOBBY = new THREE.Color(0xbcc6c3), ZINC = new THREE.Color(0x8b8780), STEEL = new THREE.Color(0xc4c5c1);
const GRID: Vec2 = [-0.4472, 0.8944];

/** Draws on one wall, from its left end as seen from outside. */
function wall(buckets: EastBuckets, a: Vec2, b: Vec2) {
  const dx = b[0] - a[0], dn = b[1] - a[1], len = Math.hypot(dx, dn), nx = dn / len, ny = -dx / len;
  const band = (s: number, e: number, y0: number, y1: number, color: THREE.Color, off = 0.05) => addWallBand(buckets.trim, a, b, s / len, e / len, y0, y1, off, color);
  const box = (s: number, e: number, y0: number, y1: number, depth: number, color: THREE.Color, off = 0) => {
    const t = (s + e) / 2 / len;
    addWallBox(buckets.trim, a[0] + dx * t + nx * (off + depth / 2), a[1] + dn * t + ny * (off + depth / 2), nx, ny, y0, y1, e - s, depth, color);
  };
  return {
    len, band, box,
    /** Tinted glass with slim mullions. Clear glass keeps the district's sky tint. */
    glaze(s: number, e: number, y0: number, y1: number, pane: number, color: THREE.Color, clear = false) {
      const panes = Math.max(1, Math.round((e - s) / pane));
      band(s - 0.05, e + 0.05, y0 - 0.06, y1 + 0.06, FRAME, 0.06);
      if (clear) addWallBand(buckets.glass, a, b, s / len, e / len, y0, y1, 0.08, color, 2.2, 3);
      else band(s, e, y0, y1, color, 0.08);
      for (let j = 0; j <= panes; j++) {
        const at = s + (e - s) * j / panes;
        box(at - 0.035, at + 0.035, y0 - 0.06, y1 + 0.06, 0.13, FRAME);
      }
    },
    /** Ribbed metal between two rows of windows. */
    spandrel(s: number, e: number, y0: number, y1: number, depth: number, color: THREE.Color) {
      const dark = color.clone().multiplyScalar(0.8);
      box(s, e, y0, y1, depth, color);
      for (let at = s + 0.3; at < e - 0.1; at += 0.6) band(at, at + 0.09, y0 + 0.02, y1 - 0.02, dark, depth + 0.012);
      box(s, e, y0 - 0.02, y0 + 0.06, depth + 0.05, dark);
    },
  };
}

export function buildEastOffice(id: OfficeId, buckets: EastBuckets, terrain: Terrain): void {
  const { base, upper, height } = eastPlans[id], face = EAST_FACADES[id], { step, floors } = face;
  const doors = campusDoors.filter(d => d.id === id), entry = doors.find(d => d.main)!;
  const datum = terrain.heightAt(...entry.pos) + terrain.parkingLift, roof = datum + height;
  const low = ringTerrainRange(base, terrain).minY - 1.2;
  const stone = new THREE.Color(face.stone), band = new THREE.Color(face.band), glass = new THREE.Color(face.glass);
  // Large precast panels, one joint every three metres or so.
  addRingWalls(buckets.panel, base, low, datum + step, stone, 12, 12);
  addRingWalls(buckets.panel, upper, datum + step, roof, stone, 12, 12);
  if (base !== upper) {
    addFlatCap(buckets.roof, base, datum + step, ZINC);
    addFlatCap(buckets.panel, upper, datum + step, stone, [], false);
  }
  addFlatCap(buckets.roof, upper, roof, ZINC);
  addRoofCoping(buckets.trim, upper, roof, 0.18, 0.19, id === EC1 ? FRAME : stone);
  const sides = (ring: Vec2[], each: (w: ReturnType<typeof wall>, i: number) => void) =>
    ring.forEach((b, i) => { const a = ring[(i + 1) % ring.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05) each(wall(buckets, a, b), i); });

  for (let floor = 0; floor < floors; floor++) {
    const y = datum + floor * step, [sill, head] = face.window;
    sides(floor ? upper : base, (w, i) => {
      for (const [s, e] of (floor ? face.high : face.low)[i] ?? []) {
        w.glaze(s, Math.min(e, w.len), y + sill, y + head, face.pane, glass, id === EC1);
      }
      if (floor) return;
      for (const [s, e] of face.shallow[i] ?? []) w.glaze(s, e, y + face.clerestory[0], y + face.clerestory[1], face.pane, glass);
      for (const [s, e] of face.clear[i] ?? []) w.glaze(s, Math.min(e, w.len), y + 0.1, y + 3.1, 1.4, LOBBY, true);
    });
  }
  // Metal runs from each head to the sill above, and from the last head to the roof.
  if (id === EC1 || id === EC4) sides(upper, (w, i) => {
    for (const [s, e] of face.high[i] ?? []) for (let floor = 0; floor < floors; floor++) {
      const y = datum + floor * step;
      w.spandrel(s, Math.min(e, w.len), y + face.window[1] + 0.06, floor + 1 < floors ? y + step + face.window[0] - 0.08 : roof - 0.05, id === EC1 ? 0.3 : 0.72, band);
    }
  });
  if (id === EC1) finishEC1(buckets, sides, base, datum, roof, band);
  else if (id === EC2) finishEC2(buckets, sides, base, upper, datum, roof, stone);
  else if (id === EC4) finishEC4(buckets, datum, roof, stone);
  else finishEC5(buckets, sides, base, upper, datum, roof, stone, band, glass);

  for (const { pos: [e, n], normal: [nx, ny], width, main } of doors) {
    const y = terrain.heightAt(e, n) + terrain.parkingLift, clear = main || id === EC1;
    const box = (offset: number, w: number, depth: number, lo: number, hi: number, color: THREE.Color, along = 0) =>
      addWallBox(buckets.trim, e - ny * along + nx * offset, n + nx * along + ny * offset, nx, ny, y + lo, y + hi, w, depth, color);
    box(0.13, width + 0.25, 0.16, -0.14, 2.67, FRAME);
    if (clear) addWallBox(buckets.glass, e + nx * 0.19, n + ny * 0.19, nx, ny, y - 0.03, y + 2.52, width, 0.1, LOBBY);
    else box(0.19, width, 0.1, -0.03, 2.52, new THREE.Color(0x4a4541));
    if (width > 1.5) box(0.25, 0.07, 0.07, 0, 2.56, FRAME);
    box(0.25, width, 0.07, 2.16, 2.24, FRAME);
    box(0.29, 0.05, 0.05, 0.85, 1.35, STEEL, width > 1.5 ? 0.14 : width / 2 - 0.16);
  }
}

type Sides = (ring: Vec2[], each: (w: ReturnType<typeof wall>, i: number) => void) => void;
const onGrid = (buckets: EastBuckets, y: number) => (point: Vec2, along: number, across: number, h: number, color: THREE.Color, lift = 0) =>
  addWallBox(buckets.trim, ...point, ...GRID, y + lift, y + lift + h, along, across, color);

function finishEC1(buckets: EastBuckets, sides: Sides, base: Vec2[], datum: number, roof: number, band: THREE.Color): void {
  const tan = new THREE.Color(0xb28d63);
  sides(base, (w, i) => {
    if (i !== 10 && i !== 24) return;
    // Two glazed floors behind each recessed terrace. Facing Columbia, a tan panel stands between the doors.
    for (const y of [datum, datum + 4.125]) {
      w.glaze(0.05, w.len - 0.05, y + 0.2, y + 3.15, 1.35, LOBBY, true);
      w.box(0.05, w.len - 0.05, y + 2.36, y + 2.42, 0.14, FRAME);
      if (i === 10) w.box(3.6, 7.2, y, y + 3.2, 0.16, tan);
      w.box(0, w.len, y + 3.2, y + 4.1, 0.24, FRAME);
    }
    if (i === 24) w.box(6.95, 8.55, datum, datum + 2.85, 0.2, band);
  });
  // A glass gable on brown beams covers the Columbia terrace.
  const [b, a] = [base[10], base[11]], len = Math.hypot(a[0] - b[0], a[1] - b[1]), ux = (a[0] - b[0]) / len, uy = (a[1] - b[1]) / len;
  const at = (u: number, out: number): Vec2 => [(a[0] + b[0]) / 2 + ux * u - uy * out, (a[1] + b[1]) / 2 + uy * u + ux * out];
  const beam = (u: number, out: number, y: number, along: number, deep: number, h = 0.42, color = band) =>
    addWallBox(buckets.trim, ...at(u, out), -uy, ux, datum + y, datum + y + h, along, deep, color);
  const eave = 7.55, ridge = 8.7, half = 5.55, out = 5.7;
  for (const s of [-1, 1]) {
    beam(s * half, out / 2, eave - 0.42, 0.3, out);
    const roofPane = (u0: number, u1: number, y0: number, y1: number, color: THREE.Color, acc: EastBuckets["glass"], lift = 0) => {
      const [p, q, r, t] = [at(u0, 0.05), at(u1, 0.05), at(u1, out), at(u0, out)].map(([e, n], k): [number, number, number] => [e, datum + lift + (k === 0 || k === 3 ? y0 : y1), -n]);
      acc.quad(p, q, r, t, color, 2, 2);
      acc.quad(t, r, q, p, color, 2, 2);
    };
    roofPane(s * half, 0, eave, ridge, new THREE.Color(0x9fb3b8), buckets.glass);
    for (let k = 1; k < 4; k++) {
      const u = s * half * (1 - k / 4), y = eave + (ridge - eave) * k / 4;
      roofPane(u - 0.05, u + 0.05, y, y, FRAME, buckets.trim, 0.03);
    }
  }
  for (const v of [out, out / 2]) beam(0, v, eave - 0.42, 2 * half + 0.3, 0.26);
  beam(0, out / 2, ridge - 0.06, 0.12, out, 0.12, FRAME);
  beam(0, out - 0.05, eave, 0.12, 0.12, ridge - eave, FRAME);
  // Two open equipment wells with ribbed bronze screens.
  for (const [centre, along, across] of [[[180.9, 631.5], 11.5, 13.9], [[251, 610.6], 13.9, 11.5]] as [Vec2, number, number][]) {
    const place = (u: number, v: number): Vec2 => [centre[0] + 0.8944 * u - 0.4472 * v, centre[1] + 0.4472 * u + 0.8944 * v], put = onGrid(buckets, roof);
    for (const s of [-1, 1]) {
      put(place(0, s * across / 2), along, 0.18, 2.2, band);
      put(place(s * along / 2, 0), 0.18, across, 2.2, band);
    }
    for (const s of [-1, 1]) {
      const wide = along < across;
      put(place(wide ? 0 : s * 2.4, wide ? s * 2.4 : 0), wide ? 8.1 : 3.5, wide ? 3.5 : 8.1, 1.7, STEEL, 0.2);
    }
  }
}

function finishEC2(buckets: EastBuckets, sides: Sides, base: Vec2[], upper: Vec2[], datum: number, roof: number, stone: THREE.Color): void {
  const navy = new THREE.Color(0x2d3f58), joint = stone.clone().multiplyScalar(0.8);
  // One curtain wall rises through three storeys on the corner, under a stone fascia.
  sides(upper, (w, i) => {
    if (i < 6 || i > 14) {
      for (let floor = 1; floor < 4; floor++) for (const h of [3.1, 3.6]) w.band(0, w.len, datum + floor * 4.05 + h, datum + floor * 4.05 + h + 0.05, joint, 0.02);
      return;
    }
    w.glaze(0, w.len, datum + 4.75, datum + 14.65, 0.95, navy, true);
    for (const y of [6.7, 8.7, 10.7, 12.7]) w.box(0, w.len, datum + y, datum + y + 0.09, 0.15, FRAME);
  });
  sides(base, (w, i) => {
    if (i < 6 || i > 14) for (const h of [3.1, 3.6]) w.band(0, w.len, datum + h, datum + h + 0.05, joint, 0.02);
    if (i >= 6 && i <= 14 && i !== 10) for (const [s, e] of i % 2 ? [[0.25, w.len - 0.25]] : [[0.5, w.len - 0.4]]) w.glaze(s, e, datum + 0.12, datum + 2.65, 0.9, navy, true);
    // Roller door at the west end of the service side.
    if (i === 23) {
      w.box(0.15, 3.8, datum - 0.05, datum + 2.8, 0.1, FRAME);
      for (let k = 0; k < 9; k++) w.box(0.3, 3.65, datum + k * 0.3, datum + k * 0.3 + 0.26, 0.15, new THREE.Color(0x59605f));
    }
  });
  const put = onGrid(buckets, roof);
  for (const [e, n, along, across] of [[127.2, 438, 2.7, 7.8], [132, 450.7, 2.7, 7.8], [140.8, 457.9, 2.7, 7.8], [130.3, 463.2, 7.8, 2.7]]) {
    put([e, n], along, across, 1.9, STEEL);
    put([e, n], along + 0.1, across + 0.1, 0.12, ZINC, 1.9);
  }
  for (const [e, n] of [[133.8, 432.9], [136.9, 434.4], [139.9, 435.9], [143, 437.4]]) put([e, n], 1.5, 4.5, 1.4, STEEL);
  // The louvred screen follows the round corner.
  const screen: Vec2[] = [[126.9, 459], [124.6, 463.8], [133.3, 468.1], [137, 468.9], [140.6, 468], [143.3, 466.2], [144.9, 464.2], [149.2, 455.6], [145, 453.5]];
  screen.slice(1).forEach((q, k) => {
    const p = screen[k], long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    addWallBox(buckets.trim, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (q[1] - p[1]) / long, (p[0] - q[0]) / long, roof, roof + 1.8, long + 0.12, 0.16, ZINC);
  });
}

function finishEC4(buckets: EastBuckets, datum: number, roof: number, stone: THREE.Color): void {
  // Clear glass behind the splayed entrance, under one long sloping skylight.
  const p = ec4Point, splay = wall(buckets, p(41.9, 3.17), p(35.7, 3.17));
  splay.glaze(0.1, 6.1, datum + 0.1, datum + 3.1, 1.2, LOBBY, true);
  splay.glaze(0.1, 6.1, datum + 3.4, datum + 7.4, 1.2, LOBBY, true);
  const edge = (t: number, u: number): [number, number, number] => {
    const [e, n] = p(35 + 0.6 * t + (7.6 - 1.2 * t) * u, 0.05 + 3 * t);
    return [e, datum + 3.35 + 4.4 * t, -n];
  };
  const dark = new THREE.Color(0x3b2a22);
  for (const [t0, t1, u0, u1, lift, color] of [[0, 1, 0, 1, 0, dark], ...[0, 0.167, 0.333, 0.5, 0.667, 0.833, 0.99].map(u => [0, 1, u, u + 0.012, 0.04, FRAME]),
    ...[0, 0.33, 0.66, 0.98].map(t => [t, t + 0.02, 0, 1, 0.045, FRAME])] as [number, number, number, number, number, THREE.Color][]) {
    const q = [edge(t0, u0), edge(t0, u1), edge(t1, u1), edge(t1, u0)].map(([e, y, z]): [number, number, number] => [e, y + lift, z]);
    buckets.trim.quad(q[0], q[1], q[2], q[3], color);
    buckets.trim.quad(q[3], q[2], q[1], q[0], color);
  }
  const put = onGrid(buckets, roof);
  for (const [e, n] of [[241.3, 474.3], [243.3, 467.9], [276.5, 491.9], [280.4, 486.2]]) {
    put([e, n], 6.4, 2.8, 1.35, STEEL, 0.15);
    put([e, n], 6, 2.4, 0.15, FRAME);
  }
  put([258.1, 485], 6.8, 5, 2.75, stone);
  put([258.1, 485], 7.1, 5.3, 0.16, ZINC, 2.75);
  for (const [e, n] of [[258, 467.8], [264.3, 491], [266.5, 492], [277.6, 500.4], [283.4, 500.7], [289, 491.2]]) put([e, n], 1.5, 1.5, 1.2, ZINC);
}

function finishEC5(buckets: EastBuckets, sides: Sides, base: Vec2[], upper: Vec2[], datum: number, roof: number, stone: THREE.Color, band: THREE.Color, glass: THREE.Color): void {
  const step = 4.56;
  sides(upper, (w, i) => {
    if (i < 15 || i > 30) return;
    // Dark bands between the curved windows stop at the pier, which stands a little proud of them.
    for (const [s, e] of EAST_FACADES[EC5].high[i] ?? []) for (let floor = 1; floor < 4; floor++) {
      const y = datum + floor * step;
      w.box(s, e, y - 0.22, y + 0.56, 0.12, band);
      if (floor < 3) w.box(s, e, y + 3.08, y + step - 0.22, 0.14, band);
    }
    const pier: Record<number, Span> = { 22: [0, 1.9], 23: [0, 2.6], 24: [0, 2.6] };
    if (pier[i]) w.box(pier[i][0], Math.min(pier[i][1], w.len), datum + step - 0.2, roof - 1.4, 0.3, stone);
    for (const [y0, y1] of [[3.35, step - 0.22], [roof - datum - 1.75, roof - datum]]) w.box(-0.03, w.len + 0.03, datum + y0, datum + y1, 0.35, stone);
  });
  sides(upper, (w, i) => {
    // The stair window beside the north door runs through all four floors.
    if (i === 0) {
      w.glaze(5.15, 9.6, datum + 0.15, datum + 18.2, 1.5, glass);
      for (let y = 2.3; y < 18; y += 2.28) w.box(5.15, 9.6, datum + y, datum + y + 0.12, 0.15, FRAME);
    }
    const fins: Record<number, number[]> = { 34: [0.3, 2.75], 4: [4.15, 9.75], 5: [10.9], 3: [9.2], 11: [8.85] };
    for (const at of fins[i] ?? []) w.box(at - 0.17, at + 0.17, datum - 1, roof - 0.1, 0.36, stone);
  });
  sides(base, (w, i) => {
    if (i !== 22) return;
    // Round the terminal entrance: stone columns under the band.
    for (const at of [2.7, 8]) w.box(at - 0.2, at + 0.2, datum - 0.3, datum + 3.5, 0.45, stone);
  });
  const put = onGrid(buckets, roof), dark = new THREE.Color(0x6d6e6b), pale = new THREE.Color(0xe3e2dc);
  put([195.1, 544.8], 14.5, 13.2, 4.05, dark);
  put([195.1, 544.8], 14.8, 13.5, 0.16, ZINC, 4.05);
  for (const [e, n, along] of [[177, 566, 8.1], [183.8, 554.3, 9.6], [215.3, 554, 8.8]]) put([e, n], along, 2.9, 1.9, STEEL, 0.1);
  for (const [e, n] of [[170.1, 555.5], [171.4, 559.9]]) put([e, n], 1.6, 2.3, 1.15, STEEL);
  // Pale screens float around the three units, with cut corners.
  for (const [ce, cn, a, b] of [[177.4, 566.9, 6.4, 4.7], [184.6, 552.9, 7.2, 5.2], [215.5, 554.4, 6.2, 4.4]]) {
    const ring = ([[a, b - 1.8], [a - 1.8, b], [1.8 - a, b], [-a, b - 1.8], [-a, 1.8 - b], [1.8 - a, -b], [a - 1.8, -b], [a, 1.8 - b]] as Vec2[])
      .map(([u, v]): Vec2 => [ce + 0.8944 * u - 0.4472 * v, cn + 0.4472 * u + 0.8944 * v]);
    ring.forEach((p, k) => {
      const q = ring[(k + 1) % 8], long = Math.hypot(q[0] - p[0], q[1] - p[1]), at = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as const;
      addWallBox(buckets.trim, ...at, (q[1] - p[1]) / long, (p[0] - q[0]) / long, roof + 1.15, roof + 2.25, long + 0.3, 0.5, pale);
      addWallBox(buckets.trim, ...p, ...GRID, roof, roof + 1.2, 0.16, 0.16, dark);
    });
  }
}

/** EC3 shares the precast piers of its neighbours, with a rust-coloured band
 * between its two ribbons (Street View, May 2025). */
export function buildEC3(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint), { minY, maxY } = ringTerrainRange(ring, terrain);
  const datum = maxY + terrain.parkingLift, roof = datum + 8.3;
  const stone = new THREE.Color(0xe4ddce), rust = new THREE.Color(0x7a4632), glass = new THREE.Color(0x5b4f49);
  addRingWalls(buckets.panel, ring, minY - 1.2, roof, stone, 12, 12);
  addFlatCap(buckets.roof, ring, roof, ZINC);
  addRoofCoping(buckets.trim, ring, roof, 0.18, 0.19, stone);
  ring.forEach((a, i) => {
    const w = wall(buckets, a, ring[(i + 1) % ring.length]);
    if (w.len < 6) return;
    const end = w.len > 20 ? 3 : w.len > 12 ? 1.6 : 0.9;
    w.glaze(end, w.len - end, datum + 0.75, datum + 2.6, 1.5, glass);
    w.spandrel(end, w.len - end, datum + 2.7, datum + 4.5, 0.28, rust);
    w.glaze(end, w.len - end, datum + 4.6, datum + 6.5, 1.5, glass);
  });
}
