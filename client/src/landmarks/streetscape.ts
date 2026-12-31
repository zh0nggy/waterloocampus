import { waterlooIsland } from "../a02Access";
import { hasA07Lamps } from "../a07Site";
import { hasA08Lamps } from "../a08Site";
import { A09_STOPS, hasA09Lamps, seagramPoint } from "../a09Site";
import { A23_STOPS } from "../a23Site";
import { inA10, SeagramStop } from "../a10Site";
import { hasA11Lamps } from "../a11Site";
import { hasA12Lamps } from "../a12Site";
import { hasA13Lamps } from "../a13Site";
import { hasA14Lamps } from "../a14Site";
import { hasA15Lamps } from "../a15Site";
import { hasA16Lamps, inA16, onRoadCourt } from "../a16Site";
import { onA01Approach } from "./a01Frontages";
import * as THREE from "three";
import type { Building, ParkingLot, Path, Vec2, WorldData } from "@wc/shared";
import { MASK_ANY_ROAD, MASK_WALKWAY, type PavementIndex } from "../pavement";
import type { Terrain } from "../terrain";
import {
  Accum,
  distSqToRing,
  EastBuckets,
  finalizeEastBuckets,
  makeEastBuckets,
  pointInRing,
} from "./eastShared";
import { isInColleges } from "./colleges";
import { isInColumbiaNorth } from "./columbiaNorth";
import { isInRingRoadCore } from "./ringRoadCore";
import { isInWestmountSouth } from "./westmountSouth";
import { isInWestResidences } from "./westResidences";
import { site } from "../a05Site";

/**
 * Built-areas Streetscape & Transit Furniture across ALL 9 currently built districts:
 *   1. UWP  2. University Shops Plaza  3. Engineering (E5/E6/E7)  4. Bus Terminus
 *   5. East Campus  6. Phillip Corridor  7. Lester-Columbia  8. Seagram South  9. Waterloo Park South
 *
 * Ground-truthed against Google Maps Satellite, Roadmap, and May-July 2025 Street View:
 *   - Full roadside Waterloo streetlights (arterial 9.2 m cobra-head & collector/local 7.6 m davit poles)
 *   - Signalized Ontario intersections (galvanized cantilever mast arms, iconic yellow 3-aspect
 *     signal housings, pedestrian walk/don't-walk heads)
 *   - Unsignalized / local intersections (red octagonal STOP signs)
 *   - Corridor regulatory & warning signs (speed limit numbers + yellow trail crossing signs). No other sign carries words
 *   - All 18 Google-Maps-Roadmap-verified roadside GRT bus stops (blue/white GRT bus stop blades,
 *     concrete curb aprons, and Waterloo barrel-vaulted glass-and-aluminum shelters where confirmed)
 *   - Both ION LRT stations inside the built corridor (University of Waterloo Station &
 *     Laurier-Waterloo Park Station center island platforms, yellow tactile edges, charcoal canopies, pylons)
 */

/** Bounding boxes of all 9 currently built landmark districts. */
const BUILT_BOXES: [number, number, number, number][] = [
  [430, 850, -125, 180], // UWP
  [262, 532, 96, 294],   // University Shops Plaza
  [158, 432, 152, 396],  // Engineering (E5/E6/E7)
  [115, 395, 345, 522],  // Bus Terminus
  [-30, 415, 305, 860],  // East Campus
  [265, 715, 190, 720],  // Phillip Corridor
  [240, 935, 195, 875],  // Lester-Columbia
  [455, 935, -305, 195], // Seagram South
  [110, 940, -835, 20],  // Waterloo Park South
];

function inBuiltAreas(e: number, n: number, pad = 12): boolean {
  for (let i = 0; i < BUILT_BOXES.length; i++) {
    const [x0, x1, y0, y1] = BUILT_BOXES[i];
    if (e >= x0 - pad && e <= x1 + pad && n >= y0 - pad && n <= y1 + pad) return true;
  }
  // Westmount South / Beechwood (strictly south of Westmount Rd N & west of University Ave W, plus Westmount Rd N corridor)
  if (isInWestmountSouth(e, n, -Math.max(24, pad))) return true;
  // Columbia North / R&T Park / Columbia Lake (north of Columbia St W & west of railroad, plus Columbia St W corridor)
  if (isInColumbiaNorth(e, n, -Math.max(24, pad))) return true;
  // University Colleges District, Health Services, Minota Hagey Residence & Laurel Creek Green Belt
  if (isInColleges(e, n, -Math.max(24, pad))) return true;
  // West Residences & Federation Hall (REV, MKV, V1, Tutor's Houses, Federation Hall & Laurel Creek green belts)
  if (isInWestResidences(e, n, -Math.max(24, pad))) return true;
  // Ring Road Core Campus (all buildings & roads inside and around Ring Road)
  if (isInRingRoadCore(e, n, Math.max(18, pad))) return true;
  return false;
}

/**
 * All 18 Google-Maps-Roadmap-verified roadside GRT bus stops across the 9 built districts.
 * Coordinates measured directly from gridded Google Maps Roadmap PNGs (zoom 17) and shelter
 * presence verified on May-July 2025 Street View.
 */
interface GrtBusStopSpec {
  id: string;
  e: number;
  n: number;
  routes: string;
  shelter: boolean;
  note: string;
}

const spot = (x: number, z: number) => { const [e, n] = site(x, z); return { e, n }; };
const GRT_BUS_STOPS: GrtBusStopSpec[] = [
  // University Ave W corridor
  { id: "1101", e: 582.6, n: 203.2, routes: "9 12 29 202", shelter: true, note: "Univ & Phillip WB (01_uwp_roadmap + g3Nk29uDCdHdP6wyT-a7JQ 2025-05)" },
  { id: "1102", e: 588, n: 182, routes: "9 12 29 202", shelter: true, note: "Univ & Phillip EB (01_uwp_roadmap + hIwWFV1OYbf8aBMQ9V9yPQ 2025-05)" },
  { id: "1103", e: 793, n: 304, routes: "9 12 29 202", shelter: true, note: "Univ & Sunview WB (01_uwp_roadmap + UMvikvKtuBUeXWxajTHh-w 2025-05)" },
  { id: "1104", ...A09_STOPS.east, routes: "9 12 29 202", shelter: false, note: "Univ & Seagram NB/EB (09_wps_W_roadmap + NMZn9Vrw_Qr8oHklCJKfuQ 2025-05)" },
  { id: "1105", ...A09_STOPS.west, routes: "9 12 29 202", shelter: true, note: "Univ & Seagram SB N (09_wps_W_roadmap 2026)" },
  { id: "1106", ...A09_STOPS.south, routes: "9 12 29 202", shelter: false, note: "Univ & Seagram SB S (09_wps_W_roadmap 2026)" },
  { id: "1107", e: 196, n: -476, routes: "9 12 29 202", shelter: false, note: "Univ & Ring Rd South SB (09_wps_W_roadmap 2026)" },
  { id: "1108", e: 219, n: -482, routes: "9 12 29 202", shelter: false, note: "Univ & Ring Rd South NB (7v5dOujajZwuMY6rhmMw3A 2025-05)" },
  { id: "1109", e: 122, n: -660, routes: "12 29 202", shelter: true, note: "Univ & Westmount SB N (11_wps_S_roadmap 2026)" },
  { id: "1110", e: 129.7, n: -713.5, routes: "12 29 202", shelter: false, note: "Univ & Westmount SB S (11_wps_S_roadmap 2026)" },
  // Westmount Rd N corridor
  { id: "1111", e: 199.3, n: -715.9, routes: "12 29", shelter: true, note: "Westmount & Univ EB (11_wps_S_roadmap + iTJZDn1fAfP_mBca5K2JYQ 2025-07)" },
  { id: "1112", e: 202.9, n: -745.2, routes: "12 29", shelter: false, note: "Westmount & Univ WB (11_wps_S_roadmap + iTJZDn1fAfP_mBca5K2JYQ 2025-07)" },
  // Columbia St W & Phillip St corridor
  { id: "1113", e: 23, n: 622, routes: "13 31 201", shelter: false, note: "Columbia & ION LRT WB (05_eastCampus_roadmap 2026)" },
  { id: "1114", e: 178, n: 699, routes: "13 31 201", shelter: true, note: "Columbia & Phillip WB (05_eastCampus_roadmap + gln91j__jp1AM_1EWqvgKg 2025-05)" },
  { id: "1115", e: 225, n: 694, routes: "13 31 201", shelter: true, note: "Columbia & Phillip EB (05_eastCampus_roadmap 2026)" },
  { id: "1116", e: 291, n: 654, routes: "19 31", shelter: false, note: "Phillip & Columbia NB (05_eastCampus_roadmap 2026)" },
  { id: "1117", e: 274, n: 650, routes: "19 31", shelter: true, note: "Phillip & ICON SB shelter (pqP3ZL0nvgu04EqZxYY-2g 2025-05)" },
  { id: "1118", e: 463, n: 813, routes: "13 31 201", shelter: false, note: "Columbia & Lester EB (07_lesterColumbia_roadmap 2026)" },
  // Columbia North / R&T Park / Columbia Lake corridor (01-04_road_overlay + May 2025 Street View)
  { id: "1119", e: -1001, n: 116, routes: "13 31 201", shelter: false, note: "Columbia & Columbia Lake WB (04_sw_columbia_lake_road + k9Xx22FKZCi_55fMVPCKVA 2025-05)" },
  { id: "1120", e: -1006, n: 98, routes: "13 31 201", shelter: false, note: "Columbia & Columbia Lake EB (04_sw_columbia_lake_road + k9Xx22FKZCi_55fMVPCKVA 2025-05)" },
  { id: "1121", e: -649, n: 296, routes: "13 31 201", shelter: false, note: "Columbia & Brubacher/Villages WB (01_west_lake_opentext_road + CctoXid33_E42h-7PCtVmg 2025-05)" },
  { id: "1122", e: -606, n: 296, routes: "13 31 201", shelter: false, note: "Columbia & Ring Rd EB (01_west_lake_opentext_road + CctoXid33_E42h-7PCtVmg 2025-05)" },
  { id: "1123", ...spot(32.2, -496.8), routes: "13 31", shelter: true, note: "Hagey & Columbia NB, behind the trail (satellite + D_ZXkaZghhi_9mEeKqh61Q 2015-08, 02_center_cif_fields_road + yHOzyjVoG1pBoPfSRJ1PDA 2025-05)" },
  { id: "1124", ...spot(182.5, -466.9), routes: "13 31 201", shelter: false, note: "Columbia & Optometry WB, on its pad (03_east_optometry_rt_road + f6Em-eHyuFH1Jugr3sMvqQ 2025-05)" },
  { id: "1125", e: -98, n: 542, routes: "13 31 201", shelter: false, note: "Columbia & Optometry EB (03_east_optometry_rt_road + f6Em-eHyuFH1Jugr3sMvqQ 2025-05)" },
  { id: "1126", e: -368, n: 688, routes: "13 31", shelter: false, note: "Hagey & Lot X NB (03_east_optometry_rt_road + mySlsE0zavQxDh7YFOobyA 2025-05)" },
  { id: "1127", e: -445, n: 792, routes: "13 31", shelter: false, note: "Hagey & Frank Tompa SB (02_center_cif_fields_road + XPNto5O0mNSrmH7HDtIIBQ 2025-05)" },
  { id: "1134", ...spot(-36, -473.1), routes: "13 31 201", shelter: true, note: "Columbia & Hagey WB, behind the sidewalk (satellite)" },
  // University Colleges / Ring Rd West corridor
  { id: "1128", e: -52, n: -303, routes: "9 13 30", shelter: false, note: "Ring Rd @ EV3 / Colleges EB (04_east_mhr_creek_roadmap + Cvsx3CokuHoshC7JxFoerQ 2025-05)" },
  // West Residences / Federation Hall corridor
  { id: "1129", e: -401, n: 244, routes: "9 13 30", shelter: true, note: "Ring Rd @ Federation Hall / Villages Rd (04_fedhall_north_roadmap + 6pvF7cO2Shs3C6mpudGoIA 2025-05)" },
  // Ring Road Core corridor (01/02/04/05 road overlays + May 2025 Street View)
  { id: "1130", e: -230, n: 390, routes: "9 13 30", shelter: false, note: "Ring Rd @ BMH / AHS Expansion (01_nw_pac_bmh_roadmap + ou17fyiGY7O5hWeQ-FDhYw 2025-05)" },
  { id: "1131", e: 105, n: 295, routes: "9 13 19 30 31", shelter: false, note: "Ring Rd @ Davis Centre NW (02_n_math_dc_roadmap + zC201TK7GrUqiPCgTn7zAA 2025-05)" },
  { id: "1132", e: 144, n: 238, routes: "9 13 19 30 31", shelter: true, note: "Ring Rd @ Davis Centre SE shelter replacing w1488890722 (02_n_math_dc_roadmap + w-W07F12vi-Lf_6Rp_K3Iw 2025-05)" },
  { id: "1133", e: 222, n: -205, routes: "9 13 30", shelter: true, note: "Ring Rd @ South Campus Hall shelter replacing w1488890714 (05_south_arts_roadmap + okDXDsifL6xgReA4TSDApA 2025-05)" },
];

