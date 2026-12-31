import type { Vec2 } from "@wc/shared";
import { a05Entries } from "./a05Access";
import { pointInRing } from "./pavement";

// Phillip–Lester South (A05) levels, terraces and steps.
// The campus grid runs parallel to Phillip (z, south) and University (x, east).
// Measure the site along those axes and convert to local east/north here.
export const site = (x: number, z: number): Vec2 =>
  [0.892859 * x + 0.446429 * z - 80.7877, 0.444881 * x - 0.889758 * z + 55.2698];
export const SITE_EAST: Vec2 = [0.89508, 0.44588];
export function toSite(e: number, n: number): Vec2 {
  const x = e + 80.7877, y = n - 55.2698;
  return [(0.889758 * x + 0.446429 * y) / 0.99304, (0.444881 * x - 0.892859 * y) / 0.99304];
}

/** Rez-One's courtyard and rear parking stand a storey above Phillip. */
export const REZ_COURT = 10.1;
export const ELORA_STREET = 6.8;
export const BLAIR_STREET = 6.7;
/** The square between the two street towers, and the landing halfway up to the court. */
export const GATE_STREET = 6.78;
export const GATE_LANDING = 9;
/** Clayfield's boardwalk entrance and the gallery behind its office. */
export const CLAYFIELD_COURT = 10.5;
export const CLAYFIELD_DECK = 13.2;

// Neighbouring lots used to share the lowest level within 8 m, which cut
// the courtyard and the Lester bank down to Campus Court. Survey levels
// agree with the untouched ground at the edges of each excavation.
export const A05_LOT_LEVELS: Record<string, number> = {
  w466403499: REZ_COURT, w1455699343: REZ_COURT, w1455699344: REZ_COURT,
  w1282470747: REZ_COURT, w1282470749: REZ_COURT, w1282470750: REZ_COURT,
  w1282470751: REZ_COURT, w1282470752: REZ_COURT,
  w267330457: 7.8, w267330463: 7.8,
};
/** WCRI's drives climb from Phillip. The small lots behind Lester follow the same hill. */
export const A05_SLOPED_LOTS = new Set([
  "w406327161", "w406327162", "w406327163", "w362663477", "w362663478", "w362663479",
  "a05-drive-293", "a05-rear-291", "a05-drive-289", "a05-rear-285", "a05-drive-281", "a05-east-268", "a05-east-254",
]);

/** The two lots in front of Blair and Elora are plain rectangles between the walks. Blair's reaches its lobby. */
export const REZ_LOTS: Record<string, Vec2[]> = Object.fromEntries(Object.entries({
  w466403499: [[649.3, -33.8], [663, -33.8], [667.2, -31.2], [686.5, -31.7], [687, -5.8], [655.3, -4.9], [654.4, -11], [649.8, -15.5]],
  w1455699343: [[655.2, 40.95], [688.2, 40.05], [688.9, 64], [655.8, 64.9]],
} as Record<string, Vec2[]>).map(([id, ring]) => [id, ring.map(([x, z]) => site(x, z))]));

/** Asphalt behind the Lester houses and beside two across the street. Two mapped lots reach further than drawn. */
export const LESTER_LOTS: Record<string, Vec2[]> = Object.fromEntries(Object.entries({
  "a05-drive-293": [[757.2, -106], [757.2, -96.9], [763, -96.9], [763, -102.8], [791.6, -103.1], [791.6, -106]],
  "a05-rear-291": [[758, -91.1], [758.6, -63.9], [766.9, -64], [766.9, -85.3], [787.4, -85.4], [787.4, -91.3]],
  "a05-drive-289": [[776.8, -49.2], [776.8, -44.6], [791.8, -44.6], [791.7, -49.2]],
  "a05-rear-285": [[759.6, -47.5], [759.8, -31.2], [792.3, -31.2], [792.3, -34], [771.4, -33.9], [771.3, -47.6]],
  "a05-east-268": [[821, -72], [855.2, -72.8], [855.2, -66.2], [821, -66]],
  "a05-east-254": [[824.2, 76.2], [851.5, 76.2], [851.5, 89.2], [824.2, 89.2]],
  "a05-drive-281": [[760.4, -26.5], [760.8, -1.7], [794.8, -1.8], [794.8, -4.9], [765.8, -4.8], [765.8, -26.6]],
  w362663479: [[762.66, 7.67], [762.77, 22.92], [773, 22.88], [773, 19.1], [796, 19.1], [796, 14.9], [772.9, 14.9], [772.86, 2.15], [767.17, 2.18], [767.2, 7.64]],
  w362663477: [[765.62, 64.79], [766.79, 104.56], [772.1, 104.6], [772.3, 110.6], [787, 110.6], [787, 66.2], [776, 64.6]],
} as Record<string, Vec2[]>).map(([id, ring]) => [id, ring.map(([x, z]) => site(x, z))]));
/** Lowered concrete aprons along Lester as [side, site z, width, depth from the curb].
 * The sidewalk continues through each one and the asphalt starts behind it. */
