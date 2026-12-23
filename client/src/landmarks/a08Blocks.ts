import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { plotPoint } from "../a04Site";
import { color, type Side } from "./a05Shell";
import { CONCRETE, DARK, GLASS, type Glazing, Mass, type Rect, sign, STEEL, type Wall, WHITE } from "./a04Walls";

// Apartment blocks, shops and the school between Lester and the Northdale
// campus. Each function goes round the walls of one building, in metres from
// the left end of a wall as seen from outside and up from its ground floor.

const BRICK = color(0x8f4a3b), INK = color(0x24282c), COAL = color(0x3a3c40), SMOKE = color(0x4a5257), TEAL = color(0x587278), RAIL = color(0x7f8a90), SILVER = color(0xb9bec0), CREAM = color(0xd9d5cb), STUCCO = color(0x8f9494), STONE = color(0xb9b5aa), SLATE = color(0x474a4f), WOOD = color(0xc08a52), ROOF = color(0x8b8a85);
const SIDES: Side[] = ["N", "E", "S", "W"];

const face = (m: Mass, side: Side, [l, t, r, b]: Rect): Wall => side === "W" ? m.wall("W", l, t) : side === "E" ? m.wall("E", r, b) : side === "N" ? m.wall("N", t, r) : m.wall("S", b, l);
const span = (side: Side, [l, t, r, b]: Rect): number => side === "W" || side === "E" ? b - t : r - l;
const storeys = (first: number, step: number, count: number): number[] => Array.from({ length: count }, (_, i) => first + step * i);
/** Windows of one size at several positions on several floors. */
function rows(w: Wall, starts: number[], width: number, ys: number[], h: number, options?: Glazing): void {
  for (const y of ys) w.repeat(starts, width, y, y + h, options);
}
/** Left ends of openings spread evenly between two points. */
const even = (from: number, to: number, count: number, width: number): number[] => Array.from({ length: count }, (_, i) => from + (to - from) * (i + 0.5) / count - width / 2);

/** Glass from floor to floor, with posts and a band at each floor. */
function curtain(w: Wall, t0: number, t1: number, y0: number, y1: number, step: number, panes: number, { glass = TEAL, frame = SILVER, band = 0.12, out = 0 }: { glass?: THREE.Color; frame?: THREE.Color; band?: number; out?: number } = {}): void {
  const { b } = w.m;
  w.rect(b.glass, t0, t1, y0, y1, glass, out + 0.05, 5);
  for (let y = y0 + step; y < y1 - 0.3; y += step) w.rect(b.trim, t0, t1, y - band, y, frame, out + 0.08);
  for (let i = 0; i <= panes; i++) { const t = t0 + (t1 - t0) * i / panes; w.rect(b.trim, Math.max(t0, t - 0.045), Math.min(t1, t + 0.045), y0, y1, frame, out + 0.1); }
  for (const y of [y0, y1 - 0.1]) w.rect(b.trim, t0, t1, y, y + 0.1, frame, out + 0.1);
}
/** Balconies above each other, with glass doors behind and rails of tinted glass. */
function balconies(w: Wall, t0: number, t1: number, ys: number[], deep = 1.5, bays = 1): void {
  const { b } = w.m;
  for (const y of ys) {
    w.glaze(t0 + 0.12, t1 - 0.12, y, y + 2.3, { panes: Math.max(2, Math.round((t1 - t0) / 1.4)), frame: SILVER, glass: SMOKE, rim: 0 });
    w.box(b.panel, t0, t1, y - 0.24, y, deep, CONCRETE);
    w.box(b.glass, t0 + 0.04, t1 - 0.04, y + 0.08, y + 1.02, deep - 0.04, RAIL, deep - 0.1);
    w.box(b.trim, t0, t1, y + 1.02, y + 1.08, deep, SILVER, deep - 0.12);
    for (let i = 0; i <= bays; i++) { const t = Math.min(t1 - 0.08, t0 + (t1 - t0) * i / bays); w.box(b.glass, t, t + 0.08, y + 0.08, i % bays ? y + 1.9 : y + 1.02, deep - 0.06, RAIL, 0); }
  }
}
/** Glass doors with a rail across them. */
function juliet(w: Wall, t: number, width: number, y: number, frame = WHITE): void {
  const { b } = w.m;
  w.glaze(t, t + width, y, y + 2.1, { panes: 2, frame });
  w.box(b.trim, t - 0.12, t + width + 0.12, y + 1, y + 1.06, 0.2, INK, 0.15);
  w.box(b.trim, t - 0.12, t + width + 0.12, y + 0.02, y + 0.08, 0.2, INK, 0.12);
  for (let q = t - 0.1; q <= t + width + 0.1; q += 0.22) w.box(b.trim, q, q + 0.03, y + 0.05, y + 1, 0.19, INK, 0.16);
}
/** A pair of glass doors that stand on the paving in front. */
function entrance(w: Wall, t: number, width = 1.8, frame = INK, at?: number, out = 0.1): void {
  w.door(t - width / 2, t + width / 2, at ?? w.base(t, 0.8), 2.25, frame, { glass: 0.86, double: width > 1.3, frame, out });
}
/** Shop windows from just above the paving up to a common head. */
function shopfront(w: Wall, t0: number, t1: number, head: number, panes: number, { sill = 0.3, glass = GLASS, frame = INK, bar = true, out = 0 }: { sill?: number; glass?: THREE.Color; frame?: THREE.Color; bar?: boolean; out?: number } = {}): void {
  const low = Math.max(w.base(t0, 0.5), w.base(t1, 0.5)) + sill;
  if (low < head - 0.8) w.glaze(t0, t1, low, head, { panes, frame, glass, out, bars: bar && head - low > 2.2 ? [head - 0.8] : [] });
}
/** The same building frame turned about a point, for walls that run at an angle. */
const turned = (m: Mass, u: number, v: number, angle: number): Mass => { const [x, z] = plotPoint(m.plot, u, v); return new Mass(m.b, m.group, m.terrain, { x, z, angle: m.plot.angle + angle }, m.floor); };

