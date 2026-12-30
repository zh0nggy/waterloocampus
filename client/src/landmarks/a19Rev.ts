import type { Vec2 } from "@wc/shared";
import { BRIDGE_GATE, BRIDGE_HALF, BRIDGE_LENGTH, BRIDGE_LINE, BRIDGE_ROOF, BRIDGE_ROOM, BRIDGE_SPAN, bridgeAt, bridgeRing, COMMONS as C, NORTH, REV_COMMONS, REV_FLOOR as F0, REV_HEAD, REV_NORTH, REV_SOUTH, SOUTH } from "../a19Plans";
import { DARK, STEEL } from "./a04Walls";
import { color, type Side } from "./a05Shell";
import { DOORS } from "../a19Site";
import { clear, COPING, edges, entrance, FRAME, PALE, WHITE, type West } from "./a19Kit";
import type { Accum } from "./eastShared";

// Ron Eydt Village (A19): two quads of brick wings with bands of windows, the
// commons between them and the glazed bridge over Laurel Creek.

const BRICK = color(0x95594a), ROOF = color(0x6b6560), DARK_ROOF = color(0x4d4a49), GLASS = color(0x5a6a72), BLIND = color(0xb9b7a8), CAP = color(0xc9c2b4), DEEP = -5;

/** West ends of the two transformers on the lawn north of the commons, whose south sides stand at `v` = -65.6. */
export const TRANSFORMERS = [11.4, 14];
/** Inner corners where a drive ends: the slanted wall with the doors, and the ends of both walls beside it. */
const CORNERS: Record<string, { a: Vec2; b: Vec2; left: Vec2; right: Vec2 }> = {
  [REV_NORTH]: { a: [44.56, -67.17], b: [48.56, -63.19], left: [44.56, -95.92], right: [77.11, -63.19] }, [REV_SOUTH]: { a: [-33.45, 63.58], b: [-29.44, 67.63], left: [-62.04, 63.58], right: [-29.44, 96.42] },
};
/** How far the canopy reaches along the walls from the corner. */
const REACH = 3.3;

