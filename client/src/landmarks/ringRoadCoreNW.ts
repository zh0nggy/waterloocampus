import * as THREE from "three";
import type { Building, Vec2 } from "@wc/shared";
import type { Terrain } from "../terrain";
import {
  addDrapedCap,
  addFlatCap,
  addWallBox,
  ensureCCW,
  ringCentroid,
  ringTerrainRange,
  type EastBuckets,
} from "./eastShared";
import {
  buildCoreVolume,
  buildElevatedSkybridge,
  buildMultiPartCoreBuilding,
  buildSlopedStaircase,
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
  "w43250596",   // Physical Activities Complex (PAC)
  "w142917787",  // Lyle S. Hallman Institute for Health Promotion (LHI)
  "w382726586",  // Applied Health Sciences Expansion Building (HLTH EXP)
  "w43250643",   // B.C. Matthews Hall (BMH)
  "w268467672",  // BMH north entrance/mechanical vestibule
  "w43250627",   // Student Life Centre (SLC + SLC–PAC Expansion)
  "w1027588311", // PAC–SLC connecting link
  "w1544852727", // Skén:nen Tsi Nón:we Tewaya’taróroks (Indigenous Outdoor Gathering Space)

  // Zone 2: North Math, Computer & Central Services
  "w154056255",  // Energy Research Centre (ERC)
  "w1342934521", // Mathematics 3 (M3)
  "w43250641",   // Central Services Building (CSB + iconic 42m steam smokestack)
  "w350394201",  // General Services Complex (GSC)
  "w43250642",   // Commissary (COM)
  "w43250630",   // Mathematics & Computer (MC)
  "w182921021",  // MC north entrance/utility structure
  "w1027581483", // MC–QNC elevated glazed skybridge
  "r8765264",    // William G. Davis Computer Research Centre (DC)
  "w894436107",  // Univ of Waterloo Interlocking (ION LRT equipment bungalow)
  "w1488890722", // Suppressed: Ring Rd @ DC bus shelter (modeled in streetscape.ts)
  "w1534111676", // Suppressed: Tiny 5m² ION LRT station kiosk (modeled in streetscape.ts)
]);

/** Street-View & satellite-verified unmapped/suppressed structures in NW & North zones. */
export const NW_NORTH_SUPPRESSED_IDS = new Set<string>([
  "w1488890722", // DC Ring Rd bus shelter (pano w-W07F12vi-Lf_6Rp_K3Iw 2025-05 -> streetscape.ts)
  "w1534111676", // Tiny 5m² ION platform kiosk (already covered by streetscape.ts ION station)
]);

/** Elevated indoor/campus skybridge IDs skipped in buildDistrictEntrances. */
export const NW_NORTH_SKIP_ENTRANCE_IDS = new Set<string>([
  "w1027588311",
  "w1027581483",
  "w1544852727",
  "w894436107",
  "w1488890722",
  "w1534111676",
]);

/**
 * Street-View-verified Central Services Building 42 m cylindrical pale-concrete UW steam smokestack
 * (panos 4mglK86Guww2Oo3dw1S8TQ 2019-07 & qL42XE_kv5cRb36VfoY2w 2025-05).
 */
const CSB_SMOKESTACK = { e: -48.5, n: 363.0, height: 42.0, rBot: 2.35, rTop: 1.55 };

/**
 * Street-View-verified M3-to-MC elevated 2nd-floor glazed skybridge
 * (pano mA-kLDTOjvw4-_2lBqnBcA 2015-08 & 2026 Google Maps Satellite).
 */
const M3_MC_SKYBRIDGE: { a: Vec2; b: Vec2 } = {
  a: [-89.5, 270.0],
  b: [-76.5, 224.0],
};

/**
 * Build Skén:nen Tsi Nón:we Tewaya’taróroks (Indigenous Outdoor Gathering Space, w1544852727)
 * Verified from 2026 Google Maps Satellite (01_nw_pac_bmh_sat_overlay.png):
 * Open 12-sided circular timber pavilion on BMH Green with radial cedar posts, conical dark
 * standing-seam roof with central oculus skylight, and a circular paved concrete/stone plaza.
 */
