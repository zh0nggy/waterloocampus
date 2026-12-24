import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { ccw } from "../a11Plans";
import { complex, COMPLEX_FLOOR, LOBBY_CURVE, PAVILION_FLOOR } from "../a12Plans";
import { DARK, type Wall, WHITE } from "./a04Walls";
import { addSoffit, color } from "./a05Shell";
import type { A11Builder } from "./a11Buildings";
import { addFlatCap, addRoofCoping, type Accum } from "./eastShared";

// The recreation complex and the community pavilion, joined by a bridge over
// the west drive. Both share one frame: u runs along the pool's front, v from
// the pool to the loading docks. Heights are above the paving at the doors.

type Height = number | [number, number];
const BLOCK = color(0xc0b5a1), STONE = color(0xd3c9b6), SKIN = color(0xe9e1d0), EDGE = color(0x454d54), ROOF = color(0xd3d6d4), FLAT = color(0x9ea2a1), METAL = color(0xcdd1d0), SMOKE = color(0x3c4851), EMERALD = color(0x2e6e74), BLUE = color(0x4f8391), CEMENT = color(0xaaa69c), PV = color(0x26313f), RED = color(0xa0523f), GOLD = color(0xa98c4f), FRAME = color(0x59636a), DOOR = color(0x6d757a);
const low = (h: Height) => typeof h === "number" ? h : h[0], high = (h: Height) => typeof h === "number" ? h : h[1];

class Frame {
  constructor(readonly k: A11Builder, readonly floor: number) {}
  get b() { return this.k.b; }
  p([u, v]: Vec2, y: number): [number, number, number] { const [e, n] = complex(u, v); return [e, this.floor + y, -n]; }
  ring(points: Vec2[]): Vec2[] { return points.map(([u, v]) => complex(u, v)); }
  rect(l: number, t: number, r: number, b: number): Vec2[] { return this.ring([[l, b], [r, b], [r, t], [l, t]]); }
  wall(a: Vec2, b: Vec2): Wall { return this.k.face(complex(...a), complex(...b), this.floor).wall; }
  /** A plain wall between two points, seen from its right-hand side. Its foot and head may slope. */
  skin(a: Vec2, b: Vec2, y0: Height, y1: Height, col: THREE.Color, acc: Accum = this.b.panel): void {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    acc.quad(this.p(a, low(y0)), this.p(b, high(y0)), this.p(b, high(y1)), this.p(a, low(y1)), col, len / 4, (low(y1) - low(y0)) / 4);
  }
  block(a: Vec2, b: Vec2, y1: number, col = BLOCK, y0 = -1.6): void { this.skin(a, b, y0, y1, col, this.b.brick); }
  deck(l: number, t: number, r: number, b: number, y: number, col = FLAT): void { addFlatCap(this.b.roof, this.rect(l, t, r, b), this.floor + y, col); }
  /** Glazing between two points with mullions and rails. */
  glass(a: Vec2, b: Vec2, y0: number, y1: number, panes: number, bars: number[] = [], glass = SMOKE, frame = FRAME): void {
    const w = this.wall(a, b), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // The frame runs on round the corners, so no daylight shows between two panels
    this.skin(a, b, y0, y1, frame, this.b.trim);
    w.glaze(0.06, len - 0.06, y0 + 0.05, y1 - 0.05, { panes, bars, glass, frame, rim: 0.05 });
  }
  box(l: number, t: number, r: number, b: number, y0: number, y1: number, col: THREE.Color, cap = col): void {
    this.skin([l, b], [r, b], y0, y1, col); this.skin([r, b], [r, t], y0, y1, col); this.skin([r, t], [l, t], y0, y1, col); this.skin([l, t], [l, b], y0, y1, col);
    this.deck(l, t, r, b, y1, cap);
  }
  under(points: Vec2[], y: number, col: THREE.Color): void { addSoffit(this.b.panel, ccw(this.ring(points)), this.floor + y, col); }
}

