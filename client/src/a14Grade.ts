import type { Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { MEASURED } from "./a14Levels";
import { A14_BUILDINGS, A14_DATUM, A14_PLANS, BURIED } from "./a14Plans";
import { a14Flights, A14_LOTS, A14_YARD, COURTS, DUG, ENTRIES, EVEN_ROUTES, GRADED, GRADE_PLOT, LANDING_EAST, LAUREL_TRAIL, LEVELS, outward, POOLS, quadLevel, RETAINING, SPOTS, STAIR_SLOPES, CURB_NORTH, TRAIL_NORTH, TRAIL_SEAM, type Court } from "./a14Site";
import type { Terrain } from "./terrain";
import { pointInRing as inRing } from "./pavement";

// Finished ground from the library to Ring Road (A14). The heights follow the
// survey, averaged so that no court or lawn ripples. Walks keep a steady grade
// and stay level across. The ground in front of every door is level with it, and
// where steps join two levels both landings are level too.

type Level = (x: number, z: number) => number;
type Box = [number, number, number, number];
const X0 = -10, X1 = 410, Z0 = -32, Z1 = 324, W = X1 - X0 + 1, D = Z1 - Z0 + 1;
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
/** Whether a point lies beyond either end of a line. */
const beyond = (x: number, z: number, line: Vec2[], by = 1.2): boolean => ([[line[0], line[1]], [line[line.length - 1], line[line.length - 2]]]).some(([a, b]) => { const u = a[0] - b[0], v = a[1] - b[1]; return ((x - a[0]) * u + (z - a[1]) * v) / Math.hypot(u, v) > by; });
/** Distance to a line and metres along it. */
function onLine(x: number, z: number, line: Vec2[]): { d: number; s: number } {
  let best = { d: Infinity, s: 0 }, past = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v), t = len ? Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (len * len))) : 0, d = Math.hypot(a[0] + t * u - x, a[1] + t * v - z);
    if (d < best.d) best = { d, s: past + t * len };
    past += len;
  }
  return best;
}
const closed = (ring: Vec2[]): Vec2[] => [...ring, ring[0]];
/** Bounds of a ring on the lattice. */
const boxOf = (ring: Vec2[], r: number): Box => [Math.max(X0, Math.min(...ring.map(p => p[0])) - r), Math.max(Z0, Math.min(...ring.map(p => p[1])) - r), Math.min(X1, Math.max(...ring.map(p => p[0])) + r), Math.min(Z1, Math.max(...ring.map(p => p[1])) + r)];
const within = ([a, b, c, d]: Box, x: number, z: number) => x >= a && x <= c && z >= b && z <= d;
const crosses = ([a, b]: [Vec2, Vec2], x: number, z: number, u: number, v: number): boolean => {
  const side = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, [x, z]) * side(a, b, [u, v]) < 0 && side([x, z], [u, v], a) * side([x, z], [u, v], b) < 0;
};
/** Fill the lattice points a ring covers. */
const each = (ring: Vec2[], reach: number, then: (k: number, x: number, z: number) => void) => {
  const [a, b, c, d] = boxOf(ring, reach).map(Math.round), edge = closed(ring);
  for (let z = Math.max(Z0, b); z <= Math.min(Z1, d); z++) for (let x = Math.max(X0, a); x <= Math.min(X1, c); x++)
    if (inRing(x, z, ring) || reach > 0 && onLine(x, z, edge).d < reach) then((z - Z0) * W + x - X0, x, z);
};

/** A measured level between the points of a grid, and how far it counts. It fades out over one square beside the grid and its gaps. */
const measured: ((x: number, z: number) => { y: number; part: number } | null)[] = MEASURED.map(({ x: xs, z: zs, y }) => (x, z) => {
  const past = Math.max(xs[0] - x, x - xs[xs.length - 1], zs[0] - z, z - zs[zs.length - 1], 0), fade = xs[1] - xs[0]; if (past >= fade) return null;
  const find = (list: number[], v: number): [number, number] => { const i = Math.max(0, Math.min(list.length - 2, list.filter(q => q <= v).length - 1)); return [i, Math.max(0, Math.min(1, (v - list[i]) / (list[i + 1] - list[i])))]; };
  const [i, s] = find(xs, x), [j, t] = find(zs, z); let sum = 0, weight = 0;
  for (const [a, b, w] of [[i, j, (1 - s) * (1 - t)], [i + 1, j, s * (1 - t)], [i, j + 1, (1 - s) * t], [i + 1, j + 1, s * t]]) { const v = y[b][a]; if (v !== null) { sum += v * w; weight += w; } }
  return weight > 0.01 ? { y: sum / weight, part: smooth(weight) * (1 - smooth(past / fade)) } : null;
});

