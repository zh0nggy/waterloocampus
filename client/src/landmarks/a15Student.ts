import type { Vec2 } from "@wc/shared";
import { ADDITION, cutNiche, hall, LINK_POSTS, PAC, PAC_LINK, SAIL, SHELTER, SHELTERS, SLC, SLC_BRIDGE, type Box } from "../a15Plans";
import { PAC_, SLC_, SLC_FLOOR } from "../a15Site";
import { arc } from "../a14Plans";
import { DARK, GLASS } from "./a04Walls";
import { color } from "./a05Shell";
import { ALU, about, BLACK, BRONZE_TRIM, BUFF, boxOf, CHARCOAL, CONCRETE_WARM, DEEP, glassDoors, Quarter, ribbon, SOFT, VISION, windows, type Span } from "./a15Kit";
import type { Face } from "./a14Kit";

// The Physical Activities Complex, the Student Life Centre with its addition
// and bridges, and the shelters of the gathering place (A15).

const PAC_BRICK = color(0x8d5340), SEAM = color(0x50535b), PANEL = color(0xe7e6e0), FEET = color(0x5b5a52), BRONZE = color(0x6b5548), POST_GREY = color(0x8d929b);
const UMBER = color(0x6f5a4d), PANEL_TEAL = color(0x4d7f7f), SLC_BRICK = color(0x885841), PAVILION = color(0xd8d6cd), GOLDEN = color(0xb68c63), PRECAST = color(0x46464f), PLAZA = color(0x56575b), JADE = color(0x428585), JADE_PALE = color(0x659595), SEDUM = color(0x5f6b4c), CREAM = color(0xc9c3b2);

/** A deep bronze canopy over a door. */
function canopy(f: Face, at: number, width: number, y0: number, y1: number, deep = 0.7): void {
  f.box(f.m.b.trim, at - width / 2, at + width / 2, y0, y1, deep, BRONZE); f.box(f.m.b.trim, at - width / 2 - 0.04, at + width / 2 + 0.04, y1 - 0.1, y1 + 0.04, deep + 0.06, CHARCOAL);
}

