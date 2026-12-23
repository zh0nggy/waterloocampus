import type * as THREE from "three";
import { addSoffit, color, type Side } from "./a05Shell";
import { CONCRETE, DARK, type Mass, type Rect, sign, STEEL, WHITE, type Wall } from "./a04Walls";
import { balconies, balconyRow, BLUE, canopy, CREAM, curtain, entrance, face, floors, grid, INK, outline, parapetRail, SILVER, SMOKE, span, porthole, spread, stack, storefront, TEAL } from "./a07Kit";

// Apartment blocks between Sunview and Hemlock, and south of University.
// Each function lays out one building, going round its walls.

const NAVY = color(0x2b5079), RED = color(0xc0392f), GREY = color(0x8d9192), CHAR = color(0x3a3d41), STONE = color(0xcfc6b4);
const SLATE = color(0x454b52), SLAB = color(0xa6a5a1);
const SIDES: Side[] = ["N", "E", "S", "W"];
const ROOF = color(0x8b8a85);

/** 256 Sunview: navy panels between two red bands, over shops and an open garage. */
export function sunview256(m: Mass): void {
  const { b } = m, body: Rect = [-12, -13.5, 12, 13.5], ys = floors(5.4, 3.2, 5);
  m.walls(b.panel, body, 4.4, 22, NAVY, { col: ROOF, coping: SILVER, rise: 0.3 });
  m.soffit(b.trim, body, 4.4, color(0xa9a59b));
  m.walls(b.panel, [-10.6, -5, 12, 13.2], -2, 4.4, CONCRETE);
  for (const u of [-11.4, -4, 4, 11.4]) for (const v of [-12.8, -6.6]) m.post(u, v, -2, 4.4, 0.3, CONCRETE);
  m.units(22, [[-4, 2, 3, 2.4, 1.6], [4, 2, 3, 2.4, 1.6]]);
  m.block(b.panel, [-2.5, -8, 3.5, -3], 21.9, 25, GREY);
  const w = face(m, "W", body), shop = m.wall("W", -10.6, -5);
  for (const side of SIDES) { const s = face(m, side, body), l = span(side, body); s.box(b.panel, -0.1, l + 0.1, 4.3, 4.95, 0.14, RED); if (side === "N" || side === "S") s.box(b.panel, -0.1, l + 0.1, 21.4, 22.4, 0.14, RED); else for (const [a, c] of [[-0.1, 9.3], [17.7, 27.1]]) s.box(b.panel, a, c, 21.4, 22.4, 0.14, RED); }
  storefront(shop, 0.5, 17.8, 3.6, { bays: 5, doors: [5.4, 12.6], frame: WHITE });
  shop.rect(b.trim, 10.1, 15.1, 3.65, 4.25, color(0xf2efe8), 0.2);
  w.rect(b.panel, 9.4, 17.6, 20.8, 22.2, SILVER, 0.05); balconies(w, 9.4, 17.6, ys, { deep: 1.4, slab: SLAB, rail: SLATE, back: SMOKE, top: false });
  for (const [a, c] of [[0.5, 9.1], [17.9, 26.5]]) for (const [i, t] of [a + 0.4, a + 3.3, a + 5.1, a + 7.6].entries()) stack(w, [t], i === 3 ? 0.9 : 1.6, ys, 1.6, { panes: i === 3 ? 1 : 2, frame: WHITE });
  for (const side of ["N", "S"] as const) { const s = face(m, side, body); grid(s, 1, 23, 7, 1.6, ys, 1.6, { panes: 2, frame: WHITE }); }
  const e = face(m, "E", body);
  balconies(e, 9.4, 17.6, ys, { deep: 1.2, slab: SLAB, rail: SLATE, top: false }); grid(e, 0.8, 8.8, 3, 1.6, ys, 1.6, { panes: 2, frame: WHITE }); grid(e, 18.2, 26.2, 3, 1.6, ys, 1.6, { panes: 2, frame: WHITE });
  const rear = m.wall("E", 12, 13.2);
  rear.shutter(3, 8, rear.base(5, 1), rear.base(5, 1) + 2.8, SILVER, 5); rear.door(12, 13, rear.base(12.5, 1), 2.1, STEEL);
}

/** 250 and 240 Sunview: navy wings with red frames, long dark balconies between them and a grey-blue tower. */
function sunviewPair(m: Mass, podium: Rect, tower: Rect): void {
  const { b } = m, ys = floors(5, 3.02, 6), high = floors(23.6, 2.95, 7), l = podium[3] - podium[1], k = tower[3] - tower[1], pale = color(0x93a0ad), sash = { panes: 2, frame: WHITE }, off = tower[1] - podium[1];
  m.walls(b.panel, podium, -3.2, 4.2, color(0x9a9c9c)); m.walls(b.panel, podium, 4.2, 23, NAVY, { col: ROOF, coping: SILVER });
  m.walls(b.panel, tower, 23, 45, pale, { coping: SILVER });
  m.block(b.panel, [tower[0] + 4, -8, tower[2] - 4, 2], 44.9, 48.6, GREY);
  const w = face(m, "W", podium), t = face(m, "W", tower);
  storefront(w, 1, l - 1, 3.6, { bays: 12, doors: [18.4], frame: SILVER });
  canopy(w, 11.2, 27, 3.7, 1.5, STONE, 0.5);
  // North wing: windows in pairs, then a red edge beside the balconies
  stack(w, [0.9, 3.9, 6.9], 1.9, ys, 1.6, sash); w.box(b.panel, 9.4, 11, 4.1, 23.4, 0.3, RED); w.box(b.panel, 0, 11, 22.6, 23.4, 0.2, RED);
  // The long dark balconies climb on over the tower
  balconies(w, 11.2, 26.8, ys, { deep: 1.5, bays: 2, slab: SLAB, rail: SLATE, back: SMOKE, top: false });
  balconies(t, 11.2 - off, 26.8 - off, high, { deep: 1.3, bays: 2, slab: SLAB, rail: SLATE, back: SMOKE });
  // South wing: a red frame round two columns, a red strip with small openings and a white stripe
  const s = 27;
  for (const [a, c] of [[s, s + 1], [s + 3.6, s + 6.2], [s + 8.9, s + 10.1]]) w.box(b.panel, a, c, 4.1, 23.4, 0.25, RED);
  w.box(b.panel, s, s + 10.1, 22.5, 23.4, 0.25, RED); w.box(b.panel, s, s + 10.1, 4.1, 4.7, 0.25, RED);
  stack(w, [s + 1.4, s + 6.6, s + 10.6], 1.9, ys, 1.6, sash); stack(w, [s + 4, s + 5.2], 0.6, ys.flatMap(y => [y - 0.1, y + 1.1]), 0.8, { frame: color(0x7e2620), glass: SMOKE, out: 0.25 });
  w.rect(b.panel, s + 13, s + 14.6, 4.2, 23, WHITE, 0.04); stack(w, [s + 15.2, s + 18.6], 1.9, ys, 1.6, sash);
  for (const side of ["W", "E"] as const) {
    const q = side === "W" ? t : face(m, side, tower), a = side === "W" ? 27.4 - off : 1;
    q.rect(b.panel, a, a + 5, 23.2, 44.8, NAVY, 0.03); stack(q, [a + 0.5, a + 2.9], 1.7, high, 1.6, { ...sash, out: 0.02 });
    stack(q, spread(a + 5.4, side === "W" ? k - 0.4 : 10, side === "W" ? 2 : 1, 1.7), 1.7, high, 1.6, sash);
    if (side === "E") { balconies(q, 10.4, 22, high, { deep: 1.3, bays: 2, slab: SLAB, rail: SLATE }); stack(q, spread(22.6, k - 0.4, 3, 1.7), 1.7, high, 1.6, sash); } else stack(q, [1.2], 1.7, high, 1.6, sash);
  }
  for (const side of ["N", "S"] as const) {
    const p = face(m, side, podium), q = face(m, side, tower), a = span(side, podium), c = span(side, tower);
    p.rect(b.panel, a * 0.45, a * 0.55, 4.2, 22.8, WHITE, 0.03); stack(p, [1.2, 4.4, a - 6.3, a - 3.1], 1.9, ys, 1.6, sash); storefront(p, 0.8, a - 0.8, 3.6, { bays: 4, frame: SILVER });
    q.rect(b.panel, c * 0.4, c * 0.6, 23.2, 44.8, NAVY, 0.03); stack(q, [0.8, 3.5, c * 0.5 - 0.85, c - 5.2, c - 2.5], 1.7, high, 1.6, { ...sash, out: 0.02 });
  }
  const e = face(m, "E", podium);
  balconies(e, 13, 34, ys, { deep: 1.3, bays: 5, slab: SLAB, rail: SLATE });
  stack(e, spread(1, 12, 4, 1.8), 1.8, ys, 1.6, sash); stack(e, spread(35, l - 1, 5, 1.8), 1.8, ys, 1.6, sash);
  for (const a of [6, 30]) e.shutter(a, a + 5.4, e.base(a + 2.7, 1), e.base(a + 2.7, 1) + 2.8, SILVER, 5);
}
export const sunview250 = (m: Mass) => sunviewPair(m, [-9.6, -24.6, 9.3, 24.6], [-7.4, -17, 8.8, 15]);
export const sunview240 = (m: Mass) => sunviewPair(m, [-11, -25, 11, 25], [-8.6, -20, 8.6, 11.5]);

