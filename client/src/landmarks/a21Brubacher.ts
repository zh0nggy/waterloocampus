import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { BRUBACHER, CELLAR, FARM_SHED, HOUSE, HOUSE_EAVE, HOUSE_FLOOR, HOUSE_RIDGE, LOT_SHED, OLD_SHED, OLD_SHED_EAVE, OLD_SHED_FLOOR, SHED, SHED_EAVE, SHED_RIDGE } from "../a21Plans";
import { GALLERY_OUT, PORCH, SIDE_STAIR } from "../a21Site";
import type { Obstacle } from "../collision";
import { color } from "./a05Shell";
import type { Face } from "./a14Kit";
import type { Court } from "./a21Kit";
import { addFlatCap } from "./eastShared";

// Brubacher House, a farmhouse of fieldstone from 1850, with its porch to the north, the gallery over the cellar door to the
// south and a shed beside the garden. A small shed stands in its car park.

const STONE = color(0x857a68), SHINGLE = color(0x5f5a52), TRIM = color(0xe6e2d6), SHUTTER = color(0xd6d3c8), RED = color(0x7c2f27), BRICK = color(0x8a3d30), SLATE = color(0x6d7478), WOOD = color(0x6b5138), BOARD = color(0x6a4a36), METAL = color(0x9a9d9b), PANE = color(0x5d7382), SAGE = color(0x5d7448), SOIL = color(0x57412f);

