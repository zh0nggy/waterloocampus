import * as THREE from "three";
import type { Building, BuildingPart, Vec2 } from "@wc/shared";
import type { Terrain } from "../terrain";
import {
  addFlatCap,
  addPitchedRoof,
  addRingWalls,
  addRoofCoping,
  addWallBand,
  addWallBox,
  distSqToRing,
  ensureCCW,
  offsetRing,
  pointInRing,
  ringArea,
  ringCentroid,
  ringTerrainRange,
  type EastBuckets,
} from "./eastShared";

/**
 * Polygon covering the entire Ring Road Core district (all buildings inside Ring Road,
 * University Club, Lots R/M/N/Q/H, and Ring Road verges), staying cleanly clear of
 * Columbia St W north, ION LRT corridor east, University Ave W SE, and Colleges/WestRes west.
 */
export const RING_ROAD_CORE_POLY: Vec2[] = [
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

export type CoreFacadeMode =
  | "classic_brick_ribbon"
  | "modern_brick_glass"
  | "brutalist_slab"
  | "brutalist_fins"
  | "diagrid_glass"
  | "teal_postmodern"
  | "ev3_leed"
  | "curtain_modern"
  | "punched_brick"
  | "blank_brick"
  | "industrial";

export interface CorePartStyle {
  wallBucket: "brick" | "siding" | "panel";
  wallColor: number;
  trimColor: number;
  accentColor?: number;
  glassColor: number;
  roofColor: number;
  facade: CoreFacadeMode;
  floorH?: number;
  pitchedRoof?: boolean;
  hipRise?: number;
  roundSkylight?: boolean;
  skylightColor?: number;
  penthouse?: boolean;
  /** Skip windows on edges shorter than this length. */
  minWinEdge?: number;
  /** Optional blank wall direction [nx, ny] (dot > 0.65 skips windows). */
  blankDir?: Vec2;
  /** Optional glowing/accent band on lower floor facing a direction (e.g. QNC amber). */
  amberBandDir?: Vec2;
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
    minHeight?: number;
    /** Optional fixed datum baseY (for stacked multi-part buildings like Dana Porter, EV3, CPH). */
    datumBaseY?: number;
    /** Optional minimum foundation Y to guarantee zero gaps on hillsides. */
    minFoundY?: number;
    /** Optional outer collar offset (m) to sample alongside footprint so hillside berms never bury ground windows. */
    outerCollarM?: number;
    neighborVols?: NeighborVolume[];
  },
): { baseY: number; roofY: number } {
  const ccw = ensureCCW(ring);
  const { minY, maxY: ringMaxY } = ringTerrainRange(ccw, terrain);
  const collarMaxY = opts.outerCollarM ? ringTerrainRange(offsetRing(ccw, opts.outerCollarM), terrain).maxY : ringMaxY;
  const maxY = Math.max(ringMaxY, collarMaxY);
  const minH = opts.minHeight ?? 0;
  const isElevated = minH > 0.5;
  const localBase = opts.datumBaseY !== undefined ? opts.datumBaseY : maxY + 0.04;
  const baseY = localBase + minH;
  const totalH = Math.max(2.4, opts.height - minH);
  const roofY = baseY + totalH;
  const foundY = isElevated
    ? baseY
    : Math.min(minY, opts.minFoundY ?? minY) - 2.6;

  const wallCol = new THREE.Color(style.wallColor);
  const trimCol = new THREE.Color(style.trimColor);
  const accentCol = new THREE.Color(style.accentColor ?? style.trimColor);
  const glassCol = new THREE.Color(style.glassColor);
  const roofCol = new THREE.Color(style.roofColor);
  const wallAcc = buckets[style.wallBucket];

  // Outer walls + hole walls
  addRingWalls(wallAcc, ccw, foundY, roofY, wallCol, 5, 4);
  for (const h of holes) {
    addRingWalls(wallAcc, ensureCCW(h).reverse(), foundY, roofY, wallCol, 5, 4);
  }

  // Shaded underside cap for elevated skybridges & cantilevered upper stories
  if (isElevated) {
    const soffitCol = trimCol.clone().multiplyScalar(0.76);
    addFlatCap(buckets.panel, ccw, baseY, soffitCol, holes, false, 8);
  }

  const sharedEdges = detectSharedEdges(ccw, ring, minH, opts.height, opts.neighborVols ?? []);

  // Roof treatment
  if (style.pitchedRoof) {
    const rise = style.hipRise ?? Math.min(3.0, Math.max(1.5, totalH * 0.30));
    addPitchedRoof(buckets.roof, ccw, roofY, rise, roofCol, sharedEdges);
  } else {
    addFlatCap(buckets.roof, ccw, roofY, roofCol, holes, true, 10);
    addRoofCoping(buckets.trim, ccw, roofY, 0.42, 0.30, trimCol);
    if (style.roundSkylight && Math.abs(ringArea(ccw)) > 180) {
      addBarrelVaultSkylight(ccw, roofY, style.skylightColor ?? 0x2f756e, glassCol, buckets);
    }
    if (style.penthouse && Math.abs(ringArea(ccw)) > 400) {
      const [ce, cn] = ringCentroid(ccw);
      const area = Math.abs(ringArea(ccw));
      const phW = Math.min(14, Math.sqrt(area) * 0.28);
      const phD = Math.min(10, phW * 0.72);
      buckets.panel.box(ce, roofY + 1.6, -cn, phW, 3.2, phD, 0, accentCol, 4, 4);
      buckets.trim.box(ce, roofY + 3.3, -cn, phW + 0.4, 0.25, phD + 0.4, 0, trimCol, 4, 4);
    }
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
    const nx = dy / len, ny = -dx / len;
    const ux = dx / len, uy = dy / len;

    if (style.blankDir && nx * style.blankDir[0] + ny * style.blankDir[1] > 0.65) {
      // Blank architectural end-wall with subtle coping/horizontal course only
      if (style.facade === "classic_brick_ribbon" || style.facade === "brutalist_slab") {
        addWallBand(buckets.trim, a, b, 0, 1, roofY - 0.5, roofY, 0.08, trimCol, 6, 1);
      }
      continue;
    }

    if (style.facade === "blank_brick") continue;

    // Optional backlit amber accent strip (QNC west lower wing)
    if (style.amberBandDir && nx * style.amberBandDir[0] + ny * style.amberBandDir[1] > 0.55) {
      const amberCol = new THREE.Color(0xc85418);
      addWallBand(buckets.glow, a, b, 0.08, 0.92, baseY + 0.9, Math.min(roofY - 0.8, baseY + 3.2), 0.08, amberCol, 4, 2);
      continue;
    }

    if (style.facade === "brutalist_fins") {
      // Iconic Dana Porter / Arts Lecture Hall dense vertical projecting white concrete sun-screen fins
      const finSpacing = len > 25 ? 2.1 : 1.9;
      const count = Math.max(2, Math.floor((len - 1.2) / finSpacing));
      const pad = (len - (count - 1) * finSpacing) * 0.5;
      // Continuous recessed dark-tinted glass behind the vertical fins
      addWallBand(buckets.glass, a, b, 0.02, 0.98, baseY + 0.35, roofY - 0.55, 0.05, glassCol, 4, 3.5);
      // Horizontal floor spandrel bands
      for (let f = 0; f <= nFloors; f++) {
        const fy = baseY + f * actFloorH;
        const y0 = Math.max(baseY, fy - 0.22);
        const y1 = Math.min(roofY, fy + 0.28);
        addWallBand(buckets.panel, a, b, 0, 1, y0, y1, 0.22, wallCol, 6, 1);
      }
      // Vertical projecting concrete fins (brise-soleil)
      for (let k = 0; k < count; k++) {
        const d = pad + k * finSpacing;
        const fe = a[0] + ux * d + nx * 0.32;
        const fn = a[1] + uy * d + ny * 0.32;
        addWallBox(buckets.panel, fe, fn, nx, ny, baseY, roofY, 0.34, 0.62, wallCol);
      }
    } else if (style.facade === "brutalist_slab") {
      // MC / PAS / Needles Hall / EV1-EV2 bold concrete spandrels + deep recessed ribbon glass
      const pad = Math.min(0.8 / len, 0.08);
      for (let f = 0; f < nFloors; f++) {
        const fy0 = baseY + f * actFloorH;
        const fy1 = fy0 + actFloorH;
        const sill = fy0 + 0.85;
        const head = fy1 - 0.72;
        if (head > sill + 0.4) {
          addWallBand(buckets.glass, a, b, pad, 1 - pad, sill, head, 0.06, glassCol, 4.5, 2.4);
        }
        // Heavy protruding concrete floor slab / spandrel band
        addWallBand(buckets.panel, a, b, 0, 1, fy1 - 0.65, fy1 + 0.05, 0.18, trimCol, 6, 1);
      }
      // Regular concrete vertical piers every ~6.5 m
      const pierStep = 6.5;
      const nPiers = Math.floor(len / pierStep);
      for (let k = 1; k < nPiers; k++) {
        const d = (k / nPiers) * len;
        addWallBox(buckets.panel, a[0] + ux * d + nx * 0.14, a[1] + uy * d + ny * 0.14, nx, ny, baseY, roofY, 0.75, 0.28, accentCol);
      }
    } else if (style.facade === "diagrid_glass") {
      // QNC & SLC-PAC Expansion: shimmering curtain wall with crisp silver/white lattice mullions
      const pad = Math.min(0.4 / len, 0.04);
      addWallBand(buckets.glass, a, b, pad, 1 - pad, baseY + 0.2, roofY - 0.3, 0.06, glassCol, 4.5, 3.6);
      for (let f = 0; f <= nFloors; f++) {
        const fy = baseY + f * actFloorH;
        addWallBand(buckets.trim, a, b, 0, 1, Math.max(baseY, fy - 0.14), Math.min(roofY, fy + 0.14), 0.11, trimCol, 5, 1);
      }
      // Vertical structural mullions + staggered lattice accents
      const mStep = 3.2;
      const nM = Math.max(2, Math.floor(len / mStep));
      for (let k = 0; k <= nM; k++) {
        const d = (k / nM) * len;
        addWallBox(buckets.trim, a[0] + ux * d + nx * 0.09, a[1] + uy * d + ny * 0.09, nx, ny, baseY, roofY, 0.16, 0.14, trimCol);
      }
    } else if (style.facade === "teal_postmodern") {
      // Davis Centre (DC): rose-beige porcelain panels + deep teal structural steel frame & glass bays
      const tealCol = accentCol;
      const pad = Math.min(0.7 / len, 0.06);
      for (let f = 0; f < nFloors; f++) {
        const fy0 = baseY + f * actFloorH;
        const fy1 = fy0 + actFloorH;
        addWallBand(buckets.glass, a, b, pad, 1 - pad, fy0 + 0.72, fy1 - 0.55, 0.06, glassCol, 3.6, 2.4);
        // Teal steel horizontal beam at every floor
        addWallBand(buckets.trim, a, b, 0, 1, fy1 - 0.42, fy1 - 0.10, 0.14, tealCol, 5, 1);
      }
      // Iconic external teal vertical structural columns every 5.2 m
      const colStep = 5.2;
      const nCols = Math.max(2, Math.floor(len / colStep));
      for (let k = 0; k <= nCols; k++) {
        const d = (k / nCols) * len;
        addWallBox(buckets.trim, a[0] + ux * d + nx * 0.18, a[1] + uy * d + ny * 0.18, nx, ny, baseY, roofY, 0.30, 0.34, tealCol);
      }
    } else if (style.facade === "ev3_leed") {
      // Environment 3: charcoal metal top + pale grey horizontal ribbed louvers + glass + lime-green accents
      const louverCol = new THREE.Color(0x9ca4a8);
      const greenCol = new THREE.Color(0x7cb82f);
      const pad = Math.min(0.6 / len, 0.05);
      for (let f = 0; f < nFloors; f++) {
        const fy0 = baseY + f * actFloorH;
        const fy1 = fy0 + actFloorH;
        addWallBand(buckets.glass, a, b, pad, 1 - pad, fy0 + 0.65, fy1 - 0.55, 0.06, glassCol, 4.0, 2.4);
        // Pale grey horizontal solar-shading louver band on middle levels
        const bandCol = f === nFloors - 1 ? trimCol : louverCol;
        addWallBand(buckets.siding, a, b, 0, 1, fy1 - 0.55, fy1 + 0.05, 0.12, bandCol, 5, 1);
      }
      // Signature lime-green framing accent on ground-level west/south facades
      if (!isElevated && len > 10) {
        addWallBand(buckets.trim, a, b, 0.04, 0.96, baseY + actFloorH - 0.25, baseY + actFloorH + 0.12, 0.24, greenCol, 5, 1);
      }
    } else if (style.facade === "curtain_modern") {
      // Full modern glass curtain wall (STC, Hagey Hall Hub, SLC-PAC Expansion, E3 NE stairwell)
      const pad = Math.min(0.5 / len, 0.05);
      for (let f = 0; f < nFloors; f++) {
        const fy0 = baseY + f * actFloorH;
        const fy1 = fy0 + actFloorH;
        addWallBand(buckets.glass, a, b, pad, 1 - pad, fy0 + 0.32, fy1 - 0.32, 0.07, glassCol, 4.2, actFloorH);
        addWallBand(buckets.trim, a, b, 0, 1, fy1 - 0.32, fy1 + 0.04, 0.12, accentCol, 6, 1);
      }
    } else if (style.facade === "modern_brick_glass") {
      // AHS Expansion, M3, Tatham Centre, Needles Hall Exp, EIT: brick piers framing wide gridded glass bays
      const bayW = 7.2;
      const nBays = Math.max(1, Math.floor((len - 1.6) / bayW));
      const baySpan = (len - 1.6) / nBays;
      for (let k = 0; k < nBays; k++) {
        const u0 = (0.8 + k * baySpan + 0.65) / len;
        const u1 = (0.8 + (k + 1) * baySpan - 0.65) / len;
        if (u1 <= u0 + 0.02) continue;
        for (let f = 0; f < nFloors; f++) {
          const fy0 = baseY + f * actFloorH;
          const fy1 = fy0 + actFloorH;
          addWallBand(buckets.glass, a, b, u0, u1, fy0 + 0.65, fy1 - 0.45, 0.06, glassCol, 3.0, 2.4);
          addWallBand(buckets.trim, a, b, u0, u1, fy0 + 0.55, fy0 + 0.65, 0.09, trimCol, 4, 1);
        }
      }
      // Crisp top cornice fascia
      addWallBand(buckets.trim, a, b, 0, 1, roofY - 0.48, roofY + 0.04, 0.12, accentCol, 6, 1);
    } else if (style.facade === "classic_brick_ribbon") {
      // Classic 1960s/70s UW warm brown/tan brick with continuous ribbon windows + pale concrete sills
      const pad = Math.min(1.0 / len, 0.09);
      for (let f = 0; f < nFloors; f++) {
        const fy0 = baseY + f * actFloorH;
        const sill = fy0 + (f === 0 ? 0.90 : 0.98);
        const head = fy0 + actFloorH - 0.68;
        if (head > sill + 0.45) {
          addWallBand(buckets.glass, a, b, pad, 1 - pad, sill, head, 0.06, glassCol, 3.8, 2.3);
          addWallBand(buckets.trim, a, b, pad, 1 - pad, sill - 0.14, sill, 0.10, trimCol, 6, 1);
        }
      }
      // Pale concrete roof fascia cornice where specified
      if (style.accentColor !== undefined) {
        addWallBand(buckets.panel, a, b, 0, 1, roofY - 0.55, roofY + 0.02, 0.11, accentCol, 6, 1);
      }
    } else if (style.facade === "industrial") {
      // Central Services, Commissary, GSC, Interlocking bungalow: sparse high clerestory windows + loading trim
      const pad = Math.min(1.2 / len, 0.12);
      const topFloorY0 = roofY - actFloorH;
      addWallBand(buckets.glass, a, b, pad, 1 - pad, topFloorY0 + actFloorH * 0.48, roofY - 0.55, 0.06, glassCol, 4.0, 1.4);
      addWallBand(buckets.trim, a, b, 0, 1, roofY - 0.42, roofY + 0.04, 0.10, trimCol, 6, 1);
    } else {
      // "punched_brick": rhythmic square/rectangular windows (E2, DWE courtyard, Graduate House, University Club, RCH)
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
  }

  return { baseY, roofY };
}

/** Add an arched/barrel-vaulted glazed skylight ridge along a rectangular footprint's long axis (Davis Centre). */
function addBarrelVaultSkylight(
  ccw: Vec2[],
  roofY: number,
  frameHex: number,
  glassCol: THREE.Color,
  buckets: EastBuckets,
): void {
  // Find longest edge to determine building axis
  let bestLen = 0, ux = 1, uy = 0;
  for (let i = 0; i < ccw.length; i++) {
    const a = ccw[i], b = ccw[(i + 1) % ccw.length];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d > bestLen) {
      bestLen = d;
      ux = (b[0] - a[0]) / d;
      uy = (b[1] - a[1]) / d;
    }
  }
  const vx = -uy, vy = ux;
  const [ce, cn] = ringCentroid(ccw);
  let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
  for (const [e, n] of ccw) {
    const u = (e - ce) * ux + (n - cn) * uy;
    const v = (e - ce) * vx + (n - cn) * vy;
    if (u < minU) minU = u;
    if (u > maxU) maxU = u;
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const spanU = (maxU - minU) * 0.72;
  const spanV = Math.min(10.0, (maxV - minV) * 0.34);
  if (spanU < 8 || spanV < 3) return;
  const midU = (minU + maxU) * 0.5;
  const midV = (minV + maxV) * 0.5;
  const frameCol = new THREE.Color(frameHex);

  const halfU = spanU * 0.5;
  const halfV = spanV * 0.5;
  const rise = Math.min(3.2, halfV * 0.65);
  const segs = 6;

  const pt3 = (u: number, v: number, y: number): [number, number, number] => [
    ce + u * ux + v * vx,
    y,
    -(cn + u * uy + v * vy),
  ];

  // Glazed segmented barrel-vault shell
  for (let s = 0; s < segs; s++) {
    const a0 = (s / segs) * Math.PI;
    const a1 = ((s + 1) / segs) * Math.PI;
    const v0 = midV - Math.cos(a0) * halfV;
    const y0 = roofY + Math.sin(a0) * rise;
    const v1 = midV - Math.cos(a1) * halfV;
    const y1 = roofY + Math.sin(a1) * rise;
    buckets.glass.quad(
      pt3(midU - halfU, v0, y0),
      pt3(midU + halfU, v0, y0),
      pt3(midU + halfU, v1, y1),
      pt3(midU - halfU, v1, y1),
      glassCol,
      spanU / 4,
      1.2,
    );
  }
  // End gables + teal structural ribs every 6 m
  const nRibs = Math.max(3, Math.round(spanU / 6.0));
  for (let r = 0; r <= nRibs; r++) {
    const u = midU - halfU + (r / nRibs) * spanU;
    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * Math.PI;
      const a1 = ((s + 1) / segs) * Math.PI;
      const vm = midV - Math.cos((a0 + a1) * 0.5) * (halfV + 0.12);
      const ym = roofY + Math.sin((a0 + a1) * 0.5) * (rise + 0.12);
      const re = ce + u * ux + vm * vx;
      const rn = cn + u * uy + vm * vy;
      buckets.trim.box(re, ym, -rn, 0.24, 0.24, spanV / segs + 0.2, Math.atan2(uy, ux), frameCol, 1, 1);
    }
  }
}

