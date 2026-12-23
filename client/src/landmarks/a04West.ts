import type * as THREE from "three";
import { PLANS } from "../a04Site";
import type { Terrain } from "../terrain";
import { addSoffit, color } from "./a05Shell";
import { CONCRETE, DARK, Mass, sign, STEEL, type Wall } from "./a04Walls";
import type { EastBuckets } from "./eastShared";

// Offices and shops between the railway and 140 Columbia. 160, 156 and 368
// follow the Hanzpo elevations, FleetComplete and Lakes Software Street View.

const mass = (b: EastBuckets, group: THREE.Group, terrain: Terrain, id: string) => new Mass(b, group, terrain, PLANS[id].plot, PLANS[id].floor);
const roofGrey = color(0x66686a);

/** Man doors and overhead doors that stand at the level of the yard. */
function yardDoor(w: Wall, t0: number, t1: number, col: THREE.Color, h = 2.1, glass = 0.4): void { w.door(t0, t1, w.base((t0 + t1) / 2), h, col, { glass }); }
function yardShutter(w: Wall, t0: number, t1: number, h: number, col: THREE.Color, sections = 6, lights: number[] = []): void {
  const y = w.base((t0 + t1) / 2);
  w.shutter(t0, t1, y, y + h, col, sections, lights);
}

function build160(m: Mass): void {
  const { b } = m, black = color(0x3d3f41), blue = color(0x35569c), grey = color(0x6f7274), buff = color(0xbab19f), brown = color(0x6d625a), pale = color(0xc9c5b6);
  m.walls(b.siding, [464.41, -489, 487.19, -469.13], -1.2, 3.6, black);
  m.cap(b.roof, [464.1, -489.1, 487.5, -468.8], 5.28, roofGrey);
  // Deep fascia with a sloping underside.
  const front = m.wall("S", -469.13, 464.41), east = m.wall("E", 487.19, -469.13), west = m.wall("W", 464.41, -489), rear = m.wall("N", -489, 469.3);
  const fascia: [number, number][] = [[0, 3.6], [0.45, 4.2], [0.45, 5.32], [0, 5.32]];
  front.slope(b.trim, 0, 22.78, fascia, color(0x35373a), [-1, -1]);
  east.slope(b.trim, 0, 19.87, fascia, color(0x35373a), [-1, 0]);
  west.slope(b.trim, 0, 19.87, fascia, color(0x35373a), [-1, -1]);
  rear.slope(b.trim, 0, 4.89, fascia, color(0x35373a), [0, -1]);
  const hexagon = (g: CanvasRenderingContext2D, w: number, h: number) => {
    g.fillStyle = "#33508f";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#e2a83a";
    g.beginPath();
    for (const [x, y] of [[0.02, 0.5], [0.24, 0.03], [0.76, 0.03], [0.98, 0.5], [0.76, 0.97], [0.24, 0.97]]) g.lineTo(w * x, h * y);
    g.fill();
  };
  front.board(3, 1.6, 3.2, 2.45, hexagon);
  front.board(7.25, 1.6, 3.2, 2.45, hexagon);
  front.rect(b.trim, 10.4, 22.76, -0.05, 3.58, grey);
  for (const [l, r] of [[12.1, 13.4], [17.4, 18.85], [22, 22.76]]) front.box(b.trim, l, r, -0.05, 3.58, 0.1, blue);
  front.glaze(13.55, 17.25, 1.1, 2.65, { panes: 3 });
  front.glaze(18.95, 21.9, 1.1, 2.65, { panes: 3 });
  front.door(10.6, 11.75, 0, 2.15, color(0xd9d8d2), { glass: 0.55 });
  front.glaze(10.6, 11.75, 2.35, 2.9);
  front.box(b.trim, 10.3, 12, -0.6, 0, 1.15, CONCRETE);
  yardDoor(east, 2.7, 3.6, black);
  for (const t of [4.55, 9.45, 14.35]) yardShutter(east, t, t + 3.85, 3.85, brown, 8);
  for (const t of [2.3, 7.6, 12.8]) west.glaze(t, t + 3.5, 1.45, 3.05, { panes: 3 });
  // Workshop with six bays on each side
  m.walls(b.brick, [469.3, -530.4, 487.19, -489], -1.4, 5.15, buff, { col: roofGrey, coping: color(0xa9aaa6), rise: 0.22 }, "S");
  for (const w of [m.wall("E", 487.19, -489), m.wall("W", 469.3, -530.4)]) for (let i = 0; i < 6; i++) {
    yardShutter(w, 1.7 + 6.6 * i, 5.95 + 6.6 * i, 4.1, pale, 6, [2, 3]);
    if (i < 5) yardDoor(w, 6.4 + 6.6 * i, 7.4 + 6.6 * i, DARK);
  }
  const north = m.wall("N", -530.4, 487.19);
  yardDoor(north, 3.6, 4.6, DARK);
  yardShutter(north, 8.9, 13.35, 4.3, brown, 8);
  m.units(5.28, [[473.8, -477.3, 1.9, 1.9, 0.85]]);
  m.units(5.15, [[478.1, -520.6, 1.6, 1.1, 0.75], [478.1, -510.6, 1.6, 1.1, 0.75], [478.1, -500.9, 1.6, 1.1, 0.75]]);
  front.box(b.trim, 7.5, 9.2, front.base(8.3) - 0.1, front.base(8.3) + 1.55, 1.1, color(0x7d8385), 0.35);
}

