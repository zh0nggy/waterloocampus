import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { A14_DATUM, arc, CPH, DWE, E2, E3, EIT_BRIDGE, PHYSICS_BRIDGE, WRIGHT_BRIDGE, type Box } from "../a14Plans";
import { PATIO, PATIO_WALLS } from "../a14Site";
import { DARK, GLASS, STEEL } from "./a04Walls";
import { color } from "./a05Shell";
import { Block, BRONZE, BRONZE_GLASS, foldedHall, IRON, PALE, pitch, ROOF, SILVER, SKY, steel, type Face } from "./a14Kit";

// Engineering 2 and 3, Douglas Wright Engineering and Carl A. Pollock Hall, with
// the bridges between them. Heights are above the shared datum.

const ORANGE = color(0xd9906c), SPANDREL = color(0xc46645), COPING = color(0xd5d2ca), PLINTH = color(0xa79c8b), GREY = color(0x8b9194), SOFFIT = color(0xf4efe4);
const ring = ([a, b, c, d]: Box): Vec2[] => [[a, d], [c, d], [c, b], [a, b]];

/** A sloping or level glazed bridge between two buildings, open at both ends. */
function bridge(m: Block, x: [number, number], z: [number, number], along: "x" | "z", at: (t: number) => [low: number, high: number], bays: number, { sill = 0.9, head = 0.75, col = PALE, glass = GLASS, levels = 1, blind = [] as number[] } = {}): void {
  const { b } = m, [from, to] = along === "x" ? x : z, [l, r] = along === "x" ? z : x, p = (t: number, w: number, y: number) => along === "x" ? m.p(t, y, w) : m.p(w, y, t);
  for (let i = 0; i < bays; i++) {
    const s = from + (to - from) * i / bays, t = from + (to - from) * (i + 1) / bays, [a0, a1] = at(s), [c0, c1] = at(t);
    for (const w of [l, r]) {
      const flip = (w === r) === (along === "x"), face = (acc: typeof b.panel, y0: number, y1: number, y2: number, y3: number, tint: THREE.Color, off = 0) => { const v = w === l ? w - off : w + off, q = [p(s, v, y0), p(t, v, y1), p(t, v, y3), p(s, v, y2)]; if (flip) acc.quad(q[0], q[1], q[2], q[3], tint); else acc.quad(q[1], q[0], q[3], q[2], tint); };
      for (let k = 0; k < levels; k++) {
        const u = (y0: number, y1: number, q: number) => y0 + (y1 - y0) * q / levels, [b0, b1, d0, d1] = [u(a0, a1, k), u(a0, a1, k + 1), u(c0, c1, k), u(c0, c1, k + 1)];
        face(b.panel, b0, d0, b0 + sill, d0 + sill, col); face(b.panel, b1 - head, d1 - head, b1, d1, col); face(blind.includes(i) ? b.panel : b.glass, b0 + sill, d0 + sill, b1 - head, d1 - head, blind.includes(i) ? col : glass);
      }
      for (const [q, lo, hi] of [[s, a0, a1], ...(i === bays - 1 ? [[t, c0, c1]] : [])]) { const v = w === l ? w - 0.04 : w + 0.04, [e, y, n] = p(q, v, (lo + hi) / 2); b.trim.box(e, y, n, 0.09, hi - lo, 0.09, m.yaw, STEEL, 2, 2); }
    }
    b.roof.quad(...(along === "x" ? [p(s, r, a1), p(t, r, c1), p(t, l, c1), p(s, l, a1)] : [p(s, l, a1), p(t, l, c1), p(t, r, c1), p(s, r, a1)]) as [never, never, never, never], ROOF);
    b.trim.quad(...(along === "x" ? [p(s, l, a0), p(t, l, c0), p(t, r, c0), p(s, r, a0)] : [p(s, r, a0), p(t, r, c0), p(t, l, c0), p(s, l, a0)]) as [never, never, never, never], GREY);
  }
}

