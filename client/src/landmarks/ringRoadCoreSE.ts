import * as THREE from "three";
import type { Building, Vec2 } from "@wc/shared";
import type { Terrain } from "../terrain";
import {
  addDrapedCap,
  addPitchedRoof,
  addWallBox,
  ensureCCW,
  offsetRing,
  ringCentroid,
  ringTerrainRange,
  type EastBuckets,
} from "./eastShared";
import {
  buildCoreVolume,
  buildMultiPartCoreBuilding,
  buildSlopedStaircase,
  type CorePartStyle,
  type NeighborVolume,
} from "./ringRoadCoreShared";
import { DetailFrame } from "./ringRoadDetails";

/**
 * Zone 3 (Central Science & QNC) + Zone 4 (South Arts, Environment, Dana Porter & SCH)
 * + Zone 5 (East Core Engineering Quadrangle & CPH Pedestrian Overpass).
 *
 * All heights, materials, window systems, skylit conservatories, colonnades, stairs,
 * and bridges verified against 2014–2026 Google Street View & 2026 Google Maps Satellite.
 */

export const SE_BUILDING_IDS = new Set<string>([
  // Zone 3: Central Science & Quantum-Nano
  "w182091547",  // Mike & Ophelia Lazaridis Quantum Nano Centre (QNC)
  "w1027437247", // QNC–B2 elevated skybridge
  "w43250628",   // Biology 2 (B2)
  "w370204260",  // Science Teaching Complex (STC)
  "w43250632",   // Biology 1 (B1 + Glass Greenhouse/Conservatory)
  "w43250634",   // Chemistry 2 (C2)
  "w43250629",   // Earth Sciences & Chemistry (ESC)
  "w188703119",  // Centre for Environmental and Information Technology (EIT)
  "w1028424096", // EIT–E3 elevated skybridge
  "w43250631",   // Physics (PHY)

  // Zone 4: South Arts, Environment, Library & Administration
  "w43250620",   // Ira G. Needles Hall (NH + NH Expansion)
  "w43250626",   // Dana Porter Library (DP)
  "w43250621",   // Modern Languages (ML)
  "w996674217",  // ML southwest utility/theatre pavilion
  "w167411346",  // Environment 3 (EV3)
  "w48359806",   // Environment 2 (EV2)
  "w48359807",   // Environment 1 (EV1)
  "w43250606",   // Psychology, Anthropology & Sociology (PAS)
  "w43250619",   // Arts Lecture Hall (AL)
  "w43250624",   // J. G. Hagey Hall of the Humanities (HH + SAF Hub)
  "w130348900",  // Tatham Centre for Co-operative Education and Career Action (TC)
  "w145890265",  // Graduate House (GH)
  "w43250637",   // South Campus Hall (SCH)
  "w1488890714", // Suppressed: Ring Rd South visitor/GRT shelter (modeled in streetscape.ts)

  // Zone 5: East Core Engineering Quadrangle
  "w43250605",   // Engineering 3 (E3 — skips part[0] E5–E3 Overpass already built in engineering.ts)
  "w43250604",   // Engineering 2 (E2)
  "w182920244",  // PHY/E2/RCH connecting vestibule
  "w43250607",   // J. R. Coutts Engineering Lecture Hall (RCH)
  "w147379102",  // Douglas Wright Engineering Building (DWE)
  "w1028284848", // E2–DWE elevated 3F skybridge
  "w43250635",   // Carl A. Pollock Hall (CPH)
  "w1028284842", // CPH east annex along Ring Rd
]);

export const SE_SUPPRESSED_IDS = new Set<string>([
  "w1488890714", // Ring Rd South visitor/GRT shelter (pano okDXDsifL6xgReA4TSDApA 2025-05 -> streetscape.ts)
]);

export const SE_SKIP_ENTRANCE_IDS = new Set<string>([
  "w1027437247",
  "w1028424096",
  "w1028284848",
  "w1488890714",
  "w167411346", // EV3 overlaps EV2 footprint; handled directly with custom lime-green entrance
]);

/**
 * Street-View & satellite-verified Peter Russell Rock Garden specimen boulders
 * between MC, QNC, C2, and ESC (E=-40..-10, N=112..145).
 */
export const PETER_RUSSELL_BOULDERS: [number, number, number, number][] = [
  [-34, 128, 1.35, 0x8d8882],
  [-28, 134, 1.10, 0x7b7269],
  [-16, 129, 1.20, 0x6f6c68],
  [-25, 123, 1.40, 0x897e74],
  [-32, 118, 1.05, 0x96918a],
  [-19, 119, 1.15, 0x7d7870],
];

/**
 * Build Dana Porter Library (w43250626) — iconic 10-storey (39 m) white precast concrete
 * brutalist "Sugar Cube" tower with arched ground colonnade, cantilevered 2F–3F podium,
 * recessed glazed 4F neck, vertical concrete brise-soleil fins, and terraced south concrete plaza.
 * Verified from 2014-09 Street View (panos rCHtYUtRdK4txq1RsXoSTg & OTMxWXq2quVVy28LMB0_rmg).
 */
