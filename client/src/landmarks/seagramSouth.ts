import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import { A07_BUILDINGS } from "../a07Plans";
import { A07_LOT_IDS, inA07 } from "../a07Site";
import { inA10 } from "../a10Site";
import { buildA01Frontage, onA01Approach } from "./a01Frontages";
import {
  buildDistrictEntrances,
  buildDistrictGrass,
  buildEastParkingLots,
  buildRoadLampposts,
  buildStyledBuilding,
  buildSurveyedTrees,
  finalizeEastBuckets,
  makeEastBuckets,
  type EastBuckets,
  type SurveyedTree,
} from "./eastShared";

const SS_BLDG_IDS = new Set<string>([
  "w102752691", // WCRI Hammar
  "w102752973", // 12-storey apartment tower
  "w193324865", // The Beckett School
  "w193324874", // Waterloo College Hall
  "w204016364", // 11-storey tan/terracotta tower
  "w421343149", // 18-storey light cream vertical precast tower
  "w638265179", // Low-rise annex
  "w894436106", // Seagram Dr Interlocking rail signal house
]);

const SS_PARKING_IDS = new Set<string>([
  "w102752688", "w145078994", "w145078996", "w145079001", "w145079002", "w145079003",
  "w145079005", "w145079008", "w145079010", "w145079014",
  "w255730901", "w421343147", "w1283507518", "w1332946411",
  "w1533352028", "w1585218833", "r5697038",
]);

const SS_MIN_E = 455, SS_MAX_E = 935, SS_MIN_N = -305, SS_MAX_N = 195;

/** Street-View-surveyed trees along University Ave W south side, Albert St, and Seagram Dr. */
const SS_TREES: SurveyedTree[] = [
  // WCRI Hammar University Ave W front lawn (pano jQVZb3II5wy4WUaNtLbNzQ 2025-05)
  { e: 626.0, n: 184.0, kind: "broad", h: 10.6, note: "jQVZb3II5wy4WUaNtLbNzQ 2025-05" },
  { e: 636.0, n: 187.0, kind: "broad", h: 11.2, note: "jQVZb3II5wy4WUaNtLbNzQ 2025-05" },
  { e: 608.0, n: 172.0, kind: "pine", h: 11.5, note: "jQVZb3II5wy4WUaNtLbNzQ 2025-05" },
  // 200 Univ Ave / Albert St street trees (pano Jo5bl4qFoS_A3b4Bl7g_vg 2025-05)
  { e: 786.0, n: 162.0, kind: "broad", h: 9.8, note: "Jo5bl4qFoS_A3b4Bl7g_vg 2025-05" },
  { e: 814.0, n: 165.0, kind: "broad", h: 9.2, note: "Jo5bl4qFoS_A3b4Bl7g_vg 2025-05" },
  // Beckett School front lawn pines & broadleaf (pano uaqy1R7SqHD7h7s8drSK2w 2025-05)
  { e: 868.0, n: 182.0, kind: "pine", h: 12.2, note: "uaqy1R7SqHD7h7s8drSK2w 2025-05" },
  { e: 878.0, n: 176.0, kind: "pine", h: 11.4, note: "uaqy1R7SqHD7h7s8drSK2w 2025-05" },
  { e: 846.0, n: 175.0, kind: "broad", h: 8.8, note: "uaqy1R7SqHD7h7s8drSK2w 2025-05" },
];

/** WCRI Hammar — 4-storey warm mustard-ochre precast main building (part[1]) + cantilevered dark teal glazed upper bay (part[0]). */
function buildWcriHammar(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const parts = b.parts && b.parts.length > 0 ? b.parts : [{ footprint: b.footprint, height: b.height, minHeight: b.minHeight }];
  for (const part of parts) {
    const minH = part.minHeight ?? 0;
    const topH = part.height ?? 14.8;
    const isCantileverStair = minH > 1.0;
    buildStyledBuilding(part.footprint, [], {
      wallBucket: "panel",
      wallColor: isCantileverStair ? 0x44565a : 0xe1c58f,
      accentColor: 0x3b4d52,
      trimColor: 0x424a4e,
      glassColor: 0x92adc2,
      roofColor: 0x6a6c70,
      floors: isCantileverStair ? 2 : 4,
      height: Math.max(4.0, topH - minH),
      windowStyle: isCantileverStair ? "curtain" : "ribbon",
    }, buckets, terrain, minH);
  }
}

export interface SeagramSouthResult {
  group: THREE.Group;
  handledIds: Set<string>;
  handledParkingIds: Set<string>;
}

