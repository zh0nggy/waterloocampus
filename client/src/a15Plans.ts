import type { Building, Vec2, WorldData } from "@wc/shared";
import { plotPoint } from "./a04Site";
import { A14_DATUM, arc, box, boxRing, planned, solid, type Box, type Plan } from "./a14Plans";

// The student, mathematics and science buildings inside Ring Road (A15), in
// plot metres [x, z] along the campus grid. Heights are above the datum that
// this quarter shares with the Engineering quad.

export type { Box };
export const A15_DATUM = A14_DATUM;
/** The Physical Activities Complex and the Student Life Centre are turned by this angle, and the north wing of Needles Hall by the next. */
export const HALL_TURN = -43.2 * Math.PI / 180, WING_TURN = -35 * Math.PI / 180;
export const HALL_PLOT = { x: 0, z: 0, angle: HALL_TURN }, WING_PLOT = { x: 0, z: 0, angle: WING_TURN };
export const hall = (u: number, v: number): Vec2 => plotPoint(HALL_PLOT, u, v), wing = (u: number, v: number): Vec2 => plotPoint(WING_PLOT, u, v);
const turned = ([a, b, c, d]: Box, to: number, from?: number) => solid(boxRing([a, b, c, d]).map(p => hall(...p)), to, from);
const flat = (b: Box, to: number, from?: number) => box(...b, to, from);

// ---- Physical Activities Complex, in its own turned frame ----
export const PAC = {
  hall: [-232, -106.9, -186.6, -59.9] as Box, west: [-244.1, -101.7, -232, -64.8] as Box, east: [-186.6, -101.7, -175, -64.8] as Box, south: [-227.8, -59.9, -190.7, -43.9] as Box, north: [-227.8, -119.4, -190.7, -106.9] as Box,
  bay: [-247.3, -91.3, -244.1, -75.1] as Box, corners: [[-245.9, -64.8, -227.8, -47.2], [-245.9, -119.4, -227.8, -101.7], [-190.7, -119.4, -173.8, -101.7], [-190.7, -64.8, -173.4, -47.2]] as Box[],
  /** Raised roofs at the feet of the four towers. */ steps: [[-240.1, -64.8, -227.8, -52.6], [-240.1, -112.9, -227.8, -101.7], [-190.7, -112.9, -178.6, -101.7], [-190.7, -64.8, -178.6, -52.6]] as Box[],
  towers: [[-234.3, -107.6, -230, -103.4], [-188.6, -107.6, -184.4, -103.4], [-234.3, -62, -230, -57.9], [-188.6, -62, -184.4, -57.9]] as Box[],
  cardio: [-175, -103.8, -163, -62.4] as Box, planter: [-163, -93, -158.2, -73.8] as Box, /** Low block north of it, and the ledge over the lower windows. */ store: [-163, -101, -158.2, -93] as Box, sill: [-163, -73.8, -162.4, -62.4] as Box, lantern: [-184.6, -107.7, -163.9, -101] as Box, gym: [-225.5, -159.1, -193.6, -122.9] as Box, neck: [-230.6, -122.9, -187.9, -119.4] as Box, /** Low porches of the pool and of the fitness wing, on either side of the court between them. */ porches: [[-193.6, -132.9, -191.1, -122.9], [-184.1, -136.2, -182.4, -127.7]] as Box[], porch: [3.4, 4.5],
  roof: 14.35, eave: 11.8, low: 4.35, step: 5.5, tower: 16.7, gymRoof: 5.45,
};
export const PAC_LINK: Box = [-173.4, -62.4, -143.5, -59.8];
/** Square posts in pairs under the bridge. */
export const LINK_POSTS: Box[] = [-163.4, -161.5, -154.1, -152.1, -145.2].flatMap(u => [-62.25, -59.65].map((v): Box => [u - 0.23, v - 0.23, u + 0.23, v + 0.23]));

