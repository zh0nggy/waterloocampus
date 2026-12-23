import type { Building, ParkingLot, Vec2 } from "@wc/shared";
import { along, type GradeZone } from "./a05Grade";
import { site, toSite } from "./a05Site";
import { pointInRing } from "./pavement";
import type { Terrain } from "./terrain";
import { enToTpr, platformBays, tprToEN } from "./transitPlaza";

// Finished drives around East Campus 1 to 5. The lots are level terraces up to
// 0.9 m apart, and the drives between them used to lean from one to the next.
// Each now has its own level with at most a slight crossfall, and the verges and
// the short ramps into the lots take up the difference.

/** A drive by its centreline in local metres, with levels as [distance along it, height]. */
interface Drive { line: Vec2[]; half: number; levels: [number, number][]; span: Vec2;
  /** Rise towards the left kerb per metre, as [distance along it, slope]. */
  fall?: [number, number][] }
const DRIVES: Drive[] = [
  // West of EC1 and EC5, from Columbia to the bend at EC2
  { line: [[78.1, 634.9], [85.2, 624.7], [87.1, 621], [100.8, 595.9], [101.6, 594.6], [106.5, 587.4], [116.9, 575], [121, 570.4], [124.2, 564.8], [127.3, 558.2], [139.5, 532.9],
    [141.3, 529.1], [145.1, 523.5], [148.8, 518.1], [158.5, 510.7], [165.2, 506.6]], half: 2.9, span: [6, 153],
    levels: [[6, 4.67], [18, 4.68], [36, 4.79], [50, 4.77], [75, 4.93], [130, 4.92], [153, 4.81]], fall: [[6, 0], [26, 0.03], [135, 0.03], [153, 0.045]] },
  // Between EC5 and EC4, then one even climb to Phillip
  { line: [[241.7, 519.6], [262.1, 529], [270.4, 532.9], [301.6, 547.3], [306, 548.5], [316.1, 551.6], [324.3, 555.4]], half: 2.9, span: [4, 88.5],
    levels: [[4, 4.89], [24, 4.97], [47, 4.99], [59.5, 5.06], [88.5, 5.92]], fall: [[4, 0.03], [47, 0.03], [62, 0]] },
  // Bus road and its south bike lane, east of the railway
  { line: [[119.3, 355.4], [137.4, 365], [172.9, 383.8]], half: 4.4, span: [0, 28], levels: [[0, 3.69], [1, 3.7], [12.2, 4.37], [28, 4.37]] },
  { line: [[122.2, 349.9], [142.2, 360.3], [146.2, 361.3], [152.5, 360.1], [155.3, 360.6], [160.4, 363.3], [216.3, 392.8]], half: 1.7, span: [0, 104],
    levels: [[0, 3.66], [2, 3.7], [33.5, 4.37], [104, 4.37]] },
  // North bike lane, which turns up to the lot beside EC2
  { line: [[115.9, 359], [123.5, 363.1], [124.8, 366.4], [125.5, 373]], half: 1.6, span: [1, 18.2], levels: [[1, 3.7], [8.6, 4.04], [18.2, 4.37]] },
];

const LOTS = new Set(["w155739097", "w155739099", "w175813660", "w421341060", "w421341061", "w421341063", "w1020484621", "r2089802"]);
const clamp = (t: number, a: number, b: number) => Math.max(a, Math.min(b, t));
const reach = (line: Vec2[]) => line.reduce<number[]>((sum, p, i) => [...sum, i ? sum[i - 1] + Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0], []);
/** Distance along a line, away from it, and away from it to the left. */
function station(line: Vec2[], ends: number[], e: number, n: number): [number, number, number] {
  let best: [number, number, number] = [0, Infinity, 0];
  for (let i = 1; i < line.length; i++) {
    const [a, b] = line[i - 1], u = line[i][0] - a, v = line[i][1] - b, t = clamp(((e - a) * u + (n - b) * v) / (u * u + v * v), 0, 1);
    const gap = Math.hypot(e - a - t * u, n - b - t * v);
    if (gap < best[1]) best = [ends[i - 1] + t * (ends[i] - ends[i - 1]), gap, Math.sign(u * (n - b) - v * (e - a)) * gap];
  }
  return best;
}
const eased = (knots: [number, number][], s: number) => {
  const run = Math.min(3, Math.abs(s - knots[0][0]), Math.abs(knots[knots.length - 1][0] - s));
  let sum = 0;
  for (let i = -4; i <= 4; i++) sum += along(knots, s + i * run / 4);
  return sum / 9;
};