export function buildE2(m: Block): void {
  const { b } = m, [x0, z0, x1, z1] = E2.bar, sills = [-0.8, 2.9, 6.7];
  m.box(b.brick, E2.bar, -4, 9.75, ORANGE, { coping: COPING }); m.box(b.brick, E2.gym, -4, 5.95, ORANGE, { coping: COPING }); m.solid(b.brick, E2.annex, -4, 3, ORANGE, { coping: COPING });
  for (const [f, a, c] of [[m.face("N", z0), x0, E2.gym[0]], [m.face("N", z0), E2.gym[2], 287], [m.face("S", z1), x0, 257.5], [m.face("S", z1), 272, x1], [m.face("W", x0), z0, z1], [m.face("E", x1), z0, z1], [m.face("W", E2.gym[0]), E2.gym[1], z0], [m.face("E", E2.gym[2]), E2.gym[1], z0], [m.face("N", E2.gym[1]), E2.gym[0], E2.gym[2]], [m.face("N", 104), 287.8, x1]] as [Face, number, number][]) f.box(b.panel, a, c, -4, -1.7, 0.05, PLINTH);
  // Three storeys of paired sashes on both long sides
  const north = m.face("N", z0), south = m.face("S", z1), all = pitch(204, 3.65, 31).filter(x => x < 316 && (x < 289.5 || x > 291));
  north.row(all, 1.85, [6.7], 2.25, steel, COPING); north.row(all.filter(x => x < 252 || x > 274), 1.85, [2.9], 2.25, steel, COPING); north.row(all.filter(x => x < 252 || x > 274 && x < 287), 1.85, [-0.8], 2.25, steel, COPING);
  const back = pitch(206.5, 3.65, 31).filter(x => x < 257 || x > 272.5 && x < 314); south.row(back, 1.85, sills, 2.25, steel, COPING);
  m.face("W", E2.gym[0]).row(pitch(112.3, 3.65, 6), 1.75, [-0.8, 2.9], 2.25, steel, COPING); m.face("E", E2.gym[2]).row(pitch(104.8, 3.65, 8).filter(z => z < 133), 1.75, [3.8], 1.35, steel, COPING); m.face("E", E2.gym[2]).row([94.5, 98.1, 101.8], 1.75, [-0.8, 2.9], 2.25, steel, COPING);
  // Ribbon-glazed plant room and lift head
  m.box(b.brick, E2.loft, 9.7, 12.9, ORANGE, { coping: COPING });
  m.face("N", E2.loft[1]).glaze(257.8, 279.8, 10.4, 12.3, { panes: 14, frame: SILVER }); m.face("S", E2.loft[3]).glaze(250.4, 279.9, 10.4, 12.3, { panes: 19, frame: SILVER });
  m.box(b.brick, [253.6, 140, 257.8, 143.8], 9.7, 13.55, ORANGE, { coping: COPING });
  // South wing: two floors of ribbon glass behind fins, over the glazed hall
  const [l, t, r, s] = E2.wing;
  m.box(b.brick, [l, t, r, s], 2, 9.75, SPANDREL, { coping: COPING, under: PALE, skip: "N" }); m.box(b.panel, [l + 1.2, z1 - 0.1, r - 1.2, t + 0.1], 2, 9.75, color(0x4a3f39));
  for (const f of [m.face("W", l), m.face("E", r)]) { for (const [y0, y1] of [[3, 5.2], [6.8, 9]]) f.glaze(t + 0.3, s - 0.3, y0, y1, { panes: 50, frame: SILVER, glass: SKY, rim: 0 }); f.fins(t + 0.2, s - 0.2, 50, 2.15, 9.6, PALE, 0.13, 0.3); }
  { const f = m.face("S", s); for (const [y0, y1] of [[2.2, 5.6], [5.9, 9.2]]) f.glaze(262, 268.7, y0, y1, { panes: 4, frame: SILVER }); }
  const [hl, ht, hr, hs] = E2.hall;
  m.box(b.panel, [hl + 0.02, ht, hr - 0.02, hs], -4, -1.5, PALE, { roof: null });
  foldedHall(m.face("W", hl), ht, hs, 20, -1.68, 1.55, 1.98, 2.35, { glass: SKY, skip: [2], out: 0.9 }); foldedHall(m.face("E", hr), ht, hs, 20, -1.68, 1.55, 1.98, 2.35, { glass: SKY, skip: [2], out: 0.9 }); foldedHall(m.face("S", hs), hl, hr, 3, -1.68, 1.55, 1.98, 2.35, { glass: SKY, out: 0.9 });
  // Recessed porch of the annex
  { const f = m.face("N", 104); f.rect(b.panel, 288.1, 293.4, f.base(290) - 0.2, 3, color(0xb9ae93), 0.04); f.box(b.panel, 287.9, 293.8, 3, 3.3, 1.2, COPING); }
  m.doors("w43250604", (f, at, y, d) => { f.rect(b.glass, at - d.width / 2 - 0.4, at + d.width / 2 + 0.4, y, y + 2.75, SKY, 0.05); f.door(at, y, d.width, { frame: SILVER, col: SILVER, out: 0.1 }); });
  // Louvred roof vents
  for (const x of [303.5, 294.5, 234, 208.5]) m.block(b.panel, [x - 0.6, 136, x + 0.6, 137.2], 9.9, 10.25, SILVER);
}

export function buildBridges(m: Block): void {
  const [a, n, c, s] = PHYSICS_BRIDGE; bridge(m, [a, c], [n, s], "x", x => { const t = Math.max(0, Math.min(1, (x - 194.2) / 3.4)); return [7.3 - 1.85 * t, 11.3 - 1.75 * t]; }, 8, { sill: 0.75, head: 0.55, glass: SKY });
  { const [l, t, r, b] = WRIGHT_BRIDGE; bridge(m, [l, r], [t, b], "z", () => [1.95, 9.25], 7, { levels: 2, sill: 1, head: 0.55, col: SILVER, glass: SKY }); }
  // Clad bridge between EIT and the engineering lane, falling towards its east end
  { const [l, t, r, d] = EIT_BRIDGE; bridge(m, [l, r], [t, d], "x", x => [5.6 - (x - l) / (r - l) * 1.6, 9.2], 12, { sill: 0.95, head: 1.6, col: color(0xc6c7c2), glass: SKY, blind: [5, 6, 7, 11] });
    for (const x of [204.6, 212.2]) m.post(x, 11.95, m.ground(x, 11.95) - 0.6, 4.7, 0.34, SILVER, 12); }
}