/** A quad: bands of windows on the long walls, blank corners, and doors at the ends of the stairs. */
export function buildQuad(m: West, id: string, parts: [Vec2[], number][], pitch: number): void {
  const { b } = m;
  parts.forEach(([ring, top], part) => {
    m.solid(b.brick, ring, DEEP, top, BRICK, { roof: ROOF, coping: COPING, rise: 0.22 });
    const step = part === 1 ? pitch + 0.2 : pitch, heads = [0, 1, 2].map(i => top - 0.72 - i * step);
    for (const { f, len, left, right, doors } of edges(m, ring, id)) {
      const straight = Math.abs(left[0] - right[0]) < 0.3 || Math.abs(left[1] - right[1]) < 0.3;
      // Where two parts meet there is no wall
      const inner = parts.some(([other], k) => k !== part && [left, right].every(p => other.some((q, i) => { const r = other[(i + 1) % other.length], l = Math.hypot(r[0] - q[0], r[1] - q[1]), t = ((p[0] - q[0]) * (r[0] - q[0]) + (p[1] - q[1]) * (r[1] - q[1])) / l; return t > -0.1 && t < l + 0.1 && Math.abs((p[0] - q[0]) * (r[1] - q[1]) - (p[1] - q[1]) * (r[0] - q[0])) / l < 0.1; })));
      if (inner) continue;
      // Beside the yards the ground floor has common rooms, with wide windows between piers
      const corner = CORNERS[id], meets = (p: Vec2, q: Vec2) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05, room = [[corner.a, corner.left], [corner.b, corner.right]].map(([p, q]) => meets(left, p) && meets(right, q) ? 1 : meets(right, p) && meets(left, q) ? -1 : 0).find(k => k) ?? 0, ROOMS = 4, WIDE = 4, first = REACH + 0.5;
      if (room) {
        const t = (d: number) => room > 0 ? d : len - d, y1 = heads[2] + 0.1;
        for (let k = 0; k <= ROOMS; k++) { const at = t(first + k * WIDE), y0 = f.base(at, 0.3) - 0.5; pier(f, at, y0, y1 + 0.3, 0.5); }
        for (let k = 0; k < ROOMS; k++) { const [a, c] = [t(first + k * WIDE + 0.4), t(first + (k + 1) * WIDE - 0.4)].sort((p, q) => p - q), low = Math.max(y1 - 2.1, f.base(a, 0.4) + 0.4, f.base(c, 0.4) + 0.4); f.glaze(a, c, low, y1, { panes: 2, bars: [low + 0.6], frame: FRAME, glass: GLASS }); f.box(b.trim, a - 0.06, c + 0.06, low - 0.16, low - 0.04, 0.1, CAP); }
      }
      const taken: [number, number] | undefined = room ? [first + ROOMS * WIDE + 0.5, len - 0.95] : undefined;
      if (straight && len > 10) heads.forEach((head, i) => {
        const runs = i === 2 && taken ? [(room > 0 ? taken : [len - taken[1], len - taken[0]]) as [number, number]] : clear(0.95, len - 0.95, i === 2 ? doors : []);
        for (const [a, c] of runs) {
          const low = Math.max(head - 1.42, ...[a, (a + c) / 2, c].map(t => f.base(t, 0.4) + 0.3)), n = Math.max(1, Math.round((c - a) / 1.55)); if (head - low < 0.7) continue;
          f.glaze(a, c, low, head, { panes: n, frame: FRAME, glass: GLASS });
          // Blinds drawn down in some of the rooms
          for (let k = 0; k < n; k++) if ((k * 7 + i * 5 + Math.round(len)) % 4 === 0) f.rect(b.trim, a + (c - a) * k / n + 0.05, a + (c - a) * (k + 1) / n - 0.05, head - 0.62, head - 0.03, BLIND, 0.085);
          f.box(b.trim, a - 0.1, c + 0.1, low - 0.17, low - 0.05, 0.1, FRAME);
        }
      });
      // Slits of glass light the stairs
      else if (!straight && len > 1.9 && len < 2.6 && !doors.length) f.glaze(len / 2 - 0.22, len / 2 + 0.22, Math.max(heads[2] - 1.4, f.base(len / 2) + 0.4), top - 0.7, { frame: DARK, glass: GLASS, bars: [heads[1] - 1.9, heads[0] - 1.9] });
      for (const at of doors) if (!(straight && len > 10) && !DOORS.some(d => d.b === id && d.corner && Math.hypot(d.at[0] - left[0], d.at[1] - left[1]) < len + 0.1 && Math.hypot(d.at[0] - right[0], d.at[1] - right[1]) < len + 0.1)) f.glaze(at - 0.6, at + 0.6, top - 2.25, top - 0.8, { frame: FRAME, glass: GLASS });
    }
  });
  m.each(id, (f, at, y, door) => entrance(f, at, y, door, { over: 0, frame: DARK }));
  // Flat dark canopy across the corner where the drive ends, between two short walls of brick
  {
    const { a, b: c, left, right } = CORNERS[id], along = (p: Vec2, q: Vec2): Vec2 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + (q[0] - p[0]) / l * REACH, p[1] + (q[1] - p[1]) / l * REACH]; };
    const p = along(a, left), q = along(c, right), l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l, y = m.between([(a[0] + c[0]) / 2 - u, (a[1] + c[1]) / 2 - v], [(a[0] + c[0]) / 2 + u, (a[1] + c[1]) / 2 + v]).base(1);
    m.solid(b.panel, [p, q, c, a], y + 2.7, y + 3.05, DARK, { roof: DARK_ROOF, under: DARK });
    // They stand under its front edge, away from the doors
    for (const s of [0.25, l - 1.75]) { const wall: Vec2[] = [[s, 0.1], [s + 1.5, 0.1], [s + 1.5, 0.38], [s, 0.38]].map(([t, d]): Vec2 => [p[0] + u * t - v * d * Math.sign(turnOf(p, q, a)), p[1] + v * t + u * d * Math.sign(turnOf(p, q, a))]); m.solid(b.brick, wall, y - 1, y + 2.7, BRICK, { roof: null }); m.posts.push({ footprint: wall.map(k => m.at(...k)), maxY: m.floor + y + 2.7 }); }
  }
  // Hatches and vents on the roof
  const spots: [number, number, number][] = id === REV_NORTH ? [[-22, -90, 0], [0, -101, 0], [38, -80, 1], [62, -57, 1], [68, -10, 2], [50, 3, 2]] : [[-50, -2, 0], [-68, 14, 0], [-60, 45, 1], [-23, 80, 1], [37, 90, 2], [20, 101, 2]];
  for (const [u, v, part] of spots) { const top = parts[part][1]; m.box(b.panel, [u - 0.6, v - 0.45, u + 0.6, v + 0.45], top, top + 0.32, PALE, { roof: STEEL }); m.post(u + 1.6, v, top, top + 0.5, 0.08, STEEL, 8); }
}

