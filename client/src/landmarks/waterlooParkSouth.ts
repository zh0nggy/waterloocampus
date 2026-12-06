import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import { MASK_ALL_PATHS, MASK_ANY_ROAD, type PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import { WP_SAT_TREES } from "./waterlooParkTrees";
import {
  addFlatCap,
  addPitchedRoof,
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
  offsetRing,
  orientedRectRing,
  ringCentroid,
  ringTerrainRange,
  type EastBuckets,
  type SurveyedTree,
} from "./eastShared";

/**
 * District south of University Ave W and west of the ION LRT / Waterloo Spur railroad:
 * - New Residence Building (NRB, w1581001101) + University Ave W Pedestrian Overpass (w1028284843)
 * - Seagram Dr / Lot C commuter parking lots
 * - Waterloo Park West (Laurel Creek footbridges, crushed-stone trails, Service Centre, Servery,
 *   Picnic Shelter, Gazebo West, Splash Pad washroom & shade canopies, Baseball Diamonds 1 & 2)
 * - Father David Bauer Dr & Westmount Rd N (Waterloo Memorial Recreation Complex, Community Pavilion
 *   & skybridge, 139 Father David Bauer Dr, townhouses, EMS / Old Fire Station #2, Westmount/Westcourt residences)
 */

const WPS_BLDG_IDS = new Set<string>([
  "w1581001101", // New Residence Building (NRB) — styled to uploaded architectural template, ~42 m (CMH height)
  "w1028284843", // University Ave W Pedestrian Overpass (skybridge + east landing tower)
  "w109829663",  // Waterloo Memorial Recreation Complex (WMRC)
  "w1158581704", // Community Pavilion
  "w1158581702", // Community Pavilion <-> WMRC elevated pedestrian bridge
  "w1158581703", // Community Pavilion entry canopy
  "w143668912",  // Waterloo Park Service Centre
  "w143668911",  // Waterloo Park Servery
  "w143668910",  // Waterloo Park Picnic Shelter
  "w158979450",  // Waterloo Park Gazebo West
  "w981464939",  // Waterloo Park Splash Pad Washrooms
  "w1244773179", // Waterloo Park Splash Pad Shade Canopy West
  "w1319581992", // Waterloo Park Splash Pad Shade Canopy East
  "w156065044",  // 139 Father David Bauer Dr (5-storey brick/cream apartment)
  "w156065009",  // Father David Bauer Dr townhouse terrace north
  "w156065036",  // Father David Bauer Dr townhouse terrace south
  "w156064984",  // EMS / Old Fire Station #2
  "w155037261",  // 113 Westmount Rd N (3-storey brick + mansard)
  "w155037274",  // 109 Westmount Rd N (3-storey brick + mansard)
  "w155037258",  // 105 Westmount Rd N (3-storey brick + mansard)
  "w155037272",  // Westcourt Place residential block west
  "w1180355566", // Westcourt Place residential block east
]);

const WPS_PARKING_IDS = new Set<string>([
  "w1581001099", // Seagram North-West lot (south of NRB)
  "w30689463",   // Seagram North-East lot (adjacent rail)
  "w232461252",  // Parking Lot C (south of Seagram Dr)
  "w34732728",   // Waterloo Park North maintenance/diamond lot
  "w255730982",  // Service Centre north gravel lot
  "w255730983",  // Service Centre south lot
  "w143668913",  // Splash Pad / Promenade east lot
  "w87329207",   // Gazebo West / Picnic Shelter pull-off lot
  "w232081615",  // EMS / Westmount corner lot
  "w219946710",  // Father David Bauer terrace lot west
  "w219946711",  // 139 FDB north-west lot
  "w255726065",  // 139 FDB south-west lot
  "w255726193",  // 139 FDB north entry lot
  "w255726051",  // Community Pavilion west lot
  "w141723098",  // Community Pavilion / WMRC south-west lot
  "w485033007",  // WMRC south lot
  "w141723095",  // WMRC north-east lot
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
  { a: [878.4, -497.4], b: [863.3, -500.8], width: 3.0, arched: true, note: "w1244773175 east Laurel Creek bridge" },
  { a: [851.5, -611.3], b: [852.0, -615.0], width: 2.6, arched: false, note: "w824034889 north WMRC footbridge" },
];

/**
 * Waterloo Park West Baseball Diamonds 1 & 2 measured directly from Google Maps satellite grid
 * (`wp_diamonds_grid.png`) and verified against Street View (`CAoSFkNJSE0wb2dLRUlDQWdJRHF2ZC05Ync.` 2017-07).
 */
const WP_BASEBALL_DIAMONDS: {
  homeE: number;
  homeN: number;
  dirE: number;
  dirN: number;
  infieldR: number;
  outfieldR: number;
  note: string;
}[] = [
  { homeE: 674.0, homeN: -404.0, dirE: 0.895, dirN: -0.447, infieldR: 36.5, outfieldR: 76.0, note: "Waterloo Park Baseball Diamond 2 (north)" },
  { homeE: 694.0, homeN: -536.0, dirE: 0.252, dirN: 0.968, infieldR: 34.0, outfieldR: 72.0, note: "Waterloo Park Baseball Diamond 1 (south)" },
];

/**
 * Limestone armour-stone boulders lining the Waterloo Park south park drive near Gazebo West & Servery
 * (verified on 2026-10 panos CAoSHENJQUJJaERDeXdDMEVQZjlFWDJlc3FKa3R1S18. & CAoSHENJQUJJaERBU2NXLTVWT2tBUXI0WFpSYXU5UUI.).
 */
const WP_ARMOUR_BOULDERS: Vec2[] = [
  [412, -640], [420, -637], [428, -635], [436, -634], [444, -634], [452, -635], [460, -636],
  [418, -648], [427, -646], [436, -645], [445, -644],
  [478, -626], [488, -622], [498, -618], [508, -613],
  [546, -578], [554, -570], [562, -562], [570, -553], [578, -545],
  [582, -536], [588, -528], [595, -521],
];

/**
 * Street-View and satellite surveyed trees across NRB/Seagram, Waterloo Park West, and Father David Bauer Dr.
 */
const WPS_TREES: SurveyedTree[] = [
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

// ---------- 1. New Residence Building (NRB, w1581001101) ----------
// Styled directly to the user's uploaded architectural template, ~42 m tall (matching CMH).
function buildNRB(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;

  const podiumH = 5.6;       // tall airy ground-floor colonnade / lobby
  const upperFloors = 11;    // levels 2..12 -> total 12 storeys matching CMH!
  const floorH = 3.12;
  const totalH = podiumH + upperFloors * floorH; // ~39.92 m (parapet level with CMH skyline)
  const roofY = baseY + totalH;

  const creamPrecast = new THREE.Color(0xdfd7ca); // crisp warm cream-limestone horizontal bands & ground colonnade piers
  const creamBright = new THREE.Color(0xe6dfd3);  // vertical accent fins flanking dark window bays
  const tanBrickA = new THREE.Color(0xb89a7c);    // warm buff/tan textured brick panels
  const tanBrickB = new THREE.Color(0xa98b6d);    // subtle warm brick tonal variation
  const darkSlateGlass = new THREE.Color(0x364d60); // deep slate-blue recessed window bays
  const lobbyGlass = new THREE.Color(0x4b6a7e);   // ground-floor curtain-wall lounge glazing
  const darkMullion = new THREE.Color(0x3a424b);  // dark charcoal aluminum frames
  const roofCol = new THREE.Color(0x6c7076);
  const pentCol = new THREE.Color(0xcbc4b8);

  // Inner recessed ground-floor lobby enclosure + solid structural core
  const innerColonnade = offsetRing(ccw, -0.55);
  addRingWalls(buckets.panel, innerColonnade, foundY, baseY + 0.35, creamPrecast, 5, 3);
  addRingWalls(buckets.glass, innerColonnade, baseY + 0.35, baseY + podiumH - 0.55, lobbyGlass, 3.2, 3.2);
  addRingWalls(buckets.panel, ccw, baseY + podiumH - 0.65, baseY + podiumH + 0.12, creamPrecast, 5, 2);
  // Soffit underside of podium overhang above colonnade
  for (let i = 0; i < ccw.length; i++) {
    const o0 = ccw[i], o1 = ccw[(i + 1) % ccw.length];
    const i0 = innerColonnade[i], i1 = innerColonnade[(i + 1) % innerColonnade.length];
    const soffY = baseY + podiumH - 0.62;
    buckets.panel.quad(
      [o0[0], soffY, -o0[1]],
      [i0[0], soffY, -i0[1]],
      [i1[0], soffY, -i1[1]],
      [o1[0], soffY, -o1[1]],
      creamPrecast,
    );
  }

  // Main upper tower structural backing (warm recessed shadow core so every staggered bay reads crisply)
  addRingWalls(buckets.panel, ccw, baseY + podiumH, roofY, creamPrecast, 5, 4);

  // Per-edge colonnade piers + staggered brick/glass upper residence bays (from template image)
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1.5) continue;
    const nx = dy / len, ny = -dx / len;

    // Ground-floor slender cream precast colonnade piers
    const pierCount = Math.max(2, Math.round(len / 4.4));
    for (let p = 0; p <= pierCount; p++) {
      const t = p / pierCount;
      const pe = a[0] + dx * t - nx * 0.14;
      const pn = a[1] + dy * t - ny * 0.14;
      addWallBox(buckets.panel, pe, pn, nx, ny, foundY, baseY + podiumH - 0.55, 0.64, 0.58, creamPrecast);
    }

    // Upper 11 residential storeys: continuous cream slab bands + staggered tan-brick & dark-slate-glass modules
    const modCount = Math.max(1, Math.round(len / 2.55));
    for (let fl = 0; fl < upperFloors; fl++) {
      const yFloor = baseY + podiumH + fl * floorH;
      const ySlabTop = yFloor + 0.36;
      const yBayBot = ySlabTop;
      const yBayTop = yFloor + floorH;

      // Projecting warm cream horizontal floor slab band
      addWallBand(buckets.panel, a, ptB, 0, 1, yFloor, ySlabTop, 0.14, creamPrecast, 6, 1);

      for (let m = 0; m < modCount; m++) {
        const t0 = m / modCount;
        const t1 = (m + 1) / modCount;
        // Staggered alternating rhythm directly matching the uploaded NRB rendering
        const phase = (m + (fl % 2) * 2 + Math.floor(fl / 2)) % 5;
        const isGlass = phase === 1 || phase === 3;
        if (isGlass) {
          // Dark slate-blue floor-to-floor window bay + slim dark vertical mullion & cream side fin
          addWallBand(buckets.glass, a, ptB, t0 + 0.015 / modCount, t1 - 0.015 / modCount, yBayBot, yBayTop - 0.04, 0.05, darkSlateGlass, 2.5, 3.0);
          const midT = (t0 + t1) * 0.5;
          addWallBand(buckets.trim, a, ptB, midT - 0.04 / modCount, midT + 0.04 / modCount, yBayBot, yBayTop, 0.08, darkMullion, 1, 3);
          addWallBand(buckets.panel, a, ptB, t0, t0 + 0.12 / modCount, yBayBot, yBayTop, 0.11, creamBright, 1, 3);
        } else {
          // Textured warm tan-buff brick panel pier
          const brickCol = (m + fl) % 3 === 0 ? tanBrickB : tanBrickA;
          addWallBand(buckets.brick, a, ptB, t0 + 0.02 / modCount, t1 - 0.02 / modCount, yBayBot, yBayTop, 0.10, brickCol, 3.2, 2.8);
        }
      }
    }

    // Crisp vertical corner precast pilasters
    addWallBox(buckets.panel, a[0], a[1], nx, ny, foundY, roofY + 0.75, 0.52, 0.52, creamPrecast);
  }

  // Roof cap, warm cream parapet coping, and recessed rooftop mechanical penthouses strictly inside each wing
  addFlatCap(buckets.roof, ccw, roofY, roofCol, b.holes ?? [], true, 10);
  addRoofCoping(buckets.panel, ccw, roofY, 0.78, 0.36, creamPrecast);

  // Align penthouses with NRB's main wing axis (vector [-44.01, +15.47]) strictly inside NW & SE roof decks
  const yaw = Math.atan2(452.22 - 496.23, -(-39.0 - -54.47));
  for (const [pe, pn] of [[433.0, -31.8], [471.5, -52.2]] as Vec2[]) {
    buckets.panel.box(pe, roofY + 1.45, -pn, 14.5, 2.9, 6.8, yaw, pentCol, 4, 3);
    buckets.trim.box(pe, roofY + 2.95, -pn, 14.9, 0.24, 7.2, yaw, darkMullion, 4, 1);
  }
}

// ---------- 2. University Ave W Pedestrian Overpass (w1028284843) ----------
// Combines real OSM footprint & Street-View-verified piers (panos vY81R1cRBhHUFAuQX8-CaA & vFo5y4_qqGb4WIQFlD5-dg 2025-05)
// with the sleek translucent blue-green glazed skybridge connecting directly into NRB's Level 2 (uploaded template).
function buildUniversityOverpass(
  b: Building,
  buckets: EastBuckets,
  pavement: PavementIndex,
  terrain: Terrain,
): void {
  const parts = b.parts && b.parts.length > 0 ? b.parts : [{ footprint: b.footprint, height: b.height, minHeight: b.minHeight }];
  const concreteCol = new THREE.Color(0xc5bfb5); // warm architectural concrete piers & lower girder
  const pierCol = new THREE.Color(0xb2aba0);     // concrete support columns
  const soffitCol = new THREE.Color(0x9d988f);   // underside concrete soffit
  const skyGlassCol = new THREE.Color(0x7ca7b6); // pale ice-blue/seafoam glazed enclosure (template image)
  const darkTrim = new THREE.Color(0x46525c);    // slim aluminum top/bottom mullions & fascia
  const roofCol = new THREE.Color(0x70757c);

  // Reference road terrain elevation right under the bridge span over University Ave W
  const roadMaxY = Math.max(
    terrain.heightAt(378.6, -12.0),
    terrain.heightAt(391.7, -15.3),
    terrain.heightAt(365.0, -5.0),
    terrain.heightAt(405.0, -20.0),
  );
  const deckBotY = roadMaxY + 4.95; // generous truck/bus vertical clearance above University Ave W!
  const deckMidY = deckBotY + 0.95; // top of lower concrete girder / floor slab
  const deckTopY = deckBotY + 3.55; // bridge roofline (~8.5 m above road)

  for (const part of parts) {
    const ccw = ensureCCW(part.footprint);
    const isElevated = (part.minHeight ?? 0) >= 1.0;

    if (!isElevated) {
      // East stairwell & elevator landing tower (part[0], E=399.9..410.8, N=-24.1..-16.3) adjacent to NRB
      const { minY } = ringTerrainRange(ccw, terrain);
      const foundY = minY - 2.4;
      addRingWalls(buckets.panel, ccw, foundY, deckTopY + 0.35, concreteCol, 4, 3);
      addFlatCap(buckets.roof, ccw, deckTopY + 0.35, roofCol, [], true, 6);
      addRoofCoping(buckets.trim, ccw, deckTopY + 0.35, 0.32, 0.28, darkTrim);
      // Glazed stairwell windows on landing tower faces
      for (let i = 0; i < ccw.length; i++) {
        const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
        const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
        if (len < 3.5) continue;
        addWallBand(buckets.glass, a, ptB, 0.14, 0.86, deckBotY + 0.5, deckTopY - 0.35, 0.06, skyGlassCol, 2.2, 2.4);
      }
      continue;
    }

    // Elevated skybridge span across University Ave W (part[1])
    // 1. Lower concrete box girder & flat underside soffit
    addRingWalls(buckets.panel, ccw, deckBotY, deckMidY, concreteCol, 5, 1.5);
    addFlatCap(buckets.panel, ccw, deckBotY, soffitCol, [], false, 6);

    // 2. Glazed translucent pale ice-blue pedestrian enclosure + fine vertical mullions every ~1.35 m
    addRingWalls(buckets.glass, ccw, deckMidY, deckTopY - 0.32, skyGlassCol, 2.6, 2.4);
    for (let i = 0; i < ccw.length; i++) {
      const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
      const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 6.0) continue;
      const nx = dy / len, ny = -dx / len;
      const mCount = Math.max(4, Math.round(len / 1.35));
      for (let m = 0; m <= mCount; m++) {
        const t = m / mCount;
        const me = a[0] + dx * t + nx * 0.05;
        const mn = a[1] + dy * t + ny * 0.05;
        addWallBox(buckets.trim, me, mn, nx, ny, deckMidY, deckTopY - 0.3, 0.08, 0.10, darkTrim);
      }
      // Subtle horizontal transom bar mid-glass
      addWallBand(buckets.trim, a, ptB, 0, 1, deckMidY + 1.15, deckMidY + 1.24, 0.07, darkTrim, 4, 1);
    }

    // 3. Slim dark fascia & roof cap
    addRingWalls(buckets.trim, offsetRing(ccw, 0.06), deckTopY - 0.32, deckTopY, darkTrim, 4, 1);
    addFlatCap(buckets.roof, offsetRing(ccw, 0.06), deckTopY, roofCol, [], true, 6);
  }

  // Seamless Level-2 skybridge link bridging the ~2.5 m gap between the east landing tower and NRB's NW face
  const linkE0 = 408.5, linkN0 = -21.2;
  const linkE1 = 415.5, linkN1 = -23.7;
  const ldx = linkE1 - linkE0, ldn = linkN1 - linkN0;
  const linkLen = Math.hypot(ldx, ldn);
  const linkYaw = Math.atan2(ldx, -ldn);
  const lMidE = (linkE0 + linkE1) * 0.5, lMidN = (linkN0 + linkN1) * 0.5;
  buckets.panel.box(lMidE, (deckBotY + deckMidY) * 0.5, -lMidN, 4.4, deckMidY - deckBotY, linkLen, linkYaw, concreteCol, 4, 1.5);
  buckets.glass.box(lMidE, (deckMidY + deckTopY - 0.3) * 0.5, -lMidN, 4.2, deckTopY - 0.3 - deckMidY, linkLen, linkYaw, skyGlassCol, 2.5, 2.4);
  buckets.trim.box(lMidE, deckTopY - 0.16, -lMidN, 4.5, 0.32, linkLen, linkYaw, darkTrim, 4, 1);

  // Street-View-verified concrete piers supporting the bridge (panos vY81R1cRBhHUFAuQX8-CaA & vFo5y4_qqGb4WIQFlD5-dg 2025-05)
  // Bridge centerline runs from NW [342.0, 3.5] to SE [400.9, -18.6]
  const p0: Vec2 = [342.0, 3.5];
  const p1: Vec2 = [400.9, -18.6];
  const bdx = p1[0] - p0[0], bdn = p1[1] - p0[1];
  const pierYaw = Math.atan2(bdx, -bdn);
  // Explicit Street-View-verified pier positions: NW end lawn [345.5, 2.2], NW boulevard [364.5, -5.0],
  // and central University Ave W grassy median island [384.4, -12.4] (between the two carriageways!)
  const pierSpots: { pos: Vec2; width: number; thick: number; allowNarrowMedian?: boolean }[] = [
    { pos: [345.5, 2.2], width: 2.5, thick: 1.0 },
    { pos: [364.5, -5.0], width: 2.5, thick: 1.0 },
    { pos: [384.4, -12.4], width: 2.2, thick: 0.85, allowNarrowMedian: true },
  ];
  for (const sp of pierSpots) {
    const [pe, pn] = sp.pos;
    if (!sp.allowNarrowMedian && pavement.inPathMask(pe, pn, MASK_ANY_ROAD, 0.4)) continue;
    const py0 = terrain.heightAt(pe, pn) - 1.2;
    buckets.panel.box(pe, (py0 + deckBotY + 0.15) * 0.5, -pn, sp.width, deckBotY + 0.15 - py0, sp.thick, pierYaw, pierCol, 3, 3);
  }
}

