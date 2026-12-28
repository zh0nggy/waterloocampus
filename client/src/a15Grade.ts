import type { Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { landing } from "./a14Grade";
import { inA14, outward } from "./a14Site";
import { GROUND } from "./a15Levels";
import { A15_BUILDINGS, A15_DATUM, hall } from "./a15Plans";
import { a15Flights, BANKS, CREEK_WAYS, DOCK, doorAt, ENTRIES, EVEN, GRADE_CORE, GRADE_PLOT, GRADED, LEVEL_DOORS, LEVELS, MOUND, RETAINING, RING_SOUTH, SHALLOW, SLOPES } from "./a15Site";
import { pointInRing as inRing, ringTest } from "./pavement";
import type { Terrain } from "./terrain";

// Finished ground of the quarter inside Ring Road (A15). Ring Road, the courts
// and the walks lie level at the datum of the quarter. The sunken courts, the
// slope round the Physical Activities Complex and the banks follow the measured
// tables. All of it eases into the ground of the neighbours round its rim.

type Level = (x: number, z: number) => number;
const X0 = -220, X1 = 176, Z0 = -302, Z1 = 292, W = X1 - X0 + 1, D = Z1 - Z0 + 1;
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const cell = (x: number, z: number) => Math.max(0, Math.min(D - 1, Math.round(z - Z0))) * W + Math.max(0, Math.min(W - 1, Math.round(x - X0)));
const lengthOf = (line: Vec2[]) => line.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i][0], z - line[i][1]), 0);
const range = (points: Vec2[], reach = 0): [number, number, number, number] => {
  const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
  return [Math.max(X0, Math.ceil(Math.min(...xs) - reach)), Math.max(Z0, Math.ceil(Math.min(...zs) - reach)), Math.min(X1, Math.floor(Math.max(...xs) + reach)), Math.min(Z1, Math.floor(Math.max(...zs) + reach))];
};
const each = (points: Vec2[], reach: number, then: (k: number, x: number, z: number) => void) => { const [a, b, c, d] = range(points, reach); for (let z = b; z <= d; z++) for (let x = a; x <= c; x++) then((z - Z0) * W + x - X0, x, z); };
const within = (ring: Vec2[], then: (k: number, x: number, z: number) => void) => { const has = ringTest(ring); each(ring, 0, (k, x, z) => { if (has(x, z)) then(k, x, z); }); };

/** Distance to a line and metres along it, for every lattice point within reach. */
function beside(line: Vec2[], reach: number, then: (k: number, d: number, s: number) => void): number {
  const near = new Map<number, [number, number]>(); let past = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v); if (!len) continue;
    each([a, b], reach, (k, x, z) => {
      const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (len * len))), d = Math.hypot(a[0] + t * u - x, a[1] + t * v - z), old = near.get(k);
      if (d < reach && (!old || d < old[0])) near.set(k, [d, past + t * len]);
    });
    past += len;
  }
  for (const [k, [d, s]] of near) then(k, d, s);
  return past;
}
const closed = (ring: Vec2[]) => [...ring, ring[0]];
const crosses = ([a, b]: [Vec2, Vec2], x: number, z: number, u: number, v: number) => {
  const side = (p: Vec2, q: Vec2, x: number, z: number) => (q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]);
  return side(a, b, x, z) > 0 !== side(a, b, u, v) > 0 && side([x, z], [u, v], ...a) > 0 !== side([x, z], [u, v], ...b) > 0;
};

