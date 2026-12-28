/**
 * Compact binary archive codec shared by the Node baker (`tools/bake-campus.mjs`)
 * and the browser Web Worker / streaming decoder (`client/src/tileWorker.ts`).
 *
 * Pure TypeScript with zero DOM or Three.js dependencies.
 */

export type RawArrayKind = "Float32Array" | "Uint32Array" | "Int32Array" | "Uint16Array" | "Uint8Array" | "Int16Array" | "Int8Array";
export type AnyTypedArray = Float32Array | Uint32Array | Int32Array | Uint16Array | Uint8Array | Int16Array | Int8Array;

export type EncodedBlock =
  | { $b: "raw"; t: RawArrayKind; o: number; n: number }
  | { $b: "pos"; o: number; n: number; min: [number, number, number]; scale: number }
  | { $b: "norm"; o: number; n: number }
  | { $b: "col"; o: number; n: number }
  | { $b: "uv"; o: number; n: number; scale: number }
  | { $b: "idx"; o: number; n: number; u32: boolean }
  | { $b: "grid2d"; o: number; cols: number; rows: number; scale: number }
  | { $b: "mat12"; o: number; n: number }
  | { $b: "tint"; o: number; n: number }
  | { $b: "delta"; o: number; n: number; scale: number }
  | { $b: "udelta"; o: number; n: number }
  | { $b: "patches"; o: number; n: number; scale: number };

const OCT_SCALE = 511;

const ARRAY_CTORS = {
  Float32Array,
  Uint32Array,
  Int32Array,
  Uint16Array,
  Uint8Array,
  Int16Array,
  Int8Array,
} as const;

const SRGB_TO_LINEAR_U16 = new Uint16Array(256);
const SRGB_TO_LINEAR_F32 = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const s = i / 255;
  const lin = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  SRGB_TO_LINEAR_F32[i] = lin;
  SRGB_TO_LINEAR_U16[i] = Math.round(lin * 65535);
}

