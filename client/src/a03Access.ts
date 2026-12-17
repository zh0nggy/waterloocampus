import { enToTpr } from "./transitPlaza";
import type { Path, Vec2, WorldData } from "@wc/shared";

// Clockwise plans in local metres. Keep the door recesses in the collision
// outline. Only the upper floors bridge the loading court and stair exits.
function campusGrid(e: number, n: number, u: number, v: number): Vec2 {
  return [e + 0.8944 * u + 0.4472 * v, n + 0.4472 * u - 0.8944 * v];
}
export const ec2Point = (u: number, v: number) => campusGrid(133.76, 451.76, u, v);
export const ec4Point = (u: number, v: number) => campusGrid(217.61, 479, u, v);
export const ec5Point = (u: number, v: number) => campusGrid(155.22, 568.22, u, v);

export const ec5Arc = (angle: number, radius: number) =>
  ec5Point(28.1 - radius * Math.cos(angle), 28.2 + radius * Math.sin(angle));

const ec1: Vec2[] = [
  [192.2, 620.1], [176.6, 611.5], [171.2, 622.4], [168.3, 621], [166, 625.8], [168.8, 627.2],
  [163.3, 638.6], [195.1, 654], [215.4, 647.2], [217.2, 643.2], [215.5, 638.2], [225.7, 634.7],
  [227.5, 639.7], [231.4, 641.7], [251.6, 634.7], [267.1, 603], [255.7, 597.4], [257.2, 594.6],
  [252.3, 592.2], [250.9, 595.1], [239.9, 589.7], [233, 606.1], [221.5, 609.1], [218.8, 614.6],
  [220.5, 619.6], [210.3, 623.1], [208.6, 618.1], [203, 615.4],
];

function ec2Plan(upper: boolean): Vec2[] {
  const corner = Array.from({ length: 10 }, (_, i) => {
    const angle = (i / 9 - 0.5) * 1.4, r = upper ? 12.05 : 12;
    return ec2Point(6.6 + r * Math.cos(angle - Math.PI / 4), -6.6 + r * Math.sin(angle - Math.PI / 4));
  });
  const p = ec2Point;
  return [p(-21, -21), p(-14, -21), p(-13.4, -20.3), p(0, -20.3), p(0.7, -21), p(7.6, -21),
    ...corner, p(21, -7.6), p(21, -0.8), p(20.5, 0), p(20.5, 13.4), p(21, 14.1), p(21, 21),
    p(14.2, 21), p(13.4, 20.5), p(-13.4, 20.5), p(-14.2, 21),
    ...(upper ? [p(-21, 21)] : [p(-16.3, 21), p(-16.3, 18.7), p(-18.7, 16.3), p(-21, 16.3)]),
    p(-21, 14.1), p(-20.5, 13.4), p(-20.5, -13.4), p(-21, -14.1)];
}

function ec4Plan(upper: boolean): Vec2[] {
  const p = ec4Point;
  return [p(0, 0), p(16.5, 0), p(16.5, 4.1), p(31, 4.1), p(31, 0), p(32.7, 0),
    p(35.7, 3.17), p(41.9, 3.17), p(44.9, 0), p(46.6, 0), p(46.6, 4.1), p(61, 4.1),
    p(61, 0), p(77.6, 0), p(77.6, 1.7), p(76.6, 2.7), p(76.6, 12.1), p(77.9, 13.3),
    p(77.9, 18.4), p(76.6, 19.6), p(76.6, 28.6), p(77.6, 29.6), p(77.6, 31.3),
    p(61.5, 31.3), p(61.5, 33.2),
    ...(upper ? [] : [p(41.1, 33.2), p(41.1, 39.3), p(34.1, 39.3), p(34.1, 37.1), p(36.45, 37.1), p(36.45, 33.2)]),
    p(16.2, 33.2), p(16.2, 31.3), p(0, 31.3), p(0, 29.6), p(1, 28.6), p(1, 19.2),
    p(-0.3, 18), p(-0.3, 13), p(1, 11.7), p(1, 2.7), p(0, 1.7)];
}

function ec5Plan(upper: boolean): Vec2[] {
  const p = ec5Point;
  const curve = Array.from({ length: 17 }, (_, i) => ec5Arc((16 - i) * Math.PI / 32, 26.4));
  if (!upper) curve.splice(6, 5, p(14.6, 50.9), p(14.5, 49.1), p(7.2, 42), p(5.9, 42.5));
  return [p(0.15, 0.15), p(28.35, 0.15), p(28.35, 6.7), p(27.4, 6.7), p(27.4, 18.8),
    p(37.6, 28.8), p(49.5, 28.8), p(49.5, 28), p(57.8, 28),
    ...(upper ? [p(57.8, 56.2), p(49.6, 56.2), p(49.6, 55.1)] :
      [p(57.8, 40.8), p(51.6, 40.8), p(51.6, 55.1)]),
    p(37.6, 55.1), p(37.6, 56.2), p(28.1, 56.2), ...curve,
    p(0.15, 28.2), p(0.15, 21.9), p(1.1, 21.9), p(1.1, 6.8), p(0.15, 6.8)];
}

