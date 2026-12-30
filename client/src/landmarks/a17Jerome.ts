import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { STJ } from "../a17Plans";
import { DARK, STEEL } from "./a04Walls";
import { color } from "./a05Shell";
import type { Box, Face } from "./a14Kit";
import { portal, span } from "./a16Kit";
import { ALU, bands, BASE, CLEAR, type College, lights, MEMBRANE, patches, SMOKE, steps } from "./a17Kit";

// St. Jerome's University: the residence tower, Sweeney and Siegfried halls, the
// lounge and dining rooms, both academic centres and Notre Dame (A17).

const RUSSET = color(0x9a4e3e), BROWN = color(0x875641), SEAM = color(0x737578), EDGE = color(0x525153), CROWN = color(0x5b595c), CREAM = color(0xd6cfc4), CONCRETE = color(0xb3a898), TINT = color(0x54646e), SLOT = color(0x343a3f);
const top = { roof: MEMBRANE, coping: EDGE, rise: 0.18 };

export function buildJerome(m: College): void { buildTower(m); buildHalls(m); buildLounge(m); buildEast(m); buildRyan(m); buildSJ2(m); }

function buildTower(m: College): void {
  const { b } = m, g = STJ.res;
  m.solid(b.brick, g, STJ.resFloor, STJ.resTop, RUSSET, { ...top, under: CREAM }); m.solid(b.panel, STJ.resBase, BASE, STJ.resFloor + 0.02, CONCRETE, { roof: null });
  /** Six floors of long windows, shifted by half a bay from floor to floor. */
  const strips = (f: Face, len: number, gap?: [number, number]) => { for (let k = 0; k < 6; k++) for (let x = k % 2 ? -2.1 : 0.45; x < len; x += 5.1) { let a = Math.max(0.35, x), c = Math.min(len - 0.35, x + 4.2); if (gap && a < gap[1] && c > gap[0]) { if (a < gap[0] - 1) c = gap[0] - 0.4; else a = gap[1] + 0.4; } if (c - a > 0.8) f.glaze(a, c, 4 + k * 2.8, 5.9 + k * 2.8, { panes: Math.max(1, Math.round((c - a) / 1.4)), glass: SMOKE, rim: 0.05 }); } };
  const wall = (i: number): [Face, number] => { const q = g[i], p = g[(i + 1) % g.length]; return [m.front(p, q), span(p, q)]; };
  const [n, nl] = wall(0), [e2, e2l] = wall(1), [n2, n2l] = wall(2), [e, el] = wall(3), [sw, sl] = wall(6), [w, wl] = wall(7);
  strips(n, nl); strips(w, wl); strips(e2, e2l, [0, 3.3]); strips(n2, n2l, [26.3, 29.3]); strips(e, el); strips(sw, sl, [34.4, 39.2]);
  sw.glaze(34.5, 39.1, 3.7, 20.3, { panes: 2, bars: steps(6.4, 2.8, 5), glass: SMOKE }); n2.glaze(26.4, 29.1, 3.1, 20.4, { panes: 2, bars: steps(6.1, 2.85, 5), glass: SMOKE }); e2.glaze(0.1, 3.2, 3.1, 20.4, { panes: 2, bars: steps(6.1, 2.85, 5), glass: SMOKE });
  { const f = m.front(g[6], g[5]); lights(f, [0.3], 5.1, steps(4, 2.8, 6).map((y): [number, number] => [y, y + 1.9]), { panes: 3 }); }
  // Ground floor: glass behind columns towards the courts, brick towards the lane
  const at = STJ.resBase, low = (i: number): [Face, number] => { const q = at[i], p = at[(i + 1) % at.length]; return [m.front(p, q), span(p, q)]; };
  for (const i of [0, 1, 2, 3]) { const [f, l] = low(i); f.rect(b.panel, 0, l, BASE, -0.5, CONCRETE, 0.03); if (i === 1) { f.glaze(0.15, 4.1, -0.4, 2.85, { panes: 3, glass: CLEAR }); f.glaze(6.4, l - 0.15, -0.4, 2.85, { panes: 12, glass: CLEAR }); f.glaze(4.1, 6.4, 2.1, 2.85, { glass: CLEAR, rim: 0.02 }); } else if (i === 3) { f.glaze(0.15, 11, -0.4, 2.85, { panes: 6, glass: TINT }); f.glaze(13.4, l - 0.15, -0.4, 2.85, { panes: 6, glass: TINT }); f.glaze(11, 13.4, 2.1, 2.85, { glass: TINT, rim: 0.02 }); } else f.glaze(0.15, l - 0.15, -0.4, 2.85, { panes: Math.round(l / 1.6), bars: [2.1], glass: i ? CLEAR : TINT }); }
  { const [f, l] = low(6); f.rect(b.brick, 0, l, -0.55, 2.95, RUSSET, 0.03); lights(f, [2.2, 13.6, 18.5, 23.3, 27.8, 41.2, 45.4, 49.6], 2.2, [[0.3, 2.3]], { panes: 2, out: 0.03 }); lights(f, [8.9, 34.7, 53.8, 60.8].filter(x => x + 2 < l), 2, [[-0.5, 1.9]], { out: 0.03 }); for (const i of [4, 5, 7, 8]) { const [k, kl] = low(i); k.rect(b.brick, 0, kl, -0.55, 2.95, RUSSET, 0.03); } }
  for (const [u, v] of [[-50.2, 13.3], [-43, 13.2], [-36, 13.2], [-29, 13.2], [-21.8, 13.3], [-21.8, 20.4], [-21.8, 27.7], [-14.4, 38], [-7.3, 38], [-0.2, 38], [7.1, 38.1], [7.1, 45.3], [7.1, 53.4], [7.1, 62.1]] as Vec2[]) m.post(u, v, m.ground(u, v) - 0.5, STJ.resFloor + 0.05, 0.19, CREAM, 10);
  m.shelter([-22.4, 30.9, -18.9, 35.8], 2.45, 2.68, SLOT, [[-19.2, 31.2], [-19.2, 35.5]]);
  // Rounded crown with a pale canopy at its side
  m.solid(b.panel, STJ.crown, STJ.resTop, STJ.crownTop, CROWN, { roof: MEMBRANE, coping: EDGE, rise: 0.25 }); m.box(b.panel, [-20.6, 42.4, -12.8, 47], STJ.crownTop, 25.8, STEEL, { roof: STEEL }); for (const u of [-19.2, -16.7, -14.2]) for (const v of [43.6, 45.8]) m.post(u, v, 25.75, 26, 0.6, DARK, 12);
  m.solid(b.panel, [[-29.3, 28.9], [-28, 27.3], [-22.5, 31.5], [-22, 37.9], [-24.1, 37.9], [-24.1, 32.9]], 22.3, 22.62, CREAM, { roof: CREAM, under: CREAM }); m.box(b.panel, [-27.2, 28.8, -26.2, 29.8], STJ.resTop, 22.35, STEEL, { roof: null });
  // Low link and the gymnasium
  { const l = STJ.low; m.solid(b.brick, l, BASE, STJ.lowTop, RUSSET, top); const f = m.front(l[6], l[5]), len = span(l[6], l[5]); f.rect(b.panel, 0, len, BASE, -0.6, CONCRETE, 0.03); lights(f, [7, 25.2, 31.7, 39.4], 1.8, [[-0.4, 1.9]]); const k = m.front(l[3], l[2]); k.glaze(0.15, 7.85, -0.4, 2.7, { panes: 6, bars: [2.2], glass: CLEAR }); }
  { const [n0, e0, s0, w0] = m.sides(STJ.gym); m.box(b.brick, STJ.gym, BASE, STJ.gymTop, RUSSET, top); for (const f of [n0, e0, s0, w0]) f.rect(b.panel, 0, 23.7 - (f === e0 || f === w0 ? 2.9 : 0), BASE, -0.6, CONCRETE, 0.03); n0.glaze(0.15, 23.5, 0.5, 3, { panes: 15, glass: CLEAR }); lights(s0, [1.6, 9.6, 17], 1.9, [[-0.45, 1.2]], { panes: 2 }); m.box(b.panel, [27.6, 71, 34.8, 74], STJ.gymTop, 9.2, STEEL, { roof: STEEL }); for (const u of [28.6, 30.3, 32, 33.7]) m.post(u, 72.5, 9.15, 9.35, 0.6, DARK, 12); m.box(b.panel, [36.4, 71.6, 38.6, 73.6], STJ.gymTop, 9.5, ALU, { roof: ALU }); }
  m.entries("w440380006", (f, y, d) => portal(f, 0, y, d.width, { h: 2.2, over: 0.1, deep: 0 }));
}

