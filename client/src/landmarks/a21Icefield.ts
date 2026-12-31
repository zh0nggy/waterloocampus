import type { Vec2 } from "@wc/shared";
import { ANNEX, ANNEX_TOP, ARENA, ARENA_TOP, BEND, BEND_Y, box, CORRIDOR, CORRIDOR_TOP, EAVES, EAVES_Y, FITNESS, FITNESS_TOP, GYM, GYM3, GYM3_BRICK, GYM3_TOP, GYM_TOP, ICEFIELD, LEAN, LEAN_TOP, LINK, LINK_TOP, LOBBY, LOBBY_FRONT, LOBBY_ROOF, LOBBY_TOP, LOW, LOW_TOP, MIDDLE, RIDGE, RIDGE_Y, STUDIO, STUDIO_TOP, VESTIBULE } from "../a21Plans";
import { DARK } from "./a04Walls";
import type { Glazing } from "./a04Walls";
import { BLOCK, CLAY, type Court, NIGHT, opening, PALE_GLASS, RIM, ROOF, SKIRT, TAN, TEAL, WHITE } from "./a21Kit";
import type { Obstacle } from "../collision";

// Columbia Icefield. Tan brick stands on a base of pale block. The arena has a bent roof of red sheet metal, both gyms carry a
// band of green glass over a dark skirt, and the concourse and the lobby are pale with large windows.

const BASE = -1, FOOT = 5.04, GYM_FOOT = 4.2, PANE: Glazing = { frame: RIM, glass: PALE_GLASS, rim: 0.05 }, GREEN: Glazing = { frame: RIM, glass: TEAL, rim: 0.05 };
/** Pairs of tall windows along the concourse, from x to x. */
const WINDOWS: [number, number, number][] = [[-171.17, -168.03, 2], [-165.68, -161.47, 3], ...Array.from({ length: 9 }, (_, i): [number, number, number] => [-156.87 + 3.0506 * i, -154.06 + 3.0506 * i, 2])];