export const LESTER_APRONS: [-1 | 1, number, number, number][] = [
  [-1, -104.5, 2.6, 10.7], [-1, -88, 5.6, 16.2], [-1, -49.4, 5, 12.7], [-1, -33.6, 3.9, 12.8], [-1, -4.8, 5.4, 11.4],
  [-1, 15.2, 3.8, 4.5], [-1, 62.9, 5.7, 4.5], [-1, 88.4, 4.6, 4.5], [-1, 128.9, 5.7, 4.5],
  [1, -86.9, 6.8, 4.7], [1, -68.4, 5.7, 7.8], [1, -35.2, 7.3, 14.5], [1, -21.9, 6.9, 14.3], [1, -8, 7.2, 14],
  [1, 40.2, 6, 4.7], [1, 82.7, 13.1, 4.7], [1, 126.3, 5.6, 4.7],
  // Front walks that also cross the verge.
  [-1, -74.6, 2.87, 4], [-1, -17.17, 4.19, 4], [-1, 47.56, 2.16, 4], [1, 13.45, 5.55, 4.5], [1, 26.9, 3.8, 4.5],
];
/** Short asphalt links from an apron into its lot: [side, apron z, lot x, lot z, width]. */
export const LESTER_LINKS: [-1 | 1, number, number, number, number][] = [
  [-1, -104.5, 786, -104.5, 2.6], [-1, -88, 783, -88.3, 5.4], [-1, -49.4, 786, -47.2, 4.6], [-1, -33.6, 788, -32.6, 2.8],
  [-1, -4.8, 790, -3.4, 3.1], [-1, 15.2, 794, 17, 3.8], [1, -68.4, 824, -69, 5.7], [1, 82.7, 825, 82.7, 13],
];
/** 245 has its garage set back; the front wing of 255 is shorter than mapped. */
export const LESTER_RINGS: Record<string, Vec2[]> = {
  w204014211: [[797.1, 128.8], [797.1, 124.8], [799.3, 124.8], [799.3, 117.7], [788, 117.6], [788, 128.7]],
  w204014205: [[791.7, 30.5], [791.65, 23], [785.2, 23.2], [785.2, 19.6], [774.9, 19.7], [775.1, 30.8]],
};
/** Shrubs in front of the Lester houses and beside the Rez-One court as [x, z, spread, height]. */
export const A05_SHRUBS: [number, number, number, number][] = [
  [795, -102.2, 1.3, 1.2], [793.8, -101.7, 1.8, 1.7], [793.8, -100.1, 1.7, 1.5],
  [793.8, -83.4, 1.9, 1.3], [793.8, -81.5, 1.7, 1.2], [793.8, -79.7, 1.8, 1.2], [793.8, -77.7, 1.8, 1.2],
  [793.9, -71.5, 1.9, 1.2], [793.9, -69.5, 1.8, 1.3], [793.9, -67.7, 1.9, 1.2], [794, -65.7, 2.1, 1.2],
  [795.4, -42.8, 0.9, 0.9], [795, -41.5, 1.4, 0.7], [795.6, -40.1, 1.2, 0.9],
  [795.6, -24.7, 2.2, 0.9], [795.8, -21.7, 1.9, 1.1], [795.9, -11.9, 2.4, 1.1], [796, -9.6, 1.7, 1.1],
  [797.8, 4.7, 1, 1], [797.6, 6, 1.7, 0.5], [797.4, 11.8, 0.6, 1.1],
  [793, 28.1, 1.2, 0.5], [793.2, 29.7, 1.5, 1], [791.6, 30.9, 1.2, 2.1],
  [798.7, 37.8, 1.9, 0.8], [798.9, 39.4, 1.8, 1], [799.1, 40.8, 1.7, 0.6], [798.9, 42.3, 1.8, 0.9], [798.6, 43.8, 1.8, 1],
  [798.8, 51.3, 2, 1], [799, 52.8, 1.8, 1], [798.9, 54.2, 1.8, 0.7], [798.6, 55.8, 1.8, 1.1], [798.3, 57.2, 1.9, 0.9],
  [800.2, 70.3, 2.1, 0.7], [800.3, 72.2, 2, 1], [800.4, 73.9, 1.8, 1], [800.4, 75.6, 1.9, 0.9], [800.4, 77.4, 2.1, 0.7],
  [800.2, 79.1, 1.9, 0.5], [800.1, 81.1, 2.1, 0.5], [799.9, 82.7, 1.9, 0.6],
  [799.9, 94.2, 1.9, 0.8], [799.9, 95.9, 2, 0.7], [800.2, 97.7, 2, 0.6], [800.2, 99.5, 2, 0.5], [800.3, 101.2, 1.9, 0.7],
  [800.3, 103.1, 2, 0.8], [800.1, 104.8, 2.1, 1], [800.1, 106.5, 2, 0.9], [799.6, 117.6, 0.9, 0.7],
  ...[0.1, 2.1, 4.2, 5.3, 6.6, 8.8, 11.5, 19.7, 21.8, 23.2, 25.3, 26.4, 27.8, 29.6]
    .map((z, i): [number, number, number, number] => [663 + z * 0.032, z, 1.1, 0.7 + 0.08 * (i % 3)]),
];
/** Boulders on the front lawns as [x, z, radius, height]. */
export const A05_BOULDERS: [number, number, number, number][] = [
  [795, -120.97, 0.95, 0.8], [795.07, -117, 0.8, 0.68], [795.08, -113.26, 0.85, 0.72],
  [800.7, 44.4, 0.58, 1.05], [801.8, 84, 0.42, 0.55], [801, 84.2, 0.38, 0.55], [800.1, 84.4, 0.48, 0.65], [800.8, 92.4, 0.52, 0.45],
];
/** Board fence along the rear property line. */
export const LESTER_FENCE: Vec2[] = [[755.3, -120], [762.79, 77.13]];
/** Open ground floors under the upper storeys: [side, depth, clear height]. */
export const UNDERCROFTS: Record<string, ["N" | "W", number, number]> = { w202840540: ["W", 6.6, 2.73], w219954666: ["N", 2.9, 2.45] };

