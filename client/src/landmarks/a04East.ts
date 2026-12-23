import * as THREE from "three";
import { HUB_COURT, PLANS } from "../a04Site";
import type { Terrain } from "../terrain";
import { addRail } from "./a05Homes";
import { color } from "./a05Shell";
import { CONCRETE, DARK, Mass, sign, STEEL, WHITE, type Rect, type Wall } from "./a04Walls";
import type { EastBuckets } from "./eastShared";

// Shell, 140 and 134 Columbia, the Hub and the block behind it. Bays, storeys
// and materials follow elevations measured from the Hanzpo scene.

const roofGrey = color(0x626466), red = color(0xa0685a), splitface = color(0x8f7763), tan = color(0xb9966f), silver = color(0xa9acac);
const navy = color(0x3d4673), blue = color(0x4a7186), teal = color(0x7596a0), slab = color(0xa79f8f), panel = color(0x8c8f90), slate = color(0x6a6e70);
const mass = (b: EastBuckets, group: THREE.Group, terrain: Terrain, id: string) => new Mass(b, group, terrain, PLANS[id].plot, PLANS[id].floor);

const suite = [0x4b5a62, 0x5a666a, 0x424a6a, 0x54707a, 0x4a5055, 0x6e685c].map(color);
/** Apartment glazing in narrow panes, a few of them coloured panels or drawn curtains. */
function suites(w: Wall, t0: number, t1: number, y0: number, y1: number, seed: number, out = 0): void {
  const { b } = w.m, count = Math.max(1, Math.round((t1 - t0) / 0.95)), step = (t1 - t0) / count;
  w.rect(b.trim, t0, t1, y0, y1, silver, out + 0.03);
  for (let i = 0; i < count; i++) {
    const pick = Math.abs(Math.sin((seed + 1) * 12.9898 + i * 78.233) * 43758.5453) % 1;
    w.rect(b.glass, t0 + i * step + 0.04, t0 + (i + 1) * step - 0.04, y0 + 0.05, y1 - 0.05, suite[Math.floor(pick * suite.length)], out + 0.06, 5);
  }
}
/** Storeys behind glass guards set nearly flush with the wall. */
function galleries(w: Wall, t0: number, t1: number, y0: number, storey: number, count: number, seed: number): void {
  for (let k = 0; k < count; k++) {
    const y = y0 + k * storey;
    w.box(w.m.b.trim, t0, t1, y, y + 0.16, 0.16, slab);
    w.rect(w.m.b.glass, t0, t1, y + 0.16, y + 1.12, teal, 0.15, 5);
    w.box(w.m.b.trim, t0, t1, y + 1.12, y + 1.18, 0.17, silver);
    suites(w, t0, t1, y + 1.18, y + storey, seed + k);
  }
}
/** Blue curtain wall with a paler band at each floor. */
function curtain(w: Wall, t0: number, t1: number, y0: number, storey: number, count: number): void {
  const { b } = w.m, y1 = y0 + storey * count, bays = Math.round((t1 - t0) / 1.05);
  w.rect(b.glass, t0, t1, y0, y1, blue, 0.04, 6);
  for (let k = 0; k < count; k++) w.rect(b.trim, t0, t1, y0 + k * storey, y0 + k * storey + 0.55, color(0x5f8797), 0.05);
  for (let i = 0; i <= bays; i++) { const t = t0 + (t1 - t0) * i / bays; w.rect(b.trim, t - 0.035, t + 0.035, y0, y1, silver, i % 2 ? 0.06 : 0.09); }
}
/** Projecting balcony with a glass guard. The front runs from t0 to t1. */
function balcony(m: Mass, [l, t, r, s]: Rect, y: number, sides: string): void {
  m.block(m.b.trim, [l, t, r, s], y - 0.18, y, slab);
  const guard = (rect: Rect) => m.block(m.b.glass, rect, y, y + 1.02, teal);
  if (sides.includes("S")) guard([l, s - 0.06, r, s]);
  if (sides.includes("N")) guard([l, t, r, t + 0.06]);
  if (sides.includes("W")) guard([l, t, l + 0.06, s]);
  if (sides.includes("E")) guard([r - 0.06, t, r, s]);
}
/** Paired windows in vertical strips of alternating panel. */
function strips(w: Wall, at: number[], width: number, y0: number, storey: number, count: number, tone = panel): void {
  for (const t of at) {
    w.rect(w.m.b.trim, t - 0.55, t, y0, y0 + storey * count, tone, 0.025);
    for (let k = 0; k < count; k++) w.glaze(t, t + width, y0 + k * storey + 0.45, y0 + k * storey + 2.5, { frame: silver, bars: [y0 + k * storey + 1], rim: 0.05 });
  }
}

