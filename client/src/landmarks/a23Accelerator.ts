import type { Vec2 } from "@wc/shared";
import { ACC, ACC_BASE, ACC_RING, ACC_ROOF, ACC_TOP, ACC_UNDER, ACCELERATOR, box, COLUMNS, DRUM_R, DRUM_TOP, DRUMS, HAGEY, HAGEY_GLASS, HAGEY_TOP, PORCH, PORCH_FROM, PORCH_TOP, SIDE_FROM, SIDE_ROOF, SIDE_TOP } from "../a23Plans";
import type { Obstacle } from "../collision";
import { DARK, STEEL } from "./a04Walls";
import { addSoffit, color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { BRICK, edges, FROST, GRAVEL, NIGHT, opening, PALE, SEDUM, SILVER, SKY, WHITE, type Park } from "./a23Kit";

// The Accelerator Centre: two storeys of pale panels stand out over a brick and glass ground floor on round columns. The south
// side is glass behind sunshades, a brick block looks out to Hagey Boulevard, and three round screens hide the plant on a green roof.

const STONE = color(0xa9a59b), IRON = color(0x4a4d4f), RED = color(0x8a7a48), GREENER = color(0x66733e);
type Run = [from: number, to: number, kind: "glass" | "brick" | "slot"];

/** One wall of the ground floor, in positions from its middle. */
function groundFloor(f: Face, half: number, runs: Run[]): void {
  const { b } = f.m;
  for (const [p, q, kind] of runs) {
    const a = half + p, c = half + q, low = Math.max(0.35, f.base((a + c) / 2) + 0.3);
    if (kind === "glass") { f.rect(b.trim, a, c, -0.6, low, SILVER, 0.02); f.glaze(a + 0.08, c - 0.08, low, 4.05, { panes: Math.max(1, Math.round((c - a) / 1.75)), bars: [low + 0.75], rim: 0.06, frame: SILVER, glass: NIGHT }); f.rect(b.trim, a, c, 4.1, ACC_UNDER, SILVER, 0.02); }
    if (kind === "slot") f.glaze(a + 0.5, c - 0.5, 1.25, 1.95, { panes: Math.max(2, Math.round((c - a) / 1.6)), rim: 0.09, frame: WHITE, glass: NIGHT });
  }
}
const ring = (u: number, v: number, r: number, n = 28): Vec2[] => Array.from({ length: n }, (_, i): Vec2 => [u + r * Math.cos(i / n * Math.PI * 2), v + r * Math.sin(i / n * Math.PI * 2)]);

export function buildAccelerator(m: Park): Obstacle[] {
  const { b } = m, obstacles: Obstacle[] = [], [A0, A1, A2, A3] = ACC, [B0, B1, B2, B3] = ACC_BASE;
  // ---- Ground floor ----
  m.solid(b.brick, box(ACC_BASE), -1.5, ACC_UNDER + 0.1, BRICK, { roof: null });
  // Positions run from the middle of a wall to the right, as seen from outside
  groundFloor(m.between([B2, B1], [B0, B1]), B2, [[-34.95, -29.9, "brick"], [-29.9, -15.8, "slot"], [-9.45, -2.6, "glass"], [2.6, 10.7, "slot"], [15.03, 31.64, "glass"]]);
  groundFloor(m.between([B0, B3], [B2, B3]), B2, [[-34.95, -18.72, "glass"], [-15.86, -9.94, "glass"], [-6.85, 10.46, "glass"], [15.09, 30.86, "glass"]]);
  groundFloor(m.between([B0, B1], [B0, B3]), B3, [[-17.9, -11, "glass"], [-10.4, -2.4, "slot"], [2.4, 9.8, "slot"], [11, 17.9, "glass"]]);
  groundFloor(m.between([B2, B3], [B2, HAGEY[3]]), 4, [[-4, 4, "glass"]]); groundFloor(m.between([B2, HAGEY[1]], [B2, B1]), 4, [[-4, 4, "glass"]]);
  for (const [u, v] of COLUMNS) { m.post(u, v, Math.min(0, m.ground(u, v)) - 0.5, ACC_UNDER + 0.05, 0.355, STONE, 14); obstacles.push(m.solidBetween(box([u - 0.3, v - 0.3, u + 0.3, v + 0.3]), null, ACC_UNDER)); }
  m.each(ACCELERATOR, (f, at, y, door) => opening(f, at, y, door, 0.95));

  // ---- The two upper storeys ----
  m.solid(b.panel, ACC_RING, ACC_UNDER, ACC_TOP, WHITE, { roof: null, under: color(0xcfcfc9) }); m.solid(b.roof, ACC_RING, ACC_ROOF - 0.05, ACC_ROOF, SEDUM, { roof: SEDUM });
  // The parapet has an inner side, as the green roof lies below its top
  for (const { f, len } of edges(m, ACC_RING)) f.box(b.panel, 0, len, ACC_ROOF - 0.1, ACC_TOP + 0.03, 0.05, SILVER, -0.35);
  const storeys: [number, number][] = [[ACC_UNDER + 1.35, 8.35], [8.975 + 1.35, 12.7]], north = m.between([A2 - 1.3, A1], [A0 + 1.3, A1]), south = m.between([A0 + 1.3, A3], [A2 - 1.3, A3]), west = m.between([A0, A1 + 1.3], [A0, A3 - 1.3]), east = m.between([A2, A3 - 1.3], [A2, A1 + 1.3]);
  const long = A2 - A0 - 2.6, short = A3 - A1 - 2.6;
  // In the north, bands of eight windows between white panels: one of them is frosted
  for (const [y0, y1] of storeys) for (let i = 0; i < 10; i++) {
    const a = 0.5 + (long - 1) / 10 * i, c = a + (long - 1) / 10 - 0.42; north.glaze(a, c, y0 + 0.45, y1 - 0.45, { panes: 6, rim: 0.05, frame: SILVER, glass: NIGHT });
    for (const k of [i % 3, 3 + (i * 2) % 3]) north.rect(b.panel, a + (c - a) * k / 6 + 0.05, a + (c - a) * (k + 1) / 6 - 0.05, y0 + 0.47, y1 - 0.47, k % 2 ? FROST : SKY, 0.085);
  }
  for (let i = 1; i < 10; i++) north.rect(b.trim, 0.29 + (long - 1) / 10 * i - 0.025, 0.29 + (long - 1) / 10 * i + 0.025, ACC_UNDER, ACC_TOP, SILVER, 0.02);
  // West, east and south are glass with frosted panels at the floors
  for (const [f, len, n] of [[west, short, 22], [south, long, 44], [east, short, 22]] as [Face, number, number][]) {
    f.rect(b.panel, 0, len, ACC_UNDER, ACC_TOP, FROST, 0.015); f.rect(b.trim, 0, len, ACC_UNDER, ACC_UNDER + 0.22, SILVER, 0.05);
    for (const [y0, y1] of storeys) { f.glaze(0, len, y0, y1, { panes: n, bars: [y0 + 0.85], rim: 0, frame: SILVER, glass: NIGHT, out: -0.03 }); for (const y of [y0, y1]) f.rect(b.trim, 0, len, y - 0.05, y + 0.05, SILVER, 0.085); }
    for (let i = 0; i <= n; i++) f.rect(b.trim, len * i / n - 0.03, len * i / n + 0.03, ACC_UNDER, ACC_TOP, SILVER, 0.03);
  }
  // Sunshades of thin blades on brackets
  for (const y of [8.93, 13.18]) {
    for (let i = 0; i < 7; i++) south.box(b.trim, 0.2, long - 0.2, y + i * 0.012, y + i * 0.012 + 0.05, 0.34 + i * 0.2, WHITE, 0.2 + i * 0.2);
    for (let i = 0; i <= 22; i++) { const t = 0.3 + (long - 0.6) * i / 22; south.box(b.trim, t - 0.035, t + 0.035, y - 0.1, y - 0.01, 1.51, SILVER, 0.05); }
  }

  // ---- Brick block with glazed corners on Hagey Boulevard ----
  { const [h0, h1, h2, h3] = HAGEY; m.solid(b.brick, box([A2 - 0.05, h1, h2, h3]), ACC_UNDER, HAGEY_TOP, BRICK, { roof: STEEL, coping: SILVER }); m.solid(b.brick, box([h0, h1, h2, h3]), -1.5, ACC_UNDER + 0.05, BRICK, { roof: null });
    const f = m.between([h2, h3], [h2, h1]); f.glaze(5.4, 12.6, 1.35, 2.05, { panes: 5, rim: 0.09, frame: WHITE, glass: NIGHT });
    for (const [a, c] of [[h1 - 2.7, h1], [h3, h3 + 2.7]]) { m.solid(b.panel, box([h0 + 0.2, a, h2 - 0.5, c]), -1.5, HAGEY_GLASS, FROST, { roof: SILVER, coping: SILVER, rise: 0.1 });
      for (const [g, len] of [[m.between([h2 - 0.5, c], [h2 - 0.5, a]), c - a], a < 0 ? [m.between([h2 - 0.5, a], [h0 + 0.2, a]), h2 - h0 - 0.7] : [m.between([h0 + 0.2, c], [h2 - 0.5, c]), h2 - h0 - 0.7]] as [Face, number][]) for (const [y0, y1] of [[0.6, 4], [4.9, 8.4], [9.3, HAGEY_GLASS - 0.4]]) g.glaze(0.1, len - 0.1, Math.max(y0, g.base(len / 2) + 0.25), y1, { panes: Math.max(2, Math.round(len / 1.35)), bars: [y0 + 1.7], rim: 0.04, frame: SILVER, glass: NIGHT }); obstacles.push(m.solidBetween(box([h0 + 0.2, a, h2 - 0.5, c]), null, HAGEY_GLASS)); } }

  // ---- Porch and side roof ----
  m.box(b.trim, PORCH, PORCH_FROM, PORCH_TOP, SILVER, { roof: SEDUM, coping: SILVER, rise: 0.12, under: color(0xcfcfc9) });
  for (const u of [-7.63, 7.63]) for (const v of [-25.83, -21.4]) for (const s of [-0.42, 0.42]) { m.box(b.trim, [u + s - 0.13, v - 0.16, u + s + 0.13, v + 0.16], Math.min(0, m.ground(u, v)) - 0.4, PORCH_FROM + 0.02, IRON, { roof: null }); m.box(b.panel, [u + s - 0.26, v - 0.3, u + s + 0.26, v + 0.3], Math.min(0, m.ground(u, v)) - 0.4, Math.max(0, m.ground(u, v)) + 0.35, PALE, { roof: PALE }); obstacles.push(m.solidBetween(box([u + s - 0.26, v - 0.3, u + s + 0.26, v + 0.3]), null, PORCH_FROM)); }
  for (const u of [-7.63, 7.63]) m.box(b.trim, [u - 0.12, PORCH[1] + 0.3, u + 0.12, PORCH[3]], PORCH_FROM - 0.3, PORCH_FROM + 0.02, IRON, { roof: null, under: IRON });
  m.box(b.trim, SIDE_ROOF, SIDE_FROM, SIDE_TOP, SILVER, { roof: SILVER, under: color(0xcfcfc9) });
  for (const v of [-2.5, 2.5]) { const u = SIDE_ROOF[0] + 0.5; m.box(b.trim, [u - 0.12, v - 0.12, u + 0.12, v + 0.12], Math.min(0, m.ground(u, v)) - 0.4, SIDE_FROM + 0.02, IRON, { roof: null }); obstacles.push(m.solidBetween(box([u - 0.15, v - 0.15, u + 0.15, v + 0.15]), null, SIDE_FROM)); }

  // ---- Green roof with its walks and the round screens ----
  const path = (r: [number, number, number, number]) => m.solid(b.roof, box(r), ACC_ROOF, ACC_ROOF + 0.06, PALE, { roof: PALE });
  path([A0 + 2, -11.7, A2 - 6, -11.1]); path([A0 + 2, 11.1, A2 - 6, 11.7]); for (const u of [-11.4, 11.6]) path([u - 0.3, -11.1, u + 0.3, 11.1]); path([-31, -0.3, 31, 0.3]);
  for (let i = 0; i < 46; i++) { const u = A0 + 3 + (i * 17.3) % (A2 - A0 - 6), v = A1 + 2.2 + (i * 7.7) % (A3 - A1 - 4.4), w = 2 + i % 4 * 0.8; if (Math.abs(Math.abs(v) - 11.4) < 1.6 || DRUMS.some(d => Math.hypot(d - u, v) < DRUM_R + w) || Math.abs(Math.abs(u) - 11.5) < w + 0.4 || Math.abs(v) < 1.6) continue; m.solid(b.roof, ring(u, v, w * 0.7, 9), ACC_ROOF, ACC_ROOF + 0.03, i % 2 ? RED : GREENER, { roof: i % 2 ? RED : GREENER }); }
  for (const u of DRUMS) {
    const outer = ring(u, 0, DRUM_R), inner = ring(u, 0, DRUM_R - 0.22); m.solid(b.panel, outer, ACC_ROOF - 0.05, DRUM_TOP, SILVER, { roof: null }); m.solid(b.roof, inner, ACC_ROOF, ACC_ROOF + 0.09, GRAVEL, { roof: GRAVEL });
    inner.forEach((p, i) => { const q = inner[(i + 1) % inner.length], o = outer[i], r = outer[(i + 1) % outer.length]; b.panel.quad(m.p(p[0], ACC_ROOF, p[1]), m.p(q[0], ACC_ROOF, q[1]), m.p(q[0], DRUM_TOP, q[1]), m.p(p[0], DRUM_TOP, p[1]), SILVER); b.trim.quad(m.p(o[0], DRUM_TOP, o[1]), m.p(p[0], DRUM_TOP, p[1]), m.p(q[0], DRUM_TOP, q[1]), m.p(r[0], DRUM_TOP, r[1]), SILVER);
      if (i % 2 === 0) m.solid(b.trim, [[o[0], o[1]], [o[0] * 1 + (o[0] - u) * 0.012, o[1] * 1.012], [r[0] + (r[0] - u) * 0.012, r[1] * 1.012], [r[0], r[1]]], ACC_ROOF + 1.2, ACC_ROOF + 1.27, STEEL, { roof: null }); });
    m.plant([u - 4.8, -5.6, u - 1.6, -1.4], ACC_ROOF + 0.05, ACC_ROOF + 2, WHITE); m.plant([u - 0.8, 1.4, u + 3.4, 5], ACC_ROOF + 0.05, ACC_ROOF + 1.8, WHITE); m.units(ACC_ROOF + 0.05, [[u + 3.6, -3.4, 2.4, 2.4, 1.3], [u - 3.8, 3.4, 2.2, 2.6, 1.2]], SILVER);
  }
  addSoffit(b.trim, box([B0, B1, B2, B3]).map(([u, v]) => m.at(u, v)), m.floor + ACC_UNDER + 0.09, DARK);
  return obstacles;
}
