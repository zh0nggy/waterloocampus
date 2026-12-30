import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { DOORS, type Door18 } from "../a18Site";
import { GLASS, OPENINGS } from "./a04Walls";
import { addRail } from "./a05Homes";
import { color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { edge, North, span } from "./a16Kit";
import { addFlatCap, addRingWalls, type Accum } from "./eastShared";

export { color };
// Building parts of Village 1 and Federation Hall (A18), in plot metres.

export const BRICK = color(0x96503a), LIME = color(0xc9c1b0), DARKROOF = color(0x3f4142), CAP = color(0x2e3133), PANE = color(0x5b707c), RIM = color(0xb1b2ab), CONCRETE = color(0xc3bbab), OCHRE = color(0xc8965c), SIDING = color(0xa39a82), METAL = color(0x4a4d50);

/** The sides of an outline, each from its left to its right end as seen from outside. */
export function sidesOf(ring: Vec2[]): [Vec2, Vec2][] {
  const area = ring.reduce((sum, [a, b], i) => { const [c, d] = ring[(i + 1) % ring.length]; return sum + a * d - c * b; }, 0), r = area > 0 ? [...ring].reverse() : ring;
  return r.map((p, i): [Vec2, Vec2] => [p, r[(i + 1) % r.length]]).filter(([p, q]) => span(p, q) > 0.02);
}
export class Hall extends North {
  /** Lowest ground along a line, in heights above the datum. */
  low(points: Vec2[]): number { return Math.min(...points.flatMap((p, i) => { const q = points[(i + 1) % points.length]; return [0, 0.25, 0.5, 0.75].map(t => this.ground(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)); })); }
  /** Walls from below the ground up to a flat roof with a dark rim. */
  mass(acc: Accum, ring: Vec2[], top: number, col: THREE.Color, { roof = DARKROOF, rim = CAP as THREE.Color | null, from }: { roof?: THREE.Color; rim?: THREE.Color | null; from?: number } = {}): void {
    const at = ring.map(([x, z]) => this.at(x, z)), y0 = from ?? this.low(ring) - 0.8;
    addRingWalls(acc, at, this.floor + y0, this.floor + top - (rim ? 0.13 : 0), col); if (rim) this.belt(ring, top - 0.14, top + 0.02, rim, 0.05);
    addFlatCap(this.b.roof, at, this.floor + top, roof);
  }
  /** A flat band round an outline, standing a little proud of the wall. */
  belt(ring: Vec2[], y0: number, y1: number, col: THREE.Color, out = 0.04): void {
    for (const [p, q] of sidesOf(ring)) { const f = edge(this, p, q); f.box(this.b.trim, -out, span(p, q) + out, y0, y1, out, col); }
  }
  /** A flat slab with an underside. */
  slab(ring: Vec2[], y0: number, y1: number, col: THREE.Color): void { this.solid(this.b.panel, ring, y0, y1, col, { roof: col, under: col }); }
  /** A thin rectangle that lies on a floor or roof. */
  flat([a, c, d, e]: [number, number, number, number], y: number, col: THREE.Color): void { addFlatCap(this.b.trim, ([[a, e], [d, e], [d, c], [a, c]] as Vec2[]).map(p => this.at(...p)), this.floor + y, col); }
  rail(p: Vec2, q: Vec2, y0: number, y1: number, height: number, col: THREE.Color, spacing = 1.4): void { addRail(this.b, this.at(...p), this.at(...q), this.floor + y0, this.floor + y1, height, col, spacing, 0.025); }
  /** Stops the player along a line up to a height. */
  fence(p: Vec2, q: Vec2, top: number, half = 0.08): void { const l = span(p, q) || 1, u = (q[0] - p[0]) / l * half, v = (q[1] - p[1]) / l * half; this.posts.push({ footprint: ([[p[0] - v, p[1] + u], [q[0] - v, q[1] + u], [q[0] + v, q[1] - u], [p[0] + v, p[1] - u]] as Vec2[]).map(o => this.at(...o)), maxY: this.floor + top }); }
  /** The entrances of a building: a wall face that runs through each door, the position along it, and the height of the sill. */
  entries(id: string, draw: (f: Face, at: number, y: number, door: Door18) => void): void {
    for (const d of DOORS) if (d.b === id) { const [x, z] = d.at, [u, v] = d.out, left: Vec2 = [x - v * 3, z + u * 3], right: Vec2 = [x + v * 3, z - u * 3]; draw(edge(this, left, right), 3, d.y - this.floor, d);
      if (d.look === "shutter") continue; // Listed where its leaf is drawn
      const at = this.at(x, z), [e, n] = this.at(x + u, z + v); OPENINGS.push({ kind: "door", at, out: [e - at[0], n - at[1]], half: d.width / 2, y: d.y }); }
  }
}
/** Glass doors in a dark or silver frame with lights beside and above them. */
export function glassDoor(f: Face, at: number, y: number, width: number, h = 2.2, frame = RIM, glass = GLASS): void {
  const { b } = f.m, half = width / 2, leaves = width > 1.5 ? 2 : 1, w = (width - 0.12) / leaves;
  f.rect(b.trim, at - half, at + half, y - 0.02, y + h + 0.08, frame, 0.05);
  for (let i = 0; i < leaves; i++) { const a = at - half + 0.06 + i * w; f.rect(b.panel, a + 0.05, a + w - 0.05, y + 0.1, y + h, glass, 0.06); f.box(b.trim, a + (i ? 0.1 : w - 0.16), a + (i ? 0.16 : w - 0.1), y + 0.85, y + 1.35, 0.13, CAP, 0.05); }
}
/** A plain steel door. */
export function flushDoor(f: Face, at: number, y: number, width: number, col = METAL): void {
  const { b } = f.m; f.rect(b.trim, at - width / 2 - 0.07, at + width / 2 + 0.07, y - 0.02, y + 2.17, RIM, 0.04); f.rect(b.panel, at - width / 2, at + width / 2, y, y + 2.1, col, 0.055); f.box(b.trim, at + width / 2 - 0.2, at + width / 2 - 0.1, y + 0.98, y + 1.04, 0.13, CAP, 0.05);
}
