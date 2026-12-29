import type { Vec2 } from "@wc/shared";
import { site } from "./a05Site";

// Paint on the campus paving of the Engineering quad (A14), in plot metres.

const YELLOW = 0xe0b43c, WHITE = 0xe9e6de, EDGE = 0xc9a65f, WARNING = 0xdfa43a, DRAIN = 0x2b2d30, LAWN = 0x8fae62;
/** A green square and a rainbow walk in the quad south of the library. The rainbow runs from its chevron to its foot. */
const PAD: Vec2[] = [[54.7, 238.3], [65.7, 238.3], [65.7, 248.7], [54.7, 248.7]], RAINBOW: [Vec2, Vec2] = [[81.05, 237.6], [75.5, 255.3]];
const STRIPES = [0xc8372f, 0xe08a2e, 0xe8cf3e, 0x3f9a4c, 0x2f5fae, 0x6d3f94], CHEVRON = [0xe6c23c, 0xf0ece4, 0xe7a9bd, 0x86c5de, 0x7a5334, 0x2b2a2c];
/** Yellow lines and rings painted on the library plaza: each run ends in a ring. */
const PLAZA_LINES: Vec2[][] = [
  ...[0, 1.1, 2.2].map((d): Vec2[] => [[32.2, 246 + d], [34.5, 243.4 + d], [39.5, 243.4 + d], [42.3, 241 + d]]),
  [[58.9, 222.3], [58.9, 224.8], [56.9, 226.8]], [[60.4, 222.3], [60.4, 225.7], [58.8, 227.3], [58.8, 229.4]], [[61.9, 222.3], [61.9, 225.9], [59.9, 227.9], [59.9, 229.4]], [[63.3, 222.3], [63.3, 226.1], [61.2, 228.2], [61.2, 229.4]],
  [[64.8, 222.3], [64.8, 226.4], [62.8, 228.4], [62.8, 229.4]], [[65.8, 223], [65.8, 228.3], [64, 230], [64, 243.4]], [[55.8, 229.9], [56.8, 230.9], [56.8, 232.7], [55.7, 233.8], [55.7, 235.5]], [[57.6, 230.8], [58.9, 232.2], [58.9, 246.6]],
  [[62.7, 230.8], [62.7, 246.5], [61.2, 248], [61.2, 252.1]], [[67.7, 230.9], [65.3, 233.2], [65.3, 241.4]], [[57.2, 239.1], [57.2, 249.7], [54, 252.8], [54, 256.4]], [[60.2, 245.9], [60.2, 248.6], [56.1, 252.7], [56.1, 255]],
  [[64, 247.7], [64, 251], [66.7, 253.6], [66.7, 257.3]], [[59.5, 257.1], [59.5, 259.3], [55.7, 263.2], [55.7, 268.8]], [[57.8, 257.5], [57.8, 258.7], [53.7, 262.8], [53.7, 267.2]], [[54.4, 257.4], [50.8, 261], [50.8, 266.5], [48.6, 268.7]], [[62.7, 259.5], [62.7, 263.7], [64.9, 265.9], [64.9, 267.4]],
];
const PLAZA_RINGS: Vec2[] = [59.7, 61.3, 62.8, 64.1].flatMap(x => [221.3, 223.7].map((z): Vec2 => [x, z]));

