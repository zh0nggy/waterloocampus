import * as THREE from "three";
import { SHADOW_SPAN, SKY_MAP_GLSL, type CloudUniforms } from "./clouds";
import type { GroundCover } from "./weatherLook";

// Weather on the ground: drifting cloud shadows, wet surfaces, puddles with
// ripples, and settled snow. The wet look follows Lagarde's "Water drop" articles
// (2012 and 2013). A depth map from above, which that game used for its rain,
// keeps the ground dry and bare under roofs.

/** Meshes on this layer keep the rain and snow off what is below them. */
export const ROOF_LAYER = 1;

const SHELTER_SIZE = 1024;
/** Metres across the depth map. */
export const SHELTER_SPAN = 200;
const SHELTER_RANGE = 260;

/** Height of the highest roof over a place, from the depth map. */
export const SHELTER_GLSL = /* glsl */ `
uniform highp sampler2D uShelter;
uniform vec3 uShelterAt; // centre in x and z, and the height of the camera
uniform float uShelterReady;

vec2 shelterUv(vec2 xz) { return vec2(xz.x - uShelterAt.x, uShelterAt.y - xz.y) / ${SHELTER_SPAN.toFixed(1)} + 0.5; }
float roofHeight(vec2 uv) { return uShelterAt.z - texture2D(uShelter, uv).r * ${SHELTER_RANGE.toFixed(1)}; }
`;

const uniforms = {
  uShelter: { value: null as THREE.Texture | null },
  uShelterAt: { value: new THREE.Vector3() },
  uShelterReady: { value: 0 },
  uWeatherTime: { value: 0 },
  /** Wetness, puddles, snow and falling rain. */
  uGround: { value: new THREE.Vector4() },
  uShadeStrength: { value: 0 },
  uTowardLight: { value: new THREE.Vector3(0, 1, 0) },
  uSkyTop: { value: new THREE.Color() },
  uSkySide: { value: new THREE.Color() },
  uCloudLit: { value: new THREE.Color() },
  uCloudDark: { value: new THREE.Color() },
  uSparkle: { value: 0 },
  /** How much direct light there is to shine back from wet ground. */
  uShine: { value: 0 },
  uGrain: { value: null as THREE.Texture | null },
  uCloudShade: { value: null as THREE.Texture | null },
  uCloudShadeShift: { value: new THREE.Vector2() },
  uCloudsNew: { value: null as THREE.Texture | null },
};
/** Shared by every surface, so a change here reaches all of them. */
export const surfaceUniforms = uniforms;

const COMMON = /* glsl */ `
uniform sampler2D uCloudShade;
uniform vec2 uCloudShadeShift;
uniform float uShadeStrength;
vec3 weatherAt() { return cameraPosition - vViewPosition * mat3(viewMatrix); }
float cloudShade(vec3 at) {
  return mix(1.0, texture2D(uCloudShade, (at.xz + uCloudShadeShift) / ${SHADOW_SPAN.toFixed(1)} + 0.5).r, uShadeStrength);
}
`;

