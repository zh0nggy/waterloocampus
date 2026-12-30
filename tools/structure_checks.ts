import C from "clipper-lib";
import * as THREE from "three";
import type { Path, Vec2 } from "@wc/shared";
import { site, toSite } from "../client/src/a05Site";
import { CAMPUS_PAVING, SOIL } from "../client/src/campusPaving";
import { FootprintCollider } from "../client/src/collision";
import { pathHalfWidth, ringTest } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";
import type { PavingLayer } from "./paving_checks";

// Checks of buildings, footbridges, platforms and sidewalks that every verified area shares. All positions are in plot metres.

type Fault = [string, string];
const say = (x: number, z: number) => `${x.toFixed(1)},${z.toFixed(1)}`;

/** The drawn triangles of an area, found by position. */
export class Drawn {
  private cells = new Map<string, number[]>();
  readonly tris: { p: Float64Array; name: string }[] = [];
  constructor(root: THREE.Object3D, private ring: Vec2[], margin = 6) {
    const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]), [x0, x1, z0, z1] = [Math.min(...xs) - margin, Math.max(...xs) + margin, Math.min(...zs) - margin, Math.max(...zs) + margin];
    root.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    root.traverse(o => {
      const mesh = o as THREE.Mesh; if (!mesh.isMesh || (mesh as unknown as THREE.InstancedMesh).isInstancedMesh) return;
      const at = mesh.geometry.getAttribute("position"), index = mesh.geometry.getIndex(), n = index ? index.count : at.count, corners = new Float64Array(at.count * 3);
      for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i).applyMatrix4(mesh.matrixWorld); const [x, z] = toSite(v.x, -v.z); corners.set([x, v.y, z], i * 3); }
      for (let t = 0; t + 2 < n; t += 3) {
        const p = new Float64Array(9); for (let k = 0; k < 3; k++) { const i = (index ? index.getX(t + k) : t + k) * 3; p[k * 3] = corners[i]; p[k * 3 + 1] = corners[i + 1]; p[k * 3 + 2] = corners[i + 2]; }
        const [a, b] = [Math.min(p[0], p[3], p[6]), Math.max(p[0], p[3], p[6])], [c, d] = [Math.min(p[2], p[5], p[8]), Math.max(p[2], p[5], p[8])];
        if (b < x0 || a > x1 || d < z0 || c > z1 || b - a > 130 || d - c > 130) continue;
        const id = this.tris.push({ p, name: mesh.name }) - 1;
        for (let i = Math.floor(a / 4); i <= Math.floor(b / 4); i++) for (let j = Math.floor(c / 4); j <= Math.floor(d / 4); j++) { const key = `${i},${j}`, own = this.cells.get(key); if (own) own.push(id); else this.cells.set(key, [id]); }
      }
    });
  }
  /** Every height at which a vertical line meets a drawn face, or a face of one mesh. */
  column(x: number, z: number, only?: string): number[] {
    const ys: number[] = [];
    for (const id of this.cells.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? []) {
      if (only && this.tris[id].name !== only) continue;
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = this.tris[id].p, det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(det) < 1e-9) continue;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) ys.push(u * ay + v * by + (1 - u - v) * cy);
    }
    return ys.sort((a, b) => b - a);
  }
  /** Every drawn face that a level line from one point to another meets: metres from the first point, its mesh, and whether its front is seen. */
  hits(a: Vec2, b: Vec2, y: number): { d: number; name: string; front: boolean }[] {
    const ids = new Set<number>(); for (const [x, z] of [a, b]) for (const id of this.cells.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? []) ids.add(id);
    const u = b[0] - a[0], v = b[1] - a[1], long = Math.hypot(u, v), ray = new THREE.Ray(new THREE.Vector3(a[0], y, a[1]), new THREE.Vector3(u, 0, v).normalize()), P = [0, 1, 2].map(() => new THREE.Vector3()), hit = new THREE.Vector3(), out: { d: number; name: string; front: boolean }[] = [];
    for (const id of ids) { const { p, name } = this.tris[id]; if (Math.max(p[1], p[4], p[7]) < y || Math.min(p[1], p[4], p[7]) > y) continue; P.forEach((q, k) => q.set(p[k * 3], p[k * 3 + 1], p[k * 3 + 2])); if (ray.intersectTriangle(P[0], P[1], P[2], false, hit)) { const d = hit.distanceTo(ray.origin); if (d <= long) out.push({ d, name, front: ((p[4] - p[1]) * (p[8] - p[2]) - (p[5] - p[2]) * (p[7] - p[1])) * u + ((p[3] - p[0]) * (p[7] - p[1]) - (p[4] - p[1]) * (p[6] - p[0])) * v < 0 }); } }
    return out.sort((p, q) => p.d - q.d);
  }
  /** Whether a level line from one point to another meets a drawn face. */
  blocked(a: Vec2, b: Vec2, y: number): boolean {
    const ids = new Set<number>(); for (const [x, z] of [a, b]) for (const id of this.cells.get(`${Math.floor(x / 4)},${Math.floor(z / 4)}`) ?? []) ids.add(id);
    const ray = new THREE.Ray(new THREE.Vector3(a[0], y, a[1]), new THREE.Vector3(b[0] - a[0], 0, b[1] - a[1]).normalize()), long = Math.hypot(b[0] - a[0], b[1] - a[1]), P = [0, 1, 2].map(() => new THREE.Vector3()), hit = new THREE.Vector3();
    for (const id of ids) { const { p } = this.tris[id]; if (Math.max(p[1], p[4], p[7]) < y || Math.min(p[1], p[4], p[7]) > y) continue; P.forEach((q, k) => q.set(p[k * 3], p[k * 3 + 1], p[k * 3 + 2])); if (ray.intersectTriangle(P[0], P[1], P[2], false, hit) && hit.distanceTo(ray.origin) <= long) return true; }
    return false;
  }
}