const mix = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
function profile(knots: [number, number][], x: number): number {
  let i = 1;
  while (i < knots.length - 1 && x > knots[i][0]) i++;
  const [a, h] = knots[i - 1], [b, k] = knots[i];
  return mix(h, k, (x - a) / (b - a));
}
const wcriSlope: [number, number][] = [
  [616, 7.0], [633, 7.7], [654, 8.0], [673, 8.4], [693, 9.5], [703, 10.2], [716, 10.5],
];

// Both parking aisles follow one survey profile. Blend its bends so the
// asphalt has no crest where the hill steepens towards Clayfield.
const aisle: [number, number][] = [[612, 7.0], [624, 7.4], [640, 8.2], [656, 8.55], [680, 8.9], [704, 9.95], [714, 10.35], [730, 10.5]];
export function a05LotLevel(e: number, n: number): number | undefined {
  const [x, z] = toSite(e, n);
  if (x < 610 || x > 731 || z < -142 || z > -48 || (x < 707 && z > -113 && z < -72)) return;
  let sum = 0;
  for (let d = -9; d <= 9; d += 3) sum += profile(aisle, x + d);
  return sum / 7;
}

/** Finished ground under and around the buildings that span two levels. */
export function a05PadLevel(id: string, e: number, n: number): number | undefined {
  const [x, z] = toSite(e, n);
  if (id === "w1061535234") return mix(ELORA_STREET, REZ_COURT, (x - 638.7) / 4.6);
  if (id === "w466403500") return mix(BLAIR_STREET, REZ_COURT, (x - 641.4 + mix(0, 1, (z + 29) / 5)) / 4);
  if (id === "w718222610" || id === "w760268547") return REZ_COURT;
  if (id === "w133945830" || id === "w133945832") return profile(wcriSlope, x);
  if (id === "w133945831") return mix(CLAYFIELD_COURT + 0.4, 12.6, (x - 732.5) / 4.6);
}

/** Concrete between the back of the sidewalk and the two shopfronts. */
export const FORECOURTS: Vec2[][] = [
  [[614.6, 26.4], [628.5, 26.4], [629.6, 65.7], [616.1, 65.7]],
  [[613, -35.85], [637.4, -35.85], [637.4, -33.75], [644.7, -33.75], [644.7, -31.95], [640.5, -31.95], [637.4, -30.8], [625.6, -30.4], [627, 5.4], [613.9, 5.4]],
  [[613.9, 5.4], [637, 5.4], [637, 7.3], [633.35, 7.3], [633.35, 9.6], [628.9, 9.6], [628.9, 14.9], [632.9, 14.9], [632.9, 18.55], [628.9, 18.55], [628.9, 26.4], [614.6, 26.4]],
  // The landing between the gate's two flights, wall to wall.
  [[633.9, 14.82], [649.6, 14.82], [649.6, 18.38], [633.9, 18.38]],
  // Straight walks along the court side of Elora and Blair, wider at each lobby.
  [[645.4, 26.6], [651.2, 26.6], [651.6, 43.4], [655.2, 43.3], [655.2, 48.8], [651.8, 48.9], [652.2, 65.5], [646, 65.5]],
  [[645.3, -35.65], [649.3, -35.65], [649.8, -15.5], [654.4, -11], [655.3, -4.9], [656.2, 3.4], [645.6, 3.4]],
  // Gap between the walks at the corner shops' front pier.
  [[592.6, 153.1], [593.3, 152.9], [594.6, 152.9], [594.6, 156], [592.6, 156]],
  // Their walk with one straight edge along the trail, and the narrow strip between University's sidewalk and bike lane.
  [[595.7, 138.2], [598.1, 138.2], [598.1, 153], [594.4, 153], [594.4, 143.2], [595.7, 142.4]],
  [[572, 163], [605.4, 162.5], [605.4, 164.3], [599, 164.2], [589, 164.7], [572, 165]],
].map(ring => ring.map(([x, z]) => site(x, z)));