// ---------- 3. Waterloo Memorial Recreation Complex (WMRC, w109829663) ----------
// Verified on Street View (u_viteFKwI4VLHfIj6DUCQ 2025-05, CAoSFkNJSE0wb2dLRUlDQWdJRHF2ZV9mTmc. 2017-07)
function buildWMRC(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const wallH = 10.6;
  const roofY = baseY + wallH;

  const blockCol = new THREE.Color(0xd5d3cd); // light warm-gray architectural concrete block
  const stripeCol = new THREE.Color(0x96999c); // crisp horizontal recessed concrete stripes
  const tealGlass = new THREE.Color(0x34685c); // distinctive green-tinted curtain-wall glass
  const trimCol = new THREE.Color(0x525a5e);
  const roofCol = new THREE.Color(0x888d92);
  const vaultCol = new THREE.Color(0xdad8d2);
  const solarCol = new THREE.Color(0x28364a);

  addRingWalls(buckets.panel, ccw, foundY, roofY, blockCol, 5, 3);
  addFlatCap(buckets.roof, ccw, roofY, roofCol, b.holes ?? [], true, 12);
  addRoofCoping(buckets.trim, ccw, roofY, 0.45, 0.34, trimCol);

  // Horizontal accent stripes + tall green-tinted lobby curtain walls on north/west faces
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 3.0) continue;
    const nx = dy / len, ny = -dx / len;
    addWallBand(buckets.trim, a, ptB, 0, 1, baseY + 3.6, baseY + 4.05, 0.05, stripeCol, 6, 1);
    addWallBand(buckets.trim, a, ptB, 0, 1, baseY + 8.4, baseY + 8.9, 0.05, stripeCol, 6, 1);

    // Tall green-tinted curtain-wall glazing on north-facing (FDB Dr) & west-facing (Community Pavilion) entrances
    if ((ny > 0.35 || nx < -0.45) && len > 10) {
      addWallBand(buckets.glass, a, ptB, 0.12, 0.88, baseY + 0.6, roofY - 1.2, 0.07, tealGlass, 3.0, 2.8);
    } else if (len > 14) {
      // Upper clerestory ribbon windows along east/south rink walls
      addWallBand(buckets.glass, a, ptB, 0.18, 0.82, baseY + 6.0, baseY + 8.1, 0.07, tealGlass, 3.2, 2.2);
    }
  }

  // Sweeping barrel-vaulted central arena/pool roof (aligned with WMRC's main axis)
  const [ce, cn] = ringCentroid(ccw);
  const yaw = Math.atan2(0.51, 0.86); // matches WMRC's ~30° rotated grid on satellite
  const vaultSteps = 7;
  const vLen = 74.0, vSpan = 36.0, vRise = 3.8;
  for (let s = 0; s < vaultSteps; s++) {
    const a0 = -Math.PI * 0.5 + (s / vaultSteps) * Math.PI;
    const a1 = -Math.PI * 0.5 + ((s + 1) / vaultSteps) * Math.PI;
    const x0 = Math.sin(a0) * (vSpan * 0.5), y0 = roofY + Math.cos(a0) * vRise;
    const x1 = Math.sin(a1) * (vSpan * 0.5), y1 = roofY + Math.cos(a1) * vRise;
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    const toW = (lx: number, ly: number, lz: number): [number, number, number] => [
      ce + lx * c + lz * sn,
      ly,
      -cn - lx * sn + lz * c,
    ];
    const p00 = toW(x0, y0, -vLen * 0.5), p01 = toW(x0, y0, vLen * 0.5);
    const p11 = toW(x1, y1, vLen * 0.5), p10 = toW(x1, y1, -vLen * 0.5);
    buckets.roof.quad(p00, p01, p11, p10, vaultCol, vLen / 8, 2);
    // End gables of barrel vault
    const base0 = toW(x0, roofY, -vLen * 0.5), base1 = toW(x1, roofY, -vLen * 0.5);
    buckets.panel.quad(base0, p00, p10, base1, blockCol);
    const base2 = toW(x0, roofY, vLen * 0.5), base3 = toW(x1, roofY, vLen * 0.5);
    buckets.panel.quad(base3, p11, p01, base2, blockCol);
  }

  // Rooftop solar panel arrays on the SE wing (visible on Google Maps satellite)
  for (let row = 0; row < 4; row++) {
    const offE = 24 + row * 6.5;
    const offN = -18 - row * 4.5;
    buckets.glass.box(ce + offE, roofY + 0.35, -(cn + offN), 18.0, 0.22, 3.6, yaw, solarCol, 2, 2);
  }
}