function driveZone({ line, half, levels, span, fall = [[0, 0], [1, 0]] }: Drive): GradeZone {
  const ends = reach(line), stops = [span[0], ...ends.filter(s => s > span[0] + 0.5 && s < span[1] - 0.5), span[1]];
  const at = (s: number): { p: Vec2; d: Vec2 } => {
    let i = 1;
    while (i < line.length - 1 && s >= ends[i]) i++;
    const len = ends[i] - ends[i - 1], d: Vec2 = [(line[i][0] - line[i - 1][0]) / len, (line[i][1] - line[i - 1][1]) / len];
    return { p: [line[i - 1][0] + d[0] * (s - ends[i - 1]), line[i - 1][1] + d[1] * (s - ends[i - 1])], d };
  };
  const edge = (side: number) => stops.map((s): Vec2 => {
    // Mitre the bends between two straights.
    const { p, d: b } = at(s), a = s > span[0] ? at(s - 0.01).d : b, m = Math.hypot(a[0] + b[0], a[1] + b[1]), u = (a[0] + b[0]) / m, v = (a[1] + b[1]) / m;
    const w = side * half / Math.max(0.7, a[0] * u + a[1] * v);
    return toSite(p[0] - v * w, p[1] + u * w);
  });
  return { ring: [...edge(1), ...edge(-1).reverse()], level: (x, z) => {
    const [s, , left] = station(line, ends, ...site(x, z));
    return eased(levels, s) + left * along(fall, s);
  } };
}

/** Links from those drives into the lots, from the middle of the drive. */
const LINKS: Vec2[][] = [
  [[100.8, 595.9], [155.1, 622.8]], [[100.8, 595.9], [88.1, 587.5]], [[127.3, 558.2], [119, 547.2], [115.8, 543], [111, 540.9]], [[124.2, 564.8], [141.7, 573.2]],
  [[270.4, 532.9], [248.7, 577.1]], [[306, 548.5], [311.7, 537], [319.6, 520]],
];
export function a03GradeZones(terrain: Terrain, lots: ParkingLot[]): GradeZone[] {
  const drives = DRIVES.map(driveZone);
  const links = LINKS.flatMap((line): GradeZone[] => {
    const ends = reach(line), total = ends[ends.length - 1];
    const at = (s: number): Vec2 => {
      let i = 1;
      while (i < line.length - 1 && s > ends[i]) i++;
      const t = (s - ends[i - 1]) / (ends[i] - ends[i - 1]);
      return [line[i - 1][0] + t * (line[i][0] - line[i - 1][0]), line[i - 1][1] + t * (line[i][1] - line[i - 1][1])];
    };
    // From the kerb of the drive to the edge of the first lot, as one even ramp.
    let from = 0, to = 0;
    while (from < total && drives.some(({ ring }) => pointInRing(...toSite(...at(from)), ring))) from += 0.1;
    while (to < total && !lots.some(l => LOTS.has(l.id) && pointInRing(...at(to), l.footprint))) to += 0.1;
    if (to - from < 1) return [];
    const kerb = toSite(...at(from - 0.1)), drive = drives.find(({ ring }) => pointInRing(...kerb, ring))!;
    return [driveZone({ line, half: 2.9, span: [from - 0.2, to], levels: [[from, drive.level(...kerb, 0)], [to, terrain.heightAt(...at(Math.min(total, to + 0.5)))]] })];
  });
  // Where a drive or ramp overlaps the edge of a lot, it meets the lot at the lot's own level.
  const terraces = lots.filter(l => LOTS.has(l.id)).map(({ footprint }) => {
    const levels = footprint.map(p => terrain.heightAt(...p)).sort((a, b) => a - b);
    const edge = [...footprint, footprint[0]];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const [fx, fy] of footprint) {
      if (fx < minX) minX = fx; if (fx > maxX) maxX = fx;
      if (fy < minY) minY = fy; if (fy > maxY) maxY = fy;
    }
    return { footprint, edge, ends: reach(edge), level: levels[levels.length >> 1], minX, maxX, minY, maxY };
  });
  // The south-west tip of EC4's lot stays level to its kerb, above the bike lane.
  const [e, n] = [223.5, 429.7], tip: GradeZone = {
    ring: [[-3.2, -3.2], [3.2, -3.2], [3.2, 3.2], [-3.2, 3.2]].map(([a, b]) => toSite(e + a, n + b)),
    level: (x, z, ground) => {
      const p = site(x, z), lot = terraces.find(l => pointInRing(e + 2, n + 2, l.footprint));
      if (!lot) return ground;
      return ground + (lot.level - ground) * (pointInRing(...p, lot.footprint) ? 1 : clamp(1 - (station(lot.edge, lot.ends, ...p)[1] - 0.3) / 2, 0, 1));
    },
  };
  return [...drives, ...links].map(({ ring, level }): GradeZone => ({ ring, level: (x, z, ground) => {
    const p = site(x, z);
    const pe = p[0], pn = p[1];
    let y = level(x, z, ground);
    for (let li = 0; li < terraces.length; li++) {
      const lot = terraces[li];
      if (pe < lot.minX - 1.25 || pe > lot.maxX + 1.25 || pn < lot.minY - 1.25 || pn > lot.maxY + 1.25) continue;
      const away = pointInRing(pe, pn, lot.footprint) ? 0 : station(lot.edge, lot.ends, pe, pn)[1];
      if (away >= 1.2) continue;
      const rise = lot.level - y;
      y += rise * clamp(1 - away / 1.2, 0, 1) * clamp((0.14 - Math.abs(rise)) / 0.06, 0, 1);
    }
    return y;
  } })).concat(tip);
}

