import type { Building, ParkingLot, Path, Vec2 } from "@wc/shared";
import { isAnyRoad, pathHalfWidth } from "./pavement";

// The map draws many sidewalks so close to a street that its asphalt would lie over them. The walk would get narrower and wider
// again, with blocky edges. Here every sidewalk is moved just clear of the curb, so it keeps one width along the whole street.

/** Room for the curb between a street and the sidewalk beside it, and the shortest covered stretch that is moved, in metres. */
const CURB = 0.24, SHORTEST = 3;
/** A footpath only counts as a sidewalk, and is moved like one, where it follows a street for this far. */
const FOLLOWS = 12;
/** How far before and after a covered stretch the walk starts to turn away from the street, and the distance between samples. */
const EASE = 9, STEP = 1;

/** A stretch of street with half its width, or the edge of a lot with the way out of it. */
type Piece = { a: Vec2; b: Vec2; half: number; street?: boolean; out?: Vec2 };
const key = (q: Vec2) => `${q[0].toFixed(2)}/${q[1].toFixed(2)}`;

function simplified(line: Vec2[], keep: Set<number>, tolerance: number): Vec2[] {
  const kept = new Set<number>([0, line.length - 1, ...keep]);
  const split = (i: number, j: number): void => {
    const [a, b] = [line[i], line[j]], u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v) || 1;
    let far = 0, at = -1;
    for (let k = i + 1; k < j; k++) { const d = Math.abs((line[k][0] - a[0]) * v - (line[k][1] - a[1]) * u) / len; if (d > far) [far, at] = [d, k]; }
    if (far > tolerance) { kept.add(at); split(i, at); split(at, j); }
  };
  const stops = [...kept].sort((a, b) => a - b);
  for (let i = 1; i < stops.length; i++) split(stops[i - 1], stops[i]);
  return [...kept].sort((a, b) => a - b).map(i => line[i]);
}

/** Longest sideways step in a sidewalk that is drawn as a curve, and how far before and after it the curve reaches, in metres. */
const JOG = 2.6, REACH = 7;

/** Two sidewalks that run on beside each other are mapped with a square step between them. They join in one smooth curve instead. */
export function easeSteps(paths: Path[]): Path[] {
  const uses = new Map<string, number>(); for (const p of paths) for (const q of new Set(p.points.map(key))) uses.set(q, (uses.get(q) ?? 0) + 1);
  const turn = (a: Vec2, b: Vec2, c: Vec2, d: Vec2) => { const u = b[0] - a[0], v = b[1] - a[1], s = d[0] - c[0], t = d[1] - c[1]; return Math.atan2(u * t - v * s, u * s + v * t) * 180 / Math.PI; };
  return paths.map(p => {
    if (p.kind !== "sidewalk" || p.bridge || p.points.length < 4) return p;
    let line = p.points;
    for (let i = 1; i < line.length - 2; i++) for (let j = i + 1; j <= Math.min(i + 2, line.length - 2); j++) {
      const [a, b, c, d] = [line[i - 1], line[i], line[j], line[j + 1]], wide = Math.hypot(c[0] - b[0], c[1] - b[1]);
      if (wide > JOG || wide < 0.4 || Math.abs(turn(a, b, c, d)) > 30 || Math.abs(turn(a, b, b, c)) < 45 || line.slice(i, j + 1).some(q => (uses.get(key(q)) ?? 0) > 1)) continue;
      // The curve starts and ends on the straight parts, but never beyond the next corner of either
      const before = Math.hypot(b[0] - a[0], b[1] - a[1]), after = Math.hypot(d[0] - c[0], d[1] - c[1]), s = Math.min(REACH, before), t = Math.min(REACH, after);
      const u: Vec2 = [(b[0] - a[0]) / before, (b[1] - a[1]) / before], v: Vec2 = [(d[0] - c[0]) / after, (d[1] - c[1]) / after], from: Vec2 = [b[0] - u[0] * s, b[1] - u[1] * s], to: Vec2 = [c[0] + v[0] * t, c[1] + v[1] * t], len = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const curve = Array.from({ length: 11 }, (_, n): Vec2 => { const k = n / 10, h1 = 2 * k ** 3 - 3 * k ** 2 + 1, h2 = k ** 3 - 2 * k ** 2 + k, h3 = 1 - h1, h4 = k ** 3 - k ** 2; return [h1 * from[0] + h2 * len * u[0] + h3 * to[0] + h4 * len * v[0], h1 * from[1] + h2 * len * u[1] + h3 * to[1] + h4 * len * v[1]]; });
      line = [...line.slice(0, i), ...(before - s < 0.05 ? curve.slice(1) : curve), ...line.slice(j + 1)].filter((q, n, all) => !n || Math.hypot(q[0] - all[n - 1][0], q[1] - all[n - 1][1]) > 0.05);
      break;
    }
    return line === p.points ? p : { ...p, points: line };
  });
}

