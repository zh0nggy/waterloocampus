import assert from "node:assert/strict";
import * as THREE from "three";
import type { Path, Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { plotPoint } from "../client/src/a04Site";
import { site, toSite } from "../client/src/a05Site";
import { insideRingRoad, isCampusSurface } from "../client/src/campusPaving";
import { FootprintCollider } from "../client/src/collision";
import { MASK_ALL_PATHS, PavementIndex, pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";
import { Drawn } from "./structure_checks";

// Shared helpers for tools/a01_checks.ts .. tools/a16_checks.ts. Preserves exact checks, tolerances, and fault messages.

export type Fault = [string, string];
export type Expect = (ok: boolean, kind: string, text: string) => void;
export type AreaFaultResult = { faults: Fault[]; summary: string };
export type StepFlight = NonNullable<Terrain["a05Steps"]>["flights"][number];
export type BayRowInput = Parameters<typeof clearBays>[0][number];
export type BuiltBay = ReturnType<typeof clearBays>[number];

export const say = (p: Vec2): string => p.map(v => v.toFixed(1)).join(",");
export const sayPlot = (p: Vec2): string => say(toSite(...p));

/** Points along a line, with its direction and distance to the nearer end. */
export function* trace(points: Vec2[], step = 0.5): Generator<{ p: Vec2; u: Vec2; end: number }> {
  const spans = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1])), total = spans.reduce((a, l) => a + l, 0);
  let past = 0;
  for (let i = 0; i < spans.length; past += spans[i++]) {
    const [a, b] = [points[i], points[i + 1]], u: Vec2 = [(b[0] - a[0]) / spans[i], (b[1] - a[1]) / spans[i]];
    for (let s = 0; s < spans[i]; s += step) yield { p: [a[0] + u[0] * s, a[1] + u[1] * s], u, end: Math.min(past + s, total - past - s) };
  }
}

/** Assert zero area faults and print the standard summary line. */
export function assertAreaFaults(area: string, { faults, summary }: AreaFaultResult, opts: { limit?: number; indent?: string; label?: string; groupMax?: number } = {}): void {
  if (opts.groupMax !== undefined) {
    if (faults.length) {
      const kinds = new Map<string, string[]>();
      for (const [kind, text] of faults) kinds.set(kind, [...kinds.get(kind) ?? [], text]);
      for (const [kind, list] of kinds) console.log(`${area} ${kind}: ${list.length}\n  ${list.filter((_, i) => i % Math.ceil(list.length / opts.groupMax!) === 0).join("\n  ")}`);
    }
    assert(!faults.length, `${area}: ${faults.length} faults in ${summary}`);
    console.log(`${area}: ${summary}.`);
    return;
  }
  const limit = opts.limit ?? 60, indent = opts.indent ?? "", label = opts.label ?? "faults";
  assert(!faults.length, `${faults.length} ${area} ${label}:\n${indent}${faults.slice(0, limit).map(f => f.join(": ")).join(`\n${indent}`)}`);
  console.log(`${area}: ${summary} passed.`);
}

/** Interior tilt/bend (and optional 4 m sag) across lots in site coordinates (2 m grid). */
export function checkSiteLots(lots: Record<string, Vec2[]>, ground: (x: number, z: number) => number, expect: Expect, opts: { maxTilt: number; maxBend: number; maxSag?: number; prefix?: string }): number {
  const prefix = opts.prefix ?? ""; let spots = 0;
  for (const [id, ring] of Object.entries(lots)) {
    const pts = ring.map(p => toSite(...p)), [xs, zs] = [0, 1].map(k => pts.map(p => p[k]));
    for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 2) for (let z = Math.min(...zs) + 1; z < Math.max(...zs); z += 2) {
      if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([u, v]) => pointInRing(x + u, z + v, pts))) continue;
      const tilt = Math.hypot(ground(x + 1, z) - ground(x - 1, z), ground(x, z + 1) - ground(x, z - 1)) / 2;
      const bend = Math.max(Math.abs(ground(x + 1, z) + ground(x - 1, z) - 2 * ground(x, z)), Math.abs(ground(x, z + 1) + ground(x, z - 1) - 2 * ground(x, z)));
      if (opts.maxSag !== undefined) {
        const sag = Math.max(...([[1, 0], [0, 1]] as Vec2[]).map(([u, v]) => [2, -2].every(k => pointInRing(x + u * k, z + v * k, pts)) ? Math.abs(ground(x + 2 * u, z + 2 * v) + ground(x - 2 * u, z - 2 * v) - 2 * ground(x, z)) : 0));
        expect(sag < opts.maxSag, "lot", `${prefix}${id} steps ${(100 * sag).toFixed(1)} cm in 4 m at ${say([x, z])}`);
      }
      expect(tilt < opts.maxTilt && bend < opts.maxBend, "lot", `${prefix}${id} tilts ${(100 * tilt).toFixed(1)}% and bends ${(100 * bend).toFixed(1)} cm at ${say([x, z])}`);
      spots++;
    }
  }
  return spots;
}

