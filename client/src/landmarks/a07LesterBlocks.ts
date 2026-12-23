import type * as THREE from "three";
import { color, type Side } from "./a05Shell";
import { CONCRETE, DARK, type Mass, type Rect, sign, STEEL, WHITE } from "./a04Walls";
import { balconies, balconyRow, BLUE, canopy, CREAM, curtain, entrance, face, floors, grid, INK, outline, parapetRail, RAIL, SILVER, SMOKE, span, spread, stack, storefront } from "./a07Kit";

// Apartment blocks on Lester, from Sage 5 at Hickory down to the tower south of
// University. Each function lays out one building, going round its walls.

const BRICK = color(0x6e4a3c), CHAR = color(0x3b3c40), GREY = color(0x8d9192), RED = color(0xa53a30), TANBRICK = color(0xa98263), STONE = color(0xcfc6b4);
const SIDES: Side[] = ["N", "E", "S", "W"];

/** Sage 5: shops under a dark brick grid, red fins on Lester and a set-back slab with white balcony frames. */
export function sage5(m: Mass): void {
  const { b } = m, taupe = color(0xa0968a), ivory = color(0xcfc6b2), shade = color(0x5b5955), pane = color(0x8ea0aa), light = color(0xc4c4c1), roof = color(0x8b8a85);
  const podium: [number, number][] = [[-20, -39], [20, -39], [20, -16.8], [3.8, -16.8], [3.8, 39], [-20, 39]], upper: [number, number][] = [[-17, -35], [20, -35], [20, -16.8], [3.8, -16.8], [3.8, 39], [-17, 39]];
  m.walls(b.brick, podium, -3, 12.5, CHAR, { col: roof, coping: CHAR, rise: 1.2 });
  m.walls(b.brick, upper, 12.5, 28, CHAR, { col: roof, coping: CHAR, rise: 1.3 });
  m.block(b.panel, [-12.5, -26.9, -3.3, -2.4], 27.9, 34.2, taupe); m.block(b.panel, [12, -30.5, 18.6, -27], 27.9, 31.8, taupe); m.block(b.panel, [-8.5, 32.6, -4.7, 38.4], 27.9, 31.8, taupe);
  m.units(28, [[2, -26, 2.2, 1.6, 1.2], [-3, 8, 2.2, 1.6, 1.2], [-2, 20, 2.2, 1.6, 1.2]]);
  const w = m.wall("W", -20, -39), n0 = m.wall("N", -39, 20), up = m.wall("W", -17, -35), ys = floors(12.8, 3.05, 5), low = [6.55, 9.7];
  // Framed openings with a slim rail across the foot
  const framed = (q: typeof w, starts: number[], width: number, rows: number[], h: number): void => {
    for (const t of starts) for (const y of rows) { q.rect(b.panel, t, t + width, y, y + h, q === w || q === n0 ? shade : ivory, 0.03); q.glaze(t + 0.3, t + width - 0.3, y, y + h - 0.35, { panes: Math.max(2, Math.round(width / 1.3)), glass: SMOKE, rim: 0, out: 0.02 }); q.box(b.glass, t, t + width, y, y + 1.05, 0.2, SILVER, 0.15); }
  };
  storefront(w, 0.6, 23, 4.4, { bays: 6, doors: [9.6, 14.6], pier: CHAR }); storefront(w, 32.2, 78, 4.4, { bays: 11, doors: [35.6, 49, 55.4, 61.8, 68, 76], pier: CHAR });
  storefront(w, 23.6, 31.2, 3.9, { bays: 3, doors: [27.4], frame: SILVER });
  w.box(b.panel, 4.1, 20.6, 4.6, 6.3, 0.3, light); w.box(b.panel, 44.5, 69.7, 5, 6.35, 0.25, light); canopy(w, 23.1, 31.6, 4, 1.2, light, 0.35);
  framed(w, [0.4, 3.6, 6.9, 10.1, 13.5, 16.7, 20], 2.6, low, 2.65); framed(w, [32.2, 35.3, 38.4, 41.5], 2.45, low, 2.65); framed(w, [69.9, 74.1], 3.5, low, 2.65);
  curtain(w, 23.3, 31.4, 4.5, 12.4, 3.1, { panes: 6, glass: pane, frame: STEEL });
  balconies(w, 44.4, 69.8, low, { deep: 1.1, bays: 4, slab: ivory, back: SMOKE });
  for (let i = 0; i <= 4; i++) w.box(b.panel, 44.2 + i * 6.35, 44.6 + i * 6.35, w.base(44.4 + i * 6.35, 1.3), 12.9, 1.45, RED);
  // The slab above
  curtain(up, 18.8, 27.7, 12.8, 27.6, 3.05, { panes: 6, glass: pane, frame: STEEL });
  for (const [t, width] of [[0.4, 1.9], [8.8, 6.6], [30.9, 6], [67.6, 2.9]]) framed(up, [t], width, ys, 2.7);
  balconies(up, 40.1, 64.4, ys, { deep: 1.5, bays: 4, slab: ivory, fin: WHITE, back: SMOKE }); up.box(b.panel, 40, 64.5, 27.9, 29.3, 1.55, WHITE);

  // Hickory: pale panels either side of two bays of balconies, and the brick grid at the corner
  const n = n0, nu = m.wall("N", -35, 20);
  storefront(n, 0.6, 39.4, 4.4, { bays: 9, doors: [6, 13.6, 19.4, 30], pier: CHAR });
  for (const [a, c] of [[0, 10.8], [21.7, 28.2]]) n.rect(b.panel, a, c, 6.4, 13.6, light, 0.04);
  // Two rows of white windows in each panel
  for (const t of [1.4, 4.4, 7.4, 22.3, 25.4]) for (const y of [7, 10.2]) n.glaze(t, t + 2.1, y, y + 2, { panes: 2, bars: [y + 1.4], frame: WHITE, out: 0.05 });
  n.box(b.panel, 10.8, 21.7, 4.6, 6.4, 0.9, INK); n.box(b.panel, 21.7, 39.4, 4.8, 6.35, 0.25, light); n.box(b.panel, 0, 10.8, 4.8, 6.4, 0.1, light);
  balconies(n, 10.9, 21.6, low, { deep: 1.2, bays: 2, slab: ivory, fin: WHITE });
  framed(n, [28.5, 32.4, 36.3], 3.2, low, 2.65);
  balconies(nu, 7.7, 29.8, ys, { deep: 1.5, bays: 4, slab: ivory, fin: WHITE, back: SMOKE }); nu.box(b.panel, 7.6, 29.9, 27.9, 29.3, 1.55, WHITE);
  framed(nu, [30.1], 3.3, ys, 2.7); stack(nu, [3], 1.3, ys, 1.5, { panes: 2, frame: WHITE }); stack(nu, [35.4], 1.3, ys, 1.5, { panes: 2, frame: WHITE });
  // The end of the north bar, and the long rear side
  const e = m.wall("E", 20, -16.8), el = m.wall("E", 3.8, 39);
  const stacked = (q: typeof w, a: number, c: number, foot: number, rows: number[]): void => {
    const mid = (a + c) / 2;
    q.rect(b.panel, a, c, foot, 28, CREAM, 0.03); q.rect(b.panel, a, c, 27.9, 29.3, WHITE, 0.05);
    curtain(q, mid - 1.35, mid + 1.35, rows[0] - 0.1, 27.8, 3.05, { panes: 2, glass: SMOKE, frame: DARK });
    for (const t of [a + 0.3, mid - 1.3, c - 3.2]) balconies(q, t, t + (t === mid - 1.3 ? 2.6 : 2.9), rows, { deep: 1.1, slab: ivory, back: SMOKE, top: false, h: 2.3, open: t === mid - 1.3 ? 1 : 0.55 });
    for (const t of [mid - 1.45, mid + 1.35]) q.box(b.panel, t, t + 0.12, foot, 28, 0.2, WHITE);
  };
  stacked(e, 5.6, 16.9, 6.4, [6.6, 9.7, ...ys]);
  e.shutter(9.9, 14.2, e.base(12, 1), e.base(12, 1) + 3, GREY, 5);
  // Towards the park: two pale storeys, then cream balconies between dark brick strips
  el.rect(b.panel, 1.6, 54.4, 4.6, 12.4, light, 0.03); stack(el, spread(2.4, 53.6, 13, 1.9), 1.9, [5.6, 8.9], 1.7, { panes: 2, frame: DARK, out: 0.02 });
  el.rect(b.panel, 1.6, 46.4, 12.6, 29.2, CREAM, 0.03);
  for (const t of spread(2.4, 45.6, 8, 5.4)) balconies(el, t, t + 5.4, ys, { deep: 1.3, slab: ivory, back: SMOKE, open: 0.5, top: false });
  stack(el, [48.4, 51.6], 1.4, ys, 1.6, { frame: WHITE });
  el.shutter(40.2, 44.5, el.base(42, 1), el.base(42, 1) + 3, GREY, 5); el.door(51.9, 53.1, el.base(52.5, 0.8), 2.3, STEEL);
  const back = m.wall("S", -16.8, 3.8);
  stack(back, spread(1, 15.4, 4, 1.5), 1.5, [6.2, 9.4, ...ys], 1.6, { frame: WHITE });
  back.shutter(3.4, 7.7, back.base(5.5, 1), back.base(5.5, 1) + 3, GREY, 5);
  // The south end, over its pergola terrace
  const s = m.wall("S", 39, -20);
  for (const [a, c] of [[8.1, 12.2], [15, 19.1]]) s.rect(b.panel, a, c, 6.4, 9.5, CREAM, 0.03);
  stacked(s, 8.1, 19.1, 9.5, [9.75, ...ys]);
  storefront(s, 8.7, 18.6, 4.1, { bays: 3, doors: [13.6], head: 0.7 });
  // A timber pergola over the terrace
  const wood = color(0xa9774d), deep = 2.7;
  for (let i = 0; i < 7; i++) { const t = 6.9 + i * 2.3; s.box(b.panel, t - 0.08, t + 0.08, s.base(t, deep), 4.4, deep, wood, deep - 0.16); s.box(b.panel, t - 0.05, t + 0.05, 4.5, 4.68, deep + 0.25, wood); }
  s.box(b.panel, 6.4, 21.2, 4.32, 4.5, deep, wood, deep - 0.16); s.box(b.panel, 6.4, 21.2, 4.32, 4.5, 0.14, wood);
  w.rect(b.trim, 9.7, 15.1, 5, 5.9, color(0x5d5148), 0.36);
  for (const [t, name] of [[47.6, "SUSHI"], [54, "PHO"], [60.4, "BUBBLE TEA"], [66.6, "GROCERY"]] as const) w.rect(b.trim, t - 2.1, t + 2.1, 5.25, 6.15, color(0x5d5148), 0.31);
  n.rect(b.trim, 31.5, 36.5, 5.2, 6, color(0x2f7a45), 0.32);
}