function build156(m: Mass): void {
  const { b } = m, precast = color(0xc6baa4), joint = color(0xa89d89), glass = color(0x3f4c55), brown = color(0x6b5f55), pale = color(0xc2beb2);
  const top = 7.6, low = 5.7, roof = { col: roofGrey, coping: precast, rise: 0.12 };
  m.walls(b.trim, [[529.5, -494.25], [529.5, -470.4], [536.1, -470.4], [536.1, -467.5], [566.3, -467.5], [566.3, -494.25]], -1.4, top, precast, roof);
  m.walls(b.trim, [522.4, -553.4, 567.7, -494.25], -1.6, low, precast, roof);
  // Ribbon windows in five bays on the front, three on each side
  const wide = { panes: 3, glass }, south = m.wall("S", -467.5, 536.1), east = m.wall("E", 566.3, -467.5), west = m.wall("W", 529.5, -494.25);
  for (const y of [0.63, 4.4]) {
    south.repeat([0, 1, 2, 3, 4].map(i => 2.05 + 5.72 * i), 4.65, y, y + 1.57, wide);
    east.repeat([7.15, 13.85, 20.55], 5.65, y, y + 1.57, wide);
    west.repeat([0.5, 5.55, 10.5], 3.95, y, y + 1.57, wide);
  }
  south.joints([1.35, 7.1, 12.8, 18.5, 24.2], [3.45], 0, 30.2, 0, top, joint);
  east.joints([6.2, 13.3, 20, 26.6], [3.45], 0, 26.75, 0, top, joint);
  west.joints([5, 10], [3.45], 0, 14.95, 0, top, joint);
  east.glaze(0.35, 4.9, 0, 6, { panes: 3, bars: [2, 4], glass });
  // Entrance pavilion on two piers, glazed on both open sides
  for (const [t, u] of [[-470.4, -467.1], [-479.3, -477.9]] as const) m.block(b.trim, [526.4, t, 527.75, u], -1.4, 6.75, precast);
  m.block(b.trim, [526.4, -479.3, 537.7, -467.1], 6.7, 7.85, precast);
  m.soffit(b.trim, [527.75, -477.9, 536.1, -467.6], 6.69, color(0xd8d2c4));
  const ring = m.ring([526.3, -479.4, 537.8, -467]), peak = m.p(532.05, 12, -473.2), skin = color(0x8b9698);
  for (let i = 0; i < 4; i++) {
    const [p, q] = [ring[i], ring[(i + 1) % 4]], y = m.floor + 7.86, at = (s: number, t: number): [number, number, number] => {
      const e = p[0] + (q[0] - p[0]) * s, n = p[1] + (q[1] - p[1]) * s;
      return [e + (peak[0] - e) * t, y + (peak[1] - y) * t, -n + (peak[2] + n) * t];
    };
    b.roof.tri(at(0, 0), at(1, 0), peak, skin);
    // Glazing bars run from the eave to the peak, with two rings between them.
    const nudge = ([x, h, z]: [number, number, number]): [number, number, number] => [x, h + 0.05, z];
    for (const s of [0, 1 / 3, 2 / 3]) b.trim.quad(nudge(at(s, 0)), nudge(at(s + 0.012, 0)), nudge(at(s + 0.012, 0.98)), nudge(at(s, 0.98)), STEEL);
    for (const t of [0.25, 0.5, 0.75]) b.trim.quad(nudge(at(0, t)), nudge(at(1, t)), nudge(at(1, t + 0.012)), nudge(at(0, t + 0.012)), STEEL);
  }
  const entry = m.wall("S", -470.4, 529.5), side = m.wall("W", 529.5, -477.9);
  entry.glaze(0.12, 6.5, 0, 6.6, { panes: [1.55, 3.6, 5.05], bars: [2.3, 4.9], glass });
  entry.door(1.68, 3.48, 0, 2.2, color(0x5b6970), { double: true, glass: 0.85, out: 0.06 });
  entry.board(2.58, 2.95, 1.9, 1.1, sign("#33373b", [["156", 0.72]], "#f2f1ec", "bold $ Georgia, serif"), 0.16);
  side.glaze(0.2, 7.3, 0.7, 6.6, { panes: 4, bars: [2.6, 4.9], glass });
  for (const [l, r] of [[527.75, 529.92], [534.07, 536.1]]) m.block(b.trim, [l, -470.4, r, -467.1], -1.4, 0, brown);
  m.block(b.trim, [527.75, -477.9, 529.5, -470.4], -1.4, 0, brown);
  // Long rear wing
  const back = { panes: 3, bars: [0.55], glass }, e = m.wall("E", 567.7, -494.25), n = m.wall("N", -553.4, 567.7), w = m.wall("W", 522.4, -553.4);
  e.repeat([0.7, 6.6, 18.45, 30.3, 42.1], 4.5, 0.05, 3.1, back);
  for (const t of [26.1, 55.7]) yardDoor(e, t, t + 1.02, pale);
  for (const t of [14.2, 37.9, 49.7]) e.louver(t, t + 1.2, 2.8, 3.4);
  for (const t of [2.3, 41.9]) yardDoor(n, t, t + 1.05, pale);
  for (const t of [17.95, 23.6, 29.25]) yardShutter(n, t, t + 3.7, 3.8, brown, 7);
  for (const t of [13.5, 36.2]) n.louver(t, t + 1.2, 3, 3.6);
  for (const t of [2.4, 26.1, 55.7]) yardDoor(w, t, t + 1.05, pale);
  for (const t of [6.9, 12.85, 36.5, 42.45]) yardShutter(w, t, t + 3.9, 3.7, color(0xb9b7ae), 6, [2, 3]);
  w.louver(49.7, 50.9, 2.7, 3.3);
  const box = w.base(53.6);
  w.box(b.trim, 52.8, 54.5, box - 0.1, box + 1.5, 1.4, color(0x5f6668), 0.4);
  const ret = m.wall("S", -494.25, 522.4), sill = ret.base(3.2);
  ret.door(2.5, 3.95, sill, 2.3, color(0x47525a), { double: true, glass: 0.45 });
  for (const [wall, length] of [[e, 59.15], [w, 59.15], [n, 45.3]] as const)
    wall.joints(Array.from({ length: Math.floor(length / 5.92) }, (_, i) => 5.92 * (i + 1) - 0.05), [4.4], 0, length, -0.9, low, joint);
  m.units(low, [[542.9, -544.3, 4.2, 4, 1.45], [542.3, -523.9, 3.6, 3.5, 1.4], [542.7, -504.3, 3.5, 3.4, 1.4], [540.8, -496.4, 4.2, 2.9, 1.3], [550.9, -496.4, 4.2, 2.9, 1.3]]);
  m.units(top, [[547.6, -489.7, 2.1, 1.5, 0.9]]);
}

