import C from "clipper-lib";
import type { ParkingLot, Path, Vec2 } from "@wc/shared";
import { SOIL } from "../client/src/campusPaving";
import { site, toSite } from "../client/src/a05Site";
import { ringTest } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";
import type { Landing } from "../client/src/walkGrade";

// Checks of the finished paving that every verified area shares. They look at the drawn pieces and at the whole surface instead of
// single points, so scraps of one paving in another, dead ends and lumps of the ground in a road or walk are found wherever they are.

export interface PavingLayer { rings: Vec2[][]; color: number; layer: string }
export interface PavingScope {
  /** Outline of the area in plot metres. */
  ring: Vec2[];
  stairs: Landing[];
  walls: [Vec2, Vec2][];
  paths: Path[];
  parking: ParkingLot[];
  /** Whether a way may end at this point: a door, a building or a deck. */
  closed: (x: number, z: number) => boolean;
  /** Places where a narrow strip or a steeper surface is meant to be: [x, z, radius, why]. */
  allow: [number, number, number, string][];
}

const SCALE = 1000, STEP = 0.5;
/** What rounding leaves and the smallest piece of paving in square metres, narrowest strip in metres and the largest one that may stay. */
const SPECK = 0.1, PIECE = 3.2, STRIP = 0.3, STRIP_AREA = 0.9;
/** Steepest slope, largest bend in 2 m and largest step in half a metre of any paved surface. */
const SLOPE = 0.2, BEND = 0.3, JAG = 0.1;

const path = (ring: Vec2[]): C.Path => ring.map(([x, z]) => ({ X: Math.round(x * SCALE), Y: Math.round(z * SCALE) }));
function run(subject: C.Paths, mask: C.Paths, operation: C.ClipType, fill = C.PolyFillType.pftNonZero): C.ExPolygon[] {
  const c = new C.Clipper(), tree = new C.PolyTree(); c.AddPaths(subject, C.PolyType.ptSubject, true); if (mask.length) c.AddPaths(mask, C.PolyType.ptClip, true);
  c.Execute(operation, tree, fill, fill); return C.JS.PolyTreeToExPolygons(tree);
}
function offset(paths: C.Paths, by: number): C.Paths { const o = new C.ClipperOffset(2), out: C.Paths = []; o.AddPaths(paths, C.JoinType.jtMiter, C.EndType.etClosedPolygon); o.Execute(out, by * SCALE); return out; }
const flat = (polys: C.ExPolygon[]): C.Paths => polys.flatMap(p => [p.outer, ...p.holes]);
const size = ({ outer, holes }: C.ExPolygon) => (Math.abs(C.Clipper.Area(outer)) - holes.reduce((a, h) => a + Math.abs(C.Clipper.Area(h)), 0)) / SCALE ** 2;
const centre = (ring: C.Path): Vec2 => [ring.reduce((a, p) => a + p.X, 0) / ring.length / SCALE, ring.reduce((a, p) => a + p.Y, 0) / ring.length / SCALE];

