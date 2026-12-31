import type { Vec2 } from "@wc/shared";
import { HOME, NETS, PITCH, PITCHES, PLATE, SMALL_STAND, STAND, TRY } from "../a21Site";
import type { Obstacle } from "../collision";
import { addSoffit, color } from "./a05Shell";
import { BLOCK, type Court, GOLD, NIGHT, RIM, WHITE } from "./a21Kit";
import { addFlatCap } from "./eastShared";
import { straightTops } from "./straightFence";

// Warrior Field with its stands, floodlights, goals and fences, and the nets, goals and backstop of the fields west of it.

const STEEL = color(0x8d9598), WIRE = color(0x33383a), CLOTH = color(0xe8e6de), WOOD = color(0x9a7a55), YELLOW = color(0xdcae2c), PAD = color(0x2b3140);
/** Floodlight masts along both sides of the field, by place and the side that the lamps face. */
export const MASTS: [x: number, z: number, way: 1 | -1][] = [[-300.63, -484.92, -1], [-266.66, -484.73, -1], [-232.9, -484.82, -1], [-201.03, -483.56, -1], [-299.38, -573.4, 1], [-266.75, -582.31, 1], [-199.69, -573.2, 1], [-229.35, -583, 1]];
/** White tents: corners and the peaks along the middle. */
export const TENTS: { box: [number, number, number, number]; peaks: Vec2[]; eave: number; top: number }[] = [{ box: [-294.4, -581.6, -285.4, -572.6], peaks: [[-289.9, -577.1]], eave: 2.6, top: 4.9 }, { box: [-161.7, -561.7, -154.8, -549.8], peaks: [[-158.25, -558.7], [-158.25, -552.8]], eave: 3, top: 5 }];
/** Chain-link fences: the line, and its height. Each one closes against a building, another fence or itself. */
export const FENCES: { line: Vec2[]; h: number }[] = [
  // Round the lane, open at both gates, before the west tent, at the walk to Lot W and before the small stand
  { h: 1.15, line: [[-295, -570.4], [-324.3, -570.4], [-329, -565.4], [-329, -493.8], [-324.3, -488.8], [-177.2, -488.8]] }, { h: 1.15, line: [[-171.7, -497], [-171.7, -565.2], [-176.4, -570.4], [SMALL_STAND.x1, -570.4]] }, { h: 1.15, line: [[SMALL_STAND.x0, -570.4], [-213.2, -570.4]] },
  // High fence from the west gate along the walk and the gravel drive, on the bank by Columbia Street and up the east side of the lawn, open at the walk to Lot W
  { h: 2.4, line: [[-284.6, -585.8], [-291, -589.4], [-300, -591], [-329.3, -591.4], [-338.1, -585], [-341.4, -578.5], [-342.6, -566], [-342.6, -490.5], [-333.5, -476.1], [-134.2, -476.1], [-134.8, -498]] }, { h: 2.4, line: [[-135, -503.4], [-138.3, -575], [-138.7, -588], [-153.2, -589.6]] },
  // Yard on the large gravel lot, open at its gate
  { h: 2, line: [[-73.4, -668.4], [-62.6, -668.4], [-62.6, -694.6], [-80, -694.6], [-80, -668.4], [-78, -668.4]] },
];
/** Backstop of the diamond, and the low fences beside it. */
export const BACKSTOP: Vec2[] = ([[-4.4, -5.6], [0.6, -5.8], [4, -3.6], [5.5, -1], [5.5, 4.2]] as Vec2[]).map(([u, v]): Vec2 => [HOME[0] + u, HOME[1] + v]);
export const DIAMOND_FENCES: { line: Vec2[]; h: number }[] = [{ h: 5, line: BACKSTOP }, { h: 1.4, line: [[-419, -724.1], BACKSTOP[0]] }, { h: 1.4, line: [BACKSTOP[4], [-374.9, -711.4], [-374.9, -690]] }];
/** Everything that stands on the lawns: place and radius. No plant grows there. */
/** Railings of both stands, as built, for the checks. */
export const HANDRAILS: [Vec2, Vec2][] = [];
export const STANDING: [x: number, z: number, r: number][] = [...MASTS.map(([x, z]): [number, number, number] => [x, z, 1]), ...TENTS.map(({ box: [a, b, c, d] }): [number, number, number] => [(a + c) / 2, (b + d) / 2, Math.hypot(c - a, d - b) / 2])];