function buildIndigenousGatheringSpace(
  b: Building,
  buckets: EastBuckets,
  terrain: Terrain,
): void {
  const [ce, cn] = ringCentroid(b.footprint);
  const { maxY } = ringTerrainRange(b.footprint, terrain);
  const baseY = maxY + 0.04;

  // Circular paved stone/concrete gathering plaza (radius 15.5 m) draped cleanly over BMH Green
  const plazaRing: Vec2[] = [];
  const pSides = 24;
  for (let i = 0; i < pSides; i++) {
    const a = (i / pSides) * Math.PI * 2;
    plazaRing.push([ce + Math.cos(a) * 15.5, cn + Math.sin(a) * 15.5]);
  }
  addDrapedCap(buckets.panel, plazaRing, terrain, 0.085, new THREE.Color(0xcbc4b8), 12);

  // Inner concentric dark-stone fire/ceremonial ring (radius 6.2 m)
  const innerRing: Vec2[] = [];
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    innerRing.push([ce + Math.cos(a) * 6.2, cn + Math.sin(a) * 6.2]);
  }
  addDrapedCap(buckets.trim, innerRing, terrain, 0.115, new THREE.Color(0x9d9487), 10);

  // 12 warm cedar structural posts supporting the circular pavilion canopy
  const cedarCol = new THREE.Color(0x8e5e36);
  const roofCol = new THREE.Color(0x4a5258);
  const oculusGlass = new THREE.Color(0x7ca2ba);
  const postR = 6.6;
  const eaveR = 8.4;
  const eaveY = baseY + 3.45;
  const peakY = baseY + 5.35;
  const oculusR = 2.0;

  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const pe = ce + Math.cos(a) * postR;
    const pn = cn + Math.sin(a) * postR;
    const py = terrain.heightAt(pe, pn) - 0.4;
    buckets.brick.prism(pe, pn, py, eaveY + 0.1, 0.20, 0.18, 8, cedarCol, true);
    // Low curved cedar bench segment between alternating posts
    if (i % 2 === 0) {
      const aMid = ((i + 0.5) / 12) * Math.PI * 2;
      const be = ce + Math.cos(aMid) * (postR + 3.8);
      const bn = cn + Math.sin(aMid) * (postR + 3.8);
      const by = terrain.heightAt(be, bn);
      buckets.brick.box(be, by + 0.42, -bn, 2.8, 0.14, 0.55, aMid + Math.PI * 0.5, cedarCol, 2, 1);
      buckets.trim.box(be, by + 0.21, -bn, 2.2, 0.42, 0.35, aMid + Math.PI * 0.5, new THREE.Color(0x7d7a74), 2, 1);
    }
  }

  // Conical 12-sided roof deck + warm cedar soffit underside + central glazed oculus ring
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI * 2;
    const a1 = ((i + 1) / 12) * Math.PI * 2;
    const e0: [number, number, number] = [ce + Math.cos(a0) * eaveR, eaveY, -(cn + Math.sin(a0) * eaveR)];
    const e1: [number, number, number] = [ce + Math.cos(a1) * eaveR, eaveY, -(cn + Math.sin(a1) * eaveR)];
    const o0: [number, number, number] = [ce + Math.cos(a0) * oculusR, peakY, -(cn + Math.sin(a0) * oculusR)];
    const o1: [number, number, number] = [ce + Math.cos(a1) * oculusR, peakY, -(cn + Math.sin(a1) * oculusR)];
    // Top roof slope
    buckets.roof.quad(e0, e1, o1, o0, roofCol, 2, 2);
    // Cedar timber soffit underside
    const s0: [number, number, number] = [e0[0], eaveY - 0.18, e0[2]];
    const s1: [number, number, number] = [e1[0], eaveY - 0.18, e1[2]];
    const so0: [number, number, number] = [o0[0], peakY - 0.18, o0[2]];
    const so1: [number, number, number] = [o1[0], peakY - 0.18, o1[2]];
    buckets.brick.quad(s1, s0, so0, so1, cedarCol, 2, 2);
    // Fascia rim closing the eave
    buckets.trim.quad(s0, s1, e1, e0, roofCol, 2, 1);
    // Glazed oculus skylight cap
    buckets.glass.tri(o0, o1, [ce, peakY + 0.45, -cn], oculusGlass);
  }
}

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

  // 2. Applied Health Sciences Expansion (w382726586) — 4F modern terracotta brick + blue-grey curtain glass (pano av_kyAl9gAh0_yjK8ffo1Q 2025-05)
  const ahs = byId.get("w382726586");
  if (ahs) {
    const style: CorePartStyle = {
      wallBucket: "brick",
      wallColor: 0x9e5942,
      trimColor: 0xcbd2d8,
      accentColor: 0x4c545c,
      glassColor: 0x547082,
      roofColor: 0x585e64,
      facade: "modern_brick_glass",
      floorH: 3.9,
      penthouse: true,
    };
    buildMultiPartCoreBuilding(ahs, style, buckets, terrain, allNeighborVols, {
      partOverride: (_p, idx) =>
        idx === 1 ? { facade: "curtain_modern", wallBucket: "panel", wallColor: 0x626b72 } : null,
    });
  }

  // 3. B.C. Matthews Hall (w43250643) & north vestibule (w268467672) — warm honey-terracotta brick + glazed atrium (panos ou17fyiGY7O5hWeQ-FDhYw 2025-05)
  const bmh = byId.get("w43250643");
  if (bmh) {
    const style: CorePartStyle = {
      wallBucket: "brick",
      wallColor: 0xa66b4c,
      trimColor: 0x454c54,
      accentColor: 0xc8c0b4,
      glassColor: 0x526f82,
      roofColor: 0x585c60,
      facade: "classic_brick_ribbon",
      floorH: 3.8,
      penthouse: true,
    };
    buildMultiPartCoreBuilding(bmh, style, buckets, terrain, allNeighborVols, {
      partOverride: (p, idx) =>
        idx === 1 || idx === 3
          ? { facade: "curtain_modern", wallBucket: "panel", wallColor: 0x4b535b }
          : p.height && p.height > 11
            ? { facade: "modern_brick_glass" }
            : null,
    });
  }
  const bmhVest = byId.get("w268467672");
  if (bmhVest) {
    buildCoreVolume(bmhVest.footprint, [], {
      wallBucket: "brick",
      wallColor: 0xa66b4c,
      trimColor: 0x454c54,
      glassColor: 0x526f82,
      roofColor: 0x585c60,
      facade: "curtain_modern",
      floorH: 4.2,
    }, buckets, terrain, { height: 4.4, neighborVols: extFor(bmhVest) });
  }

  // 4. Lyle S. Hallman Institute (w142917787) — 2F warm russet brick + dark ribbon windows (pano P6Sy4HXzttO8Tduf0sXkog 2014-09)
  const lhi = byId.get("w142917787");
  if (lhi) {
    buildMultiPartCoreBuilding(lhi, {
      wallBucket: "brick",
      wallColor: 0x9b5d47,
      trimColor: 0x4a4642,
      accentColor: 0xc9c2b6,
      glassColor: 0x4e6778,
      roofColor: 0x55595d,
      facade: "classic_brick_ribbon",
      floorH: 4.1,
    }, buckets, terrain, allNeighborVols);
  }

  // 5. Physical Activities Complex (w43250596) — iconic dark-brown brick fortress + 4 corner towers + south monumental stairs (pano dc4QXaDvUf_X0_YJBWdLFw 2015-08)
  const pac = byId.get("w43250596");
  if (pac) {
    const pacBaseStyle: CorePartStyle = {
      wallBucket: "brick",
      wallColor: 0x855a47,
      trimColor: 0xc2b9ac,
      accentColor: 0x595550,
      glassColor: 0x4e6677,
      roofColor: 0x9ba2a6,
      facade: "classic_brick_ribbon",
      floorH: 3.9,
    };
    buildMultiPartCoreBuilding(pac, pacBaseStyle, buckets, terrain, allNeighborVols, {
      partOverride: (p, idx) => {
        // Central massive arena hall (part[12]) — bright white/pale roof, clerestory top windows
        if (idx === 12) return { facade: "industrial", roofColor: 0xcad0d4, height: 19.2 };
        // 4 iconic solid brick vertical stairwell/mechanical corner towers (parts 8..11)
        if (idx >= 8 && idx <= 11) return { facade: "blank_brick", wallColor: 0x7c5240, roofColor: 0x625d58 };
        // Upper 4F perimeter gymnasium walls (parts 4..7): high clerestory band
        if ((p.height ?? 0) > 13) return { facade: "industrial", roofColor: 0x72787d };
        return null;
      },
    });
    // PAC South Level-2 grand concrete staircase & brick retaining walls on the hillside strictly north of Lot w130348913
    const stairBot: Vec2 = [-256.5, 141.2];
    const stairTop: Vec2 = [-253.0, 150.2];
    const yBot = terrain.heightAt(stairBot[0], stairBot[1]);
    const yTop = Math.max(yBot + 2.4, terrain.heightAt(stairTop[0], stairTop[1]) + 0.1);
    buildSlopedStaircase(stairBot, stairTop, yBot, yTop, 5.4, buckets, {
      stepColor: 0xc9c2b6,
      wallColor: 0x855a47,
      railColor: 0x3b4046,
      cheekBucket: "brick",
    });
  }

  // 6. Student Life Centre (w43250627) + PAC-SLC link (w1027588311) — warm buff-brown brick + modern glass SLC–PAC Expansion + MC skybridge
  const slc = byId.get("w43250627");
  if (slc) {
    const slcBase: CorePartStyle = {
      wallBucket: "brick",
      wallColor: 0x9b6b54,
      trimColor: 0xd8d2c6,
      accentColor: 0xd8d2c6,
      glassColor: 0x5a788b,
      roofColor: 0x697076,
      facade: "classic_brick_ribbon",
      floorH: 3.9,
    };
    buildMultiPartCoreBuilding(slc, slcBase, buckets, terrain, allNeighborVols, {
      partOverride: (p, idx) => {
        if (idx === 8) {
          return {
            wallBucket: "panel",
            wallColor: 0xccd4da,
            trimColor: 0x4c5862,
            glassColor: 0x65889e,
            roofColor: 0xbac4cc,
            facade: "curtain_modern",
          };
        }
        if (idx === 9 || idx === 10) {
          return {
            wallBucket: "panel",
            wallColor: 0xdce4e8,
            trimColor: 0xe6edf0,
            accentColor: 0x738490,
            glassColor: 0x6990a6,
            roofColor: 0xc8dcd8,
            facade: "diagrid_glass",
          };
        }
        if ((p.minHeight ?? 0) > 0.5) return { facade: "curtain_modern" };
        return null;
      },
    });
  }
  const pacSlcLink = byId.get("w1027588311");
  if (pacSlcLink) {
    buildCoreVolume(pacSlcLink.footprint, [], {
      wallBucket: "panel",
      wallColor: 0xd8e0e4,
      trimColor: 0x5c666e,
      glassColor: 0x678da3,
      roofColor: 0xc2d4d2,
      facade: "curtain_modern",
      floorH: 4.0,
    }, buckets, terrain, { height: 8.6, minHeight: 3.8, neighborVols: extFor(pacSlcLink) });
  }

  // 7. Skén:nen Tsi Nón:we Tewaya’taróroks (w1544852727) — Indigenous Outdoor Gathering Space pavilion
  const igs = byId.get("w1544852727");
  if (igs) buildIndigenousGatheringSpace(igs, buckets, terrain);

  // 8. Energy Research Centre (w154056255) — 4F warm brown brick + pale grey precast bands (pano WhlVRt6wQ90wJGzDozUYOQ 2014-09)
  const erc = byId.get("w154056255");
  if (erc) {
    buildMultiPartCoreBuilding(erc, {
      wallBucket: "brick",
      wallColor: 0x946a56,
      trimColor: 0xd5d2cb,
      accentColor: 0xc9c6be,
      glassColor: 0x567285,
      roofColor: 0x5d6268,
      facade: "classic_brick_ribbon",
      floorH: 3.9,
      penthouse: true,
    }, buckets, terrain, allNeighborVols);
  }

  // 9. Mathematics 3 (w1342934521) — iconic 4F bright terracotta-red brick + large gridded silver-mullion glass bays + M3–MC skybridge (pano mA-kLDTOjvw4-_2lBqnBcA 2015-08)
  const m3 = byId.get("w1342934521");
  if (m3) {
    const m3Info = buildMultiPartCoreBuilding(m3, {
      wallBucket: "brick",
      wallColor: 0xb2543d,
      trimColor: 0xd8dfe4,
      accentColor: 0x3b4046,
      glassColor: 0x5b7d94,
      roofColor: 0x585e64,
      facade: "modern_brick_glass",
      floorH: 4.0,
      penthouse: true,
    }, buckets, terrain, allNeighborVols);

    // Glazed 2nd-floor elevated skybridge from M3 south to MC north (clear-spanning William Tutte drive, pano mA-kLDTOjvw4-_2lBqnBcA 2015-08)
    buildElevatedSkybridge(
      M3_MC_SKYBRIDGE.a,
      M3_MC_SKYBRIDGE.b,
      m3Info.baseY + 4.4,
      3.8,
      3.4,
      buckets,
      {
        deckColor: 0xcbd0d4,
        frameColor: 0xd8dfe4,
        glassColor: 0x62859c,
        roofColor: 0x6b7278,
        pierFracs: [],
        terrain,
      },
    );
  }

  // 10. Central Services Building (w43250641) — 2F dark brown-grey brick plant + corrugated penthouse + iconic 42 m concrete smokestack (pano 4mglK86Guww2Oo3dw1S8TQ 2019-07)
  const csb = byId.get("w43250641");
  if (csb) {
    const csbInfo = buildMultiPartCoreBuilding(csb, {
      wallBucket: "brick",
      wallColor: 0x7b6352,
      trimColor: 0x52575d,
      accentColor: 0x666c72,
      glassColor: 0x4e6472,
      roofColor: 0x555a60,
      facade: "industrial",
      floorH: 4.6,
      penthouse: true,
    }, buckets, terrain, allNeighborVols, { heightOverride: 9.2 });

    // Iconic 42 m cylindrical pale-concrete UW Central Plant steam smokestack
    const stY0 = terrain.heightAt(CSB_SMOKESTACK.e, CSB_SMOKESTACK.n) - 1.0;
    const stY1 = csbInfo.baseY + CSB_SMOKESTACK.height;
    const stackCol = new THREE.Color(0xc5bfb5);
    buckets.panel.prism(
      CSB_SMOKESTACK.e,
      CSB_SMOKESTACK.n,
      stY0,
      stY1,
      CSB_SMOKESTACK.rBot,
      CSB_SMOKESTACK.rTop,
      16,
      stackCol,
      true,
    );
    // Dark aviation/soot cap ring at chimney top
    buckets.trim.prism(
      CSB_SMOKESTACK.e,
      CSB_SMOKESTACK.n,
      stY1 - 1.2,
      stY1 + 0.15,
      CSB_SMOKESTACK.rTop + 0.08,
      CSB_SMOKESTACK.rTop + 0.06,
      16,
      new THREE.Color(0x464a4f),
      true,
    );
  }

  // 11. General Services Complex (w350394201) — 2F textured brown brick utility complex (pano AXucKpaxmV3S-blqxkDMfA 2014-09)
  const gsc = byId.get("w350394201");
  if (gsc) {
    buildMultiPartCoreBuilding(gsc, {
      wallBucket: "brick",
      wallColor: 0x866552,
      trimColor: 0xcbc5ba,
      glassColor: 0x50697a,
      roofColor: 0x5e6368,
      facade: "industrial",
      floorH: 4.2,
      penthouse: true,
    }, buckets, terrain, allNeighborVols);
  }

  // 12. Commissary (w43250642) — 1F tan/buff brick & concrete warehouse (pano qL42XE_kv5cRb36VfoY2w 2025-05)
  const com = byId.get("w43250642");
  if (com) {
    buildMultiPartCoreBuilding(com, {
      wallBucket: "brick",
      wallColor: 0xab967a,
      trimColor: 0xd2cbc0,
      glassColor: 0x526b7c,
      roofColor: 0x62676d,
      facade: "industrial",
      floorH: 4.8,
    }, buckets, terrain, allNeighborVols);
  }

  // 13. Mathematics & Computer (w43250630) + north vestibule (w182921021) + MC–QNC skybridge (w1027581483)
  // Iconic 6–7 storey brutalist pale-grey board-formed concrete monolith with 4 protruding 7F corner towers
  const mc = byId.get("w43250630");
  if (mc) {
    buildMultiPartCoreBuilding(mc, {
      wallBucket: "panel",
      wallColor: 0xc2bcb2,
      trimColor: 0xd0cac0,
      accentColor: 0xb2aba0,
      glassColor: 0x496173,
      roofColor: 0x64696f,
      facade: "brutalist_slab",
      floorH: 3.9,
    }, buckets, terrain, allNeighborVols, {
      unifiedDatum: true,
      partOverride: (_p, idx) => {
        if (idx === 5 || idx === 6 || idx === 8 || idx === 9) {
          return { facade: "blank_brick", wallBucket: "panel", wallColor: 0xbcb6ac };
        }
        return null;
      },
    });
  }
  const mcNorth = byId.get("w182921021");
  if (mcNorth) {
    buildCoreVolume(mcNorth.footprint, [], {
      wallBucket: "panel",
      wallColor: 0xc2bcb2,
      trimColor: 0xd0cac0,
      glassColor: 0x4b6375,
      roofColor: 0x64696f,
      facade: "industrial",
      floorH: 4.0,
    }, buckets, terrain, { height: 4.8, neighborVols: extFor(mcNorth) });
  }
  const mcQncBridge = byId.get("w1027581483");
  if (mcQncBridge) {
    buildCoreVolume(mcQncBridge.footprint, [], {
      wallBucket: "panel",
      wallColor: 0xc9d2d8,
      trimColor: 0x4a5660,
      glassColor: 0x63879e,
      roofColor: 0x6c757c,
      facade: "curtain_modern",
      floorH: 4.0,
    }, buckets, terrain, { height: 8.6, minHeight: 4.0, neighborVols: extFor(mcQncBridge) });
  }

  // 14. William G. Davis Computer Research Centre (r8765264) — iconic 19-part postmodern rose-beige & teal steel masterpiece
  const dc = byId.get("r8765264");
  if (dc) {
    const dcBase: CorePartStyle = {
      wallBucket: "panel",
      wallColor: 0xd9cec6,
      trimColor: 0x2c6e68,
      accentColor: 0x2c6e68,
      glassColor: 0x5c858e,
      roofColor: 0x748586,
      facade: "teal_postmodern",
      floorH: 3.9,
    };
    buildMultiPartCoreBuilding(dc, dcBase, buckets, terrain, allNeighborVols, {
      partOverride: (p, idx) => {
        if (idx === 12 || idx === 4) {
          return {
            facade: "teal_postmodern",
            roundSkylight: true,
            skylightColor: 0x2a6b65,
            roofColor: 0x6b8486,
          };
        }
        if (idx === 6 || idx === 7) {
          return {
            wallBucket: "panel",
            wallColor: 0x2f706a,
            trimColor: 0x265d58,
            glassColor: 0x6995a0,
            roofColor: 0x5f969a,
            facade: "curtain_modern",
          };
        }
        if ((p.minHeight ?? 0) > 0.5) {
          return { facade: "curtain_modern", wallColor: 0x2f706a, roofColor: 0x6b7f82 };
        }
        return null;
      },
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
    addWallBox(buckets.trim, ce - 2.6, cn, -1, 0, gy, gy + 2.2, 1.1, 0.14, new THREE.Color(0x4b5157));
  }

  void addFlatCap;
}