/** 268 Lester: five cream floors with balconies all round, over a brown base and an open garage. */
export function lester268(m: Mass): void {
  const { b } = m, body: Rect = [-16.35, -10.85, 16.35, 10.85], cream = color(0xdccfb6), brown = color(0x4d3932), lattice = color(0x7a5646), pale = color(0x93a89a), slate = color(0x474d54);
  m.walls(b.panel, body, 3.3, 18.7, cream, { col: color(0x8b8a85), coping: color(0xc2b69f) });
  m.soffit(b.trim, body, 3.3, color(0x7d8074));
  m.walls(b.panel, [-10.7, -9.6, 10.4, 9.6], -2.5, 3.3, slate); m.walls(b.brick, [-15.4, -10.2, -10.7, 10.2], -2.5, 3.3, brown);
  for (const v of [-10.4, 10.4]) for (const u of [-5.4, 1, 7.4, 13.8, 15.9]) m.block(b.panel, [u - 0.32, v - 0.32, u + 0.32, v + 0.32], -2.5, 3.3, CONCRETE);
  for (const v of [-4.6, 4.6]) m.block(b.panel, [15.55, v - 0.32, 16.2, v + 0.32], -2.5, 3.3, CONCRETE);
  m.block(b.panel, [-1.3, -3.2, 2, -0.2], 18.6, 21.2, color(0xa0968a)); m.units(18.7, [[-6, -6, 1.2, 1.1, 0.6], [-7.6, -6, 1.2, 1.1, 0.6], [-9.2, -6, 1.2, 1.1, 0.6]]);
  const ys = floors(3.55, 3.02, 5), w = m.wall("W", -16.35, -10.85), low = m.wall("W", -15.4, -10.2), frame = DARK, sash = { panes: 2, frame, glass: SMOKE };
  storefront(low, 0.8, 19.6, 2.6, { bays: 5, doors: [10], pier: brown, glass: pale, frame: STEEL });
  canopy(w, -0.4, 22.1, 2.65, 0.6, brown, 1);
  w.board(10.85, 3.07, 1.7, 0.42, sign("#6b423a", [["268", 0.86]]), 0.56);
  const rail = { deep: 1.15, top: false, slab: cream, h: 2.2 };
  for (const [a, c] of [[0.3, 3.3], [18.5, 21.5]]) balconies(w, a, c, ys, rail);
  // Windows take turns with timber-coloured lattice panels
  stack(w, [3.9, 8.1, 12.3, 16.3], 1.75, ys.slice(0, 4).map(y => y + 0.45), 1.75, sash); stack(w, [4.6, 8.4, 12.2, 16], 1.5, [ys[4] + 0.45], 1.6, sash);
  for (const y of ys.slice(0, 3)) for (const t of [6.1, 10.3, 14.4]) {
    w.rect(b.trim, t, t + 1.6, y + 0.5, y + 2.1, lattice, 0.05);
    for (const [p, q, d] of [[0.12, 0.14, 0.62], [0.88, 0.1, 0.5], [0.94, 0.72, 0.56], [0.16, 0.9, 0.52], [0.8, 1.38, 0.1]]) w.rect(b.trim, t + p, t + p + d, y + 0.5 + q, y + 0.5 + q + d, cream, 0.07);
  }
  w.box(b.panel, 3.4, 18.3, ys[4] - 0.3, ys[4], 0.7, cream); w.box(b.glass, 3.4, 18.3, ys[4], ys[4] + 0.75, 0.68, RAIL, 0.62);
  for (const side of ["N", "S"] as const) {
    const s = face(m, side, body);
    [1, 5.65, 10.3, 14.95, 19.6, 24.25, 28.9].forEach((t, i) => {
      const plain = side === "N" ? i === 1 || i === 4 : i === 4;
      balconies(s, t, t + 2.75, plain ? ys.slice(0, 4) : ys, rail);
      if (plain) s.glaze(t + 0.5, t + 2.2, ys[4] + 0.45, ys[4] + 2.2, sash);
    });
    canopy(s, side === "N" ? 28 : 0, side === "N" ? 32.7 : 4.7, 2.75, 0.3, brown, 0.55);
  }
  const e = face(m, "E", body);
  stack(e, [1, 7.9, 12.2, 19.2], 1.9, ys.map(y => y + 0.45), 1.75, sash);
  for (const t of [3.6, 15]) balconies(e, t, t + 2.9, ys, rail);
  for (const side of SIDES) { const s = face(m, side, body), l = span(side, body); for (const y of ys.slice(1)) s.rect(b.trim, 0, l, y - 0.32, y - 0.24, color(0xb5a88f), 0.03); }
}

