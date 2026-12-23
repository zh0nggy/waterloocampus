import type { Vec2 } from "@wc/shared";
import { type Plan, type Plot, plotPoint, type Volume } from "./a04Site";

// Buildings between Lester and the Northdale campus, Hickory and Columbia
// (A08). Outlines come from the map, or from the 2026 satellite view where the
// map has none. Heights and openings follow the Hanzpo scene around the corner
// of Lester and Columbia, and Street View (May 2025) elsewhere. Site metres.

const plan = (x: number, z: number, angle: number, floor: number, ...volumes: Volume[]): Plan => ({ plot: { x, z, angle }, floor, mapped: true, volumes });
/** A building whose outline is given in its own frame, because the map lacks it or has it wrong. */
const added = (x: number, z: number, angle: number, floor: number, outline: Vec2[], ...volumes: Volume[]): Plan => {
  const plot: Plot = { x, z, angle };
  return { plot, floor, volumes, ring: outline.map(([u, v]) => plotPoint(plot, u, v)) };
};
const D = -1.6;

export const A08_BLOCKS: Record<string, Plan> = {
  // 350 Lester: its north-west corner stands on a post
  w181220347: plan(823.33, -415.23, 0.0162, 9.05, [-10.57, -7.4, 10.57, 13.75, D, 14.6], [-4.6, -13.75, 10.57, -7.4, D, 14.6], [-10.57, -13.75, -4.6, -7.4, 2.7, 16.4]),
  // 308 Lester: wider than mapped, with a colonnade at the north-west corner
  w565144326: added(826.9, -236, 0.027, 10.2, [[-11.3, -36.6], [-11.3, 36.6], [11.3, 36.6], [11.3, -36.6]],
    [-11.3, -22, 11.3, 36.6, -2, 4.4], [0.2, -36.6, 11.3, -22, -2, 4.4], [-11.3, -36.6, 11.3, 36.6, 4.4, 20.2]),
  // 311 Batavia
  w767464770: plan(897.13, -254.36, 0.0165, 10.05, [-12.5, -8.3, 15.1, 12.1, -2.4, 19.8], [-23.6, 3.4, -12.5, 11.4, -2.4, 19.8], [15.1, 3.9, 23.6, 12.1, -2.4, 19.8], [-2.9, -12.2, 13.3, -8.3, D, 6.9]),
  // 316 Batavia, from Batavia through to Albert
  "a08-316": added(965.5, -284.7, -0.0106, 10.4, [[-32, -10.6], [-32, 24.7], [-23.5, 24.7], [-23.5, 30.8], [-12.2, 30.8], [-12.2, 9.2], [32.4, 9.2], [32.4, -10.6]],
    [-32, -10.6, 32.4, 9.2, D, 20.4], [-32, 9.2, -12.2, 24.7, D, 20.4], [-23.5, 24.7, -12.2, 30.8, D, 20.4]),
  // 338 and 302 Albert: a bar along the street over a drive-through, with rows of homes behind
  w741767829: plan(1065.8, -363.3, -0.0015, 12.75, [-40.5, -20.3, -33.4, -6, -2.6, 11], [-40.5, 0.6, -33.4, 20.3, -2.6, 11], [-40.5, -6, -33.4, 0.6, 3.9, 11], [-33.4, -20.3, 15.7, -7.5, -2.6, 10.2], [-33.4, 7.4, 40.5, 20.3, -2.6, 10.2]),
  w741767828: plan(1045.61, -261.35, 0.0257, 12.6, [-19, -21.6, -13.1, -3.4, -2.6, 11], [-19, 3, -13.1, 23.2, -2.6, 11], [-19, -24.9, -13.1, -21.6, 3.4, 11], [-19, 23.2, -13.1, 25.8, 3.4, 11], [-19, -3.4, -13.1, 3, 3.9, 11],
    [-13.1, -24.9, 19, -12.2, -2.6, 10.2], [-13.1, 12.9, 12.9, 25.8, -2.6, 10.2]),
  w741767827: plan(1082.27, -249.78, 0.0251, 8.8, [-18.79, -6.39, 18.79, 6.39, D, 10.4]),
  // 284 Albert, finished to its roofline
  w1574008805: added(1064.2, -214.9, 0.023, 12.4, [[-36.6, -11.6], [-36.6, 11.6], [36.6, 11.6], [36.6, -11.6]], [-36.6, -11.6, 36.6, 11.6, -5.4, 10.4]),
  // 292 to 298 Hemlock
  w1383473330: plan(1153.95, -289.55, -0.1876, 9.2, [-13.4, -32.5, 1.6, 16.2, -2.6, 19.6], [-15.8, 16.2, 15.8, 32.5, -2.6, 19.6]),
  // Laurier's Northdale campus
  "a08-northdale": added(1234, -239, 0.022, 4.95, [[3.6, -39.5], [3.6, 3.4], [-12, 3.4], [-12, 21], [-22.6, 21], [-22.6, 38.5], [13, 38.5], [13, 33], [17, 33], [17, 28.5], [22.2, 28.5], [22.2, -39.5]],
    [3.6, -39.5, 22.2, 28.5, -2.6, 4.2], [-12, 3.4, 3.6, 21, -2.6, 4.2], [-22.6, 21, 13, 38.5, -2.6, 4], [-5.5, 17.5, 12.5, 31, 4, 5.6], [13, 28.5, 17, 33, -2.6, 7]),
};

