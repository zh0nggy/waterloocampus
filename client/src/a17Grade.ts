import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { DOORS } from "./a17Doors";
import { FINISHED } from "./a17Levels";
import { A17_BUILDINGS, DATUM, ringAt, UTD } from "./a17Plans";
import { A17_LOT_IDS, a17Flights, A17_RING, COURTS, doorOut, grown, inPlot, PLAY, RACK_PADS, SAND_COURTS, SEAT_PADS, slab, STORE, WALLS } from "./a17Site";
import { pointInRing as inRing, ringTest } from "./pavement";
import { closed, createLattice, crossesSign, ringBounds, smooth } from "./siteLattice";
import type { Terrain } from "./terrain";
import { walkGrade } from "./walkGrade";

// Finished ground of the university colleges and Health Services (A17). The
// measured levels come first and the survey where there are none, with even planes for the lots and level places before the
// doors. In the last step every walk and drive gets a steady grade.

const [X0, Z0, X1, Z1] = (([a, b, c, d]) => [Math.floor(a) - 4, Math.floor(b) - 4, Math.ceil(c) + 4, Math.ceil(d) + 4])(ringBounds(A17_RING));
/** The lot south of Conrad Grebel lies half beyond the area and keeps its own plane. */
const OWN_LOTS = new Set([...A17_LOT_IDS].filter(id => id !== "w137280131"));
const ren = (points: Vec2[]) => ringAt("ren", points), R = DATUM.ren, S = DATUM.stj, U = DATUM.utd;
/** Walks that run along the border or cross it keep the ground of the neighbours there. */
const EDGE: Vec2[][] = [[[-166, -196], [-161, -196], [-156.4, -182], [-154.4, -168], [-159.6, -168], [-161.6, -180], [-163.2, -187.5]], [[-113, 22], [-109.4, 20], [-100, 37.5], [-103.6, 40]],
  [[-186.6, -224], [-181, -224], [-180.8, -213.4], [-163.5, -199.6], [-166.8, -195], [-181.6, -206.4], [-187.4, -194], [-191.8, -196], [-187, -210.6]], [[-142, -119], [-130, -119], [-130, -102], [-142, -102]]];
