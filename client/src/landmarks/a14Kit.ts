import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { ENTRIES, type Entry } from "../a14Site";
import { A14_DATUM, type Box } from "../a14Plans";
import type { Plot } from "../a04Site";
import { DARK, GLASS, Mass, type Glazing, type Wall } from "./a04Walls";
import { addSoffit, color, type Side } from "./a05Shell";
import { addFlatCap, addRingWalls, addRoofCoping, type Accum, type EastBuckets } from "./eastShared";
import type { Terrain } from "../terrain";

// Walls between the library and Ring Road (A14), laid out in plot metres. An
// opening is given by its position along the campus grid, whichever way its wall
// faces, and by heights above the datum of the quarter.

export type { Box };
export const ROOF = color(0x6d6f70), SILVER = color(0xb4b9ba), PALE = color(0xcfc8ba), BRONZE = color(0x4b4238), BRONZE_GLASS = color(0x8d7a62), SKY = color(0x7fa0b0), IRON = color(0x2c2f32);

export class Block extends Mass {
  constructor(b: EastBuckets, group: THREE.Group, terrain: Terrain, datum = A14_DATUM, plot: Plot = { x: 0, z: 0, angle: 0 }) { super(b, group, terrain, plot, datum); }
  /** Walls round any outline with a flat roof and a coping. Sides that stay hidden can be left out. */
  solid(acc: Accum, ring: Vec2[], y0: number, y1: number, col: THREE.Color, { roof = ROOF as THREE.Color | null, coping, rise = 0.25, under, skip = "" }: { roof?: THREE.Color | null; coping?: THREE.Color; rise?: number; under?: THREE.Color; skip?: string } = {}): void {
    const at = ring.map(([x, z]) => this.at(x, z)), away: Record<string, Vec2> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }, o = this.at(0, 0);
    const hidden = [...skip].map(s => { const p = this.at(...away[s]); return [p[0] - o[0], p[1] - o[1]]; });
    addRingWalls(acc, at, this.floor + y0, this.floor + y1, col, 4, 4, (_a, _b, nx, ny) => hidden.every(([u, v]) => nx * u + ny * v < 0.9));
    if (roof) addFlatCap(this.b.roof, at, this.floor + y1, roof);
    if (coping) addRoofCoping(this.b.trim, at, this.floor + y1, rise, 0.25, coping);
    if (under) addSoffit(this.b.trim, at, this.floor + y0, under);
  }
  box(acc: Accum, [a, b, c, d]: Box, y0: number, y1: number, col: THREE.Color, options?: Parameters<Block["solid"]>[5]): void { this.solid(acc, [[a, d], [c, d], [c, b], [a, b]], y0, y1, col, options); }
  face(side: Side, line: number): Face { return new Face(this, side, line); }
  /** Finished paving at a place, in heights above the datum. */
  ground(x: number, z: number): number { return this.terrain.heightAt(...this.at(x, z)) + this.terrain.parkingLift - this.floor; }
  /** The entrances the ground plan gives a building, drawn on the wall behind them. */
  doors(id: string, draw: (f: Face, at: number, y: number, entry: Entry) => void): void {
    for (const entry of ENTRIES) if (entry.b === id) {
      const f = this.face(entry.face, entry.face === "N" || entry.face === "S" ? entry.at[1] : entry.at[0]), at = entry.face === "N" || entry.face === "S" ? entry.at[0] : entry.at[1];
      draw(f, at, entry.steps ? entry.y - this.floor : Math.max(entry.y - this.floor, f.base(at)), entry);
    }
  }
}

