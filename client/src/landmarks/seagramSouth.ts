import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import {
  addFlatCap,
  addRingWalls,
  addRoofCoping,
  addWallBand,
  buildDistrictEntrances,
  buildDistrictGrass,
  buildEastParkingLots,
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

const SS_BLDG_IDS = new Set<string>([
  "w102752691", // WCRI Hammar
  "w102752973", // 12-storey apartment tower
  "w151955106", // KW Granite Club
  "w193324865", // The Beckett School
  "w193324874", // Waterloo College Hall
  "w204016364", // 11-storey tan/terracotta tower
  "w421343149", // 18-storey light cream vertical precast tower
  "w638265179", // Low-rise annex
  "w709513133", // South residential/park building
  "w724631730", // South residential/park building
  "w894436106", // Seagram Dr Interlocking rail signal house
]);

const SS_PARKING_IDS = new Set<string>([
  "w102752688", "w145078994", "w145078996", "w145079001", "w145079002", "w145079003",
  "w145079005", "w145079008", "w145079010", "w145079014", "w147359887", "w147359888",
  "w255730901", "w421343147", "w709513125", "w1139709019", "w1283507518", "w1332946411",
  "w1533352028", "w1585218833", "r5697038",
]);

const SS_MIN_E = 455, SS_MAX_E = 935, SS_MIN_N = -305, SS_MAX_N = 195;

/**
 * Waterloo Park Baseball Diamonds 3 & 4 (south of KW Granite Club, east of ION LRT),
 * measured directly from Google Maps satellite (`08_seagramSouth_sat_overlay.png`) and
 * floodlight poles confirmed in May 2025 Street View (`a0PMHxZgMF31Xlv-8Jo28g`).
 */
const SS_BASEBALL_DIAMONDS: {
  homeE: number;
  homeN: number;
  dirE: number;
  dirN: number;
  infieldR: number;
  outfieldR: number;
  note: string;
}[] = [
  { homeE: 896.0, homeN: -96.0, dirE: -0.52, dirN: -0.854, infieldR: 30.0, outfieldR: 62.0, note: "Waterloo Park Baseball Diamond 4 (north, satellite z17 2026)" },
  { homeE: 836.0, homeN: -222.0, dirE: 0.14, dirN: 0.990, infieldR: 31.0, outfieldR: 66.0, note: "Waterloo Park Baseball Diamond 3 (south, satellite z17 2026)" },
];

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
  // KW Granite Club front lawn along Seagram Dr (pano LLGMXi78NiwA-XEJG0wbuQ 2018-10)
  { e: 876.0, n: -12.0, kind: "broad", h: 10.2, note: "LLGMXi78NiwA-XEJG0wbuQ 2018-10" },
  { e: 862.0, n: -8.0, kind: "broad", h: 9.4, note: "LLGMXi78NiwA-XEJG0wbuQ 2018-10" },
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
      wallColor: isCantileverStair ? 0x3b4d52 : 0xc8ab76,
      accentColor: 0x3b4d52,
      trimColor: 0x424a4e,
      glassColor: 0x3b5262,
      roofColor: 0x6a6c70,
      floors: isCantileverStair ? 2 : 4,
      height: Math.max(4.0, topH - minH),
      windowStyle: isCantileverStair ? "curtain" : "ribbon",
    }, buckets, terrain, minH);
  }
}