/** Flat ground: outline, level above the sea, and whether walls hold it, so that the lawn does not ease into it. The first of two that overlap counts. */
const LEVELS: [ring: Vec2[], y: number, walled?: true][] = [
  [ringAt("utd", UTD.deck), U + 3.48], [ringAt("stj", [[78, 50.9], [91, 50.9], [91, 50.2], [92.3, 50.2], [92.3, 59], [92, 59], [92, 65], [78, 65]]), S - 2.05, true], [ringAt("stj", [[70.5, 51.9], [78, 51.9], [78, 55.5], [70.5, 55.5]]), S - 2.03],
  // The recess before the north entrance of Academic Centre 2 is level along its walls
  [ringAt("stj", [[62.4, -36], [75.6, -36], [75.6, -34.7], [62.4, -34.7]]), S - 2.03],
  // The top of the stair to the terrace before the glass front of Sweeney Hall
  [[[-262.7, 69.4], [-260.4, 66.7], [-263.5, 64.6], [-265.7, 67.4]], 1.56, true],
  // The terrace walk along the residence stands above the drive before it
  [ringAt("stj", [[-20.5, 38.3], [7.2, 38.3], [7.2, 35.4], [3.6, 34.7], [-18.6, 34.7]]), S - 0.49, true],
  // Pads between the ramps of Renison. The lower one goes on a metre under the ramp and the stair beside it, or the lawn under those rises through its edge
  [ren([[67.3, 96.9], [71.9, 96.9], [71.9, 100.8], [70.6, 100.8], [70.6, 103.1], [67.3, 103.1], [67.3, 102.6], [65.2, 102.6], [65.2, 100.8], [67.3, 100.8]]), R + 3.38, true],   [ren([[55.8, 95.2], [59.2, 95.2], [59.2, 99.6], [56.8, 99.6], [56.8, 98.8], [55.8, 98.8]]), R + 2.67, true], [ren([[69.3, 104.6], [71.8, 104.6], [71.8, 106.6], [67.2, 106.6], [67.2, 104], [69.3, 104]]), R + 4.95],
  [ringAt("utd", [[6.8, -5], [12, -5], [12, -3], [6.8, -3]]), U + 5.89],
  [ringAt("utd", [[35.2, 46.3], [39.3, 46.3], [39.3, 48], [35.2, 48]]), U + 3.87],
  [ringAt("utd", [[9.4, 72.4], [12.1, 72.4], [12.1, 76.7], [9.4, 76.7]]), U + 5.88],
  // The turning circle of Health Services lies as low as its doors
  [[[-200.4, -51.9], [-195.5, -51.3], [-192.6, -49.5], [-190, -45.8], [-189.5, -40.3], [-191.5, -35.9], [-194.6, -32.9], [-196.1, -25.6], [-203, -27.6], [-205.4, -31.4], [-207.8, -27.8], [-213.6, -21.8], [-218.4, -26.1], [-212.8, -31.9], [-209.9, -37.9], [-208.6, -45], [-204.8, -50.3]], DATUM.hs + 0.02],
  [PLAY, U - 3.73], [STORE, U - 3.73], ...SAND_COURTS.map(({ ring, y }): [Vec2[], number] => [grown(ring, 1.2), y]),
  // The small court of Conrad Grebel lies below the terrace that touches its corner
  [[[-317.9, 375.4], [-313.3, 373], [-311.5, 376.7], [-316.1, 379]], 2.2, true],
  // The kitchen yard of Renison lies level before its two shutters
  [ren([[-0.8, 68.2], [9.3, 68.2], [9.3, 82.8], [-0.8, 82.8]]), R + 0.95],
];
/** Ways with levels of their own, as x, z and height, for the whole width and a little more. */
const COURSES: { half: number; line: [x: number, z: number, y: number][] }[] = [
  // University Campus Lane climbs from the west lot of Renison to the south lot, as steeply as on Hanzpo's map
  { half: 3.8, line: [[-417.9, -6.5, 1.1], [-417.8, 0, 1.25], [-417.6, 6, 1.6], [-419, 16, 2], [-420.4, 40, 2.07], [-421, 60, 2.07], [-421.9, 75, 2.09], [-422.2, 79, 2.3], [-422.2, 83, 2.72], [-422.2, 106, 5.72], [-422.2, 110, 6.16], [-422.2, 113, 6.36]] },
  // The lane and the bike path before Health Services come down together, so that the strip of parking between them stays even
  { half: 3, line: [[-245, 2.4, 0.05], [-226.7, 5, -0.35], [-208, 8.5, -0.95], [-194.9, 10.9, -1.12], [-162.3, 18.6, -1.2], [-156.9, 20.7, -1.18], [-147, 24.6, -1]] },
  { half: 2, line: [[-256, -6.6, 0.18], [-240, -5.3, -0.3], [-224.3, -3.7, -0.88], [-212, -3.5, -1.36], [-207, -3, -1.46], [-194, 0.2, -1.48], [-165.5, 8.2, -1.48], [-153.1, 10.3, -1.46]] },
  { half: 2, line: [[-440, -17.2, 0.89], [-420, -17, 0.84], [-402.5, -16.6, 0.88], [-388, -19.8, 0.96], [-376, -19.1, 0.96], [-335.3, -16.8, 0.8]] },
  // Between Conrad Grebel and its apartments
  { half: 1.6, line: [[-333.8, 338.8, 5.42], [-327.4, 338.4, 5.33], [-316.6, 346.4, 4.5], [-310.4, 348, 3.95], [-301.4, 355.2, 2.8], [-300.1, 359.6, 2.3], [-300, 362.2, 2.1], [-299.8, 366, 2.1]] },
  // The bank falls beside the stair as the stair does
  { half: 3, line: [[-299.8, 366.2, 1.95], [-299.4, 372.6, -1.45]] },
  { half: 1.5, line: [[-299.4, 372.6, -1.35], [-297.7, 376.2, -1.45], [-287, 393.5, -1.75]] },
  // The lawn before the three ramps of Renison rises with the longest of them
  { half: 1.6, line: [[...ren([[57.4, 104.6]])[0], R + 4.05], [...ren([[66, 104.6]])[0], R + 4.85]] },
  // The way from the small south door of Conrad Grebel up to the loop walk climbs evenly
  { half: 1.2, line: [[-276.8, 449.8, -1.56], [-277.5, 451.9, -1.48], [-278.6, 463, -0.24]] },
  // From the stair of the great hall of Renison
  { half: 1.5, line: [[-304.8, 150.6, 3.67], [-303.3, 151.7, 3.67], [-300, 154, 3.2], [-296, 157.4, 2.56], [-291.7, 162.8, 1.75]] },
  // From the porch of United College to its lower door, and along the theatre of St. Jerome's
  { half: 1.6, line: [[-333.2, 265.6, 5.86], [-328.6, 262, 5.28], [-324.9, 259, 4.8], [-322.6, 255.5, 4.38], [-322.6, 252.9, 4.13]] },
  { half: 1.5, line: [[-248.6, 113.2, 0.2], [-251, 119.7, 0.48], [-254.7, 125.4, 0.62], [-259.6, 132.3, 0.61]] },
];
/** Lots that lie as the ways beside them ask, through three points. */
const PLANES: Record<string, [x: number, z: number, y: number][]> = {
  w137182373: [[-450, 20, 2.07], [-426, 20, 2.07], [-430, 76, 2.07]], w175807862: [[-195, 1.7, -1.42], [-195, 7, -1.15], [-170, 8.9, -1.46]], w574226601: [[-192, 14.6, -1.12], [-161, 22.8, -1.18], [-192.6, 19.4, -0.95]],
  w137182374: [[-424, 136, 7.16], [-364, 134, 7.13], [-396, 178, 8.65]], w574226614: [[-246, 10, 0.14], [-196, 15, -0.95], [-213, 48, -0.08]],
};
/** Finished level at a point between the readings, or nothing where the survey counts. */
const finished = (x: number, z: number): number => {
  const { x: x0, z: z0, step, rows } = FINISHED, u = (x - x0) / step, v = (z - z0) / step, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= rows[0].length - 1 || j >= rows.length - 1) return NaN;
  const s = u - i, t = v - j; return (rows[j][i] * (1 - s) + rows[j][i + 1] * s) * (1 - t) + (rows[j + 1][i] * (1 - s) + rows[j + 1][i + 1] * s) * t;
};
const landings = (terrain: Terrain): [Vec2[], number][] => DOORS.filter(d => !d.steps).map(d => [slab(d, 2, 0.3, -0.3), d.y === undefined ? terrain.heightAt(...site(...doorOut(d, 1.4))) : d.y + DATUM[d.c] - 0.02 - terrain.parkingLift]);

