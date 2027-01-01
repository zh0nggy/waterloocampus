import * as THREE from "three";
import { SHELTER_GLSL, surfaceUniforms } from "./weatherSurfaces";
import type { WeatherLook } from "./weatherLook";

// Rain, splashes and snow. Every drop lives in a box that wraps round the camera,
// so it holds its place in the world as the camera moves, and the graphics card
// works out where it is. The map of roofs stops the drops that would fall indoors.

const SHARED = /* glsl */ `
uniform float uTime;
uniform vec3 uBox;
uniform vec2 uTravel;
uniform float uPixel;
uniform float uSwell;
${SHELTER_GLSL}
attribute vec4 aSeed;

bool underRoof(vec3 p) {
  vec2 uv = shelterUv(p.xz);
  if (uShelterReady < 0.5 || max(abs(uv.x - 0.5), abs(uv.y - 0.5)) > 0.495) return false;
  return p.y < roofHeight(uv);
}
/** The copy of a place that is nearest to the camera. */
vec3 wrapped(vec3 p) { return mod(p - cameraPosition + uBox * 0.5, uBox) - uBox * 0.5 + cameraPosition; }
/** Fades at the sides of the box, where drops come and go. */
float boxFade(vec3 p) {
  vec3 d = abs(p - cameraPosition) / (uBox * 0.5);
  return smoothstep(1.0, 0.7, max(length(d.xz), d.y));
}
void hide() { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }
`;

const RAIN_VERTEX = /* glsl */ `
${SHARED}
uniform vec3 uFall;
uniform vec2 uSize;
varying vec2 vUv;
varying float vAlpha;

void main() {
  vUv = uv;
  float speed = uFall.y * (0.85 + 0.3 * aSeed.w);
  vec3 p = wrapped(aSeed.xyz * uBox + vec3(uTravel.x, -speed * uTime, uTravel.y));
  float fade = boxFade(p);
  if (fade <= 0.0 || underRoof(p)) { hide(); return; }
  vec3 look = p - cameraPosition;
  float dist = length(look);
  vec3 along = normalize(vec3(uFall.x, -speed, uFall.z));
  vec3 across = normalize(cross(along, look));
  // A drop thinner than a pixel is drawn a pixel wide and fainter, or it would flicker.
  float wide = max(uSize.x, dist * uPixel);
  vAlpha = fade * uSize.x / wide * smoothstep(0.35, 1.6, dist) * (0.6 + 0.4 * aSeed.w);
  p += along * uSize.y * (0.7 + 0.6 * aSeed.w) * (position.y) + across * wide * position.x * 2.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const RAIN_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform float uOpacity;
varying vec2 vUv;
varying float vAlpha;
void main() {
  float x = 1.0 - abs(vUv.x * 2.0 - 1.0);
  float ends = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.45, vUv.y);
  gl_FragColor = vec4(uColour, x * ends * vAlpha * uOpacity);
  #include <colorspace_fragment>
}
`;

const SPLASH_VERTEX = /* glsl */ `
${SHARED}
varying vec2 vUv;
varying float vAge;
varying float vShape;
varying float vAlpha;

void main() {
  vUv = uv;
  float cycle = uTime / (0.32 + 0.16 * aSeed.w) + aSeed.z * 9.0, turn = floor(cycle);
  vAge = cycle - turn;
  vShape = fract(aSeed.w * 7.0 + turn * 0.618);
  // A new place for each splash
  vec2 spot = fract(aSeed.xy + turn * vec2(0.7548777, 0.5698403));
  vec3 p = wrapped(vec3(spot.x * uBox.x, 0.0, spot.y * uBox.z));
  if (uShelterReady < 0.5) { hide(); return; }
  p.y = roofHeight(shelterUv(p.xz));
  vec3 look = p - cameraPosition;
  float dist = length(look);
  float fade = smoothstep(uBox.x * 0.5, uBox.x * 0.3, length(look.xz));
  if (fade <= 0.0) { hide(); return; }
  float size = 0.028 + 0.04 * aSeed.w;
  float drawn = max(size, dist * uPixel * 1.5);
  vAlpha = fade * (size / drawn) * (1.0 - vAge) * smoothstep(0.4, 1.2, dist);
  vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), look));
  p += across * position.x * drawn * 2.0 + vec3(0.0, (position.y + 0.5) * drawn * 2.0, 0.0);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}
`;