/** The side of a home that faces its street, seen from the middle of the house. */
export type Face = "N" | "E" | "S" | "W";
export type Skin = "red" | "brown" | "tan" | "buff" | "yellow" | "stone" | "cream" | "white" | "grey" | "blue" | "timber";
/** An opening as [kind, left edge from the left end of the wall, width, foot, head]. */
export type Opening = ["window" | "door" | "garage", number, number, number, number];
export interface Wing {
  rect: [number, number, number, number]; eave: number; ridge: number;
  hip?: boolean; ridgeAlong?: "u" | "v"; roof?: number; flat?: boolean;
  /** Cladding above `split`, or above the ground floor. */
  upper?: Skin; split?: number; wall?: Skin; gable?: Skin;
  /** The open side of a wing that shelters a car, and its depth. */
  carport?: [Face, number];
  /** An uneven gable: where the ridge runs, and the eaves on its north and south sides. */
  skew?: [ridge: number, north: number, south: number];
}
export interface Home {
  plan: Plan; front: Face; wall: Skin; rest?: Skin; roof: number; wings: Wing[]; faces: Partial<Record<Face, Opening[]>>;
  entry: [along: number, width: number]; chimney?: [number, number]; porch?: [from: number, width: number, depth: number];
  /** White gables over part of the front, as [from, width]. */
  gablets?: [number, number][];
  /** Patches of another cladding, as [side, from, to, foot, head, cladding]. */
  panels?: [Face, number, number, number, number, Skin][];
  /** Cladding of the main gables, and the colour of the garage door. */
  gable?: Skin; garage?: number;
  /** Empty, with plywood over the windows. */
  boarded?: boolean;
}

const win = (t: number, w = 1.5, y = 1, top = 2.15): Opening => ["window", t, w, y, top];
const bay = (t: number, w = 2.6): Opening => ["window", t, w, 0.75, 2.2];
const high = (t: number, w = 1.5, y = 3.4, top = 4.6): Opening => ["window", t, w, y, top];
const door = (t: number, y = 0): Opening => ["door", t, 0.95, y, y + 2.1];
const garage = (t: number, w = 2.9, y = -0.4): Opening => ["garage", t, w, y, y + 2.15];
const BROWN = 0x6b5a4e, SLATE = 0x4c4e50, MOSS = 0x5a6150, RUST = 0x6e5247, ASH = 0x74706a;

type Shape = Omit<Home, "plan" | "faces" | "entry"> & { faces?: Home["faces"]; added?: boolean };
/** Windows round the back and sides wherever a home does not list its own. */
function home([x, z, th, floor]: [number, number, number, number], half: [number, number], openings: Opening[], { added: missing, faces, ...shape }: Shape): Home {
  const { front, wings } = shape, main = openings.find(o => o[0] === "door")!, base = -2.2;
  const volumes = wings.map((w): Volume => [...wingWalls(w), base, w.eave + (w.flat ? 0.5 : 0.5 * (w.ridge - w.eave))]);
  const back: Face = front === "E" ? "W" : front === "W" ? "E" : front === "N" ? "S" : "N", all: Home["faces"] = { [front]: openings };
  for (const side of ["N", "E", "S", "W"] as Face[]) {
    if (side === front) continue;
    const long = (side === "E" || side === "W" ? half[1] : half[0]) * 2, tall = Math.max(...wings.map(w => w.eave)) > 4;
    const row = side === back ? [win(long * 0.1), win(long * 0.36, 1.3), door(long * 0.58), win(long * 0.76, 1.3)] : [win(long * 0.2, 1.1), win(long * 0.64, 1.1)];
    // Upstairs windows only where the outer wall there rises to a second storey.
    if (tall) row.push(...row.filter(o => o[0] === "window").flatMap(o => {
      const [start, axis, edge] = [faceStart(shape, side), side === "E" || side === "W" ? 1 : 0, ({ E: 2, W: 0, S: 3, N: 1 } as const)[side]], sign = side === "E" || side === "N" ? -1 : 1;
      const over = wings.filter(w => [0, 1.2].every(q => { const at = start + sign * (o[1] + q), r = wingWalls(w); return at > r[axis] && at < r[axis + 2]; }));
      const reach = (w: Wing) => (edge > 1 ? 1 : -1) * wingWalls(w)[edge], outer = over.sort((p, q) => reach(q) - reach(p))[0];
      if (!outer || outer.eave < 4) return [];
      const head = Math.min(4.6, outer.eave - 0.4);
      return [high(o[1], 1.2, head - 1.2, head)];
    }));
    all[side] = faces?.[side] ?? row;
  }
  const outline: Vec2[] = [[-half[0], -half[1]], [-half[0], half[1]], [half[0], half[1]], [half[0], -half[1]]];
  return { ...shape, plan: missing ? added(x, z, -th, floor, unionRing(wings) ?? outline, ...volumes) : plan(x, z, -th, floor, ...volumes), faces: all, entry: [main[1] + main[2] / 2, 1.7] };
}
/** The outline of two overlapping wings, going round clockwise on the plan. */
function unionRing(wings: Wing[]): Vec2[] | undefined {
  if (wings.length === 1) { const [l, t, r, b] = wingWalls(wings[0]); return [[l, t], [l, b], [r, b], [r, t]]; }
  // Walk the grid of all edges once and keep its outer boundary.
  const rects = wings.map(wingWalls), us = [...new Set(rects.flatMap(r => [r[0], r[2]]))].sort((a, b) => a - b), vs = [...new Set(rects.flatMap(r => [r[1], r[3]]))].sort((a, b) => a - b);
  const inside = (i: number, j: number) => i >= 0 && j >= 0 && i < us.length - 1 && j < vs.length - 1 && rects.some(([l, t, r, b]) => us[i] >= l && us[i + 1] <= r && vs[j] >= t && vs[j + 1] <= b);
  const next = new Map<string, [number, number]>();
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) {
    if (!inside(i, j)) continue;
    if (!inside(i - 1, j)) next.set(`${i},${j}`, [i, j + 1]);
    if (!inside(i, j + 1)) next.set(`${i},${j + 1}`, [i + 1, j + 1]);
    if (!inside(i + 1, j)) next.set(`${i + 1},${j + 1}`, [i + 1, j]);
    if (!inside(i, j - 1)) next.set(`${i + 1},${j}`, [i, j]);
  }
  const first = [...next.keys()][0], ring: Vec2[] = [];
  let at = first;
  do { const [i, j] = at.split(",").map(Number); ring.push([us[i], vs[j]]); at = next.get(at)!.join(","); } while (at !== first && ring.length < 40);
  return ring.filter((p, i) => { const a = ring[(i + ring.length - 1) % ring.length], b = ring[(i + 1) % ring.length]; return !(a[0] === p[0] && b[0] === p[0] || a[1] === p[1] && b[1] === p[1]); });
}
/** The walls of a wing, without its carport. */
export function wingWalls({ rect: [l, t, r, b], carport }: Wing): [number, number, number, number] {
  const [side, deep] = carport ?? ["N", 0];
  return [side === "W" ? l + deep : l, side === "N" ? t + deep : t, side === "E" ? r - deep : r, side === "S" ? b - deep : b];
}

