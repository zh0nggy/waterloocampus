import type { Vec2 } from "@wc/shared";
import { site } from "./a05Site";

// Shared road/plaza marking palette and quad-sheet builders for A13..A16 paint modules.

export const PAINT_YELLOW = 0xe0b43c;
export const PAINT_WHITE = 0xe9e6de;
export const PAINT_WARNING = 0xdfa43a;
export const PAINT_RAINBOW = [0xc8372f, 0xe08a2e, 0xe8cf3e, 0x3f9a4c, 0x2f5fae, 0x6d3f94];

export interface PaintLayer {
  quads: Vec2[][];
  color: number;
  lift?: number;
}

export function paintSheet(color: number) {
  const quads: Vec2[][] = [];
  const quad = (...p: Vec2[]) => {
    const [a, b, c, d] = p.map(q => site(...q));
    const up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
    quads.push(up ? [a, b, c, d] : [d, c, b, a]);
  };
  /** A bar round a middle, long along `u`. */
  const bar = ([x, z]: Vec2, [u, v]: Vec2, long: number, wide: number) => {
    const l = Math.hypot(u, v), a = u / l * long / 2, c = v / l * long / 2, p = -v / l * wide / 2, q = u / l * wide / 2;
    quad([x - a - p, z - c - q], [x + a - p, z + c - q], [x + a + p, z + c + q], [x - a + p, z - c + q]);
  };
  /** Subdivided line (~3 m segments) following graded road/walk profiles. */
  const line = (p: Vec2, q: Vec2, wide: number) => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(len / 3));
    const u: Vec2 = [(q[1] - p[1]) / len * wide / 2, -(q[0] - p[0]) / len * wide / 2];
    for (let i = 0; i < n; i++) {
      const at = (t: number, s: number): Vec2 => [p[0] + (q[0] - p[0]) * t + u[0] * s, p[1] + (q[1] - p[1]) * t + u[1] * s];
      quad(at(i / n, -1), at((i + 1) / n, -1), at((i + 1) / n, 1), at(i / n, 1));
    }
  };
  /** Single bar extended by `0.2 * wide` at each end so consecutive segments meet cleanly. */
  const capLine = (p: Vec2, q: Vec2, wide: number) =>
    bar([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], [q[0] - p[0], q[1] - p[1]], Math.hypot(q[0] - p[0], q[1] - p[1]) + wide * 0.4, wide);
  /** Single unsubdivided quad strip between `p` and `q`. */
  const flatLine = (p: Vec2, q: Vec2, wide: number) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d: Vec2 = [-(q[1] - p[1]) / l * wide / 2, (q[0] - p[0]) / l * wide / 2];
    quad([p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]);
  };
  /** A polyline extended half a width past each bend so corners close cleanly. */
  const join = (pts: Vec2[], wide: number) => pts.slice(1).forEach((q, i) => {
    const p = pts[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d: Vec2 = [(q[0] - p[0]) / l * wide / 2, (q[1] - p[1]) / l * wide / 2];
    flatLine([p[0] - d[0], p[1] - d[1]], [q[0] + d[0], q[1] + d[1]], wide);
  });
  return { quads, color, quad, bar, line, capLine, flatLine, join };
}

export function paintSheets(...sheets: { quads: Vec2[][]; color: number }[]): PaintLayer[] {
  return sheets.map(({ quads, color }) => ({ quads, color }));
}
