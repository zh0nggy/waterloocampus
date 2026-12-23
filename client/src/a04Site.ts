import type { Building, BuildingPart, ParkingLot, Path, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { joinSidewalk } from "./a05Access";
import { along, type GradeZone } from "./a05Grade";
import { site, toSite, type FlightSpec } from "./a05Site";
import { columbiaGrade } from "./a06Site";
import type { Terrain } from "./terrain";

// North side of Columbia from the railway to Batavia (A04). Everything is in
// site metres, x increasing east along Columbia and z increasing south.
// Building plans, paving and rows of stalls follow hand measurements of the
// Hanzpo scene. FleetComplete and Lakes Software follow Street View.

type Rect = [left: number, north: number, right: number, south: number];
const box = ([l, t, r, b]: Rect): Vec2[] => [[l, t], [l, b], [r, b], [r, t]];
export const inA04 = (e: number, n: number): boolean => {
  const [x, z] = toSite(e, n);
  return z < -447.5 && x > 336 && x < 1010;
};

/** A building with its own bearing: u runs along the front, v away from the viewer is negative. */
export interface Plot { x: number; z: number; angle: number }
export const plotPoint = ({ x, z, angle }: Plot, u: number, v: number): Vec2 => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return [x + c * u + s * v, z - s * u + c * v];
};
const straight: Plot = { x: 0, z: 0, angle: 0 };
/** Volumes of each building as [left, north, right, south, base, top] above its floor, in its own frame. */
export type Volume = [...Rect, number, number];
export interface Plan { plot: Plot; floor: number; volumes: Volume[]; ring?: Vec2[];
  /** Keep the outline from the map. */
  mapped?: boolean }

