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

export const southPlatformEdge = -10.85;