/** Edge of the lane between EIT and Engineering 3. */
const LANE_EDGE: Vec2[] = [[198.85, -10], [199.1, 0], [199.45, 22], [199.4, 30], [199.2, 40], [198.95, 50], [198.55, 59.6]];
/** No parking in the corner of the lay-by of Engineering 3. */
const KEEP_CLEAR: [Vec2, Vec2][] = [[[305.7, 36.4], [309.7, 36]], [[309.7, 36], [310.6, 37.8]], [[310.6, 37.8], [306.5, 37.8]], [[306.5, 37.8], [305.7, 36.4]], [[306.7, 36.3], [307.6, 37.8]], [[307.7, 36.2], [308.6, 37.8]], [[308.7, 36.1], [309.6, 37.8]]];
/** The crossing over that lay-by: middle of its first and last bar, and the number of bars. */
const LAYBY_CROSSING: [Vec2, Vec2, number] = [[316.78, 35.07], [321.7, 49.3], 18];
/** Raised warning plates at both ends of the crossings: middle, direction and size. */
export const PLATES: [Vec2, Vec2, number, number][] = [
  [[315.9, 33.95], [0.97, -0.25], 1.9, 0.6], [[316.35, 31.9], [0.3, 0.95], 1.8, 0.55], [[322, 50.4], [0.97, -0.25], 1.9, 0.6], [[325.1, 30.3], [0.25, 0.97], 1.8, 0.55],
  [[378.2, 178.5], [0.38, 0.92], 1.8, 0.6], [[386.8, 174.95], [0.38, 0.92], 1.8, 0.6], [[382.75, 229.5], [-0.13, 0.99], 1.8, 0.6], [[392.6, 230.8], [-0.13, 0.99], 1.8, 0.6], [[297.3, -17.2], [0.93, 0.37], 1.5, 0.55], [[299.6, -15.6], [0.8, 0.6], 1.5, 0.55], [[294.8, -28.7], [0.55, -0.83], 1.5, 0.55], [[296.3, -31.6], [0.42, -0.91], 1.5, 0.55], [[307.7, -32.8], [0.25, 0.97], 1.6, 0.6], [[312.2, -17.4], [0.25, 0.97], 1.6, 0.6],
];
const DRAINS: Vec2[] = [[202.3, -5.9], [199.9, 46.4], [204, 43.8], [311.9, 35.5]];

/** Teeth before a crossing: the first and last of four, and the way they point. */
const TEETH: [Vec2, Vec2, Vec2][] = [[[315.2, 24.2], [317, 23.7], [-0.27, -0.96]], [[324.1, 38], [326, 37.4], [0.27, 0.96]], [[375.6, 171.9], [377.9, 170.8], [-0.42, -0.91]], [[386.4, 184.6], [388.7, 183.6], [0.42, 0.91]]];
/** Lines to stop at. */
const STOPS: [Vec2, Vec2][] = [[[200.1, -9.4], [203.1, -9.4]], [[294.4, -25.8], [295.2, -22.4]], [[305.8, -14.1], [310.9, -15.4]], [[298.4, -33.8], [301.4, -34.5]]];
/** Middle of the drive north of Engineering 3. */
const DRIVE_LINE: Vec2[] = [[215, -21.7], [261, -21.9], [294, -21.7]];