/** A roof that curves along v, with its two flanks. `left` and `right` give the height of whatever stands below each flank. */
function curved(f: Frame, l: number, r: number, t: number, b: number, count: number, top: (v: number) => number, left?: (v: number) => number, right?: (v: number) => number): void {
  for (let i = 0; i < count; i++) {
    const v = t + (b - t) * i / count, z = t + (b - t) * (i + 1) / count, y = top(v), h = top(z);
    f.b.roof.quad(f.p([l, z], h), f.p([r, z], h), f.p([r, v], y), f.p([l, v], y), ROOF);
    if (left) { f.skin([l, v], [l, z], [left(v), left(z)], [y - 0.36, h - 0.36], SKIN); f.skin([l, v], [l, z], [y - 0.36, h - 0.36], [y, h], EDGE, f.b.trim); }
    if (right) { f.skin([r, z], [r, v], [right(z), right(v)], [h - 0.36, y - 0.36], SKIN); f.skin([r, z], [r, v], [h - 0.36, y - 0.36], [h, y], EDGE, f.b.trim); }
  }
}

function arena(f: Frame): void {
  const L = 2.36, R = 64.24, N = 54, S = 143.27, eave = 10.14, top = (u: number) => 15.61 - 0.00529 * (u - 33.3) ** 2;
  for (let i = 0; i < 24; i++) {
    const u = L + (R - L) * i / 24, r = L + (R - L) * (i + 1) / 24, a = top(u), c = top(r);
    f.b.roof.quad(f.p([u, S], a), f.p([r, S], c), f.p([r, N], c), f.p([u, N], a), i % 2 ? ROOF : color(0xdcdedb));
    f.skin([u, S], [r, S], eave, [a - 0.3, c - 0.3], SKIN); f.skin([u, S], [r, S], [a - 0.3, c - 0.3], [a, c], EDGE, f.b.trim);
    f.skin([r, N], [u, N], eave, [c - 0.3, a - 0.3], SKIN); f.skin([r, N], [u, N], [c - 0.3, a - 0.3], [c, a], EDGE, f.b.trim);
  }
  f.skin([L, N], [L, S], eave, top(L), EDGE, f.b.trim); f.skin([R, S], [R, N], eave, top(R), EDGE, f.b.trim);
  // Galleries along both sides: block, a band of dark glass and pale stone
  const gallery = (a: Vec2, b: Vec2) => {
    const len = Math.abs(b[1] - a[1]);
    f.block(a, b, 5.13); f.skin(a, b, 5.13, 7.94, SMOKE, f.b.trim); f.glass(a, b, 5.13, 7.94, Math.round(len / 2), [6.5]); f.skin(a, b, 7.94, eave, STONE, f.b.brick);
  };
  gallery([L, 59.6], [L, 121.1]); gallery([R, 121.1], [R, 104.83]);
  f.glass([R, 104.83], [R, 67.09], 5.89, 8.6, 18); f.skin([R, 104.83], [R, 67.09], 8.6, eave, STONE, f.b.brick);
  f.skin([R, 67.09], [R, N], 7.41, eave, STONE, f.b.brick); f.skin([R, N], [55.45, N], 7.4, eave, STONE, f.b.brick); f.skin([8.3, N], [L, N], 8.2, eave, STONE, f.b.brick); f.skin([L, N], [L, 59.6], 8.2, eave, STONE, f.b.brick);
  // The loading side between its two low pods
  for (const l of [9.51, 47]) { const r = l + 9.77; f.block([l, S], [l, 147.16], 8.32); f.block([l, 147.16], [r, 147.16], 8.32); f.block([r, 147.16], [r, S], 8.32); f.deck(l, S, r, 147.16, 8.32); }
  f.block([8.74, S], [9.51, S], 8.32); f.block([56.77, S], [57.32, S], 8.32); f.block([19.28, S], [47, S], 5.16);
  f.glass([19.28, S], [47, S], 5.16, 8.32, 12, [6.7]); f.skin([L, S], [R, S], 8.32, eave, STONE, f.b.brick);
  const dock = f.wall([19.28, S], [47, S]);
  dock.shutter(9.61, 14.69, -0.02, 4.3, color(0xc9ccca), 8, [5]);
  dock.rect(f.b.brick, 16.49, 24.86, -0.2, 4.34, STONE, 0.03);
  for (const t of [16.55, 22.45]) dock.door(t, t + 2.1, 0, 2.38, DOOR, { double: true, out: 0.03 });
  for (const t of [9.1, 15.2]) dock.box(f.b.trim, t - 0.12, t + 0.12, -0.3, 1.1, 0.9, color(0xd8b13a), 0.66);
  // A corner exit under the overhang at each end of the loading side, up a stair
  for (const s of [1, -1]) {
    const x = s > 0 ? R : L, out = s > 0 ? 68.21 : -1.98, rear = s > 0 ? 57.32 : 8.74, go = (a: Vec2, b: Vec2): [Vec2, Vec2] => s > 0 ? [b, a] : [a, b];
    f.block(...go([x, 121.1], [out, 121.1]), 8.32); f.block(...go([out, 121.1], [out, 135.72]), 8.32); f.block(...go([out, 135.72], [x, 135.72]), 8.32);
    f.deck(Math.min(x, out), 121.1, Math.max(x, out), 135.72, 8.32); f.skin(...go([x, 121.1], [x, S]), 8.32, eave, STONE, f.b.brick);
    const [a, b] = go([x, 135.72], [rear, S]), w = f.wall(a, b), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    f.skin(a, b, -1.6, 1.62, CEMENT); f.skin(a, b, 1.62, 8.32, STONE, f.b.brick);
    w.glaze(0.4, len - 0.4, 1.7, 4.95, { panes: 7, bars: [3.95], glass: SMOKE, frame: FRAME }); w.glaze(0.4, len - 0.4, 5.15, 8.2, { panes: 7, bars: [6.7], glass: EMERALD, frame: FRAME });
    w.door(len / 2 - 1.05, len / 2 + 1.05, 1.64, 2.2, FRAME, { double: true, glass: 0.86, out: 0.06 });
    f.under([[x, 135.72], [x, S], [rear, S]], 8.32, METAL);
  }
}

