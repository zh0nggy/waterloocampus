import * as THREE from "three";
import type { CampusEnvironmentSnapshot } from "./environmentStore";
import { BASELINE_DAYLIGHT_LIGHTING } from "./solarLighting";

interface DaylightRig {
  hemi: THREE.HemisphereLight;
  fog: THREE.Fog;
  background: THREE.Color;
}

export interface SkyRig {
  applyEnvironment(snapshot: CampusEnvironmentSnapshot): void;
  follow(focus: THREE.Vector3): void;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function ensureDaylightRig(scene: THREE.Scene): DaylightRig {
  const existing = scene.userData.__daylightRig as DaylightRig | undefined;
  if (existing) {
    if (scene.background !== existing.background) scene.background = existing.background;
    if (scene.fog !== existing.fog) scene.fog = existing.fog;
    if (existing.hemi.parent !== scene) scene.add(existing.hemi);
    return existing;
  }

  const background = new THREE.Color(BASELINE_DAYLIGHT_LIGHTING.fogColor);
  const fog = new THREE.Fog(
    BASELINE_DAYLIGHT_LIGHTING.fogColor,
    BASELINE_DAYLIGHT_LIGHTING.fogNear,
    BASELINE_DAYLIGHT_LIGHTING.fogFar,
  );
  const hemi = new THREE.HemisphereLight(
    BASELINE_DAYLIGHT_LIGHTING.hemiSkyColor,
    BASELINE_DAYLIGHT_LIGHTING.hemiGroundColor,
    BASELINE_DAYLIGHT_LIGHTING.hemiIntensity,
  );
  scene.background = background;
  scene.fog = fog;
  scene.add(hemi);

  const rig: DaylightRig = { hemi, fog, background };
  scene.userData.__daylightRig = rig;
  return rig;
}

/** Keep faces, clothing and lettering readable on the shaded side of a building. */
export function daylight(scene: THREE.Scene): void {
  ensureDaylightRig(scene);
}

/** Allow a fresh animation timestamp and a paint before the next heavy build phase. */
export function yieldFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame !== "function") {
      setTimeout(resolve, 0);
      return;
    }
    requestAnimationFrame((timestamp) => {
      if (performance.now() - timestamp > 50) {
        requestAnimationFrame(() => setTimeout(resolve, 0));
      } else {
        setTimeout(resolve, 0);
      }
    });
  });
}

