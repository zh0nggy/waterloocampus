import type { Vec2 } from "@wc/shared";
import { HOUSES, TUTOR_EAVES as EAVES, TUTOR_RIDGE as RIDGE, TUTORS, YARD_LEVEL } from "../a19Plans";
import type { Obstacle } from "../collision";
import { DARK } from "./a04Walls";
import { addRail } from "./a05Homes";
import { color } from "./a05Shell";
import { COPING, edges, entrance, WHITE, type West } from "./a19Kit";
import { TUTOR_RING } from "../a19Plans";

// The Tutor's Houses (A19): five stepped brick houses under hipped roofs, with
// a stone lower floor that opens into fenced yards on the south side.

const BRICK = color(0x80563c), STONE = color(0x9a9890), ROOF = color(0x6a5c59), GLASS = color(0x55656c), FENCE = color(0xaaa294), CREAM = color(0xd8d2c4), DEEP = -7;

export function buildTutors(m: West): Obstacle[] {
  const { b } = m, obstacles: Obstacle[] = [], solid = (a: Vec2, c: Vec2, half: number, top: number) => { const l = Math.hypot(c[0] - a[0], c[1] - a[1]), u = (c[0] - a[0]) / l * half, v = (c[1] - a[1]) / l * half; obstacles.push({ footprint: [m.at(a[0] - v, a[1] + u), m.at(c[0] - v, c[1] + u), m.at(c[0] + v, c[1] - u), m.at(a[0] + v, a[1] - u)], maxY: m.floor + top }); };
  m.solid(b.brick, TUTOR_RING, DEEP, EAVES, BRICK, { roof: null });
  for (const { f, len } of edges(m, TUTOR_RING)) f.rect(b.panel, 0, len, DEEP, -0.12, STONE, 0.03);
  for (const h of HOUSES) {
    m.hip([h.x0, h.north, h.x1, h.south], EAVES, RIDGE, ROOF, 0.65, COPING);
    const mid = (h.x0 + h.x1) / 2, ridge = (h.north + h.south) / 2; m.post(mid + 1.2, ridge + 1.4, RIDGE - 1.1, RIDGE + 0.35, 0.09, DARK, 8);
    // Front: the door under a small roof, a window beside it and two above
    const front = m.face("N", h.north), back = m.face("S", h.south), other = h.door < mid ? h.x1 - 1.7 : h.x0 + 1.7, glazing = { panes: 2, frame: CREAM, glass: GLASS };
    front.row([other], 1.9, [0.95], 1.4, glazing, CREAM); front.row([h.x0 + 1.7, h.x1 - 1.7], 1.7, [3.9], 1.4, glazing, CREAM);
    front.box(b.trim, h.door - 0.95, h.door + 0.95, 2.6, 2.75, 1.05, WHITE);
    // Back: paired windows between piers on two floors, a door onto the deck and one into the yard
    const [d0, d1] = h.deck, [y0, y1] = h.yard, a = Math.max(h.x0 + 0.3, d0 + 0.2), c = Math.min(h.x1 - 0.3, d1 - 0.2), third = (c - a) / 3;
    for (const u of [a - 0.05, c + 0.05]) back.box(b.trim, u - 0.12, u + 0.12, 0, EAVES - 0.3, 0.12, CREAM);
    back.door(a + third * 0.6, 0.06, 1, { col: CREAM, h: 2.15, glass: 0.8 });
    back.glaze(a + third * 1.35, c - 0.25, 0.95, 2.35, { panes: 2, frame: CREAM, glass: GLASS }); back.glaze(a + 0.25, a + third * 1.35, 3.85, 5.3, { panes: 2, frame: CREAM, glass: GLASS }); back.glaze(a + third * 1.65, c - 0.25, 3.85, 5.3, { panes: 2, frame: CREAM, glass: GLASS });
    back.rect(b.trim, a, c, 2.75, 3.55, CREAM, 0.03);
    // Deck on posts with a dark rail
    const edge = h.south + 1.8, corners: [Vec2, Vec2, Vec2, Vec2] = [[d0, h.south], [d0, edge], [d1, edge], [d1, h.south]];
    m.box(b.trim, [d0, h.south, d1, edge], -0.2, 0.05, COPING, { roof: color(0x7d6a55), under: COPING });
    corners.slice(1).forEach((q, i) => { const p = corners[i]; addRail(b, m.at(...p), m.at(...q), m.floor + 0.05, m.floor + 0.05, 1.1, COPING, 0.8, 0.035); obstacles.push({ footprint: [m.at(p[0] - 0.05, p[1] - 0.05), m.at(p[0] + 0.05, p[1] + 0.05), m.at(q[0] + 0.05, q[1] + 0.05), m.at(q[0] - 0.05, q[1] - 0.05)], maxY: m.floor + 1.15, minY: m.floor - 0.2 } as Obstacle); });
    for (const u of [d0 + 0.12, d1 - 0.12]) m.post(u, edge - 0.12, YARD_LEVEL - 0.5, -0.2, 0.09, COPING, 6);
    // Fenced yard with a gate at its far end
    const far = h.south + 7, gate = (y0 + y1) / 2, runs: [Vec2, Vec2][] = [[[y0, h.south + 0.1], [y0, far]], [[y0, far], [gate - 0.6, far]], [[gate + 0.6, far], [y1, far]], [[y1, far], [y1, h.south + 0.1]]];
    for (const [p, q] of runs) {
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(l / 1.8)), spot = (k: number): Vec2 => [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n];
      for (let k = 0; k <= n; k++) { const s = spot(k), g = m.ground(...s) - m.terrain.parkingLift; if (k < n) { const e = spot(k + 1), g1 = m.ground(...e) - m.terrain.parkingLift, low = Math.min(g, g1), top = Math.max(g, g1) + 1.42, along = Math.abs(e[0] - s[0]) > Math.abs(e[1] - s[1]); m.box(b.panel, along ? [Math.min(s[0], e[0]), s[1] - 0.03, Math.max(s[0], e[0]), s[1] + 0.03] : [s[0] - 0.03, Math.min(s[1], e[1]), s[0] + 0.03, Math.max(s[1], e[1])], low - 0.15, top, FENCE, { roof: FENCE }); solid(s, e, 0.06, top); } m.box(b.trim, [s[0] - 0.05, s[1] - 0.05, s[0] + 0.05, s[1] + 0.05], g - 0.4, g + 1.52, DARK, { roof: DARK }); }
    }
  }
  // Windows in the east end. The west end is blank.
  m.face("E", HOUSES[4].x1).row([-291, -284.6], 1.3, [0.95, 3.9], 1.4, { panes: 2, frame: CREAM, glass: GLASS }, CREAM);
  m.each(TUTORS, (f, at, y, door) => { if (door.y === 0) f.door(at, y, door.width, { col: DARK, h: 2.15, glass: 0.4, frame: CREAM }); else entrance(f, at, y, door, { over: 0, frame: CREAM, h: 2.1 }); });
  return obstacles;
}