/** 350 Lester: two storeys of brick and three of stucco under a hipped roof, with a square tower on the corner. */
export function lester350(m: Mass): void {
  const { b } = m, ring: Vec2[] = [[-10.57, -7.4], [-10.57, 13.75], [10.57, 13.75], [10.57, -13.75], [-4.6, -13.75], [-4.6, -7.4]], tower: Rect = [-10.57, -13.75, -4.6, -7.4], body: Rect = [-10.57, -13.75, 10.57, 13.75];
  const brick = color(0xae8467), stucco = color(0xc4b69f), gold = color(0xb3a081), stone = color(0xb7a992), ys = [0.55, 3.45, 6.45, 9.35, 12.25], glaze: Glazing = { panes: 2, bars: [], frame: WHITE };
  m.walls(b.brick, ring, -1.6, 5.7, brick);
  m.walls(b.panel, ring, 5.7, 14.6, stucco);
  m.walls(b.panel, tower, 2.7, 16.4, color(0xbba88a), { col: ROOF, coping: gold, rise: 0.2 });
  m.soffit(b.trim, tower, 2.7, stone);
  m.block(b.brick, [-10.5, -13.7, -9.6, -12.8], -1.4, 2.7, stone);
  m.hip(body, 14.6, 17.6, color(0x5d5a57), 0.7, gold);
  for (const side of SIDES) {
    const w = face(m, side, body), l = span(side, body), [t0, t1] = side === "W" ? [6.35, l] : side === "N" ? [0, l - 5.97] : [0, l];
    w.box(b.trim, t0, t1, -1.5, 0.15, 0.08, stone);
    for (const y of [5.6, 14.2]) w.box(b.trim, t0, t1, y, y + 0.32, 0.16, gold);
  }
  const w = face(m, "W", body), n = face(m, "N", body), s = face(m, "S", body), e = face(m, "E", body);
  const trimmed = (f: Wall, t: number, width: number, y: number) => { if (y > 5) f.rect(b.trim, t - 0.2, t + width + 0.2, y - 0.2, y + 1.55, gold, 0.03); f.glaze(t, t + width, y, y + 1.35, { ...glaze, bars: [y + 0.68] }); };
  for (const [i, y] of ys.entries()) {
    for (const t of [7.3, 20.3, 23.2]) trimmed(w, t, 1.1, y);
    if (i) for (const t of [10, 16.8]) { juliet(w, t, 1.8, y - 0.75); w.louver(t - 0.75, t - 0.35, y - 0.4, y + 0.9); }
    else for (const t of [10, 16.8]) trimmed(w, t, 1.8, y);
    for (const t of [1.5, 5, 8.6, 12.2]) if (i || t < 9) trimmed(n, t, 1.3, y);
    for (const t of even(0.6, 20.5, 6, 1.3)) trimmed(s, t, 1.3, y);
    if (!i) for (const t of [3, 7, 19, 23]) trimmed(e, t, 1.4, y);
    if (i) for (const t of [0.9, 3.7]) { w.glaze(t, t + 1.5, y, y + 1.35, { ...glaze, bars: [y + 0.68] }); n.glaze(15.9 + t, 17.4 + t, y, y + 1.35, { ...glaze, bars: [y + 0.68] }); }
  }
  // The stair bay between the two stacks of balconies, with its windows between the floors
  w.box(b.panel, 13, 15.6, 2.9, 14.2, 0.35, stucco); w.box(b.brick, 13, 15.6, -1.4, 2.9, 0.35, brick);
  for (const y of [2, 4.9, 7.8, 10.7]) w.glaze(13.7, 14.9, y, y + 1.2, { ...glaze, panes: 2, out: 0.35 });
  for (const y of [5.6, 11.4]) for (const f of [w, n]) f.box(b.trim, f === w ? 0 : 15.1, f === w ? 6.35 : 21.14, y, y + 0.22, 0.14, gold);
  entrance(m.wall("W", -4.6, -13.75), 3.2, 1.8, INK);
  entrance(m.wall("N", -7.4, -4.6), 3, 1.2, INK);
  e.door(12.6, 13.6, Math.max(-0.2, e.base(13)), 2.1, STEEL);
  n.rect(b.trim, 4.9, 7.9, 2.075, 3.425, color(0xe9efe8), 0.12); n.rect(b.trim, 4.9, 7.9, 2.075, 2.5, color(0x2f8f55), 0.14);
}

