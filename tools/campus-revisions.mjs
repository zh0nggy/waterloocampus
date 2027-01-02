import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

/** Files in client/src that only affect runtime UI/rendering/streaming and never baked world geometry. */
export const RUNTIME_ONLY = new Set([
  "main.ts", "app.ts", "campusStream.ts", "tileWorker.ts", "runtimeTerrain.ts", "lighting.ts", "procedural.ts",
  "devBinary.ts", "walkTrail.ts", "map.ts", "controls.ts", "character.ts", "guide.ts", "player.ts",
  "skins.ts", "settings.ts", "poseContinuity.ts", "scooter.ts", "testTools.ts",
  "zones.ts", "zoneStatus.ts", "paths.worker.ts",
  "solarLighting.ts", "weatherData.ts", "environmentStore.ts",
  "weatherLook.ts", "clouds.ts", "weatherSurfaces.ts", "precipitation.ts", "skyPalette.ts",
  "weatherScenery.ts", "deepSnow.ts", "snowTracks.ts",
]);

/** Non-landmark files in client/src that do not affect terrain heightfield grading. */
const NON_TERRAIN_SRC = new Set([
  ...RUNTIME_ONLY,
  "facades.ts", "water.ts", "parkedCars.ts", "bicycle.ts", "collision.ts", "walkways.ts",
  "campusCodec.ts", "stepSnapshot.ts", "stepSurfaces.ts", "terrainCache.ts",
  "districtPaving.ts", "campusPaving.ts", "turfEdge.ts", "conformal.ts",
]);

/** Extra files (on top of terrain inputs) that affect road / district paving planning. */
const PAVING_EXTRA_SRC = new Set([
  "districtPaving.ts", "campusPaving.ts", "turfEdge.ts", "conformal.ts", "landmarks/uwp.ts",
]);

const isPaintFile = (rel) => /^a\d\dPaint\.ts$/i.test(rel);

/**
 * Compute three content hashes from a client directory (either live `client/` or a frozen snapshot):
 * - `full`: exact bit-for-bit match with Vite's production bake revision
 * - `terrain`: changes only when terrain grading inputs change (survives landmark/facade/paint edits)
 * - `paving`: changes only when terrain or road/district paving inputs change (survives most landmark edits)
 */
export function computeRevisions(clientDir, watch) {
  const baker = resolve(clientDir, "../tools/bake-campus.mjs");
  const bakerWorker = resolve(clientDir, "../tools/bake-tile-worker.mjs");
  const lockfile = resolve(clientDir, "../package-lock.json");

  const fullHash = createHash("sha256");
  const terrainHash = createHash("sha256");
  const pavingExtraHash = createHash("sha256");

  const read = (file) => {
    watch?.(file);
    return readFileSync(file);
  };

  fullHash.update(read(baker));
  if (existsSync(bakerWorker)) fullHash.update(read(bakerWorker));

  const lockBuf = read(lockfile);
  fullHash.update(lockBuf);
  terrainHash.update(lockBuf);

  for (const dir of ["src", "../shared", "public/data"]) {
    const root = resolve(clientDir, dir);
    for (const name of readdirSync(root, { recursive: true }).sort()) {
      const normalized = name.replaceAll("\\", "/");
      if (!/\.(ts|bin|json)$/.test(name)) continue;
      if (dir === "src" && RUNTIME_ONLY.has(name)) continue;

      const data = read(resolve(root, name));
      fullHash.update(normalized);
      fullHash.update(data);

      if (dir !== "src") {
        terrainHash.update(normalized);
        terrainHash.update(data);
        continue;
      }

      const inLandmarks = normalized.startsWith("landmarks/");
      const affectsTerrain = inLandmarks
        ? normalized === "landmarks/eastShared.ts"
        : !NON_TERRAIN_SRC.has(normalized) && !isPaintFile(normalized);

      if (affectsTerrain) {
        terrainHash.update(normalized);
        terrainHash.update(data);
      } else if (PAVING_EXTRA_SRC.has(normalized) || isPaintFile(normalized)) {
        pavingExtraHash.update(normalized);
        pavingExtraHash.update(data);
      }
    }
  }

  const full = fullHash.digest("hex");
  const terrain = terrainHash.digest("hex");
  const paving = createHash("sha256").update(terrain).update(pavingExtraHash.digest()).digest("hex");
  return { full, terrain, paving };
}

export function isBakeReady(cacheDir, id) {
  return existsSync(resolve(cacheDir, id, "complete"));
}

export function readBakeManifest(cacheDir, id) {
  const file = resolve(cacheDir, id, "manifest.json");
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return undefined;
  }
}

/** Return the most recently completed bake in `cacheDir` (if any). */
export function latestReadyBake(cacheDir) {
  if (!existsSync(cacheDir)) return undefined;
  const entries = readdirSync(cacheDir)
    .filter(id => isBakeReady(cacheDir, id))
    .map(id => {
      let mtime = 0;
      try { mtime = statSync(resolve(cacheDir, id, "complete")).mtimeMs; } catch {}
      return { id, mtime };
    })
    .sort((a, b) => b.mtime - a.mtime);
  if (!entries.length) return undefined;
  const id = entries[0].id;
  return { id, manifest: readBakeManifest(cacheDir, id) };
}

/**
 * Inline head script that starts fetching `campus.bin` + default arrival tiles in parallel
 * before `main.js` even finishes parsing, checking Cache API first for zero-network repeat visits.
 */
export function buildPrefetchScript(root, id, defaultTiles, onlyWhenBakedParam = false) {
  const revShort = id.slice(0, 16);
  const guard = onlyWhenBakedParam
    ? `!/[?&]baked=(latest|1)(?:&|$)/.test(q)||/[?&]procedural=/.test(q)||typeof DecompressionStream==="undefined"`
    : `/[?&]procedural=/.test(q)||typeof DecompressionStream==="undefined"`;
  return `(function(){var q=location.search;if(${guard})return;var r=${JSON.stringify(root)},cName="waterloo-campus-v2-${revShort}",m=new Map();window.__campusPrefetch=m;var openC=typeof caches!=="undefined"?caches.open(cName).catch(function(){return null}):Promise.resolve(null);function go(u){m.set(u,openC.then(function(c){return c?c.match(u).catch(function(){return null}):null}).then(function(h){if(h)return h.arrayBuffer();return fetch(u,{priority:"low"}).then(function(res){if(!res.ok)throw 0;return res.arrayBuffer()})}).catch(function(){return undefined}));}go(r+"campus.bin");if(!/[?&](pos|spawn)=/.test(q)){${JSON.stringify(defaultTiles)}.forEach(function(t){go(r+t+".bin")});}})();`;
}
