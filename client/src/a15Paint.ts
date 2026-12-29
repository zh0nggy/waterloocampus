import type { Vec2 } from "@wc/shared";
import { site } from "./a05Site";
import { hall } from "./a15Plans";

// Paint on Ring Road and on the lanes between the Physical Activities Complex
// and Needles Hall (A15), in plot metres.

const YELLOW = 0xe0b43c, WHITE = 0xe9e6de;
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
  /** A line round its bends without a gap at any of them. */
  const join = (acc: ReturnType<typeof sheet>, line: Vec2[], wide: number) => line.slice(1).forEach((q, i) => { const p = line[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, d: Vec2 = [(q[0] - p[0]) / l * wide / 2, (q[1] - p[1]) / l * wide / 2]; acc.line([p[0] - d[0], p[1] - d[1]], [q[0] + d[0], q[1] + d[1]], wide); });
  const yellow = sheet(YELLOW), white = sheet(WHITE);
  for (const [p, q] of STOPS) white.line(p, q, 0.32);
  // Edge line and strokes where the road bends in front of the Quantum-Nano Centre, and strokes along the passenger bay
  // Each stroke reaches the west kerb, and the edge line comes back to it at both ends
  const bend: Vec2[] = [[-46, -82.54], [-42, -78.4], [-38, -74.55], [-34, -71.33], [-30, -68.2], [-26, -65.74], [-22, -63.76], [-18, -61.93], [-14, -60.57], [-10, -59.41], [-8, -58.99]], shore = (z: number): Vec2 => [across(bend, z) + 0.05, z];
  const edge: Vec2[] = [[-72.13, -39.44], [-69.12, -35.61], [-66.51, -31.81], [-63.81, -27.27], [-60.95, -21.52], [-58.33, -14.32]]; edge.slice(1).forEach((c, j) => { const a = edge[j], n = j < 3 ? 2 : 3; yellow.line(a, c, 0.1); for (let i = 0; i < n; i++) { const t = (i + 0.11) / n, q: Vec2 = [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]; yellow.line(q, shore(q[1] - 0.4), 0.08); } });
  yellow.line(edge[0], shore(-40.9), 0.1); yellow.line(edge[edge.length - 1], shore(-11), 0.1);
  const kerb: Vec2[] = [[13, -48.19], [16, -48.63], [35.6, -51.52], [39, -53.08]], side = (z: number): Vec2 => [across(kerb, z) - 0.05, z], out: Vec2[] = [[15.9, -50.75], [20.89, -51.41], [36.04, -53.18], [37, -53.4]];
  join(yellow, [side(14.6), ...out.map(([z, x]): Vec2 => [x, z]), side(38.2)], 0.1); for (let i = 0; i < 11; i++) { const z = 18 + i * 1.7; yellow.line(side(z), [across(out, z - 1), z - 1], 0.08); }
  // Bus bay of Needles Hall: every stroke runs from the kerb to the edge line, which returns to the kerb at both ends
  const bus = (z: number, off: number): Vec2 => [across(BAY_KERB, z) - off, z]; const rail: [number, number][] = [[128.9, 0.05], [130.2, 2.39], [134.4, 2.39], [139.2, 2.39], [143, 2.39], [147.1, 2.39], [151.9, 2.39], [159.9, 2.39], [164.4, 2.02], [167.9, 1.03], [170.4, 0.05]], reach = (z: number) => across(rail, z); join(yellow, rail.map(r => bus(...r)), 0.1);
  for (const z of [130.4, 131.94, 133.48, 135.02, 136.56, 138.1, 147.69, 149.23, 150.77, 152.31, 159.18, 160.72, 162.26, 163.8, 165.28, 166.76]) yellow.line(bus(z, 0.05), bus(z + 1.62, reach(z + 1.62)), 0.09);
  // Parallel bays on the creek side: one edge line along them all, back to the kerb at both ends, and a tick from it at every end of a bay
  const creek = (z: number, d: number): Vec2 => [across(CREEK_KERB, z) + d, z]; for (const z of [125.83, 132.51, 139.28, 146.15, 152.93, 159.91, 166.94]) yellow.line(creek(z - 0.58, 0.05), creek(z, 2.39), 0.09);
  const lane: [number, number][] = [[118.8, 0.05], [120.62, 0.84], [122.3, 1.34], [124.02, 1.85], [125.83, 2.39], ...CREEK_KERB.map(([z]) => z).filter(z => z > 126 && z < 166.9).map((z): [number, number] => [z, 2.39]), [166.94, 2.39], [169, 0.05]]; join(yellow, lane.map(q => creek(...q)), 0.1);
  for (const z of [119.8, 121.41, 123]) yellow.line(creek(z, 0.05), creek(z + 0.94, across(lane, z + 0.94)), 0.08);
  // Ladder of yellow bars before the booth in the lane of the Science Teaching Complex
  { const [p, q]: Vec2[] = [[-47.7, 54.9], [-38.5, 59]], l = Math.hypot(q[0] - p[0], q[1] - p[1]), d: Vec2 = [-(q[1] - p[1]) / l * 0.72, (q[0] - p[0]) / l * 0.72]; for (const s of [-1, 1]) yellow.line([p[0] + d[0] * s, p[1] + d[1] * s], [q[0] + d[0] * s, q[1] + d[1] * s], 0.1); for (let i = 0; i <= 11; i++) { const x = p[0] + (q[0] - p[0]) * i / 11, z = p[1] + (q[1] - p[1]) * i / 11; yellow.line([x - d[0], z - d[1]], [x + d[0], z + d[1]], 0.1); } }
  // Loading bays between Chemistry 2 and the Davis Centre
  yellow.line([174.45, -75.2], [174.45, -63.1], 0.1); for (let i = 0; i < 5; i++) { const z = -75.15 + i * 3.02; yellow.line([174.45, z], [180.4, z], 0.1); if (i < 4) yellow.line([174.45, z], [177.4, z + 2.9], 0.1); }
  // Stop line of the way out of the dock
  white.line(hall(-173.6, 11.4), hall(-169.6, 11.4), 0.25);
  return [yellow, white].map(({ quads, color }) => ({ quads, color }));
}
