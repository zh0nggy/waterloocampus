import type * as THREE from "three";
import { color, type Side } from "./a05Shell";
import { DARK, GLASS, Mass, type Glazing, type Rect, type Wall, WHITE } from "./a04Walls";
import type { EastBuckets } from "./eastShared";

// Repeating parts of the apartment blocks between Lester and Hemlock: window
// grids, stacked balconies and shop fronts, measured like the walls they sit on.

export const BLUE = color(0x6f93ae), TEAL = color(0x5a686e), SMOKE = color(0x475056), RAIL = color(0x7f8a90), SILVER = color(0xb9bec0), CREAM = color(0xe4ddcb), INK = color(0x24282c);

export const face = (m: Mass, side: Side, [l, t, r, b]: Rect): Wall =>
  side === "W" ? m.wall("W", l, t) : side === "E" ? m.wall("E", r, b) : side === "N" ? m.wall("N", t, r) : m.wall("S", b, l);
export const span = (side: Side, [l, t, r, b]: Rect): number => side === "W" || side === "E" ? b - t : r - l;
export const floors = (first: number, step: number, count: number): number[] => Array.from({ length: count }, (_, i) => first + step * i);
/** Left ends of `count` openings spread evenly between two points. */
export const spread = (from: number, to: number, count: number, width: number): number[] => {
  const pitch = (to - from) / count;
  return Array.from({ length: count }, (_, i) => from + pitch * (i + 0.5) - width / 2);
};
export function grid(w: Wall, from: number, to: number, count: number, width: number, ys: number[], h: number, options?: Glazing): void {
  for (const y of ys) w.repeat(spread(from, to, count, width), width, y, y + h, options);
}

/** Windows at measured positions, repeated on every floor. */
export function stack(w: Wall, starts: number[], width: number, ys: number[], h: number, options?: Glazing): void {
  for (const y of ys) w.repeat(starts, width, y, y + h, options);
}

/** A tall run of glass with a band at every floor. */
export function curtain(w: Wall, t0: number, t1: number, y0: number, y1: number, step: number, { panes = 4, glass = BLUE, frame = SILVER, band = frame, deep = 0.55, out = 0 }: { panes?: number; glass?: THREE.Color; frame?: THREE.Color; band?: THREE.Color; deep?: number; out?: number } = {}): void {
  const { b } = w.m;
  w.rect(b.glass, t0, t1, y0, y1, glass, out + 0.05, 5);
  for (let y = y0 + step; y < y1 - 0.2; y += step) w.rect(b.trim, t0, t1, y - deep, y, band, out + 0.08);
  for (let i = 0; i <= panes; i++) {
    const t = t0 + (t1 - t0) * i / panes;
    w.rect(b.trim, Math.max(t0, t - 0.045), Math.min(t1, t + 0.045), y0, y1, frame, out + 0.1);
  }
}

export interface Balconies {
  deep?: number; bays?: number; slab?: THREE.Color; rail?: THREE.Color; fin?: THREE.Color; back?: THREE.Color; frame?: THREE.Color;
  /** Solid balustrades instead of glass ones. */
  solid?: boolean;
  /** Share of the bay that is glazed. The rest shows the wall behind. */
  open?: number; h?: number; top?: boolean; finWidth?: number;
}
/** Balconies stacked over each other, with doors behind and fins between the bays. */
export function balconies(w: Wall, t0: number, t1: number, ys: number[], { deep = 1.5, bays = 1, slab = WHITE, rail = RAIL, fin, back = SMOKE, frame = DARK, solid = false, open = 1, h = 2.45, top = true, finWidth = 0.24 }: Balconies = {}): void {
  const { b } = w.m, acc = solid ? b.panel : b.glass, step = ys.length > 1 ? ys[1] - ys[0] : 3;
  for (const y of ys) {
    const wide = (t1 - t0 - 0.24) * open; if (wide > 0) w.glaze(t0 + 0.12, t0 + 0.12 + wide, y, y + h, { panes: Math.max(2, Math.round(wide / 1.5)), frame, glass: back, rim: 0 });
    w.box(b.panel, t0, t1, y - 0.22, y, deep, slab);
    w.box(acc, t0 + 0.03, t1 - 0.03, y + 0.06, y + 1.05, deep - 0.03, rail, deep - 0.09);
    if (!solid) w.box(b.trim, t0, t1, y + 1.05, y + 1.1, deep, frame, deep - 0.1);
    if (!fin) for (const t of [t0 + 0.03, t1 - 0.09]) w.box(acc, t, t + 0.06, y + 0.06, y + 1.05, deep - 0.09, rail, 0);
  }
  const end = ys[ys.length - 1] + step;
  if (top) w.box(b.panel, t0, t1, end - 0.22, end, deep, slab);
  for (let i = 0; i <= bays; i++) {
    const t = t0 + (t1 - t0) * i / bays;
    if (fin) w.box(b.panel, t - finWidth / 2, t + finWidth / 2, ys[0] - 0.22, end, deep + 0.06, fin);
    else if (i && i < bays) w.box(b.panel, t - 0.07, t + 0.07, ys[0], end, deep - 0.1, slab);
  }
}

