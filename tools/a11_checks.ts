import assert from "node:assert/strict";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { A11_ADDED, A11_APARTMENTS, A11_BUILDINGS, A11_SOUTH, A11_TERRACES, doorsAlong, trimSouth } from "../client/src/a11Plans";
import { A11_CARRIAGEWAY, A11_LOTS, A11_ROADS, A11_ROWS, inA11, WIDE_CARRIAGEWAY } from "../client/src/a11Site";
import { computeMapBounds } from "../client/src/bounds";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { A11_GOALS, A11_LAMPS, A11_TREES, DOG_RUN, lampSpots, TIMBER_FENCES } from "../client/src/landmarks/a11Grounds";
import { WALL_OVERRUNS } from "../client/src/landmarks/a04Walls";
import { WP_ARMOUR_BOULDERS } from "../client/src/landmarks/waterlooParkSouth";
import { MASK_ALL_PATHS, MASK_ANY_ROAD, PavementIndex, pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";

const say = (p: Vec2) => p.map(v => v.toFixed(1)).join(",");
const north = -A11_SOUTH + 1;
/** Points every half metre along a line, with its direction and distance to the nearer end. */
function* trace(points: Vec2[], step = 0.5): Generator<{ p: Vec2; u: Vec2; end: number }> {
  const spans = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1])), total = spans.reduce((a, l) => a + l, 0);
  let past = 0;
  for (let i = 0; i < spans.length; past += spans[i++]) {
    const [a, b] = [points[i], points[i + 1]], u: Vec2 = [(b[0] - a[0]) / spans[i], (b[1] - a[1]) / spans[i]];
    for (let s = 0; s < spans[i]; s += step) yield { p: [a[0] + u[0] * s, a[1] + u[1] * s], u, end: Math.min(past + s, total - past - s) };
  }
}