/** The Phillip trail widens to the back of the sidewalk. */
export const TRAIL_MOUTH: Vec2[] = ([[599.7, 158.5], [597.6, 161.7], [602.6, 161.5], [602.6, 158.5]] as Vec2[]).map(([x, z]) => site(x, z));
/** University's sidewalk at the foot of that trail, with a straight edge across its end. */
export const TRAIL_END: Vec2[] = ([[597.6, 161.45], [605, 161.05], [605, 164.2], [597.6, 164.2]] as Vec2[]).map(([x, z]) => site(x, z));
/** The south bike lane opens onto University here, without a kerb through the crosswalk. */
export const LANE_MOUTH: Vec2[] = ([[600.2, 182], [605.4, 182], [605.4, 183.6], [600.2, 183.6]] as Vec2[]).map(([x, z]) => site(x, z));
/** The road is as wide as that lane up to the drive opposite Phillip. */
export const LANE_KERB: Vec2[] = ([[605.2, 184.5], [608.9, 184.5], [608.9, 185.34], [605.2, 185.34]] as Vec2[]).map(([x, z]) => site(x, z));
/** Straight edge between University's north sidewalk and bike lane, up to Phillip. */
export const LANE_EDGE: [Vec2, Vec2] = [site(572, 164.75), site(604.8, 163.855)];

/** Raised beds on the parking islands behind Elora and Blair, by their centres. */
export const ISLAND_BEDS: Vec2[] = [[660.7, -23.6], [679.98, -24.08], [663.78, 56.48], [682.23, 55.92]];

/** Raised beds in front of Elora and Blair: [west, north, east, south]. */
export const PLANTERS: [number, number, number, number, number][] = [
  [616.9, 27.6, 619.7, 39.2, ELORA_STREET], [617.4, 53.2, 620.2, 64.2, ELORA_STREET],
  [616.5, -33.4, 618.6, -20, BLAIR_STREET], [617.3, -6, 619.4, 6.1, BLAIR_STREET],
];

// Phillip's centreline between Columbia and University as [z, x].
const phillip: [number, number][] = [
  [-559.7, 593.3], [-511.5, 592.4], [-460.9, 591.5], [-447.6, 591.3], [-428.7, 591.8], [-386.3, 593],
  [-320.8, 595.2], [-268, 596.9], [-222.1, 598.3], [-187, 599.5], [-154.8, 600.4], [-129.4, 600.9],
  [-97.1, 602.2], [-56.8, 603.5], [20.4, 606.2], [60.4, 607.7], [88.5, 608.3], [118.9, 609.5], [158.7, 611.2],
];
export const phillipPoint = (z: number, offset: number): Vec2 => {
  let i = 1;
  while (i < phillip.length - 1 && z > phillip[i][0]) i++;
  const [a, x] = phillip[i - 1], [b, w] = phillip[i];
  return site(x + (w - x) * (z - a) / (b - a) + offset, z);
};

// Lester's roadway from Columbia to University, 9.4 m between its curbs.
// The west side has marked parallel parking the whole way.
export const LESTER_WIDTH = 9.4;
const lester: [number, number][] = [
  [-446, 798.3], [-397, 798.09], [-340, 799.7], [-274, 801.45], [-200, 803.5], [-150, 805.2],
  [-85, 807.71], [0, 810.79], [60, 812.95], [125, 815.17], [161.9, 817.2],
];
export const lesterX = (z: number) => {
  let i = 1;
  while (i < lester.length - 1 && z > lester[i][0]) i++;
  const [a, x] = lester[i - 1], [b, w] = lester[i];
  return x + (w - x) * (z - a) / (b - a);
};
export const lesterPoint = (z: number, offset: number): Vec2 => site(lesterX(z) + offset, z);
/** Parking runs as [north end, south end, bays], and the hatched gaps. */
export const LESTER_BAYS: [number, number, number][] = [
  [-394.4, -381.1, 2], [-364.3, -346.3, 3], [-340, -333.6, 1], [-321.8, -315.7, 1], [-300.1, -255.5, 7],
  [-248.2, -206.4, 7], [-181, -131.6, 8], [-116, -104.6, 2], [-100.1, -94, 1], [-80.5, -54.7, 4],
  [-43.9, -37.6, 1], [-28.1, -8.9, 3], [-1, 9.7, 2], [23.5, 50, 4], [64.4, 123.8, 9], [133.9, 146.9, 2],
];
export const LESTER_HATCHES: [number, number][] = [
  [-346.1, -340.2], [-255.3, -248.4], [-103, -100.3], [-83.7, -80.8], [50.2, 56.6],
];

