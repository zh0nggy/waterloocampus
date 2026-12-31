import type { Vec2 } from "@wc/shared";
import { ATRIUM, ATRIUM_TOP, LINK, LINK_FROM, LINK_PIER, LINK_PIERS, LINK_TOP, OPENTEXT_1, OPENTEXT_2, OT1_BASE, OT1_LOWER, OT1_OVER, OT1_RING, OT1_SCREEN, OT1_SCREEN_TOP, OT1_TOP, OT2_BASE, OT2_FLOORS, OT2_OVER, OT2_RING, OT2_SCREEN, OT2_SCREEN_TOP, OT2_TOP, PORTAL, SOUTH_BOW, WEST_BOW, EAST_BOW, WEST_BOW_2, box } from "../a23Plans";
import type { Obstacle } from "../collision";
import { STEEL } from "./a04Walls";
import { color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { edges, GRAVEL, LINE, NIGHT, opening, SILVER, WHITE, type Park } from "./a23Kit";

// OpenText 1 and 2. White panels alternate with dark ribbon windows on the flat walls, while the bowed fronts are glass from
// the ground to the roof with a pale line at every transom. OpenText 1 has one storey more towards the pond.

const ROOF = color(0x8c8780), FAN = color(0x9da3a5), POT = color(0xd8d8d4), HEAD = 1.32;

/** Ribbon windows of one flat wall, a storey at a time from the roof down to the ground. */
function ribbons(f: Face, len: number, top: number, storey: number, floors: number[]): void {
  const { b } = f.m;
  for (const floor of floors) {
    const y1 = floor + storey - HEAD, low = Math.max(floor + 0.22, Math.max(f.base(0.6), f.base(len / 2), f.base(len - 0.6)) + 0.3); if (y1 - low < 0.7 || y1 > top) continue;
    f.glaze(0.02, len - 0.02, low, y1, { panes: Math.max(1, Math.round(len / 1.64)), bars: [low + (y1 - low) * 0.42], rim: 0, frame: color(0x3d4852), glass: NIGHT, out: -0.03 });
    for (const y of [low, y1]) f.rect(b.trim, 0, len, y - 0.05, y + 0.05, SILVER, 0.075);
  }
  // Joints between the panels
  for (let i = 1, n = Math.round(len / 6.55); i < n; i++) f.rect(b.trim, len * i / n - 0.03, len * i / n + 0.03, floors.length ? Math.max(f.base(len * i / n) + 0.02, floors[floors.length - 1] - 0.6) : 0, top - 0.02, SILVER, 0.02);
}
/** One flat pane of a bowed front. */
function pane(f: Face, len: number, from: number, top: number, step: number): void {
  const low = Math.max(from, Math.max(f.base(0.1), f.base(len / 2), f.base(len - 0.1)) + 0.12), bars: number[] = []; if (top - low < 0.4) return;
  f.glaze(0, len, low, top, { panes: Math.max(1, Math.round(len / 1.7)), rim: 0, frame: color(0x3d4852), glass: NIGHT, out: -0.03 });
  for (let y = top - step; y > low + 0.3; y -= step) bars.push(y);
  for (const y of bars) f.rect(f.m.b.trim, 0, len, y - 0.035, y + 0.035, LINE, 0.09);
}
/** Louvred wall round the plant on a roof, open above. */
function screen(m: Park, [a, b, c, d]: [number, number, number, number], y0: number, y1: number): void {
  for (const r of [[a, b, c, b + 0.25], [a, d - 0.25, c, d], [a, b, a + 0.25, d], [c - 0.25, b, c, d]] as [number, number, number, number][]) {
    m.box(m.b.panel, r, y0 - 0.1, y1, SILVER, { roof: SILVER });
    const long = r[2] - r[0] > r[3] - r[1]; for (let y = y0 + 0.4; y < y1 - 0.2; y += 0.42) { const o = 0.03; m.box(m.b.trim, long ? [r[0] - o, r[1] - o, r[2] + o, r[3] + o] : [r[0] - o, r[1], r[2] + o, r[3]], y, y + 0.08, STEEL, { roof: STEEL }); }
  }
}
const inBow = (line: Vec2[], p: Vec2, q: Vec2) => line.includes(p) && line.includes(q);

export function buildOpenText(one: Park, two: Park): Obstacle[] {
  const obstacles: Obstacle[] = [];
  // ---- OpenText 1 ----
  const S1 = (OT1_TOP) / 3, lift = [2, 1, 0].map(i => S1 * i);
  one.solid(one.b.panel, OT1_BASE, -5.6, ATRIUM_TOP, WHITE, { roof: null }); one.solid(one.b.panel, OT1_RING, ATRIUM_TOP, OT1_TOP, WHITE, { roof: ROOF, coping: WHITE, rise: 0.3 }); one.solid(one.b.panel, OT1_OVER, ATRIUM_TOP - 0.02, ATRIUM_TOP + 0.1, WHITE, { roof: null, under: WHITE });
  for (const { f, len, left, right } of edges(one, OT1_RING)) {
    if (inBow(WEST_BOW, left, right)) { pane(f, len, OT1_LOWER, OT1_TOP - 0.42, 1.04); f.rect(one.b.trim, 0, len, OT1_TOP - 0.42, OT1_TOP - 0.32, LINE, 0.09); }
    else if (inBow(SOUTH_BOW, left, right)) {
      const i = Math.min(SOUTH_BOW.indexOf(left), SOUTH_BOW.indexOf(right)), hall = i >= ATRIUM.from && i < ATRIUM.to;
      if (!hall) pane(f, len, 0, OT1_TOP - 0.42, 1.04); else pane(f, len, ATRIUM_TOP + 0.1, OT1_TOP - 0.42, 1.04);
    } else ribbons(f, len, OT1_TOP, S1, [...lift, OT1_LOWER]);
  }
  // White strips where the bows meet the flat walls
  for (const [line, i] of [[SOUTH_BOW, 0], [SOUTH_BOW, SOUTH_BOW.length - 1], [WEST_BOW, 0], [WEST_BOW, WEST_BOW.length - 1]] as const) { const [u, v] = line[i], y = Math.min(0, one.ground(u, v)) - 0.6; one.box(one.b.panel, [u - 0.2, v - 0.2, u + 0.2, v + 0.2], y, OT1_TOP + 0.3, WHITE, { roof: WHITE }); }
  // The hall behind white fins, with a canopy over its doors
  const back = OT1_BASE.slice(OT1_BASE.indexOf(SOUTH_BOW[ATRIUM.from]) + 1, OT1_BASE.indexOf(SOUTH_BOW[ATRIUM.to]));
  back.slice(1).forEach((q, i) => {
    const f = one.between(q, back[i]), len = Math.hypot(q[0] - back[i][0], q[1] - back[i][1]);
    f.glaze(0, len, i === 1 ? 3.1 : 0.1, ATRIUM_TOP, { panes: 2, bars: [3.4, 5.3, 7.2, 9.1], rim: 0, frame: SILVER, glass: NIGHT, out: -0.03 });
    for (const t of i === 1 ? [0.05, len - 0.05] : [len / 2]) f.box(one.b.trim, t - 0.16, t + 0.16, -0.4, ATRIUM_TOP, 0.7, WHITE, 0.3);
  });
  const mid = one.between(SOUTH_BOW[ATRIUM.to], SOUTH_BOW[ATRIUM.from]), wide = Math.hypot(SOUTH_BOW[ATRIUM.to][0] - SOUTH_BOW[ATRIUM.from][0], SOUTH_BOW[ATRIUM.to][1] - SOUTH_BOW[ATRIUM.from][1]);
  mid.box(one.b.trim, wide / 2 - 3.1, wide / 2 + 3.1, 3.1, 3.4, 2.56, WHITE, -0.3);
  one.each(OPENTEXT_1, (f, at, y, door) => opening(f, at, y, door, door.landing === 3 ? 0.4 : 0.55));
  screen(one, OT1_SCREEN, OT1_TOP, OT1_SCREEN_TOP);
  one.solid(one.b.roof, box([OT1_SCREEN[0] + 0.3, OT1_SCREEN[1] + 0.3, OT1_SCREEN[2] - 0.3, OT1_SCREEN[3] - 0.3]), OT1_TOP, OT1_TOP + 0.05, GRAVEL, { roof: GRAVEL });
  one.units(OT1_TOP + 0.05, [[0.5, -7.2, 13, 2.6, 1.9], [0.5, -1.2, 13, 2.6, 1.9], [0.5, 4.8, 13, 2.6, 1.9]], FAN); one.box(one.b.panel, [-3.2, 9, 3.4, 13], OT1_TOP, OT1_TOP + 3, WHITE, { roof: ROOF });
  for (const u of [-2.6, -0.2, 2.2]) one.post(u, 17.6, OT1_TOP, OT1_TOP + 1.9, 0.75, POT, 12);
  for (const [u, v] of [[14.5, -13], [-14.5, 13.4]]) one.box(one.b.glass, [u - 1.1, v - 1.7, u + 1.1, v + 1.7], OT1_TOP, OT1_TOP + 0.45, NIGHT, { roof: NIGHT });

  // ---- OpenText 2 ----
  const S2 = OT2_TOP / OT2_FLOORS, floors = Array.from({ length: OT2_FLOORS }, (_, i) => S2 * (OT2_FLOORS - 1 - i));
  two.solid(two.b.panel, OT2_BASE, -2, PORTAL.top, WHITE, { roof: null }); two.solid(two.b.panel, OT2_RING, PORTAL.top, OT2_TOP, WHITE, { roof: ROOF, coping: WHITE, rise: 0.3 }); two.solid(two.b.panel, OT2_OVER, PORTAL.top - 0.02, PORTAL.top + 0.1, WHITE, { roof: null, under: WHITE });
  for (const { f, len, left, right } of edges(two, OT2_RING)) {
    const east = inBow(EAST_BOW, left, right);
    if (east || inBow(WEST_BOW_2, left, right)) { const i = east ? Math.min(EAST_BOW.indexOf(left), EAST_BOW.indexOf(right)) : -1; pane(f, len, i === PORTAL.from ? PORTAL.top + 0.1 : 0, OT2_TOP - 0.42, 1.06); } else ribbons(f, len, OT2_TOP, S2, floors);
  }
  for (const line of [EAST_BOW, WEST_BOW_2]) for (const [u, v] of [line[0], line[line.length - 1]]) two.box(two.b.panel, [u - 0.18, v - 0.18, u + 0.18, v + 0.18], -1.5, OT2_TOP + 0.3, WHITE, { roof: WHITE });
  two.each(OPENTEXT_2, (f, at, y, door) => { opening(f, at, y, door, 0.7); if (door.out[0] > 0) f.box(two.b.trim, at - 1.85, at + 1.85, 3.0, 3.3, 3.2, WHITE, 0.1); else f.box(two.b.trim, at - 1.4, at + 1.4, 3.05, 3.2, 1.3, WHITE); });
  screen(two, OT2_SCREEN, OT2_TOP, OT2_SCREEN_TOP); two.solid(two.b.roof, box([OT2_SCREEN[0] + 0.3, OT2_SCREEN[1] + 0.3, OT2_SCREEN[2] - 0.3, OT2_SCREEN[3] - 0.3]), OT2_TOP, OT2_TOP + 0.05, GRAVEL, { roof: GRAVEL });
  for (const [a, b, c, d, h] of [[-5.6, -20, -2, -3, 2.3], [2.4, -18, 6.2, -4, 2.3], [-1.6, -20, 5, -17, 2.1], [-5.6, 4, -2.4, 21, 2.3], [-2, 7, 6, 10, 2.1], [0.6, 17, 6, 21, 2.2]]) two.plant([a, b, c, d], OT2_TOP, OT2_TOP + h, WHITE);
  two.units(OT2_TOP, [[1, -9.6, 3, 3, 1.6], [2, 13.6, 3.2, 3.2, 1.6]], FAN);

  // ---- The bridge between them ----
  const [a, b, c, d] = LINK; one.box(one.b.panel, LINK, LINK_FROM, LINK_TOP, WHITE, { roof: ROOF, coping: WHITE, rise: 0.12, under: SILVER });
  for (const f of [one.between([c, d], [c, b]), one.between([a, b], [a, d])]) f.glaze(0.35, d - b - 0.35, LINK_FROM + 1.05, LINK_TOP - 1.15, { panes: 13, bars: [LINK_FROM + 2.2], rim: 0.06, frame: SILVER, glass: NIGHT });
  for (const v of LINK_PIERS) {
    const p: [number, number, number, number] = [(a + c) / 2 - LINK_PIER[0] / 2, v - LINK_PIER[1] / 2, (a + c) / 2 + LINK_PIER[0] / 2, v + LINK_PIER[1] / 2], foot = Math.min(...box(p).map(([u, w]) => one.ground(u, w)));
    one.box(one.b.panel, p, foot - 0.6, LINK_FROM, WHITE, { roof: null }); obstacles.push(one.solidBetween(box(p), null, LINK_FROM));
  }
  return obstacles;
}
