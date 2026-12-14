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
    walk(landing, point(-left + half, half), centre, point(right - half, half));
    walk(width, centre, ...points);
    const old = entrances.findIndex(e => Math.hypot(e.pos[0] - door[0], e.pos[1] - door[1]) < 5.6);
    if (old < 0) entrances.push({ kind: "yes", pos: door });
    else entrances[old] = { ...entrances[old], pos: door };
  };
  const r = residences;
  for (const path of world.paths) {
    const [a, b] = path.points;
    if (!b) { paths.push(path); continue; }
    // Waterloo North: the CMH walk passes in front of the brick link.
    if (path.kind === "footway" && same(a, [602.9, -11.36]) && same(b, [618.76, -31.94])) {
      walk(2.34, a, [609.12, -18.32], [619.53, -29.1]);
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
      walk(3.4, a, [609.56, -41.33]);
      continue;
    }
    if (path.kind === "footway" && same(a, [719.04, -34.23]) && same(b, [747.26, -20.88])) {
      walk(2.42, a, [733.7, -37.8], [745.05, -28.64], [741.28, -22.35]);
      approach(r.woolwichSouth, 2.72, [745.05, -28.64]);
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
      paths.push({ ...path, width: 4.24, points: [a, [650.49, 78.06], [648.16, 83.36], [642.59, 94.9], [639.03, 101.57]] });
      continue;
    }
    if (path.kind === "footway" && same(a, [633.33, 115.51]) && same(b, [641.13, 101.52])) {
      paths.push({ ...path, width: 4.24, points: [a, [639.03, 101.57]] });
      continue;
    }
    if (path.kind === "footway" && same(a, [645.16, 93.25]) && same(b, [632.3, 86.86])) {
      const fork: Vec2 = [638.88, 86.91];
      walk(2.53, [642.59, 94.9], [640.1, 92.7], [638.3, 90.2], fork);
      walk(2.69, [648.16, 83.36], [644.04, 82.61], fork);
      approach(r.wellesleySouth, 2.72, fork);
      continue;
    }
    if (path.kind === "footway" && same(a, [553.54, 128.6])) {
      walk(2.48, a, [548.58, 126.26], [543.7, 121.1], [536.86, 111.28]);
      continue;
    }
    if (path.kind === "footway" && same(a, [552.32, 122.99])) {
      approach(r.wellesleyNorth, 2.72, [548.58, 126.26]);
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
      walk(2.77, [637.05, 8.86], [636.21, 9.89]);
      entrances.push({ kind: "yes", pos: [635.59, 10.67] });
      continue;
    }
    if (path.kind === "footway" && same(a, [653.36, 20.39])) {
      walk(2.25, a, [651.28, 22.06]);
      continue;
    }
    if (path.kind === "footway" && same(a, [652.14, 34.79])) {
      walk(2.25, [652.64, 34.22], b);
      continue;
    }
    // Eby has a full-width terrace, with separate front and east ramps.
    if (path.kind === "footway" && same(a, [581.45, 34.42]) && same(b, [592.88, 20.69])) {
      approach(r.eby, 2.87, [587.85, 27.06], [585.77, 29.2], a);
      continue;
    }
    if (path.kind === "footway" && same(a, [592.88, 20.69])) {
      const east = r.eby.point(-r.eby.left + r.eby.landing / 2, r.eby.landing / 2);
      walk(3.02, east, [603.55, 30.3]);
      walk(2.35, [603.55, 30.3], [606.64, 31.44], [610.6, 34.73], [612.12, 37.53]);
      walk(2.35, [606.64, 31.44], [620.34, 35.35], [622.16, 33.08]);
      entrances.push({ kind: "yes", pos: [622.92, 32.13] });
      continue;
    }
    if (path.kind === "service" && same(a, [672.25, -3.49])) {
      approach(r.beck, 2.39, [681.36, 12.51]);
      walk(2.25, [681.36, 12.51], [672.25, -3.49]);
    }
    // Central loop between Wilmot and Wellesley. The two reference edges
    // are 7.7 to 8.0 m apart, wider than an ordinary single-lane service drive.
    if (path.kind === "service" && (same(a, [581.45, 34.42]) && same(b, [589.28, 40.56]) ||
        same(a, [589.28, 40.56]) && same(b, [594.56, 43.98]))) {
      paths.push({ ...path, width: 7.8 });
      continue;
    }
    // Beck receiving bay. The centreline ends inside the paved loading
    // court, so the round end stays outside the building footprint.
    if (path.kind === "service" && same(a, [641.64, 62.38]) && same(b, [657.32, 38.61])) {
      paths.push({ ...path, width: 11.6, points: [a, [654.93, 42.75]] });
      continue;
    }
    // Wilmot: the through walk swings behind the accessible row. The
    // second arm meets the striped access aisle, clear of parked cars.
    if (path.kind === "footway" && same(a, [492.36, 116.17]) && same(b, [497.73, 109.17])) {
      walk(2.39, a, b, [502.41, 106.62], [506.59, 106.54], [509.53, 109.12], [524.13, 119.57], [531.08, 119.08]);
      continue;
    }
    if (path.kind === "footway" && same(a, [512.72, 106.03])) {
      approach(r.wilmotNorth, 2.72, [509.53, 109.12]);
      continue;
    }
    if (path.kind === "footway" && same(a, [525.1, 14.38])) {
      approach(r.wilmotSouth, 2.72, [525.86, 12.67], [529.88, 1.64]);
      continue;
    }
    if (path.kind === "footway" && same(a, [529.88, 1.64]) && same(b, [522.13, 11.97])) continue;
    if (path.kind === "footway" && same(a, [511.41, 13.34])) {
      walk(2.45, a, [512.88, 13.44], [515.68, 12.33], [519.21, 10.42], [522.13, 11.97], [525.86, 12.67]);
      continue;
    }
    if (path.kind !== "service") {
      paths.push(path);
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
