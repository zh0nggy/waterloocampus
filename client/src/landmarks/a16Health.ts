import type { Vec2 } from "@wc/shared";
import { plotPoint } from "../a04Site";
import { AHS, BMH, BMH_FRAME, LHI } from "../a16Plans";
import { DARK, GLASS, STEEL, type Glazing } from "./a04Walls";
import { addPrism, color } from "./a05Shell";
import { SKY, type Face } from "./a14Kit";
import { edge, GREY, North, portal, ribbon, SLATE, span, STONE } from "./a16Kit";

// Matthews Hall, the Hallman Institute and the Applied Health Sciences
// expansion (A16).

const BRICK = color(0xa4533c), DEEP = color(0x8d4733), PALE = color(0xddd8cc), ROOFING = color(0x716962), NAVY = color(0x2d4257), BASE = color(0x3b3e44), BLACK = color(0x2b2c31), TAN = color(0xb39a6c), deep = -1.6, low = -4;
const flat = { roof: ROOFING, coping: PALE, rise: 0.2 }, dark = { roof: ROOFING, coping: DARK, rise: 0.2 };
const clear: Glazing = { glass: SKY, frame: PALE };

/** Large ground floor windows set back between piers, over a sloping dark sill. */
function arcade(f: Face, len: number, bays: [number, number][], top: number, inset: number): void {
  const { b } = f.m; let from = 0;
  for (const [p, q] of [...bays, [len, len] as [number, number]]) { if (p > from) f.box(b.brick, from, p, deep, top + 0.02, 0, BRICK, -inset - 0.1); from = q; }
  for (const [p, q] of bays) {
    f.glaze(p, q, 1, top - 0.08, { panes: Math.round((q - p) / 1.2), frame: DARK, glass: SKY, rim: 0, out: -inset + 0.05 });
    b.trim.quad(f.p(p, -0.2, -0.05), f.p(q, -0.2, -0.05), f.p(q, 1.05, -inset + 0.12), f.p(p, 1.05, -inset + 0.12), BASE);
  }
  f.rect(b.trim, 0, len, top - 0.06, top + 0.12, PALE, 0.04);
}

