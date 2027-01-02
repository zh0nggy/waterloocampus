import type * as THREE from "three";
import { addSnowCap, GROUND_LAYER, LAWN_LAYER, WATER_LAYER } from "./deepSnow";
import { ROOF_LAYER, shelterChanged, weatherMaterial } from "./weatherSurfaces";

const KEEPS_NOTHING_OFF = /foliage|grass|glow|water|wire|paint|marking/;
const LAWN = /^(terrain|ground)/;
const PAVED = /^(paths|parking)|(asphalt|paving|court|floor)$/;
const NO_CAP = /^(terrain|ground|paths|parking|rail|boundary|water)|grass|glow|water|wire|paint|marking|bed|(asphalt|paving|court|floor)$/;

/** Let the weather work on everything in a finished piece of the campus. */
export function weatherScenery(root: THREE.Object3D): void {
  const meshes: THREE.Mesh[] = [];
  root.traverse(object => { if ((object as THREE.Mesh).isMesh) meshes.push(object as THREE.Mesh); });
  for (const mesh of meshes) {
    const { name } = mesh;
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      weatherMaterial(material, name === "water-surface" ? "water" : name.endsWith("foliage") ? "foliage" : "ground");
    }
    if (!KEEPS_NOTHING_OFF.test(name)) mesh.layers.enable(ROOF_LAYER);
    if (LAWN.test(name)) { mesh.layers.enable(LAWN_LAYER); mesh.layers.enable(GROUND_LAYER); }
    else if (PAVED.test(name)) mesh.layers.enable(GROUND_LAYER);
    else if (name === "water-surface") mesh.layers.enable(WATER_LAYER);
    // The plain stand-ins for distant pieces have no name, and snow on them is only a colour.
    if (name && !NO_CAP.test(name) && !(mesh as THREE.InstancedMesh).isInstancedMesh) addSnowCap(mesh);
  }
  shelterChanged();
}
