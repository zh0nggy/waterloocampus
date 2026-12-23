import type { Vec2 } from "@wc/shared";
import { type Plan, type Plot, plotPoint, type Volume } from "./a04Site";

// Buildings between Lester and Hemlock, Hickory and Seagram (A07). Outlines
// come from the map. Heights and setbacks follow the Hanzpo scene, or Street
// View where the scene only has a plain block. Everything is in site metres.

const plan = (x: number, z: number, angle: number, floor: number, ...volumes: Volume[]): Plan => ({ plot: { x, z, angle }, floor, mapped: true, volumes });
/** A building the map lacks, with its outline in its own frame. */
const added = (x: number, z: number, angle: number, floor: number, outline: Vec2[], ...volumes: Volume[]): Plan => {
  const plot: Plot = { x, z, angle };
  return { plot, floor, volumes, ring: outline.map(([u, v]) => plotPoint(plot, u, v)) };
};
const D = -1.5;

export const A07_BLOCKS: Record<string, Plan> = {
  // Lester
  w553423729: plan(840.37, -136.64, 0.0328, 11.3, [-20, -39, 20, -16.8, D, 12.5], [-20, -16.8, 3.8, 39, D, 12.5], [-17, -35, 20, -16.8, 12.5, 28], [-17, -16.8, 3.8, 39, 12.5, 28]),
  w556537849: plan(837.52, -54.25, 0.0257, 14.65, [-16.35, -10.85, 16.35, 10.85, D, 18.7]),
  w1200703036: plan(840.26, 20.48, 0.0374, 12.95, [-15.5, -15.4, 15.5, 15.4, D, 20.2], [-14, -7.5, 10, 14, 20.2, 38.5]),
  w553423732: plan(840.32, 62.83, 0.0105, 11.2, [-10.8, -10.5, 10.8, 13, D, 11.5], [-7.8, -10.5, 10.8, 13, 11.5, 17.6], [-10.8, -2.2, 10.8, 8.2, 11.5, 34.5]),
  w760090114: plan(843.71, 102.31, 0.0065, 9.35, [-16.3, -12.15, 16.3, 12.15, D, 15.25], [-16.3, -12.15, 16.3, -5.5, 15.25, 20.6], [-12.3, -12, 12.2, 3.5, 15.25, 35.7]),
  w204014208: added(858.33, 243.53, 0.2047, 5.25, [[-7.8, -22.3], [-7.8, 23.1], [13, 23.1], [13, -22.3]], [-7.8, -22.3, 13, 23.1, D, 37.6], [-12.3, -3.7, -7.8, 4.5, 4, 4.65]),
  // Sunview
  w1200702599: plan(888.04, -62.08, 0.0167, 15.45, [-14.65, -8.4, 14.65, 8.4, D, 3.9], [-14.65, -2.8, 14.65, 8.4, 3.9, 19.6], [-14.65, -8.4, 7.6, -2.8, 3.9, 16.6]),
  w553423730: plan(890.44, 31.99, 0.0018, 14.6, [-13.4, -27.1, 13.4, 27.1, D, 16.4], [-8.5, -20, 11, 17.5, 16.4, 46]),
  w741764663: plan(945.43, -16.49, 0.0214, 15.7, [-3, -13.5, 12, 13.5, D, 4.4], [-12, -13.5, 12, 13.5, 4.4, 22]),
  w741764664: plan(944.59, 28.61, 0.0206, 15.3, [-9.6, -24.6, 9.3, 24.6, -3.2, 23], [-7.4, -17, 8.8, 15, 23, 45]),
  w741764665: plan(947.46, 90.67, 0.0019, 12.6, [-11, -25, 11, 25, -3.2, 23], [-8.6, -20, 8.6, 11.5, 23, 45]),
  w219962474: plan(949.76, 128.59, -0.0016, 9.15, [-11.4, -4.4, 4.2, 1.1, D, 12.2], [-11.4, 1.1, -0.8, 4.4, D, 12.2]),
  // University
  w204014204: plan(835.13, 148.41, 0.0028, 6.75, [-4.9, -9, 5.1, 9, 2.6, 13.4], [-1.6, -9, 5.1, 9, 0.1, 2.6]),
  w219955619: plan(875.55, 141.81, 0.0047, 6.85, [-14.2, -15.4, -3.4, 15.4, D, 18.2], [1.8, -15.4, 14.2, 15.3, D, 18.2], [-3.4, -7.5, 1.8, 10.3, D, 18.2]),
  w219962473: plan(941.69, 150.31, 0.0239, 7.65, [-6.1, -8.7, 6.1, 8.7, 2.7, 13.6], [-6.1, 2.5, 6.1, 8.7, D, 2.7]),
  w219962471: plan(964.25, 151.04, 0.0081, 8.15, [-9, -7.2, 9, 7.2, D, 8.6]),
  w309843501: plan(991.22, 144.65, -0.0087, 8.6, [-15.5, -12.8, 15.5, 8.1, D, 18.1], [-15.5, 8.1, 11.8, 12.6, D, 18.1]),
  w451913512: plan(957.86, 224.51, 0.2436, 7.05, [-10, -20.1, 10, 20.1, D, 37.5]),
  // Albert
  w1173519103: plan(995.43, 73.45, 0.0217, 12.1, [-14, -36.8, 14.4, -16.4, -3, 19.5], [-14.4, 16.7, 14.4, 36.8, -3, 19.5], [-11.2, -16.4, 11.6, -3.4, -3, 4.2], [-11.2, 3.8, 11.6, 16.7, -3, 4.2], [-11.2, -16.4, 11.6, 16.7, 4.2, 18.6], [-12, -34, 12, -17, 19.5, 60], [-12, 18, 12, 35, 19.5, 51]),
  w627465175: plan(994.65, -49.71, 0.0173, 15.15, [-4.1, -44.9, 10.3, 44.9, D, 12.6], [-10.3, 35.5, -4.1, 44.9, D, 12.6]),
  w1086329663: plan(1001.42, 212.1, 0.2422, 8.45, [-10.3, -6, 14.8, 19, D, 16.9], [-14.8, -17, -3.6, -6, 16, 16.9], [-14.8, -17, -13.9, -15.6, D, 16], [-14.8, -7, -13.9, -6, D, 16], [-3.6, -13, 11.5, -6, D, 16.9], [-10.1, -8.2, 13.8, 16.6, 16.9, 75]),
  w741767825: plan(1043.98, -6.25, 0.0209, 14.35, [-11.4, -22.3, 11.4, 22.3, D, 21]),
  w741767824: plan(1046.12, 38.76, 0.0227, 12.75, [-11.7, -9.1, 11.7, 9.1, D, 22.6], [-7.5, -7.6, 8, 5.6, 22.6, 37.6]),
  w438272086: plan(1047.26, 83.65, 0.0161, 10.85, [-11.9, -20.3, 11.9, 8.3, D, 13.4], [2, 8.3, 11.9, 20.3, D, 13.4], [-9.6, -17.4, 5, 8.3, 13.4, 50]),
  "a07-222": added(1051.5, 139.27, 0.023, 9.05, [[-12.55, -15.2], [-12.55, 10.5], [-10.5, 10.5], [-10.5, 12.2], [-7.5, 12.2], [-7.5, 15.2], [12.55, 15.2], [12.55, -15.2]],
    [-12.55, -15.2, 12.55, 10.5, D, 10.6], [-7.5, 10.5, 12.55, 15.2, D, 10.6], [-8.6, -13.3, 8.4, 10.6, 10.6, 39.3]),
  "a07-199": added(1011.5, 261.82, 0.2121, 8.95, [[-13.25, -5.4], [-13.25, 0.6], [-14.86, 0.6], [-14.86, 7.2], [14.86, 7.2], [14.86, -5.6], [8.35, -5.6], [8.35, -7.2], [-1.7, -7.2], [-1.7, -5.4]],
    [-13.25, -5.4, 14.86, 7.2, D, 22.2], [-14.86, 0.6, -13.25, 7.2, D, 22.2]),
  // Hemlock
  w760090115: plan(1094.23, -70.32, 0.0262, 11.95, [-11.7, -29.5, 11.7, 29.5, -2.4, 18.4], [-9.5, -24, 6.5, 24, 18.4, 21.8]),
  w563363874: plan(1096.12, 28.24, 0.0072, 10.5, [-7.2, -55.8, 12.4, -3, D, 21.8], [-11.6, -3, 9.4, 55.8, D, 21.8]),
  w438272609: plan(1145.88, -101.17, 0.0199, 9.75, [-15.7, -12.1, 15.7, 12.1, -2.4, 13.4]),
  w729397106: plan(1190.42, -151.38, -0.1917, 4.75, [-26.3, -11.5, 26.3, 11.5, -2, 22]),
  w729397108: plan(1140.94, -143.83, 0.023, 8.35, [-11.5, -26.6, 11.5, 26.6, -4, 21.4]),
  "a07-239": added(1095.73, 142.86, 0.0096, 9.9, [[-13.26, -7.4], [-12.7, 8.8], [8.2, 8.8], [12.4, 5.9], [13.26, -8.7], [3.6, -8.8], [3.6, -6.5]],
    [-13, -7, 12.6, 5.9, D, 20.1], [-13, 5.9, 8.2, 8.8, D, 20.1]),
  // Around Lester and Seagram
  w193324865: plan(885.76, 327.66, 0.4502, 4.75, [-11, -26, 8.6, -5, -3, 6.8], [-6.3, -5, 11, 4.6, -3, 6.8], [-11, 4.6, 6.6, 26, -3, 6.8]),
  w193324874: plan(911.44, 398.8, 0.21, 3.75, [-24.8, -23.3, -6.8, -14.1, D, 13.8], [-24.8, -14.1, -11.5, 23.3, D, 13.8], [-11.5, 11.4, 24.8, 23.3, D, 13.8], [13.4, -17.4, 24.8, 11.4, D, 13.8], [7.6, -17.4, 13.4, -7.3, D, 13.8]),
};

