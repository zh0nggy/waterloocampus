import type { ParkingLot, Path, PathKind, PathSurface, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { site, toSite, type FlightSpec } from "./a05Site";
import type { Court } from "./a14Site";
import { a21Buildings, ARENA, at, box, ANNEX, BRUBACHER, CELLAR, CORRIDOR, DATUM, FARM_SHED, FH, FIELD_HOUSE, FITNESS, GOLD, GOLD_NICHE, GYM, GYM3, HOUSE, HOUSE_FLOOR, ICEFIELD, LEAN, LINK, LOBBY_FRONT, LOT_SHED, LOW, OLD_SHED, OLD_SHED_FLOOR, PRESS, PRESS_BOX, ringAt, SHED, VESTIBULE, type Box, type Frame } from "./a21Plans";
import { pointInRing as inside, ringTest } from "./pavement";

// Ground plan of the Columbia Icefield, the Field House with Warrior Field, the sports fields west of them and Brubacher
// House (A21), in plot metres along the campus grid. Lots, drives and fields are traced from the satellite picture.

/** Everything in this part of the map up to Hagey Boulevard, Columbia Street, Frank Tompa Drive and the lake trail. */
export const A21_AREA: Vec2[] = [[-466, -766], [-345, -768.5], [-338, -768.5], [-155, -768.8], [-20, -767], [-6, -764], [-2.5, -740], [-2.6, -640], [-3.4, -600], [-6, -540], [-7.6, -486], [-10, -475.5], [-90, -473.6], [-222, -475], [-345, -476.6], [-466, -477.6]];
const near = (a: Vec2, b: Vec2, reach = 0.35) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
/** Corner of an outline or line, with the radius of its curve. */
type Turn = [a: number, b: number, r?: number];
/** Points with a curve instead of each sharp corner. An open line keeps its ends. */
const eased = (points: Turn[], r: number, open = false): Vec2[] => points.flatMap(([a, b, own = r], i): Vec2[] => {
  const n = points.length, p = points[(i + n - 1) % n], q = points[(i + 1) % n]; if (own <= 0 || open && (!i || i === n - 1)) return [[a, b]];
  const cut = ([u, v]: Turn): Vec2 => { const l = Math.hypot(u - a, v - b), t = Math.min(own, l * 0.48) / l; return [a + (u - a) * t, b + (v - b) * t]; }, from = cut(p), to = cut(q);
  return Array.from({ length: 6 }, (_, k): Vec2 => { const t = k / 5, w = 1 - t; return [w * w * from[0] + 2 * w * t * a + t * t * to[0], w * w * from[1] + 2 * w * t * b + t * t * to[1]]; });
});
const way = (r: number, ...points: Turn[]): Vec2[] => eased(points, r, true).map(p => site(...p));
const arc = (x: number, z: number, r: number, from: number, to: number, count: number): Vec2[] => Array.from({ length: count + 1 }, (_, i): Vec2 => { const t = (from + (to - from) * i / count) * Math.PI / 180; return [x + r * Math.cos(t), z + r * Math.sin(t)]; });
/** A rectangle with cut corners. */
const cutBox = ([a, b, c, d]: Box, k: number): Vec2[] => [[a + k, b], [c - k, b], [c, b + k], [c, d - k], [c - k, d], [a + k, d], [a, d - k], [a, b + k]];

// ---- Warrior Field and the other fields ----
/** The artificial turf, and the asphalt lane round it. */
export const TURF_BOX: Box = [-324.7, -565.6, -175.6, -493.1], TURF: Vec2[] = cutBox(TURF_BOX, 3.5), LANE: Vec2[] = cutBox([-328.45, -570, -172.15, -489.2], 4.9);
export const PITCH: { x: number; z: number; goal: number; end: number; side: number } = { x: -250.16, z: -529.31, goal: 50.29, end: 68.58, side: 29.72 };
/** Finished level of the turf, of the lane and of the ground between the field and the Field House. */
export const PLATE = 14.45;
export const SAND: Vec2[] = [[-317.4, -656.9], [-294.7, -657.6], [-295, -609.7], [-318.4, -609.5], [-319.4, -630], [-318, -646]];
/** Nets across the three sand courts, by the two posts of each. */
export const NETS: [Vec2, Vec2][] = [[[-306.4, -653.8], [-306.4, -643.8]], [[-306.4, -637.7], [-306.4, -627.6]], [[-306.4, -621.9], [-306.4, -611.6]]];
export const HOME: Vec2 = [-381.6, -717.2];
export const CLAY: Vec2[] = [...arc(HOME[0], HOME[1], 3.6, 194, 443, 18), [-381.2, -686.3], [-384.2, -684.3], [-387, -682.8], [-390, -681.6], [-393, -680.8], [-396, -680.5], [-399, -680.7], [-402.4, -681.5], [-405.5, -682.6], [-408.4, -684.4], [-411, -686.5], [-413.4, -688.9], [-415.4, -691.5], [-416.8, -694.2], [-417.6, -697], [-418.2, -700], [-418.2, -703], [-418, -706], [-417.6, -709], [-416.8, -712], [-415.4, -715], [-413, -718.1]];
/** Grass pitches: outline by [x0, z0, x1, z1]. The goals stand at the ends of the long axis. */
export const PITCHES: { box: Box; long: "x" | "z"; kind: "soccer" | "rugby" }[] = [
  { box: [-295.1, -760.4, -184.6, -695.7], long: "x", kind: "soccer" }, { box: [-438.6, -613.3, -374.4, -503.9], long: "z", kind: "soccer" }, { box: [-588, -561.4, -444, -492.5], long: "x", kind: "rugby" }, { box: [-480, -727, -443.6, -642], long: "z", kind: "soccer" },
];
/** Outlines of all fields, in [east, north]. No tufts of grass, bushes or trees stand on them. */
export const a21Fields = (): Vec2[][] => [...PITCHES.map(({ box: [a, b, c, d] }) => box([a - 2, b - 2, c + 2, d + 2])), LANE, SAND, CLAY].map(r => r.map(p => site(...p)));

// ---- Lots ----
/** Loop before the lobby, up to the seam with the drive to Hagey Boulevard, round a planted island. */
export const ISLAND: { x: number; z: number; r: number } = { x: -66.2, z: -614, r: 4.4 };
const CIRCLE: Vec2[] = eased([[-82.1, -624.5, 0], [-78.1, -624.5, 0], [-73.5, -627.4, 3], [-68, -628.2, 5], [-62, -627.8, 5], [-57, -625, 4], [-53.4, -619.6, 4], [-51, -614, 3], [-46.5, -612.5, 0], [-46.5, -604.2, 0], [-60, -604.2, 4], [-72, -605, 5], [-80.2, -606.5, 0], [-80.2, -620.6, 0]], 3);
export const ISLAND_RING: Vec2[] = arc(ISLAND.x, ISLAND.z, ISLAND.r, 0, 345, 23);
export const A21_LOTS: Record<string, { ring: Vec2[]; holes?: Vec2[][]; road?: true; gravel?: true }> = {
  // Lot W on Columbia Street
  w141718285: { ring: [[-118.2, -538.3], [-118.5, -499.9], [-118.6, -488.7], [-113.6, -488.6], [-113.6, -483.4], [-25.6, -483.2], [-25.4, -488.4], [-20, -488.2], [-19.7, -514.6], [-24.9, -514.7], [-24.8, -519.9], [-45.3, -520.2], [-45.3, -538.3]] },
  "a21-circle": { ring: CIRCLE, holes: [ISLAND_RING], road: true },
  // Gravel lots: beside Brubacher House, north of the Icefield, in the wood, and the wide place on the drive
  w167411357: { gravel: true, ring: eased([[-440.6, -749.8, 1.5], [-404.4, -749.2, 1], [-404.4, -768, 2], [-402.6, -778, 2], [-401.2, -783.7, 0], [-417.4, -783.7, 0], [-417, -767, 1.5], [-431.6, -767.2, 0], [-431.6, -763.3, 0], [-440.4, -763.3, 1]], 1) },
  w170097756: { gravel: true, ring: eased([[-18.1, -740.3], [-79.9, -741.7], [-82.1, -650.5], [-82.1, -639, 0], [-73.9, -639, 0], [-20.2, -638]], 2) },
  w175807566: { gravel: true, ring: eased([[-162.1, -753.2], [-163.3, -687.4], [-132.5, -687.4], [-131.4, -753.2]], 1.5) },
  w141711586: { gravel: true, ring: eased([[-353, -660], [-341, -661, 0], [-341.6, -602, 0], [-343.6, -599.2, 0], [-344.6, -556, 0], [-355, -556], [-355, -580], [-352.5, -600]], 3) },
};
export const A21_LOT_IDS = new Set(Object.keys(A21_LOTS));
export const inA21 = (e: number, n: number): boolean => inside(...toSite(e, n), A21_AREA);
export const A21_ROAD_LOTS = new Set(Object.keys(A21_LOTS).filter(id => A21_LOTS[id].road)), A21_GRAVEL_LOTS = new Set(Object.keys(A21_LOTS).filter(id => A21_LOTS[id].gravel));
const lotTests = Object.values(A21_LOTS).map(({ ring, holes = [] }) => ({ on: ringTest(ring), holes: holes.map(h => ringTest(h)) }));
export const onLot = (x: number, z: number): boolean => lotTests.some(l => l.on(x, z) && !l.holes.some(h => h(x, z)));

const row = (first: Vec2, last: Vec2, bays: number, depth: Vec2, extra: Partial<BayRow> = {}): BayRow => ({ first, last, bays, depth, ...extra });
/** A row of 2.5 m bays from x along a line, with their heads on it. */
const bays = (x: number, z: number, count: number, deep: number, extra?: Partial<BayRow>): BayRow => row([x, z], [x + 2.5 * count, z], count, [0, deep], extra);
export const A21_ROWS: BayRow[] = [
  // Where the two stairs and the gravel walk come down the bays are hatched
  bays(-118.1, -538.25, 29, 5.2, { hatched: [0, 1, 2, 10, 11, 17], reserved: [3, 9, 12, 16, 18] }), bays(-105.6, -519.88, 24, -5.2), bays(-105.6, -519.88, 31, 5.2), bays(-105.6, -501.35, 29, -5.2), bays(-105.6, -501.35, 29, 5.2), bays(-113.1, -483.45, 33, -5.2),
  row([-117.85, -532.2], [-118.3, -491.1], 16, [5.2, 0], { hatched: [12] }), row([-19.75, -513.8], [-20, -488.8], 10, [-5.2, 0]),
];

// ---- Entrances ----
export interface Door { b: string; f: Frame; /** Middle of the doorway and the way out, in the axes of the building. */ at: Vec2; out: Vec2; width: number; /** Threshold above the datum. */ y: number; /** Glass doors, a plain steel door, an overhead door or a panelled house door. */ kind: "glass" | "plain" | "garage" | "house"; h?: number; /** Slab in the lawn, with its reach. */ slab?: number; /** How far the level ground reaches, 2 m if not given. */ landing?: number }
const N: Vec2 = [0, -1], E: Vec2 = [1, 0], S: Vec2 = [0, 1], W: Vec2 = [-1, 0], R = Math.SQRT1_2;
const [FRONT_A, FRONT_B] = [LOBBY_FRONT[1], LOBBY_FRONT[2]], FRONT_LONG = Math.hypot(FRONT_B[0] - FRONT_A[0], FRONT_B[1] - FRONT_A[1]);
/** The way out of the main doors, across the glazed corner of the lobby. */
export const FRONT_OUT: Vec2 = [(FRONT_B[1] - FRONT_A[1]) / FRONT_LONG, -(FRONT_B[0] - FRONT_A[0]) / FRONT_LONG];
const FLOOR = 4.15, ICE = 4.8, fh = (x: number, z: number, out: Vec2, width: number, extra: Partial<Door> = {}): Door => ({ b: FIELD_HOUSE, f: "main", at: [x, z], out, width, y: FLOOR, kind: "plain", ...extra });
const cif = (x: number, z: number, out: Vec2, width: number, extra: Partial<Door> = {}): Door => ({ b: ICEFIELD, f: "main", at: [x, z], out, width, y: ICE, kind: "plain", ...extra });
export const DOORS: Door[] = [
  fh((GOLD_NICHE.x0 + GOLD_NICHE.x1) / 2, GOLD[3] - GOLD_NICHE.deep, S, 2.1, { kind: "glass", landing: 3 }), fh(-218.35, FH[3], S, 1.1), fh(-211.7, FH[3], S, 1.2), fh(FH[2], -619.35, E, 3.1, { kind: "garage", h: 4.5, landing: 3 }),
  fh(FH[0], -592.85, W, 1.9), fh(FH[0], -607.1, W, 1.8), ...([[-615.9, 1.8], [-626.3, 1.2], [-630.4, 1.8], [-643.7, 2]] as Vec2[]).map(([z, w]) => fh(FH[0], z, W, w)),
  ...([[-278.2, 2], [-246.5, 2], [-240.3, 2], [-214.7, 2], [-208.9, 2], [-182.95, 1.5]] as Vec2[]).map(([x, w]) => fh(x, FH[1], N, w)),
  // Main doors of the Icefield, and the way out of the arena beside them
  cif((FRONT_A[0] + FRONT_B[0]) / 2, (FRONT_A[1] + FRONT_B[1]) / 2, FRONT_OUT, 4.4, { kind: "glass", landing: 3 }), cif(-89.02, -619.35, E, 1.98),
  // The corridor steps down towards the fitness wing, as the drive outside falls to the street
  ...([[-76.85, 4.8], [-68.05, 4.75], [-59.25, 4.6]] as Vec2[]).map(([x, y]) => cif(x, CORRIDOR[1], N, 1.7, { y })), cif(CORRIDOR[2], -594.9, E, 1.3, { y: 4.12 }),
  // Round the arena
  cif(-83.71, -631.3, E, 2.09), cif(-93.62, -649.88, [R, -R], 2.73, { slab: 2.2 }), cif((ARENA[0][0] + ARENA[7][0]) / 2 - 1.2, (ARENA[0][1] + ARENA[7][1]) / 2 + 1.2, [-R, -R], 1.9), cif(-163.55, -634.3, W, 1.86), cif(-166.05, -623.85, [-R, R], 2),
  cif(-147.82, -616.49, S, 1.3), cif(-145.75, -610.62, N, 1.12), cif(-166.42, -600.86, W, 2.04),
  // Along the south front
  cif(-159.65, LOW[13][1], S, 1.9), cif((VESTIBULE[0] + VESTIBULE[2]) / 2, VESTIBULE[3], S, 2.32, { kind: "glass" }), cif(LEAN[0], -584.94, W, 1.08), cif(GYM[0], -558.25, W, 2.12, { y: 4.06 }),
  cif((LINK[0] + LINK[2]) / 2, LINK[3], S, 2.29, { kind: "glass", y: 3.32 }), cif(-74.86, GYM3[3], S, 1.1, { y: 4.28 }), cif(-62.74, FITNESS[3], S, 2.04), cif(-41.7, FITNESS[3], S, 1.99),
  { b: PRESS_BOX, f: "main", at: [(PRESS[0] + PRESS[2]) / 2, PRESS[1]], out: N, width: 0.95, y: 4.07, kind: "plain", slab: PRESS[1] + 586.6 },
  // Brubacher House: the porch, the gallery and the cellar below it. The doors of both sheds
  { b: BRUBACHER, f: "brh", at: [-1.713, HOUSE[1]], out: N, width: 1.05, y: HOUSE_FLOOR, kind: "house" }, { b: BRUBACHER, f: "brh", at: [-1.416, HOUSE[3]], out: S, width: 1.05, y: HOUSE_FLOOR, kind: "house" }, { b: BRUBACHER, f: "brh", at: [1.432, HOUSE[3]], out: S, width: 1.1, y: CELLAR, kind: "house" },
  { b: FARM_SHED, f: "shed", at: [SHED[0], 0], out: W, width: 1.7, y: 0, kind: "house" }, { b: LOT_SHED, f: "main", at: [(OLD_SHED[0] + OLD_SHED[2]) / 2, OLD_SHED[3]], out: S, width: 1.7, y: OLD_SHED_FLOOR, kind: "house" },
];
/** Doors that open onto a stair or a deck instead of the ground. */
export const RAISED = (d: Door): boolean => d.b === BRUBACHER && d.y > 0;
export const doorPoint = ({ f, at: [u, v], out: [p, q] }: Door, out = 0, along = 0): Vec2 => at(f, u + p * out - q * along, v + q * out + p * along);
const doorRing = (d: Door, reach: number, half = d.width / 2 + 0.4): Vec2[] => [doorPoint(d, -0.15, -half), doorPoint(d, reach, -half), doorPoint(d, reach, half), doorPoint(d, -0.15, half)];
const theDoor = (b: string, x: number, z: number): Door => DOORS.reduce((best, d) => d.b === b && Math.hypot(d.at[0] - x, d.at[1] - z) < Math.hypot(best.at[0] - x, best.at[1] - z) || best.b !== b ? d : best);

// ---- Stairs and decks ----
const D0 = DATUM.main, B0 = DATUM.brh;
/** Both stairs from the upper level down to Lot W. The landing of the first is the walk from the doors. */
export const LOT_STAIRS: { x: number; width: number; from: number }[] = [{ x: -90.807, width: 2.86, from: LINK[3] }, { x: -74.86, width: 2.2, from: -549.2 }];
export const LOT_STAIR = { head: -547.6, foot: -539, top: 13.7, end: 10.64 };
/** The grandstand: ends of its bays, rows of each, and its levels. Every row is 0.8 m deep and 0.256 m high. */
export const STAND = { x0: -275.204, bay: 7.233, rows: [10, 10, 17, 17, 17, 10, 10], front: -569.546, back: -570.726, deck: D0 + 4.793, foot: PLATE, deep: 0.8, rise: 0.256, /** Steps from the lane to the walk along the front. */ stairs: [-274.45, -260.061, -245.595, -231.129], stairWidth: 1.33, aisles: [-274.605, -267.372, -260.139, -252.906, -245.673, -238.44, -231.207], aisle: 1.2 };
/** Small stand near the East Gate. */
export const SMALL_STAND = { x0: -192.5, x1: -185.3, front: -570.55, rows: 4, deep: 0.8, rise: 0.28 };
const standEnd = STAND.x0 + 7 * STAND.bay;
const brh = (u: number, v: number, du: number, dv: number): Pick<FlightSpec, "x" | "z" | "dx" | "dz"> => { const [x, z] = at("brh", u, v), [p, q] = at("brh", u + du, v + dv); return { x, z, dx: p - x, dz: q - z }; };
export const PORCH = { u: -1.713, out: -6.863, steps: -7.883, width: 2.1 }, GALLERY_OUT = 7.36, SIDE_STAIR = { v: 6.223, width: 1.53, foot: -9.155, y: -1.094 };
/** Stairs whose foot stands on the ground. */
export const GROUND_FLIGHTS: FlightSpec[] = [
  ...LOT_STAIRS.map(({ x, width, from }): FlightSpec => ({ x, z: LOT_STAIR.head, dx: 0, dz: 1, width, landing: LOT_STAIR.head - from, top: LOT_STAIR.top, foot: LOT_STAIR.end, run: LOT_STAIR.foot - LOT_STAIR.head, rest: 1.35 })),
  // Steps up to the grandstand
  ...STAND.stairs.map((x): FlightSpec => ({ x, z: STAND.front, dx: 0, dz: 1, width: STAND.stairWidth, landing: 0.1, run: 1.1, top: STAND.deck, foot: STAND.foot, timber: true })),
  // Brubacher House: the porch and the stair at the west end of the gallery
  { ...brh(PORCH.u, PORCH.out, 0, -1), width: PORCH.width, landing: HOUSE[1] - PORCH.out, run: PORCH.out - PORCH.steps, risers: 4, top: B0 + HOUSE_FLOOR, foot: B0, timber: true },
  { ...brh(HOUSE[0], SIDE_STAIR.v, -1, 0), width: SIDE_STAIR.width, landing: 0.1, run: HOUSE[0] - SIDE_STAIR.foot, top: B0 + HOUSE_FLOOR, foot: B0 + SIDE_STAIR.y, timber: true },
];
/** The walk along the front of the grandstand, its rows and aisles, the small stand and the gallery. Nothing on the ground meets them. */
const DECKS: FlightSpec[] = [
  { x: standEnd, z: (STAND.front + STAND.back) / 2, dx: 1, dz: 0, width: STAND.front - STAND.back, landing: standEnd - STAND.x0, run: 0.02, top: STAND.deck, foot: STAND.deck, timber: true },
  ...([[0, 2, 10], [2, 5, 17], [5, 7, 10]] as const).map(([a, b, rows]): FlightSpec => ({ x: STAND.x0 + (a + b) / 2 * STAND.bay, z: STAND.back - (rows - 1) * STAND.deep, dx: 0, dz: 1, width: (b - a) * STAND.bay, landing: STAND.deep, run: (rows - 1) * STAND.deep, risers: rows, top: STAND.deck + rows * STAND.rise, foot: STAND.deck, timber: true })),
  ...STAND.aisles.map((x, i): FlightSpec => { const rows = STAND.rows[i]; return { x, z: STAND.back - (rows - 0.5) * STAND.deep, dx: 0, dz: 1, width: STAND.aisle, landing: 0.1, run: (rows - 0.5) * STAND.deep, risers: rows * 2, top: STAND.deck + rows * STAND.rise, foot: STAND.deck, timber: true }; }),
  { x: (SMALL_STAND.x0 + SMALL_STAND.x1) / 2, z: SMALL_STAND.front - (SMALL_STAND.rows - 1) * SMALL_STAND.deep, dx: 0, dz: 1, width: SMALL_STAND.x1 - SMALL_STAND.x0, landing: SMALL_STAND.deep, run: (SMALL_STAND.rows - 1) * SMALL_STAND.deep, risers: SMALL_STAND.rows, top: PLATE + SMALL_STAND.rows * SMALL_STAND.rise, foot: PLATE, timber: true },
  { ...brh(HOUSE[2], (HOUSE[3] + GALLERY_OUT) / 2, 1, 0), width: GALLERY_OUT - HOUSE[3], landing: HOUSE[2] - HOUSE[0], run: 0.02, top: B0 + HOUSE_FLOOR, foot: B0 + HOUSE_FLOOR, timber: true, over: true },
];
export const a21Flights: FlightSpec[] = [...GROUND_FLIGHTS, ...DECKS];

// ---- Courts ----
const ASPHALT = 0x5c6168, GREEN = 0x3e7647, SANDY = 0xd6c39b, CLAY_RED = 0xc7a284, BOARDS = 0xa58a64, GRAVEL = 0xb6aea0;
export const FIELD_TONES = new Set([GREEN, SANDY, CLAY_RED, BOARDS]);
/** Small pad where the gravel walk from the drive ends between the fields, with two seats. */
const FIELD_PAD: Vec2[] = box([-375.6, -629, -368.8, -622.2]);
/** Board floors below the white tents; the west one runs on to the walk at the gate. */
export const TENT_FLOORS: Vec2[][] = [box([-294.6, -581.8, -283, -572.4]), box([-161.9, -561.9, -154.6, -549.6])];
export const COURTS: Court[] = [
  ...TENT_FLOORS.map((ring): Court => ({ ring, color: BOARDS })),
  { ring: TURF, color: GREEN }, { ring: LANE, lawns: [TURF], color: ASPHALT }, /* Before the west tent */ { ring: box([-294.6, -572.4, -283, -570]), color: ASPHALT }, /* Below the walk of the grandstand */ { ring: box([-276.8, -571.1, -220.2, -569.5]), color: ASPHALT }, { ring: SAND, color: SANDY }, { ring: CLAY, color: CLAY_RED },
  // Asphalt along the Field House: the apron at the west doors, the walk behind the stand with both gates, and the forecourt of the gold block
  { color: ASPHALT, ring: [[-297, -599.1], [-291.6, -608.7], [FH[0], -608.7], [FH[0], FH[3]], [-213.6, FH[3]], [GOLD[0], FH[3]], [GOLD[0], GOLD[3]], [GOLD_NICHE.x0, GOLD[3]], [GOLD_NICHE.x0, GOLD[3] - GOLD_NICHE.deep], [GOLD_NICHE.x1, GOLD[3] - GOLD_NICHE.deep], [GOLD_NICHE.x1, GOLD[3]], [GOLD[2], GOLD[3]], [GOLD[2], LOW[13][1]],
    [-153.6, LOW[13][1]], [-153.6, -590.1], [-160.2, -590.1], [-169.8, -582.2], [-204, -582.2], [-207.5, -586.6], [-213.6, -586.6], [-213.6, -570], [-220.2, -570], [-220.2, -586.6], [-276.8, -586.6], [-276.8, -570], [-283, -570], [-283, -587], [-292, -593], [-297, -594.1]] },
  // Concrete along the concourse to the vestibule, and round the corner to the side door
  { ring: [[-153.6, LOW[13][1]], [VESTIBULE[0], LOW[13][1]], [VESTIBULE[0], VESTIBULE[3]], [VESTIBULE[2], VESTIBULE[3]], [VESTIBULE[2], LOW[13][1]], [GYM[0], LOW[13][1]], [GYM[0], LEAN[1]], [LEAN[0], LEAN[1]], [LEAN[0], -583.6], [-128.6, -583.6], [-128.6, -587.4], [-138.9, -587.4], [-138.9, -590.1], [-153.6, -590.1]] },
  { ring: [[-125.7, -560.1], [GYM[0], -560.1], [GYM[0], -556.4], [-125.7, -556.4]] },
  // Forecourt of the Icefield, from the north drive round the loop to the last door of the corridor
  { ring: [[-83.71, -632.9], [-82.1, -632.9], [-82.1, -624.5], [-80.2, -620.6], [-80.2, -606.5], ...CIRCLE.filter(([, z], i) => i && z > -606.4 && z < -603).reverse(), [-46.5, -604.2], [-46.5, -596.8], [-50, -596.8], [-50, FITNESS[1]], [CORRIDOR[2], FITNESS[1]], [CORRIDOR[2], CORRIDOR[1]], ...[...LOBBY_FRONT].reverse(), [-89.02, -621.05], [-83.71, -621.05]] },
  // Walks along the walls join the doors of the Field House to the apron and the yard, and those of the fitness wing to the stair
  { ring: [[-286.6, -645.4], [FH[0], -645.4], [FH[0], -608.7], [-286.6, -608.7]] }, { ring: [[-279.7, FH[1] - 2.2], [FH[2], FH[1] - 2.2], [FH[2], FH[1]], [-279.7, FH[1]]] },
  { ring: [[-73.76, FITNESS[3]], [ANNEX[0], FITNESS[3]], [ANNEX[0], ANNEX[3]], [ANNEX[2], ANNEX[3]], [ANNEX[2], FITNESS[3]], [-40.2, FITNESS[3]], [-40.2, -560.6], [-48.1, -560.6], [-48.1, -555.5], [-61.9, -555.5], [-61.9, -560.6], [-73.76, -560.6]] },
  // From the glass doors of the link to the head of the stair
  { ring: [[LINK[0], LINK[3]], [LINK[2], LINK[3]], [LINK[2], -549.1], [LINK[0], -549.1]] },
  // Pad of the bicycle rack by the gold block, and the one beside the fields
  { ring: box([-192.4, -582.2, -187.6, -579.9]) }, { ring: FIELD_PAD, color: GRAVEL },
  // Bus stop on Columbia Street: the platform in the verge, and the place of the shelter behind the sidewalk
  { ring: box([-39.5, -469.4, -14.5, -465.8]) }, { ring: box([-40.2, -475, -31.7, -470]) },
  // Paved corner of Columbia Street and Hagey Boulevard, between both sidewalks
  { ring: [[-3.8, -482.2], [-8.4, -479.6], [-14.6, -479.6], [-14.6, -474.5], [-11.6, -470.2], [-7.6, -470], [-4.2, -473], [-3.6, -478]] },
  // Service yard between the Field House and the arena, with the alley south of the arena
  { road: true, ring: [[FH[2], -664], [-157.4, -664], [-157.4, ARENA[0][1]], ARENA[0], ARENA[7], LOW[0], LOW[1], LOW[2], LOW[3], LOW[4], LOW[5], LOW[6], LOW[7], LOW[8], LOW[9], LOW[10], LOW[11], [GOLD[2], LOW[11][1]], [GOLD[2], GOLD[1]], [FH[2], GOLD[1]]] },
  // Walk-out of the cellar of Brubacher House, below the gallery
  { ring: ringAt("brh", [[-4.4, HOUSE[3] - 0.1], [6.2, HOUSE[3] - 0.1], [6.2, 8.6], [-4.4, 8.6]]) },
];
for (const door of DOORS) if (door.slab) COURTS.push({ ring: doorRing(door, door.slab) });

const paving = COURTS.map(({ ring, lawns, road }) => { const has = ringTest(ring); return { road, on: (x: number, z: number) => has(x, z) && !lawns?.some(l => inside(x, z, l)) }; });
export const onCourt = (x: number, z: number): boolean => paving.some(c => c.on(x, z));
/** Bicycle racks: [place, way they face, loops]. */
export const RACKS: [Vec2, Vec2, number][] = [[[-63.6, -597.7], [0, -1], 5], [[-190, -581.05], [0, 1], 4]];
export const rackRing = ([[x, z], [u, v], n]: (typeof RACKS)[number], by = 0): Vec2[] => { const w = n * 0.4 + by, d = 0.93 + by; return ([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([p, q]): Vec2 => [x - v * p + u * q, z + u * p + v * q]); };

// ---- Routes ----
type Options = { width?: number; surface?: PathSurface; court?: true; name?: string };
const court = { court: true } as const, gravel = { surface: "gravel" as const }, asphalt = { surface: "asphalt" as const };
const line = (...points: Vec2[]): Vec2[] => points.map(p => site(...p)), out = (d: Door, reach = 1): Vec2 => site(...doorPoint(d, reach)), house = (u: number, v: number): Turn => at("brh", u, v), /** A corner that is not rounded, because another walk joins there. */ still = (u: number, v: number): Turn => [...at("brh", u, v), 0];
const to = (b: string, x: number, z: number, ...from: Vec2[]): [PathKind, Vec2[], Options] => ["footway", [...line(...from), out(theDoor(b, x, z), 0.9)], court];
const ROUTES: [PathKind, Vec2[], Options?][] = [
  // Gravel drive between Frank Tompa Drive and Columbia Street, and the paved one from it to the Field House
  ["service", way(12, [-340.12, -782.1], [-341.4, -765], [-342.3, -740], [-343, -700], [-343.5, -660], [-344.5, -625.94], [-345.4, -596.6, 0], [-346.5, -560], [-346.2, -479.6], [-345.69, -465.52]), { ...gravel, width: 5.2 }],
  ["service", line([-342.8, -596.6], [-296.4, -596.6]), { width: 5 }], ["service", line([-345.4, -596.6], [-342.8, -596.6]), court], ["footway", line([-296.4, -596.6], [-289.5, -595], [-285.6, -590.2], [-280, -588.6], [-279.9, -568.2]), court], ["footway", line([-280, -588.6], [-217, -588.6], [-206, -588.4], [-201.5, -583.4], [-197.2, -583.4], [-169.6, -583.2], [-160.8, -591.6], [-151, -591.6], [-138, -591.6], [-127.6, -588.8]), court],
  ["footway", line([-217, -588.6], [-217, -568.2]), { ...court, name: "East Gate" }], to(FIELD_HOUSE, -197.2, -585, [-197.2, -583.4]), to(FIELD_HOUSE, -218.3, -591, [-218.35, -588.6]), to(FIELD_HOUSE, -211.7, -591, [-211.7, -588.5]), to(FIELD_HOUSE, -284, -592.8, [-289.5, -595]), to(FIELD_HOUSE, -284, -607, [-289.5, -595], [-287.4, -605]),
  // Lane round the turf
  ["footway", line([-279.9, -568.2], [-322.4, -568.1], [-326.6, -563.9], [-326.6, -495], [-322.4, -491.1], [-178, -491.1], [-174, -495], [-174, -564], [-178, -568.1], [-217, -568.2], [-279.9, -568.2]), court],
  ["footway", line([-279.9, -588.6], [-279.9, -568.2]), { ...court, name: "West Gate" }],
  // From the lane round the end of the berm down to Lot W, and the gravel walk from the lot up to the vestibule
  ["footway", way(5, [-174.4, -493.5, 0], [-169.5, -487.4], [-161, -484.8], [-155.9, -485.3], [-148.8, -487.8], [-140, -496.4], [-134.9, -499.5], [-118.4, -500.2, 0]), { ...asphalt, width: 3 }],
  ["footway", way(4, [-118.1, -535.4, 0], [-121.8, -535.6, 2.6], [-124.6, -546.6], [-126.6, -551], [-132, -555.2], [-135.5, -560], [-136.8, -567], [-136.9, -580], [-136.9, -587.5, 0]), { ...gravel, width: 3 }], ["footway", line([-136.9, -587.5], [-138, -591.6]), court],
  to(ICEFIELD, -159.6, -593, [-159.65, -590.8]), to(ICEFIELD, -127.5, -590, [-127.6, -588.8]), ["footway", [...line([-127.6, -588.8]), out(theDoor(ICEFIELD, -126, -585), 1)], court], ["footway", [out(theDoor(ICEFIELD, -122.5, -558), 2.4), out(theDoor(ICEFIELD, -122.5, -558), 0.9)], court], ["footway", [site(-134.6, -558.25), out(theDoor(ICEFIELD, -122.5, -558), 2.8)], { ...gravel, width: 2.2 }],
  // Walks at the head of both stairs to Lot W
  ["footway", [out(theDoor(ICEFIELD, -90.8, -554.6), 0.9), site(-90.807, -547.8)], court], ["footway", [out(theDoor(ICEFIELD, -74.9, -562.8), 0.4), site(-74.86, -549.1)], { width: 2.2 }],
  // Drive from Hagey Boulevard to the loop, and on north to the gravel lot
  ["service", line([-46.6, -608.35], [-5.3, -608.1], [8.88, -607.82]), { width: 8.3 }], ["service", line([-80.1, -624.4], [-80.1, -639.1]), { width: 4 }],
  ["footway", line([-84.4, -600], [-78.6, -604.4], [-85.4, -611], [-85.4, -619.3]), court], ["footway", line([-78.6, -604.4], [-74, -601.6], [-59.2, -600.4], [-51.1, -600.4], [-51.1, -594.9]), court], to(ICEFIELD, -86, -600, [-84.4, -600]), to(ICEFIELD, -89, -619.3, [-85.4, -619.3]),
  to(ICEFIELD, -76.9, -597, [-76.85, -601.8]), to(ICEFIELD, -68, -597, [-68.05, -601.1]), to(ICEFIELD, -59.2, -597, [-59.2, -600.4]), to(ICEFIELD, -52.4, -595, [-51.1, -594.9]), ["footway", [site(-85.4, -619.3), site(-82.9, -621.4), out(theDoor(ICEFIELD, -83.7, -631), 0.8)], court],
  // From the service yard up to the lot in the wood, and out of it to Frank Tompa Drive
  ["service", way(4, [-166.6, -661, 0], [-161, -666.6], [-150, -676.6], [-144.6, -681.6], [-144.6, -687.4, 0]), { width: 5.2 }], ["service", line([-155.45, -780.92], [-155.45, -753.2]), { ...gravel, width: 5.2 }],
  ["service", line([-171.4, -601], [-171.4, -640], [-166.6, -661]), court], ["service", line([-171.4, -614.6], [-150, -614.2]), court],
  // To Brubacher House: its drive, the lake trail, and the walk round the house
  ["service", way(3, [-356.5, -782.52], [-366, -781.4], [-375.85, -780.6, 0], [-401.2, -781.3]), { ...gravel, width: 4.6 }], ["footway", line([-417.4, -781.9], [-418.21, -781.95]), gravel],
  ["footway", [site(-375.85, -780.6), ...way(4, [-376.4, -772], house(-1.713, -10.4)), at("brh", PORCH.u, PORCH.steps)].map((p, i, all) => i === all.length - 1 ? site(...p) : p), { width: 1.7 }],
  ["footway", way(3, still(-1.713, -10.4), house(-6.4, -10.4), house(-8.4, -5), still(-8.7, -0.6), house(-11, 3), still(-11.4, SIDE_STAIR.v), house(-11.2, 9.4), house(-9.4, 11.2), house(-0.6, 11.2), still(-0.6, 8.55)), { width: 1.6 }], ["footway", way(0, house(-11.4, SIDE_STAIR.v), house(SIDE_STAIR.foot - 0.02, SIDE_STAIR.v)), { width: 1.6 }], ["footway", way(3, house(-8.7, -0.6), [-392, -757.6], [-406.4, -758.4]), { width: 1.7 }],
  // Gravel stub to the fields
  ["footway", line([-344.5, -625.94], [-369, -625.6]), { ...gravel, width: 3.4 }],
  // From the way out of the arena over the worn ground to the north drive
  ["footway", way(2, doorPoint(theDoor(ICEFIELD, -93.6, -649.9), 2, 0), doorPoint(theDoor(ICEFIELD, -93.6, -649.9), 5.8), [-81.8, doorPoint(theDoor(ICEFIELD, -93.6, -649.9), 5.8)[1]]), { ...gravel, width: 2.2 }],
];
/** Mapped paths that are drawn anew, by both ends in plot metres. */
const REPLACED: [Vec2, Vec2][] = [
  [[-340.1, -782.1], [-345.7, -465.5]], [[-342.7, -596.5], [-284.3, -595.9]], [[-289.5, -596], [-129, -590.4]], [[-279.2, -567.1], [-216, -567]], [[-279.1, -588.2], [-279.2, -565.7]], [[-215.7, -588.3], [-216, -565.6]], [[-287.6, -592.7], [-284.3, -592.7]], [[-196.5, -583.5], [-196.7, -584.8]], [[-161.9, -590.3], [-161.9, -592.5]],
  [[-175.3, -492.3], [-134.9, -499.3]], [[-134.9, -499.3], [-108.8, -499.6]], [[-108.6, -529.7], [-136.6, -590.4]], [[-91.4, -538.5], [-91.4, -529.5]], [[-74.5, -557.7], [-75, -529.4]], [[-57.9, -608.3], [8.9, -607.8]], [[-57.9, -608.3], [-57.9, -608.3]], [[-84.6, -600.7], [-74.2, -606.3]], [[-75.3, -616.9], [-86, -617.1]], [[-53.2, -593.5], [-71.7, -604.2]],
  [[-72.4, -620.3], [-72.8, -658.2]], [[-51.5, -649.2], [-49.4, -737]], [[-155.4, -746.8], [-155.4, -746.8]], [[-155.5, -780.9], [-155.4, -746.8]], [[-163.6, -661], [-136.5, -691.8]], [[-174.2, -598.2], [-163.6, -661]], [[-173.6, -612.6], [-142.6, -612.2]], [[-48.9, -511.7], [-108.7, -512.1]], [[-48.9, -511.7], [-48.9, -511.7]],
  [[-436.6, -758.5], [-411.5, -758.4]], [[-411.5, -758.4], [-411.5, -781.8]], [[-411.5, -781.8], [-356.5, -782.5]], [[-375.9, -780.2], [-380.6, -746]], [[-368.2, -625.5], [-342.3, -625.9]],
];
/** Paths that keep their place in the network on a better line: both ends in plot metres and the new points. */
const MOVED: [Vec2, Vec2, Vec2[]][] = [
  // From the edge of Lot W to Hagey Boulevard, to the corner of Columbia Street, and the lake trail up to the farm lot
  [[-48.8, -529.3], [5.1, -539.4], way(4, [-45.8, -529.3], [-34, -529], [-25.6, -532.7], [-13, -538], [-2.8, -539.1], [5.14, -539.44])], [[-26.5, -492.1], [-5.8, -471.8], way(3, [-22.1, -488.3], [-22.1, -481.6], [-18.8, -478], [-14, -478, 0], [-5.8, -471.8])], [[-512.3, -782.3], [-411.5, -781.8], way(0, [-512.28, -782.27], [-442, -782.3], [-418.21, -781.95])],
];

export function withA21Access(world: WorldData): WorldData {
  const both = (p: Path, a: Vec2, b: Vec2) => { const u = toSite(...p.points[0]), v = toSite(...p.points[p.points.length - 1]); return near(u, a) && near(v, b) || near(u, b) && near(v, a); };
  const gone = (p: Path) => REPLACED.some(([a, b]) => both(p, a, b));
  const moved = (p: Path): Path => { const own = MOVED.find(([a, b]) => both(p, a, b)); return own ? { ...p, points: near(toSite(...p.points[0]), own[0]) ? own[2] : [...own[2]].reverse() } : p; };
  const kept = world.paths.filter(p => !gone(p)).map(moved);
  // Paths join where they share a point, so rounded ends move onto the mapped points beside them
  const nodes = kept.flatMap(p => p.points).filter(([e, n]) => e > -900 && e < -200 && n > 200 && n < 650), snapped = (q: Vec2): Vec2 => nodes.reduce<[Vec2, number]>((best, n) => { const d = Math.hypot(n[0] - q[0], n[1] - q[1]); return d < best[1] ? [n, d] : best; }, [q, 0.2])[0];
  const routes = ROUTES.map(([kind, points, options = {}]): Path => ({ kind, ...options, points: points.map(snapped) } as Path)), known = new Set((world.parking ?? []).map(l => l.id)), map = (r: Vec2[]) => r.map(p => site(...p));
  const own = (id: string): ParkingLot => { const { ring, holes, road } = A21_LOTS[id]; return { id, footprint: map(ring), holes: holes?.map(map), ...(road ? { road } : {}), surveyed: true } as ParkingLot; };
  return {
    ...world, buildings: a21Buildings(world), paths: [...kept, ...routes],
    parking: [...(world.parking ?? []).map(l => A21_LOT_IDS.has(l.id) ? { ...l, ...own(l.id) } : l), ...Object.keys(A21_LOTS).filter(id => !known.has(id)).map(own)],
  };
}

// ---- Paint ----
type Quad = [Vec2, Vec2, Vec2, Vec2];
/** Strokes of the letters in the end zone: metres are added by the painter. The first number runs along the line, the second up the letter. */
const GLYPHS: Record<string, { wide: number; strokes: Vec2[][] }> = {
  W: { wide: 1.35, strokes: [[[0.05, 1], [0.35, 0], [0.675, 0.86], [1, 0], [1.3, 1]]] }, A: { wide: 1, strokes: [[[0.02, 0], [0.5, 1], [0.98, 0]], [[0.22, 0.3], [0.78, 0.3]]] }, T: { wide: 0.86, strokes: [[[0, 0.92], [0.86, 0.92]], [[0.43, 0], [0.43, 0.9]]] },
  E: { wide: 0.72, strokes: [[[0.1, 0], [0.1, 1]], [[0.1, 0.92], [0.72, 0.92]], [[0.1, 0.5], [0.66, 0.5]], [[0.1, 0.08], [0.72, 0.08]]] }, L: { wide: 0.7, strokes: [[[0.1, 0], [0.1, 1]], [[0.1, 0.08], [0.7, 0.08]]] },
  R: { wide: 0.82, strokes: [[[0.1, 0], [0.1, 1]], [[0.1, 0.92], [0.5, 0.92], [0.7, 0.8], [0.7, 0.58], [0.5, 0.42], [0.1, 0.42]], [[0.42, 0.42], [0.76, 0]]] },
  O: { wide: 1.05, strokes: [Array.from({ length: 17 }, (_, i): Vec2 => [0.525 + 0.43 * Math.cos(i * Math.PI / 8), 0.5 + 0.42 * Math.sin(i * Math.PI / 8)])] },
};
export function a21Paint(): { quads: Quad[]; color: number; lift?: number }[] {
  const line = (into: Quad[], half: number, ...points: Vec2[]) => points.slice(1).forEach(([x1, z1], i) => {
    const [x0, z0] = points[i], l = Math.hypot(x1 - x0, z1 - z0); if (l < 0.01) return; const u = (x1 - x0) / l * half, v = (z1 - z0) / l * half;
    into.push([site(x0 - u - v, z0 - v + u), site(x1 + u - v, z1 + v + u), site(x1 + u + v, z1 + v - u), site(x0 - u + v, z0 - v - u)]);
  });
  const slab = (into: Quad[], [a, b, c, d]: Box) => into.push([site(a, b), site(c, b), site(c, d), site(a, d)]);
  const light: Quad[] = [], navy: Quad[] = [], white: Quad[] = [], gold: Quad[] = [], crest: Quad[] = [], lawn: Quad[] = [], base: Quad[] = [];
  // Warrior Field: bands of ten yards, dark end zones, the yard lines and the lines for soccer
  const { x, z, goal, end, side } = PITCH, yards = goal / 11, n = z - side, s = z + side;
  for (let i = 1; i < 11; i += 2) slab(light, [x - goal + 2 * yards * i, n, x - goal + 2 * yards * (i + 1), s]);
  slab(navy, [x - end, n, x - goal, s]); slab(navy, [x + goal, n, x + end, s]);
  line(white, 0.345, [x - end - 0.35, n - 0.35], [x + end + 0.35, n - 0.35], [x + end + 0.35, s + 0.35], [x - end - 0.35, s + 0.35], [x - end - 0.35, n - 0.35]);
  for (let i = 0; i <= 22; i++) { const p = x - goal + yards * i; line(white, i % 22 ? 0.084 : 0.17, [p, n + 0.1], [p, s - 0.1]); }
  for (let i = 1; i < 110; i++) if (i % 5) for (const q of [n + 0.5, z - 7.5, z + 7.5, s - 0.5]) { const p = x - goal + yards / 5 * i; line(white, 0.05, [p, q - 0.35], [p, q + 0.35]); }
  const pitch = (into: Quad[], half: number, [a, b, c, d]: Box, long: "x" | "z", area = 16.5) => {
    const across = long === "x", mid: Vec2 = [(a + c) / 2, (b + d) / 2], L = (across ? c - a : d - b) / 2, H = (across ? d - b : c - a) / 2, p = (u: number, v: number): Vec2 => across ? [mid[0] + u, mid[1] + v] : [mid[0] + v, mid[1] + u];
    line(into, half, p(-L, -H), p(L, -H), p(L, H), p(-L, H), p(-L, -H)); line(into, half, p(0, -H), p(0, H)); line(into, half, ...arc(0, 0, 9.15, 0, 360, 32).map(([u, v]) => p(u, v)));
    for (const q of [-1, 1]) { line(into, half, p(q * L, -20.15), p(q * (L - area), -20.15), p(q * (L - area), 20.15), p(q * L, 20.15)); line(into, half, p(q * L, -9.16), p(q * (L - 5.5), -9.16), p(q * (L - 5.5), 9.16), p(q * L, 9.16)); line(into, half, ...arc(0, 0, 9.15, -52, 52, 10).map(([u, v]) => p(q * (L - 11 - u), v))); }
  };
  pitch(gold, 0.05, [x - goal, z - 31.58, x + goal, z + 31.58], "x");
  // The name runs from north to south, with the tops of its letters to the east
  const text = "WATERLOO", gap = 0.2, size = 6.4, long = [...text].reduce((sum, c) => sum + GLYPHS[c].wide + gap, -gap) * size; let at0 = z - long / 2;
  for (const c of text) { const g = GLYPHS[c]; for (const stroke of g.strokes) line(gold, 0.55, ...stroke.map(([p, q]): Vec2 => [x + (goal + end) / 2 - size / 2 + q * size, at0 + p * size])); at0 += (g.wide + gap) * size; }
  // Plain crest in the middle
  const shield = (into: Quad[], k: number) => { const p = (u: number, v: number): Vec2 => site(x + u * k, z + v * k); into.push([p(-3.4, -3.8), p(3.4, -3.8), p(3.4, 0.4), p(-3.4, 0.4)], [p(-3.4, 0.4), p(3.4, 0.4), p(2, 3), p(-2, 3)], [p(-2, 3), p(2, 3), p(0.01, 4.6), p(-0.01, 4.6)]); };
  shield(crest, 1); const inner: Quad[] = []; shield(inner, 0.82);
  // Grass pitches and the diamond
  for (const { box: r, long: way, kind } of PITCHES) {
    if (kind === "soccer" && r[2] - r[0] > 50) pitch(lawn, 0.06, r, way); else if (kind === "soccer") pitch(lawn, 0.06, r, way, 12);
    else { const [a, b, c, d] = r; line(lawn, 0.06, [a, b], [c, b], [c, d], [a, d], [a, b]); for (const t of [0.08, 0.27, 0.5, 0.73, 0.92]) line(lawn, 0.06, [a + (c - a) * t, b], [a + (c - a) * t, d]); }
  }
  line(lawn, 0.07, [-413, HOME[1]], [-470, HOME[1]]); line(lawn, 0.07, [HOME[0], -686], [HOME[0], -630]); line(base, 0.05, [-385.4, HOME[1]], [-413, HOME[1]]); line(base, 0.05, [HOME[0], -713.4], [HOME[0], -686.5]);
  for (const [u, v] of [[0, 0], [-18.3, 0], [0, 18.3], [-18.3, 18.3], [-6.5, 6.5]]) slab(base, [HOME[0] + u - 0.25, HOME[1] + v - 0.25, HOME[0] + u + 0.25, HOME[1] + v + 0.25]);
  return [{ quads: light, color: 0x4a8a50 }, { quads: navy, color: 0x232c44 }, { quads: white, color: 0xe9e8e2, lift: 0.02 }, { quads: gold, color: 0xd7a62c, lift: 0.024 }, { quads: crest, color: 0xd7a62c, lift: 0.028 }, { quads: inner, color: 0x232c44, lift: 0.032 }, { quads: base, color: 0xf0eee6, lift: 0.016 }, { quads: lawn, color: 0xe6e8df, lift: -0.13 }];
}
