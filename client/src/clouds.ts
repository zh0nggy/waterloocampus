import * as THREE from "three";
import type { WeatherLook } from "./weatherLook";

// Ray-marched clouds after "The Real-time Volumetric Cloudscapes of Horizon Zero
// Dawn" (Schneider and Vos, 2015). The march is far too slow to run for every
// pixel of every frame in a browser, so it fills a map of the whole sky one strip
// at a time. The sky dome fades between the last two finished maps.

const SKY_SIZE = 1280;
const STRIPS = 40;
const NOISE_SIZE = 96;
const SHADOW_SIZE = 256;
/** Metres covered by the map of cloud shadows, centred on the campus origin. */
export const SHADOW_SPAN = 4096;

const FULLSCREEN_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/** Perlin-Worley noise in red and three octaves of Worley noise in green, blue and alpha. It repeats in every direction. */
const NOISE_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform float uSlice;

vec3 hash33(vec3 p) {
  uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673U, 3812015801U, 2798796415U);
  q = (q.x ^ q.y ^ q.z) * uvec3(1597334673U, 3812015801U, 2798796415U);
  return vec3(q) * (1.0 / 4294967295.0);
}

float gradientAt(vec3 cell, vec3 corner, vec3 f, float period) {
  return dot(hash33(mod(cell + corner, period)) * 2.0 - 1.0, f - corner);
}

float perlin(vec3 x, float period) {
  x *= period;
  vec3 i = floor(x), f = fract(x), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(mix(gradientAt(i, vec3(0, 0, 0), f, period), gradientAt(i, vec3(1, 0, 0), f, period), u.x),
        mix(gradientAt(i, vec3(0, 1, 0), f, period), gradientAt(i, vec3(1, 1, 0), f, period), u.x), u.y),
    mix(mix(gradientAt(i, vec3(0, 0, 1), f, period), gradientAt(i, vec3(1, 0, 1), f, period), u.x),
        mix(gradientAt(i, vec3(0, 1, 1), f, period), gradientAt(i, vec3(1, 1, 1), f, period), u.x), u.y),
    u.z);
}

float worley(vec3 x, float period) {
  x *= period;
  vec3 i = floor(x), f = fract(x);
  float best = 1.0;
  for (int a = -1; a <= 1; a++) for (int b = -1; b <= 1; b++) for (int c = -1; c <= 1; c++) {
    vec3 o = vec3(a, b, c), d = o + hash33(mod(i + o, period)) - f;
    best = min(best, dot(d, d));
  }
  return 1.0 - sqrt(best);
}

void main() {
  vec3 p = vec3(vUv, uSlice);
  float w4 = worley(p, 4.0), w8 = worley(p, 8.0), w16 = worley(p, 16.0), w32 = worley(p, 32.0);
  vec3 billows = vec3(
    w4 * 0.625 + w8 * 0.25 + w16 * 0.125,
    w8 * 0.625 + w16 * 0.25 + w32 * 0.125,
    w16 * 0.7 + w32 * 0.3);
  float smoothNoise = 0.0, weight = 0.55;
  for (float period = 4.0; period < 40.0; period *= 2.0) {
    smoothNoise += perlin(p, period) * weight;
    weight *= 0.5;
  }
  smoothNoise = clamp(smoothNoise * 0.9 + 0.5, 0.0, 1.0);
  // Billows widen the smooth noise, which keeps it connected and rounds it off.
  float shape = billows.x + smoothNoise * (1.0 - billows.x);
  gl_FragColor = vec4(shape, billows);
}
`;

/** Directions of the upper half of the sky laid out on a square. */
export const SKY_MAP_GLSL = /* glsl */ `
vec2 skyMapUv(vec3 dir) {
  vec2 p = dir.xz / (abs(dir.x) + abs(dir.y) + abs(dir.z));
  return vec2(p.x + p.y, p.x - p.y) * 0.5 + 0.5;
}
`;

const DENSITY_GLSL = /* glsl */ `
uniform highp sampler3D uNoise;
uniform vec2 uDrift;
uniform float uCoverage;
uniform float uSheet;
uniform float uStorm;
uniform float uTime;

