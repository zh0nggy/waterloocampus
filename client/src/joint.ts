import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const rounded = new RoundedBoxGeometry(1, 1, 1, 1, 0.23);
const smooth = new THREE.SphereGeometry(0.5, 24, 16);
const sphere = new THREE.SphereGeometry(0.5, 16, 12);
const small = new THREE.SphereGeometry(0.5, 8, 6);
const cylinder = new THREE.CylinderGeometry(1, 1, 1, 10);
const cloth = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x17181b, shininess: 16 });
const distant = new THREE.MeshLambertMaterial({ vertexColors: true });
// A soft sky reflection gives the cap, dark hair and pack distinct edges even
// when the camera is on the shaded side of the student. No extra scene lights.
cloth.onBeforeCompile = shader => {
  shader.fragmentShader = shader.fragmentShader.replace("#include <opaque_fragment>", `
    float falloff = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
    float rim = falloff * falloff * (0.48 + 0.44 * normal.y);
    outgoingLight += diffuseColor.rgb * vec3(0.12, 0.099, 0.084);
    outgoingLight += rim * (vec3(0.044, 0.058, 0.085) + diffuseColor.rgb * 0.19);
    #include <opaque_fragment>
  `);
};
const axisY = new THREE.Vector3(0, 1, 0);
type Point = THREE.Vector3Tuple;
type Ring = [y: number, radiusX: number, radiusZ: number, z?: number, x?: number, light?: number];

// A wheel or a shoe can be narrower than a single sun-shadow texel.
const contact = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
const tint = new THREE.BufferAttribute(new Float32Array(contact.getAttribute("position").count * 4), 4);
tint.setXYZW(0, 0.01, 0.02, 0.04, 0.44);
contact.setAttribute("color", tint);
const occlusion = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false });

export function groundShadow(parent: THREE.Group, width: number, depth: number): THREE.Mesh {
  const shadow = new THREE.Mesh(contact, occlusion);
  shadow.scale.set(width, 1, depth);
  shadow.position.y = 0.024;
  parent.add(shadow);
  return shadow;
}

/** Bake the fixed pieces on each moving joint into a single vertex-coloured mesh. */
export class Joint extends THREE.Group {
  private pieces: THREE.BufferGeometry[] = [];
  readonly simple: boolean;

  constructor(parent: THREE.Object3D, x = 0, y = 0, z = 0, simple: boolean = parent instanceof Joint && parent.simple) {
    super();
    this.simple = simple;
    this.position.set(x, y, z);
    parent.add(this);
  }

