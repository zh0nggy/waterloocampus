import type * as THREE from "three";
import { EV1, EV2, EV3, HOUSE, HOUSE_ROOF } from "../a13Plans";
import { color } from "./a05Shell";
import { GLASS } from "./a04Walls";
import { about, bands, BLACK, glassDoor, Hall, LOUVER, PANE, SASH, windows, type Span } from "./a13Kit";
import { pitch, type Face } from "./a14Kit";

// The three Environment buildings (A13).

const DEEP = -4.4, RED = color(0x8c4027), BROWN = color(0x7a4b32);

/** The small brick house beside the Environment yard: wide windows on two floors, over pale sills. */
export function buildHouse(m: Hall): void {
  const { b } = m, brick = color(0x9a5638), sill = color(0xcfc4a8), pipe = color(0x5b5f60), [x0, z0, x1, z1] = HOUSE, brow = 7.3;
  m.box(b.brick, HOUSE, DEEP, brow, brick, { roof: null }); m.box(b.panel, [x0 - 0.3, z0 - 0.3, x1 + 0.3, z1 + 0.3], brow, HOUSE_ROOF, color(0x4d4a45), { under: color(0x4d4a45), roof: color(0x9a8f7c) });
  for (const [side, line, spans, at] of [["N", z0, [[-71, -64.8]], -67.9], ["S", z1, [[-71.1, -68.5], [-67.6, -64.8]], 0], ["W", x0, [[263.1, 271.7]], 267.4], ["E", x1, [[263.1, 271.7]], 267.8]] as [("N" | "S" | "W" | "E"), number, Span[], number][]) {
    const f = m.face(side, line), [a, c] = side === "N" || side === "S" ? [x0, x1] : [z0, z1];
    for (const [y0, y1] of [[1.2, 3.1], [5.1, 6.95]]) { for (const [p, q] of spans) f.glaze(p, q, y0, y1, { panes: spans.length > 1 ? 1 : 3, frame: SASH, glass: PANE }); f.box(b.trim, a - 0.05, c + 0.05, y0 - 0.16, y0 - 0.02, 0.1, sill); }
    if (at) f.box(b.trim, at - 0.08, at + 0.08, -0.4, brow, 0.12, pipe);
  }
}

