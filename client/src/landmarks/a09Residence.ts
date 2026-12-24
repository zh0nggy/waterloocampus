import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { BRIDGE, HALL_EAST, HALL_FLOOR, HALL_OUTLINE, HALL_WEST, RESIDENCE, seagramPoint } from "../a09Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { Mass, type Wall } from "./a04Walls";
import { color, type Side } from "./a05Shell";
import { addFlatCap, addRingWalls, addRoofCoping, type EastBuckets } from "./eastShared";

// The New Residence beside University and its glass bridge to Pollock Hall.
// Heights are measured from the ground floor, which lies 1.88 below zero.

const brick = color(0xbe936c), light = color(0xc4a078), pale = color(0xe2d2bd), stone = color(0xb5aa9a), spandrel = color(0x6a6461), dark = color(0x3b3836), cap = color(0x4a4643), roof = color(0x64605d);
const navy = color(0x2c3444), slate = color(0x4a5d78), blind = color(0xa8a49c), teal = color(0x7fa0a6), leafDoor = color(0x6b6562), bronze = color(0x4d453d), timber = color(0xa87c52), column = color(0x66727d);
const BASE = -1.88;

/** Windows by tier as [left end, panes]: n is a dark pane and b a pale one, the upper first. */
type Row = string;
const TIERS: Record<Side, [Row, Row, Row]> = {
  S: [
    "7.3nb 10.6nn 12.7bn 16.7nb 18.7nn 20.4bn 22.9nb 25.1nn 28.6bn 31.1nb 33.1nn 34.9bn 37.9nb 40.8nn 45.0bn 47.5nb 50.9nn 53.2bn 54.8nb 58.0nb 59.8nn 61.7bn 64.0nb 66.8nn 70.4bn 73.0nb 75.0nn 78.3bn 83.7nn 87.5bn 90.0nb 92.7nn 98.3bn",
    "8.3nb 10.8nn 12.8bn 15.9nb 17.9nn 20.3bn 23.6nb 26.1nn 28.6bn 30.1nb 32.5nn 34.7bn 39.0nb 41.4nn 44.4bn 46.7nb 51.0nn 52.9bn 55.0nb 58.0nb 60.6nn 64.0bn 66.0nb 67.9nn 70.4bn 73.5nb 75.0nn 78.3bn 83.2nn 86.0bn 89.2nb 93.0nn 95.1bn 96.7nb",
    "9.1nb 12.8nn 15.5bn 17.9nb 20.3nn 22.8bn 26.1nb 28.6nn 30.9bn 33.4nb 36.1nn 37.9bn 41.2nb 45.2nn 46.5bn 49.7nb 52.1nn 55.0bn 57.9nb 60.3nn 62.3bn 64.7nb 66.8nn 71.0bn 72.9nb 75.0nn 77.5bn 83.2nn 87.2bn 89.6nb 92.7nn 94.8bn 98.3nb",
  ],
  N: [
    "92.5nb 90.0bn 87.4nn 83.7nb 78.5bn 77.0nn 74.6nb 71.0bn 68.4nn 65.7nb 58.8nn 57.1nb 50.9bn 47.5nn 45.1nb 40.6bn 37.7nn 33.3bn 31.1nn 28.5nb 25.0bn 23.0nn 20.3nb 18.9bn 16.7nn 12.8nb 10.7bn 8.5nn 5.1nb",
    "94.2bn 92.3nn 90.0nb 86.0bn 83.2nn 81.7nb 78.2bn 76.9nn 73.7nb 71.0bn 68.0nn 66.0nb 59.6bn 57.0nn 53.4nb 50.9bn 46.9nn 44.4nb 41.6bn 39.2nn 32.5bn 30.1nn 28.5nb 26.1bn 23.6nn 20.3nb 18.2bn 15.7nn 12.8nb 10.7bn 8.3nn 6.3nb",
    "94.5nb 92.0bn 89.6nn 87.2nb 82.8bn 76.9nn 74.5nb 71.0bn 68.4nn 65.7nb 59.4nn 57.2nb 53.4bn 49.6nn 46.5nb 45.1bn 41.0nn 38.0nb 33.7nn 30.9nb 28.5bn 26.1nn 22.5nb 20.2bn 18.0nn 15.4nb 12.8bn 9.1nn 6.2nb",
  ],
  W: ["-5.4nb -4.2nn 0.8nb 2.6nn", "-5.4nb -3.8nn 0.0nb 2.8nn", "-5.8nb -3.8nn 1.2nb 3.1nn"],
  E: ["8.8nn 7.4nb 3.1nn 0.2nb", "8.6nn 6.5nb 2.2nn -0.4nb", "8.9nn 7.0nb 1.8nn 0.2nb"],
};
const FIRST = 7.6, PITCH = 5.82, TOP = 37.8;

