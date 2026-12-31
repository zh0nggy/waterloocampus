import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { A22_WALLS, COURT_LEVEL, SCHOOL_COURT, VALLEY } from "./a22Plans";
import { a22Flights, A22_LOT_IDS, A22_TAPERS, BOXES, COURTS, DOORS, doorPoint, LOOP_RING, OWN, RACKS, rackRing, STRIP_YARD, UPPER, WALLS, wingLevel, WING_STEPS } from "./a22Site";
import { pointInRing as inRing, ringTest } from "./pavement";
import { closed, createLattice, crosses, ringBounds, smooth } from "./siteLattice";
import type { Terrain } from "./terrain";
import { type Landing, walkGrade } from "./walkGrade";

// Finished ground of the School of Optometry, Bright Starts, innoTECH and Lot X
// (A22). The survey takes the place of the lumps that older paving left, without
// what it saw of the buildings and of the site where the Eye Institute was being
// built. Car parks keep their long, gentle falls, and every street, walk and court
// gets a steady grade that is level across.

/** The area, and a strip past the edge of the map, or the last metres of its streets would sink back. */
const OUTLINE: Vec2[] = OWN.map(([x, z]): Vec2 => z < -760 && z < -951.3 + x / 2 + 12 && !(x < 26 && z > -810) ? [x < 0 ? -5 : x, z - 25] : [x, z]);
const [X0, Z0, X1, Z1] = (([a, b, c, d]) => [Math.floor(a) - 4, Math.floor(b) - 4, Math.ceil(c) + 4, Math.ceil(d) + 4])(ringBounds(OUTLINE));
/** Ground that was moved after the survey, with its finished level at a point: the forecourt with the loop, and the strips round the Eye Institute. */
const FORECOURT: Vec2[] = [[141.7, -517], [156, -520], [188, -524], [199, -524], [203, -512], [206, -497], [211, -481.4], [209.2, -469.4], [204.8, -469.4], [203.4, -476.6], [150, -476.6], [141.7, -489]];
/** Level of the lane down to Columbia Street, which the loop joins along its east side, and of the lot east of innoTECH. */
const along = (points: [number, number][]) => (z: number): number => { const i = Math.max(1, points.findIndex(([v]) => v >= z)), [a, p] = points[z > points[points.length - 1][0] ? points.length - 2 : i - 1], [b, q] = points[z > points[points.length - 1][0] ? points.length - 1 : i]; return p + (q - p) * Math.max(0, Math.min(1, (z - a) / (b - a))); };
const lane = along([[-531, 6.77], [-511.7, 6.35], [-500, 5.96], [-490, 5.58], [-482, 5.27], [-470, 5.05]]), bulb = along([[-811.2, 11.31], [-779, 9.07], [-770, 9.05]]), share01 = (t: number) => Math.max(0, Math.min(1, t));
const MOVED: { ring: Vec2[]; level: (x: number, z: number) => number; /** Paving that keeps this level just as it is. */ exact?: true }[] = [
  { ring: FORECOURT, level: (x, z) => { const own = 6.33 - 0.32 * share01((z + 520) / 40), t = share01((x - 178) / 27); return own + (Math.min(own, lane(z)) - own) * t; } },
  // The lane from the drive down to Columbia Street
  { ring: [[196, -531], [200.3, -511.7], [203, -499.5], [208.9, -474], [209.8, -467.4], [218.6, -467.4], [217.9, -474], [209.3, -511.7], [204.9, -531]], level: (_x, z) => lane(z), exact: true },
  { ring: [[75, -518.2], [102.6, -518.2], [102.6, -516.57], [67, -516.57], [67, -518.2]], level: () => 9.95 },
  { ring: [[187.7, -559], [192.6, -559], [195.8, -524], [187.7, -524]], level: (x, z) => 6.35 + 0.55 * Math.max(0, Math.min(1, (-524 - z) / 35)) },
  { ring: [[165, -566], [190, -566], [190, -559.2], [165, -559.2]], level: x => 7.5 - 0.55 * Math.max(0, Math.min(1, (x - 172) / 16)) },
  // Below the wall in the west, along the front on Columbia Street
  { ring: [[70.6, -491], [82, -491], [82, -479.5], [62.6, -479.5]], level: x => 6.25 + 0.04 * Math.max(0, 74 - x) },
  // Before the terrace in the north-east, where the survey still has a mound of earth
  { ring: [[150.4, -593], [169, -592], [169, -569], [150.4, -569]], level: (_x, z) => 9.5 + 0.45 * share01((z + 593) / 18) },
  // East of innoTECH, and the north-west corner of Lot X
  { ring: [[122.1, -838.3], [125.3, -842], [179, -842], [179, -811.2], [163, -811.2], [163, -804.4], [122.1, -804.4]], level: (x, z) => 11.58 - 0.025 * (z + 822) + 0.027 * Math.max(0, 145 - x), exact: true },
  { ring: [[163, -850], [179, -850], [179, -842], [163, -842]], level: (x, z) => 12.08 - (0.015 + 0.0025 * (168 - x)) * (z + 842), exact: true },
  // Past the walk between those two lots the ground falls from the upper one to the lower, slowly enough for the walk to run out level
  { ring: [[159.2, -846], [163, -846], [163, -856], [174, -856], [174, -850], [179, -850], [179, -831], [159.2, -831]], level: (x, z) => {
    const low = z < -842 ? 12.08 - (0.015 + 0.0025 * (168 - x)) * (z + 842) : 11.58 - 0.025 * (z + 822), brow = 12.41 - 0.028 * (x - 164);
    if (z < -846) return Math.max(z < -850 ? 0 : low, brow + (12.32 - 0.026 * (x - 164) - brow) * share01((-846 - z) / 10));
    return low + Math.max(0, brow - low) * share01((-831 - z) / 12.5) * (z < -843.5 ? 1 : share01((x - 159.2) / 4));
  }, exact: true },
  // The turning circle at the end of Frank Tompa Drive with its lane up to innoTECH
  { ring: [[163, -811.2], [173.6, -811.2], [174.4, -798], [192, -797.5], [197, -790], [197, -769.6], [154.4, -769.6], [154.4, -788], [163, -788]], level: (x, z) => bulb(z < -779 ? -779 + (z + 779) * share01((x - 155) / 8) : z) + 0.017 * (181 - x) * share01((z + 811) / 14), exact: true },
  { ring: [[155.6, -758.8], [169, -759.4], [169, -740], [160.4, -740]], level: (x, z) => 8.01 + 0.012 * (169 - x) + 0.25 * share01((-748 - z) / 10) },
];

