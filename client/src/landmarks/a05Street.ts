import { addPrism } from "./a05Shell";
import * as THREE from "three";
import type { Path, Vec2, WorldData } from "@wc/shared";
import { a05Refuges, LANE_EDGE, LESTER_BAYS, LESTER_HATCHES, LESTER_WIDTH, lesterPoint, phillipPoint, site, toSite, UNIVERSITY_BLOCKS, UNIVERSITY_LINES, type Refuge } from "../a05Site";
import type { Terrain } from "../terrain";
import { addRail } from "./a05Homes";
import { addCar, addDrapedStripe, type EastBuckets } from "./eastShared";

// Street details around A05: turn arrows, trail markings and refuge islands
// on Phillip, parking on Lester, and the forecourts in front of Rez-One.
const white = new THREE.Color(0xf0efe9), yellow = new THREE.Color(0xe5c247);
const green = new THREE.Color(0x3f8468), concrete = new THREE.Color(0xc4c0b5);
const tactile = new THREE.Color(0x955440), post = new THREE.Color(0x4a4e50);

// Turn lane arrows: [station, offset from the road centre, heading north?]
const TURN_ARROWS: [number, number, boolean][] = [
  [-329.8, -0.2, true], [-252.4, -0.3, true], [-248.2, -0.3, false], [-180.3, 0.05, false],
  [-165.5, 0.45, false], [-143.9, 0.75, true], [-117.8, 1, false], [-60.4, 0.75, true], [-28.5, 0.75, false],
  [85.1, 0.35, true], [91.7, 0.6, false], [134.2, 0.9, true],
];
// The trail keeps a narrow centre stripe and squares across each drive.
const TRAIL_CENTRE: [number, number][] = [
  [-116.8, -55.7], [-27.7, 16.6], [31.2, 53.4], [68.2, 106.3], [119.8, 125.5], [137.8, 145],
];
const TRAIL_CROSSINGS: [number, number][] = [
  [-142.2, -114.9], [-55.1, -27.8], [55, 68.3], [107, 119.4], [126.3, 136.8],
];
const TRAIL_BIKES: [number, boolean][] = [[-64.4, true], [-21.1, false], [46.7, true], [141.1, false]];

const carColours = [0x2e343c, 0xd8dce0, 0x4a5a6c, 0x8a2a24, 0x969894, 0xf0f2f4, 0x23282c].map(c => new THREE.Color(c));

const roadLift = (terrain: Terrain, e: number, n: number) => terrain.surfaceHeightAt(e, n) - terrain.heightAt(e, n);

type Line = (a: Vec2, b: Vec2, half: number, col: THREE.Color) => void;
type Frame = (along: number, across: number) => Vec2;

function raised(b: EastBuckets, ring: Vec2[], terrain: Terrain, base: number, height: number, col: THREE.Color): void {
  const at = ([e, n]: Vec2, y: number): [number, number, number] => [e, terrain.heightAt(e, n) + base + y, -n];
  let area = 0;
  ring.forEach(([x, y], i) => { const [u, v] = ring[(i + 1) % ring.length]; area += x * v - u * y; });
  const loop = area < 0 ? [...ring].reverse() : ring;
  const centre: Vec2 = [0, 1].map(k => loop.reduce((s, q) => s + q[k], 0) / loop.length) as Vec2;
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length];
    b.trim.quad(at(p, -0.25), at(q, -0.25), at(q, height), at(p, height), col);
    b.trim.tri(at(p, height), at(q, height), at(centre, height), col);
  });
}

function refuge(b: EastBuckets, r: Refuge, terrain: Terrain, line: Line): void {
  const base = terrain.parkingLift;
  for (const ring of r.rings) raised(b, ring, terrain, base, 0.15, concrete);
  for (const side of [-1, 1]) line(r.at(-r.opening, side * (r.half - 0.18)), r.at(r.opening, side * (r.half - 0.18)), 0.17, tactile);
  for (const s of [-1, 1]) {
    const [e, n] = r.at(s * (r.nose - 0.9), 0);
    const y = terrain.heightAt(e, n) + base + 0.15;
    addPrism(b.trim, e, n, y - 0.1, y + 1.75, 0.035, 0.035, 5, post);
    const [u, v] = r.at(0, 1), [x, m] = r.at(0, 0);
    const yaw = Math.atan2(v - m, u - x);
    b.trim.box(e, y + 1.45, -n, 0.46, 0.6, 0.05, yaw, white);
    b.trim.box(e, y + 1.45, -n, 0.1, 0.4, 0.07, yaw + 0.02, post);
  }
}

