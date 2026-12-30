import type { Vec2 } from "@wc/shared";
import { ARCH, EAVES, HIGH_DECK, LOW_DECK, MKV, MKV_COMMONS, MKV_EAST, MKV_FLOOR, MKV_FRONT, MKV_TOP, MKV_WEST, OVER_ARCH, STAIR_TOWER, TERRACES, TOWER_TOP, WELL } from "../a19Plans";
import { DARK, STEEL } from "./a04Walls";
import { addRail } from "./a05Homes";
import { color } from "./a05Shell";
import { edges, entrance, WHITE, type Edge, type West } from "./a19Kit";
import type { Face } from "./a14Kit";

// Mackenzie King Village (A19): a horseshoe of brick and cream siding five
// storeys high, closed in the south by the common rooms under their terraces.

const BRICK = color(0x8d4f3e), CREAM = color(0xcdc6b7), BAND = color(0x6d7482), ROOF = color(0x68625d), GLASS = color(0x51626e), VENT = color(0x7f8b90), DECK = color(0xc4baa8), PAVER = color(0x9b6a58), DEEP = -6;
const BASE = 2.25, FIRST = 3, RISE = 2.86, HIGH = 1.55, FLOORS = [0, 1, 2, 3].map(i => FIRST + i * RISE);

/** One window: a wide pane over two low vents. */
function sash(f: Face, at: number, y: number, width: number): void {
  const low = Math.max(y, f.base(at, 0.4) + 0.28); if (y + HIGH - low < 0.6) return;
  f.glaze(at - width / 2, at + width / 2, low, y + HIGH, { frame: WHITE, glass: GLASS, rim: 0.06, panes: width > 1.6 ? 2 : 1 });
  if (y + HIGH - low > 1.2) { f.rect(f.m.b.trim, at - width / 2, at + width / 2, low + 0.52, low + 0.6, WHITE, 0.11); f.rect(f.m.b.trim, at - 0.03, at + 0.03, low, low + 0.52, WHITE, 0.11); f.rect(f.m.b.trim, at - width / 2 + 0.04, at + width / 2 - 0.04, low + 0.03, low + 0.49, VENT, 0.08); }
}
/** A field of cream siding with two windows on every floor. */
function bay(f: Face, at: number, width: number, floors = FLOORS): void {
  const { b } = f.m, foot = Math.max(BASE, f.base(at) + 0.25);
  f.rect(b.siding, at - width / 2, at + width / 2, foot, EAVES, CREAM, 0.03); for (const y of floors) for (const s of [-1, 1]) sash(f, at + s * width * 0.235, y, 1.2);
}