/** Ground in front of a door, level over the width of the door and two metres out. */
export const landing = ({ at: [x, z], face, width }: { at: Vec2; face: "N" | "E" | "S" | "W"; width: number }, deep = 2.4): Box => {
  const [u, v] = outward(face), half = width / 2 + 1;
  return u ? [Math.min(x, x + u * deep), z - half, Math.max(x, x + u * deep), z + half] : [x - half, Math.min(z, z + v * deep), x + half, Math.max(z, z + v * deep)];
};

/** Finished lattice, and the points across a retaining wall from their neighbours. */
function settled(terrain: Terrain, world: WorldData, share: Float32Array): Float32Array {
  const lots = Object.values(A14_LOTS), yard = (world.parking ?? []).find(l => l.id === A14_YARD)?.footprint.map(p => toSite(...p));
  const lift = terrain.parkingLift, aim = new Float32Array(W * D), built = new Uint8Array(W * D);
  for (const { volumes } of Object.values(A14_PLANS)) for (const { ring, from } of volumes) if (from <= BURIED) each(ring, 0, k => { built[k] = 1; });
  // The survey averaged over about 7 m, leaving out the ground hidden by buildings
  const raw = new Float32Array(W * D);
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) raw[j * W + i] = terrain.surveyAt(...site(X0 + i, Z0 + j)) - lift;
  const apart = (x: number, z: number, u: number, v: number) => RETAINING.some(w => crosses(w, x + 0.01, z + 0.01, u + 0.01, v + 0.01));
  let sum = raw.map((h, k) => built[k] ? h * 0.02 : h), weight = Float32Array.from(built, b => b ? 0.02 : 1);
  const blur = (from: Float32Array, step: number, count: number, next: number, lines: number): Float32Array<ArrayBuffer> => {
    const to = new Float32Array(from.length), r = 2;
    for (let l = 0; l < lines; l++) for (let c = 0; c < count; c++) { let s = 0; for (let q = -r; q <= r; q++) s += from[l * next + Math.max(0, Math.min(count - 1, c + q)) * step]; to[l * next + c * step] = s / (2 * r + 1); }
    return to;
  };
  for (let pass = 0; pass < 3; pass++) { sum = blur(blur(sum, 1, W, W, D), W, D, 1, W); weight = blur(blur(weight, 1, W, W, D), W, D, 1, W); }
  for (let k = 0; k < aim.length; k++) aim[k] = sum[k] / weight[k];

  for (const [[a, b, c, d], y] of DUG) for (let z = b - 6; z <= d + 6; z++) for (let x = a - 6; x <= c + 6; x++) { const k = (z - Z0) * W + x - X0 | 0; if (aim[k] > y - lift) aim[k] += (y - lift - aim[k]) * (1 - smooth(Math.hypot(Math.max(0, a - x, x - c), Math.max(0, b - z, z - d)) / 6)); }

  // West of Physics and in the narrow bank beside EIT the measured levels take the place of the survey
  const known = new Uint8Array(W * D);
  for (let z = Z0; z <= Z1; z++) for (let x = X0; x <= X1; x++) if (inRing(x, z, GRADE_PLOT)) for (const at of measured) { const m = at(x, z), k = (z - Z0) * W + x - X0; if (m && m.part > 0.9) known[k] = 1; if (m) aim[k] += (m.y + A14_DATUM - lift - aim[k]) * m.part; }

  // Levels read at single places move the ground round them. Between two of them the change is shared, and it fades out over 14 m.
  const spots = SPOTS.map(([x, z, y]) => [x, z, y + A14_DATUM - lift - aim[(Math.round(z) - Z0) * W + Math.round(x) - X0]]), reach = 14;
  const nearSpots = new Map<number, [weight: number, sum: number, nearest: number]>();
  for (const [x, z, change] of spots) for (let j = Math.max(Z0, Math.ceil(z - reach)); j <= Math.min(Z1, z + reach); j++) for (let i = Math.max(X0, Math.ceil(x - reach)); i <= Math.min(X1, x + reach); i++) {
    const r = Math.max(0.3, Math.hypot(i - x, j - z)); if (r >= reach || apart(x, z, i, j)) continue;
    const k = (j - Z0) * W + i - X0, w = ((reach - r) / r) ** 2, old = nearSpots.get(k) ?? [0, 0, reach]; nearSpots.set(k, [old[0] + w, old[1] + w * change, Math.min(old[2], r)]);
  }
  for (const [k, [w, total, r]] of nearSpots) aim[k] += total / w * smooth((reach - r) / 9);

  // Levels that are given: landings, thresholds and pools
  const fixed = new Float32Array(W * D).fill(NaN), give = ([a, b, c, d]: Box, y: number) => { for (let z = Math.ceil(b); z <= d; z++) for (let x = Math.ceil(a); x <= c; x++) if (x >= X0 && x <= X1 && z >= Z0 && z <= Z1) fixed[(z - Z0) * W + x - X0] = y - lift; };
  for (const entry of ENTRIES) if (!entry.steps) {
    const box = landing(entry), [a, b, c, d] = box, [u, v] = outward(entry.face), y = entry.y - 0.02 - lift;
    give([a - (u > 0 ? 1.5 : 0), b - (v > 0 ? 1.5 : 0), c + (u < 0 ? 1.5 : 0), d + (v < 0 ? 1.5 : 0)], entry.y - 0.02);
    // The paving rises or falls to the door at no more than about 1 in 14
    const [x, z] = [(a + c) / 2, (b + d) / 2], away = y - aim[(Math.round(z) - Z0) * W + Math.round(x) - X0], reach = Math.max(4, Math.abs(away) * 18);
    for (let j = Math.ceil(b - reach); j <= d + reach; j++) for (let i = Math.ceil(a - reach); i <= c + reach; i++) {
      const k = (j - Z0) * W + i - X0, gap = Math.hypot(Math.max(0, a - i, i - c), Math.max(0, b - j, j - d));
      if (i >= X0 && i <= X1 && j >= Z0 && j <= Z1 && gap < reach) aim[k] += (y - aim[k]) * (1 - smooth(gap / reach)) * (Math.sign(y - aim[k]) === Math.sign(away) ? 1 : 0);
    }
  }
  for (const [box, y] of LEVELS) give(box, y);
  for (let z = 229; z <= 264; z++) for (let x = 32; x <= 57; x++) { const k = (z - Z0) * W + x - X0; if (Number.isNaN(fixed[k])) fixed[k] = quadLevel(x, z) + A14_DATUM - lift; }

  // A steady profile along each lane and walk
  const h = aim.slice(), pull = new Float32Array(W * D).fill(0.03);
  const cell: Level = (x, z) => { const k = Math.max(0, Math.min(D - 1, Math.round(z - Z0))) * W + Math.max(0, Math.min(W - 1, Math.round(x - X0))); return Number.isNaN(fixed[k]) ? aim[k] : fixed[k]; };
  for (let k = 0; k < built.length; k++) if (built[k]) pull[k] = 0.004;
  const level: Court[] = [...COURTS, { ring: LANDING_EAST }];
  for (const { ring, road } of level) each(ring, 0.6, k => { if (!built[k]) pull[k] = road ? 0.14 : 0.1; });
  for (const [k, [, , r]] of nearSpots) if (!built[k] && r < 4) pull[k] = Math.max(pull[k], 0.6 * (1 - r / 5));
  for (const ring of lots) each(ring.map(p => toSite(...p)), 0.8, k => { pull[k] = 0.12; });
  const best = new Float32Array(W * D);
  for (const { kind, width = kind === "service" ? 5.2 : 2.1, court, bridge, points: line } of world.paths) {
    const winds = line.every(p => { const [x, z] = toSite(...p); return x > 138 && x < 160 && z > 236 && z < 258; }); // Round the hill of the Graduate House
    if (court && !winds || bridge || kind !== "footway" && kind !== "service" || line.length < 2) continue;
    const points = line.map(p => toSite(...p)); if (!points.some(([x, z]) => x > X0 && x < X1 && z > Z0 && z < Z1)) continue;
    const half = width / 2 + (kind === "service" ? 0.4 : 0.6), raw: number[] = [];
    let past = 0;
    for (let i = 1, s = 0; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (; s <= past + len || i === points.length - 1 && s < past + len + 1; s++) { const t = Math.min(1, (s - past) / len); raw.push(cell(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); }
      past += len;
    }
    const reach = kind === "service" ? 9 : 4, level = raw.map((_, s) => { let sum = 0, w = 0; for (let q = -reach; q <= reach; q++) { if (s + q < 0 || s + q >= raw.length || s - q < 0 || s - q >= raw.length) continue; const g = 1 - Math.abs(q) / (reach + 1); sum += raw[s + q] * g; w += g; } return sum / w; });
    const [a, b, c, d] = boxOf(points, half).map(Math.round);
    for (let z = b; z <= d; z++) for (let x = a; x <= c; x++) {
      const k = (z - Z0) * W + x - X0; if (built[k]) continue;
      const { d: off, s } = onLine(x, z, points); if (off > half) continue;
      const g = (1.2 - off / half) * (kind === "service" ? 2 : 1); if (g <= best[k]) continue;
      const q = Math.min(level.length - 1.001, Math.max(0, s)), m = Math.floor(q), y = level[m] + ((level[m + 1] ?? level[m]) - level[m]) * (q - m);
      best[k] = g; aim[k] = h[k] = y; pull[k] = 0.2;
    }
  }
  for (const { ring, lawns } of level) each(ring, 0, (k, x, z) => { if (!built[k] && !best[k] && !lawns?.some(l => inRing(x, z, l))) best[k] = 0.01; });
  // Where walks and courts meet they share one level. None climbs more than about 1 in 10 unless both ends are given.
  const walk = [...best.keys()].filter(k => best[k] > 0 && k % W > 0 && k % W < W - 1 && k >= W && k < W * (D - 1)), held = (k: number) => share[k] < 0.02 || !Number.isNaN(fixed[k]);
  const beside = walk.map(k => [k - 1, k + 1, k - W, k + W].filter(q => (best[q] > 0 || !Number.isNaN(fixed[q])) && !apart(X0 + k % W, Z0 + Math.floor(k / W), X0 + q % W, Z0 + Math.floor(q / W))));
  for (const k of walk) if (!Number.isNaN(fixed[k])) h[k] = fixed[k]; else if (share[k] < 0.02) h[k] = known[k] ? aim[k] : raw[k];
  for (let pass = 0; pass < 700; pass++) for (let i = 0; i < walk.length; i++) {
    const at = pass % 2 ? walk.length - 1 - i : i, k = walk[at]; if (held(k)) continue;
    const near = beside[at]; if (!near.length) continue;
    if (pass % 14 === 0 && pass < 420) h[k] += ((near.reduce((t, q) => t + (Number.isNaN(fixed[q]) ? h[q] : fixed[q]), 0) / near.length) - h[k]) * 0.6;
    let lo = -Infinity, hi = Infinity; for (const q of near) { const y = Number.isNaN(fixed[q]) ? h[q] : fixed[q]; lo = Math.max(lo, y - 0.085); hi = Math.min(hi, y + 0.085); }
    if (lo > hi) h[k] += ((lo + hi) / 2 - h[k]) * 0.8; else if (h[k] < lo) h[k] += (lo - h[k]) * 0.6; else if (h[k] > hi) h[k] += (hi - h[k]) * 0.6;
  }
  for (const k of walk) aim[k] = h[k];
  for (const [line, half, y0, y1] of GRADED) {
    const len = onLine(...line[line.length - 1], line).s, [a, b, c, d] = boxOf(line, half).map(Math.round);
    for (let z = b; z <= d; z++) for (let x = a; x <= c; x++) { const { d: off, s } = onLine(x, z, line), k = (z - Z0) * W + x - X0; if (off > half || !Number.isNaN(fixed[k]) || beyond(x, z, line)) continue; aim[k] = h[k] = y0 + (y1 - y0) * s / len - lift; pull[k] = 0.5; }
  }
  // A lot is one even plane, fitted to its ground without the foot of a bank
  for (const ring of lots) {
    const cells: [number, number, number][] = []; each(ring.map(p => toSite(...p)), 0.9, (k, x, z) => cells.push([k, x, z]));
    let used = cells, plane: number[] = [0, 0, 0];
    for (let pass = 0; pass < 6; pass++) {
      const m = [0, 0, 0, 0, 0, 0], r = [0, 0, 0], [ox, oz] = [cells[0][1], cells[0][2]];
      for (const [k, x, z] of used) { const v = [1, x - ox, z - oz]; r.forEach((_, i) => r[i] += v[i] * aim[k]); [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]].forEach(([i, j], q) => m[q] += v[i] * v[j]); }
      const [a, b, c, d, e, f] = m, A = d * f - e * e, B = c * e - b * f, C = b * e - c * d, det = a * A + b * B + c * C;
      plane = [(A * r[0] + B * r[1] + C * r[2]) / det, (B * r[0] + (a * f - c * c) * r[1] + (b * c - a * e) * r[2]) / det, (C * r[0] + (b * c - a * e) * r[1] + (a * d - b * b) * r[2]) / det];
      const flat = plane, over = (([k, x, z]: [number, number, number]) => aim[k] - flat[0] - flat[1] * (x - ox) - flat[2] * (z - oz));
      if (pass < 5) used = cells.filter(q => Math.abs(over(q)) < 0.2); else for (const q of cells) if (Number.isNaN(fixed[q[0]])) fixed[q[0]] = aim[q[0]] - over(q);
    }
  }
  // The yard climbs evenly from the drive on its west to the walk on its east
  if (yard) each(yard, 0.9, (k, x, z) => { if (Number.isNaN(fixed[k])) fixed[k] = -1.22 + 0.045 * (x - 23) + 0.0075 * (z - 96); });
  for (let k = 0; k < h.length; k++) if (!Number.isNaN(fixed[k])) h[k] = fixed[k];
  // Points that a wall parts do not pull on each other
  const parted = new Array<number[] | undefined>(h.length);
  for (const [a, b] of RETAINING) for (const [k, x, z] of (() => { const list: [number, number, number][] = []; each([[a[0] - 2, a[1] - 2], [b[0] + 2, a[1] - 2], [b[0] + 2, b[1] + 2], [a[0] - 2, b[1] + 2]], 0, (k, x, z) => list.push([k, x, z])); return list; })())
    parted[k] = [[-1, 0], [1, 0], [0, -1], [0, 1]].filter(([u, v]) => !apart(x, z, x + u, z + v)).map(([u, v]) => k + v * W + u);
  for (let pass = 0; pass < 220; pass++) for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) {
    const k = j * W + i; if (fixed[k] === fixed[k]) continue;
    const beside = parted[k], mean = beside ? beside.reduce((s, q) => s + h[q], 0) / beside.length : (h[k - 1] + h[k + 1] + h[k - W] + h[k + W]) / 4, p = pull[k];
    h[k] += (p > 0.05 ? 1.2 : 1.6) * (mean + p * (aim[k] - mean) - h[k]);
  }
  // The ground runs below the treads of every stair, or it would come up through them, but not below its foot, where the paving would dip in front of the last step
  for (const flight of a14Flights) {
    const { x: ox, z: oz, dx, dz, width, top, run, foot: given } = flight, slope = STAIR_SLOPES.includes(flight), ramp = flight.ramp && !slope;
    const at = (x: number, z: number) => h[Math.max(0, Math.min(D - 1, Math.round(z - Z0))) * W + Math.max(0, Math.min(W - 1, Math.round(x - X0)))] + lift;
    const long = run ?? Math.max(0.3, (top - at(ox + dx * 1.5, oz + dz * 1.5)) / 0.17 * 0.3), foot = given ?? at(ox + dx * long, oz + dz * long); if (ramp || top - foot < 0.5) continue;
    const riser = slope ? 0 : (top - foot) / Math.max(1, Math.round((top - foot) / 0.17)), half = width / 2 + (slope ? 0 : 0.3), u = [ox - Math.abs(dz) * half, oz - Math.abs(dx) * half, ox + dx * long + Math.abs(dz) * half, oz + dz * long + Math.abs(dx) * half];
    for (let z = Math.ceil(Math.min(u[1], u[3])); z <= Math.max(u[1], u[3]); z++) for (let x = Math.ceil(Math.min(u[0], u[2])); x <= Math.max(u[0], u[2]); x++) {
      const s = (x - ox) * dx + (z - oz) * dz, k = (z - Z0) * W + x - X0; if (s > 0.05 && s < long) h[k] = Math.min(h[k], Math.max(foot - lift, top - (top - foot) * s / long - riser - 0.05));
    }
  }
  for (const [a, b, c, d] of POOLS) for (let z = Math.ceil(b); z <= d; z++) for (let x = Math.ceil(a); x <= c; x++) h[(z - Z0) * W + x - X0] -= 0.1;
  return h;
}

