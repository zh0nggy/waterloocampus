import type * as THREE from "three";
import { A08_HOMES, A08_SHEDS, type Face, faceLine, faceStart, type Home, shedPlan, type Skin, type Wing, wingWalls } from "../a08Plans";
import type { Terrain } from "../terrain";
import { color } from "./a05Shell";
import { CONCRETE, Mass, type Rect, STEEL, WHITE } from "./a04Walls";
import type { EastBuckets } from "./eastShared";

// Houses on Lester, Columbia, Batavia, Albert, Hemlock and Hickory, drawn from
// the table of plans.

const SKINS: Record<Skin, [THREE.Color, "brick" | "siding"]> = {
  red: [color(0x93503f), "brick"], brown: [color(0x8a5f49), "brick"], tan: [color(0xae9274), "brick"], buff: [color(0xc2a680), "brick"], yellow: [color(0xc8aa72), "brick"], stone: [color(0xa79c8a), "brick"],
  cream: [color(0xdbd1ba), "siding"], white: [color(0xe8e6df), "siding"], grey: [color(0x9ea2a2), "siding"], blue: [color(0x8596a2), "siding"], timber: [color(0x77523f), "siding"],
};
const FACES: Face[] = ["N", "E", "S", "W"], DOOR = color(0x5c3b30), PLYWOOD = color(0xb98a5e);

/** One long roof with its ridge off centre and eaves at two heights. */
function unevenGable(m: Mass, rect: Rect, wing: Wing, roof: THREE.Color, wall: THREE.Color): void {
  const [l, t, r, s] = rect, [v, north, south] = wing.skew!, { ridge } = wing, { b } = m, over = 0.5;
  const fall = (from: number, to: number, reach: number) => to - (ridge - to) / Math.abs(reach - from) * over;
  for (const [edge, eave, sign] of [[t, north, -1], [s, south, 1]] as const) {
    const out = edge + sign * over, y = fall(v, eave, edge), top = [m.p(l - over, ridge, v), m.p(r + over, ridge, v)], foot = [m.p(l - over, y, out), m.p(r + over, y, out)];
    if (sign > 0) { b.roof.quad(foot[0], foot[1], top[1], top[0], roof); b.trim.quad(top[0], top[1], foot[1], foot[0], WHITE); }
    else { b.roof.quad(foot[1], foot[0], top[0], top[1], roof); b.trim.quad(top[1], top[0], foot[0], foot[1], WHITE); }
    m.block(b.trim, [l - over, Math.min(out, out - sign * 0.06), r + over, Math.max(out, out - sign * 0.06)], y - 0.18, y + 0.03, WHITE);
  }
  const low = Math.min(north, south);
  for (const [u, flip] of [[l, true], [r, false]] as const) {
    const ring = [m.p(u, low, t), m.p(u, north, t), m.p(u, ridge, v), m.p(u, south, s), m.p(u, low, s)];
    for (let i = 1; i < 4; i++) if (flip) b.brick.tri(ring[0], ring[i + 1], ring[i], wall); else b.brick.tri(ring[0], ring[i], ring[i + 1], wall);
  }
}

