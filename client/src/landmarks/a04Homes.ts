import type * as THREE from "three";
import { PLANS } from "../a04Site";
import type { Terrain } from "../terrain";
import { addRail } from "./a05Homes";
import { color } from "./a05Shell";
import { DARK, Mass, sign, STEEL, WHITE, type Rect, type Wall } from "./a04Walls";
import type { EastBuckets } from "./eastShared";

// The older houses and small apartment blocks from 122 to 112 Columbia, each on
// its own bearing. Openings follow elevations measured from the Hanzpo scene.

const stone = color(0xa89d8c), brick = color(0xa95f50), ochre = color(0xb98548), beige = color(0xbda98a), shingle = color(0x50453f), cream = color(0xd8d2c2), ribbed = color(0xdadad3);
const DEEP = -1.6;

/** A block with a stone base, one wall material above it and a hipped roof. */
function wing(m: Mass, rect: Rect, base: number, eave: number, ridge: number, col: THREE.Color, fascia = shingle, upper?: [number, THREE.Color]): void {
  const { b } = m;
  m.walls(b.panel, rect, DEEP, base, stone);
  m.walls(b.brick, rect, base, upper ? upper[0] : eave, col);
  if (upper) m.walls(b.siding, rect, upper[0], eave, upper[1]);
  m.hip(rect, eave, ridge, shingle, 0.5, fascia);
}
function pane(w: Wall, t: number, width: number, y0: number, y1: number, panes = 2): void {
  w.glaze(t, t + width, y0, y1, { panes, bars: [(y0 + y1) / 2], frame: cream });
  w.box(w.m.b.trim, t - 0.1, t + width + 0.1, y0 - 0.16, y0 - 0.07, 0.12, cream);
}
const picture = (w: Wall, l: number, r: number, y0: number, y1: number, side: number) => {
  w.glaze(l, r, y0, y1, { panes: [l + side, r - side], frame: cream });
  for (const [a, c] of [[l, l + side], [r - side, r]]) w.rect(w.m.b.trim, a, c, (y0 + y1) / 2 - 0.03, (y0 + y1) / 2 + 0.03, cream, 0.11);
  w.box(w.m.b.trim, l - 0.1, r + 0.1, y0 - 0.16, y0 - 0.07, 0.12, cream);
};
const number = (w: Wall, t: number, y: number, text: string) => w.board(t, y, 0.42, 0.2, sign("#e9e6dc", [[text, 0.9, "#33363a"]]));

function garage(m: Mass, rect: Rect, eave: number, ridge: number, side: "S" | "E", fascia = cream): void {
  const [l, t, r, s] = rect, w = side === "S" ? m.wall("S", s, l) : m.wall("E", r, s), len = side === "S" ? r - l : s - t, half = Math.min(1.6, len / 2 - 0.35);
  m.walls(m.b.brick, rect, DEEP, eave, beige);
  m.hip(rect, eave, ridge, shingle, 0.35, fascia);
  const y = w.base(len / 2);
  w.shutter(len / 2 - half, len / 2 + half, y, y + 2.15, color(0xd0cdc2), 4);
}

