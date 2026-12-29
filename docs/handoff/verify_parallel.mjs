// Runs tools/verify_scene.ts in independent groups. Same source, same checks; each process builds the scene once.
// node shard.mjs <root> <outdir> [maxParallel] [only,groups]
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process"; import { createRequire } from "node:module";
const [root, out, max = "4", only] = process.argv.slice(2), require = createRequire(root + "/package.json"), esbuild = require("esbuild");
let src = fs.readFileSync(root + "/tools/verify_scene.ts", "utf8");
const from = src.indexOf("async function main()"), split = src.indexOf("  const probes = districtProbes(world, terrain);", from);
if (from < 0 || split < 0) throw new Error("layout changed");
let head = src.slice(from, split); const names = [];
head = head.replace(/^  (check\w+)\(([^\n]*)\);$/gm, (_, name, args) => { names.push(name); return `  if (__run("${name}")) { const t = performance.now(); ${name}(${args}); console.log("[time] ${name} " + ((performance.now() - t) / 1000).toFixed(1) + "s"); }`; });
src = src.slice(0, from) + `const __set = new Set((process.env.SHARD ?? "").split(",")), __run = (n: string) => __set.has(n);\n` + head + `  if (!__run("final")) { console.log("VERIFICATION PASSED."); return; }\n` + src.slice(split);
const groups = process.env.GROUPS ? JSON.parse(process.env.GROUPS) : [
  ["checkTerrainSnapshot", "checkExplorer", "checkFinishedGrade", "checkResidences"],
  ["checkPlazaGrade", "checkLotsAndCrossings", "checkPlazaBuildings"],
  ["checkEastCampusGround", "checkEastCampusFacades", "checkParkedBuses", "checkWcri"],
  ["checkColumbiaNorth"], ["checkLesterAlbert"], ["checkBataviaAlbert"],
  ["checkPhillipLester", "checkPhillipNorth"], ["checkTransport"], ["final"]];
const missing = names.filter(n => !groups.flat().includes(n)); if (missing.length) groups.push(missing);
const file = path.join(out, "verify_shard.mjs");
esbuild.buildSync({ stdin: { contents: src, resolveDir: root + "/tools", loader: "ts", sourcefile: "verify_scene.ts" }, bundle: true, platform: "node", format: "esm", outfile: file });
const jobs = groups.filter(g => !only || g.some(n => only.split(",").includes(n))), t0 = Date.now(); let bad = 0, next = 0;
await Promise.all(Array.from({ length: +max }, async () => { while (next < jobs.length) { const g = jobs[next++], t = Date.now(); await new Promise(done => {
  const p = spawn(process.execPath, ["--max-old-space-size=8192", file], { cwd: root, env: { ...process.env, SHARD: g.join(",") } }); let text = ""; p.stdout.on("data", d => text += d); p.stderr.on("data", d => text += d);
  p.on("close", code => { fs.writeFileSync(path.join(out, `shard_${g[0]}.log`), text); if (code) bad++; console.log(`--- ${g.join("+")} exit ${code} ${((Date.now() - t) / 1000).toFixed(0)}s\n` + (code ? text.slice(-3500) : text.split("\n").filter(l => /time|A09/.test(l)).join("\n"))); done(); }); }); } }));
console.log(`${bad ? bad + " groups FAILED" : "ALL GROUPS PASSED"} of ${jobs.length} in ${((Date.now() - t0) / 1000).toFixed(0)}s (checks: ${names.length} + final)`); process.exit(bad ? 1 : 0);
