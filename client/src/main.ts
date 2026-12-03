import * as THREE from "three";
import { buildScene, createSun, loadWorld } from "./world";
import { FootprintCollider } from "./collision";
import { Player } from "./player";
import { CampusMap } from "./map";
import { Terrain } from "./terrain";

const canvas = document.getElementById("scene") as HTMLCanvasElement;
const overlay = document.getElementById("overlay")!;
const status = document.getElementById("status")!;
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
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 2000);

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

async function start(): Promise<void> {
  const [world, terrain] = await Promise.all([
    loadWorld("/data/world.json"),
    Terrain.load("/data/terrain.json").catch((err) => {
      console.warn("Terrain load failed, falling back to flat ground:", err);
      return Terrain.flat();
    }),
  ]);
  buildScene(scene, world, terrain, renderer.capabilities.getMaxAnisotropy());
  const followSun = createSun(scene);
  const collider = new FootprintCollider(world.buildings, terrain, world.entrances);
  const player = new Player(camera, canvas, collider, terrain, scene);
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
  );

  // Spawn at `?spawn=<name>` if provided (e.g. ?spawn=uwp), otherwise beside Davis Centre / MC.
  const spawnParam = new URLSearchParams(location.search).get("spawn")?.trim().toLowerCase();
  const spawnTarget =
    spawnParam === "uwp"
      ? world.buildings.find((b) => /claudette millar/i.test(b.name ?? ""))
      : spawnParam
        ? world.buildings.find((b) => (b.name ?? "").toLowerCase().includes(spawnParam))
        : world.buildings.find((b) => /(davis|mathematics & computer)/i.test(b.name ?? ""));
  const [sx, sy] = spawnTarget ? spawnTarget.footprint[0] : [0, 0];
  player.spawnNear(sx, sy);

  status.textContent = `${world.buildings.length} buildings loaded. Click to start.`;
  overlay.addEventListener("click", () => player.lock());
  canvas.addEventListener("click", () => { if (!player.active) player.lock(); });
  canvas.addEventListener("player-lock", () => overlay.classList.add("hidden"));
  canvas.addEventListener("player-unlock", () => { if (!map.open) overlay.classList.remove("hidden"); });

  if (import.meta.env.DEV) Object.assign(window, { __game: { camera, player, scene, map, terrain } });

  const clock = new THREE.Clock();
  let hudTimer = 0;
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    player.update(dt);
    followSun(player.position);

    hudTimer += dt;
    if (hudTimer > 0.25) {
      hudTimer = 0;
      const east = player.position.x, north = -player.position.z;
      placeEl.textContent = collider.nearestNamed(east, north, 25)?.name ?? "";
      coordsEl.textContent = terrain.isFlat
        ? `${east.toFixed(0)} m E, ${north.toFixed(0)} m N`
        : `${east.toFixed(0)} m E, ${north.toFixed(0)} m N, ${terrain.elevationASL(east, north).toFixed(0)} m ASL`;
    }
    map.update(player.position.x, -player.position.z, player.yaw);
    renderer.render(scene, camera);
  });
}

start().catch((err) => {
  console.error(err);
  status.textContent = `Couldn't load the campus: ${err.message}`;
});
