import type { Vec2 } from "@wc/shared";
import { pointInRing } from "../client/src/pavement";
import type { Fault } from "./area_check_helpers";

// Shared checks for planting: it grows where satellite and Street View pictures show it and nowhere else, and it doesn't stop at the
// border of an area. Everything is in plot metres [x, z].

const say = (x: number, z: number) => `${x.toFixed(1)},${z.toFixed(1)}`;
/** Metres from a place to an outline. */
export const toRing = (x: number, z: number, ring: Vec2[]): number => ring.reduce((d, [a, b], i) => { const [p, q] = ring[(i + 1) % ring.length], u = p - a, v = q - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.min(d, Math.hypot(a + t * u - x, b + t * v - z)); }, Infinity);

/** Every plant stands in ground that is known to be planted, such as a bed, a meadow or a wood. All other lawns are mown and stay bare. */
export function strayPlants(plants: number[][], grown: (x: number, z: number) => boolean): Fault[] {
  return plants.filter(([x, z]) => !grown(x, z)).map(([x, z]): Fault => ["mown lawn", `a plant grows on a mown lawn at ${say(x, z)}`]);
}

/** Every bed has plants, at least one for each `room` square metres of `free` ground. */
export function emptyBeds(plants: number[][], beds: Vec2[][], free: (x: number, z: number) => boolean, room = 6): Fault[] {
  return beds.flatMap((ring): Fault[] => {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), own = plants.filter(([x, z]) => pointInRing(x, z, ring)).length; let area = 0;
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 0.5) for (let z = Math.min(...zs); z < Math.max(...zs); z += 0.5) if (pointInRing(x, z, ring) && free(x, z)) area += 0.25;
    return own < Math.floor(area / room) ? [["bed", `the bed at ${say(...ring[0])} has only ${own} plants on ${area.toFixed(0)} m2 of soil`]] : [];
  });
}

/** Wild ground runs on across a border: where one side is overgrown, so is the other. `ends` are places where it really stops there. */
export function borderFaults(plants: number[][], border: [Vec2, Vec2], ends: (x: number, z: number) => boolean, reach = 5, many = 6): { faults: Fault[]; checked: number } {
  const [[a, b], [c, d]] = border, l = Math.hypot(c - a, d - b), u = (c - a) / l, v = (d - b) / l, faults: Fault[] = []; let checked = 0;
  const close = plants.map(([x, z]): Vec2 => [(x - a) * u + (z - b) * v, (x - a) * -v + (z - b) * u]).filter(([s, q]) => s > -reach && s < l + reach && Math.abs(q) < reach);
  for (let s = reach; s <= l - reach; s += reach) {
    const x = a + u * s, z = b + v * s, near = close.filter(([t]) => Math.abs(t - s) < reach), left = near.filter(([, q]) => q < 0).length, right = near.length - left; if (Math.max(left, right) < many || ends(x, z)) continue; checked++;
    if (Math.min(left, right) < Math.max(left, right) / 5) faults.push(["border", `the planting stops at the border at ${say(x, z)}, with ${left} and ${right} plants on its two sides`]);
  }
  return { faults, checked };
}