function buildDanaPorterLibrary(
  b: Building,
  allNeighborVols: NeighborVolume[],
  buckets: EastBuckets,
  terrain: Terrain,
): void {
  const { maxY, minY } = ringTerrainRange(b.footprint, terrain);
  const datum = maxY + 0.04;
  const parts = b.parts ?? [];
  const extVols = allNeighborVols.filter((nv) => nv.ring !== b.footprint);

  const whiteConcrete = 0xdcd6cc;
  const darkGlass = 0x3f586b;
  const roofGrey = 0x6c7278;

  // Build all 4 stacked parts on the unified flat podium datum:
  //   part[2] = ground floor (minH=0, H=4.8) recessed glass lobby
  //   part[1] = wide overhanging 2F–3F podium (minH=3.8, H=12.4)
  //   part[3] = recessed glazed 4F neck (minH=11.4, H=16.2)
  //   part[0] = iconic 10-storey vertical-fin tower (minH=15.2, H=39.0)
  for (let idx = 0; idx < parts.length; idx++) {
    const p = parts[idx];
    const minH = p.minHeight ?? 0;
    const h = p.height ?? 12.4;
    let style: CorePartStyle;
    if (idx === 0) {
      // Iconic 10-storey vertical concrete fin "Sugar Cube" tower
      style = {
        wallBucket: "panel",
        wallColor: whiteConcrete,
        trimColor: 0xc9c2b6,
        accentColor: 0xc9c2b6,
        glassColor: darkGlass,
        roofColor: roofGrey,
        facade: "brutalist_fins",
        floorH: 3.4,
        penthouse: true,
      };
    } else if (idx === 1) {
      // Wide overhanging 2F–3F concrete podium with deep recessed ribbon glass & white slab fascia
      style = {
        wallBucket: "panel",
        wallColor: whiteConcrete,
        trimColor: 0xe4dfd6,
        accentColor: 0xd0c9be,
        glassColor: darkGlass,
        roofColor: 0x858a8e,
        facade: "brutalist_slab",
        floorH: 4.2,
      };
    } else if (idx === 3) {
      // Recessed glazed 4th-floor neck between podium and tower
      style = {
        wallBucket: "panel",
        wallColor: 0x5c646c,
        trimColor: whiteConcrete,
        accentColor: 0x485058,
        glassColor: 0x56778c,
        roofColor: roofGrey,
        facade: "curtain_modern",
        floorH: 4.8,
      };
    } else {
      // Recessed ground-floor glazed lobby core
      style = {
        wallBucket: "panel",
        wallColor: 0x585f66,
        trimColor: whiteConcrete,
        accentColor: 0x454b52,
        glassColor: 0x55758a,
        roofColor: roofGrey,
        facade: "curtain_modern",
        floorH: 4.8,
      };
    }

    buildCoreVolume(p.footprint, p.holes ?? [], style, buckets, terrain, {
      height: h,
      minHeight: minH,
      datumBaseY: datum,
      minFoundY: minY,
      neighborVols: extVols,
    });
  }

  // Iconic ground-level white concrete arched colonnade perimeter supporting the cantilevered podium (part[1])
  const podium = parts[1];
  if (podium) {
    const ccw = ensureCCW(offsetRing(podium.footprint, -1.1));
    const colCol = new THREE.Color(whiteConcrete);
    for (let i = 0; i < ccw.length; i++) {
      const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
      const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 6) continue;
      const nCols = Math.max(3, Math.round(len / 5.4));
      const yaw = Math.atan2(dy, dx);
      for (let k = 0; k <= nCols; k++) {
        const t = k / nCols;
        const pe = a[0] + dx * t, pn = a[1] + dy * t;
        const py = terrain.heightAt(pe, pn) - 0.6;
        const topY = datum + 3.85;
        buckets.panel.box(pe, (py + topY) * 0.5, -pn, 0.72, topY - py, 0.72, yaw, colCol, 2, 4);
        // Sculpted flared arch haunch capital at podium soffit
        buckets.panel.box(pe, topY - 0.35, -pn, 2.2, 0.72, 0.82, yaw, colCol, 2, 1);
      }
    }
  }

  // Paved concrete south library plaza between DP, Modern Languages, and Arts Lecture Hall (satellite 05_south_arts)
  const plazaRing: Vec2[] = [
    [22, -124],
    [82, -104],
    [86, -138],
    [40, -158],
    [18, -142],
  ];
  addDrapedCap(buckets.panel, plazaRing, terrain, 0.05, new THREE.Color(0xcbc4b8), 12);
}

/**
 * Build Biology 1's iconic multi-ridge white-framed peaked glass Greenhouse / Conservatory
 * on part[2] & part[3] (pano CJDbXqgSooVStQ9-Spy-8A 2014-09).
 */
