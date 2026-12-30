import type { Vec2 } from "@wc/shared";
import { fed } from "./a18Plans";
import { PAINT_WARNING, PAINT_WHITE, PAINT_YELLOW, paintSheet, paintSheets, type PaintLayer } from "./paintSheet";

// Paint on the drives and the ball court of Village 1 (A18), in plot metres.

/** Warning plates, each as a line of 0.6 m width. */
export const PLATES: [Vec2, Vec2][] = [];
/** Middle of the crossing over the way in from Ring Road, which is a yellow box with slanted lines. */
export const HATCHED: Vec2 = [-233.7, -286.8];
export function a18Paint(): PaintLayer[] {
  const yellow = paintSheet(PAINT_YELLOW), white = paintSheet(PAINT_WHITE), warning = paintSheet(PAINT_WARNING);
  for (const [p, q] of PLATES) warning.line(p, q, 0.6);
  // Ball court: border, middle line and circle, and the key at both ends
  const [x0, z0, x1, z1] = [-433.5, -306, -419.3, -281.5], x = (x0 + x1) / 2, z = (z0 + z1) / 2, line = (p: Vec2, q: Vec2) => white.line(p, q, 0.08);
  line([x0, z0], [x1, z0]); line([x1, z0], [x1, z1]); line([x1, z1], [x0, z1]); line([x0, z1], [x0, z0]); line([x0, z], [x1, z]);
  const arc = (cx: number, cz: number, r: number, from: number, to: number) => { const n = Math.ceil((to - from) / 15), at = (i: number): Vec2 => { const a = (from + (to - from) * i / n) * Math.PI / 180; return [cx + r * Math.cos(a), cz + r * Math.sin(a)]; }; for (let i = 0; i < n; i++) line(at(i), at(i + 1)); };
  arc(x, z, 1.8, 0, 360);
  for (const [end, way] of [[z0, 1], [z1, -1]]) { line([x - 1.8, end], [x - 1.8, end + way * 5.8]); line([x + 1.8, end], [x + 1.8, end + way * 5.8]); line([x - 1.8, end + way * 5.8], [x + 1.8, end + way * 5.8]); arc(x, end + way * 5.8, 1.8, way > 0 ? 0 : 180, way > 0 ? 180 : 360); }
  // No waiting where the walk meets the turning circle, and before the loading doors
  for (let i = 0; i < 4; i++) { const p = -528.75 + i * 0.95; yellow.line([p, -286.4], [p + 0.9, -284.4], 0.12); }
  for (const [u, v] of [[-17.2, -9.27], [-13.5, -8.55]]) for (const side of [-1.2, 1.2]) { const at = (out: number) => fed(u + side * 0.981 + out * 0.193, v + side * 0.193 - out * 0.981); yellow.line(at(0.5), at(4.1), 0.12); }
  { const [u, v] = [-0.26, 0.9656], at = (along: number, over: number): Vec2 => [HATCHED[0] + u * along - v * over, HATCHED[1] + v * along + u * over];
    for (const over of [-1.5, 1.5]) yellow.line(at(-3.4, over), at(3.4, over), 0.12);
    for (let s = -3.3; s <= 2; s += 1.3) yellow.line(at(s, 1.5), at(s + 1.3, -1.5), 0.12); }
  return paintSheets(yellow, white, warning).filter(l => l.quads.length);
}
