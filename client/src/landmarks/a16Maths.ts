import { ERC, M3 } from "../a16Plans";
import { DARK, STEEL, type Glazing } from "./a04Walls";
import { color } from "./a05Shell";
import { SILVER, SKY, type Face } from "./a14Kit";
import { CREAM, GREY, North, portal, SLATE, STONE } from "./a16Kit";

// Mathematics 3 and the Energy Research Centre (A16).

const RUST = color(0x985440), UMBER = color(0x7b574b), IVORY = color(0xd6cfc0), NAVY = color(0x27415f), MINT = color(0x5f9484), FROST = color(0xc9cfca), PLINTH = color(0xaba08f), AQUA = color(0x5d918b);
const deep = -1.6;

/** A curtain wall over several storeys with a blue band at every floor. */
function curtain(f: Face, a: number, b: number, y0: number, y1: number, step: number, { bands = [5.05, 9.35, 13.7, 18] as number[], glass = SKY, out = 0 } = {}): void {
  const n = Math.max(1, Math.round(Math.abs(b - a) / step));
  f.glaze(a, b, y0, y1, { panes: n, frame: FROST, glass, rim: 0.05, out, bars: [2.2, 3.4, 6.2, 7.6, 10.9, 12, 15.2, 16.4].filter(y => y > y0 + 0.3 && y < y1 - 0.3) });
  for (const y of bands) if (y > y0 + 0.2 && y < y1 + 0.2) f.rect(f.m.b.trim, a, b, y - 0.25, Math.min(y1, y + 0.2), NAVY, out + 0.12);
}