/** 232 Sunview: a red brick walk-up with a tall glazed bay. */
export function sunview232(m: Mass): void {
  const { b } = m, red = color(0x743c31), slate = color(0x4c4e50), ys = floors(0.8, 2.95, 4);
  m.walls(b.brick, [[-11.4, -4.4], [4.2, -4.4], [4.2, 1.1], [-0.8, 1.1], [-0.8, 4.4], [-11.4, 4.4]], -2, 11.6, red);
  m.hip([-11.4, -4.4, 4.2, 1.1], 11.6, 13.9, slate, 0.5); m.hip([-11.4, -2, -0.8, 4.4], 11.6, 13.8, slate, 0.5);
  const w = m.wall("W", -11.4, -4.4), s = m.wall("S", 1.1, -0.8), sw = m.wall("S", 4.4, -11.4), n = m.wall("N", -4.4, 4.2), e = m.wall("E", 4.2, 1.1);
  w.box(b.panel, 3.4, 7.4, 2.8, 11.2, 0.5, GREY); curtain(w, 3.8, 7, 3.2, 10.9, 1.35, { panes: 4, glass: SMOKE, frame: WHITE, deep: 0.09, out: 0.5 });
  w.box(b.panel, 0, 8.8, 11.1, 11.6, 0.3, DARK); w.door(0.8, 1.9, 0, 2.2, DARK, { glass: 0.6 }); w.box(b.panel, 0.5, 2.3, 2.4, 2.6, 0.7, GREY);
  stack(w, [1], 0.8, ys.slice(1), 1.2, { frame: WHITE }); for (const t of [3.6, 5.6]) w.glaze(t, t + 1.6, 0.8, 2.2, { panes: 2, frame: WHITE });
  grid(sw, 0.8, 9.8, 3, 1.5, ys, 1.6, { frame: WHITE }); grid(s, 0.6, 4.6, 2, 1.4, ys, 1.6, { frame: WHITE }); grid(n, 0.8, 14.8, 5, 1.4, ys, 1.6, { frame: WHITE }); grid(e, 0.6, 5, 2, 1.3, ys, 1.6, { frame: WHITE });
}

/** 104 University: tan brick on a stone base that is open for parking. */
export function university104(m: Mass): void {
  const { b } = m, body: Rect = [-6.1, -8.7, 6.1, 8.7], tan = color(0xa58460), ys = floors(3.5, 2.75, 4), cream = color(0xb9b096);
  m.walls(b.brick, body, 2.7, 13.6, tan); m.soffit(b.trim, body, 2.7, color(0xa9a59b));
  // Stone all round, open only at the north end where the cars go in
  m.walls(b.panel, [-6.1, -5.4, 6.1, 8.7], -1.8, 2.7, STONE); m.wall("W", -6.1, -8.7).rect(b.panel, 9.2, 11.6, 0.7, 2.4, DARK, 0.03);
  for (const v of [-8.3]) for (const u of [-5.7, 5.7]) m.block(b.panel, [u - 0.4, v - 0.4, u + 0.4, v + 0.4], -1.8, 2.7, STONE);
  m.hip(body, 13.6, 16.8, color(0x54504b), 0.5);
  for (const side of SIDES) {
    const w = face(m, side, body), l = span(side, body);
    if (side === "N") w.rect(b.siding, 0, l, 2.8, 13.5, cream, 0.03);
    if (side === "S") { w.rect(b.panel, 4.6, 7.6, 2.8, 13.4, cream, 0.03); balconies(w, 4.7, 7.5, ys, { deep: 1, slab: STONE, back: SMOKE }); stack(w, [1, 2.9, 8.2, 10.1], 1.1, ys, 1.15, { frame: WHITE }); }
    else stack(w, spread(0.6, l - 0.6, Math.round(l / 3), 1.1), 1.1, ys, 1.15, { frame: WHITE, out: 0.02 });
  }
  const s = face(m, "S", body); entrance(s, 6.1, DARK, 1.2); s.glaze(1.2, 3.6, 0.8, 2, { panes: 2 }); s.glaze(8.6, 11, 0.8, 2, { panes: 2 });
}

/** 100 University: three pale storeys, a taller middle with round windows over an arched door. */
export function university100(m: Mass): void {
  const { b } = m, body: Rect = [-9, -7.2, 9, 7.2], pale = color(0xe2d5b6), eave = color(0x4b4641), ys = floors(0.8, 2.75, 3);
  m.walls(b.brick, body, -1.5, 8.6, pale, { col: ROOF, coping: eave, rise: 0.35 });
  const s = face(m, "S", body), n = 10, r = 1.35;
  s.box(b.brick, 6.4, 11.6, -1.5, 9.7, 0.8, pale); s.box(b.trim, 6.2, 11.8, 9.6, 9.95, 1, eave); s.box(b.trim, -0.4, 6.4, 8.4, 8.75, 0.5, eave); s.box(b.trim, 11.6, 18.4, 8.4, 8.75, 0.5, eave);
  for (const y of [4.3, 6.2, 8.1]) porthole(s, 9, y, 0.55, SMOKE, 0.8);
  // The arch over the door
  for (let i = 0; i < n; i++) { const [a, c] = [i, i + 1].map(q => Math.PI * q / n); b.trim.tri(s.p(9, 1.9, 0.85), s.p(9 + r * Math.cos(a), 1.9 + r * Math.sin(a), 0.85), s.p(9 + r * Math.cos(c), 1.9 + r * Math.sin(c), 0.85), WHITE); b.glass.tri(s.p(9, 1.9, 0.89), s.p(9 + (r - 0.25) * Math.cos(a), 1.9 + (r - 0.25) * Math.sin(a), 0.89), s.p(9 + (r - 0.25) * Math.cos(c), 1.9 + (r - 0.25) * Math.sin(c), 0.89), SMOKE); }
  s.rect(b.trim, 9 - r, 9 + r, s.base(9, 1), 1.9, WHITE, 0.85); s.door(8.2, 9.8, s.base(9, 1), 2, INK, { glass: 0.7, double: true, frame: WHITE, out: 0.86 });
  for (const [a, c] of [[0.6, 5.8], [12.2, 17.4]]) grid(s, a, c, 2, 1.5, ys, 1.5, { panes: 2, frame: WHITE });
  for (const side of ["N", "E", "W"] as const) grid(face(m, side, body), 0.8, span(side, body) - 0.8, side === "N" ? 6 : 4, 1.4, ys, 1.5, { frame: WHITE });
}

/** 96 University: six pale storeys with stepped piers and a cut corner. */
export function university96(m: Mass): void {
  const { b } = m, pale = color(0xe0d4b8), dark = color(0x8b8377), ys = floors(0.8, 3.02, 6);
  m.walls(b.brick, [[-15.5, -12.8], [15.5, -12.8], [15.5, 8.1], [11.8, 12.6], [-15.5, 12.6]], -2, 18.1, pale, { col: ROOF, coping: dark, rise: 0.6 });
  m.units(18.1, [[-6, 0, 3, 2.4, 1.6], [5, -3, 3, 2.4, 1.6]]);
  const s = m.wall("S", 12.6, -15.5), e = m.wall("E", 15.5, 8.1), n = m.wall("N", -12.8, 15.5), w = m.wall("W", -15.5, -12.8);
  grid(s, 0.6, 26.8, 8, 1.7, ys, 1.8, { panes: 2, frame: WHITE }); grid(e, 0.6, 20.4, 6, 1.7, ys, 1.8, { panes: 2, frame: WHITE });
  grid(n, 0.6, 30.4, 9, 1.7, ys, 1.8, { panes: 2, frame: WHITE }); grid(w, 0.6, 24.8, 7, 1.7, ys, 1.8, { panes: 2, frame: WHITE });
  for (const [q, l] of [[s, 27.3], [e, 20.9], [n, 31], [w, 25.4]] as const) { for (const y of [3.35, 15.4]) q.rect(b.trim, 0, l, y, y + 0.22, WHITE, 0.03); for (const t of [l * 0.375, l * 0.5, l * 0.625]) q.box(b.brick, t - 0.32, t + 0.32, -1, 19.1, 0.3, dark); }
  // The entrance faces the crossing across the cut corner
  const [p, q] = [m.p(15.5, 0, 8.1), m.p(11.8, 0, 12.6)], quad = (acc: typeof b.glass, t0: number, t1: number, y0: number, y1: number, col: THREE.Color, out: number) => {
    const len = Math.hypot(p[0] - q[0], p[2] - q[2]), u = [(p[0] - q[0]) / len, (p[2] - q[2]) / len], at = (t: number, y: number): [number, number, number] => [q[0] + u[0] * t - u[1] * out, q[1] + y, q[2] + u[1] * t + u[0] * out];
    acc.quad(at(t0, y0), at(t1, y0), at(t1, y1), at(t0, y1), col);
  };
  for (const y of ys.slice(1)) { quad(b.trim, 1.3, 4.5, y - 0.1, y + 1.9, WHITE, 0.04); quad(b.glass, 1.4, 4.4, y, y + 1.8, BLUE, 0.07); }
  quad(b.trim, 1.4, 4.4, -0.6, 2.5, INK, 0.04); quad(b.glass, 1.6, 2.85, -0.5, 2.2, SMOKE, 0.07); quad(b.glass, 2.95, 4.2, -0.5, 2.2, SMOKE, 0.07);
}