/** 308 Lester: red brick and long glass balconies over a pale colonnade of shops. */
export function lester308(m: Mass): void {
  const { b } = m, body: Rect = [-11.3, -36.6, 11.3, 36.6], base = color(0xd2ccbf), slate = color(0x4a6b80), ys = storeys(4.75, 3.05, 5), L = 73.2;
  m.walls(b.brick, body, 4.4, 20.2, BRICK, { col: ROOF, coping: COAL, rise: 0.55 });
  for (const side of SIDES) face(m, side, body).box(b.panel, 0, span(side, body), 19.2, 20.75, 0.2, COAL);
  m.soffit(b.trim, body, 4.4, CREAM);
  m.walls(b.panel, [-10.9, -22, 11.2, 36.5], -2, 4.4, base);
  m.walls(b.panel, [-8.4, -33, 11.2, -22], -2, 4.4, base); m.walls(b.panel, [0.2, -36.5, 11.2, -33], -2, 4.4, base);
  for (const rect of [[-4, -20, 5, -10], [-5, 8, 4, 18]] as Rect[]) m.walls(b.panel, rect, 20.2, 23.4, COAL, { col: COAL });
  m.units(20.2, [[-6, -28, 3, 2.4, 1.5], [6, 0, 3, 2.4, 1.5], [6, 26, 2.6, 2.2, 1.4]]);
  const w = face(m, "W", body), e = face(m, "E", body), s = face(m, "S", body), n = face(m, "N", body);
  for (const f of [w, e]) {
    const west = f === w, bays: [number, number][] = west ? [[4.4, 13.4], [14.2, 23.2], [24, 32.6], [44, 52.4], [53.2, 61.4]] : [[4, 12.6], [13.4, 22], [22.8, 31.4], [38, 46.6], [47.4, 56], [56.8, 65.4]];
    for (const [t0, t1] of bays) balconies(f, t0, t1, ys, 1.5, 2);
    rows(f, west ? [1.4] : [1.2, 33.8, 67.4, 70], 1.6, ys.map(y => y + 0.75), 1.3, { panes: 2, frame: CREAM });
    f.box(b.panel, 0, L, 3.35, 4.5, 0.22, base);
  }
  for (const f of [s, n]) f.box(b.panel, 0, 22.6, 3.35, 4.5, 0.2, base);
  // The glazed bay over the lobby, half blue panels and half glass
  curtain(w, 33.4, 43.2, 4.6, 20, 1.52, 6, { glass: color(0x9db1ba), band: 0.08, out: 0.12 });
  for (const [t0, t1] of [[33.4, 34.6], [37.6, 38.5], [42.2, 43.2]]) w.rect(b.panel, t0, t1, 4.6, 20, slate, 0.24);
  // Glass round the south-west corner
  curtain(w, 66.8, L, 4.6, 20.4, 1.52, 4, { glass: color(0x90a6b2), band: 0.08, out: 0.06 });
  curtain(s, 0, 3.6, 4.6, 20.4, 1.52, 2, { glass: color(0x90a6b2), band: 0.08, out: 0.06 });
  curtain(s, 9.4, 13.1, w.base(L) + 0.4, 20.4, 1.52, 4, { glass: color(0x8f9b9f), band: 0.08, out: 0.06 });
  for (const t of [4.8, 15.8]) balconies(s, t, t + 3.4, ys, 1.3);
  curtain(n, 9.2, 11.4, 4.6, 20, 1.52, 2, { glass: color(0x8f9b9f), band: 0.08 });
  balconies(n, 1.6, 5, ys, 1.2); rows(n, [6.2, 13, 18.6], 1.6, ys.map(y => y + 0.75), 1.3, { panes: 2, frame: CREAM });
  // White piers along the front, with the lobby set between them
  const piers = [0.45, 4.5, 8.6, 14.3, 19, 23.7, 28.4, 33, 43.6, 48.2, 52.8, 57.4, 62, 66.6];
  for (const t of piers) w.box(b.panel, t - 0.42, t + 0.42, -2, 3.4, 0.3, CREAM, -0.6);
  for (const u of [-6.5, -2.6]) m.block(b.panel, [u - 0.4, -36.5, u + 0.4, -35.7], -2, 4.4, CREAM);
  const shop = m.wall("W", -10.9, -22), nook = m.wall("W", -8.4, -33);
  for (const [t0, t1] of [[0.6, 4], [5.2, 8.7], [9.9, 13.4], [14.4, 17.9], [29.5, 32.8], [34, 37.6], [38.7, 42.2], [43.3, 46.8], [47.9, 51.4]]) shopfront(shop, t0, t1, 3.1, 3);
  shopfront(shop, 19.2, 28.2, 3, 7); entrance(shop, 23.6, 2.2, STEEL);
  for (const t of [35.8, 45, 49.6]) entrance(shop, t, 1.1);
  for (const [t0, t1] of [[0.6, 3.6], [4.2, 7.2], [7.8, 10.6]]) shopfront(nook, t0, t1, 3.2, 3, { glass: SMOKE, frame: STEEL });
  shopfront(shop, 53.2, 58, 3.1, 4); shopfront(s, 0.8, 7.4, 3.1, 5); entrance(s, 2.6, 1.1); entrance(s, 11.9, 1.1, STEEL);
  shopfront(s, 14.4, 21.4, 3.1, 7, { glass: color(0x74b3a4) }); entrance(s, 16.6, 1.1, STEEL);
  const top = 3.92;
  w.board(38.4, top, 2.2, 0.8, sign("#d2ccbf", [["308", 0.95]], "#2a2c2e"), 0.26);
  w.rect(b.trim, 49, 52, top - 0.35, top + 0.35, color(0x15181a), 0.26); w.rect(b.trim, 53.5, 56.7, top - 0.35, top + 0.35, color(0xe2bf4d), 0.26);
  w.rect(b.trim, 58.1, 61.3, top - 0.35, top + 0.35, color(0x15181a), 0.26); w.rect(b.trim, 63.1, 65.5, top - 0.35, top + 0.35, color(0xefe9d8), 0.26);
  w.rect(b.trim, 68.1, 71.5, top - 0.475, top + 0.475, color(0x17191b), 0.26); s.rect(b.trim, 0.7, 4.1, top - 0.475, top + 0.475, color(0x17191b), 0.24);
  s.rect(b.trim, 16.4, 20.8, top - 0.45, top + 0.45, color(0xe4e0d6), 0.24);
  for (const f of [e]) for (const t of [6, 26, 46]) f.shutter(t, t + 3, Math.max(-1.8, f.base(t + 1.5)), 2.2, STEEL, 5);
  for (const t of [16, 38, 62]) e.door(t, t + 1, e.base(t), 2.1, STEEL);
}

/** 311 Batavia: grey panels with yellow accents, a glazed splayed corner, and a terrace over the entrance. */
export function batavia311(m: Mass): void {
  const { b } = m, grey = color(0x9ea3a5), pale = color(0xd6d8d6), amber = color(0xd9a03a), ys = storeys(3.9, 3.15, 5), H = 19.8;
  const ring: Vec2[] = [[23.6, 12.2], [23.7, 3.9], [15.1, -7.8], [-3, -8.1], [-12.5, -8.3], [-12.6, 0.8], [-18.5, 0.7], [-18.5, 2.2], [-20.5, 2.2], [-23.6, 5.1], [-23.7, 11.3]], low: Rect = [-2.9, -12.2, 13.3, -8];
  m.walls(b.panel, ring, -2.6, H, grey, { col: ROOF, coping: COAL, rise: 0.4 });
  m.walls(b.panel, low, -1.6, 6.6, pale, { col: ROOF });
  m.units(H, [[-8, 0, 3, 2.4, 1.6], [2, 3, 4, 3, 2], [12, 6, 3, 2.4, 1.6]]);
  m.walls(b.panel, [-4, -4, 3, 1], H, H + 3, COAL, { col: COAL });
  // Splayed corner: bands of glass with yellow panels, under a roof that rises to the street
  const splay = turned(m, 19.4, -1.95, 0.635), c = splay.wall("E", 0, 7.2);
  c.rect(b.panel, 0, 14.4, -0.6, H, pale, 0.03);
  for (const y of [0.6, ...ys]) { c.glaze(1, 9.4, y, y + 2, { panes: 6, bars: [y + 1.3], frame: SILVER, glass: TEAL, out: 0.04 }); c.rect(b.panel, 9.9, 11.6, y, y + 2, amber, 0.08); c.glaze(12, 13.8, y, y + 2, { panes: 2, frame: SILVER, glass: TEAL, out: 0.04 }); }
  for (let i = 0; i < 6; i++) c.rect(b.panel, 5.4, 6.6, 0.6 + i * 3.15 - 0.9, 0.6 + i * 3.15 - 0.1, amber, 0.08);
  c.slope(b.panel, -0.6, 15, [[-2.6, H + 0.3], [1, H + 1.5], [1, H + 1.8], [-2.6, H + 0.6]], SILVER);
  const e = m.wall("E", 23.65, 12.1), s = m.wall("S", 12.15, -23.7), n = m.wall("N", -8.2, 15.1), w = m.wall("W", -12.55, -8.3), step = m.wall("N", 0.75, -12.6), tail = m.wall("W", -23.65, 5.1);
  for (const y of [0.6, ...ys]) {
    for (const t of [1, 4.6]) { e.glaze(t, t + 2.4, y, y + 1.9, { panes: 2, frame: SILVER, glass: TEAL }); e.rect(b.panel, t + 2.5, t + 3.1, y, y + 1.9, amber, 0.05); }
    for (const [i, t] of even(1, 46, 12, 2).entries()) { if (y < 1 && t < 16) continue; s.glaze(t, t + 2, y + 0.2, y + 1.9, { panes: 2, frame: SILVER, glass: TEAL }); if (i % 3 === Math.round(y) % 3) s.rect(b.panel, t + 2.05, t + 2.75, y + 0.2, y + 1.9, amber, 0.05); }
    for (const t of [1.2, 5]) w.glaze(t, t + 1.8, y + 0.3, y + 1.8, { panes: 2, frame: SILVER, glass: TEAL });
    step.glaze(1.8, 3.6, y + 0.3, y + 1.8, { panes: 2, frame: SILVER, glass: TEAL }); tail.glaze(1.6, 3.4, y + 0.3, y + 1.8, { panes: 2, frame: SILVER, glass: TEAL });
    if (y > 5) for (const t of [2.6, 6.8, 11, 15.2]) n.glaze(t, t + 2.2, y, y + 1.9, { panes: 2, frame: SILVER, glass: TEAL });
    for (const t of [20, 24]) n.glaze(t, t + 1.8, y + 0.2, y + 1.9, { panes: 2, frame: SILVER, glass: TEAL });
  }
  // Two glazed storeys at the entrance, with a glass rail round the terrace on top
  const front = face(m, "N", low);
  // The glass hall by the corner, and beside it shops under a balcony in a pale frame
  curtain(front, 0.4, 4.8, 0.1, 6.3, 3.1, 3, { glass: TEAL, frame: STEEL, band: 0.3 }); entrance(front, 2.4, 2.2, SILVER, undefined, 0.2);
  for (const t of [4.9, 10.3, 15.6]) front.box(b.panel, t, t + 0.5, -1.4, 6.6, 1.5, pale);
  for (const y of [2.9, 6.25]) front.box(b.panel, 4.9, 16.1, y, y + 0.45, 1.6, pale);
  for (const [t0, t1] of [[5.6, 10.1], [11, 15.4]]) {
    shopfront(front, t0, t1, 2.75, 4, { glass: TEAL, frame: STEEL }); front.glaze(t0, t1, 3.5, 6, { panes: 4, frame: SILVER, glass: TEAL });
    for (const y of [0.4, 3.5]) front.rect(b.panel, t0 + 1.2, t0 + 1.75, y, y + 2.2, amber, 0.12);
    front.box(b.glass, t0 - 0.2, t1 + 0.2, 3.45, 4.45, 1.5, TEAL, 1.44); front.box(b.trim, t0 - 0.2, t1 + 0.2, 4.45, 4.52, 1.52, SILVER, 1.42);
  }
  curtain(face(m, "E", low), 0.2, 3.8, 0.1, 6.3, 3.1, 2, { glass: TEAL, frame: STEEL, band: 0.4 }); curtain(face(m, "W", low), 0.2, 3.8, -0.4, 6.3, 3.1, 2, { glass: TEAL, frame: STEEL, band: 0.4 });
  for (const side of ["N", "E", "W"] as Side[]) face(m, side, low).box(b.glass, 0.1, span(side, low) - 0.1, 6.7, 7.75, -0.06, TEAL, -0.12);
  front.board(7.6, 3.12, 1.6, 0.36, sign("#bfc3c4", [["311", 0.9]], "#2a2c2e"), 1.64);
  // The flat roof reaches out over the walls
  for (const f of [n, e]) f.box(b.trim, 0, f === n ? 27.6 : 8.4, H + 0.05, H + 0.4, 1.2, SILVER);
}

