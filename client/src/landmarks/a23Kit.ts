import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { toSite } from "../a05Site";
import { DATUM, FRAMES, type Frame } from "../a23Plans";
import { DOORS, type Door } from "../a23Site";
import type { Obstacle } from "../collision";
import type { Terrain } from "../terrain";
import { DARK } from "./a04Walls";
import { color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { North } from "./a16Kit";
import type { EastBuckets } from "./eastShared";

// Building parts of the Research and Technology Park (A23). Walls are laid out
// along the edges of an outline, in metres from the left end as seen from outside,
// with heights above the main floor of the building.

export const WHITE = color(0xe4e5e2), SILVER = color(0xb9bfc2), NIGHT = color(0x2f3c49), LINE = color(0xc9ced0), PALE = color(0xd6d1c4), BRICK = color(0x7d4338), SKY = color(0x9db7c0), FROST = color(0xc3d3d3), GRAVEL = color(0x9d978b), SEDUM = color(0x7c7348);

/** A building in its own axes. */
export class Park extends North {
  constructor(b: EastBuckets, group: THREE.Group, terrain: Terrain, readonly frame: Frame) { super(b, group, terrain, DATUM[frame], FRAMES[frame]); }
  /** The wall from its left to its right end as seen from outside. */
  between(left: Vec2, right: Vec2): Face {
    const [a, c] = [toSite(...this.at(...left)), toSite(...this.at(...right))];
    return new North(this.b, this.group, this.terrain, this.floor, { x: a[0], z: a[1], angle: Math.atan2(a[1] - c[1], c[0] - a[0]) }).face("S", 0);
  }
  /** The doors that the ground plan gives a building, each on the wall round it. */
  each(id: string, draw: (f: Face, at: number, y: number, door: Door) => void): void {
    for (const door of DOORS) if (door.b === id) { const { at: [u, v], out: [p, q] } = door, f = this.between([u - q * 4, v + p * 4], [u + q * 4, v - p * 4]); draw(f, 4, Math.max(door.y ?? -9, f.base(4)), door); }
  }
  /** Something solid between two heights above the floor, which people pass below and stand on. */
  solidBetween(ring: Vec2[], y0: number | null, y1: number): Obstacle { return { footprint: ring.map(([u, v]) => this.at(u, v)), maxY: this.floor + y1, ...(y0 === null ? {} : { minY: this.floor + y0 }) }; }
}

export interface Edge { f: Face; len: number; left: Vec2; right: Vec2 }
/** Every wall of an outline, in its order. */
export function edges(m: Park, ring: Vec2[]): Edge[] {
  const area = ring.reduce((s, [a, b], i) => { const [c, d] = ring[(i + 1) % ring.length]; return s + a * d - c * b; }, 0);
  return ring.map((p, i) => { const q = ring[(i + 1) % ring.length], [left, right] = area > 0 ? [q, p] : [p, q]; return { f: m.between(left, right), len: Math.hypot(q[0] - p[0], q[1] - p[1]), left, right }; }).filter(e => e.len > 0.05);
}
/** Glass doors in a dark frame, a plain steel door or an overhead door. */
export function opening(f: Face, at: number, y: number, { width, kind = "plain", h = 2.3 }: Door, over = 0.6): void {
  if (kind === "garage") { f.shutter(at - width / 2, at + width / 2, y, y + h, SILVER); return; }
  if (kind === "plain") { f.door(at, y, width, { col: SILVER, frame: DARK, glass: 0, h: 2.15 }); return; }
  if (width < 2.6) f.door(at, y, width, { col: DARK, frame: DARK, h }); else { f.door(at - width / 4, y, width / 2 - 0.12, { col: DARK, frame: DARK, h }); f.door(at + width / 4, y, width / 2 - 0.12, { col: DARK, frame: DARK, h }); }
  if (over > 0.2) f.glaze(at - width / 2, at + width / 2, y + h + 0.14, y + h + over, { panes: Math.max(2, Math.round(width / 1.1)), rim: 0.06, frame: DARK, glass: NIGHT, out: 0.03 });
}
