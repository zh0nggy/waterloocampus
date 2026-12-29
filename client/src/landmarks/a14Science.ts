import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { arc, boxRing, EIT, PHYSICS, RCH, RCH_CROWN, RCH_DRUM, RCH_DRUMS, RCH_FOOT, RCH_SOFFIT, RCH_STAGE, THEATRE, type Box } from "../a14Plans";
import { DARK, GLASS, STEEL } from "./a04Walls";
import { addPrism, color } from "./a05Shell";
import { type Block, type Face, foldedHall, IRON, PALE, pitch, ROOF, SILVER, SKY } from "./a14Kit";
import type { Accum } from "./eastShared";

// Physics, the Energy, Environment & Information Technology building and the
// J. R. Coutts lecture hall. Heights are above the datum of the quarter.

/** A dome of flat panels on a short drum. */
function dome(m: Block, x: number, z: number, r: number, y0: number, spring: number, col: THREE.Color, roof: Accum = m.b.trim): void {
  const [e, n] = m.at(x, z), top = m.floor + spring;
  addPrism(roof, e, n, m.floor + y0, top, r, r, 18, col);
  for (let i = 0; i < 5; i++) { const a = i * Math.PI / 10, c = (i + 1) * Math.PI / 10; addPrism(roof, e, n, top + r * Math.sin(a), top + r * Math.sin(c), r * Math.cos(a), Math.max(0.02, r * Math.cos(c)), 18, col); }
}

