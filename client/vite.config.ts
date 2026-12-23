import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 5173 },
  plugins: [{
    // Invalidate cached grades when either the generator or its inputs change,
    // including hot reloads during development.
    name: "campus-revision",
    enforce: "pre",
    transform(code, id) {
      if (!id.endsWith("/src/main.ts")) return;
      const hash = createHash("sha256");
      for (const dir of ["src", "../shared", "public/data"]) {
        const root = resolve(__dirname, dir);
        for (const name of readdirSync(root, { recursive: true }).sort()) {
          if (!/\.(ts|bin|json)$/.test(name)) continue;
          const file = resolve(root, name);
          this.addWatchFile(file);
          hash.update(name).update(readFileSync(file));
        }
      }
      return code.replace('"__CAMPUS_REVISION__"', JSON.stringify(hash.digest("hex")));
    },
  }],
});
