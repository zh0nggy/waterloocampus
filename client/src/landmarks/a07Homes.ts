import type * as THREE from "three";
import { A07_HOMES, A07_SHEDS, type Face, faceLine, faceStart, type Home, shedPlan, type Skin, wingWalls } from "../a07Plans";
import type { Terrain } from "../terrain";
import { color } from "./a05Shell";
import { CONCRETE, Mass, type Rect, STEEL, WHITE } from "./a04Walls";
import type { EastBuckets } from "./eastShared";

// Houses between Lester and Hemlock, drawn from the table of plans.

const SKINS: Record<Skin, [THREE.Color, "brick" | "siding"]> = {
  red: [color(0x8f5140), "brick"], brown: [color(0xa86a48), "brick"], tan: [color(0xb09576), "brick"], buff: [color(0xc0a27c), "brick"], yellow: [color(0xc9ad79), "brick"], ivy: [color(0x6f7d52), "brick"],
  cream: [color(0xdcd3bd), "siding"], white: [color(0xe8e6df), "siding"], grey: [color(0x9ea2a2), "siding"], charcoal: [color(0x4d5154), "siding"], taupe: [color(0x9d8876), "siding"], fawn: [color(0xbfac8d), "siding"], umber: [color(0x5f4032), "siding"],
};
const FACES: Face[] = ["N", "E", "S", "W"];

function drawHome(m: Mass, home: Home): void {
  const { b } = m, front = SKINS[home.wall], rest = SKINS[home.rest ?? home.wall], roof = color(home.roof);
  const low = Math.min(...home.plan.volumes.map(v => v[4])) - 0.6;
  home.wings.forEach((wing, i) => {
    const walls = wingWalls(wing) as Rect, [l, t, r, s] = wing.rect, upper = wing.upper && SKINS[wing.upper], split = upper ? Math.min(2.85, wing.eave - 0.3) : wing.eave;
    const others = FACES.filter(f => f !== home.front).join("");
    m.walls(b[front[1]], walls, low, split, front[0], undefined, others);
    m.walls(b[rest[1]], walls, low, split, rest[0], undefined, home.front);
    if (upper) m.walls(b[upper[1]], walls, split, wing.eave, upper[0]);
    m.walls(b.trim, [walls[0] - 0.03, walls[1] - 0.03, walls[2] + 0.03, walls[3] + 0.03], low, -0.25, CONCRETE);
    if (wing.flat) {
      m.cap(b.roof, walls, wing.eave, color(0x8b8a85));
      m.walls(b.trim, walls, wing.eave, wing.eave + 0.9, WHITE);
      return;
    }
    const along = wing.ridgeAlong ?? (s - t > r - l ? "v" : "u"), long = s - t > r - l ? "v" : "u";
    // A ridge across the short side needs the gable helper turned; the plans keep it along the long side elsewhere.
    m.roof([l, t, r, s], wing.eave, wing.ridge, roof, { over: 0.45 + i * 0.02, gable: !wing.hip, wall: (upper ?? rest)[0], across: along !== long });
    if (wing.carport) {
      m.soffit(b.trim, wing.rect as Rect, wing.eave - 0.03, WHITE);
      const [side] = wing.carport, u = side === "W" ? l + 0.15 : r - 0.15, v = side === "N" ? t + 0.15 : s - 0.15;
      for (const [x, y] of side === "E" || side === "W" ? [[u, t + 0.15], [u, s - 0.15]] : [[l + 0.15, v], [r - 0.15, v]]) m.block(b.trim, [x - 0.08, y - 0.08, x + 0.08, y + 0.08], low, wing.eave, WHITE);
    }
  });
  for (const face of FACES) for (const [kind, t, width, foot, head] of home.faces[face] ?? []) {
    const line = faceLine(home, face, t + width / 2, foot), w = m.wall(face, line, faceStart(home, face));
    if (kind === "door") {
      const main = face === (home.side ?? home.front);
      w.door(t, t + width, foot, head - foot, main ? color(0x5c3b30) : WHITE, { glass: 0.45, frame: WHITE });
      if (main) { if (foot < 2) w.box(b.panel, t - 0.35, t + width + 0.35, head + 0.18, head + 0.3, 1.1, roof); w.box(b.glow, t - 0.42, t - 0.28, head - 0.45, head - 0.2, 0.16, color(0xfff1cf)); }
      else if (foot < 2) { const base = w.base(t + width / 2); if (foot - base > 0.25) { w.box(b.trim, t - 0.25, t + width + 0.25, base - 0.3, foot, 1, CONCRETE); w.box(b.trim, t - 0.25, t + width + 0.25, base - 0.3, (foot + base) / 2, 1.35, CONCRETE); } }
    } else if (kind === "garage") w.shutter(t, t + width, Math.max(foot, w.base(t + width / 2, 0.4)), head, WHITE, 4);
    else {
      w.glaze(t, t + width, foot, head, { panes: Math.max(1, Math.round(width / 0.95)), frame: WHITE, bars: head - foot > 1.6 ? [foot + (head - foot) * 0.62] : [] });
      w.box(b.trim, t - 0.12, t + width + 0.12, foot - 0.16, foot - 0.07, 0.1, CONCRETE);
      if (home.wall === "ivy" && face === home.front) w.box(b.trim, t - 0.1, t + width + 0.1, head + 0.05, head + 0.2, 0.12, WHITE);
    }
  }
  if (home.chimney) {
    const [u, v] = home.chimney, top = Math.max(...home.wings.map(w => w.ridge)) + 0.7;
    m.block(b.brick, [u - 0.45, v - 0.32, u + 0.45, v + 0.32], low, top, SKINS.red[0]);
    m.block(b.trim, [u - 0.52, v - 0.39, u + 0.52, v + 0.39], top, top + 0.12, CONCRETE);
  }
  if (home.porch) {
    const [t, width, deep] = home.porch, w = m.wall(home.front, faceLine(home, home.front, t + width / 2), faceStart(home, home.front));
    w.slope(b.roof, t - 0.3, t + width + 0.3, [[0, 2.55], [deep + 0.2, 2.4], [deep + 0.2, 2.55], [0, 3.15]], roof);
    for (const q of [t, t + width]) w.box(b.trim, q - 0.08, q + 0.08, Math.min(0, w.base(q, deep)) - 0.2, 2.45, deep + 0.05, WHITE, deep - 0.11);
  }
}

