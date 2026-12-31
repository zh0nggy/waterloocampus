// `npm run verify`: one run of tools/verify_scene.ts at a time on this computer, shared by every chat.
// - A finished result for exactly the same files is reused.
// - Otherwise a chat waits for the run in progress. The next run checks the files as they are when it starts,
//   so it covers every chat that was waiting, and each of them gets its result.
// - A run checks a frozen copy of the files, so edits made meanwhile can't mix into it.
// - Every area is reported, also after another one fails.
//
//   npm run verify              share a result where possible
//   npm run verify -- --fresh   run again even if these files already have a result
import { createHash } from "node:crypto";
import {
  cpSync, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { connect, createServer } from "node:net";
import { createRequire } from "node:module";
import { tmpdir, userInfo } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const shared = join(tmpdir(), "waterloocampus-verify");
const results = join(shared, "results");
const KEEP = 20;
const HEAP_MB = 8192;
// The system frees a pipe when its process ends, however it ends, so a stopped run never blocks the next one.
const user = userInfo().username.replace(/[^\w-]/g, "_");
const LOCK = process.platform === "win32" ? `\\\\.\\pipe\\waterloocampus-verify-${user}` : join(shared, "lock.sock");

const fresh = process.argv.includes("--fresh");
const sleep = (ms) => new Promise(done => setTimeout(done, ms));
const clock = (ms) => new Date(ms).toLocaleTimeString("en-CA", { hour12: false });
const say = (text) => console.log(`[verify] ${text}`);

/** Everything a run reads: the sources, the data, the checks and the package versions. Not the styles or the models. */
function inputs(base) {
  const files = ["package-lock.json"];
  for (const dir of ["client/src", "client/public/data", "shared"]) {
    for (const name of readdirSync(join(base, dir), { recursive: true })) {
      const file = `${dir}/${name.replaceAll("\\", "/")}`;
      if (/\.(ts|json|bin)$/.test(name) && !file.includes("node_modules/") && statSync(join(base, file)).isFile()) files.push(file);
    }
  }
  for (const name of readdirSync(join(base, "tools"))) if (name.endsWith(".ts")) files.push(`tools/${name}`);
  return files.sort();
}

function revision(base) {
  const hash = createHash("sha256");
  for (const file of inputs(base)) {
    const data = readFileSync(join(base, file));
    hash.update(`${file}\0${data.length}\0`).update(data);
  }
  return hash.digest("hex").slice(0, 16);
}

/** Another chat can save or delete a file while the files are read. */
async function settled(read) {
  for (let attempt = 1; ; attempt++) {
    try { return read(); } catch (e) {
      if (attempt === 5) throw e;
      await sleep(500);
    }
  }
}

/** Copy the files, again if one was saved during the copy. */
async function freeze(dir) {
  for (let attempt = 1; ; attempt++) {
    const at = Date.now();
    const rev = await settled(() => {
      rmSync(dir, { recursive: true, force: true });
      for (const file of inputs(root)) cpSync(join(root, file), join(dir, file));
      return revision(dir);
    });
    if (attempt === 5 || await settled(() => revision(root)) === rev) return { rev, at };
    await sleep(1000);
  }
}

function records() {
  if (!existsSync(results)) return [];
  return readdirSync(results).filter(f => f.endsWith(".json")).flatMap(f => {
    try { return [JSON.parse(readFileSync(join(results, f), "utf8"))]; } catch { return []; }
  }).sort((a, b) => b.at - a.at);
}

/** Take the lock and return its release, or return undefined while another run holds it. */
function takeLock(status) {
  return new Promise((done, fail) => {
    const waiting = new Set();
    const server = createServer(socket => {
      waiting.add(socket);
      socket.on("error", () => {});
      socket.on("close", () => waiting.delete(socket));
      socket.write(`${JSON.stringify(status)}\n`);
    });
    server.once("error", e => e.code === "EADDRINUSE" || e.code === "EACCES" ? done(undefined) : fail(e));
    server.listen(LOCK, () => done(() => {
      server.close();
      for (const socket of waiting) socket.destroy();
    }));
  });
}

/** Stay connected to the run in progress until it ends. */
function waitForRun(onStatus) {
  return new Promise(done => {
    let text = "";
    const socket = connect(LOCK);
    socket.on("data", chunk => {
      text += chunk;
      if (text.includes("\n")) { onStatus(JSON.parse(text.split("\n")[0])); text = ""; }
    });
    socket.on("error", e => {
      if (e.code === "ECONNREFUSED" && process.platform !== "win32") rmSync(LOCK, { force: true });
    });
    socket.on("close", () => setTimeout(done, 300));
  });
}

async function run() {
  // Only one run has the lock, so any other copy here was left by a run that was stopped.
  for (const name of existsSync(shared) ? readdirSync(shared) : []) {
    if (name.startsWith("copy-")) rmSync(join(shared, name), { recursive: true, force: true });
  }
  for (const name of existsSync(results) ? readdirSync(results) : []) {
    if (name.endsWith(".log") && !existsSync(join(results, name.replace(/log$/, "json")))) rmSync(join(results, name), { force: true });
  }
  const dir = join(shared, `copy-${process.pid}`);
  const { rev, at } = await freeze(dir);
  const known = !fresh && records().find(r => r.rev === rev);
  if (known) { rmSync(dir, { recursive: true, force: true }); return known; }

  const bundle = join(dir, "tools", ".verify_scene.mjs"), resultFile = join(dir, "result.json");
  const log = join(results, `${rev}.log`);
  mkdirSync(results, { recursive: true });
  say(`Checking the whole campus as of ${clock(at)} (files ${rev}). Full log: ${log}`);
  try {
    const { build } = createRequire(join(root, "package.json"))("esbuild");
    await build({
      entryPoints: [join(dir, "tools", "verify_scene.ts")], outfile: bundle, absWorkingDir: dir,
      bundle: true, platform: "node", format: "esm", logLevel: "warning",
      nodePaths: [join(root, "node_modules"), join(root, "client", "node_modules")],
      // The workspace link in node_modules points at the live files.
      alias: { "@wc/shared": join(dir, "shared") },
    });
    // A worker rather than a child process: if this process is stopped, the run stops with it.
    process.chdir(dir);
    const out = createWriteStream(log);
    const code = await new Promise((done, fail) => {
      const worker = new Worker(bundle, {
        stdout: true, stderr: true, resourceLimits: { maxOldGenerationSizeMb: HEAP_MB },
        env: { ...process.env, VERIFY_RESULT: resultFile },
      });
      worker.stdout.pipe(out, { end: false });
      worker.stderr.pipe(out, { end: false });
      worker.once("error", fail);
      worker.once("exit", done);
    });
    await new Promise(done => out.end(done));
    if (!existsSync(resultFile)) throw new Error(`The run ended with code ${code} and no result. See ${log}`);
    const record = { rev, root, at, end: Date.now(), log, ...JSON.parse(readFileSync(resultFile, "utf8")) };
    const file = join(results, `${rev}.json`);
    writeFileSync(`${file}.tmp`, JSON.stringify(record, null, 1));
    renameSync(`${file}.tmp`, file);
    for (const old of records().slice(KEEP)) {
      for (const ext of ["json", "log"]) rmSync(join(results, `${old.rev}.${ext}`), { force: true });
    }
    return record;
  } finally {
    process.chdir(root);
    rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

function report(record) {
  console.log("\nResults by area:");
  for (const r of record.areas) {
    console.log(`  ${r.ok ? "passed" : "FAILED"}  ${r.name} (${Math.round(r.seconds ?? 0)} s)${r.error ? `\n          ${r.error.replaceAll("\n", "\n          ")}` : ""}`);
  }
  console.log(`\nChecked the files as of ${clock(record.at)} (${record.rev}) in ${Math.round((record.end - record.at) / 1000)} s.`);
  console.log(`Full log with advisories: ${record.log}`);
  console.log(record.passed ? "\nVERIFICATION PASSED." : "\nVERIFICATION FAILED.");
  process.exitCode = record.passed ? 0 : 1;
}

async function main() {
  const asked = Date.now();
  const wanted = await settled(() => revision(root));
  // A run that began after this request covers it, even if another chat saved more in between.
  const covers = (r) => (r.rev === wanted && (!fresh || r.at >= asked)) || (r.root === root && r.at >= asked);
  for (let told; ;) {
    const done = records().find(covers);
    if (done) {
      say("Using the result of a run shared with the other chats.");
      return report(done);
    }
    const release = await takeLock({ pid: process.pid, root, since: Date.now() });
    if (release) {
      // The run that just ended may have left its result between the check and the lock.
      try { return report(records().find(covers) ?? await run()); } finally { release(); }
    }
    await waitForRun(status => {
      if (told === status.pid) return;
      told = status.pid;
      say(`Another verify has been running since ${clock(status.since)}. Waiting for it instead of starting a second one.`);
    });
  }
}

main().catch(e => {
  console.error(e);
  console.log("\nVERIFICATION FAILED: the run could not finish, so no area has a result.");
  process.exitCode = 1;
});
