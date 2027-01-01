import type { Player } from "./player";
import {
  parseCampusIsoToMs,
  type CampusEnvironmentSnapshot,
  type CampusEnvironmentStore,
} from "./environmentStore";
import type { SkyRig } from "./lighting";
import type { WeatherCondition } from "./weatherData";

const SPEED_STOPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 7, 10] as const;
const TIME_MIN_MINUTES = 0;
const TIME_MAX_MINUTES = 1435;
const TIME_STEP_MINUTES = 5;
const TEMP_MIN_C = -20;
const TEMP_MAX_C = 35;

const PRECIP_CONDITIONS = new Set<WeatherCondition>([
  "rain",
  "drizzle",
  "freezing-rain",
  "snow",
  "thunderstorm",
]);

const RAIN_LIKE_CONDITIONS = new Set<WeatherCondition>([
  "rain",
  "drizzle",
  "freezing-rain",
]);

type WeatherButtonMode = "live" | "clear" | "rain" | "snow";

const WEATHER_MODES: readonly { mode: WeatherButtonMode; label: string; title: string }[] = [
  { mode: "live", label: "Live", title: "Use live Waterloo weather" },
  { mode: "clear", label: "Clear", title: "Switch to clear sky" },
  { mode: "rain", label: "Rain", title: "Switch to rain" },
  { mode: "snow", label: "Snow", title: "Switch to snow" },
];

let cleanupMounted: (() => void) | null = null;

export interface TestToolsOptions {
  player: Player;
  environment: CampusEnvironmentStore;
  skyRig: SkyRig;
  paused: () => boolean;
  onToggleGhost: () => void;
  notify: (text: string) => void;
}

export interface TestToolsHandle {
  sync(): void;
}

function formatSpeed(multiplier: number): string {
  const rounded = Math.round(multiplier * 100) / 100;
  return `${Number.isInteger(rounded) ? rounded.toFixed(1) : String(rounded)}×`;
}

function formatTemp(temperatureC: number | null): string {
  return temperatureC === null ? "—°C" : `${Math.round(temperatureC)}°C`;
}

function timeToSliderMinutes(hour: number, minute: number): number {
  const raw = hour * 60 + minute;
  const snapped = Math.round(raw / TIME_STEP_MINUTES) * TIME_STEP_MINUTES;
  return Math.max(TIME_MIN_MINUTES, Math.min(TIME_MAX_MINUTES, snapped));
}

function clampTempSlider(temperatureC: number | null, condition: WeatherCondition): number {
  const base = temperatureC === null ? (condition === "snow" ? -2 : 12) : Math.round(temperatureC);
  return Math.max(TEMP_MIN_C, Math.min(TEMP_MAX_C, base));
}

