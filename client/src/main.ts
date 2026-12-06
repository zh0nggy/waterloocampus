import * as THREE from "three";
import { clipWorldToBounds, computeMapBounds, createBoundaryBarrier } from "./bounds";
import { buildSceneAsync, createSun, loadWorld } from "./world";
import { FootprintCollider } from "./collision";
import { Player } from "./player";
import { CampusMap } from "./map";
import { Terrain } from "./terrain";

const canvas = document.getElementById("scene") as HTMLCanvasElement;
const overlay = document.getElementById("overlay")!;
const status = document.getElementById("status")!;
const loadingWrap = document.getElementById("loading-wrap")!;
const loadingFill = document.getElementById("loading-fill")!;
const loadingPct = document.getElementById("loading-pct")!;
const placeEl = document.getElementById("place")!;
const coordsEl = document.getElementById("coords")!;
const minimapEl = document.getElementById("minimap") as HTMLCanvasElement;
const bigmapBack = document.getElementById("bigmap-back")!;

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
  await buildSceneAsync(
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
  const player = new Player(camera, canvas, collider, terrain, scene, bounds);
  const map = new CampusMap(
    world,
    collider,
    minimapEl,
    {
      back: bigmapBack,
      canvas: bigmapBack.querySelector("canvas")!,
      name: bigmapBack.querySelector(".bigmap-name")!,
      go: bigmapBack.querySelector("[data-go]")!,
      close: bigmapBack.querySelector("[data-close]")!,
    },
    {
      onTeleport: (east, north) => player.teleport(east, north),
      onOpen: () => overlay.classList.add("hidden"),
      onClose: () => { overlay.classList.remove("hidden"); player.lock(); },
    },
    bounds,
  );

  // Spawn at `?pos=east,north` or `?spawn=<name>` if provided (e.g. ?spawn=uwp), otherwise beside Davis Centre / MC.
  const params = new URLSearchParams(location.search);
  const posParam = params.get("pos")?.split(",").map(Number);
  if (posParam && posParam.length === 2 && Number.isFinite(posParam[0]) && Number.isFinite(posParam[1])) {
    player.teleport(posParam[0], posParam[1]);
  } else {
    const spawnParam = params.get("spawn")?.trim().toLowerCase();
    const spawnTarget =
      spawnParam === "uwp"
        ? world.buildings.find((b) => /claudette millar/i.test(b.name ?? ""))
        : spawnParam
          ? world.buildings.find((b) => (b.name ?? "").toLowerCase().includes(spawnParam))
          : world.buildings.find((b) => /(davis|mathematics & computer)/i.test(b.name ?? ""));
    const [sx, sy] = spawnTarget ? spawnTarget.footprint[0] : [0, 0];
    player.spawnNear(sx, sy);
  }
  const yawParam = Number(params.get("yaw"));
  if (params.has("yaw") && Number.isFinite(yawParam)) {
    player.yaw = yawParam;
    player.facing = yawParam;
  }
  const pitchParam = Number(params.get("pitch"));
  if (params.has("pitch") && Number.isFinite(pitchParam)) {
    player.pitch = pitchParam;
  }
  if (params.get("fp") === "1") player.firstPerson = true;

  // Pre-warm shaders & upload GPU buffers before finishing so clicking to start is instant.
  setProgress(95, "Rendering first frame…");
  await nextFrame();
  player.update(0);
  followSun(player.position);
  map.update(player.position.x, -player.position.z, player.yaw);
  renderer.render(scene, camera);

  const elapsedSec = ((performance.now() - loadStart) / 1000).toFixed(1);
  setProgress(100, `${world.buildings.length} buildings loaded in ${elapsedSec}s. Click to start.`);
  overlay.classList.remove("loading");
  setTimeout(() => loadingWrap.classList.add("done"), 350);

  if (params.get("overlay") === "0") overlay.classList.add("hidden");
  overlay.addEventListener("click", () => player.lock());
  canvas.addEventListener("click", () => { if (!player.active) player.lock(); });
  canvas.addEventListener("player-lock", () => overlay.classList.add("hidden"));
  canvas.addEventListener("player-unlock", () => { if (!map.open) overlay.classList.remove("hidden"); });

  if (import.meta.env.DEV) Object.assign(window, { __game: { camera, player, scene, map, terrain, bounds, loadTimeMs: performance.now() - loadStart } });

  const clock = new THREE.Clock();
  let hudTimer = 0;
  let boundaryHintTimer = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    player.update(dt);
    followSun(player.position);
    const east = player.position.x, north = -player.position.z;
    boundaryBarrier.update(east, north);
    if (player.hitBoundary) boundaryHintTimer = 1.2;
    else if (boundaryHintTimer > 0) boundaryHintTimer -= dt;

    hudTimer += dt;
    if (hudTimer > 0.25) {
      hudTimer = 0;
      const nearest = collider.nearestNamed(east, north, 25)?.name ?? "";
      placeEl.textContent = boundaryHintTimer > 0 ? "Campus Boundary" : nearest;
      coordsEl.textContent = terrain.isFlat
        ? `${east.toFixed(0)} m E, ${north.toFixed(0)} m N`
        : `${east.toFixed(0)} m E, ${north.toFixed(0)} m N, ${terrain.elevationASL(east, north).toFixed(0)} m ASL`;
    }
    map.update(east, north, player.yaw);
    renderer.render(scene, camera);
  });
}

start().catch((err) => {
  console.error(err);
  overlay.classList.remove("loading");
  loadingWrap.classList.add("error");
  status.textContent = `Couldn't load the campus: ${err.message}`;
});