function drawHome(m: Mass, home: Home): void {
  const { b } = m, front = SKINS[home.wall], rest = SKINS[home.rest ?? home.wall];
  const low = Math.min(...home.plan.volumes.map(v => v[4])) - 0.7, others = FACES.filter(f => f !== home.front).join("");
  home.wings.forEach((wing, i) => {
    const walls = wingWalls(wing) as Rect, [l, t, r, s] = wing.rect, upper = wing.upper && SKINS[wing.upper], split = upper ? wing.split ?? 2.85 : wing.eave;
    const face = wing.wall ? SKINS[wing.wall] : front, back = wing.wall ? face : rest, roof = color(wing.roof ?? home.roof);
    m.walls(b[face[1]], walls, low, split, face[0], undefined, others);
    m.walls(b[back[1]], walls, low, split, back[0], undefined, home.front);
    if (upper) {
      m.walls(b[upper[1]], walls, split, wing.eave, upper[0]);
      m.walls(b.trim, [walls[0] - 0.05, walls[1] - 0.05, walls[2] + 0.05, walls[3] + 0.05], split - 0.08, split + 0.1, WHITE);
    }
    m.walls(b.trim, [walls[0] - 0.03, walls[1] - 0.03, walls[2] + 0.03, walls[3] + 0.03], low, -0.35, CONCRETE);
    if (wing.flat) {
      m.block(b.trim, [walls[0] - 0.3, walls[1] - 0.3, walls[2] + 0.3, walls[3] + 0.3], wing.eave, wing.eave + 0.24, WHITE);
      m.cap(b.roof, [walls[0] - 0.2, walls[1] - 0.2, walls[2] + 0.2, walls[3] + 0.2], wing.eave + 0.26, color(0x8b8a85));
      return;
    }
    if (wing.skew) { unevenGable(m, walls, wing, roof, (upper ?? face)[0]); return; }
    const long = s - t > r - l ? "v" : "u", along = wing.ridgeAlong ?? long;
    m.roof([l, t, r, s], wing.eave, wing.ridge, roof, { clad: wing.gable ? SKINS[wing.gable][1] : undefined, over: 0.5 + i * 0.02, gable: !wing.hip, wall: (wing.gable ? SKINS[wing.gable][0] : i ? undefined : home.gable && SKINS[home.gable][0]) ?? (upper ?? face)[0], across: along !== long });
    if (wing.carport) {
      m.soffit(b.trim, wing.rect as Rect, wing.eave - 0.03, WHITE);
      const [side] = wing.carport, u = side === "W" ? l + 0.15 : r - 0.15;
      for (const v of [t + 0.15, s - 0.15]) m.block(b.trim, [u - 0.08, v - 0.08, u + 0.08, v + 0.08], low, wing.eave, WHITE);
    }
  });
  for (const [face, t0, t1, y0, y1, skin] of home.panels ?? []) {
    const [col, kind] = SKINS[skin], w = m.wall(face, faceLine(home, face, (t0 + t1) / 2), faceStart(home, face));
    w.rect(b[kind], t0, t1, y0, y1, col, 0.035);
  }
  for (const face of FACES) for (const [kind, t, width, foot, head] of home.faces[face] ?? []) {
    const line = faceLine(home, face, t + width / 2, foot), w = m.wall(face, line, faceStart(home, face)), main = face === home.front;
    if (kind === "door") {
      w.door(t, t + width, foot, head - foot, main ? DOOR : WHITE, { glass: 0.45, frame: WHITE });
      if (main) w.box(b.glow, t - 0.42, t - 0.28, head - 0.45, head - 0.2, 0.16, color(0xfff1cf));
      else {
        // Two concrete steps to a side or back door
        const base = w.base(t + width / 2);
        if (foot - base > 0.2) { w.box(b.trim, t - 0.25, t + width + 0.25, base - 0.4, foot, 1, CONCRETE); w.box(b.trim, t - 0.25, t + width + 0.25, base - 0.4, (foot + base) / 2, 1.35, CONCRETE); }
      }
    } else if (kind === "garage") {
      const low = Math.max(foot, w.base(t + width / 2, 0.4));
      w.shutter(t, t + width, Math.min(low, head - 1.7), head, home.boarded ? PLYWOOD : home.garage !== undefined ? color(home.garage) : home.wall === "red" && home.rest === "red" ? color(0x8d4436) : home.wall === "timber" ? color(0x5b4a3e) : WHITE, 4);
    } else if (w.base(t + width / 2, 0.3) < foot + 0.1) {
      if (home.boarded) { w.rect(b.trim, t - 0.08, t + width + 0.08, foot - 0.08, head + 0.08, WHITE, 0.04); w.rect(b.siding, t, t + width, foot, head, PLYWOOD, 0.07); if (width > 1.6) w.rect(b.trim, t + width / 2 - 0.02, t + width / 2 + 0.02, foot, head, DOOR, 0.09); }
      else w.glaze(t, t + width, foot, head, { panes: Math.max(1, Math.round(width / 0.95)), frame: WHITE, bars: head - foot > 1.6 ? [foot + (head - foot) * 0.62] : [] });
      w.box(b.trim, t - 0.12, t + width + 0.12, foot - 0.16, foot - 0.07, 0.1, CONCRETE);
    }
  }
  const start = faceStart(home, home.front);
  if (home.chimney) {
    const [u, v] = home.chimney, top = Math.max(...home.wings.map(w => w.ridge)) + 0.7;
    m.block(b.brick, [u - 0.45, v - 0.35, u + 0.45, v + 0.35], low, top, SKINS[home.wall === "white" || home.wall === "cream" || home.wall === "blue" ? "tan" : home.wall][0]);
    m.block(b.trim, [u - 0.52, v - 0.42, u + 0.52, v + 0.42], top, top + 0.12, CONCRETE);
  }
  const roof = color(home.roof), eave = Math.min(...home.wings.map(w => w.eave));
  if (home.porch) {
    const [t, width, deep] = home.porch, w = m.wall(home.front, faceLine(home, home.front, t + width / 2), start);
    w.slope(b.roof, t - 0.3, t + width + 0.3, [[0, 2.45], [deep + 0.25, 2.38], [deep + 0.25, 2.53], [0, 3.05]], roof);
    for (const q of [t, t + width]) w.box(b.trim, q - 0.08, q + 0.08, Math.min(0, w.base(q, deep)) - 0.3, 2.42, deep + 0.08, WHITE, deep - 0.08);
  } else {
    const [t, width] = home.entry;
    m.wall(home.front, faceLine(home, home.front, t), start).box(b.panel, t - width / 2, t + width / 2, eave - 0.32, eave - 0.18, 1, roof);
  }
  // Small white gables that stand out of the front slope
  for (const [t, width] of home.gablets ?? []) {
    const line = faceLine(home, home.front, t + width / 2), w = m.wall(home.front, line, start), rise = width * 0.3, y = eave + 0.02;
    w.slope(b.siding, t, t + width, [[-0.4, y], [0.5, y], [0.5, y + 0.12], [-0.4, y + 0.12]], WHITE);
    b.siding.tri(w.p(t, y + 0.1, 0.5), w.p(t + width, y + 0.1, 0.5), w.p(t + width / 2, y + rise, 0.5), WHITE);
    for (const [a, c] of [[t - 0.25, t + width / 2], [t + width / 2, t + width + 0.25]] as const) {
      const [ya, yc] = a < t ? [y - 0.02, y + rise + 0.1] : [y + rise + 0.1, y - 0.02], back = -Math.min(3.4, width * 0.75);
      b.roof.quad(w.p(a, ya, 0.65), w.p(c, yc, 0.65), w.p(c, yc, back), w.p(a, ya, back), roof);
      b.trim.quad(w.p(a, ya - 0.14, 0.64), w.p(c, yc - 0.14, 0.64), w.p(c, yc, 0.64), w.p(a, ya, 0.64), WHITE);
    }
  }
}

