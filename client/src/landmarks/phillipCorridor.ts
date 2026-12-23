import { buildIcon, buildSociety } from "./a06Towers";
import { A06_HOMES } from "../a06Homes";
import { inA04 } from "../a04Site";
import { A07_BUILDINGS } from "../a07Plans";
import { A07_LOT_IDS, inA07 } from "../a07Site";
import { A08_BUILDINGS } from "../a08Plans";
import { inA08 } from "../a08Site";
import { A06_LOTS, ICON_LOT, SOCIETY_LOT } from "../a06Site";
import { buildA06Homes } from "./a06Buildings";
import { buildA06Station } from "./a06Station";
import { buildA06Grounds, inA06Planting, onA06Garden } from "./a06Grounds";
import type { Obstacle } from "../collision";
import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import { buildA01Frontage, onA01Approach } from "./a01Frontages";
import {
  buildA05Streetscape,
  buildRezOneCourtyard,
  buildWcriCourtyard,
  entrancePad,
  onRezOneCourt,
  onWcriBoardwalk,
} from "./a05Buildings";
import { buildClayfieldShelters, buildLesterHome, buildWcriRow, isLesterHome } from "./a05Homes";
import { buildPlaza, PLAZA_UNITS } from "./a05Plaza";
import { buildRearLane } from "./a02Lane";
import { buildA05Forecourt } from "./a05Forecourt";
import { buildA05Streets } from "./a05Street";
import { LESTER_LOTS } from "../a05Site";
import { A05_MARKED_LOTS, buildA05Lots } from "./a05Lots";
import { buildRezOneTower } from "./a05Towers";
import {
  buildDistrictEntrances,
  buildDistrictGrass,
  buildEastParkingLots,
  buildRoadLampposts,
  buildStyledBuilding,
  buildSurveyedTrees,
  finalizeEastBuckets,
  makeEastBuckets,
  type SurveyedTree,
} from "./eastShared";

const PHILLIP_BLDG_IDS = new Set<string>([
  "w43250648", "w43250649", "w133945830", "w133945831", "w133945832", "w133945839",
  "w133945842", "w133945857", "w143670688", "w143670689", "w147349533", "w191973443", "w202840540",
  "w204014203", "w204014205", "w204014207", "w204014209", "w204014211", "w204014212",
  "w219954661", "w219954662", "w219954666", "w219955600", "w219955601", "w219955602",
  "w219956312", "w219956322", "w219956323", "w219956329", "w219956330", "w219956331",
  "w219960305", "w219960306", "w219960307", "w421349146", "w461743253", "w461743254",
  "w466403500", "w553423729", "w553423731", "w553610427", "w553610428", "w553610429",
  "w553610430", "w553610431", "w553610432", "w553610433", "w553610434", "w553610435",
  "w555850418", "w555850419", "w555850420", "w555850421", "w555850422", "w555850423",
  "w555850424", "w556537849", "w565144326", "w675914969", "w718222524", "w718222610",
  "w742358011", "w742358012", "w760268547", "w767464770", "w800167150", "w957225261",
  "w1061535234", "w1286020911", "w1286020912",
]);

const PHILLIP_PARKING_IDS = new Set<string>([
  "w219954673", "w267330447", "w267330457", "w267330463", "w362663477", "w362663478",
  "w362663479", "w406327161", "w406327162", "w406327163", "w421343244", "w466403499",
  "w556551467", "w556551470", ICON_LOT, SOCIETY_LOT, "w627460656", "w627460657", "w767464773",
  "w1206523415", "w1282470747", "w1282470749", "w1282470750", "w1282470751", "w1282470752",
  "w1455699343", "w1455699344",
]);

const REZONE_TOWERS = new Set<string>([
  "w466403500", // Blair House
  "w718222610", // Fergus House
  "w760268547", // Hespeler House
  "w1061535234", // Elora House
]);

const WCRI_STUCCO_BLOCKS = new Set<string>([
  "w133945830", "w133945831", "w133945832", // Kershaw, Clayfield, Carver
]);

const PC_MIN_E = 265, PC_MAX_E = 715, PC_MIN_N = 190, PC_MAX_N = 720;

