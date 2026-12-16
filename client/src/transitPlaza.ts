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
