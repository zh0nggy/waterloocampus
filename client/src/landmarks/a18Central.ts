import type { Vec2 } from "@wc/shared";
import { boxRing, type Box } from "../a14Plans";
import { CENTRAL, CENTRAL_ID, TERRACE_BEDS } from "../a18Plans";
import { site } from "../a05Site";
import { ringTest } from "../pavement";
import { addLeafyShrub } from "./a05Buildings";
import { edge, span } from "./a16Kit";
import { BRICK, CAP, color, CONCRETE, DARKROOF, flushDoor, glassDoor, Hall, LIME, PANE, RIM, sidesOf } from "./a18Kit";
import { addTree } from "./eastShared";

// The dining hall and common rooms in the middle of Village 1 (A18), with the
// terrace on its roof. Heights are measured from the level of the village.

const MASONRY = color(0x744034), PAVING = color(0xbab3a4), JOINT = color(0x99917f), SOIL = color(0x4b3b31), YELLOW = color(0xd0a13c), WASH = color(0xc9c5b8), METALGREY = color(0x8a8f90), LEAVES = [0x5d7a3a, 0x6f8a3f, 0x4f6d38].map(color);

/** Posts of the hoops of the ball court. */
export const HOOPS: Vec2[] = [[-426.36, -306.28], [-426.36, -281.32]];