/** Parts that single out a few of the houses. */
function details(id: string, m: Mass, home: Home): void {
  const { b } = m, e = m.wall(home.front, faceLine(home, home.front, 1), faceStart(home, home.front));
  if (id === "w219960316") {
    // Solar panels on the south and east slopes of 323 Batavia
    for (const [t, y] of [[2.6, 0], [4.4, 0], [6.2, 0], [8, 0]] as const) {
      const [u0, u1] = [1.1, 3.7], height = (u: number) => 7.4 - (u + 1.31) * 0.52 + 0.14 + y;
      b.panel.quad(m.p(u1, height(u1), 9 - t), m.p(u1, height(u1), 7.4 - t), m.p(u0, height(u0), 7.4 - t), m.p(u0, height(u0), 9 - t), color(0x26313f));
    }
  }
  if (id === "w219956325") e.slope(b.panel, 7.4, 10.8, [[0, 2.3], [1.1, 1.85], [1.1, 1.72], [0, 2.17]], color(0x4f6b5c));
  if (id === "w219963674") e.slope(b.panel, 6.6, 10.6, [[0, 2.35], [1, 1.95], [1, 1.82], [0, 2.22]], color(0x8c5a45));
  if (id === "w219960315") {
    // The upstairs door opens on a small balcony over the front door.
    e.box(b.trim, 7.9, 9.8, 2.76, 2.9, 1.1, WHITE);
    for (const y of [3.3, 3.75]) e.box(b.trim, 7.9, 9.8, y, y + 0.06, 1.1, WHITE, 1.02);
    for (const t of [7.9, 8.84, 9.72]) e.box(b.trim, t, t + 0.08, 2.9, 3.8, 1.1, WHITE, 1.02);
  }
  if (id === "w219956323") for (const [kind, t, width, foot, head] of home.faces.E!) if (kind === "window" && width < 2) {
    const w = m.wall("E", faceLine(home, "E", t + width / 2, foot), faceStart(home, "E"));
    for (const q of [t - 0.5, t + width + 0.14]) w.box(b.trim, q, q + 0.36, foot, head, 0.08, color(0x2f3336));
  }
  if (id === "w219960315" || id === "a08-72") {
    // White boards in the gables
    const [l, t, r, s] = home.wings[0].rect, side: Face = id === "a08-72" ? "E" : "S", w = side === "E" ? m.wall("E", r, s) : m.wall("S", s, l);
    if (side === "E") w.glaze((s - t) / 2 - 0.6, (s - t) / 2 + 0.6, 3.4, 4.7, { panes: 2, frame: WHITE });
  }
  if (id === "w219960322") {
    // Dark vertical boards between the stacked windows of 340 Batavia
    e.rect(b.siding, 1.2, 6.6, 0.45, 2.05, color(0x9c978c), 0.03);
    e.rect(b.brick, 0, 8.6, -1.4, 0.35, SKINS.stone[0], 0.015);
  }
}