/** Windows stand clear of the finished ground in front of them. `wells` are places with a basement window in a well: [x, z, radius]. */
export function windowFaults(drawn: Drawn, terrain: Terrain, inside: (x: number, z: number) => boolean, wells: [number, number, number][] = []): Fault[] {
  const worst = new Map<string, [number, number, number]>();
  for (const { p, name } of drawn.tris) {
    if (!/glass|window/i.test(name)) continue;
    const u = [p[3] - p[0], p[4] - p[1], p[5] - p[2]], v = [p[6] - p[0], p[7] - p[1], p[8] - p[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], len = Math.hypot(...n);
    if (len < 0.02 || Math.abs(n[1]) > len * 0.3) continue;
    const x = (p[0] + p[3] + p[6]) / 3, z = (p[2] + p[5] + p[8]) / 3; if (!inside(x, z) || wells.some(([a, b, r]) => Math.hypot(a - x, b - z) < r)) continue;
    // The frame order of a pane does not say which side is outside, so the lower ground counts
    const low = Math.min(p[1], p[4], p[7]), level = Math.min(...[-0.5, 0.5].map(s => terrain.heightAt(...site(x + n[0] / len * s, z + n[2] / len * s)))), deep = level - low;
    if (deep < 0.06) continue;
    const key = `${Math.round(x / 5)},${Math.round(z / 5)}`; if (deep > (worst.get(key)?.[0] ?? 0)) worst.set(key, [deep, x, z]);
  }
  return [...worst.values()].map(([deep, x, z]): Fault => ["window", `the glass at ${say(x, z)} reaches ${(100 * deep).toFixed(0)} cm below the ground`]);
}

/** Every wall of a building reaches the ground along its whole foot, so nothing floats. An overhang with room to walk under it is no gap, and `open` says where else one is meant. */
export function floatFaults(drawn: Drawn, terrain: Terrain, rings: { name: string; ring: Vec2[] }[], open: (x: number, z: number) => boolean = () => false): Fault[] {
  const faults: Fault[] = [];
  for (const { name, ring } of rings) {
    const within = ringTest(ring), gaps: Vec2[] = [];
    ring.forEach(([x, z], i) => {
      const [u, v] = ring[(i + 1) % ring.length], long = Math.hypot(u - x, v - z); if (long < 1) return;
      const n = Math.max(1, Math.round(long / 2)), [dx, dz] = [(v - z) / long, (x - u) / long], way = within((x + u) / 2 + dx * 0.05, (z + v) / 2 + dz * 0.05) ? -1 : 1;
      for (let k = 0; k < n; k++) {
        const s = (k + 0.5) / n, p: Vec2 = [x + (u - x) * s, z + (v - z) * s]; if (open(...p) || (long > 4 && Math.min(s, 1 - s) * long < 1.3)) continue; // under an overhang a line slips past the corner
        // A line can slip past a corner, so a gap has to show on both sides of the place too
        if ([-0.35, 0, 0.35].every(t => {
          const q: Vec2 = [p[0] - dz * t, p[1] + dx * t], a: Vec2 = [q[0] + dx * way * 0.8, q[1] + dz * way * 0.8], b: Vec2 = [q[0] - dx * way * 2.6, q[1] - dz * way * 2.6], y = terrain.heightAt(...site(q[0] + dx * way * 0.15, q[1] + dz * way * 0.15));
          return !drawn.blocked(a, b, y + 0.03) && [0.3, 0.6, 0.9, 1.2, 1.5, 1.8].some(h => drawn.blocked(a, b, y + h));
        })) gaps.push(p);
      }
    });
    if (gaps.length) faults.push(["floating", `${name} does not reach the ground at ${gaps.slice(0, 4).map(p => say(...p)).join(" and ")}${gaps.length > 4 ? ` and ${gaps.length - 4} more places` : ""}`]);
  }
  return faults;
}

export interface Bridge { a: Vec2; b: Vec2; half: number; y0: number; y1: number }
/** Footbridges are closed slabs that show from every side, leave room below, stand on something and lead somewhere at both ends. Levels are heights in the scene. */
export function bridgeFaults(drawn: Drawn, terrain: Terrain, collider: FootprintCollider, bridges: Bridge[], paths: Path[], ends: Vec2[]): Fault[] {
  const faults: Fault[] = [], thick = 0.45, head = 2.2;
  for (const { a, b, half, y0, y1 } of bridges) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / len, v = (b[1] - a[1]) / len, at = (s: number, t: number): Vec2 => [a[0] + u * s - v * t, a[1] + v * s + u * t], level = (s: number) => y0 + (y1 - y0) * s / len;
    for (let s = Math.min(1, len / 2); s < len - 0.5; s += 1.5) for (const t of [-half * 0.6, 0, half * 0.6]) {
      const [x, z] = at(s, t), y = level(s), ys = drawn.column(x, z);
      if (!ys.some(q => Math.abs(q - y) < 0.12)) faults.push(["bridge", `no deck at ${say(x, z)}`]);
      else if (!ys.some(q => q < y - thick && q > y - 1.4)) faults.push(["bridge", `the slab at ${say(x, z)} is thinner than ${thick * 100} cm or open below`]);
    }
    for (const p of paths) if (!p.bridge) for (let i = 1; i < p.points.length; i++) {
      const [c, d] = [toSite(...p.points[i - 1]), toSite(...p.points[i])], long = Math.hypot(d[0] - c[0], d[1] - c[1]);
      for (let k = 0; k <= long; k += 0.4) {
        const x = c[0] + (d[0] - c[0]) * k / (long || 1), z = c[1] + (d[1] - c[1]) * k / (long || 1), s = (x - a[0]) * u + (z - a[1]) * v, t = (z - a[1]) * u - (x - a[0]) * v; if (s < 0.2 || s > len - 0.2 || Math.abs(t) > half) continue;
        const below = terrain.heightAt(...site(x, z)), y = level(s); if (y - below < 1) continue;
        if (y - 0.6 - below < head) faults.push(["bridge", `only ${(y - 0.6 - below).toFixed(2)} m to walk under it at ${say(x, z)}`]);
        else if (collider.hit(...site(x, z), 0.3, below + terrain.parkingLift)) faults.push(["bridge", `the way under it is blocked at ${say(x, z)}`]);
      }
    }
    for (const [s, y] of [[-0.8, y0], [len + 0.8, y1]] as Vec2[]) {
      const p = at(s, 0); if (ends.some(e => Math.hypot(e[0] - p[0], e[1] - p[1]) < half + 2.2)) continue;
      const step = terrain.surfaceHeightAt(...site(...p)) + terrain.parkingLift - y; if (Math.abs(step) > 0.25) faults.push(["bridge", `its end at ${say(...p)} is ${(100 * Math.abs(step)).toFixed(0)} cm off the ground and has no door`]);
    }
  }
  return [...new Map(faults.map(f => [f[1].replace(/[\d.]+$/, m => String(Math.round(+m / 2))), f])).values()];
}