/** Environment 1: two brick storeys with slender windows over a set-back precast ground floor. */
export function buildEV1(m: Hall): void {
  const { b } = m, stone = color(0xb4afa1), pane = PANE, { foot, bar, first, roof } = EV1, brow = 8.42, step = 2.4645, cap = color(0x4d4a45);
  m.box(b.panel, foot, DEEP, first, stone, { roof: null }); m.box(b.panel, [bar[0] - 0.04, bar[1] - 0.04, bar[2] + 0.04, bar[3] + 0.04], first - 0.4, first + 0.08, stone, { roof: null, under: stone });
  m.box(b.brick, bar, first, brow, BROWN, { roof: null }); m.box(b.panel, [bar[0] - 0.04, bar[1] - 0.04, bar[2] + 0.04, bar[3] + 0.04], brow, roof, stone, { coping: cap, rise: 0.08, under: stone });
  const lights = (f: Face, at: number[], spandrel = true) => { windows(f, about(at, 0.56), 6.3, 8.3, { bars: [7.5], glass: pane, frame: stone, rim: 0.05 }); if (spandrel) { for (const c of at) f.rect(b.panel, c - 0.33, c + 0.33, 4.1, 4.9, stone, 0.03); windows(f, about(at, 0.56), 2.1, 4.1, { bars: [3.4], glass: pane, frame: stone, rim: 0.05 }); } };
  const slits = (f: Face, at: number[]) => windows(f, about(at, 0.27), 1.35, 8.38, { bars: [4.1, 5.4], glass: pane, frame: stone, rim: 0.03 });
  for (const s of ["N", "S"] as const) {
    const f = m.face(s, s === "N" ? bar[1] : bar[3]), clear = (at: number[]) => s === "S" ? at.filter(x => x < EV1.tower[0] - 0.2 || x > EV1.tower[2] + 0.3) : at;
    lights(f, pitch(-56.4, step, 14)); lights(f, [-22.55, -18.65], false); lights(f, clear(pitch(-16.2, step, 11))); slits(f, clear(pitch(-17.8, step, 11))); windows(f, about([-21, -20.25], 0.27), 5.2, 8.38, { glass: pane, frame: stone, rim: 0.03 });
    const g = m.face(s, s === "N" ? foot[1] : foot[3]), low = pitch(-56.35, step, 27).filter((x, i) => s === "N" ? i !== 10 && i !== 24 : x < 1.4);
    low.forEach((x, i) => g.glaze(x - 0.95, x + 0.95, s === "N" && i > 1 && i < 9 ? -2 : -1.2, 0.4, { panes: [x - 0.5, x + 0.5], bars: [-0.1], frame: stone, glass: pane }));
    // A raised porch reached by open steps. The three leaves stand back in the wall
    const door = m.face(s, s === "N" ? bar[1] : bar[3]);
    door.rect(b.trim, -22.15, -19.1, first, 3.82, BLACK, 0.03); door.box(b.panel, -22.85, -18.35, 3.82, 4.28, 1.05, stone);
    const [z0, z1] = s === "N" ? [302.8, bar[1]] : [bar[3], 337.6];
    m.box(b.panel, [-22.95, z0, -18.25, z1], first - 0.35, first + 0.03, stone, { roof: stone, under: stone });
    for (const x of [-22.6, -18.6]) m.box(b.panel, [x - 0.12, s === "N" ? z0 : z1 - 0.25, x + 0.12, s === "N" ? z0 + 0.25 : z1], DEEP, first - 0.3, LOUVER, { roof: null });
  }
  const E = m.face("E", bar[2]), W = m.face("W", bar[0]), ends = pitch(307.3, step, 11);
  lights(E, ends); slits(E, pitch(308.2, step, 11)); lights(W, [309.05, 311.55, 314, 316.45, 321.4, 331.25]);
  for (const z of pitch(309.05, step, 10)) m.face("E", foot[2]).glaze(z - 0.95, z + 0.95, -1.2, 0.4, { panes: [z - 0.5, z + 0.5], bars: [-0.1], frame: stone, glass: pane });
  for (const z of [309.05, 311.55, 313.95, 318.95, 321.4, 331.25]) m.face("W", foot[0]).glaze(z - 0.95, z + 0.95, -1.2, 0.4, { panes: [z - 0.5, z + 0.5], bars: [-0.1], frame: stone, glass: pane });
  // Stair tower on the south, and the link to Environment 2 with a passage under it
  for (const [ring, low, skip] of [[EV1.tower, DEEP, "N"], [EV1.link, first, "E"], [EV1.pier, DEEP, ""]] as const) { m.box(b.brick, ring, low, 8.65, BROWN, { roof: null, skip, under: low > 0 ? stone : undefined }); m.box(b.panel, [ring[0] - 0.05, ring[1] - 0.05, ring[2] + 0.05, ring[3] + 0.05], 8.65, roof, stone, { coping: cap, rise: 0.08, skip, under: stone }); }
  { const f = m.face("S", EV1.tower[3]); f.glaze(4.4, 6.2, -0.6, 1.75, { panes: 2, glass: GLASS }); glassDoor(f, 5.1, 2.7, 1.9); }
  m.doors("w48359807", (f, at, y, e) => { if (e.width > 2.5) for (const i of [-1, 0, 1]) f.door(at + i * 0.97, y, 0.93, { h: 2.4, glass: 0.88, col: SASH, out: 0.07 }); else f.door(at, y, e.width, { h: 2.25, glass: 0.45, col: BLACK, frame: LOUVER }); });
  // Plant room with its louvres and coolers, and the glass pyramid over the court
  m.box(b.panel, EV1.plant, roof - 0.05, 12.2, stone, { coping: cap, rise: 0.1 }); for (const s of ["N", "S"] as const) for (const x of pitch(-46.1, 3.29, 7)) m.face(s, s === "N" ? EV1.plant[1] : EV1.plant[3]).louver(x - 1.4, x + 1.4, 9.8, 11.5);
  for (const x of [-36.7, -34.8]) m.box(b.siding, [x - 0.9, 318.6, x + 0.9, 323], 12.15, 14.1, LOUVER); m.box(b.panel, [-24.2, 318, -18, 322], roof - 0.05, 9.7, color(0x8f9698)); m.box(b.siding, [2.2, 307.4, 6.8, 311], roof - 0.05, 9.8, LOUVER);
  { const [x0, z0, x1, z1] = EV1.court, base = 11.5, peak = 14.2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, frame = color(0xd4cfc2); m.box(b.panel, EV1.court, roof - 0.05, base, frame, { roof: null });
    const c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]] as const, tip = m.p(cx, peak, cz);
    c.forEach((p, i) => { const q = c[(i + 1) % 4]; b.glass.tri(m.p(q[0], base, q[1]), m.p(p[0], base, p[1]), tip, PANE); for (let k = 0; k < 5; k++) { const t = k / 5, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t; m.brace([x, z], base + 0.05, [cx, cz], peak + 0.03, 0.05, frame); } }); }
}

