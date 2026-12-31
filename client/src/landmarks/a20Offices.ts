import type * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { ANNEX, ANNEX_TOP, A20_PLANS, BOX, EAST, FLOOR, GLASS_BOX, PLANT, PLANT_TOP, RAISED, RAISED_TOP, TOP, TOWER_TOP, TOWERS, WEST } from "../a20Plans";
import { DOORS, doorPoint, PATIO_WEST } from "../a20Site";
import type { Obstacle } from "../collision";
import type { Terrain } from "../terrain";
import { DARK } from "./a04Walls";
import { color } from "./a05Shell";
import type { Face } from "./a14Kit";
import { edge, North, span } from "./a16Kit";
import { sidesOf } from "./a18Kit";
import type { EastBuckets } from "./eastShared";

// The three offices at the end of Wes Graham Way (A20), after Street View and the satellite picture: beige precast walls with two
// long bands of windows over a glazed ground floor, glass corners, a glass stair tower, and a glass box that stands out in the west.

const PRECAST = color(0xc2b6a3), JOINT = color(0xa99d8b), ROOF = color(0xb9b7b0), PLANT_WALL = color(0xa9a79f), COPING = color(0xe4e2dc), MULLION = color(0xe6e6e2), TINT = color(0x3f5160), MIRROR = color(0x7f9fb2), SOFFIT = color(0xd8d5cc), CANOPY = color(0xeceae4);
/** Bands of windows of the upper floors, above the ground floor. */
const BANDS: [number, number][] = [[4.95, 7], [9, 11.05]];
const GROUND: [number, number] = [0.45, 3.35];
const panes = (len: number, each = 1.45) => Math.max(1, Math.round(len / each));

/** Glass from the ground up to `y1`, clear of the lawn beside it. */
const low = (f: Face, a: number, b: number, y: number) => Math.max(y, ...[a, (a + b) / 2, b].map(t => f.base(t, 0.4) + 0.25));

function walls(m: North, id: string, top: number, bands: [number, number][]): void {
  const { b } = m, ring = A20_PLANS[id].ring, sides = sidesOf(ring), lens = sides.map(([p, q]) => span(p, q)), wide = (i: number) => lens[(i + lens.length) % lens.length] > 12;
  m.solid(b.panel, ring, -4, top, PRECAST, { roof: ROOF, coping: COPING, rise: 0.3 });
  sides.forEach(([p, q], i) => {
    const f = edge(m, p, q), len = lens[i];
    for (const y of [4.1, 8.1]) if (y < top - 1) f.rect(b.trim, 0, len, y - 0.04, y + 0.04, JOINT, 0.012);
    if (len < 6) return;
    // The outer corners are glass over both upper floors
    const [l, r] = [wide(i - 1) && wide(i) ? 3.4 : 0, wide(i + 1) && wide(i) ? 3.4 : 0];
    for (const [a, c] of [[0.12, l], [len - r, len - 0.12]]) if (c - a > 1) f.glaze(a, c, 4.45, top - 1.1, { panes: 3, bars: bands.length > 1 ? [7.2, 8.8] : [], frame: DARK, glass: TINT });
    const from = l ? l + 0.5 : 0.8, to = r ? len - r - 0.5 : len - 0.8;
    for (const [y0, y1] of bands) f.glaze(from, to, y0, y1, { panes: panes(to - from), frame: DARK, glass: TINT });
    for (let t = Math.ceil((from + 3) / 7.25) * 7.25; t < to - 2; t += 7.25) for (const [y0, y1] of [[3.6, bands[0][0] - 0.12], ...bands.map(([, y], k): [number, number] => [y + 0.12, (bands[k + 1]?.[0] ?? top) - 0.12])]) f.rect(b.trim, t - 0.025, t + 0.025, y0, y1, JOINT, 0.012);
    // Glazing of the ground floor between piers, open where a door stands
    const doors = DOORS.filter(d => d.b === id).map(d => { const [x, z] = toSite(...d.at), u = (q[0] - p[0]) / len, v = (q[1] - p[1]) / len; return { t: (x - p[0]) * u + (z - p[1]) * v, off: Math.abs((z - p[1]) * u - (x - p[0]) * v), width: d.width }; }).filter(d => d.off < 0.6 && d.t > 0 && d.t < len);
    const count = Math.max(1, Math.round((len - 1) / 5)), step = (len - 1) / count;
    for (let k = 0; k < count; k++) {
      let runs: [number, number][] = [[0.5 + k * step + 0.22, 0.5 + (k + 1) * step - 0.22]];
      for (const d of doors) runs = runs.flatMap(([a, c]): [number, number][] => { const e = d.width / 2 + 0.25; return d.t + e <= a || d.t - e >= c ? [[a, c]] : [[a, d.t - e], [d.t + e, c]]; }).filter(([a, c]) => c - a > 0.6);
      for (const [a, c] of runs) { const y = low(f, a, c, GROUND[0]); if (GROUND[1] - y > 0.6) f.glaze(a, c, y, GROUND[1], { panes: panes(c - a), frame: DARK, glass: TINT }); }
    }
    for (const d of doors) { f.door(d.t, 0, d.width, { h: 2.35, glass: 0.88, frame: DARK }); f.glaze(d.t - d.width / 2, d.t + d.width / 2, 2.55, GROUND[1], { panes: 2, frame: DARK, glass: TINT }); }
  });
}

