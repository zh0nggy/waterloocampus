import type { Building, BuildingPart, ParkingLot, Path, Vec2, WorldData } from "@wc/shared";
import { joinSidewalk, lesterWalk } from "./a05Access";
import { LESTER_WIDTH, lesterPoint, lesterX, site, toSite, type FlightSpec } from "./a05Site";
import { along, lesterZone, phillipLevel, type GradeZone } from "./a05Grade";
import { A06_HOMES, homePoint, homeRing, OPEN_FLOORS } from "./a06Homes";
import type { Terrain } from "./terrain";

// Local axes follow the west wall of ICON and the Columbia face of Society.
// Both sets of coordinates are in metres, increasing east and south.
function frame(x: number, z: number, angle: number) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const point = (u: number, v: number) => site(x + c * u + s * v, z - s * u + c * v);
  const rect = (l: number, t: number, r: number, b: number): Vec2[] =>
    [point(l, t), point(l, b), point(r, b), point(r, t)];
  return { point, rect };
}
export const icon = frame(640, -322, 0.03235);
export const society = frame(695.38, -432.77, 0.02191);
export const ICON_LOT = "w627460651";
export const ICON_FLOOR = 6.06, SOCIETY_FLOOR = 6.47;
export const SOCIETY_LOT = "a06-society";
export type Block = [left: number, north: number, right: number, south: number, base: number, top: number];

// Separate the occupied wings from the overhead spans. The same schedule
// drives the collision, podiums and stepped rooflines.
export const iconBlocks: Block[] = [
  [-27.6, -64, 35, -44, 0, 20], [-27.6, 44, 35, 64, 0, 20],
  [-27.6, -44, -13, -25.8, 0, 19], [-27.6, 25.8, -13, 44, 0, 19],
  [-25.57, -25.8, -5, -7.8, 0, 19], [-25.57, 7.8, -5, 25.8, 0, 19],
  [-25.57, -7.8, -5, 7.8, 8.6, 19],
  [-26.5, -64, 7.4, -42, 20, 77.7], [-26.5, 42, 7.4, 64, 20, 77.7],
];
export const societyBlocks: Block[] = [
  [-13, 0, 10, 31.7, 0, 5], [-13, 100.4, 10, 130, 0, 5],
  [-13, 0, 11, 31.7, 5, 62.7], [-13, 100.4, 11, 130, 5, 71.8],
  [-5.5, 31.7, 11, 100.4, 5, 20.3],
];
function massing(b: Building, f: typeof icon, blocks: Block[], height: number): Building {
  const parts: BuildingPart[] = blocks.map(([x, z, u, v, minHeight, height]) =>
    ({ footprint: f.rect(x, z, u, v), minHeight, height }));
  return { ...b, height, parts };
}

/** The fuel station's yard and driveway mouths have paving of their own, with a concrete slab at the pumps. */
export const STATION_LOT = "a06-station", STATION_DRIVE = 6.5, STATION_PAVING = 0x70757b, PUMP_SLAB = 0xb3b1aa;
export const PUMP_RING: Vec2[] = ([[620.5, -436.2], [620.5, -418.8], [632.7, -418.8], [632.7, -436.2]] as Vec2[]).map(p => site(...p));

