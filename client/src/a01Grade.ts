import type { Building, ParkingLot, Vec2 } from "@wc/shared";
import type { Terrain } from "./terrain";
import type { GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { a02GradeZones, eased, levelStrip } from "./a02Grade";
import { pointInRing } from "./pavement";
import { residences } from "./a01Access";
import { distSqToRing } from "./landmarks/eastShared";
import { GARDEN_WALKS, millarZones } from "./a01Millar";

// Finished ground around UW Place. The courts and lots keep their survey
// slopes, so only two things are set here: Columbia's climb away from the
// tracks, and the walks that used to lean into the bank beside them.
// Positions are local east/north in metres.

/** Columbia on each side of the tracks, as [foot at the rails, top] with the paving's reach left and right. */
export const A01_CLIMBS: { foot: Vec2; top: Vec2; left: number; right: [number, number] }[] = [
  // Towards Phillip and Lester. The bike lane and south walk climb beside it.
  { foot: [664.6, -145.8], top: [694, -122], left: 6.5, right: [12, 9] },
  // North walk of the same climb, up to the crossing by Millar's drive.
  { foot: [656.2, -139.2], top: [677.1, -122.8], left: 1.3, right: [1.3, 1.3] },
  // Towards Westmount, with the trail crossing.
  { foot: [649.6, -157.3], top: [623.2, -182.3], left: 9.5, right: [9, 9] },
];

/** Walks that keep their own profile, eased over `run` metres, and stay level across. */
export const A01_WALKS: { points: Vec2[]; half: number; run: number; ends?: [number?, number?] }[] = [
  // Columbia: north walk from the tracks to Lester, then the south walk.
  { points: [[677.1, -122.8], [701, -103.8], [736, -76], [775, -45], [822, -8]], half: 1.3, run: 18 },
  { points: [[692, -132.4], [733.13, -99.01], [768, -71.2]], half: 1.3, run: 14 },
  // Lester: west walk between University and Columbia.
  { points: [[731.6, 249.4], [753.77, 221.6], [790.45, 175.82], [833.75, 122.25], [854.64, 96.28], [878.37, 66.53], [894.5, 46.3]], half: 1.3, run: 14 },
  // Tower doors and the drive that meet that walk.
  { points: [[753.6, 211.46], [757.9, 214.71]], half: 1.75, run: 3, ends: [undefined, 4.92] },
  { points: [[802.6, 147.9], [808, 152.31]], half: 1.75, run: 3, ends: [undefined, 3.25] },
  { points: [[819, 110.39], [832.9, 121.57]], half: 1.7, run: 5, ends: [undefined, 2.95] },
  // University: south walk below the residences, and the walk across from Lester.
  { points: [[598, 184.7], [608.05, 189.24], [622, 196.4]], half: 1.3, run: 6 },
  { points: [[697.02, 258.6], [703.33, 265.66], [706.35, 270.82], [707.5, 278]], half: 0.9, run: 6 },
  // Rail trail behind Wilmot.
  { points: [[470, -19.8], [479.92, -27.28], [515.31, -53.89], [540.89, -73.44], [556, -85.1]], half: 1.6, run: 10 },
  // Garage walk along Eby Hall.
  { points: [[608.6, 159.6], [610.38, 157.6], [624.01, 135.09], [627.93, 126.61], [633.33, 115.51]], half: 1.6, run: 6 },
  // Eby Hall: landing to the turning court.
  { points: [[648.16, 83.36], [644.04, 82.61], [638.88, 86.91]], half: 1.4, run: 3 },
];

/**
 * 181 Lester's parking stands about a metre above the Woolwich lot, six metres
 * away (2018 Street View shows a wall between them). Its edge keeps the level
 * found this far in, so the bank stays outside the lot.
 */
const TERRACE: { from: Vec2; to: Vec2; depth: number } = { from: [805.15, 95.1], to: [849.84, 39.25], depth: 5.5 };

function terraceZone(terrain: Terrain): GradeZone {
  const { from: [e0, n0], to, depth } = TERRACE;
  const run = Math.hypot(to[0] - e0, to[1] - n0), u = (to[0] - e0) / run, v = (to[1] - n0) / run;
  const at = (s: number, d: number): Vec2 => [e0 + u * s - v * d, n0 + v * s + u * d];
  const count = Math.ceil(run / 2);
  const inner = Array.from({ length: count + 1 }, (_, i): [number, number] => [run * i / count, terrain.heightAt(...at(run * i / count, depth))]);
  return {
    // Carry the level past the curb. Close to it, the bank would cut through the curb face.
    ring: [at(0, -0.7), at(run, -0.7), at(run, depth), at(0, depth)].map(p => toSite(...p)),
    level: (x, z) => {
      const [e, n] = site(x, z);
      return eased(inner, (e - e0) * u + (n - n0) * v, 3);
    },
  };
}

/** Distance to a line, and how far along it the closest point lies. */
function nearestOn(line: Vec2[], x: number, z: number): { gap: number; s: number } {
  let gap = Infinity, s = 0, before = 0;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1], u = line[i][0] - a, v = line[i][1] - b, run = Math.hypot(u, v);
    const t = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (run * run)));
    const d = Math.hypot(x - a - t * u, z - b - t * v);
    if (d < gap) [gap, s] = [d, before + t * run];
    before += run;
  }
  return { gap, s };
}