// ---------- 4. Community Pavilion (w1158581704) + WMRC Skybridge (w1158581702) + Entry Canopy (w1158581703) ----------
// Verified on Street View (dvege3-2M6Srq1CzfgyDwQ 2025-07)
function buildCommunityPavilion(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const wallH = 11.4;
  const roofY = baseY + wallH;

  const cedarCol = new THREE.Color(0x9a5336);  // warm cedar/terracotta wood-clad side wings
  const whiteFrame = new THREE.Color(0xe6e4de); // crisp cantilevered white upper frame
  const darkGlass = new THREE.Color(0x283844);  // broad dark horizontal ribbon windows
  const roofCol = new THREE.Color(0x787c82);
  const clerestoryCol = new THREE.Color(0xc4c6c8);

  addRingWalls(buckets.siding, ccw, foundY, roofY, cedarCol, 3.5, 3.5);
  addFlatCap(buckets.roof, ccw, roofY, roofCol, b.holes ?? [], true, 8);
  addRoofCoping(buckets.trim, ccw, roofY, 0.36, 0.28, new THREE.Color(0x464a50));

  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    if (len < 6.0) continue;
    // Recessed glazed ground floor + bold white cantilevered upper box with dark ribbon glass
    addWallBand(buckets.glass, a, ptB, 0.14, 0.86, baseY + 0.2, baseY + 3.6, 0.05, darkGlass, 3.0, 3.0);
    addWallBand(buckets.panel, a, ptB, 0.18, 0.82, baseY + 3.8, roofY - 0.2, 0.16, whiteFrame, 5, 3);
    addWallBand(buckets.glass, a, ptB, 0.22, 0.78, baseY + 5.8, baseY + 9.2, 0.22, darkGlass, 3.5, 2.8);
  }

  // Upper light-gray clerestory penthouse visible on Street View
  const [ce, cn] = ringCentroid(ccw);
  buckets.panel.box(ce, roofY + 1.4, -cn, 16.0, 2.8, 12.0, 0.5, clerestoryCol, 4, 3);
}

