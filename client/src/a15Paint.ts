import type { Vec2 } from "@wc/shared";
import { site } from "./a05Site";
import { hall } from "./a15Plans";

// Paint on Ring Road and on the lanes between the Physical Activities Complex
// and Needles Hall (A15), in plot metres.

const YELLOW = 0xe0b43c, WHITE = 0xe9e6de, BAND = 0x9f8c77, SETT = 0xa58a7c;
/** East kerb of Ring Road beside the bus bay of Needles Hall, from north to south as [z, x]. */
const BAY_KERB: Vec2[] = [[126.66, -64.14], [129.91, -63.74], [134.39, -64.04], [139.23, -65.03], [143.02, -66.02], [147.13, -67.14], [151.92, -68.65], [159.92, -71.16], [164.39, -72.79], [167.86, -74.53], [171.44, -76.28]];
/** West kerb beside the parallel bays along the creek. */
const CREEK_KERB: Vec2[] = [[117.11, -72.13], [120.62, -73.63], [124.02, -75.06], [126.66, -75.55], [129.91, -76.05], [134.39, -76.83], [139.23, -77.99], [143.02, -79.02], [147.13, -80.31], [151.92, -81.74], [159.92, -84.18], [164.39, -85.56], [167.86, -86.31], [171.44, -86.55]];
const across = (line: Vec2[], z: number): number => { const i = Math.max(1, line.findIndex(([v]) => v >= z)), [a, x] = line[i - 1], [c, u] = line[i]; return x + (u - x) * (z - a) / (c - a); };
/** Lines to stop at. */
const STOPS: [Vec2, Vec2][] = [[[-62.47, 42.21], [-58.19, 42.88]], [[-61.62, 69.49], [-57.66, 70.03]], [[-49.49, 48.84], [-49.99, 52.64]], [[-201, -181.6], [-198, -178.1]]];

