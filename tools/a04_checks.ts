import assert from "node:assert/strict";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { A04_BUILDINGS, A04_DRIVES, A04_LOT_IDS, A04_LOTS, A04_ROWS, A04_WALKS, a04Flights, CURB_SPURS, LAKES, PHILLIP_WIDE, phillipNorth, PLANS, plotPoint } from "../client/src/a04Site";
import { site, toSite } from "../client/src/a05Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { A04_TREES } from "../client/src/landmarks/a04Grounds";
import { MASK_ANY_ROAD, MASK_MAIN_ROAD, PavementIndex } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";
import { checkPlotBuildings, checkRowBays, checkSiteFlights, checkSiteLots, checkSiteTrees, checkSiteWalksAndDrives, say, trace } from "./area_check_helpers";

/** Lots, walks, stairs and buildings on the north side of Columbia, in site metres. */
export function checkColumbiaNorth(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const h = (x: number, z: number) => terrain.surfaceHeightAt(...site(x, z)), ground = (x: number, z: number) => terrain.heightAt(...site(x, z));
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  const failures: string[] = [], expect = (ok: boolean, text: string) => { if (!ok) failures.push(text); };
  const expectKind = (ok: boolean, _kind: string, text: string) => expect(ok, text);

  // Lots tilt gently and evenly, with no steps or hollows.
  const spots = checkSiteLots(A04_LOTS, ground, expectKind, { maxTilt: 0.085, maxBend: 0.09, prefix: "Lot " });
  // Walks and drives stay level across, climb steadily and are open.
  checkSiteWalksAndDrives(A04_WALKS, A04_DRIVES, ground, h, collider, expectKind, { area: "A04", minWalkEnd: 1.2, maxLean: 0.075, maxClimb: 0.125 });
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
  checkSiteFlights(a04Flights, h, collider, expectKind, { area: "A04", startS: f => (f.run ? f.run + 1 : 3.5), blockBelow: 1.5, maxStep: 0.27 });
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
  checkSiteTrees(A04_TREES, world, A04_LOT_IDS, A04_BUILDINGS, expectKind, { inBounds: (_x, _z, p) => p[1] < 901, skipMinHeight: true });
  // Most of the marked bays fit on their lots.
  const pavement = new PavementIndex(world.paths, world.parking ?? []), bays = clearBays(A04_ROWS, pavement, world.buildings), planned = A04_ROWS.reduce((a, r) => a + r.bays, 0);
  checkRowBays(A04_ROWS, bays, 0.55, expectKind, { label: (row, i) => `Row ${i} at ${say(row.first)}`, countText: (drawn, total) => `keeps ${drawn} of ${total} bays` });

  // Each building stands once and solid, at its planned height.
  checkPlotBuildings(scene, world, A04_BUILDINGS, PLANS, "columbia-north-landmarks", collider, expectKind, { area: "A04", tolLow: 0.7, strictDuplicate: true, prefixBuilding: true });
  assert(!failures.length, `${failures.length} A04 failures:\n  ${failures.slice(0, 40).join("\n  ")}`);
  console.log(`A04: ${spots} lot spots, ${A04_WALKS.length} walks, ${A04_DRIVES.length} drives, ${a04Flights.length} flights, ${bays.length}/${planned} bays, ${A04_TREES.length} trees and ${A04_BUILDINGS.size} buildings passed.`);
}
