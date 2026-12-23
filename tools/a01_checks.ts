import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Vec2, WorldData } from "@wc/shared";
import { driveSide, front, residences } from "../client/src/a01Access";
import { A01_CLIMBS, A01_FOLD, A01_LAUREL, A01_WALKS, LESTER_COURT } from "../client/src/a01Grade";
import { a01Parked, A01_ACCESSIBLE, A01_BAYS, A01_LOTS, surveyedLotAt } from "../client/src/a01Lots";
import { DECK, FRONT, garden, LOBBY, RAMP, stepLevel, TERRACE } from "../client/src/a01Millar";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
import { adjustParkingLotsForSidewalks, connectParkingLotsToRoads, pathHalfWidth, pointInRing } from "../client/src/pavement";
import type { Terrain } from "../client/src/terrain";

const WALKS = new Set(["footway", "pedestrian", "path", "steps"]);
const distToPolyline = (x: number, y: number, points: Vec2[]) => Math.min(...points.slice(1).map((b, i) => {
  const a = points[i], u = b[0] - a[0], v = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1)));
  return Math.hypot(x - a[0] - t * u, y - a[1] - t * v);
}));
const distToRing = (x: number, y: number, ring: Vec2[]) => distToPolyline(x, y, [...ring, ring[0]]);
const say = (p: Vec2) => p.map(v => v.toFixed(1)).join(",");

/** Millar's steps, ramp, side wall and garden terrace, walked the way a player does. */
function checkMillar(terrain: Terrain, collider: FootprintCollider): void {
  const h = (p: Vec2) => terrain.surfaceHeightAt(...p), blocked = (p: Vec2, r = 0.35) => collider.hit(...p, r, h(p));
  const walk = (name: string, points: Vec2[], end: number, maxRise: number) => {
    let last = h(points[0]);
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05);
      for (let k = 1; k <= n; k++) {
        const p: Vec2 = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], y = h(p);
        assert(!blocked(p), `${name} is blocked at ${say(p)}`);
        assert(Math.abs(y - last) <= maxRise, `${name} jumps ${(y - last).toFixed(2)} m at ${say(p)}`);
        last = y;
      }
    }
    assert(Math.abs(last - end) < 0.01, `${name} ends at ${last.toFixed(2)} m, not ${end}`);
  };
  // Each tread stands at its own height, so nobody wades through the flight.
  const { side, edge, tread, risers } = FRONT;
  for (let k = 1; k < risers; k++) for (const p of [front(2, side - tread * (k - 0.5)), front(edge - tread * (k - 0.5), -3.4)]) {
    assert(Math.abs(h(p) - stepLevel(k)) < 0.002, `Millar step ${k} stands at ${h(p).toFixed(2)} m`);
  }
  const door = front(1.6, -1.55);
  walk("Millar's rail-side steps", [front(2, -9), front(2, -3), door], LOBBY, 0.2);
  walk("Millar's drive-side steps", [front(-6.9, -3.4), front(-3.3, -3.4), front(-1, -2.6), door], LOBBY, 0.2);
  const outer = (RAMP.outer[0] + RAMP.outer[1]) / 2, inner = (RAMP.inner[0] + RAMP.inner[1]) / 2, turn = (RAMP.turn + RAMP.end) / 2;
  walk("Millar's ramp", [front(outer, 0.7), front(outer, turn), front(inner, turn), front(inner, 0.6), front(-1.2, -2), door], LOBBY, 0.03);
  walk("Millar's garden terrace", [garden(1.5, 2.2), garden(DECK.start + 1, 2.2), garden(13.3, 2.2), garden(13.3, 0.5)], TERRACE, 0.05);
  walk("Millar's grass steps", [garden(13.3, 19.5), garden(13.3, 2)], TERRACE, 0.24);
  walk("Millar's drive-side walk", [driveSide(1.5, 3), driveSide(14, 3.4)], h(driveSide(14, 3.4)), 0.05);

  // Wherever a player fits, the next stride never pops up or drops off a ledge.
  const grid = (at: (a: number, b: number) => Vec2, a0: number, a1: number, b0: number, b1: number) => {
    for (let a = a0; a < a1; a += 0.25) for (let b = b0; b < b1; b += 0.25) {
      const p = at(a, b);
      if (blocked(p)) continue;
      for (const q of [at(a + 0.25, b), at(a, b + 0.25)]) {
        const drop = Math.abs(h(q) - h(p));
        if (drop > 0.35) assert(blocked(q), `Open ${drop.toFixed(2)} m ledge between ${say(p)} and ${say(q)}`);
      }
    }
  };
  grid(front, -8, 9, -9, 13);
  grid(garden, -4, 30, 0.4, 20);
}