export function a17Grades(terrain: Terrain, world: WorldData, others: GradeZone[]): GradeZone[] {
  if (terrain.isFlat || !world.buildings.some(b => b.id === "w43250610")) return others;
  const { W, D, cell, cells, beside, within, blurred, sampled, distanceShare } = createLattice(X0, X1, Z0, Z1), lift = terrain.parkingLift;
  const before = (x: number, z: number, ground: number) => others.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground, near = (ring: Vec2[]) => ring.some(([x, z]) => x > X0 - 10 && x < X1 + 10 && z > Z0 - 10 && z < Z1 + 10);
  // The neighbours made their ground first. The bike path north of Health Services keeps it, and beside both the ground leaves it by no more than about 1 in 12
  const shared = new Uint8Array(W * D); for (const p of world.paths) if (p.kind === "cycleway" && !p.bridge && p.points.every(q => toSite(...q)[1] < -30)) { const line = p.points.map(q => toSite(...q)); if (near(line)) beside(line, 2.6, k => { shared[k] = 1; }); }
  for (const ring of EDGE) within(ring, k => { shared[k] = 1; });
  const mine = (x: number, z: number) => inPlot(x, z) && !shared[cell(x, z)], old = new Float32Array(W * D), share = distanceShare(mine, 40, 8), room = distanceShare(mine, 60, 60), spot = (k: number): Vec2 => [X0 + k % W, Z0 + Math.floor(k / W)];
  for (let k = 0; k < old.length; k++) { const [x, z] = spot(k); old[k] = before(x, z, terrain.heightAt(...site(x, z))); }

  // Westmount Road, the water with its banks, and the lots and buildings of the neighbours keep their ground
  const held = (line: Vec2[], half: number, over: number) => { beside(line, half + over, (k, d) => { share[k] = Math.min(share[k], smooth((d - half) / over)); }); }, block = (ring: Vec2[], half: number, over: number) => { held(closed(ring), half, over); within(ring, k => { share[k] = 0; }); };
  for (const p of world.paths) if (p.kind === "arterial") { const line = p.points.map(q => toSite(...q)); if (near(line)) held(line, 7.5, 6); }
  for (const w of world.waterways ?? []) { const line = w.points.map(q => toSite(...q)); if (near(line)) held(line, 4, 4); }
  for (const w of world.water ?? []) { const ring = w.footprint.map(q => toSite(...q)); if (near(ring)) block(ring, 3, 4); }
  for (const l of world.parking ?? []) if (!OWN_LOTS.has(l.id)) { const ring = l.footprint.map(q => toSite(...q)); if (near(ring)) block(ring, 0.8, 5); }

  // The finished survey without what it saw under and beside the buildings
  const raw = new Float32Array(W * D), known = new Uint8Array(W * D).fill(1), measured = new Uint8Array(W * D);
  for (let k = 0; k < raw.length; k++) { const [x, z] = spot(k), y = finished(x, z); measured[k] = Number.isNaN(y) ? 0 : 1; raw[k] = (measured[k] ? y : terrain.surveyAt(...site(x, z))) - lift; }
  for (const b of world.buildings) { const ring = b.footprint.map(q => toSite(...q)); if (b.minHeight || !near(ring)) continue; if (!A17_BUILDINGS.has(b.id)) block(ring, 1, 4); within(ring, k => { known[k] = 0; }); beside(closed(ring), 2.2, (k, d) => { if (!measured[k] || d < 0.4) known[k] = 0; }); }
  // Nor what it saw of the stairs and ramps themselves
  for (const { x, z, dx, dz, width, landing, run = 0 } of a17Flights) beside([[x - dx * landing, z - dz * landing], [x + dx * run, z + dz * run]], width / 2 + 1.2, k => { known[k] = 0; });
  // Doors tell the ground at the walls
  for (const d of DOORS) if (d.y !== undefined && !d.steps) within(slab(d, 2, 0.3), k => { raw[k] = d.y! + DATUM[d.c] - 0.02 - lift; known[k] = 1; });
  // The bed between the ramps of Renison and the wall lies as low as the door beside it
  within(ren([[59.4, 95.2], [79.4, 95.2], [79.4, 96.9], [59.4, 96.9]]), k => { raw[k] = R + 2.72 - lift; known[k] = 1; });
  const aim = raw.slice(), gaps: number[] = [];
  for (let k = 0; k < aim.length; k++) if (!known[k]) {
    const x = k % W, z = Math.floor(k / W); if (!x || !z || x === W - 1 || z === D - 1) continue; let part = 0, all = 0;
    for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) for (let r = 1; r < 45; r++) { const p = x + u * r, q = z + v * r; if (p < 0 || q < 0 || p >= W || q >= D) break; if (known[q * W + p]) { part += raw[q * W + p] / r; all += 1 / r; break; } }
    if (all) aim[k] = part / all; gaps.push(k);
  }
  for (let pass = 0; pass < 200; pass++) for (const k of gaps) aim[k] += ((aim[k - 1] + aim[k + 1] + aim[k - W] + aim[k + W]) / 4 - aim[k]) * 1.7;
  const even = blurred(blurred(aim, 1), 1), h = new Float32Array(W * D);
  for (let k = 0; k < h.length; k++) h[k] = old[k] + Math.max(-3.2 * room[k], Math.min(3.2 * room[k], even[k] - old[k])) * share[k];

  const course = () => { for (const { half, line } of COURSES) for (let i = 1; i < line.length; i++) {
    const [[a, b, p], [c, d, q]] = [line[i - 1], line[i]], long = Math.hypot(c - a, d - b);
    cells([Math.min(a, c) - half - 5, Math.min(b, d) - half - 5, Math.max(a, c) + half + 5, Math.max(b, d) + half + 5], (k, x, z) => {
      const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / long ** 2)), away = Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z), had = led.get(k); if (away < half + 5 && (!had || away - half < had[0])) led.set(k, [away - half, p + (q - p) * t - lift]);
    });
  } for (const [k, [away, y]] of led) h[k] += (y - h[k]) * smooth(1 - Math.max(0, away) / 5) * Math.min(1, share[k] * 3); }, led = new Map<number, [number, number]>();
  course();
  // Every lot is one plane that falls one way
  for (const l of world.parking ?? []) if (OWN_LOTS.has(l.id)) {
    const ring = l.footprint.map(q => toSite(...q)); if (!near(ring)) continue; let m = [0, 0, 0, 0, 0, 0, 0, 0, 0]; const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length, cz = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    within(ring, (k, x, z) => { const u = x - cx, v = z - cz, y = h[k]; m = [m[0] + 1, m[1] + u, m[2] + v, m[3] + u * u, m[4] + u * v, m[5] + v * v, m[6] + y, m[7] + u * y, m[8] + v * y]; });
    const [c, su, sv, uu, uv, vv, sy, uy, vy] = m, a1 = uu - su * su / c, b1 = uv - su * sv / c, c1 = vv - sv * sv / c, p1 = uy - su * sy / c, q1 = vy - sv * sy / c, det = a1 * c1 - b1 * b1 || 1;
    let gu = (p1 * c1 - q1 * b1) / det, gv = (q1 * a1 - p1 * b1) / det; const most = Math.hypot(gu, gv); if (most > 0.045) { gu *= 0.045 / most; gv *= 0.045 / most; }
    let g0 = (sy - gu * su - gv * sv) / c; const plane = PLANES[l.id];
    if (plane) { const [[x1, z1, y1], [x2, z2, y2], [x3, z3, y3]] = plane, n = (x2 - x1) * (z3 - z1) - (x3 - x1) * (z2 - z1); gu = ((y2 - y1) * (z3 - z1) - (y3 - y1) * (z2 - z1)) / n; gv = ((x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1)) / n; g0 = y1 - lift + gu * (cx - x1) + gv * (cz - z1); }
    const set = new Map<number, number>(), over = 5; within(ring, k => { set.set(k, 0); }); beside(closed(ring), over, (k, d) => { if (!set.has(k)) set.set(k, d); });
    for (const [k, d] of set) { const [x, z] = spot(k); h[k] += (g0 + gu * (x - cx) + gv * (z - cz) - h[k]) * smooth((over - d) / (over - 1)) * Math.min(1, share[k] * 3); }
  }
  const lots = new Uint8Array(W * D); for (const l of world.parking ?? []) { const ring = l.footprint.map(q => toSite(...q)); if (near(ring)) within(ring, k => { lots[k] = 1; }); }
  for (const [k, [away, y]] of led) if (away <= 0 && share[k] > 0.3 && !lots[k]) h[k] = y;

  // Ground at doors, terraces and stairs, which the lawn meets at no more than about 1 in 12
  const given = new Map<number, number>(), fixed = [...DOORS.filter(d => !d.steps && d.y !== undefined).map((d): [Vec2[], number] => [slab(d, 2, 0.3), d.y! + DATUM[d.c] - 0.02]), ...LEVELS.filter(([, , walled]) => !walled).map(([ring, y]): [Vec2[], number] => [ring, y])].reverse();
  // A bench or a table stands level, at the height that the lawn has in the middle of it
  for (const ring of SEAT_PADS) if (inPlot(...ring[0])) fixed.unshift([ring, h[cell((ring[0][0] + ring[2][0]) / 2, (ring[0][1] + ring[2][1]) / 2)] + lift]);
  for (const [ring, y0] of fixed) {
    const y = y0 - lift, mid = ring.reduce(([a, b], p): Vec2 => [a + p[0] / ring.length, b + p[1] / ring.length], [0, 0] as Vec2), away = y - h[cell(...mid)], reach = Math.max(2.5, Math.min(8, Math.abs(away) * 12));
    beside(closed(ring), reach, (k, d) => { if (Math.sign(y - h[k]) === Math.sign(away)) h[k] += (y - h[k]) * (1 - smooth(d / reach)) * share[k]; });
    within(ring, k => { h[k] = y; given.set(k, y); });
  }
  for (const [k, y] of given) h[k] = y;
  const level = sampled(h), part = sampled(share), plot: GradeZone["level"] = (x, z, ground) => { const base = before(x, z, ground); return base + (level(x, z) - base) * smooth(part(x, z) * 3); };
  return [{ ring: A17_RING, level: plot, banks: true }, ...others];
}