const low = (rect: Wing["rect"], more: Partial<Wing> = {}): Wing => ({ rect, eave: 2.65, ridge: 4.3, hip: true, ...more });

export const A08_HOMES: Record<string, Home> = {
  // Lester, 342 down to 318
  w219960309: home([827.53, -386.98, -0.0237, 9.5], [8.91, 6.84], [bay(1.1, 3.2), door(5.2), win(7.2, 1.7), garage(10.4, 2.8, -0.7)],
    { front: "W", wall: "red", rest: "red", roof: SLATE, wings: [low([-8.91, -6.84, 4, 3], { hip: false, ridge: 4.7, ridgeAlong: "u" }), low([-0.3, 1.3, 8.91, 6.84], { wall: "tan", eave: 2.5, ridge: 3.6 })], porch: [1, 7.6, 1.5], chimney: [-2, -3], gable: "cream" }),
  w219960308: home([828.77, -372.46, -0.0008, 9.25], [9.68, 5.9], [win(0.8, 2.1), win(3.3, 1.5), door(5.6), bay(7.7, 3.1)],
    { front: "W", wall: "buff", roof: SLATE, wings: [low([-9.68, -5.9, 1.4, 5.9]), { rect: [1.4, -5.9, 9.68, 1.8], eave: 2.7, ridge: 2.7, flat: true }], chimney: [-4.6, -3.4],
      panels: [["W", 0, 5.4, 0.7, 2.62, "cream"], ["W", 0, 11.8, -1.3, 0.7, "stone"]] }),
  // 334: a red storey and a half over the garage beside a stone wing
  w219956333: home([824.36, -356.32, 0.0377, 9.6], [5.46, 7.26], [win(1.3, 3.4, 0.8, 2.2), door(8.5, -0.95), garage(10.7, 3.1, -1), high(7.3, 1.8, 2.2, 3.5), high(10.8, 2.6, 2.2, 3.5)],
    { front: "W", wall: "red", roof: SLATE, wings: [{ rect: [-5.46, -0.7, 5.46, 7.26], eave: 4.1, ridge: 6, hip: true, roof: 0x705248, upper: "timber", split: 1.6 }, low([-3.3, -7.26, 5.46, -0.7], { wall: "stone", eave: 2.6, ridge: 4.1 })],
      faces: { N: [win(2, 1.4), win(5, 1.4)], E: [win(1.4, 1.4, -0.4, 0.6), win(4.6, 1.4, -0.4, 0.6), high(1.4, 1.5, 2.2, 3.4), high(4.6, 1.5, 2.2, 3.4), win(9, 1.3), door(11.4)], S: [win(2.4, 1.3, -0.4, 0.7), win(6.8, 1.3, -0.4, 0.7), high(2.4, 1.5, 2.2, 3.4), high(6.8, 1.5, 2.2, 3.4)] } }),
  w219956332: home([825.97, -340.53, 0.0136, 9.3], [6.86, 6.89], [garage(0.7, 2.7, -0.6), win(4.7, 1.8), door(8.05), bay(10, 3)],
    { front: "W", wall: "buff", roof: SLATE, wings: [low([-6.86, -6.89, 1, 6.89]), low([-3, -2.3, 6.86, 6.89], { ridge: 4.2 })], chimney: [-1.6, -4.4], porch: [7, 6.2, 1.3], garage: 0x93574c,
      panels: [["W", 4.2, 7.5, -1.3, 0.75, "stone"], ["W", 7.5, 9.5, -1.3, 2.62, "red"], ["W", 9.5, 13.5, -1.3, 0.68, "stone"]] }),
  // 326: a white storey raised through the middle of the roof
  w219956331: home([825.84, -326, 0.016, 9.5], [7, 5.83], [win(0.8, 2.6), door(4.25), win(6.3, 1.8), bay(8.7, 2.2)],
    { front: "W", wall: "buff", roof: BROWN, wings: [low([-7, -5.83, 7, 5.83]), { rect: [-1.6, -3.3, 4.4, 3.3], eave: 5.3, ridge: 6.3, ridgeAlong: "v", upper: "white", split: 2.6 }],
      faces: { N: [win(3, 1.2), win(7, 1.2), win(10, 1.2)], S: [win(3, 1.2), win(7, 1.2), win(10, 1.2)], E: [win(1.2, 1.7), door(5.4), win(8.4, 1.7)] },
      panels: [["W", 0, 3.75, 0.5, 2.62, "cream"], ["W", 3.75, 5.7, -1.3, 2.62, "red"], ["W", 5.7, 11.66, 0.5, 2.62, "cream"]] }),
  w219956330: home([826.6, -308.12, -0.0065, 9.6], [5.91, 6.39], [bay(1, 2.9), door(7.05), win(8.6, 1.2), win(10.4, 1.7)],
    { front: "W", wall: "buff", roof: BROWN, wings: [low([-5.91, -1.8, 5.91, 6.39]), low([-3.1, -6.39, 5.91, 1], { ridge: 4.2 })], porch: [5, 5, 1.4], chimney: [2, 3.6] }),
  w219956329: home([827.93, -291.99, 0.0246, 9.65], [6.67, 5.79], [win(0.8, 1.8), win(3.2, 3.2), door(7.1), win(9.2, 1.4), high(1.2, 1.1), high(4.4, 2.4), high(9.2, 1.1)],
    { front: "W", wall: "buff", roof: BROWN, wings: [{ rect: [-6.67, -5.79, 6.67, 5.79], eave: 5.3, ridge: 7.7, hip: true, upper: "white" }],
      panels: [["W", 6.7, 11.58, -1.3, 0.7, "stone"], ["N", 0, 13.34, -1.4, 0, "red"], ["S", 0, 13.34, -1.4, 0, "red"]] }),
  // Columbia
  w219960310: home([861.53, -417.87, -0.0245, 10.1], [6.37, 6.71], [garage(0.7), win(4.5, 1.6), door(6.6), bay(8.5, 3.2)],
    { front: "N", wall: "tan", rest: "red", roof: BROWN, wings: [low([-6.37, -6.71, 1.9, 6.71]), low([-2, -6.71, 6.37, 0.7])], gablets: [[5.2, 3.6]], chimney: [2.2, -1.6] }),
  w219960311: home([876.26, -417.29, -0.0202, 10.45], [6.25, 7.05], [garage(0.6), win(4.4, 1.3, 1.3, 2.1), door(6.4), bay(8.6, 3.2)],
    { front: "N", wall: "red", roof: BROWN, wings: [low([-6.25, -7.05, 2.6, 7.05]), low([-2, -7.05, 6.25, 0.6])], chimney: [-1.4, -2.4],
      panels: [["N", 3.95, 6.2, 0.75, 2.62, "white"], ["N", 3.95, 6.2, -0.3, 0.75, "tan"], ["N", 7.7, 12.5, -0.3, 0.68, "tan"]] }),
  w219960312: home([888.7, -415.95, -0.0418, 10.8], [3.71, 9.44], [win(0.8, 1.2), door(2.9), bay(4.4, 2.3)],
    { front: "N", wall: "tan", rest: "red", roof: SLATE, wings: [low([-3.71, -9.44, 3.71, 9.44])], gablets: [[2, 3.4]], chimney: [0.8, -1], faces: { E: [win(2, 1.4), win(5.6, 1.4), door(8.8), win(11.6, 1.4), win(15.2, 1.4)], W: [win(2, 1.4), win(5.6, 1.4), win(9.4, 1.4), door(12.4), win(15.2, 1.4)] } }),
  "a08-344": home([937, -421.6, 0, 11.95], [7, 8], [bay(1.3, 3), door(5.6), win(9, 3.6, 1, 2.1), win(13.4, 1.4, 1, 2.1)],
    { added: true, front: "W", wall: "red", roof: BROWN, wings: [low([-7, -0.8, 4.3, 8]), low([-2.8, -8, 7, 1.2])], chimney: [1, 1.4], panels: [["W", 0, 8.7, -1.2, 0.68, "stone"], ["W", 9.2, 15.9, -1.2, 0.68, "tan"], ["N", 2.9, 7, -1.2, 2.62, "tan"]], faces: { N: [garage(3.5, 2.9, -0.25), win(7.2, 1.2)], S: [win(1.6, 1.5), win(4.6, 1.5), win(7.6, 1.5)] } }),
  // 113: the garage at the east end shows in Street View but not in Hanzpo
  "a08-113": home([957.5, -420.5, 0, 12.8], [7.75, 5.75], [garage(0.6, 2.7, -0.6), win(4.5, 1.4), win(7, 1.4), bay(9.1, 2.6), door(12.4), win(14.6, 1.4), win(17, 1.4)],
    { added: true, front: "N", wall: "red", rest: "red", roof: BROWN, wings: [low([-7.75, -4.6, 7.75, 4.9]), low([7.6, -4.2, 11.5, 2.6], { wall: "tan", eave: 2.45, ridge: 3.4 })], chimney: [1.6, 0.6], porch: [8.6, 5, 1.7], garage: 0x8a5548 }),
  "a08-349": home([984.5, -422.4, 0, 13.4], [9.1, 6.8], [win(1.5, 0.9), win(5.6, 0.9), win(7.5, 0.9), door(9.6), garage(12, 5.2, -0.5)],
    { added: true, front: "N", wall: "red", rest: "red", roof: BROWN, garage: 0x55636a, panels: [["N", 1.35, 6.65, 0.9, 2.25, "white"]], wings: [low([-6.1, -5.8, 9.1, 6.2]), low([-9.1, -7.4, 0.4, 1.2], { ridge: 4, wall: "buff" })], chimney: [3, -1], faces: { E: [win(2, 1.6), win(5.4, 2.6), win(9.4, 1.4)] } }),
  "a08-343": home([986.8, -403.2, 0, 13.25], [5.6, 8.5], [garage(0.8, 2.9, -0.55), win(4.5, 2.8, 1.1, 2.1), door(9.5), bay(12.2, 3.6)],
    { added: true, front: "E", wall: "buff", roof: ASH, wings: [low([-5.6, -8.4, 3.9, 8.6], { hip: false, ridge: 4.5 }), low([-1, -8.4, 5.6, -2.4], { hip: false, ridge: 3.9, ridgeAlong: "u" })] }),
  // Batavia, west side. 335 shows its broad low gable to the street
  w219960319: home([883.58, -386.18, -0.0138, 10.75], [9.04, 9.49], [bay(0.7, 3.3), door(4.5), bay(6, 3.3)],
    { front: "E", wall: "buff", roof: RUST, wings: [low([-7.6, -4.6, 8.4, 5.6], { hip: false, eave: 2.7, ridge: 4.1, ridgeAlong: "u" }), low([-9.04, -9.49, -2, -2], { eave: 2.5, ridge: 3.4 })], chimney: [-1, 1.6], faces: { N: [win(1.4, 1.4), door(4.2), win(12, 1.4)], W: [win(2, 1.5), win(6, 1.5), win(11, 1.5)] } }),
  w219960318: home([884.06, -371.7, 0.004, 10.65], [6.67, 6.33], [bay(1, 3.2), door(5.6), garage(9.3, 2.8, -0.45), high(9.4, 2.4, 2.8, 3.9)],
    { front: "E", wall: "tan", roof: RUST, wings: [{ rect: [-6.67, -6.33, 1.6, 6.33], eave: 4.3, ridge: 5.9, upper: "cream", split: 2, ridgeAlong: "v" }, low([-1, -2.3, 6.67, 6.33], { ridge: 4 })] }),
  w219960317: home([886.42, -354.34, 0.0231, 10.25], [6.43, 5.99], [win(0.7, 3.2, 0.7, 2.2), win(4.3, 3.2, 0.7, 2.2), door(8.2)],
    { front: "E", wall: "cream", roof: ASH, wings: [low([-6.43, -3.9, 6.43, 5.99], { hip: false, ridge: 3.6, ridgeAlong: "u" }), { rect: [1.1, -6.2, 6.43, -3.9], eave: 2.45, ridge: 2.6, carport: ["E", 5.2] }], faces: { N: [win(8, 1.2, 1.2), win(10.4, 1.2, 1.2)], S: [win(2, 1.6), win(6, 1.6), win(10, 1.6)], W: [win(2.9, 1.5), win(5.2, 1.3), door(7.2), win(9.4, 1.3)] } }),
  // 323: a red metal roof with solar panels
  w219960316: home([885.96, -328.66, -0.0013, 10.25], [4.92, 9.13], [win(0.9, 1.8), win(3.6, 1.8), door(6.4), win(8.6, 2), garage(13.8, 2.8, -0.45), high(1, 1.6), high(4, 1.6), high(7, 1.6), high(9.8, 1.4), high(14.2, 1.8)],
    { front: "E", wall: "brown", roof: 0xc23a33, wings: [{ rect: [-4.92, -9.13, 2.3, 9.13], eave: 5.2, ridge: 7.4, hip: true, upper: "timber" }, { rect: [-2, -2.7, 4.92, 9.13], eave: 5.2, ridge: 7.3, hip: true, upper: "timber" }] }),
  w219956324: home([885.07, -308.15, 0.1018, 10.2], [4.45, 6.64], [bay(0.8, 3), door(4.6), garage(8.6), high(8.6, 2.6, 3, 4.1)],
    { front: "E", wall: "brown", roof: RUST, wings: [{ rect: [-4.45, -6.64, 4.45, 0], eave: 4.5, ridge: 6, upper: "cream", split: 2.2, ridgeAlong: "u" }, low([-4.45, -0.6, 4.45, 6.64], { ridge: 4 })] }),
  w219956323: home([875.46, -292.11, 0.0498, 10.3], [6.23, 7.01], [bay(1.2, 2.8), door(5.2), garage(10, 3.2, -0.45), high(1.4, 1.3), high(4.4, 1.3), high(7.4, 1.3), high(11, 1.3)],
    { front: "E", wall: "white", roof: ASH, wings: [{ rect: [-6.23, -7.01, 3, 7.01], eave: 5.1, ridge: 7, ridgeAlong: "v" }, low([0, -2.3, 6.23, 7.01], { hip: false, eave: 2.6, ridge: 3.3, ridgeAlong: "v" })] }),
  w219956322: home([877.29, -271.82, -0.457, 10.35], [7.52, 8.64], [win(1.2, 2), win(4.4, 2), door(7.6), bay(9.4, 2.8), garage(13, 3.2, -0.35)],
    { front: "E", wall: "brown", roof: ASH, wings: [low([-5, -8.64, 7.52, 8.64], { ridge: 4.1 }), low([-7.52, -5.2, 2, 4], { ridge: 3.8 })] }),
  // Batavia, east side. 340 has one long roof falling to the garage
  w219960322: home([937.64, -402.97, -0.0147, 11.75], [4.26, 8.66], [win(1.2, 2, 2.2, 3.3), win(4.6, 2, 2.2, 3.3), win(1.2, 2, -0.35, 0.3), win(4.6, 2, -0.35, 0.3), door(9.4), win(11, 1.6, 0.7, 2), garage(13.9, 3, -0.6)],
    { front: "W", wall: "white", roof: ASH, wings: [{ rect: [-4.26, -8.66, 4.26, 8.66], eave: 2.2, ridge: 5.2, skew: [-4.2, 4, 2.2] }], chimney: [0.6, 1.6], faces: { N: [win(1.2, 1.7, 2, 3), win(4.8, 1.7, 2, 3)], S: [win(1.6, 1.8, 0.9, 1.7)], E: [win(5.6, 2, 0.8, 1.8), door(8.6), win(11, 1.8, 2.2, 3.3), win(14, 1.8, 2.2, 3.3)] } }),
  w219960321: home([937.05, -385.27, 0.0263, 11.25], [5.54, 5.54], [win(0.8, 1.5, 0.6, 1.7), door(3.6, -0.1), garage(6.6, 2.8, -0.35), high(0.8, 1.6, 2.8, 3.9), high(4.6, 1.6, 2.8, 3.9), high(8.2, 1.6, 2.8, 3.9)],
    { front: "W", wall: "tan", roof: ASH, wings: [{ rect: [-5.54, -5.54, 5.54, 5.54], eave: 4.3, ridge: 6, hip: true, upper: "cream", split: 2.2 }] }),
  w219960320: home([939.6, -369.74, 0.017, 10.95], [8.65, 6.64], [bay(0.8, 2.6), door(4.4), win(6.4, 2), garage(10.2, 2.9, -0.35)],
    { front: "W", wall: "tan", roof: RUST, wings: [low([-8.65, -6.64, 8.65, 3], { hip: false, eave: 2.7, ridge: 5.8, ridgeAlong: "v" }), low([-1, -1, 8.65, 6.64], { hip: false, ridge: 4.6, ridgeAlong: "u" })] }),
  w219960314: home([937.98, -353.88, -0.0254, 10.75], [6.54, 6.48], [win(0.9, 2.2, 0.6, 1.8), door(4.4, -0.05), garage(8.3, 3.4, -0.35), high(1, 2.1, 2.8, 3.9), high(5, 1.5, 2.8, 3.9), high(8.8, 2.8, 2.8, 3.9)],
    { front: "W", wall: "tan", roof: 0x94694c, wings: [{ rect: [-6.54, -6.48, 3.2, 6.48], eave: 4.3, ridge: 5.9, hip: true, upper: "timber", split: 2.2 }, { rect: [-1, -6.48, 6.54, 0.2], eave: 4.3, ridge: 5.8, hip: true, upper: "timber", split: 2.2 }] }),
  w219956325: home([937.84, -337.46, -0.0103, 11.1], [4.59, 6.16], [win(1, 2.2, 1, 2.1), door(5.2), win(7.8, 2.6, 1, 2.1), win(1.2, 1.8, -0.7, -0.15), win(8.2, 1.8, -0.7, -0.15)],
    { front: "W", wall: "cream", roof: 0x4f6b5c, wings: [low([-4.59, -6.16, 4.59, 6.16])] }),
  // The empty homes beside 316 Batavia, boarded up behind a wire fence: two on Batavia and three on Albert
  "a08-empty-1": home([937, -321.3, 0, 10.35], [5, 6.5], [win(1, 2.2), win(3.7, 1), door(5.4), garage(8.5, 3, -0.4), high(1.2, 2.2, 3.4, 4.4), high(5.8, 2.2, 3.4, 4.4)],
    { added: true, front: "W", wall: "red", roof: BROWN, boarded: true, wings: [{ rect: [-3.4, -6, 5, 3.6], eave: 4.9, ridge: 6.5, upper: "cream", split: 2.8, ridgeAlong: "v" }, low([-5, -6.5, 4.6, 6.5], { hip: false, ridge: 3.9, ridgeAlong: "v" })], chimney: [2.4, -3], porch: [0.6, 7.4, 1.3] }),
  "a08-empty-2": home([937, -307, 0, 10.35], [5, 6.5], [win(0.9, 2), win(3.4, 1.2), door(5), win(6.6, 1.8), garage(9.2, 3, -0.4)],
    { added: true, front: "W", wall: "red", roof: BROWN, boarded: true, wings: [low([-5, -6.5, 5, 6.5], { hip: false, ridge: 4.7, ridgeAlong: "v" })], porch: [0.5, 8, 1.4] }),
  "a08-empty-3": home([984.9, -305.9, 0, 12.15], [5.1, 6.5], [win(1.7, 2.7, 1, 2.2), door(6), win(8.7, 2.9, 0.75, 2.2)],
    { added: true, front: "E", wall: "red", roof: SLATE, boarded: true, wings: [low([-5.1, -6.5, 3.6, 6.5], { hip: false, ridge: 4.7, ridgeAlong: "v" }), low([-1, -6.5, 5.1, -0.6], { hip: false, ridge: 4.1, ridgeAlong: "u", gable: "white" })] }),
  "a08-empty-4": home([984.9, -325.2, 0, 12.2], [5.1, 9.6], [win(1.6, 3, 0.75, 2.2), door(5.9), win(8.2, 2, 1, 2.2), win(11.6, 3, 1, 2.2), garage(15.9, 2.7, -0.45)],
    { added: true, front: "E", wall: "red", roof: SLATE, boarded: true, wings: [low([-5.1, -5.8, 4.2, 9.6], { hip: false, ridge: 4.8, ridgeAlong: "v" }), low([-1, 2, 5.1, 9.6], { hip: false, ridge: 4.3, ridgeAlong: "u", gable: "white" }), low([-3, -9.6, 3.4, -5.6], { hip: false, eave: 2.4, ridge: 3.6, ridgeAlong: "v" })], chimney: [-0.6, 8.6] }),
  "a08-empty-5": home([984.9, -346.8, 0, 12.5], [5.1, 10.5], [win(1.4, 2.2, 1, 2.2), garage(5, 3.1, -0.45), door(12), win(13.4, 1.2, 1, 2.2), win(16.2, 3, 0.8, 2.2)],
    { added: true, front: "E", wall: "yellow", roof: BROWN, boarded: true, wings: [low([-5.1, -10.5, 3.2, 10.5], { ridge: 4.5 }), low([-1, 1.5, 5.1, 10.5], { hip: false, ridge: 4.2, ridgeAlong: "u", gable: "cream" }), low([-1, -10.5, 4.6, -5], { hip: false, ridge: 3.9, ridgeAlong: "u", gable: "cream" })], chimney: [0.4, 3], porch: [9.4, 5.6, 1.4] }),
  // Albert, west side
  w219960325: home([986.91, -383.34, -0.0153, 12.95], [6.12, 6.62], [win(0.8, 1.6), door(3.6), bay(6.3, 3.2), win(10.6, 1.7)],
    { front: "E", wall: "buff", roof: ASH, wings: [low([-6.12, -6.62, 3.8, 6.62]), low([-2, -6.62, 6.12, 1.3])] }),
  w219960324: home([987.23, -366.29, 0.0026, 12.9], [4.99, 7.81], [win(0.9, 2), win(4.2, 2.4, 1.1, 2.1), door(7.4), win(9, 1.4), garage(11.6, 3, -0.3)],
    { front: "E", wall: "red", roof: ASH, wings: [low([-4.99, -7.81, 4.99, 7.81])], porch: [6.8, 4, 1.2] }),
  w219960333: home([988.57, -256.5, 0.0039, 12.9], [5.19, 5.56], [win(1.1, 2.1), door(4.4), bay(6.6, 3.2)],
    { front: "E", wall: "yellow", roof: SLATE, wings: [low([-5.19, -5.56, 5.19, 5.56])], chimney: [1.6, -1.2] }),
  w219960334: home([986.94, -240.78, -0.0154, 13.05], [4.22, 5.72], [win(0.9, 1.5), bay(4, 3.8), door(8.8)],
    { front: "E", wall: "red", roof: RUST, wings: [low([-4.22, -5.72, 4.22, 5.72], { hip: false, ridge: 4.9 })], gablets: [[3.4, 5]], chimney: [3.1, 2.9] }),
  w219960335: home([990.11, -222.9, 0.009, 13.3], [4.34, 5.27], [door(1.5), bay(4, 2.8), win(8, 1.5)],
    { front: "E", wall: "red", roof: ASH, wings: [low([-4.34, -5.27, 4.34, 5.27], { hip: false, ridge: 4.8 })], gablets: [[3.6, 3.6]], porch: [0.8, 2.4, 1.3] }),
  // 285: a storey and a half with its gable to Hickory and a flat garage beside it
  w219960315: home([988.34, -205.96, -0.0611, 12.9], [4.85, 4.68], [garage(0.6, 2.6, -0.45), win(5.2, 1.1, 0.8, 2.1), door(8.3), win(11, 1.2, 0.8, 2.1), high(6.4, 1.1, 3.3, 4.6), high(8.4, 0.85, 3, 4.9)],
    { front: "S", wall: "red", roof: RUST, wings: [{ rect: [-4.85, -4.68, 4.85, 4.68], eave: 2.9, ridge: 6.6, ridgeAlong: "v" }, { rect: [-8.7, -2, -4.85, 4.2], eave: 2.1, ridge: 2.1, flat: true }], faces: { E: [win(1, 1.6), door(4), win(6.4, 1.6)], W: [win(0.7, 1.1), win(5.2, 1, 0.8, 1.7)] } }),
  // Albert, east side, behind the tall spruces
  w219963685: home([1039.84, -333.41, -0.0115, 13.1], [4.32, 4.35], [win(0.7, 1.8), door(3.6), bay(5.3, 2.6)],
    { front: "W", wall: "red", roof: RUST, wings: [low([-4.32, -4.35, 4.32, 4.35], { hip: false, eave: 2.8, ridge: 6.1, ridgeAlong: "v" })] }),
  w219963682: home([1039.98, -317.98, -0.0115, 12.95], [5.24, 5.82], [bay(0.8, 2.8), door(4.8), garage(7.4, 3, -0.35)],
    { front: "W", wall: "yellow", roof: BROWN, wings: [low([-5.24, -5.82, 5.24, 5.82], { ridge: 4.8 })], gablets: [[6.8, 4.2]] }),
  w219963684: home([1040.92, -300.43, 0.0002, 12.75], [5.58, 8.52], [win(1, 1.6), door(4.4), win(6.8, 1.8), bay(11, 3.2), high(1.2, 1.5), high(4.2, 1.5), high(7.2, 1.5), high(11.6, 1.5)],
    { front: "W", wall: "buff", roof: ASH, wings: [{ rect: [-3.3, -8.52, 5.58, 8.52], eave: 5.3, ridge: 7.4, hip: true }, low([-5.58, 1.5, 0, 8.52], { ridge: 3.6 })], chimney: [1.4, 2] }),
  // 342: grey-blue clapboard with a stone porch, up on a terraced mound
  "a08-342": home([1037.4, -396.2, 0, 14.4], [6.4, 4.3], [win(1.1, 1.5), door(4.6), win(6.95, 0.9), high(3.05, 0.65, 3.9, 4.75)],
    { added: true, front: "W", wall: "blue", roof: BROWN, wings: [{ rect: [-5.2, -4.3, 5.2, 4.3], eave: 2.7, ridge: 6.1, ridgeAlong: "u" }, { rect: [-7.2, -0.7, -3, 2.3], eave: 2.6, ridge: 4.6, ridgeAlong: "u", wall: "stone" }] }),
  // Hemlock, west side: split levels from the 1960s with shallow roofs
  w219963676: home([1096.91, -284.67, 0.0098, 10.1], [4.9, 7.53], [garage(0.9, 2.9, -1), win(1.1, 2.4, 1.9, 2.9), door(6.5), win(8.4, 2.4, 0.8, 2.1), win(11.8, 2.2)],
    { front: "E", wall: "red", roof: ASH, wings: [low([-4.9, 1.5, 4.9, 7.53], { hip: false, eave: 3.3, ridge: 4.2, ridgeAlong: "u" }), low([-4.9, -7.53, 4.9, 1.5], { hip: false, eave: 2.6, ridge: 3.6, ridgeAlong: "u" })], porch: [5.8, 2.6, 1.4] }),
  w219963678: home([1095.83, -303.47, 0.0031, 10.15], [7.01, 6.92], [garage(0.9, 2.9, -0.55), door(5.4), high(1, 1.6, 2.7, 3.7), high(4.4, 1.6, 2.7, 3.7), bay(9.6, 3)],
    { front: "E", wall: "tan", roof: ASH, wings: [{ rect: [-2.5, -1.2, 7.01, 6.92], eave: 4.2, ridge: 5.1, ridgeAlong: "u", upper: "timber", split: 2.1 }, low([-7.01, -6.92, 3.4, 0], { hip: false, eave: 2.6, ridge: 3.5, ridgeAlong: "u" })] }),
  w219963679: home([1089.57, -324.21, -0.0707, 10.9], [6.98, 7.29], [garage(0.9, 2.9, -0.55), door(5.4), win(7.2, 2.6), bay(10.8, 2.8)],
    { front: "E", wall: "tan", rest: "yellow", roof: ASH, wings: [low([-1.8, -7.29, 6.98, 7.29], { hip: false, ridge: 3.8, ridgeAlong: "v" }), low([-6.98, -7.29, 0, 2.1], { hip: false, eave: 2.6, ridge: 3.5, ridgeAlong: "u" })], porch: [4.8, 5, 1.2] }),
  "a08-297": home([1137.5, -362, 0.36, 12.1], [7.5, 4.3], [garage(1.1, 2.8, -0.75), win(1.2, 2.6, 1.8, 2.8), door(6.6), bay(8.6, 3), win(12.4, 1.8)],
    { added: true, front: "S", wall: "brown", roof: ASH, wings: [low([-7.5, -4.3, -1.5, 4.3], { hip: false, eave: 3.3, ridge: 4.1, ridgeAlong: "u" }), low([-1.8, -4.3, 7.5, 4.3], { hip: false, eave: 2.5, ridge: 3.4, ridgeAlong: "u" })] }),
  // Hickory
  w219955600: home([859.07, -209.86, -0.0368, 11.3], [6.6, 4.17], [win(1.6, 4.4, 1.2, 2.15), door(7.8), bay(9.6, 3)],
    { front: "S", wall: "buff", roof: SLATE, wings: [low([-6.6, -4.17, 6.6, 4.17], { hip: false, ridge: 4.6 })] }),
  w219955601: home([875.34, -210.46, -0.0249, 11.4], [5.5, 4.69], [bay(0.8, 2.6), win(4.4, 1.1), door(6.2), win(8, 1.9)],
    { front: "S", wall: "red", roof: BROWN, wings: [low([-5.5, -4.69, 5.5, 4.69], { hip: false, ridge: 4.6, ridgeAlong: "u" })], gablets: [[0.2, 4.2]], chimney: [-4.6, -1] }),
  w219955602: home([894.75, -212.04, -0.0132, 11.45], [8.8, 5], [bay(1.4, 2.4), door(6.4), bay(8.6, 2.8), garage(13.9, 3.2)],
    { front: "S", wall: "tan", roof: SLATE, wings: [low([-8.8, -5, 8.8, 3.8]), low([-4.5, -3, 8.8, 5], { ridge: 4.2 })] }),
  w219956312: home([917.55, -212.75, -0.0213, 11.8], [7.7, 6.62], [garage(0.8, 2.9, -0.5), door(4.8), win(8.6, 1.8), win(11.6, 2.8), win(12, 1.8, -0.6, 0.1)],
    { front: "S", wall: "tan", roof: BROWN, wings: [low([-7.7, -6.62, 7.7, 3.6]), low([-0.1, -3, 7.7, 6.62])] }),
  w219956313: home([939.33, -212.35, -0.0223, 12.1], [6.3, 5.82], [win(0.8, 1.8), win(3.2, 1.2), door(5.6), bay(8.2, 3)],
    { front: "S", wall: "red", roof: RUST, wings: [low([-6.3, -5.82, 6.3, 3.3]), low([-1.2, -2, 6.3, 5.82])], gablets: [[7.4, 4.6]], chimney: [4.8, -1] }),
  w219956314: home([955.43, -208.34, -0.0327, 12.6], [4.75, 4.51], [win(0.8, 1.6), door(3.9), bay(5.8, 2.9)],
    { front: "S", wall: "buff", roof: SLATE, wings: [low([-4.75, -4.51, 4.75, 4.51], { hip: false, ridge: 4.4, ridgeAlong: "u" })] }),
  w219963674: home([1165.42, -204.78, -0.0039, 5.6], [3.94, 4.3], [door(4.8), win(6.9, 3.4, 0.9, 2.1)],
    { front: "S", wall: "red", roof: 0x7d6a5b, wings: [{ rect: [-3.94, -4.3, 3.94, 4.3], eave: 2.7, ridge: 6, ridgeAlong: "u" }, { rect: [-7.6, -3.4, -3.94, 3.4], eave: 2.4, ridge: 2.6, carport: ["W", 3.6], ridgeAlong: "v" }], porch: [3.9, 6, 1.2], chimney: [3.4, 0.6] }),
  w219963672: home([1183.36, -204.88, -0.0155, 5], [4.07, 6.49], [win(0.7, 1.6), door(3.2), bay(4.9, 2.6)],
    { front: "S", wall: "brown", roof: 0x55704f, wings: [low([-4.07, -6.49, 4.07, 6.49], { ridge: 4.6 })] }),
  "a08-72": home([1197.9, -204.6, 0.01, 4.7], [5.1, 5.1], [bay(0.8, 2.8), door(4.5), win(6.9, 2.2)],
    { added: true, front: "S", wall: "red", roof: SLATE, wings: [{ rect: [-5.1, -5.1, 5.1, 5.1], eave: 2.8, ridge: 6.6, ridgeAlong: "u" }], chimney: [-4.8, 1.2] }),
};

