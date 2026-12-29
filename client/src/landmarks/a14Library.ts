import type * as THREE from "three";
import { LIBRARY, type Box } from "../a14Plans";
import { a14Flights } from "../a14Site";
import { STEEL } from "./a04Walls";
import { addRail } from "./a05Homes";
import { color, type Side } from "./a05Shell";
import { type Block, IRON, ROOF, SKY } from "./a14Kit";

// Dana Porter Library: a square tower on a flared floor over arches, standing on
// a railed terrace. Heights are above the plaza at the foot of its steps.

const CREAM = color(0xddd5c5), RIBBED = color(0xd2c9b8), BASE = color(0xc4baa8), BLOCKS = color(0x9c9284), PAVED = color(0xae967d), ORANGE = color(0xb8573a), BROWN = color(0x5a4438), CAP = color(0x2c2a29), SLIT = color(0x7b98a4), NIGHT = color(0x23272c);
const SIDES: Side[] = ["N", "E", "S", "W"];
const line = (side: Side, [a, b, c, d]: Box) => side === "N" ? b : side === "S" ? d : side === "W" ? a : c;
const range = (side: Side, [a, b, c, d]: Box): [number, number] => side === "N" || side === "S" ? [a, c] : [b, d];

export function buildLibrary(m: Block): void {
  const { b } = m, L = LIBRARY, spread = ([a, c]: [number, number], n: number, inset: number) => Array.from({ length: n }, (_, i) => a + inset + (c - a - inset * 2) * i / (n - 1));
  // Grey stone blocks under a pale band, and the paved terrace with long low benches along the glass
  m.box(b.brick, L.base, -6, L.terrace - 0.34, BLOCKS, { roof: null }); m.box(b.panel, L.base, L.terrace - 0.34, L.terrace, CREAM, { roof: PAVED, coping: CREAM, rise: 0.06 });
  for (const [x0, z0, x1, z1] of [[49.2, 211.5, 55.5, 212], [68.7, 211.5, 75, 212], [79.8, 211.5, 82.9, 212], [84.1, 172.5, 84.6, 178.8], [84.1, 198.4, 84.6, 204.7]] as Box[]) { m.block(b.trim, [x0, z0, x1, z1], L.terrace + 0.4, L.terrace + 0.5, ORANGE); const long = x1 - x0 > z1 - z0; for (const t of [0.12, 0.5, 0.88]) { const x = long ? x0 + (x1 - x0) * t : (x0 + x1) / 2, z = long ? (z0 + z1) / 2 : z0 + (z1 - z0) * t; m.block(b.trim, [x - 0.18, z - 0.18, x + 0.18, z + 0.18], L.terrace, L.terrace + 0.4, CREAM); } }
  for (const side of SIDES) {
    const f = m.face(side, line(side, L.base)), span = range(side, L.base);
    // Narrow lights along the terrace wall, wherever the ground leaves them clear
    if (side === "S" || side === "E") for (const c of spread(span, 16, 1.6)) { const low = f.base(c, 0.2) + 0.02; if (low + 0.32 < L.terrace - 0.4) f.rect(b.glass, c - 0.26, c + 0.26, low, low + 0.3, NIGHT, 0.03); }
    else if (side === "N") for (const c of spread(span, 24, 1.4)) { const low = Math.max(-2.2, f.base(c) + 0.25); if (low < -1) f.rect(b.glass, c - 0.24, c + 0.24, low, 0.15, NIGHT, 0.03); }
    else {
      for (const c of [168.2, 169.6, 171, 172.4, 194, 196, 198.3, 200.5, 202.6, 204.4]) { const low = Math.max(-2, f.base(c) + 0.25); if (low < -1) f.rect(b.glass, c - 0.18, c + 0.18, low, 0, NIGHT, 0.03); }
      const at = f.base(177); f.box(b.panel, 174.2, 180.6, at - 0.3, at + 3.1, 0.12, BROWN); f.shutter(175, 178.8, at, at + 2.5, color(0x8d8a83)); f.door(180, at, 0.9, { col: CREAM, glass: 0.4, out: 0.14 });
      const y = f.base(188); f.glaze(185.2, 190.6, y + 0.02, y + 2.7, { panes: 6, bars: [y + 2.1], frame: BROWN, glass: NIGHT }); f.box(b.trim, 184.8, 191, y + 2.8, y + 3, 1.3, BROWN); f.door(187.9, y, 1.9, { frame: BROWN, out: 0.1 });
    }
    arches(m, side);
    // Upper reading floor: slit windows between ribs under a deep fascia
    const u = m.face(side, line(side, L.floor3)), top = range(side, L.floor3), n = 34, step = (top[1] - top[0]) / n;
    for (let i = 0; i < n; i++) u.rect(b.glass, top[0] + step * (i + 0.5) - 0.3, top[0] + step * (i + 0.5) + 0.3, 5.75, 8.55, SLIT, 0.03);
    u.fins(top[0], top[1], n, 5.6, 8.7, RIBBED, 0.16, 0.12);
    u.box(b.trim, top[0] - 0.25, top[1] + 0.25, 8.7, 9.42, 0.25, BROWN);
    // Glazed neck and the tower with six rows of slits
    const k = m.face(side, line(side, L.neck)), kr = range(side, L.neck); k.glaze(kr[0] + 0.2, kr[1] - 0.2, 10.2, 12.2, { panes: 16, frame: BROWN, glass: SKY });
    const t = m.face(side, line(side, L.tower)), tr = range(side, L.tower);
    for (const y of [13.6, 17.17, 20.74, 24.3, 27.87, 31.44]) { for (const c of spread(tr, 24, 0.75)) t.rect(b.glass, c - 0.24, c + 0.24, y, y + 1.8, SLIT, 0.03); t.rect(b.trim, tr[0], tr[1], y - 0.72, y - 0.66, color(0xa79f90), 0.03); }
    for (const c of spread(tr, 25, 0.06)) t.box(b.panel, c - 0.05, c + 0.05, 12.75, 34.75, 0.07, RIBBED);
  }
  m.box(b.glass, L.wall, L.terrace, 5.3, SKY, { roof: null });
  m.box(b.panel, L.floor3, 5.5, 8.75, CREAM, { roof: null });
  // Low hipped roof up to the neck
  { const [a, t, c, d] = [L.floor3[0] - 0.25, L.floor3[1] - 0.25, L.floor3[2] + 0.25, L.floor3[3] + 0.25], [e, u, g, h] = L.neck, lo = [[a, d], [c, d], [c, t], [a, t]], hi = [[e, h], [g, h], [g, u], [e, u]]; lo.forEach(([x, z], i) => { const j = (i + 1) % 4; b.roof.quad(m.p(x, 9.42, z), m.p(lo[j][0], 9.42, lo[j][1]), m.p(hi[j][0], 10.1, hi[j][1]), m.p(hi[i][0], 10.1, hi[i][1]), CAP); }); }
  m.box(b.panel, L.neck, 9.9, 12.8, BROWN, { roof: null }); m.box(b.panel, L.tower, 12.7, 34.8, CREAM, { roof: ROOF, coping: CREAM, rise: 0.35, under: BASE });
  // Cross-shaped plant room and the mast on four stays
  const grey = color(0xa39c8d);
  m.box(b.panel, [50.4, 184.8, 73.8, 194.8], 34.7, 38.2, grey, { coping: BROWN, rise: 0.15 }); m.box(b.panel, [57.2, 178, 67, 201.6], 34.7, 38.5, grey, { coping: BROWN, rise: 0.15 });
  for (const [f, a, c] of [[m.face("N", 178), 57.6, 66.6], [m.face("S", 201.6), 59.6, 64.8], [m.face("W", 57.2), 178.2, 183], [m.face("E", 67), 178.2, 183]] as const) f.rect(b.panel, a, c, 34.9, 38.4, CAP, 0.03);
  m.face("E", 73.8).louver(185.6, 194, 35.6, 37.9); m.face("W", 50.4).louver(185.6, 194, 35.6, 37.9); m.units(34.8, [[50.6, 180, 2.2, 1.6, 0.8], [73.6, 180, 2.2, 1.6, 0.8]], CAP);
  m.post(62.1, 189.8, 38.4, 39, 1.1, IRON, 12); m.post(62.1, 189.8, 39, 42.6, 0.3, STEEL, 8); m.post(62.1, 189.8, 42.6, 46.2, 0.1, STEEL, 6);
  for (const [x, z] of [[-3.2, -3.2], [3.2, -3.2], [3.2, 3.2], [-3.2, 3.2]]) stay(m, [62.1 + x, 38.5, 189.8 + z], [62.1, 42.4, 189.8], IRON);
  // Rail round the terrace, open at the two flights of steps and the ramp
  const y = m.floor + L.terrace + 0.06, rail = (p: [number, number], q: [number, number]) => addRail(b, m.at(...p), m.at(...q), y, y, 1.05, STEEL, 1.5), [w, n, e, s] = [L.base[0] + 0.3, L.base[1] + 0.3, L.base[2] - 0.3, L.base[3] - 0.3], [, , ...rest] = a14Flights.slice(-4), [south, east] = rest;
  rail([w, n], [e, n]); rail([w, n], [w, s]); rail([w, s], [south.x - south.width / 2, s]); rail([68.5, s], [e, s]); rail([e, n], [e, east.z - east.width / 2]); rail([e, east.z + east.width / 2], [e, s]);
  // Glazed doors under the middle arches
  m.face("S", L.wall[3]).door(62.3, L.terrace + 0.02, 3.4, { frame: BROWN, out: 0.12 }); m.face("E", L.wall[2]).door(189.8, L.terrace + 0.02, 3.4, { frame: BROWN, out: 0.12 });
}