/** 256 Lester: blue panels on a pale block, a red portal and a set-back tower. */
export function lester256(m: Mass): void {
  const { b } = m, podium: Rect = [-15.5, -15.4, 15.5, 15.4], tower: Rect = [-14, -7.5, 10, 14], white = color(0xdad6ca), blue = color(0x5673ad), red = color(0xa04634), base = color(0xaaa093), roof = color(0x77736d);
  const pane = { frame: SILVER, glass: BLUE, rim: 0.04 };
  m.walls(b.panel, podium, 4.5, 20.2, white, { col: roof, coping: color(0x9a8a63) }); m.walls(b.panel, podium, -2.5, 4.5, base);
  m.walls(b.panel, tower, 20.2, 38.5, white, { col: roof, coping: color(0x9a8a63) });
  m.block(b.panel, [-6.5, -3.4, 4.4, 8.9], 38.4, 41.7, color(0xb5aca0));
  m.units(38.5, [-4.8, 11].flatMap(v => [-12.2, -10.7, -9.2].map(u => [u, v, 1.1, 1.5, 1] as [number, number, number, number, number])));
  const w = face(m, "W", podium), up = face(m, "W", tower), ys = floors(5.65, 2.94, 5), high = floors(20.8, 2.98, 6), rails = floors(5.2, 2.94, 5), decks = floors(20.35, 2.98, 6);
  storefront(w, 0.4, 12.2, 4, { bays: 4, doors: [4.2] }); w.box(b.panel, 0, 12.4, 4.2, 5.2, 0.25, CHAR);
  w.rect(b.trim, 0.9, 6.1, 4.35, 5.05, color(0xc9c6bd), 0.3);
  storefront(w, 15.4, 30.5, 4, { bays: 5, doors: [18.2], frame: SILVER, glass: BLUE });
  w.box(b.panel, 12.6, 13.5, w.base(13), 5.2, 1.8, red); w.glaze(13.7, 15.2, w.base(14) + 0.1, 3.9, { bars: [2.6], frame: SILVER, glass: BLUE }); w.box(b.panel, 12.6, 31, 4, 5.2, 1.8, red);
  for (const t of [15.9, 22.9, 28.8]) w.box(b.panel, t - 0.25, t + 0.25, w.base(t, 1.5), 4, 1.6, CONCRETE, 1.1);
  for (const [a, c, starts] of [[0, 12, [1.2, 5.1, 9.1]], [22.6, 30.8, [23.7, 27.6]]] as const) {
    w.box(b.panel, a, c, 10.9, 20.35, 0.7, blue);
    for (const y of [11.3, 14.4, 17.5]) for (const t of starts) w.glaze(t, t + 1.65, y, y + 2.2, { ...pane, out: 0.7 });
    for (const y of [14.05, 17.15]) w.rect(b.trim, a, c, y - 0.04, y + 0.04, SILVER, 0.73);
  }
  stack(w, [0.75, 3.6, 6.5, 9.6, 23.4, 26, 28.5], 1.6, ys.slice(0, 2), 2.2, pane); stack(w, [12.4, 20.6], 1.45, ys, 2.2, pane);
  balconies(w, 15, 20.1, rails, { deep: 1.2, slab: white, back: BLUE, frame: SILVER, h: 2.4, top: false });
  up.box(b.panel, 5.1, 16.75, 20.2, 38.3, 0.8, blue);
  for (const y of high) { for (const t of [5.9, 8.6, 11.4, 14.25]) up.glaze(t, t + 1.5, y, y + 2.2, { ...pane, out: 0.8 }); up.rect(b.trim, 5.1, 16.75, y - 0.34, y - 0.26, SILVER, 0.83); }
  stack(up, [3.55, 19.9], 1.4, high, 2.1, pane);
  for (const t of [0, 16.8]) balconies(up, t, t + 3.2, decks, { deep: 1.3, slab: white, back: BLUE, frame: SILVER, h: 2.3, top: false });
  for (const side of ["N", "E", "S"] as const) {
    const s = face(m, side, podium), t = face(m, side, tower), d = side === "E" ? 0.6 : 0, k = side === "E" ? 2.65 : 0;
    s.rect(b.panel, 12.9 + d, 22.5 + d, 11.1, 19.9, blue, 0.04);
    stack(s, [13.7 + d, 16.9 + d, 20.1 + d], 1.65, [11.45, 14.35, 17.2], 2.4, { ...pane, out: 0.03 });
    stack(s, [0.75 + d, 2.85 + d, 9.2 + d, 28.4 + d * 0.5], 1.6, ys, 1.45, pane); stack(s, [12.75 + d, 15.8 + d, 19.5 + d, 22.3 + d], 1.6, ys.slice(0, 2), 1.45, pane);
    for (const [a, c] of [[4.6 + d, 8.3 + d], [25 + d * 0.5, 28.3 + d * 0.5]]) balconies(s, a, c, rails, { deep: 1.3, slab: white, back: BLUE, frame: SILVER, h: 2.1, top: false });
    t.rect(b.panel, 10.7 - k, 17.9 - k, 20.2, 38.3, blue, 0.04);
    stack(t, [11.2 - k, 13.5 - k, 15.8 - k], 1.45, high, 1.45, { ...pane, out: 0.03 });
    stack(t, side === "E" ? [0.5, 19.2] : [0.7, 3.1, 21.9], 1.45, high, 1.45, pane);
    for (const [a, c] of side === "E" ? [[2.6, 6.8], [15.7, 18.9]] : [[5.2, 9.4], [18.3, 21.5]]) balconies(t, a, c, decks, { deep: 1.35, slab: white, back: BLUE, frame: SILVER, h: 2.2, top: false });
  }
  const s = face(m, "S", podium);
  for (const t of [19, 24.6]) s.shutter(t, t + 4.4, s.base(t + 2, 1), s.base(t + 2, 1) + 2.6, SILVER, 5);
}

