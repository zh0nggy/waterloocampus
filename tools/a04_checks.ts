import assert from "node:assert/strict";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { A04_BUILDINGS, A04_DRIVES, A04_LOT_IDS, A04_LOTS, A04_ROWS, A04_WALKS, a04Flights, CURB_SPURS, LAKES, PHILLIP_WIDE, phillipNorth, PLANS, plotPoint } from "../client/src/a04Site";
import { site, toSite } from "../client/src/a05Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { A04_TREES } from "../client/src/landmarks/a04Grounds";
import { MASK_ANY_ROAD, MASK_MAIN_ROAD, PavementIndex, pointInRing } from "../client/src/pavement";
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

/** Lots, walks, stairs and buildings on the north side of Columbia, in site metres. */
export function checkColumbiaNorth(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const h = (x: number, z: number) => terrain.surfaceHeightAt(...site(x, z)), ground = (x: number, z: number) => terrain.heightAt(...site(x, z));
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  const failures: string[] = [], expect = (ok: boolean, text: string) => { if (!ok) failures.push(text); };

  // Lots tilt gently and evenly, with no steps or hollows.
  let spots = 0;
  for (const [id, ring] of Object.entries(A04_LOTS)) {
    const pts = ring.map(p => toSite(...p)), [xs, zs] = [0, 1].map(k => pts.map(p => p[k]));
    for (let x = Math.min(...xs) + 1; x < Math.max(...xs); x += 2) for (let z = Math.min(...zs) + 1; z < Math.max(...zs); z += 2) {
      if (![[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].every(([u, v]) => pointInRing(x + u, z + v, pts))) continue;
      const tilt = Math.hypot(ground(x + 1, z) - ground(x - 1, z), ground(x, z + 1) - ground(x, z - 1)) / 2;
      const bend = Math.max(Math.abs(ground(x + 1, z) + ground(x - 1, z) - 2 * ground(x, z)), Math.abs(ground(x, z + 1) + ground(x, z - 1) - 2 * ground(x, z)));
      expect(tilt < 0.085 && bend < 0.09, `Lot ${id} tilts ${(100 * tilt).toFixed(1)}% and bends ${(100 * bend).toFixed(1)} cm at ${say([x, z])}`);
      spots++;
    }
  }
  // Walks and drives stay level across, climb steadily and are open.
  for (const [lines, name] of [[A04_WALKS, "walk"], [A04_DRIVES, "drive"]] as const) for (const [width, ...points] of lines) for (const { p: [x, z], u, end } of trace(points)) {
    if (end < (name === "drive" ? 5 : 1.2)) continue;
    const r = Math.min(width * 0.45, 3), lean = Math.abs(ground(x - u[1] * r, z + u[0] * r) - ground(x + u[1] * r, z - u[0] * r)) / (2 * r), climb = Math.abs(ground(x + u[0], z + u[1]) - ground(x - u[0], z - u[1])) / 2;
    expect(lean < 0.075, `A04 ${name} leans ${(100 * lean).toFixed(1)}% at ${say([x, z])}`);
    expect(climb < 0.125, `A04 ${name} climbs ${(100 * climb).toFixed(1)}% at ${say([x, z])}`);
    // Benches and planters may stand on a walk that leaves room to pass.
    const open = [0, 0.7, -0.7].some(side => { const q: Vec2 = [x - u[1] * side * r, z + u[0] * side * r]; return !collider.hit(...site(...q), name === "drive" ? 0.75 : 0.3, h(...q)); });
    expect(open, `A04 ${name} blocked at ${say([x, z])}`);
  }
  // Phillip is level from curb to curb above Columbia.
  assert(world.paths.some(p => p.width === PHILLIP_WIDE), "Phillip lost its turn lane north of Columbia");
  for (let z = -560; z < -470; z += 5) for (const x of [585.5, 591.7, 598.5]) if (z > -530 || x === 591.7)
    expect(Math.abs(ground(x, z) + terrain.parkingLift - phillipNorth(z)) < 0.06, `Phillip is ${(ground(x, z) + terrain.parkingLift).toFixed(2)} m at ${say([x, z])}, not ${phillipNorth(z).toFixed(2)}`);

  // Columbia runs on to Albert at the corner of the map.
  for (let x = 800; x < 998; x += 2) {
    const [north, south] = [-449.4, -438.4].map(z => ground(x, z - Math.max(0, x - 963) * 0.02)), tilt = Math.abs(north - south) / 11;
    expect(tilt < 0.06, `Columbia leans ${(100 * tilt).toFixed(1)}% at ${x}`);
  }

  // Stairs climb in even steps with room for a person.
  for (const f of a04Flights) {
    const length = Math.hypot(f.dx, f.dz), u: Vec2 = [f.dx / length, f.dz / length];
    let last: number | undefined;
    for (let s = f.run ? f.run + 1 : 3.5; s >= -Math.min(0.3, f.landing - 0.5); s -= 0.05) {
      const p: Vec2 = [f.x + u[0] * s, f.z + u[1] * s], y = h(...p);
      if (s < 1.5) expect(!collider.hit(...site(...p), 0.3, y), `A04 stair blocked at ${say(p)}`);
      if (last !== undefined) expect(Math.abs(y - last) < 0.27, `A04 stair rises ${(y - last).toFixed(2)} m at ${say(p)}`);
      last = y;
    }
    expect(Math.abs(last! - f.top) < 0.03, `A04 landing is ${last!.toFixed(2)} m at ${say([f.x, f.z])}, not ${f.top}`);
  }
  // Covered floors and door aprons are paved.
  const surfaces = scene.getObjectByName("paths-surfaces") as THREE.Mesh, down = new THREE.Raycaster();
  for (const p of [[827, -466], [827, -480], [695, -469], [701, -469], [708, -469], [806, -490], [803, -497], [866, -512], [944, -461], [585.6, -532], [598.6, -532], [975, -443.5], [1000, -444], [1010, -441], [1013, -430], [980, -434], [1000, -433], ...[[13.7, 3], [25.9, 3], [-0.8, -13.1], [2, -40.6], [2, -64.8], [36, -66]].map(([u, v]) => plotPoint(PLANS.w43325860.plot, u, v)),
    ...[[-5, -175], [-1, -201], [-20, -202.2], [100, -160]].map(([u, v]) => plotPoint(LAKES, u, v)),
    [605, -617.4], [625, -633], [650, -575], [625, -590], [708, -590], [735, -563],
    ...[[49, -26], [45.2, -10], [30, 1.2]].map(([u, v]) => plotPoint(PLANS.w133938873.plot, u, v))] as Vec2[]) {
    const [e, n] = site(...p);
    down.set(new THREE.Vector3(e, h(...p) + 1.5, -n), new THREE.Vector3(0, -1, 0));
    expect(down.intersectObject(surfaces).length > 0, `No paving at ${say(p)}`);
  }
  // Marked crossings show asphalt between their bars, and paint across the whole lane.
  /** Triangles of a paving batch along Columbia, filed by square metre. Returns the green of the highest one over a point. */
  const nearby = (name: string): ((e: number, n: number) => number | undefined) => {
    const g = (scene.getObjectByName(name) as THREE.Mesh).geometry, pos = g.getAttribute("position"), col = g.getAttribute("color"), index = g.index;
    const cells = new Map<string, number[][]>();
    for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
      const v = [0, 1, 2].map(k => index ? index.getX(i + k) : i + k), [x, z] = toSite(pos.getX(v[0]), -pos.getZ(v[0]));
      if (x < 330 || x > 1015 || z < -530 || z > -425) continue;
      const es = v.map(k => pos.getX(k)), ns = v.map(k => -pos.getZ(k)), t = [es[0], ns[0], pos.getY(v[0]), es[1], ns[1], pos.getY(v[1]), es[2], ns[2], pos.getY(v[2]), col.getY(v[0])];
      for (let c = Math.floor(Math.min(...es)); c <= Math.max(...es); c++) for (let r = Math.floor(Math.min(...ns)); r <= Math.max(...ns); r++) {
        const key = `${c},${r}`, cell = cells.get(key);
        if (cell) cell.push(t); else cells.set(key, [t]);
      }
    }
    return (e, n) => {
      let top = -Infinity, green: number | undefined;
      for (const [ax, ay, ah, bx, by, bh, cx, cy, ch, tone] of cells.get(`${Math.floor(e)},${Math.floor(n)}`) ?? []) {
        const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (Math.abs(area) < 1e-9) continue;
        const v = ((e - ax) * (cy - ay) - (cx - ax) * (n - ay)) / area, w = ((bx - ax) * (n - ay) - (e - ax) * (by - ay)) / area;
        if (v < -1e-4 || w < -1e-4 || v + w > 1.0001) continue;
        const h = ah + v * (bh - ah) + w * (ch - ah);
        if (h > top) [top, green] = [h, tone];
      }
      return green;
    };
  };
  const paint = nearby("paths-markings"), paved = nearby("paths-surfaces");
  const paving = (e: number, n: number) => { const green = paved(e, n); return green === undefined ? undefined : green < 0.35 ? "asphalt" : "concrete"; };
  const roads = new PavementIndex(world.paths, world.parking ?? []);
  let crossings = 0;
  for (const { kind, points } of world.paths) {
    if (kind !== "crossing" || !points.map(p => toSite(...p)).every(([x, z]) => x > 336 && x < 1010 && z < -430)) continue;
    crossings++;
    let bars = 0, lane = 0;
    for (const { p, u } of trace(points)) {
      if (![-0.8, 0, 0.8].every(s => { const q: Vec2 = [p[0] - u[1] * s, p[1] + u[0] * s]; return roads.inParking(...q) || roads.inPathMask(...q, MASK_ANY_ROAD, -0.1); })) continue;
      lane += 0.5;
      for (const s of [-0.8, 0, 0.8]) expect(paving(p[0] - u[1] * s, p[1] + u[0] * s) === "asphalt", `Sidewalk inside the crossing at ${say(toSite(...p))}`);
    }
    for (const { p, u } of trace(points)) for (const d of [0, 0.25]) {
      if (paint(p[0] + u[0] * d, p[1] + u[1] * d) !== undefined) bars += 0.25;
    }
    expect(bars > lane * 0.3, `Crossing at ${say(toSite(...points[0]))} has ${bars.toFixed(1)} m of bars over ${lane.toFixed(1)} m of road`);
  }
  expect(crossings >= 8, `Only ${crossings} crossings along Columbia`);
  // Drives and spurs run on through the verge as far as the road.
  for (const [[x0, z0], [x1, z1]] of [...CURB_SPURS, ...A04_DRIVES.filter(([, a]) => a[1] > -450).map(([, a, b]): [Vec2, Vec2] => [b, a])]) {
    const length = Math.hypot(x1 - x0, z1 - z0);
    let road = false;
    for (let s = Math.max(0, length - 14); s <= length; s += 0.4) {
      const p = site(x0 + (x1 - x0) * s / length, z0 + (z1 - z0) * s / length);
      expect(paving(...p) !== undefined, `Paving stops short of Columbia at ${say(toSite(...p))}`);
      road ||= roads.inPathMask(...p, MASK_MAIN_ROAD, 0);
    }
    expect(road, `The path to ${say([x1, z1])} never reaches Columbia`);
  }
  // Trees keep to the lawns.
  const lots = (world.parking ?? []).filter(l => A04_LOT_IDS.has(l.id));
  for (const [x, z] of A04_TREES) {
    const p = site(x, z);
    expect(p[1] < 901, `Tree past the edge of the map at ${say([x, z])}`);
    expect(!lots.some(l => pointInRing(...p, l.footprint) && !l.holes?.some(ring => pointInRing(...p, ring))), `Tree in a lot at ${say([x, z])}`);
    expect(!world.buildings.some(b => A04_BUILDINGS.has(b.id) && pointInRing(...p, b.footprint) && !b.minHeight), `Tree in a building at ${say([x, z])}`);
  }
  // Most of the marked bays fit on their lots.
  const pavement = new PavementIndex(world.paths, world.parking ?? []), bays = clearBays(A04_ROWS, pavement, world.buildings), planned = A04_ROWS.reduce((a, r) => a + r.bays, 0);
  A04_ROWS.forEach((row, i) => { const drawn = bays.filter(b => b.row === i).length; expect(drawn >= row.bays * 0.55, `Row ${i} at ${say(row.first)} keeps ${drawn} of ${row.bays} bays`); });

  // Each building stands once and solid, at its planned height.
  const built = scene.getObjectByName("columbia-north-landmarks");
  assert(built, "Missing A04 buildings");
  for (const id of A04_BUILDINGS) {
    const matches = world.buildings.filter(b => b.id === id), { plot, floor, volumes } = PLANS[id];
    assert.equal(matches.length, 1, `A04 building ${id} appears ${matches.length} times`);
    for (const [l, t, r, s, low] of volumes) {
      if (r - l < 3 || s - t < 3) continue;
      const u = l + (r - l) * 0.31, v = t + (s - t) * 0.37, [x, z] = plotPoint(plot, u, v), [e, n] = site(x, z);
      const high = Math.max(...volumes.filter(q => u >= q[0] && u <= q[2] && v >= q[1] && v <= q[3]).map(q => q[5]));
      if (low < 1) expect(collider.hit(e, n, 0.25, floor + 0.2), `A04 building ${id} is not solid at ${say([x, z])}`);
      down.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
      const top = (down.intersectObject(built, true)[0]?.point.y ?? NaN) - floor;
      expect(top > high - 0.7 && top < high + 4.8, `A04 building ${id} tops out at ${top.toFixed(1)} m at ${say([x, z])}, planned ${high}`);
    }
  }
  assert(!failures.length, `${failures.length} A04 failures:\n  ${failures.slice(0, 40).join("\n  ")}`);
  console.log(`A04: ${spots} lot spots, ${A04_WALKS.length} walks, ${A04_DRIVES.length} drives, ${a04Flights.length} flights, ${bays.length}/${planned} bays, ${A04_TREES.length} trees and ${A04_BUILDINGS.size} buildings passed.`);
}
