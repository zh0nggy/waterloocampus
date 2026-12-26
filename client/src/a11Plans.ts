import type { Vec2 } from "@wc/shared";

// Outlines of the buildings along Westmount and in Westcourt Place (A11), in
// local metres [east, north]. Those south of -774 are missing from the map data.

/** The south edge of the map is at -860.05. Buildings that cross it are cut just inside. */
export const A11_SOUTH = 859.7;

const area = (ring: Vec2[]) => ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0);
export const ccw = (ring: Vec2[]): Vec2[] => area(ring) < 0 ? [...ring].reverse() : ring;

/** The curb of the street a distance from its middle, along a run of its points. */
export const beside = (line: Vec2[], left: number): Vec2[] => line.map((p, i) => {
  const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [p[0] - (b[1] - a[1]) / len * left, p[1] + (b[0] - a[0]) / len * left];
});
/** Asphalt that eases the curb from one width of the street to the next. */
export const taper = (line: Vec2[], from: number, to: number): Vec2[] => {
  const half = (i: number) => (from + (to - from) * i / (line.length - 1)) / 2, l = line.map((_, i) => beside(line, half(i))[i]), r = line.map((_, i) => beside(line, -half(i))[i]);
  return ccw([...l, ...r.reverse()]);
};

/** The part of an outline that lies on the map. */
export function trimSouth(ring: Vec2[]): Vec2[] {
  const out: Vec2[] = [], edge = -A11_SOUTH;
  ring.forEach((b, i) => {
    const a = ring[(i + ring.length - 1) % ring.length];
    if (a[1] >= edge !== b[1] >= edge) out.push([a[0] + (b[0] - a[0]) * (edge - a[1]) / (b[1] - a[1]), edge]);
    if (b[1] >= edge) out.push(b);
  });
  return ccw(out);
}

/** The seven apartment blocks on Westmount, by house number. The first two corners are on the street, from north to south. */
export const A11_BLOCKS: Record<string, { id: string; ring: Vec2[] }> = {
  113: { id: "w155037261", ring: [[151.21, -733.73], [167.33, -742.32], [160.12, -755.66], [144, -747.07]] },
  109: { id: "w155037274", ring: [[174.3, -743.44], [189.92, -752.9], [181.97, -765.82], [166.36, -756.36]] },
  105: { id: "w155037258", ring: [[195.57, -757.03], [210.14, -768.02], [200.91, -780.08], [186.35, -769.09]] },
  101: { id: "a11-101", ring: [[214.06, -774.85], [227.5, -787.19], [217.14, -798.31], [203.71, -785.97]] },
  91: { id: "a11-91", ring: [[251.97, -810.18], [262.96, -824.72], [250.76, -833.8], [239.78, -819.28]] },
  87: { id: "a11-87", ring: [[267.17, -831.15], [276.66, -846.68], [263.62, -854.54], [254.14, -839]] },
  83: { id: "a11-83", ring: [[280.18, -851.83], [288.1, -868.21], [274.35, -874.77], [266.43, -858.39]] },
};
/** The street face of each block, from its left end as seen from the street. */
export const A11_APARTMENTS: Record<string, [Vec2, Vec2]> = Object.fromEntries(Object.entries(A11_BLOCKS).map(([no, { ring }]) => [no, [ring[1], ring[0]]]));

