import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { site } from "../a05Site";
import type { Terrain } from "../terrain";
import { addRail } from "./a05Homes";
import { finalizeEastBuckets, makeEastBuckets } from "./eastShared";

// Railings at stairs and landings outside A17 whose edge was open, found by `openEdges` in tools/campus_checks.ts. Positions are in plot metres.

const STEEL = new THREE.Color(0x9aa3a8), IRON = new THREE.Color(0x3a3f43), CEDAR = new THREE.Color(0x9c7a5a);
/** A place on each stair of the A05 houses that had no railing. It gets one along both sides, from the wall to the foot. */
const BARE_STAIRS: Vec2[] = [
  [655, -115], [653, -102.1], [692, -117.4], [655.2, -85.5], [652.2, -72.9], [691.6, -70.4], [730.7, -122.5], [730.4, -64.9], [800.2, 48.4], [796.5, -15.3], [791.3, -54.1],
];
/** Open edges of landings: from x, z to x, z. */
const OPEN_EDGES: [string, THREE.Color, [number, number, number, number][]][] = [
  ["Modern Languages", STEEL, [[4.28, 249.16, 5.79, 249.16], [7.79, 241.55, 10.19, 241.55], [4.49, 238.45, 8.4, 238.45]]],
  ["Dana Porter Library", STEEL, [[66.29, 217.88, 68.4, 217.88], [66.3, 215.84, 68.4, 215.84], [90.58, 193.17, 88.47, 193.18]]],
  ["South Campus Hall", IRON, [[209.4, 285.89, 207.6, 285.89]]],
  ["Physical Activities Complex", IRON, [[-83.85, -247.45, -82.4, -248.99]]],
  ["Mathematics & Computer", IRON, [[37.15, -75.16, 35.32, -75.16]]],
  ["Coutts Engineering Lecture Hall", IRON, [[195.34, 168.34, 195.34, 166.94], [192.26, 168.35, 192.26, 166.94]]],
  ["Douglas Wright Engineering", IRON, [[192.41, 242.95, 189.96, 242.95], [192.4, 247.75, 189.96, 247.75]]],
  ["Graduate House, end of the upper balcony", CEDAR, [[166.76, 244.57, 166.94, 245.71]]],
  ["Carl Pollock Hall", IRON, [[316.05, 205.55, 322.1, 205.55]]],
  ["Engineering 3", IRON, [[205.05, 32.15, 206.25, 32.15]]],
  ["Sage 5", IRON, [[821.13, -55.78, 819.73, -55.74], [821.22, -51.88, 819.82, -51.84]]],
  ["Albert Street", IRON, [[829.48, 67.8, 826.67, 67.83], [829.3, 70.49, 826.69, 70.52]]],
  ["Lester Street", IRON, [[1105.49, -86.88, 1106.45, -86.9], [1105.46, -88.36, 1106.42, -88.39], [1106.15, -61.89, 1107.11, -61.91], [1106.11, -63.37, 1107.07, -63.4], [1106.41, -51.89, 1107.37, -51.91], [1106.37, -53.37, 1107.34, -53.4]]],
];

export function buildGuardRails(terrain: Terrain, maxAnisotropy = 8): { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string> } {
  const group = new THREE.Group(), b = makeEastBuckets(), steps = terrain.a05Steps; group.name = "guard-rails";
  const level = (x: number, z: number, u: number, v: number) => { const at = [0, 0.1, -0.1, 0.3, -0.3].flatMap(k => [0, 0.1, -0.1, 0.3, -0.3].map(l => steps?.height(...site(x + k * u - l * v, z + k * v + l * u)))).filter(y => y !== undefined); return Math.max(...at); };
  for (const [, col, edges] of OPEN_EDGES) for (const [x0, z0, x1, z1] of edges) {
    const long = Math.hypot(x1 - x0, z1 - z0), y = level((x0 + x1) / 2, (z0 + z1) / 2, (x1 - x0) / long, (z1 - z0) / long); if (!Number.isFinite(y)) continue;
    addRail(b, site(x0, z0), site(x1, z1), y, y, 1, col, 1.2);
  }
  for (const [x, z] of BARE_STAIRS) {
    const [e, n] = site(x, z), flight = steps?.flights.find(({ origin: [a, c], dir: [u, v], half, landing, length }) => { const s = (e - a) * u + (n - c) * v, w = (n - c) * u - (e - a) * v; return s > -landing && s < length && Math.abs(w) < half; }); if (!flight) continue;
    const { origin: [a, c], dir: [u, v], half, landing, length, top, foot } = flight, at = (s: number, w: number): Vec2 => [a + u * s - v * w, c + v * s + u * w];
    for (const side of [-1, 1]) {
      addRail(b, at(0, side * (half - 0.06)), at(length, side * (half - 0.06)), top, foot + 0.05, 0.95, IRON, 1.2); addRail(b, at(0.05 - landing, side * (half - 0.06)), at(0, side * (half - 0.06)), top, top, 0.95, IRON, 1.2);
    }
  }
  finalizeEastBuckets(b, group, "guard-rails", maxAnisotropy);
  return { group, handledIds: new Set(), handledParkingIds: new Set() };
}
