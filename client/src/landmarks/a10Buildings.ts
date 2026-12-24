import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { A10_PLANS, CLUB, CLUB_FLOOR, CLUB_FRONT, CLUB_REAR, CLUB_RINK, DOME, EDGE, FARM, HOMES, type A10Plan } from "../a10Site";
import type { Terrain } from "../terrain";
import { DARK, Mass, type Wall, WHITE } from "./a04Walls";
import { color, type Side } from "./a05Shell";
import { face, span } from "./a07Kit";
import type { EastBuckets } from "./eastShared";

// The Granite Club, the tennis dome and the small houses and sheds around them.

const block = color(0xb7af9e), joint = color(0x9c9586), rib = color(0xa8a090), coping = color(0x4a4a47), metal = color(0xe4e6e4), flat = color(0x77787a), shade = color(0x3b4247), wood = color(0x4d4038);
const brick = color(0xa06a52), siding = color(0xe3e0d6), grey = color(0x74787b), slate = color(0x5f6468), barn = color(0xa8453a), cream = color(0xd9cfba), brown = color(0x7a5f49);

/** Thin joints between the panels of a wall. */
const joints = (w: Wall, t0: number, t1: number, y0: number, y1: number, step: number, col: THREE.Color, wide = 0.05): void => {
  const n = Math.max(1, Math.round((t1 - t0) / step));
  for (let i = 1; i < n; i++) { const t = t0 + (t1 - t0) * i / n; w.rect(w.m.b.trim, t - wide / 2, t + wide / 2, y0, y1, col, 0.03); }
};

/** Grey block walls under a low white roof, with flat-roofed rooms towards the street. */
export function graniteClub(b: EastBuckets, group: THREE.Group, terrain: Terrain): void {
  const m = new Mass(b, group, terrain, CLUB, CLUB_FLOOR), [l, t, r, s] = CLUB_RINK;
  const plain = (ring: Vec2[], top: number, rise = 0.22) => m.walls(b.panel, ring, -3.2, top, block, { col: flat, coping, rise });
  // Rink
  m.walls(b.panel, CLUB_RINK, -3.2, 4.4, block);
  m.roof(CLUB_RINK, 4.4, 6.05, metal, { over: 0.35, gable: true, wall: block, clad: "siding", fascia: coping });
  const rear = m.wall("S", s, l), west = m.wall("W", l, t), east = m.wall("E", r, s);
  joints(rear, 0, r - l, -1.2, 4.3, 4, joint);
  joints(west, 0, s - t, -1.2, 4.3, 2.1, joint); joints(east, 0, s - t, -1.2, 4.3, 2.1, joint);
  for (const w of [rear, west, east]) w.rect(b.trim, 0, w === rear ? r - l : s - t, 1.62, 1.66, joint, 0.03);
  rear.door(19.4, 20.7, 0, 2.15, DARK); rear.box(b.glow, 19.9, 20.2, 2.45, 2.6, 0.16, color(0xfff1cf));
  // Rooms behind the rink
  plain(CLUB_REAR, 3.9);
  // Front rooms, from the street door to the kitchen
  plain([...CLUB_FRONT.slice(0, 6), [20.7, -47.2], [20.7, -35.4]], 4.9);
  plain([[20.7, -35.4], [20.7, -47.2], [32.2, -47.2], [32.2, -48.9], [49.8, -48.9], [49.8, -35.4]], 5.5);
  plain([[49.8, -35.4], [49.8, -43.9], [62.1, -43.9], [62.1, -35.4]], 4.2);
  const n = (line: number, right: number) => m.wall("N", line, right);
  // Ribbed blocks with a blank board
  const front = n(-48.9, 49.8), second = n(-47.2, 32.2);
  joints(front, 0, 17.6, 0, 5.3, 0.6, rib, 0.12); joints(second, 0, 11.5, 0, 5.3, 0.6, rib, 0.12);
  front.rect(b.trim, 0, 17.6, 4.75, 4.95, joint, 0.05); second.rect(b.trim, 0, 11.5, 4.75, 4.95, joint, 0.05);
  front.box(b.trim, 9.4, 14.7, 2.4, 4.3, 0.12, color(0x2f6a57)); front.rect(b.panel, 9.6, 14.5, 2.6, 4.1, WHITE, 0.14); front.rect(b.trim, 9.6, 14.5, 2.6, 2.95, color(0x3a6fa0), 0.16);
  // The glazed bay, with louvres over the windows and a bench below
  const bay = n(-50.3, 20.7), door = n(-46.9, 14.8), end = n(-48.7, 8.5);
  bay.glaze(0.3, 5.6, 0.75, 3.3, { panes: 4 }); bay.rect(b.trim, 0.3, 5.6, 3.4, 4.5, shade, 0.06);
  for (let y = 3.55; y < 4.5; y += 0.2) bay.rect(b.trim, 0.3, 5.6, y, y + 0.05, grey, 0.08);
  bay.box(b.siding, 0.6, 5.3, 0.38, 0.48, 0.62, wood, 0.14); for (const x of [0.9, 2.95, 4.9]) bay.box(b.trim, x, x + 0.1, -0.6, 0.38, 0.55, DARK, 0.2);
  m.wall("W", 14.8, -50.3).glaze(0.4, 3, 0.75, 3.3, { panes: 2 });
  door.door(0.9, 2.8, 0, 2.3, shade, { double: true, glass: 0.8 }); door.glaze(3.3, 5.6, 0.75, 2.3, { panes: 2 }); door.box(b.panel, 0.3, 6, 2.6, 2.85, 1.9, coping);
  joints(end, 0, 7, 0, 4.7, 0.6, rib, 0.12);
  const lot = m.wall("W", 1.5, -48.7);
  joints(lot, 0, 13.3, -0.8, 4.7, 2.1, joint); lot.rect(b.trim, 0, 13.3, 4.2, 4.4, shade, 0.04); lot.door(5.2, 6.1, 0, 2.1, DARK);
  // The low wing: two hooded doors and a clad store in the corner
  const low = n(-43.9, 62.1);
  for (const x of [4.2, 8.6]) { low.door(x, x + 1.05, 0, 2.15, DARK); low.box(b.trim, x - 0.2, x + 1.25, 2.45, 2.56, 0.85, coping); }
  low.box(b.siding, 0, 2.9, -1, 2.7, 1.9, wood); joints(low, 3, 12.3, 0, 4, 2, joint);
  const kitchen = m.wall("E", 62.1, -35.4); joints(kitchen, 0, 8.5, -0.6, 4, 2.1, joint); kitchen.louver(3, 4.6, 2.4, 3.3);
  m.units(5.5, [[27, -41, 2.6, 1.8, 0.9], [36.4, -42.6, 3, 2, 1], [44, -39.4, 2.2, 1.6, 0.75]]); m.units(4.9, [[11, -40.6, 2.4, 1.7, 0.8]]); m.units(4.2, [[56.4, -39.6, 1.9, 1.5, 0.7]]); m.units(3.9, [[42, 5, 2.2, 1.6, 0.8], [47.6, 4.2, 1.8, 1.4, 0.7]]);
  // Fenced plant beside the rink, and a bin
  const plant = m.wall("E", r, -8);
  for (const x of [0.8, 3.4, 6, 8.6]) plant.box(b.panel, x, x + 1.6, -1.2, 1.3, 1.7, grey, 0.5);
  for (const x of [0, 11]) plant.box(b.trim, x, x + 0.06, -1.4, 2.1, 2.3, DARK, 0);
  plant.box(b.trim, 0, 11.06, -1.4, 2.1, 2.36, shade, 2.3);
  m.block(b.panel, [64.4, -31.6, 66.4, -28.4], -1.2, 1.25, color(0x3f7a4e));
}