/** The value between lattice points, taken only from the near side of a wall. */
const sampled = (h: Float32Array, walls: [Vec2, Vec2][] = []): Level => (x, z) => {
  const u = Math.max(0, Math.min(W - 1.001, x - X0)), v = Math.max(0, Math.min(D - 1.001, z - Z0)), i = Math.floor(u), j = Math.floor(v), k = j * W + i, s = u - i, t = v - j;
  // Most samples have no nearby wall. Keep the same weights and order without allocating corners.
  let beside: [Vec2, Vec2][] | undefined;
  for (const wall of walls) {
    const a = wall[0], b = wall[1];
    if (x > Math.min(a[0], b[0]) - 1.5 && x < Math.max(a[0], b[0]) + 1.5 &&
        z > Math.min(a[1], b[1]) - 1.5 && z < Math.max(a[1], b[1]) + 1.5) (beside ??= []).push(wall);
  }
  let sum = 0, weight = 0;
  for (let row = 0; row < 2; row++) for (let col = 0; col < 2; col++) {
    if (beside && beside.some(wall => crosses(wall, x, z, X0 + i + col + 0.01, Z0 + j + row + 0.01))) continue;
    const w = (col ? s : 1 - s) * (row ? t : 1 - t) + 1e-6;
    sum += h[k + row * W + col] * w;
    weight += w;
  }
  return weight ? sum / weight : h[k];
};