export function buildRev(m: West): void {
  buildQuad(m, REV_NORTH, NORTH, 2.55);
  buildQuad(m, REV_SOUTH, SOUTH, 2.3);
  buildCommons(m);
  buildBridge(m);
}

/** On which side of a line a point lies. */
const turnOf = (p: Vec2, q: Vec2, a: Vec2): number => (q[0] - p[0]) * (a[1] - p[1]) - (q[1] - p[1]) * (a[0] - p[0]);
/** A pier with a pale cap that stands proud of the wall. */
const pier = (f: ReturnType<West["face"]>, at: number, y0: number, y1: number, wide = 0.55, deep = 0.32) => { const { b } = f.m; f.box(b.brick, at - wide / 2, at + wide / 2, y0, y1, deep, BRICK); f.box(b.trim, at - wide / 2 - 0.05, at + wide / 2 + 0.05, y1, y1 + 0.2, deep + 0.06, CAP); };

function buildCommons(m: West): void {
  const { b } = m;
  m.solid(b.brick, C.north, DEEP, C.northTop, BRICK, { roof: DARK_ROOF, coping: CAP, rise: 0.14 });
  m.solid(b.brick, C.west, DEEP, C.westTop, BRICK, { roof: ROOF, coping: COPING, rise: 0.2 });
  m.box(b.brick, C.dining, DEEP, C.diningTop, BRICK, { roof: ROOF, coping: COPING, rise: 0.2 });
  m.box(b.brick, C.front, DEEP, C.frontTop, BRICK, { roof: ROOF, coping: COPING, rise: 0.24 });
  m.box(b.brick, C.east, DEEP, C.lowTop, BRICK, { roof: DARK_ROOF, coping: COPING, rise: 0.12 }); m.box(b.brick, C.neck, DEEP, C.lowTop, BRICK, { roof: DARK_ROOF });
  // Deck with the fans between the taller blocks
  const [p0, q0, p1] = C.plant, deck = C.diningTop + 0.02;
  m.box(b.panel, [p0, q0 + 1, p1, q0 + 5.2], deck, deck + 0.24, STEEL, { roof: DARK_ROOF });
  for (let i = 0; i < 5; i++) m.post(p0 + 1.3 + i * 2, q0 + 3.1, deck + 0.24, deck + 0.56, 0.72, DARK, 14);
  for (const [u, v, w, top] of [[-2, -26, 1.5, C.westTop], [1.6, -26, 1.5, C.westTop], [14, -15, 0.8, C.diningTop], [-8, -54, 0.9, C.northTop], [10, -54, 0.9, C.northTop]] as const) m.box(b.panel, [u - w, v - w * 0.8, u + w, v + w * 0.8], top, top + 0.3, PALE, { roof: GLASS });
  m.box(b.panel, [0, -51, 5.4, -48.6], C.northTop, C.northTop + 0.7, CAP, { roof: GLASS });

  // Ground floor: every run of windows with its panes, and piers at its ends
  const runs: [Side, number, number, number, number][] = [
    ["N", -60.35, -15.41, -11.32, 3], ["N", -60.35, -0.15, 0.91, 1], ["N", -60.35, 8.66, 15.46, 4], ["N", -43.87, 19.8, 24.1, 3],
    ["E", 24.98, -43.2, -39.23, 3], ["E", 24.98, -38.76, -34.78, 3], ["E", 24.98, -29.72, -25.85, 3], ["E", 24.98, -25.38, -21.22, 3], ["N", -20.87, 27.24, 31.85, 3], ["N", -20.87, 33.7, 36.94, 2],
    ["E", 37.68, -20.48, -16.87, 2], ["E", 37.68, -16.52, -12.91, 2], ["E", 37.68, -12.56, -8.95, 2], ["S", -8.12, 33.5, 37.1, 2], ["E", 30.21, -7.5, -4.1, 2],
    ["W", -6.04, -27.19, -16.08, 6], ["W", -9.14, -34.43, -28.99, 3], ["W", -12.12, -42.94, -36.23, 4], ["W", -14.78, -49.63, -45.1, 3], ["W", 3.09, -4.1, 1.98, 3], ["W", 0.06, -11.65, -5.9, 3],
  ];
  for (const [side, line, a, c, panes] of runs) {
    const f = m.face(side, line), low = Math.max(F0 + 0.72, f.base(a, 0.5) + 0.35, f.base(c, 0.5) + 0.35); if (REV_HEAD - 0.35 - low < 0.6) continue;
    f.glaze(a, c, low, REV_HEAD - 0.3, { panes, frame: FRAME, glass: GLASS }); f.box(b.trim, a - 0.08, c + 0.08, low - 0.16, low - 0.05, 0.1, CAP);
  }
  // Piers with pale caps along the courtyard, under a dark fascia
  const yard = m.face("E", 24.98); for (const v of [-43.55, -39, -34.55, -29.95, -25.6, -21.05]) pier(yard, v, -1.2, C.northTop - 0.5, 0.4);
  yard.rect(b.trim, -43.87, -20.87, C.northTop - 0.32, C.northTop + 0.02, DARK, 0.03);
  const dining = m.face("E", 37.68); for (const v of [-20.62, -16.7, -12.74, -8.4]) pier(dining, v, -1.2, REV_HEAD, 0.4);
  // Upper floor
  const up = (side: Side, line: number, a: number, c: number, panes: number, y0: number, y1: number) => { const f = m.face(side, line); f.glaze(a, c, y0, y1, { panes, bars: [y0 + 0.55], frame: FRAME, glass: GLASS }); f.box(b.trim, a - 0.08, c + 0.08, y0 - 0.17, y0 - 0.06, 0.1, CAP); };
  up("E", 37.68, -19.8, -15.6, 4, 4.4, 6.1); up("E", 37.68, -14, -9.6, 4, 4.4, 6.1); up("S", -8.12, 31, 36.2, 4, 4.4, 6.1); up("S", -8.12, 25.8, 29.2, 3, 4.4, 6.1); up("N", -20.87, 27, 31.6, 4, 4.4, 6.1); up("N", -20.87, 32.6, 36.8, 3, 4.4, 6.1);
  up("W", -6.04, -26.4, -17, 6, 4.8, 6.8); up("W", -9.14, -34, -29.4, 3, 4.8, 6.8); up("W", 0.06, -11.3, -6.2, 3, 4.8, 6.8); up("W", 3.09, -4, 1.8, 4, 4.8, 6.8);
  const end = m.face("S", 2.85); up("S", 2.85, 3.95, 6.6, 3, 4.8, 6.8); up("S", 2.85, 7.5, 10.1, 3, 4.8, 6.8); for (const u of [3.4, 7.05, 10.4]) pier(end, u, -1, C.westTop + 0.1, 0.5);
  // Glazed ground floor in the south, up to the vestibule
  end.glaze(3.8, 6.9, F0 + 0.12, REV_HEAD - 0.1, { panes: 2, bars: [F0 + 2.35], frame: WHITE, glass: GLASS }); end.glaze(7.3, 10.15, F0 + 0.12, REV_HEAD - 0.1, { panes: 2, bars: [F0 + 2.35], frame: WHITE, glass: GLASS }); end.glaze(10.8, 13.4, F0 + 0.12, REV_HEAD - 0.1, { panes: 2, bars: [F0 + 2.35], frame: WHITE, glass: GLASS }); end.glaze(18.1, 21.4, F0 + 0.12, REV_HEAD - 0.1, { panes: 3, bars: [F0 + 2.35], frame: WHITE, glass: GLASS });
  end.rect(b.trim, 10.8, 24.98, REV_HEAD + 0.25, REV_HEAD + 0.55, DARK, 0.03);

  // The vestibule of the main entrance under its white canopy
  const [vu, vv, wu, wv] = C.vestibule;
  m.box(b.panel, C.vestibule, DEEP, C.lowTop, WHITE, { roof: DARK_ROOF });
  const south = m.face("S", wv), east = m.face("E", wu), west = m.face("W", vu);
  south.glaze(vu + 0.12, 23.75, F0 + 0.1, REV_HEAD - 0.28, { panes: 2, bars: [F0 + 2.35], frame: WHITE, glass: GLASS, rim: 0 }); south.glaze(26.2, wu - 0.12, F0 + 0.1, REV_HEAD - 0.28, { panes: 2, bars: [F0 + 2.35], frame: WHITE, glass: GLASS, rim: 0 });
  east.glaze(vv + 0.15, wv - 0.12, F0 + 0.1, REV_HEAD - 0.28, { panes: 4, bars: [F0 + 2.35], frame: WHITE, glass: GLASS, rim: 0 }); west.glaze(2.95, wv - 0.08, F0 + 0.1, REV_HEAD - 0.28, { frame: WHITE, glass: GLASS, rim: 0 });
  m.box(b.panel, C.canopy, 3.4, 3.82, WHITE, { roof: CAP, under: WHITE });
  // Doors in the ground floor
  m.each(REV_COMMONS, (f, at, y, door) => {
    entrance(f, at, y, door, { frame: door.plain ? DARK : STEEL, over: 0.75 }); if (door.plain || door.at[0] === 24.97) return;
    for (const s of [-1, 1]) f.glaze(at + s * (door.width / 2 + 0.52) - 0.36, at + s * (door.width / 2 + 0.52) + 0.36, y + 0.12, y + 3, { bars: [y + 2.3], frame: STEEL, glass: GLASS });
  });
  // Dark slatted canopy over the door of the east court
  const court = m.face("S", -8.12); court.box(b.trim, 30.4, 33.35, 3.42, 3.56, 1.5, DARK); for (let u = 30.55; u < 33.3; u += 0.55) court.box(b.trim, u, u + 0.08, 3.56, 3.76, 1.45, DARK);

  // Loading yard in the west: a dock door under a roof on two posts, a double door with a louvre over it, and the chimney
  m.box(b.panel, [-21.3, -55.75, -18.7, -51.45], 3.25, 3.5, STEEL, { roof: DARK_ROOF, under: CAP });
  for (const v of [-55.5, -51.7]) m.post(-21.05, v, -0.6, 3.25, 0.09, DARK, 8);
  for (const v of [-56, -51.2]) m.post(-21.75, v, -0.6, 1.1, 0.1, color(0xd9b23a), 10);
  const dock = m.face("W", -18.73); dock.louver(-58.15, -56.25, 2.5, 3.3);
  const stack: [number, number, number, number] = [-20.1, -60.33, -18.6, -58.8]; m.box(b.brick, stack, DEEP, 8.3, BRICK, { roof: DARK_ROOF, coping: CAP, rise: 0.16 }); m.solids.push([...stack, 8.3]);
  for (const v of [-60, -59.55, -59.1]) m.post(-19.35, v, 8.3, 9.5, 0.17, STEEL, 12);
  // Transformers on the lawn in the north, clear of the walk along the wall
  for (const u of TRANSFORMERS) { m.box(b.panel, [u, -66.9, u + 1.9, -65.6], -1, 1.75, color(0x5f6b5a), { roof: color(0x56614f) }); m.solids.push([u, -66.9, u + 1.9, -65.6, 1.75]); }
}