const UMBER = color(0x7a5a48), RED = color(0xd3a27c), SLATE = color(0x3b4043), DUSK = color(0x67665c), RIBS = color(0x9a8163), MAIZE = color(0xdeab7c), TRIM = color(0xcdc6b6);
export function buildPhysics(m: Block): void {
  const { b } = m, P = PHYSICS, brick = (box: Box, top: number, from = -5) => m.box(b.brick, box, from, top, RED, { coping: IRON, rise: 0.12 });
  brick(P.bar, P.roof); m.solid(b.brick, THEATRE, -5, 4.4, RED, { coping: IRON, rise: 0.12 }); brick(P.lobby, 3.3); brick(P.dock, 4.1); brick(P.dockEnd, 4.1); brick(P.shed, 6.2); brick(P.shedEnd, 3.2); brick(P.loft, 14.35, 11);
  // Three storeys of upright window strips with dark panels on both long sides
  const strips = (f: Face, centres: number[], skip: (z: number, y: number) => boolean) => {
    for (const z of centres) for (const [lo, hi, y0, y1] of [[-0.1, 3.6, 0.7, 2.9], [3.6, 7.5, 4.6, 6.8], [7.5, 11.1, 8.5, 10.6]]) {
      if (skip(z, y0)) continue;
      const base = Math.max(lo, f.base(z, 0.4) + 0.1); if (hi - base < 0.6) continue;
      f.rect(b.panel, z - 0.8, z + 0.8, base, hi, SLATE, 0.03);
      const from = Math.max(y0, base + 0.2); if (y1 - from > 0.5) f.glaze(z - 0.8, z + 0.8, from, y1, { panes: 2, bars: y0 > 1 ? [y0 + 0.8] : [], frame: SILVER, glass: DUSK, rim: 0, out: 0.02 });
    }
  };
  const west = m.face("W", P.bar[0]), east = m.face("E", P.bar[2]);
  strips(west, pitch(46.95, 3.65, 32), z => z > 122.6 && z < 135.2);
  strips(east, pitch(52, 3.65, 31).filter(z => Math.abs(z - 84.85) > 1), (z, y) => z > 143 && z < 155.6 || y < 1 && (z > 48 && z < 83 || z > 102.8 && z < 112) || y > 1 && y < 5 && z < 68.6);
  for (const [z, from] of [[84.8, -0.1], [48.1, -0.1]]) { east.glaze(z - 0.8, z + 0.8, Math.max(from, east.base(z) + 0.1) + (z > 80 ? 2.6 : 0), 11.1, { panes: 1, bars: [3.6, 7.5], frame: SILVER, glass: SKY }); }
  east.door(84.8, east.base(84.8), 1.4, { col: TRIM, glass: 0.4 });
  for (const y of [3.58, 7.46]) { west.box(b.trim, P.bar[1], P.bar[3], y - 0.08, y + 0.08, 0.05, TRIM); east.box(b.trim, P.bar[1], P.bar[3], y - 0.08, y + 0.08, 0.05, TRIM); m.face("S", P.bar[3]).box(b.trim, P.bar[0], P.bar[2], y - 0.08, y + 0.08, 0.05, TRIM); }
  m.face("N", P.bar[1]).rect(b.panel, 164.4, 167.1, -0.2, 11.2, PALE, 0.04);
  { const f = m.face("S", P.bar[3]); for (const x of pitch(158.8, 2.7, 7)) f.rect(b.trim, x - 0.03, x + 0.03, -1, 11.2, color(0x8f6a52), 0.03); }
  // East wing: brick ground floor, dark ribbed floors above, recessed way in at its south end
  m.box(b.brick, [P.east[0], P.east[1], P.east[2], P.east[3]], 3.6, P.roof, RED, { coping: IRON, rise: 0.12 }); m.box(b.brick, P.link, 3.6, P.roof, RED, { coping: IRON, rise: 0.12 }); m.box(b.brick, [P.east[0], P.east[1], P.east[2], 152.2], -5, 3.6, RED, { roof: null }); m.box(b.brick, [P.link[0], P.link[1], P.link[2], 154.6], -5, 3.6, RED, { roof: null }); m.box(b.panel, [P.east[0] - 0.2, 152, P.east[2] - 1.1, 155.2], -5, 3.6, color(0x8f6a52), { roof: null });
  { const f = m.face("E", P.east[2]); f.box(b.siding, P.east[1] + 0.05, P.east[3] - 0.05, 3.7, 11.2, 0.1, RIBS); f.fins(P.east[1] + 0.3, P.east[3] - 0.3, 60, 3.75, 11.15, RIBS, 0.1, 0.17); f.box(b.trim, P.east[1], P.east[3], 7.4, 7.55, 0.2, TRIM);
    for (const y of [4.6, 8.5]) for (const z of [154.9, 151.1, 148.6, 143.5, 140.4, 137.2, 134.1, 130.9, 127.7, 124.6]) { if (y > 8 && z > 144 && z < 148) continue; f.glaze(z - 0.72, z + 0.72, y, y + 1.75, { panes: 2, frame: SILVER, glass: DUSK, out: 0.16 }); }
    f.row([143.4, 140.3, 137.1, 134, 130.9, 127.7, 124.5], 1.55, [0.7], 1.8, { panes: 2, frame: SILVER, glass: SKY }); f.louver(146, 150.2, f.base(148) + 0.1, 2.5);
    const g = m.face("E", P.east[2] - 1.1); g.door(153.9, g.base(153.9, 1.6), 1.7, { col: TRIM, glass: 0.5 }); f.box(b.brick, 155.3, 155.7, -5, 3.6, 0, RED, -0.5);
    const s = m.face("S", P.east[3]); for (const y of [4.6, 8.5]) for (const x of [181.9, 185.5, 189.2]) s.glaze(x - 0.75, x + 0.75, y, y + 1.6, { panes: 2, frame: SILVER, glass: DUSK }); for (const x of [180.6, 184.4, 188.4, 192.2]) s.box(b.brick, x - 0.25, x + 0.25, -5, 3.6, 0, RED, -0.5); m.soffit(b.trim, [181, 152.2, 192.6, 155.7], 3.6, TRIM);
    m.face("S", P.link[3]).glaze(178, 180.8, 4.2, 11, { panes: 2, bars: [7.5], frame: SILVER, glass: SKY }); m.face("N", P.link[1]).glaze(179.1, 180.6, 8.5, 10.1, { panes: 2, frame: SILVER, glass: DUSK }); }
  // West wing: two floors of close fins over a glazed hall under folded crowns
  const [l, t, r, s] = P.wing;
  m.box(b.brick, P.wing, 3.75, P.roof, MAIZE, { coping: IRON, rise: 0.12, under: PALE });
  m.box(b.panel, [P.hall[0] + 0.03, P.hall[1] + 0.03, P.hall[2], P.hall[3] - 0.03], -5, 0.05, MAIZE, { roof: null });
  for (const f of [m.face("N", t), m.face("S", s)]) {
    for (let i = 0; i < 12; i++) { const c = 111 + 3.64 * i; for (const y of [4.8, 8.6]) for (const k of [-1, 0, 1]) f.glaze(c + k * 0.95 - 0.4, c + k * 0.95 + 0.4, y, y + 2.1, { frame: SILVER, glass: DUSK, rim: 0.05 }); f.fins(c - 1.82, c + 1.82, 4, 3.8, 11.2, TRIM, 0.12, 0.22); }
    f.box(b.trim, l, r, 7.35, 7.6, 0.24, TRIM); }
  m.face("W", l).rect(b.panel, 126.3, 127.1, 3.8, 11.2, SLATE, 0.03);
  foldedHall(m.face("S", P.hall[3]), 109.4, 153.2, 12, 0, 2.65, 3.35, 3.8, { glass: SKY, plinth: MAIZE, out: s - P.hall[3] });
  foldedHall(m.face("N", P.hall[1]), 109.4, 153.2, 12, 0, 2.65, 3.35, 3.8, { glass: SKY, plinth: MAIZE, out: P.hall[1] - t, skip: [5, 6, 7, 8] });
  // The lobby covers only part of two bays. Glass and brick close the rest of the wall on both sides of it
  { const f = m.face("N", P.hall[1]), [x0, , x1] = P.lobby, bay = (153.2 - 109.4) / 12, from = 109.4 + 5 * bay, to = 109.4 + 9 * bay, low = Math.max(0, f.base((from + x0) / 2)) + 0.35;
    f.glaze(from + 0.14, x0, low, 3.35, { panes: 2, frame: SILVER, glass: SKY, rim: 0, out: -0.02 }); f.rect(b.panel, from, x0, -5, low + 0.02, MAIZE, 0.01); f.rect(b.brick, x1 - 0.05, to + 0.14, -5, 3.76, RED, 0.01); f.rect(b.brick, x0 - 0.05, x1, 3.2, 3.76, RED, 0.01); }
  // The west end is a plain wall with one door under the overhang
  m.box(b.brick, [P.hall[0], P.hall[1] + 0.05, P.hall[0] + 0.4, P.hall[3] - 0.05], -5, 3.76, MAIZE, { roof: null });
  { const f = m.face("W", P.hall[0]); f.box(b.panel, P.hall[1], P.hall[3], 3.1, 3.78, P.hall[0] - l, PALE); for (const z of [P.hall[1] + 0.2, P.hall[3] - 0.2]) f.box(b.panel, z - 0.2, z + 0.2, Math.min(0, f.base(z)) - 0.5, 3.2, 0.5, PALE); }
  { const w = m.face("W", P.hall[0]), f = m.face("S", P.hall[3]); // The leaves reach down to the paving, which lies lower than the floor inside
    const sill = (g: Face, at: number) => { const y = g.base(at) + 0.02; return [y, Math.max(0, y) + 2.3 - y]; }, [a, tall] = sill(w, 133), [c, high] = sill(f, 144.1);
    w.door(133, a, 1.2, { h: tall, frame: SILVER, col: SLATE, out: 0.06, glass: 0.25 }); f.door(144.1, c, 1.9, { h: high, frame: SILVER, col: SILVER, out: 0.1 }); }
  // Its foot reaches the ground, which falls away on both sides
  m.box(b.panel, [P.joint[0], P.joint[1] + 0.02, P.joint[2], P.joint[3] - 0.02], -5, -0.39, SLATE, { roof: null });
  m.box(b.glass, [P.joint[0] - 0.02, P.joint[1], P.joint[2], P.joint[3]], -0.4, 11.2, SKY, { roof: ROOF, coping: IRON, rise: 0.15 });
  for (const f of [m.face("N", P.joint[1]), m.face("S", P.joint[3])]) { for (const y of [3.6, 7.4]) f.box(b.trim, P.joint[0], P.joint[2], y - 0.2, y + 0.2, 0.05, SLATE); f.fins(P.joint[0] + 0.8, P.joint[2] - 0.8, 1, -0.4, 11.2, SILVER, 0.07, 0.06); }
  { const f = m.face("W", P.lobby[0]), g = m.face("E", P.lobby[2]); for (const q of [f, g]) q.glaze(117.5, 124.1, Math.max(0.35, q.base(121) + 0.2), 2.9, { panes: 4, frame: SILVER, glass: SKY }); }
  // Sheds and docks on the lane side
  { const f = m.face("E", P.shed[2]); f.row([53, 57, 61, 65].map(z => z - 0.4), 2.3, [2.3], 2.7, { panes: 2, bars: [3.65], frame: SILVER, glass: SKY }); const g = m.face("E", P.shedEnd[2]); g.shutter(74.2, 76.8, g.base(75.5), 2.4, IRON); g.glaze(69.2, 71.6, 1.8, 2.5, { panes: 3, frame: SILVER, glass: SKY }); const h = m.face("E", P.dock[2]), k = m.face("E", P.dockEnd[2]); for (const z of [105.6, 109.3]) h.shutter(z - 0.95, z + 0.95, h.base(z), 2.8, TRIM); k.shutter(100.9, 102.8, k.base(101.8), 2.8, TRIM); }
  // Observatory domes, the tall tank and the roof plant
  m.box(b.panel, [163.4, 128.4, 168.7, 133.8], 14.3, 16.1, PALE, { roof: ROOF }); dome(m, 166, 131.2, 2.15, 16.1, 17.25, color(0xdedcd4)); dome(m, 168, 153, 1.4, 11.35, 12.25, color(0xdedcd4));
  m.box(b.panel, P.tank, 11.3, 15.9, PALE, { coping: SILVER, rise: 0.15 }); for (const z of [66.9, 70.7]) m.post(166.1, z, 15.9, 16.15, 1.2, STEEL, 14);
  m.units(P.roof, [[160.6, 48, 2.6, 2, 1.3], [160.6, 52, 2.6, 2, 1.3], [160, 97, 2.5, 2, 1.3], [160, 100.4, 2.5, 2, 1.3], [160, 103.8, 2.5, 2, 1.3], [174, 97, 2.5, 2, 1.3], [174.4, 48.6, 2, 2, 1.3], [186, 124, 2, 2, 0.8], [186, 129, 2, 2, 0.8], [186, 134, 2, 2, 0.8], [186, 143, 2, 2, 0.8]], color(0x9da3a4));
  for (const [z, h] of [[48.4, 5.2], [50, 4.5], [76.6, 1]]) m.post(166.4, z, 11.3, 11.3 + h, 0.16, STEEL, 8);
  m.doors("w43250631", (f, at, y, d) => { if (d.at[0] < 150) return; f.door(at, y, Math.min(2, d.width), { frame: SILVER, col: SILVER, out: 0.12 }); f.box(b.panel, at - 1.5, at + 1.5, y + 2.6, y + 2.8, 1.1, PALE); });
}