/** Left end of a side seen from outside, and the wall line nearest the viewer at a point along it. */
export function faceStart(h: Pick<Home, "wings">, face: Face): number {
  const at = (k: number) => h.wings.map(w => w.rect[k]);
  return face === "E" ? Math.max(...at(3)) : face === "W" ? Math.min(...at(1)) : face === "S" ? Math.min(...at(0)) : Math.max(...at(2));
}
export function faceLine(h: Home, face: Face, t: number, y = 0): number {
  const start = faceStart(h, face), along = face === "E" || face === "N" ? start - t : start + t, side = face === "E" || face === "W" ? 1 : 0, k = face === "E" ? 2 : face === "W" ? 0 : face === "S" ? 3 : 1;
  const covers = (w: Wing) => along > wingWalls(w)[side] - 0.01 && along < wingWalls(w)[side + 2] + 0.01;
  // Openings high on a wall belong to the wings that rise that far, up into a gable.
  const lines = h.wings.filter(w => (w.skew ? w.ridge : w.eave) > y + 0.3 && covers(w)), found = (lines.length ? lines : h.wings.filter(covers).length ? h.wings.filter(covers) : h.wings).map(w => wingWalls(w)[k]);
  return face === "E" || face === "S" ? Math.max(...found) : Math.min(...found);
}
const OUT: Record<Face, Vec2> = { E: [1, 0], W: [-1, 0], S: [0, 1], N: [0, -1] };
/** A point in front of a side, in site metres. */
export function facePoint(h: Home, face: Face, t: number, out: number): Vec2 {
  const start = faceStart(h, face), line = faceLine(h, face, t), [x, z] = OUT[face], along = face === "E" || face === "N" ? start - t : start + t;
  return plotPoint(h.plan.plot, x ? line + x * out : along, z ? line + z * out : along);
}