/** The side of a home that faces its street, seen from the middle of the house. */
export type Face = "N" | "E" | "S" | "W";
export type Skin = "red" | "brown" | "tan" | "buff" | "cream" | "white" | "grey" | "charcoal" | "ivy" | "yellow" | "taupe" | "fawn" | "umber";
/** An opening as [kind, left edge from the left end of the wall, width, foot, head]. */
export type Opening = ["window" | "bay" | "door" | "garage" | "slider", number, number, number, number];
export interface Wing { rect: [number, number, number, number]; eave: number; ridge: number; hip?: boolean; ridgeAlong?: "u" | "v"; upper?: Skin; /** The open end of a wing that shelters a car, as [side, depth]. */
  carport?: [Face, number]; flat?: boolean }
export interface Home { plan: Plan; front: Face; wall: Skin; rest?: Skin; roof: number; wings: Wing[]; faces: Partial<Record<Face, Opening[]>>;
  /** Centre of the front door along the front wall, the wing it belongs to, and how many metres of stairs' width. */
  entry?: [number, number]; chimney?: [number, number]; porch?: [number, number, number];
  /** Set when the front door is on another side than the street front. */
  side?: Face }

const win = (t: number, w = 1.5, y = 1, top = 2.15): Opening => ["window", t, w, y, top], bay = (t: number, w = 2.6): Opening => ["bay", t, w, 0.75, 2.2], door = (t: number): Opening => ["door", t, 0.95, 0, 2.1];
const BROWN = 0x6a5245, SLATE = 0x4c4e50, MOSS = 0x5a6150, TAN = 0x7d6a5b;
/** A bungalow across its lot, with its ridge along v. */
function bungalow(at: [number, number, number, number], [u, v]: [number, number], front: Face, wall: Skin, roof: number, openings: Opening[], more: Partial<Home> = {}): Home {
  const [x, z, angle, floor] = at, wing: Wing = { rect: [-u, -v, u, v], eave: 2.6, ridge: 4.35, ridgeAlong: v >= u ? "v" : "u" };
  const [long, short] = [Math.max(u, v) * 2, Math.min(u, v) * 2], back: Face = front === "E" ? "W" : front === "W" ? "E" : front === "N" ? "S" : "N";
  const side: Opening[] = [win(short * 0.2, 1.1), win(short * 0.66, 1.1)], ends: [Face, Face] = front === "E" || front === "W" ? ["N", "S"] : ["E", "W"];
  return { plan: plan(x, z, angle, floor, [-u, -v, u, v, -0.8, 4.2]), front, wall, roof, wings: [wing],
    faces: { [front]: openings, [back]: [win(long * 0.12), win(long * 0.42), door(long * 0.62), win(long * 0.78, 1.2)], [ends[0]]: side, [ends[1]]: side }, ...more };
}
const doorAt = (openings: Opening[]): [number, number] => { const d = openings.find(o => o[0] === "door")!; return [d[1] + d[2] / 2, 1.7]; };