export function buildSeagramSouthLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  maxAnisotropy = 8,
): SeagramSouthResult {
  const group = new THREE.Group();
  group.name = "seagram-south-landmarks";
  const handledIds = new Set<string>([...SS_BLDG_IDS].filter(id => !A07_BUILDINGS.has(id)));
  const handledParkingIds = new Set<string>([...SS_PARKING_IDS].filter(id => !A07_LOT_IDS.has(id)));
  const buckets = makeEastBuckets();
  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= SS_MIN_E - 20 && e <= SS_MAX_E + 20 && n >= SS_MIN_N - 20 && n <= SS_MAX_N + 20),
  );
  const neighborRings = nearBuildings.map((b) => b.footprint);
  const districtBuildings: Building[] = [];

  for (const b of world.buildings) {
    if (!handledIds.has(b.id)) continue;
    if (buildA01Frontage(b, buckets, terrain)) continue;
    districtBuildings.push(b);

    if (b.id === "w102752691") {
      buildWcriHammar(b, buckets, terrain);
      continue;
    }

    if (b.id === "w193324865") {
      // The Beckett School — 3-storey warm brown brick
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "brick",
        wallColor: 0x86634b,
        accentColor: 0x4e4a46,
        trimColor: 0x4a4642,
        glassColor: 0x364450,
        roofColor: 0x64666a,
        floors: 3,
        height: 11.4,
        windowStyle: "punched",
        balconies: true,
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w193324874") {
      // Waterloo College Hall — 5-storey red-brick & limestone residence hall
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "brick",
        wallColor: 0x9c5844,
        accentColor: 0xd6cfc0,
        trimColor: 0xd0c8b8,
        glassColor: 0x384a58,
        roofColor: 0x686a6e,
        floors: 5,
        height: 19.5,
        windowStyle: "punched",
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w894436106") {
      // Seagram Dr Interlocking — 1-storey rail signal bungalow
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "siding",
        wallColor: 0x8e9296,
        accentColor: 0x585c62,
        trimColor: 0x585c62,
        glassColor: 0x34424c,
        roofColor: 0x64686e,
        floors: 1,
        height: 4.2,
        windowStyle: "punched",
        minWindowEdge: 99, // Windowless rail signal house
      }, buckets, terrain);
      continue;
    }

    // Seagram annex, DrsiL_-QGNyCjzzrcU5JTg (2025-05). A low hipped roof over split-level brick.
    if (b.id === "w638265179") {
      buildStyledBuilding(b.footprint, [], {
        wallBucket: "brick", wallColor: 0xbe7957, trimColor: 0xf2e6ce,
        glassColor: 0x94afc3, roofColor: 0x806b57, floors: 2, height: 5.4,
        windowStyle: "residential", pitchedRoof: true,
      }, buckets, terrain);
      continue;
    }

  }

  // Verified OSM entrances & walkway-terminating doorways
  buildDistrictEntrances(districtBuildings, world, buckets, terrain, neighborRings);

  // Parking lots in Seagram South
  const ssLots = parking.filter((l) => handledParkingIds.has(l.id));
  buildEastParkingLots(ssLots, buckets, pavement, terrain, nearBuildings, 640511);

  // Lampposts along Seagram Dr & Albert St south of University Ave W
  const lampSpots: Vec2[] = [
    [665, -95], [720, -68], [775, -40], [830, -12], [885, 16],
    [820, 145], [842, 85], [864, 25],
  ];
  buildRoadLampposts(lampSpots.filter(p => !inA07(...p) && !inA10(...p)), buckets, world.paths, pavement, terrain, nearBuildings, SS_MIN_E, SS_MAX_E, SS_MIN_N, SS_MAX_N);

  // Surveyed Street View trees
  buildSurveyedTrees(SS_TREES.filter(({ e, n }) => !inA07(e, n)), buckets, pavement, terrain, nearBuildings, ssLots, 74300);

  finalizeEastBuckets(buckets, group, "seagram-south", maxAnisotropy);

  const grass = buildDistrictGrass(
    "seagram-south-lawn-grass",
    SS_MIN_E, SS_MAX_E, SS_MIN_N, SS_MAX_N,
    1.25, 844561, world, nearBuildings, ssLots, pavement, terrain,
    (e, n) => {
      if (onA01Approach(e, n) || inA07(e, n) || inA10(e, n)) return true;
      // Skip UWP's already-grassed territory (E < 790 && N in [-105, 145])
      if (e < 795 && n > -105 && n < 145) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
