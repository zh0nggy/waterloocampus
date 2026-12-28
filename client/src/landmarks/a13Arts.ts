import { AL, ML, TC } from "../a13Plans";
import { color } from "./a05Shell";
import { GLASS } from "./a04Walls";
import { about, BLACK, folded, glassDoor, Hall, LOUVER, PANE, SASH, TINT, windows, type Span } from "./a13Kit";
import { pitch, type Face } from "./a14Kit";

// Modern Languages, the Arts Lecture Hall and the Tatham Centre (A13).

/** The base of a wall below the finished ground. */
const DEEP = -4.2;

/** Modern Languages: a brick bar with folded strip windows over a set-back concrete ground floor, a glazed link and a blank theatre. */
export function buildML(m: Hall): void {
  const { b } = m, brick = color(0x7a5a3b), stone = color(0xb69e73), rib = color(0x67492f), cap = color(0x9b9382), { bar, band, foot, porch, link, roof } = ML;
  m.box(b.panel, foot, DEEP, 0.15, stone, { roof: null });
  // The bar leaves a deep opening for the entrance on its east side
  const low = 1.1, head = 4.45;
  m.solid(b.panel, [[band[0], band[1]], [band[2], band[1]], [band[2], porch[1]], [porch[0], porch[1]], [porch[0], porch[3]], [band[2], porch[3]], [band[2], band[3]], [band[0], band[3]]], 0.1, low, stone, { roof: null, under: stone });
  m.solid(b.brick, [[bar[0], bar[1]], [bar[2], bar[1]], [bar[2], porch[1]], [porch[0], porch[1]], [porch[0], porch[3]], [bar[2], porch[3]], [bar[2], bar[3]], [bar[0], bar[3]]], low, head, brick, { roof: null, under: stone });
  m.box(b.brick, bar, head, 8.2, brick, { roof: null, under: stone });
  m.box(b.panel, [bar[0] - 0.06, bar[1] - 0.06, bar[2] + 0.06, bar[3] + 0.06], 8.2, roof, cap, { under: cap });
  const all = [215.65, 218.15, 220.65, 223.15, 225.75, 228.25, 230.75, 233.25, 235.8, 238.45], rest = [251.15, 253.65, 256.15, 258.75, 261.25, 263.8, 266.35, 268.9, 271.45, 274], ends = [-13.95, -11.4, -8.35, -5.8, -3.3, -0.2, 2.35];
  const strips = (f: Face, at: number[], heights: [number, number][]) => { for (const c of at) for (const [y0, y1] of heights) folded(f, c, y0, y1, 0.88, 0.24, SASH); }, both: [number, number][] = [[1.2, 4.5], [4.8, 8.1]];
  const east = m.face("E", bar[2]), west = m.face("W", bar[0]);
  strips(east, [...all, ...rest], both); strips(east, [241.35, 243.95, 246.45, 248.4], [[5, 8.1]]); strips(west, [...all, ...rest], both);
  for (const s of ["N", "S"] as const) strips(m.face(s, s === "N" ? bar[1] : bar[3]), ends, both);
  // East entrance under its canopy
  const door = m.face("E", porch[0]);
  door.glaze(240.5, 249.1, low + 0.05, 4.35, { panes: [242.55, 244.8, 247.05], bars: [3.6], frame: SASH, glass: GLASS });
  m.box(b.panel, [2.6, 239.8, 5.7, 248.9], 4.4, 4.92, stone, { under: stone });
  for (const z of [242.4, 244.9, 247.4]) m.box(b.panel, [5.0, z - 0.2, 5.4, z + 0.2], 0, 4.4, stone, { roof: null });
  // Set-back glass and doors along the west side of the ground floor
  const back = m.face("W", foot[0]);
  for (const [a, c] of [[219, 224.5], [226.65, 237.4], [239, 240], [250, 254.2], [254.7, 262.7], [264.9, 271.2]]) back.glaze(a, c, -2.6, 0.02, { panes: Math.max(1, Math.round((c - a) / 1.45)), frame: SASH, glass: PANE });
  m.doors("w43250621", (f, at, y, e) => glassDoor(f, at, y, e.width));
  // The link is glass on both floors, with a stone band between them
  m.box(b.panel, link, DEEP, 4.1, stone, { roof: null, skip: "EW" }); m.box(b.panel, [link[0], link[1] - 0.1, link[2], link[3] + 0.1], 4.1, ML.linkRoof, stone, { under: stone, skip: "EW" });
  for (const [s, line] of [["N", link[1]], ["S", link[3]]] as const) {
    const f = m.face(s, line), panes = 14;
    f.glaze(-33.7, -15.95, 1.8, 4.1, { panes, bars: [3.55], glass: PANE });
    f.glaze(-33.7, s === "N" ? -17.8 : -15.7, -2.7, 0.7, { panes, bars: [0.1], glass: PANE });
  }
  // The theatre is a blank wall folded into ribs at its four corners
  m.solid(b.brick, ML.theatre, -2.75, 5.4, brick, { roof: null }); m.solid(b.panel, ML.theatre, DEEP, -2.7, stone, { roof: null }); m.solid(b.panel, ML.theatre, 5.4, ML.hall, cap);
  for (const [s, line, at] of [["N", 227, pitch(-52, 2.6, 5)], ["S", 262.6, pitch(-52, 2.6, 5)], ["W", -62.8, pitch(239.4, 2.6, 5)]] as const) for (const c of at) m.face(s, line).rect(b.trim, c - 0.04, c + 0.04, -2.7, 5.4, rib, 0.015);
  m.box(b.panel, [-10, 241.4, -1.6, 248.6], roof - 0.05, 9.12, color(0xc2beb4)); m.box(b.panel, [-61.4, 241.4, -57.2, 248.2], 5.6, 6.2, color(0xb9b6b8));
  m.units(roof, [[-6, 223.5, 1.7, 1.6, 0.75], [-6, 264.6, 1.7, 1.6, 0.75]], color(0xb5b2ac));
}