const BUFF = color(0xd69468), HEAD = color(0xd9d5c9), GLASSY = color(0x6f8c90);
export function buildDWE(m: Block): void {
  const { b } = m, pane = { panes: 2, bars: [] as number[], frame: SILVER, glass: GLASSY }, sills = [-0.8, 2.9, 6.6], grey = color(0x8d8f8e), SLATE = color(0x7f8b93);
  const mass = (box: Box, top: number, skip = "") => { m.box(b.brick, box, -5, top - 0.5, BUFF, { skip }); m.box(b.trim, box, top - 0.5, top, HEAD, { skip, coping: HEAD, rise: 0.12 }); };
  for (const box of [DWE.bar, DWE.stem, DWE.wing, DWE.tail, DWE.stair, DWE.block, DWE.corridor, DWE.landing, DWE.end]) mass(box, 9.25);
  mass(DWE.low, 5.75); 
  // The neck stands back at its door, and the corner beside the court projects over a smaller ground floor
  m.solid(b.brick, DWE.foot, -5, 1, BUFF, { roof: null }); m.box(b.brick, DWE.neck, 1, 8.75, BUFF, { under: SOFFIT }); m.box(b.trim, DWE.neck, 8.75, 9.25, HEAD, { coping: HEAD, rise: 0.12 });
  m.solid(b.brick, DWE.corner, -5, 2, BUFF, { roof: null }); m.box(b.brick, DWE.shop, 2, 5.25, BUFF, { under: SOFFIT }); m.box(b.trim, DWE.shop, 5.25, 5.75, HEAD, { coping: HEAD, rise: 0.12 });
  mass(DWE.hall, 5.75); mass(DWE.fore, 5.75);
  m.solid(b.brick, DWE.frontFoot, -5, DWE.soffit, BUFF, { roof: null }); m.box(b.panel, DWE.front, DWE.soffit, 5.25, color(0xcdb79c), { under: SOFFIT }); m.box(b.trim, DWE.front, 5.25, 5.75, HEAD, { coping: HEAD, rise: 0.12 });
  const base = (side: "N" | "E" | "S" | "W", line: number, from: number, to: number) => m.face(side, line).box(b.panel, from, to, -5, -1.85, 0.05, SLATE);
  base("N", 235.6, 192.4, 264.4); base("S", 256, 192.4, 266); base("W", 266, 256, 299.2); base("W", 275.6, 299.2, 303.4); base("S", 303.4, 275.6, 283.6); base("S", 299.2, 283.6, 289.6); base("E", 289.6, 268.2, 299.2); base("N", 234.8, 290, 292.5); base("W", 290, 234.8, 243.9); base("W", 294.1, 230.9, 234.8); base("N", 234.5, 299, 344.2); base("E", 344.2, 234.5, 246.8); base("E", 347.9, 246.8, 265); base("S", 266.9, 302, 341.7); base("S", 264.4, 295, 298.9); base("W", 295, 258, 264.4); base("S", 265.2, 341.7, 347.9);
  /** Columns of windows joined by grey panels. */
  const columns = (f: Face, centres: number[], rows: number[]) => { for (const c of centres) f.rect(b.panel, c - 0.83, c + 0.83, rows[0] + 0.2, rows[rows.length - 1], grey, 0.03); f.row(centres, 1.65, rows, 2.3, pane, HEAD); };
  const north = m.face("N", 235.6), south = m.face("S", 256), west = m.face("W", 266), east = m.face("E", 289.6);
  columns(north, pitch(198.85, 3.65, 18), sills.slice(1)); columns(north, pitch(209.8, 3.65, 15), sills.slice(0, 2));
  columns(south, pitch(193.9, 3.65, 20), sills.slice(1)); columns(south, pitch(208.5, 3.65, 15).filter(x => Math.abs(x - 227) > 1.5), sills.slice(0, 2));
  columns(west, pitch(257.4, 3.65, 11), sills.slice(1)); columns(west, pitch(257.4, 3.65, 11).filter(z => z < 293), sills.slice(0, 2)); columns(east, pitch(269, 3.65, 8), sills);
  { const f = m.face("S", 303.4); for (const y of sills) for (const x of [276, 280]) f.glaze(x, x + 3.5, y - 0.1, y + 2.4, pane); }
  { const f = m.face("E", 344.2); for (const y of [-1, 2.6, 6.4]) for (const z of [235.4, 240.3]) f.glaze(z, z + 4.7, Math.max(y, f.base(z) + 0.3), y + 2.7, { ...pane, panes: 3 }); const g = m.face("N", 234.5); for (const y of [-1.4, 2.2, 5.9]) g.glaze(341.4, 344, Math.max(y, g.base(342.7) + 0.2), y + 2.7, { panes: 2, frame: SILVER, glass: SKY }); }
  // Ribbon glazing of the hall over its lower front
  const ribbon = (f: Face, a: number, c: number, y0: number, y1: number, n: number) => { f.box(b.panel, a - 0.3, c + 0.3, y0 - 0.45, y0 - 0.08, 0.18, HEAD); const w = (c - a) / n; for (let i = 0; i < n; i++) f.glaze(a + w * i + 0.12, a + w * (i + 1) - 0.12, y0, y1, { ...pane, panes: 2, bars: [y0 + 0.8] }); };
  ribbon(m.face("N", 229), 286.8, 298.8, 2.6, 5.1, 3); ribbon(m.face("N", 234.5), 299.4, 340, 2.6, 5.5, 11); ribbon(m.face("N", 247.1), 311.7, 340.9, 6.4, 8.6, 11); ribbon(m.face("S", 268.3), 294.3, 341.4, 2.8, 5.1, 12); ribbon(m.face("S", 250.5), 311.7, 341.4, 6.4, 8.6, 11);
  ribbon(m.face("W", 294), 259.6, 268, 2.8, 5.1, 2); ribbon(m.face("E", 341.7), 265.5, 268, 2.8, 5.1, 1); ribbon(m.face("W", 341.7), 250.8, 264.9, 6.4, 8.6, 4); ribbon(m.face("W", 341.2), 234.8, 246.8, 6.4, 8.6, 3);
  // Plant rooms, the long roof light and the round stair
  m.box(b.brick, DWE.loft, 9.2, 12.9, BUFF, { coping: HEAD }); m.face("E", DWE.loft[2]).louver(243, 247, 11, 12.4); m.face("W", DWE.loft[0]).louver(243, 247, 10.8, 12.5);
  m.box(b.brick, DWE.plant, 9.2, 11.5, BUFF, { coping: HEAD }); m.face("E", DWE.plant[2]).louver(247, 251, 9.6, 11.2);
  m.box(b.trim, DWE.clerestory, 9.2, 11.05, HEAD, { roof: color(0xd9d3c2) });
  for (const f of [m.face("W", DWE.clerestory[0]), m.face("E", DWE.clerestory[2])]) for (let i = 0; i < 11; i++) f.glaze(255 + i * 3.7, 255 + i * 3.7 + 3.1, 9.45, 10.85, { panes: 3, frame: SILVER, glass: GLASSY, rim: 0 });
  { const [x, z, r] = DWE.drum; m.solid(b.brick, arc(x, z, r, 0, 360, 20).slice(0, -1), -5, 1.95, BUFF, { coping: HEAD }); const w = m.face("W", 286.5); const n = m.face("N", 229), shade = color(0x93a0b0); for (const [f, a, c] of [[w, 229, 243.9], [n, 286.5, 299]] as [Face, number, number][]) { f.rect(b.panel, a, c, 2.02, 2.75, shade, 0.03); }
    for (let i = 0; i < 4; i++) w.glaze(229.4 + i * 3.65, 232.6 + i * 3.65, 2.8, 5.15, { ...pane, panes: 2, bars: [3.5] }); m.face("W", 295.6).glaze(228.3, 228.9, -0.6, 0.9, { panes: 1, frame: SILVER, glass: SKY }); m.face("N", 234.8).glaze(290.5, 292.2, -0.6, 0.9, { panes: 2, frame: SILVER, glass: SKY }); }
  { const f = m.face("N", 238); for (const [y0, y1] of [[2.3, 5.4], [6, 8.6]]) f.glaze(268.9, 271, y0, y1, { panes: 2, frame: SILVER, glass: GLASSY }); }
  // West front: door under a dark canopy on posts, a plaque and corner windows
  { const f = m.face("W", 192.4); f.glaze(235.9, 238.9, 6.3, 8.7, { ...pane, panes: 3 }); f.glaze(244, 247.2, 6.3, 8.7, { ...pane, panes: 3 }); f.glaze(236.4, 238, 2.9, 5.2, pane);
    f.box(b.trim, 239.3, 241.6, 5, 5.6, 0.08, IRON); f.box(b.trim, 242.7, 247.5, 4.75, 5, 2.5, IRON); for (const z of [242.9, 247.3]) m.post(190.1, z, 1.9, 4.8, 0.07, IRON, 8); f.glaze(243, 247.2, 2.05, 4.6, { panes: 4, frame: SILVER, glass: SKY }); }
  m.doors("w147379102", (f, at, y, d) => { if (f.line === 192.4) { f.door(at, y, d.width, { frame: SILVER, col: SILVER, out: 0.12 }); return; } f.door(at, y, d.width, { col: SILVER, frame: SILVER, out: 0.1 }); });
}