/**
 * Helper to build a multi-part OSM building cleanly:
 * - Renders each part (skipping any part indices in `skipParts`).
 * - Shares a building-level datum for stacked/elevated parts (`minHeight > 0.5`) so cantilevers
 *   and skybridges never float detached from their parent floors.
 * - Ground-contact parts on sloped hills seat at their own local terrain maxY (or shared datum
 *   when `unifiedDatum` is true for flat-pad towers like Dana Porter).
 */
export function buildMultiPartCoreBuilding(
  b: Building,
  defaultStyle: CorePartStyle,
  buckets: EastBuckets,
  terrain: Terrain,
  externalNeighbors: NeighborVolume[],
  opts?: {
    skipParts?: Set<number>;
    unifiedDatum?: boolean;
    /** Override style or height per part index. */
    partOverride?: (part: BuildingPart, idx: number) => Partial<CorePartStyle & { height: number; minHeight: number }> | null;
    heightOverride?: number;
    /** Optional outer collar offset (m) to sample so hillside berms never bury ground-floor windows. */
    outerCollarM?: number;
  },
): { baseY: number; minY: number; maxY: number } {
  const bRange = ringTerrainRange(b.footprint, terrain);
  const bCollarMax = opts?.outerCollarM ? ringTerrainRange(offsetRing(ensureCCW(b.footprint), opts.outerCollarM), terrain).maxY : bRange.maxY;
  const bDatum = Math.max(bRange.maxY, bCollarMax) + 0.04;
  const parts = b.parts ?? [];

  // Filter out this building's own outer footprint from externalNeighbors so nested parts are never self-masked
  const extWithoutSelf = externalNeighbors.filter((nv) => nv.ring !== b.footprint);

  if (parts.length === 0) {
    const h = opts?.heightOverride ?? Math.max(4.4, b.height ?? 10.0);
    buildCoreVolume(b.footprint, b.holes ?? [], defaultStyle, buckets, terrain, {
      height: h,
      minHeight: 0,
      datumBaseY: bDatum,
      minFoundY: bRange.minY,
      outerCollarM: opts?.outerCollarM,
      neighborVols: extWithoutSelf,
    });
    return { baseY: bDatum, minY: bRange.minY, maxY: Math.max(bRange.maxY, bCollarMax) };
  }

  for (let idx = 0; idx < parts.length; idx++) {
    if (opts?.skipParts?.has(idx)) continue;
    const p = parts[idx];
    const ov = opts?.partOverride?.(p, idx) ?? null;
    const pStyle: CorePartStyle = ov ? { ...defaultStyle, ...ov } : defaultStyle;
    const pMinH = ov?.minHeight ?? p.minHeight ?? 0;
    const pH = ov?.height ?? Math.max(pMinH + 3.0, p.height ?? b.height ?? 10.0);
    const pRange = ringTerrainRange(p.footprint, terrain);
    const pCollarMax = opts?.outerCollarM ? ringTerrainRange(offsetRing(ensureCCW(p.footprint), opts.outerCollarM), terrain).maxY : pRange.maxY;
    const useDatum = opts?.unifiedDatum || pMinH > 0.5 ? bDatum : Math.max(pRange.maxY, pCollarMax) + 0.04;

    // Combine external neighbors with sibling parts (each carrying its true vertical [minH, topH])
    const maskingVols: NeighborVolume[] = extWithoutSelf.slice();
    for (let j = 0; j < parts.length; j++) {
      if (j === idx || opts?.skipParts?.has(j)) continue;
      maskingVols.push({
        ring: parts[j].footprint,
        minH: parts[j].minHeight ?? 0,
        topH: parts[j].height ?? b.height ?? 10.0,
      });
    }

    buildCoreVolume(p.footprint, p.holes ?? [], pStyle, buckets, terrain, {
      height: pH,
      minHeight: pMinH,
      datumBaseY: useDatum,
      minFoundY: Math.min(bRange.minY, pRange.minY),
      neighborVols: maskingVols,
    });
  }
  return { baseY: bDatum, minY: bRange.minY, maxY: bRange.maxY };
}