// Asphalt around the WCRI houses, the Columbia rows and the Lester
// apartments, in site metres.
const LOTS: Record<string, Vec2[]> = {
  // North drive, east aisle and the two rows of stalls south of Fenwick.
  w421343244: [[622.4, -245.6], [620.9, -245.6], [620.9, -250.7], [659.9, -250.9], [728.3, -250.9], [732.1, -249.2], [732.2, -245.9], [741.7, -245.9], [741.7, -232.9], [743.6, -230.9], [747.1, -230.9],
    [747.1, -159.3], [741.8, -158.4], [742.9, -153.4], [745.2, -150.9], [745.2, -143.4], [684, -143.4], [684, -148.8], [685.9, -148.8], [685.9, -155.1], [692, -155.1], [692, -149.6],
    [696.2, -149.6], [696.2, -155.1], [726.8, -155.1], [726.8, -149.4], [732.9, -151.4], [735.4, -156], [734.3, -158.6], [727.7, -158.6], [727.7, -232.3], [666.4, -232.3], [666.4, -233.9],
    [630, -233.9], [630, -214], [622.4, -214]],
  "a06-houses": [[633.4, -146.6], [633.7, -159.8], [642.4, -159.8], [642.5, -154.8], [651.6, -154.7], [651.6, -146.6]],
  w219954673: [[720.5, -379.1], [721.5, -327.9], [747, -328.3], [746.1, -379.1]],
  // One yard serves the fuel station and the garage, from both sidewalks back to ICON.
  [STATION_LOT]: [[615.2, -436.2], [615.2, -433.9], [612.6, -430.4], [608.6, -425.6], [607.6, -417.2], [607.6, -404.2], [609.4, -398.6], [613.4, -394.2], [617, -392.8], [641.5, -392.8], [646.5, -396.6], [677.2, -396.6],
    [677.2, -436.2], [668.9, -436.2], [668.9, -434.3], [658.1, -434.3], [658.1, -436.2], [651.1, -436.2], [651.1, -434.3], [639.4, -434.3], [639.4, -436.2]],
  "a06-rear-277": [[759.1, -138.4], [759.4, -122.9], [791.5, -123.4], [791.5, -127.7], [768.2, -127.4], [768, -138.4]],
  "a06-drive-343": [[752.1, -402.1], [752.1, -398.6], [783.6, -397.9], [793.4, -397.7], [793.4, -402.5], [783.7, -401.2]],
  "a06-drive-341": [[753, -379.35], [753.1, -375.6], [782.4, -375.65], [782.4, -379.3]],
  "a06-drive-333": [[760, -371.4], [760, -366.7], [781.7, -366.3], [781.7, -371.4]],
};
export const A06_LOTS: Record<string, Vec2[]> = Object.fromEntries(Object.entries(LOTS).map(([id, ring]) => [id, ring.map(([x, z]) => site(x, z))]));

const bays = (x: number, z: number, count: number, pitch: number, long: number, turn = false) =>
  ({ x, z, bays: count, step: (turn ? [0, pitch] : [pitch, 0]) as Vec2, depth: (turn ? [long, 0] : [0, long]) as Vec2, paint: "white" as const });
export const A06_BAY_ROWS = [
  bays(620.98, -250.44, 15, 2.6, 4.75), bays(660.13, -250.47, 24, 2.67, 4.97), bays(667.25, -237.32, 21, 2.67, 4.93),
  bays(741.97, -230.38, 26, 2.669, 5.03, true), bays(727.74, -229.21, 26, 2.669, 5.19, true), bays(696.32, -155, 11, 2.67, 5.1),
  ...[[723.29, -378.9], [723.52, -368.99], [723.65, -363.3], [723.93, -351.6], [724.06, -345.94], [724.4, -333.2]].map(([x, z]) => bays(x, z, 8, 2.72, 4.9)),
  bays(759.56, -137.93, 5, 2.717, 4.72, true),
  bays(617.4, -398.2, 8, 2.7, 4.9), bays(630.6, -407.9, 4, 2.7, 4.9), bays(658.2, -433.9, 4, 2.68, 4.9),
];

