import * as THREE from "three";
import type { WorldData } from "@wc/shared";
import { createBoundaryBarrier } from "./bounds";
import { createSun, daylight, yieldFrame } from "./lighting";
import { loadCampus } from "./campusStream";
import { FootprintCollider } from "./collision";
import { Player } from "./player";
import { CampusMap } from "./map";
import { ExplorerControls } from "./controls";
import { WalkGuide } from "./guide";
import { Walkways, destinations } from "./walkways";
import { Pedestrians } from "./pedestrians";
import { Wardrobe, loadLook } from "./wardrobe";
import { createZoneBorders, STATUS_COLOR, zoneAt } from "./zones";

const canvas = document.getElementById("scene") as HTMLCanvasElement;
const status = document.getElementById("status")!;
const loadingWrap = document.getElementById("loading-wrap")!;
const loadingFill = document.getElementById("loading-fill")!;
const loadingRider = document.querySelector<HTMLElement>(".loading-rider")!;
const startPage = document.querySelector<HTMLButtonElement>("#start-page")!;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const placeEl = document.getElementById("place")!;
const zoneEl = document.getElementById("zone")!;
const coordsEl = document.getElementById("coords")!;
const minimapEl = document.getElementById("minimap") as HTMLCanvasElement;
const bigmapBack = document.querySelector<HTMLDialogElement>("#bigmap-back")!;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 1200);

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

const EASE_RIDE = "cubic-bezier(.22, .25, .4, 1)";
const EASE_FINISH = "cubic-bezier(.22, .25, .36, 1)";
let currentPct = 0;
let progressFrame = 0;
let animFrom = 0;
let animTo = 0;
let maxVisual = 0;
let fillAnim: Animation | undefined;
let riderAnim: Animation | undefined;

function visualProgress(): number {
  if (!fillAnim) return maxVisual;
  if (fillAnim.playState === "finished") return Math.max(maxVisual, animTo);
  const progress = fillAnim.effect?.getComputedTiming().progress;
  const raw = progress == null ? animFrom : animFrom + (animTo - animFrom) * progress;
  return THREE.MathUtils.clamp(Math.max(maxVisual, raw), 0, 1);
}

function cancelProgressAnimations(): void {
  cancelAnimationFrame(progressFrame);
  fillAnim?.cancel();
  riderAnim?.cancel();
  fillAnim = undefined;
  riderAnim = undefined;
}

function setProgress(pct: number, message: string, expectedMs = 500): void {
  // The terrain download can still report progress after the world request fails.
  if (loadingWrap.classList.contains("error")) return;
  currentPct = Math.max(currentPct, Math.min(100, pct));
  const target = currentPct / 100;
  // After a long scene build, the last frame timestamp can be seconds old.
  // Retarget the compositor animation on a fresh frame so it never starts halfway through.
  cancelAnimationFrame(progressFrame);
  const update = () => {
    loadingWrap.setAttribute("aria-valuenow", String(Math.round(currentPct)));
    if (status.textContent !== message) status.textContent = message;
    if (reducedMotion.matches || typeof loadingFill.animate !== "function") {
      fillAnim?.cancel();
      riderAnim?.cancel();
      fillAnim = riderAnim = undefined;
      maxVisual = animFrom = animTo = target;
      loadingWrap.style.setProperty("--progress", String(target));
      return;
    }
    const from = visualProgress();
    maxVisual = from;
    if (target <= from + 1e-4) {
      if (target >= 1 && !fillAnim) loadingWrap.style.setProperty("--progress", "1");
      return;
    }
    const dist = target - from;
    const duration = target >= 1
      ? THREE.MathUtils.clamp(dist * 550, 90, 220)
      // Cap cruising speed so fast phases never jump, and leave headroom so slow phases keep gliding.
      : Math.max(dist * 2400, expectedMs * 1.2, 220);
    const easing = target >= 1 ? EASE_FINISH : EASE_RIDE;
    fillAnim?.cancel();
    riderAnim?.cancel();
    animFrom = from;
    animTo = target;
    const opts: KeyframeAnimationOptions = { duration, easing, fill: "forwards" };
    fillAnim = loadingFill.animate(
      [{ transform: `scaleX(${from})` }, { transform: `scaleX(${target})` }],
      opts,
    );
    riderAnim = loadingRider.animate(
      [{ transform: `translateX(${from * 100}%)` }, { transform: `translateX(${target * 100}%)` }],
      opts,
    );
  };
  progressFrame = requestAnimationFrame(timestamp => {
    if (performance.now() - timestamp > 50) progressFrame = requestAnimationFrame(update);
    else update();
  });
}