/** FleetComplete and Lakes Software stand about 7 degrees off the street grid. */
export const FLEET: Plot = { x: 340.4, z: -498.9, angle: -0.137 }, LAKES: Plot = { x: 408.2, z: -501.3, angle: -0.1225 };
const HUB = 8.75;
/** The pedestrian street and the terrace behind the Hub stand a storey above Columbia. */
export const HUB_COURT = 10.75;
export const PLANS: Record<string, Plan> = {
  // FleetComplete: four storeys over a wider ground floor with two open porches
  w133938873: { plot: FLEET, floor: 5.45, mapped: true, volumes: [[-2, -34.4, 35.8, -5.3, -0.7, 15], [0.3, -5.3, 13, 0, -0.7, 5.1], [13, -5.3, 23.1, 0, 3.3, 5.1],
    [10.5, -43, 44.5, -34.4, -0.7, 5.1], [35.8, -34.4, 44.5, -30.2, -0.7, 5.1], [35.8, -30.2, 44.5, -22.1, 3.3, 5.1]] },
  w43325860: { plot: LAKES, floor: 5.2, mapped: true, volumes: [[0, -24.2, 41.6, 0, 0, 5.5], [5.6, -79.3, 33.4, -24.2, 0, 4.9], [-0.2, -93.9, 33.2, -79.3, 0, 5.5]] },
  // Ford's offices and the plant room beside them, as far as the border of the map
  "a04-ford": { plot: LAKES, floor: 7.75, ring: ([[-38.5, -241.5], [-38.5, -204.5], [-7.5, -204.5], [-7.5, -202], [4.5, -202], [4.5, -214.5], [0.3, -214.5], [0.3, -232.5], [-12, -232.5], [-12, -237], [-25, -237], [-25, -241.5]] as Vec2[]).map(([u, v]) => plotPoint(LAKES, u, v)),
    volumes: [[-38.5, -241.5, -25, -204.5, -0.6, 17.5], [-25, -237, -12, -204.5, -0.6, 17.5], [-12, -232.5, 0.3, -204.5, -0.6, 17.5], [-7.5, -214.5, 4.5, -202, -0.6, 20.5]] },
  "a04-plant": { plot: LAKES, floor: 7.6, ring: ([[16.5, -223.5], [16.5, -214], [44, -214], [44, -217.3], [35, -217.3], [35, -220.5], [26, -220.5], [26, -223.5]] as Vec2[]).map(([u, v]) => plotPoint(LAKES, u, v)),
    volumes: [[16.5, -223.5, 26, -214, -0.8, 6.5], [26, -220.5, 35, -214, -0.8, 6.5], [35, -217.3, 44, -214, -0.8, 6.5]] },
  // 160 Columbia: the shop in front and the long workshop behind it
  w43325861: { plot: straight, floor: 5.75, volumes: [[464.41, -489, 487.19, -469.13, -0.4, 5.3], [469.3, -530.4, 487.19, -489, -0.4, 5.2]] },
  // 156 Columbia
  w43325855: { plot: straight, floor: 6.55, ring: [[526.4, -479.3], [526.4, -467.1], [537.7, -467.1], [537.7, -467.5], [566.3, -467.5], [566.3, -494.25], [567.7, -494.25], [567.7, -553.4], [522.4, -553.4], [522.4, -494.25], [529.5, -494.25], [529.5, -479.3]],
    volumes: [[529.5, -494.25, 566.3, -470.4, -0.6, 7.6], [536.1, -470.4, 566.3, -467.5, -0.6, 7.6], [522.4, -553.4, 567.7, -494.25, -0.8, 5.7],
      [526.4, -479.3, 537.7, -467.1, 6.7, 7.9], [526.4, -470.4, 527.75, -467.1, -0.6, 6.7], [526.4, -479.3, 527.75, -477.9, -0.6, 6.7]] },
  // 368 Phillip
  w133938886: { plot: straight, floor: 6.5, ring: [[612.15, -542.4], [612.15, -525.13], [639.3, -525.13], [639.3, -507.76], [656.6, -507.76], [656.6, -542.4]],
    volumes: [[612.15, -542.4, 656.6, -525.13, 0, 5.3], [639.3, -525.13, 656.6, -507.76, 0, 5.3]] },
  // 140 Columbia
  w170098021: { plot: straight, floor: 7.08, volumes: [[666, -491.5, 719, -472.4, -0.5, 17.4], [666, -472.4, 692.4, -464.5, -0.5, 17.4], [710.2, -472.4, 719, -464.5, -0.5, 17.4], [692.4, -472.4, 710.2, -463.4, 3.65, 17.4],
    [671.2, -485.1, 712.9, -476.8, 17.4, 19.6]], ring: box([666, -491.5, 719, -464.5]) },
  // Shell: car wash, canopy and shop
  w133938885: { plot: straight, floor: 6.35, ring: box([613.6, -498.9, 636.5, -490.8]), volumes: [[613.6, -498.9, 636.5, -496.2, -0.3, 3.75], [613.6, -491.7, 636.5, -490.8, -0.3, 3.75], [613.6, -496.2, 636.5, -491.7, 2.95, 3.75]] },
  w133938882: { plot: straight, floor: 6.35, volumes: [[621.7, -477.7, 645.2, -470.4, 4.75, 5.75]] },
  w133938883: { plot: straight, floor: 6.35, volumes: [[611.96, -475.28, 617.4, -463.33, -0.3, 3.8]] },
  // 134B and 134A
  w133938877: { plot: straight, floor: 8.1, ring: box([738.6, -510.4, 749.9, -467.9]), volumes: [[738.6, -510.4, 747.85, -467.9, -1, 9.9], [747.85, -472.15, 749.9, -467.9, -1, 9.9], [747.85, -498.8, 749.9, -495.8, -1, 9.9]] },
  w133938879: { plot: straight, floor: 8.4, ring: box([770.6, -511.2, 781.85, -468.7]), volumes: [[772.65, -511.2, 781.85, -468.7, -1, 9.9], [770.6, -472.95, 772.65, -468.7, -1, 9.9], [770.6, -499.6, 772.65, -496.6, -1, 9.9]] },
  // Columbia Hub, with the covered passage through its middle
  w693974822: { plot: straight, floor: HUB, volumes: [
    [802.5, -484.3, 822.8, -463.4, 0, 9.1], [831.1, -484.3, 841.3, -463.4, 0, 9.1], [822.8, -484.3, 831.1, -463.4, 4.2, 9.1],
    [802.5, -484.3, 823.7, -463.4, 9.1, 26.9], [823.7, -484.3, 841.3, -463.4, 9.1, 21.1]] },
  // Garage gate and store behind it
  "a04-hub-store": { plot: straight, floor: 9.3, ring: [[802.7, -504.4], [802.7, -500.9], [809.5, -494.1], [810, -494.1], [810, -484.4], [815.3, -484.4], [815.3, -504.4]],
    volumes: [[809.5, -504.4, 815.3, -494.1, -0.5, 7.1], [802.7, -504.4, 809.5, -500.9, -0.5, 7.1], [806.1, -500.9, 809.5, -497.5, -0.5, 7.1], [810, -494.1, 815.3, -484.4, -0.6, 4.3]] },
  // West tower, its podium and the block opposite, as far as the border of the map
  "a04-130-9": { plot: straight, floor: HUB_COURT, ring: [[801.3, -544], [801.3, -523.4], [855.5, -523.4], [839.6, -531.4], [815, -543.5]],
    volumes: [[801.3, -543.5, 815, -523.4, -1.4, 10.2], [815, -534, 834, -523.4, -1.4, 10.2], [834, -528.5, 845, -523.4, -1.4, 10.2], [845, -525.5, 851, -523.4, -1.4, 10.2], [801.7, -539, 822.9, -523.8, 10.2, 42.8], [822.9, -531.4, 839.6, -523.8, 10.2, 19.7]] },
  "a04-130-2": { plot: straight, floor: HUB_COURT + 0.2, ring: [[834.3, -505], [834.3, -493.4], [898, -493.4], [898, -502.2], [892.3, -505]],
    volumes: [[834.3, -505, 892.3, -493.4, -1.8, 19.7], [892.3, -502.2, 898, -493.4, -1.8, 19.7]] },
  // The older homes and walk-ups east to Batavia
  "a04-122": { plot: { x: 859.62, z: -460.37, angle: 0.006 }, floor: 10.3, volumes: [[-4.9, -13.4, 4.65, -0.1, -1, 2.75]] },
  "a04-122-garage": { plot: { x: 859.62, z: -460.37, angle: 0.006 }, floor: 10, volumes: [[5.7, -15.4, 9.55, -7.9, 0, 3.1]] },
  "a04-120": { plot: { x: 878.7, z: -464.39, angle: 0.107 }, floor: 11, volumes: [[-6.3, -10.7, 0.1, 0, 0, 5.2], [0.1, -10.7, 6.05, -1.4, 0, 3.3]] },
  "a04-118": { plot: { x: 895.694, z: -461.376, angle: 0.196 }, floor: 10.75, volumes: [[-2.1, -20.4, 4.7, 0, -0.6, 11.5], [-5.6, -20.4, -2.1, -0.9, 2.45, 11.5]] },
  "a04-116": { plot: { x: 909.03, z: -465.53, angle: 0.209 }, floor: 12.2, volumes: [[-3.95, -9.7, 3.75, 0, 0, 3.05], [3.75, -9.8, 8.25, -2.4, 0, 2.6]] },
  "a04-116-garage": { plot: { x: 908.7, z: -481.3, angle: 0.209 }, floor: 11.9, volumes: [[0, -7, 5.8, 0, -0.8, 2.7]] },
  "a04-114": { plot: { x: 928.4, z: -465.86, angle: 0.157 }, floor: 12.6, volumes: [[-6.65, -9.8, 0, -0.1, 0, 2.5], [0, -9.8, 6.3, -0.1, 0, 4.5]] },
  "a04-112": { plot: { x: 944.28, z: -461.593, angle: 0.13 }, floor: 12.6, volumes: [[-6.15, -14, 2.8, -0.8, -1, 8.1], [2.8, -14, 5.7, -0.8, 2.4, 8.1], [5.45, -14, 5.7, -0.8, -1, 2.4]] },
};
export const planRing = (id: string): Vec2[] => {
  const { plot, ring, volumes } = PLANS[id];
  if (ring) return ring;
  const all = volumes.map(v => v.slice(0, 4) as Rect), at = (k: number, f: (...n: number[]) => number) => f(...all.map(r => r[k]));
  if (id === "w43325861") return [[464.41, -489], [464.41, -469.13], [487.19, -469.13], [487.19, -530.4], [469.3, -530.4], [469.3, -489]];
  if (id === "a04-120") return ([[-6.3, -10.7], [-6.3, 0], [0.1, 0], [0.1, -1.4], [6.05, -1.4], [6.05, -10.7]] as Vec2[]).map(([u, v]) => plotPoint(plot, u, v));
  if (id === "a04-116") return ([[-3.95, -9.8], [-3.95, 0], [3.75, 0], [3.75, -2.4], [8.25, -2.4], [8.25, -9.8]] as Vec2[]).map(([u, v]) => plotPoint(plot, u, v));
  return box([at(0, Math.min), at(1, Math.min), at(2, Math.max), at(3, Math.max)]).map(([u, v]) => plotPoint(plot, u, v));
};
export const A04_BUILDINGS = new Set(Object.keys(PLANS));

