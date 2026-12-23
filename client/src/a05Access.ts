import type { Building, Path, Vec2, WorldData } from "@wc/shared";
import {
  LESTER_APRONS, LESTER_LINKS, LESTER_LOTS, LESTER_RINGS, LESTER_WIDTH, lesterPoint, REZ_LOTS, site, toSite, UNDERCROFTS, UNIVERSITY_BIKES, UNIVERSITY_CROSSING, UNIVERSITY_LANE, UNIVERSITY_NODES, UNIVERSITY_WIDTH, WCRI_ROWS, wcriFootprint,
} from "./a05Site";

// Phillip–Lester South (A05) access, plazas and entrances.
// Layout references include May 2025 imagery and Hanzpo at 6ced499.

const same = (a: Vec2, b: Vec2, tol = 0.2) => Math.hypot(a[0] - b[0], a[1] - b[1]) < tol;

/**
 * Interior Rez-One parking lot crossings (p=2328 & p=2330 in w1455699343) are
 * pedestrian links across lot asphalt rather than marked public road crosswalks.
 */
const LOT_CROSSINGS: [Vec2, Vec2][] = [
  [[542.05, 295.47], [545.02, 289.96]],
  [[534.06, 310.29], [536.96, 304.91]],
];

// Court coordinates run along the hoops (u) and towards Phillip (v).
// Share the same frame between the paving, fence, collision and terrain.
export const rezCourt = {
  east: 527.88, north: 341.02, yaw: 2.062,
  halfLength: 15.74, halfWidth: 8.72, halfGate: 1.22,
};
const c = Math.cos(rezCourt.yaw), s = Math.sin(rezCourt.yaw);
export function courtPoint(u: number, v: number): Vec2 {
  return [rezCourt.east + c * u - s * v, rezCourt.north + s * u + c * v];
}

const { halfLength: l, halfWidth: w } = rezCourt;
export const REZ_ONE_PLAZA = [courtPoint(-l, -w), courtPoint(l, -w), courtPoint(l, w), courtPoint(-l, w)];

export const PHILLIP_WIDTH = 12.8;

export function deckPoint(u: number, v: number): Vec2 {
  const c = Math.cos(0.462), s = Math.sin(0.462);
  return [472.1 + u * c - v * s, 434.74 + u * s + v * c];
}
export const wcriDeck = [deckPoint(-20, -4.65), deckPoint(20, -4.65), deckPoint(20, 4.65), deckPoint(-20, 4.65)];

// Lester west entrances and their projections onto the through sidewalk.
// Doors and walk widths follow the reference frontage. The porch at 245 is
// entered from its driveway, so that entry only crosses the porch.
// Sills with a rise are reached by outdoor steps from the same landing.
export const a05Entries: { id: string; door: Vec2; sidewalk: Vec2; width: number; rise?: number }[] = [
  { id: "w204014211", door: [687.696, 301.601], sidewalk: [688.41, 301.957], width: 1.4, rise: 0.5 },
  { id: "w202840540", door: [672.94, 332.15], sidewalk: [678.15, 334.99], width: 6.2 },
  { id: "w204014203", door: [653.211, 368.1], sidewalk: [658.603, 370.787], width: 2.16, rise: 2 },
  { id: "w204014205", door: [636.986, 385.719], sidewalk: [647.543, 390.979], width: 1.74, rise: 0.4 },
  { id: "w204014207", door: [633.886, 400.59], sidewalk: [640.479, 403.875], width: 1.58, rise: 0.4 },
  { id: "w204014209", door: [621.066, 424.076], sidewalk: [627.623, 427.343], width: 4.19, rise: 2.4 },
  { id: "w219954662", door: [611.742, 442.798], sidewalk: [617.568, 445.7], width: 1.87 },
  { id: "w219954661", door: [600.513, 455.843], sidewalk: [609.546, 460.344], width: 1.98, rise: 0.75 },
  { id: "w204014212", door: [593.851, 474.389], sidewalk: [600.137, 477.521], width: 2.87, rise: 0.45 },
  { id: "w219954666", door: [582.27, 494.133], sidewalk: [589.158, 497.564], width: 1.91, rise: 0.33 },
];

