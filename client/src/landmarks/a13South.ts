import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { HH, PAS, SCH } from "../a13Plans";
import { site } from "../a05Site";
import { color } from "./a05Shell";
import { addRoofCoping } from "./eastShared";
import { BLACK, glassDoor, Hall, LOUVER, PANE, SASH, TINT, windows, type Span } from "./a13Kit";
import { pitch, ROOF, type Face } from "./a14Kit";

// PAS, Hagey Hall and South Campus Hall (A13).

const DEEP = -5;
const split = (s: string): Span[] => s.trim().split(/\s+/).map(t => t.split(":").map(Number) as Span);

/** PAS: a wide base, a brick wing on the north and a pale tower round an open court. */
export function buildPAS(m: Hall): void {
  const { b } = m, brick = color(0x7d5340), pale = color(0xb3a78f), rim = color(0x8f8570), dark = color(0x5a5550), deck = color(0x8f8b82), { first, second, roof } = PAS;
  const sash = color(0x3b4447), glass = PANE, trim = (ring: Vec2[], y: number, col = rim) => addRoofCoping(b.trim, ring.map(p => site(...p)), m.floor + y, 0.12, 0.3, col);
  // The base is brick on the north and west, and pale to the south
  const base = PAS.base, east = base.findIndex(([x, z]) => x === -38.2 && z === 424.9), west = base.findIndex(([x, z]) => x === -101.5 && z === 449.1);
  m.solid(b.brick, [...base.slice(0, east + 1), ...base.slice(west)], DEEP, first, brick, { roof: deck }); m.solid(b.panel, base.slice(east, west + 1), DEEP, first, pale, { roof: deck }); trim(base, first);
  m.solid(b.brick, PAS.wing, first, second, brick, { roof: ROOF }); trim(PAS.wing, second); m.solid(b.panel, PAS.lower, first, second, pale, { roof: deck }); trim(PAS.lower, second);
  // The court is open to the sky, so the tower's outline is cut through to it
  const { tower, court } = PAS, back = [...court].reverse(), i = tower.length - 1, j = back.findIndex(([x, z]) => x === -84.1 && z === 439.7);
  m.solid(b.panel, [...tower.slice(0, i + 1), ...back.slice(j), ...back.slice(0, j + 1), tower[i]], second, roof, pale, { roof: ROOF }); trim(tower, roof, dark); m.cap(b.trim, [-84.1, 439.7, -58.9, 466.3], second + 0.02, deck);
  m.solid(b.panel, PAS.stair, DEEP, roof + 0.05, pale, { roof: rim });
  for (const [box, top] of PAS.plant) { m.box(b.panel, box, second, top, pale, { coping: dark, rise: 0.1 }); if (top < 10) for (const s of ["N", "S"] as const) m.face(s, s === "N" ? box[1] : box[3]).louver(box[0] + 0.5, box[2] - 0.5, 7.9, 8.5); else m.face("N", box[1]).louver(box[0] + 0.5, box[2] - 0.5, top - 1, top - 0.35); }
  for (const z of [381.6, 391.7, 401.7]) { m.box(b.siding, [-67.8, z, -66.3, z + 3.5], second - 0.05, 6.75, dark); m.box(b.glass, [-67.7, z + 0.1, -66.4, z + 3.4], 6.75, 6.9, PANE); }
  /** Paired windows in dark frames, with a thin ledge over them. */
  const row = (f: Face, spans: string | Span[], y0: number, ledge = true) => { const h = y0 < 0 || y0 > 11 ? 1.25 : 1.28; for (const [a, c] of typeof spans === "string" ? split(spans) : spans) { f.glaze(a, c, y0, y0 + h, { panes: Math.max(2, Math.round((c - a) / 1.3)), frame: sash, glass, rim: 0.05 }); if (ledge) f.box(b.trim, a - 0.1, c + 0.1, y0 + h + 0.08, y0 + h + 0.16, 0.16, rim); } };
  const run = (from: number, step: number, count: number, width: number): Span[] => pitch(from, step, count).map(a => [a, a + width]), two = [7.45, 11.3];
  const N = m.face("N", 418.95), E = m.face("E", -38.2), S = m.face("S", 478.4), W = m.face("W", -98.4);
  for (const y of two) { row(N, run(-77.6, 3.07, 11, 2.6), y); row(E, run(425.5, 3.07, 11, 2.6), y); row(S, run(-78.1, 3.12, 9, 2.65), y); }
  row(W, run(426.8, 3.17, 10, 2.65), 7.45); row(W, run(425.1, 3.04, 11, 2.55), 11.3); row(m.face("W", -99.9), run(419.6, 3.05, 13, 2.6), 3.6); row(E, run(425.5, 3.07, 11, 2.6), 3.6);
  row(m.face("N", 419), "-99.4:-96.7 -92.4:-90 -89.5:-87.1", 3.6); row(m.face("N", 418.9), "-56.3:-53.6 -53.2:-50.5 -50.1:-47.4 -47:-44.3", 3.6); row(m.face("S", 480.6), run(-78.2, 3.13, 9, 2.7), 3.6);
  row(m.face("N", 424.6), "-91:-88.3 -87.8:-85 -84.6:-81.8", 11.3); row(m.face("N", 424.6), "-85.5:-81.8", 7.45); row(m.face("N", 422.6), "-95.5:-92", 11.3); row(m.face("N", 422.6), "-93.6:-91.9", 7.45); row(m.face("N", 424.5), "-98:-96.4", 7.45);
  for (const y of [3.6, ...two]) { row(m.face("E", -45.1), y < 4 ? "462:465" : "462:464.3 464.8:467.2", y); row(m.face("E", -44.1), y < 4 ? "469.3:473.3" : "469.3:472.8", y); row(m.face("S", 461.5), "-44.6:-40.7", y); }
  row(m.face("S", 482.1), run(-78.3, 3.071, 16, 2.6), -0.65); row(m.face("E", -29.1), "471.7:474.7 475.2:478.1 478.6:481.6", -0.65); row(m.face("W", -101.5), "449.5:452.3 452.8:455.6 456.1:458.9", -0.65);
  // Slanted walls
  const along = (p: Vec2, q: Vec2, y: number[], count: number, from: number, step: number, width: number) => { const { f } = m.slant(p, q); for (const h of y) row(f, run(from, step, count, width), h); };
  along([-87.2, 470], [-78.8, 478.4], two, 4, 0.5, 2.9, 2.4); along([-98.4, 458.6], [-89.2, 467.9], two, 4, 0.5, 3.1, 2.7); along([-87.8, 471.8], [-79, 480.6], [3.6], 4, 0.3, 3.05, 2.75); along([-99.9, 459.7], [-90.6, 469], [3.6], 4, 0.4, 3.25, 2.8); along([-87.6, 473.3], [-78.8, 482.1], [-0.65], 4, 0.4, 3.02, 2.6); along([-101.5, 459.4], [-92.3, 468.6], [-0.65], 4, 0.5, 3.1, 2.65);
  { const { f } = m.slant([-78.2, 419], [-81.3, 422.1]); for (const y of two) row(f, [[0.5, 3.9]], y); }
  // The two lower doors stand on both sides of the stair tower, at the foot of their stairs
  for (const [p, q] of [[[-93.1, 469.4], [-91.8, 470.7]], [[-89.9, 472.6], [-88.6, 473.9]]] as [Vec2, Vec2][]) m.slant(p, q).f.door(0.92, -1.82, 1.1, { h: 2.2, glass: 0.45, col: BLACK, frame: LOUVER });
  // A roof on two posts shelters the end of the footbridge at the north door
  m.box(b.panel, [-68.8, 361.2, -62.6, 365.3], 5.1, 5.42, pale, { under: pale, roof: rim, skip: "S" }); for (const x of [-68.9, -62.5]) m.post(x, 361.5, DEEP, 5.12, 0.16, pale, 8);
  // Court walls
  along([-73.7, 466.3], [-84.1, 455.8], two, 5, 0.4, 2.88, 2.4); along([-65, 439.7], [-58.9, 445.8], two, 3, 0.5, 2.72, 2.2);
  for (const y of two) { row(m.face("E", -84.1), run(440.1, 3.1, 5, 2.8), y); row(m.face("W", -58.9), run(446.3, 3.35, 6, 2.7), y); row(m.face("S", 439.7), run(-83.6, 3.1, 6, 2.65), y); row(m.face("N", 466.3), run(-73, 2.8, 5, 2.4), y); }
  // Brick wing: long strips of windows on three sides, and small paired windows in the base
  const strip = (f: Face, a: number, c: number, panes: number) => f.glaze(a, c, 3.4, 4.6, { panes, frame: sash, glass, rim: 0.05 });
  const wingN = m.face("N", 365.3), wingE = m.face("E", -54.5), wingW = m.face("W", -78.15); strip(wingN, -77.6, -67.9, 6); strip(wingN, -64.8, -55, 6); strip(wingW, 365.8, 404.3, 25); strip(wingW, 414.5, 416, 1);
  wingE.rect(b.trim, 365.8, 402.8, 3.38, 4.66, color(0x4d5b58), 0.03); for (const z of pitch(368, 3.085, 12)) wingE.glaze(z - 0.72, z + 0.72, 3.45, 4.6, { frame: sash, glass, rim: 0.03 }); m.face("E", -54.2).rect(b.trim, 407, 414.4, 3.38, 4.66, color(0x4d5b58), 0.03); for (const z of [408.7, 411.6]) m.face("E", -54.2).glaze(z - 0.72, z + 0.72, 3.45, 4.6, { frame: sash, glass, rim: 0.03 }); m.face("E", -56.7).glaze(415.8, 417.4, 3.5, 4.7, { panes: 2, frame: sash, glass });
  const small = (f: Face, at: number[]) => { for (const z of at) f.glaze(z - 0.8, z + 0.8, -0.65, 0.5, { panes: 2, frame: sash, glass, rim: 0.05 }); };
  small(wingW, [369.8, 372.75, 378.2, 381.7, 385.2, 388.7, 392.2, 395.7, 399.2, 402.7]); small(m.face("W", -101.5), [396.1, 399.4, 402.7]); small(m.face("W", -107.5), pitch(400.9, 3.4, 11)); small(m.face("N", 394.1), [-99.2, -95.4, -91.6]); small(m.face("N", 397.1), [-86]);
  m.doors("w43250606", (f, at, y, e) => e.width > 1.7 ? glassDoor(f, at, y, e.width, y + 2.55, BLACK) : f.door(at, y, e.width, { h: 2.2, glass: e.width > 1.2 ? 0.45 : 0.8, col: BLACK, frame: LOUVER }));
  for (const [s, line, at, y] of [["N", 422.6, -94.9, second], ["S", 439.7, -79.2, second], ["E", -45.1, 466.4, first], ["W", -78.15, 417.1, first], ["N", 403.2, -48.2, first]] as const) m.face(s, line).door(at, y, s === "N" && line === 403.2 ? 1.88 : 1.1, { h: 2.2, glass: 0.7, col: BLACK, frame: LOUVER });
}

