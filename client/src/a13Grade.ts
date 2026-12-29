import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { GROUND } from "./a13Levels";
import { A13_BUILDINGS, A13_DATUM, type Box } from "./a13Plans";
import { a13Flights, A13_LOTS, BEDS, COURTS, ENTRIES, GRADED, GRADE_PLOTS, inPlotA13, JOINED, LANDINGS, LEVELS, LOT_LEVELS, PLANES, RACKS, RETAINING, SMOOTHED, SPOTS, SUNKEN, OVERLAID } from "./a13Site";
import { landing } from "./a14Grade";
import { a14Flights, COURTS as EAST_COURTS, ENTRIES as EAST_ENTRIES, outward, RETAINING as EAST_WALLS } from "./a14Site";
import { a15Flights, COURTS as WEST_COURTS, ENTRIES as WEST_ENTRIES, RETAINING as WEST_WALLS } from "./a15Site";
import { a16Flights, COURTS as NORTH_COURTS, ENTRIES as NORTH_ENTRIES } from "./a16Site";
import { pointInRing as inRing } from "./pavement";
import type { Terrain } from "./terrain";
import { walkGrade } from "./walkGrade";
import { ZONES } from "./zones";

// Finished ground of the arts, environment and south campus quarter (A13).
// Courts and lawns follow the measured shape. Streets and walks keep a steady
// grade and stay level across, car parks are even planes, and the ground in
// front of a door is level with it.