const SPLASH_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform float uOpacity;
varying vec2 vUv;
varying float vAge;
varying float vShape;
varying float vAlpha;
void main() {
  // A flat ring that spreads and fades, and a few drops thrown up out of it
  vec2 p = vec2(vUv.x * 2.0 - 1.0, vUv.y);
  vec2 flat2 = vec2(p.x, (p.y - 0.12) * 4.2);
  float ring = smoothstep(0.16, 0.0, abs(length(flat2) - (0.15 + 0.75 * vAge))) * 0.55;
  float drops = 0.0, rise = vAge * (1.0 - vAge) * 4.0;
  for (int i = 0; i < 3; i++) {
    vec2 r = fract(vec2(0.7549, 0.5698) * (float(i) + 1.0) + vShape * vec2(3.7, 5.3));
    vec2 at = vec2((r.x * 2.0 - 1.0) * (0.1 + 0.7 * vAge), 0.12 + rise * (0.2 + 0.62 * r.y));
    drops += smoothstep(0.05 + 0.05 * r.y, 0.01, length(p - at));
  }
  gl_FragColor = vec4(uColour, min(1.0, ring + drops) * vAlpha * uOpacity);
  #include <colorspace_fragment>
}
`;

const SNOW_VERTEX = /* glsl */ `
${SHARED}
uniform vec3 uFall;
uniform vec2 uSize;
varying vec2 vUv;
varying float vAlpha;
varying float vNear;