function linearToSRGBByte(c: number): number {
  const clamped = c <= 0 ? 0 : c >= 1 ? 1 : c;
  const s = clamped <= 0.0031308 ? clamped * 12.92 : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

function toBytePlanar(src: Uint8Array, count: number, stride: number): Uint8Array {
  if (stride === 1) return src;
  const out = new Uint8Array(count * stride);
  if (stride === 4) {
    const p1 = count, p2 = count * 2, p3 = count * 3;
    for (let i = 0; i < count; i++) {
      const s = i * 4;
      out[i] = src[s];
      out[p1 + i] = src[s + 1];
      out[p2 + i] = src[s + 2];
      out[p3 + i] = src[s + 3];
    }
  } else if (stride === 2) {
    for (let i = 0; i < count; i++) {
      const s = i * 2;
      out[i] = src[s];
      out[count + i] = src[s + 1];
    }
  } else {
    for (let b = 0; b < stride; b++) {
      for (let i = 0; i < count; i++) out[b * count + i] = src[i * stride + b];
    }
  }
  return out;
}

function fromBytePlanar(src: Uint8Array, offset: number, count: number, stride: number): Uint8Array {
  const bytes = count * stride;
  if (stride === 1) return src.slice(offset, offset + bytes);
  const out = new Uint8Array(bytes);
  if (stride === 4) {
    const p0 = offset, p1 = offset + count, p2 = offset + count * 2, p3 = offset + count * 3;
    for (let i = 0; i < count; i++) {
      const d = i * 4;
      out[d] = src[p0 + i];
      out[d + 1] = src[p1 + i];
      out[d + 2] = src[p2 + i];
      out[d + 3] = src[p3 + i];
    }
  } else if (stride === 2) {
    const p0 = offset, p1 = offset + count;
    for (let i = 0; i < count; i++) {
      const d = i * 2;
      out[d] = src[p0 + i];
      out[d + 1] = src[p1 + i];
    }
  } else {
    for (let b = 0; b < stride; b++) {
      const base = offset + b * count;
      for (let i = 0; i < count; i++) out[i * stride + b] = src[base + i];
    }
  }
  return out;
}

/** Collect aligned binary blocks while constructing a JSON header. */
export class BlockWriter {
  private chunks: Uint8Array[] = [];
  private offset = 0;

  private push(bytes: Uint8Array): number {
    const start = this.offset;
    const padded = (bytes.byteLength + 3) & ~3;
    if (padded === bytes.byteLength) {
      this.chunks.push(bytes);
    } else {
      const buf = new Uint8Array(padded);
      buf.set(bytes);
      this.chunks.push(buf);
    }
    this.offset += padded;
    return start;
  }

  raw(arr: AnyTypedArray): EncodedBlock {
    const t = arr.constructor.name as RawArrayKind;
    const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    const planar = toBytePlanar(bytes, arr.length, arr.BYTES_PER_ELEMENT);
    return { $b: "raw", t, o: this.push(planar), n: arr.length };
  }

  positions(pos: Float32Array, scale = 2000): EncodedBlock {
    const n = pos.length / 3;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    for (let i = 0; i < pos.length; i += 3) {
      if (pos[i] < minX) minX = pos[i];
      if (pos[i + 1] < minY) minY = pos[i + 1];
      if (pos[i + 2] < minZ) minZ = pos[i + 2];
    }
    if (!Number.isFinite(minX)) minX = minY = minZ = 0;
    const u = new Uint32Array(n * 3);
    let lx = 0, ly = 0, lz = 0;
    for (let i = 0; i < n; i++) {
      const qx = Math.round((pos[i * 3] - minX) * scale);
      const qy = Math.round((pos[i * 3 + 1] - minY) * scale);
      const qz = Math.round((pos[i * 3 + 2] - minZ) * scale);
      const dx = qx - lx, dy = qy - ly, dz = qz - lz;
      u[i] = ((dx << 1) ^ (dx >> 31)) >>> 0;
      u[n + i] = ((dy << 1) ^ (dy >> 31)) >>> 0;
      u[n * 2 + i] = ((dz << 1) ^ (dz >> 31)) >>> 0;
      lx = qx; ly = qy; lz = qz;
    }
    const planar = toBytePlanar(new Uint8Array(u.buffer), u.length, 4);
    return { $b: "pos", o: this.push(planar), n, min: [minX, minY, minZ], scale };
  }

  normals(norm: Float32Array): EncodedBlock {
    const n = norm.length / 3;
    const oct = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) {
      let nx = norm[i * 3], ny = norm[i * 3 + 1], nz = norm[i * 3 + 2];
      const s = Math.abs(nx) + Math.abs(ny) + Math.abs(nz) || 1;
      nx /= s; ny /= s; nz /= s;
      if (nz < 0) {
        const tx = (1 - Math.abs(ny)) * (nx >= 0 ? 1 : -1);
        const ty = (1 - Math.abs(nx)) * (ny >= 0 ? 1 : -1);
        nx = tx; ny = ty;
      }
      oct[i] = Math.round(Math.max(-1, Math.min(1, nx)) * OCT_SCALE);
      oct[n + i] = Math.round(Math.max(-1, Math.min(1, ny)) * OCT_SCALE);
    }
    const planar = toBytePlanar(new Uint8Array(oct.buffer), oct.length, 2);
    return { $b: "norm", o: this.push(planar), n };
  }

  colors(col: Float32Array): EncodedBlock {
    const n = col.length / 3;
    const u8 = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) {
      u8[i] = linearToSRGBByte(col[i * 3]);
      u8[n + i] = linearToSRGBByte(col[i * 3 + 1]);
      u8[n * 2 + i] = linearToSRGBByte(col[i * 3 + 2]);
    }
    return { $b: "col", o: this.push(u8), n };
  }

  uvs(uv: Float32Array, scale = 512): EncodedBlock {
    const n = uv.length / 2;
    let maxAbs = 0;
    for (let i = 0; i < uv.length; i++) {
      const a = Math.abs(uv[i]);
      if (a > maxAbs) maxAbs = a;
    }
    // Fall back to Float32 if UVs exceed Int16 quantized range (~63 tiles).
    if (maxAbs * scale > 32760) return this.raw(uv);
    const q = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) {
      q[i] = Math.round(uv[i * 2] * scale);
      q[n + i] = Math.round(uv[i * 2 + 1] * scale);
    }
    const planar = toBytePlanar(new Uint8Array(q.buffer), q.length, 2);
    return { $b: "uv", o: this.push(planar), n, scale };
  }

  /** High-water-mark delta coding for indices whose vertices are in first-use order. */
  indices(idx: Uint16Array | Uint32Array, vertCount: number): EncodedBlock {
    const n = idx.length;
    const enc = new Uint32Array(n);
    let next = 0;
    for (let i = 0; i < n; i++) {
      const v = idx[i];
      if (v > next) {
        // Fallback if vertices were not in first-use order.
        return this.raw(vertCount < 65535 ? new Uint16Array(idx) : new Uint32Array(idx));
      }
      enc[i] = v === next ? 0 : next - v + 1;
      if (v === next) next++;
    }
    const planar = toBytePlanar(new Uint8Array(enc.buffer), n, 4);
    return { $b: "idx", o: this.push(planar), n, u32: vertCount >= 65535 };
  }

  /** 2D parallelogram delta-predicted heightfield. */
  grid2d(heights: Float32Array, cols: number, rows: number, scale = 2000): EncodedBlock {
    const total = cols * rows;
    const q = new Int32Array(total);
    for (let i = 0; i < total; i++) q[i] = Math.round(heights[i] * scale);
    const enc = new Uint32Array(total);
    for (let r = 0; r < rows; r++) {
      const rowOff = r * cols;
      for (let c = 0; c < cols; c++) {
        const i = rowOff + c;
        let pred = 0;
        if (r === 0 && c === 0) pred = 0;
        else if (r === 0) pred = q[i - 1];
        else if (c === 0) pred = q[i - cols];
        else pred = q[i - 1] + q[i - cols] - q[i - cols - 1];
        const d = q[i] - pred;
        enc[i] = ((d << 1) ^ (d >> 31)) >>> 0;
      }
    }
    const planar = toBytePlanar(new Uint8Array(enc.buffer), total, 4);
    return { $b: "grid2d", o: this.push(planar), cols, rows, scale };
  }

  /** Pack 4x4 affine instance matrices omitting the constant [0,0,0,1] row. */
  matrices12(mat: Float32Array): EncodedBlock {
    const n = mat.length / 16;
    const out = new Float32Array(n * 12);
    for (let i = 0; i < n; i++) {
      const s = i * 16, d = i * 12;
      out[d] = mat[s]; out[d + 1] = mat[s + 1]; out[d + 2] = mat[s + 2];
      out[d + 3] = mat[s + 4]; out[d + 4] = mat[s + 5]; out[d + 5] = mat[s + 6];
      out[d + 6] = mat[s + 8]; out[d + 7] = mat[s + 9]; out[d + 8] = mat[s + 10];
      out[d + 9] = mat[s + 12]; out[d + 10] = mat[s + 13]; out[d + 11] = mat[s + 14];
    }
    const planar = toBytePlanar(new Uint8Array(out.buffer), out.length, 4);
    return { $b: "mat12", o: this.push(planar), n };
  }

  tint(col: Float32Array): EncodedBlock {
    const n = col.length / 3;
    const u8 = new Uint8Array(n * 3);
    for (let i = 0; i < n; i++) {
      u8[i] = linearToSRGBByte(col[i * 3]);
      u8[n + i] = linearToSRGBByte(col[i * 3 + 1]);
      u8[n * 2 + i] = linearToSRGBByte(col[i * 3 + 2]);
    }
    return { $b: "tint", o: this.push(u8), n };
  }

  /** 1D delta-encoded quantized floats (great for walkways node coords & sequential lists). */
  deltaFloats(arr: Float32Array, scale = 1000): EncodedBlock {
    const n = arr.length;
    const enc = new Uint32Array(n);
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const q = Math.round(arr[i] * scale);
      const d = q - prev;
      enc[i] = ((d << 1) ^ (d >> 31)) >>> 0;
      prev = q;
    }
    const planar = toBytePlanar(new Uint8Array(enc.buffer), n, 4);
    return { $b: "delta", o: this.push(planar), n, scale };
  }

  /** 1D zigzag delta-encoded unsigned integers (great for graph edge indices). */
  deltaUints(arr: Uint32Array): EncodedBlock {
    const n = arr.length;
    const enc = new Uint32Array(n);
    let prev = 0;
    for (let i = 0; i < n; i++) {
      const v = arr[i];
      const d = v - prev;
      enc[i] = ((d << 1) ^ (d >> 31)) >>> 0;
      prev = v;
    }
    const planar = toBytePlanar(new Uint8Array(enc.buffer), n, 4);
    return { $b: "udelta", o: this.push(planar), n };
  }

  /** 2D parallelogram delta-predicted per-patch refined terrain heightfields. */
  patches(cells: Int32Array, samples: Float32Array, scale = 4000): EncodedBlock {
    const total = samples.length;
    const enc = new Uint32Array(total);
    let offset = 0;
    for (let i = 0; i < cells.length; i += 2) {
      const rawSize = cells[i + 1];
      const sz = Math.abs(rawSize);
      const grids = rawSize > 0 ? 1 : 2;
      const count = sz * sz;
      const q = new Int32Array(count);
      for (let g = 0; g < grids; g++) {
        for (let k = 0; k < count; k++) q[k] = Math.round(samples[offset + k] * scale);
        for (let r = 0; r < sz; r++) {
          const rowOff = r * sz;
          for (let c = 0; c < sz; c++) {
            const idx = rowOff + c;
            let pred = 0;
            if (r === 0 && c === 0) pred = 0;
            else if (r === 0) pred = q[idx - 1];
            else if (c === 0) pred = q[idx - sz];
            else pred = q[idx - 1] + q[idx - sz] - q[idx - sz - 1];
            const d = q[idx] - pred;
            enc[offset + idx] = ((d << 1) ^ (d >> 31)) >>> 0;
          }
        }
        offset += count;
      }
    }
    const planar = toBytePlanar(new Uint8Array(enc.buffer), total, 4);
    return { $b: "patches", o: this.push(planar), n: total, scale };
  }

  /** Finalize `[u32 headerLen][utf8 header][aligned binary blocks]`. */
  pack(headerObj: unknown): Uint8Array {
    const headerBytes = new TextEncoder().encode(JSON.stringify(headerObj));
    const total = 4 + headerBytes.byteLength + this.offset;
    const out = new Uint8Array(total);
    new DataView(out.buffer).setUint32(0, headerBytes.byteLength, true);
    out.set(headerBytes, 4);
    let at = 4 + headerBytes.byteLength;
    for (const chunk of this.chunks) {
      out.set(chunk, at);
      at += chunk.byteLength;
    }
    return out;
  }
}