const TAN = color(0xe0b88a), BANDS = color(0x4a423a), LINTEL = color(0xb7a48a);
export function buildCPH(m: Block): void {
  const { b } = m, { high, mid, low } = CPH;
  const mass = (outline: Vec2[], top: number, from = -5, skip = "") => { m.solid(b.brick, outline, from, top - 0.75, TAN, { skip, roof: null, under: from > -5 ? SOFFIT : undefined }); m.solid(b.panel, outline, top - 0.75, top, LINTEL, { skip, coping: LINTEL, rise: 0.1 }); };
  mass(CPH.north, mid); mass(CPH.neck, mid); mass(ring(CPH.core), high); m.box(b.brick, CPH.shoulder, -5, CPH.soffit, TAN, { roof: null }); m.box(b.brick, CPH.vestibule, -5, CPH.soffit, TAN, { roof: null }); mass(ring(CPH.upper), high, CPH.soffit); mass(ring(CPH.south), high); mass(ring(CPH.porch), high, CPH.soffit); mass(CPH.bend, high); mass(ring(CPH.east), high); mass(ring(CPH.side), low); mass(CPH.nose, low);
  mass(ring(CPH.west), 10.4); mass([[306.2, 170.6], [306.2, 182.6], [305, 182.6], [304.4, 181.6], [304.4, 171.6], [305, 170.6]], 10.4); mass(ring(CPH.corner), high); mass(ring(CPH.link), high); mass(CPH.pavilion, high); m.solid(b.brick, CPH.drum, -5, CPH.brim + 0.3, TAN, { roof: LINTEL }); mass(CPH.tower, high, CPH.brim);
  mass(ring(CPH.brow), high, CPH.soffit); mass(ring(CPH.post), low); mass(ring(CPH.bayEast), low, 1.6); mass(ring(CPH.pier), low); mass(ring(CPH.notch), mid);
  for (const [x0, z0, x1, z1] of PATIO_WALLS) m.box(b.brick, [x0 - 0.08, z0 - 0.08, x1 + 0.08, z1 + 0.08], -5, PATIO - A14_DATUM + 0.92, TAN, { roof: null });
  /** Bronze ribbon windows between bands of board-marked concrete. */
  const ribbon = (f: Face, a: number, c: number, y0: number, y1: number, n = Math.max(2, Math.round(Math.abs(c - a) / 1.25)), hood = true) => {
    const from = Math.max(y0, f.base((a + c) / 2, 0.5) + 0.25); if (y1 - from < 0.5) return;
    f.glaze(a, c, from, y1, { panes: n, frame: BRONZE, glass: BRONZE_GLASS });
    if (hood) { f.box(b.panel, a - 0.15, c + 0.15, y1 + 0.02, y1 + 0.3, 0.28, LINTEL); if (from === y0) f.box(b.panel, a - 0.15, c + 0.15, y0 - 0.28, y0 - 0.02, 0.22, BANDS); }
  }, levels: [number, number][] = [[-0.9, 1.1], [2.8, 4.9], [6.5, 8.5]], small = (f: Face, a: number, c: number, y0: number, y1: number) => ribbon(f, a, c, y0, y1, 2, false);
  { const f = m.face("N", 111.8); for (const [p, q] of levels) ribbon(f, 322.5, 332.6, p, q); const g = m.face("N", 115.9); for (const [p, q] of levels.slice(1)) ribbon(g, 336.4, 345.6, p, q); for (const x of [337.4, 339.3, 341.2, 343.1]) small(g, x, x + 0.85, 0.3, 1.4); }
  { const f = m.face("E", 348.1); for (const [p, q] of [[0.1, 1.35], [2.8, 4.9], [6.5, 8.3]]) ribbon(f, 125.4, 157.2, p, q); small(m.face("E", 349), 118.6, 120, 0.4, 1.4); }
  { const f = m.face("W", 322.1); for (const [p, q] of levels) ribbon(f, 112.3, 136.9, p, q); }
  { const f = m.face("E", 350.5); for (const [p, q] of [[6.7, 8.5], [10.4, 12.2]]) ribbon(f, 159.2, 161, p, q, 2); ribbon(f, 181.4, 215.2, 6.5, 8.6); const g = m.face("E", CPH.brow[2]); for (const [a, c] of [[181.7, 193.6], [194.1, 206], [206.5, 215.2]]) ribbon(g, a, c, 10.3, 12.2); }
  { const f = m.face("E", 360.6); for (const [p, q] of [[6.5, 8.5], [10.3, 12.2]]) ribbon(f, 165.6, 180.6, p, q); for (const z of [171.7, 178.2]) small(f, z, z + 2.4, 0, 1); }
  { const f = m.face("E", 352.2); ribbon(f, 217.8, 229.2, 10.3, 12.2); }
  { const f = m.face("E", 360.8); for (const [a, c] of [[184.6, 187.2], [191.2, 193.8], [198, 200.6]]) small(f, a, c, -0.1, 1); ribbon(m.face("E", CPH.bayEast[2]), 188.8, 193.1, 2.8, 4.5, 4); for (const [a, c] of [[194.2, 198.8], [201.4, 203.4]]) small(f, a, c, 2.8, 4.5); ribbon(f, 208.4, 214.3, 2.8, 4.5); small(f, 209.6, 212.2, -0.3, 0.9); }
  { const f = m.face("N", 165.1); ribbon(f, 357, 360.2, 6.7, 8.6, 3); ribbon(f, 357, 360.2, 10.3, 12.2, 3); small(f, 357.6, 359.6, 3.3, 4.9); ribbon(m.face("N", 157.8), 327.8, 332.4, 10.6, 12.2, 4); }
  { const f = m.face("N", 165.4); ribbon(f, 307, 315.8, 3.2, 4.8); ribbon(f, 306.5, 315.8, 6.6, 8.5); const g = m.face("W", 306.2); for (const [a, c] of [[165.7, 170.3], [182.9, 186.2]]) { ribbon(g, a, c, 6.7, 8.6); ribbon(g, a, c, 3.3, 4.8); } }
  { const f = m.face("W", 304.4); ribbon(f, 171.8, 181.4, 6.7, 8.6); ribbon(f, 171.9, 176.4, 3.2, 4.8); ribbon(f, 176.9, 181.3, 3.2, 4.8); small(f, 173, 175, 0, 1.2); }
  { const f = m.face("S", 186.5); ribbon(f, 306.6, 315.8, 6.6, 8.5); ribbon(f, 310, 315.8, 3.3, 4.8); const g = m.face("W", 327.4); ribbon(g, 165.7, 193.4, 11, 12.4); for (const [p, q] of levels) ribbon(g, 186.8, p < 0 ? 188.2 : 193.4, p, q); for (const [a, c] of [[212.4, 217.2], [218, 229], [229.6, 233.3]]) ribbon(g, a, c, 10.3, 12.2); }
  { const f = m.face("W", 318.9); for (const y of [-0.7, 2.9, 6.6, 10.3]) ribbon(f, 160.6, 164.8, y, y + 1.9, 4); const g = m.face("W", CPH.link[0]); for (const y of [3.4, 7.1, 10.8]) small(g, 194.4, 196.2, y, y + 1.2); }
  { const f = m.face("W", 316.1), g = m.face("S", 205.7); for (const [p, q] of [[-0.9, 1], [2, 4.8], [6.3, 8.4], [10.1, 12.2]]) { if (p === 2) f.rect(b.panel, 200.6, 204.4, p, 4, color(0x23262b), 0.06); else if (p > 1) ribbon(f, 200.4, 205.3, p, q, 4); ribbon(g, 316.5, 321.8, p, q, 4); } }
  { const f = m.face("S", 235.4); ribbon(m.face("S", CPH.porch[3]), 327.8, 332.6, 10.4, 12.1, 4); for (const y of [2.2, 5.9]) f.rect(b.panel, 340.8, 343.6, y, y + 3, color(0xc9c4b7), 0.03); }
  // The way through stands three floors high under the top floor. A glazed vestibule, a narrow bridge and square columns stand in it
  { const f = m.face("S", CPH.vestibule[3]), g = m.face("S", CPH.shoulder[3]), h = m.face("S", CPH.core[3]);
    f.glaze(335.3, 340.4, -1.6, 1.4, { panes: 5, bars: [0.75], frame: SILVER, glass: SKY }); f.glaze(335.3, 340.4, 2.3, 4.8, { panes: 5, frame: BRONZE, glass: BRONZE_GLASS }); f.glaze(335.3, 340.4, 6.2, 8.5, { panes: 5, frame: BRONZE, glass: BRONZE_GLASS });
    for (const [y0, y1] of [[-0.9, 0.9], [2.8, 4.7], [6.5, 8.4]]) { ribbon(g, 328.8, 334.2, y0, y1, 4); ribbon(h, 345, 350, Math.max(y0, 0.4), y1, 4); }
    for (const [y0, y1] of [[2.8, 4.7], [6.5, 8.4]]) ribbon(m.face("N", CPH.south[1]), 345, 349.6, y0, y1, 4);
    const [l, t, r, d] = CPH.link3; bridge(m, [l, r], [t, d], "z", () => [5.3, CPH.soffit], 7, { sill: 0.95, head: 0.75, col: LINTEL, glass: BRONZE_GLASS }); for (const c of CPH.columns) m.box(b.brick, c, -5, CPH.soffit, TAN, { roof: null }); }
  // Roof lights over the central hall, plant and a railed terrace on the west side
  for (const z of [173, 185, 197, 209.5, 222]) { m.box(b.trim, [338.6, z - 3.1, 341, z + 3.1], 14.4, 14.7, IRON, { roof: null }); m.box(b.glass, [338.7, z - 3, 340.9, z + 3], 14.7, 15.1, SKY, { roof: SKY }); }
  for (const [x, z] of [[331.6, 161.5], [339.5, 161.8], [343.2, 161.6], [347, 162]]) { m.block(b.panel, [x - 1, z - 1, x + 1, z + 1], 14.4, 15.4, SILVER); m.post(x, z, 15.4, 15.6, 0.5, IRON, 10); }
  m.box(b.glass, [310.5, 175.4, 316, 176.7], 10.4, 10.9, SKY, { roof: SKY });
  m.doors("w43250635", (f, at, y, d) => { if (d.width > 2.8) f.glaze(at - d.width / 2 - 0.5, at + d.width / 2 + 0.5, y, y + 2.7, { panes: 4, frame: SILVER, glass: SKY }); f.door(at, y, Math.min(d.width, 1.9), { col: SILVER, frame: SILVER, out: 0.1 }); });
}

