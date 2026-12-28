// Worker thread for tools/bake-campus.mjs:
// Simplifies over-tessellated terrain/paving batches with strict sub-1.5mm boundary-locked QEM,
// encodes all geometry & per-tile navigation blocks using the shared v2 codec, and writes gzip-9 .bin tiles.
import { parentPort, workerData } from "node:worker_threads";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";

const { outputDir, codecPath } = workerData;
const { BlockWriter } = await import(pathToFileURL(codecPath).href);

const SIMPLIFY_NAMES = new Set([
  "terrain-campus",
  "paths-surfaces",
  "paths-curbs",
  "paths-millar-sides",
  "paths-markings",
  "campus-parking-lots",
]);

/**
 * Re-weld vertices with quantized attribute tolerance for hyper-tessellated paving/terrain batches
 * so adjacent flat wall/turf quads whose normals differed by float noise share edges cleanly.
 */
function weldQuantized(pos, norm, col, uv, idx) {
  const nv = pos.length / 3;
  const nt = idx.length / 3;
  const buckets = new Map();
  const remap = new Uint32Array(nv);
  const keep = new Uint32Array(nv);
  let outN = 0;

  for (let i = 0; i < nv; i++) {
    const qx = Math.round(pos[i * 3] * 4000);
    const qy = Math.round(pos[i * 3 + 1] * 4000);
    const qz = Math.round(pos[i * 3 + 2] * 4000);
    // Bucket by 0.25 mm quantized 3D position.
    const key = `${qx},${qy},${qz}`;
    let list = buckets.get(key);
    let found = -1;
    if (list) {
      for (let k = 0; k < list.length; k++) {
        const j = keep[list[k]];
        if (norm) {
          const dot = norm[i * 3] * norm[j * 3] + norm[i * 3 + 1] * norm[j * 3 + 1] + norm[i * 3 + 2] * norm[j * 3 + 2];
          if (dot < 0.9985) continue;
        }
        if (col) {
          if (
            Math.abs(col[i * 3] - col[j * 3]) > 0.004 ||
            Math.abs(col[i * 3 + 1] - col[j * 3 + 1]) > 0.004 ||
            Math.abs(col[i * 3 + 2] - col[j * 3 + 2]) > 0.004
          ) continue;
        }
        if (uv) {
          if (Math.abs(uv[i * 2] - uv[j * 2]) > 0.002 || Math.abs(uv[i * 2 + 1] - uv[j * 2 + 1]) > 0.002) continue;
        }
        found = list[k];
        break;
      }
    }
    if (found >= 0) {
      remap[i] = found;
    } else {
      const id = outN++;
      keep[id] = i;
      remap[i] = id;
      if (list) list.push(id);
      else buckets.set(key, [id]);
    }
  }

  if (outN === nv) return { pos, norm, col, uv, idx };

  const outIdx = new Uint32Array(nt * 3);
  let ptr = 0;
  for (let t = 0; t < nt; t++) {
    const a = remap[idx[t * 3]], b = remap[idx[t * 3 + 1]], c = remap[idx[t * 3 + 2]];
    if (a === b || b === c || c === a) continue;
    outIdx[ptr++] = a; outIdx[ptr++] = b; outIdx[ptr++] = c;
  }
  const outPos = new Float32Array(outN * 3);
  const outNorm = norm ? new Float32Array(outN * 3) : null;
  const outCol = col ? new Float32Array(outN * 3) : null;
  const outUv = uv ? new Float32Array(outN * 2) : null;
  for (let i = 0; i < outN; i++) {
    const v = keep[i];
    outPos[i * 3] = pos[v * 3]; outPos[i * 3 + 1] = pos[v * 3 + 1]; outPos[i * 3 + 2] = pos[v * 3 + 2];
    if (outNorm) { outNorm[i * 3] = norm[v * 3]; outNorm[i * 3 + 1] = norm[v * 3 + 1]; outNorm[i * 3 + 2] = norm[v * 3 + 2]; }
    if (outCol) { outCol[i * 3] = col[v * 3]; outCol[i * 3 + 1] = col[v * 3 + 1]; outCol[i * 3 + 2] = col[v * 3 + 2]; }
    if (outUv) { outUv[i * 2] = uv[v * 2]; outUv[i * 2 + 1] = uv[v * 2 + 1]; }
  }
  return { pos: outPos, norm: outNorm, col: outCol, uv: outUv, idx: outIdx.subarray(0, ptr) };
}

