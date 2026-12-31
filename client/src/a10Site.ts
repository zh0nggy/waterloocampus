import type { Building, ParkingLot, Path, PathSurface, Vec2, WaterBody, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { plotPoint, type Plot, type Volume } from "./a04Site";
import { joinSidewalk } from "./a05Access";
import { site, toSite } from "./a05Site";
import { pointInRing as inside, ringTest } from "./pavement";

// Seagram East, the KW Granite Club and the north-east of Waterloo Park (A10),
// in local east and north metres. Positions follow the 2026 satellite view,
// checked against the Hanzpo map.

/** Everything between Seagram and the light rail, as far as the east edge of the map. */
export const A10_RING: Vec2[] = [[653, -153], [668, -128.8], [898, 57], [915, 66], [969.4, 109], [969.4, -469], [941.2, -434], [921.8, -410.8], [829, -298.5], [785, -249.7], [752.7, -221.4], [729.5, -202.9], [671, -156.3], [660, -147.4]];
export const EDGE = 968.6;
export const inA10 = ringTest(A10_RING);

// Seagram by metres along its mapped line and metres towards the park. The line
// starts at the crosswalk beside the rail crossing.
const SEAGRAM: Vec2[] = [[672.5, -139.4], [728.6, -94], [741.5, -83.6], [800.1, -36.5], [856, 8.4], [865.3, 15.8], [898.1, 42.2], [903.9, 46.9], [923.5, 62.4], [970.1, 99.3], [991, 116]];
const spans = SEAGRAM.slice(1).map((b, i) => { const a = SEAGRAM[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]); return { a, len, u: [(b[0] - a[0]) / len, (b[1] - a[1]) / len] as Vec2 }; });
export function seagram(s: number, v = 0): Vec2 {
  let i = 0;
  while (i < spans.length - 1 && s > spans[i].len) s -= spans[i++].len;
  const { a, u } = spans[i];
  return [a[0] + u[0] * s + u[1] * v, a[1] + u[1] * s - u[0] * v];
}
/** Metres along and towards the park of the nearest point on Seagram. */
export function onSeagram([e, n]: Vec2): Vec2 {
  let past = 0, best = Infinity, out: Vec2 = [0, 0];
  for (const { a, len, u } of spans) {
    const x = e - a[0], y = n - a[1], s = x * u[0] + y * u[1], t = Math.max(0, Math.min(len, s)), gap = Math.hypot(x - u[0] * t, y - u[1] * t);
    if (gap < best) [best, out] = [gap, [past + s, x * u[1] - y * u[0]]];
    past += len;
  }
  return out;
}
/** The platform between the two tracks beside Seagram, with a ramp at each end. */
export class SeagramStop {
  static readonly from: Vec2 = [666.6, -159.3];
  static readonly to: Vec2 = [722.8, -204.1];
  static readonly half = 2.15;
  static readonly ramp = 3.1;
  /** The Seagram ramp starts this far along the deck and ends at the slanted edge of the sidewalk. */
  static readonly top = 1.34;
  static toe(v: number): number { return -1.74 + 0.177 * v; }
  readonly length = Math.hypot(56.2, 44.8);
  private readonly ends: [number, number];
  private readonly toes: [number, number, number];
  constructor(ground: (e: number, n: number) => number, lift: number) {
    const at = (s: number) => ground(...this.at(s, 0)), { length } = this;
    // One even slope that stays above the ground between its ends
    let high = 0;
    for (let s = 0; s <= length; s += 3) high = Math.max(high, at(s) - at(0) - (at(length) - at(0)) * s / length);
    this.ends = [at(0) + high + 0.41, at(length) + high + 0.41];
    const { half, ramp, toe } = SeagramStop, corner = (v: number) => ground(...this.at(toe(v), v)) + lift;
    this.toes = [corner(-half), corner(half), at(length + ramp) + lift];
  }
  at(s: number, v: number): Vec2 { const [u, w] = [56.2 / this.length, -44.8 / this.length]; return [SeagramStop.from[0] + u * s - w * v, SeagramStop.from[1] + w * s + u * v]; }
  /** Height `s` metres from the Seagram end and `v` to its left. */
  level(s: number, v = 0): number {
    const { ends: [a, b], toes: [l, r, q], length } = this, { half, ramp, top } = SeagramStop, deck = a + (b - a) * top / length, foot = l + (r - l) * (v + half) / (2 * half), toe = SeagramStop.toe(v);
    return s < top ? deck + (foot - deck) * (top - s) / (top - toe) : s > length ? b + (q - b) * (s - length) / ramp : a + (b - a) * s / length;
  }
  height(e: number, n: number): number | undefined {
    const x = e - SeagramStop.from[0], y = n - SeagramStop.from[1], u = 56.2 / this.length, w = -44.8 / this.length, s = x * u + y * w, v = y * u - x * w;
    if (Math.abs(v) > SeagramStop.half || s < SeagramStop.toe(v) || s > this.length + SeagramStop.ramp) return;
    return this.level(s, v);
  }
}
/** This width tells the path builder that the street's lines are drawn with the A10 details. */
export const SEAGRAM_WIDTH = 8.02;
/** The street is wider on the side of the park. Its curbs stand 4 m and this far from the mapped line. */
export const SEAGRAM_CURB = 6.96, SEAGRAM_WALK = 9.2;
export const SEAGRAM_LENGTH = 379;
const parkCurb = (s: number) => { const t = Math.max(0, Math.min(1, (s - 5) / 28)); return 3.98 + (SEAGRAM_CURB - 3.98) * t * t * (3 - 2 * t); };

