import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { A14_DATUM, HOUSE, HOUSE_AT, HOUSE_TURN } from "../a14Plans";
import type { Terrain } from "../terrain";
import { addRail } from "./a05Homes";
import { addPrism, color } from "./a05Shell";
import { Block } from "./a14Kit";
import { GLASS } from "./a04Walls";
import type { EastBuckets } from "./eastShared";

// The Graduate House, a stucco farmhouse with a wooden deck over its north wing.
// It is laid out in its own frame, turned from the campus grid.

const STUCCO = color(0xebe5d8), WHITE = color(0xf0ede6), SHINGLE = color(0x74402f), CEDAR = color(0xa9805c), FOOT = color(0x85857f), GREEN = color(0x35584c), RED = color(0x9c3a28), SASH = color(0x3f4142);

export function buildHouse(b: EastBuckets, group: THREE.Group, terrain: Terrain): void {
  const m = new Block(b, group, terrain, A14_DATUM, { x: HOUSE_AT[0], z: HOUSE_AT[1], angle: -HOUSE_TURN }), H = HOUSE, floor = H.floor;
  for (const [box, top, skip] of [[H.deck, 6.9, "E"], [H.porch, 7.05, "E"], [H.north, 9.9, ""], [H.main, 9.9, ""]] as const) { m.box(b.panel, box, 1.5, floor, FOOT, { roof: null, skip }); m.box(b.panel, box, floor, top, STUCCO, { roof: top < 9 ? undefined : null, skip }); }
  const pane = { panes: 1, bars: [] as number[], frame: SASH, glass: GLASS }, tall = (f: ReturnType<Block["face"]>, at: number, y: number, w = 0.85, h = 1.5) => { f.box(b.trim, at - w / 2 - 0.16, at + w / 2 + 0.16, y - 0.18, y - 0.06, 0.12, WHITE); f.glaze(at - w / 2, at + w / 2, y, y + h, { ...pane, bars: [y + h / 2] }); };
  const east = m.face("E", 13.9), inner = m.face("E", 10.4), wing = m.face("E", 5.9), west = m.face("W", 0), north = m.face("N", 10.6);
  for (const v of [17.4, 15.05, 13.1]) tall(east, v, 7.8); for (const v of [17.4, 12.7]) { tall(east, v, 4.7, 1, 1.7); east.box(b.trim, v - 0.45, v + 0.45, 6.4, 6.65, 0.08, SASH); }
  for (const v of [9.9, 8.05]) { if (v > H.north[1] && v < H.north[3]) { tall(inner, v, 7.8); tall(inner, v, 4.7); } } tall(inner, 6, 7.8); tall(inner, 6, 4.7);
  for (const v of [2.75, 1.1]) tall(wing, v, 4.7, 1.1); for (const v of [0.9, 6.3]) tall(west, v, 4.7, 1.05); tall(m.face("N", 0), 0.95 + 0.6, 4.7, 1.05); tall(m.face("N", 0), 4.4, 4.7, 1.05);
  tall(north, 12.4, 7.8); tall(north, 12.4, 4.7); tall(m.face("W", 5.8), 8, 7.9, 0.8, 1.35); { const f = m.face("S", 20.3); tall(f, 7.4, 7.9); tall(f, 11.6, 4.7); tall(f, 7.4, 4.7); f.door(11.9, 7.29, 0.95, { col: GREEN, glass: 0.45, frame: WHITE, h: 2.05 }); }
  west.door(7.8, floor, 1, { col: GREEN, glass: 0.45, frame: WHITE, h: 2.1 }); east.door(14.95, floor, 1.05, { col: GREEN, glass: 0.45, frame: WHITE, h: 2.1 });
  // The wing under the deck is closed on the side towards the front door, up to the north part of the house
  wing.rect(b.panel, 0, H.north[1], 1.5, floor, FOOT, 0); wing.rect(b.panel, 0, H.north[1], floor, 6.9, STUCCO, 0); wing.rect(b.trim, -0.25, H.north[1], 6.9, 7.27, WHITE, 0);
  // Small gabled hood over the front door
  for (const s of [-1, 1]) { const f = (v: number, y: number, out: number) => m.p(13.9 + out, y, 14.95 + v); const q = [f(0, 7.05, 0), f(0, 7.05, 1.3), f(s * 1, 6.55, 1.3), f(s * 1, 6.55, 0)] as const; if (s > 0) b.roof.quad(q[0], q[3], q[2], q[1], SHINGLE); else b.roof.quad(q[0], q[1], q[2], q[3], SHINGLE); b.trim.quad(q[s > 0 ? 1 : 0], q[2], q[3], q[s > 0 ? 0 : 1], WHITE); }
  { const f = (v: number, y: number) => m.p(15.2, y, 14.95 + v); b.trim.tri(f(1, 6.55), f(-1, 6.55), f(0, 7.05), WHITE); for (const v of [-0.85, 0.85]) { m.block(b.trim, [13.9, 14.88 + v, 15.2, 15.02 + v], 6.42, 6.56, WHITE); m.block(b.trim, [13.9, 14.9 + v, 14.02, 15 + v], 5.8, 6.42, WHITE); } }
  // Hipped roofs and the brick chimney
  m.hip([H.north[0], H.north[1], H.north[2], 15.4], 9.9, 11.6, SHINGLE, 0.55, WHITE); m.hip(H.main, 9.9, 12.4, SHINGLE, 0.6, WHITE); m.block(b.brick, [9.1, 14.3, 10, 15.3], 11, 13.6, color(0x97573f)); m.block(b.trim, [9, 14.2, 10.1, 15.4], 13.6, 13.8, FOOT);
  // Deck over the north wing: fascia, boards, rails and a red umbrella
  { const [l, t, r, s] = H.deck; m.box(b.trim, [l - 0.25, t - 0.25, r, s], 6.9, 7.27, WHITE, { roof: CEDAR, skip: "E" }); const y = m.floor + 7.28, at = (u: number, v: number) => m.at(u, v), run = (...p: Vec2[]) => p.slice(1).forEach((q, i) => { addRail(b, at(...p[i]), at(...q), y, y, 1.05, CEDAR, 1.3, 0.05); const [a, c] = [p[i], q], w = 0.04; m.block(b.siding, [Math.min(a[0], c[0]) - w, Math.min(a[1], c[1]) - w, Math.max(a[0], c[0]) + w, Math.max(a[1], c[1]) + w], 7.32, 8.26, CEDAR); }); run([r - 0.1, 4.5], [r - 0.1, t - 0.1], [l - 0.1, t - 0.1], [l - 0.1, s - 0.1], [H.north[0] + 0, s - 0.1]);
    m.post(2.6, 2.6, 7.27, 9.93, 0.04, WHITE, 6); const [e, n] = m.at(2.6, 2.6); addPrism(b.trim, e, n, m.floor + 9.25, m.floor + 9.95, 1.7, 0.05, 8, RED); m.post(2.6, 2.6, 7.95, 8, 0.6, WHITE, 10);
    for (const [u, v] of [[1.6, 6.6], [4.2, 6.8]]) { m.post(u, v, 7.27, 8, 0.05, SASH, 6); m.post(u, v, 7.98, 8.03, 0.45, WHITE, 10); } }
  // The front porch is wider than its steps
  for (const [v0, v1, end] of [[12.3, 13.75, 12.36], [16.15, 17.6, 17.54]]) {
    const y = m.floor + floor, rail = (p: Vec2, q: Vec2) => addRail(b, m.at(...p), m.at(...q), y, y, 0.95, CEDAR, 0.45, 0.03);
    m.block(b.siding, [13.9, v0, 16, v1], floor - 0.16, floor - 0.01, CEDAR); rail([13.95, end], [15.94, end]); rail([15.94, v0 + 0.05], [15.94, v1 - 0.05]);
    m.post(15.9, end, 2, floor, 0.08, CEDAR, 4);
  }
  m.box(b.trim, [H.porch[0] - 0.12, H.porch[1], H.porch[2], H.porch[3] + 0.12], 6.8, 7.12, WHITE, { roof: color(0x6d6f70), skip: "NE" });
}
