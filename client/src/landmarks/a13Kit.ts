import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { ENTRIES, type Entry } from "../a13Site";
import type { Box } from "../a13Plans";
import { GLASS, type Glazing } from "./a04Walls";
import { color } from "./a05Shell";
import { Block, Face } from "./a14Kit";
import type { Accum } from "./eastShared";

// Walls of the arts, environment and south campus buildings (A13), in plot
// metres along the campus grid with heights above the datum of the quarter.

export type Span = [from: number, to: number];
export const SASH = color(0x3a3f43), PANE = color(0x6f8f9d), TINT = color(0x5f8282), LOUVER = color(0x4a4f52), BLACK = color(0x2b2e31);

/** A wall whose windows stay clear of the ground: a sill is raised above a lawn that climbs the wall, and a window that would be buried is left out. */
class Front extends Face {
  override glaze(a: number, b: number, y0: number, y1: number, options: Glazing = {}): void {
    const [lo, hi] = a < b ? [a, b] : [b, a], wide = hi - lo, n = Math.max(2, Math.ceil(wide / 0.8)), top = Math.max(...Array.from({ length: n + 1 }, (_, i) => Math.max(this.base(lo + wide * i / n, 0.3), this.base(lo + wide * i / n, 0.8))));
    if (top < y0 + 0.05 || y1 < y0 + 0.5) return super.glaze(a, b, y0, y1, options);
    // A long strip is cut up, so that only its buried part changes
    if (wide > 4) { const k = Math.ceil(wide / 2.6); for (let i = 0; i < k; i++) this.glaze(lo + wide * i / k, lo + wide * (i + 1) / k, y0, y1, { ...options, panes: 2 }); return; }
    const low = top + 0.12; if (y1 - low < 0.45) return;
    super.glaze(a, b, low, y1, { ...options, bars: options.bars?.filter(y => y > low + 0.25) });
  }
}

export class Hall extends Block {
  override face(side: "N" | "E" | "S" | "W", line: number): Face { return new Front(this, side, line); }
  /** A wall between any two points, left to right as seen from outside. It is addressed by metres from its left end. */
  slant([x, z]: Vec2, [u, v]: Vec2): { f: Face; len: number } {
    const turned = new Block(this.b, this.group, this.terrain, this.floor, { x, z, angle: Math.atan2(z - v, u - x) });
    return { f: new Front(turned, "S", 0), len: Math.hypot(u - x, v - z) };
  }
  /** The outside doors that the ground plan gives a building, drawn on the wall behind them. */
  override doors(id: string, draw: (f: Face, at: number, y: number, entry: Entry) => void): void {
    for (const entry of ENTRIES) if (entry.b === id) {
      const across = entry.face === "N" || entry.face === "S", f = this.face(entry.face, entry.at[across ? 1 : 0]), at = entry.at[across ? 0 : 1];
      draw(f, at, entry.steps ? entry.y : Math.max(entry.y, f.base(at)), entry);
    }
  }
  /** A roof that slopes from its north edge to its south edge, with walls down to a flat roof. */
  wedge([a, b, c, d]: Box, foot: number, north: number, south: number, wall: THREE.Color, top: THREE.Color, thin = false): void {
    const { b: acc } = this, p = (x: number, y: number, z: number) => this.p(x, y, z), low = thin ? 0.08 : 0;
    const base = (z: number) => thin ? north + (south - north) * (z - b) / (d - b) - low : foot;
    acc.trim.quad(p(a, south, d), p(c, south, d), p(c, north, b), p(a, north, b), top);
    acc.panel.quad(p(c, base(b), b), p(a, base(b), b), p(a, north, b), p(c, north, b), wall);
    acc.panel.quad(p(a, base(d), d), p(c, base(d), d), p(c, south, d), p(a, south, d), wall);
    acc.panel.quad(p(a, base(b), b), p(a, base(d), d), p(a, south, d), p(a, north, b), wall);
    acc.panel.quad(p(c, base(d), d), p(c, base(b), b), p(c, north, b), p(c, south, d), wall);
    if (thin) { acc.trim.quad(p(a, north - low, b), p(c, north - low, b), p(c, south - low, d), p(a, south - low, d), wall); for (const x of [a + 0.8, c - 0.8]) { this.post(x, b + 0.4, foot, north - low, 0.05, wall, 5); this.post(x, d - 0.4, foot, south - low, 0.05, wall, 5); } }
  }
  /** A thin bar between two points at different heights. */
  brace([x, z]: Vec2, y0: number, [u, v]: Vec2, y1: number, half: number, col: THREE.Color): void {
    const l = Math.hypot(u - x, v - z), n: Vec2 = [-(v - z) / l * half, (u - x) / l * half], { trim } = this.b;
    const q = (at: Vec2, y: number, side: number, up: number) => this.p(at[0] + n[0] * side, y + half * up, at[1] + n[1] * side), a: Vec2 = [x, z], c: Vec2 = [u, v];
    trim.quad(q(a, y0, 1, -1), q(c, y1, 1, -1), q(c, y1, 1, 1), q(a, y0, 1, 1), col); trim.quad(q(c, y1, -1, -1), q(a, y0, -1, -1), q(a, y0, -1, 1), q(c, y1, -1, 1), col);
    trim.quad(q(a, y0, 1, 1), q(c, y1, 1, 1), q(c, y1, -1, 1), q(a, y0, -1, 1), col); trim.quad(q(a, y0, -1, -1), q(c, y1, -1, -1), q(c, y1, 1, -1), q(a, y0, 1, -1), col);
  }
}

