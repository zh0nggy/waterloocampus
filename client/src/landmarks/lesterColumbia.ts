import { inA04 } from "../a04Site";
import { A07_BUILDINGS } from "../a07Plans";
import { A07_LOT_IDS, inA07 } from "../a07Site";
import { A08_BUILDINGS } from "../a08Plans";
import { A08_LOT_IDS, inA08 } from "../a08Site";
import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import { buildA01Frontage, onA01Approach } from "./a01Frontages";
import {
  buildDistrictGrass,
  buildEastParkingLots,
  buildRoadLampposts,
  finalizeEastBuckets,
  makeEastBuckets,
} from "./eastShared";

const LC_BLDG_IDS = new Set<string>([
  "w140247907", "w157491219", "w204016365", "w219960301",
  "w219960302", "w219960303", "w219960304", "w767464772",
]);

const LC_PARKING_IDS = new Set<string>([
  "w309843460", "w556537851", "w556541571",
]);

const LC_MIN_E = 240, LC_MAX_E = 935, LC_MIN_N = 195, LC_MAX_N = 875;

interface LesterColumbiaResult {
  group: THREE.Group;
  handledIds: Set<string>;
  handledParkingIds: Set<string>;
}

export function buildLesterColumbiaLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  maxAnisotropy = 8,
): LesterColumbiaResult {
  const group = new THREE.Group();
  group.name = "lester-columbia-landmarks";
  const handledIds = new Set<string>([...LC_BLDG_IDS].filter(id => !A07_BUILDINGS.has(id) && !A08_BUILDINGS.has(id)));
  const handledParkingIds = new Set<string>([...LC_PARKING_IDS].filter(id => !A07_LOT_IDS.has(id) && !A08_LOT_IDS.has(id)));
  const buckets = makeEastBuckets();
  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= LC_MIN_E - 20 && e <= LC_MAX_E + 20 && n >= LC_MIN_N - 20 && n <= LC_MAX_N + 20),
  );

  for (const b of world.buildings) {
    if (!handledIds.has(b.id)) continue;
    buildA01Frontage(b, buckets, terrain);
  }

  // Parking lots in Lester-Columbia
  const lcLots = parking.filter((l) => handledParkingIds.has(l.id));
  buildEastParkingLots(lcLots, buckets, pavement, terrain, nearBuildings, 630409);

  // Lampposts along Columbia St W outside A07/A08
  const lampSpots: Vec2[] = [
    [320, 825], [400, 815],
  ];
  buildRoadLampposts(lampSpots.filter(p => !inA07(...p) && !inA08(...p)), buckets, world.paths, pavement, terrain, nearBuildings, LC_MIN_E, LC_MAX_E, LC_MIN_N, LC_MAX_N);

  finalizeEastBuckets(buckets, group, "lester-columbia", maxAnisotropy);

  const grass = buildDistrictGrass(
    "lester-columbia-lawn-grass",
    LC_MIN_E, LC_MAX_E, LC_MIN_N, LC_MAX_N,
    1.35, 833451, world, nearBuildings, lcLots, pavement, terrain,
    (e, n) => {
      if (onA01Approach(e, n) || inA04(e, n) || inA07(e, n) || inA08(e, n)) return true;
      // Avoid overlapping Phillip Corridor & East Campus grass
      if (e < 645 && n < 715) return true;
      if (e < 715 && n < 310) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