export const eastPlans = {
  w43325856: { base: ec1, upper: ec1, height: 8.5 },
  w43325858: { base: ec2Plan(false), upper: ec2Plan(true), height: 16.65 },
  w43325864: { base: ec4Plan(false), upper: ec4Plan(true), height: 8.6 },
  w59036407: { base: ec5Plan(false), upper: ec5Plan(true), height: 19.1 },
};

export interface EastDoor {
  id: string;
  pos: Vec2;
  normal: Vec2;
  width: number;
  main: boolean;
  approach: Vec2[];
}

// Offset the landing perpendicular to the actual wall before turning to
// the aisle. The same jamb stations feed rendering, paving and navigation.
function eastDoors(id: string, ring: Vec2[]): EastDoor[] {
  const doors: EastDoor[] = [];
  function door(edge: number, t: number, width: number, end: Vec2, main = false, depth = 2) {
    const [x, y] = ring[edge], [a, b] = ring[(edge + 1) % ring.length];
    const len = Math.hypot(a - x, b - y);
    const normal: Vec2 = [(y - b) / len, (a - x) / len];
    const pos: Vec2 = [x + t * (a - x), y + t * (b - y)];
    const landing: Vec2 = [pos[0] + depth * normal[0], pos[1] + depth * normal[1]];
    doors.push({ id, pos, normal, width, main, approach: [pos, landing, end] });
  }
  switch (id) {
    case "w43325856":
      door(3, .18, 1.25, [155.08, 622.8]);
      door(6, .46, 1.2, [174.1, 653.3]);
      door(7, .85, 1.25, [216.2, 658.6]);
      door(10, .2, 1.95, [222.6, 642.2], true, 4);
      door(10, .8, 1.95, [222.6, 642.2], true, 4);
      door(14, .29, 1.2, [264.1, 629.2]);
      door(17, .82, 1.25, [258.6, 582.2]);
      door(24, .76, 1.95, [213.3, 615.4], true, 4);
      break;
    case "w43325858":
      door(10, .5, 2.1, [144.55, 479.22], true, 3);
      door(27, .5, 1.95, [132.8, 415.5]);
      door(31, .18, 1.7, [103.4, 427.2]);
      break;
    case "w43325864":
      door(6, .5, 1.95, [247.8, 505], true, 5);
      door(16, .5, 1.17, [293.65, 503.7], false, 1);
      door(24, .96, 1.15, [273.9, 459.4]);
      door(29, .5, 1.7, [265, 455], false, 3.5);
      // Both exits turn onto the same walk west of the projecting annex.
      door(30, .09, 1.76, doors[3].approach[1]);
      door(36, .5, 1.17, [220.2, 459.8]);
      break;
    case "w59036407":
      door(0, .64, 1.22, [166.9, 585.4]);
      door(1, .76, 1.98, [181, 592]);
      door(4, .5, 2.08, [197.4, 568], true, 3);
      door(7, .18, 1.21, [218, 575]);
      door(9, .75, 1.21, [234.7, 562.4]);
      door(22, .62, 2.18, [181.69, 521.12], true, 5);
      break;
  }
  return doors;
}

// EC3 uses the mapped walls and the shared East Campus door builder.
// Its 2.4 m double doors need a wider approach than a default footway.
const ec3Doors: EastDoor[] = [
  { id: "w43325857", pos: [73.46, 587.49], normal: [0.2494, 0.9684], width: 2.4, main: false,
    approach: [[73.46, 587.49], [74.2, 590.6], [70, 602]] },
  { id: "w43325857", pos: [97.62, 548.5], normal: [0.8996, 0.4368], width: 2.4, main: false,
    approach: [[97.62, 548.5], [100, 549.65], [106, 550]] },
];
export const campusDoors = [
  ...Object.entries(eastPlans).flatMap(([id, plan]) => eastDoors(id, plan.base)),
  ...ec3Doors,
];

// Split the parking aisle at the connection so the waypoint graph and
// the painted/stall clearance checks see the same access as the player.
function meetAisle(paths: Path[], target: Vec2): Vec2 {
  let distance = Infinity, join = target, segment = 0, aisle: Path | undefined;
  for (const path of paths) {
    if (path.kind !== "service" || !path.sharedWalk) continue;
    for (let i = 1; i < path.points.length; i++) {
      const [x, y] = path.points[i - 1], [a, b] = path.points[i];
      const dx = a - x, dy = b - y;
      const t = Math.max(0, Math.min(1, ((target[0] - x) * dx + (target[1] - y) * dy) / (dx * dx + dy * dy)));
      const e = x + t * dx, n = y + t * dy, d = Math.hypot(e - target[0], n - target[1]);
      if (d < distance) {
        distance = d;
        join = [e, n];
        segment = i;
        aisle = path;
      }
    }
  }
  if (!aisle || distance > 9) return target;
  for (const p of [aisle.points[segment - 1], aisle.points[segment]]) {
    if (Math.hypot(p[0] - join[0], p[1] - join[1]) < 0.5) return p;
  }
  aisle.points.splice(segment, 0, join);
  return join;
}

