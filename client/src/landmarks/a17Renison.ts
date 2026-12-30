import type { Box } from "../a14Plans";
import { REN } from "../a17Plans";
import { DARK, STEEL } from "./a04Walls";
import { addPrism, color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { portal, span } from "./a16Kit";
import { ALU, BASE, CLEAR, type College, lights, MEMBRANE, patches, SMOKE, steps } from "./a17Kit";

// Renison University College: pale precast floors over split stone, with sea
// green glass in the academic centre and folded roofs over the halls (A17).

const PRECAST = color(0xe4ddcd), SPLIT = color(0xc4a88b), SEA = color(0x5f9c8c), METAL = color(0x8a959a), CREAM = color(0xe0d9cb), PLINTH = color(0xa79a88), EDGE = color(0x666d72), WOOD = color(0x7b5a3c);
const top = { roof: MEMBRANE, coping: EDGE, rise: 0.18 };

/** The kitchen yard is level with the sills of its two shutters. */
const YARD = 0.97;

export function buildRenison(m: College): void { buildNorth(m); buildCentre(m); buildWest(m); buildHall(m); buildLink(m); buildFounders(m);
  m.entries("w1246717243", (f, y, d) => portal(f, 0, y, d.width, { h: 2.2, over: 0.08, deep: d.width < 1.5 ? 0.9 : 0 }));
}

function buildNorth(m: College): void {
  const { b } = m, g = REN.north, t = REN.northTop, rows: [number, number][] = [[4.2, 6.5], [7.6, 10]];
  m.solid(b.panel, g, 2.9, t, PRECAST, top); m.solid(b.brick, g, BASE, 2.9, SPLIT, { roof: null });
  const n = m.front(g[1], g[0]), s = m.front(g[7], g[6]), w = m.front(g[10], g[9]), e = m.front(g[6], g[5]);
  lights(n, [1.8, 6.1, 10.3, 14.1, 18.1, 20.7, 24.3, 28.3, 31.9], 1.4, rows); lights(n, [6.1, 14.1, 20.6, 28.3], 1.5, [[1.4, 2.4]]); lights(s, [1.3, 5.1, 9.1, 11.7, 15.6, 18.4, 21.5], 1.4, rows); lights(s, [1.3, 5, 9.1, 11.7, 15.5, 18.4, 21.5], 1.5, [[1.4, 2.4]]);
  w.rect(b.brick, 0, 13.2, 2.9, t - 0.1, SPLIT, 0.03); lights(w, [0.7, 2.9, 5.9, 8], 1.4, rows, { out: 0.03 }); e.rect(b.brick, 0, 15, 2.9, t - 0.1, SPLIT, 0.03);
  for (const y of [2.3, 5.7, 9.05]) for (const [i, x] of [7.1, 8.8, 10.5, 12.1].entries()) e.glaze(x, x + 1.66, y, y + 0.55, { glass: i % 2 ? SMOKE : SEA, rim: 0.03, out: 0.03 });
  for (const u of [1.2, 12.3, 23.3]) for (const v of [1, 8, 16.5]) m.box(b.panel, [u - 0.35, v - 0.35, u + 0.35, v + 0.35], t, t + 0.35, ALU, { roof: DARK });
  for (const [f, s] of [[m.front(g[3], g[2]), 1.2], [m.front(g[11], g[10]), 0.5]] as const) { f.glaze(s, s + 1.5, 3.4, 9.8, { bars: [5.3, 8], glass: SEA, rim: 0.03 }); f.rect(b.glass, s + 0.03, s + 1.47, 5.3, 8, SMOKE, 0.09); lights(f, [s], 1.5, [[1.7, 2.9]]); }
  lights(m.front(g[9], g[8]), [4.4], 1.5, [[4.3, 9.9]]);
  // Entrance hall, glass towards the garden and the drive
  const r = REN.entry, h = REN.entryTop; m.solid(b.panel, r, 1.6, h, PRECAST, top); m.solid(b.brick, r, BASE, 1.6, SPLIT, { roof: null });
  const gw = m.front(r[8], r[7]); gw.glaze(0.2, 12, 1.8, 10.05, { panes: 9, bars: [5.4, 6.7], glass: CLEAR }); gw.rect(b.trim, 0, 12.2, 10.1, h - 0.05, EDGE, 0.05); const f = m.front(r[2], r[1]); f.glaze(1, 10.7, 5.9, 10.05, { panes: 8, bars: [9.2], glass: CLEAR }); f.rect(b.trim, 0, 11.7, 10.1, h - 0.05, EDGE, 0.05); f.glaze(3, 7.2, 3.1, 5.6, { panes: 4, glass: CLEAR }); f.glaze(9.9, 11, 1.7, 5.6, { glass: CLEAR });
  m.box(b.trim, [47.1, 20.13, 49.85, 26.57], 5.63, 6, EDGE, { roof: EDGE, under: EDGE }); m.box(b.brick, [49.2, 25.84, 49.8, 26.44], -0.5, 5.65, SPLIT, { roof: SPLIT }); m.box(b.panel, [47.4, 20.05, 47.8, 21.24], 0.8, 5.65, PRECAST, { roof: PRECAST });
  // Two fan units west of the block, with walls on the two far sides, so that the walk from the lane leads in
  for (const wall of [[-9.9, 6.6, -9.4, 14.1], [-9.4, 13.6, -3.3, 14.1]] as Box[]) m.box(b.brick, wall, BASE, 2.3, SPLIT, { roof: PLINTH }); for (const [u, v] of [[-4.85, 12.1], [-7.8, 12.1]]) { m.box(b.panel, [u - 1.4, v - 1.15, u + 1.4, v + 1.15], m.ground(u, v) - 0.3, m.ground(u, v) + 1.5, ALU, { roof: ALU }); m.post(u, v, m.ground(u, v) + 1.45, m.ground(u, v) + 1.6, 0.75, DARK, 12); }
}

function buildCentre(m: College): void {
  const { b } = m, g = REN.centre, t = REN.centreTop, wall = (i: number): [Face, number] => { const q = g[i], p = g[(i + 1) % g.length]; return [m.front(p, q), span(p, q)]; };
  m.solid(b.panel, g, 6.45, t, PRECAST, top); m.solid(b.brick, g, BASE, 6.45, SPLIT, { roof: null });
  // Its stair tower is brick to the top beside the entrance
  { const [f] = wall(3); f.rect(b.brick, 6, 7.9, 6.4, t - 0.05, SPLIT, 0.03); const [k, l] = wall(2); k.rect(b.brick, 0, l, 6.4, t - 0.05, SPLIT, 0.03); }
  /** A window of the upper floors: glass between two fields of green. */
  const bay = (f: Face, starts: number[], w: number, rows: [number, number, number, number][]) => { for (const [a, y0, y1, c] of rows) for (const s of starts) { f.glaze(s, s + w, a, c, { bars: [y0, y1], glass: SEA, rim: 0.05 }); f.rect(b.glass, s + 0.03, s + w - 0.03, y0, y1, SMOKE, 0.09); } };
  const [w1] = wall(11), [w2] = wall(9), [n1] = wall(0), [ea, el] = wall(3), [nb] = wall(4), [ec] = wall(5), [s1] = wall(6), [s0] = wall(8);
  bay(w1, [1.9, 5.6, 9.6, 12.4], 1.3, [[6.5, 7.6, 9.5, 10.5], [10.8, 12, 13.9, 14.8]]); lights(w1, [4.3, 7.5, 10.6], 1.55, [[2.1, 5.2]], { panes: 2 }); bay(w2, [1.6, 6.7], 1.4, [[6.5, 7.5, 9.5, 10.5], [10.8, 12, 13.9, 14.8]]); w2.glaze(0.4, 1.6, 1.4, 5, { glass: CLEAR }); w2.glaze(3.9, 5.5, 1.4, 6, { glass: CLEAR }); w2.glaze(5.7, 8, 3.6, 6.3, { panes: 2, glass: CLEAR });
  lights(n1, [2.7, 5.8, 8.8, 11.8], 1.3, [[11.8, 13.9]]); ea.rect(b.trim, 1.35, 5.3, 6.4, 15, EDGE, 0.03); ea.glaze(1.5, 5.1, 6.5, 14.4, { panes: 2, bars: steps(7.25, 0.78, 9), glass: SMOKE }); ea.glaze(1.5, 5.1, 14.45, 14.95, { glass: SEA }); ea.glaze(0.4, 2.7, 1.6, 6.2, { panes: 2, bars: [4], glass: CLEAR }); ea.glaze(5.3, Math.min(6.4, el - 0.3), 1.6, 6.2, { glass: CLEAR }); ea.glaze(2.8, 5.2, 4.1, 6.2, { panes: 2, glass: CLEAR });
  bay(nb, [1.1, 4.7], 3.25, [[6.5, 7.2, 9.4, 10], [10.8, 11.6, 13.8, 14.4]]); nb.rect(b.panel, 0, 7.2, 3.1, 3.6, SEA, 0.04); nb.glaze(0.1, 7.2, 3.65, 6.3, { panes: 4, glass: CLEAR }); lights(ec, [3.6, 8.9, 12.4], 2.4, [[11.4, 13.3]], { panes: 2 });
  bay(s1, [4.2, 6.7], 2, [[6.5, 7.3, 9.2, 10.4], [10.9, 11.7, 13.6, 14.8]]); s1.rect(b.panel, 1, 10.4, 3.1, 3.5, SEA, 0.04); s1.glaze(1.1, 10.4, 3.55, 6.3, { panes: 5, glass: CLEAR }); bay(s0, [4.6, 10.7], 1.8, [[10.9, 11.7, 13.8, 14.8]]);
  for (const [u, v] of [[34, 38], [40.6, 39.8], [48.4, 44.7], [36.9, 47], [40.9, 51.3], [45.3, 55.8], [51.7, 54.7], [55.4, 49.6], [54.9, 55.3]]) { m.box(b.panel, [u - 0.85, v - 0.65, u + 0.85, v + 0.65], t, t + 0.75, ALU, { roof: ALU }); m.post(u, v, t + 0.7, t + 0.88, 0.42, DARK, 10); }
  // Library: corners of green glass over an open reading room, and a roof laid in squares
  const L = REN.library, h = REN.libraryTop, [n, e, s] = m.sides(L); m.box(b.panel, L, 6.35, h, PRECAST, top); m.box(b.brick, L, BASE, 6.35, SPLIT, { roof: null }); for (const [f, l] of [[n, 10.5], [e, 17.1], [s, 10.5]] as const) f.rect(b.panel, 0, l, BASE, 3.1, PLINTH, 0.03); nb.rect(b.panel, 0, 8.2, BASE, 3.1, PLINTH, 0.03); s1.rect(b.panel, 0, 10.5, BASE, 3.1, PLINTH, 0.03);
  const corner = (f: Face, a: number, c: number) => { f.glaze(a, c, 6.45, h - 0.1, { panes: Math.max(1, Math.round((c - a) / 1.4)), glass: SEA, rim: 0.04 }); f.rect(b.glass, a + 0.03, c - 0.03, 6.8, 9.1, SMOKE, 0.09); }, base = (f: Face, a: number, c: number) => { f.rect(b.panel, a, c, 3.1, 3.5, SEA, 0.04); f.glaze(a + 0.04, c - 0.04, 3.55, 6.3, { panes: Math.max(1, Math.round((c - a) / 1.5)), bars: [5.8], glass: CLEAR, rim: 0.03 }); };
  corner(n, 0.05, 4.3); corner(n, 8.4, 10.4); corner(e, 0.05, 3.6); corner(e, 14.4, 17); corner(s, 0.1, 2.1); corner(s, 6.2, 10.45); base(n, 0.05, 4); base(n, 7.2, 10.4); base(e, 0.05, 5); base(e, 7.1, 10.4); base(e, 12, 17.05); base(s, 0.1, 3.2); base(s, 6.6, 10.45);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) if ((i + k) % 2) m.box(b.panel, [59.6 + i * 2.4, 42 + k * 2.6, 62 + i * 2.4, 44.6 + k * 2.6], h - 0.05, h + 0.05, CREAM, { roof: color(0xaaa49b) });
}

