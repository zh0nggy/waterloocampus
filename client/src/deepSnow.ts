import * as THREE from "three";
import type { Player } from "./player";
import { SnowTracks, TRACKS_GLSL, trackUniforms } from "./snowTracks";
import { SHELTER_SPAN, shadeByClouds, surfaceUniforms, type WeatherSurfaces } from "./weatherSurfaces";

// Snow with real depth. Maps from above tell how high the ground is, what is lawn and
// what is paved, and where roofs are. A sheet of snow follows that ground round the
// explorer: deep on lawns, trodden thin on paths, drifted up against walls. Trees,
// roofs and benches carry caps, which are raised copies of their own upper faces.
// Further off, the white that weatherSurfaces.ts paints on the ground takes over.

/** Meshes on these layers show up in the maps of the lawns, of all the ground, and of water. */
export const LAWN_LAYER = 2, GROUND_LAYER = 3, WATER_LAYER = 4;

const SIZE = 1024;
const RANGE = 260;
/** Depth in metres on an open lawn once it has snowed for long. */
const DEPTH = 0.42;
/** Metres from the explorer to where the sheet has thinned out to nothing. */
const REACH = 78;
/** The sheet is made of three grids, each coarser than the one inside it: half width and size of a cell in metres. */
const GRIDS = [[0, 19.2, 0.3], [19.2, 43.2, 0.6], [43.2, 79.2, 1.2]] as const;
const CAP_REACH = 150;
/** Corners along each side of the two patches of snow whose height is read back, one round the explorer and one round the bike. */
const PATCH = 16;
/** How far soles and tyres press into the snow. */
const SINK = 0.03;

const uniforms = {
  uField: { value: null as THREE.Texture | null },
  /** Centre of the field in x and z, and the height it is measured from. */
  uFieldAt: { value: new THREE.Vector3() },
  uSheetAt: { value: new THREE.Vector2() },
  uLying: { value: 0 },
};

const FIELD = /* glsl */ `
uniform highp sampler2D uField;
uniform vec3 uFieldAt;
uniform float uLying;
uniform sampler2D uGrain;
vec4 fieldAt(vec2 xz) { return texture2D(uField, vec2(xz.x - uFieldAt.x, uFieldAt.z - xz.y) / ${SHELTER_SPAN.toFixed(1)} + 0.5); }
`;
const HEIGHT = /* glsl */ `
${FIELD}
uniform vec2 uSheetAt;
float snowTop(vec2 xz) {
  vec4 field = fieldAt(xz);
  float lump = 0.62 + 0.55 * texture2D(uGrain, xz * 0.019).r + 0.25 * texture2D(uGrain, xz * 0.071 + 0.3).g;
  float fade = 1.0 - smoothstep(${(REACH - 22).toFixed(1)}, ${REACH.toFixed(1)}, distance(xz, uSheetAt));
  float deep = (field.g * lump + field.b * 1.1) * ${DEPTH.toFixed(2)} * uLying * fade;
  // Where there is hardly any, the sheet stays just under the ground.
  return field.r + uFieldAt.y + deep - 0.07 * (1.0 - smoothstep(0.0, 0.12, deep));
}
`;

/** The sky fills the shade on snow, so it turns blue there rather than brown. */
const BLUE_SHADE = /* glsl */ `#include <opaque_fragment>
{
  const vec3 EYE = vec3(0.3, 0.6, 0.1);
  float sunny = dot(reflectedLight.directDiffuse, EYE), filled = dot(reflectedLight.indirectDiffuse, EYE);
  float shade = 1.0 - clamp(sunny / max(sunny + filled, 1e-4) * 1.5, 0.0, 1.0);
  vec3 blue = mix(vec3(dot(gl_FragColor.rgb, EYE)), gl_FragColor.rgb, 0.5) * vec3(1.0, 1.15, 1.38);
  gl_FragColor.rgb = mix(gl_FragColor.rgb * 1.12, blue, 0.25 + 0.6 * shade);
}`;

/** Works out the same height as the sheet at each corner of both patches, and writes one pixel for each. */
const SURVEY_VERTEX = /* glsl */ `
${HEIGHT}
uniform vec2 uPatchAt[2];
varying vec2 vHeights;
void main() {
  vec2 xz = uPatchAt[int(position.z)] + position.xy * ${GRIDS[0][2].toFixed(1)};
  vHeights = vec2(snowTop(xz), fieldAt(xz).r + uFieldAt.y);
  gl_PointSize = 1.0;
  gl_Position = vec4((position.x + position.z * ${PATCH.toFixed(1)} + 0.5) / ${PATCH.toFixed(1)} - 1.0, (position.y + 0.5) / ${(PATCH / 2).toFixed(1)} - 1.0, 0.0, 1.0);
}
`;

