import type { ParkingLot, Path, PathKind, PathSurface, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { site, toSite, type FlightSpec } from "./a05Site";
import { at, bridgeAt, BRIDGE_GATE, DATUM, FRAMES, HOUSES, MKV, MKV_COMMONS, MKV_FLOOR, REV_COMMONS, REV_FLOOR, REV_NORTH, REV_SOUTH, ringAt, SHED, TUTORS, WELL, YARD_LEVEL, a19Buildings, type Frame } from "./a19Plans";
import type { Court } from "./a14Site";
import { pointInRing as inside, ringTest } from "./pavement";
import { ZONES } from "./zones";

// Ground plan of Ron Eydt Village, Mackenzie King Village and the Tutor's
// Houses (A19). Outlines beside a building are given in its own axes, the
// others in local metres east and north. All of them are kept in plot metres.

const OUTLINE = ZONES.get("A19")!;
export const inA19 = (e: number, n: number): boolean => inside(e, n, OUTLINE);
const near = (a: Vec2, b: Vec2, reach = 0.35) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
const L = (...points: Vec2[]): Vec2[] => points.map(p => toSite(...p));
const R = (...points: Vec2[]): Vec2[] => ringAt("rev", points);
const M = (...points: Vec2[]): Vec2[] => ringAt("mkv", points);
const rect = (a: number, b: number, c: number, d: number): Vec2[] => [[a, b], [c, b], [c, d], [a, d]];
/** Corner of an outline or line, with the radius of its curve. */
type Turn = [a: number, b: number, r?: number];
/** Points with a curve instead of each sharp corner. An open line keeps its ends. */
const eased = (points: Turn[], r: number, open = false): Vec2[] => points.flatMap(([a, b, own = r], i): Vec2[] => {
  const n = points.length, p = points[(i + n - 1) % n], q = points[(i + 1) % n]; if (own <= 0 || open && (!i || i === n - 1)) return [[a, b]];
  const cut = ([u, v]: Turn): Vec2 => { const l = Math.hypot(u - a, v - b), t = Math.min(own, l * 0.48) / l; return [a + (u - a) * t, b + (v - b) * t]; }, from = cut(p), to = cut(q);
  return Array.from({ length: 6 }, (_, k): Vec2 => { const t = k / 5, w = 1 - t; return [w * w * from[0] + 2 * w * t * a + t * t * to[0], w * w * from[1] + 2 * w * t * b + t * t * to[1]]; });
});
/** The same for a route in plot metres, in local ones. */
const way = (r: number, ...points: Turn[]): Vec2[] => eased(points, r, true).map(p => site(...p));
const local = (f: Frame, u: number, v: number): Vec2 => site(...at(f, u, v));

// ---- Yards at the ends of the drives ----
// Every drive ends at something. The one at the main entrance turns round a hatched island of paint. The two in the
// corners of the quads run up to the doors there, and the one in the west is the loading yard of the kitchen.
const TURN: [e: number, n: number, r: number] = [-864, -47, 10.2];
const round = ([e, n, r]: [number, number, number]): Vec2[] => Array.from({ length: 32 }, (_, i): Vec2 => { const t = i / 32 * Math.PI * 2; return [e + r * Math.cos(t), n + r * Math.sin(t)]; });
/** Outlines in the axes of Ron Eydt Village. Corners without a curve stand in the wall. */
export const YARD_RINGS: Record<string, Turn[]> = {
  "a19-north": [[57.88, -86.35, 0], [55.8, -80.6, 4], [48.5, -77.4, 2], [44.3, -77.4, 0], [44.3, -67.05, 0], [48.45, -62.95, 0], [63.5, -62.95, 0], [63.5, -65.2, 2.5], [67.4, -69, 4], [66.6, -76.5, 5], [62.95, -84.98, 0]],
  "a19-west": [[-44.94, -66, 0], [-44.6, -55.5, 6], [-40.6, -46.6, 6], [-31, -44.7, 5], [-18.5, -50.9, 0], [-18.5, -61.3, 0], [-23.6, -61.3, 0], [-23.6, -67.2, 1], [-32.4, -67.2, 1.5], [-34.2, -61.6, 3], [-39.2, -60.4, 2], [-40.6, -66, 0]],
  "a19-south": [[-42.46, 93.32, 0], [-45.6, 88.4, 4], [-54.2, 82.6, 6], [-54.6, 70, 5], [-50.6, 66.2, 2.5], [-50.6, 63.3, 0], [-33.35, 63.3, 0], [-29.15, 67.5, 0], [-29.15, 80.4, 0], [-31.6, 80.4, 2], [-35.6, 86.4, 4], [-37.6, 92.4, 0]],
};
export const A19_CIRCLES: ParkingLot[] = [{ id: "a19-entrance", ring: round(TURN) }, ...Object.entries(YARD_RINGS).map(([id, ring]) => ({ id, ring: eased(ring, 0).map(([u, v]) => local("rev", u, v)) }))].map(({ id, ring }) => ({ id, footprint: ring, road: true, surveyed: true } as ParkingLot));
/** Paved in one with the drives that open into them, and without bays. */
export const A19_ROAD_LOTS = new Set(["a19-entrance", ...Object.keys(YARD_RINGS)]);

// ---- Small lots ----
/** A strip beside a drive: metres along it from a point on its middle line, and metres to its left. */
const beside = ([e, n]: Vec2, [u, v]: Vec2) => (s: number, off: number): Vec2 => [e + u * s - v * off, n + v * s + u * off];
const entrance = beside([-841.2, -33.4], [0.848, 0.53]), tutors = beside([-829.2, 28], [0.897, 0.442]);
export const A19_LOTS: Record<string, Vec2[]> = {
  // Three bays before the entrance of Ron Eydt Village, and five at the corner of the Tutor's Houses
  // The east edges of both north car parks run on in the kerb of their drives
  w142431350: [[-869.07, 111.67], [-862.04, 115.15], [-780.85, 155.34], [-774.46, 158.5], [-783.56, 176.64], [-878.17, 129.8]],
  w142431347: [[-976.49, 60.2], [-967.73, 64.53], [-887.49, 104.23], [-881.9, 106.99], [-890.71, 124.53], [-981.28, 79.73], [-985.29, 77.75]],
  w573764362: [entrance(-10.6, 1), entrance(-1.5, 1), entrance(-1.5, 8.6), entrance(-10.6, 8.6)], w175808942: [tutors(3.4, 1), tutors(17.2, 1), tutors(17.2, 8.4), tutors(3.4, 8.4)],
};
export const A19_LOT_IDS = new Set([...Object.keys(A19_LOTS), ...A19_ROAD_LOTS]);
const row = (a: Vec2, b: Vec2, bays: number, deep: Vec2, extra: Partial<BayRow> = {}): BayRow => { const [p, q, r] = [toSite(...a), toSite(...b), toSite(a[0] + deep[0], a[1] + deep[1])]; return { first: p, last: q, bays, depth: [r[0] - p[0], r[1] - p[1]], ...extra }; };
export const A19_ROWS: BayRow[] = [
  row(entrance(-10.2, 8.3), entrance(-1.9, 8.3), 3, [0.53 * 5, -0.848 * 5], { reserved: [0] }), row(tutors(3.7, 8.1), tutors(16.9, 8.1), 5, [0.442 * 5, -0.897 * 5]),
  // The two lots along Columbia Street, in plot metres: a full row in the north, and one between the two mouths in the south
  { first: [-797.6, -425.1], last: [-697, -424.8], bays: 37, depth: [0, 5.2] }, { first: [-790.3, -406], last: [-701, -405.7], bays: 33, depth: [0, -5.2] },
  { first: [-678, -423.9], last: [-577, -423.7], bays: 37, depth: [0, 5.2] }, { first: [-672.9, -404.1], last: [-582.5, -403.9], bays: 33, depth: [0, -5.2] },
];

// ---- Courts ----
export const PLAY = 0x5a5d61;
/** Three basketball courts side by side on one dark surface. Middle in plot metres, way of the long sides of each, half
 * the length and width of the surface, and the size and spacing of the courts. */
export const FIELD = { x: -663.19, z: -171.83, turn: 1.173, half: [13.3, 22.6] as Vec2, long: 22.6, wide: 12.4, gap: 14.1 };
export const COURT_SHIFTS = [-FIELD.gap, 0, FIELD.gap];
/** A place on that surface: metres along the courts and across them. */
export const onField = (a: number, w: number): Vec2 => { const c = Math.cos(FIELD.turn), s = Math.sin(FIELD.turn); return [FIELD.x + a * c + w * s, FIELD.z - a * s + w * c]; };
export const FIELD_RING: Vec2[] = (([a, w]) => eased([[-a, -w], [a, -w], [a, w], [-a, w]], 5).map(([p, q]) => onField(p, q)))(FIELD.half);
/** Boards round both ends, as open lines on the surface. The long sides between them stay open. */
export const BOARDS: Vec2[][] = [-1, 1].map(k => (([a, w]) => eased([[-a + 0.35, k * 14.9], [-a + 0.35, k * (w - 0.35)], [a - 0.35, k * (w - 0.35)], [a - 0.35, k * 14.9]], 4.8, true).map(([p, q]) => onField(p, q)))(FIELD.half));
/** Colour of the trail along the creek. */
export const TRAIL = 0x5d666c;
/** The trail is wider beside the shed, up to its double door in the west and its roller door in the south. */
export const SHED_PADS: Vec2[][] = [[[-682.6, -208.5], [-688.7, -206.9], [-679.2, -197.9], [-675.25, -195.4], [-677.64, -204.2], [-681.2, -203.2]]];
/** Here the asphalt of the drive to the common rooms of Mackenzie King Village ends in a straight seam. */
const DRIVE_END: Vec2 = [-623, -311.15];
export const COURTS: Court[] = [
  // Ron Eydt Village: before the main entrance, at the north door, in the corner of the north quad and at the platform in the west
  { ring: eased([...R([16.4, 2.6], [16.4, 5]), [-754.6, -266.6], [-750.2, -258.4], [-745, -260], ...R([33.4, 9.4], [34.9, 5.2], [34.9, 1.2]), [-742.1, -279.6], [-741.4, -282.2], [-739.2, -286.2], [-739.9, -289.2], ...R([37.4, -8.7], [30, -8.7], [24, 0])] as Turn[], 1.4) }, { ring: R([33.4, 1.4], [35.5, 1.4], [35.5, 4.7], [33.4, 4.7]) },
  { ring: R([24.7, -27.6], [24.7, -41], [26, -41], [29.6, -32.1], [31.86, -31.21], [33.87, -28.65], [31.01, -28.88], [29.4, -27.6]) }, { ring: R([41.8, -51.3], [41.8, -56.1], [37.4, -60.5], [34.6, -60.5], [34.4, -55.6], [38.6, -51.3]) },
  { ring: R([-24.6, -59], [-18.5, -59], [-18.5, -51.6], [-24.6, -51.6]) },
  // Mackenzie King Village: the west entrance and the service door beside it
  { ring: M([-79.2, -5.5], [-58.9, -5.5], [-58.9, 1.5], [-61.2, 1.9], [-79.2, 1.4]) }, { ring: M([-65, -11.6], [-61.8, -11.6], [-61.8, -9.9], [-60.8, -9.9], [-60.8, -5.4], [-65, -5.4]) },
  // One paving with a straight edge runs from the end of the drive along the common rooms, past the stair tower and South 8
  { ring: eased([[DRIVE_END[0], -313.75, 0], [-621, -315.2, 2], ...M([-19.3, 3.5]).map((p): Turn => [...p, 0]), ...M([33.4, 3.2], [37.5, 5.6], [44, 4.6], [43.9, 1.1], [45.4, 1.1], [45.4, -7.8], [50.6, -7.8], [50.6, -4.1], [52.6, -4.1], [64.1, -2.52]).map((p): Turn => [...p, 0]), [-547.45, -290.6, 1], [-547.8, -288.3, 0], [-556.2, -288.2, 6], ...M([38, 12.9]).map((p): Turn => [...p, 8]), ...M([-10, 12.9]).map((p): Turn => [...p, 6]), [DRIVE_END[0], -308.55, 0]], 0) },
  // The yard behind the north-east wing
  { ring: M([32.6, -32.2], [40.9, -35.6], [42.9, -30.33], [34.8, -26.75]) },
  // Head of the stair from the common rooms to the courtyard
  { ring: M([-16.2, -11.2], [-12.9, -11.2], [-12.9, -8.6], [-16.2, -8.6]) },
  { ring: FIELD_RING, color: PLAY }, ...SHED_PADS.map((ring): Court => ({ ring, color: TRAIL })),
  // Where the drive to the west yard leaves the lane, the kerb runs on in one line
  { ring: rect(-804.9, -395.5, -795, -393.17), road: true },
  // Patios behind the Tutor's Houses
  ...HOUSES.map(({ south, deck: [a, b] }): Court => ({ ring: rect(a + 0.2, south - 0.1, b - 0.2, south + 3.6) })),
];

// ---- Entrances ----
export interface Door { b: string; f: Frame; /** Middle of the doorway and the way out, in the axes of the building. */ at: Vec2; out: Vec2; width: number; /** Threshold above the datum. Without it the door stands on the ground as it is. */ y?: number; /** Slab in the lawn. */ slab?: true; /** How far the level ground reaches, 2 m if not given. */ landing?: number; plain?: true; /** In the slanted corner wall where a drive ends. */ corner?: true }
const D = Math.SQRT1_2;
export const DOORS: Door[] = [
  { b: REV_COMMONS, f: "rev", at: [24.97, 3.78], out: [0, 1], width: 2.2, y: REV_FLOOR }, { b: REV_COMMONS, f: "rev", at: [31.98, -8.12], out: [0, 1], width: 2.2, y: REV_FLOOR }, { b: REV_COMMONS, f: "rev", at: [24.98, -32.25], out: [1, 0], width: 2.2, y: REV_FLOOR },
  { b: REV_COMMONS, f: "rev", at: [-18.73, -57.2], out: [-1, 0], width: 1.9, plain: true }, { b: REV_COMMONS, f: "rev", at: [-18.73, -53.6], out: [-1, 0], width: 1.9, plain: true },
  // The north quad
  { b: REV_NORTH, f: "rev", at: [40.55, -57.23], out: [-D, D], width: 1.6, y: 0.6 }, { b: REV_NORTH, f: "rev", at: [38.45, -59.31], out: [-D, D], width: 1.6, y: 0.6 }, { b: REV_NORTH, f: "rev", at: [13, -88.56], out: [0, 1], width: 1.6, slab: true },
  { b: REV_NORTH, f: "rev", at: [77.8, -26.03], out: [0, 1], width: 1.6, slab: true }, { b: REV_NORTH, f: "rev", at: [69.54, -32], out: [-1, 0], width: 1.6, slab: true }, { b: REV_NORTH, f: "rev", at: [35.29, 3.03], out: [-1, 0], width: 1, y: 0.62, plain: true }, { b: REV_NORTH, f: "rev", at: [-20.5, -67.86], out: [0, 1], width: 1, slab: true, plain: true },
  // In the corners where the drives end, two doors side by side
  ...([[45.87, -65.87], [47.25, -64.49]] as Vec2[]).map((at): Door => ({ b: REV_NORTH, f: "rev", at, out: [D, -D], width: 1.1, plain: true, corner: true })), ...([[-32.14, 64.9], [-30.76, 66.3]] as Vec2[]).map((at): Door => ({ b: REV_SOUTH, f: "rev", at, out: [-D, D], width: 1.1, plain: true, corner: true })),
  // The south quad
  { b: REV_SOUTH, f: "rev", at: [-26.81, 54.1], out: [1, 0], width: 1.6, slab: true }, { b: REV_SOUTH, f: "rev", at: [-19.6, 60.54], out: [0, -1], width: 1.6, slab: true }, { b: REV_SOUTH, f: "rev", at: [-54.51, 31], out: [1, 0], width: 1.6, slab: true },
  { b: REV_SOUTH, f: "rev", at: [4.1, 88.91], out: [0, -1], width: 1.6, slab: true }, { b: REV_SOUTH, f: "rev", at: [-33.74, -1.9], out: [1, 0], width: 1, slab: true, plain: true }, { b: REV_SOUTH, f: "rev", at: [36.92, 68.21], out: [0, -1], width: 1, slab: true, plain: true },
  // Mackenzie King Village
  { b: MKV_COMMONS, f: "mkv", at: [-59.17, -2.01], out: [-1, 0], width: 2.15, y: MKV_FLOOR }, { b: MKV, f: "mkv", at: [46.66, -1.62], out: [0.938, -0.347], width: 2.15, y: MKV_FLOOR, landing: 0.9 }, { b: MKV_COMMONS, f: "mkv", at: [-15.28, 3.73], out: [0, 1], width: 2.15, y: MKV_FLOOR },
  { b: MKV, f: "mkv", at: [-60.98, -8.6], out: [-1, 0], width: 1, y: MKV_FLOOR, plain: true }, { b: MKV, f: "mkv", at: [34.28, -29.85], out: [0.938, -0.346], width: 1.8, y: 2.55, plain: true },
  // The Tutor's Houses: at the front, and from the lower floor into the yard
  ...HOUSES.flatMap(({ door, north, south, deck: [a, b] }): Door[] => [{ b: TUTORS, f: "tutor", at: [door, north], out: [0, -1], width: 1, y: 0, slab: true }, { b: TUTORS, f: "tutor", at: [(a + b) / 2, south], out: [0, 1], width: 1.7, y: YARD_LEVEL }]),
];
export const doorPoint = ({ f, at: [u, v], out: [p, q] }: Door, out = 0, along = 0): Vec2 => at(f, u + p * out - q * along, v + q * out + p * along);
for (const door of DOORS) if (door.slab) { const half = door.width / 2 + 0.4; COURTS.push({ ring: [doorPoint(door, -0.1, -half), doorPoint(door, 2.2, -half), doorPoint(door, 2.2, half), doorPoint(door, -0.1, half)] }); }

/** The stair from the common rooms of Mackenzie King Village up to the courtyard. */
const [wellX, head, , pit] = [(WELL[0] + WELL[2]) / 2, WELL[1], 0, WELL[3]], down = [Math.sin(FRAMES.mkv.angle), Math.cos(FRAMES.mkv.angle)], top = at("mkv", wellX, head);
export const WELL_RUN = 5.6, WELL_TOP = 2.67;
export const a19Flights: FlightSpec[] = [{ x: top[0], z: top[1], dx: down[0], dz: down[1], width: WELL[2] - WELL[0], landing: 0.6, top: DATUM.mkv + WELL_TOP, foot: DATUM.mkv + MKV_FLOOR, run: WELL_RUN }];
/** Floor at its foot, before the closed doors of the common rooms. */
export const WELL_FLOOR: Vec2[] = M([WELL[0], head + WELL_RUN - 0.4], [WELL[2], head + WELL_RUN - 0.4], [WELL[2], pit + 0.4], [WELL[0], pit + 0.4]);
export const WELL_WALLS: [Vec2, Vec2][] = [[M([WELL[0], head + 0.1])[0], M([WELL[0], pit + 0.6])[0]], [M([WELL[2], head + 0.1])[0], M([WELL[2], pit + 0.6])[0]], [M([WELL[0], pit + 0.6])[0], M([WELL[2], pit + 0.6])[0]]];

COURTS.push({ ring: M([WELL[0], head + WELL_RUN - 0.05], [WELL[2], head + WELL_RUN - 0.05], [WELL[2], pit], [WELL[0], pit]) });

/** Bicycle racks: [place, way they face in plot metres, loops]. Each stands on level ground. */
const out: Vec2 = [Math.sin(FRAMES.mkv.angle), Math.cos(FRAMES.mkv.angle)], over: Vec2 = [Math.cos(FRAMES.mkv.angle), -Math.sin(FRAMES.mkv.angle)];
export const RACKS: [Vec2, Vec2, number][] = [[at("mkv", 48.1, -6.5), [Math.cos(FRAMES.mkv.angle + 0.355), -Math.sin(FRAMES.mkv.angle + 0.355)], 3], [at("mkv", -68, 0.4), out, 6], [at("mkv", 14, 12), out, 7], [at("mkv", 24, 12), out, 7]];
export const rackRing = ([[x, z], [u, v], n]: (typeof RACKS)[number], by = 0): Vec2[] => { const w = n * 0.4 + by, d = 0.93 + by; return ([[-w, -d], [w, -d], [w, d], [-w, d]] as Vec2[]).map(([p, q]): Vec2 => [x - v * p + u * q, z + u * p + v * q]); };

const paving = COURTS.map(({ ring, lawns, road }) => { const has = ringTest(ring); return { road, on: (x: number, z: number) => has(x, z) && !lawns?.some(l => inside(x, z, l)) }; });
export const onCourt = (x: number, z: number): boolean => paving.some(c => c.on(x, z));
/** Fenced yards behind the Tutor's Houses, 7 m deep. */
export const YARDS: Vec2[][] = HOUSES.map(({ south, yard: [a, b] }) => rect(a, south, b, south + 7));

// ---- Routes ----
type Options = { width?: number; surface?: PathSurface; court?: true; name?: string };
const court = { court: true } as const;
const gate = bridgeAt((BRIDGE_GATE[0] + BRIDGE_GATE[1]) / 2), G = local("rev", gate.u, gate.v);
/** Where the walk from the north quad passes the main entrance of Ron Eydt Village and the door of its east court, in plot metres. */
const TO_DOORS: Vec2[] = [[-746.6, -270.8], [-741.8, -284.2]];
/** In local metres. */
const ROUTES: [PathKind, Vec2[], Options?][] = [
  // From the trail onto the playing courts
  ["footway", [site(-673.7, -194.4), site(...onField(12.4, -14.6))], { surface: "asphalt", width: 2.6 }],
  // Ron Eydt Village
  ["footway", [[-983.84, -135.14], [-971.5, -111.5], [-965.9, -98.1], [-961.2, -90], [-952.5, -78.4], ...way(6, [-817, -277.2], [-801.6, -270.4], [-804.3, -260.5], [-803.1, -249.6])]], ["footway", [site(-803.7, -262.6), local("rev", -33.1, -1.9)]],
  ["footway", [[-869.1, -83.4], ...eased([[-3.9, 42.9], [gate.u, gate.v], [-12.6, 35.33], [-16.6, 34.75]], 3, true).slice(1).map(([u, v]) => local("rev", u, v))], { surface: "asphalt" }],
  ["footway", [[-943.6, 22.2], local("rev", 13, -87.8)]], ["footway", [[-950.9, -15.6], local("rev", -20.5, -67.2)]],
  ["footway", [[-907.9, -102.29], local("rev", -53.3, 31)]], ["footway", [[-896.22, -93.51], ...eased([[-30.7, 33], [-27, 47.6], [-24.7, 51.4], [-25.6, 54.1]], 3, true).slice(1).map(([u, v]) => local("rev", u, v))]], ["footway", [[-833.8, -111.9], local("rev", 4.1, 88.3)]], ["footway", [[-822.5, -75], local("rev", 36.92, 67.6)]],
  ["footway", [site(...TO_DOORS[0]), local("rev", 24.97, 5)], court], ["footway", [site(...TO_DOORS[1]), local("rev", 31.98, -7)], court], ["footway", [[-899.8, -4.4], local("rev", 26.2, -32.25)], court], ["footway", [site(...TO_DOORS[0]), local("rev", 34.6, 3.03)], court], ["footway", [[-903.23, 18.01], local("rev", 38.7, -57.4)], court],
  // Mackenzie King Village
  ["service", [[-840.9, 69.6], [-836.5, 70.1], local("mkv", -64, -8.6)], { width: 6 }], ["footway", [local("mkv", -64, -8.6), local("mkv", -62.6, -8.6)], court], ["footway", [[-840.8, 60.8], [-836.9, 61.4], local("mkv", -60, -2)], court],
  ["service", [[-709, 111.8], [-711.7, 110.4], local("mkv", 38.6, -31.6)], { width: 5.6 }], ["footway", [local("mkv", 38.6, -31.6), local("mkv", 35, -30.1)], court],
  ["footway", [site(-594.1, -389.1), local("mkv", -17.7, -63.6), local("mkv", -16.44, -60.2), local("mkv", -12.3, -49), local("mkv", -11.5, -44), local("mkv", -12.2, -18), local("mkv", wellX, -10.4)], { width: 2.2 }],
  ["service", [[-782.7, 51.8], site(...DRIVE_END)], { name: "Rev Road" }], ["footway", [site(...DRIVE_END), local("mkv", -14, 9.6), local("mkv", 36, 9.6), site(-556, -289.9), site(-548.71, -289.1)], court],
  ["footway", [local("mkv", -14, 9.6), local("mkv", -15.28, 5)], court], ["footway", [local("mkv", 48, -1.1), [-701.4, 76]], court],
];
/** Mapped paths that are drawn anew, by both ends. */
const REPLACED: [Vec2, Vec2][] = [
  [[-876.07, -109.42], [-879.82, -39.52]], [[-869.1, -83.4], [-876, -83.5]], [[-876, -83.5], [-879.3, -83.6]], [[-879.3, -83.6], [-881.3, -83.6]], [[-868, -83.1], [-869.1, -83.4]], [[-897.9, -2.5], [-899.8, -4.4]], [[-943.6, 22.2], [-944.7, 24.2]],
  [[-840.9, 69.6], [-823.9, 71.3]], [[-816.4, 63.8], [-840.8, 60.8]], [[-731.1, 68.1], [-731.1, 68.1]], [[-700.4, 71.3], [-768.1, 58.6]], [[-773.4, 82.4], [-772.4, 70.6]], [[-813.6, 36], [-814.7, 47.5]], [[-784, 135.2], [-781.6, 130.5]], [[-709, 111.8], [-722.2, 104.6]], [[-694.6, 76.6], [-710.7, 81.6]], [[-903.23, 18.01], [-902.52, 22.51]], [[-923.6, -72.3], site(-803.1, -249.6)],
];
/** Mapped paths that keep their place in the network on a better line: both ends in local metres, the new points, and a width.
 * An end that hardly moves stays where the others join it. Sidewalks follow the kerb in one line, and no walk touches a wall. */
const MOVED: [Vec2, Vec2, Vec2[], number?][] = [
  [[-831.5, 33.3], [-836.2, 66.3], [[-831.5, 33.3], [-835.1, 47.2], [-835.75, 53], [-836.7, 58.8], [-836.9, 61.4], [-836.75, 66.3]]], [[-836.8, 74.8], [-836.2, 66.3], [[-836.8, 74.8], [-836.6, 70.1], [-836.75, 66.3]]],
  // East of Rev Road, from the trail by the bridge over the lane of the Tutor's Houses
  [site(-682.3, -244.9), site(-683, -306.4), way(0, [-686.7, -245.55], [-685.8, -263.7], [-685.3, -278], [-684.7, -292.9], [-684.35, -298.6], [-683.45, -306.4])], [site(-682.5, -316.5), site(-683, -306.4), way(0, [-682.5, -316.5], [-682.85, -310.8], [-683.45, -306.4])],
  // Round the north side of Mackenzie King Village, and across the mouth of its yard in the east
  [site(-668.7, -356.3), site(-541.1, -339.7), way(5, [-668.6, -356.3], [-664, -364.4], [-658.8, -371], [-654.6, -375.9], [-648.5, -380.9], [-643.5, -384.5], [-638.2, -387.1], [-632, -388.9], [-623.3, -389.5], [-594.1, -389.1, 0], [-548.5, -388.65, 0], [-545.3, -388.2, 0], [-543.3, -386.9, 0], [-542.8, -384, 0], [-542.6, -380, 0], [-542.6, -364.5], [-542.6, -349.9], [-542.2, -339.6])],
  [site(-541.5, -325.6), site(-542.2, -339.6), way(0, [-541.5, -325.6], [-541.85, -332.3], [-542.2, -339.6])],
  // Between the dining room and the north quad, in the middle of the gap
  [site(-738.5, -317), site(-748.2, -258.4), way(4, [-738.5, -317], [-738.2, -306.6], [-738.2, -300.5, 0], [-738.3, -293], [...TO_DOORS[1], 0], [...TO_DOORS[0], 0], [-748.2, -258.4])],
  [site(-739.8, -296.1), site(-788, -356.8), way(3, [-738.2, -300.5], [-742.6, -304.4], [-754.7, -310], [-758.1, -314.1, 0], [-759.8, -316.2, 0], [-762.8, -323, 0], [-764.6, -327.1, 0], [-771.2, -335.8, 0], [-774.4, -340, 0], [-783.5, -352.3, 0], [-788, -356.8])],
  // To the door beside the covered bridge, clear of the corner of the south quad
  [site(-764.7, -210.8), site(-779.6, -207.9), eased([[-4.2, 61.1], [-9.5, 60.3], [-14.5, 58.8], [-19.61, 58.4], [-19.61, 60.4]], 1.6, true).map(([u, v]) => local("rev", u, v))],
  // From the east door of the north quad straight out, then round to the trail
  [[-855.59, 20.3], [-831.76, 21.12], way(2.4, [-707.2, -315.4], [-706.35, -311.9], [-688.2, -305.7])],
  // Up to the seam with the trail through the bridge, as wide as that
  [site(-811.9, -228.9), site(-779.7, -233.7), [site(-811.9, -228.9), site(-797.5, -231.5), local("rev", -16.6, 34.75)], 2.8],
];
/** Paths that stop or start sooner: the end that goes, and the point where they stop. */
const CUT: [Vec2, Vec2][] = [[[-917.04, -108.13], [-907.9, -102.29]], [[-879.34, -107.58], [-896.22, -93.51]], [[-768.1, 58.6], [-782.7, 51.8]], [[-709.7, 76.9], [-701.4, 76]], [[-876.03, -83.5], [-869.13, -83.39]]];
/** Ends that reach into a building, and the place before the door where they stop. */
const ENDS: [Vec2, Vec2][] = [[[-855.6, 20.3], local("rev", 77.8, -25.3)], [[-862.3, 20.7], local("rev", 68.7, -32)]];

export function withA19Access(world: WorldData): WorldData {
  const gone = (p: Path) => { const u = p.points[0], v = p.points[p.points.length - 1]; return REPLACED.some(([a, b]) => near(u, a) && near(v, b) || near(u, b) && near(v, a)); };
  const cut = (p: Path): Path => {
    for (const [end, stop] of CUT) {
      const i = p.points.findIndex(q => near(q, stop)), last = p.points.length - 1; if (i < 0) continue;
      if (near(p.points[last], end) && i > 0) return { ...p, points: p.points.slice(0, i + 1) };
      if (near(p.points[0], end) && i < last) return { ...p, points: p.points.slice(i) };
    }
    return p;
  };
  const moved = (p: Path): Path => { const u = p.points[0], v = p.points[p.points.length - 1], to = MOVED.find(([a, b]) => near(u, a) && near(v, b) || near(u, b) && near(v, a));
    if (to) { const line = to[2].map(q => near(q, u) ? u : near(q, v) ? v : q); return { ...p, points: near(u, to[0]) ? line : line.reverse(), ...(to[3] ? { width: to[3] } : {}) }; }
    const end = (q: Vec2): Vec2 => ENDS.find(([old]) => near(q, old))?.[1] ?? q; return ENDS.some(([old]) => near(u, old) || near(v, old)) ? { ...p, points: [end(u), ...p.points.slice(1, -1), end(v)] } : p; };
  const kept = world.paths.filter(p => !gone(p)).map(p => moved(cut(p)));
  // Paths join where they share a point, so rounded ends move onto the mapped points beside them
  const nodes = kept.flatMap(p => p.points).filter(([e, n]) => e < -690 && e > -1010 && n < 170 && n > -170), snapped = (q: Vec2): Vec2 => nodes.reduce<[Vec2, number]>((best, n) => { const d = Math.hypot(n[0] - q[0], n[1] - q[1]); return d < best[1] ? [n, d] : best; }, [q, 0.2])[0];
  const routes = ROUTES.map(([kind, points, options = {}]): Path => ({ kind, ...options, points: points.map(snapped) } as Path));
  return {
    ...world, buildings: a19Buildings(world), paths: [...kept, ...routes],
    parking: [...(world.parking ?? []).filter(l => !A19_ROAD_LOTS.has(l.id)).map((l): ParkingLot => A19_LOTS[l.id] ? { ...l, footprint: A19_LOTS[l.id], holes: undefined, surveyed: true } : l), ...A19_CIRCLES],
  };
}

/** Lines of the three courts and the hatched islands of the yards, as strips in local metres. */
export function a19Paint(): { quads: [Vec2, Vec2, Vec2, Vec2][]; color: number; lift?: number }[] {
  type Quad = [Vec2, Vec2, Vec2, Vec2]; const white: Quad[] = [], yellow: Quad[] = [];
  const draw = (into: Quad[], p: (a: number, b: number) => Vec2, half: number) => (...points: Vec2[]) => points.slice(1).forEach(([a1, b1], i) => { const [a0, b0] = points[i], l = Math.hypot(a1 - a0, b1 - b0); if (l < 0.01) return; const u = (a1 - a0) / l * half, v = (b1 - b0) / l * half; into.push([p(a0 - u - v, b0 - v + u), p(a1 + u - v, b1 + v + u), p(a1 + u + v, b1 + v - u), p(a0 - u + v, b0 - v - u)]); });
  const { long, wide } = FIELD, h = long / 2, w = wide / 2, arc = (a: number, b: number, r: number, from: number, to: number, flat = 1): Vec2[] => Array.from({ length: 19 }, (_, i): Vec2 => { const t = from + (to - from) * i / 18; return [a + r * Math.cos(t), b + r * flat * Math.sin(t)]; });
  for (const shift of COURT_SHIFTS) {
    const line = draw(white, (a, b) => site(...onField(a, b + shift)), 0.04), SIDE = 5.5, FAR = 5.65, bow = Math.asin(SIDE / FAR);
    line([-h, -w], [h, -w], [h, w], [-h, w], [-h, -w]); line([0, -w], [0, w]); line(...arc(0, 0, 1.8, 0, Math.PI * 2));
    for (const q of [-1, 1]) { line([q * h, -2.45], [q * (h - 5.8), -2.45], [q * (h - 5.8), 2.45], [q * h, 2.45]); line(...arc(q * (h - 5.8), 0, 1.8, q > 0 ? Math.PI / 2 : -Math.PI / 2, q > 0 ? Math.PI * 1.5 : Math.PI / 2)); line([q * h, -SIDE], ...arc(q * (h - 1.6), 0, FAR, q > 0 ? Math.PI + bow : -bow, q > 0 ? Math.PI - bow : bow), [q * h, SIDE]); }
  }
  // No one stops on the oval in the middle of the turning circle, nor in the yard of the north quad
  const [ce, cn] = TURN, middle = local("rev", 57.3, -74.4), tilt = FRAMES.rev.angle;
  for (const [e, n, a, b, t] of [[ce, cn, 6.2, 4, 0.2], [...middle, 4.6, 3.1, 0.4 - tilt]] as const) {
    const line = draw(yellow, (p, q) => [e + p * Math.cos(t) - q * Math.sin(t), n + p * Math.sin(t) + q * Math.cos(t)], 0.06);
    line(...arc(0, 0, a, 0, Math.PI, b / a), ...arc(0, 0, a, Math.PI, Math.PI * 2, b / a).slice(1)); line(...arc(0, 0, a - 0.6, 0, Math.PI, (b - 0.6) / (a - 0.6)), ...arc(0, 0, a - 0.6, Math.PI, Math.PI * 2, (b - 0.6) / (a - 0.6)).slice(1));
    for (let q = -b + 1.2; q < b - 0.9; q += 0.95) { const x = (a - 0.6) * Math.sqrt(1 - (q / (b - 0.6)) ** 2); line([-x, q], [x, q]); }
  }
  return [{ quads: white, color: 0xe4e2da, lift: 0.014 }, { quads: yellow, color: 0xd9b23a, lift: 0.014 }];
}
export { SHED };
