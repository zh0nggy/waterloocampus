import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import type { Obstacle } from "../collision";
import { Terrain } from "../terrain";
import { inA14 } from "../a14Site";
import { isInColleges } from "./colleges";
import { isInColumbiaNorth } from "./columbiaNorth";
import { isInWestResidences } from "./westResidences";
import {
  buildDistrictEntrances,
  buildDistrictGrass,
  buildEastParkingLots,
  buildSurveyedTrees,
  finalizeEastBuckets,
  makeEastBuckets,
  ringCentroid,
  type SurveyedTree,
  type TreeKind,
} from "./eastShared";
import {
  NW_NORTH_BUILDING_IDS,
  NW_NORTH_SKIP_ENTRANCE_IDS,
  NW_NORTH_SUPPRESSED_IDS,
  buildRingRoadCoreNW,
} from "./ringRoadCoreNW";
import {
  SE_BUILDING_IDS,
  SE_SKIP_ENTRANCE_IDS,
  SE_SUPPRESSED_IDS,
  buildRingRoadCoreSE,
} from "./ringRoadCoreSE";
import { isInRingRoadCore, type NeighborVolume } from "./ringRoadCoreShared";
import { buildCoreDetails } from "./ringRoadDetails";
import { buildCoreFurniture } from "./ringRoadFurniture";
import { RING_ROAD_CORE_SAT_TREES } from "./ringRoadCoreTrees";

export { isInRingRoadCore } from "./ringRoadCoreShared";

/**
 * Ring Road Core Campus District — completes 100% of the University of Waterloo Main Campus
 * inside and around Ring Road (all 53 remaining buildings + all 23 remaining parking lots):
 *   - Zone 1 (NW Athletics, Health & Student Life): University Club, PAC (+ south stairs),
 *     LHI, AHS Expansion, BMH, SLC (+ SLC–PAC Expansion & MC skybridge), and Skén:nen Tsi
 *     Nón:we Tewaya’taróroks (Indigenous Outdoor Gathering Space pavilion & circular plaza).
 *   - Zone 2 (North Math, DC & Services): ERC, M3 (+ M3–MC skybridge), CSB (+ iconic 42 m
 *     UW steam smokestack), GSC, Commissary, MC (+ 4 corner towers & QNC skybridge),
 *     Davis Centre (19-part rose-beige & teal steel postmodern icon w/ curved skylights),
 *     and ION LRT Interlocking bungalow.
 *   - Zone 3 (Central Science & QNC): QNC (diagrid glass + slate base + amber west strip),
 *     B2, STC (+ NH skybridge), B1 (+ white-framed glass Greenhouse/Conservatory), C2, ESC,
 *     EIT (cream precast overhang + golden brick), Physics, and Peter Russell Rock Garden.
 *   - Zone 4 (South Arts, Env & Library): Needles Hall (+ modern Expansion & stairs),
 *     Dana Porter Library (39 m brutalist Sugar Cube + arched white colonnade + south plaza),
 *     Modern Languages, EV3 (LEED charcoal/louver/terracotta/lime-green cantilevered over EV2),
 *     EV2, EV1 (+ skylight), PAS, Arts Lecture Hall, Hagey Hall (+ fly-tower & SAF Hub),
 *     Tatham Centre, Graduate House (19th-c. Ontario farmhouse), and South Campus Hall.
 *   - Zone 5 (East Core Engineering): E3 (skipping part[0] E5–E3 Overpass built in engineering.ts),
 *     E2, RCH (curved brick drum + rooftop cylindrical skylight), DWE, CPH, and the iconic
 *     CPH–University Ave W Enclosed Pedestrian Overpass.
 */

const ALL_CORE_BUILDING_IDS = new Set<string>([
  ...NW_NORTH_BUILDING_IDS,
  ...SE_BUILDING_IDS,
]);

const ALL_SUPPRESSED_IDS = new Set<string>([
  ...NW_NORTH_SUPPRESSED_IDS,
  ...SE_SUPPRESSED_IDS,
]);

const ALL_SKIP_ENTRANCE_IDS = new Set<string>([
  ...NW_NORTH_SKIP_ENTRANCE_IDS,
  ...SE_SKIP_ENTRANCE_IDS,
]);

const TREE_KINDS: TreeKind[] = ["pine", "spruce", "columnar", "broad", "young"];

// The quarter round Engineering 2 is planted with its own courts.
const CORE_TREES: SurveyedTree[] = RING_ROAD_CORE_SAT_TREES.filter(([e, n]) => !inA14(e, n)).map(([e, n, k, h]) => ({
  e,
  n,
  kind: TREE_KINDS[k] ?? "broad",
  h,
  note: "Google Maps Satellite 2026 Ring Road Core",
}));

export interface RingRoadCoreResult {
  group: THREE.Group;
  obstacles: Obstacle[];
  handledIds: Set<string>;
  handledParkingIds: Set<string>;
}

