import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import {
  addFlatCap,
  addRingWalls,
  addRoofCoping,
  addWallBand,
  addWallBox,
  buildDistrictEntrances,
  buildDistrictGrass,
  buildEastParkingLots,
  buildGasStationCanopy,
  buildRoadLampposts,
  buildStyledBuilding,
  buildSurveyedTrees,
  ensureCCW,
  finalizeEastBuckets,
  makeEastBuckets,
  ringTerrainRange,
  type EastBuckets,
  type SurveyedTree,
} from "./eastShared";

const PHILLIP_BLDG_IDS = new Set<string>([
  "w43250648", "w43250649", "w133945830", "w133945831", "w133945832", "w133945839",
  "w133945842", "w133945857", "w143670688", "w143670689", "w147349533", "w191973443",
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
  "w556551467", "w556551470", "w627460651", "w627460656", "w627460657", "w767464773",
  "w1206523415", "w1282470747", "w1282470749", "w1282470750", "w1282470751", "w1282470752",
  "w1455699343", "w1455699344",
]);

const REZONE_TOWERS = new Set<string>([
  "w466403500", // Blair House
  "w718222610", // Fergus House
  "w760268547", // Hespeler House
  "w1061535234", // Elora House
]);

const WCRI_BRICK_BLOCKS = new Set<string>([
  "w43250648", "w43250649", "w742358011", "w742358012", // A1-A4
]);

const WCRI_STUCCO_BLOCKS = new Set<string>([
  "w133945830", "w133945831", "w133945832", // Kershaw, Clayfield, Carver
]);

const EAST_PLAZA_RETAIL = new Set<string>([
  "w147349533", "w553610427", "w553610428", "w553610429", "w553610430",
  "w553610431", "w553610432", "w553610433", "w553610434", "w553610435",
  "w555850418", "w555850419", "w555850420", "w555850421", "w555850422",
  "w555850423", "w555850424", "w800167150", "w1286020911", "w1286020912",
]);

const PC_MIN_E = 265, PC_MAX_E = 715, PC_MIN_N = 190, PC_MAX_N = 720;

/** Street-View-surveyed trees along Phillip St, WCRI, Lester St, and Society 145. */
const PHILLIP_TREES: SurveyedTree[] = [
  // Society 145 Columbia St front young street trees (pano W4Pj748hY7LlwHgkzUhH6w 2025-05)
  { e: 360.0, n: 716.0, kind: "young", h: 5.5, note: "W4Pj748hY7LlwHgkzUhH6w 2025-05" },
  { e: 374.0, n: 718.0, kind: "young", h: 5.5, note: "W4Pj748hY7LlwHgkzUhH6w 2025-05" },
  // WCRI Phillip St frontage spruces & broadleaf (pano tsXAp4fR5bYCZcwZWHLaWg 2025-05)
  { e: 374.0, n: 468.0, kind: "spruce", h: 12.0, note: "tsXAp4fR5bYCZcwZWHLaWg 2025-05" },
  { e: 392.0, n: 444.0, kind: "broad", h: 9.2, note: "tsXAp4fR5bYCZcwZWHLaWg 2025-05" },
  { e: 416.0, n: 422.0, kind: "spruce", h: 11.4, note: "tsXAp4fR5bYCZcwZWHLaWg 2025-05" },
  { e: 432.0, n: 398.0, kind: "broad", h: 8.6, note: "tsXAp4fR5bYCZcwZWHLaWg 2025-05" },
  // A3/A4 Phillip St frontage (pano Xq5N6JsLc8isdIOyKH1QuA 2017-07)
  { e: 348.0, n: 536.0, kind: "pine", h: 10.2, note: "Xq5N6JsLc8isdIOyKH1QuA 2017-07" },
  { e: 365.0, n: 512.0, kind: "broad", h: 9.4, note: "Xq5N6JsLc8isdIOyKH1QuA 2017-07" },
  // Lester St trees near Fergus House & Sage 5 (panos oUPATFyAtcrXN-J2umPjMg & SQAaa8bKpKPFu0u158hpsw 2025-05)
  { e: 604.0, n: 382.0, kind: "broad", h: 11.2, note: "oUPATFyAtcrXN-J2umPjMg 2025-05" },
  { e: 598.0, n: 418.0, kind: "broad", h: 10.5, note: "oUPATFyAtcrXN-J2umPjMg 2025-05" },
  { e: 582.0, n: 540.0, kind: "young", h: 6.2, note: "SQAaa8bKpKPFu0u158hpsw 2025-05" },
  { e: 575.0, n: 562.0, kind: "young", h: 6.2, note: "SQAaa8bKpKPFu0u158hpsw 2025-05" },
];

