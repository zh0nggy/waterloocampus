import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { A12_MEDIANS, A12_STREET, BEDS, BORDERS, BRIDGE_WIDTH, COURT, DIAMONDS, LAKE_BRIDGE, PICNIC_BEDS, SKATE_CENTRE, TIMBER_BRIDGE } from "../a12Site";
import { complex, COMPLEX_FLOOR, HOMES_SOUTH, HOMES_WEST, PICNIC, PICNIC_POSTS, SAIL, SERVERY_DECK, SERVERY_POSTS, SHADE_POSTS } from "../a12Plans";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, MASK_ANY_ROAD, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { DARK, STEEL, WHITE } from "./a04Walls";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addPrism, color } from "./a05Shell";
import { addDrapedCap, addDrapedStripe, addFlatCap, addLamppost, addRingWalls, type EastBuckets } from "./eastShared";

// Fields, courts, planting and furniture in the south of Waterloo Park and
// around the recreation complex.

type P3 = [number, number, number];
/** Lines through each taper: distance left of the middle at both ends, the part drawn, and whether it is yellow. */
type TaperLine = [from: number, to: number, first: number, last: number, yellow?: boolean];
const TAPER_LINES: [Vec2, Vec2, ...TaperLine[]][] = [
  [[525.7, -677.5], [543, -667.6], [4.4, 6.1, 0, 1], [-4.4, -6.1, 0, 1], [0.14, -1.7, 0, 1, true], [-0.14, -1.98, 0, 1, true]],
  [[697, -616.4], [719, -613.5], [6.1, 4.86, 0, 1], [-6.1, -4.86, 0, 1], [-1.7, 0.9, 0, 0.34, true], [-1.98, 0.62, 0, 0.34, true]],
  [[884, -591.65], [903.4, -589], [4.86, 5.75, 0, 1], [-4.86, -5.75, 0, 1], [1.4, -1.6, 0.52, 1, true], [1.12, -1.88, 0.52, 1, true]],
];
const CLAY = color(0xc9b596), TURF = color(0x5f9150), MULCH = color(0x6d5442), BARK = color(0x82664f), LAWN = color(0x7fa35a), CHALK = color(0xf0efe8), TAN = color(0xc79a6b), KEY = color(0x4a4f5c), KERB = color(0xc4c0b6), STONE = color(0xb9b1a0), FENCE = color(0x3b3532), GREENRAIL = color(0x3f6b52), TIMBER = color(0x86684c), ALUMINIUM = color(0xb9bdc0), LEAF = [0x5c8a40, 0x6d9548, 0x4c7a3b, 0x809a4c].map(color);

const round = ([e, n]: Vec2, r: number, sides = 10): Vec2[] => Array.from({ length: sides }, (_, i) => [e + Math.cos(i / sides * Math.PI * 2) * r, n + Math.sin(i / sides * Math.PI * 2) * r]);
const turned = (e: number, n: number, w: number, d: number, yaw: number): Vec2[] => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [e + Math.cos(yaw) * i * w / 2 - Math.sin(yaw) * j * d / 2, n + Math.sin(yaw) * i * w / 2 + Math.cos(yaw) * j * d / 2]);
const inside = (e: number, n: number, ring: Vec2[]): boolean => { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > n !== d > n && e < (c - a) * (n - b) / (d - b) + a) odd = !odd; } return odd; };
/** Ground that is mown, planted or surfaced by hand, so no long grass or wild trees grow on it. */
export const isPlanted = (e: number, n: number): boolean => DIAMONDS.some(d => inside(e, n, d.track)) || PICNIC_BEDS.some(r => inside(e, n, r)) || BORDERS.some(r => inside(e, n, r)) || Object.values(BEDS).some(list => list.some(b => b.kind !== "grass" && inside(e, n, b.ring))) || inside(e, n, HEAP);
const HEAP: Vec2[] = [[620.1, -510.7], [623, -504], [627.1, -499.7], [638.4, -493.4], [644.7, -496.9], [640, -501.5], [630, -506.5]];