/** The Granite Club, with u along Seagram and v away from it. */
export const CLUB: Plot = { x: toSite(851.8, -82.5)[0], z: toSite(851.8, -82.5)[1], angle: 0.2262 };
export const club = (u: number, v: number): Vec2 => site(...plotPoint(CLUB, u, v));
/** The big lot beside the club, with u along Seagram and v away from it. */
const LOT: Plot = { x: toSite(740.4, -102.1)[0], z: toSite(740.4, -102.1)[1], angle: 0.2262 };
const big = (u: number, v: number): Vec2 => site(...plotPoint(LOT, u, v));
const small = (u: number, v: number): Vec2 => [699.6 + 0.743 * u + 0.68 * v, -134.6 + 0.669 * u - 0.733 * v];

const LOTS: Record<string, Vec2[]> = {
  // The west lot
  w147359888: [[725.8, -111], [699.6, -134.6], [736.9, -174.8], [761.5, -153.6], [758.3, -150.4], [759.6, -149.3], [757.7, -147.4], [761.9, -143.4], [752.6, -132.9], [749, -135.9], [748.1, -135.9], [747.2, -135.4], [739.5, -126.5], [739.3, -125.6], [739.9, -124.6], [742.6, -121.9], [733.4, -111.4], [730.2, -114.4], [729.4, -114.8], [728.7, -114.4]],
  // The club's lot, with the lane along its west side
  w147359887: [[736.1, -108.4], [770.4, -146.4], [773.4, -147], [776.6, -145], [821.6, -106.6], [850.9, -82.6], [828.5, -55], [815.8, -40.3], [786.5, -64.3], [742.3, -102.6]],
  // Behind the club, as far as the stadium gate
  w1139709019: [[866.8, 3.6], [878.4, 13.2], [887.6, 2.6], [898.4, -9.2], [908.4, -17], [929.6, -9.2], [937.8, 3.2], [949.4, 13], [EDGE, 24.2], [EDGE, -9.6], [957.6, -16.6], [940, -24.7], [930, -27.8], [905.6, -37.2], [900.9, -40.9], [879.1, -15.1], [872.4, -8.2], [866.6, -3.4]],
  "a10-944": [[937.4, 63.4], [946.6, 70], [952.6, 63.2], [944.4, 55.8]],
  "a10-seagram": [...Array.from({ length: 13 }, (_, i): [number, number] => [5 + i * 2.5, parkCurb(5 + i * 2.5)]), ...[80, 160, 236, 249, 291, 301, 323, SEAGRAM_LENGTH].map((s): [number, number] => [s, SEAGRAM_CURB]), ...[SEAGRAM_LENGTH, 323, 301, 291, 249, 236, 160, 80, 20, 5].map((s): [number, number] => [s, 3.4])].map(([s, v]) => seagram(s, v)),
};
export const A10_LOTS = LOTS;
export const A10_LOT_IDS = new Set(Object.keys(LOTS));
/** The wide side of Seagram, in the asphalt of the road. */
export const A10_ROAD_LOTS = new Set(["a10-seagram"]);