/** One slot of glass through a tier: two panes with dark sheet between and below them. */
function slot(w: Wall, t: number, base: number, panes: string, shaded: number): void {
  const { b } = w.m, at = (y0: number, y1: number, col: THREE.Color, acc = b.trim, out = 0.05) => w.rect(acc, t + 0.05, t + 0.95, base + y0, base + y1, col, out, 5);
  w.rect(b.trim, t, t + 1, base + 0.2, base + 5.56, dark, 0.03);
  at(0.25, 0.68, spandrel); at(2.98, 3.58, spandrel);
  at(3.65, 5.5, panes[0] === "n" ? navy : slate, b.glass); at(0.75, 2.58, panes[1] === "n" ? navy : slate, b.glass);
  if (shaded === 0) at(4.98, 5.5, blind, b.trim, 0.07);
  if (shaded === 1) at(2.05, 2.58, blind, b.trim, 0.07);
}

/** Tall panes in a dark frame, with a transom near the top. */
function glassWall(w: Wall, t0: number, t1: number, y0: number, y1: number, pane = 1.72): void {
  w.glaze(t0, t1, y0, y1, { panes: Math.max(1, Math.round((t1 - t0) / pane)), bars: [y1 - y0 > 4 ? 0.6 : y1 - 0.7], frame: dark, glass: teal });
}