/** The painted shapes by colour, as quads in east and north. */
export function a15Paint(): { quads: Vec2[][]; color: number; lift?: number }[] {
  const sheet = (color: number) => {
    const quads: Vec2[][] = [];
    const quad = (corners: Vec2[]) => { const r = corners.map(c => site(...c)), up = (r[1][0] - r[0][0]) * (r[2][1] - r[0][1]) - (r[1][1] - r[0][1]) * (r[2][0] - r[0][0]) > 0; quads.push(up ? r : r.reverse()); };
    const line = (p: Vec2, q: Vec2, wide: number) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d: Vec2 = [-(q[1] - p[1]) / l * wide / 2, (q[0] - p[0]) / l * wide / 2]; quad([[p[0] + d[0], p[1] + d[1]], [q[0] + d[0], q[1] + d[1]], [q[0] - d[0], q[1] - d[1]], [p[0] - d[0], p[1] - d[1]]]); };
    return { quads, color, line, quad };
  };
  const yellow = sheet(YELLOW), white = sheet(WHITE);
  for (const [p, q] of STOPS) white.line(p, q, 0.32);
  // Edge line and strokes where the road bends in front of the Quantum-Nano Centre, and strokes along the passenger bay
  const edge: Vec2[] = [[-72.13, -39.44], [-69.12, -35.61], [-66.51, -31.81], [-63.81, -27.27], [-60.95, -21.52], [-58.33, -14.32]]; edge.slice(1).forEach((c, j) => { const a = edge[j], n = j < 3 ? 2 : 3; yellow.line(a, c, 0.1); for (let i = 0; i < n; i++) { const t = (i + 0.11) / n, q: Vec2 = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; yellow.line([q[0] - 0.11, q[1]], [q[0] - 1.88, q[1] - 0.32], 0.08); } });
  const kerb: Vec2[] = [[16.74, -48.29], [20.89, -48.81], [36.04, -50.58], [38.14, -51.17]]; for (let i = 0; i < 13; i++) { const z = 16.76 + i * 1.7, x = across(kerb, z); yellow.line([x - 0.45, z], [x - 2.63, z - 1], 0.08); }
  // Bus bay of Needles Hall
  const bus = (z: number, off: number): Vec2 => [across(BAY_KERB, z) - off, z]; const rail: [number, number][] = [[130.2, 2.39], [134.4, 2.39], [139.2, 2.39], [143, 2.39], [147.1, 2.39], [151.9, 2.39], [159.9, 2.39], [164.4, 2.02], [169.1, 0.69]]; rail.slice(1).forEach(([z, o], i) => yellow.line(bus(...rail[i]), bus(z, o), 0.1));
  for (const z of [130.4, 131.94, 133.48, 135.02, 136.56, 138.1, 147.69, 149.23, 150.77, 152.31, 159.18, 160.72, 162.26, 163.8, 165.28, 166.76]) yellow.line(bus(z, 0.42), bus(z + 1.62, z > 165 ? 1.03 : z > 162 ? 1.69 : 2.25), 0.09);
  // Parallel bays on the creek side: a tick at every end, with a short bar both ways
  const creek = (z: number, d: number): Vec2 => [across(CREEK_KERB, z) + d, z]; for (const z of [125.83, 132.51, 139.28, 146.15, 152.93, 159.91, 166.94]) { yellow.line(creek(z - 0.58, 0.43), creek(z, 2.39), 0.09); yellow.line(creek(z - 0.97, 2.39), creek(z + 1.19, 2.39), 0.09); }
  for (const [z, d] of [[119.8, 0.58], [121.41, 1.15], [123, 1.79]]) yellow.line(creek(z, 0.39), creek(z + 0.94, d), 0.08);
  // Ladder of yellow bars before the booth in the lane of the Science Teaching Complex
  { const [p, q]: Vec2[] = [[-47.7, 54.9], [-38.5, 59]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), d: Vec2 = [-(q[1] - p[1]) / l * 0.72, (q[0] - p[0]) / l * 0.72]; for (const s of [-1, 1]) yellow.line([p[0] + d[0] * s, p[1] + d[1] * s], [q[0] + d[0] * s, q[1] + d[1] * s], 0.1); for (let i = 0; i <= 11; i++) { const x = p[0] + (q[0] - p[0]) * i / 11, z = p[1] + (q[1] - p[1]) * i / 11; yellow.line([x - d[0], z - d[1]], [x + d[0], z + d[1]], 0.1); } }
  // Loading bays between Chemistry 2 and the Davis Centre
  yellow.line([174.45, -75.2], [174.45, -63.1], 0.1); for (let i = 0; i < 5; i++) { const z = -75.15 + i * 3.02; yellow.line([174.45, z], [180.4, z], 0.1); if (i < 4) yellow.line([174.45, z], [177.4, z + 2.9], 0.1); }
  // Stop line of the way out of the dock
  white.line(hall(-173.6, 11.4), hall(-169.6, 11.4), 0.25);
  // Paved band down the ramp of the dock to its steps, with a branch to the door of its yard, flush with the asphalt
  const band = sheet(BAND), run = (from: number, to: number, side: (t: number) => [Vec2, Vec2]) => { const n = Math.ceil((to - from) / 1.5), at = (i: number) => from + (to - from) * i / n; for (let i = 0; i < n; i++) { const [a, b] = side(at(i)), [d, c] = side(at(i + 1)); band.quad([a, b, c, d]); } };
  run(-28.4, -20, v => [hall(-170.3, v), hall(-168.6, v)]); run(-20, 11, v => [hall(-170.3, v), hall(-166.7, v)]);
  run(-166.7, -161, u => [hall(u, -9.6), hall(u, -6.6)]); run(-161, -155, u => [hall(u, -9.6 + (u + 161) * 0.555), hall(u, -6.6 + (u + 161) * 0.75)]); run(-155, -144.6, u => [hall(u, Math.max(-8.2, -4.4 - (u + 163.3) * 0.225)), hall(u, -2.1)]);
  // Setts round the foot of the ramp at the east door of Earth Sciences, flush with the lane
  const setts = sheet(SETT); for (const [a, c] of [[-14.8, -13.9], [-11.2, -9.2]]) for (let x = 125.2; x < 129.5; x += 1.1) setts.quad([[x, a], [x + 1.1, a], [x + 1.1, c], [x, c]]); for (let z = -13.9; z < -11.3; z += 0.9) setts.quad([[127.4, z], [129.6, z], [129.6, z + 0.9], [127.4, z + 0.9]]);
  return [band, setts, yellow, white].map(({ quads, color }) => ({ quads, color }));
}
