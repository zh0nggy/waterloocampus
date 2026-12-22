import type { Path, Vec2, WorldData } from "@wc/shared";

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

export function deckPoint(u: number, v: number): Vec2 {
  const c = Math.cos(0.462), s = Math.sin(0.462);
  return [472.1 + u * c - v * s, 434.74 + u * s + v * c];
}
export const wcriDeck = [deckPoint(-20, -4.65), deckPoint(20, -4.65), deckPoint(20, 4.65), deckPoint(-20, 4.65)];

// Lester west entrances and their projections onto the through sidewalk.
export const a05Entries: { id: string; door: Vec2; sidewalk: Vec2; width: number }[] = [
  { id: "w204014211", door: [687.91, 301.23], sidewalk: [694.58, 304.86], width: 1.8 },
  { id: "w202840540", door: [672.94, 332.15], sidewalk: [678.15, 334.99], width: 2.4 },
  { id: "w204014203", door: [653.43, 367.65], sidewalk: [658.73, 370.56], width: 2.2 },
  { id: "w204014205", door: [639.615, 384.475], sidewalk: [648.453, 389.316], width: 1.8 },
  { id: "w204014207", door: [633.38, 401.61], sidewalk: [639.79, 405.13], width: 1.8 },
  { id: "w204014209", door: [621.64, 422.88], sidewalk: [628.12, 426.43], width: 2.4 },
  { id: "w219954662", door: [611.20, 443.86], sidewalk: [616.88, 446.96], width: 2.0 },
  { id: "w219954661", door: [600.715, 455.42], sidewalk: [609.583, 460.277], width: 1.8 },
  { id: "w204014212", door: [594.10, 473.92], sidewalk: [600.26, 477.30], width: 2.4 },
  { id: "w219954666", door: [580.70, 497.15], sidewalk: [587.38, 500.81], width: 2.0 },
];

// Keep the centre of each promenade a half-width outside the storefronts.
// The two courtyard walks between Kershaw and Carver already exist in OSM.
const A05_WALKS: { width: number; points: Vec2[] }[] = [
  { width: 3.8, points: [[550.8, 194.42], [558.12, 198.13], [576.43, 207.35], [595.13, 216.78], [603.36, 220.91]] },
  { width: 3.8, points: [[550.8, 194.42], [538.98, 217.63], [536.79, 217.09]] },
  { width: 2.6, points: [[558.12, 198.13], [560.1, 194]] },
  { width: 2.6, points: [[576.43, 207.35], [578.5, 202.9]] },
  { width: 2.6, points: [[595.13, 216.78], [597.48, 212.37]] },
  { width: 4.8, points: [[654.49, 246.9], [662.3, 250.7], [679.1, 258.8], [692.77, 265.31], [706.35, 270.82]] },
  { width: 2.6, points: [[662.3, 250.7], [665.27, 244.03]] },
  { width: 2.6, points: [[679.1, 258.8], [682.28, 251.74]] },
  { width: 2.6, points: [[692.77, 265.31], [697.02, 258.6]] },
  { width: 2.4, points: [[647.36, 258.87], [652.22, 249.31], [654.49, 246.9]] },
  { width: 2.4, points: [[520.22, 336.94], courtPoint(0, 0)] },
  { width: 2.1, points: [[434.48, 424.14], deckPoint(-20, 0), deckPoint(20, 0), [509.34, 460.12]] },
  { width: 2.4, points: [[436.184, 386.455], [443.44, 390.25], [515.23, 429.94], [522.93, 431.24]] },
];

// Walkways connects exact vertices. Split the through sidewalk at each spur
// without moving the kerb or changing any of the existing junction nodes.
function joinSidewalk(path: Path, joins: Vec2[]): Path {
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

export function withA05Access(world: WorldData): WorldData {
  const paths: Path[] = [];
  const entrances = [...(world.entrances ?? [])];
  const contacts = [...a05Entries.map(e => e.sidewalk), ...A05_WALKS.flatMap(w => w.points)];
  const joins = [...new Map(contacts.map(p => [p.join(","), p])).values()];

  for (const path of world.paths) {
    const a = path.points[0];
    const b = path.points[path.points.length - 1];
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
    // Fit the two road sections between the surveyed junctions.
    if (
      path.kind === "road" &&
      a &&
      b &&
      ((same(a, [386.21, 460.08], 0.5) && same(b, [516.5, 220.6], 0.5)) ||
        (same(a, [516.5, 220.6], 0.5) && same(b, [544.02, 170.73], 0.5)))
    ) {
      const [ax, ay] = a, [bx, by] = b;
      const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
      const projected: Vec2[] = path.points.map(([px, py], idx) => {
        if (idx === 0 || idx === path.points.length - 1) return [px, py];
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l2));
        return [ax + dx * t, ay + dy * t];
      });
      paths.push({ ...path, width: 10.4, points: projected });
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

  return { ...world, paths, entrances };
}
