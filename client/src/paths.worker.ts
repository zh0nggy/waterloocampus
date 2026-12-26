import type { ParkingLot, Path, Vec2 } from "@wc/shared";
import type { PavingPlan } from "./districtPaving";
import { PavementIndex } from "./pavement";
import { Terrain, type GradedTerrain } from "./terrain";
import { revisionCache } from "./terrainCache";
import { beginPaths, prepareSteps } from "./world";

export interface RoadInput {
  revision: string;
  paths: Path[];
  parking: ParkingLot[];
  grade: GradedTerrain;
  normals: Float32Array;
}

const cache = revisionCache<{ pads: string; plan: PavingPlan }>("waterloo-campus-paving");

// Worker messages are ordered. A cached plan lets us drape the roads in parallel
// with the landmarks, before their entrance pads arrive.
self.onmessage = ({ data }: MessageEvent<RoadInput>) => {
  const pads = new Promise<Vec2[][]>(resolve => {
    self.onmessage = (event: MessageEvent<Vec2[][]>) => resolve(event.data);
  });
  buildRoads(data, pads).catch(error => self.reportError(error));
};

async function buildRoads({ revision, paths, parking, grade, normals }: RoadInput, pads: Promise<Vec2[][]>) {
  const pavement = new PavementIndex(paths, parking);
  const ground = new Terrain(grade.meta, grade.cols, grade.rows, grade.heights);
  ground.restoreGrade(grade, pavement, normals);
  prepareSteps(ground);
  const roads = beginPaths(paths, parking, pavement, ground);
  const saved = await cache.load(revision);
  let plan = saved?.plan;
  if (!plan) {
    pavement.concretePads.push(...await pads);
    plan = roads.plan();
    await cache.save(revision, { pads: JSON.stringify(pavement.concretePads), plan });
  }
  const result = roads.finish(plan);
  // Never use a speculative mesh if the landmark inputs have changed.
  if (saved && saved.pads !== JSON.stringify(await pads)) throw new Error("Paving pads changed");
  const buffers = [result.surface, result.curb, result.sides, result.markings]
    .flatMap(mesh => Object.values(mesh).map(array => array.buffer));
  self.postMessage(result, { transfer: buffers });
}
