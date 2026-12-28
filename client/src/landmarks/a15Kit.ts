import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { plotPoint } from "../a04Site";
import { A15_DATUM, HALL_PLOT, WING_PLOT, type Box } from "../a15Plans";
import { ENTRIES, type HallEntry } from "../a15Site";
import type { Terrain } from "../terrain";
import { DARK, GLASS, STEEL, type Glazing } from "./a04Walls";
import { color } from "./a05Shell";
import { Block, type Face } from "./a14Kit";
import type { Accum, EastBuckets } from "./eastShared";

// Building parts of the student, mathematics and science quarter (A15). Every
// block works in its own frame: the campus grid, or the turned frame of the
// Physical Activities Complex, the Student Life Centre or Needles Hall.

export type Frame = "hall" | "wing" | undefined;
export type Span = [from: number, to: number];
export const ALU = color(0xb9bfc0), BRONZE_TRIM = color(0x4f4435), CONCRETE_WARM = color(0xb3a898), BUFF = color(0xb69579), CHARCOAL = color(0x444247), VISION = color(0x5d7f8d), DEEP = color(0x35505c), SOFT = color(0xd1d0cb), BLACK = color(0x2b2c30), PEARL = color(0xd5d5c9);

export class Quarter extends Block {
  constructor(b: EastBuckets, group: THREE.Group, terrain: Terrain, readonly frame: Frame = undefined, floor = A15_DATUM, plot = frame === "hall" ? HALL_PLOT : frame === "wing" ? WING_PLOT : { x: 0, z: 0, angle: 0 }) { super(b, group, terrain, floor, plot); }
  /** The same building in another frame. */
  turned(frame: Frame): Quarter { return new Quarter(this.b, this.group, this.terrain, frame, this.floor); }
  /** A wall between two points, left to right as seen from outside, addressed by metres from its left end. */
  slant(p: Vec2, q: Vec2): { f: Face; len: number } {
    const [x, z] = plotPoint(this.plot, ...p), [u, v] = plotPoint(this.plot, ...q);
    return { f: new Quarter(this.b, this.group, this.terrain, this.frame, this.floor, { x, z, angle: Math.atan2(z - v, u - x) }).face("S", 0), len: Math.hypot(u - x, v - z) };
  }
  /** Walls along an outline from left to right as seen from outside. */
  along(points: Vec2[], draw: (f: Face, len: number, i: number) => void): void { for (let i = 1; i < points.length; i++) { const { f, len } = this.slant(points[i - 1], points[i]); if (len > 0.3) draw(f, len, i - 1); } }
  /** The outside doors that the ground plan gives a building in this frame, drawn on the wall behind them. */
  entrances(id: string, draw: (f: Face, at: number, y: number, entry: HallEntry) => void): void {
    for (const entry of ENTRIES) if (entry.b === id && entry.frame === this.frame) {
      const across = entry.face === "N" || entry.face === "S", f = this.face(entry.face, entry.at[across ? 1 : 0]), at = entry.at[across ? 0 : 1];
      draw(f, at, entry.steps ? entry.y - this.floor : Math.max(entry.y - this.floor, f.base(at)), entry);
    }
  }
  /** Sloping sides between two outlines with the same number of corners. */
  loft(acc: Accum, low: Vec2[], y0: number, high: Vec2[], y1: number, col: THREE.Color): void {
    const flat = low.map(([u, v]) => this.at(u, v)), area = flat.reduce((s, [e, n], i) => { const [p, q] = flat[(i + 1) % flat.length]; return s + e * q - p * n; }, 0), order = low.map((_, i) => area > 0 ? i : low.length - 1 - i);
    order.forEach((i, k) => { const j = order[(k + 1) % order.length]; acc.quad(this.p(low[i][0], y0, low[i][1]), this.p(low[j][0], y0, low[j][1]), this.p(high[j][0], y1, high[j][1]), this.p(high[i][0], y1, high[i][1]), col); });
  }
  /** One roof plane. Its corners run round it, low edge first, left to right as seen from below the slope. */
  plane(acc: Accum, corners: [u: number, y: number, v: number][], col: THREE.Color): void { const [a, b, c, d] = corners.map(q => this.p(...q)); acc.quad(a, b, c, d, col); }
  /** An upright wall under a sloping edge between two points, seen from outside left to right. */
  cheek(acc: Accum, [u, v]: Vec2, y0: number, a: number, [s, t]: Vec2, b: number, col: THREE.Color): void { acc.quad(this.p(u, y0, v), this.p(s, y0, t), this.p(s, b, t), this.p(u, a, v), col); }
  /** A thin square bar between two points at any height. */
  bar([x, y0, z]: [number, number, number], [u, y1, v]: [number, number, number], half: number, col: THREE.Color, acc: Accum = this.b.trim): void {
    const l = Math.hypot(u - x, v - z) || 1, n: Vec2 = [-(v - z) / l * half, (u - x) / l * half], q = (end: boolean, side: number, up: number) => this.p((end ? u : x) + n[0] * side, (end ? y1 : y0) + half * up, (end ? v : z) + n[1] * side);
    acc.quad(q(false, 1, -1), q(true, 1, -1), q(true, 1, 1), q(false, 1, 1), col); acc.quad(q(true, -1, -1), q(false, -1, -1), q(false, -1, 1), q(true, -1, 1), col);
    acc.quad(q(false, 1, 1), q(true, 1, 1), q(true, -1, 1), q(false, -1, 1), col); acc.quad(q(false, -1, -1), q(true, -1, -1), q(true, 1, -1), q(false, 1, -1), col);
  }
}