// ---- Student Life Centre, in the same frame ----
const terrace = arc(-27, -127, 16.6, 90, 236, 18), balcony = arc(-27, -127, 21.4, 92, 242, 18);
export const SLC = {
  /** One storey along the south-west side, with glazed bays. */
  ground: [[-151.3, -36.7], [-151.3, -20.2], [-149.7, -20.2], [-149.7, -17.7], [-151.3, -17.7], [-151.3, -8.3], [-144.5, -8.3], [-144.5, 2.6], [-135.2, 2.6], [-135.2, 0], [-128.3, 0], [-128.3, -1.7], [-120.4, -1.7], [-120.4, 0], [-113.3, 0], [-113.3, -1.7], [-109.1, -1.7], [-109.1, 1.6], [-88.8, 1.6], [-88.8, -8], [-89.5, -8], [-89.5, -34.8], [-94.5, -34.8], [-94.5, -38.6], [-90.4, -38.6], [-90.4, -50.7], [-89.6, -51], [-89.5, -53.1], [-88.1, -54.4], [-92.9, -59.1], [-119, -59.2], [-141, -52.7], [-146.3, -52.7], [-146.3, -36.7]] as Vec2[],
  /** Its west door stands back in a recess, behind a flat canopy on two posts. */
  niche: [-151.3, -26.35, -147.9, -23.1] as Box, awning: [-153.1, -26.85, -151.2, -22.6] as Box, posts: [[-152.68, -26.74], [-152.66, -22.64]] as Vec2[],
  /** The next storey over its south corner. */
  upper: [[-110, -38], [-110, -16.4], [-108.8, -16.4], [-108.8, -8.8], [-94.7, -8.8], [-94.7, -15.7], [-88.2, -15.7], [-88.2, -18.9], [-94.7, -18.9], [-97, -21], [-97, -34.6], [-94.7, -35], [-94.7, -39.8], [-99.1, -39.8], [-99.1, -50.9], [-108.6, -50.9], [-108.6, -38]] as Vec2[],
  tower: [-156.5, -52.6, -146.3, -36.7] as Box, great: [-135.4, -42.4, -113.4, -20.5] as Box, brow: [-135.7, -42.7, -113.2, -20.1] as Box, lifts: [[-110.1, -38.3, -104.2, -34.6], [-110.3, -21, -104.2, -17.2]] as Box[],
  /** The top floor bends round a green roof. */
  top: [[-147.4, -58.9], [-147.4, -52.7], [-140.6, -52.7], [-140.2, -45], [-134.7, -45], [-134.5, -42.4], [-114.2, -42.4], [-114.1, -44.1], [-108.7, -44.1], [-108.7, -52.7], [-119.3, -52.7], [-119.3, -57], [-123.7, -60.8], [-127, -66.6], [-128.4, -72.8], [-127.8, -79.1], [-125.2, -85.4], [-121.3, -89.8], [-128.9, -97.8], [-138.5, -89.1], [-141.5, -77.6], [-146.7, -76.4], [-145.4, -62.4], [-143.5, -62.4], [-143.5, -58.9]] as Vec2[],
  /** The entrance under the bridge, at the back of the notch between the brick and the buff wall. */
  lobby: [[-147.4, -58.9], [-147.4, -52.7], [-140.6, -52.7], [-143.5, -62.4], [-144.65, -62.4], [-144.65, -58.9]] as Vec2[],
  /** Its lower storey ends at the ring of the terrace. */
  ring: [...balcony, [-27, -148.5], [-27, -143.6], ...[...terrace].reverse()] as Vec2[],
  /** Rooms under both, down to the ground. */
  rear: [...terrace, [-27, -143.6], [-26.8, -159.7], [-40, -159.7], [-50, -153.4], [-54.6, -156.1], [-63.3, -145], [-62.2, -143.5], [-66.8, -134.9], [-51.2, -119.4], [-43, -112.5], [-32.5, -102.8], [-27.2, -106.4]] as Vec2[],
  terrace: [[-17, -106.4], [-27, -106.4], ...terrace, [-27, -143.6], [-17, -143.6]] as Vec2[],
  /** Study rooms over the ground floor, with a point towards the patio. */ wall: [[-32.5, -102.8], [-27.2, -106.4], ...terrace.filter(([, z]) => z > -113.6), [-43, -112.5]] as Vec2[], hall: [[-19.7, -106.4], [-27, -106.4], ...terrace, [-27, -143.6], [-19.7, -143.6]] as Vec2[], green: 4.38, first: 4.4, second: 5.75, third: 8.35, high: 12.43,
};
/** The addition between both buildings runs along the plaza on the campus grid. */
export const ADDITION = {
  bar: [[-26.8, -141.6], [-17.7, -141.6], [-18, -177], [-21.3, -210.2], [-53.2, -210.2], [-47.3, -204], [-55.6, -194.6], [-41.4, -181], [-40.2, -159.7], [-26.8, -159.7]] as Vec2[], north: [[-21.7, -210.2], [-22.4, -236.6], [-27.5, -236.6], [-53.4, -210.2]] as Vec2[],
  loft: [[-48.2, -202], [-55.5, -194.5], [-41, -181], [-40, -159.8], [-26.2, -161], [-26.2, -182]] as Vec2[], lights: [[-35.1, -172.5, -31.6, -169.6], [-35.1, -167.2, -31.6, -164.2]] as Box[], roof: 12.62, northRoof: 13.95, loftRoof: 16.65,
};
/** Glazed bridge from the terrace to the third floor of Mathematics & Computer. It climbs towards its east end. */
export const SLC_BRIDGE = { a: [-17.6, -147] as Vec2, b: [38.8, -147] as Vec2, half: 2.2, foot: [4.55, 6.4] as Vec2, top: [8.55, 10.4] as Vec2, end: [33.8, -149.2, 38.8, -140.5] as Box, /** Pairs of posts. */ posts: [-9.2, 1.9, 13, 24.1].flatMap(x => [-148.3, -145.65].map((z): Vec2 => [x, z])) };
export const SAIL: Box = [-12.8, -133.2, -3.2, -112.8];

