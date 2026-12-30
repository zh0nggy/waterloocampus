import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { boxRing, type Box } from "../a14Plans";
import { GALLERIES, GALLERY_HALF, house, HOUSES, LOBBY_TOP, TOWER_TOP, UNDER, VILLAGE, type Gallery, type House } from "../a18Plans";
import { pointInRing as inside } from "../pavement";
import { BRICK, CAP, DARKROOF, flushDoor, glassDoor, Hall, LIME, PANE, RIM, sidesOf } from "./a18Kit";
import { edge, span } from "./a16Kit";
import { addFlatCap, addRingWalls } from "./eastShared";

// The brick houses of Village 1 with their stair towers, glazed lobbies and the
// galleries between them (A18). Every height follows from the roof of the house.

const STOREY = 2.676;
/** Whether a place lies in the walls of another part of the house. */
const covered = (h: House, x: number, z: number): boolean => inside(x, z, h.ring) || HOUSES.some(o => o.tower && inside(x, z, boxRing(o.tower))) || GALLERIES.some(g => onGallery(g, x, z));
const onGallery = (g: Gallery, x: number, z: number): boolean => { const [s, w] = g.along === "x" ? [x, z] : [z, x], [a, , , d] = g.ends; return Math.abs(w - g.line) < GALLERY_HALF && s > Math.min(a, d) && s < Math.max(a, d); };

function drawHouse(m: Hall, h: House): void {
  const { b } = m, R = h.roof - VILLAGE, ground = (p: Vec2, q: Vec2) => Math.max(...[0, 0.5, 1].map(t => m.ground(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)));
  m.mass(b.brick, h.ring, R + 0.1, BRICK); m.belt(h.ring, R - 0.17, R - 0.03, LIME, 0.035);
  // The pale band at the lowest floor runs round the block where it is clear of the ground
  for (const [p, q] of sidesOf(h.ring)) if (ground(p, q) < R - 8.5) edge(m, p, q).box(b.trim, -0.03, span(p, q) + 0.03, R - 8.36, R - 8.12, 0.03, LIME);
  // Tall window bays: two panes with an opener below and a pale spandrel between the storeys
  for (const [s, t] of h.bays) {
    const side = sidesOf(h.ring).find(([p, q]) => { const l = span(p, q), d = (o: Vec2) => Math.abs((o[0] - p[0]) * (q[1] - p[1]) - (o[1] - p[1]) * (q[0] - p[0])) / l; return d(s) < 0.05 && d(t) < 0.05; }); if (!side) continue;
    const [left] = side, [p, q] = span(left, s) < span(left, t) ? [s, t] : [t, s], f = edge(m, p, q), wide = span(p, q), up = ground(p, q);
    for (let k = h.storeys === 4 ? -1 : 0; k < 3; k++) {
      const y0 = R - 8.19 + k * STOREY, top = Math.min(R - 0.17, y0 + STOREY), sill = Math.max(y0 + 0.42, up + 0.3); if (top - sill < 1.1) continue;
      f.rect(b.panel, 0, wide, Math.max(y0, up + 0.12), top, RIM, 0.012);
      f.glaze(0.06, wide - 0.06, sill, top - 0.08, { panes: 2, bars: [sill + (top - sill) * 0.3], frame: RIM, glass: PANE, rim: 0.03, out: 0.02 }); f.box(b.trim, -0.03, wide + 0.03, sill - 0.12, sill - 0.03, 0.09, LIME);
    }
  }
  h.hatches.forEach(([x, z]) => { m.box(b.trim, [x - 0.54, z - 0.5, x + 0.54, z + 0.5], R + 0.1, R + 0.37, CAP, { roof: CAP }); m.box(b.trim, [x - 0.63, z - 0.58, x + 0.63, z + 0.58], R + 0.37, R + 0.45, RIM, { roof: DARKROOF }); });
}
function drawTower(m: Hall, h: House, t: Box): void {
  const R = h.roof - VILLAGE, ring = boxRing(t); m.mass(m.b.brick, ring, R + TOWER_TOP, BRICK, { rim: null }); m.belt(ring, R + TOWER_TOP - 0.05, R + TOWER_TOP + 0.2, CAP, 0.05);
  addFlatCap(m.b.roof, ring.map(p => m.at(...p)), m.floor + R + TOWER_TOP + 0.04, DARKROOF);
}
function drawLobby(m: Hall, h: House, t: Box): void {
  const { b } = m, R = h.roof - VILLAGE, floor = h.floor - VILLAGE, ring = boxRing(t), low = m.low(ring) - 0.8, at = ring.map(p => m.at(...p));
  addRingWalls(b.panel, at, m.floor + low, m.floor + floor, LIME); addRingWalls(b.panel, at, m.floor + floor, m.floor + R + LOBBY_TOP, PANE); addFlatCap(b.roof, at, m.floor + R + LOBBY_TOP, DARKROOF);
  for (const [p, q] of sidesOf(ring)) {
    const l = span(p, q), out: Vec2 = [-(q[1] - p[1]) / l * 0.3, (q[0] - p[0]) / l * 0.3], mid: Vec2 = [(p[0] + q[0]) / 2 + out[0], (p[1] + q[1]) / 2 + out[1]]; if (covered(h, ...mid)) continue;
    const f = edge(m, p, q), n = Math.max(1, Math.round(l / 1.15)), up = Math.max(m.ground(p[0] + out[0], p[1] + out[1]), m.ground(q[0] + out[0], q[1] + out[1]), floor), fine = { panes: n, frame: RIM, glass: PANE, rim: 0.04, out: 0.02 };
    if (R - 5.9 - up > 0.8) f.glaze(0.04, l - 0.04, up + 0.12, R - 5.85, fine);
    f.box(b.trim, 0, l, R - 5.81, R - 5.55, 0.05, LIME); f.glaze(0.04, l - 0.04, R - 5.5, R - 2.85, fine); f.box(b.trim, 0, l, R - 2.85, R - 2.68, 0.03, RIM); f.glaze(0.04, l - 0.04, R - 2.65, R - 0.28, fine); f.box(b.trim, 0, l, R - 0.28, R + LOBBY_TOP + 0.05, 0.05, CAP);
    m.rail(p, q, R - 0.1, R - 0.1, 1.05, RIM, 0.5);
  }
}