/** The painted shapes by colour, as quads in east and north, with their height over the paving where it is not the usual one. */
export function a14Paint(): { quads: Vec2[][]; color: number; lift?: number }[] {
  const sheet = (color: number) => {
    const quads: Vec2[][] = [], quad = (...p: Vec2[]) => {
      const [a, b, c, d] = p.map(q => site(...q)), up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
      quads.push(up ? [a, b, c, d] : [d, c, b, a]);
    };
    /** A bar round a middle, long along `u`. */
    const bar = ([x, z]: Vec2, [u, v]: Vec2, long: number, wide: number) => { const l = Math.hypot(u, v), a = u / l * long / 2, c = v / l * long / 2, p = -v / l * wide / 2, q = u / l * wide / 2; quad([x - a - p, z - c - q], [x + a - p, z + c - q], [x + a + p, z + c + q], [x - a + p, z - c + q]); };
    const line = (p: Vec2, q: Vec2, wide: number) => bar([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], [q[0] - p[0], q[1] - p[1]], Math.hypot(q[0] - p[0], q[1] - p[1]) + wide * 0.4, wide);
    return { quads, color, quad, bar, line };
  };
  const yellow = sheet(YELLOW), white = sheet(WHITE), edge = sheet(EDGE), warning = sheet(WARNING), drain = sheet(DRAIN), quad = yellow.quad;
  const hoop = ([x, z]: Vec2) => {
    const at = (i: number, r: number): Vec2 => [x + r * Math.cos(i * Math.PI / 6), z + r * Math.sin(i * Math.PI / 6)];
    for (let i = 0; i < 12; i++) quad(at(i, 0.14), at(i, 0.28), at(i + 1, 0.28), at(i + 1, 0.14));
  };
  for (const run of PLAZA_LINES) {
    run.slice(1).forEach((q, i) => {
      const p = run[i], len = Math.hypot(q[0] - p[0], q[1] - p[1]), u: Vec2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
      const from = i ? -0.04 : 0.27, to = i === run.length - 2 ? len - 0.27 : len, at = (s: number, w: number): Vec2 => [p[0] + u[0] * s - u[1] * w, p[1] + u[1] * s + u[0] * w];
      quad(at(from, -0.05), at(to, -0.05), at(to, 0.05), at(from, 0.05));
    });
    hoop(run[0]); hoop(run[run.length - 1]);
  }
  PLAZA_RINGS.forEach(hoop);
  LANE_EDGE.slice(1).forEach((q, i) => edge.line(LANE_EDGE[i], q, 0.28));
  for (const [p, q] of KEEP_CLEAR) yellow.line(p, q, 0.09);
  for (const [p, q] of STOPS) white.line(p, q, 0.3);
  DRIVE_LINE.slice(1).forEach((q, i) => yellow.line(DRIVE_LINE[i], q, 0.1));
  for (const [p, q, [u, v]] of TEETH) for (let i = 0; i < 4; i++) { const x = p[0] + (q[0] - p[0]) * i / 3, z = p[1] + (q[1] - p[1]) * i / 3; white.quad([x - v * 0.27 - u * 0.4, z + u * 0.27 - v * 0.4], [x + v * 0.27 - u * 0.4, z - u * 0.27 - v * 0.4], [x + v * 0.02 + u * 0.4, z - u * 0.02 + v * 0.4], [x - v * 0.02 + u * 0.4, z + u * 0.02 + v * 0.4]); }
  { const [[x0, z0], [x1, z1], count] = LAYBY_CROSSING; for (let i = 0; i < count; i++) { const t = i / (count - 1); white.bar([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t], [0.965, -0.262], 2.4, 0.42); } }
  for (const [at, along, long, wide] of PLATES) warning.bar(at, along, long, wide);
  for (const at of DRAINS) drain.bar(at, [1, 0], 0.6, 0.28);
  const pad = sheet(LAWN), rainbow: ReturnType<typeof sheet>[] = [];
  for (let i = 0; i < 4; i++) { const [a, b, c, d] = PAD, at = (p: Vec2, q: Vec2, t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; pad.quad(at(a, d, i / 4), at(b, c, i / 4), at(b, c, (i + 1) / 4), at(a, d, (i + 1) / 4)); }
  {
    // The chevron points down the walk, so every stripe starts at its slanted edge
    const [[x0, z0], [x1, z1]] = RAINBOW, len = Math.hypot(x1 - x0, z1 - z0), u: Vec2 = [(x1 - x0) / len, (z1 - z0) / len], half = 1, at = (s: number, w: number): Vec2 => [x0 + u[0] * s + u[1] * w, z0 + u[1] * s - u[0] * w];
    const tip = (w: number, s: number) => s + (1 - Math.abs(w) / half) * 1.1;
    CHEVRON.forEach((color, i) => { const s = sheet(color), [from, to] = [i ? 0.35 + i * 0.22 : 0, 0.35 + (i + 1) * 0.22]; for (const [a, b] of [[-half, 0], [0, half]]) s.quad(at(i ? tip(a, from) : 0, a), at(tip(a, to), a), at(tip(b, to), b), at(i ? tip(b, from) : 0, b)); rainbow.push(s); });
    STRIPES.forEach((color, i) => {
      const s = sheet(color), a = half - i * half / 3, b = a - half / 3, n = 6, start = (w: number) => tip(w, 0.35 + CHEVRON.length * 0.22), on = (w: number, t: number) => start(w) + (len - start(w)) * t;
      for (let k = 0; k < n; k++) s.quad(at(on(a, k / n), a), at(on(a, (k + 1) / n), a), at(on(b, (k + 1) / n), b), at(on(b, k / n), b)); rainbow.push(s);
    });
  }
  return [...[yellow, white, edge, warning, drain, ...rainbow].map(({ quads, color }) => ({ quads, color })), { quads: pad.quads, color: pad.color, lift: 0.006 }];
}