/** 316 Batavia: a long slab of pale panels with glazed ends on both streets. */
export function batavia316(m: Mass): void {
  const { b } = m, bar: Rect = [-32, -10.6, 32.4, 9.2], wing: Rect = [-32, 9.2, -12.2, 24.7], end: Rect = [-23.5, 24.7, -12.2, 30.8], H = 20.4, panel = color(0xb6b9b7), frame = color(0xd6d9d7), wood = WOOD, pale = color(0xc9ccca);
  for (const [rect, skip] of [[bar, ""], [wing, "N"], [end, "N"]] as [Rect, string][]) {
    m.walls(b.panel, rect, -2, H, panel, undefined, skip);
    m.cap(b.roof, rect, H, pale);
    for (const side of SIDES) if (!skip.includes(side)) face(m, side, rect).box(b.trim, 0, span(side, rect), H - 0.1, H + 0.55, 0.06, COAL, -0.25);
  }
  m.units(H, [[-20, 0, 4, 3, 1.8], [2, 0, 4, 3, 1.8], [18, -2, 3, 2.4, 1.6], [-24, 14, 3, 2.4, 1.6]]);
  m.walls(b.panel, [-10, -4, -3, 3], H, H + 3.2, COAL, { col: COAL });
  const glaze: Glazing = { panes: [], frame, glass: TEAL };
  /** A wide window with one narrow light, or a small one. */
  const wide = (w: Wall, t: number, y: number) => w.glaze(t, t + 2.4, y, y + 1.75, { ...glaze, panes: [t + 1.75], bars: [y + 0.5] });
  const small = (w: Wall, t: number, y: number) => w.glaze(t, t + 1.15, y, y + 1.45, glaze);
  const upper = storeys(8.1, 3.1, 4), all = [1.1, 4.6, ...upper];
  const long = (w: Wall, t0: number, t1: number, ys: number[]) => { for (const y of ys) if (y > w.base((t0 + t1) / 2) - 0.2) for (let t = t0, i = 0; t < t1 - 2.4; t += 3.9, i++) if (y > w.base(t) + 0.3) (i % 3 === 1 ? small : wide)(w, t, y); for (let t = t0 - 0.8; t < t1; t += 7.8) w.rect(b.trim, t - 0.03, t + 0.03, -1.8, H - 0.1, STUCCO, 0.02); };
  const n = face(m, "N", bar), s = face(m, "S", bar), e = face(m, "E", bar), w = face(m, "W", [-32, -10.6, -12.2, 24.7]);
  long(n, 4, 62, all); long(s, 21.8, 62, all); long(m.wall("E", -12.2, 30.8), 1.6, 20.6, all); long(face(m, "S", end), 1.4, 11, all); long(m.wall("W", -23.5, 24.7), 1.6, 5.6, all); long(m.wall("S", 24.7, -32), 1.4, 8, all);
  // Both street ends: glass over two storeys, two canopies with wooden undersides, and a glazed strip up the corner
  const canopy = (f: Wall, t0: number, t1: number, y: number, deep: number, edge = COAL) => { f.box(b.panel, t0, t1, y, y + 0.55, deep, edge); f.box(b.panel, t0 + 0.1, t1 - 0.1, y - 0.06, y, deep - 0.12, wood); };
  shopfront(e, 0.8, 17.8, 6.7, 10, { glass: TEAL, frame: STEEL, sill: 0.15 }); entrance(e, 4.4, 1.8, STEEL); entrance(e, 14.6, 1.8, STEEL);
  canopy(e, -1.4, 21, 6.95, 2.1); canopy(e, -1, 12.4, 10.1, 1.8);
  for (const y of upper) { if (y > 9) { wide(e, 1.4, y); small(e, 8, y); } e.box(b.trim, 9.8, 12.2, y - 0.8, y - 0.66, 0.5, COAL); e.glaze(9.9, 12.1, y - 0.6, y + 1.6, { panes: 2, frame: COAL, glass: SMOKE }); if (y > 9) e.box(b.glass, 9.9, 12.1, y - 0.5, y + 0.4, 0.46, RAIL, 0.4); }
  e.glaze(0.8, 9.2, 7.9, 9.7, { panes: 8, frame, glass: SMOKE });
  curtain(e, 18.4, 19.7, 7.6, H - 0.4, 1.55, 1, { glass: TEAL, frame });
  curtain(w, 0.9, 3, 4.2, H - 0.4, 1.55, 2, { glass: TEAL, frame });
  shopfront(w, 5.2, 12.8, 6, 5, { glass: SMOKE, frame: STEEL, sill: 0.15 }); shopfront(w, 14.4, 30.6, 6, 10, { glass: TEAL, frame: STEEL, sill: 0.15 }); entrance(w, 18, 2, STEEL); entrance(w, 27.6, 1.8, STEEL);
  canopy(w, 4.4, 35.6, 6.3, 2.1, WOOD); canopy(w, 4.4, 35.2, 9.4, 1.6, WOOD);
  // The long balcony between the two, with yellow panels between its homes
  w.glaze(5, 34.6, 7, 9.2, { panes: 20, frame, glass: SMOKE }); for (const t of [11.4, 19.2, 27]) w.box(b.panel, t, t + 0.5, 6.85, 9.4, 1.5, color(0xd0a040)); w.box(b.glass, 4.6, 35.2, 6.95, 7.9, 2, RAIL, 1.94); w.box(b.trim, 4.6, 35.2, 7.9, 7.97, 2.02, SILVER, 1.92);
  w.glaze(5.4, 34, 9.95, 11.1, { panes: 24, frame, glass: SMOKE });
  for (const y of upper) if (y > 11) { small(w, 4.2, y); for (const t of [7, 11.4, 16.6, 21, 26.2, 30.8]) wide(w, t, y); }
  e.board(9.6, 7.24, 2.6, 0.42, sign("#3a3c40", [["316", 0.95]]), 2.14); w.board(20, 6.58, 2.6, 0.42, sign("#3a3c40", [["316", 0.8]]), 2.14);
}