type Level = (x: number, z: number) => number;
const X0 = -178, X1 = 262, Z0 = 186, Z1 = 556, W = X1 - X0 + 1, D = Z1 - Z0 + 1;
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
const cell = (x: number, z: number) => Math.max(0, Math.min(D - 1, Math.round(z - Z0))) * W + Math.max(0, Math.min(W - 1, Math.round(x - X0)));
const lengthOf = (line: Vec2[]) => line.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i][0], z - line[i][1]), 0);
/** Whether a retaining wall stands between two points. */
const apart = (x: number, z: number, u: number, v: number): boolean => RETAINING.some(([a, b]) => {
  if (Math.max(x, u) < Math.min(a[0], b[0]) - 1 || Math.min(x, u) > Math.max(a[0], b[0]) + 1 || Math.max(z, v) < Math.min(a[1], b[1]) - 1 || Math.min(z, v) > Math.max(a[1], b[1]) + 1) return false;
  const side = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, [x, z]) * side(a, b, [u, v]) < 0 && side([x, z], [u, v], a) * side([x, z], [u, v], b) < 0;
});
const cells = ([a, b, c, d]: Box, then: (k: number, x: number, z: number) => void) => {
  for (let z = Math.max(Z0, Math.ceil(b)); z <= Math.min(Z1, d); z++) for (let x = Math.max(X0, Math.ceil(a)); x <= Math.min(X1, c); x++) then((z - Z0) * W + x - X0, x, z);
};
const bounds = (ring: Vec2[], by = 0): Box => { const x = ring.map(p => p[0]), z = ring.map(p => p[1]); return [Math.min(...x) - by, Math.min(...z) - by, Math.max(...x) + by, Math.max(...z) + by]; };
/** Distance to a line and metres along it, for every lattice point within reach. */
function beside(line: Vec2[], reach: number, then: (k: number, d: number, s: number) => void): void {
  const near = new Map<number, [number, number]>(); let past = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v); if (!len) continue;
    cells(bounds([a, b], reach), (k, x, z) => {
      const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (len * len))), d = Math.hypot(a[0] + t * u - x, a[1] + t * v - z), old = near.get(k);
      if (d < reach && (!old || d < old[0])) near.set(k, [d, past + t * len]);
    });
    past += len;
  }
  for (const [k, [d, s]] of near) then(k, d, s);
}
/** The value between lattice points, taken only from the near side of a wall. */
const sampled = (h: Float32Array): Level => (x, z) => {
  const u = Math.max(0, Math.min(W - 1.001, x - X0)), v = Math.max(0, Math.min(D - 1.001, z - Z0)), i = Math.floor(u), j = Math.floor(v), k = j * W + i, s = u - i, t = v - j;
  if (!apart(X0 + i + 0.01, Z0 + j + 0.01, X0 + i + 1.01, Z0 + j + 1.01) && !apart(X0 + i + 1.01, Z0 + j + 0.01, X0 + i + 0.01, Z0 + j + 1.01)) return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + W] * (1 - s) + h[k + W + 1] * s) * t;
  let sum = 0, weight = 0;
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (!apart(x, z, X0 + i + a + 0.01, Z0 + j + b + 0.01)) { const w = (a ? s : 1 - s) * (b ? t : 1 - t) + 1e-6; sum += h[k + b * W + a] * w; weight += w; }
  return weight ? sum / weight : h[k];
};
/** The measured ground, joined between its points without crossing a wall. */
function measured(x: number, z: number): number {
  const { x: gx, z: gz, step, rows } = GROUND, u = Math.max(0, Math.min(rows[0].length - 1.001, (x - gx) / step)), v = Math.max(0, Math.min(rows.length - 1.001, (z - gz) / step)), i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
  let sum = 0, weight = 0;
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const w = (a ? s : 1 - s) * (b ? t : 1 - t) + 1e-6; if (apart(x + 0.01, z + 0.01, gx + (i + a) * step + 0.01, gz + (j + b) * step + 0.01)) continue; sum += rows[j + b][i + a] * w; weight += w; }
  return weight ? sum / weight : rows[j][i];
}
/** A line made level across, with a steady grade. It eases into the ground beside it and at both ends. */
function steady(h: Float32Array, line: Vec2[], core: number, wide: number, window: number, ends: number, free: (k: number) => boolean): void {
  const at = sampled(h), raw: number[] = [], total = lengthOf(line); let past = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let s = raw.length; s <= past + len; s++) { const t = (s - past) / len; raw.push(at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)); }
    past += len;
  }
  if (raw.length < 3) return;
  let even = raw; for (let pass = 0; pass < 2; pass++) even = even.map((_, i) => { const r = Math.min(window, i, raw.length - 1 - i); let sum = 0; for (let q = i - r; q <= i + r; q++) sum += even[q]; return sum / (2 * r + 1); });
  beside(line, wide, (k, d, s) => {
    if (!free(k)) return;
    const q = Math.min(even.length - 1.001, s), i = Math.floor(q), y = even[i] + (even[i + 1] - even[i]) * (q - i), end = ends ? smooth(s / ends) * smooth((total - s) / ends) : 1;
    h[k] += (y - h[k]) * smooth((wide - d) / (wide - core)) * end;
  });
}