/** Bays 2.75 m wide along the line from a to b, which runs along their heads, reaching towards `into`. */
const row = (a: Vec2, b: Vec2, into: Vec2, extra: Partial<BayRow> = {}, deep = 5.2): BayRow => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n: Vec2 = [-(b[1] - a[1]) / len * deep, (b[0] - a[0]) / len * deep], side = Math.sign(n[0] * (into[0] - a[0]) + n[1] * (into[1] - a[1]));
  const [p, q, r] = [a, b, [a[0] + n[0] * side, a[1] + n[1] * side] as Vec2].map(c => toSite(...c));
  return { first: p, last: q, bays: Math.max(1, Math.round(len / 2.75)), depth: [r[0] - p[0], r[1] - p[1]], ...extra };
};
const pair = (a: Vec2, b: Vec2, one: Vec2, other: Vec2): BayRow[] => [row(a, b, one), row(a, b, other)];
export const A10_ROWS: BayRow[] = [
  // West lot
  row(small(1.6, 0.4), small(29.1, 0.4), small(10, 6), { reserved: [4, 5, 6] }),
  ...[18.5, 36.7].flatMap(v => pair(small(6.2, v), small(25.5, v), small(6.2, v - 5), small(6.2, v + 5))),
  row(small(39.8, 35.2), small(39.8, 48.6), small(34, 38)), row(small(1.6, 54.3), small(31.9, 54.3), small(3, 49)),
  // The club's lot: five double rows and one along the wall
  ...[5.8, 22.6, 40.8, 59.2, 77.6].flatMap(u => pair(big(u, 4.6), big(u, 45.9), big(u - 5, 4.6), big(u + 5, 4.6))),
  row(big(96.4, 6), big(96.4, 49.9), big(90, 10), { hatched: [0, 1, 6] }),
  // Behind the club
  row(club(63.9, -33.6), club(63.9, -22.6), club(69, -30)), row([888.7, 1.8], [898.2, -8.6], [890, -8]), row([909.8, -16.2], [928.4, -9.4], [915, -22]),
  row([938.6, 3.4], [949, 12.2], [946, 2]), row([950.6, 13.2], [967, 22.2], [960, 10]), ...pair([941.6, -2.6], [951.2, -12.4], [936, -8], [956, -2]), row([931, -26.9], [938.6, -24.4], [933, -18]),
  row([946.4, 69.2], [951.4, 63.2], [943, 63]),
];

/** Lanes as [width, ...points]. The first point lies on the street. */
export const A10_DRIVES: [number, ...Vec2[]][] = [
  [7, [728.6, -94], [738.9, -105.6]], [6.4, [738.6, -131.6], [755, -117]], [7, [800.1, -36.5], [806.6, -44.4], [811.6, -50.6]],
  [8.4, [865.3, 15.8], [874.2, 5.4]], [4.8, [934.4, 71.2], [940.6, 65.2]], [3.4, [901.4, 44.9], [909.6, 34.4], [917.4, 19.4]],
];