/** The front of a block of shops on Albert: stone below, stucco above, and dark brick set back between. */
function shopRow(m: Mass, rect: Rect, parts: [from: number, to: number, windows: number, doors?: number[]][], stops: [number, number][]): Wall {
  const { b } = m, w = face(m, "W", rect), L = span("W", rect), stucco = color(0x858a8a), band = color(0x4a4d50);
  let last = 0;
  for (const [t0, t1, count, glass = []] of parts) {
    if (t0 > last + 0.1) { w.rect(b.brick, last, t0, 3.9, 11, SLATE, 0.03); }
    w.box(b.panel, t0, t1, 4.1, 11.35, 0.3, stucco); w.box(b.trim, t0 - 0.04, t1 + 0.04, 11.3, 11.5, 0.38, STEEL);
    const width = Math.min(1.75, (t1 - t0) / count - 0.6), out = { panes: 2, frame: WHITE, out: 0.3 };
    for (const [i, t] of even(t0 + 0.4, t1 - 0.4, count, width).entries()) {
      w.glaze(t, t + width, 8.5, 10.1, { ...out, bars: [9] });
      if (glass.includes(i)) { w.glaze(t, t + width, 5, 7, out); w.box(b.trim, t - 0.12, t + width + 0.12, 5.95, 6.01, 0.52, INK, 0.47); for (let q = t - 0.1; q <= t + width + 0.1; q += 0.22) w.box(b.trim, q, q + 0.03, 5, 5.95, 0.51, INK, 0.48); w.box(b.trim, t - 0.12, t + width + 0.12, 4.96, 5.02, 0.52, INK, 0.3); }
      else w.glaze(t, t + width, 5.3, 6.9, { ...out, bars: [5.8] });
    }
    last = t1;
  }
  if (last < L - 0.1) w.rect(b.brick, last, L, 3.9, 11, SLATE, 0.03);
  for (const [t0, t1] of stops) { w.box(b.brick, t0, t1, -1.4, 3.7, 0.16, STONE); w.box(b.trim, t0 - 0.06, t1 + 0.06, 3.7, 4.15, 0.42, band); }
  return w;
}
/** Terraced homes of three storeys in bays of dark brick and pale siding. */
function terrace(m: Mass, side: Side, rect: Rect, from: number, to: number, bays: number, { doors = true, top = 10.2 }: { doors?: boolean; top?: number } = {}): void {
  const { b } = m, w = face(m, side, rect), step = (to - from) / bays;
  for (let i = 0; i < bays; i++) {
    const t = from + step * i, mid = t + step * 0.36, right = t + step, low = Math.max(-2.4, Math.max(w.base(mid + 0.6), w.base(right - 0.6)));
    w.rect(b.siding, mid, right, Math.min(low, 0) - 0.4, top, CREAM, 0.03);
    w.rect(b.trim, (mid + right) / 2 - 0.14, (mid + right) / 2 + 0.14, Math.min(low, 0) - 0.3, top, STUCCO, 0.05);
    for (const y of [0.9, 4.2, 7.5]) {
      if (y < low + 0.4) continue;
      for (const [q, width] of [[mid + 0.35, (right - mid) / 2 - 0.8], [(mid + right) / 2 + 0.4, (right - mid) / 2 - 0.8]]) {
        if (y < 1 && doors && q < (mid + right) / 2) continue;
        if (y > 4 && y < 5 && q > (mid + right) / 2) juliet(w, q, width, y - 0.5); else w.glaze(q, q + width, y, y + 1.6, { panes: 2, frame: WHITE });
      }
    }
    if (doors && low < 1.2) { const d = mid + 0.45; w.door(d, d + 0.95, Math.max(low, -0.2) + 0.02, 2.1, INK, { glass: 0.5 }); w.box(b.panel, d - 0.3, d + 1.25, Math.max(low, -0.2) + 2.35, Math.max(low, -0.2) + 2.47, 1, COAL); }
  }
}

/** The side of a street block that looks over its rear court. */
function courtSide(m: Mass, bar: Rect, runs: [number, number][]): void {
  const { b } = m, w = face(m, "E", bar);
  for (const [t0, t1] of runs) {
    w.rect(b.siding, t0, t1, 4.2, 10.4, CREAM, 0.03);
    for (const y of [5.2, 8.4]) w.repeat(even(t0, t1, Math.round((t1 - t0) / 3.2), 1.6), 1.6, y, y + 1.6, { panes: 2, frame: WHITE, out: 0.03 });
  }
}