/** One wall, addressed by the grid coordinate that runs along it. */
export class Face {
  readonly w: Wall;
  private readonly sign: number;
  constructor(readonly m: Block, readonly side: Side, readonly line: number) { this.w = m.wall(side, line, 0); this.sign = side === "S" || side === "W" ? 1 : -1; }
  private t(a: number, b: number): [number, number] { const [p, q] = [a * this.sign, b * this.sign]; return p < q ? [p, q] : [q, p]; }
  base(at: number, out = 0.8): number { return this.w.base(at * this.sign, out); }
  p(at: number, y: number, out = 0): [number, number, number] { return this.w.p(at * this.sign, y, out); }
  /** Mullions given by position run along the grid like the opening itself. */
  glaze(a: number, b: number, y0: number, y1: number, options?: Glazing): void { const at = options?.panes; this.w.glaze(...this.t(a, b), y0, y1, Array.isArray(at) && this.sign < 0 ? { ...options, panes: at.map(p => -p).reverse() } : options); }
  rect(acc: Accum, a: number, b: number, y0: number, y1: number, col: THREE.Color, out = 0.02): void { this.w.rect(acc, ...this.t(a, b), y0, y1, col, out); }
  box(acc: Accum, a: number, b: number, y0: number, y1: number, front: number, col: THREE.Color, back = -0.02): void { this.w.box(acc, ...this.t(a, b), y0, y1, front, col, back); }
  /** The same window at several centres and heights. Sills stay clear of the ground. */
  row(centres: number[], width: number, sills: number[], h: number, options?: Glazing, sill?: THREE.Color): void {
    for (const y of sills) for (const c of centres) {
      const low = Math.max(y, this.base(c, 0.4) + 0.25);
      if (y + h - low < 0.6) continue;
      this.glaze(c - width / 2, c + width / 2, low, y + h, options);
      if (sill) this.box(this.m.b.trim, c - width / 2 - 0.1, c + width / 2 + 0.1, low - 0.16, low - 0.05, 0.12, sill);
    }
  }
  door(at: number, y: number, width: number, { col = DARK, h = 2.3, glass = 0.86, frame = DARK, out = 0.06 }: { col?: THREE.Color; h?: number; glass?: number; frame?: THREE.Color; out?: number } = {}): void {
    this.w.door(...this.t(at - width / 2, at + width / 2), y, h, col, { glass, double: width > 1.5, frame, out });
  }
  shutter(a: number, b: number, y0: number, y1: number, col: THREE.Color): void { this.w.shutter(...this.t(a, b), y0, y1, col, Math.max(4, Math.round((y1 - y0) / 0.6))); }
  louver(a: number, b: number, y0: number, y1: number): void { this.w.louver(...this.t(a, b), y0, y1); }
  /** Upright fins or piers standing proud of the wall. */
  fins(from: number, to: number, count: number, y0: number, y1: number, col: THREE.Color, width = 0.12, deep = 0.3): void {
    for (let i = 0; i <= count; i++) { const c = from + (to - from) * i / count; this.box(this.m.b.trim, c - width / 2, c + width / 2, y0, y1, deep, col); }
  }
}

/** Positions with a steady pitch. */
export const pitch = (from: number, step: number, count: number): number[] => Array.from({ length: count }, (_, i) => from + step * i);
export const steel: Glazing = { panes: 2, frame: SILVER, glass: GLASS };

/** A glazed ground floor under a pale crown whose lower edge is folded over every bay, on slim columns. */
export function foldedHall(f: Face, from: number, to: number, bays: number, floor: number, spring: number, peak: number, top: number, { sill = 0.35, posts = 0.22, out = 0.25, crown = PALE, glass = GLASS, plinth = PALE, skip = [] as number[] } = {}): void {
  const { b } = f.m, step = (to - from) / bays;
  for (let i = 0; i < bays; i++) {
    const a = from + step * i, c = a + step, mid = (a + c) / 2;
    if (!skip.includes(i)) {
      const low = Math.max(floor, f.base(mid)) + sill;
      f.glaze(a + 0.14, c - 0.14, low, peak, { panes: 3, frame: SILVER, glass, rim: 0, out: -0.02 });
      // A solid sill, so that the lawn does not show under the glass
      f.rect(b.panel, a, c, Math.min(floor, f.base(a), f.base(c)) - 0.5, low + 0.02, plinth, 0.01);
    }
    // The wall goes on up behind the crown, or the lawn on the far side shows over the glass
    f.rect(b.panel, a, c, peak - 0.03, top + 0.02, crown, -0.01);
    // The crown, thinner over the middle of the bay
    const quad = (p: number, u: number, q: number, v: number) => { const [l, m, r, o] = (f.side === "S" || f.side === "W") === p < q ? [p, u, q, v] : [q, v, p, u]; b.panel.quad(f.p(l, m, out), f.p(r, o, out), f.p(r, top, out), f.p(l, top, out), crown); };
    quad(a, spring, mid, peak); quad(mid, peak, c, spring);
  }
  // Behind each pillar the wall closes the joint between two panes, or daylight shows through beside it
  for (let i = 0; i <= bays; i++) if (!(skip.includes(i) && skip.includes(i - 1))) { const c = from + step * i, low = Math.min(floor, f.base(c)) - 0.5; f.rect(b.panel, i ? c - 0.2 : c, i < bays ? c + 0.2 : c, low, peak, SILVER, -0.04); }
  for (let i = 0; i <= bays; i++) { const c = from + step * i; f.box(b.panel, c - posts / 2, c + posts / 2, Math.min(floor, f.base(c), f.base(c, 1.6)) - 0.6, spring + 0.1, out, crown); }
}