export function buildRingRoadCoreLandmarks(
  world: WorldData,
  unclaimedLots: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain = Terrain.flat(),
  maxAnisotropy = 8,
): RingRoadCoreResult {
  const group = new THREE.Group();
  group.name = "ringRoadCore-landmarks";

  const handledIds = new Set<string>();
  const handledParkingIds = new Set<string>();
  const buckets = makeEastBuckets();

  const districtBuildings: Building[] = [];
  const nearBldgs: Building[] = [];
  const allNeighborRings: Vec2[][] = [];
  const allNeighborVols: NeighborVolume[] = [];

  for (const b of world.buildings) {
    if (ALL_CORE_BUILDING_IDS.has(b.id)) {
      handledIds.add(b.id);
      if (!ALL_SUPPRESSED_IDS.has(b.id)) {
        districtBuildings.push(b);
        nearBldgs.push(b);
      }
    } else {
      const [ce, cn] = ringCentroid(b.footprint);
      if (ce >= -460 && ce <= 450 && cn >= -490 && cn <= 560) {
        allNeighborRings.push(b.footprint);
        allNeighborVols.push({ ring: b.footprint, minH: 0, topH: b.height ?? 10.0 });
        nearBldgs.push(b);
      }
    }
  }

  // Include core buildings as 3D neighbor volumes (with real heights so lower buildings never mask elevated cantilevers)
  for (const b of districtBuildings) {
    allNeighborRings.push(b.footprint);
    allNeighborVols.push({ ring: b.footprint, minH: 0, topH: b.height ?? 10.0 });
  }

  // 1. Zones 1 & 2 (NW Athletics/Health/SLC + North Math/DC/Central Services)
  buildRingRoadCoreNW(districtBuildings, allNeighborVols, buckets, terrain);

  // 2. Zones 3, 4 & 5 (Central Science/QNC + South Arts/Env/DP/SCH + East Core Engineering + CPH Overpass)
  buildRingRoadCoreSE(districtBuildings, allNeighborVols, buckets, terrain);
  buildCoreDetails(buckets, terrain);

  // 3. Verified ground-level building entrances on non-bridge/non-shelter core buildings
  const entranceBuildings = districtBuildings.filter((b) => !ALL_SKIP_ENTRANCE_IDS.has(b.id));
  buildDistrictEntrances(entranceBuildings, world, buckets, terrain, allNeighborRings);

  // 4. All remaining unclaimed parking lots inside/around Ring Road (Lots R, M, N, Q, H, A, etc.)
  const coreLots: ParkingLot[] = [];
  for (const lot of unclaimedLots) {
    const [ce, cn] = ringCentroid(lot.footprint);
    if (isInRingRoadCore(ce, cn, 35)) {
      coreLots.push(lot);
      handledParkingIds.add(lot.id);
    }
  }
  buildEastParkingLots(coreLots, buckets, pavement, terrain, nearBldgs, 4109);

  // 5. All 433 Google-Maps-satellite-verified trees inside Ring Road Core
  const trunks: Vec2[] = [];
  buildSurveyedTrees(CORE_TREES, buckets, pavement, terrain, nearBldgs, coreLots, 8821, trunks);
  const obstacles: Obstacle[] = [];
  const furniture = buildCoreFurniture(world, nearBldgs, pavement, terrain, buckets, trunks, obstacles);

  // 6. Finalize merged architectural/parking/tree meshes
  finalizeEastBuckets(buckets, group, "ring-road-core", maxAnisotropy);

  // 7. Instanced lawn grass across open Ring Road Core greens (BMH Green, Grad House Green,
  //    Arts Quad, Engineering Quad, Ring Road verges), strictly clear of paved plazas,
  //    Indigenous Gathering Space, Rock Garden, buildings, lots, paths, and neighboring districts.
  const fCell = 16;
  const fMinX = Math.floor(-415 / fCell), fMaxX = Math.floor(370 / fCell);
  const fMinY = Math.floor(-460 / fCell), fMaxY = Math.floor(520 / fCell);
  const fCols = fMaxX - fMinX + 1, fRows = fMaxY - fMinY + 1;
  const furnGrid: (number[] | undefined)[] = new Array(fCols * fRows);
  for (let i = 0; i < furniture.length; i++) {
    const [fx, fy, fr] = furniture[i];
    const pad = fr + 0.25;
    const c0 = Math.max(0, Math.floor((fx - pad) / fCell) - fMinX);
    const c1 = Math.min(fCols - 1, Math.floor((fx + pad) / fCell) - fMinX);
    const r0 = Math.max(0, Math.floor((fy - pad) / fCell) - fMinY);
    const r1 = Math.min(fRows - 1, Math.floor((fy + pad) / fCell) - fMinY);
    for (let gy = r0; gy <= r1; gy++) {
      const row = gy * fCols;
      for (let gx = c0; gx <= c1; gx++) {
        let list = furnGrid[row + gx];
        if (!list) { list = []; furnGrid[row + gx] = list; }
        list.push(fx, fy, pad * pad);
      }
    }
  }
  const grass = buildDistrictGrass(
    "ring-road-core-grass",
    -415, 370, -460, 520,
    2.6,
    9941,
    world,
    nearBldgs,
    coreLots,
    pavement,
    terrain,
    (e, n) => {
      if (!isInRingRoadCore(e, n, 0) || inA14(e, n)) return true;
      // Avoid double-grass inside adjacent already-built districts
      if (isInColleges(e, n, 0) || isInWestResidences(e, n, 0) || isInColumbiaNorth(e, n, 0)) return true;
      // Keep Indigenous Outdoor Gathering Space circular paved plaza clear
      if ((e + 165.6) ** 2 + (n - 242.5) ** 2 < 16.5 ** 2) return true;
      // Keep Dana Porter Library paved concrete south plaza clear
      if (e >= 16 && e <= 88 && n >= -160 && n <= -102) return true;
      // Keep Peter Russell Rock Garden crushed-stone display plaza clear
      if (e >= -42 && e <= -10 && n >= 112 && n <= 146) return true;
      const gx = Math.floor(e / fCell) - fMinX, gy = Math.floor(n / fCell) - fMinY;
      if (gx >= 0 && gx < fCols && gy >= 0 && gy < fRows) {
        const list = furnGrid[gy * fCols + gx];
        if (list) {
          for (let i = 0; i < list.length; i += 3) {
            const dx = list[i] - e, dy = list[i + 1] - n;
            if (dx * dx + dy * dy < list[i + 2]) return true;
          }
        }
      }
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds, obstacles };
}