/** Lowered aprons on Lester as [side, z, width, depth from the curb]. */
export const A06_APRONS: [-1 | 1, number, number, number][] = [
  [-1, -400.1, 4.8, 5], [-1, -377.6, 4, 12.3], [-1, -368.9, 5.2, 12.8], [-1, -326.45, 4.3, 7], [-1, -306.6, 6, 8], [-1, -196.4, 7, 9], [-1, -125.5, 4.6, 5],
  [1, -382, 5.3, 4.7], [1, -350.9, 5.3, 4.7], [1, -344.4, 5.6, 4.7], [1, -317.8, 8, 4.7], [1, -296.8, 7, 4.7], [1, -273.6, 6.4, 4.7],
];
/** Asphalt behind them, as [side, apron z, width, ...points]. */
const LANES: [-1 | 1, number, number, ...Vec2[]][] = [
  [-1, -400.1, 4.6, [792, -400.1]], [-1, -377.6, 3.6, [781, -377.5]], [-1, -368.9, 4.6, [780.6, -368.9]],
  [-1, -326.45, 4.1, [770, -325.9], [755.4, -325.6]], [-1, -306.6, 5.4, [781, -307.8], [757.5, -308.6]], [-1, -196.4, 6, [781, -195.8], [760, -195.2]],
  [-1, -125.5, 4.2, [790, -125.5]],
  [1, -382, 5, [827, -382.6]], [1, -350.9, 5, [818.2, -351.2]], [1, -344.4, 5.2, [818.4, -344.7]], [1, -317.8, 7.6, [824.5, -318.3]], [1, -296.8, 6.6, [820.7, -297.1]],
];
/** Walks as [width, ...points]. Ends near a public sidewalk join it. */
export const A06_WALKS: [number, ...Vec2[]][] = [
  // WCRI: from Phillip, between the four houses and around the garden.
  [1.7, [608.6, -191.7], [614.6, -191.8], [616.2, -192.6], [618.4, -196], [621.6, -196.2]],
  [1.7, [609.6, -160.4], [616, -167], [618.2, -171.2], [621.1, -173.7], [623.8, -175.1], [634.2, -175.1]],
  [2.1, [631.7, -174.2], [631.7, -169.2]],
  [1.6, [618.9, -195.2], [619.9, -189], [621.2, -186.8], [624.7, -185.2], [645.4, -185.1]],
  [2.9, [645.4, -185.1], [645.4, -196.5], [644.4, -208.7]], [3.2, [645.2, -203], [640.4, -203]],
  [1.35, [645.4, -191.7], [655.4, -191.7]],
  [1.5, [645.4, -188.9], [653.8, -188.9], [655, -188], [657.9, -182.5], [657.9, -171]],
  [2.4, [652.2, -170.9], [659, -170.9]], [2.2, [659, -170.9], [659, -165.5]],
  [2.6, [661.4, -236.6], [661.4, -233.6]],
  [4.6, [678.6, -170], [678.6, -164.5], [675.2, -160], [675.2, -146]], [3, [679.2, -163.7], [681.6, -163.7]],
  [1.6, [686, -156], [726, -156]],
  [1.7, [727.2, -169.9], [728.6, -169.9]],
  [1.8, [683.5, -145.4], [684, -142.3], [683.4, -130.5], [683.2, -127.3]],
  // Columbia rows, with a short link to every back door.
  [1.75, [718.6, -428.3], [744.9, -428.3]], [1.4, [718.8, -398.6], [745.9, -398.6]], [3, [719.5, -380.7], [745.3, -380.7]],
  [1.2, [721, -328.1], [747.3, -328.1]], [1.4, [720.8, -312.9], [745.8, -312.9]], [2.2, [724.5, -312.9], [724.5, -278.1]], [1.65, [710.3, -278.1], [747.4, -278.1]],
  ...[724.9, 727.8, 734.1, 737.1, 743.4].map((x): [number, ...Vec2[]] => [1.1, [x, -428.3], [x, x > 731 && x < 740 ? -426.6 : -425.5]]),
  ...[725, 736.8, 743.6].map((x): [number, ...Vec2[]] => [1.1, [x, -436.4], [x, -428.3]]),
  ...[725.6, 728.6, 734.9, 737.9, 744.2].map((x): [number, ...Vec2[]] => [1.1, [x, -398.6], [x, x > 731 && x < 740 ? -396.5 : -395.4]]),
  ...[727.4, 730.4, 736.7, 739.7, 745.9].map((x): [number, ...Vec2[]] => [1.1, [x, -328.1], [x, x > 733 && x < 742 ? -326.3 : -325.2]]),
  ...[-305.5, -298.9, -295.8, -289.2, -286.1].map((z): [number, ...Vec2[]] => [1.1, [724.5, z], [z > -302 && z < -292 ? 728.4 : 729.5, z]]),
  ...[705.8, 710.5, 712.8, 717.5, 719.9, 724.6, 727, 731.6, 734, 738.7, 741.1, 745.7].map((x): [number, ...Vec2[]] => [1, [x, -278.1], [x, x > 715 && x < 736 ? -274 : -274.9]]),
  // The two homes at the Lester corner.
  [1.1, [747.6, -427.6], [752.7, -427.6]], [1.1, [766.5, -427.6], [761.9, -427.6]],
  [1.1, [773.4, -436.2], [773.4, -427.9]], [1.1, [777.8, -436.2], [777.8, -427.9]], [1.2, [772.6, -428.1], [778.6, -428.1]],
  // Lester fronts, from the sidewalk to each entrance.
  [2.3, [790, -396], [784.9, -396]], [2, [790, -383.6], [781.2, -383.6]], [3.4, [790, -356.2], [787.6, -356.2]],
  [3, [790, -335.4], [787.6, -335.4]], [2, [790, -319.55], [788.4, -319.55]], [3.1, [793, -279.7], [786.4, -279.7]],
  [2.9, [793, -223.95], [792.7, -223.95]], [2.9, [794, -167.6], [789.7, -167.5]], [1.9, [795, -131.4], [790.8, -131.4]],
  // East side
  ...([[-372.73, 1.74, 10], [-354.62, 2, 9], [-338.84, 1.84, 9.6], [-327.13, 1.77, 9], [-307.01, 1.84, 8.5], [-290.22, 1.7, 9.4], [-262.16, 1.9, 8.6], [-255.02, 2.1, 4.8], [-247.9, 1.86, 4.8],
    [-234.26, 3, 4.8], [-207.3, 2, 4.8]] as const).map(([z, width, deep]): [number, ...Vec2[]] => [width, [lesterX(z) + 8, z], [lesterX(z) + 7.9 + deep, z]]),
];
export const A06_DRIVES: [number, ...Vec2[]][] = [
  // WCRI loop: in from Phillip on the north side, out on the south.
  [5.4, [597.7, -242.4], [606.2, -242.4], [663.5, -242], [735.5, -241.4], [737.3, -230], [737.3, -155.5], [735, -148.6], [729, -146.2], [719.7, -146.1], [684, -146.1], [676.5, -143.6], [668, -143.2], [652, -143.2], [645, -144.8], [608.9, -144.8], [600.7, -144.6]],
  // Lane beside the Columbia rows and the two driveways at the corner homes.
  [6.2, [715.9, -446.7], [715.5, -436.2], [716.6, -414], [717.5, -390], [717.9, -379], [718.5, -330], [719.8, -310], [720.8, -279.4]],
  [3.9, [747.6, -446.5], [747.6, -412.5]], [3.5, [766.5, -446.4], [766.5, -414.9]],
];

