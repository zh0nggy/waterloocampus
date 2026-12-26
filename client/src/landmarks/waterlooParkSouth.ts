import * as THREE from "three";
import type { ParkingLot, Vec2, WorldData } from "@wc/shared";
import { MASK_ALL_PATHS, type PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import { hasA11Lamps, inA11 } from "../a11Site";
import { inA09 } from "../a09Site";
import { WP_SAT_TREES } from "./waterlooParkTrees";
import { inA10 } from "../a10Site";
import { hasA12Lamps, inA12 } from "../a12Site";
import {
  buildDistrictGrass,
  buildEastParkingLots,
  buildRoadLampposts,
  buildSurveyedTrees,
  finalizeEastBuckets,
  makeEastBuckets,
  type EastBuckets,
  type SurveyedTree,
} from "./eastShared";

/**
 * District south of University Ave W and west of the ION LRT / Waterloo Spur railroad:
 * - Waterloo Park West (Laurel Creek footbridges, crushed-stone trails, Service Centre, Servery,
 *   Picnic Shelter, Gazebo West, Splash Pad washroom & shade canopies)
 * - Father David Bauer Dr & Westmount Rd N (Waterloo Memorial Recreation Complex, Community Pavilion
 *   & skybridge, 139 Father David Bauer Dr, townhouses, EMS / Old Fire Station #2, Westmount/Westcourt residences)
 */

const WPS_PARKING_IDS = new Set<string>([
  "w87329207",   // Gazebo West / Picnic Shelter pull-off lot
]);

const WPS_MIN_E = 110, WPS_MAX_E = 940, WPS_MIN_N = -835, WPS_MAX_N = 20;

/**
 * Street-View-verified pedestrian footbridges crossing Laurel Creek in Waterloo Park West.
 * Coordinates match OSM bridge ways w34732723, w34732726, w1244773175, w824034889.
 * Visual style verified from 2026-10 panos:
 * - CAoSHENJQUJJaEJBenhCVTd1Mlo1ZnZtUUgtV3k5a2g. (west creek bridge, stone abutments + dark brown corten railings)
 * - CAoSHENJQUJJaERWQThBdzFCWnZxTnBIZTVlX0trMW4. (east creek bridge, concrete deck + arched corten truss railings)
 */
const WP_CREEK_BRIDGES: {
  a: Vec2;
  b: Vec2;
  width: number;
  arched: boolean;
  note: string;
}[] = [
  { a: [449.9, -424.2], b: [461.9, -441.3], width: 3.1, arched: true, note: "w34732723 pano CAoSHENJQUJJaEJBenhCVTd1Mlo1ZnZtUUgtV3k5a2g. 2026-10" },
  { a: [600.1, -380.3], b: [593.1, -394.1], width: 3.0, arched: true, note: "w34732726 pano CAoSHENJQUJJaERWQThBdzFCWnZxTnBIZTVlX0trMW4. 2026-10" },
];

/**
 * Limestone armour-stone boulders lining the Waterloo Park south park drive near Gazebo West & Servery
 * (verified on 2026-10 panos CAoSHENJQUJJaERDeXdDMEVQZjlFWDJlc3FKa3R1S18. & CAoSHENJQUJJaERBU2NXLTVWT2tBUXI0WFpSYXU5UUI.).
 */
export const WP_ARMOUR_BOULDERS: Vec2[] = [
  // On the verge south of the drive, clear of its curb
  [415.7, -645.9], [422.3, -642.8], [429.1, -640.8], [436.4, -639.6], [444.3, -639.1], [452.2, -638.6], [457.2, -638.4],
  [418, -650], [427, -646], [436, -645], [447.4, -643.4],
  [478, -626], [488, -622],
  // Along the lane south of the bays by the dog run
  [372.4, -716.6], [370.8, -721], [369.1, -725.4], [367, -729.8],
];

/**
 * Street-View and satellite surveyed trees across NRB/Seagram, Waterloo Park West, and Father David Bauer Dr.
 */
export const WPS_TREES: SurveyedTree[] = [
  // Seagram Dr north lawn & NRB frontage (panos 5beC-MMkPg20Vnjl_zl0Rw & 0xUVYPL-5rB9E-9oB5Hptg, 2025-05)
  { e: 378, n: -206, kind: "pine", h: 14.5, note: "5beC-MMkPg20Vnjl_zl0Rw 2025-05" },
  { e: 392, n: -210, kind: "pine", h: 13.8, note: "5beC-MMkPg20Vnjl_zl0Rw 2025-05" },
  { e: 416, n: -212, kind: "broad", h: 9.8, note: "5beC-MMkPg20Vnjl_zl0Rw 2025-05" },
  { e: 432, n: -215, kind: "pine", h: 14.0, note: "5beC-MMkPg20Vnjl_zl0Rw 2025-05" },
  { e: 446, n: -218, kind: "pine", h: 14.8, note: "5beC-MMkPg20Vnjl_zl0Rw 2025-05" },
  { e: 556, n: -215, kind: "broad", h: 12.2, note: "0xUVYPL-5rB9E-9oB5Hptg 2025-05" },
  { e: 572, n: -206, kind: "broad", h: 11.4, note: "0xUVYPL-5rB9E-9oB5Hptg 2025-05" },
  { e: 586, n: -195, kind: "broad", h: 11.8, note: "0xUVYPL-5rB9E-9oB5Hptg 2025-05" },
  { e: 598, n: -183, kind: "broad", h: 12.6, note: "0xUVYPL-5rB9E-9oB5Hptg 2025-05" },
  // NRB University Ave W front boulevard trees (NRB template & pano vFo5y4_qqGb4WIQFlD5-dg 2025-05)
  { e: 406, n: -48, kind: "broad", h: 10.5, note: "NRB front boulevard" },
  { e: 418, n: -66, kind: "broad", h: 9.4, note: "NRB front boulevard" },
  { e: 432, n: -76, kind: "broad", h: 10.2, note: "NRB front boulevard" },
  { e: 468, n: -78, kind: "broad", h: 10.8, note: "NRB south lawn" },
  { e: 492, n: -78, kind: "broad", h: 11.2, note: "NRB SE lawn" },
  // Waterloo Park West — Laurel Creek riparian & central trail groves (panos 2026-10)
  { e: 468, n: -420, kind: "broad", h: 13.5, note: "CAoSHENJQUJJaEJBenhCVTd1Mlo1ZnZtUUgtV3k5a2g. 2026-10" },
  { e: 484, n: -434, kind: "broad", h: 12.2, note: "CAoSHENJQUJJaEJBenhCVTd1Mlo1ZnZtUUgtV3k5a2g. 2026-10" },
  { e: 514, n: -444, kind: "broad", h: 12.8, note: "CAoSHENJQUJJaEFzQTBuUllkTEFCWFF6Uy01UHlyaUY. 2026-10" },
  { e: 536, n: -424, kind: "broad", h: 13.0, note: "CAoSHENJQUJJaEFPM212d0RfTkxSakd6OUg5NVZCdHE. 2026-10" },
  { e: 548, n: -418, kind: "pine", h: 15.0, note: "CAoSHENJQUJJaEFPM212d0RfTkxSakd6OUg5NVZCdHE. 2026-10" },
  { e: 558, n: -422, kind: "spruce", h: 14.2, note: "CAoSHENJQUJJaEFPM212d0RfTkxSakd6OUg5NVZCdHE. 2026-10" },
  { e: 576, n: -390, kind: "broad", h: 13.4, note: "CAoSHENJQUJJaEFPM212d0RfTkxSakd6OUg5NVZCdHE. 2026-10" },
  { e: 590, n: -375, kind: "broad", h: 14.0, note: "CAoSHENJQUJJaERWQThBdzFCWnZxTnBIZTVlX0trMW4. 2026-10" },
  { e: 614, n: -362, kind: "broad", h: 13.2, note: "CAoSHENJQUJJaERWQThBdzFCWnZxTnBIZTVlX0trMW4. 2026-10" },
  { e: 515, n: -345, kind: "broad", h: 14.0, note: "Waterloo Park north woods satellite" },
  { e: 545, n: -325, kind: "broad", h: 13.5, note: "CAoSHENJQUJJaEI0d25vSURERHFtM2lnRkxhWXhYRnc. 2026-10" },
  { e: 580, n: -338, kind: "broad", h: 14.5, note: "Waterloo Park north woods satellite" },
  { e: 472, n: -368, kind: "broad", h: 13.8, note: "Waterloo Park north woods satellite" },
  { e: 424, n: -418, kind: "broad", h: 13.2, note: "Laurel Creek bank satellite" },
  { e: 372, n: -446, kind: "broad", h: 14.0, note: "Laurel Creek bank satellite" },
  { e: 325, n: -468, kind: "broad", h: 13.6, note: "Laurel Creek bank satellite" },
  { e: 274, n: -492, kind: "broad", h: 13.0, note: "d8AGT0Dr7A1tC4VX5zaVvQ 2025-05" },
  { e: 238, n: -514, kind: "broad", h: 12.4, note: "d8AGT0Dr7A1tC4VX5zaVvQ 2025-05" },
  { e: 256, n: -568, kind: "broad", h: 14.2, note: "Waterloo Park SW woods satellite" },
  { e: 292, n: -608, kind: "broad", h: 13.8, note: "Waterloo Park SW woods satellite" },
  { e: 332, n: -628, kind: "spruce", h: 13.0, note: "CAoSF0NJSE0wb2dLRUlDQWdJRHF6WlczeXdF 2015-05" },
  { e: 368, n: -612, kind: "broad", h: 12.6, note: "CAoSF0NJSE0wb2dLRUlDQWdJRHF6WlczeXdF 2015-05" },
  // Gazebo West, Picnic Shelter, Servery, Service Centre & Splash Pad trees (panos 2026-10)
  { e: 446, n: -644, kind: "broad", h: 10.6, note: "CAoSHENJQUJJaERDeXdDMEVQZjlFWDJlc3FKa3R1S18. 2026-10" },
  { e: 466, n: -640, kind: "broad", h: 11.2, note: "CAoSHENJQUJJaERDeXdDMEVQZjlFWDJlc3FKa3R1S18. 2026-10" },
  { e: 498, n: -606, kind: "broad", h: 12.0, note: "CAoSF0NJSE0wb2dLRUlDQWdJRHF6YWptOHdF 2015-05" },
  { e: 538, n: -598, kind: "pine", h: 13.5, note: "CAoSF0NJSE0wb2dLRUlDQWdJRHF6YWptOHdF 2015-05" },
  { e: 554, n: -536, kind: "broad", h: 12.4, note: "CAoSHENJQUJJaERBU2NXLTVWT2tBUXI0WFpSYXU5UUI. 2026-10" },
  { e: 576, n: -532, kind: "spruce", h: 11.5, note: "CAoSHENJQUJJaERBU2NXLTVWT2tBUXI0WFpSYXU5UUI. 2026-10" },
  { e: 590, n: -556, kind: "broad", h: 11.8, note: "CAoSHENJQUJJaERBU2NXLTVWT2tBUXI0WFpSYXU5UUI. 2026-10" },
  { e: 632, n: -536, kind: "spruce", h: 12.8, note: "w3wmSVT7eAQQtMIuR7o9MQ 2023-08" },
  { e: 672, n: -538, kind: "spruce", h: 13.0, note: "w3wmSVT7eAQQtMIuR7o9MQ 2023-08" },
  { e: 742, n: -552, kind: "broad", h: 8.6, note: "CAoSHENJQUJJaENJRm9WMEo1LTZES3NUVU1xTTI3TmE. 2026-10" },
  { e: 766, n: -512, kind: "young", h: 5.2, note: "CAoSHENJQUJJaEFLSi1RTS10akxsOEYzejRYQzgwNG8. 2026-10" },
  { e: 756, n: -516, kind: "young", h: 5.0, note: "CAoSHENJQUJJaEFLSi1RTS10akxsOEYzejRYQzgwNG8. 2026-10" },
  { e: 786, n: -544, kind: "broad", h: 7.4, note: "CAoSHENJQUJJaEJyWEs2ekFiZFNMVTZlOUw3Y2c1bno. 2026-10" },
  // Father David Bauer Dr, WMRC, 139 FDB, Terraces, Westmount Rd N (panos 2025-05 / 2025-07)
  { e: 822, n: -626, kind: "broad", h: 11.2, note: "u_viteFKwI4VLHfIj6DUCQ 2025-05" },
  { e: 794, n: -632, kind: "broad", h: 10.8, note: "dvege3-2M6Srq1CzfgyDwQ 2025-07" },
  { e: 820, n: -726, kind: "spruce", h: 14.5, note: "CAoSFkNJSE0wb2dLRUlDQWdJRHF2ZV9mTmc. 2017-07" },
  { e: 814, n: -724, kind: "spruce", h: 13.8, note: "CAoSFkNJSE0wb2dLRUlDQWdJRHF2ZV9mTmc. 2017-07" },
  { e: 640, n: -654, kind: "spruce", h: 12.6, note: "0BmBTTz7hDPCRS95BVPvmg 2025-07" },
  { e: 618, n: -662, kind: "broad", h: 10.4, note: "0BmBTTz7hDPCRS95BVPvmg 2025-07" },
  { e: 522, n: -732, kind: "spruce", h: 13.2, note: "4Ew3FQ1n5GokDFUreWC7iw 2025-07" },
  { e: 512, n: -738, kind: "spruce", h: 11.4, note: "4Ew3FQ1n5GokDFUreWC7iw 2025-07" },
  { e: 184, n: -736, kind: "broad", h: 10.8, note: "2DwlutT9YgMCv7YcD1YFrg 2025-07" },
  { e: 126, n: -764, kind: "broad", h: 12.8, note: "Jzo2Mogzn9CP360j8nLtSw 2025-07" },
  { e: 142, n: -776, kind: "broad", h: 12.2, note: "Jzo2Mogzn9CP360j8nLtSw 2025-07" },
];

// ---------- 3. Waterloo Park creek footbridges & armour-stone boulders ----------
function buildWaterlooParkFeatures(buckets: EastBuckets, terrain: Terrain): void {
  // 1. Pedestrian footbridges over Laurel Creek (verified on 2026-10 Street View)
  const deckCol = new THREE.Color(0xc5c0b6);    // brushed concrete/timber bridge deck
  const abutCol = new THREE.Color(0x9a968e);    // stone wingwall abutments
  const cortenCol = new THREE.Color(0x5e3c2c);  // weathered dark brown corten-steel truss railings

  // Helper to push a 3D beam (box) between any two 3D points (visible from all sides, zero backface culling!)
  const addBeam3D = (
    acc: typeof buckets.trim,
    p0: [number, number, number],
    p1: [number, number, number],
    w: number,
    h: number,
    col: THREE.Color,
  ): void => {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
    const hLen = Math.hypot(dx, dz);
    if (hLen < 0.02) return;
    const rx = (-dz / hLen) * (w * 0.5);
    const rz = (dx / hLen) * (w * 0.5);
    const hy = h * 0.5;
    const a0: [number, number, number] = [p0[0] - rx, p0[1] - hy, p0[2] - rz];
    const a1: [number, number, number] = [p0[0] + rx, p0[1] - hy, p0[2] + rz];
    const a2: [number, number, number] = [p0[0] + rx, p0[1] + hy, p0[2] + rz];
    const a3: [number, number, number] = [p0[0] - rx, p0[1] + hy, p0[2] - rz];
    const b0: [number, number, number] = [p1[0] - rx, p1[1] - hy, p1[2] - rz];
    const b1: [number, number, number] = [p1[0] + rx, p1[1] - hy, p1[2] + rz];
    const b2: [number, number, number] = [p1[0] + rx, p1[1] + hy, p1[2] + rz];
    const b3: [number, number, number] = [p1[0] - rx, p1[1] + hy, p1[2] - rz];
    acc.quad(a1, b1, b2, a2, col); // +right face
    acc.quad(b0, a0, a3, b3, col); // -left face
    acc.quad(a3, a2, b2, b3, col); // top face
    acc.quad(b0, b1, a1, a0, col); // bottom face
  };

  for (const br of WP_CREEK_BRIDGES) {
    const dx = br.b[0] - br.a[0], dn = br.b[1] - br.a[1];
    const len = Math.hypot(dx, dn);
    if (len < 1.0) continue;
    const midE = (br.a[0] + br.b[0]) * 0.5;
    const midN = (br.a[1] + br.b[1]) * 0.5;
    const yaw = Math.atan2(dx, -dn);
    const yA = terrain.heightAt(br.a[0], br.a[1]);
    const yB = terrain.heightAt(br.b[0], br.b[1]);
    const deckY = Math.max(yA, yB) + 0.18;

    // Solid bridge deck spanning cleanly above creek channel (overlapping arriving trails by 0.9m)
    buckets.panel.box(midE, deckY - 0.14, -midN, br.width, 0.28, len + 1.4, yaw, deckCol, 3, 2);
    // Stone wingwall abutments at both ends seated deep into banks
    for (const endPt of [br.a, br.b]) {
      const ey = terrain.heightAt(endPt[0], endPt[1]) - 1.4;
      buckets.panel.box(endPt[0], (ey + deckY - 0.02) * 0.5, -endPt[1], br.width + 0.65, deckY - 0.02 - ey, 1.4, yaw, abutCol, 3, 2);
    }

    // Left & right solid 3D corten-steel side railings (posts + top arched handrail + mid & bottom rails!)
    const px = -dn / len, pn = dx / len;
    const railHalf = br.width * 0.5 - 0.10;
    const segs = Math.max(4, Math.round(len / 1.7));
    for (const side of [-1, 1]) {
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const archH = br.arched ? Math.sin(t * Math.PI) * 0.34 : 0;
        const postH = 1.08 + archH;
        const pe = br.a[0] + dx * t + px * railHalf * side;
        const pnPos = br.a[1] + dn * t + pn * railHalf * side;
        buckets.trim.box(pe, deckY + postH * 0.5, -pnPos, 0.09, postH, 0.09, yaw, cortenCol, 1, 1);
        if (s < segs) {
          const tNext = (s + 1) / segs;
          const archNext = br.arched ? Math.sin(tNext * Math.PI) * 0.34 : 0;
          const ne = br.a[0] + dx * tNext + px * railHalf * side;
          const nnPos = br.a[1] + dn * tNext + pn * railHalf * side;
          // Solid 3D top handrail, mid rail, and lower rail (visible from every angle!)
          addBeam3D(buckets.trim, [pe, deckY + 1.08 + archH, -pnPos], [ne, deckY + 1.08 + archNext, -nnPos], 0.09, 0.09, cortenCol);
          addBeam3D(buckets.trim, [pe, deckY + 0.62 + archH * 0.5, -pnPos], [ne, deckY + 0.62 + archNext * 0.5, -nnPos], 0.06, 0.06, cortenCol);
          addBeam3D(buckets.trim, [pe, deckY + 0.24, -pnPos], [ne, deckY + 0.24, -nnPos], 0.06, 0.06, cortenCol);
        }
      }
    }
  }

  // 2. Limestone armour-stone boulders along Waterloo Park south park drive
  const boulderCol = new THREE.Color(0xaba69c);
  for (let i = 0; i < WP_ARMOUR_BOULDERS.length; i++) {
    const [be, bn] = WP_ARMOUR_BOULDERS[i];
    const by = terrain.heightAt(be, bn);
    const yaw = (i * 0.73) % Math.PI;
    buckets.panel.box(be, by + 0.24, -bn, 1.15, 0.56, 0.72, yaw, boulderCol, 2, 1);
  }
}

