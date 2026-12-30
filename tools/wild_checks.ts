// Tall grass and bushes only where the satellite picture shows them. Each area traces the outlines of its wild ground from
// that picture with .claude/skills/campus-hanzpo-verification/scripts/satellite.py, and lists its beds and hedges by place.
import type { Vec2 } from "@wc/shared";
import { pointInRing } from "../client/src/pavement";
type Fault = [string, string];
type Inside = (x: number, z: number) => boolean;

const say = (x: number, z: number) => `(${x.toFixed(1)}, ${z.toFixed(1)})`;
const away = (x: number, z: number, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z); };

/** No plant stands on a mown lawn: each one is inside an outline, or on the line of a bed or hedge. */
export function lawnFaults(plants: [x: number, z: number, r: number, h: number][], wild: Vec2[][], lines: [Vec2, Vec2][]): Fault[] {
  return plants.filter(([x, z]) => !wild.some(ring => pointInRing(x, z, ring)) && !lines.some(l => away(x, z, ...l) < 0.5)).map(([x, z]): Fault => ["mown lawn", `a plant stands on a mown lawn at ${say(x, z)}`]);
}

/** Tall grass reaches the outline everywhere, so that it never stops in the middle or at the border of an area. */
export function thinFaults(plants: [x: number, z: number, r: number, h: number][], wild: Vec2[][], open: Inside, reach = 3.2): { faults: Fault[]; checked: number } {
  const cells = new Map<string, Vec2[]>(), key = (x: number, z: number) => `${Math.floor(x / reach)},${Math.floor(z / reach)}`; for (const [x, z] of plants) cells.set(key(x, z), [...cells.get(key(x, z)) ?? [], [x, z]]);
  const faults: Fault[] = []; let checked = 0;
  for (const ring of wild) {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]);
    for (let x = Math.min(...xs) + 0.7; x < Math.max(...xs); x += 1.5) for (let z = Math.min(...zs) + 0.7; z < Math.max(...zs); z += 1.5) {
      if (!pointInRing(x, z, ring) || open(x, z)) continue; checked++; let full = false;
      for (let i = -1; i < 2 && !full; i++) for (let j = -1; j < 2 && !full; j++) full = (cells.get(key(x + i * reach, z + j * reach)) ?? []).some(([a, b]) => Math.hypot(a - x, b - z) < reach);
      if (!full) faults.push(["tall grass", `the tall grass has a gap at ${say(x, z)}`]);
    }
  }
  return { faults, checked };
}