function buildShell(b: EastBuckets, group: THREE.Group, terrain: Terrain): void {
  const m = mass(b, group, terrain, "w133938882"), white = color(0xdedfda), base = color(0x72757a), yellow = color(0xe0a62c), enamel = color(0xb8353a), seam = color(0xc2c4bf);
  // Shop
  m.walls(b.trim, [611.96, -475.28, 617.4, -463.33], -1, 3.8, white, { col: roofGrey, coping: white, rise: 0.12 });
  const e = m.wall("E", 617.4, -463.33), w = m.wall("W", 611.96, -475.28), s = m.wall("S", -463.33, 611.96), n = m.wall("N", -475.28, 617.4);
  for (const [wall, len] of [[e, 11.95], [w, 11.95], [s, 5.44], [n, 5.44]] as const) {
    wall.rect(b.trim, 0, len, -1, 0.2, base, 0.03);
    wall.joints(Array.from({ length: Math.floor(len / 1.2) - 1 }, (_, i) => 1.2 * (i + 1)), [2.6], 0, len, 0.2, 3.8, seam);
  }
  e.box(b.trim, -0.1, 12.05, 2.85, 3.62, 0.3, yellow);
  e.box(b.trim, -0.1, 2.2, 2.85, 3.62, 0.32, enamel);
  e.box(b.trim, 8.75, 12.05, 2.85, 3.62, 0.32, white);
  e.glaze(1.1, 3.8, 0.35, 2.6, { panes: 2, frame: silver, glass: color(0x6d8791) });
  e.door(4, 5.35, e.base(4.7), 2.35, silver, { double: true, glass: 0.88, frame: silver });
  e.glaze(5.55, 9.05, 0.35, 2.6, { panes: 3, frame: silver, glass: color(0x6d8791) });
  e.glaze(9.2, 10.7, 0.35, 2.6, { frame: silver, glass: color(0x6d8791) });
  w.door(0.65, 1.6, w.base(1.1), 2.1, base);
  w.repeat([3.5, 8.35], 1.45, 0.85, 2, { frame: silver, glass: DARK });
  s.glaze(2, 3.5, 1.3, 2.35, { frame: silver, glass: DARK });
  m.units(3.8, [[613.6, -470.6, 1.4, 3, 0.75]]);
  // Pump canopy on three columns
  const at = [621.7, -477.7, 645.2, -470.4] as Rect;
  m.block(b.trim, at, 4.75, 5.02, enamel);
  m.block(b.trim, at, 5.02, 5.75, yellow);
  m.cap(b.roof, at, 5.77, roofGrey);
  m.soffit(b.trim, at, 4.74, WHITE);
  for (const x of [626.3, 635.2, 644.1]) {
    m.block(b.trim, [x - 0.27, -474.3, x + 0.27, -473.76], -0.6, 4.75, WHITE);
    m.block(b.trim, [x - 0.55, -474.6, x + 0.55, -473.45], 4.5, 4.75, WHITE);
    m.block(b.trim, [x - 0.29, -474.32, x + 0.29, -473.74], 1.65, 1.95, enamel);
  }
  for (const x of [624.34, 633.32, 642.41]) {
    const y = m.wall("S", -474.02, x).base(0, 1.8);
    m.block(b.trim, [x - 2.1, -474.75, x + 1.15, -473.3], y - 0.2, y + 0.16, CONCRETE);
    m.block(b.trim, [x - 0.65, -474.42, x + 0.65, -473.62], y + 0.16, y + 2.15, DARK);
    m.block(b.trim, [x - 0.8, -474.48, x + 0.8, -473.56], y + 2.15, y + 2.4, enamel);
    m.block(b.trim, [x - 0.67, -474.44, x + 0.67, -473.6], y + 0.5, y + 0.95, navy);
    for (const [side, line] of [["S", -473.62], ["N", -474.42]] as const) {
      const f = m.wall(side, line, x);
      f.rect(b.glass, -0.45, 0.45, y + 1.45, y + 1.95, color(0x8fa3a6), 0.03);
      f.rect(b.trim, -0.5, 0.5, y + 1.05, y + 1.35, yellow, 0.03);
    }
    for (const u of [-1.95, 1]) m.post(x + u, -474.02, y, y + 1.05, 0.09, STEEL, 8);
    m.post(x - 2.7, -474.02, y - 0.2, y + 0.95, 0.27, DARK, 10);
  }
  // Car wash, open at both ends
  const wash = [613.6, -498.9, 636.5, -490.8] as Rect;
  for (const rect of [[613.6, -498.9, 636.5, -496.2], [613.6, -491.7, 636.5, -490.8]] as Rect[]) m.walls(b.trim, rect, -1, 3.75, white);
  m.block(b.trim, [613.6, -496.2, 636.5, -491.7], 2.95, 3.72, white);
  m.cap(b.roof, wash, 3.77, roofGrey);
  m.cap(b.trim, [613.6, -496.25, 636.5, -491.65], m.wall("S", -494, 613.6).base(11, 0), color(0x8b8c88));
  const south = m.wall("S", -490.8, 613.6), north = m.wall("N", -498.9, 636.5), out = m.wall("E", 636.5, -490.8), exit = m.wall("W", 613.6, -498.9);
  for (const wall of [south, north]) { wall.rect(b.trim, 0, 22.9, -1, 0.2, base, 0.03); wall.joints(Array.from({ length: 18 }, (_, i) => 1.2 * (i + 1)), [2.85], 0, 22.9, 0.2, 3.75, seam); }
  for (const [wall, l, r] of [[out, 0.9, 5.4], [exit, 2.7, 7.2]] as const) {
    wall.rect(b.trim, 0, l, -1, 0.2, base, 0.03);
    wall.rect(b.trim, r, 8.1, -1, 0.2, base, 0.03);
    wall.box(b.trim, l, r, 2.95, 3.72, 0.1, yellow);
    for (const t of [l + 0.2, r - 0.2]) wall.box(b.trim, t - 0.18, t + 0.18, -0.2, 2.75, -0.3, color(0x2b3448), -0.7);
  }
  out.box(b.trim, 0, 0.9, 2.95, 3.72, 0.1, navy);
  exit.box(b.trim, 7.2, 8.1, 2.95, 3.72, 0.1, navy);
  south.door(5.6, 6.6, south.base(6), 2.2, base);
  south.glaze(7.5, 15.35, 1.1, 2.5, { panes: 7, frame: silver, glass: color(0x7f98a0) });
  north.door(5.9, 6.9, north.base(6.4), 2.15, base);
  north.door(17.5, 18.5, north.base(18), 2.15, base);
  north.louver(11.3, 12.8, 1.95, 2.8);
  for (const [x, z] of [[637.3, -491.2], [637.3, -496.7], [612.8, -491.2], [612.8, -496.7]]) {
    const y = m.wall("S", z, x).base(0, 0);
    m.post(x, z, y - 0.2, y + 1, 0.11, color(0x3f6aa8), 8);
  }
  // A plain sign in the station's colours by the corner of Columbia
  const p = m.wall("S", -462.52, 656.41), y = p.base(0.75, 0);
  for (const t of [0.12, 1.36]) p.box(b.trim, t - 0.07, t + 0.07, y - 0.4, y + 2.6, 0.07, STEEL, -0.07);
  p.box(b.trim, 0, 1.48, y + 2.6, y + 5.5, 0.14, WHITE, -0.14);
  for (const face of [p, m.wall("N", -462.52, 657.89)]) for (const [y0, y1, col] of [[4.5, 5.42, yellow], [3.95, 4.42, enamel], [2.68, 3.1, navy]] as const) face.rect(b.trim, 0.06, 1.42, y + y0, y + y1, col, 0.16);
}