/** Mouths of the station yard on Columbia and Phillip. */
const STATION_DRIVES: Vec2[][] = [...[618.4, 636.1, 654.6, 672.4].map((x): Vec2[] => [[x, -447], [x, -432]]), [[592.4, -413.4], [611, -413.7]]];

/** Steps up to the raised entrances and the garden inside Fenwick. */
export const a06Flights: FlightSpec[] = [
  { x: 661.37, z: -230.73, dx: 0, dz: -1, width: 2.33, landing: 0.5, top: 9.39, run: 3 },
  { x: 679.87, z: -171.34, dx: 0, dz: 1, width: 2.67, landing: 0.5, top: 9.39 },
  { x: 658.01, z: -191.7, dx: -1, dz: 0, width: 1.32, landing: 2.3, top: 9.39, run: 2.4 },
  { x: 791.5, z: -223.95, dx: 1, dz: -0.027, width: 3.6, landing: 3.3, top: 10.9 },
  { x: 784.9, z: -396, dx: 1, dz: 0.02, width: 2.2, landing: 1.8, top: 8.83 },
  { x: 787, z: -356.2, dx: 1, dz: -0.02, width: 3.7, landing: 2.9, top: 9.42 },
  { x: 787.1, z: -335.35, dx: 1, dz: -0.03, width: 3.2, landing: 2.3, top: 9.28 },
  { x: 756.6, z: -334.35, dx: -1, dz: 0.03, width: 1.6, landing: 1.2, top: 8.33 },
  { x: 787.9, z: -319.55, dx: 1, dz: -0.02, width: 2.1, landing: 2.6, top: 9.42 },
  ...[751.7, 762.9].map((x): FlightSpec => ({ x, z: -426.3, dx: 0, dz: -1, width: 2, landing: 0.7, top: 8.3, tread: 0.3 })),
  ...[751.2, 763.4].map((x): FlightSpec => ({ x, z: -415.8, dx: 0, dz: 1, width: 1.3, landing: 0.9, top: 8.3, tread: 0.3 })),
  ...[773.4, 777.6].map((x): FlightSpec => ({ x, z: -425.8, dx: 0, dz: -1, width: 1.5, landing: 0.6, top: 9.12, tread: 0.3 })),
];

