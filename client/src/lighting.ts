import * as THREE from "three";
import type { CampusEnvironmentSnapshot } from "./environmentStore";
import { BASELINE_DAYLIGHT_LIGHTING } from "./solarLighting";
import { Clouds, SKY_MAP_GLSL } from "./clouds";
import { DeepSnow } from "./deepSnow";
import { Precipitation } from "./precipitation";
import { paintSky, skyShares } from "./skyPalette";
import { easeLook, settledGround, weatherGround, weatherLook, type GroundCover, type WeatherLook } from "./weatherLook";
import { surfaceUniforms, WeatherSurfaces } from "./weatherSurfaces";

interface DaylightRig {
  hemi: THREE.HemisphereLight;
  fog: THREE.Fog;
  background: THREE.Color;
}

export interface SkyRig {
  readonly snow: DeepSnow;
  applyEnvironment(snapshot: CampusEnvironmentSnapshot): void;
  follow(focus: THREE.Vector3): void;
  /** Move the clouds, the rain and snow and the weather on the ground along. Call it before each frame is drawn. */
  update(dt: number, camera: THREE.PerspectiveCamera): void;
  /** Snap sky, sun, moon, fog, exposure, and cloud-tint lighting immediately without redrawing clouds or resetting ground cover. */
  snapLighting(): void;
  /** Skip the slow change to new weather and show how it ends up. */
  settle(): void;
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
uniform highp sampler3D uCloudNoise;
uniform sampler2D uCloudsOld;
uniform sampler2D uCloudsNew;
uniform float uCloudsMix;
uniform vec3 uCloudLit;
uniform vec3 uCloudDark;
uniform vec3 uLightDir;
uniform vec2 uCloudDrift;
uniform float uCirrus;
uniform float uFog;
uniform float uFlash;
uniform vec4 uBolt; // where on the horizon lightning strikes, and a number for its shape
uniform float uTime;
uniform float uDay; // share of the daytime look
uniform float uPainted; // 1 for painted clouds, 0 for the soft grey ones that bring rain

varying vec3 vDir;
${SKY_MAP_GLSL}
const float SUN_RADIUS = 0.035;
const float MOON_RADIUS = 0.06;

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
  // Stars twinkle, and more so near the horizon.
  float twinkle = sin(uTime * (2.0 + 5.0 * rnd.y) + rnd.x * 60.0);
  return tint * intensity * (1.0 + twinkle * mix(0.32, 0.1, smoothstep(0.05, 0.6, dir.y)));
}

/** Thin ice cloud, high up and combed out by the wind. */
float cirrusAt(vec3 dir) {
  vec2 p = dir.xz / (dir.y + 0.16) + uCloudDrift * 0.000035;
  p = vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6);
  float warp = texture(uCloudNoise, vec3(p * 0.09, 0.21)).g;
  vec2 q = vec2(p.x * 0.13, p.y * 0.26) + warp * 0.6;
  float bands = texture(uCloudNoise, vec3(q, 0.63)).g;
  float fibres = texture(uCloudNoise, vec3(q.x * 2.3, q.y * 3.4, 0.12)).g * 0.6 + texture(uCloudNoise, vec3(q.x * 5.1, q.y * 7.7, 0.4)).b * 0.4;
  return smoothstep(0.45, 0.8, bands) * (0.35 + 0.65 * smoothstep(0.3, 0.8, fibres));
}

/** Cloud that lies along the horizon all the way round, drawn over the sky. */
vec3 horizonBank(vec3 dir, vec3 sky, float share) {
  vec2 around = normalize(dir.xz + 1e-5);
  float lumps = texture(uCloudNoise, vec3(around.x * 0.9, dir.y * 1.1, around.y * 0.9 + uTime * 0.0004)).g * 0.6
              + texture(uCloudNoise, vec3(around.x * 2.6, dir.y * 3.2, around.y * 2.6 + 0.3)).r * 0.4;
  float top = 0.035 + 0.15 * smoothstep(0.35, 0.8, lumps);
  float lit = smoothstep(0.35, 0.75, lumps) * 0.6 + 0.4 * smoothstep(0.0, 0.12, dir.y);
  vec3 cloud = mix(mix(uCloudDark, uHorizonColor, 0.6), uCloudLit, lit * 0.85);
  cloud = mix(cloud, uHorizonColor, smoothstep(0.10, 0.0, dir.y) * 0.8);
  return mix(sky, cloud, smoothstep(top, top - 0.05, dir.y) * 0.9 * share);
}