export function buildIcefield(m: Court): Obstacle[] {
  const { b } = m, coping = RIM, S = (z: number) => m.face("S", z), N = (z: number) => m.face("N", z), E = (x: number) => m.face("E", x), W = (x: number) => m.face("W", x);
  const brick = (ring: Vec2[], top: number, foot = FOOT, roof = true) => { m.solid(b.panel, ring, BASE, foot, BLOCK, { roof: null }); m.solid(b.brick, ring, foot, top, TAN, roof ? { roof: ROOF, coping, rise: 0.16 } : { roof: null }); };
  const white = (ring: Vec2[], top: number, foot = 4.9, rim = true) => { m.solid(b.panel, ring, BASE, foot, BLOCK, { roof: null }); m.solid(b.panel, ring, foot, top, WHITE, { roof: ROOF, ...(rim ? { coping, rise: 0.16 } : {}) }); };

  // Arena
  brick(ARENA, ARENA_TOP, FOOT, false);
  m.solid(b.trim, EAVES, EAVES_Y - 0.18, EAVES_Y, RIM, { roof: null, under: RIM });
  const peak = BEND.map((_, i): Vec2 => i === 0 || i > 4 ? RIDGE[0] : RIDGE[1]);
  m.frustum(b.trim, EAVES, EAVES_Y, BEND, BEND_Y, CLAY); m.frustum(b.trim, BEND, BEND_Y, peak, RIDGE_Y, CLAY);
  EAVES.forEach((p, i) => m.tube([[p[0], EAVES_Y + 0.02, p[1]], [BEND[i][0], BEND_Y + 0.03, BEND[i][1]], [peak[i][0], RIDGE_Y + 0.02, peak[i][1]]], 0.09, RIM, 5));
  m.tube([[RIDGE[0][0], RIDGE_Y + 0.02, RIDGE[0][1]], [RIDGE[1][0], RIDGE_Y + 0.02, RIDGE[1][1]]], 0.1, RIM, 5);

  // Wings south of it, and the concourse with its sloping dark edge
  const wing: Vec2[] = LOW.slice(0, 11); wing.push([-166.42, -597.6], [-91.6, -597.6], [-91.6, -621.05], ...LOW.slice(17));
  brick(wing, LOW_TOP);
  white(box([-171.82, -598.38, -92.44, -593.22]), LOW_TOP, 4.9, false);
  const front = S(-593.22);
  front.w.slope(b.trim, -171.9, -123, [[0.4, 8.5], [0.4, 8.7], [-1.7, 9.87], [-2.1, 9.87], [-2.1, 8.5]], SKIRT);
  for (const [a, c, panes] of WINDOWS) front.glaze(a, c, 5.11, 8.22, { ...PANE, panes, bars: [5.78, 7.3] });
  m.units(LOW_TOP, [[-117, -599.6, 3, 2, 1.1], [-112, -604.4, 4, 2, 1.5], [-105.4, -604.4, 3, 2, 1.3], [-99, -604.4, 5.6, 2, 1.5], [-128, -616.4, 2.6, 2, 0.8], [-88, -630, 3, 2.4, 1.2]], RIM);

  // Vestibule at the west gate, the room beside it and the first two gyms
  white(box(VESTIBULE), LOW_TOP, 4.8); W(VESTIBULE[0]).glaze(-592.94, -590.55, 5.06, 7.88, { ...PANE, panes: 2 });
  brick(box(LEAN), LEAN_TOP, 4.4);
  brick(box(GYM), 11, GYM_FOOT, false); m.box(b.panel, GYM, 11, GYM_TOP, WHITE, { roof: ROOF, coping, rise: 0.12 });
  const eave = box([GYM[0] - 1.24, GYM[1] - 1.1, GYM[2] + 1.04, GYM[3] + 1.14]);
  m.solid(b.trim, eave, 9.62, 9.74, SKIRT, { roof: null, under: SKIRT }); m.frustum(b.trim, eave, 9.74, box(GYM), 11.08, SKIRT);
  for (const f of [N(GYM[1]), S(GYM[3])]) f.glaze(GYM[0] + 0.25, GYM[2] - 0.25, 11.18, 12.5, { ...GREEN, panes: 8, bars: [11.84] });
  for (const f of [E(GYM[2]), W(GYM[0])]) f.glaze(GYM[1] + 0.25, GYM[3] - 0.25, 11.18, 12.5, { ...GREEN, panes: 10, bars: [11.84] });
  const long = GYM[3] - GYM[1], wide = GYM[2] - GYM[0];
  for (let i = 0; i < 8; i++) { const x = GYM[0] + 0.3 + (wide - 0.6) * i / 7; S(GYM[3]).box(b.panel, x - 0.14, x + 0.14, GYM_FOOT - 1.6, 9.66, 0.16, RIM); }
  for (let i = 0; i < 9; i++) { const z = GYM[1] + 0.4 + (long - 0.7) * i / 8; W(GYM[0]).box(b.panel, z - 0.14, z + 0.14, z < LEAN[3] + 0.2 ? LEAN_TOP + 0.2 : GYM_FOOT - 1, 9.66, 0.16, RIM); }
  S(GYM[3]).glaze(-98.5, -97.25, 3.61, 7.85, { ...PANE, panes: 1, bars: [4.3, 6.9] }); S(GYM[3]).glaze(-96.75, -93.05, 3.61, 7.85, { ...PANE, panes: 3, bars: [4.3, 6.9] });

  // The lobby under its dark canopy
  white(LOBBY, LOBBY_TOP, 4.9, false);
  m.solid(b.trim, LOBBY_ROOF, 9.3, 9.6, NIGHT, { roof: ROOF, under: NIGHT });
  const wall = E(LOBBY_FRONT[0][0]);
  for (const [a, c] of [[-616.86, -615.02], [-613.46, -611.61], [-610.05, -608.21], [-606.64, -604.8]]) { wall.glaze(a, c, 8, 9.14, { ...PANE, panes: 2, bars: [8.4] }); wall.rect(b.panel, a, c, 5.25, 7.94, NIGHT, 0.03); }
  for (const z of [-617.9, -614.3, -610.85, -607.4, -604.2]) { m.box(b.trim, [-89, z - 0.1, -88.72, z + 0.1], 4.7, 9.3, NIGHT); m.box(b.trim, [-88.8, z - 0.1, -86.7, z + 0.1], 8.98, 9.3, NIGHT, { under: NIGHT }); }
  const side = (i: number, from: number, to: number, panes: number) => { const [p, q] = [LOBBY_FRONT[i + 1], LOBBY_FRONT[i]], f = m.between(q, p), l = Math.hypot(q[0] - p[0], q[1] - p[1]); f.glaze(from, l - to, 5.11, 9.14, { ...PANE, panes, bars: [7.5] }); };
  side(0, 0.26, 0.18, 1); side(2, 0.12, 0.2, 1); side(3, 0.35, 0.05, 2);

  // Between the gyms: the way out to Lot W, the studio, the corridor and the third gym with the fitness centre
  white(box(MIDDLE), LINK_TOP, 4.9, false); white(box(LINK), LINK_TOP, 3.2);
  S(LINK[3]).glaze(-92.05, -89.55, 6.05, 7.95, { ...PANE, panes: 2, bars: [7] }); m.box(b.trim, [LINK[0] - 0.5, LINK[3] - 0.2, LINK[2] + 0.5, LINK[3] + 1.5], 9.1, 9.3, NIGHT, { roof: NIGHT, under: NIGHT });
  white(box(STUDIO), STUDIO_TOP, 3.9);
  for (const [a, c] of [[-88.17, -85.65], [-80.43, -77.59]]) S(STUDIO[3]).glaze(a, c, 4.31, 6.42, { ...PANE, panes: 2, bars: [4.8] });
  E(STUDIO[2]).glaze(-556.33, -550.65, 4.31, 6.39, { ...PANE, panes: 4, bars: [4.8] });
  white(box(CORRIDOR), CORRIDOR_TOP, 4.9);
  const hall = N(CORRIDOR[1]);
  for (const [a, c, panes] of [[-78.9, -77.83, 1], [-75.88, -73.6, 2], [-73.5, -69.03, 4], [-67.08, -62.7, 4], [-62.6, -60.23, 2], [-58.28, -52.67, 5]]) hall.glaze(a, c, 5.17, 8.28, { ...PANE, panes, bars: [5.7, 7.75] });
  brick(box(GYM3), GYM3_BRICK, FOOT - 0.5, false); m.box(b.panel, GYM3, GYM3_BRICK, GYM3_TOP, WHITE, { roof: ROOF, coping, rise: 0.12 });
  for (const f of [N(GYM3[1]), S(GYM3[3])]) for (const [a, c] of [[GYM3[0] + 0.25, GYM3[0] + 2.05], [GYM3[2] - 2.05, GYM3[2] - 0.25]]) f.glaze(a, c, 10.62, 13.56, { ...GREEN, panes: 1 });
  for (const f of [E(GYM3[2]), W(GYM3[0])]) for (const [a, c] of [[GYM3[1] + 0.25, GYM3[1] + 2.05], [GYM3[3] - 2.05, GYM3[3] - 0.25]]) f.glaze(a, c, 10.95, 13.56, { ...GREEN, panes: 1 });
  brick(box(FITNESS), FITNESS_TOP, FOOT - 0.5); brick(box(ANNEX), ANNEX_TOP, FOOT - 0.5);
  N(FITNESS[1]).glaze(-51.94, -37.95, 5.14, 8.63, { ...PANE, panes: 7, bars: [5.7, 7.8] });
  for (const [a, c] of [[-593.05, -588.55], [-582.09, -577.3], [-572.09, -567.25]]) E(FITNESS[2]).glaze(a, c, 5.11, 7.95, { ...PANE, panes: 3, bars: [5.65] });
  m.units(LINK_TOP, [[-85.5, -574, 5, 3, 1.7], [-81, -583, 2.4, 2.4, 0.9]], RIM); m.units(FITNESS_TOP, [[-52.6, -578, 3, 5, 1.8], [-45.6, -574.6, 4, 5, 2.4]], RIM);

  m.each(ICEFIELD, (f, at, y, door) => {
    if (door.width < 4) { opening(f, at, y, door); if (door.at[0] === LOBBY_FRONT[0][0]) f.w.slope(b.trim, at - 1.5, at + 1.5, [[2.6, 7.1], [2.6, 7.18], [0.02, 8.1], [0.02, 7.1]], NIGHT); return; }
    // Main doors: a pale frame before the glass, and lights above it
    const half = door.width / 2 + 0.2; for (const x of [at - half, at + half]) f.box(b.trim, x - 0.17, x + 0.17, y - 0.1, 7.5, 0.62, RIM); f.box(b.trim, at - half - 0.17, at + half + 0.17, 7.18, 7.5, 0.62, RIM);
    for (const s of [-1, 1]) f.door(at + s * 1.05, y, 2.05, { col: DARK, frame: DARK, h: 2.36 });
    f.glaze(at - door.width / 2, at + door.width / 2, 7.59, 9.22, { ...PANE, panes: 4, bars: [8.05] });
  });
  return [];
}