/** The last step: steady walks and drives, level ground at doors and stairs, and even ground under the buildings. */
/** The trail to the bridge at Strauss Lake crosses the edge of the area on a narrow bank. Its whole width and both edges lie level across. The bank goes on under the deck and falls there, or the ground would break off just before it. Grid squares that reach into the creek need `banks`. */
const BANK_TRAIL: [x: number, z: number, y: number][] = [[-112.3, -18.4, -1.25], [-109.6, -20, -0.98], [-104.5, -25.6, -0.42], [-100.1, -31.2, 0.07], [-100, -32.5, 0.15], [-99.93, -34, 0.12], [-99.85, -35.8, -0.7]];
const bankTrail = (): GradeZone[] => BANK_TRAIL.slice(1).map((q, i) => {
  const p = BANK_TRAIL[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = (q[0] - p[0]) / l, v = (q[1] - p[1]) / l, w = 4.2, more = i === BANK_TRAIL.length - 2 ? 0 : 1.5;
  return { banks: "bed", ring: [[p[0] - v * w, p[1] + u * w], [q[0] + u * more - v * w, q[1] + v * more + u * w], [q[0] + u * more + v * w, q[1] + v * more - u * w], [p[0] + v * w, p[1] - u * w]], level: (x, z, ground) => {
    let near = Infinity, y = ground, along = 0;
    BANK_TRAIL.slice(1).forEach(([c, d, top], k) => { const [a, b, from] = BANK_TRAIL[k], t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))), away = Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z); if (away < near) { near = away; y = from + (top - from) * t; along = k + t; } });
    return ground + (y - ground) * (1 - smooth((near - 2) / 2.1)) * smooth(along * 1.2);
  } };
});
/** Even ground under every place where walks meet, for the rounded corners too. */
const meetings = (world: WorldData, built: (x: number, z: number) => boolean): Vec2[][] => {
  const ways = world.paths.filter(p => ["footway", "sidewalk", "cycleway"].includes(p.kind) && !p.bridge).map(p => ({ line: p.points.map(q => toSite(...q)), half: (p.width ?? 3) / 2 })).filter(({ line }) => line.some(q => inPlot(...q)));
  return ways.flatMap(({ line, half }, i) => [line[0], line[line.length - 1]].flatMap(([x, z]) => {
    const other = ways.find((o, k) => k !== i && o.line.slice(1).some((q, n) => { const p = o.line[n], t = Math.max(0, Math.min(1, ((x - p[0]) * (q[0] - p[0]) + (z - p[1]) * (q[1] - p[1])) / ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 || 1))); return Math.hypot(p[0] + (q[0] - p[0]) * t - x, p[1] + (q[1] - p[1]) * t - z) < o.half + 0.3; })); if (!other || !inPlot(x, z)) return [];
    const r = Math.max(half, other.half) * 1.42 + 0.9, ring = Array.from({ length: 10 }, (_, k): Vec2 => [x + r * Math.cos(k * Math.PI / 5), z + r * Math.sin(k * Math.PI / 5)]);
    return ring.some(q => built(...q)) || a17Flights.some(f => Math.hypot(f.x - x, f.z - z) < r + f.width) ? [] : [ring];
  }));
};

