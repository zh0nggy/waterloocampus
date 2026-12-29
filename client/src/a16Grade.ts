import { EVEN_ROUTES } from "./a14Site";
import type { Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { landing } from "./a14Grade";
import { outward } from "./a14Site";
import { GROUND } from "./a16Levels";
import { A16_BUILDINGS } from "./a16Plans";
import { a16Flights, A16_LOTS, COURTS, DIRT, ENTRIES, FALLS, GRADE_PLOTS, LAUREL, LEVELS, RING_BEND, RING_EAST, RING_NORTH, RING_WEST } from "./a16Site";
import { pointInRing as inRing } from "./pavement";
import type { Terrain } from "./terrain";

// Finished ground between Columbia Street and Davis Centre (A16). Courts, lots
// and lawns follow the measured shape. Streets and walks keep a steady grade
// and stay level across, and the ground in front of a door is level with it.

type Level = (x: number, z: number) => number;
const inPlot: (x: number, z: number) => boolean = (x, z) => GRADE_PLOTS.some(ring => inRing(x, z, ring));
const X0 = -180, X1 = 322, Z0 = -450, Z1 = -20, W = X1 - X0 + 1, D = Z1 - Z0 + 1;
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const cell = (x: number, z: number) => Math.max(0, Math.min(D - 1, Math.round(z - Z0))) * W + Math.max(0, Math.min(W - 1, Math.round(x - X0)));

/** Distance to a line and metres along it, for every lattice point within reach. */
function beside(line: Vec2[], reach: number, then: (k: number, d: number, s: number) => void): number {
  const near = new Map<number, [number, number]>(); let past = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v); if (!len) continue;
    const x0 = Math.max(X0, Math.ceil(Math.min(a[0], b[0]) - reach)), x1 = Math.min(X1, Math.max(a[0], b[0]) + reach), z0 = Math.max(Z0, Math.ceil(Math.min(a[1], b[1]) - reach)), z1 = Math.min(Z1, Math.max(a[1], b[1]) + reach);
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (len * len))), d = Math.hypot(a[0] + t * u - x, a[1] + t * v - z); if (d >= reach) continue;
      const k = (z - Z0) * W + x - X0, old = near.get(k); if (!old || d < old[0]) near.set(k, [d, past + t * len]);
    }
    past += len;
  }
  for (const [k, [d, s]] of near) then(k, d, s);
  return past;
}
const lengthOf = (line: Vec2[]) => line.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i][0], z - line[i][1]), 0);

const sampled = (h: Float32Array): Level => (x, z) => {
  const u = Math.max(0, Math.min(W - 1.001, x - X0)), v = Math.max(0, Math.min(D - 1.001, z - Z0)), i = Math.floor(u), j = Math.floor(v), k = j * W + i, s = u - i, t = v - j;
  return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + W] * (1 - s) + h[k + W + 1] * s) * t;
};
function blurred(from: Float32Array, r: number): Float32Array {
  const pass = (src: Float32Array, step: number, count: number, next: number, lines: number) => {
    const to = new Float32Array(src.length);
    for (let l = 0; l < lines; l++) for (let c = 0; c < count; c++) { let sum = 0; for (let q = -r; q <= r; q++) sum += src[l * next + Math.max(0, Math.min(count - 1, c + q)) * step]; to[l * next + c * step] = sum / (2 * r + 1); }
    return to;
  };
  return pass(pass(from, 1, W, W, D), W, D, 1, W);
}
/** A line made level across, with a steady grade. It eases into the ground beside it and at both ends. */
function steady(h: Float32Array, line: Vec2[], core: number, wide: number, window: number, ends = 6, first = ends): void {
  const at = sampled(h), raw: number[] = [], total = lengthOf(line); let past = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = raw.length; s <= past + len; s++) { const t = (s - past) / len; raw.push(at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); }
    past += len;
  }
  if (raw.length < 3) return;
  let even = raw; for (let pass = 0; pass < 2; pass++) even = even.map((_, i) => { const r = Math.min(window, i, raw.length - 1 - i); let sum = 0; for (let q = i - r; q <= i + r; q++) sum += even[q]; return sum / (2 * r + 1); });
  beside(line, wide, (k, d, s) => {
    const q = Math.min(even.length - 1.001, s), i = Math.floor(q), y = even[i] + (even[i + 1] - even[i]) * (q - i), end = ends ? smooth(s / first) * smooth((total - s) / ends) : 1;
    h[k] += (y - h[k]) * smooth((wide - d) / (wide - core)) * end;
  });
}

