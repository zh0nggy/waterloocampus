import type { Vec2 } from "@wc/shared";
import { MC, MC_BRIDGE, MC_FINS, type Box } from "../a15Plans";
import { MC_ } from "../a15Site";
import { DARK } from "./a04Walls";
import { color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { ALU, BLACK, boxOf, covered, DEEP, glassDoors, skylight, SOFT, VISION, type Quarter } from "./a15Kit";
import { addFlatCap } from "./eastShared";

// Mathematics & Computer: two concrete office floors that stand out over tall
// brick bays, with stair towers at the corners and a glazed bridge (A15).

const CONCRETE = color(0xada394), BRICK = color(0x8a5f4e), TOP = color(0x77756f), BLADE = color(0xdad8d0), TIE = color(0xc03a6a), FOLD = color(0xa22c58), RUSSET = color(0x7a2c1e), CREAM = color(0xdccfb8);

export function buildMathematics(q: Quarter): void {
  const { b } = q, S = (z: number) => q.face("S", z), N = (z: number) => q.face("N", z), E = (x: number) => q.face("E", x), W = (x: number) => q.face("W", x);
  q.solid(b.brick, MC.foot, -3.6, 7.4, BRICK, { roof: null }); q.solid(b.glass, MC.foot, 7.4, 8.1, DEEP, { roof: null }); q.box(b.brick, MC.niche, 4.2, 7.4, BRICK, { roof: null, under: CONCRETE }); for (const box of MC.piers) q.box(b.panel, box, -1, 8.1, CONCRETE, { roof: null });
  q.solid(b.panel, MC.middle, MC.soffit, 11.5, CONCRETE, { roof: null, under: CONCRETE }); q.solid(b.glass, MC.middle, 11.5, 12.1, DEEP, { roof: null });
  addFlatCap(b.roof, MC.upper.map(([x, z]) => q.at(x, z)), q.floor + 21.6, TOP, [boxOf(MC.court).map(([x, z]) => q.at(x, z))]); q.solid(b.panel, MC.upper, 12.1, 21.6, CONCRETE, { roof: null, coping: ALU, rise: 0.8, under: CONCRETE });
  // Two rows of windows behind white blades on every side
  const offices = (f: Face, a: number, c: number) => {
    const n = Math.max(2, Math.round((c - a) / 1.52)), w = (c - a) / n;
    for (const [y0, y1] of [[14.1, 16], [18, 19.8]] as const) {
      f.box(b.panel, a - 0.25, c + 0.25, y0 - 0.22, y0, 0.3, CONCRETE); f.box(b.panel, a - 0.25, c + 0.25, y1, y1 + 0.2, 0.3, CONCRETE); f.glaze(a, c, y0, y1, { panes: n, rim: 0, frame: DARK, glass: VISION });
      for (let i = 1; i < n; i++) f.box(b.trim, a + w * i - 0.2, a + w * i + 0.2, y0 + 0.02, y1 - 0.02, 0.26, BLADE);
    }
    f.rect(b.panel, a - 0.6, c + 0.6, 13.94, 14.02, BLACK, 0.03);
  };
  offices(N(-146.8), 35, 85.4); offices(S(-58.8), 37.4, 83); offices(W(30), -128.6, -87); offices(E(90.8), -128.2, -86.4); offices(E(87.2), -145.4, -141.2); offices(E(85.5), -72.8, -60.6); offices(W(33), -145.4, -141); offices(W(35.6), -74.2, -60.8);

  // Tall bays between concrete columns; panels of glass at the head of each
  const bays = (f: Face, line: number[], edge: number, glassFrom: number) => { for (let i = 0; i < line.length; i++) { const c = line[i]; if (i) { const p = line[i - 1]; f.rect(b.glass, p + 0.35, c - 0.35, glassFrom, 12.05, VISION, edge); if (glassFrom < 11) for (let k = 1; k < 5; k++) f.rect(b.trim, p + (c - p) * k / 5 - 0.03, p + (c - p) * k / 5 + 0.03, glassFrom, 12.05, DARK, edge + 0.02); } } };
  const { west, east, north } = MC.fins;
  bays(W(31.4), west, 0.03, 9.9); bays(E(89), east, 0.03, 11.5); 
  for (const fin of MC_FINS) q.box(b.panel, fin, -2.5, 12.15, CONCRETE, { roof: null });
  for (const [f, line] of [[W(34), west], [E(86.9), east]] as [Face, number[]][]) line.forEach((z, i) => { for (const s of [-1, 1]) if (i + s >= 0 && i + s < line.length) f.rect(b.glass, z + s * 0.35, z + s * 0.85, 0.2, 7.4, DEEP, 0.03); if (i) f.box(b.trim, (z + line[i - 1]) / 2 - 0.2, (z + line[i - 1]) / 2 + 0.2, 4.9, 5.12, 0.12, SOFT); });
  for (let i = 1; i < north.length; i++) N(-142.9).box(b.trim, (north[i] + north[i - 1]) / 2 - 0.2, (north[i] + north[i - 1]) / 2 + 0.2, 4.9, 5.12, 0.12, SOFT);

  // South side: a deep concrete gallery above the brick, with glass between its two bands
  for (const [y0, y1] of [[4.2, 7.4], [8.8, 11.5]]) q.box(b.panel, MC.shelf, y0, y1, CONCRETE, { roof: CONCRETE, under: CONCRETE });
  S(-58.6).rect(b.panel, 46.7, 81.6, 7.4, 8.8, CONCRETE, 0.04); for (const [a, c] of [[46.8, 52.4], [55, 60.8], [61.4, 66.6], [67.2, 71], [73.6, 79.4]]) S(-58.6).glaze(a, c, 7.45, 8.75, { panes: Math.round((c - a) / 1.45), frame: DARK, glass: VISION, rim: 0, out: 0.05 });
  for (const x of [42, 48, 54, 60, 66, 72, 78]) q.box(b.panel, [x - 0.28, -57.4, x + 0.28, -56.85], 7.4, 8.8, CONCRETE, { roof: null });
  // Beside the lane: a pale blank band over the brick, between concrete
  { const f = E(84.4); f.rect(b.panel, -73.8, -62.4, -3.6, -0.3, CONCRETE, 0.04); f.rect(b.panel, -73.8, -62.4, 2.4, 5.7, CREAM, 0.03); for (const y of [2.3, 5.7]) f.box(b.trim, -73.8, -62.4, y, y + 0.1, 0.12, TOP); f.rect(b.panel, -73.8, -62.4, 5.8, 8.1, CONCRETE, 0.04); }
  q.box(b.panel, [84.3, -62.8, 85.4, -58.6], -4, 8.1, CONCRETE, { roof: null }); S(-58.6).rect(b.panel, 65.6, 85.4, -3.6, -0.3, CONCRETE, 0.04); S(-58.6).rect(b.brick, 84.3, 85.4, -0.3, 4.2, BRICK, 0.03); S(-58.6).rect(b.panel, 83.5, 85.4, 4.2, 8.1, CONCRETE, 0.04);
  for (const z of [-73.6, -68.2]) q.box(b.panel, [84.3, z - 0.33, 85.4, z + 0.33], -4, 12.1, CONCRETE, { roof: null }); E(85.4).glaze(-72.6, -59.4, 8.2, 12, { panes: 8, bars: [10], frame: DARK, glass: VISION, rim: 0, out: 0.03 });
  q.box(b.panel, [35.6, -62, 39.2, -58.8], -3.6, 12.1, CONCRETE, { roof: null }); 

  // Corner towers and roof plant
  MC.towers.forEach((t, i) => q.box(b.panel, t, -4, MC.tops[i], CONCRETE, { roof: TOP, coping: ALU, rise: 0.15 })); q.box(b.panel, MC.pier, 20, MC.pierTop, CONCRETE, { roof: TOP, coping: ALU, rise: 0.12 });
  for (const t of MC.plant) { q.box(b.panel, t, 21.4, 26.4, CONCRETE, { roof: TOP, coping: ALU, rise: 0.12 }); const [l, n, r, o] = t, u = (r - l) / 2; for (const [f, k] of [[N(n), l + u], [S(o), l + 3.2], [S(o), r - 3.2]] as [Face, number][]) f.louver(k - 0.95, k + 0.95, 22.6, 26); for (const f of [E(r), W(l)]) f.louver((n + o) / 2 - 0.7, (n + o) / 2 + 0.7, 22.6, 26); }
  for (const t of MC.lights) skylight(q, t, 21.5, 22.4, t[1] > -80 ? 5.6 : 2.3);
  // The open court: two rows of windows between pale blades look onto a dark deck with a paved corner
  { const [l, n, r, o] = MC.court, [x0, z0, x1, z1] = MC.kerb; for (const box of [[x0, z0, x1, n], [x0, o, x1, z1], [x0, n, l, o], [r, n, x1, o]] as Box[]) q.box(b.panel, box, 21.5, 22.4, CONCRETE, { roof: ALU });
    for (const [f, a, c] of [[S(n), l, r], [N(o), l, r], [E(l), n, o], [W(r), n, o]] as [Face, number, number][]) { f.rect(b.panel, a, c, 13.8, 22.3, CONCRETE, 0); for (const [y0, y1] of [[14.2, 16.6], [17.9, 20.2]]) { f.glaze(a + 0.6, c - 0.6, y0, y1, { panes: 10, rim: 0, frame: DARK, glass: VISION }); for (let i = 0; i <= 10; i++) { const s = a + 0.6 + (c - a - 1.2) * i / 10; f.box(b.trim, s - 0.12, s + 0.12, y0 - 0.1, y1 + 0.1, 0.4, BLADE); } } }
    q.cap(b.roof, MC.court, 13.9, color(0x54483f)); addFlatCap(b.roof, ([[56, n], [64, n], [64, -100], [61.6, -98], [58.4, -98], [56, -100]] as Vec2[]).map(([x, z]) => q.at(x, z)), q.floor + 13.93, color(0xb79f87)); }
  W(25).rect(b.glass, -80.05, -79.72, 0.6, 22.4, DEEP, 0.03);
  // The pink necktie on the west tower
  { const z0 = -83.1, x = 24.85, at = (z: number, y: number, out = 0): [number, number, number] => [x - out, y, z0 + z], sheet = (rows: [half: number, y: number][]) => { for (let i = 1; i < rows.length; i++) for (const s of [-1, 1]) { const [h, y] = rows[i - 1], [k, t] = rows[i], [a, c] = s < 0 ? [-1, 0] : [0, 1]; q.plane(b.panel, [at(k * a, t, a ? 0 : 0.16), at(k * c, t, c ? 0 : 0.16), at(h * c, y, c ? 0 : 0.16), at(h * a, y, a ? 0 : 0.16)], s < 0 ? TIE : FOLD); } };
    sheet([[1.1, 23.8], [0.62, 22.5], [1.05, 17], [1.55, 11.9], [0.02, 10.5]]); }

  // Stair at the north-west corner, and the doors
  q.box(b.panel, MC.porch, -3, 9.9, CONCRETE, { roof: CONCRETE, coping: ALU, rise: 0.08 });
  q.entrances(MC_, (f, at, y, { width }) => { if (width < 1.5) { f.door(at, y, width, { col: f.side === "E" ? DARK : color(0xa35a34), glass: f.side === "E" ? 0.9 : 0, h: 2.15 }); return; } const wide = f.side === "S" && width === 2 ? 1.95 : width === 3.9 ? 2.55 : 0; if (wide) f.glaze(at - wide, at + wide, y + 0.05, y + (width > 3 ? 3.2 : 4.1), { panes: 4, bars: [y + 2.35], rim: 0.04, frame: DARK, glass: VISION });
    glassDoors(f, at, y, width, { top: y + (wide ? 2.3 : 2.6), frame: DARK }); if (width === 3.9) { for (let i = 0; i < 4; i++) f.rect(b.panel, at - 1.8 + i * 0.975, at - 1.13 + i * 0.975, y + 0.14, y + 0.95, RUSSET, 0.14); f.glaze(-74.4, -71.7, y + 0.1, y + 2.9, { panes: 2, rim: 0.04, frame: DARK, glass: DEEP }); } else if (width > 2.7) f.box(b.panel, at - width / 2 - 0.3, at + width / 2 + 0.3, y + 2.8, y + 3.05, 0.5, ALU); });

  // Generator house and the box beside it
  q.box(b.panel, MC.booth, -2, 4.3, CONCRETE, { roof: TOP, coping: BLACK, rise: 0.08 }); for (const [a, c] of [[54.6, 57.2], [62.7, 65.4]]) N(MC.booth[1]).louver(a, c, 0.3, 3.9); 
  covered(q, MC_BRIDGE, { side: color(0x465058), post: SOFT, roof: ALU, count: 10, truss: true });
  { const a = MC_BRIDGE.a; for (const s of [-1, 1]) q.bar([a[0] + s * 0.9, 1, a[1] + 1.6], [a[0] + s * 0.9, 4.9, a[1] + 4.6], 0.07, ALU); }
}