/** Signalized major intersections verified on May-July 2025 Street View. */
interface SignalizedIntersectionSpec {
  e: number;
  n: number;
  streetA: string;
  streetB: string;
  dirA: Vec2; // Unit vector along street A
  dirB: Vec2; // Unit vector along street B
  note: string;
  /** Posts set by hand, by their corner in the list below. */
  posts?: Record<number, Vec2>;
}

const SIGNALIZED_INTERSECTIONS: SignalizedIntersectionSpec[] = [
  { e: 544.0, n: 170.7, streetA: "UNIVERSITY AVE W", streetB: "PHILLIP ST", dirA: [0.89, 0.45], dirB: [-0.46, 0.89], note: "3ytcvmyJTvciRqCA-9X-Rw 2025-05",
    posts: { 0: site(620.2, 165), 2: site(602.9, 168.2) } }, // on the verges beside the bike lane
  { e: 726.0, n: 264.0, streetA: "UNIVERSITY AVE W", streetB: "LESTER ST", dirA: [0.89, 0.45], dirB: [-0.46, 0.89], note: "HdqIliVltos95gsBW3kPpQ 2025-05" },
  { e: 822.9, n: 308.3, streetA: "UNIVERSITY AVE W", streetB: "SUNVIEW ST", dirA: [0.89, 0.45], dirB: [-0.46, 0.89], note: "Google Maps + Street View 2025-05" },
  { e: 914.9, n: 358.3, streetA: "UNIVERSITY AVE W", streetB: "ALBERT ST", dirA: [0.89, 0.45], dirB: [-0.46, 0.89], note: "Google Maps 2026" },
  { e: 312.0, n: -201.0, streetA: "UNIVERSITY AVE W", streetB: "SEAGRAM DR", dirA: [0.34, 0.94], dirB: [0.91, -0.41], note: "tIsrjhM05wQEZx3Bqz-P5A 2025-05",
    posts: { 0: seagramPoint(102.9, 91.9), 1: seagramPoint(78.4, 60.2), 2: seagramPoint(78.6, 90.7), 3: seagramPoint(105.5, 59.4) } },
  { e: 133.3, n: -691.0, streetA: "UNIVERSITY AVE W", streetB: "WESTMOUNT RD N", dirA: [0.34, 0.94], dirB: [0.80, -0.60], note: "mOKgLFeaQIh5szafhoZQbw 2025-05" },
  { e: -187.0, n: -521.0, streetA: "WESTMOUNT RD N", streetB: "LONGFELLOW DR", dirA: [0.83, -0.56], dirB: [0.70, 0.71], note: "ZZouhcHio2BB3sGLqa_XxA 2025-07" },
  { e: 247.3, n: 716.6, streetA: "COLUMBIA ST W", streetB: "PHILLIP ST", dirA: [0.89, 0.45], dirB: [-0.45, 0.89], note: "wUO9Jfw0iGjfxg5sDJgb6A 2025-05" },
  { e: 432.9, n: 807.3, streetA: "COLUMBIA ST W", streetB: "LESTER ST", dirA: [0.89, 0.45], dirB: [-0.45, 0.89], note: "kZVkqP4IHZo6FXJtJp-8Pw 2025-05" },
  { e: 370.9, n: 488.4, streetA: "PHILLIP ST", streetB: "TRANSIT PLAZA RD", dirA: [-0.46, 0.89], dirB: [0.88, 0.47], note: "tsXAp4fR5bYCZcwZWHLaWg 2025-05" },
  { e: 903.9, n: 46.9, streetA: "SEAGRAM DR", streetB: "ALBERT ST", dirA: [0.80, 0.60], dirB: [-0.48, 0.88], note: "08_seagramSouth_roadmap 2026" },
  { e: -270.0, n: 471.0, streetA: "COLUMBIA ST W", streetB: "HAGEY BLVD", dirA: [0.89, 0.45], dirB: [-0.45, 0.89], note: "yHOzyjVoG1pBoPfSRJ1PDA 2025-05",
    posts: { 0: site(32.6, -471.2) } }, // on the paved corner, behind its round kerb
];

/** Stop-controlled & local intersections (STOP signs + crossed green Waterloo street-name blades). */
interface LocalIntersectionSpec {
  e: number;
  n: number;
  mainStreet: string;
  minorStreet: string;
  mainDir: Vec2;
  minorDir: Vec2;
  stopSigns: boolean;
}

