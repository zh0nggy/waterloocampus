import assert from "node:assert/strict";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { A07_BUILDINGS, A07_PLANS } from "../client/src/a07Plans";
import { A07_DRIVES, A07_LOT_IDS, A07_LOTS, A07_ROWS, A07_STREETS, A07_WALKS, a07Flights, edgeX, UNIVERSITY_EAST_WIDTH, UNIVERSITY_SIDES } from "../client/src/a07Site";
import { plotPoint } from "../client/src/a04Site";
import { site, toSite } from "../client/src/a05Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { A07_TREES } from "../client/src/landmarks/a07Grounds";
import { PavementIndex, pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";

const say = (p: Vec2) => p.map(v => v.toFixed(1)).join(",");
/** Points every half metre along a line, with its direction and distance to the nearer end. */
function* trace(points: Vec2[]): Generator<{ p: Vec2; u: Vec2; end: number }> {
  const spans = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1])), total = spans.reduce((a, l) => a + l, 0);
  let past = 0;
  for (let i = 0; i < spans.length; past += spans[i++]) {
    const [a, b] = [points[i], points[i + 1]], u: Vec2 = [(b[0] - a[0]) / spans[i], (b[1] - a[1]) / spans[i]];
    for (let s = 0; s < spans[i]; s += 0.5) yield { p: [a[0] + u[0] * s, a[1] + u[1] * s], u, end: Math.min(past + s, total - past - s) };
  }
}