/** Environment 2: a low red building with plain square windows, partly clad in ribbed metal. */
export function buildEV2(m: Hall): void {
  const { b } = m, trim = color(0xb9b2a2), pale = color(0xb3b0a5), charcoal = color(0x54555a), step = 2.467, { roof } = EV2, pane = { panes: [0], glass: PANE, frame: SASH };
  m.solid(b.brick, EV2.ring, DEEP, roof - 0.12, RED, { roof: null }); m.solid(b.panel, EV2.ring, roof - 0.12, roof, trim, { roof: color(0x77736c) }); m.solid(b.brick, EV2.tip, DEEP, EV2.first, RED, { roof: trim });
  /** Square windows with one opening light under the glass. */
  const plain = (f: Face, at: number[], y0: number, y1: number, w = 1.5) => { for (const c of at) { f.glaze(c - w / 2, c + w / 2, y0, y1, { ...pane, panes: w > 1.2 ? [c] : 1, bars: w > 1.2 ? [y0 + 0.45] : [] }); f.box(b.trim, c - w / 2 - 0.1, c + w / 2 + 0.1, y0 - 0.14, y0 - 0.05, 0.12, trim); } };
  const S = m.face("S", 352.6), W = m.face("W", -120.5), up = [2.2, 3.6] as const, low = [-1.8, -0.4] as const;
  plain(S, [...pitch(-119.05, step, 18), -69.55], ...up); plain(S, [...pitch(-119.05, step, 6), -91.9, -89.4, -86.95], ...low); plain(S, [-97.05, -84.3, -81.85, -79.35], -1.7, -0.6, 1.1); S.glaze(-75.4, -72.2, ...low, { panes: 4, bars: [-1.35], glass: PANE, frame: SASH });
  plain(W, [338.65, 341.1], ...up); plain(W, [338.65, 341.1], ...low); plain(W, [324.45, 328.15, 331.85], 2.3, 3.4, 1.1); W.box(b.panel, 334.2, 335.4, -2, 4.2, 0.25, trim);
  plain(m.face("E", -68.4), [351.15], ...up); plain(m.face("E", -68.4), pitch(339.05, 1.65, 6), 2.3, 3.7, 0.75);
  const N = m.face("N", 322.3); plain(N, [-74.2, -71.95, -69.7], ...up); plain(N, [-69.7], ...low);
  // The north-west corner is covered in ribbed metal, and a dark box joins Environment 3
  const metal = m.face("W", -113.4), front = m.face("N", 307.5); metal.rect(b.siding, 307.5, 322.2, -2.9, roof - 0.12, pale, 0.03); front.rect(b.siding, -113.4, -106, 1.2, roof - 0.12, pale, 0.03);
  for (let y = -2.7; y < 5; y += 0.32) { metal.rect(b.trim, 307.5, 322.2, y, y + 0.05, trim, 0.045); if (y > 1.3) front.rect(b.trim, -113.4, -106, y, y + 0.05, trim, 0.045); }
  plain(metal, [318.7, 321.1], ...up); plain(metal, [318.7, 321.1], ...low); plain(front, [-111.65, -109.15, -106.8], ...up); plain(front, [-111.65], ...low);
  m.box(b.siding, EV2.dark, DEEP, roof, charcoal); m.box(b.panel, [EV2.dark[0], EV2.dark[1] - 0.03, EV2.dark[2] + 0.03, EV2.dark[3]], -2.9, -2.3, trim, { roof: null });
  m.doors("w48359806", (f, at, y, e) => {
    if (e.width > 2.5) { f.rect(b.trim, at - 1.65, at + 1.65, y, y + 2.75, BLACK, 0.03); for (const i of [-1, 0, 1]) f.door(at + i * 1.02, y, 0.95, { h: 2.35, glass: 0.88, col: SASH, out: 0.07 }); return; }
    // The west and east doors stand in dark recesses
    if (e.width > 1.5) f.rect(b.trim, at - e.width / 2 - 0.45, at + e.width / 2 + 0.45, y, y + 2.65, BLACK, 0.03);
    if (e.width > 1.5) f.box(b.trim, at - 1.5, at + 1.5, y + 2.6, y + 2.85, 0.5, BLACK);
    f.door(at, y, e.width, { h: 2.25, glass: e.width > 1.5 ? 0.85 : 0, col: e.width > 1.5 ? SASH : RED.clone().multiplyScalar(0.8), out: 0.05 });
  });
}

