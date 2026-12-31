import * as THREE from "three";
import type { ParkingLot, WorldData } from "@wc/shared";
import type { PavementIndex } from "../pavement";
import type { Obstacle } from "../collision";
import { Terrain } from "../terrain";
import { buildCollegesLandmarks } from "./colleges";
import { buildA04Landmarks } from "./a04Columbia";
import { buildA07Landmarks } from "./a07Lester";
import { buildA08Landmarks } from "./a08Batavia";
import { buildA09Landmarks } from "./a09Seagram";
import { buildA10Landmarks } from "./a10Seagram";
import { buildA11Landmarks } from "./a11Westmount";
import { buildA12Landmarks } from "./a12Park";
import { buildA13Landmarks } from "./a13Core";
import { buildA14Landmarks } from "./a14Core";
import { buildA15Landmarks } from "./a15Core";
import { buildA16Landmarks } from "./a16Core";
import { buildA19Landmarks } from "./a19Core";
import { buildA22Landmarks } from "./a22Core";
import { buildA23Landmarks } from "./a23Core";
import { buildA20Landmarks } from "./a20Core";
import { buildA21Landmarks } from "./a21Core";
import { buildA18Landmarks } from "./a18Core";
import { buildA17Landmarks } from "./a17Core";
import { buildGreenPlanting } from "./greenPlanting";
import { buildGuardRails } from "./guardRails";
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

interface LandmarkStep {
  weightMs: number;
  run: () => void;
}

