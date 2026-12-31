import type { Vec2 } from "@wc/shared";
import { box, DECK, DECK_EDGE, DECK_RING, RAMP, TOWER_TOP, TOWERS } from "../a23Plans";
import { DECK_ROWS, DECK_TOWER, hatching } from "../a23Site";
import type { Obstacle } from "../collision";
import { fillLot, type OpenBay } from "../parkedCars";
import { LOT_CARS, LOT_WHITE } from "./aCoreShared";
import { DARK } from "./a04Walls";
import { addLeafyShrub } from "./a05Buildings";
import { addSoffit, color } from "./a05Shell";
import { opening, PALE, SILVER, type Park } from "./a23Kit";
import { addCar, addFlatCap, addLamppost } from "./eastShared";

// The parking deck of OpenText. Cars park below it, drive up the ramp in its middle and park on top. Both levels are open to
// walk and to drive, and only the stair towers, the walls of the ramp and the parapets stand in the way.

const CONCRETE = color(0xcbc6ba), TOP = color(0xc4bfb3), UNDER = color(0xa9a59b), SOIL = color(0x6b5a47), LEAVES = [0x5f7a3c, 0x6f8743, 0x4f6a35].map(color);
const { left: L, right: R, north: N, south: S, notchU: NU, notchV: NV } = DECK_EDGE, T = DECK.thick, WALL = 0.32, HEAD = RAMP.foot - 0.7;
/** Planters on the upper level: outline in the axes of the deck. */
export const PLANTERS: Vec2[][] = ([[-31.7, -19.67, -20.8, -17.22], [20.4, -19.67, 31.36, -17.22], [20.4, 13.95, 31.36, 16.4], [-43.3, -51.8, -37.4, -45.8], [37.3, -51.8, 43.1, -45.8], [-25.8, 45.4, -20, 51.4]] as [number, number, number, number][]).map(box);
export const DECK_LAMPS: Vec2[] = [[-26.26, -32.9], [25.9, -32.9], [-26.26, -1.3], [25.9, -1.3], [-8.92, 31.5], [25.91, 31.2]];
/** Middle of every pillar below the deck. */
export const PILLARS: Vec2[] = [L + 0.48, NU + 0.47, RAMP.left - 0.2, RAMP.right + 0.2, 25.96, R - 0.48].flatMap((u, i) => [N + 0.45, -39.65, -28.39, -17.11, -5.82, 5.43, 16.73, 27.97, 39.21, S - 0.46].map((v): Vec2 => [u, v]).filter(([, v]) => !(i === 0 && v > NV) && !((i === 2 || i === 3) && v > RAMP.foot && v < RAMP.crest + 1)));