function build122(m: Mass): void {
  const [l, t, r, s] = [-4.9, -13.4, 4.65, -0.1];
  wing(m, [l, t, r, s], -0.25, 2.75, 4.55, brick);
  const f = m.wall("S", s, l), n = m.wall("N", t, r), w = m.wall("W", l, t), e = m.wall("E", r, s);
  f.glaze(0.7, 3, 0.8, 2.15, { panes: [2.35], frame: cream });
  f.rect(m.b.siding, 0.62, 3.1, -0.2, 0.7, ribbed, 0.05);
  f.door(3.4, 4.3, 0, 2.05, color(0x4c5152), { glass: 0.45, frame: cream });
  number(f, 3.2, 1.5, "122");
  picture(f, 4.6, 9.2, 0.8, 2.15, 1.15);
  f.box(m.b.trim, 8.4, 9.2, f.base(8.8), f.base(8.8) + 0.75, 0.75, STEEL, 0.2);
  for (const u of [1.4, 7]) pane(n, u, 1.25, 0.95, 1.9);
  n.door(4.3, 5.2, 0, 2.05, color(0xbfc1bc), { glass: 0.45, frame: cream });
  for (const [wall, at] of [[w, [2.8, 7.05, 10.15]], [e, [1.9, 5, 9.2]]] as const) for (const u of at) {
    pane(wall, u, 1.3, 1, 2);
    wall.glaze(u + 0.15, u + 1.15, -0.72, -0.35, { panes: 2, frame: cream });
  }
  m.post(2.4, -5.6, 3.4, 4.7, 0.13, DARK, 8);
}

function build120(m: Mass): void {
  const { b } = m, tall: Rect = [-6.3, -10.7, 0.1, 0], low: Rect = [0.1, -10.7, 6.05, -1.4];
  wing(m, low, 0.7, 3, 4.9, brick);
  wing(m, tall, 0, 4.8, 6.5, brick, shingle, [2.5, ribbed]);
  const f = m.wall("S", 0, -6.3), g = m.wall("S", -1.4, 0.1), n = m.wall("N", -10.7, 6.05), w = m.wall("W", -6.3, -10.7), e = m.wall("E", 6.05, -1.4);
  for (const t of [0.55, 2.7, 4.75]) pane(f, t, 1.05, 3.1, 4.1);
  pane(f, 0.85, 1.35, 0.6, 1.3);
  f.door(4.15, 5.05, 0, 2.05, color(0x4c5152), { glass: 0.45, frame: cream });
  number(f, 3.75, 1.6, "120");
  // Porch roof on two posts
  f.slope(b.roof, -0.5, 6.7, [[0, 2.1], [1.75, 2.1], [1.75, 2.22], [0, 2.85]], shingle, [0.2, 0.2]);
  for (const u of [-6.2, -0.1]) m.post(u, 1.55, DEEP, 2.12, 0.05, DARK, 6);
  f.box(b.trim, 0.6, 1.5, f.base(1), f.base(1) + 0.75, 0.75, STEEL, 0.25);
  picture(g, 1.1, 4.4, 1.05, 2.6, 0.8);
  for (const t of [0.6, 4.1]) pane(n, t, 1.25, 1, 1.95);
  n.door(2.5, 3.4, 0, 2.05, color(0xbfc1bc), { glass: 0.45, frame: cream });
  for (const t of [7, 10]) { pane(n, t, 1.3, 3.15, 4.15); pane(n, t, 1.3, 0.55, 1.5); }
  for (const t of [0.7, 3.7, 7.5]) pane(w, t, 1.1, 1.1, 1.85);
  for (const [t, u] of [[1.6, 1.9], [5.4, 5.6]]) { pane(e, t, 1.8, 1.15, 2.4); e.glaze(u, u + 1.3, -0.15, 0.4, { panes: 3, frame: cream }); }
  m.post(-3.1, -6.4, 5.9, 6.9, 0.13, DARK, 8);
}