/** 205 Sunview: cream precast with narrow dark windows and a silver-framed grey section. */
export function sunview205(m: Mass): void {
  const { b } = m, body: Rect = [-10, -20.1, 10, 20.1], ys = floors(4.8, 2.95, 11), pale = color(0xd9d3c4), lilac = color(0x8f94a6), taupe = color(0x8a7d72), teal = color(0x5f7680);
  m.walls(b.panel, body, -2.5, 37.5, pale, { col: ROOF, coping: SILVER, rise: 0.4 });
  m.block(b.panel, [-10.8, -20.9, 10.8, -4], 37.8, 38.2, SILVER); m.block(b.panel, [-4, -8, 5, 8], 37.4, 40.8, GREY);
  const w = face(m, "W", body), e = face(m, "E", body);
  for (const s of [w, e]) {
    const at = (a: number, c: number): [number, number] => s === w ? [a, c] : [40.2 - c, 40.2 - a];
    const [n0, n1] = at(0.4, 9), [g0, g1] = at(19.6, 31), spans = [at(9.6, 19.2), at(31.4, 39.8)];
    s.rect(b.panel, n0, n1, 4.2, 37.2, taupe, 0.03); balconies(s, n0, n1, ys, { deep: 1.5, slab: GREY, rail: color(0x5c666c), back: SMOKE });
    s.rect(b.panel, g0, g1, 4.2, 37.2, lilac, 0.03); outline(s, g0, g1, 3.4, 37.6, SILVER, 0.9, 0.9); for (const [i, y] of ys.entries()) { for (const t of spread(g0 + 1.4, g1 - 1.4, 5, 0.8)) { s.glaze(t, t + 0.8, y, y + 1.7, { frame: DARK, glass: SMOKE, out: 0.02 }); s.box(b.panel, t + (i % 2 ? 0.86 : -0.62), t + (i % 2 ? 1.42 : -0.06), y - 0.2, y + 1.8, 0.14, SILVER, 0.03); } }
    for (const [d0, d1] of spans) { grid(s, d0, d1, d1 - d0 > 9 ? 5 : 4, 1.05, ys, 1.7, { glass: SMOKE }); for (const y of ys.slice(1)) s.rect(b.trim, d0, d1, y - 0.62, y - 0.56, STONE, 0.03); }
    s.rect(b.panel, 0, 40.2, 3.4, 4.2, SILVER, 0.04); storefront(s, 1, 39, 3.4, { bays: 10, doors: s === w ? [15.4] : [], frame: SILVER, glass: teal });
  }
  canopy(w, 11, 20, 3.5, 1.8, SILVER, 0.4);
  // The balconies turn the corner towards University, over a deep pale canopy
  grid(face(m, "S", body), 0.8, 19.2, 7, 0.95, ys, 1.9, { glass: SMOKE }); grid(face(m, "N", body), 0.8, 14.2, 5, 0.95, ys, 1.9, { glass: SMOKE });
  balconies(face(m, "N", body), 14.8, 20, ys, { deep: 1.5, slab: GREY, rail: color(0x5c666c), back: SMOKE }); canopy(face(m, "N", body), 11.4, 21.5, 3.5, 2.6, SILVER, 0.6);
  const s = face(m, "S", body), n = face(m, "N", body);
  s.shutter(3, 8.6, s.base(6, 1), s.base(6, 1) + 2.9, SILVER, 5); storefront(n, 1, 19, 3.4, { bays: 5 });
}

/** 239 Albert: two towers, one with a red grid and one blue, joined by a low bronze-banded podium. */
export function albert239(m: Mass): void {
  const { b } = m, north: Rect = [-14, -36.8, 14.4, -16.4], south: Rect = [-14.4, 16.7, 14.4, 36.8], middle: Rect = [-11.2, -16.4, 11.6, 16.7], nt: Rect = [-12, -34, 12, -17], st: Rect = [-12, 18, 12, 35], pass: [number, number] = [-3.4, 3.8];
  const bronze = color(0x8a4c33), white = color(0xdcdcd8), blue = color(0x4c6cab), grey = color(0x8c9196), red = color(0xa8323a), ys = floors(5.4, 3, 4), hn = floors(19.9, 2.95, 13), hs = floors(19.9, 2.95, 10);
  // Cars drive through under the middle, towards the lot behind
  for (const [v0, v1] of [[-16.4, pass[0]], [pass[1], 16.7]]) m.walls(b.panel, [-11.2, v0, 11.6, v1], -3, 4.2, grey);
  m.soffit(b.trim, [-11.2, pass[0], 11.6, pass[1]], 4.2, white);
  m.walls(b.panel, middle, 4.2, 18.6, white, { col: color(0x8f9a84), coping: bronze, rise: 0.5 });
  m.walls(b.panel, north, -3, 19.5, white, { col: ROOF, coping: white }); m.walls(b.panel, south, -3, 19.5, white, { col: ROOF, coping: white });
  m.walls(b.panel, nt, 19.5, 60, white, { coping: white }); m.walls(b.panel, st, 19.5, 51, white, { coping: white });
  m.block(b.panel, [-5, -30, 5, -21], 59.9, 63.6, GREY); m.block(b.panel, [-5, 21, 5, 31], 50.9, 54.4, GREY);
  const shop = { frame: SILVER, glass: TEAL }, rail = { slab: white, rail: color(0x9aa8ae), back: SMOKE, top: false };
  /** Tall windows between white mullions, with coloured panels in some of the columns. */
  const tower = (s: ReturnType<Mass["wall"]>, t0: number, t1: number, rows: number[], accent: THREE.Color): void => {
    const n = Math.round((t1 - t0) / 2.1);
    for (const [i, t] of spread(t0, t1, n, 1.8).entries()) for (const y of rows) {
      s.glaze(t, t + 1.8, y, y + 1.8, { panes: 2, frame: white, glass: BLUE }); s.rect(b.panel, t, t + 1.8, y - 1.02, y - 0.07, i % 4 === 3 ? white : accent, 0.04);
    }
    for (let i = 1; i < n; i += 2) { const t = t0 + (t1 - t0) * i / n; s.rect(b.panel, t - 0.13, t + 0.13, rows[0] - 1, rows[rows.length - 1] + 1.9, accent, 0.1); }
  };
  for (const [rect, accent] of [[north, red], [south, blue]] as const) for (const side of SIDES) {
    const s = face(m, side, rect), l = span(side, rect), road = side === "E" || side === "W";
    storefront(s, 0.4, l - 0.4, 3.7, { bays: Math.round(l / 4), doors: side === "E" ? [rect === north ? 14 : 5.6] : [], ...shop }); s.box(b.panel, -0.3, l + 0.3, 3.7, 4.9, 0.35, bronze);
    if (!road) { const k = side === "S" ? 1 : l - 8; balconies(s, side === "S" ? l - 7.4 : 0.2, side === "S" ? l - 0.2 : 7.4, ys, { deep: 1.3, ...rail }); for (const y of ys) stack(s, spread(side === "S" ? 1 : 8.4, side === "S" ? l - 8.4 : l - 1, 6, 1.1), 1.1, [y], 2.1, { bars: [y + 0.7], frame: DARK }); void k; }
    else {
      // The corner away from the passage has balconies, the near one carries the colour of its tower
      const corner = (side === "E") === (rect === south), a = corner ? 0.2 : l - 7.4;
      balconies(s, a, a + 7.2, ys, { deep: 1.3, ...rail });
      stack(s, spread(corner ? 8 : 6.6, corner ? l - 6.6 : l - 8, 3, 1.1), 1.1, ys, 2.1, { frame: DARK }); tower(s, corner ? l - 6 : 0.4, corner ? l - 0.4 : 6, ys.map(y => y + 0.6), accent);
    }
  }
  for (const side of SIDES) { tower(face(m, side, nt), 0.3, span(side, nt) - 0.3, hn.map(y => y + 0.6), red); tower(face(m, side, st), 0.3, span(side, st) - 0.3, hs.map(y => y + 0.6), blue); }
  for (const side of ["E", "W"] as const) {
    const s = face(m, side, middle), l = 33.1, open: [number, number] = side === "E" ? [16.7 - pass[1], 16.7 - pass[0]] : [pass[0] + 16.4, pass[1] + 16.4];
    for (const [a, c] of [[0.3, open[0] - 0.8], [open[1] + 0.8, l - 0.3]]) storefront(s, a, c, 3.9, { bays: 3, ...shop });
    for (const t of [open[0] - 0.4, open[1] + 0.4]) s.box(b.panel, t - 0.4, t + 0.4, -3, 4.2, 1.1, CONCRETE);
    s.box(b.panel, 0, l, 4, 5.3, 1.3, bronze); s.box(b.panel, 0, l, 17.2, 18.9, 1.5, bronze);
    balconies(s, 0.2, l - 0.2, ys, { deep: 1.25, bays: 6, ...rail });
  }
  for (const v of pass) { const s = v < 0 ? m.wall("S", v, -11.2) : m.wall("N", v, 11.6); s.door(9, 10, s.base(9.5, 0.6), 2.1, STEEL, { glass: 0.6 }); }
  face(m, "E", north).board(14, 4.3, 1.9, 0.7, sign("#8a4c33", [["239", 0.9]]), 0.4);
}