/** Garages and sheds as [x, z, half width, half depth, height, side of the door, wall, floor, roof]. */
export const A08_SHEDS: Record<string, [number, number, number, number, number, Face, Skin, number, number]> = {
  w767464774: [930.84, -228.28, 4.22, 5.31, 2.6, "S", "white", 10.75, BROWN],
  "a08-shed-322": [846.8, -315, 4.3, 2.2, 2.4, "S", "white", 8.75, ASH], "a08-shed-326": [834.9, -330.1, 1.7, 2, 2.1, "S", "timber", 9.1, 0xa63b30],
  "a08-shed-323": [878.6, -335.6, 1.6, 4.8, 2.3, "W", "timber", 9.95, 0xc23a33], "a08-shed-yard": [866.2, -326.2, 1.5, 1.9, 2, "E", "timber", 9.1, 0xa63b30],
  "a08-shed-289": [991.6, -231.9, 1.9, 1.9, 2.3, "E", "white", 13.05, ASH], "a08-shed-72": [1192.7, -216.7, 2.1, 5.2, 2.5, "S", "white", 4.75, SLATE],
};
export const shedPlan = (id: string): Plan => {
  const [x, z, u, v, h, , , floor] = A08_SHEDS[id], outline: Vec2[] = [[-u, -v], [-u, v], [u, v], [u, -v]];
  return { ...added(x, z, 0.012, floor, outline, [-u, -v, u, v, -1.2, h + 0.5]), mapped: id.startsWith("w") };
};
export const A08_PLANS: Record<string, Plan> = {
  ...A08_BLOCKS, ...Object.fromEntries(Object.entries(A08_HOMES).map(([id, h]) => [id, h.plan])), ...Object.fromEntries(Object.keys(A08_SHEDS).map(id => [id, shedPlan(id)])),
};
export const A08_BUILDINGS = new Set(Object.keys(A08_PLANS));