export function buildM3(m: North): void {
  const { b } = m, W = b.brick, [x0, z0, x1, z1] = M3.main;
  m.box(W, M3.main, deep, M3.top, RUST, { roof: color(0xc9c7c0), coping: STONE }); m.box(W, M3.bay, deep, M3.top, RUST, { roof: STONE, coping: STONE, skip: "E" }); m.box(W, M3.stair, M3.top - 0.1, 19.8, RUST, { roof: STONE, coping: STONE });
  m.box(W, M3.base, deep, 5.2, RUST, { roof: STONE, coping: PLINTH, skip: "W" });
  for (const [a, q, c, d, y] of M3.lofts) m.box(b.panel, [a, q, c, d], M3.top - 0.1, y, color(0xbdb9ac), { roof: GREY, coping: STONE });
  { const [a, q, c, d] = M3.lofts[0]; m.face("S", d).glaze(a + 0.3, c - 0.3, 19.6, 22, { panes: 6, glass: SKY, frame: FROST }); m.face("W", a).glaze(q + 0.3, d - 0.3, 19.6, 22, { panes: 7, glass: SKY, frame: FROST }); }
  for (const [side, line, p, q] of [["N", z0, x0, x1], ["S", z1, x0, x1], ["W", x0, z0, z1], ["E", M3.base[2], M3.base[1], M3.base[3]]] as const) for (const [a, c] of side === "S" ? [[p, 112.6], [116, q]] : [[p, q]]) m.face(side, line).box(b.panel, a, c, deep, 0.55, 0.06, PLINTH);
  for (const side of ["N", "S"] as const) {
    const f = m.face(side, side === "N" ? z0 : z1), slots: [number, number][] = side === "N" ? [[84.8, 87.2], [97, 99.2], [117.8, 120.2]] : [[84.6, 87], [96.6, 98.9], [117.2, 119.6]];
    for (const [p, q] of slots) curtain(f, p + 0.05, q - 0.05, 0.6, 18.2, 1.2);
    // Glazed bay over the entrance, tinted green
    f.glaze(87.4, 96.6, 5.5, 18.2, { panes: 7, glass: SKY, frame: FROST, bars: [15.6, 13, 10.6, 8.2] }); for (const y of [5.5, 9, 13.6, 16.9]) f.rect(b.glass, 87.4, 96.6, y, y + (y === 9 ? 1.7 : 1.1), MINT, 0.085);
    f.box(b.trim, 87.2, 96.8, 5, 5.45, 0.2, MINT); f.glaze(87.4, 96.6, 0.75, 4.9, { panes: 7, glass: SKY, frame: FROST, bars: [3.1] });
    const lights = side === "N" ? [115.3, 108.6, 102.4] : [101.6, 107.8, 114]; f.row(lights, 4.7, [5.4], 7.9, { panes: 5, frame: FROST, glass: SKY, bars: [7, 9.2, 10.3, 11.8] });
    f.row(lights.flatMap(c => [c - 1.15, c + 1.15]), 1.5, [14.9], 1.45, { panes: 2, frame: FROST, glass: SKY });
    if (side === "N") f.glaze(100, 117, 0.85, 3.05, { panes: 13, frame: FROST, glass: SKY }); else { f.glaze(99.7, 111.2, 0.85, 3.05, { panes: 9, frame: FROST, glass: SKY }); { const y = f.base(114.3); f.shutter(112.8, 115.8, y, 3.6, color(0xb0aaa0)); f.box(b.panel, 112.6, 116, deep, y + 0.02, 0.1, PLINTH); } }
    for (const [p, q] of [[81.1, 82], [122.8, 123.7]]) curtain(f, p, q, 0.6, 16, 1.2, { bands: [5.05, 9.35, 13.7] });
  }
  m.face("S", z1).box(b.trim, 87.4, 95.4, 3.55, 3.7, 1.7, SILVER); for (const x of [88.4, 91.4, 94.4]) m.tube([[x, 4.9, z1], [x, 3.7, z1 + 1.6]], 0.03, STEEL, 5);
  {
    const f = m.face("E", x1), a = M3.base[1], c = M3.base[3]; curtain(f, a, c, 5.4, 18.2, 1.25); for (let i = 1; i < 7; i++) { const z = a + (c - a) * i / 7; f.rect(b.glass, z - 0.6, z + 0.6, 5.6, 17.7, NAVY, 0.082); }
    for (const p of [[z0 + 0.1, z0 + 1], [z1 - 1, z1 - 0.1]]) curtain(f, p[0], p[1], 0.6, 16, 1.2, { bands: [5.05, 9.35, 13.7] });
  }
  const w = m.face("W", x0); curtain(w, -236.8, -221.5, 5.4, 18.2, 1.3); curtain(w, -211.5, -203.4, 5.4, 18.2, 1.3);
  for (const [p, q] of [[-236.8, -221.5], [-211.5, -203.4]]) { w.glaze(p, q, 0.7, 4.9, { panes: Math.round((q - p) / 1.6), frame: FROST, glass: SKY, bars: [3.1] }); w.box(b.trim, p, q, 4.95, 5.35, 0.12, MINT); }
  for (const p of [[z0 + 0.1, z0 + 0.9], [z1 - 0.9, z1 - 0.1]]) curtain(w, p[0], p[1], 0.6, 16, 1.2, { bands: [5.05, 9.35, 13.7] });
  { const f = m.face("W", M3.bay[0]), p = M3.bay[1] + 0.25, q = M3.bay[3] - 0.25; f.glaze(p, q, 5.5, 18.2, { panes: 7, glass: MINT, frame: FROST, bars: [7.6, 9.6, 11.6, 13.6, 15.6] }); for (const y of [7.7, 11.7, 15.7]) f.row([-219.6, -216.5, -213.4], 1.5, [y], 1.8, { glass: SKY, frame: FROST }); f.rect(b.trim, p, q, 4.95, 5.45, NAVY, 0.1); f.glaze(p, q, 0.7, 4.9, { panes: 6, frame: FROST, glass: SKY, bars: [3.1] }); }
  m.doors("w1342934521", (f, at, y, { width, face }) => portal(f, at, y, width, { h: 2.3, over: face === "S" ? 0.2 : 0.1, deep: 0, frame: face === "S" ? SILVER : CREAM }));
}