/** Ivytown Terrace: stacked townhouses in red brick with grey bays, charcoal corners and a pale stone base. */
export function ivytown(m: Mass): void {
  const { b } = m, row: Rect = [-4.1, -44.9, 10.3, 44.9], wing: Rect = [-10.3, 35.5, -4.1, 44.9], stone = color(0xcfc5b2), sand = color(0xa99a86), red = color(0x8a4a38), grey = color(0x9ea1a4), timber = color(0x9a7350), glass = color(0x5c6e78);
  for (const rect of [row, wing]) { m.walls(b.brick, rect, -2, 3, stone); m.walls(b.brick, rect, 3, 12.6, red, { col: ROOF, coping: CHAR }); }
  const e = face(m, "E", row), w = face(m, "W", row), ys = [3.5, 6.6, 9.7], unit = 89.8 / 10, pane = { frame: WHITE, glass };
  e.box(b.trim, 0, 89.8, 2.9, 3.1, 0.12, stone);
  for (let i = 0; i < 10; i++) {
    const t = unit * i, end = i === 0 || i === 9;
    if (end) e.rect(b.brick, t + 0.05, t + unit - 0.05, 3.1, 12.5, sand, 0.03);
    // A grey bay with canted sides, two tall windows in the brick, then a charcoal corner that rises above the roof
    e.slope(b.panel, t + 0.4, t + 3.5, [[0, 3.2], [0.9, 3.2], [0.9, 12.2], [0, 12.2]], end ? CHAR : grey, [0.45, 0.45]);
    for (const y of ys) { e.glaze(t + 0.95, t + 2.95, y, y + 1.9, { ...pane, panes: 2, bars: [y + 1.4], out: 0.9 }); for (const q of [t + 4, t + 5.5]) e.glaze(q, q + 0.95, y, y + 1.9, { ...pane, bars: [y + 1.4], out: 0.03 }); }
    e.box(b.siding, t + 6.7, t + unit - 0.1, 3.2, 13.5, 0.35, CHAR);
    for (const y of ys) e.glaze(t + 6.95, t + unit - 0.35, y, y + 2, { ...pane, panes: 2, bars: [y + 1.4], out: 0.35 });
    // Garden doors and front doors at the sidewalk, under timber pergolas
    e.glaze(t + 0.7, t + 3.3, 0.15, 2.4, { ...pane, panes: 3 }); e.glaze(t + 4, t + 5.9, 0.6, 2.4, { ...pane, panes: 2 });
    e.door(t + 7.2, t + 8.2, 0, 2.2, WHITE, { glass: 0.7, frame: WHITE });
    for (const q of [t + 0.6, t + 3.5]) e.box(b.trim, q - 0.07, q + 0.07, e.base(q, 1.5), 2.5, 1.7, timber, 1.56);
    for (const d of [0.4, 0.8, 1.2, 1.6]) e.box(b.trim, t + 0.4, t + 3.7, 2.5, 2.62, d + 0.06, timber, d - 0.06);
    // Rear gardens step out towards the lot
    const g = t + 0.4; if (i > 1 || wing[0] > -4) { m.block(b.panel, [-6.6, 44.9 - unit * (i + 1) + 0.6, -4.1, 44.9 - unit * i - 0.6], -2, 0.1, CONCRETE); }
    if (i % 3 === 1) w.rect(b.brick, t + 0.05, t + unit - 0.05, 3.1, 12.5, sand, 0.03);
    for (const y of ys) { w.glaze(g + 0.6, g + 3, y, y + 1.8, { ...pane, panes: 2, out: 0.02 }); w.glaze(g + 5, g + 7.4, y, y + 1.8, { ...pane, panes: 2, out: 0.02 }); }
    w.glaze(g + 0.6, g + 3.4, 0.2, 2.3, { ...pane, panes: 2 });
    m.block(b.trim, [2.4, -44.9 + t + 1, 9, -44.9 + t + 5], 15, 15.12, timber);
    for (const v of [t + 1.2, t + 4.8]) for (const u of [2.6, 8.8]) m.block(b.trim, [u - 0.07, v - 44.97, u + 0.07, v - 44.83], 12.6, 15, timber);
  }
  parapetRail(m, [2, -44.4, 10, 44.4], 12.7, DARK);
  for (const side of ["N", "S"] as const) { const s = face(m, side, row); stack(s, spread(0.6, 13.8, 5, 1.3), 1.3, [0.7, ...ys], 1.8, { ...pane, bars: [] }); }
  const ww = face(m, "W", wing), ws = face(m, "S", wing), wn = face(m, "N", wing);
  grid(ww, 0.6, 8.8, 3, 1.4, [0.8, ...ys], 1.8, pane); grid(ws, 0.4, 5.8, 2, 1.4, [0.8, ...ys], 1.8, pane); grid(wn, 0.4, 5.8, 2, 1.4, [0.8, ...ys], 1.8, pane);
}

/** The open corner of 203 Albert: a red frame and a high soffit on two columns, with sky behind. */
function portal(m: Mass, pale: THREE.Color): void {
  const { b } = m, v = (u: number, back = 0): number => -13 - 4 * (11.5 - u) / 26.3 + back, over: [number, number][] = [[-14.8, -6], [-3.6, -6], [-3.6, v(-3.6)], [-14.8, v(-14.8)]];
  const beam = (y0: number, y1: number): void => {
    for (const ring of [[[-14.8, v(-14.8, 0.9)], [-3.6, v(-3.6, 0.9)], [-3.6, v(-3.6)], [-14.8, v(-14.8)]], [[-14.8, -6], [-13.9, -6], [-13.9, v(-13.9, 0.9)], [-14.8, v(-14.8, 0.9)]]] as [number, number][][]) {
      m.walls(b.panel, ring, y0, y1, RED, { col: ROOF }); addSoffit(b.trim, ring.map(([p, q]) => m.at(p, q)), m.floor + y0, RED);
    }
  };
  m.walls(b.panel, over, 16, 16.9, RED, { col: ROOF, coping: RED, rise: 0.4 }); addSoffit(b.trim, over.map(([p, q]) => m.at(p, q)), m.floor + 16, pale);
  beam(4.4, 5.5);
  for (const [u, w] of [[-14.35, v(-14.35, 0.5)], [-14.35, -6.5]]) m.block(b.panel, [u - 0.45, w - 0.45, u + 0.45, w + 0.45], -2.5, 16, pale);
}

/** 203 Albert: a red-banded glazed podium that opens at its corner, under a 20-storey tower. */
export function albert203(m: Mass): void {
  const { b } = m, tower: Rect = [-10.1, -8.2, 13.8, 16.6], pale = color(0xc9cbc9), dark = color(0x55494a), step = 2.9, high = floors(17.2, step, 20);
  const podium: [number, number][] = [[-10.3, 19], [12.9, 19], [14.8, 17.6], [14.8, -6], [11.5, -13], [-3.6, -15.3], [-3.6, -6], [-10.3, -6]];
  m.walls(b.panel, podium, -2.5, 16.9, pale, { col: ROOF, coping: RED, rise: 0.4 });
  portal(m, pale);
  const n = m.wall("N", -13, 11.5), e = m.wall("E", 14.8, 17.6), s = m.wall("S", 19, -10.3), w = m.wall("W", -10.3, -6);
  // The angled fronts follow the outline of the podium
  const edge = (from: [number, number], to: [number, number], draw: (rect: (acc: typeof b.glass, t0: number, t1: number, y0: number, y1: number, col: THREE.Color, out?: number) => void, len: number) => void) => {
    const p = m.p(from[0], 0, from[1]), q = m.p(to[0], 0, to[1]), len = Math.hypot(q[0] - p[0], q[2] - p[2]), u = [(q[0] - p[0]) / len, (q[2] - p[2]) / len];
    const at = (t: number, y: number, out: number): [number, number, number] => [p[0] + u[0] * t - u[1] * out, p[1] + y, p[2] + u[1] * t + u[0] * out];
    draw((acc, t0, t1, y0, y1, col, out = 0.05) => acc.quad(at(t0, y0, out), at(t1, y0, out), at(t1, y1, out), at(t0, y1, out), col), len);
  };
  const front = (from: [number, number], to: [number, number], bays: number) => edge(from, to, (rect, len) => {
    rect(b.glass, 0.3, len - 0.3, 0.1, 4.2, SMOKE); rect(b.panel, 0, len, 4.4, 5.6, RED, 0.12); rect(b.panel, 0, len, 16, 17.2, RED, 0.12);
    for (let i = 0; i <= bays * 2; i++) { const t = 0.3 + (len - 0.6) * i / bays / 2; rect(b.trim, t - 0.06, t + 0.06, 0, 4.3, SILVER, 0.09); }
    for (let i = 0; i < bays; i++) for (const y of [5.9, 9.1, 12.4]) {
      const a = 0.5 + (len - 1) * i / bays, c = a + (len - 1) / bays - 0.5;
      rect(b.glass, a, c, y, y + 2.6, BLUE, 0.08); rect(b.trim, (a + c) / 2 - 0.05, (a + c) / 2 + 0.05, y, y + 2.6, WHITE, 0.1); rect(b.panel, a, c, y - 0.2, y, WHITE, 0.12); if (y > 6) rect(b.glass, a, c, y, y + 1, SILVER, 0.14);
    }
  });
  front([14.8, -6], [11.5, -13], 1); front([11.5, -13], [-3.6, -15.3], 3);
  storefront(e, 0.6, 23, 4.2, { bays: 6, doors: [14.6, 20.4], frame: SILVER }); e.box(b.panel, 0, 23.6, 4.4, 5.6, 0.3, RED);
  balconies(e, 0.6, 23, [6, 9.2, 12.5], { deep: 0.9, bays: 5, slab: pale, fin: SILVER });
  edge([14.8, -6], [11.5, -13], rect => { rect(b.panel, 0, 1, 0, 17.2, dark, 0.2); rect(b.panel, 6.7, 7.7, 0, 17.2, dark, 0.2); });
  s.shutter(3, 9, s.base(6, 1), s.base(6, 1) + 4.2, SILVER, 7); grid(s, 0.8, 22.4, 6, 2, [6, 9.2, 12.5], 2, { panes: 2 });
  grid(w, 1, 24, 6, 2, [1, 6, 9.2, 12.5], 2, { panes: 2 });
  parapetRail(m, [-9.6, -12.4, 14.2, 18.4], 16.9);
  // The tower: blue glass to the east and west, white balconies, and a red frame to the north
  m.walls(b.panel, tower, 16.9, 75, pale, { coping: RED, rise: 0.6 });
  m.block(b.panel, [-5, -3, 9, 11], 74.9, 79.7, GREY); m.block(b.panel, [-1, 1, 5, 7], 79.6, 83.8, SILVER);
  for (const [q, l] of [[face(m, "W", tower), 24.8], [face(m, "S", tower), 23.9]] as const) {
    // Even windows with blue strips and thin red lines running the full height
    for (const [i, t] of spread(0.4, l - 0.4, 9, 1.4).entries()) {
      for (const y of high) q.glaze(t, t + 1.4, y + 0.3, y + 2.1, { frame: DARK, glass: SMOKE });
      q.rect(b.panel, t + 1.55, t + 1.55 + (i % 3 === 1 ? 0.16 : 0.75), 17, 74.8, i % 3 === 1 ? RED : i % 3 ? color(0x46609a) : GREY, 0.04);
    }
  }
  for (const side of ["E"] as const) {
    const t = face(m, side, tower);
    const [g0, g1] = [0.3, 8.7], [f0, f1] = [17.6, 24.5], [b0, b1] = [9, 17.3];
    curtain(t, g0, g1, 17, 74.8, step, { panes: 5, glass: BLUE }); curtain(t, f0, f1, 17, 74.8, step, { panes: 4, glass: BLUE });
    balconies(t, b0, b1, high, { deep: 1.5, slab: WHITE });
  }
  const tn = face(m, "N", tower);
  tn.box(b.panel, 7.5, 7.9, 16.9, 75.4, 1.7, RED); tn.box(b.panel, 16.1, 16.5, 16.9, 75.4, 1.7, CHAR);
  balconies(tn, 8.1, 15.9, high, { deep: 1.6, slab: WHITE }); grid(tn, 0.6, 7, 2, 1.8, high, 2); grid(tn, 17, 23.4, 2, 1.8, high, 2);
  void n;
}

