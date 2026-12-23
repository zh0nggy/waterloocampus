import assert from "node:assert/strict";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../client/src/a05Site";
import { A06_HOMES, OPEN_FLOORS } from "../client/src/a06Homes";
import { A06_BAY_ROWS, A06_DRIVES, A06_LOTS, A06_JOINED_LOTS, A06_WALKS, a06Flights, GARDEN, GARDEN_RING, STATION_LOT, STATION_PAVING, PUMP_SLAB } from "../client/src/a06Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";

const say = (p: Vec2) => p.map(v => v.toFixed(1)).join(",");
/** Points every half metre along a line, with its direction and distance to the nearer end. */
function* trace(points: Vec2[], step = 0.5): Generator<{ p: Vec2; u: Vec2; end: number }> {
  const spans = points.slice(1).map((b, i) => Math.hypot(b[0] - points[i][0], b[1] - points[i][1])), total = spans.reduce((a, l) => a + l, 0);
  let past = 0;
  for (let i = 0; i < spans.length; past += spans[i++]) {
    const [a, b] = [points[i], points[i + 1]], u: Vec2 = [(b[0] - a[0]) / spans[i], (b[1] - a[1]) / spans[i]];
    for (let s = 0; s < spans[i]; s += step) yield { p: [a[0] + u[0] * s, a[1] + u[1] * s], u, end: Math.min(past + s, total - past - s) };
  }
}