export function buildMatthews(m: North): void {
  const { b } = m, W = b.brick, q = new North(b, m.group, m.terrain, m.floor, BMH_FRAME), [, , nx, nz] = BMH.north, [ex, ez, ey, ew] = BMH.east, T = 11.2, L = 3.45, inset = 1.1, at = (u: number, v: number): Vec2 => plotPoint(BMH_FRAME, u, v);
  // Two diagonal wings: offices on long bands of windows above a recessed ground floor
  q.box(W, [0, 0, nx, nz], L, T, BRICK, { ...flat, under: DEEP }); q.box(W, [inset, inset, nx, nz], deep, L + 0.05, BRICK, { roof: null });
  q.box(W, [ex, ez, ey, ew], L, T, BRICK, { ...flat, under: DEEP }); q.box(W, [ex, ez, ey - inset, ew - inset], deep, L + 0.05, BRICK, { roof: null });
  q.solid(W, BMH.joint, deep, T, BRICK, flat); q.solid(W, BMH.hall, deep, T, BRICK, { roof: null }); q.solid(b.panel, BMH.hall, T, 13, PALE, { roof: ROOFING, coping: PALE });
  arcade(edge(m, at(nx, 0), at(0, 0)), nx, [[0.5, 5.8], [6.3, 11.9], [12.5, 18.2], [18.7, 23]], L, inset); arcade(edge(m, at(0, 0), at(0, nz)), nz, [[1, 5.4], [5.9, 11.2], [11.7, 17]], L, inset);
  arcade(edge(m, at(ey, ew), at(ey, ez)), ew - ez, [[2, 6.6], [7.1, 12.6], [13.1, 19], [19.5, 24.8]], L, inset); arcade(edge(m, at(ex, ew), at(ey, ew)), ey - ex, [[3.8, 8.7], [9.2, 14.9], [15.4, 19.6]], L, inset);
  for (const [f, p, r] of [[q.face("N", 0), 0.1, 24.2], [q.face("W", 0), 0.1, 17.7], [q.face("E", ey), 16.5, 41.5], [q.face("S", ew), 24.4, 41.5]] as const) for (const y of [4.6, 8.4]) ribbon(f, p, r, y, y + 1.45, 1.25, { glass: SKY });
  // Low roof between the glass slope and the Hallman Institute
  m.solid(W, [[30.6, -335.8], [34, -339.6], [36.2, -338.2], [33, -334]], deep, 7.4, BRICK, flat);
  // Service entrance in the corner between them
  { const f = edge(m, at(39.3, 10.1), at(29.8, 0.3)), y = f.base(7); for (const [p, r] of [[0.7, 3.5], [10.2, 13]] as const) { f.rect(b.trim, p, r, 3.6, 11, BASE, 0.03); for (let v = 3.75; v < 11; v += 0.34) f.box(b.trim, p, r, v, v + 0.12, 0.12, DARK); f.door((p + r) / 2, y, 2.4, { col: DARK, glass: 0, h: 2.9 }); } f.shutter(3.9, 9.8, y, 2.95, BASE); f.box(b.brick, 0, 13.6, 3.25, 3.55, 0.2, BRICK); }
  // Stair towers with a slot of glass down one corner
  q.solid(W, BMH.towerNorth, deep, 13.2, BRICK, flat); q.solid(W, BMH.towerSouth, deep, 13.2, BRICK, flat); q.box(W, BMH.neck, deep, 10.6, BRICK, flat);
  for (const [p, r] of [[[-4.1, 18.9], [-1.9, 20.8]], [[22.4, 45.5], [24.3, 45.5]]] as [Vec2, Vec2][]) { const f = edge(m, at(...p), at(...r)); f.glaze(0.15, span(p, r) - 0.15, 0.5, 13, { panes: 2, frame: DARK, glass: SKY, bars: [2.4, 4.4, 6.4, 8.4, 10.6] }); }
  { const f = edge(m, at(24.3, 45.5), at(23.7, 43.6)); f.door(1.1, f.base(1.1), 1.1, { col: TAN, glass: 0 }); }
  { const f = q.face("W", -4.1); f.rect(b.panel, 20.85, 25.3, deep, 10.4, PALE, 0.03); f.glaze(21, 25.1, 4.6, 5.9, { panes: 4, glass: SKY }); f.glaze(21, 25.1, 1, 3.3, { panes: 4, glass: SKY }); }
  // Two storeys towards the inner court, under a sloping glass roof along the wings
  const [low3, top3] = BMH.slope, R = 7.4; m.solid(W, BMH.west, deep, R, BRICK, flat);
  for (let i = 0; i < 2; i++) { const p = low3[i], r = low3[i + 1], s = top3[i + 1], t = top3[i], n = Math.round(span(p, r) / 1.4), mix = (a: Vec2, c: Vec2, k: number): Vec2 => [a[0] + (c[0] - a[0]) * k, a[1] + (c[1] - a[1]) * k];
    b.glass.quad(m.p(r[0], R + 0.05, r[1]), m.p(s[0], 13.1, s[1]), m.p(t[0], 13.1, t[1]), m.p(p[0], R + 0.05, p[1]), SKY, 1, 1);
    for (let k = 0; k <= n; k++) { const u = mix(p, r, k / n), v = mix(t, s, k / n); m.tube([[u[0], R + 0.1, u[1]], [v[0], 13.15, v[1]]], 0.05, STEEL, 4); }
    for (const k of [0.33, 0.66]) { const u = mix(p, t, k), v = mix(r, s, k); m.tube([[u[0], R + 5.7 * k + 0.1, u[1]], [v[0], R + 5.7 * k + 0.1, v[1]]], 0.04, STEEL, 4); }
    // Brick wall behind the top of the slope
    const f = edge(m, s, t), len = span(s, t); f.box(W, 0, len, T - 0.1, 13.2, 0.25, BRICK); f.box(b.trim, 0, len, 13.2, 13.4, 0.35, DARK, -0.1); }
  for (const [foot, head, side] of [[low3[0], top3[0], 1], [low3[2], top3[2], -1]] as const) { const p = m.p(foot[0], R, foot[1]), r = m.p(head[0], R, head[1]), s = m.p(head[0], 13.1, head[1]); if (side > 0) b.panel.tri(r, p, s, PALE); else b.panel.tri(p, r, s, PALE); }
  for (const [p, r] of [[[30.2, -337], [27, -334.2]], [[27, -334.2], [16.2, -322.6]]] as [Vec2, Vec2][]) { const f = edge(m, p, r), len = span(p, r); ribbon(f, 0.2, len - 0.2, 5, 6.35, 1.3, { glass: SKY }); ribbon(f, 0.2, len - 0.2, 1, 2.95, 1.3, { glass: SKY });
    b.roof.quad(f.p(0.1, 3, 1.5), f.p(len - 0.1, 3, 1.5), f.p(len - 0.1, 4.85, 0.04), f.p(0.1, 4.85, 0.04), BASE); b.trim.quad(f.p(len - 0.1, 2.98, 1.5), f.p(0.1, 2.98, 1.5), f.p(0.1, 4.8, 0.04), f.p(len - 0.1, 4.8, 0.04), SLATE); for (let x = 0.1; x < len; x += 1.4) b.trim.quad(f.p(x, 3.03, 1.52), f.p(x + 0.06, 3.03, 1.52), f.p(x + 0.06, 4.9, 0.05), f.p(x, 4.9, 0.05), DARK); }
  { const p: Vec2 = [8, -330.4], r: Vec2 = [-9.8, -312.1], f = edge(m, p, r), len = span(p, r); ribbon(f, 0.2, len - 0.2, 5, 6.35, 1.3, { glass: SKY }); ribbon(f, 7.2, len - 0.3, 1, 3, 1.3, { glass: SKY }); f.rect(W, 0.3, 6.8, deep, 3.6, DEEP, 0.02); for (const x of [0.3, 2.4, 4.5, 6.6, 13, 19]) f.box(W, x - 0.15, x + 0.15, deep, 3.7, 0.5, BRICK); f.box(W, 0, 7, 3.6, 4, 0.5, BRICK); }
  { const f = edge(m, [-14, -307.2], [-15.6, -304.4]); f.rect(b.panel, 0, 3.2, deep, 6.8, PALE, 0.03); const g = edge(m, [-10.2, -307.4], [-14, -307.2]); g.rect(b.panel, 0, 3.8, deep, 3.4, PALE, 0.03); g.glaze(0.4, 2.6, 0.9, 3.2, { panes: 2, glass: SKY }); }
  // Clerestory over the rooms to the south
  m.solid(W, BMH.south, low, 3.4, BRICK, flat); m.box(W, BMH.step, low, 5.4, BRICK, flat); m.solid(W, BMH.southWest, low, 4.4, BRICK, flat);
  { const f = edge(m, [-9.4, -294.2], [27.2, -294.8]); for (let x = 0.4; x < 35.6; x += 1.83) f.glaze(x, x + 1.3, 5, 6.3, { panes: 1, frame: DARK, glass: SKY }); }
  // Rendered wall beside the south court, with a row of windows above
  m.box(b.panel, [27.2, -302.2, 28.5, -294.7], deep, 4.3, PALE, { roof: PALE }); { const f = edge(m, [27.2, -294.8], [27.4, -303.2]); for (const x of [0.7, 3.3, 5.9]) f.glaze(x, x + 1.7, 4.9, 6.4, { panes: 1, frame: DARK, glass: SKY }); }
  { const f = edge(m, [8, -288.4], [29.6, -289.2]); for (const x of [2.7, 5.8, 8.9, 11.9, 14.9, 18.4]) f.glaze(x, x + 2.6, 0.85, 3.1, { panes: 3, ...clear, bars: [2.3] }); }
  { const f = m.face("E", 7.9); f.box(b.trim, -285.6, -282.4, 2.75, 2.92, 1.2, PALE); } edge(m, [29.6, -289.2], [29.6, -294.8]).glaze(0.6, 2.4, 0.7, 3, { panes: 2, ...clear, bars: [2.2] });
  { const f = m.face("S", -282.1); for (const c of [1.5, 6.9]) f.glaze(c - 0.4, c + 0.4, 0.9, 2.9, clear); }
  { const f = edge(m, [-21, -271.8], [-3.6, -272.2]); f.glaze(0.3, 2.7, 1, 3.6, { panes: 2, ...clear, bars: [2.4] }); f.glaze(9.8, 16.8, 1, 3.6, { panes: 6, ...clear, bars: [2.4] }); f.glaze(0.2, 2.9, -2.2, -0.3, { panes: 2, ...clear }); for (const x of [4.6, 7.6]) f.glaze(x, x + 1.9, -1, -0.4, clear); }
  { const f = edge(m, [-21.4, -287], [-21, -271.8]); for (const [p, r, n] of [[4.4, 6.4, 2], [6.7, 8.4, 2], [10.4, 12.6, 3]] as const) f.glaze(p, r, 1, 3.2, { panes: n, ...clear, bars: [2.2] }); f.rect(b.panel, 13.1, 14.8, -0.1, 3.2, PALE, 0.03); }
  edge(m, [-19.2, -304.8], [-19, -296.8]).glaze(5, 6.5, 0.9, 3.1, { panes: 2, ...clear });
  // Glazed way in from the south court, two storeys high in a pale frame
  { const p: Vec2 = [29.6, -303.2], r: Vec2 = [36, -303.4], f = edge(m, p, r), len = span(p, r); f.rect(b.panel, 0, len, deep, 7.35, TAN, 0.03); f.glaze(0.25, len - 0.25, 4.7, 7, { panes: 4, glass: SKY, frame: TAN, out: 0.02 }); f.glaze(0.25, len - 0.25, 0.4, 3.6, { panes: 4, glass: SKY, frame: TAN, out: 0.02 }); f.box(b.trim, 0, len, 7.35, 7.6, 0.2, TAN); }
  addPrism(b.panel, ...m.at(...BMH.vent), m.floor + R, m.floor + 10.2, 1.15, 2.1, 14, STONE); for (const [x, z, h] of [[26, -311, 0.7], [23, -315, 0.7], [4, -300, 0.6], [16, -304, 0.6]]) m.plant([x - 0.9, z - 0.6, x + 0.9, z + 0.6], R, R + h);
  m.doors("w43250643", (f, x, y, { width, face }) => { if (face === "E") f.door(x, y, width, { col: PALE, glass: 0.9 }); else portal(f, x, y, width, { h: 2.4, over: 0.5, deep: 0.3, frame: TAN }); });
}