/** Everything that looks like a floor can be walked to. Each goal is [x, z, height in the scene, what it is]. */
export function reachFaults(terrain: Terrain, collider: FootprintCollider, from: Vec2, goals: [number, number, number, string][], reach = 60): Fault[] {
  const STEP = 0.3, seen = new Set<string>(), start = terrain.surfaceHeightAt(...site(...from)), queue: [number, number, number][] = [[0, 0, start]], left = new Set(goals);
  for (let q = 0; q < queue.length && left.size; q++) {
    const [i, j, y] = queue[q], x = from[0] + i * STEP, z = from[1] + j * STEP;
    for (const g of left) if (Math.hypot(g[0] - x, g[1] - z) < 0.6 && Math.abs(g[2] - y) < 0.4) left.delete(g);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [e, n] = [i + di, j + dj]; if (Math.hypot(e, n) * STEP > reach) continue;
      const p = site(from[0] + e * STEP, from[1] + n * STEP), next = terrain.surfaceHeightAt(...p, y), key = `${e},${n},${Math.round(next)}`;
      if (seen.has(key) || Math.abs(next - y) > 0.4 || collider.hit(...p, 0.24, next + 0.25)) continue;
      seen.add(key); queue.push([e, n, next]);
    }
  }
  return [...left].map(([x, z, , what]): Fault => ["reach", `nobody can walk to ${what} at ${say(x, z)}`]);
}