/** The wing east of the arena, a low block with a glass storey set back on its roof. */
function civic(f: Frame): void {
  const { b } = f, L = 64.24, M = 76.22, R = 95.65, N = 67.09, S = 107.68;
  f.block([L, 104.83], [M, 104.83], 5.89); f.block([M, 104.83], [M, S], 5.89); f.block([M, S], [R, S], 5.89); f.block([R, S], [R, N], 5.89);
  const door = f.wall([L, 104.83], [M, 104.83]);
  door.rect(b.panel, 0, 3.9, -0.3, 5.89, STONE, 0.02); door.glaze(3.98, 9.4, 0.05, 5.7, { panes: 4, bars: [2.4, 3.5], glass: SMOKE, frame: FRAME });
  for (const t of [5.3, 8.05]) door.door(t - 0.95, t + 0.95, 0, 2.3, FRAME, { double: true, glass: 0.86, out: 0.07 });
  door.box(b.panel, 0.4, 11.9, 3.55, 3.9, 2.55, METAL);
  const side = f.wall([R, S], [R, N]);
  side.rect(b.brick, 0, 40.59, 4.36, 5.89, STONE, 0.02); side.glaze(5.08, 30.45, 1.94, 4.36, { panes: 16, glass: SMOKE, frame: FRAME });
  f.wall([M, S], [R, S]).glaze(2.5, 16.9, 1.94, 4.36, { panes: 9, glass: SMOKE, frame: FRAME });
  // The end wall towards the entrance is glazed from the lobby round to the corner
  f.skin([R, N], [86.52, N], -1.6, 0.73, CEMENT); f.glass([R, N], [86.52, N], 0.73, 5.89, 6, [2.4, 4.1], BLUE, FRAME);
  f.deck(L, N, M, 104.83, 5.89); f.deck(M, 102.9, R, S, 5.89);
  f.box(M, N, R, 102.9, 5.89, 10.22, EDGE, METAL);
  for (const [a, c] of [[[M, N], [M, 102.9]], [[M, 102.9], [R, 102.9]], [[R, 102.9], [R, N]], [[R, N], [M, N]]] as [Vec2, Vec2][]) {
    f.glass(a, c, 6.16, 9.86, Math.round(Math.hypot(c[0] - a[0], c[1] - a[1]) / 1.9), [8], EMERALD);
    f.wall(a, c).rect(b.trim, 0, Math.hypot(c[0] - a[0], c[1] - a[1]), 9.86, 10.22, METAL, 0.03);
  }
  panels(f, 77.4, 68.4, 94.5, 101.6, 10.22, 4, 9);
  for (const u of [80.26, 89.41]) f.box(u, 104.13, u + 1.28, 105.23, 5.89, 6.61, METAL);
}
/** Solar panels lying in rows on a flat roof. */
function panels(f: Frame, l: number, t: number, r: number, b: number, y: number, across: number, down: number): void {
  const w = (r - l) / across, d = (b - t) / down;
  for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) {
    const u = l + w * i + 0.12, v = t + d * j + 0.2, x = u + w - 0.24, z = v + d - 0.75;
    f.b.trim.quad(f.p([u, z], y + 0.12), f.p([x, z], y + 0.12), f.p([x, v], y + 0.42), f.p([u, v], y + 0.42), PV);
    f.b.trim.quad(f.p([x, v], y), f.p([u, v], y), f.p([u, v], y + 0.42), f.p([x, v], y + 0.42), METAL);
    f.b.trim.tri(f.p([u, v], y), f.p([u, z], y + 0.02), f.p([u, v], y + 0.42), METAL); f.b.trim.tri(f.p([x, z], y + 0.02), f.p([x, v], y), f.p([x, v], y + 0.42), METAL);
  }
}

