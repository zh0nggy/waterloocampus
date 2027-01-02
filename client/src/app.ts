import * as THREE from "three";
import type { WorldData } from "@wc/shared";
import { createBoundaryBarrier } from "./bounds";
import { createSkyRig, daylight, yieldFrame } from "./lighting";
import { loadCampus } from "./campusStream";
import { FootprintCollider } from "./collision";
import { Character } from "./character";
import { Player } from "./player";
import { CampusMap } from "./map";
import { ExplorerControls } from "./controls";
import { setupSettings } from "./settings";
import { destinations } from "./walkways";
import { WalkTrail } from "./walkTrail";
import { weatherScenery } from "./weatherScenery";
import { areaName, createZoneBorders, STATUS_COLOR, zoneAt } from "./zones";
import {
  createCampusEnvironmentStore,
  parseCampusIsoToMs,
  type CampusEnvironmentSnapshot,
  type CampusEnvironmentStore,
} from "./environmentStore";
import { isWeatherCondition } from "./weatherData";
import type { LoadingHooks } from "./main";

function bindAreaTitle() {
  const title = document.getElementById("area-title")!;
  const parent = title.querySelector(".area-parent")!;
  const name = title.querySelector(".area-name")!;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let current: string | undefined, pending: string | undefined;
  let since = 0;
  let fade: Animation | undefined;

  function update(zone: string | undefined, next: string | undefined) {
    // Ignore brief crossings, and never replay for a change of survey zone alone.
    if (next !== pending) {
      pending = next;
      since = performance.now();
    }
    if (!zone || !next || next === current || performance.now() - since < 350) return;
    current = next;
    parent.textContent = /^A1[3-6]$/.test(zone) ? "Main Campus" : "";
    name.textContent = next;
    fade?.cancel();
    fade = title.animate(reducedMotion.matches ? [{ opacity: 1 }, { opacity: 1 }] : [
      { opacity: 0, easing: "ease-out" },
      { opacity: 1, offset: 0.15 },
      { opacity: 1, offset: 0.775, easing: "ease-in-out" },
      { opacity: 0 },
    ], 4000);
  }
  return { update, dismiss: () => fade?.cancel() };
}

function bindRidePrompt(player: Player, camera: THREE.PerspectiveCamera) {
  const prompt = document.getElementById("bike-prompt")!;
  const label = document.getElementById("mount-label")!;
  const point = new THREE.Vector3();
  const head = new THREE.Vector3();

  return () => {
    if (!player.bikeNearby) {
      if (!prompt.hidden) prompt.hidden = true;
      return;
    }
    const { vehicle, scooter, root } = player.character;
    const action = scooter.visible ? "Mount scooter" : "Mount bike";
    if (label.textContent !== action) label.textContent = action;

    // Both models share a point just above the grips. Use the rendered slope and snow lift.
    point.set(0, 1.26, -0.32).applyMatrix4(vehicle.matrixWorld).project(camera);
    const x = Math.round((1 + point.x) * innerWidth / 2);
    let y = (1 - point.y) * innerHeight / 2 - 14;

    // Lift the key clear of the explorer when the camera lines up with the handlebars.
    if (root.visible) {
      head.set(0, 1.85, 0).applyMatrix4(root.matrixWorld).project(camera);
      const gap = Math.abs(x - innerWidth / 2);
      const headY = (1 - head.y) * innerHeight / 2;
      y = THREE.MathUtils.lerp(Math.min(y, headY), y, THREE.MathUtils.smoothstep(gap, 36, 72));
    }
    y = Math.round(y);

    // If the bars are outside the view, keep the key in the bottom HUD without a pointer.
    const anchored = Math.abs(point.z) < 1 && x >= 26 && x <= innerWidth - 26 &&
      y >= 72 && y <= innerHeight - 14;
    prompt.classList.toggle("anchored", anchored);
    prompt.style.transform = anchored ? `translate3d(${x}px, ${y}px, 0)` : "";
    if (prompt.hidden) prompt.hidden = false;
  };
}