export function buildBrubacher(m: Court): Obstacle[] {
  const { b } = m, out: Obstacle[] = [], [x0, z0, x1, z1] = HOUSE, F = HOUSE_FLOOR, N = m.face("N", z0), S = m.face("S", z1), E = m.face("E", x1), W = m.face("W", x0);
  const block = (a: number, c: number, d: number, e: number, top: number, from?: number) => out.push({ footprint: ([[a, c], [d, c], [d, e], [a, e]] as Vec2[]).map(p => m.at(...p)), maxY: m.floor + top, ...(from === undefined ? {} : { minY: m.floor + from }) });
  m.box(b.brick, HOUSE, -3, HOUSE_EAVE, STONE, { roof: null });
  m.roof(HOUSE, HOUSE_EAVE, HOUSE_RIDGE, SHINGLE, { over: 0.78, gable: true, wall: STONE, fascia: TRIM });
  // Sash windows of sixteen panes, with shutters on three sides
  const sash = (f: Face, at: number, y0: number, y1: number, wide = 0.8, shutters = true) => {
    if (shutters) for (const s of [-1, 1]) f.box(b.trim, at + s * (wide / 2 + 0.27) - 0.19, at + s * (wide / 2 + 0.27) + 0.19, y0 - 0.02, y1 + 0.02, 0.07, SHUTTER);
    f.glaze(at - wide / 2, at + wide / 2, y0, y1, { panes: wide > 0.6 ? 4 : 3, bars: [1, 2, 3].map(i => y0 + (y1 - y0) * i / 4), frame: TRIM, glass: PANE, rim: 0.07 }); f.box(b.trim, at - wide / 2 - 0.1, at + wide / 2 + 0.1, y0 - 0.16, y0 - 0.07, 0.12, TRIM);
  };
  for (const u of [3.1, 0.24, -3.46]) { sash(N, u, 1.32, 2.83); sash(N, u, 3.8, 5.3); }
  for (const v of [2.86, -2.79]) { sash(E, v, 1.35, 2.83); sash(E, v, 3.8, 5.3); sash(W, v, 1.32, 2.8); sash(W, v, 3.8, 5.3); }
  sash(E, -1.78, 6.22, 7.05, 0.55, false); for (const v of [-1.75, 1.75]) sash(W, v, 6.22, 7.05, 0.55, false); sash(W, 0.82, 1.43, 2.68, 0.68, false);
  for (const u of [-4.25, -0.14, 2.89]) { sash(S, u, 1.23, 2.69, 0.76, false); sash(S, u, 4.12, 5.25, 0.76, false); }
  for (const u of [-3.42, -0.33, 3.73]) sash(S, u, -1.18, 0.07, 0.76, false);
  m.each(BRUBACHER, (f, at, y, door) => { f.door(at, y, door.width, { col: RED, frame: TRIM, glass: y > 0 ? 0.42 : 0, h: 2.05 }); });
  // Chimneys at both ends of the ridge and the bell between them
  for (const u of [-5.13, 5.13]) { m.box(b.brick, [u - 0.34, -0.22, u + 0.34, 0.22], 8.1, 9.6, BRICK, { roof: null }); m.box(b.brick, [u - 0.42, -0.3, u + 0.42, 0.3], 9.6, 9.82, BRICK, { roof: SHINGLE, under: BRICK }); }
  m.box(b.trim, [-0.52, -0.52, 0.52, 0.52], 8.3, 8.97, TRIM, { roof: TRIM }); for (const u of [-0.42, 0.42]) for (const v of [-0.42, 0.42]) m.tube([[u, 8.95, v], [u, 9.82, v]], 0.045, TRIM, 6);
  m.hip([-0.5, -0.5, 0.5, 0.5], 9.82, 10.16, SHINGLE, 0.2, TRIM); m.tube([[0, 9.82, 0], [0, 9.62, 0]], 0.03, WOOD, 5); m.tube([[0, 9.64, 0], [0, 9.3, 0]], 0.13, color(0x4a4038), 8);
  // Rainwater pipes at the corners
  for (const [f, at] of [[N, x0 + 0.12], [N, x1 - 0.12], [S, x0 + 0.12], [S, x1 - 0.12]] as const) f.box(b.trim, at - 0.05, at + 0.05, Math.min(f.base(at) - 0.1, 0), HOUSE_EAVE - 0.35, 0.12, TRIM);

  /** A floor with a pale edge, seen from above and below. */
  const deck = (a: number, c: number, d: number, e: number, top: number, thick: number, col: THREE.Color) => m.box(b.trim, [a, c, d, e], top - thick, top, col, { roof: null, under: col });
  const lid = (a: number, c: number, d: number, e: number, y: number, col: THREE.Color) => addFlatCap(b.trim, ([[a, e], [d, e], [d, c], [a, c]] as Vec2[]).map(p => m.at(...p)), m.floor + y, col);
  /** A white balustrade between two places at one height. */
  const balusters = (p: Vec2, q: Vec2, y: number) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(2, Math.round(l / 0.17)); for (const h of [0.12, 0.92]) m.tube([[p[0], y + h, p[1]], [q[0], y + h, q[1]]], 0.035, TRIM, 4);
    for (let i = 0; i <= n; i++) { const x = p[0] + (q[0] - p[0]) * i / n, z = p[1] + (q[1] - p[1]) * i / n; m.tube([[x, y + 0.1, z], [x, y + 0.92, z]], 0.018, TRIM, 4); }
    block(Math.min(p[0], q[0]) - 0.04, Math.min(p[1], q[1]) - 0.04, Math.max(p[0], q[0]) + 0.04, Math.max(p[1], q[1]) + 0.04, y + 0.95, y - 0.4);
  };
  const railing = (p: [number, number, number], q: [number, number, number], posts: number) => { m.tube([[p[0], p[1] + 0.92, p[2]], [q[0], q[1] + 0.92, q[2]]], 0.035, TRIM, 5); m.tube([[p[0], p[1] + 0.5, p[2]], [q[0], q[1] + 0.5, q[2]]], 0.022, TRIM, 4); for (let i = 0; i <= posts; i++) { const t = i / posts, u = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t, v = p[2] + (q[2] - p[2]) * t; m.tube([[u, y - 0.05, v], [u, y + 0.92, v]], 0.035, TRIM, 5); } block(Math.min(p[0], q[0]) - 0.04, Math.min(p[2], q[2]) - 0.04, Math.max(p[0], q[0]) + 0.04, Math.max(p[2], q[2]) + 0.04, Math.max(p[1], q[1]) + 0.9, Math.min(p[1], q[1]) - 0.3); };

  // Porch: a slate floor with three steps under a small gable
  { const u0 = PORCH.u - PORCH.width / 2, u1 = PORCH.u + PORCH.width / 2, v = PORCH.out, run = (PORCH.out - PORCH.steps) / 3;
    m.box(b.panel, [u0, v, u1, z0], -0.6, F, SLATE, { roof: SLATE }); for (let k = 1; k < 4; k++) m.box(b.panel, [u0, v - run * k, u1, v - run * (k - 1)], -0.6, F - F * k / 4, SLATE, { roof: SLATE });
    for (const u of [u0 + 0.08, u1 - 0.08]) { for (const w of [v + 0.12, z0 - 0.1]) m.tube([[u, F, w], [u, 2.98, w]], 0.065, TRIM, 6); balusters([u, v + 0.16], [u, z0 - 0.06], F); }
    m.roof([u0 - 0.05, v - 0.05, u1 + 0.05, z0 - 0.02], 3.02, 3.57, SHINGLE, { over: 0.2, gable: true, wall: TRIM, across: true, fascia: TRIM, clad: "siding" });
    deck(u0 - 0.05, v - 0.05, u1 + 0.05, z0, 3.02, 0.12, TRIM); }

  // Gallery under its own roof, on posts with stone feet, and the timber stair at its west end
  { const v1 = GALLERY_OUT, eave = 7.9, y0 = 4, y1 = 3.13, p = (u: number, y: number, v: number) => m.p(u, y, v), a = x0 - 0.42, c = x1 + 0.42;
    deck(x0, z1, x1, v1, F, 0.2, TRIM); lid(x0, z1, x1, v1, F, SLATE);
    b.roof.quad(p(a, y1, eave), p(c, y1, eave), p(c, y0, z1), p(a, y0, z1), SHINGLE); b.trim.quad(p(c, y1 - 0.15, eave), p(a, y1 - 0.15, eave), p(a, y0 - 0.15, z1), p(c, y0 - 0.15, z1), TRIM);
    b.trim.quad(p(a, y1 - 0.15, eave), p(c, y1 - 0.15, eave), p(c, y1, eave), p(a, y1, eave), TRIM); b.trim.quad(p(a, y0 - 0.15, z1), p(a, y1 - 0.15, eave), p(a, y1, eave), p(a, y0, z1), TRIM); b.trim.quad(p(c, y1 - 0.15, eave), p(c, y0 - 0.15, z1), p(c, y0, z1), p(c, y1, eave), TRIM);
    const line = v1 - 0.07, posts = [-5.895, -3.107, -0.067, 3.033, 5.887]; m.box(b.trim, [x0, line - 0.07, x1, line + 0.07], 3.02, 3.2, TRIM, { under: TRIM });
    for (const u of posts) m.box(b.trim, [u - 0.08, line - 0.08, u + 0.08, line + 0.08], F, 3.1, TRIM, { roof: null });
    for (const u of [posts[0], posts[2], posts[4]]) { m.box(b.trim, [u - 0.1, line - 0.1, u + 0.1, line + 0.1], CELLAR - 0.2, F - 0.2, TRIM, { roof: null }); m.box(b.brick, [u - 0.22, line - 0.22, u + 0.22, line + 0.22], CELLAR - 0.4, CELLAR + 0.45, STONE, { roof: STONE }); block(u - 0.2, line - 0.2, u + 0.2, line + 0.2, F - 0.2, CELLAR - 0.5); }
    for (let i = 1; i < 5; i++) balusters([posts[i - 1] + 0.08, line], [posts[i] - 0.08, line], F); balusters([posts[4], z1 + 0.05], [posts[4], line - 0.08], F);
    const { v, width, foot, y } = SIDE_STAIR, near = v - width / 2, far = v + width / 2, steps = 10, run = (x0 - foot) / (steps - 1);
    balusters([posts[0], far + 0.05], [posts[0], line - 0.06], F); if (near - z1 > 0.15) balusters([posts[0], z1 + 0.05], [posts[0], near - 0.02], F);
    for (let k = 1; k < steps; k++) { const top = F - (F - y) * k / steps, u = x0 - run * k; deck(u, near, u + run + 0.02, far, top, 0.06, WOOD); lid(u, near, u + run + 0.02, far, top, WOOD); }
    for (const w of [near + 0.03, far - 0.03]) { for (const s of [1, -1]) { const at = (u: number, h: number) => m.p(u, h, w + s * 0.03), r: [number, number, number][] = [at(foot, y - 0.02), at(x0, F - 0.32), at(x0, F - 0.02), at(foot, y + 0.22)]; if (s > 0) b.trim.quad(r[0], r[1], r[2], r[3], WOOD); else b.trim.quad(r[1], r[0], r[3], r[2], WOOD); } }
    for (const w of [near - 0.02, far + 0.02]) railing([foot + 0.06, y + 0.17, w], [x0 - 0.04, F, w], 4); }
  // Hoops for bicycles in front of the cellar
  for (let i = 0; i < 4; i++) { const u = -4.6 + i * 0.75, y = m.ground(u, 9.6); m.tube([[u, y - 0.1, 9.35], [u, y + 0.8, 9.35], [u, y + 0.8, 9.95], [u, y - 0.1, 9.95]], 0.025, color(0x2c2f32), 5); }
  return out;
}