/** Asphalt yards. Pieces of one yard overlap a little so they pave as one. */
const fleet = (...uv: Vec2[]) => uv.map(([u, v]) => plotPoint(FLEET, u, v)), lakes = (...uv: Vec2[]) => uv.map(([u, v]) => plotPoint(LAKES, u, v));
const LOTS: Record<string, Rect | Vec2[]> = {
  // FleetComplete and Lakes Software. The mapped strips stop a metre or so short of the drives they open onto.
  w466402944: fleet([46, -19.6], [46.2, 0.6], [54.2, 0.4], [54, -19.6]),
  w466402945: lakes([-8, -73.4], [-8, -26], [-2.5, -26], [-2.5, -73.4]),
  w466402943: lakes([41.3, -100], [40.2, -48.2], [48.4, -48], [47.6, -99.9]),
  w466402946: lakes([-6.6, -116.2], [-6.8, -100.3], [35.9, -99.7], [36, -106], [47.5, -106], [47.4, -116.2]),
  // Ford's lot, and the bare slab beside Phillip behind its row of trees
  w219990892: lakes([-58.5, -253], [-58.5, -115.4], [-21, -115.4], [-20.8, -120.2], [-15.8, -120.2], [-15.8, -111], [-4.2, -111], [-4.2, -126.4], [0.2, -124.8], [0.2, -118], [44.5, -118], [45.2, -122.5], [50.2, -124.2], [50.2, -213.4],
    [12.6, -213.4], [12.6, -228], [5.4, -231], [5.4, -199], [-10.6, -199], [-10.6, -201.2], [-32, -201.2], [-32, -196.6], [-38, -196.6], [-43, -199.4], [-43, -248]),
  "a04-north-slab": [...lakes([60.6, -226], [60.6, -212], [59, -172.5], [55.4, -171.3], [55.7, -149], [54.8, -124.4], [56.6, -122.4], [63, -117.8]), [574, -606.5], [576, -690]],
  // The bare yard north of 368, from Phillip to a fenced compound, with a drive that leaves the map to the north
  "a04-yard": [[622, -645], [621.5, -626], [620, -622.5], [617, -621.3], [604.8, -621.3], [604.8, -613.4], [614, -613.2], [615.5, -611], [615.5, -566.5], [614, -564.4], [610, -561], [694, -561], [704, -553.8], [734, -553.8], [742, -557.4], [757, -558],
    [757, -600], [679.5, -640], [679.5, -605.2], [660.5, -605.2], [660.5, -640], [646, -640], [646, -619], [629, -619], [629, -645]],
  // Between 160 and 156
  w466402942: [487.1, -540.9, 522.5, -493.8], w466402940: [469.3, -566.3, 496.2, -540], "a04-160-rear": [469.3, -540.9, 488, -535], "a04-160-back": [460.5, -535.3, 488, -530.4],
  "a04-160-drive": [488.4, -494.4, 495.3, -464.5], "a04-160-link": [494.8, -478.7, 508.4, -473.8], "a04-160-west": [462.6, -488.9, 464.4, -469],
  w466402941: [507.9, -485.2, 521.7, -466.9], "a04-156-court": [521.2, -494.2, 529.5, -479.3], "a04-156-north": [502.8, -593.1, 507.7, -540],
  // 368 Phillip
  w466402629: [603.3, -521.2, 636.5, -503], "a04-368-south": [636, -507.76, 662.7, -503], "a04-368-east": [656.6, -543, 662.7, -507.3], "a04-368-north": [603.1, -548.5, 662.7, -542.4],
  // Shell
  "a04-shell": [[603.6, -489.9], [603.4, -494.5], [610, -495.8], [613.6, -496.6], [613.6, -490.8], [636.5, -490.8], [636.5, -499.5], [653.5, -499.5], [658.6, -478.5], [657, -471], [655.4, -464.6], [617.4, -464.6], [617.4, -475.3], [611.9, -475.3], [611.9, -478.7], [608.3, -479.2], [603.7, -481.4]],
  // Behind and beside 140
  w175813240: [665.3, -544.4, 723.4, -491.5], "a04-140-lane": [722.9, -544.4, 729.6, -491], "a04-140-bend": [719, -492, 729.1, -478.5], "a04-140-east": [729.2, -544.4, 780.7, -527.1],
  // The court between 134A and 134B
  w219954676: [752.6, -511.8, 768.6, -468.2], "a04-134-north": [749.3, -520.3, 774.4, -511.3],
  // West of the Hub
  "a04-hub": [[785.6, -464.1], [784.3, -541.2], [791.3, -541.3], [791.2, -560.6], [801.1, -560.6], [801.1, -540.3], [801.7, -506], [801.9, -484.6], [802, -464.1]],
  // Behind 118, and under 112
  "a04-118": [[-5.1, -28], [-5.1, -20.4], [4.7, -20.4], [4.7, -28]].map(([u, v]) => plotPoint(PLANS["a04-118"].plot, u, v)),
};
export const A04_LOTS: Record<string, Vec2[]> = Object.fromEntries(Object.entries(LOTS).map(([id, ring]) => [id, (typeof ring[0] === "number" ? box(ring as Rect) : ring as Vec2[]).map(p => site(...p))]));
/** Planted islands in Ford's lot. The largest holds a patio. */
const ISLANDS: Record<string, Vec2[][]> = {
  w219990892: [lakes([-17, -190], [-11.8, -186.5], [-11.4, -128.6], [-17, -128.2], [-16.6, -127], [-10.6, -127], [-8.6, -129.4], [-1.2, -158], [3, -174.6], [3.2, -181], [1.4, -185.6], [-3.4, -189.6]),
    lakes([13.4, -207.4], [13.4, -177], [16.4, -176.4], [16.4, -203.4], [21.8, -203.6], [21.8, -207]), lakes([4.6, -157], [3.8, -147.4], [7.6, -146.4], [8, -156.4]), lakes([1, -139], [-1, -130.4], [2, -129.4], [2.6, -134.6], [5, -135], [5, -139.8]),
    lakes([10.4, -168.4], [8.4, -165.8], [10.6, -163.6])],
  "a04-yard": [[[700, -606], [696.6, -590], [693.5, -579], [694, -575.5], [698.5, -569], [703, -566.5], [703, -606]]],
};
/** Mapped lots west of 160. They keep their outline and follow the ground. */
const WEST_LOTS = ["w466402939", "w466402947", "w175813661", "w175813662"];
export const A04_LOT_IDS = new Set([...Object.keys(LOTS), ...WEST_LOTS]);

const north = (x: number, z: number, bays: number, pitch: number, extra: Partial<BayRow> = {}): BayRow =>
  ({ first: [x, z - 2.58], last: [x + bays * pitch, z - 2.58], bays, depth: [0, 5.16], ...extra });
const column = (x: number, z: number, bays: number, pitch: number, extra: Partial<BayRow> = {}): BayRow =>
  ({ first: [x - 2.58, z], last: [x - 2.58, z + bays * pitch], bays, depth: [5.16, 0], ...extra });