const near = (a: Vec2, b: Vec2, reach: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
/** Mapped paths that the layout above replaces. */
function replaced(p: Path): boolean {
  const pts = p.points.map(q => toSite(...q)), inside = (l: number, t: number, r: number, b: number) => pts.every(([x, z]) => x > l && x < r && z > t && z < b);
  if (p.kind === "footway") return inside(607, -243, 737, -127) || inside(606.8, -209, 660, -156);
  if (p.kind !== "service") return false;
  return inside(590, -448, 675, -391) || near(pts[0], [597.7, -242.4], 1.5) || near(pts[0], [715.9, -446.7], 1) && pts[1][1] > -440 || near(pts[0], [755.4, -325.8], 1);
}

export function withA06Access(world: WorldData): WorldData {
  const buildings = world.buildings.map((b): Building => {
    if (b.id === "w553423731") return massing(b, icon, iconBlocks, 80.2);
    if (b.id === "w957225261") return massing(b, society, societyBlocks, 74.7);
    if (b.id === "w143670688") return { ...b, minHeight: 4.45, height: 5.37 };
    const home = A06_HOMES[b.id];
    if (!home) return b;
    const footprint = homeRing(home), height = home.roof[1], open = OPEN_FLOORS[b.id];
    const parts = open && [{ footprint: open.core.map(([u, v]) => homePoint(home, u, v)), height }, { footprint, minHeight: open.clear - 0.3, height }];
    return { ...b, footprint, holes: undefined, height, parts };
  });
  const joins: Vec2[] = [];
  // Ends beside a public sidewalk move onto its centreline.
  const snap = (p: Vec2): Vec2 => {
    let best = 4, at = p;
    for (const { kind, points } of world.paths) if (kind === "sidewalk") for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], u = b[0] - a[0], v = b[1] - a[1], l = u * u + v * v;
      const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / l)) : 0, q: Vec2 = [a[0] + t * u, a[1] + t * v];
      const gap = Math.hypot(p[0] - q[0], p[1] - q[1]);
      if (gap < best) [best, at] = [gap, q];
    }
    if (at !== p) joins.push(at);
    return at;
  };
  const drives: [number, ...Vec2[]][] = [...A06_DRIVES, ...STATION_DRIVES.map((line): [number, ...Vec2[]] => [STATION_DRIVE, ...line])];
  const added: Path[] = drives.map(([width, ...points]) => ({ kind: "service", width, points: points.map(p => site(...p)) }));
  for (const [width, ...points] of A06_WALKS) {
    const line = points.map(p => site(...p)), [x, z] = points[0];
    // Only these ends face a public sidewalk.
    if (x < 611 || z < -436 || x > 786) line[0] = x > 786 && x < 800 ? lesterWalk(world.paths, -1, z) : snap(line[0]);
    if (x > 786 && x < 800) joins.push(line[0]);
    added.push({ kind: "footway", width, points: line });
  }
  for (const [side, z, width, depth] of A06_APRONS) {
    const node = lesterWalk(world.paths, side, z), end = lesterPoint(z, side * (LESTER_WIDTH / 2 + depth));
    joins.push(node);
    added.push({ kind: "footway", width, points: [lesterPoint(z, side * (LESTER_WIDTH / 2 - 0.1)), node, end] });
    const lane = LANES.find(l => l[0] === side && l[1] === z);
    if (lane) added.push({ kind: "service", width: lane[2], points: [end, ...(lane.slice(3) as Vec2[]).map(p => site(...p))] });
  }
  const paths = world.paths.filter(p => !replaced(p)).map((p): Path => {
    const [e, n] = p.points[0], last = p.points.length - 1;
    // The old Society driveway ran through the north tower. Keep the curb
    // opening, then follow the west aisle to both cross aisles under the deck.
    if (p.kind === "service" && e === 328.75 && n === 756.45) {
      return { ...p, width: 4, points: [p.points[0], society.point(-15.6, -3), society.point(-15.6, 35),
        society.point(8.6, 35), society.point(8.6, 97), society.point(-10, 97), society.point(-10, 35)] };
    }
    // The court behind 318 Lester starts at its apron.
    if (p.kind === "service" && near(toSite(...p.points[last]), [803, -274.6], 1.5) && near(toSite(...p.points[last - 1]), [810.3, -274.8], 1.5)) {
      return { ...p, points: [...p.points.slice(0, -2), lesterPoint(-273.6, LESTER_WIDTH / 2 + 4.7)] };
    }
    return p.kind === "sidewalk" ? joinSidewalk(p, joins) : p;
  });
  const lots = (world.parking ?? []).map(lot => A06_LOTS[lot.id] ? { ...lot, footprint: A06_LOTS[lot.id], holes: undefined } : lot);
  for (const [id, footprint] of Object.entries(A06_LOTS)) if (id.startsWith("a06-")) lots.push({ id, footprint, surveyed: id === STATION_LOT });
  lots.push({ id: SOCIETY_LOT, footprint: society.rect(-12.5, 31.7, 12, 100.4) });
  return { ...world, buildings, paths: [...paths, ...added], parking: lots };
}

// Ground levels. Heights above sea level at the finished surface.
const box = (l: number, t: number, r: number, b: number): Vec2[] => [[l, t], [r, t], [r, b], [l, b]];
const blend = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
const ease = (a: number, b: number, t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return a + (b - a) * u * u * (3 - 2 * u);
};
/** A ramp with slightly rounded ends. */
const climb = (a: number, b: number, t: number) => (blend(a, b, t) + ease(a, b, t)) / 2;
/** Lots that share the paving of the drives through them, so no seam shows where they meet. */
export const A06_JOINED_LOTS = new Set([...Object.keys(LOTS), ICON_LOT, SOCIETY_LOT,
  // Behind Lester, across it, and on the lane below Clayfield
  "w627460656", "w627460657", "w1206523415", "w406327162", "w406327161"]);