/** The glazed bridge. Its floor falls evenly from the commons to the south quad. */
function buildBridge(m: West): void {
  const { b } = m, H = BRIDGE_HALF, P = (s: number, side: number, y: number): [number, number, number] => { const q = bridgeAt(s); return m.p(q.u - q.dv * side, q.y + y, q.v + q.du * side); };
  const marks: number[] = [0]; BRIDGE_LINE.slice(1).forEach(([u, v], i) => marks.push(marks[i] + Math.hypot(u - BRIDGE_LINE[i][0], v - BRIDGE_LINE[i][1])));
  /** An upright sheet along one side, seen from outside. */
  const sheet = (acc: Accum, s0: number, s1: number, side: number, y0: number, y1: number, col: typeof BRICK) => { const [a, c] = side > 0 ? [s0, s1] : [s1, s0]; acc.quad(P(a, side, y0), P(c, side, y0), P(c, side, y1), P(a, side, y1), col, (s1 - s0) / 4, 1); };
  const flat = (acc: Accum, s0: number, s1: number, half: number, y: number, col: typeof BRICK, down = false) => { const q = [P(s0, half, y), P(s1, half, y), P(s1, -half, y), P(s0, -half, y)] as const; if (down) acc.quad(q[3], q[2], q[1], q[0], col); else acc.quad(q[0], q[1], q[2], q[3], col); };
  const [G0, G1] = BRIDGE_GATE, [S0, S1] = BRIDGE_SPAN, start = 1.3;
  const cuts = [...new Set([start, ...marks.slice(1), G0, G1, S0, S1, BRIDGE_LENGTH])].filter(s => s >= start).sort((p, q) => p - q);
  for (let i = 1; i < cuts.length; i++) {
    const s0 = cuts[i - 1], s1 = cuts[i], mid = (s0 + s1) / 2, open = mid > G0 && mid < G1, hangs = mid > S0 && mid < S1; if (s1 - s0 < 0.02) continue;
    for (const side of [-H, H]) {
      const o = Math.sign(side);
      // Fascia and roof edge
      sheet(b.trim, s0, s1, side + o * 0.08, BRIDGE_ROOM - 0.1, BRIDGE_ROOF + 0.06, WHITE);
      if (open) continue;
      sheet(b.panel, s0, s1, side, hangs ? -0.45 : -2.4, 0.3, PALE); sheet(b.glass, s0, s1, side, 0.3, BRIDGE_ROOM - 0.1, GLASS);
      const n = Math.max(1, Math.round((s1 - s0) / 1.45));
      for (let k = 0; k <= n; k++) { const s = Math.min(s1 - 0.045, Math.max(s0 + 0.045, s0 + (s1 - s0) * k / n)); sheet(b.trim, s - 0.045, s + 0.045, side + o * 0.035, 0.28, BRIDGE_ROOM - 0.08, WHITE); }
      for (const y of [0.3, 1.05]) sheet(b.trim, s0, s1, side + o * 0.03, y - 0.035, y + 0.035, WHITE);
    }
    flat(b.roof, s0, s1, H + 0.08, BRIDGE_ROOF + 0.06, DARK_ROOF); flat(b.trim, s0, s1, H + 0.08, BRIDGE_ROOM - 0.1, WHITE, true);
    if (hangs) flat(b.panel, s0, s1, H, -0.45, PALE, true);
  }
  // Closed ends on both sides of the creek walk, with glass doors
  for (const [s, dir] of [[G0, 1], [G1, -1]] as const) {
    const q = bridgeAt(s), left: Vec2 = [q.u + dir * q.dv * H, q.v - dir * q.du * H], right: Vec2 = [q.u - dir * q.dv * H, q.v + dir * q.du * H], [l, r] = [right, left], f = m.between(l, r), y = q.y;
    f.rect(b.panel, 0, H * 2, y - 2.4, y + BRIDGE_ROOF, WHITE, 0);
    f.glaze(0.15, H - 0.95, y + 0.1, y + 2.35, { frame: WHITE, glass: GLASS, rim: 0 }); f.glaze(H + 0.95, H * 2 - 0.15, y + 0.1, y + 2.35, { frame: WHITE, glass: GLASS, rim: 0 }); f.door(H, Math.max(y, f.base(H)), 1.7, { col: STEEL, frame: WHITE, h: 2.15 });
  }
  // The span over the creek rests on banks and on two pairs of columns
  for (const s of [S0, S1]) { const [p, q] = s === S0 ? [s - 0.6, s + 0.25] : [s - 0.25, s + 0.6]; m.solid(b.panel, bridgeRing(p, q, H - 0.02), -5, bridgeAt(s).y - 0.02, color(0xa9a498), { roof: null }); }
  for (const s of [S0 + (S1 - S0) / 3, S0 + (S1 - S0) * 2 / 3]) { const { u, v, du, dv, y } = bridgeAt(s); for (const o of [-1.2, 1.2]) m.post(u - dv * o, v + du * o, -5, y - 0.43, 0.22, color(0xa9a498), 12); m.solid(b.panel, bridgeRing(s - 0.25, s + 0.25, H - 0.15), y - 0.8, y - 0.43, color(0xa9a498), { roof: null, under: color(0xa9a498) }); }
}