function wing(m: West, ring: Vec2[], other: Vec2[]): void {
  const { b } = m;
  m.solid(b.brick, ring, DEEP, MKV_TOP, BRICK, { roof: ROOF });
  const within = (p: Vec2, r: Vec2[]) => r.some((q, i) => { const s = r[(i + 1) % r.length], l = Math.hypot(s[0] - q[0], s[1] - q[1]) || 1, t = ((p[0] - q[0]) * (s[0] - q[0]) + (p[1] - q[1]) * (s[1] - q[1])) / l; return t > -0.3 && t < l + 0.3 && Math.abs((p[0] - q[0]) * (s[1] - q[1]) - (p[1] - q[1]) * (s[0] - q[0])) / l < 0.7; });
  void other;
  for (const edge of edges(m, ring, MKV)) {
    const { f, len, left, right, beside, doors } = edge, mid: Vec2 = [(left[0] + right[0]) / 2, (left[1] + right[1]) / 2], returns = beside.every(l => l > 0.85 && l < 1.15), arch = within(left, OVER_ARCH) && within(right, OVER_ARCH) && len > 9 && mid[1] < -50;
    // Inside the way through, and inside the common rooms, the wall stays plain
    if (arch) continue;
    const court = mid[0] > -47 && mid[0] < 32 && mid[1] > -5 && mid[1] < 5, round = mid[1] > 18.6;
    if (!(returns && len > 4.4)) f.rect(b.trim, 0, len, EAVES, MKV_TOP + 0.02, BAND, 0.035);
    if (round) { f.rect(b.siding, 0, len, BASE, EAVES, CREAM, 0.03); continue; }
    if (len < 2.4) { if (len > 1.2 && len < 1.5) f.box(b.trim, len / 2 - 0.05, len / 2 + 0.05, 0, EAVES, 0.12, VENT); continue; }
    if (stairs(edge)) { stairBay(f, len, doors.length > 0 || Math.abs(mid[0] + 59.17) < 0.1); continue; }
    if (returns && len > 4.4) {
      // Brick bay that stands forward: a wide window on every floor, the upper ones in a strip of siding
      const at = len / 2, foot = f.base(at) + 0.2;
      if (!court) { f.rect(b.siding, at - 1.22, at + 1.22, FLOORS[1] - 0.45, MKV_TOP - 0.03, CREAM, 0.03); for (const y of [FLOORS[0] - 0.5, FLOORS[1] - 0.95]) if (y > foot) f.box(b.trim, 0.05, len - 0.05, y, y + 0.12, 0.09, CREAM); }
      for (const y of FLOORS) sash(f, at, y, 2.05);
      if (foot < 0.9 && !doors.length) sash(f, at, 0.05 + MKV_FLOOR + 0.75, 1.9);
      continue;
    }
    const count = len > 7 ? 2 : 1, wide = Math.min(3.8, len / count - 0.55), gap = count === 2 ? 1.25 : 0, floors = court ? FLOORS.slice(1) : FLOORS;
    for (let i = 0; i < count; i++) bay(f, count === 1 ? len / 2 : len / 2 + (i - 0.5) * (wide + gap), wide, floors);
    if (count === 2) f.box(b.trim, len / 2 - 0.05, len / 2 + 0.05, Math.max(0, f.base(len / 2)), EAVES, 0.13, VENT);
  }
}
const stairs = ({ len, beside, left, right }: Edge): boolean => len > 5.5 && len < 7 && beside.some(l => l > 1.6 && l < 2.7) && Math.abs(left[1] - right[1]) + Math.abs(left[0] - right[0]) > 5;
/** Two tall strips of dark glass beside a brick pier, under a band. */
function stairBay(f: Face, len: number, entry: boolean): void {
  const { b } = f.m, low = entry ? 2.6 : Math.max(1.2, f.base(len / 2) + 0.5);
  for (const s of [-1, 1]) { const at = len / 2 + s * 1.25; f.glaze(at - 0.95, at + 0.95, low, EAVES - 0.25, { panes: 2, bars: Array.from({ length: 8 }, (_, i) => low + (EAVES - 0.25 - low) * (i + 1) / 9), frame: DARK, glass: GLASS }); }
  f.box(b.brick, len / 2 - 0.25, len / 2 + 0.25, low - 0.1, EAVES, 0.12, BRICK);
}

