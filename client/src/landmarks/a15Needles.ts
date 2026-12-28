import type { Vec2 } from "@wc/shared";
import { NH } from "../a15Plans";
import { NH_, NH_LOW } from "../a15Site";
import { DARK } from "./a04Walls";
import { color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { ALU, BLACK, boxOf, CONCRETE_WARM, DEEP, glassDoors, ribbon, SOFT, VISION, type Quarter } from "./a15Kit";

// Needles Hall: the older wing of long brick bands round its court, and the
// newer wing turned towards Ring Road, joined by a glass link (A15).

const BRICK = color(0x9a5f45), NEW_BRICK = color(0x8a5238), BACKPAN = color(0x34504e), CLADDING = color(0xc3c3bd), TAR = color(0x6f6d68), GARAGE = color(0xb9b7ab), STRIPE = color(0xd6c9b6), CANOPY = color(0x9dbfb0), TIMBER = color(0x6e4f38);
const ROWS: [number, number][] = [[2.7, 4.1], [6.6, 8], [10.5, 11.7]];

export function buildNeedles(q: Quarter): void {
  const m = q, { b } = m, S = (z: number) => m.face("S", z), E = (x: number) => m.face("E", x), W = (x: number) => m.face("W", x), top = { roof: TAR, coping: ALU, rise: 0.15 };
  // ---- Older wing: concrete foot, brick bands and strips of glass between piers ----
  m.solid(b.panel, NH.foot, -6, 1.4, CONCRETE_WARM, { roof: CONCRETE_WARM }); m.solid(b.brick, NH.ground, 1.4, 5.2, BRICK, { roof: null, under: SOFT }); m.solid(b.brick, NH.middle, 5.2, 9.3, BRICK, { roof: null, under: SOFT }); m.solid(b.brick, NH.south, 9.3, 13.4, BRICK, { ...top, under: SOFT });
  /** Pale lines at the floors. */
  const stripes = (f: Face, a: number, c: number, ys: number[]) => { for (const y of ys) f.box(b.trim, a, c, y, y + 0.3, 0.04, STRIPE); };
  const banded = (f: Face, a: number, c: number, pitch: number, rows = ROWS, piers = true) => {
    const n = Math.max(1, Math.round(Math.abs(c - a) / pitch)), w = (c - a) / n;
    for (const [y0, y1] of rows) for (let i = 0; i < n; i++) { const l = a + w * i + (w > 0 ? 0.2 : -0.2), r = a + w * (i + 1) - (w > 0 ? 0.2 : -0.2); ribbon(f, Math.min(l, r), Math.max(l, r), y0, y1, 0.85, { frame: DARK }); f.box(b.trim, Math.min(l, r) - 0.05, Math.max(l, r) + 0.05, y0 - 0.1, y0, 0.1, DARK); }
    stripes(f, Math.min(a, c), Math.max(a, c), rows.flatMap(([y0]) => y0 === 6.6 ? [5.45] : y0 === 10.5 ? [9.3] : []));
    if (piers) for (let i = 0; i <= n; i++) { const s = a + w * i; f.box(b.brick, s - 0.13, s + 0.13, rows[0][0] - 1.2, 13.4, 0.2, BRICK); }
  };
  // Brick fins stand out between the bays of the south front, up to the second floor
  for (const fin of NH.fins) m.box(b.brick, fin, 1, 9.1, BRICK, { roof: BRICK, under: BRICK });
  banded(S(175.2), -53.2, -3.8, 6.2); banded(E(-3.6), 163.7, 174.9, 5.6); banded(W(-54.9), 154.3, 172, 5.9); banded(W(-51.1), 117.7, 143.8, 6.5, [ROWS[2]], false); banded(m.face("N", 117.4), -50.9, -38, 6.45, [ROWS[2]], false);
  // Below it both floors stand back between fins, over a dark slope
  { const N = m.face("N", 118.8), fins = [118.75, 124.55, 130.4, 136.3, 142.2, 148.1], glass = (f: Face, a: number, c: number, y0: number, y1: number) => { ribbon(f, a, c, y0, y1, 0.85, { frame: DARK }); f.box(b.trim, a - 0.05, c + 0.05, y0 - 0.1, y0, 0.1, DARK); };
    for (let i = 0; i < 5; i++) { const [z, o] = [fins[i], fins[i + 1]]; glass(W(-50.1), z + 0.3, o - 0.3, ...ROWS[1]); if (i < 4) { glass(W(-50.1), z + 0.3, o - 0.3, ...ROWS[0]); m.plane(b.panel, [[-51.1, 1.42, z], [-51.1, 1.42, o], [-50.1, 2.6, o], [-50.1, 2.6, z]], DARK); } m.box(b.brick, [-51.4, z - 0.15, -50.05, z + 0.15], i < 4 ? 1.4 : 5.4, 9.3, BRICK, { roof: null }); }
    for (const [a, c] of [[-49.9, -44.1], [-43.6, -37.9]]) { for (const row of ROWS.slice(0, 2)) glass(N, a + 0.2, c - 0.2, ...row); m.plane(b.panel, [[c, 1.42, 117.5], [a, 1.42, 117.5], [a, 2.6, 118.8], [c, 2.6, 118.8]], DARK); m.box(b.brick, [c, 117.5, c + 0.3, 118.85], 1.4, 9.3, BRICK, { roof: null }); }
    stripes(N, -50.1, -37.8, [5.45]); stripes(W(-50.1), 118.8, 148.1, [5.45]); m.along([[-50.1, 148.1], [-53.5, 151.7]], (f, len) => stripes(f, 0, len, [5.45])); stripes(m.face("N", 117.4), -51.1, -37.8, [9.3]); stripes(W(-51.1), 117.4, 143.9, [9.3]); m.along([[-51.1, 143.9], [-53.5, 146.3]], (f, len) => stripes(f, 0, len, [9.3])); stripes(W(-53.5), 146.3, 154.1, [9.3]); stripes(W(-53.5), 151.7, 154.1, [5.45]); }
  banded(E(-6.9), 148.3, 153.9, 5.6, [ROWS[1], ROWS[2]], false); banded(E(-6.9), 157, 160.3, 3.3, [ROWS[2]], false);
  m.along([[-31.6, 123.6], [-6.9, 148.2]].reverse() as Vec2[], (f, len) => { banded(f, 0.15, len - 0.15, 8.65, [ROWS[1], ROWS[2]]); banded(f, 8.9, len - 0.15, 8.65, [ROWS[0]], false); stripes(f, 0, len, [1.4]); });
  // Open undercroft on posts, with three doors in its back wall
  NH.posts.forEach(([x, z], i) => i < 4 ? m.post(x, z, -2.6, 1.42, 0.42, CONCRETE_WARM, 4) : m.box(b.panel, [x - 0.16, z - 0.2, x + 0.16, z + 0.2], -2.6, 1.42, CONCRETE_WARM, { roof: null })); for (const x of [-38, -28.1, -19.9]) m.face("N", 148).door(x, NH_LOW - m.floor, 1, { col: TIMBER, glass: 0, h: 2.1 });
  // The court in the middle is open to the sky
  m.solid(b.trim, NH.well, 13.42, 13.62, DEEP, { roof: color(0x3c4a4a) });
  // Ring Road entrance under a white canopy, set back in the front
  m.box(b.trim, NH.hood, 5.15, 5.4, SOFT, { roof: SOFT, under: SOFT }); for (const cheek of NH.cheeks) m.box(b.brick, cheek, -1, 5.2, BRICK, { roof: null });
  // Stair tower, annex and garden wall
  m.box(b.brick, NH.stair, -6, 15.85, BRICK, { ...top, rise: 0.12 }); E(NH.stair[2]).glaze(154.35, 156.65, 5.7, 15.6, { panes: 3, bars: [8.3, 10.9, 13.2], frame: DARK, glass: VISION }); E(NH.stair[2]).glaze(154.3, 156.35, 1.72, 5.25, { panes: 2, bars: [4.2], frame: DARK, glass: VISION });
  for (const part of NH.annex) { m.box(b.panel, part, -6, 1.2, CONCRETE_WARM, { roof: null }); m.box(b.brick, part, 1.2, 5.3, BRICK, { ...top, rise: 0.1 }); }
  m.face("N", NH.stair[1]).glaze(-3.7, -0.7, 1.2, 5.3, { panes: 3, frame: DARK, glass: VISION }); S(163.4).glaze(-3.55, 1.45, 1.72, 5.1, { panes: 5, bars: [4.2], frame: DARK, glass: VISION });
  // Way in from the head of the long stair, beside the glazed foot of the tower
  E(-6.9).glaze(157, 159.9, 5.7, 9.1, { panes: 2, bars: [7.9], frame: DARK, glass: VISION }); S(NH.stair[3]).glaze(NH.stair[0] + 0.1, NH.stair[2] - 0.15, 5.72, 9.1, { panes: 6, bars: [7.4], frame: SOFT, glass: VISION }); stripes(S(NH.stair[3]), NH.stair[0], NH.stair[2], [5.4, 9.15]); stripes(E(NH.stair[2]), NH.stair[1], NH.stair[3], [5.4, 9.15]); stripes(E(-6.9), 156.9, 160.4, [9.15]);

  // ---- Glass link with its lift ----
  NH.stands.forEach((box, i) => m.box(i % 2 ? b.panel : b.brick, box, -6, 1.6, i % 2 ? CONCRETE_WARM : BRICK, { roof: null })); E(-34.8).rect(b.panel, 112, 123.6, -3, 1.4, CONCRETE_WARM, 0.02); S(123.6).rect(b.panel, -37.8, -34.8, -3, 1.4, CONCRETE_WARM, 0.02); m.box(b.panel, [NH.link[0], NH.link[1] - 1, NH.link[2], NH.link[3]], 1.4, 13.4, BACKPAN, { ...top, under: SOFT });
  // Blank panel at right angles to the long wall, and the mast on the glass
  m.solid(b.panel, [[-30.29, 124.91], [-28.49, 123.21], [-28.31, 123.39], [-30.11, 125.09]], 1.7, 5.4, SOFT, { roof: SOFT, under: SOFT }); m.solid(b.panel, [[-31.6, 124.1], [-30.85, 123.35], [-31.05, 123.15], [-31.8, 123.9]], 2, 7.3, SOFT, { roof: SOFT, under: SOFT }); E(NH.link[2]).box(b.trim, 114.95, 115.05, 1.6, 13.2, 0.14, SOFT); m.box(b.brick, NH.lift, 13, 15.7, BRICK, { ...top, rise: 0.08 });
  E(NH.link[2]).rect(b.panel, 106.8, 123.6, 1.4, 13.4, BACKPAN, 0.02); W(NH.link[0]).rect(b.panel, 115.05, 117.4, 1.4, 13.4, SOFT, 0.04); for (const y of [5.25, 9.25]) W(NH.link[0]).box(b.trim, 115.05, 117.4, y, y + 0.25, 0.06, BACKPAN);
  for (const [f, a, c] of [[E(NH.link[2]), 106.8, 123.4], [W(NH.link[0]), 112.5, 115]] as [Face, number, number][]) for (const [y0, y1] of [[2.1, 5.2], [6.1, 9.2], [10.1, 13.2]]) f.glaze(a, c, y0, y1, { panes: Math.round((c - a) / 1.3), bars: [y1 - 0.7], rim: 0, frame: DARK, glass: VISION });
  // Glass porch towards Ring Road under a dark green rim
  m.solid(b.panel, NH.porch, -4, 0.3, CONCRETE_WARM, { roof: null }); m.solid(b.glass, NH.porch, 0.3, 5, VISION, { roof: null }); m.solid(b.panel, NH.porch, 5, 5.8, BACKPAN, { roof: TAR, coping: ALU, rise: 0.06 });
  m.along([[-47.3, 102.6], [-49.15, 108], [-38, 112.4]], (f, len, side) => {
    const n = Math.round(len / 1.15), door = !side && len * 0.48;
    for (let i = 0; i <= n; i++) if (!door || Math.abs(len * i / n - door) > 1.2) f.box(b.trim, len * i / n - 0.04, len * i / n + 0.04, 0.3, 5, 0.1, DARK);
    f.box(b.trim, 0, len, 3.28, 3.36, 0.1, DARK); f.box(b.trim, 0, len, 4.35, 4.42, 0.1, DARK);
    if (door) glassDoors(f, door, 0.19, 2.2, { top: 2.95 });
  });
  m.solid(b.panel, NH.canopy, 3.1, 3.28, CANOPY, { roof: CANOPY, under: CANOPY });

  // ---- Newer wing in its turned frame ----
  const k = m.turned("wing"), wn = (v: number) => k.face("N", v), ww = (u: number) => k.face("W", u), we = (u: number) => k.face("E", u);
  k.solid(b.brick, NH.wing, -6, 5.2, NEW_BRICK, { roof: null }); k.solid(b.brick, NH.upper, 5.2, 13.4, NEW_BRICK, { ...top, under: SOFT }); k.solid(b.brick, boxOf([NH.block[0], NH.block[1], NH.block[2], NH.block[3]]), 13.3, 16.95, NEW_BRICK, top); k.solid(b.brick, boxOf(NH.nose), 13.3, 16.95, NEW_BRICK, top); NH.lofts.forEach(box => k.box(b.panel, box, 13.3, 20, CLADDING, { roof: TAR, coping: ALU, rise: 0.12 }));
  /** Two storeys of windows over dark panels in one tall opening. */
  const tall = (f: Face, a: number, c: number) => { f.box(b.panel, a, c, 1.4, 9.4, 0.04, BACKPAN); for (const [y0, y1] of [[2.4, 4.85], [6.25, 8.8]]) f.glaze(a + 0.15, c - 0.15, y0, y1, { panes: 4, bars: [y1 - 0.55], rim: 0, frame: DARK, glass: VISION, out: 0.07 }); };
  const crown = (f: Face, a: number, c: number) => { f.glaze(a, c, 10.6, 13, { panes: Math.round((c - a) / 1.35), bars: [12.45], frame: DARK, glass: VISION }); };
  for (const [a, c] of [[37.8, 43.3], [25.1, 30.6], [18.9, 24.3], [12.6, 18.1]]) tall(wn(76.4), a, c); crown(wn(76.4), 12.7, 30.8);
  for (const v of [80.8, 87.6, 94.3, 101.1]) { tall(ww(11.1), v - 3, v + 3); for (const s of [-3.12, 3.12]) ww(11.1).box(b.trim, v + s - 0.06, v + s + 0.06, 1.9, 9.5, 0.16, SOFT); ww(11.1).box(b.trim, v - 3.15, v + 3.15, 9.4, 9.55, 0.16, SOFT); } crown(ww(11.1), 78, 96.6);
  for (const v of [81.2, 88.2, 95.2]) tall(we(44.8), v - 3, v + 3); crown(we(44.8), 78.6, 97.9);
  const ws = (v: number) => k.face("S", v);
  for (const [f, a, c] of [[wn(76.4), 11.1, 44.8], [ww(11.1), 76.4, 105.6], [we(44.8), 76.4, 100.2], [ws(111.1), 15, 31.4], [ws(105.6), 11.1, 15]] as [Face, number, number][]) for (const y of [1.05, 5.4, 9.85]) f.box(b.trim, a, c, y, y + 0.3, 0.12, STRIPE);
  // The corner towards Ring Road: windows in the return, pale cladding with dark joints beside it
  for (const [y0, y1] of [[2.4, 4.85], [6.25, 8.8], [10.6, 13]]) ws(105.6).glaze(11.9, 14.2, y0, y1, { panes: 2, bars: [y1 - 0.55], frame: DARK, glass: VISION });
  ww(15).rect(b.panel, 105.6, 110.75, 1.35, 13.4, CLADDING, 0.04); stripes(ww(15), 105.6, 111.1, [1.05]); for (const y of [1.35, 5.45, 9.9, 13.3]) ww(15).box(b.trim, 105.6, 110.75, y, y + 0.13, 0.07, BLACK);
  // Green upper floors over the recess at the back, and the window under them
  k.along([[35.9, 106.4], [44.8, 100.2]], (f, len) => {
    f.rect(b.panel, 0, len, 5.2, 13.4, BACKPAN, 0.03); for (const y of [5.2, 9.85]) f.box(b.trim, 0, len, y, y + 0.35, 0.08, STRIPE);
    for (const [y0, y1] of [[6.6, 8.9], [10.7, 13]]) f.glaze(3.8, 9.7, y0, y1, { panes: 5, bars: [y1 - 0.6], frame: DARK, glass: VISION, out: 0.07 });
  });
  ws(100.2).glaze(37.4, 43.4, 2.4, 4.85, { panes: 5, bars: [4.3], frame: DARK, glass: VISION }); stripes(ws(100.2), 35.9, 44.8, [1.05]); stripes(we(35.9), 100.2, 106.4, [1.05]);

  m.entrances(NH_, (f, at, y, { width, at: [x] }) => { const upper = x === -6.9; glassDoors(f, at, y, width, { top: y + (upper || x === -2.6 ? 2.25 : 2.9), frame: x === -36.3 ? SOFT : ALU }); if (upper || x === -2.6) f.box(b.trim, at - width / 2 - 0.1, at + width / 2 + 0.1, y + 2.4, y + 2.75, 0.3, BACKPAN); });
}
