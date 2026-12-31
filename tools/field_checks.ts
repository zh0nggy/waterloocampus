import type { ParkingLot, Path, Vec2 } from "@wc/shared";
import { toSite } from "../client/src/a05Site";
import type { FencePost } from "../client/src/landmarks/straightFence";
import { pathHalfWidth, pointInRing } from "../client/src/pavement";

// Checks for the faults in the user's second set of pictures of A21 (2026-12-30): lines of two fields that cross, fences that
// go up and down with every bump, empty gravel lots and drives that miss the lot at their end. They work for every area.
// All positions are in plot metres.

type Fault = [string, string];
type Inside = (x: number, z: number) => boolean;
const say = (x: number, z: number) => `${x.toFixed(1)},${z.toFixed(1)}`;
const away = (x: number, z: number, [a, b]: Vec2, [c, d]: Vec2): number => { const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z); };

/** The lines of one sports field neither cross nor touch those of the next. */
export function fieldLineFaults(fields: { field: string; lines: Vec2[][] }[], room = 0.3): Fault[] {
  const faults: Fault[] = [], spans = fields.map(({ field, lines }) => ({ field, spans: lines.flatMap(l => l.slice(1).map((q, i): [Vec2, Vec2] => [l[i], q])) }));
  for (let i = 0; i < spans.length; i++) for (let j = 0; j < i; j++) {
    const hit = spans[i].spans.flatMap(([p, q]) => { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.25)); return Array.from({ length: n + 1 }, (_, k): Vec2 => [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]); }).find(([x, z]) => spans[j].spans.some(([p, q]) => away(x, z, p, q) < room));
    if (hit) faults.push(["field lines", `the lines of ${spans[i].field} and ${spans[j].field} meet at ${say(...hit)}`]);
  }
  return faults;
}

/** The top of a fence is straight: it bends seldom and little, except beside a corner on a bank, and stays near its height above the ground. */
export function fenceTopFaults(name: string, posts: FencePost[], h: number, spare: number): { faults: Fault[]; bends: number } {
  const faults: Fault[] = [], s = posts.reduce<number[]>((list, p, i) => [...list, i ? list[i - 1] + Math.hypot(p.x - posts[i - 1].x, p.z - posts[i - 1].z) : 0], []), long = s[s.length - 1]; let bends = 0;
  posts.forEach((p, i) => {
    const up = p.top - p.ground; if (up < h - 0.12 || up > h + spare + 0.12) faults.push(["fence top", `${name} stands ${up.toFixed(2)} m high instead of ${h} at ${say(p.x, p.z)}`]);
    if (!i || i === posts.length - 1) return; const a = (p.top - posts[i - 1].top) / (s[i] - s[i - 1]), b = (posts[i + 1].top - p.top) / (s[i + 1] - s[i]); if (Math.abs(a - b) > 0.004) bends++;
    const corner = posts.slice(1, -1).some((q, k) => { const [o, r] = [posts[k], posts[k + 2]], t = Math.atan2(r.z - q.z, r.x - q.x) - Math.atan2(q.z - o.z, q.x - o.x); return Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) > 0.3 && Math.hypot(q.x - p.x, q.z - p.z) < 7; });
    if (Math.abs(a - b) > (corner ? 0.45 : 0.2)) faults.push(["fence top", `${name} bends by ${(Math.abs(a - b) * 100).toFixed(0)} % at ${say(p.x, p.z)}`]);
  });
  if (bends > 1 + long / 25) faults.push(["fence top", `${name} bends ${bends} times on ${long.toFixed(0)} m`]);
  return { faults, bends };
}

/** Every lot holds parked cars, and neither cars nor other things on it overlap. */
export function lotFillFaults(lots: { name: string; ring: Vec2[] }[], cars: Vec2[][], things: Vec2[][], least = 5): Fault[] {
  const faults: Fault[] = [], middle = (r: Vec2[]): Vec2 => [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length], all = [...cars, ...things];
  for (const { name, ring } of lots) { const n = cars.filter(c => pointInRing(...middle(c), ring)).length; if (n < least) faults.push(["empty lot", `${name} holds only ${n} cars`]); }
  /** Two outlines overlap unless one of their sides parts them. */
  const apart = (a: Vec2[], b: Vec2[]) => [a, b].some(r => r.some((p, i) => { const q = r[(i + 1) % r.length], u = -(q[1] - p[1]), v = q[0] - p[0], span = (s: Vec2[]) => { const d = s.map(([x, z]) => x * u + z * v); return [Math.min(...d), Math.max(...d)]; }, [a0, a1] = span(a), [b0, b1] = span(b); return a1 <= b0 + 1e-6 || b1 <= a0 + 1e-6; }));
  for (let i = 0; i < all.length; i++) for (let j = 0; j < Math.min(i, all.length); j++) if (!apart(all[i], all[j])) faults.push(["overlap", `two things on a lot overlap at ${say(...middle(all[i]))}`]);
  return faults;
}

/** Where a drive ends at a lot, the lot is there across the whole width of the drive, without a wedge of lawn or a step in the edge. */
export function mouthFaults(paths: Path[], lots: ParkingLot[], inside: Inside, court: (e: number, n: number) => boolean = () => false, reach = 0.6): { faults: Fault[]; checked: number } {
  const faults: Fault[] = []; let checked = 0;
  /** Paving there that doesn't belong to the drive itself, whose rounded end would hide the gap. */
  const paved = (own: Path, e: number, n: number) => court(e, n) || lots.some(l => pointInRing(e, n, l.footprint)) || paths.some(p => p !== own && !p.bridge && p.points.some((q, i) => i > 0 && away(e, n, p.points[i - 1], q) < pathHalfWidth(p)));
  for (const p of paths) {
    if (p.court || p.bridge || !["service", "local", "road", "cycleway"].includes(p.kind)) continue;
    for (const line of [p.points, [...p.points].reverse()]) {
      const [b, a] = [line[0], line[1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.2 || !inside(...toSite(...b))) continue; const u = (b[0] - a[0]) / l, v = (b[1] - a[1]) / l, half = pathHalfWidth(p) - 0.12;
      // Only ends that run into a lot
      const on = (d: number, s: number): Vec2 => [b[0] + u * d - v * s, b[1] + v * d + u * s]; if (!lots.some(lot => pointInRing(...on(1, 0), lot.footprint)) || lots.some(lot => pointInRing(...on(-1.5, 0), lot.footprint))) continue; checked++;
      const gap = [-1, -0.75, 0.75, 1].map(s => on(reach, s * half)).find(q => !paved(p, ...q)); if (gap) faults.push(["drive end", `a ${p.kind} joins the lot at ${say(...toSite(...b))} with only a part of its width`]);
    }
  }
  return { faults, checked };
}