export function parseArchiveHeader<T>(buffer: ArrayBuffer): { header: T; payload: Uint8Array; payloadOffset: number } {
  const headerLength = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, headerLength))) as T;
  return { header, payload: new Uint8Array(buffer), payloadOffset: 4 + headerLength };
}

export function decodeBlock(payload: Uint8Array, base: number, block: EncodedBlock): AnyTypedArray {
  const off = base + block.o;
  switch (block.$b) {
    case "raw": {
      const Ctor = ARRAY_CTORS[block.t];
      const bytes = fromBytePlanar(payload, off, block.n, Ctor.BYTES_PER_ELEMENT);
      return new Ctor(bytes.buffer as ArrayBuffer);
    }
    case "pos": {
      const { n, min: [minX, minY, minZ], scale } = block;
      const bytes = fromBytePlanar(payload, off, n * 3, 4);
      const u = new Uint32Array(bytes.buffer);
      const out = new Float32Array(n * 3);
      const inv = 1 / scale;
      let qx = 0, qy = 0, qz = 0;
      for (let i = 0; i < n; i++) {
        const ux = u[i], uy = u[n + i], uz = u[n * 2 + i];
        qx += (ux >>> 1) ^ -(ux & 1);
        qy += (uy >>> 1) ^ -(uy & 1);
        qz += (uz >>> 1) ^ -(uz & 1);
        out[i * 3] = minX + qx * inv;
        out[i * 3 + 1] = minY + qy * inv;
        out[i * 3 + 2] = minZ + qz * inv;
      }
      return out;
    }
    case "norm": {
      const { n } = block;
      const bytes = fromBytePlanar(payload, off, n * 2, 2);
      const oct = new Int16Array(bytes.buffer);
      const out = new Int16Array(n * 3);
      const invScale = 1 / OCT_SCALE;
      for (let i = 0; i < n; i++) {
        const ox = oct[i] * invScale;
        const oy = oct[n + i] * invScale;
        const nz = 1 - Math.abs(ox) - Math.abs(oy);
        let nx = ox, ny = oy;
        if (nz < 0) {
          nx = (1 - Math.abs(oy)) * (ox >= 0 ? 1 : -1);
          ny = (1 - Math.abs(ox)) * (oy >= 0 ? 1 : -1);
        }
        const inv = 32767 / (Math.hypot(nx, ny, nz) || 1);
        out[i * 3] = Math.round(nx * inv);
        out[i * 3 + 1] = Math.round(ny * inv);
        out[i * 3 + 2] = Math.round(nz * inv);
      }
      return out;
    }
    case "col": {
      const { n } = block;
      const out = new Uint16Array(n * 3);
      const p0 = off, p1 = off + n, p2 = off + n * 2;
      for (let i = 0; i < n; i++) {
        out[i * 3] = SRGB_TO_LINEAR_U16[payload[p0 + i]];
        out[i * 3 + 1] = SRGB_TO_LINEAR_U16[payload[p1 + i]];
        out[i * 3 + 2] = SRGB_TO_LINEAR_U16[payload[p2 + i]];
      }
      return out;
    }
    case "uv": {
      const { n, scale } = block;
      const bytes = fromBytePlanar(payload, off, n * 2, 2);
      const q = new Int16Array(bytes.buffer);
      const out = new Float32Array(n * 2);
      const inv = 1 / scale;
      for (let i = 0; i < n; i++) {
        out[i * 2] = q[i] * inv;
        out[i * 2 + 1] = q[n + i] * inv;
      }
      return out;
    }
    case "idx": {
      const { n, u32 } = block;
      const bytes = fromBytePlanar(payload, off, n, 4);
      const enc = new Uint32Array(bytes.buffer);
      const out = u32 ? new Uint32Array(n) : new Uint16Array(n);
      let next = 0;
      for (let i = 0; i < n; i++) {
        const c = enc[i];
        const v = c === 0 ? next : next - (c - 1);
        if (v >= next) next = v + 1;
        out[i] = v;
      }
      return out;
    }
    case "grid2d": {
      const { cols, rows, scale } = block;
      const total = cols * rows;
      const bytes = fromBytePlanar(payload, off, total, 4);
      const enc = new Uint32Array(bytes.buffer);
      const q = new Int32Array(total);
      const out = new Float32Array(total);
      const inv = 1 / scale;
      for (let r = 0; r < rows; r++) {
        const rowOff = r * cols;
        for (let c = 0; c < cols; c++) {
          const i = rowOff + c;
          const u = enc[i];
          const d = (u >>> 1) ^ -(u & 1);
          let pred = 0;
          if (r === 0 && c === 0) pred = 0;
          else if (r === 0) pred = q[i - 1];
          else if (c === 0) pred = q[i - cols];
          else pred = q[i - 1] + q[i - cols] - q[i - cols - 1];
          const val = pred + d;
          q[i] = val;
          out[i] = val * inv;
        }
      }
      return out;
    }
    case "mat12": {
      const { n } = block;
      const bytes = fromBytePlanar(payload, off, n * 12, 4);
      const m = new Float32Array(bytes.buffer);
      const out = new Float32Array(n * 16);
      for (let i = 0; i < n; i++) {
        const s = i * 12, d = i * 16;
        out[d] = m[s]; out[d + 1] = m[s + 1]; out[d + 2] = m[s + 2]; out[d + 3] = 0;
        out[d + 4] = m[s + 3]; out[d + 5] = m[s + 4]; out[d + 6] = m[s + 5]; out[d + 7] = 0;
        out[d + 8] = m[s + 6]; out[d + 9] = m[s + 7]; out[d + 10] = m[s + 8]; out[d + 11] = 0;
        out[d + 12] = m[s + 9]; out[d + 13] = m[s + 10]; out[d + 14] = m[s + 11]; out[d + 15] = 1;
      }
      return out;
    }
    case "tint": {
      const { n } = block;
      const out = new Float32Array(n * 3);
      const p0 = off, p1 = off + n, p2 = off + n * 2;
      for (let i = 0; i < n; i++) {
        out[i * 3] = SRGB_TO_LINEAR_F32[payload[p0 + i]];
        out[i * 3 + 1] = SRGB_TO_LINEAR_F32[payload[p1 + i]];
        out[i * 3 + 2] = SRGB_TO_LINEAR_F32[payload[p2 + i]];
      }
      return out;
    }
    case "delta": {
      const { n, scale } = block;
      const bytes = fromBytePlanar(payload, off, n, 4);
      const enc = new Uint32Array(bytes.buffer);
      const out = new Float32Array(n);
      const inv = 1 / scale;
      let acc = 0;
      for (let i = 0; i < n; i++) {
        const u = enc[i];
        acc += (u >>> 1) ^ -(u & 1);
        out[i] = acc * inv;
      }
      return out;
    }
    case "udelta": {
      const { n } = block;
      const bytes = fromBytePlanar(payload, off, n, 4);
      const enc = new Uint32Array(bytes.buffer);
      const out = new Uint32Array(n);
      let acc = 0;
      for (let i = 0; i < n; i++) {
        const u = enc[i];
        acc += (u >>> 1) ^ -(u & 1);
        out[i] = acc;
      }
      return out;
    }
    case "patches":
      throw new Error("Use decodePatches() for patches block");
  }
}

