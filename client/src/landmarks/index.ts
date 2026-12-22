import * as THREE from "three";
import type { ParkingLot, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import type { Obstacle } from "../collision";
import { Terrain } from "../terrain";
import { buildCollegesLandmarks } from "./colleges";
import { buildColumbiaNorthLandmarks } from "./columbiaNorth";
import { buildEastCampusLandmarks } from "./eastCampus";
import { buildEngineeringLandmarks } from "./engineering";
import { buildLesterColumbiaLandmarks } from "./lesterColumbia";
import { buildPhillipCorridorLandmarks } from "./phillipCorridor";
import { buildPlazaLandmarks } from "./plaza";
import { buildRingRoadCoreLandmarks } from "./ringRoadCore";
import { buildSeagramSouthLandmarks } from "./seagramSouth";
import { buildStreetscape } from "./streetscape";
import { buildTerminusLandmarks } from "./terminus";
import { buildUWPLandmarks } from "./uwp";
import { buildWaterlooParkSouthLandmarks } from "./waterlooParkSouth";
import { buildWestmountSouthLandmarks } from "./westmountSouth";
import { buildWestResidencesLandmarks } from "./westResidences";

export interface LandmarkBuildResult {
  group: THREE.Group;
  obstacles: Obstacle[];
  /** Building IDs replaced by bespoke 3D landmarks (skipped by generic extrusion). */
  handledIds: Set<string>;
  /** Individual building parts replaced by bespoke landmarks, keyed as `${buildingId}:${partIndex}`. */
  handledPartKeys: Set<string>;
  /** Parking lot IDs rendered with detailed stalls/cars by a landmark district. */
  handledParkingIds: Set<string>;
}

/**
 * Build all hand-crafted procedural Waterloo landmark districts and return the sets of
 * OSM building & parking IDs they replace so `world.ts` skips generic rendering for them.
 */
export function buildLandmarks(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain = Terrain.flat(),
  lotHeights: Map<string, number> = new Map(),
  maxAnisotropy = 8,
): LandmarkBuildResult {
  const group = new THREE.Group();
  group.name = "campus-landmarks";
  const handledIds = new Set<string>();
  const handledPartKeys = new Set<string>();
  const handledParkingIds = new Set<string>();

  const unclaimedParking = () => parking.filter((l) => !handledParkingIds.has(l.id));

  const uwp = buildUWPLandmarks(world, parking, pavement, terrain, lotHeights, maxAnisotropy);
  group.add(uwp.group);
  for (const id of uwp.handledIds) handledIds.add(id);
  for (const id of uwp.handledParkingIds) handledParkingIds.add(id);

  const plaza = buildPlazaLandmarks(world, unclaimedParking(), pavement, terrain, lotHeights, maxAnisotropy);
  group.add(plaza.group);
  for (const id of plaza.handledIds) handledIds.add(id);
  for (const id of plaza.handledParkingIds) handledParkingIds.add(id);

  const eng = buildEngineeringLandmarks(world, unclaimedParking(), pavement, terrain, lotHeights, maxAnisotropy);
  group.add(eng.group);
  for (const id of eng.handledIds) handledIds.add(id);
  for (const key of eng.handledPartKeys) handledPartKeys.add(key);
  for (const id of eng.handledParkingIds) handledParkingIds.add(id);

  const terminus = buildTerminusLandmarks(world, unclaimedParking(), pavement, terrain, lotHeights, maxAnisotropy);
  group.add(terminus.group);
  for (const id of terminus.handledIds) handledIds.add(id);
  for (const id of terminus.handledParkingIds) handledParkingIds.add(id);

  const eastCampus = buildEastCampusLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy);
  group.add(eastCampus.group);
  for (const id of eastCampus.handledIds) handledIds.add(id);
  for (const id of eastCampus.handledParkingIds) handledParkingIds.add(id);

  const phillip = buildPhillipCorridorLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy);
  group.add(phillip.group);
  for (const id of phillip.handledIds) handledIds.add(id);
  for (const id of phillip.handledParkingIds) handledParkingIds.add(id);

  const lester = buildLesterColumbiaLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy);
  group.add(lester.group);
  for (const id of lester.handledIds) handledIds.add(id);
  for (const id of lester.handledParkingIds) handledParkingIds.add(id);

  const seagram = buildSeagramSouthLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy);
  group.add(seagram.group);
  for (const id of seagram.handledIds) handledIds.add(id);
  for (const id of seagram.handledParkingIds) handledParkingIds.add(id);

  const wps = buildWaterlooParkSouthLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy);
  group.add(wps.group);
  for (const id of wps.handledIds) handledIds.add(id);
  for (const id of wps.handledParkingIds) handledParkingIds.add(id);

  const wms = buildWestmountSouthLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy);
  group.add(wms.group);
  for (const id of wms.handledIds) handledIds.add(id);
  for (const id of wms.handledParkingIds) handledParkingIds.add(id);

  const cn = buildColumbiaNorthLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy);
  group.add(cn.group);
  for (const id of cn.handledIds) handledIds.add(id);
  for (const id of cn.handledParkingIds) handledParkingIds.add(id);

  const colleges = buildCollegesLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy);
  group.add(colleges.group);
  for (const id of colleges.handledIds) handledIds.add(id);
  for (const id of colleges.handledParkingIds) handledParkingIds.add(id);

  const westRes = buildWestResidencesLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy);
  group.add(westRes.group);
  for (const id of westRes.handledIds) handledIds.add(id);
  for (const id of westRes.handledParkingIds) handledParkingIds.add(id);

  const ringRoadCore = buildRingRoadCoreLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy);
  group.add(ringRoadCore.group);
  for (const id of ringRoadCore.handledIds) handledIds.add(id);
  for (const id of ringRoadCore.handledParkingIds) handledParkingIds.add(id);

  // Road streetlights, Waterloo street signs, Ontario traffic signals, all roadside GRT bus stops,
  // and both ION LRT stations across all 14 built districts (100% of campus).
  group.add(buildStreetscape(world, parking, pavement, terrain, maxAnisotropy));

  return { group, handledIds, handledPartKeys, handledParkingIds,
    obstacles: [...ringRoadCore.obstacles, ...uwp.obstacles, ...terminus.obstacles, ...phillip.obstacles] };
}