const GROUND = /* glsl */ `
uniform float uWeatherTime;
uniform vec4 uGround;
uniform vec3 uSkyTop;
uniform vec3 uSkySide;
uniform vec3 uCloudLit;
uniform vec3 uCloudDark;
uniform float uSparkle;
uniform float uShine;
uniform sampler2D uGrain;
uniform sampler2D uCloudsNew;
${SHELTER_GLSL}
${SKY_MAP_GLSL}

/** 1 in the open, 0 under a roof, with a soft edge. */
float openSky(vec3 at) {
  vec2 uv = shelterUv(at.xz), edge = abs(uv - 0.5);
  if (uShelterReady < 0.5 || max(edge.x, edge.y) > 0.495) return 1.0;
  vec2 grid = uv * ${SHELTER_SIZE.toFixed(1)} - 0.5, f = fract(grid), cell = (floor(grid) + 0.5) / ${SHELTER_SIZE.toFixed(1)};
  const float one = ${(1 / SHELTER_SIZE).toFixed(8)};
  vec4 roofs = vec4(roofHeight(cell), roofHeight(cell + vec2(one, 0.0)), roofHeight(cell + vec2(0.0, one)), roofHeight(cell + one));
  vec4 open = step(roofs, vec4(at.y + 0.45));
  float here = mix(mix(open.x, open.y, f.x), mix(open.z, open.w, f.x), f.y);
  return mix(here, 1.0, smoothstep(0.42, 0.495, max(edge.x, edge.y)));
}

vec3 skyColour(vec3 dir) {
  float up = max(dir.y, 0.0);
  vec3 sky = mix(uSkySide, uSkyTop, pow(up, 0.6));
  vec4 cloud = texture2D(uCloudsNew, skyMapUv(vec3(dir.x, max(up, 0.02), dir.z)));
  return sky * (1.0 - cloud.a) + uCloudLit * cloud.r + uCloudDark * cloud.g;
}

/** Slope of the rings that raindrops leave on water. Each cell of the grid has one drop at a time. */
vec2 rainRings(vec2 at) {
  vec2 slope = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    vec2 p = at * (i == 0 ? 2.6 : 3.7) + float(i) * 17.3, cell = floor(p);
    vec3 r = fract(sin(vec3(dot(cell, vec2(12.99, 78.23)), dot(cell, vec2(39.35, 11.14)), dot(cell, vec2(73.16, 52.24)))) * 4375.85);
    float age = fract(uWeatherTime * (0.9 + 0.35 * r.z) + r.z * 7.0);
    vec2 away = fract(p) - 0.3 - 0.4 * r.xy;
    float d = length(away), wave = d - age * 0.42;
    float ring = sin(wave * 48.0) * smoothstep(0.1, 0.0, abs(wave)) * (1.0 - age) * smoothstep(0.5, 0.35, d);
    slope += away / max(d, 0.02) * ring;
  }
  return slope;
}
`;