/** 250 Lester: three long balconies in a white frame, tall window slots and a narrow slab with olive panels. */
export function lester250(m: Mass): void {
  const { b } = m, podium: Rect = [-10.8, -10.5, 10.8, 13], block: Rect = [-7.8, -10.5, 10.8, 13], tower: Rect = [-10.8, -2.2, 10.8, 8.2], white = color(0xe2ded2), orange = color(0xcf8b35), olive = color(0x66664f), dark = color(0x2c3136), grey = color(0x777a7c), roof = color(0x77736d);
  m.walls(b.panel, podium, -2.5, 11.5, white, { col: color(0x53585c) }, "E"); m.walls(b.panel, block, 11.5, 17.6, white, { col: roof, coping: grey });
  m.walls(b.panel, podium, -2.5, 11.4, color(0x43484c), undefined, "WNS");
  m.walls(b.panel, tower, 11.5, 34.5, white, { col: roof, coping: color(0x9a8a63) });
  m.block(b.panel, [-4.5, -1.8, 10.6, 7.8], 34.4, 37.5, grey);
  m.units(37.5, [-2, 1.6, 5.6, 9].flatMap(u => [0.6, 5.2].map(v => [u, v, 1.4, 2, 1] as [number, number, number, number, number])));
  const w = face(m, "W", podium), wide = 23.5, deep = 3.2;
  w.rect(b.panel, 0.4, wide - 0.4, -2, 2.6, dark, 0.03);
  storefront(w, 11.4, 17, 2.4, { bays: 3 }); entrance(w, 16.7, SILVER, 1.8, 0);
  for (const t of [1, 2.7, 4.4, 6.1, 18.6, 20.2, 21.8]) w.box(b.panel, t, t + 0.75, -0.6, 2.6, 0.3, orange);
  for (const [a, c] of [[8.4, 11.3], [19.4, 20]]) w.box(b.panel, a, c, -0.6, 2.6, 0.35, orange);
  for (const t of [3.6, 7, 21]) w.glaze(t - 0.55, t + 0.15, -0.3, 2.4, { glass: BLUE, frame: dark });
  balconies(w, 0.9, wide - 0.4, [2.85, 5.7, 8.55], { deep, bays: 1, slab: white, rail: color(0x2f383f), back: SMOKE, frame: dark, h: 2.35 });
  for (const t of [7.6, 13.9, 18.3]) w.box(b.panel, t - 0.12, t + 0.12, 2.85, 11.3, 0.5, orange);
  w.box(b.panel, 0, 0.9, w.base(0.4, deep), 11.55, deep + 0.15, white); w.box(b.panel, wide - 0.4, wide, w.base(wide, deep), 11.55, deep + 0.15, white);
  w.box(b.panel, 0, wide, 11.3, 11.6, deep + 0.15, white); w.box(b.panel, 0, wide, 2.6, 2.85, deep + 0.15, white);
  // The terrace in front, a step up from the sidewalk
  m.block(b.panel, [-13.1, -8.6, -10.8, 3.4], -2.6, 0, CONCRETE);
  m.block(b.panel, [-13.8, 4.6, -10.8, 7.8], -2.6, -0.02, CONCRETE);
  const rows = [0, 3, 5.95, 8.9, 11.9, 14.9], high = floors(17.8, 2.8, 6), slot = { frame: dark, glass: BLUE, rim: 0 };
  for (const side of ["N", "S"] as const) {
    const s = face(m, side, podium), t = face(m, side, tower), flip = (q: number, width: number): number => side === "N" ? q : 21.6 - q - width;
    [0.6, 3.5, 6.3, 9.1, 11.9, 14.5, 17].forEach((q, i) => {
      const a = flip(q, 1.25), foot = i % 2 ? 1.6 : -0.5;
      s.rect(b.panel, a, a + 1.25, foot, 17.3, dark, 0.04); stack(s, [a + 0.22], 0.8, rows, 2.25, { ...slot, out: 0.03 });
    });
    for (const q of [6.7, 8.75, 10.75, 12.75, 14.8]) { const a = flip(q, 1.3); t.rect(b.panel, a, a + 1.3, 17.8, 34.2, olive, 0.04); for (const y of high) t.rect(b.trim, a, a + 1.3, y + 2.7, y + 2.78, dark, 0.06); }
    curtain(t, flip(1.4, 1.3), flip(1.4, 1.3) + 1.3, 17.8, 34.2, 2.8, { panes: 1, glass: BLUE, frame: dark });
    for (const q of [4.1, 17.2, 19.9]) balconies(t, flip(q, 1.45), flip(q, 1.45) + 1.45, high, { deep: 1.1, slab: grey, back: BLUE, frame: dark, top: false });
  }
  curtain(face(m, "W", tower), 1, 9.4, 11.7, 33.9, 2.8, { panes: 7, glass: BLUE, frame: dark, band: grey });
  const e = face(m, "E", podium);
  for (const [i, t] of [1.6, 6.05, 9.5, 13.5, 16.9, 20.5].entries()) { const tall = i === 0 || i > 3; e.rect(b.panel, t, t + 2.1, 0, tall ? 17.3 : 11.4, grey, 0.04); stack(e, [t + 0.1], 1.9, tall ? floors(0.3, 2.95, 6) : floors(0.3, 2.95, 4), 2.05, { frame: grey, glass: BLUE, rim: 0, out: 0.03 }); }
  curtain(m.wall("E", 10.8, 8.2), 0.5, 9.9, 11.7, 33.9, 2.8, { panes: 6, glass: BLUE, frame: dark, band: white, out: 0.06 });
}