export function buildPhysicalActivities(q: Quarter): void {
  const m = q.turned("hall"), { b } = m, [hu, hv, hs, ht] = PAC.hall, brick = (box: Box, top: number, foot = -4, skip = "") => { m.box(b.brick, box, foot, top, PAC_BRICK, { roof: SEAM, coping: CHARCOAL, rise: 0.12, skip }); };
  // The gymnasium under its white fascia, with a light strip below it
  m.box(b.brick, PAC.hall, 4, 11.5, PAC_BRICK, { roof: null }); m.box(b.panel, PAC.hall, 11.5, 12, ALU, { roof: null }); m.box(b.panel, PAC.hall, 12, 14.2, PANEL, { roof: color(0x8c8d8c), coping: CHARCOAL, rise: 0.15 });
  // Long roofs run down on all four sides between the towers
  const side = (low: [Vec2, Vec2], y0: number, high: [Vec2, Vec2], y1: number, foot = -4) => {
    const [a, c] = low, [p, s] = high, count = Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 1.45);
    m.along([a, c], (f, len) => { f.rect(b.brick, 0, len, foot, y0, PAC_BRICK, 0); f.box(b.trim, -0.1, len + 0.1, y0 - 0.28, y0 + 0.05, 0.14, ALU); });
    m.plane(b.panel, [[a[0], y0, a[1]], [c[0], y0, c[1]], [s[0], y1, s[1]], [p[0], y1, p[1]]], SEAM);
    m.cheek(b.brick, p, foot, y1, a, y0, PAC_BRICK); m.cheek(b.brick, c, foot, y0, s, y1, PAC_BRICK);
    for (let i = 1; i < count; i++) { const t = i / count, at = (u: Vec2, v: Vec2): Vec2 => [u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t], l = at(a, c), h = at(p, s); m.bar([l[0], y0 + 0.03, l[1]], [h[0], y1 + 0.03, h[1]], 0.035, CHARCOAL, b.panel); }
    for (const [l, h] of [[a, p], [c, s]]) m.bar([l[0], y0 + 0.04, l[1]], [h[0], y1 + 0.04, h[1]], 0.1, ALU, b.panel);
  };
  const [su, , ss, sv] = PAC.south, [nu, nv, ns] = PAC.north, [wu, wv, , wt] = PAC.west, [, ev, es, et] = PAC.east;
  side([[su, sv], [ss, sv]], 5.5, [[su, ht], [ss, ht]], 11.8); side([[ns, nv], [nu, nv]], 5.5, [[ns, hv], [nu, hv]], 11.8);
  side([[wu, wv], [wu, wt]], 9.86, [[hu, wv], [hu, wt]], 11.8); side([[es, et], [es, ev]], 9.86, [[hs, et], [hs, ev]], 11.8);
  brick([PAC.bay[0], PAC.bay[1], wu + 0.1, PAC.bay[3]], 6.4); m.box(b.trim, PAC.bay, 6.4, 6.6, ALU, { roof: SEAM });
  // Each corner has a low block, a steep octagonal foot and a concrete tower
  PAC.corners.forEach(box => brick(box, 4.35));
  PAC.towers.forEach(([a, c, d, e], i) => {
    const [l, t, r, o] = PAC.steps[[1, 2, 0, 3][i]], w = i === 0 || i === 2 ? -1 : 1, n = i < 2 ? -1 : 1;
    // Only the corner that points away from the hall is cut
    const cut = ([x0, z0, x1, z1]: Box, k: number): Vec2[] => { const x = w < 0 ? x0 : x1, u = w < 0 ? x1 : x0, z = n < 0 ? z0 : z1, v = n < 0 ? z1 : z0; return [[u, v], [x, v], [x, z - n * k], [x - w * k, z], [u, z]]; };
    const foot = cut([l, t, r, o], 5), shaft = cut([a, c, d, e], 1.3);
    m.solid(b.panel, foot, 4.2, 5.5, CHARCOAL, { roof: null }); m.loft(b.panel, foot, 5.5, shaft, 10.4, FEET);
    m.solid(b.panel, shaft, 10.3, 16.6, CONCRETE_WARM, { roof: SEAM, coping: CHARCOAL, rise: 0.1 });
    for (let k = 0; k < foot.length; k++) { const p = foot[k], s = foot[(k + 1) % foot.length], g = shaft[k], h = shaft[(k + 1) % foot.length]; for (const u of [0, 0.5]) m.bar([p[0] + (s[0] - p[0]) * u, 5.54, p[1] + (s[1] - p[1]) * u], [g[0] + (h[0] - g[0]) * u, 10.44, g[1] + (h[1] - g[1]) * u], 0.05, u ? CHARCOAL : ALU, b.panel); }
    const back = m.face(w < 0 ? "E" : "W", w < 0 ? d : a); ribbon(back, c + 0.5, e - 0.5, 14.5, 16.4, 0.9, { frame: DARK });
  });

  // Fitness wing on the side of the Student Life Centre
  brick(PAC.cardio, 4.45); brick(PAC.planter, 0.75); m.box(b.trim, PAC.planter, 0.75, 0.9, ALU, { roof: SEAM });
  m.box(b.brick, PAC.store, -4, 1.45, PAC_BRICK, { roof: SEAM, coping: CHARCOAL, rise: 0.08 }); m.box(b.brick, PAC.sill, -4, 0.72, PAC_BRICK, { roof: CHARCOAL, coping: CHARCOAL, rise: 0.06 });
  windows(m.face("E", PAC.sill[2]), [[-73.3, -64.4]], -0.9, 0.2, { frame: ALU, panes: 6 }, ALU);
  const east = m.face("E", PAC.cardio[2]), south = m.face("S", PAC.cardio[3]);
  windows(east, [[-99.2, -93.8], [-92.4, -86], [-84.6, -78.6], [-77.2, -71.2], [-69.9, -63.9]], 1.45, 3.5, { frame: ALU, panes: 5 }, ALU);
  windows(south, [[-172.6, -168.3], [-167.3, -164.4]], 1.5, 3.4, { frame: ALU }, ALU);
  for (let i = 0; i < 4; i++) m.box(b.panel, [-172.4, -89.4 + i * 5.47, -169.8, -86.9 + i * 5.47], 4.4, 5.1, SOFT, { roof: SOFT });
  m.box(b.panel, PAC.lantern, 4.2, 7, CHARCOAL, { roof: SEAM, coping: BLACK, rise: 0.08 });
  // Pool and its foyer on the north side
  const pool = PAC.gym, block = (box: Box, base: number, top: number, skip = "") => { m.box(b.panel, box, -4, base, CONCRETE_WARM, { roof: null, skip }); m.box(b.brick, box, base, top, PAC_BRICK, { roof: SEAM, coping: CHARCOAL, rise: 0.1, skip }); };
  block(pool, 2, 5.4); block(PAC.neck, 0.5, 5.4); PAC.porches.forEach((c, i) => m.box(b.brick, c, -3, PAC.porch[i], PAC_BRICK, { roof: SEAM, coping: CHARCOAL, rise: 0.08 }));
  const end = m.face("N", pool[1]); windows(end, about([-218.6], 1.7), 0.5, 2.9, { frame: ALU, panes: 2 }); end.louver(-219.5, -217.7, 2.95, 4.9);
 
  // Brick runs down to the ground on the north end only
  end.rect(b.brick, pool[0], pool[2], -4, 2.02, PAC_BRICK, 0.02);

  m.entrances(PAC_, (f, at, y, { width }) => { f.rect(b.panel, at - width / 2 - 0.1, at + width / 2 + 0.1, y - 3, y, CONCRETE_WARM, 0.03); glassDoors(f, at, y, width, at < -190 && f.side === "N" || width === 4.2 ? { top: y + 2.1 } : {}); if (width === 1.9) f.box(b.trim, at - 1.05, at + 1.05, y + 2.15, y + 2.25, 0.3, ALU); else if (width === 4.2) f.box(b.trim, at - 2.4, at + 2.4, y + 2.55, y + 2.75, 0.5, CHARCOAL); else canopy(f, at, width + 1.6, y + 2.5, y + 3.15); });
}

