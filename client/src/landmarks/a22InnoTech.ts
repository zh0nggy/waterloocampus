import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { FAN_R, FAN_TOP, FANS, INNO, INNO_X, INNO_Z, INNOTECH } from "../a22Plans";
import { DARK } from "./a04Walls";
import { color } from "./a05Shell";
import type { Box, Face } from "./a14Kit";
import { band, entrance, METAL, PLINTH, TIMBER, type Valley } from "./a22Kit";
import { type Accum } from "./eastShared";

// innoTECH Building (A22): two silver storeys that stand out over a dark glazed
// ground floor, with fins along both ends, sunshades along the south and three
// round screens on the roof.

const /** The satellite picture shows a white roof. */ WHITE = color(0xd3d1ca), SILVER = color(0xbcc3c3), SHELL = color(0xcfcec5), GLAZE = color(0xa1b0b1), IRON = color(0x343b40), NIGHT = color(0x232f3c), TEAL = color(0x2c4a55), BASE = -5;
const { core, front, upper, ends, head, roof, top, canopy, canopyFrom, canopyTop } = INNO, X = INNO_X, Z = INNO_Z;
/** The upper storeys with their stepped corners. */
const SHAPE: Vec2[] = [[upper[0], upper[1]], [upper[2], upper[1]], [upper[2], ends[1]], [ends[2], ends[1]], [ends[2], ends[3]], [upper[2], ends[3]], [upper[2], upper[3]], [upper[0], upper[3]], [upper[0], ends[3]], [ends[0], ends[3]], [ends[0], ends[1]], [upper[0], ends[1]]];
const FOOT: Vec2[] = [[core[0], core[1]], [core[2], core[1]], [core[2], core[3]], [front[2], core[3]], [front[2], front[3]], [front[0], front[3]], [front[0], core[3]], [core[0], core[3]]];

/** Dark glass over a concrete sill, down to the ground however low it lies. */
function storefront(f: Face, a: number, b: number, sill: number, step = 1.6): void {
  const n = Math.max(1, Math.round((b - a) / 6.3));
  f.rect(f.m.b.trim, a, b, sill, sill + 0.1, SILVER, 0.05);
  f.glaze(a + 0.05, b - 0.05, sill + 0.12, head - 0.12, { panes: Math.max(1, Math.round((b - a) / step)), frame: DARK, glass: NIGHT, rim: 0.03 });
  for (let i = 0; i <= n; i++) { const at = a + (b - a) * i / n; f.rect(f.m.b.trim, Math.max(a, at - 0.05), Math.min(b, at + 0.05), sill, head - 0.05, SILVER, 0.12); }
}
/** Fins, two bands of glass and a recessed stair in one end. `way` runs along the wall like the numbers of the plan. */
function gable(m: Valley, east: boolean): void {
  const { b } = m, f = m.face(east ? "E" : "W", east ? ends[2] : ends[0]), way = east ? -1 : 1, at = (v: number) => Z + v * way, low = head + 0.32, high = top - 0.32;
  const span = (v0: number, v1: number): [number, number] => { const [p, q] = [at(v0), at(v1)]; return p < q ? [p, q] : [q, p]; };
  const strip = (acc: Accum, v0: number, v1: number, y0: number, y1: number, col: THREE.Color, out: number) => f.rect(acc, ...span(v0, v1), y0, y1, col, out);
  strip(b.panel, -19.5, 19.5, low, high, GLAZE, 0.02);
  for (const [v0, v1, n] of [[-19.03, -6.44, 16], [-3.64, 19.03, 30]]) {
    for (const [y0, y1] of [[6, 8.69], [10.4, 13.09]]) f.glaze(...span(v0, v1), y0, y1, { panes: Math.round(n / 2), frame: METAL, glass: NIGHT, rim: 0 });
    for (let i = 0; i <= n; i++) f.box(b.trim, ...span(v0 + (v1 - v0) * i / n - 0.04, v0 + (v1 - v0) * i / n + 0.04), low, high, 0.54, SILVER);
  }
  f.glaze(...span(-6.16, -3.92), low, high, { panes: 2, bars: [6.6, 9, 11.4], frame: SILVER, glass: TEAL, rim: 0 });
  for (const [v0, v1] of [[-19.53, -19.07], [-6.4, -6.16], [-3.92, -3.68], [19.07, 19.53]]) f.box(b.panel, ...span(v0, v1), low, high, 0.54, SILVER);
  for (const [y0, y1] of [[head, low], [high, top]]) f.box(b.panel, ...span(-19.53, 19.53), y0, y1, 0.54, SILVER);
}