/** Rows along the western lots, which the reference leaves unmarked. The bays lie to the right of a line running from a to b on the plan. */
const edge = (a: Vec2, b: Vec2, deep = 5.2): BayRow => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uz = (b[1] - a[1]) / len, bays = Math.floor(len / 2.75), slack = (len - bays * 2.75) / 2;
  const at = (s: number, d: number): Vec2 => [a[0] + ux * s - uz * d, a[1] + uz * s + ux * d], first = at(slack, 0.3), foot = at(slack, 0.3 + deep);
  return { first, last: at(len - slack, 0.3), bays, depth: [foot[0] - first[0], foot[1] - first[1]] };
};
export const A04_ROWS: BayRow[] = [
  north(506.521, -503.613, 6, 2.699), north(506.521, -509.563, 6, 2.699), north(506.521, -520.387, 6, 2.699), north(506.521, -526.224, 6, 2.699),
  north(508.141, -470.072, 5, 2.647, { reserved: [4] }),
  north(609.174, -506.232, 9, 2.842, { reserved: [5] }), north(609.174, -518.409, 5, 2.842), north(627.473, -518.407, 3, 2.842),
  north(667.132, -497.586, 17, 2.787), north(668.37, -540.415, 17, 2.757),
  ...[669.429, 683.312, 688.828, 702.598, 708.197].map(x => column(x, -534.607, 10, 2.79)),
  column(755.433, -509.945, 15, 2.758), column(765.928, -510.239, 15, 2.756),
  { first: [785.67, -540.083], last: [787.37, -466.238], bays: 27, depth: [5.25, 0] },
  column(653.4, -489.33, 4, 2.76),
  // FleetComplete and Lakes Software from Street View and the orthophoto
  ...([[[2, 2.3], [45, 1.9]], [[45, 19], [2, 19.5]], [[46.1, 0.4], [46, -19.4]], [[45.5, -46.4], [10.5, -45.4]], [[0.4, -47], [-1.6, -112]], [[8, -118.6], [43.5, -119.3]],
    ...[-66.3, -84.1, -101.6].flatMap((v): [Vec2, Vec2][] => [[[11.5, v], [44, v]], [[44, v], [11.5, v]]])] as [Vec2, Vec2][]).map(([a, b]) => edge(plotPoint(FLEET, ...a), plotPoint(FLEET, ...b))),
  ...([[[0.6, 8.9], [40, 8.1]], [[40.4, 25.7], [7.2, 26.4]], [[-2.5, -73.2], [-2.5, -26.2]], [[40.2, -48.6], [41.3, -99.8]], [[35.6, -99.8], [-1.5, -100.3]]] as [Vec2, Vec2][]).map(([a, b]) => edge(plotPoint(LAKES, ...a), plotPoint(LAKES, ...b))),
  // Ford's lot from the 2026 satellite view, between the aisles
  ...([[[-32, -201.2], [-10.8, -201.2]], [[-46, -183.3], [-24.5, -183.3]], [[-24.5, -183.3], [-46, -183.3]], ...[-166.3, -149.3, -132.3].flatMap((v): [Vec2, Vec2][] => [[[-46, v], [-24.5, v]], [[-24.5, v], [-46, v]]]),
    [[-24.5, -115.6], [-52, -115.6]], [[-58.4, -121], [-58.4, -190]], [[-11.6, -186], [-11.6, -131]], [[16.6, -178], [16.6, -194]], [[34, -178], [34, -206]], [[34, -206], [34, -178]], [[50, -209], [50, -178]], [[50, -172], [50, -126]],
    [[12, -169.6], [40, -169.6]], [[9.5, -152.3], [40, -152.3]], [[40, -152.3], [9.5, -152.3]], [[7, -135], [40, -135]], [[40, -135], [7, -135]], [[44, -118.2], [1, -118.2]]] as [Vec2, Vec2][]).map(([a, b]) => edge(plotPoint(LAKES, ...a), plotPoint(LAKES, ...b))),
  // The shared lot behind 160 and 156
  edge([483, -602], [568, -600.4]), ...([[[486, -584.4], [574, -582.1]], [[503.5, -566.6], [574, -563.7]]] as [Vec2, Vec2][]).flatMap(([a, b]) => [edge(a, b, 5.1), edge(b, a, 5.1)]),
];