// ---- Mathematics & Computer ----
export const MC = {
  upper: [[33, -146.8], [87.2, -146.8], [87.2, -129.2], [90.8, -129.2], [90.8, -85.6], [85.5, -85.6], [85.5, -58.8], [35.6, -58.8], [35.6, -86.2], [30, -86.2], [30, -129.6], [33, -129.6]] as Vec2[],
  foot: [[34, -142.9], [86.9, -142.9], [86.9, -73.8], [84.4, -73.8], [84.4, -58.6], [65.45, -58.6], [65.45, -60.3], [61.45, -60.3], [61.45, -58.6], [46.7, -58.6], [46.7, -65], [42.8, -65], [42.8, -74.6], [37.2, -74.6], [37.2, -86.2], [34, -86.2]] as Vec2[],
  /** Way in from the south, set back under the gallery, and the piers before the upper west doors. */
  niche: [61.45, -60.3, 65.45, -58.6] as Box, piers: [[41, -71.5, 42.3, -70.8], [41, -65.6, 42.3, -65]] as Box[],
  /** The second storey stands out over the ground floor, back from the columns. */
  middle: [[33.2, -145.1], [87, -145.1], [89, -129.2], [89, -85.6], [85.4, -73.8], [85.4, -58.9], [37.2, -58.9], [37.2, -75.2], [31.4, -86.2], [31.4, -129.6]] as Vec2[],
  towers: [[25, -86.5, 32, -79.7], [23.2, -79.5, 35.2, -75.2], [30.2, -140.2, 34.8, -130], [86.5, -140.1, 90.8, -129.2], [90, -140.2, 97.8, -135.7], [90.8, -135.7, 96.8, -129.2], [85.5, -85.4, 90.6, -79.3], [83.2, -79.4, 90.2, -73.9]] as Box[], tops: [27.2, 22.65, 26.2, 26.8, 24.2, 26.8, 26.75, 24.2],
  pier: [29.2, -79.5, 35.2, -75.2] as Box, pierTop: 25.85, plant: [[35.4, -132, 48.4, -119.4], [35.4, -94, 48.4, -81.3], [71.7, -132.2, 84.8, -119.6], [71.8, -94.2, 84.9, -81.6]] as Box[], /** Open court in the middle of the upper floors, inside a kerb on the roof. */ court: [52, -102.2, 68, -86.4] as Box, kerb: [51, -103.2, 69, -85.4] as Box, lights: [[54.4, -131.2, 65.8, -120], [42.6, -71.5, 78.6, -68.2]] as Box[],
  /** Deep concrete fins from the wall out to the edge of the storeys above: their places along the west, east and north sides. */
  fins: { west: [-127.4, -120.9, -114.5, -108, -101.6, -95.1, -88.7], east: [-126.4, -120, -113.6, -107.2, -100.8, -94.5, -88.1], north: [40.3, 47.1, 53.6, 60, 66.4, 72.9, 79.4] },
  shelf: [39.2, -58.8, 81.8, -56.8] as Box, booth: [54.2, -153, 65.8, -147] as Box, /** Head of the outside stair at the north-west corner. */ porch: [38.9, -146.6, 41.6, -142.8] as Box, soffit: 8.1, belt: 12.1, roof: 21.56, rim: 22.4,
};
/** Outline of every fin of Mathematics & Computer. */
export const MC_FINS: Box[] = [...MC.fins.west.map((z): Box => [30, z - 0.33, 34, z + 0.33]), ...MC.fins.east.map((z): Box => [86.9, z - 0.33, 90.8, z + 0.33]), ...MC.fins.north.map((x): Box => [x - 0.33, -146.8, x + 0.33, -142.9])];
export const MC_BRIDGE = { a: [34.4, -75.2] as Vec2, b: [34.4, -53.4] as Vec2, half: 1.4, foot: [5.25, 4] as Vec2, top: [9.4, 7.95] as Vec2 };

// ---- Quantum-Nano Centre ----
export const QNC = {
  bar: [[-39.8, -54.2], [-16.8, -54.2], [-16.8, -58.6], [25.2, -58.6], [25.2, -54.2], [37.6, -54.2], [37.6, -37], [-39.8, -37]] as Vec2[], foot: [[-39.4, -54.2], [23.6, -54.2], [23.6, -43.5], [33.2, -43.5], [33.2, -36.5], [-39.4, -36.5]] as Vec2[], bay: [-22, -58.4, 23.6, -54.2] as Box,
  cube: [-4.9, -29.2, 40.6, 0.7] as Box, base: [-26.9, -29.4, -4.8, 2] as Box, stem: [-4.9, -29.4, 41, 2] as Box, south: [-11.2, 1.5, 41, 8.2] as Box, porch: [-7.8, 8.2, 0, 12] as Box, west: [-54, -54.4, -39.6, -36.9] as Box, atrium: [-26.8, -37, 17.2, -29.2] as Box, east: [17.2, -37.2, 41.2, -29] as Box, wing: [33.2, -43.8, 43.8, -29] as Box,
  /** Free-standing columns before the north entrance. */ columns: [[-36.8, -57.9], [-29.8, -57.9], [-22.3, -57.9]] as Vec2[],
  canopy: [23.5, -58.4, 33.3, -54] as Box, screen: [1.5, -22.8, 34.2, -6] as Box, vents: [2.5, 10.5, 18.5, 26.5], barRoof: 23.62, /** Rooms over the north porch, the vestibule beside it and the glazed ground floor behind. */ over: [23.6, -53.2, 37.4, -43.5] as Box, vestibule: [33.4, -43.3, 37.5, -35.3] as Box, glazed: [33.4, -35.3, 41, -29] as Box, cubeFoot: 9.8, cubeRoof: 31.9, green: 8.06, lobby: 9.15, wingRoof: 8, westRoof: 4.95, lift: 4,
};