export function buildStadium(m: Court): Obstacle[] {
  const { b } = m, out: Obstacle[] = [], P = PLATE - m.floor, D = STAND.deck - m.floor, low = (x: number, z: number) => m.terrain.heightAt(...m.at(x, z)) - m.floor;
  const slab = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, col = STEEL) => m.box(b.trim, [x0, z0, x1, z1], y0, y1, col, { roof: null, under: col });
  const plate = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, col = STEEL) => { slab(x0, z0, x1, z1, y0, y1, col); addFlatCap(b.trim, ([[x0, z1], [x1, z1], [x1, z0], [x0, z0]] as Vec2[]).map(p => m.at(...p)), m.floor + y1, col); };
  const block = (r: Vec2[], top: number, from?: number) => out.push({ footprint: r.map(p => m.at(...p)), maxY: m.floor + top, ...(from === undefined ? {} : { minY: m.floor + from }) });
  const box = (a: number, c: number, d: number, e: number): Vec2[] => [[a, c], [d, c], [d, e], [a, e]];
  /** Rails between two places with posts, which stop a player. */
  HANDRAILS.length = 0;
  const rail = (p: Vec2, y0: number, q: Vec2, y1: number, col = RIM) => {
    HANDRAILS.push([p, q]);
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / 1.6)); if (l < 0.1) return;
    for (const h of [0.5, 1.05]) m.tube([[p[0], y0 + h, p[1]], [q[0], y1 + h, q[1]]], 0.028, col, 5);
    for (let i = 0; i <= n; i++) { const t = i / n, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, y = y0 + (y1 - y0) * t; m.tube([[x, y, z], [x, y + 1.05, z]], 0.028, col, 5); }
    const u = -(q[1] - p[1]) / l * 0.04, v = (q[0] - p[0]) / l * 0.04; block([[p[0] + u, p[1] + v], [q[0] + u, q[1] + v], [q[0] - u, q[1] - v], [p[0] - u, p[1] - v]], Math.max(y0, y1) + 1.05, Math.min(y0, y1) - 0.3);
  };

  // Grandstand: rows of aluminium benches on an open frame, closed with boards at its ends and behind
  const { x0, bay, rows, front, back, deep, rise } = STAND, x1 = x0 + 7 * bay, floor = (r: number) => D + (r + 1) * rise;
  plate(x0, back, x1, front, D - 0.08, D);
  for (let i = 0; i < 7; i++) {
    const a = x0 + bay * i, c = a + bay, n = rows[i], aisle = STAND.aisles[i], [p, q] = [aisle - STAND.aisle / 2, aisle + STAND.aisle / 2];
    for (let r = 0; r < n; r++) {
      const z = back - r * deep, y = floor(r); plate(a, z - deep, c, z, y - 0.05, y); slab(a, z - 0.03, c, z, y - rise, y - 0.05);
      // Two-step aisle and the benches on both sides of it
      plate(Math.max(a, p), z - 0.03 - deep / 2, Math.min(c, q), z, y - rise, y - rise / 2, BLOCK);
      for (const [s, t] of [[a + 0.06, p], [q, c - 0.06]]) if (t - s > 0.4) { plate(s, z - deep + 0.05, t, z - deep + 0.34, y + 0.4, y + 0.44, CLOTH); for (const x of [s + 0.3, (s + t) / 2, t - 0.3]) m.box(b.trim, [x - 0.03, z - deep + 0.12, x + 0.03, z - deep + 0.27], y, y + 0.4, STEEL, { roof: null }); }
    }
    const end = back - n * deep, top = floor(n - 1);
    rail([a, end], top, [c, end], top); m.box(b.panel, [a, end, c, end + 0.05], P - 0.6, top - 0.05, PAD, { roof: PAD }); block(box(a, end - 0.05, c, end + 0.05), top + 1);
    // Where one bay reaches further back than its neighbour, or the stand ends
    for (const [x, near] of [[a, rows[i - 1] ?? -1], [c, rows[i + 1] ?? -1]] as const) if (near < n) {
      const from = Math.max(0, near), s = back - from * deep; rail([x, s], floor(from) - (from ? 0 : rise), [x, end], top);
      for (let r = from; r < n; r++) { const z = back - r * deep; m.box(b.panel, [x - 0.03, z - deep, x + 0.03, z], P - 0.6, floor(r) - 0.02, PAD, { roof: PAD }); }
      block(box(x - 0.05, end, x + 0.05, s), floor(from) + 0.8);
    }
  }
  // The walk along the front, open only at its four stairs
  const half = STAND.stairWidth / 2, edges = [x0, ...STAND.stairs.flatMap(x => [Math.max(x0, x - half), x + half]), x1];
  for (let i = 0; i < edges.length; i += 2) if (edges[i + 1] - edges[i] > 0.1) { rail([edges[i], front], D, [edges[i + 1], front], D); m.box(b.panel, [edges[i], front - 0.05, edges[i + 1], front], P - 0.5, D - 0.02, PAD, { roof: PAD }); block(box(edges[i], front - 0.05, edges[i + 1], front + 0.05), D + 1); }
  for (const x of [x0, x1]) { rail([x, back], D, [x, front], D); m.box(b.panel, [x - 0.03, back, x + 0.03, front], P - 0.5, D - 0.02, PAD, { roof: PAD }); block(box(x - 0.05, back, x + 0.05, front), D + 1); }
  for (const x of STAND.stairs) {
    const steps = 4, run = 1.1; for (let k = 1; k < steps; k++) m.box(b.panel, [x - half, front + run * (k - 1) / 3, x + half, front + run * k / 3], P - 0.4, D - (D - P) * k / steps, BLOCK, { roof: BLOCK });
    m.box(b.panel, [x - half, front - 0.06, x + half, front], P - 0.4, D - 0.01, BLOCK, { roof: BLOCK });
    for (const s of [-half - 0.03, half + 0.03]) rail([x + s, front], D, [x + s, front + run], P);
  }
  // Two small stands by the East Gate, with a narrow gap between, and the white box behind them
  for (const [x0, x1] of SMALL_STAND.units) { const s = { ...SMALL_STAND, x0, x1 };
  for (let r = 0; r < s.rows; r++) { const z = s.front - r * s.deep, y = P + (r + 1) * s.rise; m.box(b.trim, [s.x0, z - s.deep, s.x1, z], P - 0.3, y, STEEL, { roof: STEEL }); if (r) { plate(s.x0 + 0.05, z - s.deep + 0.03, s.x1 - 0.05, z - s.deep + 0.29, y + 0.4, y + 0.44, CLOTH); for (const x of [s.x0 + 0.35, (s.x0 + s.x1) / 2, s.x1 - 0.35]) m.box(b.trim, [x - 0.03, z - s.deep + 0.12, x + 0.03, z - s.deep + 0.26], y, y + 0.4, STEEL, { roof: null }); } }
  { const end = s.front - s.rows * s.deep, y = P + s.rows * s.rise; rail([s.x0, end], y, [s.x1, end], y); for (const x of [s.x0, s.x1]) rail([x, s.front - s.deep], P + s.rise, [x, end], y); }
  }
  { const y = low(-188.4, -576); m.box(b.trim, [-189, -576.6, -187.8, -575.4], y - 0.3, y + 1.9, CLOTH, { roof: CLOTH }); block(box(-189, -576.6, -187.8, -575.4), y + 1.9); }

  // Floodlights
  for (const [x, z, way] of MASTS) {
    const y = low(x, z), top = 24.4; m.post(x, z, y - 0.4, y + 0.7, 0.42, BLOCK, 10); m.tube([[x, y + 0.6, z], [x, 13.9, z]], 0.22, STEEL, 8); m.tube([[x, 13.8, z], [x, top, z]], 0.15, STEEL, 8); block(box(x - 0.4, z - 0.4, x + 0.4, z + 0.4), top);
    for (const h of [top - 0.5, top - 1.6]) { m.box(b.trim, [x - 1.9, z - 0.06, x + 1.9, z + 0.06], h - 0.06, h + 0.06, STEEL, { roof: STEEL, under: STEEL }); for (let i = 0; i < 4; i++) { const u = x - 1.5 + i; m.box(b.panel, [u - 0.3, z + way * 0.06 - (way < 0 ? 0.4 : 0), u + 0.3, z + way * 0.06 + (way < 0 ? 0 : 0.4)], h - 0.3, h + 0.3, NIGHT, { roof: NIGHT, under: CLOTH }); } }
  }
  // Goalposts at the goal lines, soccer goals off the pitch, and the scoreboard
  for (const side of [-1, 1]) {
    const x = PITCH.x + side * (PITCH.goal + 1.9), g = PITCH.x + side * PITCH.goal, z = PITCH.z; m.tube([[x, P - 0.2, z], [x, P + 2.4, z], [x - side * 0.6, P + 3.05, z], [g, P + 3.05, z]], 0.12, YELLOW, 8); m.tube([[g, P + 3.05, z - 2.82], [g, P + 3.05, z + 2.82]], 0.08, YELLOW, 8);
    for (const q of [-2.82, 2.82]) m.tube([[g, P + 3.05, z + q], [g, P + 11.7, z + q]], 0.06, YELLOW, 6);
    m.box(b.panel, [x - 0.24, z - 0.24, x + 0.24, z + 0.24], P - 0.1, P + 1.9, PAD, { roof: PAD }); block(box(x - 0.24, z - 0.24, x + 0.24, z + 0.24), P + 3);
  }
  /** A goal by the middle of its line, the way that it opens and its size. */
  const goal = (x: number, z: number, [u, v]: Vec2, wide: number, h: number, deepness: number) => {
    const y = (a: number, c: number) => low(a, c) + (Math.abs(x - PITCH.x) < 76 && Math.abs(z - PITCH.z) < 40 ? m.terrain.parkingLift : 0), at = (s: number, d: number): Vec2 => [x - v * s - u * d, z + u * s - v * d], w = wide / 2, g = y(x, z);
    const [l, r, bl, br] = [at(-w, 0), at(w, 0), at(-w, deepness), at(w, deepness)], T = 0.055;
    m.tube([[l[0], y(...l), l[1]], [l[0], g + h, l[1]]], T, WHITE, 6); m.tube([[r[0], y(...r), r[1]], [r[0], g + h, r[1]]], T, WHITE, 6); m.tube([[l[0], g + h, l[1]], [r[0], g + h, r[1]]], T, WHITE, 6);
    for (const [p, q] of [[l, bl], [r, br]]) { m.tube([[p[0], g + h, p[1]], [q[0], y(...q) + 0.05, q[1]]], 0.03, WHITE, 5); m.tube([[p[0], y(...p) + 0.05, p[1]], [q[0], y(...q) + 0.05, q[1]]], 0.03, WHITE, 5); } m.tube([[bl[0], y(...bl) + 0.05, bl[1]], [br[0], y(...br) + 0.05, br[1]]], 0.03, WHITE, 5);
    // Net as a few cords
    for (let i = 1; i < 8; i++) { const t = -w + wide * i / 8, p = at(t, 0), q = at(t, deepness); m.tube([[p[0], g + h, p[1]], [q[0], y(...q) + 0.05, q[1]]], 0.008, CLOTH, 3); }
    for (const t of [0.33, 0.66]) { const p = at(-w, deepness * t), q = at(w, deepness * t); m.tube([[p[0], g + h * (1 - t), p[1]], [q[0], g + h * (1 - t), q[1]]], 0.008, CLOTH, 3); }
    block([l, r, br, bl], g + h);
  };
  goal(-319.2, -533.25, [1, 0], 7.4, 2.44, 1.8); goal(-181.1, -537.1, [-1, 0], 7.4, 2.44, 1.8);
  // Small goals kept beside the field
  for (const x of [-278, -223.6]) { goal(x, -563.7, [0, 1], 3.8, 1.9, 1.3); goal(x, -495, [0, -1], 3.8, 1.9, 1.3); }
  for (const { box: [a, c, d, e], long, kind } of PITCHES) {
    if (kind === "flag") continue;
    if (kind === "rugby") { for (const x of TRY) { const z = (c + e) / 2, y = low(x, z); for (const q of [-2.8, 2.8]) { m.tube([[x, y - 0.1, z + q], [x, y + 10, z + q]], 0.07, WHITE, 6); block(box(x - 0.08, z + q - 0.08, x + 0.08, z + q + 0.08), y + 10); } m.tube([[x, y + 3, z - 2.8], [x, y + 3, z + 2.8]], 0.06, WHITE, 6);} continue; }
    const wide = 7.4, h = 2.44;
    if (long === "x") { goal(a, (c + e) / 2, [1, 0], wide, h, 1.9); goal(d, (c + e) / 2, [-1, 0], wide, h, 1.9); } else { goal((a + d) / 2, c, [0, 1], wide, h, 1.9); goal((a + d) / 2, e, [0, -1], wide, h, 1.9); }
  }
  { const [x, z0, z1] = [-331, -505.25, -497], y = low(x, -501); for (const z of [z0 + 1.4, z1 - 1.4]) { m.tube([[x, y - 0.3, z], [x, 9.7, z]], 0.11, STEEL, 8); block(box(x - 0.12, z - 0.12, x + 0.12, z + 0.12), 9.8); } m.box(b.panel, [x + 0.05, z0, x + 0.35, z1], 6.34, 9.83, NIGHT, { roof: NIGHT, under: NIGHT }); m.face("E", x + 0.35).rect(b.panel, z0 + 0.3, z1 - 0.3, 9.2, 9.6, GOLD, 0.02); for (const z of [-503.4, -501.1, -498.8]) m.face("E", x + 0.35).rect(b.panel, z - 0.8, z + 0.8, 7.2, 8.5, color(0x171b20), 0.02); }
  // Benches of both teams
  for (const [z, face] of [[-495.2, -1], [-564.4, 1]] as const) for (const x of [-264.65, -250.65, -235.25]) { slab(x - 2.25, z - 0.16, x + 2.25, z + 0.16, P + 0.42, P + 0.48, WOOD); addFlatCap(b.trim, box(x - 2.25, z - 0.16, x + 2.25, z + 0.16).reverse().map(p => m.at(...p)), m.floor + P + 0.48, WOOD); m.box(b.trim, [x - 2.25, z - face * 0.2 - 0.03, x + 2.25, z - face * 0.2 + 0.03], P + 0.62, P + 0.92, WOOD, { roof: WOOD, under: WOOD }); for (const u of [-1.9, 0, 1.9]) m.box(b.trim, [x + u - 0.04, z - 0.2, x + u + 0.04, z + 0.2], P, P + 0.42, STEEL, { roof: null }); for (const u of [-1.9, 1.9]) m.box(b.trim, [x + u - 0.03, z - face * 0.2 - 0.02, x + u + 0.03, z - face * 0.2 + 0.02], P + 0.42, P + 0.7, STEEL, { roof: null }); block(box(x - 2.25, z - 0.25, x + 2.25, z + 0.25), P + 0.92); }
  // Tents on slim poles
  for (const { box: [a, c, d, e], peaks, eave, top } of TENTS) {
    const g = Math.max(low(a, c), low(d, c), low(d, e), low(a, e)), n = peaks.length, cut = (e - c) / n;
    peaks.forEach(([px, pz], i) => { const r: Vec2[] = [[a, c + cut * i], [d, c + cut * i], [d, c + cut * (i + 1)], [a, c + cut * (i + 1)]]; m.frustum(b.siding, r, g + eave, r.map((): Vec2 => [px, pz]), g + top, CLOTH); m.solid(b.siding, r, g + eave - 0.32, g + eave, CLOTH, { roof: null }); addSoffit(b.siding, r.map(p => m.at(...p)), m.floor + g + eave - 0.02, CLOTH); });
    for (let i = 0; i <= n; i++) for (const x of [a + 0.08, d - 0.08]) { const z = Math.min(e - 0.08, Math.max(c + 0.08, c + cut * i)); m.tube([[x, low(x, z) - 0.1, z], [x, g + eave, z]], 0.05, RIM, 6); block(box(x - 0.08, z - 0.08, x + 0.08, z + 0.08), g + eave); }
  }
  // Chain-link fences, drawn as posts, rails and thin wires
  for (const { line, h } of [...FENCES, ...DIAMOND_FENCES]) fence(m, out, line, h, low);
  // Volleyball nets
  for (const [p, q] of NETS) { const y = (r: Vec2) => low(...r) + m.terrain.parkingLift; for (const r of [p, q]) { m.tube([[r[0], y(r) - 0.1, r[1]], [r[0], y(r) + 2.5, r[1]]], 0.05, STEEL, 8); block(box(r[0] - 0.07, r[1] - 0.07, r[0] + 0.07, r[1] + 0.07), y(r) + 2.5); } for (const [t, w] of [[2.43, 0.035], [1.5, 0.025]]) m.tube([[p[0], y(p) + t, p[1]], [q[0], y(q) + t, q[1]]], w, CLOTH, 5); for (let i = 1; i < 30; i++) { const t = i / 30, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, g = y(p) + (y(q) - y(p)) * t; m.tube([[x, g + 1.5, z], [x, g + 2.43, z]], 0.008, WIRE, 3); } for (const t of [1.8, 2.1]) m.tube([[p[0], y(p) + t, p[1]], [q[0], y(q) + t, q[1]]], 0.008, WIRE, 3); }

  // Benches of the players beside the backstop
  for (const [a, c, d, e] of [[-394.6, -726.6, -386.2, -724.5], [-374.5, -713, -372.4, -704.4]]) {
    const r = box(a, c, d, e), g = Math.max(...r.map(p => low(...p))), foot = Math.min(...r.map(p => low(...p))) - 0.3, wide = d - a > e - c;
    m.box(b.panel, [a, c, d, e], foot, g + 0.08, BLOCK, { roof: BLOCK }); m.box(b.panel, wide ? [a, c, d, c + 0.12] : [d - 0.12, c, d, e], g, g + 2.3, NIGHT, { roof: NIGHT }); m.box(b.panel, [a - 0.2, c - 0.2, d + 0.2, e + 0.2], g + 2.3, g + 2.42, RIM, { roof: RIM, under: RIM });
    for (const p of wide ? [[a + 0.1, e - 0.1], [d - 0.1, e - 0.1]] : [[a + 0.1, c + 0.1], [a + 0.1, e - 0.1]]) m.tube([[p[0], g, p[1]], [p[0], g + 2.3, p[1]]], 0.05, STEEL, 6);
    m.box(b.trim, wide ? [a + 0.4, c + 0.2, d - 0.4, c + 0.6] : [d - 0.6, c + 0.4, d - 0.2, e - 0.4], g + 0.08, g + 0.5, WOOD, { roof: WOOD }); block(wide ? box(a, c, d, c + 0.6) : box(d - 0.6, c, d, e), g + 2.3);
  }
  return out;
}

