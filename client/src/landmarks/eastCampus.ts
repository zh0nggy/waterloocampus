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

// UW East Campus + Phillip-to-Railroad corridor north to Columbia St W (10 buildings)
const EC_IDS = {
  ech: "w43250646",
  ec4: "w43325864",
  ec2: "w43325858",
  ec5: "w59036407",
  ec3: "w43325857",
  ec1: "w43325856",
  wiw: "w43325855",
  lakes: "w43325860",
  bldg861: "w43325861",
  fleet: "w133938873",
} as const;

const EC_PARKING_IDS = new Set<string>([
  "w155739097", "w155739099", "w175813660", "w175813661", "w175813662",
  "w219990892", "w421341060", "w421341061", "w421341063", "w466402939",
  "w466402940", "w466402941", "w466402942", "w466402943", "w466402944",
  "w466402945", "w466402946", "w466402947", "w1020484621", "r2089802",
]);

const EC_MIN_E = -30, EC_MAX_E = 415, EC_MIN_N = 305, EC_MAX_N = 860;

/**
 * Street-View-surveyed trees across East Campus (ECH, EC1-EC5, WIW, Lakes, FleetComplete).
 */
const EC_TREES: SurveyedTree[] = [
  // ECH Phillip St front lawn (panos _LCCiZE14eOJkCpYG0vhCg & iE7twf0tDzqz3nGpkvPjrg, 2025-05)
  { e: 374.0, n: 356.0, kind: "broad", h: 10.5, note: "_LCCiZE14eOJkCpYG0vhCg 2025-05" },
  { e: 365.5, n: 382.0, kind: "broad", h: 9.8, note: "iE7twf0tDzqz3nGpkvPjrg 2025-05" },
  { e: 382.0, n: 334.0, kind: "broad", h: 9.2, note: "_LCCiZE14eOJkCpYG0vhCg 2025-05" },
  { e: 356.0, n: 400.5, kind: "broad", h: 8.8, note: "iE7twf0tDzqz3nGpkvPjrg 2025-05" },
  // EC4 east/NE lawn along Phillip St (pano TKdCPDhxtxiVK4X4bFZiNg 2017-07)
  { e: 298.0, n: 478.0, kind: "broad", h: 7.5, note: "TKdCPDhxtxiVK4X4bFZiNg 2017-07" },
  { e: 285.0, n: 505.0, kind: "broad", h: 8.2, note: "TKdCPDhxtxiVK4X4bFZiNg 2017-07" },
  // EC5 curved south plaza spruces & maple (pano -iAgKybGDqLyts8a-nUkgQ 2020-10)
  { e: 162.5, n: 523.0, kind: "spruce", h: 11.2, note: "-iAgKybGDqLyts8a-nUkgQ 2020-10" },
  { e: 171.0, n: 525.5, kind: "spruce", h: 10.4, note: "-iAgKybGDqLyts8a-nUkgQ 2020-10" },
  { e: 179.5, n: 527.0, kind: "spruce", h: 11.6, note: "-iAgKybGDqLyts8a-nUkgQ 2020-10" },
  { e: 193.0, n: 529.0, kind: "young", h: 7.4, note: "-iAgKybGDqLyts8a-nUkgQ 2020-10" },
  { e: 215.5, n: 524.5, kind: "spruce", h: 10.6, note: "-iAgKybGDqLyts8a-nUkgQ 2020-10" },
  { e: 223.0, n: 526.0, kind: "spruce", h: 9.8, note: "-iAgKybGDqLyts8a-nUkgQ 2020-10" },
  // EC2 north lawn trees (pano c2JwYzzNXrgGKvyW5G6sDA 2020-10)
  { e: 151.0, n: 492.0, kind: "broad", h: 7.8, note: "c2JwYzzNXrgGKvyW5G6sDA 2020-10" },
  { e: 165.0, n: 495.0, kind: "young", h: 6.5, note: "c2JwYzzNXrgGKvyW5G6sDA 2020-10" },
  // EC1 Phillip St front pines (pano pfUPbRLsYGXK6CplIumy7g 2025-05)
  { e: 256.5, n: 606.0, kind: "pine", h: 14.2, note: "pfUPbRLsYGXK6CplIumy7g 2025-05" },
  { e: 251.5, n: 616.5, kind: "pine", h: 12.6, note: "pfUPbRLsYGXK6CplIumy7g 2025-05" },
  { e: 238.0, n: 652.0, kind: "broad", h: 9.5, note: "pfUPbRLsYGXK6CplIumy7g 2025-05" },
  // EC3 Columbia St front trees (pano CAoSFkNJSE0wb2dLRUlDQWdJRHE1Y2FUU0E 2018-05)
  { e: 55.0, n: 604.0, kind: "broad", h: 8.8, note: "CAoSFkNJSE0wb2dLRUlDQWdJRHE1Y2FUU0E 2018-05" },
  { e: 72.0, n: 608.0, kind: "broad", h: 9.2, note: "CAoSFkNJSE0wb2dLRUlDQWdJRHE1Y2FUU0E 2018-05" },
  { e: 88.0, n: 612.0, kind: "broad", h: 8.4, note: "CAoSFkNJSE0wb2dLRUlDQWdJRHE1Y2FUU0E 2018-05" },
  // WIW Phillip St spruces & broadleaf (pano QEjMfeTEKW26HbIPcw3JAQ 2025-05)
  { e: 196.5, n: 749.0, kind: "spruce", h: 11.8, note: "QEjMfeTEKW26HbIPcw3JAQ 2025-05" },
  { e: 192.0, n: 757.5, kind: "spruce", h: 11.2, note: "QEjMfeTEKW26HbIPcw3JAQ 2025-05" },
  { e: 204.0, n: 726.0, kind: "broad", h: 9.0, note: "QEjMfeTEKW26HbIPcw3JAQ 2025-05" },
  // Lakes Software north lawn (pano 8w16Jw7Ap7JGYJi1MQ3r9g 2018-10)
  { e: 88.0, n: 744.0, kind: "broad", h: 8.6, note: "8w16Jw7Ap7JGYJi1MQ3r9g 2018-10" },
];

