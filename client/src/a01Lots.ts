import { fillLot } from "./parkedCars";
import type { ParkingLot, Vec2 } from "@wc/shared";
import { pointInRing } from "./pavement";

// UW Place parking, measured against the Hanzpo campus (hanzpo/waterloo 6ced499)
// and placed on this map with the A01 buildings as control points. Street View
// from October 2020 shows the same rows behind Millar, beside Beck and along the
// east drive. Everything here is local east/north in metres.

/** Asphalt outlines, counter-clockwise. Neighbouring outlines share their edges. */
export const A01_LOTS: Record<string, Vec2[]> = {
  // Return lane behind Wilmot
  "uwp-commons": [
    [576.77, 18.44], [575.63, 19.87], [576.13, 24.92], [582.17, 29.95], [584.1, 33.33], [591.74, 41.65], [590.48, 44.74],
    [590.13, 45.59], [586.81, 50.77], [580.59, 45.89], [576.77, 43.1], [554.9, 25.75], [555.23, 25.33], [550.62, 21.68],
    [553.37, 16.85], [533.5, 1.13], [537.51, -3.9], [548.41, 4.85], [555.19, 9.3], [565.84, 16.95], [569.49, 18.17],
    [572.95, 15.42],
  ],
  // Central drive
  "w145078996": [
    [542.89, 94.07], [558.76, 73.74], [555.02, 70.83], [576.77, 43.1], [580.59, 45.89], [586.81, 50.77], [549.28, 98.73],
    [535.52, 117.99], [528.8, 113.11],
  ],
  // Grand Commons and the ramp up to Beck
  "w145079010": [
    [591.74, 41.65], [584.1, 33.33], [593.02, 40.38], [595.79, 41.33], [599.86, 40.58], [604.28, 35.26], [609.08, 37.06],
    [615.59, 29.05], [622.12, 34.22], [621.9, 34.49], [645.62, 53.25], [646.88, 51.66], [642.48, 48.18], [653.64, 34.12],
    [663.25, 41.49], [650.65, 57.23], [656.51, 61.86], [660.31, 60.83], [689.21, 43.88], [696.92, 37.83], [701.3, 32.7],
    [708.12, 38.09], [693.42, 50.14], [663.99, 69.92], [660.11, 74.31], [650.02, 86.87], [646.13, 83.79], [647.1, 80.05],
    [645.84, 77.83], [611.5, 50.68], [615, 46.28], [606.9, 39.87], [603.05, 44.19], [599.75, 46.29], [596.06, 47.27],
    [592.79, 46.56], [590.48, 44.74],
  ],
  // Beck aisle and the northeast court
  "w145079005": [
    [684.65, 19.53], [684.54, 19.67], [676.41, 13.2], [684.61, 2.91], [682.81, 1.48], [686.22, -2.8], [731.17, 32.74],
    [729.12, 35.32], [729.69, 37.07], [765.15, 65.12], [769.96, 59.08], [777.09, 64.62], [775.82, 66.22], [775.78, 67.97],
    [787.71, 77.41], [785.23, 81], [784.11, 82.4], [787.73, 85.27], [788.73, 84.88], [790.02, 84.79], [799.53, 92.31],
    [777.14, 120.42], [773.45, 121.79], [768.94, 122.15], [761.48, 119.38], [751.32, 113.16], [736.58, 105.63], [705.84, 88.56],
    [731.38, 56.49], [708.12, 38.09], [701.3, 32.7],
  ],
  // Woolwich east drive
  "w145079002": [
    [785.23, 81], [823.07, 33.48], [822.89, 31.45], [810.51, 21.65], [821.45, 7.9], [826.26, 11.7], [830.37, 13], [837.77, 18.86],
    [840.77, 19.91], [842.19, 19.97], [847.3, 23.39], [845.99, 25.87], [846.47, 27.45], [849.36, 29.74], [799.53, 92.31],
    [790.02, 84.79],
  ],
  // Gallery row and south drive
  "w1585218833": [
    [684.61, 2.91], [676.41, 13.2], [670.8, 8.73], [667.49, 12.87], [657.08, 4.66], [679.79, -23.85], [684.28, -20.31],
    [711.77, -54.83], [711.48, -57.94], [705.24, -62.88], [708.66, -67.17], [713.79, -63.11], [716.96, -63.12], [718.39, -64.91],
    [720.59, -67.67], [726.42, -63.05], [727.13, -62.48], [725.31, -61.48], [687.67, -14.22], [687.2, -13.24], [683.28, -8.31],
    [681.21, -5.71], [680.54, -3.97], [680.13, -2.07], [681.05, 0.09], [682.81, 1.48],
  ],
  // Double row south of Beck
  "w145078994": [
    [687.2, -13.24], [689.48, -12.57], [690.56, -12.84], [727.89, -59.72], [728.41, -61.47], [727.13, -62.48], [726.42, -63.05],
    [733.34, -71.74], [733.48, -69.35], [735.31, -66.72], [741.81, -61.58], [742.81, -59.48], [741.57, -44.07], [702.98, 4.39],
    [700.3, 5.15], [683.28, -8.31],
  ],
  // Seagram return at Waterloo South
  "w145079003": [
    [702.15, -84.87], [700.45, -86.21], [691.18, -98.91], [676.55, -110.48], [672.43, -115.6], [680.74, -115.75], [694.97, -104.51], [697.64, -101.38],
    [705.19, -90.35], [721.7, -77.29], [725.14, -76.15], [727.86, -76.8], [720.59, -67.67], [718.39, -64.91], [698.68, -80.5],
  ],
  // Rail side of Millar and Waterloo
  "w145079014": [
    [614.89, -70.36], [597.39, -65.13], [595.05, -65.2], [588.73, -61.81], [536.35, -21.37], [532.31, -24.35], [581.69, -66.66],
    [588.4, -72.13], [592.73, -73.86], [599.51, -72.63], [595.46, -77.41], [599.8, -81.21], [653.4, -121.83], [656.12, -118.42],
    [657.83, -119.37], [663.95, -114.53], [619.17, -79.02], [616.23, -74.85], [615.2, -70.6],
  ],
  // Wilmot rail lane
  "r5697038": [
    [444.69, 49.1], [441.31, 44.76], [516.29, -13.27], [519.83, -8.72], [524.43, -12.56], [527.44, -8.58], [524.27, -2.32],
    [518.69, 1.99], [519.75, 3.35], [453.09, 54.94], [451.96, 53.5], [449.6, 55.32], [448.28, 57.25], [447.97, 59.21],
    [439.94, 55.09], [441.21, 52.66],
  ],
  // Laurel row and the University loop
  "w145079008": [
    [443.28, 69.21], [446.47, 66.38], [447.41, 66.44], [451.72, 63.13], [466.3, 81.99], [462.02, 85.28], [464.73, 88.77],
    [472.14, 96.89], [479.75, 102.91], [487.57, 110.61], [495.7, 116.29], [498.88, 111.76], [516.24, 123.94], [513.55, 127.78],
    [515.39, 128.91], [517.8, 128.54], [528.8, 113.11], [535.52, 117.99], [531.89, 125.04], [531.83, 129.54], [534.16, 133.33],
    [537.92, 135.75], [547.84, 140.37], [549.9, 140.61], [554.79, 144.02], [558.14, 150.38], [565.41, 155.9], [567, 156.67],
    [564.43, 161.8], [540.93, 150.22], [524.88, 141.88], [511.57, 134.21], [498.87, 124.94], [484.46, 114.86], [468.12, 100.8],
    [460.1, 90.88],
  ],
  // Visitor lot
  "w145079001": [
    [598.19, 153.06], [614.99, 161.73], [607.41, 176.45], [596.44, 173.61], [595.64, 168.54], [594.95, 167.8], [595.07, 167.52],
    [593.42, 164.22], [593.81, 161.58],
  ],
};