/**
 * Strict boundary-locked + collinear-edge-preserving Garland-Heckbert QEM simplifier.
 * - Hard-locks all 4 tile borders so neighboring tiles meet with zero seam cracks.
 * - Never collapses across color boundaries, sharp normal creases, or UV seams.
 * - Keeps geometric plane deviation strictly below `maxErrM` (default 1.5 mm).
 * - Outputs vertices compacted in first-use order for optimal high-water-mark index coding.
 */
function simplifyBatch(pos, norm, col, uv, idx, tb, maxErrM = 0.0015) {
  const welded = weldQuantized(pos, norm, col, uv, idx);
  pos = welded.pos; norm = welded.norm; col = welded.col; uv = welded.uv; idx = welded.idx;

  const nv = pos.length / 3;
  const nt = idx.length / 3;
  if (nt < 150) return compactFirstUse(pos, norm, col, uv, idx);

  const triVert = new Uint32Array(idx);
  const triDead = new Uint8Array(nt);
  const edgeCount = new Map();
  for (let t = 0; t < nt; t++) {
    const i0 = triVert[t * 3], i1 = triVert[t * 3 + 1], i2 = triVert[t * 3 + 2];
    for (let e = 0; e < 3; e++) {
      const a = e === 0 ? i0 : e === 1 ? i1 : i2;
      const b = e === 0 ? i1 : e === 1 ? i2 : i0;
      const k = a < b ? a * 4294967296 + b : b * 4294967296 + a;
      edgeCount.set(k, (edgeCount.get(k) || 0) + 1);
    }
  }

  // 0 = interior, 1 = simple 2-neighbor boundary (eligible for collinear collapse), 2 = hard-locked.
  const bndFlag = new Uint8Array(nv);
  const bndNbrs = new Map();
  const epsTile = 0.03;
  for (let i = 0; i < nv; i++) {
    const x = pos[i * 3], z = pos[i * 3 + 2];
    if (
      Math.abs(x - tb.minX) < epsTile || Math.abs(x - tb.maxX) < epsTile ||
      Math.abs(z - tb.minZ) < epsTile || Math.abs(z - tb.maxZ) < epsTile
    ) {
      bndFlag[i] = 2;
    }
  }
  for (const [k, cnt] of edgeCount) {
    if (cnt === 2) continue;
    const a = Math.floor(k / 4294967296), b = k - a * 4294967296;
    if (cnt === 1) {
      if (bndFlag[a] === 0) bndFlag[a] = 1;
      if (bndFlag[b] === 0) bndFlag[b] = 1;
      let la = bndNbrs.get(a); if (!la) { la = []; bndNbrs.set(a, la); } la.push(b);
      let lb = bndNbrs.get(b); if (!lb) { lb = []; bndNbrs.set(b, lb); } lb.push(a);
    } else {
      bndFlag[a] = 2;
      bndFlag[b] = 2;
    }
  }
  for (const [v, list] of bndNbrs) if (list.length !== 2) bndFlag[v] = 2;

  const Q = new Float64Array(nv * 10);
  const faceN = new Float32Array(nt * 3);
  const adj = Array.from({ length: nv }, () => []);
  for (let t = 0; t < nt; t++) {
    const i0 = triVert[t * 3], i1 = triVert[t * 3 + 1], i2 = triVert[t * 3 + 2];
    const a = i0 * 3, b = i1 * 3, c = i2 * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz);
    if (len < 1e-12) { triDead[t] = 1; continue; }
    nx /= len; ny /= len; nz /= len;
    faceN[t * 3] = nx; faceN[t * 3 + 1] = ny; faceN[t * 3 + 2] = nz;
    const d = -(nx * pos[a] + ny * pos[a + 1] + nz * pos[a + 2]);
    const q0 = nx * nx, q1 = nx * ny, q2 = nx * nz, q3 = nx * d;
    const q4 = ny * ny, q5 = ny * nz, q6 = ny * d, q7 = nz * nz, q8 = nz * d, q9 = d * d;
    for (let k = 0; k < 3; k++) {
      const vi = k === 0 ? i0 : k === 1 ? i1 : i2;
      adj[vi].push(t);
      const o = vi * 10;
      Q[o] += q0; Q[o + 1] += q1; Q[o + 2] += q2; Q[o + 3] += q3; Q[o + 4] += q4;
      Q[o + 5] += q5; Q[o + 6] += q6; Q[o + 7] += q7; Q[o + 8] += q8; Q[o + 9] += q9;
    }
  }

  const deadV = new Uint8Array(nv);
  const maxErr2 = maxErrM * maxErrM;
  const b0 = new Int32Array(nv).fill(-1);
  const b1 = new Int32Array(nv).fill(-1);
  for (const [v, list] of bndNbrs) if (bndFlag[v] === 1) { b0[v] = list[0]; b1[v] = list[1]; }

  const evalQ = (o, x, y, z) =>
    Q[o] * x * x + 2 * Q[o + 1] * x * y + 2 * Q[o + 2] * x * z + 2 * Q[o + 3] * x +
    Q[o + 4] * y * y + 2 * Q[o + 5] * y * z + 2 * Q[o + 6] * y +
    Q[o + 7] * z * z + 2 * Q[o + 8] * z + Q[o + 9];

  for (let pass = 0; pass < 8; pass++) {
    let passCol = 0;
    for (let u = 0; u < nv; u++) {
      if (deadV[u] || bndFlag[u] === 2) continue;
      const uTris = adj[u];
      if (uTris.length === 0) continue;
      const isBnd = bndFlag[u] === 1;
      let p = -1, q = -1;
      if (isBnd) {
        p = b0[u]; q = b1[u];
        if (p < 0 || q < 0 || deadV[p] || deadV[q] || p === q) continue;
        const px = pos[p * 3], py = pos[p * 3 + 1], pz = pos[p * 3 + 2];
        const dx = pos[q * 3] - px, dy = pos[q * 3 + 1] - py, dz = pos[q * 3 + 2] - pz;
        const l2 = dx * dx + dy * dy + dz * dz;
        if (l2 < 1e-10) continue;
        const t = ((pos[u * 3] - px) * dx + (pos[u * 3 + 1] - py) * dy + (pos[u * 3 + 2] - pz) * dz) / l2;
        if (t < 0 || t > 1) continue;
        const ex = pos[u * 3] - (px + t * dx);
        const ey = pos[u * 3 + 1] - (py + t * dy);
        const ez = pos[u * 3 + 2] - (pz + t * dz);
        if (ex * ex + ey * ey + ez * ez > maxErr2) continue;
      }

      let bestV = -1, bestErr = maxErr2;
      const checkCand = (v) => {
        if (v === u || deadV[v]) return;
        if (col && (
          Math.abs(col[u * 3] - col[v * 3]) > 0.008 ||
          Math.abs(col[u * 3 + 1] - col[v * 3 + 1]) > 0.008 ||
          Math.abs(col[u * 3 + 2] - col[v * 3 + 2]) > 0.008
        )) return;
        if (norm && (norm[u * 3] * norm[v * 3] + norm[u * 3 + 1] * norm[v * 3 + 1] + norm[u * 3 + 2] * norm[v * 3 + 2] < 0.996)) return;
        const err = evalQ(u * 10, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]);
        if (err < bestErr) { bestErr = err; bestV = v; }
      };

      if (isBnd) {
        checkCand(p);
        checkCand(q);
      } else {
        for (let ti = 0; ti < uTris.length; ti++) {
          const t = uTris[ti];
          if (triDead[t]) continue;
          checkCand(triVert[t * 3]);
          checkCand(triVert[t * 3 + 1]);
          checkCand(triVert[t * 3 + 2]);
        }
      }
      if (bestV < 0) continue;
      const v = bestV;

      // Reject any collapse that flips or severely distorts an incident face normal.
      let ok = true;
      for (let ti = 0; ti < uTris.length; ti++) {
        const t = uTris[ti];
        if (triDead[t]) continue;
        let i0 = triVert[t * 3], i1 = triVert[t * 3 + 1], i2 = triVert[t * 3 + 2];
        if (i0 === v || i1 === v || i2 === v) continue;
        if (i0 === u) i0 = v; else if (i1 === u) i1 = v; else if (i2 === u) i2 = v;
        const a = i0 * 3, b = i1 * 3, c = i2 * 3;
        const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
        const wx = pos[c] - pos[a], wy = pos[c + 1] - pos[a + 1], wz = pos[c + 2] - pos[a + 2];
        const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
        const len = Math.hypot(nx, ny, nz);
        if (len < 1e-9 || (nx * faceN[t * 3] + ny * faceN[t * 3 + 1] + nz * faceN[t * 3 + 2]) / len < 0.85) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;

      deadV[u] = 1;
      if (isBnd) {
        const other = p === v ? q : p;
        if (bndFlag[v] === 1) { if (b0[v] === u) b0[v] = other; else if (b1[v] === u) b1[v] = other; }
        if (bndFlag[other] === 1) { if (b0[other] === u) b0[other] = v; else if (b1[other] === u) b1[other] = v; }
      }
      for (let k = 0; k < 10; k++) Q[v * 10 + k] += Q[u * 10 + k];
      const vTris = adj[v];
      for (let ti = 0; ti < uTris.length; ti++) {
        const t = uTris[ti];
        if (triDead[t]) continue;
        const a = triVert[t * 3], b = triVert[t * 3 + 1], c = triVert[t * 3 + 2];
        if (a === v || b === v || c === v) {
          triDead[t] = 1;
        } else {
          if (a === u) triVert[t * 3] = v;
          else if (b === u) triVert[t * 3 + 1] = v;
          else triVert[t * 3 + 2] = v;
          vTris.push(t);
        }
      }
      uTris.length = 0;
      passCol++;
    }
    if (passCol === 0) break;
  }

  let liveT = 0;
  for (let t = 0; t < nt; t++) if (!triDead[t]) liveT++;
  const liveIdx = new Uint32Array(liveT * 3);
  let ptr = 0;
  for (let t = 0; t < nt; t++) {
    if (triDead[t]) continue;
    liveIdx[ptr++] = triVert[t * 3];
    liveIdx[ptr++] = triVert[t * 3 + 1];
    liveIdx[ptr++] = triVert[t * 3 + 2];
  }
  return compactFirstUse(pos, norm, col, uv, liveIdx);
}