const revision = "__CAMPUS_REVISION__";
// Read the current preload on each navigation. A dev server can stay open
// while a build finishes and makes the matching tiles available.
const campusRoot =
  document.querySelector<HTMLMetaElement>('meta[name="campus-root"]')?.content ||
  document.querySelector<HTMLLinkElement>("link[data-campus]")?.dataset.campus;
const params = new URLSearchParams(location.search);
// Verification area borders and the zone label: only on the test server (npm run dev:test). ?zones=0 hides them there.
const showZones = import.meta.env.MODE === "test" && params.get("zones") !== "0";

function arrival(world: WorldData) {
  const yawParam = params.has("yaw") && Number.isFinite(Number(params.get("yaw")))
    ? Number(params.get("yaw")) : undefined;
  const pos = params.get("pos")?.split(",").map(Number);
  const name = params.get("spawn")?.trim().toLowerCase();
  if (pos?.length === 2 && pos.every(Number.isFinite)) return { e: pos[0], n: pos[1], yaw: yawParam };
  if (name) {
    const match = name === "uwp" ? "claudette millar" : name;
    const building = world.buildings.find(b => b.name?.toLowerCase().includes(match));
    if (building) return { e: building.footprint[0][0], n: building.footprint[0][1], yaw: yawParam };
  }
  const dest = destinations[0];
  return yawParam !== undefined ? { ...dest, yaw: yawParam } : dest;
}

async function loadScene() {
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  if (campusRoot && typeof DecompressionStream !== "undefined" && !params.has("procedural")) {
    try {
      setProgress(28, "Loading campus…", 280);
      const baked = await loadCampus(campusRoot, revision, anisotropy);
      const { e, n, yaw } = arrival(baked.world);
      setProgress(70, "Loading nearby buildings…", 420);
      await baked.stream.prepare(e, n, yaw);
      daylight(scene);
      scene.add(baked.stream.group);
      return baked;
    } catch (error) {
      console.warn("Baked campus unavailable, rebuilding locally:", error);
    }
  }
  const { loadProceduralScene } = await import("./procedural");
  return loadProceduralScene(scene, anisotropy, revision, setProgress);
}