/** Runs once the normal is known, and before any light falls on the surface. */
const APPLY = /* glsl */ `
vec3 wxAt = weatherAt();
float wxSun = cloudShade(wxAt);
float wxMirror = 0.0, wxSnow = 0.0;
#ifdef WEATHER_GROUND
vec3 wxUp = normal * mat3(viewMatrix);
float wxFar = length(vViewPosition);
#ifdef WEATHER_WATER
  wxMirror = 1.0;
  if (uGround.w > 0.01 && wxFar < 24.0) {
    vec2 rings = rainRings(wxAt.xz) * uGround.w * 0.35 * (1.0 - wxFar / 24.0);
    normal = normalize(normal + mat3(viewMatrix) * vec3(rings.x, 0.0, rings.y));
  }
#else
if (max(uGround.x, max(uGround.y, uGround.z)) > 0.004) {
  float wxOpen = openSky(wxAt);
  float wxGreen = smoothstep(0.015, 0.07, diffuseColor.g - max(diffuseColor.r, diffuseColor.b));
  vec4 wxWide = texture2D(uGrain, wxAt.xz * 0.043), wxFine = texture2D(uGrain, wxAt.xz * 0.61 + wxAt.y * 0.2);

  // Snow settles on what faces up. Feet and salt keep the paving thinner than the lawns.
  #ifdef WEATHER_LEAVES
    // Crowns are open underneath, and their inner walls lean up a little.
    float wxLies = smoothstep(0.64, 0.76, wxUp.y + (wxFine.g - 0.5) * 0.1);
  #else
    float wxLies = smoothstep(0.38, 0.72, wxUp.y + (wxFine.g - 0.5) * 0.22);
  #endif
  float wxDeep = uGround.z * mix(1.05, 1.5, wxGreen);
  float wxPatch = wxWide.r * 0.62 + wxFine.r * 0.38;
  wxSnow = wxLies * wxOpen * smoothstep(0.0, 0.26, wxDeep - 0.12 - wxPatch * 0.85) * step(0.004, uGround.z);

  // Water darkens rough, porous surfaces most and makes them smoother.
  float wxWet = uGround.x * mix(0.3, 1.0, wxOpen) * mix(0.5, 1.0, smoothstep(0.0, 0.6, wxUp.y));
  wxWet = max(wxWet, smoothstep(0.0, 0.5, uGround.z) * wxOpen * 0.55 * step(0.6, wxUp.y));
  float wxPool = 0.0;
  if (uGround.y > 0.01 && wxUp.y > 0.9) {
    float low = wxWide.g * 0.8 + wxFine.b * 0.2;
    wxPool = smoothstep(0.0, 0.07, uGround.y * 0.46 + 0.04 - low) * smoothstep(0.965, 0.995, wxUp.y) * (1.0 - wxGreen) * wxOpen * (1.0 - wxSnow);
  }
  float wxPores = 0.8;
  #ifdef STANDARD
    wxPores = clamp((roughnessFactor - 0.4) / 0.4, 0.0, 1.0);
    roughnessFactor = mix(roughnessFactor, mix(roughnessFactor * 0.6, 0.3, wxPool), wxWet * uShine);
  #endif
  diffuseColor.rgb *= mix(1.0, mix(1.0, mix(0.68, 0.88, wxGreen), wxPores), wxWet);
  diffuseColor.rgb *= 1.0 - 0.3 * wxPool;
  wxMirror = max(wxPool, wxWet * 0.3 * (1.0 - wxGreen) * smoothstep(0.5, 0.95, wxUp.y)) * (1.0 - wxSnow);

  vec3 wxTilt = vec3(0.0);
  if (wxPool > 0.01) {
    normal = normalize(mix(normal, mat3(viewMatrix) * vec3(0.0, 1.0, 0.0), wxPool));
    if (uGround.w > 0.01 && wxFar < 16.0) {
      vec2 rings = rainRings(wxAt.xz) * wxPool * min(1.0, uGround.w * 1.6) * 0.5 * (1.0 - wxFar / 16.0);
      wxTilt = vec3(rings.x, 0.0, rings.y);
    }
  }
  if (wxSnow > 0.0) {
    vec3 wxWhite = mix(vec3(0.78, 0.83, 0.90), vec3(0.90, 0.93, 0.97), smoothstep(0.25, 0.75, wxFine.r * 0.5 + wxWide.b * 0.5));
    diffuseColor.rgb = mix(diffuseColor.rgb, wxWhite, wxSnow);
    wxTilt += vec3(wxFine.g - 0.5, 0.0, wxFine.b - 0.5) * 0.5 * wxSnow * smoothstep(60.0, 10.0, wxFar);
    #ifdef STANDARD
      roughnessFactor = mix(roughnessFactor, 0.95, wxSnow);
      metalnessFactor *= 1.0 - wxSnow;
    #endif
  }
  normal = normalize(normal + mat3(viewMatrix) * wxTilt);
}
#endif
#endif
`;

const FINISH = /* glsl */ `
#ifdef WEATHER_GROUND
if (wxMirror > 0.003) {
  vec3 wxView = normalize(wxAt - cameraPosition), wxFace = normalize(normal * mat3(viewMatrix));
  vec3 wxBounce = reflect(wxView, wxFace);
  float wxGraze = 1.0 - clamp(dot(-wxView, wxFace), 0.0, 1.0);
  // A true reflection straight down would be 2 %. A little more reads better with these flat colours.
  float wxShare = (0.06 + 0.86 * wxGraze * wxGraze * wxGraze * wxGraze) * wxMirror;
  outgoingLight = mix(outgoingLight, skyColour(wxBounce), wxShare);
}
if (wxSnow > 0.5 && uSparkle > 0.01 && wxFar < 22.0) {
  vec2 wxGrid = floor(wxAt.xz * 26.0);
  float wxGlint = fract(sin(dot(wxGrid, vec2(12.9898, 78.233)) + dot(floor(cameraPosition.xz * 5.0), vec2(3.1, 5.7))) * 43758.5453);
  outgoingLight += vec3(1.0, 0.97, 0.9) * step(0.994, wxGlint) * smoothstep(0.24, 0.08, length(fract(wxAt.xz * 26.0) - 0.5)) * uSparkle * wxSun * (1.0 - wxFar / 22.0);
}
#endif
`;