const LOCAL_INTERSECTIONS: LocalIntersectionSpec[] = [
  { e: 553.9, n: 581.0, mainStreet: "LESTER ST", minorStreet: "HICKORY ST W", mainDir: [-0.45, 0.89], minorDir: [0.89, 0.45], stopSigns: true },
  { e: 653.9, n: 629.4, mainStreet: "HICKORY ST W", minorStreet: "SUNVIEW ST", mainDir: [0.89, 0.45], minorDir: [-0.45, 0.89], stopSigns: true },
  { e: 743.6, n: 674.3, mainStreet: "ALBERT ST", minorStreet: "HICKORY ST W", mainDir: [-0.45, 0.89], minorDir: [0.89, 0.45], stopSigns: true },
  { e: 830.4, n: 720.9, mainStreet: "HICKORY ST W", minorStreet: "HEMLOCK ST", mainDir: [0.89, 0.45], minorDir: [-0.45, 0.89], stopSigns: true },
  { e: 535.4, n: 856.3, mainStreet: "COLUMBIA ST W", minorStreet: "BATAVIA PL", mainDir: [0.89, 0.45], minorDir: [-0.45, 0.89], stopSigns: true },
  { e: 369.1, n: -16.8, mainStreet: "UNIVERSITY AVE W", minorStreet: "RING RD", mainDir: [0.34, 0.94], minorDir: [-0.72, 0.69], stopSigns: false },
  { e: 215.0, n: -485.0, mainStreet: "UNIVERSITY AVE W", minorStreet: "RING RD", mainDir: [0.34, 0.94], minorDir: [-0.88, 0.47], stopSigns: true },
  { e: 525.0, n: -658.0, mainStreet: "FATHER DAVID BAUER DR", minorStreet: "WATERLOO PARK DR", mainDir: [0.89, 0.45], minorDir: [-0.45, 0.89], stopSigns: true },
  { e: 735.0, n: -612.0, mainStreet: "FATHER DAVID BAUER DR", minorStreet: "WMRC ENTRY", mainDir: [0.98, 0.18], minorDir: [-0.22, 0.97], stopSigns: true },
  { e: 87.3, n: 338.5, mainStreet: "RING RD", minorStreet: "TRANSIT PLAZA RD", mainDir: [-0.56, 0.83], minorDir: [0.88, 0.47], stopSigns: true },
  // Westmount South / Beechwood intersections (verified on May-July 2025 Street View & Google Maps Roadmap)
  { e: -470.4, n: -220.9, mainStreet: "WESTMOUNT RD N", minorStreet: "THE LIONS GATE", mainDir: [0.74, -0.67], minorDir: [-0.67, -0.74], stopSigns: true },
  { e: -713.0, n: -153.0, mainStreet: "WESTMOUNT RD N", minorStreet: "OLD POST RD", mainDir: [-0.98, -0.21], minorDir: [-0.18, 0.98], stopSigns: true },
  { e: -678.0, n: -314.2, mainStreet: "THE LIONS GATE", minorStreet: "LIONS CT", mainDir: [-0.90, -0.44], minorDir: [0.47, -0.89], stopSigns: true },
  { e: -598.6, n: -507.0, mainStreet: "SHAKESPEARE DR", minorStreet: "LONGFELLOW DR", mainDir: [-0.90, -0.44], minorDir: [0.51, -0.86], stopSigns: true },
  { e: -399.3, n: -593.5, mainStreet: "LONGFELLOW DR", minorStreet: "MOHAWK AVE", mainDir: [0.92, -0.38], minorDir: [-0.48, -0.87], stopSigns: true },
  { e: -288.9, n: -597.5, mainStreet: "LONGFELLOW DR", minorStreet: "TENNYSON PL", mainDir: [0.90, 0.44], minorDir: [-0.35, 0.94], stopSigns: true },
  { e: -233.9, n: -565.5, mainStreet: "LONGFELLOW DR", minorStreet: "IROQUOIS PL", mainDir: [0.74, 0.68], minorDir: [-0.72, 0.69], stopSigns: true },
  { e: -185.5, n: -611.7, mainStreet: "IROQUOIS PL", minorStreet: "ALGONQUIN DR", mainDir: [-0.72, 0.69], minorDir: [0.53, 0.85], stopSigns: true },
  { e: -274.3, n: -703.8, mainStreet: "ALGONQUIN DR", minorStreet: "APACHE DR", mainDir: [0.91, 0.41], minorDir: [0.19, -0.98], stopSigns: true },
  { e: -730.4, n: -666.6, mainStreet: "SHAKESPEARE DR", minorStreet: "MOHAWK AVE", mainDir: [0.21, -0.98], minorDir: [-0.97, -0.25], stopSigns: true },
  { e: -722.6, n: -703.2, mainStreet: "SHAKESPEARE DR", minorStreet: "BROWNING PL", mainDir: [0.30, -0.95], minorDir: [-0.96, -0.28], stopSigns: true },
  { e: -834.8, n: -288.2, mainStreet: "OLD POST RD", minorStreet: "ACADEMY CRES", mainDir: [0.78, 0.63], minorDir: [-0.72, 0.70], stopSigns: true },
  { e: -893.9, n: -353.8, mainStreet: "OLD POST RD", minorStreet: "ACADEMY CRES", mainDir: [0.49, 0.87], minorDir: [0.94, -0.34], stopSigns: true },
  { e: -919.1, n: -411.1, mainStreet: "OLD POST RD", minorStreet: "POST HORN PL", mainDir: [0.40, 0.92], minorDir: [0.91, -0.41], stopSigns: true },
  { e: -1015.2, n: -409.9, mainStreet: "OLD POST RD", minorStreet: "OLD POST CROSSING", mainDir: [0.93, -0.38], minorDir: [-0.40, -0.92], stopSigns: true },
  { e: -1045.0, n: -526.6, mainStreet: "CRAIGLEITH DR", minorStreet: "OLD POST CROSSING", mainDir: [-1.00, 0.02], minorDir: [-0.14, -0.99], stopSigns: true },
  { e: -980.0, n: -594.3, mainStreet: "CRAIGLEITH DR", minorStreet: "COMBERMERE CRES", mainDir: [-0.61, 0.79], minorDir: [0.79, 0.62], stopSigns: true },
  { e: -951.4, n: -691.6, mainStreet: "CRAIGLEITH DR", minorStreet: "COMBERMERE CRES", mainDir: [-0.16, 0.99], minorDir: [-0.98, -0.21], stopSigns: true },
  // Columbia North / R&T Park local intersections (verified on May 2025 Street View & Google Maps Roadmap)
  { e: -625.0, n: 295.0, mainStreet: "COLUMBIA ST W", minorStreet: "RING RD", mainDir: [0.89, 0.45], minorDir: [-0.45, 0.89], stopSigns: true },
  { e: -340.0, n: 606.0, mainStreet: "HAGEY BLVD", minorStreet: "OPTOMETRY DR", mainDir: [-0.45, 0.89], minorDir: [0.89, 0.45], stopSigns: true },
  { e: -745.0, n: 600.0, mainStreet: "FRANK TOMPA DR", minorStreet: "BRUBACHER RD", mainDir: [0.89, 0.45], minorDir: [-0.45, 0.89], stopSigns: true },
  { e: -105.0, n: 550.0, mainStreet: "COLUMBIA ST W", minorStreet: "LOT OV ENTRY", mainDir: [0.89, 0.45], minorDir: [-0.45, 0.89], stopSigns: true },
  // University Colleges / Westmount Rd N & Ring Rd South intersections (May 2025 Street View & Google Maps Roadmap)
  { e: -516.0, n: -178.0, mainStreet: "WESTMOUNT RD N", minorStreet: "UW CAMPUS LN", mainDir: [0.86, -0.51], minorDir: [0.82, 0.57], stopSigns: true },
  { e: 116.0, n: -536.0, mainStreet: "RING RD", minorStreet: "MINOTA HAGEY DR", mainDir: [0.88, -0.47], minorDir: [-0.94, -0.34], stopSigns: true },
  // West Residences & Federation Hall intersections (exact world.json road junctions, May 2025 Street View & Roadmap)
  { e: -410.6, n: 234.4, mainStreet: "RING RD", minorStreet: "VILLAGES RD", mainDir: [0.06, 1.00], minorDir: [-0.90, 0.44], stopSigns: true },
  { e: -827.5, n: 122.0, mainStreet: "VILLAGES RD", minorStreet: "REV RD", mainDir: [0.89, 0.45], minorDir: [-0.14, -0.99], stopSigns: true },
  { e: -736.9, n: 165.7, mainStreet: "VILLAGES RD", minorStreet: "W CULDESAC", mainDir: [0.89, 0.45], minorDir: [0.46, -0.89], stopSigns: true },
  // Ring Road Core north entrance intersection (exact world.json road junction, May 2025 Street View & Roadmap)
  { e: -234.6, n: 394.2, mainStreet: "RING RD", minorStreet: "NORTH CAMPUS RD", mainDir: [0.89, 0.45], minorDir: [-0.46, 0.89], stopSigns: true },
];

/**
 * Both ION LRT stations inside the 9 built districts (measured directly from world.json tracks
 * and verified from May 2025 Street View B1yX9cMWJW2dZOlUFfqLOw & Google Maps satellite).
 */
interface IonStationSpec {
  name: string;
  shortLabel: string;
  startE: number;
  startN: number;
  endE: number;
  endN: number;
  width: number;
  note: string;
}

const ION_LRT_STATIONS: IonStationSpec[] = [
  {
    name: "University of Waterloo Station",
    shortLabel: "U OF WATERLOO",
    startE: waterlooIsland.south[0], startN: waterlooIsland.south[1],
    endE: waterlooIsland.north[0], endN: waterlooIsland.north[1],
    width: waterlooIsland.width,
    note: "Center island between ION rail[1] & rail[23], satellite 03_engineering_sat_overlay 2026",
  },
  {
    name: "Laurier-Waterloo Park Station",
    shortLabel: "LAURIER-WATERLOO PK",
    startE: SeagramStop.from[0], startN: SeagramStop.from[1],
    endE: SeagramStop.to[0], endN: SeagramStop.to[1],
    width: 2 * SeagramStop.half,
    note: "Center island south of Seagram Dr crossing, pano B1yX9cMWJW2dZOlUFfqLOw 2025-05",
  },
];