/** Sidewalks keep one width: no road or car park covers part of them. */
export function sidewalkFaults(layers: PavingLayer[], paths: Path[], inside: (x: number, z: number) => boolean, allow: (x: number, z: number) => boolean = () => false): { faults: Fault[]; checked: number } {
  const faults: Fault[] = []; let checked = 0;
  const pieces = layers.filter(l => l.layer === "surface" && l.color !== SOIL).map(l => { const xs = l.rings[0].map(p => p[0]), ys = l.rings[0].map(p => p[1]); return { color: l.color, tests: l.rings.map(r => ringTest(r)), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; });
  for (const p of paths) {
    if (p.kind !== "sidewalk" || p.bridge || !p.points.some((b, i) => { const a = p.points[i - 1] ?? b, n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3); for (let k = 0; k <= n; k++) if (inside(...toSite(a[0] + (b[0] - a[0]) * k / (n || 1), a[1] + (b[1] - a[1]) * k / (n || 1)))) return true; return false; })) continue;
    const spans = p.points.slice(1).map((b, i) => Math.hypot(b[0] - p.points[i][0], b[1] - p.points[i][1])), total = spans.reduce((a, l) => a + l, 0), half = (p.width ?? 2) / 2; if (total < 8) continue;
    const [lo, hi] = [0, 1].map(k => [Math.min(...p.points.map(q => q[k])) - 3, Math.max(...p.points.map(q => q[k])) + 3]), near = pieces.filter(({ box: [a, b, c, d] }) => a < lo[1] && c > lo[0] && b < hi[1] && d > hi[0]);
    const colorAt = (e: number, n: number) => near.find(({ tests, box: [a, b, c, d] }) => e > a && e < c && n > b && n < d && tests[0](e, n) && !tests.slice(1).some(t => t(e, n)))?.color;
    let past = 0; const row: { x: number; z: number; l?: number; m?: number; r?: number; own: boolean }[] = [];
    for (let i = 0; i < spans.length; past += spans[i++]) {
      const [a, b] = [p.points[i], p.points[i + 1]], u = (b[0] - a[0]) / (spans[i] || 1), v = (b[1] - a[1]) / (spans[i] || 1);
      for (let s = 0.5; s < spans[i]; s += 1) {
        const e = a[0] + u * s, n = a[1] + v * s, [x, z] = toSite(e, n), [l, m, r] = [-half + 0.25, 0, half - 0.25].map(t => colorAt(e - v * t, n + u * t));
        row.push({ x, z, l, m, r, own: Math.min(past + s, total - past - s) >= 3 && inside(x, z) && !allow(x, z) });
      }
    }
    // Where a drive crosses, its slanted edge takes one side first, so the metres next to a crossing do not count
    const count = new Map<number | undefined, number>(); for (const { m } of row) count.set(m, (count.get(m) ?? 0) + 1);
    const usual = [...count].sort((a, b) => b[1] - a[1])[0]?.[0], bad: Vec2[] = [];
    row.forEach(({ x, z, l, m, r, own }, i) => { if (!own) return; checked++; if (l !== r && (l === m || r === m) && l !== undefined && r !== undefined && row.slice(Math.max(0, i - 3), i + 4).every(q => q.m === usual)) bad.push([x, z]); });
    if (bad.length >= 3) faults.push(["sidewalk", `${bad.length} m of a sidewalk are partly covered from ${say(...bad[0])} to ${say(...bad[bad.length - 1])}`]);
  }
  return { faults, checked };
}

