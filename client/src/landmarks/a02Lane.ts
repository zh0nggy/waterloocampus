import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import { A02_WALLS, LANE_BINS, PLAZA_LEVEL, REAR_STAIR, rearWall, UTILITY_YARD } from "../a02Grade";
import { site, SITE_EAST } from "../a05Site";
import type { Obstacle } from "../collision";
import type { Terrain } from "../terrain";
import { addWalls } from "./a05Forecourt";
import { addRail } from "./a05Homes";
import { addPrism } from "./a05Shell";
import type { EastBuckets } from "./eastShared";

const col = (hex: number) => new THREE.Color(hex);
const steel = col(0x828986), bin = col(0x3f5a4a), lid = col(0x262a2c), white = col(0xe9e8e2), red = col(0xb02233);
const YAW = Math.atan2(SITE_EAST[1], SITE_EAST[0]);

/** Wall, stair rail, refuse containers and sign of the service lane behind the University Shops. */
export function buildRearLane(b: EastBuckets, terrain: Terrain): Obstacle[] {
  const obstacles = addWalls(b, terrain, A02_WALLS), y = PLAZA_LEVEL + terrain.parkingLift;
  const { crest } = REAR_STAIR;
  // The walls carry their own rails, so only the open side of the steps needs one.
  const [px, py] = site(crest, 33.62), flight = terrain.a05Steps?.flights.find(f => Math.hypot(f.origin[0] - px, f.origin[1] - py) < 0.5);
  if (flight) {
    const { origin: [e, n], dir: [u, v], half, length, top, foot } = flight, w = -(half - 0.06);
    addRail(b, [e - w * v, n + w * u], [e + length * u - w * v, n + length * v + w * u], top, foot, 0.95, steel, 1.5);
  }
  for (const [x, z] of LANE_BINS) {
    const [e, n] = site(x, z), corner = (s: number, t: number): Vec2 => site(x + s * 1, z + t * 0.7);
    b.trim.box(e, y + 0.58, -n, 1.9, 1.2, 1.3, YAW, bin);
    b.trim.box(e, y + 1.22, -n, 2, 0.12, 1.4, YAW, lid);
    obstacles.push({ footprint: [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], maxY: y + 1.3 });
  }
  const [e, n] = site(445, rearWall(445) + 0.75);
  addPrism(b.trim, e, n, y - 0.1, y + 2.3, 0.035, 0.035, 5, steel);
  b.panel.box(e, y + 1.95, -n, 0.46, 0.6, 0.05, YAW, white);
  b.trim.box(e, y + 2.12, -n, 0.36, 0.1, 0.07, YAW, red);
  accessibleBays(b, terrain);
  obstacles.push(utilityYard(b, terrain));
  return obstacles;
}

/** Four accessible bays and the crossing to E7, painted on E6's forecourt. */
function accessibleBays(b: EastBuckets, terrain: Terrain): void {
  const yellow = col(0xd9b575), blue = col(0x42638b), paint = col(0xe9e6d9);
  const y = (x: number, z: number) => terrain.heightAt(...site(x, z)) + terrain.parkingLift + 0.03;
  const patch = (x0: number, z0: number, x1: number, z1: number, c: THREE.Color, lift = 0): void => {
    const at = (x: number, z: number): [number, number, number] => { const [e, n] = site(x, z); return [e, y(x, z) + lift, -n]; };
    b.paint.quad(at(x0, z1), at(x1, z1), at(x1, z0), at(x0, z0), c);
  };
  for (const z of [-22.84, -19.07, -14.58, -10.86, -6.85]) patch(448.9, z - 0.05, 453.5, z + 0.05, yellow);
  for (const z of [-21.4, -17.3, -12.9, -8.7]) {
    patch(449.3, z - 0.6, 450.5, z + 0.6, blue);
    // Wheel, back and foot of the symbol.
    patch(449.55, z - 0.3, 449.95, z + 0.15, paint, 0.006);
    patch(449.95, z - 0.22, 450.3, z - 0.1, paint, 0.006);
    patch(449.6, z + 0.15, 449.72, z + 0.4, paint, 0.006);
  }
  for (const z of [-20.05, -11.75]) for (let x = 449.2; x < 453.2; x += 0.95) patch(x, z - 0.6, x + 0.14, z + 0.6, yellow);
  for (let x = 443.2; x < 447.6; x += 0.8) patch(x, -28.5, x + 0.4, -26.3, paint);
}

/** Dark louvred enclosure with three sliding gates facing the service lane. */
function utilityYard(b: EastBuckets, terrain: Terrain): Obstacle {
  const [x0, z0, x1, z1] = UTILITY_YARD, dark = col(0x74797e), gate = col(0x5f666c), trim = col(0xa4a4a5);
  const y = terrain.heightAt(...site((x0 + x1) / 2, (z0 + z1) / 2)), top = y + 3.3;
  const block = (x: number, z: number, w: number, d: number, lo: number, hi: number, c: THREE.Color): void => {
    const [e, n] = site(x, z);
    b.trim.box(e, (lo + hi) / 2, -n, w, hi - lo, d, YAW, c);
  };
  const cx = (x0 + x1) / 2, w = x1 - x0;
  block(cx, z0 + 2, w, 4, y - 0.6, top, dark);
  block(cx, z0 + 2, w + 0.2, 4.2, top, top + 0.14, trim);
  for (const x of [x0 + 0.1, x1 - 0.1]) block(x, (z0 + z1) / 2 + 2, 0.2, z1 - z0 - 4, y - 0.6, top - 0.2, dark);
  for (let i = 0; i < 3; i++) {
    const x = x0 + w * (i + 0.5) / 3;
    block(x, z1 - 0.05, w / 3 - 0.12, 0.1, y - 0.4, y + 2.75, gate);
    for (let k = 0; k < 6; k++) block(x, z1 + 0.02, w / 3 - 0.3, 0.06, y + 0.3 + k * 0.42, y + 0.36 + k * 0.42, dark);
  }
  for (let i = 0; i <= 3; i++) block(x0 + w * i / 3, z1, 0.13, 0.16, y - 0.6, y + 3, trim);
  block(cx, z1, w, 0.16, y + 3, y + 3.14, trim);
  return { footprint: [site(x0, z0), site(x0, z1), site(x1, z1), site(x1, z0)], maxY: top };
}