export function buildDeck(m: Park): Obstacle[] {
  const { b, terrain } = m, obstacles: Obstacle[] = [], y = (h: number) => m.floor + h;
  const local = (ring: Vec2[]): Vec2[] => ring.map(([u, v]) => m.at(u, v));
  // ---- The slab, open over the ramp ----
  const slot = box([RAMP.left, HEAD, RAMP.right, RAMP.crest]);
  addFlatCap(b.siding, local(DECK_RING), y(DECK.top), TOP, [local(slot)]);
  // Ceiling in strips round the ramp
  for (const r of [[L, N, R, HEAD], [L, HEAD, RAMP.left, NV], [RAMP.right, HEAD, R, RAMP.crest], [NU, RAMP.crest, R, S], [NU, NV, RAMP.left, RAMP.crest]] as [number, number, number, number][]) if (r[3] - r[1] > 0.05) addSoffit(b.trim, local(box(r)), y(DECK.under), UNDER);
  /** A wall along a line, in the axes of the deck. */
  const wall = (p: Vec2, q: Vec2, half: number, from: number | null, to: number, col = CONCRETE) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = -(q[1] - p[1]) / l * half, c = (q[0] - p[0]) / l * half, ring: Vec2[] = [[p[0] + a, p[1] + c], [q[0] + a, q[1] + c], [q[0] - a, q[1] - c], [p[0] - a, p[1] - c]];
    const low = from ?? Math.min(...ring.map(r => m.ground(...r))) - 0.5; m.solid(b.panel, ring, low, to, col, { roof: null, ...(from === null ? {} : { under: UNDER }) }); addFlatCap(b.panel, local(ring), y(to), col); obstacles.push(m.solidBetween(ring, from, to));
  };
  // Parapets with their beams hang over the open sides, so that cars and people pass below them
  DECK_RING.forEach((p, i) => { const q = DECK_RING[(i + 1) % DECK_RING.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (q[0] - p[0]) / l * T / 2, v = (q[1] - p[1]) / l * T / 2; wall([p[0] - v + u, p[1] + u + v], [q[0] - v - u, q[1] + u - v], T / 2, DECK.beam, DECK.parapet); });
  wall([RAMP.left, HEAD - T / 2], [RAMP.right, HEAD - T / 2], T / 2, DECK.beam, DECK.parapet);
  // ---- The ramp ----
  const foot = Math.max(m.ground(0, RAMP.foot), m.ground(RAMP.left + 1, RAMP.foot), m.ground(RAMP.right - 1, RAMP.foot)) + 0.01;
  for (const u of [RAMP.left - WALL / 2, RAMP.right + WALL / 2]) wall([u, HEAD - T], [u, RAMP.crest], WALL / 2, null, DECK.parapet);
  const strip = 6, run = RAMP.crest - RAMP.foot, rise = (v: number) => foot + (DECK.top - foot) * (v - RAMP.foot) / run;
  for (let i = 0; i < strip; i++) { const v0 = RAMP.foot + run * i / strip, v1 = RAMP.foot + run * (i + 1) / strip; b.siding.quad(m.p(RAMP.left, rise(v1), v1), m.p(RAMP.right, rise(v1), v1), m.p(RAMP.right, rise(v0), v0), m.p(RAMP.left, rise(v0), v0), TOP, 4, 2); }
  // The space under its upper end is closed
  { const ring = box([RAMP.left - WALL, RAMP.crest, RAMP.right + WALL, RAMP.crest + 0.25]); m.solid(b.panel, ring, Math.min(...ring.map(r => m.ground(...r))) - 0.5, DECK.under + 0.05, CONCRETE, { roof: null }); obstacles.push(m.solidBetween(ring, null, DECK.under)); }
  // What people stand on: straight strips at the level of the slab, and the ramp
  const deck = (p: Vec2, q: Vec2, half: number, h0: number, h1: number) => terrain.addDeck(m.at(...p), m.at(...q), half, y(h0), y(h1));
  deck([L, (N + HEAD) / 2], [R, (N + HEAD) / 2], (HEAD - N) / 2, DECK.top, DECK.top); deck([(L + RAMP.left) / 2, HEAD], [(L + RAMP.left) / 2, NV], (RAMP.left - L) / 2, DECK.top, DECK.top); deck([(R + RAMP.right) / 2, HEAD], [(R + RAMP.right) / 2, RAMP.crest], (R - RAMP.right) / 2, DECK.top, DECK.top);
  deck([NU, (RAMP.crest + S) / 2], [R, (RAMP.crest + S) / 2], (S - RAMP.crest) / 2, DECK.top, DECK.top); deck([(RAMP.left + RAMP.right) / 2, RAMP.foot], [(RAMP.left + RAMP.right) / 2, RAMP.crest], (RAMP.right - RAMP.left) / 2, foot, DECK.top);
  // ---- Pillars and beams below ----
  for (const [u, v] of PILLARS) { const r = box([u - 0.32, v - 0.32, u + 0.32, v + 0.32]); m.solid(b.panel, r, Math.min(...r.map(p => m.ground(...p))) - 0.5, DECK.under, PALE, { roof: null }); obstacles.push(m.solidBetween(r, null, DECK.under)); }
  for (const v of [-39.65, -28.39, -17.11, -5.82, 5.43]) for (const [p, q] of [[L + T, RAMP.left - WALL], [RAMP.right + WALL, R - T]]) m.solid(b.panel, box([p, v - 0.25, q, v + 0.25]), DECK.beam, DECK.under + 0.02, UNDER, { roof: null, under: UNDER });
  for (const v of [27.97, 39.21]) m.solid(b.panel, box([NU + T, v - 0.25, R - T, v + 0.25]), DECK.beam, DECK.under + 0.02, UNDER, { roof: null, under: UNDER });
  // ---- Stair towers ----
  for (const { box: r, high } of TOWERS) {
    const [p, q, s, t] = r, ring = box(r), low = Math.min(...ring.map(c => m.ground(...c))) - 0.5;
    m.solid(b.panel, ring, low, TOWER_TOP, SILVER, { roof: SILVER, coping: PALE, rise: 0.15 }); obstacles.push(m.solidBetween(ring, null, TOWER_TOP));
    for (const f of [m.between([p, t], [s, t]), m.between([s, q], [p, q])]) f.glaze(0.4, s - p - 0.4, DECK.top + 2.5, TOWER_TOP - 0.3, { panes: Math.round((s - p) / 1.2), rim: 0.05, frame: DARK });
    const f = high === "N" ? m.between([s, q], [p, q]) : high === "S" ? m.between([p, t], [s, t]) : high === "E" ? m.between([s, t], [s, q]) : m.between([p, q], [p, t]), wide = high === "N" || high === "S" ? s - p : t - q;
    f.rect(b.trim, wide / 2 - 0.63, wide / 2 + 0.63, DECK.top, DECK.top + 2.2, DARK, 0.03); f.rect(b.panel, wide / 2 - 0.53, wide / 2 + 0.53, DECK.top + 0.02, DECK.top + 2.1, SILVER, 0.05); f.rect(b.glass, wide / 2 - 0.3, wide / 2 + 0.3, DECK.top + 1.1, DECK.top + 1.95, DARK, 0.07);
  }
  m.each(DECK_TOWER, (f, c, level, door) => opening(f, c, level, door));
  // ---- The upper level ----
  const seat = DECK.top + 0.55;
  for (const r of PLANTERS) {
    const [[p, q], , [s, t]] = r; m.solid(b.panel, r, DECK.top - 0.02, seat, CONCRETE, { roof: SOIL }); obstacles.push(m.solidBetween(r, DECK.top - 0.3, seat));
    for (let u = p + 0.75; u < s - 0.5; u += 1.35) for (let v = q + 0.7; v < t - 0.4; v += 1.35) { const [e, n] = m.at(u, v), k = Math.abs(Math.round(u * 7 + v * 3)); addLeafyShrub(b, e, n, y(seat) - 0.1, 0.55 + k % 3 * 0.06, 0.7 + k % 4 * 0.13, LEAVES[k % 3]); }
  }
  for (const [u, v] of DECK_LAMPS) { const [e, n] = m.at(u, v); addLamppost(b, e, n, y(DECK.top), 0.46); m.solid(b.panel, box([u - 0.35, v - 0.35, u + 0.35, v + 0.35]), DECK.top - 0.02, DECK.top + 0.7, CONCRETE, { roof: CONCRETE }); obstacles.push(m.solidBetween(box([u - 0.35, v - 0.35, u + 0.35, v + 0.35]), DECK.top - 0.3, DECK.top + 6)); }
  // Bays: white lines on the slab, and cars in as many of them as in any other lot
  // The offset of the usual paint would let these lines show through the parapet at eye level
  const mark = DECK.top + 0.025, open: OpenBay[] = [], from0 = WALL + 0.06, bare = ([u, v]: Vec2) => u > L + from0 && u < R - from0 && v > N + from0 && v < S - from0 && (u > NU + from0 || v < NV - from0), stripe = (p: Vec2, q: Vec2, half = 0.055) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), a = -(q[1] - p[1]) / l * half, c = (q[0] - p[0]) / l * half; b.trim.quad(m.p(p[0] + a, mark, p[1] + c), m.p(q[0] + a, mark, q[1] + c), m.p(q[0] - a, mark, q[1] - c), m.p(p[0] - a, mark, p[1] - c), LOT_WHITE); };
  let seed = 0;
  for (const { from, to, bays, deep, high, hatched = [] } of DECK_ROWS) if (high !== false) for (let i = 0; i <= bays; i++) {
    const head: Vec2 = [from[0] + (to[0] - from[0]) * i / bays, from[1] + (to[1] - from[1]) * i / bays]; let s0 = 0; while (s0 < 0.4 && !bare([head[0] + deep[0] * s0, head[1] + deep[1] * s0])) s0 += 0.01; stripe([head[0] + deep[0] * s0, head[1] + deep[1] * s0], [head[0] + deep[0], head[1] + deep[1]]); if (i === bays) break;
    const step: Vec2 = [(to[0] - from[0]) / bays, (to[1] - from[1]) / bays], c: Vec2 = [head[0] + step[0] / 2 + deep[0] / 2, head[1] + step[1] / 2 + deep[1] / 2], k = seed++;
    if (hatched.includes(i)) { const s = 0.06, near: Vec2 = [head[0] + deep[0] * s, head[1] + deep[1] * s]; for (const [p, q] of hatching([near, [near[0] + step[0], near[1] + step[1]], [head[0] + deep[0], head[1] + deep[1]], 1.15, 0.8])) stripe(p, q); continue; }
    const [e, n] = m.at(...c), [e1, n1] = m.at(c[0] + deep[0], c[1] + deep[1]); open.push({ at: [e, n], park: () => addCar(b.car, e, n, y(DECK.top) + 0.005, Math.atan2(n1 - n, e1 - e), LOT_CARS[(k * 3) % 8]) });
  }
  fillLot(DECK_TOWER, open);
  return obstacles;
}