/** Drives, walks, stairs and custom buildings between Phillip, Columbia and Lester. */
export function checkWcri(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const h = (x: number, z: number) => terrain.surfaceHeightAt(...site(x, z));
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);

  // Every drive stays level across and free of dips.
  let samples = 0;
  for (const [width, ...points] of A06_DRIVES) for (const { p: [x, z], u, end } of trace(points)) {
    if (end < 6) continue;
    const r = width * 0.45, lean = Math.abs(h(x - u[1] * r, z + u[0] * r) - h(x + u[1] * r, z - u[0] * r)) / (2 * r);
    const [back, here, on] = [-2, 0, 2].map(d => h(x + u[0] * d, z + u[1] * d));
    assert(lean < 0.06, `A06 drive leans ${(100 * lean).toFixed(1)}% at ${say([x, z])}`);
    assert(Math.abs(here - (back + on) / 2) < 0.08, `A06 drive dips at ${say([x, z])}`);
    assert(Math.abs(on - back) / 4 < 0.12, `A06 drive climbs ${(25 * Math.abs(on - back)).toFixed(1)}% at ${say([x, z])}`);
    assert(!collider.hit(...site(x, z), 1, here), `A06 drive blocked at ${say([x, z])}`);
    samples++;
  }
  // Walks are open up to their doors.
  for (const [, ...points] of A06_WALKS) for (const { p, end } of trace(points)) {
    if (end > 1.2) assert(!collider.hit(...site(...p), 0.3, h(...p)), `A06 walk blocked at ${say(p)}`);
  }
  // Each flight climbs in even steps with room for a person.
  for (const f of a06Flights) {
    const length = Math.hypot(f.dx, f.dz), u: Vec2 = [f.dx / length, f.dz / length];
    let last: number | undefined;
    for (let s = 5; s >= -Math.min(0.3, f.landing - 0.5); s -= 0.05) {
      const p: Vec2 = [f.x + u[0] * s, f.z + u[1] * s], y = h(...p);
      if (s < 4) assert(!collider.hit(...site(...p), 0.3, y), `A06 stair blocked at ${say(p)}`);
      if (last !== undefined) assert(Math.abs(y - last) < 0.25, `A06 stair rises ${(y - last).toFixed(2)} m at ${say(p)}`);
      last = y;
    }
    assert(Math.abs(last! - f.top) < 0.03, `A06 landing is ${last!.toFixed(2)} m at ${say([f.x, f.z])}`);
  }
  // The Fenwick garden is one level court.
  for (let x = 662; x < 713; x += 2) for (let z = -222; z < -173; z += 2) {
    if (pointInRing(x, z, GARDEN_RING)) assert(Math.abs(h(x, z) - GARDEN) < 0.03, `Garden is ${h(x, z).toFixed(2)} m at ${say([x, z])}`);
  }
  // Marked stalls lie on their lots with nothing built over them.
  const lots = Object.values(A06_LOTS).map(ring => ring.map(p => toSite(...p)));
  let stalls = 0;
  for (const row of A06_BAY_ROWS) for (let i = 0; i < row.bays; i++) {
    const p: Vec2 = [row.x + row.step[0] * (i + 0.5) + row.depth[0] / 2, row.z + row.step[1] * (i + 0.5) + row.depth[1] / 2];
    assert(lots.some(ring => pointInRing(...p, ring)), `A06 stall off its lot at ${say(p)}`);
    assert(!collider.hit(...site(...p), 0.8, h(...p)), `A06 stall blocked at ${say(p)}`);
    stalls++;
  }
  // The station yard is one even plane with a single surface. Drives and lots elsewhere share theirs.
  const surfaces = scene.getObjectByName("paths-surfaces") as THREE.Mesh, down = new THREE.Raycaster(), others: THREE.Object3D[] = [];
  scene.traverse(o => { if (o.name.endsWith("-asphalt") || o.name === "campus-parking-lots") others.push(o); });
  const tint = (p: Vec2): number => {
    down.set(new THREE.Vector3(p[0], 60, -p[1]), new THREE.Vector3(0, -1, 0));
    const hit = down.intersectObject(surfaces)[0], color = surfaces.geometry.getAttribute("color");
    assert(hit, `No paving at ${say(toSite(...p))}`);
    assert(!down.intersectObjects(others).length, `Two surfaces overlap at ${say(toSite(...p))}`);
    return new THREE.Color().fromBufferAttribute(color as THREE.BufferAttribute, hit.face!.a).getHex();
  };
  let spots = 0;
  for (const lot of world.parking ?? []) {
    if (!A06_JOINED_LOTS.has(lot.id)) continue;
    const ring = (A06_LOTS[lot.id] ?? lot.footprint).map(p => toSite(...p)), station = lot.id === STATION_LOT;
    const [xs, zs] = [0, 1].map(k => ring.map(p => p[k]));
    for (let x = Math.min(...xs) + 1.3; x < Math.max(...xs); x += 4) for (let z = Math.min(...zs) + 1.3; z < Math.max(...zs); z += 4) {
      // Stay clear of the edges, where kerbs and walks meet the lot.
      if (![[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].every(([u, v]) => pointInRing(x + u, z + v, ring))) continue;
      const seen = tint(site(x, z));
      if (station) {
        assert(seen === STATION_PAVING || seen === PUMP_SLAB, `Station yard has another surface at ${say([x, z])}`);
        const bend = Math.max(Math.abs(h(x + 1, z) + h(x - 1, z) - 2 * h(x, z)), Math.abs(h(x, z + 1) + h(x, z - 1) - 2 * h(x, z)));
        const tilt = Math.hypot(h(x + 1, z) - h(x - 1, z), h(x, z + 1) - h(x, z - 1)) / 2;
        assert(bend < 0.01 && tilt < 0.02, `Station yard tilts ${(100 * tilt).toFixed(1)}% and bends ${(100 * bend).toFixed(1)} cm at ${say([x, z])}`);
      }
      spots++;
    }
  }
  // Each home stands once, solid, at its own roofline.
  const ray = new THREE.Raycaster();
  const built = ["phillip-corridor", "lester-columbia"].map(name => scene.getObjectByName(`${name}-landmarks`)).filter(o => o !== undefined);
  for (const [id, home] of Object.entries(A06_HOMES)) {
    const matches = world.buildings.filter(b => b.id === id);
    assert.equal(matches.length, 1, `A06 building ${id} appears ${matches.length} times`);
    if (OPEN_FLOORS[id]) continue;
    const ring = matches[0].footprint;
    let e = 0, n = 0;
    for (const [a, b] of ring) { e += a / ring.length; n += b / ring.length; }
    if (!pointInRing(e, n, ring)) continue;
    assert(collider.hit(e, n, 0.25, terrain.surfaceHeightAt(e, n)), `A06 building ${id} is not solid`);
    ray.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
    const top = ray.intersectObjects(built, true)[0]?.point.y - home.floor;
    assert(top > home.roof[0] * 0.8 && top < home.roof[1] + 4.5, `A06 building ${id} tops out at ${top.toFixed(1)} m`);
  }
  console.log(`A06: ${samples} drive points, ${A06_WALKS.length} walks, ${a06Flights.length} flights, ${stalls} stalls, the garden, ${spots} joined paving spots and ${Object.keys(A06_HOMES).length} buildings passed.`);
}
