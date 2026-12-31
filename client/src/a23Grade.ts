import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { A23_WALLS, box, DATUM, DECK_RING, OPENTEXT_LINK, OT1, RAMP, ringAt } from "./a23Plans";
import { A23_LOT_IDS, COURTS, DOORS, doorPoint, onCourt, onLot, RACKS, rackRing, ROUNDABOUT, YARD } from "./a23Site";
import { pointInRing as inRing, ringTest } from "./pavement";
import { closed, createLattice, crosses, ringBounds, smooth } from "./siteLattice";
import type { Terrain } from "./terrain";
import { walkGrade } from "./walkGrade";
import { ZONES } from "./zones";

// Finished ground of the OpenText buildings and the Accelerator Centre (A23).
// The survey takes the place of the lumps that older paving left, without what it
// saw of the buildings and the parking deck. Car parks keep their long, gentle
// falls, and every walk, lane and court gets a steady grade that is level across.

/** The area up to the edge of the map, and both sides of Hagey Boulevard with the whole roundabout, so that the ground has no seam in the middle of the street. */
const OUTLINE: Vec2[] = (([, , , d, e]): Vec2[] => [[-318.5, -1119], [38, -944], [38, -814], [52, -806], [52, -752], [38, -744], [38, -652.3], d, e])(ZONES.get("A23")!.map(p => toSite(...p)));
const [X0, Z0, X1, Z1] = (([a, b, c, d]) => [Math.floor(a) - 4, Math.floor(b) - 4, Math.ceil(c) + 4, Math.ceil(d) + 4])(ringBounds(OUTLINE));
/** The lower parking floor lies at most this high, so that one can stand below the beams of the deck. */
const FLOOR_MOST = 13.75;
const DECK_FLOOR = ringAt("deck", DECK_RING);
/** Level ground along the whole foot of the ramp, so that no corner of it sticks out. */
const RAMP_FOOT = ringAt("deck", box([RAMP.left - 0.5, RAMP.foot - 1.5, RAMP.right + 0.5, RAMP.foot + 1]));