// ---------- 5. Open Walkable Park Shelters & Gazebos (Picnic Shelter, Gazebo West, Splash Pad Canopies, Entry Canopy) ----------
function buildOpenCanopy(
  b: Building,
  buckets: EastBuckets,
  terrain: Terrain,
  opts: {
    clearH: number;
    roofThick: number;
    roofCol: number;
    postCol: number;
    pitched?: boolean;
    ridgeH?: number;
    cupola?: boolean;
    picnicTables?: boolean;
    bracketCol?: number;
  },
): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const padY = maxY + 0.08;
  const eaveY = padY + opts.clearH;

  const padCol = new THREE.Color(0xc6c3bc);
  const roofColor = new THREE.Color(opts.roofCol);
  const postColor = new THREE.Color(opts.postCol);
  const soffitColor = new THREE.Color(0xb6a999);

  // Flush concrete slab floor seated down into sloped terrain
  addRingWalls(buckets.panel, ccw, minY - 0.6, padY, padCol, 4, 1);
  addFlatCap(buckets.panel, ccw, padY, padCol, [], true, 6);

  // Perimeter support posts (at vertices + midpoints of long edges)
  const innerPosts = offsetRing(ccw, -0.45);
  for (let i = 0; i < innerPosts.length; i++) {
    const a = innerPosts[i], ptB = innerPosts[(i + 1) % innerPosts.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    const segs = Math.max(1, Math.round(len / 4.2));
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const pe = a[0] + dx * t, pn = a[1] + dy * t;
      buckets.trim.box(pe, (padY + eaveY) * 0.5, -pn, 0.22, opts.clearH, 0.22, 0, postColor, 1, 3);
      // Optional decorative knee brackets (Picnic Shelter & Servery style!)
      if (opts.bracketCol !== undefined) {
        const bCol = new THREE.Color(opts.bracketCol);
        const yaw = Math.atan2(dx, -dy);
        buckets.trim.box(pe, eaveY - 0.42, -pn, 0.14, 0.55, 0.72, yaw, bCol, 1, 1);
      }
    }
  }

  // Roof structure (pitched hipped/pyramidal OR flat modern steel shade canopy)
  if (opts.pitched) {
    addFlatCap(buckets.trim, offsetRing(ccw, 0.15), eaveY - 0.18, soffitColor, [], false, 4);
    addPitchedRoof(buckets.roof, ccw, eaveY, opts.ridgeH ?? 2.2, roofColor);
    if (opts.cupola) {
      const [ce, cn] = ringCentroid(ccw);
      buckets.roof.prism(ce, cn, eaveY + (opts.ridgeH ?? 2.2) - 0.15, eaveY + (opts.ridgeH ?? 2.2) + 0.75, 0.65, 0.08, 6, roofColor);
    }
  } else {
    const ov = offsetRing(ccw, 0.25);
    addRingWalls(buckets.trim, ov, eaveY, eaveY + opts.roofThick, roofColor, 4, 1);
    addFlatCap(buckets.roof, ov, eaveY + opts.roofThick, roofColor, [], true, 6);
    addFlatCap(buckets.trim, ov, eaveY, soffitColor, [], false, 6);
  }

  // Optional picnic tables neatly centered under the shelter
  if (opts.picnicTables) {
    const [ce, cn] = ringCentroid(ccw);
    const tableCol = new THREE.Color(0x7c3e36);
    const legCol = new THREE.Color(0x52565a);
    const offsets: Vec2[] = [[-2.2, -1.3], [2.2, -1.3], [-2.2, 1.3], [2.2, 1.3]];
    for (const [oe, on] of offsets) {
      const te = ce + oe, tn = cn + on;
      buckets.siding.box(te, padY + 0.76, -tn, 2.1, 0.08, 0.85, 0, tableCol, 2, 1);
      buckets.siding.box(te, padY + 0.45, -(tn + 0.68), 2.1, 0.07, 0.30, 0, tableCol, 2, 1);
      buckets.siding.box(te, padY + 0.45, -(tn - 0.68), 2.1, 0.07, 0.30, 0, tableCol, 2, 1);
      buckets.trim.box(te - 0.75, padY + 0.38, -tn, 0.10, 0.72, 1.45, 0, legCol, 1, 1);
      buckets.trim.box(te + 0.75, padY + 0.38, -tn, 0.10, 0.72, 1.45, 0, legCol, 1, 1);
    }
  }
}

// ---------- 6. Waterloo Park Servery (w143668911) ----------
// Verified on Oct 2026 Street View (CAoSHENJQUJJaERBU2NXLTVWT2tBUXI0WFpSYXU5UUI.):
// Light gray stucco core, forest-green tiled hipped roof with deep porch overhang, brown posts + white brackets, weathered timber deck & railing!
function buildServery(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const deckY = maxY + 0.25;
  const eaveY = deckY + 3.4;

  const deckCol = new THREE.Color(0x7c7265);   // weathered timber deck
  const stuccoCol = new THREE.Color(0xc4c2bc); // light gray stucco enclosure
  const greenRoof = new THREE.Color(0x2f6c53); // deep forest-green tiled metal hipped roof
  const postCol = new THREE.Color(0x524034);   // dark brown timber posts
  const whiteTrim = new THREE.Color(0xeae7e0); // cream-white brackets & deck railing

  // Timber viewing deck extending ~1.8 m around footprint + perimeter railing
  const deckRing = offsetRing(ccw, 1.6);
  addRingWalls(buckets.siding, deckRing, minY - 1.2, deckY, new THREE.Color(0x635b50), 4, 2);
  addFlatCap(buckets.siding, deckRing, deckY, deckCol, [], true, 4);

  // Perimeter deck railing
  for (let i = 0; i < deckRing.length; i++) {
    const a = deckRing[i], ptB = deckRing[(i + 1) % deckRing.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1.5) continue;
    const nx = dy / len, ny = -dx / len;
    addWallBand(buckets.trim, a, ptB, 0, 1, deckY + 0.92, deckY + 1.02, -0.05, whiteTrim, 4, 1);
    addWallBand(buckets.trim, a, ptB, 0, 1, deckY + 0.25, deckY + 0.32, -0.05, postCol, 4, 1);
    const posts = Math.max(2, Math.round(len / 2.2));
    for (let p = 0; p <= posts; p++) {
      const t = p / posts;
      addWallBox(buckets.trim, a[0] + dx * t, a[1] + dy * t, nx, ny, deckY, deckY + 1.02, 0.10, 0.10, whiteTrim);
    }
  }

  // Recessed stucco service core + perimeter porch posts & white brackets
  const coreRing = offsetRing(ccw, -2.2);
  addRingWalls(buckets.panel, coreRing, deckY, eaveY, stuccoCol, 4, 3);
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    const segs = Math.max(1, Math.round(len / 3.8));
    const yaw = Math.atan2(dx, -dy);
    for (let s = 0; s < segs; s++) {
      const t = s / segs;
      const pe = a[0] + dx * t, pn = a[1] + dy * t;
      buckets.trim.box(pe, (deckY + eaveY) * 0.5, -pn, 0.20, eaveY - deckY, 0.20, 0, postCol, 1, 3);
      buckets.trim.box(pe, eaveY - 0.36, -pn, 0.12, 0.48, 0.72, yaw, whiteTrim, 1, 1);
    }
  }

  // Deep forest-green tiled hipped roof
  addFlatCap(buckets.trim, offsetRing(ccw, 0.2), eaveY - 0.18, new THREE.Color(0x9a9284), [], false, 4);
  addPitchedRoof(buckets.roof, ccw, eaveY, 2.6, greenRoof);
}

// ---------- 7. Waterloo Park Service Centre (w143668912) ----------
// Verified on Street View (w3wmSVT7eAQQtMIuR7o9MQ 2023-08): tan-buff block, green standing-seam hipped roof, burgundy fascia!
function buildServiceCentre(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const eaveY = baseY + 4.3;

  const blockCol = new THREE.Color(0xb8ab95);
  const greenRoof = new THREE.Color(0x4a7a62);
  const burgundyTrim = new THREE.Color(0x823834);
  const glassCol = new THREE.Color(0x364652);

  addRingWalls(buckets.brick, ccw, foundY, eaveY, blockCol, 4.5, 3);
  // Burgundy roof fascia band + forest-green hipped roof
  addRingWalls(buckets.trim, offsetRing(ccw, 0.12), eaveY - 0.32, eaveY + 0.05, burgundyTrim, 4, 1);
  addPitchedRoof(buckets.roof, ccw, eaveY, 2.8, greenRoof);

  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 12) continue;
    const ny = -dx / len;
    if (ny > 0.35) {
      // North entrance glazing + windows
      addWallBand(buckets.glass, a, ptB, 0.42, 0.56, baseY + 0.15, baseY + 2.8, 0.06, glassCol, 2.5, 2.5);
      addWallBand(buckets.glass, a, ptB, 0.68, 0.84, baseY + 1.0, baseY + 2.7, 0.06, glassCol, 2.5, 1.8);
    }
  }
}

