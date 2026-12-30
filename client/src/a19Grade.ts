import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { at, bridgeRing, BRIDGE_GATE, BRIDGE_LENGTH, DATUM, FRAMES, MKV_COMMONS, MKV_FLOOR, REV_BRIDGE, WELL } from "./a19Plans";
import { a19Flights, A19_CIRCLES, A19_LOT_IDS, COURTS, DOORS, doorPoint, FIELD, FIELD_RING, RACKS, rackRing, WELL_FLOOR, WELL_RUN, WELL_TOP, WELL_WALLS } from "./a19Site";
import { pointInRing as inRing, ringTest } from "./pavement";
import { closed, createLattice, crosses, ringBounds, smooth } from "./siteLattice";
import type { Terrain } from "./terrain";
import { walkGrade } from "./walkGrade";
import { ZONES } from "./zones";

// Finished ground of Ron Eydt Village, Mackenzie King Village and the Tutor's
// Houses (A19). First the survey takes the place of the lumps that older paving
// left, and lots and turning circles become even planes. Then every walk, drive
// and court gets a steady grade that is level across.

const OUTLINE = ZONES.get("A19")!.map(p => toSite(...p));
const [X0, Z0, X1, Z1] = (([a, b, c, d]) => [Math.floor(a) - 4, Math.floor(b) - 4, Math.ceil(c) + 4, Math.ceil(d) + 4])(ringBounds(OUTLINE));
/** The main entrance of Mackenzie King Village reaches a little over the border. */
export const A19_PLOTS: Vec2[][] = [OUTLINE, [[-704, 84], [-698.8, 84], [-698.8, 68.4], [-704, 64]].map(([e, n]) => toSite(e, n))];

/** Finished ground on both sides of the common rooms of Mackenzie King Village, where the survey sees their terraces: [u, v, level]. */
const READ: Vec2[] = [[-47.5, -12.6], [30.5, -12.6], [35, 3], [44.5, 3], [44.5, 10.6], [-45, 10.6], [-45, 3]];
/** Levels along the building, in the courtyard, at its south wall and on the lane before it: [u, level]. */
const ROWS: Record<"yard" | "wall" | "lane", Vec2[]> = {
  yard: [[-47, 6.7], [-38, 6.55], [-30, 6.45], [-22, 6.55], [-14.5, 6.6], [-8, 6.5], [0, 6.45], [10, 6.5], [20, 6.6], [27, 6.72]],
  wall: [[-45, 3.28], [-36, 3.36], [-28, 3.4], [-20, 3.42], [-10, 3.41], [0, 3.38], [10, 3.37], [20, 3.35], [30, 3.33], [40, 3.28], [45, 3.28]],
  lane: [[-45, 2.92], [-36, 2.84], [-28, 2.8], [-20, 3.04], [-10, 3.2], [0, 3.24], [10, 3.25], [20, 3.22], [30, 3.28], [40, 3.3], [45, 3.26]],
};
const along = (row: Vec2[], u: number): number => { const i = Math.max(1, Math.min(row.length - 1, row.findIndex(q => q[0] >= u) < 0 ? row.length - 1 : row.findIndex(q => q[0] >= u))), [a, y] = row[i - 1], [b, z] = row[i], t = Math.max(0, Math.min(1, (u - a) / (b - a))); return y + (z - y) * t; };
const beforeCommons = (u: number, v: number): number => v < -2 ? along(ROWS.yard, u) : along(ROWS.wall, u) + (along(ROWS.lane, u) - along(ROWS.wall, u)) * Math.max(0, Math.min(1, (v - 6.5) / 4));
/** The same east of its main entrance, where the survey sees the stair tower: local east and north, and the level. */
const EAST: Vec2[] = [[-714, 77], [-703, 72], [-694, 74.5], [-693.5, 85.5], [-714, 85.5]], EAST_LEVELS: [number, number, number][] = [[-711, 81.6, 3.52], [-707, 82, 3.78], [-703, 82.6, 4.5], [-699, 83, 4.75], [-695.5, 83, 4.87]];
/** From the doors there the ground climbs evenly to the sidewalk of the culdesac. */
const eastRise = (u: number, v: number): number => v > 3.5 ? 3.3 + Math.max(0, u - 43) * 0.075 : 3.41 + Math.max(0, u - 48) * 0.11;
/** The last step reaches as far there, so that the whole climb is even. */
const WALKED = (() => { const ring = ZONES.get("A19")!, i = ring.findIndex((p, k) => { const q = ring[(k + 1) % ring.length]; return Math.abs(p[0] + 703.2) < 0.1 && Math.abs(q[0] + 703.2) < 0.1; }), up = ring[(i + 1) % ring.length][1] > ring[i][1], nib: Vec2[] = [[-703.2, 64.5], [-697.5, 64.5], [-697.5, 80], [-699.5, 82], [-699.5, 86], [-703.2, 86]]; if (i < 0) throw new Error("A19 has no straight eastern border"); return [...ring.slice(0, i + 1), ...(up ? nib : nib.reverse()), ...ring.slice(i + 1)].map(p => toSite(...p)); })();

