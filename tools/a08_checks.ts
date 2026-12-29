import type * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { plotPoint } from "../client/src/a04Site";
import { site, toSite } from "../client/src/a05Site";
import { A08_BLOCKS, A08_BUILDINGS, A08_HOMES, A08_PLANS, faceLine, facePoint, faceStart, type Face, wingWalls } from "../client/src/a08Plans";
import { A08_DRIVES, A08_LOT_IDS, A08_LOTS, A08_ROWS, A08_STREETS, A08_WALKS, a08Flights, inA08, onMap } from "../client/src/a08Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { A08_TREES, LAMPS } from "../client/src/landmarks/a08Grounds";
import { PavementIndex } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";
import { assertAreaFaults, checkPlotBuildings, checkRowBays, checkSiteFlights, checkSiteLots, checkSiteTrees, checkSiteWalksAndDrives, say, trace } from "./area_check_helpers";

/** Every A08 fault as [kind, text]. */
export function bataviaFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): { faults: [string, string][]; summary: string } {
  const h = (x: number, z: number) => terrain.surfaceHeightAt(...site(x, z)), ground = (x: number, z: number) => terrain.heightAt(...site(x, z));
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };

  // Lots tilt gently and evenly, with no steps or hollows.
  const spots = checkSiteLots(A08_LOTS, ground, expect, { maxTilt: 0.12, maxBend: 0.09, maxSag: 0.12 });
  // Walks and drives stay level across, climb steadily and are open.
  const open = (x: number, z: number, u: Vec2, r: number, drive: boolean) => [0, 0.7, -0.7].some(side => { const q: Vec2 = [x - u[1] * side * r, z + u[0] * side * r]; return !collider.hit(...site(...q), drive ? 0.75 : 0.3, h(...q)); });
  checkSiteWalksAndDrives(A08_WALKS, A08_DRIVES, ground, h, collider, expect, { minWalkEnd: 2, maxLean: 0.1, maxClimb: 0.14, splitKinds: true });
  // No street folds back on itself, which would pinch its painted lines together.
  for (const { kind, name, points } of world.paths) if (kind === "road") for (let i = 1; i < points.length - 1; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]], u: Vec2 = [b[0] - a[0], b[1] - a[1]], v: Vec2 = [c[0] - b[0], c[1] - b[1]];
    expect(u[0] * v[0] + u[1] * v[1] > -0.8 * Math.hypot(...u) * Math.hypot(...v), "street", `${name ?? "road"} folds back at ${say(toSite(...b))}`);
  }
  // The same along every mapped sidewalk, footway, crossing, lane and street.
  let mapped = 0;
  const own = new Set(A08_DRIVES.concat(A08_WALKS).map(([, ...points]) => say(site(...points[1]))));
  for (const path of world.paths) {
    const drive = !["sidewalk", "footway", "crossing", "cycleway", "steps"].includes(path.kind);
    if (path.points.slice(1).some(p => own.has(say(p)))) continue;
    for (const { p, u, end } of trace(path.points)) {
      const [x, z] = toSite(...p);
      if (!inA08(...p) || !onMap(x, z, 2) || end < (drive ? 5 : 1)) continue;
      const v: Vec2 = [toSite(p[0] + u[0], p[1] + u[1])[0] - x, toSite(p[0] + u[0], p[1] + u[1])[1] - z], r = Math.min((path.width ?? 2) * 0.45, 3);
      mapped++;
      expect(open(x, z, v, r, drive), "mapped blocked", `${path.kind} at ${say([x, z])}`);
      if (path.kind === "crossing" || end < 2 || x < 832 || z < -434) continue;
      const lean = Math.abs(ground(x - v[1] * r, z + v[0] * r) - ground(x + v[1] * r, z - v[0] * r)) / (2 * r), bend = Math.abs(ground(x + v[0], z + v[1]) + ground(x - v[0], z - v[1]) - 2 * ground(x, z));
      expect(lean < 0.1, "mapped lean", `${path.name ?? path.kind} ${(100 * lean).toFixed(1)}% at ${say([x, z])}`);
      if (end > 4) expect(bend < 0.05, "mapped bend", `${path.name ?? path.kind} ${(100 * bend).toFixed(1)} cm at ${say([x, z])}`);
    }
  }
  // Streets are level from curb to curb, away from their junctions.
  for (const [name, { line, from, to }] of Object.entries(A08_STREETS)) for (let z = from + 18; z < to - 18; z += 4) {
    const i = Math.max(1, line.findIndex(p => p[1] > z)), [a, b] = [line[i - 1], line[i]], x = a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]), tilt = Math.abs(ground(x - 3.8, z) - ground(x + 3.8, z)) / 7.6;
    expect(tilt < 0.02, "street", `${name} leans ${(100 * tilt).toFixed(1)}% at ${z}`);
  }
  for (let x = 830; x < 1230; x += 4) {
    const z = x < 1115 ? -187.6 : -190.2 + 0.199 * (x - 1115.6), tilt = Math.abs(ground(x, z - 4) - ground(x, z + 3)) / 7;
    if (onMap(x, z, 8)) expect(tilt < 0.03, "street", `hickory leans ${(100 * tilt).toFixed(1)}% at ${x}`);
  }

  // Stairs climb in even steps with room for a person.
  checkSiteFlights(a08Flights, h, collider, expect, { startS: () => 3.5, blockBelow: 1.5, maxStep: 0.27, checkHeight: true, splitKinds: true });
  // Cars can drive into every garage without a step.
  for (const [id, home] of Object.entries(A08_HOMES)) for (const [side, openings] of Object.entries(home.faces)) for (const [kind, t, width, foot, head] of openings!) if (kind === "garage") {
    const p = facePoint(home, side as "N", t + width / 2, 1.2), low = h(...p) - home.plan.floor;
    expect(low > foot - 0.35 && low < head - 1.7, "garage", `${id} apron at ${low.toFixed(2)}, door from ${foot} to ${head} at ${say(p)}`);
  }
  // The ground meets each wall between the foot of its foundation and the floor.
  for (const id of A08_BUILDINGS) {
    const { plot, floor, volumes } = A08_PLANS[id];
    for (const [l, t, r, b, low] of volumes) if (low < 0) for (const [u0, v0, u1, v1, du, dv] of [[l, t, r, t, 0, -1], [l, b, r, b, 0, 1], [l, t, l, b, -1, 0], [r, t, r, b, 1, 0]]) for (const k of [0.1, 0.35, 0.65, 0.9]) {
      const u = u0 + (u1 - u0) * k + du * 0.8, v = v0 + (v1 - v0) * k + dv * 0.8;
      if (volumes.some(q => u > q[0] && u < q[2] && v > q[1] && v < q[3])) continue;
      const p = plotPoint(plot, u, v), gap = ground(...p) - floor;
      if (onMap(...p, 1)) expect(gap > low && gap < (id in A08_BLOCKS ? 3.6 : 0.95), "wall foot", `${id} ground ${gap.toFixed(2)} m from its floor at ${say(p)}`);
    }
  }
  // Trees keep to the lawns.
  const pavement = new PavementIndex(world.paths, world.parking ?? []);
  checkSiteTrees(A08_TREES, world, A08_LOT_IDS, A08_BUILDINGS, expect, { inBounds: (x, z) => onMap(x, z, 1), pavement, pathText: "on a path", splitKinds: true });
  // Every planned street lamp is standing.
  for (const [x, z] of LAMPS) expect(obstacles.some(({ footprint, maxY }) => maxY > terrain.heightAt(...site(x, z)) + 5 && footprint.length === 6 && Math.hypot(footprint[0][0] - site(x, z)[0], footprint[0][1] - site(x, z)[1]) < 0.3), "lamp", `missing at ${say([x, z])}`);
  // Windows and doors stay below the roof of the wing they belong to.
  let openings = 0;
  for (const [id, home] of Object.entries(A08_HOMES)) for (const face of ["N", "E", "S", "W"] as Face[]) for (const [kind, t, width, foot, head] of home.faces[face] ?? []) {
    openings++;
    const axis = face === "E" || face === "W" ? 1 : 0, edge = { E: 2, W: 0, S: 3, N: 1 }[face], sign = face === "E" || face === "N" ? -1 : 1, at = faceStart(home, face) + sign * (t + width / 2), line = faceLine(home, face, t + width / 2, foot);
    const tops = home.wings.filter(w => { const wall = wingWalls(w); return Math.abs(wall[edge] - line) < 0.02 && at > wall[axis] && at < wall[axis + 2]; }).map(w => w.hip || w.flat ? w.eave : w.ridge);
    expect(tops.some(top => head < top + 0.01), "opening", `${id} has a ${kind} on its ${face} side up to ${head.toFixed(2)} m, over a wall of ${Math.max(0, ...tops).toFixed(2)} m`);
  }
  // Most of the marked bays fit on their lots.
  const bays = clearBays(A08_ROWS, pavement, world.buildings), planned = A08_ROWS.reduce((a, r) => a + r.bays, 0);
  checkRowBays(A08_ROWS, bays, 0.55, expect, { label: (row, i) => `row ${i} at ${say(row.first)}` });

  // Each building stands once and solid, at its planned height.
  checkPlotBuildings(scene, world, A08_BUILDINGS, A08_PLANS, "batavia-albert-landmarks", collider, expect, { area: "A08", tolLow: 1.2 });
  return { faults, summary: `${spots} lot spots, ${mapped} mapped route spots, ${A08_WALKS.length} walks, ${A08_DRIVES.length} drives, ${a08Flights.length} flights, ${bays.length}/${planned} bays, ${A08_TREES.length} trees, ${LAMPS.length} lamps, ${openings} openings and ${A08_BUILDINGS.size} buildings` };
}

/** Lots, walks, stairs and buildings from Lester to the Northdale campus. */
export function checkBataviaAlbert(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  assertAreaFaults("A08", bataviaFaults(scene, world, terrain, obstacles), { limit: 40, indent: "  ", label: "failures" });
}