function buildWest(m: College): void {
  const { b } = m; // Residence with a metal roof, its kitchen, and the folded wing in the west
  { const r = REN.lounge, [n, , s] = m.sides(r), e = REN.loungeEave; m.box(b.brick, r, BASE, e, SPLIT, { roof: null }); m.gable(r, e, REN.loungeRidge, METAL, SPLIT, 0.25, false, EDGE);
    const cols = [1.2, 4.6, 8, 11.4, 14.8, 18.3, 21.7, 25, 28.5]; patches(n, b.panel, cols.map(x => x - 0.15), 1.6, 3.6, 8.9, PRECAST); lights(n, cols, 1.3, [[4, 5.8], [6.7, 8.5]], { out: 0.03 }); lights(n, cols.slice(0, 8), 1.2, [[1.6, 3]]);
    // No window stands over or beside the shutter to the yard
    patches(s, b.panel, [7.35, 10.85], 1.6, 3.6, 8.9, PRECAST); lights(s, [7.5, 11], 1.3, [[4, 5.8], [6.7, 8.5]], { out: 0.03 }); lights(s, [15.2, 18.6, 22], 1.3, [[7.1, 8.5]]); s.shutter(1.7, 5.3, YARD, 3.95, STEEL); s.rect(b.trim, 1.5, 5.5, 3.95, 4.15, EDGE, 0.06); lights(s, [10], 2.5, [[2.1, 3.9]]);
    for (const u of [7.6, 14.5, 18.2, 25.5]) m.box(b.panel, [u - 0.4, 60.8, u + 0.4, 61.6], REN.loungeRidge - 0.35, REN.loungeRidge + 0.7, STEEL, { roof: DARK }); }
  { const r = REN.rooms, t = REN.roomsTop, [, , s, w] = m.sides(r); m.box(b.brick, r, BASE, t, SPLIT, { ...top, skip: "N" }); lights(s, [4.5, 9.6, 13.4], 1.8, [[4.3, 5.5]], { panes: 2 }); lights(w, [14.8], 1.7, [[2.9, 5.2]], { panes: 2 }); lights(w, [3, 7.5, 11], 2.7, [[4.55, 6]], { panes: 2 });
    for (const v of [72.6, 77.3, 82]) { m.box(b.panel, [30.6, v - 1.4, 33, v + 1.4], t, t + 1.1, ALU, { roof: ALU }); m.box(b.panel, [27.4, v - 0.4, 30.6, v + 0.4], t + 0.15, t + 0.75, CREAM, { roof: CREAM }); m.post(31.8, v, t + 1.05, t + 1.25, 0.8, DARK, 12); } for (const u of [20.5, 22.4]) { m.box(b.panel, [u - 0.8, 79.6, u + 0.8, 81.3], t, t + 0.9, ALU, { roof: ALU }); m.post(u, 80.45, t + 0.85, t + 1, 0.55, DARK, 12); }
    const g = REN.garage; m.box(b.panel, g, BASE, REN.garageTop, PRECAST, { roof: CREAM, coping: EDGE, rise: 0.12 }); const gw = m.sides(g)[3]; gw.shutter(3.6, 7.1, YARD, 3.75, STEEL); gw.rect(b.trim, 3.4, 7.3, 3.75, 3.95, EDGE, 0.06); }
  { const r = REN.west, [, e, , w] = m.sides(r), t = REN.westTop; m.box(b.brick, r, BASE, t, SPLIT, { roof: null }); m.folds([r[0] - 0.2, r[1], r[2] + 0.2, r[3]], 9, (r[3] - r[1]) / 9, t, t + 0.8, CREAM, CREAM);
    const pairs = [0.5, 4.1, 7.8, 11.5, 15.1, 18.8, 22.5, 26.1, 29.8]; patches(w, b.panel, pairs.map(x => x - 0.2), 3.15, 2.2, 7.65, PRECAST); lights(w, pairs.flatMap(x => [x, x + 1.72]), 1.05, [[2.5, 4.7], [5.3, 7.4]], { out: 0.03 });
    const inner = [8.5, 12.15, 15.8, 19.45, 23.1, 26.8]; patches(e, b.panel, inner.map(x => x - 0.2), 3.15, 2.2, 7.65, PRECAST); lights(e, inner.flatMap(x => [x, x + 1.72]), 1.05, [[2.5, 4.7], [5.3, 7.4]], { out: 0.03 }); lights(e, [30.4, 32.2], 1.05, [[5.3, 7.4]]); lights(e, [32.2], 1.05, [[2.5, 4.7]]);
    m.box(b.brick, REN.westJoin, BASE, 9, SPLIT, top); m.box(b.brick, REN.westEnd, BASE, t, SPLIT, top); lights(m.sides(REN.westEnd)[2], [0.7, 3.5, 6.3, 9.1], 2.1, [[1.2, 4], [4.5, 7.3]], { panes: 2 }); lights(m.sides(REN.westEnd)[3], [4.7], 1.6, [[0.5, 2.7]], { panes: 2 }); }
}

