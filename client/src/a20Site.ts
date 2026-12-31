import type { ParkingLot, Path, PathKind, PathSurface, Vec2, WaterBody, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { toSite } from "./a05Site";
import type { Court } from "./a14Site";
import { a20Buildings, EAST, FLOOR, WEST } from "./a20Plans";
import { SHORES } from "./a20Shore";
import { pointInRing as inside, ringTest } from "./pavement";
import { ZONES } from "./zones";

// Ground plan of Columbia Lake, the ponds north of it and the west end of Wes Graham Way (A20). The trails, the road and the
// car park are traced from the satellite picture (2026) in local metres east and north. Courts and bays are kept in plot metres.

const OUTLINE = ZONES.get("A20")!;
export const inA20 = (e: number, n: number): boolean => inside(e, n, OUTLINE);
/** Trees and grass inside this outline are planted by A20: its own area, and the lawn with the grove up to the gravel drive. */
const PLANTED: Vec2[] = [[-1093, 905], [-855, 905], [-855, 640], [-848, 600], [-848, 545], [-885, 527], [-880, 512], [-858, 484], [-845, 460], [-835, 437], [-833, 417], [-836, 392], [-843, 361], [-852, 334], [-861, 311], [-870.8, 293.5], [-871, 278], [-870, 265], [-868.5, 252.5], [-848, 206], [-703, 276], [-703, 262], [-1093, 67]];
export const plantsA20 = (e: number, n: number): boolean => inside(e, n, PLANTED);
/** The map ends here in the north. */
const EDGE = 901.9;
const onMap = (ring: Vec2[]): Vec2[] => ring.flatMap((p, i): Vec2[] => {
  const q = ring[(i + 1) % ring.length], a = p[1] - EDGE, b = q[1] - EDGE, t = a / (a - b), cut: Vec2 = [p[0] + (q[0] - p[0]) * t, EDGE];
  return a <= 0 ? b <= 0 ? [p] : [p, cut] : b <= 0 ? [cut] : [];
});
const near = (a: Vec2, b: Vec2, reach = 0.35) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
const L = (...points: Vec2[]): Vec2[] => points.map(p => toSite(...p));
/** Corner of an outline or line, with the radius of its curve. */
type Turn = [e: number, n: number, r?: number];
/** Points with a curve instead of each sharp corner. An open line keeps its ends. */
const eased = (points: Turn[], r: number, open = false): Vec2[] => points.flatMap(([a, b, own = r], i): Vec2[] => {
  const n = points.length, p = points[(i + n - 1) % n], q = points[(i + 1) % n]; if (own <= 0 || open && (!i || i === n - 1)) return [[a, b]];
  const cut = ([u, v]: Turn): Vec2 => { const l = Math.hypot(u - a, v - b), t = Math.min(own, l * 0.48) / l; return [a + (u - a) * t, b + (v - b) * t]; }, from = cut(p), to = cut(q);
  const steps = own > 5 ? 10 : 5; return Array.from({ length: steps + 1 }, (_, k): Vec2 => { const t = k / steps, w = 1 - t; return [w * w * from[0] + 2 * w * t * a + t * t * to[0], w * w * from[1] + 2 * w * t * b + t * t * to[1]]; });
});
/** Paving where ways meet, up to one straight joint across each of them and with a curve in every corner of the lawn. The arms go
 * anticlockwise: a point on the way, half its width and how far the paving reaches along it. */
const fork = (at: Vec2, arms: [to: Vec2, half: number, reach: number][], r: number): Vec2[] => {
  const ways = arms.map(([to, half, reach]) => { const l = Math.hypot(to[0] - at[0], to[1] - at[1]); return { u: (to[0] - at[0]) / l, v: (to[1] - at[1]) / l, half, reach }; });
  return eased(ways.flatMap(({ u, v, half, reach }, i): Turn[] => {
    const next = ways[(i + 1) % ways.length], edge = (side: number): Turn => [at[0] + u * reach - v * half * side, at[1] + v * reach + u * half * side, 0], across = u * next.v - v * next.u;
    // The left edge of this way meets the right edge of the next one. Two ways in one line have no corner
    const t = (next.half + half * (u * next.u + v * next.v)) / across;
    return [edge(-1), edge(1), ...Math.abs(across) < 0.15 ? [] : [[at[0] + u * t - v * half, at[1] + v * t + u * half, r] as Turn]];
  }), r);
};
const round = ([e, n]: Vec2, r: number, count = 40): Vec2[] => Array.from({ length: count }, (_, i): Vec2 => { const t = i / count * Math.PI * 2; return [e + r * Math.cos(t), n + r * Math.sin(t)]; });

// ---- Turning circle and car park ----
/** Wes Graham Way ends in a circle round a lawn with a ring of brick. */
export const CIRCLE: Vec2 = [-917.3, 873.9], CIRCLE_R = 14.1, ISLAND_R = 5.9, LAWN_R = 3.5;
/** Two points on the middle line of Wes Graham Way, and where the drive to the east offices leaves it. */
const WAY: [Vec2, Vec2] = [[-908.3, 878.2], [-886.9, 888.3]], [ALONG, ACROSS] = [0, 1].map(k => (WAY[1][k] - WAY[0][k]) / Math.hypot(WAY[1][0] - WAY[0][0], WAY[1][1] - WAY[0][1]));
/** A point so far from the middle of the circle along that line, and to the left of it. */
const onWay = (far: number, left = 0): Vec2 => [WAY[0][0] + ALONG * (far - 9.975) - ACROSS * left, WAY[0][1] + ACROSS * (far - 9.975) + ALONG * left];
const DRIVE_MOUTH: Vec2 = onWay(26.67);
/** The car park between the offices, with the mouth of its drive, in one outline. */
const OFFICES: Vec2[] = onMap(eased([
  [-1008, 912, 0], [-990.7, 874.5, 0], [-983.9, 859.8, 0], [-977.4, 861.8, 1.5], [-973.4, 861.4, 0], [-967, 857.4, 0], [-966.4, 861.8, 0], [-969, 863.4, 1.5], [-971.3, 866.6, 1], [-966.6, 869, 0], [-971.3, 879, 0],
  [-976.3, 877.1, 1.2], [-978.9, 881.5, 1.2], [-974.8, 885.4, 0], [-987.8, 912, 0],
], 0));
export const A20_LOTS: ParkingLot[] = [
  { id: "a20-offices", footprint: OFFICES, surveyed: true },
  { id: "a20-circle", footprint: round(CIRCLE, CIRCLE_R, 56), holes: [round(CIRCLE, ISLAND_R).reverse()], road: true, surveyed: true },
  // Curves in the kerbs where Wes Graham Way opens into the circle, and where the drive to the east offices leaves it
  { id: "a20-circle-mouth", footprint: eased([-1, 1].flatMap((side): Turn[] => { const corner: Turn[] = [[...onWay(11, 8.8 * side), 0], [...onWay(13.07, 5.3 * side), 1.6], [...onWay(17, 5.3 * side), 0]]; return side < 0 ? corner : corner.reverse(); }), 0), road: true, surveyed: true },
  { id: "a20-drive-mouth", footprint: fork(DRIVE_MOUTH, [[WAY[1], 5.3, 6.5], [[-896.6, 892.2], 3.7, 7.6], [WAY[0], 5.3, 8.2]], 2), road: true, surveyed: true },
];
export const A20_LOT_IDS = new Set(A20_LOTS.map(l => l.id)), A20_ROAD_LOTS = new Set(A20_LOTS.filter(l => l.road).map(l => l.id));
const row = (a: Vec2, b: Vec2, bays: number, deep: Vec2, extra: Partial<BayRow> = {}): BayRow => { const [p, q, r] = [toSite(...a), toSite(...b), toSite(a[0] + deep[0], a[1] + deep[1])]; return { first: p, last: q, bays, depth: [r[0] - p[0], r[1] - p[1]], ...extra }; };
const INTO: Vec2 = [4.75, 2.25], BACK: Vec2 = [-4.75, -2.25];
export const A20_ROWS: BayRow[] = [
  row([-1002.9, 901.3], [-990.4, 874.4], 11, INTO), row([-990.4, 874.4], [-988.2, 869.7], 2, INTO, { hatched: [0, 1] }), row([-988.2, 869.7], [-983.8, 860.3], 3, INTO, { reserved: [0, 1, 2] }),
  row([-982.3, 900.2], [-975.1, 885.6], 6, BACK), row([-971.6, 878.8], [-966.9, 869.1], 3, BACK, { reserved: [0, 1, 2] }),
];

// ---- Entrances ----
export interface Door { b: string; /** Middle of the doorway and the way out, in local metres. */ at: Vec2; out: Vec2; width: number }
export const DOORS: Door[] = [
  { b: WEST, at: [-992.25, 870.65], out: [0.891, 0.453], width: 2.2 }, { b: WEST, at: [-1030.6, 848.7], out: [-0.892, -0.453], width: 1.8 },
  { b: EAST, at: [-960.3, 888.7], out: [0.445, -0.896], width: 1.8 },
];
export const doorPoint = ({ at: [e, n], out: [u, v] }: Door, out = 0, along = 0): Vec2 => [e + u * out - v * along, n + v * out + u * along];
export const doorLevel = (d: Door): number => FLOOR[d.b] - 0.02;

// ---- Courts ----
const BRICK = 0x9a7566, TRAIL = 0x5d666c, GRAVEL = 0xb6aea0, ASPHALT = 0x5c6168;
/** Terraces with tables beside the offices. */
export const PATIO_EAST: Vec2[] = eased([[-966.2, 885.75, 0], [-950.6, 893.5, 0], [-949.4, 890.6, 2], [-951.2, 884, 3], [-953.8, 879.7, 3], [-959.2, 878.2, 3], [-965.4, 879, 3], [-969.8, 883.2, 1.5], [-975.05, 885.95, 0], [-977.2, 890.3, 0], [-968.7, 890.6, 0]], 0);
export const PATIO_WEST: Vec2[] = eased([[-1024.65, 837, 0], [-1034.2, 855.8, 0], [-1036.4, 852.4, 1.5], [-1038.6, 847.7, 2.5], [-1038.6, 842, 2.5], [-1035.7, 836.6, 2.5], [-1031, 834.3, 2], [-1025.4, 834, 1]], 0);
export const COURTS: Court[] = [
  { ring: round(CIRCLE, ISLAND_R).map(p => toSite(...p)), lawns: [round(CIRCLE, LAWN_R, 28).map(p => toSite(...p))], color: BRICK },
  // Before the main door, as far as the walk along the car park
  { ring: L([-996.6, 881.8], [-994.2, 881.8], [-990.75, 874.5], [-983.95, 859.8], [-983.65, 856.7], [-985.45, 857.3], [-987, 861.4], [-988.3, 864.2], [-990.7, 867.7], [-993.6, 873.4], [-996.2, 877]) },
  { ring: L(...PATIO_EAST) }, { ring: L(...PATIO_WEST) },
  // Where the walk round the circle meets the drive to the east offices
  { ring: L(...eased([[-913.2, 890, 0], [-907, 890, 0.8], [-903.8, 891.2, 1], [-901.7, 888.2, 0], [-902.6, 886.4, 0], [-905, 885.1, 0], [-907.7, 884.5, 0], [-910.4, 885.7, 0], [-913.2, 887.6, 0]], 0)) },
  // Wide joints of the trails
  { ring: L([-994, 586.6], [-986, 588], [-979, 591.2], [-975.4, 593.6], [-972.85, 595.55], [-970.78, 593.67], [-972.1, 591.2], [-972.4, 588.8], [-971.4, 586.8], [-969.2, 585.5], [-958.2, 583.8], [-957.8, 580.9], [-976, 583.4], [-994, 583.7]), color: TRAIL },
  { ring: L(...fork([-887.47, 523.37], [[[-824.64, 554.67], 1.4, 8], [[-891.71, 528.58], 1.4, 6], [[-882.67, 516.52], 1.4, 8]], 3)), color: GRAVEL },
  // The trail round the marsh leaves the one round the big pond, and a spur leaves it in turn
  { ring: L(...fork([-993.3, 730.6], [[[-988.9, 728.6], 1.5, 3.1], [[-998.9, 740.25], 1.5, 8], [[-1001, 725], 1.5, 8]], 3.5)), color: ASPHALT },
  { ring: L(...fork([-1048.3, 752.2], [[[-1040.6, 749.4], 1.5, 5.5], [[-1047.8, 762], 1.5, 7], [[-1061.1, 748.3], 1.5, 7]], 3)), color: ASPHALT },
  // The Laurel Trail runs on through the crossing with the trail round the big pond
  { ring: L(...fork([-885.5, 680.54], [[[-854.21, 669.24], 1.4, 5.6], [[-882.87, 685.68], 1.5, 5.6], [[-902.9, 687.9], 1.5, 5.6], [[-890.9, 669.99], 1.4, 5.6]], 1.9)), color: TRAIL },
];
const paving = COURTS.map(({ ring, lawns }) => { const has = ringTest(ring); return (x: number, z: number) => has(x, z) && !lawns?.some(l => inside(x, z, l)); });
export const onCourt = (x: number, z: number): boolean => paving.some(on => on(x, z));

// ---- Routes ----
type Options = { width?: number; surface?: PathSurface; court?: true; name?: string };
const asphalt = { surface: "asphalt", width: 3 } as const, gravel = { surface: "gravel", width: 3 } as const, court = { court: true } as const;
/** Joints that the neighbours use too. */
const CROSS: Vec2 = [-885.5, 680.54], EAST_JOINT: Vec2 = [-812.79, 795.21];
const LOOP: Vec2 = [-993.3, 730.6], OUTLET: Vec2 = [-1011.1, 754.4], TO_OFFICES: Vec2 = [-976.9, 833], FORK: Vec2 = [-998.9, 740.25], SPUR: Vec2 = [-1048.3, 752.2], SEAM: Vec2 = [-1001, 725], SEAM_WEST: Vec2 = [-1035.8, 741];
const FRONT: Vec2 = [-983.6, 854.2];
/** In local metres. */
const ROUTES: [PathKind, Vec2[], Options?][] = [
  // Round the big pond: along its south side, up to the offices, round the turning circle and beside the road, then down its east side
  ["footway", eased([CROSS, [-902.9, 687.9], [-920, 693.6], [-937.1, 699.3], [-950, 705], [-961.4, 711.4], [-977.8, 722.2], [-988.9, 728.6], [...LOOP, 0], FORK, [-1002.2, 744.4], [...OUTLET, 0], [-1017.8, 762.8], [-1024.4, 772.8], [-1030.6, 784.4], [-1039.1, 804.3, 9.2], [-1020, 807.9], [-1007.7, 814.6], [-992.3, 823], [...TO_OFFICES, 0], [-961.5, 840], [-947, 846.8], [-939.2, 850.5], [-930, 855.3], [-923.6, 858.6], [-917.3, 858], [-910.6, 859.5], [-905.1, 863.7], [-902.2, 868.2], [-898.6, 873.6], [-890, 877.8], [-880, 882.2], [-869.2, 886.6], [-850, 895], [-845.01, 897.08], [-839.47, 896.92, 2.6], [-830.93, 890.48, 4.5], [-833.38, 868.77], [-834.22, 850.36], [-831.13, 830], [-824.94, 807.21, 3], [-817.42, 798.03, 3], EAST_JOINT], 1.6, true), asphalt],
  // The loop round the marsh. Its middle part is gravel, and it stops at a bench
  ["footway", [LOOP, SEAM], asphalt],
  ["footway", eased([SEAM, [-1005.5, 721.6], [-1011, 721], [-1022, 724], [-1031, 732], SEAM_WEST], 2.8, true), gravel],
  ["footway", eased([SEAM_WEST, [-1040.6, 749.4], [...SPUR, 0], [-1061.1, 748.3], [-1072.2, 744.4], [-1081.6, 737.8], [-1088, 727.8], [-1090.2, 716.7], [-1090.3, 702.2], [-1090.2, 691.1], [-1089, 680], [-1085.6, 671.4], [-1077.8, 664.6], [-1066.7, 659.4], [-1058.3, 656.1]], 2.5, true), asphalt],
  ["footway", eased([SPUR, [-1047.8, 762], [-1046.6, 770.5], [-1046.6, 776], [-1047.3, 781]], 2, true), asphalt],
  // To the outlet of the big pond
  ["footway", [OUTLET, [-1002.4, 755.7]], { surface: "asphalt", width: 2.6 }], ["footway", [[-1002.4, 755.7], [-990.4, 757.6]], { surface: "gravel", width: 2.6 }],
  // Wes Graham Way, the drive to the car park, and the one to the east offices
  ["service", [...WAY, [-849.7, 905.7]], { name: "Wes Graham Way", width: 10.6 }],
  ["service", eased([[-926, 868.6], [-930.5, 865.4], [-937, 862.1], [-949.5, 857.5], [-957, 856.4], [-963.4, 856.9], [-969.6, 859.8], [-975.5, 865], [-979.3, 872.2]], 2.5, true), { width: 7.7 }], ["service", [[-979.3, 872.2], [-983.9, 881.9], [-996, 907.4]]],
  ["service", eased([DRIVE_MOUTH, [-896.6, 892.2, 0], [-900.4, 896.6], [-913, 907.2]], 2.5, true), { width: 7.4 }],
  // Walks round the offices
  ["footway", [[-1010.2, 911], [-1006.4, 903], [-995.6, 880.2]], { width: 2.2 }], ["footway", [[-995.6, 880.2], [-991, 871.3]], court], ["footway", [[-991, 871.3], [-989.2, 867.4], [-985, 858.4]], court],
  ["footway", [[-985, 858.4], [-984.5, 856.9], FRONT, ...eased([FRONT, [-978.6, 844.6], [-980.5, 838.8], TO_OFFICES], 2.8, true).slice(1, -1), TO_OFFICES], { width: 1.9 }], ["footway", eased([FRONT, [-1008.4, 842.5], [-1023, 835.5], [-1026, 835.1]], 1.4, true), { width: 1.8 }], ["footway", [[-1026, 835.1], [-1031.7, 838.4], [-1032.6, 847.7]], court],
  // From the car park to the circle and on along the drive to the east offices
  ["footway", eased([[-960, 859.4], [-958.6, 861.7, 1], [-946, 868], [-936.2, 874.6], [-934.4, 881.4], [-928.4, 886.9], [-921.8, 889.6], [-917, 890.2], [-912, 888.8]], 3.5, true), { width: 1.8 }], ["footway", [[-912, 888.8], [-904.2, 888.2]], court], ["footway", [[-912, 888.8], [-929.6, 910.1]], { width: 2 }],
  // From the terrace of the east offices to the car park
  ["footway", [[-959.9, 887.7], [-962, 884.6], [-970.4, 886.4], [-977.4, 888.6]], court],
  ["sidewalk", [[-893.6, 894.7], [-878, 902.4], [-868, 907.2]], { width: 1.8 }],
];
/** Mapped paths that are drawn anew, by both ends. */
const REPLACED: [Vec2, Vec2][] = [
  [CROSS, EAST_JOINT], [[-1011.77, 753.37], [-985.48, 757.8]], [[-992.11, 731.37], [-1003.46, 720.25]], [[-1048.19, 751.87], [-1045.94, 778.44]], [[-1034.93, 739.46], [-1061.48, 747.41]], [[-1003.46, 720.25], [-1034.93, 739.46]],
];
/** Mapped trails with their surveyed width and paving. The creek passes below the pond trail in a culvert, so there is no bridge. */
const TRAILS: [Vec2, Vec2, Partial<Path>][] = [
  [[-860.39, 732.13], CROSS, { width: 3 }], [[-855.39, 738.9], [-860.39, 732.13], { width: 3, surface: "asphalt", bridge: undefined }], [EAST_JOINT, [-855.39, 738.9], { width: 3 }],
  [[-975.83, 584.86], [-887.47, 523.37], { width: 2.8 }], [[-887.47, 523.37], [-849.24, 205.11], { width: 2.8 }], [[-849.24, 205.11], [-844.37, 193.82], { width: 2.8 }], [[-871.7, 265.3], [-1031.17, 109.22], { width: 1.2 }],
  // People cross Columbia Street through the gap in its median. No bars are painted there.
  [[-1013.45, 115.88], [-1009.52, 107.16], { kind: "footway", court: true }], [[-1009.03, 103.49], [-1005.28, 95.51], { kind: "footway", court: true }],
];
/** The Laurel Trail has one unbroken pale line down its middle, from the edge of the map to Frank Tompa Drive. */
export const onLakeTrail = (e: number, n: number): boolean => e < -740 && n > 560;

/** The kerb between the turning circle and the trail, which touch each other in the south. */
export function a20Paint(): { quads: [Vec2, Vec2, Vec2, Vec2][]; color: number; lift?: number }[] {
  const at = (r: number, t: number): Vec2 => [CIRCLE[0] + r * Math.cos(t), CIRCLE[1] + r * Math.sin(t)], turn = (i: number) => (-118 + i * 3.5) * Math.PI / 180;
  return [{ color: 0xc6c1b5, lift: 0.02, quads: Array.from({ length: 28 }, (_, i): [Vec2, Vec2, Vec2, Vec2] => [at(CIRCLE_R - 0.3, turn(i)), at(CIRCLE_R - 0.04, turn(i)), at(CIRCLE_R - 0.04, turn(i + 1)), at(CIRCLE_R - 0.3, turn(i + 1))]) }];
}

export function withA20Access(world: WorldData): WorldData {
  const ends = (p: Path, a: Vec2, b: Vec2) => { const u = p.points[0], v = p.points[p.points.length - 1]; return near(u, a) && near(v, b) || near(u, b) && near(v, a); };
  const kept = world.paths.filter(p => !REPLACED.some(([a, b]) => ends(p, a, b))).map((p): Path => { const own = TRAILS.find(([a, b]) => ends(p, a, b)); return own ? { ...p, ...own[2] } : p; });
  const routes = ROUTES.map(([kind, points, options = {}]): Path => ({ kind, ...options, points } as Path));
  const water = (world.water ?? []).map((w): WaterBody => SHORES[w.id] ? { ...w, holes: undefined, ...SHORES[w.id] } : w);
  // Only a ditch among reeds runs from the pipe under the trail to the lake, so it has no water of its own
  const waterways = (world.waterways ?? []).filter(({ points: [a] }) => !near(a, [-1065.53, 622.49]) && !near(a, [-1076.54, 597.63]));
  return { ...world, buildings: a20Buildings(world), paths: [...kept, ...routes], parking: [...(world.parking ?? []), ...A20_LOTS], water, waterways };
}
