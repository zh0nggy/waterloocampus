import type { Vec2 } from "@wc/shared";
import { QNC } from "../a15Plans";
import { QNC_ } from "../a15Site";
import { DARK } from "./a04Walls";
import { color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { ALU, BLACK, CONCRETE_WARM, DEEP, glassDoors, PEARL, skylight, SOFT, VISION, type Quarter } from "./a15Kit";

// Quantum-Nano Centre: a long bar behind dark blades, a mirrored cube in a
// white honeycomb frame, and the slate base that joins them (A15).

const SLATE = color(0x54575b), MIRROR = color(0x9db4c4), BLADE = color(0x35363c), PALE_BLUE = color(0x8199ae), STEEL_WHITE = color(0xced2ce), MOSS = color(0x748049), PLANT = color(0x858a8d), RUST = color(0xb4522c), BUFF = color(0xc3a283), SPANDREL = color(0x3c4a57);

export function buildQuantumNano(q: Quarter): void {
  const { b } = q, S = (z: number) => q.face("S", z), N = (z: number) => q.face("N", z), E = (x: number) => q.face("E", x), W = (x: number) => q.face("W", x), dark = { roof: color(0x6f6d68), coping: ALU, rise: 0.12 };
  // ---- Bar over the north court ----
  q.solid(b.panel, QNC.foot, -4, 8, SLATE, { roof: null }); q.box(b.panel, QNC.bay, -4, 8, SLATE, { roof: null });
  q.solid(b.glass, QNC.bar, 8, 23.3, DEEP, { roof: color(0x6b594c), coping: BLACK, rise: 0.32, under: SOFT });
  const slats = (f: Face, a: number, c: number, y1 = 23.4) => {
    const n = Math.max(1, Math.round((c - a) / 1.95)), w = (c - a) / n;
    for (const y of [11.85, 15.7, 19.55]) if (y < y1 - 0.4) f.rect(b.panel, a, c, y - 0.62, y, SPANDREL, 0.03);
    f.rect(b.panel, a, c, 8, 8.35, BLADE, 0.04);
    for (let i = 0; i < n; i++) { const s = a + w * i; f.box(b.glass, s + w * 0.42, s + w * 0.96, 8.1, y1, 0.16, PALE_BLUE); f.box(b.trim, s + 0.03, s + 0.13, 8, y1, 0.3, BLADE); f.box(b.trim, s + w * 0.36, s + w * 0.42, 8, y1, 0.24, BLADE); }
  };
  slats(N(-54.2), -39.6, -16.9); slats(N(-54.2), 25.3, 37.5); slats(N(-58.6), -16.7, 25.1, 19.7); slats(S(-37), -39.6, -27.6); slats(S(-37), -27.6, -5, 19.7); slats(S(-37), -5, 37.4); slats(W(-39.8), -54, -37.1); slats(E(37.6), -54, -37.1);
  W(-16.8).rect(b.panel, -58.6, -54.2, 8, 23.6, PLANT, 0.03); E(25.2).rect(b.panel, -58.6, -54.2, 8, 23.6, PLANT, 0.03);
  for (const [f, a, c] of [[N(-58.6), -16.8, 20.2], [S(-37), -27.6, -5]] as [Face, number, number][]) { f.box(b.panel, a, c, 19.8, 23.6, 0.2, BLADE); for (let y = 20.2; y < 23.4; y += 0.55) f.rect(b.trim, a, c, y, y + 0.09, BLACK, 0.22); }
  for (const [x, z] of [...QNC.columns, [29.4, -53.6], [37.1, -53.6], [-36.8, -37.5], [37.1, -37.5]]) q.post(x, z, -2, 8.05, 0.42, CONCRETE_WARM, 14);
  // Tall glazing under it
  N(-58.4).glaze(-21.9, 23.5, 0.15, 7.95, { panes: 26, bars: [2.7, 5.3], rim: 0, frame: ALU, glass: VISION }); W(-22).glaze(-58.3, -54.3, 0.15, 7.9, { panes: 2, bars: [2.7, 5.3], rim: 0, frame: ALU, glass: VISION }); E(23.6).glaze(-58.3, -43.6, 0.15, 7.9, { panes: 9, bars: [3.7], rim: 0, frame: ALU, glass: VISION });
  N(-54.2).glaze(-39.2, -22.2, 5, 7.95, { panes: 10, rim: 0, frame: ALU, glass: VISION }); N(-54.2).glaze(-25.8, -22.1, 0.05, 2.9, { panes: 4, rim: 0, frame: ALU, glass: VISION }); N(-54.2).rect(b.panel, -32.1, -26.1, 0, 2.9, CONCRETE_WARM, 0.03); N(-43.5).rect(b.panel, 23.6, 33.2, 0, 3.75, SLATE, 0.03); E(23.6).rect(b.panel, -46, -43.5, 0, 3.75, CONCRETE_WARM, 0.08);
  // Glazed rooms over the porch, on dark slats
  q.box(b.glass, QNC.over, 3.75, 8, DEEP, { roof: null, under: SOFT }); for (let z = -52.9; z < -43.7; z += 0.95) q.box(b.trim, [23.7, z - 0.09, 33.3, z + 0.09], 3.58, 3.76, SLATE, { roof: null, under: SLATE }); N(QNC.over[1]).glaze(23.7, 37.3, 4.05, 7.9, { panes: 9, rim: 0, frame: ALU, glass: VISION }); E(QNC.over[2]).glaze(-53.1, -43.7, 4.05, 7.9, { panes: 6, rim: 0, frame: ALU, glass: VISION });
  S(-36.5).glaze(-39.2, -27, 3.8, 7.95, { panes: 7, bars: [5.9], rim: 0, frame: ALU, glass: VISION }); W(-39.4).rect(b.panel, -54.1, -36.6, 5.1, 7.95, SPANDREL, 0.03);
  // Low block at the west end under a rim of glass
  q.box(b.panel, QNC.west, -4, 4.95, SLATE, { roof: null, coping: ALU, rise: 0.1 }); q.box(b.glass, [-53.9, -54.3, -39.7, -37], 4.95, 5.75, VISION, { roof: null }); q.box(b.trim, [-54, -54.4, -39.6, -36.9], 5.7, 5.85, ALU, { roof: MOSS });
  S(-36.9).glaze(-53.6, -48.8, 0.3, 3.3, { panes: 3, rim: 0, frame: SOFT, glass: color(0x7fb0b0) }); S(-36.9).glaze(-48.8, -39.5, 0.3, 3.3, { panes: 6, rim: 0, frame: SOFT, glass: BUFF }); S(-36.9).glaze(-53.8, -39.5, 3.75, 4.75, { panes: 10, rim: 0, frame: ALU, glass: VISION }); S(-36.9).rect(b.panel, -53.9, -39.4, -0.6, 0.3, CONCRETE_WARM, 0.06); S(-36.5).rect(b.panel, -39.4, -28.6, -0.6, 0.3, CONCRETE_WARM, 0.06); S(-36.5).glaze(-39.4, -30.1, 0.3, 3.3, { panes: 6, rim: 0, frame: SOFT, glass: BUFF }); S(-36.5).glaze(-30.1, -28.6, 0.3, 3.3, { panes: 1, rim: 0, frame: SOFT, glass: color(0x7fb0b0) }); S(-36.9).rect(b.trim, -54, -39.6, 3.4, 3.7, SOFT, 0.1); S(-36.5).rect(b.trim, -39.6, -27, 3.4, 3.7, SOFT, 0.1);

  // Long bench along the panels
  q.box(b.panel, [-47.3, -36.6, -34.7, -36], 0.32, 0.48, SOFT, { roof: SOFT, under: SOFT }); for (const x of [-46.35, -42.75, -39.1, -35.5]) q.box(b.panel, [x - 0.22, -36.55, x + 0.22, -36.05], -0.3, 0.32, SOFT, { roof: null });

  // ---- Slate base and roof gardens ----
  q.box(b.panel, QNC.base, -4, 7.95, SLATE, { roof: MOSS, coping: ALU, rise: 0.12 }); q.box(b.panel, QNC.south, -4, 7.95, SLATE, { roof: MOSS, coping: ALU, rise: 0.12 }); q.box(b.panel, QNC.porch, -4, 4.05, SLATE, { roof: SOFT, coping: ALU, rise: 0.1 }); q.box(b.panel, QNC.stem, -4, 8.4, SLATE, { roof: null });
  for (const [f, a, c] of [[W(-26.8), -29.2, 1.9], [S(1.95), -26.8, -4.9]] as [Face, number, number][]) { f.box(b.panel, a, c, 8.1, 9.9, 0.06, PLANT, -0.12); for (let s = a; s <= c; s += (c - a) / 11) f.box(b.trim, s - 0.04, s + 0.04, 8.05, 9.95, 0.12, SOFT); }
  W(-26.9).glaze(-29, -12.7, 0.9, 3.55, { panes: 9, rim: 0.12, frame: ALU, glass: RUST }); W(-26.9).rect(b.panel, -29.1, -12.6, -0.6, 0.85, CONCRETE_WARM, 0.03);
  S(8.2).row([6.25, 10.05, 12.95, 15.4, 20.1, 22.75, 27.6, 30.05], 0.95, [5], 2, { panes: 2, frame: DARK, glass: VISION }); S(8.2).row([6.3, 13.05, 15.5, 20.35, 22.85, 27.7], 0.95, [1.1], 1.9, { panes: 2, frame: DARK, glass: VISION }); for (const [xs, y] of [[[7.8, 17.5, 26.1], 5], [[7.9, 17.6, 26.2, 35.8], 1.1]] as [number[], number][]) S(8.2).row(xs, 0.4, [y], y > 4 ? 2 : 1.9, { panes: 1, frame: DARK, glass: VISION }); S(8.2).glaze(1.2, 4.4, 5, 7, { panes: 4, frame: DARK, glass: VISION });
  S(12).louver(-7.5, -4.2, 0.1, 3.75); S(12).louver(-3.9, -0.5, 0.1, 3.75); S(12).box(b.trim, -7.7, -0.3, 3.8, 3.95, 0.5, ALU);
  // Two storeys of glass towards the rock garden, between pale piers
  E(41).rect(b.panel, -29.2, 8.1, -1.5, 8.15, SOFT, 0.03); const pier = [-29, -22.8, -16.7, -10.6, -4.4, 1.8, 7.9]; for (let i = 1; i < pier.length; i++) for (const [y0, y1] of [[0.15, 3.7], [4.15, 7.85]]) E(41).glaze(pier[i - 1] + 0.3, pier[i] - 0.3, y0, y1, { panes: 4, rim: 0, frame: ALU, glass: VISION, out: 0.05 }); for (const z of pier) E(41).box(b.panel, z - 0.27, z + 0.27, -1.5, 8.2, 0.28, CONCRETE_WARM);
  S(8.2).glaze(36.9, 40.9, 4.15, 7.85, { panes: 3, frame: ALU, glass: VISION });
  q.box(b.glass, QNC.atrium, -4, 9, VISION, { roof: null }); skylight(q, QNC.atrium, 8.8, 9.05, 1.5); q.box(b.panel, QNC.east, 3.8, 9, SLATE, { ...dark, under: SOFT }); q.box(b.panel, [17.2, -37.2, 33.6, -29], -4, 3.8, SOFT, { roof: null });
  E(41.2).glaze(-37, -29.1, 4.15, 8.7, { panes: 6, bars: [7.9], rim: 0, frame: ALU, glass: VISION }); W(-26.8).glaze(-36.8, -29.6, 0.1, 8.8, { panes: 5, bars: [3.8], rim: 0, frame: ALU, glass: VISION, out: 0.04 });
  q.box(b.panel, QNC.wing, 3.8, 7.9, SOFT, { roof: color(0x8d8a80), coping: ALU, rise: 0.1, under: SOFT }); E(43.8).glaze(-43.6, -29.2, 4.1, 7.8, { panes: 11, rim: 0, frame: ALU, glass: VISION }); N(-43.8).glaze(33.4, 43.6, 4.1, 7.8, { panes: 8, rim: 0, frame: ALU, glass: VISION }); S(-29).glaze(41.2, 43.6, 4.1, 7.8, { panes: 2, rim: 0, frame: ALU, glass: VISION });
  q.box(b.glass, QNC.glazed, -3.6, 3.8, VISION, { roof: null }); q.box(b.panel, QNC.vestibule, -3.6, 3.8, SOFT, { roof: null }); for (const x of [33.65, 37.4]) q.box(b.panel, [x - 0.25, -44, x + 0.25, -43.2], -1, 3.8, SOFT, { roof: null }); for (let z = -34.8; z < -29; z += 1.6) E(41).box(b.trim, z - 0.03, z + 0.03, 0, 3.8, 0.06, ALU); for (const z of [-43, -36.2]) q.post(43, z, -2, 3.9, 0.3, CONCRETE_WARM, 12);
  q.box(b.trim, QNC.canopy, 3.6, 4, PEARL, { roof: PEARL, under: SOFT });
  q.box(b.trim, [-29.2, -36.6, -26.8, -31], 3.6, 3.95, PEARL, { roof: PEARL, under: SOFT }); for (const z of [-36.3, -31.3]) q.box(b.trim, [-29.1, z - 0.2, -28.7, z + 0.2], -0.5, 3.6, PEARL);

  // ---- Mirrored cube ----
  q.box(b.panel, QNC.stem, 8.3, QNC.cubeFoot, SLATE, { roof: SLATE }); q.box(b.glass, QNC.cube, QNC.cubeFoot, 31.8, MIRROR, { roof: color(0x8d8a80), coping: STEEL_WHITE, rise: 0.2 });
  const joints = (f: Face, a: number, c: number, n: number) => { for (let i = 0; i <= n; i++) { const s = a + (c - a) * i / n; f.rect(b.trim, s - 0.025, s + 0.025, 9.9, 31.7, SPANDREL, 0.02); } for (const y of [14.2, 18.6, 23, 27.4]) f.rect(b.trim, a, c, y - 0.025, y + 0.025, SPANDREL, 0.02); };
  joints(S(0.7), -4.8, 26.6, 21); joints(N(-29.2), -4.8, 40.5, 30); joints(E(40.6), -29.1, 0.6, 20); joints(W(-4.9), -29.1, 0.6, 20);
  S(0.7).rect(b.panel, 26.7, 33, 9.9, 31.8, color(0xcfcfc8), 0.04); S(0.7).glaze(33.2, 40.4, 9.9, 31.7, { panes: 5, bars: [14.2, 18.6, 23, 27.4], rim: 0, frame: SOFT, glass: VISION });
  for (let y = 10.5; y < 31.4; y += 1.45) if (![14.2, 18.6, 23, 27.4].some(k => Math.abs(k - y) < 0.5)) S(0.7).box(b.trim, 33.4, 37.4, y, y + 0.34, 0.12, RUST);
  // Honeycomb of round steel standing off three sides
  const rows = [31.5, 27.2, 22.95, 18.7, 14.4, 10.1];
  const comb = (at: (s: number) => Vec2, period: number, from: number, cells: number) => {
    const tube = (s: number, y: number, t: number, k: number) => { const [x, z] = at(s), [u, v] = at(t); q.bar([x, y, z], [u, k, v], 0.17, STEEL_WHITE); };
    for (let i = 0; i < cells; i++) {
      const c = from + period * i, far = period * 0.19, near = period * 0.314;
      rows.forEach((y, r) => { const even = r % 2 === 0; if (even) tube(c - far, y, c + far, y); else if (i + 1 < cells) tube(c + near, y, c + period - near, y); if (r < 5) { const [p, s] = even ? [far, near] : [near, far]; tube(c - p, y, c - s, rows[r + 1]); tube(c + p, y, c + s, rows[r + 1]); } });
    }
    rows.forEach((y, r) => { for (let i = 0; i < cells; i++) for (const s of [-1, 1]) { const [x, z] = at(from + period * i + s * period * (r % 2 ? 0.314 : 0.19)); q.post(x, z, y - 0.28, y + 0.28, 0.3, STEEL_WHITE, 8); } });
  };
  // Arms that hold the frame off the glass
  rows.forEach((y, r) => { for (const z of r % 2 ? [-28.77, -17.72, -6.67, 0.27] : [-27.4, -16.35, -5.3, -1.1]) q.bar([-4.85, y, z], [-5.55, y, z], 0.1, STEEL_WHITE); });
  comb(s => [s, 1.35], 11.75, -0.9, 3); comb(s => [41.25, s], 11.05, -25.3, 3); comb(s => [-5.55, s], 11.05, -25.3, 3);
  // Roof screen, four vent houses and their stacks
  q.box(b.panel, QNC.screen, 31.8, 33.9, PLANT, { roof: PLANT }); for (const x of QNC.vents) { q.box(b.panel, [x, -20.2, x + 6.8, -8.5], 33.9, 34.9, PLANT, { roof: PLANT }); for (const z of [-19.4, -13.6]) q.box(b.panel, [x + 1, z, x + 5.8, z + 4.8], 34.9, 35.45, SLATE, { roof: SLATE }); for (let i = 0; i < 5; i++) for (const z of [-17, -11.2]) q.post(x + 1.5 + i * 0.95, z, 35.4, 36.6, 0.24, SOFT, 8); }

  q.entrances(QNC_, (f, at, y, { width }) => {
    // The door by the rock garden stands in a pale glazed corner, the one by the bridge in a glazed vestibule
    if (f.side === "S") { f.rect(b.panel, 37.05, 41, y - 0.5, y + 3.95, PEARL, 0.05); f.glaze(39.95, 40.5, y + 0.05, y + 2.55, { panes: 1, rim: 0, frame: SOFT, glass: VISION, out: 0.1 }); f.box(b.panel, 40.5, 41.1, y - 0.5, y + 3.95, 0.2, PEARL); f.box(b.glass, 36.95, 37.05, y, y + 3.2, 0.5, MIRROR); }
    else if (at > 30) f.glaze(33.9, 37.2, y + 0.05, y + 3.6, { panes: 3, bars: [y + 2.35], rim: 0, frame: SOFT, glass: VISION });
    glassDoors(f, at, y, width, { top: y + 2.6, frame: PEARL });
  });
}