type Surface = "ground" | "water" | "foliage";

/** The normals of inside-out crowns push the lookup of the shadow the wrong way, which draws stripes. Step towards the light instead. */
function shadeCrowns(shader: THREE.WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = "uniform vec3 uTowardLight;\n" + shader.vertexShader.replace("#include <shadowmap_vertex>",
    THREE.ShaderChunk.shadowmap_vertex.replace("shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias", "uTowardLight * 0.4"));
}

function patch(shader: THREE.WebGLProgramParametersWithUniforms, defines: string): void {
  if (!shader.fragmentShader.includes("#include <lights_fragment_begin>")) return;
  Object.assign(shader.uniforms, uniforms);
  const lights = THREE.ShaderChunk.lights_fragment_begin.replace(
    "getDirectionalLightInfo( directionalLight, directLight );",
    "getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= wxSun;",
  );
  shader.fragmentShader = defines + shader.fragmentShader
    .replace("void main() {", COMMON + (defines ? GROUND : "") + "\nvoid main() {")
    .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + APPLY)
    .replace("#include <lights_fragment_begin>", lights)
    .replace("#include <opaque_fragment>", FINISH + "\n#include <opaque_fragment>");
}

/** Cloud shadows and nothing else, for a material that looks after its own weather. */
export const shadeByClouds = (shader: THREE.WebGLProgramParametersWithUniforms): void => patch(shader, "");

const treated = new WeakSet<THREE.Material>();

/** Let rain and snow settle on a material. Call it before the material is first drawn. */
export function weatherMaterial(material: THREE.Material, surface: Surface = "ground"): void {
  if (treated.has(material) || !(material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshLambertMaterial)) return;
  treated.add(material);
  if (surface === "water" && material.normalMap) ripples.add(material.normalMap);
  const own = Object.hasOwn(material, "onBeforeCompile") ? material.onBeforeCompile : undefined;
  const key = own ? material.customProgramCacheKey() : "";
  const defines = "#define WEATHER_GROUND\n" + (surface === "water" ? "#define WEATHER_WATER\n" : surface === "foliage" ? "#define WEATHER_LEAVES\n" : "");
  material.onBeforeCompile = (shader, renderer) => {
    own?.call(material, shader, renderer);
    patch(shader, defines);
    if (surface === "foliage") shadeCrowns(shader);
  };
  // Many crowns are wound inside out, which showed the inner far side of the tree and would put the snow there too.
  if (surface === "foliage") material.side = THREE.DoubleSide;
  material.customProgramCacheKey = () => `${key}|weather-${surface}`;
}

let shelterStale = true;
/** Look from above again, because the scenery changed. */
export function shelterChanged(): void { shelterStale = true; }
/** The ripples of lakes and creeks, which drift slowly. */
const ripples = new Set<THREE.Texture>();
let installed = false;

/** Give people, bikes and anything else lit by the sun the same cloud shadows as the ground they are on. */
function shadeEverything(): void {
  if (installed) return;
  installed = true;
  for (const type of [THREE.MeshStandardMaterial, THREE.MeshLambertMaterial]) {
    type.prototype.onBeforeCompile = shadeByClouds;
    type.prototype.customProgramCacheKey = () => "weather-shade";
  }
}