const float CLOUD_BASE = 1100.0;
float cloudDepth() { return mix(mix(1350.0, 700.0, uSheet), 2200.0, uStorm); }

float remap01(float x, float low, float high) {
  return clamp((x - low) / max(high - low, 1e-4), 0.0, 1.0);
}

/** Density at a place in the cloud layer, with its height from 0 at the base to 1 at the top. */
float cloudDensity(vec3 p, float h, bool fine) {
  vec3 q = vec3(p.x + uDrift.x, p.y, p.z + uDrift.y);
  float tile = mix(4700.0, 7800.0, uSheet);
  vec4 n = texture(uNoise, q / tile);
  // Wide patches of more and less cloud, so the noise is not seen to repeat.
  float patches = texture(uNoise, vec3(q.x / 21000.0, 0.31, q.z / 21000.0)).g;
  float broken = (1.0 - uSheet) * (1.0 - 0.8 * uStorm);
  // Past 1 it closes the last gaps.
  float cover = clamp(uCoverage * (0.8 + 0.2 * uCoverage) + (patches - 0.52) * 2.2 * uCoverage * broken, 0.0, 1.0) + 0.14 * max(uStorm, uSheet * smoothstep(0.85, 0.95, uCoverage));

  // Heaps grow taller in the middle of a patch.
  float tall = mix(0.45, 1.0, smoothstep(0.35, 0.65, patches));
  float heap = smoothstep(0.0, 0.06, h) * (1.0 - smoothstep(0.1, tall, h) * 0.9);
  float layer = smoothstep(0.0, 0.15, h) * (1.0 - smoothstep(0.6, 1.0, h));
  float profile = mix(heap, layer, uSheet);

  float wide = texture(uNoise, q / (tile * 2.3) + 0.37).g;
  float shape = remap01(n.r, 0.5, 0.92) * 0.62 + n.g * 0.3 + wide * 0.28;
  float body = remap01(shape * profile, mix(0.80, 0.14, cover), mix(1.0, 0.62, cover));
  body *= smoothstep(0.0, 0.06, cover) * smoothstep(1.0, 0.9, h);
  if (body <= 0.0) return 0.0;
  if (fine) {
    vec4 d = texture(uNoise, (q + vec3(0.0, -uTime * 2.0, 0.0)) / 830.0);
    float detail = d.g * 0.65 + d.b * 0.35;
    // Wisps hang under the cloud and billows crown it.
    detail = mix(1.0 - detail, detail, clamp(h * 6.0, 0.0, 1.0));
    body = remap01(body, (1.0 - detail) * mix(0.72, 0.45, uSheet), 1.0);
    body = min(1.0, body * mix(2.2, 1.2, uSheet));
  }
  return body;
}
`;

const MARCH_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform vec3 uLightDir;
uniform vec2 uEye;
${DENSITY_GLSL}

const float EARTH = 6371000.0;
const int STEPS = 72;

float shellDistance(float up, float height) {
  // Distance to a shell above a round earth. The plain formula loses all its digits at this scale.
  float b = EARTH * up;
  return (2.0 * EARTH * height + height * height) / (b + sqrt(b * b + 2.0 * EARTH * height + height * height));
}

float altitude(vec3 p) { return p.y + dot(p.xz, p.xz) / (2.0 * EARTH); }

void main() {
  vec2 t = vUv * 2.0 - 1.0;
  vec2 p = vec2(t.x + t.y, t.x - t.y) * 0.5;
  vec3 dir = normalize(vec3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y));
  gl_FragColor = vec4(0.0);
  if (dir.y < 0.006) return;

  float depth = cloudDepth();
  float near = shellDistance(dir.y, CLOUD_BASE), far = min(shellDistance(dir.y, CLOUD_BASE + depth), near + 9000.0);
  if (near > 60000.0) return;
  float stride = (far - near) / float(STEPS);
  // The offset hides the bands between steps. It stays put, so it can't be seen to crawl.
  float jitter = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  float along = near + stride * jitter;

  float extinction = mix(0.013, 0.016, uStorm);
  float through = 1.0, haze = 0.0;
  vec2 light = vec2(0.0);
  for (int i = 0; i < STEPS; i++) {
    vec3 at = dir * along;
    float h = (altitude(at) - CLOUD_BASE) / depth;
    at.xz += uEye;
    float density = h > 0.0 && h < 1.0 ? cloudDensity(at, h, true) : 0.0;
    if (density > 0.001) {
      float shade = 0.0, reach = 40.0;
      for (int j = 0; j < 5; j++) {
        vec3 s = at + uLightDir * reach;
        float sh = h + uLightDir.y * reach / depth;
        if (sh > 1.0) break;
        shade += cloudDensity(s, sh, j < 2) * reach * 0.62;
        reach *= 1.85;
      }
      shade *= extinction * 0.55;
      // Light that bounced about inside the cloud goes much deeper than direct light.
      float direct = exp(-shade) * 0.62 + exp(-shade * 0.18) * 0.38;
      float edges = 1.0 - 0.45 * exp(-density * 9.0);
      float ambient = mix(0.72, 1.0, smoothstep(0.0, 0.6, h)) * mix(1.0, 0.85, density);
      // Under a closed sky the deep parts show as dark folds.
      float closed = max(uSheet, uStorm);
      if (closed > 0.05) {
        vec3 q = vec3(at.x + uDrift.x, 900.0, at.z + uDrift.y);
        float fold = texture(uNoise, q / 5200.0).g * 0.65 + texture(uNoise, q / 1900.0).g * 0.35;
        ambient *= 1.0 - closed * mix(0.42, 0.6, uStorm) * smoothstep(0.36, 0.62, fold) * (1.0 - 0.6 * h);
      }
      float stop = exp(-density * extinction * stride);
      float kept = through * (1.0 - stop);
      light += kept * vec2(direct * edges, ambient);
      haze += kept * (1.0 - exp(-along / 21000.0));
      through *= stop;
      if (through < 0.012) { through = 0.0; break; }
    }
    along += stride;
  }
  float seen = smoothstep(0.006, 0.05, dir.y);
  gl_FragColor = vec4(light, haze, 1.0 - through) * seen;
}
`;

