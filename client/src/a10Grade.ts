import type { Path, Vec2 } from "@wc/shared";
import { A01_CLIMBS } from "./a01Grade";
import { plotPoint } from "./a04Site";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { A10_LEVELS, A10_LOTS, A10_PLANS, A10_RING, club, CLUB_FLOOR, DIAMONDS, DOME_RING, EDGE, FIELD_HOUSE, FIELD_PAD, fieldPoint, onSeagram, PLAYGROUND, plane, SEAGRAM_LENGTH, seagram, SHELTERS, SOCCER } from "./a10Site";
import { pathHalfWidth, pointInRing } from "./pavement";
import type { Terrain } from "./terrain";

// Finished ground between Seagram and the light rail. Streets, lots, diamonds and
// buildings are pinned to their levels. The rest settles between them on a 1 m
// lattice, while every path is kept level from side to side.

const E0 = 646, N0 = -472, W = 324, D = 584, PASSES = 220;
const smoothstep = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
const distance = ([x, y]: Vec2, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / (u * u + v * v || 1))); return Math.hypot(x - a - t * u, y - b - t * v); };
/** Inside a ring or within `pad` metres of it. */
const within = (e: number, n: number, ring: Vec2[], pad: number) => pointInRing(e, n, ring) || pad > 0 && ring.some((p, i) => distance([e, n], p, ring[(i + 1) % ring.length]) < pad);

/** A weighted running average that ends at both ends of the list. */
function even(raw: number[], reaches: number | number[]): number[] {
  return raw.map((_, s) => { const reach = typeof reaches === "number" ? reaches : reaches[s]; let sum = 0, weight = 0; for (let k = Math.max(0, s - reach); k <= Math.min(raw.length - 1, s + reach); k++) { const w = reach + 1 - Math.abs(k - s); sum += raw[k] * w; weight += w; } return sum / weight; });
}

/** Levels along Seagram, from the ground on both sides of its line. */
function street(terrain: Terrain): (s: number) => number {
  const raw = Array.from({ length: SEAGRAM_LENGTH + 1 }, (_, s) => [-7, -3, 0, 3].reduce((sum, v) => { const [e, n] = seagram(s, v); return sum + terrain.heightAt(Math.min(e, EDGE), n) / 4; }, 0));
  // The first block carries on Columbia's even climb from the tracks
  const { foot, top } = A01_CLIMBS[0], from = onSeagram(foot)[0], to = onSeagram(top)[0], low = terrain.heightAt(...foot), high = terrain.heightAt(...top), climb = (s: number) => low + (high - low) * (s - from) / (to - from);
  const levels = even(raw.map((h, s) => s < to ? climb(s) : h), 14).map((h, s) => s < to - 14 ? climb(s) : h + 0.04 * smoothstep((s - 296) / 20));
  return s => { const t = Math.max(0, Math.min(levels.length - 1.001, s)), i = Math.floor(t); return levels[i] + (levels[i + 1] - levels[i]) * (t - i); };
}