function build118(m: Mass): void {
  const { b } = m, grey = color(0x6d757f), dark = color(0x494b4e), base = color(0x868a83), pier = color(0xb5a793), glass = color(0x35424b), frame = color(0x33383d), top = 11.5, open = 2.45;
  const pale = color(0x7b838c), storeys = [open, 5.45, 8.45];
  m.walls(b.panel, [-2.1, -20.4, 4.7, 0], -1.4, open, base);
  m.walls(b.trim, [[-5.6, -20.4], [-5.6, -0.9], [-2.1, -0.9], [-2.1, 0], [4.7, 0], [4.7, -20.4]], open, top, grey, { col: color(0x5c5e60), coping: grey, rise: 0.18 });
  m.soffit(b.trim, [-5.6, -20.4, -2.1, -0.9], open, color(0x9a978f));
  m.walls(b.panel, [-3.6, -11.5, -1.8, -1], top, top + 1.1, dark, { col: color(0x5c5e60) });
  m.units(top, [[-2.7, -13, 1.5, 1.6, 0.7]]);
  // Open parking below the west side
  for (const v of [-20.1, -16.2, -12.3, -8.4, -4.5, -1.25]) m.block(b.trim, [-5.5, v - 0.28, -4.95, v + 0.28], -1.6, open, pier);
  const s = m.wall("S", 0, -2.1), sw = m.wall("S", -0.9, -5.6), n = m.wall("N", -20.4, 4.7), e = m.wall("E", 4.7, 0), w = m.wall("W", -5.6, -20.4), under = m.wall("W", -2.1, -20.4);
  under.rect(b.trim, 0.1, 19.4, -0.7, open, dark, 0.03);
  under.rect(b.trim, 15.2, 19.3, 0, open - 0.1, color(0xc9b8a4), 0.05);
  under.board(17, 1.35, 2, 1.1, (g, x, y) => {
    g.fillStyle = "#3f4648";
    g.fillRect(0, 0, x, y);
    g.fillStyle = "#93a09f";
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) g.fillRect(x * (i + 0.1) / 6, y * (j + 0.12) / 4, x * 0.8 / 6, y * 0.76 / 4);
  }, 0.08);
  under.box(b.trim, 15, 19.4, -0.7, 0.05, 0.12, stone);
  // Entrance in a dark strip, with a white surround
  s.rect(b.trim, 0, 2.25, -0.8, top, dark, 0.03);
  s.box(b.trim, 0.15, 2.05, -0.1, 2.4, 0.12, WHITE);
  s.door(0.3, 1, 0, 2.15, color(0xb06a35), { frame: WHITE, out: 0.12 });
  s.board(0.65, 1.55, 0.36, 0.22, sign("#b06a35", [["118", 0.9, "#f2f1ec"]]), 0.22);
  s.glaze(1.15, 1.9, 0.05, 2.15, { frame: WHITE, glass, out: 0.12 });
  s.glaze(3.55, 5.9, 0.2, 1.95, { panes: 2, frame, glass });
  for (const y of storeys) {
    s.louver(2.65, 3.2, y + 0.5, y + 2);
    s.rect(b.trim, 3.5, 6.75, y + 0.05, y + 2.7, pale, 0.03);
    s.glaze(3.85, 5.8, y + 0.15, y + 2.1, { panes: 3, frame, glass, out: 0.03 });
    const l = 1.15, r = 3.95;
    m.block(b.trim, [l, 0, r, 0.95], y - 0.12, y, STEEL);
    for (const rect of [[l, 0.9, r, 0.95], [l, 0, l + 0.05, 0.95], [r - 0.05, 0, r, 0.95]] as Rect[]) m.block(b.glass, rect, y, y + 0.95, color(0x7596a0));
    sw.rect(b.trim, 0, 3.5, y + 2.4, y + 2.95, pale, 0.03);
    pane2(sw, 1.2, 1.05, y + 0.75, y + 2.05);
    for (const t of [3, 8, 11.3, 14.6, 17.7]) pane2(w, t, 1.15, y + 0.7, y + 1.95);
    for (const t of [1.4, 5.5, 11, 14, 17.6]) pane2(e, t, 1.15, y + 0.7, y + 1.95);
    n.glaze(0.9, 2.85, y + 0.45, y + 2.15, { panes: 4, frame, glass });
    for (const t of [4.7, 7.6]) pane2(n, t, 1.1, y + 0.7, y + 1.85);
  }
  function pane2(wall: Wall, t: number, width: number, y0: number, y1: number): void { wall.glaze(t, t + width, y0, y1, { panes: 2, bars: [(y0 + y1) / 2], frame, glass, out: 0.03 }); }
  w.rect(b.trim, 2.05, 4.85, open, top, dark, 0.02);
  e.rect(b.trim, 8.4, 9.6, open, top, dark, 0.02);
  n.rect(b.trim, 4, 6.3, open, top, dark, 0.02);
  e.glaze(1, 2.6, 0.2, 1.8, { panes: 2, frame, glass });
  for (const t of [11.7, 15.9]) e.glaze(t, t + 1.75, 0.1, 1.7, { panes: 2, frame, glass });
  e.door(18.5, 19.4, e.base(19), 2.05, color(0x55595c), { glass: 0.45 });
  { const y = n.base(2.1); n.door(1.65, 2.55, y, 2.05, color(0x55595c), { glass: 0.45 }); }
  n.glaze(4.15, 5.45, 0.6, 1.9, { panes: 2, frame, glass });
  // Low walls around the front patio
  for (const rect of [[0.35, 2.85, 4.95, 3.05], [0.35, 0.1, 0.55, 3.05], [4.75, 0.1, 4.95, 3.05]] as Rect[]) m.block(b.trim, rect, -1.4, 0.1, pier);
}

