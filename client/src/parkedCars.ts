import type { Vec2 } from "@wc/shared";

/** Share of the bays in every parking lot that hold a car. */
export const LOT_FILL = 0.3;

/** A bay that could hold a car. `park` returns false if the car does not fit after all. */
export interface OpenBay { at: Vec2; park: () => boolean | void }

/** Bays and cars per lot, for the scene checks. */
export const lotFills = new Map<string, { bays: number; cars: number }>();

/** Scattered order for the bays of a lot. It depends on the place alone. */
export function bayOrder([e, n]: Vec2): number {
  let h = Math.imul(Math.round(e * 4), 0x9e3779b1) ^ Math.imul(Math.round(n * 4), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Park cars in LOT_FILL of a lot's bays. `total` counts the painted bays, if some of them must stay empty. */
export function fillLot(lot: string, bays: OpenBay[], total = bays.length): void {
  const goal = Math.round(total * LOT_FILL);
  let cars = 0;
  for (const bay of [...bays].sort((a, b) => bayOrder(a.at) - bayOrder(b.at))) {
    if (cars >= goal) break;
    if (bay.park() !== false) cars++;
  }
  const sum = lotFills.get(lot) ?? { bays: 0, cars: 0 };
  lotFills.set(lot, { bays: sum.bays + total, cars: sum.cars + cars });
}