const split = (z: number, x: number, angle: number, floor: number, u: number, v: number, mirrored: boolean): Home => {
  const len = 2 * v, at = (t: number, w: number) => mirrored ? len - t - w : t;
  const f = (kind: Opening[0], t: number, w: number, a: number, b: number): Opening => [kind, at(t, w), w, a, b];
  return { plan: plan(x, z, angle, floor, [-u, -v, u, v, -1.6, 5.4]), front: "W", wall: "tan", rest: "cream", roof: 0x4b4955, wings: [{ rect: [-u, -v, u, v], eave: 4.5, ridge: 6.9, hip: true }],
    faces: { W: [f("garage", 1.1, 3.3, -0.75, 1.35), f("window", 1.6, 1.9, 2.35, 3.45), ["door", at(5.35, 0.95), 0.95, 0.35, 2.4], f("window", 7, 2.9, 2.3, 3.5), f("window", 7.2, 2.5, 0.35, 1.25)],
      E: [win(1.2, 1.6, 2.9, 4.1), door(5.1), win(8.5, 1.7, 2.9, 4.1)], N: [win(2.2, 0.8, 3.1, 4), win(4.2, 0.8, 3.1, 4), win(8.4, 0.8, 3.1, 4), win(2.2, 0.8, 1, 1.6), win(8.4, 0.8, 1, 1.6)], S: [win(1.9, 0.8, 3.1, 4), win(5.6, 0.8, 3.1, 4), win(7, 0.8, 3.1, 4), win(1.9, 0.8, 1, 1.6), win(4, 0.8, 1, 1.6), win(8.4, 0.8, 1, 1.6)] }, entry: [at(5.35, 0.95) + 0.475, 1.6] };
};