/** Wisps of cloud combed into a slow swirl round the top of the sky. */
vec3 combedWisps(vec3 dir, vec3 sky, float share) {
  vec2 p = dir.xz / (dir.y + 0.22) - vec2(0.5, -0.35);
  float r = length(p), turn = atan(p.y, p.x) + 1.15 / (r + 0.35) + uTime * 0.0012;
  vec2 curl = vec2(cos(turn), sin(turn));
  float wide = texture(uCloudNoise, vec3(curl * 0.42, r * 0.33)).g;
  float hair = texture(uCloudNoise, vec3(curl * 0.55 + 0.2, r * 2.1)).g * 0.6 + texture(uCloudNoise, vec3(curl * 1.1, r * 5.3)).g * 0.4;
  float wisp = smoothstep(0.46, 0.80, wide) * smoothstep(0.28, 0.72, hair) * smoothstep(0.06, 0.3, dir.y);
  return mix(sky, mix(uCloudDark, uCloudLit, 0.72 + 0.28 * hair), wisp * 0.72 * share);
}

/** Tones of light with soft steps between them, as if painted. */
float steppedTone(float light, float count, float soft) {
  float x = light * count, i = floor(x);
  return (i + smoothstep(0.5 - soft, 0.5 + soft, x - i)) / count;
}

/** The marched cloud with a firm outline and a few flat tones of light. */
vec3 paintedCloud(vec3 dir, vec3 behind, vec3 air, vec4 cloud, float towardLight) {
  float sunset = clamp(1.0 - uDay - uNightFactor, 0.0, 1.0);
  float lowSun = smoothstep(-7.0, -1.0, uSunAltDeg) * (1.0 - smoothstep(7.0, 18.0, uSunAltDeg));
  float body = smoothstep(0.16, mix(0.46, 0.8, uNightFactor), cloud.a);
  float light = clamp(cloud.r / max(cloud.a, 0.05) * 1.25, 0.0, 1.0);
  // Brush strokes: combed by day, mottled at sunset and at night
  vec2 comb = dir.xz / (dir.y + 0.2);
  float strokes = (texture(uCloudNoise, vec3(comb.x * 0.35 + comb.y * 0.1, comb.y * 1.9 - comb.x * 0.5, 0.4)).g - 0.5) * 0.21;
  float mottle = texture(uCloudNoise, dir * 2.4 + vec3(uCloudDrift.x, 0.0, uCloudDrift.y) * 0.00002).g - 0.5;
  light = clamp(light + mix(mottle * 0.2, strokes, uDay), 0.0, 1.0);
  // A low sun lights the clouds round it and the far ones from below.
  float glow = light * 0.75 * smoothstep(0.15, 0.9, cloud.a) + 0.62 * safePow(towardLight, 3.0) * (0.82 + 0.9 * mottle) + 0.25 * smoothstep(0.55, 0.05, dir.y);
  light = mix(light, clamp(glow, 0.0, 1.0), lowSun * 0.85);
  // At night thin edges stay dark unless the moon is behind them.
  light *= mix(1.0, smoothstep(0.1, 0.95, cloud.a) * 0.75 + 0.25 * safePow(towardLight, 6.0), uNightFactor);

  float tone = steppedTone(light, 4.0, 0.16) * uDay + steppedTone(light, 5.0, 0.4) * sunset + steppedTone(light, 3.0, 0.16) * uNightFactor;
  vec3 middle = mix(uCloudDark, uCloudLit, 0.5) * vec3(1.02, 0.99, 0.98), shadow = uCloudDark * mix(1.0, 0.72, lowSun);
  vec3 paint = tone < 0.5 ? mix(shadow, middle, tone * 2.0) : mix(middle, uCloudLit, tone * 2.0 - 1.0);
  float rim = smoothstep(0.75, 0.2, cloud.a) * body;
  paint += uCloudLit * rim * (0.14 * (1.0 - uNightFactor) * (1.0 - lowSun) + 0.7 * safePow(towardLight, mix(9.0, 40.0, lowSun)));
  paint = mix(paint, air, clamp(cloud.b / cloud.a, 0.0, 1.0) * mix(0.55, 0.25, lowSun));
  return mix(behind, paint, body * 0.97);
}

