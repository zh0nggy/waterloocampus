import { campusDoors, eastPlans, ec2Point, ec4Point, ec5Point, ec5Arc } from "../a03Access";
import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import {
  addDrapedStripe,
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

// The plans run clockwise so each edge number follows its entrance schedule.
// Reverse each span when handing it to the outward-facing wall helpers.
function buildEastOffice(id: keyof typeof eastPlans, buckets: EastBuckets, terrain: Terrain): void {
  const { base, upper, height } = eastPlans[id];
  const doors = campusDoors.filter(d => d.id === id);
  const entry = doors.find(d => d.main)!;
  const datum = terrain.heightAt(...entry.pos) + terrain.parkingLift;
  const low = ringTerrainRange(base, terrain).minY - 1.2;
  const roof = datum + height;
  const ec1 = id === EC_IDS.ec1, ec2 = id === EC_IDS.ec2, ec4 = id === EC_IDS.ec4;
  const step = ec1 ? 4.125 : ec2 ? 4.05 : ec4 ? 4.02 : 4.56;
  const stone = new THREE.Color(ec2 ? 0xe2ddd0 : ec4 ? 0xb9a98f : ec1 ? 0xd1c6ad : 0xcebea8);
  const bronze = new THREE.Color(ec4 ? 0x897462 : 0x594f47);
  const glass = new THREE.Color(ec4 ? 0x635951 : ec2 ? 0x566275 : 0x517080);
  const frame = new THREE.Color(0x353c43), zinc = new THREE.Color(0x747980);
  const lobby = new THREE.Color(0x678695);
  addRingWalls(buckets.panel, base, low, datum + step, stone);
  addRingWalls(buckets.panel, upper, datum + step, roof, stone);
  if (base !== upper) {
    addFlatCap(buckets.roof, base, datum + step, zinc);
    addFlatCap(buckets.panel, upper, datum + step, stone, [], false);
  }
  addFlatCap(buckets.roof, upper, roof, zinc);
  addRoofCoping(buckets.trim, upper, roof, 0.18, 0.19, ec1 || ec4 ? frame : stone);

  for (let floor = 0; floor < (ec1 || ec4 ? 2 : 4); floor++) {
    const ring = floor ? upper : base;
    const y = datum + floor * step;
    for (let i = 0; i < ring.length; i++) {
      const a = ring[(i + 1) % ring.length], b = ring[i];
      const dx = b[0] - a[0], dn = b[1] - a[1], len = Math.hypot(dx, dn);
      const nx = dn / len, ny = -dx / len;
      const band = (start: number, end: number, bottom: number, top: number, color: THREE.Color, offset = 0.045) =>
        addWallBand(buckets.trim, a, b, start / len, end / len, y + bottom, y + top, offset, color);
      const ribbon = (start: number, end: number, panes: number, sill: number, top: number, color = glass) => {
        if (end - start < 0.3) return;
        band(start, end, sill - 0.065, top + 0.065, frame, 0.069);
        addWallBand(buckets.glass, a, b, start / len, end / len, y + sill, y + top, 0.084, color, 2.2, 3);
        for (let j = 0; j <= panes; j++) {
          const t = (start + (end - start) * j / panes) / len;
          addWallBox(buckets.trim, a[0] + dx * t + nx * 0.1, a[1] + dn * t + ny * 0.1,
            nx, ny, y + sill - 0.07, y + top + 0.07, 0.075, 0.075, frame);
        }
      };
      if (ec1) {
        if (i === 10 || i === 24) {
          ribbon(0.15, 4.05, 4, floor ? 0.22 : 0.08, 3.12, lobby);
          ribbon(len - 4.05, len - 0.15, 4, 0.22, 3.12, lobby);
          band(0, len, 3.18, step, frame);
        } else if ([0, 1, 5, 6, 7, 13, 14, 15, 19, 20, 21, 27].includes(i)) {
          const pad = len > 30 ? 2.5 : len > 17 ? 3 : 1.4;
          band(pad, len - pad, 0.65, step, bronze);
          ribbon(pad, len - pad, Math.round((len - 2 * pad) / 1.47), 0.83, 2.87);
        }
      } else if (ec2) {
        if (i >= 6 && i <= 14) {
          if (floor) {
            ribbon(0, len, 1, 0.08, step - 0.08, lobby);
            band(0, len, 1.93, 2.01, frame, 0.105);
          } else if (i !== 10 && i !== 6 && i !== 14) ribbon(0.18, len - 0.18, 1, 0.68, 2.87);
        } else if (len > 12) {
          // The two long service elevations lose a bay at grade.
          const cut = !floor && (i === 23 || i === 31);
          const left = 0.32;
          const right = len - (cut ? 6.7 : 0.32);
          ribbon(left, right, Math.round((right - left) / 1.48), 1.08, 2.89);
        } else if (len > 6.4) ribbon(len / 2 - 1.4, len / 2 + 1.4, 3, 1.08, 2.89);
      } else if (ec4) {
        if (i === 6) {
          ribbon(0, len, 6, 0.05, step - 0.08, lobby);
          band(0, len, 1.97, 2.05, frame, 0.104);
        } else if (len > 8) {
          const inset = len > 15 && len < 18 ? 2.55 : 0.24;
          band(inset, len - inset, 0.92, step, bronze);
          ribbon(inset, len - inset, Math.round((len - 2 * inset) / 1.44), 1.01, 2.91);
        }
      } else {
        // EC5's continuous bronze bands turn only around the terminal
        // frontage. The two straight wings have grouped punched openings.
        const curved = i >= 15 && i < (floor ? 31 : 30);
        if (curved) {
          if (floor && i !== 23 && i !== 24) {
            band(0, len, 0, step, frame);
            ribbon(0, len, 2, 0.86, 3.21);
          } else if (!floor && i === 22) {
            ribbon(0.2, len - 0.2, 8, 0.3, 3.14, lobby);
          } else if (!floor && len > 2.3) ribbon(0.15, len - 0.15, 2, 0.92, 3.04);
          if (!floor || floor === 3) {
            addWallBox(buckets.panel, (a[0] + b[0]) / 2 + nx * 0.31, (a[1] + b[1]) / 2 + ny * 0.31,
              nx, ny, y + 3.52, floor ? roof : y + step, len + 0.1, 0.76, stone);
          }
        } else if (len > 5.5 && (floor || ![1, 7, 9].includes(i))) {
          const groups = Math.ceil(len / 10);
          for (let g = 0; g < groups; g++) {
            const start = g * len / groups + 0.64, end = (g + 1) * len / groups - 0.64;
            const high = !floor && (i === 0 || i === 11 || i === 33);
            ribbon(start, end, Math.ceil((end - start) / 1.65), high ? 2.26 : 0.93, 3.15);
          }
        }
      }
    }
  }

  // Low rooftop housings sit above the stair cores. Keep the two EC1
  // wings distinct and the taller EC4 block behind the glazed lobby.
  const plant = (point: Vec2, width: number, depth: number, h: number) => {
    const [e, n] = point;
    addWallBox(buckets.panel, e, n, -0.4472, 0.8944, roof, roof + h, width, depth, stone);
    addWallBox(buckets.trim, e, n, -0.4472, 0.8944, roof + h, roof + h + 0.16, width + 0.32, depth + 0.32, zinc);
  };
  if (ec1) {
    plant([181, 632], 9, 7, 1.87);
    plant([248, 608], 7, 9, 1.87);
  } else if (ec2) {
    for (let k = 0; k < 4; k++) plant(ec2Point(-8 + k * 4, 16), 2.3, 4.4, 1.04);
  } else if (ec4) {
    plant(ec4Point(38.8, 9), 6.4, 9, 2.65);
    for (const u of [18, 59]) for (const v of [14, 21]) plant(ec4Point(u, v), 5.8, 2, 1.56);
  } else {
    plant(ec5Point(20, 7), 10, 9, 3.82);
    plant(ec5Point(20, 26), 10, 11, 3.82);
    plant(ec5Point(50, 37), 10, 8, 3.82);
  }

  if (ec1) {
    const [a, b] = [base[10], base[11]];
    const [nx, ny] = entry.normal;
    const span = (d: number, h: number, depth: number, color: THREE.Color) =>
      addWallBox(buckets.trim, (a[0] + b[0]) / 2 + nx * d, (a[1] + b[1]) / 2 + ny * d, nx, ny,
        datum + h, datum + h + 0.16, 10.82, depth, color);
    span(2.7, 6.9, 5.5, lobby);
    for (const d of [0.2, 2.7, 5.3]) span(d, 6.74, 0.14, frame);
    span(0.19, 3.08, 0.45, frame);
  }

  for (const { pos: [e, n], normal: [nx, ny], width, main } of doors) {
    const y = terrain.heightAt(e, n) + terrain.parkingLift;
    const box = (offset: number, w: number, depth: number, lo: number, hi: number, color: THREE.Color) =>
      addWallBox(buckets.trim, e + nx * offset, n + ny * offset, nx, ny, y + lo, y + hi, w, depth, color);
    box(0.13, width + 0.25, 0.16, -0.14, 2.67, frame);
    box(0.19, width, 0.1, -0.03, 2.52, main ? lobby : glass);
    if (width > 1.5) box(0.25, 0.07, 0.07, 0, 2.56, frame);
    box(0.25, width, 0.07, 2.16, 2.24, frame);
    if (main && ec4) box(0.88, 6.35, 1.9, 2.83, 3.05, frame);
    if (main && !ec1) {
      const side = width / 2 + 0.72;
      addWallBox(buckets.trim, e - ny * side + nx * 0.24, n + nx * side + ny * 0.24,
        nx, ny, y + 1.25, y + 2.36, 0.78, 0.1, frame);
      addWallBox(buckets.trim, e - ny * side + nx * 0.31, n + nx * side + ny * 0.31,
        nx, ny, y + 1.47, y + 1.54, 0.63, 0.05, new THREE.Color(0xe7b548));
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

  for (const id of [EC_IDS.ec1, EC_IDS.ec2, EC_IDS.ec4, EC_IDS.ec5]) {
    if (bldgMap.has(id)) buildEastOffice(id, buckets, terrain);
  }

  // Join the two glazed entrance bays across the full recessed terrace.
  const atrium = eastPlans.w43325856.base;
  if (bldgMap.has(EC_IDS.ec1)) {
    pavement.concretePads.push([atrium[10], atrium[11], atrium[12], atrium[9]]);
  }

  if (bldgMap.has(EC_IDS.ec4)) {
    const p = ec4Point;
    pavement.concretePads.push([p(32.7, 0), p(35.7, 3.17), p(41.9, 3.17), p(44.9, 0), p(44.9, -1.6), p(32.7, -1.6)],
      [p(30, 33.2), p(36.45, 33.2), p(36.45, 37.1), p(34.1, 37.1), p(34.1, 40), p(30, 40)]);
  }
  if (bldgMap.has(EC_IDS.ec5)) {
    const p = ec5Point;
    pavement.concretePads.push([p(0.15, 0.15), p(28.35, 0.15), p(28.35, -1.3), p(0.15, -1.3)],
      [p(7.2, 42), p(14.5, 49.1), p(14.6, 50.9), p(12.8, 54.9), p(7, 51.1), p(3, 47.4), p(5.9, 42.5)]);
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
  const ecBuildings = [...bldgMap.values()].filter(b => !(b.id in eastPlans));
  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= EC_MIN_E - 20 && e <= EC_MAX_E + 20 && n >= EC_MIN_N - 20 && n <= EC_MAX_N + 20),
  );
  buildDistrictEntrances(ecBuildings, world, buckets, terrain, nearBuildings.map((b) => b.footprint));

  // Parking lots + curbs + perpendicular stalls + parked cars
  const ecLots = parking.filter((l) => handledParkingIds.has(l.id));
  buildEastParkingLots(ecLots, buckets, pavement, terrain, nearBuildings, 610201, 0.36);

  // The inner EC4 row faces the lobby across the parking aisle. Keep the
  // centre open for the entrance and the eastern end open for the walk.
  const white = new THREE.Color(0xeeeadd), yellow = new THREE.Color(0xedc351);
  const stripe = (a: Vec2, b: Vec2, color: THREE.Color) =>
    addDrapedStripe(buckets.paint, ...a, ...b, 0.05, terrain, terrain.parkingLift + 0.014, color);
  if (ecLots.some(l => l.id === "r2089802")) {
    for (const start of [3, 44]) for (let i = 0; i <= 10; i++) {
      const u = start + 2.8 * i;
      stripe(ec4Point(u, -1.8), ec4Point(u, -6.65), white);
    }
  }
  // Short edges around the curve cannot be populated by the straight-row
  // generator. Four radial bays flank a hatched aisle at the terminal walk.
  if (ecLots.some(l => l.id === "w155739099")) {
    for (const a of [0.1, 0.19, 0.28, 0.34, 0.43, 0.52]) stripe(ec5Arc(a, 32), ec5Arc(a, 36.9), yellow);
    for (let i = 0; i < 5; i++) stripe(ec5Arc(0.28, 32.1 + i), ec5Arc(0.34, 32.8 + i), yellow);
  }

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
