import type { ParkingLot, Path, PathKind, PathSurface, Vec2, WorldData } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { site, toSite, type FlightSpec } from "./a05Site";
import type { Court } from "./a14Site";
import { DOORS, type Door } from "./a17Doors";
import { a17Buildings, at, DATUM, ringAt, UTD, type College } from "./a17Plans";
import { pointInRing as inside, ringTest } from "./pavement";
import { ZONES } from "./zones";

// Ground plan of the university colleges and Health Services (A17), in plot
// metres [x, z] along the campus grid. Everything lies outside Ring Road, so
// walks are plain concrete or asphalt.

const S = (points: Vec2[]): Vec2[] => points.map(p => site(...p));
const near = (a: Vec2, b: Vec2, reach = 0.35) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
const round = (x: number, z: number, r: number, n = 28): Vec2[] => Array.from({ length: n }, (_, i): Vec2 => [x + r * Math.cos(i / n * Math.PI * 2), z + r * Math.sin(i / n * Math.PI * 2)]);
const ren = (u: number, v: number) => at("ren", u, v), stj = (u: number, v: number) => at("stj", u, v), utd = (u: number, v: number) => at("utd", u, v), cgr = (u: number, v: number) => at("cgr", u, v);
/** A line with every bend over about 15 degrees drawn as a curve that starts up to `reach` metres before it. */
const soft = (line: Vec2[], reach = 2.5): Vec2[] => line.flatMap((b, i): Vec2[] => {
  if (!i || i === line.length - 1) return [b];
  const [a, c] = [line[i - 1], line[i + 1]], p = Math.hypot(a[0] - b[0], a[1] - b[1]), q = Math.hypot(c[0] - b[0], c[1] - b[1]);
  if (((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) / p / q > 0.966) return [b];
  const s = Math.min(reach, p * 0.45, q * 0.45), from: Vec2 = [b[0] + (a[0] - b[0]) / p * s, b[1] + (a[1] - b[1]) / p * s], to: Vec2 = [b[0] + (c[0] - b[0]) / q * s, b[1] + (c[1] - b[1]) / q * s];
  return [0, 0.25, 0.5, 0.75, 1].map((t): Vec2 => [0, 1].map(k => (1 - t) ** 2 * from[k] + 2 * t * (1 - t) * b[k] + t * t * to[k]) as Vec2);
});
/** The line that runs at a steady distance beside a drive, on its left in the direction of travel. */
const beside = (line: Vec2[], away: number): Vec2[] => {
  const sides = line.slice(1).map((b, i): Vec2 => { const a = line[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; });
  return line.map(([x, z], i): Vec2 => { const [u, v] = sides[Math.max(0, i - 1)], [p, q] = sides[Math.min(sides.length - 1, i)], k = away / (1 + u * p + v * q); return [x + (u + p) * k, z + (v + q) * k]; });
};

export const A17_RING: Vec2[] = ZONES.get("A17")!.map(p => toSite(...p));
export const inPlot = (x: number, z: number): boolean => inside(x, z, A17_RING);
export const inA17 = (e: number, n: number): boolean => inPlot(...toSite(e, n));

// ---- Stairs and ramps ----
/** A way down between two points of a college: outer edge of its landing, foot, width, and both levels above the datum. */
/** `closed`: the landing ends at the lawn, so nobody comes over it from behind. */
type Flight = FlightSpec & { closed?: true };
const down = (c: College, from: Vec2, to: Vec2, width: number, top: number, foot: number, landing: number, extra: Partial<Flight> = {}): Flight => {
  const [x, z] = at(c, ...from), [p, q] = at(c, ...to), run = Math.hypot(p - x, q - z);
  return { x, z, dx: (p - x) / run, dz: (q - z) / run, width, landing, top: top + DATUM[c], foot: foot + DATUM[c], run, ...extra };
};
/** A level platform with a face on every side, from the middle of one edge back to the other. */
const deck = (c: College, edge: Vec2, back: Vec2, width: number, top: number): FlightSpec => {
  const [x, z] = at(c, ...edge), [p, q] = at(c, ...back), deep = Math.hypot(p - x, q - z);
  return { x, z, dx: (x - p) / deep, dz: (z - q) / deep, width, landing: deep, top: top + DATUM[c], foot: top + DATUM[c], run: 0 };
};
export const a17Flights: Flight[] = [
  // From the terrace of United College down to its east door
  down("utd", [45, -5.3], [48.05, -4.18], 1.75, 3.5, 1.89, 0.6),
  // The covered porch on the south side
  deck("utd", [37.25, 46.3], [37.25, 41.8], 4.1, 3.89),
  // St. Jerome's: terrace beside Sweeney Hall, and the walk along the residence
  down("stj", [81.5, 65], [81.5, 67.3], 7, -2.03, -3.28, 1), down("stj", [91.1, 62], [100.9, 62], 4.9, -2.03, -3.33, 1, { ramp: true }),
  // From the north door of Sweeney Hall to the garden, and from the side door of the residence to the walk
  down("stj", [59.8, 44.6], [66.8, 44.6], 3.4, -1.07, -2.28, 1.2, { ramp: true }), down("stj", [42.7, 86.3], [42.7, 87.9], 1.5, -0.47, -1.42, 1.9, { closed: true }),
  { x: -261.25, z: -0.02 + 66.1, dx: 0.571, dz: -0.821, width: 2.2, landing: 1, top: 1.58, foot: 0.69, run: 1.42 },
  // Renison: one straight ramp from the upper east door to the walk of the forecourt
  down("ren", [49.3, 30], [61.4, 30], 2.2, 3.05, 1.44, 1.7, { ramp: true }),
  // Ramp from the chapel, the three ramps and the stair south of the link, and the stair of the great hall
  down("ren", [46.2, 102], [49.6, 105.4], 2, 5.62, 4.85, 1.7, { ramp: true }),
  down("ren", [67.4, 97.9], [58.8, 97.9], 1.9, 3.4, 2.67, 4.4, { ramp: true }), down("ren", [58.8, 99.8], [67.4, 99.8], 1.9, 4.15, 3.4, 1.9, { ramp: true, closed: true }), down("ren", [67.2, 101.7], [58.8, 101.7], 1.9, 4.95, 4.15, 2.1, { ramp: true }),
  deck("ren", [56.9, 101.7], [58.8, 101.7], 1.9, 4.15), deck("ren", [69.35, 103.6], [67.2, 103.6], 1.9, 4.95),
  down("ren", [70.55, 103.6], [70.55, 98.72], 2.3, 4.95, 3.4, 1), down("ren", [122.5, 87.7], [125, 87.7], 2.4, 2.67, 1.62, 1.8),
  // Terrace of the gallery of Conrad Grebel
  deck("cgr", [28.5, 53.2], [19.2, 53.2], 28.6, 0.28),
  // The walk past the apartments goes down the bank beside the gallery
  { x: -299.8, z: 366.2, dx: 0.0624, dz: 0.998, width: 2.2, landing: 1, top: 2.1, foot: -1.35, run: 6.4 },
  // From the south court of Conrad Grebel down to the drive
  { x: -291.5, z: 470.9, dx: 0.373, dz: 0.928, width: 2, landing: 1, top: 1.14, foot: -0.2, run: 2.7 },
];

// ---- Courts ----
/** Slab before a door, from its wall outwards. */
export const slab = ({ c, at: [u, v], out: [du, dv], width }: Door, deep: number, more = 0.4, from = 0): Vec2[] => {
  const h = width / 2 + more; return ringAt(c, [[u - dv * h + du * from, v + du * h + dv * from], [u + dv * h + du * from, v - du * h + dv * from], [u + dv * h + du * deep, v - du * h + dv * deep], [u - dv * h + du * deep, v + du * h + dv * deep]]);
};
export const doorOut = ({ c, at: [u, v], out: [du, dv] }: Door, deep: number): Vec2 => at(c, u + du * deep, v + dv * deep);
export const SPORT = 0xc9c2b8, BUFF = 0xcfc8b8, TRAIL = 0x5d666c, ASPHALT = 0x5c6168;
/** Playing surface beside the chairs of United College, and the store at its end. */
export const PLAY: Vec2[] = [[-257.7, 256.8], [-246.2, 261.5], [-253, 278.4], [-264.6, 273.8]], STORE: Vec2[] = [[-264.6, 273.8], [-256.8, 276.9], [-258, 279.8], [-265.7, 276.6]];
export const PAVILION: [number, number, number] = [-280.6, 273.6, 9.7], CHAIRS: [number, number, number] = [-262.4, 255.7, 8.1];
/** Level terrace between Sweeney Hall and its garden, and the terrace walk along the residence. */
export const TERRACE: Vec2[] = ringAt("stj", [[78, 50.9], [92, 50.9], [92, 65], [78, 65]]);
export const TURN_BED: Vec2[] = [[-318.6, 45.5], [-317.5, 45.6], [-316.9, 46.4], [-317.1, 51.5], [-317.6, 52.3], [-318.3, 52.4], [-319.1, 52.4], [-319.6, 51.9], [-319.9, 51.1], [-319.6, 46.8], [-319.1, 45.8]];
export const TAXI_BED = round(-199.2, -42.1, 3.2, 20), GARDEN_BED = round(-307.9, 120, 2.5, 18), PATIO_BED = round(-219.4, 102.45, 1.4, 16);
const bench = (x: number, z: number): Vec2[] => [[x, z], [x + 3.2, z + 1.35], [x + 2.6, z + 2.6], [x - 0.5, z + 1.25]];
const FORE_BED: Vec2[] = [[-353, 255.6], [-351.1, 255.6], [-351.3, 258.8], [-352.5, 259.1], [-353.1, 258.4]];
export const COURTS: Court[] = [
  // United College: north porch, terrace over the stair, court at the east door, seats along the apartments, pavilion, chairs, south entrance
  { ring: [[-358.9, 205], [-355.8, 205], [-355.9, 208.9], [-359, 208.8]] }, { ring: ringAt("utd", UTD.deck) },
  { ring: ringAt("utd", [[47.9, -5.5], [54.9, -2.8], [51.7, 5.6], [46.5, 5.6]]) },
  ...([[-312, 209], [-305, 212.1], [-298, 215.2], [-291, 218.4], [-284, 221.5], [-277, 224.6]] as Vec2[]).map(([x, z]) => ({ ring: bench(x, z) })),
  { ring: round(...PAVILION) }, { ring: round(...CHAIRS) }, { color: SPORT, ring: PLAY }, { ring: STORE },
  { ring: [[-355.9, 250.9], [-348, 251.4], [-348, 253], [-346.3, 254.6], [-348.4, 256.2], [-349.1, 262.8], [-351.2, 263], [-354.4, 263], [-356.3, 262.9]], lawns: [FORE_BED] },
  { ring: ringAt("utd", [[35.3, 46.3], [39.2, 46.3], [39.2, 49], [35.3, 49]]) },
  // St. Jerome's: between the lots, the drive into the south lot, the entrance and terrace walk of the residence, west entrance of Sweeney Hall
  { road: true, ring: ringAt("stj", [[-28.5, -8.5], [-26, -10], [-27.1, -12.7], [-23.2, -15.1], [-17.3, -18.1], [-15, -14], [-10.9, -6.1], [-8.3, -2.9], [-8.3, 0.2], [-14.6, 0.2], [-14.6, -3], [-15.7, -6.3], [-23.8, -3.2], [-22, -0.4]]) },
  // The drive of United College narrows into the trail, and its kerb turns round the corner of the walk
  { road: true, ring: [[-325.8, 184.12], [-325.8, 189.37], [-324.9, 189.33], [-322.7, 188.5], [-319.4, 186.4], [-317.1, 184], [-318.9, 182.4], [-320.6, 183.5], [-323, 184.05]] },
  { road: true, ring: ringAt("utd", [[13, -19.6], [15.5, -19.45], [14.56, -19.23], [13.84, -18.76], [13.36, -18.04], [13.2, -17.2], [13, -17.2]]) },
  // The lot of Academic Centre 2 runs up to the lane where the lawn between them would be a thread
  { road: true, ring: [[-191.48, 14.1], [-177.6, 17.1], [-177.9, 18.4], [-191.66, 14.9]] },
  // The lot of the residence reaches the lane, with no kerb between them
  { road: true, ring: [[-305.6, 16.9], [-301.9, 16.9], [-302, 19.87], [-305.4, 20.95]] },
  { road: true, ring: [[-284.5, 122.8], [-286.2, 118], [-281.4, 117.6], [-277.9, 119.9], [-276.9, 121.1], [-262.1, 131], [-261.7, 133], [-277.5, 136.6], [-281.62, 127.75]] },
  { ring: ringAt("stj", [[-22.4, 29.4], [-15.7, 29.4], [-15.7, 38.3], [-22.4, 38.3]]) },
  { ring: ringAt("stj", [[-20.5, 38.3], [7.3, 38.3], [7.3, 34.6], [3.6, 34.6], [-18.6, 34.6]]) },
  // The recess before the north entrance of Academic Centre 2, and the east court of Sweeney Hall from wall to wall
  { ring: ringAt("stj", [[62.6, -42.7], [75.4, -42.7], [75.4, -34.9], [62.6, -34.9]]) },
  { ring: ringAt("stj", [[75.4, -4.4], [89.2, -4.4], [89.2, -1.9], [87, -1.9], [87, 4.3], [75.4, 4.3]]) },
  // South court of the dining hall, long court along Siegfried Hall, and the patios of the quad
  { color: BUFF, ring: [[-190.6, 117.6], [-182.6, 116.4], [-174, 103.4], [-168.5, 102.1], [-164.5, 102.6], [-167.4, 109.6], [-177.4, 124.1], [-182.9, 122.6]] },
  { color: BUFF, ring: ringAt("stj", [[20.4, 54.6], [45.5, 54.6], [45.5, 61], [20.4, 61]]) },
  { ring: ringAt("stj", [[69.6, 14.1], [73.2, 14.1], [73.2, 19.7], [69.6, 19.7]]) },
  { ring: round(-208.3, 89.3, 2.5, 20) },
  { color: BUFF, ring: [[-224.6, 106.4], [-219.6, 99.6], [-208, 107.3], [-212.7, 114.6]], lawns: [PATIO_BED] },
  // Terrace of the Academic Centre, and the foot of its stair and of its ramp in the garden
  { color: BUFF, ring: TERRACE }, { ring: ringAt("stj", [[77.9, 67.3], [85.2, 67.3], [85.2, 69.2], [77.9, 69.2]]) }, { ring: ringAt("stj", [[100.9, 59.5], [103.4, 59.5], [103.4, 64.5], [100.9, 64.5]]) },
  { ring: [[-262.1, 155.3], [-260.9, 159.4], [-266.3, 160.9], [-267.5, 156.8]] },
  // Renison: the entrance front, and the turning court with one straight kerb before it
  { ring: ringAt("ren", [[47.6, 20], [52, 20], [52, 28], [47.6, 28]]) }, { ring: ringAt("ren", [[50.7, 33.2], [54, 33.2], [54, 39.6], [50.7, 39.6]]) },
  { road: true, ring: [[-321.69, 30], [-315, 28.5], [-313.4, 40], [-311.1, 47.5], [-310.8, 56.1], ren(68.9, 17.2), ren(68.9, 24.9), ren(52, 24.9), ren(52, 20), ren(44.8, 20), [-328.1, 47.1], [-323.4, 40.1], [-321.7, 36.6]], lawns: [TURN_BED] },
  // The lane widens to the wall of the residence
  { road: true, ring: [[-308.4, 39.5], [-306.9, 44.9], [-304.3, 55], [-299.9, 70.6], [-294.45, 70.85], [-291.48, 70.21], [-290, 70.21], [-297, 44.7], [-299.5, 45.4], [-300.71, 42]] },
  // The drive by the creek ends below the walk that meets it from the side
  { road: true, ring: [[-148.98, 73.05], [-143.76, 73.33], [-144.16, 75.66], [-149.28, 74.78]] },
  // Beside the low wing the asphalt goes up to the wall, where a strip of lawn would be a thread
  { road: true, ring: [[-297, 69.5], [-294.45, 70.85], [-281.45, 117.45], [-283, 119.5], [-285.5, 117.5]] },
  { road: true, ring: [[-324.6, -3.2], [-310.4, -2.1], [-314, 4], [-314.9, 9.9], [-321.69, 9], [-321.69, 5.5]] },
  { road: true, ring: [[-425.8, -4], [-404.5, -5.5], [-409.3, 1.8], [-413.6, 5.9], [-415.65, 14.6], [-422, 14.6], [-422, 6.6], [-423.3, 2.6]] },
  // The yard ends at the walls and the two shutters of the kitchen
  { road: true, ring: ringAt("ren", [[-9.2, 100], [-23, 84.5], [-22.5, 79.5], [-17, 84.2], [-12.8, 84.6], [-9.4, 83.3], [-1.6, 77.2], [-0.6, 75.4], [-0.6, 70.6], [1.9, 70.6], [1.9, 68.2], [9.3, 68.2], [9.3, 82.6], [3.9, 83.2], [0.3, 84.7], [-7.3, 91.3], [-9.8, 94.6]]) },
  { ring: ringAt("ren", [[-9.9, 6.6], [-3.3, 6.6], [-3.3, 14.1], [-9.9, 14.1]]) },
  { ring: [[-353.8, 100.3], [-349.1, 94], [-346.6, 95.3], [-348.1, 99.9], [-351, 102.5]] }, { ring: round(-307.9, 120, 4.6), lawns: [GARDEN_BED] },
  { ring: ringAt("ren", [[55.8, 95.2], [59.4, 95.2], [59.4, 98.9], [55.8, 98.9]]) }, { ring: ringAt("ren", [[67.4, 96.9], [71.9, 96.9], [71.9, 100.7], [67.4, 100.7]]) }, { ring: ringAt("ren", [[69.3, 104.5], [71.8, 104.5], [71.8, 109], [67.2, 109], [67.2, 102.6], [69.3, 102.6]]) },
  { ring: [[-357.2, 158.3], [-355.3, 154.8], [-353.1, 156.9], [-355.2, 159.3]] },
  // Conrad Grebel: the forecourt is one rectangle from the wall to the walk
  { ring: ringAt("cgr", [[-7.24, 109.34], [1.04, 110.72], [-0.88, 122.26], [-9.16, 120.88]]) },
  // Corners between a walk and the asphalt that are too small for grass
  { ring: [[-190.2, 22.7], [-188.7, 22.9], [-189.4, 24.3]] },
  // Landing of Health Services by the east wing, with the bend of its walk
  // The trail keeps its outer curve where the pale walk past St. Jerome's arrives
  { color: ASPHALT, ring: [[-293.6, 170], [-291.62, 170.1], [-291.72, 171], [-291.95, 172.4], [-292.05, 173.1], [-293.55, 172.86]] },
  { color: ASPHALT, ring: [[-156.2, -19.5], [-154.69, -17.79], [-155.93, -16.63], [-157.46, -15.71], [-159.05, -15.9], [-158.95, -16.75], [-157.5, -18.3]] },
  // The trail passes both east doors of Health Services with one straight edge. It fills the recess between them and turns round into the wide trail
  { color: ASPHALT, ring: ringAt("hs", [[29.99, -17.4], [31.42, -16.56], [28.29, -9.83], [25.06, -4.3], [24.95, -3.9], [25.18, -3.33], [25.75, -3.1], [25.75, -2.7], [21.9, -2.7], [21.3, -4.2], [21.3, -5.7], [23.6, -9.6], [25.2, -9.2]]) },
  // Trails by Ring Road: the wide one runs out into the narrow one
  { color: TRAIL, ring: [[-218.6, -174.5], [-215.1, -173.6], [-211.3, -171.2], [-214.4, -176.5]] }, { color: TRAIL, ring: [[-216.8, -181], [-213.7, -179.4], [-212.1, -177.2], [-210, -173.9], [-214.4, -176.5]] },
  // Health Services: turning circle for taxis and ambulances, main entrance, bins, and slabs at the west and north doors
  {
    road: true, ring: [[-200.4, -51.9], [-198, -51.9], [-195.5, -51.3], [-192.6, -49.5], [-191, -47.6], [-190, -45.8], [-189.4, -43.1], [-189.5, -40.3], [-190.3, -37.9], [-191.5, -35.9], [-192.9, -34.5], [-194.6, -32.9], [-194.4, -31.6], ...ringAt("hs", [[-17, -4.05], [-24.1, -4.05], [-24.1, -7.7], [-24.45, -8.25], [-25.1, -8.4], [-26.6, -7.5], [-28.3, -5.1]]),
      [-207.8, -27.8], [-214.4, -22.6], [-216.4, -18], [-217, -16.4], [-218.6, -11.1], [-220.42, -7.43], [-225.4, -8.9], [-225, -12.8], [-222.5, -20.1], [-218.4, -26.1], [-212.8, -31.9], [-209.9, -37.9], [-208.6, -45], [-207.4, -47.6], [-204.8, -50.3], [-202.9, -51.3]],
    lawns: [TAXI_BED],
  },
  { color: BUFF, ring: [[-171.9, -24.9], [-169.1, -22.1], [-166.9, -17.1], [-165.4, -15.6], [-166.6, -15.2], [-167.6, -11.6], [-171.6, -16.7], [-177.3, -18.3], [-177.4, -19.8]] },
  { ring: [[-189.6, -56.8], [-186.4, -55.8], [-183.9, -52.5], [-188, -48.3], [-190.8, -51], [-191.8, -50.8], [-192.4, -49.6], [-194, -50.7], [-190.4, -56.3]] },
  { ring: [[-189.4, -40.9], [-186.8, -40.4], [-183, -36.5], [-186, -33.6], [-189, -36.9], [-190.6, -37.3]] }, { ring: [[-193.7, -34], [-191.3, -33.3], [-187.5, -32.3], [-188.5, -31], [-194.4, -32.6]] },
  { ring: ringAt("hs", [[-26.1, -4.05], [-17, -4.05], [-17, -1.6], [-26.1, -1.6]]) }, { ring: [[-214.8, -22.9], [-212.3, -22.2], [-213.1, -19.9], [-215.6, -20.4]] },
];
COURTS.push({ ring: ringAt("stj", [[41.95, 87.86], [44, 87.86], [44, 90.6], [42.2, 90.6]]) }); // Before the steps of the side door
for (const d of DOORS) if (!d.steps && !slab(d, 2.2, 0, 0.3).every(([x, z]) => COURTS.some(c => !c.road && inside(x, z, c.ring)))) COURTS.push({ ring: slab(d, 2.3, d.width < 1.5 ? 0.35 : 0.2) });
const paving = COURTS.map(({ ring }) => ringTest(ring));
export const onCourt = (x: number, z: number): boolean => paving.some(on => on(x, z));

// ---- Beds ----
/** An outline moved outwards from its middle. */
export const grown = (ring: Vec2[], by: number): Vec2[] => { const x = ring.reduce((s, p) => s + p[0], 0) / ring.length, z = ring.reduce((s, p) => s + p[1], 0) / ring.length; return ring.map(([u, v]): Vec2 => { const l = Math.hypot(u - x, v - z); return [u + (u - x) / l * by, v + (v - z) / l * by]; }); };
/** Every corner cut twice, so that the outline runs in a curve. */
const eased = (ring: Vec2[], times = 2): Vec2[] => times ? eased(ring.flatMap((p, i): Vec2[] => { const q = ring[(i + 1) % ring.length]; return [[p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]]; }), times - 1) : ring;
/** Beach volleyball courts, traced from the satellite picture of 2026: the edge of the sand, its level, and the two posts. Street View shows wooden posts and a low board but no net at Conrad Grebel. */
export const SAND_COURTS: { ring: Vec2[]; y: number; posts: [Vec2, Vec2]; net?: true; board?: true }[] = [
  { ring: eased([[-150.3, 143.9], [-147, 145.3], [-144.9, 147.6], [-145.6, 151.3], [-146.7, 156.9], [-149.6, 159.2], [-153.6, 160.8], [-157.6, 160.1], [-158.3, 155], [-157.4, 149.6], [-154, 145.9]]), y: -1.85, posts: [[-156.5, 150.6], [-148.2, 156]], net: true },
  { ring: eased([[-271.2, 375.2], [-264.4, 377.5], [-262.6, 381.8], [-263.1, 387], [-262.3, 393.6], [-264.8, 397.4], [-270.3, 397.9], [-276.6, 395.6], [-277, 386.4], [-276.4, 379.9]]), y: -2.05, posts: [[-275.2, 386], [-264.2, 386.7]], board: true },
];
/** Mown lawns and sand courts as the satellite picture of 2026 shows them, in plot metres. Shrubs, wild flowers and tall grass end at their edges. */
export const MOWN: Vec2[][] = [
  // V1 Green with its soccer field
  [[-341.2, -208.2], [-300, -198.5], [-269.9, -190.7], [-238, -181.6], [-215.7, -172.9], [-198.2, -154.4], [-173.8, -130.5], [-166, -114.5], [-169.4, -100.4], [-178.7, -101.3], [-181.6, -112.5], [-200.5, -115.9], [-208.8, -96.9], [-221.4, -91], [-235.5, -84.7], [-247.7, -77.4], [-261.3, -72], [-274.1, -73.1], [-281.2, -85.6], [-287, -95.8], [-295.2, -103.6], [-293.3, -114.8], [-294.2, -125], [-303.5, -123.5], [-324.1, -133.1], [-338.4, -145.9], [-340.8, -162.9], [-338.9, -176.5], [-354.4, -181.9]],
  // East of Health Services and St. Jerome's, north
  [[-132.9, 34.4], [-113.3, 41.3], [-109.1, 47.5], [-115.5, 69.9], [-103.8, 75.8], [-106.8, 105.9], [-124.3, 111.8], [-140.8, 125.5], [-160.2, 115.8], [-151.4, 95.8], [-151.4, 81.2], [-149, 64.1], [-134.9, 60.2], [-131.9, 47.1]],
  // The same lawn, south
  [[-138.6, 69.4], [-136.7, 60.7], [-126, 61.1], [-106.6, 70.8], [-107.6, 97.1], [-121.2, 100.1], [-134.8, 105.4], [-142.1, 115.2], [-139.7, 127.3], [-146, 144.9], [-154.8, 140.5], [-152.7, 133], [-172.2, 117.2], [-163, 106], [-152.3, 84.5], [-145.5, 85.5]],
  // Clearing by Laurel Creek
  [[-116.4, 114.7], [-107.6, 116.6], [-108.6, 150.2], [-115.5, 163.8], [-121.3, 160.9], [-124.2, 140]],
  // The sand courts of St. Jerome's and Conrad Grebel, with the lawn round them
  ...SAND_COURTS.map(({ ring }) => grown(ring, 0.8)),
  // South-east of the St. Jerome's houses
  [[-248.2, 237.5], [-228.7, 237.5], [-216.1, 236.5], [-211.2, 231.6], [-222.4, 224.8], [-237.2, 215.5], [-246.7, 215.1], [-257.3, 235.4]],
  // South of United College
  [[-255.5, 242.4], [-241.4, 243.3], [-227.8, 245.3], [-221.5, 247.2], [-223.4, 256], [-230.2, 264.7], [-222.5, 273.5], [-213.7, 273], [-214.2, 276.4], [-227.3, 285.7], [-240, 291.5], [-245.8, 291], [-249.7, 284.2], [-267.2, 295], [-274.5, 290.1], [-266.2, 278.4], [-255.3, 283.9], [-244.9, 263], [-255, 251.1]],
  // Behind Academic Centre 2
  [[-282, 149.9], [-265.5, 160.6], [-258.3, 165.5], [-257.3, 175.7], [-259.7, 180.6], [-278.7, 172.3], [-291.3, 170.9], [-288.4, 162.6], [-289.8, 158.2]],
  // West of the St. Jerome's lane
  [[-294.2, 128], [-281.1, 143.1], [-288.9, 150.1], [-292.7, 159.2], [-311.7, 163.1], [-320, 172.4], [-336.5, 171.4], [-346.2, 166.6], [-334, 142.2], [-312.2, 154.4]],
  // Renison quad
  [[-369.2, 28], [-345.9, 42.1], [-356.2, 58.8], [-377, 46]],
  // West of United College
  [[-387.9, 208.6], [-372.8, 207.6], [-363.6, 206.1], [-380.2, 275.8], [-395.7, 268], [-396.7, 226.1]],
  // Between United College and Conrad Grebel
  [[-328, 291], [-309.6, 295.4], [-299.9, 292.9], [-286.3, 294.8], [-277.5, 287], [-270.7, 302.6], [-269.8, 315.3], [-277.6, 330.8], [-293.1, 327.9], [-312.5, 332.8], [-324.2, 322.2], [-319.3, 307.5]],
  // East of the Grebel trail
  [[-245.5, 298.2], [-238.7, 306.5], [-247.4, 319.1], [-251.3, 341.5], [-258.2, 360], [-266.9, 358.1], [-269.8, 351.8], [-260.1, 325]],
  // Strip along Westmount Road
  [[-397.5, 289.2], [-368, 390.4], [-343.3, 450.2], [-349.1, 452.2], [-402.8, 299.9]],
];
/** The painted lines on V1 Green, traced from the satellite picture of 2026: an outer and an inner frame, five lines across, the middle, the two benches' boxes and the marks between them. */
export const FIELD_LINES: Vec2[][] = (() => {
  const [nw, sw, se, ne]: Vec2[] = [[-287.88, -117.85], [-265.91, -79.85], [-206.39, -107.97], [-228.1, -146]], [a, b, c, d]: Vec2[] = [[-282.48, -114.3], [-266.21, -85.82], [-211.61, -111.45], [-228, -139.9]];
  const on = (p: Vec2, q: Vec2, t: number): Vec2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  return [[nw, sw, se, ne, nw], [a, b, c, d, a], ...[0.25, 0.34, 0.66, 0.75].map(t => [on(a, d, t), on(b, c, t)]), [on(a, d, 0.5), on(b, c, 0.5), [-236.4, -93.8]], [[-247.95, -112.35], [-246.45, -113.05]],
    [[-263.6, -80.94], [-264.9, -83.6], [-246.3, -92.2], [-244.9, -89.78]], [[-227.8, -97.86], [-228.9, -100.2], [-210, -108.9], [-208.95, -106.76]], [on(b, c, 0.42), [-240.8, -91.72]], [on(b, c, 0.575), [-232.1, -95.82]]];
})();
/** The two small goals, which face each other across the field: both ends of the mouth, and the way out of its back. */
export const GOALS: { mouth: [Vec2, Vec2]; back: Vec2 }[] = [{ mouth: [[-273.6, -127.4], [-270.1, -129.05]], back: [-0.427, -0.904] }, { mouth: [[-256, -91.9], [-252.4, -93.55]], back: [0.427, 0.904] }];
/** Corners of that field with a margin of three metres. No tufts of grass stand on it. */
export const SOCCER_FIELD: Vec2[] = [[-267.1, -76], [-202.2, -106.7], [-226.9, -149.9], [-292.1, -119.2]];
export const onMown = (x: number, z: number): boolean => MOWN.some(r => inside(x, z, r));

/** Planted soil, level with the paving beside it. */
export const BEDS: Vec2[][] = [
  // United College
  FORE_BED, [[-348.3, 256.6], [-346.5, 256.6], [-347.4, 262.9], [-346.2, 268.4], [-347.5, 267.3], [-348.9, 262.8]], round(-340.6, 269.4, 2, 14), round(-324.3, 276.1, 2.3, 14),
  // St. Jerome's
  [[-265.1, 4.6], [-261.8, 4.9], [-263, 11], [-265.6, 10.9]], ringAt("stj", [[-12.6, -24.2], [-10.4, -25.4], [-8.1, -20.8], [-12.3, -19.9]]), ringAt("stj", [[-18.6, -4.8], [-16, -5.75], [-15.05, -3.35], [-15.5, -2.75], [-17.9, -2.2]]), [[-190.1, 27.6], [-188.3, 29], [-194.6, 38.3], [-196.5, 36.8]], [[-272.5, 32.8], [-272.2, 33.2], [-279, 43], [-279.7, 42.6]],
  [[-161.8, 43.6], [-153.9, 48.7], [-155, 50.3], [-162.8, 45.2]], [[-253.4, 48.4], [-248.1, 51.8], [-249.1, 53.8], [-252.3, 50.3], [-253.9, 49.4]], [[-155.2, 51], [-154.5, 51.5], [-163.5, 64.4], [-164.2, 64.1]], [[-275.8, 55.7], [-263.5, 63.7], [-263.9, 64.3], [-276, 56.3]], [[-245, 56.4], [-244, 57.1], [-252, 68.9], [-252.7, 67.7]], [[-253.8, 69.4], [-252.4, 69.6], [-255.2, 73.4], [-256.1, 72.8]],
  [[-217.8, 71.5], [-213.4, 74.4], [-213.9, 75.1], [-218.2, 72.3]], [[-212, 75.5], [-206.3, 79.3], [-207.9, 81.5], [-208.1, 80.6], [-211.3, 78.4], [-212.3, 78.6], [-213.9, 77.6]], [[-266.6, 82.8], [-241.5, 99.6], [-242.8, 101.6], [-267.9, 84.6]], [[-219.1, 98.6], [-215.8, 100.8], [-216.4, 101.6], [-219.7, 99.5], [-220, 99.2]], [[-268, 98.9], [-249.2, 111.6], [-250.4, 113.4], [-269.2, 100.6]], [[-256.4, 101], [-246.1, 107.9], [-246.6, 108.5], [-256.9, 101.6]],
  [[-228.3, 144.5], [-225.4, 146.4], [-228.8, 151.4], [-231.6, 149.5]], PATIO_BED, round(...stj(88, 78.4), 1.8, 14), round(...stj(97, 78.4), 2.2, 14),
  // Renison: turning court, garden, west bank, round court and the ramps
  TURN_BED, [[-322, 81.6], [-319.7, 83.3], [-325.4, 91], [-325.3, 93], [-330.6, 95.6], [-331.2, 94.8], [-326.8, 92.6], [-329.6, 92.6], [-330.4, 92.8]], [[-343.6, 88.4], [-342.3, 88.8], [-342, 90.4], [-343.8, 93.1], [-346, 94.4], [-346.5, 94], [-346, 90.6]], [[-337.9, 94.4], [-336.9, 95.4], [-339, 97.3], [-345.1, 99.9], [-345.9, 98.9], [-340, 96.3]],
  [[-324.9, 96.4], [-322.1, 98.4], [-332.6, 112.6], [-335.5, 110.8]], [[-336.8, 97], [-337.1, 99.6], [-342.2, 101.9], [-343.4, 101], [-337.8, 98.5]], [[-347.4, 100.6], [-346.3, 101.3], [-347.3, 103.5], [-347.4, 108.2], [-346, 108.2], [-345.4, 103], [-344.6, 102.3], [-343.9, 102.9], [-344.5, 108], [-345.3, 109.4], [-346.9, 109.9], [-348.8, 108.4], [-348.5, 102.9]],
  [[-385.3, 109], [-378.3, 113.6], [-378.4, 114.9], [-385.5, 110.3]], [[-425, 112.4], [-421.7, 184.8], [-421.7, 186], [-425, 186]], GARDEN_BED, [[-362.1, 117.6], [-352, 125], [-352.9, 126.5], [-363, 119.1]], [[-369.1, 122], [-366.6, 123.6], [-367.8, 125.4], [-370.3, 123.6]],
  // Health Services
  [[-169.3, -27.2], [-159.5, -17.6], [-159.5, -15.8], [-160.1, -14.4], [-162.1, -14.9], [-164, -15.9], [-166.9, -18], [-168.9, -21.9], [-171.6, -24.9]], [[-166.8, -13.9], [-163.4, -12], [-159.5, -10.8], [-151.2, -9.5], [-151.9, -6.8], [-167.6, -11.1]], TAXI_BED,
];
const soil = BEDS.map(ringTest);
export const inBed = (x: number, z: number): boolean => soil.some(on => on(x, z));

// ---- Routes ----
type Options = { width?: number; surface?: PathSurface; court?: true; name?: string };
const walk = (width: number, ...points: Vec2[]): [PathKind, Vec2[], Options] => ["footway", points, { width }], trail = (width: number, ...points: Vec2[]): [PathKind, Vec2[], Options] => ["footway", points, { width, surface: "asphalt" }];
/** The drive on the west side of Conrad Grebel and the loop before its south court, from north to south. */
const GREBEL_DRIVE: Vec2[] = [[-360.51, 342.81], [-351.7, 361.08], [-343.11, 376.99], [-338.33, 387.34], [-337.9, 393.96], [-341.65, 400.74], [-347.08, 407.76], [-354.29, 417.4], [-339.89, 444.38], [-330.56, 461.87], [-317.63, 472.49], [-302.82, 463.79], [-297.82, 462.08], [-292.09, 460.84], [-288.09, 461.96], [-284.22, 464.03], [-278.44, 472.86]];
export const ROUTES: [PathKind, Vec2[], Options?][] = [
  // United College: along the end of the lot and the lane to the terrace, down between the two wings, along the apartments, and its branches
  walk(2.2, ...soft([utd(14.95, -18.1), utd(34.6, -19.7), utd(36.3, -18.4), utd(38.7, -15.4)], 1.5)), walk(2.2, utd(14.95, -18.1), utd(14.7, 29.4)), walk(2.4, utd(9.4, -0.6), utd(9.4, -12)),
  walk(2.9, ...soft([[-315.8, 209.2], [-314.4, 210.2], [-310.2, 213.6], [-307.5, 216.6], [-303.3, 222.2], [-300.1, 225.6], [-297, 227.8], [-293.1, 229.3], [-285.5, 230.9], [-269.5, 233.4], [-262.5, 235.2], [-252, 238.5], [-247.4, 239.5], [-240.9, 239.6]])),
  walk(1.9, ...soft([utd(49.6, 19), utd(49.6, 16.5), utd(51.3, 15.2), utd(57, 12.6), [-303.3, 222.2]], 1.2)), walk(2, ...soft([[-285, 231.2], [-281.2, 235.2], [-278.9, 239.2], [-277, 241.8], [-277.4, 245.6], [-279.6, 246.5]])), walk(1.8, [-270, 233.4], [-273.8, 237.6], [-278.3, 240]),
  walk(2.4, [-267.4, 229.6], [-267.9, 233.8]), walk(2.3, [-306.2, 248.2], [-305, 250.8], [-303.8, 253.4], [-300.4, 256.8], [-295, 260.6], [-291, 264.2], [-287.5, 268]), walk(2.6, [-273.6, 267.6], [-270.2, 265], [-267.4, 261.6]), walk(2.4, [-260.4, 248.4], [-260.1, 243], [-260.8, 235.8]),
  walk(2.1, [-354.7, 253.6], [-355.4, 264], [-355.9, 284.2], [-356.2, 291.8]), walk(2.2, [-350.9, 255.2], [-350.3, 259.5], [-350, 263], [-348.6, 270.4], [-346.7, 277], [-344.2, 281.8], [-342.4, 284.3]), walk(2.1, [-360.1, 282.6], [-360.1, 284.4], [-349, 284.4], [-342.4, 284.3]),
  walk(2.2, [-348.6, 252.5], [-341.4, 260.2], [-336, 264.2], [-333.2, 265.6]), walk(3, [-332, 257.6], [-332, 261.6], [-333.2, 265.6], [-333.1, 271.6], [-334.5, 275.8], [-337.6, 280], [-342.4, 284.3], [-341.6, 287], [-342.4, 292.2]), walk(2.3, [-333.2, 265.6], [-328.6, 262], [-324.9, 259], [-322.6, 255.5], [-322.6, 252.9]),
  walk(2.4, ...soft([utd(14.95, -11.7), [-390.6, 213.1], [-397, 222.9], [-383.7, 283.5], [-383.3, 291]], 3)),
  trail(2.4, ...soft([utd(39.5, -24.07), utd(43.2, -24.4), utd(46.4, -26.6), utd(50.5, -32), [-307, 173.9], [-293.3, 171.6], [-292, 166.8], [-291.7, 162.8], [-285.4, 155], [-280.7, 150.9], [-278.6, 149.8]])),
  // St. Jerome's: drives, and the walks round the residence and its loop
  ["service", [[-304.1, -3.1], [-305.2, 5.5], [-308.1, 21.5], [-308, 27], [-305.6, 38.4], [-303.6, 44]], { width: 6.8 }], ["service", [[-303.6, 44], [-297.6, 71], [-284.4, 118.6], [-279.4, 126.3], [-271.3, 133.9]], { width: 5.4 }], ["service", [[-304.8, 14.6], [-298, 15.4]], { width: 6.6 }],
  ["service", [[-253.6, 1.5], [-254.6, 9.5]], { width: 5.4 }], ["service", [[-254.6, 9.5], [-254.4, 19], [-255.6, 27.4]], { width: 3.4 }],
  walk(2.4, [-295.2, 15.5], [-284, 22.9], [-270.4, 32.2]), walk(2.2, ...soft([[-290.6, 18.75], [-266.7, 22.15], stj(-18.5, -0.9), stj(-14.6, -1.55)])), walk(2.3, [-264.4, 23.6], [-270.3, 32.4], [-280.6, 48]),
  walk(2.2, ...soft([[-280.4, 51.4], [-278, 53.1], [-262, 63.5], [-258.7, 64.4], [-255.6, 62.4], [-251.5, 56.2], [-251.4, 53.4], [-253.4, 50.9], [-258, 48.2], [-256.6, 45.4], stj(-1.4, -1.55)])), walk(2.6, stj(-17.3, 36.2), stj(5.93, 36.2)),
  walk(2.2, ...soft([[-258.6, 64.6], stj(8.74, 34), stj(8.74, 41.6), stj(8.8, 57.8), stj(9.2, 61.5), stj(11.5, 64.4), [-272.6, 95.4]])), walk(3, stj(9, 57.8), stj(20.4, 57.8)), walk(3.7, ...soft([stj(45.5, 57.8), stj(49.5, 57.8), stj(55, 53.7), stj(78, 53.7)], 3)),
  walk(2.3, stj(44.3, 61), stj(44.3, 91.6)), walk(1.6, ...soft([stj(44.3, 73.5), stj(48.2, 73.5), [-255.4, 133], [-256.4, 139.4]], 1)), walk(1.5, [-261.4, 138.3], [-256.4, 139.4], [-251.2, 140.5]),
  // Along the south edge of the main lot to the door between the halls, up the end of the lot, and round Academic Centre 2
  walk(2.2, stj(-8.3, -1.55), stj(-1.4, -1.55), stj(40.75, -1.55), stj(64, -1.55)), walk(2, stj(40.75, -1.55), stj(40.75, -41.5)), walk(2.2, stj(38.4, -41.7), [-162.45, 28.8], [-157.5, 30.7]), walk(2.4, stj(40.75, -41.5), stj(69, -41.5), stj(88, -41.5)), walk(3, stj(69, -41.5), stj(69, -52.1)),
  walk(2.4, stj(88, -41.5), [-156.4, 57.6], [-164, 68.4], stj(88, -3.2)), walk(2.6, [-164, 68.4], [-149.6, 73.4], [-146.5, 73.8]), walk(2.4, ...soft([stj(102.3, -20.8), stj(105.6, -15.5), stj(107.3, -10), [-163, 102], [-163.6, 104.2], [-166, 104.4]])),
  // Quad
  walk(2, ...soft([stj(71.4, 18.7), stj(44.9, 18.7), stj(44.9, 34.1), [-219.4, 94], [-213.9, 95.2], [-209, 95.1], [-205.6, 97], [-204.6, 100], [-205.4, 103.2], [-208.6, 107.8]], 1.5)), walk(1.4, stj(62.9, 21.8), stj(62.9, 18.7)),
  // South of the Academic Centre towards the creek
  // Garden of the Academic Centre: walks at right angles round two lawns, from the stair and the ramp to the doors and the trail
  walk(2.6, stj(83.9, 68.4), stj(83.9, 70.5), stj(83.9, 86.4), stj(83.9, 94)), walk(2.4, stj(83.9, 70.5), stj(91.9, 70.5), stj(102.1, 70.5)), walk(2.4, stj(102.1, 63.5), stj(102.1, 70.5), stj(102.1, 76.6), stj(102.1, 86.4)),
  walk(2.4, stj(83.9, 86.4), stj(91.9, 86.4), stj(102.1, 86.4)), walk(2.4, stj(91.9, 70.5), stj(91.9, 86.4)), walk(2.4, stj(102.1, 76.6), stj(111, 76.6)),
  trail(2.4, ...soft([stj(102.1, 86.4), stj(107.6, 86.4), stj(110.6, 88.4), [-204, 172.6]], 2), [-200.5, 182.7], [-188.5, 207.9], [-183.9, 218.9], [-180.6, 229.3], [-181.9, 236.1], [-182.2, 241.5]),
  // Renison: drives, yard, courtyard, east side, and the garden
  ["service", [[-417.9, -6.5], [-417.6, 6], [-419, 16], [-420.4, 40], [-421, 60], [-422.2, 80], [-421.8, 111.2]], { name: "University Campus Lane", width: 6.4 }], ["service", [[-317.5, -4.1], [-318.3, 8], [-318.3, 38]], { name: "University Campus Lane", width: 6.8 }],
  walk(1.8, ren(-6.6, -8.6), ren(-6.6, 7.2)), walk(1.9, [-366, 22.6], [-368.9, 26.2], [-372, 31.2], [-372.6, 34], [-377.6, 41], [-380.3, 47.2], [-381.9, 50.7]), walk(1.8, [-367.6, 24.4], [-371.9, 21.3], [-375.4, 20.4], [-377.4, 22.6]), walk(1.8, [-374, 29.6], [-371.8, 31]), walk(1.7, [-380.3, 47.2], [-356.8, 64]),
  walk(2.2, ren(49, 26.2), ren(62.6, 26.2), ren(69, 26.2), [-311.1, 70.4]), walk(2.2, ...soft([ren(53, 35.6), ren(62.6, 35.6), ren(62.6, 26.2)], 3)), walk(2.2, ren(61.35, 30), ren(62.6, 30)),
  walk(2.2, ren(49.55, 105.35), ren(54.2, 110)), walk(2.2, [-304.8, 150.6], [-300, 154], [-296, 157.4], [-291.7, 162.8]), walk(1.9, [-311.8, 122.4], [-313.2, 126], [-314.2, 132.5], [-317.2, 136.4]),
  walk(2.2, [-375, 192.4], [-374.9, 178.4]),
  walk(2.2, ...soft([[-355.2, 157.6], [-358.6, 161.6], [-358.5, 169], [-353.3, 176.2], [-351.6, 186.5]], 3)),
  // Conrad Grebel: straight along the north wall, up to the lot from both doors, the west doors, and the stone hall
  walk(2, cgr(-5, -1.1), cgr(7.3, -1.1), cgr(17, -1.1)), walk(2.4, cgr(7.3, -1.1), cgr(7.3, -6.6)), walk(2.4, cgr(16.9, 22.4), cgr(16.9, -1.1), cgr(16.9, -6.6)), walk(2.4, cgr(-0.3, 13.2), cgr(-5, 13.2)), walk(2.4, cgr(-0.3, 28.4), cgr(-5, 28.4)),
  // One walk at a steady distance beside the west drive and the loop, from the north end to the lot in the south
  walk(2.2, cgr(-5, -1.1), ...soft(beside(GREBEL_DRIVE, 4.2).slice(1), 5), [-269.48, 470.72]),
  // To the apartments and down the bank, straight onto the stair and straight off it
  walk(2.2, ...soft([cgr(17, -1.1), cgr(20.8, -1.1), cgr(23.2, 0.9), cgr(28.9, 13.6), [-310.4, 348], [-301.4, 355.2], [-300.1, 359.6], [-300, 362.2], [-299.86, 365.3]])), walk(2.2, ...soft([[-299.42, 372.4], [-299.25, 374.2], [-297.7, 376.2], [-287, 393.5]])), walk(2, [-309, 343.6], [-310.8, 343.6], [-315.2, 346.6]),
  walk(2.2, [-281.8, 343.3], [-276.97, 343.9]), trail(2.4, ...soft([[-280.4, 350.2], [-287.7, 354.9], [-296, 361.2], [-300, 362.2]])),
  walk(2.4, [-300.4, 401.8], [-295.6, 399.3]), trail(2.4, [-295.6, 399.3], [-287, 393.5], [-284.9, 392.3]), walk(2, cgr(-2.4, 76.4), cgr(-14.9, 76.4), cgr(-33.4, 76.4)), walk(2, cgr(-14.9, 76.4), cgr(-14.9, 81.5)),
  walk(2, [-296.75, 457.85], [-291.6, 470.65]), walk(2, [-290.5, 473.35], [-289.6, 475.6]), walk(2.4, cgr(16.9, 123.1), [-277.9, 453.3], [-278.7, 464.7]),
  // Health Services
  ["service", [[-222.9, -8.2], [-224.3, -3.7], [-226.7, 5]], { name: "Ambulance & Taxi Access" }], walk(2.6, [-207.7, -6.4], [-207.4, -3.4]), trail(2.6, [-134.7, -17], [-139.2, -14.9], [-146.6, -11.1], [-148.6, -10.8], [-153.9, -11.7], [-160.5, -13.3], [-168.2, -17.2]), trail(2.4, [-134.7, -17], [-136.3, -20.8], [-143.6, -27.4]),
  trail(1.4, [-152.4, -19.5], [-145.3, -26.5], [-143.6, -27.4]), trail(1.6, [-158.25, -15.85], [-158.6, -13]), trail(1.8, [-151.7, -5.35], [-148.8, -4.8]),
  // The trail reaches the edge of the lane, and the crossing starts there
  trail(2.8, [-124.87, 32.01], [-136.6, 29.72]), ["crossing", [[-136.6, 29.72], [-138.86, 30.75], [-144.72, 33.39]]],
  trail(2.4, [-99.1, 46.3], [-107.06, 49.91], [-121.92, 55.43], [-139.94, 60.3], [-142.6, 60.65]), ["crossing", [[-142.1, 60.58], [-144.26, 60.85], [-147.1, 61.2]]],
];
/** Mapped lines drawn again above, lines inside buildings, courts and lots, by their two ends. */
const REPLACED: [Vec2, Vec2][] = [
  // United College
  [[-340.6, 196.4], [-354.4, 240.5]], [[-340.6, 196.4], [-322, 204.8]], [[-322, 204.8], [-320, 206.3]], [[-354.4, 240.5], [-354.8, 250.5]], [[-350, 205.2], [-358.1, 209.1]], [[-320, 206.3], [-293.1, 230.2]], [[-293.1, 230.2], [-269.3, 233.7]], [[-269.3, 233.7], [-240.9, 239.6]], [[-318.8, 229.7], [-305.3, 220.5]],
  [[-315, 210.2], [-319.2, 214.9]], [[-283.9, 249.5], [-269.3, 233.7]], [[-285.7, 231.4], [-278.9, 240.3]], [[-305.1, 244.5], [-260.2, 236.2]], [[-331.7, 252], [-343.1, 295.8]], [[-332.9, 264.2], [-321.3, 254.9]], [[-344.6, 251.1], [-332.9, 269.7]], [[-362.7, 283.5], [-342.4, 284.5]],
  [[-350.1, 255.7], [-342.4, 284.5]], [[-355.2, 259.2], [-350.6, 262]], [[-354.8, 250.5], [-356.1, 295.1]],
  // St. Jerome's
  [[-283.2, 53.4], [-207.5, 118.4]], [[-211, 123.6], [-210.1, 136.7]], [[-210.1, 136.7], [-207.6, 145]], [[-207.6, 145], [-182.2, 241.5]], [[-226, 164.4], [-206.1, 160.3]], [[-221.6, 159.2], [-213.3, 144]], [[-231.1, 158.6], [-207.6, 149.2]], [[-208.2, 119.4], [-225.7, 107.8]], [[-182, 83.6], [-150.8, 49.1]],
  [[-241.2, 104.4], [-258, 130.2]], [[-157.5, 30.7], [-194.5, 20.6]], [[-150.8, 49.1], [-160.9, 29.8]], [[-253.6, 1.5], [-268.1, 46.2]], [[-254.9, 12], [-289.5, 9.2]], [[-289.5, 9.2], [-255.5, 15.9]], [[-304.1, -3.1], [-269.5, 138.9]], [[-187.9, 22.4], [-283.2, 53.4]], [[-281.3, 50.5], [-271.3, 32.5]],
  [[-265.2, 23.4], [-260.5, 24.6]], [[-260.5, 24.6], [-253.7, 27.8]], [[-247.1, 31.9], [-253.7, 27.8]], [[-249.1, 24.8], [-252, 28.8]], [[-255.5, 15.9], [-242.2, 17.3]], [[-241.7, 13.1], [-254.9, 12]], [[-241.7, 13.1], [-243.2, 23.3]], [[-242.2, 17.3], [-236.1, 16]], [[-207.5, 118.4], [-186.9, 87.6]], [[-182, 83.6], [-186.9, 87.6]],
  [[-228, 154.9], [-221.6, 159.2]], [[-146.5, 73.8], [-164, 68.4]],
  // Renison
  [[-375, 192.4], [-377, 178.7]], [[-359.1, 189.1], [-377, 178.7]], [[-306.3, 149.6], [-291.7, 162.8]], [[-377, 114.9], [-375.9, 131.5]], [[-414.7, 163.1], [-416.7, 107.9]], [[-416.7, 107.9], [-417.9, -6.5]], [[-422.1, 70.7], [-394.4, 76.9]], [[-424.7, 33.8], [-444.7, 38.7]], [[-424.4, 17.1], [-422.1, 70.7]], [[-311.1, 70.3], [-320.9, 59]], [[-322.6, 62.6], [-332.1, 57.8]],
  [[-317.4, 41.6], [-317.5, -4.1]], [[-320.3, 55.3], [-322.6, 62.6]], [[-313.5, 54.1], [-313.5, 54.1]], [[-378.6, 129.4], [-377, 178.7]], [[-414.7, 163.1], [-414, 180.6]], [[-395.3, 116.6], [-394.6, 178.5]], [[-424.4, 17.1], [-419.2, 13.1]], [[-311.1, 70.3], [-331.5, 63.8]], [[-354.5, 155.5], [-341.6, 187.4]],
  // Conrad Grebel
  [[-327.1, 340.7], [-298.1, 362.7]], [[-298.1, 362.7], [-287, 393.5]], [[-269.5, 470.7], [-330.8, 336.5]], [[-296.5, 456], [-291.5, 471]], [[-301.4, 402.5], [-284.9, 392.3]], [[-290.4, 473.6], [-291.5, 471]], [[-290.4, 473.6], [-288.6, 478.1]],
  [[-351.2, 196.4], [-383.8, 283.6]], [[-325.2, 186.7], [-280.7, 150.9]], [[-360.5, 342.8], [-327.1, 340.7]], [[-280.4, 350.2], [-298.1, 362.7]],
  // Health Services
  [[-197, -42.2], [-226.7, 5]], [[-134.7, -17], [-179.9, -17.8]], [[-134.7, -17], [-146.6, -30.1]],
  [[-99.1, 46.3], [-139.94, 60.3]], [[-139.94, 60.3], [-147.24, 61.22]], [[-353.41, 176.15], [-355.09, 187.5]], [[-359.1, 189.1], [-353.3, 176.2]], [[-124.87, 32.01], [-134.37, 28.71]], [[-134.37, 28.71], [-144.72, 33.39]],
];
/** Lines kept as mapped, with the width of the reference. */
const WIDTHS: [Vec2, Vec2, number][] = [
  [[-335.3, 96.7], [-311.1, 70.3], 2], [[-316.7, 92.7], [-340, 112.8], 1.9], [[-335.3, 96.7], [-347.7, 99.3], 1.9], [[-359.1, 189.1], [-377, 178.7], 2],
];

// ---- Walls ----
/** Free-standing walls: line, thickness, top above the higher ground beside it, and height of the railing on it. */
/** Rails on the edge of a terrace, with their level. */
export const RAILS: [Vec2[], number][] = [[ringAt("utd", [[46.8, -11.6], [45.6, -8], [45.2, -6.9]]), DATUM.utd + 3.5]];
/** Bicycle racks: place, direction and loops. */
export const RACKS: [number, number, number, number, number][] = [[-270.4, 96.6, 0.85, 0.52, 4], [-252.2, 124.6, 0.55, 0.84, 5], [-352.8, 261, 1, 0, 0], [-172.6, -18.5, 0.96, 0.28, 3], [-322.9, 346.1, 0.9, 0.45, 4]];
/** Level ground under each. */
export const RACK_PADS: Vec2[][] = RACKS.filter(q => q[4]).map(([x, z, u, v, n]) => { const l = n * 0.4 + 0.9, w = 1.6; return [[x - u * l + v * w, z - v * l - u * w], [x + u * l + v * w, z + v * l - u * w], [x + u * l - v * w, z + v * l + u * w], [x - u * l - v * w, z - v * l + u * w]]; });
export const WALLS: { line: Vec2[]; thick: number; rise: number; rail: number }[] = [
  { line: ringAt("stj", [[85.4, 65], [92, 65]]), thick: 0.5, rise: 0.1, rail: 0.95 }, { line: ringAt("stj", [[92, 58.9], [92, 51.1]]), thick: 0.75, rise: 0.45, rail: 0 },
  { line: [[-279.2, 53.8], ringAt("stj", [[4.7, 34.5]])[0]], thick: 0.42, rise: 0.1, rail: 0.95 },
  { line: ringAt("stj", [[7.32, 34.6], [7.32, 40.6]]), thick: 0.5, rise: 0.06, rail: 0 },
  { line: ringAt("ren", [[55.65, 95.4], [55.65, 98.95], [56.6, 98.95]]), thick: 0.35, rise: 0.12, rail: 0.95 }, { line: ringAt("ren", [[56.75, 98.9], [56.75, 102.75], [67.1, 102.75]]), thick: 0.25, rise: 0.12, rail: 0 }, { line: ringAt("ren", [[72, 98.9], [72, 103.6]]), thick: 0.25, rise: 0.12, rail: 0.9 },
];

// ---- Seats ----
type Seat = [x: number, z: number, dx: number, dz: number];
/** Benches: place and the direction they face. */
export const BENCHES: Seat[] = [
  [-317.4, 212.1, 0.9, 0.4], ...([[-310.4, 210.1], [-303.9, 213], [-296.9, 216.1], [-289.9, 219.3], [-282.9, 222.4], [-275.9, 225.5]] as Vec2[]).map(([x, z]): Seat => [x + 0.35, z + 0.75, -0.41, 0.91]),
  [-223.4, 106.4, 0.8, -0.55], [-214.2, 104.1, -0.546, 0.838], [-211.3, 83.6, 0.55, -0.8], [-374.3, 49, 0.6, 0.8], [-360.9, 58.3, -0.5, -0.85], [-353.2, 54.4, -0.6, 0.8], [-311.2, 118, 0.85, 0.5], [-304.9, 117.2, -0.7, 0.7], [-306.4, 123.6, -0.3, -0.95], [-138.5, -19, 0.6, 0.8], [-121.8, -12.2, 0.1, -1], [-212.6, 480, 0.7, -0.7],
  // By Strauss Lake and the creek, beside the trails and facing the water or the way
  [-117.2, -19.1, -0.1, -1], [-111.5, 49.2, 0.35, 0.94], [-223.5, 294.3, 0.5, 0.86], [-222.6, 525.4, 1, 0.05],
];
/** Picnic tables: place and turn. */
export const TABLES: [number, number, number][] = [[-216.6, 103.3, 0.6], [-212.6, 109, 0.6], [-208.3, 89.3, 0.3], [-376.6, 34.6, 0.7], [-361.3, 47, 0.7], [-365.5, 52, 0.7], [-358.7, 51.2, 0.7], [-280.6, 270, 0.4], [-278.2, 274.8, 0.4], [-283.2, 275.4, 0.4], [-177.9, 112.4, 0.9], [-173.6, 107.4, 0.9], [...stj(96.5, 67), 0.5], [-294.3, 272.4, 0.4], [-194.3, 204.5, 0.8], [-278.6, 386, 0.46]];
/** Level ground under every bench and table, as wide as the whole seat with the feet of the people on it. */
export const SEAT_PADS: Vec2[][] = [...BENCHES.map(([x, z, dx, dz]): [number, number, number, number, number] => [x, z, dx, dz, 0]), ...TABLES.map(([x, z, turn]): [number, number, number, number, number] => [x, z, Math.sin(turn), Math.cos(turn), 1.7])].map(([x, z, dx, dz, r]) => { const l = Math.hypot(dx, dz), a = r || 0.55, c = r || 1, u = dx / l * a, v = dz / l * a, p = -dz / l * c, q = dx / l * c; return [[x + u + p, z + v + q], [x - u + p, z - v + q], [x - u - p, z - v - q], [x + u - p, z + v - q]]; });

// ---- Lots ----
const LOTS: Record<string, Vec2[]> = {
  // St. Jerome's: north-west, main, west with its loop, by the lane, and south
  w574197214: [[-298, 1.8], [-265.3, 4.4], stj(-28.5, -8.5), stj(-22, -0.4), [-266.5, 20.8], [-289.4, 17.8], [-293.9, 14.6], [-295.8, 15.9], [-298, 18.6], [-302.4, 20], [-301.7, 13.4], [-300.9, 11.5]],
  w574226614: [...ringAt("stj", [[-17.3, -18.1], [-7, -20.2], [-10.3, -26.3]]), [-196.3, 14.8], ...ringAt("stj", [[33.2, -39.4], [39.5, -39.2], [39.5, -2.9], [-8.3, -2.9], [-10.9, -6.1], [-15, -14]])],
  w574226615: ringAt("stj", [[-19.8, -0.2], [-2.7, -0.2], [-2.7, 18.4], [-1.3, 19.2], [4.8, 18.7], [6.2, 19.3], [7.2, 21], [7.2, 28.8], [6, 31], [3, 31.8], [-13, 31.3], [-14.6, 28.6], [-14.6, 19.3], [-19.2, 19.3], [-19.2, 11], [-20.2, 10]]),
  w574226601: [[-191.5, 14.6], [-161, 22.8], [-162.1, 27.5], [-192.6, 19.4]],
  w1576201353: [[-277.5, 136.6], [-261.7, 133], [-260.8, 134], [-260, 137.8], [-262.6, 141.5], [-265.3, 144.6], [-265.9, 145.6], [-260.8, 146.5], [-258.6, 155.9], [-275.5, 160.1], [-276.9, 159.1], [-282, 138.1]],
  // Renison: west and south
  w137182373: [[-452.8, 14.3], [-425.8, 9.5], [-424.9, 14.8], [-422.6, 14.5], [-423.4, 50], [-424.8, 76.4], [-428.1, 77.4], [-434.4, 79.1], [-455.4, 28], [-453.9, 24.1], [-451.4, 22.4]],
  w137182374: [[-425, 111.2], [-419, 111.2], [-416.2, 107.2], [-411.9, 105.1], [-404.5, 105.9], [-398.9, 107.6], [-394.5, 110.3], ...ringAt("ren", [[49.9, 108.7], [73, 108.7], [73, 118.4]]), [-359.5, 148.5], [-367.9, 160.9], [-367.3, 178.6], [-376.2, 178.6], [-376.2, 182.9], [-390.1, 182.8], [-399.4, 183.8], [-421.5, 185.1], [-425, 112]],
  // The strip beside the trail, and the lot south of Conrad Grebel without the bank behind it
  w175807862: [[-153, 13.1], [-162.5, 10.7], [-184.8, 4.2], [-200.8, 0.1], [-208.5, -1.4], [-210.2, 5.2], [-195, 8.4], [-177.7, 12.7], [-166.1, 15.9], [-154.2, 19.3]],
  w137280131: [[-320.7, 486], [-281.1, 550], [-251.4, 532.9], [-248.3, 526.7], [-248, 521.1], [-245.7, 510.8], [-247.8, 506.4], [-248.2, 505.5], [-268.6, 472.1], [-276.2, 472.1], [-279, 470.4], [-290.2, 475.3], [-306.5, 482.3]],
  // On the north side of University Campus Lane, west of United College, and north of Conrad Grebel up to the lawn along its wall
  w573764364: [[-392, -11.3], [-335.5, -8], [-335.1, -15.2], [-391.6, -18.6]],
  w137280116: [[-401.9, 287.4], [-385, 283.8], [-398.3, 223.2], [-402.3, 223.6], [-402.8, 217.3], [-399.4, 212.5], [-393.5, 206], [-391.1, 211.8], utd(13.3, -12.4), utd(13.3, -24.3), [-361.8, 187.6], [-375, 192.4], [-380.5, 194.4], [-382.9, 189.5], [-398.8, 194.7], [-397.5, 201.3], [-405.5, 201.2], [-410, 198.7], [-414.7, 193], [-420.9, 196.2], [-414.1, 204.4], [-415, 206.2], [-418.7, 206.9]],
  w130345072: [[-374.9, 291], [-375.4, 325.1], [-371.5, 325.2], [-368.5, 331.5], [-360.5, 342.8], cgr(-6.5, -6.3), cgr(27.8, -6.3), [-327, 292.2], [-356.3, 291.4]],
};
export const A17_LOTS: Record<string, Vec2[]> = Object.fromEntries(Object.entries(LOTS).map(([id, ring]) => [id, S(ring)]));
export const LOOP_BED: Vec2[] = [[-273, 47.3], [-272.1, 47], [-258.7, 55.9], [-258.2, 56.6], [-258.3, 57.3], [-258.9, 57.8], [-260, 57.6], [-273, 48.8]];
const LOT_BEDS: Record<string, Vec2[][]> = {
  w574226614: [[[-238.9, 17.5], [-237.1, 17.6], [-236.6, 18.3], [-237.4, 23.3], [-224.1, 26.5], [-224, 27.1], [-227.1, 31.8], [-227.6, 31.9], [-239, 24.3], [-240, 23], [-239.5, 18.3]], [[-222.4, 26.8], [-210.1, 29.3], [-209.9, 29.9], [-212.6, 33.9], [-213.1, 33.9], [-222.6, 27.4]]],
  w574226615: [LOOP_BED],
  w137182373: [[[-443, 24.8], [-442.4, 24.8], [-438.1, 35.3], [-439, 35.5], [-443.3, 25]], [[-434.9, 40.8], [-434.5, 41], [-432.6, 51.1], [-433.3, 51.3], [-436.8, 41.5]], [[-425.9, 22.1], [-423.6, 21.7], [-423.6, 32.4], [-424.5, 32.4], [-426.3, 22.8]], [[-426.5, 39], [-424, 39], [-424, 45.1], [-425.1, 49.8], [-425.4, 55.8], [-426.5, 53], [-428, 44.8], [-425.6, 44.4]]],
  w137182374: [[[-411.3, 115], [-409.5, 113.9], [-402.5, 115], [-401.1, 117.9], [-401.8, 118.5], [-406.6, 118.8], [-407.1, 116.1], [-411.3, 116.1]], [[-394.4, 122.9], [-393.4, 123.3], [-389.5, 126.5], [-389.9, 127.1], [-394.4, 127.4], [-395, 126.9]], [[-388.8, 127.3], [-388.1, 127.3], [-383.1, 130.8], [-383.3, 131.8], [-388.5, 132.3], [-388.9, 129.9]],
    [[-375.5, 135.1], [-374.6, 135.1], [-371.8, 137], [-371.8, 137.8], [-372.6, 138.4], [-375.8, 138.3]], [[-374.6, 149.7], [-371.1, 149.3], [-370.6, 150.4], [-372, 151.9], [-374, 152], [-375.1, 151]], [[-387.3, 154.9], [-383, 154.8], [-382.3, 155.1], [-382.5, 156.8], [-385.6, 158.5], [-393, 159.1], [-394.1, 159], [-394.1, 158.1], [-387.6, 157.6]],
    [[-410.1, 156.5], [-405.3, 156.6], [-404.9, 159.9], [-405.4, 160.1], [-410.3, 158.3]], [[-373.1, 161.6], [-369.8, 163.4], [-370.3, 164.5], [-374, 164.5], [-374.1, 163.4]]],
};
const HOLES: Record<string, Vec2[][]> = Object.fromEntries(Object.entries(LOT_BEDS).map(([id, rings]) => [id, rings.map(S)]));
/** Kerbed islands in the lots, all planted with grass but the gravel one in the loop. */
export const LOT_ISLANDS: Vec2[][] = Object.values(LOT_BEDS).flat();
/** Every lot of the area, and those whose bays are drawn one by one below. */
export const A17_LOT_IDS = new Set([...Object.keys(A17_LOTS)]);
export const A17_MARKED = new Set(Object.keys(A17_LOTS).filter(id => id !== "w137280116" && id !== "w130345072"));
const bays = (first: Vec2, last: Vec2, count: number, depth: Vec2, extra: Partial<BayRow> = {}): BayRow => ({ first, last, bays: count, depth, ...extra });
/** The lot south of Conrad Grebel from its west corner: metres across and along, and the depth of a bay. */
const south = (a: number, t: number): Vec2 => [-320.7 + 0.8504 * a + 0.5262 * t, 486 - 0.5262 * a + 0.8504 * t], SOUTH_BAY: Vec2 = [4.25, -2.63];
export const A17_ROWS: BayRow[] = [
  // St. Jerome's
  bays([-298, 2.2], [-269.8, 4.6], 10, [-0.46, 5.4]), bays([-269.8, 4.6], [-266.7, 4.9], 1, [-0.4, 5.3], { hatched: [0] }), bays([-288.8, 17.8], [-266.8, 20.5], 8, [0.45, -4.8]),
  bays([-240.4, 7.3], [-237.9, 7.8], 1, [-0.95, 5.2], { hatched: [0] }), bays([-237.9, 7.8], [-199.6, 14.7], 14, [-0.95, 5.3]), bays([-236.6, 23.35], [-210, 28.85], 10, [0.8, -5]), bays([-195, 24], [-208.2, 43.8], 9, [-4.4, -2.95]),
  bays(stj(-4.6, -3), stj(35.8, -3), 14, [2.95, -4.3], { reserved: [] }), bays([-222.3, 27.98], [-213.3, 33.88], 4, [-2.6, 4]), bays([-248.2, 18.7], [-248.94, 23.94], 2, [5, 0.9], { reserved: [0, 1] }),
  bays([-264.4, 25.2], [-273.4, 39.2], 6, [4.3, 2.75], { reserved: [5] }), bays(stj(-2.8, 0.9), stj(-2.8, 3.6), 1, [-4.3, -2.75], { reserved: [0] }), bays(stj(-2.8, 11.2), stj(-2.8, 16.6), 2, [-4.3, -2.75], { hatched: [1] }), bays([-191.2, 14.9], [-161.4, 23], 11, [-1.14, 4.34]),
  bays([-281.7, 138.6], [-277.2, 156.9], 7, [5, -1.25]), bays([-263.45, 133.85], [-262.15, 138.85], 2, [-4.8, 1.1]), bays([-261.6, 146.6], [-259.1, 155], 3, [-5, 1.25]),
  // Renison, west lot
  bays([-452.2, 14.5], [-427.5, 10.1], 9, [0.95, 5.35]), bays([-453.8, 31.2], [-434.1, 79], 19, [4.75, -1.95]), bays([-439.1, 29.75], [-426, 27.4], 5, [-0.95, -5.1]), bays([-439.1, 29.75], [-426, 27.4], 5, [0.95, 5.1]), bays([-434.4, 41.2], [-426.6, 39.8], 3, [0.95, 5.3]),
  // South lot
  bays([-423.76, 114], [-420.56, 183.4], 25, [5.5, -0.3]), bays([-406.4, 119.4], [-405, 156.2], 13, [5.5, -0.3], { hatched: [0] }), bays([-405, 160.4], [-404, 182.6], 8, [5.5, -0.3]), bays([-388.8, 132.5], [-387.7, 154.8], 8, [-5.5, 0.3]), bays([-388.8, 132.5], [-387.7, 154.8], 8, [5.5, -0.3]),
  bays([-387.6, 160.6], [-386.7, 182.6], 8, [5.5, -0.3]), bays([-373.4, 138.6], [-372.9, 149.4], 4, [-5.5, 0.3], { reserved: [1, 2, 3] }), bays([-373, 164.8], [-372.52, 175.68], 4, [-5, 0.3]), bays([-360.72, 150.2], [-367.42, 160.1], 4, [-4.5, -3.05]),
  // The strip before Health Services, the one on the north side of the lane, and the lot south of Conrad Grebel in double rows
  bays([-207.3, -1.02], [-153.9, 13], 20, [-1.25, 4.9]), bays([-391.2, -18.4], [-336.6, -15.1], 20, [-0.32, 5.3]),
  bays(south(0.15, 8), south(0.15, 67.8), 23, SOUTH_BAY), ...[[16.9, 14, 60.8, 18], [33.8, 14, 60.8, 18]].flatMap(([a, from, to, n]) => [bays(south(a, from), south(a, to), n, [-SOUTH_BAY[0], -SOUTH_BAY[1]]), bays(south(a, from), south(a, to), n, SOUTH_BAY)]),
  bays(south(51.2, 17), south(51.2, 53.4), 14, [-SOUTH_BAY[0], -SOUTH_BAY[1]], { reserved: [0, 1] }),
];

// ---- World ----
export function withA17Access(world: WorldData): WorldData {
  if (!world.buildings.some(b => b.id === "w43250610")) return world; // Partial worlds in the tests
  const ends = (p: Path): [Vec2, Vec2] => [toSite(...p.points[0]), toSite(...p.points[p.points.length - 1])];
  const same = ([a, b]: [Vec2, Vec2], c: Vec2, d: Vec2) => near(a, c) && near(b, d) || near(a, d) && near(b, c);
  const paths = world.paths.flatMap((p): Path[] => {
    const e = ends(p);
    // The gravel loop by the creek turns towards the plank walk before it meets it, and both are equally wide there
    if (p.surface === "dirt" && near(e[1], [-219.57, 517.49])) return [{ ...p, width: 2.2, points: [...p.points.slice(0, -1), ...S([[-219.75, 520.4]])] }];
    if (p.surface === "gravel" && near(e[0], [-219.57, 517.49])) return [{ ...p, width: 2.2, points: S([[-219.75, 520.4], [-219.9, 518.6], [-220.7, 516.9], [-222.2, 515.2], [-224.06, 513.66], ...p.points.slice(2).map(q => toSite(...q))]) }];
    // The path along Westmount Road is asphalt up to its crossing
    if (p.kind === "sidewalk" && near(e[0], [-338.33, 472.99], 3) && near(e[1], [-335.54, 471.36], 1.5)) return [{ ...p, kind: "footway", surface: "asphalt" }];
    // The pale walk past St. Jerome's bends into the line of the trail before the two meet
    if (near(e[1], [-256.72, 183.16]) && near(e[0], [-293.27, 171.57])) return [{ ...p, width: 2.7, points: [...S([[-291.9, 171.79]]), ...p.points.slice(1, -1), ...S([[-260.1, 182.24], [-258.48, 182.81], [-257.02, 183.61], [-255.71, 184.65], [-254.55, 185.92], [-253.87, 186.78]])] }];
    if (near(e[1], [-256.72, 183.16]) && p.surface === "asphalt") return [{ ...p, points: [...p.points.slice(0, -1), ...S([[-253.87, 186.78]])] }];
    if (!inPlot(...e[0]) && !inPlot(...e[1])) return [p];
    if (near(e[1], [-153.1, 10.3]) && p.kind === "cycleway") return [{ ...p, points: [...p.points.slice(0, -1), ...S([[-165.5, 8.2], [-160.4, 9.2]]), p.points[p.points.length - 1]] }]; // clear of the corner of Health Services
    if (REPLACED.some(([c, d]) => same(e, c, d))) return [];
    const width = WIDTHS.find(([c, d]) => same(e, c, d))?.[2]; return [width ? { ...p, width, points: soft(p.points) } : p];
  });
  const nodes = paths.flatMap(p => p.points), snap = (q: Vec2): Vec2 => { const s = site(...q); return nodes.find(n => Math.hypot(n[0] - s[0], n[1] - s[1]) < 0.2) ?? s; };
  for (const [kind, points, { name, ...rest } = {}] of ROUTES) paths.push({ kind, name: name ?? null, points: points.map(snap), ...rest } as Path);
  const parking = (world.parking ?? []).map((l): ParkingLot => A17_LOTS[l.id] ? { ...l, footprint: A17_LOTS[l.id], holes: HOLES[l.id], surveyed: true } : l);
  return { ...world, buildings: a17Buildings(world), paths, parking };
}
export const A17_REPLACED = REPLACED;