/** Glazed link between the two buildings. It climbs from the entrance of the gym over a solid base, then goes on over posts to the Student Life Centre. */
const LINK_FOOT = (u: number): number => u < -163.4 ? 0.33 + (u + 173.4) * 0.15 : 1.83 + Math.max(0, u + 162) * 0.131;
export function buildStudentLink(q: Quarter): void {
  const m = q.turned("hall"), { b } = m, [a, n, c, s] = PAC_LINK, knee = -163.4;
  // Both ends of each part: its floor beam, the glass over that, and the head beam up to the roof
  for (const [u0, u1, head, top] of [[a, knee, [4.2, 4.7], [4.85, 5.35]], [knee, c, [6, 6.9], [6.6, 7.5]]] as [number, number, Vec2, Vec2][]) {
    const foot: Vec2 = [LINK_FOOT(u0), LINK_FOOT(u1)], sill: Vec2 = [foot[0] + 0.94, foot[1] + 0.94], count = Math.round((u1 - u0) / 1.1);
    for (const v of [n, s]) {
      const out = v === n ? -1 : 1, band = (acc: typeof b.panel, low: Vec2, high: Vec2, col: typeof SOFT, off: number) => { const at = v + out * off, k: [number, number, number][] = [[u0, low[0], at], [u1, low[1], at], [u1, high[1], at], [u0, high[0], at]]; m.plane(acc, v === s ? k : [k[1], k[0], k[3], k[2]], col); };
      band(b.panel, foot, sill, SOFT, 0.06); band(b.trim, [foot[0] + 0.3, foot[1] + 0.3], [foot[0] + 0.42, foot[1] + 0.42], BLACK, 0.08); band(b.glass, sill, head, VISION, 0.03); band(b.panel, head, top, SOFT, 0.06);
      if (u1 === knee) band(b.panel, [-3, -3], [foot[0] + 0.02, foot[1] + 0.02], CONCRETE_WARM, 0);
      for (let j = 0; j <= count; j++) { const t = j / count, u = u0 + (u1 - u0) * t; m.bar([u, sill[0] + (sill[1] - sill[0]) * t - 0.1, v + out * 0.08], [u + 0.001, head[0] + (head[1] - head[0]) * t + 0.1, v + out * 0.08], 0.06, ALU); }
    }
    m.plane(b.roof, [[u0, top[0], s], [u1, top[1], s], [u1, top[1], n], [u0, top[0], n]], SEAM); m.plane(b.trim, [[u0, foot[0], n], [u1, foot[1], n], [u1, foot[1], s], [u0, foot[0], s]], SOFT);
  }
  m.face("W", knee).rect(b.panel, n, s, 5.3, 6.6, SOFT, 0.02); m.face("E", knee).rect(b.panel, n, s, -3, 1.85, CONCRETE_WARM, 0.02);
  // Square posts in pairs with pale feet and caps, and a beam across each pair
  LINK_POSTS.forEach(([l, t, r, o], i) => {
    const y = LINK_FOOT((l + r) / 2), foot = m.ground((l + r) / 2, (t + o) / 2), wide = (d: number): Box => [l - d, t - d, r + d, o + d];
    m.box(b.trim, [l, t, r, o], foot - 0.6, y - 0.3, POST_GREY, { roof: null }); m.box(b.panel, wide(0.07), foot - 0.3, foot + 0.22, SOFT, { roof: SOFT }); m.box(b.panel, wide(0.1), y - 0.42, y + 0.02, SOFT, { roof: null, under: SOFT });
    if (i % 2 === 0) m.box(b.panel, [l + 0.05, t, r - 0.05, s], y - 0.3, y + 0.01, SOFT, { roof: null, under: SOFT });
  });
}