export function a13Grades(terrain: Terrain, world: WorldData, others: GradeZone[]): GradeZone[] {
  if (terrain.isFlat) return others;
  const off = A13_DATUM - terrain.parkingLift, before = (x: number, z: number, ground: number) => others.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground;
  const share = new Float32Array(W * D), inPlot = (x: number, z: number) => GRADE_PLOTS.some(ring => inRing(x, z, ring));

  // How far each point lies inside the quarter
  cells([X0 + 1, Z0 + 1, X1 - 1, Z1 - 1], (k, x, z) => { share[k] = inPlot(x, z) ? 40 : 0; });
  for (const way of [1, -1]) for (let i = 0; i < share.length; i++) {
    const k = way > 0 ? i : share.length - 1 - i; if (!share[k]) continue;
    share[k] = Math.min(share[k], (share[k - way] ?? 0) + 1, (share[k - way * W] ?? 0) + 1, (share[k - way * (W + 1)] ?? 0) + 1.414, (share[k - way * (W - 1)] ?? 0) + 1.414);
  }
  for (let k = 0; k < share.length; k++) share[k] = smooth(share[k] / 9);
  // University Avenue and the buildings and lots of the neighbours keep their ground
  const keep = (line: Vec2[], half: number, over: number, ring?: Vec2[]) => {
    beside(line, half + over, (k, d) => { share[k] = Math.min(share[k], smooth((d - half) / over)); });
    if (ring) cells(bounds(ring), (k, x, z) => { if (inRing(x, z, ring)) share[k] = 0; });
  };
  const touches = (ring: Vec2[]) => ring.some(([x, z]) => x > X0 && x < X1 && z > Z0 && z < Z1);
  for (const p of world.paths) if (p.kind === "arterial") { const line = p.points.map(q => toSite(...q)); if (touches(line)) keep(line, 7.5, 6); }
  for (const b of world.buildings) if (!A13_BUILDINGS.has(b.id) && !b.minHeight) { const ring = b.footprint.map(q => toSite(...q)); if (touches(ring)) keep([...ring, ring[0]], 1, 4, ring); }
  for (const l of world.parking ?? []) if (!A13_LOTS[l.id]) { const ring = l.footprint.map(q => toSite(...q)); if (touches(ring)) keep([...ring, ring[0]], l.id === "w157487007" ? 1.5 : 0.8, 5, ring); } // Clear of the level lot across Ring Road

  keep([[134.68, 420.88], [157.2, 444.3]], 0.4, 3.6); // The side of that lot which its drive widens
  const old = new Float32Array(W * D), h = new Float32Array(W * D);
  cells([X0, Z0, X1, Z1], (k, x, z) => { old[k] = before(x, z, terrain.heightAt(...site(x, z))); h[k] = measured(x, z) + off; });
  // Soften the measured points, but never across a wall
  for (let pass = 0; pass < 3; pass++) {
    const from = h.slice();
    cells([X0 + 1, Z0 + 1, X1 - 1, Z1 - 1], (k, x, z) => { let sum = 0, n = 0; for (const [u, v] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (!apart(x + 0.01, z + 0.01, x + u + 0.01, z + v + 0.01)) { sum += from[k + v * W + u]; n++; } h[k] = sum / n; });
  }
  // Where the measured ground breaks off it is drawn anew from the ground round it
  for (const box of SMOOTHED) {
    const spots = SPOTS.filter(([x, z]) => x >= box[0] && x <= box[2] && z >= box[1] && z <= box[3]), held = new Set(spots.map(([x, z, y]) => { const k = cell(x, z); h[k] = y + off; return k; })), inner: number[] = [];
    cells(box, k => { if (!held.has(k)) inner.push(k); });
    for (let pass = 0; pass < 260; pass++) for (let i = 0; i < inner.length; i++) { const k = inner[pass % 2 ? inner.length - 1 - i : i]; h[k] += 1.5 * ((h[k - 1] + h[k + 1] + h[k - W] + h[k + W]) / 4 - h[k]); }
  }
  for (let k = 0; k < h.length; k++) h[k] = old[k] + (h[k] - old[k]) * share[k];

  // Streets first, then the drives and walks between them
  const free = (k: number) => share[k] > 0.02, order = ["road", "service", "cycleway", "sidewalk", "footway"];
  for (const kind of order) for (const p of world.paths) {
    if (p.kind !== kind || p.court || p.bridge) continue;
    const line = p.points.map(q => toSite(...q)); if (!line.some(q => inPlotA13(...q)) || lengthOf(line) < 6) continue;
    if (kind === "road") steady(h, line, 7.2, 12, 14, 0, free);
    else if (kind === "service") steady(h, line, (p.width ?? 5.2) / 2 + 0.4, (p.width ?? 5.2) / 2 + 3, 6, 3, free);
    else steady(h, line, (p.width ?? 2.4) / 2 + 0.5, (p.width ?? 2.4) / 2 + 2.4, 4, 3, free);
  }
  // A car park is one even plane, fitted to its ground without the foot of a bank
  const even = (ring: Vec2[], reach: number, held?: number): void => {
    const all: [number, number, number][] = []; cells(bounds(ring), (k, x, z) => { if (inRing(x, z, ring)) all.push([k, x, z]); });
    // The rooms of PAS lie lower, right behind its wall
    const open = all.filter(([, x, z]) => z < 387 || x > -60), [ox, oz] = [all[0][1], all[0][2]]; let used = open, plane = [0, 0, 0];
    for (let pass = 0; pass < 6; pass++) {
      const m = [0, 0, 0, 0, 0, 0], r = [0, 0, 0];
      for (const [k, x, z] of used) { const v = [1, x - ox, z - oz]; r.forEach((_, i) => { r[i] += v[i] * h[k]; }); [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]].forEach(([i, j], q) => { m[q] += v[i] * v[j]; }); }
      const [a, b, c, d, e, f] = m, A = d * f - e * e, B = c * e - b * f, C = b * e - c * d, det = a * A + b * B + c * C;
      plane = [(A * r[0] + B * r[1] + C * r[2]) / det, (B * r[0] + (a * f - c * c) * r[1] + (b * c - a * e) * r[2]) / det, (C * r[0] + (b * c - a * e) * r[1] + (a * d - b * b) * r[2]) / det];
      const flat = plane; if (pass < 5) used = open.filter(([k, x, z]) => Math.abs(h[k] - flat[0] - flat[1] * (x - ox) - flat[2] * (z - oz)) < 0.25);
      if (used.length < open.length / 2) used = open;
    }
    const level = (x: number, z: number) => held !== undefined ? held + off : plane[0] + plane[1] * (x - ox) + plane[2] * (z - oz), edge = [...ring, ring[0]];
    for (const [k, x, z] of all) h[k] = level(x, z);
    beside(edge, reach, (k, d) => { const x = X0 + k % W, z = Z0 + Math.floor(k / W); if (!inRing(x, z, ring) && free(k)) h[k] += (level(x, z) - h[k]) * smooth((reach - d) / (reach - 0.6)); });
  };
  for (const [id, footprint] of Object.entries(A13_LOTS)) even(footprint.map(q => toSite(...q)), 4, LOT_LEVELS[id]);
  for (const ring of PLANES) even(ring, 3);
  for (const box of JOINED) cells(box, k => { share[k] = 1; });
  for (const [line, half, levels, over = 2] of GRADED) {
    const marks = line.map((_, i) => lengthOf(line.slice(0, i + 1)));
    beside(line, half + over, (k, d, s) => {
      const i = Math.max(1, marks.findIndex((m, q) => q > 0 && s <= m + 1e-6)), [a, b] = [line[i - 1], line[i]]; let t = Math.min(1, (s - marks[i - 1]) / (marks[i] - marks[i - 1]));
      // Drives carry on at their slope past both ends
      if (half > 2.5 && (i === 1 && t <= 0 || i === line.length - 1 && t >= 1)) t = ((X0 + k % W - a[0]) * (b[0] - a[0]) + (Z0 + Math.floor(k / W) - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2);
      h[k] += (levels[i - 1] + (levels[i] - levels[i - 1]) * t + off - h[k]) * smooth((half + over - d) / (over - 0.4));
    });
  }

  // Ground in front of the doors. The paving rises or falls to them at no more than about 1 in 14.
  const fixed: [Box, number, number?][] = [...LEVELS];
  for (const entry of ENTRIES) if (!entry.steps) {
    const [a, b, c, d] = landing(entry), [u, v] = outward(entry.face);
    fixed.push([[a - (u > 0 ? 1.5 : 0), b - (v > 0 ? 1.5 : 0), c + (u < 0 ? 1.5 : 0), d + (v < 0 ? 1.5 : 0)], entry.y - 0.02]);
  }
  const given = new Map<number, number>();
  for (const [[a, b, c, d], level, near] of fixed) {
    const y = level + off, away = y - h[cell((a + c) / 2, (b + d) / 2)], reach = near ?? Math.max(3, Math.min(14, Math.abs(away) * 20)), mx = (a + c) / 2, mz = (b + d) / 2;
    cells([a - reach, b - reach, c + reach, d + reach], (k, x, z) => {
      const gap = Math.hypot(Math.max(0, a - x, x - c), Math.max(0, b - z, z - d)); if (gap >= reach) return;
      if (gap === 0) given.set(k, y); else if (apart(x + 0.01, z + 0.01, Math.max(a, Math.min(c, x)) + 0.01, Math.max(b, Math.min(d, z)) + 0.01) || apart(x + 0.01, z + 0.01, mx, mz)) return;
      if (gap === 0 || Math.sign(y - h[k]) === Math.sign(away)) h[k] += (y - h[k]) * (1 - smooth(gap / reach));
    });
  }
  for (const [k, y] of given) h[k] = y;
  // The ground runs below the treads of every stair, or it would come up through them
  const now = sampled(h);
  for (const { x: ox, z: oz, dx, dz, width, top, run, foot: low, ramp, flare = 0, rest = 0 } of a13Flights) {
    const long = run ?? 0.3, foot = low ?? now(ox + dx * long, oz + dz * long) - off + A13_DATUM; if (ramp || long < 0.2) continue;
    const riser = (top - foot) / Math.max(1, Math.round((top - foot) / 0.17)), sunk = SUNKEN.some(q => q[0] === ox && q[1] === oz), half = width / 2 + flare + (sunk ? 0.95 : 0.3), end: Vec2 = [ox + dx * long, oz + dz * long];
    beside([[ox, oz], end], half + 0.8, k => {
      const x = X0 + k % W, z = Z0 + Math.floor(k / W), s = (x - ox) * dx + (z - oz) * dz, w = Math.abs((z - oz) * dx - (x - ox) * dz);
      if (s > 0.05 && s < long + (sunk ? 0.6 : 0) && w <= half) share[k] = Math.max(share[k], 0.34), h[k] = Math.min(h[k], Math.max(foot - terrain.parkingLift - 0.02, top - terrain.parkingLift - (top - foot) * Math.min(1, s / Math.max(0.3, long - rest)) - riser - (oz < 205 ? 0.3 : 0.1))); // The next quarter lifts the ground a little north of z 205
    });
  }
  // It also stays clear of the slab at the head of open stairs
  for (const { x: ox, z: oz, dx, dz, width, top, landing = 0, run = 0, foot = top, ramp, paved } of a13Flights) if (!ramp && !paved && landing > 1 && run > 1 && top - foot > 1) {
    beside([[ox - dx * landing, oz - dz * landing], [ox + dx * 0.3, oz + dz * 0.3]], width / 2 + 1, k => {
      const x = X0 + k % W, z = Z0 + Math.floor(k / W), s = (x - ox) * dx + (z - oz) * dz; if (s <= 0.3 && s >= -landing - 0.6) h[k] = Math.min(h[k], top - terrain.parkingLift - 0.3);
    });
  }
  // A drive that joins a neighbour's level lot ends at the level of that lot
  for (const l of world.parking ?? []) if (l.id === "w157487007") {
    const ring = l.footprint.map(q => toSite(...q)), flat = old[cell(170, 410)], rim = new Set<number>(); beside([...ring, ring[0]], 1.5, k => { rim.add(k); });
    for (const box of JOINED) cells(box, (k, x, z) => { if (rim.has(k) || inRing(x, z, ring)) h[k] = flat; });
  }
  const level = sampled(h), part = sampled(share);
  const plot: GradeZone["level"] = (x, z, ground) => { const base = before(x, z, ground); return base + (level(x, z) - base) * smooth(part(x, z) * 3); };
  return [...GRADE_PLOTS.map((ring): GradeZone => ({ ring, level: plot })), ...others];
}

/** A few slopes cross the edge of the next quarters, so they are laid over the ground of both. */
export function a13Overlays(terrain: Terrain, others: GradeZone[]): GradeZone[] {
  if (terrain.isFlat) return others;
  return [...OVERLAID.map(([line, half, levels, over = 2, cut]): GradeZone => {
    const wide = half + Math.max(over, cut?.over ?? 0), marks = line.map((_, i) => lengthOf(line.slice(0, i + 1))), [a, b] = [line[0], line[line.length - 1]], len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / len, v = (b[1] - a[1]) / len, w = wide + 1.5;
    const at = (s: number, side: number): Vec2 => [a[0] + u * s - v * side, a[1] + v * s + u * side];
    return { ring: [at(-w, -w), at(len + w, -w), at(len + w, w), at(-w, w)], level: (x, z, ground) => {
      const base = others.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground; let near = Infinity, y = 0, along = 0;
      for (let i = 1; i < line.length; i++) {
        const [p, q] = [line[i - 1], line[i]], long = marks[i] - marks[i - 1], t = Math.max(0, Math.min(1, ((x - p[0]) * (q[0] - p[0]) + (z - p[1]) * (q[1] - p[1])) / (long * long))), d = Math.hypot(p[0] + (q[0] - p[0]) * t - x, p[1] + (q[1] - p[1]) * t - z);
        if (d < near) { near = d; y = levels[i - 1] + (levels[i] - levels[i - 1]) * t; along = marks[i - 1] + long * t; }
      }
      const by = y + A13_DATUM - terrain.parkingLift - base, laid = by * smooth((half + over - near) / (over - 0.4)); if (!cut) return base + laid;
      // The part that cuts into a bank runs out over the next five metres
      const only = Math.min(0, by) * smooth((half + cut.over - near) / (cut.over - 0.4)), share = smooth((along - cut.until) / 5);
      return base + only + (laid - only) * share;
    } };
  }), ...others];
}

/** The last step: steady walks and drives over the whole zone, also where it lies on ground of the next quarters. */
export function a13Walks(world: WorldData, parking: ParkingLot[], terrain: Terrain): GradeZone[] {
  const off = A13_DATUM - terrain.parkingLift, zone = ZONES.get("A13")!.map(p => toSite(...p));
  // The walk along University Avenue follows the outline, so the ground is smoothed across it there
  const ring = zone.map(([x, z]): Vec2 => x < -150 && z > 550 ? [x - 7.6, z + 4.8] : [x, z]);
  const walls = [...RETAINING, ...EAST_WALLS, ...WEST_WALLS].map(([a, b]) => ({ a, b, box: bounds([a, b], 0.01) }));
  const doors = [...EAST_ENTRIES, ...WEST_ENTRIES, ...NORTH_ENTRIES].map(e => landing(e)).filter(([a, b, c, d]) => inRing((a + c) / 2, (b + d) / 2, zone));
  return walkGrade({
    ring, stairs: [...a13Flights, ...a14Flights, ...a15Flights, ...a16Flights],
    doors: [...ENTRIES.filter(e => !e.steps).map((e): [Box, number] => [landing(e), e.y - 0.02 + off]), ...LANDINGS.map(([b, y]): [Box, number] => [b, y + off])],
    courts: [...COURTS, ...EAST_COURTS, ...WEST_COURTS, ...NORTH_COURTS].map(c => c.ring),
    beds: [...BEDS, ...[...COURTS, ...EAST_COURTS, ...WEST_COURTS, ...NORTH_COURTS].flatMap(c => c.lawns ?? [])],
    pads: RACKS.map(([x, z, dx, dz, n]) => { const long = n * 0.4 + 0.6, deep = 1.5; return ([[-long, -deep], [long, -deep], [long, deep], [-long, deep]] as Vec2[]).map(([u, v]): Vec2 => [x - dz * u + dx * v, z + dx * u + dz * v]); }),
    // The doors of the next quarters keep their ground
    keep: doors.map(([a, b, c, d]): Box => [a - 0.6, b - 0.6, c + 0.6, d + 0.6]), walls: walls.map(({ a, b }): [Vec2, Vec2] => [a, b]),
    apart: (x, z, u, v) => walls.some(({ a, b, box }) => {
      if (Math.max(x, u) < box[0] || Math.min(x, u) > box[2] || Math.max(z, v) < box[1] || Math.min(z, v) > box[3]) return false;
      const side = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      return side(a, b, [x, z]) * side(a, b, [u, v]) < 0 && side([x, z], [u, v], a) * side([x, z], [u, v], b) < 0;
    }),
  }, world, parking, terrain);
}