function bindLocation(collider: FootprintCollider) {
  const areaEl = document.querySelector(".location-area")!;
  const buildingEl = document.querySelector(".location-building")!;
  let lastE: number | undefined, lastN: number | undefined;

  return (area: string | undefined, e: number, n: number) => {
    if (e === lastE && n === lastN) return;
    lastE = e;
    lastN = n;
    // The location HUD covers a wider neighbourhood than a precise map click.
    const at = collider.buildingAt(e, n);
    const near = at ? undefined : collider.nearestNamed(e, n, 30);
    const building = at?.name || (near?.name ? `Near ${near.name}` : "");
    const label = area ?? "Waterloo";
    if (areaEl.textContent !== label) areaEl.textContent = label;
    if (buildingEl.textContent !== building) buildingEl.textContent = building;
  };
}

function bindCampusInfo(environment: CampusEnvironmentStore): void {
  const clock = document.querySelector<HTMLTimeElement>("#campus-clock")!;
  const digits = document.getElementById("clock-digits")!;
  const period = document.getElementById("clock-period")!;
  const conditions = document.getElementById("campus-weather")!;

  function render({ time, weather }: CampusEnvironmentSnapshot): void {
    const [value, meridiem] = time.localTime12.split(" ");
    clock.dateTime = time.isoUtc;
    clock.setAttribute("aria-label", `Waterloo time ${time.localTime12}`);
    digits.textContent = value;
    period.textContent = meridiem;

    const parts: string[] = [];
    if (weather.temperatureC !== null) parts.push(`${Math.round(weather.temperatureC)}°C`);
    if (weather.condition !== "unknown") parts.push(weather.conditionLabel);
    if (!parts.length) {
      conditions.textContent = weather.status === "idle" || weather.status === "loading"
        ? "Checking weather…" : "Weather unavailable";
    } else {
      conditions.textContent = (weather.status === "stale" ? "Last known · " : "") + parts.join(" · ");
    }
  }

  render(environment.getSnapshot());
  environment.subscribe(render);
}

function applyEnvironmentUrlOverrides(
  environment: CampusEnvironmentStore,
  params: URLSearchParams,
): void {
  const timeParam = params.get("time")?.trim();
  if (timeParam) {
    let parsedMs: number | null = null;
    const hmMatch = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(timeParam);
    if (hmMatch) {
      const hour = Number.parseInt(hmMatch[1], 10);
      const minute = Number.parseInt(hmMatch[2], 10);
      const second = hmMatch[3] ? Number.parseInt(hmMatch[3], 10) : 0;
      if (hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 && second >= 0 && second <= 59) {
        const localDate = environment.getSnapshot().time.localDate;
        const hh = String(hour).padStart(2, "0");
        const mm = String(minute).padStart(2, "0");
        const ss = String(second).padStart(2, "0");
        parsedMs = parseCampusIsoToMs(`${localDate}T${hh}:${mm}:${ss}`);
      }
    } else {
      const normalizedIso = timeParam.replace(
        /([T ]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?) (\d{2}:?\d{2})$/,
        "$1+$2",
      );
      parsedMs = parseCampusIsoToMs(normalizedIso);
    }
    if (parsedMs !== null && Number.isFinite(parsedMs)) {
      environment.setTimeOverride(new Date(parsedMs));
    }
  }

  const weatherParam = params.get("weather")?.trim().toLowerCase();
  if (weatherParam && isWeatherCondition(weatherParam)) {
    const degrees = Number(params.get("temp")?.trim() || NaN), wind = Number(params.get("wind")?.trim() || NaN);
    environment.setWeatherOverride({
      condition: weatherParam,
      cloudCoverPct: null,
      precipitationMm: null,
      rainMm: null,
      snowfallCm: null,
      ...(Number.isFinite(degrees) ? { temperatureC: degrees } : {}),
      ...(Number.isFinite(wind) ? { windSpeedKmh: wind } : {}),
    });
    return;
  }

  const cloudsParam = params.get("clouds")?.trim();
  if (cloudsParam) {
    const rawClouds = Number(cloudsParam);
    if (Number.isFinite(rawClouds)) {
      const cloudCoverPct = Math.max(0, Math.min(100, rawClouds));
      const condition =
        cloudCoverPct <= 15 ? "clear" : cloudCoverPct < 80 ? "partly-cloudy" : "overcast";
      environment.setWeatherOverride({
        cloudCoverPct,
        condition,
        precipitationMm: 0,
        rainMm: 0,
        snowfallCm: 0,
      });
    }
  }
}