function build116(m: Mass): void {
  const { b } = m, left: Rect = [-3.95, -9.7, 3.75, 0], right: Rect = [3.75, -9.8, 8.25, -2.4];
  wing(m, right, -0.5, 2.55, 3.8, ochre, cream);
  wing(m, left, -1, 2.95, 4.4, ochre, cream);
  const f = m.wall("S", 0, -3.95), g = m.wall("S", -2.4, 3.75), n = m.wall("N", -9.7, 3.75), nr = m.wall("N", -9.8, 8.25), w = m.wall("W", -3.95, -9.7), e = m.wall("E", 8.25, -2.4);
  for (const t of [1.6, 4.95]) {
    pane(f, t, 1.9, 1.75, 2.65, 3);
    f.rect(b.siding, t - 0.05, t + 1.95, 0.15, 1.6, ribbed, 0.04);
    f.glaze(t, t + 1.9, -0.6, 0.1, { panes: 2, frame: cream });
  }
  f.box(b.trim, 4.05, 4.85, f.base(4.4), f.base(4.4) + 0.95, 0.75, STEEL, 0.2);
  g.door(0.7, 1.6, 0, 2.05, color(0x4c5152), { glass: 0.45, frame: cream });
  number(g, 0.4, 1.6, "116");
  for (const t of [2.4, 5.6]) pane(n, t, 1.25, 1.5, 2.5);
  pane(nr, 1.6, 1.2, 0.9, 2.1);
  for (const t of [2, 5.7]) { pane(w, t, 1.35, 1.55, 2.6); w.glaze(t + 0.05, t + 1.25, -0.6, -0.05, { panes: 2, frame: cream }); }
  pane(e, 2.8, 1.35, 0.95, 2.2);
}