const SKY_VERTEX_SHADER = /* glsl */ `
varying vec3 vDir;

void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
uniform vec3 uZenithColor;
uniform vec3 uHorizonColor;
uniform vec3 uFogColor;
uniform float uSkyExponent;
uniform vec3 uSunDir;
uniform float uSunAltDeg;
uniform vec3 uMoonDir;
uniform float uMoonAltDeg;
uniform float uMoonIllum;
uniform float uCloudAttenuation;
uniform float uNightFactor;

varying vec3 vDir;

const float SUN_RADIUS = 0.0245;
const float MOON_RADIUS = 0.026;

float safePow(float x, float e) {
  return x > 0.0 ? pow(x, e) : 0.0;
}

// Precision-safe 3D hashes (avoids sin() overflow across WebGL backends).
vec4 hash43(vec3 p) {
  vec4 p4 = fract(vec4(p.xyzx) * vec4(0.1031, 0.1030, 0.0973, 0.1099));
  p4 += dot(p4, p4.wzxy + 33.33);
  return fract((p4.xxyz + p4.yzzw) * p4.zywx);
}

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

// Smooth 3D value noise for subtle lunar maria shading.
float valueNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = hash13(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);

  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

// Seam-free 3D cell-hashed starfield layer (no polar pinching or wrap seams).
vec3 starLayer(vec3 dir, float scale, float threshold, float radius, float brightness, vec3 seedOffset) {
  vec3 p = dir * scale;
  vec3 cell = floor(p);
  vec3 local = fract(p);
  vec4 rnd = hash43(cell + seedOffset);

  if (rnd.w < threshold) return vec3(0.0);

  // Keep star centers >= 0.25 from cell walls so discs never clip across boundaries.
  vec3 center = 0.25 + 0.50 * rnd.xyz;
  float dist = length(local - center);
  float core = 1.0 - smoothstep(0.0, radius, dist);
  if (core <= 0.0) return vec3(0.0);

  float rank = (rnd.w - threshold) / (1.0 - threshold);
  float mag = safePow(rank, 1.8);
  float intensity = safePow(core, 2.2) * (0.25 + 0.75 * mag) * brightness;

  float temp = fract(rnd.x * 17.3 + rnd.y * 29.1);
  vec3 tint = mix(vec3(0.76, 0.86, 1.0), vec3(1.0, 0.92, 0.78), temp);
  return tint * intensity;
}

void main() {
  vec3 dir = normalize(vDir);

  // Map cloudAttenuation (1.0 clear -> 0.52 at 80% -> 0.37 at 95% overcast -> 0.32 at 100%)
  // to celestial clarity so heavy overcast (>=88%) strictly obscures Moon, Sun disc, and stars.
  float skyClear = smoothstep(0.45, 0.90, uCloudAttenuation);
  float discClear = skyClear * skyClear;

  // (a) Base vertical sky gradient (linear space), blending smoothly into uFogColor below horizon.
  float up = max(0.0, dir.y);
  float gradT = safePow(up, max(0.05, uSkyExponent));
  vec3 skyBase = mix(uHorizonColor, uZenithColor, gradT);
  float belowHorizon = smoothstep(0.015, -0.075, dir.y);
  skyBase = mix(skyBase, uFogColor, belowHorizon);

  // (b) Directional sunrise/sunset warm horizon band when sun altitude is in [-12 deg, +22 deg].
  float sunForward = max(0.0, dot(dir, uSunDir));
  float sunsetEnv = smoothstep(-12.0, -1.0, uSunAltDeg) * (1.0 - smoothstep(3.0, 22.0, uSunAltDeg));
  if (sunsetEnv > 0.001) {
    float aboveHorizonMask = smoothstep(-0.055, 0.02, dir.y);
    float lowSkyBand = exp(-up * 4.5);
    float tightBand = exp(-up * 11.0);

    float lowRedness = 1.0 - smoothstep(-6.0, 10.0, uSunAltDeg);
    vec3 warmPeach = vec3(0.82, 0.44, 0.16);
    vec3 goldenAmber = vec3(0.84, 0.28, 0.055);
    vec3 deepEmber = vec3(0.76, 0.13, 0.022);
    vec3 bandColor = mix(warmPeach, goldenAmber, lowRedness);
    vec3 coreColor = mix(goldenAmber, deepEmber, lowRedness);

    float broadGlow = safePow(sunForward, 2.2) * lowSkyBand;
    float coreGlow = safePow(sunForward, 7.0) * tightBand;
    float sunsetWeight = sunsetEnv * skyClear * aboveHorizonMask;
    float blendAmt = clamp((broadGlow * 0.48 + coreGlow * 0.68) * sunsetWeight, 0.0, 0.72);
    vec3 glowTint = mix(bandColor, coreColor, clamp(coreGlow * 1.35, 0.0, 1.0));

    skyBase = mix(skyBase, glowTint, blendAmt)
            + coreColor * (coreGlow * 0.12 * sunsetWeight);
  }

  // (d-1) Soft atmospheric Mie halo around the Sun (kept unsaturated so the Sun disc reads crisply).
  float sunDist = length(dir - uSunDir);
  float sunElevT = smoothstep(-1.0, 24.0, uSunAltDeg);
  vec3 sunDiscColor = mix(vec3(1.0, 0.80, 0.44), vec3(1.0, 0.98, 0.92), sunElevT);
  vec3 sunHaloTarget = mix(vec3(0.92, 0.44, 0.11), vec3(0.84, 0.84, 0.80), sunElevT);

  float sunHaloVis = smoothstep(-5.0, 3.0, uSunAltDeg)
                   * mix(0.04, 1.0, skyClear)
                   * uCloudAttenuation
                   * smoothstep(-0.045, 0.035, dir.y);
  if (sunHaloVis > 0.001) {
    float sunCorona = exp(-sunDist * 19.0) * 0.34;
    float sunMie = safePow(sunForward, 10.0) * 0.14 + safePow(sunForward, 42.0) * 0.18;
    float haloFactor = clamp((sunCorona + sunMie) * sunHaloVis, 0.0, 0.62);
    skyBase = mix(skyBase, max(skyBase, sunHaloTarget), haloFactor)
            + sunHaloTarget * (sunCorona * 0.16 * sunHaloVis);
  }

  // (e-1) Soft cool moonlight halo at night (vanishes cleanly under overcast skies).
  float moonCos = dot(dir, uMoonDir);
  float moonDist = length(dir - uMoonDir);
  float nightHaloEnv = 1.0 - smoothstep(-2.0, 8.0, uSunAltDeg);
  float moonHaloVis = nightHaloEnv
                    * smoothstep(-4.0, 4.0, uMoonAltDeg)
                    * smoothstep(-0.04, 0.05, dir.y)
                    * mix(0.06, 1.0, clamp(uMoonIllum, 0.0, 1.0))
                    * skyClear
                    * uCloudAttenuation;
  if (moonHaloVis > 0.001) {
    float moonGlow = exp(-moonDist * 15.5) * 0.17 + exp(-moonDist * 4.5) * 0.055;
    vec3 moonHaloColor = vec3(0.18, 0.28, 0.48);
    skyBase += moonHaloColor * moonGlow * moonHaloVis;
  }

  // Keep atmospheric skyBase <= 0.93 linear (leaving <= 0.88 base sky/fog bit-exact)
  // so intense sunset/halo never clips to flat white and the Sun disc keeps crisp contrast.
  float skyPeak = max(skyBase.r, max(skyBase.g, skyBase.b));
  if (skyPeak > 0.88) {
    float excess = skyPeak - 0.88;
    float compressed = 0.88 + 0.05 * (excess / (excess + 0.25));
    skyBase *= compressed / skyPeak;
  }

  // (c) Subtle crisp procedural 3D cell-hashed starfield (added after skyBase so the Moon occludes stars).
  vec3 color = skyBase;
  float starVis = uNightFactor * discClear * smoothstep(0.02, 0.24, dir.y);
  if (starVis > 0.002) {
    float moonGlareDim = 1.0 - 0.65 * exp(-moonDist * 9.0)
                             * clamp(uMoonIllum, 0.0, 1.0)
                             * smoothstep(-2.0, 4.0, uMoonAltDeg);
    vec3 stars = starLayer(dir, 82.0, 0.925, 0.21, 0.72, vec3(197.3, 311.7, 419.2))
               + starLayer(dir, 140.0, 0.87, 0.22, 0.28, vec3(523.1, 137.9, 701.5));
    color += stars * starVis * moonGlareDim;
  }

  // (e-2) Phase-accurate stylized Moon via ray-sphere intersection along uMoonDir.
  float moonHorizonFade = smoothstep(-0.01, 0.02, dir.y) * smoothstep(-1.8, 1.5, uMoonAltDeg);
  if (moonCos > 0.98 && moonHorizonFade > 0.001 && discClear > 0.001) {
    vec3 diff = dir - uMoonDir;
    vec3 perp = diff - dot(diff, uMoonDir) * uMoonDir;
    float d2 = dot(perp, perp);
    float aaWidth = MOON_RADIUS * 0.065;
    float outerR = MOON_RADIUS + aaWidth * 0.35;
    if (d2 < outerR * outerR) {
      float rDist = sqrt(d2);
      float moonEdge = 1.0 - smoothstep(MOON_RADIUS - aaWidth, outerR, rDist);
      float h = sqrt(max(0.0, MOON_RADIUS * MOON_RADIUS - d2));
      vec3 moonNormal = normalize((moonCos - h) * perp - (d2 + h * moonCos) * uMoonDir);

      // Orthonormal tangent basis on the Moon face so subtle maria stay cleanly locked.
      vec3 refUp = abs(uMoonDir.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
      vec3 mRight = normalize(cross(refUp, uMoonDir));
      vec3 mUp = cross(uMoonDir, mRight);
      vec3 lunarLocal = vec3(dot(moonNormal, mRight), dot(moonNormal, mUp), dot(moonNormal, -uMoonDir));

      float mariaNoise = valueNoise3(lunarLocal * 2.7 + vec3(2.1, -1.4, 0.7)) * 0.65
                       + valueNoise3(lunarLocal * 5.8 + vec3(-3.3, 4.2, 1.9)) * 0.35;
      float mariaTone = mix(0.84, 1.02, smoothstep(0.28, 0.72, mariaNoise));

      // Shaded by real dot(moonNormal, uSunDir) -> exact astronomical phase and crescent tilt.
      float ndotl = dot(moonNormal, uSunDir);
      float ndotv = max(0.0, dot(moonNormal, -dir));
      float litMask = smoothstep(-0.04, 0.08, ndotl);
      float lunarShade = mix(0.68, 1.0, safePow(max(0.0, ndotl), 0.45))
                       * mix(0.84, 1.0, safePow(ndotv, 0.35));

      float daySkyBlend = smoothstep(-6.0, 8.0, uSunAltDeg);

      // Daytime: darkSide == skyBase (invisible in blue sky — never a black circle).
      // Night:   darkSide == skyBase + subtle earthshine (cleanly occludes stars behind unlit limb).
      vec3 earthshine = vec3(0.0045, 0.0065, 0.011) * (1.0 - daySkyBlend);
      vec3 moonDark = skyBase + earthshine;

      vec3 nightTint = mix(vec3(0.95, 0.70, 0.44), vec3(0.88, 0.91, 0.98), smoothstep(0.0, 14.0, uMoonAltDeg));
      vec3 moonLitNight = nightTint * lunarShade * mariaTone;
      vec3 dayMoonWhite = vec3(0.90, 0.93, 0.96);
      vec3 moonLitDay = mix(skyBase, max(skyBase, dayMoonWhite), 0.78 * lunarShade * mariaTone);
      vec3 moonLit = mix(moonLitNight, moonLitDay, daySkyBlend);

      vec3 moonColor = mix(moonDark, moonLit, litMask);
      color = mix(color, moonColor, moonEdge * moonHorizonFade * discClear);
    }
  }

  // (d-2) Crisp stylized Sun disc (~1.4 deg angular radius) masked cleanly at the horizon.
  float sunDiscVis = smoothstep(-1.8, 0.5, uSunAltDeg)
                   * discClear
                   * smoothstep(-0.012, 0.018, dir.y);
  if (sunDiscVis > 0.001 && sunDist < SUN_RADIUS * 1.15) {
    float sunDisc = 1.0 - smoothstep(SUN_RADIUS * 0.93, SUN_RADIUS * 1.05, sunDist);
    float sunCore = 1.0 - smoothstep(0.0, SUN_RADIUS * 0.80, sunDist);
    vec3 discCol = mix(sunDiscColor, vec3(1.0, 0.99, 0.95), sunCore * 0.65);
    color = mix(color, discCol, sunDisc * sunDiscVis);
  }

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  #include <colorspace_fragment>
}
`;