/** 246 Lester: brown brick on a stone base, a tall pale end bay and the set-back tower. */
export function lester246(m: Mass): void {
  const { b } = m, podium: Rect = [-16.3, -12.15, 16.3, 12.15], north: Rect = [-16.3, -12.15, 16.3, -5.5], tower: Rect = [-12.3, -12, 12.2, 3.5], brown = color(0x3f3d42), stone = color(0xa39c94), cream = color(0xbfb1a0), pale = color(0xd6d2c4), roof = color(0x77736d), coping = color(0x9a8a63);
  const pane = { frame: SILVER, glass: BLUE, rim: 0.04 }, rail = { deep: 1.25, slab: SILVER, back: BLUE, frame: SILVER, h: 2.2, top: false };
  m.walls(b.brick, podium, 3, 15.25, brown, { col: roof, coping: pale }); m.walls(b.brick, podium, -2.5, 3, stone);
  m.walls(b.brick, north, 15.25, 20.7, stone, { col: roof, coping: pale });
  m.walls(b.panel, tower, 15.25, 35.8, cream, { col: roof, coping });
  m.block(b.panel, [-4, -10.4, 6.7, -0.8], 35.7, 39.3, color(0x474d51)); m.block(b.panel, [-4.1, -10.5, 6.8, -0.7], 39.3, 39.45, pale);
  m.units(35.8, [-9.8, -7.4].flatMap(u => [-7.8, -5.2, -2.7].map(v => [u, v, 1.3, 2, 1] as [number, number, number, number, number])));
  const ys = floors(3.95, 2.9, 6), low = ys.slice(0, 4), high = floors(21.85, 2.9, 5), decks = floors(21, 2.9, 5), tall = [16.05, 18.95, ...high];
  const w = face(m, "W", podium), t = face(m, "W", tower);
  // Lester: the stone bay, the brown wall with its corner box, and the glass end of the tower
  w.rect(b.brick, 0, 6.5, 2.9, 20.7, stone, 0.05); stack(w, [1.4, 3.8], 1.2, ys, 1.5, { ...pane, out: 0.05 }); stack(w, [1.2, 3.2], 1.2, [-0.05], 1.8, pane);
  w.rect(b.trim, 6.4, 6.65, 3, 20.7, pale, 0.08);
  m.walls(b.brick, [-16.3, -5.5, -13.4, -0.5], 15.25, 20.7, brown, { coping: pale }); w.box(b.trim, 11.5, 11.75, 15.2, 20.8, 0.12, pale);
  stack(w, [8.6], 1.6, ys, 1.5, pane); stack(w, [12.5, 16.6, 20.6], 1.6, low, 1.5, pane);
  storefront(w, 6, 11.8, 2.5, { bays: 3, doors: [8.9] }); w.door(13.5, 14.7, w.base(14, 0.8), 2.1, DARK);
  w.glaze(17.5, 24, 0.3, 2.35, { panes: 6, frame: SILVER, glass: BLUE });
  canopy(w, 5.6, 16.3, 2.55, 1.8, pale, 0.85); canopy(w, 16.3, 24.5, 2.95, 0.4, pale, 0.6);
  w.board(8.6, 2.98, 2.2, 0.6, sign("#b9bec0", [["246", 0.9]], "#24282c"), 1.86);
  curtain(t, 8.5, 15.4, 15.6, 35.4, 2.9, { panes: 8, glass: BLUE });
  stack(t, [6.4], 1.2, high, 1.4, pane); balconies(t, 1.5, 5.1, decks, rail);
  // North: a pale storey and a half over the brown, and slats along the open parking
  const n = face(m, "N", podium), tn = face(m, "N", tower), columns = [2.55, 5.9, 9.05, 12.4, 15.75, 19, 22.1, 25.35];
  n.rect(b.panel, 0, 27.6, 15.3, 20.7, pale, 0.04); n.rect(b.brick, 27.6, 32.6, 2.9, 20.7, stone, 0.05);
  stack(n, columns, 1.2, ys, 1.5, { ...pane, out: 0.03 }); stack(n, [28.3, 30], 1.1, ys, 1.5, { ...pane, out: 0.05 });
  n.rect(b.panel, 4, 31.4, -2.3, 2.9, color(0x8f8573), 0.03);
  for (let i = 0; i < 17; i++) n.box(b.panel, 5 + i * 0.6, 5.55 + i * 0.6, Math.max(0, n.base(5 + i * 0.6)) + 0.1, 2.3, 0.12, i % 2 ? color(0xb98a5c) : color(0x6b3a27));
  stack(tn, [5.7, 9, 12.4, 15.7, 18.9, 22.1], 1.2, high, 1.5, pane); balconies(tn, 1.7, 5.5, decks, rail);
  const e = face(m, "E", podium), te = face(m, "E", tower);
  e.rect(b.brick, 18.7, 24.3, 2.9, 20.7, stone, 0.05);
  stack(e, [2.5, 6.3, 9.5, 12.8, 16.3], 1.3, low, 1.5, pane); stack(e, [19.9, 22.6], 1.2, ys, 1.5, { ...pane, out: 0.05 });
  stack(te, [0.9, 3.9, 6.9, 12.9], 1.2, tall, 1.5, pane); balconies(te, 8.3, 11.5, decks, rail);
  const s = face(m, "S", podium), ts = face(m, "S", tower);
  stack(s, [2, 5, 8.2, 11.5, 15.4, 18.75, 21.9, 25.8, 29.6], 1.35, low, 1.5, pane); stack(s, [2.2, 6.3, 10.5, 14.7, 27.8], 1.2, [0.1], 1.7, pane);
  stack(ts, [8.05, 11.3, 14.7, 18, 21.7], 1.2, tall, 1.5, { ...pane, out: 0.03 }); balconies(ts, 1.75, 5.6, [15.2, 18.1, ...decks], rail);
  s.shutter(21, 26.4, s.base(24, 1), s.base(24, 1) + 2.7, SILVER, 5);
  s.door(18, 19, s.base(18.5, 1), 2.1, STEEL);
}

