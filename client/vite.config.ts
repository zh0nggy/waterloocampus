import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig(({ command }) => {
  const baker = resolve(__dirname, "../tools/bake-campus.mjs");
  const cache = resolve(__dirname, ".vite/baked");
  const runtimeOnly = new Set(["main.ts", "campusStream.ts", "map.ts", "controls.ts", "wardrobe.ts",
    "character.ts", "guide.ts", "player.ts", "pedestrians.ts", "paths.worker.ts"]);
  const revision = (watch?: (path: string) => void) => {
    const hash = createHash("sha256");
    const add = (file: string) => {
      watch?.(file);
      hash.update(readFileSync(file));
    };
    add(baker);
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
  const url = (id: string) => command === "build" ? `/baked/${id}/` : ready(id) ? `/.vite/baked/${id}/` : "";
  let buildId: string;
  return {
    server: { port: 5173 },
    plugins: [{
      name: "campus-revision",
      enforce: "pre",
      transform(code, id) {
        if (!id.endsWith("/src/main.ts")) return;
        const key = revision(path => this.addWatchFile(path));
        buildId = key;
        return code.replace('"__CAMPUS_REVISION__"', JSON.stringify(key));
      },
      transformIndexHtml() {
        const root = url(command === "build" && buildId ? buildId : revision());
        const files = root ? [root + "campus.bin"] : ["/data/world.json", "/data/terrain.json", "/data/terrain.bin"];
        return files.map(href => ({ tag: "link", attrs: {
          rel: "preload", href, as: "fetch", crossorigin: true, "data-campus": root || false,
        } }));
      },
      writeBundle(options) {
        if (!options.dir || !buildId) return;
        const output = resolve(cache, buildId);
        if (!ready(buildId)) {
          execFileSync(process.execPath, [baker, output, buildId], { stdio: "inherit" });
          if (revision() !== buildId) throw new Error("Campus inputs changed while baking. Run the build again.");
          writeFileSync(resolve(output, "complete"), buildId);
        }
        cpSync(output, resolve(options.dir, "baked", buildId), { recursive: true });
      },
    }],
  };
});