/** Compact vertices in exact first-use order so high-water-mark delta index encoding hits peak compression. */
function compactFirstUse(pos, norm, col, uv, idx) {
  const nv = pos.length / 3;
  const remap = new Int32Array(nv).fill(-1);
  const used = new Uint32Array(nv);
  const outIdx = new Uint32Array(idx.length);
  let outN = 0;
  for (let i = 0; i < idx.length; i++) {
    const v = idx[i];
    let m = remap[v];
    if (m < 0) { m = outN++; remap[v] = m; used[m] = v; }
    outIdx[i] = m;
  }
  const outPos = new Float32Array(outN * 3);
  const outNorm = norm ? new Float32Array(outN * 3) : null;
  const outCol = col ? new Float32Array(outN * 3) : null;
  const outUv = uv ? new Float32Array(outN * 2) : null;
  for (let i = 0; i < outN; i++) {
    const v = used[i];
    outPos[i * 3] = pos[v * 3]; outPos[i * 3 + 1] = pos[v * 3 + 1]; outPos[i * 3 + 2] = pos[v * 3 + 2];
    if (outNorm) { outNorm[i * 3] = norm[v * 3]; outNorm[i * 3 + 1] = norm[v * 3 + 1]; outNorm[i * 3 + 2] = norm[v * 3 + 2]; }
    if (outCol) { outCol[i * 3] = col[v * 3]; outCol[i * 3 + 1] = col[v * 3 + 1]; outCol[i * 3 + 2] = col[v * 3 + 2]; }
    if (outUv) { outUv[i * 2] = uv[v * 2]; outUv[i * 2 + 1] = uv[v * 2 + 1]; }
  }
  return { pos: outPos, norm: outNorm, col: outCol, uv: outUv, idx: outIdx };
}