/** 250 Albert: a beige frame with green screens round a glazed centre. */
export function albert250(m: Mass): void {
  const { b } = m, body: Rect = [-11.4, -22.3, 11.4, 22.3], beige = color(0xa89d8e), slab = color(0xb9b4a8), clear = color(0x8fa8a4), cap = color(0x4a4846), green = color(0x64785a), ys = floors(5, 3.1, 5);
  m.walls(b.panel, body, -2.5, 21, beige, { col: ROOF, coping: cap, rise: 0.8 });
  m.block(b.panel, [-4, -6, 4, 6], 20.9, 24, GREY);
  // Cut-metal screens: an outline with branching bars, open to the balcony behind
  const lattice = (s: ReturnType<Mass["wall"]>, t0: number, t1: number, y0: number, y1: number): void => {
    for (const [a, c, p, q] of [[t0, t1, y0, y0 + 0.08], [t0, t1, y1 - 0.08, y1], [t0, t0 + 0.08, y0, y1], [t1 - 0.08, t1, y0, y1]]) s.box(b.panel, a, c, p, q, 1.32, green, 1.24);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 7; j++) { const w = (t1 - t0) / 4, h = (y1 - y0) / 7, a = t0 + w * i, p = y0 + h * j; if ((i + j) % 2) s.box(b.panel, a, a + w * 0.9, p, p + h * 0.75, 1.31, green, 1.26); else s.box(b.panel, a + w * 0.4, a + w * 0.6, p, p + h, 1.31, green, 1.26); }
  };
  const w = face(m, "W", body), e = face(m, "E", body);
  storefront(w, 0.6, 44, 3.4, { bays: 11, doors: [6.4, 22.3, 34.6], pier: CHAR }); w.box(b.panel, 0, 44.6, 3.5, 4.5, 0.35, INK);
  w.rect(b.trim, 4.3, 11.7, 3.69, 4.31, color(0x17191b), 0.4);
  w.rect(b.panel, 19, 20.9, -1, 3.4, color(0x8f2f26), 0.1);
  for (const s of [w, e]) {
    outline(s, 0.4, 15, 4.6, 20.8, beige, 0.6, 1.5); outline(s, 29.6, 44.2, 4.6, 20.8, beige, 0.6, 1.5);
    for (const [a, c] of [[1, 14.4], [30.2, 43.6]]) { balconies(s, a, c, ys, { deep: 1.2, bays: 2, slab, rail: clear, fin: beige, finWidth: 0.6 }); for (const [i, y] of ys.entries()) for (const k of [0, 1]) { const w0 = (c - a) / 2, t = a + k * w0 + ((i + k) % 2 ? w0 - 1.9 : 0.35); lattice(s, t, t + 1.5, y, y + 2.85); } }
    curtain(s, 15.6, 29, 4.7, 20.4, 3.1, { panes: 9, glass: BLUE, frame: WHITE });
  }
  for (const side of ["N", "S"] as const) { const s = face(m, side, body); grid(s, 1, 21.8, 6, 1.7, ys, 1.9); }
  for (const t of [8, 30]) e.shutter(t, t + 5.4, e.base(t + 2.7, 1), e.base(t + 2.7, 1) + 2.8, SILVER, 5);
}

/** 246 Albert: dark glass with yellow strips, a red outline and a white concrete end. */
export function albert246(m: Mass): void {
  const { b } = m, podium: Rect = [-11.7, -9.1, 11.7, 9.1], tower: Rect = [-7.5, -7.6, 8, 5.6], yellow = color(0xd6b06a), white = color(0xdcd9cf), ys = floors(5, 3.1, 5), high = floors(22.9, 2.95, 5);
  m.walls(b.panel, podium, -2.5, 22.6, white, { col: ROOF, coping: RED, rise: 0.5 }); m.walls(b.panel, tower, 22.6, 37.6, CHAR, { coping: RED });
  const w = face(m, "W", podium), n = face(m, "N", podium), s = face(m, "S", podium), e = face(m, "E", podium);
  storefront(w, 0.6, 9.2, 3.6, { bays: 3, doors: [4.2] });
  w.rect(b.panel, 9.4, 18.2, -2, 4.4, CONCRETE, 0.1); w.box(b.panel, 9.4, 18.5, 4.3, 5, 1.3, RED); w.box(b.panel, 9.4, 10, w.base(9.7, 1), 4.4, 1.3, RED); w.box(b.panel, 17.4, 18.2, w.base(17.8, 1), 4.3, 1.2, CONCRETE);
  w.glaze(10.4, 12.2, 0.1, 3.8, { panes: 1, bars: [2.6], out: 0.1 }); w.glaze(13, 14.6, 2.9, 3.8, { out: 0.1 }); w.door(13, 14.8, w.base(13.9, 0.8), 2.25, INK, { glass: 0.86, double: true, frame: INK, out: 0.2 }); w.box(b.panel, 12.8, 15, 2.45, 2.6, 0.9, RED);
  for (const [q, l] of [[w, 11.4], [n, 23.4]] as const) {
    curtain(q, 0.4, l - 0.2, 4.7, 22.2, 3.1, { panes: Math.round(l / 1.3), glass: SMOKE, frame: DARK });
    for (const t of spread(0.6, l - 0.4, Math.round(l / 2.4), 0.5)) q.box(b.panel, t, t + 0.5, 4.8, 22.2, 0.3, yellow);
    outline(q, 0, l, 4.4, 22.9, RED, 0.18, 0.35, "LT");
  }
  w.rect(b.panel, 11.6, 18.1, 4.4, 22.4, white, 0.03); w.rect(b.panel, 15, 16.2, 4.6, 22.2, color(0x4a4d44), 0.05); balconies(w, 11.9, 13.4, ys, { deep: 0.7, slab: white, rail: SLATE, top: false });
  w.rect(b.trim, 2.8, 5.6, 3.7, 4.4, INK, 0.3);
  m.block(b.panel, [-13.2, 7.6, -11.7, 8.2], -2, 3.6, CONCRETE);
  grid(s, 1, 22.4, 6, 1.7, ys, 1.9); grid(e, 1, 17.2, 5, 1.7, ys, 1.9); s.shutter(15, 20.6, s.base(18, 1), s.base(18, 1) + 2.8, SILVER, 5);
  for (const side of SIDES) { const t = face(m, side, tower), k = span(side, tower); t.rect(b.panel, 0.3, 1.1, 22.8, 37.4, yellow, 0.04); grid(t, 1.6, k * 0.55, Math.round(k * 0.2), 1.6, high, 1.9); balconies(t, k * 0.6, k - 0.6, high, { deep: 1.2, slab: white }); }
}

/** 228 Albert: grey panels, a framed two-storey box over the door and a red woven tower with a glass end. */
export function albert228(m: Mass): void {
  const { b } = m, low: Rect = [-11.9, -20.3, 11.9, 8.3], wing: Rect = [2, 8.3, 11.9, 20.3], tower: Rect = [-9.6, -17.4, 5, 8.3], pale = color(0x8b9093), stone = color(0xa39e93), white = color(0xe2dfd8), ys = floors(4.7, 3, 3), high = floors(13.7, 2.95, 12);
  m.walls(b.panel, low, -2.5, 13.4, pale, { col: ROOF, coping: SILVER }); m.walls(b.panel, wing, -2.5, 13.4, pale, { col: ROOF, coping: SILVER });
  m.walls(b.panel, tower, 13.4, 50, white, { coping: RED, rise: 0.7 }); m.block(b.panel, [-6, -10, 2, 0], 49.9, 53.4, GREY);
  const w = face(m, "W", low);
  storefront(w, 0.6, 28, 3.5, { bays: 7, doors: [15.6], frame: DARK });
  stack(w, [0.6, 2.1, 3.9, 5.4, 7.4], 1.1, ys, 2.3, { bars: [], frame: STEEL }); for (const t of [3.6, 6.9]) w.box(b.panel, t - 0.12, t + 0.12, 3.6, 13.6, 0.12, stone); 
  outline(w, 9.6, 28.6, 4, 11.6, stone, 0.6, 2.3, "LRT"); w.box(b.panel, 28, 28.6, w.base(28, 2), 4.1, 2.3, stone); balconies(w, 10.2, 28, [4.6, 8], { deep: 2, bays: 3, slab: stone, rail: color(0x55808a), back: TEAL, top: false });
  canopy(w, 13.4, 17.8, 3, 2.6, stone, 0.4);
  for (const [side, rect] of [["N", low], ["E", low], ["S", low], ["E", wing], ["S", wing], ["W", wing]] as const) { const s = face(m, side, rect), l = side === "S" && rect === low ? 13.4 : span(side, rect); grid(s, 0.8, l - 0.8, Math.round(l / 3.6), 1.7, [0.9, ...ys], 1.9); }
  for (const side of ["N", "E", "W"] as const) {
    const t = face(m, side, tower), l = span(side, tower), n = Math.round(l / 2.7), end = side === "E" ? [6, l] : side === "W" ? [0, l - 6] : [0, l];
    t.rect(b.panel, end[0] + 0.1, end[1] - 0.1, 13.5, 49.8, RED, 0.03);
    high.forEach((y, i) => { for (const q of spread(end[0] + 0.3, end[1] - 0.3, side === "N" ? n : n - 2, 1.35)) { t.rect(b.panel, q - 0.55, q + (i % 2 ? 0.7 : 1.9), y - 0.85, y - 0.2, white, 0.05); t.glaze(q, q + 1.35, y, y + 1.9, { frame: DARK, out: 0.03 }); } });
    if (side !== "N") curtain(t, side === "E" ? 0.1 : l - 5.9, side === "E" ? 5.9 : l - 0.1, 13.5, 49.8, 2.95, { panes: 4, glass: BLUE });
  }
  curtain(m.wall("S", 8.3, -9.6), 0.1, 14.5, 13.5, 49.8, 2.95, { panes: 9, glass: BLUE });
}