/** The shed beside the garden, of brown boards under a grey gable. */
export function buildShed(m: Court): void {
  const { b } = m, [x0, z0, x1, z1] = SHED; m.box(b.siding, SHED, -1, SHED_EAVE, BOARD, { roof: null });
  m.roof(SHED, SHED_EAVE, SHED_RIDGE, METAL, { over: 0.25, gable: true, wall: BOARD, fascia: TRIM, clad: "siding" });
  for (const [f, a, c] of [[m.face("N", z0), x0, x1], [m.face("S", z1), x0, x1], [m.face("E", x1), z0, z1], [m.face("W", x0), z0, z1]] as const) { for (let u = a + 0.35; u < c - 0.2; u += 0.37) if (f.side !== "W" || Math.abs(u) > 1) f.box(b.trim, u - 0.025, u + 0.025, -0.4, SHED_EAVE - 0.05, 0.035, BOARD); for (const u of [a + 0.06, c - 0.06]) f.box(b.trim, u - 0.07, u + 0.07, -0.4, SHED_EAVE, 0.045, TRIM); }
  m.each(FARM_SHED, (f, at, y, door) => f.door(at, y, door.width, { col: BOARD, frame: TRIM, glass: 0, h: 2 }));
}
/** The small shed in the car park. */
export function buildOldShed(m: Court): void {
  const { b } = m; m.box(b.siding, OLD_SHED, -1, OLD_SHED_FLOOR + OLD_SHED_EAVE, SHUTTER, { roof: null });
  m.roof(OLD_SHED, OLD_SHED_FLOOR + OLD_SHED_EAVE, OLD_SHED_FLOOR + OLD_SHED_EAVE + 0.95, METAL, { over: 0.2, gable: true, wall: SHUTTER, fascia: TRIM, clad: "siding" });
  m.each(LOT_SHED, (f, at, y, door) => f.door(at, y, door.width, { col: TRIM, frame: WOOD, glass: 0, h: 2 }));
}
export const GARDEN: [x: number, z: number][] = [[-400.0, -747.9], [-396.5, -747.2], [-399.4, -750.75], [-395.9, -750.0]];
/** Raised beds with vegetables, the split-rail fence south of the house and the ring of stones on the west lawn. */
export const RAILS: Vec2[] = [[-405.4, -744.7], [-390.6, -742.6], [-372, -740.6], [-354, -738.9]], CIRCLE: Vec2 = [-435.8, -775.4];
export function buildGarden(m: Court, low: (x: number, z: number) => number): Obstacle[] {
  const { b } = m, out: Obstacle[] = [], angle = -0.208, [c, s] = [Math.cos(angle), Math.sin(angle)], turn = (x: number, z: number, u: number, v: number): Vec2 => [x + c * u + s * v, z - s * u + c * v];
  for (const [x, z] of GARDEN) {
    const ring = (w: number, d: number): Vec2[] => [turn(x, z, -w, d), turn(x, z, w, d), turn(x, z, w, -d), turn(x, z, -w, -d)], r = ring(1.55, 1.15), y = Math.max(...r.map(p => low(...p))), foot = Math.min(...r.map(p => low(...p))) - 0.2;
    m.solid(b.panel, r, foot, y + 0.32, WOOD, { roof: WOOD }); m.solid(b.panel, ring(1.45, 1.05), y + 0.3, y + 0.34, SOIL, { roof: SOIL }); out.push({ footprint: r.map(p => m.at(...p)), maxY: m.floor + y + 0.32 });
    for (let i = -3; i < 4; i++) for (let j = -2; j < 3; j++) { const [p, q] = turn(x, z, i * 0.42, j * 0.44); m.tube([[p, y + 0.33, q], [p, y + 0.5 + 0.1 * ((i + j + 6) % 3), q]], 0.13, SAGE, 6); }
  }
  const POST = color(0x5c4a38);
  RAILS.slice(1).forEach((q, i) => { const p = RAILS[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(l / 2.8); for (let k = 0; k <= n; k++) { const x = p[0] + (q[0] - p[0]) * k / n, z = p[1] + (q[1] - p[1]) * k / n, y = low(x, z); if (k || !i) m.tube([[x, y - 0.2, z], [x, y + 1.15, z]], 0.075, POST, 6); if (k === n) continue; const u = p[0] + (q[0] - p[0]) * (k + 1) / n, w = p[1] + (q[1] - p[1]) * (k + 1) / n, h = low(u, w); for (const t of [0.5, 0.95]) m.tube([[x, y + t, z], [u, h + t, w]], 0.05, POST, 5); const d: Vec2 = [-(w - z) / l * n * 0.05, (u - x) / l * n * 0.05]; out.push({ footprint: ([[x + d[0], z + d[1]], [u + d[0], w + d[1]], [u - d[0], w - d[1]], [x - d[0], z - d[1]]] as Vec2[]).map(r => m.at(...r)), maxY: m.floor + Math.max(y, h) + 1 }); } });
  { const [x, z] = CIRCLE; for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2, u = x + Math.cos(a) * 1.9, v = z + Math.sin(a) * 1.9, y = low(u, v), t = [-Math.sin(a) * 0.32, Math.cos(a) * 0.32]; m.tube([[u - t[0], y + 0.16, v - t[1]], [u + t[0], y + 0.16, v + t[1]]], 0.17, SHUTTER, 6); } out.push({ footprint: Array.from({ length: 12 }, (_, i): Vec2 => m.at(x + Math.cos(i * Math.PI / 6) * 2.05, z + Math.sin(i * Math.PI / 6) * 2.05)), maxY: m.floor + low(x, z) + 0.35 }); }
  return out;
}