export function clearSidewalks(paths: Path[], parking: ParkingLot[] = [], buildings: Building[] = []): Path[] {
  paths = easeSteps(paths);
  // Walls that a walk must keep clear of when it moves
  const walls = new Map<string, [Vec2, Vec2][]>(), grid = 12;
  for (const { footprint: ring, minHeight } of buildings) if (!((minHeight ?? 0) > 2)) ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length];
    for (let x = Math.floor((Math.min(a[0], b[0]) - 4) / grid); x <= Math.floor((Math.max(a[0], b[0]) + 4) / grid); x++) for (let y = Math.floor((Math.min(a[1], b[1]) - 4) / grid); y <= Math.floor((Math.max(a[1], b[1]) + 4) / grid); y++) {
      const id = `${x}/${y}`, list = walls.get(id); if (list) list.push([a, b]); else walls.set(id, [[a, b]]);
    }
  });
  /** How far a walk may move to one side before it is closer to a wall than half its width. */
  const room = ([x, y]: Vec2, [u, v]: Vec2, side: number, half: number, wish: number): number => {
    const list = walls.get(`${Math.floor(x / grid)}/${Math.floor(y / grid)}`); if (!list || wish <= 0) return wish;
    const free = (d: number): number => { const p = x - v * side * d, q = y + u * side * d; return Math.min(...list.map(([a, b]) => { const e = b[0] - a[0], f = b[1] - a[1], t = Math.max(0, Math.min(1, ((p - a[0]) * e + (q - a[1]) * f) / (e * e + f * f || 1))); return Math.hypot(a[0] + e * t - p, a[1] + f * t - q); })); };
    const start = Math.min(half + 0.1, free(0)); let d = 0; while (d < wish && free(d + 0.1) >= start - 1e-6) d += 0.1; return Math.min(d, wish);
  };
  const cells = new Map<string, Piece[]>(), size = 25;
  const place = (piece: Piece, reach: number): void => {
    const { a, b } = piece;
    for (let x = Math.floor((Math.min(a[0], b[0]) - reach) / size); x <= Math.floor((Math.max(a[0], b[0]) + reach) / size); x++)
      for (let y = Math.floor((Math.min(a[1], b[1]) - reach) / size); y <= Math.floor((Math.max(a[1], b[1]) + reach) / size); y++) {
        const id = `${x}/${y}`, list = cells.get(id); if (list) list.push(piece); else cells.set(id, [piece]);
      }
  };
  for (const p of paths) {
    if (!isAnyRoad(p.kind) || p.bridge) continue;
    const half = pathHalfWidth(p);
    for (let i = 1; i < p.points.length; i++) place({ a: p.points[i - 1], b: p.points[i], half, street: p.kind !== "service" }, half + 4);
  }
  for (const { footprint: ring } of parking) {
    const turn = Math.sign(ring.reduce((sum, [x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; return sum + x * v - u * y; }, 0));
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length], len = Math.hypot(b[0] - a[0], b[1] - a[1]); if (len > 1) place({ a, b, half: 0, out: [(b[1] - a[1]) / len * turn, -(b[0] - a[0]) / len * turn] }, 4); });
  }
  /** What a walk of this width has along each side: how far it has to move away from there, or as a negative number how much room it has. */
  const sides = ([x, y]: Vec2, [u, v]: Vec2, half: number, streets = false): { side: number; lack: number }[] => {
    const found: { side: number; lack: number }[] = [];
    for (const { a, b, half: road, out, street } of cells.get(`${Math.floor(x / size)}/${Math.floor(y / size)}`) ?? []) {
      if (streets && !street) continue;
      const p = b[0] - a[0], q = b[1] - a[1], len = Math.hypot(p, q); if (len < 0.01 || Math.abs(p * u + q * v) / len < 0.9) continue;
      const on = ((x - a[0]) * p + (y - a[1]) * q) / len, t = Math.max(0, Math.min(1, on / len)), dx = x - a[0] - p * t, dy = y - a[1] - q * t, d = Math.hypot(dx, dy);
      // Beyond the end of a street or of the edge of a lot the walk runs into it, not beside it
      if (on < -1 || on > len + 1) continue;
      if (out) { if (d <= 2 + half) found.push({ side: Math.sign(-v * out[0] + u * out[1]), lack: d > 2 ? CURB + half - d : CURB + half - (dx * out[0] + dy * out[1]) }); continue; }
      const lack = road + CURB + half - d;
      // A walk whose middle is well inside the street crosses it or lies on its bridge
      if (lack <= 2 * half + CURB + 0.3 && d >= 0.5) found.push({ side: Math.sign(-v * dx + u * dy), lack });
    }
    return found;
  };
  /** How far the walk moves, and to which side of its own direction. */
  const push = (at: Vec2, way: Vec2, half: number, streets: boolean): number => {
    const most = sides(at, way, half, streets).reduce((a, b) => b.lack > a.lack ? b : a, { side: 1, lack: 0 });
    return most.lack > 0.02 ? most.side * most.lack : 0;
  };
  /** A walk that moves away from one street or lot never comes onto another one on its far side. */
  const clear = (at: Vec2, way: Vec2, side: number, half: number, wish: number): number => wish <= 0 ? wish :
    Math.min(wish, ...sides(at, way, half).filter(o => o.side === -side).map(o => Math.max(0, -o.lack)));
  const onRoad = ([x, y]: Vec2): boolean => (cells.get(`${Math.floor(x / size)}/${Math.floor(y / size)}`) ?? []).some(({ a, b, out }) => {
    const p = b[0] - a[0], q = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * p + (y - a[1]) * q) / (p * p + q * q || 1)));
    return !out && Math.hypot(x - a[0] - p * t, y - a[1] - q * t) < 0.5;
  });
  const uses = new Map<string, number>(), moved = new Map<string, Vec2>();
  for (const p of paths) for (const q of new Set(p.points.map(key))) uses.set(q, (uses.get(q) ?? 0) + 1);
  const walks = new Map<Path, Vec2[]>();
  for (const p of paths) {
    if (p.kind !== "sidewalk" && !(p.kind === "footway" && !p.court && (!p.surface || p.surface === "asphalt")) || p.bridge || p.points.length < 2) continue;
    const half = pathHalfWidth(p), line: Vec2[] = [], ways: Vec2[] = [], nodes = new Set<number>(), names = new Map<number, string>();
    p.points.forEach((q, i) => {
      if (i) {
        const o = p.points[i - 1], len = Math.hypot(q[0] - o[0], q[1] - o[1]), n = Math.max(1, Math.round(len / STEP)); if (len < 0.01) return;
        const way: Vec2 = [(q[0] - o[0]) / len, (q[1] - o[1]) / len]; if (i === 1) ways[0] = way;
        for (let k = 1; k <= n; k++) { line.push([o[0] + (q[0] - o[0]) * k / n, o[1] + (q[1] - o[1]) * k / n]); ways.push(way); }
      } else { line.push(q); ways.push([1, 0]); }
      if ((uses.get(key(q)) ?? 0) > 1) nodes.add(line.length - 1);
      names.set(line.length - 1, key(q));
    });
    const raw = line.map((q, i) => push(q, ways[i], half, p.kind === "footway"));
    // Only stretches that are really covered are moved. One sample near a corner is not.
    let run = 0; const least = (p.kind === "footway" ? FOLLOWS : SHORTEST) / STEP, bad = raw.some(d => (run = Math.abs(d) > 0.25 ? run + 1 : 0) >= least); if (!bad) continue;
    const sum = raw.reduce((s, d) => s + d, 0), side = Math.sign(sum), need = raw.map((d, i) => room(line[i], ways[i], side, half, clear(line[i], ways[i], side, half, Math.max(0, d * side)))), reach = Math.round(EASE / STEP);
    const widest = need.map((_, i) => Math.max(...need.slice(Math.max(0, i - reach / 2 | 0), i + (reach / 2 | 0) + 1)));
    const eased = widest.map((_, i) => { let total = 0, n = 0; for (let k = -(reach / 2 | 0); k <= (reach / 2 | 0); k++) { const j = Math.max(0, Math.min(widest.length - 1, i + k)); total += widest[j]; n++; } return room(line[i], ways[i], side, half, clear(line[i], ways[i], side, half, total / n)); });
    // An end on the middle of a street or drive is its joint with it and stays there
    for (const end of [0, line.length - 1]) if (onRoad(line[end])) for (let k = 0; k < Math.min(eased.length, 12); k++) { const i = Math.abs(end - k); eased[i] = Math.min(eased[i], k * 0.5); }
    const out = line.map((q, i): Vec2 => {
      const a = ways[i], b = ways[Math.min(i + 1, ways.length - 1)], u = a[0] + b[0], v = a[1] + b[1], len = Math.hypot(u, v) || 1, bend = Math.max(0.5, (a[0] * u + a[1] * v) / len), d = eased[i] * side / bend;
      return [q[0] - v / len * d, q[1] + u / len * d];
    });
    for (const [i, id] of names) if (eased[i] > 0.005 && !moved.has(id)) moved.set(id, out[i]);
    // On the inner side of a bend the moved samples run back over each other. They leave the line, and joints with other paths stay
    const fine: Vec2[] = [], fixed = new Set<number>();
    out.forEach((q, i) => {
      const last = fine[fine.length - 1], joint = nodes.has(i) || i === 0 || i === out.length - 1, on = last ? (q[0] - last[0]) * ways[i][0] + (q[1] - last[1]) * ways[i][1] : 1;
      if (last && on < 0.75 * Math.hypot(q[0] - last[0], q[1] - last[1])) { if (!joint) return; while (fine.length > 1 && !fixed.has(fine.length - 1) && (q[0] - fine[fine.length - 1][0]) * ways[i][0] + (q[1] - fine[fine.length - 1][1]) * ways[i][1] < 0.1) fine.pop(); }
      if (joint || names.has(i)) fixed.add(fine.length);
      fine.push(q);
    });
    walks.set(p, simplified(fine, fixed, 0.05));
  }
  if (!walks.size) return paths;
  return paths.map(p => {
    const line = walks.get(p);
    if (line) return { ...p, points: line };
    // What joined the walk still does
    return isAnyRoad(p.kind) || !p.points.some(q => moved.has(key(q))) ? p : { ...p, points: p.points.map(q => moved.get(key(q)) ?? q) };
  });
}