/** Icon (w553423731) — 4-storey charcoal brick & glass podium + twin 25-storey off-white vertical pier & dark glass towers. */
function buildIcon(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const parts = b.parts && b.parts.length > 0 ? b.parts : [{ footprint: b.footprint, height: b.height, minHeight: b.minHeight }];
  const pierCol = new THREE.Color(0xdfdcd2);
  for (const part of parts) {
    const h = part.height ?? b.height ?? 16;
    const minH = part.minHeight ?? 0;
    const isTower = h > 30;
    if (isTower) {
      buildStyledBuilding(part.footprint, [], {
        wallBucket: "panel",
        wallColor: 0x353b42,
        accentColor: 0xdfdcd2,
        trimColor: 0xdfdcd2,
        glassColor: 0x2f4050,
        roofColor: 0x5c6066,
        floors: Math.max(12, Math.round((h - minH) / 3.2)),
        height: h - minH,
        windowStyle: "curtain",
        penthouse: true,
      }, buckets, terrain, minH);
      // Icon's signature vertical off-white precast concrete piers running full height of both towers
      const ccw = ensureCCW(part.footprint);
      const { maxY } = ringTerrainRange(ccw, terrain);
      const y0 = maxY + 0.04 + Math.max(minH, 16);
      const y1 = maxY + 0.04 + h;
      for (let i = 0; i < ccw.length; i++) {
        const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
        const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
        const len = Math.hypot(dx, dy);
        if (len < 6) continue;
        const nx = dy / len, ny = -dx / len;
        const nPiers = Math.max(2, Math.floor(len / 4.2));
        for (let k = 0; k <= nPiers; k++) {
          const t = k / nPiers;
          addWallBox(buckets.panel, a[0] + dx * t + nx * 0.22, a[1] + dy * t + ny * 0.22, nx, ny, y0, y1, 0.82, 0.44, pierCol);
        }
      }
    } else {
      buildStyledBuilding(part.footprint, [], {
        wallBucket: "brick",
        wallColor: 0x35383c, // Dark charcoal brick podium
        accentColor: 0xe6e4de, // Crisp white retail canopy band
        trimColor: 0xe2e0da,
        glassColor: 0x344858,
        roofColor: 0x62666c,
        floors: Math.max(2, Math.round((h - minH) / 3.6)),
        height: Math.max(12, h - minH),
        windowStyle: "retail",
      }, buckets, terrain, minH);
    }
  }
}