function buildHalls(m: College): void {
  const { b } = m, foot = -1.1, low: [number, number] = [-0.2, 1.1], high: [number, number] = [2.15, 3.45];
  for (const box of [STJ.northBar, STJ.southBar, STJ.middle]) { m.box(b.brick, box, foot, STJ.eave, BROWN, { roof: null }); m.box(b.panel, box, BASE, foot, CONCRETE, { roof: null }); }
  // Seamed roofs that meet at one ridge height
  for (const [x, y, z, w] of [STJ.northBar, STJ.southBar]) m.gable([x, y, z, w], STJ.eave, STJ.ridge, SEAM, BROWN, 0.8, false, EDGE);
  m.gable([28.6, 7.9, 42.2, 44.4], STJ.eave, STJ.ridge, SEAM, BROWN, 0, false, EDGE);
  for (const u of [28.6, 42.2]) { const s = u < 30 ? -1 : 1; m.box(b.trim, [Math.min(u, u + s * 0.7), 15.5, Math.max(u, u + s * 0.7), 36.8], STJ.eave - 0.2, STJ.eave, EDGE, { roof: SEAM, under: EDGE }); }
  const [n1, e1, s1, w1] = m.sides(STJ.northBar), [n2, e2, s2, w2] = m.sides(STJ.southBar), [, me, , mw] = m.sides(STJ.middle);
  lights(n1, [0.7, 3.5, 6.8, 10.2, 13.5, 16.8, 20.7, 24, 27.3, 30.5, 34, 37.3, 40.8, 44.1, 47.4, 50.8, 54.2, 58.1], 1.55, [low]); lights(n1, [0.8, 4.3, 7.7, 11.1, 14.5, 18, 21.4, 24.8, 28.3, 31.7, 35.1, 38.5, 41.9, 45.4, 48.8, 52.2, 55.6, 59], 1.55, [high]);
  lights(s1, [2, 5.3, 8.7, 12.2, 43.1, 46.5, 49.8, 53, 56.1, 59.2], 1.55, [low]); lights(s1, [0.7, 4.2, 7.8, 11.3, 14.8, 18.3, 21.8, 25.3, 42.1, 45.5, 48.9, 52.3, 55.6, 59], 1.55, [high]);
  lights(e1, [1.4, 6.1, 10.9], 1.5, [high]); lights(s2, [1, 4.4, 7.7, 11, 14.3, 17.5, 20.9, 24.2, 27.5, 30.8, 34.2, 37.5, 40.8, 44.1, 46.5], 1.5, [low]); lights(s2, [1, 4.3, 7.5, 10.7, 14, 17.2, 20.4, 23.7, 26.9, 30.1, 33.3, 36.6, 39.8, 43, 46.3], 1.5, [high]);
  lights(n2, [0.7, 3, 6.4, 9.7, 13, 42.8, 46.1], 1.5, [low]); lights(n2, [0.8, 4.1, 7.4, 10.7, 14, 31, 34.7, 38.5, 42.3, 46.1], 1.5, [high]); lights(w2, [1.7, 5.9, 10], 1.5, [low]); lights(w2, [1.3, 5.8, 10.4], 1.5, [high]); lights(e2, [1.7, 6.2, 10.7], 1.5, [high]);
  lights(mw, [0.9, 4.1, 7.4, 10.6, 13.9, 17.1, 20.4], 1.5, [high]); lights(me, [1, 4.2, 7.5, 10.8, 14, 17.3, 20.5], 1.5, [high]); lights(me, [1, 4.3, 7.5, 10.7, 13.9, 17.2, 20.3], 1.6, [low]);
  // Pale panels between groups of windows
  patches(n1, b.panel, [9.5, 23, 36.7, 50.4], 0.8, 1.7, 4, CREAM); patches(s2, b.panel, [9.7, 22.6, 35.5], 0.8, 1.6, 4, CREAM);
  // Glazed ends with the entrances
  w1.rect(b.trim, 1.9, 11, -1.05, 4, DARK, 0.03); w1.glaze(2, 5.3, -0.95, 3.9, { panes: 3, bars: [1.4], glass: CLEAR }); w1.glaze(7.9, 10.9, -0.95, 3.9, { panes: 3, bars: [1.4], glass: CLEAR }); w1.glaze(5.4, 7.8, 1.6, 3.9, { panes: 2, glass: CLEAR }); e2.glaze(4.3, 5.4, -1, 1.5, { glass: CLEAR }); e2.glaze(7.9, 10.2, -1, 1.5, { panes: 2, glass: CLEAR });
  // Kitchen between the two bars
  m.box(b.brick, STJ.prep, BASE, STJ.prepTop, BROWN, { ...top, skip: "NS" }); lights(m.sides(STJ.prep)[3], [6, 14.2], 1.8, [[-1.1, 1]], { panes: 2 }); m.box(b.panel, [17.4, 22.4, 19.4, 24.4], STJ.prepTop, 2.6, CREAM, { roof: CREAM }); m.box(b.panel, [23, 30, 26.8, 32.2], STJ.prepTop, 2.4, STEEL, { roof: STEEL }); for (const u of [24, 25.8]) m.post(u, 31.1, 2.35, 2.55, 0.7, DARK, 12);
  m.post(33.8, 23.2, 4.8, 6.2, 0.28, STEEL, 10); m.post(33.8, 23.2, 6.15, 6.3, 0.4, EDGE, 10);
}