export function a19Grades(terrain: Terrain, world: WorldData, others: GradeZone[]): GradeZone[] {
  if (terrain.isFlat) return others;
  const { W, D, cell, beside, within, blurred, sampled, distanceShare } = createLattice(X0, X1, Z0, Z1), lift = terrain.parkingLift;
  const inPlot = (x: number, z: number) => A19_PLOTS.some(r => inRing(x, z, r));
  const before = (x: number, z: number, ground: number) => others.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground;
  const old = new Float32Array(W * D), share = distanceShare(inPlot, 40, 9);
  for (let k = 0; k < old.length; k++) { const x = X0 + k % W, z = Z0 + Math.floor(k / W); old[k] = before(x, z, terrain.heightAt(...site(x, z))); }

  // Main roads, the creek with its banks and the neighbours keep their ground
  const held = (line: Vec2[], half: number, over: number) => { beside(line, half + over, (k, d) => { share[k] = Math.min(share[k], smooth((d - half) / over)); }); };
  for (const p of world.paths) if (p.kind === "arterial") held(p.points.map(q => toSite(...q)), 7.5, 7);
  for (const w of world.waterways ?? []) held(w.points.map(q => toSite(...q)), 5, 4);
  for (const l of world.parking ?? []) if (!A19_LOT_IDS.has(l.id)) { const ring = l.footprint.map(q => toSite(...q)); held(closed(ring), 0.8, 5); within(ring, k => { share[k] = 0; }); }

  // The survey without what it saw under and beside the buildings
  const raw = new Float32Array(W * D), known = new Float32Array(W * D).fill(1), hide = (ring: Vec2[], by: number) => { within(ring, k => { known[k] = 0; }); beside(closed(ring), by, k => { known[k] = 0; }); };
  for (let k = 0; k < raw.length; k++) raw[k] = terrain.surveyAt(...site(X0 + k % W, Z0 + Math.floor(k / W))) - lift;
  for (const b of world.buildings) if (b.id !== REV_BRIDGE) { const ring = b.footprint.map(q => toSite(...q)); if (ring.some(p => inPlot(...p))) hide(ring, 1.2); }
  const { x: mx, z: mz, angle } = FRAMES.mkv, [c, s] = [Math.cos(angle), Math.sin(angle)];
  within(READ.map(([u, v]) => at("mkv", u, v)), (k, x, z) => { raw[k] = beforeCommons((x - mx) * c - (z - mz) * s, (x - mx) * s + (z - mz) * c) - lift; known[k] = 1; });
  hide(EAST.map(([e, n]) => toSite(e, n)), 0.1);
  for (const [e, n, y] of EAST_LEVELS) { const k = cell(...toSite(e, n)); raw[k] = y - lift; known[k] = 1; }
  for (let u = 47; u <= 62; u += 1) for (let v = -4.5; v <= 7; v += 1) { const k = cell(...at("mkv", u, v)); raw[k] = eastRise(u, v) - lift; known[k] = 1; }
  for (let u = 45; u <= 50; u += 1) for (let v = -8.5; v < -4.5; v += 1) { const k = cell(...at("mkv", u, v)); raw[k] = 3.43 - lift; known[k] = 1; }
  // Fill the gaps from their edges, coarse steps first
  const aim = raw.slice(), gaps: number[] = []; let sum = 0, n = 0;
  for (let k = 0; k < aim.length; k++) if (known[k]) { sum += aim[k]; n++; }
  for (let k = 0; k < aim.length; k++) if (!known[k]) {
    const x = k % W, z = Math.floor(k / W); if (!x || !z || x === W - 1 || z === D - 1) continue;
    let part = 0, all = 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) for (let r = 1; r < 45; r++) { const p = x + u * r, q = z + v * r; if (p < 0 || q < 0 || p >= W || q >= D) break; if (known[q * W + p]) { part += raw[q * W + p] / r; all += 1 / r; break; } }
    aim[k] = all ? part / all : sum / n; gaps.push(k);
  }
  for (let pass = 0; pass < 200; pass++) for (const k of gaps) aim[k] += ((aim[k - 1] + aim[k + 1] + aim[k - W] + aim[k + W]) / 4 - aim[k]) * 1.7;
  const even = blurred(blurred(aim, 1), 1), h = new Float32Array(W * D);
  for (let k = 0; k < h.length; k++) h[k] = old[k] + (even[k] - old[k]) * share[k];

  // Lots, turning circles and the playing field are planes that fall one way
  const plane = (ring: Vec2[], margin: number, level = false, rise = 0) => {
    let m = [0, 0, 0, 0, 0, 0, 0, 0, 0]; const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    within(ring, (k, x, z) => { const u = x - cx, v = z - cz, y = h[k]; m = [m[0] + 1, m[1] + u, m[2] + v, m[3] + u * u, m[4] + u * v, m[5] + v * v, m[6] + y, m[7] + u * y, m[8] + v * y]; });
    const [c, su, sv, uu, uv, vv, sy, uy, vy] = m, a1 = uu - su * su / c, b1 = uv - su * sv / c, c1 = vv - sv * sv / c, p1 = uy - su * sy / c, q1 = vy - sv * sy / c, det = a1 * c1 - b1 * b1 || 1;
    let gu = (p1 * c1 - q1 * b1) / det, gv = (q1 * a1 - p1 * b1) / det; const most = Math.hypot(gu, gv), cap = level ? 0 : 0.045; if (most > cap) { gu *= cap / most; gv *= cap / most; }
    const g0 = (sy - gu * su - gv * sv) / c + rise, y = (x: number, z: number) => g0 + gu * (x - cx) + gv * (z - cz), set = new Map<number, number>();
    within(ring, k => { set.set(k, 0); }); beside(closed(ring), margin, (k, d) => { if (!set.has(k)) set.set(k, d); });
    for (const [k, d] of set) h[k] += (y(X0 + k % W, Z0 + Math.floor(k / W)) - h[k]) * smooth((margin - d) / (margin - 1)) * Math.min(1, share[k] * 3);
  };
  for (const l of world.parking ?? []) if (A19_LOT_IDS.has(l.id)) plane(l.footprint.map(q => toSite(...q)), l.id === "a19-west" ? 9 : 5, false, l.id === "a19-west" ? 0.5 : 0); // the west circle comes up to the platform
  plane(FIELD_RING, 4, true);

  const level = sampled(h), part = sampled(share);
  const plot: GradeZone["level"] = (x, z, ground) => { const base = before(x, z, ground); return base + (level(x, z) - base) * smooth(part(x, z) * 3); };
  return [...A19_PLOTS.map((ring): GradeZone => ({ ring, level: plot, banks: true })), ...others];
}

