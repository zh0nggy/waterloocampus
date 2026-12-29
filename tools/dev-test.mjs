// Closed-environment test server (default http://localhost:5175):
// - Snapshots the workspace once at startup and serves only bundled static assets from that snapshot.
//   Live edits on disk never trigger HMR or affect the running test server until you restart it.
// - Pre-warms terrain grading natively in Node (~52 MB binary) and caches compact PavingPlan (~16 MB JSON)
//   in `client/.vite/dev-cache/` keyed by split revision hashes.
// - Automatically bakes the frozen snapshot in the background (reusing cached grade & paving),
//   seamlessly promoting subsequent reloads & `?pos=` camera checks to ~1.5 s v2 tile streaming.
// - Supports instant `?baked=latest` (last completed production bake) at any time.
import { spawn } from "node:child_process";
import { build } from "esbuild";
import {
  cpSync, createReadStream, createWriteStream, existsSync, mkdirSync,
  readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildPrefetchScript, computeRevisions, isBakeReady, latestReadyBake, readBakeManifest,
} from "./campus-revisions.mjs";

const BASE_PORT = Number(process.env.PORT || 5175);
let PORT = BASE_PORT;
const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const clientDir = join(repoRoot, "client");
const bakedCacheDir = join(clientDir, ".vite", "baked");
const devCacheDir = join(clientDir, ".vite", "dev-cache");
let snapshotDir = join(clientDir, ".vite", PORT === 5175 ? "test-snapshot" : `test-snapshot-${PORT}`);
const gradeWorkerScript = fileURLToPath(new URL("./dev-grade-worker.mjs", import.meta.url));
const bakeCampusScript = fileURLToPath(new URL("./bake-campus.mjs", import.meta.url));

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".bin": "application/octet-stream",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

const VALID_REV = /^[a-f0-9]{16,64}$/;
const gradeFileName = (rev) => `grade-v3-${rev}.bin`;
const pavingFileName = (rev) => `paving-v3-${rev}.json`;

function pruneDevCache(prefix, keepName, maxExtra = 1) {
  if (!existsSync(devCacheDir)) return;
  const entries = readdirSync(devCacheDir)
    .filter(name => name.startsWith(prefix) && name !== keepName && !name.endsWith(".tmp"))
    .map(name => {
      let mtime = 0;
      try { mtime = statSync(join(devCacheDir, name)).mtimeMs; } catch {}
      return { name, mtime };
    })
    .sort((a, b) => b.mtime - a.mtime);
  for (let i = maxExtra; i < entries.length; i++) {
    try { rmSync(join(devCacheDir, entries[i].name), { force: true }); } catch {}
  }
}

function cleanLegacyDevCache() {
  if (!existsSync(devCacheDir)) return;
  for (const name of readdirSync(devCacheDir)) {
    if ((name.startsWith("grade-") && !name.startsWith("grade-v3-")) ||
        (name.startsWith("paving-") && !name.startsWith("paving-v3-")) ||
        name.endsWith(".tmp")) {
      try { rmSync(join(devCacheDir, name), { force: true }); } catch {}
    }
  }
}

function pruneBakedCache(keepId) {
  if (!existsSync(bakedCacheDir)) return;
  const entries = readdirSync(bakedCacheDir)
    .filter(name => name !== keepId)
    .map(name => {
      const dir = resolve(bakedCacheDir, name);
      let mtime = 0;
      try { mtime = statSync(dir).mtimeMs; } catch {}
      return { name, dir, isReady: isBakeReady(bakedCacheDir, name), mtime };
    })
    .sort((a, b) => b.mtime - a.mtime);
  let kept = 0;
  for (const e of entries) {
    if (e.isReady && kept < 1) { kept++; continue; }
    try { rmSync(e.dir, { recursive: true, force: true }); } catch {}
  }
}

function safeFile(baseDir, relPath) {
  const clean = decodeURIComponent(relPath).replace(/^\/+/, "");
  const full = resolve(baseDir, clean);
  if (full !== baseDir && !full.startsWith(baseDir + sep)) return undefined;
  return full;
}