/** 338 Albert: shops beside a drive-through, with two rows of homes behind. */
export function albert338(m: Mass): void {
  const { b } = m, bar: Rect = [-40.5, -20.3, -33.4, 20.3], north: Rect = [-33.4, -20.3, 15.7, -7.5], south: Rect = [-33.4, 7.4, 40.5, 20.3];
  m.walls(b.brick, bar, 3.9, 11, SLATE, { col: ROOF, coping: COAL });
  m.soffit(b.trim, [-40.5, -6, -33.4, 0.6], 3.9, CREAM);
  for (const rect of [[-40.5, -20.3, -33.4, -6], [-40.5, 0.6, -33.4, 20.3]] as Rect[]) m.walls(b.brick, rect, -2.8, 3.9, STONE);
  for (const rect of [north, south]) m.walls(b.brick, rect, -2.8, 10.2, SLATE, { col: ROOF, coping: COAL });
  m.units(10.2, [[-20, -14, 2.4, 2, 1.3], [2, -14, 2.4, 2, 1.3], [-20, 14, 2.4, 2, 1.3], [4, 14, 2.4, 2, 1.3], [28, 14, 2.4, 2, 1.3]]);
  const w = shopRow(m, bar, [[0, 13, 3, [0, 1, 2]], [16.4, 26.2, 4, [1, 2]], [29.4, 40.6, 5, [0, 1, 4]]], [[0, 14.3], [20.9, 40.6]]);
  shopfront(w, 1.6, 9.2, 2.9, 5, { glass: TEAL, out: 0.16 }); entrance(w, 6.2, 1.7, SILVER, undefined, 0.26); shopfront(w, 10.6, 13.6, 2.9, 2, { glass: SMOKE, out: 0.16 });
  shopfront(w, 21.6, 25, 2.8, 2, { glass: SMOKE, out: 0.16 }); shopfront(w, 27.4, 38.8, 2.8, 10, { glass: TEAL, out: 0.16 }); entrance(w, 28.2, 1.1, SILVER, undefined, 0.26); entrance(w, 38, 1.1, SILVER, undefined, 0.26);
  w.rect(b.trim, 3.7, 8.3, 2.9, 4.1, color(0x17191b), 0.46); w.board(22.8, 3.35, 2, 0.62, sign("#b8b2a6", [["338", 0.8]], "#26292b"), 0.2);
  terrace(m, "N", north, 0.6, 48.4, 6, { doors: false }); terrace(m, "S", north, 0.6, 48.4, 6); terrace(m, "N", south, 0.6, 73.2, 9); terrace(m, "S", south, 0.6, 73.2, 9, { doors: false });
  terrace(m, "E", south, 0.8, 12, 1, { doors: false }); terrace(m, "E", north, 0.8, 12, 1, { doors: false });
  courtSide(m, bar, [[13.4, 26.6]]);
  const n = face(m, "N", bar), s = face(m, "S", bar);
  for (const f of [n, s]) { f.box(b.panel, 0.2, 7.1, 4.1, 11.35, 0.12, color(0x858a8a)); for (const y of [5.2, 8.5]) f.glaze(2.6, 4.4, y, y + 1.6, { panes: 2, frame: WHITE, out: 0.12 }); }
}

/** 302 Albert: the same row with open corners at both ends. */
export function albert302(m: Mass): void {
  const { b } = m, bar: Rect = [-19, -24.9, -13.1, 25.8], north: Rect = [-13.1, -24.9, 19, -12.2], south: Rect = [-13.1, 12.9, 12.9, 25.8];
  m.walls(b.brick, bar, 3.4, 11, SLATE, { col: ROOF, coping: COAL });
  m.soffit(b.trim, bar, 3.4, CREAM);
  for (const rect of [[-19, -21.6, -13.1, -3.4], [-19, 3, -13.1, 23.2]] as Rect[]) m.walls(b.brick, rect, -2.8, 3.9, STONE);
  for (const v of [-24.7, 25.2]) m.block(b.brick, [-18.9, v - 0.1, -18.2, v + 0.6], -1.6, 3.5, STONE);
  for (const rect of [north, south]) m.walls(b.brick, rect, -2.8, 10.2, SLATE, { col: ROOF, coping: COAL });
  m.units(10.2, [[-4, -18, 2.4, 2, 1.3], [12, -18, 2.4, 2, 1.3], [0, 19, 2.4, 2, 1.3]]);
  const w = shopRow(m, bar, [[0, 5.8, 1, [0]], [9.6, 19.4, 3, [0, 1, 2]], [22.6, 29.4, 2], [32.4, 41.8, 3, [0, 1, 2]], [45.4, 50.7, 1, [0]]], [[3.3, 21.5], [27.9, 48.1]]);
  const black = color(0x202326);
  shopfront(w, 4.2, 8, 2.9, 3, { glass: black, out: 0.16 }); shopfront(w, 9.4, 16.4, 2.9, 5, { glass: black, out: 0.16 }); entrance(w, 10.4, 1.1, INK, undefined, 0.26); shopfront(w, 17.6, 21, 2.9, 3, { out: 0.16 });
  shopfront(w, 28.4, 31, 2.9, 2, { glass: color(0x3d7fb8), out: 0.16 }); shopfront(w, 32, 40.8, 2.9, 7, { out: 0.16 }); entrance(w, 32.8, 1.1, INK, undefined, 0.26); entrance(w, 40, 1.1, INK, undefined, 0.26); shopfront(w, 42.6, 47, 2.9, 3, { glass: color(0x6b4a43), out: 0.16 });
  w.rect(b.trim, 10.2, 13.4, 3, 4.1, color(0x17191b), 0.46); w.rect(b.trim, 30.5, 34.7, 3, 4, color(0x17191b), 0.46);
  for (const t of [38, 44.8]) w.rect(b.trim, t - 1.95, t + 1.95, 3, 4, color(0x17191b), 0.46);
  terrace(m, "N", north, 0.6, 31.6, 4, { doors: false }); terrace(m, "S", north, 0.6, 31.6, 4); terrace(m, "N", south, 0.6, 25.4, 3); terrace(m, "S", south, 0.6, 25.4, 3, { doors: false });
  terrace(m, "E", north, 0.8, 11.8, 1, { doors: false }); terrace(m, "E", south, 0.8, 11.8, 1, { doors: false });
  courtSide(m, bar, [[13.6, 37.4]]);
}