// ---------- 8. 139 Father David Bauer Dr (w156065044) ----------
// Verified on Street View (0BmBTTz7hDPCRS95BVPvmg 2025-07): 5-storey terracotta-orange brick middle + cream level 1 & level 5!
function build139FDB(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const floorH = 3.5;
  const floors = 5;
  const roofY = baseY + floors * floorH;

  const creamCol = new THREE.Color(0xd7cfc0);
  const brickCol = new THREE.Color(0xa95e43);
  const whiteTrim = new THREE.Color(0xeae8e2);
  const glassCol = new THREE.Color(0x466174);
  const roofCol = new THREE.Color(0x6e7278);

  // Level 1 cream base, Levels 2-4 terracotta brick, Level 5 cream frieze
  addRingWalls(buckets.panel, ccw, foundY, baseY + floorH, creamCol, 5, 3);
  addRingWalls(buckets.brick, ccw, baseY + floorH, baseY + 4 * floorH, brickCol, 4.2, 3.2);
  addRingWalls(buckets.panel, ccw, baseY + 4 * floorH, roofY, creamCol, 5, 3);
  addFlatCap(buckets.roof, ccw, roofY, roofCol, b.holes ?? [], true, 10);
  addRoofCoping(buckets.panel, ccw, roofY, 0.55, 0.34, creamCol);

  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    if (len < 4.5) continue;
    // Crisp cream sill belts between tiers
    addWallBand(buckets.panel, a, ptB, 0, 1, baseY + floorH - 0.18, baseY + floorH + 0.14, 0.10, whiteTrim, 6, 1);
    addWallBand(buckets.panel, a, ptB, 0, 1, baseY + 4 * floorH - 0.14, baseY + 4 * floorH + 0.16, 0.10, whiteTrim, 6, 1);

    const cols = Math.max(1, Math.round(len / 4.2));
    for (let fl = 0; fl < floors; fl++) {
      const y0 = baseY + fl * floorH + 0.95;
      const y1 = baseY + fl * floorH + 2.55;
      for (let c = 0; c < cols; c++) {
        const t0 = (c + 0.20) / cols;
        const t1 = (c + 0.80) / cols;
        addWallBand(buckets.trim, a, ptB, t0 - 0.03 / cols, t1 + 0.03 / cols, y0 - 0.10, y1 + 0.10, 0.04, whiteTrim, 2, 2);
        addWallBand(buckets.glass, a, ptB, t0, t1, y0, y1, 0.08, glassCol, 2.2, 1.8);
      }
    }
  }
}

// ---------- 9. EMS / Old Fire Station #2 (w156064984) ----------
// Verified on Street View (yHm4Ngr3ZdoxuWP1wUZ7XA 2025-07): dark brown brick lower + tall pale tan ribbed fascia + hose tower!
function buildEMSStation(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const brickTop = baseY + 3.6;
  const roofY = baseY + 5.6;

  const darkBrick = new THREE.Color(0x5b4a42);
  const tanFascia = new THREE.Color(0xc9c2b2);
  const roofCol = new THREE.Color(0x707478);
  const bayGlass = new THREE.Color(0x3a4650);

  addRingWalls(buckets.brick, ccw, foundY, brickTop, darkBrick, 4, 2.5);
  addRingWalls(buckets.siding, offsetRing(ccw, 0.14), brickTop, roofY, tanFascia, 2.5, 2.0);
  addFlatCap(buckets.roof, offsetRing(ccw, 0.14), roofY, roofCol, [], true, 8);

  // Tall ambulance bay door facing NE/E (Father David Bauer Dr)
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 8) continue;
    const nx = dy / len, ny = -dx / len;
    if (nx > 0.35 || ny > 0.45) {
      addWallBand(buckets.glass, a, ptB, 0.18, 0.44, baseY + 0.1, brickTop + 0.2, 0.07, bayGlass, 2.4, 3.0);
      addWallBand(buckets.glass, a, ptB, 0.56, 0.82, baseY + 0.1, brickTop + 0.2, 0.07, bayGlass, 2.4, 3.0);
    }
  }

  // Rooftop hose-drying tower projection visible on Street View
  const [ce, cn] = ringCentroid(ccw);
  buckets.siding.box(ce + 3.5, roofY + 1.1, -(cn + 1.5), 4.2, 2.2, 3.4, 0.5, tanFascia, 2.5, 2.0);
}

// ---------- 10. 113/109/105 Westmount Rd N (3-storey mottled tan brick + dark charcoal mansard 3rd floor) ----------
// Verified on Street View (2DwlutT9YgMCv7YcD1YFrg 2025-07)
function buildWestmountMansard(b: Building, buckets: EastBuckets, terrain: Terrain): void {
  const ccw = ensureCCW(b.footprint);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const foundY = minY - 2.4;
  const mansardBot = baseY + 6.4;
  const roofY = baseY + 9.4;

  const tanBrick = new THREE.Color(0xa89b88);
  const mansardDark = new THREE.Color(0x4b4946);
  const whiteTrim = new THREE.Color(0xe4e0d8);
  const glassCol = new THREE.Color(0x3a4d5c);
  const roofCol = new THREE.Color(0x585654);

  // Lower 2 storeys mottled tan-gray brick
  addRingWalls(buckets.brick, ccw, foundY, mansardBot, tanBrick, 4, 3);
  // Sloped/stepped charcoal mansard 3rd storey
  const mansardTopRing = offsetRing(ccw, -0.45);
  for (let i = 0; i < ccw.length; i++) {
    const a0 = ccw[i], b0 = ccw[(i + 1) % ccw.length];
    const a1 = mansardTopRing[i], b1 = mansardTopRing[(i + 1) % mansardTopRing.length];
    buckets.roof.quad(
      [a0[0], mansardBot, -a0[1]],
      [b0[0], mansardBot, -b0[1]],
      [b1[0], roofY, -b1[1]],
      [a1[0], roofY, -a1[1]],
      mansardDark,
      4,
      2,
    );
  }
  addFlatCap(buckets.roof, mansardTopRing, roofY, roofCol, [], true, 6);

  // White-framed windows on levels 1-2 + mansard dormer windows on level 3
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
    const len = Math.hypot(ptB[0] - a[0], ptB[1] - a[1]);
    if (len < 5.0) continue;
    const cols = Math.max(2, Math.round(len / 4.8));
    for (let fl = 0; fl < 3; fl++) {
      const y0 = baseY + fl * 3.1 + 0.85;
      const y1 = baseY + fl * 3.1 + 2.25;
      const outOff = fl === 2 ? -0.10 : 0.06;
      for (let c = 0; c < cols; c++) {
        const t0 = (c + 0.24) / cols;
        const t1 = (c + 0.76) / cols;
        addWallBand(buckets.trim, a, ptB, t0 - 0.04 / cols, t1 + 0.04 / cols, y0 - 0.10, y1 + 0.10, outOff, whiteTrim, 2, 2);
        addWallBand(buckets.glass, a, ptB, t0, t1, y0, y1, outOff + 0.04, glassCol, 2, 1.8);
      }
    }
  }
}