/** 214 Lester: tan ends, rust bands and a cream stack of balconies on both long sides. */
export function lester214(m: Mass): void {
  const { b } = m, body: Rect = [-7.8, -22.3, 13, 23.1], tan = color(0xbfab95), beige = color(0xcabfaf), rust = color(0xb39480), cream = color(0xd8cfbc), stone = color(0xc3b8ab), roof = color(0x6f6b67), coping = color(0x6b5a4c);
  const pane = { frame: cream, glass: SMOKE, panes: 2, rim: 0.05 };
  m.walls(b.panel, body, -2.5, 6.6, stone); m.walls(b.panel, body, 6.6, 34.85, tan, { col: roof, coping });
  m.walls(b.panel, [-7.1, -7.5, 12.4, 7.3], 34.85, 37.6, beige, { col: roof, coping });
  m.units(37.6, [[2, 0, 1.8, 1.4, 1]]); m.units(34.85, [-20.2, 20.6].flatMap(v => [-4, -1.4, 3, 6].map(u => [u, v, 1.9, 1.3, 1] as [number, number, number, number, number])));
  const ys = floors(7.4, 2.82, 10), columns = [1.7, 4.25, 7.05, 10.2, 13.05, 15.9, 28.2, 31, 34.05, 37, 39.7, 42.25];
  for (const side of ["W", "E"] as const) {
    const w = face(m, side, body);
    for (const [a, c, col] of [[4.2, 10.1, beige], [10.1, 19.1, rust], [26.4, 35.4, rust], [35.4, 41.3, beige]] as const) w.rect(b.panel, a, c, 6.7, 34.8, col, 0.03);
    stack(w, columns, 1.45, ys, 1.4, pane); stack(w, columns, 1.45, [1.15, 4.3], 1.45, pane);
    for (const t of [9.7, 12.6, 15.5, 27.6, 30.6, 33.5]) w.box(b.panel, t - 0.2, t + 0.2, w.base(t), 6.5, 0.35, beige);
    // The balcony stack stands proud of the wall
    w.box(b.panel, 19.1, 26.4, 6.6, 35, 1.3, cream); w.box(b.panel, 18.9, 26.6, 34.9, 35.2, 1.7, cream);
    for (const y of ys) for (const t of [20.05, 23.45]) w.glaze(t, t + 2, y - 0.3, y + 1.35, { ...pane, out: 1.3 });
    for (const y of ys.slice(1)) { w.box(b.panel, 19.5, 26, y - 0.85, y - 0.68, 1.95, cream, 1.3); w.box(b.glass, 19.55, 25.95, y - 0.66, y + 0.36, 1.92, RAIL, 1.86); }
    w.box(b.trim, 0, 45.4, 6.45, 6.75, 0.12, STEEL);
    for (const t of [16, 27.7]) w.glaze(t + 0.9, t + 2.3, 36, 37.2, { ...pane, out: -0.68 });
    if (side === "W") storefront(w, 20.2, 25.3, 3, { bays: 3, doors: [22.75], frame: SILVER });
    else stack(w, [20.6, 24.2], 1.4, [1.15, 4.2], 1.35, pane);
  }
  for (const side of ["N", "S"] as const) {
    const w = face(m, side, body), starts = [4.95, 8.15, 11.4, 14.6];
    w.rect(b.panel, 7.4, 13.65, 6.7, 34.8, beige, 0.03);
    stack(w, starts, 1.45, ys, 1.4, pane); stack(w, starts, 1.45, [1.15, 4.3], 1.45, pane);
    for (const y of [15.1, 23.5, 32]) w.rect(b.trim, 0, 20.8, y - 0.05, y + 0.05, stone, 0.06);
    w.box(b.trim, 0, 20.8, 6.45, 6.75, 0.12, STEEL);
  }
  // The covered drop-off
  m.block(b.panel, [-12.3, -3.7, -7.7, 4.5], 4, 4.65, tan);
  for (const v of [-3.1, 3.9]) m.block(b.panel, [-11.8, v - 0.3, -11.2, v + 0.3], -1.5, 4, tan);
}

/** 269 Sunview: charcoal, white and red brick under one flat roof. */
export function sunview269(m: Mass): void {
  const { b } = m, front: Rect = [-14.65, -2.8, 14.65, 8.4], north: Rect = [-14.65, -8.4, 7.6, -2.8], red = color(0x8a4636), white = color(0xd9d6cc), dark = color(0x2e3034);
  m.walls(b.brick, [-14.65, -8.4, 14.65, 8.4], -2, 3.9, CHAR, { col: color(0x77736d), coping: INK });
  m.walls(b.brick, front, 3.9, 19.6, white, { coping: INK, rise: 0.5 }); m.walls(b.brick, north, 3.9, 16.6, white, { coping: INK, rise: 0.5 }, "S");
  m.units(19.6, [[-6, 3, 3, 2.4, 1.6], [4, 3, 3, 2.4, 1.6]]);
  const ys = floors(4.4, 3.02, 5), low = ys.slice(0, 4), frame = DARK;
  const e = face(m, "E", front), s = face(m, "S", front), n = m.wall("N", -2.8, 14.65), w = m.wall("W", -14.65, -8.4), ne = m.wall("E", 7.6, -2.8), nn = m.wall("N", -8.4, 7.6);
  // Sunview: a charcoal strip beside white brick, with slim railed windows between the wide ones
  e.rect(b.brick, 0, 3.4, 3.9, 19.6, CHAR, 0.03); stack(e, [0.7], 2.2, ys, 1.6, { panes: 2, frame, glass: SMOKE, out: 0.02 });
  stack(e, [7.8], 2.6, ys, 1.6, { panes: 2, frame, glass: SMOKE }); stack(e, [4.5], 1.2, ys.map(y => y - 0.3), 2.1, { frame, glass: SMOKE });
  for (const y of ys) { e.box(b.trim, 4.35, 5.85, y - 0.35, y + 0.65, 0.16, dark, 0.12); for (let i = 0; i < 4; i++) e.box(b.trim, 4.45 + i * 0.42, 4.55 + i * 0.42, y - 0.3, y + 0.6, 0.2, STEEL, 0.17); }
  // The black canopy runs on over the glazed corner
  const shop = m.wall("E", 14.65, 8.4), side = m.wall("N", -8.4, 14.65);
  storefront(shop, 4.6, 16.6, 2.85, { bays: 4, doors: [7.6], frame: dark, glass: SMOKE }); stack(shop, [0.7], 2.2, [0.5], 1.9, { panes: 2, frame, glass: SMOKE });
  canopy(shop, 2.4, 17.6, 2.95, 1.3, dark, 0.85); canopy(side, -1.3, 7, 2.95, 0.8, dark, 0.85); storefront(side, 0.4, 6.8, 2.85, { bays: 2, frame: dark, glass: SMOKE });
  shop.board(13.4, 3.38, 1.9, 0.5, sign("#2e3034", [["269", 0.9]]), 1.34);
  // The lower wing: white over red brick
  ne.rect(b.brick, 0, 5.6, 3.9, 10.2, red, 0.03); stack(ne, [3.2], 1.3, low.map(y => y - 0.2), 1.9, { frame, glass: SMOKE, out: 0.02 });
  for (const y of low) ne.box(b.trim, 3.1, 4.6, y - 0.25, y + 0.7, 0.16, dark, 0.12);
  nn.rect(b.brick, 0, 22.25, 3.9, 10.2, red, 0.03); stack(nn, spread(0.8, 21.4, 6, 1.5), 1.5, low, 1.6, { panes: 2, frame, glass: SMOKE, out: 0.02 });
  stack(n, [3], 1, ys, 0.7, { frame, glass: SMOKE });
  s.rect(b.brick, 23, 29.3, 3.9, 19.6, CHAR, 0.03); s.rect(b.brick, 0, 23, 3.9, 10.2, red, 0.03); stack(s, spread(0.4, 22.8, 8, 1.3), 1.3, ys, 1.4, { frame, glass: SMOKE, out: 0.02 }); stack(s, [24.4, 27], 1.4, ys, 1.5, { frame, glass: SMOKE, out: 0.02 }); stack(s, spread(0.8, 28.6, 8, 1.4), 1.4, [0.9], 1.5, { frame, glass: SMOKE });
  w.rect(b.brick, 0, 16.8, 3.9, 10.2, red, 0.03); stack(w, spread(0.8, 16, 4, 1.6), 1.6, low, 1.6, { panes: 2, frame, glass: SMOKE, out: 0.02 }); stack(w, [8.4, 12.8], 1.6, [ys[4]], 1.6, { panes: 2, frame, glass: SMOKE });
  w.door(7.6, 8.7, w.base(8), 2.1, STEEL);
}

