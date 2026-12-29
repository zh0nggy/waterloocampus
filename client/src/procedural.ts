import type * as THREE from "three";
import { clipWorldToBounds, computeMapBounds } from "./bounds";
import { fetchDevGrade } from "./devBinary";
import { Terrain } from "./terrain";
import { buildSceneAsync, loadWorld } from "./world";

export interface ProceduralLoadOptions {
  revision: string;
  terrainRevision?: string;
  pavingRevision?: string;
  devGradeUrl?: string;
  devPavingUrl?: string;
}

/**
 * Lazy-loaded procedural campus builder used only for `?procedural=1`,
 * browsers without DecompressionStream, or dev edits without a matching bake.
 * Keeping this dynamically imported ensures future campus zones add 0 bytes to the runtime bundle.
 */
export async function loadProceduralScene(
  scene: THREE.Scene,
  anisotropy: number,
  options: ProceduralLoadOptions,
  setProgress: (pct: number, message: string, expectedMs?: number) => void,
) {
  setProgress(1, "Downloading campus data…", 500);

  let worldLoaded = 0, worldTotal = 630_000;
  let terrainLoaded = 0, terrainTotal = 2_010_000;
  const updateDownloadProgress = () => {
    const total = Math.max(1, worldTotal + terrainTotal);
    const frac = Math.min(1, (worldLoaded + terrainLoaded) / total);
    setProgress(1 + frac * 11, "Downloading campus data…", 350);
  };

  const [rawWorld, rawTerrain] = await Promise.all([
    loadWorld("/data/world.json", (loaded, total) => {
      worldLoaded = loaded;
      if (total > 0) worldTotal = total;
      updateDownloadProgress();
    }),
    Terrain.load("/data/terrain.json", (loaded, total) => {
      terrainLoaded = loaded;
      if (total > 0) terrainTotal = total;
      updateDownloadProgress();
    }).catch((err) => {
      console.warn("Terrain load failed, falling back to flat ground:", err);
      terrainLoaded = terrainTotal;
      updateDownloadProgress();
      return Terrain.flat();
    }),
  ]);

  const bounds = computeMapBounds(rawWorld, rawTerrain);
  const terrain = rawTerrain.cropToBounds(bounds);
  const world = clipWorldToBounds(rawWorld, bounds);

  const obstacles = await buildSceneAsync(
    scene,
    world,
    terrain,
    anisotropy,
    (fraction, label, expectedMs) => setProgress(12 + fraction * 68, label, expectedMs),
    {
      revision: options.revision,
      terrainRevision: options.terrainRevision,
      pavingRevision: options.pavingRevision,
      loadExternalGrade: options.devGradeUrl ? () => fetchDevGrade(options.devGradeUrl!) : undefined,
      devPavingUrl: options.devPavingUrl,
      createWorker: () => new Worker(new URL("./paths.worker.ts", import.meta.url), { type: "module" }),
    },
  );
  return {
    world,
    terrain,
    bounds,
    obstacles,
    buildingDatums: undefined as Float32Array | undefined,
    bakedWalkways: undefined,
    stream: undefined,
  };
}