export interface BayRow {
  name: string;
  lot: string;
  /** Closed (curb) end of the first and last divider, with the aisle on the left. */
  from: Vec2;
  to: Vec2;
  bays: number;
  depth: number;
  /** Cars stand along the curb rather than facing it. */
  parallel?: boolean;
  /** Bays that a car may stand in, counted from `from`. The rest lie under a walk or were empty in the survey. */
  cars: number[];
}

/** Every painted row. All of them are drawn as listed, without a fit to the lot edge. */
export const A01_BAYS: BayRow[] = [
  { name: "return", lot: "uwp-commons", from: [574.51, 40.95], to: [555.49, 26.12], bays: 9, depth: 5.72, cars: [0, 2, 3, 4, 5, 7, 8] },
  // The curb steps out around the building corner here.
  { name: "return end", lot: "uwp-commons", from: [555.81, 25.71], to: [551.59, 22.41], bays: 2, depth: 5.19, cars: [0, 1] },
  { name: "centre", lot: "w145078996", from: [555.02, 70.83], to: [576.79, 43.07], bays: 13, depth: 5.73, cars: [0, 1, 2, 6, 7, 8, 10, 11] },
  { name: "commonsNorth", lot: "w145079010", from: [642.47, 74.86], to: [611.71, 50.53], bays: 14, depth: 5.52, cars: [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 13] },
  { name: "commonsSouth", lot: "w145079010", from: [622.35, 34.97], to: [643.92, 52.03], bays: 10, depth: 5.56, cars: [0, 1, 2, 3, 5, 6, 9] },
  { name: "galleryWest", lot: "w145079010", from: [642.64, 48.21], to: [651.13, 37.55], bays: 5, depth: 5.54, cars: [0, 2, 3] },
  { name: "southBeck", lot: "w145079005", from: [686.22, -2.65], to: [722.75, 26.24], bays: 17, depth: 5.36, cars: [1, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16] },
  { name: "northBeck", lot: "w145079005", from: [695.5, 27.84], to: [686.87, 21.01], bays: 4, depth: 5.53, cars: [0, 1, 3] },
  { name: "north", lot: "w145079005", from: [729.68, 54.87], to: [708.47, 38.1], bays: 10, depth: 5.53, cars: [0, 1, 2, 3, 4, 6, 8, 9] },
  { name: "northWest", lot: "w145079005", from: [729.02, 59.49], to: [734.28, 52.89], bays: 3, depth: 5.54, cars: [0, 1, 2] },
  { name: "westA", lot: "w145079005", from: [749.81, 64.15], to: [725.98, 94.08], bays: 14, depth: 5.51, cars: [0, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12] },
  { name: "westB", lot: "w145079005", from: [725.98, 94.08], to: [749.81, 64.15], bays: 14, depth: 5.51, cars: [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 13] },
  { name: "aisleA", lot: "w145079005", from: [764.08, 75.49], to: [745.29, 99.08], bays: 11, depth: 5.59, cars: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
  { name: "aisleB", lot: "w145079005", from: [745.29, 99.08], to: [764.08, 75.49], bays: 11, depth: 5.59, cars: [0, 1, 2, 3, 4, 5, 6, 8, 9] },
  { name: "eastA", lot: "w145079005", from: [778.37, 86.79], to: [759.59, 110.38], bays: 11, depth: 5.55, cars: [1, 2, 4, 5, 7, 8, 9, 10] },
  { name: "eastB", lot: "w145079005", from: [760.58, 111.17], to: [779.37, 87.58], bays: 11, depth: 5.55, cars: [0, 2, 3, 4, 5, 6, 8, 9, 10] },
  { name: "edge", lot: "w145079005", from: [793.03, 99.89], to: [777.67, 119.18], bays: 9, depth: 5.24, cars: [0, 1, 3, 6, 7, 8] },
  { name: "woolwich", lot: "w145079002", from: [785.8, 80.46], to: [795.96, 67.69], bays: 6, depth: 5.56, cars: [0, 2, 3, 4, 5] },
  { name: "door", lot: "w145079002", from: [799.33, 63.47], to: [834.88, 18.83], bays: 21, depth: 5.56, cars: [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 13, 14, 15, 16, 18, 19, 20] },
  { name: "eastCurb", lot: "w145079002", from: [848.83, 29.86], to: [799.78, 91.46], bays: 29, depth: 5.26, cars: [0, 1, 3, 5, 6, 9, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28] },
  { name: "end", lot: "w145079002", from: [811.04, 21.83], to: [821.05, 9.26], bays: 6, depth: 5.77, cars: [0, 1] },
  { name: "gallery", lot: "w1585218833", from: [657.4, 4.63], to: [679.82, -23.52], bays: 13, depth: 5.41, cars: [0, 1, 2, 4, 6, 7, 8, 9] },
  { name: "westBank", lot: "w145078994", from: [691.04, -13.2], to: [731.56, -64.09], bays: 24, depth: 5.37, cars: [0, 1, 2, 3, 5, 6, 7, 8, 10, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21] },
  { name: "eastBank", lot: "w145078994", from: [739.51, -44.53], to: [700.42, 4.55], bays: 23, depth: 5.55, cars: [1, 2, 4, 5, 6, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21] },
  { name: "south", lot: "w145079003", from: [718.52, -65.09], to: [699.02, -80.51], bays: 9, depth: 5.60, cars: [0, 1, 2, 3, 5, 6, 7, 8] },
  { name: "west", lot: "w145079014", from: [600.78, -81.26], to: [652.82, -120.78], bays: 24, depth: 5.62, cars: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 17, 18, 19, 20, 21, 22] },
  { name: "rail", lot: "r5697038", from: [441.31, 44.76], to: [516.29, -13.27], bays: 36, depth: 5.50, cars: [0, 1, 2, 3, 4, 5, 6, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21, 22, 23, 24, 26, 28, 29, 31, 32, 33, 34, 35] },
  { name: "parallel", lot: "r5697038", from: [519.75, 3.35], to: [453.09, 54.94], bays: 14, depth: 2.34, parallel: true, cars: [0, 2, 4, 7, 8, 10, 11, 13] },
  { name: "laurel", lot: "w145079008", from: [451.72, 63.13], to: [466.3, 81.99], bays: 9, depth: 5.44, cars: [0, 1, 2, 3, 4, 5, 7, 8] },
  { name: "wilmot", lot: "w145079008", from: [503.16, 114.82], to: [516.24, 123.94], bays: 6, depth: 5.48, cars: [0, 1, 2, 4, 5] },
  { name: "visitor", lot: "w145079001", from: [614.91, 161.67], to: [607.48, 176.27], bays: 6, depth: 6.09, cars: [1, 2, 3] },
];