/** ECH has a low service hall between the Fine Arts mezzanine and the
 * upper entrance on Phillip. Use the mapped returns to locate each wing. */
function buildECH(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ring = ensureCCW(b.footprint);
  const { minY } = ringTerrainRange(ring, terrain);
  const floor = terrain.heightAt(302.59, 313.94) + terrain.parkingLift;
  const roof = floor + 5.45;
  const panel = new THREE.Color(0xc9c5b9), trim = new THREE.Color(0x746c61);
  const glass = new THREE.Color(0x516a77), cap = new THREE.Color(0x696d70);
  const volume = (outline: Vec2[], bottom: number, top: number) => {
    addRingWalls(buckets.panel, outline, bottom, top, panel, 4, 3);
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

/** EC1 & EC4 — 2-storey warm-beige precast piers alternating with dark bronze ribbed spandrel bands & ribbon windows. */
function buildEC1orEC4(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const roofY = baseY + 8.6;

  const bronzeSiding = new THREE.Color(0x4f463d);
  const precastCol = new THREE.Color(0xc2b7a0);
  const glassCol = new THREE.Color(0x30383e);
  const roofCol = new THREE.Color(0x6c6e72);

  addRingWalls(buckets.siding, ccw, foundY, roofY, bronzeSiding, 3.5, 3.5);
  addFlatCap(buckets.roof, ccw, roofY, roofCol, b.holes ?? [], true, 10);
  addRoofCoping(buckets.trim, ccw, roofY, 0.35, 0.28, new THREE.Color(0x3a3734));

  // Signature heavy warm-beige precast concrete corner piers at every major vertex
  for (let i = 0; i < ccw.length; i++) {
    const p = ccw[i];
    const prev = ccw[(i - 1 + ccw.length) % ccw.length];
    const next = ccw[(i + 1) % ccw.length];
    const l0 = Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    const l1 = Math.hypot(next[0] - p[0], next[1] - p[1]);
    if (l0 < 4 && l1 < 4) continue;
    buckets.panel.box(p[0], (foundY + roofY + 0.45) * 0.5, -p[1], 2.5, roofY + 0.45 - foundY, 2.5, 0, precastCol, 4, 4);
  }

  // Two continuous dark ribbon window bands + intermediate precast piers on long walls
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 6) continue;
    const nx = dy / len, ny = -dx / len;
    const pad = Math.min(1.5 / len, 0.14);
    // Floor 1 & Floor 2 dark ribbon glazing
    addWallBand(buckets.glass, a, ptB, pad, 1 - pad, baseY + 0.85, baseY + 2.75, 0.06, glassCol, 4.0, 2.2);
    addWallBand(buckets.glass, a, ptB, pad, 1 - pad, baseY + 4.75, baseY + 6.65, 0.06, glassCol, 4.0, 2.2);
    // Mid-wall precast pier if edge >= 22 m
    if (len >= 22) {
      const nPiers = Math.floor(len / 14);
      for (let k = 1; k < nPiers; k++) {
        const t = k / nPiers;
        addWallBox(buckets.panel, a[0] + dx * t + nx * 0.4, a[1] + dy * t + ny * 0.4, nx, ny, foundY, roofY + 0.4, 2.2, 1.1, precastCol);
      }
    }
  }
}