function buildBioGreenhousePart(
  ring: Vec2[],
  height: number,
  buckets: EastBuckets,
  terrain: Terrain,
  datum: number,
  minY: number,
): void {
  const ccw = ensureCCW(ring);
  const baseY = datum;
  const eaveY = baseY + Math.min(height, 4.4);
  const frameCol = new THREE.Color(0xe6eaee);
  const glassCol = new THREE.Color(0x88b2c4);
  const lowWallCol = new THREE.Color(0xb8afa2);

  // Low knee wall + bright glazed conservatory walls (minWinEdge=1.2 so every short perimeter pane is glass!)
  buildCoreVolume(ccw, [], {
    wallBucket: "panel",
    wallColor: 0xe6eaee,
    trimColor: 0xdce2e8,
    accentColor: 0xdce2e8,
    glassColor: 0x7daec4,
    roofColor: 0xa4c8d8,
    facade: "curtain_modern",
    floorH: eaveY - baseY,
    minWinEdge: 1.2,
    pitchedRoof: true,
    hipRise: 2.2,
  }, buckets, terrain, { height: eaveY - baseY, datumBaseY: baseY, minFoundY: minY });

  // Extra white knee-wall plinth around base
  const [ce, cn] = ringCentroid(ccw);
  void ce; void cn; void frameCol; void glassCol; void lowWallCol;
}