/** Every A11 fault as [kind, text]. */
export function westmountFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): { faults: [string, string][]; summary: string } {
  const ground = (e: number, n: number) => terrain.heightAt(e, n), faults: [string, string][] = [];
  const expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);

  // Lots are even planes.
  let spots = 0;
  for (const [id, ring] of Object.entries(A11_LOTS)) for (let e = Math.min(...ring.map(p => p[0])); e < Math.max(...ring.map(p => p[0])); e += 2) for (let n = Math.max(north, Math.min(...ring.map(p => p[1]))); n < Math.max(...ring.map(p => p[1])); n += 2) {
    if (![[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([u, v]) => pointInRing(e + u, n + v, ring))) continue;
    const tilt = Math.hypot(ground(e + 1, n) - ground(e - 1, n), ground(e, n + 1) - ground(e, n - 1)) / 2, bend = Math.max(Math.abs(ground(e + 1, n) + ground(e - 1, n) - 2 * ground(e, n)), Math.abs(ground(e, n + 1) + ground(e, n - 1) - 2 * ground(e, n)));
    expect(tilt < 0.07 && bend < 0.08, "lot", `${id} tilts ${(100 * tilt).toFixed(1)}% and bends ${(100 * bend).toFixed(1)} cm at ${say([e, n])}`);
    spots++;
  }
  // Streets are level from curb to curb and climb steadily.
  for (const { line, half, street } of A11_ROADS) for (const { p: [e, n], u, end } of trace(line, 2)) {
    if (end < 12 || n < north + 4 || e > 498) continue;
    const r = street ? Math.min(half - 5, 6) : half - 1.4, lean = Math.abs(ground(e - u[1] * r, n + u[0] * r) - ground(e + u[1] * r, n - u[0] * r)) / (2 * r), bend = Math.abs(ground(e + 3 * u[0], n + 3 * u[1]) + ground(e - 3 * u[0], n - 3 * u[1]) - 2 * ground(e, n));
    expect(lean < (street ? 0.02 : 0.085), street ? "street lean" : "drive lean", `${(100 * lean).toFixed(1)}% at ${say([e, n])}`);
    expect(bend < (street ? 0.05 : 0.17), street ? "street bend" : "drive bend", `${(100 * bend).toFixed(1)} cm at ${say([e, n])}`);
  }
  // Every mapped route is open, level across and even.
  let mapped = 0;
  for (const path of world.paths) {
    const drive = ["arterial", "road", "service"].includes(path.kind);
    for (const { p: [e, n], u, end } of trace(path.points)) {
      if (!inA11(e, n) || n < north || path.bridge) continue;
      mapped++;
      const r = Math.min((path.width ?? 2) * 0.45, 3), open = [0, 0.7, -0.7].some(s => !collider.hit(e - u[1] * s * r, n + u[0] * s * r, drive ? 0.9 : 0.35, ground(e, n) + 0.2));
      if (end > (drive ? 3 : 0.8)) expect(open, "blocked", `${path.kind} at ${say([e, n])}`);
      if (path.kind === "crossing" || end < 2) continue;
      const lean = Math.abs(ground(e - u[1] * r, n + u[0] * r) - ground(e + u[1] * r, n - u[0] * r)) / (2 * r), climb = Math.abs(ground(e + u[0], n + u[1]) - ground(e - u[0], n - u[1])) / 2;
      expect(lean < (path.surface ? 0.15 : 0.11), "lean", `${path.name ?? path.kind} ${(100 * lean).toFixed(1)}% at ${say([e, n])}`);
      expect(climb < (path.surface ? 0.23 : 0.13), "climb", `${path.name ?? path.kind} ${(100 * climb).toFixed(1)}% at ${say([e, n])}`);
    }
  }
  // The ground lies level in front of every door, just below the floor.
  const doors: { name: string; a: Vec2; b: Vec2; t: number; rect: Vec2[] }[] = [];
  for (const [no, [a, b]] of Object.entries(A11_APARTMENTS)) doors.push({ name: no, a, b, t: Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, rect: [a, b] });
  for (const { id, rows } of A11_TERRACES) rows.forEach((row, j) => { for (const t of doorsAlong(row, j)) doors.push({ name: `${id}/${j}`, a: row[0], b: row[1], t, rect: [row[0], row[1]] }); });
  for (const { name, a, b, t } of doors) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), u: Vec2 = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], at = (s: number, out: number): Vec2 => [a[0] + u[0] * s + u[1] * out, a[1] + u[1] * s - u[0] * out], [e, n] = at(t, 0.6);
    if (n < north + 1) continue;
    const slope = Math.abs(ground(...at(t - 0.7, 0.8)) - ground(...at(t + 0.7, 0.8))), sink = ground(...at(t, 0.2)) - ground(...at(t, 2));
    expect(slope < 0.08, "door", `${name} has ${(100 * slope).toFixed(0)} cm across its step at ${say([e, n])}`);
    expect(Math.abs(sink) < 0.3, "door", `${name} drops ${(100 * sink).toFixed(0)} cm in front at ${say([e, n])}`);
  }
  const pavement = new PavementIndex(world.paths, world.parking ?? []);
  // The junction of University and Westmount is asphalt from corner to corner
  for (let u = 0; u <= 1; u += 0.1) for (let v = 0; v <= 1; v += 0.1) {
    const e = 116.16 + 12.12 * u + 4.9 * v, n = -697.04 - 4.82 * u + 11.1 * v;
    expect(pavement.inPathMask(e, n, MASK_ANY_ROAD, 0), "junction", `a hole at ${say([e, n])}`);
  }
  // Trees, lamps and fences keep off the paving, and each lamp stands.
  const lamps = lampSpots(pavement);
  expect(lamps.length === A11_LAMPS.length, "lamp", `${lamps.length} of ${A11_LAMPS.length} have room`);
  for (const { at: [e, n] } of lamps) {
    expect(!pavement.inPathMask(e, n, 0xffff, 0.05) && !pavement.inParking(e, n), "lamp", `on paving at ${say([e, n])}`);
    expect(obstacles.some(({ footprint, maxY }) => maxY > ground(e, n) + 5 && Math.hypot(footprint[0][0] - e, footprint[0][1] - n) < 0.4), "lamp", `missing at ${say([e, n])}`);
  }
  for (const line of TIMBER_FENCES) for (const { p } of trace(line)) if (p[0] < 498) expect(!pavement.inPathMask(...p, 0xffff, 0.05) && !pavement.inParking(...p), "fence", `on paving at ${say(p)}`);
  for (const { p } of trace([...DOG_RUN, DOG_RUN[0]])) expect(!pavement.inPathMask(...p, 0xffff, 0.3) && !pavement.inParking(...p), "fence", `dog run on paving at ${say(p)}`);
  for (const [p, q] of A11_GOALS) for (const s of [p, q]) expect(!pavement.inPathMask(...s, 0xffff, 0.3), "goal", `on a path at ${say(s)}`);
  expect(A11_TREES.length > 60, "tree", "few trees");
  // Most marked bays fit, and about a third of them hold a car.
  const bays = clearBays(A11_ROWS, pavement, world.buildings);
  A11_ROWS.forEach((row, i) => { const drawn = bays.filter(b => b.row === i).length; expect(drawn >= row.bays * 0.55, "bays", `row ${i} keeps ${drawn} of ${row.bays}`); });

  // Each building stands once, solid and closed on top, and nothing passes the edge of the map.
  const built = scene.getObjectByName("westmount-bauer-landmarks"), down = new THREE.Raycaster();
  assert(built, "Missing A11 buildings");
  scene.updateMatrixWorld(true);
  for (const id of A11_BUILDINGS) expect(world.buildings.filter(b => b.id === id).length === 1, "building", `${id} does not appear once`);
  for (const [id, { ring, height }] of Object.entries(A11_ADDED)) {
    const outline = trimSouth(ring), [e, n] = [0, 1].map(k => outline.reduce((s, p) => s + p[k], 0) / outline.length);
    if (!pointInRing(e, n, outline)) continue;
    expect(collider.hit(e, n, 0.25, ground(e, n) + 0.4), "building", `${id} is not solid`);
    down.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
    const top = down.intersectObject(built, true)[0]?.point.y ?? -Infinity;
    expect(top > ground(e, n) + height * 0.45 && top < ground(e, n) + height + 3, "building", `${id} is ${(top - ground(e, n)).toFixed(1)} m high, not ${height}`);
  }
  // University and Westmount are divided here: no yellow line, and no kerb across a carriageway.
  const sides = world.paths.filter(p => p.kind === "arterial" && (p.width === A11_CARRIAGEWAY || p.width === WIDE_CARRIAGEWAY) && /^(University|Westmount)/.test(p.name ?? "")).flatMap(p => p.points.slice(1).map((b, i) => ({ a: p.points[i], b, half: p.width! / 2 })));
  const onSide = (x: number, y: number, inset: number) => sides.some(({ a, b, half }) => {
    const u = b[0] - a[0], v = b[1] - a[1], len = Math.hypot(u, v), t = ((x - a[0]) * u + (y - a[1]) * v) / len;
    return t > 1 && t < len - 1 && Math.abs((y - a[1]) * u - (x - a[0]) * v) < (half - inset) * len;
  });
  expect(sides.length > 20, "carriageway", `only ${sides.length} pieces of carriageway`);
  const paint = scene.getObjectByName("paths-markings"), kerbs = scene.getObjectByName("paths-curbs"), surfaces = scene.getObjectByName("paths-surfaces");
  assert(paint instanceof THREE.Mesh && kerbs instanceof THREE.Mesh && surfaces instanceof THREE.Mesh, "Missing the paving meshes");
  for (const [mesh, kind] of [[paint, "yellow line"], [kerbs, "kerb"]] as const) {
    const at = mesh.geometry.getAttribute("position"), tint = mesh.geometry.getAttribute("color"), found = new Set<string>();
    for (let i = 0; i < at.count; i += 3) {
      if (mesh === paint && tint.getX(i) < tint.getZ(i) * 3) continue;
      const x = (at.getX(i) + at.getX(i + 1) + at.getX(i + 2)) / 3, y = -(at.getZ(i) + at.getZ(i + 1) + at.getZ(i + 2)) / 3;
      if (y < -380 && y > north && x > 60 && onSide(x, y, 0.6)) found.add(`${Math.round(x)},${Math.round(y)}`);
    }
    for (const spot of [...found].slice(0, 6)) expect(false, "carriageway", `a ${kind} in the middle of it at ${spot}`);
  }
  // Side paths end at the edge of the gravel trails, which keep their colour from side to side.
  const gravel = new THREE.Color(0xb6aea0), trails = world.paths.filter(p => p.through);
  expect(trails.length >= 3, "trail", `only ${trails.length} through trails`);
  // Looked up by 4 m squares, as the paving of the whole map is one mesh
  const laid = surfaces.geometry.getAttribute("position"), tint = surfaces.geometry.getAttribute("color"), squares = new Map<string, Vec2[][]>(), square = (x: number, y: number) => `${Math.floor(x / 4)},${Math.floor(y / 4)}`;
  const spotsOf = trails.flatMap(trail => [...trace(trail.points, 1)].filter(({ end }) => end >= 2.5).flatMap(({ p: [e, n], u }) => [-1, 0, 1].map((side): Vec2 => [e - u[1] * side, n + u[0] * side])))
    .filter(p => !pavement.inPathMask(...p, MASK_ANY_ROAD, 0.3) && !pavement.inParking(...p));
  for (const p of spotsOf) squares.set(square(...p), []);
  for (let i = 0; i < laid.count; i += 3) {
    if (Math.abs(tint.getX(i) - gravel.r) + Math.abs(tint.getZ(i) - gravel.b) < 0.02) continue;
    const tri = [0, 1, 2].map((k): Vec2 => [laid.getX(i + k), -laid.getZ(i + k)]), xs = tri.map(p => Math.floor(p[0] / 4)), ys = tri.map(p => Math.floor(p[1] / 4));
    if (Math.max(...xs) - Math.min(...xs) > 50 || Math.max(...ys) - Math.min(...ys) > 50) continue;
    for (let x = Math.min(...xs); x <= Math.max(...xs); x++) for (let y = Math.min(...ys); y <= Math.max(...ys); y++) squares.get(`${x},${y}`)?.push(tri);
  }
  for (const p of spotsOf) expect(!squares.get(square(...p))!.some(tri => pointInRing(...p, tri)), "trail", `other paving across it at ${say(p)}`);
  // The ground, roads and buildings all reach the same south edge
  const edge = computeMapBounds(world, terrain).minN;
  expect(Math.abs(edge + 860.05) < 0.02, "edge", `the map ends at ${edge.toFixed(1)}`);
  let past = 0;
  built.traverse(o => { if (o instanceof THREE.Mesh && !(o instanceof THREE.InstancedMesh)) { const at = o.geometry.getAttribute("position"); for (let i = 0; i < at.count; i++) if (at.getZ(i) > 860.1) past++; } });
  expect(past === 0, "edge", `${past} corners lie past the south edge`);
  // Every window and door lies on its wall, and no stone stands on paving.
  for (const p of WALL_OVERRUNS) expect(false, "opening", `runs past the end of its wall at ${say(p)}`);
  for (const p of WP_ARMOUR_BOULDERS) expect(!pavement.inPathMask(...p, MASK_ALL_PATHS, 0.7) && !pavement.inParking(...p), "stone", `on paving at ${say(p)}`);
  return { faults, summary: `${spots} lot spots, ${mapped} route points, ${doors.length} doors, ${bays.length} bays, ${A11_LAMPS.length} lamps and ${A11_BUILDINGS.size} buildings` };
}

export function checkWestmountBauer(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const { faults, summary } = westmountFaults(scene, world, terrain, obstacles);
  assert(!faults.length, `${faults.length} A11 faults:\n${faults.slice(0, 40).map(f => f.join(": ")).join("\n")}`);
  console.log(`A11: ${summary} passed.`);
}