function activeWeatherButtonMode(snapshot: CampusEnvironmentSnapshot): WeatherButtonMode | null {
  if (snapshot.sourceWeatherMode === "live") return "live";
  switch (snapshot.weather.condition) {
    case "clear":
      return "clear";
    case "rain":
    case "drizzle":
    case "freezing-rain":
    case "thunderstorm":
      return "rain";
    case "snow":
      return "snow";
    default:
      return null;
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;
  return (
    (typeof HTMLInputElement !== "undefined" && target instanceof HTMLInputElement) ||
    (typeof HTMLTextAreaElement !== "undefined" && target instanceof HTMLTextAreaElement) ||
    (typeof HTMLSelectElement !== "undefined" && target instanceof HTMLSelectElement) ||
    (typeof HTMLElement !== "undefined" && target instanceof HTMLElement && target.isContentEditable)
  );
}

/**
 * Test-server-only HUD controls (Ghost mode toggle, Speed slider + `[` / `]` hotkeys,
 * Time of day slider, Temperature slider, and Live / Clear / Rain / Snow weather switch).
 * Dynamically imported only when `import.meta.env.MODE === "test"` so dev/prod builds drop it completely.
 */
export function mountTestTools({
  player,
  environment,
  skyRig,
  paused,
  onToggleGhost,
  notify,
}: TestToolsOptions): TestToolsHandle {
  cleanupMounted?.();
  cleanupMounted = null;

  const container = document.getElementById("hud-right-stack") ?? document.getElementById("hud");
  if (!container) {
    return { sync() {} };
  }

  const existing = document.getElementById("test-tools");
  existing?.remove();

  const panel = document.createElement("div");
  panel.id = "test-tools";
  panel.className = "panel";
  panel.setAttribute("aria-label", "Test tools");

  // Ghost mode toggle
  const ghostBtn = document.createElement("button");
  ghostBtn.type = "button";
  ghostBtn.className = "test-ghost-btn";
  ghostBtn.title = "Toggle Ghost mode (G)";
  ghostBtn.setAttribute("aria-keyshortcuts", "G");

  // Speed slider
  const speedBlock = document.createElement("div");
  speedBlock.className = "test-control";

  const speedRow = document.createElement("div");
  speedRow.className = "test-control-row test-speed-row";

  const speedLabel = document.createElement("label");
  speedLabel.className = "test-control-label test-speed-label";
  speedLabel.htmlFor = "test-speed-slider";
  speedLabel.textContent = "Speed";

  const speedReadout = document.createElement("button");
  speedReadout.type = "button";
  speedReadout.className = "test-control-value test-speed-value";
  speedReadout.title = "Click to reset speed to 1.0×";

  speedRow.append(speedLabel, speedReadout);

  const speedSlider = document.createElement("input");
  speedSlider.id = "test-speed-slider";
  speedSlider.className = "test-control-slider test-speed-slider";
  speedSlider.type = "range";
  speedSlider.min = "0.25";
  speedSlider.max = "10";
  speedSlider.step = "0.25";
  speedSlider.value = String(player.speedMultiplier);
  speedSlider.setAttribute("aria-label", "Movement speed multiplier");

  speedBlock.append(speedRow, speedSlider);

  // Divider between movement tools and environment controls
  const divider = document.createElement("div");
  divider.className = "test-divider";
  divider.setAttribute("role", "separator");

  // Time slider
  const timeBlock = document.createElement("div");
  timeBlock.className = "test-control";

  const timeRow = document.createElement("div");
  timeRow.className = "test-control-row test-time-row";

  const timeLabel = document.createElement("label");
  timeLabel.className = "test-control-label";
  timeLabel.htmlFor = "test-time-slider";
  const timeLabelText = document.createElement("span");
  timeLabelText.textContent = "Time";
  const timeLiveBadge = document.createElement("span");
  timeLiveBadge.className = "test-live-badge";
  timeLiveBadge.textContent = "Live";
  timeLabel.append(timeLabelText, timeLiveBadge);

  const timeReadout = document.createElement("button");
  timeReadout.id = "test-time-value";
  timeReadout.type = "button";
  timeReadout.className = "test-control-value";
  timeReadout.title = "Click to reset time to Live";

  timeRow.append(timeLabel, timeReadout);

  const timeSlider = document.createElement("input");
  timeSlider.id = "test-time-slider";
  timeSlider.className = "test-control-slider";
  timeSlider.type = "range";
  timeSlider.min = String(TIME_MIN_MINUTES);
  timeSlider.max = String(TIME_MAX_MINUTES);
  timeSlider.step = String(TIME_STEP_MINUTES);
  timeSlider.setAttribute("aria-label", "Waterloo time of day");

  timeBlock.append(timeRow, timeSlider);

  // Temperature slider
  const tempBlock = document.createElement("div");
  tempBlock.className = "test-control";

  const tempRow = document.createElement("div");
  tempRow.className = "test-control-row test-temp-row";

  const tempLabel = document.createElement("label");
  tempLabel.className = "test-control-label";
  tempLabel.htmlFor = "test-temp-slider";
  tempLabel.textContent = "Temp";

  const tempReadout = document.createElement("button");
  tempReadout.id = "test-temp-value";
  tempReadout.type = "button";
  tempReadout.className = "test-control-value";
  tempReadout.title = "Click to reset weather to Live";

  tempRow.append(tempLabel, tempReadout);

  const tempSlider = document.createElement("input");
  tempSlider.id = "test-temp-slider";
  tempSlider.className = "test-control-slider";
  tempSlider.type = "range";
  tempSlider.min = String(TEMP_MIN_C);
  tempSlider.max = String(TEMP_MAX_C);
  tempSlider.step = "1";
  tempSlider.setAttribute("aria-label", "Temperature in degrees Celsius");

  tempBlock.append(tempRow, tempSlider);

  // Weather mode segmented switch (Live | Clear | Rain | Snow)
  const weatherGroup = document.createElement("div");
  weatherGroup.className = "test-weather-switch";
  weatherGroup.setAttribute("role", "group");
  weatherGroup.setAttribute("aria-label", "Weather mode");

  const weatherButtons = new Map<WeatherButtonMode, HTMLButtonElement>();
  for (const { mode, label, title } of WEATHER_MODES) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "test-weather-btn";
    btn.textContent = label;
    btn.title = title;
    btn.setAttribute("data-weather", mode);
    btn.setAttribute("aria-pressed", "false");
    weatherButtons.set(mode, btn);
    weatherGroup.append(btn);
  }

  const hint = document.createElement("div");
  hint.className = "test-tools-hint";
  hint.textContent = "G ghost · Space/C fly · [ ] speed";

  panel.append(ghostBtn, speedBlock, divider, timeBlock, tempBlock, weatherGroup, hint);
  container.append(panel);

  let activeInputSlider: HTMLInputElement | null = null;
  const draggingSliders = new Set<HTMLInputElement>();
  let tempNeedsSettle = false;

  const sync = (): void => {
    const ghostOn = player.ghost;
    ghostBtn.textContent = ghostOn ? "Ghost: ON" : "Ghost: OFF";
    ghostBtn.setAttribute("aria-pressed", String(ghostOn));
    ghostBtn.classList.toggle("active", ghostOn);

    const speed = player.speedMultiplier;
    if (activeInputSlider !== speedSlider && !draggingSliders.has(speedSlider)) {
      speedSlider.value = String(speed);
    }
    speedReadout.textContent = formatSpeed(speed);
    speedReadout.classList.toggle("override", Math.abs(speed - 1) > 1e-6);

    const snapshot = environment.getSnapshot();

    const timeOverride = snapshot.sourceTimeMode === "override";
    if (activeInputSlider !== timeSlider && !draggingSliders.has(timeSlider)) {
      timeSlider.value = String(timeToSliderMinutes(snapshot.time.hour, snapshot.time.minute));
    }
    timeReadout.textContent = snapshot.time.localTime12;
    timeReadout.classList.toggle("override", timeOverride);
    timeReadout.setAttribute("data-mode", snapshot.sourceTimeMode);
    timeReadout.title = timeOverride
      ? "Overridden time — click to reset to Live"
      : "Live Waterloo time — click to reset to Live";
    timeLiveBadge.hidden = timeOverride;

    const weatherOverride = snapshot.sourceWeatherMode === "override";
    if (activeInputSlider !== tempSlider && !draggingSliders.has(tempSlider)) {
      tempSlider.value = String(clampTempSlider(snapshot.weather.temperatureC, snapshot.weather.condition));
    }
    tempReadout.textContent = formatTemp(snapshot.weather.temperatureC);
    tempReadout.classList.toggle("override", weatherOverride);
    tempReadout.setAttribute("data-mode", snapshot.sourceWeatherMode);
    tempReadout.title = weatherOverride
      ? "Overridden weather — click to reset to Live"
      : "Live temperature — click to reset weather to Live";

    const activeMode = activeWeatherButtonMode(snapshot);
    for (const [mode, btn] of weatherButtons) {
      const isActive = mode === activeMode;
      btn.setAttribute("aria-pressed", String(isActive));
      btn.classList.toggle("active", isActive);
    }
  };

  const applySpeed = (next: number, showNotice = false): void => {
    const applied = player.setSpeedMultiplier(next);
    sync();
    if (showNotice) notify(`Speed: ${formatSpeed(applied)}`);
  };

  const bindSliderRelease = (slider: HTMLInputElement, onChange?: () => void): void => {
    slider.addEventListener("pointerdown", () => {
      draggingSliders.add(slider);
    });
    const release = (): void => {
      draggingSliders.delete(slider);
      slider.blur();
    };
    slider.addEventListener("pointerup", release);
    slider.addEventListener("pointercancel", release);
    slider.addEventListener("blur", () => {
      draggingSliders.delete(slider);
    });
    slider.addEventListener("change", () => {
      draggingSliders.delete(slider);
      onChange?.();
      slider.blur();
    });
    slider.addEventListener("keydown", e => {
      if (e.code === "Escape" || e.code === "Enter") {
        draggingSliders.delete(slider);
        slider.blur();
      }
    });
  };

  ghostBtn.addEventListener("click", () => {
    onToggleGhost();
    ghostBtn.blur();
  });

  speedReadout.addEventListener("click", () => {
    applySpeed(1, true);
    speedReadout.blur();
  });

  speedSlider.addEventListener("input", () => {
    activeInputSlider = speedSlider;
    try {
      applySpeed(Number(speedSlider.value), false);
    } finally {
      activeInputSlider = null;
    }
  });
  bindSliderRelease(speedSlider);

  timeReadout.addEventListener("click", () => {
    environment.setTimeOverride(null);
    skyRig.snapLighting();
    notify("Time: Live");
    timeReadout.blur();
  });

  timeSlider.addEventListener("input", () => {
    const raw = Number(timeSlider.value);
    if (!Number.isFinite(raw)) return;
    const clamped = Math.max(TIME_MIN_MINUTES, Math.min(TIME_MAX_MINUTES, Math.round(raw)));
    const hour = Math.floor(clamped / 60);
    const minute = clamped % 60;
    const hh = String(hour).padStart(2, "0");
    const mm = String(minute).padStart(2, "0");
    const localDate = environment.getSnapshot().time.localDate;
    const ms = parseCampusIsoToMs(`${localDate}T${hh}:${mm}:00`);
    if (ms === null || !Number.isFinite(ms)) return;

    activeInputSlider = timeSlider;
    try {
      environment.setTimeOverride(new Date(ms));
      skyRig.snapLighting();
    } finally {
      activeInputSlider = null;
    }
  });
  bindSliderRelease(timeSlider);

  tempReadout.addEventListener("click", () => {
    tempNeedsSettle = false;
    environment.clearWeatherOverride();
    skyRig.settle();
    notify("Weather: Live");
    tempReadout.blur();
  });

  tempSlider.addEventListener("input", () => {
    const raw = Number(tempSlider.value);
    if (!Number.isFinite(raw)) return;
    const temp = Math.max(TEMP_MIN_C, Math.min(TEMP_MAX_C, Math.round(raw)));
    const prevWeather = environment.getSnapshot().weather;
    const prevCondition = prevWeather.condition;
    const prevTemp = prevWeather.temperatureC;

    activeInputSlider = tempSlider;
    try {
      if (PRECIP_CONDITIONS.has(prevCondition)) {
        let nextCondition: WeatherCondition = prevCondition;
        if (RAIN_LIKE_CONDITIONS.has(prevCondition) && temp <= 0) {
          nextCondition = "snow";
        } else if ((prevCondition === "snow" || prevCondition === "freezing-rain") && temp > 0) {
          nextCondition = "rain";
        }

        const switchedPhase = nextCondition !== prevCondition;
        const crossedFreezing =
          prevTemp === null || (prevTemp <= 0) !== (temp <= 0) || (prevTemp <= 3) !== (temp <= 3);
        if (switchedPhase || crossedFreezing) {
          tempNeedsSettle = true;
        }

        if (switchedPhase) {
          if (nextCondition === "snow") {
            environment.patchWeatherOverride({
              temperatureC: temp,
              condition: "snow",
              cloudCoverPct: 95,
              precipitationMm: 2,
              rainMm: 0,
              snowfallCm: 2,
            });
          } else {
            environment.patchWeatherOverride({
              temperatureC: temp,
              condition: "rain",
              cloudCoverPct: 97,
              precipitationMm: 3,
              rainMm: 3,
              snowfallCm: 0,
            });
          }
          skyRig.snapLighting();
        } else {
          environment.patchWeatherOverride({ temperatureC: temp });
        }
      } else {
        environment.patchWeatherOverride({ temperatureC: temp });
      }
    } finally {
      activeInputSlider = null;
    }
  });
  bindSliderRelease(tempSlider, () => {
    if (tempNeedsSettle) {
      tempNeedsSettle = false;
      skyRig.settle();
    }
  });

  const applyWeatherMode = (mode: WeatherButtonMode): void => {
    tempNeedsSettle = false;
    if (mode === "live") {
      environment.clearWeatherOverride();
      skyRig.settle();
      notify("Weather: Live");
    } else if (mode === "clear") {
      environment.patchWeatherOverride({
        condition: "clear",
        cloudCoverPct: 4,
        precipitationMm: 0,
        rainMm: 0,
        snowfallCm: 0,
      });
      skyRig.settle();
      notify("Weather: Clear");
    } else if (mode === "rain") {
      const curTemp = environment.getSnapshot().weather.temperatureC;
      const temperatureC = curTemp === null || curTemp <= 0 ? 8 : curTemp;
      environment.patchWeatherOverride({
        condition: "rain",
        cloudCoverPct: 97,
        precipitationMm: 3,
        rainMm: 3,
        snowfallCm: 0,
        temperatureC,
      });
      skyRig.settle();
      notify(`Weather: Rain (${Math.round(temperatureC)}°C)`);
    } else if (mode === "snow") {
      const curTemp = environment.getSnapshot().weather.temperatureC;
      const temperatureC = curTemp === null || curTemp > 0 ? -3 : curTemp;
      environment.patchWeatherOverride({
        condition: "snow",
        cloudCoverPct: 95,
        precipitationMm: 2,
        rainMm: 0,
        snowfallCm: 2,
        temperatureC,
      });
      skyRig.settle();
      notify(`Weather: Snow (${Math.round(temperatureC)}°C)`);
    }
  };

  for (const [mode, btn] of weatherButtons) {
    btn.addEventListener("click", () => {
      applyWeatherMode(mode);
      btn.blur();
    });
  }

  const onWindowPointerEnd = (): void => {
    if (draggingSliders.size === 0) return;
    for (const s of [...draggingSliders]) {
      draggingSliders.delete(s);
      s.blur();
    }
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (paused() || e.altKey || e.ctrlKey || e.metaKey || isEditableTarget(e.target)) return;
    if (e.code === "BracketLeft") {
      e.preventDefault();
      const cur = player.speedMultiplier;
      let target: number = SPEED_STOPS[0];
      for (let i = SPEED_STOPS.length - 1; i >= 0; i--) {
        if (SPEED_STOPS[i] < cur - 1e-6) {
          target = SPEED_STOPS[i];
          break;
        }
      }
      applySpeed(target, true);
    } else if (e.code === "BracketRight") {
      e.preventDefault();
      const cur = player.speedMultiplier;
      let target: number = SPEED_STOPS[SPEED_STOPS.length - 1];
      for (let i = 0; i < SPEED_STOPS.length; i++) {
        if (SPEED_STOPS[i] > cur + 1e-6) {
          target = SPEED_STOPS[i];
          break;
        }
      }
      applySpeed(target, true);
    }
  };

  addEventListener("keydown", onKeyDown);
  addEventListener("pointerup", onWindowPointerEnd);
  addEventListener("pointercancel", onWindowPointerEnd);

  const unsubscribeEnvironment = environment.subscribe(() => {
    sync();
  });

  cleanupMounted = () => {
    unsubscribeEnvironment();
    if (typeof removeEventListener === "function") {
      removeEventListener("keydown", onKeyDown);
      removeEventListener("pointerup", onWindowPointerEnd);
      removeEventListener("pointercancel", onWindowPointerEnd);
    }
  };

  sync();
  return { sync };
}