export function buildCentral(m: Hall): void {
  const { b } = m, { body, deck, north, northTop, hall, hallTop, low, lowTop, stack, plants, heads } = CENTRAL;
  // Brick below, a wall washed white beside the ball court, and a paved deck between pale edges
  m.mass(b.brick, body, deck - 0.03, BRICK, { roof: PAVING, rim: null });
  for (const [p, q] of sidesOf(body)) {
    const f = edge(m, p, q), l = span(p, q), base = Math.min(m.ground(...p), m.ground(...q)) - 0.6;
    const on = (axis: 0 | 1, k: number) => Math.abs(p[axis] - k) + Math.abs(q[axis] - k) < 0.1;
    const pale = on(0, -418.52) || on(0, -368.28) || on(1, -292.04) || on(1, -279.14) && p[0] < -410 || on(0, -394.37) || on(0, -402.39) || on(1, -261.72);
    if (pale) f.rect(b.panel, 0, l, base, 4.88, p[0] < -410 ? WASH : LIME, 0.02);
  }
  /** A run of windows over a pale base, with piers between the bays. */
  const bays = (p: Vec2, q: Vec2, piers: number[], panes: number, sill: number, wide = 0.32) => {
    const f = edge(m, p, q), l = span(p, q), low = Math.min(m.ground(...p), m.ground(...q)) - 0.6;
    f.rect(b.panel, 0, l, low, sill, LIME, 0.03); f.box(b.trim, 0, l, sill - 0.08, sill, 0.1, LIME);
    f.glaze(0.02, l - 0.02, Math.max(sill + 0.04, 0), 4.86, { panes, bars: [4.27], frame: RIM, glass: PANE, rim: 0.04, out: 0.03 });
    for (const s of piers) f.box(b.panel, s - wide / 2, s + wide / 2, -0.7, 4.9, 0.36, LIME);
  };
  bays([-444.22, -252.15], [-419.86, -252.15], Array.from({ length: 8 }, (_, i) => 0.2 + 3.48 * i), 14, 1.5); bays([-416.07, -252.15], [-413.18, -252.15], [-0.25, 2.8], 2, 1.5); bays([-409.23, -252.15], [-404.59, -252.15], [0.2, 4.79], 3, 0.86);
  bays([-379.1, -254.43], [-379.1, -272.19], [0, 5.92, 11.84, 17.76], 12, 1.49, 0.4); bays([-365.45, -279.18], [-365.45, -286.38], [0.2, 3.4, 7.05], 5, 1.58);
  { const f = edge(m, [-365.45, -290.65], [-365.45, -291.99]); f.box(b.panel, 0.94, 1.26, -0.3, 4.9, 0.3, LIME); }
  // Kitchen windows and the three loading bays with their canopy
  { const f = edge(m, [-368.28, -306.36], [-418.52, -306.36]), at = (x: number) => -368.28 - x;
    for (const [p, q, n] of [[-378.41, -394.13, 10], [-396.24, -401.5, 3]] as const) f.glaze(at(p), at(q), 1.76, 4.13, { panes: n, bars: [3.4], frame: RIM, glass: PANE, rim: 0.05 });
    f.box(b.trim, at(-403.15), at(-418.36), 4.14, 4.4, 2.24, CONCRETE); f.box(b.trim, at(-403.1), at(-418.41), 4.4, 4.46, 2.3, CAP);
    for (const x of [-418.1, -413.3, -408.35, -403.5]) { m.post(x, -306.94, -0.5, 1.75, 0.09, YELLOW); } }
  // Doors: a glazed wall round each, and a canopy on slim posts
  m.entries(CENTRAL_ID, (f, at, y, d) => {
    if (d.look === "shutter") { f.rect(b.trim, at - d.width / 2 - 0.1, at + d.width / 2 + 0.1, y - 0.05, 3.95, RIM, 0.03); f.shutter(at - d.width / 2, at + d.width / 2, y, 3.85, METALGREY); return; }
    if (d.look === "flush") { flushDoor(f, at, y, d.width); return; }
    if (d.width < 2) { glassDoor(f, at, y, d.width); return; }
    f.glaze(at - 2, at + 2, y + 0.03, 4.42, { panes: 4, bars: [3.4], frame: RIM, glass: PANE, rim: 0.05, out: 0.03 }); glassDoor(f, at, y, d.width, 2.55);
  });
  for (const [a, c, d, e, y] of [[-449.16, -275.06, -446.55, -269.7, 3.87], [-413.41, -252.1, -408.93, -246.41, 3.46], [-365.5, -290.9, -360.44, -286.16, 3.46]]) { const ring = boxRing([a, c, d, e]); m.slab(ring, y, y + 0.27, CONCRETE); m.belt(ring, y + 0.05, y + 0.32, CAP, 0.05); }
  for (const [x, z] of [[-448.89, -274.64], [-448.89, -270.12], [-413.1, -246.7], [-409.24, -246.7], [-360.74, -290.6], [-360.74, -286.46]]) m.post(x, z, -0.5, 3.9, 0.07, RIM);

  // Three recycling bins and a notice board beside the west doors
  { const f = edge(m, [-446.6, -279.14], [-446.6, -266.67]), at = (z: number) => z + 279.14, y = CENTRAL.floor; f.box(b.trim, at(-268.75), at(-267.35), y - 0.1, y + 1.02, 0.55, CAP);
    [0xb9c23c, 0x3f8f5a, 0x3c74a6].forEach((c, i) => f.rect(b.trim, at(-268.69) + i * 0.44, at(-268.69) + i * 0.44 + 0.4, y + 0.08, y + 0.86, color(c), 0.56)); f.box(b.trim, at(-269.5), at(-268.95), y + 0.95, y + 2.2, 0.06, CAP); f.rect(b.trim, at(-269.44), at(-269.01), y + 1.95, y + 2.1, YELLOW, 0.07); }

  // Paving of the terrace: darker bands in a grid
  const clear = (x: number, z: number) => x > -410 && x < -375 && z < -276.5 && (z < -291.9 || x > -398.2 && x < -382.2) || x > -394.4 && z > -279.7 && x < -379 || x > -420.2 && x < -409.9 && z > -266.4;
  const within = ringTest(body);
  for (let x = -443; x < -366; x += 2.4) stripes(x, true); for (let z = -304; z < -252; z += 4.35) stripes(z, false);
  function stripes(line: number, up: boolean): void {
    const [from, to] = up ? [-306.1, -252.4] : [-446.3, -365.7]; let start: number | null = null;
    for (let s = from; s <= to + 0.3; s += 0.3) { const [x, z] = up ? [line, s] : [s, line], ok = s <= to && within(x - 0.2, z - 0.2) && within(x + 0.2, z + 0.2) && !clear(x, z); if (ok && start === null) start = s; if (!ok && start !== null) { if (s - start > 0.6) m.flat(up ? [line - 0.14, start, line + 0.14, s - 0.3] : [start, line - 0.14, s - 0.3, line + 0.14], deck + 0.005, JOINT); start = null; } }
  }
  // Railing round the terrace, open where the three stairs arrive
  const gaps: [number, number][] = [[-399.24, -261.72], [-445.41, -266.67], [-366.865, -292.04]], half = [3.2, 1.25, 1.45];
  for (const [p, q] of sidesOf(body)) {
    const l = span(p, q), u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l, cuts = gaps.flatMap(([x, z], i): [number, number][] => { const s = (x - p[0]) * u + (z - p[1]) * v, off = Math.abs((x - p[0]) * v - (z - p[1]) * u); return off < 0.1 && s > 0 && s < l ? [[s - half[i], s + half[i]]] : []; });
    const open: [number, number][] = []; let s = 0; for (const [a, c] of cuts) { if (a - s > 0.3) open.push([s, a]); s = c; } if (l - s > 0.3) open.push([s, l]);
    const f = edge(m, p, q); f.box(b.panel, -0.14, l + 0.14, 4.86, deck, 0.14, CONCRETE, -0.2);
    for (const [a, c] of open) { f.box(b.panel, a > 0 ? a : -0.14, c < l ? c : l + 0.14, deck - 0.02, 5.94, 0.14, CONCRETE, -0.2); const at = (t: number): Vec2 => [p[0] + u * t, p[1] + v * t]; if (hidden(...at((a + c) / 2))) continue; m.rail(at(a), at(c), 5.94, 5.94, 0.6, RIM, 1.6); m.fence(at(a), at(c), deck + 1.2); }
  }
  function hidden(x: number, z: number): boolean { return x > -394.4 && x < -379 && z > -279 || z < -306 && x > -410 && x < -375.2; }

  // Upper storey in dark brick between pale beams
  const upper = (ring: Vec2[], top: number, y0: number, y1: number, windows: Record<string, [number, number][]>) => {
    m.mass(b.brick, ring, top, MASONRY, { from: deck - 0.05 }); m.belt(ring, top - 0.6, top - 0.12, LIME, 0.05); m.belt(ring, deck - 0.05, deck + 0.43, LIME, 0.04);
    for (const [p, q] of sidesOf(ring)) { const along = Math.abs(p[0] - q[0]) < 0.01, key = (along ? "x" : "z") + Math.abs(along ? p[0] : p[1]).toFixed(0), f = edge(m, p, q); for (const [s, t] of windows[key] ?? []) { if ([s, t].some(w => (w - (along ? p[1] : p[0])) * (w - (along ? q[1] : q[0])) > 0)) continue; /* on the other wall in this line */ const a = Math.abs(s - (along ? p[1] : p[0])), c = Math.abs(t - (along ? p[1] : p[0])); f.glaze(Math.min(a, c), Math.max(a, c), y0, y1, { panes: Math.max(2, Math.round(Math.abs(t - s) / 1.5)), frame: RIM, glass: PANE, rim: 0.08 }); for (const e of [a, c]) f.box(b.trim, e - 0.14, e + 0.14, y0 - 0.2, y1 + 0.2, 0.08, LIME); } }
  };
  upper(north, northTop, 6.47, 8.46, {
    x375: [[-306.17, -301.73], [-301.35, -296.9], [-296.52, -292.08]], x382: [[-291.7, -287.99], [-287.61, -283.89], [-283.51, -279.8]], x398: [[-291.7, -286.94], [-286.56, -281.8], [-281.42, -276.66]], x410: [[-306.17, -301.73], [-301.35, -296.9], [-296.52, -292.08]],
    z276: [[-397.95, -394.56]], z292: [[-409.84, -406.26], [-405.88, -402.29], [-401.91, -398.33], [-382.01, -375.34]], z306: [[-409.84, -405.24], [-404.86, -400.25], [-389.91, -385.31], [-384.93, -380.32], [-379.94, -375.34]],
  });
  upper(boxRing(hall), hallTop, 6.28, 9.44, { x379: [[-270.18, -265.94], [-265.56, -261.33], [-260.95, -256.71], [-256.33, -252.09]], x394: [[-275.3, -276.2], [-265.56, -261.33], [-260.95, -256.71], [-251.71, -247.47]] });
  // Lantern over the dining room, the chimney, and machines on the roofs
  m.mass(b.panel, boxRing(low), lowTop, CONCRETE, { from: deck - 0.05, roof: DARKROOF }); m.box(b.panel, [-416.05, -267.41, -413.77, -265.49], deck, 7.24, CONCRETE, { roof: DARKROOF });
  for (const x of [-419.17, -416.42, -413.67, -410.92]) m.box(b.trim, [x - 0.04, -266.1, x + 0.04, -252.3], lowTop - 0.02, lowTop + 0.1, RIM, { roof: RIM });
  for (const [a, c, d, e, y] of stack) m.box(b.panel, [a, c, d, e], deck - 0.05, y, CONCRETE, { roof: CONCRETE });
  plants.forEach(([a, c, d, e, y]) => { const from = northTop - 0.05; m.mass(b.panel, boxRing([a, c, d, e]), y, CONCRETE, { from }); const x = (a + d) / 2, z = (c + e) / 2; m.box(b.trim, [x - 1.4, z - 0.7, x + 1.4, z + 0.7], y, y + 0.35, RIM, { roof: DARKROOF }); for (const k of [-0.7, 0, 0.7]) m.post(x + k, c + 1, y - 0.05, y + 0.6, 0.12, RIM); });
  // Heads of the stairs to the tunnels: glass on a pale base
  for (const [a, c, d, e, y] of heads) {
    const ring = boxRing([a, c, d, e] as Box); m.mass(b.panel, ring, y, LIME, { rim: null }); m.belt(ring, y - 0.25, y + 0.02, CAP, 0.06);
    for (const [p, q] of sidesOf(ring)) { const l = span(p, q), mid: Vec2 = [(p[0] + q[0]) / 2 - (q[1] - p[1]) / l * 0.3, (p[1] + q[1]) / 2 + (q[0] - p[0]) / l * 0.3], sill = Math.max(0.67, m.ground(...mid) + 0.35) + (y > 4 ? 0.85 : 0); if (l < 1 || within(...mid) || heads.some(([p0, p1, p2, p3]) => mid[0] > p0 && mid[0] < p2 && mid[1] > p1 && mid[1] < p3)) continue; edge(m, p, q).glaze(0.1, l - 0.1, sill, y - 0.3, { panes: Math.max(1, Math.round(l / 1.2)), frame: RIM, glass: PANE, rim: 0.05 }); }
  }
  // Beds and lamps on the terrace
  TERRACE_BEDS.forEach(([a, c, d, e, h], i) => {
    m.box(b.panel, [a, c, d, e], deck - 0.02, deck + 0.42, LIME, { roof: LIME }); m.solids.push([a, c, d, e, deck + 0.42]); m.flat([a + 0.16, c + 0.16, d - 0.16, e - 0.16], deck + 0.435, SOIL);
    const [x, z] = [(a + d) / 2, (c + e) / 2], y = m.floor + deck + 0.4; if (h > 1.5) addTree(b, ...site(x, z), y, "young", h + 0.6, i * 37 + 5);
    for (const [u, v] of h > 2.9 ? [[-0.3, -0.25], [0.3, -0.28], [-0.28, 0.28], [0.3, 0.26]] : h > 1.5 ? [[-0.25, 0.25]] : [[-0.22, -0.2], [0.2, 0.2]]) addLeafyShrub(b, ...site(x + (d - a) * u, z + (e - c) * v), y, 0.5, 0.6, LEAVES[(i + (u > 0 ? 1 : 0)) % 3]);
  });
  for (const [x, z] of [[-443.62, -276.8], [-442.2, -255.3], [-429.29, -270.38], [-410.35, -290.82], [-368.95, -280.77], [-372.97, -299.09], [-398.11, -264.2]]) { m.post(x, z, deck - 0.05, 8.7, 0.05, CAP); m.box(b.trim, [x - 0.28, z - 0.28, x + 0.28, z + 0.28], 8.7, 8.82, RIM, { roof: RIM, under: RIM }); }
  // Hoops of the ball court
  for (const [i, way] of [[0, 1], [1, -1]]) { const [x, z] = HOOPS[i], y = 0.7; m.post(x, z, y - 0.6, y + 3.3, 0.07, CAP); m.box(b.trim, [x - 0.04, Math.min(z, z + way * 0.9), x + 0.04, Math.max(z, z + way * 0.9)], y + 3.15, y + 3.25, CAP, { roof: CAP, under: CAP }); m.box(b.panel, [x - 0.9, z + way * 0.9 - 0.03, x + 0.9, z + way * 0.9 + 0.03], y + 2.85, y + 3.9, color(0xe9e6de), { roof: color(0xe9e6de), under: color(0xe9e6de) }); const c = z + way * 1.2, r = 0.23; m.tube(Array.from({ length: 13 }, (_, i): [number, number, number] => [x + r * Math.cos(i * Math.PI / 6), y + 3.05, c + r * Math.sin(i * Math.PI / 6)]), 0.018, color(0xc8552f), 5); }
}
