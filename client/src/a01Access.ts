import type { Path, Vec2, WorldData } from "@wc/shared";

// Lester garage apron and downhill roll-up door. Google satellite and M3cpOE1GPyIu1zIiAVhXFQ,
// May 2025. The OSM centreline continues through the door to the elevated rear parking deck.
export const LESTER_RAMP: [Vec2, Vec2] = [[878.37, 66.53], [864.31, 55.25]];

// Google satellite, A01. The three western drives end at the sidewalk in the source data.
// Continue each across the verge to the Lester centreline, including the shared fork at 201.
const LESTER_DRIVES: [Vec2, Vec2][] = [
  [LESTER_RAMP[0], [885.23, 72.03]],
  [[833.75, 122.25], [841.8, 128.72]],
  [[790.45, 175.82], [798.09, 181.98]],
];

// Measured wall normals intersect the University and Lester sidewalks at
// these stations. The wider walk belongs to the stair at 181 Lester.
export const streetEntries: Record<string, { door: Vec2; sidewalk: Vec2; width: number }> = {
  w675914969: { door: [680, 215.34], sidewalk: [674.41, 222.30], width: 3.5 },
  w204016365: { door: [753.9, 211.69], sidewalk: [758.76, 215.36], width: 3.5 },
  w204016364: { door: [802.6, 147.9], sidewalk: [808.89, 153.04], width: 3.5 },
  w421343149: { door: [848.05, 92.85], sidewalk: [853.73, 97.41], width: 7.6 },
};

// Extend the last few metres of the side paths up to the wall.
const sideDoors: [Vec2, Vec2][] = [
  [[651.71, -20.85], [652.92, -19.88]], [[682.73, -67.6], [684.89, -70.33]],
  [[634.11, -38.92], [632.89, -37.38]], [[757.58, -9.56], [756.56, -10.39]],
  [[609.56, 114.8], [610.02, 115.19]],
];

// Survey stations from the exterior doors and apron edges of UniversityPlace,
// UWPCourts and UWPTowers (hanzpo/waterloo c237f94). The campus grid is
// rotated relative to the residence wings. Measure along the front from
// the door, with positive depth pointing out onto the approach.
const nw: Vec2 = [-0.623, 0.782];
const se: Vec2 = [0.623, -0.782];
const ne: Vec2 = [0.782, 0.623];
const sw: Vec2 = [-0.782, -0.623];

function frontage(door: Vec2, normal: Vec2, left: number, right: number, landing: number, depth = 0) {
  const [u, v] = normal;
  const point = (s: number, d: number): Vec2 =>
    [door[0] - v * s + u * d, door[1] + u * s + v * d];
  return { door, normal, left, right, depth, landing, point, centre: point(0, landing / 2) };
}

export const residences = {
  wilmotNorth: frontage([512.02, 106.01], nw, 5.52, 8.49, 2.3, 4.95),
  wilmotSouth: frontage([523.37, 15.78], se, 5.3, 8.87, 2.54, 2.3),
  wellesleyNorth: frontage([551.07, 123.15], nw, 8.35, 5.84, 2.3, 3.9),
  wellesleySouth: frontage([635.46, 91.19], se, 7.81, 6.11, 2.65, 4.9),
  waterlooNorth: frontage([616.89, -37.7], nw, 7.94, 6.43, 1.94, 3.7),
  waterlooSouth: frontage([701.38, -69.35], se, 8.88, 6.63, 2.62, 4.3),
  woolwichNorth: frontage([780.03, 57.7], ne, 8.22, 5.86, 2.43, 5.25),
  woolwichSouth: frontage([747.97, -26.35], sw, 7.62, 5.9, 2.51, 4.4),
  eby: frontage([593.38, 20.49], nw, 10.08, 10.08, 3.02),
  beck: frontage([677.03, 17.91], se, 9.8, 10.25, 2.34),
};
export type ResidenceFrontage = ReturnType<typeof frontage>;