/** Walk beside the Laurel bays. It leaves the street's sidewalk, passes the drive at `corner` and joins it again. */
export const A01_LAUREL: { points: Vec2[]; half: number; corner: number } =
  { points: [[438.8, 70.1], [441.15, 68.55], [447.76, 78.77], [447.36, 81.88]], half: 0.75, corner: 3.45 };

function laurelZone(terrain: Terrain): GradeZone {
  const line = A01_LAUREL.points.map(p => toSite(...p)), streets = a02GradeZones(terrain);
  const street = (p: Vec2) => {
    const ground = terrain.heightAt(...site(...p));
    return streets.find(zone => pointInRing(...p, zone.ring))?.level(...p, ground) ?? ground;
  };
  const at = (i: number) => nearestOn(line, ...line[i]).s;
  // The first metre still lies on the sidewalk.
  const knots: [number, number][] = [[0, street(line[0])], [1, street(line[0])], [at(1) + 0.4, A01_LAUREL.corner], [at(3), street(line[3])]];
  // Blend the segments, since the nearest one switches abruptly inside each bend.
  const level = (x: number, z: number) => {
    let sum = 0, weight = 0;
    for (let i = 1; i < line.length; i++) {
      const { gap, s } = nearestOn(line.slice(i - 1, i + 1), x, z), w = 1 / (gap ** 2 + 0.05);
      sum += w * eased(knots, at(i - 1) + s, 1);
      weight += w;
    }
    return sum / weight;
  };
  return { ...levelStrip(terrain, { points: line, half: A01_LAUREL.half, run: 1 }), level };
}

/** Wellesley: landing to the drive, and the west wing's own door. */
export const A01_FOLD: { points: Vec2[]; half: number; run: number }[] = [
  { points: [[545.79, 120.41], [540, 113.5]], half: 1.35, run: 4 },
  { points: [[540, 113.5], [546.7, 117.3], [552, 110.4]], half: 1.35, run: 4 },
];

/** The two walks overlap for several metres. Each keeps its level, with one slope between them. */
function foldZones(terrain: Terrain): GradeZone[] {
  const walks = A01_FOLD.map(({ points, ...strip }) => {
    const line = points.map(p => toSite(...p));
    return { line, zone: levelStrip(terrain, { ...strip, points: line }) };
  });
  const level: GradeZone["level"] = (x, z, ground) => {
    let sum = 0, weight = 0;
    for (const { line, zone } of walks) {
      const w = 1 / (nearestOn(line, x, z).gap ** 2 + 0.05);
      sum += w * zone.level(x, z, ground);
      weight += w;
    }
    return sum / weight;
  };
  return walks.map(({ zone }) => ({ ...zone, level }));
}