function build140(m: Mass): void {
  const { b } = m, dark = color(0x55575a), light = color(0x96989a), glass = color(0x3d4c54), pane = color(0x475862), frame = color(0x74787a), column = color(0xb4b6b4);
  const base = 3.65, storey = 4.57, top = base + storey * 3;
  m.walls(b.trim, [666, -491.5, 719, -464.5], base, top, dark, { col: roofGrey, coping: light, rise: 0.18 });
  m.walls(b.trim, [[666, -491.5], [666, -464.5], [692.4, -464.5], [692.4, -472.4], [710.2, -472.4], [710.2, -464.5], [719, -464.5], [719, -491.5]], -1.4, base, color(0x707374));
  m.walls(b.panel, [671.2, -485.1, 712.9, -476.8], top - 0.1, top + 2.2, dark, { col: roofGrey, coping: light });
  m.units(top + 2.2, [[677, -481, 4.8, 3.2, 0.9], [692, -481, 4.8, 3.2, 0.9], [706.5, -481, 4.8, 3.2, 0.9]]);
  /** Storeys from the ground up. G is a window, L and D are light and dark panels. */
  const patchwork = (w: Wall, t0: number, t1: number, rows: string[], seed: number) => rows.forEach((row, k) => {
    const step = (t1 - t0) / row.length, y = base + storey * k;
    [...row].forEach((kind, i) => {
      const l = t0 + i * step + 0.025, r = l + step - 0.05, pick = Math.abs(Math.sin(seed * 7.1 + i * 12.99 + k * 78.2) * 43758.5) % 1;
      w.rect(b.trim, l, r, y + 0.03, y + 1.27, kind === "L" && pick < 0.6 || pick < 0.28 ? light : dark, 0.04);
      if (kind === "G") {
        w.rect(b.glass, l, r, y + 1.32, y + 4.05, pick > 0.7 ? pane : glass, 0.05, 5);
        w.rect(b.trim, l, r, y + 1.76, y + 1.81, frame, 0.07);
      } else w.rect(b.trim, l, r, y + 1.32, y + 4.05, kind === "L" ? light : dark, 0.04);
      w.rect(b.trim, l, r, y + 4.1, y + storey - 0.02, pick > 0.75 || kind === "L" ? light : dark, 0.04);
    });
    for (let i = 0; i <= row.length; i++) w.rect(b.trim, t0 + i * step - 0.025, t0 + i * step + 0.025, y, y + storey, frame, 0.045);
  });
  const s = m.wall("S", -464.5, 666), e = m.wall("E", 719, -464.5), n = m.wall("N", -491.5, 719), w = m.wall("W", 666, -491.5);
  patchwork(s, 0, 26.4, ["GLLGGGGGLGGGGGLD", "GGGGLGGGGGLLGGGG", "LGGGGGLDGGGGGLGG"], 1);
  patchwork(s, 44.2, 53, ["GGGGG", "GLLGG", "GGGGL"], 2);
  patchwork(e, 0, 27, ["GGLLGGGGGDGGGGGLL", "GGGGGLGGGGGLLGGGG", "GDGGGGGDLGGGGGLGG"], 3);
  patchwork(n, 0, 53, ["GGGDLGGGGGLGGGGGLLGGGGGDGGGGGDLGG", "DGGGGGDGGGGGDLGGGGGLGGGGGLLGGGGGD", "GGLGGGGGLDGGGGGDGGGGGDLGGGGGLGGGG"], 4);
  patchwork(w, 0, 27, ["GGGGGDGGGGGDLGGGG", "GLGGGGGLDGGGGGDGG", "GGGLLGGGGGLGGGGGL"], 5);
  // Middle bay in white, carried over the entrance on round columns
  const bay = [692.4, -465, 710.2, -463.4] as Rect;
  m.walls(b.trim, bay, base, top, light, { col: roofGrey, coping: light, rise: 0.18 }, "N");
  m.soffit(b.trim, [692.4, -472.4, 710.2, -463.4], base, color(0x8a8783));
  const c = m.wall("S", -463.4, 692.4);
  for (let k = 0; k < 3; k++) {
    const y = base + storey * k;
    c.rect(b.trim, 0.2, 17.6, y, y + 1.25, WHITE, 0.03);
    c.glaze(0.2, 8.75, y + 1.3, y + 4.1, { panes: 5, bars: [y + 2.68], frame: DARK, glass: pane, rim: 0 });
    c.glaze(9, 17.6, y + 1.3, y + 4.1, { panes: 5, bars: [y + 2.68], frame: DARK, glass: pane, rim: 0 });
    c.rect(b.trim, 0.2, 17.6, y + 4.12, y + storey, light, 0.03);
  }
  for (const t of [0.1, 8.87, 17.7]) c.box(b.trim, t - 0.1, t + 0.1, base, top, 0.14, column);
  for (const x of [696.18, 701.03, 705.94]) m.post(x, -464.07, -1.2, base, 0.29, WHITE, 14);
  const entry = m.wall("S", -472.4, 692.4), jamb = m.wall("E", 692.4, -464.5), other = m.wall("W", 710.2, -472.4), white = color(0xdcdcd2);
  entry.glaze(0.1, 17.7, 0, 3.45, { panes: 11, bars: [2.3], frame: frame, glass });
  for (const [t, y] of [[5.6, 1.9], [10.35, 2.85]]) {
    entry.door(t, t + 1.4, 0, 2.2, white, { frame, out: 0.06 });
    entry.board(t + 0.7, y, 1.1, 0.6, sign("#33383c", [["140", 0.85]]), 0.2);
  }
  jamb.glaze(0.5, 7.5, 0, 3.4, { panes: 4, frame, glass });
  other.glaze(0.4, 7.4, 0, 3.4, { panes: 4, frame, glass });
  // Ground floor shopfront between light pilasters
  const shop = (wall: Wall, runs: [number, number][], doors: number[], piers: number[]) => {
    for (const [l, r] of runs) wall.glaze(l, r, -0.3, 3.4, { panes: Math.max(1, Math.round((r - l) / 1.8)), frame: DARK, glass, rim: 0.05 });
    for (const t of doors) wall.door(t, t + 1.6, wall.base(t + 0.8), 2.3, color(0x3e4447), { double: true, glass: 0.4 });
    for (const t of piers) wall.box(b.trim, t, t + 0.45, -1.3, base, 0.35, column);
  };
  shop(s, [[0.25, 26.2], [44.4, 52.8]], [], [3.85, 13.6, 22.25, 47.7]);
  shop(e, [[0.1, 7.15], [9.05, 23.4], [25.25, 26.9]], [7.3, 23.55], [7.75, 15.4, 22.3]);
  shop(n, [[0.1, 7.25], [9.2, 14.6], [18.3, 23.7], [25.6, 40.2], [42.1, 52.9]], [7.4, 16.6, 23.85, 40.35], []);
  shop(w, [[0.1, 7.15], [9.05, 23.4], [25.25, 26.9]], [7.3, 23.55], [4.3, 11.15, 18.85]);
}