type Walk = [width: number, surface: PathSurface, ...points: Vec2[]];
/** Walks and trails. Ends beside a public sidewalk join it. */
export const A10_WALKS: Walk[] = [
  // The club's front door and the staff doors at its east end
  [2.4, "concrete", club(12.9, -47.6), club(12.9, -53.4)], [1.8, "concrete", club(12.9, -53.4), club(12.9, -59)], [2, "concrete", club(12.9, -53.4), club(-1.6, -53.4)],
  [3, "concrete", club(52.4, -45.6), club(63.6, -45.6)],
  // From the lots to the trails and the north diamond
  [1.8, "concrete", [682.6, -140], [692.1, -140.8], [704.6, -140]],
  [4.4, "asphalt", [773.6, -145.4], [776.2, -150.9], [776.9, -157.4], [776.7, -169.7], [774.7, -182.2], [769.7, -198.2]],
  [2, "gravel", [849.4, -84.4], [857, -97], [872, -119.4]],
  // The wide trail to the playground, and the link that cuts its corner
  [4.2, "asphalt", [934.2, -224.7], [931.6, -240], [928.4, -252], [926.8, -272], [926.6, -290], [928.8, -308], [933.4, -324], [940.4, -338], [949, -347.6], [958.4, -353.4], [969, -359.4]],
  [2.8, "asphalt", [897.7, -245.3], [910.6, -258.4], [926.8, -272]], [2.8, "asphalt", [910.6, -258.4], [911.4, -265], [907.8, -279]],
  // Round the farm and the playground
  [4.4, "asphalt", [901.6, -360.4], [908.4, -356.4], [919.4, -353.8]], [3.2, "asphalt", [925.82, -389.39], [930.8, -384.4], [938, -382.4], [947, -382.6], [959.4, -385.4]],
  [2.2, "asphalt", ...Array.from({ length: 19 }, (_, i): Vec2 => { const a = Math.PI * (0.235 + 1.53 * i / 18); return [965.4 + 6.1 * Math.cos(a), -387.4 + 6.1 * Math.sin(a)]; })],
  [2.4, "asphalt", [961.4, -392], [959.8, -398.6], [962.4, -406], [969, -411.4]],
];

/** Paths worn into the grass, as [half width, ...points]. */
export const A10_TRACKS: [number, ...Vec2[]][] = [
  [0.75, [743.6, -163.2], [750.4, -172.6], [755, -179.4], [758.2, -185.6], [762.2, -192.4]],
  [0.8, [907.8, -279.4], [907.6, -290], [909.2, -302], [911, -309], [918, -320], [925, -328.4], [931.4, -341], [936.8, -353.4]],
  [0.7, [911, -309], [897, -310.2], [890.4, -309.8], [891.8, -318], [897, -329], [905, -340.6], [912.4, -347.6], [916, -352]],
  [1, [921.4, -353.6], [927, -352.2], [938, -353.6], [947, -350.4], [950.4, -349]], [0.9, [925.2, -353], [927, -365], [928.2, -375], [930.4, -382.4]],
];
export const onTrack = (e: number, n: number, pad = 0.3): boolean => A10_TRACKS.some(([half, ...line]) => line.slice(1).some((b, i) => {
  const a = line[i], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((e - a[0]) * u + (n - a[1]) * v) / (u * u + v * v)));
  return Math.hypot(e - a[0] - t * u, n - a[1] - t * v) < half + pad;
}));

