import type { Vec2 } from "@wc/shared";
import { ccw } from "./a11Plans";

// Outlines of the buildings in and beside the south of Waterloo Park (A12), in
// local metres [east, north]. Positions follow the Hanzpo map, checked against
// OpenStreetMap and Street View.

/** The recreation complex, with u along the pool front and v from the pool towards the arena's loading dock. */
export const complex = (u: number, v: number): Vec2 => [781.71 + 0.85848 * u + 0.50942 * v, -669.44 + 0.50765 * u - 0.8555 * v];
/** Direction of the complex's u axis, as a bearing from east. */
export const COMPLEX_YAW = Math.atan2(0.50765, 0.85848);

/** Finished floor at the doors of the complex and the pavilion. */
export const COMPLEX_FLOOR = -5.8, PAVILION_FLOOR = COMPLEX_FLOOR;
/** Stairs up to the main doors and to the two corner exits behind the arena: [u, v] of the top edge, heading down in [u, v], width, landing and rise. */
export const COMPLEX_STAIRS: { at: Vec2; dir: Vec2; width: number; landing: number; rise: number }[] = [
  { at: [78.1, 41.2], dir: [1, 0], width: 17.9, landing: 6.4, rise: 0.3 },
  { at: [61.78, 140.4], dir: [0.737, 0.676], width: 8.8, landing: 1.35, rise: 1.62 }, { at: [4.57, 140.42], dir: [-0.76, 0.65], width: 8.4, landing: 1.35, rise: 1.62 },
];

/** The curved glass front of the main entrance, from the pool side to the civic wing. */
export const LOBBY_CURVE: Vec2[] = [[70.92, 31.8], [72.02, 31.8], [73.1, 34.6], [73.75, 37.5], [74.12, 40.15], [74.29, 42.3], [74.32, 45.95], [74.1, 48.12], [75.95, 52.68], [78.41, 57.22], [82, 61.15], [86.52, 64.34], [86.52, 67.09]];
export const COMPLEX_UV: Vec2[] = [
  [6.7, 0], [31.9, 0], [31.9, -7.73], [40.48, -7.73], [40.48, 0], [49.16, 0], [49.16, -7.73], [57.84, -7.73], [57.84, 2.42], [70.92, 2.42], ...LOBBY_CURVE,
  [95.65, 67.09], [95.65, 107.68], [64.24, 107.68], [64.24, 121.1], [68.21, 121.1], [68.21, 135.72], [64.24, 135.72], [57.32, 143.27], [56.77, 143.27], [56.77, 147.16], [47, 147.16], [47, 143.27],
  [19.28, 143.27], [19.28, 147.16], [9.51, 147.16], [9.51, 143.27], [8.74, 143.27], [2.36, 135.72], [-1.98, 135.72], [-1.98, 121.1], [2.36, 121.1], [2.36, 59.6], [1.11, 59.6], [1.11, 39.78], [-2.87, 39.78], [-2.87, 23.9], [-5.3, 21], [-6.22, 15.91], [-5.3, 13], [-2.87, 10.4], [-2.87, 2.6], [6.7, 2.6],
];
export const COMPLEX: Vec2[] = ccw(COMPLEX_UV.map(([u, v]) => complex(u, v)));
export const PAVILION_UV: Vec2[] = [[-59.28, 23.65], [-23.52, 23.65], [-23.52, 58.38], [-36.18, 58.38], [-36.18, 59.63], [-42.1, 59.63], [-42.1, 56.26], [-59.28, 56.26], [-59.28, 46.85], [-63.56, 46.85], [-63.56, 42.6], [-59.28, 42.6]];
export const PAVILION: Vec2[] = ccw(PAVILION_UV.map(([u, v]) => complex(u, v)));
const box = (l: number, t: number, r: number, b: number): Vec2[] => ccw([complex(l, t), complex(r, t), complex(r, b), complex(l, b)]);
export const SKYBRIDGE: Vec2[] = box(-23.52, 47.2, 1.11, 51.24), PAVILION_CANOPY: Vec2[] = box(-54.51, 56.26, -42.6, 63.2);