/** Scraps, dead ends and lumps in the paving of an area, as [kind, text]. */
export function pavingFaults(layers: PavingLayer[] | undefined, terrain: Terrain, { ring, stairs, walls, paths, parking, closed, allow }: PavingScope): [string, string][] {
  const faults: [string, string][] = [];
  if (!layers) return [["paving plan", "the scene holds no paving plan"]];
  const inside = ringTest(ring), xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), X0 = Math.min(...xs) - 5, X1 = Math.max(...xs) + 5, Z0 = Math.min(...zs) - 5, Z1 = Math.max(...zs) + 5;
  const allowed = (x: number, z: number) => allow.some(([a, b, r]) => Math.hypot(a - x, b - z) < r);
  const near = layers.filter(l => l.layer === "surface").map(l => ({ color: l.color, rings: l.rings.map(r => r.map(p => toSite(...p))) }))
    .filter(({ rings: [outer] }) => outer.some(([x]) => x > X0) && outer.some(([x]) => x < X1) && outer.some(([, z]) => z > Z0) && outer.some(([, z]) => z < Z1));

  // Every paving is one large piece: no small island of it and no thin strip along its edge
  const byColor = new Map<number, C.Paths>();
  for (const { color, rings } of near) { const own = byColor.get(color) ?? []; if (!byColor.has(color)) byColor.set(color, own); own.push(...flat(run(rings.map(path), [], C.ClipType.ctUnion, C.PolyFillType.pftEvenOdd))); }
  // A car park is drawn by itself, so a piece that touches one belongs to it
  const parks = parking.map(l => path(l.footprint.map(p => toSite(...p)))), joins = (rings: C.Paths) => run(parks, offset(rings, 0.06), C.ClipType.ctIntersection).length > 0;
  for (const [color, paths] of byColor) {
    if (color === SOIL) continue;
    const name = `#${color.toString(16)}`;
    for (const piece of run(offset(offset(paths, 0.004), -0.004), [], C.ClipType.ctUnion)) {
      const [x, z] = centre(piece.outer), area = size(piece), rings = [piece.outer, ...piece.holes];
      if (area < PIECE) { if (area > SPECK && inside(x, z) && !allowed(x, z) && !joins(rings)) faults.push(["scrap", `${area.toFixed(2)} m2 of ${name} at ${x.toFixed(1)},${z.toFixed(1)}`]); continue; }
      for (const strip of run(rings, offset(offset(rings, -STRIP / 2), STRIP / 2 + 0.01), C.ClipType.ctDifference)) {
        const [u, v] = centre(strip.outer), wide = size(strip);
        if (wide > STRIP_AREA && inside(u, v) && !allowed(u, v) && !joins([strip.outer])) faults.push(["strip", `a thin strip of ${name}, ${wide.toFixed(2)} m2, at ${u.toFixed(1)},${v.toFixed(1)}`]);
      }
    }
  }

  // Every way runs into other paving, a stair or a door, and with its whole width
  const pieces = near.map(({ color, rings }) => ({ soil: color === SOIL, tests: rings.map(r => ringTest(r)), box: [Math.min(...rings[0].map(p => p[0])), Math.min(...rings[0].map(p => p[1])), Math.max(...rings[0].map(p => p[0])), Math.max(...rings[0].map(p => p[1]))] }));
  const lots = parking.map(l => ringTest(l.footprint.map(p => toSite(...p))));
  const climbs = stairs.map(({ x, z, dx, dz, width, landing = 0, run: long = 0, flare = 0 }) => (u: number, v: number) => { const s = (u - x) * dx + (v - z) * dz, t = Math.abs((v - z) * dx - (u - x) * dz); return s > -landing - 0.8 && s < long + 0.8 && t < width / 2 + flare + 0.5; });
  const paved = (x: number, z: number, own = -1) => pieces.some(({ soil, tests, box: [a, b, c, d] }) => !soil && x > a && x < c && z > b && z < d && tests[0](x, z) && !tests.slice(1).some(hole => hole(x, z))) || lots.some(l => l(x, z)) || climbs.some((c, i) => i !== own && c(x, z)) || closed(x, z);
  for (const { kind, bridge, court, width, points } of paths) if (!bridge && !court && kind !== "crossing" && kind !== "arterial") for (const [p, q] of [[points[0], points[1]], [points[points.length - 1], points[points.length - 2]]]) {
    const [x, z] = toSite(...p), [a, b] = toSite(...q), len = Math.hypot(x - a, z - b) || 1, u = (x - a) / len, v = (z - b) / len, half = (width ?? (kind === "service" ? 4.4 : 2.2)) * 0.36;
    if (!inside(x, z) || allowed(x, z) || paths.some(o => o.bridge && o.points.some(r => Math.hypot(r[0] - p[0], r[1] - p[1]) < 0.3))) continue;
    // Beside a bend the end is round, so another way may leave to either side
    const met = [-half, 0, half].map(w => [0.35, 0.8].some(d => paved(x + u * d - v * w, z + v * d + u * w))), on = met.filter(Boolean).length;
    if (on === 3 || on && paths.some(o => o.points !== points && o.points.some(r => Math.hypot(r[0] - p[0], r[1] - p[1]) < 0.3))) continue;
    faults.push(["end", `a ${kind} ${on ? "meets other paving with only part of its width" : "ends nowhere"} at ${x.toFixed(1)},${z.toFixed(1)}`]);
  }

  // A stair or ramp comes down onto paving, not onto a lawn
  stairs.forEach(({ x, z, dx, dz, run: long = 0 }, i) => {
    const foot = (d: number): Vec2 => [x + dx * (long + d), z + dz * (long + d)], [a, b] = foot(0.5);
    if (long > 0.05 && inside(a, b) && !allowed(a, b) && ![0.35, 0.8, 1.3].some(d => paved(...foot(d), i))) faults.push(["end", `a stair comes down onto the lawn at ${a.toFixed(1)},${b.toFixed(1)}`]);
  });

  // The whole paved surface is smooth. Stairs and the soil of beds are left out, and nothing is compared across a wall
  const W = Math.ceil((X1 - X0) / STEP), D = Math.ceil((Z1 - Z0) / STEP), on = new Uint8Array(W * D), h = new Float32Array(W * D);
  const paint = (rings: Vec2[][], value: number) => {
    const spans: number[] = []; let lo = Infinity, hi = -Infinity; for (const [, z] of rings[0]) { lo = Math.min(lo, z); hi = Math.max(hi, z); }
    for (let j = Math.max(0, Math.ceil((lo - Z0) / STEP)); j <= Math.min(D - 1, Math.floor((hi - Z0) / STEP)); j++) {
      const z = Z0 + j * STEP; spans.length = 0;
      for (const r of rings) for (let i = 0; i < r.length; i++) { const [a, b] = r[i], [c, d] = r[(i + 1) % r.length]; if (b > z !== d > z) spans.push(a + (z - b) / (d - b) * (c - a)); }
      spans.sort((a, b) => a - b);
      for (let s = 0; s + 1 < spans.length; s += 2) for (let i = Math.max(0, Math.ceil((spans[s] - X0) / STEP)); i <= Math.min(W - 1, Math.floor((spans[s + 1] - X0) / STEP)); i++) on[j * W + i] = value;
    }
  };
  for (const { color, rings } of near) paint(rings, color === SOIL ? 0 : 1);
  for (const { x, z, dx, dz, width, landing = 0, run: long = 0, flare = 0 } of stairs) {
    const w = width / 2 + flare + 0.6, spot = (s: number, t: number): Vec2 => [x + dx * s - dz * t, z + dz * s + dx * t], from = -landing - 0.3, to = long + 0.3; paint([[spot(from, -w), spot(to, -w), spot(to, w), spot(from, w)]], 0);
  }
  for (const [[a, b], [c, d]] of walls) { const len = Math.hypot(c - a, d - b) || 1, u = (c - a) / len * 0.5, v = (d - b) / len * 0.5; paint([[[a - u - v, b - v + u], [c + u - v, d + v + u], [c + u + v, d + v - u], [a - u + v, b - v - u]]], 0); }
  for (let k = 0; k < on.length; k++) { const x = X0 + k % W * STEP, z = Z0 + Math.floor(k / W) * STEP; if (on[k] && !inside(x, z)) on[k] = 0; if (on[k]) h[k] = terrain.heightAt(...site(x, z)); }
  // One step in from every edge, where the triangles of the lawn no longer reach
  const deep = on.map((v, k) => v && on[k - 1] && on[k + 1] && on[k - W] && on[k + W] ? 1 : 0), worst = new Map<string, [number, string]>();
  for (let j = 4; j < D - 4; j++) for (let i = 4; i < W - 4; i++) {
    const k = j * W + i; if (!deep[k]) continue;
    for (const d of [1, W, W + 1, W - 1]) {
      const m = d === 1 || d === W ? 1 : Math.SQRT2, pair = (n: number) => { for (let i = 1; i <= n; i++) if (!deep[k - d * i] || !deep[k + d * i]) return false; return true; };
      const jag = pair(1) ? Math.abs(h[k - d] + h[k + d] - 2 * h[k]) : 0, slope = pair(2) ? Math.abs(h[k + 2 * d] - h[k - 2 * d]) / (4 * STEP * m) : 0, n = m === 1 ? 4 : 3, bend = pair(n) ? Math.abs(h[k - d * n] + h[k + d * n] - 2 * h[k]) / (n * STEP * m) ** 2 * 4 : 0;
      const score = Math.max(jag / JAG, slope / SLOPE, bend / BEND); if (score <= 1) continue;
      const x = X0 + i * STEP, z = Z0 + j * STEP; if (allowed(x, z)) continue;
      const spot = `${Math.round(x / 6)},${Math.round(z / 6)}`; if (score > (worst.get(spot)?.[0] ?? 0)) worst.set(spot, [score, `slopes ${(100 * slope).toFixed(0)}%, bends ${(100 * bend).toFixed(0)} cm and steps ${(100 * jag).toFixed(0)} cm at ${x.toFixed(1)},${z.toFixed(1)}`]);
    }
  }
  for (const [, text] of worst.values()) faults.push(["lump", `the paving ${text}`]);
  return faults;
}