export function withA03Access(world: WorldData): WorldData {
  const buildings = world.buildings.map(b => {
    const plan = eastPlans[b.id as keyof typeof eastPlans];
    return plan ? { ...b, footprint: [...plan.base].reverse(), height: plan.height } : b;
  });
  const paths: Path[] = world.paths.map(p => {
    const [x, y] = p.points[0];
    // Follow the outer side of the EC5 bend so the accessible spaces
    // retain their full depth without narrowing the through aisle.
    if (p.kind === "service" && x === 124.15 && y === 564.76 && p.points[21]?.[0] === 181.69) {
      const bend = [0.65, 0.54, 0.42, 0.30, 0.18, 0.06].map(a => ec5Arc(a, 40));
      return { ...p, sharedWalk: true, points: [...p.points.slice(0, 22), ...bend, ec5Point(-11.5, 18), p.points[0]] };
    }
    // Connect only internal parking aisles. Stop at the through streets
    // and exclude the service drive that runs south to Transit Plaza.
    if (p.kind === "service" && p.points.every(([e, n]) =>
      n > 380 && e < 345 && e > 30 && n < 685 && (e - 228) * 219 + (n - 708) * 142 < 0 &&
      enToTpr(e, n)[1] > 12)) {
      return { ...p, points: [...p.points], sharedWalk: true };
    }
    // Follow the EC4 stair projection on the way to the east parking row.
    if (x === 282.28 && y === 522.24) return { ...p, points: [p.points[0], [293.65, 503.7], p.points[2]] };
    // Begin the marked crossing at the north curb, including the short
    // portion of the mapped sidewalk that extended into the travel lane.
    if (x === 208.95 && y === 417) return { ...p, points: [p.points[0], [212.78, 410.03]] };
    if (x === 213.35 && y === 408.99) return { ...p, points: [[212.78, 410.03], ...p.points.slice(1)] };
    // The original Columbia line used the centre of the boulevard where
    // the carriageways split. Follow the south curb past the tracks.
    if (x === 76.35 && y === 620.3 && p.kind === "sidewalk") {
      return { ...p, points: [...p.points.slice(0, 3), [27.4, 595.25], [12.4, 588.15],
        [6.6, 585.75], [-5.3, 580.2], ...p.points.slice(6)] };
    }
    if (x === 219.79 && y === 631.91) return { ...p, points: [[222.6, 642.2], ...p.points.slice(1)] };
    if (x === 216.64 && y === 622.68) return { ...p, points: [[213.3, 615.4], ...p.points.slice(1, -1), [197.4, 568]] };
    return p;
  });
  // Replace the mapped main doors and centre the EC3 east frame clear
  // of the corner. Keep its north door at the original wall vertex.
  const entrances = (world.entrances ?? []).filter(({ pos: [x, y] }) =>
    !(x === 140.89 && y === 469.58 || x === 219.79 && y === 631.91 ||
      x === 98.27 && y === 547.17 || x === 73.46 && y === 587.49));
  for (const { pos, main, width, approach: [start, landing, end] } of campusDoors) {
    entrances.push({ pos, kind: main ? "main" : "yes" });
    const tie = paths.some(p => p.points.some(([x, y]) => x === end[0] && y === end[1])) ? end : meetAisle(paths, end);
    paths.push({ kind: "footway", width: main ? 3.6 : Math.max(2, width + 0.55), points: [start, landing, tie] });
  }
  // Keep the one-storey south annex and its border inside the EC4 island.
  const parking = world.parking?.map(lot => {
    if (lot.id === "r2089802" && lot.holes?.length) {
      const island = lot.holes[0].map((p, i) => {
        if (i === 0) return ec4Point(-2, -1.45);
        if (i === 1) return ec4Point(85, -1.45);
        if (i === 3) return ec4Point(42, 35);
        if (i === 4) return ec4Point(42, 40.2);
        return p;
      });
      return { ...lot, holes: [island, ...lot.holes.slice(1)] };
    }
    // The receiving court extends under the upper wing, stopping short
    // of the ground-floor wall. Leave the narrow north entrance walk open.
    if (lot.id === "w155739099") {
      const footprint = lot.footprint.flatMap(p => p[0] === 227 && p[1] === 571.88 ?
        [ec5Point(58.7, 41.4), ec5Point(52.2, 41.4), ec5Point(52.2, 56.8), ec5Point(64.9, 57)] : [p]);
      return { ...lot, footprint };
    }
    return lot;
  });
  return { ...world, paths, buildings, entrances, parking };
}