const caps = new Set<THREE.Mesh>();
const capMaterials = new Map<boolean, THREE.Material>();

/** A raised copy of the mesh in white, cut away wherever the snow would slide off or never land. */
function capMaterial(leaves: boolean): THREE.Material {
  const made = capMaterials.get(leaves);
  if (made) return made;
  const material = new THREE.MeshStandardMaterial({
    color: 0xf3f5f8, roughness: 0.95, side: leaves ? THREE.DoubleSide : THREE.FrontSide, flatShading: true,
    polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4,
  });
  material.onBeforeCompile = shader => {
    shadeByClouds(shader);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = FIELD + "varying float vCapHigh;\n" + shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vec3 capAt = (modelMatrix * vec4(position, 1.0)).xyz;
      // A low bush or a reed can't carry as much as the crown of a tree.
      vCapHigh = ${leaves ? "smoothstep(0.8, 4.0, capAt.y - uFieldAt.y - fieldAt(capAt.xz).r)" : "1.0"};
      transformed += inverse(mat3(modelMatrix)) * vec3(0.0, uLying * ${leaves ? "mix(0.07, 0.5, vCapHigh)" : "0.17"} * (0.55 + 0.9 * texture2D(uGrain, capAt.xz * 0.09).r), 0.0);`);
    shader.fragmentShader = "varying float vCapHigh;\nuniform highp sampler2D uShelter;\nuniform vec3 uShelterAt;\n" + shader.fragmentShader
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      // What faces up carries snow. On anything built, upright faces close the side of the cap.
      float capUp = (normal * mat3(viewMatrix)).y;
      if (${leaves ? "capUp < mix(0.72, 0.34, vCapHigh)" : "capUp < -0.04 || (capUp > 0.05 && capUp < 0.4)"}) discard;
      vec3 capHere = cameraPosition - vViewPosition * mat3(viewMatrix);
      vec2 capUv = vec2(capHere.x - uShelterAt.x, uShelterAt.y - capHere.z) / ${SHELTER_SPAN.toFixed(1)} + 0.5;
      if (max(abs(capUv.x - 0.5), abs(capUv.y - 0.5)) < 0.49 && uShelterAt.z - texture2D(uShelter, capUv).r * ${RANGE.toFixed(1)} > capHere.y + 0.55) discard;`)
      .replace("#include <opaque_fragment>", BLUE_SHADE);
  };
  material.customProgramCacheKey = () => `snow-cap-${leaves}`;
  capMaterials.set(leaves, material);
  return material;
}

export function addSnowCap(mesh: THREE.Mesh): void {
  const cap = new THREE.Mesh(mesh.geometry, capMaterial(mesh.name.endsWith("foliage")));
  cap.name = "snow-cap";
  cap.visible = false;
  cap.receiveShadow = true;
  cap.raycast = () => {};
  mesh.add(cap);
  caps.add(cap);
}

const DEPTH_MAP = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
const depthTarget = () => new THREE.WebGLRenderTarget(SIZE, SIZE, { ...DEPTH_MAP, depthTexture: new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType) });