function build114(m: Mass): void {
  const { b } = m, left: Rect = [-6.65, -9.8, 0, -0.1], right: Rect = [0, -9.8, 6.3, -0.1];
  wing(m, left, -0.35, 2.65, 4.65, brick);
  m.walls(b.brick, right, DEEP, 2.2, beige);
  m.walls(b.brick, right, 2.2, 4.35, brick);
  m.hip(right, 4.35, 5.65, shingle);
  const f = m.wall("S", -0.1, -6.65), g = m.wall("S", -0.1, 0), n = m.wall("N", -9.8, 0), nr = m.wall("N", -9.8, 6.3), w = m.wall("W", -6.65, -9.8), e = m.wall("E", 6.3, -0.1);
  g.slope(b.roof, -0.3, 6.7, [[0, 2.15], [0.95, 2.15], [0.95, 2.3], [0, 2.85]], shingle, [0, 0.2]);
  picture(f, 1.7, 5, 0.65, 2.1, 0.8);
  f.glaze(2.45, 3.6, -0.55, -0.05, { panes: 2, frame: cream });
  picture(g, 1.2, 4.45, 2.95, 4.1, 0.85);
  g.door(0.85, 1.85, 0, 2.05, color(0x4c5152), { glass: 0.45, frame: cream });
  number(g, 0.5, 1.6, "114");
  { const y = g.base(4.3); g.shutter(2.9, 5.75, y, Math.min(1.95, y + 2.3), color(0xd0cdc2), 4); }
  pane(nr, 2.6, 1.45, 2.95, 4.05);
  pane(nr, 5, 1.2, 2.95, 4.05);
  for (const t of [0.8, 4.7]) pane(n, t, 1.2, 0.95, 1.9);
  n.door(2.85, 3.75, 0, 2.05, color(0xbfc1bc), { glass: 0.45, frame: cream });
  for (const t of [2.2, 5.7]) { pane(w, t, 1.2, 1, 2); w.glaze(t + 0.1, t + 1.1, -0.65, -0.1, { panes: 2, frame: cream }); }
  for (const t of [2.1, 6.75]) pane(e, t, 1.45, 3, 4.05);
  m.block(b.brick, [-0.4, -4.2, 0.4, -3.4], 3.8, 5.95, beige);
}

