import type { Path, Vec2 } from "@wc/shared";
import { toSite } from "../client/src/a05Site";
import { pathHalfWidth, pointInRing } from "../client/src/pavement";

// Checks that what stands or is painted somewhere has its place there. The user's pictures of A19 showed each of these
// faults (2026-12-29). They work for every area. All positions are in plot metres.

type Fault = [string, string];
type Inside = (x: number, z: number) => boolean;
interface Layer { layer: string; rings: Vec2[][] }
const say = (x: number, z: number) => `${x.toFixed(1)},${z.toFixed(1)}`;
/** Points inside an outline, at most half a metre apart, with its corners. */
function spread(ring: Vec2[]): Vec2[] {
  const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), out = [...ring], [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const nx = Math.max(1, Math.ceil((x1 - x0) / 0.4)), nz = Math.max(1, Math.ceil((z1 - z0) / 0.4));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz; if (pointInRing(x, z, ring)) out.push([x, z]); }
  return out;
}

/** Seats, tables, boxes, machines and bins leave every walk and lane free with their whole outline, not only with their middle. */
export function standFaults(things: { name: string; ring: Vec2[]; /** What it may stand on. */ on?: Inside }[], paths: Path[], blocked: Inside): Fault[] {
  const faults: Fault[] = [], ways = paths.filter(p => !p.bridge && !p.court).map(p => ({ kind: p.kind, half: pathHalfWidth(p), line: p.points.map(q => toSite(...q)) }));
  for (const { name, ring, on } of things) {
    const spots = spread(ring).filter(p => !on?.(...p)), [cx, cz] = [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
    const way = ways.find(({ half, line }) => line.slice(1).some((q, i) => { const p = line[i]; if (Math.min(Math.hypot(p[0] - cx, p[1] - cz), Math.hypot(q[0] - cx, q[1] - cz)) > 60 + Math.hypot(q[0] - p[0], q[1] - p[1])) return false; const u = q[0] - p[0], v = q[1] - p[1]; return spots.some(([x, z]) => { const t = Math.max(0, Math.min(1, ((x - p[0]) * u + (z - p[1]) * v) / (u * u + v * v || 1))); return Math.hypot(p[0] + t * u - x, p[1] + t * v - z) < half + 0.05; }); }));
    if (way) faults.push(["on a walk", `the ${name} at ${say(cx, cz)} stands on a ${way.kind}`]);
    else if (spots.some(p => blocked(...p))) faults.push(["on a walk", `the ${name} at ${say(cx, cz)} stands on paving, in a wall or before a door`]);
  }
  return faults;
}

/** Every painted line keeps to one piece of paving, and none runs over an edge onto the lawn. */
export function paintFaults(layers: Layer[], paints: { quads: Vec2[][] }[], inside: Inside): { faults: Fault[]; checked: number } {
  const faults: Fault[] = [], surfaces = layers.filter(l => l.layer === "surface").map(({ rings }) => ({ rings, box: [Math.min(...rings[0].map(p => p[0])), Math.min(...rings[0].map(p => p[1])), Math.max(...rings[0].map(p => p[0])), Math.max(...rings[0].map(p => p[1]))] })); let checked = 0;
  const at = ([e, n]: Vec2) => surfaces.findIndex(({ rings, box }) => e > box[0] && e < box[2] && n > box[1] && n < box[3] && pointInRing(e, n, rings[0]) && !rings.slice(1).some(r => pointInRing(e, n, r)));
  for (const { quads } of paints) for (const quad of quads) {
    const mid: Vec2 = [quad.reduce((s, p) => s + p[0], 0) / quad.length, quad.reduce((s, p) => s + p[1], 0) / quad.length]; if (!inside(...toSite(...mid))) continue; checked++;
    const long = Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]), n = Math.max(1, Math.ceil(long / 1)), between: Vec2[] = Array.from({ length: n + 1 }, (_, i) => [quad[0][0] + (quad[1][0] - quad[0][0]) * i / n, quad[0][1] + (quad[1][1] - quad[0][1]) * i / n]);
    const own = at(mid), off = [...quad, ...between].map((p): Vec2 => [mid[0] + (p[0] - mid[0]) * 0.97, mid[1] + (p[1] - mid[1]) * 0.97]).find(p => at(p) !== own || own < 0); if (off) faults.push(["paint", `a painted line runs off its paving at ${say(...toSite(...off))}`]);
  }
  return { faults, checked };
}

