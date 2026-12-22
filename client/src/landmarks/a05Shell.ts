import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { SITE_EAST } from "../a05Site";
import { addWallBand, addWallBox, ensureCCW, type Accum, type EastBuckets } from "./eastShared";

export type Side = "N" | "E" | "S" | "W";
export type Span = readonly [number, number];
export const color = (hex: number) => new THREE.Color(hex);
const opposite: Record<Side, Side> = { N: "S", S: "N", E: "W", W: "E" };

/** Keep the part of a ring with dot(p - centre, normal) <= limit. */
export function clipRing(ring: Vec2[], centre: Vec2, normal: Vec2, limit: number): Vec2[] {
  const side = ([x, y]: Vec2) => (x - centre[0]) * normal[0] + (y - centre[1]) * normal[1] - limit;
  const out: Vec2[] = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], a = side(p), b = side(q);
    if (a <= 0) out.push(p);
    if (a * b < 0) out.push([p[0] + (q[0] - p[0]) * a / (a - b), p[1] + (q[1] - p[1]) * a / (a - b)]);
  });
  return out;
}

/** Downward-facing cap for soffits and undercrofts. */
export function addSoffit(acc: Accum, ring: Vec2[], y: number, col: THREE.Color): void {
  const points = ring.map(([e, n]) => new THREE.Vector2(e, n));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(points, [])) {
    acc.tri([ring[a][0], y, -ring[a][1]], [ring[c][0], y, -ring[c][1]], [ring[b][0], y, -ring[b][1]], col);
  }
}

/**
 * Lay out a facade in metres. u runs left to right as seen from outside,
 * measured from the centre of the building. Stepped walls keep their offsets.
 */
export class Shell {
  readonly ring: Vec2[];
  readonly centre: Vec2;
  readonly half: Record<Side, number>;
  private out: Record<Side, Vec2>;
  private edges: Record<Side, { a: Vec2; b: Vec2; u0: number; u1: number; off: number }[]> = { N: [], E: [], S: [], W: [] };

  constructor(ring: Vec2[], like?: Shell, east?: Vec2) {
    this.ring = ensureCCW(ring);
    if (like) {
      this.out = like.out;
      this.centre = like.centre;
    } else {
      let axis = east ?? SITE_EAST, best = 0;
      if (!east) this.ring.forEach((p, i) => {
        const q = this.ring[(i + 1) % this.ring.length];
        const x = q[0] - p[0], y = q[1] - p[1], length = Math.hypot(x, y);
        if (length <= best) return;
        best = length;
        // Turn the longest wall into the nearest campus direction.
        for (const [e, n] of [[x, y], [-y, x], [-x, -y], [y, -x]]) {
          if (e * SITE_EAST[0] + n * SITE_EAST[1] > 0.8 * length) axis = [e / length, n / length];
        }
      });
      const [x, y] = axis;
      this.out = { E: [x, y], W: [-x, -y], N: [-y, x], S: [y, -x] };
      const range = ([u, v]: Vec2) => {
        const d = this.ring.map(p => p[0] * u + p[1] * v);
        return (Math.min(...d) + Math.max(...d)) / 2;
      };
      const u = range(this.out.E), v = range(this.out.N);
      this.centre = [u * x - v * y, u * y + v * x];
    }
    this.half = { N: 0, E: 0, S: 0, W: 0 };
    for (const side of ["N", "E", "S", "W"] as const) {
      const [nx, ny] = this.out[side];
      for (const p of this.ring) this.half[side] = Math.max(this.half[side], (p[0] - this.centre[0]) * nx + (p[1] - this.centre[1]) * ny);
      this.ring.forEach((a, i) => {
        const b = this.ring[(i + 1) % this.ring.length];
        const x = b[0] - a[0], y = b[1] - a[1], length = Math.hypot(x, y);
        if (length < 0.2 || (y * nx - x * ny) / length < 0.9) return;
        const along = (p: Vec2) => -(p[0] - this.centre[0]) * ny + (p[1] - this.centre[1]) * nx;
        this.edges[side].push({ a, b, u0: along(a), u1: along(b),
          off: (a[0] + b[0] - 2 * this.centre[0]) / 2 * nx + (a[1] + b[1] - 2 * this.centre[1]) / 2 * ny });
      });
    }
  }