/** The air dome: a long white barrel with rounded ends, cut where the map ends. */
export function dome(b: EastBuckets, floor: number): void {
  const [a, c] = [DOME.from, DOME.to], len = Math.hypot(c[0] - a[0], c[1] - a[1]), u: Vec2 = [(c[0] - a[0]) / len, (c[1] - a[1]) / len];
  const rows = Math.round(len / 2.4), sides = 18, white = color(0xf1efe8), seam = color(0xdedcd3);
  const at = (i: number, k: number): [number, number, number] => {
    const s = len * i / rows, near = Math.min(s, len - s) / 9, taper = near >= 1 ? 1 : Math.sqrt(1 - (1 - near) ** 2) * 0.86 + 0.14 * near;
    const angle = Math.PI * k / sides, x = Math.cos(angle), w = Math.sign(x) * Math.abs(x) ** 0.72 * DOME.half * (0.55 + 0.45 * taper), y = Math.sin(angle) ** 0.8 * DOME.height * taper;
    return [Math.min(EDGE, a[0] + u[0] * s - u[1] * w), floor + (k === 0 || k === sides ? -0.6 : y), -(a[1] + u[1] * s + u[0] * w)];
  };
  for (let i = 0; i < rows; i++) for (let k = 0; k < sides; k++) b.roof.quad(at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k), i % 2 ? white : seam);
}

function windows(m: Mass, rect: [number, number, number, number], y0: number, y1: number, sides: Partial<Record<Side, number[]>>, width = 1.3): void {
  for (const side of Object.keys(sides) as Side[]) face(m, side, rect).repeat(sides[side]!.map(t => t * span(side, rect) - width / 2), width, y0, y1, { panes: 2, frame: WHITE });
}