/** Rez-One High-Rises (Blair, Elora, Fergus, Hespeler) — warm cedar 2-storey podium + charcoal band + light warm-gray tower. */
function buildRezOneTower(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const totalH = Math.max(66, b.height ?? 78);
  const podiumTop = baseY + 7.2;
  const bandTop = baseY + 13.5;
  const roofY = baseY + totalH;

  const cedarCol = new THREE.Color(0xa86432);
  const charcoalCol = new THREE.Color(0x3e4348);
  const shaftCol = new THREE.Color(0xbab8ae);
  const glassCol = new THREE.Color(0x3c5264);
  const trimCol = new THREE.Color(0x888a86);
  const roofCol = new THREE.Color(0x686c72);

  // 2-storey cedar wood-clad retail podium
  addRingWalls(buckets.siding, ccw, foundY, podiumTop, cedarCol, 4, 3);
  // 2-storey dark charcoal transition band
  addRingWalls(buckets.panel, ccw, podiumTop, bandTop, charcoalCol, 5, 4);
  // Main tower shaft
  addRingWalls(buckets.panel, ccw, bandTop, roofY, shaftCol, 5, 4);
  addFlatCap(buckets.roof, ccw, roofY, roofCol, b.holes ?? [], true, 10);
  addRoofCoping(buckets.trim, ccw, roofY, 0.55, 0.35, trimCol);

  // Storefront glass on podium + punched residential windows up the tower + glassy crown
  const shaftFloors = Math.max(14, Math.round((roofY - bandTop) / 3.1));
  const flH = (roofY - bandTop) / shaftFloors;

  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 5) continue;
    const pad = Math.min(0.8 / len, 0.08);
    // Ground floor retail glass + 2nd floor continuous glass ribbon
    addWallBand(buckets.glass, a, ptB, pad, 1 - pad, baseY + 0.3, baseY + 3.2, 0.07, glassCol, 3.5, 3.0);
    addWallBand(buckets.glass, a, ptB, pad, 1 - pad, baseY + 4.1, baseY + 6.4, 0.07, glassCol, 3.5, 2.4);
    // Charcoal band glazing
    addWallBand(buckets.glass, a, ptB, pad, 1 - pad, podiumTop + 0.8, bandTop - 0.8, 0.07, glassCol, 3.5, 3.0);
    // Regular punched windows on the shaft
    const bayCount = Math.max(1, Math.floor((len - 1.6) / 3.6));
    const baySpan = (len - 1.6) / bayCount;
    for (let f = 0; f < shaftFloors; f++) {
      const fy0 = bandTop + f * flH;
      const isCrown = f >= shaftFloors - 2;
      if (isCrown) {
        addWallBand(buckets.glass, a, ptB, pad, 1 - pad, fy0 + 0.4, fy0 + flH - 0.35, 0.07, glassCol, 3.5, 2.5);
      } else {
        for (let k = 0; k < bayCount; k++) {
          const u0 = (0.8 + k * baySpan + 0.55) / len;
          const u1 = (0.8 + (k + 1) * baySpan - 0.55) / len;
          if (u1 <= u0) continue;
          addWallBand(buckets.glass, a, ptB, u0, u1, fy0 + 0.85, fy0 + flH - 0.55, 0.06, glassCol, 2.4, 2.0);
        }
      }
    }
  }
}