export function a22Grades(terrain: Terrain, world: WorldData, others: GradeZone[]): GradeZone[] {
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
  for (const l of world.parking ?? []) if (!A22_LOT_IDS.has(l.id)) { const ring = l.footprint.map(q => toSite(...q)); held(closed(ring), 0.8, 5); within(ring, k => { share[k] = 0; }); }

  const raw = new Float32Array(W * D), known = new Float32Array(W * D).fill(1), hide = (ring: Vec2[], by: number) => { within(ring, k => { known[k] = 0; }); beside(closed(ring), by, k => { known[k] = 0; }); };
  for (let k = 0; k < raw.length; k++) raw[k] = terrain.surveyAt(...site(X0 + k % W, Z0 + Math.floor(k / W))) - lift;
  for (const b of world.buildings) { const ring = b.footprint.map(q => toSite(...q)); if (ring.some(p => inPlot(...p))) hide(ring, 1.5); }
  for (const { ring, level: finished } of MOVED) within(ring, (k, x, z) => { raw[k] = finished(x, z) - lift; known[k] = 1; });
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
  const fixed = new Float32Array(W * D); for (const { ring, exact } of MOVED) if (exact) within(ring, k => { fixed[k] = 1; });
  // Asphalt has no ripples: each lot follows the survey only in its long falls, without the banks beside it
  const asphalt = new Float32Array(W * D);
  for (const l of world.parking ?? []) if (A22_LOT_IDS.has(l.id)) { const ring = l.footprint.map(q => toSite(...q)); within(ring, k => { asphalt[k] = 1; }); beside(closed(ring), 1.2, k => { asphalt[k] = 1; }); }
  for (const l of world.parking ?? []) if (A22_LOT_IDS.has(l.id)) for (const hole of l.holes ?? []) { const ring = hole.map(q => toSite(...q)), [a, b, c, d] = ringBounds(ring); if ((c - a) * (d - b) > 1500) { within(ring, k => { asphalt[k] = 0; }); beside(closed(ring), 1.5, k => { asphalt[k] = 1; }); } }
  const flat = blurred(asphalt, 3), own = asphalt.map((a, k) => fixed[k] ? 1e-5 : a + 1e-5), mean = (of: (k: number, u: number, v: number) => number) => blurred(blurred(own.map((w, k) => w * of(k, (k % W) - W / 2, Math.floor(k / W) - D / 2)), 6), 6);
  // The plane that fits best round each point, so an edge keeps the fall of the whole lot
  const sums = ([() => 1, (_, u) => u, (_, _u, v) => v, (_, u) => u * u, (_, u, v) => u * v, (_, _u, v) => v * v, k => aim[k], (k, u) => aim[k] * u, (k, _u, v) => aim[k] * v] as ((k: number, u: number, v: number) => number)[]).map(of => mean(of)), calm = new Float32Array(W * D);
  for (let k = 0; k < calm.length; k++) {
    const [w, a, b, aa, ab, bb, y, ya, yb] = sums.map(s => s[k]), [mu, mv, my] = [a / w, b / w, y / w], [uu, uv, vv, uy, vy] = [aa / w - mu * mu + 4, ab / w - mu * mv, bb / w - mv * mv + 4, ya / w - mu * my, yb / w - mv * my], det = uu * vv - uv * uv;
    const lean = (n: number) => Math.max(-0.06, Math.min(0.06, n)), [p, q] = [lean((uy * vv - vy * uv) / det), lean((vy * uu - uy * uv) / det)]; calm[k] = my + p * ((k % W) - W / 2 - mu) + q * (Math.floor(k / W) - D / 2 - mv);
  }
  for (let k = 0; k < h.length; k++) { const t = smooth(asphalt[k] ? 1 : flat[k] * 1.6), near = even[k] + (calm[k] - even[k]) * t, y = fixed[k] ? raw[k] : near; h[k] = old[k] + (y - old[k]) * share[k]; }
  // The drop-off loop falls evenly
  within(LOOP_RING, (k, x, z) => { h[k] += (MOVED[0].level(x, z) - lift - h[k]) * share[k]; });

  const level = sampled(h), part = sampled(share);
  const plot: GradeZone["level"] = (x, z, ground) => { const base = before(x, z, ground); return base + (level(x, z) - base) * smooth(part(x, z) * 3); };
  return [{ ring: OUTLINE, level: plot, banks: true }, ...others];
}