function encodeTile(job) {
  const { tileId, tileBounds, batches, nav } = job;
  const writer = new BlockWriter();
  const encodedBatches = [];
  let origTris = 0, finalTris = 0;

  for (const b of batches) {
    if (b.matrix) {
      let pos = b.attributes.position;
      let norm = b.attributes.normal ?? null;
      let col = b.attributes.color ?? null;
      let uv = b.attributes.uv ?? null;
      let idx = b.index ?? null;
      if (idx) {
        const compacted = compactFirstUse(pos, norm, col, uv, idx);
        pos = compacted.pos; norm = compacted.norm; col = compacted.col; uv = compacted.uv; idx = compacted.idx;
      }
      const attributes = { position: writer.positions(pos, 2000) };
      if (norm) attributes.normal = writer.normals(norm);
      if (col) attributes.color = writer.colors(col);
      if (uv) attributes.uv = writer.uvs(uv, 512);
      const out = {
        name: b.name, material: b.material, cast: b.cast, receive: b.receive, order: b.order,
        attributes,
        matrix: writer.matrices12(b.matrix),
      };
      if (idx) out.index = writer.indices(idx, pos.length / 3);
      if (b.tint) out.tint = writer.tint(b.tint);
      encodedBatches.push(out);
      continue;
    }

    let pos = b.attributes.position;
    let norm = b.attributes.normal ?? null;
    let col = b.attributes.color ?? null;
    let uv = b.attributes.uv ?? null;
    let idx = b.index;
    origTris += idx.length / 3;

    if (SIMPLIFY_NAMES.has(b.name)) {
      const s = simplifyBatch(pos, norm, col, uv, idx, tileBounds, 0.0015);
      pos = s.pos; norm = s.norm; col = s.col; uv = s.uv; idx = s.idx;
    }
    const triCount = idx.length / 3;
    if (triCount === 0) continue;
    finalTris += triCount;

    const attributes = { position: writer.positions(pos, 2000) };
    if (norm) attributes.normal = writer.normals(norm);
    if (col) attributes.color = writer.colors(col);
    if (uv) attributes.uv = writer.uvs(uv, 512);
    encodedBatches.push({
      name: b.name, material: b.material, cast: b.cast, receive: b.receive, order: b.order,
      attributes,
      index: writer.indices(idx, pos.length / 3),
    });
  }

  const encodedNav = {};
  if (nav.refinedCells && nav.refinedCells.length > 0 && nav.refinedSamples && nav.refinedSamples.length > 0) {
    encodedNav.refinedCells = writer.raw(nav.refinedCells);
    encodedNav.refinedSamples = writer.patches(nav.refinedCells, nav.refinedSamples, 4000);
  }
  if (nav.paved && nav.paved.edges.length > 0) {
    encodedNav.paved = {
      minRow: nav.paved.minRow,
      rowCounts: writer.raw(nav.paved.rowCounts),
      edges: writer.raw(nav.paved.edges),
    };
  }
  if (nav.raised && nav.raised.edges.length > 0) {
    encodedNav.raised = {
      minRow: nav.raised.minRow,
      rowCounts: writer.raw(nav.raised.rowCounts),
      edges: writer.raw(nav.raised.edges),
    };
  }
  if (nav.turfEdges && nav.turfEdges.length > 0) {
    encodedNav.turfEdges = writer.raw(nav.turfEdges);
  }
  if (nav.obstacles && nav.obstacles.length > 0) {
    encodedNav.obstacles = nav.obstacles;
  }
  if (nav.steps && nav.steps.length > 0) {
    encodedNav.steps = nav.steps;
  }

  const raw = writer.pack({ batches: encodedBatches, nav: encodedNav });
  const packed = gzipSync(raw, { level: 9 });
  writeFileSync(join(outputDir, tileId + ".bin"), packed);
  return { tileId, gzBytes: packed.length, origTris, finalTris };
}

parentPort.on("message", (job) => {
  try {
    parentPort.postMessage({ ok: true, ...encodeTile(job) });
  } catch (error) {
    parentPort.postMessage({ ok: false, tileId: job.tileId, error: error?.stack || String(error) });
  }
});