export const A07_HOMES: Record<string, Home> = Object.fromEntries(Object.entries({
  // Lester's three split-levels: a garage on the low side and the door half a flight up
  w219954652: split(-33.19, 834.81, 0.003, 14.95, 5.66, 5.69, false),
  w219954651: split(-19.73, 835.11, -0.0048, 14.7, 5.62, 5.94, false),
  w219954650: split(-6.78, 835.94, -0.001, 14.35, 6.05, 5.9, false),
  // Sunview, west side
  w219955604: bungalow([894.11, -110.22, 0.0056, 14.35], [4.57, 6.78], "E", "brown", BROWN, [bay(1, 3), door(5.2), win(7.6, 1.9), win(10.8)]),
  w219955605: { ...bungalow([891.46, -94.56, 0.0463, 14.95], [6.68, 6.5], "E", "brown", TAN, [win(1.2, 1.7), door(4.2), bay(6.6, 2.8), win(10.6, 1.4)]),
    wings: [{ rect: [-4.6, -6.5, 3.5, 6.5], eave: 2.6, ridge: 4.4, ridgeAlong: "v" }, { rect: [3.5, -6.5, 6.68, 1.1], eave: 2.6, ridge: 3.9, ridgeAlong: "v" }, { rect: [-6.6, -0.6, -4.6, 3.8], eave: 2.4, ridge: 3.1, ridgeAlong: "v" }] },
  w219955608: { ...bungalow([890.11, -39.47, -0.0055, 16.15], [6.84, 4.85], "E", "buff", MOSS, [bay(0.7, 2.6), door(3.7), win(5.3, 1.6), win(7.6, 1.3)]),
    wings: [{ rect: [-6.84, -2.4, 6.84, 4.85], eave: 2.6, ridge: 4.1, ridgeAlong: "u" }, { rect: [-6.84, -4.85, -0.65, -2.4], eave: 2.5, ridge: 3.4, ridgeAlong: "u" }] },
  w219955609: bungalow([892.46, -26.96, 0.0084, 16.15], [4.38, 6.41], "E", "tan", MOSS, [win(1, 1.8), door(4.2), bay(6, 2.8), win(10.2, 1.6)]),
  w219955610: bungalow([894.68, -7.52, 0.013, 15.95], [4.44, 6.23], "E", "red", BROWN, [bay(0.8, 3), door(4.8), win(7, 2.4), win(10.2, 1.4)]),
  w219955615: { ...bungalow([893.11, 72.25, 0.0072, 12.65], [8.49, 6.97], "E", "red", SLATE, [bay(1.2, 2.6), door(5.4), win(7.4, 1.6)]),
    wings: [{ rect: [-8.4, -6.95, 7.05, 3], eave: 2.6, ridge: 4.6, ridgeAlong: "u", upper: "white" }, { rect: [-4.25, 3, 2.4, 6.9], eave: 2.5, ridge: 3.7, ridgeAlong: "v" }] , porch: [3.1, 6.1, 1.5] },
  w219955616: { ...bungalow([895.35, 91.38, -0.0042, 11.35], [6.65, 7.1], "E", "yellow", SLATE, [win(1.4, 1.7), bay(4, 3), door(8.6), win(10.8)]),
    wings: [{ rect: [-2.2, -7.1, 6.65, 7.1], eave: 2.6, ridge: 4.5, ridgeAlong: "v" }, { rect: [-6.65, -3.4, -2.2, 7.1], eave: 2.5, ridge: 3.9, ridgeAlong: "v" }] },
  w219955617: { ...bungalow([897.18, 105.9, 0.0212, 10.65], [4.2, 5.08], "E", "tan", MOSS, [bay(0.9, 2.8), door(4.6), win(6.8, 1.5)]), wings: [{ rect: [-4.2, -5.08, 4.2, 5.08], eave: 2.7, ridge: 5.6, ridgeAlong: "v" }] },
  // Sunview, east side
  w219962490: bungalow([941.49, -160.31, -0.027, 12.75], [6.37, 6.93], "W", "tan", BROWN, [win(1.5, 1.7), win(4.4, 1.5), door(7), bay(9.4, 3)]),
  w219962488: bungalow([939.99, -129.36, -0.0087, 14.15], [4.04, 6.74], "W", "red", BROWN, [win(1.2, 1.5), win(3.6, 1.5), door(6.6), bay(8.8, 3.2)]),
  w219962489: bungalow([939.75, -112.86, 0.0082, 14.55], [4.31, 6.07], "W", "tan", BROWN, [win(0.9, 1.4), win(3.1, 1.4), door(5.6), bay(7.6, 3)]),
  w219962487: bungalow([941.17, -97.32, -0.0164, 15.1], [4.25, 6.11], "W", "red", BROWN, [bay(0.8, 2.8), door(4.8), win(7, 1.9), win(9.9, 1.4)]),
  w219962485: bungalow([943.78, -80.05, -0.0355, 15.45], [4.1, 6.19], "W", "buff", SLATE, [bay(0.8, 2.8), door(4.8), win(7, 1.9), win(9.9, 1.4)]),
  w219962486: bungalow([945.24, -62.94, -0.0426, 15.75], [4.02, 6], "W", "brown", SLATE, [win(0.9, 2), win(3.9, 1.7), door(6.5), bay(8.2, 3)]),
  // A bungalow with a white upper storey added over its south half
  w219962484: { plan: plan(947, -45.07, -0.0221, 15.95, [-7.1, -3.2, 4.2, 7.4, -0.8, 6.9], [-5.6, -7.4, 4.1, -3.2, -0.8, 4]), front: "W", wall: "tan", rest: "tan", roof: BROWN,
    wings: [{ rect: [-6.8, 0.9, 7.1, 7.45], eave: 5.4, ridge: 7, ridgeAlong: "u", upper: "white" }, { rect: [-5.7, -7.4, 4.1, 0.9], eave: 2.6, ridge: 3.9, ridgeAlong: "v" }],
    faces: { W: [win(1.6, 1.8), win(4.4, 1.8), ["door", 8.9, 0.95, 0, 2.1], bay(10.6, 3.4), win(9, 1.1, 3.6, 4.7), win(11, 2.7, 3.5, 4.8)], S: [win(2.4, 1.4), win(7.6, 1.4), win(2.4, 1.2, 3.6, 4.7), win(8, 1.2, 3.6, 4.7)],
      E: [win(1.4, 1.6), win(4.2, 1.2, 3.6, 4.7), door(8.6)], N: [win(1.6, 1.3), win(6, 1.3)] } },
  // Hickory
  w219962491: { ...bungalow([958.6, -165.72, -0.0157, 12.75], [7.89, 4.34], "N", "buff", BROWN, [win(5, 2.2, 1.2, 2.1), door(8.2), bay(10.6, 3.4)]),
    wings: [{ rect: [-7.89, -4.34, 7.89, 4.34], eave: 2.6, ridge: 4.1, ridgeAlong: "u", carport: ["E", 4.6] }] },
  w219962455: { ...bungalow([1075.19, -166.23, -0.0508, 9.85], [3.64, 3.73], "N", "red", TAN, [door(1.3), bay(3, 2.9)]), wings: [{ rect: [-3.64, -3.73, 3.64, 3.73], eave: 2.8, ridge: 6.1, ridgeAlong: "u" }], chimney: [2.8, 0.4] },
  // Albert, west side: brick homes of a storey and a half to two storeys
  w219962502: { plan: plan(990.03, -165.7, 0.0221, 13.25, [-3.75, -4.3, 3.75, 4.3, -0.8, 8]), front: "E", wall: "red", roof: MOSS, wings: [{ rect: [-3.75, -4.3, 3.75, 4.3], eave: 5.3, ridge: 8.2, ridgeAlong: "v" }],
    faces: { E: [win(0.8, 1.5), ["door", 3.8, 0.95, 0, 2.1], win(5.9, 1.6), win(1, 1.1, 3.6, 4.8), win(6, 1.1, 3.6, 4.8)], N: [win(1.2, 1.1), win(5, 1.1), win(1.4, 1, 3.6, 4.7), win(4.8, 1, 3.6, 4.7), win(3.3, 0.8, 5.9, 6.8)],
      S: [win(1.2, 1.1), win(5, 1.1), win(1.4, 1, 3.6, 4.7), win(4.8, 1, 3.6, 4.7)], W: [win(1, 1.4), win(5.4, 1.4), win(1.2, 1, 3.6, 4.7), win(5.8, 1, 3.6, 4.7)] }, chimney: [-1.4, 4.4] },
  w219962492: { plan: plan(990.48, -151.31, 0.0086, 13.65, [-3.8, -5.2, 3.8, 5.2, -0.8, 6]), front: "E", wall: "ivy", roof: SLATE, wings: [{ rect: [-3.8, -5.2, 3.8, 5.2], eave: 2.9, ridge: 6.6, ridgeAlong: "v" }],
    faces: { E: [win(1.1, 1.3), ["door", 4.72, 0.95, 0, 2.1], win(7.9, 1.3)], N: [win(1.2, 1.1), win(5, 1.1), win(3.2, 1, 3.6, 4.7)], S: [win(1.2, 1.1), win(5, 1.1), win(3.2, 1, 3.6, 4.7)], W: [win(1.2, 1.4), door(4.4), win(7.4, 1.4)] }, chimney: [0, 5.3] },
  w219962493: { plan: plan(985.96, -137.82, 0.0457, 13.9, [-2.2, -5.2, 11, 6.4, -0.8, 4.6], [-11, -6.4, -1.1, -0.6, -0.8, 3.4]), front: "E", wall: "red", roof: SLATE,
    wings: [{ rect: [-0.3, -5.2, 11, 6.4], eave: 2.8, ridge: 5.2, hip: true }, { rect: [-11, -6.4, -0.3, -1.7], eave: 2.5, ridge: 3.6, ridgeAlong: "u" }], porch: [2.2, 8.2, 1.7],
    faces: { E: [win(0.6, 1.4), win(2.9, 1.6), ["door", 5.2, 0.95, 0, 2.1], bay(8.4, 2.4)], S: [win(1.6, 1.4), win(5.2, 1.4), win(8.4, 1.4)], N: [win(1.6, 1.3), win(5.4, 1.3)], W: [win(1.2, 1.4), win(6, 1.4)] } },
  w219962495: { plan: plan(992.6, -116.33, 0.0141, 14.35, [-4.6, -4.5, 4.6, 4.5, -0.8, 6]), front: "E", wall: "red", roof: SLATE, wings: [{ rect: [-4.6, -4.5, 4.6, 4.5], eave: 2.8, ridge: 6.7, ridgeAlong: "v" }],
    faces: { E: [win(0.9, 1.7), ["door", 4.1, 0.95, 0, 2.1], win(6.4, 1.7)], N: [win(1.4, 1.2), win(6.2, 1.2), win(4, 1.1, 3.5, 4.6)], S: [win(1.4, 1.2), win(6.2, 1.2), win(4, 1.1, 3.5, 4.6)], W: [win(1, 1.5), door(4), win(6.2, 1.5)] }, chimney: [1, -4.6] },
  // Chabad House: a colonial front with a low wing towards the lane
  w219962470: { plan: plan(991.93, 14.86, 0.0135, 16.15, [-8.1, -9.75, 8.1, 2, -0.8, 6.4], [-3.8, 2, 3.5, 9.75, -3.2, 3.4]), front: "E", wall: "red", roof: 0x6f6a62, wings: [{ rect: [-0.6, -9.75, 8.1, 2], eave: 5.7, ridge: 8.9, ridgeAlong: "v" }, { rect: [-8.1, -9.75, -0.6, 2], eave: 3, ridge: 4.6, ridgeAlong: "v" }, { rect: [-3.8, 2, 3.5, 9.75], eave: 2.9, ridge: 2.9, flat: true }],
    faces: { E: [win(0.8, 2.6, 0.9, 2.2), win(4.2, 2.6, 0.9, 2.2), win(9, 1.1, 0.9, 2.3), win(10.8, 1.1, 0.9, 2.3), ["door", 13.15, 1, 0, 2.2], win(16.9, 1.1, 0.9, 2.3), win(9.6, 1.1, 3.5, 4.9), win(13.1, 1.1, 3.5, 4.9), win(16.9, 1.1, 3.5, 4.9)],
      N: [win(1.4, 1.1, 0.9, 2.3), win(5.6, 1.1, 0.9, 2.3), win(1.4, 1.1, 3.5, 4.9), win(5.6, 1.1, 3.5, 4.9)], S: [win(1.4, 1.1, 3.5, 4.9), win(5.6, 1.1, 3.5, 4.9)], W: [win(2, 1.4), win(6, 1.4), door(8.8)] }, chimney: [3.6, -10] },
  // Albert, east side
  w219962461: { plan: plan(1047.66, -63.88, -0.0046, 15.1, [-7, -6.3, 7, 2, -0.8, 5.4], [-2.7, 2, 7, 6.3, -0.8, 5.4]), front: "W", wall: "red", rest: "grey", roof: SLATE,
    wings: [{ rect: [-7, -6.3, -2.7, 2], eave: 2.7, ridge: 3.9, ridgeAlong: "v" }, { rect: [-2.7, -6.3, 7, 6.3], eave: 5.3, ridge: 7, ridgeAlong: "v", upper: "grey" }],
    faces: { W: [bay(1.2, 2.9), ["door", 5.6, 0.95, 0, 2.1], win(1.2, 1.2, 3.5, 4.6), win(9.4, 1.5, 3.5, 4.6)], N: [win(2, 1.4), win(8, 1.4), win(4.4, 1.2, 3.5, 4.6)], S: [win(2, 1.4), win(6, 1.4), win(3, 1.2, 3.5, 4.6)], E: [win(1.4, 1.6), door(5), win(8.4, 1.6), win(2, 1.2, 3.5, 4.6), win(8.6, 1.2, 3.5, 4.6)] } },
  w219962453: { plan: plan(1047.49, -47.19, -0.0187, 15.2, [-5.7, -5.45, 2.35, 5.4, -0.8, 6.6], [2.35, 0.4, 5.7, 5.4, -0.8, 3]), front: "W", wall: "red", roof: SLATE, wings: [{ rect: [-5.7, -5.45, 2.35, 5.4], eave: 5.5, ridge: 8.2, ridgeAlong: "v" }, { rect: [2.35, 0.4, 5.7, 5.4], eave: 2.6, ridge: 3.6, ridgeAlong: "v" }],
    faces: { W: [win(1.1, 1.1, 0.9, 2.3), ["door", 4.9, 1.05, 0, 2.2], win(8.6, 1.1, 0.9, 2.3), win(1.1, 1.1, 3.4, 4.8), win(4.9, 1.1, 3.4, 4.8), win(8.6, 1.1, 3.4, 4.8)],
      N: [win(1.6, 1.1), win(5.4, 1.1), win(1.6, 1.1, 3.4, 4.7), win(5.4, 1.1, 3.4, 4.7)], S: [win(1.6, 1.1), win(5.4, 1.1), win(1.6, 1.1, 3.4, 4.7), win(5.4, 1.1, 3.4, 4.7)], E: [win(1.4, 1.2, 3.4, 4.7), win(6.4, 1.2, 3.4, 4.7), door(7.4)] }, chimney: [-1.4, -5.8] },
  // Hemlock
  w219960300: { ...bungalow([1093.49, -162.02, 0.0027, 8.75], [6.09, 8.35], "E", "yellow", TAN, [win(9.6, 1.6), door(12), win(14, 1.6)]), wings: [{ rect: [-6.09, -8.35, 6.09, 0.45], eave: 2.6, ridge: 4.6, hip: true }, { rect: [-6.09, 0.45, -0.62, 8.35], eave: 2.6, ridge: 4, ridgeAlong: "v" }] },
  w219960299: { ...bungalow([1092.36, -128.87, -0.0123, 9.35], [4.17, 5.77], "E", "red", TAN, [win(1, 1.6), bay(3.2, 2.6), door(6.6)]), wings: [{ rect: [-4.17, -5.77, 4.17, 5.77], eave: 2.6, ridge: 4.2, ridgeAlong: "v", carport: ["N", 3.4] }] },
  w219960298: { plan: plan(1092.21, -111.46, 0.0089, 10.45, [-6.2, -2, 6.2, 8, -0.8, 4], [-3.8, -8, 4.7, -2, -0.8, 5]), front: "E", wall: "tan", roof: TAN, wings: [{ rect: [-3.8, -8, 5.3, -0.4], eave: 4.1, ridge: 5.5, ridgeAlong: "u" }, { rect: [-6.2, -0.4, 6.2, 8], eave: 2.6, ridge: 3.8, ridgeAlong: "v", carport: ["S", 3.4] }],
    faces: { E: [["door", 6.6, 0.95, 0, 2.1], win(4.6, 1.5), ["bay", 9.9, 2.5, 2.1, 3.7], ["window", 9.9, 2.5, -0.1, 0.9]], N: [win(1.6, 1.4, 1.7, 2.9), win(5.8, 1.4, 1.7, 2.9)], S: [win(2, 1.4), win(7, 1.4)], W: [win(1.4, 1.6), door(5), win(8.4, 1.6), win(11.4, 1.4)] } },
  "a07-241": { plan: added(1095.82, 103.05, 0.0161, 10.15, [[-5.3, -7.34], [-5.3, -1.75], [-7.1, -1.75], [-7.1, 7.34], [2.7, 7.34], [2.7, 1], [7.1, 1], [7.1, -7.34]], [-5.3, -7.34, 7.1, 1, -0.8, 6], [-7.1, -1.75, 2.7, 7.34, -0.8, 4]), front: "E", wall: "brown", roof: 0x8a5546,
    wings: [{ rect: [-5.3, -7.34, 7.1, 1], eave: 4.4, ridge: 6.6, ridgeAlong: "u", upper: "cream" }, { rect: [-7.1, 1, 2.7, 7.34], eave: 2.6, ridge: 4.2, ridgeAlong: "v" }],
    faces: { E: [win(1.6, 2.2), ["door", 4.9, 0.95, 0, 2.1], ["garage", 8.4, 4.9, -0.6, 1.6], win(9, 1.3, 2.7, 3.9), win(12, 1.3, 2.7, 3.9)], N: [win(2, 1.3, 2.4, 3.6), win(8.6, 1.3, 2.4, 3.6)], S: [win(1.6, 1.5), win(6, 1.5)], W: [win(1.6, 1.5), win(6.4, 1.5), win(10.4, 1.3, 2.4, 3.6)] } },
  "a07-243": { ...bungalow([1097.9, 120.9, 0.0263, 10.15], [4.25, 5.71], "E", "yellow", SLATE, [bay(1.2, 2.8), door(5.2), win(7.6, 2)]), wings: [{ rect: [-4.25, -5.71, 4.25, 5.71], eave: 2.7, ridge: 4.7, hip: true }] },
  // University and the four homes across from it
  w204014210: { plan: plan(850.6, 151.74, 0.0254, 6.55, [-5.7, -2.5, 5.7, 6.5, -0.8, 6.3], [-5.7, -6.5, 4.6, -2.5, -0.8, 5.6]), front: "S", wall: "red", roof: 0x8d5140, wings: [{ rect: [-5.7, -2.5, 5.7, 6.5], eave: 5.6, ridge: 7.8, hip: true, upper: "white" }, { rect: [-5.7, -6.5, 4.6, -2.5], eave: 5.4, ridge: 7, hip: true, upper: "white" }],
    faces: { S: [bay(1, 2.9), ["door", 5.1, 0.95, 0, 2.1], bay(7.4, 2.9), win(1.5, 1.6, 3.4, 4.7), win(5, 1.2, 3.4, 4.7), win(8, 1.6, 3.4, 4.7)], E: [win(1.6, 1.4), win(5.4, 1.4), win(1.8, 1.3, 3.4, 4.6), win(5.6, 1.3, 3.4, 4.6)], W: [win(1.8, 1.4), win(7, 1.4), win(1.8, 1.3, 3.4, 4.6), win(8, 1.3, 3.4, 4.6)], N: [win(2, 1.4), door(5.4), win(7.4, 1.4), win(2, 1.3, 3.4, 4.6), win(7, 1.3, 3.4, 4.6)] } },
  w219955621: { plan: plan(903.04, 156.36, 0.011, 7.35, [-5.15, -3.8, 5.15, 3.8, -0.8, 5.4]), front: "S", wall: "white", roof: 0xa97b58, wings: [{ rect: [-5.15, -3.8, 5.15, 3.8], eave: 3.3, ridge: 6, ridgeAlong: "u" }],
    faces: { S: [win(0.9, 1.5), ["door", 4.4, 0.95, 0, 2.1], win(6.6, 1.5), win(8.6, 1)], N: [win(1.4, 1.3), door(4.8), win(7, 1.3)], E: [win(1.2, 1.2), win(4.8, 1.2), win(3.2, 1.1, 3.6, 4.7)], W: [win(1.2, 1.2), win(4.8, 1.2), win(3.2, 1.1, 3.6, 4.7)] } },
  w760622228: { plan: plan(906.93, 196.79, 0.0389, 6.75, [-3.8, -6, 3.8, 6, -1.2, 5.6]), front: "N", wall: "cream", roof: 0x55504a, wings: [{ rect: [-3.8, -6, 3.8, 6], eave: 3.1, ridge: 6.1, ridgeAlong: "v" }],
    faces: { N: [["window", 0.7, 1.6, 1.1, 2.4], ["window", 3.1, 4, 0.8, 2.4], win(2.9, 1, 3.5, 4.6), win(4.7, 1, 3.5, 4.6)], W: [win(1.1, 1.3), win(4.1, 1.3), win(7.1, 1.3)], E: [["door", 9.6, 0.95, 0, 2.1], win(1.9, 1.3), win(4.7, 1.3), win(7.4, 1.3)] }, side: "E" },
  w760622229: { plan: plan(885.44, 199.39, -0.0135, 6.1, [-5.73, -5.12, 5.73, 5.12, -0.8, 4.2]), front: "N", wall: "cream", roof: BROWN, wings: [{ rect: [-5.73, -5.12, 5.73, 5.12], eave: 2.75, ridge: 4.6, ridgeAlong: "u" }],
    faces: { N: [win(1.9, 1.4), win(3.75, 1.4), win(6.6, 1.4), win(8.45, 1.4)], E: [win(3.1, 1.4), ["door", 5.7, 0.95, 0, 2.1], win(7.6, 1.4)] }, side: "E" },
  w760622230: { plan: plan(868.8, 200.63, 0.0077, 6.35, [-6.1, -4.76, 6.1, 4.76, -0.8, 6.2]), front: "N", wall: "taupe", roof: BROWN, wings: [{ rect: [-6.1, -4.76, 6.1, 4.76], eave: 5.3, ridge: 6.6, hip: true }],
    faces: { N: [["door", 0.75, 0.95, 0, 2.1], bay(2.5, 3), bay(6.9, 3), ["door", 10.6, 0.95, 0, 2.1], win(1.2, 1.45, 3.5, 4.7), win(3.5, 1.45, 3.5, 4.7), win(7.45, 1.45, 3.5, 4.7), win(9.85, 1.45, 3.5, 4.7)] } },
  w760622231: { plan: plan(848.64, 200.75, -0.0055, 6.35, [-4.9, -7.1, 4.9, 7.1, -0.8, 6]), front: "W", wall: "taupe", roof: 0x55504a, wings: [{ rect: [-4.9, -7.1, 4.9, 7.1], eave: 5.3, ridge: 6.2, hip: true, upper: "fawn" }],
    faces: { W: [win(4.3, 1.6), win(8.3, 0.75), win(10.5, 1.35), win(4.3, 1.6, 3.6, 4.6), win(8.3, 0.75, 3.6, 4.6), win(10.5, 1.35, 3.6, 4.6)], N: [["door", 0.5, 0.95, 0, 2.1], win(2.6, 1.4), win(6.2, 1.4), win(1.8, 1.3, 3.6, 4.6), win(5.3, 1.3, 3.6, 4.6), ["door", 7.6, 0.95, 2.95, 5.05]] }, side: "N" },
  // Behind Albert and Seagram, provisional: only roofs and glimpses of the walls are visible
  "a07-195": { plan: added(1019.05, 275.95, 0.191, 9.3, [[-7.64, -5.5], [-7.64, 5.5], [7.64, 5.5], [7.64, -5.5]], [-7.64, -5.5, 7.64, 5.5, -0.8, 8.6]), front: "E", wall: "buff", roof: SLATE, wings: [{ rect: [-7.64, -5.5, 7.64, 5.5], eave: 6.6, ridge: 9.4, ridgeAlong: "u", upper: "white" }],
    faces: { E: [win(1.2, 1.5), ["door", 4.6, 0.95, 0, 2.1], win(7.6, 1.5), win(2, 1.3, 3.6, 4.9), win(7.4, 1.3, 3.6, 4.9)], N: [win(1.6, 1.4), win(6, 1.4), win(11, 1.4), win(1.6, 1.4, 3.6, 4.9), win(6, 1.4, 3.6, 4.9), win(11, 1.4, 3.6, 4.9)], S: [win(1.6, 1.4), win(6, 1.4), win(11, 1.4), win(1.6, 1.4, 3.6, 4.9), win(6, 1.4, 3.6, 4.9), win(11, 1.4, 3.6, 4.9)], W: [win(1.4, 1.4), door(4.6), win(7.6, 1.4), win(4, 1.4, 3.6, 4.9)] } },
  "a07-84": { plan: added(955.62, 406.35, 0.2071, 5, [[-3.63, -7.05], [-3.63, 7.05], [3.63, 7.05], [3.63, -7.05]], [-3.63, -7.05, 3.63, 7.05, -0.8, 8.4]), front: "S", wall: "red", roof: SLATE, wings: [{ rect: [-3.63, -7.05, 3.63, 7.05], eave: 5.9, ridge: 8.9, ridgeAlong: "v" }],
    faces: { S: [win(0.8, 1.4), ["door", 4.7, 0.95, 0, 2.1], win(1, 1.2, 3.5, 4.8), win(4.8, 1.2, 3.5, 4.8)], E: [win(2, 1.3), win(6, 1.3), win(10.6, 1.3), win(2.4, 1.2, 3.5, 4.8), win(10, 1.2, 3.5, 4.8)], W: [win(2, 1.3), win(6, 1.3), win(10.6, 1.3), win(2.4, 1.2, 3.5, 4.8), win(10, 1.2, 3.5, 4.8)], N: [win(1, 1.3), door(4), win(1, 1.2, 3.5, 4.8), win(4.6, 1.2, 3.5, 4.8)] } },
} as Record<string, Home>).map(([id, home]) => [id, id.startsWith("w219954") ? home : withDoor(home)]));