/** Lots that climb with the hill instead of standing level. */
export const A06_SLOPED_LOTS = new Set([...Object.keys(LOTS), "w627460656", "w627460657"]);
export function a06LotLevels(lift: number): Record<string, number> {
  return { [ICON_LOT]: ICON_FLOOR - lift - 0.22, [SOCIETY_LOT]: SOCIETY_FLOOR - lift };
}

const profile = (...knots: [number, number][]) => (at: number) => (along(knots, at - 3) + along(knots, at - 1) + along(knots, at + 1) + along(knots, at + 3)) / 4;
export const northDrive = profile([606, 6.02], [610, 6.1], [625, 6.3], [648, 7], [676, 7.9], [705, 8.3], [726, 8.5], [741, 8.66]);
export const eastAisle = profile([-246, 8.55], [-240, 8.62], [-226, 8.85], [-211, 9.35], [-200, 9.6], [-185, 9.75], [-165, 9.8], [-153, 9.98], [-143, 10]);
export const southDrive = profile([606, 6.05], [625, 6.43], [641, 6.79], [656, 7.2], [669, 7.47], [676, 8], [684, 8.5], [698, 9.1], [712, 9.6], [726, 9.9], [736, 10]);
export const rowsLane = profile([-437, 6.95], [-430, 7.15], [-414, 7.46], [-390, 7.5], [-374, 7.56], [-350, 7.7], [-342, 7.8], [-331, 8.1], [-326, 8.15], [-302, 8.25], [-286, 8.55], [-279, 8.82], [-274, 8.92]);
/** Raised garden between the wings of Fenwick, and its retaining wall. */
export const GARDEN = 9.39;
export const GARDEN_RING: Vec2[] = [[660.07, -230.73], [662.72, -230.73], [662.72, -223], [666.24, -223], [666.24, -217.02], [713.27, -217.02], [713.27, -171.34], [660.07, -171.34]];

/** Paving with a set level. The lawn eases back to the survey within `reach` metres of it. */
interface Feature { area: [number, number, number, number]; level: number | ((x: number, z: number) => number); reach: number }
const FEATURES: Feature[] = [
  // Each group of rows stands on one level, a step above the lane.
  { area: [724.4, -427.4, 745.6, -414.2], level: 7.68, reach: 4.6 }, { area: [724.4, -399.3, 746.1, -386.5], level: 7.85, reach: 4.6 },
  { area: [724, -328.8, 747.4, -312.1], level: 8.31, reach: 3 }, { area: [723.4, -308.6, 741, -288], level: 8.5, reach: 5 }, { area: [704, -279, 747.6, -262], level: 8.88, reach: 5 },
  { area: [712, -437, 719.8, -379], level: (_, z) => rowsLane(z), reach: 4.4 }, { area: [713.5, -382.3, 747, -330.4], level: (_, z) => rowsLane(z), reach: 1.6 },
  { area: [715, -330.4, 722, -279.2], level: (_, z) => rowsLane(z), reach: 1.4 },
  // WCRI drives and stalls, then the doorsteps of the four houses.
  { area: [606, -251, 727.7, -232.4], level: northDrive, reach: 2.5 }, { area: [622.4, -232.4, 630, -214], level: northDrive, reach: 3 },
  { area: [606, -149.6, 734.5, -141.9], level: southDrive, reach: 1.8 }, { area: [633.4, -159.8, 651.6, -146.6], level: southDrive, reach: 2.5 }, { area: [685.9, -158, 727, -146], level: southDrive, reach: 0.8 },
  { area: [651, -146, 676.2, -140.2], level: southDrive, reach: 1.6 },
  { area: [727.4, -246, 747.2, -143.3], level: (_, z) => eastAisle(z), reach: 3.5 },
  { area: [672.8, -170.4, 682, -149.2], level: (_, z) => along([[-169, 9.05], [-165, 8.89], [-162.5, 8.82], [-155, 8.25], [-149, 8]], z), reach: 2 },
  { area: [639, -204.8, 641, -201.2], level: 8.19, reach: 2.2 }, { area: [641.5, -209.7, 646, -208.2], level: 8.2, reach: 2.4 },
  { area: [651.8, -172, 653.6, -166.9], level: 8.8, reach: 2 }, { area: [657.2, -166.2, 661, -164.6], level: 8.8, reach: 2 },
  // Lester: level at the lobbies and garages, sloping drives between.
  { area: [789.4, -171.4, 793, -163.6], level: 11.45, reach: 2 }, { area: [786, -284.2, 790.8, -275.2], level: 9.5, reach: 2.4 },
  { area: [764.8, -178, 768.4, -175], level: 9.82, reach: 1.8 }, { area: [765.2, -158.6, 768.9, -155.6], level: 9.97, reach: 1.8 },
  { area: [763.6, -234.2, 767, -231.3], level: 9.4, reach: 1.8 }, { area: [764, -215, 767.5, -212], level: 9.55, reach: 1.8 },
  { area: [772, -428.9, 779.3, -426.4], level: 8.15, reach: 2.5 },
  { area: [754.6, -396.3, 757, -393.6], level: 8, reach: 2 }, { area: [780.9, -385.8, 783.5, -381.4], level: 8.5, reach: 2 }, { area: [754.8, -383.6, 757.4, -381], level: 8.1, reach: 2.4 },
  { area: [753, -379.5, 783, -375.5], level: x => along([[753, 8.15], [764, 8.25], [776, 8.45], [783, 8.5]], x), reach: 1.6 },
  { area: [752, -402.4, 784.4, -398], level: x => along([[752, 8], [764, 8.1], [776, 8.35], [784, 8.4]], x), reach: 1.4 },
  { area: [760, -371.5, 783, -366], level: x => along([[770, 7.75], [776, 7.95], [784, 8.4]], x), reach: 1.4 }, { area: [754.9, -363, 757.4, -360], level: 7.75, reach: 2 },
  { area: [768, -133.5, 768.9, -130.3], level: 12.13, reach: 2 }, { area: [790.5, -133, 792.5, -129], level: 12.33, reach: 2 },
];
const smooth = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u); };
function shaped(base: number, features: Feature[], x: number, z: number): number {
  let h = base;
  for (let i = 0; i < features.length; i++) {
    const f = features[i];
    const r = f.reach;
    const a = f.area;
    if (x <= a[0] - r || x >= a[2] + r || z <= a[1] - r || z >= a[3] + r) continue;
    const dx = x < a[0] ? a[0] - x : x > a[2] ? x - a[2] : 0;
    const dz = z < a[1] ? a[1] - z : z > a[3] ? z - a[3] : 0;
    const d2 = dx * dx + dz * dz;
    if (d2 >= r * r) continue;
    const gap = d2 > 0 ? Math.sqrt(d2) : 0;
    const lv = f.level;
    h += ((typeof lv === "number" ? lv : lv(x, z)) - h) * smooth(1 - gap / r);
  }
  return h;
}