/** A low glass roof on a pale frame, with bars across its longer side. */
export function skylight(q: Quarter, box: Box, y0: number, y1: number, step: number): void {
  const [l, n, r, o] = box, wide = r - l > o - n, [from, to] = wide ? [l, r] : [n, o], count = Math.max(1, Math.round((to - from) / step));
  q.box(q.b.trim, box, y0, y1, SOFT, { roof: null }); q.cap(q.b.glass, box, y1, VISION);
  for (let i = 0; i <= count; i++) { const s = Math.min(to - 0.1, Math.max(from + 0.1, from + (to - from) * i / count)); q.box(q.b.trim, wide ? [s - 0.07, n, s + 0.07, o] : [l, s - 0.07, r, s + 0.07], y1 - 0.05, y1 + 0.08, SOFT, { roof: SOFT }); }
}

/** Openings of one height at given spans along a wall, with an optional sill. */
export function windows(f: Face, spans: Span[], y0: number, y1: number, options: Glazing = {}, sill?: THREE.Color): void {
  for (const [a, c] of spans) {
    f.glaze(a, c, y0, y1, { glass: VISION, frame: DARK, panes: Math.max(1, Math.round(Math.abs(c - a) / 1.3)), ...options });
    if (sill) f.box(f.m.b.trim, Math.min(a, c) - 0.1, Math.max(a, c) + 0.1, y0 - 0.16, y0 - 0.06, 0.12, sill);
  }
}
/** Spans of equal width round their centres. */
export const about = (centres: number[], width: number): Span[] => centres.map(c => [c - width / 2, c + width / 2]);
/** Bands across a wall from bottom to top. */
export function bands(f: Face, a: number, c: number, rows: [y0: number, y1: number, col: THREE.Color, acc?: Accum][], out = 0.025): void { for (const [y0, y1, col, acc = f.m.b.panel] of rows) f.rect(acc, a, c, y0, y1, col, out); }
/** A continuous strip of glass with uprights at a steady distance. */
export const ribbon = (f: Face, a: number, c: number, y0: number, y1: number, step = 1.5, options: Glazing = {}): void => f.glaze(a, c, y0, y1, { panes: Math.max(1, Math.round(Math.abs(c - a) / step)), glass: VISION, frame: DARK, rim: 0.05, ...options });
/** Glass doors in a slim frame, with a light above where the opening is taller. */
export function glassDoors(f: Face, at: number, y: number, width: number, { top = y + 2.35, frame = ALU, side = 0 }: { top?: number; frame?: THREE.Color; side?: number } = {}): void {
  const leaves = Math.max(1, Math.round(width / 1.1)), w = width / leaves, { trim, glass } = f.m.b;
  f.rect(trim, at - width / 2 - side - 0.1, at + width / 2 + side + 0.1, y - 0.03, Math.max(top, y + 2.25) + 0.1, frame, 0.1);
  for (let i = 0; i < leaves; i++) { const a = at - width / 2 + i * w; f.rect(glass, a + 0.09, a + w - 0.09, y + 0.12, y + 2.14, GLASS, 0.12); f.box(trim, a + w - 0.2, a + w - 0.15, y + 0.9, y + 1.25, 0.18, STEEL, 0.12); }
  if (side) for (const [a, c] of [[at - width / 2 - side, at - width / 2 - 0.08], [at + width / 2 + 0.08, at + width / 2 + side]]) f.rect(glass, a, c, y + 0.12, y + 2.14, GLASS, 0.12);
  if (top > y + 2.7) f.rect(glass, at - width / 2 - side + 0.05, at + width / 2 + side - 0.05, y + 2.28, top, GLASS, 0.12);
}
export const boxOf = ([a, b, c, d]: Box): Vec2[] => [[a, d], [c, d], [c, b], [a, b]];

