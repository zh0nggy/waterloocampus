// Bundled in memory from the checkout root by inventory.py. Mirror the local
// loader and building pipeline, including adjustments made after world.json.
import fs from "node:fs";
import * as THREE from "three";
import { buildScene, loadWorld } from "./client/src/world";
import { Terrain } from "./client/src/terrain";
import { adjustParkingLotsForSidewalks, connectParkingLotsToRoads, pathHalfWidth, PATH_KIND_BIT, MASK_ANY_ROAD, PavementIndex } from "./client/src/pavement";
import { SERVICE_APRONS, CMH_PLAZA } from "./client/src/landmarks/uwp";
import { platformBays, platformEdge, tprToEN } from "./client/src/transitPlaza";
import { e7Court } from "./client/src/a02Access";

globalThis.fetch = async url => new Response(fs.readFileSync("client/public" + url));
console.log = console.error; // Keep project diagnostics out of the JSON stream.
const world = await loadWorld("/data/world.json");
const survey = JSON.parse(process.argv[2]);
const parking = connectParkingLotsToRoads(adjustParkingLotsForSidewalks(world.parking ?? [], world.paths), world.paths);
// buildScene applies adjustments itself. Only the probe index needs the finished lots.
const probes = survey && await probe(survey, new PavementIndex(world.paths.filter(p => !p.bridge), parking));
world.parking = parking;
for (const p of world.paths) p.half_width_m = pathHalfWidth(p);
// Include separate hand-built paving even when it has no centreline.
// Add equivalent rings here when other builders expose them.
world.pads = [
  ...SERVICE_APRONS.map((footprint, i) => ({ id: "SERVICE_APRONS/" + i, footprint })),
  { id: "CMH_PLAZA", footprint: CMH_PLAZA },
  { id: "e7Court", footprint: e7Court },
  ...platformBays.map(({ u0, u1, side }, i) => ({
    id: "TransitPlaza/" + i,
    footprint: [tprToEN(u0, side * 3.85), tprToEN(u1, side * 3.85),
      tprToEN(u1, side * platformEdge), tprToEN(u0, side * platformEdge)],
  })),
];
process.stdout.write(JSON.stringify(probes ?? world));