/** Environment 3: grey and lime bands of glass, raised on columns over Environment 2. */
export function buildEV3(m: Hall): void {
  const { b } = m, grey = color(0x929089), dark = color(0x504f54), lime = color(0xa9bd4f), tan = color(0xb8a992), glass = color(0x5f7f80), { first, soffit, roof } = EV3, frame = color(0x46504f);
  m.solid(b.panel, EV3.foot, DEEP, first, tan, { roof: null }); m.solid(b.panel, EV3.north, first, roof, grey, { coping: grey, rise: 0.12 }); m.box(b.panel, EV3.body, soffit, roof, grey, { coping: grey, rise: 0.12, under: grey, skip: "N" });
  const strip = (f: Face, a: number, c: number, rows: [number, number][], step = 1.65) => { for (const [y0, y1] of rows) f.glaze(a, c, y0, y1, { panes: Math.max(1, Math.round((c - a) / step)), bars: y1 - y0 > 1.5 ? [(y0 + y1) / 2] : [], frame, glass, rim: 0.03 }); };
  const limes = (f: Face, a: number, c: number, low = true) => bands(f, b.panel, a, c, [...low ? [[6.25, 7.2, lime] as [number, number, THREE.Color]] : [], [11.25, 12.2, lime], [14.2, 15.2, lime]]), darks = (f: Face, spans: [number, number, number, number][]) => { for (const [a, c, y0, y1] of spans) f.rect(b.panel, a, c, y0, y1, dark, 0.025); };
  // North front
  const N = m.face("N", 284.3); strip(N, -108.2, -69.6, [[2.2, 4.2]]); strip(N, -85.7, -69.6, [[7.2, 8.2], [12.2, 13.3]]); strip(N, -108.2, -85.7, [[7.2, 9.2], [12.2, 14.2]]); limes(N, -108.3, -85.7); darks(N, [[-85.7, -76, 4.25, 7.15], [-85.7, -76, 8.25, 12.15], [-85.7, -76, 13.35, roof]]);
  strip(N, -108.2, -98.3, [[-2.75, 0.2]]); strip(N, -96.2, -95.6, [[-2.75, 0.2]]); bands(N, b.panel, -108.3, -95.5, [[0.3, 1.22, lime], [1.32, 2.2, lime]]); strip(N, -84, -72.5, [[-0.8, 0.3]]); N.rect(b.trim, -85.35, -84.1, -2.8, 0.3, dark, 0.03);
  // The slanted return, then the west front down to the south end
  const slant = m.slant([-108.3, 284.3], [-105.95, 292]); strip(slant.f, 0.1, slant.len - 0.1, [[2.2, 4.2], [7.2, 9.2], [12.2, 14.2]]); limes(slant.f, 0, slant.len);
  const W = m.face("W", -105.95); strip(W, 292.1, 295.5, [[2.2, 4.2], [7.2, 9.2], [12.2, 14.2]]); limes(W, 292, 294); darks(W, [[295.6, 300.8, 2.3, 9.2], [294, 300.8, 10.2, roof], [307.4, 314, 5.4, 8.3], [307.4, 314, 9.2, 13.3], [307.4, 314, 14.2, roof], [352, 353.9, soffit, roof]]);
  strip(W, 300.9, 307.3, [[2.35, 4.2], [7.2, 9.2], [12.2, 14.2]]); limes(W, 300.8, 307.4); strip(W, 314, 352, [[7.2, 9.2], [12.2, 14.2]]); limes(W, 314, 352, false);
  strip(m.face("W", -108.3), 284.4, 293.9, [[-2.75, 0.2]]); bands(m.face("W", -108.3), b.panel, 284.3, 294, [[0.3, 1.2, lime]]); m.face("W", -105.9).rect(b.panel, 294, 300.8, -3, 1.2, dark, 0.03); strip(m.face("S", 294), -108.2, -106, [[-2.75, 0.2]]);
  for (const [f, z] of [[m.face("W", -105.9), 303.36], [m.face("E", -75.45), 303.23]] as const) f.glaze(z - 2.6, z + 2.6, -2.72, 1.15, { panes: [z - 1, z + 1], bars: [-0.4], frame, glass });
  // East side with the tall stair window
  const E = m.face("E", -74.2), stairs = m.face("E", -75.45), wing = m.face("E", -69.5);
  strip(E, 314, 348, [[7.2, 9.2], [12.2, 14.2]]); limes(E, 314, 348, false); darks(E, [[307.4, 314, soffit, roof], [348, 353.2, soffit, roof]]);
  stairs.glaze(300.55, 305.95, 2.25, 16.2, { panes: 3, bars: pitch(3.3, 1.05, 13), frame, glass }); stairs.rect(b.panel, 300.5, 306, 1.18, 2.2, lime, 0.05); m.box(b.panel, [-75.45, 300.5, -73.6, 306], 1.25, 2.15, lime, { under: lime });
  strip(wing, 284.4, 297.2, [[2.2, 4.2], [7.2, 8.2], [12.2, 13.3]]); darks(wing, [[297.2, 300.4, 4.25, 7.2], [297.2, 300.4, 8.3, 12.2], [297.2, 300.4, 13.3, roof]]); darks(m.face("S", 300.4), [[-75.4, -69.5, 4.25, 7.2], [-75.4, -69.5, 8.3, 12.2], [-75.4, -69.5, 13.3, roof]]);
  // South front between its grey piers
  const S = m.face("S", 353.9); for (const [a, c] of [[-105, -96.4], [-94.9, -86.5], [-85, -77]] as Span[]) { strip(S, a, c, [[7, 10.1], [12, 14.2]], 1.45); bands(S, b.panel, a, c, [[11.25, 12, lime], [14.2, 15.2, lime], [15.2, roof, dark]]); }
  for (const x of [-95.65, -85.75]) S.box(b.panel, x - 0.72, x + 0.72, soffit, roof, 0.22, grey); S.rect(b.panel, -105.95, -105, soffit, roof, dark, 0.03);
  for (const [x, z] of EV3.columns) m.post(x, z, DEEP, soffit, 0.42, grey, 12);
  const braces = [-105.1, -95.2, -85.4, -77]; braces.slice(1).forEach((x, i) => { const a = braces[i] + 0.1, c = x - 0.8; m.brace([a, 353.4], soffit - 0.1, [c, 353.4], -2.7, 0.07, grey); m.brace([a, 353.4], -2.7, [c, 353.4], soffit - 0.1, 0.07, grey); });
  // The free-standing stair tower
  m.box(b.panel, EV3.stair, DEEP, roof + 0.1, grey, { coping: grey, rise: 0.1 }); m.face("S", EV3.stair[3]).rect(b.panel, EV3.stair[0], EV3.stair[2], -3.2, roof + 0.1, tan, 0.02); { const f = m.face("W", EV3.stair[0]); f.rect(b.panel, EV3.stair[1], EV3.stair[3], -3.2, 5.7, tan, 0.02); f.rect(b.panel, EV3.stair[1], EV3.stair[3], 5.7, roof + 0.1, dark, 0.02); }
  // Lime canopy over the west door, the long ledge along the roof of Environment 2, and its glass screen
  m.solid(b.panel, EV3.canopy, 1.2, 2.3, lime, { under: tan, roof: color(0x8c8b84) }); m.solid(b.panel, EV3.ledge, soffit, 6.4, lime, { under: grey, roof: color(0x8c8b84) }); m.box(b.panel, EV3.ledgeEast, soffit, 6.4, lime, { under: grey, roof: color(0x8c8b84), skip: "W" });
  for (const [x, z] of [[-115.2, 310.2], [-112.6, 301.2], [-110, 293]]) m.post(x, z, DEEP, 1.25, 0.1, grey, 8);
  for (const [s, line, a, c] of [["W", -113, 333, 346.1], ["N", 333, -113, -106], ["S", 346.1, -113, -106]] as const) { const f = m.face(s, line); for (const face of [f, m.face(s === "W" ? "E" : s === "N" ? "S" : "N", line)]) face.glaze(a, c, 6.42, 7.4, { panes: Math.round((c - a) / 1.6), frame, glass, rim: 0.03 }); }
  // Roof: plant rooms, three wedge skylights and rows of solar panels
  m.box(b.siding, EV3.plant, roof - 0.05, 21.8, grey, { coping: dark, rise: 0.1 }); m.box(b.siding, EV3.stack, 21.7, 25.2, grey, { coping: dark, rise: 0.1 }); m.box(b.siding, EV3.plantSouth, roof - 0.05, 22, grey, { coping: dark, rise: 0.1 }); m.face("S", EV3.plantSouth[3]).rect(b.siding, -86, -80, roof, 22, dark, 0.03);
  for (const [f, spans] of [[m.face("N", EV3.plant[1]), [[-79.6, -77.2], [-85.2, -83.6], [-89.6, -89]]]] as const) for (const [a, c] of spans) f.louver(a, c, 19.7, 20.8);
  m.wedge([-99.6, 300.6, -77.6, 306], roof, 19.9, 18, grey, PANE); m.wedge([-94, 315, -86.2, 320.2], roof, 20.3, 18, grey, PANE); m.wedge([-94.8, 332, -86.2, 337], roof, 20.6, 18.2, grey, PANE);
  const cells = color(0x26334a); for (const [z0, z1, y0, y1] of [[307.2, 312.8, 19.7, 18.6], [314.6, 318.8, 19.4, 18.6], [320.4, 324.2, 19.2, 18.5], [325.8, 329.6, 19.3, 18.6], [331.2, 335, 19.3, 18.6], [336.4, 340, 19.3, 18.5]]) m.wedge([-104.2, z0, -96.6, z1], roof, y0, y1, grey, cells, true); m.wedge([-104.8, 341, -86.4, 352.6], roof, 20.3, 18.2, grey, cells, true);
  m.doors("w167411346", (f, at, y, e) => e.width > 1.5 ? glassDoor(f, at, y, e.width, y + 2.3, frame, 0.1) : f.door(at, y, e.width, { h: 2.2, col: grey, frame: dark }));
}