export function decodePatches(
  payload: Uint8Array,
  base: number,
  block: Extract<EncodedBlock, { $b: "patches" }>,
  cells: Int32Array,
): Float32Array {
  const { n, scale } = block;
  const bytes = fromBytePlanar(payload, base + block.o, n, 4);
  const enc = new Uint32Array(bytes.buffer);
  const out = new Float32Array(n);
  const inv = 1 / scale;
  let offset = 0;
  for (let i = 0; i < cells.length; i += 2) {
    const rawSize = cells[i + 1];
    const sz = Math.abs(rawSize);
    const grids = rawSize > 0 ? 1 : 2;
    const count = sz * sz;
    const q = new Int32Array(count);
    for (let g = 0; g < grids; g++) {
      for (let r = 0; r < sz; r++) {
        const rowOff = r * sz;
        for (let c = 0; c < sz; c++) {
          const idx = rowOff + c;
          const u = enc[offset + idx];
          const d = (u >>> 1) ^ -(u & 1);
          let pred = 0;
          if (r === 0 && c === 0) pred = 0;
          else if (r === 0) pred = q[idx - 1];
          else if (c === 0) pred = q[idx - sz];
          else pred = q[idx - 1] + q[idx - sz] - q[idx - sz - 1];
          const val = pred + d;
          q[idx] = val;
          out[offset + idx] = val * inv;
        }
      }
      offset += count;
    }
  }
  return out;
}

export function isEncodedBlock(v: unknown): v is EncodedBlock {
  return typeof v === "object" && v !== null && "$b" in v;
}