void main() {
  float speed = uFall.y * (0.7 + 0.6 * aSeed.w), turn = aSeed.x * 40.0;
  vec3 at = aSeed.xyz * uBox + vec3(uTravel.x, -speed * uTime, uTravel.y);
  // Flakes drift from side to side as they come down.
  at.x += sin(uTime * (0.7 + aSeed.y) + turn) * 0.35 + sin(uTime * 0.31 + at.y * 0.4) * 0.5;
  at.z += cos(uTime * (0.6 + aSeed.x) + turn) * 0.35 + cos(uTime * 0.27 + at.y * 0.35) * 0.5;
  vec3 p = wrapped(at);
  float fade = boxFade(p);
  if (fade <= 0.0 || underRoof(p)) { hide(); return; }
  float dist = length(p - cameraPosition);
  float size = mix(uSize.x, uSize.y, aSeed.w * aSeed.w) * uSwell;
  float drawn = max(size, dist * uPixel * 1.4);
  float share = size / drawn;
  vAlpha = fade * share * smoothstep(0.3, 1.4, dist);
  vNear = smoothstep(7.0, 2.5, dist);
  float spin = turn + uTime * (aSeed.y - 0.5) * 1.6;
  vUv = position.xy * 2.0;
  vec2 q = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * position.xy;
  gl_Position = projectionMatrix * (viewMatrix * vec4(p, 1.0) + vec4(q * drawn * 2.0, 0.0, 0.0));
}
`;

const SNOW_FRAGMENT = /* glsl */ `
uniform vec3 uColour;
uniform float uOpacity;
varying vec2 vUv;
varying float vAlpha;
varying float vNear;
void main() {
  float d = length(vUv);
  float soft = smoothstep(1.0, 0.15, d);
  // Close flakes show six arms. The rest are soft dots.
  float arm = abs(mod(atan(vUv.y, vUv.x) + 0.5236, 1.0472) - 0.5236);
  float star = smoothstep(0.16, 0.05, d * sin(arm)) * smoothstep(1.0, 0.8, d) + smoothstep(0.42, 0.2, d);
  gl_FragColor = vec4(uColour, mix(soft, min(star, 1.0), vNear * 0.75) * vAlpha * uOpacity);
  #include <colorspace_fragment>
}
`;

interface Layer {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  most: number;
}

/** How bright the air is, for drops that have no light of their own. */
export interface AirLight {
  rain: THREE.Color;
  snow: THREE.Color;
}

export class Precipitation {
  readonly group = new THREE.Group();
  private uTime = { value: 0 };
  private uTravel = { value: new THREE.Vector2() };
  private uSnowTravel = { value: new THREE.Vector2() };
  private uPixel = { value: 0.001 };
  private uSwell = { value: 1 };
  private uRainFall = { value: new THREE.Vector3(0, 8.6, 0) };
  private uSnowFall = { value: new THREE.Vector3(0, 1.25, 0) };
  private uRainColour = { value: new THREE.Color() };
  private uSnowColour = { value: new THREE.Color() };
  private rain: Layer[];
  private splashes: Layer;
  private snow: Layer[];
  private gust = 0;

  constructor() {
    this.group.name = "precipitation";
    const rain = (most: number, box: [number, number, number], size: [number, number], opacity: number) => this.layer(
      "rain", most, box, RAIN_VERTEX, RAIN_FRAGMENT, opacity,
      { uFall: this.uRainFall, uTravel: this.uTravel, uColour: this.uRainColour, uSize: { value: new THREE.Vector2(...size) } });
    const snow = (most: number, box: [number, number, number], size: [number, number], opacity: number) => this.layer(
      "snow", most, box, SNOW_VERTEX, SNOW_FRAGMENT, opacity,
      { uFall: this.uSnowFall, uTravel: this.uSnowTravel, uColour: this.uSnowColour, uSize: { value: new THREE.Vector2(...size) } });
    this.rain = [rain(7000, [26, 18, 26], [0.0045, 0.5], 0.5), rain(9000, [84, 42, 84], [0.013, 1.25], 0.3)];
    this.splashes = this.layer("splashes", 2600, [30, 1, 30], SPLASH_VERTEX, SPLASH_FRAGMENT, 0.6,
      { uTravel: this.uTravel, uColour: this.uRainColour });
    this.snow = [snow(6500, [24, 16, 24], [0.008, 0.024], 0.95), snow(12000, [84, 40, 84], [0.022, 0.05], 0.9)];
  }

  private layer(name: string, most: number, box: [number, number, number], vertexShader: string, fragmentShader: string,
    opacity: number, extra: Record<string, THREE.IUniform>): Layer {
    const geometry = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 1);
    geometry.index = plane.index;
    geometry.setAttribute("position", plane.getAttribute("position"));
    geometry.setAttribute("uv", plane.getAttribute("uv"));
    const seeds = new Float32Array(most * 4);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    geometry.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seeds, 4));
    geometry.instanceCount = 0;
    const material = new THREE.ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      uniforms: {
        uTime: this.uTime, uPixel: this.uPixel, uSwell: this.uSwell,
        uBox: { value: new THREE.Vector3(...box) }, uOpacity: { value: opacity },
        uShelter: surfaceUniforms.uShelter, uShelterAt: surfaceUniforms.uShelterAt, uShelterReady: surfaceUniforms.uShelterReady,
        ...extra,
      },
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    this.group.add(mesh);
    return { mesh, most };
  }

  update(dt: number, look: WeatherLook, light: AirLight, camera: THREE.PerspectiveCamera, viewHeight: number): void {
    this.uTime.value = (this.uTime.value + dt) % 7200;
    this.gust += dt;
    // Buildings and trees slow the wind down here, and it comes in gusts.
    const gust = 0.55 + 0.18 * Math.sin(this.gust * 0.37) + 0.12 * Math.sin(this.gust * 0.93 + 1.7);
    const east = look.windEast * gust, south = -look.windNorth * gust;
    this.uRainFall.value.set(east, 6.5 + 2.6 * look.rain, south);
    this.uTravel.value.x += east * dt;
    this.uTravel.value.y += south * dt;
    this.uSnowTravel.value.x += east * 0.7 * dt;
    this.uSnowTravel.value.y += south * 0.7 * dt;
    // Flakes near freezing clump together and fall faster. In deep cold they are fine and dry.
    const clump = Math.max(0, Math.min(1, (look.temperatureC + 12) / 13));
    this.uSwell.value = 0.6 + 0.65 * clump;
    this.uSnowFall.value.y = 0.85 + 0.6 * clump;
    this.uPixel.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / viewHeight;
    this.uRainColour.value.copy(light.rain);
    this.uSnowColour.value.copy(light.snow);

    // Drizzle has few and small drops, so the number rises faster than the weight of the rain.
    const show = ({ mesh, most }: Layer, share: number) => {
      mesh.geometry.instanceCount = Math.round(most * Math.min(1, share));
      mesh.visible = mesh.geometry.instanceCount > 0;
    };
    const drops = look.rain < 0.01 ? 0 : 0.12 + 0.88 * look.rain;
    this.rain.forEach((layer, i) => show(layer, i ? look.rain * 1.1 : drops));
    show(this.splashes, look.rain < 0.05 ? 0 : look.rain * 1.1);
    const flakes = look.snow < 0.01 ? 0 : 0.15 + 0.85 * look.snow;
    for (const layer of this.snow) show(layer, flakes);
  }
}