export function buildA08Homes(b: EastBuckets, group: THREE.Group, terrain: Terrain): void {
  for (const [id, home] of Object.entries(A08_HOMES)) {
    const m = new Mass(b, group, terrain, home.plan.plot, home.plan.floor);
    drawHome(m, home);
    details(id, m, home);
  }
  for (const [id, [, , u, v, h, side, skin, floor, roof]] of Object.entries(A08_SHEDS)) {
    const m = new Mass(b, group, terrain, shedPlan(id).plot, floor), rect: Rect = [-u, -v, u, v], [col, kind] = SKINS[skin];
    m.walls(b[kind], rect, -1.3, h, col);
    m.roof(rect, h, h + Math.min(u, v) * 0.5, color(roof), { over: 0.25, gable: true, wall: col });
    const across = side === "E" || side === "W" ? 2 * v : 2 * u, w = m.wall(side, side === "E" ? u : side === "W" ? -u : side === "N" ? -v : v, side === "E" ? v : side === "W" ? -v : side === "N" ? u : -u);
    if (u > 1.85 && v > 1.85) { const width = Math.min(across - 0.8, 4.8); w.shutter((across - width) / 2, (across + width) / 2, Math.max(-0.4, w.base(across / 2)), 2.1, WHITE, 4); }
    else w.door(across / 2 - 0.5, across / 2 + 0.5, Math.max(-0.2, w.base(across / 2)), 1.8, STEEL);
  }
}