// ---------- Procedural Canvas Sign Textures (cached per unique label) ----------

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvasTex(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  draw(ctx);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(key, tex);
  return tex;
}

/** Red octagonal STOP sign with a white border, the only lettered sign on campus. */
function stopSignTexture(): THREE.CanvasTexture {
  return makeCanvasTex("sign:STOP", 256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    const drawOct = (r: number) => {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI / 8) + (i * Math.PI) / 4;
        const x = 128 + Math.cos(a) * r;
        const y = 128 + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
    };
    drawOct(124);
    ctx.fillStyle = "#c81e1e";
    ctx.fill();
    drawOct(114);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 72px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("STOP", 128, 132);
  });
}

/** Speed limit sign with its number alone (verified in Street View HdqIliVltos95gsBW3kPpQ). */
function speedLimitTexture(limit = "50"): THREE.CanvasTexture {
  return makeCanvasTex(`sign:MAX${limit}`, 192, 256, (ctx) => {
    ctx.fillStyle = "#f4f5f6";
    ctx.fillRect(0, 0, 192, 256);
    ctx.strokeStyle = "#181a1c";
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 172, 236);
    ctx.fillStyle = "#181a1c";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 120px sans-serif";
    ctx.fillText(limit, 96, 134);
  });
}

/** Yellow diamond pedestrian/trail crossing warning sign (verified in Street View tsXAp4fR5bYCZcwZWHLaWg). */
function crossingWarnTexture(): THREE.CanvasTexture {
  return makeCanvasTex("sign:XING", 256, 256, (ctx) => {
    ctx.clearRect(0, 0, 256, 256);
    ctx.beginPath();
    ctx.moveTo(128, 8); ctx.lineTo(248, 128); ctx.lineTo(128, 248); ctx.lineTo(8, 128);
    ctx.closePath();
    ctx.fillStyle = "#f2b81c";
    ctx.fill();
    ctx.strokeStyle = "#181818";
    ctx.lineWidth = 10;
    ctx.stroke();
    // Stylized pedestrian / crosswalk symbol
    ctx.fillStyle = "#181818";
    ctx.beginPath(); ctx.arc(128, 78, 14, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(120, 96, 16, 46);
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(128, 140); ctx.lineTo(106, 184); ctx.moveTo(128, 140); ctx.lineTo(150, 184); ctx.stroke();
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(96, 118); ctx.lineTo(160, 118); ctx.stroke();
  });
}

/** Grand River Transit (GRT) royal-blue & white bus stop blade (verified in 7v5dOujajZwuMY6rhmMw3A 2025-05). */
function grtBusStopTexture(): THREE.CanvasTexture {
  return makeCanvasTex("sign:BUS", 192, 384, (ctx) => {
    ctx.fillStyle = "#f4f6f8";
    ctx.fillRect(0, 0, 192, 384);
    // Top royal-blue GRT header with bus silhouette
    ctx.fillStyle = "#005daa";
    ctx.fillRect(0, 0, 192, 112);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(58, 24, 76, 62);
    ctx.fillStyle = "#005daa";
    ctx.fillRect(66, 32, 60, 28);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath(); ctx.arc(72, 92, 7, 0, Math.PI * 2); ctx.arc(120, 92, 7, 0, Math.PI * 2); ctx.fill();
    // Bottom royal-blue GRT stripe
    ctx.fillStyle = "#005daa";
    ctx.fillRect(0, 304, 192, 80);
  });
}

/** ION Light Rail station header pylon sign (dark charcoal with an ION blue band). */
function ionStationTexture(): THREE.CanvasTexture {
  return makeCanvasTex("sign:ION", 512, 192, (ctx) => {
    ctx.fillStyle = "#262b30";
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = "#0078c8";
    ctx.fillRect(0, 0, 512, 54);
  });
}

// ---------- Sign Plate Helper (Proper Non-Mirrored Two-Sided Sign Plates) ----------

const backPlateMat = new THREE.MeshLambertMaterial({ color: 0x9aa0a6, side: THREE.FrontSide });
const signMatCache = new Map<string, THREE.MeshLambertMaterial>();
const signGeoCache = new Map<string, THREE.PlaneGeometry>();

function addSignPlate(
  group: THREE.Group,
  e: number,
  y: number,
  n: number,
  w: number,
  h: number,
  faceE: number,
  faceN: number,
  tex: THREE.CanvasTexture,
  transparent = false,
  bothSidesReadable = true,
): void {
  const fl = Math.hypot(faceE, faceN) || 1;
  const nx = faceE / fl, nn = faceN / fl;
  const matKey = `${tex.uuid}:${transparent ? 1 : 0}`;
  let mat = signMatCache.get(matKey);
  if (!mat) {
    mat = new THREE.MeshLambertMaterial({
      map: tex,
      side: THREE.FrontSide,
      transparent,
      alphaTest: transparent ? 0.45 : 0,
    });
    signMatCache.set(matKey, mat);
  }
  const rotY = Math.atan2(nx, -nn);
  const geoKey = `${w}:${h}`;
  let geo = signGeoCache.get(geoKey);
  if (!geo) {
    geo = new THREE.PlaneGeometry(w, h);
    signGeoCache.set(geoKey, geo);
  }

  // Front face (+normal)
  const front = new THREE.Mesh(geo, mat);
  front.position.set(e + nx * 0.015, y, -(n + nn * 0.015));
  front.rotation.y = rotY;
  group.add(front);

  // Back face (-normal): readable left-to-right on street/transit signs, plain aluminum back on STOP/speed signs
  const back = new THREE.Mesh(geo, bothSidesReadable ? mat : (transparent ? mat : backPlateMat));
  back.position.set(e - nx * 0.015, y, -(n - nn * 0.015));
  back.rotation.y = rotY + Math.PI;
  group.add(back);
}

/** Add a continuous 3D sloped tube/beam between two world points [x, y, z]. */
function addSlopedTube(
  acc: EastBuckets["trim"],
  a: [number, number, number],
  b: [number, number, number],
  thick: number,
  col: THREE.Color,
): void {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return;
  const hx = Math.hypot(dx, dz) || 1e-4;
  const rx = -dz / hx, rz = dx / hx;
  const ux = -(dy * dx) / (len * hx), uy = hx / len, uz = -(dy * dz) / (len * hx);
  const ht = thick * 0.5;
  const p = (base: [number, number, number], sr: number, su: number): [number, number, number] => [
    base[0] + rx * (sr * ht) + ux * (su * ht),
    base[1] + uy * (su * ht),
    base[2] + rz * (sr * ht) + uz * (su * ht),
  ];
  const a0 = p(a, -1, -1), a1 = p(a, 1, -1), a2 = p(a, 1, 1), a3 = p(a, -1, 1);
  const b0 = p(b, -1, -1), b1 = p(b, 1, -1), b2 = p(b, 1, 1), b3 = p(b, -1, 1);
  acc.quad(a3, a2, b2, b3, col);
  acc.quad(a0, b0, b1, a1, col);
  acc.quad(a1, b1, b2, a2, col);
  acc.quad(a0, a3, b3, b0, col);
}

// ---------- Streetlight Builders (Verified on Waterloo May-July 2025 Street View) ----------

/** Tall arterial galvanized steel cobra-head streetlight (~9.2 m) with smooth upward-sweeping davit arm. */
function addArterialCobraLight(buckets: EastBuckets, e: number, n: number, y: number, armYaw: number): void {
  const steelCol = new THREE.Color(0x9ca2a8);
  const darkCol = new THREE.Color(0x4c5258);
  const baseCol = new THREE.Color(0x7c8288);
  const glowCol = new THREE.Color(0xfff6dc);

  // Concrete pedestal base + tapered galvanized shaft
  buckets.trim.prism(e, n, y - 0.15, y + 0.45, 0.22, 0.19, 8, baseCol, true);
  buckets.trim.prism(e, n, y + 0.45, y + 8.55, 0.12, 0.072, 8, steelCol, true);

  // Smooth continuous upward-arching davit arm (3 sloped chords joined cleanly end-to-end)
  const c = Math.cos(armYaw), s = Math.sin(armYaw);
  const pts: [number, number, number][] = [
    [e, y + 8.48, -n],
    [e + c * 0.72, y + 8.84, -(n + s * 0.72)],
    [e + c * 1.52, y + 9.04, -(n + s * 1.52)],
    [e + c * 2.28, y + 9.10, -(n + s * 2.28)],
  ];
  for (let k = 0; k < pts.length - 1; k++) {
    addSlopedTube(buckets.trim, pts[k], pts[k + 1], 0.085 - k * 0.008, steelCol);
  }
  // Slim LED cobra-head luminaire housing + warm glowing underside lens
  const le = e + c * 2.38, ln = n + s * 2.38;
  buckets.trim.box(le, y + 9.10, -ln, 0.72, 0.12, 0.28, armYaw, darkCol);
  buckets.glow.box(le, y + 9.02, -ln, 0.56, 0.04, 0.22, armYaw, glowCol);
}

/** Collector / residential Waterloo concrete-or-galvanized streetlight (~7.5 m) with angled arm. */
function addCollectorStreetlight(buckets: EastBuckets, e: number, n: number, y: number, armYaw: number): void {
  const poleCol = new THREE.Color(0x8a9096);
  const armCol = new THREE.Color(0x767c82);
  const glowCol = new THREE.Color(0xfff4d6);

  buckets.trim.prism(e, n, y - 0.15, y + 7.2, 0.12, 0.075, 7, poleCol, true);
  const c = Math.cos(armYaw), s = Math.sin(armYaw);
  buckets.trim.box(e + c * 0.85, y + 7.12, -(n + s * 0.85), 1.75, 0.07, 0.07, armYaw, armCol);
  // Diagonal brace beneath arm
  buckets.trim.box(e + c * 0.45, y + 6.72, -(n + s * 0.45), 0.95, 0.05, 0.05, armYaw, armCol);
  const le = e + c * 1.72, ln = n + s * 1.72;
  buckets.trim.box(le, y + 7.06, -ln, 0.58, 0.11, 0.24, armYaw, new THREE.Color(0x4a5056));
  buckets.glow.box(le, y + 6.99, -ln, 0.44, 0.04, 0.18, armYaw, glowCol);
}

// ---------- Ontario Signalized Intersection Mast Arm + Traffic Lights + Green Street Sign ----------

function addTrafficSignalPole(
  buckets: EastBuckets,
  _signGroup: THREE.Group,
  e: number,
  n: number,
  y: number,
  armDirE: number,
  armDirN: number,
  faceDirE: number,
  faceDirN: number,
  armLen = 7.4,
): void {
  const steelCol = new THREE.Color(0x9ea4aa);
  const darkCol = new THREE.Color(0x282c30);
  const yellowHeadCol = new THREE.Color(0xe6b414); // Iconic Ontario safety-yellow traffic signal housing!
  const redCol = new THREE.Color(0xe63228);
  const amberCol = new THREE.Color(0xf0a818);
  const greenCol = new THREE.Color(0x22c858);
  const armYaw = Math.atan2(armDirN, armDirE);

  // Heavy galvanized vertical signal mast (~6.8 m) + pedestrian push-button box
  buckets.trim.prism(e, n, y - 0.2, y + 0.35, 0.26, 0.22, 8, new THREE.Color(0x7c8288), true);
  buckets.trim.prism(e, n, y + 0.35, y + 6.75, 0.16, 0.11, 8, steelCol, true);
  // Horizontal cantilever mast arm reaching out over the lanes
  const amE = e + armDirE * (armLen * 0.5);
  const amN = n + armDirN * (armLen * 0.5);
  buckets.trim.box(amE, y + 6.15, -amN, armLen, 0.16, 0.14, armYaw, steelCol);

  // Helper: vertical 3-aspect Ontario yellow signal head at (he, hy, hn) facing (faceDirE, faceDirN)
  const addSignalHead = (he: number, hy: number, hn: number, scale = 1.0) => {
    const hYaw = Math.atan2(faceDirN, faceDirE);
    // Yellow housing box
    buckets.paint.box(he, hy, -hn, 0.26 * scale, 1.08 * scale, 0.36 * scale, hYaw, yellowHeadCol);
    // Dark recessed face plate slightly forward toward approaching traffic
    const fx = he + faceDirE * (0.14 * scale), fn = hn + faceDirN * (0.14 * scale);
    buckets.trim.box(fx, hy, -fn, 0.04, 0.98 * scale, 0.28 * scale, hYaw, darkCol);
    // Red (top), Amber (mid), Green (bottom) lenses
    const lx = he + faceDirE * (0.165 * scale), ln = hn + faceDirN * (0.165 * scale);
    buckets.glow.box(lx, hy + 0.31 * scale, -ln, 0.03, 0.21 * scale, 0.21 * scale, hYaw, redCol);
    buckets.glow.box(lx, hy, -ln, 0.03, 0.21 * scale, 0.21 * scale, hYaw, amberCol);
    buckets.glow.box(lx, hy - 0.31 * scale, -ln, 0.03, 0.21 * scale, 0.21 * scale, hYaw, greenCol);
  };

  // Primary overhead signal head at end of mast arm + secondary mid-arm head
  addSignalHead(e + armDirE * (armLen - 0.4), y + 5.95, n + armDirN * (armLen - 0.4), 1.05);
  addSignalHead(e + armDirE * (armLen * 0.45), y + 5.95, n + armDirN * (armLen * 0.45), 0.95);
  // Lower pedestrian walk/don't-walk signal housing on the mast shaft at y + 2.85 m
  const pedE = e + armDirE * 0.26, pedN = n + armDirN * 0.26;
  buckets.trim.box(pedE, y + 2.85, -pedN, 0.32, 0.44, 0.32, armYaw, darkCol);
  buckets.glow.box(pedE + armDirE * 0.16, y + 2.85, -(pedN + armDirN * 0.16), 0.03, 0.24, 0.22, armYaw, new THREE.Color(0xf4f6f8));
}

// ---------- GRT Bus Stop (Blue/White Pole + Concrete Pad + Optional Barrel-Vaulted Glass Shelter) ----------

function addGrtBusStop(
  buckets: EastBuckets,
  signGroup: THREE.Group,
  e: number,
  n: number,
  y: number,
  roadDirE: number,
  roadDirN: number,
  toRoadE: number,
  toRoadN: number,
  spec: GrtBusStopSpec,
  glazing: Accum,
  low = y,
): void {
  const poleCol = new THREE.Color(0x9aa0a6);
  const frameCol = new THREE.Color(0xb8bec4);
  const roofCol = new THREE.Color(0x7c868e);
  const glassCol = new THREE.Color(0x9cb8ca);
  const benchWood = new THREE.Color(0x7a6654);
  const padCol = new THREE.Color(0xd2cfc6);
  const binCol = new THREE.Color(0x3a4046);

  const yawRoad = Math.atan2(roadDirN, roadDirE);

  // Concrete boarding apron. It stands just clear of the highest ground under it and reaches down below the lowest
  buckets.panel.box(e, (y + 0.08 + low - 0.15) / 2, -n, spec.shelter ? 4.6 : 1.9, y - low + 0.23, 1.9, yawRoad, padCol, 2, 2);

  // Galvanized U-channel GRT Bus Stop pole at upstream curb corner of boarding pad
  const poleE = e + roadDirE * (spec.shelter ? 2.0 : 0) + toRoadE * 0.55;
  const poleN = n + roadDirN * (spec.shelter ? 2.0 : 0) + toRoadN * 0.55;
  const py = y;
  buckets.trim.prism(poleE, poleN, py - 0.1, py + 2.65, 0.032, 0.032, 6, poleCol, true);
  // Double-sided blue/white GRT bus stop sign blade facing approaching buses along road
  addSignPlate(
    signGroup,
    poleE,
    py + 2.38,
    poleN,
    0.34,
    0.68,
    roadDirE,
    roadDirN,
    grtBusStopTexture(),
  );

  if (!spec.shelter) return;

  // Authentic Waterloo GRT barrel-vaulted glass-and-aluminum bus shelter (verified in hIwWFV1OYbf8aBMQ9V9yPQ 2025-05)
  const shE = e - toRoadE * 0.25;
  const shN = n - toRoadN * 0.25;
  const shW = 3.55, shD = 1.48, shH = 2.42;

  // 6 slim anodized aluminum vertical posts (3 rear, 2 front sides, 1 mid)
  const posts: [number, number][] = [
    [-shW * 0.48, -shD * 0.46],
    [0, -shD * 0.46],
    [shW * 0.48, -shD * 0.46],
    [-shW * 0.48, shD * 0.46],
    [shW * 0.48, shD * 0.46],
  ];
  for (const [lu, lv] of posts) {
    const pe = shE + roadDirE * lu + toRoadE * lv;
    const pn = shN + roadDirN * lu + toRoadN * lv;
    buckets.trim.prism(pe, pn, py - 0.05, py + shH, 0.045, 0.045, 6, frameCol, true);
  }

  // Clear glazed rear windbreak wall & two side windbreak glass panels
  const backE = shE - toRoadE * (shD * 0.46);
  const backN = shN - toRoadN * (shD * 0.46);
  glazing.box(backE, py + 1.25, -backN, shW * 0.94, 2.02, 0.04, yawRoad, glassCol);
  buckets.trim.box(backE, py + 0.22, -backN, shW * 0.96, 0.08, 0.07, yawRoad, frameCol);
  buckets.trim.box(backE, py + 2.30, -backN, shW * 0.96, 0.08, 0.07, yawRoad, frameCol);

  for (const s of [-1, 1]) {
    const se = shE + roadDirE * (s * shW * 0.48);
    const sn = shN + roadDirN * (s * shW * 0.48);
    glazing.box(se, py + 1.25, -sn, 0.04, 2.02, shD * 0.88, yawRoad, glassCol);
    buckets.trim.box(se, py + 2.30, -sn, 0.07, 0.08, shD * 0.94, yawRoad, frameCol);
  }

  // Barrel-vaulted curved roof canopy (3-chord arch across depth)
  const archOffsets: [number, number][] = [
    [-shD * 0.42, 0.04],
    [0, 0.22],
    [shD * 0.42, 0.04],
  ];
  for (const [lv, dh] of archOffsets) {
    const re = shE + toRoadE * lv, rn = shN + toRoadN * lv;
    buckets.roof.box(re, py + shH + dh, -rn, shW + 0.24, 0.08, shD * 0.44, yawRoad, roofCol);
  }
  // Curved aluminum front fascia lip
  buckets.trim.box(shE + toRoadE * (shD * 0.56), py + shH, -(shN + toRoadN * (shD * 0.56)), shW + 0.26, 0.11, 0.08, yawRoad, frameCol);

  // Interior passenger bench + sidewalk waste receptacle
  const benchE = shE - toRoadE * (shD * 0.24);
  const benchN = shN - toRoadN * (shD * 0.24);
  buckets.panel.box(benchE, py + 0.46, -benchN, 2.25, 0.08, 0.42, yawRoad, benchWood);
  for (const s of [-0.85, 0.85]) {
    const le = benchE + roadDirE * s, ln = benchN + roadDirN * s;
    buckets.trim.box(le, py + 0.23, -ln, 0.08, 0.44, 0.36, yawRoad, binCol);
  }
  // On the pad, beside the end panel
  const wasteE = shE - roadDirE * 2;
  const wasteN = shN - roadDirN * 2;
  buckets.trim.prism(wasteE, wasteN, py, py + 0.92, 0.26, 0.28, 8, binCol, true);
}

// ---------- ION LRT Center Island Station Platform Builder ----------

function buildIonLrtStation(
  buckets: EastBuckets,
  signGroup: THREE.Group,
  spec: IonStationSpec,
  terrain: Terrain,
): void {
  const dx = spec.endE - spec.startE, dn = spec.endN - spec.startN;
  const len = Math.hypot(dx, dn);
  if (len < 10) return;
  const ux = dx / len, un = dn / len;
  const vx = -un, vn = ux;
  const yaw = Math.atan2(un, ux);

  const deckCol = new THREE.Color(0xc8c5bc);
  const sideCol = new THREE.Color(0x929490);
  const tactileCol = new THREE.Color(0xe6b41c); // Bright yellow ION LRT safety tactile strip!
  const canopyCol = new THREE.Color(0x3a4046);
  const glassCol = new THREE.Color(0x7c9cb0);
  const pylonCol = new THREE.Color(0x2c3238);
  const glowCol = new THREE.Color(0xfff4d8);

  const segs = Math.max(8, Math.ceil(len / 4.5));
  const hw = spec.width * 0.5;
  const platH = 0.38; // Raised low-floor LRT boarding height above rail tie grade
  // The platform beside Seagram is drawn with its ramps in the A10 builder.
  const stop = spec.startE === SeagramStop.from[0] ? terrain.seagramStop : undefined;
  const baseAt = (e: number, n: number): number => { const deck = stop?.height(e, n); return deck === undefined ? terrain.heightAt(e, n) : deck - platH - 0.02; };

  // 1. Continuous terrain-following raised concrete island platform + twin yellow tactile edges
  for (let i = 0; i < segs && !stop; i++) {
    const f0 = i / segs, f1 = (i + 1) / segs, fm = (f0 + f1) * 0.5;
    const se = spec.startE + dx * fm, sn = spec.startN + dn * fm;
    const segLen = (len / segs) + 0.08;
    const baseY = terrain.heightAt(se, sn);
    buckets.panel.box(se, baseY + platH * 0.5 - 0.15, -sn, segLen, platH + 0.30, spec.width, yaw, sideCol, 4, 1);
    buckets.roof.box(se, baseY + platH + 0.01, -sn, segLen, 0.04, spec.width - 0.56, yaw, deckCol, 4, 2);
    // Yellow tactile warning strips along BOTH track edges
    for (const s of [-1, 1]) {
      const te = se + vx * (s * (hw - 0.18)), tn = sn + vn * (s * (hw - 0.18));
      buckets.paint.box(te, baseY + platH + 0.025, -tn, segLen, 0.03, 0.32, yaw, tactileCol);
    }
  }

  // 2. Signature ION charcoal architectural steel-and-glass station shelter canopy along platform middle
  const canStart = 0.24, canEnd = 0.72;
  const canMid = (canStart + canEnd) * 0.5;
  const canLen = (canEnd - canStart) * len;
  const ce = spec.startE + dx * canMid, cn = spec.startN + dn * canMid;
  const cy = baseAt(ce, cn) + platH;
  const roofH = 3.25;

  // Roof deck & dark charcoal fascia
  buckets.trim.box(ce, cy + roofH, -cn, canLen, 0.24, spec.width * 0.78, yaw, canopyCol, 4, 1);
  // Center glass windbreak wall + vertical steel support piers
  buckets.glass.box(ce, cy + 1.55, -cn, canLen * 0.78, 2.35, 0.08, yaw, glassCol);
  const nPiers = Math.max(4, Math.round(canLen / 4.8));
  for (let k = 0; k <= nPiers; k++) {
    const f = canStart + (canEnd - canStart) * (k / nPiers);
    const pe = spec.startE + dx * f, pn = spec.startN + dn * f;
    const py = baseAt(pe, pn) + platH;
    buckets.trim.box(pe, py + roofH * 0.5, -pn, 0.18, roofH, 0.26, yaw, canopyCol);
    // Under-canopy linear LED luminaire
    if (k < nPiers) {
      const lmE = pe + ux * (canLen / nPiers * 0.5), lmN = pn + un * (canLen / nPiers * 0.5);
      buckets.glow.box(lmE, py + roofH - 0.15, -lmN, 1.4, 0.05, 0.22, yaw, glowCol);
    }
  }
  // Wooden/metal platform benches inside canopy
  for (const off of [-canLen * 0.26, canLen * 0.26]) {
    for (const side of [-0.62, 0.62]) {
      const be = ce + ux * off + vx * side, bn = cn + un * off + vn * side;
      const by = baseAt(be, bn) + platH;
      buckets.panel.box(be, by + 0.45, -bn, 2.1, 0.10, 0.42, yaw, new THREE.Color(0x6e6052));
    }
  }

  // 3. Tall charcoal ION Station Pylon Sign & Fare Kiosk at platform entry end
  const pyE = spec.startE + dx * 0.13, pyN = spec.startN + dn * 0.13;
  const pyY = baseAt(pyE, pyN) + platH;
  buckets.trim.box(pyE, pyY + 1.85, -pyN, 0.36, 3.7, 1.25, yaw, pylonCol);
  addSignPlate(signGroup, pyE + ux * 0.20, pyY + 3.05, pyN + un * 0.20, 1.22, 0.46, ux, un, ionStationTexture());
  addSignPlate(signGroup, pyE - ux * 0.20, pyY + 3.05, pyN - un * 0.20, 1.22, 0.46, -ux, -un, ionStationTexture());
  // Overhead station name sign mounted on both sides of the canopy fascia
  addSignPlate(signGroup, ce + vx * (spec.width * 0.41), cy + roofH, cn + vn * (spec.width * 0.41), 3.6, 0.68, vx, vn, ionStationTexture());
  addSignPlate(signGroup, ce - vx * (spec.width * 0.41), cy + roofH, cn - vn * (spec.width * 0.41), 3.6, 0.68, -vx, -vn, ionStationTexture());

  // 4. Slim dark charcoal modern ION platform LED lamp posts at both ends (seen in B1yX9cMWJW2dZOlUFfqLOw)
  for (const f of [0.05, 0.85, 0.96]) {
    const le = spec.startE + dx * f, ln = spec.startN + dn * f;
    const ly = baseAt(le, ln) + platH;
    buckets.trim.prism(le, ln, ly, ly + 5.2, 0.08, 0.06, 6, pylonCol, true);
    buckets.trim.box(le, ly + 5.22, -ln, 0.55, 0.10, 0.24, yaw, pylonCol);
    buckets.glow.box(le, ly + 5.15, -ln, 0.42, 0.04, 0.18, yaw, glowCol);
  }
}

// ---------- Main Builder ----------

export function buildStreetscape(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  maxAnisotropy = 8,
): THREE.Group {
  const group = new THREE.Group();
  group.name = "campus-streetscape";
  const signGroup = new THREE.Group();
  signGroup.name = "campus-street-signs";
  const buckets = makeEastBuckets();

  // Filter nearby buildings, water, and railways inside built region for fast exact clearance checks
  const nearBuildings: Building[] = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => inBuiltAreas(e, n, 30)),
  );
  const waterRings = (world.water ?? []).map((wb) => wb.footprint);
  const creekSegs: [Vec2, Vec2][] = [];
  for (const ww of world.waterways ?? []) {
    if (ww.tunnel) continue;
    for (let i = 0; i < ww.points.length - 1; i++) {
      creekSegs.push([ww.points[i], ww.points[i + 1]]);
    }
  }
  const railSegs: [Vec2, Vec2][] = [];
  for (const rl of world.railways ?? []) {
    for (let i = 0; i < rl.points.length - 1; i++) {
      railSegs.push([rl.points[i], rl.points[i + 1]]);
    }
  }

  const distSqToSegs = (e: number, n: number, segs: [Vec2, Vec2][]): number => {
    let best = Infinity;
    for (let i = 0; i < segs.length; i++) {
      const [a, b] = segs[i];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const l2 = dx * dx + dy * dy;
      const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((e - a[0]) * dx + (n - a[1]) * dy) / l2)) : 0;
      const d2 = (a[0] + dx * t - e) ** 2 + (a[1] + dy * t - n) ** 2;
      if (d2 < best) best = d2;
    }
    return best;
  };

  /** Check whether a street furniture pole at (e, n) is completely clear of roads, walkways, lots, buildings, water & rail. */
  const isPoleClear = (e: number, n: number, roadPad = 0.55, walkPad = 0.42): boolean => {
    if (onA01Approach(e, n)) return false;
    if (!inBuiltAreas(e, n, 8)) return false;
    // The corners, bus lanes and lay-bys of the north campus are paved apart from the streets
    if ([[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].some(([u, v]) => onRoadCourt(e + u, n + v))) return false;
    if (pavement.inPathMask(e, n, MASK_ANY_ROAD, roadPad)) return false;
    if (pavement.inPathMask(e, n, MASK_WALKWAY, walkPad)) return false;
    if (pavement.inParking(e, n)) return false;
    for (let i = 0; i < nearBuildings.length; i++) {
      const fp = nearBuildings[i].footprint;
      if (pointInRing(e, n, fp) || distSqToRing(e, n, fp) < 2.25) return false;
    }
    for (let i = 0; i < waterRings.length; i++) {
      if (pointInRing(e, n, waterRings[i]) || distSqToRing(e, n, waterRings[i]) < 4.0) return false;
    }
    if (distSqToSegs(e, n, creekSegs) < 12.0) return false;
    if (distSqToSegs(e, n, railSegs) < 18.0) return false;
    return true;
  };

  // Precompute road segments inside built areas for snapping bus stops & orienting arms strictly toward road
  const roadSegs: { a: Vec2; b: Vec2; kind: Path["kind"]; name?: string }[] = [];
  for (const p of world.paths) {
    if (p.kind !== "arterial" && p.kind !== "road") continue;
    for (let i = 0; i < p.points.length - 1; i++) {
      const a = p.points[i], b = p.points[i + 1];
      if (!inBuiltAreas(a[0], a[1], 25) && !inBuiltAreas(b[0], b[1], 25)) continue;
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.5) continue;
      roadSegs.push({ a, b, kind: p.kind, name: p.name });
    }
  }

  const nearestRoadInfo = (e: number, n: number): { pt: Vec2; tx: number; tn: number; kind: Path["kind"] } | null => {
    let bestD2 = Infinity;
    let res: { pt: Vec2; tx: number; tn: number; kind: Path["kind"] } | null = null;
    for (let i = 0; i < roadSegs.length; i++) {
      const s = roadSegs[i];
      const dx = s.b[0] - s.a[0], dn = s.b[1] - s.a[1];
      const l2 = dx * dx + dn * dn;
      const t = l2 > 1e-6 ? Math.max(0, Math.min(1, ((e - s.a[0]) * dx + (n - s.a[1]) * dn) / l2)) : 0;
      const px = s.a[0] + dx * t, pn = s.a[1] + dn * t;
      const d2 = (px - e) ** 2 + (pn - n) ** 2;
      if (d2 < bestD2) {
        bestD2 = d2;
        const len = Math.sqrt(l2);
        res = { pt: [px, pn], tx: dx / len, tn: dn / len, kind: s.kind };
      }
    }
    return res;
  };

  // Keep track of all placed vertical poles so lights, signals, signs & bus stops never collide!
  const placedPoles: Vec2[] = [];
  const tooCloseToPole = (e: number, n: number, minDist: number): boolean => {
    const m2 = minDist * minDist;
    for (let i = 0; i < placedPoles.length; i++) {
      if ((placedPoles[i][0] - e) ** 2 + (placedPoles[i][1] - n) ** 2 < m2) return true;
    }
    return false;
  };

  // =========================================================================
  // 1. BOTH ION LRT STATIONS INSIDE BUILT AREAS
  // =========================================================================
  for (const stn of ION_LRT_STATIONS) {
    buildIonLrtStation(buckets, signGroup, stn, terrain);
  }

  // =========================================================================
  // 2. ALL 18 GOOGLE-MAPS-VERIFIED ROADSIDE GRT BUS STOPS
  // =========================================================================
  const phillipGlass = new Accum();
  for (const stop of GRT_BUS_STOPS) {
    // Both Phillip platforms are behind the cycle tracks (g3Nk29uDCdHdP6wyT-a7JQ, May 2025).
    const phillip = stop.id === "1101" || stop.id === "1102";
    const info = nearestRoadInfo(stop.e, stop.n);
    if (!info) continue;
    const roadHW = info.kind === "arterial" ? 6.2 : 4.0;
    let outE = stop.e - info.pt[0], outN = stop.n - info.pt[1];
    const outLen = Math.hypot(outE, outN);
    if (outLen > 0.2) {
      outE /= outLen; outN /= outLen;
    } else {
      outE = -info.tn; outN = info.tx;
    }
    // Search outward from road curb to find clean verge/sidewalk-adjacent pad spot
    let bestPos: Vec2 | null = null;
    // The westbound shelter stands on the verge, in front of the plaza's west gable.
    const offsets = ["1101", "1123", "1124", "1133", "1134"].includes(stop.id) ? [outLen] : stop.id === "1128" ? [6.4] : phillip ? [13.5, 14.5, 15.5, 16.5] :
      inA16(stop.e, stop.n) ? Array.from({ length: 41 }, (_, i) => roadHW + 1.2 + i * 0.2) : [roadHW + 1.45, roadHW + 2.15, roadHW + 3.25, roadHW + 4.35, roadHW + 5.2];
    for (const off of offsets) {
      const ce = info.pt[0] + outE * off;
      const cn = info.pt[1] + outN * off;
      // Lay-bys and bus lanes are paved apart from the street. The whole pad stands behind their kerb, a shelter behind the sidewalk too.
      if (inA16(stop.e, stop.n)) {
        const long = stop.shelter ? 2.3 : 0.95, spots = [-1, 0, 1].flatMap(u => [-1.25, 0.95].map((v): Vec2 => [ce + info.tx * long * u + outE * v, cn + info.tn * long * u + outN * v]));
        if (spots.some(p => onRoadCourt(...p)) || stop.shelter && spots.some(p => pavement.inPathMask(...p, MASK_WALKWAY, -0.05))) continue;
        bestPos = [ce, cn];
        break;
      }
      if (pavement.inPathMask(ce, cn, MASK_ANY_ROAD, 0.7)) continue;
      if (pavement.inParking(ce, cn)) continue;
      if (nearBuildings.some((b) => b.id !== "w1488890714" && (pointInRing(ce, cn, b.footprint) || distSqToRing(ce, cn, b.footprint) < 3.2))) continue;
      if (stop.id === "1102" && pavement.inPathMask(ce, cn, MASK_WALKWAY, 1.05)) continue;
      if (stop.shelter && pavement.inPathMask(ce, cn, MASK_WALKWAY, 0.1)) {
        // Keep searching slightly further back so shelter doesn't block the sidewalk
        if (!bestPos) bestPos = [ce, cn];
        continue;
      }
      bestPos = [ce, cn];
      break;
    }
    if (!bestPos) continue;
    const [be, bn] = bestPos;
    const long = (stop.shelter ? 2.3 : 0.95) + 0.15, under = [-1, -0.5, 0, 0.5, 1].flatMap(u => [-1.1, -0.55, 0, 0.55, 1.1].map(v => terrain.heightAt(be + info.tx * long * u + outE * v, bn + info.tn * long * u + outN * v)));
    addGrtBusStop(buckets, signGroup, be, bn, Math.max(...under), info.tx, info.tn, -outE, -outN, stop, phillip ? phillipGlass : buckets.glass, Math.min(...under));
    placedPoles.push([be, bn]);
  }

  // =========================================================================
  const panes = phillipGlass.toGeometry();
  if (panes) {
    const windbreaks = new THREE.Mesh(panes, new THREE.MeshStandardMaterial({
      vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false, roughness: 0.16,
    }));
    windbreaks.name = "uwp-shelter-glass";
    group.add(windbreaks);
  }

  // 3. SIGNALIZED INTERSECTIONS (TRAFFIC LIGHTS + OVERHEAD WATERLOO STREET SIGNS)
  // =========================================================================
  for (const ix of SIGNALIZED_INTERSECTIONS) {
    // Place two diagonally opposite signal masts + pedestrian/street-name signs at each major intersection
    const corners: { signA: number; signB: number; armAlong: Vec2; face: Vec2 }[] = [
      { signA: 1, signB: 1, armAlong: [-ix.dirB[0], -ix.dirB[1]], face: [-ix.dirA[0], -ix.dirA[1]] },
      { signA: -1, signB: -1, armAlong: [ix.dirB[0], ix.dirB[1]], face: [ix.dirA[0], ix.dirA[1]] },
      { signA: -1, signB: 1, armAlong: [ix.dirA[0], ix.dirA[1]], face: [-ix.dirB[0], -ix.dirB[1]] },
      { signA: 1, signB: -1, armAlong: [-ix.dirA[0], -ix.dirA[1]], face: [ix.dirB[0], ix.dirB[1]] },
    ];
    for (const [k, c] of corners.entries()) {
      let placed = false;
      const post = ix.posts?.[k];
      for (const rad of post ? [0] : [8.2, 9.6, 11.2, 12.8, 14.5, 16.2, 18.0, 19.8]) {
        const pe = post?.[0] ?? ix.e + (ix.dirA[0] * c.signA + ix.dirB[0] * c.signB) * rad;
        const pn = post?.[1] ?? ix.n + (ix.dirA[1] * c.signA + ix.dirB[1] * c.signB) * rad;
        if (!post && !isPoleClear(pe, pn, 0.55, 0.35) || tooCloseToPole(pe, pn, 4.5)) continue;
        addTrafficSignalPole(
          buckets,
          signGroup,
          pe,
          pn,
          terrain.heightAt(pe, pn),
          c.armAlong[0],
          c.armAlong[1],
          c.face[0],
          c.face[1],
          7.2,
        );
        placedPoles.push([pe, pn]);
        placed = true;
        break;
      }
      void placed;
    }
  }

  // =========================================================================
  // 4. LOCAL / STOP-CONTROLLED INTERSECTIONS (RED STOP SIGNS)
  // =========================================================================
  const postCol = new THREE.Color(0x9ca2a8);
  const stopTex = stopSignTexture();
  for (const lx of LOCAL_INTERSECTIONS) {
    // Place red octagonal STOP signs facing approaching minor-street traffic
    if (lx.stopSigns) {
      for (const side of [-1, 1]) {
        // Right-hand side of minor street approaching intersection
        const appE = lx.minorDir[0] * side, appN = lx.minorDir[1] * side;
        const rightE = appN, rightN = -appE; // right side when looking toward intersection
        for (const [along, lat] of [[7.5, 4.9], [9.2, 5.2], [7.5, 6.8], [10.5, 5.6], [12, 6.4], [13.5, 6.4], [15, 6.4]] as [number, number][]) {
          const pe = lx.e + appE * along + rightE * lat;
          const pn = lx.n + appN * along + rightN * lat;
          if (!isPoleClear(pe, pn, 0.45, 0.30) || tooCloseToPole(pe, pn, 2.5)) continue;
          const py = terrain.heightAt(pe, pn);
          buckets.trim.prism(pe, pn, py - 0.1, py + 2.48, 0.032, 0.032, 6, postCol, true);
          addSignPlate(signGroup, pe, py + 2.24, pn, 0.76, 0.76, appE, appN, stopTex, true);
          placedPoles.push([pe, pn]);
          break;
        }
      }
    }
  }

  // Lanes onto Frank Tompa Drive and Hagey Boulevard. Drivers on the lane see the sign
  for (const { at: [x, z], to: [dx, dz] } of A23_STOPS) {
    const [pe, pn] = site(x, z), [fe, fn] = site(x - dx, z - dz), py = terrain.heightAt(pe, pn);
    buckets.trim.prism(pe, pn, py - 0.1, py + 2.48, 0.032, 0.032, 6, postCol, true);
    addSignPlate(signGroup, pe, py + 2.24, pn, 0.76, 0.76, fe - pe, fn - pn, stopTex, true);
    placedPoles.push([pe, pn]);
  }

  // =========================================================================
  // 5. FULL ROADSIDE STREETLIGHTS & REGULATORY/CROSSING SIGNS ACROSS ALL 9 BUILT AREAS
  // =========================================================================
  const speedTex = speedLimitTexture("50");
  const xingTex = crossingWarnTexture();
  const placedLamps: Vec2[] = [];
  const placedSpeedSigns: Vec2[] = [];

  for (const p of world.paths) {
    if (p.kind !== "arterial" && p.kind !== "road") continue;
    // Skip Transit Plaza Rd where terminus.ts already places custom double-arm T-truss plaza lamps
    if (p.name === "Transit Plaza Road") continue;
    const isArterial = p.kind === "arterial";
    const roadHW = isArterial ? 6.2 : 4.0;
    const lampSpacing = isArterial ? 36.0 : 34.0;

    let distAccum = lampSpacing * 0.45;
    let speedAccum = 42.0;
    let sideToggle = 0;

    for (let i = 0; i < p.points.length - 1; i++) {
      const a = p.points[i], b = p.points[i + 1];
      if (!inBuiltAreas(a[0], a[1], 15) && !inBuiltAreas(b[0], b[1], 15)) continue;
      const dx = b[0] - a[0], dn = b[1] - a[1];
      const segLen = Math.hypot(dx, dn);
      if (segLen < 0.8) continue;
      const tx = dx / segLen, tn = dn / segLen;
      const px = -tn, pn = tx; // Left perpendicular

      // Walk along road placing streetlights at regular intervals
      let d = 0;
      while (d < segLen) {
        const rem = lampSpacing - distAccum;
        if (d + rem > segLen) {
          distAccum += segLen - d;
          break;
        }
        d += rem;
        distAccum = 0;
        sideToggle++;

        const cx = a[0] + tx * d, cn = a[1] + tn * d;
        if (!inBuiltAreas(cx, cn, 6)) continue;

        // Arterials get lights on BOTH sides (staggered or paired); local/collector roads alternate sides
        const sides = isArterial ? [-1, 1] : [sideToggle % 2 === 0 ? 1 : -1];
        for (const side of sides) {
          // Search outward from road curb across grass verge / behind sidewalk
          for (const latOff of [roadHW + 0.95, roadHW + 1.55, roadHW + 3.35, roadHW + 4.25]) {
            const le = cx + px * (side * latOff);
            const ln = cn + pn * (side * latOff);
            if (hasA07Lamps(le, ln) || hasA08Lamps(le, ln) || hasA09Lamps(le, ln) || inA10(le, ln) || hasA11Lamps(le, ln) || hasA12Lamps(le, ln) || hasA13Lamps(le, ln) || hasA14Lamps(le, ln) || hasA15Lamps(le, ln) || hasA16Lamps(le, ln)) break;
            if (!isPoleClear(le, ln, 0.55, 0.42)) continue;
            if (placedLamps.some(([pe, pnn]) => (pe - le) ** 2 + (pnn - ln) ** 2 < 24 * 24)) break;
            if (tooCloseToPole(le, ln, 5.0)) continue;

            // Point luminaire arm strictly toward the nearest road surface!
            const armYaw = Math.atan2(cn - ln, cx - le);
            const ly = terrain.heightAt(le, ln);
            if (isArterial) {
              addArterialCobraLight(buckets, le, ln, ly, armYaw);
            } else {
              addCollectorStreetlight(buckets, le, ln, ly, armYaw);
            }
            placedLamps.push([le, ln]);
            placedPoles.push([le, ln]);
            break;
          }
        }
      }

      // Place Ontario MAXIMUM 50 speed limit signs periodically along named corridors (~150 m spacing)
      if (p.name && (isArterial || p.name === "Phillip Street" || p.name === "Seagram Drive" || p.name === "Father David Bauer Drive" || p.name === "Albert Street" || p.name === "Lester Street")) {
        let sd = 0;
        const speedSpacing = 145.0;
        while (sd < segLen) {
          const rem = speedSpacing - speedAccum;
          if (sd + rem > segLen) {
            speedAccum += segLen - sd;
            break;
          }
          sd += rem;
          speedAccum = 0;
          const cx = a[0] + tx * sd, cn = a[1] + tn * sd;
          if (!inBuiltAreas(cx, cn, 4)) continue;
          if (placedSpeedSigns.some(([pe, pnn]) => (pe - cx) ** 2 + (pnn - cn) ** 2 < 95 * 95)) continue;
          // Right-hand side of travel direction
          for (const latOff of [roadHW + 1.1, roadHW + 3.4]) {
            const se = cx - px * latOff, sn = cn - pn * latOff;
            if (!isPoleClear(se, sn, 0.50, 0.35) || tooCloseToPole(se, sn, 4.0)) continue;
            const sy = terrain.heightAt(se, sn);
            buckets.trim.prism(se, sn, sy - 0.1, sy + 2.45, 0.03, 0.03, 6, postCol, true);
            addSignPlate(signGroup, se, sy + 2.18, sn, 0.56, 0.74, -tx, -tn, speedTex);
            placedSpeedSigns.push([se, sn]);
            placedPoles.push([se, sn]);
            break;
          }
        }
      }
    }
  }

  // Yellow diamond pedestrian/trail crossing warning signs near major trail & campus crosswalks
  const crossingSpots: [number, number, number, number][] = [
    [382.0, 470.0, 0.45, -0.89],   // Phillip St & Transit Plaza / Laurel Trail crossing (Street View tsXAp4fR5bYCZcwZWHLaWg)
    [474.0, 290.0, 0.45, -0.89],   // Phillip St & Plaza pedestrian crossing
    [402.0, 48.0, -0.34, -0.94],   // University Ave W & Laurel Trail crossing
    [652.0, -142.0, -0.80, -0.60], // Seagram Dr & Laurel Trail / ION crossing
    [606.0, -640.0, -0.95, -0.30], // Father David Bauer Dr & Waterloo Park crossing
  ];
  for (const [ce, cn, fe, fn] of crossingSpots) {
    if (!isPoleClear(ce, cn, 0.45, 0.30) || tooCloseToPole(ce, cn, 3.0)) continue;
    const cy = terrain.heightAt(ce, cn);
    buckets.trim.prism(ce, cn, cy - 0.1, cy + 2.45, 0.032, 0.032, 6, postCol, true);
    addSignPlate(signGroup, ce, cy + 2.18, cn, 0.72, 0.72, fe, fn, xingTex, true);
    placedPoles.push([ce, cn]);
  }

  void parking;
  finalizeEastBuckets(buckets, group, "streetscape", maxAnisotropy);
  group.add(signGroup);
  return group;
}