function pool(f: Frame): void {
  const { b } = f, R = 57.84, top = (v: number) => 14.33 - 0.00734 * (v - 21.7) ** 2, dip = (v: number) => 8.63 + 0.408 * v - 0.0069 * v * v, crown = (v: number) => 18.73 - 0.071 * (54 - v) - 0.00555 * (54 - v) ** 2;
  // North front: a long block wall and two pods under the curved metal volume
  f.block([31.9, 0], [6.7, 0], 8.28); f.skin([31.9, 0], [6.7, 0], 8.28, dip(0), EDGE, b.trim);
  const north = f.wall([31.9, 0], [6.7, 0]);
  north.rect(b.brick, 0, 25.2, 5.1, 5.4, STONE, 0.03); north.rect(b.brick, 0, 25.2, 7.98, 8.28, STONE, 0.03);
  for (const [l, r] of [[31.9, 40.48], [49.16, R]]) {
    f.block([l, -7.73], [l, l < 40 ? 0 : -5.67], 5.08); f.block([r, -7.73], [l, -7.73], 5.08); f.block([r, r < 50 ? -5.67 : 2.42], [r, -7.73], 5.08); f.deck(l, -7.73, r, -5.67, 5.08);
    const w = f.wall([r, -7.73], [l, -7.73]); w.rect(b.brick, 0, r - l, 4.55, 5.08, STONE, 0.02);
  }
  f.skin([49.16, -5.67], [40.48, -5.67], -1.6, 5.08, STONE, b.brick);
  f.wall([49.16, -5.67], [40.48, -5.67]).glaze(0.7, 7.98, 0.9, 4.4, { panes: 5, bars: [2.6], glass: SMOKE, frame: FRAME });
  f.skin([R, -5.67], [31.9, -5.67], 5.08, top(-5.67) - 0.34, SKIN); f.skin([R, -5.67], [31.9, -5.67], top(-5.67) - 0.34, top(-5.67), EDGE, b.trim);
  f.skin([31.9, -5.67], [31.9, 0], 5.08, 8.21, BLOCK, b.brick); f.skin([R, 2.42], [R, -5.67], 5.08, 8.21, BLOCK, b.brick);
  f.block([6.7, 0], [6.7, 2.6], 5.27); f.skin([6.7, 0], [6.7, 13.75], 5.27, 8.16, STONE, b.brick); f.skin([R, 36], [R, 31.8], 7.45, 8.21, STONE, b.brick);
  curved(f, 31.9, R, -5.67, 0, 3, top, () => 8.21, () => 8.21); curved(f, 31.9, R, 0, 13.75, 6, top, v => dip(v) - 0.02, () => 8.21);
  curved(f, 6.7, 31.9, 0, 13.75, 6, dip, () => 8.16); f.skin([31.9, 13.75], [6.7, 13.75], dip(13.75) - 0.02, top(13.75), EDGE, b.trim);
  curved(f, 6.7, R, 13.75, 36, 10, top, () => 5.27, () => 8.21);
  f.skin([6.7, 36], [8.3, 36], 5.2, top(36), SKIN); f.skin([55.45, 36], [R, 36], 7.4, top(36), SKIN);
  // The higher roof between the pool and the arena
  curved(f, 8.3, 55.45, 36, 54, 8, crown, () => 10.2, () => 7.4);
  f.skin([55.45, 36], [8.3, 36], top(36) - 0.1, crown(36), SKIN); f.skin([8.3, 54], [55.45, 54], 11.6, 18.36, SKIN); f.skin([8.3, 54], [55.45, 54], 18.36, 18.73, EDGE, b.trim);

  // Low wing on the west with a round bay
  f.block([6.7, 2.6], [-2.87, 2.6], 5.27); f.block([-2.87, 2.6], [-2.87, 10.4], 5.27); f.block([-2.87, 23.9], [-2.87, 39.78], 5.27); f.block([-2.87, 39.78], [1.11, 39.78], 5.27);
  f.wall([-2.87, 23.9], [-2.87, 39.78]).glaze(1.2, 14.6, 2.2, 4.4, { panes: 8, glass: SMOKE, frame: FRAME }); f.wall([6.7, 2.6], [-2.87, 2.6]).glaze(1.6, 8, 2.2, 4.4, { panes: 4, glass: SMOKE, frame: FRAME });
  f.deck(-2.87, 2.6, 6.7, 36, 5.27); f.deck(-2.87, 36, 1.11, 39.78, 5.27);
  const bay: Vec2[] = [[-2.87, 10.4], [-4.72, 11.97], [-5.64, 13.64], [-6.22, 15.91], [-6.19, 18.27], [-5.55, 20.47], [-4.52, 22.4], [-2.87, 23.9]];
  for (let i = 1; i < bay.length; i++) { const [a, c] = [bay[i - 1], bay[i]]; f.block(a, c, 1.52); f.glass(a, c, 1.52, 5.3, 2, [3.4], BLUE); f.skin(a, c, 5.3, 7.14, STONE, b.brick); f.skin(a, c, 7.14, 7.42, EDGE, b.trim); }
  addFlatCap(b.roof, ccw(f.ring(bay)), f.floor + 7.42, FLAT); f.skin([-2.87, 23.9], [-2.87, 10.4], 5.27, 7.42, STONE, b.brick);

  // East block beside the main entrance
  const E = 70.92; f.block([E, 2.42], [R, 2.42], 8.21); f.block([E, 31.8], [E, 2.42], 8.21); f.deck(R, 2.42, E, 31.8, 8.21);
  const east = f.wall([E, 31.8], [E, 2.42]); east.rect(b.brick, 0, 29.38, 6.47, 7.91, STONE, 0.02); east.rect(b.trim, 0, 29.38, 7.91, 8.21, color(0x7a766d), 0.03); east.glaze(2.92, 17.27, 4.17, 6.47, { panes: 9, glass: SMOKE, frame: FRAME });
  f.wall([E, 2.42], [R, 2.42]).glaze(3, 10, 4.17, 6.47, { panes: 5, glass: SMOKE, frame: FRAME }); f.skin([R, 31.8], [E, 31.8], 7.4, 8.21, STONE, b.brick);

  // West lobby at the end of the bridge
  f.skin([8.3, 36], [1.11, 36], 5.27, 10.24, SKIN); f.block([1.11, 39.78], [1.11, 49.2], 4.63, STONE); f.skin([1.11, 36], [1.11, 39.78], 5.27, 10.24, STONE, b.brick);
  const west = f.wall([1.11, 39.78], [1.11, 47.2]); west.glaze(1.62, 6.6, 0.02, 4.45, { panes: 4, bars: [2.45, 3.17], glass: SMOKE, frame: FRAME });
  for (const t of [2.9, 5.3]) west.door(t - 0.95, t + 0.95, 0, 2.3, FRAME, { double: true, glass: 0.86, out: 0.07 });
  f.glass([1.11, 39.78], [1.11, 47.2], 4.63, 10.24, 4, [6.4, 8.3]); f.skin([1.11, 47.2], [1.11, 51.24], 8.6, 10.24, METAL); f.skin([1.11, 49.2], [1.11, 51.24], -1.6, 4.63, STONE, b.brick);
  f.block([1.11, 51.24], [1.11, 59.6], 10.24, STONE); f.block([1.11, 59.6], [2.36, 59.6], 10.24, STONE); f.wall([1.11, 51.24], [1.11, 59.6]).glaze(1.4, 7, 5.2, 9.2, { panes: 3, bars: [7.2], glass: SMOKE, frame: FRAME });
  f.deck(1.11, 36, 8.3, 54, 10.24); f.deck(1.11, 54, 2.36, 59.6, 10.24); f.box(3, 40, 5.6, 45, 10.24, 11.5, METAL, FLAT);
  f.skin([8.3, 54], [1.11, 54], 8, 10.24, STONE, b.brick);
}