/** Interior tilt/bend across lots in world EN coordinates (2 m grid, 1.5 m inset stencil). */
export function checkWorldLots(entries: [string, Vec2[]][], ground: (e: number, n: number) => number, expect: Expect, opts: { minN: number; maxTilt: (id: string, e: number, n: number) => number; maxBend: number; inside?: (id: string, e: number, n: number, ring: Vec2[]) => boolean }): number {
  let spots = 0;
  for (const [id, ring] of entries) {
    const inside = opts.inside ? (e: number, n: number) => opts.inside!(id, e, n, ring) : (e: number, n: number) => pointInRing(e, n, ring);
    for (let e = Math.min(...ring.map(p => p[0])); e < Math.max(...ring.map(p => p[0])); e += 2) for (let n = Math.max(opts.minN, Math.min(...ring.map(p => p[1]))); n < Math.max(...ring.map(p => p[1])); n += 2) {
      if (![[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([u, v]) => inside(e + u, n + v))) continue;
      const tilt = Math.hypot(ground(e + 1, n) - ground(e - 1, n), ground(e, n + 1) - ground(e, n - 1)) / 2;
      const bend = Math.max(Math.abs(ground(e + 1, n) + ground(e - 1, n) - 2 * ground(e, n)), Math.abs(ground(e, n + 1) + ground(e, n - 1) - 2 * ground(e, n)));
      expect(tilt < opts.maxTilt(id, e, n) && bend < opts.maxBend, "lot", `${id} tilts ${(100 * tilt).toFixed(1)}% and bends ${(100 * bend).toFixed(1)} cm at ${say([e, n])}`);
      spots++;
    }
  }
  return spots;
}

/** Walks and drives in site coordinates: crossfall, grade, and clearance. */
export function checkSiteWalksAndDrives(walks: [number, ...Vec2[]][], drives: [number, ...Vec2[]][], ground: (x: number, z: number) => number, surface: (x: number, z: number) => number, collider: FootprintCollider, expect: Expect, opts: { area?: string; minWalkEnd: number; maxLean: number; maxClimb: number; splitKinds?: boolean }): void {
  const open = (x: number, z: number, u: Vec2, r: number, drive: boolean) => [0, 0.7, -0.7].some(side => { const q: Vec2 = [x - u[1] * side * r, z + u[0] * side * r]; return !collider.hit(...site(...q), drive ? 0.75 : 0.3, surface(...q)); });
  for (const [lines, name] of [[walks, "walk"], [drives, "drive"]] as const) for (const [width, ...points] of lines) for (const { p: [x, z], u, end } of trace(points)) {
    if (end < (name === "drive" ? 5 : opts.minWalkEnd)) continue;
    const r = Math.min(width * 0.45, 3), lean = Math.abs(ground(x - u[1] * r, z + u[0] * r) - ground(x + u[1] * r, z - u[0] * r)) / (2 * r), climb = Math.abs(ground(x + u[0], z + u[1]) - ground(x - u[0], z - u[1])) / 2;
    if (opts.splitKinds) {
      expect(lean < opts.maxLean, `${name} lean`, `${(100 * lean).toFixed(1)}% at ${say([x, z])}`);
      expect(climb < opts.maxClimb, `${name} climb`, `${(100 * climb).toFixed(1)}% at ${say([x, z])}`);
      expect(open(x, z, u, r, name === "drive"), `${name} blocked`, `at ${say([x, z])}`);
    } else {
      expect(lean < opts.maxLean, name, `${opts.area} ${name} leans ${(100 * lean).toFixed(1)}% at ${say([x, z])}`);
      expect(climb < opts.maxClimb, name, `${opts.area} ${name} climbs ${(100 * climb).toFixed(1)}% at ${say([x, z])}`);
      expect(open(x, z, u, r, name === "drive"), name, `${opts.area} ${name} blocked at ${say([x, z])}`);
    }
  }
}

/** Site-coordinate stair flights: height, clearance, step size, and landing level. */
export function checkSiteFlights(flights: { x: number; z: number; dx: number; dz: number; top: number; landing: number; run?: number }[], surface: (x: number, z: number) => number, collider: FootprintCollider, expect: Expect, opts: { area?: string; startS: (f: { run?: number }) => number; blockBelow: number; maxStep: number; checkHeight?: boolean; splitKinds?: boolean; includeExpectedTop?: boolean }): void {
  for (const f of flights) {
    const length = Math.hypot(f.dx, f.dz), u: Vec2 = [f.dx / length, f.dz / length];
    if (opts.checkHeight) { const foot = surface(f.x + u[0] * 6, f.z + u[1] * 6); expect(f.top - foot < 1.7 && f.top - foot > -0.1, "stair height", `rises ${(f.top - foot).toFixed(2)} m at ${say([f.x, f.z])}`); }
    let last: number | undefined;
    for (let s = opts.startS(f); s >= -Math.min(0.3, f.landing - 0.5); s -= 0.05) {
      const p: Vec2 = [f.x + u[0] * s, f.z + u[1] * s], y = surface(...p);
      if (s < opts.blockBelow) expect(!collider.hit(...site(...p), 0.3, y), opts.splitKinds ? "stair blocked" : "stair", opts.splitKinds ? `at ${say(p)}` : `${opts.area} stair blocked at ${say(p)}`);
      if (last !== undefined) expect(Math.abs(y - last) < opts.maxStep, opts.splitKinds ? "stair step" : "stair", opts.splitKinds ? `${(y - last).toFixed(2)} m at ${say(p)}` : `${opts.area} stair rises ${(y - last).toFixed(2)} m at ${say(p)}`);
      last = y;
    }
    const suffix = opts.includeExpectedTop !== false ? `, not ${f.top}` : "";
    expect(Math.abs(last! - f.top) < 0.03, opts.splitKinds ? "landing" : "stair", opts.splitKinds ? `${last!.toFixed(2)} m at ${say([f.x, f.z])}${suffix}` : `${opts.area} landing is ${last!.toFixed(2)} m at ${say([f.x, f.z])}${suffix}`);
  }
}

/** Plot-coordinate building volumes (A04/A07/A08): unique presence, solidity, and roof height. */
export function checkPlotBuildings(scene: THREE.Object3D, world: WorldData, ids: Iterable<string>, plans: Record<string, { plot: Parameters<typeof plotPoint>[0]; floor: number; volumes: [number, number, number, number, number, number][] }>, builtName: string, collider: FootprintCollider, expect: Expect, opts: { area: string; tolLow: number; strictDuplicate?: boolean; prefixBuilding?: boolean }): void {
  const built = scene.getObjectByName(builtName), down = new THREE.Raycaster(), label = opts.prefixBuilding ? `${opts.area} building ` : "";
  assert(built, `Missing ${opts.area} buildings`);
  for (const id of ids) {
    const matches = world.buildings.filter(b => b.id === id), { plot, floor, volumes } = plans[id];
    if (opts.strictDuplicate) assert.equal(matches.length, 1, `${opts.area} building ${id} appears ${matches.length} times`);
    else expect(matches.length === 1, "building", `${label}${id} appears ${matches.length} times`);
    for (const [l, t, r, s, low] of volumes) {
      if (r - l < 3 || s - t < 3) continue;
      const u = l + (r - l) * 0.31, v = t + (s - t) * 0.37, [x, z] = plotPoint(plot, u, v), [e, n] = site(x, z);
      const high = Math.max(...volumes.filter(q => u >= q[0] && u <= q[2] && v >= q[1] && v <= q[3]).map(q => q[5]));
      if (low < 1) expect(collider.hit(e, n, 0.25, floor + 0.2), "building", `${label}${id} is not solid at ${say([x, z])}`);
      down.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
      const top = (down.intersectObject(built, true)[0]?.point.y ?? NaN) - floor;
      expect(top > high - opts.tolLow && top < high + 4.8, "building", `${label}${id} tops out at ${top.toFixed(1)} m at ${say([x, z])}, planned ${high}`);
    }
  }
}

/** Row-level parking bay retention after obstacle/building filtering. */
export function checkRowBays(rows: BayRowInput[], bays: BuiltBay[], minRatio: number, expect: Expect, opts: { label?: (row: BayRowInput, i: number) => string; countText?: (drawn: number, total: number) => string } = {}): void {
  rows.forEach((row, i) => {
    const drawn = bays.filter(b => b.row === i).length;
    expect(drawn >= row.bays * minRatio, "bays", `${opts.label ? opts.label(row, i) : `row ${i}`} ${opts.countText ? opts.countText(drawn, row.bays) : `keeps ${drawn} of ${row.bays}`}`);
  });
}

/** Mapped streets/walks/drives: clearance, crossfall, grade, and optional bend. */
export function checkMappedRoutes(world: WorldData, inArea: (e: number, n: number) => boolean, ground: (e: number, n: number) => number, surface: (e: number, n: number) => number, collider: FootprintCollider, expect: Expect, opts: { defaultDriveWidth?: number; minDriveEnd?: number; minWalkEnd?: number; driveRadius?: number; walkRadius?: number; surfaceOffset?: number; useGroundForBlock?: boolean; skipPath?: (path: Path) => boolean; skipPoint?: (path: Path, p: Vec2, end: number, drive: boolean) => boolean; skipBlock?: (path: Path, p: Vec2, end: number, drive: boolean) => boolean; skipGrade?: (path: Path, p: Vec2, end: number, drive: boolean, r: number) => boolean; extraCheck?: (path: Path, p: Vec2, u: Vec2, end: number, drive: boolean) => void; maxLean: (path: Path, p: Vec2, drive: boolean) => number | undefined; maxClimb: (path: Path, p: Vec2, drive: boolean) => number; maxBend?: (path: Path, p: Vec2, drive: boolean, end: number) => number | undefined; pathName?: (path: Path, kind: "blocked" | "lean" | "climb" | "bend") => string; formatPoint?: (p: Vec2) => string; blockedDetail?: (p: Vec2) => string; countStep?: number }): number {
  const fmt = opts.formatPoint ?? sayPlot, minDriveEnd = opts.minDriveEnd ?? 3, minWalkEnd = opts.minWalkEnd ?? 0.8, driveRadius = opts.driveRadius ?? 0.9, walkRadius = opts.walkRadius ?? 0.35, surfaceOffset = opts.surfaceOffset ?? 0.25, stepCount = opts.countStep ?? 1;
  let total = 0;
  for (const path of world.paths) {
    if (path.bridge || opts.skipPath?.(path)) continue;
    const drive = ["arterial", "road", "service"].includes(path.kind), r = Math.min((path.width ?? (drive && opts.defaultDriveWidth !== undefined ? opts.defaultDriveWidth : 2)) * 0.45, 3);
    for (const { p, u, end } of trace(path.points)) {
      const [e, n] = p; if (!inArea(e, n) || opts.skipPoint?.(path, p, end, drive)) continue;
      total += stepCount;
      const side = (s: number): Vec2 => [e - u[1] * s * r, n + u[0] * s * r];
      if (end > (drive ? minDriveEnd : minWalkEnd) && !opts.skipBlock?.(path, p, end, drive)) {
        const hitY = opts.useGroundForBlock ? () => ground(e, n) + surfaceOffset : (q: Vec2) => surface(q[0], q[1]) + surfaceOffset;
        expect([0, 0.7, -0.7].some(s => { const q = side(s); return !collider.hit(...q, drive ? driveRadius : walkRadius, hitY(q)); }), "blocked", `${opts.pathName ? opts.pathName(path, "blocked") : path.kind} at ${fmt(p)}${opts.blockedDetail ? opts.blockedDetail(p) : ""}`);
      }
      opts.extraCheck?.(path, p, u, end, drive);
      if (path.kind === "crossing" || end < 2 || opts.skipGrade?.(path, p, end, drive, r)) continue;
      const lean = Math.abs(ground(...side(1)) - ground(...side(-1))) / (2 * r), climb = Math.abs(ground(e + u[0], n + u[1]) - ground(e - u[0], n - u[1])) / 2, leanLimit = opts.maxLean(path, p, drive);
      if (leanLimit !== undefined) expect(lean < leanLimit, "lean", `${opts.pathName ? opts.pathName(path, "lean") : `${path.kind}${path.court ? " court" : ""}`} ${(100 * lean).toFixed(1)}% at ${fmt(p)}`);
      expect(climb < opts.maxClimb(path, p, drive), "climb", `${opts.pathName ? opts.pathName(path, "climb") : path.kind} ${(100 * climb).toFixed(1)}% at ${fmt(p)}`);
      const bendLimit = opts.maxBend?.(path, p, drive, end);
      if (bendLimit !== undefined) { const bend = Math.abs(ground(e + u[0], n + u[1]) + ground(e - u[0], n - u[1]) - 2 * ground(e, n)); expect(bend < bendLimit, "bend", `${opts.pathName ? opts.pathName(path, "bend") : path.kind} ${(100 * bend).toFixed(1)} cm at ${fmt(p)}`); }
    }
  }
  return total;
}

/** Ring Road campus-surface rules on footways and courts. */
export function checkRingRoadPaving(world: WorldData, inArea: (e: number, n: number) => boolean, courts: { ring: Vec2[]; color?: number; road?: boolean }[], expect: Expect, opts: { allowCourtFootway?: boolean; scopeRingToArea?: boolean; skipSidewalkRing?: boolean; skipCourtColor?: number; checkCourts?: boolean } = {}): void {
  for (const p of world.paths) if (p.kind === "footway" && !p.bridge && p.points.every(q => inArea(...q) && insideRingRoad(...toSite(...q)))) expect(p.surface !== undefined || (opts.allowCourtFootway === true && p.court === true), "paving", `a walk without campus paving at ${sayPlot(p.points[0])}`);
  for (const p of world.paths) if (isCampusSurface(p.surface) && !(opts.skipSidewalkRing && p.kind === "sidewalk") && (!opts.scopeRingToArea || p.points.some(q => inArea(...q)))) for (const q of p.points) expect(insideRingRoad(...toSite(...q)), "ring", `campus paving beyond Ring Road at ${sayPlot(q)}`);
  if (opts.checkCourts !== false) for (const { ring, color, road } of courts) if (!road && color !== undefined && color !== opts.skipCourtColor) for (const q of ring) expect(insideRingRoad(...q), "ring", `campus paving beyond Ring Road at ${q}`);
}

/** Nothing stands on roads, arterials, cycleways, or crossings in a Ring Road quarter. */
export function checkRoadObstacles(world: WorldData, inArea: (e: number, n: number) => boolean, surface: (p: Vec2) => number, collider: FootprintCollider, expect: Expect, roadEdge = 3.6): void {
  const roadSides = [-roadEdge, -1.8, 0, 1.8, roadEdge];
  for (const w of world.paths) if (!w.bridge && ["road", "arterial", "cycleway", "crossing"].includes(w.kind)) for (const { p, u, end } of trace(w.points, 0.4)) if (inArea(...p) && end > 0.3) for (const side of w.kind === "road" ? roadSides : [-0.8, 0, 0.8]) {
    const q: Vec2 = [p[0] - u[1] * side, p[1] + u[0] * side]; expect(!collider.hit(...q, 0.1, surface(q) + 0.25), "road", `something stands on a ${w.kind} at ${sayPlot(q)}`);
  }
}

/** Locate an area's slice of `terrain.a05Steps.flights` by its first flight's plot origin. */
export function findAreaFlights(terrain: Terrain, flights: { x: number; z: number }[], area: string): { steps: StepFlight[]; own: StepFlight[] } {
  const steps = terrain.a05Steps?.flights ?? [], first = steps.findIndex(f => { const [x, z] = toSite(...f.origin); return Math.hypot(x - flights[0].x, z - flights[0].z) < 0.05; });
  assert(first >= 0, `Missing ${area} stairs`);
  return { steps, own: steps.slice(first, first + flights.length) };
}

/** Whether world EN point `p` lies within `reach` metres of any stair flight in `flights`. */
export const inFlights = (flights: StepFlight[], p: Vec2, reach = 1): boolean => flights.some(({ origin: [x, y], dir: [u, v], half, length, landing }) => { const a = (p[0] - x) * u + (p[1] - y) * v, s = Math.abs(-(p[0] - x) * v + (p[1] - y) * u); return a > -landing - reach && a < length + reach && s < half + reach; });

/** Every campus footway/sidewalk end meets other paving, a stair, a building, or a door. */
export function checkCampusWalkEnds(world: WorldData, inArea: (e: number, n: number) => boolean, paved: (p: Vec2) => boolean, onStairs: (p: Vec2, reach?: number) => boolean, collider: FootprintCollider, nearDoor: (x: number, z: number) => boolean, expect: Expect, requireInsideRing = false): void {
  for (const { kind, bridge, points } of world.paths) if ((kind === "footway" || kind === "sidewalk") && !bridge) for (const [p, q] of [[points[0], points[1]], [points[points.length - 1], points[points.length - 2]]]) {
    if (!inArea(...p) || (requireInsideRing && !insideRingRoad(...toSite(...p)))) continue;
    const len = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, on = (d: number, s = 0): Vec2 => [p[0] + (p[0] - q[0]) / len * d - (p[1] - q[1]) / len * s, p[1] + (p[1] - q[1]) / len * d + (p[0] - q[0]) / len * s];
    const [x, z] = toSite(...p), met = nearDoor(x, z) || onStairs(p, 0.8) || [0.5, 1].some(d => paved(on(d)) || onStairs(on(d)) || collider.buildingAt(...on(d))) || [-1.7, 1.7].some(s => paved(on(0, s))) || world.paths.some(w => w.points !== points && w.points.some(o => Math.hypot(o[0] - p[0], o[1] - p[1]) < 0.3));
    expect(met, "end", `a ${kind} stops short at ${sayPlot(p)}`);
  }
}

/** Door threshold heights, paving, and clearance for every entry in an area. */
export function checkDoorThresholds<T extends { b: string; face: string; width: number; steps?: boolean }>(world: WorldData, entries: T[], resolve: (entry: T) => { p: Vec2; out: Vec2; y: number }, surface: (p: Vec2) => number, paved: (p: Vec2) => boolean, collider: FootprintCollider, expect: Expect, opts: { tol?: number; raisedDepths?: number[]; blockedDetail?: (p: Vec2) => string } = {}): void {
  const tol = opts.tol ?? 0.07, raisedDepths = opts.raisedDepths ?? [0.4, 0.8];
  for (const entry of entries) {
    const { p: [x, z], out: [u, v], y } = resolve(entry), name = `${world.buildings.find(q => q.id === entry.b)?.name ?? entry.b} ${entry.face}`;
    for (const d of entry.steps ? raisedDepths : [0.5, 1.2, 2]) for (const s of [-0.45, 0, 0.45]) {
      const p = site(x + u * d - v * s * entry.width, z + v * d + u * s * entry.width), h = surface(p);
      expect(Math.abs(h - y) < tol, "door", `${name} at ${sayPlot(p)} is ${(100 * (h - y)).toFixed(0)} cm off its threshold`);
      if (!entry.steps) expect(paved(p), "door", `${name} opens onto grass at ${sayPlot(p)}`);
    }
    for (const d of entry.steps ? [0.7] : [0.7, 1.3]) { const p = site(x + u * d, z + v * d); expect(!collider.hit(...p, 0.3, surface(p) + 0.25), "door", `${name} is blocked at ${sayPlot(p)}${opts.blockedDetail ? opts.blockedDetail(p) : ""}`); }
  }
}

/** Walk every campus stair flight along middle & both edges from landing to foot. */
export function checkCampusStairs(own: StepFlight[], surface: (p: Vec2) => number, ground: (p: Vec2) => number, collider: FootprintCollider, expect: Expect, opts: { skipFlight?: (f: StepFlight) => boolean; edgeInset?: number; startOffset?: (f: StepFlight, i: number) => number; cornerCheck?: (f: StepFlight, i: number, side: number, at: (s: number, side: number) => Vec2) => boolean; endPad?: number; tolLanding?: number; maxUp?: number; maxDown?: number; tolFoot?: number; stopWalk?: (f: StepFlight, s: number, p: Vec2) => boolean; allowBlocked?: (f: StepFlight, s: number) => boolean; checkGround?: (f: StepFlight, s: number) => boolean; blockedDetail?: (p: Vec2) => string; includeSpotOnEndpoints?: boolean } = {}): void {
  const inset = opts.edgeInset ?? 0.4, endPad = opts.endPad ?? 1.2, tolLanding = opts.tolLanding ?? 0.04, maxUp = opts.maxUp ?? 0.03, maxDown = opts.maxDown ?? 0.24, tolFoot = opts.tolFoot ?? 0.2;
  own.forEach((f, i) => {
    if (opts.skipFlight?.(f)) return;
    const { origin: [x, y], dir: [u, v], half, top, foot, length, landing } = f, at = (s: number, side: number): Vec2 => [x + s * u - side * v, y + s * v + side * u];
    for (const side of [0, inset - half, half - inset]) {
      if (opts.cornerCheck?.(f, i, side, at)) continue;
      const start = opts.startOffset?.(f, i) ?? 0; let last = surface(at(start || -Math.min(0.3, landing / 2), side));
      expect(Math.abs(last - top + (start && (top - foot) * start / length)) < (start ? 0.15 : tolLanding), "stairs", `${i}: the landing is at ${last.toFixed(2)}, not ${top.toFixed(2)}${opts.includeSpotOnEndpoints ? `, at ${sayPlot(at(0, side))}` : ""}`);
      for (let s = start; s < length + endPad; s += 0.1) {
        const p = at(s, side), h = surface(p); if (opts.stopWalk?.(f, s, p)) break;
        expect(h <= last + maxUp && last - h < maxDown, "stairs", `${i}: ${(100 * (h - last)).toFixed(0)} cm step at ${sayPlot(p)}`);
        expect(!collider.hit(...p, 0.25, h + 0.25) || (opts.allowBlocked?.(f, s) ?? false), "stairs", `${i}: blocked at ${sayPlot(p)}${opts.blockedDetail ? opts.blockedDetail(p) : ""}`);
        if (!opts.checkGround || opts.checkGround(f, s)) expect(h >= ground(p) - 0.02, "stairs", `${i}: under the ground at ${sayPlot(p)}`);
        last = h;
      }
      expect(Math.abs(last - foot) < tolFoot, "stairs", `${i}: ends ${(100 * (last - foot)).toFixed(0)} cm from its foot${opts.includeSpotOnEndpoints ? ` at ${sayPlot(at(length, side))}` : ""}`);
    }
  });
}

/** 1.5 m grid tilt & bend across a plot-coordinate court or lot polygon. */
export function checkEvenGrid(name: string, ring: Vec2[], keep: (x: number, z: number) => boolean, ground: (p: Vec2) => number, expect: Expect, opts: { maxTilt: number | ((x: number, z: number) => number); maxBend: number; skip?: (x: number, z: number) => boolean }): number {
  const xs = ring.map(p => p[0]), zs = ring.map(p => p[1]); let spots = 0;
  for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 1.5) for (let z = Math.min(...zs) + 1; z < Math.max(...zs); z += 1.5) {
    if (opts.skip?.(x, z) || ![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => keep(x + a, z + b))) continue;
    const h = (a: number, b: number) => ground(site(x + a, z + b)), tilt = Math.hypot(h(1, 0) - h(-1, 0), h(0, 1) - h(0, -1)) / 2, bend = Math.max(Math.abs(h(1, 0) + h(-1, 0) - 2 * h(0, 0)), Math.abs(h(0, 1) + h(0, -1) - 2 * h(0, 0)));
    expect(tilt < (typeof opts.maxTilt === "function" ? opts.maxTilt(x, z) : opts.maxTilt) && bend < opts.maxBend, name, `tilts ${(100 * tilt).toFixed(1)}% and bends ${(100 * bend).toFixed(1)} cm at ${x.toFixed(1)},${z.toFixed(1)}`);
    spots++;
  }
  return spots;
}