function buildLounge(m: College): void {
  const { b } = m, h = STJ.loungeTop, g = STJ.lounge, foot = -2;
  m.box(b.brick, STJ.eastLink, BASE, 1.6, BROWN, top);
  // Foyer towards the north, glass under a seamed gable
  m.box(b.panel, STJ.foyer, BASE, STJ.foyerTop, CONCRETE, { roof: null }); m.gable(STJ.foyer, STJ.foyerTop, 5.25, SEAM, STEEL, 0.4, false, EDGE);
  { const [, e, , w] = m.sides(STJ.foyer); w.rect(b.brick, 0, 7.8, -2, 4.35, BROWN, 0.03); w.rect(b.brick, 7.8, 15.8, 1.6, 4.35, BROWN, 0.03); e.glaze(5.4, 8.5, -1.9, 4.2, { panes: 2, bars: [0.6], glass: CLEAR }); e.glaze(10.9, 15.6, -1.9, 4.2, { panes: 4, bars: [0.6], glass: CLEAR }); e.glaze(8.6, 10.8, 0.7, 4.2, { panes: 2, glass: CLEAR }); m.sides(STJ.foyer)[2].glaze(0.2, 9.9, 1.1, 4.2, { panes: 6, glass: CLEAR }); }
  m.solid(b.panel, g, BASE, h, CONCRETE, top);
  const long = m.front(g[10], g[9]), l = span(g[9], g[10]); // Along the court, behind the columns
  long.glaze(0.2, l - 0.2, foot + 0.1, 0.35, { panes: 24, glass: CLEAR }); for (const v of [15.2, 18.7, 22.1, 25.5, 29, 32.4, 35.9, 39.3, 42.8, 46.4]) m.post(74.2, v, m.ground(74.2, v) - 0.5, 0.45, 0.2, CONCRETE, 4);
  m.front(g[11], g[10]).glaze(0.2, 4.9, foot + 0.1, 0.4, { panes: 3, glass: CLEAR }); m.front(g[11], g[10]).glaze(7.2, 11.2, foot + 0.1, 0.4, { panes: 3, glass: CLEAR });
  { const n = m.front(g[3], g[2]); n.rect(b.brick, 0, 11.9, -2, h - 0.05, BROWN, 0.03); lights(n, [0.5, 3.7, 6.9, 10], 1.6, [[-0.9, 0.3]], { panes: 2 }); }
  { const s = m.front(g[7], g[6]); s.glaze(2.8, 11.2, foot + 0.1, 0.4, { panes: 5, glass: CLEAR }); }
  for (const box of STJ.walks) m.box(b.panel, box, 0.5, h, CONCRETE, { ...top, under: CREAM });
  for (const [u, v] of [[59.4, 51.3], [63, 51.3], [66.8, 51.3], [70.6, 51.3], [74.3, 51.3], [63, 48.1], [68, 48.1], [80.1, 54], [80.1, 57.8], [80.1, 61.8], [80.1, 65.6], [80.1, 69.3], [77.6, 54], [77.6, 57.8], [77.6, 61.8], [77.6, 65.6]] as Vec2[]) m.post(u, v, m.ground(u, v) - 0.5, 0.45, 0.2, CONCRETE, 4);
  // Roof of the lounge: fans, units and small domes
  m.box(b.panel, [86.9, 20.3, 91, 34.5], h, 2.86, ALU, { roof: STEEL }); for (let i = 0; i < 4; i++) m.post(88.95, 22.2 + i * 3.45, 2.82, 3.05, 1.35, DARK, 14); for (const [u, v] of [[80.4, 18], [83.4, 24], [80.2, 31], [84, 38], [79.6, 43.4]]) m.box(b.panel, [u - 0.6, v - 0.6, u + 0.6, v + 0.6], h, h + 0.55, ALU, { roof: CREAM });
  // Kitchen and dining room in the east
  {
    const c = STJ.cafe, t = STJ.cafeTop; m.solid(b.brick, c, BASE, t, BROWN, top);
    lights(m.front(c[1], c[0]), [1.8, 4.8], 1.8, [[-3, -0.7]], { panes: 2 }); lights(m.front(c[0], c[9]), [4.8], 1.6, [[-3, -0.7]], { panes: 2 }); lights(m.front(c[9], c[8]), [1.1, 3.3], 1.8, [[-1.7, -0.1]], { panes: 2 }); lights(m.front(c[2], c[1]), [1.5, 6.2, 12.7], 2.5, [[-1.8, -0.4]], { panes: 2 });
    for (const [u, v] of [[96, -8.6], [100.4, -8.8], [98, -3], [101.8, 2], [96.4, 3.6]]) { m.box(b.panel, [u - 0.8, v - 0.8, u + 0.8, v + 0.8], t, t + 0.6, ALU, { roof: ALU }); m.post(u, v, t + 0.55, t + 0.75, 0.5, DARK, 12); }
    const d = STJ.dining; m.solid(b.panel, d, BASE, STJ.diningLow - 0.1, CONCRETE, { roof: null }); const e = m.front(d[2], d[1]), s = m.front(d[3], d[2]), len = span(d[2], d[1]), sl = span(d[3], d[2]);
    for (const [f, k] of [[e, len], [s, sl]] as const) f.glaze(0.15, k - 0.15, foot + 0.1, 1.05, { panes: Math.round(k / 1.5), glass: CLEAR });
    // Pale roof, high along the lounge and low over the glass
    const p = (u: number, y: number, v: number) => m.p(u, y, v), hi = STJ.diningHigh, lo = STJ.diningLow, A: [number, number, number][] = [[91.6, hi, 9], [99.9, lo, 16.5], [99.9, lo, 32.1], [94.4, 2.5, 37.7], [91.6, hi, 37.7]], under = A.map(([u, y, v]): [number, number, number] => [u, y - 0.2, v]);
    for (let i = 1; i < 4; i++) { b.roof.tri(p(...A[0]), p(...A[i + 1]), p(...A[i]), CREAM); b.roof.tri(p(...under[0]), p(...under[i]), p(...under[i + 1]), CREAM); }
    A.forEach((q, i) => { const r = A[(i + 1) % 5]; b.trim.quad(p(r[0], r[1] - 0.2, r[2]), p(q[0], q[1] - 0.2, q[2]), p(...q), p(...r), CREAM); });
    // Wall under the high side, seen above the flat roof, and the glass gables at both ends
    b.panel.quad(p(92, h - 0.1, 9.2), p(92, h - 0.1, 37.6), p(92, hi - 0.15, 37.6), p(92, hi - 0.15, 9.2), CREAM); b.glass.quad(p(99.2, 0.9, 16), p(92.1, 0.9, 9.3), p(92.1, hi - 0.2, 9.3), p(99.2, lo, 16), CLEAR); b.glass.quad(p(92.1, 0.9, 37.6), p(93.6, 0.9, 37.6), p(93.6, 2.4, 37.6), p(92.1, hi - 0.2, 37.6), CLEAR); b.glass.quad(p(93.5, 0.9, 37.7), p(99.4, 0.9, 32.2), p(99.4, lo, 32.2), p(93.5, 2.4, 37.7), CLEAR);
  }
  m.box(b.panel, STJ.canopy, 3.4, 4, CREAM, { roof: CREAM, coping: CREAM, rise: 0.1, under: CREAM }); m.box(b.panel, [76.2, 4.9, 89.8, 9.8], h - 0.1, 3.42, CREAM, { roof: null }); { const [n, , s] = m.sides([76.2, 4.9, 89.8, 9.8]); for (const f of [n, s]) f.glaze(0.3, 13.3, 1.1, 3.2, { panes: 9, glass: SMOKE }); }
  // East residence on a pale base
  const box = STJ.east, [n, e, s, w] = m.sides(box); m.box(b.brick, box, -2, STJ.eastEave, BROWN, { roof: null }); m.box(b.panel, box, BASE, -2, CONCRETE, { roof: null }); m.gable(box, STJ.eastEave, STJ.eastRidge, SEAM, BROWN, 0.5, false, EDGE);
  const rows: [number, number][] = [[-1.1, 0.1], [1.5, 2.8], [4.2, 5.4]]; lights(n, [1.5, 5.1, 8.7, 12.2, 15.8, 19.3, 22.9, 26.5, 30, 33.5, 37.1, 40.7], 1.8, rows, { panes: 2 }); lights(n, [1.7, 5.2, 8.8, 12.3, 15.9, 19.5, 23, 26.6, 30.1, 33.7], 1.5, [[-3.3, -2.5]]); lights(s, [1.1, 4.6, 8.2, 11.8, 15.3, 18.9, 22.4, 26, 33.1, 36.7, 40.2], 1.8, rows, { panes: 2 }); lights(s, [11.9, 19, 26.1, 33.2, 40.3], 1.5, [[-3.3, -2.5]]);
  e.glaze(6, 8.5, 0.8, 5.9, { panes: 2, bars: [3.4], glass: SMOKE }); e.glaze(6, 8.5, -1.9, 0.5, { panes: 2, glass: SMOKE }); lights(w, [5.9], 2.4, [[1, 3.2], [3.4, 5.9]], { panes: 2 }); for (const at of [1.1, 3.9, 9.2, 12]) e.box(b.panel, at, at + 1.3, -4.8, -1.4, 0.45, CREAM);
  m.box(b.brick, STJ.eastStair, BASE, 5.75, BROWN, top); lights(m.sides(STJ.eastStair)[1], [1.4], 1.3, [[-2.3, -0.1]]); lights(m.sides(STJ.eastStair)[2], [0.7], 2.3, [[-1.8, 0.3], [0.9, 3], [3.5, 5.5]], { panes: 2 });
  m.entries("w43250612", (f, y, d) => d.width < 1.5 ? f.door(0, y, d.width) : portal(f, 0, y, d.width, { h: 2.2, over: 0.08, deep: 0 }));
}