export function buildResidence(b: EastBuckets, group: THREE.Group, terrain: Terrain): Obstacle[] {
  const m = new Mass(b, group, terrain, RESIDENCE, HALL_FLOOR - BASE), y0 = m.floor, ring = (pts: Vec2[]) => pts.map(p => m.at(...p)), obstacles: Obstacle[] = [];
  const [wl, wt, wr, wb] = HALL_WEST, [el, et, er, eb] = HALL_EAST, podium = ring(HALL_OUTLINE);
  // Two storeys of podium on a stone plinth
  m.walls(b.brick, HALL_OUTLINE, BASE - 2.4, 7.4, brick);
  addFlatCap(b.roof, podium, y0 + 7.4, roof);
  addRoofCoping(b.trim, podium, y0 + 7.4, 0.24, 0.3, light);
  addRoofCoping(b.trim, podium, y0 + BASE - 0.02, 0.05, 0.1, stone);
  addRingWalls(b.trim, podium, y0 + BASE - 2.4, y0 + BASE, stone);
  // Two slabs that slide past each other share one flat roof
  const tower: Vec2[] = [[wl, wt], [wl, wb], [el, wb], [el, eb], [er, eb], [er, et], [wr, et], [wr, wt]], slabs = ring(tower);
  m.walls(b.brick, tower, 7.3, TOP, brick, { col: roof, coping: cap, rise: 0.12 });
  m.walls(b.brick, [wl, wt, wr, wb], TOP - 0.05, 41.3, brick, { col: roof, coping: cap, rise: 0.12 });
  for (let k = 0; k < 6; k++) { addRoofCoping(b.trim, slabs, y0 + FIRST + k * PITCH, 0.25, 0.05, pale); }
  m.units(41.3, [[13.8, -2.45, 2, 1.5, 0.9], [42.2, 1.4, 5.5, 2.6, 0.9], [50.4, -1.25, 10, 4.3, 0.9]], cap);

  // Windows on all four sides. The slabs end at different depths.
  const walls: [Side, Wall, (at: number) => number][] = [["S", m.wall("S", wb, 0), u => u], ["N", m.wall("N", wt, 0), u => -u - 1], ["W", m.wall("W", wl, 0), v => v], ["E", m.wall("E", er, 0), v => -v - 1]];
  const farSouth = m.wall("S", eb, 0), farNorth = m.wall("N", et, 0);
  let count = 0;
  for (const [side, near, along] of walls) for (let k = 0; k < 5; k++) for (const entry of TIERS[side][k % 3].split(" ")) {
    const at = Number.parseFloat(entry), w = side === "S" && at > 47 ? farSouth : side === "N" && at > 64 ? farNorth : near, turn = (count++ * 7 + k * 3) % 19;
    // The slot nearest the corner between the slabs moves clear of it
    slot(w, along(side === "S" && at > 45.9 && at < 47.4 ? (at > 47 ? 47.6 : 46.1) : side === "N" && at > 63.2 && at < 64.4 ? 64.6 : at), FIRST + k * PITCH, entry.slice(-2), turn);
  }
  for (const [w, t0] of [[farSouth, 80], [m.wall("N", wt, 0), -37.6]] as const) for (let k = 0; k < 5; k++) {
    const low = FIRST + k * PITCH;
    w.glaze(t0, t0 + 2.8, low + 0.25, low + 5.56, { panes: 3, bars: [low + 2.72, low + 2.86], frame: dark, glass: slate, rim: 0.04 });
  }
  const south = m.wall("S", wb, 0);
  for (const [t0, t1] of [[33, 37.4], [46.7, 52.5], [54.5, 60.6]]) {
    b.trim.quad(south.p(t0, 38, 0.03), south.p(t1, 38, 0.03), south.p(t1, 40.5, 0.03), south.p(t0, 40.5, 0.03), spandrel);
    for (let y = 38.15; y < 40.4; y += 0.32) south.rect(b.trim, t0 + 0.05, t1 - 0.05, y, y + 0.13, cap, 0.05);
  }

  // Podium: glass, single windows and doors as [from, to] along each wall
  const s1 = m.wall("S", 1.9, 0), s2 = farSouth, s3 = m.wall("S", 6.19, 0), n1 = m.wall("N", wt, 0), n2 = farNorth, w1 = m.wall("W", -0.36, 0), hall = m.wall("W", el, 0), e1 = m.wall("E", 102.8, 0);
  const UP = [4.1, 7.2] as const, LOW = [BASE + 0.04, 3.7] as const;
  glassWall(s1, 0, 5.95, ...UP); glassWall(s1, 0, 5.95, ...LOW);
  s1.door(1.85, 3.65, BASE, 2.3, dark, { glass: 0.86, double: true, frame: dark, out: 0.1 });
  for (const t of [13.05, 16.35]) south.glaze(t, t + 1.5, ...UP, { bars: [6.5], glass: teal, frame: dark });
  glassWall(south, 18.35, 47.1, ...UP); glassWall(south, 18.35, 47.1, ...LOW);
  south.rect(b.trim, 18.3, 47.2, 3.72, 4.06, cap, 0.06);
  glassWall(s2, 47.5, 60.15, ...UP);
  for (const t of [65.8, 71.45, 79.05, 82.25, 85.55, 88.65, 96.85]) s2.glaze(t, t + 1.5, ...UP, { bars: [6.5], glass: teal, frame: dark });
  s2.rect(b.trim, 52.6, 100.7, 3.72, 4, stone, 0.05); s3.rect(b.trim, 100.8, 102.8, 3.72, 4, stone, 0.05);
  s2.louver(69.2, 73.2, BASE, 0.4);
  for (const [t0, t1, col] of [[76.4, 78.3, leafDoor], [83.45, 85.45, leafDoor], [87.4, 88.45, bronze], [92.2, 93.3, bronze]] as const) s2.door(t0, t1, BASE, 2.2, col, { double: t1 - t0 > 1.5, frame: dark });
  const back = (w: Wall, u0: number, u1: number, low: number, high: number, wide = false) => wide ? glassWall(w, -u1, -u0, low, high) : w.glaze(-u1, -u0, low, high, { bars: [high > 5 ? 6.5 : 0.6], glass: teal, frame: dark });
  back(n2, 97.25, 102.45, ...UP, true); back(n2, 97.25, 102.45, ...LOW, true);
  for (const u of [94.55, 91.85, 88.6, 86.5, 83.25, 78.75, 76.5, 71.2, 67.4]) { back(n2, u, u + 1.55, ...UP); back(n2, u, u + 1.55, ...LOW); }
  n2.door(-101.6, -99.75, BASE, 2.3, dark, { glass: 0.86, double: true, frame: dark, out: 0.1 });
  back(n1, 57.5, 59.05, ...UP); back(n1, 14.45, 15.95, ...UP); back(n1, 18.35, 52.75, ...UP, true); back(n1, 18.35, 52.75, ...LOW, true);
  n1.rect(b.trim, -52.8, -18.3, 3.72, 4.06, cap, 0.06);
  n1.door(-50.85, -49, BASE, 2.3, dark, { glass: 0.86, double: true, frame: dark, out: 0.1 });
  for (const [u0, u1, col] of [[56.9, 58, bronze], [10.9, 11.95, leafDoor], [5.1, 7.05, leafDoor]] as const) n1.door(-u1, -u0, BASE, 2.2, col, { double: u1 - u0 > 1.5, frame: dark });
  n2.rect(b.trim, -102.8, -64.2, 3.72, 4, stone, 0.05); n1.rect(b.trim, -18.2, -4, 3.72, 4, stone, 0.05);
  w1.glaze(-1.15, 1.2, ...LOW, { panes: 2, bars: [0.6], glass: teal, frame: dark });
  glassWall(hall, 5.85, 11.25, ...UP); glassWall(hall, 5.85, 11.25, ...LOW);
  hall.door(7.45, 9.35, BASE, 2.4, dark, { glass: 0.88, double: true, frame: dark, out: 0.1 });
  e1.glaze(-5.8, -3.8, ...UP, { panes: 2, bars: [6.5], glass: teal, frame: dark }); e1.glaze(-5.8, -3.8, ...LOW, { panes: 2, bars: [0.6], glass: teal, frame: dark });

  // The canopy over the main doors: a timber soffit with strips of light on three round columns
  m.block(b.trim, [33.5, wb, el, 11.95], 2.22, 2.5, cap); m.block(b.trim, [el, eb, 48.4, 11.95], 2.22, 2.5, cap);
  m.soffit(b.siding, [33.7, wb + 0.05, el - 0.05, 11.75], 2.2, timber);
  for (const u of [35.6, 38.2, 41, 43.8, 46.2]) m.block(b.glow, [u - 0.05, 6.6, u + 0.05, 11.2], 2.16, 2.21, color(0xfff4dc));
  for (const u of [34.53, 40.24, 46.03]) { m.post(u, 10.93, BASE - 0.3, 2.24, 0.15, column, 12); obstacles.push({ footprint: disc(m.at(u, 10.93), 0.2), maxY: y0 + 2.2 }); }
  for (const u of [35, 38, 41, 44.1]) { bench(m, u - 1.45, 6.08, u + 1.45, 6.58); obstacles.push({ footprint: m.ring([u - 1.45, 6.08, u + 1.45, 6.58]), maxY: y0 + BASE + 0.5 }); }
  // The blank board over the main doors under the canopy, dark with a yellow left end (no words)
  m.block(b.trim, [el - 0.12, 6.92, el - 0.02, 7.08], 0.78, 1.16, color(0xe5b93a));
  m.block(b.trim, [el - 0.12, 7.08, el - 0.02, 9.86], 0.78, 1.16, color(0x24282b));
  return obstacles;
}
const disc = ([e, n]: Vec2, r: number, k = 8): Vec2[] => Array.from({ length: k }, (_, i) => [e + r * Math.cos(i / k * 2 * Math.PI), n + r * Math.sin(i / k * 2 * Math.PI)]);
function bench(m: Mass, l: number, t: number, r: number, s: number): void {
  m.block(m.b.siding, [l, t, r, s], BASE + 0.38, BASE + 0.47, timber);
  for (const u of [l + 0.3, r - 0.3]) m.block(m.b.trim, [u - 0.05, t + 0.05, u + 0.05, s - 0.05], BASE - 0.1, BASE + 0.38, dark);
}