/** 288 Hemlock: three storeys of dark brick and pale siding, entered under a long balcony. */
export function hemlock288(m: Mass): void {
  const { b } = m, body: Rect = [-18.79, -6.39, 18.79, 6.39], H = 10.4, e = face(m, "E", body);
  m.walls(b.brick, body, -1.8, H, SLATE, { col: ROOF, coping: COAL });
  m.units(H, [[-9, 0, 2.4, 2, 1.3], [6, 0, 2.4, 2, 1.3]]);
  for (const [t0, t1, inner] of [[2.2, 5.6, 4.6], [7.2, 10.6, 8]] as const) {
    e.box(b.siding, t0, t1, -1.2, H + 0.3, 0.2, CREAM); e.box(b.panel, inner - 0.12, inner + 0.12, -1, H, 0.24, STUCCO);
    for (const y of [0.9, 4.1, 7.4]) for (const [q, width] of t0 < 5 ? [[2.5, 1.8], [4.8, 0.7]] : [[7.3, 0.6], [8.3, 1.9]]) if (y > 6 || width > 1) e.glaze(q, q + width, y, y + 1.6, { panes: width > 1 ? 2 : 1, frame: WHITE, out: 0.2 });
  }
  for (const t of [4.75, 7.2]) e.glaze(t, t + 0.8, 3.6, 5.7, { frame: WHITE, out: 0.21 });
  e.box(b.panel, 3.6, 9.2, 3.1, 3.4, 1.7, CREAM); for (const y of [3.45, 4.4]) e.box(b.trim, 3.6, 9.2, y, y + 0.06, 1.7, INK, 1.62);
  for (let t = 3.6; t < 9.2; t += 0.24) e.box(b.trim, t, t + 0.03, 3.45, 4.4, 1.68, INK, 1.65);
  for (const t of [5.1, 7.5]) e.box(b.panel, t, t + 0.25, e.base(t, 1) - 0.3, 3.1, 1.6, CREAM, 1.3);
  entrance(e, 6.4, 2, INK);
  terrace(m, "S", body, 0.6, 37, 5, { top: H }); terrace(m, "N", body, 0.6, 37, 5, { doors: false, top: H }); terrace(m, "W", body, 0.8, 12, 1, { doors: false, top: H });
}

/** 284 Albert: dark brick precast with large openings, stepping down Hickory. */
export function albert284(m: Mass): void {
  const { b } = m, body: Rect = [-36.6, -11.6, 36.6, 11.6], H = 10.4, brick = color(0x73777b), pale = color(0xb0b3b3), base = color(0xa9a8a2);
  m.walls(b.brick, body, -5.6, H, brick, { col: color(0xa8abab), coping: COAL, rise: 0.5 });
  for (let u = -34; u < 34; u += 1.6) if (u < -8 || u > 6) m.block(b.roof, [u, -10.6, u + 0.12, 10.6], H - 0.02, H + 0.12, color(0xb8bbbb));
  m.walls(b.panel, [-8, -6, 6, 6], H, H + 2.2, pale, { col: color(0x7b7e7e) });
  m.units(H + 2.1, [[-4, 0, 3, 2.4, 1.2], [2, 0, 3, 2.4, 1.2]]);
  const glaze: Glazing = { frame: INK, glass: SMOKE };
  for (const side of SIDES) {
    const w = face(m, side, body), l = span(side, body), n = Math.round(l / 5.2);
    for (const y of [-4.2, -0.6, 3.05, 6.7]) for (const [i, t] of even(0.6, l - 0.6, n, 0).entries()) {
      const wide = i % 3 === 1 ? 3.7 : 2.4, low = Math.max(w.base(t - wide / 2), w.base(t + wide / 2));
      if (y < low + 0.15) { if (y + 2.3 > low + 1.8 && y + 2.3 < low + 3.4) w.glaze(t - wide / 2, t + wide / 2, low + 0.25, y + 2.3, { ...glaze, panes: wide > 3 ? 3 : 2 }); continue; }
      w.glaze(t - wide / 2, t + wide / 2, y, y + 2.3, { ...glaze, panes: wide > 3 ? 3 : 2 });
    }
    for (const y of [2.35, 6]) w.box(b.panel, 0, l, y, y + 0.3, 0.05, brick.clone().multiplyScalar(0.85));
  }
  // Pale frames round the corner on Hemlock, and entrances on each street
  const e = face(m, "E", body), s = face(m, "S", body), w = face(m, "W", body);
  e.box(b.panel, 11.8, 12.3, -5.4, H + 0.6, 1.2, brick);
  e.rect(b.panel, 12.4, 23.1, 1.9, 2.9, pale, 0.09); e.rect(b.panel, 12.4, 23.1, 5.8, 6.6, pale, 0.09);
  s.box(b.panel, 0.4, 72.8, -5.4, -4.95, 0.1, base);
  entrance(w, 11.6, 2.2, INK); w.box(b.panel, 9.4, 13.8, 2.55, 2.85, 1.6, COAL);
  w.board(16.8, 2.2, 2, 0.7, sign("#515355", [["284", 0.9]]), 0.1);
}

