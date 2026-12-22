import * as THREE from "three";
import type { Building, ParkingLot, Vec2, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import { buildA01Frontage, onA01Approach } from "./a01Frontages";
import {
  buildDistrictEntrances,
  buildDistrictGrass,
  buildEastParkingLots,
  buildGasStationCanopy,
  buildRoadLampposts,
  buildStyledBuilding,
  buildSurveyedTrees,
  finalizeEastBuckets,
  makeEastBuckets,
  orientedRectRing,
  type SurveyedTree,
} from "./eastShared";

const LC_BLDG_IDS = new Set<string>([
  "w133938877", "w133938879", "w133938882", "w133938883", "w133938885", "w133938886",
  "w140247907", "w157491219", "w170098021", "w181220347", "w204014204",
  "w204014208", "w204014210", "w204016365", "w219954650", "w219954651", "w219954652",
  "w219955604", "w219955605", "w219955608", "w219955609", "w219955610", "w219955615",
  "w219955616", "w219955617", "w219955619", "w219955621", "w219956313", "w219956314",
  "w219956324", "w219956325", "w219956332", "w219956333", "w219960298", "w219960299",
  "w219960300", "w219960301", "w219960302", "w219960303", "w219960304", "w219960308",
  "w219960309", "w219960310", "w219960311", "w219960312", "w219960314", "w219960315",
  "w219960316", "w219960317", "w219960318", "w219960319", "w219960320", "w219960321",
  "w219960322", "w219960324", "w219960325", "w219960333", "w219960334", "w219960335",
  "w219962453", "w219962455", "w219962461", "w219962470", "w219962471", "w219962473",
  "w219962474", "w219962484", "w219962485", "w219962486", "w219962487", "w219962488",
  "w219962489", "w219962490", "w219962491", "w219962492", "w219962493", "w219962495",
  "w219962502", "w219963672", "w219963674", "w219963676", "w219963678", "w219963679",
  "w219963682", "w219963684", "w219963685", "w309843501", "w438272086", "w438272609",
  "w451913512", "w553423730", "w553423732", "w563363874", "w627465175", "w693974822",
  "w729397106", "w729397108", "w741764663", "w741764664", "w741764665", "w741767824",
  "w741767825", "w741767827", "w741767828", "w741767829", "w760090111", "w760090112",
  "w760090113", "w760090114", "w760090115", "w760622228", "w760622229", "w760622230",
  "w760622231", "w767464772", "w767464774", "w1086329663", "w1173519103", "w1200702599",
  "w1200703036", "w1383473330", "w1574008805",
]);

const LC_PARKING_IDS = new Set<string>([
  "w175813240", "w219954676", "w219963702", "w309843460", "w421343148", "w451913525",
  "w466402629", "w515630601", "w556537851", "w556537852", "w556541571", "w556551479",
  "w627465176", "w627465182", "w760671021", "w1255802513", "w1383473302", "w1383473303",
  "w1383473305", "w1383473359", "w1583730156", "w1583730157",
]);

const LC_MIN_E = 240, LC_MAX_E = 935, LC_MIN_N = 195, LC_MAX_N = 875;

/**
 * Unmapped-in-OSM 6-storey student residence NE of Batavia Place cul-de-sac,
 * confirmed on Google Maps satellite (`07_lesterColumbia_sat_overlay.png`) and
 * May 2025 Street View (`Bsj-BtAtUwL00c4sEaqiRA`).
 */
const BATAVIA_UNMAPPED_RESIDENCE = {
  e: 646.0,
  n: 744.0,
  lenU: 52.0,
  widV: 22.0,
  yaw: 0.45, // ~26° CCW from East matching Columbia St W / Batavia Pl alignment
  floors: 6,
  height: 21.5,
  note: "Google Maps satellite 2026 + pano Bsj-BtAtUwL00c4sEaqiRA 2025-05",
};

/** Street-View-surveyed trees across Lester, Sunview, Hickory, Hemlock, Albert, and Columbia. */
const LC_TREES: SurveyedTree[] = [
  // RIM 21 Columbia St front lawn (pano TtfC4K2fbca0YUvBaPBz3A 2018-10)
  { e: 300.0, n: 818.0, kind: "columnar", h: 9.5, note: "TtfC4K2fbca0YUvBaPBz3A 2018-10" },
  { e: 318.0, n: 822.0, kind: "young", h: 6.5, note: "TtfC4K2fbca0YUvBaPBz3A 2018-10" },
  { e: 344.0, n: 825.0, kind: "young", h: 6.5, note: "TtfC4K2fbca0YUvBaPBz3A 2018-10" },
  // Sunview & VIP Housing streetscape (pano YFQWiugp99QrNYb0bhPKKA 2025-05)
  { e: 738.0, n: 292.0, kind: "broad", h: 10.2, note: "YFQWiugp99QrNYb0bhPKKA 2025-05" },
  { e: 758.0, n: 282.0, kind: "broad", h: 9.4, note: "YFQWiugp99QrNYb0bhPKKA 2025-05" },
  { e: 792.0, n: 298.0, kind: "young", h: 6.0, note: "YFQWiugp99QrNYb0bhPKKA 2025-05" },
  // Lester St mid-rise trees (pano J0atn-dR4K0s4giZommiVw 2025-05)
  { e: 695.0, n: 412.0, kind: "young", h: 6.8, note: "J0atn-dR4K0s4giZommiVw 2025-05" },
  { e: 678.0, n: 446.0, kind: "broad", h: 8.8, note: "J0atn-dR4K0s4giZommiVw 2025-05" },
  // Sunview Tower spruces (pano DS4Pa7KEU5i23uhG5m5LoQ 2025-05)
  { e: 856.0, n: 286.0, kind: "spruce", h: 7.5, note: "DS4Pa7KEU5i23uhG5m5LoQ 2025-05" },
  { e: 862.0, n: 292.0, kind: "spruce", h: 7.2, note: "DS4Pa7KEU5i23uhG5m5LoQ 2025-05" },
  // Hemlock / Albert / Hickory residential street trees (panos f9WAV2uWG-1b-0nXrTnzAg & mUoYtiDFBOOlA_2cOhHACg 2025-05)
  { e: 836.0, n: 488.0, kind: "broad", h: 11.4, note: "mUoYtiDFBOOlA_2cOhHACg 2025-05" },
  { e: 842.0, n: 515.0, kind: "broad", h: 10.8, note: "mUoYtiDFBOOlA_2cOhHACg 2025-05" },
  { e: 848.0, n: 632.0, kind: "broad", h: 11.6, note: "f9WAV2uWG-1b-0nXrTnzAg 2025-05" },
  { e: 858.0, n: 668.0, kind: "broad", h: 12.0, note: "f9WAV2uWG-1b-0nXrTnzAg 2025-05" },
  { e: 785.0, n: 685.0, kind: "broad", h: 10.5, note: "f9WAV2uWG-1b-0nXrTnzAg 2025-05" },
  { e: 665.0, n: 795.0, kind: "broad", h: 10.2, note: "CAoSF0NJSE0wb2dLRUlDQWdJRHFpNUtGa1FF 2018-09" },
  { e: 590.0, n: 805.0, kind: "broad", h: 11.0, note: "CAoSF0NJSE0wb2dLRUlDQWdJRHFpNUtGa1FF 2018-09" },
];

export interface LesterColumbiaResult {
  group: THREE.Group;
  handledIds: Set<string>;
  handledParkingIds: Set<string>;
}

export function buildLesterColumbiaLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  maxAnisotropy = 8,
): LesterColumbiaResult {
  const group = new THREE.Group();
  group.name = "lester-columbia-landmarks";
  const handledIds = new Set<string>(LC_BLDG_IDS);
  const handledParkingIds = new Set<string>(LC_PARKING_IDS);
  const buckets = makeEastBuckets();
  const nearBuildings = world.buildings.filter((b) =>
    b.footprint.some(([e, n]) => e >= LC_MIN_E - 20 && e <= LC_MAX_E + 20 && n >= LC_MIN_N - 20 && n <= LC_MAX_N + 20),
  );
  const neighborRings = nearBuildings.map((b) => b.footprint);
  const districtBuildings: Building[] = [];

  const houseBrickCols = [0x9a5c46, 0x865644, 0xa87658, 0x7c4e3e];
  const houseSidingCols = [0xd4cfc2, 0xc4beb0, 0xb6bec4, 0xddd6c4];

  for (const b of world.buildings) {
    if (!handledIds.has(b.id)) continue;
    if (buildA01Frontage(b, buckets, terrain)) continue;
    districtBuildings.push(b);

    if (b.id === "w170098021") {
      // RIM 21 (Columbia Place) — 4-storey dark-gray & white composite panel office building
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "panel",
        wallColor: 0x5c6168,
        accentColor: 0xe2e4e6,
        trimColor: 0xd8dce0,
        glassColor: 0x3b4d5c,
        roofColor: 0x666a70,
        floors: 4,
        height: 15.6,
        windowStyle: "ribbon",
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w219955619") {
      // V.I.P Student Housing — 6-storey red brick + dark charcoal corrugated siding + cream accents
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "siding",
        wallColor: 0x4b4f54,
        accentColor: 0xa4543e,
        trimColor: 0xd8c8b0,
        glassColor: 0x384856,
        roofColor: 0x64686e,
        floors: 6,
        height: 22.8,
        windowStyle: "punched",
        balconies: true,
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w627465175") {
      // Ivytowns — 4-storey terracotta brick & charcoal modern townhomes
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "brick",
        wallColor: 0xa65840,
        accentColor: 0x3a3e44,
        trimColor: 0xd6d0c2,
        glassColor: 0x3e5262,
        roofColor: 0x5c6066,
        floors: 4,
        height: 15.2,
        windowStyle: "punched",
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w553423730" || b.id === "w553423732") {
      // Lester St modern blue & white student towers with terracotta entrance band
      const h = b.height ?? 48;
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "panel",
        wallColor: 0x4e6494,
        accentColor: 0xb65c3e,
        trimColor: 0xdcdad2,
        glassColor: 0x384e62,
        roofColor: 0x64686e,
        floors: Math.max(12, Math.round(h / 3.3)),
        height: h,
        windowStyle: "curtain",
        balconies: true,
        penthouse: true,
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w451913512" || b.id === "w1086329663") {
      // Sunview Towers — sleek warm-beige & metallic silver-gray high-rises with glass balconies
      const h = b.height ?? 52;
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "panel",
        wallColor: 0xcac6b8,
        accentColor: 0x868c92,
        trimColor: 0x9aa0a6,
        glassColor: 0x364a5a,
        roofColor: 0x666a70,
        floors: Math.max(12, Math.round(h / 3.3)),
        height: h,
        windowStyle: "punched",
        balconies: true,
        penthouse: true,
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w563363874") {
      // Sage 6 — 7-storey modern charcoal & light-gray student mid-rise
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "brick",
        wallColor: 0x484b50,
        accentColor: 0xd0d2d4,
        trimColor: 0xc2c6ca,
        glassColor: 0x364856,
        roofColor: 0x64686e,
        floors: 7,
        height: 26.8,
        windowStyle: "retail",
        balconies: true,
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w133938883") {
      // Shell Gas Station open fuel canopy at Columbia St W & Phillip St (pano wUO9Jfw0iGjfxg5sDJgb6A 2025-05)
      buildGasStationCanopy(b.footprint, buckets, terrain, "shell");
      continue;
    }

    if (b.id === "w133938882" || b.id === "w133938885") {
      // Shell convenience store & car wash (1-storey white precast with yellow/red accent trim)
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "panel",
        wallColor: 0xe6e4de,
        accentColor: 0xf2c629,
        trimColor: 0xd42b24,
        glassColor: 0x364856,
        roofColor: 0x74767a,
        floors: 1,
        height: 4.5,
        windowStyle: "retail",
      }, buckets, terrain);
      continue;
    }

    if (b.id === "w767464772") {
      // U-Haul Neighborhood Dealer — 1-storey light precast with orange fascia
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "panel",
        wallColor: 0xdcd8ce,
        accentColor: 0xc85c28,
        trimColor: 0x54585e,
        glassColor: 0x364652,
        roofColor: 0x74767a,
        floors: 1,
        height: 4.8,
        windowStyle: "retail",
      }, buckets, terrain);
      continue;
    }

    // Classify remaining buildings by height & deterministic architectural variety
    const h = b.height ?? 10.0;
    const hash = b.id.charCodeAt(b.id.length - 1) + b.id.charCodeAt(b.id.length - 2) * 7;

    if (h >= 24) {
      // High-rise student condo/apartment towers
      const palettes = [
        { wall: 0xc8c5bc, accent: 0x4a4e54 },
        { wall: 0x52565c, accent: 0xd4d6d8 },
        { wall: 0xb6a896, accent: 0x9c563e },
      ];
      const pal = palettes[hash % palettes.length];
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: "panel",
        wallColor: pal.wall,
        accentColor: pal.accent,
        trimColor: pal.accent,
        glassColor: 0x384c5c,
        roofColor: 0x666a70,
        floors: Math.max(7, Math.round(h / 3.3)),
        height: h,
        windowStyle: "punched",
        balconies: true,
        penthouse: true,
      }, buckets, terrain);
    } else if (h >= 12) {
      // 4-6 storey mid-rise student apartment buildings
      const isBrick = (hash % 2) === 0;
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: isBrick ? "brick" : "panel",
        wallColor: isBrick ? 0x945c46 : 0xc6c0b2,
        accentColor: 0x4e5258,
        trimColor: 0x625e58,
        glassColor: 0x384856,
        roofColor: 0x686a6e,
        floors: Math.max(4, Math.round(h / 3.3)),
        height: h,
        windowStyle: "punched",
        balconies: true,
      }, buckets, terrain);
    } else {
      // 1.5-3 storey Waterloo residential houses & low-rise apartments with pitched roofs
      const isBrick = (hash % 3) !== 0;
      const col = isBrick ? houseBrickCols[hash % houseBrickCols.length] : houseSidingCols[hash % houseSidingCols.length];
      buildStyledBuilding(b.footprint, b.holes ?? [], {
        wallBucket: isBrick ? "brick" : "siding",
        wallColor: col,
        accentColor: 0xe2dcd0,
        trimColor: 0x5a544e,
        glassColor: 0x384652,
        roofColor: (hash % 2) === 0 ? 0x5a5450 : 0x6c6056,
        floors: h < 6 ? 1 : 2,
        height: h < 6 ? 4.4 : 7.2,
        windowStyle: "residential",
        pitchedRoof: true,
      }, buckets, terrain, 0, neighborRings);
    }
  }

  // Unmapped-in-OSM 6-storey Batavia Place student residence (satellite 2026 + pano Bsj-BtAtUwL00c4sEaqiRA 2025-05)
  const bataviaRing = orientedRectRing(
    BATAVIA_UNMAPPED_RESIDENCE.e,
    BATAVIA_UNMAPPED_RESIDENCE.n,
    BATAVIA_UNMAPPED_RESIDENCE.lenU,
    BATAVIA_UNMAPPED_RESIDENCE.widV,
    BATAVIA_UNMAPPED_RESIDENCE.yaw,
  );
  buildStyledBuilding(bataviaRing, [], {
    wallBucket: "panel",
    wallColor: 0x9ea2a6,
    accentColor: 0x3b4148,
    trimColor: 0xc87b44,
    glassColor: 0x3a5262,
    roofColor: 0x64686e,
    floors: BATAVIA_UNMAPPED_RESIDENCE.floors,
    height: BATAVIA_UNMAPPED_RESIDENCE.height,
    windowStyle: "retail",
    balconies: true,
  }, buckets, terrain);

  // Verified OSM entrances & walkway-terminating doorways (skip open fuel canopy)
  buildDistrictEntrances(districtBuildings.filter((b) => b.id !== "w133938883"), world, buckets, terrain, neighborRings);

  // All 22 parking lots in Lester-Columbia
  const lcLots = parking.filter((l) => handledParkingIds.has(l.id));
  buildEastParkingLots(lcLots, buckets, pavement, terrain, nearBuildings, 630409, 0.34);

  // Lampposts along Columbia St W, Albert St, Hemlock St, Hickory St W, and Sunview St
  const lampSpots: Vec2[] = [
    [320, 825], [400, 815], [480, 805], [560, 795], [640, 785], [720, 775], [800, 765],
    [810, 560], [825, 495], [840, 430], [855, 365], [870, 300],
    [710, 290], [765, 315], [820, 340],
    [740, 560], [810, 585], [860, 650],
  ];
  buildRoadLampposts(lampSpots, buckets, world.paths, pavement, terrain, nearBuildings, LC_MIN_E, LC_MAX_E, LC_MIN_N, LC_MAX_N);

  // Surveyed Street View trees
  buildSurveyedTrees(LC_TREES, buckets, pavement, terrain, nearBuildings, lcLots, 63200);

  finalizeEastBuckets(buckets, group, "lester-columbia", maxAnisotropy);

  const grass = buildDistrictGrass(
    "lester-columbia-lawn-grass",
    LC_MIN_E, LC_MAX_E, LC_MIN_N, LC_MAX_N,
    1.35, 833451, world, nearBuildings, lcLots, pavement, terrain,
    (e, n) => {
      if (onA01Approach(e, n)) return true;
      // Avoid overlapping Phillip Corridor & East Campus grass
      if (e < 645 && n < 715) return true;
      if (e < 715 && n < 310) return true;
      return false;
    },
  );
  if (grass) group.add(grass);

  return { group, handledIds, handledParkingIds };
}