/** Part of a terrace: its front from left to right as seen from outside, its depth and its storeys. */
export type Row = [left: Vec2, right: Vec2, depth: number];
export interface Terrace { id: string; storeys: number; ring: Vec2[]; rows: Row[] }
export const A11_TERRACES: Terrace[] = [
  { id: "w155037272", storeys: 2, ring: [[130.87, -769.84], [133.42, -763.67], [144.27, -767.59], [142.07, -773.6], [140.95, -773.21], [138.76, -779.17], [140.49, -779.8], [138.45, -785.36], [136.74, -784.73], [134.47, -790.94], [136.19, -791.55], [134.19, -797], [124.31, -793.43], [125.98, -788.89], [124.14, -788.23], [127.06, -780.26], [128.68, -780.84], [130.14, -776.84], [128.52, -776.26]],
    rows: [[[134.19, -797], [136.19, -791.55], 10.5], [[134.47, -790.94], [136.74, -784.73], 10.9], [[138.45, -785.36], [140.49, -779.8], 10.7], [[138.76, -779.17], [140.95, -773.21], 10.7], [[142.07, -773.6], [144.27, -767.59], 11.5]] },
  { id: "w1180355566", storeys: 2, ring: [[170.28, -793.73], [164.67, -790.07], [165.66, -788.57], [160.38, -785.13], [159.4, -786.64], [153.85, -783.02], [154.84, -781.52], [148.74, -777.54], [154.6, -768.68], [161.59, -773.24], [161.04, -774.06], [164.84, -776.53], [165.39, -775.71], [172.33, -780.25], [171.79, -781.06], [176.59, -784.19]],
    rows: [[[148.74, -777.54], [154.84, -781.52], 10.6], [[153.85, -783.02], [159.4, -786.64], 11.8], [[160.38, -785.13], [165.66, -788.57], 10.4], [[164.67, -790.07], [170.28, -793.73], 11.44]] },
  { id: "a11-westcourt-west", storeys: 2, ring: [[121.15, -797.2], [132.36, -799.85], [129.58, -811.44], [128.74, -811.24], [126.66, -819.95], [127.49, -820.14], [124.68, -831.87], [123.9, -831.69], [122.21, -838.74], [111.79, -836.28]],
    rows: [[[122.21, -838.74], [123.9, -831.69], 10.7], [[124.68, -831.87], [127.49, -820.14], 11.5], [[126.66, -819.95], [128.74, -811.24], 10.7], [[129.58, -811.44], [132.36, -799.85], 11.52]] },
  { id: "a11-westcourt-mid", storeys: 3, ring: [[180.39, -785.86], [188.64, -793], [188.25, -793.43], [195.94, -800.08], [196.32, -799.65], [204.57, -806.79], [197.28, -815.09], [189.65, -808.48], [188.87, -809.37], [180.04, -801.72], [180.81, -800.83], [173.1, -794.16]],
    rows: [[[173.1, -794.16], [180.81, -800.83], 11], [[180.04, -801.72], [188.87, -809.37], 11.6], [[189.65, -808.48], [197.28, -815.09], 11]] },
  { id: "a11-westcourt-196", storeys: 3, ring: [[172.15, -816.97], [183.95, -819.28], [183.72, -820.41], [190.34, -821.7], [190.22, -822.31], [197.62, -823.76], [195.57, -834.06], [180.74, -831.16], [180.92, -830.3], [171.12, -828.38], [170.85, -829.72], [163, -828.2], [163.26, -826.84], [151.92, -824.62], [154.14, -813.44], [165.74, -815.71], [165.37, -817.52], [171.8, -818.77]],
    rows: [[[151.92, -824.62], [163.26, -826.84], 11.4], [[163, -828.2], [170.85, -829.72], 10.9], [[171.12, -828.38], [180.92, -830.3], 11.3], [[180.74, -831.16], [195.57, -834.06], 10.6]] },
  { id: "a11-westcourt-208", storeys: 3, ring: [[231.85, -837.63], [232.47, -837.23], [247.25, -859.75], [238.21, -865.59], [234.17, -859.45], [233.27, -860.05], [229.75, -854.67], [230.65, -854.09], [227.07, -848.64], [226.17, -849.22], [222.55, -843.71], [222.93, -843.45], [220.84, -840.26], [219.96, -840.82], [218.15, -838.06], [216.33, -839.24], [211.84, -832.41], [221.59, -826.09], [224.58, -830.64], [225.71, -829.92], [228.48, -834.13], [229.24, -833.65]],
    rows: [[[211.84, -832.41], [216.33, -839.24], 11.6], [[218.15, -838.06], [222.24, -844.29], 10.6], [[222.55, -843.71], [226.17, -849.22], 11.1], [[227.07, -848.64], [230.65, -854.09], 10.8], [[229.75, -854.67], [233.27, -860.05], 11.8], [[234.17, -859.45], [238.21, -865.59], 10.8]] },
  { id: "a11-westcourt-314", storeys: 2, ring: [[129.37, -845.34], [174.7, -854.1], [172.07, -867.54], [126.74, -858.77]],
    rows: [[[174.7, -854.1], [163.37, -851.91], 13.2], [[163.37, -851.91], [152.03, -849.72], 13.7], [[152.03, -849.72], [140.7, -847.53], 13.2], [[140.7, -847.53], [129.37, -845.34], 13.7]] },
];

