import * as THREE from "three";
import type { Vec2 } from "@wc/shared";
import type { Terrain } from "../terrain";
import {
  addFlatCap,
  addPitchedRoof,
  addRingWalls,
  addRoofCoping,
  addWallBand,
  distSqToRing,
  ensureCCW,
  pointInRing,
  ringTerrainRange,
  type EastBuckets,
} from "./eastShared";

/**
 * Polygon covering the entire Ring Road Core district (all buildings inside Ring Road,
 * University Club, Lots R/M/N/Q/H, and Ring Road verges), staying cleanly clear of
 * Columbia St W north, ION LRT corridor east, University Ave W SE, and Colleges/WestRes west.
 */
const RING_ROAD_CORE_POLY: Vec2[] = [
  [-412, 222],
  [-400, 352],
  [-288, 428],
  [-78, 522],
  [28, 474],
  [118, 320],
  [218, 178],
  [368, 52],
  [368, -28],
  [254, -402],
  [168, -460],
  [44, -450],
  [-54, -348],
  [-78, -182],
  [-118, -36],
  [-148, 66],
  [-268, 106],
  [-385, 166],
];

export function isInRingRoadCore(e: number, n: number, margin = 0): boolean {
  if (e < -425 - margin || e > 385 + margin || n < -475 - margin || n > 535 + margin) return false;
  if (pointInRing(e, n, RING_ROAD_CORE_POLY)) return true;
  if (margin > 0) {
    return distSqToRing(e, n, RING_ROAD_CORE_POLY) <= margin * margin;
  }
  return false;
}

type CoreFacadeMode = "punched_brick" | "blank_brick";

export interface CorePartStyle {
  wallBucket: "brick" | "siding" | "panel";
  wallColor: number;
  trimColor: number;
  glassColor: number;
  roofColor: number;
  facade: CoreFacadeMode;
  floorH?: number;
  pitchedRoof?: boolean;
  hipRise?: number;
  /** Skip windows on edges shorter than this length. */
  minWinEdge?: number;
}

export interface NeighborVolume {
  ring: Vec2[];
  /** Approximate ground-to-roof height above local ground (used to avoid masking elevated upper stories). */
  topH: number;
  minH: number;
}

/**
 * Compute shared party edges of a ring against sibling parts & neighboring campus buildings.
 * An edge is treated as shared ONLY if another volume overlaps both horizontally AND at the
 * same vertical elevation band — so nested upper towers (Dana Porter part[0]) and cantilevered
 * upper stories (EV3 over EV2) are NEVER falsely masked by lower podiums underneath them!
 */
function detectSharedEdges(
  ccw: Vec2[],
  ownRing: Vec2[],
  ownMinH: number,
  ownTopH: number,
  neighbors: NeighborVolume[],
): boolean[] {
  return ccw.map((a, i) => {
    const b = ccw[(i + 1) % ccw.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.4) return true;
    const nx = dy / len, ny = -dx / len;
    const me = (a[0] + b[0]) * 0.5 + nx * 0.40;
    const mn = (a[1] + b[1]) * 0.5 + ny * 0.40;
    for (let k = 0; k < neighbors.length; k++) {
      const nv = neighbors[k];
      if (nv.ring === ownRing) continue;
      // Only mask if neighbor actually covers the upper half of this volume vertically
      if (nv.topH < ownTopH - 1.2 || nv.minH > ownMinH + 1.5) continue;
      if (pointInRing(me, mn, nv.ring)) return true;
    }
    return false;
  });
}

/**
 * Build one architectural volume (either a whole single-part building or one BuildingPart)
 * with authentic UW facade articulation, closed pitched eaves, shaded skybridge soffits,
 * and dynamic terrain seating.
 */
export function buildCoreVolume(
  ring: Vec2[],
  holes: Vec2[][],
  style: CorePartStyle,
  buckets: EastBuckets,
  terrain: Terrain,
  opts: {
    height: number;
    neighborVols?: NeighborVolume[];
  },
): { baseY: number; roofY: number } {
  const ccw = ensureCCW(ring);
  const { minY, maxY } = ringTerrainRange(ccw, terrain);
  const baseY = maxY + 0.04;
  const totalH = Math.max(2.4, opts.height);
  const roofY = baseY + totalH;
  const foundY = minY - 2.6;

  const wallCol = new THREE.Color(style.wallColor);
  const trimCol = new THREE.Color(style.trimColor);
  const glassCol = new THREE.Color(style.glassColor);
  const roofCol = new THREE.Color(style.roofColor);
  const wallAcc = buckets[style.wallBucket];

  // Outer walls + hole walls
  addRingWalls(wallAcc, ccw, foundY, roofY, wallCol, 5, 4);
  for (const h of holes) {
    addRingWalls(wallAcc, ensureCCW(h).reverse(), foundY, roofY, wallCol, 5, 4);
  }

  const sharedEdges = detectSharedEdges(ccw, ring, 0, opts.height, opts.neighborVols ?? []);

  // Roof treatment
  if (style.pitchedRoof) {
    const rise = style.hipRise ?? Math.min(3.0, Math.max(1.5, totalH * 0.30));
    addPitchedRoof(buckets.roof, ccw, roofY, rise, roofCol, sharedEdges);
  } else {
    addFlatCap(buckets.roof, ccw, roofY, roofCol, holes, true, 10);
    addRoofCoping(buckets.trim, ccw, roofY, 0.42, 0.30, trimCol);
  }

  // Facade articulation per exposed edge
  const floorH = style.floorH ?? 3.6;
  const nFloors = Math.max(1, Math.round(totalH / floorH));
  const actFloorH = totalH / nFloors;
  const minWinEdge = style.minWinEdge ?? 3.8;

  for (let i = 0; i < ccw.length; i++) {
    if (sharedEdges[i]) continue;
    const a = ccw[i], b = ccw[(i + 1) % ccw.length];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < minWinEdge) continue;

    if (style.facade === "blank_brick") continue;

    // "punched_brick": rhythmic square/rectangular windows (University Club)
    const bayW = 3.6;
    const nBays = Math.max(1, Math.floor((len - 1.4) / bayW));
    const baySpan = (len - 1.4) / nBays;
    for (let f = 0; f < nFloors; f++) {
      const fy0 = baseY + f * actFloorH;
      const sill = fy0 + 0.95;
      const head = fy0 + actFloorH - 0.65;
      if (head <= sill + 0.4) continue;
      for (let k = 0; k < nBays; k++) {
        const u0 = (0.7 + k * baySpan + 0.55) / len;
        const u1 = (0.7 + (k + 1) * baySpan - 0.55) / len;
        if (u1 <= u0 + 0.01) continue;
        addWallBand(buckets.glass, a, b, u0, u1, sill, head, 0.06, glassCol, 2.2, 2.0);
        addWallBand(buckets.trim, a, b, u0, u1, sill - 0.10, sill, 0.08, trimCol, 3, 1);
      }
    }
  }

  return { baseY, roofY };
}