export class DeepSnow {
  readonly tracks: SnowTracks;
  private ground = depthTarget();
  private lawn = depthTarget();
  private field = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.FloatType, depthBuffer: false });
  private water = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, toneMapped: false });
  private stage = new THREE.Scene();
  private eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private sheet: THREE.Mesh;
  private able: boolean;
  private seen = 0;
  private step = 0;
  private untilCaps = 0;
  private survey = new THREE.Scene();
  private surveyed = new THREE.WebGLRenderTarget(PATCH * 2, PATCH, { ...DEPTH_MAP, type: THREE.FloatType, depthBuffer: false });
  private patchAt = { value: [new THREE.Vector2(), new THREE.Vector2()] };
  private reading = false;
  /** Heights of the snow and of the ground below it, as they were last read, and the corner where each patch starts. */
  private heights = new Float32Array(PATCH * PATCH * 2 * 4);
  private heightsAt?: THREE.Vector2[];

  constructor(private renderer: THREE.WebGLRenderer, scene: THREE.Scene, private surfaces: WeatherSurfaces) {
    this.tracks = new SnowTracks(renderer);
    // Without these the snow is only painted on the ground, as it is in the distance.
    this.able = renderer.extensions.has("EXT_color_buffer_float") && renderer.extensions.has("OES_texture_float_linear");
    this.field.texture.minFilter = this.field.texture.magFilter = THREE.LinearFilter;
    uniforms.uField.value = this.field.texture;

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: {
        uGround: { value: this.ground.depthTexture }, uWater: { value: this.ground.texture },
        uLawn: { value: this.lawn.depthTexture }, uRoof: surfaceUniforms.uShelter,
      },
      vertexShader: "varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: FIELD_FRAGMENT, depthTest: false, depthWrite: false,
    }));
    quad.frustumCulled = false;
    this.stage.add(quad);

    const corners: number[] = [];
    for (let i = 0; i < PATCH * PATCH * 2; i++) corners.push(i % PATCH, Math.floor(i / PATCH) % PATCH, Math.floor(i / PATCH / PATCH));
    const points = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      uniforms: { ...uniforms, uGrain: surfaceUniforms.uGrain, uPatchAt: this.patchAt },
      vertexShader: SURVEY_VERTEX, fragmentShader: "varying vec2 vHeights;\nvoid main() { gl_FragColor = vec4(vHeights, 0.0, 1.0); }",
      depthTest: false, depthWrite: false,
    }));
    points.geometry.setAttribute("position", new THREE.Float32BufferAttribute(corners, 3));
    points.frustumCulled = false;
    this.survey.add(points);

    this.sheet = new THREE.Mesh(sheetGeometry(), sheetMaterial());
    this.sheet.name = "snow-sheet";
    this.sheet.receiveShadow = true;
    this.sheet.frustumCulled = false;
    this.sheet.visible = false;
    this.sheet.raycast = () => {};
    scene.add(this.sheet);
  }

  /** Usual depth on a lawn in metres. */
  get depth(): number { return this.sheet.visible ? DEPTH * uniforms.uLying.value : 0; }

  /** Leave tracks behind the explorer, and keep the height of the snow round them and their bike up to date. */
  follow(player: Player): void {
    this.tracks.record(player);
    if (this.sheet.visible && !this.reading) void this.readHeights(player.position, player.character.vehicle.position);
  }

  /** The answer comes a frame or two later, which the size of the patch allows for. */
  private async readHeights(...places: THREE.Vector3[]): Promise<void> {
    const { renderer, surveyed } = this, cell = GRIDS[0][2], before = renderer.getRenderTarget();
    const starts = places.map(({ x, z }) => new THREE.Vector2(Math.round(x / cell) - PATCH / 2, Math.round(z / cell) - PATCH / 2).multiplyScalar(cell));
    this.patchAt.value = starts;
    this.reading = true;
    renderer.setRenderTarget(surveyed);
    renderer.render(this.survey, this.eye);
    renderer.setRenderTarget(before);
    try {
      await renderer.readRenderTargetPixelsAsync(surveyed, 0, 0, PATCH * 2, PATCH, this.heights);
      this.heightsAt = starts;
    } catch {
      // Without an answer everyone stands on the ground below the snow.
      this.heightsAt = undefined;
    }
    this.reading = false;
  }

  /** How far above the ground the snow carries someone, or undefined where that isn't known yet. */
  liftAt(x: number, z: number, ground: number): number | undefined {
    if (!this.sheet.visible) return 0;
    const cell = GRIDS[0][2], { heights } = this;
    for (const [patch, start] of (this.heightsAt ?? []).entries()) {
      const u = (x - start.x) / cell, v = (z - start.y) / cell, i = Math.floor(u), j = Math.floor(v);
      if (i < 0 || j < 0 || i > PATCH - 2 || j > PATCH - 2) continue;
      const at = (di: number, dj: number, channel: number) => heights[((j + dj) * PATCH * 2 + patch * PATCH + i + di) * 4 + channel];
      const mix = (channel: number) => {
        const near = at(0, 0, channel) * (1 - u + i) + at(1, 0, channel) * (u - i);
        return near + (at(0, 1, channel) * (1 - u + i) + at(1, 1, channel) * (u - i) - near) * (v - j);
      };
      // The maps only know the topmost ground, so someone below a bridge stays where they are.
      return Math.abs(mix(1) - ground) > 0.5 ? 0 : Math.max(0, mix(0) - ground - SINK);
    }
    return undefined;
  }

  update(dt: number, lying: number, falling: number, focus: THREE.Vector3): void {
    uniforms.uLying.value = Math.min(1, lying * 1.12);
    this.tracks.update(dt, lying, falling, focus);
    if (this.able && lying > 0.02) this.mapGround();
    this.sheet.visible = this.able && lying > 0.02 && this.seen > 0;
    // Steps of a whole coarse cell, so every corner stays on the same spot of ground
    const cell = GRIDS[2][2], x = Math.round(focus.x / cell) * cell, z = Math.round(focus.z / cell) * cell;
    this.sheet.position.set(x, 0, z);
    uniforms.uSheetAt.value.set(x, z);
    if ((this.untilCaps -= dt) <= 0 || dt === 0) {
      this.untilCaps = 0.4;
      this.showCaps(lying > 0.18, focus);
    }
  }

  /** Redraw the maps after the map of roofs, one a frame to keep each frame short. */
  private mapGround(): void {
    const { surfaces, renderer } = this;
    if (this.step === 0 && surfaces.looks === this.seen) return;
    if (!this.seen) this.step = 0;
    do {
      if (this.step === 0) {
        if (!surfaces.looks) return;
        surfaces.drawFromAbove(this.ground, GROUND_LAYER);
        surfaces.drawFromAbove(this.ground, WATER_LAYER, this.water, false);
      } else if (this.step === 1) {
        surfaces.drawFromAbove(this.lawn, LAWN_LAYER);
      } else {
        const before = renderer.getRenderTarget(), at = surfaceUniforms.uShelterAt.value;
        renderer.setRenderTarget(this.field);
        renderer.render(this.stage, this.eye);
        renderer.setRenderTarget(before);
        uniforms.uFieldAt.value.set(at.x, at.z, at.y);
      }
      this.step = (this.step + 1) % 3;
      // The first time, the snow should be there at once.
    } while (this.step !== 0 && !this.seen);
    if (this.step === 0) this.seen = surfaces.looks;
  }

  private showCaps(snowy: boolean, focus: THREE.Vector3): void {
    for (const cap of caps) {
      let top: THREE.Object3D = cap;
      while (top.parent) top = top.parent;
      // The stream takes whole pieces of the campus away.
      if (!(top as THREE.Scene).isScene) { caps.delete(cap); continue; }
      let near = false;
      if (snowy) {
        const { geometry } = cap;
        if (!geometry.boundingSphere) geometry.computeBoundingSphere();
        const { center, radius } = geometry.boundingSphere!;
        near = ball.copy(center).applyMatrix4(cap.matrixWorld).distanceTo(focus) - radius < CAP_REACH;
      }
      cap.visible = near;
    }
  }
}
const ball = new THREE.Vector3();