function streamFile(req, res, filePath, cacheControl) {
  let stat;
  try {
    stat = statSync(filePath);
    if (!stat.isFile()) return false;
  } catch {
    return false;
  }
  const ext = extname(filePath).toLowerCase();
  res.writeHead(200, {
    "content-type": MIME[ext] ?? "application/octet-stream",
    "content-length": stat.size,
    "cache-control": cacheControl,
  });
  if (req.method === "HEAD") {
    res.end();
    return true;
  }
  createReadStream(filePath).pipe(res);
  return true;
}

let activeGradeWorker;
let activeBakeWorker;
let gradePromise;
let bakeStarted = false;
let browserRequestedProcedural = false;
let idleBakeTimer;
let state;

function writeIndexHtml(snapClient, distDir, revs, exactBaked, latestBaked) {
  const headMeta = ['    <meta name="campus-dev-cache" content="1" />'];
  const headScripts = [];
  if (exactBaked) {
    const root = `/.vite/baked/${revs.full}/`;
    const manifest = readBakeManifest(bakedCacheDir, revs.full);
    headMeta.push(`    <meta name="campus-root" content="${root}" />`);
    headScripts.push(`    <script>${buildPrefetchScript(root, revs.full, manifest?.defaultTiles ?? [], false)}</script>`);
  }
  if (latestBaked) {
    const latestRoot = `/.vite/baked/${latestBaked.id}/`;
    headMeta.push(`    <meta name="campus-latest" data-rev="${latestBaked.id}" content="${latestRoot}" />`);
    if (!exactBaked) {
      headScripts.push(`    <script>${buildPrefetchScript(latestRoot, latestBaked.id, latestBaked.manifest?.defaultTiles ?? [], true)}</script>`);
    }
  }
  const rawHtml = readFileSync(join(snapClient, "index.html"), "utf8");
  const html = rawHtml
    .replace("<head>", `<head>\n${headMeta.join("\n")}`)
    .replace("</head>", `${headScripts.length ? headScripts.join("\n") + "\n" : ""}  </head>`)
    .replace('<script type="module" src="/src/main.ts"></script>', '<script type="module" src="/assets/main.js"></script>');
  const out = join(distDir, "index.html");
  const tmp = `${out}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, html);
  renameSync(tmp, out);
}

function startGradeWorker(terrainRev) {
  const fileName = gradeFileName(terrainRev);
  const outFile = join(devCacheDir, fileName);
  if (existsSync(outFile)) return Promise.resolve(outFile);
  if (gradePromise) return gradePromise;

  mkdirSync(devCacheDir, { recursive: true });
  console.log(`[dev:test] Pre-warming terrain grade in Node (rev ${terrainRev.slice(0, 12)})…`);
  gradePromise = new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(process.execPath, [gradeWorkerScript, snapshotDir, outFile], {
      stdio: "inherit",
    });
    activeGradeWorker = child;
    child.on("exit", (code) => {
      if (activeGradeWorker === child) activeGradeWorker = undefined;
      if (code === 0 && existsSync(outFile)) {
        pruneDevCache("grade-v3-", fileName, 1);
        resolvePromise(outFile);
      } else {
        gradePromise = undefined;
        rejectPromise(new Error(`Terrain grade worker exited with code ${code}`));
      }
    });
    child.on("error", (err) => {
      if (activeGradeWorker === child) activeGradeWorker = undefined;
      gradePromise = undefined;
      rejectPromise(err);
    });
  });
  return gradePromise;
}

function startBackgroundBake(s) {
  if (bakeStarted || s.exactBaked || activeBakeWorker) return;
  bakeStarted = true;
  if (idleBakeTimer) { clearTimeout(idleBakeTimer); idleBakeTimer = undefined; }

  const outDir = join(bakedCacheDir, s.revs.full);
  const gradeFile = join(devCacheDir, gradeFileName(s.revs.terrain));
  const pavingFile = join(devCacheDir, pavingFileName(s.revs.paving));
  const t0 = performance.now();
  console.log(`[dev:test] Background-baking frozen snapshot (rev ${s.revs.full.slice(0, 12)})…`);

  const child = spawn(process.execPath, [bakeCampusScript, outDir, s.revs.full], {
    stdio: ["ignore", "pipe", "inherit"],
    env: {
      ...process.env,
      CAMPUS_SNAPSHOT_DIR: snapshotDir,
      CAMPUS_GRADE_CACHE: gradeFile,
      CAMPUS_PAVING_CACHE: pavingFile,
      CAMPUS_MAX_WORKERS: "4",
    },
  });
  activeBakeWorker = child;
  // Keep console output tidy — only print summary lines from the background baker.
  child.stdout?.on("data", (chunk) => {
    for (const line of chunk.toString("utf8").split(/\r?\n/)) {
      if (line.startsWith("Done in ") || line.startsWith("Baking campus")) {
        console.log(`[dev:test] ${line}`);
      }
    }
  });
  child.on("exit", (code) => {
    if (activeBakeWorker === child) activeBakeWorker = undefined;
    if (code === 0 && existsSync(join(outDir, "campus.bin"))) {
      writeFileSync(join(outDir, "complete"), s.revs.full);
      pruneBakedCache(s.revs.full);
      s.exactBaked = true;
      s.latestBaked = { id: s.revs.full, manifest: readBakeManifest(bakedCacheDir, s.revs.full) };
      writeIndexHtml(s.snapClient, s.distDir, s.revs, true, s.latestBaked);
      const sec = ((performance.now() - t0) / 1000).toFixed(1);
      console.log(`[dev:test] Snapshot baked in ${sec}s — reloads & ?pos= checks now load in ~1.5s!`);
    } else if (code !== null) {
      console.warn(`[dev:test] Background snapshot bake exited with code ${code}; procedural mode remains active.`);
    }
  });
  child.on("error", () => {
    if (activeBakeWorker === child) activeBakeWorker = undefined;
  });
}

async function prepareSnapshot() {
  const t0 = performance.now();
  cleanLegacyDevCache();
  rmSync(snapshotDir, { recursive: true, force: true });
  mkdirSync(join(snapshotDir, "client"), { recursive: true });
  mkdirSync(join(snapshotDir, "tools"), { recursive: true });

  cpSync(join(clientDir, "src"), join(snapshotDir, "client", "src"), { recursive: true });
  cpSync(join(clientDir, "index.html"), join(snapshotDir, "client", "index.html"));
  cpSync(join(clientDir, "public"), join(snapshotDir, "client", "public"), { recursive: true });
  cpSync(join(repoRoot, "shared"), join(snapshotDir, "shared"), { recursive: true });
  cpSync(join(repoRoot, "package-lock.json"), join(snapshotDir, "package-lock.json"));
  if (existsSync(join(repoRoot, "README.md"))) {
    cpSync(join(repoRoot, "README.md"), join(snapshotDir, "README.md"));
  }
  cpSync(join(repoRoot, "tools", "bake-campus.mjs"), join(snapshotDir, "tools", "bake-campus.mjs"));
  if (existsSync(join(repoRoot, "tools", "bake-tile-worker.mjs"))) {
    cpSync(join(repoRoot, "tools", "bake-tile-worker.mjs"), join(snapshotDir, "tools", "bake-tile-worker.mjs"));
  }

  const snapClient = join(snapshotDir, "client");
  const snapShared = join(snapshotDir, "shared", "index.ts");
  const distDir = join(snapshotDir, "dist");
  const assetsDir = join(distDir, "assets");
  mkdirSync(join(distDir, "src"), { recursive: true });
  mkdirSync(assetsDir, { recursive: true });

  const revs = computeRevisions(snapClient);
  const exactBaked = isBakeReady(bakedCacheDir, revs.full);
  const latestBaked = latestReadyBake(bakedCacheDir);

  // Freeze verification status from the snapshot's README.md and a*Site.ts files.
  const readmeText = existsSync(join(snapshotDir, "README.md"))
    ? readFileSync(join(snapshotDir, "README.md"), "utf8") : "";
  const startedSites = readdirSync(join(snapClient, "src"))
    .filter(f => /^a.*Site\.ts$/i.test(f))
    .map(f => f.slice(0, 3).toUpperCase());
  const tickedSites = [...readmeText.matchAll(/^- \[x\] \*\*(A\d\d)/gim)].map(m => m[1].toUpperCase());
  const frozenZoneStatus = `
    const started = ${JSON.stringify(startedSites)};
    const ticked = ${JSON.stringify(tickedSites)};
    export const zoneStatus = new Map([
      ...started.map(id => [id, "active"]),
      ...ticked.map(id => [id, "done"]),
    ]);
  `;

  const commonDefine = {
    "import.meta.env.MODE": '"test"',
    "import.meta.env.DEV": "true",
    "import.meta.env.PROD": "false",
  };

  const sharedPlugin = {
    name: "snapshot-virtuals",
    setup(b) {
      b.onResolve({ filter: /^@wc\/shared$/ }, () => ({ path: snapShared }));
      b.onLoad({ filter: /[\\/]src[\\/]zoneStatus\.ts$/ }, () => ({
        contents: frozenZoneStatus,
        loader: "ts",
      }));
      b.onLoad({ filter: /[\\/]src[\\/]main\.ts$/ }, (args) => {
        const src = readFileSync(args.path, "utf8")
          .replace('"__CAMPUS_REVISION__"', JSON.stringify(revs.full))
          .replace('"__TERRAIN_REVISION__"', JSON.stringify(revs.terrain))
          .replace('"__PAVING_REVISION__"', JSON.stringify(revs.paving));
        return { contents: src, loader: "ts" };
      });
      b.onLoad({ filter: /[\\/]src[\\/]campusStream\.ts$/ }, (args) => {
        const src = readFileSync(args.path, "utf8")
          .replace("./tileWorker.ts", "./tileWorker.js");
        return { contents: src, loader: "ts" };
      });
      b.onLoad({ filter: /[\\/]src[\\/]procedural\.ts$/ }, (args) => {
        const src = readFileSync(args.path, "utf8")
          .replace("./paths.worker.ts", "./paths.worker.js");
        return { contents: src, loader: "ts" };
      });
    },
  };

  // Bundle main app (with code-split procedural & zoneStatus chunks) + both Web Workers in parallel.
  await Promise.all([
    build({
      entryPoints: { main: join(snapClient, "src", "main.ts") },
      outdir: assetsDir,
      bundle: true,
      splitting: true,
      format: "esm",
      target: "es2022",
      define: commonDefine,
      plugins: [sharedPlugin],
    }),
    build({
      entryPoints: [join(snapClient, "src", "tileWorker.ts")],
      outfile: join(assetsDir, "tileWorker.js"),
      bundle: true,
      format: "esm",
      target: "es2022",
      define: commonDefine,
      plugins: [sharedPlugin],
    }),
    build({
      entryPoints: [join(snapClient, "src", "paths.worker.ts")],
      outfile: join(assetsDir, "paths.worker.js"),
      bundle: true,
      format: "esm",
      target: "es2022",
      define: commonDefine,
      plugins: [sharedPlugin],
    }),
  ]);

  cpSync(join(snapClient, "src", "style.css"), join(distDir, "src", "style.css"));
  cpSync(join(snapClient, "src", "posters.css"), join(distDir, "src", "posters.css"));
  writeIndexHtml(snapClient, distDir, revs, exactBaked, latestBaked);

  const bootMs = Math.round(performance.now() - t0);
  const gradeCached = existsSync(join(devCacheDir, gradeFileName(revs.terrain)));
  const pavingCached = existsSync(join(devCacheDir, pavingFileName(revs.paving)));

  console.log("");
  console.log(`  Waterloo Campus test server (closed snapshot) ready in ${bootMs} ms`);
  console.log(`  ➜  Local:        http://localhost:${PORT}/`);
  if (exactBaked) {
    console.log(`  ➜  Mode:         Exact baked match (${revs.full.slice(0, 12)})`);
  } else {
    console.log(`  ➜  Mode:         Unbaked snapshot (terrain ${revs.terrain.slice(0, 12)} ${gradeCached ? "[cached]" : "[warming]"}, paving ${revs.paving.slice(0, 12)} ${pavingCached ? "[cached]" : "[cold]"})`);
    if (latestBaked) {
      console.log(`  ➜  Last baked:   http://localhost:${PORT}/?baked=latest (${latestBaked.id.slice(0, 12)})`);
    }
  }
  console.log("  ➜  Isolation:    Active workspace edits will NOT affect this server. Restart npm run dev:test to load new edits.");
  console.log("");

  state = { revs, exactBaked, latestBaked, snapClient, distDir, publicDir: join(snapClient, "public") };

  // Pre-warm terrain grade & schedule background snapshot bake without fighting an active first browser load.
  if (!exactBaked) {
    if (gradeCached && pavingCached) {
      // Landmark/UI-only edit: both heavy caches exist, so background baking the exact snapshot takes ~12s!
      idleBakeTimer = setTimeout(() => startBackgroundBake(state), 1500);
      idleBakeTimer.unref();
    } else if (!gradeCached) {
      startGradeWorker(revs.terrain).then(() => {
        if (!browserRequestedProcedural) {
          idleBakeTimer = setTimeout(() => startBackgroundBake(state), 2000);
          idleBakeTimer.unref();
        }
      }).catch(() => {});
    } else {
      // Grade cached, paving cold: wait briefly for a browser load to compute paving, otherwise bake in background.
      idleBakeTimer = setTimeout(() => {
        if (!browserRequestedProcedural) startBackgroundBake(state);
      }, 4000);
      idleBakeTimer.unref();
    }
  }
  return state;
}