/** 222 Albert: a glass and timber base, a tower with sawtooth window bays and a wide flat roof. */
export function albert222(m: Mass): void {
  const { b } = m, timber = color(0xa8754f), ivory = color(0xe3e1d6), smoke = color(0x7a7466), glassy = color(0x5c9aa6), steel = color(0xa7abad), top = 10.6, rooms = 38, lid = 39.3;
  const ring: [number, number][] = [[-12.55, -15.2], [12.55, -15.2], [12.55, 15.2], [-7.5, 15.2], [-7.5, 12.2], [-10.5, 12.2], [-10.5, 10.5], [-12.55, 10.5]], tower: Rect = [-8.6, -13.3, 8.4, 10.6];
  m.walls(b.panel, ring, -2.5, top, timber, { col: ROOF });
  m.walls(b.panel, tower, top, rooms, ivory); m.walls(b.panel, [-8.5, -13.2, 8.3, 10.5], rooms, lid - 0.4, CHAR);
  // The flat roof reaches well past the walls
  m.block(b.panel, [-10.9, -14.9, 10.7, 12], lid - 0.4, lid, steel); m.cap(b.roof, [-10.8, -14.8, 10.6, 11.9], lid + 0.02, ROOF);
  m.block(b.panel, [-5.9, -11, -3.5, -7.1], lid, 40.7, SILVER); m.block(b.panel, [-1.5, -2.8, 1.3, 1.2], lid, 40.9, SILVER);
  const w = m.wall("W", -12.55, -15.2), s = m.wall("S", 15.2, -7.5), e = m.wall("E", 12.55, 15.2), n = m.wall("N", -15.2, 12.55);
  // Albert: two glass storeys over timber
  curtain(w, 0.1, 25.6, 4, top - 0.3, 3.2, { panes: 15, glass: BLUE, frame: ivory, band: NAVY });
  w.box(b.panel, 0, 25.8, top - 0.3, top + 0.05, 0.42, ivory);
  w.glaze(1.5, 8.2, 0.55, 3.1, { panes: 5, frame: DARK, glass: BLUE }); w.glaze(17.3, 20.9, 0.2, 3.25, { panes: 3, frame: DARK, glass: BLUE }); entrance(w, 22.6, DARK, 2);
  // The stepped corner: a glass return between timber walls
  curtain(m.wall("S", 12.2, -10.5), 0.1, 2.9, 0, top - 0.1, 3.3, { panes: 2, glass: BLUE, frame: DARK });
  // University: the burger shop under four bays of glass
  storefront(s, 0.4, 19.7, 3.3, { bays: 4, doors: [2.1, 18], frame: SILVER, glass: SMOKE });
  curtain(s, 0.1, 19.95, 4.4, top - 0.3, 3, { panes: 12, glass: glassy, frame: SILVER, band: color(0x3d6a75), deep: 0.35 });
  for (const t of [5, 10, 15]) s.box(b.panel, t - 0.09, t + 0.09, 4.4, top - 0.3, 0.22, steel);
  s.box(b.panel, 0, 20.05, top - 0.3, top + 0.05, 0.52, ivory);
  s.box(b.panel, 3.3, 12.5, 3.2, 4.5, 0.22, INK); s.rect(b.trim, 3.6, 12.2, 3.35, 4.35, color(0x24282c), 0.26);
  curtain(e, 0.1, 30.3, e.base(4), top - 0.1, 3.5, { panes: 12, glass: smoke, frame: steel, band: color(0x57534a), deep: 0.3 });
  e.box(b.panel, 9.1, 11.6, e.base(10, 0.6), 2.7, 0.1, CHAR); entrance(e, 10.35);
  curtain(n, 0.1, 25, n.base(12), top - 0.1, 3.4, { panes: 10, glass: smoke, frame: steel, band: color(0x57534a), deep: 0.3 });
  // The flat ends of the tower
  curtain(face(m, "S", tower), 0.1, 16.9, top, rooms - 0.4, 3.04, { panes: 12, glass: glassy, frame: SILVER, band: color(0x9fbfc0), deep: 0.5 });
  stack(face(m, "N", tower), spread(0.4, 16.6, 6, 1.5), 1.5, floors(top + 0.7, 3.04, 9), 1.7, { panes: 2, frame: CHAR });
  for (const side of ["N", "S"] as const) face(m, side, tower).box(b.panel, 0, 17, rooms - 0.4, rooms, 0.29, ivory);
  // Six angled bays on each long side, all turned towards the south
  const [l, t0, r, t1] = tower, width = (t1 - t0) / 6, pitch = (rooms - top) / 9, reach = 1.27;
  for (const west of [true, false]) for (let i = 0; i < 6; i++) {
    const near = t0 + i * width, far = near + width, sign = west ? -1 : 1, line = west ? l : r;
    // From the left of the bay to the right, seen from outside
    const [from, to]: [[number, number], [number, number]] = west ? [[line - reach, near], [line, far]] : [[line, far], [line + reach, near]];
    const len = Math.hypot(to[0] - from[0], to[1] - from[1]), along = [(to[0] - from[0]) / len, (to[1] - from[1]) / len], out = [-along[1], along[0]];
    const at = (q: number, y: number, d: number) => m.p(from[0] + along[0] * q + out[0] * d, y, from[1] + along[1] * q + out[1] * d);
    const pane = (acc: typeof b.panel, a: number, c: number, y0: number, y1: number, d: number, col: THREE.Color): void => acc.quad(at(a, y0, d), at(c, y0, d), at(c, y1, d), at(a, y1, d), col, (c - a) / 4, (y1 - y0) / 4);
    const box = (acc: typeof b.panel, a: number, c: number, y0: number, y1: number, d0: number, d1: number, col: THREE.Color): void => {
      pane(acc, a, c, y0, y1, d1, col);
      acc.quad(at(a, y0, d0), at(a, y0, d1), at(a, y1, d1), at(a, y1, d0), col); acc.quad(at(c, y0, d1), at(c, y0, d0), at(c, y1, d0), at(c, y1, d1), col);
      acc.quad(at(a, y1, d1), at(c, y1, d1), at(c, y1, d0), at(a, y1, d0), col); acc.quad(at(a, y0, d0), at(c, y0, d0), at(c, y0, d1), at(a, y0, d1), col);
    };
    pane(b.panel, 0, len, top, rooms, 0, CHAR);
    const back = m.wall("N", near, r); // the square return at the north end of the bay
    back.rect(b.panel, west ? r - l : -reach, west ? r - l + reach : 0, top, rooms, timber, 0);
    b.panel.tri(m.p(line, rooms, near), m.p(...(west ? [line, rooms, far] : [line + reach, rooms, near]) as [number, number, number]), m.p(...(west ? [line + reach * sign, rooms, near] : [line, rooms, far]) as [number, number, number]), ROOF);
    b.panel.tri(m.p(line, top, near), m.p(...(west ? [line + reach * sign, top, near] : [line, top, far]) as [number, number, number]), m.p(...(west ? [line, top, far] : [line + reach, top, near]) as [number, number, number]), ivory);
    for (let k = 0; k < 9; k++) {
      const y = top + k * pitch;
      pane(b.panel, len * 0.62, len, y, y + pitch, 0.04, timber);
      const wide = len * 0.62;
      pane(b.glass, 0.3, wide - 0.3, y + 0.4, y + pitch - 0.3, 0.05, west ? SMOKE : smoke);
      for (const q of [0.3, wide * 0.5, wide - 0.36]) pane(b.trim, q, q + 0.06, y + 0.4, y + pitch - 0.3, 0.08, west ? NAVY : steel);
      pane(b.trim, 0.3, wide - 0.3, y + 1.15, y + 1.21, 0.08, west ? NAVY : steel);
      if (k % 2 !== i % 2) continue;
      const a = 0.18;
      box(b.panel, a, a + (west ? 2.3 : 1.9), y + 0.03, y + 1.55, 0.02, 0.95, color(0xd9dad8));
    }
  }
}

/** 199 Albert: seven red brick storeys with white bands. */
export function albert199(m: Mass): void {
  const { b } = m, red = color(0x96483a), white = color(0xe4dfd4), ys = floors(1, 3.15, 7);
  const ring: [number, number][] = [[-13.25, -5.4], [-1.7, -5.4], [-1.7, -7.2], [8.35, -7.2], [8.35, -5.6], [14.86, -5.6], [14.86, 7.2], [-14.86, 7.2], [-14.86, 0.6], [-13.25, 0.6]];
  m.walls(b.brick, ring, -3, 22.2, red, { coping: white, rise: 0.6 }); m.block(b.brick, [-3, -3, 4, 3], 22.1, 25, red);
  const walls = [m.wall("E", 14.86, 7.2), m.wall("S", 7.2, -14.86), m.wall("N", -7.2, 8.35), m.wall("N", -5.4, -1.7), m.wall("N", -5.6, 14.86), m.wall("W", -14.86, 0.6), m.wall("W", -13.25, -5.4)], lens = [12.8, 29.72, 10.05, 11.55, 6.5, 6.6, 6];
  walls.forEach((w, i) => {
    for (const y of ys.slice(1)) w.box(b.trim, 0, lens[i], y - 1, y - 0.65, 0.08, white);
    if (i === 0 || i === 5) { for (const t of spread(1, lens[i] - 1, 2, 2.4)) for (const y of ys) w.glaze(t, t + 2.4, y, y + 1.6, { panes: 2, frame: WHITE }); }
    else grid(w, 0.6, lens[i] - 0.6, Math.max(1, Math.round(lens[i] / 3.4)), 1.6, ys, 1.6, { panes: 2, frame: WHITE });
  });
  entrance(walls[0], 6.4, DARK); canopy(walls[0], 4.6, 8.2, 2.6, 1.8, white);
}