/** Bays with a car in each row, spread over every lot by the shared fill rule. */
export function a01Parked(): Map<BayRow, number[]> {
  const parked = new Map<BayRow, number[]>(A01_BAYS.map(row => [row, []]));
  for (const lot of new Set(A01_BAYS.map(row => row.lot))) {
    const rows = A01_BAYS.filter(row => row.lot === lot);
    fillLot(lot, rows.flatMap(row => row.cars.map(car => ({
      at: [0, 1].map(k => row.from[k] + (row.to[k] - row.from[k]) * (car + 0.5) / row.bays) as Vec2,
      park: () => { parked.get(row)!.push(car); },
    }))), rows.reduce((sum, row) => sum + row.bays, 0));
  }
  return parked;
}

type Paint = "white" | "yellow";
/** Single painted lines: bay ends, the spines of the double rows and wider bays. */
export const A01_LINES: { paint: Paint; from: Vec2; to: Vec2 }[] = [
  // Corner of the Millar row
  { paint: "white", from: [596.44, -77.28], to: [600.49, -72.2] },
  { paint: "white", from: [599.57, -80.15], to: [603.08, -75.4] },
  // Beck aisle
  { paint: "white", from: [688.27, 15.17], to: [684.87, 19.44] },
  { paint: "white", from: [722.59, 26.44], to: [719.41, 30.43] },
  { paint: "white", from: [725.26, 28.56], to: [722.09, 32.55] },
  { paint: "white", from: [726.59, 29.61], to: [723.41, 33.6] },
  { paint: "white", from: [729.35, 31.79], to: [726.17, 35.78] },
  // Spines
  { paint: "white", from: [725.98, 94.08], to: [749.81, 64.15] },
  { paint: "white", from: [745.29, 99.08], to: [764.08, 75.49] },
  { paint: "white", from: [759.59, 110.38], to: [778.37, 86.79] },
  { paint: "white", from: [760.58, 111.17], to: [779.37, 87.58] },
  // Wide bay at the Wilmot entrance
  { paint: "yellow", from: [495.79, 116.17], to: [498.84, 111.81] },
];

