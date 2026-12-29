import { execFileSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import {
  buildPrefetchScript, computeRevisions, isBakeReady, readBakeManifest,
} from "../tools/campus-revisions.mjs";

export default defineConfig(({ command, mode }) => {
  const baker = resolve(__dirname, "../tools/bake-campus.mjs");
  const cache = resolve(__dirname, ".vite/baked");
  const revisions = (watch?: (path: string) => void) => computeRevisions(__dirname, watch);
  const ready = (id: string) => isBakeReady(cache, id);
  const pruneCache = (keepId: string) => {
    if (!existsSync(cache)) return;
    // Keep the current revision plus at most one most-recent completed previous revision.
    const entries = readdirSync(cache)
      .filter(name => name !== keepId)
      .map(name => {
        const dir = resolve(cache, name);
        let mtime = 0;
        try { mtime = statSync(dir).mtimeMs; } catch {}
        return { name, dir, isReady: ready(name), mtime };
      })
      .sort((a, b) => b.mtime - a.mtime);
    let kept = 0;
    for (const e of entries) {
      if (e.isReady && kept < 1) { kept++; continue; }
      try { rmSync(e.dir, { recursive: true, force: true }); } catch {}
    }
  };
  const ensureBaked = (id: string, revs?: { terrain: string; paving: string }) => {
    const output = resolve(cache, id);
    if (!ready(id)) {
      const devCache = resolve(__dirname, ".vite/dev-cache");
      const env = { ...process.env };
      if (revs) {
        env.CAMPUS_GRADE_CACHE = resolve(devCache, `grade-v3-${revs.terrain}.bin`);
        env.CAMPUS_PAVING_CACHE = resolve(devCache, `paving-v3-${revs.paving}.json`);
      }
      execFileSync(process.execPath, [baker, output, id], { stdio: "inherit", env });
      if (revisions().full !== id) throw new Error("Campus inputs changed while baking. Run the build again.");
      writeFileSync(resolve(output, "complete"), id);
    }
    pruneCache(id);
    return output;
  };
  const url = (id: string) => command === "build" ? `/baked/${id}/` : ready(id) ? `/.vite/baked/${id}/` : "";
  let buildId: string;
  let buildRevs: { full: string; terrain: string; paving: string } | undefined;
  return {
    // The test server shows the verification areas. It runs beside the main one, so it needs its own port and cache.
    ...(mode === "test"
      ? { server: { port: 5175, strictPort: true }, cacheDir: "../node_modules/.vite-test" }
      : { server: { port: 5173 } }),
    plugins: [{
      name: "campus-revision",
      enforce: "pre",
      buildStart() {
        if (command !== "build") return;
        buildRevs = revisions();
        buildId = buildRevs.full;
        ensureBaked(buildId, buildRevs);
      },
      transform(code, id) {
        if (!id.endsWith("/src/main.ts")) return;
        const revs = revisions(command === "build" ? undefined : path => this.addWatchFile(path));
        const key = command === "build" && buildId ? buildId : revs.full;
        buildId = key;
        return code
          .replace('"__CAMPUS_REVISION__"', JSON.stringify(key))
          .replace('"__TERRAIN_REVISION__"', JSON.stringify(revs.terrain))
          .replace('"__PAVING_REVISION__"', JSON.stringify(revs.paving));
      },
      transformIndexHtml() {
        const id = command === "build" && buildId ? buildId : revisions().full;
        const root = url(id);
        const tags: { tag: string; attrs?: Record<string, string | boolean>; children?: string; injectTo?: "head-prepend" | "head" }[] = [];
        if (!root) {
          for (const href of ["/data/world.json", "/data/terrain.json", "/data/terrain.bin"]) {
            tags.push({
              tag: "link",
              attrs: { rel: "preload", href, as: "fetch", crossorigin: true, "data-campus": false },
            });
          }
          return tags;
        }
        const manifest = readBakeManifest(cache, id);
        const defaultTiles = manifest?.defaultTiles ?? [];
        tags.push({
          tag: "meta",
          attrs: { name: "campus-root", content: root },
          injectTo: "head-prepend",
        });
        tags.push({
          tag: "script",
          injectTo: "head",
          children: buildPrefetchScript(root, id, defaultTiles, false),
        });
        return tags;
      },
      writeBundle(options) {
        if (!options.dir || !buildId) return;
        const output = ensureBaked(buildId, buildRevs);
        cpSync(output, resolve(options.dir, "baked", buildId), { recursive: true });
      },
    }],
  };
});