/** 134B, with its stairs and balconies on the court side. 134A is its mirror image. */
function build134(m: Mass, flip: boolean): void {
  const { b } = m, shingle = color(0x57585b), siding = color(0xd2d2ca), dormer = color(0x4b4746), iron = color(0x3c3f42), trim = color(0xd8d2c2);
  const [l, t, r, s] = flip ? [770.6, -511.2, 781.85, -468.7] : [738.6, -510.4, 749.9, -467.9], long = 42.5;
  const court = flip ? l + 2.05 : r - 2.05, face = flip ? l : r, back = flip ? r : l;
  const low = 1.7, eave = 7.05, top = 9.9;
  const body: Rect = flip ? [court, t, r, s] : [l, t, court, s];
  const stairs = ([[0, 4.25], [27.9, 30.9]] as const).map(([p, q]): Rect => flip ? [l, s - q, court + 0.1, s - p] : [court - 0.1, s - q, r, s - p]);
  for (const rect of [body, ...stairs]) {
    m.walls(b.panel, rect, -1.9, low, splitface);
    m.walls(b.brick, rect, low, eave, tan);
  }
  for (const rect of [body, ...stairs]) m.cap(b.roof, rect, top + 0.02, roofGrey);
  /** Places something `at` metres from the south end on a long wall, whichever way the wall faces. */
  const wall = (side: "court" | "face" | "back"): { w: Wall; at: (t: number, width?: number) => number } => {
    const line = side === "court" ? court : side === "face" ? face : back, east = side === "back" ? flip : !flip;
    return east ? { w: m.wall("E", line, s), at: d => d } : { w: m.wall("W", line, t), at: (d, width = 0) => long - d - width };
  };
  const span = (f: ReturnType<typeof wall>, d0: number, d1: number, draw: (p: number, q: number) => void) => { const p = f.at(d0, d1 - d0); draw(p, p + d1 - d0); };
  const mansard = (w: Wall, p: number, q: number, ends = [0, 0]) => w.slope(b.roof, p, q, [[0, eave - 0.05], [0.45, eave - 0.05], [0.42, eave + 0.1], [0.02, top + 0.05], [0, top + 0.05]], shingle, ends);
  const window = (w: Wall, p: number, floors = "abc") => {
    if (floors.includes("a")) w.glaze(p + 0.15, p + 0.85, 0.8, 1.5, { frame: trim });
    for (const [k, y] of [["b", 2.4], ["c", 5.05]] as const) if (floors.includes(k)) { w.glaze(p, p + 1, y, y + 1.25, { frame: trim, bars: [y + 0.62] }); w.box(b.trim, p - 0.1, p + 1.1, y - 0.16, y - 0.06, 0.12, trim); }
    if (floors.includes("d")) {
      w.box(b.roof, p - 0.12, p + 1.12, eave + 0.25, eave + 2.4, 0.46, dormer);
      w.glaze(p + 0.18, p + 0.82, eave + 0.45, eave + 2.05, { frame: trim, bars: [eave + 1.25], out: 0.46 });
    }
  };
  const inner = wall("court"), outer = wall("face"), rear = wall("back");
  // Court side
  for (const [d0, d1] of [[4.25, 21.5], [37, long]]) span(inner, d0, d1, (p, q) => { inner.w.rect(b.siding, p, q, low, eave, siding, 0.03); mansard(inner.w, p, q); });
  for (const d of [5.5, 9, 12.45, 15.85, 19.3, 39.2]) window(inner.w, inner.at(d, 1), "abcd");
  for (const [d0, d1, first] of [[21.5, 27.9, 0], [30.9, 37, 1]] as const) span(inner, d0, d1, (p, q) => {
    inner.w.rect(b.brick, p, q, eave, top, tan, 0.02);
    [low, 4.4, eave].forEach((y, k) => {
      inner.w.box(b.trim, p + 0.1, q - 0.1, y - 0.16, y, 1.25, slab);
      const [a, c, d, e] = [inner.w.at(p + 0.15), inner.w.at(p + 0.15, 1.2), inner.w.at(q - 0.15, 1.2), inner.w.at(q - 0.15)];
      for (const [u, v] of [[a, c], [c, d], [d, e]] as const) addRail(b, u, v, m.floor + y, m.floor + y, 1.05, iron, 0.7);
      const near = (k === 1) !== (first === 1) ? 1.5 : 3.8;
      inner.w.door(p + near, p + near + 0.9, y, 2.1, k === 1 ? color(0xb9bcb8) : iron, { glass: 0.6 });
      inner.w.glaze(p + (near > 3 ? 2.1 : 3.3), p + (near > 3 ? 2.95 : 4.15), y + 1.05, y + 2, { frame: trim });
    });
    for (const t of [p + 0.09, q - 0.09]) inner.w.box(b.brick, t - 0.09, t + 0.09, -1.8, top, 1.28, tan);
  });
  for (const [d0, d1] of [[0, 4.25], [27.9, 30.9]]) span(outer, d0, d1, (p, q) => {
    const mid = (p + q) / 2, y = outer.w.base(mid);
    mansard(outer.w, p, q);
    for (const h of [3, 5.4]) outer.w.glaze(mid - 0.48, mid + 0.48, h, h + 1.25, { frame: trim, bars: [h + 0.62] });
    outer.w.box(b.trim, mid - 0.78, mid + 0.78, y, y + 2.35, 0.12, WHITE);
    outer.w.door(mid - 0.48, mid + 0.48, y, 2.05, color(0xd7d8d4), { glass: 0.55, frame: WHITE, out: 0.12 });
    outer.w.board(mid, y + 2.55, 0.7, 0.24, sign("#2f3336", [[flip ? "134A" : "134B", 0.9]]));
    for (const t of [mid - 1.15, mid + 1.15]) outer.w.box(b.panel, t - 0.13, t + 0.13, y - 0.4, y + 0.95, 1.2, splitface);
  });
  // Rear, facing away from the court
  for (const [d0, d1] of [[2.5, 18.1], [20.9, 36.8]]) span(rear, d0, d1, (p, q) => rear.w.rect(b.siding, p, q, low, eave, siding, 0.03));
  mansard(rear.w, 0, long);
  const columns = [0.95, 3.85, 6.85, 10, 13.2, 16.35, 19.5, 22.5, 25.75, 28.55, 31.65, 34.8, 37.9, 40.6];
  columns.forEach((d, i) => window(rear.w, rear.at(long - d - 1, 1), i === 7 || i === 13 ? "bc" : "abcd"));
  for (const d of [22.5, 40.6]) { const p = rear.at(long - d - 1, 1), y = rear.w.base(p + 0.5); rear.w.door(p, p + 0.95, y, 2.05, iron, { glass: 0.45 }); }
  span(rear, long - 25.55, long - 24.9, (p, q) => rear.w.box(b.brick, p, q, -1.9, top + 0.75, 0.5, tan));
  // South end with two balconies, and the north end
  const south = m.wall("S", s, l), north = m.wall("N", t, r), width = r - l;
  const mid = flip ? width - 5.9 : 5.9, deck = [low, 4.4];
  mansard(south, 0, width, [-1, -1]);
  for (const y of deck) {
    south.box(b.trim, mid - 2.35, mid + 2.35, y - 0.16, y, 1.15, slab);
    const [a, c, d, e] = [south.at(mid - 2.2), south.at(mid - 2.2, 1.05), south.at(mid + 2.2, 1.05), south.at(mid + 2.2)];
    for (const [u, v] of [[a, c], [c, d], [d, e]] as const) addRail(b, u, v, m.floor + y, m.floor + y, 1.05, iron, 0.6);
    south.glaze(mid - 0.78, mid + 0.78, y + 0.05, y + 2.15, { panes: 4, bars: [y + 0.7, y + 1.4], frame: trim });
  }
  for (const u of [-2.05, 2.05]) m.post(l + mid + u, s + 0.98, low, eave, 0.12, WHITE, 8);
  const from = flip ? 0 : 2.05;
  mansard(north, from, from + body[2] - body[0], [-1, -1]);
  const place = (d: number, wide: number) => flip ? width - d - wide : d;
  for (const d of [3.65, 6.95, 8.55]) window(north, place(d, 1), "bcd");
  { const p = place(5.75, 1), y = north.base(p + 0.5); north.door(p, p + 0.95, y, 2.05, iron, { glass: 0.45 }); }
  // Guards around the roof hatches
  for (const [d0, d1] of [[0.2, 4.1], [28, 30.8]]) {
    const z = [s - d0, s - d1], x = flip ? [l + 0.3, l + 3] : [r - 3, r - 0.3], p = [m.at(x[0], z[0]), m.at(x[1], z[0]), m.at(x[1], z[1]), m.at(x[0], z[1])];
    p.forEach((q, i) => addRail(b, q, p[(i + 1) % 4], m.floor + top, m.floor + top, 0.55, iron, 0.9));
  }
}