function buildHall(m: College): void {
  const { b } = m, H = REN.hall, h = REN.hallTop; // Great Hall with the sunroom, and the chapel in its tower
  m.box(b.brick, H, BASE, h, SPLIT, { roof: CREAM, coping: CREAM, rise: 0.12 }); m.box(b.brick, REN.hallSouth, BASE, REN.hallSouthTop, SPLIT, { roof: CREAM, coping: CREAM, rise: 0.12 });
  const e = m.front([48.4, 86], [48.4, 62.6]); e.rect(b.panel, 0, 23.4, 3, h - 0.1, PRECAST, 0.03); lights(e, [1, 4.3, 8.8, 13.2, 17.7], 2, [[7.2, 8.5]], { panes: 2, out: 0.03 });
  { const r = REN.sunroom, [n, east, s] = m.sides(r), t = REN.sunroomTop; m.box(b.panel, r, BASE, t, PLINTH, { roof: CREAM, coping: EDGE, rise: 0.15 }); for (const f of [n, s]) { f.rect(b.panel, 0, 6.8, 3.1, 3.7, SEA, 0.04); f.glaze(0.15, 6.65, 3.75, 6.3, { panes: 5, glass: CLEAR }); } east.glaze(0.2, 4.05, 3.2, 6.3, { panes: 3, bars: [4.8], glass: CLEAR }); east.glaze(6.45, 13, 3.2, 6.3, { panes: 5, bars: [4.8], glass: CLEAR }); east.glaze(4.15, 6.35, 5.6, 6.3, { panes: 2, glass: CLEAR });
    // Pergola over the terrace
    for (const v of [68.2, 70.6]) for (const u of [55.6, 58.2]) m.post(u, v, m.ground(u, v) - 0.3, 5.5, 0.08, WOOD, 6); for (const v of [68.2, 70.6]) m.box(b.trim, [55.3, v - 0.06, 58.6, v + 0.06], 5.5, 5.68, WOOD, { roof: WOOD, under: WOOD }); for (let u = 55.5; u < 58.5; u += 0.42) m.box(b.trim, [u, 67.9, u + 0.09, 70.9], 5.68, 5.8, WOOD, { roof: WOOD, under: WOOD }); }
  const g = REN.chapel, t = REN.chapelTop, [cu, cv] = [40.3, 96.6], [ce, cn] = m.at(cu, cv);
  m.solid(b.panel, g, 5.7, t, PRECAST, top); m.solid(b.brick, g, BASE, 5.7, PLINTH, { roof: null });
  { const f = m.front(g[5], g[4]), l = span(g[4], g[5]), s = m.front(g[3], g[2]), sl = span(g[2], g[3]); f.glaze(0.25, l - 0.25, 6.2, 12.4, { bars: [8.2, 10.4], glass: SMOKE }); s.glaze(0.25, sl - 0.25, 8.4, 12.4, { bars: [10.4], glass: SMOKE }); }
  addPrism(b.glass, ce, cn, m.floor + t, m.floor + t + 1.5, 1.35, 0.1, 8, CLEAR); m.box(b.trim, [cu - 0.07, cv - 0.07, cu + 0.07, cv + 0.07], t + 1.4, t + 3.7, STEEL, { roof: STEEL }); m.box(b.trim, [cu - 0.65, cv - 0.07, cu + 0.65, cv + 0.07], t + 2.85, t + 3, STEEL, { roof: STEEL, under: STEEL });
}