export function a17Walks(world: WorldData, parking: ParkingLot[], terrain: Terrain): GradeZone[] {
  if (terrain.isFlat || !world.buildings.some(b => b.id === "w43250610")) return [];
  const lift = terrain.parkingLift, near = world.buildings.filter(b => !b.minHeight).map(b => b.footprint.map(q => toSite(...q))).filter(r => r.some(p => inPlot(...p))), has = near.map(r => ringTest(r));
  // Buildings part the ground. Walls reach a little past their ends, so that no level leaks round a corner.
  const sides = near.flatMap(r => r.map((a, i): [Vec2, Vec2] => [a, r[(i + 1) % r.length]])).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05), lines = WALLS.flatMap(({ line }) => line.slice(1).map((q, i): [Vec2, Vec2] => [line[i], q]));
  const barriers = [...lines, ...sides].map(([a, b]): [Vec2, Vec2] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / l * 0.3, v = (b[1] - a[1]) / l * 0.3; return [[a[0] - u, a[1] - v], [b[0] + u, b[1] + v]]; }), walls = barriers.map(([a, b]) => ({ a, b, box: ringBounds([a, b], 0.01) }));
  // A stair that starts on a level terrace needs no ground of its own under the landing
  const flush = ({ x, z, dx, dz, landing, top }: typeof a17Flights[number]): boolean => LEVELS.some(([ring, y]) => Math.abs(y - top) < 0.06 && inRing(x - dx * landing / 2, z - dz * landing / 2, ring));
  const stairs = a17Flights.map(f => {
    const over = (p: number, q: number) => a17Flights.some(g => { if (g === f) return false; const s = (p - g.x) * g.dx + (q - g.z) * g.dz; return s > -g.landing && s < (g.run ?? 0) + 0.01 && Math.abs((p - g.x) * g.dz - (q - g.z) * g.dx) < g.width / 2; });
    const x = f.x - f.dx * (f.landing + 0.75), z = f.z - f.dz * (f.landing + 0.75), end = (f.run ?? 0) + 0.1; return { ...f, landing: flush(f) ? 0 : f.landing, closed: f.closed || has.some(on => on(x, z)) || over(x, z), foot: over(f.x + f.dx * end, f.z + f.dz * end) ? undefined : f.foot };
  });
  const out = walkGrade({
    ring: A17_RING, stairs, margin: 0.05, climb: { walk: 0.125, drive: 0.14 }, sure: (x, z) => COURSES.some(({ line }) => line.some(([c, d], i) => { if (!i) return false; const [a, b] = line[i - 1], t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); return Math.hypot(a + (c - a) * t - x, b + (d - b) * t - z) < 0.8; })), // The walks round the colleges and University Campus Lane are that steep
    doors: [], courts: [...COURTS.map(c => c.ring), ...meetings(world, (x, z) => has.some(on => on(x, z)) || WALLS.some(({ line }) => line.some(([a, b]) => Math.hypot(a - x, b - z) < 1.5)))], beds: COURTS.flatMap(c => c.lawns ?? []), pads: [...RACK_PADS, ...SEAT_PADS.filter(([p]) => inPlot(...p))], keep: [], held: EDGE, walls: barriers, inside: (x, z) => has.some(on => on(x, z)),
    levels: [...landings(terrain), ...LEVELS.map(([ring, y]): [Vec2[], number] => [ring, y - lift])],
    apart: (x, z, u, v) => walls.some(({ a, b, box: [p, q, r, s] }) => Math.max(x, u) >= p && Math.min(x, u) <= r && Math.max(z, v) >= q && Math.min(z, v) <= s && crossesSign([a, b], x, z, u, v)),
  }, world, parking, terrain);
  // Under a stair the ground stays below every tread, and under a ramp just below the slope. Beside them it keeps the level of the lawn or paving.
  const outside = (x: number, z: number, ground: number): number => out.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground;
  const slope = ({ x, z, dx, dz, landing, width, run = 0 }: typeof a17Flights[number]): Vec2[] => ([[-landing, -1], [run, -1], [run, 1], [-landing, 1]] as Vec2[]).map(([s, q]) => [x + dx * s - dz * q * width / 2, z + dz * s + dx * q * width / 2]);
  // Along each side the ground beside a stair goes on up to its wall and underneath, so that no paving falls off there
  const rests = [...DOORS.filter(d => !d.steps).map(d => slab(d, 2, 0.3)), ...LEVELS.map(([ring]) => ring), ...a17Flights.filter(f => f.run).map(f => slope({ ...f, x: f.x + f.dx * f.run!, z: f.z + f.dz * f.run!, landing: 0, run: 1.6, width: f.width + 0.4 }))];
  const next = (f: typeof a17Flights[number], x: number, z: number): number | undefined => {
    const s = (x - f.x) * f.dx + (z - f.z) * f.dz, q = (z - f.z) * f.dx - (x - f.x) * f.dz, o = Math.sign(q) * (f.width / 2 + 0.7), p = f.x + f.dx * s - f.dz * o, r = f.z + f.dz * s + f.dx * o;
    if (Math.abs(q) < Math.max(0.2, f.width / 2 - 0.7) || has.some(on => on(p, r)) || a17Flights.some(o => o !== f && inRing(p, r, slope(o))) || walls.some(({ a, b }) => crossesSign([a, b], x, z, p, r))) return undefined;
    return outside(p, r, terrain.heightAt(...site(p, r)));
  };
  // A landing that reaches over a level pad stands on the pad, so that no ground rises under it or beside it
  const lower = (x: number, z: number, top: number): number => { const pad = LEVELS.find(([ring, y]) => y < top - 0.3 && inRing(x, z, ring)); return pad ? pad[1] - lift : Infinity; };
  // Where two ramps or stairs lie side by side, the ground between them and under both edges stays below the lower one, except at the two ends where paving goes on. The foot of either one is such an end for both
  const between = (x: number, z: number, more = 0.3): number => { const both = a17Flights.filter(f => inRing(x, z, slope({ ...f, width: f.width + more }))); const ends = Math.min(1, ...both.filter(f => f.run).map(f => (f.run! - (x - f.x) * f.dx - (z - f.z) * f.dz) / 0.8 - 0.5)); return both.length < 2 ? Infinity : Math.min(...both.map(({ x: ox, z: oz, dx, dz, landing, top, run = 0, foot = top }) => {
    const s = (x - ox) * dx + (z - oz) * dz; return top - (top - foot) * (run ? Math.max(0, Math.min(1, s / run)) : 0) - 0.1 * Math.max(0, Math.min(ends, run ? (s + landing) / 0.8 - 0.5 : 1));
  })) - lift; };
  const strips = a17Flights.flatMap((f): GradeZone[] => [-1, 1].map(side => {
    const { x: ox, z: oz, dx, dz, width, landing, top, run = 0, foot = top, ramp } = f, from = flush(f) ? 0 : -landing, spot = (s: number, q: number): Vec2 => [ox + dx * s - dz * q * side, oz + dz * s + dx * q * side], near = width / 2 - 0.02, far = width / 2 + 0.6, tread = ramp || !run ? 0 : (top - foot) / Math.max(1, Math.round((top - foot) / 0.16));
    return { ring: [spot(from, near), spot(run, near), spot(run, far), spot(from, far)], level: (x, z, ground) => {
      const least = between(x, z); if (least < Infinity) return Math.min(outside(x, z, ground), least);
      const s = (x - ox) * dx + (z - oz) * dz, tight = tread && s > 0 && s < run && Math.abs((x - ox) * dz - (z - oz) * dx) < width / 2 + 0.24; // The ground right beside a stair stays under its treads
      const own = Math.min(outside(x, z, ground), lower(x, z, top), tight ? top - (top - foot) * s / run - 0.03 - lift - tread : Infinity), y = rests.some(ring => inRing(x, z, ring)) ? undefined : next(f, x, z), t = run ? Math.max(0, Math.min(1, ((x - ox) * dx + (z - oz) * dz) / run)) : 0;
      if (y !== undefined && !run) return y;
      return y === undefined || y < own ? own : Math.max(own, Math.min(y, top - (top - foot) * t - 0.03 - lift - (tight ? tread : 0)));
    } };
  }));
  // A terrace has a wall in front as well, and the lawn meets it evenly
  for (const f of a17Flights) if (!f.run && !f.closed && f.landing > 5) {
    const { x: ox, z: oz, dx, dz, width } = f, spot = (s: number, q: number): Vec2 => [ox + dx * s - dz * q, oz + dz * s + dx * q], w = width / 2 + 0.6;
    strips.push({ ring: [spot(-0.02, -w), spot(0.6, -w), spot(0.6, w), spot(-0.02, w)], level: (x, z, ground) => { const q = (z - oz) * dx - (x - ox) * dz; return outside(...spot(0.7, q), ground); } });
  }
  const below = a17Flights.map((f): GradeZone => {
    const { x: ox, z: oz, dx, dz, width, top, run = 0, foot = top, ramp } = f, landing = flush(f) ? 0.25 : f.landing, w = width / 2 - 0.02, spot = (s: number, q: number): Vec2 => [ox + dx * s - dz * q, oz + dz * s + dx * q], riser = (top - foot) / Math.max(1, Math.round((top - foot) / 0.16));
    return { ring: [spot(-landing, -w), spot(run, -w), spot(run, w), spot(-landing, w)], level: (x, z, ground) => {
      const s = (x - ox) * dx + (z - oz) * dz, t = Math.max(0, Math.min(1, s / Math.max(run, 0.1))), sink = ramp ? 0.06 * Math.max(0, Math.min(1, (run - s) / 0.6 - 0.4)) : !run ? 0.06 : 0.06 + (riser + 0.04) * (s < 0 ? Math.max(0, 1 + s / 0.4) : 1 - t);
      const pad = lower(x, z, top);
      return Math.min(pad < Infinity ? pad : Math.max(outside(x, z, ground), next(f, x, z) ?? -Infinity), top - (top - foot) * t - sink - lift, between(x, z, 1.4));
    } };
  });
  // Under a building the ground has the level just outside the nearest wall. A higher one would come through the wall as spikes.
  const outer = (x: number, z: number): number => { const ground = terrain.heightAt(...site(x, z)); return [...strips, ...out].find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground; };
  // Nor does it come through a terrace that stands within the outline
  const decks = a17Flights.filter(f => !f.run), wide = decks.map(f => ({ ring: slope({ ...f, landing: f.landing + 1.5, width: f.width + 3 }), y: f.top - 0.08 - lift }));
  const cap = (x: number, z: number, y: number): number => wide.reduce((least, d) => inRing(x, z, d.ring) ? Math.min(least, d.y) : least, y);
  const under = [...decks.map(slope), ...near].map((ring): GradeZone => {
    const way = Math.sign(ring.reduce((sum, a, i) => { const b = ring[(i + 1) % ring.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0)), edges: { a: Vec2; u: number; v: number; len: number; ys: number[] }[] = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) return;
      const u = (b[0] - a[0]) / len, v = (b[1] - a[1]) / len, n = Math.max(1, Math.ceil(len / 0.5)), ys: number[] = [];
      for (let q = 0; q <= n; q++) { const s = len * q / n, p: Vec2 = [a[0] + u * s + v * way * 0.12, a[1] + v * s - u * way * 0.12]; ys.push(has.some(on => on(...p)) ? NaN : outer(...p)); }
      edges.push({ a, u, v, len, ys });
    });
    return { ring, level: (x, z, ground) => {
      let sum = 0, all = 0; // Every wall counts, and the nearest one counts most, so that the ground does not break in the middle
      for (const { a, u, v, len, ys } of edges) {
        const s = Math.max(0, Math.min(len, (x - a[0]) * u + (z - a[1]) * v)), d = Math.hypot(a[0] + u * s - x, a[1] + v * s - z), t = s / len * (ys.length - 1), i = Math.min(ys.length - 2, Math.floor(t)), [p, q] = [ys[i], ys[i + 1]], l = Number.isNaN(p) ? q : Number.isNaN(q) ? p : p + (q - p) * (t - i);
        if (!Number.isNaN(l)) { const w = Math.min(len, 1) / (d * d + 0.02) ** 2; sum += w * l; all += w; }
      }
      return cap(x, z, all ? sum / all : ground);
    } };
  });
  // Doors in a porch stand within the outline of their building
  const porches = DOORS.filter(d => d.y !== undefined && !d.steps && has.some(on => on(...doorOut(d, 0.5)))).map((d): GradeZone => ({ ring: slab(d, 2.6, 0.3), level: () => d.y! + DATUM[d.c] - 0.02 - lift }));
  porches.push({ ring: ringAt("utd", [[7, -3.1], [11.8, -3.1], [11.8, 0], [7, 0]]), level: () => U + 5.89 - lift });
  return [...bankTrail(), ...porches, ...under, ...below, ...strips, ...out];
}