export async function boot({ revisions, setProgress, finishLoading, showStartPrompt }: LoadingHooks): Promise<void> {
  const loadStart = performance.now();
  Character.preload();
  const params = new URLSearchParams(location.search);
  const environment = createCampusEnvironmentStore();
  applyEnvironmentUrlOverrides(environment, params);
  (window as Window & { __campusEnvironment?: CampusEnvironmentStore }).__campusEnvironment = environment;
  const canvas = document.getElementById("scene") as HTMLCanvasElement;
  const guide = document.querySelector<HTMLDialogElement>("#controls-guide")!;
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

  // Streamed tiles take care of this as they arrive.
  if (!stream) weatherScenery(scene);
  const boundaryBarrier = createBoundaryBarrier(bounds, terrain);
  scene.add(boundaryBarrier.group);
  if (showZones) scene.add(createZoneBorders(terrain));
  // The build drops this import, because only the test server runs in this mode.
  const zoneStatus = import.meta.env.MODE === "test" && showZones
    ? (await import("./zoneStatus")).zoneStatus : undefined;
  const skyRig = createSkyRig(scene, renderer);
  skyRig.applyEnvironment(environment.getSnapshot());
  environment.subscribe((snapshot) => skyRig.applyEnvironment(snapshot));
  if (!skipOverlay) await yieldFrame();

  const collider = new FootprintCollider(world.buildings, terrain, world.entrances, 50, buildingDatums);
  collider.addObstacles(obstacles);
  stream?.attachCollider(collider);
  if (!skipOverlay) await yieldFrame();
  const player = new Player(camera, collider, terrain, scene, bounds);
  player.snow = skyRig.snow;
  if (!skipOverlay) await yieldFrame();

  bindCampusInfo(environment);
  const areaTitle = bindAreaTitle();
  const updateLocation = bindLocation(collider);
  const scooterSpeed = document.getElementById("scooter-speed")!;
  const speedValue = scooterSpeed.querySelector("span")!;
  const notice = document.getElementById("notice")!;
  const updateRidePrompt = bindRidePrompt(player, camera);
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
      tip: bigmapBack.querySelector(".bigmap-tip")!,
      name: bigmapBack.querySelector(".bigmap-name")!,
      hint: bigmapBack.querySelector(".bigmap-hint")!,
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
        testTools?.sync();
        updateHud();
      },
      onOpen: () => { controls.reset(); areaTitle.dismiss(); },
      onTrailChange: (msg) => { notify(msg); updateHud(); },
    },
    bounds,
    zoneStatus,
    walkTrail,
  );
  const paused = (): boolean => document.body.classList.contains("loading") || map.open || guide.open;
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
    action => {
      if (player.switchingBike) return;
      notice.hidden = true;
      const scooter = action === "scooter" || (action === "interact" && player.character.scooter.visible);
      const vehicle = scooter ? player.character.scooter : player.character.bike;
      const name = scooter ? "scooter" : "bike";
      if (player.ghost) {
        notify("Exit Ghost mode to ride");
      } else if (!player.grounded) {
        notify("Land first to use the " + name);
      } else if (vehicle.failed) {
        notify("Could not load the " + name);
      } else if (action !== "interact") {
        if (player.riding) notify("Press E to dismount");
        else if (!(scooter ? player.spawnScooter() : player.spawnBike())) notify("Find open ground for the " + name);
      } else if (!player.riding && !player.bikeNearby) {
        notify(vehicle.visible ? "Move closer to the " + name : "B for bike · Q for scooter");
      } else if (!player.toggleBike()) {
        notify("Find more space beside the " + name);
      }
      updateHud();
    },
    () => {
      player.firstPerson = !player.firstPerson;
      notify(player.firstPerson ? "First person" : "Third person");
      updateHud();
    },
    handleToggleGhost,
  );

  guide.addEventListener("click", event => {
    if (event.target !== guide) return;
    const rect = guide.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) guide.close();
  });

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
    document.getElementById("test-bindings")!.hidden = false;
    const { mountTestTools } = await import("./testTools");
    testTools = mountTestTools({
      player,
      environment,
      skyRig,
      paused,
      onToggleGhost: handleToggleGhost,
      notify,
    });
  }
  function updateHud(): void {
    const { x: e, z } = player.position, n = -z;
    const zone = zoneAt(e, n);
    const area = zone && areaName(zone, e, n);
    updateLocation(area, e, n);
    scooterSpeed.hidden = !player.riding || player.switchingBike || !player.character.scooter.visible;
    if (!scooterSpeed.hidden) {
      const kmh = String(Math.round(player.speed * 3.6));
      if (speedValue.textContent !== kmh) speedValue.textContent = kmh;
    }
    if (!paused()) areaTitle.update(zone, area);
    zoneEl.hidden = !showZones || !zone;
    if (showZones && zone) {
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
    jump.disabled = player.riding || player.switchingBike || (import.meta.env.MODE === "test" && player.ghost);
  }

  let boundaryHintTimer = 0, hudTimer = 0;
  // Return Space to jumping after either dialog closes.
  for (const dialog of [bigmapBack, guide]) {
    dialog.addEventListener("close", () => { if (!paused()) canvas.focus({ preventScroll: true }); });
  }

  setProgress(92, "Entering campus…", 180);
  function draw(dt: number, updateMap = true): void {
    const wasRiding = player.riding;
    player.update(dt, controls.read());
    if (jump.classList.contains("air-ready") !== player.canDoubleJump) {
      jump.classList.toggle("air-ready", player.canDoubleJump);
      jump.setAttribute("aria-label", player.canDoubleJump ? "Front flip" : "Jump");
    }
    if (!wasRiding && player.riding) notify(player.character.scooter.visible ? "W to ride · E to step off" : "W to pedal · E to dismount");
    const east = player.position.x, north = -player.position.z;
    if (dt > 0) {
      stream?.update(east, north, player.yaw);
      if (!(import.meta.env.MODE === "test" && player.ghost) && walkTrail?.record(east, north)) hudTimer = 0;
    }
    skyRig.follow(player.position);
    boundaryBarrier.update(east, north);
    boundaryHintTimer -= dt;
    if (player.hitBoundary && boundaryHintTimer <= 0) {
      notify("Campus boundary");
      boundaryHintTimer = 2.5;
    }
    if ((noticeTime -= dt) <= 0) notice.hidden = true;
    if ((hudTimer -= dt) <= 0) { updateHud(); hudTimer = 0.16; }
    if (updateMap) map.update(east, north, player.yaw);
    if (dt > 0) skyRig.snow.follow(player);
    skyRig.update(dt, camera);
    renderer.render(scene, camera);
    updateRidePrompt();
  }

  // Position camera & sun, then compile shaders asynchronously on GPU threads (KHR_parallel_shader_compile)
  // so frame 0 never stalls the loading screen animations.
  await player.ready;
  await setupSettings(guide, player, paused, () => {
    controls.reset();
    areaTitle.dismiss();
  }, () => renderer.render(scene, camera));
  player.update(0, controls.read());
  skyRig.follow(player.position);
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
    __game: { camera, player, scene, map, terrain, bounds, stream, walkTrail, environment, skyRig, renderer, loadTimeMs, loadBreakdown },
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
      else if (!guide.open) draw(dt);
    });
  };
  if (skipOverlay) startLoop();
  else requestAnimationFrame(startLoop);
}