/** A route level across with a steady grade, which eases into the ground on both sides. It can dip where a walk comes down to a crossing. */
function strip(terrain: Terrain, base: (x: number, z: number, ground: number) => number, line: Vec2[], core: number, west: number, east: number, falls: [number, number, number][] = [], coreEast = core, reach = 8, spread: (z: number) => [number, number] = () => [west, east], hold?: { at: Vec2; y: number; half: number }): GradeZone {
  const side = (left: number): Vec2[] => line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]); return [p[0] - (b[1] - a[1]) / len * left, p[1] + (b[0] - a[0]) / len * left]; });
  const raw: number[] = []; let past = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = raw.length; s <= past + len; s++) { const t = (s - past) / len; const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t; raw.push(base(x, z, terrain.heightAt(...site(x, z)))); }
    past += len;
  }
  let even = raw; for (let pass = 0; pass < 2; pass++) even = even.map((_, i) => { const r = Math.min(reach, i, raw.length - 1 - i), part = even.slice(i - r, i + r + 1); return part.reduce((a, v) => a + v, 0) / part.length; });
  const dips = falls.map(([x, z, by]) => [onLine(x, z, line).s, by]);
  even = even.map((h, s) => dips.reduce((y, [at, by]) => y - by * smooth(1.15 - Math.abs(s - at) / 26), h));
  // A level stretch, for a landing beside the line
  if (hold) { const at = onLine(...hold.at, line).s; even = even.map((h, s) => h + (hold.y - h) * smooth((hold.half + 5 - Math.abs(s - at)) / 5)); }
  const road = [...line, ...side(west).reverse()];
  return { ring: [...side(west), ...side(-east).reverse()], level: (x, z, old) => {
    const ground = base(x, z, old), { d, s } = onLine(x, z, line), onWest = inRing(x, z, road), wide = spread(z)[onWest ? 0 : 1], flat = onWest ? core : coreEast, k = Math.min(even.length - 1.001, s), i = Math.floor(k), t = smooth((wide - d) / (wide - flat)) * smooth(s / 6) * smooth((past - s) / 6);
    return ground + (even[i] + (even[i + 1] - even[i]) * (k - i) - ground) * t;
  } };
}