/** No footway traces a closed rim (> 100 m²) around a paved area. */
export function checkNoRimLoopWalks(world: WorldData, inArea: (e: number, n: number) => boolean, expect: Expect): void {
  for (const { kind, court, points } of world.paths) if (kind === "footway" && !court && points.length > 3 && Math.hypot(points[0][0] - points[points.length - 1][0], points[0][1] - points[points.length - 1][1]) < 0.1 && points.some(p => inArea(...p)))
    expect(Math.abs(points.reduce((t, [e, n], i) => { const [u, v] = points[(i + 1) % points.length]; return t + e * v - u * n; }, 0) / 2) < 100, "outline", `a walk follows the rim of a paved area at ${sayPlot(points[0])}`);
}

/** Street furniture clearance checker (paths, buildings, lots, stairs, and lanes). */
export function makeFurnitureClear(world: WorldData, pavement: PavementIndex, courts: { ring: Vec2[]; road?: boolean }[], inBuilding: (x: number, z: number) => boolean, onStairs: (p: Vec2, reach?: number) => boolean, expect: Expect, mode: "mask" | "walks"): (what: string, x: number, z: number, reach: number, scope: number | boolean) => void {
  return (what, x, z, reach, scope) => {
    const p = site(x, z);
    for (const path of world.paths) if (!path.bridge && (mode === "mask" ? (scope === MASK_ALL_PATHS || ["road", "service", "arterial"].includes(path.kind)) : ((scope === true && !path.court) || ["road", "service", "arterial", "cycleway"].includes(path.kind)))) for (let i = 1; i < path.points.length; i++) {
      const [a, b] = [path.points[i - 1], path.points[i]], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * u + (p[1] - a[1]) * v) / (u * u + v * v || 1))), d = Math.hypot(p[0] - a[0] - t * u, p[1] - a[1] - t * v);
      expect(d > (path.court ? 0.9 : (path.width ?? 2) / 2) + reach, "furniture", `${what} at ${x},${z} stands ${d.toFixed(1)} m from the middle of a ${path.kind}`);
    }
    if (mode === "mask") {
      expect(!inBuilding(x, z), "furniture", `${what} at ${x},${z} stands in a building`);
      expect(!pavement.inParking(...p) && !onStairs(p, 0.3), "furniture", `${what} at ${x},${z} stands in a lot or on a stair`);
      for (const { ring, road } of courts) if (road && what !== "rack") expect(!pointInRing(x, z, ring), "furniture", `${what} at ${x},${z} stands in a lane`);
    } else {
      expect(!inBuilding(x, z) && !pavement.inParking(...p) && !onStairs(p, 0.3), "furniture", `${what} at ${x},${z} stands in a building, a lot or on a stair`);
      for (const { ring, road } of courts) if (road) expect(!pointInRing(x, z, ring), "furniture", `${what} at ${x},${z} stands in a lane`);
    }
  };
}