/** A chain-link fence with a straight top edge. The posts and the mesh reach down to the ground. */
export function fence(m: Court, out: Obstacle[], line: Vec2[], h: number, low: (x: number, z: number) => number): void {
  const posts = straightTops(line, h, low), rows = h > 3 ? 6 : h > 2 ? 4 : 2;
  posts.forEach((p, i) => {
    m.tube([[p.x, p.ground - 0.2, p.z], [p.x, p.top, p.z]], h > 3 ? 0.055 : 0.032, WIRE, 5); const q = posts[i + 1]; if (!q) return;
    const l = Math.hypot(q.x - p.x, q.z - p.z), u = -(q.z - p.z) / l * 0.05, v = (q.x - p.x) / l * 0.05, at = (t: number, up: number): [number, number, number] => { const top = p.top + (q.top - p.top) * t, foot = p.ground + (q.ground - p.ground) * t + 0.05; return [p.x + (q.x - p.x) * t, top + (foot - top) * (1 - up), p.z + (q.z - p.z) * t]; };
    m.tube([at(0, 1), at(1, 1)], 0.026, WIRE, 5); for (let r = 0; r < rows; r++) m.tube([at(0, r / rows), at(1, r / rows)], 0.007, WIRE, 3);
    // The mesh as a few crossed wires
    const cross = 6; for (let k = 0; k < cross; k++) for (const [s, e] of [[k, k + 1], [k + 1, k]]) m.tube([at(s / cross, 0), at(e / cross, 1)], 0.005, WIRE, 3);
    out.push({ footprint: ([[p.x + u, p.z + v], [q.x + u, q.z + v], [q.x - u, q.z - v], [p.x - u, p.z - v]] as Vec2[]).map(r => m.at(...r)), maxY: m.floor + Math.max(p.top, q.top) });
  });
}