/** Hagey Hall: brick with ribbon windows on the west, dark panels and glass on the east, and the theatre's blank fly tower. */
export function buildHagey(m: Hall): void {
  const { b } = m, brick = color(0x7c392e), panel = color(0x7d6350), pale = color(0xddd8c9), frame = color(0xd9d5c8), glass = color(0x5f7f82), sill = color(0xb8a58d), stone = color(0xc9c3b4), { first, second, terrace, roof } = HH;
  m.solid(b.brick, HH.ground, DEEP, second, brick, { roof: null }); m.solid(b.brick, HH.middle, second, terrace, brick, { roof: color(0x8f8b83), under: stone }); m.solid(b.brick, HH.upper, terrace, roof, brick, { coping: color(0x5a332c), rise: 0.12, under: stone });
  m.solid(b.brick, HH.hall, roof - 0.05, 15.8, brick, { coping: color(0x5a332c), rise: 0.1 }); m.solid(b.brick, HH.fly, roof - 0.05, 24.5, brick, { coping: color(0x5a332c), rise: 0.15 }); for (const [box, top] of HH.plant) m.box(b.brick, box, roof - 0.05, top, brick, { coping: color(0x5a332c), rise: 0.1 });
  /** Ribbon windows: a fixed light and a narrow dark one in turn, over a pale sill. */
  const ribbon = (f: Face, a: number, c: number, y0: number) => { const n = Math.max(1, Math.round((c - a) / 3.1)), step = (c - a) / n; f.glaze(a, c, y0, y0 + 1.32, { panes: Array.from({ length: n }, (_, i) => [a + step * i + 0.85, a + step * (i + 1)]).flat().slice(0, -1), frame: SASH, glass, rim: 0.05 }); f.box(b.trim, a - 0.05, c + 0.05, y0 + 1.38, y0 + 1.48, 0.12, sill); };
  const grand = (f: Face, a: number, c: number, y0: number, y1: number) => { const n = Math.max(2, Math.round((c - a) / 1.35)); f.glaze(a, c, y0, y1, { panes: n, bars: y1 - y0 > 1.9 ? [y1 - 0.62] : [], frame, glass, rim: 0.09 }); };
  const wall = (f: Face, a: number, c: number, y0: number, y1: number, bars = [y1 - 0.7]) => f.glaze(a, c, y0, y1, { panes: Math.max(1, Math.round((c - a) / 1.4)), bars, frame: SASH, glass, rim: 0.05 });
  // West wing
  for (const [y, f, a, c] of [[3.15, m.face("N", 355.8), -17.4, 9.1], [3.15, m.face("S", 419.3), -21.2, 9.8], [3.15, m.face("W", -21.3), 386.2, 419.2], [3.15, m.face("W", -22.9), 358.7, 384.4], [3.15, m.face("E", 45.2), 370.1, 385.6]] as const) ribbon(f, a, c, y);
  for (const y of [7.1, 11]) { ribbon(m.face("N", 354.2), -17.4, 6.8, y); ribbon(m.face("S", 420.8), -21.2, 9.8, y); ribbon(m.face("W", -21.3), 386.2, 420.7, y); ribbon(m.face("W", -22.9), 358.7, 386, y); ribbon(m.face("E", 45.2), 370, 385.6, y); }
  // East wing in dark panels with pale window frames
  const dark = (f: Face, a: number, c: number, y0 = first - 0.35, y1 = 13.75) => f.rect(b.panel, a, c, y0, y1, panel, 0.025);
  const aN = m.face("N", 325.8), aW = m.face("W", 32.5), aS = m.face("S", 370); dark(aN, 32.5, 51.2, second); dark(aN, 45.2, 51.2, second, 9.4); aN.rect(b.brick, 45.2, 51.2, second, 9.4, brick, 0.035); grand(aN, 32.9, 51, 10.5, 13.3); grand(aN, 33.4, 44.3, 6.6, 9); dark(aW, 325.8, 350.5, second); grand(aW, 326.1, 350.3, 10.5, 13.3); grand(aW, 326.8, 349.6, 6.6, 9);
  dark(m.face("N", 325.3), 35.8, 45.1, 1.7, second); grand(m.face("N", 325.3), 36.1, 44.8, 3, 5.3); dark(m.face("W", 32.6), 328.5, 347.2, 1.7, second); grand(m.face("W", 32.6), 328.8, 347, 3, 5.3);
  dark(aS, 51.2, 77, second); dark(aS, 51.2, 74, 1.7, second); grand(aS, 51.4, 76.6, 10.5, 13.3); grand(aS, 51.9, 76.1, 6.6, 9); dark(m.face("E", 77), 358, 367, 2.6, second); grand(m.face("E", 77), 358.2, 366.7, 3, 5.3);
  for (const [p, q] of [[[74, 370], [77, 367]], [[32.6, 347.2], [35.9, 350.6]], [[35.8, 325.3], [32.6, 328.5]]] as [Vec2, Vec2][]) { const { f, len } = m.slant(p, q); wall(f, 0.1, len - 0.1, 3.1, 5.35, [4.7]); }
  { const { f: back, len } = m.slant([77, 370], [76.4, 357.9]); wall(back, 0.2, len - 0.2, 7, 9.1, [8.5]); wall(back, 0.2, len - 0.2, 10.8, 13, [12.4]); }
  for (const y of [6, 9.95]) { wall(m.face("E", 75.5), 351.3, 355.1, y, y + 3.2); wall(m.face("W", 35.8), 350.6, 363.4, y, y + 3.2); wall(m.face("N", 363.5), y > 9 ? 19.3 : 28, 35.7, y, y + 3.2); }
  wall(m.face("N", 356.3), 19.3, 27.8, 6, 9.1); wall(m.face("E", 71.8), 331, 335.1, 9.95, 13.1); wall(m.face("E", 73.1), 335.3, 342.6, 9.95, 13.1); wall(m.face("N", 330.9), 67.2, 71.7, 9.95, 13.1); wall(m.face("N", 329.7), 60.2, 67, 9.95, 13.1);
  // Brick returns where that glass steps back, and a post at each corner
  m.face("E", 67.1).rect(b.brick, 329.7, 330.9, 9.86, 13.2, brick, 0.01); m.face("N", 335.2).rect(b.brick, 71.8, 73.1, 9.86, 13.2, brick, 0.01);
  for (const [x, z] of [[71.7, 331], [73, 335.3], [67, 329.8], [60.2, 329.8]]) m.box(b.trim, [x - 0.1, z - 0.1, x + 0.1, z + 0.1], 9.86, 13.2, SASH);
  // The terrace on the second roof stands behind that glass
  m.box(b.brick, [67.1, 330.9, 71.8, 331.2], terrace, 9.95, brick, { roof: null }); m.solid(b.brick, [[60.1, 329.7], [67.1, 329.7], [67.1, 330.9], [71.8, 330.9], [71.8, 335.2], [73.1, 335.2], [73.1, 342.7], [72.8, 342.7], [72.8, 335.5], [71.5, 335.5], [71.5, 331.2], [66.8, 331.2], [66.8, 330], [60.1, 330]], 13.15, roof, brick, { roof: ROOF, under: stone }); wall(m.face("N", 350.5), 51.6, 73, 9.95, 13.1); wall(m.face("E", 51.5), 329.8, 350.4, 9.95, 13.1);
  // Glass at the ground: the corner lounge, the north doors and the curved hub
  wall(m.face("N", 326.4), 45.2, 51.1, first, 5.35, [4.5]); wall(m.face("E", 75.5), 351.3, 355.1, first, 5.35, [4.5]); wall(m.face("W", 36.7), 350.7, 354.8, first, 5.35, [4.5]); wall(m.face("W", 35.6), 355, 363.2, first, 5.35, [4.5]); wall(m.face("W", 35.6), 363.3, 365, first, 5.35, [4.5]); wall(m.face("N", 356.6), 9.4, 13.1, first, 5.35, [4.5]);
  wall(m.face("N", 365.1), 26.5, 35.5, first, 5.35, [4.5]); const curve: Vec2[] = [[26.4, 365.1], [26.1, 363], [24.9, 361.7], [23.1, 360.5], [21, 359.5], [19.4, 358.3], [18.5, 357]]; curve.slice(1).forEach((p, i) => { const { f, len } = m.slant(curve[i], p); wall(f, 0.03, len - 0.03, first, 5.35, [4.5]); });
  // The tall glass spine rises through the middle and carries on over the roof
  const [x0, z0, x1, z1] = HH.spine; wall(m.face("N", 353.6), 13.3, 18.4, first, 4.9, [4.4]); wall(m.face("N", 353.6), 13.3, 18.4, 5.2, 17.4, [7.6, 10, 12.4, 14.8]); wall(m.face("W", 13.2), 353.7, 355.8, 5.2, roof, [7.6, 10, 12.4]); wall(m.face("E", 18.5), 353.7, 356.2, 5.2, roof, [7.6, 10, 12.4]);
  m.box(b.panel, [13.2, 353.65, 18.5, 386.3], roof - 0.05, 17.45, pale, { roof: null, skip: "N" }); for (const [f, a, c] of [[m.face("W", 13.2), 353.8, 386.2], [m.face("E", 18.5), 353.8, 386.2], [m.face("S", 386.3), 13.3, 18.4]] as const) wall(f, a, c, 14.95, 17.25, [16.6]);
  m.box(b.panel, [x0 - 0.4, z0 - 0.4, x1 + 0.4, z1 + 0.4], 17.45, 17.8, panel, { under: pale }); m.box(b.panel, [12.6, 352.2, 19.1, 353.7], 4.9, 5.15, panel, { under: pale });
  // Theatre doors on the south under a thin canopy, and the stage door
  m.box(b.panel, [9.9, 430.6, 17.2, 432.2], 4.95, 5.1, pale, { under: pale }); m.box(b.panel, [17.2, 430.1, 32, 430.6], 4.98, 5.08, pale);
  m.box(b.panel, [75.3, 351, 77.2, 355.3], 4.85, 5.02, pale, { under: pale });
  const bay = m.face("E", 53.2); bay.shutter(400.5, 405.2, 0.8, 4.05, color(0x54585a)); bay.louver(401.3, 404.3, 6.2, 7);
  for (const z of [400.15, 405.8]) { m.post(53.75, z, 0.3, 1.75, 0.09, color(0xd9a93a), 8); }
  m.doors("w43250624", (f, at, y, e) => e.width > 1.7 ? glassDoor(f, at, y, e.width, 0, e.face === "S" ? frame : SASH, 0.06) : f.door(at, y, e.width, { h: 2.2, glass: e.y > 2.05 && e.face === "E" ? 0.8 : 0, col: e.width > 1.25 ? BLACK : pale, frame: LOUVER }));
  m.slant([55.2, 410.6], [52.7, 408.2]).f.door(1.8, 2.13, 1.3, { h: 2.2, glass: 0, col: BLACK, frame: LOUVER });
}