function withDoor(home: Home): Home {
  // The solid shape follows the wings, so recessed porches stay open
  const base = home.plan.volumes[0][4], volumes = home.wings.map((w): Volume => [...wingWalls(w), base, w.eave + (w.flat ? 0.9 : 0.55 * (w.ridge - w.eave))]);
  return { ...home, plan: { ...home.plan, volumes }, entry: home.entry ?? doorAt(home.faces[home.side ?? home.front]!) };
}
/** The walls of a wing, without its carport. */
export function wingWalls({ rect: [l, t, r, b], carport }: Wing): [number, number, number, number] {
  const [side, deep] = carport ?? ["N", 0];
  return [side === "W" ? l + deep : l, side === "N" ? t + deep : t, side === "E" ? r - deep : r, side === "S" ? b - deep : b];
}
/** Left end of a side seen from outside, and the wall line nearest the viewer at a point along it. */
export function faceStart(home: Home, face: Face): number {
  const at = (k: number) => home.wings.map(w => w.rect[k]);
  return face === "E" ? Math.max(...at(3)) : face === "W" ? Math.min(...at(1)) : face === "S" ? Math.min(...at(0)) : Math.max(...at(2));
}
export function faceLine(home: Home, face: Face, t: number, y = 0): number {
  const start = faceStart(home, face), along = face === "E" || face === "N" ? start - t : start + t, side = face === "E" || face === "W" ? 1 : 0;
  const lines = home.wings.filter(w => w.eave > y + 0.3 && along > wingWalls(w)[side] - 0.01 && along < wingWalls(w)[side + 2] + 0.01).map(w => wingWalls(w)[face === "E" ? 2 : face === "W" ? 0 : face === "S" ? 3 : 1]);
  const all = lines.length ? lines : home.wings.map(w => wingWalls(w)[face === "E" ? 2 : face === "W" ? 0 : face === "S" ? 3 : 1]);
  return face === "E" || face === "S" ? Math.max(...all) : Math.min(...all);
}
const OUT: Record<Face, Vec2> = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] };
/** A point in front of a side, in site metres. */
export function facePoint(home: Home, face: Face, t: number, out: number): Vec2 {
  const start = faceStart(home, face), line = faceLine(home, face, t), [x, z] = OUT[face];
  const along = face === "E" || face === "N" ? start - t : start + t;
  return plotPoint(home.plan.plot, x ? line + x * out : along, z ? line + z * out : along);
}

