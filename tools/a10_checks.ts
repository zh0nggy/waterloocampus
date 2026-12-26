import assert from "node:assert/strict";
import * as THREE from "three";
import type { Vec2, WorldData } from "@wc/shared";
import { clearBays } from "../client/src/a02Lots";
import { plotPoint } from "../client/src/a04Site";
import { site, toSite } from "../client/src/a05Site";
import { A10_BUILDINGS, A10_DRIVES, A10_LEVELS, A10_LOTS, A10_PLANS, A10_ROWS, A10_WALKS, club, CLUB_FLOOR, DIAMONDS, EDGE, FENCE, fieldPoint, inA10, SEAGRAM_LENGTH, seagram, SeagramStop } from "../client/src/a10Site";
import { FootprintCollider, type Obstacle } from "../client/src/collision";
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

/** Every A10 fault as [kind, text]. */
export function seagramFaults(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): { faults: [string, string][]; summary: string } {
  const h = (p: Vec2) => terrain.surfaceHeightAt(...p), ground = (e: number, n: number) => terrain.heightAt(e, n);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  const faults: [string, string][] = [], expect = (ok: boolean, kind: string, text: string) => { if (!ok) faults.push([kind, text]); };

  // Each lot is one even plane.
  let spots = 0;
  for (const id of Object.keys(A10_LEVELS)) {
    const ring = A10_LOTS[id], [es, ns] = [0, 1].map(k => ring.map(p => p[k]));
    for (let e = Math.min(...es) + 1; e < Math.max(...es); e += 2) for (let n = Math.min(...ns) + 1; n < Math.max(...ns); n += 2) {
      if (![[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].every(([u, v]) => pointInRing(e + u, n + v, ring))) continue;
      const tilt = Math.hypot(ground(e + 1, n) - ground(e - 1, n), ground(e, n + 1) - ground(e, n - 1)) / 2, off = ground(e, n) - A10_LEVELS[id](...toSite(e, n));
      expect(tilt < 0.05, "lot tilt", `${id} ${(100 * tilt).toFixed(1)}% at ${say([e, n])}`);
      expect(Math.abs(off) < 0.05, "lot level", `${id} ${(100 * off).toFixed(1)} cm off at ${say([e, n])}`);
      spots++;
    }
  }
  // Walks, drives, trails and streets are level across, climb steadily and are open.
  let metres = 0;
  const added = new Set(A10_DRIVES.concat(A10_WALKS.map(([w, , ...pts]) => [w, ...pts])).map(([, ...pts]) => say(pts[1])));
  for (const path of world.paths) {
    if (path.bridge) continue;
    const drive = ["arterial", "road", "service"].includes(path.kind), wide = path.width ?? (drive ? 5 : 2), r = Math.min(wide * 0.45, 3), own = added.has(say(path.points[1]));
    for (const { p, u, end } of trace(path.points)) {
      const [e, n] = p;
      if (!inA10(e, n) || e > EDGE - 2 || end < (drive ? 5 : 1)) continue;
      metres += 0.5;
      const name = `${path.name ?? path.kind}${own ? " (new)" : ""}`;
      expect([0, 0.7, -0.7].some(s => { const q: Vec2 = [e - u[1] * s * r, n + u[0] * s * r]; return !collider.hit(...q, drive ? 0.75 : 0.3, h(q)); }), "blocked", `${name} at ${say(p)}`);
      if (path.kind === "crossing" || end < (drive ? 6 : 2.5)) continue;
      const lean = Math.abs(ground(e - u[1] * r, n + u[0] * r) - ground(e + u[1] * r, n - u[0] * r)) / (2 * r), climb = Math.abs(ground(e + u[0], n + u[1]) - ground(e - u[0], n - u[1])) / 2, bend = Math.abs(ground(e + u[0], n + u[1]) + ground(e - u[0], n - u[1]) - 2 * ground(e, n));
      expect(lean < (own ? 0.065 : 0.06), "lean", `${name} ${(100 * lean).toFixed(1)}% at ${say(p)}`);
      expect(climb < 0.1, "climb", `${name} ${(100 * climb).toFixed(1)}% at ${say(p)}`);
      if (end > 4) expect(bend < (/^(service|footway)/.test(name) ? 0.065 : 0.05), "bend", `${name} ${(100 * bend).toFixed(1)} cm at ${say(p)}`);
    }
  }
  for (let s = 24; s < SEAGRAM_LENGTH - 4; s += 2) {
    const levels = [-3.8, 0, 3.4, 6.7, 8.4, 10].map(v => ground(...seagram(s, v)));
    if (seagram(s)[0] < EDGE - 12) expect(Math.max(...levels) - Math.min(...levels) < 0.06, "street", `${(100 * (Math.max(...levels) - Math.min(...levels))).toFixed(1)} cm across at ${s} m`);
  }
  // The platform is one even deck that people can reach from both ends.
  const stop = terrain.seagramStop;
  assert(stop, "Missing Seagram platform");
  let last: number | undefined;
  for (let s = -SeagramStop.ramp - 1.5; s <= stop.length + SeagramStop.ramp + 1.5; s += 0.25) {
    const y = h(stop.at(s, 1.2));
    if (last !== undefined) expect(Math.abs(y - last) < 0.2, "platform", `steps ${(y - last).toFixed(2)} m at ${s.toFixed(1)}`);
    if (s > SeagramStop.top && s < stop.length) expect(y - ground(...stop.at(s, 0)) > 0.3, "platform", `sinks to the ground at ${s.toFixed(1)}`);
    last = y;
  }
  const pavement = new PavementIndex(world.paths, world.parking ?? []);
  // Its ramp ends at the edge of the sidewalk and leaves the walk clear.
  for (let v = -2.1; v <= 2.1; v += 0.3) {
    const toe = SeagramStop.toe(v), edge = stop.at(toe - 0.1, v);
    for (let s = toe + 0.1; s <= stop.length + SeagramStop.ramp; s += 0.25) expect(!pavement.inPathMask(...stop.at(s, v), 0xffff, 0), "platform", `covers a walk at ${say(stop.at(s, v))}`);
    expect(pavement.inPathMask(...edge, 0xffff, 0) && Math.abs(stop.level(toe, v) - h(edge)) < 0.03, "platform", `ramp misses the walk at ${say(edge)}`);
  }
  // Diamonds lie level inside a closed fence and do not reach a path or a lot.
  for (const d of DIAMONDS) for (let u = -48; u <= 52; u += 4) for (let v = 6; v <= 68; v += 4) {
    if (!pointInRing(u, v, FENCE)) continue;
    const p = fieldPoint(d, u, v);
    expect(Math.abs(ground(...p) - d.level) < 0.06, "diamond", `${(100 * (ground(...p) - d.level)).toFixed(1)} cm off at ${say(p)}`);
    expect(!pavement.inPathMask(...p, 0xffff, 0) && !pavement.inParking(...p), "diamond", `paved at ${say(p)}`);
  }
  // Most of the marked bays fit on their lots.
  const bays = clearBays(A10_ROWS, pavement, world.buildings), planned = A10_ROWS.reduce((a, r) => a + r.bays, 0);
  A10_ROWS.forEach((row, i) => { const drawn = bays.filter(b => b.row === i).length; expect(drawn >= row.bays * 0.6, "bays", `row ${i} at ${say(site(...row.first))} keeps ${drawn} of ${row.bays}`); });

  // Every building stands once, is solid and meets the ground.
  const built = scene.getObjectByName("seagram-park-landmarks"), down = new THREE.Raycaster();
  assert(built, "Missing A10 buildings");
  for (const id of A10_BUILDINGS) expect(world.buildings.filter(b => b.id === id).length === 1, "building", `${id} appears ${world.buildings.filter(b => b.id === id).length} times`);
  for (const id of ["w709513133", "w724631730"]) expect(!world.buildings.some(b => b.id === id), "building", `${id} is still a house`);
  for (const [id, { plot, floor, volumes: [[l, t, r, b, low, top]] }] of Object.entries(A10_PLANS)) {
    const [e, n] = site(...plotPoint(plot, (l + r) / 2, (t + b) / 2));
    expect(collider.hit(e, n, 0.25, floor + 0.2), "building", `${id} is not solid`);
    down.set(new THREE.Vector3(e, 200, -n), new THREE.Vector3(0, -1, 0));
    const roof = down.intersectObject(built, true)[0]?.point.y ?? -99;
    expect(roof > floor + top - 0.3 && roof < floor + top + 5, "building", `${id} roof at ${(roof - floor).toFixed(1)} m`);
    for (const [u, v] of [[l - 0.8, 0], [r + 0.8, 0], [0, t - 0.8], [0, b + 0.8]]) { const gap = ground(...site(...plotPoint(plot, u, v))) - floor; expect(gap > low && gap < 0.1, "wall foot", `${id} ground ${gap.toFixed(2)} m from its floor`); }
  }
  for (const [u, v, name] of [[12.9, -48.2, "front door"], [55.8, -45, "staff door"], [19.9, 1, "rear door"]] as const) { const gap = h(club(u, v)) - CLUB_FLOOR; expect(gap > -1.6 && gap < 0.08 && (name === "rear door" || gap > -0.12), "door", `${name} ${gap.toFixed(2)} m from the floor`); }

  const kinds = new Set(faults.map(([kind]) => kind));
  return { faults, summary: `${spots} lot spots, ${Math.round(metres)} m of streets and trails, ${bays.length}/${planned} bays, ${DIAMONDS.length} diamonds and ${A10_BUILDINGS.size} buildings${kinds.size ? "" : " passed"}` };
}

export function checkSeagramPark(scene: THREE.Object3D, world: WorldData, terrain: Terrain, obstacles: Obstacle[]): void {
  const { faults, summary } = seagramFaults(scene, world, terrain, obstacles);
  if (faults.length) {
    const kinds = new Map<string, string[]>();
    for (const [kind, text] of faults) kinds.set(kind, [...kinds.get(kind) ?? [], text]);
    for (const [kind, list] of kinds) console.log(`A10 ${kind}: ${list.length}\n  ${list.filter((_, i) => i % Math.ceil(list.length / 12) === 0).join("\n  ")}`);
  }
  assert(!faults.length, `A10: ${faults.length} faults in ${summary}`);
  console.log(`A10: ${summary}.`);
}