/** KW Granite Club — 1-storey light warm-gray concrete block curling rink (mostly blank rink walls). */
function buildGraniteClub(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const roofY = baseY + 5.6;

  const blockCol = new THREE.Color(0xc4bfb4);
  const trimCol = new THREE.Color(0x5a5d60);
  const roofCol = new THREE.Color(0x74777c);
  const glassCol = new THREE.Color(0x364450);

  addRingWalls(buckets.panel, ccw, foundY, roofY, blockCol, 5, 3);
  addFlatCap(buckets.roof, ccw, roofY, roofCol, b.holes ?? [], true, 10);
  addRoofCoping(buckets.trim, ccw, roofY, 0.35, 0.28, trimCol);

  // Small entrance glazing on north-facing Seagram Dr side only
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 10) continue;
    const ny = -dx / len;
    if (ny > 0.5) {
      addWallBand(buckets.glass, a, ptB, 0.12, 0.38, baseY + 0.4, baseY + 3.0, 0.06, glassCol, 3.0, 2.6);
      break;
    }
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
  const handledIds = new Set<string>(SS_BLDG_IDS);
  const handledParkingIds = new Set<string>(SS_PARKING_IDS);
  const buckets = makeEastBuckets();
  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= SS_MIN_E - 20 && e <= SS_MAX_E + 20 && n >= SS_MIN_N - 20 && n <= SS_MAX_N + 20),
  );
  const neighborRings = nearBuildings.map((b) => b.footprint);
  const districtBuildings: Building[] = [];

  for (const b of world.buildings) {
    if (!handledIds.has(b.id)) continue;
    districtBuildings.push(b);

    if (b.id === "w102752691") {
      buildWcriHammar(b, buckets, terrain);
      continue;
    }

    if (b.id === "w151955106") {
      buildGraniteClub(b, buckets, terrain);
      continue;
    }

    if (b.id === "w204016364") {
      // 11-storey tan/sandstone brick & precast tower with terracotta-red accent bays
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "brick",
        wallColor: 0xc2ab8e,
        accentColor: 0x9c4234,
        trimColor: 0xc8bfa8,
        glassColor: 0x384856,
        roofColor: 0x6a6c70,
        floors: 12,
        height: 42.8,
        windowStyle: "punched",
        penthouse: true,
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w421343149") {
      // 18-storey light cream-beige vertical precast concrete tower with dark glass strips
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "panel",
        wallColor: 0xd8d4c6,
        accentColor: 0xb24a34,
        trimColor: 0x484d52,
        glassColor: 0x30404e,
        roofColor: 0x64686e,
        floors: 19,
        height: 68.0,
        windowStyle: "curtain",
        penthouse: true,
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w102752973") {
      // 12-storey light warm-gray apartment tower with balconies
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "panel",
        wallColor: 0xcac8c0,
        accentColor: 0x50545a,
        trimColor: 0x60646a,
        glassColor: 0x384a58,
        roofColor: 0x686c70,
        floors: 13,
        height: 45.0,
        windowStyle: "punched",
        balconies: true,
        penthouse: true,
      }, buckets, terrain);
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

    // Remaining low-rise buildings (w638265179, w709513133, w724631730)
    const h = b.height ?? 8.6;
    buildStyledBuilding(b.footprint, b.holes ?? [], {
      wallBucket: "brick",
      wallColor: 0x946a52,
      accentColor: 0xd4cec2,
      trimColor: 0x5c5852,
      glassColor: 0x384652,
      roofColor: 0x625a54,
      floors: Math.max(2, Math.round(h / 3.5)),
      height: h,
      windowStyle: "residential",
      pitchedRoof: true,
    }, buckets, terrain);
  }

  // Verified OSM entrances & walkway-terminating doorways
  buildDistrictEntrances(districtBuildings, world, buckets, terrain, neighborRings);

  // Waterloo Park Baseball Diamonds 3 & 4 (clay infields, groomed grass outfields, foul lines, backstops, floodlights)
  const dirtCol = new THREE.Color(0xc8a982);
  const turfCol = new THREE.Color(0x558443);
  const chalkCol = new THREE.Color(0xf0efe8);
  const poleCol = new THREE.Color(0x565c62);
  const lampHeadCol = new THREE.Color(0xdce2e8);
  const fencePostCol = new THREE.Color(0x3a4046);
  for (const dm of SS_BASEBALL_DIAMONDS) {
    const yawC = Math.atan2(dm.dirN, dm.dirE);
    const polarPt = (r: number, dAng: number): Vec2 => [
      dm.homeE + Math.cos(yawC + dAng) * r,
      dm.homeN + Math.sin(yawC + dAng) * r,
    ];
    const emitSector = (r0: number, r1: number, angHalf: number, col: THREE.Color, yOff: number, radSteps: number, angSteps: number) => {
      for (let ir = 0; ir < radSteps; ir++) {
        const ra = r0 + ((r1 - r0) * ir) / radSteps;
        const rb = r0 + ((r1 - r0) * (ir + 1)) / radSteps;
        for (let ia = 0; ia < angSteps; ia++) {
          const a0 = -angHalf + ((2 * angHalf) * ia) / angSteps;
          const a1 = -angHalf + ((2 * angHalf) * (ia + 1)) / angSteps;
          const p00 = polarPt(ra, a0), p10 = polarPt(rb, a0);
          const p11 = polarPt(rb, a1), p01 = polarPt(ra, a1);
          buckets.roof.quad(
            [p00[0], terrain.heightAt(p00[0], p00[1]) + yOff, -p00[1]],
            [p10[0], terrain.heightAt(p10[0], p10[1]) + yOff, -p10[1]],
            [p11[0], terrain.heightAt(p11[0], p11[1]) + yOff, -p11[1]],
            [p01[0], terrain.heightAt(p01[0], p01[1]) + yOff, -p01[1]],
            col,
          );
        }
      }
    };
    emitSector(0.4, dm.infieldR, Math.PI * 0.255, dirtCol, 0.14, 10, 14);
    emitSector(dm.infieldR - 0.5, dm.outfieldR, Math.PI * 0.25, turfCol, 0.11, 10, 16);
    // Home plate dirt circle & terrain-draped foul chalk lines (hugging sloped terrain with zero dips)
    for (const side of [-1, 1]) {
      const steps = 28;
      const lineAng = yawC + side * Math.PI * 0.248;
      const px = -Math.sin(lineAng) * 0.08, pn = Math.cos(lineAng) * 0.08;
      for (let k = 0; k < steps; k++) {
        const ra = (dm.outfieldR * k) / steps, rb = (dm.outfieldR * (k + 1)) / steps;
        const p0 = polarPt(ra, side * Math.PI * 0.248), p1 = polarPt(rb, side * Math.PI * 0.248);
        const a0: Vec2 = [p0[0] - px, p0[1] - pn], b0: Vec2 = [p0[0] + px, p0[1] + pn];
        const b1: Vec2 = [p1[0] + px, p1[1] + pn], a1: Vec2 = [p1[0] - px, p1[1] - pn];
        let y0 = terrain.heightAt(a0[0], a0[1]) + 0.17;
        let y1 = terrain.heightAt(b0[0], b0[1]) + 0.17;
        let y2 = terrain.heightAt(b1[0], b1[1]) + 0.17;
        let y3 = terrain.heightAt(a1[0], a1[1]) + 0.17;
        const mx = (p0[0] + p1[0]) * 0.5, mn = (p0[1] + p1[1]) * 0.5;
        const sag = terrain.heightAt(mx, mn) + 0.17 - (y0 + y1 + y2 + y3) * 0.25;
        if (sag > 0.001) { y0 += sag; y1 += sag; y2 += sag; y3 += sag; }
        buckets.paint.quad([a0[0], y0, -a0[1]], [b0[0], y1, -b0[1]], [b1[0], y2, -b1[1]], [a1[0], y3, -a1[1]], chalkCol);
      }
    }
    // Curved backstop fence behind home plate
    for (let k = 0; k <= 6; k++) {
      const ang = Math.PI + (-0.52 + (k / 6) * 1.04);
      const [pe, pn] = polarPt(6.5, ang);
      const py = terrain.heightAt(pe, pn);
      buckets.trim.prism(pe, pn, py - 0.2, py + 4.4, 0.08, 0.08, 5, fencePostCol);
    }
    // 4 tall stadium floodlight poles (visible in May 2025 Street View a0PMHxZgMF31Xlv-8Jo28g)
    for (const [rPole, angPole] of [[14, -1.05], [14, 1.05], [dm.outfieldR + 2.5, -0.38], [dm.outfieldR + 2.5, 0.38]] as [number, number][]) {
      const [pe, pn] = polarPt(rPole, angPole);
      const py = terrain.heightAt(pe, pn);
      buckets.trim.prism(pe, pn, py - 0.4, py + 16.0, 0.20, 0.11, 6, poleCol);
      buckets.panel.box(pe, py + 16.1, -pn, 2.5, 0.65, 0.38, yawC, lampHeadCol, 2, 1);
    }
  }

  // All 21 parking lots in Seagram South
  const ssLots = parking.filter((l) => handledParkingIds.has(l.id));
  buildEastParkingLots(ssLots, buckets, pavement, terrain, nearBuildings, 640511, 0.36);

  // Lampposts along Seagram Dr & Albert St south of University Ave W
  const lampSpots: Vec2[] = [
    [665, -95], [720, -68], [775, -40], [830, -12], [885, 16],
    [820, 145], [842, 85], [864, 25],
  ];
  buildRoadLampposts(lampSpots, buckets, world.paths, pavement, terrain, nearBuildings, SS_MIN_E, SS_MAX_E, SS_MIN_N, SS_MAX_N);

  // Surveyed Street View trees
  buildSurveyedTrees(SS_TREES, buckets, pavement, terrain, nearBuildings, ssLots, 74300);

  finalizeEastBuckets(buckets, group, "seagram-south", maxAnisotropy);

  const grass = buildDistrictGrass(
    "seagram-south-lawn-grass",
    SS_MIN_E, SS_MAX_E, SS_MIN_N, SS_MAX_N,
    1.25, 844561, world, nearBuildings, ssLots, pavement, terrain,
    (e, n) => {
      // Skip UWP's already-grassed territory (E < 790 && N in [-105, 145])
      if (e < 795 && n > -105 && n < 145) return true;
      // Clear of Waterloo Park Baseball Diamonds 3 & 4
      for (const dm of SS_BASEBALL_DIAMONDS) {
        const dx = e - dm.homeE, dn = n - dm.homeN;
        const r = Math.hypot(dx, dn);
        if (r < 14.0) return true;
        if (r <= dm.outfieldR + 5.0 && (dx * dm.dirE + dn * dm.dirN) / Math.max(r, 1e-4) >= 0.55) return true;
      }
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
