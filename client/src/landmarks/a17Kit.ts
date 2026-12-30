import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { plotPoint } from "../a04Site";
import { DOORS, type Door } from "../a17Doors";
import { DATUM, FRAMES, type College as Id } from "../a17Plans";
import type { Terrain } from "../terrain";
import { DARK, STEEL, type Glazing, type Rect } from "./a04Walls";
import { color } from "./a05Shell";
import { Hall } from "./a13Kit";
import type { Block, Box, Face } from "./a14Kit";
import { North } from "./a16Kit";
import type { Accum, EastBuckets } from "./eastShared";

// Walls of the university colleges and Health Services (A17), laid out in the
// axes of each college with heights above its datum.

export const BASE = -5, SMOKE = color(0x3c4a52), CLEAR = color(0x8fa4aa), PALE = color(0xd1cac2), ALU = color(0x868b8e), MEMBRANE = color(0x6d6966);

/** Lines round an outline in the order in which its walls are seen from outside, left to right. */
export const turned = (ring: Vec2[]): Vec2[] => ring.reduce((sum, [a, b], i) => { const [c, d] = ring[(i + 1) % ring.length]; return sum + a * d - c * b; }, 0) > 0 ? [...ring].reverse() : ring;

export class College extends North {
  private readonly halls: Hall;
  constructor(b: EastBuckets, group: THREE.Group, terrain: Terrain, id: Id) {
    super(b, group, terrain, DATUM[id], FRAMES[id]);
    this.halls = new Hall(b, group, terrain, DATUM[id]);
  }
  override solid(acc: Accum, ring: Vec2[], y0: number, y1: number, col: THREE.Color, options?: Parameters<Block["solid"]>[5]): void { super.solid(acc, turned(ring), y0, y1, col, options); }
  /** A wall between two points, left to right as seen from outside. Places on it are metres from its left end. */
  front(p: Vec2, q: Vec2): Face { return this.halls.slant(plotPoint(this.plot, ...p), plotPoint(this.plot, ...q)).f; }
  /** Axes of their own for a part that stands at an angle: `u` runs along the wall from `p` to `q`, and `v` out of it. */
  along(p: Vec2, q: Vec2): North { const [a, b] = [plotPoint(this.plot, ...p), plotPoint(this.plot, ...q)]; return new North(this.b, this.group, this.terrain, this.floor, { x: a[0], z: a[1], angle: Math.atan2(a[1] - b[1], b[0] - a[0]) }); }
  /** The four walls of a box: north, east, south and west. */
  sides([a, b, c, d]: Box): [Face, Face, Face, Face] { return [this.front([c, b], [a, b]), this.front([c, d], [c, b]), this.front([a, d], [c, d]), this.front([a, b], [a, d])]; }
  /** The doors of a building. The wall is addressed from the middle of its door. */
  entries(id: string, draw: (f: Face, y: number, door: Door) => void): void {
    for (const door of DOORS) if (door.b === id) {
      const [x, z] = door.at, [u, v] = door.out, f = this.front([x, z], [x + v, z - u]);
      draw(f, door.y === undefined ? f.base(0) : door.steps ? door.y : Math.max(door.y, f.base(0)), door);
    }
  }
  /** Stands on the ground at a place: level of the paving above the datum. */
  low(u: number, v: number): number { return this.ground(u, v); }
  /** A canopy on posts. */
  shelter(box: Box, y0: number, y1: number, col: THREE.Color, posts: Vec2[], r = 0.09): void {
    this.box(this.b.panel, box, y0, y1, col, { roof: col, under: col });
    for (const [u, v] of posts) this.post(u, v, Math.min(0, this.ground(u, v)) - 0.4, y0 + 0.02, r, STEEL, 8);
  }
  /** Ridges across a long roof between the valleys at `lines`. Each end of a fold is a gable, glazed up to the roof. */
  folds([a, b, c, d]: Box, valleys: number | number[], pitch: number, eave: number, ridge: number, col: THREE.Color, fascia: THREE.Color, wall: [number, number] = [a, c], glass?: THREE.Color): void {
    const lines = typeof valleys === "number" ? Array.from({ length: valleys + 1 }, (_, i) => b + (d - b) * i / valleys) : valleys, { roof, panel } = this.b, p = (x: number, y: number, z: number) => this.p(x, y, z);
    lines.slice(1).forEach((w, i) => {
      const v = lines[i], mid = v + pitch / 2, end = w - v < pitch - 0.05 ? ridge - (ridge - eave) * Math.max(0, w - mid) / (pitch / 2) : eave, flat = w <= mid, top = flat ? eave : ridge;
      if (flat) roof.quad(p(a, eave, w), p(c, eave, w), p(c, eave, v), p(a, eave, v), col);
      else { roof.quad(p(a, ridge, mid), p(c, ridge, mid), p(c, eave, v), p(a, eave, v), col); roof.quad(p(a, end, w), p(c, end, w), p(c, ridge, mid), p(a, ridge, mid), col); }
      for (const [x, back, out] of [[a, wall[0], -0.012], [c, wall[1], 0.012]]) {
        const west = out < 0, tri = (acc: Accum, u: number, q: [number, number][], tone: THREE.Color) => { for (let n = 1; n < q.length - 1; n++) { const [f, g, h] = west ? [q[0], q[n], q[n + 1]] : [q[0], q[n + 1], q[n]]; acc.tri(p(u, f[0], f[1]), p(u, g[0], g[1]), p(u, h[0], h[1]), tone); } };
        if (Math.abs(x - back) > 0.01) { const under = [p(x, eave, v), p(x, eave, w), p(back, eave, w), p(back, eave, v)] as const; if (west) panel.quad(under[3], under[2], under[1], under[0], fascia); else panel.quad(under[0], under[1], under[2], under[3], fascia); }
        if (flat) continue;
        tri(panel, x, [[eave, v], [eave, w], ...(end > eave ? [[end, w] as [number, number]] : []), [top, mid]], fascia);
        if (!glass) continue; const drop = 0.13, slope = (ridge - eave) / (pitch / 2), side = drop / slope; tri(this.b.glass, x + out, [[eave, v + side], [eave, end > eave ? w - 0.1 : w - side], ...(end > eave ? [[end - drop, w - 0.1] as [number, number]] : []), [ridge - drop, mid]], glass);
      }
    });
  }
  /** Steel fence on the edge of a roof, a deck or a bridge. */
  rail(points: Vec2[], y: number, h = 1.05, col = DARK): void {
    points.slice(1).forEach((q, i) => {
      const p = points[i], len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(len / 1.4)), at = (k: number): Vec2 => [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n];
      for (const up of [h, h * 0.55]) this.tube([[p[0], y + up, p[1]], [q[0], y + up, q[1]]], up === h ? 0.035 : 0.02, col, 5);
      for (let k = i ? 1 : 0; k <= n; k++) this.tube([[at(k)[0], y - 0.02, at(k)[1]], [at(k)[0], y + h, at(k)[1]]], 0.025, col, 4);
    });
  }
  gable(rect: Rect, eave: number, ridge: number, col: THREE.Color, wall: THREE.Color, over = 0.5, across = false, fascia = PALE): void { this.roof(rect, eave, ridge, col, { over, gable: true, wall, across, fascia }); }
}

/** Windows of one width, given by their left edges, on several floors. */
export function lights(f: Face, starts: number[], width: number, rows: [y0: number, y1: number][], glazing: Glazing = {}, sill?: THREE.Color): void {
  for (const [y0, y1] of rows) for (const s of starts) {
    f.glaze(s, s + width, y0, y1, { frame: DARK, glass: SMOKE, rim: 0.05, ...glazing });
    if (sill && f.base(s + width / 2, 0.4) < y0 - 0.3) f.box(f.m.b.trim, s - 0.08, s + width + 0.08, y0 - 0.14, y0 - 0.05, 0.1, sill);
  }
}
/** Panels of one width, given by their left edges. */
export function patches(f: Face, acc: Accum, starts: number[], width: number, y0: number, y1: number, col: THREE.Color, out = 0.03): void { for (const s of starts) f.rect(acc, s, s + width, y0, y1, col, out); }
export const bands = (f: Face, len: number, ys: number[], col: THREE.Color, h = 0.12): void => { for (const y of ys) f.rect(f.m.b.trim, 0, len, y - h / 2, y + h / 2, col, 0.025); };
export const steps = (from: number, pitch: number, count: number): number[] => Array.from({ length: count }, (_, i) => from + pitch * i);