export function buildMkv(m: West): void {
  const { b } = m;
  wing(m, MKV_WEST, MKV_EAST); wing(m, MKV_EAST, MKV_WEST);
  // Rooms over the way through the north wing
  m.solid(b.brick, OVER_ARCH, ARCH, MKV_TOP, BRICK, { roof: ROOF, under: CREAM });
  for (const { f, len } of edges(m, OVER_ARCH)) if (len < 7) { f.rect(b.trim, 0, len, EAVES, MKV_TOP + 0.02, BAND, 0.05); f.rect(b.siding, 0.95, len - 0.95, ARCH + 0.45, EAVES, CREAM, 0.05); for (const y of FLOORS.slice(1)) for (const s of [-0.95, 0.95]) sash(f, len / 2 + s, y, 1.2); }

  // Stair tower at the east entrance
  m.solid(b.brick, STAIR_TOWER, DEEP, TOWER_TOP, BRICK, { roof: ROOF, coping: BAND, rise: 0.2 });
  for (const { f, len, left, right } of edges(m, STAIR_TOWER)) if (len > 3.1 && Math.min(left[0], right[0]) > 41) f.glaze(len / 2 - 1.05, len / 2 + 1.05, f.base(len / 2) + 0.55, TOWER_TOP - 0.7, { panes: 2, bars: Array.from({ length: 10 }, (_, i) => 1 + i * 1.5), frame: WHITE, glass: GLASS });

  // Stair heads and equipment on the roof
  const top = MKV_TOP;
  for (const box of [[-57.4, -5.6, -50.2, 1.6], [2, -65.4, 8.6, -58.4], [33.4, -18.6, 40.2, -11.6]] as [number, number, number, number][]) m.box(b.panel, box, top, top + 1.5, STEEL, { roof: CREAM, coping: BAND, rise: 0.15 });
  m.box(b.panel, [28.6, -30.4, 31.4, -21.4], top, top + 0.5, STEEL, { roof: DARK }); for (let i = 0; i < 4; i++) m.post(30, -29.2 + i * 2.2, top + 0.5, top + 0.75, 0.75, DARK, 12);
  for (const [u, v] of [[-53, -26], [-50, 9], [-36, -47], [12, -59], [23, -44]] as Vec2[]) m.box(b.panel, [u - 0.6, v - 0.6, u + 0.6, v + 0.6], top, top + 0.45, CREAM, { roof: STEEL });

  commons(m);
  m.each(MKV, (f, at, y, door) => {
    if (door.plain) { entrance(f, at, y, door); if (door.at[0] < 0) f.louver(5.2, 7.2, y + 0.3, y + 2.2); return; }
    // The main entrance: a glazed screen under a white canopy on two posts
    const half = 1.85;
    f.rect(b.panel, at - half, at + half, y - 0.3, y + 3.1, WHITE, 0.04);
    for (const s of [-1, 1]) f.glaze(at + s * 1.48 - 0.28, at + s * 1.48 + 0.28, y + 0.12, y + 2.85, { bars: [y + 2.3], frame: WHITE, glass: GLASS, out: 0.03 }); entrance(f, at, y, door, { frame: WHITE });
    f.box(b.panel, at - 2.6, at + 2.6, y + 3, y + 3.28, 2.5, WHITE);
  });
  for (const s of [-2.25, 2.25]) { const [u, v] = [46.66 + 0.938 * 2.2 + 0.347 * s, -1.62 - 0.347 * 2.2 + 0.938 * s]; m.post(u, v, MKV_FLOOR - 0.5, MKV_FLOOR + 3.02, 0.11, WHITE, 10); }
}