/** Points in the frame of one of the homes. */
const yard = (no: string, ...uv: Vec2[]) => uv.map(([u, v]) => plotPoint(PLANS[`a04-${no}`].plot, u, v));
/** Walks as [width, ...points]. Ends beside Columbia move onto its sidewalk. */
export const A04_WALKS: [number, ...Vec2[]][] = [
  // Along the front and side of FleetComplete, with the apron below its side porch
  [1.5, ...fleet([1.4, 1.55], [45.2, 1.1])], [1.5, ...fleet([45.2, 1.6], [45.2, -20.6], [46.8, -23])], [7.6, ...fleet([44.9, -26.1], [53.2, -26.1])], [1.3, ...fleet([38.7, -43.1], [38.7, -45.9])],
  // Around Lakes Software and out to each of its doors
  [1.5, ...lakes([-1.6, 15.9], [-1.6, 15.4], [-1.6, -96.5])], [1.5, ...lakes([-1.6, 8.05], [41, 7.25])], [2.8, ...lakes([14.65, 7.6], [14.65, 0.1])], [1.3, ...lakes([25.9, 7.4], [25.9, 0.1])],
  ...([[-13.1, 0], [-40.6, 5.6], [-64.8, 5.6], [-88.5, -0.2]] as const).map(([v, u]): [number, ...Vec2[]] => [1.3, ...lakes([-1.6, v], [u - 0.1, v])]),
  [1.5, ...lakes([40.4, -99.5], [39.4, -47.6])], [2.4, ...lakes([33.5, -66], [40, -66])], [1.3, ...lakes([33.5, -49.35], [39.4, -49.35])],
  // Beside the large island in Ford's lot, across its patio, and along the front of the building
  [1.5, ...lakes([-16.4, -189.2], [-3.6, -188.8], [0.8, -185.2], [2.4, -180.8], [2.2, -174.8], [-1.9, -158.2], [-9.2, -129.8])], [7.4, ...lakes([-4.6, -184.5], [-5, -163.5])], [1.6, ...lakes([-32, -202.2], [-7.8, -202.2])], [2.9, ...lakes([-8, -200.5], [5, -200.5])],
  [1.5, [468.8, -468.1], [488.6, -468.1]], [3.5, [475.57, -467], [475.57, -459.4]], [2.1, [522.7, -466.7], [522.7, -459.7]], [4.1, [531.994, -462.4], [531.994, -459.8]],
  [1.7, [537.7, -466.6], [563.8, -466.6]],
  [1.8, [614.1, -524.25], [639.3, -524.25]], [1.85, [638.4, -524.6], [638.4, -507.8]],
  [1.6, [666.3, -463.7], [692.5, -463.7]], [1.6, [709.6, -463.7], [719.1, -463.7]], [5.7, [701.04, -462], [701.04, -457]],
  [1.45, [751.9, -511.2], [751.9, -455]], [1.95, [770.75, -468.4], [770.75, -455]], [1.3, [769.25, -511.3], [769.25, -468.2]], [1.3, [769.9, -498.2], [770.6, -498.2]],
  [2.9, [802.5, -462.2], [846, -462.2]], ...([[803.65, 2.1], [813.57, 2.5], [826.98, 3.7], [844, 3.8]] as const).map(([x, w]): [number, ...Vec2[]] => [w, [x, -462.2], [x, -455]]),
  [4.6, [843.65, -463.6], [843.65, -479.8]], [7.6, [806.3, -484.3], [806.3, -493.6]],
  // The pedestrian street and the terrace that leads up to it
  [17.6, [801.8, -514.9], [858, -514.9]], [30.5, [830.7, -506.6], [830.7, -484.4]],
  // Homes to the east, from the door to the driveway or the street
  [0.85, ...yard("122", [-1.9, 1.98], [5.3, 1.98])], [2.24, ...yard("118", [-0.85, -0.9], [-0.85, 6.9])], [1.4, ...yard("118", [-2, 3.86], [4.7, 3.86])],
  [1.45, ...yard("116", [4.3, -0.4], [7.9, -0.4])], [5.5, ...yard("116", [2.6, -12.8], [7.9, -12.8])], [1.9, ...yard("114", [0.5, 1.35], [2.5, 1.35])], [3.2, ...yard("112", [0.2, -0.3], [0.2, 6.9])],
];
export const A04_DRIVES: [number, ...Vec2[]][] = [
  [6.6, [492, -449], [491.85, -465.5]], [7, [651.8, -447.2], [651.8, -466]],
  [7.4, [592.4, -511.6], [605, -511.6]], [5.7, [592.5, -545.4], [605, -545.4]], [7.6, [593, -617.4], [605.3, -617.4]], [8.6, [592, -485.6], [605.5, -485.6]],
  [6.4, [724.4, -446.5], [724.2, -480]], [6.2, [761.4, -446.4], [760.9, -470]], [8.7, [798.2, -446], [797.6, -466]],
  // Drives beside the homes, each along its own house
  ...([["122", 7.49, 4.671, -7.9], ["120", -2.85, 6.701, 0], ["118", -3.6, 3.1, -21], ["116", 9.37, 3.201, -15.4], ["114", 4.4, 4.151, 0], ["112", 4.11, 3.1, -14.8]] as const).map(([no, u, width, back]): [number, ...Vec2[]] => {
    const front = yard(no, [u, 0])[0][1];
    return [width, ...yard(no, [u, (-446 - front) / Math.cos(PLANS[`a04-${no}`].plot.angle)], [u, back])];
  }),
];
/** Columbia meets Albert at the corner of the map. Paving stops at the border. */
const COLUMBIA_END: Vec2 = [615.7, 894.4], ALBERT_END: Vec2 = [633.8, 883.6];
export const ALBERT_CORNER: Vec2[] = [[612.65, 899.79], [616.7, 901.6], [628.9, 901.6], [637.4, 885.5], [630.2, 881.7], [626.6, 888], [623.8, 889.9], [620.6, 889.9], [617.95, 888.59]];
/** The first stretch of Albert, which keeps the corner open towards it. */
export const ALBERT_NORTH: Vec2[] = [[637.2, 885.74], [649.49, 862.49], [642.41, 858.75], [630.12, 882]];
/** Widths of the drives beside the older homes, which are concrete. */
export const HOME_DRIVES = new Set([4.671, 6.701, 3.201, 4.151]);
/** North leg of Phillip. It carries turn and bike lanes at Columbia and narrows beside 368. */
export const PHILLIP_WIDE = 17.1, PHILLIP_NARROW = 8.02;
export const PHILLIP_TAPER: Vec2[] = ([[583.16, -510], [600.24, -510], [600.5, -534.6], [597.3, -561.5], [589.3, -561.5], [584.33, -534.6]] as Vec2[]).map(p => site(...p));