/** A finished roof over an entrance: a dark fascia round a pale soffit, a coping, brackets on the wall and, where it is deep, a post at each outer corner. */
function canopy(f: Face, a: number, c: number, y: number, front: number, col: typeof STEEL, posts = false): void {
  const { b } = f.m;
  f.box(b.trim, a, c, y, y + 0.42, front, col); f.box(b.trim, a - 0.06, c + 0.06, y + 0.42, y + 0.5, front + 0.06, PALE); f.box(b.panel, a + 0.12, c - 0.12, y - 0.03, y + 0.01, front - 0.12, PALE);
  for (const x of [a + 0.1, c - 0.1]) { b.trim.quad(f.p(x, y - 0.55, 0.03), f.p(x, y, front * 0.6), f.p(x, y, 0.03), f.p(x, y - 0.3, 0.03), col); }
  if (posts) for (const x of [a + 0.14, c - 0.14]) f.box(b.trim, x - 0.07, x + 0.07, Math.min(0, f.base(x, front - 0.2)) - 0.3, y + 0.02, front - 0.1, col, front - 0.24);
}

/** Three storeys of windows between pale sills and dark heads, with slim uprights. */
function storeys(f: Face, a: number, c: number, bays: number, floors = [0, 3.8, 7.75], skip: number[] = []): void {
  const { b } = f.m;
  f.rect(b.panel, a, c, deep, 11.5, PALE, 0.02);
  floors.forEach((y, i) => { if (skip.includes(i)) return; f.glaze(a, c, y + 0.85, y + 3.05, { panes: bays * 2, frame: DARK, glass: SKY, rim: 0, out: 0.02, bars: [y + 1.5] }); f.box(b.trim, a, c, y + 3, y + 3.55, 0.16, NAVY); });
  for (let i = 0; i <= bays; i++) { const x = a + (c - a) * i / bays; f.box(b.panel, x - 0.11, x + 0.11, deep, 11.5, 0.2, PALE); }
}
/** Dark framed glass over the full height, with a band at every floor. */
function darkGlass(f: Face, a: number, c: number, y0: number, y1: number, bands: number[] = []): void {
  f.glaze(a, c, y0, y1, { panes: Math.max(1, Math.round((c - a) / 1.3)), frame: DARK, glass: GLASS, rim: 0.05, bars: [2.6, 5.6, 9.4].filter(y => y > y0 + 0.4 && y < y1 - 0.4) }); for (const y of bands) f.box(f.m.b.trim, a - 0.05, c + 0.05, y, y + 0.7, 0.14, NAVY);
}

