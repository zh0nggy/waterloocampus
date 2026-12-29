import * as THREE from "three";

/** Growable non-indexed BufferGeometry accumulator with positions, flat normals, world UVs, and vertex colors. */
export class GrowableMeshBuilder {
  private cap: number;
  private count = 0;
  private pos: Float32Array;
  private norm: Float32Array;
  private uv: Float32Array;
  private col: Float32Array;

  constructor(initialVerts = 8192) {
    this.cap = initialVerts;
    this.pos = new Float32Array(initialVerts * 3);
    this.norm = new Float32Array(initialVerts * 3);
    this.uv = new Float32Array(initialVerts * 2);
    this.col = new Float32Array(initialVerts * 3);
  }

  private ensure(extra: number): void {
    const needed = this.count + extra;
    if (needed <= this.cap) return;
    let next = this.cap;
    while (next < needed) next *= 2;
    const grow = (src: Float32Array, stride: number) => {
      const dst = new Float32Array(next * stride);
      dst.set(src.subarray(0, this.count * stride));
      return dst;
    };
    this.pos = grow(this.pos, 3);
    this.norm = grow(this.norm, 3);
    this.uv = grow(this.uv, 2);
    this.col = grow(this.col, 3);
    this.cap = next;
  }

  private writeTri(
    ax: number, ay: number, az: number, ca: THREE.Color,
    bx: number, by: number, bz: number, cb: THREE.Color,
    cx: number, cy: number, cz: number, cc: THREE.Color,
    nx: number, ny: number, nz: number,
    uvScale: number,
  ): void {
    this.ensure(3);
    let i3 = this.count * 3;
    let i2 = this.count * 2;
    const pos = this.pos, norm = this.norm, uv = this.uv, col = this.col;

    pos[i3] = ax; pos[i3 + 1] = ay; pos[i3 + 2] = az;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = ca.r; col[i3 + 1] = ca.g; col[i3 + 2] = ca.b;
    uv[i2] = ax / uvScale; uv[i2 + 1] = -az / uvScale;

    i3 += 3; i2 += 2;
    pos[i3] = bx; pos[i3 + 1] = by; pos[i3 + 2] = bz;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = cb.r; col[i3 + 1] = cb.g; col[i3 + 2] = cb.b;
    uv[i2] = bx / uvScale; uv[i2 + 1] = -bz / uvScale;

    i3 += 3; i2 += 2;
    pos[i3] = cx; pos[i3 + 1] = cy; pos[i3 + 2] = cz;
    norm[i3] = nx; norm[i3 + 1] = ny; norm[i3 + 2] = nz;
    col[i3] = cc.r; col[i3 + 1] = cc.g; col[i3 + 2] = cc.b;
    uv[i2] = cx / uvScale; uv[i2 + 1] = -cz / uvScale;

    this.count += 3;
  }

  /** Push a flat-shaded uniform-color triangle preserving exact input winding. */
  pushTri(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    col: THREE.Color,
    uvScale = 4.0,
  ): void {
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const lenSq = nx * nx + ny * ny + nz * nz;
    if (lenSq < 1e-12) return;
    const inv = 1 / Math.sqrt(lenSq);
    this.writeTri(ax, ay, az, col, bx, by, bz, col, cx, cy, cz, col, nx * inv, ny * inv, nz * inv, uvScale);
  }

  /** Push a flat-shaded uniform-color quad split into two triangles. */
  pushQuad(
    ax: number, ay: number, az: number,
    bx: number, by: number, bz: number,
    cx: number, cy: number, cz: number,
    dx: number, dy: number, dz: number,
    col: THREE.Color,
    uvScale = 4.0,
  ): void {
    this.pushTri(ax, ay, az, bx, by, bz, cx, cy, cz, col, uvScale);
    this.pushTri(ax, ay, az, cx, cy, cz, dx, dy, dz, col, uvScale);
  }

  /** Push a per-vertex-colored triangle guaranteed to face upward (+Y). */
  pushUpTri(
    ax: number, ay: number, az: number, ca: THREE.Color,
    bx: number, by: number, bz: number, cb: THREE.Color,
    cx: number, cy: number, cz: number, cc: THREE.Color,
    uvScale = 16.0,
  ): void {
    const abx = bx - ax, aby = by - ay, abz = bz - az;
    const acx = cx - ax, acy = cy - ay, acz = cz - az;
    let nx = aby * acz - abz * acy;
    let ny = abz * acx - abx * acz;
    let nz = abx * acy - aby * acx;
    const lenSq = nx * nx + ny * ny + nz * nz;
    if (lenSq < 1e-12) return;
    const inv = 1 / Math.sqrt(lenSq);
    nx *= inv; ny *= inv; nz *= inv;
    if (ny < 0) {
      this.writeTri(ax, ay, az, ca, cx, cy, cz, cc, bx, by, bz, cb, -nx, -ny, -nz, uvScale);
      return;
    }
    this.writeTri(ax, ay, az, ca, bx, by, bz, cb, cx, cy, cz, cc, nx, ny, nz, uvScale);
  }

  toGeometry(): THREE.BufferGeometry | null {
    if (this.count === 0) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos.subarray(0, this.count * 3), 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(this.norm.subarray(0, this.count * 3), 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(this.uv.subarray(0, this.count * 2), 2));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col.subarray(0, this.count * 3), 3));
    return geo;
  }
}