/** Lots, stalls and walks around UW Place. */
export function checkResidences(world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  // The later parking passes keep each surveyed outline, and neighbours meet without overlapping.
  const lots = connectParkingLotsToRoads(adjustParkingLotsForSidewalks(world.parking ?? [], world.paths), world.paths);
  for (const [id, ring] of Object.entries(A01_LOTS)) {
    assert.deepEqual(lots.find(lot => lot.id === id)?.footprint, ring, `Lot ${id} lost its surveyed outline`);
    for (const [other, near] of Object.entries(A01_LOTS)) if (other !== id) {
      const inside = ring.find(p => pointInRing(...p, near) && distToRing(...p, near) > 0.05);
      assert(!inside, `Lot ${id} overlaps ${other} at ${inside && say(inside)}`);
    }
  }

  // Every bay lies on its own lot, clear of walks and walls.
  const walks = world.paths.filter(path => WALKS.has(path.kind));
  let bays = 0;
  for (const row of A01_BAYS) {
    const run = Math.hypot(row.to[0] - row.from[0], row.to[1] - row.from[1]), pitch = run / row.bays;
    const u = (row.to[0] - row.from[0]) / run, v = (row.to[1] - row.from[1]) / run;
    assert(row.parallel ? pitch > 5 && pitch < 8 : pitch > 2.3 && pitch < 3.9, `${row.name} bays are ${pitch.toFixed(2)} m wide`);
    assert(row.cars.every(car => car >= 0 && car < row.bays), `${row.name} has a car outside its bays`);
    bays += row.bays;
    const reach = row.parallel ? 0.8 : 2.1;
    // Mapped walks cross a few rows. Those bays are painted but stay empty.
    for (let i = 0; i < row.bays; i++) for (const d of [0.3, row.depth / 2 - reach, row.depth / 2, row.depth / 2 + reach, row.depth - 0.2]) {
      const s = (i + 0.5) * pitch, p: Vec2 = [row.from[0] + s * u - d * v, row.from[1] + s * v + d * u];
      assert.equal(surveyedLotAt(...p), row.lot, `${row.name} bay ${i} leaves its lot at ${say(p)}`);
      const walk = row.cars.includes(i) && Math.abs(d - row.depth / 2) < 2.2 && walks.find(path => path.points.length > 1 && distToPolyline(...p, path.points) < pathHalfWidth(path) - 0.1);
      assert(!walk, `${row.name} car ${i} blocks a walk at ${say(p)}`);
      assert(!world.buildings.some(b => pointInRing(...p, b.footprint)), `${row.name} bay ${i} is inside a building`);
    }
    // Corners of each parked car keep off the middle of every lane and walk.
    const [long, wide] = row.parallel ? [2.3, 0.95] : [0.95, 2.3];
    for (const car of row.cars) for (const a of [-1, 0, 1]) for (const b of [-1, -0.5, 0, 0.5, 1]) {
      const s = (car + 0.5) * pitch + a * long, d = row.depth / 2 + b * wide;
      const p: Vec2 = [row.from[0] + s * u - d * v, row.from[1] + s * v + d * u];
      const route = world.paths.find(path => path.points.length > 1 && !path.bridge && distToPolyline(...p, path.points) < 1);
      assert(!route, `${row.name} car ${car} blocks a ${route?.kind} at ${say(p)}`);
    }
  }
  for (const { at } of A01_ACCESSIBLE) assert(surveyedLotAt(...at), `Accessible bay off its lot at ${say(at)}`);

  // Columbia climbs evenly from the tracks, and the walks beside a bank stay level across.
  const h = (e: number, n: number) => terrain.heightAt(e, n);
  for (const { foot, top } of A01_CLIMBS) {
    const run = Math.hypot(top[0] - foot[0], top[1] - foot[1]), u = (top[0] - foot[0]) / run, v = (top[1] - foot[1]) / run;
    for (let s = 0; s <= run - 1; s += 0.5) {
      const p: Vec2 = [foot[0] + u * s, foot[1] + v * s], slope = Math.abs(h(p[0] + u, p[1] + v) - h(...p));
      assert(slope < 0.075, `Columbia climbs ${(slope * 100).toFixed(1)}% at ${say(p)}`);
    }
  }
  let lean = 0;
  for (const { points, half } of [...A01_WALKS, ...A01_FOLD, A01_LAUREL]) for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]], run = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const u = (b[0] - a[0]) / run, v = (b[1] - a[1]) / run;
    // Corners turn across two directions, so measure between them.
    for (let s = 1.5; s < run - 1.5; s += 0.5) {
      const e = a[0] + u * s, n = a[1] + v * s, d = half - 0.2;
      const tilt = Math.abs(h(e - v * d, n + u * d) - h(e + v * d, n - u * d)) / (2 * d);
      assert(tilt < 0.04, `Walk leans ${(tilt * 100).toFixed(1)}% at ${say([e, n])}`);
      lean = Math.max(lean, tilt);
    }
  }

  // 181 Lester's rear lot is one level from curb to curb, with an even climb up from the street.
  const { lot: courtId, level: courtLevel, ring: court, drive: climb } = LESTER_COURT;
  const rear = world.parking!.find(lot => lot.id === courtId)!.footprint;
  let spots = 0;
  for (const ring of [rear, court]) for (let e = 796; e < 862; e += 0.5) for (let n = 38; n < 124; n += 0.5) {
    if (!pointInRing(e, n, ring)) continue;
    assert(Math.abs(h(e, n) - courtLevel) < 0.02, `181 Lester's lot stands ${(h(e, n) - courtLevel).toFixed(2)} m off its level at ${say([e, n])}`);
    spots++;
  }
  assert(spots > 5000, "181 Lester's lot was not measured");
  const climbRun = Math.hypot(climb.to[0] - climb.from[0], climb.to[1] - climb.from[1]);
  const [cu, cv] = [(climb.to[0] - climb.from[0]) / climbRun, (climb.to[1] - climb.from[1]) / climbRun];
  for (let s = 0; s < climbRun - 1; s += 0.5) for (const d of [-2.5, 0, 2.5]) {
    const p: Vec2 = [climb.from[0] + cu * s - cv * d, climb.from[1] + cv * s + cu * d];
    assert(Math.abs(h(p[0] + cu, p[1] + cv) - h(...p)) < 0.08, `181 Lester's drive is steep at ${say(p)}`);
  }

  // Every residence door can be reached, and no location signs come back.
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  for (const [name, entry] of Object.entries(residences)) {
    const door = entry.point(0, 0.6);
    assert(!collider.hit(...door, 0.35, terrain.surfaceHeightAt(...door)), `${name} door is blocked`);
  }
  checkMillar(terrain, collider);
  // Parked cars, porch rails and Millar's column stop the player.
  const stops = (p: Vec2, name: string) => assert(collider.hit(...p, 0.1, terrain.surfaceHeightAt(...p)), `Players can walk through ${name} at ${say(p)}`);
  const cars = a01Parked();
  for (const row of A01_BAYS) for (const car of cars.get(row)!) {
    const t = (car + 0.5) / row.bays, [dx, dy] = [row.to[0] - row.from[0], row.to[1] - row.from[1]], d = row.depth / 2 / Math.hypot(dx, dy);
    stops([row.from[0] + dx * t - dy * d, row.from[1] + dy * t + dx * d], `${row.name} car ${car}`);
  }
  stops(front(-2.34, -4.44), "Millar's column");
  stops(front(0.6, FRONT.side - 1), "Millar's handrail");
  for (const side of [-1, 1]) stops(residences.eby.point(side * 1.38, 5), "Eby's porch rail");

  const parked = [...cars.values()].reduce((sum, list) => sum + list.length, 0);
  assert(!/fillText/.test(readFileSync("client/src/landmarks/uwp.ts", "utf8")), "UW Place has lettering on it again");
  console.log(`UW Place: ${bays} bays with ${parked} cars, walks lean at most ${(lean * 100).toFixed(1)}%`);
}