function commons(m: West): void {
  const { b } = m, wall = { coping: CREAM, rise: 0.12, roof: DECK };
  for (const r of TERRACES.low) m.box(b.brick, r, DEEP, LOW_DECK, BRICK, { roof: DECK });
  m.solid(b.brick, [[29.6, -4.22], [29.6, 3.56], [32.5, 3.56]], DEEP, LOW_DECK, BRICK, { roof: DECK });
  m.box(b.brick, TERRACES.high, DEEP, HIGH_DECK, BRICK, wall); m.solid(b.brick, TERRACES.front, DEEP, HIGH_DECK, BRICK, wall);
  // Darker paving laid in a cross over the raised terraces, and the steps between the levels
  for (const [a, c] of [[-38.54, -19.17], [0.2, 19.14]]) { const mid = (a + c) / 2; m.box(b.panel, [a + 0.4, -0.7, c - 0.4, 0.5], HIGH_DECK - 0.05, HIGH_DECK + 0.03, PAVER, { roof: PAVER }); m.box(b.panel, [mid - 0.6, -5, mid + 0.6, 4.3], HIGH_DECK - 0.05, HIGH_DECK + 0.035, PAVER, { roof: PAVER }); }
  for (const [foot, head] of [[-40.94, -38.54], [-16.77, -19.17], [-2.2, 0.2], [21.54, 19.14]]) for (let i = 0; i < 7; i++) { const a = foot + (head - foot) * i / 7, y = LOW_DECK + (HIGH_DECK - LOW_DECK) * (i + 1) / 8; m.box(b.panel, [Math.min(a, head), -1.38, Math.max(a, head), 1.24], LOW_DECK - 0.05, y, DECK, { roof: DECK }); }
  // Rails round the terraces and along their steps
  const rail = (y: number, ...line: Vec2[]) => line.slice(1).forEach((q, i) => addRail(b, m.at(...line[i]), m.at(...q), m.floor + y, m.floor + y, 1.07, STEEL, 1.4, 0.03));
  rail(LOW_DECK, [-45.7, 4.1], [-38.6, 4.1]); rail(LOW_DECK, [-45.7, -4.75], [-38.6, -4.75]);
  rail(LOW_DECK, [-19.1, -4.55], [WELL[0] - 0.12, -4.55], [WELL[0] - 0.12, WELL[3] + 0.12], [WELL[2] + 0.12, WELL[3] + 0.12], [WELL[2] + 0.12, -4.55], [0.1, -4.55]); rail(LOW_DECK, [-19.1, 3.62], [0.1, 3.62]); rail(LOW_DECK, [19.2, 3.45], [32.2, 3.45]); rail(LOW_DECK, [19.2, -4.1], [29.6, -4.1]);
  rail(HIGH_DECK, [-19.27, 1.3], [-19.27, 4.7], [-38.44, 4.7], [-38.44, 1.3]); rail(HIGH_DECK, [-38.44, -1.45], [-38.44, -5.5], [-19.27, -5.5], [-19.27, -1.45]);
  rail(HIGH_DECK, [0.3, 1.3], ...[...MKV_FRONT].reverse().map(([u, v]): Vec2 => [Math.max(0.3, Math.min(19.04, u)), v - 0.12]), [19.04, 1.3]); rail(HIGH_DECK, [0.3, -1.45], [0.3, -5.43], [19.04, -5.43], [19.04, -1.45]);

  // The south front: tall glass below the raised terraces, windows between piers below the lower ones
  const y0 = MKV_FLOOR + 0.3, tall = m.face("S", 4.83);
  for (let u = -38.1; u < -19.5; u += 3.13) tall.glaze(u, u + 2.85, y0, HIGH_DECK - 0.6, { panes: 2, bars: [2.05], frame: WHITE, glass: GLASS });
  for (const { f, len, left, right } of edges(m, TERRACES.front)) if (Math.min(left[1], right[1]) > 4) f.glaze(0.1, len - 0.1, y0, HIGH_DECK - 0.6, { panes: 2, bars: [2.05], frame: WHITE, glass: GLASS });
  const low = m.face("S", 3.73), east = m.face("S", 3.56), west = m.between([-45.9, 4.21], [-38.54, 4.21]);
  for (const [a, c] of [[-18.7, -17], [-12.9, -9.4], [-8.7, -5.2], [-4.5, -1]]) low.glaze(a, c, y0 + 0.5, LOW_DECK - 0.5, { panes: Math.round((c - a) / 1.15), frame: WHITE, glass: GLASS }); for (const u of [20.1, 24, 27.9]) east.glaze(u, u + 3, y0 + 0.5, LOW_DECK - 0.5, { panes: 3, frame: WHITE, glass: GLASS }); for (const t of [0.7, 4]) west.glaze(t, t + 2.7, y0 + 0.5, LOW_DECK - 0.5, { panes: 2, frame: WHITE, glass: GLASS });
  // The court side stands only a little above the lawn
  for (const [line, a, c] of [[-5.63, -37.9, -19.8], [-5.55, 0.9, 18.5]]) { const f = m.face("N", line), n = 6, w = (c - a) / n; for (let i = 0; i < n; i++) f.row([a + (i + 0.5) * w], w - 0.5, [3], 0.8, { panes: 2, frame: WHITE, glass: GLASS }); }

  // West entrance: a glazed recess behind the wing, doors, and a white canopy on posts
  m.each(MKV_COMMONS, (f, at, y, door) => {
    const half = door.at[0] < -50 ? 2.6 : 1.75;
    f.rect(b.panel, at - half, at + half, y - 0.3, y + 3, WHITE, 0.045);
    for (const s of [-1, 1]) f.glaze(at + s * (1.22 + half) / 2 - (half - 1.42) / 2, at + s * (1.22 + half) / 2 + (half - 1.42) / 2, y + 0.12, y + 2.8, { bars: [y + 2.3], frame: WHITE, glass: GLASS, out: 0.03 });
    entrance(f, at, y, door, { frame: WHITE });
    f.box(b.panel, at - half - 0.2, at + half + 0.2, y + 2.98, y + 3.2, half > 2 ? 2.7 : 1.3, WHITE);
  });
  for (const v of [-4.2, 0.2]) m.post(-61.6, v, MKV_FLOOR - 0.5, MKV_FLOOR + 3, 0.1, WHITE, 10);
  // Glass doors at the foot of the stair from the courtyard
  const back = m.face("N", WELL[3]), u = (WELL[0] + WELL[2]) / 2; entranceAtWell(back, u);
}
function entranceAtWell(f: Face, u: number): void { f.door(u, MKV_FLOOR, 1.9, { col: WHITE, frame: WHITE, h: 2.3 }); f.glaze(u - 0.95, u + 0.95, MKV_FLOOR + 2.5, LOW_DECK - 0.25, { panes: 2, frame: WHITE, glass: GLASS }); }