// University between Phillip and Albert is one roadway. The bike lanes run
// along both curbs, behind a white line with precast blocks and posts.
export const UNIVERSITY_WIDTH = 18.2;
export const UNIVERSITY_LANE = 1.2;
/** Where the north lane reaches Phillip's two kerbs. */
export const UNIVERSITY_CROSSING: [Vec2, Vec2] = [site(617.2, 167.58), site(605.2, 165.24)];
/** Mapped centreline nodes [x, z] and their surveyed z. */
export const UNIVERSITY_NODES: [number, number, number][] = [
  // East of Phillip the bike lane on the north side is on the road.
  [623.4, 165.3, 167.55], [622.6, 165.2, 167.55],
  [653, 175.7, 175.4], [677.2, 175.6, 175.45], [692, 175.5, 175.5], [704.4, 175.5, 175.6],
  [715.2, 175.6, 175.8], [743.8, 175.8, 176.25], [777.9, 176.3, 176.7], [792.6, 176.8, 176.8],
];
/** Bike lane centres between their two junctions. */
export const UNIVERSITY_BIKES = {
  north: [[806.8, 169.1], [790, 169], [761.6, 168.5], [739.4, 168.05], [714, 167.55], [691.9, 167.15], [660, 167.1], [638, 167.3], [623.4, 167.55]],
  south: [[623.2, 183.7], [642, 183.9], [677.2, 183.95], [703.4, 184], [745.1, 184.2], [778.4, 184.4], [800, 184.4], [811.8, 183.8]],
} as Record<"north" | "south", Vec2[]>;
export const UNIVERSITY_LINES: { yellow?: boolean; dash?: [number, number]; line: Vec2[] }[] = [
  { yellow: true, line: [[627.3, 173.45], [677.9, 173.6], [712.2, 173.8], [730.9, 174.1], [749.9, 174.5], [779.4, 175.15], [795.4, 176.55], [804, 176.6]] },
  { yellow: true, line: [[628.2, 176.4], [647.2, 176.45], [664.1, 174.26]] },
  { dash: [3.4, 6.9], line: [[627.9, 170.2], [696.9, 170.44], [716.6, 170.74], [743.2, 171.54], [771.9, 172.57], [801.4, 173.27]] },
  { dash: [3.4, 6.9], line: [[626.2, 179.8], [670.4, 180], [713.5, 180.14], [790.2, 180.23]] },
  { dash: [3.28, 5.44], line: [[665.9, 176.8], [725.6, 176.65], [790.1, 176.72]] },
  { dash: [1.45, 2.75], line: [[627.9, 167.75], [632.1, 167.6], [675.2, 167.65], [696.2, 167.82]] },
  { line: [[696.2, 167.82], [714.1, 168.26], [739.4, 168.86], [761.6, 169.37], [778.4, 169.83], [803.6, 170.06]] },
  { line: [[624.7, 183.33], [642.2, 183.33]] },
  { dash: [1.21, 2.08], line: [[642.2, 183.33], [674.5, 183.41]] },
  { line: [[674.5, 183.41], [724.1, 183.55], [765.6, 183.76], [806, 183.9]] },
  // Lester to Sunview, then Sunview to Albert
  { yellow: true, line: [[836, 176.26], [912.5, 176.26]] },
  { yellow: true, line: [[836, 176.54], [912.5, 176.54]] },
  { dash: [3.4, 6.9], line: [[836, 172.95], [912.5, 172.95]] },
  { dash: [3.4, 6.9], line: [[836, 179.85], [912.5, 179.85]] },
  { line: [[836, 169.6], [912.5, 169.6]] },
  { line: [[836, 183.2], [912.5, 183.2]] },
  { yellow: true, line: [[932.5, 176.09], [1006, 174.73]] },
  { yellow: true, line: [[932.5, 176.37], [1006, 175.01]] },
  { dash: [3.4, 6.9], line: [[932.5, 172.78], [1006, 171.42]] },
  { dash: [3.4, 6.9], line: [[932.5, 179.68], [1006, 178.32]] },
  { line: [[932.5, 169.43], [1006, 168.07]] },
  { line: [[932.5, 183.03], [1006, 181.67]] },
];
/** Runs of curb blocks along the bike lane lines, left open at the drives. */
export const UNIVERSITY_BLOCKS: { line: number; from: number; to: number }[] = [
  { line: 6, from: 698.5, to: 799 }, { line: 9, from: 683.5, to: 697.5 }, { line: 9, from: 721.5, to: 737.5 }, { line: 9, from: 753.5, to: 777 },
  { line: 15, from: 838, to: 853 }, { line: 15, from: 864.5, to: 873.5 }, { line: 15, from: 881, to: 892 },
];