function build368(m: Mass): void {
  const { b } = m, brick = color(0x9c5f50), block = color(0xb7b6b0), base = color(0x5d5853), brown = color(0x6a4438), shade = color(0x54423b), door = color(0x7a5244), steel = color(0x6b645f);
  const ell: [number, number][] = [[612.15, -542.4], [612.15, -525.13], [639.3, -525.13], [639.3, -507.76], [656.6, -507.76], [656.6, -542.4]];
  m.walls(b.brick, ell, -1, 5.25, brick, { col: roofGrey, coping: color(0x55504c), rise: 0.12 }, "NE");
  m.walls(b.panel, ell, -1, 5.25, block, undefined, "SW");
  const court = m.wall("S", -525.13, 612.15), inner = m.wall("W", 639.3, -525.13), end = m.wall("S", -507.76, 639.3), outer = m.wall("W", 612.15, -542.4), e = m.wall("E", 656.6, -507.76), n = m.wall("N", -542.4, 656.6);
  for (const [w, len] of [[court, 27.15], [inner, 17.37], [end, 17.3], [outer, 17.27]] as const) w.rect(b.trim, 0, len, -1, 0.05, base);
  // Brown mansard around the two inner walls
  const hood: [number, number][] = [[0, 2.75], [0.9, 2.75], [0.9, 3.4], [0, 4.9]];
  court.slope(b.roof, 0, 27.15, hood, brown, [0, 1]);
  inner.slope(b.roof, 0, 17.37, hood, brown, [1, 0]);
  court.box(b.trim, 0, 26.25, 2.75, 3.4, 0.93, shade, 0.88);
  inner.box(b.trim, 0.9, 17.37, 2.75, 3.4, 0.93, shade, 0.88);
  const glazed = { double: true, glass: 0.8 }, green = color(0x3c5550);
  court.door(5.15, 6.9, court.base(6), 2.4, green, glazed);
  court.glaze(8.2, 9.6, 0.1, 2.6);
  court.glaze(13.1, 15.7, 1.05, 1.95, { panes: 2 });
  court.door(17.5, 19.1, court.base(18.3), 2.3, green, glazed);
  court.glaze(23.2, 24.3, 0.1, 2.6);
  inner.door(3.4, 4.75, inner.base(4), 2.3, green, glazed);
  const poster = (w: number) => (g: CanvasRenderingContext2D, x: number, y: number) => {
    const count = Math.round(w / 0.45);
    for (let i = 0; i < count; i++) {
      g.fillStyle = ["#d9b48f", "#3f7d74", "#c9a27c"][i % 3];
      g.fillRect(x * i / count, 0, x / count + 1, y);
      g.fillStyle = "#efeae0";
      g.beginPath();
      g.arc(x * (i + 0.5) / count, y * 0.42, y * 0.26, 0, Math.PI * 2);
      g.fill();
    }
  };
  for (const [l, r, panes] of [[7.75, 10.35, 2], [11.15, 15.85, 3]]) {
    inner.glaze(l, r, 0.35, 2.6, { panes });
    inner.board((l + r) / 2, 0.85, r - l, 0.95, poster(r - l), 0.12);
  }
  outer.glaze(12.3, 13.4, 0.1, 2.4);
  outer.glaze(14.75, 15.85, 0.1, 2.4);
  end.glaze(5.35, 10.9, 1.15, 2.5, { panes: 4 });
  for (const t of [0.9, 7.8, 14.7, 21.7, 28.6]) yardDoor(e, t, t + 1.02, door, 2.1, 0);
  for (const t of [2.1, 9, 22.9, 29.8]) yardShutter(e, t, t + 3.45, 3.4, steel, 8);
  for (const t of [1.1, 8.5, 16, 23.4, 30.8, 38.2]) yardDoor(n, t, t + 1.02, door, 2.1, 0);
  for (const t of [2.4, 9.8, 24.6, 32]) yardShutter(n, t, t + 3.45, 3.4, steel, 8);
  const joint = color(0x9a9993);
  e.joints([5.75, 17.3, 23, 28.8].map(t => t - 0.03), [4], 0, 34.64, -0.3, 5.25, joint);
  n.joints([6.35, 19, 38.05], [4], 0, 44.45, -0.3, 5.25, joint);
  m.units(5.25, [[618.2, -537, 1.8, 1.3, 0.65], [630.4, -537, 1.8, 1.3, 0.65], [642, -537, 1.8, 1.3, 0.65], [652.7, -537, 1.8, 1.3, 0.65], [647.9, -517.2, 2.5, 1.9, 1]]);
}

