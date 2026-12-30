import type { Vec2 } from "@wc/shared";
import { at } from "./a17Plans";
import { PAINT_WHITE, PAINT_YELLOW, paintSheet, paintSheets, type PaintLayer } from "./paintSheet";

// Paint of the university colleges (A17), in plot metres.

/** A point of each crossing with yellow bars. */
export const YELLOW_BARS: Vec2[] = [[-154.8, 31.32], [-144.26, 60.85]];

/** Crossings painted from the end of one walk straight to the end of the next: both corners of each end. */
export const ZEBRAS: { from: [Vec2, Vec2]; to: [Vec2, Vec2] }[] = [{ from: [[-257.42, 23.34], [-258.99, 25.66]], to: [[-252.25, 26.95], [-253.76, 29.19]] }];

export function a17Paint(): PaintLayer[] {
  const yellow = paintSheet(PAINT_YELLOW), white = paintSheet(PAINT_WHITE), line = (...p: Vec2[]) => p.slice(1).forEach((q, i) => white.line(p[i], q, 0.09));
  // Playing surface of United College: border, two cross lines, and the middle of both end fields
  line([-255.8, 260.2], [-249.9, 262.6], [-255, 275.1], [-260.8, 272.7], [-255.8, 260.2]); line([-257.3, 264], [-251.4, 266.4]); line([-259.2, 268.5], [-253.4, 270.9]); line([-252.9, 261.5], [-254.4, 265.2]); line([-256.3, 269.7], [-257.9, 273.8]);
  // Short bays before the landing of Sweeney Hall
  line([-258, 36.1], [-255.6, 37.6]);
  // The walk of St. Jerome's crosses the drive between its lots
  for (const { from: [a, b], to: [c, d] } of ZEBRAS) for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8, on = (p: Vec2, q: Vec2): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; yellow.line(on(a, c), on(b, d), 0.34); }
  // No waiting before the garage of Renison
  return paintSheets(yellow, white);
}
