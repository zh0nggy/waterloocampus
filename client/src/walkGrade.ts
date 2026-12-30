import type { ParkingLot, Path, Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { ringTest } from "./pavement";
import type { Terrain } from "./terrain";

// The last step of the ground in a verified area. Every road, drive and walk gets one steady profile that is level across, so the
// lumps of the ground around it no longer show in its edges. All paving is then bent like one stiff sheet, so nothing steps or
// ripples where ways and courts meet. Doors, stairs, car parks and water keep their levels, and the lawn eases into the paving.

type Box = [number, number, number, number];
export interface Landing { x: number; z: number; dx: number; dz: number; width: number; landing?: number; run?: number; top: number; foot?: number; flare?: number; /** Whether a wall or building stands right behind the landing, so that no ground there needs its level. */ closed?: boolean }
export interface WalkArea {
  /** Outline in plot metres. */
  ring: Vec2[];
  stairs: Landing[];
  /** Metres beside a stair that keep their ground. Half a metre without a value. */
  margin?: number;
  /** Steepest walk and drive where the site is steeper than usual. */
  climb?: { walk: number; drive: number };
  /** Where the ground already has the level its way should have, so that the profile only rounds the bends. */
  sure?: (x: number, z: number) => boolean;
  /** Level places in front of doors, as ground levels. */
  doors: [Box, number][];
  /** Paved areas, smoothed as a whole. */
  courts: Vec2[][];
  /** Beds in them, where the ground may bank up like a lawn. */
  beds: Vec2[][];
  /** Racks, shelters and seats that need level ground of their own. */
  pads: Vec2[][];
  /** Ground that stays as it is. */
  keep: Box[];
  held?: Vec2[][];
  /** Lawn between two walks that is narrower than twice this counts as paving, in metres, as the paving plan fills it. */
  filled?: number;
  /** Whether the way before a stair keeps the level of its top step over the full width, right up to the step. */
  flush?: boolean;
  /** Flat floors, as ground levels. The first of two that overlap counts. */
  levels?: [Vec2[], number][];
  walls: [Vec2, Vec2][];
  /** Whether one of the walls stands between two points. */
  apart: (x: number, z: number, u: number, v: number) => boolean;
  /** Whether a point lies in a building, where the ground takes the level of the paving outside the wall. */
  inside?: (x: number, z: number) => boolean;
}

/** Lattice spacing in metres, and the steepest walk and drive. */
const STEP = 0.5, CLIMB = { walk: 0.07, drive: 0.08 };
const widthOf = (p: Path): number => p.width ?? (p.kind === "arterial" ? 15 : p.kind === "road" ? 9 : p.kind === "service" ? 5.2 : p.kind === "cycleway" ? 3 : 2.4);

/** Heights close to `raw` without its lumps. Heavy weights hold a point, and slopes over the limit are spread out. */
function profile(raw: number[], weight: number[], reach: number, limit: number): number[] {
  const n = raw.length, bend = reach ** 4, pull = new Float64Array(n); let y = raw.slice();
  for (let pass = 0; pass < 14; pass++) {
    // Pentadiagonal system of the bending, slope and distance terms, solved by elimination
    const a = new Float64Array(n), b = new Float64Array(n), c = new Float64Array(n), r = new Float64Array(n);
    for (let i = 0; i < n; i++) { a[i] = weight[i]; r[i] = weight[i] * raw[i]; }
    for (let i = 1; i < n - 1; i++) { a[i - 1] += bend; a[i] += 4 * bend; a[i + 1] += bend; b[i - 1] -= 2 * bend; b[i] -= 2 * bend; c[i - 1] += bend; }
    for (let i = 0; i < n - 1; i++) if (pull[i]) { a[i] += pull[i]; a[i + 1] += pull[i]; b[i] -= pull[i]; }
    for (let i = 0; i < n - 1; i++) {
      const f = b[i] / a[i]; a[i + 1] -= f * b[i]; if (i + 2 < n) b[i + 1] -= f * c[i]; r[i + 1] -= f * r[i];
      if (i + 2 < n) { const g = c[i] / a[i]; a[i + 2] -= g * c[i]; r[i + 2] -= g * r[i]; }
    }
    y = new Array<number>(n);
    for (let i = n - 1; i >= 0; i--) y[i] = (r[i] - (i + 1 < n ? b[i] * y[i + 1] : 0) - (i + 2 < n ? c[i] * y[i + 2] : 0)) / a[i];
    let steep = false;
    for (let i = 0; i < n - 1; i++) { const slope = Math.abs(y[i + 1] - y[i]); if (slope > limit * 1.02) { steep = true; pull[i] = Math.max(40, pull[i]) * (slope / limit) ** 2; } }
    if (!steep) break;
  }
  return y;
}

/** Ground that is untouched, paved, held as it was, set to a level, below a stair, or a creek with its banks. */
const FREE = 0, PAVED = 1, HELD = 2, LEVEL = 3, STAIR = 4, WET = 5;
/** How far the paving spreads a bend and the lawn a change of level, in lattice steps. */
const BEND = 5, LAWN = 7, RIM = 0.6;

export function walkGrade(area: WalkArea, world: WorldData, parking: ParkingLot[], terrain: Terrain): GradeZone[] {
  if (terrain.isFlat) return [];
  const xs = area.ring.map(p => p[0]), zs = area.ring.map(p => p[1]), X0 = Math.floor(Math.min(...xs)), Z0 = Math.floor(Math.min(...zs));
  const W = Math.ceil((Math.max(...xs) - X0) / STEP) + 2, D = Math.ceil((Math.max(...zs) - Z0) / STEP) + 2, X1 = X0 + (W - 1) * STEP, Z1 = Z0 + (D - 1) * STEP;
  const within = ringTest(area.ring), old = new Float32Array(W * D).fill(NaN), h = new Float32Array(W * D).fill(NaN), role = new Uint8Array(W * D), trust = new Float32Array(W * D);
  const at = (k: number): Vec2 => [X0 + k % W * STEP, Z0 + Math.floor(k / W) * STEP];
  const height = (k: number): number => { if (Number.isNaN(old[k])) old[k] = h[k] = terrain.heightAt(...site(...at(k))); return h[k]; };
  const cells = ([a, b, c, d]: Box, then: (k: number, x: number, z: number) => void) => {
    for (let j = Math.max(0, Math.ceil((b - Z0) / STEP)); j <= Math.min(D - 1, Math.floor((d - Z0) / STEP)); j++) for (let i = Math.max(0, Math.ceil((a - X0) / STEP)); i <= Math.min(W - 1, Math.floor((c - X0) / STEP)); i++) then(j * W + i, X0 + i * STEP, Z0 + j * STEP);
  };
  const bounds = (ring: Vec2[], by = 0): Box => { const x = ring.map(p => p[0]), z = ring.map(p => p[1]); return [Math.min(...x) - by, Math.min(...z) - by, Math.max(...x) + by, Math.max(...z) + by]; };
  const close = (ring: Vec2[], by = 0) => { const [a, b, c, d] = bounds(ring, by); return c > X0 && a < X1 && d > Z0 && b < Z1; };
  const fill = (ring: Vec2[], then: (k: number) => void) => { const inside = ringTest(ring); cells(bounds(ring), (k, x, z) => { if (inside(x, z)) then(k); }); };
  /** The nearest point of a line for every lattice point within reach: its distance, metres along and position. */
  const beside = (line: Vec2[], reach: number, then: (k: number, d: number, s: number, u: number, v: number) => void) => {
    const best = new Map<number, [number, number, number, number]>(); let past = 0;
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]], u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v); if (!len) continue;
      cells(bounds([a, b], reach), (k, x, z) => {
        const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (len * len))), p = a[0] + t * u, q = a[1] + t * v, d = Math.hypot(p - x, q - z), had = best.get(k);
        if (d < reach && (!had || d < had[0])) best.set(k, [d, past + t * len, p, q]);
      });
      past += len;
    }
    for (const [k, [d, s, u, v]] of best) then(k, d, s, u, v);
  };
  const hold = (k: number) => { height(k); if (role[k] !== STAIR) role[k] = HELD; };
  const lies = new Uint8Array(W * D); fill(area.ring, k => { lies[k] = 1; });
  /** Paving with a level to aim for. A court keeps its ground, but gives way easily. */
  const pave = (k: number, y?: number) => { if (role[k]) return; height(k); if (!lies[k]) { role[k] = HELD; return; } role[k] = PAVED; if (y !== undefined) h[k] = y; trust[k] = y === undefined ? 0.04 : 1; };
  const level = (ring: Vec2[], y: number) => fill(ring, k => { if (role[k] > 1 || !lies[k]) return; height(k); h[k] = y; role[k] = LEVEL; });

  // Steps of the lattice that cross a wall: east, south, south-east and south-west
  const SIDES = [1, W, W + 1, W - 1], cut = new Uint8Array(W * D);
  const walled = new Uint8Array(W * D); // Near enough to a wall for one to stand between a way and its edge
  for (const [p, q] of area.walls) if (close([p, q], 9)) cells(bounds([p, q], 9), k => { walled[k] = 1; });
  for (const [p, q] of area.walls) if (close([p, q], 1)) cells(bounds([p, q], 1), (k, x, z) => SIDES.forEach((d, i) => { const [u, v] = at(k + d); if (area.apart(x + 0.01, z + 0.01, u + 0.01, v + 0.01)) cut[k] |= 1 << i; }));

  // What keeps its level: car parks, main streets, water, stairs and what the area asks for
  for (const lot of parking) { const ring = lot.footprint.map(q => toSite(...q)); if (!close(ring)) continue; fill(ring, hold); beside([...ring, ring[0]], 0.8, hold); }
  const lines = world.paths.map(p => p.points.map(q => toSite(...q)));
  world.paths.forEach((p, i) => { if (p.kind === "arterial" && close(lines[i], 8)) beside(lines[i], widthOf(p) / 2 + 0.6, hold); });
  // A walk along a creek keeps its own level over its whole width: the bank starts beyond its edge and does not bend it
  const dry = new Uint8Array(W * D), bed = (k: number) => { if (dry[k] || role[k]) return; height(k); role[k] = WET; };
  if (world.water?.length || world.waterways?.length) world.paths.forEach((p, i) => { if (!p.bridge && close(lines[i], 3)) beside(lines[i], widthOf(p) / 2 + 0.75, k => { dry[k] = 1; }); });
  for (const w of world.waterways ?? []) { const line = w.points.map(q => toSite(...q)); if (close(line, 3)) beside(line, 2.5, bed); }
  for (const w of world.water ?? []) { const ring = w.footprint.map(q => toSite(...q)); if (!close(ring)) continue; fill(ring, bed); beside([...ring, ring[0]], 1, bed); }
  for (const [a, b, c, d] of area.keep) fill([[a, b], [c, b], [c, d], [a, d]], hold);
  for (const ring of area.held ?? []) if (close(ring)) fill(ring, hold);

  const lift = terrain.parkingLift, slabs: [Vec2[], number][] = [];
  for (const { x, z, dx, dz, width, landing = 0, run = 0, top, foot, flare = 0, closed } of area.stairs) {
    if (!close([[x, z]], 20)) continue;
    const half = width / 2, spot = (s: number, w: number): Vec2 => [x + dx * s - dz * w, z + dz * s + dx * w], slab = (from: number, to: number, w: number) => [spot(from, -w), spot(to, -w), spot(to, w), spot(from, w)];
    fill(slab(-landing - 0.05, run + 0.05, half + flare + (area.margin ?? 0.5)), k => { height(k); role[k] = STAIR; });
    // The ground under the last step has the level of the foot, so neither a hollow nor a lump stays there
    if (foot !== undefined && run >= 1) fill(slab(run - 0.55, run + 0.05, half + flare + (area.margin ?? 0.5)), k => { h[k] = foot - lift; role[k] = LEVEL; });
    // The first step is long enough to stand on, so the level of the way before it runs on below it. Otherwise that way sinks towards the stair
    if (area.flush && run > 0.1 && !closed && landing >= 0.4) fill(slab(-landing - 0.05, -landing + Math.min(0.5, landing - 0.05), half + 0.35), k => { h[k] = top - lift - 0.03; role[k] = LEVEL; });
    // Level ground for the first and the last step
    if (foot !== undefined && run >= 0.2) slabs.push([slab(run + 0.05, run + 1.6, half + flare + 0.4), foot - lift]);
    // A raised deck without treads has a wall or a building behind it
    if (run > 0.1 && !closed) slabs.push([slab(-landing - 1.5, -landing - 0.05, half + (area.flush ? 0.35 : 0)), top - lift]); // A little wider, or its edges sink away from the top step
  }
  for (const [ring, y] of slabs) level(ring, y);
  for (const [[a, b, c, d], y] of area.doors) if (close([[a, b], [c, d]])) level([[a, b], [c, b], [c, d], [a, d]], y);
  for (const [ring, y] of area.levels ?? []) if (close(ring)) level(ring, y);

  // Roads first, then narrower and narrower ways. Each is pinned where it meets one that is finished.
  const bridgeEnds = world.paths.flatMap((p, i) => p.bridge ? [lines[i][0], lines[i][lines[i].length - 1]] : []);
  const grade = (p: Path, line: Vec2[]) => {
    const half = widthOf(p) / 2, spots: [Vec2, Vec2][] = [];
    for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(len)); if (len) for (let q = i > 1 ? 1 : 0; q <= n; q++) spots.push([[a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n], [(b[1] - a[1]) / len, (a[0] - b[0]) / len]]); }
    const cell = ([x, z]: Vec2) => Math.round((z - Z0) / STEP) * W + Math.round((x - X0) / STEP), inner = ([x, z]: Vec2) => x > X0 + half + 1 && x < X1 - half - 1 && z > Z0 + half + 1 && z < Z1 - half - 1 && within(x, z);
    // Only the parts inside the area, each held at the edge of it
    for (let from = 0; from < spots.length;) {
      if (!inner(spots[from][0])) { from++; continue; }
      let to = from; while (to < spots.length && inner(spots[to][0])) to++;
      const run = spots.slice(from, to), ends = [from > 0, to < spots.length]; from = to; if (run.length < 4) continue;
      const weight: number[] = [], raw = run.map(([q, side], i) => {
        const k = cell(q), end = i < 3 && ends[0] || i > run.length - 4 && ends[1] || bridgeEnds.some(b => Math.hypot(b[0] - q[0], b[1] - q[1]) < 2);
        weight.push(role[k] || end ? 1e6 : area.sure?.(...q) ? 300 : 1); if (role[k] || end) return height(k);
        return [-0.8, -0.4, 0, 0.4, 0.8].reduce((sum, w) => sum + height(cell([q[0] + side[0] * half * w, q[1] + side[1] * half * w])), 0) / 5;
      });
      const drive = p.kind === "road" || p.kind === "service", y = profile(raw, weight, p.kind === "road" ? 14 : drive ? 7 : 6, (area.climb ?? CLIMB)[drive ? "drive" : "walk"]);
      const marks = [0]; for (let i = 1; i < run.length; i++) marks.push(marks[i - 1] + Math.hypot(run[i][0][0] - run[i - 1][0][0], run[i][0][1] - run[i - 1][0][1]));
      beside(run.map(r => r[0]), half + 0.6, (k, d, s, u, v) => {
        if (role[k] || d > 0.6 && walled[k] && area.apart(...at(k), u, v)) return;
        let lo = 0, hi = marks.length - 1; while (hi - lo > 1) { const mid = lo + hi >> 1; if (marks[mid] <= s) lo = mid; else hi = mid; }
        // Beyond the end of a walk the ground is free
        if (s > 0.01 && s < marks[marks.length - 1] - 0.01 || d < 0.6) pave(k, y[lo] + (y[hi] - y[lo]) * Math.min(1, (s - marks[lo]) / (marks[hi] - marks[lo] || 1)));
      });
    }
  };
  const ways = world.paths.map((p, i) => ({ p, line: lines[i], wide: widthOf(p) })).filter(({ p, line }) => !p.bridge && p.kind !== "arterial" && close(line));
  const rank = ({ p, wide }: typeof ways[number]) => p.kind === "road" ? 100 : p.kind === "service" ? 50 + wide : wide, own = (w: typeof ways[number]) => !w.p.court && w.p.kind !== "crossing";
  ways.sort((a, b) => rank(b) - rank(a));
  for (const w of ways) if (w.wide >= 4 && own(w)) grade(w.p, w.line);
  const planted = new Uint8Array(W * D); for (const ring of area.beds) if (close(ring)) { fill(ring, k => { planted[k] = 1; }); beside([...ring, ring[0]], RIM, k => { planted[k] = 0; }); }
  // A court reaches a little past its edge, so the lawn beside it cannot lift that edge
  for (const ring of area.courts) if (close(ring)) { fill(ring, k => { if (!planted[k]) pave(k); }); beside([...ring, ring[0]], RIM, (k, _d, _s, u, v) => { if (!planted[k] && !(walled[k] && area.apart(...at(k), u, v))) pave(k); }); }
  for (const w of ways) if (w.wide < 4 && own(w)) grade(w.p, w.line);
  for (const w of ways) if (!own(w)) beside(w.line, w.wide / 2 + 0.4, k => pave(k));

  // Corners and wedges between two ways that the paving plan fills
  if (area.filled) {
    const r = Math.ceil((area.filled - RIM) / STEP - 1e-6), disc: number[] = []; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r + 0.5) disc.push(j * W + i);
    const wide = new Uint8Array(W * D), far = Math.max(3, r + 1) * (W + 1);
    for (let k = far; k < role.length - far; k++) if (role[k] === PAVED || role[k] === LEVEL) for (const d of disc) if (!wide[k + d] && !(walled[k] && area.apart(...at(k), ...at(k + d)))) wide[k + d] = 1;
    // Two ways at different levels keep a bank between them, or it would tilt both
    const even = (k: number) => { let low = Infinity, high = -Infinity; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const q = k + j * W + i; if (role[q] === PAVED || role[q] === LEVEL) { low = Math.min(low, h[q]); high = Math.max(high, h[q]); } } return high - low < 0.4; };
    const fills: number[] = []; for (let k = far; k < role.length - far; k++) if (wide[k] && !role[k] && disc.every(d => wide[k + d]) && even(k)) fills.push(k);
    for (const k of fills) pave(k);
  }

  // Racks stand level at the mean of their ground
  for (const ring of area.pads) {
    let sum = 0, n = 0, held = 0, tied = 0; fill(ring, k => { const y = height(k); sum += y; n++; if (role[k] > 1) { held += y; tied++; } });
    if (n) level(ring, tied > n / 4 ? held / tied : sum / n);
  }

  // One stiff sheet over all paving: it stays close to its levels, and every bend is spread out
  const sheet: number[] = []; for (let k = 0; k < role.length; k++) if (role[k] === PAVED) sheet.push(k);
  const bends: number[] = [], solid = (k: number) => role[k] !== FREE && role[k] !== STAIR && role[k] !== WET;
  for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; if (solid(k)) SIDES.forEach((d, q) => { if (solid(k - d) && solid(k + d) && !(cut[k] >> q & 1) && !(cut[k - d] >> q & 1) && (role[k] === PAVED || role[k - d] === PAVED || role[k + d] === PAVED)) bends.push(k, d, q < 2 ? BEND ** 4 : BEND ** 4 / 4); }); }
  {
    const pull = new Float64Array(W * D), r = new Float64Array(W * D), dir = new Float64Array(W * D), into = new Float64Array(W * D), aim = h.slice(), y = Float64Array.from(h, v => Number.isNaN(v) ? 0 : v), triples = Int32Array.from(bends);
    const apply = (from: Float64Array) => { into.fill(0); for (let i = 0; i < triples.length; i += 3) { const k = triples[i], d = triples[i + 1], t = triples[i + 2] * (from[k - d] + from[k + d] - 2 * from[k]); into[k - d] += t; into[k + d] += t; into[k] -= 2 * t; } };
    for (let i = 0; i < triples.length; i += 3) { const k = triples[i], d = triples[i + 1], w = triples[i + 2]; pull[k - d] += w; pull[k + d] += w; pull[k] += 4 * w; }
    apply(y); let rz = 0;
    for (const k of sheet) { pull[k] += trust[k]; r[k] = trust[k] * (aim[k] - y[k]) - into[k]; dir[k] = r[k] / pull[k]; rz += r[k] * dir[k]; }
    for (let pass = 0; pass < 260 && rz > 1e-7; pass++) {
      apply(dir); let bend = 0; for (const k of sheet) { into[k] += trust[k] * dir[k]; bend += dir[k] * into[k]; }
      const step = rz / bend; let next = 0; for (const k of sheet) { y[k] += step * dir[k]; r[k] -= step * into[k]; next += r[k] * r[k] / pull[k]; }
      const turn = next / rz; rz = next; for (const k of sheet) dir[k] = r[k] / pull[k] + turn * dir[k];
    }
    for (const k of sheet) h[k] = y[k];
  }

  // The lawn follows the paving, less and less with the distance
  const change = new Float32Array(W * D), lawn = new Uint8Array(W * D); let rim: number[] = [];
  for (let k = 0; k < role.length; k++) if (role[k] === PAVED || role[k] === LEVEL) { change[k] = h[k] - old[k]; if (Math.abs(change[k]) > 0.004) rim.push(k); }
  const free: number[] = [];
  for (let ring = 0; ring < 22; ring++) { const next: number[] = []; for (const k of rim) for (const d of [1, -1, W, -W]) { const q = k + d; if (q < W || q >= W * (D - 1) || role[q] || lawn[q] || !lies[q] || cut[d > 0 ? k : q] >> (Math.abs(d) === 1 ? 0 : 1) & 1) continue; lawn[q] = 1; next.push(q); free.push(q); } rim = next; }
  for (let pass = 0; pass < 70; pass++) for (let i = 0; i < free.length; i++) {
    const k = free[pass % 2 ? free.length - 1 - i : i]; let sum = 0, n = 1 / LAWN ** 2;
    if (!(cut[k] & 1)) { sum += change[k + 1]; n++; } if (!(cut[k - 1] & 1)) { sum += change[k - 1]; n++; } if (!(cut[k] & 2)) { sum += change[k + W]; n++; } if (!(cut[k - W] & 2)) { sum += change[k - W]; n++; }
    change[k] += 1.6 * (sum / n - change[k]);
  }

  // Behind the wall of a building the ground meets the paving before it. Otherwise that edge ripples, as its points fall on either side of the wall.
  if (area.inside) {
    const behind = new Map<number, [number, number]>();
    for (let k = W; k < role.length - W; k++) if (role[k] === PAVED || role[k] === LEVEL) for (const d of [1, -1, W, -W]) {
      const q = k + d; if (role[q] || !(cut[d > 0 ? k : q] >> (Math.abs(d) === 1 ? 0 : 1) & 1) || !area.inside(...at(q))) continue;
      const [sum, n] = behind.get(q) ?? [0, 0]; behind.set(q, [sum + h[k], n + 1]);
    }
    for (const [q, [sum, n]] of behind) { height(q); h[q] = sum / n; change[q] = h[q] - old[q]; role[q] = LEVEL; }
  }

  // It holds a hair beyond its edge, which leaves every part that did not move exactly as it was
  // The lawn beside a flight stays below its treads, or it would cover their corners
  if (area.flush) for (const { x, z, dx, dz, width, run = 0, top, foot, flare = 0, closed } of area.stairs) {
    if (closed || foot === undefined || run < 0.6 || !close([[x, z]], 20)) continue;
    const w = width / 2 + flare + 0.5, spot = (s: number, side: number): Vec2 => [x + dx * s - dz * side, z + dz * s + dx * side];
    fill([spot(0, -w), spot(run - 0.3, -w), spot(run - 0.3, w), spot(0, w)], k => { const s = (X0 + k % W * STEP - x) * dx + (Z0 + Math.floor(k / W) * STEP - z) * dz; change[k] = Math.min(change[k], top - lift - s / run * (top - foot) - 0.2 - old[k]); });
  }
  return [{ ring: area.ring, holds: 1e-6, banks: "bed", level: (x, z, ground) => {
    const u = (x - X0) / STEP, v = (z - Z0) / STEP, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= W - 1 || j >= D - 1) return ground;
    const s = u - i, t = v - j, k = j * W + i, wall = cut[k] || cut[k + 1] & 10 || cut[k + W] & 1; let by = 0, on = 0, flat = 0, all = 0;
    for (let q = 0; q < 4; q++) {
      const n = k + (q & 1) + (q >> 1) * W, w = (q & 1 ? s : 1 - s) * (q >> 1 ? t : 1 - t) + 1e-9; if (wall && area.apart(x, z, X0 + (i + (q & 1)) * STEP + 0.01, Z0 + (j + (q >> 1)) * STEP + 0.01)) continue;
      all += w; by += w * change[n]; if (role[n] === PAVED || role[n] === LEVEL) { on += w; flat += w * h[n]; }
    }
    if (!all) return ground; by /= all; if (!on) return ground + by;
    // On paving the level counts itself, without the finer lumps between lattice points
    flat /= on; on /= all; return on > 0.999 ? flat : ground + by + (flat - ground - by) * on * on;
  } }];
}