/** Windows of one height at given spans along a wall. */
export function windows(f: Face, spans: Span[], y0: number, y1: number, options: Glazing = {}, sill?: THREE.Color): void {
  for (const [a, c] of spans) {
    f.glaze(a, c, y0, y1, { frame: SASH, glass: GLASS, ...options });
    if (sill) f.box(f.m.b.trim, a - 0.1, c + 0.1, y0 - 0.14, y0 - 0.05, 0.12, sill);
  }
}
/** Spans of equal width round their centres. */
export const about = (centres: number[], width: number): Span[] => centres.map(c => [c - width / 2, c + width / 2]);
/** Bands of colour across a wall. */
export function bands(f: Face, acc: Accum, a: number, c: number, rows: [y0: number, y1: number, col: THREE.Color][], out = 0.03): void { for (const [y0, y1, col] of rows) f.rect(acc, a, c, y0, y1, col, out); }
/** Glass doors in a dark frame, with a light over them where the opening is taller. */
export function glassDoor(f: Face, at: number, y: number, width: number, top = y + 2.3, frame = SASH, out = 0): void {
  f.door(at, y, width, { h: 2.2, glass: 0.9, frame, col: frame, out: out + 0.05 });
  if (top > y + 2.7) f.glaze(at - width / 2, at + width / 2, y + 2.38, top, { frame, glass: GLASS, out });
}
/** A strip window folded outwards in the middle, so that its two panes face different ways. */
export function folded(f: Face, at: number, y0: number, y1: number, wide: number, deep: number, frame: THREE.Color): void {
  const { glass, trim } = f.m.b, edge = f.side === "S" || f.side === "W" ? 1 : -1, l = at - edge * wide / 2, r = at + edge * wide / 2;
  glass.quad(f.p(l, y0, 0.03), f.p(at, y0, deep), f.p(at, y1, deep), f.p(l, y1, 0.03), PANE); glass.quad(f.p(at, y0, deep), f.p(r, y0, 0.03), f.p(r, y1, 0.03), f.p(at, y1, deep), GLASS);
  for (const y of [y0, y1]) { const [p, q] = y === y0 ? [l, r] : [r, l]; trim.tri(f.p(q, y, 0.03), f.p(at, y, deep), f.p(p, y, 0.03), frame); }
  f.box(trim, at - 0.045, at + 0.045, y0, y1, deep + 0.03, frame, deep - 0.05);
  for (const c of [l, r]) f.box(trim, c - 0.05, c + 0.05, y0, y1, 0.07, frame);
}
