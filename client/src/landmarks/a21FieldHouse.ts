import { FH, FH_PLINTH, FH_TOP, FIELD_HOUSE, GOLD as BLOCK_BOX, GOLD_NICHE, GOLD_TOP, PRESS, PRESS_BOX, PRESS_TOP } from "../a21Plans";
import type { Vec2 } from "@wc/shared";
import { DARK, type Glazing } from "./a04Walls";
import { BLOCK, type Court, GOLD, NIGHT, opening, PALE_GLASS, RIM, ROOF, TAUPE, TEAL, WHITE } from "./a21Kit";

// The Field House: a tall hall of ribbed metal with a band of green glass over a pale one towards the field, and the gold
// block with the entrance at its corner. The hut for the press stands behind the grandstand.

const BASE = -1, PANE: Glazing = { frame: RIM, glass: PALE_GLASS, rim: 0.05 };
export function buildFieldHouse(m: Court): void {
  const { b } = m, [x0, z0, x1, z1] = FH, [g0, h0, g1, h1] = BLOCK_BOX, n = GOLD_NICHE;
  m.box(b.panel, FH, BASE, FH_PLINTH, BLOCK, { roof: null }); m.box(b.siding, FH, FH_PLINTH, FH_TOP, TAUPE, { roof: ROOF, coping: RIM, rise: 0.14 });
  const S = m.face("S", z1), N = m.face("N", z0), E = m.face("E", x1), G = m.face("S", h1), east = m.face("E", g1);
  // Slim ribs give the metal its lines
  for (const f of [S, N]) for (let x = x0 + 3; x < x1 - 1; x += 3.6) f.box(b.trim, x - 0.03, x + 0.03, FH_PLINTH, 20.4, 0.05, TAUPE);
  E.rect(b.siding, z0, z1, FH_PLINTH, 20.6, WHITE, 0.02);
  // Towards the field
  S.glaze(-281.9, -275.9, FH_PLINTH - 0.05, 7.87, { frame: RIM, glass: NIGHT, panes: 2, bars: [5], out: 0.07 }); S.glaze(-275.5, -225.6, 5.2, 7.87, { frame: RIM, glass: NIGHT, panes: 28, out: 0.07 }); S.rect(b.panel, -275.5, -225.6, FH_PLINTH - 0.05, 5.2, NIGHT, 0.07);
  S.box(b.panel, -268.4, -263.9, 9.67, 19.16, 0.09, NIGHT); S.box(b.panel, -259.5, -179.3, 15.43, 18.3, 0.08, WHITE); S.glaze(-259.5, -179.3, 18.34, 20.26, { frame: RIM, glass: TEAL, panes: 49, out: 0.07 });
  // The long window to the north, and those of the east wall
  N.glaze(-277.1, -186.5, 9.42, 13.33, { ...PANE, panes: 54, bars: [11.1], out: 0.07 });
  E.glaze(-647.2, -640.3, 9.42, 13.33, { ...PANE, panes: 5, bars: [11.1], out: 0.08 }); E.glaze(-603.6, -599.4, 10.09, 17.53, { ...PANE, panes: 2, bars: [14.4], out: 0.08 }); E.glaze(-598, -592.7, 16.5, 18.45, { ...PANE, panes: 3, bars: [17.4], out: 0.08 });

  // Gold block. Below the lintel its front stands back at the doors
  const open: Vec2[] = [[g0, h0], [g1, h0], [g1, h1], [n.x1, h1], [n.x1, h1 - n.deep], [n.x0, h1 - n.deep], [n.x0, h1], [g0, h1]];
  m.solid(b.panel, open, BASE, n.top, GOLD, { roof: null }); m.box(b.panel, BLOCK_BOX, n.top, GOLD_TOP, GOLD, { roof: ROOF, coping: RIM, rise: 0.2, under: GOLD });
  east.rect(b.panel, h0 - 0.03, h1, 3.3, GOLD_TOP - 0.02, WHITE, 0.03); m.face("N", h0).rect(b.panel, x1 - 0.05, g1 + 0.03, 3.3, GOLD_TOP - 0.02, WHITE, 0.03);
  G.glaze(-179.1, -176.4, 4.25, 15.85, { ...PANE, frame: DARK, panes: 2, bars: [7.05, 10.05, 13.65], out: 0.02 }); east.glaze(-592.5, -590, 4.6, 15.85, { ...PANE, frame: DARK, panes: 2, bars: [7.05, 10.05, 13.65], out: 0.04 });
  m.face("W", g0).glaze(-590.7, -588.6, 5.2, 8.3, { ...PANE, panes: 2, out: 0.02 }); m.face("N", h0).glaze(-178.2, -174.2, 5.27, 8.32, { ...PANE, panes: 2, out: 0.04 });
  const back = m.face("S", h1 - n.deep), mid = (n.x0 + n.x1) / 2;
  for (const [a, c] of [[n.x0 + 0.08, mid - 1.2], [mid + 1.2, n.x1 - 0.08]]) back.glaze(a, c, 4.3, 6.7, { ...PANE, frame: DARK, panes: 2, bars: [5] });
  m.each(FIELD_HOUSE, (f, at, y, door) => { if (door.at[0] === x1) f.shutter(at - door.width / 2, at + door.width / 2, y, y + 4.5, RIM); else opening(f, at, y, door); });
  m.units(FH_TOP, [[-272, -629, 3, 2, 1.1], [-240, -636, 3, 2, 1.1], [-206, -629, 3, 2, 1.1]], RIM);

  const [p0, q0, p1, q1] = PRESS; m.box(b.panel, PRESS, BASE, PRESS_TOP, NIGHT, { roof: ROOF, coping: RIM, rise: 0.1 });
  m.face("S", q1).glaze(p0 + 0.3, p1 - 0.3, 5, 6.4, { ...PANE, panes: 3 }); for (const f of [m.face("W", p0), m.face("E", p1)]) f.glaze(q0 + 1.2, q1 - 0.4, 5, 6.4, { ...PANE, panes: 2 });
  m.each(PRESS_BOX, (f, at, y, door) => opening(f, at, y, door));
}