/** Trails of the map with the width and surface that the reference shows, by their first point. */
const SURFACED: [Vec2, number, PathSurface?][] = [
  [[784.7, -230.4], 3.7], [[1031.6, -511.5], 3.7, "asphalt"], [[960.9, -479.5], 3.6, "gravel"], [[813.1, -315.9], 3.9, "gravel"], [[751.4, -255.4], 3, "gravel"],
  [[976.4, -193.6], 3, "asphalt"], [[682.6, -140], 3, "asphalt"], [[726.5, -188.1], 2.4, "asphalt"],
];
const near = (a: Vec2, b: Vec2, reach = 0.6) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
const both = (pts: Vec2[], a: Vec2, b: Vec2) => near(pts[0], a) && near(pts[pts.length - 1], b);
/** First and last points of the mapped aisles and walks that the layout above replaces. */
const REPLACED: [Vec2, Vec2][] = [
  [[796, -121.7], [765.9, -84.7]], [[729.5, -121.9], [709.4, -139.7]], [[773.5, -143.9], [728.6, -94]], [[773.5, -143.9], [769.7, -198.2]], [[811.7, -109.1], [781.6, -72.1]], [[783.1, -132], [753, -95]],
  [[709.4, -139.7], [729.5, -121.9]], [[840.5, -86], [810.4, -49]], [[840.5, -86], [771.8, -142]], [[824.7, -98.7], [794.6, -61.6]], [[739.4, -106], [810.4, -49]], [[740.7, -134.4], [754.2, -122.5]], [[800.1, -36.5], [810.4, -49]],
  [[682.6, -140], [709.4, -139.7]], [[742.8, -160.7], [763.5, -195.8]], [[897.7, -245.3], [844.1, -253.4]],
];

/** Ends where a wide trail narrows to the half width of the one it runs on into. */
export const NARROWED: [Vec2, number][] = [[[751.37, -255.44], 1.5], [[402.45, -61.60], 1]];

/** Where the south sidewalk of Seagram reaches the wide mouth of the lot beside the club, and its point inside. */
export const LOT_MOUTH: [Vec2, Vec2] = [[875.35, 12.08], [872.232475664028, 9.569961800231905]];

/** Buildings that the map does not have, or has in another shape, as boxes above their floor in their own frame. */
export interface A10Plan { plot: Plot; floor: number; volumes: Volume[] }
const facing = ([e, n]: Vec2, angle = 0.2262): Plot => { const [x, z] = toSite(e, n); return { x, z, angle }; };
export const HOMES = {
  "a10-901": { plot: facing([898.6, 10.2]), floor: 1.55, volumes: [[-5.6, -5.6, 5.6, 5.6, -1, 3]] }, "a10-907": { plot: facing([908.4, 20.6]), floor: 1.92, volumes: [[-6.3, -4.6, 6.3, 4.6, -1, 3]] },
  "a10-913": { plot: facing([919.8, 31.2]), floor: 2.02, volumes: [[-5.3, -4.8, 5.3, 4.8, -1, 3.1]] }, "a10-919": { plot: facing([934.8, 38.8]), floor: 2.55, volumes: [[-6, -3.6, 6, 3.6, -1, 2.8]] },
  "a10-shed-1": { plot: facing([921.4, 15.6]), floor: 1.75, volumes: [[-3, -3, 3, 3, -0.8, 2.4]] }, "a10-shed-2": { plot: facing([932.4, 26.4]), floor: 2.25, volumes: [[-4, -3, 4, 3, -0.8, 2.5]] },
  "a10-925": { plot: facing([954.6, 47]), floor: 3, volumes: [[-9, -7.6, 9, 7.6, -1, 6.2]] },
} satisfies Record<string, A10Plan>;
export const FARM: A10Plan = { plot: facing([916.3, -361.8], -0.075), floor: -4, volumes: [[-5.4, -3.8, 5.4, 3.8, -1.2, 2.5]] };
export const A10_PLANS: Record<string, A10Plan> = {
  ...HOMES, "a10-farm": FARM, "a10-farm-shed": { plot: facing([920.8, -370.2], 0.46), floor: -4.1, volumes: [[-2.3, -1.9, 2.3, 1.9, -0.8, 2.1]] }, "a10-kiosk": { plot: facing([868.2, -95.4]), floor: -1.35, volumes: [[-2, -2, 2, 2, -1.2, 2.6]] },
};
/** The club's walls: rink, front, east wing and the rooms behind, in the frame of `club`. */
export const CLUB_FLOOR = 0.62, CLUB_RINK: [number, number, number, number] = [0, -35.4, 63.4, 0];
export const CLUB_FRONT: Vec2[] = [[1.5, -35.4], [1.5, -48.7], [8.5, -48.7], [8.5, -46.9], [14.8, -46.9], [14.8, -50.3], [20.7, -50.3], [20.7, -47.2], [32.2, -47.2], [32.2, -48.9], [49.8, -48.9], [49.8, -35.4]];
export const CLUB_REAR: Vec2[] = [[32.5, 0], [32.5, 9], [36, 10.2], [43.8, 11.8], [55, 8.6], [55.6, 0]];
const CLUB_RING: Vec2[] = [[0, 0], [0, -35.4], ...CLUB_FRONT.slice(0, -1), [49.8, -43.9], [62.1, -43.9], [62.1, -35.4], [63.4, -35.4], [63.4, 0], ...[...CLUB_REAR].reverse()];
/** The white air dome of the tennis club, cut off at the edge of the map. */
export const DOME = { from: [923, -38] as Vec2, to: [974, -140] as Vec2, half: 15.8, height: 11.1 };
const along = [(DOME.to[0] - DOME.from[0]) / 114.04, (DOME.to[1] - DOME.from[1]) / 114.04];
export const DOME_RING: Vec2[] = (() => {
  const at = (s: number, w: number): Vec2 => [DOME.from[0] + along[0] * s - along[1] * w, DOME.from[1] + along[1] * s + along[0] * w], [a, b, c] = [at(0, -DOME.half), at(114.04, -DOME.half), at(0, DOME.half)];
  const cut = (EDGE - c[0]) / along[0];
  return [a, b, [EDGE, b[1] + (EDGE - b[0]) * 0.5], [EDGE, c[1] + along[1] * cut], c];
})();
export const A10_BUILDINGS = new Set(["w151955106", "a10-dome", "a10-field-house", ...Object.keys(A10_PLANS)]);
export const FIELD_HOUSE: Vec2[] = [[959.6, -22.4], [962.8, -30], [EDGE, -27.6], [EDGE, -18.6]];
/** Two small open shelters that the map has as houses. */
export const SHELTERS: Vec2[] = [[825.6, -258.4], [846.2, -282.2]];

