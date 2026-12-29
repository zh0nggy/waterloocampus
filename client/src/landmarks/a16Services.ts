import type { Vec2 } from "@wc/shared";
import { COM, CSB, GSC } from "../a16Plans";
import { DARK, STEEL, type Glazing } from "./a04Walls";
import { addPrism, color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { CREAM, GREY, mixed, North, SLATE, STONE } from "./a16Kit";

// Central Services with its stack, the Commissary and General Services round
// their shared yard (A16).

const BRICK = color(0x94573f), CLADDING = color(0x86817a), ASH = color(0xb3b2ac), UMBER = color(0x4c3a31), LEDGE = color(0x3d3935), CHIMNEY = color(0xb98962), YELLOW = color(0xd9a92e), ROOFING = color(0x6f6a66), PANES: Glazing = { frame: CREAM };
const deep = -1.6;
/** A dark overhead door with a row of lights. */
const gate = (f: Face, p: number, q: number, top: number, lights = true) => { const y = f.base((p + q) / 2, 0.5) - 0.02; f.shutter(p, q, y, top, UMBER); if (lights) f.glaze(p + 0.2, q - 0.2, y + (top - y) * 0.58, y + (top - y) * 0.7, { panes: 4, rim: 0, frame: UMBER, out: 0.03 }); };
/** A post under a roof, with a yellow foot. */
const post = (m: North, x: number, z: number, top: number) => { m.box(m.b.trim, [x - 0.12, z - 0.12, x + 0.12, z + 0.12], -0.6, top, UMBER, { roof: null }); m.box(m.b.trim, [x - 0.17, z - 0.17, x + 0.17, z + 0.17], -0.6, 1.1, YELLOW, { roof: YELLOW }); };
const cap = (m: North, ring: Vec2[], y: number, col = LEDGE, rise = 0.18) => m.solid(m.b.trim, ring, y - 0.12, y, col, { roof: null, coping: col, rise });

export function buildCentral(m: North): void {
  const { b } = m, W = b.brick, flat = { roof: ROOFING, coping: LEDGE, rise: 0.15 }, [sx, sz, ex, ez] = CSB.shed, lo = CSB.shedLow, hi = CSB.shedHigh;
  m.solid(W, CSB.low, deep, lo, BRICK, flat); m.box(W, CSB.tower, deep, 19.8, BRICK, flat); m.box(W, CSB.link, deep, lo, BRICK, flat);
  // The hall behind climbs to the tower under one slope
  m.box(W, CSB.shed, deep, lo, BRICK, { roof: null });
  b.roof.quad(m.p(sx, lo + 0.05, ez), m.p(ex, hi, ez), m.p(ex, hi, sz), m.p(sx, lo + 0.05, sz), GREY);
  W.tri(m.p(ex, lo, sz), m.p(sx, lo, sz), m.p(ex, hi, sz), BRICK); W.tri(m.p(sx, lo, ez), m.p(ex, lo, ez), m.p(ex, hi, ez), BRICK);
  for (let z = sz + 1.6; z < ez; z += 1.6) b.trim.quad(m.p(sx, lo + 0.08, z + 0.05), m.p(ex, hi + 0.03, z + 0.05), m.p(ex, hi + 0.03, z - 0.05), m.p(sx, lo + 0.08, z - 0.05), CLADDING);
  // Its south wall is rendered pale up to the tower
  const s = m.face("S", ez); s.rect(b.panel, 135.25, 163, deep, lo, CREAM, 0.03); s.rect(b.panel, 156, 163, lo, 19.75, CREAM, 0.03); b.panel.tri(m.p(sx, lo, ez + 0.03), m.p(ex, lo, ez + 0.03), m.p(ex, hi, ez + 0.03), CREAM);
  // Solid stair from the walk up to the high door, with a landing and rails on its open sides
  s.door(147.2, 4.2, 1.1, { col: UMBER, glass: 0, h: 2.4 });
  { const wide = 1.5, up = 4.18, foot = s.base(139.6, 0.7), n = Math.round((up - foot) / 0.18), tread = (146.2 - 139.8) / n, at = (i: number): [number, number] => [146.2 - i * tread, up - (up - foot) * i / n];
    s.box(b.panel, 146.2, 148.4, deep, up, wide, ASH); for (let i = 1; i < n; i++) { const [x, y] = at(i); s.box(b.panel, x, x + tread + 0.01, deep, y, wide, ASH); s.box(b.trim, x - 0.03, x + tread, y - 0.05, y + 0.02, wide + 0.03, STONE); }
    s.box(b.trim, 146.15, 148.45, up - 0.1, up + 0.02, wide + 0.05, STONE);
    const z = ez + wide - 0.08, rail = (h: number) => m.tube([[139.9, foot + h, z], [146.2, up + h, z], [148.32, up + h, z]], 0.035, LEDGE, 6); for (const h of [0.35, 0.65, 1]) { rail(h); m.tube([[148.32, up + h, z], [148.32, up + h, ez + 0.05]], 0.035, LEDGE, 6); }
    for (let i = 0; i <= 5; i++) { const x = 139.9 + i * 1.26, y = foot + (up - foot) * (x - 139.9) / 6.3; m.post(x, z, y - 0.15, y + 1.02, 0.035, LEDGE, 6); } for (const x of [147.3, 148.32]) m.post(x, z, up - 0.1, up + 1.02, 0.035, LEDGE, 6); m.post(148.32, ez + 0.08, up - 0.1, up + 1.02, 0.035, LEDGE, 6);
    m.tube([[139.9, foot + 0.95, ez + 0.1], [146.2, up + 0.95, ez + 0.1]], 0.03, LEDGE, 6);
    m.solids.push([139.8, ez, 146.2, ez + wide, up], [146.2, ez, 148.4, ez + wide, up]); }
  const w = m.face("W", 135.2); w.row([-275.2, -266.8, -259.1, -251.9], 1.1, [1.2], 1.1, { frame: CREAM, glass: SLATE });
  m.face("N", CSB.tower[1]).rect(b.panel, 157.4, 162, 16.3, 19.2, SLATE, 0.04); m.face("E", CSB.tower[2]).rect(b.panel, -270.8, -252.6, 17, 19.4, CLADDING, 0.04); mixed(m.face("E", CSB.tower[2]), -257, -253.2, 3.3, 4.6, STONE, [[-257, -255.8], [-254.5, -253.3]]);
  for (const [x, z] of [[158, -266], [160.4, -267], [159, -258]]) m.post(x, z, 19.8, 21.4, 0.22, STEEL, 8);

  // The brick block below a grey crown, with six fans
  m.box(W, CSB.block, deep, 8.9, BRICK, { roof: null }); const [bx, bz, cx, cz] = CSB.block;
  m.box(b.panel, [bx - 0.15, bz - 0.15, cx + 0.15, cz + 0.15], 8.9, 15, CLADDING, { roof: ROOFING, coping: LEDGE, rise: 0.15, under: LEDGE });
  for (const [side, line, p, q] of [["N", bz, bx, cx], ["S", cz, bx, cx], ["E", cx, bz, cz], ["W", bx, bz, -271]] as const) { const f = m.face(side, line), n = Math.round((q - p - 1) / 3.3); mixed(f, p + 0.5, q - 0.5, 7.65, 8.7, STONE, side === "N" || side === "W" ? [[p + 0.6, q - 0.6]] : Array.from({ length: n }, (_, i): [number, number] => [p + 0.7 + i * 3.3, p + 2.3 + i * 3.3])); }
  m.face("N", bz).rect(b.panel, 173.8, 178.7, 1.4, 4.3, CLADDING, 0.05); gate(m.face("S", cz), 174.3, 177.6, 5.7);
  for (const z of [-280.6, -267.2]) { m.box(b.trim, [168.8, z - 3.5, 184.8, z + 3.5], 15, 15.5, STEEL, { roof: STEEL }); for (const x of [171.6, 176.8, 182]) { m.post(x, z, 15.4, 16.2, 2.1, GREY, 14); m.post(x, z, 16.18, 16.24, 1.8, DARK, 14); for (const [u, v] of [[1.7, 0.18], [0.18, 1.7]]) m.box(b.trim, [x - u, z - v, x + u, z + v], 16.22, 16.3, STEEL, { roof: STEEL }); m.post(x, z, 16.2, 16.42, 0.4, STEEL, 8); } }
  for (const [a, c, d, e] of [[168, -286, 186, -285.9], [168, -260.4, 186, -260.3], [185.9, -286, 186, -260.3]]) { for (const y of [15.5, 16]) m.box(b.trim, [a, c, d, e], y, y + 0.08, STEEL, { roof: STEEL, under: STEEL }); const long = Math.max(d - a, e - c), n = Math.ceil(long / 3); for (let i = 0; i <= n; i++) m.post(d - a > 1 ? a + (d - a) * i / n : (a + d) / 2, d - a > 1 ? (c + e) / 2 : c + (e - c) * i / n, 14.9, 16.08, 0.05, STEEL, 6); }
  m.box(b.trim, [163, -252.8, 170.4, -249.4], 12.2, 15.2, UMBER, { roof: LEDGE, under: UMBER, skip: "W" }); for (const x of [164.6, 166.8, 169]) m.box(b.trim, [x - 0.1, -252.95, x + 0.1, -249.25], 12.1, 15.3, STEEL, { roof: STEEL });

  // The stack, wider at its foot
  const [tx, tz] = CSB.stack, at = m.at(tx, tz), step = (y0: number, y1: number, r0: number, r1: number, col = CHIMNEY) => addPrism(m.b.panel, ...at, m.floor + y0, m.floor + y1, r0, r1, 18, col);
  step(deep, 0.35, 3.4, 3.4, ASH); step(0.3, 32, 3.05, 2.5); step(31.9, CSB.stackTop, 2.5, 1.95); step(CSB.stackTop - 0.1, CSB.stackTop + 0.35, 2.1, 2.1, LEDGE);

  // Shelter along the yard, open to the east. The inner face of its back wall lies in line with the brick block
  const [hx, hz, gx, gz] = CSB.shelter, wx = hx - 0.35; m.box(b.trim, [wx, hz, gx + 0.3, gz], 3.75, 4.2, STONE, { roof: ROOFING, coping: LEDGE, rise: 0.1, under: STONE }); m.box(W, [wx, hz, hx + 9.3, hz + 0.35], deep, 3.8, BRICK, { roof: null }); m.box(W, [wx, hz + 0.35, hx, CSB.block[1]], deep, 3.8, BRICK, { roof: null }); m.solids.push([wx, hz, hx + 9.3, hz + 0.35, 3.8], [wx, hz, hx, CSB.block[1], 3.8]); m.box(W, [hx, gz - 0.35, gx, gz], deep, 3.8, BRICK, { roof: null });
  for (const z of [-286.4, -279.9, -273.3, -266.8, -260.3]) post(m, 194.73, z, 3.8);
  m.face("E", CSB.block[2]).rect(b.panel, -270.8, -268.4, 0.5, 2.6, CLADDING, 0.04); m.doors("w43250641", (f, at, y, { width }) => f.door(at, y, width, { col: UMBER, glass: 0, h: 2.3 }));
  // Transformers behind the plant, joined by a rack of pipes
  for (let i = 0; i < 3; i++) for (const z of [-285.95, -282.25]) { const x = 137 + i * 3.7, w = i ? x - 1.4 : 135.32; m.box(b.panel, [w, z - 1.35, x + 1.4, z + 1.35], -0.3, 2, SLATE, { roof: null }); m.box(b.panel, [w, z - 1.35, x + 1.4, z + 1.35], 2, 3.3, STONE, { roof: STONE }); m.box(b.trim, [w - 0.06, z - 1.42, x + 1.45, z + 1.42], 3.3, 3.7, CREAM, { roof: GREY }); m.solids.push([w, z - 1.35, x + 1.4, z + 1.35, 3.7]); }
  // The wall round them leaves a way in beside the plant
  for (const r of [[135.2, -288.8, 135.55, -277.9], [147.05, -288.8, 147.4, -279.6], [135.55, -288.8, 147.05, -288.45]] as [number, number, number, number][]) { m.box(W, r, deep, 2.9, BRICK, { roof: CREAM }); m.solids.push([...r, 2.9]); }
  // The rack stands on pairs of posts and runs from a box on the enclosure to one on the wall of the plant
  for (const [i, u] of [0, 0.45, 0.9].entries()) m.tube([[147.3, 2.95, -283.9 + u], [155.2 - u, 2.95, -283.9 + u], [155.2 - u, 2.95, -277.8]], 0.14, [UMBER, STEEL, UMBER][i], 8);
  for (const x of [149.4, 152]) { for (const z of [-284.3, -282.6]) m.post(x, z, -0.5, 3.12, 0.08, STEEL, 6); m.box(b.trim, [x - 0.09, -284.45, x + 0.09, -282.45], 2.66, 2.82, STEEL, { roof: STEEL, under: STEEL }); }
  for (const z of [-284.3, -280.4]) { for (const x of [153.9, 155.6]) m.post(x, z, -0.5, 3.12, 0.08, STEEL, 6); m.box(b.trim, [153.75, z - 0.09, 155.75, z + 0.09], 2.66, 2.82, STEEL, { roof: STEEL, under: STEEL }); }
  m.box(b.panel, [146.95, -284.4, 147.75, -282.5], 2.55, 3.35, CLADDING, { roof: CLADDING, under: CLADDING }); m.box(b.panel, [153.8, -278.5, 155.7, -277.85], 2.55, 3.35, CLADDING, { roof: CLADDING, under: CLADDING });
}

export function buildCommissary(m: North): void {
  const { b } = m, W = b.brick, T = COM.top;
  m.solid(W, COM.body, deep, T, BRICK, { roof: ROOFING, coping: LEDGE, rise: 0.15 });
  for (const c of COM.canopies) { m.box(b.trim, c, 3.65, T, LEDGE, { roof: ROOFING, under: STONE }); cap(m, [[c[0], c[3]], [c[2], c[3]], [c[2], c[1]], [c[0], c[1]]], T); }
  m.box(W, COM.loft, T - 0.1, 5.2, BRICK, { roof: ROOFING, coping: LEDGE, rise: 0.12 });
  // Pale walls round the yard
  const s = m.face("S", -259.2), w = m.face("W", 217), h = m.face("W", 240.4); s.rect(b.panel, 217, 240.4, deep, T - 0.1, ASH, 0.03); w.rect(b.panel, -274.6, -259.2, deep, T - 0.1, ASH, 0.03); h.rect(b.panel, -259.2, -252, deep, T - 0.1, ASH, 0.03);
  s.glaze(217.8, 222.4, 0.6, 2.5, { ...PANES, panes: 6, bars: [1.1] }); s.row([226.3], 1.7, [0.5], 1.9, { ...PANES, panes: 2, bars: [1.4] }); s.row([230.7, 232.7], 1, [0.9], 1.2, PANES); gate(w, -270.1, -266.6, 2.8, false); s.shutter(236.2, 239.3, 0.97, 3, UMBER); h.shutter(-257.1, -254.8, 0.97, 3, UMBER); h.door(-258.3, 0.97, 1, { col: UMBER, glass: 0 });
  // Raised loading dock behind a rail
  { const [a, q, c, d] = COM.dock; m.box(b.panel, COM.dock, deep, 0.95, ASH, { roof: ASH }); for (const [x, z] of [[a + 0.12, d - 0.12], [a + 0.12, q + 0.3], [c - 0.12, d - 0.12]]) m.box(b.trim, [x - 0.09, z - 0.09, x + 0.09, z + 0.09], 0.9, 3.7, UMBER, { roof: null }); for (const y of [1.45, 1.95]) { m.tube([[a + 0.1, y, q + 0.2], [a + 0.1, y, d - 0.1]], 0.03, UMBER, 5); m.tube([[a + 0.1, y, d - 0.1], [c - 0.1, y, d - 0.1]], 0.03, UMBER, 5); } }
  { const [a, , c, d] = COM.canopies[0]; for (const [x, z] of [[a + 0.15, d - 0.15], [a + 0.15, -267.4], [212, d - 0.15]]) post(m, x, z, 3.7); m.box(b.panel, [212.2, -266.4, c, -259.4], deep, 1.95, ASH, { roof: ASH, skip: "E" }); }
  const n = m.face("N", -292.1);
  n.row([249, 244.6, 240.8], 2.7, [1.35], 1.15, { ...PANES, panes: 3 }); n.row([253.2, 252.2, 251.2], 0.5, [0.3], 2.3, PANES); n.row([237.2], 1.6, [1.35], 1.1, { ...PANES, panes: 2 }); n.box(b.panel, 235.6, 236.8, 0.9, 2, 0.5, GREY); gate(m.face("N", -282.9), 212.6, 216.6, 3.3, false); m.face("N", -282.9).door(218.2, m.face("N", -282.9).base(218.2), 1, { col: UMBER, glass: 0 }); m.box(W, COM.fin, deep, 3.7, BRICK, { roof: null });
  { const f = m.face("N", -282.9); f.row([232.4, 224.2, 222.8], 0.95, [2.3], 1, { ...PANES, panes: 1 }); }
  // A pale crown over the glazed corner
  n.box(b.panel, 253.8, 265.1, 2.6, T + 0.1, 0.3, CREAM); m.face("E", 264.9).box(b.panel, -292.3, -286.2, 2.6, T + 0.1, 0.3, CREAM);
  { const f = m.face("N", -289); f.glaze(262.6, 264.7, 0.2, 2.5, { ...PANES, panes: 2, bars: [0.8] }); m.box(b.trim, [262.3, -292.1, 264.9, -289], -0.4, 0.06, STONE, { roof: STONE }); m.face("E", 262.3).glaze(-291.9, -289.2, 0.2, 2.5, { ...PANES, panes: 2 }); m.box(b.panel, [264.6, -292.1, 264.9, -291.8], deep, 2.7, CREAM, { roof: null });
    // The corner is a glass porch: both outer sides are closed round the door
    m.face("N", -292.1).glaze(262.35, 264.6, 0.12, 2.62, { ...PANES, panes: 2, bars: [0.8] }); const g = m.face("E", 264.9); g.glaze(-291.75, -291.42, 0.12, 2.62, PANES); g.glaze(-289.38, -289.02, 0.12, 2.62, PANES); g.rect(b.panel, -291.8, -289, 2.36, 2.7, CREAM, 0.05);
    m.solids.push([262.3, -292.1, 264.9, -289, 2.7]); }
  const e = m.face("E", 264.9); e.row([-253.4, -256.7, -260.6, -264.5, -277.3, -280.5, -284.1], 2.7, [1.2], 1.3, { ...PANES, panes: 3 }); e.rect(b.trim, -273.4, -267.4, 0.3, 2.5, UMBER, 0.04); e.row([-270.9, -268.9], 1.7, [1.2], 1.2, { ...PANES, panes: 2, out: 0.02 }); e.row([-287.9, -286.9], 0.5, [0.3], 2.2, PANES);
  const o = m.face("S", -252); gate(o, 243.6, 246.6, 3.1); o.row([253.3], 2.3, [2.6], 0.9, { ...PANES, glass: STONE }); o.row([258.5], 2.9, [1.3], 1.6, { ...PANES, panes: 4 });
  m.tube([[253.4, T - 0.1, -253.6], [253.4, 5.5, -253.6], [251.6, 5.5, -248.8], [251, 5.5, -244.9]], 0.32, UMBER, 8); for (const [u, v] of [[256, -255], [258, -262], [259, -272], [252, -266], [244, -271], [230, -268], [224, -271], [256, -283], [243, -287]]) m.post(u, v, T - 0.1, T + 0.5, 0.35, LEDGE, 8);
  m.doors("w43250642", (f, at, y, { width }) => width > 1.2 ? f.door(at, y, width, { col: CREAM, h: 2.3 }) : f.door(at, y, width, { col: UMBER, glass: 0, h: 2.2 }));
}

export function buildGeneral(m: North): void {
  const { b } = m, W = b.brick, flat = { roof: ROOFING, coping: LEDGE, rise: 0.15 }, [ox, oz, px, pz] = GSC.offices, [sz, tx, tz] = [-245.1, 266.3, -198.1];
  m.solid(W, GSC.west, deep, 5, BRICK, flat);
  m.box(W, GSC.offices, deep, 6.95, BRICK, { roof: null }); m.box(b.panel, [ox - 0.35, oz - 0.35, px + 0.3, pz + 0.35], 6.95, 8.4, CLADDING, { roof: ROOFING, coping: LEDGE, rise: 0.12, under: LEDGE });
  m.solid(W, GSC.stores, deep, 7.8, BRICK, flat); m.face("E", tx).box(b.panel, sz - 0.2, tz + 0.2, 6.6, 7.95, 0.4, CLADDING); m.face("S", tz).box(b.panel, 255.6, tx + 0.4, 6.6, 7.95, 0.4, CLADDING);
  m.box(b.panel, GSC.lift, deep, 9.6, CREAM, { roof: STONE, coping: LEDGE, rise: 0.12 }); m.box(b.panel, GSC.foot, deep, 3.6, CREAM, { roof: STONE }); m.face("S", -193.3).box(b.panel, 226.9, 232.6, 3.15, 3.55, 0.9, CREAM); m.face("E", 231.8).box(b.panel, -198.1, -193.2, 3.15, 3.55, 0.8, CREAM);
  m.face("E", 226.8).glaze(-197.9, -195.3, 3.8, 6.8, { ...PANES, panes: 3, bars: [5.3] });

  // Street side
  const s = m.face("S", -188.9); s.row([183], 1.6, [2.5], 0.95, { ...PANES, panes: 2 }); s.rect(b.panel, 174.6, 175.8, 1, 1.9, STONE, 0.04);
  { const f = m.face("S", -190.2); f.glaze(189.2, 196.2, 0.8, 3.5, { ...PANES, panes: 7, bars: [2.1] }); }
  for (const [p, q] of [[176.7, 182], [198.6, 203.2]]) { m.box(b.panel, [p, -190.2, q, -185.6], 3.05, 4.35, CREAM, { roof: ROOFING, under: STONE }); m.box(b.trim, [p - 0.03, -190.2, q + 0.03, -185.57], 3.3, 3.42, LEDGE, { roof: null }); } s.rect(b.panel, 198.8, 200.1, deep, 3.1, CREAM, 0.05);
  const o = m.face("S", pz); mixed(o, ox + 0.1, px - 0.1, 5.35, 6.9, STONE, [[212, 214], [215.4, 217.6], [219.4, 221.2], [222.6, 224.2], [225, 226.4]], PANES); o.row([213, 216.3, 219.6, 223], 2.3, [1.35], 1.45, { ...PANES, panes: 3 }); o.row([225.7], 1.3, [1.35], 1.45, { ...PANES, panes: 2 });
  for (const [side, line, p, q] of [["W", ox, oz, pz], ["N", oz, ox, px], ["E", px, oz, -198.4]] as const) { const f = m.face(side, line); mixed(f, p + 0.2, q - 0.2, 5.35, 6.9, STONE, Array.from({ length: Math.floor((q - p) / 2.3) }, (_, i): [number, number] => [p + 0.5 + i * 2.3, p + 1.7 + i * 2.3]), PANES); }
  const t = m.face("S", tz); m.face("S", -199.2).row([232.8, 235.9, 239.3, 242.7, 245.5], 1.5, [1, 4.8], 1.55, { ...PANES, panes: 2 }); t.row([251.8], 2.9, [1.3], 1.5, { ...PANES, panes: 4 }); mixed(t, 256, 266, 5.3, 6.5, STONE, [[256.4, 258.4], [260, 262.4], [263.6, 265.6]], PANES); mixed(t, 257, 265.4, 1.8, 2.6, STONE, [[257.4, 260], [262, 264.4]], PANES);
  { const f = m.face("S", -199.2); f.rect(b.panel, 247, 249.5, 3.5, 5.7, STONE, 0.03); f.box(b.panel, 246.8, 249.7, 2.7, 2.95, 1.1, CREAM); }
  const e = m.face("E", tx); mixed(e, sz + 0.4, tz - 0.4, 5.35, 6.5, STONE, Array.from({ length: 10 }, (_, i): [number, number] => [sz + 0.9 + i * 4.65, sz + 4 + i * 4.65]), PANES);
  m.box(b.trim, [267, -214.9, 267.4, -212.6], 0.55, 0.65, YELLOW, { roof: YELLOW }); for (const z of [-214.7, -212.8]) m.box(b.trim, [267.05, z - 0.05, 267.35, z + 0.05], -0.4, 0.56, YELLOW, { roof: null });
  // Back walls and the yard, with a deep roof along its south side
  const w = m.face("W", 151); w.row([-239.3, -234.4, -230.3, -220.7, -212.5, -205.2, -194.6], 2.4, [2.8], 1.05, { ...PANES, frame: UMBER, panes: 3 });
  const n = m.face("N", -245.3); gate(n, 175.4, 178.6, 3.4); const u = m.face("N", sz); gate(u, 257.3, 261.4, 3.6); gate(u, 235.9, 238.9, 4); u.door(264.2, u.base(264.2), 1.1, { col: UMBER, glass: 0 }); u.rect(b.panel, 245.2, 247.2, 5, 6.8, SLATE, 0.04);
  const y = m.face("N", -214); y.rect(b.panel, 179.4, 226.8, deep, 4.8, ASH, 0.03); for (const [p, q, top] of [[184, 188.4, 3.7], [192.7, 196.2, 3.7], [198.7, 201.3, 3], [206, 208.5, 3], [209.6, 211.2, 3]]) gate(y, p, q, top); y.row([203.2, 215], 2.2, [1.5], 1.1, { ...PANES, panes: 2 });
  const g = m.face("E", 179.4); g.rect(b.panel, -245.3, -214, deep, 4.75, CREAM, 0.03); for (let i = 0; i < 7; i++) gate(g, -245 + i * 4.4, -245 + i * 4.4 + 3.9, 4);
  const k = m.face("W", 226.8); k.rect(b.panel, -245.1, -214.2, deep, 7.7, ASH, 0.03); gate(k, -243.6, -240.4, 3.4); gate(k, -234.4, -231.4, 3.4, false); gate(k, -230.4, -227.4, 3.4, false); k.row([-238.8], 1.8, [1.7], 1, { ...PANES, panes: 2 });
  { const c = GSC.canopy; m.box(b.trim, c, 4.45, 5.05, LEDGE, { roof: ROOFING, under: STONE }); for (const x of [180.2, 197, 212.3]) post(m, x, -216.4, 4.5); const [a, q, d, r] = GSC.dock; m.box(b.trim, [a, q, d, r], 3.9, 4.25, STONE, { roof: STONE, under: STONE }); post(m, 223.6, -224.4, 4); post(m, 223.6, -217.1, 4.4); }
  for (const [x, z, h] of [[162, -240, 0.5], [172, -232, 0.5], [160, -215, 0.5], [190, -205, 0.5], [204, -200, 0.5]]) m.post(x, z, 4.9, 5 + h, 0.4, LEDGE, 8); m.plant([217, -207, 219.6, -204], 8.3, 9.1); m.plant([233, -238, 237, -234.6], 7.7, 8.5);
  m.doors("w350394201", (f, at, h, { width }) => width > 1.1 ? f.door(at, h, width, { col: CREAM, h: 2.3 }) : f.door(at, h, width, { col: UMBER, glass: width > 1 ? 0.8 : 0, h: 2.2 }));
}
