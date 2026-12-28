import type { Vec2 } from "@wc/shared";
import { B1, B2, C2, cutPorch, ESC, STC, STC_BRIDGE } from "../a15Plans";
import { B1_, B2_, C2_, ESC_, STC_ } from "../a15Site";
import { DARK } from "./a04Walls";
import { addRail } from "./a05Homes";
import { color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { about, ALU, BLACK, BUFF, CHARCOAL, CONCRETE_WARM, covered, DEEP, glassDoors, PEARL, ribbon, skylight, SOFT, VISION, windows, type Quarter, type Span } from "./a15Kit";

// The science buildings between the garden and Needles Hall (A15): Biology 2
// and 1 with its greenhouse, the Science Teaching Complex, Earth Sciences &
// Chemistry on its slope, and Chemistry 2.

const TAR = color(0x6f6d68), DUCT = color(0x959b9d);
const sides = (q: Quarter) => ({ N: (z: number) => q.face("N", z), S: (z: number) => q.face("S", z), E: (x: number) => q.face("E", x), W: (x: number) => q.face("W", x) });

export function buildBiologyTwo(q: Quarter): void {
  const { b } = q, { N, S, E, W } = sides(q), BRICK = color(0x93493c), STONE = color(0xb3a583), PALE_WINDOW = { panes: 1, bars: [] as number[], frame: ALU, glass: VISION }, sills = [0.9, 4.8, 8.8];
  q.box(b.brick, B2.bar, -3, 11.8, BRICK, { roof: TAR, coping: CHARCOAL, rise: 0.12 });
  const strips = (f: Face, at: number[], foot: number, head: number) => { for (const c of at) { f.box(b.panel, c - 0.85, c + 0.85, foot, head, 0.1, STONE); for (const y of sills) if (y + 2 < head + 0.4) f.glaze(c - 0.75, c + 0.75, y, y + 2.1, { ...PALE_WINDOW, bars: [y + 0.65, y + 1.35], out: 0.13 }); } };
  const north = [-10.2, -5.2, -2.9, 2.1, 4.4, 9.4, 11.8, 16.7, 19, 24, 26.4, 31.3, 33.6]; strips(N(14.5), north, 0.1, 11.7); strips(N(14.5), [-23.5, -21.2, -16.2], 0.1, 7.7); windows(N(14.5), about([-23.5, -21.2, -16.2], 1.5), 8.8, 10.9, { ...PALE_WINDOW, bars: [9.5, 10.2] }, ALU);
  strips(S(40), [-23.6, -21.2], 0.1, 11.7);
  for (const z of [14.5]) for (const x of [-18.6, -13, -7.8, -0.4, 6.9, 14.3, 21.5, 28.9]) N(z).box(b.brick, x - 0.18, x + 0.18, -0.5, 11.7, 0.3, BRICK);
  const west = W(-26.2); west.box(b.panel, 26.1, 28.7, -0.5, 11.7, 0.06, CONCRETE_WARM); for (const y of [4.75, 8.7]) west.glaze(26.25, 28.55, y, y + 2.15, { panes: 2, bars: [y + 1.6], frame: ALU, glass: VISION, out: 0.09 }); for (const z of [25.4, 29.4]) west.box(b.brick, z - 0.12, z + 0.12, -0.5, 11.7, 0.25, BRICK);
  q.box(b.panel, B2.canopy, 3.4, 3.95, SOFT, { roof: SOFT, under: SOFT }); for (const z of [26, 34.4]) { q.post(-28.1, z, -1, 3.5, 0.09, ALU, 8); q.post(-28.1, z, -1, 0.5, 0.24, CONCRETE_WARM, 10); }
  // Bridge from the Quantum-Nano Centre, open below
  q.box(b.panel, B2.porch, 3.6, 7.5, SOFT, { roof: ALU, under: SOFT }); for (const f of [W(36.5), E(39.8)]) { f.glaze(8.3, 17.4, 4.05, 7.05, { panes: 6, bars: [4.55, 6.45], rim: 0, frame: ALU, glass: VISION }); }
  // Plant along the ridge
  q.box(b.panel, [-20.2, 25, 36, 30.3], 11.8, 13, CONCRETE_WARM, { roof: TAR, coping: CHARCOAL, rise: 0.08 }); for (const x of [-20.8, -13.5, -6.2, 1.2, 8.5, 15.8, 23.2, 30.5]) { const l = x - 0.2; q.box(b.panel, [l, 25.5, l + 5, 29.6], 13, 14.15, DUCT, { roof: DUCT }); for (const f of [N(25.5), S(29.6)]) f.louver(l + 0.3, l + 4.7, 13.15, 14); q.box(b.panel, [l + 4.4, 29.6, l + 5.2, 32.8], 12.2, 12.95, DUCT, { roof: DUCT, under: DUCT }); }
  for (const z of [23.6]) { q.box(b.panel, [-22, z - 0.4, 36, z + 0.4], 12.2, 12.95, DUCT, { roof: DUCT, under: DUCT }); for (let x = -19; x < 36; x += 5.7) q.box(b.trim, [x - 0.12, z - 0.12, x + 0.12, z + 0.12], 11.8, 12.2, CHARCOAL, { roof: null }); }
  q.entrances(B2_, (f, at, y, { width }) => glassDoors(f, at, y, width, { top: y + 3, frame: SOFT }));
}

export function buildBiologyOne(q: Quarter): void {
  const { b } = q, { N, S, E, W } = sides(q), BRICK = color(0xb5654a), PIER = color(0xc69a62), LIME = color(0xc6c3b4), JOINT = color(0xa9a59a), FRAME = { panes: 2, frame: ALU, glass: VISION }, sills = [1, 4.9, 8.9], top = { roof: TAR, coping: CHARCOAL, rise: 0.12 };
  q.box(b.brick, B1.bar, -3, 11.8, BRICK, top); q.box(b.panel, [B2.bar[2], B1.bridge[1], B1.bridge[2] + 0.1, B1.bridge[3]], -3, 11.8, JOINT, top);
  // End of the passage: one bay of windows on every floor, and the door between narrow lights
  { const f = N(B1.bridge[1]), side = { panes: 1, frame: ALU, glass: VISION }; for (const y of [0.9, 4.85, 8.8]) { f.glaze(43.95, 46.45, y, y + 2.1, { ...FRAME, panes: 3, bars: [y + 1.5] }); if (y !== 4.85) f.glaze(36.8, 39.45, y, y + 2.1, { ...FRAME, panes: 3, bars: [y + 1.5] }); } for (const [a, c] of [[42.8, 43.35], [40, 40.5]]) f.glaze(a, c, 0.9, 3, side); for (const [a, c] of [[43.8, 46.7], [36.6, 39.6]]) f.rect(b.panel, a, c, -1, 0.8, LIME, 0.03); f.box(b.trim, 40.6, 42.7, 2.68, 3.05, 0.1, CHARCOAL); for (const x of [39.75, 43.65, 46.85]) f.box(b.brick, x - 0.15, x + 0.15, -1, 11.7, 0.26, color(0x74382f)); }
  const N0 = N(9.8);
  for (const y of sills) windows(N0, about([51.2, 53.4, 58.4, 60.8, 65.8, 68.1], 1.65), y, y + 2.1, { ...FRAME, bars: [y + 1.6] }, SOFT);
  for (const x of [47.2, 50.3, 52.3, 55.9, 59.7, 63.3, 67.1, 71.9]) N0.box(b.brick, x - 0.19, x + 0.19, -1, 11.7, 0.22, PIER);
  const e = E(72.8); e.rect(b.brick, 17.6, 39.4, -1, 11.7, PIER, 0.02); e.rect(b.panel, 10.4, 16.8, 3.8, 7.6, LIME, 0.03);
  const mullioned = [13.6, 28.4, 30.8, 42.2, 44.8, 48, 50.4, 54.1, 56.7, 60, 62.5, 65.3, 68.1, 70.8, 73.5, 76.2, 78.9, 81.8];
  for (const y of sills) windows(e, about(mullioned, 1.8), y, y + 2.1, { ...FRAME, bars: [y + 1.6] }, SOFT); for (const y of sills) windows(e, [[21.9, 23.7], [24.3, 26.1]], y, y + 2.1, { ...FRAME, bars: [y + 1.6] }, SOFT); for (const y of sills.slice(1)) { windows(e, about([19.1], 2.1), y, y + 2.2, { ...FRAME, bars: [y + 1.6] }, SOFT); windows(e, [[34, 35.8]], y, y + 2.1, { ...FRAME, bars: [y + 1.6] }, SOFT); }
  for (const z of [10.1, 16.9, 40.3, 46.3, 52.6, 58.2, 63.9, 69.4, 74.8, 80.2, 84]) e.box(b.brick, z - 0.2, z + 0.2, -1, 11.7, 0.22, PIER);
  e.rect(b.glass, 33.4, 39.6, 0.1, 2.75, DEEP, 0.04); e.glaze(33.5, 36.6, 0.1, 2.7, { panes: 3, bars: [1.4], frame: ALU, glass: VISION, out: 0.06 }); e.box(b.trim, 33.1, 40, 2.8, 3.55, 0.4, SOFT);
  // Lower hall and the greenhouse behind it
  windows(S(84.2), about([51.2, 66, 69.7], 1.7), 8.9, 11, { ...FRAME, bars: [10.4] }, SOFT); for (const y of [1, 4.9]) windows(S(84.2), about([66, 69.7], 1.7), y, y + 2.1, { ...FRAME, bars: [y + 1.5] }, SOFT); q.box(b.brick, B1.low, -3, 8.2, BRICK, { ...top, rise: 0.1 });
  const { prow } = B1, house: Vec2[] = [[46.9, 96], ...prow, [72.8, 96]], base = color(0x9a917f), white = color(0xd4d6d4);
  q.solid(b.panel, house, -3, 2.5, base, { roof: null }); q.solid(b.trim, house, 2.5, 3.5, white, { roof: null }); q.solid(b.glass, house, 3.5, 7.2, VISION, { roof: null });
  const peaks = [50, 56.5, 63, 69.3], valley = [46.9, 53.3, 59.8, 66.2, 72.8];
  peaks.forEach((x, i) => { const [l, r] = [valley[i], valley[i + 1]];
    q.plane(b.glass, [[l, 7.2, 96], [l, 7.2, 109.4], [x, 8.25, 112.2], [x, 8.25, 96]], color(0x86a9b3)); q.plane(b.glass, [[r, 7.2, 109.4], [r, 7.2, 96], [x, 8.25, 96], [x, 8.25, 112.2]], color(0x7a9da8));
    // The glass of the front runs up into each gable
    b.glass.tri(q.p(l, 7.2, 109.4), q.p(x, 7.2, 112.2), q.p(x, 8.25, 112.2), VISION); b.glass.tri(q.p(x, 7.2, 112.2), q.p(r, 7.2, 109.4), q.p(x, 8.25, 112.2), VISION);
    for (const [u, s] of [[l, 109.4], [r, 109.4]] as Vec2[]) q.bar([u, 7.2, s], [x, 8.25, 112.2], 0.08, white); q.bar([x, 8.25, 96], [x, 8.25, 112.2], 0.07, white); q.bar([x, 3.5, 112.2], [x + 0.001, 8.2, 112.2], 0.06, white);
    for (let z = 98; z < 109; z += 2.3) { q.bar([l, 7.22, z], [x, 8.27, z], 0.035, white); q.bar([x, 8.27, z], [r, 7.22, z], 0.035, white); }
  });
  q.along([[46.9, 109.4], ...prow.slice(1)], (f, len) => { for (const y of [4.6, 5.7, 7.15]) f.rect(b.trim, 0, len, y - 0.05, y + 0.05, white, 0.03); f.rect(b.trim, len / 2 - 0.05, len / 2 + 0.05, 3.5, 7.7, white, 0.03); f.rect(b.trim, 0, 0.09, 3.5, 7.2, white, 0.04); });
  for (const f of [E(72.8), W(46.9)]) { for (let z = 96; z < 109.6; z += 1.2) f.rect(b.trim, z - 0.04, z + 0.04, 3.5, 7.2, white, 0.03); f.rect(b.trim, 96, 109.4, 7.1, 7.3, white, 0.04); }
  q.box(b.glass, [50, 96.1, 69.4, 103.1], 7.4, 9.9, color(0x7fa3ae), { roof: null }); for (let i = 0; i < 3; i++) { const l = 50 + i * 6.47, r = l + 6.47, m = l + 3.23; q.plane(b.glass, [[l, 9.9, 96.1], [l, 9.9, 103.1], [m, 11.25, 103.1], [m, 11.25, 96.1]], color(0x86a9b3)); q.plane(b.glass, [[r, 9.9, 103.1], [r, 9.9, 96.1], [m, 11.25, 96.1], [m, 11.25, 103.1]], color(0x7a9da8)); for (const z of [96.1, 103.1]) { q.bar([l, 9.92, z], [m, 11.27, z], 0.07, white); q.bar([m, 11.27, z], [r, 9.92, z], 0.07, white); } b.glass.tri(q.p(l, 9.9, 103.1), q.p(r, 9.9, 103.1), q.p(m, 11.25, 103.1), color(0x7fa3ae)); b.glass.tri(q.p(r, 9.9, 96.1), q.p(l, 9.9, 96.1), q.p(m, 11.25, 96.1), color(0x7fa3ae)); S(103.1).rect(b.trim, l - 0.05, l + 0.05, 8, 9.9, white, 0.03); }
  S(103.1).rect(b.trim, 50, 69.4, 9.82, 9.95, white, 0.03); S(103.1).rect(b.trim, 50, 69.4, 9, 9.08, white, 0.03);
  // Plant
  q.box(b.panel, B1.plant, 11.8, 13.65, CHARCOAL, { roof: TAR, coping: BLACK, rise: 0.08 }); for (const [z, y] of [[22.5, 11.9], [31.5, 11.9], [46.8, 13.7], [53.2, 13.7], [61, 13.7], [67.8, 13.7], [77, 13.7]]) { q.box(b.panel, [57.5, z, 63.2, z + 3.4], y, y + 0.95, DUCT, { roof: DUCT, under: DUCT }); N(z).louver(57.8, 62.9, y + 0.12, y + 0.83); S(z + 3.4).louver(57.8, 62.9, y + 0.12, y + 0.83); } q.box(b.panel, [52.8, 27, 53.5, 74], 12.4, 13.2, DUCT, { roof: DUCT, under: DUCT }); for (let z = 29; z < 74; z += 8.8) q.box(b.trim, [53, z - 0.12, 53.3, z + 0.12], 11.8, 12.4, CHARCOAL, { roof: null });
  q.entrances(B1_, (f, at, y, { width }) => { if (f.side === "E") { const lawn = width === 2; f.door(at, y, width, { col: color(lawn ? 0xd8ccaa : 0xb2a78a), glass: lawn ? 0 : 0.4, h: 2.15 }); if (!lawn) f.box(b.trim, at - width / 2 - 0.3, at + width / 2 + 0.3, y + 2.35, y + 2.55, 0.7, SOFT); } else glassDoors(f, at, y, width, { top: y + 2.6 }); });
}

export function buildScienceTeaching(q: Quarter): void {
  const { b } = q, { N, S, E, W } = sides(q), BRICK = color(0xd9ac74), ZINC = color(0x64676e), ENAMEL = color(0xaebfc0), GREY = color(0x89999a), BLUE = color(0x3f5e83), CLARET = color(0x935441), top = { roof: TAR, coping: ALU, rise: 0.12 };
  // Glazed ground floor behind the slanting front
  q.solid(b.panel, STC.hall, -3, STC.soffit, DARK, { roof: null }); q.along(([[-18, 51.2], [-18, 60.8], [-7.9, 66.6], [-4.8, 68.6], [10.6, 79.4], [23.4, 79.4]] as Vec2[]), (f, len) => { f.glaze(0.05, len - 0.05, 0.12, 5, { panes: Math.max(1, Math.round(len / 1.15)), bars: [3.6], rim: 0, frame: ALU, glass: VISION, out: 0.03 }); f.rect(b.panel, 0, len, -1.5, 0.12, CONCRETE_WARM, 0.03); });
  // The next storey is a patchwork of panels round one strip of glass
  q.solid(b.panel, STC.front, STC.soffit, 9.55, ENAMEL, { roof: TAR, coping: ALU, rise: 0.1, under: SOFT }); q.box(b.panel, [23.4, 46, 40.8, 85.4], STC.soffit, 9.55, ENAMEL, { roof: null });
  const patch = (f: Face, len: number, seed: number) => { const n = Math.max(1, Math.round(len / 1.1)), w = len / n, tone = [SOFT, GREY, ENAMEL, PEARL, DEEP]; for (let i = 0; i < n; i++) { const k = (i * 7 + seed * 3) % 11; f.rect(b.panel, w * i, w * (i + 1), 5.2, 6.4, tone[k % 4], 0.03); f.rect(k === 4 ? b.glass : b.panel, w * i, w * (i + 1), 7.75, 9.5, k === 4 ? DEEP : tone[(k + 1) % 4], 0.03); f.box(b.trim, w * i - 0.03, w * i + 0.03, 5.2, 9.5, 0.08, ALU); } ribbon(f, 0, len, 6.45, 7.7, 1.1, { out: 0.04, rim: 0, frame: ALU }); };
  q.along([[-18, 51.2], [-18, 61.5], [-7.6, 67.4], [-4.6, 69.7], [19.6, 86.1], [33.8, 86.1]], (f, len, i) => { if (i) patch(f, len, i); else { f.rect(b.panel, 0, len, 5.1, 9.6, ZINC, 0.04); windows(f, [[0.4, 0.85], [2.4, 3], [5, 5.6], [7.3, 7.9]], 6.4, 8.1, { panes: 1, frame: ALU, out: 0.06 }); } });
  // Tower: zinc to the north and west, pale panels to the east, glass bays to the south
  q.solid(b.panel, STC.tower, STC.frontRoof, 23.1, ZINC, top); for (const box of STC.steps) q.box(b.panel, box, STC.frontRoof, 18.9, ZINC, { roof: TAR, coping: ALU, rise: 0.12 });
  for (const [y, at] of [[15.2, [-9, -5.2, -1.3, 2.6, 6.4, 10.2, 14.1, 18, 21.9, 25.7]], [19.6, [-9, -5.2, -1.3, 2.6, 14.1, 18, 21.9, 25.7]]] as [number, number[]][]) at.forEach((x, i) => windows(N(46), [[x - 0.7 - (i % 2) * 0.2, x + 0.7 + (i % 2) * 0.2]], y, y + 1.9, { panes: 2, bars: [y + 1.45], frame: ALU }));
  for (const y of [10.8, 15.2]) windows(W(-18), [[51.8, 52.3], [53.2, 53.85], [55.9, 56.35], [57.1, 57.75]], y, y + 1.7, { panes: 1, frame: ALU });
  const bay = (f: Face, a: number, c: number, high: number) => { f.rect(b.panel, a, c, 9.7, high, ENAMEL, 0.03); for (const y of [9.7, 14, 18.3]) if (y < high - 1) f.rect(b.panel, a, c, y - 0.9 < 9.7 ? 9.7 : y - 0.9, y, GREY, 0.045); for (const y of [10.7, 15.1, 19.5]) if (y + 2 < high) ribbon(f, a + 0.1, c - 0.1, y, y + 2.1, 1.15, { frame: ALU, rim: 0, out: 0.06 }); for (const s of [a, c]) f.box(b.panel, s - 0.14, s + 0.14, 9.7, high, 0.35, ZINC); f.box(b.panel, a, c, high - 0.2, high, 0.35, ZINC); };
  STC.steps.forEach(([x0, , x1, z1]) => bay(S(z1), x0 + 0.15, x1 - 0.15, 18.9)); bay(S(84.2), 19.95, 28.7, 23.1);
  for (const [z, a, c] of [[59.2, -18, 0.8], [65.2, 0.8, 10.2], [70.5, 10.2, 19.8]]) { S(z).rect(b.panel, a, c, 18.95, 23.1, SOFT, 0.03); if (a > -10 || c > 0) S(z).louver((a + c) / 2 + 0.5, (a + c) / 2 + 4, 20, 22); } W(-18).rect(b.panel, 51.3, 59.1, 18.6, 23.1, SOFT, 0.03); W(-18).louver(51.6, 55.2, 18.9, 20.8);
  { const f = S(85.4), tone = [SOFT, GREY, VISION, ENAMEL, SOFT, VISION, GREY]; for (let r = 0; r < 6; r++) for (let i = 0; i < 4; i++) f.rect(r % 2 ? b.glass : b.panel, 28.8 + i * 1.25, 30.05 + i * 1.25, 9.7 + r * 2.23, 11.93 + r * 2.23, r % 2 ? VISION : tone[(i * 3 + r * 5) % 7 === 2 ? 3 : (i * 3 + r * 5) % 7 === 5 ? 1 : (i * 3 + r * 5) % 7], 0.04); }
  const e = E(40.8); e.rect(b.panel, 46.1, 85.1, 13.6, 23, ENAMEL, 0.03); for (const y of [15.1, 19.5]) windows(e, [[62, 62.9], [65.2, 68.2], [70.7, 74.1], ...(y > 16 ? [[76.5, 78.3]] as Span[] : []), [80.6, 82.8]], y, y + 2.1, { frame: ALU, bars: [y + 1.55], out: 0.05 }); for (const y of [17.6, 18.5, 22]) e.rect(b.trim, 46.1, 85.1, y - 0.03, y + 0.03, GREY, 0.04);
  // Brick stair towers
  STC.towers.forEach(box => q.box(b.brick, box, -3, 24.2, BRICK, { roof: TAR, coping: CHARCOAL, rise: 0.14 })); const slot = W(-20); slot.glaze(48.6, 50.5, 0.4, 23.8, { panes: 2, bars: [2.6, 5, 7.5, 9.5, 12, 14.2, 16.4, 18.6, 21], frame: ALU, glass: VISION }); for (const y of [5, 9.5, 14.2, 18.6]) slot.rect(b.panel, 48.6, 50.5, y, y + 0.35, SOFT, 0.08); slot.door(47.5, q.ground(-20.8, 47.5), 2, { col: BLUE, glass: 0, h: 2.4 });
  // Atrium between this building and Biology 2, and its tall end over the walk
  q.box(b.panel, STC.atrium, -3, 11.9, BRICK, { roof: null }); q.box(b.panel, STC.atrium, 11.9, 13.5, color(0x7c8b8a), { roof: null }); skylight(q, STC.atrium, 13.4, 13.6, 1.5); q.box(b.brick, STC.court, -3, 11.9, BRICK, { roof: null }); q.box(b.panel, STC.court, 11.9, 13.5, color(0x7c8b8a), { roof: null }); skylight(q, STC.court, 13.4, 13.6, 1.5);
  W(-18.4).glaze(40.3, 45.8, 0.1, 13.2, { panes: 5, bars: [2.8, 5.2, 7.7, 9.6, 12], frame: ALU, glass: VISION }); q.box(b.panel, STC.porch, 3.5, 3.95, CHARCOAL, { roof: CHARCOAL, under: SOFT }); for (const [x, z] of [[-26, 40.6], [-26, 50.4]]) { q.post(x, z, -1, 3.6, 0.1, ALU, 8); q.post(x, z, -1, 0.5, 0.22, CONCRETE_WARM, 10); }
  // Loading side in brick, and the corner towards the garden: a dark top over a recessed blue ground floor
  q.box(b.brick, STC.garage, -3, 5.25, BRICK, { roof: TAR, coping: ALU, rise: 0.1 }); q.box(b.brick, STC.shed, -3, 5.25, BRICK, { roof: TAR, coping: ALU, rise: 0.1 }); const yard = S(89.3); yard.shutter(24.6, 28.5, q.ground(26.5, 90), 3.9, color(0xa9b0ac)); yard.door(30.5, q.ground(30.5, 90), 1.1, { col: SOFT, glass: 0, h: 2.2 }); yard.louver(32, 33.6, 2, 3.6);
  { const f = W(33.9), y = q.ground(33.2, 92); f.door(90.1, q.ground(33.2, 90.1), 1, { col: GREY, glass: 1, h: 2.4 }); for (const [a, c] of [[91, 93.12], [93.36, 95.48]]) { f.glaze(a, c, y + 0.45, 2.75, { panes: 2, frame: SOFT, glass: VISION }); f.rect(b.panel, a, c, y, y + 0.45, SOFT, 0.04); } }
  q.box(b.panel, [40.8, 84.2, 47, 93.8], -3, 9.6, SOFT, { roof: TAR, coping: ALU, rise: 0.12 }); S(93.8).glaze(41, 46.9, 0.15, 9.3, { panes: 6, bars: [2.4, 4.9, 5.6, 7], frame: ALU, glass: VISION }); S(93.8).rect(b.panel, 41, 46.9, 4.95, 5.6, ENAMEL, 0.07); q.box(b.panel, [47, 84.2, 53.4, 93.4], -3, 5.1, BLUE, { roof: null }); q.box(b.brick, [47, 84.2, 53.4, 93.8], 5.1, 9.6, CLARET, { roof: TAR, coping: ALU, rise: 0.12, under: SOFT }); 
  q.entrances(STC_, (f, at, y, { width, at: [, z] }) => { glassDoors(f, at, y, width, { top: y + (z > 90 ? 2.35 : 2.8) }); if (z > 90) f.box(b.trim, at - 1.85, at + 1.8, y + 2.75, y + 3.1, 0.5, CHARCOAL); });
  covered(q, { ...STC_BRIDGE, foot: [STC_BRIDGE.foot, STC_BRIDGE.foot], top: [STC_BRIDGE.top, STC_BRIDGE.top] }, { side: ENAMEL, post: ALU, roof: TAR, from: 0.24, upto: 0.76, count: 14 });
}

export function buildEarthSciences(q: Quarter): void {
  const { b } = q, { N, S, E, W } = sides(q), MASONRY = color(0xd6b080), PEBBLE = color(0x97968a), COPE = color(0x8f9187), FRAME = { panes: 2, frame: SOFT, glass: VISION }, sills = [-1.9, 2.15, 6.15];
  q.solid(b.brick, ESC.ground, -6, ESC.soffit, MASONRY, { roof: null }); q.solid(b.brick, ESC.ground, ESC.soffit, 9.05, MASONRY, { roof: TAR, coping: ALU, rise: 0.15, under: SOFT }); q.box(b.brick, ESC.west, ESC.soffit, 9.05, MASONRY, { roof: TAR, coping: ALU, rise: 0.15, under: SOFT }); q.box(b.brick, ESC.foot, -6, ESC.soffit, MASONRY, { roof: null });
  const strips = (f: Face, at: number[]) => { for (const c of at) { const low = f.base(c, 0.6); f.box(b.panel, c - 1.05, c + 1.05, low - 0.6, 9.3, 0.1, PEBBLE); f.box(b.panel, c - 1.05, c + 1.05, 9.05, 9.95, 0.1, PEBBLE, -0.35); for (const y of sills) if (y + 1.4 > low) f.glaze(c - 0.92, c + 0.92, Math.max(y, low + 0.06), y + 2.25, { ...FRAME, bars: [y + 1.65], out: 0.14 }); } };
  const pilasters = (f: Face, at: number[]) => { for (const c of at) f.box(b.brick, c - 0.16, c + 0.16, f.base(c, 0.6) - 0.5, 9.05, 0.24, MASONRY); };
  const east = [-35.8, -32.6, -27.7, -24.6, -20.2, -17.2, -6.8, -1.2, 1.9, 7.1, 10.2, 15.4, 18.6, 23.9, 27.1, 32.1, 35.4, 45.1, 48.2, 52.1], west = [-35.9, -31.4, -27.1, -21.8, -17.6, -7.9, -1.6, 1.5, 6.9, 9.9, 15.2, 18.5, 23.7, 27.1, 49.2, 52.9];
  strips(E(123.1), east); strips(W(95.3), west); strips(S(54.8), [98.2, 101.5, 106.6, 109.8, 115.1, 118.3]);
  pilasters(E(123.1), [-30.2, -22.4, -9.2, -4.9, 4.4, 12.8, 21.2, 29.5, 37.1, 43.5, 46.7, 54.4]); pilasters(W(95.3), [-34, -29.4, -24.4, -20, -5.6, 0, 8.4, 16.9, 25.4, 47.8, 51.1]); pilasters(S(54.8), [99.9, 108.2, 116.7]);
  for (const [f, a, c] of [[E(123.1), -38.2, 54.7], [W(95.3), -38.2, 29.6], [S(54.8), 95.4, 123], [N(-38.3), 95.4, 123]] as [Face, number, number][]) f.box(b.panel, a, c, -2.75, -2.4, 0.12, COPE);
  // Recessed way in on the garden side, the stair on the east side and its bay over the lane
  const inn = W(96.6); inn.glaze(-15.1, -9.6, 0.4, 8.6, { panes: 5, bars: [2.1, 4.4, 6.4], frame: SOFT, glass: VISION }); inn.rect(b.panel, -15.1, -9.6, 4.6, 6.2, SOFT, 0.07); inn.glaze(-15.1, -9.6, -2.5, 0.2, { panes: 5, frame: SOFT, glass: VISION });
  const stair = E(123.1); stair.box(b.panel, 38, 41.6, -2.6, 9.1, 0.16, SOFT); for (const y of [-1.8, 2.3, 6.3]) stair.glaze(38.5, 41.1, y, y + 2.3, { panes: 2, bars: [y + 1.7], frame: SOFT, glass: DEEP, out: 0.2 });
  q.box(b.panel, ESC.bay, 0.6, 9.25, PEBBLE, { roof: TAR, coping: ALU, rise: 0.08, under: SOFT }); for (const y of [2.8, 6.9]) windows(E(125.9), about([-12.6], 2.1), y, y + 1.2, FRAME, SOFT); for (const y of [1.2, 5.1]) E(125.9).rect(b.trim, -15.5, -9.6, y - 0.08, y + 0.08, SOFT, 0.04); for (const [x, z] of ESC.posts) q.box(b.panel, [x - 0.17, z - 0.17, x + 0.17, z + 0.17], -4.5, 0.7, SOFT, { roof: null }); E(123.1).glaze(-15.4, -9.7, -2.4, 0.3, { panes: 5, bars: [-1.35], frame: SOFT, glass: VISION });
  // West wing on slender posts
  for (const f of [N(29.7), S(47)]) { for (const y of [2.1, 6.1]) windows(f, about([74.6, 78.2, 81.9, 85.6, 89.2, 92.9], 3), y, y + 2.3, { panes: 4, bars: [y + 1.65], frame: SOFT, glass: VISION }, SOFT); f.box(b.panel, 72.3, 95.2, 1.05, 1.75, 0.16, COPE); for (const y of [4.95, 8.9]) f.box(b.panel, 72.6, 94.9, y - 0.12, y + 0.08, 0.1, COPE); for (const x of [76.4, 80.1, 83.7, 87.4, 91.1]) f.box(b.panel, x - 0.14, x + 0.14, 1.3, 9.2, 0.24, COPE); }
  for (const x of [82.2, 88.9]) for (const z of [31.5, 45.2]) q.box(b.panel, [x - 0.24, z - 0.24, x + 0.24, z + 0.24], -5.5, 1.2, SOFT, { roof: null });
  // Plant with louvred sides and three pairs of stacks
  for (const box of ESC.plant) { q.box(b.panel, box, 9.05, 10.75, DUCT, { roof: SOFT, coping: ALU, rise: 0.08 }); const [l, n, r, o] = box; for (const f of [W(l), E(r)]) for (let y = 9.5; y < 10.6; y += 0.32) f.rect(b.trim, n + 0.3, o - 0.3, y, y + 0.1, CHARCOAL, 0.03); }
  q.box(b.panel, ESC.loft, 9.05, 10.85, SOFT, { roof: SOFT, coping: ALU, rise: 0.08 }); q.box(b.panel, ESC.stacks, 10.8, 13.8, color(0xa5a493), { roof: SOFT }); for (const f of [N(ESC.stacks[1]), S(ESC.stacks[3])]) f.louver(98.9, 102.6, 11.2, 13.4); for (const z of [23.2, 26.4, 29.6]) for (const x of [115.2, 118]) { q.post(x, z, 9, 11.4, 0.5, BLACK, 12); q.post(x, z, 11.3, 13.8, 0.62, DUCT, 14); q.post(x, z, 13.7, 14, 0.72, SOFT, 14); }
  q.entrances(ESC_, (f, at, y, { width, face }) => { if (at > 30) { f.glaze(35.4, 38.1, y + 0.3, y + 2.4, { panes: 3, bars: [y + 1.1], frame: SOFT, glass: DEEP }); f.glaze(38.1, 41.9, y + 0.05, y + 2.45, { panes: 3, frame: SOFT, glass: VISION }); }
    glassDoors(f, at, y, width, { top: y + 2.4, frame: SOFT }); if (face === "W" && at < 0) q.box(b.trim, [95, -15.5, 96.6, -9.5], y + 2.5, y + 2.68, SOFT, { roof: SOFT, under: SOFT }); });
}

export function buildChemistryTwo(q: Quarter): void {
  const { b } = q, { N, S, E, W } = sides(q), MASONRY = color(0xcfa87c), CONCRETE = color(0xaaa494), DUSK = color(0x595a58), SHADE = color(0x7d8383), top = { roof: TAR, coping: CHARCOAL, rise: 0.12 };
  q.solid(b.brick, C2.main, C2.porchTop, 9.95, MASONRY, { ...top, under: SHADE }); q.solid(b.brick, cutPorch(C2.main), -6, C2.porchTop, MASONRY, { roof: null });
  // Porch in the south corner: a pillar, a low wall towards the lawn and glazed doors at the back
  { const [x0, z0, x1, z1] = C2.porch; q.along([[x0, z1], [x0, z0], [x1, z0]], (f, len) => f.rect(b.panel, 0, len, -6, C2.porchTop, CONCRETE, 0.02)); q.box(b.panel, [x1 - 0.7, z1 - 1, x1, z1], -6, C2.porchTop, CONCRETE, { roof: null }); q.box(b.trim, [x1 - 0.75, z1 - 1.05, x1 + 0.05, z1 + 0.05], -1.76, -1.64, DUSK, { roof: DUSK, under: DUSK }); q.box(b.panel, [x0 - 0.1, z1 - 0.3, x1 - 0.6, z1], -6, -1.74, CONCRETE, { roof: CONCRETE }); }
  q.box(b.brick, C2.sill, -6, 1.5, MASONRY, { ...top, rise: 0.06 }); q.solid(b.brick, C2.west, -6, 5.75, MASONRY, { ...top, rise: 0.1 }); q.box(b.panel, C2.east, -6, 1.4, CONCRETE, { ...top, coping: color(0x3f7560), rise: 0.1 });
  C2.towers.forEach(t => { q.box(b.panel, t, -6, 14.1, CONCRETE, { roof: TAR, coping: CHARCOAL, rise: 0.1 }); const [l, n, r, o] = t; q.box(b.panel, [(l + r) / 2 - 0.6, (n + o) / 2 - 0.7, (l + r) / 2 + 0.6, (n + o) / 2 + 0.7], 14.1, 14.8, DUCT, { roof: DUCT }); for (const f of [N(n), S(o)]) for (const y of [2.8, 5, 8.4, 11.8]) f.rect(b.trim, l, r, y - 0.02, y + 0.02, DUSK, 0.02); });
  q.box(b.panel, [133.2, -82.5, 138.8, -72], 9.95, 11.6, CONCRETE, top); q.box(b.panel, [113.3, -83, 119.8, -72.4], 9.95, 11.6, CONCRETE, top);
  q.box(b.panel, C2.loft, 9.95, 15.5, CONCRETE, { ...top, rise: 0.14 }); q.box(b.panel, C2.spur, 9.95, 15.5, CONCRETE, { ...top, rise: 0.14 }); for (const [a, c] of [[120.8, 126], [127, 132.2], [140.4, 145.6], [147.2, 152.4]]) N(C2.loft[1]).louver(a, c, 13.1, 14.2); for (const f of [E(C2.loft[2]), W(C2.loft[0])]) f.louver(-69.2, -60.6, 11.7, 15);
  q.box(b.panel, [124, -67.4, 152, -66.4], 15.9, 16.4, DUCT, { roof: DUCT, under: DUCT }); for (const [x, z, r] of [[122.6, -63.5, 0.7], [125.4, -61.4, 1.1], [147, -61.6, 1.1], [150.8, -64, 0.7], [144.4, -69.4, 0.6]]) q.post(x, z, 15.4, 16.9, r, DUSK, 14); for (const [x, z] of [[120.6, -66], [145, -65.4], [148.6, -69.6]]) q.box(b.panel, [x, z, x + 3, z + 2.2], 15.5, 16.8, DUCT, { roof: DUCT }); for (let i = 0; i < 4; i++) q.post(134.9 + i * 0.95, -74.6, 15.4, 19 + i * 0.25, 0.27, ALU, 10);
  // Strips of windows, storey by storey
  const strip = (f: Face, a: number, c: number, y0: number, y1: number) => { ribbon(f, a, c, y0, y1, 1.15, { frame: DARK }); f.box(b.trim, a - 0.1, c + 0.1, y0 - 0.12, y0 - 0.02, 0.1, CONCRETE); };
  const n1 = N(-88.1), n2 = N(-84.9), s1 = S(-52), w1 = W(103.5), w2 = W(97.1), w3 = W(99.4), w4 = W(95.3);
  for (const [y0, y1] of [[6.6, 7.8], [2.7, 3.95]]) { strip(n1, 104.9, 112.4, y0, y1); strip(n1, 139.2, 146.8, y0, y1); strip(n2, 148.4, 154.8, y0, y1); strip(s1, 120.4, 132.9, y0, y1); strip(s1, 138.9, 144.6, y0, y1); } strip(n1, 119.9, 133, 6.9, 7.6); strip(n1, 125.4, 132.8, 2.8, 3.45);
  for (const f of [n1, s1, E(160.6), w1, w2, w4, S(-48.5)]) { const [a, c] = f === n1 ? [103.6, 148.1] : f === s1 ? [120.3, C2.porch[0]] : f.side === "E" ? [-81.9, C2.porch[1]] : f === w1 ? [-88, -70.6] : f === w2 ? [-70.4, -57.9] : f === w4 ? [-57.7, -48.7] : [99.5, 120.1]; f.rect(b.panel, a, c, -6, f === s1 ? 0.6 : -0.6, CONCRETE, 0.02); }
  n1.glaze(104.6, 113.2, -2.1, 0.5, { panes: 8, frame: DARK, glass: VISION, out: 0.05 }); w1.glaze(-87.5, -70.8, -2.1, 0.4, { panes: 14, frame: DARK, glass: VISION, out: 0.05 }); n1.glaze(119.9, 133, -1, 0.1, { panes: 11, frame: DARK, glass: VISION, out: 0.05 }); n1.glaze(128.5, 132.6, -2.1, 0.1, { panes: 4, frame: DARK, glass: VISION, out: 0.06 }); n1.glaze(140.9, 146.9, -2.4, 0.4, { panes: 6, frame: DARK, glass: VISION, out: 0.05 });
  strip(w1, -86.7, -70.8, 6.8, 7.55); strip(w1, -86.7, -70.8, 2.55, 3.8); strip(w3, -68.1, -58.1, 7.4, 8); strip(w3, -57.7, -48.8, 7.5, 8); strip(w2, -70.2, -58.1, 2.5, 3.9); strip(w4, -57.4, -48.8, 2.5, 4.1); w2.glaze(-70.2, -58.1, -1.1, -0.6, { panes: 10, frame: DARK, glass: VISION, out: 0.05 }); w4.glaze(-57.4, -48.9, -2.2, -0.3, { panes: 8, frame: DARK, glass: VISION, out: 0.05 });
  s1.glaze(138.9, 144.6, -2, 0.4, { panes: 5, frame: DARK, glass: VISION, out: 0.05 }); s1.glaze(150.3, 155.7, -1.4, 0.5, { panes: 5, frame: DARK, glass: VISION, out: 0.05 }); windows(E(156), [[-84.4, -82.4]], 5.7, 7.8, { panes: 2, bars: [6.9], frame: DARK }); E(163.2).louver(-73.4, -68.5, -0.4, 0.3);
  // The grey foot of the wall under the bridge
  { const f = N(-82); f.rect(b.panel, 156, 160.6, -6, 1.4, CONCRETE, 0.02); f.box(b.trim, 156, 160.6, 1.38, 1.5, 0.1, CHARCOAL); f.louver(158.8, 161.8, 0.05, 0.75); }
  // Loading doors, tank and pipes on the yard side
  s1.rect(b.panel, 120.4, 129.7, -4, 1, CONCRETE, 0.03); for (const [a, c] of [[122.4, 125.6], [125.9, 129.1]]) { s1.shutter(a, c, q.ground((a + c) / 2, -51), 0.35, a < 123 ? DUCT : DUSK); s1.rect(b.glass, a + 0.2, c - 0.2, -0.9, -0.55, VISION, 0.12); } s1.box(b.trim, 122, 129.5, 0.45, 0.75, 0.3, BLACK);
  q.box(b.panel, C2.dock, -6, 1.5, CONCRETE, { ...top, rise: 0.06 }); S(C2.dock[3]).door(131.6, q.ground(131.6, -48.8), 2.2, { col: BLACK, glass: 0, h: 2.9 });
  { const [x, z, r] = C2.silo; q.post(x, z, q.ground(x, z) - 0.3, 9.9, r, SOFT, 16); q.post(x, z, 9.9, 10.35, r * 0.7, SOFT, 16); for (const [k, u] of [[0, -51.2], [1, -50.55]]) for (let i = 0; i < 6 - k; i++) q.post(145.5 + k * 0.27 + i * 0.55, u, -4, 5.4, 0.11, ALU, 8);
    q.box(b.panel, [145, -52, 149, -49.9], -4, q.ground(147, -49.6) + 0.18, CONCRETE, { roof: CONCRETE }); for (const y of [1.4, 5.1]) q.box(b.trim, [145.2, -50.42, 148.6, -50.3], y, y + 0.14, SOFT, { roof: SOFT, under: SOFT });
    // Rails round the feet of both
    for (const [l, r, o] of [[134.6, 138.9, -48.9], [144.7, 149.6, -49.2]]) for (const [s, t] of [[[l, -51.9], [l, o]], [[l, o], [r, o]], [[r, o], [r, -51.9]]] as [Vec2, Vec2][]) addRail(b, q.at(...s), q.at(...t), q.floor + q.ground(s[0], s[1] + 0.3), q.floor + q.ground(t[0], t[1] + 0.3), 1, DUSK, 1.1, 0.03); }
  // Bridge to Earth Sciences
  q.box(b.brick, C2.bridge, 1.6, 8.5, MASONRY, { roof: TAR, coping: ALU, rise: 0.1 }); q.box(b.panel, [C2.bridge[0] - 0.1, C2.bridge[1], C2.bridge[2] + 0.1, C2.bridge[3]], 0.8, 2.1, SHADE, { roof: null });
  // Canopy over the doors on both sides of the lane
  q.box(b.panel, C2.awning, 0.55, 0.85, CONCRETE, { roof: SOFT, under: SOFT }); for (const z of [-48, -46.75, -45.1, -43.45, -41.8, -40.15, -38.75]) q.box(b.panel, [105.9, z - 0.11, 111.3, z + 0.11], 0.08, 0.56, SOFT, { roof: null, under: SOFT }); for (const [x, z] of C2.posts) { q.post(x, z, -4, 0.56, 0.3, SOFT, 14); q.post(x, z, -4, -1.75, 0.34, CONCRETE, 14); } S(-48.5).glaze(108.8, 110.6, -2.5, 0.05, { panes: 2, bars: [-1.5], frame: DARK, glass: VISION }); for (const f of [W(C2.bridge[0]), E(C2.bridge[2])]) for (const [y0, y1] of [[2.4, 3.6], [6.2, 7.5]]) ribbon(f, -48.4, -38.1, y0, y1, 0.95, { frame: DARK });
  q.entrances(C2_, (f, at, y, { width }) => { if (width === 1.3) f.door(at, y, width, { col: BLACK, glass: 0, h: 2.15 }); else glassDoors(f, at, y, width, { top: y + 2.6, frame: DARK, side: width === 2 ? 0.7 : 0 }); });
}