async function start(): Promise<void> {
  const loadStart = performance.now();
  const { world, terrain, bounds, obstacles, buildingDatums, bakedWalkways, stream } = await loadScene();
  const afterScene = performance.now();
  setProgress(88, "Preparing your map…", 180);
  const boundaryBarrier = createBoundaryBarrier(bounds, terrain);
  scene.add(boundaryBarrier.group);
  if (showZones) scene.add(createZoneBorders(terrain));
  // The build drops this import, because only the test server runs in this mode.
  const zoneStatus = import.meta.env.MODE === "test" && showZones
    ? (await import("./zoneStatus")).zoneStatus : undefined;
  const followSun = createSun(scene);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances, 50, buildingDatums);
  collider.addObstacles(obstacles);
  stream?.attachCollider(collider);
  const outfit = loadLook();
  const player = new Player(camera, collider, terrain, scene, bounds, outfit);
  const paths = bakedWalkways
    ? Walkways.fromBaked(bakedWalkways, terrain, collider)
    : new Walkways(world.paths, terrain, collider);
  const pedestrians = new Pedestrians(scene, paths, terrain);
  const wardrobe = new Wardrobe(document.querySelector("#outfit")!, outfit, look => player.character.dress(look));
  const help = document.querySelector<HTMLDialogElement>("#help")!;
  const route = document.getElementById("route")!;
  const intro = document.getElementById("intro")!;
  const mode = document.getElementById("mode")!;
  const notice = document.getElementById("notice")!;
  let noticeTime = 0;
  function notify(text: string): void {
    intro.hidden = true;
    notice.textContent = text;
    notice.hidden = false;
    noticeTime = 2.5;
  }

  const guide = new WalkGuide(player, paths, notify);
  const map = new CampusMap(
    world, collider, minimapEl,
    {
      back: bigmapBack,
      canvas: bigmapBack.querySelector("canvas")!,
      open: document.querySelector("#open-map")!,
      places: bigmapBack.querySelector("select")!,
      name: bigmapBack.querySelector(".bigmap-name")!,
      walk: bigmapBack.querySelector("[data-walk]")!,
      go: bigmapBack.querySelector("[data-go]")!,
      close: bigmapBack.querySelector("[data-close]")!,
    },
    {
      prepareTeleport: stream && (async (e, n) => {
        await stream.prepare(e, n);
        const point = player.landingPoint(e, n);
        if (!point) throw new Error("No open ground near destination");
        await stream.prepare(point[0], -point[2]);
      }),
      onTeleport(e, n, yaw) {
        guide.cancel();
        player.teleport(e, n, yaw);
        if (yaw !== undefined) player.pitch = -0.14;
        pedestrians.update(0, player.position.x, -player.position.z, player.yaw);
      },
      onWalk: (e, n, label) => guide.start(e, n, label),
      onOpen: () => controls.reset(),
    },
    bounds,
    zoneStatus,
  );
  const paused = (): boolean => document.body.classList.contains("loading") || map.open || help.open || wardrobe.dialog.open;
  const controls = new ExplorerControls(canvas, player, paused, () => guide.cancel());

  // Start on the Arts Quad path with the sign in view. Preserve the original
  // named spawns, survey coordinates and explicit first-person deep links.
  const start = arrival(world);
  player.teleport(start.e, start.n, start.yaw);
  // The collider may have moved an indoor or out-of-bounds spawn onto open ground.
  if (Math.hypot(player.position.x - start.e, -player.position.z - start.n) > 1) {
    await stream?.prepare(player.position.x, -player.position.z, player.yaw);
  }

  if (params.has("yaw") && Number.isFinite(Number(params.get("yaw")))) {
    player.yaw = player.facing = Number(params.get("yaw"));
  }
  if (params.has("pitch") && Number.isFinite(Number(params.get("pitch")))) player.pitch = Number(params.get("pitch"));
  player.firstPerson = params.get("fp") === "1";
  coordsEl.hidden = params.get("coords") !== "1";
  if (params.get("tour") === "1") guide.next();

  const button = (key: string) => document.querySelector<HTMLButtonElement>(`[data-action="${key}"]`)!;
  const bike = button("bike"), view = button("view"), tour = button("tour");
  const jump = document.querySelector<HTMLButtonElement>("#jump")!;
  const setPressed = (el: HTMLButtonElement, active: boolean) => el.setAttribute("aria-pressed", String(active));
  function updateHud(): void {
    const { x: e, z } = player.position, n = -z;
    const stop = destinations.find(d => Math.hypot(e - d.e, n - d.n) < 16);
    const place = stop === destinations[0] ? "Arts Quad" : stop?.name;
    placeEl.textContent = boundaryHintTimer > 0 ? "Campus boundary" :
      place ?? collider.nearestNamed(e, n, 45)?.name ?? "Waterloo Campus";
    const activity = player.riding ? "Cycling" : player.speed > 2.9 ? "Running" : player.speed > 0.1 ? "Walking" : "On foot";
    mode.textContent = "Waterloo  ·  " + activity;
    const zone = showZones ? zoneAt(e, n) : undefined;
    zoneEl.hidden = !zone;
    if (zone) {
      const state = zoneStatus?.get(zone);
      zoneEl.textContent = "Zone " + zone;
      zoneEl.style.borderColor = state ? STATUS_COLOR[state] : "";
    }
    if (!coordsEl.hidden) {
      coordsEl.textContent = `${e.toFixed(0)} m E, ${n.toFixed(0)} m N` +
        (terrain.isFlat ? "" : `, ${terrain.elevationASL(e, n).toFixed(0)} m ASL`);
    }
    intro.hidden ||= guide.active || player.speed > 0.1 || player.riding;
    route.hidden = !guide.active;
    if (guide.active) {
      route.querySelector("span")!.textContent = guide.label;
      route.querySelector("strong")!.textContent = Math.ceil(guide.remaining) + " m";
    }
    tour.querySelector("span")!.textContent = guide.active ? "Stop walk" : "Auto walk";
    bike.querySelector("span")!.textContent = player.riding ? "Dismount" : "Bike";
    jump.disabled = player.riding;
    setPressed(tour, guide.active);
    setPressed(bike, player.riding);
    setPressed(view, player.firstPerson);
  }

  let boundaryHintTimer = 0, hudTimer = 0;
  tour.onclick = () => {
    if (guide.active) guide.cancel();
    else if (!guide.next()) notify("Move closer to a campus path");
    updateHud();
  };
  bike.onclick = () => {
    guide.cancel();
    if (!player.toggleBike()) notify("Find some open ground to switch");
    updateHud();
  };
  view.onclick = () => {
    player.firstPerson = !player.firstPerson;
    notify(player.firstPerson ? "First person" : "Third person");
    updateHud();
  };
  button("outfit").onclick = () => { controls.reset(); wardrobe.open(); };
  button("help").onclick = () => { controls.reset(); help.showModal(); };
  for (const dialog of [help, wardrobe.dialog]) {
    dialog.querySelector<HTMLButtonElement>("[data-close]")!.onclick = () => dialog.close();
  }
  for (const dialog of [help, wardrobe.dialog, bigmapBack]) {
    // Return Space to jumping after closing a panel, even if opened by keyboard.
    dialog.addEventListener("close", () => { if (!paused()) canvas.focus({ preventScroll: true }); });
  }
  document.getElementById("dock")!.addEventListener("click", event => {
    const target = (event.target as HTMLElement).closest("button");
    if (target && event.detail) target.blur();
  });

  setProgress(98, "Entering campus…", 180);
  function draw(dt: number): void {
    player.update(dt, guide.steer(dt, controls.read()));
    const east = player.position.x, north = -player.position.z;
    if (dt > 0) stream?.update(east, north, player.yaw);
    pedestrians.update(dt, east, north, player.yaw);
    followSun(player.position);
    boundaryBarrier.update(east, north);
    if (player.hitBoundary) boundaryHintTimer = 1.2;
    else boundaryHintTimer -= dt;
    if ((noticeTime -= dt) <= 0) notice.hidden = true;
    if ((hudTimer -= dt) <= 0) { updateHud(); hudTimer = 0.16; }
    map.update(east, north, player.yaw, guide.route);
    renderer.render(scene, camera);
  }
  const beforeDraw = performance.now();
  draw(0);
  const loadTimeMs = performance.now() - loadStart;
  // Stage 2: silently stream the surrounding 220 m neighborhood across background workers while the start button is shown.
  stream?.prefetchAround(player.position.x, -player.position.z, player.yaw);
  setProgress(100, "Campus ready");
  const loadBreakdown = {
    totalMs: Math.round(loadTimeMs),
    sceneLoadMs: Math.round(afterScene - loadStart),
    initCpuMs: Math.round(beforeDraw - afterScene),
    firstDrawMs: Math.round(performance.now() - beforeDraw),
    fromNavStartMs: Math.round(performance.now()),
  };
  Object.assign(window, { __loadPerf: loadBreakdown });
  if (import.meta.env.DEV) Object.assign(window, {
    __game: { camera, player, scene, map, terrain, bounds, guide, stream, loadTimeMs, loadBreakdown },
  });

  // Camera inspection links need to go straight to their requested view.
  if (params.get("overlay") !== "0") {
    // Let the rider reach the end before replacing the track with the start prompt.
    await yieldFrame();
    if (fillAnim) await fillAnim.finished.catch(() => {});
    document.querySelector<HTMLElement>(".loading-info")!.hidden = true;
    startPage.hidden = false;
    startPage.focus({ preventScroll: true });
    await new Promise<void>(resolve => {
      startPage.addEventListener("click", () => resolve(), { once: true });
    });
    canvas.focus({ preventScroll: true });
  }
  document.body.classList.remove("loading");
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    if (wardrobe.dialog.open) wardrobe.draw(dt);
    else if (map.open) map.update(player.position.x, -player.position.z, player.yaw, guide.route);
    else if (!help.open) draw(dt);
  });
}

start().catch((err) => {
  console.error(err);
  cancelProgressAnimations();
  loadingWrap.classList.add("error");
  status.textContent = "Couldn't load the campus.";
  const retry = document.querySelector<HTMLButtonElement>("#retry")!;
  retry.hidden = false;
  retry.onclick = () => location.reload();
});