/** 247 Sunview: terracotta and tall teal strips, three framed balcony storeys and a curved glass tower. */
export function sunview247(m: Mass): void {
  const { b } = m, podium: Rect = [-13.4, -27.1, 13.4, 27.1], clay = color(0xb0694c), teal = color(0x3f7f88), white = color(0xeeece6);
  m.walls(b.panel, podium, -3.6, 16.4, white, { col: color(0x8b8a85), coping: white });
  const e = face(m, "E", podium), w = face(m, "W", podium), l = 54.2, ys = floors(5.4, 3.2, 3);
  // The terrace and its planters
  m.block(b.panel, [13.4, -26, 15.9, -9], -3.6, -0.02, CONCRETE); m.block(b.panel, [13.4, -9, 15.8, -4.6], -3.6, 0, CONCRETE); m.block(b.panel, [13.4, -4.6, 15.9, 10.6], -3.6, -0.02, CONCRETE);
  m.block(b.panel, [13.4, 10.6, 15.4, 13.4], -3.6, 0, CONCRETE); m.block(b.panel, [13.4, 13.4, 15.9, 26], -3.6, -0.02, CONCRETE);
  for (const [a, c] of [[-25.4, -10.4], [-3.4, 9.4], [14.6, 25.4]]) { m.block(b.panel, [15.1, a, 15.9, c], -0.1, 0.6, STONE); m.block(b.foliage, [15.2, a + 0.1, 15.8, c - 0.1], 0.5, 1.05, color(0x5c7a45)); }
  e.rect(b.panel, 0.4, l - 0.4, -0.1, 4.7, clay, 0.03);
  for (const t of spread(1, l - 1, 13, 1.5)) e.glaze(t, t + 1.5, 0.3, 4.4, { panes: 1, bars: [2.6], glass: teal, frame: DARK });
  for (const t of [15.1, 33.9]) entrance(e, t, INK, 2, 0);
  outline(e, 0.4, l - 0.4, 4.8, 15.4, white, 0.55, 1.9);
  balconies(e, 1, l - 1, ys, { deep: 1.7, bays: 9, slab: white, back: BLUE });
  w.rect(b.panel, 0.4, l - 0.4, 1, 4.7, clay, 0.03);
  balconies(w, 3, l - 3, ys, { deep: 1.3, bays: 9, slab: white, back: BLUE });
  for (const t of [6, 14, 40]) w.shutter(t, t + 5, w.base(t + 2, 1), w.base(t + 2, 1) + 2.7, SILVER, 5);
  for (const side of ["N", "S"] as const) for (const t of [6, 13, 20]) curtain(face(m, side, podium), t, t + 0.9, 1.4, 15.8, 3.2, { panes: 1, glass: SMOKE, frame: DARK });
  // The tower bows out towards both streets
  const ring: [number, number][] = [], arc = 10, [v0, v1] = [-20, 17.5];
  for (let i = 0; i <= arc; i++) { const s = i / arc * 2 - 1; ring.push([8.4 + 2.8 * (1 - s * s), v0 + (v1 - v0) * i / arc]); }
  for (let i = arc; i >= 0; i--) { const s = i / arc * 2 - 1; ring.push([-6.6 - 2 * (1 - s * s), v0 + (v1 - v0) * i / arc]); }
  m.walls(b.glass, ring, 16.4, 46, BLUE, { col: color(0x8b8a85), coping: white, rise: 0.7 });
  const grow = (o: number) => ring.map(([u, v]): [number, number] => [u + (u > 1 ? o : -o), v < v0 + 0.1 ? v - o : v > v1 - 0.1 ? v + o : v]);
  for (const y of floors(19.3, 2.95, 9)) m.walls(b.panel, grow(0.1), y - 0.55, y, white);
  for (let i = 0; i < ring.length; i++) if (i !== arc && i !== ring.length - 1) m.block(b.panel, [ring[i][0] - 0.12, ring[i][1] - 0.12, ring[i][0] + 0.12, ring[i][1] + 0.12], 16.4, 46.4, white);
  for (const side of ["N", "S"] as const) {
    const t = m.wall(side, side === "N" ? v0 : v1, side === "N" ? 8.4 : -6.6);
    t.rect(b.panel, 0, 15, 16.4, 46, white, 0.13);
    for (const a of [3, 10.4]) curtain(t, a, a + 1.4, 16.8, 45.4, 2.95, { panes: 1, glass: SMOKE, frame: DARK, out: 0.13 });
  }
  m.block(b.panel, [-3, -8, 5, 5], 45.9, 49.4, SILVER);
}