export function a23Grades(terrain: Terrain, world: WorldData, others: GradeZone[]): GradeZone[] {
  if (terrain.isFlat) return others;
  const { W, D, beside, within, blurred, sampled, distanceShare } = createLattice(X0, X1, Z0, Z1), lift = terrain.parkingLift;
  const inPlot = (x: number, z: number) => inRing(x, z, OUTLINE);
  const before = (x: number, z: number, ground: number) => others.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground;
  const old = new Float32Array(W * D), share = distanceShare(inPlot, 40, 9);
  for (let k = 0; k < old.length; k++) { const x = X0 + k % W, z = Z0 + Math.floor(k / W); old[k] = before(x, z, terrain.heightAt(...site(x, z))); }
  // Ponds with their banks, main roads and the neighbours keep their ground
  const held = (line: Vec2[], half: number, over: number) => { beside(line, half + over, (k, d) => { share[k] = Math.min(share[k], smooth((d - half) / over)); }); };
  for (const p of world.paths) if (p.kind === "arterial") held(p.points.map(q => toSite(...q)), 7.5, 7);
  for (const w of world.waterways ?? []) held(w.points.map(q => toSite(...q)), 5, 4);
  for (const w of world.water ?? []) { const ring = w.footprint.map(q => toSite(...q)); held(closed(ring), 3, 6); within(ring, k => { share[k] = 0; }); }
  const lots = (world.parking ?? []).filter(l => A23_LOT_IDS.has(l.id) || l.footprint.some(p => inPlot(...toSite(...p))));
  for (const l of world.parking ?? []) if (!lots.includes(l)) { const ring = l.footprint.map(q => toSite(...q)); held(closed(ring), 0.8, 5); within(ring, k => { share[k] = 0; }); }

  const raw = new Float32Array(W * D), known = new Float32Array(W * D).fill(1), hide = (ring: Vec2[], by: number) => { within(ring, k => { known[k] = 0; }); beside(closed(ring), by, k => { known[k] = 0; }); };
  for (let k = 0; k < raw.length; k++) raw[k] = terrain.surveyAt(...site(X0 + k % W, Z0 + Math.floor(k / W))) - lift;
  for (const b of world.buildings) if (b.id !== OPENTEXT_LINK) { const ring = b.footprint.map(q => toSite(...q)); if (ring.some(p => inPlot(...p))) hide(ring, 1.5); }
  hide(DECK_FLOOR, 1.5);
  // Fill the gaps from their edges, coarse steps first
  const aim = raw.slice(), gaps: number[] = []; let sum = 0, n = 0;
  for (let k = 0; k < aim.length; k++) if (known[k]) { sum += aim[k]; n++; }
  for (let k = 0; k < aim.length; k++) if (!known[k]) {
    const x = k % W, z = Math.floor(k / W); if (!x || !z || x === W - 1 || z === D - 1) continue;
    let part = 0, all = 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) for (let r = 1; r < 90; r++) { const p = x + u * r, q = z + v * r; if (p < 0 || q < 0 || p >= W || q >= D) break; if (known[q * W + p]) { part += raw[q * W + p] / r; all += 1 / r; break; } }
    aim[k] = all ? part / all : sum / n; gaps.push(k);
  }
  for (let pass = 0; pass < 200; pass++) for (const k of gaps) aim[k] += ((aim[k - 1] + aim[k + 1] + aim[k - W] + aim[k + W]) / 4 - aim[k]) * 1.7;
  const even = blurred(blurred(aim, 1), 1), h = new Float32Array(W * D);
  // Asphalt has no ripples: each lot follows the survey only in its long falls
  // Only its own ground counts, or the bank beside a drive would tilt it.
  const asphalt = new Float32Array(W * D);
  for (const l of lots) { const ring = l.footprint.map(q => toSite(...q)); within(ring, k => { asphalt[k] = 1; }); }
  for (const l of lots) for (const hole of l.holes ?? []) { const ring = hole.map(q => toSite(...q)), [a, b, c, d] = ringBounds(ring); if ((c - a) * (d - b) > 1500) { within(ring, k => { asphalt[k] = 0; }); beside(closed(ring), 1.5, k => { asphalt[k] = 1; }); } }
  const own = aim.map((y, k) => y * asphalt[k]), sums = blurred(blurred(own, 7), 7), weight = blurred(blurred(asphalt, 7), 7), calm = sums.map((y, k) => weight[k] > 0.004 ? y / weight[k] : aim[k]);
  for (const l of lots) for (const r of [l.footprint, ...l.holes ?? []]) beside(closed(r.map(q => toSite(...q))), 1.5, k => { asphalt[k] = 1; });
  const flat = blurred(asphalt, 3);
  for (let k = 0; k < h.length; k++) { const t = smooth(asphalt[k] ? 1 : flat[k] * 1.6), y = even[k] + (calm[k] - even[k]) * t; h[k] = old[k] + (y - old[k]) * share[k]; }
  const beyond = new Map<number, number>(); beside(closed(DECK_FLOOR), 14, (k, d) => { beyond.set(k, d); }); within(DECK_FLOOR, k => { beyond.set(k, 0); });
  for (const [k, d] of beyond) h[k] = Math.min(h[k], FLOOR_MOST - lift + d * 0.045);
  const foot = new Map<number, number>(); beside(closed(RAMP_FOOT), 7, (k, d) => { foot.set(k, d); }); within(RAMP_FOOT, k => { foot.set(k, 0); });
  const flush = [...foot].filter(([, d]) => !d).reduce((sum, [k], _, all) => sum + h[k] / all.length, 0); for (const [k, d] of foot) h[k] += (flush - h[k]) * smooth(1 - d / 7);
  // The fenced yard behind OpenText 1 rises gently to the east, as in the survey. The bank to the lot south of it stays outside, and the paving beside it keeps its level
  const yard = new Map<number, number>(); beside(closed(YARD), 2.2, (k, d) => { if (!onLot(X0 + k % W, Z0 + Math.floor(k / W))) yard.set(k, d); }); within(YARD, k => { yard.set(k, 0); });
  const joins = (x: number, z: number) => !(x < -310 && z > -925) && (onLot(x, z) || onCourt(x, z) && !inRing(x, z, YARD)) || x < -321.5 && onCourt(x, z) && !inRing(x, z, YARD);
  const lotNear = (x: number, z: number): number => { let near = 3.5; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (joins(x + i, z + j)) near = Math.min(near, Math.hypot(i, j)); return near; };
  for (const [k, d] of yard) { const x = X0 + k % W, z = Z0 + Math.floor(k / W); h[k] += (11.66 + 0.06 * (x + 314) + 0.04 * (z + 930) - lift - h[k]) * smooth(1 - d / 2.2) * smooth((lotNear(x, z) - 0.6) / 2.6); }
  // The survey is too high at the corner of OpenText 1 beside the lower terrace, and right at a corner the lawn keeps this level
  const corner = ringAt("ot1", [[OT1[0], OT1[3]]])[0]; beside([corner, [corner[0] + 0.01, corner[1]]], 3.5, (k, d) => { h[k] += (Math.min(h[k], 10.2) - h[k]) * smooth(1.25 - d / 2.8); });

  const level = sampled(h), part = sampled(share);
  const plot: GradeZone["level"] = (x, z, ground) => { const base = before(x, z, ground); return base + (level(x, z) - base) * smooth(part(x, z) * 3); };
  return [{ ring: OUTLINE, level: plot, banks: true }, ...others];
}