const BRICK3 = color(0xd3a580), PANEL = color(0xd8d3c5), NIGHT = color(0x33443f), CHAR = color(0x54575a);
export function buildE3(m: Block): void {
  const { b } = m, dark = { frame: IRON, glass: NIGHT }, light = { frame: SILVER, glass: SKY }, brick = (outline: Vec2[], top: number, coping = HEAD) => m.solid(b.brick, outline, -5, top, BRICK3, { coping });
  brick(E3.shops, 6.25); m.box(b.brick, E3.back, -5, 6.25, BRICK3, { coping: HEAD }); m.block(b.panel, [214.9, 42.1, 221.6, 48.1], 6.2, 8.4, STEEL); for (const z of [100.2, 104.5]) m.block(b.panel, [212.7, z, 218.8, z + 2.5], 7.4, 9.5, STEEL); brick(ring(E3.stack), 10.9); brick(ring(E3.plant), 13.05); brick(E3.hall, 8.55); brick(ring(E3.box), 11.95); brick(E3.annex, 7.35); brick(ring(E3.booth), 4.8); brick(ring(E3.porch), 4.25); brick(ring(E3.east), 4.25);
  // North laboratory: dark glass between bands of brick, a white panel wall and a glazed lobby
  m.solid(b.brick, E3.lab, -5, 14, BRICK3, { coping: IRON }); m.solid(b.panel, E3.middle, -5, 9.9, PANEL, { coping: HEAD });
  { const f = m.face("N", -10), g = m.face("N", -6.2); f.rect(b.panel, 257.7, 263.6, 3.2, 13.9, PANEL, 0.05); for (const [y0, y1] of [[1, 4.5], [6, 8.8], [10, 12.6]]) { f.glaze(y0 < 2 ? 271.8 : 267.8, 294.8, y0, y1, { ...dark, panes: y0 < 2 ? 15 : 18, bars: [y1 - 0.6] }); g.glaze(295.2, 299.1, y0, y1, { ...dark, panes: 3 }); }
    f.glaze(258.2, 263.4, f.base(260), 3, { ...light, panes: 5 }); f.box(b.panel, 257.8, 264.4, 3, 3.3, 1.6, PANEL); f.door(261, f.base(261), 1.9, { frame: SILVER, col: SILVER, out: 0.12 }); 
    // The loading door stands in a dark surround with a pale service door beside it. The windows start after both
    f.rect(b.panel, 267.45, 270.5, f.base(269) - 0.2, 4.55, IRON, 0.04); f.shutter(267.75, 270.2, f.base(269), 2.7, SILVER); f.door(271.1, f.base(271.1), 1.05, { col: PANEL, glass: 0, frame: STEEL });
    f.rect(b.panel, 267.6, 295, 12.7, 13.9, color(0x7c7768), 0.06); }
  { const f = m.face("E", 299.3); f.rect(b.panel, -6.1, 7.9, -1, 12.9, PANEL, 0.04); for (const [y0, y1] of [[1, 4.5], [6, 8.8], [10, 12.6]]) f.glaze(-5.9, 2.4, y0, y1, { ...dark, panes: 6 }); }
  { const f = m.face("W", 257.6); f.rect(b.panel, -2.8, 7.9, 4.2, 14, color(0x7c7768), 0.05); f.glaze(-3, 10.8, 1.1, 4, { ...dark, panes: 10 }); }
  m.box(b.panel, E3.cooling, 9.9, 15.2, SILVER, { coping: SILVER }); for (const x of [273, 276, 279, 282]) m.post(x, 11, 15.2, 16.3, 1, STEEL, 14);
  { m.box(b.panel, [250.2, 11.4, 257.6, 17.8], -5, 0.2, PLINTH, { roof: null }); m.box(b.brick, E3.lobby, -5, 1.1, BRICK3, { roof: null }); m.box(b.brick, [249.45, 16.1, 257.6, 18.3], -5, 3.3, BRICK3); m.box(b.glass, E3.lobby, 1.1, 9.4, SKY, { roof: ROOF, coping: SILVER }); for (const f of [m.face("N", 11), m.face("S", 18.2)]) f.fins(249.6, 257.4, 6, 1.1, 9.4, SILVER, 0.09, 0.08); m.face("W", 249.5).fins(11.1, 18.1, 6, 1.1, 9.4, SILVER, 0.09, 0.08); for (const y of [3.3, 6.4]) m.face("W", 249.5).box(b.trim, 11, 18.2, y, y + 0.4, 0.1, SILVER); }
  // East side: low brick front with small windows, white upper wall, glass lift beside its dark tower
  { const f = m.face("E", 299.4); f.glaze(8.6, 26, 6.5, 8.2, { ...dark, panes: 14 }); f.rect(b.panel, 8.4, 26, 8.4, 9.8, color(0x7c7768), 0.04); const g = m.face("E", 308.6); for (const [a, c] of [[17.2, 20], [22.4, 24.2], [28.4, 30.2], [32.4, 34.2]]) g.glaze(a, c, 2.7, 3.7, { panes: 3, frame: STEEL, glass: GLASS }); m.face("E", 304).glaze(9.4, 12.4, 2.7, 3.7, { panes: 4, frame: STEEL, glass: GLASS }); }
  { const [l, t, r, s] = E3.lift; m.box(b.panel, [l, t, r - 0.02, 38], -5, 15.3, CHAR, { coping: IRON }); const foot = Math.max(...[38.4, 39.6, s - 0.4].map(z => m.face("E", r).base(z)), m.face("S", s).base(l + 7), m.face("S", s).base(r - 1)) + 0.02; m.box(b.panel, [l + 6, 38, r, s], -5, foot, CHAR, { roof: null }); m.box(b.glass, [l + 6, 38, r, s], foot, 15.3, SKY, { roof: ROOF, coping: SILVER }); m.box(b.panel, [l, 38, l + 6, s], -5, 15.3, CHAR, { coping: IRON }); const f = m.face("E", r); f.fins(38.1, s - 0.05, 2, 0, 15.3, SILVER, 0.1, 0.08); for (let y = 3.2; y < 15; y += 3.1) f.box(b.trim, 38, s, y, y + 0.14, 0.09, SILVER); f.door(39.6, f.base(39.6), 1.9, { frame: SILVER, col: SILVER, out: 0.12 });
    for (let y = 1; y < 15; y += 2.4) for (let k = 0; k < 2; k++) if ((Math.round(y) + k) % 3) f.rect(b.panel, 35.3 + k * 1.35, 36.6 + k * 1.35, y, y + 2.2, color(k ? 0x6c6f71 : 0x46494c), 0.03); }
  // Covered yard under a dark ribbed box
  { const [l, t, r, s] = E3.canopy, g = 1.13; m.box(b.brick, E3.yard, -5, 5.2, BRICK3, { roof: null }); m.box(b.panel, [l, t, r, s], 5.2, 6.4, color(0x5a4740), { under: IRON }); m.box(b.siding, [l, t, r - 0.35, s], 6.4, 9.4, IRON);
    // Slim posts on round concrete feet with two yellow bands
    for (const z of [45.7, 53.8, 61.9]) { m.post(316.1, z, g, 5.2, 0.1, STEEL, 10); m.post(316.1, z, g - 0.3, g + 0.95, 0.27, PANEL, 14); for (const y of [0.45, 0.72]) m.post(316.1, z, g + y, g + y + 0.12, 0.28, color(0xd9a93a), 14); }
    const f = m.face("E", E3.yard[2]); f.shutter(46.7, 49.7, g, g + 3.3, IRON); f.door(56.2, g, 1.6, { col: color(0x2a3140), glass: 0, h: 2.9, frame: IRON }); for (const [z, w] of [[52.6, 1.2], [59.7, 1.8]]) f.door(z, g, w, { col: DARK, glass: 0.45, frame: SILVER }); }
  // Pollock-side annex, the hall beside Engineering 2 and their roof plant
  { const f = m.face("E", 332); f.glaze(83.6, 86, 2.4, 3.6, dark); m.face("N", 81.3).glaze(327.4, 329.8, 2.4, 3.3, { ...dark, panes: 3 });
    // The side door of the booth, and the staff door in the corner of the lay-by with louvres above it
    m.face("N", 68).door(323.6, m.face("N", 68).base(323.6), 1.2, { col: DARK, glass: 0.35, frame: STEEL }); { const h = m.face("S", 35.2); h.door(306.1, h.base(306.1), 1.2, { col: DARK, glass: 0.2, frame: STEEL }); h.louver(305.6, 307.8, 3.75, 4.1); } m.face("E", 325.7).glaze(70.6, 76, 2.3, 3.4, { ...dark, panes: 5 }); m.face("E", 321.7).glaze(68.4, 79.2, 5.2, 6.2, { ...dark, panes: 9 }); m.face("S", 91.6).row([317.6, 325], 1.9, [2.3], 1.6, { ...light, panes: 2 });
    const h = m.face("E", 304.3); for (const y of [2, 5.7]) { for (const z of [86.4, 89.4, 92.2]) h.glaze(z - 0.9, z + 0.9, y, y + 1.7, { ...light, panes: 2 }); } const k = m.face("S", 99.8); h.glaze(95.6, 99.7, 1, 8, { ...light, panes: 3, bars: [4.4] }); for (const y of [2, 5.7]) { k.glaze(293.8, 298.6, y, y + 1.8, { ...light, panes: 4 }); k.glaze(302.4, 303.8, y, y + 1.8, light); }
    // Stair tower on the side of Engineering 2, reached over the lane by a glazed link
    m.box(b.brick, E3.head, -5, 8.55, BRICK3, { coping: HEAD }); m.box(b.brick, E3.link, 0.9, 8.55, BRICK3, { coping: HEAD, under: PANEL });
    for (const f of [m.face("W", E3.link[0]), m.face("E", E3.link[2])]) for (const y of [1.6, 5.2]) f.glaze(99.95, 103.85, y, y + 2.65, { ...light, panes: 4, bars: [y + 2] });
    m.units(7.35, [[321.8, 86, 4.2, 2.4, 0.9], [328, 86, 1.5, 1.5, 0.8], [316.4, 88, 1.5, 1.5, 0.8]], STEEL); m.post(323.4, 87, 8, 10.6, 0.45, STEEL, 12); }
  // Lane side: overhead doors and high ribbon windows
  { const f = m.face("W", 206.5), g = m.face("W", 214.9), h = m.face("W", 203); f.glaze(25, 43.6, 4.2, 5, { panes: 16, frame: SILVER, glass: SKY }); f.rect(b.siding, 44, 60, 4.1, 5.7, SILVER, 0.05); f.door(33.4, f.base(33.4), 1.1, { col: color(0x7d9596), glass: 0 });
    for (const [a, c, k, tint] of [[62.5, 66.4, g, color(0x5b4d42)], [67.1, 70.4, g, color(0x6a6153)], [72.6, 75.8, m.face("W", 224.3), SILVER], [78.4, 82.6, m.face("W", 211.1), SILVER]] as [number, number, Face, THREE.Color][]) k.shutter(a, c, k.base((a + c) / 2) + 0.01, 4.1, tint);
    for (const [y0, y1] of [[1.2, 2.2], [7.7, 8.6]]) for (const [a, c] of y0 < 2 ? [[84, 90]] : [[84, 93], [97.4, 109.6]]) h.glaze(a, c, y0, y1, { panes: Math.round((c - a) / 1.5), frame: SILVER, glass: SKY }); }
  for (const z of [86, 88, 90, 92, 94]) m.post(207.4, z, 10.9, 12.7, 0.28, STEEL, 10);
  m.face("N", E3.plant[1]).louver(214.5, 220.4, 8, 9); m.face("S", E3.plant[3]).louver(213, 219.2, 8.5, 9.6);
  { const f = m.face("N", 24.4); for (const x of [219.8, 224.8, 229.6, 234.5, 239.2]) f.glaze(x - 1.9, x + 1.9, 4.2, 5.3, { panes: 3, frame: SILVER, glass: SKY }); }
  // Block beside Engineering 2 with a pale band and high windows, and the glazed monitor
  brick(ring(E3.silver), 7.5, COPING);
  { const f = m.face("S", 110.4); for (let i = 0; i < 9; i++) f.glaze(213 + i * 3.62, 216.3 + i * 3.62, 5.3, 6.2, { panes: 3, frame: SILVER, glass: SKY }); f.glaze(246.4, 251.8, 1.4, 2.3, { panes: 4, frame: SILVER, glass: SKY }); f.door(222.4, f.base(222.4), 1.1, { col: IRON, glass: 0 }); f.box(b.trim, 221.6, 223.2, f.base(222.4) + 2.7, f.base(222.4) + 2.9, 0.8, STEEL); }
  m.box(b.siding, E3.monitor, 6.2, 9.75, color(0x8794a2), { coping: SILVER }); { const [l, t, r, s] = E3.monitor; m.face("N", t).glaze(l + 0.4, r - 0.4, 7, 9.3, { panes: 22, ...light }); m.face("S", s).glaze(l + 0.4, r - 0.4, 7, 9.3, { panes: 22, ...light }); m.face("E", r).glaze(t + 0.4, s - 0.4, 7, 9.3, { panes: 16, ...light }); }
  m.face("S", 44).glaze(263, 287, 8, 9.2, { ...dark, panes: 18 }); m.units(6.25, [[268.6, 62, 1.4, 1.4, 0.7], [275, 68, 1.4, 1.4, 0.7], [283.4, 60, 1.4, 1.4, 0.7], [246, 40, 1.6, 1.6, 0.7], [222, 38, 1.4, 1.4, 0.7], [236, 50, 2.6, 1.8, 1]]);
  m.doors("w43250605", (f, at, y, d) => { f.door(at, y, d.width, f.line === 203 ? { col: color(0x3d6f9e), glass: 0 } : f.line === 110.4 ? { col: IRON, glass: 0 } : f.line === 325.7 || f.line === 332 ? { col: DARK, glass: 0.35, frame: STEEL } : { frame: SILVER, col: SILVER, out: 0.12 }); f.box(b.trim, at - 0.9, at + 0.9, y + 2.7, y + 2.9, 0.8, STEEL); });
}