/** EC5 — 4-storey curved-front warm-cream precast piers & fascia + dark bronze spandrel bands & ribbon glazing. */
function buildEC5(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const totalH = 16.0;
  const roofY = baseY + totalH;

  const creamCol = new THREE.Color(0xe4dfd3);
  const bronzeCol = new THREE.Color(0x5c4d41);
  const glassCol = new THREE.Color(0x3a4854);
  const roofCol = new THREE.Color(0x707378);

  addRingWalls(buckets.panel, ccw, foundY, roofY, bronzeCol, 5, 4);
  addFlatCap(buckets.roof, ccw, roofY, roofCol, b.holes ?? [], true, 10);
  addRoofCoping(buckets.panel, ccw, roofY, 1.15, 0.35, creamCol);

  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 3.5) continue;
    const nx = dy / len, ny = -dx / len;
    // White ground-floor base fascia & top cornice band
    addWallBand(buckets.panel, a, ptB, 0, 1, baseY + 2.8, baseY + 4.0, 0.14, creamCol, 6, 2);
    addWallBand(buckets.panel, a, ptB, 0, 1, roofY - 1.1, roofY + 0.1, 0.14, creamCol, 6, 2);
    // 4 floors of continuous ribbon windows
    for (let f = 0; f < 4; f++) {
      const fy0 = baseY + f * 3.9;
      addWallBand(buckets.glass, a, ptB, 0.03, 0.97, fy0 + (f === 0 ? 0.3 : 1.5), fy0 + (f === 0 ? 2.75 : 3.2), 0.07, glassCol, 4.0, 2.0);
    }
    // Vertical cream precast piers every ~14 m
    if (len >= 12) {
      addWallBox(buckets.panel, a[0] + nx * 0.25, a[1] + ny * 0.25, nx, ny, foundY, roofY + 0.2, 2.0, 0.7, creamCol);
    }
  }
}

export interface EastCampusResult {
  group: THREE.Group;
  handledIds: Set<string>;
  handledParkingIds: Set<string>;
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

  const ec1 = bldgMap.get(EC_IDS.ec1);
  if (ec1) buildEC1orEC4(ec1, buckets, terrain);

  const ec4 = bldgMap.get(EC_IDS.ec4);
  if (ec4) buildEC1orEC4(ec4, buckets, terrain);

  const ec5 = bldgMap.get(EC_IDS.ec5);
  if (ec5) buildEC5(ec5, buckets, terrain);

  const ec2 = bldgMap.get(EC_IDS.ec2);
  if (ec2) {
    buildStyledBuilding(ec2.footprint, ec2.holes ?? [], {
      wallBucket: "panel",
      wallColor: 0xc2b89f,
      accentColor: 0xb0a68e,
      trimColor: 0xa89f88,
      glassColor: 0x32383e,
      roofColor: 0x6e7075,
      floors: 4,
      height: 15.2,
      windowStyle: "ribbon",
      penthouse: true,
    }, buckets, terrain);
  }

