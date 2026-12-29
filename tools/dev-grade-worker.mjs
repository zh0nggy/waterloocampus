// Runs terrain grading natively in Node against a frozen test-server snapshot and writes
// a compact (~52 MB) 4-byte-aligned binary cache unpacked via zero-copy TypedArray views.
import { build } from "esbuild";
import { createCanvas } from "@napi-rs/canvas";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { writeGradeCache } from "./dev-cache-codec.mjs";

const [snapshotDir, outFile] = process.argv.slice(2);
if (!snapshotDir || !outFile) {
  throw new Error("Usage: node tools/dev-grade-worker.mjs <snapshotDir> <outFile>");
}

const snapshotClient = join(snapshotDir, "client");
const snapshotShared = join(snapshotDir, "shared", "index.ts");

globalThis.document = {
  createElement(tag) {
    if (tag !== "canvas") throw new Error("Unexpected element " + tag);
    return createCanvas(1, 1);
  },
};
globalThis.fetch = async (url) => {
  const rel = String(url).replace(/^\/+/, "");
  return new Response(readFileSync(join(snapshotClient, "public", rel)));
};

const scratch = mkdtempSync(join(snapshotDir, ".grade-"));
const entry = join(scratch, "grade.mjs");

async function run() {
  const t0 = performance.now();
  try {
    await build({
      stdin: {
        contents: `
          export { loadWorld, gradeCampus } from "./src/world";
          export { Terrain } from "./src/terrain";
          export { computeMapBounds, clipWorldToBounds } from "./src/bounds";
          export { adjustParkingLotsForSidewalks, connectParkingLotsToRoads, PavementIndex } from "./src/pavement";
        `,
        resolveDir: snapshotClient,
      },
      outfile: entry,
      bundle: true,
      platform: "node",
      format: "esm",
      plugins: [{
        name: "snapshot-shared",
        setup(b) {
          b.onResolve({ filter: /^@wc\/shared$/ }, () => ({ path: snapshotShared }));
        },
      }],
    });

    const {
      loadWorld, gradeCampus, Terrain, computeMapBounds, clipWorldToBounds,
      adjustParkingLotsForSidewalks, connectParkingLotsToRoads, PavementIndex,
    } = await import(pathToFileURL(entry).href);

    const raw = await loadWorld("/data/world.json");
    const survey = await Terrain.load();
    const bounds = computeMapBounds(raw, survey);
    const world = clipWorldToBounds(raw, bounds);
    const terrain = survey.cropToBounds(bounds);
    const parking = connectParkingLotsToRoads(
      adjustParkingLotsForSidewalks(world.parking ?? [], world.paths),
      world.paths,
    );
    const pavement = new PavementIndex(world.paths, parking);
    const { lotHeights, waterInfo } = gradeCampus(world, parking, pavement, terrain);
    const grade = terrain.snapshotGrade();

    const totalBytes = writeGradeCache(outFile, {
      terrain: grade,
      lotHeights,
      lakeHeights: waterInfo.lakeHeights,
      preCarveHeights: waterInfo.preCarveHeights,
    });

    const mb = (totalBytes / 1048576).toFixed(1);
    const sec = ((performance.now() - t0) / 1000).toFixed(2);
    console.log(`[dev:test] Terrain grade cached (${mb} MB in ${sec}s)`);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error("[dev:test] Terrain grade worker failed:", err);
  process.exitCode = 1;
});