function createLandmarkPipeline(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain,
  lotHeights: Map<string, number>,
  maxAnisotropy: number,
  onPadsReady?: () => void,
) {
  const group = new THREE.Group();
  group.name = "campus-landmarks";
  const handledIds = new Set<string>();
  const handledPartKeys = new Set<string>();
  const handledParkingIds = new Set<string>();
  const obstaclesByKey: Record<string, Obstacle[]> = {};

  const unclaimedParking = () => parking.filter((l) => !handledParkingIds.has(l.id));
  const merge = (
    res: {
      group: THREE.Group;
      handledIds: Set<string>;
      handledParkingIds: Set<string>;
      handledPartKeys?: Set<string>;
      obstacles?: Obstacle[];
    },
    obstacleKey?: string,
  ) => {
    group.add(res.group);
    for (const id of res.handledIds) handledIds.add(id);
    if (res.handledPartKeys) for (const key of res.handledPartKeys) handledPartKeys.add(key);
    for (const id of res.handledParkingIds) handledParkingIds.add(id);
    if (obstacleKey && res.obstacles) obstaclesByKey[obstacleKey] = res.obstacles;
  };

  // Weighted by measured district build times so loading progress advances steadily.
  const steps: LandmarkStep[] = [
    { weightMs: 1020, run: () => merge(buildUWPLandmarks(world, parking, pavement, terrain, lotHeights, maxAnisotropy), "uwp") },
    { weightMs: 530, run: () => merge(buildPlazaLandmarks(world, unclaimedParking(), pavement, terrain, lotHeights, maxAnisotropy)) },
    {
      weightMs: 320,
      run: () => {
        merge(buildEngineeringLandmarks(world, unclaimedParking(), pavement, terrain, lotHeights, maxAnisotropy));
        merge(buildTerminusLandmarks(world, unclaimedParking(), pavement, terrain, lotHeights, maxAnisotropy), "terminus");
      },
    },
    { weightMs: 230, run: () => merge(buildA04Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "columbia") },
    { weightMs: 300, run: () => merge(buildA07Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "albert") },
    { weightMs: 250, run: () => merge(buildA08Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "batavia") },
    { weightMs: 260, run: () => merge(buildA09Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "seagramLots") },
    { weightMs: 250, run: () => merge(buildA10Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "seagramPark") },
    { weightMs: 200, run: () => merge(buildA11Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "westmountBauer") },
    { weightMs: 320, run: () => merge(buildA12Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "parkBauer") },
    { weightMs: 340, run: () => merge(buildA14Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "engineeringQuad") },
    { weightMs: 340, run: () => merge(buildA13Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "southCampus") },
    { weightMs: 340, run: () => merge(buildA15Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "studentScience") },
    { weightMs: 340, run: () => merge(buildA16Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "northCampus") },
    { weightMs: 340, run: () => merge(buildA22Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "optometry") },
    { weightMs: 300, run: () => merge(buildA23Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "technologyPark") },
    { weightMs: 300, run: () => merge(buildA19Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "residencesWest") },
    { weightMs: 300, run: () => merge(buildA20Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "columbiaLake") },
    { weightMs: 340, run: () => merge(buildA21Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "icefield") },
    { weightMs: 340, run: () => merge(buildA18Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "village") },
    { weightMs: 380, run: () => merge(buildA17Landmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "universityColleges") },
    { weightMs: 260, run: () => merge(buildEastCampusLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "eastCampus") },
    {
      weightMs: 310,
      run: () => {
        merge(buildPhillipCorridorLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "phillip");
        // Phillip is the last district that contributes forecourts to the path mesh.
        onPadsReady?.();
      },
    },
    {
      weightMs: 340,
      run: () => {
        merge(buildLesterColumbiaLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy));
        merge(buildSeagramSouthLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy));
      },
    },
    { weightMs: 580, run: () => merge(buildWaterlooParkSouthLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy)) },
    { weightMs: 460, run: () => merge(buildWestmountSouthLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy)) },
    {
      weightMs: 410,
      run: () => {
        merge(buildCollegesLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "colleges");
        merge(buildWestResidencesLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy));
      },
    },
    { weightMs: 360, run: () => merge(buildRingRoadCoreLandmarks(world, unclaimedParking(), pavement, terrain, maxAnisotropy), "ringRoadCore") },
    { weightMs: 5, run: () => merge(buildGuardRails(terrain, maxAnisotropy)) },
    {
      weightMs: 600,
      run: () => {
        // The green spaces of A09 to A16 grow round everything that stands there, so they come after all the areas.
        const greens = buildGreenPlanting(world, pavement, terrain, Object.values(obstaclesByKey).flat(), maxAnisotropy);
        group.add(greens.group);
        obstaclesByKey.greens = greens.obstacles;
      },
    },
    {
      weightMs: 270,
      run: () => {
        // Road streetlights, Waterloo street signs, Ontario traffic signals, all roadside GRT bus stops,
        // and both ION LRT stations across all 14 built districts (100% of campus).
        group.add(buildStreetscape(world, parking, pavement, terrain, maxAnisotropy));
      },
    },
  ];

  const finish = (): LandmarkBuildResult => ({
    group,
    handledIds,
    handledPartKeys,
    handledParkingIds,
    obstacles: [
      ...(obstaclesByKey.ringRoadCore ?? []),
      ...(obstaclesByKey.uwp ?? []),
      ...(obstaclesByKey.terminus ?? []),
      ...(obstaclesByKey.columbia ?? []),
      ...(obstaclesByKey.albert ?? []),
      ...(obstaclesByKey.batavia ?? []),
      ...(obstaclesByKey.seagramLots ?? []),
      ...(obstaclesByKey.seagramPark ?? []),
      ...(obstaclesByKey.westmountBauer ?? []),
      ...(obstaclesByKey.parkBauer ?? []),
      ...(obstaclesByKey.engineeringQuad ?? []),
      ...(obstaclesByKey.studentScience ?? []),
      ...(obstaclesByKey.southCampus ?? []),
      ...(obstaclesByKey.northCampus ?? []),
      ...(obstaclesByKey.residencesWest ?? []),
      ...(obstaclesByKey.optometry ?? []),
      ...(obstaclesByKey.technologyPark ?? []),
      ...(obstaclesByKey.icefield ?? []),
      ...(obstaclesByKey.eastCampus ?? []),
      ...(obstaclesByKey.universityColleges ?? []),
      ...(obstaclesByKey.colleges ?? []),
      ...(obstaclesByKey.phillip ?? []),
      ...(obstaclesByKey.greens ?? []),
    ],
  });

  return { steps, finish };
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
  onPadsReady?: () => void,
): LandmarkBuildResult {
  const { steps, finish } = createLandmarkPipeline(world, parking, pavement, terrain, lotHeights, maxAnisotropy, onPadsReady);
  for (const step of steps) step.run();
  return finish();
}

/** Staged async version of `buildLandmarks` that yields between district groups. */
export async function buildLandmarksAsync(
  world: WorldData,
  parking: ParkingLot[],
  pavement: PavementIndex,
  terrain: Terrain = Terrain.flat(),
  lotHeights: Map<string, number> = new Map(),
  maxAnisotropy = 8,
  onPadsReady?: () => void,
  onStep?: (fraction: number, expectedMs: number) => Promise<void> | void,
): Promise<LandmarkBuildResult> {
  const { steps, finish } = createLandmarkPipeline(world, parking, pavement, terrain, lotHeights, maxAnisotropy, onPadsReady);
  const totalWeight = steps.reduce((sum, step) => sum + step.weightMs, 0);
  let doneWeight = 0;
  for (const step of steps) {
    doneWeight += step.weightMs;
    await onStep?.(doneWeight / totalWeight, step.weightMs);
    step.run();
  }
  return finish();
}
