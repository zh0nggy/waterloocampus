import { A02_MARKED_LOTS, clearBays, drawBays, EAST_CAMPUS_ROWS } from "../a02Lots";
import { eastPlans, ec4Point, ec5Point, ec5Arc } from "../a03Access";
import { A03_MARKED_LOTS, A03_ROWS } from "../a03Lots";
import { inA04 } from "../a04Site";
import type { Obstacle } from "../collision";
import { buildA03Courts } from "./a03Courts";
import { buildEastOffice, buildEC3 } from "./a03Offices";
import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import {
  addCar,
  addDrapedStripe,
  addFlatCap,
  addRingWalls,
  addRoofCoping,
  addWallBand,
  addWallBox,
  buildDistrictEntrances,
  buildDistrictGrass,
  buildEastParkingLots,
  buildRoadLampposts,
  buildSurveyedTrees,
  ensureCCW,
  finalizeEastBuckets,
  makeEastBuckets,
  ringTerrainRange,
  type EastBuckets,
  type SurveyedTree,
} from "./eastShared";

// UW East Campus + Phillip-to-Railroad corridor south of Columbia St W (6 buildings)
const EC_IDS = {
  ech: "w43250646",
  ec4: "w43325864",
  ec2: "w43325858",
  ec5: "w59036407",
  ec3: "w43325857",
  ec1: "w43325856",
} as const;

const EC_PARKING_IDS = new Set<string>([
  "w155739097", "w155739099", "w175813660", "w421341060", "w421341061", "w421341063", "w1020484621", "r2089802",
]);

const EC_MIN_E = -30, EC_MAX_E = 415, EC_MIN_N = 305, EC_MAX_N = 860;

/**
 * Street-View-surveyed trees around ECH. Those around EC1-EC5 are in a03Courts, north of Columbia in a04Grounds.
 */
const EC_TREES: SurveyedTree[] = [
  // ECH Phillip St front lawn (panos _LCCiZE14eOJkCpYG0vhCg & iE7twf0tDzqz3nGpkvPjrg, 2025-05)
  { e: 374.0, n: 356.0, kind: "broad", h: 10.5, note: "_LCCiZE14eOJkCpYG0vhCg 2025-05" },
  { e: 365.5, n: 382.0, kind: "broad", h: 9.8, note: "iE7twf0tDzqz3nGpkvPjrg 2025-05" },
  { e: 382.0, n: 334.0, kind: "broad", h: 9.2, note: "_LCCiZE14eOJkCpYG0vhCg 2025-05" },
  { e: 356.0, n: 400.5, kind: "broad", h: 8.8, note: "iE7twf0tDzqz3nGpkvPjrg 2025-05" },
];

/** ECH has a low service hall between the Fine Arts mezzanine and the
 * upper entrance on Phillip. Use the mapped returns to locate each wing. */