/** Arts Lecture Hall: blank pale halls over a darker foot, dark towers over the doors and a glazed porch on the west. */
export function buildAL(m: Hall): void {
  const { b } = m, pale = color(0xcdc8b8), dark = color(0xa9a190), roofBand = color(0x45413c), seam = color(0xb5b0a1), light = color(0xddd9ca), top = AL.roof, { west, porch } = AL;
  // The western hall steps back behind the porch
  const hall: [number, number][] = [[west[0], west[1]], [west[2], west[1]], [west[2], west[3]], [west[0], west[3]], [west[0], porch[3]], [porch[2], porch[3]], [porch[2], porch[1]], [west[0], porch[1]]];
  m.box(b.panel, west, DEEP, 0.75, dark, { roof: null }); m.cap(b.panel, porch as never, 0.76, dark); m.solid(b.panel, hall, 0.75, 4.6, pale, { roof: null }); m.box(b.panel, west, 4.6, 7.5, pale, { roof: null, under: pale });
  m.solid(b.panel, AL.east, DEEP, 2, dark, { roof: null }); m.solid(b.panel, AL.east, 2, 7.5, pale, { roof: null }); m.face("E", 73.4).rect(b.panel, 287.2, 292.6, 1.6, 7.5, light, 0.02);
  m.box(b.panel, AL.middle, DEEP, 7.5, light, { roof: null });
  // A dark metal band runs round the roof, and the towers rise from it
  m.box(b.siding, [west[0] - 0.05, west[1] - 0.05, west[2] + 0.05, west[3] + 0.05], 7.5, top, roofBand); m.solid(b.siding, AL.east, 7.5, top, roofBand); m.box(b.siding, [46.6, 272.2, 55.8, 308.9], 7.5, top, roofBand);
  for (const t of AL.towers) { m.box(b.siding, t, 7.4, AL.tower, roofBand, { under: roofBand, coping: LOUVER, rise: 0.1 }); m.units(AL.tower, [[(t[0] + t[2]) / 2 - 1.8, (t[1] + t[3]) / 2, 1.4, 1.6, 0.4], [(t[0] + t[2]) / 2 + 1.7, (t[1] + t[3]) / 2, 1.1, 1.1, 0.5]], color(0xb9b6ac)); }
  for (const z of [272.6, 301.6]) m.face("W", 47.4).louver(z + 0.3, z + 2.6, 8.7, 10);
  m.box(b.siding, [42, 291.6, 45.2, 294.6], top - 0.05, 9.6, roofBand, { coping: LOUVER, rise: 0.08 });
  for (const [x, z] of [[40.4, 277], [41.4, 296], [40.2, 303], [60, 280], [60, 300], [73, 275]]) m.post(x, z, top, top + 0.35, 0.16, LOUVER, 8);
  // Narrow windows high on the west wall
  windows(m.face("W", west[0]), about(pitch(272, 2.065, 19), 0.34), 5.1, 7.4, { glass: TINT, rim: 0.05 });
  for (const [f, at] of [[m.face("N", 271), [38.9, 41.3, 60.2, 63.9, 72]], [m.face("S", 310.2), [38.9, 41.3, 57.6, 59.9, 66.9]], [m.face("E", 74.8), [273.8, 277.5, 280, 297, 299.4, 304.3, 306.8]], [m.face("W", west[0]), [277.4, 303.4]]] as const) for (const c of at) if (!(f.side === "W" && c > porch[1] && c < porch[3])) f.rect(b.trim, c - 0.03, c + 0.03, 0.8, 7.5, seam, 0.015);
  // Porch on the west: glass on both sides of the doors under a ribbed canopy
  const inner = m.face("W", porch[2]); windows(inner, [[283.7, 288.6], [292.5, 297.4]], 1, 4.4, { panes: 4, glass: TINT });
  m.box(b.siding, AL.canopy, 4, 4.9, roofBand, { under: roofBand });
  for (const z of pitch(283.6, 1.1, 13)) m.face("W", AL.canopy[0]).rect(b.trim, z - 0.03, z + 0.03, 4.02, 4.88, BLACK, 0.015);
  inner.glaze(288.9, 292.2, 3.1, 4, { panes: 2, glass: TINT }); inner.rect(b.panel, 288.7, 292.4, 0.7, 4.4, color(0xb0a78f), 0.01);
  // North and south entrances under the towers: clear doors, a strip of light and a ribbed panel
  for (const [s, line, face] of [["N", 273.2, 272.2], ["S", 307.9, 308.9]] as const) {
    const f = m.face(s, line), front = m.face(s, face), lo = Math.min(line, face), hi = Math.max(line, face);
    for (const [a, c] of [[46.6, 48.6], [53.6, 55.8]]) m.box(b.panel, [a, lo, c, hi], DEEP, 7.5, light, { roof: null });
    m.box(b.siding, [48.6, lo, 53.6, hi], 4.7, 7.5, roofBand, { roof: null, under: roofBand });
    for (const x of pitch(49, 0.42, 11)) front.rect(b.trim, x - 0.025, x + 0.025, 4.72, 7.48, BLACK, 0.015);
    f.glaze(48.7, 53.5, 1.75, 4.65, { panes: [49.25, 51.05, 52.9], bars: [4.15], glass: TINT });
  }
  m.doors("w43250619", (f, at, y, e) => glassDoor(f, at, y, e.width, y + 2.3, SASH, 0.06));
}

