import type { ParkingLot, Path, Vec2 } from "@wc/shared";
import { PavementIndex } from "./pavement";
import { Terrain, type GradedTerrain } from "./terrain";
import { beginPaths, prepareSteps } from "./world";

export interface RoadInput {
  paths: Path[];
  parking: ParkingLot[];
  grade: GradedTerrain;
  normals: Float32Array;
}

// Worker messages are ordered. Start the independent road runs as soon as
// the ground is ready, then merge the entrance pads from the landmark pass.
self.onmessage = ({ data }: MessageEvent<RoadInput>) => {
  const { paths, parking, grade, normals } = data;
  const pavement = new PavementIndex(paths, parking);
  const ground = new Terrain(grade.meta, grade.cols, grade.rows, grade.heights);
  ground.restoreGrade(grade, pavement, normals);
  prepareSteps(ground);
  const finish = beginPaths(paths, parking, pavement, ground);
  self.onmessage = ({ data: pads }: MessageEvent<Vec2[][]>) => {
    pavement.concretePads.push(...pads);
    const result = finish();
    const buffers = [result.surface, result.curb, result.sides, result.markings]
      .flatMap(mesh => Object.values(mesh).map(array => array.buffer));
    self.postMessage(result, { transfer: buffers });
  };
};
