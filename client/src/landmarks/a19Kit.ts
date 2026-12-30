import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { toSite } from "../a05Site";
import { DATUM, FRAMES, type Frame } from "../a19Plans";
import { DOORS, type Door } from "../a19Site";
import type { Terrain } from "../terrain";
import { DARK } from "./a04Walls";
import { color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { North } from "./a16Kit";
import type { EastBuckets } from "./eastShared";

// Building parts shared by the residences west of Village 1 (A19). Walls are
// laid out along the edges of an outline, in metres from the left end as seen
// from outside, with heights above the datum of the building.

export const FRAME = color(0xd9d6cb), COPING = color(0x3b3a3a), BROWN = color(0x5d4b35), PALE = color(0xcfc7b7), WHITE = color(0xe9e8e3);

/** A building in its own axes. */
export class West extends North {
  constructor(b: EastBuckets, group: THREE.Group, terrain: Terrain, readonly frame: Frame) { super(b, group, terrain, DATUM[frame], FRAMES[frame]); }
  /** The wall from its left to its right end as seen from outside. */
  between(left: Vec2, right: Vec2): Face {
    const [a, c] = [toSite(...this.at(...left)), toSite(...this.at(...right))];
    return new North(this.b, this.group, this.terrain, this.floor, { x: a[0], z: a[1], angle: Math.atan2(a[1] - c[1], c[0] - a[0]) }).face("S", 0);
  }
  /** The wall round a door, with the middle of the door at `half`. */
  doorway({ at: [u, v], out: [p, q] }: Door, half = 4): Face { return this.between([u - q * half, v + p * half], [u + q * half, v - p * half]); }
  /** The doors that the ground plan gives a building. */
  each(id: string, draw: (f: Face, at: number, y: number, door: Door) => void): void {
    for (const door of DOORS) if (door.b === id) { const f = this.doorway(door); draw(f, 4, Math.max(door.y ?? -9, f.base(4)), door); }
  }
}

export interface Edge { f: Face; len: number; left: Vec2; right: Vec2; /** Lengths of the walls beside it, left and right. */ beside: [number, number]; /** Middles of the doors in it, from the left. */ doors: number[] }
/** Every wall of an outline. */
export function edges(m: West, ring: Vec2[], id = ""): Edge[] {
  const area = ring.reduce((s, [a, b], i) => { const [c, d] = ring[(i + 1) % ring.length]; return s + a * d - c * b; }, 0), turn = area > 0 ? [...ring].reverse() : ring, n = turn.length;
  const span = (i: number) => { const [a, b] = turn[(i + n) % n], [c, d] = turn[(i + 1 + n) % n]; return Math.hypot(c - a, d - b); };
  return turn.map((left, i) => {
    const right = turn[(i + 1) % n], len = span(i), [u, v] = [(right[0] - left[0]) / len, (right[1] - left[1]) / len];
    const doors = DOORS.filter(d => d.b === id).map(({ at: [p, q] }) => [(p - left[0]) * u + (q - left[1]) * v, Math.abs((q - left[1]) * u - (p - left[0]) * v)]).filter(([t, off]) => off < 0.3 && t > -0.2 && t < len + 0.2).map(([t]) => t);
    return { f: m.between(left, right), len, left, right, beside: [span(i - 1), span(i + 1)], doors };
  });
}
/** Parts of a run that stay clear of doors. */
export function clear(from: number, to: number, doors: number[], room = 1.3): [number, number][] {
  let out: [number, number][] = [[from, to]];
  for (const d of doors) out = out.flatMap(([a, b]): [number, number][] => d + room <= a || d - room >= b ? [[a, b]] : [[a, d - room], [d + room, b]]);
  return out.filter(([a, b]) => b - a > 0.9);
}
/** Glass doors in a light frame with a light above them, or plain ones. */
export function entrance(f: Face, at: number, y: number, door: Door, { frame = DARK, over = 0.45, h = 2.25 } = {}): void {
  if (door.plain) { f.door(at, y, door.width, { col: BROWN, glass: 0, h: 2.15 }); return; }
  if (over) f.glaze(at - door.width / 2, at + door.width / 2, y + h + 0.12, y + h + over, { frame, rim: 0.08, panes: door.width > 1.5 ? 2 : 1 });
  f.door(at, y, door.width, { col: frame, frame, h });
}