const near = (a: Vec2, b: Vec2, reach: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
/** Aisles are mapped as lanes across Ford's lot and the slab. */
const onFordLot = ([x, z]: Vec2): boolean => {
  const c = Math.cos(LAKES.angle), s = Math.sin(LAKES.angle), u = c * (x - LAKES.x) - s * (z - LAKES.z), v = s * (x - LAKES.x) + c * (z - LAKES.z);
  return u > -60 && u < 142 && v > -232 && v < -117.5;
};
/** Mapped ends of short walks in the verge of Columbia, and where each meets the curb. */
export const CURB_SPURS: [Vec2, Vec2][] = [[[390.2, -459.6], [390.9, -455.6]], [[411, -459.5], [412.9, -455.4]], [[555.9, -458.6], [556, -453.5]], [[564.1, -458.5], [564, -453.5]]];
/** Mapped lanes and paths that the layout above replaces. */
function replaced(p: Path): boolean {
  const pts = p.points.map(q => toSite(...q)), within = (l: number, t: number, r: number, b: number) => pts.every(([x, z]) => x > l && x < r && z > t && z < b);
  if (p.kind !== "service" && p.kind !== "footway") return false;
  if (pts.every(onFordLot)) return true;
  return within(490, -594, 521, -448) || within(464, -555, 493, -448.5) || within(591, -513, 660, -446) || within(673, -537, 727, -446) ||
    within(758, -517, 763, -446) || within(793.5, -560.5, 799, -445.5);
}

/** Steps up to the raised entrances. */
export const a04Flights: FlightSpec[] = [
  { x: 475.567, z: -468, dx: 0, dz: 1, width: 3.5, landing: 1.15, top: 5.75, tread: 0.39 },
  { x: 531.994, z: -462.8, dx: 0, dz: 1, width: 4.15, landing: 7.6, top: 6.55, tread: 0.42 },
  { x: 701.041, z: -462.19, dx: 0, dz: 1, width: 5.75, landing: 3.6, top: 7.08, tread: 0.46 },
  { x: 826.95, z: -474, dx: 0, dz: 1, width: 8, landing: 0.6, top: HUB_COURT, run: 4.8 },
  // FleetComplete's front and side porches
  ...([[18, -0.2, 0, 1, 8.4, 5], [44.3, -26.1, 1, 0, 7.6, 8.4]] as const).map(([u, v, du, dv, width, landing]): FlightSpec => {
    const [x, z] = plotPoint(FLEET, u, v), [a, b] = plotPoint(FLEET, u + du, v + dv);
    return { x, z, dx: a - x, dz: b - z, width, landing, top: 5.45 };
  }),
  // Homes
  ...([["a04-122", -1.05, 0.05, 1.4, 1], ["a04-122", 0, -13.4, 1.1, -1], ["a04-120", -2.4, 0, 1.4, 1], ["a04-116", 5.2, -2.4, 1.5, 1], ["a04-114", 1.6, -0.1, 1.6, 1], ["a04-120", 3.3, -10.7, 1.4, -1], ["a04-114", -3.3, -9.8, 1.4, -1]] as const)
    .map(([id, u, v, width, side]): FlightSpec => {
      const { plot, floor } = PLANS[id], [x, z] = plotPoint(plot, u, v + side), [a, b] = plotPoint(plot, u, v + side * 2);
      return { x, z, dx: a - x, dz: b - z, width, landing: 1.05, top: floor };
    }),
];

export function withA04Access(world: WorldData): WorldData {
  const outline = (id: string): Pick<Building, "footprint" | "holes" | "height" | "parts"> => {
    const { plot, volumes } = PLANS[id];
    const parts = volumes.map(([l, t, r, b, minHeight, height]): BuildingPart =>
      ({ footprint: box([l, t, r, b]).map(([u, v]) => site(...plotPoint(plot, u, v))), minHeight: Math.max(0, minHeight), height }));
    return { footprint: planRing(id).map(p => site(...p)), holes: undefined, height: Math.max(...volumes.map(v => v[5])), parts: parts.length > 1 ? parts : undefined };
  };
  const buildings = world.buildings.map((b): Building => {
    if (PLANS[b.id]) {
      const next = { ...b, ...outline(b.id) };
      if (PLANS[b.id].mapped) next.footprint = b.footprint;
      return b.id === "w133938882" ? { ...next, minHeight: 4.75 } : next;
    }
    return b;
  });
  for (const id of Object.keys(PLANS)) if (id.startsWith("a04-")) buildings.push({ id, ...outline(id) } as Building);

  const joins: Vec2[] = [];
  /** Ends that stop short of Columbia's north sidewalk move onto its centreline. */
  const snap = (p: Vec2): Vec2 => {
    let best = 4.5, at = p;
    for (const { kind, points } of world.paths) if (kind === "sidewalk") for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], u = b[0] - a[0], v = b[1] - a[1], l = u * u + v * v;
      const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / l)) : 0, q: Vec2 = [a[0] + t * u, a[1] + t * v];
      const gap = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (gap < best) [best, at] = [gap, q];
    }
    if (at !== p) joins.push(at);
    return at;
  };
  const added: Path[] = A04_DRIVES.map(([width, ...points]) => ({ kind: "service", width, points: points.map(p => site(...p)) }));
  for (const [width, ...points] of A04_WALKS) {
    const line = points.map(p => site(...p)), last = line.length - 1;
    if (points[last][1] > -460) line[last] = snap(line[last]);
    added.push({ kind: "footway", width, points: line });
  }
  // Both sidewalks of Phillip north of Columbia.
  added.push(...([[[582.1, -460.9], [582.1, -506.8], [583.3, -534.6], [588.25, -561], [588, -575], [586.5, -590.8]], [[607.5, -459.95], [603.6, -462.6], [602.2, -468], [601.85, -490], [601.85, -507.7]], [[601.85, -515.5], [601.8, -534.6], [598.45, -561]]] as Vec2[][])
    .map((line): Path => ({ kind: "sidewalk", width: 2.1, points: line.map(p => site(...p)) })));
  // The marked crossing at the south lot of 368.
  added.push({ kind: "crossing", points: [site(601.85, -507.7), site(601.85, -515.5)] });
  // The south sidewalk of Columbia on to Albert.
  added.push(...([[[902.9, -434.9], [907.8, -434.8]], [[916.5, -434.7], [962, -434.3], [1002.2, -432.9]]] as Vec2[][]).map((line): Path => ({ kind: "sidewalk", points: line.map(p => site(...p)) })));
  const paths = world.paths.filter(p => !replaced(p)).flatMap((p): Path[] => {
    const pts = p.points.map(q => toSite(...q)), last = pts.length - 1;
    // Marked crossings run straight over, so their bars stay evenly spaced.
    if (p.kind === "crossing" && last > 1 && pts.every(([x, z]) => x > 336 && x < 1010 && z < -430))
      return [{ ...p, points: [0, last].map(i => near(pts[i], [404.5, -486.8], 0.6) ? site(...plotPoint(LAKES, -1.6, 15.4)) : p.points[i]) }];
    // Spurs that stopped in the verge run on to the curb of Columbia.
    const spur = CURB_SPURS.find(([end]) => near(pts[0], end, 0.6) || near(pts[last], end, 0.6));
    if (spur && (p.kind === "sidewalk" || p.kind === "footway")) return [{ ...p, points: p.points.map((q, i) => (i === 0 || i === last) && near(pts[i], spur[0], 0.6) ? site(...spur[1]) : q) }];
    // Lanes that start as aisles on Ford's lot begin at its edge instead.
    const leave = p.kind === "service" ? pts.findIndex(q => !onFordLot(q)) : 0;
    if (leave > 1) return [{ ...p, points: p.points.slice(leave - 1) }];
    if (p.kind === "arterial" && near(p.points[0], [581.4, 878.1], 1)) return [{ ...p, points: [COLUMBIA_END, ...p.points] }];
    if (p.name === "Albert Street" && near(p.points[0], [645.95, 860.62], 1)) return [{ ...p, points: [ALBERT_END, ...p.points] }];
    if (p.kind === "road" && near(pts[0], [593.3, -561], 1.5)) {
      const south = pts[pts.length - 1];
      return [{ ...p, width: PHILLIP_WIDE, points: [site(591.7, -511), site(591.7, -490), site(591.7, -463.4), site(...south)] }, { ...p, width: PHILLIP_NARROW, points: [p.points[0], site(592.4, -534.6), site(591.7, -511)] }];
    }
    // The mapped west sidewalk gives way to the one along the curb.
    if (p.kind === "sidewalk" && pts.some(q => near(q, [586.5, -590.8], 1.5)) && pts.some(q => near(q, [583, -482.3], 1.5))) return [{ ...p, points: p.points.filter((_, i) => pts[i][1] < -590) }];
    // The trail runs beside the new sidewalk instead of along the curb.
    if (p.kind === "cycleway" && near(pts[0], [602.6, -468.1], 1.5)) {
      const rest = p.points.filter((_, i) => pts[i][1] < -600);
      return [{ ...p, points: [site(598.45, -561), site(601.4, -590), ...rest] }];
    }
    if (p.kind === "footway" && pts.some(q => near(q, [602.6, -468.1], 1))) return [{ ...p, points: p.points.map((q, i) => near(pts[i], [602.6, -468.1], 1) ? site(602.2, -468) : q) }];
    return [p.kind === "sidewalk" ? joinSidewalk(p, joins) : p];
  });
  const lots = (world.parking ?? []).filter(l => !A04_LOTS[l.id]).map((l): ParkingLot => A04_LOT_IDS.has(l.id) ? { ...l, surveyed: true } : l);
  for (const [id, footprint] of Object.entries(A04_LOTS)) lots.push({ ...(world.parking ?? []).find(l => l.id === id), id, footprint, holes: ISLANDS[id]?.map(ring => ring.map(p => site(...p))), surveyed: true });
  return { ...world, buildings, paths: [...paths, ...added], parking: lots };
}