/** Where the walk's ramp and its flares reach into that lot, which is level elsewhere. */
export const onCourtRamp = (e: number, n: number) => {
  const [u, v] = enToTpr(e, n);
  return Math.abs(u - 19.45) < 5.3 && v > -20.7 && v < -13.9;
};

/**
 * The bus platforms and the bike lanes behind them, all one level. The lots beside them are up to 0.4 m lower,
 * so the walk off the south lane ramps down into the aisle of the lot north of E5, with flared sides.
 */
export function a03StationZones(terrain: Terrain, zones: GradeZone[]): GradeZone[] {
  const foot = toSite(...tprToEN(19.45, -20.6)), court = zones.find(({ ring }) => pointInRing(...foot, ring));
  const top = terrain.heightAt(...tprToEN(45, 0));
  const platforms = platformBays.map(({ u0, u1, side }): GradeZone => ({
    ring: [[u0 - 0.3, 4.3], [u1 + 0.3, 4.3], [u1 + 0.3, 13.95], [u0 - 0.3, 13.95]].map(([u, v]) => toSite(...tprToEN(u, v * side))), level: () => top,
  }));
  // East of the last deck the south lane follows its inner kerb, clear of the lot below it.
  platforms.push({
    ring: [[206.7, -10.7], [232, -10.7], [232, -13.95], [206.7, -13.95]].map(([u, v]) => toSite(...tprToEN(u, v))),
    level: (x, z) => terrain.heightAt(...tprToEN(enToTpr(...site(x, z))[0], -10.7)),
  });
  if (!court) return platforms;
  const low = court.level(...foot, 0), [mid, half, flare] = [19.45, 1.7, 3.5];
  return [...platforms, {
    ring: [[mid - half - flare, -13.95], [mid + half + flare, -13.95], [mid + half + flare, -20.6], [mid - half - flare, -20.6]].map(([u, v]) => toSite(...tprToEN(u, v))),
    level: (x, z) => {
      const [u, v] = enToTpr(...site(x, z)), verge = clamp((v + 16.2) / 2.25, 0, 1), ramp = clamp((v + 20.4) / 6.45, 0, 1);
      return low + (top - low) * (verge + (ramp - verge) * clamp((half + flare - Math.abs(u - mid)) / flare, 0, 1));
    },
  }];
}

/** The terraces and offices beside those drives keep their ground. */
export function a03Holds(lots: ParkingLot[], buildings: Building[]): GradeZone[] {
  const near = ([e, n]: Vec2) => e > 20 && e < 320 && n > 420 && n < 700;
  const keep = (footprint: Vec2[], holds: number): GradeZone => ({ ring: footprint.map(p => toSite(...p)), holds, level: (_x, _z, ground) => ground });
  return [...lots.filter(l => LOTS.has(l.id)).map(l => keep(l.footprint, 2.9)), ...buildings.filter(b => b.footprint.some(near)).map(b => keep(b.footprint, 2))];
}

/** Verges beside the drives may bank. The track bed keeps its own grade. */
export function a03Eases(terrain: Terrain): (x: number, z: number) => boolean {
  const lines = DRIVES.map(({ line, half }) => ({ line, half, ends: reach(line) }));
  const rails = terrain.railways.map(r => r.points).filter(points => points.some(([e, n]) => e > 0 && e < 200 && n > 280 && n < 700)).map(line => ({ line, ends: reach(line) }));
  return (x, z) => {
    const [e, n] = site(x, z), [u, v] = enToTpr(e, n);
    // The bank between the south lane and the lot east of AVRIL
    if (u > 120 && u < 238 && v < -9 && v > -19) return true;
    return lines.some(({ line, half, ends }) => station(line, ends, e, n)[1] < half + 9) && rails.every(({ line, ends }) => station(line, ends, e, n)[1] > 4.5);
  };
}