/** Tatham Centre: two brick storeys with scattered windows over a glazed ground floor, and glass at both ends. */
export function buildTC(m: Hall): void {
  const { b } = m, brick = color(0x8a3d2f), cream = color(0xd8d3c2), stone = color(0xb0aca4), { bar, ground, roof } = TC, clear = TINT, foot = 5.05, brow = 12.85;
  m.box(b.panel, [92.75, 256.85, 106.05, 343.75], DEEP, foot, stone, { roof: null });
  m.box(b.brick, bar, foot, brow, brick, { roof: null, under: stone }); m.box(b.panel, [bar[0] - 0.08, bar[1] - 0.08, bar[2] + 0.08, bar[3] + 0.08], brow, roof, cream, { under: cream });
  m.box(b.panel, TC.plant, roof - 0.05, 17.05, cream); m.box(b.panel, TC.lift, roof - 0.05, 15.95, cream);
  for (const [x, z] of [[104, 262], [102.6, 288], [103.2, 300], [103, 331]]) m.units(roof, [[x, z, 1.5, 1.9, 0.5]], color(0xa9a79e));
  /** Glass between pale posts, with a grey band at each floor. */
  const curtain = (f: Face, a: number, c: number, floors: [number, number][], bays: number) => {
    const y0 = floors[0][0] - 0.6, y1 = floors[floors.length - 1][1] + 0.1; f.rect(b.panel, a, c, y0, y1, stone, 0.03);
    for (const [p, q] of floors) f.glaze(a + 0.08, c - 0.08, p, q, { panes: bays * 2, bars: [q - 0.55], frame: cream, glass: clear, rim: 0, out: 0.02 });
    for (let i = 0; i <= bays; i++) { const x = a + (c - a) * i / bays; f.box(b.trim, x - 0.07, x + 0.07, y0, y1, 0.2, cream); }
  };
  const upper: [number, number] = [5.65, 8.8], third: [number, number] = [9.45, 12.75], N = m.face("N", bar[1]), S = m.face("S", bar[3]), E = m.face("E", bar[2]), W = m.face("W", bar[0]);
  curtain(N, 98.3, 106.6, [upper, third], 3); curtain(S, 97.7, 106.6, [upper, third], 3); curtain(S, 92.6, 95.4, [upper], 1); curtain(W, 343.6, 346, [upper], 1);
  for (const [a, c] of [[255.8, 256.8], [343.7, 346]] as Span[]) curtain(E, a, c, [upper, third], 1);
  curtain(E, 277, 311.4, [upper], 12); curtain(E, 271.4, 285.6, [third], 5);
  const slots = (f: Face, y: number, spans: Span[]) => { for (const [a, c] of spans) f.glaze(a, c, y, y + 0.92, { panes: Math.max(1, Math.round((c - a) / 1.1)), frame: cream, glass: clear, rim: 0.05 }); };
  slots(E, 6.2, [[259.9, 261.9], [263.1, 265.3], [266.1, 268.1], [268.9, 273.4], [274.2, 276.3], [322.1, 324.3], [325.1, 327.3], [328.7, 342.9]]);
  slots(E, 10, [[260.3, 264.7], [265.5, 267.7], [268.5, 270.5], [286.3, 288.5], [289.3, 291.3], [292.1, 296.5], [297.5, 299.5], [300.9, 302.9], [303.9, 308.1], [309.1, 310.9], [322.7, 327.3], [328.5, 330.7], [331.5, 335.3], [336.1, 339.1], [339.9, 342.1]]);
  slots(W, 6.2, [[259.9, 261.9], [263.3, 267.7], [268.9, 273.3], [274.5, 276.7], [277.7, 282.1], [283.1, 285.1], [304.7, 309.4], [321.3, 326.9], [329.1, 331.1], [332.3, 334.3], [339.9, 343]]);
  slots(W, 10, [[260.3, 262.3], [263.3, 265.3], [266.1, 270.7], [271.9, 273.9], [274.7, 276.7], [277.7, 282.3], [283.5, 287.9], [288.7, 290.7], [291.7, 293.7], [295.1, 297.1], [298.1, 302.5], [303.3, 305.3], [306.7, 311.1], [320.9, 323.3], [324.1, 327.7], [328.5, 333.9], [339.9, 345.6]]);
  for (const [f, at] of [[W, [277, 311.8, 320.5, 334.5]], [E, [259.6, 335.7]]] as const) for (const z of at) f.rect(b.trim, z - 0.03, z + 0.03, foot, brow, color(0xb98878), 0.015);
  // Ground floor
  const strip = (f: Face, a: number, c: number, y0: number, panes: number) => f.glaze(a, c, y0, 4.95, { panes, bars: [4.6], frame: stone, glass: clear, rim: 0.04 }), gE = m.face("E", ground[2]), gW = m.face("W", ground[0]);
  strip(gE, 256.8, 311.4, 1.9, 34); strip(gE, 321, 343.7, 1.95, 13); strip(gW, 259.7, 294.3, 2, 20); strip(gW, 303.6, 314.7, 2, 7); strip(gW, 320.6, 334.5, 2, 8); strip(gW, 339.8, 343.7, 2, 2); strip(m.face("N", ground[1]), 98.3, 106, 1.9, 5); strip(m.face("S", ground[3]), 92.8, 106, 1.95, 8);
  // Glazed bays on both sides. The western one stands over the doors on its north side
  m.box(b.panel, TC.east, DEEP, brow, stone, { roof: null }); m.box(b.panel, [TC.east[0], TC.east[1] - 0.08, TC.east[2] + 0.08, TC.east[3] + 0.08], brow, roof, cream, { under: cream });
  for (const [f, a, c, n] of [[m.face("E", TC.east[2]), 311.4, 321, 4], [m.face("N", TC.east[1]), 106.6, 108.7, 1], [m.face("S", TC.east[3]), 106.6, 108.7, 1]] as const) { curtain(f, a, c, [upper, third], n); if (f.side === "E") { strip(f, 314.5, 320.9, 1.8, 4); f.glaze(311.5, 314.5, 1.6, 4.95, { panes: [312.45], bars: [4.1], frame: stone, glass: clear }); } else strip(f, 106.2, 108.6, 1.8, 2); }
  const [x0, z0, x1, z1] = TC.west; m.box(b.panel, [x0, 294.35, x1, z1], DEEP, foot, stone, { roof: null }); m.box(b.panel, [x0, z0, x1, z1], foot, 8.85, stone, { roof: null, under: stone }); m.box(b.panel, [x0 - 0.08, z0 - 0.08, x1, z1 + 0.08], 8.85, TC.westRoof, cream, { under: cream });
  curtain(m.face("W", x0), z0, z1, [upper], 6); curtain(m.face("N", z0), x0, x1, [upper], 1); curtain(m.face("S", z1), x0, x1, [upper], 1); strip(m.face("W", x0), 294.4, z1, 1.75, 6); strip(m.face("S", z1), x0, x1, 1.75, 2); m.face("N", 294.35).glaze(x0 + 0.05, x1 - 0.05, 1.6, 4.95, { panes: [90.35, 92.2], bars: [4.1], frame: stone, glass: clear });
  m.doors("w130348900", (f, at, y, e) => e.width > 1.5 ? glassDoor(f, at, y, e.width, y + 2.3, stone, 0.08) : f.door(at, y, e.width, { h: 2.3, glass: 0.4, col: stone, frame: LOUVER }));
}