/** South Campus Hall: brick bays between pale piers over a stone base, with louvred roof bands and a tower. */
export function buildSCH(m: Hall): void {
  const { b } = m, brick = color(0x744430), pale = color(0xd6d1c2), base = color(0xaaa191), glass = TINT, { second, roof } = SCH, sash = color(0x84908f);
  m.solid(b.panel, SCH.ground, DEEP, 0.55, base, { roof: null }); m.solid(b.brick, SCH.ground, 0.55, second, brick, { roof: color(0x8b877e) });
  m.solid(b.brick, SCH.upper, second - 0.45, roof, brick, { roof: null, under: pale }); m.solid(b.panel, SCH.upper, second - 0.45, second - 0.02, pale, { roof: null }); addSlab(m, SCH.upper, 4.25, 4.75, pale); addSlab(m, SCH.upper, 7.45, roof, pale); m.solid(b.panel, SCH.upper, roof - 0.02, roof, pale);
  const pane = (f: Face, spans: string, y0: number, y1: number, step = 1.15) => { for (const [a, c] of split(spans)) f.glaze(a, c, y0, y1, { panes: Math.max(1, Math.round((c - a) / step)), frame: sash, glass, rim: 0.05 }); };
  const posts = (f: Face, at: number[], y0: number, y1: number, w = 0.32) => { for (const c of at) f.box(b.trim, c - w / 2, c + w / 2, y0, y1, 0.09, pale); };
  // West part
  pane(m.face("N", 278.6), "153.7:158 160.7:165 167.7:172 174.7:179.3", 4.95, 7.35); for (const s of ["W", "E"] as const) pane(m.face(s, s === "W" ? 151.4 : 181.6), "283.6:284.9 288.1:289.4", 5.2, 7.35, 2);
  pane(m.face("S", 294.5), "153.6:158.3", 4.95, 7.4); m.face("S", 322.8).glaze(153.6, 165.5, 1.1, 4.1, { panes: 10, frame: sash, glass, rim: 0.05 }); pane(m.face("E", 179.4), "280.9:285.7", 1.3, 3.7); pane(m.face("W", 167.6), "327.7:329.7", 1.4, 4, 2);
  // South wing with its bands stepped up to the roof
  const SW = m.face("S", 336.9); pane(SW, "167.6:172.3 174.6:179.4", 4.85, 7.55); pane(SW, "179.6:181.5", 2.1, 4.4, 2); posts(SW, [165.6, 167.4, 172.4, 174.5, 179.5, 181.4], 4.7, roof - 0.1);
  // East block: pale piers between brick bays, blind boxes over the windows and tall lights at the corners
  const E = m.face("E", 215.7), S = m.face("S", 328.9), NN = m.face("N", 300.7), bays = [[302, 307.1], [308.8, 313.7], [315.5, 320.7], [322.5, 327.7]], across = [[188.6, 193.3], [195.6, 200.5], [202.3, 207.5], [209.4, 214.5]];
  for (const [a, c] of bays) E.louver(a + 0.2, c - 0.2, 7.45, 7.95); for (const [a, c] of across) { S.louver(a + 0.2, c - 0.2, 7.45, 7.95); if (a > 209) NN.louver(a + 0.2, c - 0.2, 7.45, 7.95); }
  pane(m.face("E", 214.5), "307.2:308.7 313.8:315.4 320.8:322.4", 4.95, 7.6); pane(m.face("S", 327.7), "193.4:195.5 200.6:202.2 207.6:209.3", 4.95, 7.6); pane(m.face("N", 301.9), "200.6:202.2 207.6:209.3", 4.95, 7.5); pane(m.face("N", 301.8), "193.6:195.5", 4.95, 7.5); pane(NN, "195.8:200.4 202.4:207.3", 5.2, 7.3); pane(m.face("N", 299.6), "188.8:193.4", 5.2, 7.4); pane(m.face("E", 188.6), "294.7:299.5", 5.1, 7.4);
  const eG = m.face("E", 214.5), sG = m.face("S", 327.7), nG = m.face("N", 301.8), stone = (f: Face, a: number, c: number) => { f.rect(b.panel, a, c, -3.4, -0.2, pale, 0.03); f.rect(b.panel, a, c, 0.62, 1.05, pale, 0.035); };
  stone(eG, 301.8, 320.8); stone(sG, 195.7, 214.5); stone(nG, 195.7, 214.5); eG.rect(b.panel, 322.8, 327.7, -3.4, -2.6, pale, 0.03); eG.rect(b.brick, 320.8, 327.7, -2.5, 0.6, brick, 0.04); eG.rect(b.brick, 313.7, 315.5, -2.5, 0.6, brick, 0.04); sG.rect(b.brick, 200.5, 202.2, -2.5, 0, brick, 0.04); sG.rect(b.brick, 207.5, 209.4, -2.5, 0.6, brick, 0.04);
  pane(eG, "301.95:306.6 309:313.6 316:320.6", -1.9, -0.4); pane(eG, "301.95:306.6", 2, 4.15); pane(sG, "195.8:200.3 202.8:207.3 209.8:214.3", -1.9, -0.4); pane(sG, "186.5:188.5", 1, 4.1, 1); pane(nG, "195.8:200.3 202.8:207.3", -1.9, -0.4);
  eG.rect(b.brick, 307, 308.8, -0.45, 1.06, brick, 0.05);
  posts(eG, [301.95, 307, 308.8, 313.8, 315.5, 320.8, 322.6, 327.6], -3.4, 4.3); posts(sG, [195.6, 200.5, 202.3, 207.5, 209.4, 214.4], -3.4, 4.3); posts(nG, [202.3, 207.5, 209.4, 214.4], 1, 4.3);
  // The way through between the two halves has doors at both ends and glass above
  for (const [s, line, up] of [["N", 296.9, 292.6], ["S", 322.9, 322.6]] as const) { const f = m.face(s, line); f.glaze(181.7, 186.3, 1.02, 3.6, { panes: [182.2, 184, 185.8], bars: [], frame: sash, glass: TINT }); f.rect(b.panel, 181.6, 186.4, 3.6, 4.3, pale, 0.03); pane(m.face(s, up), "181.7:186.3", 4.95, 7.7); }
  // The loading door at the end of the dock, with posts in front of its sill
  { const f = m.face("E", 195.6); f.shutter(293.6, 298.6, -2.6, -0.1, color(0x8d8f8c)); f.box(b.panel, 293.4, 298.8, -2.8, -2.6, 0.16, base); for (const z of [294.2, 296.1, 298]) m.post(196, z, -3.7, -1.7, 0.08, BLACK, 8); }
  pane(m.face("N", 292.6), "193.4:195.5", 1.7, 3.75, 1.1); pane(m.face("E", 195.6), "292.8:294.7", 1.7, 3.75, 1.1);
  // Glass lantern, tower and chimney
  const [l0, l1, l2, l3] = SCH.lantern; m.box(b.panel, [l0, l1 + 0.5, l2, l3 - 0.5], roof - 0.05, 11, pale, { coping: pale, rise: 0.08 }); for (const s of ["N", "S"] as const) m.face(s, s === "N" ? l1 + 0.5 : l3 - 0.5).glaze(l0 + 0.15, l2 - 0.1, 9.3, 10.8, { panes: 6, frame: sash, glass }); m.face("E", l2).glaze(l1 + 0.8, l3 - 0.8, 9.3, 10.8, { panes: 22, frame: sash, glass });
  m.box(b.brick, SCH.tower, roof - 0.05, 12.75, brick, { roof: null }); m.box(b.panel, [SCH.tower[0] - 0.05, SCH.tower[1] - 0.05, SCH.tower[2] + 0.05, SCH.tower[3] + 0.05], 12.7, 13.6, pale); addSlab(m, [[SCH.tower[0], SCH.tower[1]], [SCH.tower[2], SCH.tower[1]], [SCH.tower[2], SCH.tower[3]], [SCH.tower[0], SCH.tower[3]]], roof, 9.05, pale);
  for (const [s, line, at] of [["N", SCH.tower[1], [167.5, 172.6, 174.7, 179.8]], ["S", SCH.tower[3], [167.5, 172.6, 174.7, 179.8]], ["W", SCH.tower[0], [308.7, 313.8, 315.7, 320.9]], ["E", SCH.tower[2], [308.7, 313.8, 315.7, 320.9]]] as const) {
    const f = m.face(s, line); posts(f, [...at], 9, 12.8, 0.22);
    if (s === "W" || s === "E") { for (const [a, c] of [[308.8, 313.7], [315.8, 320.8]]) { f.rect(b.siding, a, c, 9.05, 12.75, color(0x9b998e), 0.03); for (const z of pitch(a + 0.6, 0.62, 7)) f.rect(b.trim, z - 0.03, z + 0.03, 9.05, 12.75, pale, 0.045); } f.louver(s === "W" ? 310.3 : 317.2, s === "W" ? 312.1 : 319, 10, 12.2); } else if (s === "N") f.louver(172.8, 174.6, 10, 12.2);
  }
  m.box(b.brick, SCH.chimney, 13.5, 18.8, brick, { roof: null }); m.box(b.panel, SCH.chimney, 18.8, 19.7, pale); { const [a, c, d, e] = SCH.chimney; m.box(b.panel, [a - 0.12, c - 0.12, d + 0.12, e + 0.12], 13.5, 14.2, base); }
  m.box(b.panel, SCH.crown, roof - 0.05, 9.25, pale); for (const [a, c, d, e] of SCH.lights) { m.box(b.panel, [a, c, d, e], 9.2, 10.65, pale, { roof: color(0x8c9894) }); for (const [s, line, p, q] of [["N", c, a, d], ["S", e, a, d], ["W", a, c, e], ["E", d, c, e]] as const) m.face(s, line).glaze(p + 0.1, q - 0.1, 9.35, 10.5, { panes: 4, frame: pale, glass, rim: 0 }); }
  m.doors("w43250637", (f, at, y, e) => e.width > 1.7 ? glassDoor(f, at, y, e.width, 0, sash, 0.06) : f.door(at, y, e.width, { h: 2.15, glass: e.width > 1.5 ? 0.85 : 0.3, col: color(0x6b5a4c), frame: pale }));
  for (const [s, line, at, y] of [["N", 301.8, 208.45, 4.22], ["S", 292.4, 152.5, 4.2], ["W", 158.4, 300.4, 4.2]] as const) m.face(s, line).door(at, y, 1.1, { out: 0.08, h: 2.15, glass: 0.5, col: color(0x6b5a4c), frame: pale });
}
/** A pale band round a storey, a little proud of the brick. */
function addSlab(m: Hall, ring: Vec2[], y0: number, y1: number, col: THREE.Color): void {
  const area = ring.reduce((s, [x, z], i) => { const [u, v] = ring[(i + 1) % ring.length]; return s + x * v - u * z; }, 0);
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length], { f, len } = area < 0 ? m.slant(p, q) : m.slant(q, p); if (len > 0.2) f.rect(m.b.panel, -0.03, len + 0.03, y0, y1, col, 0.03); });
}
