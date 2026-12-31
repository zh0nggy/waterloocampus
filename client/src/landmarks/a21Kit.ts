import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { toSite } from "../a05Site";
import { DATUM, FRAMES, type Frame } from "../a21Plans";
import { DOORS, type Door } from "../a21Site";
import type { Terrain } from "../terrain";
import { DARK } from "./a04Walls";
import { color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { North } from "./a16Kit";
import type { Accum, EastBuckets } from "./eastShared";

// Building parts of the Icefield, the Field House and Brubacher House (A21), in the axes of the ground plan with heights
// above the datum of each building.

export const TAN = color(0xa98f6c), BLOCK = color(0xaaa79f), WHITE = color(0xd9dad5), TAUPE = color(0x9f988c), GOLD = color(0xc4982f), CLAY = color(0xa4593a), RIM = color(0xb9bebf), SKIRT = color(0x57504a), TEAL = color(0x4f8078), PALE_GLASS = color(0x8fa7b1), NIGHT = color(0x3a4047), LEAF = color(0x4a4f52), ROOF = color(0x65676a);

export class Court extends North {
  constructor(b: EastBuckets, group: THREE.Group, terrain: Terrain, readonly frame: Frame) { super(b, group, terrain, DATUM[frame], FRAMES[frame]); }
  /** The wall from its left to its right end as seen from outside. */
  between(left: Vec2, right: Vec2): Face {
    const [a, c] = [toSite(...this.at(...left)), toSite(...this.at(...right))];
    return new North(this.b, this.group, this.terrain, this.floor, { x: a[0], z: a[1], angle: Math.atan2(a[1] - c[1], c[0] - a[0]) }).face("S", 0);
  }
  /** The doors that the ground plan gives a building, each on the wall round it. */
  each(id: string, draw: (f: Face, at: number, y: number, door: Door) => void): void {
    for (const door of DOORS) if (door.b === id) { const { at: [u, v], out: [p, q], y } = door; draw(this.between([u - q * 4, v + p * 4], [u + q * 4, v - p * 4]), 4, y, door); }
  }
  /** Sloping sides between two outlines with the same number of corners. Corners that meet in one point close the slope. */
  frustum(acc: Accum, low: Vec2[], y0: number, high: Vec2[], y1: number, col: THREE.Color): void {
    const turn = low.reduce((s, [a, b], i) => { const [c, d] = low[(i + 1) % low.length]; return s + a * d - c * b; }, 0) > 0;
    low.forEach((p, i) => {
      const j = (i + 1) % low.length, [a, b, c, d] = turn ? [low[j], p, high[i], high[j]] : [p, low[j], high[j], high[i]], at = (q: Vec2, y: number) => this.p(q[0], y, q[1]);
      if (Math.hypot(c[0] - d[0], c[1] - d[1]) < 0.01) acc.tri(at(a, y0), at(b, y0), at(c, y1), col); else acc.quad(at(a, y0), at(b, y0), at(c, y1), at(d, y1), col);
    });
  }
}
/** Glass doors in a dark frame, a plain steel door or an overhead door. */
export function opening(f: Face, at: number, y: number, { width, kind, h = 2.28 }: Door): void {
  if (kind === "garage") f.shutter(at - width / 2, at + width / 2, y, y + h, RIM);
  else if (kind === "plain") f.door(at, y, width, { col: LEAF, frame: DARK, glass: 0, h });
  else f.door(at, y, width, { col: DARK, frame: DARK, h: 2.4 });
}