/** Left turn arrow with a bent shaft. `f` runs forwards and to the right. */
function turnArrow(line: Line, f: Frame): void {
  line(f(-1.6, 0.4), f(0.62, 0.4), 0.09, white);
  line(f(0.56, 0.44), f(0.98, 0), 0.09, white);
  // Taper the head over narrow bars across the direction of travel.
  for (let i = 0; i < 8; i++) {
    const across = -0.03 - i * 0.09, half = 0.5 * (1 - i / 8);
    line(f(1.02 - half, across), f(1.02 + half, across), 0.05, white);
  }
}

/** Parallel parking on Lester: T marks, hatched gaps and parked cars. */
function lesterParking(b: EastBuckets, terrain: Terrain, line: Line): void {
  const curb = -LESTER_WIDTH / 2, edge = curb + 2.4;
  let bay = 0;
  for (const [z0, z1, count] of LESTER_BAYS) {
    const length = (z1 - z0) / count;
    for (let i = 0; i <= count; i++) {
      const z = z0 + i * length;
      line(lesterPoint(z, i % count ? edge - 0.68 : curb + 0.26), lesterPoint(z, edge), 0.05, white);
      line(lesterPoint(z - (i ? 0.45 : 0), edge), lesterPoint(z + (i < count ? 0.45 : 0), edge), 0.05, white);
      if (i === count || (bay++ * 7) % 12 > 5) continue;
      const mid = z + length / 2, [e, n] = lesterPoint(mid, curb + 1.25), [u, v] = lesterPoint(mid + 1, curb + 1.25);
      addCar(b.car, e, n, terrain.heightAt(e, n) + roadLift(terrain, e, n) + 0.005, Math.atan2(v - n, u - e), carColours[bay % carColours.length]);
    }
  }
  for (const [z0, z1] of LESTER_HATCHES) {
    const p = lesterPoint;
    line(p(z0, curb + 0.35), p(z0, edge), 0.05, white);
    line(p(z1, curb + 0.35), p(z1, edge), 0.05, white);
    line(p(z0, edge), p(z1, edge), 0.05, white);
    for (let z = z0 + 0.4; z < z1 - 1.2; z += 1.2) line(p(z, curb + 0.35), p(Math.min(z1, z + 1.5), edge), 0.05, white);
  }
}

function bikeSymbol(line: Line, f: Frame): void {
  for (const wheel of [-0.62, 0.62]) {
    const p = (i: number): Vec2 => f(0.35 * Math.sin(i * Math.PI / 4), wheel * 0.62 + 0.3 * Math.cos(i * Math.PI / 4));
    for (let i = 0; i < 8; i++) line(p(i), p(i + 1), 0.035, white);
  }
  const frame: [number, number][] = [[0, -0.38], [0.45, -0.18], [0.48, 0.22], [0, 0.02], [0, -0.38]];
  for (let i = 1; i < frame.length; i++) line(f(...frame[i - 1]), f(...frame[i]), 0.035, white);
  line(f(0, 0.38), f(0.66, 0.2), 0.035, white);
  // Two chevrons show the direction of travel.
  for (const s of [1, 1.4]) for (const side of [-1, 1]) line(f(s, side * 0.42), f(s + 0.3, 0), 0.05, white);
}