/** A row of balconies with one stack in each bay. */
export function balconyRow(w: Wall, from: number, to: number, count: number, width: number, ys: number[], options?: Balconies): void {
  for (const t of spread(from, to, count, width)) balconies(w, t, t + width, ys, options);
}

/** A round window in a pale rim. */
export function porthole(w: Wall, t: number, y: number, r: number, glass = SMOKE, out = 0): void {
  const { b } = w.m, n = 14, at = (i: number, s: number, o: number) => w.p(t + s * Math.cos(2 * Math.PI * i / n), y + s * Math.sin(2 * Math.PI * i / n), out + o);
  for (let i = 0; i < n; i++) { b.trim.tri(w.p(t, y, out + 0.04), at(i, r + 0.12, 0.04), at(i + 1, r + 0.12, 0.04), WHITE); b.glass.tri(w.p(t, y, out + 0.08), at(i, r, 0.08), at(i + 1, r, 0.08), glass); }
}

/** Shop glazing down to the paving, with doors that stand on it. */
export function storefront(w: Wall, t0: number, t1: number, y1: number, { bays = 4, doors = [], frame = INK, glass = GLASS, pier, head = 0, sill = 0.35 }: { bays?: number; doors?: number[]; frame?: THREE.Color; glass?: THREE.Color; pier?: THREE.Color; head?: number; sill?: number } = {}): void {
  const { b } = w.m, width = (t1 - t0) / bays;
  for (let i = 0; i < bays; i++) {
    const a = t0 + width * i + (pier ? 0.35 : 0.06), c = t0 + width * (i + 1) - (pier ? 0.35 : 0.06), low = Math.max(w.base(a, 0.5), w.base(c, 0.5), -3) + sill;
    if (low > y1 - 1) continue;
    w.glaze(a, c, low, y1, { panes: Math.max(2, Math.round((c - a) / 1.6)), bars: y1 - low > 3 ? [y1 - 0.9] : [], frame, glass });
    if (pier) for (const t of i ? [t0 + width * i] : []) w.box(b.brick, t - 0.33, t + 0.33, low - sill - 0.5, y1 + 0.3, 0.22, pier);
  }
  if (head) w.box(b.panel, t0, t1, y1 + 0.08, y1 + 0.08 + head, 0.3, frame);
  for (const t of doors) entrance(w, t, frame);
}
/** A pair of glass doors on the paving in front. */
export function entrance(w: Wall, t: number, frame = INK, width = 1.8, at?: number): void {
  w.door(t - width / 2, t + width / 2, at ?? w.base(t, 0.8), 2.25, frame, { glass: 0.86, double: width > 1.4, frame, out: 0.1 });
}
/** A flat canopy with a dark underside. */
export function canopy(w: Wall, t0: number, t1: number, y: number, deep: number, col: THREE.Color, h = 0.35): void {
  w.box(w.m.b.panel, t0, t1, y, y + h, deep, col);
}
/** An outline standing proud of the wall. */
export function outline(w: Wall, t0: number, t1: number, y0: number, y1: number, col: THREE.Color, thick = 0.4, out = 0.45, sides = "LRTB"): void {
  const acc = w.m.b.panel;
  if (sides.includes("L")) w.box(acc, t0, t0 + thick, y0, y1, out, col);
  if (sides.includes("R")) w.box(acc, t1 - thick, t1, y0, y1, out, col);
  if (sides.includes("T")) w.box(acc, t0, t1, y1 - thick, y1, out, col);
  if (sides.includes("B")) w.box(acc, t0, t1, y0, y0 + thick, out, col);
}
/** A handrail along the top of a flat roof or terrace. */
export function parapetRail(m: Mass, [l, t, r, b]: Rect, y: number, col = RAIL): void {
  for (const rect of [[l, t, r, t + 0.07], [l, b - 0.07, r, b], [l, t, l + 0.07, b], [r - 0.07, t, r, b]] as Rect[]) m.block(m.b.glass, rect, y, y + 1.05, col);
}

/** Wall colours are written down as Street View shows them. The brick and panel
 * textures and the tone curve darken them again, so they are lifted here once.
 * Glass loses some of the blue of its texture and reads as slate, like the windows on site. */
export function liftWalls(b: EastBuckets): void {
  for (const [acc, power] of [[b.brick, 0.62], [b.panel, 0.8], [b.siding, 0.76]] as const) for (let i = 0; i < acc.count * 3; i++) acc.col[i] = acc.col[i] ** power;
  for (let i = 0; i < b.glass.count; i++) { b.glass.col[i * 3] *= 2.1; b.glass.col[i * 3 + 1] *= 1.65; b.glass.col[i * 3 + 2] *= 1.1; }
  // The sun here is warm, so pale walls take a little blue to stay neutral.
  for (const acc of [b.brick, b.panel, b.siding, b.trim]) for (let i = 0; i < acc.count; i++) { acc.col[i * 3] *= 0.96; acc.col[i * 3 + 2] *= 1.12; }
}
