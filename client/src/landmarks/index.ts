import * as THREE from "three";
import type { ParkingLot, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import { Terrain } from "../terrain";
import { buildEngineeringLandmarks } from "./engineering";
import { buildPlazaLandmarks } from "./plaza";
import { buildTerminusLandmarks } from "./terminus";
import { buildUWPLandmarks } from "./uwp";

export interface LandmarkBuildResult {
  group: THREE.Group;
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

  const uwp = buildUWPLandmarks(world, parking, pavement, terrain, lotHeights, maxAnisotropy);
  group.add(uwp.group);
  for (const id of uwp.handledIds) handledIds.add(id);
  for (const id of uwp.handledParkingIds) handledParkingIds.add(id);

  const plaza = buildPlazaLandmarks(world, parking, pavement, terrain, lotHeights, maxAnisotropy);
  group.add(plaza.group);
  for (const id of plaza.handledIds) handledIds.add(id);
  for (const id of plaza.handledParkingIds) handledParkingIds.add(id);

  const eng = buildEngineeringLandmarks(world, parking, pavement, terrain, lotHeights, maxAnisotropy);
  group.add(eng.group);
  for (const id of eng.handledIds) handledIds.add(id);
  for (const key of eng.handledPartKeys) handledPartKeys.add(key);
  for (const id of eng.handledParkingIds) handledParkingIds.add(id);

  const terminus = buildTerminusLandmarks(world, parking, pavement, terrain, lotHeights, maxAnisotropy);
  group.add(terminus.group);
  for (const id of terminus.handledIds) handledIds.add(id);
  for (const id of terminus.handledParkingIds) handledParkingIds.add(id);

  return { group, handledIds, handledPartKeys, handledParkingIds };
}