/** A covered bridge whose floor may climb: solid sides with a glass strip, uprights, a roof and an underside. */
export function covered(q: Quarter, { a, b: to, half, foot, top }: { a: Vec2; b: Vec2; half: number; foot: Vec2; top: Vec2 }, { side, post, roof, under = SOFT, from = 0.2, upto = 0.85, count = 12, truss = false }: { side: THREE.Color; post: THREE.Color; roof: THREE.Color; under?: THREE.Color; from?: number; upto?: number; count?: number; truss?: boolean }): void {
  const { b } = q, l = Math.hypot(to[0] - a[0], to[1] - a[1]), n: Vec2 = [-(to[1] - a[1]) / l, (to[0] - a[0]) / l];
  const at = (k: number, t: number, s: number, out = 0): [number, number, number] => { const y0 = foot[0] + (foot[1] - foot[0]) * k, y1 = top[0] + (top[1] - top[0]) * k; return [a[0] + (to[0] - a[0]) * k + n[0] * s * (half + out), y0 + (y1 - y0) * t, a[1] + (to[1] - a[1]) * k + n[1] * s * (half + out)]; };
  for (const s of [1, -1]) {
    const strip = (t0: number, t1: number, out: number, col: THREE.Color, acc: Accum) => { const [u, v] = s > 0 ? [0, 1] : [1, 0]; q.plane(acc, [at(u, t0, s, out), at(v, t0, s, out), at(v, t1, s, out), at(u, t1, s, out)], col); };
    strip(0, 1, 0, side, b.panel); strip(from, upto, 0.04, VISION, b.glass);
    for (let i = 0; i <= count; i++) q.bar(at(i / count, 0.02, s, 0.08), at(i / count, 0.98, s, 0.08), 0.04, post);
    if (truss) for (let i = 0; i < count; i++) q.bar(at(i / count, i % 2 ? upto : from, s, 0.12), at((i + 1) / count, i % 2 ? from : upto, s, 0.12), 0.07, post);
    for (const t of [0.02, from, upto, 0.98]) q.bar(at(0, t, s, 0.08), at(1, t, s, 0.08), 0.04, post);
  }
  q.plane(b.roof, [at(0, 1, 1, 0.1), at(1, 1, 1, 0.1), at(1, 1, -1, 0.1), at(0, 1, -1, 0.1)], roof); q.plane(b.trim, [at(0, 0, -1, 0.1), at(1, 0, -1, 0.1), at(1, 0, 1, 0.1), at(0, 0, 1, 0.1)], under);
}
