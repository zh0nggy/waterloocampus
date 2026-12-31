import type { Vec2 } from "@wc/shared";
import { pointInRing } from "./geom2d";

/**
 * Universal, zone-agnostic step/ramp/platform height primitives baked per tile.
 * Keeps the runtime bundle completely free of zone-specific TypeScript modules (a01..a28).
 */
export type StepSurface =
  | { k: "f"; ring: Vec2[]; y: number; box: [number, number, number, number]; /** One can walk under it. */ over?: true }
  | {
      k: "p";
      ring: Vec2[];
      ox: number;
      on: number;
      y0: number;
      de: number;
      dn: number;
      minY?: number;
      maxY?: number;
      box: [number, number, number, number];
    }
  | { k: "r"; ring: Vec2[]; lift: number; box: [number, number, number, number] }
  | {
      k: "s";
      from: Vec2;
      u: number;
      w: number;
      half: number;
      top: number;
      length: number;
      ramp: number;
      ends: [number, number];
      toes: [number, number, number];
      box: [number, number, number, number];
    };

export function stepBox(ring: Vec2[]): [number, number, number, number] {
  let minE = Infinity, maxE = -Infinity, minN = Infinity, maxN = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const e = ring[i][0], n = ring[i][1];
    if (e < minE) minE = e;
    if (e > maxE) maxE = e;
    if (n < minN) minN = n;
    if (n > maxN) maxN = n;
  }
  return [minE, maxE, minN, maxN];
}

function evalStepSurface(
  s: StepSurface,
  e: number,
  n: number,
  baseGround: (e: number, n: number) => number,
): number | undefined {
  const [minE, maxE, minN, maxN] = s.box;
  if (e < minE || e > maxE || n < minN || n > maxN) return undefined;
  switch (s.k) {
    case "f":
      return pointInRing(e, n, s.ring) ? s.y : undefined;
    case "p": {
      if (!pointInRing(e, n, s.ring)) return undefined;
      let y = s.y0 + s.de * (e - s.ox) + s.dn * (n - s.on);
      if (s.minY !== undefined && y < s.minY) y = s.minY;
      if (s.maxY !== undefined && y > s.maxY) y = s.maxY;
      return y;
    }
    case "r":
      return pointInRing(e, n, s.ring) ? baseGround(e, n) + s.lift : undefined;
    case "s": {
      const dx = e - s.from[0], dy = n - s.from[1];
      const along = dx * s.u + dy * s.w;
      const v = dy * s.u - dx * s.w;
      const toe = -1.74 + 0.177 * v;
      if (Math.abs(v) > s.half || along < toe || along > s.length + s.ramp) return undefined;
      const [a, b] = s.ends;
      const [l, r, q] = s.toes;
      const deck = a + ((b - a) * s.top) / s.length;
      const foot = l + ((r - l) * (v + s.half)) / (2 * s.half);
      if (along < s.top) return deck + ((foot - deck) * (s.top - along)) / (s.top - toe);
      if (along > s.length) return b + ((q - b) * (along - s.length)) / s.ramp;
      return a + ((b - a) * along) / s.length;
    }
  }
}

/** Spatial bucket evaluator for mounted tile step surfaces. */
export class StepIndex {
  private readonly cellSize = 12;
  private cells = new Map<number, StepSurface[]>();

  constructor(surfaces: StepSurface[]) {
    for (const s of surfaces) {
      const [minE, maxE, minN, maxN] = s.box;
      const c0 = Math.floor(minE / this.cellSize), c1 = Math.floor(maxE / this.cellSize);
      const r0 = Math.floor(minN / this.cellSize), r1 = Math.floor(maxN / this.cellSize);
      for (let c = c0; c <= c1; c++) {
        for (let r = r0; r <= r1; r++) {
          const k = ((c + 32768) << 16) | ((r + 32768) & 0xffff);
          let list = this.cells.get(k);
          if (!list) {
            list = [];
            this.cells.set(k, list);
          }
          list.push(s);
        }
      }
    }
  }

  height(e: number, n: number, baseGround: (e: number, n: number) => number, from = Infinity): number | undefined {
    const k = ((Math.floor(e / this.cellSize) + 32768) << 16) | ((Math.floor(n / this.cellSize) + 32768) & 0xffff);
    const list = this.cells.get(k);
    if (!list) return undefined;
    let best: number | undefined;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (s.k === "f" && s.over && s.y > from + 1.2) continue;
      const y = evalStepSurface(s, e, n, baseGround);
      if (y !== undefined && (best === undefined || y > best)) best = y;
    }
    return best;
  }
}