/** Dormers, shutters, columns and attic gables that single out a few of the houses. */
function details(id: string, m: Mass, home: Home): void {
  const { b } = m;
  const dormer = (t: number, width: number, foot: number, ridge: number, depth: number, wall: THREE.Color): void => {
    const [l, , r] = home.wings[0].rect, west = home.front === "W", [n, s] = [faceStart(home, home.front) + (west ? t : -t - width), faceStart(home, home.front) + (west ? t + width : -t)];
    const rect: Rect = west ? [l + 0.35, n, l + depth, s] : [r - depth, n, r - 0.35, s];
    m.walls(b.siding, rect, foot, ridge - 0.7, wall);
    m.roof(rect, ridge - 0.7, ridge, color(home.roof), { over: 0.2, gable: true, wall, across: s - n > depth - 0.35 });
    const w = m.wall(home.front, west ? l + 0.35 : r - 0.35, faceStart(home, home.front));
    w.glaze(t + width * 0.22, t + width * 0.78, foot + 0.65, ridge - 0.8, { panes: 2, frame: WHITE });
  };
  const e = m.wall(home.front, faceLine(home, home.front, 1), faceStart(home, home.front));
  if (id === "w219962492") for (const t of [1.2, 7.1]) dormer(t, 2.1, 2.9, 5.5, 3, WHITE);
  if (id === "w219962495") for (const t of [0.8, 5.6]) dormer(t, 2.7, 2.8, 6, 3.4, WHITE);
  if (id === "w219962455") m.wall("N", -3.73, 3.64).glaze(2.6, 4.6, 3.6, 4.6, { panes: 2, frame: WHITE, out: -1.2 });
  if (id === "w219955608" || id === "w219962470") for (const [kind, t, width, foot, head] of home.faces[home.front]!) if (kind === "window" && width < 2) {
    const w = m.wall(home.front, faceLine(home, home.front, t + width / 2, foot), faceStart(home, home.front));
    for (const q of [t - 0.5, t + width + 0.14]) w.box(b.trim, q, q + 0.36, foot, head, 0.08, WHITE);
  }
  if (id === "w219962453") {
    // A two-storey white portico with a plain plaque over the door
    for (const t of [3.4, 7.5]) e.box(b.trim, t - 0.14, t + 0.14, -0.6, 4.9, 1.75, WHITE, 1.45);
    e.box(b.panel, 3, 7.9, 4.9, 5.4, 1.9, WHITE);
    e.slope(b.panel, 3, 7.9, [[0, 5.4], [1.9, 5.4], [0, 6.4]], WHITE);
    e.rect(b.trim, 4.63, 6.23, 2.6, 3.3, color(0x7c4a3b), 0.05);
  }
  if (id === "w219960298") {
    const w = m.wall("E", 5.3, 8);
    w.rect(b.panel, 9.9, 12.4, 0.95, 2.05, color(0xa63b30), 0.05);
  }
  if (id === "w760622231") {
    // The wooden deck and stairs up to the flat on the second floor
    const w = m.wall("N", -7.1, 4.9), wood = color(0x6b4433), deep = 1.6;
    w.box(b.panel, 0.2, 8.8, 2.78, 2.93, deep, wood);
    for (const t of [0.3, 4.4, 8.7]) w.box(b.trim, t - 0.07, t + 0.07, w.base(t, deep) - 0.2, 3.95, deep, wood, deep - 0.14);
    w.box(b.trim, 0.2, 8.8, 3.88, 3.96, deep, wood, deep - 0.08); w.box(b.trim, 0.2, 8.8, 3.4, 3.46, deep, wood, deep - 0.06);
    for (let i = 0; i < 12; i++) w.box(b.panel, 4.6 + i * 0.3, 4.92 + i * 0.3, 0.12 + i * 0.22, 0.22 + i * 0.22, deep + 1, wood, deep + 0.05);
    for (const out of [deep + 0.05, deep + 1]) for (const q of [out, out - 0.06]) for (const [c, d] of [[4.6, 8.3], [8.3, 4.6]]) { const y = (t: number) => 0.02 + (t - 4.6) * 0.733; b.panel.quad(w.p(c, y(c) - 0.1, q), w.p(d, y(d) - 0.1, q), w.p(d, y(d) + 0.16, q), w.p(c, y(c) + 0.16, q), wood); }
    w.box(b.trim, 4.5, 4.75, w.base(4.6, deep + 0.5) - 0.2, 0.2, deep + 1, wood, deep + 0.05);
  }
}

