import type { ParkingLot, Path, Vec2 } from "@wc/shared";
import type { PavingPlan } from "./districtPaving";
import { PavementIndex } from "./pavement";
import { Terrain, type GradedTerrain } from "./terrain";
import { revisionCache } from "./terrainCache";
import { beginPaths, prepareSteps } from "./world";

export interface RoadInput {
  revision: string;
  devPavingUrl?: string;
  paths: Path[];
  parking: ParkingLot[];
  grade: GradedTerrain;
  normals: Float32Array;
}

interface SavedPaving {
  pads: string;
  plan: PavingPlan;
}

const cache = revisionCache<SavedPaving>("waterloo-campus-paving");

// Worker messages are ordered. A cached plan lets us drape the roads in parallel
// with the landmarks, before their entrance pads arrive.
self.onmessage = ({ data }: MessageEvent<RoadInput>) => {
  const pads = new Promise<Vec2[][]>(resolve => {
    self.onmessage = (event: MessageEvent<Vec2[][]>) => resolve(event.data);
  });
  buildRoads(data, pads).catch(error => self.reportError(error));
};

async function loadDevPaving(url: string): Promise<SavedPaving | undefined> {
  try {
    const res = await fetch(url);
    if (!res.ok) return undefined;
    return await res.json();
  } catch {
    return undefined;
  }
}

async function buildRoads({ revision, devPavingUrl, paths, parking, grade, normals }: RoadInput, pads: Promise<Vec2[][]>) {
  const pavement = new PavementIndex(paths, parking);
  const ground = new Terrain(grade.meta, grade.cols, grade.rows, grade.heights);
  ground.restoreGrade(grade, pavement, normals);
  prepareSteps(ground);
  const roads = beginPaths(paths, parking, pavement, ground);
  // Prefer the localhost disk cache directly in dev:test to skip 500 ms IndexedDB roundtrips.
  const saved = devPavingUrl
    ? await loadDevPaving(devPavingUrl)
    : await cache.load(revision);

  const persist = async (padJson: string, nextPlan: PavingPlan) => {
    const record: SavedPaving = { pads: padJson, plan: nextPlan };
    if (devPavingUrl) {
      fetch(devPavingUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(record),
      }).catch(() => {});
    } else {
      await cache.save(revision, record);
    }
  };

  let plan = saved?.plan;
  let result;
  if (!plan) {
    pavement.concretePads.push(...await pads);
    plan = roads.plan();
    await persist(JSON.stringify(pavement.concretePads), plan);
    result = roads.finish(plan);
  } else {
    result = roads.finish(plan);
    const actualPads = await pads;
    const actualPadJson = JSON.stringify(actualPads);
    // If landmark concrete pads changed without changing pavingRev, rebuild cleanly on the worker thread.
    if (saved && saved.pads !== actualPadJson) {
      pavement.concretePads.push(...actualPads);
      const freshRoads = beginPaths(paths, parking, pavement, ground);
      const freshPlan = freshRoads.plan();
      await persist(actualPadJson, freshPlan);
      result = freshRoads.finish(freshPlan);
    }
  }
  const buffers = [result.surface, result.curb, result.sides, result.markings]
    .flatMap(mesh => Object.values(mesh).map(array => array.buffer));
  self.postMessage(result, { transfer: buffers });
}