/** Detached garages and sheds as [x, z, half width, half depth, height, side of the door, wall]. */
export const A07_SHEDS: Record<string, [number, number, number, number, number, Face, Skin, number]> = {
  w760090111: [982.37, -157.44, 3.2, 2.15, 2.6, "E", "brown", 13.15], w760090112: [980.76, -164.41, 2.65, 4, 2.6, "N", "white", 12.65], w760090113: [981.29, -110.41, 4, 3.4, 2.6, "E", "white", 14.05],
  "a07-shed-609": [881, -20.3, 2.9, 1.9, 2.4, "E", "red", 15.85], "a07-shed-610": [881, -15, 2.9, 1.9, 2.4, "E", "white", 15.7], "a07-shed-615": [880.6, 82.6, 2.9, 2.4, 2.5, "E", "white", 11.95],
  "a07-shed-108": [910.4, 143, 2, 2.8, 2.4, "S", "white", 7.6],
  // Two garages at the end of the yard between the houses on University
  "a07-shed-229": [892.96, 208.1, 1.92, 2.74, 2.5, "N", "umber", 5.75], "a07-shed-228": [900.78, 205.07, 1.92, 2.74, 2.5, "N", "umber", 5.75],
};
export const shedPlan = (id: string): Plan => {
  const [x, z, u, v, h, , , floor] = A07_SHEDS[id];
  const outline: Vec2[] = [[-u, -v], [-u, v], [u, v], [u, -v]];
  return { ...added(x, z, 0.012, floor, outline, [-u, -v, u, v, -0.6, h + 0.6]), mapped: id.startsWith("w") };
};
export const A07_PLANS: Record<string, Plan> = {
  ...A07_BLOCKS, ...Object.fromEntries(Object.entries(A07_HOMES).map(([id, h]) => [id, h.plan])), ...Object.fromEntries(Object.keys(A07_SHEDS).map(id => [id, shedPlan(id)])),
};
export const A07_BUILDINGS = new Set(Object.keys(A07_PLANS));