function buildFleet(m: Mass): void {
  const { b } = m, white = color(0xe2e1da), grey = color(0x6d7073), red = color(0x7c2f35), brick = color(0x7a5146), glass = color(0x414b56), deck = color(0xb9b5ab);
  const top = 15, band = 5.1, storeys = [5.6, 9.15, 12.65];
  const bay = (panes: number, y: number) => ({ panes, bars: [y + 0.5], frame: red, glass, rim: 0.06 });
  // Tower: grey piers and corners between white bands, with a rounded parapet
  m.walls(b.trim, [-2, -34.4, 35.8, -5.3], -1.2, top, white, { col: roofGrey });
  const faces = [[m.wall("S", -5.3, -2), 37.8, 5], [m.wall("E", 35.8, -5.3), 29.1, 4], [m.wall("N", -34.4, 35.8), 37.8, 5], [m.wall("W", -2, -34.4), 29.1, 4]] as const;
  for (const [w, len, count] of faces) {
    const pitch = len / count;
    for (let i = 0; i < count; i++) {
      const l = i * pitch + 1.35, r = (i + 1) * pitch - 1.35;
      for (const y of storeys) w.glaze(l, r, y, y + 1.85, bay(4, y));
      if (i) w.box(b.trim, i * pitch - 0.62, i * pitch + 0.62, 0, top - 1.05, 0.14, grey);
    }
    for (const t of [0, len]) w.box(b.trim, t - (t ? 0.55 : -0.02), t + (t ? -0.02 : 0.55), 0, top - 1.05, 0.12, grey);
    w.slope(b.trim, 0, len, [[0, top - 1.05], [0.16, top - 1.05], [0.16, top - 0.1], [0.04, top + 0.22], [-0.45, top + 0.22], [-0.45, top - 0.05]], white, [-1, -1]);
    for (const y of [7.95, 11.5]) w.rect(b.trim, 0.6, len - 0.6, y - 0.02, y + 0.02, color(0xc3c2bb), 0.02);
  }
  // Ground floor: brick sill, tall red windows and a deep grey fascia
  const ground = (w: Wall, len: number, windows: [number, number][]) => {
    w.rect(b.trim, 0, len, 0.35, 0.95, brick, 0.05);
    for (const [l, r] of windows) w.glaze(l, r, 1, 3.1, { panes: Math.round((r - l) / 0.95), bars: [2.35], frame: red, glass, rim: 0.06 });
  };
  const fascia = (w: Wall, len: number, trim: [number, number]) => w.slope(b.trim, 0, len, [[0, 3.3], [0.35, 3.3], [0.35, band + 0.1], [0, band + 0.1]], grey, trim);
  const roofed = { col: roofGrey };
  m.walls(b.trim, [0.3, -5.3, 13, 0], -1.2, band, white, roofed, "N");
  const front = m.wall("S", 0, 0.3), frontWest = m.wall("W", 0.3, -5.3), jamb = m.wall("E", 13, 0);
  ground(front, 12.7, [[0.9, 5.9], [7, 12]]);
  fascia(front, 12.7, [-1, 0]);
  fascia(frontWest, 5.3, [0, -1]);
  jamb.glaze(1, 4.3, 0.3, 3, { panes: 3, frame: red, glass });
  m.walls(b.trim, [10.5, -43, 44.5, -34.4], -1.2, band, white, roofed, "S");
  m.walls(b.trim, [35.8, -34.4, 44.5, -30.2], -1.2, band, white, roofed, "NW");
  const north = m.wall("N", -43, 44.5), side = m.wall("E", 44.5, -30.2), northWest = m.wall("W", 10.5, -43);
  ground(north, 34, [[0.9, 4.7], [7.2, 11], [12.6, 16.4], [18, 21.8], [23.4, 27.2], [28.8, 32.6]]);
  north.door(5.3, 6.3, 0, 2.3, color(0x4a5157), { glass: 0.7 });
  fascia(north, 34, [-1, -1]);
  fascia(side, 12.8, [0, -1]);
  fascia(northWest, 8.6, [-1, 0]);
  // Two rounded greenhouse bays on the east side
  for (const t of [1, 7]) {
    const arc = Array.from({ length: 7 }, (_, i): [number, number] => { const a = i / 6 * Math.PI / 2; return [0.05 + 1.15 * Math.cos(a), 1.75 + 1.4 * Math.sin(a)]; });
    side.box(b.trim, t, t + 5, -1, 0.7, 1.3, white);
    side.rect(b.glass, t + 0.1, t + 4.9, 0.7, 1.75, glass, 1.2, 5);
    for (let i = 1; i < arc.length; i++) b.glass.quad(side.p(t, arc[i - 1][1], arc[i - 1][0]), side.p(t + 5, arc[i - 1][1], arc[i - 1][0]), side.p(t + 5, arc[i][1], arc[i][0]), side.p(t, arc[i][1], arc[i][0]), glass, 2, 0.3);
    for (const end of [0, 5]) for (let i = 1; i < arc.length; i++) {
      const p = side.p(t + end, 0.7, 0.05), q = side.p(t + end, arc[i - 1][1], arc[i - 1][0]), r = side.p(t + end, arc[i][1], arc[i][0]);
      if (end) b.glass.tri(p, q, r, glass); else b.glass.tri(p, r, q, glass);
    }
    for (const end of [0, 5]) { const l = side.p(t + end, 0.7, 0.05), c = side.p(t + end, 0.7, 1.2), d = side.p(t + end, 1.75, 1.2); if (end) b.glass.tri(l, c, d, glass); else b.glass.tri(l, d, c, glass); }
    for (let k = 0; k <= 5; k++) {
      side.box(b.trim, t + k - 0.04, t + k + 0.04, 0.7, 1.75, 1.25, STEEL, 1.18);
      for (let i = 1; i < arc.length; i++) {
        const f = (o: number, s: number) => side.p(t + k + s, arc[o][1] + 0.03, arc[o][0] + 0.04);
        b.trim.quad(f(i - 1, -0.04), f(i - 1, 0.04), f(i, 0.04), f(i, -0.04), STEEL);
      }
    }
    side.box(b.trim, t, t + 5, 1.71, 1.79, 1.26, STEEL, 1.16);
  }
  // Porches: a rounded grey canopy on a column over the entrance
  const rounded = (l: number, t: number, r: number, s: number, corners: string): [number, number][] => {
    const out: [number, number][] = [], q = 3.6, turn = (cu: number, cv: number, from: number) => { for (let i = 0; i <= 6; i++) { const a = (from + i / 6) * Math.PI / 2; out.push([cu + q * Math.cos(a), cv + q * Math.sin(a)]); } };
    out.push([l, t]);
    if (corners.includes("w")) for (let i = 0; i <= 6; i++) { const a = Math.PI - i / 6 * Math.PI / 2; out.push([l + q + q * Math.cos(a), s - q + q * Math.sin(a)]); } else out.push([l, s]);
    if (corners.includes("e")) { const from = out.length; turn(r - q, s - q, 0); out.splice(from, 7, ...out.slice(from).reverse()); } else out.push([r, s]);
    out.push([r, t]);
    return out;
  };
  for (const [ring, c] of [[rounded(13, -5.3, 23.1, 0.35, "e"), [20.6, -1.5]], [rounded(35.8, -30.2, 44.85, -22.1, "e"), [42.4, -24.2]]] as const) {
    const world = ring.map(([u, v]) => m.at(u, v)), rect = ring as [number, number][];
    m.walls(b.trim, rect, 3.3, band + 0.1, grey, { col: roofGrey });
    soffit(m, world, 3.3, deck);
    m.post(c[0], c[1], -1, 3.3, 0.27, grey, 12);
    m.post(c[0], c[1], -1, 0.35, 0.42, grey, 12);
  }
  const entry = m.wall("S", -5.3, 13), porch = m.wall("E", 35.8, -22.1), wing = m.wall("S", -30.2, 35.8);
  entry.glaze(0.6, 9.4, 0, 3.05, { panes: [1.8, 3, 4.4, 5.8, 7, 8.2], bars: [2.35], frame: DARK, glass });
  entry.door(3.05, 4.35, 0, 2.3, DARK, { glass: 0.85, out: 0.06 });
  entry.door(4.45, 5.75, 0, 2.3, DARK, { glass: 0.85, out: 0.06 });
  porch.glaze(1.2, 7.4, 0, 3.05, { panes: [2.4, 3.6, 5, 6.2], bars: [2.35], frame: DARK, glass });
  for (const t of [2.45, 5.05]) porch.door(t, t + 1.1, 0, 2.3, DARK, { glass: 0.85, out: 0.06 });
  wing.door(1.3, 3, 0, 2.3, DARK, { double: true, glass: 0.85 });
  wing.board(4.2, 1.8, 0.95, 0.6, sign("#26292c", [["180", 0.7]]));
  ground(m.wall("S", -5.3, 23.1), 12.7, [[1.4, 5.4], [6.9, 11.9]]);
  ground(m.wall("E", 35.8, -5.3), 16.8, [[1.6, 6.2], [8.3, 14.6]]);
  const face = faces[0][0];
  face.board(35.4, 4.55, 1.7, 0.8, sign("#33373b", [["180", 0.85]]), 0.12);
  m.units(top, [[10, -20, 5, 4, 1.7], [23, -20, 6, 5, 2.1]]);
}
function soffit(m: Mass, ring: [number, number][], y: number, col: THREE.Color): void { addSoffit(m.b.trim, ring, m.floor + y, col); }