/** The curved glass front with three pairs of doors, a white canopy and flagpoles. */
function entrance(f: Frame): void {
  const { b } = f;
  LOBBY_CURVE.slice(1).forEach((p, i) => {
    const q = LOBBY_CURVE[i], len = Math.hypot(p[0] - q[0], p[1] - q[1]), lobby = i < 7, w = f.wall(p, q);
    f.skin(p, q, -1.6, lobby ? 0.32 : 0.73, CEMENT);
    if (lobby) f.glass(p, q, 0.3, 3.5, Math.max(1, Math.round(len / 1.1)), [2.6]);
    f.glass(p, q, lobby ? 3.5 : 0.73, 7.17, Math.max(1, Math.round(len / 1.35)), lobby ? [4.7, 5.95] : [2.4, 4, 5.6], BLUE, FRAME);
    f.skin(p, q, 7.17, 7.53, EDGE, b.trim);
    if (i === 3 || i === 4 || i === 5) w.door(len / 2 - 0.95, len / 2 + 0.95, 0.31, 2.25, FRAME, { double: true, glass: 0.86, out: 0.08 });
  });
  addFlatCap(b.roof, ccw(f.ring([[57.84, 31.8], [57.84, 36], [55.45, 36], [55.45, 54], [64.24, 54], [64.24, 67.09], ...LOBBY_CURVE.slice(1).reverse()])), f.floor + 7.45, FLAT);
  f.skin([64.24, 67.09], [76.22, 67.09], 5.89, 7.45, BLOCK, b.brick);
  const inner: Vec2[] = [...LOBBY_CURVE.slice(1, 8), [75.36, 51.23]], outer = inner.map(([u, v], i): Vec2 => [u + (i === 7 ? 1.87 : 2.92), v]), under = color(0xc9c9c4);
  for (let i = 1; i < inner.length; i++) {
    b.panel.quad(f.p(inner[i], 3.8), f.p(outer[i], 3.8), f.p(outer[i - 1], 3.8), f.p(inner[i - 1], 3.8), WHITE); b.panel.quad(f.p(inner[i - 1], 3.44), f.p(outer[i - 1], 3.44), f.p(outer[i], 3.44), f.p(inner[i], 3.44), under);
    f.skin(outer[i], outer[i - 1], 3.44, 3.8, WHITE);
  }
  f.skin(outer[0], inner[0], 3.44, 3.8, WHITE); f.skin(inner[7], outer[7], 3.44, 3.8, WHITE);
  // The round stair tower behind the front
  const drum = Array.from({ length: 11 }, (_, i): Vec2 => [57.84 + 4.85 * Math.sin(Math.PI * i / 10), 31 + 4.96 * Math.cos(Math.PI * i / 10)]);
  for (let i = 1; i < drum.length; i++) { f.skin(drum[i - 1], drum[i], 7.4, 9.91, METAL); f.skin(drum[i - 1], drum[i], 9.91, 10.13, EDGE, b.trim); }
  addFlatCap(b.roof, ccw(f.ring(drum)), f.floor + 10.12, color(0x73878b));
}

