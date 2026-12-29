import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import { site, toSite } from "../a05Site";
import { A15_BUILDINGS } from "../a15Plans";
import { A15_LOT_IDS, A15_ROWS, inA15, onCourt, YARD_ROWS } from "../a15Site";
import type { Obstacle } from "../collision";
import type { PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import { liftWalls } from "./a07Kit";
import { Quarter } from "./a15Kit";
import { buildA15Grounds, inGarden, isBedA15, PLANTED } from "./a15Grounds";
import { buildMathematics } from "./a15Math";
import { buildNeedles } from "./a15Needles";
import { buildQuantumNano } from "./a15Quantum";
import { buildBiologyOne, buildBiologyTwo, buildChemistryTwo, buildEarthSciences, buildScienceTeaching } from "./a15Science";
import { buildGathering, buildPhysicalActivities, buildStudentBridge, buildStudentLife, buildStudentLink } from "./a15Student";
import { addCoreTrees, drawMarkedBays, LOT_CARS, LOT_WHITE } from "./aCoreShared";
import { addCar, addDrapedStripe, buildDistrictGrass, buildEastParkingLots, finalizeEastBuckets, makeEastBuckets } from "./eastShared";

interface A15Result { group: THREE.Group; handledIds: Set<string>; handledParkingIds: Set<string>; obstacles: Obstacle[] }

/** The student, mathematics and science buildings inside Ring Road, with their courts, gardens and lots. */
export function buildA15Landmarks(world: WorldData, parking: ParkingLot[], pavement: PavementIndex, terrain: Terrain, maxAnisotropy = 8): A15Result {
  const group = new THREE.Group(), b = makeEastBuckets(), obstacles: Obstacle[] = [], q = new Quarter(b, group, terrain);
  group.name = "student-science-landmarks";
  const near = world.buildings.filter(({ footprint }) => footprint.some(([e, n]) => e > -400 && e < 120 && n > -200 && n < 340)), lots = parking.filter(l => A15_LOT_IDS.has(l.id));
  for (const build of [buildPhysicalActivities, buildStudentLink, buildStudentLife, buildStudentBridge, buildGathering, buildMathematics, buildQuantumNano, buildBiologyOne, buildBiologyTwo, buildScienceTeaching, buildEarthSciences, buildChemistryTwo, buildNeedles]) build(q);
  liftWalls(b);
  obstacles.push(...buildA15Grounds(b, pavement, terrain));
  buildEastParkingLots(lots, b, pavement, terrain, near, 1500611, [], A15_LOT_IDS);
  drawMarkedBays(A15_ROWS, world, b, pavement, terrain);

  for (const { row: { first, last, bays, depth }, cars: parked } of YARD_ROWS) for (let i = 0; i <= bays; i++) {
    const at = (k: number, t: number): Vec2 => site(first[0] + (last[0] - first[0]) * k / bays + depth[0] * t, first[1] + (last[1] - first[1]) * k / bays + depth[1] * t);
    addDrapedStripe(b.paint, ...at(i, 0), ...at(i, 1), 0.055, terrain, terrain.parkingLift + 0.022, LOT_WHITE, 3);
    if (!parked.includes(i)) continue;
    const [e, n] = at(i + 0.5, 0.5), [e1, n1] = at(i + 0.5, 0), y = terrain.heightAt(e, n) + terrain.parkingLift + 0.005;
    addCar(b.car, e, n, y, Math.atan2(n1 - n, e1 - e), LOT_CARS[(i * 5 + bays) % 8]); obstacles.push({ footprint: [at(i + 0.18, 0.08), at(i + 0.82, 0.08), at(i + 0.82, 0.92), at(i + 0.18, 0.92)], maxY: y + 1.5 });
  }

  addCoreTrees(
    b, pavement, terrain, near, lots, obstacles, PLANTED, onCourt,
    (e, n, paved, planted) => inA15(e, n) && !inGarden(...toSite(e, n)) && !paved(e, n, 1.4) && !planted.some(t => Math.hypot(t[0] - e, t[1] - n) < 5),
    150533, 150911, 0.4, true,
  );
  finalizeEastBuckets(b, group, "student-science", maxAnisotropy);
  const grass = buildDistrictGrass("student-science-lawn-grass", -370, 110, -150, 310, 2.4, 1500533, world, near, parking, pavement, terrain, (e, n) => !inA15(e, n) || onCourt(...toSite(e, n)) || isBedA15(...toSite(e, n)));
  if (grass) group.add(grass);
  return { group, handledIds: A15_BUILDINGS, handledParkingIds: A15_LOT_IDS, obstacles };
}
