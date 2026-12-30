import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { A17_WALLS, at, CGR, type College, DATUM } from "../a17Plans";
import { a17Flights, BEDS, BENCHES, CHAIRS, GARDEN_BED, LOOP_BED, onCourt, PAVILION, RACKS, RAILS, SAND_COURTS, STORE, TABLES, TURN_BED, WALLS } from "../a17Site";
import type { Obstacle } from "../collision";
import { MASK_ALL_PATHS, pointInRing as inside, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { bar } from "./a01Millar";
import { addLeafyShrub } from "./a05Buildings";
import { addRail } from "./a05Homes";
import { addPrism, color } from "./a05Shell";
import { makeGroundsCtx } from "./aCoreShared";
import { addDrapedCap, addFlatCap, addRingWalls, type EastBuckets } from "./eastShared";
import { DetailFrame } from "./ringRoadDetails";
import { bench, bikeRack, bin, picnicTable } from "./ringRoadFurniture";

// Rails, walls, shelters, seats and planting between the university colleges
// and round Health Services (A17), in plot metres.

const STEEL = color(0x8f979b), IRON = color(0x33373b), CONCRETE = color(0xc6c0b3), TIMBER = color(0x8a6547), WHITE = color(0xe6e4dd), SLATE = color(0x55595c), GLASS = color(0x9db0b5), BLUE = color(0x3f6fae), STONE = color(0x9b958a), SAND = color(0xdcb890), LEAVES = [0x4f6e35, 0x5d7d35, 0x6b7f3d, 0x47653a].map(color), RED = [0x8c4a34, 0x9a6a35, 0x5d7d35].map(color);
export const BINS: Vec2[] = [[-253.4, 44.2], [-170.5, -22.8], [-189, -54.4], [-315.8, 214.6], [-257.2, 67], [-333.4, 67.2], [-189.2, 26.6]], BOLLARDS: Vec2[] = [at("ren", -1.7, 71.4), at("ren", 9.9, 83.3)], BOULDERS: [number, number, number][] = [[-303.2, 122.2, 0.6], [-312.6, 117.2, 0.5], [-341.6, 97.9, 0.45], [-338.6, 101.4, 0.4], [-346.4, 104.6, 0.45], [-200.2, -42.6, 0.7], [-198.2, -41.2, 0.5]];
/** Rails across the end of a landing: college, from u, v to u, v in its frame, and the level. */
const LANDING_ENDS: [College, Vec2, Vec2, number][] = [["ren", [56.96, 98.92], [56.96, 102.58], 4.15], ["stj", [41.99, 84.46], [43.41, 84.46], -0.47]];
/** Rails along landings and terraces of the last build, with the level they stand on. The checks read this. */
export const RAIL_LINES: [Vec2, Vec2, number][] = [];
/** Shrubs of the last build, with their radius. */
export const PLANTED: [number, number, number][] = [];

/** Lamps along the walks and in the lots: place and height. */
export const LAMPS: [number, number, number][] = [
  [-324.4, 90.4, 3.8], [-377.9, 40.4, 3.8], [-329.3, 106.7, 3.8], [-352.4, 103.1, 3.8], [-338.6, 105.3, 3.8], [-373, 56.7, 3.8], [-336.7, 96.6, 3.8], [-308.9, 125.2, 3.8], [-358.1, 133.8, 4.2], [-367.4, 118.9, 4.2], [-371.9, 115.8, 4.2], [-313.3, 59.9, 4.4], [-321.7, 36.4, 4.4], [-320, 8.9, 6],
  [-314.9, 13.7, 6.9], [-438.9, 28.1, 6.9], [-430.2, 50.9, 6.9], [-415.5, 26.8, 7], [-393.4, 124.3, 7.1], [-406.1, 157, 7.4], [-375.1, 183.9, 6.7], [-417.4, 83.3, 6.9], [-373.7, 137.6, 7.4], [-304.9, 224.4, 3.9], [-295.9, 257.9, 3.9], [-253.5, 254.8, 3.9], [-282.7, 261.9, 3.9], [-259.3, 243.2, 3.9],
  [-247.1, 115.9, 3.5], [-201.9, 154.9, 3.5], [-208.7, 79.3, 3.5], [-251.3, 50.1, 3.5], [-232.2, 111.8, 3.5], [-249.5, 97.9, 3.5], [-257.6, 130.3, 3.5], [-271.1, 48.9, 3.5], [-267.3, 90.6, 3.5], [-203.2, 99.2, 3.5], [-198.6, 176.8, 3.5], [-225.9, 86.6, 3.5], [-213, 139.5, 3.9], [-221.7, 151.2, 3.9],
  [-171.4, 116.1, 3.9], [-215, 158.6, 3.9], [-158.2, 62.9, 5.2], [-163, 35.1, 5.2], [-227.2, 28.2, 5.2], [-179.2, 23.6, 5.2], [-258.9, 20.4, 5.2], [-265.6, 143.4, 5.2], [-212.2, 54, 5.2], [-263.3, 8.2, 5.2], [-146.8, -13.7, 4.3], [-148.3, -4.2, 4.3], [-212.7, -33, 4.3], [-189.1, -34.5, 4.3],
  // Along the trails of the park
  [-196.5, 189, 3.9], [-185, 211, 3.9], [-179.6, 232, 3.9], [-215.4, 239, 3.9], [-190.5, 247, 3.9], [-211, 270.5, 3.9], [-236, 288.4, 3.9], [-249.5, 303.8, 3.9], [-257.8, 325.5, 3.9], [-267.4, 354.5, 3.9], [-278.9, 391.3, 3.9], [-271.3, 311, 3.9], [-262.5, 409, 3.9], [-254, 440, 3.9], [-145, 249.5, 3.9], [-240, 201, 3.9],
];

export function buildA17Grounds(b: EastBuckets, world: WorldData, pavement: PavementIndex, terrain: Terrain): Obstacle[] {
  const { obstacles, ground, ring, strip, wall } = makeGroundsCtx(b, pavement, terrain, onCourt, CONCRETE);
  const v3 = (x: number, y: number, z: number): [number, number, number] => { const [e, n] = site(x, z); return [e, y, -n]; };
  const rod = (p: Vec2, y0: number, q: Vec2, y1: number, r: number, col = STEEL) => bar(b, v3(p[0], y0, p[1]), v3(q[0], y1, q[1]), r, col);
  const post = (x: number, z: number, y0: number, y1: number, r: number, col = STEEL) => { const [e, n] = site(x, z); addPrism(b.trim, e, n, y0, y1, r, r, 8, col); obstacles.push({ footprint: ring([x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]), maxY: y1 }); };
  const block = (outline: Vec2[], y0: number, y1: number, col = CONCRETE, solid = true) => { const r = ring(...outline); addRingWalls(b.panel, r, y0, y1, col); addFlatCap(b.panel, r, y1, col); if (solid) obstacles.push({ footprint: r, maxY: y1 }); };

  // ---- Stairs and ramps: rails, and a slab where a foot meets the lawn ----
  const all = terrain.a05Steps?.flights ?? []; RAIL_LINES.length = 0;
  for (const s of a17Flights) {
    const flight = all.find(f => { const [x, z] = toSite(...f.origin); return Math.hypot(x - s.x, z - s.z) < 0.05 && Math.abs(f.top - s.top) < 0.05; }); if (!flight || !s.run) continue;
    const { origin: [e, n], dir: [u, v], half, top, foot, length, landing } = flight, spot = (k: number, side: number): Vec2 => [e + k * u - side * v, n + k * v + side * u], end = toSite(...spot(length + 0.5, 0));
    if (!onCourt(...end) && !pavement.inPathMask(...spot(length + 0.5, 0), MASK_ALL_PATHS, 0)) pavement.concretePads.push([spot(length - 0.04, -half), spot(length + 0.95, -half), spot(length + 0.95, half), spot(length - 0.04, half)]);
    if (top - foot < 0.25) continue;
    // Side by side, two ramps share the rail between them. It stands on the higher one, where someone could fall
    const lines = half > 2.6 ? [0.06 - half, 0, half - 0.06] : [0.06 - half, half - 0.06], beside = (k: number, side: number, least = -Infinity, ramps = false) => all.some(g => { if (g === flight || ramps && !g.ramp) return false; const [p, q] = spot(k, side + Math.sign(side) * 0.3), d = (p - g.origin[0]) * g.dir[0] + (q - g.origin[1]) * g.dir[1], w = (p - g.origin[0]) * -g.dir[1] + (q - g.origin[1]) * g.dir[0]; return Math.abs(w) < g.half && d > -g.landing && d < g.length && g.top - (g.top - g.foot) * Math.max(0, d) / Math.max(g.length, 0.1) > least; });
    for (const side of lines) { const mid = (top + foot) / 2; if (flight.ramp && (beside(length / 2, side, mid + 0.1, true) || side < 0 && beside(length / 2, side, mid - 0.1, true))) continue; addRail(b, spot(0, side), spot(length, side), top, foot + 0.05, 0.95, IRON, 1.2, 0.025); if (landing > 1.05 && side) {
      // A landing is open where paving or another way down goes on at its level. Over a lower one it needs its rail.
      const parts = Math.ceil(landing / 0.3), shut = (k: number) => { const s = -landing + landing * (k + 0.5) / parts, p = spot(s, side + Math.sign(side) * 0.4), [x, z] = toSite(...p); return !beside(s, side, top - 0.2) && !world.buildings.some(w => inside(...p, w.footprint)) && !(Math.abs(ground(x, z) - top) < 0.2 && (onCourt(x, z) || pavement.inPathMask(...p, MASK_ALL_PATHS))); };
      for (let k = 0; k < parts; k++) if (shut(k)) { let end = k + 1; while (end < parts && shut(end)) end++; if (end - k > 1) { const p = spot(-landing + landing * k / parts + 0.05, side), q = spot(-landing + landing * end / parts, side); RAIL_LINES.push([toSite(...p), toSite(...q), top]); addRail(b, p, q, top, top, 0.95, IRON, 1.2, 0.025); } k = end; }
    } }
  }

  // The ends of two landings, where the ground lies lower
  for (const [c, p, q, y] of LANDING_ENDS) { const lines = [at(c, ...p), at(c, ...q)]; RAIL_LINES.push([...lines, y + DATUM[c]] as [Vec2, Vec2, number]); addRail(b, site(...lines[0]), site(...lines[1]), y + DATUM[c], y + DATUM[c], 0.95, IRON, 1.2, 0.025); }

  // ---- Low walls ----
  for (const { line, thick, rise, rail } of WALLS) line.slice(1).forEach((q, i) => {
    const p = line[i], len = Math.hypot(q[0] - p[0], q[1] - p[1]), u: Vec2 = [(q[0] - p[0]) / len, (q[1] - p[1]) / len], ys: number[] = []; if (len < 0.2) return;
    for (let k = 0; k <= Math.ceil(len); k++) for (const side of [-0.6, 0.6]) { const s = len * k / Math.ceil(len); ys.push(ground(p[0] + u[0] * s - u[1] * side, p[1] + u[1] * s + u[0] * side)); }
    const top = Math.max(...ys) + rise; wall([p[0] - u[0] * thick / 2, p[1] - u[1] * thick / 2], [q[0] + u[0] * thick / 2, q[1] + u[1] * thick / 2], thick / 2, Math.min(...ys) - 0.8, top, CONCRETE);
    if (rail) { addRail(b, site(...p), site(...q), top, top, rail, IRON, 1.4, 0.025); obstacles.push({ footprint: strip(p, q, 0.05), maxY: top + rail }); }
  });

  for (const [line, y] of RAILS) line.slice(1).forEach((q, i) => { RAIL_LINES.push([line[i], q, y]); addRail(b, site(...line[i]), site(...q), y, y, 0.95, IRON, 1.4, 0.025); obstacles.push({ footprint: strip(line[i], q, 0.05), maxY: y + 0.95 }); });

  // ---- United College: pavilion, chairs round the fire, and the store by the playing surface ----
  {
    const [cx, cz] = PAVILION, y = ground(cx, cz), long: Vec2 = [0.93, 0.368], wide: Vec2 = [-0.368, 0.93], spot = (a: number, c: number): Vec2 => [cx + long[0] * a + wide[0] * c, cz + long[1] * a + wide[1] * c], [half, side, eave, ridge] = [4.6, 3.8, y + 3, y + 4.5];
    for (const a of [-3.9, 0, 3.9]) { for (const c of [-3.1, 3.1]) post(...spot(a, c), y - 0.4, eave + 0.1, 0.11, TIMBER); rod(spot(a, -3.1), eave, spot(a, 3.1), eave, 0.09, TIMBER); rod(spot(a, 0), eave, spot(a, 0), ridge - 0.15, 0.08, TIMBER); }
    for (const c of [-1, 1]) {
      const [p, q, r, s] = [spot(-half, c * side), spot(half, c * side), spot(half, 0), spot(-half, 0)], low = eave - 0.02, v = (o: Vec2, h: number) => v3(o[0], h, o[1]); rod(spot(-half, c * 3.1), eave, spot(half, c * 3.1), eave, 0.09, TIMBER);
      const face = (lift: number, up: boolean, col = SLATE) => (c > 0) === up ? b.roof.quad(v(p, low + lift), v(q, low + lift), v(r, ridge + lift), v(s, ridge + lift), col) : b.roof.quad(v(s, ridge + lift), v(r, ridge + lift), v(q, low + lift), v(p, low + lift), col);
      face(0.14, true); face(0, false, TIMBER); for (const [f, g, h0, h1] of [[p, q, low, low], [p, s, low, ridge], [q, r, low, ridge]] as [Vec2, Vec2, number, number][]) rod(f, h0 + 0.07, g, h1 + 0.07, 0.09, IRON);
    }
  }
  const chair = (x: number, z: number, tx: number, tz: number) => {
    const [e, n] = site(x, z), [e1, n1] = site(tx, tz), y = ground(x, z), f = new DetailFrame(b.trim, e, n, y, Math.atan2(e1 - e, -(n1 - n)));
    f.box(0, 0.38, 0, 0.62, 0.05, 0.6, BLUE); f.box(0, 0.72, -0.32, 0.6, 0.72, 0.06, BLUE); for (const s of [-1, 1]) { f.box(s * 0.33, 0.56, 0.02, 0.09, 0.05, 0.72, BLUE); f.box(s * 0.33, 0.27, 0.3, 0.07, 0.56, 0.07, BLUE); f.box(s * 0.33, 0.27, -0.28, 0.07, 0.56, 0.07, BLUE); }
    obstacles.push({ footprint: ring([x - 0.4, z - 0.4], [x + 0.4, z - 0.4], [x + 0.4, z + 0.4], [x - 0.4, z + 0.4]), maxY: y + 0.9 });
  };
  {
    const [cx, cz] = [CHAIRS[0] - 1.4, CHAIRS[1] + 0.5], y = ground(cx, cz), [e, n] = site(cx, cz); addPrism(b.panel, e, n, y - 0.2, y + 0.42, 0.75, 0.75, 14, STONE); addPrism(b.panel, e, n, y + 0.36, y + 0.44, 0.5, 0.5, 14, IRON);
    obstacles.push({ footprint: ring([cx - 0.65, cz - 0.65], [cx + 0.65, cz - 0.65], [cx + 0.65, cz + 0.65], [cx - 0.65, cz + 0.65]), maxY: y + 0.45 });
    for (let i = 0; i < 9; i++) { const a = (i + 0.4) / 9 * Math.PI * 2; chair(cx + 2.9 * Math.cos(a), cz + 2.9 * Math.sin(a), cx, cz); }
    const [p, q, r, s] = STORE, base = ground((p[0] + r[0]) / 2, (p[1] + r[1]) / 2), step = (f: Vec2, g: Vec2, t: number): Vec2 => [f[0] + (g[0] - f[0]) * t, f[1] + (g[1] - f[1]) * t];
    for (const [f, g] of [[p, s], [s, r], [r, q]]) wall(f, g, 0.1, base - 0.4, base + 1.55, TIMBER);
    for (let i = 0; i < 4; i++) { const f = (i + 0.12) / 4, g = (i + 0.88) / 4; block([step(step(s, r, f), step(p, q, f), 0.12), step(step(s, r, g), step(p, q, g), 0.12), step(step(s, r, g), step(p, q, g), 0.62), step(step(s, r, f), step(p, q, f), 0.62)], base - 0.1, base + 1.05, i % 2 ? SLATE : STEEL); }
  }

  // ---- Beach volleyball: sand level with the lawn, two posts, and the net or the board round it ----
  for (const { ring: edge, posts: [p, q], net, board } of SAND_COURTS) {
    const sand = ring(...edge), y = Math.max(ground(...p), ground(...q)), tall = net ? 2.45 : 2.6; addDrapedCap(b.trim, sand, terrain, 0.03, SAND); addRingWalls(b.trim, sand, y - 0.3, y + 0.03, SAND);
    if (board) edge.forEach((f, i) => { const g = edge[(i + 1) % edge.length]; rod(f, y + 0.02, g, y + 0.02, 0.05, TIMBER); });
    for (const o of [p, q]) { const [e, n] = site(...o); if (net) post(...o, y - 0.3, y + tall, 0.06, STEEL); else { addPrism(b.trim, e, n, y - 0.3, y + tall, 0.15, 0.15, 4, TIMBER); obstacles.push({ footprint: ring([o[0] - 0.13, o[1] - 0.13], [o[0] + 0.13, o[1] - 0.13], [o[0] + 0.13, o[1] + 0.13], [o[0] - 0.13, o[1] + 0.13]), maxY: y + tall }); } }
    if (!net) continue;
    const on = (t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], parts = 22, low = y + 1.42, high = y + 2.4; rod(p, high, q, high, 0.035, WHITE); rod(p, low, q, low, 0.022, WHITE);
    for (const k of [1, 2, 3]) rod(p, low + (high - low) * k / 4, q, low + (high - low) * k / 4, 0.008, IRON); for (let i = 1; i < parts; i++) rod(on(i / parts), low, on(i / parts), high, 0.008, IRON);
    obstacles.push({ footprint: strip(p, q, 0.04), maxY: high });
  }

  // ---- Pergolas of St. Jerome's and Renison ----
  const pergola = (corners: [Vec2, Vec2, Vec2, Vec2], bars: number, h: number) => {
    const y = Math.max(...corners.map(p => ground(...p))), top = y + h, [p, q, r, s] = corners, mid = (f: Vec2, g: Vec2, t: number): Vec2 => [f[0] + (g[0] - f[0]) * t, f[1] + (g[1] - f[1]) * t];
    for (const o of corners) post(...o, ground(...o) - 0.4, top, 0.08, TIMBER); for (const [f, g] of [[p, q], [s, r]]) rod(f, top, g, top, 0.08, TIMBER);
    for (let i = 0; i <= bars; i++) rod(mid(p, q, i / bars), top + 0.13, mid(s, r, i / bars), top + 0.13, 0.045, TIMBER);
  };
  pergola([at("stj", 43.8, 22), at("stj", 43.8, 28.6), at("stj", 46.6, 28.6), at("stj", 46.6, 22)], 8, 2.6); pergola([[-349.4, 94.4], [-352.9, 99.2], [-350.6, 100.9], [-347.1, 96.1]], 7, 2.6);

  // ---- Shelter with a round roof south of the lot of St. Jerome's ----
  {
    const [nw, ne, se, sw]: Vec2[] = [[-266.3, 160.9], [-260.8, 159.2], [-258.9, 165.9], [-264.4, 167.5]], y = Math.max(ground(-263.6, 160), terrain.heightAt(...site(-261.7, 166))), eave = y + 2.1, crown = y + 3.7, n = 10;
    const place = (t: number, k: number, h: number): [number, number, number] => { const l: Vec2 = [nw[0] + (sw[0] - nw[0]) * t, nw[1] + (sw[1] - nw[1]) * t], r: Vec2 = [ne[0] + (se[0] - ne[0]) * t, ne[1] + (se[1] - ne[1]) * t]; return v3(l[0] + (r[0] - l[0]) * k, h, l[1] + (r[1] - l[1]) * k); }, arch = (i: number): [number, number] => { const a = Math.PI * i / n; return [0.5 - Math.cos(a) / 2, eave + (crown - eave) * Math.sin(a)]; };
    block([nw, ne, se, sw], y - 1.2, y + 0.06, CONCRETE);
    for (let i = 0; i < n; i++) { const [k0, h0] = arch(i), [k1, h1] = arch(i + 1); b.roof.quad(place(1, k0, h0), place(1, k1, h1), place(0, k1, h1), place(0, k0, h0), WHITE); b.panel.tri(place(0, k0, h0), place(0, k1, h1), place(0, 0.5, eave), WHITE); b.panel.tri(place(1, k1, h1), place(1, k0, h0), place(1, 0.5, eave), WHITE); }
    for (const [acc, y0, y1, col] of [[b.panel, y, y + 0.8, WHITE], [b.glass, y + 0.8, eave, GLASS]] as const) addRingWalls(acc, ring(nw, ne, se, sw), y0, y1, col);
    for (const t of [0.15, 0.55]) for (const [k, col] of [[0, IRON], [0.012, GLASS]] as const) { const g = (s: number, h: number) => { const p = place(0, s, h), q = place(0.01, s, h); return [p[0] - (q[0] - p[0]) * (0.5 + k * 10), h, p[2] - (q[2] - p[2]) * (0.5 + k * 10)] as [number, number, number]; }; b.trim.quad(g(t + 0.3 - k, y + 0.02 + k * 5), g(t + k, y + 0.02 + k * 5), g(t + k, eave - 0.05 - k * 5), g(t + 0.3 - k, eave - 0.05 - k * 5), col); }
    obstacles.push({ footprint: ring(nw, ne, se, sw), maxY: crown });
  }

  // ---- Terrace of Conrad Grebel: tables and planters on the deck of the gallery ----
  {
    const y = DATUM.cgr + CGR.terraceTop + 0.03, [a, c, d, f] = CGR.terrace;
    for (const [u, v] of [[a + 3, c + 7], [a + 6.2, c + 12], [a + 3, c + 17], [a + 6.2, c + 22]]) { const [x, z] = at("cgr", u, v), [e, n] = site(x, z), k = new DetailFrame(b.trim, e, n, y, 0.4); k.box(0, 0.37, 0, 0.08, 0.74, 0.08, IRON); k.box(0, 0.74, 0, 0.9, 0.05, 0.9, STEEL); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { k.box(i * 0.85, 0.44, j * 0.85, 0.42, 0.05, 0.42, IRON); k.box(i * 0.85, 0.22, j * 0.85, 0.06, 0.44, 0.06, IRON); } obstacles.push({ footprint: ring([x - 0.9, z - 0.9], [x + 0.9, z - 0.9], [x + 0.9, z + 0.9], [x - 0.9, z + 0.9]), minY: y - 0.2, maxY: y + 0.8 }); }
    for (const v of [c + 6, c + 14.2, c + 22.4]) { const u = d - 0.9, box = [at("cgr", u - 0.4, v - 1), at("cgr", u + 0.4, v - 1), at("cgr", u + 0.4, v + 1), at("cgr", u - 0.4, v + 1)], r = ring(...box); addRingWalls(b.panel, r, y - 0.05, y + 0.5, STONE); addFlatCap(b.panel, r, y + 0.5, color(0x6e4a34)); for (const s of [-0.6, 0, 0.6]) addLeafyShrub(b, ...site(...at("cgr", u, v + s)), y + 0.45, 0.34, 0.5, LEAVES[Math.round(s * 5 + 10) % 4]); obstacles.push({ footprint: r, minY: y - 0.2, maxY: y + 0.9 }); }
    void f;
  }

  // ---- Seats, racks, bins, bollards, stones and the lantern of the round court ----
  const place = (x: number, z: number, dx: number, dz: number) => { const [e, n] = site(x, z), [e1, n1] = site(x + dx, z + dz); return { e, n, y: ground(x, z), yaw: Math.atan2(e1 - e, -(n1 - n)) }; };
  const stop = (x: number, z: number, w: number, d: number, dx: number, dz: number, h: number) => { const l = Math.hypot(dx, dz), u = dx / l, v = dz / l; obstacles.push({ footprint: ring(...([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([p, q]): Vec2 => [x - v * p / 2 + u * q / 2, z + u * p / 2 + v * q / 2])), maxY: ground(x, z) + h }); };
  for (const [x, z, dx, dz] of BENCHES) { const p = place(x, z, dx, dz); bench(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw), { back: true }, 1.8); stop(x, z, 1.8, 0.55, dx, dz, 0.9); }
  for (const [x, z, yaw] of TABLES) { const [e, n] = site(x, z), [qx, qz] = toSite(e - Math.sin(yaw), n + Math.cos(yaw)); picnicTable(new DetailFrame(b.trim, e, n, ground(x, z), yaw)); stop(x, z, 1.8, 1.5, qx - x, qz - z, 0.8); }
  for (const [x, z, dx, dz, n] of RACKS) if (n) { const p = place(x, z, dx, dz); bikeRack(new DetailFrame(b.trim, p.e, p.n, p.y + 0.06, p.yaw), n, Math.round(x), 0.2); stop(x, z, n * 0.8, 1.86, dx, dz, 1); }
  for (const [x, z] of BINS) { const p = place(x, z, 0, 1); bin(new DetailFrame(b.trim, p.e, p.n, p.y, p.yaw)); stop(x, z, 0.6, 0.6, 0, 1, 1); }
  // Lamps: a lantern on a low post by a walk, an arm over the bays on a tall one. One that would stand on paving moves to the edge of it.
  const WAYS: Vec2[] = Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)]), hard = (x: number, z: number, pad: number) => { const p = site(x, z); return onCourt(x, z) || pavement.inParking(...p) || pavement.inPathMask(...p, MASK_ALL_PATHS, pad); };
  const free = (x: number, z: number) => !hard(x, z, 0.35) && WAYS.every(([u, v]) => !onCourt(x + u * 0.35, z + v * 0.35) && !pavement.inParking(...site(x + u * 0.35, z + v * 0.35))) && !A17_WALLS.some(w => inside(x, z, w)) && !world.buildings.some(q => inside(...site(x, z), q.footprint));
  for (const [x0, z0, h] of LAMPS) {
    const spot = [0, 0.5, 0.9, 1.3, 1.7, 2.2].flatMap(r => (r ? WAYS : [[0, 0] as Vec2]).map(([u, v]): Vec2 => [x0 + u * r, z0 + v * r])).find(p => free(...p)); if (!spot) continue;
    const [x, z] = spot, y = terrain.heightAt(...site(x, z)), [e, n] = site(x, z);
    addPrism(b.trim, e, n, y - 0.3, y + 0.35, 0.16, 0.14, 8, CONCRETE); post(x, z, y + 0.3, y + h - 0.1, h > 5 ? 0.08 : 0.055, IRON);
    if (h < 4.6) { addPrism(b.glow, e, n, y + h - 0.42, y + h - 0.12, 0.13, 0.17, 8, color(0xfff4d6)); addPrism(b.trim, e, n, y + h - 0.12, y + h, 0.24, 0.1, 8, IRON); continue; }
    const [u, v] = WAYS.find(([p, q]) => pavement.inParking(...site(x + p * 3, z + q * 3))) ?? WAYS.find(([p, q]) => hard(x + p * 3, z + q * 3, 0)) ?? WAYS[0];
    rod([x, z], y + h - 0.14, [x + u * 1.2, z + v * 1.2], y + h - 0.06, 0.05, IRON); block([[0.75, -0.14], [1.35, -0.14], [1.35, 0.14], [0.75, 0.14]].map(([p, q]): Vec2 => [x + u * p - v * q, z + v * p + u * q]), y + h - 0.16, y + h - 0.02, IRON, false);
  }
  // The board where the trails part
  { const [p, q]: [Vec2, Vec2] = [[-246.2, 292.2], [-244.6, 293.4]], y = Math.max(ground(...p), ground(...q)); for (const o of [p, q]) post(...o, ground(...o) - 0.3, y + 2, 0.05, STEEL); block([[p[0] + 0.03, p[1] - 0.04], [q[0] + 0.03, q[1] - 0.04], [q[0] - 0.03, q[1] + 0.04], [p[0] - 0.03, p[1] + 0.04]], y + 0.95, y + 1.95, color(0x4f6a72), false); }
  for (const [x, z] of BOLLARDS) post(x, z, ground(x, z) - 0.3, ground(x, z) + 1, 0.09, color(0xd9b13a));
  for (const [x, z, r] of BOULDERS) { const [e, n] = site(x, z), y = terrain.heightAt(e, n); addPrism(b.panel, e, n, y - 0.3, y + r * 0.75, r, r * 0.55, 7, STONE); obstacles.push({ footprint: ring([x - r * 0.8, z - r * 0.8], [x + r * 0.8, z - r * 0.8], [x + r * 0.8, z + r * 0.8], [x - r * 0.8, z + r * 0.8]), maxY: y + r * 0.75 }); }
  { const [x, z] = [-307.9, 120], [e, n] = site(x, z), y = terrain.heightAt(e, n); for (const [y0, y1, r0, r1] of [[-0.2, 0.25, 0.42, 0.36], [0.25, 1, 0.13, 0.13], [1, 1.14, 0.18, 0.4], [1.14, 1.5, 0.24, 0.24], [1.5, 1.85, 0.56, 0.08]]) addPrism(b.panel, e, n, y + y0, y + y1, r0, r1, 6, STONE); obstacles.push({ footprint: ring([x - 0.4, z - 0.4], [x + 0.4, z - 0.4], [x + 0.4, z + 0.4], [x - 0.4, z + 0.4]), maxY: y + 1.8 }); }

  // ---- Planting. The soil is part of the paving. Shrubs keep clear of its edge and of everything that stands in it. ----
  const taken: [number, number, number][] = [...BOULDERS, ...BENCHES.map(([x, z]): [number, number, number] => [x, z, 1.1]), ...TABLES.map(([x, z]): [number, number, number] => [x, z, 1.3]), ...BINS.map(([x, z]): [number, number, number] => [x, z, 0.5]), ...LAMPS.map(([x, z]): [number, number, number] => [x, z, 0.35]), [-307.9, 120, 0.7]]; PLANTED.length = 0; let i = 0;
  const blocks = world.buildings.filter(o => !o.minHeight).map(o => o.footprint.map(p => toSite(...p))).filter(r => r.some(([x, z]) => x > -430 && x < -140 && z > -70 && z < 470));
  const fits = (x: number, z: number, r: number, bed: Vec2[]) => Array.from({ length: 8 }, (_, k): Vec2 => [x + r * Math.cos(k * Math.PI / 4), z + r * Math.sin(k * Math.PI / 4)]).every(([u, v]) => inside(u, v, bed) && !pavement.inPathMask(...site(u, v), MASK_ALL_PATHS) && !blocks.some(o => inside(u, v, o))) && taken.every(([u, v, w]) => Math.hypot(u - x, v - z) > w + r);
  [...BEDS, LOOP_BED].forEach((bed, k) => {
    const xs = bed.map(p => p[0]), zs = bed.map(p => p[1]), step = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...zs) - Math.min(...zs)) > 200 ? 1.5 : 1.15, tones = k % 5 === 3 ? RED : LEAVES, low = bed === TURN_BED || bed === GARDEN_BED || bed === LOOP_BED;
    for (let z = Math.min(...zs) + 0.4, row = 0; z < Math.max(...zs); z += step * 0.8, row++) for (let x = Math.min(...xs) + 0.35 + row % 2 * step / 2; x < Math.max(...xs); x += step) {
      const big = 0.42 + (i * 7 % 5) * 0.06, r = [big, 0.36, 0.26].find(size => fits(x, z, size + 0.05, bed)); if (!r || PLANTED.some(([u, v, w]) => Math.hypot(u - x, v - z) < (w + r) * 0.8)) continue;
      PLANTED.push([x, z, r]); addLeafyShrub(b, ...site(x, z), ground(x, z) - 0.05, r, (low ? 0.4 : 0.55) + (i * 3 % 4) * 0.12, tones[i++ % tones.length]);
    }
  });
  return obstacles;
}