/** How far before a footbridge a path runs straight on in line with it. */
const APPROACH = 1.4;

/**
 * Small repairs where paths meet, over the whole map. A path comes to a footbridge square, so that it ends flush with the deck and
 * never lies on it. A short plain link between two asphalt paths that run on in one line is asphalt as well.
 */
export function joinPaths(paths: Path[]): Path[] {
  const foot = (p: Path) => p.kind === "footway" || p.kind === "cycleway";
  const decks = new Map<string, Vec2>(), ends = new Map<string, { path: Path; way: Vec2 }[]>();
  const way = (from: Vec2, to: Vec2): Vec2 => { const len = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1; return [(to[0] - from[0]) / len, (to[1] - from[1]) / len]; };
  for (const p of paths) {
    const { points: q } = p, last = q.length - 1; if (!foot(p) || last < 1) continue;
    if (p.bridge) { decks.set(key(q[0]), way(q[1], q[0])); decks.set(key(q[last]), way(q[last - 1], q[last])); }
    for (const [at, from] of [[q[0], q[1]], [q[last], q[last - 1]]]) { const id = key(at), list = ends.get(id) ?? []; list.push({ path: p, way: way(from, at) }); ends.set(id, list); }
  }
  const asphalt = (p: Path, end: 0 | 1): boolean => {
    const q = p.points, [at, from] = end ? [q[q.length - 1], q[q.length - 2]] : [q[0], q[1]], mine = way(from, at);
    return (ends.get(key(at)) ?? []).some(e => e.path !== p && e.path.surface === "asphalt" && !e.path.bridge && -(e.way[0] * mine[0] + e.way[1] * mine[1]) > 0.8);
  };
  return paths.map(p => {
    if (!foot(p) || p.bridge || p.points.length < 2) return p;
    if (p.kind === "footway" && !p.surface && !p.court && asphalt(p, 0) && asphalt(p, 1)) p = { ...p, surface: "asphalt" };
    const points = [...p.points], first = decks.get(key(points[0])), last = decks.get(key(points[points.length - 1]));
    const before = ([x, y]: Vec2, [u, v]: Vec2): Vec2 => [x + u * APPROACH, y + v * APPROACH];
    // Points closer than the straight piece would fold the path back on itself
    const near = (q: Vec2, end: Vec2) => Math.hypot(q[0] - end[0], q[1] - end[1]) < APPROACH + 1.2;
    if (first) { const end = points[0]; while (points.length > 2 && near(points[1], end)) points.splice(1, 1); points.splice(1, 0, before(end, first)); }
    if (last) { const end = points[points.length - 1]; while (points.length > 2 && near(points[points.length - 2], end)) points.splice(-2, 1); points.splice(-1, 0, before(end, last)); }
    return first || last ? { ...p, points } : p;
  });
}