export function buildInnoTech(m: Valley): void {
  const { b } = m;
  m.solid(b.panel, FOOT, BASE, head, PLINTH, { roof: null });
  m.solid(b.panel, SHAPE, head, top - 0.02, SILVER, { roof: null, under: METAL });
  m.solid(b.roof, SHAPE.map(([x, z]): Vec2 => [x + Math.sign(X - x) * 0.03, z + Math.sign(Z - z) * 0.03]), top - 0.4, top - 0.3, WHITE, { roof: WHITE, coping: SILVER, rise: 0.28 });
  // Ground floor
  const north = m.face("N", core[1]), south = m.face("S", core[3]), bay = m.face("S", front[3]), west = m.face("W", core[0]), east = m.face("E", core[2]);
  for (const s of [-1, 1]) {
    const run = (a: number, c: number): [number, number] => { const [p, q] = [X + a * s, X + c * s]; return p < q ? [p, q] : [q, p]; };
    storefront(north, ...run(9.1, 37.35), 0.16); north.rect(b.panel, ...run(3.68, 9.1), -0.4, head - 0.02, TIMBER, 0.03); storefront(north, ...run(1.75, 3.68), 0.02);
    storefront(south, ...run(29.6, 37.35), s < 0 ? 0.45 : 1.12);
  }
  storefront(bay, front[0], front[2], 0.91); storefront(m.face("W", front[0]), core[3], front[3], 0.72); storefront(m.face("E", front[2]), core[3], front[3], 0.72);
  for (const [f, way, sill] of [[west, 1, 0.23], [east, -1, 1.12]] as const) for (const [v0, v1, low] of [[-18.25, -6.15, sill], [-6.15, -3.84, f === east ? 1.12 : 2.75], [-3.84, 18.3, sill]]) { const [p, q] = [Z + v0 * way, Z + v1 * way]; storefront(f, Math.min(p, q), Math.max(p, q), low); }
  m.each(INNOTECH, (f, at, y, door) => entrance(f, at, y, door, { h: 2.45, over: door.width > 3 ? head - 0.1 : 0, frame: door.width > 3 ? SILVER : DARK, glass: NIGHT }));
  north.glaze(X - 1.62, X + 1.62, 2.7, head - 0.12, { panes: 2, frame: SILVER, glass: NIGHT, rim: 0.05 });
  // Canopy over the entrance, on two square posts
  m.box(b.panel, canopy, canopyFrom, canopyTop, METAL, { roof: METAL, under: METAL });
  for (const s of [-1, 1]) { const x = X + s * 8.14, z = canopy[1] + 0.66; m.box(b.trim, [x - 0.24, z - 0.24, x + 0.24, z + 0.24], BASE, canopyFrom + 0.02, IRON); m.solids.push([x - 0.26, z - 0.26, x + 0.26, z + 0.26, canopyFrom]); }

  // Upper storeys: cream panels in the north and pale glass in the south, each with two bands of windows
  const back = m.face("N", upper[1]), sun = m.face("S", upper[3]);
  for (const [f, col, rows, glass] of [[back, SHELL, [[6.3, 7.79], [10.8, 12.29]], NIGHT], [sun, GLAZE, [[6.03, 8.54], [10.43, 12.99]], TEAL]] as [Face, THREE.Color, [number, number][], THREE.Color][]) {
    f.rect(b.panel, upper[0] + 0.05, upper[2] - 0.05, head + 0.2, top - 0.25, col, 0.02);
    for (const [y0, y1] of rows) band(f, upper[0] + 0.1, upper[2] - 0.1, y0, y1, 1.6, { glass, frame: METAL, rim: 0.04 });
    for (let i = 1; i < 24; i++) { const at = upper[0] + (upper[2] - upper[0]) * i / 24; f.rect(b.trim, at - 0.02, at + 0.02, head + 0.2, top - 0.25, METAL, 0.12); }
  }
  gable(m, false); gable(m, true);
  // Sunshades: slats on brackets, with a stay to every second one
  for (const h of [8.62, 13.03]) {
    for (let i = 0; i < 5; i++) sun.box(b.trim, upper[0], upper[2], h - 0.04, h, 0.34 + i * 0.3, SILVER, 0.16 + i * 0.3);
    for (let i = 0; i <= 24; i++) { const at = X + (38.31) * (i / 12 - 1); sun.box(b.trim, at - 0.048, at + 0.048, h - 0.134, h - 0.034, 1.65, SILVER); if (i % 2 === 0) m.tube([[at, h, upper[3] + 1.58], [at, h + 1.62, upper[3] + 0.02]], 0.03, SILVER, 4); }
  }
  roofScreens(m);
}
function roofScreens(m: Valley): void {
  const { b } = m, n = 28;
  for (const u of FANS) {
    const p = (i: number, r: number, y: number) => m.p(X + u + r * Math.cos(i * 2 * Math.PI / n), y, Z + r * Math.sin(i * 2 * Math.PI / n)), low = top - 0.45;
    for (let i = 0; i < n; i++) {
      b.panel.quad(p(i + 1, FAN_R, low), p(i, FAN_R, low), p(i, FAN_R, FAN_TOP), p(i + 1, FAN_R, FAN_TOP), METAL); b.panel.quad(p(i, FAN_R - 0.17, low), p(i + 1, FAN_R - 0.17, low), p(i + 1, FAN_R - 0.17, FAN_TOP), p(i, FAN_R - 0.17, FAN_TOP), METAL);
      b.trim.quad(p(i, FAN_R, FAN_TOP), p(i, FAN_R - 0.17, FAN_TOP), p(i + 1, FAN_R - 0.17, FAN_TOP), p(i + 1, FAN_R, FAN_TOP), SILVER);
    }
    const unit = (a: number, c: number, d: number, e: number, y: number) => { const box: Box = [X + u + a, Z + c, X + u + d, Z + e]; m.plant(box, roof, y, SILVER); };
    if (u) { unit(-5.3, 0.69, 5.47, 3.13, 15.88); unit(-5.3, -2.92, 4.06, -0.92, 15.95); unit(-5.29, -0.93, -3.06, 0.7, 15.23); }
    else { unit(-1.62, -6.61, 1.31, 6.81, 16.62); unit(-7.48, -2.92, -4.67, -0.26, 16); unit(3.44, -2.92, 6.25, -0.26, 16); }
  }
}