export interface PhillipCorridorResult {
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
  const handledIds = new Set<string>(PHILLIP_BLDG_IDS);
  const handledParkingIds = new Set<string>(PHILLIP_PARKING_IDS);
  const buckets = makeEastBuckets();

  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= PC_MIN_E - 20 && e <= PC_MAX_E + 20 && n >= PC_MIN_N - 20 && n <= PC_MAX_N + 20),
  );
  const neighborRings = nearBuildings.map((b) => b.footprint);
  const districtBuildings: Building[] = [];

  for (const b of world.buildings) {
    if (!handledIds.has(b.id)) continue;
    districtBuildings.push(b);

    if (b.id === "w553423731") {
      buildIcon(b, buckets, terrain);
      continue;
    }

    if (b.id === "w957225261") {
      // Society 145 — 23-storey dark charcoal brick & black-mullion glass tower (OSM had 10 m)
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "brick",
        wallColor: 0x42464c,
        accentColor: 0x222528,
        trimColor: 0x26292e,
        glassColor: 0x303c48,
        roofColor: 0x585c62,
        floors: 23,
        height: 74.0,
        windowStyle: "curtain",
        penthouse: true,
      }, buckets, terrain);
      continue;
    }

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

    if (b.id === "w718222524") {
      // WCRI Fenwick — 10-storey modern light-gray & charcoal apartment tower
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "panel",
        wallColor: 0xc2c4c0,
        accentColor: 0x4a4e54,
        trimColor: 0x50545a,
        glassColor: 0x384a58,
        roofColor: 0x6a6e74,
        floors: 10,
        height: 35.0,
        windowStyle: "punched",
        balconies: true,
        penthouse: true,
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w143670688") {
      // Esso Gas Station open fuel canopy at SE corner of Columbia St W & Phillip St (pano wUO9Jfw0iGjfxg5sDJgb6A 2025-05)
      buildGasStationCanopy(b.footprint, buckets, terrain, "esso");
      continue;
    }

    if (b.id === "w143670689") {
      // Tim Hortons / Esso retail building (1-storey warm cream/tan brick with dark brown cornice & red accent)
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "brick",
        wallColor: 0xb69c84,
        accentColor: 0x8e2824,
        trimColor: 0x4c3a30,
        glassColor: 0x384b5c,
        roofColor: 0x6a6c70,
        floors: 1,
        height: 4.8,
        windowStyle: "retail",
      }, buckets, terrain);
      continue;
    }

    if (WCRI_BRICK_BLOCKS.has(b.id)) {
      // WCRI A1-A4 — 4-storey warm brown-red brick residences
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "brick",
        wallColor: 0x98664e,
        accentColor: 0xd0c6b4,
        trimColor: 0x564e48,
        glassColor: 0x384652,
        roofColor: 0x6c6864,
        floors: 4,
        height: 14.4,
        windowStyle: "punched",
      }, buckets, terrain);
      continue;
    }

    if (WCRI_STUCCO_BLOCKS.has(b.id)) {
      // WCRI Kershaw, Clayfield, Carver — warm cream stucco over brick with pitched roofs
      const floors = b.id === "w133945831" ? 3 : 4;
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "panel",
        wallColor: 0xd8d0bc,
        accentColor: 0x8e6048,
        trimColor: 0x685a4e,
        glassColor: 0x384650,
        roofColor: 0x6e6258,
        floors,
        height: floors * 3.3,
        windowStyle: "residential",
        pitchedRoof: true,
      }, buckets, terrain);
      continue;
    }

    if (EAST_PLAZA_RETAIL.has(b.id)) {
      // University Shops Plaza East (Mel's Diner, Burger King, Waterloo Central, Gol's, Machi Machi, etc.)
      // Street View confirmed 1-storey warm tan brick with brown-shingle pitched roofs!
      const isBK = b.id === "w553610435";
      const isSupermkt = b.id === "w555850424";
      const isMachi = b.id === "w147349533" || b.id === "w1286020912";
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "brick",
        wallColor: 0x9c826c,
        accentColor: isBK ? 0xc2382c : isSupermkt ? 0x356498 : isMachi ? 0x2c2f34 : 0xd8d2c6,
        trimColor: 0xd4cec2,
        glassColor: 0x384d5e,
        roofColor: 0x766656,
        floors: 1,
        height: 4.3,
        windowStyle: "retail",
        pitchedRoof: true,
      }, buckets, terrain, 0, neighborRings);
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

  // Verified OSM entrances & walkway-terminating doorways (skip open Esso canopy)
  buildDistrictEntrances(districtBuildings.filter((b) => b.id !== "w143670688"), world, buckets, terrain, neighborRings);

  // All 26 parking lots in Phillip Corridor & East Plaza
  const pcLots = parking.filter((l) => handledParkingIds.has(l.id));
  buildEastParkingLots(pcLots, buckets, pavement, terrain, nearBuildings, 620307, 0.42);

  // Lampposts along Phillip St east verge, Lester St, and University Ave W
  const lampSpots: Vec2[] = [
    [438, 305], [412, 355], [386, 405], [360, 455], [334, 505], [308, 555], [282, 605], [262, 655],
    [625, 250], [608, 305], [592, 360], [576, 415], [560, 470], [544, 525], [528, 580],
    [545, 198], [595, 212], [645, 226],
  ];
  buildRoadLampposts(lampSpots, buckets, world.paths, pavement, terrain, nearBuildings, PC_MIN_E, PC_MAX_E, PC_MIN_N, PC_MAX_N);

  // Surveyed Street View trees
  buildSurveyedTrees(PHILLIP_TREES, buckets, pavement, terrain, nearBuildings, pcLots, 52100);

  finalizeEastBuckets(buckets, group, "phillip-corridor", maxAnisotropy);

  const grass = buildDistrictGrass(
    "phillip-corridor-lawn-grass",
    PC_MIN_E, PC_MAX_E, PC_MIN_N, PC_MAX_N,
    1.15, 822341, world, nearBuildings, pcLots, pavement, terrain,
    (e, n) => {
      // Stay east of Phillip St west verge (don't overlap East Campus / Plaza / Engineering)
      if (e < 410 - (n - 305) * 0.42) return true;
      if (e < 530 && n < 290) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