/** Lots and buildings across Columbia keep their level beside the regraded street. */
export function a06Holds(lots: ParkingLot[], buildings: Building[]): GradeZone[] {
  const keep = (footprint: Vec2[], holds: number): GradeZone => ({ ring: footprint.map(p => toSite(...p)), holds, level: (_x, _z, ground) => ground });
  return [...lots.map(l => keep(l.footprint, 2.5)), ...buildings.map(b => keep(b.footprint, 2))]
    .filter(({ ring }) => ring.some(([x, z]) => x > 590 && x < 800 && z > -480 && z < -445) && ring.every(([, z]) => z < -445));
}

const columbiaFront = (x: number, hall: number) => blend(5.8, hall, (x - 592) / 88);
/** Columbia between Phillip and Lester, level from one sidewalk to the other. Both sides of the street meet it. */
export function columbiaGrade(terrain: Terrain): (x: number, ground: number) => number {
  const hall = a06LotLevels(terrain.parkingLift)[SOCIETY_LOT];
  return (x, h) => {
    const level = x < 680 ? columbiaFront(x, hall) : along([[698, hall], [711, 6.45], [720, 6.63], [735, 6.88], [750, 7.11], [798, 8.08]], x);
    return ease(h, level, Math.min((x - 592) / 25, (792 - x) / 20));
  };
}