// Keep the centre of each promenade a half-width outside the storefronts.
// The two courtyard walks between Kershaw and Carver already exist in OSM.
const ELORA_LOBBY = site(650.7, 46.22);
const A05_WALKS: { width: number; points: Vec2[] }[] = [
  // Concrete drive at 245 Lester and the way up to its porch.
  { width: 5.4, points: [[697.466, 299.573], site(800.1, 129), site(797.5, 127.7)] },
  { width: 1.4, points: [site(800.1, 122.8), site(800.1, 129)] },
  { width: 5.2, points: [[551.04, 195.36], [557.83, 198.74], [576.09, 207.95], [594.84, 217.3], [603.14, 221.43]] },
  { width: 5.2, points: [[551.04, 195.36], [539.7, 217.96], [536.79, 217.09]] },
  { width: 2.6, points: [[557.83, 198.74], [560.1, 194]] },
  { width: 2.6, points: [[576.09, 207.95], [578.5, 202.9]] },
  { width: 2.6, points: [[594.84, 217.3], [597.48, 212.37]] },
  { width: 5.8, points: [[654.26, 247.24], [662.12, 251.15], [678.9, 259.29], site(778.4, 158.4), site(781.2, 159.2)] },
  // The fenced patio is entered from the west. The far end of the slab joins the corner walk.
  { width: 5.8, points: [site(780, 157.3), [692.47, 265.83], [706.35, 270.82]] },
  { width: 2.6, points: [[706.35, 270.82], [706.35, 270.82]] },
  { width: 2.6, points: [[662.12, 251.15], [665.27, 244.03]] },
  { width: 2.6, points: [[678.9, 259.29], [682.28, 251.74]] },
  { width: 2.4, points: [[647.36, 258.87], [652.22, 249.31], [654.26, 247.24]] },
  { width: 2.4, points: [[520.22, 336.94], courtPoint(0, 0)] },
  // Along Elora's court side, over the drive and down to Phillip.
  { width: 2, points: [ELORA_LOBBY, site(651, 66), site(651.4, 75.2), [500.848, 262.784]] },
  { width: 2.1, points: [[434.48, 424.14], deckPoint(-20, 0), deckPoint(20, 0), [509.34, 460.12]] },
  { width: 1.8, points: [[436.184, 386.455], [443.1, 390.93], [515.91, 428.66], [522.93, 431.24]] },
];

// The two courts in front of Blair and Elora are single paved lots. Leave out
// the mapped aisles, short links and the walk drawn across their stalls.
/** Foot and head of the stair beside Blair's garage. */
const NORTH_STAIR = [site(637.2, -34.75), site(645.1, -34.75)];
const LOT_AISLES: [Vec2, Vec2][] = ([
  [[686.13, 66.05], [659.06, 66.77]], [[683.47, -32.14], [664.3, -34.3]], [[656.62, -24.76], [646.78, -24.51]],
  [[654.13, 46.14], [658.54, 49.06]], [[652.66, -9.85], [656.95, -13.55]], [[665.36, 39.68], [665.55, 46.16]],
  [[665.55, 46.16], [665.73, 52.29]], [[665.73, 52.29], [666.04, 63.06]], [[666.04, 63.06], [666.23, 69.35]], [[666.23, 69.35], [616.14, 74.73]],
] as [Vec2, Vec2][]).map(([a, b]) => [site(...a), site(...b)]);

// Walkways connects exact vertices. Split the through sidewalk at each spur
// without moving the kerb or changing any of the existing junction nodes.
export function joinSidewalk(path: Path, joins: Vec2[]): Path {
  const points: Vec2[] = [path.points[0]];
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1], b = path.points[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    const along = ([x, y]: Vec2) => ((x - a[0]) * dx + (y - a[1]) * dy) / len;
    const onEdge = joins.filter(p => along(p) > 0.08 && along(p) < len - 0.08 &&
      Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) < 0.03 * len);
    points.push(...onEdge.sort((p, q) => along(p) - along(q)), b);
  }
  return points.length === path.points.length ? path : { ...path, points };
}

