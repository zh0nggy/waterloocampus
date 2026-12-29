import type { Vec2 } from "@wc/shared";
import { ringTest } from "./pavement";

export type LatticeLevel = (x: number, z: number) => number;
export type LatticeBox = [number, number, number, number];

export const smooth = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

export const closed = (ring: Vec2[]): Vec2[] => [...ring, ring[0]];

export const lengthOf = (line: Vec2[]): number =>
  line.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - line[i][0], z - line[i][1]), 0);

/** Strict segment-crossing test (non-zero opposite signs on both segments). */
export const crosses = ([a, b]: [Vec2, Vec2], x: number, z: number, u: number, v: number): boolean => {
  const side = (p: Vec2, q: Vec2, r: Vec2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  return side(a, b, [x, z]) * side(a, b, [u, v]) < 0 && side([x, z], [u, v], a) * side([x, z], [u, v], b) < 0;
};

/** Sign-change segment-crossing test matching `a15Grade` barrier semantics. */
export const crossesSign = ([a, b]: [Vec2, Vec2], x: number, z: number, u: number, v: number): boolean => {
  const side = (p: Vec2, q: Vec2, cx: number, cz: number) => (q[0] - p[0]) * (cz - p[1]) - (q[1] - p[1]) * (cx - p[0]);
  return side(a, b, x, z) > 0 !== side(a, b, u, v) > 0 && side([x, z], [u, v], ...a) > 0 !== side([x, z], [u, v], ...b) > 0;
};

export const ringBounds = (ring: Vec2[], by = 0): LatticeBox => {
  const x = ring.map(p => p[0]), z = ring.map(p => p[1]);
  return [Math.min(...x) - by, Math.min(...z) - by, Math.max(...x) + by, Math.max(...z) + by];
};

/** Shared 1 m plot-space lattice utilities used by A13..A16 terrain grading modules. */
export function createLattice(X0: number, X1: number, Z0: number, Z1: number) {
  const W = X1 - X0 + 1, D = Z1 - Z0 + 1;

  const cell = (x: number, z: number): number =>
    Math.max(0, Math.min(D - 1, Math.round(z - Z0))) * W + Math.max(0, Math.min(W - 1, Math.round(x - X0)));

  const cells = ([a, b, c, d]: LatticeBox, then: (k: number, x: number, z: number) => void): void => {
    for (let z = Math.max(Z0, Math.ceil(b)); z <= Math.min(Z1, d); z++)
      for (let x = Math.max(X0, Math.ceil(a)); x <= Math.min(X1, c); x++)
        then((z - Z0) * W + x - X0, x, z);
  };

  const range = (points: Vec2[], reach = 0): LatticeBox => {
    const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
    return [
      Math.max(X0, Math.ceil(Math.min(...xs) - reach)),
      Math.max(Z0, Math.ceil(Math.min(...zs) - reach)),
      Math.min(X1, Math.floor(Math.max(...xs) + reach)),
      Math.min(Z1, Math.floor(Math.max(...zs) + reach)),
    ];
  };

  const each = (points: Vec2[], reach: number, then: (k: number, x: number, z: number) => void): void => {
    const [a, b, c, d] = range(points, reach);
    for (let z = b; z <= d; z++) for (let x = a; x <= c; x++) then((z - Z0) * W + x - X0, x, z);
  };

  const within = (ring: Vec2[], then: (k: number, x: number, z: number) => void): void => {
    const has = ringTest(ring);
    each(ring, 0, (k, x, z) => { if (has(x, z)) then(k, x, z); });
  };

  /** Distance to a line and metres along it, for every lattice point within reach. */
  const beside = (line: Vec2[], reach: number, then: (k: number, d: number, s: number) => void): number => {
    const near = new Map<number, [number, number]>();
    let past = 0;
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]], u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v);
      if (!len) continue;
      cells(ringBounds([a, b], reach), (k, x, z) => {
        const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (z - a[1]) * v) / (len * len)));
        const d = Math.hypot(a[0] + t * u - x, a[1] + t * v - z), old = near.get(k);
        if (d < reach && (!old || d < old[0])) near.set(k, [d, past + t * len]);
      });
      past += len;
    }
    for (const [k, [d, s]] of near) then(k, d, s);
    return past;
  };

  const blurred = (from: Float32Array, r: number): Float32Array<ArrayBuffer> => {
    const pass = (src: Float32Array, step: number, count: number, next: number, lines: number): Float32Array<ArrayBuffer> => {
      const to = new Float32Array(src.length);
      for (let l = 0; l < lines; l++)
        for (let c = 0; c < count; c++) {
          let sum = 0;
          for (let q = -r; q <= r; q++) sum += src[l * next + Math.max(0, Math.min(count - 1, c + q)) * step];
          to[l * next + c * step] = sum / (2 * r + 1);
        }
      return to;
    };
    return pass(pass(from, 1, W, W, D), W, D, 1, W);
  };

  /** Bilinear lattice sampling (unwalled fast path). */
  const sampled = (h: Float32Array): LatticeLevel => (x, z) => {
    const u = Math.max(0, Math.min(W - 1.001, x - X0)), v = Math.max(0, Math.min(D - 1.001, z - Z0));
    const i = Math.floor(u), j = Math.floor(v), k = j * W + i, s = u - i, t = v - j;
    return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + W] * (1 - s) + h[k + W + 1] * s) * t;
  };

  /** Two-pass Chamfer distance-from-edge share field used by A13 and A16. */
  const distanceShare = (inPlot: (x: number, z: number) => boolean, far = 40, fade = 9): Float32Array => {
    const share = new Float32Array(W * D);
    cells([X0 + 1, Z0 + 1, X1 - 1, Z1 - 1], (k, x, z) => { share[k] = inPlot(x, z) ? far : 0; });
    for (const way of [1, -1]) for (let i = 0; i < share.length; i++) {
      const k = way > 0 ? i : share.length - 1 - i;
      if (!share[k]) continue;
      share[k] = Math.min(
        share[k],
        (share[k - way] ?? 0) + 1,
        (share[k - way * W] ?? 0) + 1,
        (share[k - way * (W + 1)] ?? 0) + 1.414,
        (share[k - way * (W - 1)] ?? 0) + 1.414,
      );
    }
    for (let k = 0; k < share.length; k++) share[k] = smooth(share[k] / fade);
    return share;
  };

  /** A line made level across with a steady grade, easing into the surrounding ground and both ends. */
  const steady = (
    h: Float32Array,
    line: Vec2[],
    core: number,
    wide: number,
    window: number,
    opts: {
      ends?: number;
      first?: number;
      free?: (k: number) => boolean;
      minSpread?: number;
      skipShort?: boolean;
      sampleAt?: LatticeLevel;
    } = {},
  ): void => {
    const ends = opts.ends ?? 6;
    const first = opts.first ?? ends;
    const at = opts.sampleAt ?? sampled(h);
    const raw: number[] = [];
    const total = lengthOf(line);
    let past = 0;
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (opts.skipShort && len < 0.01) continue;
      for (let s = raw.length; s <= past + len; s++) {
        const t = (s - past) / len;
        raw.push(at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t));
      }
      past += len;
    }
    if (raw.length < 3) return;
    if (opts.minSpread !== undefined && Math.max(...raw) - Math.min(...raw) < opts.minSpread) return;
    let even = raw;
    for (let pass = 0; pass < 2; pass++) {
      even = even.map((_, i) => {
        const r = Math.min(window, i, raw.length - 1 - i);
        let sum = 0;
        for (let q = i - r; q <= i + r; q++) sum += even[q];
        return sum / (2 * r + 1);
      });
    }
    beside(line, wide, (k, d, s) => {
      if (opts.free && !opts.free(k)) return;
      const q = Math.min(even.length - 1.001, s), i = Math.floor(q);
      const y = even[i] + (even[i + 1] - even[i]) * (q - i);
      const end = ends ? smooth(s / first) * smooth((total - s) / ends) : 1;
      h[k] += (y - h[k]) * smooth((wide - d) / (wide - core)) * end;
    });
  };

  return { W, D, cell, cells, range, each, within, beside, blurred, sampled, distanceShare, steady };
}