export function buildStudentLife(q: Quarter): void {
  const m = q.turned("hall"), { b } = m, plain = q;
  const roof = { roof: color(0x6b6a66), coping: BRONZE_TRIM, rise: 0.12 };
  // Ground floor: brick with tall glazed bays under a bronze fascia
  m.solid(b.brick, cutNiche(SLC.ground), -3.6, 4.1, SLC_BRICK, { roof: null }); m.box(b.brick, SLC.niche, 2.65, 4.1, SLC_BRICK, { roof: null, under: SOFT });
  m.box(b.panel, SLC.awning, 2.95, 3.2, SOFT, { roof: SOFT, under: SOFT }); for (const [u, v] of SLC.posts) m.box(b.trim, [u - 0.08, v - 0.08, u + 0.08, v + 0.08], -0.4, 2.95, ALU, { roof: null }); m.solid(b.trim, SLC.ground, 4.1, 4.45, BRONZE_TRIM, { roof: roof.roof, coping: ALU, rise: 0.06 });
  const tall = { frame: ALU, glass: VISION }, S = (v: number) => m.face("S", v), E = (u: number) => m.face("E", u), W = (u: number) => m.face("W", u);
  for (const c of [-131.75, -116.8]) { S(0).glaze(c - 3.2, c + 3.2, 0.35, 3, { ...tall, panes: 5, bars: [2.2] }); }
  S(2.6).glaze(-144, -135.7, 0.4, 3.6, { ...tall, panes: 6, bars: [2.4] }); windows(W(-144.5), [[-6.7, -5.6], [-3.2, -2.2]], 0.9, 3.4, tall); windows(W(-144.5), [[0.9, 2.4]], 0.4, 3.6, tall);
  S(1.6).glaze(-108.8, -89.1, 0.15, 4, { ...tall, panes: 13, bars: [1.25, 2.7] }); E(-88.8).glaze(-7.8, 1.3, 0.15, 4, { ...tall, panes: 6, bars: [1.25, 2.7] }); S(1.6).box(b.trim, -109.4, -88, 4.08, 4.3, 0.9, PAVILION); E(-88.8).box(b.trim, -8, 2.4, 4.08, 4.3, 0.8, PAVILION);
  // The bay beside the dock is glazed down to the yard
  S(-8.3).glaze(-151.1, -144.7, 0.6, 3.85, { ...tall, frame: BLACK, panes: 5, bars: [3.1] }); S(-8.3).rect(b.panel, -151.3, -144.5, -3.6, 0.2, CONCRETE_WARM, 0.03); S(-8.3).rect(b.panel, -151.3, -144.5, 0.2, 0.6, SOFT, 0.05); W(-151.3).glaze(-17.6, -8.4, 0.6, 3.85, { ...tall, frame: BLACK, panes: 8, bars: [3.1] }); W(-151.3).glaze(-17.6, -8.4, -3, 0, { ...tall, frame: BLACK, panes: 8, bars: [-1.9] }); W(-151.3).rect(b.panel, -17.7, -8.3, 0, 0.6, SOFT, 0.05); W(-151.3).rect(b.panel, -17.7, -8.3, 3.85, 4.2, CONCRETE_WARM, 0.05);
  E(-89.5).glaze(-34.6, -28.7, -0.95, 3.6, { ...tall, frame: DEEP, panes: 5, bars: [1.2] }); E(-89.5).glaze(-26.1, -20.1, -0.95, 3.6, { ...tall, frame: DEEP, panes: 5, bars: [1.2] }); E(-90.4).glaze(-50.5, -44.1, -0.95, 3.4, { ...tall, frame: DEEP, panes: 5, bars: [1.2] }); E(-90.4).glaze(-41, -38.9, -0.95, 3.4, { ...tall, frame: DEEP, panes: 2, bars: [1.2] });
  // Clerestories and brick boxes on its roof
  m.solid(b.brick, SLC.upper, 4.3, 5.65, SLC_BRICK, { ...roof, roof: color(0x77756f) });
  const vents = (f: Face, spans: Span[]) => { for (const [a, c] of spans) f.glaze(a, c, 4.62, 5.4, { panes: Math.round((c - a) / 0.75), frame: BLACK, glass: DEEP }); };
  vents(E(-97), [[-33.8, -29], [-28.4, -21.8]]); vents(E(-99.1), [[-50.2, -40.6]]); vents(S(-8.8), [[-108.4, -101.4], [-100.6, -95.2]]);
  for (const box of [...SLC.lifts, [-122.5, -6.3, -118.9, -4.2], [-141.3, -7, -138.2, -4.8], [-134.7, -8.7, -131.7, -6.6], [-145.2, -14.4, -143.5, -12.3]] as Box[]) m.box(b.brick, box, 4.3, 7.15, SLC_BRICK, { ...roof, rise: 0.08 });
  m.units(4.45, [[-128, -12, 2.4, 1.6, 0.8], [-139, -30, 2.4, 1.6, 0.8]]); m.units(5.65, [[-102.5, -28, 2.2, 1.6, 0.8], [-103.5, -44, 2.2, 1.6, 0.8]]);
  // Offices in the corner beside the dock
  m.box(b.brick, SLC.tower, -3.6, 8.15, SLC_BRICK, { ...roof, coping: ALU }); const desk = W(SLC.tower[0]);
  for (let i = 0; i < 11; i++) for (const [y0, y1] of [[0.5, 3.5], [5, 7.1]] as const) desk.glaze(-52.4 + i * 1.44, -51.2 + i * 1.44, y0, y1, { glass: VISION, frame: DARK, bars: [y0 + 1] });
  // Great Hall: dark brick piers with lights between them, a white fascia and a low roof with nine round lights
  m.box(b.brick, SLC.great, 4.3, 8.1, color(0x5a3d33), { roof: null });
  for (const [f, from, to] of [[S(SLC.great[3]), SLC.great[0], SLC.great[2]], [W(SLC.great[0]), SLC.great[1], SLC.great[3]], [E(SLC.great[2]), SLC.great[1], SLC.great[3]]] as [Face, number, number][]) { const n = 17, step = (to - from) / n; for (let i = 0; i < n; i++) if (i % 5 !== 4) { f.rect(b.panel, from + step * (i + 0.12), from + step * (i + 0.42), 4.65, 8, CREAM, 0.04); f.rect(b.glass, from + step * (i + 0.5), from + step * (i + 0.92), 4.65, 8, DEEP, 0.04); } }
  m.box(b.panel, SLC.brow, 8.1, 8.95, PAVILION, { roof: null, under: PAVILION });
  { const [l, t, r, o] = SLC.brow, u = (l + r) / 2, v = (t + o) / 2, mid: Vec2[] = [[u - 3.7, v + 3.7], [u + 3.7, v + 3.7], [u + 3.7, v - 3.7], [u - 3.7, v - 3.7]], low = boxOf(SLC.brow);
    m.loft(b.roof, low, 8.95, mid, 10.3, color(0x625f5b)); m.cap(b.roof, [u - 3.7, v - 3.7, u + 3.7, v + 3.7], 10.3, BLACK); mid.forEach((p, i) => { const k = low[i], n = mid[(i + 1) % 4]; m.bar([k[0], 8.98, k[1]], [p[0], 10.33, p[1]], 0.09, SOFT); m.bar([p[0], 10.33, p[1]], [n[0], 10.33, n[1]], 0.09, SOFT); });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) m.post(u + (i - 1.5) * 1.8, v + (j - 1.5) * 1.8, 10.2, 10.62, 0.76, SOFT, 12); }

  // Pale top floor that bends round the lawn on the roof
  m.solid(b.panel, SLC.top, 4.3, 12.4, PAVILION, { roof: color(0x6b6a66), coping: ALU, rise: 0.12 });
  S(-42.4).glaze(-131, -125.3, 10.2, 11.6, { glass: VISION, frame: DARK, panes: 5 }); for (const x of [-120.5, -118.3]) S(-42.4).glaze(x - 0.45, x + 0.45, 9.4, 11.6, { glass: SOFT, frame: ALU }); S(-45).glaze(-138.3, -136.6, 4.8, 6.6, { glass: VISION, frame: DARK, panes: 2 });
  m.along([[-143.5, -62.4], [-143.5, -58.9], [-147.4, -58.9], [-147.4, -52.7], [-140.6, -52.7]], (f, len, i) => { f.rect(b.brick, 0, len, i ? -1 : 4.3, 12.1, SLC_BRICK, 0.03); if (i) for (const y of [4.3, 8.15]) f.box(b.trim, 0, len, y, y + 0.1, 0.06, ALU); });
  m.solid(b.brick, SLC.lobby, -1, 4.35, SLC_BRICK, { roof: SOFT }); m.along([[-144.65, -58.9], [-147.4, -58.9], [-147.4, -52.7]], (f, len) => f.box(b.panel, 0, len, -1, 0.28, 0.07, SOFT));
  m.along([[-141.5, -77.6], [-146.7, -76.4], [-145.4, -62.4], [-143.5, -62.4]], (f, len, i) => { if (!i) f.box(b.panel, 0.25, 4.1, 4.3, 8.2, 0.14, PAVILION); f.rect(b.brick, 0, len, -1, 12.1, BUFF, 0.03); f.rect(b.trim, 0, len, 12.1, 12.4, CREAM, 0.05); });
  m.along([[-146.7, -76.4], [-145.4, -62.4]], f => windows(f, [[1.9, 3.1], [10.8, 12]], 4.8, 11.2, { frame: DARK, bars: [7, 7.6] }));
  const bend: Vec2[] = SLC.top.slice(10, 18), curve = (f: Face, len: number, y0: number, y1: number) => { f.rect(b.panel, 0, len, y0 - 0.45, y1 + 0.5, PAVILION, 0.03); f.glaze(0.05, len - 0.05, y0, y1, { panes: Math.max(1, Math.round(len / 1.2)), rim: 0, frame: DARK, glass: VISION }); };
  m.along(bend, (f, len) => curve(f, len, 8.6, 11.9));
  // The floor below it, and the glazed ground floor under the green roof
  const deck = { roof: roof.roof, coping: ALU, rise: 0.12 };
  plain.solid(b.brick, SLC.rear, -3.6, 8.2, BUFF, { roof: null }); plain.solid(b.panel, SLC.ring, 4.3, 8.2, PAVILION, deck); plain.solid(b.brick, SLC.wall, -1.6, 4.4, SLC_BRICK, { roof: null }); plain.solid(b.panel, SLC.wall, 4.4, 8.5, GOLDEN, { ...deck, rise: 0.1 });
  const rim: Vec2[] = [...SLC.terrace.slice(2, -2), [-27, -143.6]]; plain.along(rim, (f, len) => curve(f, len, 4.8, 8));
  plain.solid(b.panel, SLC.hall, -1, 4, CREAM, { roof: null }); plain.solid(b.trim, SLC.terrace, 4, 4.38, SOFT, { roof: SEDUM, under: SOFT, coping: ALU, rise: 0.05 }); plain.box(b.panel, [-19.6, -143.6, -16.9, -106.4], 4.3, 4.5, SOFT, { roof: SOFT });
  for (const r of [8.4, 9.1]) plain.solid(b.trim, [...arc(-27, -127, r, 90, 270, 16), ...arc(-27, -127, r - 0.14, 270, 90, 16)], 4.3, 4.46, SOFT, { roof: SOFT });
  const front = plain.face("E", -19.7); for (const [a, c] of [[-143.1, -136.8], [-136.2, -128.6], [-128, -121.6], [-121, -114], [-113.4, -107]]) front.glaze(a, c, 0.15, 3.85, { panes: 5, bars: [2.5], frame: ALU, glass: VISION }); plain.face("S", -106.6).glaze(-26.7, -20, 0.15, 3.85, { panes: 5, bars: [2.5], frame: ALU, glass: VISION });
  for (const z of [-140.6, -133.4, -126.2, -119, -111.8, -107]) plain.post(-17.2, z, -0.6, 4.05, 0.17, SOFT, 10);

  // ---- Addition ----
  const pale = { roof: color(0x8b8c89), coping: ALU, rise: 0.12 }, { bar, north, loft } = ADDITION;
  plain.solid(b.panel, bar, -0.8, 12.5, PRECAST, pale); plain.solid(b.panel, north, -0.8, 13.85, PRECAST, pale); plain.solid(b.panel, loft, 12.4, 16.65, PRECAST, pale); for (const box of ADDITION.lights) plain.box(b.trim, box, 16.6, 17.8, ALU, { roof: ALU }); plain.units(12.55, [[-24, -152, 2.6, 1.8, 1], [-30.5, -198, 2.6, 1.8, 1]]);
  for (const [z, r] of [[-155.3, 0.55], [-157.4, 0.55], [-159.6, 0.55]]) plain.post(-29.5, z, 12.4, 14.2, r, ALU, 12);
  // Its long front has white columns, glass behind them and two storeys of white blades
  plain.along([[-17.7, -141.6], [-18, -177], [-21.3, -210.2]], (f, len, i) => {
    f.rect(b.panel, 0, len, 5.5, 12.5, PAVILION, 0.05); f.glaze(0.15, len - 0.15, 0.4, 5.4, { panes: Math.round(len / 1.45), bars: [2.75, 4.5], rim: 0, frame: BLACK, glass: VISION, out: 0.02 }); f.rect(b.panel, 0, len, -0.8, 0.4, SOFT, 0.05);
    for (const [y0, y1] of [[6.4, 7.9], [8.5, 11.6]]) f.glaze(0.2, len - 0.2, y0, y1, { rim: 0, frame: SOFT, glass: VISION, out: 0.03 });
    for (let s = 0.45; s < len; s += 1.45) f.box(b.trim, s - 0.06, s + 0.06, 6.2, 12.4, 0.32, PAVILION, 0.05);
    for (const s of i ? [1.5, 5.8, 10.1, 14.5, 18.8, 23.2, 27.5, 32.8] : [0.45, 8.25, 12.6, 16.95, 21.3, 25.65, 30]) f.box(b.panel, s - 0.32, s + 0.32, -0.8, 5.6, 0.5, PAVILION, -0.02); f.box(b.panel, 0, len, 5.5, 5.75, 0.5, PAVILION);
    // The last of its doors stands in the bay beside the dark corner
    if (i) { const s = 30.15, y = Math.max(SLC_FLOOR - plain.floor, f.base(s)); glassDoors(f, s, y, 3.6, { frame: ALU }); f.box(b.trim, s - 2.1, s + 2.1, y + 2.5, y + 3.05, 0.55, UMBER); }
  });
  const lounge = plain.face("S", -141.6); lounge.rect(b.panel, -26.8, -17.7, 4.4, 12.5, PAVILION, 0.05); ribbon(lounge, -26.6, -17.9, 4.7, 7.9, 1.1, { frame: ALU }); ribbon(lounge, -26.6, -17.9, 8.5, 11.6, 1.1, { frame: ALU });
  // North end: a tall glazed corner beside plain dark precast
  plain.along([[-21.7, -210.2], [-22.4, -236.6]], (f, len) => { f.glaze(5, len - 0.2, 0.15, 13.4, { panes: 15, bars: [3.2, 6.6, 10], frame: ALU, glass: VISION }); f.rect(b.panel, 0, 4.9, -0.8, 13.6, UMBER, 0.05); f.box(b.trim, 0.4, 3.9, 3.5, 11.6, 0.2, color(0x3b302a)); for (const y of [3.42, 11.6]) f.box(b.trim, 0.36, 3.94, y, y + 0.1, 0.24, PAVILION); }); plain.face("N", -236.6).glaze(-27.2, -22.7, 0.15, 13.4, { panes: 4, bars: [3.2, 6.6, 10], frame: ALU, glass: VISION });
  plain.along([[-53.4, -210.2], [-27.5, -236.6]].reverse() as Vec2[], (f, len) => { for (let s = 4.6; s < len - 1; s += 4.6) f.rect(b.trim, s - 0.03, s + 0.03, 0, 13.7, BLACK, 0.02); });
  // Glazed study floors over the brick court, and the dark stair hall beside them
  plain.along([[-40.2, -159.7], [-41.4, -181]].reverse() as Vec2[], (f, len) => { const l = len; f.rect(b.panel, 0, l, 9, 12.5, PLAZA, 0.03); f.glaze(0.4, l - 0.3, 3.6, 8.9, { panes: 16, bars: [5.3, 7.9], frame: BLACK, glass: VISION }); for (const s of [0.15, 4, 7.85]) f.glaze(s, s + 3.45, 0.05, 3.45, { panes: 4, bars: [2.35], frame: BLACK, glass: VISION }); for (const s of [1.87, 5.72, 9.57]) glassDoors(f, s, 0.05, 3.1, { frame: BLACK }); f.rect(b.panel, 0.3, l, 9.1, 10.6, SOFT, 0.06); f.rect(b.panel, 0.3, l, 10.8, 12.2, SOFT, 0.06); });
  plain.along([[-55.6, -194.6], [-41.4, -181]], (f, len) => { f.glaze(1, 10.2, 0.3, 4.9, { panes: 8, bars: [3], frame: ALU, glass: VISION });
    // Teal panels between dark fins with a window over them, then the tall glass over the way in
    f.box(b.panel, 2.2, 10.2, 6.6, 9.95, 0.2, PANEL_TEAL); for (let i = 0; i <= 6; i++) { const s = 2.2 + i * 8 / 6; f.box(b.trim, s - 0.05, s + 0.05, i === 6 ? 5 : 6.55, 10.15, 0.32, BLACK); } f.glaze(4.4, 9.4, 10.1, 11.95, { panes: 3, frame: BLACK, glass: VISION });
    f.glaze(14.25, 17.8, 0.05, 12.3, { panes: 2, bars: [2.6, 4.95, 7.3, 9.7], frame: BLACK, glass: VISION }); f.box(b.trim, 15.93, 16.11, 2.6, 12.4, 0.24, ALU); });
  // The buff wall that closes the court towards the older building
  // Blank white panels in the corner of the terrace
  plain.along([hall(-138.5, -89.1), hall(-141.5, -77.6)], (f, len) => { f.box(b.panel, 7.05, 7.3, 4.1, 7.8, 0.9, PAVILION); windows(f, [[2.9, 4.5]], 4.8, 11.2, { frame: DARK, bars: [7, 7.6] }); f.rect(b.brick, 0, len, -1, 12.1, BUFF, 0.03); f.rect(b.trim, 0, len, 12.1, 12.4, CREAM, 0.05); });

  const inward = (f: Face, at: number, y: number, width: number) => { glassDoors(f, at, y, width, { frame: f.side === "S" && at < -150 ? BLACK : ALU }); };
  m.entrances(SLC_, (f, at, y, { width, at: [u] }) => { if (u === SLC.niche[2]) f.glaze(SLC.niche[1] + 0.05, SLC.niche[3] - 0.05, y + 0.05, y + 2.6, { panes: 4, bars: [y + 2.3], rim: 0, frame: ALU, glass: VISION }); inward(f, at, y, width); }); plain.entrances(SLC_, (f, at, y, { width, at: [x] }) => { if (f.side === "W" || x === -21) return; if (f.side === "S") f.glaze(-26.9, -19.8, y + 0.05, y + 3.85, { panes: 7, bars: [y + 2.4], rim: 0.04, frame: UMBER, glass: VISION }); glassDoors(f, at, y, width, { frame: f.side === "S" ? UMBER : ALU }); if (f.side === "E") f.box(b.trim, at - width / 2 - 0.4, at + width / 2 + 0.4, y + 2.5, y + 3.05, 0.55, UMBER); });
  S(-1.7).rect(b.panel, -113.3, -109.2, 2.75, 4.05, ALU, 0.06);
}