/** Height of the ground in red, the share of a full depth in green, and drifts by walls in blue. */
const FIELD_FRAGMENT = /* glsl */ `
uniform highp sampler2D uGround;
uniform highp sampler2D uLawn;
uniform highp sampler2D uRoof;
uniform sampler2D uWater;
varying vec2 vUv;
const float RANGE = ${RANGE.toFixed(1)};
const float TEXEL = ${(1 / SIZE).toFixed(8)};
void main() {
  float here = texture2D(uGround, vUv).r, share = 0.0, count = 0.0, height = 0.0, heights = 0.0;
  for (int y = -4; y <= 4; y++) for (int x = -4; x <= 4; x++) {
    float away = length(vec2(x, y));
    if (away > 4.3) continue;
    vec2 at = vUv + vec2(x, y) * TEXEL;
    float ground = texture2D(uGround, at).r, lawn = texture2D(uLawn, at).r, roof = texture2D(uRoof, at).r;
    bool bare = (ground - roof) * RANGE > 0.35 || ground > 0.999 || texture2D(uWater, at).r > 0.5;
    // Feet and salt keep the paving nearly clear.
    share += bare ? 0.0 : (lawn - ground) * RANGE < 0.03 ? 1.0 : 0.045;
    count += 1.0;
    if (away < 1.5 && abs(ground - here) * RANGE < 0.3) { height += ground; heights += 1.0; }
  }
  share /= count;
  float walls = 0.0;
  for (int i = 0; i < 24; i++) {
    float turn = float(i) * 2.39996, r = 3.0 + float(i) * 0.38;
    vec2 at = vUv + vec2(cos(turn), sin(turn)) * r * TEXEL;
    walls += step(0.9, (texture2D(uGround, at).r - texture2D(uRoof, at).r) * RANGE) / 24.0;
  }
  float open = step((here - texture2D(uRoof, vUv).r) * RANGE, 0.35);
  gl_FragColor = vec4(-height / max(heights, 1.0) * RANGE, share, open * smoothstep(0.02, 0.6, walls) * share, 1.0);
}
`;