const shopfront = (w: Wall, l: number, r: number, y: number, h: number, frame = silver) =>
  w.glaze(l, r, y, y + h, { panes: Math.max(2, Math.round((r - l) / 1.05)), bars: [y + h * 0.36, y + h * 0.7], frame, glass: color(0x43504f), rim: 0.04 });

function buildHub(m: Mass): void {
  const { b } = m, base = 9.15, storey = 2.96, west = 802.5, split = 823.7, east = 841.3, n0 = -484.3, s0 = -463.4, court = HUB_COURT - m.floor, white = color(0xd9d9d4);
  const tower = base + storey * 6, wing = base + storey * 4;
  // Brick frame, with the passage left open
  m.walls(b.brick, [west, n0, 822.8, s0], -1.6, base, red);
  m.walls(b.brick, [831.1, n0, east, s0], -1.6, base, red);
  m.block(b.trim, [822.8, n0 + 0.15, 831.1, s0 - 0.15], 4.95, base, slate);
  m.soffit(b.trim, [822.8, n0, 831.1, s0], 4.94, color(0x9b9a94));
  m.block(b.brick, [822.8, s0 - 0.4, 831.1, s0], 8.65, base, red);
  m.block(b.brick, [822.8, n0, 831.1, n0 + 0.4], 8.65, base, red);
  m.walls(b.trim, [west, n0, split, s0], base, tower, white, { col: roofGrey, coping: white, rise: 0.4 });
  m.walls(b.trim, [split, n0, east, s0], base, wing, white, { col: roofGrey, coping: white, rise: 0.4 }, "W");
  // Setback top storey inside an open screen
  m.walls(b.panel, [806.7, n0 + 4, split - 0.3, s0 - 3.4], tower, tower + 2.9, white, { col: roofGrey });
  const posts: [number, number][] = [[west + 0.15, s0 - 0.15], [west + 0.15, n0 + 0.15], [split - 0.15, s0 - 0.15], [split - 0.15, n0 + 0.15]];
  for (const [u, v] of posts) m.block(b.trim, [u - 0.13, v - 0.13, u + 0.13, v + 0.13], tower, tower + 3.1, white);
  for (const v of [s0 - 0.15, n0 + 0.15]) m.block(b.trim, [west, v - 0.14, split, v + 0.14], tower + 2.9, tower + 3.15, white);
  for (const u of [west + 0.15, split - 0.15]) m.block(b.trim, [u - 0.14, n0, u + 0.14, s0], tower + 2.9, tower + 3.15, white);
  m.units(tower + 2.9, [[811, -478.6, 2.3, 3.2, 0.8], [813.2, -474.2, 1.9, 1.2, 0.6]]);
  m.units(wing, [[838, -472.4, 1.5, 1.4, 0.7]]);
  const s = m.wall("S", s0, west), n = m.wall("N", n0, east), e = m.wall("E", east, s0), w = m.wall("W", west, n0), up = m.wall("E", split, s0);
  // Tower: navy corner, grey suites and a blue curtain wall
  s.rect(b.trim, 0, 7.15, base, base + storey * 2, navy, 0.03);
  w.rect(b.trim, 9.4, 20.9, base, base + storey * 2, navy, 0.03);
  for (let k = 0; k < 2; k++) {
    s.repeat([0.65, 2.45, 4.25, 6], 1, base + k * storey + 0.4, base + k * storey + 2.45, { frame: silver, bars: [base + k * storey + 1], rim: 0.05 });
    w.repeat([10.7, 12.5, 14.3, 16.1, 17.9, 19.6], 1, base + k * storey + 0.4, base + k * storey + 2.45, { frame: silver, bars: [base + k * storey + 1], rim: 0.05 });
    suites(s, 7.3, 14.2, base + k * storey + 0.35, base + (k + 1) * storey, 3 + k);
  }
  curtain(s, 14.3, 21.2, base, storey, 6);
  curtain(w, 0.2, 9.4, base, storey, 6);
  curtain(n, 28.9, 38.7, base, storey, 6);
  n.rect(b.trim, 28.05, 28.85, base, tower, slate, 0.05);
  for (let k = 0; k < 6; k++) suites(n, 17.75, 27.9, base + k * storey + 0.3, base + (k + 1) * storey, 20 + k);
  for (let k = 2; k < 6; k++) {
    const y = base + k * storey;
    suites(s, 0.15, 14.1, y + 0.1, y + storey - 0.1, 30 + k);
    suites(w, 10.2, 20.75, y + 0.1, y + storey - 0.1, 40 + k);
    balcony(m, [west - 1.35, s0, 816, s0 + 1.35], y, "SEW");
    balcony(m, [west - 1.35, -473.6, west, s0], y, "NW");
    balcony(m, [813.6, n0 - 1.35, 823.3, n0], y, "NEW");
  }
  up.rect(b.trim, 0, 20.9, wing, tower, white, 0.02);
  // East wing
  galleries(s, 21.5, 38.4, base, storey, 4, 50);
  galleries(n, 0.4, 17.2, base, storey, 4, 60);
  for (const t of [2.75, 4.85, 15.05, 17.35]) strips(e, [t], 1.3, base, storey, 4, slate);
  // South shopfronts between the brick piers
  s.rect(b.trim, 0.7, 6.67, -1.2, 8.65, white, 0.03);
  s.rect(b.trim, 0.7, 6.67, 5.4, 8.65, slate, 0.05);
  s.repeat([1.25, 2.75, 4.25, 5.65], 0.8, 6.6, 8.2, { frame: WHITE, out: 0.03 });
  s.glaze(1.2, 1.95, 0.05, 5.25, { bars: [1.9, 3.6], frame: silver, out: 0.03 });
  s.glaze(3.8, 6.5, 2.35, 5.3, { panes: 2, bars: [3.8], frame: silver, out: 0.03 });
  s.door(3.9, 5.2, s.base(4.5), 2.25, color(0x8a8f92), { glass: 0.7, out: 0.05 });
  const shops: [number, number][] = [[7.67, 14.2], [15.1, 19.4], [29.3, 38.2]];
  shops.forEach(([l, r], i) => {
    s.rect(b.trim, l, r, -1.2, 0, color(0x8f887b), 0.03);
    suites(s, l, r, 6.35, 8.65, 70 + i, 0.02);
    s.rect(b.trim, l, r, 5.35, 6.35, WHITE, 0.05);
    if (i < 2) s.board((l + r) / 2, 5.85, (r - l) * 0.96, 0.92, (g, x, y) => {
      g.fillStyle = "#e8e7e2";
      g.fillRect(0, 0, x, y);
      ["#5c9a4a", "#3f63a8", "#d98232", "#b8353a"].forEach((c, k) => { for (const d of [0, 1]) { g.fillStyle = c; g.fillRect(d ? x - (k + 1) * y * 0.16 : k * y * 0.16, 0, y * 0.17, y); } });
    }, 0.1);
    shopfront(s, l + 0.05, r - 0.05, 0, 5.25);
    const c = i === 2 ? 33.6 : i ? 17.25 : 11;
    s.box(b.trim, c - 0.95, c + 0.95, 0, 1, 0.2, color(0xa88256));
    s.rect(b.trim, c - 0.95, c + 0.95, 1, 1.2, WHITE, 0.2);
    s.box(b.trim, c - 0.95, c + 0.95, 1.95, 2.35, 0.2, i === 2 ? WHITE : color(0xc79a62));
    const d = s.base(c + 1.6), door = c + (i === 1 ? 1.05 : 1.15);
    s.door(door, door + 0.95, d, 2.3, DARK, { glass: 0.86, out: 0.09 });
  });
  // Passage: glazing above the opening
  for (const [wall, l] of [[s, 20.3], [n, 10.2]] as const) suites(wall, l, l + 8.2, 7.3, 8.6, 80, -0.1);
  s.rect(b.glass, 20.3, 28.55, 6.35, 7.25, teal, -0.05, 5);
  for (const [side, line, at] of [["E", 822.8, s0], ["W", 831.1, n0]] as const) m.wall(side, line, at).rect(b.trim, 0.8, 20.1, -1, 4.9, color(0xb0ada4), 0.03);
  // East side: two rows of slim windows over brick
  e.rect(b.panel, 0.85, 20.5, 3.3, 8.65, panel, 0.03);
  for (const [l, r] of [[3, 4.1], [16.1, 17.3]]) e.rect(b.trim, l, r, 3.3, 8.65, slate, 0.05);
  for (const y of [3.4, 6.1]) e.repeat([1.45, 4.8, 7.4, 9.9, 13.05, 17.85, 19.35], 0.85, y + 0.05, y + 2.35, { frame: silver, bars: [y + 0.85], rim: 0.05, out: 0.03 });
  e.door(6.15, 7.2, e.base(6.7), 2.15, STEEL);
  e.louver(10.8, 12.3, 2.05, 2.7);
  // West side beside the lane
  w.rect(b.trim, 0.5, 9.6, -1.2, 8.6, white, 0.03);
  suites(w, 0.55, 9.55, 4, 6.2, 90, 0.03);
  suites(w, 0.55, 9.55, 6.35, 8.55, 91, 0.03);
  { const y = w.base(3.6); w.shutter(0.95, 6.5, y, y + 2.9, color(0x55595c), 12, [], 0.03); w.door(8.1, 9.1, w.base(8.6), 2.15, STEEL, { out: 0.03 }); }
  w.rect(b.panel, 10.25, 14.1, -1.2, 8.6, panel, 0.03);
  w.rect(b.trim, 11.6, 12.75, -1.2, 8.6, slate, 0.05);
  w.rect(b.panel, 14.65, 20, 3.75, 8.6, panel, 0.03);
  for (const y of [3.85, 6.2]) w.repeat([15.65, 17.65], 0.9, y + 0.05, y + 2.25, { frame: silver, bars: [y + 0.8], rim: 0.05, out: 0.03 });
  // Doors onto the court behind
  for (const [l, r] of [[0.4, 9.8], [18.9, 25.8]] as const) {
    n.rect(b.trim, l, r, court, 8.65, white, 0.03);
    for (const t of [l + 0.25, l + 4.55]) if (t + 3.9 < r + 1.5) {
      const q = Math.min(t + 3.9, r - 0.1);
      suites(n, t, q, 6.1, 8.55, 100 + t, 0.03);
      n.glaze(t, q, court, court + 3.6, { panes: 4, bars: [court + 2.45], frame: DARK, out: 0.03 });
      if (q - t > 2.6) n.door(t + 1.05, t + 2.85, court, 2.4, DARK, { double: true, glass: 0.85, out: 0.09 });
    }
  }
  n.rect(b.trim, 26, 38.4, 6.4, 8.55, white, 0.03);
  suites(n, 27.6, 37.4, 7.5, 8.4, 120, 0.03);
}