/** A turning place or yard at the end of a drive leads to something: a door, a dock or a forecourt touches its edge. */
export function driveEndFaults(ends: { name: string; ring: Vec2[] }[], doors: Vec2[], reach = 14): Fault[] {
  return ends.filter(({ ring }) => !doors.some(([x, z]) => pointInRing(x, z, ring) || ring.some(([a, b], i) => { const [c, d] = ring[(i + 1) % ring.length], u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1))); return Math.hypot(a + t * u - x, b + t * v - z) < reach; }))).map(({ name, ring }): Fault => ["drive end", `the turning place ${name} at ${say(...ring[0])} ends at nothing`]);
}

/** A walk turns in curves: it makes no corner sharper than `most` degrees between two long stretches, and never steps sideways within a few metres. */
export function kinkFaults(paths: Path[], inside: Inside, junction: Inside, most = 62): Fault[] {
  const faults: Fault[] = [];
  for (const p of paths) {
    if (p.court || p.bridge || !["footway", "sidewalk", "cycleway"].includes(p.kind)) continue; const line = p.points.map(q => toSite(...q));
    const turn = (i: number) => { const [a, b, c] = [line[i - 1], line[i], line[i + 1]], u = Math.atan2(b[1] - a[1], b[0] - a[0]), v = Math.atan2(c[1] - b[1], c[0] - b[0]); return Math.atan2(Math.sin(v - u), Math.cos(v - u)) * 180 / Math.PI; };
    for (let i = 1; i < line.length - 1; i++) {
      if (!inside(...line[i]) || junction(...line[i])) continue; const t = turn(i); if (Math.abs(t) > most) { faults.push(["kink", `a ${p.kind} turns ${Math.abs(t).toFixed(0)}° in one point at ${say(...line[i])}`]); continue; }
      const next = i + 1 < line.length - 1 ? turn(i + 1) : 0, gap = Math.hypot(line[i + 1][0] - line[i][0], line[i + 1][1] - line[i][1]);
      if (gap < 5 && Math.abs(t) > 20 && Math.abs(next) > 20 && Math.sign(t) !== Math.sign(next) && Math.abs(t + next) < 25) faults.push(["kink", `a ${p.kind} steps sideways at ${say(...line[i])}`]);
    }
  }
  return faults;
}

/** The painted line of a bike path curves into the next one where bike paths meet: every line that arrives there goes on within `most` degrees. */
export function lineTurnFaults(paths: Path[], inside: Inside, most = 35): Fault[] {
  const joints = new Map<string, { at: Vec2; ways: number[] }>(), faults: Fault[] = [];
  for (const p of paths) {
    if (p.kind !== "cycleway" || p.court || p.bridge) continue; const line = p.points.map(q => toSite(...q));
    line.forEach((at, i) => { const key = at.map(v => v.toFixed(1)).join(), joint = joints.get(key) ?? { at, ways: [] }; joints.set(key, joint); for (const next of [line[i - 1], line[i + 1]]) if (next) joint.ways.push(Math.atan2(next[1] - at[1], next[0] - at[0])); });
  }
  const straight = (a: number, b: number) => 180 - Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 180 / Math.PI;
  for (const { at, ways } of joints.values()) {
    if (ways.length < 2 || !inside(...at)) continue;
    const worst = Math.max(...ways.map((a, i) => Math.min(...ways.filter((_, j) => j !== i).map(b => straight(a, b)))));
    if (worst > most) faults.push(["bike line", `the line of a bike path turns ${worst.toFixed(0)}° in one point at ${say(...at)}`]);
  }
  return faults;
}

/** What stands on a playing surface or marks it stays on it: hoops, posts and boards. */
export const surfaceFaults = (name: string, ring: Vec2[], spots: Vec2[]): Fault[] => spots.filter(p => !pointInRing(...p, ring)).map((p): Fault => ["court edge", `a part of ${name} stands beside its surface at ${say(...p)}`]);

