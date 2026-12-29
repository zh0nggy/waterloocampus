import * as THREE from "three";
import type { Building } from "@wc/shared";
import type { Terrain } from "../terrain";
import {
  addWallBox,
  ensureCCW,
  ringCentroid,
  type EastBuckets,
} from "./eastShared";
import {
  buildCoreVolume,
  type CorePartStyle,
  type NeighborVolume,
} from "./ringRoadCoreShared";

/**
 * Zone 1 (NW: Athletics, Health & Student Life) + Zone 2 (North: Math, Davis Centre & Central Services)
 * inside and around Ring Road.
 *
 * All heights, materials, window systems, skylit vaults, chimneys, and skybridges verified against
 * 2014–2025 Google Street View & 2026 Google Maps Satellite.
 */

export const NW_NORTH_BUILDING_IDS = new Set<string>([
  // Zone 1: NW Athletics, Health & Student Life
  "w43250617",   // University Club

  // Zone 2: North Math, Computer & Central Services
  "w894436107",  // Univ of Waterloo Interlocking (ION LRT equipment bungalow)
  "w1488890722", // Suppressed: Ring Rd @ DC bus shelter (modeled in streetscape.ts)
  "w1534111676", // Suppressed: Tiny 5m² ION LRT station kiosk (modeled in streetscape.ts)
  "w1488890714", // Suppressed: Ring Rd South visitor/GRT shelter (modeled in streetscape.ts)
]);

/** Street-View & satellite-verified unmapped/suppressed structures in NW & North zones. */
export const NW_NORTH_SUPPRESSED_IDS = new Set<string>([
  "w1488890722", // DC Ring Rd bus shelter (pano w-W07F12vi-Lf_6Rp_K3Iw 2025-05 -> streetscape.ts)
  "w1534111676", // Tiny 5m² ION platform kiosk (already covered by streetscape.ts ION station)
  "w1488890714", // Ring Rd South visitor/GRT shelter (pano okDXDsifL6xgReA4TSDApA 2025-05 -> streetscape.ts)
]);

/** Elevated indoor/campus skybridge IDs skipped in buildDistrictEntrances. */
export const NW_NORTH_SKIP_ENTRANCE_IDS = new Set<string>([
  "w894436107",
  "w1488890722",
  "w1534111676",
  "w1488890714",
]);

export function buildRingRoadCoreNW(
  buildings: Building[],
  allNeighborVols: NeighborVolume[],
  buckets: EastBuckets,
  terrain: Terrain,
): void {
  const byId = new Map<string, Building>();
  for (const b of buildings) byId.set(b.id, b);
  const extFor = (b: Building) => allNeighborVols.filter((nv) => nv.ring !== b.footprint);

  // 1. University Club (w43250617) — 1-storey warm russet-brown brick pavilion + hipped dark roof (panos 0QahdRqmfLDlGckl9vu3Rg 2019-07)
  const uc = byId.get("w43250617");
  if (uc) {
    const style: CorePartStyle = {
      wallBucket: "brick",
      wallColor: 0x8f5d47,
      trimColor: 0xd6cfc2,
      glassColor: 0x526b7c,
      roofColor: 0x4b443e,
      facade: "punched_brick",
      floorH: 4.4,
      pitchedRoof: true,
      hipRise: 2.3,
    };
    buildCoreVolume(uc.footprint, uc.holes ?? [], style, buckets, terrain, {
      height: 4.5,
      neighborVols: extFor(uc),
    });
  }

  // 15. Univ of Waterloo Interlocking (w894436107) — small 1-storey (3.6 m) ION LRT galvanized steel signaling bungalow
  const inter = byId.get("w894436107");
  if (inter) {
    buildCoreVolume(inter.footprint, [], {
      wallBucket: "siding",
      wallColor: 0x8d9398,
      trimColor: 0x52575d,
      glassColor: 0x485864,
      roofColor: 0x686e74,
      facade: "blank_brick",
      floorH: 3.6,
    }, buckets, terrain, { height: 3.6, neighborVols: extFor(inter) });
    const ccw = ensureCCW(inter.footprint);
    const [ce, cn] = ringCentroid(ccw);
    const gy = terrain.heightAt(ce, cn);
    // The door is set in the short wall at its south end, flat against it
    const walls = ccw.map((p, i) => ({ p, q: ccw[(i + 1) % ccw.length] })), short = Math.min(...walls.map(({ p, q }) => Math.hypot(q[0] - p[0], q[1] - p[1])));
    const { p, q } = walls.filter(w => Math.hypot(w.q[0] - w.p[0], w.q[1] - w.p[1]) < short + 0.3).sort((v, w) => v.p[1] + v.q[1] - w.p[1] - w.q[1])[0], me = (p[0] + q[0]) / 2, mn = (p[1] + q[1]) / 2, far = Math.hypot(me - ce, mn - cn);
    addWallBox(buckets.trim, me, mn, (me - ce) / far, (mn - cn) / far, gy - 0.1, gy + 2.2, 1.1, 0.14, new THREE.Color(0x4b5157));
  }

}
