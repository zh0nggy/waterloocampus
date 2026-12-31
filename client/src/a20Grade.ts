import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { A20_WALLS } from "./a20Plans";
import { A20_LOTS, COURTS, DOORS, doorLevel, doorPoint } from "./a20Site";
import { pointInRing as inRing, ringTest } from "./pavement";
import { closed, createLattice, crosses, ringBounds, smooth } from "./siteLattice";
import type { Terrain } from "./terrain";
import { walkGrade } from "./walkGrade";

// Finished ground of Columbia Lake and the west end of Wes Graham Way (A20). The car park and the turning circle become even
// planes. Then every trail, walk and drive gets a steady grade that is level across. The survey has good ground everywhere else.

const L = (...points: Vec2[]): Vec2[] => points.map(p => toSite(...p));
/** The offices with their car park and the end of the road. */
const OFFICES = L([-1050, 826], [-1050, 903.5], [-856, 903.5], [-856, 876], [-900, 850], [-960, 832]);
/** The area in two parts beside the lake, so that the wide water between them costs nothing. */
const NORTH = L([-1093, 573], [-1093, 903], [-855, 903], [-855, 760], [-845, 748], [-845, 712], [-855, 700], [-855, 540], [-868, 519], [-905, 519], [-955, 573]);
const SHORE = L([-905, 519], [-868, 519], [-826, 470], [-824, 385], [-848, 330], [-860, 290], [-857, 250], [-838, 208], [-744, 258], [-703, 276], [-703, 262], [-744, 243.5], [-1093, 67], [-1093, 94], [-1036, 118], [-1012, 160], [-1000, 186], [-960, 190], [-906, 238], [-890, 262], [-884, 300], [-868, 330], [-856, 365], [-846, 395], [-848, 440], [-870, 492]);
const PADDED = 6;

export function a20Grades(terrain: Terrain, others: GradeZone[]): GradeZone[] {
  if (terrain.isFlat) return others;
  const [a, b, c, d] = ringBounds(OFFICES), [X0, Z0, X1, Z1] = [Math.floor(a) - 4, Math.floor(b) - 4, Math.ceil(c) + 4, Math.ceil(d) + 4];
  const { W, D, beside, within, sampled, distanceShare } = createLattice(X0, X1, Z0, Z1), share = distanceShare((x, z) => inRing(x, z, OFFICES), 12, 6);
  const before = (x: number, z: number, ground: number) => others.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground;
  const h = new Float32Array(W * D);
  for (let k = 0; k < h.length; k++) { const x = X0 + k % W, z = Z0 + Math.floor(k / W); h[k] = before(x, z, terrain.heightAt(...site(x, z))); }
  for (const { footprint } of A20_LOTS) {
    // The plane that fits the ground best, no steeper than a car park should be
    const ring = footprint.map(q => toSite(...q)), cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cz = ring.reduce((s, p) => s + p[1], 0) / ring.length; let m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    within(ring, (k, x, z) => { const u = x - cx, v = z - cz, y = h[k]; m = [m[0] + 1, m[1] + u, m[2] + v, m[3] + u * u, m[4] + u * v, m[5] + v * v, m[6] + y, m[7] + u * y, m[8] + v * y]; });
    const [n, su, sv, uu, uv, vv, sy, uy, vy] = m, a1 = uu - su * su / n, b1 = uv - su * sv / n, c1 = vv - sv * sv / n, p1 = uy - su * sy / n, q1 = vy - sv * sy / n, det = a1 * c1 - b1 * b1 || 1;
    let gu = (p1 * c1 - q1 * b1) / det, gv = (q1 * a1 - p1 * b1) / det; const most = Math.hypot(gu, gv), cap = 0.03; if (most > cap) { gu *= cap / most; gv *= cap / most; }
    const mid = (sy - gu * su - gv * sv) / n, set = new Map<number, number>();
    within(ring, k => { set.set(k, 0); }); beside(closed(ring), PADDED, (k, far) => { if (!set.has(k)) set.set(k, far); });
    for (const [k, far] of set) { const x = X0 + k % W, z = Z0 + Math.floor(k / W); h[k] += (mid + gu * (x - cx) + gv * (z - cz) - h[k]) * smooth((PADDED - far) / (PADDED - 1)); }
  }
  const level = sampled(h), part = sampled(share);
  return [{ ring: OFFICES, level: (x, z, ground) => { const base = before(x, z, ground); return base + (level(x, z) - base) * smooth(part(x, z) * 3); }, banks: true }, ...others];
}

/** The last step: steady trails, walks and drives, and level ground at every door. */
export function a20Walks(world: WorldData, parking: ParkingLot[], terrain: Terrain): GradeZone[] {
  if (terrain.isFlat) return [];
  const lift = terrain.parkingLift, courts = COURTS.map(c => c.ring), has = A20_WALLS.map(r => ringTest(r));
  // Walls reach a little past their ends, so that no level leaks round a corner
  const walls = A20_WALLS.flatMap(r => r.map((a, i): [Vec2, Vec2] => [a, r[(i + 1) % r.length]])).map(([a, b]): [Vec2, Vec2] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / l * 0.3, v = (b[1] - a[1]) / l * 0.3; return [[a[0] - u, a[1] - v], [b[0] + u, b[1] + v]]; });
  const boxed = walls.map(([a, b]) => ({ a, b, box: ringBounds([a, b], 0.01) }));
  const levels = DOORS.map((door): [Vec2[], number] => { const half = door.width / 2 + 0.6; return [[doorPoint(door, -0.3, -half), doorPoint(door, 1.8, -half), doorPoint(door, 1.8, half), doorPoint(door, -0.3, half)].map(p => toSite(...p)), doorLevel(door) - lift]; });
  return [NORTH, SHORE].flatMap(ring => walkGrade({
    ring, stairs: [], doors: [], courts, beds: COURTS.flatMap(c => c.lawns ?? []), pads: [], keep: [], held: [], levels, walls, inside: (x, z) => has.some(on => on(x, z)),
    apart: (x, z, u, v) => boxed.some(({ a, b, box }) => Math.max(x, u) >= box[0] && Math.min(x, u) <= box[2] && Math.max(z, v) >= box[1] && Math.min(z, v) <= box[3] && crosses([a, b], x, z, u, v)),
  }, world, parking, terrain));
}
