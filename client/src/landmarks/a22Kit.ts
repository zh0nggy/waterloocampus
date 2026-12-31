import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { DOORS, type Door } from "../a22Site";
import type { Terrain } from "../terrain";
import { DARK, type Glazing } from "./a04Walls";
import { color } from "./a05Shell";
import type { Box, Face } from "./a14Kit";
import { North } from "./a16Kit";
import type { EastBuckets } from "./eastShared";

// Building parts of the School of Optometry, Bright Starts and innoTECH (A22).
// All of them follow the campus grid, so an opening is given by its place along
// the grid and by heights above the datum of its building.

export const CHESTNUT = color(0x87564b), PEARL = color(0xc9c7bf), DOVE = color(0xa9aaa5), MIST = color(0x7f9496), RIBBON = color(0x2b353c), SMOKE = color(0x3c4a52), PLINTH = color(0xbab4a6), COPE = color(0x5b4540), METAL = color(0x868b8e), ROOF = color(0x74726f), TIMBER = color(0x7d5a3c);

export class Valley extends North {
  constructor(b: EastBuckets, group: THREE.Group, terrain: Terrain, datum: number) { super(b, group, terrain, datum); }
  /** The doors that the ground plan gives a building, each on its wall. */
  each(id: string, draw: (f: Face, at: number, y: number, door: Door) => void): void {
    for (const door of DOORS) if (door.b === id) { const { at: [x, z], out: [p, q] } = door; draw(this.face(q < 0 ? "N" : q > 0 ? "S" : p > 0 ? "E" : "W", q ? z : x), q ? x : z, door.y - this.floor, door); }
  }
  /** Steel fence along an edge. Heights above the datum are given at each point. */
  rail(points: [x: number, y: number, z: number][], h = 1.05, col = DARK): void {
    points.slice(1).forEach(([c, e, d], i) => {
      const [a, y, b] = points[i], n = Math.max(1, Math.round(Math.hypot(c - a, d - b) / 1.4)), at = (k: number): [number, number, number] => [a + (c - a) * k / n, y + (e - y) * k / n, b + (d - b) * k / n];
      for (const up of [h, h * 0.55]) this.tube([[a, y + up, b], [c, e + up, d]], up === h ? 0.035 : 0.02, col, 5);
      for (let k = i ? 1 : 0; k <= n; k++) { const [u, v, w] = at(k); this.tube([[u, v - 0.02, w], [u, v + h, w]], 0.025, col, 4); }
    });
  }
  /** A canopy on posts. */
  shelter(box: Box, y0: number, y1: number, col: THREE.Color, posts: Vec2[], r = 0.09): void {
    this.box(this.b.panel, box, y0, y1, col, { roof: col, under: col });
    for (const [u, v] of posts) this.post(u, v, Math.min(0, this.ground(u, v)) - 0.4, y0 + 0.02, r, col, 8);
  }
}
/** A continuous band of windows between two places. */
export const band = (f: Face, a: number, b: number, y0: number, y1: number, step: number, glazing: Glazing = {}): void => f.glaze(a, b, y0, y1, { panes: Math.max(1, Math.round((b - a) / step)), rim: 0.05, frame: DARK, glass: RIBBON, ...glazing });
/** Glass doors with a light above them, or a plain steel door. */
export function entrance(f: Face, at: number, y: number, door: Door, { h = 2.35, over = 0, frame = DARK, glass = SMOKE } = {}): void {
  if (door.kind === "plain") { f.door(at, y, door.width, { col: METAL, frame, glass: 0, h: 2.2 }); return; }
  if (door.width > 3) for (const s of [-1, 1]) f.door(at + s * door.width / 4, y, door.width / 2 - 0.14, { col: frame, frame, h }); else f.door(at, y, door.width, { col: frame, frame, h });
  if (over > 0.25) f.glaze(at - door.width / 2, at + door.width / 2, y + h + 0.12, y + h + over, { frame, glass, rim: 0.05, panes: door.width > 1.5 ? 2 : 1 });
}