function buildEast(m: College): void {
  const { b } = m, g = STJ.dame, low: [number, number] = [-2.8, -1.45], up: [number, number] = [0, 1.2]; // Notre Dame
  m.solid(b.brick, g, BASE, STJ.dameTop, BROWN, top); m.box(b.brick, STJ.dameUpper, STJ.dameTop - 0.1, 2.4, BROWN, top); m.box(b.brick, STJ.dameWest, BASE, 0.3, BROWN, top);
  lights(m.sides(STJ.dameWest)[3], [0.7, 3.9, 7.2, 10.4, 13.6], 1.75, [low], { panes: 2 }); lights(m.sides(STJ.dameWest)[0], [0.4, 3.3], 1.75, [low], { panes: 2 }); lights(m.sides(STJ.dameWest)[2], [0.5, 3.3], 1.75, [low], { panes: 2 });
  lights(m.front(g[1], g[0]), [0.7, 4.2, 7.8, 11.3], 1.8, [low, up], { panes: 2 }); lights(m.front([117, 78.2], [117, 87.2]), [0.6, 3.6, 6.6], 1.75, [low, up], { panes: 2 }); lights(m.front(g[13], g[12]), [1.3, 5.2, 8.7], 1.7, [low, up], { panes: 2 }); lights(m.front(g[11], g[10]), [1.6], 1.7, [low, up], { panes: 2 });
  lights(m.front(g[10], g[9]), [0.9], 1.7, [low, up], { panes: 2 }); lights(m.front(g[8], g[7]), [1, 4.7], 1.75, [low, up], { panes: 2 }); lights(m.front(g[6], g[5]), [0.6, 3.4], 1.75, [low, up], { panes: 2 }); lights(m.front(g[4], g[3]), [0.7, 3.5, 6.4], 1.75, [low, up], { panes: 2 });
  for (const [u, v] of [[120, 63], [125, 71], [121, 79]]) m.box(b.panel, [u - 0.9, v - 0.9, u + 0.9, v + 0.9], 2.4, 3, ALU, { roof: ALU }); m.entries("w43250623", (f, y, d) => portal(f, 0, y, d.width, { h: 2.2, over: 0.08, deep: 0 }));
}

