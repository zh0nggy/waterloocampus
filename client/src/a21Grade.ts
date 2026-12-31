import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { A21_BUILDINGS, A21_WALLS, box, CELLAR, DATUM, FH, HOUSE, OLD_SHED, OLD_SHED_FLOOR, ringAt, SHED } from "./a21Plans";
import { A21_AREA, A21_LOT_IDS, A21_LOTS, CLAY, COURTS, DOORS, doorPoint, GROUND_FLIGHTS, ISLAND_RING, LANE, LOT_STAIR, LOT_STAIRS, PITCHES, PLATE, RACKS, rackRing, RAISED, SAND, TURF } from "./a21Site";
import { pointInRing as inRing, ringTest } from "./pavement";
import { closed, createLattice, crosses, ringBounds, smooth } from "./siteLattice";
import type { Terrain } from "./terrain";
import { walkGrade } from "./walkGrade";

// Finished ground of the Icefield, the Field House, the sports fields and Brubacher House (A21). The survey takes the place of
// the lumps that older paving left, without what it saw of the buildings. The stadium and the strip along the Field House are
// one level plate, the Icefield stands on another, and the drives and lots between them keep long, even falls.

const [X0, Z0, X1, Z1] = (([a, b, c, d]) => [Math.floor(a) - 4, Math.floor(b) - 4, Math.ceil(c) + 4, Math.ceil(d) + 4])(ringBounds(A21_AREA));
const knots = (list: Vec2[]) => (x: number): number => { let i = 1; while (i < list.length - 1 && x > list[i][0]) i++; const [[a, h], [b, k]] = [list[i - 1], list[i]]; return h + (k - h) * Math.max(0, Math.min(1, (x - a) / (b - a))); };
/** Surface of the drive from Hagey Boulevard with the loop before the lobby, and of the walk along the corridor beside it. */
const drive = knots([[-81, 15.09], [-77.5, 14.99], [-70, 14.88], [-62, 14.64], [-55, 14.27], [-46.5, 13.67], [-10, 10.77]]), corridor = knots([[-79, 15.15], [-68, 15.1], [-59.25, 14.95], [-52.4, 14.49], [-46.5, 14.08]]);
/** Gravel lot in the wood with its drive from Frank Tompa Drive, and the drive down from it to the service yard. */
const wood = knots([[-770, 14.07], [-753, 15.43], [-737, 16.72], [-722, 17.45], [-707, 18.02], [-695, 18.25]]), YARD_END: Vec2 = [-168.6, -657.5], LOT_END: Vec2 = [-144.6, -687.4];
const between = ([a, b]: Vec2, [c, d]: Vec2) => (x: number, z: number): number => Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))), down = between(YARD_END, LOT_END);
/** Gravel lot beside Brubacher House, which rises to the east and to the house. */
const farm = knots([[-440.6, 10.12], [-432, 10.4], [-424, 10.6], [-416, 10.98], [-408, 11.5], [-405, 11.56], [-400, 11.78]]);
/** From the level of the stadium up to that of the Icefield. */
const yard = knots([[-171.8, PLATE], [-165.5, 15.1]]), south = knots([[-171.5, PLATE], [-161, 15.12]]), ICE = 15.1;
/** Places with a level of their own: the outline, the finished surface, and how far it takes to meet the ground round it. */
const PLACES: [ring: Vec2[], level: number | ((x: number, z: number) => number), over: number][] = [
  [box([-187, -666, -92.9, -621.6]), (x, z) => z > -624 && x < -165 ? yard(x) : x < -165.5 ? yard(x) : ICE, 14], [box([FH[0] - 3, FH[1] - 3, FH[2] + 1, FH[3] + 3]), PLATE, 11], [box([FH[2] - 1, -665, -139, -597]), x => yard(x), 5],
  [box([-283.5, -592, -204, -569]), PLATE, 5], [box([-205, -594, -122, -582]), x => south(x), 5], [LANE, PLATE, 5], [box([-329, -571, -171.7, -560]), PLATE, 4],
  [box([-96, -652, -82, -600]), ICE, 6], [box([-83, -629, 6, -596.4]), (x, z) => { const a = drive(x), b = corridor(x), t = Math.max(0, Math.min(1, (z + 604.2) / 6)); return a + (b - a) * t; }, 7], [[[-90, -606], [-82, -606], [-80.2, -606.5], [-78, -603], [-78, -596], [-90, -596]], ICE + 0.03, 3],
  ...LOT_STAIRS.map(({ x, width, from }): [Vec2[], number, number] => [box([x - width / 2 - 0.6, from, x + width / 2 + 0.6, LOT_STAIR.head]), LOT_STAIR.top - 0.04, 4]),
  [ringAt("brh", box([-6.8, -10.6, 7, -5])), DATUM.brh, 4], [ringAt("brh", box([-4.9, HOUSE[3], 7.4, 9.4])), DATUM.brh + CELLAR, 3],
  [[[-160, -769], [-151, -769], [-151, -755.6], [-130.4, -754.4], [-131.4, -686.6], [-164.2, -686.6], [-163, -754.4], [-160, -755.6]], (_x, z) => wood(z), 5], [[[-172, -659.5], [-166, -654.5], [-141.4, -683], [-141.4, -687.4], [-149.5, -687.4]], (x, z) => 15.08 + 3.17 * down(x, z), 4],
  // Round the pad at the west door of the first gym, up to the corner of the wall
  [box([-126.4, -560.8, -121.6, -555]), DATUM.main + 4.04, 3],
  // Paved corner of Columbia Street and Hagey Boulevard
  [box([-15, -486, -3.6, -472]), knots([[-15, 9.27], [-3.6, 8.42]]), 4],
  // Gravel walk down to the pad between the fields
  [box([-376, -629.4, -353.4, -621.8]), knots([[-368.8, 8.6], [-353.4, 10.08]]), 3],
  [A21_LOTS.w167411357.ring, (x, z) => farm(x) + 0.45 * Math.max(0, Math.min(1, (-767 - z) / 13)) * Math.max(0, Math.min(1, (-402 - x) / 14)), 4],
  [ringAt("shed", box([SHED[0] - 1.5, SHED[1] - 0.6, SHED[2] + 0.6, SHED[3] + 0.6])), DATUM.shed, 3], [box([OLD_SHED[0] - 0.6, OLD_SHED[1] - 0.6, OLD_SHED[2] + 0.6, OLD_SHED[3] + 1.5]), DATUM.main + OLD_SHED_FLOOR, 3],
];