// Finished ground. Levels are heights at the paved surface.
const ease = (a: number, b: number, t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return a + (b - a) * u * u * (3 - 2 * u);
};
/** Centre of Phillip north of Columbia, level from one sidewalk to the other. */
const phillip: [number, number][] = [[-640, 6.32], [-600, 6.2], [-570, 6.13], [-549, 6.06], [-525, 6], [-503, 5.95], [-480, 5.9], [-457, 5.88]];
export const phillipNorth = (z: number) => {
  let sum = 0;
  for (let i = -4; i <= 4; i++) sum += along(phillip, z + i * 2.5);
  return sum / 9;
};
type Level = number | ((x: number, z: number) => number);
/** Level ground at doors, walls and courts. The yards and lawns between them settle to one even surface. */
const PADS: [Rect, Level][] = [
  // 160 and 156
  [[463, -531, 488.4, -468], (_x, z) => along([[-531, 5.2], [-489, 5.27], [-468, 5.35]], z)],
  [[520.5, -555, 524, -494], (_x, z) => along([[-555, 5.8], [-494, 5.75]], z)], [[524, -556, 569, -552], x => along([[524, 5.8], [568, 6.35]], x)],
  [[566, -552, 569, -466], (_x, z) => along([[-552, 6.35], [-466, 6.35]], z)], [[526, -468, 566, -465.8], x => along([[526, 5.95], [567, 6.35]], x)],
  [[526, -494, 530, -468], (_x, z) => along([[-494, 5.8], [-468, 5.95]], z)],
  // FleetComplete and Lakes Software
  [[340, -540, 391, -495.5], (_x, z) => along([[-541, 5.05], [-496, 4.75]], z)], [[407, -595, 453.5, -495.5], (_x, z) => along([[-595, 5], [-540, 5.12], [-496, 5.02]], z)],
  // 368 Phillip
  [[611, -526, 640, -522], x => along([[611, 6.3], [625, 6.4], [640, 6.45]], x)], [[636.5, -526, 640, -507], 6.45], [[639, -508.5, 658, -506.5], x => along([[639, 6.45], [658, 6.55]], x)],
  [[655.5, -543, 662.8, -507], (_x, z) => along([[-543, 6.8], [-507, 6.55]], z)], [[611, -548.6, 662.8, -541], x => along([[611, 6.4], [657, 6.8]], x)],
  // Shell
  [[610.5, -499.5, 638, -487.5], x => along([[610.5, 6.3], [638, 6.35]], x)], [[611, -477, 648, -462.5], x => along([[611, 6.3], [648, 6.35]], x)],
  // 140, then 134B and 134A
  [[664.5, -494, 720.5, -466], 7], [[694.5, -472.6, 708, -465.5], 7.08], [[664.5, -465, 694, -463], 6.75], [[708, -465, 720.5, -463], 6.85], [[696.5, -461.8, 705.5, -460.2], 6.56],
  [[738, -511, 752.5, -469.4], (_x, z) => along([[-511, 8.42], [-497, 8.3], [-470, 8]], z)], [[769, -511.8, 782, -470], (_x, z) => along([[-512, 8.75], [-498, 8.6], [-471, 8.25]], z)],
  // The lane behind them climbs evenly to the Hub
  [[733, -543.5, 784, -528], (x, z) => { const top = along([[-541, 10.3], [-520, 9.85]], z), low = along([[-543, 8.22], [-528, 7.96]], z); return low + (top - low) * Math.max(0, x - 733) / 51.5; }],
  // An even climb from Columbia into the court between them
  [[751, -469, 772, -460], (x, z) => along([[-470, 8 + (x - 752) * 0.0132], [-459, 7.32 + (x - 752) * 0.02]], z)],
  // The Hub, its covered passage and the court a storey above
  [[802.4, -483.4, 822.6, -460.4], x => along([[803, 8.55], [822, 8.74]], x)], [[831.4, -483.4, 846, -460.4], x => along([[831.4, 8.75], [845, 9.05]], x)],
  [[784.5, -541, 801.6, -470], (_x, z) => along([[-541, 10.3], [-520, 9.85], [-486, 8.85], [-470, 8.5]], z)],
  [[822.6, -473.2, 831.4, -460.4], HUB], [[822.6, -505, 831.4, -474], HUB_COURT], [[815.6, -506, 842, -484.4], HUB_COURT], [[802.5, -494.4, 811, -485.4], (_x, z) => along([[-494, 8.95], [-485.4, 8.65]], z)],
  [[803, -524.4, 893, -505.4], x => along([[803, 9.75], [825, HUB_COURT], [852, HUB_COURT + 0.15], [893, HUB_COURT + 0.2]], x)],
  // Doors without steps
  [[893.8, -462.4, 896.6, -461.2], 10.62], [[942.4, -462.8, 946.6, -461.3], 12.45],
];

const X0 = 326, X1 = 1012, Z0 = -622, Z1 = -446;
/** The survey averaged over about 10 m. Raw heights bend at every shrub and old foundation. */
function averaged(terrain: Terrain): (x: number, z: number) => number {
  const w = X1 - X0 + 1, d = Z1 - Z0 + 1, reach = 3;
  let grid = new Float32Array(w * d);
  // The survey stops at the border of the map. Carry its last heights on past it.
  for (let i = 0; i < w; i++) for (let j = d - 1; j >= 0; j--) {
    const p = site(X0 + i, Z0 + j);
    grid[j * w + i] = p[1] < 908 || j === d - 1 ? terrain.surveyAt(...p) : grid[(j + 1) * w + i];
  }
  for (let pass = 0; pass < 3; pass++) for (const [step, count, lines, stride] of [[1, w, d, w], [w, d, w, 1]]) {
    const next = new Float32Array(grid.length);
    for (let l = 0; l < lines; l++) {
      const at = (i: number) => grid[l * stride + Math.max(0, Math.min(count - 1, i)) * step];
      let sum = 0;
      for (let i = -reach; i <= reach; i++) sum += at(i);
      for (let i = 0; i < count; i++) {
        next[l * stride + i * step] = sum / (2 * reach + 1);
        sum += at(i + reach + 1) - at(i - reach);
      }
    }
    grid = next;
  }
  return (x, z) => {
    const u = Math.max(0, Math.min(w - 1.001, x - X0)), v = Math.max(0, Math.min(d - 1.001, z - Z0)), i = Math.floor(u), j = Math.floor(v), k = j * w + i, s = u - i, t = v - j;
    return (grid[k] * (1 - s) + grid[k + 1] * s) * (1 - t) + (grid[k + w] * (1 - s) + grid[k + w + 1] * s) * t;
  };
}

