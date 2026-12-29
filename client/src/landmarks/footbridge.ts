import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";

/** Every footbridge is a slab at least this thick, closed on all sides, so it shows from every angle. */
export const BRIDGE_THICKNESS = 0.6;
type P3 = [number, number, number];
type Quads = { quad(a: P3, b: P3, c: P3, d: P3, col: THREE.Color, u?: number, v?: number): void };

/** Draw a four-sided face so that it looks away from `inside`. */
function outward(acc: Quads, pts: [P3, P3, P3, P3], inside: P3, col: THREE.Color): void {
  const [a, b, c] = pts, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
  const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  const away = n.reduce((sum, v, i) => sum + v * (a[i] - inside[i]), 0) >= 0;
  acc.quad(...(away ? pts : [pts[3], pts[2], pts[1], pts[0]] as [P3, P3, P3, P3]), col);
}

/** The slab of a footbridge between two ends, with its top at `y0` and `y1`. */
export function addBridgeSlab(acc: Quads, a: Vec2, b: Vec2, half: number, y0: number, y1: number, top: THREE.Color, side: THREE.Color, thick = BRIDGE_THICKNESS): void {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / len, v = (b[1] - a[1]) / len;
  const at = ([e, n]: Vec2, s: number, y: number): P3 => [e - v * half * s, y, -(n + u * half * s)];
  const [a0, a1, b1, b0] = [at(a, -1, y0), at(a, 1, y0), at(b, 1, y1), at(b, -1, y1)], low = ([x, y, z]: P3): P3 => [x, y - thick, z];
  const mid: P3 = [(a[0] + b[0]) / 2, (y0 + y1 - thick) / 2, -(a[1] + b[1]) / 2];
  outward(acc, [a0, a1, b1, b0], mid, top);
  outward(acc, [low(a0), low(a1), low(b1), low(b0)], mid, side);
  for (const [p, q] of [[a0, b0], [a1, b1], [a0, a1], [b0, b1]]) outward(acc, [p, q, low(q), low(p)], mid, side);
}
