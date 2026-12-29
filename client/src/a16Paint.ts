import type { Vec2 } from "@wc/shared";
import { site } from "./a05Site";

// Paint on Ring Road and the ways off it between Columbia Street and Davis
// Centre (A16), in plot metres.

const YELLOW = 0xe0b43c, WHITE = 0xe9e6de, WARNING = 0xdfa43a;
const RAINBOW = [0xc8372f, 0xe08a2e, 0xe8cf3e, 0x3f9a4c, 0x2f5fae, 0x6d3f94];

/** Lines to stop at. */
const STOPS: [Vec2, Vec2][] = [
  [[-90, -385.3], [-86.2, -385.3]], [[-85.6, -366], [-81.8, -366]], [[95.4, -385.6], [98.4, -385.6]], [[90.3, -365.2], [92.8, -365.2]], [[203.4, -385.2], [207, -385.2]], [[198.6, -361.4], [202.2, -361.4]],
  [[-12.9, -374.7], [-12.9, -370.9]], [[42.2, -378.4], [42.2, -374.6]], [[1.2, -387.6], [11.3, -387.6]], [[18.5, -438.7], [28.7, -438.7]],
  [[272.1, -190.4], [276.9, -190.4]], [[279.8, -168.4], [283.9, -168.4]], [[265.3, -179.2], [265.3, -176.4]], [[272.6, -254], [272.6, -249.4]], [[272.8, -309], [272.8, -304.6]],
];
/** The two edges of the bus lane beside Davis Centre: z, kerb, lane line. */
const LANE: [z: number, kerb: number, line: number][] = [[-158.8, 273.4, 277.1], [-150.95, 274.15, 277.7], [-140.32, 275.28, 278.8], [-130.12, 276.35, 279.9], [-119.18, 277.77, 281.3], [-109.47, 279.32, 282.8], [-99.27, 281.09, 284.6], [-86.41, 283.32, 286.8], [-73.44, 285.69, 289.2], [-59.42, 288.7, 292.2], [-49.31, 291.05, 294.4], [-45.5, 292, 295.2]];
const across = (z: number): [number, number] => { const i = Math.max(1, LANE.findIndex(r => r[0] >= z)), [a, b] = [LANE[i - 1], LANE[i]], t = (z - a[0]) / (b[0] - a[0]); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
/** The way across Ring Road to the trail: middle of both ends. */
const TABLE: [Vec2, Vec2] = [[247.5, -354.7], [252, -360.5]];

/** Warning plates, each as a line of 0.6 m width. */
export const PLATES: [Vec2, Vec2][] = [[[267, -184.9], [268.7, -185.1]], [[268, -174.6], [269.7, -174.1]], [[-12, -380.3], [-9.9, -380.3]], [[-12.85, -368.7], [-11.25, -366.9]]];
/** The painted shapes by colour, as quads in east and north. */
export function a16Paint(): { quads: Vec2[][]; color: number; lift?: number }[] {
  const sheet = (color: number) => {
    const quads: Vec2[][] = [], quad = (...p: Vec2[]) => {
      const [a, b, c, d] = p.map(q => site(...q)), up = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0;
      quads.push(up ? [a, b, c, d] : [d, c, b, a]);
    };
    const line = (p: Vec2, q: Vec2, wide: number) => {
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(len / 3)), u: Vec2 = [(q[1] - p[1]) / len * wide / 2, -(q[0] - p[0]) / len * wide / 2];
      for (let i = 0; i < n; i++) { const at = (t: number, s: number): Vec2 => [p[0] + (q[0] - p[0]) * t + u[0] * s, p[1] + (q[1] - p[1]) * t + u[1] * s]; quad(at(i / n, -1), at((i + 1) / n, -1), at((i + 1) / n, 1), at(i / n, 1)); }
    };
    return { quads, color, quad, line };
  };
  const yellow = sheet(YELLOW), white = sheet(WHITE), warning = sheet(WARNING), blue = sheet(0x2f66b0), rainbow = RAINBOW.map(sheet);
  for (const [p, q] of STOPS) white.line(p, q, 0.35);

  // Bays beside Davis Centre, two of them accessible, then the lane kept for buses
  LANE.slice(1).forEach(([z, , x], i) => yellow.line([LANE[i][2], LANE[i][0]], [x, z], 0.12));
  for (let i = 0; i <= 7; i++) { const z = -158.8 + i * 6.35, [a, b] = across(z); yellow.line([a + 0.25, z], [b, z], 0.12); }
  for (let z = -109.5; z < -48; z += 4.4) { const [a] = across(z), [, b] = across(z + 3.4); yellow.line([a + 0.35, z], [b - 0.1, z + 3.4], 0.14); }
  // Lay-by of the buses on the north side
  yellow.line([-9, -370.6], [60, -370.4], 0.12);
  for (let x = -7.4; x < 54; x += 4.2) yellow.line([x, -370.4], [x + 3, -367.2], 0.14);

  // The way across to the trail lies on a low table with a border, a ladder and teeth on both sides
  {
    const [[x0, z0], [x1, z1]] = TABLE, len = Math.hypot(x1 - x0, z1 - z0), u: Vec2 = [(x1 - x0) / len, (z1 - z0) / len], at = (s: number, w: number): Vec2 => [x0 + u[0] * s - u[1] * w, z0 + u[1] * s + u[0] * w];
    for (const w of [-1.75, 1.75]) white.line(at(0, w), at(len, w), 0.2);
    for (let s = 0.45; s < len - 0.2; s += 0.9) white.line(at(s, -1.4), at(s, 1.4), 0.4);
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) { const s = (side > 0 ? 0.6 : len / 2 + 0.6) + i * 0.85, w = side * 3.6, tip = side * 2.8; white.quad(at(s - 0.27, w), at(s + 0.27, w), at(s + 0.02, tip), at(s - 0.02, tip)); }
    for (const s of [-0.6, len + 0.6]) warning.line(at(s, -1.5), at(s, 1.5), 0.6);
  }
  // Rainbow in front of the health buildings
  RAINBOW.forEach((_, i) => { const x = -12.05 + i * 0.18; rainbow[i].line([x, -378.7], [x, -370.2], 0.18); });
  for (const x of [-12.3, -10.9]) white.line([x, -378.7], [x, -370.2], 0.2);
  // The gate: lanes, their arrows and the hatching where the planted median narrows
  const dashes = (x: number, from: number, to: number) => { for (let z = from; z < to - 1; z += 6) white.line([x, z], [x, z + 3], 0.12); };
  dashes(4.4, -424, -400); white.line([4.4, -400], [4.4, -388], 0.12); dashes(21.7, -438, -412); dashes(25.4, -438, -412);
  white.line([8.3, -417], [8.3, -388], 0.12);
  for (let z = -415; z < -389; z += 2.4) white.line([8.4, z], [11.4, z + 1.8], 0.14);
  // Turning circle in the yard of the stores, and the middle line of the way into the western lot
  for (let i = 0; i < 48; i++) { const p = (k: number): Vec2 => [201 + 14 * Math.cos(k * Math.PI / 24), -236 + 14 * Math.sin(k * Math.PI / 24)]; white.line(p(i), p(i + 1), 0.12); }
  yellow.line([-85.9, -385.6], [-85.9, -397.8], 0.12);
  /** An arrow on a lane: way is 1 to the south, and turn is towards the east (1), the west (-1) or neither. */
  const arrow = (x: number, z: number, way: 1 | -1, turn: 1 | 0 | -1) => {
    white.line([x, z - way * 1.3], [x, z + way * (turn ? 0.5 : 0.7)], 0.16);
    if (!turn) { white.quad([x - 0.4, z + way * 0.6], [x + 0.4, z + way * 0.6], [x + 0.03, z + way * 1.6], [x - 0.03, z + way * 1.6]); return; }
    white.line([x, z + way * 0.45], [x + turn * 0.6, z + way * 0.45], 0.16);
    white.quad([x + turn * 0.6, z + way * 0.45 - 0.4], [x + turn * 0.6, z + way * 0.45 + 0.4], [x + turn * 1.4, z + way * 0.45 + 0.03], [x + turn * 1.4, z + way * 0.45 - 0.03]);
  };
  for (const z of [-412.5, -395]) { arrow(2.4, z, 1, -1); arrow(6.4, z, 1, 1); }
  for (const z of [-433.5, -413]) { arrow(19.9, z, -1, -1); arrow(23.5, z, -1, 0); arrow(27.1, z, -1, 1); }
  // Accessible bays beside Davis Centre
  for (const z of [-123.9, -117.5]) { const [a, b] = across(z), x = (a + b) / 2; blue.line([x - 0.7, z], [x + 0.7, z], 1.4); }
  // Plates on the sidewalk at both ends of a crossing, in line with it and clear of the kerb
  for (const [p, q] of PLATES) warning.line(p, q, 0.6);
  return [yellow, white, warning, blue, ...rainbow].map(({ quads, color }) => ({ quads, color }));
}