export function buildRingRoadCoreSE(
  buildings: Building[],
  allNeighborVols: NeighborVolume[],
  buckets: EastBuckets,
  terrain: Terrain,
): void {
  const byId = new Map<string, Building>();
  for (const b of buildings) byId.set(b.id, b);
  const extFor = (b: Building) => allNeighborVols.filter((nv) => nv.ring !== b.footprint);

  // =========================================================================
  // ZONE 3: CENTRAL SCIENCE & QUANTUM-NANO
  // =========================================================================

  // 16. Quantum Nano Centre (w182091547) — iconic 5–7F shimmering silver diagrid glass + slate base + backlit amber west strip
  // Verified from 2014-09 Street View (panos C6IN0yS1dlyIPMXyj5yshg & sIn8qxQeSgrh4dhrhJYadw)
  const qnc = byId.get("w182091547");
  if (qnc) {
    buildMultiPartCoreBuilding(qnc, {
      wallBucket: "panel",
      wallColor: 0xcbd4dc,
      trimColor: 0xe2e8ee,
      accentColor: 0x525a62,
      glassColor: 0x62859c,
      roofColor: 0x6c757d,
      facade: "diagrid_glass",
      floorH: 3.9,
    }, buckets, terrain, allNeighborVols, {
      unifiedDatum: true,
      partOverride: (p, idx) => {
        // Dark slate-stone lower 2F east/south podium (part[6]) & west 1F gallery with iconic glowing amber window (part[4])
        if (idx === 4) {
          return {
            wallBucket: "panel",
            wallColor: 0x4f555c,
            trimColor: 0x6d747c,
            facade: "classic_brick_ribbon",
            amberBandDir: [-0.85, -0.52],
          };
        }
        if (idx === 6) {
          return {
            wallBucket: "panel",
            wallColor: 0x565c64,
            trimColor: 0xcbd2d8,
            facade: "curtain_modern",
          };
        }
        if ((p.height ?? 0) >= 24) return { penthouse: true };
        return null;
      },
    });
  }

  // QNC–B2 elevated glazed skybridge (w1027437247)
  const qncB2 = byId.get("w1027437247");
  if (qncB2) {
    buildCoreVolume(qncB2.footprint, [], {
      wallBucket: "panel",
      wallColor: 0xcbd4dc,
      trimColor: 0x4e5860,
      glassColor: 0x6488a0,
      roofColor: 0x6d767e,
      facade: "curtain_modern",
      floorH: 4.0,
    }, buckets, terrain, { height: 8.6, minHeight: 4.0, neighborVols: extFor(qncB2) });
  }

  // 17. Biology 2 (w43250628) — 3F warm brown brick + pale concrete sills
  const b2 = byId.get("w43250628");
  if (b2) {
    buildMultiPartCoreBuilding(b2, {
      wallBucket: "brick",
      wallColor: 0x9b6651,
      trimColor: 0xd0c9bd,
      accentColor: 0xc8c0b4,
      glassColor: 0x526d80,
      roofColor: 0x5f646a,
      facade: "classic_brick_ribbon",
      floorH: 4.0,
      penthouse: true,
    }, buckets, terrain, allNeighborVols);
  }

  // 18. Science Teaching Complex (w370204260) — 5F modern architectural glass + silver/bronze metal cladding + STC–NH skybridge (part[8])
  const stc = byId.get("w370204260");
  if (stc) {
    buildMultiPartCoreBuilding(stc, {
      wallBucket: "panel",
      wallColor: 0xc8cfd4,
      trimColor: 0x585f66,
      accentColor: 0x9e7152,
      glassColor: 0x60849a,
      roofColor: 0xc2c8cc,
      facade: "curtain_modern",
      floorH: 3.9,
      penthouse: true,
    }, buckets, terrain, allNeighborVols, {
      unifiedDatum: true,
      partOverride: (p, idx) => {
        if (idx === 8) return { wallColor: 0xbfc8ce, facade: "curtain_modern", penthouse: false };
        if ((p.height ?? 0) < 10) return { wallBucket: "brick", wallColor: 0x9a6b52, facade: "modern_brick_glass", penthouse: false };
        return null;
      },
    });
  }

  // 19. Biology 1 (w43250632) — 3F russet brick + iconic glass Greenhouse/Conservatory on part[2] & part[3]
  const b1 = byId.get("w43250632");
  if (b1) {
    const b1Range = ringTerrainRange(b1.footprint, terrain);
    const b1Datum = b1Range.maxY + 0.04;
    buildMultiPartCoreBuilding(b1, {
      wallBucket: "brick",
      wallColor: 0x98634f,
      trimColor: 0xd0c9bd,
      accentColor: 0xc8c0b4,
      glassColor: 0x526d80,
      roofColor: 0x61666c,
      facade: "classic_brick_ribbon",
      floorH: 4.0,
    }, buckets, terrain, allNeighborVols, {
      skipParts: new Set([2, 3]),
    });
    for (const ghIdx of [2, 3]) {
      const p = b1.parts?.[ghIdx];
      if (p) buildBioGreenhousePart(p.footprint, p.height ?? 4.8, buckets, terrain, b1Datum, b1Range.minY);
    }
  }

  // 20. Chemistry 2 (w43250634) — 3F warm brown brick + buff precast end panels + 4F penthouse
  const c2 = byId.get("w43250634");
  if (c2) {
    buildMultiPartCoreBuilding(c2, {
      wallBucket: "brick",
      wallColor: 0x96644f,
      trimColor: 0xd2cabd,
      accentColor: 0xc6beb0,
      glassColor: 0x4f687a,
      roofColor: 0x62676d,
      facade: "classic_brick_ribbon",
      floorH: 4.0,
    }, buckets, terrain, allNeighborVols, {
      partOverride: (_p, idx) =>
        idx === 3 ? { wallBucket: "panel", wallColor: 0xc9c2b6, facade: "industrial" } : null,
    });
  }

  // 21. Earth Sciences & Chemistry (w43250629) — 3F warm brown brick + pale concrete band + elevated skybridges
  const esc = byId.get("w43250629");
  if (esc) {
    buildMultiPartCoreBuilding(esc, {
      wallBucket: "brick",
      wallColor: 0x9b6652,
      trimColor: 0xd2cbbd,
      accentColor: 0xc8c0b4,
      glassColor: 0x526d80,
      roofColor: 0x61666c,
      facade: "classic_brick_ribbon",
      floorH: 4.0,
      penthouse: true,
    }, buckets, terrain, allNeighborVols, {
      partOverride: (p) => ((p.minHeight ?? 0) > 0.5 ? { facade: "curtain_modern", wallBucket: "panel", wallColor: 0xc8c0b4 } : null),
    });
  }

  // 22. EIT (w188703119) + EIT–E3 bridge (w1028424096)
  const eit = byId.get("w188703119");
  if (eit) {
    buildMultiPartCoreBuilding(eit, {
      wallBucket: "brick",
      wallColor: 0xb58868,
      trimColor: 0xdfd9cd,
      accentColor: 0xd4cdc0,
      glassColor: 0x5a7f84,
      roofColor: 0x686e74,
      facade: "modern_brick_glass",
      floorH: 3.9,
    }, buckets, terrain, allNeighborVols, {
      partOverride: (_p, idx) => {
        if (idx === 4 || idx === 3) {
          return {
            wallBucket: "panel",
            wallColor: 0xe2dcd0,
            trimColor: 0xcac3b6,
            facade: "punched_brick",
            penthouse: idx === 4,
          };
        }
        if (idx === 6) return { wallBucket: "panel", wallColor: 0xcad0d4, facade: "curtain_modern" };
        return null;
      },
    });
  }
  const eitE3 = byId.get("w1028424096");
  if (eitE3) {
    buildCoreVolume(eitE3.footprint, [], {
      wallBucket: "panel",
      wallColor: 0xd2ccc0,
      trimColor: 0x525a62,
      glassColor: 0x5c7f88,
      roofColor: 0x6a7076,
      facade: "curtain_modern",
      floorH: 4.0,
    }, buckets, terrain, { height: 8.6, minHeight: 4.0, neighborVols: extFor(eitE3) });
  }

  // 23. Physics (w43250631)
  const phy = byId.get("w43250631");
  if (phy) {
    buildMultiPartCoreBuilding(phy, {
      wallBucket: "brick",
      wallColor: 0x99614d,
      trimColor: 0xd4cdc0,
      accentColor: 0xd0c8ba,
      glassColor: 0x516b7e,
      roofColor: 0x5f646a,
      facade: "classic_brick_ribbon",
      floorH: 4.0,
      penthouse: true,
    }, buckets, terrain, allNeighborVols, {
      partOverride: (p) => ((p.minHeight ?? 0) > 0.5 ? { facade: "curtain_modern", wallBucket: "panel", wallColor: 0xd0c8ba } : null),
    });
  }

  // Peter Russell Rock Garden
  const rockGardenRing: Vec2[] = [
    [-40, 134],
    [-22, 145],
    [-11, 128],
    [-28, 114],
  ];
  addDrapedCap(buckets.panel, rockGardenRing, terrain, 0.045, new THREE.Color(0xc4bdb0), 8);
  for (const [be, bn, rad, colHex] of PETER_RUSSELL_BOULDERS) {
    const by = terrain.heightAt(be, bn);
    const rock = new THREE.DodecahedronGeometry(rad).rotateZ(rad).scale(1, 0.78, 0.84);
    new DetailFrame(buckets.trim, be, bn, by + rad * 0.2, be).geometry(rock, new THREE.Color(colHex));
  }

  // =========================================================================
  // ZONE 4: SOUTH ARTS, ENVIRONMENT, LIBRARY & ADMINISTRATION
  // =========================================================================

  // 24. Ira G. Needles Hall (w43250620)
  const nh = byId.get("w43250620");
  if (nh) {
    buildMultiPartCoreBuilding(nh, {
      wallBucket: "brick",
      wallColor: 0x7b5645,
      trimColor: 0xcbc4b7,
      accentColor: 0x5b4d45,
      glassColor: 0x506a7c,
      roofColor: 0x5b6066,
      facade: "modern_brick_glass",
      floorH: 3.9,
    }, buckets, terrain, allNeighborVols, {
      partOverride: (_p, idx) => {
        if (idx === 0 || idx === 4) {
          return {
            wallBucket: "brick",
            wallColor: 0x865d4a,
            trimColor: 0xd6dce0,
            accentColor: 0xcad0d6,
            glassColor: 0x5d8299,
            facade: idx === 4 ? "curtain_modern" : "modern_brick_glass",
          };
        }
        return null;
      },
    });
    // Project Needles Hall Expansion west entrance steps strictly outside part[4]'s west Ring Rd facade
    const nhExp = nh.parts?.[4];
    if (nhExp) {
      const ccw = ensureCCW(nhExp.footprint);
      for (let i = 0; i < ccw.length; i++) {
        const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
        const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
        const len = Math.hypot(dx, dy);
        if (len < 8) continue;
        const nx = dy / len, ny = -dx / len;
        if (nx < -0.65) {
          const me = (a[0] + ptB[0]) * 0.5, mn = (a[1] + ptB[1]) * 0.5;
          const nhTop: Vec2 = [me + nx * 0.15, mn + ny * 0.15];
          const nhBot: Vec2 = [me + nx * 4.4, mn + ny * 4.4];
          const y0 = terrain.heightAt(nhBot[0], nhBot[1]);
          const y1 = Math.max(y0 + 1.1, terrain.heightAt(nhTop[0], nhTop[1]) + 0.15);
          buildSlopedStaircase(nhBot, nhTop, y0, y1, Math.min(5.2, len * 0.55), buckets, {
            stepColor: 0xcbc4b7,
            wallColor: 0xbeb7aa,
            railColor: 0x3b4046,
          });
          break;
        }
      }
    }
  }

  // 25. Dana Porter Library (w43250626)
  const dp = byId.get("w43250626");
  if (dp) buildDanaPorterLibrary(dp, allNeighborVols, buckets, terrain);

  // 26. Modern Languages (w43250621) + SW pavilion (w996674217)
  const ml = byId.get("w43250621");
  if (ml) {
    buildMultiPartCoreBuilding(ml, {
      wallBucket: "panel",
      wallColor: 0xbeb5a8,
      trimColor: 0x6f5446,
      accentColor: 0x8a7d6e,
      glassColor: 0x4d6678,
      roofColor: 0x5d6268,
      facade: "brutalist_slab",
      floorH: 4.0,
    }, buckets, terrain, allNeighborVols);
  }
  const mlPav = byId.get("w996674217");
  if (mlPav) {
    buildCoreVolume(mlPav.footprint, [], {
      wallBucket: "brick",
      wallColor: 0x8c634f,
      trimColor: 0xc9c2b5,
      glassColor: 0x4e6778,
      roofColor: 0x5d6268,
      facade: "industrial",
      floorH: 4.4,
    }, buckets, terrain, { height: 4.5, neighborVols: extFor(mlPav) });
  }

  // 27. Environment 2 (w48359806)
  const ev2 = byId.get("w48359806");
  if (ev2) {
    buildMultiPartCoreBuilding(ev2, {
      wallBucket: "brick",
      wallColor: 0x8d634f,
      trimColor: 0xc9c1b4,
      accentColor: 0xbcb3a5,
      glassColor: 0x50697a,
      roofColor: 0x62676d,
      facade: "classic_brick_ribbon",
      floorH: 4.1,
    }, buckets, terrain, allNeighborVols);
  }

  // 28. Environment 3 (w167411346) — LEED Platinum charcoal metal + pale ribbed louvers + terracotta SW corner + flush lime-green west canopy
  const ev3 = byId.get("w167411346");
  if (ev3) {
    const ev3Info = buildMultiPartCoreBuilding(ev3, {
      wallBucket: "siding",
      wallColor: 0x4a5056,
      trimColor: 0x3b4046,
      accentColor: 0x9ca4a8,
      glassColor: 0x5c8094,
      roofColor: 0xd0d6da,
      facade: "ev3_leed",
      floorH: 4.0,
    }, buckets, terrain, allNeighborVols, {
      unifiedDatum: true,
      partOverride: (_p, idx) =>
        idx === 0 ? { wallBucket: "brick", wallColor: 0xc45a38, facade: "blank_brick" } : null,
    });
    // Project lime-green entrance canopy flush onto EV3 part[2]'s exact Ring Rd west wall edge
    const p2 = ev3.parts?.[2];
    if (p2) {
      const ccw = ensureCCW(p2.footprint);
      for (let i = 0; i < ccw.length; i++) {
        const a = ccw[i], ptB = ccw[(i + 1) % ccw.length];
        const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
        const len = Math.hypot(dx, dy);
        if (len < 12) continue;
        const nx = dy / len, ny = -dx / len;
        if (nx < -0.65) {
          const me = (a[0] + ptB[0]) * 0.5, mn = (a[1] + ptB[1]) * 0.5;
          const gy = terrain.heightAt(me + nx * 1.0, mn + ny * 1.0);
          addWallBox(buckets.trim, me + nx * 1.15, mn + ny * 1.15, nx, ny, gy + 3.45, gy + 3.88, len * 0.72, 2.3, new THREE.Color(0x7cb82f));
          break;
        }
      }
    }
    void ev3Info;
  }

  // 29. Environment 1 (w48359807)
  const ev1 = byId.get("w48359807");
  if (ev1) {
    const ev1Info = buildMultiPartCoreBuilding(ev1, {
      wallBucket: "brick",
      wallColor: 0x8e6450,
      trimColor: 0xcac2b5,
      accentColor: 0xc2b9ac,
      glassColor: 0x526b7c,
      roofColor: 0x62676d,
      facade: "brutalist_slab",
      floorH: 3.4,
    }, buckets, terrain, allNeighborVols, { heightOverride: 10.2 });
    const [ce, cn] = ringCentroid(ev1.footprint);
    buckets.glass.box(ce + 6, ev1Info.baseY + 10.8, -(cn + 3), 12.0, 1.4, 11.0, 0.42, new THREE.Color(0x7ba4b8), 3, 2);
    buckets.trim.box(ce + 6, ev1Info.baseY + 11.55, -(cn + 3), 12.3, 0.22, 11.3, 0.42, new THREE.Color(0xd2d8dc), 3, 1);
  }

  // 30. Psychology, Anthropology & Sociology (w43250606) — outer collar sampling prevents hillside berm from clipping ground windows
  const pas = byId.get("w43250606");
  if (pas) {
    buildMultiPartCoreBuilding(pas, {
      wallBucket: "panel",
      wallColor: 0xc5bcb0,
      trimColor: 0xd2cabd,
      accentColor: 0xb6ada0,
      glassColor: 0x4b6476,
      roofColor: 0x64696f,
      facade: "brutalist_slab",
      floorH: 3.9,
      penthouse: true,
    }, buckets, terrain, allNeighborVols, { outerCollarM: 3.5 });
  }

  // 31. Arts Lecture Hall (w43250619)
  const al = byId.get("w43250619");
  if (al) {
    buildCoreVolume(al.footprint, al.holes ?? [], {
      wallBucket: "panel",
      wallColor: 0xdfd8ca,
      trimColor: 0xcfc7b8,
      accentColor: 0x464b52,
      glassColor: 0x465e70,
      roofColor: 0x676c72,
      facade: "brutalist_fins",
      floorH: 4.4,
    }, buckets, terrain, { height: 9.0, neighborVols: extFor(al) });
  }

  // 32. J. G. Hagey Hall of the Humanities (w43250624)
  const hh = byId.get("w43250624");
  if (hh) {
    buildMultiPartCoreBuilding(hh, {
      wallBucket: "brick",
      wallColor: 0xa67855,
      trimColor: 0xd0c8ba,
      accentColor: 0x946a4a,
      glassColor: 0x526d80,
      roofColor: 0x62676d,
      facade: "classic_brick_ribbon",
      floorH: 4.0,
    }, buckets, terrain, allNeighborVols, {
      partOverride: (_p, idx) => {
        if (idx === 4) return { facade: "blank_brick", wallColor: 0x9d704e };
        if (idx === 0) return { wallBucket: "panel", wallColor: 0xc6cdd2, facade: "curtain_modern", roofColor: 0x6c8868 };
        return null;
      },
    });
  }

  // 33. Tatham Centre (w130348900)
  const tc = byId.get("w130348900");
  if (tc) {
    buildCoreVolume(tc.footprint, tc.holes ?? [], {
      wallBucket: "brick",
      wallColor: 0xa6614c,
      trimColor: 0xd6dce0,
      accentColor: 0xd4cdc0,
      glassColor: 0x597b92,
      roofColor: 0x60666c,
      facade: "modern_brick_glass",
      floorH: 4.0,
    }, buckets, terrain, { height: 12.2, neighborVols: extFor(tc) });
  }

  // 34. Graduate House (w145890265) — grounded west timber/white porch with columns overlooking Grad House Green
  const gh = byId.get("w145890265");
  if (gh) {
    const ghRange = ringTerrainRange(gh.footprint, terrain);
    buildCoreVolume(gh.footprint, gh.holes ?? [], {
      wallBucket: "panel",
      wallColor: 0xe2dcd0,
      trimColor: 0x5a4c42,
      glassColor: 0x4f687a,
      roofColor: 0x3f4348,
      facade: "punched_brick",
      floorH: 3.3,
      pitchedRoof: true,
      hipRise: 2.6,
    }, buckets, terrain, { height: 6.6, neighborVols: extFor(gh) });
    // Project porch canopy + 4 grounded white wood columns onto exact west wall edge
    const ghCcw = ensureCCW(gh.footprint);
    const py = ghRange.maxY + 0.04;
    for (let i = 0; i < ghCcw.length; i++) {
      const a = ghCcw[i], ptB = ghCcw[(i + 1) % ghCcw.length];
      const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 7) continue;
      const nx = dy / len, ny = -dx / len;
      if (nx < -0.55) {
        const me = (a[0] + ptB[0]) * 0.5, mn = (a[1] + ptB[1]) * 0.5;
        const ux = dx / len, uy = dy / len;
        const pW = len * 0.72;
        addWallBox(buckets.trim, me + nx * 1.35, mn + ny * 1.35, nx, ny, py + 2.85, py + 3.08, pW, 2.7, new THREE.Color(0x4b4642));
        for (const t of [-0.46, -0.16, 0.16, 0.46]) {
          const pe = me + ux * (pW * t) + nx * 2.45;
          const pn = mn + uy * (pW * t) + ny * 2.45;
          const gy = terrain.heightAt(pe, pn) - 0.3;
          buckets.panel.box(pe, (gy + py + 2.86) * 0.5, -pn, 0.18, py + 2.86 - gy, 0.18, 0, new THREE.Color(0xe6e0d4), 1, 2);
        }
        break;
      }
    }
  }

  // 35. South Campus Hall (w43250637) — outer collar sampling prevents uphill berm from burying NW ground windows; SE stairs projected strictly outside wall
  const sch = byId.get("w43250637");
  if (sch) {
    const schInfo = buildCoreVolume(sch.footprint, sch.holes ?? [], {
      wallBucket: "brick",
      wallColor: 0x8e5f4b,
      trimColor: 0xe6e2d8,
      accentColor: 0xe6e2d8,
      glassColor: 0x506a7c,
      roofColor: 0x60656b,
      facade: "classic_brick_ribbon",
      floorH: 4.1,
      penthouse: true,
    }, buckets, terrain, { height: 8.6, outerCollarM: 3.5, neighborVols: extFor(sch) });

    // Project SE concrete entry staircase strictly outside the longest SE-facing wall edge
    const schCcw = ensureCCW(sch.footprint);
    let bestEdge = -1, bestScore = 0;
    for (let i = 0; i < schCcw.length; i++) {
      const a = schCcw[i], ptB = schCcw[(i + 1) % schCcw.length];
      const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
      const len = Math.hypot(dx, dy);
      const nx = dy / len, ny = -dx / len;
      const dotSE = nx * 0.65 + ny * -0.76;
      if (len > 8 && dotSE > 0.65 && len * dotSE > bestScore) {
        bestScore = len * dotSE;
        bestEdge = i;
      }
    }
    if (bestEdge >= 0) {
      const a = schCcw[bestEdge], ptB = schCcw[(bestEdge + 1) % schCcw.length];
      const dx = ptB[0] - a[0], dy = ptB[1] - a[1];
      const len = Math.hypot(dx, dy);
      const nx = dy / len, ny = -dx / len;
      const me = (a[0] + ptB[0]) * 0.5, mn = (a[1] + ptB[1]) * 0.5;
      const stTop: Vec2 = [me + nx * 0.25, mn + ny * 0.25];
      const stBot: Vec2 = [me + nx * 6.5, mn + ny * 6.5];
      const y0 = terrain.heightAt(stBot[0], stBot[1]);
      const y1 = Math.max(y0 + 1.4, schInfo.baseY);
      buildSlopedStaircase(stBot, stTop, y0, y1, Math.min(5.6, len * 0.45), buckets, {
        stepColor: 0xd4cec2,
        wallColor: 0x8e5f4b,
        railColor: 0x3b4046,
        cheekBucket: "brick",
      });
    }
  }

  // =========================================================================
  // ZONE 5: EAST CORE ENGINEERING QUADRANGLE
  // =========================================================================

  // 36. Engineering 3 (w43250605) — SKIP part[0] (E5–E3 Overpass already built by engineering.ts!)
  const e3 = byId.get("w43250605");
  if (e3) {
    buildMultiPartCoreBuilding(e3, {
      wallBucket: "brick",
      wallColor: 0xa47d5a,
      trimColor: 0xd0c8b9,
      accentColor: 0x52575d,
      glassColor: 0x547388,
      roofColor: 0x62676d,
      facade: "classic_brick_ribbon",
      floorH: 4.0,
    }, buckets, terrain, allNeighborVols, {
      skipParts: new Set([0]),
      partOverride: (p, idx) => {
        if (idx === 2 || idx === 3) {
          return { wallBucket: "panel", wallColor: 0x88949e, facade: "curtain_modern", glassColor: 0x628aa3 };
        }
        if (idx === 1) return { facade: "industrial", height: 5.6 };
        if ((p.minHeight ?? 0) > 0.5) return { facade: "curtain_modern", wallBucket: "panel", wallColor: 0xcbc4b7 };
        return null;
      },
    });
  }

  // 37. Engineering 2 (w43250604) + vestibule (w182920244)
  const e2 = byId.get("w43250604");
  if (e2) {
    buildMultiPartCoreBuilding(e2, {
      wallBucket: "brick",
      wallColor: 0x996550,
      trimColor: 0xd0d4d8,
      accentColor: 0x4d545c,
      glassColor: 0x536f82,
      roofColor: 0x60656b,
      facade: "punched_brick",
      floorH: 4.0,
      penthouse: true,
    }, buckets, terrain, allNeighborVols, {
      partOverride: (p) => ((p.minHeight ?? 0) > 0.5 ? { facade: "curtain_modern", wallBucket: "panel", wallColor: 0xcbc4b7 } : null),
    });
  }
  const e2Vest = byId.get("w182920244");
  if (e2Vest) {
    buildCoreVolume(e2Vest.footprint, [], {
      wallBucket: "brick",
      wallColor: 0x996550,
      trimColor: 0xd0d4d8,
      glassColor: 0x536f82,
      roofColor: 0x60656b,
      facade: "curtain_modern",
      floorH: 4.4,
    }, buckets, terrain, { height: 4.6, neighborVols: extFor(e2Vest) });
  }

  // 38. J. R. Coutts Engineering Lecture Hall (w43250607)
  const rch = byId.get("w43250607");
  if (rch) {
    const rchInfo = buildMultiPartCoreBuilding(rch, {
      wallBucket: "brick",
      wallColor: 0x9b644e,
      trimColor: 0xd2cbc0,
      accentColor: 0x484d54,
      glassColor: 0x526d80,
      roofColor: 0x61666c,
      facade: "punched_brick",
      floorH: 4.4,
    }, buckets, terrain, allNeighborVols, {
      partOverride: (_p, idx) =>
        idx === 1 ? { facade: "blank_brick", wallColor: 0x955f4a } : null,
    });
    const [ce, cn] = ringCentroid(rch.footprint);
    const drumY0 = rchInfo.baseY + 5.0;
    buckets.panel.prism(ce + 4, cn + 2, drumY0, drumY0 + 3.2, 5.2, 5.2, 16, new THREE.Color(0xd5cfc4), true);
    buckets.glass.prism(ce + 4, cn + 2, drumY0 + 1.0, drumY0 + 2.5, 5.28, 5.28, 16, new THREE.Color(0x5e7d92), false);
    const gyS = terrain.heightAt(179.0, -45.5);
    addWallBox(buckets.trim, 179.0, -45.5, 0.25, -0.97, gyS + 3.2, gyS + 3.55, 6.2, 2.8, new THREE.Color(0x454a50));
  }

  // 39. Douglas Wright Engineering (w147379102) + E2–DWE skybridge (w1028284848)
  const dwe = byId.get("w147379102");
  if (dwe) {
    buildMultiPartCoreBuilding(dwe, {
      wallBucket: "brick",
      wallColor: 0xb18e62,
      trimColor: 0xd0c9bc,
      accentColor: 0xc2bbb0,
      glassColor: 0x547082,
      roofColor: 0x62676d,
      facade: "punched_brick",
      floorH: 4.0,
      blankDir: [0.85, -0.52],
    }, buckets, terrain, allNeighborVols);
  }
  const e2Dwe = byId.get("w1028284848");
  if (e2Dwe) {
    buildCoreVolume(e2Dwe.footprint, [], {
      wallBucket: "panel",
      wallColor: 0xcac3b6,
      trimColor: 0x525860,
      glassColor: 0x5a788c,
      roofColor: 0x686e74,
      facade: "curtain_modern",
      floorH: 4.0,
    }, buckets, terrain, { height: 12.4, minHeight: 4.0, neighborVols: extFor(e2Dwe) });
  }

  // 40. Carl A. Pollock Hall (w43250635) + east Ring Rd annex (w1028284842)
  const cph = byId.get("w43250635");
  if (cph) {
    buildMultiPartCoreBuilding(cph, {
      wallBucket: "brick",
      wallColor: 0xad8a60,
      trimColor: 0xd4cdc0,
      accentColor: 0xd0c8ba,
      glassColor: 0x536f82,
      roofColor: 0x62676d,
      facade: "classic_brick_ribbon",
      floorH: 4.0,
      penthouse: true,
    }, buckets, terrain, allNeighborVols, {
      unifiedDatum: true,
      partOverride: (p) => ((p.minHeight ?? 0) > 0.5 ? { facade: "curtain_modern", wallBucket: "panel", wallColor: 0xd0c8ba, penthouse: false } : null),
    });
  }
  const cphEast = byId.get("w1028284842");
  if (cphEast) {
    buildCoreVolume(cphEast.footprint, [], {
      wallBucket: "brick",
      wallColor: 0xad8a60,
      trimColor: 0xd4cdc0,
      accentColor: 0xd0c8ba,
      glassColor: 0x536f82,
      roofColor: 0x62676d,
      facade: "classic_brick_ribbon",
      floorH: 4.2,
    }, buckets, terrain, { height: 8.6, neighborVols: extFor(cphEast) });
  }

  // Note: University Ave W Pedestrian Overpass (w1028284843) is already modeled in a09Residence.ts
  // (skipped here to prevent duplicate overpass rendering or piers on University Ave W).

  void addPitchedRoof;
}