/** The last step: steady walks and lanes, and level ground at every door. */
export function a22Walks(world: WorldData, parking: ParkingLot[], terrain: Terrain): GradeZone[] {
  if (terrain.isFlat) return [];
  const lift = terrain.parkingLift, near = A22_WALLS;
  const has = near.map(r => ringTest(r)), courts = COURTS.map(c => c.ring);
  const sides = near.flatMap(r => r.map((a, i): [Vec2, Vec2] => [a, r[(i + 1) % r.length]])).filter(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05);
  const barriers = [...sides, ...WALLS].map(([a, b], i): [Vec2, Vec2] => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), by = i < sides.length ? 0.02 : 0.3, u = (b[0] - a[0]) / l * by, v = (b[1] - a[1]) / l * by; return [[a[0] - u, a[1] - v], [b[0] + u, b[1] + v]]; });
  const walls = barriers.map(([a, b]) => ({ a, b, box: ringBounds([a, b], 0.01) }));
  const levels: [Vec2[], number][] = DOORS.map(door => {
    const half = door.width / 2 + 0.6, y = door.y - 0.02 - lift, far = door.landing ?? 2;
    return [[doorPoint(door, -0.3, -half), doorPoint(door, far, -half), doorPoint(door, far, half), doorPoint(door, -0.3, half)], y];
  });
  // The ground stays high as far as the broad walls reach, and falls behind them
  const [a, b, c, d] = SCHOOL_COURT, box = (x0: number, z0: number, x1: number, z1: number): Vec2[] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
  levels.push([STRIP_YARD, 9.95 - lift], ...WING_STEPS.map((x, i): [Vec2[], number] => [box(x - 0.45, -519.8, x + 0.4, -518.7), wingLevel(i) - 0.03 - lift]), ...WING_STEPS.slice(1).map((x, i): [Vec2[], number] => [box(WING_STEPS[i] + 0.4, -519.8, x - 0.45, -518.7), wingLevel(i + 1) - 0.02 - lift]), [box(96.35, -519.8, 104.2, -518.7), UPPER - 0.02 - lift], [box(103.2, -518.7, 108.9, -517.2), UPPER - 0.02 - lift]);
  const out = walkGrade({
    ring: OUTLINE, stairs: a22Flights.map((f, i) => ({ ...f, landing: i ? 0.45 : 0.9 })) as Landing[], doors: [], courts: [...courts, ...parking.filter(l => A22_TAPERS.has(l.id)).map(l => l.footprint.map(q => toSite(...q)))], beds: COURTS.flatMap(c => c.lawns ?? []), pads: [...RACKS.map(r => rackRing(r, 0.3)), ...BOXES.map(([x, z, w, d]): Vec2[] => [[x - w - 0.4, z - d - 0.4], [x + w + 0.4, z - d - 0.4], [x + w + 0.4, z + d + 0.4], [x - w - 0.4, z + d + 0.4]])], keep: [], levels, walls: barriers, inside: (x, z) => has.some(on => on(x, z)), filled: 1.2, flush: true,
    apart: (x, z, u, v) => walls.some(({ a, b, box }) => Math.max(x, u) >= box[0] && Math.min(x, u) <= box[2] && Math.max(z, v) >= box[1] && Math.min(z, v) <= box[3] && crosses([a, b], x, z, u, v)),
  }, world, parking.filter(l => !A22_TAPERS.has(l.id)), terrain);
  // Under the treads of the stairs, with upright sides
  const treads = a22Flights.map(({ x, z, dx, dz, width, run = 0, top, foot = top }): GradeZone => {
    const half = width / 2 - 0.05, spot = (s: number, w: number): Vec2 => [x + dx * s - dz * w, z + dz * s + dx * w];
    return { ring: [spot(Math.min(0.4, run / 4), -half), spot(Math.min(0.4, run / 4), half), spot(run, half), spot(run, -half)], level: (u, v) => Math.max(foot - 0.03, top - (top - foot) / run * ((u - x) * dx + (v - z) * dz) - 0.25) - lift };
  });
  // Under a building the ground has the level just outside the nearest wall, or it would come through the wall
  const outer = (x: number, z: number): number => { const ground = terrain.heightAt(...site(x, z)); return out.find(q => inRing(x, z, q.ring))?.level(x, z, ground) ?? ground; };
  const under = near.map((ring): GradeZone => {
    const area = ring.reduce((sum, a, i) => { const b = ring[(i + 1) % ring.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0), way = Math.sign(area), edges: { a: Vec2; u: number; v: number; len: number; ys: number[] }[] = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len < 0.05) return;
      const u = (b[0] - a[0]) / len, v = (b[1] - a[1]) / len, n = Math.max(1, Math.ceil(len / 0.5)), ys: number[] = [];
      // The fall towards the wall goes on up to it, or the lawn would meet the wall in small teeth
      const beyond = (s: number, d: number) => { const p: Vec2 = [a[0] + u * s + v * way * d, a[1] + v * s - u * way * d]; return has.some(on => on(...p)) ? NaN : outer(...p); };
      for (let q = 0; q <= n; q++) { const s = len * q / n, y = beyond(s, 0.3), fall = y - beyond(s, 0.6); ys.push(y + (Number.isNaN(fall) ? 0 : Math.max(-0.35, Math.min(0.35, fall)))); }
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
  // The sunken court lies within the outline of the school. Its low ground reaches in below the brick block, so that no grass comes through the wall.
  const sunken: GradeZone = { ring: [[a - 0.1, b + 0.6], [109.05, b + 0.6], [109.05, b - 0.7], [110.3, b - 1.8], [c + 0.4, b - 1.8], [c + 0.4, d + 0.4], [a - 0.1, d + 0.4]], level: () => VALLEY + COURT_LEVEL - 0.15 - lift };
  return [...treads, sunken, ...under, ...out];
}