function buildLink(m: College): void {
  const { b } = m, g = REN.link, t = REN.linkTop; m.solid(b.brick, g, BASE, t, SPLIT, top);
  const n = m.front(g[1], g[0]), s = m.front(g[7], g[6]), ns = [2, 6.3, 10.5, 14.8, 19.1, 23.4, 27.7], ss = [1.2, 5.5, 9.8, 14.1, 18.4, 22.6, 26.9];
  for (const [f, starts] of [[n, ns], [s, ss]] as const) { f.rect(b.panel, 0, 31, BASE, 2.7, PLINTH, 0.03); patches(f, b.panel, starts.map(x => x - 0.75), 3.6, 6.4, 12.7, PRECAST); lights(f, [...starts], 2.1, [[7.2, 8.6], [10.6, 12.1]], { panes: 2, out: 0.03 }); }
  for (const x of [1.2, 5.5, 9.8, 14.1, 26.9]) for (const y of [7.95, 11.35]) s.rect(b.glass, x + 0.04, x + 2.06, y, y + 0.62, SEA, 0.13);
  n.glaze(0.2, 5, 2.9, 6, { panes: 4, glass: CLEAR }); n.glaze(7.5, 25, 2.9, 6, { panes: 12, bars: [3.8], glass: CLEAR }); s.glaze(5.8, 7.9, 2.9, 5.9, { panes: 2, glass: CLEAR }); s.glaze(10.4, 13, 2.9, 5.9, { panes: 2, glass: CLEAR }); s.glaze(16.9, 20.4, 2.9, 5.9, { panes: 3, glass: CLEAR }); lights(s, [23.6], 1.5, [[2.8, 5]], { panes: 2 });
  for (const [a, c] of [[49.2, 58.4], [68.6, 77.7]]) { const box: [number, number, number, number] = [a, 85.5, c, 92]; m.box(b.panel, box, t, t + 1.6, ALU, { roof: STEEL }); m.sides(box).forEach((f, i) => f.louver(0.2, (i % 2 ? 6.5 : c - a) - 0.2, t + 0.2, t + 1.5)); for (const u of [a + 2.6, c - 2.6]) m.post(u, 88.7, t + 1.55, t + 1.75, 1, DARK, 14); }
  m.box(b.panel, REN.corridor, BASE, 6.1, PLINTH, top); { const [cn, , cs] = m.sides(REN.corridor); for (const f of [cn, cs]) { f.rect(b.panel, 0.2, 9.7, 2.7, 3.1, SEA, 0.04); f.glaze(0.2, 9.7, 3.15, 5.8, { panes: 7, glass: CLEAR }); } }
}