  private addPart(part: THREE.BufferGeometry, tint: number, lighting?: number[]): void {
    const color = new THREE.Color(tint), count = part.getAttribute("position").count;
    const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) {
      const k = lighting?.[i] ?? 1;
      colors.setXYZ(i, color.r * k, color.g * k, color.b * k);
    }
    part.setAttribute("color", colors);
    part.deleteAttribute("uv");
    if (!part.index) part.setIndex(Array.from({ length: count }, (_, i) => i));
    this.pieces.push(part);
  }

  shape(base: THREE.BufferGeometry, tint: number, pos: Point, scale: Point, rotation?: THREE.Quaternion): void {
    const part = base.clone();
    part.scale(...scale);
    if (rotation) part.applyQuaternion(rotation);
    part.translate(...pos);
    this.addPart(part, tint);
  }

  box(color: number, pos: Point, size: Point, angleX = 0, angleZ = 0): void {
    this.shape(rounded, color, pos, size, new THREE.Quaternion().setFromEuler(new THREE.Euler(angleX, 0, angleZ)));
  }

  oval(color: number, pos: Point, size: Point, angleZ = 0, angleX = 0, angleY = 0): void {
    const base = this.simple || Math.max(...size) < 0.039 ? small : Math.max(...size) > 0.18 ? smooth : sphere;
    const rotation = angleX || angleY || angleZ
      ? new THREE.Quaternion().setFromEuler(new THREE.Euler(angleX, angleY, angleZ)) : undefined;
    this.shape(base, color, pos, size, rotation);
  }

  rod(color: number, a: Point, b: Point, radius: number): void {
    const from = new THREE.Vector3(...a);
    const axis = new THREE.Vector3(...b).sub(from);
    const centre = from.addScaledVector(axis, 0.5);
    this.shape(cylinder, color, centre.toArray(), [radius, axis.length(), radius],
      new THREE.Quaternion().setFromUnitVectors(axisY, axis.normalize()));
  }

  /** Cross sections, from the hem up. A lower power flattens the sides for seams and soles. */
  loft(color: number, rows: Ring[], power = 1, segments = 20,
       paint?: (color: THREE.Color, x: number, y: number, z: number) => void): void {
    const n = this.simple ? 10 : segments;
    const xyz: number[] = [], indices: number[] = [], light: number[] = [];
    const rounded = (v: number) => Math.sign(v) * Math.abs(v) ** power;
    rows.forEach(([y, rx, rz, z = 0, x = 0, brightness = 1], level) => {
      for (let j = 0; j < n; j++) {
        const t = 2 * Math.PI * j / n;
        xyz.push(x + rx * rounded(Math.sin(t)), y, z + rz * rounded(Math.cos(t)));
        light.push(brightness);
        if (!level) continue;
        const a = (level - 1) * n + j, b = (level - 1) * n + (j + 1) % n;
        indices.push(a, b, a + n, b, b + n, a + n);
      }
    });
    // Split the two caps from the sides to retain the contour's edge normals.
    for (const top of [false, true]) {
      const edge = top ? (rows.length - 1) * n : 0;
      const first = xyz.length / 3;
      xyz.push(...xyz.slice(edge * 3, (edge + n) * 3));
      for (let i = 0; i < n; i++) {
        light.push(light[edge + i]);
        if (i > 1) indices.push(first, first + i - (top ? 1 : 0), first + i - (top ? 0 : 1));
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    this.addPart(geo, color, light);
    if (paint && !this.simple) {
      const col = geo.getAttribute("color"), tint = new THREE.Color();
      for (let i = 0; i < col.count; i++) {
        tint.fromBufferAttribute(col, i);
        paint(tint, xyz[i * 3], xyz[i * 3 + 1], xyz[i * 3 + 2]);
        col.setXYZ(i, tint.r, tint.g, tint.b);
      }
    }
  }

  /** Tapered locks of hair, piping and cords. Radii correspond to the control points. */
  curve(color: number, points: Point[], radius: number | number[], sides = 6): void {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    const steps = (points.length - 1) * (this.simple ? 1 : 3);
    const frames = path.computeFrenetFrames(steps, false);
    const xyz: number[] = [], indices: number[] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, p = path.getPointAt(t);
      const k = t * (points.length - 1), a = Math.min(points.length - 2, Math.floor(k));
      const r = typeof radius === "number" ? radius : THREE.MathUtils.lerp(radius[a], radius[a + 1], k - a);
      for (let j = 0; j < sides; j++) {
        const theta = j * 2 * Math.PI / sides;
        const vertex = p.clone().addScaledVector(frames.normals[i], r * Math.cos(theta))
          .addScaledVector(frames.binormals[i], r * Math.sin(theta));
        xyz.push(vertex.x, vertex.y, vertex.z);
        if (!i) continue;
        const u = (i - 1) * sides + j, v = (i - 1) * sides + (j + 1) % sides;
        indices.push(u, v, u + sides, v, v + sides, u + sides);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(xyz, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    this.addPart(geo, color);
  }

  finish(): void {
    if (this.pieces.length) {
      const mesh = new THREE.Mesh(mergeGeometries(this.pieces), this.simple ? distant : cloth);
      mesh.castShadow = true;
      this.add(mesh);
      this.pieces = [];
    }
    for (const child of this.children) if (child instanceof Joint) child.finish();
  }
}