/** The value between lattice points, taken only from the near side of a wall. */
const sampled = (h: Float32Array, walls: [Vec2, Vec2][] = []): Level => {
  // The walls near each square of 8 m
  const near = new Map<number, [Vec2, Vec2][]>();
  for (const wall of walls) {
    const [a, b, c, d] = [Math.min(wall[0][0], wall[1][0]) - 1.5, Math.min(wall[0][1], wall[1][1]) - 1.5, Math.max(wall[0][0], wall[1][0]) + 1.5, Math.max(wall[0][1], wall[1][1]) + 1.5];
    for (let z = Math.floor(b / 8); z <= Math.floor(d / 8); z++) for (let x = Math.floor(a / 8); x <= Math.floor(c / 8); x++) { const key = z * 1000 + x, list = near.get(key); if (list) list.push(wall); else near.set(key, [wall]); }
  }
  return (x, z) => {
    const u = Math.max(0, Math.min(W - 1.001, x - X0)), v = Math.max(0, Math.min(D - 1.001, z - Z0)), i = Math.floor(u), j = Math.floor(v), k = j * W + i, s = u - i, t = v - j;
    const close = walls.length ? near.get(Math.floor(z / 8) * 1000 + Math.floor(x / 8)) : undefined;
    if (!close) return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + W] * (1 - s) + h[k + W + 1] * s) * t;
    let sum = 0, weight = 0;
    for (let row = 0; row < 2; row++) for (let col = 0; col < 2; col++) {
      if (close.some(wall => crosses(wall, x, z, X0 + i + col + 0.013, Z0 + j + row + 0.017))) continue;
      const w = (col ? s : 1 - s) * (row ? t : 1 - t) + 1e-6; sum += h[k + row * W + col] * w; weight += w;
    }
    return weight ? sum / weight : h[cell(x, z)];
  };
};
function blurred(from: Float32Array, r: number): Float32Array {
  const pass = (src: Float32Array, step: number, count: number, next: number, lines: number) => {
    const to = new Float32Array(src.length);
    for (let l = 0; l < lines; l++) for (let c = 0; c < count; c++) { let sum = 0; for (let q = -r; q <= r; q++) sum += src[l * next + Math.max(0, Math.min(count - 1, c + q)) * step]; to[l * next + c * step] = sum / (2 * r + 1); }
    return to;
  };
  return pass(pass(from, 1, W, W, D), W, D, 1, W);
}
/** A walk made level across, with a steady grade. It eases into the ground beside it and at both ends. */
function steady(h: Float32Array, line: Vec2[], core: number, wide: number, window: number, ends = 4): void {
  const at = sampled(h), raw: number[] = [], total = lengthOf(line); let past = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.01) continue;
    for (let s = raw.length; s <= past + len; s++) { const t = (s - past) / len; raw.push(at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); }
    past += len;
  }
  if (raw.length < 3 || Math.max(...raw) - Math.min(...raw) < 0.05) return;
  let even = raw; for (let pass = 0; pass < 2; pass++) even = even.map((_, i) => { const r = Math.min(window, i, raw.length - 1 - i); let sum = 0; for (let q = i - r; q <= i + r; q++) sum += even[q]; return sum / (2 * r + 1); });
  beside(line, wide, (k, d, s) => {
    const q = Math.min(even.length - 1.001, s), i = Math.floor(q), y = even[i] + (even[i + 1] - even[i]) * (q - i);
    h[k] += (y - h[k]) * smooth((wide - d) / (wide - core)) * smooth(s / ends) * smooth((total - s) / ends);
  });
}
/** A band of the given half width along a line. */
const band = (line: Vec2[], half: number): Vec2[] => {
  const side = (off: number): Vec2[] => line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - (b[1] - a[1]) / len * off, p[1] + (b[0] - a[0]) / len * off]; });
  return [...side(half), ...side(-half).reverse()];
};
const SOUTH_CORE = 14, SOUTH_WIDE = 25, CREEK_WIDE = 4;