/** The curved surface of second order that lies closest to the ground inside an outline. Lots are built this way: even, and drained to one side. */
function sheet(h: Float32Array, ring: Vec2[], use: (k: number) => boolean): Level {
  const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cz = (Math.min(...zs) + Math.max(...zs)) / 2, basis = (x: number, z: number) => { const u = (x - cx) / 60, v = (z - cz) / 60; return [1, u, v, u * u, u * v, v * v, u * u * u]; };
  const m = Array.from({ length: 7 }, () => new Array<number>(8).fill(0));
  for (let z = Math.ceil(Math.min(...zs)); z <= Math.max(...zs); z++) for (let x = Math.ceil(Math.min(...xs)); x <= Math.max(...xs); x++) { if (!inRing(x, z, ring) || !use(cell(x, z))) continue; const q = basis(x, z), y = h[cell(x, z)]; for (let i = 0; i < 7; i++) { for (let j = 0; j < 7; j++) m[i][j] += q[i] * q[j]; m[i][7] += q[i] * y; } }
  for (let i = 1; i < 7; i++) m[i][i] += i > 2 ? 40 : 0.5; // Small lots stay plane
  for (let i = 0; i < 7; i++) { let p = i; for (let r = i + 1; r < 7; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r; [m[i], m[p]] = [m[p], m[i]]; for (let r = 0; r < 7; r++) if (r !== i) { const f = m[r][i] / m[i][i]; for (let c = i; c < 8; c++) m[r][c] -= f * m[i][c]; } }
  const c = m.map((row, i) => row[7] / row[i]); return (x, z) => basis(x, z).reduce((sum, q, i) => sum + q * c[i], 0);
}

export function a16Grades(terrain: Terrain, world: WorldData, others: GradeZone[]): GradeZone[] {
  if (terrain.isFlat) return others;
  const lift = terrain.parkingLift, before = (x: number, z: number, ground: number) => others.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground;
  const old = new Float32Array(W * D), h = new Float32Array(W * D), share = new Float32Array(W * D);
  for (let z = Z0; z <= Z1; z++) for (let x = X0; x <= X1; x++) old[(z - Z0) * W + x - X0] = before(x, z, terrain.heightAt(...site(x, z)));

  // How far each point lies inside the area
  const far = 40;
  for (let z = Z0; z <= Z1; z++) for (let x = X0; x <= X1; x++) share[(z - Z0) * W + x - X0] = x > X0 && x < X1 && z > Z0 && z < Z1 && inPlot(x, z) ? far : 0;
  for (const way of [1, -1]) for (let i = 0; i < share.length; i++) {
    const k = way > 0 ? i : share.length - 1 - i; if (!share[k]) continue;
    share[k] = Math.min(share[k], (share[k - way] ?? 0) + 1, (share[k - way * W] ?? 0) + 1, (share[k - way * (W + 1)] ?? 0) + 1.414, (share[k - way * (W - 1)] ?? 0) + 1.414);
  }
  for (let k = 0; k < share.length; k++) share[k] = smooth(share[k] / 9);
  // Columbia Street and the buildings and lots of the neighbours keep their ground
  const keep = (line: Vec2[], half: number, over: number, ring?: Vec2[]) => {
    beside(line, half + over, (k, d) => { share[k] = Math.min(share[k], smooth((d - half) / over)); });
    if (ring) for (let z = Math.max(Z0, Math.ceil(Math.min(...ring.map(p => p[1])))); z <= Math.min(Z1, Math.max(...ring.map(p => p[1]))); z++) for (let x = Math.max(X0, Math.ceil(Math.min(...ring.map(p => p[0])))); x <= Math.min(X1, Math.max(...ring.map(p => p[0]))); x++) if (inRing(x, z, ring)) share[(z - Z0) * W + x - X0] = 0;
  };
  const inside = (ring: Vec2[]) => ring.some(([x, z]) => x > X0 && x < X1 && z > Z0 && z < Z1);
  for (const p of world.paths) if (p.kind === "arterial") { const line = p.points.map(q => toSite(...q)); if (inside(line)) keep(line, 7.5, 6); }
  for (const b of world.buildings) if (!A16_BUILDINGS.has(b.id) && !b.minHeight) { const ring = b.footprint.map(q => toSite(...q)); if (inside(ring)) keep([...ring, ring[0]], 1, 4, ring); }
  for (const l of world.parking ?? []) if (!A16_LOTS[l.id]) { const ring = l.footprint.map(q => toSite(...q)); if (inside(ring)) keep([...ring, ring[0]], 0.8, 5, ring); }

  // The measured ground
  const { x: gx, z: gz, step, rows } = GROUND;
  let aim = new Float32Array(W * D);
  for (let z = Z0; z <= Z1; z++) for (let x = X0; x <= X1; x++) {
    const u = Math.max(0, Math.min(rows[0].length - 1.001, (x - gx) / step)), v = Math.max(0, Math.min(rows.length - 1.001, (z - gz) / step)), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
    aim[(z - Z0) * W + x - X0] = (rows[j][i] * (1 - s) + rows[j][i + 1] * s) * (1 - t) + (rows[j + 1][i] * (1 - s) + rows[j + 1][i + 1] * s) * t - lift;
  }
  aim = blurred(blurred(aim, 2), 2) as Float32Array<ArrayBuffer>;
  for (let k = 0; k < h.length; k++) h[k] = old[k] + (aim[k] - old[k]) * share[k];

  // Streets first, then the walks between them
  const ring: Vec2[] = [...RING_WEST, ...RING_NORTH, ...RING_BEND.slice(1), ...RING_EAST.slice(1)];
  steady(h, ring, 6, 15, 22);
  const gap = new Float32Array(W * D).fill(1), edge = gap.slice(); beside(ring, 12, (k, d) => { gap[k] = smooth((d - 5) / 5); edge[k] = smooth((d - 5) / 7); }); // Doors and lots leave Ring Road as it is
  steady(h, [[14.8, -446], [14.8, -384]], 14.6, 20, 10, 6, 30); // Columbia Street falls to the east, the gate drive lies level further in
  steady(h, [[58, -181.4], [131.8, -181.9], [266, -181.8]], 5.4, 9, 12, 10);
  steady(h, LAUREL, 2.4, 6, 10);
  // Short links come first, so that the long walks they join stay level across
  const long = (p: WorldData["paths"][number]) => lengthOf(p.points);
  for (const { kind, court, bridge, width = 2.4, points } of [...world.paths].sort((p, q) => long(p) - long(q))) {
    if (court || bridge || kind !== "footway" && kind !== "sidewalk" && kind !== "cycleway") continue;
    const corners = points.map(p => toSite(...p)); if (!corners.some(p => inPlot(...p)) || lengthOf(corners) < 6) continue;
    const line = corners.flatMap((b, i): Vec2[] => { if (!i) return [b]; const a = corners[i - 1], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2) || 1; return Array.from({ length: n }, (_, q): Vec2 => [a[0] + (b[0] - a[0]) * (q + 1) / n, a[1] + (b[1] - a[1]) * (q + 1) / n]); });
    // A long walk may run on into the next area, so each part that lies in this one is graded by itself
    for (let i = 0, from = -1; i <= line.length; i++) { const own = i < line.length && share[cell(...line[i])] > 0.02; if (own && from < 0) from = i; if (!own && from >= 0) { const part = line.slice(from, i); from = -1; if (part.length > 1 && lengthOf(part) > 6) steady(h, part, width / 2 + 0.6, width / 2 + 3, 7, 5); } }
  }

  steady(h, [[284, -179.6], [306, -180]], 5.4, 8.5, 9, 3); // Out to the transit plaza

  // Lots are even from edge to edge
  for (const [id, footprint] of Object.entries(A16_LOTS)) {
    if (["w175814780", "w175814781", "w182090041"].includes(id)) continue; // Parts of a yard
    const ring = footprint.map(p => toSite(...p)), at = sheet(aim, ring, k => share[k] > 0.5), xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), out = new Map<number, number>();
    for (let z = Math.floor(Math.min(...zs)); z <= Math.max(...zs); z++) for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) if (inRing(x, z, ring)) out.set((z - Z0) * W + x - X0, 0);
    beside([...ring, ring[0]], 6, (k, d) => { if (!out.has(k)) out.set(k, d); });
    for (const [k, d] of out) { const x = k % W + X0, z = Math.floor(k / W) + Z0; h[k] += (at(x, z) - h[k]) * smooth((6 - d) / 4.8) * Math.min(1, share[k] * 3) * edge[k]; }
  }

  // The street south of the Davis Centre belongs to the next area. It keeps its level from kerb to kerb, and the ground eases up from there.
  {
    const { line, core } = EVEN_ROUTES[0], at: number[] = [];
    line.forEach((q, i) => { if (!i) return; const p = line[i - 1], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1])); for (let t = at.length ? 1 : 0; t <= n; t++) { const x = p[0] + (q[0] - p[0]) * t / n, z = p[1] + (q[1] - p[1]) * t / n; at.push(before(x, z, terrain.heightAt(...site(x, z)))); } });
    const total = lengthOf(line);
    beside(line, 16, (k, d, s) => { const q = Math.max(0, Math.min(at.length - 1.001, s / total * (at.length - 1))), i = Math.floor(q); h[k] += (at[i] + (at[i + 1] - at[i]) * (q - i) - h[k]) * smooth((16 - d) / (16 - core - 0.4)) * edge[k]; gap[k] = Math.min(gap[k], smooth((d - core - 0.2) / 5.5)); });
  }

  // Ground in front of the doors. The paving rises or falls to them at no more than about 1 in 14.
  const fixed: [[number, number, number, number], number][] = [...LEVELS];
  for (const entry of ENTRIES) if (!entry.steps) {
    const [a, b, c, d] = landing(entry), [u, v] = outward(entry.face);
    fixed.push([[a - (u > 0 ? 1.5 : 0), b - (v > 0 ? 1.5 : 0), c + (u < 0 ? 1.5 : 0), d + (v < 0 ? 1.5 : 0)], entry.y - 0.02]);
  }
  const given = new Map<number, number>();
  for (const [[a, b, c, d], y] of fixed) {
    const away = y - lift - h[cell((a + c) / 2, (b + d) / 2)], reach = Math.max(4, Math.abs(away) * 20);
    for (let z = Math.max(Z0, Math.ceil(b - reach)); z <= Math.min(Z1, d + reach); z++) for (let x = Math.max(X0, Math.ceil(a - reach)); x <= Math.min(X1, c + reach); x++) {
      const k = (z - Z0) * W + x - X0, off = Math.hypot(Math.max(0, a - x, x - c), Math.max(0, b - z, z - d)); if (off >= reach) continue;
      if (off === 0) given.set(k, y - lift);
      if (off === 0 || Math.sign(y - lift - h[k]) === Math.sign(away)) h[k] += (y - lift - h[k]) * (1 - smooth(off / reach)) * gap[k];
    }
  }
  for (const { box: [a, b, c, d], along, from, to } of FALLS) for (let z = Math.ceil(b - 1.5); z <= d + 1.5; z++) for (let x = Math.ceil(a - 1.5); x <= c + 1.5; x++) {
    const t = Math.max(0, Math.min(1, along === "x" ? (x - a) / (c - a) : (z - b) / (d - b))), off = Math.hypot(Math.max(0, a - x, x - c), Math.max(0, b - z, z - d)), k = (z - Z0) * W + x - X0; h[k] += (from + (to - from) * t - lift - h[k]) * smooth((1.5 - off) / 1.5); if (off === 0) given.set(k, h[k]);
  }
  // Courts, yards and drives settle between the streets and the doors, as evenly as both allow
  {
    const open = new Uint8Array(W * D), fast = new Uint8Array(W * D), aimed = h.slice();
    for (const { ring, lawns, color, road, street } of COURTS) { if (street || !road && (color === undefined || color === DIRT)) continue;
      const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]); for (let z = Math.floor(Math.min(...zs)) - 3; z <= Math.max(...zs) + 3; z++) for (let x = Math.floor(Math.min(...xs)) - 3; x <= Math.max(...xs) + 3; x++) if ([[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]].some(([u, v]) => inRing(x + u, z + v, ring) && !lawns?.some(l => inRing(x + u, z + v, l)))) open[cell(x, z)] = 1; }
    beside(ring, 5.2, k => { fast[k] = 1; }); for (const k of given.keys()) fast[k] = 1; for (const footprint of Object.values(A16_LOTS)) { const lot = footprint.map(p => toSite(...p)); if (lot.length < 5) continue; const xs = lot.map(p => p[0]), zs = lot.map(p => p[1]); for (let z = Math.ceil(Math.min(...zs)); z <= Math.max(...zs); z++) for (let x = Math.ceil(Math.min(...xs)); x <= Math.max(...xs); x++) if (inRing(x, z, lot)) fast[cell(x, z)] = 1; }
    const points: number[] = []; for (let k = 0; k < open.length; k++) if (open[k] && !fast[k] && share[k] > 0.9) points.push(k);
    for (let pass = 0; pass < 160; pass++) for (const k of points) { const y = (h[k - 1] + h[k + 1] + h[k - W] + h[k + W] + aimed[k] * 0.02) / 4.02; h[k] += (y - h[k]) * 1.6; }
  }
  for (const [k, y] of given) h[k] = y;
  // The ground runs below the treads of every stair, or it would come up through them
  const now = sampled(h);
  for (const { x: ox, z: oz, dx, dz, width, top, run, foot: low, ramp } of a16Flights) {
    const long = run ?? Math.max(0.3, (top - now(ox + dx * 1.5, oz + dz * 1.5) - lift) / 0.17 * 0.3), foot = low ?? now(ox + dx * long, oz + dz * long) + lift; if (ramp || top - foot < 0.5) continue;
    const riser = (top - foot) / Math.max(1, Math.round((top - foot) / 0.17)), half = width / 2 + 0.3, u = [ox - Math.abs(dz) * half, oz - Math.abs(dx) * half, ox + dx * long + Math.abs(dz) * half, oz + dz * long + Math.abs(dx) * half];
    for (let z = Math.ceil(Math.min(u[1], u[3])); z <= Math.max(u[1], u[3]); z++) for (let x = Math.ceil(Math.min(u[0], u[2])); x <= Math.max(u[0], u[2]); x++) { const s = (x - ox) * dx + (z - oz) * dz, k = cell(x, z); if (s > 0.05 && s < long) h[k] = Math.min(h[k], top - (top - foot) * s / long - riser - 0.05); }
  }

  const level = sampled(h), part = sampled(share);
  const plot: GradeZone["level"] = (x, z, ground) => { const base = before(x, z, ground); return base + (level(x, z) - base) * smooth(part(x, z) * 3); };
  return [...GRADE_PLOTS.map((ring): GradeZone => ({ ring, level: plot })), ...others];
}

