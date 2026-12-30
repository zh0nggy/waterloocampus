import type { Vec2 } from "@wc/shared";
import type { College } from "./a17Plans";

// The outside doors of the colleges and of Health Services (A17), in the axes
// of each college. The builders draw a door on the wall behind every place, and
// the ground plan brings the paving to it.

export interface Door {
  b: string; c: College; at: Vec2; /** Way out of the door. */ out: Vec2;
  /** Level above the datum of the college. Without one the door stands on the ground as it lies. */ y?: number;
  width: number; /** Reached by a stair, a ramp, a bridge or a built terrace, so the ground outside keeps its own level. */ steps?: true;
}
const N: Vec2 = [0, -1], E: Vec2 = [1, 0], S: Vec2 = [0, 1], W: Vec2 = [-1, 0];
/** Way out of a wall from its left to its right end, as seen from outside. */
const way = (p: Vec2, q: Vec2): Vec2 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [-(q[1] - p[1]) / l, (q[0] - p[0]) / l]; };
const [UNITED, GREEN, GRAD, SWEENEY, RYAN, DAME, SJ2, HALLS, RENISON, GREBEL, HOUSE, FLATS, HEALTH] = ["w43250608", "w423464593", "w102691857", "w43250612", "w43250618", "w43250623", "w382758901", "w440380006", "w1246717243", "w43250610", "w144575020", "w130345096", "w43250611"];
export const DOORS: Door[] = [
  // United College
  { b: UNITED, c: "utd", at: [9.4, -0.2], out: N, y: 5.91, width: 2.1 }, { b: UNITED, c: "utd", at: [10.75, 72.4], out: S, y: 5.9, width: 2.1 }, { b: UNITED, c: "utd", at: [18.6, 41.8], out: S, y: 5.91, width: 2.4 },
  { b: UNITED, c: "utd", at: [37.25, 41.8], out: S, y: 3.89, width: 2.8, steps: true }, { b: UNITED, c: "utd", at: [47.75, 2.39], out: way([46.4, 5.9], [49.7, -2.7]), y: 2.01, width: 2.4 },
  { b: UNITED, c: "utd", at: [49.6, 19.5], out: N, y: 2.0, width: 1.8 }, { b: GREEN, c: "utd", at: [87.45, 32.1], out: way([82.1, 41.7], [88.5, 30.3]), y: -1.75, width: 1.2 },
  { b: GRAD, c: "utd", at: [48.35, -14.3], out: way([51.5, -22.4], [45.2, -6.2]), y: 3.5, width: 2, steps: true }, { b: GRAD, c: "utd", at: [100.3, 14.83], out: way([45.2, -6.2], [103.1, 15.9]), width: 1.8 },
  { b: UNITED, c: "utd", at: [46.2, 41.8], out: S, width: 1.2 }, { b: UNITED, c: "utd", at: [14.6, 30.6], out: N, y: 5.91, width: 1.4 }, { b: UNITED, c: "utd", at: [61, 36.2], out: E, width: 1.2 },
  // St. Jerome's
  { b: HALLS, c: "stj", at: [-22.4, 33.3], out: E, y: -0.47, width: 2.2 }, { b: HALLS, c: "stj", at: [41.9, 85.5], out: E, y: -0.47, width: 1.2, steps: true }, { b: HALLS, c: "stj", at: [6.6, 50], out: E, y: -0.47, width: 2 },
  { b: SWEENEY, c: "stj", at: [0.9, 7.5], out: W, y: -1.07, width: 2.4 }, { b: SWEENEY, c: "stj", at: [58.6, 44.5], out: E, y: -1.07, width: 2.4, steps: true }, { b: SWEENEY, c: "stj", at: [71.4, 14.1], out: S, y: -2.03, width: 2 },
  { b: SWEENEY, c: "stj", at: [75.4, -0.4], out: E, y: -2.03, width: 2 }, { b: SWEENEY, c: "stj", at: [82.1, 50.9], out: S, y: -2.03, width: 2 }, { b: SWEENEY, c: "stj", at: [101.35, 14.25], out: way([99.4, 16.2], [103.3, 12.3]), width: 1.2 },
  { b: SJ2, c: "stj", at: [69, -34.9], out: N, y: -2.03, width: 2.4 }, { b: RYAN, c: "stj", at: [82.6, 76.1], out: E, y: -3.28, width: 2.2 }, { b: RYAN, c: "stj", at: [83, 94.2], out: N, y: -3.28, width: 2.2 }, { b: DAME, c: "stj", at: [111.4, 76.6], out: W, y: -3.28, width: 2 },
  { b: RYAN, c: "stj", at: [56.6, 90.2], out: W, width: 1.2 }, { b: SWEENEY, c: "stj", at: [65.3, -1.9], out: W, width: 1.2 },
  // Renison
  { b: RENISON, c: "ren", at: [47.6, 23.2], out: E, y: 1.65, width: 2.2 }, { b: RENISON, c: "ren", at: [47.6, 30], out: E, y: 3.05, width: 1.8, steps: true }, { b: RENISON, c: "ren", at: [32.4, 49], out: W, y: 1.19, width: 1.8 }, { b: RENISON, c: "ren", at: [50.7, 35.6], out: E, y: 1.36, width: 2 },
  { b: RENISON, c: "ren", at: [55.2, 74], out: E, y: 3.05, width: 2.2 }, { b: RENISON, c: "ren", at: [45, 100.8], out: way([44.2, 101.6], [45.9, 99.9]), y: 5.62, width: 1.4, steps: true }, { b: RENISON, c: "ren", at: [73.1, 82.3], out: N, y: 2.67, width: 2 }, { b: RENISON, c: "ren", at: [57.6, 95.2], out: S, y: 2.67, width: 2, steps: true },
  { b: RENISON, c: "ren", at: [87.8, 121.3], out: S, y: 5.76, width: 1.8 }, { b: RENISON, c: "ren", at: [120.7, 87.7], out: E, y: 2.67, width: 2, steps: true },
  { b: RENISON, c: "ren", at: [-1, 20.9], out: S, y: 1.1, width: 1.4 }, { b: RENISON, c: "ren", at: [-10.1, 28.6], out: N, y: 1, width: 1.4 }, { b: RENISON, c: "ren", at: [-3.7, 31.6], out: E, y: 1.02, width: 1.6 }, { b: RENISON, c: "ren", at: [3.1, 54.2], out: N, y: 1.1, width: 1.9 },
  { b: RENISON, c: "ren", at: [106.2, 84.3], out: N, width: 1.4 },
  // Conrad Grebel
  { b: GREBEL, c: "cgr", at: [0.1, 13.2], out: W, y: 3.7, width: 1.6 }, { b: GREBEL, c: "cgr", at: [0.1, 28.4], out: W, y: 3.7, width: 1.6 }, { b: GREBEL, c: "cgr", at: [7.3, 0.1], out: N, y: 3.6, width: 1.8 },
  { b: GREBEL, c: "cgr", at: [19.2, 63.7], out: E, y: 0.28, width: 2, steps: true }, { b: GREBEL, c: "cgr", at: [19.2, 49.8], out: E, y: 0.28, width: 2, steps: true }, { b: GREBEL, c: "cgr", at: [16.8, 70.2], out: E, y: -3.02, width: 2 }, { b: GREBEL, c: "cgr", at: [-3.1, 110.03], out: way([-5, 109.7], [2.2, 110.9]), y: 0.28, width: 2.6 },
  { b: GREBEL, c: "cgr", at: [17.1, 122.9], out: way([4.9, 110.8], [27, 132.7]), y: -3.6, width: 1.8 }, { b: GREBEL, c: "cgr", at: [-2.4, 74.8], out: S, y: 0.28, width: 1.2 },
  { b: HOUSE, c: "cgr", at: [16.9, 22.8], out: N, y: 3.7, width: 1.8 }, { b: FLATS, c: "cgr", at: [37.4, 14.55], out: way([38.4, 12.8], [36.4, 16.3]), y: 2.55, width: 1.4 }, { b: FLATS, c: "cgr", at: [60.95, 26.5], out: way([59.8, 28.7], [62.1, 24.3]), y: -2, width: 1.2 },
  // Health Services
  { b: HEALTH, c: "hs", at: [5.61, -7.73], out: way([2.9, -3], [8.5, -12.6]), y: 0.07, width: 2 }, { b: HEALTH, c: "hs", at: [-8.41, -15.74], out: way([-7.2, -17.8], [-11.2, -11]), y: 0.07, width: 2 },
  { b: HEALTH, c: "hs", at: [-23.2, 16.7], out: S, y: 0.05, width: 1.1 }, { b: HEALTH, c: "hs", at: [22.8, 16.7], out: S, y: 0.05, width: 1.1 }, { b: HEALTH, c: "hs", at: [-31.9, 5.3], out: W, y: 0.05, width: 1.1 },
  { b: HEALTH, c: "hs", at: [-20.8, -1.7], out: N, y: 0.05, width: 1.2 }, { b: HEALTH, c: "hs", at: [-25.1, -1.7], out: N, y: 0.05, width: 1.2 }, { b: HEALTH, c: "hs", at: [-15.4, -35.9], out: way([-11.2, -43.6], [-15.9, -35]), y: 0.05, width: 1.1 },
  { b: HEALTH, c: "hs", at: [-15, -34.3], out: way([-15.9, -35], [-12.7, -32.6]), y: 0.05, width: 1.1 },
  { b: HEALTH, c: "hs", at: [25.8, -10.2], out: way([25.2, -9.2], [31.1, -19.3]), y: 0.05, width: 1.1 }, { b: HEALTH, c: "hs", at: [22.6, -7.9], out: way([21.3, -5.7], [23.6, -9.6]), y: 0.05, width: 1 },
  { b: HEALTH, c: "hs", at: [30.9, 3.9], out: E, y: 0.05, width: 1.1 },
];