// Paint on Phillip as [z, metres east of the centreline]. A shared left-turn
// lane opens at the refuges and closes into one line at the Transit Plaza.
export const PHILLIP_LINES: { white?: boolean; line: [number, number][] }[] = [
  { line: [[-1100, -1.45], [-380, -1.6], [-330, -1.85], [-304.7, -1.85]] },
  { line: [[-293.9, -1.85], [-213.7, -1.65]] },
  { line: [[-202.9, -1.65], [-192, -1.35], [-165, -2], [-158, -1.8], [-149, -0.75], [-145, -0.15], [-125, -0.3], [-62, -0.6], [15.8, -0.75]] },
  { line: [[25.4, -0.85], [40, -1], [85, -0.8], [102, -0.6], [130, -0.6], [158, -0.3]] },
  { line: [[-1100, 1.45], [-380, 1.25], [-304.7, 1.1]] },
  { line: [[-293.9, 1.05], [-226, 1.1], [-213.7, 1.25]] },
  { line: [[-202.9, 0.4], [-197.2, -1.35]] },
  { line: [[-158, -1.75], [-149.6, 0.8], [-145, 2.25], [-125, 2.65], [-68, 2.4], [15.8, 2.25]] },
  { line: [[25.4, 2.1], [76, 2.1], [92.7, 2.2], [100, 0.4], [102.2, -0.6]] },
  { white: true, line: [[-188.6, 1.7], [-161.5, 1.6], [-145.9, 2.25]] },
  { white: true, line: [[109, 2.4], [124.6, 2.2], [140.5, 2], [158, 1.7]] },
];

/** Raised pedestrian refuges: two rounded noses either side of the crossing. */
export interface Refuge { half: number; opening: number; nose: number; at: (s: number, w: number) => Vec2; rings: Vec2[][] }
export const a05Refuges: Refuge[] = ([[595.5, -299.2, 5.3, 0.03], [598.6, -208.4, 4.95, 0.035], [606.2, 20.45, 4.2, 0.034]] as const)
  .map(([x, z, nose, slope]) => {
    const half = 0.88, opening = 1.2;
    const at = (s: number, w: number): Vec2 => site(x + slope * s + w, z + s);
    const outline: [number, number][] = [[opening, -half], [nose - 1.4, -half], [nose - 0.5, -half * 0.68], [nose, 0],
      [nose - 0.5, half * 0.68], [nose - 1.4, half], [opening, half]];
    return { half, opening, nose, at, rings: [-1, 1].map(side => outline.map(([s, w]) => at(side * s, w))) };
  });