export function a14Grades(terrain: Terrain, world: WorldData): GradeZone[] {
  if (terrain.isFlat) return [];
  const rim = closed(GRADE_PLOT), share = new Float32Array(W * D);
  each(GRADE_PLOT, 0, (k, x, z) => { share[k] = smooth(onLine(x, z, rim).d / 9); });
  // The streets round the quarter and the buildings beyond it keep their ground
  // except Ring Road, its sidewalk and the trail past Engineering 3 and Carl Pollock Hall, which are graded with the quarter.
  const graded = (x: number, z: number) => x > 302 ? smooth((z - 4) / 12) * smooth((264 - z) / 12) : 0;
  const keep = (line: Vec2[], ring: Vec2[] | undefined, half: number, over: number, street = false) => { const box = boxOf(line, half + over).map(Math.round); for (let z = Math.max(Z0, box[1]); z <= Math.min(Z1, box[3]); z++) for (let x = Math.max(X0, box[0]); x <= Math.min(X1, box[2]); x++) { const k = (z - Z0) * W + x - X0; if (share[k]) share[k] = Math.min(share[k], ring && inRing(x, z, ring) ? 0 : Math.max(street ? graded(x, z) : 0, smooth((onLine(x, z, line).d - half) / over))); } };
  for (const p of world.paths) if (p.kind === "arterial" || p.kind === "road" || p.kind === "cycleway" || p.kind === "sidewalk") { const line = p.points.map(q => toSite(...q)); if (line.some(([x, z]) => x > X0 - 60 && x < X1 + 60 && z > Z0 - 60 && z < Z1 + 60)) keep(line, undefined, p.kind === "road" ? 5 : p.kind === "arterial" ? 7.5 : 2, 6, p.kind !== "arterial"); }
  for (const l of world.parking ?? []) if (!A14_LOTS[l.id] && l.id !== A14_YARD) { const ring = l.footprint.map(q => toSite(...q)); if (ring.some(([x, z]) => inRing(x, z, GRADE_PLOT))) keep(closed(ring), ring, 0.8, 5); }
  const free = share.slice();
  for (const b of world.buildings) if (!A14_BUILDINGS.has(b.id) && b.id !== "w43250619" /* the lecture hall, which opens onto the quad */ && !b.minHeight) { const ring = b.footprint.map(q => toSite(...q)); if (ring.some(([x, z]) => x > X0 && x < X1 && z > Z0 && z < Z1)) keep(closed(ring), ring, 1.5, 5); }
  // A walk keeps its grade beside a wall
  for (const p of world.paths) if (p.kind === "footway" && !p.court && !p.bridge) { const line = p.points.map(q => toSite(...q)), [a, b, c, d] = boxOf(line, 1.6).map(Math.round); for (let z = b; z <= d; z++) for (let x = a; x <= c; x++) if (inRing(x, z, GRADE_PLOT) && onLine(x, z, line).d < 1.6 && !world.buildings.some(q => !q.minHeight && Math.abs(q.footprint[0][0] - site(x, z)[0]) < 120 && inRing(...site(x, z), q.footprint))) { const k = (z - Z0) * W + x - X0; share[k] = Math.max(share[k], free[k]); } }
  for (const [line, half] of GRADED) { const [a, b, c, d] = boxOf(line, half).map(Math.round); for (let z = b; z <= d; z++) for (let x = a; x <= c; x++) { const k = (z - Z0) * W + x - X0; if (inRing(x, z, GRADE_PLOT) && onLine(x, z, line).d < half) share[k] = Math.max(share[k], free[k]); } }
  // The narrow bank between Earth Sciences and EIT is graded from wall to wall
  for (let z = 41; z <= 58; z++) for (let x = 122; x <= 130; x++) { const k = (z - Z0) * W + x - X0; share[k] = Math.max(share[k], free[k]); }
  const level = sampled(settled(terrain, world, share), RETAINING), part = sampled(share);
  const plot: GradeZone["level"] = (x, z, ground) => ground + (level(x, z) - ground) * part(x, z), base: GradeZone["level"] = (x, z, ground) => inRing(x, z, GRADE_PLOT) ? plot(x, z, ground) : ground;
  return [
    // The trail dips a little beside the two crossings of Ring Road
    strip(terrain, base, LAUREL_TRAIL, 1.9, 6.3, 6.5, [[331.7, 29.5, 0.02], [394.9, 173.4, 0.15]]),
    ...EVEN_ROUTES.map(({ line, core, wide }) => strip(terrain, base, line, core, wide, wide)),
    { ring: GRADE_PLOT, level: plot },
  ];
}