function buildLakes(m: Mass): void {
  const { b } = m, white = color(0xe6e7e4), grey = color(0x7b7e80), box = color(0x686b6e), glass = color(0x49545e), joint = color(0xcfd0cc), bronze = color(0x8d8268), frame = color(0x5a5e61);
  const high = 5.5, low = 4.9, roof = { col: color(0x85878a) };
  m.walls(b.trim, [0, -24.2, 41.6, 0], -0.7, high, white, roof);
  m.walls(b.trim, [5.6, -79.3, 33.4, -24.2], -0.7, low, white, roof, "NS");
  m.walls(b.trim, [-0.2, -93.9, 33.2, -79.3], -0.7, high, white, roof);
  /** Ribbon windows over a grey base, as [left, right] along the wall. */
  const ribbon = (w: Wall, len: number, top: number, windows: [number, number][]) => {
    w.rect(b.trim, 0, len, -0.7, 1.75, grey, 0.03);
    w.joints(Array.from({ length: Math.floor(len / 2.4) }, (_, i) => 2.4 * (i + 1)).filter(t => t < len - 0.3), [3.75], 0, len, 2.75, top, joint);
    for (const [l, r] of windows) w.glaze(l, r, 0.95, 2.6, { panes: Math.max(1, Math.round((r - l) / 1.25)), bars: [1.5], frame, glass });
    w.box(b.trim, 0, len, top - 0.08, top + 0.14, 0.05, color(0xd3d4d1), -0.25);
  };
  const entry = (w: Wall, l: number, r: number, doors: number[], h = 2.25) => {
    w.box(b.panel, l, r, 2.6, 2.6 + h, 1.05, box);
    for (const t of doors) { const y = w.base(t + 0.5); w.door(t, t + 1.02, y, 2.2, bronze, { glass: 0.86 }); }
  };
  const s = m.wall("S", 0, 0), e = m.wall("E", 41.6, 0), sw = m.wall("W", 0, -24.2), ne = m.wall("E", 33.4, -24.2), w = m.wall("W", 5.6, -79.3), nw = m.wall("W", -0.2, -93.9), nn = m.wall("N", -93.9, 33.2), en = m.wall("E", 33.2, -79.3);
  ribbon(s, 41.6, high, [[1.2, 5.2], [6.2, 11], [16.6, 22.4], [23.4, 24.6], [30.6, 35.2], [36.4, 40.4]]);
  entry(s, 11.6, 27.6, [13.2, 15.1, 25.4]);
  ribbon(e, 24.2, high, [[1.2, 7.2], [9.2, 17.6], [19.2, 23.2]]);
  ribbon(sw, 24.2, high, [[1.4, 6.4], [7.6, 9], [13.4, 17], [18.2, 22.8]]);
  entry(sw, 9.4, 13, [10.6]);
  // West side: Ctrl V and TeTechS under their own fascias
  ribbon(w, 55.1, low, [[1.6, 5.8], [7, 10.6], [18.2, 21.4], [23, 28], [30, 34], [45, 51.6]]);
  entry(w, 12, 17, [14], 2.6);
  entry(w, 36.4, 53.6, [38.2], 2.6);
  ribbon(nw, 14.6, high, [[0.8, 3.6], [6.9, 12.9]]);
  entry(nw, 3.9, 6.8, [4.9]);
  // Rounded grey piers mark the outer corners
  for (const [u, v] of [[0.35, -79.75], [0.35, -93.4], [41.1, -0.5]]) m.post(u, v, -0.7, high + 0.3, 0.75, grey, 16);
  // East wing in white ribbed siding, with dark framed windows
  for (const [wall, len, windows] of [[ne, 55.1, [[2, 5.6], [8, 11.6], [27.6, 31.4], [33, 37.6], [45.6, 49.4]]], [en, 14.6, [[1.4, 5.6], [7.4, 13.4]]]] as const) {
    wall.rect(b.siding, 0, len, -0.7, len > 20 ? low : high, white, 0.03);
    for (const [l, r] of windows) wall.glaze(l, r, 0.95, 2.6, { panes: 3, bars: [1.45], frame, glass, out: 0.03 });
  }
  for (const [l, r, double] of [[40.6, 43, true], [24.6, 25.7, false]] as const) ne.door(l, r, ne.base((l + r) / 2), 2.35, double ? color(0x8b8d8e) : color(0x5a666c), { double, glass: double ? 0 : 0.8, out: 0.03 });
  ribbon(nn, 33.4, high, [[1.6, 6.6], [9, 14], [19, 24], [26.6, 31.6]]);
  en.box(b.trim, 14.2, 14.6, -0.7, high + 0.5, 0.9, box);
  m.units(high, [[12, -13, 2.6, 2, 1], [29, -13, 2.6, 2, 1]]);
  m.units(low, [[19, -40, 2.6, 2, 1], [19, -62, 2.6, 2, 1]]);
}