/** Lane lines on University, with precast blocks and posts beside the bike lanes. */
function universityLanes(b: EastBuckets, terrain: Terrain, line: Line): void {
  const at = (pts: Vec2[], x: number): Vec2 => {
    let i = 1;
    while (i < pts.length - 1 && x > pts[i][0]) i++;
    const [p, q] = [pts[i - 1], pts[i]];
    return site(x, p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]));
  };
  for (const { yellow: centre, dash, line: pts } of UNIVERSITY_LINES) {
    const end = pts[pts.length - 1][0], [on, off] = dash ?? [4, 0];
    for (let x = pts[0][0]; x < end - 0.1; x += on + off) line(at(pts, x), at(pts, Math.min(end, x + on)), centre || !dash ? 0.06 : 0.065, centre ? yellow : white);
  }
  // Stop lines short of both signals.
  line(site(625.8, 166.9), site(625.6, 173.3), 0.25, white);
  line(site(792.5, 176.9), site(792.7, 183.4), 0.25, white);
  for (const { line: k, from, to } of UNIVERSITY_BLOCKS) {
    const count = Math.floor((to - from + 0.5) / 3.5), pts = UNIVERSITY_LINES[k].line;
    for (let i = 0; i < count; i++) {
      const x = from + i * 3.5, p = at(pts, x), q = at(pts, x + 3), [e, n] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      const lift = (r: Vec2) => terrain.heightAt(...r) + roadLift(terrain, ...r);
      const yaw = Math.atan2(q[1] - p[1], q[0] - p[0]), stand = at(pts, x + 0.95), y = lift(stand);
      b.trim.box(e, lift([e, n]) + 0.05, -n, 3, 0.2, 0.22, yaw, white);
      addPrism(b.trim, ...stand, y + 0.1, y + 0.24, 0.1, 0.08, 6, post);
      addPrism(b.trim, ...stand, y + 0.2, y + 1.02, 0.045, 0.045, 6, white);
    }
  }
}

export function buildA05Streets(b: EastBuckets, world: WorldData, terrain: Terrain): void {
  const line: Line = (p, q, half, col) =>
    addDrapedStripe(b.paint, ...p, ...q, half, terrain, roadLift(terrain, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2) + 0.016, col);
  const heading = (z: number, off: number, north: boolean, centre: (z: number, off: number) => Vec2): Frame =>
    (along, across) => centre(z + (north ? -along : along), off + (north ? across : -across));

  for (const [z, off, north] of TURN_ARROWS) turnArrow(line, heading(z, off, north, phillipPoint));
  // Green left-turn bike box, up to the stop line at the University signal.
  line(phillipPoint(158.7, -6.1), phillipPoint(158.7, -0.45), 0.2, white);
  line(phillipPoint(144.6, -4.45), phillipPoint(158.5, -4.45), 0.7, green);
  for (const off of [-5.15, -3.75]) line(phillipPoint(144.6, off), phillipPoint(158.5, off), 0.055, white);

  const trail = world.paths.find((p: Path) => p.surface === "asphalt" && p.width === 3 &&
    Math.hypot(p.points[0][0] - 368.8, p.points[0][1] - 473.52) < 0.3);
  if (trail) {
    const knots = trail.points.map(q => toSite(...q)).sort((p, q) => p[1] - q[1]);
    const centre = (z: number, off: number): Vec2 => {
      let i = 1;
      while (i < knots.length - 1 && z > knots[i][1]) i++;
      const [a, c] = [knots[i - 1], knots[i]];
      return site(a[0] + (c[0] - a[0]) * (z - a[1]) / (c[1] - a[1]) + off, z);
    };
    for (const [z0, z1] of TRAIL_CENTRE) {
      const count = Math.ceil((z1 - z0) / 6), step = (z1 - z0) / count;
      for (let i = 0; i < count; i++) line(centre(z0 + i * step, 0), centre(z0 + (i + 1) * step, 0), 0.04, yellow);
    }
    for (const [z0, z1] of TRAIL_CROSSINGS) for (let z = z0; z < z1 - 0.3; z += 0.89)
      for (const off of [-1.34, 1.34]) line(centre(z, off), centre(z + 0.36, off), 0.12, white);
    for (const [z, north] of TRAIL_BIKES) bikeSymbol(line, heading(z, 0, north, centre));
  }
  for (const r of a05Refuges) refuge(b, r, terrain, line);
  lesterParking(b, terrain, line);
  universityLanes(b, terrain, line);
  line(...LANE_EDGE, 0.08, new THREE.Color(0x96938b));

  // Both sides of the terrace stairs have a handrail.
  for (const { origin: [e, n], dir: [u, v], half, length, top, foot } of terrain.a05Steps?.flights.slice(0, 5) ?? []) {
    for (const side of [-1, 1]) {
      const w = side * (half - 0.06);
      const at = (s: number): Vec2 => [e + s * u - w * v, n + s * v + w * u];
      addRail(b, at(0), at(length), top, foot, 0.95, post, 1.5);
    }
  }
}