/** A straight square bar between two points in space. */
function bar(b: EastBuckets, p: P3, q: P3, size: number, col: THREE.Color): void {
  const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize(), s = new THREE.Vector3().crossVectors(d, Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(size / 2), t = new THREE.Vector3().crossVectors(s, d).normalize().multiplyScalar(size / 2);
  const at = (o: P3, i: number, j: number): P3 => [o[0] + s.x * i + t.x * j, o[1] + s.y * i + t.y * j, o[2] + s.z * i + t.z * j];
  for (const [i, j, k, l] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) b.trim.quad(at(p, k, l), at(p, i, j), at(q, i, j), at(q, k, l), col);
}

export function buildA12Grounds(b: EastBuckets, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], lift = terrain.parkingLift, y = (e: number, n: number) => terrain.heightAt(e, n), paved = (e: number, n: number) => y(e, n) + lift;
  const solid = (footprint: Vec2[], maxY: number) => obstacles.push({ footprint, maxY }), post = (e: number, n: number, r: number, h: number) => solid(round([e, n], r, 8), y(e, n) + h);
  const along = (line: Vec2[], step: number, draw: (p: Vec2, yaw: number, i: number) => void) => { let i = 0, left = 0; for (let k = 1; k < line.length; k++) { const [a, c] = [line[k - 1], line[k]], len = Math.hypot(c[0] - a[0], c[1] - a[1]); for (; left <= len; left += step) draw([a[0] + (c[0] - a[0]) * left / len, a[1] + (c[1] - a[1]) * left / len], Math.atan2(c[1] - a[1], c[0] - a[0]), i++); left -= len; } };
  const free = (e: number, n: number, gap = 0.4) => !pavement.inPathMask(e, n, MASK_ALL_PATHS, gap) && !pavement.inParking(e, n);
  const shrubs = (ring: Vec2[], step: number, base: number, size = 0.55) => {
    const [es, ns] = [0, 1].map(k => ring.map(p => p[k])); let i = 0;
    for (let e = Math.min(...es) + 0.6; e < Math.max(...es); e += step) for (let n = Math.min(...ns) + 0.6 + (i % 2) * step / 2; n < Math.max(...ns); n += step) {
      i++; const [p, q] = [e + ((i * 7) % 5 - 2) * 0.12, n + ((i * 11) % 5 - 2) * 0.12];
      if (round([p, q], size + 0.15, 6).every(c => inside(...c, ring))) addLeafyShrub(b, p, q, y(p, q) + base, size * (0.85 + (i % 4) * 0.1), 0.6 + (i % 3) * 0.18, LEAF[i % 4]);
    }
  };
  const boulder = (e: number, n: number, i: number, w = 1.2, base = 0) => { const yaw = i * 0.73 % Math.PI, h = 0.5 + (i % 3) * 0.12; b.panel.box(e, y(e, n) + base + h / 2 - 0.12, -n, w, h + 0.1, w * 0.64, yaw, i % 2 ? STONE : color(0xa89f8d), 2, 1); solid(turned(e, n, w, w * 0.64, yaw), y(e, n) + base + h); };
  const table = (e: number, n: number, yaw: number, base: number, top = TIMBER) => {
    const at = (s: number, d: number): Vec2 => [e + Math.cos(yaw) * s - Math.sin(yaw) * d, n + Math.sin(yaw) * s + Math.cos(yaw) * d], g = y(e, n) + base;
    b.siding.box(e, g + 0.75, -n, 1.9, 0.07, 0.76, yaw, top, 2, 1);
    for (const d of [-0.68, 0.68]) { const [p, q] = at(0, d); b.siding.box(p, g + 0.45, -q, 1.9, 0.06, 0.28, yaw, top, 2, 1); }
    for (const s of [-0.68, 0.68]) for (const d of [-1, 1]) { const [p, q] = [at(s, d * 0.74), at(s, d * 0.2)]; bar(b, [p[0], g, -p[1]], [q[0], g + 0.72, -q[1]], 0.07, STEEL); }
    solid(turned(e, n, 1.9, 1.6, yaw), g + 0.8);
  };
  const bench = (e: number, n: number, yaw: number) => { const g = paved(e, n), back: Vec2 = [e - Math.sin(yaw) * 0.24, n + Math.cos(yaw) * 0.24]; b.siding.box(e, g + 0.45, -n, 1.8, 0.07, 0.46, yaw, DARK, 2, 1); b.siding.box(back[0], g + 0.75, -back[1], 1.8, 0.32, 0.06, yaw, DARK, 2, 1); for (const s of [-0.7, 0.7]) b.trim.box(e + Math.cos(yaw) * s, g + 0.2, -(n + Math.sin(yaw) * s), 0.07, 0.5, 0.4, yaw, DARK); solid(turned(e, n, 1.8, 0.5, yaw), g + 0.8); };
  const fence = (line: Vec2[], height: number, col: THREE.Color, bars: number, gap = 2.6) => {
    for (let k = 1; k < line.length; k++) {
      const [p, q] = [line[k - 1], line[k]], len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(len / gap)), at = (i: number, h: number): P3 => { const e = p[0] + (q[0] - p[0]) * i / n, m = p[1] + (q[1] - p[1]) * i / n; return [e, y(e, m) + h, -m]; };
      for (let i = 0; i <= n; i++) { const [e, g, z] = at(i, 0); addPrism(b.trim, e, -z, g - 0.3, g + height, 0.045, 0.045, 6, col); if (i < n) for (let j = 0; j <= bars; j++) bar(b, at(i, 0.12 + (height - 0.17) * j / bars), at(i + 1, 0.12 + (height - 0.17) * j / bars), j === 0 || j === bars ? 0.06 : 0.025, col); }
      // Chain link, shown as slim uprights
      for (let i = 0; i < len / 0.65; i++) { const t = i * 0.65 / len, e = p[0] + (q[0] - p[0]) * t, m = p[1] + (q[1] - p[1]) * t, g = y(e, m); bar(b, [e, g + 0.12, -m], [e, g + height - 0.05, -m], 0.016, col); }
      solid(turned((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, len + 0.05, 0.14, Math.atan2(q[1] - p[1], q[0] - p[0])), Math.max(y(...p), y(...q)) + height);
    }
  };
  const bleachers = (p: Vec2, q: Vec2, away: Vec2, base = 0, rows = 3) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), u: Vec2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], mid: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], side = (away[0] - mid[0]) * -u[1] + (away[1] - mid[1]) * u[0] > 0 ? -1 : 1, yaw = Math.atan2(u[1], u[0]), g = y(...mid) + base;
    for (let r = 0; r < rows; r++) { const d = side * r * 0.62, e = mid[0] - u[1] * d, n = mid[1] + u[0] * d, h = 0.42 + r * 0.34; b.panel.box(e, g + h, -n, len, 0.07, 0.3, yaw, ALUMINIUM, 2, 1); for (const s of [-0.42, 0, 0.42]) b.trim.box(e + u[0] * len * s, g + h / 2 - 0.1, -(n + u[1] * len * s), 0.07, h + 0.12, 0.07, yaw, STEEL); }
    solid(turned(mid[0] - u[1] * side * 0.62, mid[1] + u[0] * side * 0.62, len, 1.6, yaw), g + 1.1);
  };
  const lamp = (e: number, n: number, turn: number, base = 0) => { addLamppost(b, e, n, y(e, n) + base, turn); post(e, n, 0.2, 6); };
  const floodlight = (e: number, n: number, turn: number) => { const g = y(e, n); addPrism(b.panel, e, n, g - 0.4, g + 0.9, 0.42, 0.42, 10, KERB); addPrism(b.trim, e, n, g + 0.9, g + 15.6, 0.17, 0.1, 8, color(0x7f8386)); b.trim.box(e, g + 15.3, -n, 0.14, 0.14, 2.6, turn, STEEL); for (const s of [-0.95, -0.32, 0.32, 0.95]) b.panel.box(e - Math.sin(turn) * s, g + 15.65, -(n + Math.cos(turn) * s), 0.36, 0.5, 0.5, turn, color(0xe4e3dc), 1, 1); post(e, n, 0.42, 3); };

  // ---- Street: raised lawns between the lanes ----
  for (const [p, q] of A12_MEDIANS) {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), yaw = Math.atan2(q[1] - p[1], q[0] - p[0]), half = 0.92, ring: Vec2[] = [];
    for (const [c, from] of [[q, -Math.PI / 2], [p, Math.PI / 2]] as [Vec2, number][]) for (let i = 0; i <= 6; i++) { const a = yaw + from + i * Math.PI / 6; ring.push([c[0] - Math.cos(yaw) * half * (c === q ? 1 : -1) + Math.cos(a) * half, c[1] - Math.sin(yaw) * half * (c === q ? 1 : -1) + Math.sin(a) * half]); }
    // The kerb and the lawn follow the street in short lengths
    const n = Math.max(1, Math.round(len / 4)), cut = (s: number, w: number): Vec2 => [p[0] + (q[0] - p[0]) * s - Math.sin(yaw) * w, p[1] + (q[1] - p[1]) * s + Math.cos(yaw) * w], h = (c: Vec2, rise: number): P3 => [c[0], paved(...c) + rise, -c[1]];
    const inner = ring.map((c): Vec2 => { const s = ((c[0] - p[0]) * Math.cos(yaw) + (c[1] - p[1]) * Math.sin(yaw)) / len, m = cut(Math.max(half / len, Math.min(1 - half / len, s)), 0); return [m[0] + (c[0] - m[0]) * 0.82, m[1] + (c[1] - m[1]) * 0.82]; });
    ring.forEach((c, i) => { const j = (i + 1) % ring.length, d = ring[j], parts = Math.hypot(d[0] - c[0], d[1] - c[1]) > 4 ? n : 1, mix = (a: Vec2, z: Vec2, t: number): Vec2 => [a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t]; for (let k = 0; k < parts; k++) { const [a, z, v, w] = [mix(c, d, k / parts), mix(c, d, (k + 1) / parts), mix(inner[i], inner[j], (k + 1) / parts), mix(inner[i], inner[j], k / parts)]; b.trim.quad(h(a, -0.1), h(z, -0.1), h(z, 0.14), h(a, 0.14), KERB); b.paint.quad(h(a, 0.14), h(z, 0.14), h(v, 0.14), h(w, 0.14), KERB); } });
    addDrapedCap(b.paint, inner, terrain, lift + 0.14, LAWN);
    solid(ring, paved(...cut(0.5, 0)) + 0.14);
  }

  // Lane lines keep their run where the street widens
  const white = color(0xf2f0ea), yellow = color(0xe5c247);
  for (const [p, q, ...lines] of TAPER_LINES) {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), left: Vec2 = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len];
    for (const [from, to, first, last, tint] of lines) { const at = (t: number): Vec2 => { const w = from + (to - from) * t; return [p[0] + (q[0] - p[0]) * t + left[0] * w, p[1] + (q[1] - p[1]) * t + left[1] * w]; }; addDrapedStripe(b.paint, ...at(first), ...at(last), 0.06, terrain, lift + 0.009, tint ? yellow : white); }
  }

  // ---- Planting ----
  for (const list of Object.values(BEDS)) for (const { ring, kind } of list) {
    if (kind === "mulch") { addDrapedCap(b.roof, ring, terrain, lift + 0.03, MULCH); shrubs(ring, 1.35, lift); }
    if (kind === "walk") pavement.concretePads.push(ring);
    if (kind === "rock") { addDrapedCap(b.roof, ring, terrain, lift + 0.03, MULCH); const [e, n] = [887.2, -659.6]; for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.6 + (i % 3) * 1.15; boulder(e + Math.cos(a) * r, n + Math.sin(a) * r, i, 1.5 + (i % 3) * 0.35, lift); } for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.3; addLeafyShrub(b, e + Math.cos(a) * 3.6, n + Math.sin(a) * 3.6, y(e, n) + lift, 0.5, 0.6, LEAF[i % 4]); } }
  }
  for (const [e, n, w, d, yaw] of [[765.6, -766.2, 13.5, 2, 0.53], [780, -757.6, 13.5, 2, 0.53]]) { const ring = turned(e, n, w, d, yaw); addDrapedCap(b.paint, ring, terrain, lift + 0.01, MULCH); shrubs(ring, 1.2, lift, 0.42); }
  for (const ring of BORDERS) { addDrapedCap(b.roof, ring, terrain, 0.05, MULCH); shrubs(ring, 1.5, 0); }
  for (const ring of PICNIC_BEDS) addDrapedCap(b.roof, ring, terrain, 0.05, BARK);
  for (const [i, [e, n]] of ([[718, -556.4], [729, -550.5], [735.5, -560.4], [746, -554], [716, -566], [724, -583.6], [733, -577], [741, -571.3]] as Vec2[]).entries()) table(e, n, 0.5 + i * 0.35, 0.05);

  // ---- The ball diamonds ----
  for (const { plate, left, right, foul, grass, track, infield, fence: line, stop, dugouts, stands, lights } of DIAMONDS) {
    addDrapedCap(b.roof, track, terrain, 0.04, CLAY); addDrapedCap(b.roof, grass, terrain, 0.08, TURF); addDrapedCap(b.roof, infield, terrain, 0.12, CLAY);
    const axis = Math.atan2(left[1] + right[1], left[0] + right[0]), spot = (l: number, r: number): Vec2 => [plate[0] + left[0] * l + right[0] * r, plate[1] + left[1] * l + right[1] * r], centre = spot(26, 26);
    for (const far of [spot(foul[0], 0), spot(0, foul[1])]) addDrapedStripe(b.paint, ...plate, ...far, 0.06, terrain, 0.15, CHALK);
    for (const p of [plate, spot(18.3, 0), spot(18.3, 18.3), spot(0, 18.3), spot(9.4, 9.4)]) b.paint.box(p[0], y(...p) + 0.16, -p[1], 0.45, 0.08, p === plate ? 0.45 : 0.36, axis, CHALK);
    fence(line, 2.6, GREENRAIL, 2, 3); fence(stop, 6, FENCE, 4, 2.2);
    // The hood of the backstop leans out over the plate
    stop.slice(1).forEach((q, i) => { const p = stop[i], tip = (c: Vec2): P3 => [c[0] + (plate[0] - c[0]) * 0.34, y(...c) + 7.2, -(c[1] + (plate[1] - c[1]) * 0.34)], top = (c: Vec2): P3 => [c[0], y(...c) + 5.95, -c[1]]; bar(b, tip(p), tip(q), 0.06, FENCE); for (let k = 0; k <= 5; k++) { const c: Vec2 = [p[0] + (q[0] - p[0]) * k / 5, p[1] + (q[1] - p[1]) * k / 5]; bar(b, top(c), tip(c), k % 5 ? 0.018 : 0.06, FENCE); } });
    for (const [p, q] of dugouts) { fence([p, q], 2.2, FENCE, 2); const yaw = Math.atan2(q[1] - p[1], q[0] - p[0]), mid: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], out = [mid[0] - centre[0], mid[1] - centre[1]], k = 1.1 / Math.hypot(...out); b.siding.box(mid[0] + out[0] * k, y(...mid) + 0.45, -(mid[1] + out[1] * k), 6, 0.08, 0.34, yaw, TIMBER, 2, 1); }
    for (const [p, q] of stands) bleachers(p, q, plate);
    for (const [e, n] of lights) if (free(e, n)) floodlight(e, n, Math.atan2(centre[1] - n, centre[0] - e));
  }

  // ---- Basketball court on the event lawn's paving ----
  {
    const { centre: [ce, cn], yaw, half: [hl, hw] } = COURT, at = (s: number, d: number): Vec2 => [ce + Math.cos(yaw) * s - Math.sin(yaw) * d, cn + Math.sin(yaw) * s + Math.cos(yaw) * d], line = (p: Vec2, q: Vec2) => addDrapedStripe(b.paint, ...at(...p), ...at(...q), 0.04, terrain, lift + 0.034, CHALK), rect = (l: number, t: number, r: number, d: number): Vec2[] => [at(l, t), at(r, t), at(r, d), at(l, d)];
    addDrapedCap(b.paint, rect(-hl, -hw, hl, hw), terrain, lift + 0.01, TAN);
    const [L, W] = [hl - 0.9, hw - 0.6];
    for (const [p, q] of [[[-L, -W], [L, -W]], [[L, -W], [L, W]], [[L, W], [-L, W]], [[-L, W], [-L, -W]], [[0, -W], [0, W]]] as [Vec2, Vec2][]) line(p, q);
    for (let i = 0; i < 20; i++) line([1.8 * Math.cos(i * Math.PI / 10), 1.8 * Math.sin(i * Math.PI / 10)], [1.8 * Math.cos((i + 1) * Math.PI / 10), 1.8 * Math.sin((i + 1) * Math.PI / 10)]);
    for (const s of [-1, 1]) {
      addDrapedCap(b.paint, rect(Math.min(s * L, s * (L - 5.8)), -2.45, Math.max(s * L, s * (L - 5.8)), 2.45), terrain, lift + 0.022, KEY);
      for (const d of [-2.45, 2.45]) line([s * L, d], [s * (L - 5.8), d]); line([s * (L - 5.8), -2.45], [s * (L - 5.8), 2.45]);
      const arc = (i: number): Vec2 => { const a = -Math.PI / 2 + i * Math.PI / 14; return [s * (L - 1.6 - 6.4 * Math.cos(a)), 6.4 * Math.sin(a)]; }; for (let i = 0; i < 14; i++) line(arc(i), arc(i + 1));
      const [pe, pn] = at(s * (L + 0.6), 0), g = paved(pe, pn), arm = at(s * (L - 1.1), 0), hoop = at(s * (L - 1.55), 0);
      addPrism(b.trim, pe, pn, g - 0.3, g + 3.3, 0.11, 0.09, 8, DARK); bar(b, [pe, g + 3.2, -pn], [arm[0], g + 3.35, -arm[1]], 0.12, DARK); b.panel.box(arm[0], g + 3.45, -arm[1], 0.06, 1.05, 1.8, yaw, WHITE, 2, 2);
      for (let i = 0; i < 8; i++) { const c = (k: number): P3 => [hoop[0] + 0.23 * Math.cos(k * Math.PI / 4), g + 3.05, -(hoop[1] + 0.23 * Math.sin(k * Math.PI / 4))]; bar(b, c(i), c(i + 1), 0.03, color(0xd8622a)); }
      solid(round([pe, pn], 0.16), g + 3.3);
    }
    for (const [e, n] of [[803.6, -511.2], [818.9, -503.2], [796, -491.4], [808.4, -484.4]] as Vec2[]) lamp(e, n, Math.atan2(cn - n, ce - e), 0);
    bleachers([825.6, -483.4], [829.6, -488.8], [ce, cn], lift); for (const [e, n] of [[786.4, -499.4], [787.8, -501.3], [792.4, -509.5], [794.6, -512.8]]) bench(e, n, 2.03);
    { const [e, n] = [822.6, -497.6], g = paved(e, n); addPrism(b.panel, e, n, g, g + 1, 0.3, 0.34, 10, GREENRAIL); solid(round([e, n], 0.34), g + 1); }
  }

  // ---- Skatepark ----
  {
    const [ce, cn] = SKATE_CENTRE, brick = color(0xa8654f), slab = color(0xc9c5bb), at = (r: number, a: number): Vec2 => [ce + r * Math.cos(a), cn + r * Math.sin(a)];
    // One brick bank from the north-east round to the west, a planter in the middle and ledges on both floors
    for (let i = 0; i < 20; i++) { const a = 0.75 + i * 0.13, z = a + 0.13; addDrapedCap(b.paint, [at(11.9, a), at(15, a), at(15, z), at(11.9, z)], terrain, lift + 0.01, brick); }
    const planter = round([ce, cn], 3, 20), top = paved(ce, cn) + 0.95; addRingWalls(b.panel, planter, top - 1.6, top, slab); addFlatCap(b.roof, planter, top - 0.05, MULCH); for (let i = 0; i < 20; i++) { const [p, q] = [planter[i], planter[(i + 1) % 20]], m = (c: Vec2): Vec2 => [ce + (c[0] - ce) * 0.86, cn + (c[1] - cn) * 0.86]; b.panel.quad([p[0], top, -p[1]], [q[0], top, -q[1]], [m(q)[0], top, -m(q)[1]], [m(p)[0], top, -m(p)[1]], slab); }
    solid(planter, top); shrubs(round([ce, cn], 2.4, 12), 1.3, lift + 0.85, 0.42);
    for (const [r, a, len, h] of [[8.4, 0.35, 4.6, 0.42], [8.8, 1.5, 5, 0.38], [8.2, 2.75, 4.4, 0.45], [9, -0.9, 5.2, 0.4], [8.6, -2.2, 4.4, 0.5]]) { const [e, n] = at(r, a), g = paved(e, n), yaw = a + Math.PI / 2; b.panel.box(e, g + h / 2 - 0.1, -n, len, h + 0.2, 0.7, yaw, slab, 2, 1); for (const s of [-1, 1]) b.trim.box(e + Math.cos(a) * 0.35 * s, g + h, -(n + Math.sin(a) * 0.35 * s), len, 0.05, 0.05, yaw, STEEL); solid(turned(e, n, len, 0.7, yaw), g + h); }
    for (const [r, a] of [[6, 0.9], [6.2, -1.6]]) { const [e, n] = at(r, a), u: Vec2 = [-Math.sin(a) * 2.2, Math.cos(a) * 2.2], p: Vec2 = [e - u[0], n - u[1]], q: Vec2 = [e + u[0], n + u[1]], g = (c: Vec2) => paved(...c); bar(b, [p[0], g(p) + 0.45, -p[1]], [q[0], g(q) + 0.45, -q[1]], 0.07, STEEL); for (const c of [p, q]) bar(b, [c[0], g(c) - 0.1, -c[1]], [c[0], g(c) + 0.45, -c[1]], 0.06, STEEL); solid(turned(e, n, 4.4, 0.12, a + Math.PI / 2), g([e, n]) + 0.45); }
  }

  // ---- Splash pad ----
  {
    const slate = color(0x6d7d7e), mound = color(0x71904f), teal = color(0x3fa79a), orange = color(0xdc7436), rock = color(0xcbb58c);
    addDrapedCap(b.paint, [[757.6, -531.6], [763, -538.1], [769.4, -539.2], [776, -536.8], [781.6, -533], [781, -529], [776.4, -521.4], [771.4, -519.4], [766.4, -523.9], [760.8, -527.4]], terrain, lift + 0.012, slate);
    // Two low green mounds
    for (const [e, n, l, w] of [[766.2, -533, 3.7, 1.7], [775.6, -531.2, 2.2, 1.3]]) {
      const g = paved(e, n), ring = (k: number, rise: number): P3[] => Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8, s = Math.cos(a) * l * k, d = Math.sin(a) * w * k; return [e + s * 0.86 - d * 0.51, g + rise, -(n + s * 0.51 + d * 0.86)]; });
      const [low, high] = [ring(1, 0), ring(0.55, 0.2)], peak: P3 = [e, g + 0.25, -n];
      for (let i = 0; i < 16; i++) { const j = (i + 1) % 16; b.roof.quad(low[i], low[j], high[j], high[i], mound); b.roof.tri(high[i], high[j], peak, mound); }
    }
    // Rows of cut stone round the edge
    for (const [e, n, yaw, count] of [[768.2, -541.5, 0.5, 4], [773.9, -538.6, 0.4, 2], [778.6, -536.6, 0.22, 4], [772.7, -518.4, 0.62, 4]]) for (let i = 0; i < count; i++) {
      const p: Vec2 = [e + Math.cos(yaw) * 1.36 * i, n + Math.sin(yaw) * 1.36 * i], g = paved(...p), h = 0.5 + (i % 2) * 0.05;
      b.panel.box(p[0], g + h / 2 - 0.1, -p[1], 1.3, h + 0.2, 0.75, yaw, i % 2 ? rock : color(0xc2aa80), 2, 1); solid(turned(...p, 1.3, 0.75, yaw), g + h);
    }
    for (const [e, n] of [[770, -524.7], [773.8, -528.2], [761.3, -529.8], [762, -532.7], [766.6, -534.9]]) { const g = paved(e, n); b.panel.box(e, g + 0.12, -n, 0.6, 0.4, 0.45, e, rock); }
    // Spray cannons on teal posts, plain orange posts, a ball and a pair of tipping buckets
    for (const [e, n, a] of [[759.2, -531.6, -0.6], [760.9, -532.5, 0.5], [765.5, -526.8, -1.2], [776, -527.6, 2.6]]) { const g = paved(e, n), tip: P3 = [e + Math.cos(a) * 0.4, g + 1.25, -(n + Math.sin(a) * 0.4)]; addPrism(b.trim, e, n, g - 0.2, g + 1.05, 0.09, 0.09, 8, teal); bar(b, [e - Math.cos(a) * 0.25, g + 1.02, -(n - Math.sin(a) * 0.25)], tip, 0.2, orange); solid(round([e, n], 0.14), g + 1.2); }
    for (const [e, n] of [[774.1, -523.7], [769, -535.5]] as Vec2[]) { const g = paved(e, n); addPrism(b.trim, e, n, g - 0.2, g + 1.25, 0.1, 0.1, 8, orange); solid(round([e, n], 0.14), g + 1.25); }
    { const [e, n] = [765.3, -537.6], g = paved(e, n); addPrism(b.trim, e, n, g - 0.2, g + 0.5, 0.08, 0.08, 8, teal); addPrism(b.trim, e, n, g + 0.42, g + 0.66, 0.12, 0.27, 10, orange); addPrism(b.trim, e, n, g + 0.66, g + 0.9, 0.27, 0.1, 10, orange); solid(round([e, n], 0.25), g + 0.9); }
    { const [e, n] = [771.6, -524.6], g = paved(e, n); addPrism(b.trim, e, n, g - 0.2, g + 3.4, 0.09, 0.08, 8, DARK); bar(b, [e - 0.9, g + 3.45, -n + 0.5], [e + 0.7, g + 3.2, -n - 0.4], 0.08, DARK); for (const [s, h] of [[-0.9, 3], [0.7, 2.72]]) addPrism(b.trim, e + s, n - s * 0.56, g + h - 0.22, g + h + 0.2, 0.17, 0.26, 10, color(0xc9402f)); solid(round([e, n], 0.14), g + 3.4); }
    for (const [e, n, a] of [[754.4, -536.7, 2.51], [758.1, -539.2, 2.51], [761.4, -541.8, 2.51], [779.7, -525.2, -1.04], [781.2, -527.4, -1.04], [782.6, -530, -1.04]]) bench(e, n, a);
    { const [e, n] = [746.9, -537.3], g = paved(e, n); addPrism(b.panel, e, n, g, g + 1, 0.3, 0.34, 10, GREENRAIL); solid(round([e, n], 0.34), g + 1); }
    SHADE_POSTS.forEach(([p, , , q], i) => { const [u, v] = [i ? SHADE_POSTS[1][2] : SHADE_POSTS[0][2], i ? SHADE_POSTS[1][5] : SHADE_POSTS[0][5]], a: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], c: Vec2 = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]; for (const t of [0.12, 0.5, 0.88]) table(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, Math.atan2(c[1] - a[1], c[0] - a[0]), lift, ALUMINIUM); });
  }
  for (const t of [0.25, 0.75]) for (const s of [0.28, 0.72]) { const [p, q, r] = PICNIC, e = p[0] + (q[0] - p[0]) * s + (r[0] - q[0]) * t, n = p[1] + (q[1] - p[1]) * s + (r[1] - q[1]) * t; table(e, n, 0.51, lift, color(0x9a7a58)); }
  // Open roofs stand on posts
  for (const p of PICNIC_POSTS.flat()) solid(round(p, 0.15), paved(...p) + 3.8);
  for (const p of SERVERY_POSTS) solid(round(p, 0.13), paved(...p) + 3.4);
  for (const p of [...SHADE_POSTS.flat(), ...SAIL.map(([q]) => q)]) solid(round(p, 0.13), paved(...p) + 3);
  for (const u of [-53.37, -48.28, -43.04]) { const p = complex(u, 62.14); solid(round(p, 0.3), y(...p) + 4.3); }
  pavement.concretePads.push(PICNIC.map((p): Vec2 => [524.4 + (p[0] - 524.4) * 1.12, -588.5 + (p[1] + 588.5) * 1.12]), SERVERY_DECK);

  // ---- The complex and the pavilion ----
  for (const [u, v] of [[84.62, 10.44], [84.62, 23.88], [84.62, 33.97]] as Vec2[]) { const p = complex(u, v), g = paved(...p); addPrism(b.panel, ...p, g - 0.1, g + 0.75, 1.05, 1.2, 12, KERB); addPrism(b.roof, ...p, g + 0.75, g + 0.78, 1.05, 1.05, 12, MULCH); for (let i = 0; i < 5; i++) addLeafyShrub(b, p[0] + 0.55 * Math.cos(i * 1.26), p[1] + 0.55 * Math.sin(i * 1.26), g + 0.72, 0.4, 0.6, LEAF[i % 4]); solid(round(p, 1.2), g + 0.9); }
  // Three flags in their colours alone, on the landing in front of the canopy
  const gold = color(0xdfb22c), red = color(0xc23b3b), pale = color(0xe9e7e0), navy = color(0x2f4378);
  for (const [i, v] of [35, 42.3, 49.62].entries()) {
    const [e, n] = complex(77.5, v), g = COMPLEX_FLOOR + 0.28, yaw = 0.35 + i * 0.12;
    addPrism(b.panel, e, n, g - 0.1, g + 0.2, 0.3, 0.3, 10, KERB); addPrism(b.trim, e, n, g, g + 9.3, 0.07, 0.045, 8, ALUMINIUM);
    const at = (s: number, h: number): P3 => [e + Math.cos(yaw) * s, g + h - s * 0.12, -(n + Math.sin(yaw) * s)], cloth = (s: number, t: number, low: number, high: number, col: THREE.Color) => { b.trim.quad(at(s, low), at(t, low), at(t, high), at(s, high), col); b.trim.quad(at(t, low), at(s, low), at(s, high), at(t, high), col); };
    if (i === 1) { cloth(0.06, 0.52, 7.9, 9.1, red); cloth(0.52, 1.46, 7.9, 9.1, pale); cloth(1.46, 1.92, 7.9, 9.1, red); }
    else if (i === 2) cloth(0.06, 1.92, 7.9, 9.1, gold);
    else { cloth(0.06, 0.95, 8.5, 9.1, navy); cloth(0.06, 0.95, 7.9, 8.5, red); cloth(0.95, 1.92, 7.9, 9.1, red); }
    solid(round([e, n], 0.3), g + 9);
  }
  const bollard = (e: number, n: number) => { if (pavement.inParking(e, n)) return; const g = paved(e, n); addPrism(b.trim, e, n, g - 0.1, g + 0.95, 0.1, 0.1, 8, DARK); solid(round([e, n], 0.12), g + 0.95); };
  for (let i = 0; i < 9; i++) bollard(...complex(-57 + i * 2.85, 64.2)); for (let i = 0; i < 9; i++) { const a = 2.1 + i * 0.24; bollard(887.2 + 14.2 * Math.cos(a), -659.6 + 14.2 * Math.sin(a)); }
  for (const [u, v] of [[84.2, 58.4], [102.4, 72], [101.2, 98]] as Vec2[]) { const [e, n] = complex(u, v); if (free(e, n, -9)) bench(e, n, Math.atan2(0.50765, 0.85848) + Math.PI / 2); }
  // Railings beside the steps
  for (const v of [32.5, 38.4, 44.1, 49.9]) { const [p, q] = [complex(77.7, v), complex(79, v)]; addRail(b, p, q, -5.5, -5.8, 0.92, STEEL, 1.2, 0.03); }
  for (const flight of terrain.a05Steps?.flights.slice(5) ?? []) { const { origin: [e, n], dir: [u, v], half, top, foot, length, landing } = flight; if (e < 780 || e > 915 || n > -700 || n < -790 || top - foot < 1) continue; const at = (s: number, w: number): Vec2 => [e + s * u - w * v, n + s * v + w * u]; for (const w of [0.1 - half, 0, half - 0.1]) { addRail(b, at(0, w), at(length, w), top, foot + 0.12, 0.95, STEEL, 1.2, 0.03); if (w) addRail(b, at(-landing + 0.15, w), at(0, w), top, top, 0.95, STEEL, 1.2, 0.03); } }

  // ---- Lights over the lots and along the street ----
  const tall: [Vec2, number][] = [[-68.06, 74.26], [-68.06, 99.17], [-68.06, 121.13], [-40.86, 74.26], [-40.86, 99.17], [-40.86, 121.13], [-40.86, 143.42], [83.08, 121.11], [100.22, 121.11], [119.86, 35.89], [119.86, 53.53]].map(([u, v]) => [complex(u, v), Math.atan2(0.50765, 0.85848)]);
  for (const [[e, n], turn] of tall) lamp(e, n, turn, lift);
  for (const [e, n] of [[801.2, -532.6], [809, -544.6], [817.4, -558.8], [828.4, -579.6], [861.2, -577.9], [835.7, -546.6], [820.6, -519.4]] as Vec2[]) lamp(e, n, -0.5, lift);
  along(A12_STREET.slice(1, -1), 33, ([e, n], yaw, i) => {
    const s = i % 2 ? 1 : -1;
    for (const d of [8.4, 9.2, 10.2, 11.2, 12.4, 13.6]) { const [p, q] = [e - Math.sin(yaw) * s * d, n + Math.cos(yaw) * s * d]; if (p > 967 || !free(p, q, 0.45)) continue; lamp(p, q, yaw - s * Math.PI / 2); return; }
  });

  // ---- Park drive, yard and edges ----
  along([[500, -631], [522, -624.6], [543, -613], [560, -599.4], [575, -584], [590, -561], [604, -532]], 6.2, ([e, n], yaw, i) => { for (const s of [-1, 1]) for (const d of [5.4, 6.3, 7.4]) { const [p, q] = [e - Math.sin(yaw) * s * d, n + Math.cos(yaw) * s * d]; if (!free(p, q, 0.7)) continue; boulder(p, q, i * 2 + s, 1.25); return; } });
  { // Soil and wood chips piled in the yard
    const mid: Vec2 = [632, -501.5], ridge = HEAP.map(([e, n]): Vec2 => [mid[0] + (e - mid[0]) * 0.35, mid[1] + (n - mid[1]) * 0.35]); const g = paved(...mid);
    HEAP.forEach((p, i) => { const j = (i + 1) % HEAP.length, q = HEAP[j]; const flip = (q[0] - p[0]) * (mid[1] - p[1]) - (q[1] - p[1]) * (mid[0] - p[0]) < 0, [a, c, d, e] = flip ? [q, p, ridge[i], ridge[j]] : [p, q, ridge[j], ridge[i]]; b.roof.quad([a[0], paved(...a) - 0.05, -a[1]], [c[0], paved(...c) - 0.05, -c[1]], [d[0], g + 2, -d[1]], [e[0], g + 2, -e[1]], MULCH); });
    addFlatCap(b.roof, ridge, g + 2, MULCH); solid(HEAP, g + 1.9);
  }
  const deckAt = ([p, q]: [Vec2, Vec2], width: number, rail: number, col: THREE.Color, level?: number) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), u: Vec2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], half = width / 2, y0 = paved(...p) + 0.01, y1 = level ?? paved(...q) + 0.01, at = (s: number, w: number, h: number): P3 => { const t = s / len; return [p[0] + u[0] * s - u[1] * w, y0 + (y1 - y0) * t + h, -(p[1] + u[1] * s + u[0] * w)]; };
    b.siding.quad(at(0, -half, 0), at(len, -half, 0), at(len, half, 0), at(0, half, 0), col, len / 2, 1);
    b.trim.quad(at(0, half, -0.3), at(len, half, -0.3), at(len, -half, -0.3), at(0, -half, -0.3), DARK);
    for (const s of [-1, 1]) {
      const [a, c] = s < 0 ? [0, len] : [len, 0]; b.trim.quad(at(a, s * half, -0.3), at(c, s * half, -0.3), at(c, s * half, 0), at(a, s * half, 0), DARK);
      const n = Math.max(2, Math.round(len / 2)); for (let i = 0; i <= n; i++) bar(b, at(len * i / n, s * (half - 0.08), -0.1), at(len * i / n, s * (half - 0.08), rail), 0.1, col);
      for (const h of [0.16, rail * 0.36, rail * 0.68, rail]) bar(b, at(0, s * (half - 0.08), h), at(len, s * (half - 0.08), h), h === rail ? 0.11 : 0.05, col);
      const m = at(len / 2, s * (half - 0.06), 0); solid(turned(m[0], -m[2], len, 0.14, Math.atan2(u[1], u[0])), Math.max(y0, y1) + rail);
    }
    terrain.addDeck(p, q, half, y0, y1);
  };
  deckAt(LAKE_BRIDGE, BRIDGE_WIDTH, 1.4, TIMBER); deckAt(TIMBER_BRIDGE, 3, 1.2, TIMBER, paved(...TIMBER_BRIDGE[0]) + 0.01);

  // ---- Homes and the residence ----
  // A paved landing runs from each door to the drive or walk in front of it
  for (const [e, n, u, v, half, wide] of [[605.45, -740, -0.87, -0.5, 4.9, 6], [633.55, -724.2, 0.87, 0.5, 4.7, 4.7], [656.9, -723.35, -0.51, 0.86, 2.4, 3.2], [684.9, -751.8, 0.86, 0.51, 1.4, 1.4], [685.15, -768.85, 0.51, -0.86, 1.4, 1.4]]) {
    const at = (d: number, s: number): Vec2 => [e + u * d - v * s, n + v * d + u * s], reach = (s: number) => { for (let d = 1; d < 15; d += 0.25) if (pavement.inPathMask(...at(d, s), MASK_ALL_PATHS)) return d + 0.6; return 0; };
    const centre = reach(0) || 4.5, [l, r] = [-wide, wide].map(s => reach(s * 0.9) || Math.min(centre, 4.5));
    pavement.concretePads.push([at(-0.05, -half), at(l, -wide), at(centre, 0), at(r, wide), at(-0.05, half)]);
  }
  for (const [row, count] of [[HOMES_WEST, 6], [HOMES_SOUTH[0], 4], [HOMES_SOUTH[1], 4]] as [typeof HOMES_WEST, number][]) {
    const { a, b: c } = row, len = Math.hypot(c[0] - a[0], c[1] - a[1]), u: Vec2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len], out: Vec2 = [u[1], -u[0]], wide = len / count, seed = row === HOMES_SOUTH[0] ? 1 : 0;
    for (let i = 0; i < count; i++) {
      const flip = (i + seed) % 2 === 1, [s0, s1] = flip ? [wide * (i + 1) - 4.8, wide * (i + 1) - 0.5] : [wide * i + 0.5, wide * i + 4.8], at = (s: number, d: number): Vec2 => [a[0] + u[0] * s + out[0] * d, a[1] + u[1] * s + out[1] * d];
      // The drive runs from the garage to the lane in front
      let reach = 0; for (let d = 1; d < 16; d += 0.5) if (pavement.inPathMask(...at((s0 + s1) / 2, d), MASK_ANY_ROAD)) { reach = d; break; }
      if (reach) pavement.concretePads.push([at(s0, 0), at(s0, reach + 0.6), at(s1, reach + 0.6), at(s1, 0)]);
    }
    // No sliver of grass between the sidewalk and the lane
    const first = (s: number, mask: number) => { for (let d = 1; d < 16; d += 0.25) if (pavement.inPathMask(a[0] + u[0] * s + out[0] * d, a[1] + u[1] * s + out[1] * d, mask)) return d; return 0; };
    for (let s = -0.5; s < len; s += 1.5) {
      const t = Math.min(len + 0.5, s + 1.6), [w0, w1, r0, r1] = [first(s, MASK_ALL_PATHS), first(t, MASK_ALL_PATHS), first(s, MASK_ANY_ROAD), first(t, MASK_ANY_ROAD)], at = (v: number, d: number): Vec2 => [a[0] + u[0] * v + out[0] * d, a[1] + u[1] * v + out[1] * d];
      if (w0 && w1 && r0 && r1 && w0 < r0 && w1 < r1 && r0 - w0 < 5.5 && r1 - w1 < 5.5) pavement.concretePads.push([at(s, w0 + 0.3), at(s, r0 + 0.5), at(t, r1 + 0.5), at(t, w1 + 0.3)]);
    }
  }
  { const [p, q] = [[530.4, -696.34], [528.28, -699.31]] as Vec2[], yaw = Math.atan2(q[1] - p[1], q[0] - p[0]), [e, n] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], g = y(e, n); b.panel.box(e, g + 0.95, -n, 3.65, 2.3, 0.8, yaw, STONE, 3, 2); b.trim.box(e, g + 2.2, -n, 3.85, 0.24, 1, yaw, KERB); solid(turned(e, n, 3.7, 0.9, yaw), g + 2.3); }
  return obstacles;
}