// Use the same paths for terrain grading, rendering, furniture clearance and both maps.
export function withA01Access(world: WorldData): WorldData {
  const same = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.12;
  const paths: Path[] = [];
  const connected = new Set<Vec2>();
  const entrances = [...(world.entrances ?? [])];
  const walk = (width: number, ...points: Vec2[]) => paths.push({ kind: "footway", width, points });
  const approach = (entry: ResidenceFrontage, width: number, ...points: Vec2[]) => {
    // Stop the routing graph in front of the collision shell. The transverse
    // landing reaches the sill and shares its middle node with the ramp.
    const { left, right, landing, point, centre, door } = entry;
    const half = landing / 2;
    // Leave clearance where the Waterloo wing returns across the landing.
    const start = entry === residences.waterlooNorth ? -7 : -left;
    walk(landing, point(start, half), centre, point(right, half));
    walk(width, centre, ...points);
    const old = entrances.findIndex(e => Math.hypot(e.pos[0] - door[0], e.pos[1] - door[1]) < 5.6);
    if (old < 0) entrances.push({ kind: "yes", pos: door });
    else entrances[old] = { ...entrances[old], pos: door };
  };
  const r = residences;
  // Continue the short service spurs into the facing drive. Split each
  // receiving line at the same station so the junction has a shared node.
  const northLoop: Vec2 = [671.38, 145.68];
  const lesterFork: Vec2 = [774.05, 158.1];
  const beckAisle: Vec2 = [685.60, 7.21];
  const wellesleyTurn = r.wellesleyNorth.point(0, 6.2);
  const wellesleyFork = r.wellesleyNorth.point(-4.8, 6.2);
  const wilmotTurn = r.wilmotNorth.point(0, 6.3);
  for (const path of world.paths) {
    const [a, b] = path.points;
    if (!b) { paths.push(path); continue; }
    if (path.kind === "footway" && same(a, [852.57, 98.86]) && same(b, [846.81, 94.39])) continue;
    if (path.kind === "sidewalk" && (same(a, [726.96, 252.08]) || same(a, [554.92, 162.46]))) {
      const points = [a];
      for (const next of path.points.slice(1)) {
        const [x, y] = points[points.length - 1];
        for (const { door, sidewalk, width } of Object.values(streetEntries)) {
          const distance = Math.hypot(sidewalk[0] - x, sidewalk[1] - y) +
            Math.hypot(next[0] - sidewalk[0], next[1] - sidewalk[1]);
          if (distance > Math.hypot(next[0] - x, next[1] - y) + 0.001) continue;
          points.push(sidewalk);
          // Leave a routable waypoint in front of the wall / lobby stairs.
          const t = width > 4 ? 0.46 : 0.20;
          walk(width, sidewalk, [door[0] + (sidewalk[0] - door[0]) * t, door[1] + (sidewalk[1] - door[1]) * t], door);
          const existing = entrances.findIndex(e => Math.hypot(e.pos[0] - door[0], e.pos[1] - door[1]) < 2.2);
          if (existing < 0) entrances.push({ kind: "yes", pos: door });
          else entrances[existing] = { ...entrances[existing], pos: door };
        }
        points.push(next);
      }
      paths.push({ ...path, points });
      continue;
    }
    // The access lane opens into the CMH receiving court. The last
    // section, where the two sidewalks converge, is pedestrian space.
    if (path.kind === "service" && same(a, [612.53, -81.37]) && same(b, [608.55, -70.65])) {
      paths.push({ ...path, points: [a, b, [608.84, -67.56], [609.96, -55.7]] });
      continue;
    }
    // Waterloo North: the CMH walk passes in front of the brick link.
    if (path.kind === "footway" && same(a, [602.9, -11.36]) && same(b, [618.76, -31.94])) {
      walk(2.34, a, [609.12, -18.32], [619.53, -29.1]);
      // The through walk is set back from the wall. Carry the full door
      // width across that setback, including both jambs.
      walk(3.2, [609.12, -18.32], [607.79, -19.44]);
      entrances.push({ kind: "yes", pos: [607.79, -19.44] });
      continue;
    }
    if (path.kind === "footway" && same(a, [629.23, 6.64])) {
      walk(2.21, a, [630.43, 2.15], [630.19, -3.17], [629.03, -7.99],
        [624.6, -13.85], [623.86, -16.18], [625.1, -20.59], [625.8, -24.45]);
      continue;
    }
    if (path.kind === "footway" && same(a, [625.8, -24.45]) && same(b, [620.43, -28.34])) {
      const join: Vec2 = [615.74, -36.25];
      walk(2.21, a, [621.12, -28.01], [619.53, -29.1], [619.74, -31.69],
        [618.77, -33.64], join, [610.26, -40.61], [609.56, -41.33]);
      approach(r.waterlooNorth, 2.64, join);
      continue;
    }
    if (path.kind === "footway" && same(a, [611.16, -42.99])) {
      walk(3.4, a, [609.56, -41.33], [608.46, -40.07]);
      continue;
    }
    if (path.kind === "footway" && same(a, [719.04, -34.23]) && same(b, [747.26, -20.88])) {
      const turn = r.woolwichSouth.point(0, 5.5);
      walk(2.72, a, [733.7, -37.8], turn);
      approach(r.woolwichSouth, 2.72, turn);
      continue;
    }
    if (path.kind === "footway" && same(a, [806.77, 68.88])) {
      approach(r.woolwichNorth, 2.79, [785.49, 62.04], [791.51, 61.07], b, a);
      continue;
    }
    if (path.kind === "footway" && same(a, [782.54, 58])) {
      walk(2.1, [785.49, 62.04], b);
      continue;
    }
    // Wellesley South. The UniversityPlace plan (hanzpo/waterloo c237f94)
    // has a 4.24 m paved approach and separate arms to the vestibule.
    if (path.kind === "service" && same(a, [654.8, 73.46]) && same(b, [645.16, 93.25])) {
      paths.push({ ...path, sharedWalk: true, width: 4.24, points: [a, [650.49, 78.06], [648.16, 83.36], [642.59, 94.9], [639.03, 101.57]] });
      continue;
    }
    if (path.kind === "footway" && same(a, [633.33, 115.51]) && same(b, [641.13, 101.52])) {
      paths.push({ ...path, width: 4.24, points: [a, [639.03, 101.57]] });
      continue;
    }
    if (path.kind === "footway" && same(a, [645.16, 93.25]) && same(b, [632.3, 86.86])) {
      const fork: Vec2 = [638.88, 86.91];
      const east = r.wellesleySouth.point(r.wellesleySouth.right, r.wellesleySouth.landing / 2);
      walk(r.wellesleySouth.landing, east, [642.59, 94.9]);
      walk(2.69, [648.16, 83.36], [644.04, 82.61], fork);
      approach(r.wellesleySouth, 2.72, fork);
      continue;
    }
    if (path.kind === "footway" && same(a, [553.54, 128.6])) {
      walk(2.48, wellesleyFork, wellesleyTurn, r.wellesleyNorth.point(8, 6.2), [536.86, 111.28]);
      continue;
    }
    // Both zebra crossings feed a single concrete walk in front of the landing.
    if (path.kind === "footway" && same(a, [549.07, 139.73])) {
      walk(2.48, a, wellesleyFork);
      continue;
    }
    if (path.kind === "footway" && same(a, [559.39, 151.1])) {
      walk(2.48, a, wellesleyFork);
      continue;
    }
    if (path.kind === "footway" && same(a, [552.32, 122.99])) {
      approach(r.wellesleyNorth, 2.72, wellesleyTurn);
      continue;
    }
    // Commons: the imported through-lines are indoor passages. Terminate
    // the two outdoor routes at the garden and parking-side vestibules.
    if (path.kind === "footway" && same(a, [594.56, 43.98])) {
      walk(2.31, a, b);
      continue;
    }
    if (path.kind === "footway" && same(a, [615.62, 23.89])) continue;
    if (path.kind === "footway" && same(a, [628.43, 8.06])) {
      walk(2.38, [629.23, 6.64], [637.05, 8.86], [643.53, 12.23], [653.36, 20.39]);
      walk(2.77, [637.05, 8.86], [635.59, 10.67]);
      entrances.push({ kind: "yes", pos: [635.59, 10.67] });
      continue;
    }
    if (path.kind === "footway" && same(a, [653.36, 20.39])) {
      walk(2.25, a, [650.71, 22.78]);
      continue;
    }
    if (path.kind === "footway" && same(a, [652.14, 34.79])) {
      walk(2.25, [651.89, 33.54], b, [654.93, 42.75]);
      continue;
    }
    // Eby has a full-width terrace, with separate front and east ramps.
    if (path.kind === "footway" && same(a, [581.45, 34.42]) && same(b, [592.88, 20.69])) {
      approach(r.eby, 2.87, [587.85, 27.06], [585.77, 29.2], a);
      continue;
    }
    if (path.kind === "footway" && same(a, [592.88, 20.69])) {
      const east = r.eby.point(-r.eby.left, r.eby.landing / 2);
      walk(3.02, east, [603.55, 30.3]);
      walk(2.35, [603.55, 30.3], [606.64, 31.44], [610.6, 34.73], [612.12, 37.53]);
      walk(2.35, [606.64, 31.44], [620.34, 35.35], [622.92, 32.13]);
      entrances.push({ kind: "yes", pos: [622.92, 32.13] });
      continue;
    }
    if (path.kind === "service" && same(a, [672.25, -3.49])) {
      approach(r.beck, 3.05, beckAisle);
    }
    if (path.kind === "service" && same(a, [682.32, -13.88]) && same(b, [672.25, -3.49])) {
      paths.push({ ...path, sharedWalk: true, points: [a, b, beckAisle, ...path.points.slice(2)] });
      continue;
    }
    // Central loop between Wilmot and Wellesley. The two reference edges
    // are 7.7 to 8.0 m apart, wider than an ordinary single-lane service drive.
    if (path.kind === "service" && (same(a, [581.45, 34.42]) && same(b, [589.28, 40.56]) ||
        same(a, [589.28, 40.56]) && same(b, [594.56, 43.98]))) {
      paths.push({ ...path, width: 7.8, sharedWalk: true });
      continue;
    }
    // Beck receiving bay ends at the crosswalk to the loading doors.
    if (path.kind === "service" && same(a, [641.64, 62.38]) && same(b, [657.32, 38.61])) {
      paths.push({ ...path, width: 11.6, points: [a, [654.93, 42.75], b] });
      continue;
    }
    // Wilmot: the through walk swings behind the accessible row. The
    // second arm meets the striped access aisle, clear of parked cars.
    if (path.kind === "footway" && same(a, [492.36, 116.17]) && same(b, [497.73, 109.17])) {
      walk(2.39, a, b, r.wilmotNorth.point(7.1, 6.3), wilmotTurn,
        r.wilmotNorth.point(-12, 6.3), [524.13, 119.57], [531.08, 119.08]);
      continue;
    }
    if (path.kind === "footway" && same(a, [512.72, 106.03])) {
      approach(r.wilmotNorth, 2.72, wilmotTurn);
      continue;
    }
    if (path.kind === "footway" && same(a, [525.1, 14.38])) {
      approach(r.wilmotSouth, 2.72, [525.86, 12.67], [529.88, 1.64]);
      continue;
    }
    if (path.kind === "footway" && same(a, [529.88, 1.64]) && same(b, [522.13, 11.97])) continue;
    if (path.kind === "footway" && same(a, [511.41, 13.34])) {
      const west = r.wilmotSouth.point(-r.wilmotSouth.left, r.wilmotSouth.landing / 2);
      walk(r.wilmotSouth.landing, a, [516.3, 8.53], west);
      continue;
    }
    // The short ends at the side doors used to rely on a round end cap to
    // cover the remaining distance to the wall. Carry the walk to the sill.
    if (path.kind === "footway") {
      const end = path.points[path.points.length - 1];
      const door = sideDoors.find(([q]) => same(q, end));
      if (door) {
        paths.push({ ...path, points: [...path.points, door[1]] });
        continue;
      }
      if (same(end, [629.51, 6.96])) {
        paths.push({ ...path, points: path.points.slice(0, -1) });
        continue;
      }
    }
    if (path.kind !== "service") {
      paths.push(path);
      continue;
    }
    if (same(a, [657.02, 178.22]) && same(b, [657.45, 175.43])) {
      // The parallel lanes share asphalt. Close the narrow wedge between
      // them so the curb follows the outside of the drive.
      paths.push({ ...path, width: 6.8, points: [...path.points.slice(0, -1), northLoop] });
      continue;
    }
    if (same(a, [677.92, 150.48]) && same(b, [662.35, 139.05])) {
      paths.push({ ...path, points: [a, northLoop, ...path.points.slice(1)] });
      continue;
    }
    if (same(a, [790.45, 175.82]) && same(b, [781.25, 173.37])) {
      paths.push({ ...path, points: [a, b, [774.30, 166.9], [772.5, 164], lesterFork] });
      continue;
    }
    if (same(a, [778.53, 161.49]) && same(b, [768.22, 153.69])) {
      paths.push({ ...path, points: [a, lesterFork, ...path.points.slice(1)] });
      continue;
    }
    // Link the walks via the existing drives. Keep a node where the
    // Waterloo South approach enters the parking aisle.
    if (same(a, [682.32, -13.88]) && same(b, [711.14, -50.04])) {
      paths.push({ ...path, sharedWalk: true, points: [a, b, [718.4, -58.09], ...path.points.slice(2)] });
      continue;
    }
    if (same(a, [682.32, -13.88]) || (same(a, [581.45, 34.42]) && same(b, [569.29, 24.57]))) {
      paths.push({ ...path, sharedWalk: true });
      continue;
    }
    // The short spur south of Woolwich is lawn in satellite imagery and rPVhwSO0b0qtuyhQD3TYvg (May 2025).
    if (same(a, [731.77, -48.93]) && same(path.points[path.points.length - 1], [765.13, -32.83])) continue;
    const drive = LESTER_DRIVES.find(([end]) => same(end, a));
    if (!drive) {
      paths.push(path);
      continue;
    }
    const [end, road] = drive;
    const points = same(b, [857.92, 50.12]) ? LESTER_RAMP : path.points;
    paths.push(connected.has(end) ? path : { ...path, points: [road, ...points] });
    connected.add(end);
  }
  // Waterloo South. Route the approach around the Seagram parking row.
  if (paths.some(p => p.kind === "service" && same(p.points[0], [682.32, -13.88]))) {
    approach(r.waterlooSouth, 2.88, [703.49, -71.98], [710.41, -66.49], [714.57, -61.19], [718.4, -58.09]);
  }
  // Eby Hall. Include the full west aisle in the lot so its drive and
  // curb do not emerge as a second border across the pedestrian approach.
  const parking = world.parking?.map(lot => {
    if (lot.id !== "w145079010") return lot;
    const footprint = lot.footprint.map((point): Vec2 => {
      if (same(point, [616.45, 29.36])) return [615.81, 28.84];
      if (same(point, [605.59, 42.14])) return [605.10, 41.57];
      return point;
    });
    return { ...lot, footprint };
  });
  // The Commons row shares the south Wilmot drive. Offset the back edge
  // away from the projecting stairwell and keep the east end clear of the turn.
  if (parking?.some(lot => lot.id === "w145079010") && !parking.some(lot => lot.id === "uwp-commons")) {
    parking.push({ id: "uwp-commons", footprint: [
      [576.27, 40.71], [552.45, 21.40], [557.58, 15.07], [581.45, 34.42],
    ] });
  }
  return { ...world, paths, parking, entrances };
}
