import type { Path, Vec2, WorldData } from "@wc/shared";
import { CANOPY_IDS, enToTpr, platformEdge, tprToEN } from "./transitPlaza";

// Boarding edges run parallel to the platform, including the cross sections
// at the ends of the two approach ramps.
export const waterlooIsland = {
  south: [169.2, 274.2] as Vec2, north: [141.6, 312.6] as Vec2, width: 4.1,
  southToe: [170.84, 270.88] as Vec2, northToe: [125.79, 334.93] as Vec2,
};

export class IslandAccess {
  readonly ramps;
  readonly deck: number;
  private readonly ux: number;
  private readonly un: number;
  private readonly length: number;

  constructor(grade: (e: number, n: number) => number, lift: number) {
    const { south, north, southToe, northToe, width } = waterlooIsland;
    const dx = north[0] - south[0], dn = north[1] - south[1];
    this.length = Math.hypot(dx, dn);
    this.ux = dx / this.length;
    this.un = dn / this.length;
    this.deck = grade(...south) + 0.41;
    const ramp = (toe: Vec2, end: Vec2, sign: number) => {
      const [x, y] = toe;
      const u = end[0] - x, v = end[1] - y;
      const run = u * this.ux + v * this.un;
      const base = grade(x, y) + lift;
      const half = (t: number) => 1.2 + (width / 2 - 1.2) * t;
      const at = (t: number, side: number, inset = 0): Vec2 => {
        const w = (half(t) - inset) * side * sign;
        return [x + t * u - w * this.un, y + t * v + w * this.ux];
      };
      const height = (e: number, n: number) => {
        const t = ((e - x) * this.ux + (n - y) * this.un) / run;
        if (t < 0 || t > 1) return;
        const lateral = (n - y - t * v) * this.ux - (e - x - t * u) * this.un;
        if (Math.abs(lateral) <= half(t)) return base + (this.deck - base) * t;
      };
      return { at, base, height, outline: [at(0, 1), at(0, -1), at(1, -1), at(1, 1)] };
    };
    this.ramps = [ramp(southToe, south, 1), ramp(northToe, north, -1)];
  }

  height(e: number, n: number): number | undefined {
    if (e < 123 || e > 174 || n < 269 || n > 337) return;
    const { south, width } = waterlooIsland;
    const x = e - south[0], y = n - south[1];
    const along = x * this.ux + y * this.un;
    if (along >= 0 && along <= this.length && Math.abs(y * this.ux - x * this.un) <= width / 2) return this.deck;
    return this.ramps[0].height(e, n) ?? this.ramps[1].height(e, n);
  }
}

// The west crossing, two flights and upper walk use the same local frame.
// u runs toward the entrance, v runs south along the facade.
const foot: Vec2 = [218.14, 239.99];
const length = Math.hypot(12.63, 6.53);
const x = 12.63 / length, y = 6.53 / length;
export const e5Point = (u: number, v: number): Vec2 => [foot[0] + u * x + v * y, foot[1] + u * y - v * x];
export const e5HalfWidth = 3.7;
export const e5Rise = 4.18;
export const flights = [[0, 4.55], [7.1, 11.6]] as const;

// Each slab has a constant slope in v. Use identical end heights for
// rendering and walking, including the turn onto the south return walk.
export interface Slab {
  start: number; end: number; left: number; right: number; y0: number; y1: number;
}

export class E5Stair {
  readonly slabs: Slab[] = [];
  readonly top: number;
  constructor(readonly base: number, returnY: number) {
    this.top = base + e5Rise;
    for (const [i, [a, b]] of flights.entries()) {
      const run = (b - a) / 15;
      for (let k = 0; k <= 15; k++) {
        const h = base + e5Rise * (15 * i + Math.min(15, k + 1)) / 30;
        this.slabs.push({
          start: a + k * run, end: k < 15 ? a + (k + 1) * run : i ? length + 0.3 : flights[1][0],
          left: -e5HalfWidth, right: e5HalfWidth, y0: h, y1: h,
        });
      }
    }
    this.slabs.push({ start: 11.6, end: 14, left: e5HalfWidth, right: 40, y0: this.top, y1: returnY });
  }

  height(e: number, n: number): number | undefined {
    if (e < 213 || e > 252 || n < 208 || n > 252) return;
    const u = (e - foot[0]) * x + (n - foot[1]) * y;
    const v = (e - foot[0]) * y - (n - foot[1]) * x;
    for (const s of this.slabs) {
      if (u >= s.start && u <= s.end && v >= s.left && v <= s.right) {
        return s.y0 + (s.y1 - s.y0) * (v - s.left) / (s.right - s.left);
      }
    }
  }
}