export interface FlightSpec {
  /** Centre of the landing's outer edge, and the direction of descent. */
  x: number; z: number; dx: number; dz: number;
  width: number; landing: number; top: number;
  /** Doorway at grade. Measure the top of the stairs up from here. */
  door?: Vec2;
  /** Fixed length for a stair that must reach a known foot. */
  run?: number; rest?: number; tread?: number;
  /** Number of steps where they are higher than usual, as on a grandstand. */
  risers?: number;
  /** Open timber stair, drawn by its area instead of as solid steps. */
  timber?: boolean;
  /** Laid in the slabs of the walks round it. */
  paved?: boolean;
  /** A slope instead of steps, walked in slices of a couple of centimetres. */
  ramp?: boolean;
  /** Laid in the asphalt of a drive, without rails of its own. */
  asphalt?: boolean;
  /** Galvanized rails instead of dark ones. */
  pale?: boolean;
  /** Level of the foot where that is not the ground. */
  foot?: number;
  /** Width of the landing where it is wider than the steps. */
  deck?: number;
  /** Metres that the foot is wider than the top on each side. */
  flare?: number;
  /** A floor laid on a roof, where the building has the walls. Drawn without sides, which would cover its brick and doors. */
  roof?: boolean;
  /** A deck that one can walk under, such as a gallery over a cellar door. */
  over?: boolean;
}
const wcriDoors: FlightSpec[] = [];
export interface WcriRow {
  id: string; x: number; z: number; angle: number;
  /** [centre along the row, entry level, offset across the row] */
  modules: [number, number, number][];
}
// Local u points east on the two arms and south on Clayfield. v follows it
// clockwise, so positive v faces south on the arms and west on Clayfield.
export const WCRI_ROWS: WcriRow[] = [
  { id: "w133945830", x: 663.366, z: -109.57, angle: -2.185, modules: [[-30.03, 8.35, -0.52], [-9.37, 9.35, 0.58], [9.42, 9.35, 0.58], [30.12, 10.35, -0.43]] },
  { id: "w133945832", x: 663.104, z: -78.3, angle: 2.143, modules: [[-30.1, 8.35, 0.36], [-9.45, 9.35, -0.48], [9.3, 9.35, -0.48], [30, 10.35, 0.58]] },
  { id: "w133945831", x: 738.374, z: -93.686, angle: 90, modules: [[-30.07, 12.15, 0.43], [-9.49, CLAYFIELD_DECK, -0.48], [9.35, CLAYFIELD_DECK, -0.48], [30.06, 12.15, 0.61]] },
];
export function rowPoint(row: WcriRow, u: number, v: number): Vec2 {
  const a = row.angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return [row.x + u * c - v * s, row.z + u * s + v * c];
}
export const WCRI_FACE = 5.35, WCRI_BAY = 5.69, WCRI_LANDING = 6.75;
export const WCRI_ENDS = [-39.9, -19.75, 0, 19.75, 39.6];
/** Low bike store on the uphill end of the two arms. */
export const WCRI_SHED = { length: 3.2, half: 4.2 };
export function wcriFootprint(row: WcriRow): Vec2[] {
  const south: Vec2[] = [], north: Vec2[] = [];
  row.modules.forEach(([, , jog], i) => {
    for (const u of [WCRI_ENDS[i], WCRI_ENDS[i + 1]]) {
      const v = jog + WCRI_FACE;
      if (Math.abs((south.at(-1)?.[1] ?? NaN) - v) < 0.01) { south.pop(); north.pop(); }
      south.push([u, v]);
      north.push([u, jog - WCRI_FACE]);
    }
  });
  if (row.id !== "w133945831") {
    const end = WCRI_ENDS[4], { length, half } = WCRI_SHED;
    south.push([end, half], [end + length, half]);
    north.push([end, -half], [end + length, -half]);
  }
  return [...south, ...north.reverse()].map(([u, v]) => site(...rowPoint(row, u, v)));
}
for (const row of WCRI_ROWS) {
  const clay = row.id === "w133945831";
  for (const [u, top, jog] of row.modules) for (const side of clay ? [1] : [-1, 1]) {
    if (top === CLAYFIELD_DECK) continue; // both open onto the gallery
    const [x, z] = rowPoint(row, u, jog + side * WCRI_LANDING);
    const [x0, z0] = rowPoint(row, u, jog + side * WCRI_BAY);
    const d = Math.hypot(x - x0, z - z0);
    wcriDoors.push({ x, z, dx: (x - x0) / d, dz: (z - z0) / d, width: 2.9, landing: d, top, tread: 0.31 });
  }
}
/** Gallery between the WCRI office and the two central Clayfield doors. */
export const GALLERY: [number, number, number, number] = [728, -102.2, 733.4, -84.9];
const [gw, gn, ge, gs] = GALLERY;
export const GALLERY_RING: Vec2[] = [site(gw, gs), site(ge, gs), site(ge, gn), site(gw, gn)];

const flightSpecs = (): FlightSpec[] => [
  { x: 633.27, z: 16.85, dx: -1, dz: 0.028, width: 2.94, landing: 0.75, top: GATE_LANDING + 0.165, run: 4.43 },
  { x: 650.02, z: 16.38, dx: -1, dz: 0.028, width: 2.94, landing: 2, top: REZ_COURT + 0.165, run: 2.54 },
  { x: 645.1, z: -34.75, dx: -1, dz: 0, width: 1.8, landing: 0.4, top: REZ_COURT + 0.165, run: 7.9, rest: 1.2 },
  { x: 728, z: -102.9 + 1.7, dx: -1, dz: 0, width: 1.9, landing: 0.1, top: CLAYFIELD_DECK },
  { x: 728, z: -84.2 - 1.7, dx: -1, dz: 0, width: 1.9, landing: 0.1, top: CLAYFIELD_DECK },
  ...wcriDoors,
  // Between the plaza's service lane and the campus walk behind the shops.
  { x: 479.2, z: 33.62, dx: -1, dz: 0.036, width: 1.7, landing: 2.2, top: 4.955 },
  ...a05Entries.filter(entry => entry.rise).map(({ id, door, sidewalk, width, rise }): FlightSpec => {
    // The porch at 245 runs along the front with steps at its south end.
    if (id === "w204014211") return { x: 800.1, z: 125.1, dx: 0, dz: 1, width: 1.6, landing: 7.2, top: rise!, door };
    const [x0, z0] = toSite(...door), [x1, z1] = toSite(...sidewalk);
    const d = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / d, dz = (z1 - z0) / d, landing = 1.4;
    return { x: x0 + landing * dx, z: z0 + landing * dz, dx, dz, width, landing, top: rise!, door };
  }),
];