/** A pale walk ends where another paving begins. One that runs on into bricks or slabs shows as a strip on top of them with a blunt end, so no end may have that paving both ahead and beside it. */
export function paleStubs(layers: PavingLayer[], paths: Path[], inside: (x: number, z: number) => boolean, pale = 0xd9d5cb): { faults: Fault[]; checked: number } {
  const faults: Fault[] = [], units = new Set<number>(Object.values(CAMPUS_PAVING)); let checked = 0;
  const pieces = layers.filter(l => l.layer === "surface" && (l.color === pale || units.has(l.color))).map(l => { const xs = l.rings[0].map(p => p[0]), ys = l.rings[0].map(p => p[1]); return { color: l.color, tests: l.rings.map(r => ringTest(r)), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; });
  for (const p of paths) if ((p.kind === "footway" || p.kind === "sidewalk") && !p.court && !p.bridge) for (const line of [p.points, [...p.points].reverse()]) {
    const [end, next] = line, l = Math.hypot(end[0] - next[0], end[1] - next[1]), [x, z] = toSite(...end), u = (end[0] - next[0]) / l, v = (end[1] - next[1]) / l; if (l < 0.5 || !inside(x, z)) continue;
    const near = pieces.filter(({ box: [a, b, c, d] }) => a < end[0] + 12 && c > end[0] - 12 && b < end[1] + 12 && d > end[1] - 12);
    const color = (e: number, n: number) => near.findLast(({ tests, box: [a, b, c, d] }) => e > a && e < c && n > b && n < d && tests[0](e, n) && !tests.slice(1).some(q => q(e, n)))?.color;
    const at = (s: number, side: number) => color(end[0] + u * s - v * side, end[1] + v * s + u * side), half = (p.width ?? 2) / 2; if (at(-0.5, 0) !== pale) continue; checked++;
    // Walk on to the real end of the strip, then back along both of its sides
    let last = 0; while (last < 4 && at(last + 0.25, 0) === pale) last += 0.25;
    const other = (s: number, side: number) => { const c = at(s, side); return c !== undefined && c !== pale; };
    if (last < 4 && other(last + 0.5, 0) && [-1, 1].some(way => [1, 2, 3].every(back => other(last - back, way * (half + 0.5))))) faults.push(["stub", `a pale walk runs on over another paving and ends at ${say(x, z)}`]);
  }
  return { faults, checked };
}

/** Routes across a court draw no paving of their own. Each one has to run over paving that is really there, or up a stair, so that no pad of paving is left alone in the grass. */
export function strayRoutes(layers: PavingLayer[], paths: Path[], inside: (x: number, z: number) => boolean, open: (p: Vec2) => boolean): Fault[] {
  const faults: Fault[] = [], pieces = layers.filter(l => l.layer === "surface" && l.color !== SOIL).map(l => { const xs = l.rings[0].map(p => p[0]), ys = l.rings[0].map(p => p[1]); return { tests: l.rings.map(r => ringTest(r)), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; });
  const laid = ([e, n]: Vec2) => pieces.some(({ tests, box: [a, b, c, d] }) => e > a && e < c && n > b && n < d && tests[0](e, n) && !tests.slice(1).some(t => t(e, n)));
  for (const p of paths) if (p.court && !p.bridge) for (let i = 1; i < p.points.length; i++) {
    const [a, b] = [p.points[i - 1], p.points[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let gap = 0;
    for (let s = 0; s <= l; s += 0.25) {
      const q: Vec2 = [a[0] + (b[0] - a[0]) * s / (l || 1), a[1] + (b[1] - a[1]) * s / (l || 1)];
      gap = !inside(...toSite(...q)) || laid(q) || open(q) ? 0 : gap + 0.25;
      if (gap === 1) faults.push(["stray", `a ${p.kind} crosses grass at ${toSite(...q).map(v => v.toFixed(1)).join(",")}`]);
    }
  }
  return faults;
}

/** A walk stops at the edge of a court. Where it goes on across one, it shows as a strip of another paving with a blunt end, so each walk may only cross a different paving for a few metres. */
export function walksOverCourts(layers: PavingLayer[], paths: Path[], inside: (x: number, z: number) => boolean, limit = 5): Fault[] {
  const faults: Fault[] = [], pieces = layers.filter(l => l.layer === "surface" && l.color !== SOIL).map(l => { const xs = l.rings[0].map(p => p[0]), ys = l.rings[0].map(p => p[1]); return { color: l.color, tests: l.rings.map(r => ringTest(r)), box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; });
  const color = (e: number, n: number) => pieces.findLast(({ tests, box: [a, b, c, d] }) => e > a && e < c && n > b && n < d && tests[0](e, n) && !tests.slice(1).some(t => t(e, n)))?.color;
  for (const p of paths) if (p.kind === "footway" && !p.court && !p.bridge) {
    let run = 0;
    for (let i = 1; i < p.points.length; i++) {
      const [a, b] = [p.points[i - 1], p.points[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], side = pathHalfWidth(p) + 0.5;
      for (let s = 0; s < l; s += 0.5) {
        const e = a[0] + u[0] * s, n = a[1] + u[1] * s, own = color(e, n), left = color(e - u[1] * side, n + u[0] * side), right = color(e + u[1] * side, n - u[0] * side);
        run = inside(...toSite(e, n)) && own !== undefined && left !== undefined && left === right && left !== own ? run + 0.5 : 0;
        if (run === limit) faults.push(["walk over a court", `a walk goes on across another paving at ${toSite(e, n).map(v => v.toFixed(1)).join(",")}`]);
      }
    }
  }
  return faults;
}

/** A curb runs the whole side of a drive at its full width. Where paving stops a few centimetres short of the drive, a raised white thread fills the slit, or a piece of a metre or two stands alone. */
export function curbScraps(layers: PavingLayer[], inside: (x: number, z: number) => boolean, least = 3): Fault[] {
  const faults: Fault[] = [], k = 1000, path = (ring: Vec2[]) => ring.map(([e, n]) => ({ X: Math.round(e * k), Y: Math.round(n * k) }));
  const grow = (paths: C.Paths, by: number) => { const o = new C.ClipperOffset(2, 0.05 * k), out: C.Paths = []; o.AddPaths(paths, C.JoinType.jtMiter, C.EndType.etClosedPolygon); o.Execute(out, by * k); return out; };
  const say = (ring: C.Path) => { const [x, z] = toSite(ring.reduce((s, p) => s + p.X, 0) / ring.length / k, ring.reduce((s, p) => s + p.Y, 0) / ring.length / k); return { x, z, at: `${x.toFixed(1)},${z.toFixed(1)}` }; };
  for (const { layer, color, rings } of layers) if (layer === "border" && color === 0xcecabf && rings[0].some(p => inside(...toSite(...p)))) {
    const own = rings.map(path), long = rings[0].reduce((s, p, i) => s + Math.hypot(p[0] - rings[0][(i + 1) % rings[0].length][0], p[1] - rings[0][(i + 1) % rings[0].length][1]), 0) / 2;
    if (long < least) { const { x, z, at } = say(own[0]); if (inside(x, z)) faults.push(["curb", `a piece of curb of ${long.toFixed(1)} m stands alone at ${at}`]); continue; }
    const clip = new C.Clipper(), thin: C.Paths = []; clip.AddPaths(own, C.PolyType.ptSubject, true); clip.AddPaths(grow(grow(own, -0.06), 0.07), C.PolyType.ptClip, true);
    clip.Execute(C.ClipType.ctDifference, thin, C.PolyFillType.pftEvenOdd, C.PolyFillType.pftNonZero);
    for (const ring of thin) { const run = C.JS.PerimeterOfPath(ring, true, 1) / k / 2, { x, z, at } = say(ring); if (run > 0.8 && inside(x, z)) faults.push(["curb", `a curb is squeezed to a thread for ${run.toFixed(1)} m at ${at}`]); }
  }
  return faults;
}

/** The asphalt of streets and drives. */
const STREETS = new Set([0x4b4f56, 0x54585f, 0x676a6f]);
const areaOf = (ring: Vec2[]): number => Math.abs(ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

/** An outline that touches itself is filled with triangles that lie over the paving or lawn beside it and flicker there. */
export function foldFaults(layers: PavingLayer[], inside: (x: number, z: number) => boolean): Fault[] {
  const faults: Fault[] = [];
  for (const { layer, rings } of layers) {
    if (layer === "joint" || !rings[0].some(p => inside(...toSite(...p)))) continue;
    const points = rings.flat(), [outer, ...holes] = rings.map(r => r.map(([e, n]) => new THREE.Vector2(e, n)));
    const drawn = THREE.ShapeUtils.triangulateShape(outer, holes).map(t => t.map(i => points[i])), extra = drawn.reduce((sum, t) => sum + areaOf(t), 0) - areaOf(rings[0]) + rings.slice(1).reduce((sum, r) => sum + areaOf(r), 0);
    if (extra < 0.03) continue;
    const widest = drawn.reduce((a, b) => areaOf(b) > areaOf(a) ? b : a), [x, z] = toSite(widest.reduce((s, p) => s + p[0], 0) / 3, widest.reduce((s, p) => s + p[1], 0) / 3);
    faults.push(["fold", `${layer === "border" ? "an edge" : "paving"} is folded over ${extra.toFixed(2)} m2 of the ground beside it at ${x.toFixed(1)},${z.toFixed(1)}`]);
  }
  return faults;
}

/** A thin point of one paving between others (a spike under 5 degrees has no width to see): the triangle that is left where two ways overlap instead of meeting along a straight seam. */
export function pointFaults(layers: PavingLayer[], inside: (x: number, z: number) => boolean, meant: [x: number, z: number, reach: number][] = [], sharpest = 16): Fault[] {
  const faults: Fault[] = [];
  for (const { layer, rings, color } of layers) if (layer === "surface" && color !== SOIL) for (const ring of rings) {
    // Points closer than a hand count as one, so that a rounded tip is still a tip
    const line = ring.map(p => toSite(...p)).filter((p, i, all) => { const q = all[(i + all.length - 1) % all.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.12; }), turn = Math.sign(line.reduce((s, a, i) => { const b = line[(i + 1) % line.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)), way = ring === rings[0] ? turn : -turn;
    line.forEach((p, i) => {
      if (!inside(...p) || meant.some(([x, z, r]) => Math.hypot(x - p[0], z - p[1]) < r)) return;
      const a = line[(i + line.length - 1) % line.length], b = line[(i + 1) % line.length], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(u[0], u[1]), lv = Math.hypot(v[0], v[1]); if (Math.min(lu, lv) < 0.6 || (v[0] * u[1] - v[1] * u[0]) * way <= 0) return;
      const angle = Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / lu / lv))) * 180 / Math.PI; if (angle < sharpest && angle > 5) faults.push(["point", `paving ends in a point of ${angle.toFixed(0)} degrees at ${p[0].toFixed(1)},${p[1].toFixed(1)}`]);
    });
  }
  return faults;
}

/** A short piece of edging with paving on every side: a slit between two outlines that shows as a chip in the paving. Longer ones are the line of a kerb. */
export function chipFaults(layers: PavingLayer[], inside: (x: number, z: number) => boolean, least = 0.02): Fault[] {
  const faults: Fault[] = [], flat = layers.filter(l => l.layer !== "joint").map(({ layer, color, rings }) => {
    const plot = rings.map(r => r.map(q => toSite(...q))), xs = plot[0].map(p => p[0]), zs = plot[0].map(p => p[1]);
    return { layer, color, plot, tests: rings.map(r => ringTest(r.map(q => toSite(...q)))), box: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] };
  });
  for (const { layer, color, plot: [ring], box } of flat) {
    if (layer !== "border" || color !== 0xbcb9ae) continue;
    const x = (box[0] + box[2]) / 2, z = (box[1] + box[3]) / 2, turn = ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + (p[0] * q[1] - p[1] * q[0]) / 2; }, 0), size = Math.abs(turn);
    if (size < least || Math.hypot(box[2] - box[0], box[3] - box[1]) > 4 || !inside(x, z)) continue;
    const near = flat.filter(o => o.box[0] < box[2] + 0.1 && o.box[2] > box[0] - 0.1 && o.box[1] < box[3] + 0.1 && o.box[3] > box[1] - 0.1); let open = 0, all = 0;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length], long = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.ceil(long / 0.1), u = Math.sign(turn) * (q[1] - p[1]) / long * 0.05, v = Math.sign(turn) * (q[0] - p[0]) / long * 0.05;
      for (let j = 0; j < n; j++) { const t = (j + 0.5) / n, a = p[0] + (q[0] - p[0]) * t + u, b = p[1] + (q[1] - p[1]) * t - v; all += long / n; if (!near.some(({ tests }) => tests[0](a, b) && !tests.slice(1).some(hole => hole(a, b)))) open += long / n; }
    });
    if (open < 0.08 * all) faults.push(["chip", `${size.toFixed(2)} m2 of edging lies in the middle of the paving at ${x.toFixed(1)},${z.toFixed(1)}`]);
  }
  return faults;
}

/** A short, sharp notch of lawn that cuts into a paving, where two pieces meet at an angle. */
export function notchFaults(layers: PavingLayer[], inside: (x: number, z: number) => boolean): Fault[] {
  const faults: Fault[] = [];
  for (const { layer, color, rings } of layers) if (layer === "surface" && color !== SOIL) for (const [k, raw] of rings.entries()) {
    const ring = raw.map(q => toSite(...q)).filter((p, i, r) => { const q = r[(i + 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; }), turn = Math.sign(ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + p[0] * q[1] - p[1] * q[0]; }, 0)) * (k ? -1 : 1);
    ring.forEach((p, i) => {
      if (!inside(...p)) return; const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], l = Math.hypot(...u), m = Math.hypot(...v);
      if (Math.min(l, m) < 0.4 || Math.min(l, m) > 1.6 || (u[0] * v[0] + u[1] * v[1]) / l / m < 0.966 || (u[0] * v[1] - u[1] * v[0]) * turn < 0) return;
      const [x, z] = [p[0] + (u[0] / l + v[0] / m) * 0.2, p[1] + (u[1] / l + v[1] / m) * 0.2]; // Where the notch is wide enough to look for another paving in it
      if (!layers.some(o => o.layer === "surface" && ringTest(o.rings[0].map(q => toSite(...q)))(x, z) && !o.rings.slice(1).some(r => ringTest(r.map(q => toSite(...q)))(x, z)))) faults.push(["notch", `a notch ${Math.min(l, m).toFixed(1)} m deep cuts into the paving at ${p.map(n => n.toFixed(1))}`]);
    });
  }
  return faults;
}