/** 292 to 298 Hemlock: six storeys striped white, green-grey and charcoal over white brick. */
export function hemlock292(m: Mass): void {
  const { b } = m, north: Rect = [-13.4, -32.5, 1.6, 16.2], south: Rect = [-15.8, 16.2, 15.8, 32.5], H = 19.6, white = color(0xe6e9ea), sage = color(0x8a948a), coal = color(0x474c4f), orange = color(0xc77a45), brick = color(0xe9eef2);
  m.walls(b.panel, north, 3.6, H, sage, { col: ROOF, coping: WHITE, rise: 0.4 }, "S"); m.walls(b.brick, north, -2.8, 3.6, brick, undefined, "S");
  m.walls(b.panel, south, 3.6, H, sage, { col: ROOF, coping: WHITE, rise: 0.4 }); m.walls(b.brick, south, -2.8, 3.6, brick);
  m.units(H, [[-6, -22, 3, 2.4, 1.6], [-6, -6, 3, 2.4, 1.6], [6, 24, 3, 2.4, 1.6]]);
  m.walls(b.panel, [-9, 18, -3, 26], H, H + 3, coal, { col: coal });
  /** Upright stripes: a white fin, a column of windows on charcoal, and green panels with odd orange ones. */
  const stripes = (w: Wall, t0: number, t1: number, seed: number) => {
    const count = Math.max(1, Math.round((t1 - t0) / 4.6)), step = (t1 - t0) / count;
    w.rect(b.panel, t0, t1, H - 2.6, H, white, 0.03); w.box(b.panel, t0, t1, 3.45, 3.75, 0.1, WHITE);
    for (let i = 0; i < count; i++) {
      const t = t0 + step * i, a = t + step * 0.22, c = t + step * 0.6;
      w.box(b.panel, t, a, -0.4, H + 0.05, 0.16, white); w.rect(b.panel, a + 0.15, c, 3.75, H - 0.5, coal, 0.05);
      for (let k = 0; k < 6; k++) {
        const y = 0.9 + k * 3.16; if (y < w.base(a) + 0.3) continue;
        w.glaze(a + 0.3, c - 0.15, y, y + 1.75, { panes: [a + 0.3 + (c - a - 0.45) * 0.6], frame: DARK, out: 0.05 });
        if (k && k < 5 && (k * 5 + i * 3 + seed) % 7 < 2) w.rect(b.panel, c + 0.12, c + step * 0.24, y - 0.6, y + 2.3, orange, 0.07);
      }
    }
  };
  const w = face(m, "W", north), sw = face(m, "W", south);
  stripes(w, 0.4, 33.8, 0); stripes(face(m, "E", north), 0.4, 48.4, 2); stripes(face(m, "N", north), 0.5, 14.6, 4);
  stripes(sw, 0.5, 15.9, 1); stripes(face(m, "S", south), 0.5, 31.2, 3); stripes(face(m, "E", south), 0.5, 15.9, 5); stripes(m.wall("N", 16.2, 15.8), 0.5, 13.8, 2);
  // The glazed bay between the wings, framed in green
  curtain(w, 35, 47.6, 3.8, H - 1.2, 1.55, 9, { glass: color(0x7a889c), frame: coal, band: 0.16, out: 0.3 });
  w.box(b.glass, 35.1, 47.5, 0.2, 3.4, 0.3, SMOKE); w.box(b.panel, 34.2, 48.6, 3.4, 3.8, 1.3, WHITE);
  for (const t of [34.2, 48]) w.box(b.panel, t, t + 0.7, 3.8, H + 0.8, 1.2, sage); w.box(b.panel, 34.2, 48.7, H - 1.1, H + 0.8, 1.2, sage);
  entrance(w, 41.4, 2.2, INK, Math.max(w.base(41.4, 1), 0));
  // Slatted canopies over the front doors
  for (const [f, list] of [[w, [8.1, 17.9, 26]], [sw, [6.2, 12.4]]] as [Wall, number[]][]) for (const t of list) {
    entrance(f, t, 1.2, INK); for (let q = t - 1.8; q < t + 1.8; q += 0.3) f.box(b.trim, q, q + 0.08, 3.1, 3.24, 1.5, color(0x7a6656)); f.box(b.trim, t - 1.9, t + 1.9, 2.98, 3.12, 1.5, color(0x7a6656), 1.38); f.box(b.trim, t - 1.9, t - 1.75, f.base(t) - 0.2, 3.1, 1.45, color(0x7a6656), 0.2);
  }
  face(m, "E", north).door(23, 24, Math.max(-2.4, face(m, "E", north).base(23.5)), 2.1, STEEL);
}

/** The Northdale campus: a one-storey school with ribbon windows, a clerestory and a brick tower. */
export function northdale(m: Mass): void {
  const { b } = m, brick = color(0x96523f), panel = color(0xdfe0dc), roof = color(0x9d9b95), H = 4.1;
  const ring: Vec2[] = [[3.6, -39.5], [3.6, 3.4], [-12, 3.4], [-12, 21], [-22.6, 21], [-22.6, 38.5], [13, 38.5], [13, 33], [17, 33], [17, 28.5], [22.2, 28.5], [22.2, -39.5]];
  m.walls(b.brick, ring, -2.8, H, brick);
  for (const rect of [[3.6, -39.5, 22.2, 28.5], [-12, 3.4, 3.6, 21], [-22.6, 21, 13, 38.5]] as Rect[]) m.cap(b.roof, rect, H, roof);
  const wall = (side: Side, line: number, left: number, length: number, blank: [number, number][] = [], low = 1.05) => {
    const w = m.wall(side, line, left), runs: [number, number][] = [];
    w.box(b.trim, -0.2, length + 0.2, H - 0.28, H + 0.12, 0.45, color(0x4d4a47));
    let t = 0.8;
    for (const [a, c] of [...blank, [length - 0.8, length]] as [number, number][]) { if (a - t > 1.4) runs.push([t, a]); t = c; }
    for (const [a, c] of runs) {
      const y = Math.max(low, w.base(a) + 0.5, w.base(c) + 0.5);
      if (y > 2) continue;
      w.rect(b.panel, a, c, 2.45, H - 0.28, panel, 0.04); w.glaze(a, c, y, 2.4, { panes: Math.max(2, Math.round((c - a) / 1.35)), bars: [y + (2.4 - y) * 0.55], frame: WHITE });
      for (let q = a; q <= c + 0.01; q += (c - a) / Math.max(1, Math.round((c - a) / 7.5))) w.box(b.trim, q - 0.09, q + 0.09, y - 0.1, H - 0.28, 0.12, WHITE);
    }
    return w;
  };
  const s = wall("S", 38.5, -22.6, 35.6, [[0, 1.4]]), w = wall("W", 3.6, -39.5, 42.9, [[18, 24]]), e = wall("E", 22.2, 28.5, 68, [[0, 2], [28, 34]]);
  wall("N", -39.5, 22.2, 18.6, [[6, 12]]); wall("W", -12, 3.4, 17.6, [[6, 9]]); wall("W", -22.6, 21, 17.5, [[5, 12]]); wall("N", 3.4, 3.6, 15.6); wall("N", 21, -12, 10.6);
  for (const [f, t] of [[w, 21], [e, 31], [m.wall("N", -39.5, 22.2), 9]] as [Wall, number][]) entrance(f, t, 2, STEEL);
  m.wall("W", -22.6, 21).shutter(7, 10, Math.max(-0.8, m.wall("W", -22.6, 21).base(8.5)), 2.5, STEEL, 5);
  // The raised centre with a strip of high windows
  const mid: Rect = [-5.5, 17.5, 12.5, 31];
  m.walls(b.panel, mid, H, 5.6, panel, { col: roof, coping: color(0x4d4a47), rise: 0.2 });
  for (const side of SIDES) { const f = face(m, side, mid), l = span(side, mid); f.glaze(0.6, l - 0.6, H + 0.4, 5.2, { panes: Math.round(l / 1.8), frame: WHITE }); }
  // Brick tower beside the front door in the south-east corner
  m.walls(b.brick, [13, 28.5, 17, 33], -2.4, 7, color(0x9a7a5e), { col: roof, coping: STEEL });
  const front = m.wall("S", 28.5, 17); front.box(b.panel, 0.1, 5.2, 2.7, 3, 2.6, color(0x4d4a47)); shopfront(front, 0.5, 4.8, 2.6, 4, { glass: SMOKE, sill: 0.1 }); entrance(front, 2.6, 2, INK);
  for (const t of [5]) front.box(b.trim, t, t + 0.14, front.base(t, 2.4) - 0.2, 2.7, 2.5, STEEL, 2.36);
  m.units(H, [[13, -28, 2.6, 2.2, 1.2], [13, -8, 2.6, 2.2, 1.2], [-6, 12, 2.6, 2.2, 1.2]]);
}