/** The last step: steady walks and drives, level ground at every door, and the well of the stair at the common rooms. */
export function a19Walks(world: WorldData, parking: ParkingLot[], terrain: Terrain): GradeZone[] {
  if (terrain.isFlat) return [];
  const lift = terrain.parkingLift, near = world.buildings.filter(b => !b.minHeight && b.id !== REV_BRIDGE).map(b => b.footprint.map(q => toSite(...q))).filter(r => r.some(p => A19_PLOTS.some(q => inRing(...p, q))));
  const bridge = [[1.2, BRIDGE_GATE[0]], [BRIDGE_GATE[1], BRIDGE_LENGTH]].map(([a, b]) => bridgeRing(a, b).map(([u, v]) => at("rev", u, v)));
  const all = [...near, ...bridge], has = all.map(r => ringTest(r)), courts = COURTS.map(c => c.ring);
  // Buildings part the ground. Walls reach a little past their ends, so that no level leaks round a corner.
  const sides = all.flatMap(r => r.map((a, i): [Vec2, Vec2] => [a, r[(i + 1) % r.length]])).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05);
  const barriers = [...WELL_WALLS, ...sides].map(([a, b]): [Vec2, Vec2] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / l * 0.3, v = (b[1] - a[1]) / l * 0.3; return [[a[0] - u, a[1] - v], [b[0] + u, b[1] + v]]; });
  const walls = barriers.map(([a, b]) => ({ a, b, box: ringBounds([a, b], 0.01) }));
  const levels: [Vec2[], number][] = [[WELL_FLOOR, a19Flights[0].foot! - lift]];
  for (const door of DOORS) {
    const half = door.width / 2 + 0.6, y = door.y === undefined ? terrain.heightAt(...site(...doorPoint(door, 1.5))) : door.y + DATUM[door.f] - 0.02 - lift;
    levels.push([[doorPoint(door, -0.3, -half), doorPoint(door, door.landing ?? 2, -half), doorPoint(door, door.landing ?? 2, half), doorPoint(door, -0.3, half)], y]);
  }
  // The end of the west drive of Mackenzie King Village, beside its service door, has the level of that door
  levels.push([[[-63.1, -11.7], [-61.9, -11.7], [-61.9, -9.5], [-63.1, -9.5]].map(([u, v]) => at("mkv", u, v)), MKV_FLOOR + DATUM.mkv - 0.02 - lift]);
  // The playing court is flat
  levels.push([FIELD_RING, terrain.heightAt(...site(FIELD.x, FIELD.z))]);
  // The creek walk passes through the covered bridge at its level
  const [g0, g1] = BRIDGE_GATE; levels.push([bridgeRing(g0 + 0.2, g1 - 0.2, 3.4).map(([u, v]) => at("rev", u, v)), DATUM.rev - 0.03 - lift]);
  const [flight] = a19Flights, turn = FRAMES.mkv.angle, zone = WALKED, out = walkGrade({
    ring: zone, stairs: [flight], doors: [], courts, beds: COURTS.flatMap(c => c.lawns ?? []), pads: [...RACKS.map(r => rackRing(r, 0.3))], keep: [], held: parking.filter(l => A19_CIRCLES.some(c => c.id === l.id)).map(l => l.footprint.map(q => toSite(...q))),
    levels, walls: barriers, inside: (x, z) => has.some(on => on(x, z)),
    apart: (x, z, u, v) => walls.some(({ a, b, box }) => Math.max(x, u) >= box[0] && Math.min(x, u) <= box[2] && Math.max(z, v) >= box[1] && Math.min(z, v) <= box[3] && crosses([a, b], x, z, u, v)),
  }, world, parking, terrain);
  // Under the treads of the stair, with upright sides
  const [ox, oz] = [flight.x, flight.z], foot = flight.foot!, fall = (flight.top - foot) / WELL_RUN, half = (WELL[2] - WELL[0]) / 2 + 0.6, spot = (s: number, w: number): Vec2 => [ox + flight.dx * s + Math.cos(turn) * w, oz + flight.dz * s - Math.sin(turn) * w];
  const pit: GradeZone = { ring: [spot(0.05, -half), spot(0.05, half), spot(WELL[3] - WELL[1] + 0.5, half), spot(WELL[3] - WELL[1] + 0.5, -half)], level: (x, z) => Math.max(foot - 0.03, flight.top - fall * ((x - ox) * flight.dx + (z - oz) * flight.dz) - 0.25) - lift };
  // Under a building the ground has the level just outside the nearest wall. A higher one would come through the wall as spikes.
  const outer = (x: number, z: number): number => { const ground = terrain.heightAt(...site(x, z)); return out.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground; };
  const under = near.map((ring): GradeZone => {
    const area = ring.reduce((sum, a, i) => { const b = ring[(i + 1) % ring.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0), way = Math.sign(area), edges: { a: Vec2; u: number; v: number; len: number; ys: number[] }[] = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) return;
      const u = (b[0] - a[0]) / len, v = (b[1] - a[1]) / len, n = Math.max(1, Math.ceil(len / 0.5)), ys: number[] = [];
      for (let q = 0; q <= n; q++) { const s = len * q / n, p: Vec2 = [a[0] + u * s + v * way * 0.4, a[1] + v * s - u * way * 0.4]; ys.push(has.some(on => on(...p)) ? NaN : outer(...p)); }
      edges.push({ a, u, v, len, ys });
    });
    return { ring, level: (x, z, ground) => {
      // Every wall counts, and the nearest one counts most, so that the ground does not break in the middle
      let sum = 0, all = 0;
      for (const { a, u, v, len, ys } of edges) {
        const s = Math.max(0, Math.min(len, (x - a[0]) * u + (z - a[1]) * v)), d = Math.hypot(a[0] + u * s - x, a[1] + v * s - z);
        const at = s / len * (ys.length - 1), i = Math.min(ys.length - 2, Math.floor(at)), [p, q] = [ys[i], ys[i + 1]], l = Number.isNaN(p) ? q : Number.isNaN(q) ? p : p + (q - p) * (at - i);
        if (!Number.isNaN(l)) { const w = Math.min(len, 1) / (d * d + 0.02) ** 2; sum += w * l; all += w; }
      }
      return all ? sum / all : ground;
    } };
  });
  // At the corner of the wall beside the west service door one point belongs to neither side, and would stand up through the forecourt
  const corner: GradeZone = { ring: [[-62.5, -10.5], [-61.5, -10.5], [-61.5, -9.4], [-62.5, -9.4]].map(([u, v]) => at("mkv", u, v)), level: () => MKV_FLOOR + DATUM.mkv - 0.02 - lift };
  return [pit, corner, ...under, ...out];
}
export { MKV_COMMONS, WELL_TOP };