function buildFounders(m: College): void {
  const { b } = m;
  { const r = REN.founders, e = REN.foundersEave, [n, east, , w] = m.sides(r), cols = [1.2, 5.3, 9.45, 13.55, 17.65, 21.8]; m.box(b.brick, r, BASE, e, SPLIT, { roof: null }); m.gable(r, e, REN.foundersRidge, CREAM, SPLIT, 0.25, false, CREAM);
    for (const f of [w, east]) { f.rect(b.panel, 0, 24.7, BASE, 1.7, PLINTH, 0.03); patches(f, b.panel, cols.map(x => x - 0.08), 1.95, 2.3, 7.8, PRECAST); lights(f, cols, 1.8, [[3, 4.8], [5.9, 7.7]], { out: 0.03 }); patches(f, b.panel, cols, 1.8, 2.7, 2.92, SEA, 0.06); patches(f, b.panel, cols, 1.8, 5.6, 5.82, SEA, 0.06); }
    lights(n, [5.9], 1.8, [[1.8, 4]], { panes: 2 }); lights(n, [5.3], 3.1, [[4.5, 7.4]], { panes: 3 }); lights(n, [2.6, 9.6], 1.4, [[5.8, 7.5]]); }
  // Hall under a folded roof, with a row of tall windows below every fold
  { const r = REN.great, t = REN.greatTop, [, e, , w] = m.sides(r); m.box(b.brick, r, BASE, t, SPLIT, { roof: null }); m.folds([r[0] - 0.25, r[1], r[2] + 0.25, r[3]], 12, (r[3] - r[1]) / 12, t, t + 0.55, CREAM, CREAM);
    e.rect(b.panel, 13.7, 27.6, 2.9, 5.9, PRECAST, 0.03); lights(e, steps(0.15, 1.153, 24), 1.02, [[6.1, 9.7]], { out: 0.02 }); lights(e, [14, 16.3, 18.6, 20.9, 23.2, 25.5], 1.8, [[3.4, 5.6]], { out: 0.03 }); lights(e, [1.7, 4], 2, [[3.5, 5.5]], { panes: 2 });
    w.rect(b.panel, 0.2, 14.8, 2.9, 5.9, PRECAST, 0.03); lights(w, steps(0.2, 1.153, 12), 1.02, [[6.1, 9.7]], { out: 0.02 }); lights(w, [0.4, 2.7, 5, 7.3, 9.6, 11.8], 1.8, [[3.4, 5.6]], { out: 0.03 }); }
  { const r = REN.south, e = REN.southEave, [, east, s, w] = m.sides(r), cw = [1.1, 4.8, 8.4, 12, 15.7, 19.3]; m.box(b.brick, r, BASE, e, SPLIT, { roof: null }); m.gable(r, e, REN.southRidge, CREAM, SPLIT, 0.25, false, CREAM); patches(w, b.panel, cw.map(x => x + 3.3), 1.9, 5.4, 11, PRECAST); lights(w, cw.map(x => x + 3.4), 1.7, [[6.1, 8.3], [9, 10.8]], { out: 0.03 });
    const ce = [3.3, 6.9, 10.5, 14.1, 17.8]; patches(east, b.panel, ce.map(x => x - 0.1), 1.9, 5.4, 11, PRECAST); lights(east, ce, 1.7, [[6.1, 8.3], [9, 10.8]], { out: 0.03 }); lights(s, [2.4, 11], 1.7, [[6.5, 8], [9.3, 10.7]], { panes: 2 }); m.box(b.panel, REN.porch, BASE, 8.4, PRECAST, top); m.sides(REN.porch)[2].glaze(0.6, 2.6, 8, 8.3, { glass: CLEAR, rim: 0.02 }); }
  // Moffat wing, low and flat
  { const r = REN.moon, t = REN.moonTop, [, e, , w] = m.sides(r), slab = (f: Face, s: number, wide: number) => { f.glaze(s, s + wide, 2.2, 6, { bars: [3.5, 5.3], glass: SEA, rim: 0.03 }); f.rect(b.glass, s + 0.03, s + wide - 0.03, 3.5, 5.3, SMOKE, 0.09); }, slots = (f: Face, s: number) => { f.glaze(s, s + 1.55, 2.8, 5.9, { bars: [3.5, 4.3, 5.15], glass: SEA, rim: 0.03 }); for (const y of [3.52, 5.17]) f.rect(b.glass, s + 0.03, s + 1.52, y, y + 0.72, CLEAR, 0.09); };
    m.box(b.brick, r, BASE, t, SPLIT, top); m.box(b.brick, REN.moonEnd, BASE, 6, SPLIT, top); for (const s of [0.8, 3.8, 9.8, 12.8]) slab(w, s, 1.65); lights(w, [7.3], 1.9, [[2.7, 4.9]], { panes: 2 }); for (const s of [15.6, 18.8, 22, 25.2]) slots(w, s);
    const d = 3.9; for (const s of [11, 14.3, 17.4, 20.6]) slots(e, s - d); for (const s of [23.3, 26.3, 29.4, 32.4, 35.4]) slab(e, s - d, s > 35 ? 1.4 : 1.65); e.glaze(0.2, 1.8, 2.8, 5.8, { panes: 2, glass: CLEAR }); e.glaze(4.2, 6, 2.8, 5.8, { panes: 2, glass: CLEAR }); lights(m.sides(REN.moonEnd)[1], [1.5], 1.4, [[2.4, 4.7]]); m.box(b.panel, [113.4, 92, 115.2, 93.6], 6, 6.6, ALU, { roof: ALU }); }
}