/**
 * Build a clean enclosed or open elevated pedestrian skybridge between two world-space endpoints,
 * with solid concrete/metal deck, glazed side walls, roof slab, and optional concrete piers.
 */
export function buildElevatedSkybridge(
  a: Vec2,
  b: Vec2,
  deckY: number,
  width: number,
  height: number,
  buckets: EastBuckets,
  opts: {
    deckColor: number;
    frameColor: number;
    glassColor: number;
    roofColor: number;
    pierFracs?: number[];
    terrain: Terrain;
  },
): void {
  const dx = b[0] - a[0], dn = b[1] - a[1];
  const len = Math.hypot(dx, dn);
  if (len < 1.5) return;
  const yaw = Math.atan2(dn, dx);
  const ce = (a[0] + b[0]) * 0.5;
  const cn = (a[1] + b[1]) * 0.5;
  const ux = dx / len, un = dn / len;
  const nx = -un, nn = ux;

  const deckCol = new THREE.Color(opts.deckColor);
  const frameCol = new THREE.Color(opts.frameColor);
  const glassCol = new THREE.Color(opts.glassColor);
  const roofCol = new THREE.Color(opts.roofColor);

  // Structural girder deck + parapet curb
  buckets.panel.box(ce, deckY - 0.45, -cn, len + 0.8, 0.90, width, yaw, deckCol, 5, 2);
  // Side lower solid parapets (0.65m above deck)
  const sideOff = width * 0.5 - 0.14;
  for (const s of [-1, 1]) {
    buckets.panel.box(ce + nx * s * sideOff, deckY + 0.32, -(cn + nn * s * sideOff), len + 0.6, 0.65, 0.28, yaw, deckCol, 5, 1);
    // Continuous glazed side wall
    buckets.glass.box(ce + nx * s * (sideOff - 0.02), deckY + 0.65 + (height - 0.95) * 0.5, -(cn + nn * s * (sideOff - 0.02)), len, height - 0.95, 0.12, yaw, glassCol, 4, 2.5);
  }
  // Vertical window mullions every 2.8 m
  const nM = Math.max(2, Math.floor(len / 2.8));
  for (let k = 0; k <= nM; k++) {
    const t = k / nM;
    const pe = a[0] + dx * t, pn = a[1] + dn * t;
    for (const s of [-1, 1]) {
      buckets.trim.box(pe + nx * s * sideOff, deckY + height * 0.5, -(pn + nn * s * sideOff), 0.16, height, 0.18, yaw, frameCol, 1, 2);
    }
  }
  // Thin overhanging flat roof slab
  buckets.roof.box(ce, deckY + height + 0.14, -cn, len + 0.9, 0.28, width + 0.5, yaw, roofCol, 5, 5);
  buckets.trim.box(ce, deckY + height + 0.14, -cn, len + 0.95, 0.30, width + 0.55, yaw, frameCol, 5, 1);

  // Sculptural flared concrete support T-piers
  for (const f of opts.pierFracs ?? []) {
    const pe = a[0] + dx * f, pn = a[1] + dn * f;
    const gy = opts.terrain.heightAt(pe, pn) - 1.2;
    const topY = deckY - 0.88;
    if (topY <= gy + 0.5) continue;
    const hPier = topY - gy;
    // Main column shaft
    buckets.panel.box(pe, gy + hPier * 0.5, -pn, 1.35, hPier, 1.85, yaw, deckCol, 3, 4);
    // Flared capital / crosshead beam under bridge girder
    buckets.panel.box(pe, topY - 0.45, -pn, 1.55, 0.90, width * 0.92, yaw, deckCol, 3, 2);
  }
}