// ---- Biology ----
export const B2 = { bar: [-26.2, 14.5, 36.5, 40] as Box, east: [36.5, 17.5, 47, 40] as Box, porch: [36.5, 8.2, 39.8, 17.5] as Box, canopy: [-28.5, 25.5, -26.2, 40] as Box, plant: [-22, 24.2, 36.4, 31.5] as Box, roof: 11.9 };
export const B1 = {
  bar: [47, 9.8, 72.8, 84.2] as Box, low: [53.2, 84.2, 66.5, 96] as Box, house: [46.9, 96, 72.8, 109.6] as Box, plant: [54.2, 42.2, 65.2, 82] as Box, /** Pale joint with Biology 2 at the end of the passage. */ bridge: [39.8, 17.5, 47, 40] as Box,
  /** Points of the greenhouse, one under each of its four ridges. */ prow: [[46.9, 109.4], [50, 112.2], [53.3, 109.4], [56.5, 112.2], [59.8, 109.4], [63, 112.2], [66.2, 109.4], [69.3, 112.2], [72.8, 109.4]] as Vec2[], roof: 11.9, lowRoof: 8.3,
};

// ---- Science Teaching Complex ----
export const STC = {
  tower: [[-11.2, 46], [40.8, 46], [40.8, 85.4], [28.8, 85.4], [28.8, 84.2], [19.8, 84.2], [19.8, 70.5], [10.2, 70.5], [10.2, 65.2], [0.8, 65.2], [0.8, 59.2], [-18, 59.2], [-18, 51.2], [-11.2, 51.2]] as Vec2[],
  /** Bays that step back from the slanting front, a storey lower. */
  steps: [[-18, 59.2, -8.8, 61.4], [-8.8, 59.2, 0.8, 65], [0.8, 65.2, 10.2, 71.6], [10.2, 70.5, 19.8, 77.8]] as Box[],
  /** Two storeys along the slanting front, over a glazed ground floor. */
  front: [[-18, 51.2], [-18, 61.5], [-7.6, 67.4], [-4.6, 69.7], [19.6, 86.1], [33.8, 86.1], [33.8, 51.2]] as Vec2[], hall: [[-18, 51.2], [-18, 60.8], [-7.9, 66.6], [-4.8, 68.6], [10.6, 79.4], [23.4, 79.4], [23.4, 51.2]] as Vec2[],
  atrium: [-18.4, 40, 46.9, 46] as Box, court: [40.8, 46, 47, 84.3] as Box, towers: [[-20, 46, -11.2, 51.2], [33.8, 85.2, 40.8, 92.8]] as Box[], porch: [-26.5, 40, -18.4, 51] as Box, corner: [40.4, 84.2, 53.4, 93.8] as Box, garage: [23.2, 79.6, 33.9, 89.3] as Box, shed: [33.9, 92.8, 40.6, 95.8] as Box,
  roof: 23.25, step: 19.05, frontRoof: 9.65, soffit: 5.1, atriumRoof: 13.6, brick: 24.35, cornerRoof: 9.75, low: 5.35,
};
/** The bridge to Needles Hall slants away from the front. */
export const STC_BRIDGE = { a: [-5.9, 68.6] as Vec2, b: [-16.9, 82.6] as Vec2, half: 1.8, foot: 9.35, top: 13.6 };