export interface WaterlooParkSouthResult {
  group: THREE.Group;
  handledIds: Set<string>;
  handledParkingIds: Set<string>;
}

export function buildWaterlooParkSouthLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  maxAnisotropy = 8,
): WaterlooParkSouthResult {
  const group = new THREE.Group();
  group.name = "waterloo-park-south-landmarks";
  const handledIds = new Set<string>();
  const handledParkingIds = new Set<string>(WPS_PARKING_IDS);
  const buckets = makeEastBuckets();

  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= WPS_MIN_E - 25 && e <= WPS_MAX_E + 25 && n >= WPS_MIN_N - 25 && n <= WPS_MAX_N + 25),
  );

  // Waterloo Park creek footbridges & armour-stone boulders
  buildWaterlooParkFeatures(buckets, terrain);

  // All 17 parking lots south of University Ave W & west of the railroad
  const wpsLots = parking.filter((l) => handledParkingIds.has(l.id));
  buildEastParkingLots(wpsLots, buckets, pavement, terrain, nearBuildings, 751209);

  // Road lampposts along Seagram Dr, Father David Bauer Dr, Westmount Rd N & University Ave W south side
  const lampSpots: Vec2[] = [
    [172, -714], [228, -736], [288, -756],
    [358, -735], [412, -708], [472, -680], [536, -654], [602, -636], [672, -622], [744, -610], [818, -604],
  ];
  buildRoadLampposts(lampSpots.filter(([e, n]) => !hasA11Lamps(e, n) && !hasA12Lamps(e, n)), buckets, world.paths, pavement, terrain, nearBuildings, WPS_MIN_E, WPS_MAX_E, WPS_MIN_N, WPS_MAX_N);

  // Merge Street-View-surveyed trees + all 606 Google-Maps-satellite-verified Waterloo Park tree crowns
  // keeping strict clearance from paths!
  const kindByCode: ("broad" | "pine" | "spruce")[] = ["broad", "pine", "spruce"];
  const allTrees: SurveyedTree[] = WPS_TREES.filter(
    (t) => !inA09(t.e, t.n) && !inA10(t.e, t.n) && !inA12(t.e, t.n) && !pavement.inPathMask(t.e, t.n, MASK_ALL_PATHS, 2.2),
  );
  for (const [e, n, kc, h] of WP_SAT_TREES) {
    if (inA09(e, n) || inA10(e, n) || inA12(e, n) || pavement.inPathMask(e, n, MASK_ALL_PATHS, 2.6)) continue;
    if (allTrees.some((t) => Math.hypot(t.e - e, t.n - n) < 8.5)) continue;
    allTrees.push({ e, n, kind: kindByCode[kc] ?? "broad", h, note: "Google Maps satellite canopy" });
  }
  buildSurveyedTrees(allTrees, buckets, pavement, terrain, nearBuildings, wpsLots, 86400);

  finalizeEastBuckets(buckets, group, "waterloo-park-south", maxAnisotropy);

  // Precompute open creek segments so lawn grass stays cleanly off Laurel Creek & Clair Creek channels
  const creekSegs: [Vec2, Vec2][] = [];
  for (const ww of world.waterways ?? []) {
    if (ww.tunnel) continue;
    for (let i = 0; i < ww.points.length - 1; i++) {
      const a = ww.points[i], b = ww.points[i + 1];
      if (Math.max(a[0], b[0]) < WPS_MIN_E - 10 || Math.min(a[0], b[0]) > WPS_MAX_E + 10) continue;
      if (Math.max(a[1], b[1]) < WPS_MIN_N - 10 || Math.min(a[1], b[1]) > WPS_MAX_N + 10) continue;
      creekSegs.push([a, b]);
    }
  }
  const nearCreek = (e: number, n: number): boolean => {
    for (let i = 0; i < creekSegs.length; i++) {
      const [a, b] = creekSegs[i];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const l2 = dx * dx + dy * dy;
      let t = l2 > 1e-6 ? ((e - a[0]) * dx + (n - a[1]) * dy) / l2 : 0;
      t = Math.max(0, Math.min(1, t));
      const px = a[0] + dx * t - e, py = a[1] + dy * t - n;
      if (px * px + py * py < 24.0) return true;
    }
    return false;
  };

  // Approximate diagonal bounds for University Ave W (NW edge) and ION LRT railroad (NE edge)
  const grass = buildDistrictGrass(
    "waterloo-park-south-lawn-grass",
    WPS_MIN_E, WPS_MAX_E, WPS_MIN_N, WPS_MAX_N,
    1.45, 924113, world, nearBuildings, wpsLots, pavement, terrain,
    (e, n) => {
      if (inA11(e, n) || inA12(e, n)) return true;
      if (inA09(e, n)) return true;
      // Strictly south of University Ave W
      const uniN = -755 + (e - 100) * 2.52;
      if (n > uniN - 4) return true;
      // Strictly west of ION LRT / Waterloo Spur railroad
      const railE = 455 - n * 1.15;
      if (e > railE - 6) return true;
      // Clear of open Laurel Creek / Clair Creek water channels
      if (nearCreek(e, n)) return true;
      if (inA10(e, n)) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