/** These two rows have garages on the lane. The others have a walk or a lawn in front. */
export const WITH_GARAGES = new Set(["a11-westcourt-196", "a11-westcourt-208"]);
/** Front doors along one part of a terrace: metres from its left end to the middle of each door. */
export function doorsAlong([a, b]: Row, j: number): number[] {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]), units = Math.max(1, Math.round(len / 5.7)), wide = len / units;
  return Array.from({ length: units }, (_, u) => (u + j) % 2 ? u * wide + wide - 4.02 : u * wide + 4.02);
}

/** The six-storey tower, whose south part is off the map. */
export const TOWER: Vec2[] = [[119.37, -847.31], [100.09, -846.67], [99.9, -868], [118.7, -868]];
/** Two ends of the mall at Westmount Place that reach onto the map. */
export const MALL_WEST: Vec2[] = [[410.2, -863.05], [393.25, -841.31], [383.5, -837.43], [346.09, -869.56], [350, -874], [410.2, -874]];
export const MALL_EAST: Vec2[] = [[425.4, -851.15], [410.2, -863.05], [418, -874], [440.51, -870.16]];
/** Luther Village: the long body along the field and its two wings, as [left, right, depth] on the garden side. */
export const LUTHER: Vec2[] = [[499.25, -781.57], [504.3, -789.75], [499.69, -792.63], [501.4, -795.48], [500.98, -797], [499.08, -797.78], [500.09, -799.46], [492.89, -803.68], [492.01, -802.2], [490.27, -803.17], [489.06, -802.73], [487.29, -799.69], [480.7, -803.56], [482.26, -806.2], [481.89, -807.84], [480.13, -808.69], [481.14, -810.38], [473.52, -814.87], [472.71, -813.51], [471.38, -814.08], [470.11, -813.98], [468.25, -810.86], [462.88, -814.01], [458.04, -805.88]];
/** The ambulance station: its tall hall and the low wing behind it. */
export const EMS_ID = "w156064984";
export const EMS_HALL: Vec2[] = [[301.57, -787.25], [307.9, -795.11], [326.8, -780.01], [320.5, -772.21]];
export const EMS_WING: Vec2[] = [[308.92, -794.31], [311.07, -796.97], [309.75, -798.02], [313.22, -802.32], [333.52, -786.18], [328.16, -779.54]];
export const SHELL_STORE: Vec2[] = [[338.2, -831.15], [351.65, -820.41], [341.22, -807.52], [327.76, -818.27]];
export const SHELL_CANOPY: Vec2[] = [[314.53, -830.33], [324.13, -822.3], [331.29, -830.74], [321.7, -838.77]];

const terrace = (id: string) => ({ ring: A11_TERRACES.find(t => t.id === id)!.ring });
/** Buildings to add to the map, with their overall heights. */
export const A11_ADDED: Record<string, { ring: Vec2[]; height: number; name?: string }> = {
  ...Object.fromEntries(["101", "91", "87", "83"].map(no => [`a11-${no}`, { ring: A11_BLOCKS[no].ring, height: 9.4 }])),
  ...Object.fromEntries(A11_TERRACES.filter(t => t.id.startsWith("a11")).map(t => [t.id, { ...terrace(t.id), height: t.storeys === 3 ? 11.6 : 8.8 }])),
  "a11-tower": { ring: TOWER, height: 19.6, name: "Westcourt Towers" },
  "a11-mall": { ring: MALL_WEST, height: 7.4, name: "Westmount Place" },
  "a11-mall-east": { ring: MALL_EAST, height: 7.4 },
  "a11-luther": { ring: LUTHER, height: 7.2, name: "Luther Village" },
  "a11-shell": { ring: SHELL_STORE, height: 4.6, name: "Gas station" },
};
/** Every building that this area draws itself. */
export const A11_BUILDINGS = new Set([...Object.keys(A11_ADDED), ...Object.values(A11_BLOCKS).map(q => q.id), ...A11_TERRACES.map(t => t.id), EMS_ID, "w158979450"]);