/** A forked line from the base of the cloud to the ground. */
float boltAt(vec3 dir) {
  vec2 side = normalize(vec2(-uBolt.z, uBolt.x));
  float across = dot(dir.xz, side), up = dir.y;
  if (dot(dir.xz, uBolt.xz) < 0.0 || up > 0.36) return 0.0;
  float bend = 0.0, size = 0.05;
  for (float f = 7.0; f < 120.0; f *= 2.3) {
    float x = up * f + uBolt.w * 31.0, i = floor(x);
    bend += (mix(hash13(vec3(i, f, uBolt.w)), hash13(vec3(i + 1.0, f, uBolt.w)), fract(x)) - 0.5) * size;
    size *= 0.5;
  }
  float d = abs(across - bend * smoothstep(0.38, 0.2, up));
  float fork = abs(across - bend * 1.7 - (0.2 - up) * 0.35) + smoothstep(0.17, 0.22, up) + smoothstep(0.1, 0.04, up);
  float cloudBase = smoothstep(0.36, 0.26, up);
  return (smoothstep(0.0032, 0.0006, d) + 0.5 * smoothstep(0.002, 0.0004, fork) + 0.16 * exp(-d * 55.0)) * cloudBase;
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
  vec3 sunHaloTarget = mix(vec3(0.92, 0.44, 0.11), vec3(0.96, 0.95, 0.90), sunElevT);

  float sunHaloVis = smoothstep(-5.0, 3.0, uSunAltDeg)
                   * mix(0.04, 1.0, skyClear)
                   * uCloudAttenuation
                   * smoothstep(-0.045, 0.035, dir.y);
  if (sunHaloVis > 0.001) {
    float sunCorona = exp(-sunDist * 19.0) * 0.42 + exp(-sunDist * 6.0) * 0.20;
    float sunMie = safePow(sunForward, 10.0) * 0.14 + safePow(sunForward, 42.0) * 0.18;
    float haloFactor = clamp((sunCorona + sunMie) * sunHaloVis, 0.0, 0.8);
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

  // (c-2) The Milky Way: a faint tilted band of dust and small stars.
  if (starVis > 0.002) {
    const vec3 POLE = vec3(0.6210, 0.4207, -0.6611);
    float off = dot(dir, POLE), band = exp(-off * off * 16.0);
    float lane = smoothstep(0.35, 0.75, texture(uCloudNoise, dir * 0.55 + 0.3).g * 0.6 + texture(uCloudNoise, dir * 1.7).g * 0.4);
    vec3 dust = mix(vec3(0.10, 0.17, 0.38), vec3(0.62, 0.40, 0.42), exp(-off * off * 60.0) * lane);
    color += (dust * (0.09 + 0.53 * lane) + starLayer(dir, 210.0, 0.80, 0.24, 0.5, vec3(91.0, 17.0, 263.0))) * band * starVis * 0.45;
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
      float mariaTone = mix(0.66, 1.04, smoothstep(0.3, 0.66, mariaNoise));
      // Small bright craters with darker floors
      vec3 craterCell = floor(lunarLocal * 7.0);
      vec4 crater = hash43(craterCell + 11.0);
      float craterDist = length(fract(lunarLocal * 7.0) - 0.3 - 0.4 * crater.xyz);
      mariaTone += step(0.45, crater.w) * (0.10 * smoothstep(0.30, 0.22, craterDist) - 0.16 * smoothstep(0.21, 0.12, craterDist));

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

  // (d-2) Crisp stylized Sun disc (2 deg angular radius) masked cleanly at the horizon.
  float sunDiscVis = smoothstep(-1.8, 0.5, uSunAltDeg)
                   * discClear
                   * smoothstep(-0.012, 0.018, dir.y);
  if (sunDiscVis > 0.001 && sunDist < SUN_RADIUS * 1.15) {
    float sunDisc = 1.0 - smoothstep(SUN_RADIUS * 0.93, SUN_RADIUS * 1.05, sunDist);
    float sunCore = 1.0 - smoothstep(0.0, SUN_RADIUS * 0.80, sunDist);
    vec3 discCol = mix(sunDiscColor, vec3(1.0, 0.99, 0.95), sunCore * 0.65);
    color = mix(color, discCol, sunDisc * sunDiscVis);
  }

  // (f) Clouds: thin cirrus first, then the marched layer in front of everything else in the sky.
  float towardLight = max(dot(dir, uLightDir), 0.0);
  float cirrusVis = uCirrus * smoothstep(0.02, 0.28, dir.y);
  if (cirrusVis > 0.004) {
    float wisps = cirrusAt(dir) * cirrusVis;
    vec3 ice = uCloudLit * (0.78 + 0.5 * safePow(towardLight, 12.0)) + uCloudDark * 0.35;
    color = mix(color, max(color, ice), wisps * 0.5);
  }
  // (e-3) Ice light round a low sun, with a bright spot at each side of it.
  float ice = (1.0 - uDay) * smoothstep(-6.0, 4.0, uSunAltDeg) * skyClear * uPainted;
  if (ice > 0.002) {
    float ring = sunDist - 0.40;
    vec3 tint = mix(vec3(1.0, 0.72, 0.5), vec3(0.75, 0.88, 1.0), smoothstep(-0.015, 0.03, ring));
    vec3 side = normalize(vec3(-uSunDir.z, 0.0, uSunDir.x)) * 0.42;
    float spot = min(length(dir - normalize(uSunDir + side)), length(dir - normalize(uSunDir - side)));
    color += tint * (exp(-ring * ring * 2600.0) * 0.20 * smoothstep(0.0, 0.05, dir.y) + exp(-spot * spot * 900.0) * 0.4) * ice;
  }

  // (e-4) The bank of cloud, the wisps and the faint rays of the daytime sky.
  float storybook = uDay * uPainted * step(0.0, dir.y);
  if (storybook > 0.002) {
    color = horizonBank(dir, color, storybook);
    color = combedWisps(dir, color, storybook * skyClear);
    vec3 side = normalize(cross(uSunDir, vec3(0.001, 1.0, 0.0))), over = cross(side, uSunDir);
    vec2 spoke = normalize(vec2(dot(dir, side), dot(dir, over)) + 1e-5) * 0.55;
    float rays = smoothstep(0.45, 0.72, texture(uCloudNoise, vec3(spoke, 0.37 + uTime * 0.0004)).g);
    color += uCloudLit * rays * 0.20 * exp(-sunDist * 1.7) * (1.0 - 0.7 * smoothstep(20.0, 50.0, uSunAltDeg)) * uCloudAttenuation * storybook;
  }

  vec4 cloud = mix(texture2D(uCloudsOld, skyMapUv(dir)), texture2D(uCloudsNew, skyMapUv(dir)), uCloudsMix) * step(0.0, dir.y);
  vec3 painted = uPainted > 0.0 && cloud.a > 0.02 ? paintedCloud(dir, color, skyBase, cloud, towardLight) : color;
  if (cloud.a > 0.001 && uPainted < 1.0) {
    // Thin edges in front of the sun or moon light up.
    float glow = 0.9 + 0.32 * safePow(towardLight, 5.0) + (1.5 + 7.0 * uNightFactor * uMoonIllum) * safePow(towardLight, 48.0) * (1.0 - 0.7 * cloud.a);
    vec3 body = uCloudLit * cloud.r * glow + uCloudDark * cloud.g;
    if (uFlash > 0.001) {
      float near = exp(-3.2 * length(dir - normalize(uBolt.xyz + vec3(0.0, 0.3, 0.0))));
      body += vec3(0.62, 0.68, 0.95) * uFlash * cloud.g * (0.12 + 1.1 * near);
    }
    // Far cloud takes on the colour of the air in front of it.
    body = mix(body, skyBase * cloud.a, clamp(cloud.b / cloud.a, 0.0, 1.0) * 0.85);
    color = color * (1.0 - cloud.a) + body;
  }
  color = mix(color, painted, uPainted);
  if (uFlash > 0.001) color += vec3(0.86, 0.88, 1.0) * boltAt(dir) * min(1.0, uFlash * 1.6) * smoothstep(-0.02, 0.01, dir.y);

  // (g) Fog hides the sky from the horizon up.
  color = mix(color, uFogColor, uFog * exp(-up * 0.45) * 0.97);

  // A trace of noise keeps the smooth gradients from showing bands.
  color += (hash13(vec3(gl_FragCoord.xy, 7.0)) - 0.5) / 255.0;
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
  const clouds = new Clouds(renderer);
  const surfaces = new WeatherSurfaces(renderer, scene, clouds.uniforms);
  const deepSnow = new DeepSnow(renderer, scene, surfaces);
  const precipitation = new Precipitation();
  scene.add(precipitation.group);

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
    ...clouds.uniforms,
    uCloudLit: surfaceUniforms.uCloudLit,
    uCloudDark: surfaceUniforms.uCloudDark,
    uLightDir: { value: new THREE.Vector3(0, 1, 0) },
    uCloudDrift: { value: clouds.drift },
    uCirrus: { value: 0 },
    uFog: { value: 0 },
    uFlash: { value: 0 },
    uBolt: { value: new THREE.Vector4(1, 0, 0, 0) },
    uTime: { value: 0 },
    uDay: { value: 1 },
    uPainted: { value: 1 },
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
  // Shadows fade with the strength of the light. Switching them off would rebuild every material.
  sun.castShadow = true;
  const currentOffset = new THREE.Vector3(...BASELINE_DAYLIGHT_LIGHTING.sunOffset);
  sun.position.copy(sun.target.position).add(currentOffset);

  // Each value eases from what is on screen to what the latest snapshot asks for.
  const colours = {
    zenith: uniforms.uZenithColor.value, horizon: uniforms.uHorizonColor.value, fog: uniforms.uFogColor.value,
    sun: sun.color, hemiSky: hemi.color, hemiGround: hemi.groundColor,
    cloudLit: uniforms.uCloudLit.value, cloudDark: uniforms.uCloudDark.value,
  };
  const goalColours = Object.fromEntries(Object.keys(colours).map(key => [key, new THREE.Color()])) as typeof colours;
  const levels = {
    exponent: 0.65, sunAlt: 45, moonAlt: -45, moonIllum: 0.5, attenuation: 1, night: 0, sunLight: 2.4, hemiLight: 1.45,
    fogNear: 150, fogFar: 950, exposure: 1, shadow: 1, air: 1, day: 1, painted: 1,
  };
  const goalLevels = { ...levels };
  const goalSunDir = new THREE.Vector3(), goalMoonDir = new THREE.Vector3(), goalOffset = new THREE.Vector3();
  let look: WeatherLook | undefined, goalLook: WeatherLook | undefined;
  let ground: GroundCover = { wet: 0, puddles: 0, snow: 0 };
  const focus = new THREE.Vector3();
  const air = { rain: new THREE.Color(), snow: new THREE.Color() };
  const white = new THREE.Color(1, 1, 1);
  const cloudGrey = new THREE.Color();
  const calm = typeof matchMedia === "function" ? matchMedia("(prefers-reduced-motion: reduce)") : undefined;
  let untilFlash = 3, sinceFlash = Infinity;

  /** Cloud colours from the light on them: the side towards the sun or moon, and the side the sky lights. */
  function paintClouds(sunAlt: number, storm: number, sheet: number, moonlight: number): void {
    const { zenith, horizon, sun: sunColour, cloudLit, cloudDark } = goalColours;
    const day = smoothstep(-7, 12, sunAlt), low = smoothstep(-6, 2, sunAlt) * (1 - smoothstep(6, 24, sunAlt));
    cloudLit.copy(sunColour).lerp(white, 0.5 * smoothstep(8, 28, sunAlt)).multiplyScalar((0.035 + 0.05 * moonlight + 0.82 * day) * (1 + 0.55 * low));
    cloudLit.multiplyScalar((1 - 0.45 * storm) * (1 - 0.3 * sheet));
    cloudDark.copy(zenith).lerp(horizon, 0.62 - 0.25 * low);
    const grey = cloudDark.r * 0.3 + cloudDark.g * 0.5 + cloudDark.b * 0.2;
    cloudDark.lerp(cloudGrey.setRGB(grey, grey, grey * 1.06), 0.45).multiplyScalar((0.66 + 0.12 * sheet) * (1 - 0.3 * storm));
  }

  function applyEnvironment(snapshot: CampusEnvironmentSnapshot): void {
    const { lighting, solar, lunar } = snapshot;
    goalLook = weatherLook(snapshot);

    goalColours.zenith.setHex(lighting.skyZenithColor);
    goalColours.horizon.setHex(lighting.skyHorizonColor);
    goalColours.fog.setHex(lighting.fogColor);
    goalColours.sun.setHex(lighting.sunColor);
    goalColours.hemiSky.setHex(lighting.hemiSkyColor);
    goalColours.hemiGround.setHex(lighting.hemiGroundColor);
    paintClouds(solar.altitudeDeg, goalLook.storm, goalLook.sheet, lunar.altitudeDeg > 0 ? lunar.illumination : 0);
    // Rain keeps its plain grey sky.
    const painted = 1 - smoothstep(0.04, 0.16, goalLook.rain);

    goalSunDir.set(...solar.sunDirection).normalize();
    goalMoonDir.set(...lunar.moonDirection).normalize();
    goalOffset.set(...lighting.sunOffset);
    Object.assign(goalLevels, {
      exponent: lighting.skyExponent, sunAlt: solar.altitudeDeg, moonAlt: lunar.altitudeDeg, moonIllum: lunar.illumination,
      attenuation: lighting.cloudAttenuation, night: 1 - smoothstep(-11, -2, solar.altitudeDeg),
      sunLight: lighting.sunIntensity, hemiLight: lighting.hemiIntensity, fogNear: lighting.fogNear, fogFar: lighting.fogFar,
      exposure: lighting.exposure, shadow: smoothstep(0, 0.35, lighting.shadowStrength), air: lighting.ambientFactor,
      day: skyShares(solar.altitudeDeg).day,
      // A closed sheet has no outlines to paint, so its soft folds show instead.
      painted: painted * (1 - 0.85 * goalLook.sheet),
    });
    const moonlight = lunar.illumination * smoothstep(-2, 6, lunar.altitudeDeg);
    paintSky(solar.altitudeDeg, { sheet: goalLook.sheet, storm: goalLook.storm, painted, moonlight }, goalColours, goalLevels);
    if (!look) settle();
  }

  function snapLighting(): void {
    if (!look || !goalLook) return;
    ease(1);
  }

  function settle(): void {
    if (!goalLook) return;
    look = { ...goalLook };
    ground = settledGround(goalLook);
    ease(1);
    clouds.redraw(look, currentOffset, focus);
  }

  /** Move everything that share of the way to its goal. */
  function ease(share: number): void {
    for (const key of Object.keys(colours) as (keyof typeof colours)[]) colours[key].lerp(goalColours[key], share);
    for (const key of Object.keys(levels) as (keyof typeof levels)[]) levels[key] += (goalLevels[key] - levels[key]) * share;
    uniforms.uSunDir.value.lerp(goalSunDir, share).normalize();
    uniforms.uMoonDir.value.lerp(goalMoonDir, share).normalize();
    currentOffset.lerp(goalOffset, share);

    uniforms.uSkyExponent.value = levels.exponent;
    uniforms.uSunAltDeg.value = levels.sunAlt;
    uniforms.uMoonAltDeg.value = levels.moonAlt;
    uniforms.uMoonIllum.value = levels.moonIllum;
    uniforms.uCloudAttenuation.value = levels.attenuation;
    uniforms.uNightFactor.value = levels.night;
    uniforms.uDay.value = levels.day;
    uniforms.uPainted.value = levels.painted > 0.999 ? 1 : levels.painted < 0.001 ? 0 : levels.painted;
    uniforms.uLightDir.value.copy(currentOffset).normalize();
    surfaceUniforms.uTowardLight.value.copy(uniforms.uLightDir.value);
    uniforms.uCirrus.value = look!.cirrus * (1 - 0.85 * look!.sheet);
    uniforms.uFog.value = look!.fog;
    sun.position.copy(sun.target.position).add(currentOffset);
    sun.intensity = levels.sunLight;
    sun.shadow.intensity = levels.shadow;
    sun.shadow.autoUpdate = levels.shadow > 0.01;
    hemi.intensity = levels.hemiLight;
    background.copy(colours.fog);
    fog.color.copy(colours.fog);
    fog.near = levels.fogNear;
    fog.far = levels.fogFar;
    renderer.toneMappingExposure = levels.exposure;

    surfaceUniforms.uSkyTop.value.copy(colours.zenith);
    surfaceUniforms.uSkySide.value.copy(colours.horizon);
    // Under a closed sheet the light is even, and the sun is already dimmed for it.
    const broken = smoothstep(0.03, 0.3, look!.coverage) * (1 - smoothstep(0.62, 0.92, look!.coverage));
    surfaceUniforms.uShadeStrength.value = 0.72 * broken * smoothstep(-2, 6, levels.sunAlt);
    surfaceUniforms.uShine.value = levels.shadow ** 2;
    surfaceUniforms.uSparkle.value = 0.9 * levels.shadow ** 4 * smoothstep(0, 10, levels.sunAlt);
    air.rain.copy(colours.horizon).lerp(white, 0.35 * smoothstep(-8, 10, levels.sunAlt)).addScalar(0.02);
    air.snow.copy(colours.hemiSky).multiplyScalar(0.35 + 0.75 * levels.air).lerp(white, 0.3 * smoothstep(-6, 12, levels.sunAlt));
  }

  /** Lightning now and then. It brightens the cloud and the ground for a moment, twice at most. */
  function thunder(dt: number): void {
    sinceFlash += dt;
    if (look!.lightning > 0.5 && (untilFlash -= dt) <= 0) {
      untilFlash = 6 + Math.random() * 13;
      sinceFlash = 0;
      const angle = Math.random() * Math.PI * 2;
      uniforms.uBolt.value.set(Math.cos(angle), 0, Math.sin(angle), Math.random());
    }
    const t = sinceFlash, soft = calm?.matches;
    const flash = soft ? 0.35 * Math.min(1, t / 0.4) * Math.exp(-t * 1.6)
      : Math.exp(-t * 9) + (t > 0.34 ? 0.55 * Math.exp(-(t - 0.34) * 6) : 0);
    uniforms.uFlash.value = flash > 0.004 ? flash : 0;
    hemi.intensity = levels.hemiLight + uniforms.uFlash.value * (soft ? 0.4 : 1.1);
  }

  function update(dt: number, camera: THREE.PerspectiveCamera): void {
    if (!look || !goalLook) return;
    if (dt > 0) {
      easeLook(look, goalLook, dt);
      weatherGround(ground, look, dt);
      ease(1 - Math.exp(-dt / 2.5));
      uniforms.uTime.value = (uniforms.uTime.value + dt) % 3600;
      thunder(dt);
      clouds.update(dt, look, currentOffset, camera.position);
    }
    // Rain leaves no rings on frozen ground.
    surfaces.update(dt, ground, look.temperatureC > -1 ? look.rain : 0, clouds.uniforms, focus);
    deepSnow.update(dt, ground.snow, look.snow, focus);
    precipitation.update(dt, look, air, camera, renderer.domElement.height);
  }

  function follow(at: THREE.Vector3): void {
    focus.copy(at);
    sky.position.copy(at);
    sun.target.position.set(Math.round(at.x), Math.round(at.y), Math.round(at.z));
    sun.position.copy(sun.target.position).add(currentOffset);
  }

  return { applyEnvironment, follow, update, snapLighting, settle, snow: deepSnow };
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