export function a01GradeZones(terrain: Terrain): GradeZone[] {
  return [
    terraceZone(terrain),
    ...A01_CLIMBS.map(({ foot, top, left, right }): GradeZone => {
      const run = Math.hypot(top[0] - foot[0], top[1] - foot[1]), u = (top[0] - foot[0]) / run, v = (top[1] - foot[1]) / run;
      const at = (s: number, d: number) => toSite(foot[0] + u * s - v * d, foot[1] + v * s + u * d);
      const low = terrain.heightAt(...foot), high = terrain.heightAt(...top);
      return {
        ring: [at(0, left), at(run, left), at(run, -right[1]), at(0, -right[0])],
        level: (x, z) => {
          const [e, n] = site(x, z);
          const s = (e - foot[0]) * u + (n - foot[1]) * v;
          // Less rounding near the top, so it meets the ground there without a ledge.
          return eased([[0, low], [run, high]], s, Math.max(0.5, Math.min(5, run - s)));
        },
      };
    }),
    ...A01_WALKS.map(({ points, ...strip }) => levelStrip(terrain, { ...strip, points: points.map(p => toSite(...p)) })),
    laurelZone(terrain),
    ...foldZones(terrain),
    ...millarZones(terrain, site),
    ...GARDEN_WALKS.map(({ points, ...strip }) => levelStrip(terrain, { ...strip, points: points.map(p => toSite(...p)) })),
  ];
}

/** Lots, buildings and door landings beside those walks hold their ground. */
export function a01Holds(lots: ParkingLot[], buildings: Building[]): GradeZone[] {
  const walks = [...A01_WALKS.map(s => s.points), ...GARDEN_WALKS.map(s => s.points), ...A01_FOLD.map(s => s.points), A01_LAUREL.points, ...A01_CLIMBS.map(c => [c.foot, c.top])];
  const beside = (ring: Vec2[]) => walks.some(points => points.slice(1).some((b, i) => {
    const a = points[i], count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6);
    return Array.from({ length: count + 1 }, (_, k) => k / count)
      .some(t => distSqToRing(a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), ring) < 20 ** 2);
  }));
  const keep = (footprint: Vec2[], holds: number): GradeZone =>
    ({ ring: footprint.map(p => toSite(...p)), holds, level: (_x, _z, ground) => ground });
  return [...lots.filter(l => beside(l.footprint)).map(l => keep(l.footprint, 3)),
    ...buildings.filter(b => beside(b.footprint)).map(b => keep(b.footprint, 1)),
    ...Object.values(residences).map(r => [r.point(-3, 0), r.point(3, 0), r.point(3, r.landing), r.point(-3, r.landing)])
      .filter(beside).map(ring => keep(ring, 1))];
}

/** Verges beside those walks may ease. The track bed keeps its own grade. */
export function a01Eases(terrain: Terrain): (x: number, z: number) => boolean {
  const rails = terrain.railways.flatMap(r => r.points.slice(1).map((q, i): [Vec2, Vec2] => [r.points[i], q]))
    .filter(ends => ends.some(([e, n]) => e > 400 && e < 720 && n > -200 && n < 70));
  const boxes = [...A01_WALKS.map(s => s.points), ...GARDEN_WALKS.map(s => s.points), ...A01_FOLD.map(s => s.points), A01_LAUREL.points, ...A01_CLIMBS.map(c => [c.foot, c.top])].map(points => [0, 1].map(k =>
    [Math.min(...points.map(p => p[k])) - 22, Math.max(...points.map(p => p[k])) + 22]));
  return (x, z) => {
    const [e, n] = site(x, z);
    return boxes.some(([[a, b], [c, d]]) => e > a && e < b && n > c && n < d) && rails.every(([[a, b], [c, d]]) => {
      const u = c - a, v = d - b, t = Math.max(0, Math.min(1, ((e - a) * u + (n - b) * v) / (u * u + v * v || 1)));
      return Math.hypot(e - a - t * u, n - b - t * v) > 4.5;
    });
  };
}