/** The residence on Bauer: one outline for a brown brick wing on the west, a red one on the east and a low centre between them. */
const RESIDENCE: Vec2[] = [
  [634.4, -737], [638.8, -734.3], [637.1, -731.6], [637.6, -731.3], [629.5, -717.1], [628.8, -717.5], [626.3, -713.6], [623.5, -715.3], [612.2, -697.5], [608.8, -699.7], [604.5, -688.3], [546.2, -710], [553.6, -729.7], [596.6, -713.7], [604.9, -726.6], [602, -728.4], [603.9, -731.5], [601.4, -732.9], [609.5, -747.1], [611.9, -745.7],
  [613.9, -749.1], [616.1, -747.8], [623.3, -760], [623.4, -760], [624.2, -761.4], [609.3, -774.8], [607.2, -772.2], [604.6, -774.5], [602.5, -774.3], [600.4, -776.1], [600.2, -778.3], [597.9, -780.1], [599.9, -782.6], [591, -790], [604.8, -805.8], [641.1, -774.5], [641.8, -775.2], [652.2, -765.3], [648.3, -761.3], [648.3, -761.2],
  [651.8, -759.3], [652.6, -758.9], [662.3, -775.2], [674, -768.4], [675.8, -771.6], [680.5, -768.9], [683.4, -769.9], [686.9, -767.8], [687.4, -765], [693.8, -761.2], [689.8, -754.4], [685.9, -753.5], [684.8, -751.7], [683.9, -750.1], [684.8, -746.2], [680.1, -737.9], [688.4, -733.7], [690.5, -733.7], [698.3, -746.8], [696.8, -747.8],
  [700.8, -754.5], [698.8, -755.6], [701.7, -760.8], [705.2, -766.8], [710.7, -763.6], [711.7, -765.2], [718.1, -761.4], [717.2, -760], [723.5, -756.4], [717.1, -745.2], [716.8, -745.5], [712.7, -738.6], [711, -739.6], [698.5, -717.2], [698.6, -717.1], [686.2, -695], [678.1, -681.6], [661.7, -691.5], [669.8, -704.8], [671.8, -703.6],
  [679.2, -716.9], [671.5, -721.1], [668.7, -716.3], [646.8, -729.4], [644.3, -728.6], [642.2, -729.9], [640.6, -736.3], [638.8, -737.5], [635.7, -739.1],
];
const part = (...spans: [number, number][]): Vec2[] => spans.flatMap(([a, b]) => RESIDENCE.slice(a, b + 1));
export const RESIDENCE_WEST = part([87, 88], [0, 22], [24, 38]), RESIDENCE_CENTRE = part([38, 38], [40, 55], [81, 87]), RESIDENCE_EAST = part([55, 72], [75, 81]);

/** Two rows of homes: front line [from, to] in E,N seen from the drive with the depth behind it. */
export interface HomeRow { a: Vec2; b: Vec2; depth: number }
export const HOMES_WEST: HomeRow = { a: [510.7, -784.8], b: [546.8, -752.6], depth: 9.4 }, HOMES_SOUTH: HomeRow[] = [
  { a: [571.6, -801.7], b: [553.2, -773.5], depth: 10.2 }, { a: [596.1, -829.2], b: [572.8, -802.8], depth: 10.36 },
];
export const homeRing = ({ a, b, depth }: HomeRow): Vec2[] => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), n: Vec2 = [-(b[1] - a[1]) / len * depth, (b[0] - a[0]) / len * depth];
  return ccw([a, b, [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]);
};