/** Lots, walks, stairs and buildings from Lester to Hemlock, in site metres. */
export function checkLesterAlbert(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const h = (x: number, z: number) => terrain.surfaceHeightAt(...site(x, z)), ground = (x: number, z: number) => terrain.heightAt(...site(x, z));
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  const failures: string[] = [], expect = (ok: boolean, text: string) => { if (!ok) failures.push(text); };

  // Lots tilt gently and evenly, with no steps or hollows.
  let spots = 0;
  for (const [id, ring] of Object.entries(A07_LOTS)) {
    const pts = ring.map(p => toSite(...p)), [xs, zs] = [0, 1].map(k => pts.map(p => p[k]));
    for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 2) for (let z = Math.min(...zs) + 1; z < Math.max(...zs); z += 2) {
      if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([u, v]) => pointInRing(x + u, z + v, pts))) continue;
      const tilt = Math.hypot(ground(x + 1, z) - ground(x - 1, z), ground(x, z + 1) - ground(x, z - 1)) / 2;
      const bend = Math.max(Math.abs(ground(x + 1, z) + ground(x - 1, z) - 2 * ground(x, z)), Math.abs(ground(x, z + 1) + ground(x, z - 1) - 2 * ground(x, z)));
      expect(tilt < 0.133 && bend < 0.09, `Lot ${id} tilts ${(100 * tilt).toFixed(1)}% and bends ${(100 * bend).toFixed(1)} cm at ${say([x, z])}`);
      spots++;
    }
  }
  // Walks and drives stay level across, climb steadily and are open.
  for (const [lines, name] of [[A07_WALKS, "walk"], [A07_DRIVES, "drive"]] as const) for (const [width, ...points] of lines) for (const { p: [x, z], u, end } of trace(points)) {
    if (end < (name === "drive" ? 5 : 2)) continue;
    const r = Math.min(width * 0.45, 3), lean = Math.abs(ground(x - u[1] * r, z + u[0] * r) - ground(x + u[1] * r, z - u[0] * r)) / (2 * r), climb = Math.abs(ground(x + u[0], z + u[1]) - ground(x - u[0], z - u[1])) / 2;
    expect(lean < 0.1, `A07 ${name} leans ${(100 * lean).toFixed(1)}% at ${say([x, z])}`);
    expect(climb < 0.14, `A07 ${name} climbs ${(100 * climb).toFixed(1)}% at ${say([x, z])}`);
    // Benches and planters may stand on a walk that leaves room to pass.
    const open = [0, 0.7, -0.7].some(side => { const q: Vec2 = [x - u[1] * side * r, z + u[0] * side * r]; return !collider.hit(...site(...q), name === "drive" ? 0.75 : 0.3, h(...q)); });
    expect(open, `A07 ${name} blocked at ${say([x, z])}`);
  }
  // Nothing stands across the mapped sidewalks, footways, crossings and drives either.
  let mapped = 0;
  for (const path of world.paths) {
    const drive = path.kind === "service";
    if (!drive && !["sidewalk", "footway", "crossing", "cycleway"].includes(path.kind)) continue;
    for (const { p, u, end } of trace(path.points)) {
      const [x, z] = toSite(...p);
      if (end < (drive ? 5 : 1) || x < 806 || x > edgeX(z) - 1 || z < -196 || z > 446) continue;
      const r = Math.min((path.width ?? 2) * 0.45, 3);
      mapped++;
      const open = [0, 0.7, -0.7].some(side => { const q: Vec2 = [p[0] - u[1] * side * r, p[1] + u[0] * side * r]; return !collider.hit(...q, drive ? 0.75 : 0.3, terrain.surfaceHeightAt(...q)); });
      expect(open, `Mapped ${path.kind} blocked at ${say([x, z])}`);
      if (path.kind === "crossing" || end < 2 || x < 832 || z < -160 || z > 430) continue;
      const half = r * (drive ? 0.9 : 1), lean = Math.abs(terrain.heightAt(p[0] - u[1] * half, p[1] + u[0] * half) - terrain.heightAt(p[0] + u[1] * half, p[1] - u[0] * half)) / (2 * half);
      expect(lean < 0.11, `Mapped ${path.kind} leans ${(100 * lean).toFixed(1)}% at ${say([x, z])}`);
    }
  }
  // Streets are level from curb to curb, away from their junctions.
  for (const [name, { line, from, to }] of Object.entries(A07_STREETS)) for (let z = from + 16; z < Math.min(to - 16, 110); z += 4) {
    const i = Math.max(1, line.findIndex(p => p[1] > z)), [a, b] = [line[i - 1], line[i]], x = a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]), tilt = Math.abs(ground(x - 4, z) - ground(x + 4, z)) / 8;
    expect(tilt < 0.02, `${name} leans ${(100 * tilt).toFixed(1)}% at ${z}`);
  }
  // University is one roadway from Lester to Albert, level across, with its bike lanes on the asphalt.
  const paved = scene.getObjectByName("paths-surfaces") as THREE.Mesh | undefined, asphalt = new THREE.Color(0x4b4f56), shade = new THREE.Color();
  assert(paved, "The paving is missing");
  for (let x = 840; x < 1010; x += 5) {
    const inside = ([lane, to]: ["north" | "south", number]): number => {
      const line = [...UNIVERSITY_SIDES[lane]].sort((p, q) => p[0] - q[0]), i = Math.max(1, line.findIndex(p => p[0] > x)), [a, b] = [line[i - 1], line[i]];
      return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]) + to;
    };
    const [north, south] = [inside(["north", 0]), inside(["south", 0])], tilt = Math.abs(ground(x, north) - ground(x, south)) / (south - north);
    expect(tilt < 0.02, `University leans ${(100 * tilt).toFixed(1)}% at ${x}`);
    for (const z of [north, north + 3, south - 3, south]) {
      const [e, n] = site(x, z), hit = new THREE.Raycaster(new THREE.Vector3(e, 100, -n), new THREE.Vector3(0, -1, 0)).intersectObject(paved, false)[0];
      if (hit?.face) shade.fromBufferAttribute(paved.geometry.getAttribute("color") as THREE.BufferAttribute, hit.face.a);
      expect(!!hit && Math.abs(shade.r - asphalt.r) + Math.abs(shade.g - asphalt.g) + Math.abs(shade.b - asphalt.b) < 0.03, `University is not one roadway at ${say([x, z])}`);
    }
  }
  // University carries on past Albert to the edge of the map.
  assert(world.paths.some(p => p.width === UNIVERSITY_EAST_WIDTH), "University stops at Albert");
  for (let x = 1056; x < 1084; x += 2) {
    const tilt = Math.abs(ground(x, 166) - ground(x, 183)) / 17;
    expect(tilt < 0.02, `University leans ${(100 * tilt).toFixed(1)}% at ${x}`);
  }

  // Stairs climb in even steps with room for a person.
  for (const f of a07Flights) {
    const length = Math.hypot(f.dx, f.dz), u: Vec2 = [f.dx / length, f.dz / length];
    let last: number | undefined;
    for (let s = f.run ? f.run + 1 : 3.5; s >= -Math.min(0.3, f.landing - 0.5); s -= 0.05) {
      const p: Vec2 = [f.x + u[0] * s, f.z + u[1] * s], y = h(...p);
      if (s < 1.5) expect(!collider.hit(...site(...p), 0.3, y), `A07 stair blocked at ${say(p)}`);
      if (last !== undefined) expect(Math.abs(y - last) < 0.27, `A07 stair rises ${(y - last).toFixed(2)} m at ${say(p)}`);
      last = y;
    }
    expect(Math.abs(last! - f.top) < 0.03, `A07 landing is ${last!.toFixed(2)} m at ${say([f.x, f.z])}, not ${f.top}`);
  }
  // Covered floors and door aprons are paved.
  const surfaces = scene.getObjectByName("paths-surfaces") as THREE.Mesh, down = new THREE.Raycaster();
  for (const p of [[818, -150], [818, -110], [851, -150], [850, 50], [840, 44], [820.5, 18], [846, 130], [883.5, -136], [906, 116], [965, 50], [958, 120.2], [1002, 124.4], [1050, 113.7], [1077, -60], [1078.5, 30], [1066, 100], [1067, 10], [974, 220], [877, 250], [891, 250], [905, 220], [897, 198], [862, 211], [880, 289], [1006, 278.6],
    [1053, 156.8], [1060, 174.4], [1080, 167], [1080, 182], [1060, 159.4], [1060, 187.2], [1034, 215], [940, 436],
    ...[[4, 0], [12, 6]].map(([u, v]) => plotPoint(A07_PLANS.w556537849.plot, u, v)), plotPoint(A07_PLANS.w219962473.plot, 0, -4), plotPoint(A07_PLANS.w741764663.plot, 0, -9)] as Vec2[]) {
    const [e, n] = site(...p);
    down.set(new THREE.Vector3(e, h(...p) + 1.5, -n), new THREE.Vector3(0, -1, 0));
    expect(down.intersectObject(surfaces).length > 0, `No paving at ${say(p)}`);
  }
  // Trees keep to the lawns.
  const lots = (world.parking ?? []).filter(l => A07_LOT_IDS.has(l.id));
  const pavement = new PavementIndex(world.paths, world.parking ?? []);
  for (const [x, z] of A07_TREES) {
    const p = site(x, z);
    expect(!pavement.inPathMask(...p, 0xffff, 0), `Tree on a road or walk at ${say([x, z])}`);
    expect(x < edgeX(z), `Tree past the edge of the map at ${say([x, z])}`);
    expect(!lots.some(l => pointInRing(...p, l.footprint) && !l.holes?.some(ring => pointInRing(...p, ring))), `Tree in a lot at ${say([x, z])}`);
    expect(!world.buildings.some(b => A07_BUILDINGS.has(b.id) && pointInRing(...p, b.footprint) && !b.minHeight), `Tree in a building at ${say([x, z])}`);
  }
  // Most of the marked bays fit on their lots.
  const bays = clearBays(A07_ROWS, pavement, world.buildings), planned = A07_ROWS.reduce((a, r) => a + r.bays, 0);
  A07_ROWS.forEach((row, i) => { const drawn = bays.filter(b => b.row === i).length; expect(drawn >= row.bays * 0.55, `Row ${i} at ${say(row.first)} keeps ${drawn} of ${row.bays} bays`); });

  // Curbs are strips 21 cm wide. A fat triangle means that an outline closed up and covered the lawn inside it.
  const curbs = scene.getObjectByName("paths-curbs") as THREE.Mesh | undefined, tone = new THREE.Color(0xcecabf);
  assert(curbs, "Missing curbs");
  const spot = curbs.geometry.getAttribute("position"), tint = curbs.geometry.getAttribute("color"), index = curbs.geometry.index, wide = new Set<string>();
  for (let i = 0, count = index?.count ?? spot.count; i < count; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k);
    if (Math.abs(tint.getX(a) - tone.r) + Math.abs(tint.getY(a) - tone.g) + Math.abs(tint.getZ(a) - tone.b) > 0.009) continue;
    const [ax, az, bx, bz, cx, cz] = [a, b, c].flatMap(k => [spot.getX(k), spot.getZ(k)]);
    const double = Math.abs((bx - ax) * (cz - az) - (cx - ax) * (bz - az));
    if (double > 0.2 * (Math.hypot(bx - ax, bz - az) + Math.hypot(cx - bx, cz - bz) + Math.hypot(ax - cx, az - cz))) wide.add(say(toSite(ax, -az)));
  }
  expect(!wide.size, `${wide.size} curb triangles cover the ground beside them, such as at ${[...wide].slice(0, 5).join(" and ")}`);

  // Each building stands once and solid, at its planned height.
  const built = scene.getObjectByName("lester-albert-landmarks");
  assert(built, "Missing A07 buildings");
  for (const id of A07_BUILDINGS) {
    const matches = world.buildings.filter(b => b.id === id), { plot, floor, volumes } = A07_PLANS[id];
    assert.equal(matches.length, 1, `A07 building ${id} appears ${matches.length} times`);
    for (const [l, t, r, s, low] of volumes) {
      if (r - l < 3 || s - t < 3) continue;
      const u = l + (r - l) * 0.31, v = t + (s - t) * 0.37, [x, z] = plotPoint(plot, u, v), [e, n] = site(x, z);
      const high = Math.max(...volumes.filter(q => u >= q[0] && u <= q[2] && v >= q[1] && v <= q[3]).map(q => q[5]));
      if (low < 1) expect(collider.hit(e, n, 0.25, floor + 0.2), `A07 building ${id} is not solid at ${say([x, z])}`);
      down.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
      const top = (down.intersectObject(built, true)[0]?.point.y ?? NaN) - floor;
      expect(top > high - 1.2 && top < high + 4.8, `A07 building ${id} tops out at ${top.toFixed(1)} m at ${say([x, z])}, planned ${high}`);
    }
  }
  assert(!failures.length, `${failures.length} A07 failures:\n  ${failures.slice(0, 40).join("\n  ")}`);
  console.log(`A07: ${spots} lot spots, ${mapped} mapped walk and drive spots, ${A07_WALKS.length} walks, ${A07_DRIVES.length} drives, ${a07Flights.length} flights, ${bays.length}/${planned} bays, ${A07_TREES.length} trees and ${A07_BUILDINGS.size} buildings passed.`);
}