/** Where the levels beside Columbia begin. South of it the street keeps its own ground. */
const CURB = -457;
const WEST: [number, number][] = [[-606, 352], [-514, 338.2], [-478, 334], [-457, 334]];
/** Settled heights on a 1 m lattice. Pinned cells keep their level and the rest relaxes between them. */
function settled(terrain: Terrain): (x: number, z: number) => number {
  const lift = terrain.parkingLift, survey = averaged(terrain), columbia = columbiaGrade(terrain);
  const ground = (x: number, z: number) => terrain.heightAt(...site(x, z));
  const w = X1 - X0 + 1, d = Z1 - Z0 + 1, h = new Float32Array(w * d), aim = new Float32Array(w * d), free = new Uint8Array(w * d);
  const own = (x: number) => x > 592 && x < 792 ? columbia(x, ground(x, CURB)) : ground(x, CURB);
  for (let i = 0; i < w; i++) {
    const x = X0 + i, front = x < 600 ? -461 : -459;
    let street = 0;
    for (let u = -3; u <= 3; u++) street += own(x + u) / 7;
    for (let j = 0; j < d; j++) {
      const z = Z0 + j, k = j * w + i;
      aim[k] = survey(x, z) - lift;
      const edge = z >= front ? street : x >= 580 && x <= 604.5 && z > -576 ? phillipNorth(z) - lift : x <= along(WEST, z) || z <= -605 || x > 604 && z <= -566 ? ground(x, z) : undefined;
      const pad = edge === undefined ? PADS.find(([[l, t, r, b]]) => x >= l && x <= r && z >= t && z <= b) : undefined;
      h[k] = edge ?? (pad ? (typeof pad[1] === "number" ? pad[1] : pad[1](x, z)) - lift : aim[k]);
      free[k] = edge === undefined && !pad && i > 0 && j > 0 && i < w - 1 && j < d - 1 ? 1 : 0;
    }
  }
  // Phillip runs into the level cross-section of Columbia over the last few metres.
  for (let i = 580 - X0; i <= 605 - X0; i++) {
    const foot = h[(-459 - Z0) * w + i];
    for (let z = -474; z < -458; z++) h[(z - Z0) * w + i] = ease(h[(z - Z0) * w + i], foot, (z + 474) / 15);
  }
  const pull = 0.004;
  let nCells = 0;
  for (let k = 0; k < free.length; k++) if (free[k]) nCells++;
  const cells = new Int32Array(nCells);
  let ci = 0;
  for (let k = 0; k < free.length; k++) if (free[k]) cells[ci++] = k;
  // Coarse 2 m warm-start (half the lattice in each axis) converges low-frequency slopes in 4x fewer ops,
  // followed by exact 1 m SOR passes until full convergence (< 0.2 mm max update).
  const w2 = (w + 1) >> 1, d2 = (d + 1) >> 1;
  const h2 = new Float32Array(w2 * d2), aim2 = new Float32Array(w2 * d2);
  const free2List: number[] = [];
  for (let j2 = 0; j2 < d2; j2++) {
    const j = Math.min(d - 1, j2 * 2);
    for (let i2 = 0; i2 < w2; i2++) {
      const i = Math.min(w - 1, i2 * 2);
      const k = j * w + i, k2 = j2 * w2 + i2;
      h2[k2] = h[k];
      aim2[k2] = aim[k];
      if (free[k] && i2 > 0 && j2 > 0 && i2 < w2 - 1 && j2 < d2 - 1) free2List.push(k2);
    }
  }
  const free2 = new Int32Array(free2List);
  const pull2 = pull * 4;
  for (let pass = 0; pass < 90; pass++) {
    for (let m = 0; m < free2.length; m++) {
      const k = free2[m];
      const mean = (h2[k - 1] + h2[k + 1] + h2[k - w2] + h2[k + w2]) * 0.25;
      h2[k] += 1.68 * (mean + pull2 * (aim2[k] - mean) - h2[k]);
    }
  }
  for (let m = 0; m < nCells; m++) {
    const k = cells[m];
    const i = k % w, j = (k - i) / w;
    const i2 = i >> 1, j2 = j >> 1;
    const i2n = Math.min(w2 - 1, i2 + (i & 1)), j2n = Math.min(d2 - 1, j2 + (j & 1));
    h[k] = (h2[j2 * w2 + i2] + h2[j2 * w2 + i2n] + h2[j2n * w2 + i2] + h2[j2n * w2 + i2n]) * 0.25;
  }
  for (let pass = 0; pass < 100; pass++) {
    let maxDelta = 0;
    for (let m = 0; m < nCells; m++) {
      const k = cells[m];
      const mean = (h[k - 1] + h[k + 1] + h[k - w] + h[k + w]) * 0.25;
      const delta = 1.7 * (mean + pull * (aim[k] - mean) - h[k]);
      h[k] += delta;
      const ad = delta < 0 ? -delta : delta;
      if (ad > maxDelta) maxDelta = ad;
    }
    if (pass >= 20 && maxDelta < 2e-4) break;
  }
  return (x, z) => {
    const u = Math.max(0, Math.min(w - 1.001, x - X0)), v = Math.max(0, Math.min(d - 1.001, z - Z0)), i = Math.floor(u), j = Math.floor(v), k = j * w + i, s = u - i, t = v - j;
    return (h[k] * (1 - s) + h[k + 1] * s) * (1 - t) + (h[k + w] * (1 - s) + h[k + w + 1] * s) * t;
  };
}

export function a04Grades(terrain: Terrain): GradeZone[] {
  if (terrain.isFlat) return [];
  const level = settled(terrain);
  const ring: Vec2[] = [[334, CURB], [334, -478], [338.2, -514], [352, -605], [604, -605], [604, -566], [1000, -566], [1000, CURB]];
  return [{ ring, level: (x, z) => level(x, z) }];
}