/** Street-View-surveyed trees along Phillip St, WCRI, Lester St, and Society 145. */
const PHILLIP_TREES: SurveyedTree[] = [
  // Society 145 Columbia St front young street trees (pano W4Pj748hY7LlwHgkzUhH6w 2025-05)
  { e: 360.0, n: 716.0, kind: "young", h: 5.5, note: "W4Pj748hY7LlwHgkzUhH6w 2025-05" },
  { e: 374.0, n: 718.0, kind: "young", h: 5.5, note: "W4Pj748hY7LlwHgkzUhH6w 2025-05" },
  // WCRI Phillip St frontage & central courtyard trees (matching Hanzpo Image 13 & May 2025 Street View)
  { e: 374.0, n: 468.0, kind: "spruce", h: 12.0, note: "tsXAp4fR5bYCZcwZWHLaWg 2025-05" },
  { e: 392.0, n: 444.0, kind: "broad", h: 9.2, note: "tsXAp4fR5bYCZcwZWHLaWg 2025-05" },
  { e: 416.0, n: 422.0, kind: "spruce", h: 11.4, note: "tsXAp4fR5bYCZcwZWHLaWg 2025-05" },
  { e: 432.0, n: 398.0, kind: "broad", h: 8.6, note: "tsXAp4fR5bYCZcwZWHLaWg 2025-05" },
  { e: 421.7, n: 434.1, kind: "broad", h: 12.5, note: "WCRI court, Hanzpo residence planting" },
  { e: 430.6, n: 420.4, kind: "broad", h: 10.4, note: "WCRI court, Hanzpo residence planting" },
  { e: 439.8, n: 412.6, kind: "broad", h: 7, note: "WCRI court, Hanzpo residence planting" },
  { e: 455.0, n: 432.1, kind: "spruce", h: 8, note: "WCRI court, Hanzpo residence planting" },
  { e: 473.4, n: 441.1, kind: "broad", h: 9.6, note: "WCRI court, Hanzpo residence planting" },
  { e: 492.6, n: 448.7, kind: "broad", h: 6.6, note: "WCRI court, Hanzpo residence planting" },
  { e: 504.1, n: 455.9, kind: "broad", h: 9.8, note: "WCRI court, Hanzpo residence planting" },
  { e: 504.7, n: 446.7, kind: "spruce", h: 7.8, note: "WCRI court, Hanzpo residence planting" },
  { e: 467.2, n: 426.7, kind: "broad", h: 7.6, note: "WCRI court, Hanzpo residence planting" },
  { e: 480.8, n: 433.5, kind: "spruce", h: 7.8, note: "WCRI court, Hanzpo residence planting" },
  { e: 498.8, n: 453.5, kind: "spruce", h: 7.8, note: "WCRI court, Hanzpo residence planting" },
  // A3/A4 Phillip St frontage (pano Xq5N6JsLc8isdIOyKH1QuA 2017-07)
  { e: 348.0, n: 536.0, kind: "pine", h: 10.2, note: "Xq5N6JsLc8isdIOyKH1QuA 2017-07" },
  { e: 365.0, n: 512.0, kind: "broad", h: 9.4, note: "Xq5N6JsLc8isdIOyKH1QuA 2017-07" },
  // University's verge carries poles and no trees (May 2025).
  // Lester St west-side street & front-lawn shade trees (south -> north across all 11 properties!)
  { e: 691.5, n: 299.0, kind: "broad", h: 9.2, note: "Lester St 257 front tree" },
  { e: 676.0, n: 329.5, kind: "broad", h: 10.4, note: "Lester St 265 front tree" },
  { e: 662.0, n: 355.0, kind: "broad", h: 9.8, note: "Lester St 271 front tree" },
  { e: 646.5, n: 383.5, kind: "broad", h: 10.6, note: "Lester St 275 front tree" },
  { e: 635.5, n: 403.5, kind: "broad", h: 9.4, note: "Lester St 277 front tree" },
  { e: 625.0, n: 423.5, kind: "broad", h: 10.2, note: "Lester St 281 front tree" },
  { e: 614.0, n: 444.0, kind: "broad", h: 9.6, note: "Lester St 285 front tree" },
  { e: 604.0, n: 382.0, kind: "broad", h: 11.2, note: "oUPATFyAtcrXN-J2umPjMg 2025-05" },
  { e: 598.0, n: 418.0, kind: "broad", h: 10.5, note: "oUPATFyAtcrXN-J2umPjMg 2025-05" },
  { e: 597.5, n: 474.5, kind: "broad", h: 10.0, note: "Lester St 295 front tree" },
  { e: 584.0, n: 499.0, kind: "broad", h: 9.6, note: "Lester St 301 front tree" },
  { e: 582.0, n: 540.0, kind: "young", h: 6.2, note: "SQAaa8bKpKPFu0u158hpsw 2025-05" },
  { e: 575.0, n: 562.0, kind: "young", h: 6.2, note: "SQAaa8bKpKPFu0u158hpsw 2025-05" },
];