export function a06Grades(terrain: Terrain): GradeZone[] {
  const lift = terrain.parkingLift, levels = a06LotLevels(lift);
  const lobby = ICON_FLOOR - lift, court = levels[ICON_LOT], hall = levels[SOCIETY_LOT];
  const iconLevel = (x: number, z: number) => {
    const east = x - 0.03235 * (z + 322);
    return east < 614 ? blend(phillipLevel(z), lobby, (east - 606) / 8) : blend(lobby, court, (east - 614) / 21);
  };
  const frontage = (x: number) => columbiaFront(x, hall), beside = columbiaGrade(terrain);
  const columbia = (x: number, _z: number, h: number) => beside(x, h);
  // The survey picks up shrubs and old foundations. Average it over a few metres.
  const sx0 = 600, sz0 = -442, sw = 230, sd = 312;
  const surveyCache = new Float32Array(sw * sd);
  const surveyMask = new Uint8Array(sw * sd);
  const cell = (x: number, z: number) => {
    const xi = x - sx0, zi = z - sz0;
    if (xi >= 0 && xi < sw && zi >= 0 && zi < sd) {
      const idx = zi * sw + xi;
      if (surveyMask[idx]) return surveyCache[idx];
      let h = 0;
      for (const u of [-3, -1.5, 0, 1.5, 3]) for (const v of [-3, -1.5, 0, 1.5, 3]) h += terrain.surveyAt(...site(x + u, z + v));
      h *= 0.04;
      surveyCache[idx] = h;
      surveyMask[idx] = 1;
      return h;
    }
    let h = 0;
    for (const u of [-3, -1.5, 0, 1.5, 3]) for (const v of [-3, -1.5, 0, 1.5, 3]) h += terrain.surveyAt(...site(x + u, z + v));
    return h * 0.04;
  };
  const survey = (x: number, z: number) => {
    const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j;
    return (cell(i, j) * (1 - u) + cell(i + 1, j) * u) * (1 - v) + (cell(i, j + 1) * (1 - u) + cell(i + 1, j + 1) * u) * v;
  };
  const ground = (x: number, z: number) => terrain.heightAt(...site(x, z)), lester = lesterZone(ground);
  const curbside = (z: number) => lesterX(z) - 9.4;
  const lesterFront = Array.from({ length: 12 }, (_, i): Vec2 => [curbside(-140 - 26 * i), -140 - 26 * i]);
  return [
    { ring: GARDEN_RING.map(([x, z]): Vec2 => [x + (x < 661 ? 0.2 : 0), z + (z < -230 ? 0.2 : z > -172 ? -0.2 : 0)]), level: () => GARDEN - lift },
    // The station yard is a single plane. It carries on from Columbia's sidewalk to the bank beside ICON's north wall.
    { ring: box(600, -434, 676, -388.3), level: (x, z, h) => {
      const level = ease(phillipLevel(z), frontage(x), (x - 603) / 4.4);
      return ease(iconLevel(x, z), blend(columbia(x, z, h), level, (z + 434) / 4), (-389.9 - z) / 2.7);
    } },
    { ring: [[600, -390], [678, -390], [682.4, -255.3], [600, -255.3]], level: iconLevel },
    { ring: box(676, -439, 711.4, -298), level: (x, z) => {
      // Cross the driveway at the lobby level. Fall towards ICON only
      // in the narrow verge west of the parking court.
      const gap = 682.7 + 0.022 * (z + 433) - x;
      const level = blend(hall, court, (gap / 4) * Math.max(0, Math.min(1, (z + 395) / 12)));
      return climb(columbia(x, z, hall), level, (z + 436) / 3);
    } },
    // Across Columbia the surveyed heights climb east to Lester. Preserve
    // the cross-street junction, leaving the north and south walks level.
    { ring: box(592, -457, 792, -434), level: columbia },
    // The lawns and drives on the north side come down to that walk.
    ...([[718, 736, -461.8], [736, 792, -466.6]] as const).map(([l, r, top]): GradeZone =>
      ({ ring: box(l, top, r, -457), level: (x, z, h) => climb(ground(x, top), columbia(x, z, h), (z - top) / (-457 - top)) })),
    // Around the WCRI houses, up to the public walk and the lot behind.
    { ring: [[609, -253], [749, -253], [749, -137.6], [611.5, -137.6]], level: (x, z, h) => {
      const street = 608.8 + 0.027 * (z + 208), level = shaped(survey(x, z), FEATURES, x, z) - lift;
      // The bank below Clayfield starts at the edge of the drive.
      const foot = x < 660 ? blend(-142, -140.2, (x - 643) / 6) : blend(-140.2, -143.3, (x - 676) / 6);
      return ease(phillipLevel(z), blend(level, h, (z - foot) / (-137.6 - foot)), (x - street) / 7);
    } },
    // Behind the Columbia rows and the Lester apartments.
    { ring: [[711.4, -434], [curbside(-434), -434], ...[...lesterFront].reverse(), [749, -140], [749, -261.5], [702, -261.5], [702, -282], [711.4, -282]], level: (x, z, h) => {
      const v = Math.max(z, -427.4), level = shaped(survey(x, v), FEATURES, x, v) - lift, back = curbside(z);
      const street = ease(level, lester.level(back, z, ground(back, z)), 1 - (back - x) / 5);
      return climb(columbia(x, z, h), ease(h, street, (-140 - z) / 4), (z + 434) / 6.6);
    } },
  ];
}