/** A closed glass walk on a concrete beam, straight from the residence to the round corner of Pollock Hall. */
export function buildBridge(b: EastBuckets, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const obstacles: Obstacle[] = [], [p, q] = [BRIDGE.from, BRIDGE.to].map(c => seagramPoint(...c)), long = Math.hypot(q[0] - p[0], q[1] - p[1]), d: Vec2 = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
  const at = (s: number, side: number): Vec2 => [p[0] + d[0] * s - d[1] * side, p[1] + d[1] * s + d[0] * side], deck = (s: number) => BRIDGE.deck[0] + (BRIDGE.deck[1] - BRIDGE.deck[0]) * s / long;
  const v3 = (s: number, side: number, up: number): [number, number, number] => { const [e, n] = at(s, side); return [e, deck(s) + up, -n]; };
  /** A bar that follows the deck, closed all round. */
  const bar = (acc: EastBuckets["trim"], s0: number, s1: number, a: number, c: number, y0: number, y1: number, col: THREE.Color) => {
    acc.quad(v3(s0, a, y0), v3(s1, a, y0), v3(s1, a, y1), v3(s0, a, y1), col, (s1 - s0) / 4, (y1 - y0) / 4);
    acc.quad(v3(s1, c, y0), v3(s0, c, y0), v3(s0, c, y1), v3(s1, c, y1), col, (s1 - s0) / 4, (y1 - y0) / 4);
    acc.quad(v3(s0, a, y1), v3(s1, a, y1), v3(s1, c, y1), v3(s0, c, y1), col);
    acc.quad(v3(s0, c, y0), v3(s1, c, y0), v3(s1, a, y0), v3(s0, a, y0), col);
    acc.quad(v3(s0, c, y0), v3(s0, a, y0), v3(s0, a, y1), v3(s0, c, y1), col);
    acc.quad(v3(s1, a, y0), v3(s1, c, y0), v3(s1, c, y1), v3(s1, a, y1), col);
  };
  const concrete = color(0xc5bfb5), frame = color(0x46525c), glass = color(0x7ca7b6), w = BRIDGE.half, last = long - 0.02;
  bar(b.panel, 0, last, -w, w, -0.85, 0, concrete);
  bar(b.glass, 0, last, 0.12 - w, w - 0.12, 0.02, 2.42, glass);
  bar(b.roof, 0, last, -w - 0.06, w + 0.06, 2.42, 2.64, color(0x70757c));
  const bays = Math.round(long / 2.45);
  for (const s of [-1, 1]) {
    const [near, far] = [s * (w - 0.13), s * (w - 0.02)].sort((x, y) => x - y);
    for (let i = 0; i <= bays; i++) { const c = Math.max(0.05, Math.min(last - 0.05, long * i / bays)); bar(b.trim, c - 0.045, c + 0.045, near, far, 0, 2.42, frame); }
    for (const y of [0, 1.02, 2.3]) bar(b.trim, 0, last, near, far, y, y + (y === 1.02 ? 0.06 : 0.12), frame);
  }
  // Each pier stands clear of the lanes, the bike lanes and the walks
  for (const want of [17.17, 32.5, 47.7]) {
    const clear = (s: number) => [-0.45, 0, 0.45].every(o => [-1.3, 0, 1.3].every(side => !pavement.inPathMask(...at(s + o, side), 0xffff, 0) && !pavement.inParking(...at(s + o, side))));
    const s = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, -1.7, 2.2, -2.2, 2.8, -2.8, 3.4, -3.4].map(o => want + o).find(clear) ?? want;
    const ring = [at(s - 0.385, -1.3), at(s + 0.385, -1.3), at(s + 0.385, 1.3), at(s - 0.385, 1.3)], foot = Math.min(...ring.map(c => terrain.heightAt(...c))) - 0.6, top = deck(s) - 0.83;
    addRingWalls(b.panel, ring, foot, top, color(0xb2aba0));
    obstacles.push({ footprint: ring, maxY: top });
  }
  return obstacles;
}
