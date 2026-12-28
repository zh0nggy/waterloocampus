import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig(({ command, mode }) => {
  const baker = resolve(__dirname, "../tools/bake-campus.mjs");
  const bakerWorker = resolve(__dirname, "../tools/bake-tile-worker.mjs");
  const cache = resolve(__dirname, ".vite/baked");
  const runtimeOnly = new Set([
    "main.ts", "campusStream.ts", "tileWorker.ts", "runtimeTerrain.ts", "lighting.ts", "procedural.ts",
    "map.ts", "controls.ts", "wardrobe.ts", "character.ts", "guide.ts", "player.ts",
    "pedestrians.ts", "zones.ts", "zoneStatus.ts", "paths.worker.ts",
  ]);
  const revision = (watch?: (path: string) => void) => {
    const hash = createHash("sha256");
    const add = (file: string) => {
      watch?.(file);
      hash.update(readFileSync(file));
    };
    add(baker);
    if (existsSync(bakerWorker)) add(bakerWorker);
    add(resolve(__dirname, "../package-lock.json"));
    for (const dir of ["src", "../shared", "public/data"]) {
      const root = resolve(__dirname, dir);
      for (const name of readdirSync(root, { recursive: true }).sort()) {
        if (!/\.(ts|bin|json)$/.test(name) || (dir === "src" && runtimeOnly.has(name))) continue;
        hash.update(name.replaceAll("\\", "/"));
        add(resolve(root, name));
      }
    }
    return hash.digest("hex");
  };
  const ready = (id: string) => existsSync(resolve(cache, id, "complete"));
  const readManifest = (id: string): { defaultTiles?: number[] } | undefined => {
    const file = resolve(cache, id, "manifest.json");
    if (!existsSync(file)) return undefined;
    try {
      return JSON.parse(readFileSync(file, "utf8"));
    } catch {
      return undefined;
    }
  };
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
  const ensureBaked = (id: string) => {
    const output = resolve(cache, id);
    if (!ready(id)) {
      execFileSync(process.execPath, [baker, output, id], { stdio: "inherit" });
      if (revision() !== id) throw new Error("Campus inputs changed while baking. Run the build again.");
      writeFileSync(resolve(output, "complete"), id);
    }
    pruneCache(id);
    return output;
  };
  const url = (id: string) => command === "build" ? `/baked/${id}/` : ready(id) ? `/.vite/baked/${id}/` : "";
  let buildId: string;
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
        buildId = revision();
        ensureBaked(buildId);
      },
      transform(code, id) {
        if (!id.endsWith("/src/main.ts")) return;
        const key = command === "build" && buildId ? buildId : revision(path => this.addWatchFile(path));
        buildId = key;
        return code.replace('"__CAMPUS_REVISION__"', JSON.stringify(key));
      },
      transformIndexHtml() {
        const id = command === "build" && buildId ? buildId : revision();
        const root = url(id);
        if (!root) {
          return ["/data/world.json", "/data/terrain.json", "/data/terrain.bin"].map(href => ({
            tag: "link",
            attrs: { rel: "preload", href, as: "fetch", crossorigin: true, "data-campus": false },
          }));
        }
        const manifest = readManifest(id);
        const defaultTiles = manifest?.defaultTiles ?? [];
        const tags: { tag: string; attrs?: Record<string, string | boolean>; children?: string; injectTo?: "head-prepend" | "head" }[] = [{
          tag: "meta",
          attrs: { name: "campus-root", content: root },
          injectTo: "head-prepend",
        }];
        // Kick off campus.bin + default arrival tiles in parallel before index.js even finishes parsing,
        // checking Cache API first for zero-network repeat visits and skipping default tiles on ?pos/?spawn deep links.
        const revShort = id.slice(0, 16);
        tags.push({
          tag: "script",
          injectTo: "head-prepend",
          children: `(function(){var q=location.search;if(/[?&]procedural=/.test(q)||typeof DecompressionStream==="undefined")return;var r=${JSON.stringify(root)},cName="waterloo-campus-v2-${revShort}",m=new Map();window.__campusPrefetch=m;var openC=typeof caches!=="undefined"?caches.open(cName).catch(function(){return null}):Promise.resolve(null);function go(u){m.set(u,openC.then(function(c){return c?c.match(u).catch(function(){return null}):null}).then(function(h){if(h)return h.arrayBuffer();return fetch(u).then(function(res){if(!res.ok)throw 0;return res.arrayBuffer()})}).catch(function(){return undefined}));}go(r+"campus.bin");if(!/[?&](pos|spawn)=/.test(q)){${JSON.stringify(defaultTiles)}.forEach(function(t){go(r+t+".bin")});}})();`,
        });
        return tags;
      },
      writeBundle(options) {
        if (!options.dir || !buildId) return;
        const output = ensureBaked(buildId);
        cpSync(output, resolve(options.dir, "baked", buildId), { recursive: true });
      },
    }],
  };
});