/** The bridge to Mathematics & Computer, and the vaulted sail over the walk beside it. */
export function buildStudentBridge(q: Quarter): void {
  const { b } = q, { a, b: to, foot, top, half, end } = SLC_BRIDGE, long = to[0] - a[0], count = 38;
  for (const s of [-1, 1]) {
    const z = a[1] + s * half, at = (x: number, l: number, h: number, t: number, out: number): [number, number, number] => { const k = (x - a[0]) / long, y0 = foot[0] + (foot[1] - foot[0]) * k, y1 = top[0] + (top[1] - top[0]) * k; return [x, y0 + (y1 - y0) * t, z + s * out + l * h * 0]; };
    const strip = (t0: number, t1: number, col = JADE, acc = b.panel, out = 0.02) => { const k = [at(a[0], 0, 0, t0, out), at(to[0], 0, 0, t0, out), at(to[0], 0, 0, t1, out), at(a[0], 0, 0, t1, out)]; q.plane(acc, s > 0 ? k : [k[1], k[0], k[3], k[2]], col); };
    strip(0, 1); strip(0.26, 0.78, VISION, b.glass, 0.05); strip(0.97, 1.02, ALU, b.trim, 0.08); strip(-0.01, 0.03, ALU, b.trim, 0.08);
    for (let i = 0; i <= count; i++) { const x = a[0] + long * i / count; q.bar(at(x, 0, 0, 0.02, 0.09), at(x + 0.001, 0, 0, 0.98, 0.09), 0.035, JADE_PALE); }
  }
  const [[x0, z0], [x1]] = [a, to]; q.plane(b.roof, [[x0, top[0], z0 + half], [x1, top[1], z0 + half], [x1, top[1], z0 - half], [x0, top[0], z0 - half]], color(0x77726b)); q.plane(b.trim, [[x0, foot[0], z0 - half], [x1, foot[1], z0 - half], [x1, foot[1], z0 + half], [x0, foot[0], z0 + half]], SOFT);
  q.box(b.panel, end, foot[1], top[1], PAVILION, { roof: SOFT, under: SOFT }); q.face("S", end[3]).rect(b.panel, end[0], end[2], foot[1], foot[1] + 0.45, JADE_PALE, 0.03);
  for (const [x, z] of SLC_BRIDGE.posts) { const y = foot[0] + (foot[1] - foot[0]) * (x - x0) / long; q.box(b.panel, [x - 0.39, z - 0.26, x + 0.39, z + 0.26], -0.8, y - 0.25, SOFT, { roof: null }); q.box(b.panel, [x - 0.45, z - 0.32, x + 0.45, z + 0.32], -0.8, 0.3, CONCRETE_WARM, { roof: CONCRETE_WARM }); if (z < z0) q.box(b.panel, [x - 0.6, z0 - half, x + 0.6, z0 + half], y - 0.27, y + 0.02, SOFT, { roof: null, under: SOFT }); }
  // Sail: a low ridge of pale and blue panels on thin posts
  const [l, n, r, o] = SAIL, blue = color(0x8fa3b4), mid = (l + r) / 2, at = (t: number) => n + 0.1 + (o - n - 0.2) * t;
  for (const [s, e, col] of [[0, 0.12, blue], [0.12, 0.25, blue], [0.25, 0.5, PAVILION], [0.5, 0.62, blue], [0.62, 0.75, blue], [0.75, 1, PAVILION]] as [number, number, typeof PAVILION][]) for (const [xa, ya, xb, yb] of [[l, 3.05, mid, 4.55], [mid, 4.55, r, 3.05]]) {
    const za = at(s), zb = at(e); q.plane(b.panel, [[xa, ya, zb], [xb, yb, zb], [xb, yb, za], [xa, ya, za]], col); q.plane(b.panel, [[xa, ya - 0.05, za], [xb, yb - 0.05, za], [xb, yb - 0.05, zb], [xa, ya - 0.05, zb]], col);
  }
  for (const t of [0, 0.12, 0.25, 0.5, 0.62, 0.75, 1]) for (const x of [l, r]) q.bar([x, 3.09, at(t)], [mid, 4.59, at(t)], 0.06, PAVILION);
  for (const [x, y] of [[l, 3.07], [mid, 4.59], [r, 3.07]]) q.bar([x, y, at(0)], [x, y, at(1)], 0.08, PAVILION);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) for (const x of [l + 0.1, r - 0.1]) q.post(x, at(t), -0.4, 3.06, t % 1 ? 0.06 : 0.09, PAVILION, 6);
}