/** Ring Road crosses from one graded area into the next here. Its asphalt and the sidewalk beside it share one level across, with a steady grade along them, over the seams. */
export const RING_PROFILES: { line: Vec2[]; west: number; east: number; wideWest: number; wideEast: number; /** How far the banks reach on each side where there is less room. */ spread?: (z: number) => [number, number] }[] = [
  { line: [[293, -73.4], [296, -59.4], [299.4, -44.8], [302.2, -31.4], [304.4, -23.1], [306.5, -16.2], [312.5, 4], [315.5, 14]], west: 6.4, east: 7.4, wideWest: 12.5, wideEast: 12.5 },
  // The sidewalk of the campus lies on the same level as the curb it touches
  { line: [[325.4, 44], [332.4, 62.5], [337.8, 77], [357.8, 124.7], [363.3, 135.9], [382.5, 176.7], [388.4, 191.8], [390.3, 199.5], [391.1, 205.5], [391, 210.4], [390, 220.5], [388, 230.2], [385.8, 234.8], [383.1, 240.7], [379.9, 246], [376.5, 250.2], [373.5, 254.3], [366.2, 261.2], [355.9, 269.1], [336.6, 284.4]], west: 7.2, east: 5.2, wideWest: 14, wideEast: 12, spread: z => [11.5 + 2.5 * smooth((z - 115) / 19), 9 + 3 * smooth((z - 200) / 12)] },
];
export function a14Overlays(terrain: Terrain, grounds: GradeZone[]): GradeZone[] {
  if (terrain.isFlat) return grounds;
  const before = (x: number, z: number, ground: number) => grounds.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground;
  const profiles = RING_PROFILES.map(({ line, west, east, wideWest, wideEast, spread }) => strip(terrain, before, line, west, wideWest, wideEast, [], east, 14, spread)), level = (x: number, z: number, ground: number) => profiles.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? before(x, z, ground);
  // Under the steps from the north crossing the ground follows their slope. Their head is level with the trail and their foot with the curb
  const flight = a14Flights.find(f => f.top === TRAIL_NORTH)!, x1 = flight.x, x0 = x1 - flight.run!, half = flight.width / 2, high = TRAIL_NORTH - terrain.parkingLift - 0.02, low = CURB_NORTH - terrain.parkingLift - 0.02;
  // Laurel Trail crosses the edge of the quarter here. One profile, level across, carries it over, and it runs level past the head of the steps
  const trail = strip(terrain, level, TRAIL_SEAM, 1.8, 3.8, 3.8, [], 1.8, 12, undefined, { at: [x1 + 2.7, flight.z], y: high, half: half + 1 });
  const steps: GradeZone = { ring: [[x0 - 5, flight.z - half - 3], [x1 + 3, flight.z - half - 3], [x1 + 3, flight.z + half + 3], [x0 - 5, flight.z + half + 3]], level: (x, z, ground) => {
    const old = inRing(x, z, trail.ring) ? trail.level(x, z, ground) : level(x, z, ground), t = (x - x0) / (x1 - x0), y = t <= 0 ? low : t >= 1 ? high : low + (high - low) * t - 0.2 * smooth(t * 5) * smooth((1 - t) * 8);
    return old + (y - old) * smooth((half + 3 - Math.abs(z - flight.z)) / 2.4) * smooth((x - x0 + 5) / 2) * smooth((x1 + 3 - x) / 2.2);
  } };
  // From the south crossing the concrete falls evenly to the sidewalk of University Avenue, level across, without the hump of the old bank
  const walk: Vec2[] = [[392.6, 230.8], [403.8, 231.7], [409.5, 230.9]], at = ([x, z]: Vec2) => level(x, z, terrain.heightAt(...site(x, z))), top = at(walk[0]), foot = at(walk[2]);
  const south: GradeZone = { ring: [[392.4, 223], [411.5, 223], [411.5, 238], [392.4, 238]], level: (x, z, ground) => {
    const old = level(x, z, ground), { d, s } = onLine(x, z, walk), y = top + (foot - top) * Math.max(0, Math.min(1, (s - 1.8) / 10.4));
    return old + (y - old) * smooth(((z < 231 ? 7.4 : 5) - d) / (z < 231 ? 5 : 2.6)) * smooth((x - 392.4) / 1.4) * smooth((411.5 - x) / 2);
  } };
  return [steps, trail, south, ...profiles, ...grounds];
}
