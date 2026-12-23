import type { Vec2 } from "@wc/shared";

// Transit Plaza Road axis (origin at west end of bus bays, +u toward Phillip St ENE, +v toward NNW)
const TPR_OX = 137.4, TPR_ON = 365.0;
export const TPR_UX = 0.8841, TPR_UN = 0.4672;
const TPR_VX = -0.4672, TPR_VN = 0.8841;
export const TPR_YAW = Math.atan2(TPR_UN, TPR_UX); // ~0.486 rad (~27.85 deg CCW from East)

export function tprToEN(u: number, v: number): Vec2 {
  return [TPR_OX + u * TPR_UX + v * TPR_VX, TPR_ON + u * TPR_UN + v * TPR_VN];
}

export function enToTpr(e: number, n: number): Vec2 {
  const de = e - TPR_OX, dn = n - TPR_ON;
  return [de * TPR_UX + dn * TPR_UN, de * TPR_VX + dn * TPR_VN];
}

// Keep a verge between each boarding deck and the cycle track. Both banks
// share the same road level, with room to blend into the four adjacent lots.
export const platformEdge = 9.4;
export const platformBays = [
  { u0: -6, u1: 77.8, side: 1 }, { u0: 15, u1: 77.8, side: -1 },
  { u0: 122.8, u1: 206.4, side: 1 }, { u0: 122.8, u1: 206.4, side: -1 },
];
export const stationBounds = [
  tprToEN(-11, 14), tprToEN(214, 14), tprToEN(214, -14), tprToEN(-11, -14),
];

export interface ParkedBus { e: number; n: number; yaw: number; len: number; wid: number; livery: "grt" | "go"; }
const cityBus = (u: number, v: number): ParkedBus => {
  const [e, n] = tprToEN(u, v);
  return { e, n, yaw: v < 0 ? TPR_YAW : TPR_YAW + Math.PI, len: 12.1, wid: 2.55, livery: "grt" };
};
// The straight part of the layover lane north of the station, heading for the plaza road.
const LAYOVER: [Vec2, Vec2] = [[194.5, 472.1], [211.7, 437.2]];
/** A GO coach `along` metres down that lane, pulled toward its right-hand kerb. */
const coach = (along: number): ParkedBus => {
  const [[x, y], [u, v]] = LAYOVER, len = Math.hypot(u - x, v - y), dx = (u - x) / len, dy = (v - y) / len;
  return { e: x + dx * along + dy * 0.7, n: y + dy * along - dx * 0.7, yaw: Math.atan2(dy, dx), len: 13.4, wid: 2.55, livery: "go" };
};
/** Three city buses at their bays and two GO coaches laying over. */
export const parkedBuses: ParkedBus[] = [cityBus(185, -2.45), cityBus(56, 2.45), cityBus(45, -2.45), coach(26), coach(9)];

// University of Waterloo Station Bus Terminus (Transit Plaza) OSM building IDs
export const CANOPY_IDS = new Set<string>([
  "w1035250376", // West-North-West bay canopy
  "w1035250377", // West-North-East bay canopy
  "w1035250378", // West-South long bay canopy (~61 m)
  "w1035250380", // East-North-West bay canopy
  "w1035250381", // East-North-East bay canopy
  "w1035250382", // East-South-East bay canopy
  "w1035250383", // East-South-West bay canopy (front of AVRIL)
]);