export const SERVICE_CENTRE: Vec2[] = [[635.9, -546.8], [637.7, -556.9], [672.9, -550.6], [671, -540.5]];
/** The servery: a front and a rear block turned against each other, and the deck around them. */
export const SERVERY_REAR: Vec2[] = [[556.7, -559.5], [562.3, -563.7], [569.5, -554.2], [564, -550]], SERVERY_FRONT: Vec2[] = [[558.8, -549.7], [565.5, -554.7], [569.9, -549], [563.1, -543.9]];
export const SERVERY_DECK: Vec2[] = [[562.8, -542.9], [556.9, -551.5], [559.3, -553.1], [554.7, -559.8], [553.9, -561], [564.1, -567.9], [571.2, -557.5], [568.9, -556], [573.1, -549.8]];
export const PICNIC: Vec2[] = [[517, -587.9], [521.2, -595.1], [531.9, -589.1], [527.7, -581.8]];
// Column centres from the Hilltop plan. Each corner belongs to the following edge.
export const PICNIC_POSTS = PICNIC.map(([x, z], i) => {
  const [u, v] = PICNIC[(i + 1) % PICNIC.length], count = i % 2 ? 4 : 3;
  return Array.from({ length: count }, (_, j): Vec2 => [x + (u - x) * j / count, z + (v - z) * j / count]);
});
export const SERVERY_POSTS: Vec2[] = [
  [554.6, -559.6], [557.3, -561.65], [559.5, -563.3], [561.65, -564.9], [563.1, -566],
  [556.7, -556.85], [558.65, -554.15], [560.65, -551.55],
  // Shift the third post 0.95 m along the beam to clear the side door.
  [556.65, -550.8], [558.65, -548.3], [561.42, -544.49], [563, -542.55],
];
export const WASHROOM: Vec2[] = [[744.7, -531.6], [749.3, -535.1], [752.6, -530.8], [748.1, -527.3]];
/** Posts of the two shelters by the splash pad, and the corners of the sail over it with their heights. */
export const SHADE_POSTS: Vec2[][] = [[[753.2, -526.7], [758.5, -523.6], [763.8, -520.6], [755.1, -530], [760.4, -526.9], [765.7, -523.8]], [[780, -507], [782.9, -512], [785.9, -517.1], [782.8, -505.2], [785.8, -510.3], [788.7, -515.5]]];
export const SAIL: [Vec2, number][] = [[[763.1, -532], 4.1], [[766.4, -534.5], 3.2], [[769.8, -531], 4.2], [[765.3, -528.6], 3]];
export const SHADES: Vec2[][] = [[[751.6, -526.1], [754.2, -530.6], [766.7, -523.5], [764.1, -519]], [[785.4, -517.1], [790, -514.2], [782.4, -502.2], [777.8, -505.1]]];

/** The map's id of every building here with its outline and height. */
export const A12_PLANS: Record<string, { ring: Vec2[]; height: number }> = {
  w109829663: { ring: COMPLEX, height: 14 }, w1158581704: { ring: PAVILION, height: 11.4 }, w1158581702: { ring: SKYBRIDGE, height: 8.7 }, w1158581703: { ring: PAVILION_CANOPY, height: 5 },
  w156065044: { ring: RESIDENCE_WEST, height: 16.3 }, "a12-residence-centre": { ring: RESIDENCE_CENTRE, height: 5.9 }, "a12-residence-east": { ring: RESIDENCE_EAST, height: 15.2 },
  w156065009: { ring: homeRing(HOMES_WEST), height: 5.4 }, w156065036: { ring: homeRing(HOMES_SOUTH[1]), height: 5.4 }, "a12-homes-south": { ring: homeRing(HOMES_SOUTH[0]), height: 5.4 },
  w143668912: { ring: SERVICE_CENTRE, height: 7.7 }, w143668911: { ring: SERVERY_REAR, height: 5.9 }, "a12-servery-front": { ring: SERVERY_FRONT, height: 4.5 }, w143668910: { ring: PICNIC, height: 5.2 },
  w981464939: { ring: WASHROOM, height: 4.2 }, w1244773179: { ring: SHADES[0], height: 3.6 }, w1319581992: { ring: SHADES[1], height: 3.6 },
};
export const A12_BUILDINGS = new Set(Object.keys(A12_PLANS));
/** Roofs that people walk under. Their posts are obstacles instead. */
export const A12_OPEN = new Set(["w1158581703", "w143668910", "w1244773179", "w1319581992"]);
