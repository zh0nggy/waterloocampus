import type { Vec2 } from "@wc/shared";
import { site } from "./a05Site";
import { LAYBYS } from "./a13Site";

// Paint on the roads and drives of the arts, environment and south campus
// quarter (A13), in plot metres.

const YELLOW = 0xe0b43c, WHITE = 0xe9e6de, WARNING = 0xdfa43a;
/** Lines to stop at. */
const STOPS: [Vec2, Vec2][] = [[[112.9, 398], [116.2, 398]], [[13.7, 505.6], [16, 503.4]]];
/** Three bays in the yard of Hagey Hall. */
const BAYS: [Vec2, Vec2][] = [[[57.3, 387.9], [64.8, 387.9]], ...[57.3, 59.8, 62.3, 64.8].map((x): [Vec2, Vec2] => [[x, 387.9], [x, 392.7]])];
/** Middle of the drive to the bays beside Tatham Centre. */
const DRIVE_LINE: Vec2[] = [[116.4, 356.6], [116.4, 376], [116.5, 397]];
/** Bars before the ways over Ring Road: the first and last of three, the way each bar runs. */
const TEETH: [Vec2, Vec2, Vec2][] = [[[-117.6, 266.6], [-114, 268.1], [0.93, 0.37]], [[-119.8, 285.1], [-116.4, 286.4], [0.93, 0.37]]];
/** Raised warning plates at the ends of the crossings: middle, direction, length and width. */
const PLATES: [Vec2, Vec2, number, number][] = [
  [[-119.9, 268], [0.36, -0.93], 1.9, 0.6], [[-109.2, 271.6], [0.36, -0.93], 1.9, 0.6], [[-124.4, 279.8], [0.36, -0.93], 1.9, 0.6], [[-113.6, 284.4], [0.36, -0.93], 1.9, 0.6],
  [[111.9, 353.7], [0, 1], 1.8, 0.6], [[120.6, 353.7], [0, 1], 1.8, 0.6],
];

/** The painted shapes by colour, as quads in east and north. */
export function a13Paint(): { quads: Vec2[][]; color: number; lift?: number }[] {
  const sheet = (color: number) => {
    const quads: Vec2[][] = [];
    const line = (p: Vec2, q: Vec2, wide: number) => {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(len / 3)), u: Vec2 = [(q[1] - p[1]) / len * wide / 2, -(q[0] - p[0]) / len * wide / 2];
      for (let i = 0; i < n; i++) {
        const at = (t: number, s: number): Vec2 => site(p[0] + (q[0] - p[0]) * t + u[0] * s, p[1] + (q[1] - p[1]) * t + u[1] * s), [a, b, c, d] = [at(i / n, -1), at((i + 1) / n, -1), at((i + 1) / n, 1), at(i / n, 1)];
        quads.push((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 ? [a, b, c, d] : [d, c, b, a]);
      }
    };
    return { quads, color, line };
  };
  const yellow = sheet(YELLOW), white = sheet(WHITE), warning = sheet(WARNING);
  for (const [p, q] of STOPS) white.line(p, q, 0.35);
  for (const [p, q] of BAYS) white.line(p, q, 0.1);
  DRIVE_LINE.slice(1).forEach((q, i) => yellow.line(DRIVE_LINE[i], q, 0.12));
  for (const [p, q, [u, v]] of TEETH) for (let i = 0; i < 3; i++) { const x = p[0] + (q[0] - p[0]) * i / 2, z = p[1] + (q[1] - p[1]) * i / 2; white.line([x - u * 0.65, z - v * 0.65], [x + u * 0.65, z + v * 0.65], 0.45); }
  for (const [[x, z], [u, v], long, wide] of PLATES) warning.line([x - u * long / 2, z - v * long / 2], [x + u * long / 2, z + v * long / 2], wide);
  // Lay-bys: a line along the lane and slanted bars from it to the kerb
  for (const { kerb, line } of LAYBYS) {
    const over = ([x, z]: Vec2, [u, v]: Vec2): number | undefined => {
      let best: number | undefined;
      for (let i = 1; i < kerb.length; i++) {
        const [a, b] = [kerb[i - 1], kerb[i]], s = b[0] - a[0], t = b[1] - a[1], det = u * t - v * s; if (Math.abs(det) < 1e-6) continue;
        const d = ((a[0] - x) * t - (a[1] - z) * s) / det, k = ((a[0] - x) * v - (a[1] - z) * u) / det;
        if (d > 0.3 && k >= 0 && k <= 1 && (best === undefined || d < best)) best = d;
      }
      return best;
    };
    for (const [p, q] of line) {
      yellow.line(p, q, 0.12);
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]), along: Vec2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
      // The kerb is on the left of every line, and the bars lean a little along the road
      const way: Vec2 = [along[1] * 0.95 + along[0] * 0.3, -along[0] * 0.95 + along[1] * 0.3];
      for (let s = 0.6; s < len; s += 2.6) { const from: Vec2 = [p[0] + along[0] * s, p[1] + along[1] * s], d = over(from, way); if (d && d > 0.9 && d < 5) yellow.line(from, [from[0] + way[0] * (d - 0.25), from[1] + way[1] * (d - 0.25)], 0.12); }
    }
  }
  return [yellow, white, warning].map(({ quads, color }) => ({ quads, color }));
}