// The south apron and its supporting terrain must use the same outline.
export const e7Court: Vec2[] = [
  [270.41, 232.86], [283.91, 239.86], [292.26, 223.97], [318.56, 237.59],
  [321.3, 224.37], [296.36, 210.45], [288.17, 205.88], [275.95, 206.81],
  [268.59, 220.54], [275.14, 223.98],
];

export const e6Doors: { pos: Vec2; normal: Vec2; service?: boolean }[] = [
  { pos: [324.38, 291.54], normal: [-0.885, -0.465] },
  { pos: [349.65, 303.42], normal: [0.886, 0.464] },
  { pos: [342.06, 250.44], normal: [-0.884, -0.467], service: true },
  { pos: [373.36, 268.31], normal: [0.884, 0.467], service: true },
];

// The two restaurants share a straight glazed front behind the patio.
export const diningFront: Vec2[] = [[306.65, 170.17], [313.47, 191.22]];
export const diningDoors: Vec2[] = [[310.23, 181.24], [311.67, 185.68]];

export function withA02Access(world: WorldData): WorldData {
  const paths: Path[] = [];
  const landing = e5Point(12.8, 0);
  const bike = (u: number) => tprToEN(u, -12.24);
  const bikeJoin = bike(19.5);
  const west: Vec2 = [317.12, 287.70];
  const south: Vec2 = [337.9, 248.6];
  const east: Vec2 = [376.79, 270.15];
  const walks = (...points: Vec2[]): Path => ({ kind: "footway", points, width: 2.8 });
  for (const p of world.paths) {
    const [a, b] = p.points;
    if (!b) { paths.push(p); continue; }
    // University Avenue's west walk doubled back to the arterial centre
    // at the rail underpass. Keep the sidewalk on the outside of the bend.
    if (p.kind === "sidewalk" && a[0] === 428.65 && a[1] === 102.56) {
      paths.push({ ...p, points: [...p.points.slice(0, 5), [405.8, 68.2], [397.32, 50.86], [388.96, 32.68]] });
    } else if (p.kind === "cycleway" && a[0] === 95.72 && a[1] === 335.4) {
      // Bend around the west end before reaching the first shelter.
      paths.push({ ...p, points: [...p.points.slice(0, 9), tprToEN(2, -6.4), tprToEN(6, -7.4),
        tprToEN(11, -11.4), bike(13.78), bikeJoin, bike(82.74), ...p.points.slice(13)] });
    } else if (p.kind === "cycleway" && a[0] === 234 && a[1] === 402.54) {
      paths.push({ ...p, points: [...p.points.slice(0, 3), bike(121), bike(209), ...p.points.slice(3)] });
    } else if (p.kind === "cycleway" && a[0] === 222.95 && a[1] === 423.83) {
      // Hold a straight run clear of the north lot until its east corner.
      // The verge needs room to meet the uphill grade towards Phillip.
      paths.push({ ...p, points: [...p.points.slice(0, 3), tprToEN(235, 11.55), ...p.points.slice(3)] });
    } else if (a[0] === 153.6 && a[1] === 363.83) {
      // Meet the west lot at a right angle instead of ending in the grass.
      paths.push({ ...p, points: [bikeJoin, tprToEN(19.5, -16.5)] });
    } else if (a[0] === 250.45 && a[1] === 366) {
      // Wrap the outside of the north lot corner, keeping a full metre off the stalls.
      paths.push({ ...p, points: [a, [247.5, 363.48], [243.15, 361.15], p.points[2]] });
    } else if (a[0] === 256.08 && a[1] === 378.88) {
      // The lab's south entrance faces the east-west service lane.
      // Fit the walk between the test hut and the south wall.
      paths.push(p, { ...walks(a, [266.12, 380.10], [280.55, 387.8], [279.56, 389.65]), width: 2.1 });
    } else if (a[0] === 389.79 && a[1] === 396.48) {
      paths.push({ ...p, width: 3.6 });
    } else if (a[0] === 259.08 && a[1] === 360.49 && b[0] === 264.4) {
      // North service lane and the three ECH loading/dispatch entrances.
      const lane: Vec2 = [294, 379.17], dispatch: Vec2 = [312.4, 389];
      const dock: Vec2 = [301.8, 363.8];
      paths.push({ ...p, sharedWalk: true, points: [a, b, lane, dispatch, ...p.points.slice(2)] },
        walks(lane, dock, [308.25, 357.72]), walks(dock, [305, 347], [310.81, 349.52]),
        walks(dispatch, [317.7, 376.5], [319.55, 373.41]));
    } else if (a[0] === 374.48 && a[1] === 325.34 && b[0] === 313.47) {
      paths.push({ ...p, sharedWalk: true, points: [a, [359.6, 317.7], [344.7, 310.07], b, ...p.points.slice(2)] },
        walks([344.7, 310.07], [341.35, 315.54]), walks([359.6, 317.7], [356.36, 323.64]),
        walks(a, [382.9, 330.1], [381.05, 336.87]));
    } else if (a[0] === 299.13 && a[1] === 286.84 && b[0] === 275.6) {
      paths.push({ ...p, sharedWalk: true, points: [a, [290.85, 301.82], [284.15, 313.94], ...p.points.slice(1)] },
        walks([290.85, 301.82], [299.5, 312.25], [302.59, 313.94]),
        walks([284.15, 313.94], [292.4, 325.32], [295.48, 326.99]));
    } else if (a[0] === 325.02 && a[1] === 175.32 && b[0] === 308.98) {
      const aisle: Vec2 = [322.22, 180.78], patio: Vec2 = [314.55, 182.22];
      paths.push({ ...p, sharedWalk: true, points: [a, aisle, ...p.points.slice(1)] },
        walks(aisle, [318.46, 180.75], patio),
        walks(patio, [312.46, 180.52], diningDoors[0]), walks(patio, [313.9, 184.96], diningDoors[1]));
    } else if (a[0] === 170.84 && a[1] === 270.88) {
      // Continue the station crossing up to the end of the island.
      paths.push({ ...p, points: [waterlooIsland.south, ...p.points] });
    } else if (b[0] === waterlooIsland.northToe[0] && b[1] === waterlooIsland.northToe[1]) {
      paths.push({ ...p, points: [a, b, waterlooIsland.north] });
    } else if (a[0] === 259.27 && b[0] === 262.41) {
      // Paving at the foot of the stair up to the service lane.
      // Further east the walk swings clear of the lab lot's corner.
      const corner = p.points.findIndex(([e]) => e === 426.66);
      const points = p.points.map((q, i): Vec2 => corner < 0 ? q : i === corner ? [428.28, 278.11] : i === corner + 1 ? [432.70, 283.32] : q);
      paths.push({ ...p, points }, { ...walks([359.17, 239.67], [360.51, 237.00]), width: 3.2 });
    } else if (a[0] === 458.76 && a[1] === 254.13) {
      // The mapped lane beside Molly Bloom's ran under its east wall.
      paths.push({ ...p, points: [a, b, [462.12, 289.86], [475.51, 264.50]] });
    } else if (a[0] === 379.72 && b[0] === 365.52) {
      // End the drive inside the service lane, short of the stair.
      paths.push({ ...p, points: [a, [366.09, 235.67]] });
    } else if (a[0] === 365.52 && b[0] === 364.01) {
      paths.push({ ...p, points: [[366.09, 235.67], b] });
    } else if (a[0] === 363.12 && b[0] === 364.01) {
      // No wider than the stair landing it crosses.
      paths.push({ ...p, width: 1.8 });
    } else if (a[0] === 363.12 && b[0] === 361.54) {
      // Down the stair to the paving at its foot, not through the wall.
      paths.push({ ...p, width: 1.5, points: [a, [360.24, 237.54], [359.17, 239.67]] });
    } else if (a[0] === 518.3 && a[1] === 198.99) {
      // Keep the corner shops' walk beside the parking lot, clear of its wall.
      paths.push({ ...p, points: [a, [514.44, 196.92], [515.82, 193.5], [516.53, 189.63], ...p.points.slice(2)] });
    } else if (a[0] === 406.41 && a[1] === 171.93) {
      // The original centreline ran directly along the shop wall.
      paths.push({ ...p, points: [a, b, p.points[2], [391.4, 179.32], [382.85, 196.35], p.points[3]] });
    } else if (a[0] === 270.41 && a[1] === 232.86) {
      // Closed forecourt outlines are surfaces, not walking loops. Keep
      // the links from the service road to the through path to the south.
      paths.push(walks([319.47, 233.18], [321.3, 224.37], [322.19, 220.09]),
        walks([275.95, 206.81], [278.26, 202.34], [262.41, 187.27]));
    } else if ((a[0] === 271.15 && a[1] === 215.94) || (a[0] === 330.25 && a[1] === 229.37)) {
      paths.push({ ...p, sharedWalk: true });
    } else if (a[0] === 226.47 && a[1] === 315.4) {
      paths.push(walks([263.26, 341.33], [271.12, 327.08]));
    } else if (a[0] === foot[0] && a[1] === foot[1]) {
      paths.push({ ...p, points: [foot, landing], width: 7.4 });
    } else if (a[0] === 228.45 && a[1] === 245.32) {
      paths.push(b[0] === 230.77 ? walks(landing, b) :
        { ...p, points: [landing, e5Point(12.8, 40), b], width: 2.4 });
    } else if (a[0] === 216.26 && a[1] === 239.02 && b[0] === foot[0]) {
      paths.push({ ...p, width: 7.4 });
    } else if (a[0] === 346.02 && a[1] === 232.99) {
      // Join the ground walk under the E6 bridge to the existing lab walk.
      paths.push({ ...p, points: [a, b, south, p.points[2], west, p.points[3]] },
        { ...walks(west, e6Doors[0].pos), width: 4.4 }, walks(south, e6Doors[2].pos),
        // From the crossing to E7, and from the accessible bays to E6's walk.
        { ...walks([307.07, 279.00], [319.14, 283.9]), width: 3.2 }, walks([319.12, 269.21], [325.11, 272.30]));
    } else if (a[0] === 377.6 && a[1] === 319.41 && b[0] === 349.65) {
      const landing: Vec2 = [352.6, 305.1];
      paths.push({ ...walks(a, landing, b), width: 4.4 }, walks(landing, [359.5, 304.1], east, e6Doors[3].pos),
        walks(a, [374.48, 325.34]));
    } else if (a[0] === 245.71 && a[1] === 294.28) {
      paths.push({ ...p, width: 4.8 });
    } else {
      paths.push(p);
    }
  }

  // At the plaza shops the surveyed lot zigzags across the through walk.
  // Follow its outside edge, then turn squarely across the end of the walk.
  const parking = world.parking?.map(lot => {
    if (lot.id !== "w194640137") return lot;
    const footprint = lot.footprint.slice();
    const corner = footprint.findIndex(([e, n]) => e === 381.77 && n === 199.59);
    if (corner >= 0) footprint.splice(corner, 3, [380.515, 199.035], [378.231, 204.198]);
    // Leave out the stair and its landing at the back of the service lane.
    const back = footprint.findIndex(([e, n]) => e === 371.99 && n === 243.46);
    if (back >= 0) footprint.splice(back + 1, 0, [364.39, 239.61], [365.04, 238.32], [358.99, 235.25], [358.36, 236.49]);
    // Leave a walk along the west side of the south-east shops.
    return { ...lot, footprint: footprint.map((p): Vec2 =>
      p[0] === 469.23 && p[1] === 161.47 ? [466.82, 160.27] : p[0] === 454.68 && p[1] === 190.06 ? [452.45, 188.95] : p) };
  });

  // Only the upper span projects over the service drive. The raw main part
  // includes its outline too, which otherwise blocks the walk at ground level.
  const buildings = world.buildings.map(b => {
    if (CANOPY_IDS.has(b.id)) {
      // Retain each bay's length, fitting the roof and rear glass between
      // the boarding strip and the verge on both sides of the street.
      const local = b.footprint.map(p => enToTpr(...p));
      const depths = local.map(([, v]) => Math.abs(v));
      const front = Math.min(...depths), depth = Math.max(...depths) - front;
      if (depth < 0.01) return b;
      const footprint = local.map(([u, v]) => {
        const t = (Math.abs(v) - front) / depth;
        return tprToEN(u, Math.sign(v) * (5.1 + t * (platformEdge - 5.3)));
      });
      return { ...b, footprint };
    }
    if (b.id === "w39606053") {
      // The map outline included the projecting canopy as a ground wall.
      return { ...b, footprint: [...b.footprint.slice(0, 2), ...diningFront, ...b.footprint.slice(7)] };
    }
    if (b.id === "w1538000962" && b.parts?.[12]) {
      // Plaza's last part represents the canopy above the shopfronts.
      return { ...b, parts: b.parts.map((p, i) => i === 12 ? { ...p, minHeight: 2.55, height: 3.5 } : p) };
    }
    if (b.id !== "w382735686" || !b.parts?.length) return b;
    const footprint = b.footprint.filter(([e, n]) => !(e > 299.5 && n > 275.5));
    return { ...b, parts: [{ ...b.parts[0], footprint }, ...b.parts.slice(1)] };
  });
  return { ...world, buildings, paths, parking };
}