/** Four storeys of pale panels with tall window bays, and a taller corner over the entrance. The west wall is only partly visible. */
function buildFord(m: Mass): void {
  const { b } = m, pale = color(0xc8c1b3), joint = color(0xa8a194), top = 17.5, frame = color(0x3c4144), cap = color(0xd5d0c5);
  m.walls(b.panel, [[-38.5, -204.5], [0.3, -204.5], [0.3, -232.5], [-12, -232.5], [-12, -237], [-25, -237], [-25, -241.5], [-38.5, -241.5]], -0.9, top, pale, { col: roofGrey, coping: cap });
  m.walls(b.panel, [-7.5, -214.5, 4.5, -202], -0.9, 20.5, pale, { col: roofGrey, coping: cap });
  const s = m.wall("S", -204.5, -38.5), tower = m.wall("S", -202, -7.5), side = m.wall("E", 4.5, -202), e = m.wall("E", 0.3, -214.5), w = m.wall("W", -38.5, -241.5);
  const bay = { panes: 3, bars: [6.9, 7.5, 10.2, 10.8, 13.4], frame };
  s.joints([0.9, 7.8, 15.3, 22.8, 30.2], [3.9, 15.3], 0, 31, -0.6, top, joint);
  s.repeat([2, 9.3, 16.7, 24.2], 4.7, 4.6, 14.6, bay);
  e.joints([5, 10.2, 15.4], [3.9, 15.3], 0, 18, -0.6, top, joint);
  e.repeat([1.4, 6.6, 11.8], 2.6, 4.6, 14.6, { ...bay, panes: 2 });
  w.joints([7.4, 14.8, 22.2, 29.6], [3.9, 15.3], 0, 37, -0.6, top, joint);
  side.joints([4.2, 8.4], [3.9, 15.9], 0, 12.5, -0.6, 20.5, joint);
  tower.joints([1.7, 10.3], [15.9], 0, 12, 3.6, 20.5, joint);
  tower.glaze(2.2, 9.8, 4.4, 15.3, { panes: 4, bars: [7.2, 7.8, 10.7, 11.3, 14.1], frame });
  const y = tower.base(6);
  tower.glaze(1.7, 10.3, y, 2.95, { panes: 5, bars: [y + 2.2], frame });
  tower.door(5.1, 6.9, y, 2.15, frame, { glass: 0.88, double: true, out: 0.1 });
  tower.box(b.trim, 1.2, 10.8, 3.05, 3.45, 1.9, cap);
  for (const t of [1.5, 10.5]) tower.box(b.trim, t - 0.14, t + 0.14, y - 0.1, 3.05, 1.8, STEEL, 1.52);
  m.units(top, [[-21, -221, 9, 3.4, 2.2], [-17.5, -214, 7, 3.2, 2], [-32, -210.5, 2.4, 1.8, 1.1], [-28, -210.5, 2.4, 1.8, 1.1]]);
}