export function buildHallman(m: North): void {
  const { b } = m, W = b.brick, T = LHI.roof;
  m.solid(W, LHI.north, deep, T, BRICK, flat); m.solid(W, LHI.tower, deep, 12.2, BRICK, flat); m.box(W, LHI.stair, deep, 12.2, BRICK, flat); m.box(W, LHI.cap, 12.1, 13.8, BRICK, flat);
  { const p: Vec2 = [17.4, -356.9], r: Vec2 = [-11, -356.3], f = edge(m, p, r); storeys(f, 0.1, span(p, r) - 0.1, 9); 
    // The middle floor stands out in front of the others over most of the length
    f.box(b.panel, 5.8, 28.4, 3.6, 8.3, 0.9, PALE); f.glaze(5.9, 28.3, 4.5, 6.9, { panes: 14, frame: DARK, glass: SKY, rim: 0, out: 0.93, bars: [5.2] }); f.box(b.trim, 5.8, 28.4, 6.9, 8.3, 1, NAVY); m.face("W", 17.4).rect(b.panel, -360.95, -358.4, deep, 12.1, PALE, 0.03);
    m.face("N", -361).glaze(17.7, 21.1, 3.6, 11.8, { panes: 3, frame: DARK, glass: SKY, bars: [5.6, 7.6, 9.6] }); }
  // Main entrance at the corner to Matthews Hall
  const main = (p: Vec2, r: Vec2) => darkGlass(edge(m, p, r), 0.1, span(p, r) - 0.1, 0.2, 11.3, [3.4, 7.2]);
  main([29.8, -343.6], [29.8, -345.2]); main([34.2, -339.4], [29.8, -343.6]); main([26.4, -339.8], [31, -336]); main([31, -336], [34.2, -339.4]);
  for (const [p, r, width] of [[[34.2, -339.4], [29.8, -343.6], 2.6], [[26.4, -339.8], [31, -336], 2.6]] as [Vec2, Vec2, number][]) { const f = edge(m, p, r), c = span(p, r) / 2; canopy(f, 0.1, 2 * c - 0.1, 2.95, 1.8, SLATE); portal(f, c, Math.max(0.05, f.base(c)), width, { h: 2.4, over: 0.2, deep: 0 }); }
  { const f = edge(m, [29.3, -354.4], [28.8, -362.2]); f.door(1.2, f.base(1.2), 1.1, { col: BASE, glass: 0 }); }
  // Bay, porch and glazed corner at the west end
  { const f = m.face("W", -14.4); f.rect(b.panel, -358, -357.4, deep, 11.4, PALE, 0.03); f.glaze(-357, -348.2, 8.5, 11.2, { panes: 7, frame: DARK, glass: SKY }); f.box(b.trim, -357.2, -348, 11, 11.4, 0.16, NAVY); f.glaze(-354.4, -351.4, 0.95, 3.3, { panes: 3, frame: DARK, glass: SKY }); }
  m.box(W, LHI.bay, 3.6, 7.8, BRICK, { roof: BASE, coping: DARK, rise: 0.12, under: BASE }); m.face("W", LHI.bay[0]).glaze(-357.2, -351.2, 4.5, 6.9, { panes: 5, frame: DARK, glass: SKY }); m.box(W, LHI.vestibule, deep, LHI.low, BRICK, flat); { const f = m.face("W", LHI.vestibule[0]); f.rect(b.panel, -349.1, -346.7, deep, 4.2, PALE, 0.03); }
  darkGlass(edge(m, [-14.5, -347.6], [-16, -347]), 0.05, 1.5, 1.6, 11.3); darkGlass(edge(m, [-16, -347], [-17, -340]), 0.1, 7, 1.6, 11.3, [7.2]); darkGlass(edge(m, [-17, -340], [-12, -339.7]), 0.1, 4.9, 1.6, 11.3, [7.2]);
  { const p: Vec2 = [0, -341.2], r: Vec2 = [17.8, -341.7], f = edge(m, p, r), g = edge(m, [-6.2, -340.2], [-2, -340.2]); storeys(f, 0.1, span(p, r) - 0.1, 6); f.box(b.panel, 0, span(p, r), 7.3, 7.44, 1.1, PALE); storeys(g, 0.05, 4.15, 1); storeys(edge(m, [-11.4, -341.2], [-6.8, -341.4]), 0.05, 4.5, 1); }
  { const f = edge(m, [18, -338.9], [21.8, -338.8]); for (const y of [0.8, 4.6, 8.4]) f.glaze(0.4, 3.4, y, y + 2.7, { panes: 3, frame: PALE, glass: SKY }); } darkGlass(edge(m, [22.6, -339.8], [26.4, -339.8]), 0.05, 3.75, 0.3, 11.2, [3.4, 7.2]);

  // Clinics round the sunken lawn, one storey over a basement
  m.solid(W, LHI.south, low, LHI.low, BRICK, flat); m.box(W, LHI.loft, deep, 8.2, BRICK, flat); m.box(W, LHI.bridge, 0, 3.4, BRICK, { ...flat, under: DEEP });
  for (const [p, r] of [[[-49, -302.4], [-61.6, -301.8]], [[-25.2, -299.8], [-36.4, -299.7]], [[-36.4, -299.7], [-38.8, -301]]] as [Vec2, Vec2][]) edge(m, p, r).rect(b.panel, 0, span(p, r), deep, 4.2, PALE, 0.03);
  { const f = edge(m, [-38.8, -301], [-48.2, -300.8]); f.glaze(0.5, 1.8, 0.5, 3, clear); f.glaze(4.1, 5.8, 0.4, 3.2, { panes: 2, ...clear, bars: [2.3] }); f.glaze(7.7, 9.2, 0.9, 3.2, { panes: 2, ...clear }); canopy(f, 0.15, 7.6, 3.25, 2.4, SLATE, true); }
  edge(m, [-62.4, -300.4], [-67.6, -300.2]).glaze(0.3, 4.9, 1, 3.5, { panes: 5, ...clear, bars: [2.4] });
  { const n = m.face("N", LHI.loft[1]), w = m.face("W", LHI.loft[0]), e = m.face("E", LHI.loft[2]); n.glaze(-74.4, -71, 4.9, 7.7, { panes: 3, ...clear, bars: [6.6] }); for (const [p, r, n2] of [[-301, -299.6, 1], [-299, -296.8, 2], [-296.4, -293.2, 3]]) w.glaze(p, r, 4.7, 7.7, { panes: n2, ...clear, bars: [6.6] }); w.glaze(-300.4, -299, 0.9, 3.5, clear); w.glaze(-296.6, -293.2, 0.8, 3.6, { panes: 3, ...clear, bars: [2.4] }); for (const [p, r] of [[-301, -298.4], [-296, -293]]) e.glaze(p, r, 4.8, 7.5, { panes: 2, ...clear, bars: [6.4] }); }
  m.face("W", -72.6).glaze(-289.4, -287.2, 1, 3.3, { panes: 2, ...clear });
  { const p: Vec2 = [-72.6, -286.4], r: Vec2 = [-40.9, -287.1], f = edge(m, p, r); f.glaze(0.7, 8.4, 0.95, 3.6, { panes: 7, ...clear, bars: [2.4] }); f.glaze(27.2, 31.4, 1.25, 3.6, { panes: 4, ...clear, bars: [2.4] }); }
  { const f = edge(m, [-40.9, -287.1], [-40.4, -269.2]); for (const [p, r, n] of [[0.7, 3.5, 3], [4, 8.6, 4], [9.1, 12.3, 3]]) f.glaze(p, r, 1, 3.6, { panes: n, ...clear, bars: [2.4] }); f.glaze(12.8, 15.7, -2, -0.8, { panes: 3, ...clear }); }
  edge(m, [-40.4, -269.2], [-31.6, -269.2]).glaze(0.6, 3.7, 0.9, 3.6, { panes: 3, ...clear, bars: [2.4] }); edge(m, [-31.3, -263.8], [-28.6, -262.4]).glaze(0.6, 1.8, 0.9, 3.4, clear);
  { const f = edge(m, [-28.6, -262.4], [-24.2, -261.4]); f.glaze(0.2, 4.2, 0.3, 3.5, { panes: 4, frame: DARK, glass: SKY, bars: [2.3] }); f.box(b.trim, 0, 4.5, 3.5, 4.3, 0.1, BASE); }
  { const f = edge(m, [-24.2, -261.4], [-25.2, -299.8]); f.glaze(0.5, 5, 0.8, 3.5, { panes: 5, ...clear, bars: [2.4] }); for (const [p, r, y0, y1] of [[5.7, 7.2, 1, 3], [8.7, 9.9, 1.6, 2.6], [13.9, 15, 1, 3], [18.2, 19.4, 1, 3], [21.2, 22.4, 1, 3], [23.8, 25, 1, 3], [26.6, 27.8, 1, 3], [33.2, 34.9, 2, 3.2]]) f.glaze(p, r, y0, y1, { ...clear, bars: [] }); f.rect(b.panel, 7.4, 9.8, low, -0.2, PALE, 0.03); f.door(8.4, f.base(8.4), 1.2, { col: BASE }); }
  for (const side of ["N", "S"] as const) m.face(side, side === "N" ? LHI.bridge[1] : LHI.bridge[3]).glaze(-24, -21.6, 0.8, 2.9, { panes: 3, ...clear });
  m.plant([-69, -297, -66, -294.8], 4.4, 5.1);
  m.doors("w142917787", (f, x, y, { width, face }) => { if (face === "N") portal(f, x, y, width, { h: 2.3, over: 0.5, deep: 0, frame: PALE }); else f.door(x, y, width, { col: PALE, out: 0.08 }); });
}

