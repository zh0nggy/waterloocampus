import type { Vec2 } from "@wc/shared";
import { ROTUNDA, UTD } from "../a17Plans";
import { DARK, STEEL } from "./a04Walls";
import { addPrism, color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { portal, span } from "./a16Kit";
import { ALU, bands, BASE, CLEAR, type College, lights, PALE, patches, SMOKE, steps } from "./a17Kit";

// United College: the residence and dining halls of the sixties, the Green Wing
// and the apartments for graduate students (A17).

const DEEP = color(0x7a4a3a), BRICK = color(0x985b43), BASALT = color(0x55534f), CREAM = color(0xd1cac2), SATIN = color(0xa7aba9), PEARL = color(0xe2e0d7), STORM = color(0x7c8287), WATER = color(0x2a93b4), LAPIS = color(0x7ab4cc), LIME = color(0xa1af51), COAL = color(0x4b4c53), CONCRETE = color(0xb8ac9a);

export function buildUnited(m: College): void {
  const { b } = m;
  // West wing: three floors of rooms above a blind base, with four bays
  {
    const [nw, ne, se, sw] = UTD.west, w = m.front(nw, sw), e = m.front(se, ne), len = span(nw, sw), top: [number, number][] = [[12.1, 13.7]], rows: [number, number][] = [[6.4, 8], [9.2, 10.7]];
    m.solid(b.brick, UTD.west, BASE, UTD.westTop, DEEP, { roof: BASALT, coping: ALU, rise: 0.15 });
    for (const [f, starts] of [[w, [0.9, 4.6, 8.4, 12.2, 19.7, 23.5, 27.2, 31, 34.7, 38.5, 42.3, 46, 49.8, 57.3, 61, 64.8, 68.6]], [e, [1.5, 5.2, 9, 12.8, 16.5, 20.3, 24, 27.8, 42.8, 46.6, 50.3, 54.1, 57.9, 61.6, 65.4, 69.2]]] as const) { lights(f, [...starts], 2.5, rows, { panes: 2 }); lights(f, starts.flatMap(s => [s - 0.05, s + 1.35]), 1.2, top); bands(f, 72.5, [5.7, 8.6, 11.4], PALE, 0.1); }
    lights(m.front(sw, se), [8], 2.4, [[9.3, 11.2], [11.9, 13.6]], { panes: 2 }); lights(m.front(ne, nw), [1], 2.6, [[9.3, 11.2], [11.9, 13.6]], { panes: 2 });
    UTD.bays.forEach((bay, i) => {
      m.box(b.brick, bay, BASE, 14.3, i > 2 ? BRICK : DEEP, { roof: BASALT, coping: ALU, rise: 0.12 });
      const [n, , s, west] = m.sides(bay);
      if (i === 0) lights(n, [0.85], 3.5, [[6.9, 8], [9.6, 10.8], [12.4, 13.5]], { panes: 3 }); else if (i === 3) lights(s, [1], 3.5, [[6.9, 8], [9.6, 10.8], [12.4, 13.5]], { panes: 3 }); else { lights(west, [1.95], 1.1, [[6.4, 8], [9.2, 10.7], [12.1, 13.7]]); lights(n, [0.5], 1.8, [[6.4, 8.1], [9.2, 10.9], [12, 13.7]]); }
      if (i === 0 || i === 3) lights(west, [1.1], 0.9, [[6.8, 8.3], [9.6, 11.1], [12.3, 13.8]]);
    });
    // Porch at the north door
    const [a, n0, c] = UTD.porch, north = m.front([c, -0.2], [a, -0.2]); m.shelter(UTD.porch, 8.5, 8.9, STEEL, [[a + 0.25, n0 + 0.25], [c - 0.25, n0 + 0.25]]);
    north.glaze(0.6, 4, 6, 8.45, { panes: [1.15, 3.45], glass: CLEAR });
  }
  // Dining hall, kitchen and their upper roofs
  {
    const g = UTD.main, wall = (i: number): Face => m.front(g[(i + 1) % g.length], g[i]);
    m.solid(b.brick, g, BASE, UTD.mainTop, BRICK, { roof: BASALT, coping: ALU, rise: 0.15 });
    lights(m.front(g[0], g[11]), [15.9], 1.1, [[5.6, 7.8]]); lights(wall(0), [2.9], 2, [[5.3, 7.6]], { panes: 2 }); lights(wall(2), steps(1.2, 2.2, 6), 1.5, [[5.5, 6.9]]);
    // Tall glass beside the round pavilion
    const se = m.front(g[6], g[5]), len = span(g[5], g[6]); se.glaze(0.4, len - 0.5, 4.75, 8.1, { panes: 5, bars: [6.4], glass: CLEAR }); se.glaze(0.4, 1.7, 2.1, 4.65, { glass: CLEAR }); se.glaze(4.4, len - 0.5, 2.1, 4.65, { panes: 3, glass: CLEAR }); se.rect(b.panel, 0, len, 8.3, 9.8, CREAM, 0.03);
    m.box(b.panel, [23.3, -2, 38, 2.1], UTD.mainTop - 0.05, 11.6, ALU, { roof: ALU }); m.box(b.glass, [24.3, -1, 36.4, 1], 11.5, 11.72, SMOKE, { roof: SMOKE }); for (const u of [27.3, 30.3, 33.4]) m.box(b.trim, [u - 0.06, -1, u + 0.06, 1], 11.5, 11.8, ALU, { roof: ALU });
    for (const u of [26, 30, 34, 37.9]) { m.box(b.panel, [u - 0.6, 2.7, u + 0.6, 3.9], 10, 10.75, ALU, { roof: ALU }); m.post(u, 3.3, 10.7, 10.85, 0.36, DARK, 10); } m.plant([38, 6.6, 42, 8.2], 10, 10.9, ALU);
    m.box(b.brick, UTD.kitchen, BASE, 8.8, BRICK, { roof: BASALT, coping: ALU, rise: 0.12 }); lights(m.sides(UTD.kitchen)[3], [0.7, 3, 5.4], 1.4, [[6.5, 8.2]]); lights(m.sides(UTD.kitchen)[2], [1.4], 1.5, [[4.9, 7.2]]); for (const u of [21.1, 23.9]) m.post(u, 15, 8.75, 9.05, 0.42, DARK, 10);
    m.box(b.brick, UTD.hall, BASE, UTD.hallTop, BRICK, { roof: BASALT, coping: ALU, rise: 0.15 }); m.box(b.panel, UTD.fans, UTD.hallTop - 0.05, 13.6, ALU, { roof: STEEL }); for (const s of m.sides(UTD.fans)) s.louver(0.5, 7.5, 12.1, 13.3); for (const u of [30, 32.9, 35.8]) for (const v of [22, 24.2, 26.4, 28.2]) m.post(u, v, 13.55, 13.8, 0.55, DARK, 12);
  }
  // Common rooms round the court, with a gallery of glass between brick piers and a bridge to the west wing
  {
    const top = UTD.coreTop; m.solid(b.brick, UTD.core, BASE, top, BRICK, { roof: BASALT, coping: PALE, rise: 0.15 }); m.box(b.brick, UTD.bridge, UTD.bridgeFoot, top, BRICK, { roof: BASALT, coping: PALE, rise: 0.15, under: CREAM });
    for (const v of [17.8, 24.3]) m.plant([43.1, v - 0.8, 44.6, v + 0.8], top, top + 0.7, ALU);
    lights(m.front([21.1, 30.6], [13, 30.6]), [1.2], 1.7, [[6.4, 8.4]]);
    const s = m.front([13, 41.8], [48.9, 41.8]); s.rect(b.panel, 0, 35.9, 8.75, 9.7, PALE, 0.04); s.rect(b.panel, 8.1, 35.9, 5.9, 6.3, CREAM, 0.05);
    s.glaze(0.4, 3, 6, 8.6, { panes: 2, glass: CLEAR }); s.glaze(4.4, 7.8, 8.25, 8.7, { panes: 3, glass: CLEAR }); s.glaze(7.05, 8, 6, 8.2, { glass: CLEAR });
    for (let i = 0; i < 9; i++) { const l = 8.3 + i * 3.07; s.glaze(l + 0.75, Math.min(35.6, l + 2.95), 6.32, 8.7, { panes: 2, glass: CLEAR, rim: 0.03 }); }
    lights(s, [15.7, 18.9, 28.2, 31.5], 1.9, [[4.3, 5.6]], { panes: 2 }); lights(s, [22.4], 0.3, [[4.3, 5.6]]);
    m.box(b.panel, [15.8, 41.8, 21.4, 45.2], 8.89, 9.72, PALE, { roof: STEEL, under: PALE }); m.box(b.brick, [15.23, 44.7, 16.56, 45.43], BASE, 10.45, BRICK, { roof: PALE }); m.box(b.brick, [20.79, 44.5, 21.38, 45.1], BASE, 8.92, BRICK, { roof: BRICK });
    m.box(b.panel, UTD.shelter, 6.35, 6.8, STEEL, { roof: STEEL, under: PALE }); m.box(b.panel, UTD.shelter, BASE, 3.89, CONCRETE, { roof: CONCRETE }); for (const u of [35.2, 39.3]) for (const v of [44, 46.2]) m.post(u, v, 3.8, 6.4, 0.08, STEEL, 8);
    for (const u of [35.12, 39.38]) m.rail([[u, 42], [u, 46.3]], 3.89);
  }
  // Round pavilion under a flat cone, and the link behind it
  {
    const [x, z, r] = UTD.rotunda, [e, n] = m.at(x, z); m.solid(b.panel, ROTUNDA, BASE, 6.3, CREAM, { roof: null }); addPrism(b.roof, e, n, m.floor + 6.25, m.floor + 7.06, r + 0.45, 1, 24, ALU); addPrism(b.trim, e, n, m.floor + 6.05, m.floor + 6.27, r + 0.45, r + 0.45, 24, STEEL); m.post(x, z, 7, 8, 0.95, ALU, 16); m.post(x, z, 7.95, 8.1, 1.15, STEEL, 16);
    ROTUNDA.forEach((p, i) => { const q = ROTUNDA[(i + 13) % 14], mid: Vec2 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (mid[0] < 45.6 && mid[1] > 8.4 && mid[1] < 13.6) return; const f = m.front(p, q); f.glaze(0.55, 1.65, 2.3, 5.6, { bars: [4.6], glass: SMOKE }); });
    m.box(b.brick, UTD.neck, BASE, 6, DEEP, { roof: BASALT });
    m.solid(b.brick, UTD.link, BASE, UTD.linkTop, BRICK, { roof: CREAM, coping: PALE, rise: 0.12 }); lights(m.front([52.1, 19.5], [48.1, 19.5]), [1.1], 2.1, [[6, 8.4]], { panes: 2 });
  }
  // South wing
  {
    m.box(b.brick, UTD.south, BASE, UTD.southTop, BRICK, { roof: CREAM, coping: PALE, rise: 0.15 }); m.box(b.brick, UTD.southBay, BASE, UTD.southTop, DEEP, { roof: CREAM, coping: PALE, rise: 0.12 });
    const [, e, s, w] = m.sides(UTD.south); lights(w, steps(9.9, 3.6, 7), 2.7, [[3.5, 5.2], [6.3, 8]], { panes: 2 }); lights(e, [0.8, 4.4, 8, 11.6, 15.3, 18.8, 22.5, 26.1, 29.7], 2.7, [[0.7, 2.3], [3.5, 5.2], [6.3, 8]], { panes: 2 }); lights(s, [0.6, 9.2], 2.2, [[0.7, 2.3], [3.5, 5.2], [6.3, 8]], { panes: 2 });
    for (const [f, len] of [[w, 26.3], [e, 34.7]] as const) f.rect(b.trim, f === w ? 8.6 : 0, f === w ? 34.7 : len, 5.72, 5.84, PALE, 0.025); e.rect(b.trim, 0, 34.7, 2.86, 2.96, PALE, 0.025); lights(m.sides(UTD.southBay)[2], [1.1], 3.4, [[1, 2.3], [3.8, 5], [6.6, 7.9]], { panes: 3 });
  }
  m.entries("w43250608", (f, y, d) => portal(f, 0, y, d.width, { h: 2.25, over: y > 5 ? 0.12 : 0.4, deep: 0 }));

  // Green Wing: seven floors, with coloured panels among the windows
  {
    const g = UTD.green, top = UTD.greenTop, sills = steps(10.1, 2.85, 5); m.solid(b.panel, g, 1.25, top, PEARL, { roof: CREAM, coping: ALU, rise: 0.3 }); m.solid(b.brick, g, BASE, 1.25, DEEP, { roof: null }); for (const [p, q] of [[g[1], g[0]], [g[0], g[5]], [g[5], g[4]]]) m.front(p, q).rect(b.panel, 0, span(p, q), BASE, 1.3, STORM, 0.03);
    { const f = m.front(g[5], g[4]); f.rect(b.panel, 0, 1.7, 1.3, top - 0.1, WATER, 0.03); f.rect(b.brick, 1.7, 5.25, 1.3, top - 0.1, DEEP, 0.03); lights(f, [0.1], 1.5, sills.map((y): [number, number] => [y, y + 1.4]), { out: 0.03 }); lights(f, [3.5], 1.2, sills.map((y): [number, number] => [y, y + 1.4]), { out: 0.03 }); }
    for (const [f, len, wide, low, dark, tint, col] of [
      [m.front(g[2], g[1]), 28.6, [0.2, 6, 8.4, 14.2, 16.6, 22.4, 24.8], [0.8, 4.8, 9, 13, 17.1, 21.2, 25.3], [[2, 20.7], [10.2], [18.4], [4.3, 26.6], [12.5]], [[18.4], [4.3, 26.6], [12.5], [2, 20.7], [10.2]], LAPIS],
      [m.front(g[4], g[3]), 28.3, [1.9, 4.3, 10.1, 12.5, 18.3, 20.7, 26.4], [0.8, 4.9, 9, 13.1, 17.2, 21.3, 25.5], [[6.1, 24.8], [16.6], [8.4], [0.2, 22.5], [14.3]], [[8.4], [0.2, 22.5], [14.3], [6.1, 24.8], [16.6]], LIME],
    ] as const) {
      patches(f, b.panel, [0, 12.2, 24.4], 3.95, 1.3, 8.9, SATIN); lights(f, [...low], 2.4, [[1.9, 4.3], [5.9, 8.4]], { panes: 2 }); lights(f, [...wide], 1.8, sills.map((y): [number, number] => [y, y + 1.4]));
      sills.forEach((y, i) => { patches(f, b.panel, [...dark[i]].filter(s => s + 1.7 < len), 1.65, y, y + 1.65, COAL, 0.05); patches(f, b.panel, [...tint[i]].filter(s => s + 1.7 < len), 1.65, y, y + 1.65, col, 0.05); });
      bands(f, len, sills.map(y => y - 0.75), SATIN, 0.05);
    }
    const se = m.front(g[3], g[2]); se.rect(b.brick, 0, 13.07, 1.2, top - 0.1, DEEP, 0.04); se.glaze(4.9, 8.2, 0.4, top - 0.4, { bars: [3.1, ...sills.map(y => y - 0.9), 6.2], panes: 2, out: 0.03 });
    const n = m.front(g[1], g[0]); n.rect(b.brick, 0, 7.55, 1.2, top - 0.1, DEEP, 0.03); n.rect(b.panel, 7.55, 11.4, 1.3, top - 0.1, WATER, 0.04); n.glaze(2.1, 10.7, 2.1, 8.2, { panes: 5, bars: [5.2], out: 0.04 }); lights(n, [1.4], 1.1, sills.map((y): [number, number] => [y, y + 1.4]), { out: 0.03 }); lights(n, [8.3], 2.2, sills.map((y): [number, number] => [y, y + 1.4]), { panes: 2, out: 0.04 });
    const w = m.front(g[0], g[5]); for (const [y0, y1, col] of [[1.3, 8.9, STORM], [8.9, 11.7, SATIN], [14.5, 17.3, SATIN], [20.2, top - 0.1, SATIN]] as const) w.rect(b.panel, 0, 11.4, y0, y1, col, 0.03); lights(w, [3.6], 5, sills.map((y): [number, number] => [y, y + 1.5]), { panes: 4, out: 0.03 });
    for (const kerb of [[[61.02, 20.65], [63.79, 22.24], [62.95, 23.71], [60.17, 22.12]], [[66.28, 23.46], [69.06, 25.05], [68.21, 26.53], [65.44, 24.93]], [[76.10, 28.93], [78.87, 30.52], [78.03, 31.99], [75.25, 30.40]]] as Vec2[][]) m.solid(b.panel, kerb, top, top + 0.6, ALU, { roof: PEARL });
    m.box(b.panel, UTD.lift, top, 25.7, ALU, { roof: ALU, coping: STEEL, rise: 0.1 }); for (const u of [56.3, 57.9, 59.4]) for (const v of [18, 19.6, 20.9]) m.post(u, v, top, top + 0.75, 0.55, DARK, 12);
    for (const [u, v] of [[63.7, 22.4], [68.6, 25.2], [77.8, 30.3]]) m.box(b.panel, [u - 1.3, v - 0.9, u + 1.3, v + 0.9], top, top + 0.8, PALE, { roof: PALE });
    m.entries("w423464593", (f, y, d) => f.door(0, y, d.width));
  }
  buildGrad(m);
}

/** Wide panels that run over one storey of the apartments: floors from the ground up, places from the left. */
const SOUTH_BLUE = [[21.3, 42.8, 46.6], [9.8, 11.8, 36.8, 40.7], [0.4, 5.9, 27.3, 31.1, 56.2, 58.3], [21.3, 25.2, 46.6, 52.2], [11.8, 15.7, 40.7, 42.8]], SOUTH_GREY = [[40.7, 58.2], [27.3, 46.6], [15.7, 36.8], [5.9, 42.8], [31, 52.2]];
const NORTH_BLUE = [[13.5, 17.4, 38.8, 44.4], [19.5, 23.4, 48.4, 50.4], [1.9, 4, 29, 32.9, 54.3, 59.9], [7.9, 13.5, 34.9, 38.8], [17.4, 19.5, 44.4, 48.4]], NORTH_GREY = [[1.9, 19.5], [13.5, 32.9], [23.4, 44.4], [17.4, 54.3], [7.9, 29]];

function buildGrad(m: College): void {
  const { b } = m, g = UTD.grad, top = UTD.gradTop, sills = [2, 4.8, 7.7, 10.6, 13.45], [, , , sw] = g, len = span(g[2], sw);
  m.solid(b.panel, g, BASE, top, PEARL, { roof: CREAM, coping: ALU, rise: 0.25 }); m.solid(b.panel, UTD.gradEast, BASE, UTD.gradLow, STORM, { roof: CREAM, coping: ALU, rise: 0.25 });
  const s = m.front(sw, g[2]), n = m.front(g[1], g[0]);
  for (const [f, starts, blue, grey, open] of [
    [s, [2, 4.1, 8, 13.6, 17.4, 19.5, 23.4, 29, 32.9, 35, 38.8, 44.5, 48.3, 50.5, 54.3, 59.8], SOUTH_BLUE, SOUTH_GREY, (x: number) => x > 19],
    [n, [0.2, 5.8, 9.7, 11.8, 15.7, 21.3, 25.2, 27.3, 31.1, 36.8, 40.6, 42.7, 46.6, 52.2, 56, 58.2], NORTH_BLUE, NORTH_GREY, (x: number) => x < 50],
  ] as const) {
    patches(f, b.panel, steps(3.85, 7.72, 8).filter(x => x + 3.9 < len), 0.42, 0.4, top - 0.1, SATIN, 0.03); patches(f, b.panel, steps(7.6, 7.72, 7), 0.28, 0.4, top - 0.1, SATIN, 0.03);
    // Foot of the wall behind the slabs, and the plain field beside the terrace
    f.rect(b.panel, 0, 61.8, BASE, -2.8, STORM, 0.03); patches(f, b.panel, [3.9, 15.5, 27, 38.7, 50.3], 7.6, -2.8, 0.25, SATIN, 0.03); if (f === s) f.rect(b.panel, 3.9, 19.2, 0.35, 3.15, SATIN, 0.04); else f.rect(b.panel, 50.2, 57.9, 0.35, 3.15, SATIN, 0.04);
    sills.forEach((y, i) => {
      lights(f, starts.filter(x => i > 0 || open(x)), 1.75, [[y, y + 1.1]], { panes: 2, out: 0.02 });
      const lo = [0.4, 3.25, 6.1, 8.95, 11.85][i], hi = [3.2, 6.05, 8.9, 11.8, top - 0.15][i]; patches(f, b.panel, [...blue[i]], 1.72, lo, hi, WATER, 0.05); patches(f, b.panel, [...grey[i]], 1.72, lo, hi, STORM, 0.05);
      if (i === 2) patches(f, b.panel, starts.filter((_, k) => k % 3 === 0), 1.75, 6.15, 7.6, SATIN, 0.03);
    });
    bands(f, 61.8, [3.2, 6.05, 8.9, 11.8], SATIN, 0.04);
  }
  m.front(g[2], g[1]).rect(b.panel, 0, 17.3, UTD.gradLow, top - 0.1, STORM, 0.03);
  const w = m.front(g[0], sw), [, , e2] = UTD.gradEast, e1 = UTD.gradEast[1], e = m.front(e2, e1);
  w.rect(b.brick, 0, 17.4, BASE, top - 0.1, DEEP, 0.03); w.rect(b.panel, 6.9, 10.6, BASE, top - 0.1, COAL, 0.05); lights(w, [1.5, 4.7, 10.8, 14.1], 1.85, [[4.2, 5.6], [7, 8.4], [9.9, 11.3], [12.7, 14.1]], { panes: 2, out: 0.03 }); lights(w, [7.1], 3.3, [[6.6, 8.5], [9.4, 11.4], [12.2, 14.1]], { panes: 2, out: 0.05 });
  e.rect(b.brick, 0, 17.1, BASE, UTD.gradLow - 0.1, DEEP, 0.03); e.rect(b.panel, 6.8, 10.4, BASE, UTD.gradLow - 0.1, COAL, 0.05); lights(e, [1.3, 4.7, 10.8, 13.8], 1.9, [[1.6, 2.9], [4.4, 5.7], [7.2, 8.5]], { panes: 2, out: 0.03 }); lights(e, [7], 3.2, [[-1, 0.5], [1, 3], [3.8, 5.8], [6.7, 8.7]], { panes: 2, out: 0.05 });
  for (const f of [m.front(g[2], e2), m.front(e1, g[1])]) lights(f, [0.9, 3.9, 6.8], 2, [[-1.3, 0], [1.6, 2.9], [4.5, 5.8], [7.3, 8.6]], { panes: 2 });
  // Roof vents along both edges and one long unit
  for (const [u, v] of [[54.6, -19.6], [61.9, -16.9], [72.8, -12.7], [83.6, -8.6], [94.5, -4.3], [105.5, -0.2], [49.5, -6.1], [56.7, -3.3], [67.5, 0.8], [78.4, 5], [89.4, 9.1], [100.2, 13.3]]) { m.box(b.panel, [u - 0.3, v - 0.3, u + 0.3, v + 0.3], top, top + 0.3, ALU, { roof: DARK }); }
  m.solid(b.panel, [[73.9, -4.7], [80.8, -2.1], [80.6, -1.5], [73.7, -4.1]], top, top + 0.7, ALU, { roof: ALU });

  // Terrace between the dining hall and the apartments, its canopy and the wall round it
  m.solid(b.panel, UTD.deck, BASE, 3.44, CONCRETE, { roof: color(0xc3b9a7) });
  m.solid(b.panel, [[46, -18.9], [49.6, -17.5], [47.1, -10.9], [43.5, -12.1]], 6, 6.32, PALE, { roof: PALE, under: PALE }); for (const [u, v] of [[46.2, -18.3], [44, -12.5]]) m.post(u, v, 3.4, 6.05, 0.1, STEEL, 8);
  m.rail([[34, -10.6], [35.2, -13.3], [37, -14.8]], 3.44); m.rail([[40, -17.2], [43, -19.65], [48.6, -17.6]], 3.44); // Open where the walk comes onto the terrace
  m.entries("w102691857", (f, y, d) => portal(f, 0, y, d.width, { h: 2.25, over: 0.1, deep: d.steps ? 0 : 0.9 }));
}