  normal(side: Side): Vec2 { return this.out[side]; }

  /** A plain rectangle on the same axes, given its reach from the centre on each side. */
  block(reach: Record<Side, number>): Shell {
    const [x, y] = this.out.E, [u, v] = this.out.N;
    const at = (e: number, n: number): Vec2 => [this.centre[0] + e * x + n * u, this.centre[1] + e * y + n * v];
    return new Shell([at(-reach.W, -reach.S), at(reach.E, -reach.S), at(reach.E, reach.N), at(-reach.W, reach.N)], this);
  }

  static opposite(side: Side): Side { return opposite[side]; }

  /** A point u along a side, `out` metres in front of its wall. */
  point(side: Side, u: number, out = 0): Vec2 {
    const [nx, ny] = this.out[side];
    const edge = this.edges[side].find(e => u >= e.u0 - 0.01 && u <= e.u1 + 0.01);
    const d = (edge?.off ?? this.half[side]) + out;
    return [this.centre[0] + nx * d - ny * u, this.centre[1] + ny * d + nx * u];
  }

  /** Horizontal distance of a world point from the centre of one side. */
  along(side: Side, [e, n]: Vec2): number {
    const [nx, ny] = this.out[side];
    return -(e - this.centre[0]) * ny + (n - this.centre[1]) * nx;
  }

  rect(acc: Accum, side: Side, [u0, u1]: Span, y0: number, y1: number, off: number, col: THREE.Color): void {
    for (const e of this.edges[side]) {
      const l = Math.max(u0, e.u0), r = Math.min(u1, e.u1), length = e.u1 - e.u0;
      if (r - l > 0.05) addWallBand(acc, e.a, e.b, (l - e.u0) / length, (r - e.u0) / length, y0, y1, off, col);
    }
  }

  /** Bands around every face of the building. */
  band(acc: Accum, y0: number, y1: number, off: number, col: THREE.Color): void {
    this.ring.forEach((a, i) => addWallBand(acc, a, this.ring[(i + 1) % this.ring.length], 0, 1, y0, y1, off, col));
  }

  window(b: EastBuckets, side: Side, [u0, u1]: Span, y0: number, y1: number, glass: THREE.Color, frame?: THREE.Color, lift = 0): void {
    if (frame) this.rect(b.trim, side, [u0 - 0.07, u1 + 0.07], y0 - 0.07, y1 + 0.07, 0.05 + lift, frame);
    this.rect(b.glass, side, [u0, u1], y0, y1, 0.09 + lift, glass);
  }

  /** A projecting course that follows steps in the wall. */
  ledge(acc: Accum, side: Side, [u0, u1]: Span, y0: number, y1: number, depth: number, col: THREE.Color): void {
    const [nx, ny] = this.out[side];
    for (const e of this.edges[side]) {
      const l = Math.max(u0, e.u0), r = Math.min(u1, e.u1);
      if (r - l > 0.05) addWallBox(acc, ...this.point(side, (l + r) / 2, depth / 2), nx, ny, y0, y1, r - l, depth, col);
    }
  }

  box(acc: Accum, side: Side, u: number, out: number, y0: number, y1: number, width: number, depth: number, col: THREE.Color): void {
    addWallBox(acc, ...this.point(side, u, out), ...this.out[side], y0, y1, width, depth, col);
  }

  /** A gabled front with its roof running back into the main slope. */
  gable(b: EastBuckets, wall: Accum, side: Side, [u0, u1]: Span, eave: number, peak: number, out: number, back: number,
    face: THREE.Color, roof: THREE.Color, over = 0.3): void {
    const at = (u: number, o: number, y: number): [number, number, number] => {
      const [e, n] = this.point(side, (u0 + u1) / 2, o), [nx, ny] = this.out[side];
      const d = u - (u0 + u1) / 2;
      return [e - ny * d, y, -(n + nx * d)];
    };
    const m = (u0 + u1) / 2, slope = (peak - eave) / (m - u0);
    wall.tri(at(u0, out, eave), at(u1, out, eave), at(m, out, peak), face);
    const low = eave - over * slope, front = out + over;
    for (const [lift, flip] of [[0.09, false], [-0.02, true]] as const) {
      const quad = (p: [number, number, number], q: [number, number, number], r: [number, number, number], s: [number, number, number]) =>
        flip ? b.roof.quad(s, r, q, p, roof) : b.roof.quad(p, q, r, s, roof);
      quad(at(u0 - over, front, low + lift), at(m, front, peak + lift), at(m, -back, peak + lift), at(u0 - over, -back, low + lift));
      quad(at(m, front, peak + lift), at(u1 + over, front, low + lift), at(u1 + over, -back, low + lift), at(m, -back, peak + lift));
    }
  }
}