export function buildExpansion(m: North): void {
  const { b } = m, W = b.brick, G: Glazing = { glass: SKY, frame: STEEL, rim: 0.05 }, T = AHS.top, [x0, z0, x1, z1] = AHS.main, fascia = { roof: ROOFING, coping: DARK, rise: 0.3 };
  m.box(W, AHS.main, deep, T, BRICK, fascia); m.box(b.panel, AHS.east, deep, AHS.low, PALE, fascia); m.solid(W, AHS.wing, deep, AHS.low, BRICK, fascia); m.box(W, AHS.bridge, low, 4, BRICK, dark);
  // Black cladding on the upper west and south
  const w = m.face("W", x0), n = m.face("N", z0), s = m.face("S", z1), e = m.face("E", x1);
  w.box(b.panel, -347.9, z1 + 0.08, 10.4, T + 0.1, 0.1, BLACK); s.box(b.panel, x0 - 0.08, -37.3, 10.4, T + 0.1, 0.1, BLACK); for (let z = -345; z < z1; z += 3.2) w.rect(b.trim, z, z + 0.05, 10.5, T, DARK, 0.13); for (let x = -55; x < -38; x += 3.2) s.rect(b.trim, x, x + 0.05, 10.5, T, DARK, 0.13);
  w.glaze(-343, -328.8, 11.1, 13.2, { ...G, panes: 5, out: 0.12 }); for (let y = 15; y < 18; y += 0.42) w.box(b.trim, -343, -328.8, y, y + 0.16, 0.24, DARK);
  w.glaze(-327.8, -319.5, 0.9, 4.2, { ...G, panes: 5 }); w.glaze(-327.8, -319.5, 5.2, 9.8, { ...G, panes: 5, bars: [7.6] }); w.box(b.trim, -327.8, z1, 4.2, 5.2, 0.08, NAVY); w.rect(b.trim, -327.8, z1, 9.8, 10.4, NAVY, 0.04);
  // Reading rooms behind a deep dark frame, wrapped round the north-west corner
  for (const [f, p, q, bays] of [[n, x0, -30, 17], [w, z0, -347.9, 6]] as const) {
    f.rect(b.panel, p, q, deep, 1.2, PALE, 0.04); f.glaze(p, q, 1.25, 4, { ...G, panes: bays }); f.glaze(p, q, 14.6, 18, { ...G, panes: bays, bars: [16.2] });
    const a = f === n ? p - 1 : p - 0.8, len = q;
    for (const [y0, y1] of [[4, 5.7], [8.4, 10.1], [12.8, 14.6]]) { f.box(b.panel, a, len, y0, y1, 0.8, BLACK); f.rect(b.trim, a, len, y0 + 0.45, y1 - 0.45, NAVY, 0.83); }
    f.box(b.panel, a, len, 5.6, 14.5, 0.35, BLACK); for (const [y0, y1] of [[5.7, 8.4], [10.1, 12.8]]) f.glaze(a + 0.1, len - 0.1, y0, y1, { panes: bays, frame: DARK, glass: SKY, rim: 0, out: 0.36 });
    for (let i = 0; i <= bays; i++) { const c = a + (len - a) * i / bays; f.box(b.trim, c - 0.03, c + 0.03, 4, 14.6, 0.92, DARK, 0.7); } f.box(b.panel, a, len, 14.6, 14.75, 1.05, BLACK); f.box(b.panel, a, len, 3.88, 4.02, 1.05, BLACK);
  }
  s.glaze(-57.7, -54.9, 0.9, 4.2, { ...G, panes: 2 }); s.glaze(-57.7, -54.9, 5.2, 9.8, { ...G, panes: 2, bars: [7.6] }); s.box(b.trim, x0, -54.8, 4.2, 5.2, 0.08, NAVY); s.glaze(-54.5, -40.6, 6.8, 8.3, { ...G, panes: 7 }); for (const x of [-49.8, -43]) s.louver(x, x + 1, 3.2, 4);
  s.glaze(-37.1, -32, 10.4, 19.8, { ...G, panes: 3, bars: [12.6, 14.8, 17] }); e.glaze(-351.8, -325.2, 10.6, 18, { ...G, panes: 19, bars: [12, 16.4] }); e.box(b.trim, -351.8, -325.2, 13, 14.5, 0.1, NAVY);
  // Glazed link between the old and new buildings
  { const f = m.face("E", AHS.east[2]), h = m.face("N", AHS.east[1]), y = 1.1; f.glaze(-359.36, -320.2, y, 8.6, { ...G, panes: 28, bars: [3.4, 6] }); f.box(b.trim, -359.4, -320, 8.6, 9.2, 0.08, NAVY);
    h.glaze(-25.1, -18.24, y, 8.7, { ...G, panes: 5, bars: [3.6, 6] }); h.rect(b.trim, -25.2, -18.2, 8.7, 10, NAVY, 0.04); h.box(b.trim, -26, -18, 4, 4.2, 2.2, STEEL); m.face("W", AHS.east[0]).glaze(-359.36, -358.25, y, 8.7, { ...G, panes: 1, bars: [3.6, 6] }); for (const z of [-347.8, -327]) f.rect(b.panel, z - 1.4, z + 1.4, deep, 4.2, PALE, 0.1); }
  // Lecture rooms in the south wing
  { const f = edge(m, [-7.4, -309.6], [-18.2, -320]); f.rect(b.panel, 3.6, 14.9, deep, 9.9, PALE, 0.02); f.glaze(3.7, 14.9, 0.6, 3.6, { ...G, panes: 9 }); f.glaze(3.7, 14.9, 4.2, 8.4, { ...G, panes: 9, bars: [6.4] }); f.box(b.trim, 3.6, 15, 3.6, 4.2, 0.1, NAVY); f.box(b.trim, 3.6, 15, 8.4, 9.9, 0.1, NAVY); }
  { const f = edge(m, [-14.4, -304], [-7.4, -309.6]); f.rect(b.panel, 0.2, 8.8, deep, 7.4, GREY, 0.03); for (const [y0, y1] of [[0.5, 3.4], [4.3, 7.2]]) f.glaze(0.6, 4.6, y0, y1, { ...G, panes: 3, out: 0.02 }); }
  { const f = m.face("W", -37.1); f.glaze(-314.3, -304.7, 0.35, 8.3, { ...G, panes: 7, bars: [2.6, 5.4] }); f.rect(b.trim, -314.4, -304.4, 8.3, 9.9, NAVY, 0.04); f.glaze(-318.6, -315.2, 4.7, 6.2, { ...G, panes: 3, out: 0.16 }); }
  { const f = edge(m, [-37.1, -304.4], [-14.4, -304]); f.glaze(0.3, 19.6, 4.2, 8.3, { ...G, panes: 14, bars: [6.2] }); f.rect(b.trim, 0, 19.7, 8.3, 9.9, NAVY, 0.04); for (const [p, q] of [[18.4, 22.5]]) f.glaze(p, q, 0.5, 3.4, { ...G, panes: 3 }); }
  { const f = m.face("S", AHS.bridge[3]), h = m.face("W", AHS.bridge[0]); f.rect(b.panel, -25.8, -19.1, low, 3.9, PALE, 0.03); f.glaze(-25.4, -19.4, Math.max(-0.6, f.base(-22)) + 0.05, 3.5, { ...G, panes: 5, bars: [2.1] }); f.box(b.trim, -26, -21.6, 2.3, 2.5, 1.3, STEEL); h.rect(b.panel, -304.3, -299.7, deep, 3.8, PALE, 0.03); m.face("E", AHS.bridge[2]).glaze(-303.8, -300, 0.4, 3.4, { ...G, panes: 3 }); }
  for (const [a, c, d, f, h] of [[-46, -342, -41, -338, 1.4], [-36, -344, -33, -340, 0.8], [-37.4, -329, -35, -326, 1], [-52, -330, -50, -328, 0.6]]) m.plant([a, c, d, f], T, T + h); for (const x of [-44.6, -43.6, -42.6]) m.post(x, -335.4, T, T + 2.6, 0.35, STEEL, 8);
  m.doors("w382726586", (f, x, y, { width, face }) => { if (face === "E") f.door(x, y, width, { col: STEEL, out: 0.14 }); else portal(f, x, y, width, { h: 2.4, over: 0.4, deep: face === "W" ? 1 : 0, frame: STEEL }); });
}