/** How much sunlight gets through the clouds to each part of the ground. */
const SHADOW_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform vec3 uLightDir;
${DENSITY_GLSL}

void main() {
  vec2 ground = (vUv - 0.5) * ${SHADOW_SPAN.toFixed(1)};
  float depth = cloudDepth(), sum = 0.0;
  for (int i = 0; i < 10; i++) {
    float h = (float(i) + 0.5) / 10.0;
    float up = CLOUD_BASE + h * depth;
    sum += cloudDensity(vec3(ground.x, up, ground.y) + vec3(uLightDir.x, 0.0, uLightDir.z) * (up / uLightDir.y), h, false);
  }
  float open = exp(-sum * depth * 0.1 * 0.009);
  gl_FragColor = vec4(open, open, open, 1.0);
}
`;

/** Values that other shaders read. The objects stay the same, so any number of materials can share them. */
export interface CloudUniforms {
  uCloudsOld: { value: THREE.Texture | null };
  uCloudsNew: { value: THREE.Texture | null };
  uCloudsMix: { value: number };
  uCloudShade: { value: THREE.Texture | null };
  /** Metres that the clouds have moved since their shadows were drawn. */
  uCloudShadeShift: { value: THREE.Vector2 };
  uCloudNoise: { value: THREE.Texture | null };
}

export class Clouds {
  readonly uniforms: CloudUniforms;
  /** Metres that the clouds have drifted. */
  readonly drift = new THREE.Vector2(1800, 950);
  private noise = new THREE.WebGL3DRenderTarget(NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, { depthBuffer: false });
  private maps = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(SKY_SIZE, SKY_SIZE, {
    type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false,
  }));
  private shade = new THREE.WebGLRenderTarget(SHADOW_SIZE, SHADOW_SIZE, { depthBuffer: false });
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>(new THREE.PlaneGeometry(2, 2));
  private march: THREE.ShaderMaterial;
  private cast: THREE.ShaderMaterial;
  private strip = 0;
  private time = 0;
  private look = {
    uNoise: { value: null as THREE.Texture | null },
    uDrift: { value: this.drift.clone() },
    uLightDir: { value: new THREE.Vector3(0, 1, 0) },
    uEye: { value: new THREE.Vector2() },
    uCoverage: { value: 0 },
    uSheet: { value: 0 },
    uStorm: { value: 0 },
    uTime: { value: 0 },
  };

  constructor(private renderer: THREE.WebGLRenderer) {
    // The target makes its own texture and passes over these when they are given as options.
    const noise = this.noise.texture as THREE.Data3DTexture;
    noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping;
    noise.minFilter = noise.magFilter = THREE.LinearFilter;
    this.look.uNoise.value = this.noise.texture;
    const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
      vertexShader: FULLSCREEN_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    });
    this.march = pass(MARCH_FRAGMENT, this.look);
    this.cast = pass(SHADOW_FRAGMENT, this.look);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
    this.uniforms = {
      uCloudsOld: { value: this.maps[0].texture },
      uCloudsNew: { value: this.maps[1].texture },
      uCloudsMix: { value: 1 },
      uCloudShade: { value: this.shade.texture },
      uCloudShadeShift: { value: new THREE.Vector2() },
      uCloudNoise: { value: this.noise.texture },
    };

    const slice = { value: 0 };
    const bake = pass(NOISE_FRAGMENT, { uSlice: slice });
    this.isolated(() => {
      this.quad.material = bake;
      for (let i = 0; i < NOISE_SIZE; i++) {
        slice.value = (i + 0.5) / NOISE_SIZE;
        this.renderer.setRenderTarget(this.noise, i);
        this.renderer.render(this.scene, this.camera);
      }
    });
    bake.dispose();
  }

  /** Move the clouds on and draw the next strip of the sky. */
  update(dt: number, look: WeatherLook, light: THREE.Vector3, eye: THREE.Vector3): void {
    // Wind is a good deal stronger up there, and a little more than that reads better from the ground.
    this.drift.x -= dt * (look.windEast * 2.6 + 3);
    this.drift.y += dt * (look.windNorth * 2.6 + 1);
    this.time += dt;
    this.isolated(() => {
      if (this.strip === 0) this.begin(look, light, eye);
      this.draw(this.strip, 1);
    });
    this.uniforms.uCloudShadeShift.value.copy(this.drift).sub(this.look.uDrift.value);
    this.strip++;
    this.uniforms.uCloudsMix.value = this.strip / STRIPS;
    if (this.strip === STRIPS) this.finish();
  }

  /** Draw the whole sky at once, for the first frame and after a sudden change. */
  redraw(look: WeatherLook, light: THREE.Vector3, eye: THREE.Vector3): void {
    this.isolated(() => {
      this.begin(look, light, eye);
      this.draw(0, STRIPS);
    });
    this.finish();
    this.uniforms.uCloudsOld.value = this.uniforms.uCloudsNew.value;
  }

  private begin(look: WeatherLook, light: THREE.Vector3, eye: THREE.Vector3): void {
    this.look.uCoverage.value = look.coverage;
    this.look.uSheet.value = look.sheet;
    this.look.uStorm.value = look.storm;
    this.look.uTime.value = this.time;
    this.look.uDrift.value.copy(this.drift);
    this.look.uLightDir.value.copy(light).normalize();
    this.look.uEye.value.set(eye.x, eye.z);
    this.quad.material = this.cast;
    this.renderer.setRenderTarget(this.shade);
    this.renderer.render(this.scene, this.camera);
  }

  private draw(first: number, count: number): void {
    const target = this.maps[2], height = SKY_SIZE / STRIPS;
    target.scissorTest = true;
    target.scissor.set(0, first * height, SKY_SIZE, count * height);
    this.quad.material = this.march;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  private finish(): void {
    this.maps.push(this.maps.shift()!);
    this.uniforms.uCloudsOld.value = this.maps[0].texture;
    this.uniforms.uCloudsNew.value = this.maps[1].texture;
    this.uniforms.uCloudsMix.value = 0;
    this.strip = 0;
  }

  /** Draw off screen and leave the renderer as it was. */
  private isolated(work: () => void): void {
    const { renderer } = this, target = renderer.getRenderTarget(), clear = renderer.autoClear;
    renderer.autoClear = false;
    work();
    renderer.setRenderTarget(target);
    renderer.autoClear = clear;
  }
}
