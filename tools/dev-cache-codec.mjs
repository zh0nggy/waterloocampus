// Shared disk cache codec for dev:test & bake-campus (Node side).
// - Grade cache (`grade-v3-*.bin`, ~52 MB): uncompressed 4-byte-aligned binary unpacked via zero-copy views.
// - Paving cache (`paving-v3-*.json`, ~16 MB): compact PavingPlan skipping 23s roads.plan() without storing 2.8 GB of raw triangles.
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, writeSync } from "node:fs";
import { dirname, join } from "node:path";

const RAW_CTORS = {
  Float32Array,
  Uint32Array,
  Int32Array,
  Uint16Array,
  Uint8Array,
};

function createPacker() {
  const chunks = [];
  let offset = 0;
  const pack = (arr) => {
    if (!arr) return null;
    offset = (offset + 3) & ~3;
    const o = offset;
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    chunks.push({ offset: o, bytes });
    offset += bytes.byteLength;
    return { $raw: arr.constructor.name, o, n: arr.length };
  };
  return { pack, chunks };
}

function writeAlignedFile(outFile, headerObj, chunks) {
  const rawHeader = Buffer.from(JSON.stringify(headerObj), "utf8");
  const pad = (4 - (rawHeader.length % 4)) % 4;
  const headerBuf = pad ? Buffer.concat([rawHeader, Buffer.alloc(pad, 0x20)]) : rawHeader;

  mkdirSync(dirname(outFile), { recursive: true });
  const tmpFile = `${outFile}.${process.pid}.${Date.now()}.tmp`;
  const fd = openSync(tmpFile, "w");
  try {
    const lenBuf = Buffer.allocUnsafe(4);
    lenBuf.writeUInt32LE(headerBuf.length, 0);
    writeSync(fd, lenBuf);
    writeSync(fd, headerBuf);
    let written = 0;
    const zeroPad = Buffer.alloc(4);
    for (const { offset: chunkOff, bytes } of chunks) {
      if (chunkOff > written) {
        writeSync(fd, zeroPad, 0, chunkOff - written);
        written = chunkOff;
      }
      writeSync(fd, bytes);
      written += bytes.byteLength;
    }
  } finally {
    closeSync(fd);
  }
  renameSync(tmpFile, outFile);
  return 4 + headerBuf.length + (chunks.length ? chunks[chunks.length - 1].offset + chunks[chunks.length - 1].bytes.byteLength : 0);
}

function readAlignedFile(filePath) {
  const raw = readFileSync(filePath);
  const buf = (raw.byteOffset % 4 === 0)
    ? raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
    : Uint8Array.from(raw).buffer;
  const hlen = new DataView(buf).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hlen)));
  const base = 4 + hlen;
  const read = (ref) => {
    if (!ref?.$raw) return ref ?? null;
    const Ctor = RAW_CTORS[ref.$raw];
    return new Ctor(buf, base + ref.o, ref.n);
  };
  return { header, read };
}

export function writeGradeCache(outFile, campusGrade) {
  const { pack, chunks } = createPacker();
  const { terrain: g, lotHeights, lakeHeights, preCarveHeights } = campusGrade;
  const header = {
    v: 3,
    terrain: {
      meta: g.meta,
      cols: g.cols,
      rows: g.rows,
      lifts: g.lifts,
      tracks: g.tracks,
      railProfile: g.railProfile,
      roadBridges: g.roadBridges,
      heights: pack(g.heights),
      walkway: pack(g.walkway),
      cells: pack(g.cells),
      samples: pack(g.samples),
      designed: pack(g.designed),
      waterBedMask: pack(g.waterBedMask),
    },
    lotHeights: [...lotHeights.entries()],
    lakeHeights: [...lakeHeights.entries()],
    preCarveHeights: pack(preCarveHeights),
  };
  return writeAlignedFile(outFile, header, chunks);
}

export function readGradeCache(filePath) {
  const { header, read } = readAlignedFile(filePath);
  const t = header.terrain;
  for (const key of ["heights", "walkway", "cells", "samples", "designed", "waterBedMask"]) {
    t[key] = read(t[key]);
  }
  return {
    terrain: t,
    lotHeights: new Map(header.lotHeights),
    lakeHeights: new Map(header.lakeHeights),
    preCarveHeights: read(header.preCarveHeights) ?? undefined,
  };
}

export function writePavingPlanCache(outFile, padsJson, plan) {
  mkdirSync(dirname(outFile), { recursive: true });
  const tmpFile = `${outFile}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmpFile, JSON.stringify({ pads: padsJson, plan }));
  renameSync(tmpFile, outFile);
}

export function readPavingPlanCache(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

/** Keep `keepName` plus at most `maxExtra` most-recent sibling cache files matching `prefix`. */
export function pruneDevCache(cacheDir, prefix, keepName, maxExtra = 1) {
  if (!existsSync(cacheDir)) return;
  const entries = readdirSync(cacheDir)
    .filter(name => name.startsWith(prefix) && name !== keepName && !name.endsWith(".tmp"))
    .map(name => {
      let mtime = 0;
      try { mtime = statSync(join(cacheDir, name)).mtimeMs; } catch {}
      return { name, mtime };
    })
    .sort((a, b) => b.mtime - a.mtime);
  for (let i = maxExtra; i < entries.length; i++) {
    try { rmSync(join(cacheDir, entries[i].name), { force: true }); } catch {}
  }
}