function buildRyan(m: College): void {
  const { b } = m, g = STJ.hall, t = STJ.hallTop; m.solid(b.brick, g, BASE, t, BROWN, top);
  const w = m.front(g[0], g[g.length - 1]), e = m.front(g[2], g[1]), rows: [number, number][] = [[1, 2.35], [4.5, 5.85]];
  // Both long sides: pale panels with two bands of glass between brick piers
  for (const [f, starts, lower] of [[w, [0.75, 3.9, 7.1, 10.3, 13.5, 16.7, 19.8, 23, 26.2, 29.4], [0.75, 3.9, 7.1, 10.3, 13.5]], [e, [1.2, 4.4, 7.5, 10.8, 13.9, 17.1, 20.3, 23.5, 26.7, 29.8], [20.3, 23.8, 26.9, 29.8]]] as const) { patches(f, b.panel, [...starts], 1.95, -0.3, 6.95, CREAM); lights(f, [...starts], 1.95, rows, { rim: 0.02, out: 0.02 }); patches(f, b.panel, [...lower], 1.9, -1.4, -0.3, CREAM); lights(f, [...lower], 1.85, [[-1.3, -0.45]], { rim: 0.02, out: 0.02 }); }
  lights(m.front(g[1], g[0]), [1, 4.3, 7.7, 11, 14.4, 17.8], 1.95, rows, { panes: 2 }); m.box(b.brick, STJ.hallAnnex, BASE, 3.4, BROWN, top); for (const i of [0, 2]) lights(m.sides(STJ.hallAnnex)[i], [0.9, 4.5], 1.9, [[0.7, 2.3]], { panes: 2 }); lights(m.sides(STJ.hallAnnex)[3], [0.8, 4, 7.1, 10.3], 1.9, [[0.7, 2.3]], { panes: 2 }); lights(m.sides(STJ.hallAnnex)[3], [2.7], 1.2, [[-1.7, 0.4]]);
  { const at = (i: number): [Face, number] => [m.front(g[i + 1], g[i]), span(g[i], g[i + 1])], i = g.findIndex(p => p[0] === 67.3), [f] = at(i); for (const s of [1.2, 5, 8.8, 12.5].filter(x => x + 1.4 < at(i)[1])) { f.glaze(s, s + 1.4, 0.3, 6.9, { bars: [2.9, 3.8], glass: SMOKE }); f.rect(b.trim, s, s + 1.4, 2.9, 3.8, SLOT, 0.09); } }
  // Broad windows between dark strips in the south
  { const s: [Vec2, Vec2][] = [[g[16], g[15]], [g[14], g[13]], [g[12], g[11]], [g[10], g[9]]]; for (const [p, q] of s) { const f = m.front(p, q), l = span(p, q); if (l > 2) lights(f, [0.3], l - 0.6, [[0.8, 2.7], [4.3, 6.1]], { panes: Math.max(2, Math.round(l / 1.6)) }); f.rect(b.trim, 0, 0.18, BASE + 1, t - 0.1, SLOT, 0.03); } }
  for (const [p, q] of [[g[19], g[18]], [g[21], g[20]]]) { const f = m.front(p, q); lights(f, [0.2], span(p, q) - 0.4, [[0.8, 2.7], [4.3, 6.1]], { panes: 3 }); }
  lights(m.front(g[7], g[6]), [1.5], 12.2, [[1.6, 2.7], [4.4, 5.9]], { panes: 8 });
  { const f = m.front(g[6], g[5]); lights(f, [2.3, 6.7, 10.9], 2.9, [[1.1, 2.7], [4.5, 6.1]], { panes: 3 }); lights(f, [1.2, 7.2], 4.8, [[-2.5, -0.8]], { panes: 4 }); }
  m.solid(b.panel, [[71, 90.6], [73.5, 92.8], [67.7, 99], [65.3, 96.8]], t, 10.3, ALU, { roof: CREAM, coping: STEEL, rise: 0.1 }); m.box(b.panel, [64, 66, 66.2, 72.4], t, 8.3, STEEL, { roof: STEEL }); for (const v of [67.2, 69.2, 71.2]) m.post(65.1, v, 8.25, 8.45, 0.7, DARK, 12);
  // Glazed porches at the garden court
  m.box(b.panel, STJ.hallPorch, BASE, 0.2, CONCRETE, top); { const [n, e1, s] = m.sides(STJ.hallPorch); e1.glaze(0.2, 2.7, -3.1, -0.3, { panes: 2, glass: CLEAR }); e1.glaze(5.3, 10.9, -3.1, -0.3, { panes: 4, glass: CLEAR }); n.glaze(0.2, 5.2, -1.9, -0.3, { panes: 4, glass: CLEAR }); s.rect(b.brick, 0, 5.4, BASE, 0.1, BROWN, 0.03); }
  m.box(b.panel, STJ.hallDoor, BASE, 0.2, CONCRETE, top);
  // Lecture theatre: a brick octagon with tall windows under a pale band
  { const o = STJ.theatre; m.solid(b.brick, o, BASE, STJ.theatreTop, BROWN, { roof: MEMBRANE, coping: EDGE, rise: 0.15 }); o.forEach((q, i) => { const p = o[(i + 1) % o.length], l = span(q, p); if (i === 4 || i === 8) return; const f = m.front(p, q); f.rect(b.panel, 0, l, 0, STJ.theatreTop - 0.1, CREAM, 0.04); f.rect(b.panel, 0, l, BASE, -3.2, CONCRETE, 0.03); }); for (const [i, starts] of [[1, [2, 6.6]], [3, [1.4, 6.1, 10.9]], [5, [1.3, 5.6, 9.8]], [7, [1, 4.4, 8]]] as const) { const f = m.front(o[i + 1], o[i]); lights(f, [...starts], 1.6, [[-2.7, -0.15]], { panes: 2 }); } }
  m.entries("w43250618", (f, y, d) => portal(f, 0, y, d.width, { h: 2.2, over: 0.08, deep: 0 }));
}