function pavilion(f: Frame): void {
  const { b } = f, L = -59.28, R = -23.52, N = 23.65, S = 56.26, top = 10.85, tall = 11.87;
  const clad = (a: Vec2, c: Vec2, y0: number, y1: number) => {
    const w = f.wall(a, c), len = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(len / 2.4)), joint = RED.clone().multiplyScalar(0.72);
    f.skin(a, c, y0, y1, RED);
    w.joints(Array.from({ length: n - 1 }, (_, i) => len * (i + 1) / n), [1.2, 2.55, 3.9, 5.25, 6.6, 7.95, 9.3].filter(y => y > y0 && y < y1), 0, len, Math.max(y0, -0.3), y1, joint);
  };
  // North and east are clad in terracotta
  clad([R, N], [L, N], -1.6, top); clad([R, 58.38], [R, 51.24], -1.6, tall); clad([R, 51.24], [R, 47.2], -1.6, 4.63); clad([R, 51.24], [R, 47.2], 8.67, top); clad([R, 47.2], [R, N], -1.6, top);
  const north = f.wall([R, N], [L, N]), east = f.wall([R, 47.2], [R, N]);
  for (const t of [3.2, 10.4, 17.6, 24.8]) north.glaze(t, t + 4.6, 5.3, 6.55, { panes: 3, glass: SMOKE, frame: FRAME });
  north.door(31.4, 33.3, 0, 2.2, DOOR, { double: true }); for (const t of [2.5, 9.7, 16.9]) east.glaze(t, t + 4.4, 5.3, 6.55, { panes: 3, glass: SMOKE, frame: FRAME });
  // West: glass over a low base, pale panels above, and a low service bay
  for (const [t, s] of [[N, 42.6], [46.85, S]]) {
    f.skin([L, t], [L, s], -1.6, top, STONE); f.wall([L, t], [L, s]).glaze(0.4, s - t - 0.4, 1.36, 3.24, { panes: Math.round((s - t) / 1.7), glass: SMOKE, frame: FRAME });
    f.wall([L, t], [L, s]).joints([(s - t) / 3, (s - t) * 2 / 3], [3.6, 7.2], 0, s - t, 3.4, top, color(0xa9a597));
  }
  f.skin([L, 42.6], [L, 46.85], 4.12, top, STONE);
  f.skin([L, 42.6], [-63.56, 42.6], -1.6, 4.12, METAL); f.skin([-63.56, 42.6], [-63.56, 46.85], -1.6, 4.12, METAL); f.skin([-63.56, 46.85], [L, 46.85], -1.6, 4.12, METAL); f.deck(-63.56, 42.6, L, 46.85, 4.12);
  f.wall([-63.56, 42.6], [-63.56, 46.85]).door(1.1, 3.1, 0, 2.25, DOOR, { double: true });
  f.deck(L, N, R, S, top); addRoofCoping(b.trim, f.rect(L, N, R, S), f.floor + top, 0.22, 0.3, METAL);
  // South front: the entrance under its deep canopy, a tall gold bay and a folded glass corner
  f.skin([L, S], [-42.1, S], -1.6, top, STONE);
  const s = f.wall([L, S], [-42.1, S]);
  s.glaze(0.3, 9.2, 0.63, 3.08, { panes: 6, glass: SMOKE, frame: FRAME }); s.glaze(9.45, 14.6, 0.03, 3.08, { panes: 4, bars: [2.4], glass: SMOKE, frame: FRAME }); s.glaze(14.85, 17, 0.63, 3.08, { panes: 2, glass: SMOKE, frame: FRAME });
  for (const t of [10.8, 13.25]) s.door(t - 0.95, t + 0.95, 0, 2.3, FRAME, { double: true, glass: 0.86, out: 0.07 });
  s.glaze(5.9, 17, 6.36, 9.5, { panes: 7, bars: [7.9], glass: SMOKE, frame: FRAME });
  f.skin([-42.1, S], [-42.1, 59.63], -1.6, tall, SMOKE); f.skin([-42.1, 59.63], [-36.18, 59.63], -1.6, 0.54, CEMENT); f.glass([-42.1, 59.63], [-36.18, 59.63], 0.54, tall, 4, [3.2, 5.9, 8.6], GOLD, color(0x7b683f));
  f.skin([-36.18, 59.63], [-36.18, 58.38], -1.6, 3.86, GOLD); f.skin([-36.18, 58.38], [R, 58.38], -1.6, 0.71, CEMENT); f.glass([-36.18, 58.38], [R, 58.38], 0.71, 3.86, 8);
  const fold: Vec2[] = [[3.86, 0], [6.54, 0.34], [9.64, 0.57], [tall, 0]], corner = f.wall([-36.18, 59.38], [R, 59.38]);
  f.under([[-36.18, 58.38], [R, 58.38], [R, 59.38], [-36.18, 59.38]], 3.86, EDGE);
  corner.rect(b.panel, 0, 12.66, 3.86, tall, METAL, 0); corner.glaze(1, 11.9, 6.54, 9.64, { panes: 6, bars: [8.1], glass: SMOKE, frame: FRAME });
  for (let i = 1; i < fold.length; i++) corner.rect(b.trim, 0, 0.14 + fold[i][1], fold[i - 1][0], fold[i][0], color(0x8a7340), 0.03);
  clad([R, 59.38], [R, 58.38], 3.86, tall); f.skin([-36.18, 59.63], [-36.18, 59.38], 3.86, tall, GOLD);
  f.deck(-42.1, S, -36.18, 59.63, tall); f.deck(-36.18, S, R, 59.38, tall); f.skin([R, S], [-42.1, S], top, tall, METAL);
  // Canopy on three posts
  const [cl, cr, front] = [-54.51, -42.6, 63.26];
  f.skin([cl, front], [cr, front], 4.26, 5.04, METAL); f.skin([cl, S], [cl, front], 4.26, 5.04, METAL); f.skin([cr, front], [cr, S], 4.26, 5.04, METAL); f.deck(cl, S, cr, front, 5.04); f.under([[cl, S], [cr, S], [cr, front], [cl, front]], 4.26, color(0xa07850));
  for (const u of [-53.37, -48.28, -43.04]) f.box(u - 0.21, 61.93, u + 0.21, 62.35, -0.5, 4.26, METAL);
  // Plant and solar panels on the roof
  f.box(-53.83, 34.2, -29.12, 45.7, top, 14.72, METAL, FLAT); f.wall([-53.83, 45.7], [-29.12, 45.7]).louver(6.5, 17.6, 13.1, 14.1);
  for (const u of [-34.95, -31.34]) f.box(u, 36.26, u + 1.85, 37.97, 14.72, 15.47, color(0x8e9494));
  panels(f, -53.65, 47.66, -30.2, 52.64, top, 6, 2); panels(f, -28.77, 31.46, -24.55, 52.64, top, 1, 8);
}