  const ec3 = bldgMap.get(EC_IDS.ec3);
  if (ec3) {
    buildStyledBuilding(ec3.footprint, ec3.holes ?? [], {
      wallBucket: "panel",
      wallColor: 0xcac6bc,
      accentColor: 0x7c7872,
      trimColor: 0x52565c,
      glassColor: 0x354450,
      roofColor: 0x6c6e72,
      floors: 2,
      height: 8.6,
      windowStyle: "ribbon",
      canopyDir: [0, 1],
    }, buckets, terrain);
  }

  const wiw = bldgMap.get(EC_IDS.wiw);
  if (wiw) {
    buildStyledBuilding(wiw.footprint, wiw.holes ?? [], {
      wallBucket: "panel",
      wallColor: 0xd8d0c1,
      accentColor: 0xc4bca9,
      trimColor: 0x484d52,
      glassColor: 0x32404a,
      roofColor: 0x707276,
      floors: 2,
      height: 8.4,
      windowStyle: "ribbon",
      canopyDir: [1, 0],
    }, buckets, terrain);
  }

  for (const id of [EC_IDS.lakes, EC_IDS.bldg861]) {
    const b = bldgMap.get(id);
    if (!b) continue;
    buildStyledBuilding(b.footprint, b.holes ?? [], {
      wallBucket: "panel",
      wallColor: 0xe3e5e7,
      accentColor: 0x5c6066,
      trimColor: 0x565a60,
      glassColor: 0x3b4954,
      roofColor: 0x74777c,
      floors: 1,
      height: 5.2,
      windowStyle: "retail",
      canopyDir: [0, 1],
    }, buckets, terrain);
  }

  const fleet = bldgMap.get(EC_IDS.fleet);
  if (fleet) {
    buildStyledBuilding(fleet.footprint, fleet.holes ?? [], {
      wallBucket: "panel",
      wallColor: 0xd6d3cb,
      accentColor: 0x565b62,
      trimColor: 0x52565c,
      glassColor: 0x384652,
      roofColor: 0x6e7075,
      floors: 3,
      height: 12.4,
      windowStyle: "ribbon",
      canopyDir: [0, 1],
    }, buckets, terrain);
  }

  // Verified OSM entrances & walkway-terminating doorways (flush terrain-seated)
  const ecBuildings = [...bldgMap.values()];
  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= EC_MIN_E - 20 && e <= EC_MAX_E + 20 && n >= EC_MIN_N - 20 && n <= EC_MAX_N + 20),
  );
  buildDistrictEntrances(ecBuildings, world, buckets, terrain, nearBuildings.map((b) => b.footprint));

  // Parking lots + curbs + perpendicular stalls + parked cars
  const ecLots = parking.filter((l) => handledParkingIds.has(l.id));
  buildEastParkingLots(ecLots, buckets, pavement, terrain, nearBuildings, 610201, 0.36);

  // Lampposts along Phillip St west verge & East Campus internal drives
  const lampSpots: Vec2[] = [
    [388, 355], [372, 392], [352, 430], [332, 468], [312, 505],
    [292, 544], [272, 582], [254, 620], [236, 660], [218, 700],
    [200, 742], [184, 782],
    [220, 460], [175, 495], [140, 520], [195, 585],
  ];
  buildRoadLampposts(lampSpots, buckets, world.paths, pavement, terrain, nearBuildings, EC_MIN_E, EC_MAX_E, EC_MIN_N, EC_MAX_N);

  // Surveyed Street View trees
  buildSurveyedTrees(EC_TREES, buckets, pavement, terrain, nearBuildings, ecLots, 41200);

  finalizeEastBuckets(buckets, group, "east-campus", maxAnisotropy);

  // Instanced lawn grass (excluding Terminus & Engineering overlap zones)
  const grass = buildDistrictGrass(
    "east-campus-lawn-grass",
    EC_MIN_E, EC_MAX_E, EC_MIN_N, EC_MAX_N,
    1.05, 811231, world, nearBuildings, ecLots, pavement, terrain,
    (e, n) => {
      // Skip Engineering & Terminus already-grassed zones
      if (e < 320 && n < 455) return true;
      if (e > 395 && n < 340) return true;
      // Stay west of Phillip St east edge (rough diagonal line)
      if (e > 410 - (n - 305) * 0.42) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