/** The outline of a lot with a slit to each large plot inside it, so that the plot does not count as asphalt. */
const slit = (lot: ParkingLot): ParkingLot => ({ ...lot, footprint: (lot.holes ?? []).reduce((ring: Vec2[], hole) => {
  const turn = (r: Vec2[]) => r.reduce((sum, [a, b], i) => { const [c, d] = r[(i + 1) % r.length]; return sum + a * d - c * b; }, 0) / 2; if (Math.abs(turn(hole)) < 150) return ring;
  let best = Infinity, i = 0, j = 0; ring.forEach((p, a) => hole.forEach((q, b) => { const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best) { best = d; i = a; j = b; } }));
  const inner = turn(hole) * turn(ring) > 0 ? [...hole].reverse() : hole, k = inner.indexOf(hole[j]); return [...ring.slice(0, i + 1), ...inner.slice(k), ...inner.slice(0, k + 1), ...ring.slice(i)];
}, lot.footprint) });

/** The last step: steady walks and lanes, and level ground at every door. */
export function a23Walks(world: WorldData, parking: ParkingLot[], terrain: Terrain): GradeZone[] {
  if (terrain.isFlat) return [];
  const lift = terrain.parkingLift, near = A23_WALLS;
  const has = near.map(r => ringTest(r)), courts = COURTS.map(c => c.ring);
  const sides = near.flatMap(r => r.map((a, i): [Vec2, Vec2] => [a, r[(i + 1) % r.length]])).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05);
  const barriers = sides.map(([a, b]): [Vec2, Vec2] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / l * 0.3, v = (b[1] - a[1]) / l * 0.3; return [[a[0] - u, a[1] - v], [b[0] + u, b[1] + v]]; });
  const walls = barriers.map(([a, b]) => ({ a, b, box: ringBounds([a, b], 0.01) }));
  const levels: [Vec2[], number][] = DOORS.map(door => {
    const half = door.width / 2 + 0.6, y = door.y === undefined ? terrain.heightAt(...site(...doorPoint(door, 1.5))) : door.y + DATUM[door.f] - 0.02 - lift, far = door.landing ?? 2;
    return [[doorPoint(door, -0.3, -half), doorPoint(door, far, -half), doorPoint(door, far, half), doorPoint(door, -0.3, half)], y];
  });
  // The racks beside the lane lie only a little above it, or the walk between them would lean
  levels.push([rackRing(RACKS[1], 0.3), 14.1 - lift]);
  // The planted mound in the roundabout keeps its own shape
  const { x, z, island } = ROUNDABOUT, mound = Array.from({ length: 24 }, (_, i): Vec2 => [x + (island - 0.4) * Math.cos(i * Math.PI / 12), z + (island - 0.4) * Math.sin(i * Math.PI / 12)]);
  const out = walkGrade({
    ring: OUTLINE, stairs: [], doors: [], courts, beds: [...COURTS.flatMap(c => c.road ? [] : c.lawns ?? []), mound], pads: [rackRing(RACKS[0], 0.3)], keep: [], levels, walls: barriers, inside: (x, z) => has.some(on => on(x, z)), filled: 1.2,
    apart: (x, z, u, v) => walls.some(({ a, b, box }) => Math.max(x, u) >= box[0] && Math.min(x, u) <= box[2] && Math.max(z, v) >= box[1] && Math.min(z, v) <= box[3] && crosses([a, b], x, z, u, v)),
  }, world, parking.map(l => A23_LOT_IDS.has(l.id) ? slit(l) : l), terrain);
  // Under a building the ground has the level just outside the nearest wall, or it would come through the wall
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
      let sum = 0, all = 0;
      for (const { a, u, v, len, ys } of edges) {
        const s = Math.max(0, Math.min(len, (x - a[0]) * u + (z - a[1]) * v)), d = Math.hypot(a[0] + u * s - x, a[1] + v * s - z);
        const at = s / len * (ys.length - 1), i = Math.min(ys.length - 2, Math.floor(at)), [p, q] = [ys[i], ys[i + 1]], l = Number.isNaN(p) ? q : Number.isNaN(q) ? p : p + (q - p) * (at - i);
        if (!Number.isNaN(l)) { const w = Math.min(len, 1) / (d * d + 0.02) ** 2; sum += w * l; all += w; }
      }
      return all ? sum / all : ground;
    } };
  });
  return [...under, ...out];
}