/** The forecourt at the end of a drive is as wide as the drive, so both curbs run straight to the wall. A shoulder of a few decimetres is a fault. A yard or turning place is much wider than its drive, and a forecourt that opens in a curve leaves the line gradually. Both pass. */
export function apronFaults(layers: Layer[], paths: Path[], inside: Inside): Fault[] {
  const surfaces = layers.filter(l => l.layer === "surface").map(({ rings }) => ({ rings, box: [Math.min(...rings[0].map(p => p[0])), Math.min(...rings[0].map(p => p[1])), Math.max(...rings[0].map(p => p[0])), Math.max(...rings[0].map(p => p[1]))] }));
  const paved = (e: number, n: number) => surfaces.some(({ rings, box }) => e > box[0] && e < box[2] && n > box[1] && n < box[3] && pointInRing(e, n, rings[0]) && !rings.slice(1).some(r => pointInRing(e, n, r)));
  const roads = paths.filter(p => ["service", "road", "residential", "tertiary"].includes(p.kind) && !p.court), faults: Fault[] = [];
  for (const p of roads) for (const [end, before] of [[p.points[0], p.points[1]], [p.points[p.points.length - 1], p.points[p.points.length - 2]]]) {
    if (!inside(...toSite(...end)) || roads.some(q => q !== p && q.points.some(o => Math.hypot(o[0] - end[0], o[1] - end[1]) < 0.6))) continue;
    const long = Math.hypot(end[0] - before[0], end[1] - before[1]), u = [(end[0] - before[0]) / long, (end[1] - before[1]) / long], half = pathHalfWidth(p); if (long < 5) continue;
    for (const side of [-1, 1]) {
      const edge = (s: number) => { for (let d = half - 1; d < half + 3; d += 0.05) if (!paved(end[0] + u[0] * s - u[1] * d * side, end[1] + u[1] * s + u[0] * d * side)) return d; return NaN; };
      const run = [-5, -4, -3, -2, -1, 0, 1, 1.6].map(edge), step = Math.max(...run) - Math.min(...run); if (step > 0.25 && step < 1.8 && Math.abs(run[7] - run[5]) < 0.2) faults.push(["apron", `the forecourt steps ${(step * 100).toFixed(0)} cm out of line with its drive at ${say(...toSite(...end))}`]);
    }
  }
  return faults;
}

/** The walk at the head of a stair arrives on the level of the top step and as wide as the stair (user, A22, 2026-12-30). */
export function stairHeadFaults(stairs: { x: number; z: number; dx: number; dz: number; width: number; landing: number; top: number }[], surface: (x: number, z: number) => number, ways: { end: Vec2; width: number }[]): Fault[] {
  const out: Fault[] = [];
  for (const { x, z, dx, dz, width, landing, top } of stairs) {
    for (const back of [0.1, 0.3, 0.6, 1]) for (const t of [-0.42, -0.2, 0, 0.2, 0.42]) {
      const s = -landing - back, w = width * t, u = x + dx * s - dz * w, v = z + dz * s + dx * w, off = Math.round((surface(u, v) - top) * 100);
      if (Math.abs(off) > 4) out.push(["stair head", `the walk lies ${off} cm off the top step at ${u.toFixed(1)},${v.toFixed(1)}`]);
    }
    for (const { end, width: wide } of ways) if (Math.hypot(end[0] - x, end[1] - z) < 1.2 && (end[0] - x) * dx + (end[1] - z) * dz < 0.2 && Math.abs(wide + 0.2 - width) > 0.15) out.push(["stair head", `a walk of ${wide} m meets a stair of ${width} m at ${x.toFixed(1)},${z.toFixed(1)}`]);
  }
  return out;
}

/** A railing ends where it meets the next one and doesn't run past it (user, A22, 2026-12-30). */
export function railEndFaults(rails: [Vec2, Vec2][], least = 0.15, most = 2.5): Fault[] {
  const out: Fault[] = [];
  rails.forEach(([p, q], i) => rails.forEach(([r, s], j) => {
    if (i === j) return; const l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l;
    if (Math.abs(u * (s[1] - r[1]) - v * (s[0] - r[0])) < 0.3 * Math.hypot(s[0] - r[0], s[1] - r[1])) return; // They run side by side
    for (const c of [r, s]) {
      const along = (c[0] - p[0]) * u + (c[1] - p[1]) * v, aside = Math.abs((c[0] - p[0]) * v - (c[1] - p[1]) * u), past = Math.min(along, l - along);
      if (aside < 0.2 && past > least && past < most) out.push(["rail end", `a railing runs ${past.toFixed(1)} m past the next one at ${c[0].toFixed(1)},${c[1].toFixed(1)}`]);
    }
  }));
  return out;
}
