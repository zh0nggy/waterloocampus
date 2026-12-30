import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { site } from "../a05Site";
import type { Box } from "../a14Plans";
import { CLUB, CLUB_ID } from "../a18Plans";
import { CLUB_BED } from "../a18Site";
import { addLeafyShrub } from "./a05Buildings";
import { edge, span } from "./a16Kit";
import { BRICK, CAP, color, CONCRETE, DARKROOF, glassDoor, Hall, PANE, sidesOf } from "./a18Kit";

// The University Club inside Ring Road (A18): low brick rooms with dark rims
// round a hall whose hipped copper roof carries a glazed lantern.

const COPPER = color(0x7a4a38), CURTAIN = color(0xd9ddd8), LEAVES = [color(0x4d6b3f), color(0x5a7a48), color(0x44603a)];

export function buildClub(m: Hall): void {
  const { b } = m, { body, low, north, northTop, rise, riseTop, eaves, lantern, lanternFoot, lanternTop, chimney, chimneyTop, porch, porchTop } = CLUB;
  type Spot = [x: number, y: number, z: number];
  const face = (acc: typeof b.panel, col: THREE.Color, ...spots: Spot[]) => { const [p, q, r, s = r] = spots.map(k => m.p(...k)); acc.quad(p, q, r, s, col); acc.quad(s, r, q, p, col); };
  const corners = ([a, c, d, e]: Box): Vec2[] => [[a, c], [d, c], [d, e], [a, e]], dark = { frame: CAP, glass: PANE, rim: 0.06 };
  m.mass(b.brick, body, low, BRICK, { roof: DARKROOF }); m.belt(body, low - 0.3, low + 0.05, CAP, 0.06);
  m.mass(b.brick, north, northTop, BRICK, { from: low - 0.4 }); m.belt(north, northTop - 0.3, northTop + 0.05, CAP, 0.06);

  // The western room: both walls climb to the corner beside the entrance, and its roof with them
  { const [top, south, east, back] = rise, at = ([x, z]: Vec2, y: number): Spot => [x, y, z], y0 = low - 0.05, end = low + 0.12;
    face(b.brick, BRICK, at(top, y0), at(top, riseTop), at(south, y0)); face(b.brick, BRICK, at(top, y0), at(top, riseTop), at(east, end), at(east, y0));
    face(b.roof, DARKROOF, at(top, riseTop), at(south, low + 0.04), at(back, low + 0.04), at(east, end)); face(b.brick, BRICK, at(east, y0), at(east, end), at(back, low));
    for (const [q, y, dx, dz] of [[south, low, -0.07, 0], [east, end, 0, -0.07]] as const) face(b.trim, CAP, [top[0] + dx, riseTop - 0.32, top[1] + dz], [top[0] + dx, riseTop + 0.05, top[1] + dz], [q[0] + dx, y + 0.05, q[1] + dz], [q[0] + dx, y - 0.3, q[1] + dz]); }

  // Hipped roof up to the lantern, which is glazed to the west and the north
  { const from = corners(eaves), to = corners(lantern); from.forEach((p, i) => { const j = (i + 1) % 4; face(b.roof, COPPER, [p[0], low + 0.02, p[1]], [from[j][0], low + 0.02, from[j][1]], [to[j][0], lanternFoot, to[j][1]], [to[i][0], lanternFoot, to[i][1]]); });
    m.solid(b.panel, to, lanternFoot - 0.4, lanternTop, COPPER, { roof: DARKROOF }); m.belt(to, lanternTop - 0.32, lanternTop + 0.06, CAP, 0.12);
    for (const [p, q] of sidesOf(to)) { const f = edge(m, p, q), l = span(p, q); f.glaze(0.3, l - 0.3, lanternFoot + 0.15, lanternTop - 0.4, { panes: Math.round(l / 1.6), ...dark }); }
    m.box(b.brick, chimney, 3.3, chimneyTop, BRICK, { roof: CAP }); m.belt(corners(chimney), chimneyTop - 0.16, chimneyTop + 0.03, CAP, 0.05); }

  // Windows: a wide one to the west, groups to the south and east, and small ones beside the bays in the north
  const windows = (p: Vec2, q: Vec2, spans: [from: number, to: number, sill: number, panes: number][], curtains = false) => { const f = edge(m, p, q); for (const [a, c, y, panes] of spans) {
    if (m.ground((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) > y - 0.15) continue; f.glaze(a, c, y, 2.55, { panes, ...dark }); f.box(b.trim, a - 0.15, c + 0.15, 2.58, 2.9, 0.1, CAP);
    if (curtains) for (const s of [a + 0.08, c - 1.0]) f.rect(b.panel, s, s + 0.92, y + 0.08, 2.47, CURTAIN, 0.035); } };
  windows([-194.85, -252.75], [-194.58, -242.3], [[3.55, 7.75, 0.35, 4]], true);
  windows([-194.58, -242.3], [-168.3, -242.85], [[2.4, 5.8, 0.5, 3], [14, 18.2, 0.5, 4], [20.4, 24.6, 0.5, 4]]);
  windows([-168.3, -242.85], [-158.9, -252.15], [[1, 4.4, 0.5, 3], [4.9, 8.3, 0.5, 3], [8.8, 12.2, 0.5, 3]]);
  windows([-158.9, -252.15], [-159.3, -267.3], [[1.6, 5.2, 0.7, 3], [8.2, 11.8, 0.7, 3]]);
  windows([-167.75, -267.08], [-185.35, -266.65], [[2.2, 4, 1.4, 2], [7.9, 9.7, 1.4, 2], [13.6, 15.4, 1.4, 2]]);

  // Entrance under its flat roof, between the two rooms, with globe lamps and planters
  m.slab(porch, 2.68, porchTop - 0.02, CAP); m.entries(CLUB_ID, (f, s, y, d) => { glassDoor(f, s, y, d.width, 2.3, CAP, PANE); if (d.at[1] > -250) f.box(b.trim, s - d.width / 2 - 0.3, s + d.width / 2 + 0.3, y + 2.55, y + 2.75, 1.2, CAP); });
  { const f = edge(m, [-192.24, -268.95], [-192.1, -263.1]); f.box(b.trim, 1.1, 1.2, 2.15, 2.25, 0.3, CAP); m.post(-192.55, -267.8, 2.25, 2.55, 0.16, CURTAIN); }
  for (const [x, z] of [[-193.5, -265.2], [-197.3, -261.2]] as Vec2[]) { const y = m.ground(x, z); m.box(b.panel, [x - 0.42, z - 0.42, x + 0.42, z + 0.42], y - 0.1, y + 0.6, CONCRETE, { roof: CONCRETE }); m.solids.push([x - 0.42, z - 0.42, x + 0.42, z + 0.42, y + 0.6]); addLeafyShrub(b, ...site(x, z), m.floor + y + 0.5, 0.45, 0.6, LEAVES[0]); }

  // Low junipers before the wide window, and shrubs in the bed of the forecourt
  [[-196, -250.6], [-196.6, -249.2], [-196.1, -247.8], [-196.7, -246.4], [-196, -245], [-197.8, -248.5], [-197.9, -246.9], [-196.2, -243.6]].forEach(([x, z], i) => addLeafyShrub(b, ...site(x, z), m.floor + m.ground(x, z) - 0.05, 0.75, 0.55, LEAVES[i % 3]));
  const mid = CLUB_BED.reduce(([a, c], p): Vec2 => [a + p[0] / CLUB_BED.length, c + p[1] / CLUB_BED.length], [0, 0] as Vec2);
  [[0.7, 0.1], [-0.9, -0.5], [-2.6, -0.9], [0.9, -1.0]].forEach(([u, v], i) => addLeafyShrub(b, ...site(mid[0] + u, mid[1] + v), m.floor + m.ground(mid[0] + u, mid[1] + v) - 0.05, 0.5, 0.7, LEAVES[i % 3]));
}
