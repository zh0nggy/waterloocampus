import * as THREE from "three";
import { clipWorldToBounds, computeMapBounds, createBoundaryBarrier } from "./bounds";
import { buildSceneAsync, createSun, loadWorld } from "./world";
import { FootprintCollider } from "./collision";
import { Player } from "./player";
import { CampusMap } from "./map";
import { Terrain } from "./terrain";
import { ExplorerControls } from "./controls";
import { WalkGuide } from "./guide";
import { Walkways, destinations } from "./walkways";
import { Pedestrians } from "./pedestrians";
import { Wardrobe, loadLook } from "./wardrobe";

const canvas = document.getElementById("scene") as HTMLCanvasElement;
const status = document.getElementById("status")!;
const loadingWrap = document.getElementById("loading-wrap")!;
const loadingFill = document.getElementById("loading-fill")!;
const loadingPct = document.getElementById("loading-pct")!;
const placeEl = document.getElementById("place")!;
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

let currentPct = 0;
function setProgress(pct: number, message?: string): void {
  const clamped = Math.max(currentPct, Math.min(100, pct));
  currentPct = clamped;
  const rounded = Math.round(clamped);
  loadingFill.style.width = `${clamped.toFixed(1)}%`;
  loadingPct.textContent = `${rounded}%`;
  loadingWrap.setAttribute("aria-valuenow", String(rounded));
  if (message !== undefined) status.textContent = message;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
}

async function start(): Promise<void> {
  const loadStart = performance.now();
  setProgress(2, "Downloading campus data…");

  // Track real download bytes for both world.json and terrain.bin in parallel (0% -> 25%).
  let worldLoaded = 0, worldTotal = 630_000;
  let terrainLoaded = 0, terrainTotal = 2_010_000;
  const updateDownloadProgress = () => {
    const total = Math.max(1, worldTotal + terrainTotal);
    const frac = Math.min(1, (worldLoaded + terrainLoaded) / total);
    setProgress(2 + frac * 23, "Downloading campus data…");
  };

  const [rawWorld, rawTerrain] = await Promise.all([
    loadWorld("/data/world.json", (loaded, total) => {
      worldLoaded = loaded;
      if (total > 0) worldTotal = total;
      updateDownloadProgress();
    }),
    Terrain.load("/data/terrain.json", (loaded, total) => {
      terrainLoaded = loaded;
      if (total > 0) terrainTotal = total;
      updateDownloadProgress();
    }).catch((err) => {
      console.warn("Terrain load failed, falling back to flat ground:", err);
      terrainLoaded = terrainTotal;
      updateDownloadProgress();
      return Terrain.flat();
    }),
  ]);

  // Cut off all terrain, roads, railways, waterways, water bodies, and lots past the canonical campus border.
  const bounds = computeMapBounds(rawWorld, rawTerrain);
  const terrain = rawTerrain.cropToBounds(bounds);
  const world = clipWorldToBounds(rawWorld, bounds);

  // Build 3D scene in staged async chunks so the loading bar animates smoothly (25% -> 84%).
  const obstacles = await buildSceneAsync(
    scene,
    world,
    terrain,
    renderer.capabilities.getMaxAnisotropy(),
    (fraction, label) => setProgress(25 + fraction * 59, label),
  );

  setProgress(86, "Preparing physics and campus map…");
  await nextFrame();
  const boundaryBarrier = createBoundaryBarrier(bounds, terrain);
  scene.add(boundaryBarrier.group);
  const followSun = createSun(scene);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  collider.addObstacles(obstacles);
  const outfit = loadLook();
  const player = new Player(camera, collider, terrain, scene, bounds, outfit);
  const paths = new Walkways(world.paths, terrain, collider);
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
  );
  const paused = (): boolean => map.open || help.open || wardrobe.dialog.open;
  const controls = new ExplorerControls(canvas, player, paused, () => guide.cancel());

  // Start on the Arts Quad path with the sign in view. Preserve the original
  // named spawns, survey coordinates and explicit first-person deep links.
  const params = new URLSearchParams(location.search);
  const pos = params.get("pos")?.split(",").map(Number);
  const name = params.get("spawn")?.trim().toLowerCase();
  const start = destinations[0];
  if (pos?.length === 2 && pos.every(Number.isFinite)) {
    player.teleport(pos[0], pos[1]);
  } else if (name) {
    const match = name === "uwp" ? "claudette millar" : name;
    const building = world.buildings.find(b => b.name?.toLowerCase().includes(match));
    if (building) player.teleport(...building.footprint[0]);
    else player.teleport(start.e, start.n, start.yaw);
  } else player.teleport(start.e, start.n, start.yaw);

  if (params.has("yaw") && Number.isFinite(Number(params.get("yaw")))) {
    player.yaw = player.facing = Number(params.get("yaw"));
  }
  if (params.has("pitch") && Number.isFinite(Number(params.get("pitch")))) player.pitch = Number(params.get("pitch"));
  player.firstPerson = params.get("fp") === "1";
  coordsEl.hidden = params.get("coords") !== "1";
  if (params.get("tour") === "1") guide.next();

  const button = (key: string) => document.querySelector<HTMLButtonElement>(`[data-action="${key}"]`)!;
  const bike = button("bike"), view = button("view"), tour = button("tour");
  const wave = button("wave");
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
    wave.disabled = player.riding || player.firstPerson;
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
  wave.onclick = () => player.character.wave();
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

  setProgress(95, "Rendering first frame…");
  await nextFrame();
  function draw(dt: number): void {
    player.update(dt, guide.steer(dt, controls.read()));
    const east = player.position.x, north = -player.position.z;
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
  draw(0);
  setProgress(100);
  document.body.classList.remove("loading");
  if (params.get("outfit") === "1") wardrobe.open();
  if (import.meta.env.DEV) Object.assign(window, {
    __game: { camera, player, scene, map, terrain, bounds, guide, loadTimeMs: performance.now() - loadStart },
  });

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
  loadingWrap.classList.add("error");
  status.textContent = `Couldn't load the campus: ${err.message}`;
});