export function buildERC(m: North): void {
  const { b } = m, W = b.brick, R = ERC.roof, tint: Glazing = { glass: AQUA, frame: CREAM };
  m.solid(W, ERC.body, deep, R, UMBER, { roof: color(0x8d857b), coping: IVORY });
  m.box(W, ERC.stair, deep, ERC.tower, UMBER, { roof: STONE, coping: STONE }); m.box(W, ERC.lift, deep, ERC.tower, UMBER, { roof: STONE, coping: STONE });
  // Pale cladding above the brick, lower on the east
  const clad = (side: "N" | "E" | "S" | "W", line: number, p: number, q: number, y: number) => m.face(side, line).box(b.panel, p, q, y, R + 0.02, 0.1, IVORY);
  clad("N", -294.2, 90.2, 124, 9.9); clad("N", -285, 83.2, 90.2, 9.9); clad("W", 90.2, -294.2, -285, 9.9); clad("W", 83.2, -285, -267.4, 9); clad("S", -257.3, 90.2, 120.4, 9.1); clad("S", -257.3, 111, 120.4, 4.9); clad("E", 120.4, -282, -257.3, 9.2); clad("E", 120.4, -266.8, -257.3, 4.9); clad("S", -258.8, 86.2, 90.2, 4.6);
  for (const [side, line, p, q] of [["N", -294.2, 90.2, 124], ["S", -257.3, 90.2, 120.4], ["E", 124, -294.2, -282], ["E", 120.4, -282, -257.3], ["W", 83.2, -285, -263.8], ["W", 79.2, -263.8, -259.4]] as const) m.face(side, line).box(b.panel, p, q, deep, 0.4, 0.06, STONE);
  const louver = (f: Face, p: number, q: number, y0: number, y1: number) => { f.rect(b.trim, p - 0.1, q + 0.1, y0 - 0.1, y1 + 0.1, STEEL, 0.12); f.rect(b.trim, p, q, y0, y1, SLATE, 0.14); for (let y = y0 + 0.2; y < y1; y += 0.32) f.rect(b.trim, p, q, y, y + 0.14, DARK, 0.16); };
  const shelf = (f: Face, p: number, q: number, y: number, front = 1.1) => f.box(b.panel, p, q, y, y + 0.22, front, IVORY);
  const n = m.face("N", -294.2);
  n.glaze(121.1, 123.4, 0.9, 13.6, { ...tint, panes: 3, bars: [2.6, 4.7, 6.8, 9.6, 11.6] }); louver(n, 112.2, 119.4, 5.1, 13.6); louver(n, 107.7, 110, 7.3, 9.9); louver(n, 104.3, 105.9, 5.3, 6.8); louver(n, 90.9, 96.7, 5.9, 8.1);
  n.glaze(90.9, 96.7, 10.5, 12.6, { ...tint, panes: 4, out: 0.1 }); n.glaze(112.2, 119.4, 1.8, 3.3, { ...tint, panes: 5 }); shelf(n, 111, 121, 4.5); shelf(n, 90.2, 96.8, 9.2);
  { const f = m.face("N", -285); f.glaze(88.3, 90, 5, 13.4, { ...tint, panes: 2, bars: [7, 9.4, 11.4], out: 0.1 }); for (const y of [1, 5.8, 10.6]) f.row([84.3], 0.9, [y], 2.1, { ...tint, out: y > 9 ? 0.1 : 0 }); }
  // Glazed entrance under a deep canopy
  m.box(b.panel, [85.2, -294.8, 90.2, -285], deep, 0.1, STONE, { roof: null }); m.box(b.panel, [84.6, -295.6, 90.4, -285], 4.5, 4.95, IVORY, { roof: IVORY, under: IVORY });
  // The porch stands a little in front of the brick, so its east side is closed with a pier of its own
  m.box(b.panel, [89.75, -294.8, 90.32, -294.1], deep, 4.55, IVORY, { roof: null }); m.box(b.panel, [85.12, -285.35, 85.5, -284.9], deep, 4.55, IVORY, { roof: null });
  m.face("W", 85.2).glaze(-294.6, -285.1, 0.2, 4.45, { ...tint, panes: 7, bars: [3.1] }); m.face("N", -294.8).glaze(85.3, 89.7, 0.2, 4.45, { ...tint, panes: 4, bars: [3.1] });
  m.face("W", 90.2).glaze(-293.4, -288, 10.5, 12.6, { ...tint, panes: 4, out: 0.1 }); louver(m.face("W", 90.2), -293.4, -288, 5.9, 8.1);
  const w = m.face("W", 83.2);
  w.glaze(-284.4, -276.2, 10.5, 12.6, { ...tint, panes: 6, out: 0.1 }); w.glaze(-284.4, -276.2, 5.9, 8.1, { ...tint, panes: 6 }); w.glaze(-272.9, -270.8, 5, 13.2, { ...tint, panes: 2, bars: [7, 9, 11], out: 0.1 }); w.row([-283.4, -279.6, -276.1, -272.1], 1.7, [0.95], 2.1, { ...tint, panes: 2 });
  m.face("W", 79.2).glaze(-263.2, -260, 0.9, 14.1, { ...tint, panes: 3, bars: [2.8, 4.8, 6.8, 9.6, 11.8] });
  m.face("S", -259.4).glaze(79.6, 81.5, 0.7, 15.9, { ...tint, panes: 2, bars: [2.8, 4.8, 6.8, 9.6, 11.8, 13.8] }); m.face("N", -263.8).row([81.8], 2.2, [1.2], 2.4, { ...tint, panes: 2 });
  const p = m.face("S", -258.8); p.glaze(86.4, 90, 5, 13.5, { ...tint, panes: 3, bars: [7, 9.2, 11.4], out: 0.1 }); p.glaze(86.4, 90, 0.2, 4, { ...tint, panes: 3, bars: [2.9] }); shelf(p, 86, 90.6, 4.4, 1.5);
  const s = m.face("S", -257.3);
  s.glaze(99, 100.4, 10.5, 12.6, { ...tint, out: 0.1 }); s.glaze(101.6, 110, 10.5, 12.6, { ...tint, panes: 8, out: 0.1 }); s.glaze(111.5, 119.9, 10.5, 12.6, { ...tint, panes: 8, out: 0.1 }); s.glaze(101.6, 110, 5.7, 7.9, { ...tint, panes: 8 }); s.glaze(111.5, 119.9, 5.7, 7.9, { ...tint, panes: 8, out: 0.1 });
  s.glaze(111.5, 119.9, 1.8, 3.3, { ...tint, panes: 6 }); louver(s, 98.6, 100.4, 5.3, 7.9); louver(s, 95.8, 97.4, 0.4, 2.8); shelf(s, 111, 120.9, 4.5);
  const e = m.face("E", 120.4);
  for (const y of [10.5, 5.7]) { e.glaze(-266.4, -257.9, y, y + 2.2, { ...tint, panes: 8, out: 0.1 }); e.glaze(-275.4, -267.1, y, y + 2.2, { ...tint, panes: 8, out: y > 9 ? 0.1 : 0 }); }
  e.glaze(-278.8, -276.9, 4, 13.4, { ...tint, panes: 2, bars: [6, 8, 10, 12], out: 0.1 }); e.glaze(-266.4, -257.9, 1.8, 3.3, { ...tint, panes: 6 }); e.door(-277.9, e.base(-277.9), 1.9, { glass: 0, col: GREY }); e.door(-274.9, e.base(-274.9), 0.95, { glass: 0, col: CREAM }); e.row([-271.9], 1.9, [1], 1.1, tint); shelf(e, -266.8, -257, 4.5);
  m.face("E", 124).glaze(-285.1, -283.3, 5.2, 13.4, { ...tint, panes: 2, bars: [7.2, 9.2, 11.2] });
  m.doors("w154056255", (f, at, y, { width, at: [x] }) => { if (x < 90) portal(f, at, y, width, { h: 2.3, over: 0.4, deep: 0, frame: CREAM }); else f.door(at, y, width, { col: CREAM, glass: 0, h: 2.3 }); });
  // Plant and solar panels on the roof
  m.box(b.panel, ERC.loft, R - 0.4, 17.2, IVORY, { roof: STONE, coping: STONE });
  for (const [a, z0, c, z1] of [[100.6, -284.2, 110.6, -276.4], [101, -275.2, 113, -265.8]] as const) for (let i = 0; i < 4; i++) { const z = z0 + (z1 - z0) * i / 4, d = (z1 - z0) / 4 - 0.35; b.glass.quad(m.p(a, R + 0.35, z + d), m.p(c, R + 0.35, z + d), m.p(c, R + 0.75, z), m.p(a, R + 0.75, z), NAVY, 1, 1); b.trim.quad(m.p(c, R, z), m.p(a, R, z), m.p(a, R + 0.75, z), m.p(c, R + 0.75, z), STEEL); }
  for (const [x, z, r] of [[104, -289, 0.5], [107, -289.4, 0.5], [111, -289, 0.7]]) m.plant([x - r, z - r, x + r, z + r], R - 0.2, R + 1.1);
}