/** A gallery with a climbing middle: its floor, sides and roof follow the two roof levels. */
function drawGallery(m: Hall, g: Gallery): void {
  const { b } = m, a = house(g.from).roof - VILLAGE, c = house(g.to).roof - VILLAGE, w = GALLERY_HALF, level = [a, a, c, c], p = (s: number, side: number, y: number) => g.along === "x" ? m.p(s, y, g.line + side * w) : m.p(g.line + side * w, y, s);
  const quad = (acc: typeof b.panel, k: [number, number, number][], col: THREE.Color) => { const [r, s, t, u] = k.map(([at, side, y]) => p(at, side, y)); acc.quad(r, s, t, u, col); acc.quad(u, t, s, r, col); };
  for (let i = 1; i < 4; i++) {
    const [s, t] = [g.ends[i - 1], g.ends[i]], [y, z] = [level[i - 1], level[i]], n = Math.max(1, Math.round(Math.abs(t - s) / 1.1)), at = (k: number) => s + (t - s) * k / n, up = (k: number) => y + (z - y) * k / n;
    quad(b.panel, [[s, -1, y + UNDER], [s, 1, y + UNDER], [t, 1, z + UNDER], [t, -1, z + UNDER]], LIME); quad(b.roof, [[s, -1, y + LOBBY_TOP], [s, 1, y + LOBBY_TOP], [t, 1, z + LOBBY_TOP], [t, -1, z + LOBBY_TOP]], DARKROOF);
    for (const side of [-1, 1]) {
      const strip = (from: number, to: number, col: THREE.Color, out: number, acc = b.trim) => quad(acc, [[s, side * (1 + out), y + from], [t, side * (1 + out), z + from], [t, side * (1 + out), z + to], [s, side * (1 + out), y + to]], col);
      strip(UNDER, LOBBY_TOP, PANE, 0, b.panel); strip(UNDER, UNDER + 0.3, LIME, 0.02); strip(-0.3, LOBBY_TOP + 0.03, CAP, 0.02); strip(-2.9, -2.72, RIM, 0.02);
      for (let k = 0; k <= n; k++) { const s0 = at(k) - 0.035, s1 = at(k) + 0.035; quad(b.trim, [[s0, side * 1.025, up(k) + UNDER], [s1, side * 1.025, up(k) + UNDER], [s1, side * 1.025, up(k) - 0.1], [s0, side * 1.025, up(k) - 0.1]], RIM); }
    }
  }
}

export function buildHouses(m: Hall): void {
  for (const h of HOUSES) {
    drawHouse(m, h); if (h.tower) drawTower(m, h, h.tower); if (h.lobby) drawLobby(m, h, h.lobby);
    m.entries(h.id, (f, at, y, d) => d.look === "glass" ? glassDoor(f, at, y, d.width) : flushDoor(f, at, y, d.width));
  }
  for (const g of GALLERIES) drawGallery(m, g);
}