/** Ring Road and adjacent bike trail crossfall and 8 m longitudinal wave check. */
export function checkRouteRipple(lines: { line: Vec2[]; half: number; kind?: string; minEnd?: number; filter?: (p: Vec2, end: number) => boolean }[], ground: (p: Vec2) => number, expect: Expect, opts: { maxLean: number; maxWave: number; faultKind: string }): void {
  for (const { line, half, kind, minEnd = 14, filter } of lines) for (const { p: [e, n], u, end } of trace(line)) {
    if (end <= minEnd || (filter && !filter([e, n], end))) continue;
    const h = (along: number, over = 0) => ground([e + u[0] * along - u[1] * over, n + u[1] * along + u[0] * over]), lean = Math.abs(h(0, half) - h(0, -half)) / (2 * half), wave = Math.max(...[-half, 0, half].map(o => Math.abs(h(4, o) + h(-4, o) - 2 * h(0, o)) / 2));
    expect(lean < opts.maxLean && wave < opts.maxWave, opts.faultKind, `${kind ? `${kind} ` : ""}leans ${(100 * lean).toFixed(1)}% and waves ${(100 * wave).toFixed(1)} cm at ${sayPlot([e, n])}`);
  }
}

/** Campus court edges meet the drawn lawn mesh within 6 cm. */
export function checkLawnEdges(scene: THREE.Object3D, terrain: Terrain, courts: { ring: Vec2[]; road?: boolean; color?: number }[], inArea: (e: number, n: number) => boolean, paved: (p: Vec2) => boolean, inBuilding: (x: number, z: number) => boolean, onStairs: (p: Vec2, reach?: number) => boolean, topAt: (object: THREE.Object3D, p: Vec2) => number, expect: Expect, opts: { skipNear?: (at: (d: number) => Vec2) => boolean; skipEdge?: (at: (d: number) => Vec2) => boolean } = {}): number {
  const lawn = scene.getObjectByName("paths-millar-sides");
  if (!lawn) { expect(false, "lawn edge", "the lawn beside the paving is missing"); return 0; }
  let edges = 0;
  for (const { ring, road, color } of courts) if (!road && color !== undefined) ring.forEach(([x, z], i) => {
    const [u, v] = ring[(i + 1) % ring.length], long = Math.hypot(u - x, v - z); if (long < 1.5) return;
    const [mx, mz] = [(x + u) / 2, (z + v) / 2], way = pointInRing(mx + (v - z) / long * 0.05, mz - (u - x) / long * 0.05, ring) ? -1 : 1, at = (d: number): Vec2 => [mx + way * (v - z) / long * d, mz - way * (u - x) / long * d];
    if ([0.15, 0.5, 1, 1.6].some(d => paved(site(...at(d))) || inBuilding(...at(d)) || onStairs(site(...at(d)))) || !inArea(...site(...at(1))) || opts.skipNear?.(at) || opts.skipEdge?.(at)) return;
    const p = site(...at(0.15)), low = terrain.heightAt(...p) + terrain.parkingLift - Math.max(...[[0, 0], [0.03, 0.02], [-0.02, 0.03]].map(([e, n]) => topAt(lawn, [p[0] + e, p[1] + n])));
    edges++; expect(low < 0.06, "lawn edge", `the paving stands ${(100 * low).toFixed(0)} cm over the grass at ${sayPlot(p)}`);
  });
  return edges;
}