function buildStore(m: Mass): void {
  const { b } = m, pale = color(0xc7c7c1), black = color(0x2c2e30);
  m.walls(b.panel, [[802.7, -504.4], [802.7, -500.9], [809.5, -494.1], [815.3, -494.1], [815.3, -504.4]], -1.2, 7.1, pale, { col: roofGrey, coping: color(0xdcdcd6), rise: 0.2 });
  m.walls(b.panel, [810, -494.1, 815.3, -484.35], -1.2, 4.3, pale, { col: roofGrey, coping: color(0xdcdcd6), rise: 0.12 }, "NS");
  // The angled face carries the big shutter, the link the garage gate.
  const [a, c] = [[802.7, -500.9], [809.5, -494.1]], angle = Math.atan2(-(c[1] - a[1]), c[0] - a[0]), len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  const face = new Mass(b, m.group, m.terrain, { x: a[0], z: a[1], angle }, m.floor).wall("S", 0, 0);
  face.rect(b.trim, 0, len, -1.2, 7.1, slate, 0.03);
  { const y = face.base(len / 2); face.shutter(0.5, len - 0.5, y + 0.05, y + 3.9, black, 14, [], 0.03); }
  const gate = m.wall("W", 810, -494.1), y = gate.base(4.9);
  gate.rect(b.trim, 0, 9.75, 2.75, 4.3, slate, 0.03);
  gate.board(4.9, 3.5, 0.95, 0.95, sign("#6a6e70", [["P", 0.95, "#c9ccca"]]), 0.06);
  gate.shutter(0.4, 9.35, y, 2.65, color(0x55595c), 12, [], 0.03);
  m.wall("N", -504.4, 815.3).louver(4, 5.4, 4.6, 5.3);
}