/** West of the lane beside the Davis Centre the next area ends in the middle of the street. The street keeps one level from kerb to kerb, and the lawn north of it eases down to that. */
function streetSouth(terrain: Terrain, others: GradeZone[]): GradeZone[] {
  const { line, core } = EVEN_ROUTES[0], street = others.find(q => inRing(185, -21.1, q.ring)); if (!street) return [];
  const middle = (x: number) => { const i = Math.max(1, line.findIndex(p => p[0] >= x)), a = line[i - 1], b = line[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); };
  const ring: Vec2[] = [[142, -34], [196, -34], [196, -21.3], [171.6, -20.9], [142, -20.7]];
  return [{ ring, level: (x, z, ground) => {
    const base = others.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground, m = middle(x), part = smooth((13 - Math.abs(z - m)) / (13 - core - 0.6)) * smooth((x - 142) / 12) * smooth((196 - x) / 8);
    return part > 0 ? base + (street.level(x, m, terrain.heightAt(...site(x, m))) - base) * part : base;
  } }];
}

/** Where this area meets the next one, the two grounds leave small hollows. Inside these outlines the ground spans evenly from edge to edge. */
const SEAMS: Vec2[][] = [
  [[-34, -269], [-11, -269], [-11, -239], [-34, -239]], // Passage from the lot of the health building to the trail
  [[55, -187], [76, -187], [76, -169], [55, -169]], // William Tutte Way behind the building site
  [[158, -114], [180, -114], [180, -27.3], [166, -27.3], [166, -41.5], [161.4, -43.5], [161.4, -51.8], [168.6, -52], [168.6, -62], [166.4, -64], [166.4, -94], [158, -100]], // Lane beside the Davis Centre
  [[-77, -287], [-62, -284], [-60, -271], [-76, -272]], [[-135, -277], [-119, -279], [-119, -264], [-135, -264]], // Path 3 West beside the health expansion
];
export function a16Seams(terrain: Terrain, grounds: GradeZone[]): GradeZone[] {
  if (terrain.isFlat) return grounds;
  const others = [...streetSouth(terrain, grounds), ...grounds];
  const before = (x: number, z: number, ground: number) => others.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground;
  return [...SEAMS.map((ring): GradeZone => {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), x0 = Math.floor(Math.min(...xs)) - 2, z0 = Math.floor(Math.min(...zs)) - 2, w = Math.ceil(Math.max(...xs)) + 3 - x0, d = Math.ceil(Math.max(...zs)) + 3 - z0;
    const y = new Float32Array(w * d), free: number[] = [];
    for (let k = 0; k < y.length; k++) { const x = x0 + k % w, z = z0 + Math.floor(k / w); y[k] = before(x, z, terrain.heightAt(...site(x, z))); if (inRing(x, z, ring)) free.push(k); }
    for (let pass = 0; pass < 300; pass++) for (const k of free) y[k] += ((y[k - 1] + y[k + 1] + y[k - w] + y[k + w]) / 4 - y[k]) * 1.7;
    const near = (x: number, z: number) => Math.min(...ring.map((a, i) => { const b = ring[(i + 1) % ring.length], long = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (z - a[1]) * (b[1] - a[1])) / long)); return Math.hypot(a[0] + (b[0] - a[0]) * t - x, a[1] + (b[1] - a[1]) * t - z); }));
    return { ring, level: (x, z, ground) => {
      const u = x - x0, v = z - z0, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, k = j * w + i, span = (y[k] * (1 - s) + y[k + 1] * s) * (1 - t) + (y[k + w] * (1 - s) + y[k + w + 1] * s) * t, part = smooth(near(x, z) / 1.5);
      if (part >= 1) return span; const base = before(x, z, ground); return base + (span - base) * part;
    } };
  }), ...others];
}