// ---- Needles Hall ----
export const NH = {
  /** The north wing in its own frame. */ wing: [[11.1, 76.4], [44.8, 76.4], [44.8, 100.2], [35.9, 100.2], [35.9, 106.4], [31.4, 111.1], [15, 111.1], [15, 105.6], [11.1, 105.6]] as Vec2[], /** From the first floor up it reaches over the corner at the back. */ upper: [[11.1, 76.4], [44.8, 76.4], [44.8, 100.2], [35.9, 106.4], [31.4, 111.1], [15, 111.1], [15, 105.6], [11.1, 105.6]] as Vec2[], block: [11.1, 76.4, 32.3, 97.4] as Box, nose: [11.1, 97.4, 15, 105.6] as Box, lofts: [[15, 97.2, 31.3, 110.7], [32.2, 83.4, 44.4, 99.7]] as Box[],
  link: [-37.8, 107.4, -31.6, 123.6] as Box, lift: [-37.8, 115.2, -34.7, 122.2] as Box, porch: [[-49.15, 108], [-47.3, 102.6], [-38, 107], [-38, 112.4]] as Vec2[], /** Glass roof over the landing in front of the porch. */ canopy: [[-49.4, 102], [-47.25, 102.75], [-49.1, 107.95], [-51.1, 107.1]] as Vec2[],
  /** The south wing round its court: the second floor reaches over the two below. */ south: [[-37.8, 117.4], [-51.1, 117.4], [-51.1, 143.9], [-53.5, 146.3], [-53.5, 154.1], [-54.9, 154.1], [-54.9, 172.2], [-53.5, 172.2], [-53.5, 175.2], [-3.6, 175.2], [-3.6, 163.4], [-6.9, 160.4], [-6.9, 148.2], [-31.6, 123.6], [-31.6, 117.4]] as Vec2[], well: [[-34.6, 141.6], [-34.6, 157.2], [-19.2, 157.2]] as Vec2[],
  /** Fins between the bays of the south front. */ fins: Array.from({ length: 8 }, (_, i): Box => { const x = -53.35 + i * 6.21; return [x - 0.12, 175.1, x + 0.12, 176.3]; }),
  stair: [-6.9, 154.1, 0.6, 156.9] as Box, annex: [[-6.9, 156.9, -0.6, 163.4], [-0.6, 160.1, 1.6, 163.4]] as Box[], /** Concrete foot. The north part stands on posts over an open undercroft. */ foot: [[-41, 117.5], [-51.1, 117.5], [-51.1, 143.05], [-45, 143.05], [-45, 147.7], [-51.1, 147.7], [-51.1, 149.3], [-53.5, 151.7], [-53.5, 154.1], [-54.9, 154.1], [-54.9, 172.2], [-53.5, 172.2], [-53.5, 175.2], [-3.6, 175.2], [-3.6, 163.4], [-6.9, 160.4], [-6.9, 148.2], [-12.9, 142.2], [-12.9, 148], [-41, 148]] as Vec2[], /** Ground floor, with the entrance from Ring Road set into it. */ ground: [[-37.8, 118.8], [-50.1, 118.8], [-50.1, 143.05], [-45, 143.05], [-45, 147.7], [-50.1, 147.7], [-50.1, 148.1], [-53.5, 151.7], [-53.5, 154.1], [-54.9, 154.1], [-54.9, 172.2], [-53.5, 172.2], [-53.5, 175.2], [-3.6, 175.2], [-3.6, 163.4], [-6.9, 160.4], [-6.9, 148.2], [-31.6, 123.6], [-31.6, 118.8]] as Vec2[], middle: [[-37.8, 118.8], [-50.1, 118.8], [-50.1, 148.1], [-53.5, 151.7], [-53.5, 154.1], [-54.9, 154.1], [-54.9, 172.2], [-53.5, 172.2], [-53.5, 175.2], [-3.6, 175.2], [-3.6, 163.4], [-6.9, 160.4], [-6.9, 148.2], [-31.6, 123.6], [-31.6, 118.8]] as Vec2[], /** Walls and roof of the porch. */ cheeks: [[-53.5, 142, -50.1, 143.05], [-53.5, 147.75, -50.1, 148.1]] as Box[], hood: [-54.2, 141.8, -50.1, 148.3] as Box, /** Under the link: the shaft with the door, the end wall, the outer wall and the north wall of the undercroft. */ stands: [[-37.8, 106.4, -34.8, 123.6], [-34.8, 106.4, -31.6, 112], [-31.85, 112, -31.6, 123.1], [-41, 117.5, -37.8, 117.8]] as Box[], /** Posts of the undercroft, first those along its open side. */ posts: [[-31.4, 123.7], [-25.35, 129.8], [-19.2, 135.9], [-13.1, 142], [-31.65, 129.8], [-31.65, 135.9], [-31.65, 142], [-37.75, 129.8], [-37.75, 135.9], [-37.75, 142], [-25.55, 135.9], [-25.55, 142]] as Vec2[], /** Wall round the sunken court on the east side. */ patio: [[-7, 140], [1.7, 140], [1.7, 157]] as Vec2[], roof: 13.55, high: 17.1, loft: 20.15, tower: 16, floor: 1.68, first: 5.4,
};
const winged = (ring: Vec2[], to: number, from?: number) => solid(ring.map(p => wing(...p)), to, from);

// ---- Earth Sciences & Chemistry, Chemistry 2 ----
export const ESC = { bar: [95.3, -38.3, 123.1, 54.8] as Box, /** The ground floor is set back at the west doors. */ ground: [[95.3, -38.3], [123.1, -38.3], [123.1, 54.8], [95.3, 54.8], [95.3, -9.5], [96.6, -9.5], [96.6, -15.2], [95.3, -15.2]] as Vec2[], west: [72.2, 29.7, 95.3, 47] as Box, /** Solid foot of the west wing where it meets Biology 1. */ foot: [72.2, 29.7, 77.8, 47] as Box, bay: [123.1, -15.6, 125.9, -9.5] as Box, /** Posts under it. */ posts: [[125.55, -15.2], [125.55, -9.9], [124.1, -15], [124.1, -10.1]] as Vec2[], plant: [[105.2, -35.8, 113.2, 34.2], [97, 41.2, 113.2, 54]] as Box[], loft: [96.5, 34.2, 122.5, 41.2] as Box, stacks: [98.5, 34.8, 103, 40.5] as Box, roof: 9.2, soffit: 1.1 };
export const C2 = {
  main: [[103.5, -88.1], [148.2, -88.1], [148.2, -84.9], [156, -84.9], [156, -82], [160.6, -82], [160.6, -52], [120.2, -52], [120.2, -48.5], [99.4, -48.5], [99.4, -70.5], [103.5, -70.5]] as Vec2[], sill: [148.2, -87.9, 156, -84.9] as Box, west: [[97.1, -70.5], [97.1, -57.8], [95.3, -57.8], [95.3, -48.6], [99.4, -48.6], [99.4, -70.5]] as Vec2[], east: [160.6, -81.9, 163.2, -58.9] as Box, /** Porch cut into the south corner, with a pillar where the corner was. */ porch: [156.35, -59, 160.6, -52] as Box, porchTop: 0.28,
  towers: [[113.3, -88.4, 119.8, -82.5], [133.2, -88.4, 138.8, -79.5], [133, -55, 138.8, -52], [144.7, -54.8, 150.1, -51.9]] as Box[], loft: [119.8, -72.4, 154.2, -58.8] as Box, spur: [134, -76.4, 139.5, -72.4] as Box, silo: [136.2, -50.4, 1.1] as [number, number, number], dock: [129.8, -52, 134, -49.6] as Box, bridge: [106.8, -48.5, 110.4, -38] as Box, /** Canopy on joists and two posts under the bridge. */ awning: [105.1, -48.5, 112, -38.3] as Box, posts: [[107, -43.5], [110.05, -43.5]] as Vec2[], roof: 10.05, loftRoof: 15.6, tower: 14.2, low: 5.85, bridgeFoot: 1,
};