/**
 * Add a continuous sloped 3D concrete staircase with solid cheek walls & continuous sloped tubular handrails.
 */
export function buildSlopedStaircase(
  botCenter: Vec2,
  topCenter: Vec2,
  botY: number,
  topY: number,
  width: number,
  buckets: EastBuckets,
  opts: {
    stepColor: number;
    wallColor: number;
    railColor: number;
    cheekBucket?: "brick" | "panel";
  },
): void {
  const dx = topCenter[0] - botCenter[0], dn = topCenter[1] - botCenter[1];
  const run = Math.hypot(dx, dn);
  const rise = topY - botY;
  if (run < 0.8 || rise < 0.3) return;
  const ux = dx / run, un = dn / run;
  const nx = -un, nn = ux;
  const yaw = Math.atan2(dn, dx);

  const stepCol = new THREE.Color(opts.stepColor);
  const wallCol = new THREE.Color(opts.wallColor);
  const railCol = new THREE.Color(opts.railColor);
  const cheekAcc = buckets[opts.cheekBucket ?? "panel"];

  // Solid stepped treads + full backing down to botY - 0.8
  const nSteps = Math.max(4, Math.min(26, Math.round(rise / 0.18)));
  const treadD = run / nSteps;
  for (let i = 0; i < nSteps; i++) {
    const t0 = i / nSteps, t1 = (i + 1) / nSteps;
    const tm = (t0 + t1) * 0.5;
    const syTop = botY + t1 * rise;
    const syBot = botY - 0.8;
    const se = botCenter[0] + dx * tm;
    const sn = botCenter[1] + dn * tm;
    buckets.panel.box(se, (syTop + syBot) * 0.5, -sn, treadD + 0.06, syTop - syBot, width, yaw, stepCol, 3, 2);
  }

  // Solid cheek walls on both sides + true continuous sloped 3D handrails (never stepped boxes!)
  const slopeAngle = Math.atan2(rise, run);
  const slopeLen = Math.hypot(run, rise);
  const railOffsets = width > 4.5 ? [-width * 0.5 - 0.15, 0, width * 0.5 + 0.15] : [-width * 0.5 - 0.15, width * 0.5 + 0.15];

  for (const s of [-1, 1]) {
    const off = s * (width * 0.5 + 0.22);
    // Tapered solid cheek wall (extruded quad prism via 2-step sloped wedge)
    const p0e = botCenter[0] + nx * off, p0n = botCenter[1] + nn * off;
    const p1e = topCenter[0] + nx * off, p1n = topCenter[1] + nn * off;
    const hw = 0.22;
    const mk = (e: number, n: number, y: number, lat: number): [number, number, number] => [
      e + nx * lat, y, -(n + nn * lat),
    ];
    const b0 = botY - 0.8;
    const t0 = botY + 0.55;
    const t1 = topY + 0.55;
    // Outer, inner, top sloped, front, back quads
    cheekAcc.quad(mk(p0e, p0n, b0, hw), mk(p1e, p1n, b0, hw), mk(p1e, p1n, t1, hw), mk(p0e, p0n, t0, hw), wallCol, slopeLen / 4, 2);
    cheekAcc.quad(mk(p1e, p1n, b0, -hw), mk(p0e, p0n, b0, -hw), mk(p0e, p0n, t0, -hw), mk(p1e, p1n, t1, -hw), wallCol, slopeLen / 4, 2);
    cheekAcc.quad(mk(p0e, p0n, t0, -hw), mk(p0e, p0n, t0, hw), mk(p1e, p1n, t1, hw), mk(p1e, p1n, t1, -hw), wallCol, 1, slopeLen / 4);
    cheekAcc.quad(mk(p0e, p0n, b0, -hw), mk(p0e, p0n, b0, hw), mk(p0e, p0n, t0, hw), mk(p0e, p0n, t0, -hw), wallCol, 1, 2);
  }

  // Continuous sloped 3D tubular handrails + vertical balusters
  for (const off of railOffsets) {
    const p0e = botCenter[0] + nx * off, p0n = botCenter[1] + nn * off;
    const p1e = topCenter[0] + nx * off, p1n = topCenter[1] + nn * off;
    const r0Y = botY + 0.96, r1Y = topY + 0.96;
    // Continuous sloped rail beam (4-sided 3D tube)
    const r = 0.04;
    const perpY = Math.cos(slopeAngle) * r;
    const perpU = -Math.sin(slopeAngle) * r;
    const vtx = (e: number, n: number, y: number, du: number, dnLat: number, dy: number): [number, number, number] => [
      e + ux * du + nx * dnLat, y + dy, -(n + un * du + nn * dnLat),
    ];
    const aL = vtx(p0e, p0n, r0Y, 0, -r, 0), aR = vtx(p0e, p0n, r0Y, 0, r, 0);
    const aT = vtx(p0e, p0n, r0Y, perpU, 0, perpY), aB = vtx(p0e, p0n, r0Y, -perpU, 0, -perpY);
    const bL = vtx(p1e, p1n, r1Y, 0, -r, 0), bR = vtx(p1e, p1n, r1Y, 0, r, 0);
    const bT = vtx(p1e, p1n, r1Y, perpU, 0, perpY), bB = vtx(p1e, p1n, r1Y, -perpU, 0, -perpY);
    buckets.trim.quad(aL, bL, bT, aT, railCol, slopeLen, 1);
    buckets.trim.quad(aT, bT, bR, aR, railCol, slopeLen, 1);
    buckets.trim.quad(aR, bR, bB, aB, railCol, slopeLen, 1);
    buckets.trim.quad(aB, bB, bL, aL, railCol, slopeLen, 1);
    // Vertical support posts every ~1.8 m
    const nPosts = Math.max(2, Math.round(run / 1.8));
    for (let k = 0; k <= nPosts; k++) {
      const t = k / nPosts;
      const pe = p0e + dx * t, pn = p0n + dn * t;
      const pyBot = botY + t * rise;
      buckets.trim.box(pe, pyBot + 0.48, -pn, 0.06, 0.96, 0.06, yaw, railCol, 1, 1);
    }
  }
}

export { offsetRing, ringCentroid, ringTerrainRange };