export function a21Grades(terrain: Terrain, world: WorldData, others: GradeZone[]): GradeZone[] {
  if (terrain.isFlat) return others;
  const { W, D, beside, within, blurred, sampled, distanceShare } = createLattice(X0, X1, Z0, Z1), lift = terrain.parkingLift;
  const inPlot = (x: number, z: number) => inRing(x, z, A21_AREA);
  const before = (x: number, z: number, ground: number) => others.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground;
  const old = new Float32Array(W * D), share = distanceShare(inPlot, 40, 9);
  for (let k = 0; k < old.length; k++) { const x = X0 + k % W, z = Z0 + Math.floor(k / W); old[k] = share[k] < 1 ? before(x, z, terrain.heightAt(...site(x, z))) : 0; }
  // Main roads keep their ground
  const held = (line: Vec2[], half: number, over: number) => { beside(line, half + over, (k, d) => { share[k] = Math.min(share[k], smooth((d - half) / over)); }); };
  for (const p of world.paths) if (p.kind === "arterial") held(p.points.map(q => toSite(...q)), 7.5, 5);
  for (let k = 0; k < old.length; k++) if (!old[k]) { const x = X0 + k % W, z = Z0 + Math.floor(k / W); old[k] = share[k] < 1 ? before(x, z, terrain.heightAt(...site(x, z))) : 0; }

  const raw = new Float32Array(W * D), known = new Uint8Array(W * D).fill(1), hide = (ring: Vec2[], by: number) => { within(ring, k => { known[k] = 0; }); beside(closed(ring), by, k => { known[k] = 0; }); };
  for (let k = 0; k < raw.length; k++) raw[k] = terrain.surveyAt(...site(X0 + k % W, Z0 + Math.floor(k / W))) - lift;
  for (const b of world.buildings) { const ring = b.footprint.map(q => toSite(...q)); if (A21_BUILDINGS.has(b.id) || ring.some(p => inPlot(...p))) hide(ring, 1.5); }
  // Fill the gaps from their edges
  const aim = raw.slice(), gaps: number[] = [];
  for (let k = 0; k < aim.length; k++) if (!known[k]) {
    const x = k % W, z = Math.floor(k / W); if (!x || !z || x === W - 1 || z === D - 1) continue;
    let part = 0, all = 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) for (let r = 1; r < 120; r++) { const p = x + u * r, q = z + v * r; if (p < 0 || q < 0 || p >= W || q >= D) break; if (known[q * W + p]) { part += raw[q * W + p] / r; all += 1 / r; break; } }
    if (all) aim[k] = part / all; gaps.push(k);
  }
  for (let pass = 0; pass < 120; pass++) for (const k of gaps) aim[k] += ((aim[k - 1] + aim[k + 1] + aim[k - W] + aim[k + W]) / 4 - aim[k]) * 1.7;
  const h = blurred(blurred(aim, 1), 1);
  // Lots, pitches and the clay follow the survey only in their long falls, without the banks beside them
  const even = [...(world.parking ?? []).filter(l => A21_LOT_IDS.has(l.id)).map(l => l.footprint.map(q => toSite(...q))), ...PITCHES.map(p => box(p.box)), CLAY];
  for (const ring of even) {
    const on = new Float32Array(W * D), sum = new Float32Array(W * D); within(ring, k => { on[k] = 1; sum[k] = aim[k]; });
    let a = on, b = sum; for (let i = 0; i < 2; i++) { a = blurred(a, 8); b = blurred(b, 8); }
    const far = new Map<number, number>(); beside(closed(ring), 5, (k, d) => { far.set(k, d); }); within(ring, k => { far.set(k, 0); });
    for (const [k, d] of far) if (a[k] > 1e-4) h[k] += (b[k] / a[k] - h[k]) * smooth(1 - Math.max(0, d - 0.8) / 4.2);
  }
  let sand = 0, n = 0; within(SAND, k => { sand += aim[k]; n++; });
  for (const [ring, level, over] of [...PLACES, [SAND, n ? sand / n + lift : PLATE, 4] as typeof PLACES[number]]) {
    const far = new Map<number, number>(); beside(closed(ring), over, (k, d) => { far.set(k, d); }); within(ring, k => { far.set(k, 0); });
    for (const [k, d] of far) { const x = X0 + k % W, z = Z0 + Math.floor(k / W); h[k] += ((typeof level === "number" ? level : level(x, z)) - lift - h[k]) * smooth(1 - d / over); }
  }
  const level = sampled(h), part = sampled(share);
  return [{ ring: A21_AREA, level: (x, z, ground) => { const t = part(x, z); if (t > 0.999) return level(x, z); const base = before(x, z, ground); return base + (level(x, z) - base) * smooth(t * 1.02); }, banks: true }, ...others];
}

