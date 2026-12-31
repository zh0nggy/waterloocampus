import * as THREE from "three";
import type { WorldData } from "@wc/shared";
import { createBoundaryBarrier } from "./bounds";
import { createSun, daylight, yieldFrame } from "./lighting";
import { loadCampus } from "./campusStream";
import { FootprintCollider } from "./collision";
import { Player } from "./player";
import { CampusMap } from "./map";
import { ExplorerControls } from "./controls";
import { destinations } from "./walkways";
import { WalkTrail } from "./walkTrail";
import { createZoneBorders, STATUS_COLOR, zoneAt } from "./zones";
import type { LoadingHooks } from "./main";

export async function boot({ revisions, setProgress, finishLoading, showStartPrompt }: LoadingHooks): Promise<void> {
  const loadStart = performance.now();
  const canvas = document.getElementById("scene") as HTMLCanvasElement;
  const placeEl = document.getElementById("place")!;
  const zoneEl = document.getElementById("zone")!;
  const coordsEl = document.getElementById("coords")!;
  const minimapEl = document.getElementById("minimap") as HTMLCanvasElement;
  const bigmapBack = document.querySelector<HTMLDialogElement>("#bigmap-back")!;

  const { revision, terrainRevision, pavingRevision } = revisions;
  // Read the current preload on each navigation. A dev server can stay open
  // while a build finishes and makes the matching tiles available.
  const campusRoot =
    document.querySelector<HTMLMetaElement>('meta[name="campus-root"]')?.content ||
    document.querySelector<HTMLLinkElement>("link[data-campus]")?.dataset.campus;
  const latestMeta = document.querySelector<HTMLMetaElement>('meta[name="campus-latest"]');
  const latestRoot = latestMeta?.content || "";
  const latestRev = latestMeta?.dataset.rev || "";
  const hasDevCache = document.querySelector<HTMLMetaElement>('meta[name="campus-dev-cache"]')?.content === "1";
  const params = new URLSearchParams(location.search);
  const skipOverlay = params.get("overlay") === "0";
  // Verification area borders and the zone label: only on the test server (npm run dev:test). ?zones=0 hides them there.
  const showZones = import.meta.env.MODE === "test" && params.get("zones") !== "0";
  const useLatestBake = (params.get("baked") === "latest" || params.get("baked") === "1") && Boolean(latestRoot && latestRev);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.debug.checkShaderErrors = false;
  if (!skipOverlay) await yieldFrame();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  if (!skipOverlay) await yieldFrame();

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 1200);

  addEventListener("resize", () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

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
    const bakedRoot = useLatestBake ? latestRoot : campusRoot;
    const bakedRev = useLatestBake ? latestRev : revision;
    if (bakedRoot && typeof DecompressionStream !== "undefined" && !params.has("procedural")) {
      try {
        setProgress(28, useLatestBake ? "Loading last baked campus…" : "Loading campus…", 280);
        const baked = await loadCampus(bakedRoot, bakedRev, anisotropy, tex => renderer.initTexture(tex));
        const { e, n, yaw } = arrival(baked.world);
        setProgress(65, "Loading nearby buildings…", 420);
        await baked.stream.prepare(e, n, yaw);
        daylight(scene);
        scene.add(baked.stream.group);
        return baked;
      } catch (error) {
        console.warn("Baked campus unavailable, rebuilding locally:", error);
      }
    }
    // Offer a one-click jump to the last completed bake if running a live procedural rebuild in dev:test.
    let fastBtn: HTMLButtonElement | undefined;
    if (import.meta.env.MODE === "test" && latestRoot && latestRev && !params.has("procedural")) {
      const info = document.querySelector<HTMLElement>(".loading-info");
      if (info) {
        fastBtn = document.createElement("button");
        fastBtn.textContent = "Use last baked build (~1s)";
        fastBtn.style.cssText = "margin-top:8px;padding:6px 12px;border-radius:999px;background:rgba(22,30,43,.78);color:#fff;font-size:13px;border:1px solid rgba(255,255,255,.22);";
        fastBtn.onclick = () => {
          const next = new URL(location.href);
          next.searchParams.set("baked", "latest");
          location.href = next.toString();
        };
        info.append(fastBtn);
      }
    }
    const { loadProceduralScene } = await import("./procedural");
    const tRev = terrainRevision.startsWith("__") ? revision : terrainRevision;
    const pRev = pavingRevision.startsWith("__") ? revision : pavingRevision;
    const result = await loadProceduralScene(
      scene,
      anisotropy,
      {
        revision,
        terrainRevision: tRev,
        pavingRevision: pRev,
        devGradeUrl: hasDevCache ? `/@campus/dev-grade?rev=${encodeURIComponent(tRev)}` : undefined,
        devPavingUrl: hasDevCache ? `/@campus/dev-paving?rev=${encodeURIComponent(pRev)}` : undefined,
      },
      setProgress,
    );
    fastBtn?.remove();
    return result;
  }

  const { world, terrain, bounds, obstacles, buildingDatums, stream } = await loadScene();
  const afterScene = performance.now();
  setProgress(82, "Preparing your map…", 180);
  if (!skipOverlay) await yieldFrame();

  const boundaryBarrier = createBoundaryBarrier(bounds, terrain);
  scene.add(boundaryBarrier.group);
  if (showZones) scene.add(createZoneBorders(terrain));
  // The build drops this import, because only the test server runs in this mode.
  const zoneStatus = import.meta.env.MODE === "test" && showZones
    ? (await import("./zoneStatus")).zoneStatus : undefined;
  const followSun = createSun(scene);
  if (!skipOverlay) await yieldFrame();

  const collider = new FootprintCollider(world.buildings, terrain, world.entrances, 50, buildingDatums);
  collider.addObstacles(obstacles);
  stream?.attachCollider(collider);
  if (!skipOverlay) await yieldFrame();
  const player = new Player(camera, collider, terrain, scene, bounds);
  if (!skipOverlay) await yieldFrame();

  const mode = document.getElementById("mode")!;
  const notice = document.getElementById("notice")!;
  let noticeTime = 0;
  function notify(text: string): void {
    notice.textContent = text;
    notice.hidden = false;
    noticeTime = 2.5;
  }

  let testTools: { sync(): void } | undefined;
  const walkTrail = showZones ? new WalkTrail() : undefined;
  const map = new CampusMap(
    world, collider, minimapEl,
    {
      back: bigmapBack,
      canvas: bigmapBack.querySelector("canvas")!,
      open: document.querySelector("#open-map")!,
      name: bigmapBack.querySelector(".bigmap-name")!,
      go: bigmapBack.querySelector("[data-go]")!,
      close: bigmapBack.querySelector("[data-close]")!,
      trailBar: bigmapBack.querySelector<HTMLElement>(".bigmap-trail") ?? undefined,
      trailSelect: bigmapBack.querySelector<HTMLSelectElement>("[data-trail-select]") ?? undefined,
      trailClearZone: bigmapBack.querySelector<HTMLButtonElement>("[data-trail-clear-zone]") ?? undefined,
      trailClearAll: bigmapBack.querySelector<HTMLButtonElement>("[data-trail-clear-all]") ?? undefined,
    },
    {
      prepareTeleport: stream && (async (e, n) => {
        await stream.prepare(e, n);
        const point = player.landingPoint(e, n);
        if (!point) throw new Error("No open ground near destination");
        await stream.prepare(point[0], -point[2]);
      }),
      onTeleport(e, n, yaw) {
        player.teleport(e, n, yaw);
        walkTrail?.breakStroke(player.position.x, -player.position.z);
        if (yaw !== undefined) player.pitch = -0.14;
        if (import.meta.env.MODE === "test") {
          testTools?.sync();
          updateHud();
        }
      },
      onOpen: () => controls.reset(),
      onTrailChange: (msg) => { notify(msg); updateHud(); },
    },
    bounds,
    zoneStatus,
    walkTrail,
  );
  const paused = (): boolean => document.body.classList.contains("loading") || map.open;
  const handleToggleGhost = import.meta.env.MODE === "test"
    ? () => {
        player.toggleGhost();
        walkTrail?.breakStroke(player.position.x, -player.position.z);
        testTools?.sync();
        updateHud();
        notify(player.ghost ? "Ghost mode ON (G exit · Space/C up/down)" : "Ghost mode OFF");
      }
    : undefined;
  const controls = new ExplorerControls(
    canvas,
    player,
    paused,
    () => {
      if (import.meta.env.MODE === "test" && player.ghost) {
        notify("Exit Ghost mode to ride a bike");
        return;
      }
      if (!player.toggleBike()) notify("Find some open ground to switch");
      updateHud();
    },
    () => {
      player.firstPerson = !player.firstPerson;
      notify(player.firstPerson ? "First person" : "Third person");
      updateHud();
    },
    handleToggleGhost,
  );

  // Start on the Arts Quad path with the sign in view. Preserve the original
  // named spawns, survey coordinates and explicit first-person deep links.
  const spawn = arrival(world);
  player.teleport(spawn.e, spawn.n, spawn.yaw);
  // The collider may have moved an indoor or out-of-bounds spawn onto open ground.
  if (Math.hypot(player.position.x - spawn.e, -player.position.z - spawn.n) > 1) {
    await stream?.prepare(player.position.x, -player.position.z, player.yaw);
  }
  walkTrail?.breakStroke(player.position.x, -player.position.z);

  if (params.has("yaw") && Number.isFinite(Number(params.get("yaw")))) {
    player.yaw = player.facing = Number(params.get("yaw"));
  }
  if (params.has("pitch") && Number.isFinite(Number(params.get("pitch")))) player.pitch = Number(params.get("pitch"));
  player.firstPerson = params.get("fp") === "1";
  coordsEl.hidden = params.get("coords") !== "1";

  const jump = document.querySelector<HTMLButtonElement>("#jump")!;
  const trailControls = document.getElementById("trail-controls");
  const trailZoneBtn = trailControls?.querySelector<HTMLButtonElement>("[data-trail-zone]");
  const trailAllBtn = trailControls?.querySelector<HTMLButtonElement>("[data-trail-all]");
  if (walkTrail && trailControls && trailZoneBtn && trailAllBtn) {
    trailControls.hidden = false;
    trailZoneBtn.onclick = () => {
      const z = zoneAt(player.position.x, -player.position.z);
      if (!z || !walkTrail.clearZone(z)) return;
      map.markDirty();
      notify(`Cleared walked path in Zone ${z}`);
      updateHud();
      trailZoneBtn.blur();
    };
    trailAllBtn.onclick = () => {
      if (!walkTrail.clearAll()) return;
      map.markDirty();
      notify("Cleared all walked paths");
      updateHud();
      trailAllBtn.blur();
    };
  }
  if (import.meta.env.MODE === "test" && handleToggleGhost) {
    const { mountTestTools } = await import("./testTools");
    testTools = mountTestTools({
      player,
      paused,
      onToggleGhost: handleToggleGhost,
      notify,
    });
  }
  function updateHud(): void {
    const { x: e, z } = player.position, n = -z;
    placeEl.textContent = boundaryHintTimer > 0 ? "Campus boundary" :
      collider.nearestNamed(e, n, 45)?.name ?? "Waterloo Campus";
    const activity = (import.meta.env.MODE === "test" && player.ghost)
      ? "Ghost"
      : player.riding ? "Cycling" : player.speed > 2.9 ? "Running" : player.speed > 0.1 ? "Walking" : "On foot";
    mode.textContent = "Waterloo  ·  " + activity;
    const zone = showZones ? zoneAt(e, n) : undefined;
    zoneEl.hidden = !zone;
    if (zone) {
      const state = zoneStatus?.get(zone);
      zoneEl.textContent = "Zone " + zone;
      zoneEl.style.borderColor = state ? STATUS_COLOR[state] : "";
    }
    if (walkTrail && trailZoneBtn && trailAllBtn) {
      trailZoneBtn.textContent = zone ? `Reset ${zone}` : "Reset area";
      trailZoneBtn.title = zone ? `Reset walked path in Zone ${zone}` : "Reset walked path in current area";
      trailZoneBtn.disabled = !zone || !walkTrail.hasZone(zone);
      trailAllBtn.disabled = !walkTrail.hasAny();
    }
    if (!coordsEl.hidden) {
      coordsEl.textContent = `${e.toFixed(0)} m E, ${n.toFixed(0)} m N` +
        (terrain.isFlat ? "" : `, ${terrain.elevationASL(e, n).toFixed(0)} m ASL`);
    }
    jump.disabled = player.riding || (import.meta.env.MODE === "test" && player.ghost);
  }

  let boundaryHintTimer = 0, hudTimer = 0;
  // Return Space to jumping after closing the map, even if opened by keyboard.
  bigmapBack.addEventListener("close", () => { if (!paused()) canvas.focus({ preventScroll: true }); });

  setProgress(92, "Entering campus…", 180);
  function draw(dt: number, updateMap = true): void {
    player.update(dt, controls.read());
    const east = player.position.x, north = -player.position.z;
    if (dt > 0) {
      stream?.update(east, north, player.yaw);
      if (!(import.meta.env.MODE === "test" && player.ghost) && walkTrail?.record(east, north)) hudTimer = 0;
    }
    followSun(player.position);
    boundaryBarrier.update(east, north);
    if (player.hitBoundary) boundaryHintTimer = 1.2;
    else boundaryHintTimer -= dt;
    if ((noticeTime -= dt) <= 0) notice.hidden = true;
    if ((hudTimer -= dt) <= 0) { updateHud(); hudTimer = 0.16; }
    if (updateMap) map.update(east, north, player.yaw);
    renderer.render(scene, camera);
  }

  // Position camera & sun, then compile shaders asynchronously on GPU threads (KHR_parallel_shader_compile)
  // so frame 0 never stalls the loading screen animations.
  player.update(0, controls.read());
  followSun(player.position);
  boundaryBarrier.update(player.position.x, -player.position.z);
  if (!skipOverlay) await yieldFrame();
  if (typeof renderer.compileAsync === "function") {
    await renderer.compileAsync(scene, camera);
    if (!skipOverlay) await yieldFrame();
  }

  const beforeDraw = performance.now();
  draw(0, skipOverlay);
  const loadTimeMs = performance.now() - loadStart;
  setProgress(100, "Campus ready");
  const loadBreakdown = {
    totalMs: Math.round(loadTimeMs),
    sceneLoadMs: Math.round(afterScene - loadStart),
    initCpuMs: Math.round(beforeDraw - afterScene),
    firstDrawMs: Math.round(performance.now() - beforeDraw),
    fromNavStartMs: Math.round(performance.now()),
  };
  if (import.meta.env.DEV) Object.assign(window, {
    __game: { camera, player, scene, map, terrain, bounds, stream, walkTrail, loadTimeMs, loadBreakdown },
  });

  // Camera inspection links need to go straight to their requested view.
  if (!skipOverlay) {
    // Let the rider glide smoothly to 100% before crossfading to the start prompt.
    await finishLoading();
    // Silently stream the surrounding 220 m neighborhood (paced 1 tile/frame) while on the start prompt.
    setTimeout(() => {
      stream?.prefetchAround(player.position.x, -player.position.z, player.yaw);
    }, 240);
    await showStartPrompt();
    canvas.focus({ preventScroll: true });
  } else {
    stream?.prefetchAround(player.position.x, -player.position.z, player.yaw);
  }

  document.body.classList.remove("loading");
  map.update(player.position.x, -player.position.z, player.yaw);
  // Defer the heavy 3092x2643 full-campus minimap rasterization until after the overlay fade finishes.
  setTimeout(() => map.scheduleBackgroundBake(), skipOverlay ? 180 : 750);

  const startLoop = () => {
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.1);
      if (map.open) map.update(player.position.x, -player.position.z, player.yaw);
      else draw(dt);
    });
  };
  if (skipOverlay) startLoop();
  else requestAnimationFrame(startLoop);
}