/** Volume-plan buildings (A13–A16): unique presence, roof height, and ground solidity. */
export function checkVolumeBuildings(built: THREE.Object3D, world: WorldData, plans: Record<string, { volumes: { ring: Vec2[]; to: number; from: number }[]; datum: number }>, collider: FootprintCollider, ground: (p: Vec2) => number, expect: Expect, opts: { skipVolume?: (id: string, x: number, z: number, to: number) => boolean; highestOf?: (id: string, volumes: { ring: Vec2[]; to: number }[], x: number, z: number) => number; maxRoofOver?: number; tolLow?: number; capHitAbove?: number } = {}): number {
  const down = new THREE.Raycaster(), tolLow = opts.tolLow ?? 1.2; let roofs = 0;
  for (const [id, { volumes, datum }] of Object.entries(plans)) {
    expect(world.buildings.filter(b => b.id === id).length === 1, "building", `${id} does not appear once`);
    for (const { ring, to, from } of volumes) {
      const [x, z] = [0, 1].map(k => (Math.min(...ring.map(p => p[k])) + Math.max(...ring.map(p => p[k]))) / 2);
      if (!pointInRing(x, z, ring) || opts.skipVolume?.(id, x, z, to)) continue;
      const high = opts.highestOf ? opts.highestOf(id, volumes, x, z) : Math.max(...volumes.filter(v => pointInRing(x, z, v.ring)).map(v => v.to));
      if (high !== to || to < 2) continue;
      const [e, n] = site(x, z); down.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
      const hits = down.intersectObject(built, true), top = (opts.capHitAbove !== undefined ? hits.find(h => h.point.y < to + datum + opts.capHitAbove!) : hits[0])?.point.y ?? -Infinity, want = to + datum;
      expect(opts.maxRoofOver !== undefined ? (top > want - tolLow && top < want + opts.maxRoofOver) : top > want - tolLow, "roof", `${id} is ${top.toFixed(1)} m high at ${x.toFixed(0)},${z.toFixed(0)}, not ${want.toFixed(1)}`);
      roofs++;
      if (from < 0 && to > 2) expect(collider.hit(e, n, 0.25, ground([e, n]) + 0.4), "building", `${id} is not solid at ${x.toFixed(0)},${z.toFixed(0)}`);
    }
  }
  return roofs;
}