function sheetGeometry(): THREE.BufferGeometry {
  const points: number[] = [], index: number[] = [];
  for (const [inner, outer, cell] of GRIDS) {
    const n = Math.round((outer * 2) / cell), first = points.length / 3;
    for (let y = 0; y <= n; y++) for (let x = 0; x <= n; x++) points.push(x * cell - outer, 0, y * cell - outer);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      // Each grid starts a cell inside the edge of the finer one, which hides the seam.
      const reach = Math.max(Math.abs((x + 0.5) * cell - outer), Math.abs((y + 0.5) * cell - outer));
      if (reach < inner - cell) continue;
      const a = first + y * (n + 1) + x, b = a + 1, c = a + n + 1, d = c + 1;
      if ((x + y) % 2) index.push(a, c, b, b, c, d); else index.push(a, c, d, a, d, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setIndex(index);
  return geometry;
}

function sheetMaterial(): THREE.Material {
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
  material.onBeforeCompile = shader => {
    shadeByClouds(shader);
    Object.assign(shader.uniforms, uniforms, trackUniforms);
    shader.vertexShader = HEIGHT + "varying vec3 vSnowAt;\n" + shader.vertexShader
      .replace("#include <beginnormal_vertex>", `vec2 snowXZ = position.xz + modelMatrix[3].xz;
        const vec2 NEXT = vec2(0.3, 0.0);
        vec3 objectNormal = normalize(vec3(snowTop(snowXZ - NEXT.xy) - snowTop(snowXZ + NEXT.xy), 0.6, snowTop(snowXZ - NEXT.yx) - snowTop(snowXZ + NEXT.yx)));`)
      .replace("#include <begin_vertex>", `vec3 transformed = vec3(position.x, snowTop(snowXZ), position.z);
        vSnowAt = vec3(snowXZ.x, transformed.y, snowXZ.y);`);
    shader.fragmentShader = "uniform sampler2D uGrain;\nuniform float uSparkle;\nvarying vec3 vSnowAt;\n" + TRACKS_GLSL + shader.fragmentShader
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        vec3 snowUp = normal * mat3(viewMatrix);
        // The sheet also spans the steps between two levels, where no snow lies.
        if (snowUp.y < 0.42) discard;
        float snowFar = length(vViewPosition);
        vec4 fine = texture2D(uGrain, vSnowAt.xz * 0.47), finer = texture2D(uGrain, vSnowAt.xz * 2.3);
        vec3 snowTilt = vec3(fine.g - 0.5, 0.0, fine.b - 0.5) * 0.22 + vec3(finer.g - 0.5, 0.0, finer.b - 0.5) * 0.16 * smoothstep(25.0, 4.0, snowFar);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.90, 0.97), smoothstep(1.0, 0.86, snowUp.y));
        if (snowFar < 40.0) {
          vec2 dent = tracksAt(vSnowAt.xz), east = tracksAt(vSnowAt.xz + vec2(TRACK_TEXEL, 0.0)), south = tracksAt(vSnowAt.xz + vec2(0.0, TRACK_TEXEL));
          vec3 lift = vec3(dent.g - dent.r, east.g - east.r, south.g - south.r) * vec3(0.35) - vec3(dent.r, east.r, south.r) * 0.65;
          snowTilt += vec3(lift.x - lift.y, 0.0, lift.x - lift.z) * 2.4;
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.60, 0.68, 0.81), dent.r);
        }
        normal = normalize(normal + mat3(viewMatrix) * snowTilt);`)
      .replace("#include <opaque_fragment>", `
        if (uSparkle > 0.01 && snowFar < 22.0) {
          vec2 glintAt = vSnowAt.xz * 26.0;
          float glint = fract(sin(dot(floor(glintAt), vec2(12.9898, 78.233)) + dot(floor(cameraPosition.xz * 5.0), vec2(3.1, 5.7))) * 43758.5453);
          outgoingLight += vec3(1.0, 0.97, 0.9) * step(0.994, glint) * smoothstep(0.24, 0.08, length(fract(glintAt) - 0.5)) * uSparkle * wxSun * (1.0 - snowFar / 22.0);
        }
        ${BLUE_SHADE}`);
  };
  material.customProgramCacheKey = () => "snow-sheet";
  return material;
}