/** Centre of the west (-1) or east (1) Lester sidewalk at a site z. */
export function lesterWalk(paths: Path[], side: -1 | 1, z: number): Vec2 {
  const road = toSite(...lesterPoint(z, 0))[0];
  for (const { kind, points } of paths) {
    if (kind !== "sidewalk") continue;
    for (let i = 1; i < points.length; i++) {
      const [x0, z0] = toSite(...points[i - 1]), [x1, z1] = toSite(...points[i]);
      if ((z0 - z) * (z1 - z) > 0 || Math.abs(z1 - z0) < 0.5) continue;
      const t = (z - z0) / (z1 - z0), x = x0 + t * (x1 - x0), offset = side * (x - road);
      if (offset > 5 && offset < 12) return [
        points[i - 1][0] + t * (points[i][0] - points[i - 1][0]), points[i - 1][1] + t * (points[i][1] - points[i - 1][1])];
    }
  }
  return lesterPoint(z, side * 8);
}

export function withA05Access(world: WorldData): WorldData {
  const paths: Path[] = [];
  const entrances = [...(world.entrances ?? [])];
  const contacts = [...a05Entries.map(e => e.sidewalk), ...A05_WALKS.flatMap(w => w.points)];
  // Aprons cross both Lester sidewalks at a shared node.
  const aprons = LESTER_APRONS.map(([side, z, width, depth]) => {
    const node = lesterWalk(world.paths, side, z);
    contacts.push(node);
    return { side, z, width, node, end: lesterPoint(z, side * (LESTER_WIDTH / 2 + depth)) };
  });
  const joins = [...new Map(contacts.map(p => [p.join(","), p])).values()];

  const mapped = UNIVERSITY_NODES.map(([x, z, fit]) => ({ from: site(x, z), to: site(x, fit) }));
  const fitted = (p: Vec2): Vec2 => mapped.find(({ from }) => same(p, from, 0.12))?.to ?? p;
  const laneEast = site(622.6, 167.55), phillipEnd = site(611.7, 176.1), lesterEnd = site(819.4, 177.2);

  for (const source of world.paths) {
    const path = source.points.some(p => fitted(p) !== p) ? { ...source, points: source.points.map(fitted) } : source;
    const a = path.points[0];
    const b = path.points[path.points.length - 1];
    if (a && b && path.kind !== "crossing" && LOT_AISLES.some(([p, q]) => same(a, p, 0.1) && same(b, q, 0.1))) continue;
    // Blair's north walk runs straight to its stair, clear of the podium.
    if (path.kind === "footway" && a && b && same(a, site(612.73, -32.77), 0.1) && same(b, site(637.15, -33.42), 0.1)) {
      paths.push({ ...path, points: [a, site(617.5, -34.5), NORTH_STAIR[0]] });
      continue;
    }
    if (path.kind === "footway" && a && b && same(a, site(637.15, -33.42), 0.1) && same(b, site(645.11, -33.63), 0.1)) {
      paths.push({ ...path, width: 1.8, points: NORTH_STAIR });
      continue;
    }
    if (path.kind === "footway" && a && b && same(a, site(645.11, -33.63), 0.1) && same(b, site(647.11, -13.13), 0.1)) {
      paths.push({ ...path, points: [NORTH_STAIR[1], site(647.4, -34.75), b] });
      continue;
    }
    if (path.kind === "footway" && b && same(b, site(647.77, 46.3), 0.1)) {
      paths.push({ ...path, points: [...path.points.slice(0, -1), ELORA_LOBBY, b] });
      continue;
    }
    if (
      path.kind === "crossing" &&
      a &&
      b &&
      LOT_CROSSINGS.some(([p0, p1]) => (same(a, p0) && same(b, p1)) || (same(a, p1) && same(b, p0)))
    ) {
      paths.push({ ...path, kind: "footway", width: 2.0 });
      continue;
    }
    // Preserve the junction nodes along the west Phillip multi-use trail.
    if (path.kind === "footway" && path.surface === "asphalt" && a && b &&
        same(a, [368.8, 473.52]) && same(b, [526.81, 176.64])) {
      paths.push({ ...path, width: 3 });
      continue;
    }
    // The landing between the two flights is as wide as the stairs.
    if (path.kind === "footway" && a && b && same(a, [492.15, 322.01]) && same(b, [504.68, 328.67])) {
      paths.push({ ...path, width: 2.94 });
      continue;
    }
    // Phillip keeps one width from Columbia down to University. Fit the
    // two southern sections between their surveyed junctions.
    if (path.kind === "road" && path.name === "Phillip Street" && a && b && Math.max(a[1], b[1]) < 717) {
      const straight = (same(a, [386.21, 460.08], 0.5) && same(b, [516.5, 220.6], 0.5)) ||
        (same(a, [516.5, 220.6], 0.5) && same(b, [544.02, 170.73], 0.5));
      const [ax, ay] = a, dx = b[0] - ax, dy = b[1] - ay, l2 = dx * dx + dy * dy;
      const points = straight ? path.points.map(([px, py], i): Vec2 => {
        if (i === 0 || i === path.points.length - 1) return [px, py];
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
        return [ax + dx * t, ay + dy * t];
      }) : path.points;
      paths.push({ ...path, width: PHILLIP_WIDTH, points });
      continue;
    }
    // Lester runs straighter and a little west of its mapped line. Keep
    // both junctions and refit every node between them.
    if (path.kind === "road" && path.name === "Lester Street" && a && b && same(a, site(798.3, -446), 1)) {
      const last = path.points.length - 1;
      const points = path.points.map((p, i): Vec2 => i === 0 || i === last ? p : lesterPoint(toSite(...p)[1], 0));
      paths.push({ ...path, width: LESTER_WIDTH, points });
      continue;
    }
    // Mapped drives start where the concrete apron ends.
    const lester = path.kind === "service" && a ? toSite(...a) : undefined;
    if (lester && lester[1] > -100 && lester[1] < 135 && Math.abs(lester[0] - toSite(...lesterPoint(lester[1], 0))[0]) < 1.6) {
      const next = path.points[1], side = toSite(...next)[0] < lester[0] ? -1 : 1;
      const apron = aprons.reduce((p, q) => q.side === side && Math.abs(q.z - lester[1]) < Math.abs((p.side === side ? p.z : 1e3) - lester[1]) ? q : p);
      paths.push({ ...path, points: [apron.end, ...path.points.slice(2)] });
      continue;
    }
    // One wide roadway with bike lanes at its curbs between Phillip and Lester.
    if (path.name === "University Avenue West" && path.kind === "arterial") {
      const end = path.points.findIndex(p => same(p, lesterEnd, 0.3));
      if (end > 0) {
        paths.push({ ...path, points: path.points.slice(0, end + 1), width: UNIVERSITY_WIDTH }, { ...path, points: path.points.slice(end) });
        continue;
      }
      if (a && same(a, phillipEnd, 0.3)) {
        paths.push({ ...path, width: UNIVERSITY_WIDTH });
        continue;
      }
      // Carry that width across Phillip, so the junction is one surface.
      if (b && same(b, phillipEnd, 0.3)) {
        const kerb = site(605.2, 176.15);
        paths.push({ ...path, points: [...path.points.slice(0, -1), kerb] }, { ...path, width: UNIVERSITY_WIDTH, points: [kerb, b] });
        continue;
      }
    }
    // West of Phillip the north lane is a path of its own, and east of it a lane on the road.
    if (path.name === "University Avenue West" && path.kind === "crossing" && a && b && same(a, laneEast, 0.3) && same(b, site(600, 165.4), 0.3)) {
      paths.push({ ...path, kind: "cycleway", width: UNIVERSITY_LANE, points: [a, UNIVERSITY_CROSSING[0]] }, { ...path, points: [...UNIVERSITY_CROSSING, b] });
      continue;
    }
    if (path.kind === "cycleway" && b && same(b, laneEast, 0.3)) {
      paths.push({ ...path, width: UNIVERSITY_LANE });
      continue;
    }
    // Only the sidewalk's concrete lies between the Phillip trail and the lane.
    if (path.kind === "footway" && path.surface === "asphalt" && a && same(a, site(599, 163.1), 0.3)) {
      paths.push({ ...path, surface: undefined });
      continue;
    }
    if (path.name === "University Avenue West" && path.kind === "cycleway" && a && b) {
      const lane = Object.values(UNIVERSITY_BIKES).find(l => same(a, site(...l[0]), 0.3) && same(b, site(...l[l.length - 1]), 0.3));
      if (lane) {
        paths.push({ ...path, width: UNIVERSITY_LANE, points: [a, ...lane.slice(1, -1).map(p => site(...p)), b] });
        continue;
      }
    }
    // The chute to Blair's garage runs straight between its walls to the door.
    if (path.kind === "service" && a && b && same(a, [455.86, 368.78], 0.5) && path.points.length === 3) {
      paths.push({ ...path, width: 3.3, points: [a, site(627, -38.25), site(641.35, -38.25)] });
      continue;
    }
    paths.push(path.kind === "sidewalk" && a && b ? joinSidewalk(path, joins) : path);
  }

  for (const entry of a05Entries) {
    // Leave a routable node in front of the wall, beyond the collision radius.
    const dx = entry.sidewalk[0] - entry.door[0], dy = entry.sidewalk[1] - entry.door[1];
    const t = 0.9 / Math.hypot(dx, dy);
    paths.push({
      kind: "footway",
      width: entry.width,
      points: [entry.sidewalk, [entry.door[0] + dx * t, entry.door[1] + dy * t], entry.door],
    });
    const hasExisting = entrances.some(
      (e) => Math.hypot(e.pos[0] - entry.door[0], e.pos[1] - entry.door[1]) < 2.5,
    );
    if (!hasExisting) {
      entrances.push({ kind: "yes", pos: entry.door });
    }
  }

  for (const walk of A05_WALKS) {
    paths.push({ kind: "footway", width: walk.width, points: walk.points });
  }

  for (const { side, z, width, node, end } of aprons) {
    paths.push({ kind: "footway", width, points: [lesterPoint(z, side * (LESTER_WIDTH / 2 - 0.1)), node, end] });
  }
  for (const [side, z, x, lotZ, width] of LESTER_LINKS) {
    paths.push({ kind: "service", width, points: [aprons.find(a => a.side === side && a.z === z)!.end, site(x, lotZ)] });
  }
  const drawn = { ...LESTER_LOTS, ...REZ_LOTS };
  const lots = (world.parking ?? []).map(lot => drawn[lot.id] ? { ...lot, footprint: drawn[lot.id] } : lot);
  for (const [id, footprint] of Object.entries(LESTER_LOTS)) if (id.startsWith("a05-")) lots.push({ id, footprint });

  // Two houses stand on posts over their parking. Walkers pass below the upper floors.
  const raise = (b: Building): Building => {
    const under = UNDERCROFTS[b.id], ring = LESTER_RINGS[b.id];
    if (ring) return { ...b, footprint: ring.map(([x, z]) => site(x, z)) };
    if (!under) return b;
    const [side, depth, clear] = under;
    const at = b.footprint.map(p => toSite(...p)), axis = side === "W" ? 0 : 1;
    const edge = Math.min(...at.map(p => p[axis])) + depth;
    const ground = at.map((p): Vec2 => side === "W" ? site(Math.max(p[0], edge), p[1]) : site(p[0], Math.max(p[1], edge)));
    return { ...b, parts: [{ footprint: ground, height: b.height }, { footprint: b.footprint, minHeight: clear, height: b.height }] };
  };

  // Survey footprints replace three plain rectangles along the boardwalk.
  const rows = new Map(WCRI_ROWS.map(row => [row.id, row]));
  const buildings = world.buildings.map(b => rows.has(b.id) ? { ...b, footprint: wcriFootprint(rows.get(b.id)!) } : raise(b));
  return { ...world, buildings, paths, entrances, parking: lots };
}