/** One straight side of a curb or street jumps sideways where a square end sticks out of a slanted edge. Above `most` metres it is meant. */
export function curbSteps(layers: PavingLayer[], inside: (x: number, z: number) => boolean, most = 0.8): Fault[] {
  const faults: Fault[] = [];
  for (const { layer, color, rings } of layers) if (layer === "border" && color === 0xcecabf || layer === "surface" && STREETS.has(color)) for (const ring of rings) {
    const street = layer === "surface", [widest, longest] = street ? [0.8, 0.9] : [0.19, 0.3];
    const line = ring.filter((p, i) => { const q = ring[(i + 1) % ring.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.02; }), n = line.length; if (n < 6) continue;
    const side = (i: number) => { const p = line[(i + n) % n], q = line[(i + 1 + n) % n], u = q[0] - p[0], v = q[1] - p[1], l = Math.hypot(u, v); return { p, u: u / l, v: v / l, l }; };
    for (let i = 0; i < n; i++) {
      const [a, b, c] = [side(i - 1), side(i), side(i + 1)], off = Math.abs(a.u * b.v - a.v * b.u) * b.l;
      if (a.l > 0.8 && c.l > 0.8 && (off > 0.04 && off < widest && b.l < longest || street && off >= widest && off < most && off / b.l > 0.7) && a.u * c.u + a.v * c.v > 0.98) { const [x, z] = toSite(...b.p); if (inside(x, z)) faults.push(["curb", `the ${street ? "edge of a street" : "curb"} steps ${(off * 100).toFixed(0)} cm sideways at ${x.toFixed(1)},${z.toFixed(1)}`]); }
    }
  }
  return faults;
}
