import type { Vec2 } from "@wc/shared";
import { FED, fed, FED_DATUM, FED_ID, FED_LANDING } from "../a18Plans";
import { RAMPS, TERRACE, WALLS } from "../a18Site";
import { edge, span } from "./a16Kit";
import { CAP, color, CONCRETE, DARKROOF, flushDoor, glassDoor, Hall, METAL, OCHRE, PANE, RIM, SIDING, sidesOf } from "./a18Kit";

// Federation Hall (A18): a tall hall under a hipped metal roof, a round foyer,
// a gabled entrance, and offices and stores behind. Places are given along its
// own axes, and heights from the floor of the hall.

const SKY = color(0x7fa0b4), BIN = color(0x28332c), SHADE = color(0xf1eddb), BROWN = color(0x322d2a), BRONZE = color(0x5a4a38), LAND = FED_LANDING - FED_DATUM;
const ring = (points: Vec2[]): Vec2[] => points.map(p => fed(...p));
const box = (a: number, b: number, c: number, d: number): Vec2[] => ring([[a, b], [c, b], [c, d], [a, d]]);

export function buildFederation(m: Hall): void {
  const { b } = m, E = FED, wall = (p: Vec2, q: Vec2) => edge(m, fed(...p), fed(...q)), dark = { frame: CAP, glass: PANE, rim: 0.04, out: 0.03 };
  m.mass(b.brick, ring(E.west), E.westTop, OCHRE, { roof: BROWN }); m.mass(b.brick, ring(E.offices), E.officesTop, OCHRE, { roof: BROWN }); m.mass(b.brick, ring(E.dock), E.dockTop, OCHRE, { roof: DARKROOF });
  m.mass(b.brick, ring(E.foyer), E.foyerTop, OCHRE, { roof: BROWN }); m.mass(b.brick, ring(E.entrance), E.entranceTop, OCHRE, { roof: DARKROOF });
  m.mass(b.panel, ring(E.upper), E.upperTop, SIDING, { from: E.westTop - 0.05, roof: DARKROOF }); m.belt(ring(E.upper), E.upperTop - 0.5, E.upperTop - 0.12, METAL, 0.12);

  // Hall: brick with small square windows under the eaves, and standing seams on four slopes
  m.mass(b.brick, ring(E.hall), E.hallTop, OCHRE, { roof: DARKROOF, rim: null });
  const [u0, v0, u1, v1] = [E.hall[0][0], E.hall[0][1], E.hall[2][0], E.hall[2][1]], [p0, r0, p1, r1] = [E.roof[0][0], E.roof[0][1], E.roof[2][0], E.roof[2][1]], P = (u: number, y: number, v: number) => m.p(...((q: Vec2): [number, number, number] => [q[0], y, q[1]])(fed(u, v))), eave = E.hallTop, top = E.roofTop, o = 0.25;
  const corners = [[u0 - o, v0 - o, p0, r0], [u1 + o, v0 - o, p1, r0], [u1 + o, v1 + o, p1, r1], [u0 - o, v1 + o, p0, r1]];
  corners.forEach(([a, c, d, e], i) => {
    const [f, g, h, k] = corners[(i + 1) % 4]; b.roof.quad(P(f, eave, g), P(a, eave, c), P(d, top, e), P(h, top, k), METAL);
    const n = Math.round(Math.hypot(f - a, g - c) / 0.75); for (let j = 1; j < n; j++) { const t = j / n, x = a + (f - a) * t, z = c + (g - c) * t, y = d + (h - d) * t, w = e + (k - e) * t, l = Math.hypot(f - a, g - c), s = (f - a) / l * 0.025, q = (g - c) / l * 0.025; b.trim.quad(P(x + s, eave + 0.03, z + q), P(x - s, eave + 0.03, z - q), P(y - s, top + 0.03, w - q), P(y + s, top + 0.03, w + q), CAP); }
    const down = (y: number) => [P(a, y, c), P(f, y, g)] as const, [s, t] = down(eave), [q, r] = down(eave - 0.22); b.trim.quad(s, t, r, q, METAL); b.trim.quad(q, r, t, s, METAL);
  });
  m.solid(b.trim, ring([[u0 - o, v0 - o], [u1 + o, v0 - o], [u1 + o, v1 + o], [u0 - o, v1 + o]]), eave - 0.22, eave - 0.2, METAL, { roof: null, under: METAL });
  m.solid(b.roof, ring(E.roof), top - 0.05, top, DARKROOF);
  { // A band of glass on the eastern slope, and a bronze rail that runs round the roof
    const at = (v: number, t: number, lift = 0.05) => P(u1 + o + (p1 - u1 - o) * t, eave + (top - eave) * t + lift, v); b.panel.quad(at(18.97, 0.15), at(4.31, 0.15), at(4.31, 0.9), at(18.97, 0.9), SKY);
    for (let i = 0; i <= 12; i++) { const v = 4.31 + i * (18.97 - 4.31) / 12; b.trim.quad(at(v + 0.03, 0.13, 0.08), at(v - 0.03, 0.13, 0.08), at(v - 0.03, 0.92, 0.08), at(v + 0.03, 0.92, 0.08), CAP); }
    const q = [[0.2, 0.3], [22.6, 0.3], [22.6, 22.95], [0.2, 22.95]] as Vec2[]; q.forEach((p, i) => { const n = q[(i + 1) % 4], a = fed(...p), c = fed(...n); m.tube([[a[0], 9.35, a[1]], [c[0], 9.35, c[1]]], 0.06, BRONZE, 6); for (let k = 0; k < 7; k++) { const t = (k + 0.5) / 7, w = fed(p[0] + (n[0] - p[0]) * t, p[1] + (n[1] - p[1]) * t); m.post(...w, 8.3, 9.35, 0.05, BRONZE, 6); } });
  }
  const north = wall([u1, v0], [u0, v0]), at = (u: number) => u1 - u;
  for (const u of [1.19, 3.36, 4.74, 6.11, 7.49, 9.69, 11.07, 12.44, 13.81, 16.06, 17.43, 18.81, 20.18]) north.rect(b.panel, at(u) - 0.16, at(u) + 0.16, 6.45, 6.82, CAP, 0.02);
  { const f = wall([u0, v0], [u0, v1]); for (const v of [1.03, 2.63, 4.24, 5.83, 7.88, 9.49, 11.1, 12.7, 15.04, 16.65, 18.26, 19.86, 21.47]) f.rect(b.panel, v - v0 - 0.16, v - v0 + 0.16, 6.45, 6.82, CAP, 0.02); }
  { const f = wall([u0, v1], [u1, v1]); for (const u of [0.87, 2.4, 3.93, 5.46, 7.7, 9.24, 10.78, 12.31, 14.5, 16.03, 17.56, 19.1, 21.39]) f.rect(b.panel, u - u0 - 0.16, u - u0 + 0.16, 6.45, 6.82, CAP, 0.02); }
  { const f = wall([u1, v1], [u1, v0]); for (const v of [3.78, 5.32, 6.85, 8.4, 10.63, 12.16, 13.7, 15.2, 17.5, 19, 20.5, 22]) f.rect(b.panel, v1 - v - 0.16, v1 - v + 0.16, 6.45, 6.82, CAP, 0.02); }
  north.glaze(at(17.28), at(5.39), 0.68, 4.63, { panes: 9, bars: [1.15, 4], ...dark }); north.box(b.trim, at(17.4), at(5.27), 0.54, 0.68, 0.12, CONCRETE);
  for (const [a, c] of [[1.58, 3.62], [18.97, 21.03]]) north.glaze(at(c), at(a), 2.55, 4.63, { panes: 2, bars: [4], ...dark });

  // Gabled glazing on both fronts of the entrance
  const gable = (f: ReturnType<typeof wall>, a: number, c: number, posts: number[]) => {
    const mid = (a + c) / 2, y0 = LAND + 0.06, spring = 4.1, peak = 5.86, out = 0.035, face = (acc: typeof b.panel, pts: [number, number][], d: number, col: typeof PANE) => acc.quad(f.p(...pts[0], d), f.p(...pts[1], d), f.p(...pts[2], d), f.p(...pts[3], d), col);
    f.rect(b.panel, a, c, y0, spring, PANE, out); face(b.panel, [[a, spring], [c, spring], [mid, peak], [mid, peak]], out, PANE);
    const slope = (s: number, t: number) => { const h = (x: number) => spring + (peak - spring) * (1 - Math.abs(x - mid) / (mid - a)); face(b.trim, [[s, h(s) - 0.04], [t, h(t) - 0.04], [t, h(t) + 0.06], [s, h(s) + 0.06]], out + 0.02, CAP); };
    slope(a, mid); slope(mid, c); for (const y of [y0 + 0.62, 2.5, 3.35]) f.rect(b.trim, a, c, y - 0.04, y + 0.04, CAP, out + 0.02);
    for (const x of posts) f.rect(b.trim, x - 0.04, x + 0.04, y0, spring + (peak - spring) * (1 - Math.abs(x - mid) / (mid - a)), CAP, out + 0.02); f.rect(b.trim, a - 0.04, a + 0.04, y0, spring, CAP, out + 0.02); f.rect(b.trim, c - 0.04, c + 0.04, y0, spring, CAP, out + 0.02);
  };
  gable(wall([28.26, -5.17], [21.03, -5.17]), 0.68, 6.8, [3.04, 4.4, 5.6]); gable(wall([28.26, 2.5], [28.26, -5.17]), 0.63, 6.94, [1.9, 2.9, 3.97, 6.31]);
  for (const [r, ties] of [[box(25.03, -6.25, 27.68, -5.15), [[25.4, -6.1, -5.15], [27.3, -6.1, -5.15]]], [box(28.24, -4, 29.34, -1.3), [[29.2, -3.7, 0], [29.2, -1.6, 0]]]] as [Vec2[], number[][]][]) { m.solid(b.trim, r, 3, 3.12, CAP, { roof: CAP, under: CAP }); for (const [u, v, k] of ties) { const p = fed(u, v), q = k ? fed(u, k) : fed(28.26, v); m.tube([[p[0], 3.1, p[1]], [q[0], 3.95, q[1]]], 0.02, CAP, 5); } }

  // Round foyer: windows between brick piers
  { const f = wall([26.37, 11.82], [26.37, 2.36]); f.glaze(0.97, 8.52, 0.96, 3.63, { panes: 7, bars: [1.35, 3.1], ...dark }); f.box(b.trim, 0.87, 8.62, 0.84, 0.96, 0.1, CONCRETE); }
  for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) { const a0 = -74.46 + i * 21.75, step = 7.25, dot = (a: number): Vec2 => [23.067 + 8.166 * Math.cos(a * Math.PI / 180), 23.047 + 8.166 * Math.sin(a * Math.PI / 180)], p = dot(a0 + k * step), q = dot(a0 + (k + 1) * step), f = wall(q, p), l = span(p, q); f.glaze(k === 2 ? 0.2 : 0, k === 0 ? l - 0.2 : l, 0.42, 3.22, { panes: 1, bars: [0.9, 2.75], ...dark, rim: 0.02 }); }
  // Offices and stores
  { const f = wall([-7.7, 37.71], [9.64, 41.12]), q = (u: number) => (u + 7.7) * 1.019; f.glaze(q(-3.22), q(0.58), 1.02, 2.75, { panes: 3, ...dark }); f.glaze(q(4.08), q(5.9), 1.17, 2.34, { panes: 2, ...dark }); f.rect(b.trim, 0.02, 0.24, 0, E.officesTop - 0.15, CAP, 0.03); f.rect(b.trim, 17, 17.2, 0, E.officesTop - 0.15, CAP, 0.03); }
  { const f = wall([9.64, 41.12], [19.32, 42.59]), q = (u: number) => (u - 9.64) * 1.011; for (const [a, c] of [[10.38, 11.59], [16.42, 17.63]]) f.glaze(q(a), q(c), 1.45, 2.53, { panes: 1, ...dark }); }
  for (const u of [3.17, 7.47, 11.77]) m.solid(b.trim, box(u, 23.96, u + 1.96, 26.18), E.officesTop - 0.02, 4.96, METAL, { roof: SKY });
  // Upper windows on the bank west of the hall, beside the doors there
  { const f = wall([-20.6, -6.85], [-28.2, 33]), q = (v: number) => (v + 6.85) * 1.018; for (const v of [-4.9, -0.2, 9.4, 12.8, 16.7, 23.8]) f.glaze(q(v) - 0.75, q(v) + 0.75, 5.35, 6.75, { panes: 2, ...dark }); }
  { const f = wall([-28.33, 33.24], [-7.72, 37.74]), q = (u: number) => (u + 28.33) * 1.0235; f.glaze(q(-20.4), q(-16.2), 0.48, 3.04, { panes: 4, ...dark }); }
  for (const [u, v, a, c, y] of E.units) { m.solid(b.trim, box(u - a, v - c, u + a, v + c), E.westTop - 0.05, y, RIM, { roof: RIM }); m.solid(b.trim, box(u - a * 0.6, v - c * 0.6, u + a * 0.6, v + c * 0.6), y, y + 0.06, METAL, { roof: METAL }); }
  for (const v of [2, 11, 20, 29]) m.solid(b.trim, box(-20.6 - v * 0.19 + 2, v - 0.9, -20.6 - v * 0.19 + 5, v + 0.9), E.upperTop - 0.05, E.upperTop + 0.7, RIM, { roof: RIM });
  m.solid(b.trim, box(-9.5, 2.9, -0.3, 3.7), E.westTop + 0.25, E.westTop + 0.85, RIM, { roof: RIM, under: RIM }); for (const [u, v] of [[-2.2, 6], [-2.2, 11.5], [-11, 26], [-14, 29]]) m.post(...fed(u, v), E.westTop - 0.05, E.westTop + 0.9, 0.3, RIM);

  // Doors
  m.entries(FED_ID, (f, s, y, d) => {
    if (d.look === "shutter") { f.rect(b.trim, s - d.width / 2 - 0.1, s + d.width / 2 + 0.1, y - 0.05, 3.35, CAP, 0.03); f.shutter(s - d.width / 2, s + d.width / 2, y, 3.25, METAL); }
    else if (d.look === "flush") { flushDoor(f, s, y, d.width); if (y > 1) f.box(b.trim, s - 1, s + 1, y + 2.35, y + 2.5, 1.1, CAP); }
    else glassDoor(f, s, y, d.width, 2.35, CAP, PANE);
  });
  // Roof over the yard behind, on slim posts
  { const r = ring([[-28.3, 33.25], [-20.9, 34.87], [-22.4, 41], [-29.9, 39.3]]); m.slab(r, 3.93, 4.25, CONCRETE); m.belt(r, 4, 4.32, CAP, 0.05); for (const [u, v] of [[-29.2, 38.7], [-22.8, 40.2]]) m.post(...fed(u, v), -1, 3.95, 0.11, METAL); }
  // Terrace before the entrance, with rails beside both ramps
  { const low = m.low(TERRACE) - 0.5; for (const [p, q] of sidesOf(TERRACE)) edge(m, p, q).rect(b.panel, 0, span(p, q), low, LAND - 0.02, CONCRETE, 0.01); }
  for (const { ring: r, from, to, top: y0, foot } of RAMPS) {
    const l = span(from, to), u = (to[0] - from[0]) / l, v = (to[1] - from[1]) / l; for (const [p, q] of sidesOf(r)) { const s = (p[0] - from[0]) * u + (p[1] - from[1]) * v, t = (q[0] - from[0]) * u + (q[1] - from[1]) * v; if (Math.abs(t - s) < 1.5) continue; const y = (k: number) => y0 + (foot - y0) * Math.max(0, Math.min(1, k / l)) - m.floor; m.rail(p, q, y(s), y(t), 0.95, CAP, 1.5); m.fence(p, q, Math.max(y(s), y(t)) + 0.9, 0.05); }
  }
  for (const [p, q] of [[[29.03, 2.62], [29.03, -0.55]], [[21.03, 2.62], [29.03, 2.62]], [[29.03, -7.96], [29.03, -5.63]]] as [Vec2, Vec2][]) { m.rail(fed(...p), fed(...q), LAND, LAND, 0.95, CAP, 1.4); m.fence(fed(...p), fed(...q), LAND + 0.95, 0.05); }
  // Concrete walls that hold the bank round the yard, closed at their corners
  const turn = (o: Vec2, p: Vec2, q: Vec2, w: number): number => { const a = Math.atan2(p[1] - o[1], p[0] - o[0]), c = Math.atan2(q[1] - p[1], q[0] - p[0]); return w * Math.tan(Math.abs(Math.atan2(Math.sin(c - a), Math.cos(c - a))) / 2); };
  const meets = (p: Vec2, away: Vec2): Vec2 | undefined => WALLS.flatMap(w => w.line.flatMap((q, i): Vec2[] => Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.01 ? [w.line[i - 1], w.line[i + 1]].filter(o => o && Math.hypot(o[0] - away[0], o[1] - away[1]) > 0.01) : []))[0];
  for (const { line, thick, rise, rail, tops } of WALLS) line.slice(1).forEach((q, i) => {
    if (rise < 0.1) { ledge(line[i], q, thick / 2, rise, tops && [tops[i] - m.floor, tops[i + 1] - m.floor]); return; }
    const p = line[i], l = span(p, q), n = Math.max(1, Math.round(l / 3)), u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l, w = thick / 2, side = (a: Vec2, k: number): Vec2 => [a[0] - v * k, a[1] + u * k];
    for (let k = 0; k < n; k++) { const from = meets(p, q), to = meets(q, p), s0 = k === 0 && from ? -turn(from, p, q, w) : l * k / n, s1 = k === n - 1 && to ? l + turn(p, q, to, w) : l * (k + 1) / n, a: Vec2 = [p[0] + u * s0, p[1] + v * s0], c: Vec2 = [p[0] + u * s1, p[1] + v * s1], near = [a, c].flatMap(e => [-0.9, 0.9].map(o2 => m.ground(...side(e, o2)))), y = Math.max(...near) + rise; m.solid(b.panel, [side(a, w), side(c, w), side(c, -w), side(a, -w)], Math.min(...near) - 0.8, y, CONCRETE, { roof: CONCRETE }); if (rail) m.rail(a, c, y, y, rail, CAP, 1.4); m.fence(a, c, y + rail, w); }
  });
  /** A low kerb whose top runs straight between two levels, or follows the paving beside it. */
  function ledge(p: Vec2, q: Vec2, w: number, rise: number, ends?: [number, number]): void {
    const l = span(p, q), n = Math.max(1, Math.ceil(l / 0.8)), u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l;
    const at = (s: number, k: number): Vec2 => [p[0] + u * s - v * k, p[1] + v * s + u * k], level = (s: number) => { const t = Math.max(0.05, Math.min(l - 0.05, s)); if (ends) return ends[0] + (ends[1] - ends[0]) * t / l + rise; return Math.max(m.ground(...at(t, 0.35)), m.ground(...at(t, -0.35))) + rise; };
    const low = m.low([p, q]) - 0.7, tops = Array.from({ length: n + 1 }, (_, k): [number, number] => { const s = k === 0 ? -w : k === n ? l + w : l * k / n; return [s, level(s)]; });
    const face = (...c: [number, number, number][]) => b.panel.quad(...c.map(([s, k, y]) => { const [x, z] = at(s, k); return m.p(x, y, z); }) as [[number, number, number], [number, number, number], [number, number, number], [number, number, number]], CONCRETE);
    tops.slice(1).forEach(([t, h1], k) => { const [s, h0] = tops[k]; face([s, w, h0], [t, w, h1], [t, -w, h1], [s, -w, h0]); face([s, w, low], [t, w, low], [t, w, h1], [s, w, h0]); face([t, -w, low], [s, -w, low], [s, -w, h0], [t, -w, h1]); });
    const [[s0, y0], [s1, y1]] = [tops[0], tops[n]]; face([s0, -w, low], [s0, w, low], [s0, w, y0], [s0, -w, y0]); face([s1, w, low], [s1, -w, low], [s1, -w, y1], [s1, w, y1]);
  }
  // Bin behind the offices with a board fence on the wall beyond it, and the lamp at the foot of the walk
  { const c = Math.cos(0.412), t = Math.sin(0.412), about = (a: number, o: number): Vec2 => fed(-10.98 + a * c + o * t, 46.4 - a * t + o * c), r = ([[-1.56, -0.92], [1.56, -0.92], [1.56, 0.92], [-1.56, 0.92]] as Vec2[]).map(q => about(...q)), y = m.low(r);
    m.solid(b.trim, r, y - 0.1, y + 1.55, BIN, { roof: BIN }); m.solid(b.trim, r, y + 1.55, y + 1.72, CAP, { roof: CAP, under: CAP }); m.fence(about(-1.56, 0), about(1.56, 0), y + 1.7, 0.92); }
  { const p: Vec2 = [-25.9, 45.64], q: Vec2 = [-15, 48.96], n = 4; for (let k = 0; k < n; k++) { const at = (t: number): Vec2 => [p[0] + (q[0] - p[0]) * t / n, p[1] + (q[1] - p[1]) * t / n], [u, v] = at(k), [u1, v1] = at(k + 1), r = [fed(u, v), fed(u1, v1), fed(u1 - 0.03, v1 + 0.08), fed(u - 0.03, v + 0.08)], y = Math.max(m.ground(...fed(u - 0.3, v + 0.9)), m.ground(...fed(u1 - 0.3, v1 + 0.9))) + 0.2; m.solid(b.trim, r, y - 0.3, y + 2.1, SIDING, { roof: SIDING }); m.post(...fed(u, v), y - 0.3, y + 2.2, 0.12, CAP); m.fence(fed(u, v), fed(u1, v1), y + 2.1); if (k === n - 1) m.post(...fed(u1, v1), y - 0.3, y + 2.2, 0.12, CAP); } }
  { const at = fed(45.5, -8.9), y = m.ground(...at); m.post(...at, y - 0.2, y + 4.65, 0.16, color(0x878377)); const disc = (r: number): Vec2[] => Array.from({ length: 8 }, (_, i): Vec2 => [at[0] + r * Math.cos(i * Math.PI / 4), at[1] + r * Math.sin(i * Math.PI / 4)]); m.solid(b.trim, disc(0.4), y + 4.5, y + 4.95, SHADE, { roof: SHADE, under: SHADE }); m.solid(b.trim, disc(0.5), y + 4.92, y + 5.05, CAP, { roof: CAP, under: CAP }); m.fence([at[0] - 0.1, at[1]], [at[0] + 0.1, at[1]], y + 4, 0.1); }
}