/** The pillars of the shelters. */
export const SHELTER_POSTS: Vec2[] = [0, 1, 2, 3].flatMap(k => [0.182, 0.584, 0.987, 1.389].flatMap((a): Vec2[] => {
  const t = -0.453 + k * Math.PI / 2 + a, deg = ((t * 180 / Math.PI) % 360 + 360) % 360; if (!SHELTERS.some(({ from, to }) => [0, 360, -360].some(d => deg + d > from - 3 && deg + d < to + 3))) return [];
  return [4.278, 7.1].map((r): Vec2 => [8 + r * Math.cos(t), -206 + r * Math.sin(t)]);
}));
/** Low lights on the lawn beside the walks round the pavilion. */
export const WALK_LIGHTS: Vec2[] = [[-10.6, -197], [-12.8, -203.7], [-13, -210.3], [-8.6, -219.5], [-3.9, -224.3], [5.2, -226.6], [10.3, -227.5], [15.1, -226.2], [26, -220.4], [23.6, -212.2], [29.7, -215.1], [25.5, -196.9], [11.8, -186.6], [-5.4, -190.6]];
/** Two curved roofs of stepped rings round a fire circle. */
export function buildGathering(q: Quarter): void {
  const { b } = q, TEAL = color(0x4b8c8c), SAGE = color(0x93a688), COPPER = color(0xb5673f), WOOD = color(0x9c7550), POST = color(0xcfcabd), cx = 8, cz = -206, turn = -0.453;
  for (const { c, from, to } of SHELTERS) for (const [r0, r1, y, col] of [[SHELTER.inner, 4.4, 4.04, COPPER], [4.2, 6, 3.57, SAGE], [5.8, SHELTER.outer, 3.06, TEAL]] as const) q.solid(b.panel, [...arc(...c, r1, from, to, 14), ...arc(...c, r0, to, from, 14)], y, y + 0.44, col, { roof: col, under: WOOD });
  for (let k = 0; k < 4; k++) for (const a of [0.182, 0.584, 0.987, 1.389]) {
    const t = turn + k * Math.PI / 2 + a, deg = ((t * 180 / Math.PI) % 360 + 360) % 360; if (!SHELTERS.some(({ from, to }) => [0, 360, -360].some(d => deg + d > from - 3 && deg + d < to + 3))) continue;
    for (const [r, y] of [[4.278, 4.1], [7.1, 3.1]]) q.post(cx + r * Math.cos(t), cz + r * Math.sin(t), -0.5, y, 0.17, POST, 10);
    q.bar([cx + 2.8 * Math.cos(t), 4, cz + 2.8 * Math.sin(t)], [cx + 7.2 * Math.cos(t), 3.05, cz + 7.2 * Math.sin(t)], 0.1, POST);
  }
  // Fire ring, tables with curved benches that end clear of the pillars on both sides, and the tall pole
  q.post(cx, cz, -0.3, 0.35, 0.9, color(0x8d8578), 14); q.post(cx, cz, 0.3, 0.4, 0.62, BLACK, 14);
  for (let k = 0; k < 4; k++) { const mid = (turn + k * Math.PI / 2) * 180 / Math.PI + 45; for (const [r, w, y] of [[6, 0.42, 0.45], [6.65, 0.62, 0.74], [7.3, 0.42, 0.45]]) q.solid(b.trim, [...arc(cx, cz, r + w / 2, mid - 8.5, mid + 8.5, 5), ...arc(cx, cz, r - w / 2, mid + 8.5, mid - 8.5, 5)], y - 0.07, y, WOOD, { roof: WOOD, under: WOOD }); for (const s of [-6.5, 6.5]) { const t = (mid + s) * Math.PI / 180; for (const r of [6, 6.65, 7.3]) q.post(cx + r * Math.cos(t), cz + r * Math.sin(t), -0.3, r === 6.65 ? 0.68 : 0.4, 0.05, DARK, 6); } }
  const c = Math.cos(turn), s = Math.sin(turn), at = (u: number, v: number): Vec2 => [cx + u * c - v * s, cz + u * s + v * c];
  q.post(...at(10.826, -1.581), -0.5, 9.1, 0.12, WOOD, 8); q.post(...at(10.826, -1.581), 8.9, 9.2, 0.2, COPPER, 8);
  for (const [x, z] of WALK_LIGHTS) { const y = q.ground(x, z); q.post(x, z, y - 0.1, y + 0.85, 0.07, DARK, 8); q.post(x, z, y + 0.85, y + 0.98, 0.1, GLASS, 8); }
}