/** Podium, west tower and the start of the next one, cut along the edge of the map. */
function build1309(m: Mass): void {
  const { b } = m, base = 10.2, storey = 2.96, white = color(0xd9d9d4), s0 = -523.4;
  const ring = PLANS["a04-130-9"].ring as [number, number][];
  m.walls(b.brick, ring, -2.4, base, red, { col: roofGrey, coping: red, rise: 0.15 });
  const s = m.wall("S", s0, 801.3), w = m.wall("W", 801.3, -544);
  const piers = [[0, 0.66], [7.35, 8], [14.35, 14.95], [20.05, 20.6], [25.6, 26.2], [32.7, 33.3], [38.05, 38.7], [45.8, 46.3], [52.3, 54.2]];
  const fascias = [0x6a6e70, 0x6a6e70, 0xe8e7e2, 0x33373a, 0xcf6334, 0xcf6334, 0x6a6e70, 0x6a6e70];
  fascias.forEach((fascia, i) => {
    const l = piers[i][1], r = piers[i + 1][0], c = (l + r) / 2;
    s.rect(b.trim, l, r, -2.2, 0, color(0x8f887b), 0.03);
    if (i > 2 && i < 6) for (const y of [4.55, 7.15]) {
      s.rect(b.glass, l, r, y + 0.1, y + 1.1, teal, 0.12, 5);
      s.box(b.trim, l, r, y - 0.02, y + 0.12, 0.14, white);
      suites(s, l, r, y + 1.15, y + 2.45, i * 3 + y);
    } else for (const y of [4.55, 7.15]) suites(s, l, r, y, y + 2.5, i * 3 + y);
    s.rect(b.trim, l, r, 3.55, 4.5, color(fascia), 0.04);
    if (i === 1 || i === 7) {
      s.rect(b.trim, l, r, 0, 3.55, white, 0.04);
      s.glaze(c - 1.95, c + 1.95, 0, 3.2, { panes: 4, bars: [2.3], frame: DARK, out: 0.04 });
      s.door(c - 0.95, c + 0.95, 0, 2.25, DARK, { double: true, glass: 0.85, out: 0.1 });
      return;
    }
    shopfront(s, l + 0.05, r - 0.05, 0, 3.45);
    s.box(b.trim, c - 0.9, c + 0.3, 0, 1, 0.2, color(0xa88256));
    s.door(c + 0.6, c + 1.55, 0, 2.2, DARK, { glass: 0.86, out: 0.1 });
  });
  w.rect(b.panel, 0.6, 10.2, 3.7, 9.7, panel, 0.03);
  for (const y of [3.8, 6.8]) curtain(w, 0.7, 10, y, 2.7, 1);
  w.rect(b.panel, 10.9, 20.1, 3.7, 9.7, panel, 0.03);
  w.rect(b.trim, 11.2, 12.4, 3.7, 9.7, slate, 0.05);
  for (const y of [3.9, 6.8]) w.repeat([14.7, 17.3], 0.95, y, y + 2.4, { frame: silver, bars: [y + 0.8], out: 0.03, rim: 0.05 });
  w.door(17, 18.05, w.base(17.5), 2.15, STEEL);
  // The towers repeat every storey. The second one is only seen from the street.
  const floors = 11, top = base + storey * floors;
  const towers: [[number, number][], number, number][] = [
    [[[801.7, -543.6], [801.7, -523.8], [822.9, -523.8], [822.9, -539.5], [815, -543.5]], 801.7, 822.9], [[[839.6, -531.4], [839.6, -523.8], [854.6, -523.8]], 839.6, 854.6]];
  for (const [outline, l, r] of towers) {
    m.walls(b.trim, outline, base, top, white, { col: roofGrey, coping: white, rise: 0.4 });
    const f = m.wall("S", -523.8, l), len = r - l;
    f.rect(b.trim, 0, Math.min(13.8, len), base, base + storey * 2, navy, 0.03);
    for (let k = 0; k < 2; k++) f.repeat([0.65, 2.45, 4.2, 6, 7.75, 9.4, 11.1, 12.75], 1, base + k * storey + 0.4, base + k * storey + 2.45, { frame: silver, bars: [base + k * storey + 1], rim: 0.05 });
    if (len > 20) curtain(f, 13.9, 21.1, base, storey, floors);
    for (let k = 2; k < floors; k++) {
      const y = base + k * storey;
      suites(f, 0.1, 13.8, y + 0.1, y + storey - 0.1, 130 + k);
      balcony(m, [l - 1.3, -523.8, l + 13.4, -522.45], y, "SEW");
      if (len > 20) {
        const side = m.wall("W", l, -543.6);
        suites(side, 9.6, 19.7, y + 0.1, y + storey - 0.1, 150 + k);
        balcony(m, [l - 1.3, -533.6, l, -523.8], y, "NW");
      }
    }
    if (len > 20) {
      const side = m.wall("W", l, -543.6), e = m.wall("E", r, -523.8);
      curtain(side, 0.2, 8.6, base, storey, floors);
      side.rect(b.trim, 8.6, 19.8, base, base + storey * 2, navy, 0.03);
      for (let k = 0; k < 2; k++) side.repeat([10, 11.7, 13.4, 15.1, 16.8, 18.4], 1, base + k * storey + 0.4, base + k * storey + 2.45, { frame: silver, bars: [base + k * storey + 1], rim: 0.05 });
      curtain(e, 0.2, 8, base + storey * 3 + 0.6, storey, floors - 4);
      m.walls(b.panel, [805.5, -538, 820, -527], top, top + 3, white, { col: roofGrey });
      m.units(top + 3, [[809, -533, 3.2, 2.4, 1.1]]);
    }
  }
  m.walls(b.trim, [[822.9, -539.5], [822.9, -523.8], [839.6, -523.8], [839.6, -531.4]], base, 19.4, white, { col: roofGrey, coping: white, rise: 0.4 }, "WE");
  galleries(m.wall("S", -523.8, 822.9), 0.1, 16.6, base, 3.05, 3, 170);
  for (const x of [828.8, 834]) m.block(b.trim, [x - 0.09, -526, x + 0.09, -525.8], 19.4, 22.2, slate);
  m.block(b.brick, [828.4, -527.4, 834.4, -524.6], 22.2, 22.4, red);
}