const lift = (line: { a: Vec2; b: Vec2; half: number }): Vec2[] => { const { a, b, half } = line, l = Math.hypot(b[0] - a[0], b[1] - a[1]), u: Vec2 = [-(b[1] - a[1]) / l * half, (b[0] - a[0]) / l * half]; return [[a[0] + u[0], a[1] + u[1]], [b[0] + u[0], b[1] + u[1]], [b[0] - u[0], b[1] - u[1]], [a[0] - u[0], a[1] - u[1]]]; };
export const bridgeRing = lift;
const at = (ring: Vec2[]): Vec2[] => ring.map(p => hall(...p));

/** The two roofs over the stones of the gathering place, by their inner and outer arcs. */
export const SHELTERS: { c: Vec2; from: number; to: number }[] = [{ c: [8, -206], from: 112, to: 248 }, { c: [8, -206], from: -72, to: 68 }];
export const SHELTER = { inner: 2.6, outer: 7.4, foot: 3.05, top: 4.6 };
const shelter = ({ c, from, to }: typeof SHELTERS[number]): Vec2[] => [...arc(...c, SHELTER.outer, from, to, 10), ...arc(...c, SHELTER.inner, to, from, 10)];
export const SHELTER_RINGS = SHELTERS.map(shelter);

/** The ground floor with the recess of its west door cut out. */
export const cutPorch = (ring: Vec2[]): Vec2[] => { const [x0, z0, x1, z1] = C2.porch; return ring.flatMap(([x, z]): Vec2[] => x === x1 && z === z1 ? [[x1, z0], [x0, z0], [x0, z1]] : [[x, z]]); };
export const cutNiche = (ring: Vec2[]): Vec2[] => { const [u0, v0, u1, v1] = SLC.niche; return [ring[0], [u0, v0], [u1, v0], [u1, v1], [u0, v1], ...ring.slice(1)]; };