export function a10Homes(b: EastBuckets, group: THREE.Group, terrain: Terrain): void {
  const make = ({ plot, floor }: A10Plan) => new Mass(b, group, terrain, plot, floor);
  const looks: [keyof typeof HOMES, THREE.Color, THREE.Color, boolean][] = [["a10-901", siding, slate, false], ["a10-907", brick, grey, false], ["a10-913", siding, grey, true], ["a10-919", cream, slate, true]];
  for (const [id, wall, roof, gable] of looks) {
    const m = make(HOMES[id]), box = HOMES[id].volumes[0] as unknown as number[], rect = box.slice(0, 4) as [number, number, number, number], top = box[5], acc = wall === brick ? b.brick : b.siding, w = rect[2] - rect[0];
    m.walls(acc, rect, -1, top, wall); m.roof(rect, top, top + 2.1, roof, { over: 0.45, gable, wall, clad: wall === brick ? "brick" : "siding" });
    windows(m, rect, 0.9, 2.1, { N: [0.2, 0.8], S: [0.25, 0.7], E: [0.3, 0.72], W: [0.35, 0.7] });
    const front = face(m, "N", rect), y = Math.max(-0.5, front.base(w / 2, 1));
    front.door(w / 2 - 0.5, w / 2 + 0.5, 0, 2.1, brown); front.box(b.trim, w / 2 - 1.1, w / 2 + 1.1, y - 0.6, -0.02, 1.3, color(0xb9b4a8)); front.box(b.siding, w / 2 - 1.1, w / 2 + 1.1, 2.4, 2.52, 1.3, WHITE);
    face(m, "S", rect).door(w * 0.48, w * 0.48 + 0.9, 0, 2.05, WHITE);
  }
  for (const id of ["a10-shed-1", "a10-shed-2"] as const) {
    const m = make(HOMES[id]), [l, t, r, s] = HOMES[id].volumes[0], top = HOMES[id].volumes[0][5];
    m.walls(b.siding, [l, t, r, s], -0.8, top, siding); m.roof([l, t, r, s], top, top + 1.3, grey, { over: 0.3, gable: true, wall: siding, clad: "siding" });
    m.wall("N", t, r).shutter(1, r - l - 1, 0, 2.1, WHITE);
  }
  { // The two storey house with its own small lot
    const m = make(HOMES["a10-925"]), rect: [number, number, number, number] = [-9, -7.6, 9, 7.6];
    m.walls(b.brick, rect, -1, 6.2, brick); m.hip(rect, 6.2, 9, slate, 0.5);
    for (const y of [0.9, 3.9]) windows(m, rect, y, y + 1.4, { N: y > 3 ? [0.14, 0.38, 0.62, 0.86] : [0.14, 0.86], S: [0.16, 0.4, 0.64, 0.88], E: [0.2, 0.5, 0.8], W: [0.2, 0.5, 0.8] });
    const front = m.wall("N", -7.6, 9); front.door(8.4, 9.6, 0, 2.2, DARK); front.box(b.siding, 6.6, 11.4, 2.7, 2.95, 2, WHITE); for (const x of [6.7, 11.1]) front.box(b.siding, x, x + 0.2, -0.6, 2.7, 1.95, WHITE, 1.75);
    front.box(b.trim, 6.6, 11.4, -1, -0.02, 2, color(0xb9b4a8)); m.wall("S", 7.6, -9).door(8.2, 9.1, 0, 2.1, WHITE);
  }
  { // Eby Farm
    const m = make(FARM), rect: [number, number, number, number] = [-5.4, -3.8, 5.4, 3.8];
    m.walls(b.siding, rect, -1.2, 2.5, cream); m.roof(rect, 2.5, 4.7, barn, { over: 0.55, gable: true, wall: cream, clad: "siding", fascia: barn });
    windows(m, rect, 0.8, 1.9, { N: [0.16, 0.84], S: [0.2, 0.5, 0.8], E: [0.5] }, 1.1);
    const front = m.wall("N", -3.8, 5.4); front.shutter(4, 6.8, 0, 2.2, brown); m.wall("W", -5.4, -3.8).door(3.2, 4.3, 0, 2.05, brown);
    const shed = make(A10_PLANS["a10-farm-shed"]);
    shed.walls(b.siding, [-2.3, -1.9, 2.3, 1.9], -0.8, 2.1, brown); shed.roof([-2.3, -1.9, 2.3, 1.9], 2.1, 3, slate, { over: 0.25, gable: true, wall: brown, clad: "siding" }); shed.wall("N", -1.9, 2.3).door(1.5, 3.1, 0, 1.85, wood, { double: true });
  }
  { // The hut beside the north diamond
    const m = make(A10_PLANS["a10-kiosk"]), rect: [number, number, number, number] = [-2, -2, 2, 2];
    m.walls(b.siding, rect, -1.2, 2.6, siding); m.hip(rect, 2.6, 3.6, metal, 0.3); m.wall("S", 2, -2).shutter(0.7, 3.3, 0.9, 2.1, grey); m.wall("N", -2, 2).door(1.5, 2.5, 0, 2, grey);
  }
}