/** The glass stair tower: it runs up the wall from the ground and stands a little above the roof. */
function tower(m: North, id: string): void {
  const { b } = m, ring = TOWERS[id];
  m.solid(b.panel, ring, TOP - 0.05, TOWER_TOP, COPING, { roof: ROOF, coping: COPING, rise: 0.2 });
  const outline = sidesOf(A20_PLANS[id].ring), front = outline.filter(([p, q]) => { const l = span(p, q); return l > 4 && l < 6; }).find(([p, q]) => ring.some(c => Math.hypot(c[0] - p[0], c[1] - p[1]) < 0.3) && ring.some(c => Math.hypot(c[0] - q[0], c[1] - q[1]) < 0.3));
  for (const [p, q] of sidesOf(ring)) { const f = edge(m, p, q), len = span(p, q); f.glaze(0.25, len - 0.25, TOP + 0.55, TOWER_TOP - 0.3, { panes: 4, frame: MULLION, glass: MIRROR }); }
  if (!front) return;
  const f = edge(m, ...front), len = span(...front), y = low(f, 0.2, len - 0.2, 0.35);
  f.glaze(0.25, len - 0.25, y, TOP - 0.35, { panes: 4, bars: [2.6, 4.2, 6.2, 8.2, 10.2], frame: MULLION, glass: MIRROR });
}

export function buildA20Offices(b: EastBuckets, group: THREE.Group, terrain: Terrain): Obstacle[] {
  const make = (id: string) => new North(b, group, terrain, FLOOR[id]), west = make(WEST), east = make(EAST), annex = make(ANNEX), obstacles: Obstacle[] = [];
  walls(west, WEST, TOP, BANDS); walls(east, EAST, TOP, BANDS); walls(annex, ANNEX, ANNEX_TOP, [BANDS[0]]);
  for (const [m, id] of [[west, WEST], [east, EAST]] as const) { tower(m, id); m.solid(b.panel, PLANT[id], TOP - 0.05, PLANT_TOP, PLANT_WALL, { roof: ROOF, coping: COPING, rise: 0.12 }); }
  annex.solid(b.panel, RAISED, ANNEX_TOP - 0.05, RAISED_TOP, COPING, { roof: CANOPY });
  // Machines in a row beside the plant room
  west.units(TOP, Array.from({ length: 9 }, (_, i): [number, number, number, number, number] => { const t = (i + 0.6) / 9.2; return [...toSite(-1013.6 + 13.4 * t + 2.2, 886.7 - 27.3 * t + 1.1), 1.7, 2.1, 1.3]; }));
  // The glass box over the ground floor
  west.solid(b.panel, GLASS_BOX, BOX.from, BOX.to, MULLION, { roof: ROOF, coping: COPING, rise: 0.12, under: SOFFIT });
  const outer = GLASS_BOX.slice(0, 4);
  for (const [p, q] of sidesOf(GLASS_BOX)) if ([p, q].every(c => outer.some(o => Math.hypot(o[0] - c[0], o[1] - c[1]) < 0.01))) { const f = edge(west, p, q), len = span(p, q); f.glaze(0.14, len - 0.14, BOX.from + 0.2, BOX.to - 0.15, { panes: panes(len), bars: [6.1, 8.05, 10.1], frame: MULLION, glass: MIRROR }); }
  // A curved canopy over the main entrance, on two posts
  const door = DOORS[0], at = (out: number, along: number) => toSite(...doorPoint(door, out, along)), arc = Array.from({ length: 11 }, (_, i) => { const t = i / 10 * 2 - 1; return at(0.5 + 2.3 * (1 - t * t), t * 4.6); });
  west.solid(b.trim, [at(0.02, -4.6), ...arc, at(0.02, 4.6)], 3.45, 3.75, CANOPY, { roof: CANOPY, under: SOFFIT });
  for (const s of [-1, 1]) { const [x, z] = at(2.1, s * 2.3); west.post(x, z, -0.4, 3.46, 0.09, DARK); }
  obstacles.push(...west.posts);
  // A low wall round the terrace in the west, open where the walk comes in
  const lie = PATIO_WEST.slice(2, -2).map(p => toSite(...p)), lip = lie.slice(0, lie.findIndex(p => { const [x, z] = toSite(-1033, 835.1); return Math.hypot(p[0] - x, p[1] - z) < 1.6; }) + 1 || lie.length);
  lip.slice(1).forEach((q, i) => {
    const p = lip[i], len = span(p, q); if (len < 0.05) return; const u = (q[0] - p[0]) / len, v = (q[1] - p[1]) / len, ring = ([[-0.05, -0.16], [len + 0.05, -0.16], [len + 0.05, 0.16], [-0.05, 0.16]] as const).map(([s, w]): [number, number] => [p[0] + u * s - v * w, p[1] + v * s + u * w]);
    west.solid(b.panel, ring, -1.6, 0.42, PRECAST, { roof: COPING }); obstacles.push({ footprint: ring.map(c => west.at(...c)), maxY: west.floor + 0.42 });
  });
  return obstacles;
}