export function a15Grades(terrain: Terrain, world: WorldData, others: GradeZone[]): GradeZone[] {
  if (terrain.isFlat) return others;
  const lift = terrain.parkingLift, datum = A15_DATUM - lift, tests = others.map(q => ({ has: ringTest(q.ring), level: q.level }));
  const before: GradeZone["level"] = (x, z, ground) => tests.find(q => q.has(x, z))?.level(x, z, ground) ?? ground;
  const zones: Vec2[][] = [GRADE_PLOT, band(RING_SOUTH, SOUTH_WIDE), ...CREEK_WAYS.map(w => band(w.line, w.half + CREEK_WIDE)), ...EVEN.filter(e => e[4] === "wide").map(([line, half, , room = 2.6]) => band(line, half + room))], share = new Float32Array(W * D);

  // Full inside the core, and easing out over whatever room there is up to the rim
  const rim = closed(GRADE_PLOT), core = closed(GRADE_CORE), hasCore = ringTest(GRADE_CORE);
  const off = (line: Vec2[], x: number, z: number) => { let best = Infinity; for (let i = 1; i < line.length; i++) { const [a, b] = line[i - 1], u = line[i][0] - a, v = line[i][1] - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v))); best = Math.min(best, (a + t * u - x) ** 2 + (b + t * v - z) ** 2); } return Math.sqrt(best); };
  within(GRADE_PLOT, (k, x, z) => { if (hasCore(x, z)) share[k] = 1; else { const o = off(rim, x, z), c = off(core, x, z); const t = o / (o + c); share[k] = (3 * t + smooth(t)) / 4; } });
  const south = lengthOf(RING_SOUTH);
  beside(RING_SOUTH, SOUTH_WIDE, (k, d, s) => { share[k] = Math.max(share[k], smooth((SOUTH_WIDE - d) / (SOUTH_WIDE - SOUTH_CORE)) * (1 - smooth((s - 34) / (south - 38)))); });
  // Buildings beyond the quarter keep their ground. Mathematics 4 stands on the same level as its neighbour.
  for (const b of world.buildings) if (!A15_BUILDINGS.has(b.id) && b.id !== "a16-m4" && !b.minHeight) {
    const ring = b.footprint.map(q => toSite(...q)), [a, , c] = range(ring); if (a > c || !ring.some(p => inRing(...p, GRADE_PLOT))) continue;
    // The bridge from the Davis Centre passes high over the ground beside Chemistry 2
    const from = b.id === "r8765264" ? 178 : -Infinity, under = (k: number) => k % W + X0 < from;
    const room = b.id === "w43250617" ? 12 : 5; beside(closed(ring), room + 1, (k, d) => { if (!under(k)) share[k] = Math.min(share[k], smooth((d - 1) / room)); }); within(ring, k => { if (!under(k)) share[k] = 0; });
  }
  // So does the level car park beside the University Club
  let clubLot: Vec2[] = [];
  for (const lot of world.parking ?? []) if (lot.id === "w1456613941") clubLot = lot.footprint.map(q => toSite(...q));
  if (clubLot.length) { beside(closed(clubLot), 9, (k, d) => { share[k] = Math.min(share[k], smooth((d - 4) / 5)); }); within(clubLot, k => { share[k] = 0; }); }

  // The measured ground above the datum
  let aim = new Float32Array(W * D);
  for (const { x: gx, z: gz, step, rows } of GROUND) for (let z = Math.max(Z0, gz); z <= Math.min(Z1, gz + (rows.length - 1) * step); z++) for (let x = Math.max(X0, gx); x <= Math.min(X1, gx + (rows[0].length - 1) * step); x++) {
    const u = Math.min(rows[0].length - 1.001, (x - gx) / step), v = Math.min(rows.length - 1.001, (z - gz) / step), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
    aim[(z - Z0) * W + x - X0] = (rows[j][i] * (1 - s) + rows[j][i + 1] * s) * (1 - t) + (rows[j + 1][i] * (1 - s) + rows[j + 1][i + 1] * s) * t;
  }
  const fall = ([, a, b, y0, y1]: typeof SLOPES[number], x: number, z: number) => { const u = b[0] - a[0], v = b[1] - a[1]; return y0 + (y1 - y0) * Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v))); };
  for (const [ring, part] of SHALLOW) within(ring, k => { aim[k] *= part; });
  for (const bank of BANKS) within(bank[0], (k, x, z) => { aim[k] = fall(bank, x, z) - A15_DATUM; });
  // The mound stands on the bank beside the garden
  { const has = ringTest(MOUND), edge = closed(MOUND); each(MOUND, 0, (k, x, z) => { if (has(x, z)) aim[k] += (Math.max(aim[k], 0.02) - aim[k]) * smooth(off(edge, x, z) / 5); }); }
  aim = blurred(aim, 1) as Float32Array<ArrayBuffer>;
  for (let k = 0; k < aim.length; k++) aim[k] += datum;
  for (const { kind, court, bridge, width = 2.4, points } of world.paths) {
    if (court || bridge || kind !== "footway" && kind !== "sidewalk") continue;
    const line = points.map(p => toSite(...p)); if (lengthOf(line) > 5 && line.every(p => inRing(...p, GRADE_PLOT))) steady(aim, line, width / 2 + 0.4, width / 2 + 3.2, 4);
  }

  // Ground in front of the doors, then set levels and steady slopes
  for (const entry of ENTRIES) if (!entry.steps) {
    const [a, b, c, d] = landing(entry), [u, v] = outward(entry.face), y = entry.y - 0.02 - lift, away = y - aim[cell((a + c) / 2, (b + d) / 2)], reach = Math.max(1.5, Math.abs(away) * 16);
    each([[a, b], [c, d]], reach + 1.5, (k, x, z) => {
      const gap = Math.hypot(Math.max(0, a - (u > 0 ? 1.5 : 0) - x, x - c - (u < 0 ? 1.5 : 0)), Math.max(0, b - (v > 0 ? 1.5 : 0) - z, z - d - (v < 0 ? 1.5 : 0)));
      if (gap < reach) aim[k] += (y - aim[k]) * (gap ? 1 - smooth(gap / reach) : 1);
    });
  }
  // Doors in the turned frame whose ground is level without steps
  for (const entry of ENTRIES) if (entry.frame && LEVEL_DOORS.some(([u, v]) => Math.hypot(u - entry.at[0], v - entry.at[1]) < 0.1)) {
    const { p: [x0, z0], out: [u, v] } = doorAt(entry), y = entry.y - 0.02 - lift, half = entry.width / 2 + 0.7, reach = Math.max(1.5, Math.abs(y - aim[cell(x0 + u * 1.5, z0 + v * 1.5)]) * 14);
    each([[x0, z0]], reach + half + 3, (k, x, z) => { const d = (x - x0) * u + (z - z0) * v, w = Math.abs((x - x0) * v - (z - z0) * u), gap = Math.hypot(Math.max(0, d - 2.6, -1.5 - d), Math.max(0, w - half)); if (gap < reach) aim[k] += (y - aim[k]) * (1 - smooth(gap / reach)); });
  }
  for (const [line, half, y0, y1] of GRADED) beside(line, half, (k, d, s) => { aim[k] = y0 + (y1 - y0) * s / lengthOf(line) - lift; });
  for (const slope of SLOPES) within(slope[0], (k, x, z) => { aim[k] = fall(slope, x, z) - lift; });
  // The bricks of the court ease into the side of that slope instead of meeting it at a step
  within([[-164.2, -78], [-153.6, -78], [-153.6, -65.5], [-164.2, -65.5]].map(([u, v]) => hall(u, v)), (k, x, z) => {
    const gap = fall(SLOPES[0], x, z) - lift - aim[k]; if (gap < 0) aim[k] += gap * (1 - smooth((-66 - (0.729 * z - 0.6845 * x)) / 12));
  });
  for (const [ring, y] of LEVELS) within(ring, k => { aim[k] = y - lift; });
  // The yard of the dock rises gently to meet the ramp, so that only its upper end needs a wall
  within([[-162.2, -12.2], [-150.6, -12.2], [-150.6, -2.1], [-162.2, -2.1]].map(([u, v]) => hall(u, v)), (k, x, z) => {
    const u = 0.729 * x + 0.6845 * z, v = 0.729 * z - 0.6845 * x, ramp = A15_DATUM + (DOCK - A15_DATUM) * (10.8 - v) / 23;
    aim[k] = DOCK + Math.min(0.8, ramp - DOCK) * Math.max(0, 1 - (u + 162.2) / 11.6) - lift;
  });

  const h = new Float32Array(W * D), old = new Float32Array(W * D);
  const known = new Uint8Array(W * D), look = (k: number, x: number, z: number) => { if (!known[k]) { known[k] = 1; old[k] = before(x, z, terrain.heightAt(...site(x, z))); } };
  for (const ring of zones) within(ring, look);
  // The walks over the rim are evened out from some way beyond it
  for (const ring of zones) beside(closed(ring), 14, k => look(k, X0 + k % W, Z0 + Math.floor(k / W)));
  for (let k = 0; k < h.length; k++) h[k] = share[k] ? old[k] + (aim[k] - old[k]) * share[k] : old[k];
  // Walks over the rim lie level across and climb evenly, each part that lies in it by itself
  for (const { kind, court, bridge, width, points } of world.paths) {
    if (court || bridge || !["footway", "sidewalk", "service", "cycleway", "road"].includes(kind)) continue;
    const line = points.flatMap((p, i): Vec2[] => { const a = toSite(...p); if (!i) return [a]; const o = toSite(...points[i - 1]), n = Math.max(1, Math.ceil(Math.hypot(a[0] - o[0], a[1] - o[1]) / 2)); return Array.from({ length: n }, (_, q): Vec2 => [o[0] + (a[0] - o[0]) * (q + 1) / n, o[1] + (a[1] - o[1]) * (q + 1) / n]); });
    const rimmed = (p: Vec2) => { const v = share[cell(...p)]; return p[0] > X0 && p[0] < X1 && p[1] > Z0 && p[1] < Z1 && v > 0.01 && v < 0.99 && !inA14(...site(...p)); }, wide = width ?? (kind === "road" ? 8.6 : kind === "service" ? 5 : 2.4), window = kind === "road" ? 16 : 11;
    for (let i = 0, from = -1; i <= line.length; i++) { const own = i < line.length && rimmed(line[i]); if (own && from < 0) from = i; if (!own && from >= 0) { const part = line.slice(Math.max(0, from - 3), i + 3); from = -1; if (lengthOf(part) > 6) steady(h, part, wide / 2 + 0.6, wide / 2 + 3, window, 3); } }
  }
  for (const [line, half, ys, room = 2.6, firm] of EVEN) {
    const past = line.map((_, i) => lengthOf(line.slice(0, i + 1)));
    const long = past[past.length - 1], [far, wide] = [half + room, Math.min(half + room, 2)];
    beside(line, far, (k, d, s) => { const reach = s > 0 && s < long ? far : firm === "open" ? 0 : wide; if (d >= reach) return; const i = Math.max(1, past.findIndex(p => p >= s)), t = (s - past[i - 1]) / (past[i] - past[i - 1]); const part = smooth((reach - d) / (Math.min(room, reach) - 0.2)); if (firm === true || firm === "wide") share[k] = Math.max(share[k], part * 0.5);
      h[k] += (ys[i - 1] + (ys[i] - ys[i - 1]) * t - lift - h[k]) * part * smooth(share[k] * 6); });
  }
  // The walks down to the creek leave the trail at an even slope. Their bridges stay open below.
  const spans = world.paths.filter(p => p.bridge).map(p => p.points.map(q => toSite(...q))).filter(line => line.some(p => p[0] > -140 && p[0] < -60 && p[1] > -70 && p[1] < 80)), open = new Set<number>();
  for (const line of spans) { const long = lengthOf(line); beside(line, 4, (k, _, s) => { if (s > 1.2 && s < long - 1.2) open.add(k); }); }
  for (const { line, from, fall, half } of CREEK_WAYS) beside(line, half + CREEK_WIDE, (k, d, s) => {
    const y = Math.max(old[k], datum + from - fall * s); if (open.has(k) || y <= h[k]) return;
    const part = smooth((half + CREEK_WIDE - d) / (CREEK_WIDE - 0.4)); h[k] += (y - h[k]) * part; share[k] = Math.max(share[k], part * 0.5);
  });
  // The ground runs below the treads of every stair, or it would come up through them
  for (const { x: ox, z: oz, dx, dz, width, landing: rest, top, run = 0, foot = 0, ramp } of a15Flights) {
    if (ramp || top - foot < 0.3 || run < 0.5) continue;
    const riser = (top - foot) / Math.max(1, Math.round((top - foot) / 0.17)), half = width / 2 + (Math.abs(dx * dz) > 0.1 ? 0.55 : 0.3);
    const turned = Math.abs(dx * dz) > 0.1 && rest > 3 && rest < 4 && top < A15_DATUM;
    // The ground under a turned stair keeps down a little past its foot too, where a higher level stands beside it
    if (Math.abs(dx * dz) > 0.1) each([[ox + dx * run, oz + dz * run], [ox + dx * (run + 0.9), oz + dz * (run + 0.9)]], half, (k, x, z) => { const s = (x - ox) * dx + (z - oz) * dz; if (s >= run && s < run + 0.9 && Math.abs((x - ox) * dz - (z - oz) * dx) < half) h[k] = Math.min(h[k], foot - lift); });
    if (turned) each([[ox, oz], [ox - dx * rest, oz - dz * rest]], half, (k, x, z) => { const s = (x - ox) * dx + (z - oz) * dz; if (s <= 0.05 && s > -rest && Math.abs((x - ox) * dz - (z - oz) * dx) < half) h[k] = Math.min(h[k], top - 0.06 - lift); });
    each([[ox, oz], [ox + dx * run, oz + dz * run]], half, (k, x, z) => { const s = (x - ox) * dx + (z - oz) * dz, w = Math.abs((x - ox) * dz - (z - oz) * dx); if (w < half && s > 0.05 && s < run) h[k] = Math.min(h[k], (Math.abs(dx * dz) > 0.1 && s > run - 1 ? foot : Math.max(foot, top - (top - foot) * s / run - riser * (1 - s / run))) - 0.04 - lift); });
  }

  // The walk past the University Club stops short of its level car park
  if (clubLot.length) { const keep = (k: number) => { h[k] = old[k]; share[k] = 0; }; within(clubLot, keep); beside(closed(clubLot), 1.3, keep); }

  const level = sampled(h, RETAINING), part = sampled(share);
  const plot: GradeZone["level"] = (x, z, ground) => { const p = smooth(part(x, z) * 3); if (p >= 1) return level(x, z); const base = before(x, z, ground); return p ? base + (level(x, z) - base) * p : base; };
  return [...zones.map((ring): GradeZone => ({ ring, level: plot, banks: true })), ...others];
}