const CLAY = color(0xdba67f), OCHRE = color(0xeac393), CROWN = color(0xcdd1cd), LAGOON = color(0x55807c), DEEP = color(0x36575a), IVORY = color(0xd3cfc6), CREAMY = color(0xe0dccf);
export function buildEIT(m: Block): void {
  const { b } = m, E = EIT;
  /** Ribbon windows with a darker pane here and there. */
  const ribbon = (f: Face, a: number, c: number, y0: number, y1: number, dark: number[] = [2, 7], width = 1.42) => {
    const from = Math.max(y0, f.base((a + c) / 2) + 0.25); if (y1 - from < 0.5) return;
    const n = Math.max(2, Math.round(Math.abs(c - a) / width)), step = (c - a) / n; f.glaze(a, c, from, y1, { panes: n, frame: SILVER, glass: LAGOON });
    for (const i of dark) if (i < n) f.rect(b.panel, a + step * i + Math.sign(step) * 0.05, a + step * (i + 1) - Math.sign(step) * 0.05, from + 0.03, y1 - 0.03, DEEP, 0.085);
  };
  m.box(b.brick, E.north, E.soffit, 18.6, CLAY, { roof: null, under: CREAMY }); m.box(b.brick, E.low, -5, E.soffit, CLAY, { roof: null }); m.box(b.brick, E.recess, -5, E.soffit, CLAY, { roof: null }); m.box(b.brick, E.east, -5, 18.6, OCHRE, { roof: null, skip: "N" }); m.box(b.brick, E.step, -5, 17.6, CLAY, { coping: IRON }); m.box(b.brick, E.middle, -5, 15.3, CLAY, { coping: IRON }); m.box(b.brick, E.south, -5, 15.3, CLAY, { coping: IRON });
  m.box(b.brick, E.rail, 5.1, 15.1, OCHRE, { coping: IRON, under: CREAMY }); m.box(b.brick, E.court, -5, 5.4, CLAY, { coping: IVORY }); m.box(b.brick, E.shelf, -5, 9.3, CLAY, { coping: IRON });
  // Metal crown with pale panels and louvres
  m.solid(b.siding, E.crown, 18.6, 23, CROWN, { coping: SILVER, rise: 0.1 });
  for (const [f, pale, vents] of [[m.face("N", -14.4), [187.8, 173.1, 158.4, 143.8], [189.8, 178.9, 167.9, 156.9, 145.9]], [m.face("E", 194.1), [36, 21, 6.2, -8.8], [39, 27.7, 16.6, 5.4, -5.8]], [m.face("S", 10), [149, 164], [147.2, 158.4, 169.7]], [m.face("S", 42), [180, 193], [178.3, 188.1]], [m.face("W", 142.6), [-7.8, 6.9], [-9.7, 1.4]]] as [Face, number[], number[]][]) {
    for (const x of pale) f.rect(b.panel, x - 0.9, x + 0.9, 18.7, 22.9, PALE, 0.04); for (const x of vents) f.louver(x - 0.9, x + 0.9, 21.8, 22.8); }
  { const f = m.face("W", 174.2); for (const z of [15, 27, 38]) f.rect(b.panel, z - 0.9, z + 0.9, 18.7, 22.9, PALE, 0.04); }
  m.box(b.panel, [151.7, -1.6, 157.4, 3.3], 22.9, 26.5, CROWN, { roof: CROWN }); m.units(23, [[189.4, -8, 4.4, 5.6, 1.4], [154, -8, 1.7, 4, 1.4], [151.8, -8, 1.7, 4, 1.4], [150, -8, 1.7, 4, 1.4]], color(0x9da3a4));
  // North-east curtain wall wrapping the corner over four storeys
  const curtain = (f: Face, a: number, c: number, y0: number, y1: number, floors: number[]) => { const n = Math.round(Math.abs(c - a) / 1.36), step = (c - a) / n; f.glaze(a, c, y0, y1, { panes: n, bars: floors, frame: SILVER, glass: LAGOON, rim: 0.12 }); floors.concat(y0).sort((p, q) => p - q).forEach((y, k, all) => { for (let i = (k * 2) % 3; i < n; i += 3) f.rect(b.panel, a + step * i + Math.sign(step) * 0.06, a + step * (i + 1) - Math.sign(step) * 0.06, y + 0.06, (all[k + 1] ?? y1) - 0.06, k % 2 ? DEEP : color(0x426a6a), 0.085); }); };
  const north = m.face("N", -14.4), east = m.face("E", 194.1);
  curtain(north, 172.4, 194, 8.7, 18.4, [9.7, 12, 13.1, 15.3, 16.2]); curtain(east, -14.3, 10.4, 8.7, 18.4, [9.7, 12, 13.1, 15.3, 16.2]); curtain(north, 168.4, 171.5, 8.7, 15.2, [9.7, 12, 13.1]);
  ribbon(north, 153.1, 166.4, 15.4, 17.3); for (const y of [12.4, 9.2]) ribbon(north, 146.1, 166.4, y, y + 2, [1, 10]); ribbon(north, 158, 166.1, 5.8, 7.9); ribbon(north, 146.1, 154, 6, 7.9); ribbon(north, 176.4, 194.2, 5.9, 8, [5]); ribbon(north, 168.1, 171.3, 6.5, 7.9, []);
  const back = m.face("N", E.recess[1]);
  for (const [f, a, c] of [[back, 184.2, 191.7], [back, 175.7, 182.5], [north, 146.5, 154]] as [Face, number, number][]) { ribbon(f, a, c, 2.2, 3.7, [3]); ribbon(f, a, c, -1.3, 0.1, [1]); } for (const [y0, y1] of [[1.9, 4.9], [-1.6, 1.4]]) north.glaze(160.1, 163.3, Math.max(y0, north.base(161.7) + 0.2), y1, { panes: 2, frame: SILVER, glass: LAGOON });
  // Glazed lobby under the overhang, with a porch before its east half
  { const [l, t, r, s] = E.porch, y = back.base(171) + 0.05;
    back.glaze(164.8, l, y, E.soffit - 0.05, { panes: 4, bars: [1.2, 3.3], frame: SILVER, glass: SKY }); back.glaze(l, 172.9, 1.35, E.soffit - 0.05, { panes: 2, bars: [3.3], frame: SILVER, glass: SKY });
    m.box(b.panel, E.porch, -5, y + 0.02, SILVER, { roof: null }); m.box(b.glass, E.porch, y + 0.02, 1.05, SKY, { roof: null }); m.box(b.panel, [l - 0.12, t - 0.15, r + 0.12, s], 1.05, 1.3, IVORY, { under: IVORY });
    for (const [side, line, a, c, panes] of [["N", t, l, r, 3], ["W", l, t, s, 2], ["E", r, t, s, 2]] as ["N" | "W" | "E", number, number, number, number][]) m.face(side, line).glaze(a + 0.02, c - 0.02, y, 1.02, { panes, bars: [0.6], frame: SILVER, glass: SKY });
    m.face("N", t).box(b.trim, l + 0.15, r - 0.35, 1, 1.32, 0.22, IRON); m.box(b.glass, [l + 0.05, t + 0.35, l + 0.12, s], 1.3, E.soffit, SKY, { roof: null });
    // Lights along the brick between both rows of windows
    for (let x = 174.8; x < 191; x += 2.85) back.box(b.trim, x - 0.5, x + 0.5, 0.95, 1.25, 0.45, SILVER); }
  ribbon(east, -5.1, 10.1, 6, 8, [2, 6]); ribbon(east, -13.7, -5.5, 6, 8, [1, 4]); ribbon(east, 25.2, 39.3, 15.5, 17.3, [3]);
  for (const [a, c] of [[21.9, 26], [15.5, 19.9], [3.6, 8], [-2.3, 2.1], [-8.7, -5.1]]) ribbon(east, a, c, 2.4, 3.9, [1]); for (const [a, c] of [[21.9, 26.4], [14.6, 19.9], [3.6, 8], [-5, 2.2]]) ribbon(east, a, c, -0.7, 0.4, [2]); east.glaze(26.8, 34.6, 2.1, 4.9, { panes: 6, frame: SILVER, glass: LAGOON });
  { const f = m.face("E", 197.5); ribbon(f, 27.9, 43.2, 10.4, 12.4, [3, 7]); ribbon(f, 21.9, 26, 10.4, 12.4, [0]); ribbon(f, 27.9, 42.9, 6.4, 8.1, [1, 5]); ribbon(f, 21.9, 25.9, 6.4, 8.1, [1]); }
  { const f = m.face("S", 45.6); ribbon(f, 154.7, 174.9, 9.3, 11.6, [8]); ribbon(f, 179.8, 191.3, 9.2, 11.4, [2]); ribbon(m.face("S", 42), 177.9, 190.7, 15.9, 17.5, [5]); }
  { const f = m.face("W", 142.6); for (const [y0, y1, k] of [[14.2, 16, 1], [10, 11.9, 3], [5.9, 7.6, 5]]) { ribbon(f, -12.9, -6.4, y0, y1, [k]); ribbon(f, -4, 4.3, y0, y1, [k]); } ribbon(f, 10.8, 21.6, 6.1, 8.1, [5]); f.glaze(6.6, 9.7, 11.5, 17.2, { panes: 2, frame: SILVER, glass: DEEP }); for (const [y0, y1] of [[2.6, 3.9], [-1.7, -0.1]]) { ribbon(f, -9.3, -5.4, y0, y1, [2]); ribbon(f, -2.9, 1, y0, y1, [2]); }
    ribbon(m.face("W", 169.7), 10.4, 36, 15.45, 16.4, [6]); m.face("W", 158.8).glaze(10.4, 30.6, 12.9, 15, { panes: 14, frame: SILVER, glass: SKY }); m.face("W", 158.8).rect(b.panel, 22.4, 38.8, 5.6, 12.4, color(0xc2bba6), 0.03); }
  // Pale south block over the covered way, with the glazed link and terraces on its west side
  for (const box of [[129, 39, 136.6, 56.3], [142.8, 39, 152, 43.3]] as Box[]) m.box(b.panel, box, -5, 5.2, IVORY, { roof: null });
  // Glazed lobby at the top of the broad steps
  m.box(b.panel, [144.6, 48.2, 147.9, 51], 1.3, 5.2, IVORY, { roof: null }); for (const [side, line, a, c] of [["S", 51, 144.7, 147.8], ["W", 144.6, 48.3, 50.9], ["E", 147.9, 48.3, 50.9], ["S", 43.3, 145.1, 148.9]] as ["S" | "W" | "E", number, number, number][]) m.face(side, line).glaze(a, c, 1.55, 4.6, { panes: 3, bars: [3.9], frame: SILVER, glass: SKY });
  m.box(b.panel, E.pale, 5.2, 15.3, CREAMY, { coping: SILVER, under: PALE }); m.face("S", 56.3).rect(b.panel, 129, 142.7, 5.3, 15.2, color(0xd0c6bd), 0.02); m.face("W", 128.9).rect(b.panel, 41.5, 56.3, 5.3, 15.2, color(0xd0c6bd), 0.02);
  { const f = m.face("S", 56.3); ribbon(f, 136.6, 142.5, 10.9, 12.9, []); ribbon(f, 143.1, 144.4, 10.9, 12.9, []); ribbon(f, 148.1, 149.9, 10.9, 12.9, []); ribbon(f, 136.6, 143.2, 7.2, 8.4, []); ribbon(f, 147.3, 150.3, 7.2, 8.4, []);
    const w = m.face("W", 128.9); ribbon(w, 45, 55.1, 10.8, 12.8, [3]); ribbon(w, 45, 55.1, 6.6, 8.6, [0]); const e = m.face("E", 152); for (const [a, c] of [[50.9, 53.9], [46.7, 49.6]]) ribbon(e, a, c, 10.8, 12.8, []); m.face("N", 39).glaze(129.3, 142.3, 6, 8.6, { panes: 9, bars: [7.6], frame: SILVER, glass: SKY }); }
  // The wall under it closes the passage beside Earth Sciences. The ground slopes behind the wall, which is as deep as that
  { const [l, , r] = E.garden, z = E.side[3]; m.box(b.panel, [l, z - 2.3, r - 4.2, z - 0.4], -5, 1.5, IVORY, { roof: IVORY }); m.box(b.brick, [l, z - 0.5, r - 4.2, z + 0.6], -5, -0.24, UMBER, { roof: null }); m.box(b.panel, [l, z - 0.5, r - 4.2, z + 0.65], -0.24, -0.11, IVORY, { roof: IVORY }); m.box(b.panel, [l, z - 0.5, r - 4.2, z], -0.11, 1.28, IRON, { roof: null }); m.box(b.panel, [l, z - 0.5, r - 4.2, z + 0.05], 1.28, 1.51, IVORY, { roof: IVORY }); }
  m.box(b.panel, E.side, 1.3, 11.85, IVORY, { coping: SILVER, under: PALE }); m.face("N", E.side[1]).glaze(123.6, 129, 6, 8.6, { panes: 4, bars: [7.6], frame: SILVER, glass: SKY });
  // Lights on the ceiling of the covered way
  { for (const z of [41, 45, 49, 53]) m.block(b.trim, [138.4, z - 0.06, 141, z + 0.06], 5.1, 5.2, color(0xf5ecd6)); }
  m.doors("w188703119", (f, at, y, d) => { f.door(at, y, Math.min(d.width, 2), { frame: SILVER, col: SILVER, out: 0.14 }); if (f.line === 197.5) f.box(b.panel, at - 1.5, at + 1.5, y + 2.6, y + 2.8, 1.4, IVORY); });
}