/** A thin straight member between two points. */
function stay(m: Block, a: [number, number, number], c: [number, number, number], col: THREE.Color): void {
  // One straight bar with four sides, square across its slope
  const d = a.map((v, i) => c[i] - v), flat = Math.hypot(d[0], d[2]), long = Math.hypot(...d), u = [-d[2] / flat, 0, d[0] / flat], w = [-d[0] * d[1] / flat / long, flat / long, -d[2] * d[1] / flat / long], R = 0.06;
  const at = (end: number[], s: number, t: number) => m.p(end[0] + (u[0] * s + w[0] * t) * R, end[1] + (u[1] * s + w[1] * t) * R, end[2] + (u[2] * s + w[2] * t) * R), rim = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  rim.forEach(([s, t], i) => { const [q, r] = rim[(i + 1) % 4]; m.b.trim.quad(at(a, s, t), at(c, s, t), at(c, q, r), at(a, q, r), col); });
}

/** Five arches whose piers flare out to carry the floor above. */
function arches(m: Block, side: Side): void {
  const { b } = m, L = LIBRARY, f = m.face(side, line(side, L.wall)), g = m.face(side, line(side, L.floor3)), [a, c] = range(side, L.wall), [p, q] = range(side, L.floor3), deep = Math.abs(line(side, L.floor3) - line(side, L.wall)), top = 5.55, foot = L.terrace, n = 60, rows = [0, 0.3, 0.38, 0.5, 0.7, 1];
  const height = (u: number) => { const t = ((u * 5) % 1) * 2 - 1, s = Math.abs(t) / 0.85; return s >= 1 ? foot : foot + (4.05) * Math.sqrt(1 - s * s); };
  const at = (u: number, s: number, h: number): [number, number, number] => { const near = a + (c - a) * u, far = p + (q - p) * u; return f.p(near + (far - near) * s, h + (top - h) * (1 - (1 - Math.max(0, (s - 0.3) / 0.7)) ** 2.4), deep * s); };
  const flip = side === "N" || side === "E";
  for (let i = 0; i < n; i++) { const u0 = i / n + 1e-6, u1 = (i + 1) / n - 1e-6, h0 = height(u0), h1 = height(u1);
    for (let k = 1; k < rows.length; k++) { const [s0, s1] = [rows[k - 1], rows[k]], [A, B, C, D] = [at(u0, s0, h0), at(u1, s0, h1), at(u1, s1, h1), at(u0, s1, h0)]; if (flip) b.panel.quad(B, A, D, C, RIBBED); else b.panel.quad(A, B, C, D, RIBBED); } }
  void g; for (let i = 0; i <= 25; i++) { const x = a + (c - a) * i / 25; f.rect(b.trim, x - 0.035, x + 0.035, foot, 5.2, BROWN, 0.03); } f.rect(b.trim, a, c, foot + 2.5, foot + 2.58, BROWN, 0.03);
}