function buildSJ2(m: College): void {
  const { b } = m;
  const slot = (f: Face, a: number, y0: number, y1: number) => f.glaze(a, a + 1.1, y0, y1, { bars: [y0 + (y1 - y0) / 2], glass: SMOKE, rim: 0.03 });
  const box = (r: Box, h: number, col: THREE.Color, skip = "") => { m.box(b.brick, r, BASE, h, col, { ...top, skip }); };
  box(STJ.sj2West, 6.4, RUSSET); box(STJ.sj2Shed, 4.8, RUSSET); m.box(b.panel, STJ.sj2Mid, BASE, 8.4, TINT, top); box(STJ.sj2East, 9.5, RUSSET);
  const [wn, , ws, ww] = m.sides(STJ.sj2West), [mn, , ms] = m.sides(STJ.sj2Mid), [en, ee, es] = m.sides(STJ.sj2East);
  for (const [f, l] of [[wn, 16.7], [ws, 16.7], [ww, 33.3], [en, 10.3], [ee, 33.3], [es, 10.3], [mn, 12.8]] as const) f.rect(b.panel, 0, l, BASE, -2, CONCRETE, 0.03);
  slot(wn, 2.5, -1.9, 6); slot(ws, 3.7, -1.9, 6); slot(ww, 5.9, -1.9, 6); slot(ww, 29.2, -1.9, 6); lights(ww, [11, 31.4], 1.2, [[-1.9, 0.3]]); ww.rect(b.trim, 16.8, 33.3, 1.8, 2, EDGE, 0.025); ws.rect(b.trim, 0, 16.7, 1.8, 2, EDGE, 0.025); lights(m.sides(STJ.sj2Shed)[2], [0.8], 1.6, [[0.8, 3.1]], { panes: 2 });
  for (const [f, l] of [[en, 10.3], [ee, 33.3], [es, 10.3]] as const) { f.glaze(0.15, l - 0.15, -1.9, 1.65, { panes: Math.round(l / 1.45), bars: [0], glass: TINT, rim: 0.03 }); f.rect(b.trim, 0, l, 1.7, 1.9, EDGE, 0.05); f.rect(b.trim, 0, l, 7.75, 8, EDGE, 0.04); } slot(ee, 1.4, 2, 7.7); slot(ee, 16, 2, 7.7); slot(en, 6.6, 2, 7.7);
  mn.glaze(0.15, 5, -1.9, 1.7, { panes: 3, bars: [0.4], glass: TINT }); mn.glaze(7.8, 12.65, -1.9, 1.7, { panes: 3, bars: [0.4], glass: TINT }); mn.glaze(5.1, 7.7, 0.5, 1.7, { panes: 2, glass: TINT }); mn.glaze(0.15, 12.65, 2.1, 8.1, { panes: 8, bars: [5], glass: TINT }); mn.rect(b.trim, 0, 12.8, 1.75, 2.05, ALU, 0.12);
  ms.glaze(0.15, 12.65, 2.1, 8.1, { panes: 8, bars: [5], glass: TINT }); ms.glaze(0.15, 2.6, -1.9, 1.7, { panes: 2, glass: TINT });
  for (let i = 0; i < 4; i++) { const v = -34.4 + i * 8.2; m.box(b.panel, [77.6, v, 82.8, v + 5], 9.5, 10.4, i % 2 ? ALU : STEEL, { roof: ALU }); for (const u of [78.9, 81.5]) m.post(u, v + 2.5, 10.35, 10.6, 1, DARK, 14); }
  bands(mn, 12.8, [8.25], EDGE, 0.2); m.entries("w382758901", (f, y, d) => portal(f, 0, y, d.width, { h: 2.2, over: 0.08, deep: 1.4 }));
}