function settled(terrain: Terrain, paths: Path[]): (e: number, n: number) => number {
  const h = new Float32Array(W * D), aim = new Float32Array(W * D), fixed = new Uint8Array(W * D), lift = terrain.parkingLift, along = street(terrain);
  const pads: { ring: Vec2[]; level: (e: number, n: number) => number; pad: number }[] = [];
  const add = (ring: Vec2[], level: number | ((x: number, z: number) => number), pad = 1.2) => pads.push({ ring, pad, level: typeof level === "number" ? () => level : (e, n) => level(...toSite(e, n)) });
  for (const [id, level] of Object.entries(A10_LEVELS)) add(A10_LOTS[id], level, 1.3);
  // The two paved doorsteps of the club, then its walls
  const step = CLUB_FLOOR - lift - 0.03;
  add([club(9, -47), club(9, -51.4), club(15.6, -51.4), club(15.6, -47)], step); add([club(50, -43.6), club(50, -47.6), club(62.6, -47.6), club(62.6, -43.6)], step);
  for (const { plot, floor, volumes: [[l, t, r, b]] } of Object.values(A10_PLANS)) add(([[l, t], [l, b], [r, b], [r, t]] as Vec2[]).map(p => site(...plotPoint(plot, ...p))), floor - lift - 0.04, 0.9);
  for (const d of DIAMONDS) add(FIELD_PAD.map(p => fieldPoint(d, ...p)), d.level, 0.8);
  // Where the twin trail comes off the level ground by the tracks
  add([[733, -206], [728.4, -201.6], [722.6, -208.6], [727, -212]], -3.06, 0);
  add(DOME_RING, 1.9); add(FIELD_HOUSE, 1.9); add(PLAYGROUND, PLAY, 0.5);
  for (const [e, n] of SHELTERS) add([[e - 2.8, n - 2.8], [e + 2.8, n - 2.8], [e + 2.8, n + 2.8], [e - 2.8, n + 2.8]], terrain.heightAt(e, n));
  const boxes = pads.map(({ ring, pad }) => [Math.min(...ring.map(p => p[0])) - pad, Math.max(...ring.map(p => p[0])) + pad, Math.min(...ring.map(p => p[1])) - pad, Math.max(...ring.map(p => p[1])) + pad]);
  for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, e = E0 + i, n = N0 + j, ground = terrain.heightAt(Math.min(e, EDGE), n);
    aim[k] = terrain.surveyAt(Math.min(e, EDGE), n) - lift; h[k] = ground;
    const at = boxes.findIndex(([l, r, b, t], q) => e >= l && e <= r && n >= b && n <= t && within(e, n, pads[q].ring, pads[q].pad));
    const [s, v] = onSeagram([e, n]);
    // Level from the far edge of one sidewalk to the other, then easing into the residences' lawns. Past those, the drives already hold their ground at the walk
    if (s > -1 && (at < 0 || v < 11.3) && v > (s < 29 ? -6 : -16.5) && v < (s < 14 ? 11.6 : 11.3)) { const near = Math.max(0, Math.min(1, (v + 8.6) / 5.8)), wide = smoothstep((v + 16) / 7), open = smoothstep((s - 30) / 14) * smoothstep((292 - s) / 10);
      // The lots across the last blocks sit a little above the survey
      const verge = ground + 0.05 * smoothstep((s - 306) / 10);
      h[k] = verge + (along(s) - verge) * (near + (wide - near) * open); fixed[k] = 1; continue; }
    if (at >= 0) { h[k] = pads[at].level(e, n); fixed[k] = 1; } else if (!pointInRing(e, n, A10_RING) && e < EDGE) fixed[k] = 1;
  }
  // Every free cell on a path, by metres along it
  const strips = paths.flatMap(p => {
    if (p.bridge || p.kind === "crossing" || p.points.length < 2) return [];
    const half = pathHalfWidth(p) + 0.9, cells = new Map<number, [gap: number, s: number]>();
    let past = 0;
    for (let q = 1; q < p.points.length; q++) {
      const [a, b] = [p.points[q - 1], p.points[q]], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
      for (let n = Math.max(N0 + 1, Math.ceil(Math.min(a[1], b[1]) - half)); n <= Math.min(N0 + D - 2, Math.max(a[1], b[1]) + half); n++) for (let e = Math.max(E0 + 1, Math.ceil(Math.min(a[0], b[0]) - half)); e <= Math.min(E0 + W - 2, Math.max(a[0], b[0]) + half); e++) {
        const s = Math.max(0, Math.min(len, (e - a[0]) * u[0] + (n - a[1]) * u[1])), gap = Math.hypot(e - a[0] - u[0] * s, n - a[1] - u[1] * s), k = (n - N0) * W + e - E0;
        if (gap < half && gap < (cells.get(k)?.[0] ?? Infinity)) cells.set(k, [gap, past + s]);
      }
      past += len;
    }
    const list = [...cells].map(([k, [, s]]): [number, number] => [k, s]);
    if (list.every(([k]) => fixed[k])) return [];
    // Smooth less towards ground that stays put, so the path meets it without a step
    const count = Math.ceil(past) + 2, firm = new Float64Array(count), loose = new Float64Array(count);
    for (const [k, s] of list) (fixed[k] ? firm : loose)[Math.floor(s)]++;
    const pins = Array.from(firm, (n, i) => n > loose[i] ? i : -1).filter(i => i >= 0);
    return [{ list, count, reach: Array.from(firm, (_, i) => pins.reduce((gap, q) => Math.min(gap, Math.abs(q - i) + 1), 5)) }];
  });
  const free: number[] = [];
  for (let j = 1; j < D - 1; j++) for (let i = 1; i < W - 1; i++) if (!fixed[j * W + i]) free.push(j * W + i);
  const target = new Float32Array(W * D), pulled = new Uint8Array(W * D), shared = [...new Set(strips.flatMap(({ list }) => list.map(([k]) => k)))].filter(k => !fixed[k]);
  const levelPaths = () => {
    pulled.fill(0); target.fill(0);
    for (const { list, count, reach } of strips) {
      const sum = new Float64Array(count), weight = new Float64Array(count);
      for (const [k, s] of list) { const i = Math.floor(s), t = s - i; sum[i] += h[k] * (1 - t); weight[i] += 1 - t; sum[i + 1] += h[k] * t; weight[i + 1] += t; }
      const levels = Array.from(sum, (v, i) => weight[i] > 1e-6 ? v / weight[i] : NaN);
      // A path may start or end off the lattice
      levels.fill(levels.find(v => !Number.isNaN(v))!, 0, levels.findIndex(v => !Number.isNaN(v)));
      for (let i = 1; i < count; i++) if (Number.isNaN(levels[i])) levels[i] = levels[i - 1];
      const line = even(levels, reach);
      for (const [k, s] of list) if (!fixed[k]) { const i = Math.floor(s), t = s - i; target[k] += line[i] * (1 - t) + line[i + 1] * t; pulled[k]++; }
    }
    // Where paths meet, the ground takes the average of their levels
    for (const k of shared) h[k] += 0.95 * (target[k] / pulled[k] - h[k]);
  };
  for (let pass = 0; pass < PASSES; pass++) {
    // The east edge of the map has no neighbour to settle against
    for (let j = 0; j < D; j++) if (!fixed[j * W + W - 1]) h[j * W + W - 1] = h[j * W + W - 2];
    for (const k of free) { const mean = (h[k - 1] + h[k + 1] + h[k - W] + h[k + W]) / 4; h[k] += (pass < PASSES - 40 ? 1.5 : 1) * (mean + 0.006 * (aim[k] - mean) - h[k]); }
    levelPaths();
  }
  for (let pass = 0; pass < 3; pass++) {
    for (const k of free) h[k] += 0.5 * ((h[k - 1] + h[k + 1] + h[k - W] + h[k + W]) / 4 - h[k]);
    levelPaths();
  }
  return (e, n) => {
    const u = Math.max(0, Math.min(W - 1.001, e - E0)), v = Math.max(0, Math.min(D - 1.001, n - N0)), i = Math.floor(u), j = Math.floor(v), k = j * W + i, s = u - i, t = v - j;
    return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + W] * (1 - s) + h[k + W + 1] * s) * t;
  };
}
const PLAY = plane(960, -370, -2.79, 0.03, 0.034);

export function a10Grades(terrain: Terrain, paths: Path[]): GradeZone[] {
  if (terrain.isFlat) return [];
  const level = settled(terrain, paths), edge = [[0, 10.6], [26.6, 8.4], [26.6, -5.5], [35, -15.5], ...[40, 80, 120, 160, 200, 236, 249, 284].map(s => [s, -15.5]), [292, -12], [303, -12], ...[312, 323, SEAGRAM_LENGTH].map(s => [s, -8.8])].map(([s, v]) => seagram(s, v));
  const ring = [...edge, ...A10_RING.slice(4, -1)].map(([e, n]): Vec2 => toSite(e >= EDGE - 1 ? EDGE + 5 : e, n));
  return [{ ring, level: (x, z) => level(...site(x, z)) }, { ring: SOCCER.map(p => toSite(...p)), level: plane(672, -235, -4.1, -0.008, 0.025) }];
}
