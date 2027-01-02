import * as THREE from "three";
import { HALF_WHEELBASE } from "./bicycle";
import type { Player } from "./player";
import { SCOOTER_HALF_BASE } from "./scooter";

// Footprints and wheel tracks. Every mark is kept in a list, and the ones near the
// explorer are stamped into a map from above that the snow reads its dents from.

const MARKS = 3000;
const SIZE = 2048;
/** Metres across the map. */
const SPAN = 64;
const STEP_APART = 0.3, WHEEL_APART = 0.24;
/** Seconds of heavy snow that fill a print. */
const FILL_TIME = 150;

const VERTEX = /* glsl */ `
uniform vec2 uCentre;
uniform float uFilled;
attribute vec4 aMark; // east, south, heading, and 1 for a wheel
attribute float aBorn;
varying vec2 vAt;
varying float vFresh;
varying float vWheel;
void main() {
  vFresh = clamp(1.0 - (uFilled - aBorn), 0.0, 1.0);
  vWheel = aMark.w;
  vAt = position.xy * (aMark.w > 0.5 ? vec2(0.10, 0.18) : vec2(0.15, 0.24));
  float s = sin(aMark.z), c = cos(aMark.z);
  vec2 xz = aMark.xy + vec2(c * vAt.x - s * vAt.y, -s * vAt.x - c * vAt.y);
  gl_Position = vec4((xz.x - uCentre.x) / ${(SPAN / 2).toFixed(1)}, (uCentre.y - xz.y) / ${(SPAN / 2).toFixed(1)}, 0.0, vFresh > 0.0 ? 1.0 : 0.0);
}
`;
const FRAGMENT = /* glsl */ `
varying vec2 vAt;
varying float vFresh;
varying float vWheel;
/** How far outside an oval a place is, in metres. */
float oval(vec2 p, vec2 size) { return (length(p / size) - 1.0) * size.x; }
void main() {
  float d = vWheel > 0.5 ? abs(vAt.x) - 0.03 : min(oval(vAt - vec2(0.0, 0.05), vec2(0.062, 0.105)), oval(vAt + vec2(0.0, 0.085), vec2(0.046, 0.062)));
  gl_FragColor = vec4(smoothstep(0.03, -0.022, d), smoothstep(0.085, 0.02, d), 0.0, 1.0) * vFresh;
}
`;

/** Shared with the snow, which reads its dents from it. */
export const trackUniforms = {
  uTracks: { value: null as THREE.Texture | null },
  uTracksAt: { value: new THREE.Vector2() },
};
/** Depth of the dent in red and the loose rim round it in green. */
export const TRACKS_GLSL = /* glsl */ `
uniform sampler2D uTracks;
uniform vec2 uTracksAt;
const float TRACK_TEXEL = ${(SPAN / SIZE).toFixed(6)};
vec2 tracksAt(vec2 xz) {
  vec2 uv = vec2(xz.x - uTracksAt.x, uTracksAt.y - xz.y) / ${SPAN.toFixed(1)} + 0.5, edge = abs(uv - 0.5);
  return max(edge.x, edge.y) > 0.498 ? vec2(0.0) : texture2D(uTracks, uv).rg;
}
`;

export class SnowTracks {
  private marks = new THREE.InstancedBufferAttribute(new Float32Array(MARKS * 4), 4);
  private born = new THREE.InstancedBufferAttribute(new Float32Array(MARKS), 1);
  private next = 0;
  private count = 0;
  /** Rises as snow falls. A print is gone once it has risen by 1. */
  private filled = 0;
  private drawnAt = 0;
  private stale = true;
  private lying = 0;
  private feet = [new THREE.Vector2(Infinity), new THREE.Vector2(Infinity)];
  private wheels = new THREE.Vector2(Infinity);
  private heading = 0;
  private wasGrounded = true;
  private target = new THREE.WebGLRenderTarget(SIZE, SIZE, { format: THREE.RGFormat, depthBuffer: false });
  private geometry = new THREE.InstancedBufferGeometry();
  private material = new THREE.ShaderMaterial({
    uniforms: { uCentre: trackUniforms.uTracksAt, uFilled: { value: 0 } },
    vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide,
    depthTest: false, depthWrite: false, toneMapped: false, transparent: true,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
  });
  private stage = new THREE.Scene();
  private eye = new THREE.Camera();