/** Hip or gable roof over a rectangle given as [left front, right front, right back, left back]. */
export function addRidgeRoof(b: EastBuckets, ring: Vec2[], eave: number, ridge: number, col: THREE.Color,
  options: { gable?: boolean; ridge?: Vec2; over?: number; end?: number; wall?: Accum; wallCol?: THREE.Color; fascia?: THREE.Color } = {}): void {
  const [p, q, r, s] = ensureCCW(ring);
  const d = (a: Vec2, c: Vec2) => Math.hypot(c[0] - a[0], c[1] - a[1]);
  const first = options.ridge
    ? Math.abs((q[0] - p[0]) * options.ridge[0] + (q[1] - p[1]) * options.ridge[1]) >= Math.abs((r[0] - q[0]) * options.ridge[0] + (r[1] - q[1]) * options.ridge[1])
    : d(p, q) >= d(q, r);
  const [a, c, e, f] = first ? [p, q, r, s] : [q, r, s, p]; // The ridge follows a-c.
  const long = d(a, c), short = d(c, e), over = options.over ?? 0.55;
  const u: Vec2 = [(c[0] - a[0]) / long, (c[1] - a[1]) / long], v: Vec2 = [(f[0] - a[0]) / short, (f[1] - a[1]) / short];
  const slope = (ridge - eave) / (short / 2);
  const at = (x: number, y: number, h: number): [number, number, number] =>
    [a[0] + x * u[0] + y * v[0], h, -(a[1] + x * u[1] + y * v[1])];
  const end = options.gable ? options.end ?? over : over, low = eave - over * slope;
  const inset = options.gable ? -end : short / 2;
  const A = at(-end, -over, low), C = at(long + end, -over, low), E = at(long + end, short + over, low), F = at(-end, short + over, low);
  const G = at(inset, short / 2, ridge), H = at(long - inset, short / 2, ridge);
  b.roof.quad(A, C, H, G, col);
  b.roof.quad(E, F, G, H, col);
  const fascia = options.fascia ?? col.clone().multiplyScalar(0.8);
  if (options.gable) {
    const wall = options.wall ?? b.siding, wallCol = options.wallCol ?? color(0xe2ded1);
    wall.tri(at(0, short, eave), at(0, 0, eave), at(0, short / 2, ridge), wallCol);
    wall.tri(at(long, 0, eave), at(long, short, eave), at(long, short / 2, ridge), wallCol);
    // Close the overhanging rakes from below.
    b.roof.quad(G, H, C, A, fascia);
    b.roof.quad(H, G, F, E, fascia);
  } else {
    b.roof.tri(C, E, H, col);
    b.roof.tri(F, A, G, col);
    b.trim.quad(A, F, E, C, fascia);
  }
  const lip = 0.2;
  for (const [i, k] of (options.gable ? [[A, C], [E, F]] : [[A, C], [C, E], [E, F], [F, A]])) {
    b.trim.quad([i[0], i[1] - lip, i[2]], [k[0], k[1] - lip, k[2]], k, i, fascia);
  }
}

/** Upright prism with every face turned outward, including the lid. */
export function addPrism(acc: Accum, e: number, n: number, y0: number, y1: number, r0: number, r1: number,
  sides: number, col: THREE.Color, lid = true): void {
  const at = (i: number, r: number, y: number): [number, number, number] => {
    const a = i / sides * Math.PI * 2;
    return [e + Math.cos(a) * r, y, -n + Math.sin(a) * r];
  };
  for (let i = 0; i < sides; i++) {
    acc.quad(at(i + 1, r0, y0), at(i, r0, y0), at(i, r1, y1), at(i + 1, r1, y1), col);
    if (lid && r1 > 0.005) acc.tri(at(i + 1, r1, y1), at(i, r1, y1), [e, y1, -n], col);
  }
}