/** The last step: steady walks and drives, and level ground at every door and stair. */
export function a21Walks(world: WorldData, parking: ParkingLot[], terrain: Terrain): GradeZone[] {
  if (terrain.isFlat) return [];
  const lift = terrain.parkingLift, near = A21_WALLS, has = near.map(r => ringTest(r));
  const sides = near.flatMap(r => r.map((a, i): [Vec2, Vec2] => [a, r[(i + 1) % r.length]])).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05);
  const barriers = sides.map(([a, b]): [Vec2, Vec2] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / l * 0.3, v = (b[1] - a[1]) / l * 0.3; return [[a[0] - u, a[1] - v], [b[0] + u, b[1] + v]]; });
  const walls = barriers.map(([a, b]) => ({ a, b, box: ringBounds([a, b], 0.01) }));
  const levels: [Vec2[], number][] = DOORS.filter(d => !RAISED(d)).map(door => {
    const half = door.width / 2 + 0.6, far = door.slab ?? door.landing ?? 2;
    return [[doorPoint(door, -0.3, -half), doorPoint(door, far, -half), doorPoint(door, far, half), doorPoint(door, -0.3, half)], door.y + DATUM[door.f] - 0.02 - lift];
  });
  levels.push([ringAt("brh", box([-4.6, HOUSE[3], 7.1, 9.2])), DATUM.brh + CELLAR - 0.02 - lift]);
  const out = walkGrade({
    ring: A21_AREA, stairs: GROUND_FLIGHTS.map(f => ({ ...f, closed: f.timber })), flush: true, climb: { walk: 0.115, drive: 0.08 }, doors: [], courts: COURTS.map(c => c.ring), beds: [TURF, ISLAND_RING], pads: RACKS.map(r => rackRing(r, 0.3)), keep: [], levels,
    walls: barriers, inside: (x, z) => has.some(on => on(x, z)), filled: 1.2,
    apart: (x, z, u, v) => walls.some(({ a, b, box: r }) => Math.max(x, u) >= r[0] && Math.min(x, u) <= r[2] && Math.max(z, v) >= r[1] && Math.min(z, v) <= r[3] && crosses([a, b], x, z, u, v)),
  }, world, parking, terrain);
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