/** 116 University: red-brown brick with a green balcony bay and an undercroft to the west. */
export function university116(m: Mass): void {
  const { b } = m, body: Rect = [-4.9, -9, 5.1, 9], brick = color(0x7d4537), green = color(0x7b8a80), pale = color(0xd3cec3), iron = color(0x3c4346);
  m.walls(b.brick, body, 2.6, 13.4, brick, { coping: pale });
  m.soffit(b.trim, body, 2.6, color(0xa9a59b));
  m.walls(b.panel, [-1.6, -9, 5.1, 9], -1.5, 2.6, CONCRETE);
  for (const v of [-8.6, -2.9]) m.block(b.panel, [-4.9, v - 0.35, -4.2, v + 0.35], -1.5, 2.6, CONCRETE);
  m.walls(b.brick, [-4.9, 4.2, -1.6, 9], -1.5, 2.6, brick);
  const ys = floors(3.15, 3.45, 3), slots = floors(5.1, 3.45, 3);
  // A steel bay of balconies, open to the front, between brick fields with thin slot windows
  const bay = (w: ReturnType<Mass["wall"]>, a: number, c: number): void => {
    w.rect(b.panel, a, c, 2.7, 13.3, green, 0.03);
    for (const y of ys) {
      w.glaze(a + 0.2, c - 0.2, y, y + 2.4, { panes: 4, frame: WHITE, glass: SMOKE }); w.box(b.panel, a, c, y - 0.2, y, 1.1, pale);
      for (const h of [0.35, 0.7, 1.02]) w.box(b.trim, a, c, y + h, y + h + 0.05, 1.06, iron, 1.01);
      for (let t = a + 0.05; t < c; t += (c - a - 0.1) / 9) w.box(b.trim, t - 0.02, t + 0.02, y, y + 1.02, 1.05, iron, 1.02);
    }
    for (const t of [a, (a + c) / 2, c]) w.box(b.trim, t - 0.07, t + 0.07, 2.4, 13.6, 1.15, green, 1);
    w.box(b.panel, a - 0.1, c + 0.1, 13.3, 13.5, 1.3, green);
  };
  const west = face(m, "W", body), south = face(m, "S", body), east = face(m, "E", body), north = face(m, "N", body);
  for (const [w, l] of [[west, 18], [south, 10], [east, 18], [north, 10]] as const) {
    for (const y of [2.6, 6.1, 9.6]) w.rect(b.trim, 0, l, y, y + 0.1, pale, 0.03);
    for (const t of l > 12 ? [2.8, 14.8] : [l * 0.5]) if (w === west || w === east) w.rect(b.trim, t - 0.05, t + 0.05, 2.7, 13.3, pale, 0.03);
  }
  bay(west, 5.4, 11.4); stack(west, [15.4], 1.7, slots, 0.55, { frame: WHITE }); stack(west, [6.4, 8.9], 1.9, [0.9], 1.1, { frame: STEEL, panes: 2 });
  bay(south, 1.2, 8.8);
  bay(east, 6.6, 12.6); stack(east, [1, 15.4], 1.7, slots, 0.55, { frame: WHITE }); stack(north, [1.2, 6.8], 1.7, slots, 0.55, { frame: WHITE });
  south.door(4.6, 5.6, south.base(5), 2.1, DARK, { glass: 0.5 }); south.glaze(6.2, 8.4, 0.9, 2.1, { panes: 2 });
  parapetRail(m, [-4.6, -8.7, 4.8, 8.7], 13.6);
}

/** 110 University: brick base storeys, corrugated bays and tan brick around a recessed entrance. */
export function university110(m: Mass): void {
  const { b } = m, red = color(0x8a463a), corr = color(0x45494d), tan = color(0xb58f66), pale = color(0xc3cac6);
  const outer: [number, number][] = [[-14.2, -15.4], [-3.4, -15.4], [-3.4, -7.5], [1.8, -7.5], [1.8, -15.4], [14.2, -15.4], [14.2, 15.35], [1.8, 15.35], [1.8, 10.3], [-3.4, 10.3], [-3.4, 15.35], [-14.2, 15.35]];
  m.walls(b.brick, outer, -2, 6, red); m.walls(b.brick, outer, 6, 18.2, tan, { coping: corr, rise: 0.5 });
  m.block(b.siding, [-5, -3, 5, 6], 18.1, 21.3, corr);
  const low = [0.8, 3.7], ys = floors(6.7, 2.95, 4), all = [...low, ...ys], under = 15.3;
  type Side = ReturnType<Mass["wall"]>;
  const ribs = (w: Side, a: number, c: number) => w.box(b.siding, a, c, 6, 18.4, 0.2, corr), brick = (w: Side, a: number, c: number, y1 = under) => w.rect(b.brick, a, c, 5.9, y1, red, 0.04);
  /** Three lights over three, a few of them closed with pale panels. */
  const unit = (w: Side, t: number, width: number, rows: number[], out = 0.05) => rows.forEach((y, k) => {
    w.glaze(t, t + width, y, y + 2, { panes: 3, bars: [y + 0.7], frame: WHITE, out });
    for (const [i, low] of [[(k + 1) % 3, 0], [k % 3, 0.75], [(k + 2) % 3, 0.75]].slice(0, 2)) w.rect(b.panel, t + width / 3 * i + 0.08, t + width / 3 * (i + 1) - 0.08, y + low + 0.06, y + (low ? 1.94 : 0.66), pale, out + 0.06);
  });
  const slim = (w: Side, starts: number[], rows = all, out = 0.05) => stack(w, starts, 1.3, rows, 1.2, { panes: 2, frame: corr, out });
  // The west wing: ribbed cladding round the corner, then tan, over two red storeys
  for (const w of [m.wall("S", 15.35, -14.2), m.wall("N", -15.4, -3.4)]) { ribs(w, 0, 5.6); unit(w, 1.5, 3, low); unit(w, 1.5, 3, ys, 0.25); slim(w, [7.4]); }
  // The east wing: a ribbed strip, then red brick up to the tan top floor
  for (const w of [m.wall("S", 15.35, 1.8), m.wall("N", -15.4, 14.2)]) { ribs(w, 0, 3.8); slim(w, [2.2], ys, 0.25); brick(w, 3.8, 12.4); unit(w, 6.2, 3.4, all); }
  const west = m.wall("W", -14.2, -15.4), east = m.wall("E", 14.2, 15.35);
  brick(west, 0, 30.75, 18.2); for (const t of [9.4, 25.4]) { ribs(west, t, t + 5.3); unit(west, t + 1.2, 3, ys, 0.25); }
  slim(west, [1.2, 4.2, 6.8, 16.2, 19, 22.2]); slim(west, [11.2, 27.2], low);
  brick(east, 0, 30.75); ribs(east, 11, 17); unit(east, 12.4, 3, ys, 0.25); unit(east, 7.4, 2.2, all); slim(east, [2, 4.6, 18.6, 21.4, 24.2, 27.4]); slim(east, [13], low);
  const court = m.wall("S", 10.3, -3.4), rear = m.wall("N", -7.5, 1.8);
  ribs(court, 0, 5.2); slim(court, [0.6, 3.2], ys, 0.25);
  storefront(court, 0.3, 4.9, 2.8, { bays: 1, sill: 0.1 }); entrance(court, 2.6);
  // Shop windows and one long pale canopy along the front
  storefront(m.wall("S", 15.35, 1.8), 0.3, 6, 2.8, { bays: 2, frame: SILVER, glass: SMOKE });
  m.block(b.panel, [-6, 9.8, 13.4, 16.6], 3.05, 3.35, SILVER); for (const u of [-5.7, 1.4, 7, 13]) m.post(u, 16.3, -1.5, 3.1, 0.09, SILVER);
  grid(rear, 0.4, 4.8, 1, 2.4, all, 1.8, { panes: 2, frame: WHITE });
  court.board(2.6, 3.2, 1.6, 0.32, sign("#3f4347", [["110", 0.9]]), 6.35);
}