/** Site-coordinate trees stay inside map bounds and off paths, lots, and buildings. */
export function checkSiteTrees(trees: [number, number, ...unknown[]][], world: WorldData, lotIds: Set<string>, buildingIds: Set<string>, expect: Expect, opts: { inBounds: (x: number, z: number, p: Vec2) => boolean; pavement?: PavementIndex; skipMinHeight?: boolean; pathText?: string; splitKinds?: boolean }): void {
  const lots = (world.parking ?? []).filter(l => lotIds.has(l.id)), prefix = opts.splitKinds ? "" : "Tree ";
  for (const [x, z] of trees) {
    const p = site(x, z);
    if (opts.pavement) expect(!opts.pavement.inPathMask(...p, 0xffff, 0), "tree", `${prefix}${opts.pathText ?? "on a road or walk"} at ${say([x, z])}`);
    expect(opts.inBounds(x, z, p), "tree", `${prefix}past the edge of the map at ${say([x, z])}`);
    expect(!lots.some(l => pointInRing(...p, l.footprint) && !l.holes?.some(ring => pointInRing(...p, ring))), "tree", `${prefix}in a lot at ${say([x, z])}`);
    expect(!world.buildings.some(b => buildingIds.has(b.id) && pointInRing(...p, b.footprint) && !(opts.skipMinHeight && b.minHeight)), "tree", `${prefix}in a building at ${say([x, z])}`);
  }
}

/** Cached Drawn-backed vertical top ray helper. */
export function makeTopAt(quarter: Vec2[], margin = 20): (object: THREE.Object3D, p: Vec2) => number {
  const indexes = new Map<THREE.Object3D, Drawn>();
  return (object, p) => { let drawn = indexes.get(object); if (!drawn) indexes.set(object, drawn = new Drawn(object, quarter, margin)); return drawn.column(...toSite(...p))[0] ?? -Infinity; };
}