function buildECH(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const { minY } = ringTerrainRange(ring, terrain);
  const floor = terrain.heightAt(302.59, 313.94) + terrain.parkingLift;
  const roof = floor + 5.45;
  const panel = new THREE.Color(0xd9dcdc), rib = new THREE.Color(0xb4babc), block = new THREE.Color(0xd3cec2), trim = new THREE.Color(0x7d8488);
  const glass = new THREE.Color(0x516a77), cap = new THREE.Color(0x696d70);
  const volume = (outline: Vec2[], bottom: number, top: number) => {
    // Vertical metal siding above a block base.
    const base = bottom < floor ? floor + 1.05 : bottom;
    if (base > bottom) addRingWalls(buckets.panel, outline, bottom, base, block, 4, 3);
    addRingWalls(buckets.trim, outline, base, top, panel, 4, 3);
    const wall = ensureCCW(outline);
    wall.forEach((a, i) => {
      const c = wall[(i + 1) % wall.length], len = Math.hypot(c[0] - a[0], c[1] - a[1]), count = Math.floor(len / 0.9);
      for (let k = 1; k < count; k++) addWallBand(buckets.trim, a, c, (k / count) - 0.04 / len, (k / count) + 0.04 / len, base, top - 0.1, 0.02, rib);
    });
    addFlatCap(buckets.roof, outline, top, cap, [], true, 10);
    addRoofCoping(buckets.trim, outline, top, 0.23, 0.22, trim);
  };
  volume(ring, minY - 1.2, roof);
  const upper = floor + 8.0;
  volume([[292.47, 332.5], [310.7, 299.07], [327.9, 308.32], [323.2, 317.25],
    [337.8, 325.1], [328.2, 343.1], [310.1, 333.4], [306.8, 340.2]], roof, upper);
  volume([[381.88, 372.17], [398.25, 380.97], [379.6, 415.19], [363.2, 406.4]], roof, upper);

  const bay = (a: Vec2, c: Vec2, t: number, width: number, y: number, height: number, panes: number) => {
    const dx = c[0] - a[0], dn = c[1] - a[1], len = Math.hypot(dx, dn);
    const nx = dn / len, ny = -dx / len;
    const offset = width / (2 * len);
    addWallBand(buckets.glass, a, c, t - offset, t + offset, y, y + height, 0.08, glass, 3, 2);
    for (let i = 0; i <= panes; i++) {
      const f = t - offset + 2 * offset * i / panes;
      addWallBox(buckets.trim, a[0] + dx * f + nx * 0.1, a[1] + dn * f + ny * 0.1,
        nx, ny, y - 0.04, y + height + 0.04, 0.09, 0.13, trim);
    }
  };
  // The Phillip ribbon breaks at the entrance. The opposite wall is solid.
  const frontA: Vec2 = [398.25, 380.97], frontB: Vec2 = [379.6, 415.19];
  const high = terrain.heightAt(389.79, 396.48) + terrain.parkingLift;
  for (const t of [0.2, 0.75]) bay(frontA, frontB, t, 13.8, high + 0.94, 1.84, 7);
  addWallBox(buckets.trim, 390.59, 396.91, 0.88, 0.48, high + 2.94, high + 3.18, 5.6, 2.6, panel);
  // Fine Arts and service walls have individual punched windows.
  for (const t of [0.09, 0.17, 0.26, 0.36, 0.56, 0.65, 0.76, 0.86, 0.95]) {
    bay([310.7, 299.07], [396.57, 345.22], t, 1.85, floor + 1.12, 1.6, 1);
  }
  for (let i = 0; i < 6; i++) bay([313.86, 344], [292.47, 332.5], (i + 0.5) / 6, 1.72, floor + 0.97, 1.94, 1);
  // Red Fine Arts doors under their sign, facing E7.
  {
    const red = new THREE.Color(0xb5272d), face = 0.27, [e, n] = [302.59, 313.94];
    const at = (out: number): Vec2 => [e - 0.886 * out, n - 0.464 * out];
    addWallBox(buckets.trim, ...at(face), -0.886, -0.464, floor, floor + 2.5, 2.1, 0.06, red);
    for (const s of [-0.52, 0.52]) addWallBox(buckets.glass, at(face + 0.04)[0] - 0.464 * s, at(face + 0.04)[1] + 0.886 * s, -0.886, -0.464, floor + 1.25, floor + 2.1, 0.5, 0.05, glass);
    addWallBox(buckets.trim, ...at(face + 0.06), -0.886, -0.464, floor + 0.05, floor + 2.5, 0.05, 0.06, trim);
    addWallBox(buckets.trim, ...at(0.2), -0.886, -0.464, floor + 2.95, floor + 3.5, 3.2, 0.3, red);
  }
  // The dispatch entrance sits between the two overhead bays.
  for (const t of [0.2, 0.81]) {
    const e = 306.8 + 7.06 * t, n = 356.94 - 12.94 * t;
    const y = terrain.heightAt(e, n) + terrain.parkingLift;
    addWallBox(buckets.trim, e, n, -0.878, -0.479, y, y + 3.5, 3.3, 0.22, trim);
    for (let i = 0; i < 6; i++) {
      addWallBox(buckets.panel, e - 0.13, n - 0.07, -0.878, -0.479, y + i * 0.56, y + i * 0.56 + 0.51, 3, 0.11, cap);
    }
  }
}

export interface EastCampusResult {
  group: THREE.Group;
  handledIds: Set<string>;
  handledParkingIds: Set<string>;
  obstacles: Obstacle[];
}