function build1302(m: Mass): void {
  const { b } = m, base = 10.1, storey = 3.05, top = 19.7, white = color(0xcfcfc8);
  const ring = PLANS["a04-130-2"].ring as [number, number][];
  m.walls(b.brick, ring, -2.8, base, red);
  m.walls(b.trim, ring, base, top - 0.4, white, { col: roofGrey, coping: white, rise: 0.4 });
  const n = m.wall("N", -505, 892.3), s = m.wall("S", -493.4, 834.3), w = m.wall("W", 834.3, -505), e = m.wall("E", 898, -493.4);
  // Shops along the pedestrian street. Positions are metres west of the border.
  const x = (px: number) => 892.3 - (900 - px / 18);
  const piers = ([[147, 158], [360, 370], [487, 497], [551, 560], [611, 621], [822, 832], [1032, 1042], [1172, 1183]] as const).map(([a, c]) => [x(a), x(c)]);
  const bays = [0x33373a, 0x33373a, 0x33373a, 0x6a6e70, 0x8c8f90, 0x8c8f90, 0x8c8f90];
  bays.forEach((fascia, i) => {
    const l = piers[i][1], r = piers[i + 1][0], c = (l + r) / 2;
    n.rect(b.trim, l, r, -2.4, 0, i > 3 ? white : color(0x8f887b), 0.03);
    for (const [y, k] of [[4.65, 0], [7.25, 1]]) {
      if (i < 6) {
        n.rect(b.glass, l, r, y + 0.1, y + 1.1, teal, 0.12, 5);
        n.box(b.trim, l, r, y - 0.04, y + 0.12, 0.14, white);
      }
      suites(n, l, r, y + (i < 6 ? 1.15 : 0), y + 2.4, 200 + i * 2 + k);
    }
    n.rect(b.trim, l, r, 3.6, 4.5, color(fascia), 0.04);
    shopfront(n, l + 0.05, r - 0.05, 0, 3.5);
    if (r - l < 3.2) n.door(c - 0.85, c + 0.85, 0, 2.3, DARK, { double: true, glass: 0.85, out: 0.1 });
    else if (i > 3) n.door(c - 1, c + 1, 0, 2.4, DARK, { double: true, glass: 0.85, out: 0.1 });
    else { n.box(b.trim, c - 0.9, c + 0.7, 0, 1, 0.2, color(0xa88256)); n.door(c + 1, c + 1.95, 0, 2.2, DARK, { glass: 0.86, out: 0.1 }); }
  });
  galleries(n, 0.1, 57.9, base, storey, 3, 220);
  for (const px of [227, 391, 555, 708, 861, 1037, 1181]) n.box(b.trim, x(px) - 0.2, x(px) + 0.2, base, top - 0.4, 0.22, slab);
  // Lane side in grey panel, with strips of paired windows above
  const rear = [[0.35, 8], [8.5, 19.7], [20.2, 31], [31.5, 38.4], [38.8, 45.7], [46.2, 57.2], [57.6, 63.4]];
  rear.forEach(([l, r], i) => {
    s.rect(b.panel, l, r, 0.2, 9.7, panel, 0.03);
    if (i === 2 || i === 6) { for (const y of [3.8, 6.7]) suites(s, l + 0.1, r - 0.1, y, y + 2.75, 240 + i + y, 0.03); }
    else for (let t = l + 0.7; t + 1 < r; t += 1.62) for (const y of [3.7, 6.5]) s.glaze(t, t + 0.95, y, y + 2.2, { frame: silver, bars: [y + 0.75], rim: 0.05, out: 0.03 });
    for (let t = l + 0.9; t + 0.9 < r; t += 3.1) s.glaze(t, t + 0.9, 0.35, 2.7, { panes: 2, frame: silver, out: 0.03 });
  });
  s.rect(b.trim, 0, 63.7, base, top - 0.4, color(0xa3a6a5), 0.02);
  for (let t = 0.75; t < 62.6; t += 2.05) strips(s, [t], 1.25, base, storey, 3, Math.round(t / 2.05) % 4 ? panel : slate);
  for (const t of [34.1, 59.7]) s.door(t, t + 1, s.base(t + 0.5), 2.1, STEEL);
  for (const [f, len] of [[w, 11.6], [e, 8.8]] as const) {
    f.rect(b.panel, 0.4, len / 2 - 0.2, 3.7, 9.6, panel, 0.03);
    f.rect(b.panel, len / 2 + 0.2, len - 0.4, 3.7, 9.6, panel, 0.03);
    for (const y of [3.9, 6.8]) for (const t of [len * 0.22, len * 0.7]) f.glaze(t, t + 0.85, y, y + 2.3, { frame: silver, bars: [y + 0.8], rim: 0.05, out: 0.03 });
    f.rect(b.trim, 0.2, 1.7, base, top - 0.4, slate, 0.03);
    for (const t of [2.7, 4.4, 6, 7.4]) strips(f, [t], 1, base, storey, 3);
    f.door(len - 2.3, len - 1.3, f.base(len - 1.8), 2.1, STEEL);
  }
  m.walls(b.panel, [864.3, -503, 867.5, -499], top - 0.4, top + 2, white, { col: roofGrey });
  m.units(top - 0.4, [[869, -501, 1.6, 2, 0.8], [848, -499, 2, 1.6, 0.7]]);
}

export function buildA04East(b: EastBuckets, group: THREE.Group, terrain: Terrain): void {
  buildShell(b, group, terrain);
  build140(mass(b, group, terrain, "w170098021"));
  build134(mass(b, group, terrain, "w133938877"), false);
  build134(mass(b, group, terrain, "w133938879"), true);
  buildHub(mass(b, group, terrain, "w693974822"));
  buildStore(mass(b, group, terrain, "a04-hub-store"));
  build1309(mass(b, group, terrain, "a04-130-9"));
  build1302(mass(b, group, terrain, "a04-130-2"));
}