function createDirectionalSun(scene: THREE.Scene): THREE.DirectionalLight {
  const sun = new THREE.DirectionalLight(
    BASELINE_DAYLIGHT_LIGHTING.sunColor,
    BASELINE_DAYLIGHT_LIGHTING.sunIntensity,
  );
  sun.castShadow = BASELINE_DAYLIGHT_LIGHTING.sunCastShadow;
  sun.shadow.mapSize.set(2048, 2048);
  const s = sun.shadow.camera;
  s.left = -120; s.right = 120; s.top = 120; s.bottom = -120; s.near = 10; s.far = 600;
  // A half-metre offset visibly detaches shoes and wheels from the ground.
  sun.shadow.bias = -0.000065;
  sun.shadow.normalBias = 0.07;
  scene.add(sun, sun.target);
  return sun;
}

/**
 * Dynamic sky-dome shader + synchronized sun/moon/hemisphere/fog/exposure lighting rig.
 * Adopts the existing HemisphereLight, Fog, and background from `daylight(scene)` with zero duplicates.
 */
export function createSkyRig(scene: THREE.Scene, renderer: THREE.WebGLRenderer): SkyRig {
  const { hemi, fog, background } = ensureDaylightRig(scene);

  const uniforms = {
    uZenithColor: { value: new THREE.Color(BASELINE_DAYLIGHT_LIGHTING.skyZenithColor) },
    uHorizonColor: { value: new THREE.Color(BASELINE_DAYLIGHT_LIGHTING.skyHorizonColor) },
    uFogColor: { value: new THREE.Color(BASELINE_DAYLIGHT_LIGHTING.fogColor) },
    uSkyExponent: { value: BASELINE_DAYLIGHT_LIGHTING.skyExponent },
    uSunDir: { value: new THREE.Vector3(...BASELINE_DAYLIGHT_LIGHTING.sunDirection).normalize() },
    uSunAltDeg: { value: 45 },
    uMoonDir: { value: new THREE.Vector3(0, -1, 0) },
    uMoonAltDeg: { value: -45 },
    uMoonIllum: { value: 0.5 },
    uCloudAttenuation: { value: BASELINE_DAYLIGHT_LIGHTING.cloudAttenuation },
    uNightFactor: { value: 0 },
  };

  const dome = new THREE.SphereGeometry(1070, 48, 32);
  const skyMaterial = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SKY_VERTEX_SHADER,
    fragmentShader: SKY_FRAGMENT_SHADER,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const sky = new THREE.Mesh(dome, skyMaterial);
  sky.name = "sky-dome";
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  const sun = createDirectionalSun(scene);
  const currentOffset = new THREE.Vector3(...BASELINE_DAYLIGHT_LIGHTING.sunOffset);
  sun.position.copy(sun.target.position).add(currentOffset);

  function applyEnvironment(snapshot: CampusEnvironmentSnapshot): void {
    const { lighting, solar, lunar } = snapshot;

    uniforms.uZenithColor.value.setHex(lighting.skyZenithColor);
    uniforms.uHorizonColor.value.setHex(lighting.skyHorizonColor);
    uniforms.uFogColor.value.setHex(lighting.fogColor);
    uniforms.uSkyExponent.value = lighting.skyExponent;

    uniforms.uSunDir.value.set(
      solar.sunDirection[0],
      solar.sunDirection[1],
      solar.sunDirection[2],
    );
    if (uniforms.uSunDir.value.lengthSq() > 1e-8) uniforms.uSunDir.value.normalize();
    uniforms.uSunAltDeg.value = solar.altitudeDeg;

    uniforms.uMoonDir.value.set(
      lunar.moonDirection[0],
      lunar.moonDirection[1],
      lunar.moonDirection[2],
    );
    if (uniforms.uMoonDir.value.lengthSq() > 1e-8) uniforms.uMoonDir.value.normalize();
    uniforms.uMoonAltDeg.value = lunar.altitudeDeg;
    uniforms.uMoonIllum.value = lunar.illumination;

    uniforms.uCloudAttenuation.value = lighting.cloudAttenuation;
    uniforms.uNightFactor.value = 1 - smoothstep(-11, -2, solar.altitudeDeg);

    sun.color.setHex(lighting.sunColor);
    sun.intensity = lighting.sunIntensity;
    sun.castShadow = lighting.sunCastShadow;
    currentOffset.set(lighting.sunOffset[0], lighting.sunOffset[1], lighting.sunOffset[2]);
    sun.position.copy(sun.target.position).add(currentOffset);

    hemi.color.setHex(lighting.hemiSkyColor);
    hemi.groundColor.setHex(lighting.hemiGroundColor);
    hemi.intensity = lighting.hemiIntensity;

    background.setHex(lighting.fogColor);
    fog.color.setHex(lighting.fogColor);
    fog.near = lighting.fogNear;
    fog.far = lighting.fogFar;

    renderer.toneMappingExposure = lighting.exposure;
  }

  function follow(focus: THREE.Vector3): void {
    sky.position.copy(focus);
    sun.target.position.set(Math.round(focus.x), Math.round(focus.y), Math.round(focus.z));
    sun.position.copy(sun.target.position).add(currentOffset);
  }

  return { applyEnvironment, follow };
}