export function buildEastCampusLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  maxAnisotropy = 8,
): EastCampusResult {
  const group = new THREE.Group();
  group.name = "east-campus-landmarks";
  const handledIds = new Set<string>(Object.values(EC_IDS));
  const handledParkingIds = new Set<string>(EC_PARKING_IDS);
  const buckets = makeEastBuckets();

  const bldgMap = new Map<string, Building>();
  for (const b of world.buildings) {
    if (handledIds.has(b.id)) bldgMap.set(b.id, b);
  }

  const ech = bldgMap.get(EC_IDS.ech);
  if (ech) {
    buildECH(ech, buckets, terrain);
    pavement.concretePads.push([
      [313.86, 344], [306.8, 356.94], [298.4, 352.4], [305.46, 339.46],
    ]);
  }

  for (const id of [EC_IDS.ec1, EC_IDS.ec2, EC_IDS.ec4, EC_IDS.ec5]) {
    if (bldgMap.has(id)) buildEastOffice(id, buckets, terrain);
  }

  // Join the two glazed entrance bays across the full recessed terrace.
  const atrium = eastPlans.w43325856.base;
  if (bldgMap.has(EC_IDS.ec1)) {
    pavement.concretePads.push([atrium[10], atrium[11], atrium[12], atrium[9]]);
  }

  if (bldgMap.has(EC_IDS.ec4)) {
    const p = ec4Point;
    pavement.concretePads.push([p(32.7, 0), p(35.7, 3.17), p(41.9, 3.17), p(44.9, 0), p(44.9, -1.6), p(32.7, -1.6)],
      [p(30, 33.2), p(36.45, 33.2), p(36.45, 37.1), p(34.1, 37.1), p(34.1, 40), p(30, 40)]);
  }
  if (bldgMap.has(EC_IDS.ec5)) {
    const p = ec5Point;
    pavement.concretePads.push([p(0.15, 0.15), p(28.35, 0.15), p(28.35, -1.3), p(0.15, -1.3)],
      [p(7.2, 42), p(14.5, 49.1), p(14.6, 50.9), p(12.8, 54.9), p(7, 51.1), p(3, 47.4), p(5.9, 42.5)]);
  }

  const ec3 = bldgMap.get(EC_IDS.ec3);
  if (ec3) {
    buildEC3(ec3, buckets, terrain);
  }

  // Verified OSM entrances & walkway-terminating doorways (flush terrain-seated)
  const ecBuildings = [...bldgMap.values()].filter(b => !(b.id in eastPlans));
  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= EC_MIN_E - 20 && e <= EC_MAX_E + 20 && n >= EC_MIN_N - 20 && n <= EC_MAX_N + 20),
  );
  buildDistrictEntrances(ecBuildings, world, buckets, terrain, nearBuildings.map((b) => b.footprint));

  // Parking lots + curbs + perpendicular stalls + parked cars
  const ecLots = parking.filter((l) => handledParkingIds.has(l.id));
  buildEastParkingLots(ecLots, buckets, pavement, terrain, nearBuildings, 610201, [], new Set([...A02_MARKED_LOTS, ...A03_MARKED_LOTS]));

  const lotColours = [0xd8dce0, 0x3a424c, 0x9c2e2e, 0x6b747e, 0xf0efe9, 0x2c4b6e, 0x22252b, 0xb8b2a6].map(c => new THREE.Color(c));
  const white = new THREE.Color(0xeeeadd), yellow = new THREE.Color(0xedc351), blue = new THREE.Color(0x2f66b0);
  const stripe = (a: Vec2, b: Vec2, color: THREE.Color) =>
    addDrapedStripe(buckets.paint, ...a, ...b, 0.05, terrain, terrain.parkingLift + 0.014, color);
  drawBays(clearBays([...EAST_CAMPUS_ROWS, ...A03_ROWS], pavement, world.buildings), (a, b, half, accessible) =>
    addDrapedStripe(buckets.paint, ...a, ...b, half, terrain, terrain.parkingLift + (accessible ? 0.012 : 0.014), accessible ? blue : white, 3),
    ([e, n], heading, seed) => addCar(buckets.car, e, n, terrain.heightAt(e, n) + terrain.parkingLift + 0.005, heading, lotColours[(seed * 3) % 8]));
  // Short edges around the curve cannot be populated by the straight-row
  // generator. Four radial bays flank a hatched aisle at the terminal walk.
  if (ecLots.some(l => l.id === "w155739099")) {
    for (const a of [0.1, 0.19, 0.28, 0.34, 0.43, 0.52]) stripe(ec5Arc(a, 32), ec5Arc(a, 36.9), yellow);
    for (let i = 0; i < 5; i++) stripe(ec5Arc(0.28, 32.1 + i), ec5Arc(0.34, 32.8 + i), yellow);
  }

  // Lampposts along Phillip St west verge & East Campus internal drives
  const lampSpots: Vec2[] = [
    [388, 355], [372, 392], [352, 430], [332, 468], [312, 505],
    [292, 544], [272, 582], [254, 620], [236, 660], [218, 700],
    [200, 742], [184, 782],
  ];
  buildRoadLampposts(lampSpots, buckets, world.paths, pavement, terrain, nearBuildings, EC_MIN_E, EC_MAX_E, EC_MIN_N, EC_MAX_N);

  // Surveyed Street View trees
  buildSurveyedTrees(EC_TREES, buckets, pavement, terrain, nearBuildings, ecLots, 41200);
  const obstacles = buildA03Courts(buckets, pavement, terrain, nearBuildings, ecLots);

  finalizeEastBuckets(buckets, group, "east-campus", maxAnisotropy);

  // Instanced lawn grass (excluding Terminus & Engineering overlap zones)
  const grass = buildDistrictGrass(
    "east-campus-lawn-grass",
    EC_MIN_E, EC_MAX_E, EC_MIN_N, EC_MAX_N,
    1.05, 811231, world, nearBuildings, ecLots, pavement, terrain,
    (e, n) => {
      // Skip Engineering & Terminus already-grassed zones
      if (e < 320 && n < 455 || inA04(e, n)) return true;
      if (e > 395 && n < 340) return true;
      // Stay west of Phillip St east edge (rough diagonal line)
      if (e > 410 - (n - 305) * 0.42) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds, obstacles };
}