export const A15_PLANS: Record<string, Plan> = {
  w43250596: { datum: A15_DATUM, ring: at([[-247.3, -119.4], [-230.6, -122.9], [-225.5, -122.9], [-225.5, -159.1], [-193.6, -159.1], [-193.6, -132.9], [-191.1, -132.9], [-191.1, -122.9], [-187.9, -122.9], [-187.9, -119.4], [-173.8, -119.4], [-173.8, -107.7], [-163, -103.8], [-158.2, -101], [-158.2, -73.8], [-163, -62.4], [-173.4, -62.4], [-173.4, -47.2], [-190.7, -43.9], [-227.8, -43.9], [-247.3, -47.2]]), volumes: [
    turned(PAC.hall, PAC.roof), turned(PAC.west, 10.8), turned(PAC.east, 10.8), turned(PAC.south, 7.6), turned(PAC.north, 7.6), turned(PAC.bay, 6.6), ...PAC.corners.map(c => turned(c, PAC.low)), ...PAC.steps.map(c => turned(c, PAC.step)), ...PAC.towers.map(c => turned(c, PAC.tower, 4)), turned(PAC.cardio, PAC.low), turned(PAC.planter, 0.8), turned(PAC.store, 1.55), turned(PAC.sill, 0.8), turned(PAC.lantern, 7, 4.2), turned(PAC.gym, PAC.gymRoof), turned(PAC.neck, PAC.gymRoof), ...PAC.porches.map((c, i) => turned(c, PAC.porch[i]))] },
  w1027588311: { datum: A15_DATUM, name: "Physical Activities–Student Life bridge", ring: at(boxRing(PAC_LINK)), volumes: [turned([-173.4, -62.4, -163.4, -59.8], 5.2), turned([-163.4, -62.4, -157, -59.8], 7, 1.8), turned([-157, -62.4, -143.5, -59.8], 7.4, 2.5)] },
  w43250627: { datum: A15_DATUM, ring: [...at([[-156.5, -52.6], [-156.5, -36.7], [-151.3, -36.7], [-151.3, -26.35], [-147.9, -26.35], [-147.9, -23.1], [-151.3, -23.1], [-151.3, -8.3], [-144.5, -8.3], [-144.5, 2.6], [-88.8, 1.6], [-88.2, -53.6]]), [-26.8, -99.2], [-17, -106.4], [-17.7, -141.6], [-18, -177], [-21.3, -210.2], [-22.4, -236.6], [-27.5, -236.6], [-53.4, -210.2], [-47.3, -204], [-55.6, -194.6], [-41.4, -181], [-40.2, -159.7], ...at([[-138.5, -89.1], [-146.7, -76.4], [-145.4, -62.4], [-144.65, -62.4], [-144.65, -58.9], [-147.4, -58.9], [-147.4, -52.6]])], volumes: [
    solid(at(SLC.lobby), SLC.first),
    solid(at(cutNiche(SLC.ground)), SLC.first), turned(SLC.niche, SLC.first, 2.65), turned(SLC.awning, 3.2, 2.95), solid(at(SLC.upper), SLC.second), turned(SLC.tower, SLC.third), turned(SLC.great, 9), ...SLC.lifts.map(b => turned(b, 7.35)), solid(at(SLC.top), SLC.high), solid(SLC.rear, SLC.third), solid(SLC.ring, SLC.third), solid(SLC.terrace, SLC.green, 4), solid(SLC.hall, 4), solid(SLC.wall, 8.6, 4), solid(ADDITION.bar, ADDITION.roof), solid(ADDITION.north, ADDITION.northRoof), solid(ADDITION.loft, ADDITION.loftRoof, 12), ...ADDITION.lights.map(b => flat(b, 17.8, 16)), solid(lift({ ...SLC_BRIDGE, b: [16, -147] }), SLC_BRIDGE.top[1], SLC_BRIDGE.foot[0]), solid(lift({ ...SLC_BRIDGE, a: [16, -147] }), SLC_BRIDGE.top[1], 5.6), flat(SLC_BRIDGE.end, SLC_BRIDGE.top[1], SLC_BRIDGE.foot[1])] },
  w43250630: { datum: A15_DATUM, ring: [[33, -146.8], [87.2, -146.8], [90, -140.2], [97.8, -140.2], [97.8, -135.7], [96.8, -129.2], [90.8, -129.2], [90.8, -85.4], [90.2, -73.9], [85.5, -73.9], [85.5, -58.8], [81.8, -56.8], [39.2, -56.8], [35.6, -58.8], [35.6, -75.2], [23.2, -75.2], [23.2, -79.5], [25, -86.5], [30, -86.5], [30, -140.2]], volumes: [
    solid(MC.foot, MC.belt), flat(MC.niche, MC.belt, 4.2), ...MC.piers.map(b => flat(b, MC.belt)), solid(MC.middle, MC.belt, MC.soffit), solid(MC.upper, MC.rim, MC.belt), ...MC.towers.map((b, i) => flat(b, MC.tops[i])), flat(MC.pier, MC.pierTop), ...MC.plant.map(b => flat(b, 26.4, 21)), ...MC.lights.map(b => flat(b, 22.4, 21)), flat(MC.shelf, MC.belt, 4.3), flat(MC.porch, 9.9)] },
  w182921021: { datum: A15_DATUM, name: "Mathematics & Computer generator", ring: boxRing(MC.booth), volumes: [flat(MC.booth, 4.37)] },
  w1027581483: { datum: A15_DATUM, name: "Mathematics–Quantum-Nano bridge", ring: lift(MC_BRIDGE), volumes: [solid(lift({ ...MC_BRIDGE, b: [34.4, -65] }), 9.3, 5), solid(lift({ ...MC_BRIDGE, a: [34.4, -65] }), 9.3, 4)] },
  w182091547: { datum: A15_DATUM, ring: [[-54, -54.4], [-22, -54.4], [-22, -58.4], [-16.8, -58.6], [25.2, -58.6], [33.3, -58.4], [37.6, -54.2], [37.6, -43.8], [43.8, -43.8], [43.8, -29], [41, -29], [41, 8.2], [0, 8.2], [0, 12], [-7.8, 12], [-7.8, 8.2], [-11.2, 8.2], [-11.2, 2], [-26.9, 2], [-26.9, -36.9], [-54, -36.9]], volumes: [
    solid(QNC.foot, 8), flat(QNC.bay, 8), solid(QNC.bar, QNC.barRoof, 8), flat(QNC.cube, QNC.cubeRoof, QNC.cubeFoot), flat(QNC.base, QNC.green), flat(QNC.stem, QNC.cubeFoot), flat(QNC.south, QNC.green), flat(QNC.porch, 4.2), flat(QNC.west, QNC.westRoof), flat(QNC.atrium, QNC.lobby), flat(QNC.east, QNC.lobby, 3.8), flat([17.2, -37.2, 33.6, -29], 3.8), flat(QNC.wing, QNC.wingRoof, 3.8), flat(QNC.canopy, QNC.lift, 3.6), flat(QNC.over, 8, 3.75), flat(QNC.vestibule, 3.8), flat(QNC.glazed, 3.8), flat(QNC.screen, 33.9, 31), ...QNC.vents.map(x => flat([x, -20.2, x + 6.8, -8.5], 35.5, 33))] },
  w43250628: { datum: A15_DATUM, ring: [[-26.2, 14.5], [36.5, 14.5], [36.5, 8.2], [39.8, 8.2], [39.8, 40], [-26.2, 40]], volumes: [flat(B2.bar, B2.roof), flat(B2.porch, 7.6, 3.6), flat([36.5, 17.5, 39.8, 40], B2.roof), flat(B2.plant, 13.15), flat(B2.canopy, 3.95, 3.4)] },
  w43250632: { datum: A15_DATUM, ring: [[39.8, 17.5], [47, 17.5], [47, 9.8], [72.8, 9.8], [72.8, 84.2], [66.5, 84.2], [66.5, 96], [72.8, 96], [72.8, 109.4], [69.3, 112.2], [50, 112.2], [46.9, 109.4], [46.9, 96], [53.2, 96], [53.2, 84.2], [47, 84.2], [47, 40], [39.8, 40]], volumes: [
    flat(B1.bar, B1.roof), flat(B1.bridge, B1.roof), flat(B1.low, B1.lowRoof), solid([[46.9, 96], ...B1.prow, [72.8, 96]], 8.2), flat([50, 96, 69.4, 103.1], 11.1, 8), flat(B1.plant, 13.75)] },
  w370204260: { datum: A15_DATUM, ring: [[-26.5, 40], [47, 40], [47, 84.2], [53.4, 84.2], [53.4, 93.8], [40.6, 95.8], [33.9, 95.8], [33.9, 89.3], [23.2, 89.3], [23.2, 86.1], [19.6, 86.1], [-4.6, 69.7], [-7.6, 67.4], [-18, 61.5], [-18.4, 51.2], [-26.5, 51]], volumes: [
    solid(STC.tower, STC.roof, STC.frontRoof), solid(STC.front, STC.frontRoof, STC.soffit), solid(STC.hall, STC.soffit), box(23.4, 46, 40.8, 85.4, STC.frontRoof), ...STC.steps.map(b => flat(b, STC.step, STC.frontRoof)), flat(STC.atrium, STC.atriumRoof), flat(STC.court, STC.atriumRoof), ...STC.towers.map(b => flat(b, STC.brick)), flat(STC.porch, 3.95, 3.5), flat(STC.corner, STC.cornerRoof), flat(STC.garage, STC.low), flat(STC.shed, STC.low), solid(lift(STC_BRIDGE), STC_BRIDGE.top, STC_BRIDGE.foot)] },
  w43250620: { datum: A15_DATUM, ring: [wing(11.1, 105.6), wing(11.1, 76.4), wing(44.8, 76.4), wing(44.8, 100.2), wing(35.9, 100.2), [-31.6, 108], [-31.6, 123.6], [-6.9, 148.2], [-6.9, 154.1], [0.6, 154.1], [1.6, 157], [1.6, 163.4], [-3.6, 163.4], [-3.6, 175.2], [-53.5, 175.2], [-54.9, 172.2], [-54.9, 154.1], [-53.5, 146.3], [-51.1, 143.9], [-51.1, 117.4], [-38, 117.4], [-38, 112.4], [-49.15, 108], [-47.3, 102.6]], volumes: [
    winged(NH.wing, NH.roof), winged(NH.upper, NH.roof, 5.2), solid(NH.canopy, 3.3, 3.1), winged(boxRing(NH.block), NH.high), winged(boxRing(NH.nose), NH.high), ...NH.lofts.map(b => winged(boxRing(b), NH.loft)), flat(NH.link, NH.roof, 1.4), flat(NH.lift, 15.8), solid(NH.porch, 5.85), solid(NH.foot, 1.4), solid(NH.ground, 5.2, 1.4), solid(NH.middle, 9.3, 5.2), solid(NH.south, NH.roof, 9.3), ...NH.cheeks.map(b => flat(b, 5.2)), flat(NH.hood, 5.4, 5.15), ...NH.stands.map(b => flat(b, 1.4)), ...NH.fins.map(b => flat(b, 9.1, 1)), flat(NH.stair, NH.tower), ...NH.annex.map(b => flat(b, NH.first))] },
  w43250629: { datum: A15_DATUM, ring: [[95.3, -38.3], [123.1, -38.3], [123.1, -15.6], [125.9, -15.6], [125.9, -9.5], [123.1, -9.5], [123.1, 54.8], [95.3, 54.8], [95.3, 47], [72.2, 47], [72.2, 29.7], [95.3, 29.7]], volumes: [solid(ESC.ground, ESC.soffit), solid(ESC.ground, ESC.roof, ESC.soffit), flat(ESC.west, ESC.roof, ESC.soffit), flat(ESC.foot, ESC.soffit), flat(ESC.bay, 9.4, 0.6), ...ESC.plant.map(b => flat(b, 10.87)), flat(ESC.loft, 10.95), flat(ESC.stacks, 13.86)] },
  w43250634: { datum: A15_DATUM, ring: [[103.5, -88.4], [148.2, -88.4], [156, -87.9], [156, -82], [163.2, -81.9], [163.2, -58.9], [160.6, -52], [150.1, -51.9], [138, -49.2], [129.8, -49.6], [120.2, -48.5], [110.4, -48.5], [110.4, -38], [106.8, -38], [106.8, -48.5], [95.3, -48.6], [95.3, -57.8], [97.1, -57.8], [97.1, -70.5], [103.5, -70.5]], volumes: [
    solid(C2.main, C2.roof, C2.porchTop), solid(cutPorch(C2.main), C2.porchTop), flat(C2.sill, 1.55), solid(C2.west, C2.low), flat(C2.east, 1.5), ...C2.towers.map(b => flat(b, C2.tower)), flat(C2.loft, C2.loftRoof), flat(C2.spur, C2.loftRoof), solid(arc(...C2.silo, 0, 330, 11), 10.4), flat(C2.dock, 1.6), flat(C2.bridge, 8.6, C2.bridgeFoot), flat(C2.awning, 0.85, 0.1)] },
  w1544852727: { datum: A15_DATUM, ring: SHELTER_RINGS[0], volumes: SHELTER_RINGS.map(ring => solid(ring, SHELTER.top, SHELTER.foot)) },
};
/** The mapped bridge between the Quantum-Nano Centre and Biology 2 does not exist. */
const MERGED = new Set(["w1027437247"]);
export const A15_BUILDINGS = new Set(Object.keys(A15_PLANS));
export const a15Buildings = (world: WorldData): Building[] => planned(world, A15_PLANS, MERGED);