export function buildA07Homes(b: EastBuckets, group: THREE.Group, terrain: Terrain): void {
  for (const [id, home] of Object.entries(A07_HOMES)) {
    const m = new Mass(b, group, terrain, home.plan.plot, home.plan.floor);
    drawHome(m, home);
    details(id, m, home);
  }
  for (const [id, [, , u, v, h, side, skin, floor]] of Object.entries(A07_SHEDS)) {
    const m = new Mass(b, group, terrain, shedPlan(id).plot, floor), rect: Rect = [-u, -v, u, v], [col, kind] = SKINS[skin];
    m.walls(b[kind], rect, -0.6, h, col);
    m.hip(rect, h, h + Math.min(u, v) * 0.55, color(skin === "umber" ? 0x8c8881 : 0x6a5245), 0.3, WHITE, true, col);
    const across = side === "E" || side === "W" ? 2 * v : 2 * u, w = m.wall(side, side === "E" ? u : side === "W" ? -u : side === "N" ? -v : v, side === "E" ? v : side === "W" ? -v : side === "N" ? u : -u), width = Math.min(across - 0.8, 4.8);
    w.shutter((across - width) / 2, (across + width) / 2, Math.max(-0.4, w.base(across / 2)), 2.15, skin === "umber" ? col : id.startsWith("w") ? WHITE : STEEL, 4);
  }
}