/** Sun whose shadow frustum follows the player, so shadows stay sharp near you. */
export function createSun(scene: THREE.Scene): (focus: THREE.Vector3) => void {
  const dome = new THREE.SphereGeometry(1070, 32, 32);
  const pos = dome.getAttribute("position");
  const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
  const horizon = new THREE.Color(BASELINE_DAYLIGHT_LIGHTING.skyHorizonColor);
  const blue = new THREE.Color(BASELINE_DAYLIGHT_LIGHTING.skyZenithColor);
  for (let i = 0; i < pos.count; i++) {
    const tint = horizon.clone().lerp(blue, Math.max(0, pos.getY(i) / 1070) ** BASELINE_DAYLIGHT_LIGHTING.skyExponent);
    colors.setXYZ(i, tint.r, tint.g, tint.b);
  }
  dome.setAttribute("color", colors);
  const sky = new THREE.Mesh(dome, new THREE.MeshBasicMaterial({
    vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false,
  }));
  sky.renderOrder = -1;
  scene.add(sky);

  const sun = createDirectionalSun(scene);
  const offset = new THREE.Vector3(...BASELINE_DAYLIGHT_LIGHTING.sunOffset);
  return (focus) => {
    sky.position.copy(focus);
    sun.target.position.set(Math.round(focus.x), Math.round(focus.y), Math.round(focus.z));
    sun.position.copy(sun.target.position).add(offset);
  };
}