export interface PhillipCorridorResult {
  obstacles: Obstacle[];
  group: THREE.Group;
  handledIds: Set<string>;
  handledParkingIds: Set<string>;
}

export function buildPhillipCorridorLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  maxAnisotropy = 8,
): PhillipCorridorResult {
  const group = new THREE.Group();
  group.name = "phillip-corridor-landmarks";
  const handledIds = new Set<string>([...PHILLIP_BLDG_IDS].filter(id => !A07_BUILDINGS.has(id) && !A08_BUILDINGS.has(id)));
  const handledParkingIds = new Set<string>([...[...PHILLIP_PARKING_IDS].filter(id => !A07_LOT_IDS.has(id)), ...Object.keys(LESTER_LOTS), ...Object.keys(A06_LOTS)]);
  const buckets = makeEastBuckets();
  const firstEntryPad = pavement.concretePads.length;

  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= PC_MIN_E - 20 && e <= PC_MAX_E + 20 && n >= PC_MIN_N - 20 && n <= PC_MAX_N + 20),
  );
  const neighborRings = nearBuildings.map((b) => b.footprint);
  const districtBuildings: Building[] = [];
  const obstacles: Obstacle[] = [];

  for (const b of world.buildings) {
    if (!handledIds.has(b.id)) continue;
    if (buildA01Frontage(b, buckets, terrain)) continue;
    if (b.id === "w553423731" || b.id === "w957225261") {
      const build = b.id === "w553423731" ? buildIcon : buildSociety;
      obstacles.push(...build(buckets, pavement, terrain));
      continue;
    }
    if (b.id in A06_HOMES) continue;
    districtBuildings.push(b);

    if (REZONE_TOWERS.has(b.id)) {
      buildRezOneTower(b, buckets, terrain);
      continue;
    }

    if (b.id === "w553423729") {
      // Sage 5 — 8-storey dark charcoal brick + silver retail fascia + recessed balconies
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "brick",
        wallColor: 0x46484b,
        accentColor: 0xd0d3d6,
        trimColor: 0xc8cccf,
        glassColor: 0x354654,
        roofColor: 0x64686e,
        floors: 8,
        height: 29.5,
        windowStyle: "retail",
        balconies: true,
        penthouse: true,
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w143670688") continue; // the fuel canopy, built with its yard

    if (WCRI_STUCCO_BLOCKS.has(b.id)) {
      obstacles.push(...buildWcriRow(b, buckets, terrain));
      continue;
    }

    if (PLAZA_UNITS.has(b.id)) continue;

    if (isLesterHome(b.id)) {
      buildLesterHome(b, buckets, terrain);
      continue;
    }

    // Remaining Phillip/Lester corridor buildings (high-rises, 5-storey Lester student apartments, houses)
    const h = b.height ?? 10.0;
    if (h >= 40) {
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "panel",
        wallColor: 0xc4c6c4,
        accentColor: 0x444a52,
        trimColor: 0x52565c,
        glassColor: 0x384e60,
        roofColor: 0x666a70,
        floors: Math.max(12, Math.round(h / 3.2)),
        height: h,
        windowStyle: "punched",
        balconies: true,
        penthouse: true,
      }, buckets, terrain);
    } else if (h >= 16) {
      // 5-6 storey Lester St student apartments (red brick base + tan stucco upper, seen in fergus_lester pano)
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "panel",
        wallColor: 0xc2b8a4,
        accentColor: 0xa25e44,
        trimColor: 0x5c5852,
        glassColor: 0x364450,
        roofColor: 0x6c6864,
        floors: Math.max(5, Math.round(h / 3.3)),
        height: h,
        windowStyle: "punched",
        balconies: true,
      }, buckets, terrain);
    } else {
      // 2-3 storey residential student houses & low-rise apartments
      const isBrick = (b.id.charCodeAt(b.id.length - 1) % 2) === 0;
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: isBrick ? "brick" : "siding",
        wallColor: isBrick ? 0x98644c : 0xc8c2b4,
        accentColor: 0xdad4c6,
        trimColor: 0x58524c,
        glassColor: 0x384652,
        roofColor: 0x625a54,
        floors: Math.max(2, Math.min(3, Math.round(h / 3.4))),
        height: Math.min(10.2, Math.max(6.8, h)),
        windowStyle: "residential",
        pitchedRoof: true,
      }, buckets, terrain);
    }
  }

  obstacles.push(...buildA06Station(buckets, terrain), ...buildA06Homes(buckets, terrain), ...buildA06Grounds(buckets, pavement, terrain));
  // Rez-One full-size fenced basketball court (REZBB), WCRI courtyard boardwalk/lamps, and A05 green-space streetscape
  obstacles.push(...buildRezOneCourtyard(buckets, terrain, group));
  buildWcriCourtyard(buckets, terrain);
  obstacles.push(...buildClayfieldShelters(buckets, terrain));
  buildPlaza(districtBuildings, buckets, terrain, pavement);
  // Join the foot of each apartment stair to the nearest walk or drive.
  for (const { origin: [e, n], dir: [u, v], half, length } of terrain.a05Steps?.flights.slice(5) ?? []) {
    if (e < 560 && n > 380 && !inA04(e, n) && !inA08(e, n)) entrancePad(pavement, e + length * u, n + length * v, u, v, half);
  }
  buildA05Streetscape(buckets, pavement, terrain);
  buildA05Streets(buckets, world, terrain);
  obstacles.push(...buildA05Forecourt(buckets, terrain), ...buildRearLane(buckets, terrain));

  // Verified OSM entrances & walkway-terminating doorways (skip the open fuel canopy)
  buildDistrictEntrances(districtBuildings.filter(b =>
    b.id !== "w143670688" && !isLesterHome(b.id) && !REZONE_TOWERS.has(b.id) &&
    !WCRI_STUCCO_BLOCKS.has(b.id) && !PLAZA_UNITS.has(b.id)), world, buckets, terrain, neighborRings);

  // Reserve the full width of the new approaches in the parking rows.
  const pcLots = parking.filter((l) => handledParkingIds.has(l.id));
  buildEastParkingLots(pcLots, buckets, pavement, terrain, nearBuildings, 620307,
    pavement.concretePads.slice(firstEntryPad), new Set([...A05_MARKED_LOTS, ...Object.keys(A06_LOTS), ICON_LOT, SOCIETY_LOT]));
  obstacles.push(...buildA05Lots(buckets, pavement, terrain, nearBuildings));

  // Lampposts along Phillip St east verge, Lester St, and University Ave W
  const lampSpots: Vec2[] = [
    [438, 305], [412, 355], [386, 405], [360, 455], [334, 505], [308, 555], [282, 605], [262, 655],
    [625, 250], [608, 305], [592, 360], [576, 415], [560, 470], [544, 525], [528, 580],
    [545, 198], [595, 212], [645, 226],
  ];
  buildRoadLampposts(lampSpots.filter(p => !inA07(...p) && !inA08(...p)), buckets, world.paths, pavement, terrain, nearBuildings, PC_MIN_E, PC_MAX_E, PC_MIN_N, PC_MAX_N);

  // Surveyed Street View trees
  buildSurveyedTrees(PHILLIP_TREES.filter(({ e, n }) => !onWcriBoardwalk(e, n) && !onRezOneCourt(e, n) && !inA06Planting(e, n) && !inA07(e, n) && !inA08(e, n)), buckets, pavement, terrain, nearBuildings, pcLots, 52100);

  finalizeEastBuckets(buckets, group, "phillip-corridor", maxAnisotropy);

  const grass = buildDistrictGrass(
    "phillip-corridor-lawn-grass",
    PC_MIN_E, PC_MAX_E, PC_MIN_N, PC_MAX_N,
    1.15, 822341, world, nearBuildings, pcLots, pavement, terrain,
    (e, n) => {
      if (onA01Approach(e, n) || inA07(e, n) || inA08(e, n)) return true;
      if (onRezOneCourt(e, n) || onA06Garden(e, n)) return true;
      if (onWcriBoardwalk(e, n)) return true;
      // Stay east of Phillip St west verge (don't overlap East Campus / Plaza / Engineering)
      if (e < 410 - (n - 305) * 0.42) return true;
      if (e < 530 && n < 290) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds, obstacles };
}