/** A ball diamond by its home plate and the way to its middle, with its level. */
export interface Diamond { home: Vec2; way: Vec2; level: number }
const unit = (x: number, y: number): Vec2 => [x / Math.hypot(x, y), y / Math.hypot(x, y)];
export const DIAMONDS: Diamond[] = [{ home: [846, -248], way: unit(0.02, 1), level: -1.85 }, { home: [897, -104], way: unit(-0.288, -0.957), level: -1.6 }];
/** A point in the field, with u to the right and v ahead, seen from home. */
export const fieldPoint = ({ home, way }: Diamond, u: number, v: number): Vec2 => [home[0] + way[1] * u + way[0] * v, home[1] - way[0] * u + way[1] * v];
export const FENCE: Vec2[] = [[-17.6, 10.6], [-50.2, 46], [-44, 53], [-37, 59.4], [-26, 65.4], [-14, 69], [-1, 70.6], [10, 69.8], [21, 68], [35, 63], [47, 56], [55, 48.4], [19, 10.6]];
/** The fence, the dugouts and the ground behind home plate. */
export const FIELD_PAD: Vec2[] = [...FENCE.slice(1, -1), [22, 9], [15.6, -8], [6, -10.6], [-6, -10.6], [-15, -8], [-21, 9]];
/** The old arm of Laurel Creek, a pond that the map data only has as a thin stream. In plot metres. */
export const OLD_ARM: Vec2[] = [[541, 682], [547, 684], [553, 690], [558, 694], [561, 702], [564, 709], [569, 714], [573, 721], [577, 730], [571, 731], [562, 727], [553, 723], [546, 717], [540, 709], [537.5, 699], [538, 688]];
export const SOCCER: Vec2[] = [[645, -198.6], [622.4, -229], [684, -275], [719, -231.6], [680.6, -199.4]];
export const PLAYGROUND: Vec2[] = [[950.6, -361.6], [956, -357], [EDGE, -363], [EDGE, -377.4], [962, -380.4], [951, -378.6], [947.8, -371]];