let readyPromise;

const handleRequest = async (req, res) => {
  try {
    const s = state ?? await readyPromise;
    const url = new URL(req.url || "/", `http://localhost:${PORT}`);
    const pathname = url.pathname;

    // 1. Disk-backed terrain grade + ground mesh binary cache (pre-warmed in Node)
    if (pathname === "/@campus/dev-grade" && (req.method === "GET" || req.method === "HEAD")) {
      const rev = url.searchParams.get("rev") || "";
      if (!VALID_REV.test(rev) || rev !== s.revs.terrain) {
        res.writeHead(404);
        res.end();
        return;
      }
      browserRequestedProcedural = true;
      try {
        const gradeFile = await startGradeWorker(rev);
        if (!streamFile(req, res, gradeFile, "no-store")) {
          res.writeHead(404);
          res.end();
        }
      } catch {
        res.writeHead(503);
        res.end();
      }
      return;
    }

    // 2. Disk-backed finished PathGeometry binary cache (skips both roads.plan AND roads.finish!)
    if (pathname === "/@campus/dev-paving") {
      const rev = url.searchParams.get("rev") || "";
      if (!VALID_REV.test(rev) || rev !== s.revs.paving) {
        res.writeHead(404);
        res.end();
        return;
      }
      const fileName = pavingFileName(rev);
      const target = join(devCacheDir, fileName);
      if (req.method === "GET" || req.method === "HEAD") {
        if (!streamFile(req, res, target, "no-store")) {
          res.writeHead(404);
          res.end();
        }
        return;
      }
      if (req.method === "POST") {
        mkdirSync(devCacheDir, { recursive: true });
        const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
        const ws = createWriteStream(tmp);
        req.pipe(ws);
        ws.on("finish", () => {
          try {
            renameSync(tmp, target);
            pruneDevCache("paving-v3-", fileName, 1);
            // Once paving is cached, bake the exact snapshot in the background so all future reloads take ~1.5s.
            if (!s.exactBaked) startBackgroundBake(s);
          } catch {
            try { rmSync(tmp, { force: true }); } catch {}
          }
          res.writeHead(204);
          res.end();
        });
        ws.on("error", () => {
          try { rmSync(tmp, { force: true }); } catch {}
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
        return;
      }
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405);
      res.end();
      return;
    }

    // 3. Immutable baked tiles (`/.vite/baked/<id>/...`)
    if (pathname.startsWith("/.vite/baked/")) {
      const rel = pathname.slice("/.vite/baked/".length);
      const file = safeFile(bakedCacheDir, rel);
      if (file && streamFile(req, res, file, "public, max-age=31536000, immutable")) return;
      res.writeHead(404);
      res.end();
      return;
    }

    // 4. Snapshot HTML + bundled assets + CSS
    if (pathname === "/" || pathname === "/index.html") {
      if (streamFile(req, res, join(s.distDir, "index.html"), "no-store")) return;
    }
    const distFile = safeFile(s.distDir, pathname);
    if (distFile && streamFile(req, res, distFile, "no-store")) return;

    // 5. Snapshot public assets (`/data/*`, `/loading/*`, etc.)
    const pubFile = safeFile(s.publicDir, pathname);
    if (pubFile && streamFile(req, res, pubFile, "no-store")) return;

    res.writeHead(404);
    res.end("Not found");
  } catch (err) {
    console.error("[dev:test] Request error:", err);
    if (!res.headersSent) res.writeHead(500);
    res.end("Internal server error");
  }
};

// Find the first port (starting at BASE_PORT) that is free on BOTH 127.0.0.1 and ::1
// so another server on IPv4 or IPv6 never silently shadows `localhost:<port>`.
function listenOne(port, host) {
  return new Promise((resolveListen, rejectListen) => {
    const s = createServer(handleRequest);
    const onErr = (err) => { s.close(); rejectListen(err); };
    s.once("error", onErr);
    s.listen(port, host, () => {
      s.off("error", onErr);
      resolveListen(s);
    });
  });
}

let server;
let serverV6;

async function startServers() {
  for (let candidate = BASE_PORT; candidate < BASE_PORT + 50; candidate++) {
    let v4;
    try {
      v4 = await listenOne(candidate, "127.0.0.1");
    } catch (err) {
      if (err && err.code === "EADDRINUSE") continue;
      throw err;
    }
    let v6;
    try {
      v6 = await listenOne(candidate, "::1");
    } catch (err) {
      if (err && err.code === "EADDRINUSE") {
        await new Promise(r => v4.close(() => r()));
        continue;
      }
      // IPv6 loopback unavailable on this host — IPv4 bind alone is fine.
      v6 = undefined;
    }
    PORT = candidate;
    snapshotDir = join(clientDir, ".vite", PORT === 5175 ? "test-snapshot" : `test-snapshot-${PORT}`);
    server = v4;
    serverV6 = v6;
    if (PORT !== BASE_PORT) {
      console.log(`[dev:test] Port ${BASE_PORT} is busy; using http://localhost:${PORT}/ instead.`);
    }
    readyPromise = prepareSnapshot().catch((err) => {
      console.error("[dev:test] Failed to build snapshot:", err);
      server?.close();
      serverV6?.close();
      process.exit(1);
    });
    return;
  }
  throw new Error(`No free port found between ${BASE_PORT} and ${BASE_PORT + 49}`);
}

startServers().catch((err) => {
  console.error("[dev:test] Server failed to start:", err);
  process.exit(1);
});

function shutdown() {
  if (idleBakeTimer) clearTimeout(idleBakeTimer);
  try { activeGradeWorker?.kill(); } catch {}
  try { activeBakeWorker?.kill(); } catch {}
  serverV6?.close();
  server?.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 500).unref();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
