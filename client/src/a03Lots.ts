import type { Vec2 } from "@wc/shared";
import type { BayRow } from "./a02Lots";
import { toSite } from "./a05Site";

// Parking around East Campus 1, 3 and 5. The rows beside EC5 and the angled
// bays south of it follow the reference's own paint. It paints no bays in the
// EC1 and EC3 lots, so those follow the rows seen from Columbia and Phillip.

const PITCH = 2.76, DEEP = 5.2;

/** Bays along a line in local metres, on its left (`side` 1) or right (-1). */
const bank = (a: Vec2, b: Vec2, side: 1 | -1, extra: Partial<BayRow> = {}): BayRow => {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, bays = Math.floor(len / PITCH), slack = (len - bays * PITCH) / 2;
  const at = (s: number, d: number): Vec2 => toSite(a[0] + ux * s - uy * d * side, a[1] + uy * s + ux * d * side);
  const first = at(slack, 0.35), last = at(len - slack, 0.35), foot = at(slack, 0.35 + DEEP);
  return { first, last, bays, depth: [foot[0] - first[0], foot[1] - first[1]], ...extra };
};
const pair = (a: Vec2, b: Vec2): BayRow[] => [1, -1].map(side => {
  const row = bank(a, b, side as 1 | -1), back = Math.hypot(...row.depth), [x, z] = [row.depth[0] / back * 0.35, row.depth[1] / back * 0.35];
  return { ...row, first: [row.first[0] - x, row.first[1] - z], last: [row.last[0] - x, row.last[1] - z] };
});
/** EC1's own frame, in the drawing units of its plan. */
export const ec1Court = (u: number, v: number): Vec2 => {
  const a = -0.795, s = (u - 775) * 0.0809, t = (v - 388) * 0.0809;
  return [527.12 + Math.cos(a) * s + Math.sin(a) * t, -383.37 - Math.sin(a) * s + Math.cos(a) * t];
};
const court = (from: number, to: number, bays: number, extra: Partial<BayRow>): BayRow => {
  const first = ec1Court(from, 40), last = ec1Court(to, 40), head = ec1Court(from, -30);
  return { first, last, bays, depth: [head[0] - first[0], head[1] - first[1]], ...extra };
};
const angled = (first: Vec2, last: Vec2, extra: Partial<BayRow> = {}): BayRow => ({ first, last, bays: 5, depth: [3.45, 3.36], ...extra });

export const A03_ROWS: BayRow[] = [
  // West and north of EC5
  { first: [440.68, -352.69], last: [440.68, -327.76], bays: 9, depth: [-5.7, -0.05] },
  { first: [443.17, -357.1], last: [457.37, -357.1], bays: 5, depth: [0.03, -5.26] }, { first: [461.78, -357], last: [470.03, -357], bays: 3, depth: [0.03, -5.3] },
  // Angled bays on the two islands east of EC2
  angled([394.24, -293.5], [404.77, -303.71], { reserved: [0], hatched: [1] }), angled([400.33, -286.18], [411, -296.24]), angled([406.57, -272.72], [416.11, -282.29], { reserved: [0, 2], hatched: [1] }),
  // EC1's accessible bays, either side of the walk to the flags
  court(658, 758, 5, { reserved: [0, 1, 3, 4], hatched: [2] }), court(806, 906, 5, { reserved: [0, 1, 3, 4], hatched: [2] }),
  // Along Columbia and Phillip
  bank([231.61, 690.3], [104.81, 628.82], 1), bank([307.48, 561.68], [281.08, 614.74], 1), bank([281.08, 614.74], [245.35, 686.53], 1),
  // West court of EC1, then the lot to its south-east
  bank([128.69, 578.46], [168.21, 596.72], 1), bank([172.65, 606.16], [152.79, 644.77], 1), ...pair([112.5, 611.5], [147.5, 628.8]), ...pair([117, 594], [155.5, 612.6]),
  ...pair([286.5, 555.5], [270, 590.5]), bank([271.3, 544.6], [255.6, 577.5], -1),
  // EC3
  bank([77.59, 616.43], [26.84, 590.5], 1), bank([43.95, 540.12], [63.38, 489.73], 1), bank([63.38, 489.73], [130.66, 518.23], 1), bank([130.66, 518.23], [117.9, 547.6], 1),
  ...pair([69, 511.8], [116, 532.6]),
];
export const A03_MARKED_LOTS = new Set(["w155739097", "w155739099", "w175813660", "w421341060", "w421341061", "w421341063"]);