function build112(m: Mass): void {
  const { b } = m, [l, t, r, s] = [-6.15, -14, 5.7, -0.8], slate = color(0x4a4a4c), eave = 8.1, open = 2.8, pale = color(0xcbc0b0), lattice = cream;
  m.walls(b.brick, [l, t, r, s], 2.45, eave, brick);
  m.walls(b.panel, [l, t, open, s], DEEP, -0.15, stone);
  m.walls(b.brick, [l, t, open, s], -0.15, 2.45, brick);
  // Drive through the east side to the yard behind
  m.walls(b.brick, [r - 0.25, t, r, s], DEEP, 2.45, brick);
  m.soffit(b.trim, [open, t, r - 0.25, s], 2.44, color(0xbdb4a6));
  const under = m.wall("E", open, s);
  under.rect(b.trim, 0, 13.2, 0.7, 2.44, color(0xb5a894), 0.03);
  under.rect(b.trim, 0, 13.2, DEEP, 0.7, color(0x6c7276), 0.03);
  m.hip([l, t, r, s], eave, 10.5, slate, 0.6, cream);
  const f = m.wall("S", s, l), n = m.wall("N", t, r), w = m.wall("W", l, t), e = m.wall("E", r, s);
  for (const y of [2.5, 5.1]) for (const [wall, len] of [[f, 11.85], [n, 11.85], [w, 13.2], [e, 13.2]] as const) wall.box(b.trim, 0, len, y - 0.08, y + 0.08, 0.08, cream);
  const grid = (wall: Wall, at: number, y: number, width = 1.2) => {
    wall.glaze(at, at + width, y, y + 1.4, { panes: 4, bars: [y + 0.47, y + 0.93], frame: lattice });
    wall.box(b.trim, at - 0.1, at + width + 0.1, y - 0.2, y - 0.09, 0.12, cream);
  };
  for (const y of [0.55, 3.15, 5.7]) {
    for (const at of y < 1 ? [1.15] : [1.15, 9.7]) grid(f, at, y);
    for (const at of [1.1, 4.3, 8.2, 11.2]) grid(w, at, y, 0.95);
    if (y < 1) { grid(n, 4, y); grid(n, 7.35, y); grid(n, 9.4, y); continue; }
    for (const at of [1.3, 3.95, 6.8, 9.3]) grid(n, at, y);
    for (const at of [2.1, 5.3, 8.5, 11.4]) grid(e, at, y, 0.9);
  }
  n.door(5.75, 6.65, n.base(6.2), 2.05, color(0x4c5152), { glass: 0.45, frame: cream });
  // Entrance bay under a small gable
  const bay: Rect = [-2.3, s, 2.45, 0], c = m.wall("S", 0, -2.3);
  m.walls(b.brick, bay, DEEP, 8.1, brick);
  m.walls(b.trim, bay, DEEP, 2.6, WHITE);
  const apex = c.p(2.375, 9.15, 0.02), roof = (side: number) => {
    const [a, k] = side ? [5.15, 2.375] : [2.375, -0.4], hi = (t0: number, out: number) => c.p(t0, t0 === 2.375 ? 9.35 : 8, out);
    b.roof.quad(hi(k, 0.35), hi(a, 0.35), hi(a, -3), hi(k, -3), slate);
    b.trim.quad(...([hi(k, 0.36), hi(a, 0.36)].map(([x, y, z]) => [x, y - 0.25, z]) as [[number, number, number], [number, number, number]]), hi(a, 0.36), hi(k, 0.36), cream);
  };
  b.brick.tri(c.p(0, 8.1, 0.02), c.p(4.75, 8.1, 0.02), apex, brick);
  roof(0);
  roof(1);
  c.board(2.375, 8.55, 0.42, 0.42, (g, x, y) => { g.fillStyle = "#a95f50"; g.fillRect(0, 0, x, y); g.fillStyle = "#8c8f90"; g.beginPath(); g.arc(x / 2, y / 2, x * 0.45, 0, 7); g.fill(); }, 0.05);
  c.glaze(0.95, 3.75, 5.75, 7.4, { panes: 6, bars: [6.3, 6.85], frame: lattice });
  // Arched head of the upper window
  for (let i = 0; i < 8; i++) {
    const p = (k: number, o: number) => c.p(2.35 - Math.cos(k / 8 * Math.PI) * 1.47, 7.42 + Math.sin(k / 8 * Math.PI) * 0.6, o);
    b.trim.tri(c.p(2.35, 7.42, 0.05), p(i + 1, 0.05), p(i, 0.05), cream);
  }
  c.rect(b.trim, 0.9, 3.8, 4.55, 5.65, pale, 0.04);
  c.glaze(0.95, 3.75, 3.1, 4.5, { panes: 6, bars: [3.55, 4], frame: lattice });
  c.glaze(0.85, 3.9, 0, 2.2, { panes: [1.6, 3], frame: WHITE, glass: color(0x3f5058) });
  c.door(1.72, 2.3, 0, 2.15, WHITE, { frame: WHITE, out: 0.06 });
  c.door(2.35, 2.95, 0, 2.15, color(0xa86a3c), { frame: WHITE, out: 0.06, glass: 0.3 });
  number(c, 4.25, 1.9, "112");
  c.box(b.trim, -0.15, 4.9, 2.35, 2.75, 2, pale);
  // Ramp up to the door, with rails on both sides
  for (const u of [-1.35, 1.6]) addRail(b, m.at(u, 0.1), m.at(u, 2.5), m.floor - 0.05, m.floor - 0.15, 0.95, cream, 0.8, 0.03);
  for (const [u, v] of [[-3, -7], [-0.2, -8.6], [0.4, -8.4], [1, -8.2]]) m.post(u, v, 9.6, 10.9, 0.12, DARK, 8);
}

export function buildA04Homes(b: EastBuckets, group: THREE.Group, terrain: Terrain): void {
  const at = (id: string) => new Mass(b, group, terrain, PLANS[id].plot, PLANS[id].floor);
  build122(at("a04-122"));
  garage(at("a04-122-garage"), [5.7, -15.4, 9.55, -7.9], 2.5, 3.5, "S");
  build120(at("a04-120"));
  build118(at("a04-118"));
  build116(at("a04-116"));
  garage(at("a04-116-garage"), [0, -7, 5.8, 0], 2.7, 3.7, "E");
  build114(at("a04-114"));
  build112(at("a04-112"));
}