  constructor(private renderer: THREE.WebGLRenderer) {
    const quad = new THREE.PlaneGeometry(2, 2);
    this.geometry.setIndex(quad.index);
    this.geometry.setAttribute("position", quad.getAttribute("position"));
    this.geometry.setAttribute("aMark", this.marks);
    this.geometry.setAttribute("aBorn", this.born);
    this.geometry.instanceCount = 0;
    const mesh = new THREE.Mesh(this.geometry, this.material);
    mesh.frustumCulled = false;
    this.stage.add(mesh);
    trackUniforms.uTracks.value = this.target.texture;
  }

  private stamp(x: number, z: number, heading: number, wheel: number): void {
    this.marks.setXYZW(this.next, x, z, heading, wheel);
    this.born.setX(this.next, this.filled);
    this.marks.addUpdateRange(this.next * 4, 4);
    this.born.addUpdateRange(this.next, 1);
    this.marks.needsUpdate = this.born.needsUpdate = true;
    this.next = (this.next + 1) % MARKS;
    this.geometry.instanceCount = this.count = Math.min(MARKS, this.count + 1);
    this.stale = true;
  }

  /** Leave marks where the explorer walks or rides. */
  record({ position, facing, grounded, riding, character }: Player): void {
    const steps = character.takeSteps();
    const landed = grounded && !this.wasGrounded;
    this.wasGrounded = grounded;
    if (this.lying < 0.08 || !grounded) return;
    if (riding) {
      const base = character.scooter.visible ? SCOOTER_HALF_BASE : HALF_WHEELBASE, { x, y: z } = this.wheels;
      const far = Math.hypot(position.x - x, position.z - z);
      if (far < WHEEL_APART) return;
      // A slow frame can cover a few metres, so fill in the way from the last mark. Anything longer is a jump.
      const count = far < 6 ? Math.ceil(far / WHEEL_APART) : 1;
      const turn = count > 1 ? Math.atan2(Math.sin(facing - this.heading), Math.cos(facing - this.heading)) : 0;
      for (let i = count - 1; i >= 0; i--) {
        const back = i / count, heading = facing - turn * back;
        const cx = i ? position.x + (x - position.x) * back : position.x, cz = i ? position.z + (z - position.z) * back : position.z;
        for (const end of [-base, base]) this.stamp(cx + Math.sin(heading) * end, cz + Math.cos(heading) * end, heading, 1);
      }
      this.wheels.set(position.x, position.z);
      this.heading = facing;
      return;
    }
    if (landed) {
      for (const side of [-0.1, 0.1]) this.stamp(position.x + Math.cos(facing) * side, position.z - Math.sin(facing) * side, facing, 0);
    }
    for (const { foot, x, z } of steps) {
      const last = this.feet[foot];
      if (Math.hypot(x - last.x, z - last.y) < STEP_APART) continue;
      last.set(x, z);
      // The ankle sits behind the middle of the sole.
      this.stamp(x - Math.sin(facing) * 0.05, z - Math.cos(facing) * 0.05, facing, 0);
    }
  }

  update(dt: number, lying: number, falling: number, focus: THREE.Vector3): void {
    this.lying = lying;
    if (lying < 0.02) {
      if (this.count) { this.geometry.instanceCount = this.count = this.next = 0; this.stale = true; }
    } else {
      this.filled += (dt * falling) / FILL_TIME;
    }
    const at = trackUniforms.uTracksAt.value;
    const moved = Math.abs(focus.x - at.x) > 10 || Math.abs(focus.z - at.y) > 10;
    if (!this.stale && !(this.count && (moved || this.filled - this.drawnAt > 0.02))) return;
    const texel = SPAN / SIZE;
    if (moved) at.set(Math.round(focus.x / texel) * texel, Math.round(focus.z / texel) * texel);
    this.stale = false;
    this.drawnAt = this.material.uniforms.uFilled.value = this.filled;
    const { renderer } = this, before = renderer.getRenderTarget(), clear = renderer.getClearAlpha();
    renderer.setRenderTarget(this.target);
    renderer.setClearAlpha(0);
    renderer.clear();
    if (this.count) renderer.render(this.stage, this.eye);
    renderer.setRenderTarget(before);
    renderer.setClearAlpha(clear);
  }
}