/** A small repeating noise for the edges of puddles and snow. */
function grainTexture(): THREE.DataTexture {
  const size = 128, data = new Uint8Array(size * size * 4);
  let seed = 20261231;
  const random = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let channel = 0; channel < 4; channel++) {
    const sum = new Float32Array(size * size);
    for (let period = 4, weight = 0.5; period <= 64; period *= 2, weight *= 0.55) {
      const grid = Float32Array.from({ length: period * period }, random);
      const at = (x: number, y: number) => grid[(y % period) * period + (x % period)];
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const gx = (x / size) * period, gy = (y / size) * period, ix = Math.floor(gx), iy = Math.floor(gy);
        const fx = gx - ix, fy = gy - iy, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
        const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u, low = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
        sum[y * size + x] += (top + (low - top) * v) * weight;
      }
    }
    // Spread the values evenly, so a threshold covers the share of the ground it names.
    const order = Uint32Array.from(sum.keys()).sort((a, b) => sum[a] - sum[b]);
    order.forEach((i, rank) => { data[i * 4 + channel] = Math.round((rank / (order.length - 1)) * 255); });
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export class WeatherSurfaces {
  private camera = new THREE.OrthographicCamera(-SHELTER_SPAN / 2, SHELTER_SPAN / 2, SHELTER_SPAN / 2, -SHELTER_SPAN / 2, 0, SHELTER_RANGE);
  private target = new THREE.WebGLRenderTarget(SHELTER_SIZE, SHELTER_SIZE, {
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    depthTexture: new THREE.DepthTexture(SHELTER_SIZE, SHELTER_SIZE),
  });
  private depthOnly = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
  private wait = 0;
  /** How many times the map of roofs has been drawn. */
  looks = 0;

  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, clouds: CloudUniforms) {
    shadeEverything();
    uniforms.uGrain.value = grainTexture();
    uniforms.uShelter.value = this.target.depthTexture;
    uniforms.uCloudShade.value = clouds.uCloudShade.value;
    uniforms.uCloudShadeShift.value = clouds.uCloudShadeShift.value;
    this.camera.up.set(0, 0, -1);
  }

  update(dt: number, ground: GroundCover, rain: number, clouds: CloudUniforms, focus: THREE.Vector3): void {
    uniforms.uWeatherTime.value = (uniforms.uWeatherTime.value + dt) % 3600;
    for (const map of ripples) map.offset.set(uniforms.uWeatherTime.value * 0.011 % 1, uniforms.uWeatherTime.value * 0.007 % 1);
    uniforms.uGround.value.set(ground.wet, ground.puddles, ground.snow, rain);
    uniforms.uCloudsNew.value = clouds.uCloudsNew.value;
    this.wait -= dt;
    const at = uniforms.uShelterAt.value;
    const moved = Math.max(Math.abs(focus.x - at.x), Math.abs(focus.z - at.y)) > 16 || Math.abs(focus.y + 140 - at.z) > 60;
    const needed = Math.max(ground.wet, ground.puddles, ground.snow, rain) > 0.004;
    if (needed && this.wait <= 0 && (moved || shelterStale || !uniforms.uShelterReady.value)) this.lookDown(focus);
  }

  /** Draw the meshes on a layer from above, over the same ground as the map of roofs. */
  drawFromAbove(target: THREE.WebGLRenderTarget, layer: number, material: THREE.Material = this.depthOnly, clear = true): void {
    const { renderer, scene, camera } = this;
    const before = { target: renderer.getRenderTarget(), shadows: renderer.shadowMap.autoUpdate, clear: renderer.autoClear, material: scene.overrideMaterial, background: scene.background };
    renderer.shadowMap.autoUpdate = renderer.autoClear = false;
    scene.overrideMaterial = material;
    scene.background = null;
    camera.layers.set(layer);
    renderer.setRenderTarget(target);
    if (clear) renderer.clear();
    renderer.render(scene, camera);
    renderer.setRenderTarget(before.target);
    renderer.shadowMap.autoUpdate = before.shadows;
    renderer.autoClear = before.clear;
    scene.overrideMaterial = before.material;
    scene.background = before.background;
  }

  private lookDown(focus: THREE.Vector3): void {
    const { camera } = this;
    // Whole texels, so the edges of the shelter stay where they are as the map moves
    const texel = SHELTER_SPAN / SHELTER_SIZE, x = Math.round(focus.x / texel) * texel, z = Math.round(focus.z / texel) * texel;
    const top = Math.round(focus.y) + 140;
    camera.position.set(x, top, z);
    camera.lookAt(x, top - 1, z);
    this.drawFromAbove(this.target, ROOF_LAYER);
    uniforms.uShelterAt.value.set(x, z, top);
    uniforms.uShelterReady.value = 1;
    shelterStale = false;
    this.looks++;
    this.wait = 0.5;
  }
}