/** Striped access aisles. The third corner completes a parallelogram. */
export const A01_HATCHES: { paint: Paint; corner: Vec2; along: Vec2; across: Vec2 }[] = [
  { paint: "white", corner: [722.17, 32.51], along: [725.3, 28.58], across: [723.42, 33.5] },
  { paint: "white", corner: [695.55, 27.94], along: [698.89, 23.74], across: [696.94, 29.04] },
  { paint: "white", corner: [799.23, 63.57], along: [803.58, 67.01], across: [797.97, 65.16] },
  { paint: "white", corner: [729.04, 59.56], along: [733.25, 62.89], across: [727.75, 61.19] },
  { paint: "white", corner: [816.71, 14.05], along: [821.33, 17.71], across: [814.23, 17.16] },
  { paint: "white", corner: [646.28, 60.93], along: [649.7, 56.64], across: [647.74, 62.09] },
  { paint: "white", corner: [640.77, 56.58], along: [644.19, 52.28], across: [642.13, 57.64] },
  { paint: "yellow", corner: [566.91, 64.96], along: [562.66, 61.65], across: [567.91, 63.68] },
  { paint: "yellow", corner: [498.66, 118.17], along: [501.71, 113.82], across: [500.1, 119.18] },
];

/** Accessible bays: centre of the blue square and the direction of its base. */
export const A01_ACCESSIBLE: { at: Vec2; heading: number }[] = [
  { at: [600.44, -75.95], heading: -0.649 }, { at: [720.97, 31.12], heading: 0.669 },
  { at: [725.04, 34.34], heading: 0.669 }, { at: [800.54, 69.43], heading: -0.898 },
  { at: [730.24, 65.45], heading: -0.898 }, { at: [649.33, 62.57], heading: -2.472 },
  { at: [648.01, 73.11], heading: 0.669 }, { at: [563.28, 64.85], heading: -0.908 },
  { at: [498.41, 115.5], heading: 0.61 },
];

/** Zebra crossings that pass over these outlines on the loop below University. */
export const A01_ZEBRAS: [Vec2, Vec2][] = [
  [[544.0, 151.3], [549.0, 140.3]],
  [[560.2, 158.9], [558.6, 151.2]],
];

export const isSurveyedLot = (id: string) => id in A01_LOTS;
export const surveyedLotAt = (e: number, n: number) =>
  Object.keys(A01_LOTS).find(id => pointInRing(e, n, A01_LOTS[id]));

/** Replace the mapped outlines, and add the return lane that the map leaves out. */
export function withA01Lots(parking: ParkingLot[]): ParkingLot[] {
  const used = new Set(parking.map(lot => lot.id));
  const lots = parking.map((lot): ParkingLot => lot.id in A01_LOTS
    ? { id: lot.id, footprint: A01_LOTS[lot.id], surveyed: true } : lot);
  if (used.has("w145079010") && !used.has("uwp-commons")) {
    lots.push({ id: "uwp-commons", footprint: A01_LOTS["uwp-commons"], surveyed: true });
  }
  return lots;
}