/** 255 Hemlock: cream frame, yellow reveals and glass balconies over a concrete plinth. */
export function hemlock255(m: Mass): void {
  const { b } = m, body: Rect = [-11.7, -29.5, 11.7, 29.5], cream = color(0xe6dfcf), yellow = color(0xe0ac2e), black = color(0x3a3a3d), ys = floors(4.3, 2.85, 5), pent: Rect = [-9.5, -24, 6.5, 24];
  m.walls(b.panel, body, -2.4, 18.4, cream, { col: ROOF, coping: cream }); m.walls(b.glass, pent, 18.4, 21.8, BLUE, { coping: SILVER });
  for (const side of SIDES) curtain(face(m, side, pent), 0.1, span(side, pent) - 0.1, 18.5, 21.7, 3.2, { panes: Math.round(span(side, pent) / 1.8) });
  for (const [e, dir] of [[face(m, "E", body), 1], [face(m, "W", body), 0]] as const) {
    e.rect(b.panel, 0, 59, -2.4, 0.2, CONCRETE, 0.25);
    for (const [a, c, d] of [[6, 27.6, 5], [32.4, 53, 5]] as const) {
      storefront(e, a, c, 3.3, { bays: d, sill: 0.6 });
      balconies(e, a, c, ys, { deep: 1.7, bays: d, slab: cream, fin: cream, finWidth: 0.5, back: BLUE });
      for (const t of spread(a, c, d, 0)) for (const s of [-1, 1]) { const q = t + s * ((c - a) / d / 2 - 0.29); e.box(b.panel, q - 0.035, q + 0.035, 4.3, 18.2, 1.62, yellow); }
    }
    for (const [a, c] of [[0, 5.6], [53.4, 59]]) { e.rect(b.brick, a, c, -1, 18.3, black, 0.03); grid(e, a + 0.4, c - 0.4, 2, 1.5, [0.9, ...ys], 1.8); }
    e.rect(b.panel, 28, 32, 0, 18.3, SILVER, 0.03); curtain(e, 28.2, 31.8, 0.3, 18, 2.95, { panes: 2, glass: BLUE });
    if (dir) { entrance(e, 45.1, INK); canopy(e, 43, 47.2, 3, 2.2, INK); for (const [t] of [[46.5], [21.5], [11.5]] as const) if (t < 44) e.door(t - 0.5, t + 0.5, t > 40 ? -0.85 : t > 20 ? -0.35 : -0.2, 2.1, DARK, { glass: 0.7, out: 0.26 }); e.door(46.0, 47.0, -0.85, 2.1, DARK, { glass: 0.7, out: 0.26 }); }
  }
  for (const side of ["N", "S"] as const) { const s = face(m, side, body); s.rect(b.brick, 0, 9, -2, 18.3, black, 0.03); grid(s, 0.6, 8.6, 2, 1.6, [0.9, ...ys], 1.8); curtain(s, 10, 13.6, 0.4, 18, 2.95, { panes: 2, glass: BLUE }); grid(s, 14.4, 22.8, 2, 1.6, [0.9, ...ys], 1.8); }
}

/** Sage 6: red and charcoal blocks with long balconies behind slanted fins, stepped along Hemlock. */
export function sage6(m: Mass): void {
  const { b } = m, north: Rect = [-7.2, -55.8, 12.4, -3], south: Rect = [-11.6, -3, 9.4, 55.8], brick = color(0x7b4236), slab = color(0xb4afa4), frost = color(0xc3c9cc), dusk = color(0x3f4852), ys = floors(4, 3, 6);
  m.walls(b.brick, north, -2.5, 21.8, brick, { col: ROOF, coping: INK }); m.walls(b.siding, south, -2.5, 21.8, CHAR, { col: ROOF, coping: INK });
  m.block(b.panel, [-3, -34, 5, -24], 21.7, 24.8, GREY); m.block(b.panel, [-5, 20, 3, 30], 21.7, 24.8, GREY);
  for (const rect of [north, south]) for (const side of ["E", "W"] as const) {
    const s = face(m, side, rect), l = span(side, rect), n = rect === south ? 6 : 5, w = (l - 8) / n, warm = rect === south;
    storefront(s, 0.6, l - 0.6, 3, { bays: Math.round(l / 4.4), doors: side === "E" ? [l * 0.3, l * 0.62] : [], frame: DARK, pier: warm ? brick : CHAR });
    if (warm) s.rect(b.brick, 0, l, 3.1, 4, brick, 0.04);
    for (let i = 0; i < n; i++) {
      const t = 4 + w * i, mid = t + w / 2;
      // Dark and frosted glass take turns along the brick half
      if (warm) balconies(s, t + 0.3, t + w - 0.3, ys, { deep: 1.5, slab, rail: dusk, back: SMOKE, open: 0.7, h: 2.25 });
      else for (const [a, c, k] of [[t + 0.25, mid, 0], [mid, t + w - 0.25, 1]] as const) for (const [j, y] of ys.entries()) balconies(s, a, c, [y], { deep: 1.5, slab, rail: (i + j + k) % 2 ? dusk : frost, back: SMOKE, open: 0.6, h: 2.2, top: j === 5 });
      if (warm) s.box(b.brick, t - 0.3, t + 0.3, 3, 22.8, 1.7, brick);
      else s.slope(b.panel, t - 0.22, t + 0.22, [[0, 0], [1.1, 0], [2, 22.6], [0, 22.6]], CHAR); // the fins lean outwards as they climb
    }
    const end = side === "E" ? l - 3.7 : 0; if (!warm) s.rect(b.brick, end, end + 3.7, 0, 21.8, CHAR, 0.03);
    grid(s, 0.4, 3.6, 1, 1.7, ys, 1.9, { panes: 2, frame: WHITE, out: 0.02 }); grid(s, l - 3.6, l - 0.4, 1, 1.7, ys, 1.9, { panes: 2, frame: WHITE, out: 0.02 });
  }
  // A glazed block in dark siding where the two halves meet
  const mid = m.wall("E", 12.4, 6); mid.box(b.siding, 0, 13, 3.2, 23.6, 0.35, CHAR); mid.box(b.siding, 0, 13, 3.2, 23.6, -0.02, CHAR, -3.1);
  stack(mid, [1, 9.8], 1.8, ys, 1.8, { panes: 2, out: 0.35 }); curtain(mid, 3.6, 9, 3.4, 23, 3, { panes: 4, glass: SMOKE, frame: STEEL, out: 0.35 }); canopy(mid, 3.2, 9.4, 3, 2, INK, 0.3);
  for (const [side, rect] of [["N", north], ["S", south]] as const) { const s = face(m, side, rect), l = span(side, rect); if (side === "N") s.rect(b.brick, 0, l, 0, 21.8, CHAR, 0.03); grid(s, 0.8, l - 0.8, 5, 1.6, [0.9, ...ys], 1.9, { panes: 2, frame: WHITE, out: 0.02 }); }
  const step = m.wall("N", -3, -7.2); grid(step, 0.6, 4, 1, 1.5, ys, 1.9);
}

/** Grey-stone apartments east of Hemlock: dark brick below, long balconies between two stone ends. */
function hemlockEast(m: Mass, [l, t, r, b1]: Rect, foot: number, top: number, long: "u" | "v"): void {
  const { b } = m, stone = color(0xa9a499), pale = color(0xd9d5ca), dark = color(0x313134), wall = color(0xb9b2a4), body: Rect = [l, t, r, b1], ys = floors(4.4, 2.9, 6);
  m.walls(b.brick, body, foot, 3.8, stone); m.walls(b.brick, body, 3.8, top, stone, { col: ROOF, coping: SILVER, rise: 0.7 });
  const bays = { deep: 1.4, slab: pale, rail: SMOKE, back: SMOKE, open: 0.6 };
  /** Tall gridded windows over the lower ones that show where the ground falls away. */
  const lights = (s: Wall, starts: number[], width: number): void => { for (const q of starts) { s.glaze(q, q + width, 0.4, 3, { panes: 5, bars: [1.2, 2.2], frame: WHITE }); if (s.base(q + width / 2) < -1.9) s.glaze(q, q + width, Math.max(-1.9, s.base(q + width / 2) + 0.3), -0.3, { panes: 4, frame: WHITE }); } };
  for (const side of SIDES) {
    const s = face(m, side, body), a = span(side, body), front = (long === "u") === (side === "N" || side === "S");
    s.box(b.panel, -0.3, a + 0.3, top - 0.1, top + 0.5, 0.7, SILVER);
    s.rect(b.brick, 0, a, 3.1, 4, dark, 0.05);
    if (front) {
      s.rect(b.brick, a * 0.2, a * 0.8, foot, 3.8, dark, 0.04); s.rect(b.panel, a * 0.2, a * 0.8, 3.9, top - 0.2, wall, 0.03);
      balconies(s, a * 0.21, a * 0.79, ys, { ...bays, bays: 5 });
      for (let i = 0; i <= 5; i++) { const q = a * (0.21 + 0.116 * i); s.box(b.panel, q - 0.12, q + 0.12, 3.9, top, 1.46, pale); }
      for (const [c, d] of [[0.6, a * 0.19], [a * 0.81, a - 0.6]]) grid(s, c, d, 2, 1.8, ys, 1.7, { panes: 2, frame: WHITE });
      lights(s, spread(1, a - 1, 7, 4.8), 4.8);
    } else {
      s.rect(b.brick, 0, 2.2, foot, 3.8, dark, 0.04); s.rect(b.brick, a - 2.2, a, foot, 3.8, dark, 0.04); s.rect(b.panel, a * 0.3, a * 0.8, 3.9, top - 0.2, pale, 0.03);
      balconies(s, 0.5, a * 0.28, ys, { ...bays, deep: 1.2 }); grid(s, a * 0.31, a * 0.79, 4, 1.4, ys, 1.7, { panes: 2, frame: WHITE }); balconies(s, a * 0.82, a - 0.5, ys, { ...bays, deep: 1.2 });
      const low = s.base(a * 0.55, 1);
      lights(s, spread(3, a - 3, 3, 4.8), 4.8);
      // A door only where it can open on the ground outside
      if (low > -0.9 && low < 1.2) entrance(s, a * 0.55, WHITE, 1.6, low + 0.02);
    }
  }
}
export const hickoryEast = (m: Mass) => hemlockEast(m, [-26.3, -11.5, 26.3, 11.5], -2, 21.4, "u");
export function hemlockNorth(m: Mass): void {
  const body: Rect = [-11.5, -26.6, 11.5, 26.6];
  hemlockEast(m, body, -4, 20.8, "v");
  entrance(face(m, "N", body), 8.45, WHITE, 1.1, 0.32);
}