/** Single storey of the same panels, with louvres on the yard side and cooling units on the roof. */
function buildPlant(m: Mass): void {
  const { b } = m, pale = color(0xc8c1b3), joint = color(0xa8a194);
  m.walls(b.panel, [[16.5, -214], [44, -214], [44, -217.3], [35, -217.3], [35, -220.5], [26, -220.5], [26, -223.5], [16.5, -223.5]], -1.1, 6.5, pale, { col: roofGrey, coping: color(0xd5d0c5) });
  const s = m.wall("S", -214, 16.5), w = m.wall("W", 16.5, -223.5);
  s.joints([5.5, 11, 16.5, 22], [4.9], 0, 27.5, -0.8, 6.5, joint);
  for (const t of [1.4, 6.9, 12.4, 17.9, 23.4]) s.louver(t, t + 2.8, 2.1, 4);
  yardDoor(w, 5.6, 6.7, STEEL, 2.15, 0);
  m.units(6.5, [[19.5, -218, 2.6, 2, 1.3], [23.5, -218, 2.6, 2, 1.3], [28, -217, 2.6, 2, 1.3], [32, -217, 2.6, 2, 1.3]]);
}

export function buildA04West(b: EastBuckets, group: THREE.Group, terrain: Terrain): void {
  buildFleet(mass(b, group, terrain, "w133938873"));
  buildLakes(mass(b, group, terrain, "w43325860"));
  buildFord(mass(b, group, terrain, "a04-ford"));
  buildPlant(mass(b, group, terrain, "a04-plant"));
  build160(mass(b, group, terrain, "w43325861"));
  build156(mass(b, group, terrain, "w43325855"));
  build368(mass(b, group, terrain, "w133938886"));
}