const RUST = color(0xb5684b), VERDIGRIS = color(0x5a908c), SMOKED = color(0x4a4546), CHALK = color(0xd8d4ca), STONE = color(0xa79d8f);
export function buildRCH(m: Block): void {
  const { b } = m, R = RCH, edge = { coping: IRON, rise: 0.1 };
  m.box(b.brick, R.main, -5, 5.95, RUST, edge); m.box(b.brick, R.west, -5, 5.95, RUST, edge); for (const s of R.stairs) m.box(b.brick, s, -5, 4.2, RUST, { coping: STONE, rise: 0.1 }); m.solid(b.brick, arc(...R.bay, 90, 270, 12), -5, 5.95, RUST, edge); m.box(b.brick, R.raised, 5.9, 6.7, RUST, edge);
  // Narrow windows between the porches
  const north = m.face("N", R.main[1]), south = m.face("S", R.main[3]), pane = { frame: IRON, glass: DUSK, bars: [4.1] };
  north.row([183, 186, 189, 199.5, 202.5, 205.5, 208.5], 1.05, [2.4], 3, pane, STONE); south.row([182, 185, 188, 199, 202, 205, 207.5], 1.05, [2.4], 3, pane, STONE); { const f = m.face("W", R.main[0]); f.row([172.8, 207.2], 1, [2.4], 3, pane, STONE); }
  // Auditorium: ribbed green metal under a dark band, broad pale panels and rust half rounds at its shoulders
  m.solid(b.siding, RCH_FOOT, -5, RCH_SOFFIT, VERDIGRIS, { roof: null }); for (const d of RCH_DRUMS) m.solid(b.brick, d, -5, RCH_SOFFIT, RUST, { roof: null }); m.solid(b.siding, RCH_DRUM, RCH_SOFFIT, 5.8, VERDIGRIS, { under: color(0xf4efe4) }); m.solid(b.panel, RCH_CROWN, 5.8, 7.95, SMOKED, edge);
  { const { centre: [x, z], radius, from, to } = R.drum; for (let a = from + 1.6; a < to; a += 1.72) { const t = a * Math.PI / 180, [e, n] = m.at(x + (radius + 0.04) * Math.cos(t), z + (radius + 0.04) * Math.sin(t)), low = m.ground(x + (radius + 0.6) * Math.cos(t), z + (radius + 0.6) * Math.sin(t)) - 0.3; b.siding.box(e, m.floor + (low + 5.75) / 2, -n, 0.24, 5.75 - low, 0.17, m.yaw - t, a % 2 > 1 ? VERDIGRIS : color(0x4f837f), 1, 4); } }
  for (const side of [1, -1]) { const f = m.face(side < 0 ? "N" : "S", side < 0 ? 171.85 : 208.35); f.box(b.panel, 210.5, 221, 1, 5.95, 0.75, CHALK); f.box(b.trim, 210.5, 221, 1, 1.25, 0.8, IRON); }
  m.solid(b.panel, RCH_STAGE, 6.6, 12.5, CHALK, { coping: STONE, rise: 0.15 }); for (const y of [8, 10.8]) m.solid(b.trim, [[RCH.stage.x1, 195.38], ...arc(RCH.stage.x0 + 1, 190.1, 5.28, 90, 270, 14), [RCH.stage.x1, 184.82]], y, y + 0.12, STONE, { roof: null });
  // Glazed porches on both sides, and the pyramid roof light
  R.porches.forEach((p, i) => { const f = m.face(i ? "S" : "N", p[i ? 3 : 1]); m.box(b.brick, p, -5, 5.25, RUST, { coping: IRON, rise: 0.15 }); f.rect(b.panel, p[0] + 0.05, p[2] - 0.05, -2, 1.3, STONE, 0.03); f.glaze(192, 195.8, 1.4, 4.9, { panes: 3, bars: [3.7], frame: SILVER, glass: SKY }); f.box(b.trim, p[0] - 0.2, p[2] + 0.2, 5, 5.3, 0.5, IRON); });
  { const c: Vec2 = [197.5, 190.1], h = 2.1, top = m.p(...[c[0], 8, c[1]] as [number, number, number]), ring = boxRing([c[0] - h, c[1] - h, c[0] + h, c[1] + h]).map(([x, z]) => m.p(x, 6.85, z)); m.block(b.trim, [c[0] - h - 0.1, c[1] - h - 0.1, c[0] + h + 0.1, c[1] + h + 0.1], 6.6, 6.88, IRON); ring.forEach((p, i) => b.glass.tri(p, ring[(i + 1) % 4], top, SKY)); }
  m.doors("w43250607", (f, at, y, d) => { f.door(at, y, Math.min(2, d.width), { frame: SILVER, col: SILVER, out: 0.14 }); });
}