/** Paths end where they reach the bare ground round a diamond. */
const PADS = DIAMONDS.map(d => FIELD_PAD.map(p => fieldPoint(d, ...p)));
function endAtPad(points: Vec2[]): Vec2[] {
  const pad = PADS.find(ring => inside(...points[points.length - 1], ring));
  if (!pad) return points;
  const line = [...points];
  while (line.length > 1 && inside(...line[line.length - 2], pad)) line.pop();
  if (line.length < 2) return points;
  let out = line[line.length - 2], within = line[line.length - 1];
  for (let i = 0; i < 12; i++) { const mid: Vec2 = [(out[0] + within[0]) / 2, (out[1] + within[1]) / 2]; if (inside(...mid, pad)) within = mid; else out = mid; }
  return [...line.slice(0, -1), within];
}

export function withA10Access(source: WorldData): WorldData {
  const world = { ...source };
  const joins: Vec2[] = [];
  const kerbside: Vec2[] = [[36, SEAGRAM_WALK], ...[120, 200, 236, 249, 291, 301, 323, 392].map(s => [s, SEAGRAM_WALK])].map(([s, v]) => seagram(s, v));
  // It has a point at the edge of the lot's mouth, where its paving stops.
  const mouth = kerbside.findIndex(q => Math.hypot(q[0] - LOT_MOUTH[1][0], q[1] - LOT_MOUTH[1][1]) < 0.05);
  const curbside = [...kerbside.slice(0, mouth + 1), LOT_MOUTH[0], ...kerbside.slice(mouth + 1)];
  const paths = world.paths.flatMap((p): Path[] => {
    const pts = p.points, first = pts[0];
    // The lane behind the club is part of its lot
    if (REPLACED.some(([a, b]) => both(pts, a, b)) || p.kind === "service" && near(first, [865.3, 15.8])) return [];
    if (p.kind === "road" && pts.some(q => near(q, SEAGRAM[0]))) {
      const i = pts.findIndex(q => near(q, SEAGRAM[0]));
      return [{ ...p, points: pts.slice(0, i + 1) }, { ...p, points: pts.slice(i), width: SEAGRAM_WIDTH }];
    }
    if (p.kind === "road" && pts.length < 5 && pts.every(q => { const [s, v] = onSeagram(q); return s > 280 && Math.abs(v) < 1.5; })) return [{ ...p, width: SEAGRAM_WIDTH }];
    // The south sidewalk stands clear of the wider street.
    if (p.kind === "sidewalk" && pts.some(q => near(q, [682.6, -140])) && pts.length > 4) return [{ ...p, points: near(first, [682.6, -140]) ? [first, ...curbside] : [...[...curbside].reverse(), pts[pts.length - 1]] }];
    // The path behind the south diamond ends at the gate beside the dugout.
    if (near(first, [844.1, -253.4]) && pts.length > 4) return [{ ...p, width: 3.2, surface: "asphalt", points: endAtPad([...pts.filter(([e]) => e < 822.5).reverse(), [824.4, -239.2]]) }];
    // The north sidewalk and the walk of the last house run on to the edge of the map.
    if (p.kind === "sidewalk" && pts.length > 1 && near(pts[pts.length - 1], [966, 103.5])) return [{ ...p, points: [...pts, [973.2, 109.2]] }];
    if (p.kind === "footway" && near(pts[pts.length - 1], [967.6, 114.5])) return [{ ...p, points: [...pts, [973.6, 118.7]] }];
    const [, width, surface] = SURFACED.find(([q]) => near(first, q)) ?? [];
    return [width && pts.length > 1 ? { ...p, width, surface: surface ?? p.surface } : p];
  });
  const sidewalks = paths.filter(p => p.kind === "sidewalk");
  /** Ends that stop beside a public sidewalk move onto its centreline. */
  const snap = (p: Vec2): Vec2 => {
    let best = 2.4, to = p;
    for (const { points } of sidewalks) for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], u = b[0] - a[0], v = b[1] - a[1], l = u * u + v * v, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / l)) : 0, q: Vec2 = [a[0] + t * u, a[1] + t * v];
      const gap = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (gap < best) [best, to] = [gap, q];
    }
    if (to !== p) joins.push(to);
    return to;
  };
  const extra: Path[] = A10_DRIVES.map(([width, ...points]) => ({ kind: "service", width, points }));
  for (const [width, surface, ...points] of A10_WALKS) extra.push({ kind: "footway", width, points: endAtPad([snap(points[0]), ...points.slice(1, -1), snap(points[points.length - 1])]), ...(surface === "concrete" ? {} : { surface }) });

  const boxes = ({ plot, volumes }: A10Plan) => volumes.map(([l, t, r, b]) => ([[l, t], [l, b], [r, b], [r, t]] as Vec2[]).map(([u, v]) => site(...plotPoint(plot, u, v))));
  const buildings = world.buildings.filter(b => b.id !== "w709513133" && b.id !== "w724631730").map((b): Building => b.id === "w151955106" ? { ...b, footprint: CLUB_RING.map(([u, v]) => club(u, v)), height: 6.1, holes: undefined, parts: undefined } : b);
  for (const [id, plan] of Object.entries(A10_PLANS)) buildings.push({ id, footprint: boxes(plan)[0], height: plan.volumes[0][5] } as Building);
  buildings.push({ id: "a10-dome", footprint: DOME_RING, height: DOME.height } as Building, { id: "a10-field-house", footprint: FIELD_HOUSE, height: 4.6 } as Building);

  const parking: ParkingLot[] = (world.parking ?? []).filter(l => !A10_LOT_IDS.has(l.id) && l.id !== "w709513125");
  for (const [id, footprint] of Object.entries(LOTS)) parking.push({ ...(world.parking ?? []).find(l => l.id === id), id, footprint, holes: undefined, surveyed: true, ...(A10_ROAD_LOTS.has(id) ? { road: true } : {}) } as ParkingLot);
  // A ditch beside the tracks that neither the satellite view nor the Hanzpo map shows as open water
  const waterways = world.waterways?.filter(({ points }) => !near(points[0], [747, -202], 1.5) && !near(points[0], [768, -225], 1.5))
    // In Waterloo Park, Laurel Creek is eight metres wide on the satellite picture, twice as wide as further up
    .map(w => !w.tunnel && !near(w.points[0], site(565, 659.9), 1.5) && w.points.every(p => { const [x, z] = toSite(...p); return x > -50 && z > 590; }) ? { ...w, kind: "river" as const } : w);
  const water: WaterBody[] = [...(world.water ?? []), { id: "a10-old-arm", footprint: OLD_ARM.map(p => site(...p)).reverse() }];
  return { ...world, buildings, parking, water, waterways, paths: [...paths.map(p => p.kind === "sidewalk" ? joinSidewalk(p, joins) : p), ...extra] };
}

// Each lot is one gently tilted plane.
export const plane = (e0: number, n0: number, h: number, east: number, north: number) => (x: number, z: number): number => { const [e, n] = site(x, z); return h + (e - e0) * east + (n - n0) * north; };
export const A10_LEVELS: Record<string, (x: number, z: number) => number> = {
  w147359887: plane(796, -93, -1.11, 0.001, 0.0214), w147359888: plane(698.7, -133.8, -1.27, -0.0123, 0.0285), w1139709019: plane(915, -12, 1.12, 0.0135, 0.009), "a10-944": plane(945, 63, 2.64, 0.02, 0.01),
};