// ---------- 11. Waterloo Park 3D Creek Footbridges, Baseball Diamonds, Volleyball Court, Splash Pad Plaza & Armour-Stone Boulders ----------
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

  // 2. Waterloo Park Baseball Diamonds 1 & 2 (exact Google Maps satellite coordinates + finely terrain-draped!)
  const fencePostCol = new THREE.Color(0x363b40);
  const fenceMeshCol = new THREE.Color(0x4b5157);
  const poleCol = new THREE.Color(0x7c8085);
  const lampHeadCol = new THREE.Color(0xeae8e0);
  const clayCol = new THREE.Color(0xd2c3a8);     // light crushed-limestone infield & warning track
  const turfCol = new THREE.Color(0x557d47);     // rich manicured baseball outfield grass
  const chalkCol = new THREE.Color(0xf4f3ee);    // crisp white foul lines & bases
  const bleacherCol = new THREE.Color(0xb8bcc0); // aluminum spectator bleachers

  for (const dm of WP_BASEBALL_DIAMONDS) {
    const dl = Math.hypot(dm.dirE, dm.dirN) || 1;
    const fx = dm.dirE / dl, fn = dm.dirN / dl;
    const rx = fn, rn = -fx;
    const yawCenter = Math.atan2(fx, -fn);

    const polarPt = (r: number, ang: number): Vec2 => {
      const ca = Math.cos(ang), sa = Math.sin(ang);
      return [
        dm.homeE + (fx * ca + rx * sa) * r,
        dm.homeN + (fn * ca + rn * sa) * r,
      ];
    };

    // Finely subdivided polar rings (step ~3 m) draped cleanly above terrain (zero grass poke-through!)
    const angSteps = 22;
    const dr = 3.2;
    const maxR = dm.outfieldR;
    const warnStartR = maxR - 3.4;
    const rCount = Math.max(8, Math.ceil(maxR / dr));
    for (let ri = 0; ri < rCount; ri++) {
      const r0 = (ri / rCount) * maxR;
      const r1 = ((ri + 1) / rCount) * maxR;
      const rMid = (r0 + r1) * 0.5;
      const isDirt = rMid <= dm.infieldR || rMid >= warnStartR;
      const col = isDirt ? clayCol : turfCol;
      const yLift = isDirt ? 0.16 : 0.13;
      for (let ai = 0; ai < angSteps; ai++) {
        const a0 = -Math.PI * 0.25 + (ai / angSteps) * (Math.PI * 0.5);
        const a1 = -Math.PI * 0.25 + ((ai + 1) / angSteps) * (Math.PI * 0.5);
        const p00 = polarPt(r0, a0), p10 = polarPt(r1, a0);
        const p11 = polarPt(r1, a1), p01 = polarPt(r0, a1);
        const y00 = terrain.heightAt(p00[0], p00[1]) + yLift;
        const y10 = terrain.heightAt(p10[0], p10[1]) + yLift;
        const y11 = terrain.heightAt(p11[0], p11[1]) + yLift;
        const y01 = terrain.heightAt(p01[0], p01[1]) + yLift;
        if (ri === 0) {
          // Upward (+Y) counter-clockwise winding in Three.js (x=E, z=-N) using smooth matte `roof` bucket (no panel grid lines!)
          buckets.roof.tri([p00[0], y00, -p00[1]], [p11[0], y11, -p11[1]], [p10[0], y10, -p10[1]], col);
        } else {
          buckets.roof.quad(
            [p00[0], y00, -p00[1]],
            [p01[0], y01, -p01[1]],
            [p11[0], y11, -p11[1]],
            [p10[0], y10, -p10[1]],
            col,
          );
        }
      }
    }

    // Home-plate dirt circle (behind home plate inside backstop — upward +Y winding, smooth matte `roof` bucket)
    const hpSteps = 12;
    for (let k = 0; k < hpSteps; k++) {
      const a0 = (k / hpSteps) * Math.PI * 2;
      const a1 = ((k + 1) / hpSteps) * Math.PI * 2;
      const q0: Vec2 = [dm.homeE + Math.cos(a0) * 5.2, dm.homeN + Math.sin(a0) * 5.2];
      const q1: Vec2 = [dm.homeE + Math.cos(a1) * 5.2, dm.homeN + Math.sin(a1) * 5.2];
      buckets.roof.tri(
        [dm.homeE, terrain.heightAt(dm.homeE, dm.homeN) + 0.16, -dm.homeN],
        [q0[0], terrain.heightAt(q0[0], q0[1]) + 0.16, -q0[1]],
        [q1[0], terrain.heightAt(q1[0], q1[1]) + 0.16, -q1[1]],
        clayCol,
      );
    }

    // Crisp white foul lines (along -45° left field & +45° right field) draped every 3 m (upward +Y winding)
    for (const sideAng of [-Math.PI * 0.25, Math.PI * 0.25]) {
      const ca = Math.cos(sideAng), sa = Math.sin(sideAng);
      const lx = fx * ca + rx * sa, ln = fn * ca + rn * sa;
      const pxL = -ln * 0.14, pnL = lx * 0.14;
      const lSteps = Math.ceil((maxR - 1) / 3.0);
      for (let s = 0; s < lSteps; s++) {
        const d0 = (s / lSteps) * (maxR - 1);
        const d1 = ((s + 1) / lSteps) * (maxR - 1);
        const e0 = dm.homeE + lx * d0, n0 = dm.homeN + ln * d0;
        const e1 = dm.homeE + lx * d1, n1 = dm.homeN + ln * d1;
        const y0 = terrain.heightAt(e0, n0) + 0.21;
        const y1 = terrain.heightAt(e1, n1) + 0.21;
        buckets.paint.quad(
          [e0 + pxL, y0, -(n0 + pnL)],
          [e0 - pxL, y0, -(n0 - pnL)],
          [e1 - pxL, y1, -(n1 - pnL)],
          [e1 + pxL, y1, -(n1 + pnL)],
          chalkCol,
        );
      }
    }

    // White bases (Home plate, 1st base, 2nd base, 3rd base & pitcher's rubber — 27.4 m basepaths)
    const baseDist = 25.0;
    const baseCoords: Vec2[] = [
      [dm.homeE, dm.homeN],
      polarPt(baseDist, Math.PI * 0.25),
      polarPt(baseDist * Math.SQRT2, 0),
      polarPt(baseDist, -Math.PI * 0.25),
      polarPt(17.5, 0), // pitcher's rubber
    ];
    for (const [be, bn] of baseCoords) {
      const by = terrain.heightAt(be, bn) + 0.21;
      buckets.paint.box(be, by, -bn, 0.72, 0.08, 0.72, yawCenter, chalkCol, 1, 1);
    }

    // Tall curved black chain-link backstop behind home plate + overhanging hood
    const bsSegs = 6;
    const bsPts: Vec2[] = [];
    for (let k = 0; k <= bsSegs; k++) {
      const ang = Math.PI - 0.85 + (k / bsSegs) * 1.7;
      bsPts.push(polarPt(6.2, ang));
    }
    for (let k = 0; k < bsPts.length; k++) {
      const [pe, pn] = bsPts[k];
      const py = terrain.heightAt(pe, pn);
      buckets.trim.prism(pe, pn, py - 0.3, py + 5.6, 0.09, 0.08, 6, fencePostCol);
      if (k < bsPts.length - 1) {
        const [ne, nn] = bsPts[k + 1];
        const ny = terrain.heightAt(ne, nn);
        addBeam3D(buckets.trim, [pe, py + 5.5, -pn], [ne, ny + 5.5, -nn], 0.10, 0.10, fencePostCol);
        addBeam3D(buckets.trim, [pe, py + 2.8, -pn], [ne, ny + 2.8, -nn], 0.07, 0.07, fencePostCol);
        // Subtle lower dark mesh kick-panel
        addBeam3D(buckets.trim, [pe, py + 0.9, -pn], [ne, ny + 0.9, -nn], 0.06, 0.08, fenceMeshCol);
      }
    }

    // Curved 2.3 m dark chain-link outfield fence following the warning track arc
    const fSegs = 16;
    for (let k = 0; k <= fSegs; k++) {
      const ang = -Math.PI * 0.26 + (k / fSegs) * (Math.PI * 0.52);
      const [pe, pn] = polarPt(maxR + 0.4, ang);
      const py = terrain.heightAt(pe, pn);
      buckets.trim.prism(pe, pn, py - 0.2, py + 2.3, 0.06, 0.06, 5, fencePostCol);
      if (k < fSegs) {
        const angN = -Math.PI * 0.26 + ((k + 1) / fSegs) * (Math.PI * 0.52);
        const [ne, nn] = polarPt(maxR + 0.4, angN);
        const ny = terrain.heightAt(ne, nn);
        addBeam3D(buckets.trim, [pe, py + 2.25, -pn], [ne, ny + 2.25, -nn], 0.07, 0.07, fencePostCol);
        addBeam3D(buckets.trim, [pe, py + 1.15, -pn], [ne, ny + 1.15, -nn], 0.05, 0.05, fenceMeshCol);
      }
    }

    // Dugout fences & aluminum spectator bleachers along both 1st- and 3rd-base sidelines (grounded with sturdy steel frame legs!)
    for (const side of [-1, 1]) {
      const [be, bn] = polarPt(18.0, side * 0.98);
      const by = terrain.heightAt(be, bn);
      const bYaw = yawCenter + side * Math.PI * 0.25;
      const bCos = Math.cos(bYaw), bSin = Math.sin(bYaw);
      // 3-tier aluminum spectator bleachers + vertical A-frame support legs down into ground
      for (let tier = 0; tier < 3; tier++) {
        const off = tier * 0.65;
        const se = be + bCos * off * side;
        const sn = bn + bSin * off * side;
        const topY = by + 0.45 + tier * 0.36;
        buckets.panel.box(se, topY, -sn, 0.52, 0.12, 7.6, bYaw, bleacherCol, 2, 1);
        for (const along of [-3.2, 0, 3.2]) {
          const le = se - bSin * along;
          const ln = sn + bCos * along;
          const gY = terrain.heightAt(le, ln) - 0.15;
          buckets.trim.box(le, (gY + topY) * 0.5, -ln, 0.10, topY - gY, 0.10, bYaw, fencePostCol, 1, 1);
        }
      }
    }

    // 6 tall baseball stadium floodlight poles ringing each diamond (verified on Street View 09_wp_baseball_tr)
    for (const [rPole, angPole] of [
      [14, -1.08], [14, 1.08],
      [48, -0.88], [48, 0.88],
      [maxR + 3, -0.36], [maxR + 3, 0.36],
    ] as [number, number][]) {
      const [pe, pn] = polarPt(rPole, angPole);
      const py = terrain.heightAt(pe, pn);
      buckets.trim.prism(pe, pn, py - 0.4, py + 16.0, 0.20, 0.11, 6, poleCol);
      buckets.panel.box(pe, py + 16.1, -pn, 2.6, 0.65, 0.38, yawCenter, lampHeadCol, 2, 1);
    }
  }

  // 3. Beach Volleyball Sand Court east of Baseball Diamond 1 (visible on Google Maps satellite E=751..773, N=-499..-477)
  const sandCol = new THREE.Color(0xd7ab82);
  const vCx = 762.0, vCn = -488.0;
  const vYaw = 0.52;
  const vc = Math.cos(vYaw), vs = Math.sin(vYaw);
  const vSteps = 6;
  for (let ix = 0; ix < vSteps; ix++) {
    for (let iz = 0; iz < vSteps; iz++) {
      const x0 = -9.5 + (ix / vSteps) * 19.0, x1 = -9.5 + ((ix + 1) / vSteps) * 19.0;
      const z0 = -9.5 + (iz / vSteps) * 19.0, z1 = -9.5 + ((iz + 1) / vSteps) * 19.0;
      const toEN = (lx: number, lz: number): Vec2 => [vCx + lx * vc - lz * vs, vCn + lx * vs + lz * vc];
      const q00 = toEN(x0, z0), q10 = toEN(x1, z0), q11 = toEN(x1, z1), q01 = toEN(x0, z1);
      buckets.roof.quad(
        [q00[0], terrain.heightAt(q00[0], q00[1]) + 0.16, -q00[1]],
        [q10[0], terrain.heightAt(q10[0], q10[1]) + 0.16, -q10[1]],
        [q11[0], terrain.heightAt(q11[0], q11[1]) + 0.16, -q11[1]],
        [q01[0], terrain.heightAt(q01[0], q01[1]) + 0.16, -q01[1]],
        sandCol,
      );
    }
  }
  // Volleyball net posts & top tape
  const netA: Vec2 = [vCx - 5.2 * vc, vCn - 5.2 * vs];
  const netB: Vec2 = [vCx + 5.2 * vc, vCn + 5.2 * vs];
  const yNA = terrain.heightAt(netA[0], netA[1]), yNB = terrain.heightAt(netB[0], netB[1]);
  buckets.trim.prism(netA[0], netA[1], yNA, yNA + 2.45, 0.06, 0.06, 6, fencePostCol);
  buckets.trim.prism(netB[0], netB[1], yNB, yNB + 2.45, 0.06, 0.06, 6, fencePostCol);
  addBeam3D(buckets.paint, [netA[0], yNA + 2.38, -netA[1]], [netB[0], yNB + 2.38, -netB[1]], 0.06, 0.10, chalkCol);

  // 4. Waterloo Park West Basketball Court (visible on Google Maps satellite E=780..812, N=-504..-478)
  const bCourtCol = new THREE.Color(0xc4c7ca);
  const bCx = 796.0, bCn = -492.0, bYaw = 0.56;
  const bc = Math.cos(bYaw), bs = Math.sin(bYaw);
  const bSteps = 6;
  for (let ix = 0; ix < bSteps; ix++) {
    for (let iz = 0; iz < bSteps; iz++) {
      const x0 = -13.5 + (ix / bSteps) * 27.0, x1 = -13.5 + ((ix + 1) / bSteps) * 27.0;
      const z0 = -7.5 + (iz / bSteps) * 15.0, z1 = -7.5 + ((iz + 1) / bSteps) * 15.0;
      const toEN = (lx: number, lz: number): Vec2 => [bCx + lx * bc - lz * bs, bCn + lx * bs + lz * bc];
      const q00 = toEN(x0, z0), q10 = toEN(x1, z0), q11 = toEN(x1, z1), q01 = toEN(x0, z1);
      buckets.roof.quad(
        [q00[0], terrain.heightAt(q00[0], q00[1]) + 0.14, -q00[1]],
        [q10[0], terrain.heightAt(q10[0], q10[1]) + 0.14, -q10[1]],
        [q11[0], terrain.heightAt(q11[0], q11[1]) + 0.14, -q11[1]],
        [q01[0], terrain.heightAt(q01[0], q01[1]) + 0.14, -q01[1]],
        bCourtCol,
      );
    }
  }
  // Twin basketball hoop poles & white backboards at court ends
  for (const s of [-1, 1]) {
    const he = bCx + s * 12.2 * bc, hn = bCn + s * 12.2 * bs;
    const hy = terrain.heightAt(he, hn);
    buckets.trim.prism(he, hn, hy - 0.1, hy + 3.45, 0.08, 0.08, 6, fencePostCol);
    const be = bCx + s * 11.4 * bc, bn = bCn + s * 11.4 * bs;
    buckets.panel.box(be, hy + 3.35, -bn, 0.08, 1.05, 1.75, bYaw, chalkCol, 1, 1);
    buckets.trim.box(bCx + s * 11.0 * bc, hy + 3.05, -(bCn + s * 11.0 * bs), 0.48, 0.05, 0.48, bYaw, new THREE.Color(0xd84e24));
  }

  // 5. Waterloo Park Soccer Field #1 (twin painted grass pitches & white goal frames, satellite 11_waterlooParkSouth_S)
  const sYaw = 0.34;
  const sc = Math.cos(sYaw), ss = Math.sin(sYaw);
  const paintLine = (cx: number, cn: number, lx0: number, lz0: number, lx1: number, lz1: number) => {
    const segs = 28;
    const dxL = lx1 - lx0, dzL = lz1 - lz0;
    const lenL = Math.hypot(dxL, dzL);
    if (lenL < 0.2) return;
    const nxL = (-dzL / lenL) * 0.08, nzL = (dxL / lenL) * 0.08;
    const toEN = (ax: number, az: number): Vec2 => [cx + ax * sc - az * ss, cn + ax * ss + az * sc];
    for (let k = 0; k < segs; k++) {
      const f0 = k / segs, f1 = (k + 1) / segs;
      const ax = lx0 + dxL * f0, az = lz0 + dzL * f0;
      const bx = lx0 + dxL * f1, bz = lz0 + dzL * f1;
      const a0 = toEN(ax - nxL, az - nzL), b0 = toEN(ax + nxL, az + nzL);
      const b1 = toEN(bx + nxL, bz + nzL), a1 = toEN(bx - nxL, bz - nzL);
      let y0 = terrain.heightAt(a0[0], a0[1]) + 0.15;
      let y1 = terrain.heightAt(b0[0], b0[1]) + 0.15;
      let y2 = terrain.heightAt(b1[0], b1[1]) + 0.15;
      let y3 = terrain.heightAt(a1[0], a1[1]) + 0.15;
      const m = toEN((ax + bx) * 0.5, (az + bz) * 0.5);
      const sag = terrain.heightAt(m[0], m[1]) + 0.15 - (y0 + y1 + y2 + y3) * 0.25;
      if (sag > 0.001) { y0 += sag; y1 += sag; y2 += sag; y3 += sag; }
      buckets.paint.quad([a0[0], y0, -a0[1]], [b0[0], y1, -b0[1]], [b1[0], y2, -b1[1]], [a1[0], y3, -a1[1]], chalkCol);
    }
  };
  for (const [sCx, sCn] of [[358.0, -522.0], [372.0, -558.0]] as Vec2[]) {
    const hw = 30.0, hd = 16.5;
    paintLine(sCx, sCn, -hw, -hd, hw, -hd);
    paintLine(sCx, sCn, -hw, hd, hw, hd);
    paintLine(sCx, sCn, -hw, -hd, -hw, hd);
    paintLine(sCx, sCn, hw, -hd, hw, hd);
    paintLine(sCx, sCn, 0, -hd, 0, hd);
    // White aluminum soccer goal frames at each end
    for (const s of [-1, 1]) {
      const gA: Vec2 = [sCx + s * hw * sc - (-2.8) * ss, sCn + s * hw * ss + (-2.8) * sc];
      const gB: Vec2 = [sCx + s * hw * sc - (2.8) * ss, sCn + s * hw * ss + (2.8) * sc];
      const yA = terrain.heightAt(gA[0], gA[1]), yB = terrain.heightAt(gB[0], gB[1]);
      buckets.trim.prism(gA[0], gA[1], yA - 0.1, yA + 2.25, 0.06, 0.06, 6, chalkCol);
      buckets.trim.prism(gB[0], gB[1], yB - 0.1, yB + 2.25, 0.06, 0.06, 6, chalkCol);
      addBeam3D(buckets.trim, [gA[0], yA + 2.25, -gA[1]], [gB[0], yB + 2.25, -gB[1]], 0.10, 0.10, chalkCol);
    }
  }

  // 6. Unmapped-in-OSM Shell Gas Station & Open Fuel Canopy at Westmount Rd N & Father David Bauer Dr
  // Verified on Google Maps satellite (11_waterlooParkSouth_S_sat_overlay.png) & July 2025 Street View (3NxYQ-MwmBx_i_z09rOKbg)
  const shellYaw = 0.64;
  const shellStoreRing = orientedRectRing(341.0, -804.0, 18.0, 10.5, shellYaw);
  buildStyledBuilding(shellStoreRing, [], {
    wallBucket: "panel",
    wallColor: 0xeae8e2,
    accentColor: 0xf2c629,
    trimColor: 0xd42b24,
    glassColor: 0x364856,
    roofColor: 0x76787c,
    floors: 1,
    height: 4.2,
    windowStyle: "retail",
  }, buckets, terrain);
  const shellCanopyRing = orientedRectRing(323.5, -818.0, 15.0, 9.2, shellYaw);
  buildGasStationCanopy(shellCanopyRing, buckets, terrain, "shell");

  // 7. Limestone armour-stone boulders along Waterloo Park south park drive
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
  const handledIds = new Set<string>(WPS_BLDG_IDS);
  const handledParkingIds = new Set<string>(WPS_PARKING_IDS);
  const buckets = makeEastBuckets();

  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= WPS_MIN_E - 25 && e <= WPS_MAX_E + 25 && n >= WPS_MIN_N - 25 && n <= WPS_MAX_N + 25),
  );
  const neighborRings = nearBuildings.map((b) => b.footprint);
  const districtBuildings: Building[] = [];

  for (const b of world.buildings) {
    if (!handledIds.has(b.id)) continue;
    districtBuildings.push(b);

    if (b.id === "w1581001101") {
      buildNRB(b, buckets, terrain);
      continue;
    }

    if (b.id === "w1028284843") {
      buildUniversityOverpass(b, buckets, pavement, terrain);
      continue;
    }

    if (b.id === "w109829663") {
      buildWMRC(b, buckets, terrain);
      continue;
    }

    if (b.id === "w1158581704") {
      buildCommunityPavilion(b, buckets, terrain);
      continue;
    }

    if (b.id === "w1158581702") {
      // Community Pavilion <-> WMRC elevated pedestrian skybridge (minHeight 3.8..8.8 m)
      buildStyledBuilding(b.footprint, [], {
        wallBucket: "panel",
        wallColor: 0xdedcd6,
        accentColor: 0x4b5358,
        trimColor: 0x4b5358,
        glassColor: 0x38585e,
        roofColor: 0x767a80,
        floors: 1,
        height: 4.4,
        windowStyle: "curtain",
      }, buckets, terrain, 4.0);
      continue;
    }

    if (b.id === "w1158581703") {
      // Community Pavilion entry canopy
      buildOpenCanopy(b, buckets, terrain, {
        clearH: 3.5,
        roofThick: 0.45,
        roofCol: 0x484d52,
        postCol: 0x3b4045,
      });
      continue;
    }

    if (b.id === "w143668912") {
      buildServiceCentre(b, buckets, terrain);
      continue;
    }

    if (b.id === "w143668911") {
      buildServery(b, buckets, terrain);
      continue;
    }

    if (b.id === "w143668910") {
      // Waterloo Park Picnic Shelter (deep burgundy columns, cream brackets, pitched roof, picnic tables)
      buildOpenCanopy(b, buckets, terrain, {
        clearH: 3.3,
        roofThick: 0.28,
        roofCol: 0x5c4a44,
        postCol: 0x693530,
        bracketCol: 0xe8e2d5,
        pitched: true,
        ridgeH: 2.3,
        picnicTables: true,
      });
      continue;
    }

    if (b.id === "w158979450") {
      // Waterloo Park Gazebo West (burgundy pyramidal metal roof + cupola, cream posts, picnic tables)
      buildOpenCanopy(b, buckets, terrain, {
        clearH: 3.0,
        roofThick: 0.24,
        roofCol: 0x8b3939,
        postCol: 0xe6e0d4,
        pitched: true,
        ridgeH: 2.4,
        cupola: true,
        picnicTables: true,
      });
      continue;
    }

    if (b.id === "w1244773179" || b.id === "w1319581992") {
      // Waterloo Park Splash Pad / Promenade modern dark charcoal steel shade canopies
      buildOpenCanopy(b, buckets, terrain, {
        clearH: 3.4,
        roofThick: 0.34,
        roofCol: 0x3f444a,
        postCol: 0x363b40,
        picnicTables: true,
      });
      continue;
    }

    if (b.id === "w981464939") {
      // Waterloo Park Splash Pad Washrooms (1-storey modern concrete block + dark metal trim)
      buildStyledBuilding(b.footprint, [], {
        wallBucket: "panel",
        wallColor: 0xbcb9b2,
        accentColor: 0x4a4e54,
        trimColor: 0x45494e,
        glassColor: 0x36444e,
        roofColor: 0x62666c,
        floors: 1,
        height: 3.9,
        windowStyle: "punched",
        minWindowEdge: 12,
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w156065044") {
      build139FDB(b, buckets, terrain);
      continue;
    }

    if (b.id === "w156065009" || b.id === "w156065036") {
      // Father David Bauer Dr 2-storey residential townhouse terraces (light tan/cream + brown pitched shingle roofs)
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "siding",
        wallColor: 0xd0c7b8,
        accentColor: 0x8c725c,
        trimColor: 0x625a52,
        glassColor: 0x3b4d5c,
        roofColor: 0x8c725c,
        floors: 2,
        height: 6.8,
        windowStyle: "residential",
        pitchedRoof: true,
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w156064984") {
      buildEMSStation(b, buckets, terrain);
      continue;
    }

    if (b.id === "w155037261" || b.id === "w155037274" || b.id === "w155037258") {
      buildWestmountMansard(b, buckets, terrain);
      continue;
    }

    // Westcourt Place residential blocks (w155037272, w1180355566)
    buildStyledBuilding(b.footprint, b.holes ?? [], {
      wallBucket: "brick",
      wallColor: 0xb2a796,
      accentColor: 0x5c534c,
      trimColor: 0xe2ddd4,
      glassColor: 0x3a4c5a,
      roofColor: 0x5c534c,
      floors: 2,
      height: 7.0,
      windowStyle: "residential",
      pitchedRoof: true,
    }, buckets, terrain);
  }

  // Verified entrances (skip open roofs & elevated skybridge spans)
  const enclosedBuildings = districtBuildings.filter(
    (b) => !["w1028284843", "w1158581702", "w1158581703", "w143668910", "w158979450", "w1244773179", "w1319581992"].includes(b.id),
  );
  buildDistrictEntrances(enclosedBuildings, world, buckets, terrain, neighborRings);

  // Waterloo Park creek footbridges, baseball diamonds & armour-stone boulders
  buildWaterlooParkFeatures(buckets, terrain);

  // All 17 parking lots south of University Ave W & west of the railroad
  const wpsLots = parking.filter((l) => handledParkingIds.has(l.id));
  buildEastParkingLots(wpsLots, buckets, pavement, terrain, nearBuildings, 751209, 0.34);

  // Road lampposts along Seagram Dr, Father David Bauer Dr, Westmount Rd N & University Ave W south side
  const lampSpots: Vec2[] = [
    [392, -35], [374, -82], [356, -130], [336, -182],
    [388, -214], [435, -234], [488, -252], [545, -264], [592, -220],
    [172, -714], [228, -736], [288, -756],
    [358, -735], [412, -708], [472, -680], [536, -654], [602, -636], [672, -622], [744, -610], [818, -604],
  ];
  buildRoadLampposts(lampSpots, buckets, world.paths, pavement, terrain, nearBuildings, WPS_MIN_E, WPS_MAX_E, WPS_MIN_N, WPS_MAX_N);

  // Merge Street-View-surveyed trees + all 606 Google-Maps-satellite-verified Waterloo Park tree crowns
  // keeping strict clearance from paths, baseball diamonds, and beach volleyball court!
  const kindByCode: ("broad" | "pine" | "spruce")[] = ["broad", "pine", "spruce"];
  const inBaseballOrVolleyball = (e: number, n: number): boolean => {
    if (Math.hypot(e - 762.0, n - (-488.0)) < 15.0) return true;
    if (Math.hypot(e - 796.0, n - (-492.0)) < 17.0) return true; // Basketball court
    if (Math.hypot(e - 332.0, n - (-811.0)) < 24.0) return true; // Shell gas station forecourt
    for (const dm of WP_BASEBALL_DIAMONDS) {
      const dx = e - dm.homeE, dn = n - dm.homeN;
      const r = Math.hypot(dx, dn);
      if (r < 9.0) return true;
      if (r <= dm.outfieldR + 4.0) {
        const dot = (dx * dm.dirE + dn * dm.dirN) / Math.max(r, 1e-4);
        if (dot >= 0.64) return true; // inside the ~100° baseball sector
      }
    }
    return false;
  };
  const allTrees: SurveyedTree[] = WPS_TREES.filter(
    (t) => !pavement.inPathMask(t.e, t.n, MASK_ALL_PATHS, 2.2) && !inBaseballOrVolleyball(t.e, t.n),
  );
  for (const [e, n, kc, h] of WP_SAT_TREES) {
    if (pavement.inPathMask(e, n, MASK_ALL_PATHS, 2.6)) continue;
    if (inBaseballOrVolleyball(e, n)) continue;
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
      // Strictly south of University Ave W
      const uniN = -755 + (e - 100) * 2.52;
      if (n > uniN - 4) return true;
      // Strictly west of ION LRT / Waterloo Spur railroad
      const railE = 455 - n * 1.15;
      if (e > railE - 6) return true;
      // Clear of open Laurel Creek / Clair Creek water channels
      if (nearCreek(e, n)) return true;
      // Clear of baseball diamonds (full outfield + infield sectors) & beach volleyball court
      if (inBaseballOrVolleyball(e, n)) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