/** The enclosed bridge between the two buildings, with a slim window in each bay. */
function bridge(f: Frame): void {
  const { b } = f, L = -23.52, R = 1.11, N = 47.2, S = 51.24;
  for (const [a, c] of [[[L, S], [R, S]], [[R, N], [L, N]]] as [Vec2, Vec2][]) {
    const w = f.wall(a, c), len = R - L, bay = len / 7;
    f.skin(a, c, 4.63, 8.53, METAL); f.skin(a, c, 8.53, 8.67, EDGE, b.trim);
    for (let i = 0; i < 7; i++) w.glaze(bay * (i + 0.5) - 0.34, bay * (i + 0.5) + 0.34, 5.25, 8.14, { bars: [6.7], glass: SMOKE, frame: FRAME });
    w.joints(Array.from({ length: 6 }, (_, i) => bay * (i + 1)), [], 0, len, 4.63, 8.53, color(0xa2a8a8));
  }
  f.deck(L, N, R, S, 8.67); f.under([[L, N], [R, N], [R, S], [L, S]], 4.63, METAL);
}

export function buildComplex(k: A11Builder): void {
  const f = new Frame(k, COMPLEX_FLOOR), g = new Frame(k, PAVILION_FLOOR);
  arena(f); civic(f); pool(f); entrance(f); bridge(f); pavilion(g);
}