async function probe({ core, extent, roads }, pavement) {
  // As in tools/verify_scene.ts, only the geometry is needed in Node.
  globalThis.document = { createElement: () => ({ width: 256, height: 256,
    getContext: () => new Proxy({}, { get: (_, key) => key === "createLinearGradient"
      ? () => ({ addColorStop() {} }) : () => {} }) }) };
  const terrain = await Terrain.load();
  const scene = new THREE.Scene();
  buildScene(scene, world, terrain, 1);
  scene.updateMatrixWorld(true);

  const buckets = new Map();
  const key = (e, n) => Math.floor(e) + "/" + Math.floor(n);
  const roadSamples = Object.fromEntries(roads.map(([path, segment]) => [path + "/" + segment, 0]));
  function contains(outline, e, n) {
    let inside = false;
    for (let i = 1; i < outline.length; i++) {
      const [x, y] = outline[i - 1], [u, v] = outline[i];
      if ((y > n) !== (v > n) && e < x + (u - x) * (n - y) / (v - y)) inside = !inside;
    }
    return inside;
  }
  function add(e, n, sample, roadKey = null) {
    if (roadKey !== null) roadSamples[roadKey]++;
    else if (!contains(extent, e, n)) return;
    const k = key(e, n);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push({ e, n, ...sample, outside_core: !contains(core, e, n),
      lot: pavement.parkingIdAt(e, n), top: -Infinity, materials: new Set() });
  }

  const stationLevel = terrain.surfaceHeightAt(...tprToEN(45, 0));
  for (const [bay, { u0, u1, side }] of platformBays.entries()) {
    const count = Math.ceil(u1 - u0);
    for (let j = 0; j <= count; j++) {
      const u = u0 + 0.03 + (u1 - u0 - 0.06) * j / count;
      for (const v of [4.4, 6.5, 8.5, platformEdge - 0.03]) {
        add(...tprToEN(u, side * v), { kind: "platform", bay });
      }
    }
  }
  for (const [path, p] of world.paths.entries()) {
    if (p.bridge) continue;
    const half = p.kind === "crossing" ? 1 : pathHalfWidth(p);
    const offset = 0.75 * half;
    const edge = Math.max(0, half - 0.05);
    for (let segment = 0; segment + 1 < p.points.length; segment++) {
      const id = path + "/" + segment;
      const roadKey = Object.hasOwn(roadSamples, id) ? id : null;
      const offsets = roadKey ? [-edge, -offset, 0, offset, edge] : [-offset, 0, offset];
      const [x, y] = p.points[segment], [u, v] = p.points[segment + 1];
      const len = Math.hypot(u - x, v - y);
      if (len < 0.08) continue;
      const count = Math.ceil(len);
      for (let j = 0; j < count; j++) {
        const t = (j + 0.5) / count;
        for (const d of offsets) {
          add(x + (u - x) * t - (v - y) * d / len, y + (v - y) * t + (u - x) * d / len,
              { path, segment, kind: p.kind }, roadKey);
        }
      }
    }
  }

  // Keep paint and borders out of the surface test. Use the current palette
  // for joint and concrete identification, and report unexpected colours.
  const concrete = new Set([0xd9d5cb, 0xe2e0d9]);
  function triangles(select, visit) {
    const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), color = new THREE.Color();
    scene.traverse(obj => {
      if (!obj.isMesh || !select(obj.name)) return;
      const { index, attributes: { position, color: rgb } } = obj.geometry;
      const vertex = (v, i) => v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(obj.matrixWorld);
      for (let i = 0; i + 2 < (index?.count ?? position.count); i += 3) {
        vertex(a, i); vertex(b, i + 1); vertex(c, i + 2);
        const hex = rgb && color.fromBufferAttribute(rgb, index ? index.getX(i) : i).getHex();
        visit(a, b, c, obj.name, hex);
      }
    });
  }
  triangles(name => name === "paths-markings", (a, b, c, name, hex) => {
    const kind = hex === 0xbdb9b0 ? "joint" : "pathPaint";
    // Test near all three corners too. Partial overhang survives a centre-only mask.
    const e = (a.x + b.x + c.x) / 3, n = -(a.z + b.z + c.z) / 3;
    add(e, n, { kind });
    for (const v of [a, b, c]) add(0.98 * v.x + 0.02 * e, -0.98 * v.z + 0.02 * n, { kind });
  });
  triangles(name => name === "paths-surfaces" || name === "campus-parking-lots" || name.endsWith("-asphalt") || name === "terminus-roof",
    (a, b, c, name, hex) => {
      const dx = b.x - a.x, dn = a.z - b.z, ux = c.x - a.x, un = a.z - c.z;
      const det = dx * un - ux * dn;
      if (det <= 1e-9) return;
      const surface = name !== "paths-surfaces" ? name : concrete.has(hex) ? "concrete" : "#" + hex?.toString(16);
      for (let x = Math.floor(Math.min(a.x, b.x, c.x)); x <= Math.max(a.x, b.x, c.x); x++) {
        for (let y = Math.floor(-Math.max(a.z, b.z, c.z)); y <= -Math.min(a.z, b.z, c.z); y++) {
          const samples = buckets.get(key(x, y));
          if (!samples) continue;
          for (const q of samples) {
            const s = ((q.e - a.x) * un - (q.n + a.z) * ux) / det;
            const t = ((q.n + a.z) * dx - (q.e - a.x) * dn) / det;
            if (s < -1e-6 || t < -1e-6 || s + t > 1.000001) continue;
            const h = a.y + s * (b.y - a.y) + t * (c.y - a.y);
            // A canopy can occupy the lane even when the ground material is correct.
            if (name === "terminus-roof") {
              if (q.kind === "cycleway" && h > terrain.surfaceHeightAt(q.e, q.n)) q.shelter = true;
              continue;
            }
            if (h > q.top + 0.0001) q.materials.clear();
            if (h >= q.top - 0.0001) q.materials.add(surface);
            q.top = Math.max(h, q.top);
          }
        }
      }
    });

  // Rounded distance masks extend past a squared-off lane end. Check
  // the actual width beside the segment, including the last few cm.
  function onCycleTrack(e, n) {
    const track = pavement.nearestPathMask(e, n, PATH_KIND_BIT.cycleway, 6);
    return track && !track.beyondEnd && track.dist < track.halfW;
  }
  const counts = {}, issues = [];
  for (const samples of buckets.values()) for (const q of samples) {
    const { path, segment, kind, e, n, lot, materials, top } = q;
    const stats = counts[kind] ??= { samples: 0, outside_core: 0, in_lot: 0, missing: 0, height: 0, material: 0, lotPaint: 0, shelter: 0 };
    stats.samples++;
    if (q.outside_core) stats.outside_core++;
    if (lot) stats.in_lot++;
    const flags = [];
    if (kind === "platform") {
      stats.level ??= 0;
      if (Number.isFinite(top) && Math.abs(top - stationLevel) > 0.005) flags.push("level");
    }
    if (lot && (kind === "joint" || kind === "pathPaint")) flags.push("lotPaint");
    if (q.shelter) flags.push("shelter");
    const delta = top - terrain.surfaceHeightAt(e, n);
    if (!Number.isFinite(top)) flags.push("missing");
    else {
      if (!Number.isFinite(delta) || Math.abs(delta) > 0.005) flags.push("height");
      if (lot) {
        const [surface] = materials;
        if (materials.size !== 1 || !(surface === "campus-parking-lots" || surface?.endsWith("-asphalt"))) flags.push("material");
      } else if (["sidewalk", "crossing", "cycleway", "footway"].includes(kind) &&
                 !pavement.inPathMask(e, n, MASK_ANY_ROAD) &&
                 onCycleTrack(e, n)) {
        if (materials.size !== 1 || !materials.has("#5d666c")) flags.push("material");
      } else if ((kind === "joint" || kind === "sidewalk" || kind === "platform") &&
                 (materials.size !== 1 || !materials.has("concrete"))) flags.push("material");
    }
    for (const flag of flags) stats[flag]++;
    if (flags.length) issues.push({ path, segment, kind, bay: q.bay, e, n, lot, outside_core: q.outside_core,
      level_delta_m: kind === "platform" ? top - stationLevel : undefined, flags, surfaces: [...materials], delta_m: delta });
  }
  return { counts, issues, roadSamples };
}