/** The four-storey block between them, in grey stone with dark brick panels and white corners. */
export function hemlock256(m: Mass): void {
  const { b } = m, body: Rect = [-15.7, -12.1, 15.7, 12.1], stone = color(0xa9a499), white = color(0xe9e8e3), dark = color(0x313134), ys = floors(3.9, 3, 3);
  m.walls(b.brick, body, -2.4, 3, dark); m.walls(b.brick, body, 3, 13, stone, { col: ROOF, coping: SILVER, rise: 0.4 });
  m.units(13, [[-6, 0, 3, 2.4, 1.4], [6, 0, 3, 2.4, 1.4]]);
  for (const side of SIDES) {
    const s = face(m, side, body), l = span(side, body);
    s.box(b.panel, -0.5, l + 0.5, 12.8, 13.4, 0.9, SILVER); s.box(b.panel, 0, l, 2.9, 3.25, 0.7, SILVER);
    for (const [a, c] of [[0, l * 0.17], [l * 0.83, l]]) { s.rect(b.brick, a, c, 3.3, 9.6, white, 0.03); s.rect(b.brick, a, c, 9.6, 12.8, dark, 0.03); }
    for (const [a, c] of [[l * 0.17, l * 0.28], [l * 0.72, l * 0.83]]) s.rect(b.brick, a, c, 3.3, 12.8, dark, 0.03);
    grid(s, l * 0.02, l * 0.16, 1, 1.9, ys, 1.7, { panes: 2, frame: WHITE }); grid(s, l * 0.84, l * 0.98, 1, 1.9, ys, 1.7, { panes: 2, frame: WHITE }); grid(s, l * 0.3, l * 0.7, side === "W" || side === "E" ? 3 : 5, 1.9, ys, 1.7, { panes: 2, frame: WHITE });
    for (const [a, c] of [[l * 0.06, l * 0.24], [l * 0.36, l * 0.66], [l * 0.78, l * 0.94]]) s.glaze(a, c, 0.4, 2.5, { panes: 4, frame: WHITE });
    for (const t of [l * 0.31, l * 0.71]) s.door(t - 0.5, t + 0.5, Math.max(s.base(t), -0.5), 2.1, WHITE, { glass: 0.7, frame: WHITE });
  }
}

/** 239 Hemlock: six red brick storeys on stone, with grey bays and a cut corner. */
export function hemlock239(m: Mass): void {
  const { b } = m, red = color(0x96452f), ring: [number, number][] = [[-13.26, -7.4], [3.6, -6.5], [3.6, -8.8], [13.26, -8.7], [12.4, 5.9], [8.2, 8.8], [-12.7, 8.8]], ys = floors(4.4, 3, 5);
  // Its corner stands on the cut edge of the map, so the base runs down past it
  m.walls(b.panel, ring, -14, 3.8, STONE); m.walls(b.brick, ring, 3.8, 19.8, red, { col: ROOF, coping: CHAR, rise: 0.5 });
  m.block(b.brick, [6, -2, 11, 5], 19.7, 21.6, red);
  const e = m.wall("E", 12.75, 5.9), s = m.wall("S", 8.8, -12.7), n = m.wall("N", -6.6, 3.6), w = m.wall("W", -13, -7.4);
  for (const [q, l, bays] of [[s, 20.9, [1.4, 8, 14.6]], [n, 16.6, [2, 9.6]], [e, 14.4, [4.6]], [w, 16, [2, 9]]] as const) {
    q.rect(b.trim, 0, l, 3.7, 4, CHAR, 0.2); q.rect(b.trim, 0, l, 16.2, 16.45, CHAR, 0.2);
    for (const t of bays) { q.box(b.siding, t, t + 4.8, 4.2, 16, 0.4, GREY); for (const y of ys.slice(0, 4)) q.glaze(t + 0.4, t + 4.4, y, y + 1.6, { panes: 3, frame: WHITE, out: 0.4 }); q.glaze(t + 0.4, t + 4.4, 17.2, 18.7, { panes: 2, frame: WHITE, out: 0.2 }); q.glaze(t + 0.6, t + 4.2, 0.9, 2.6, { panes: 2, out: 0.2 }); }
  }
  // The cut corner carries its own column of windows
  const [p, q] = [m.p(12.4, 0, 5.9), m.p(8.2, 0, 8.8)], len = Math.hypot(p[0] - q[0], p[2] - q[2]), u = [(p[0] - q[0]) / len, (p[2] - q[2]) / len], at = (t: number, y: number, o: number): [number, number, number] => [q[0] + u[0] * t - u[1] * o, q[1] + y, q[2] + u[1] * t + u[0] * o];
  const quad = (acc: typeof b.glass, t0: number, t1: number, y0: number, y1: number, col: THREE.Color, o: number) => acc.quad(at(t0, y0, o), at(t1, y0, o), at(t1, y1, o), at(t0, y1, o), col);
  quad(b.panel, 0.6, len - 0.6, 3.9, 19.6, SILVER, 0.04); for (const y of ys) quad(b.glass, 1.4, len - 1.4, y, y + 1.9, SMOKE, 0.08); quad(b.trim, 1.2, len - 1.2, -0.6, 2.4, INK, 0.06); quad(b.glass, 1.4, len - 1.4, -0.4, 2.2, SMOKE, 0.09);
  n.door(12, 13, n.base(12.5, 1), 2.1, STEEL);
}

/** The Beckett building: three staggered brick wings of two storeys. */
export function beckett(m: Mass): void {
  const { b } = m, brick = color(0x8a5a45), pale = color(0xcfc6b4), rects: Rect[] = [[-11, -26, 8.6, -5], [-6.3, -5, 11, 4.6], [-11, 4.6, 6.6, 26]];
  for (const rect of rects) m.walls(b.brick, rect, -3, 6.8, brick, { col: ROOF, coping: pale, rise: 0.35 });
  m.units(6.8, [[-1, -16, 3, 2.4, 1.4], [-2, 16, 3, 2.4, 1.4]]);
  rects.forEach((rect, i) => { for (const side of SIDES) {
    if (i === 1 && (side === "N" || side === "S")) continue;
    const s = face(m, side, rect), l = span(side, rect);
    grid(s, 0.8, l - 0.8, Math.round(l / 3.4), 1.8, [0.9, 4], 1.7, { panes: 2, frame: WHITE });
    s.rect(b.trim, 0, l, 3.1, 3.35, pale, 0.03);
  } });
  const w = m.wall("W", -6.3, -5), e = m.wall("E", 11, 4.6);
  entrance(w, 4.8, INK); canopy(w, 2.6, 7, 2.7, 2, pale); entrance(e, 4.8, INK);
}

/** Waterloo College Hall: four brick storeys round a court that opens to the north. */
export function collegeHall(m: Mass): void {
  const { b } = m, brick = color(0x9c5740), pale = color(0xd8cfbd), slate = color(0x55595b), ys = floors(1, 3.1, 4);
  const ring: [number, number][] = [[-24.8, -23.3], [-6.8, -23.3], [-6.8, -14.1], [-11.5, -14.1], [-11.5, 11.4], [13.4, 11.4], [13.4, -7.3], [7.6, -7.3], [7.6, -17.4], [24.8, -17.4], [24.8, 23.3], [-24.8, 23.3]];
  m.walls(b.brick, ring, -3, 13.8, brick, { col: slate });
  // A low sloped roof edge with brick gables rising above it
  for (const rect of [[-25.2, -23.7, -11, 23.7], [13, -17.8, 25.2, 23.7], [-11, 11, 13, 23.7]] as Rect[]) m.block(b.roof, rect, 13.7, 14.2, slate);
  for (const [u, v] of [[-18, 23.2], [18, 23.2], [-16, -23.2], [16, -17.3]]) m.block(b.brick, [u - 1.6, v - 0.35, u + 1.6, v + 0.35], 13, 15.6, brick);
  const walls: [Side, number, number, number][] = [["W", -24.8, -23.3, 46.6], ["S", 23.3, -24.8, 49.6], ["E", 24.8, 23.3, 40.7], ["N", -23.3, -6.8, 18], ["N", -17.4, 24.8, 17.2], ["E", -11.5, 11.4, 25.5], ["N", 11.4, 13.4, 24.9], ["W", 13.4, -7.3, 18.7], ["E", -6.8, -14.1, 9.2], ["W", 7.6, -17.4, 10.1]];
  for (const [side, line, left, l] of walls) {
    const w = m.wall(side, line, left);
    grid(w, 0.8, l - 0.8, Math.round(l / 3.6), 1.5, ys, 1.6, { panes: 2, frame: WHITE });
    for (const y of [3.6, 10]) w.rect(b.trim, 0, l, y, y + 0.16, pale, 0.03);
    if (l > 40) for (const t of [l * 0.25, l * 0.75]) curtain(w, t - 0.9, t + 0.9, 0.8, 13.2, 3.1, { panes: 2, glass: SMOKE, frame: pale, deep: 0.9 });
  }
  const s = m.wall("S", 23.3, -24.8), n = m.wall("N", 11.4, 13.4);
  s.box(b.brick, 21.8, 27.8, -2, 5, 1.2, pale); s.door(23.4, 26.2, s.base(24.8, 1.8), 2.3, DARK, { glass: 0.85, double: true, out: 1.2 }); canopy(s, 21.4, 28.2, 3, 3, slate);
  entrance(n, 12.4, DARK); canopy(n, 10, 14.8, 2.8, 1.8, pale);
  const w = m.wall("W", -24.8, -23.3); entrance(w, 40.4, DARK, 1.2);
}
void CREAM;
void balconyRow;