export interface Step { ring: Vec2[]; y: number; s0: number; s1: number; half: number }
export interface Flight { origin: Vec2; dir: Vec2; half: number; steps: Step[]; top: number; foot: number; length: number; landing: number; timber?: boolean; ramp?: boolean; paved?: boolean; asphalt?: boolean; pale?: boolean; roof?: boolean; over?: boolean }

// A 0.75 m stride crosses at most two risers, so guided walks can use the steps.
const RISER = 0.178, TREAD = 0.38;

/** Outdoor steps shared by the pavement mesh, railings and walking height. */
export class SiteSteps {
  readonly flights: Flight[];
  /** Flights that reach into each 8 m square. */
  private cells = new Map<string, Flight[]>();
  constructor(private ground: (e: number, n: number) => number, beside: FlightSpec[] = []) {
    this.flights = [...flightSpecs(), ...beside].map(f => {
      const origin = site(f.x, f.z);
      const [e, n] = site(f.x + f.dx, f.z + f.dz);
      const len = Math.hypot(e - origin[0], n - origin[1]);
      const dir: Vec2 = [(e - origin[0]) / len, (n - origin[1]) / len];
      const at = (s: number, w: number): Vec2 =>
        [origin[0] + s * dir[0] - w * dir[1], origin[1] + s * dir[1] + w * dir[0]];
      const top = f.door ? ground(...f.door) + f.top : f.top;
      let length = f.run ?? 1.2, count = 1, foot = 0;
      for (let i = 0; i < 4; i++) {
        foot = f.foot ?? ground(...at(length, 0));
        count = f.risers ?? (f.ramp ? Math.ceil(length / 0.25) + 1 : Math.max(1, Math.round((top - foot) / RISER)));
        if (!f.run) length = Math.max(TREAD, (count - 1) * (f.tread ?? TREAD));
      }
      const half = f.width / 2, treads = count - 1;
      const tread = treads ? (length - (f.rest ?? 0)) / treads : 0;
      const steps: Step[] = [];
      const add = (s0: number, s1: number, y: number, w = half) =>
        steps.push({ s0, s1, y, half: w, ring: [at(s0, -w), at(s1, -w), at(s1, w), at(s0, w)] });
      add(-f.landing, 0, top, (f.deck ?? f.width) / 2);
      let s = 0;
      for (let k = 1; k <= treads; k++) {
        const end = s + tread + (f.rest && k === Math.ceil(treads / 2) ? f.rest : 0);
        add(s, end, top - (top - foot) * k / count, half + (f.flare ?? 0) * k / count);
        s = end;
      }
      return { origin, dir, half, steps, top, foot, length: s, landing: f.landing, timber: f.timber, ramp: f.ramp, paved: f.paved, asphalt: f.asphalt, pale: f.pale, roof: f.roof, over: f.over };
    });
    for (const flight of this.flights) {
      const ring = flight.steps.flatMap(step => step.ring), [es, ns] = [0, 1].map(k => ring.map(p => p[k]));
      for (let i = Math.floor(Math.min(...es) / 8); i <= Math.floor(Math.max(...es) / 8); i++) for (let j = Math.floor(Math.min(...ns) / 8); j <= Math.floor(Math.max(...ns) / 8); j++) {
        const cell = this.cells.get(`${i},${j}`);
        if (cell) cell.push(flight); else this.cells.set(`${i},${j}`, [flight]);
      }
    }
  }

  /** `from` is the height of the walker, who stays under a deck that is far above. */
  height(e: number, n: number, from = Infinity): number | undefined {
    for (const r of a05Refuges) {
      const [x, y] = r.at(0, 0);
      if (Math.hypot(e - x, n - y) < r.nose && r.rings.some(ring => pointInRing(e, n, ring))) return this.ground(e, n) + 0.15;
    }
    // Where two flights cross, as on steps that turn a corner, the higher tread is the one in sight
    let highest: number | undefined;
    for (const { origin: [x, y], dir: [u, v], steps, over } of this.cells.get(`${Math.floor(e / 8)},${Math.floor(n / 8)}`) ?? []) {
      const dx = e - x, dy = n - y;
      const s = dx * u + dy * v, w = Math.abs(dy * u - dx * v);
      const step = steps.find(step => w <= step.half && s >= step.s0 && s <= step.s1);
      if (step && !(highest! >= step.y) && !(over && step.y > from + 1.2)) highest = step.y;
    }
    if (highest !== undefined) return highest;
    const [x, z] = toSite(e, n);
    if (x >= GALLERY[0] && x <= GALLERY[2] && z >= GALLERY[1] && z <= GALLERY[3]) return CLAYFIELD_DECK;
  }
}
