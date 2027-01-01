import {
  BASELINE_DAYLIGHT_LIGHTING,
  CAMPUS_COORDS,
  CAMPUS_TIMEZONE,
  computeCampusLighting,
  computeCampusTime,
  computeLunarPosition,
  computeSolarPosition,
  type CampusLightingInfo,
  type CampusTimeInfo,
  type LightingWeatherInput,
  type LunarPosition,
  type SolarPosition,
} from "./solarLighting";
import {
  createEmptyWeatherInfo,
  fetchWaterlooWeather,
  loadCachedWeather,
  mapWmoWeatherCode,
  saveCachedWeather,
  type CampusWeatherInfo,
  type WeatherCondition,
} from "./weatherData";

export const ENVIRONMENT_SNAPSHOT_KEY = "waterloo.campus.environment.v1";
export const DEFAULT_TIME_UPDATE_INTERVAL_MS = 30_000;
export const DEFAULT_WEATHER_REFRESH_INTERVAL_MS = 15 * 60 * 1_000;
export const DEFAULT_WEATHER_TTL_MS = 15 * 60 * 1_000;

export interface CampusEnvironmentSnapshot {
  updatedAtMs: number;
  sourceTimeMode: "live" | "override";
  sourceWeatherMode: "live" | "override";
  time: CampusTimeInfo;
  solar: SolarPosition;
  lunar: LunarPosition;
  weather: CampusWeatherInfo;
  lighting: CampusLightingInfo;
  baselineLighting: CampusLightingInfo;
}

export type CampusEnvironmentListener = (snapshot: CampusEnvironmentSnapshot) => void;

export interface CampusEnvironmentStoreOptions {
  timeUpdateIntervalMs?: number;
  weatherRefreshIntervalMs?: number;
  weatherTtlMs?: number;
  weatherTimeoutMs?: number;
  autoStart?: boolean;
  now?: () => Date;
}

const CONDITION_DEFAULT_LABELS: Readonly<Record<WeatherCondition, string>> = {
  clear: "Clear sky",
  "partly-cloudy": "Partly cloudy",
  overcast: "Overcast",
  fog: "Fog",
  drizzle: "Drizzle",
  rain: "Rain",
  "freezing-rain": "Freezing rain",
  snow: "Snow",
  thunderstorm: "Thunderstorm",
  unknown: "Unknown",
};

const EXPLICIT_TZ_RE = /(?:[zZ]|[+-]\d{2}:?\d{2}|[+-]\d{2})$/;
const NAIVE_ISO_RE = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;

const tzFormatterCache = new Map<string, Intl.DateTimeFormat>();

function getTzFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = tzFormatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    tzFormatterCache.set(timeZone, formatter);
  }
  return formatter;
}

interface LocalDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function getLocalParts(utcMs: number, timeZone: string): LocalDateParts {
  const parts = getTzFormatter(timeZone).formatToParts(new Date(utcMs));
  let year = 0;
  let month = 0;
  let day = 0;
  let hour = 0;
  let minute = 0;
  let second = 0;

  for (const part of parts) {
    switch (part.type) {
      case "year":
        year = Number(part.value);
        break;
      case "month":
        month = Number(part.value);
        break;
      case "day":
        day = Number(part.value);
        break;
      case "hour":
        hour = Number(part.value);
        break;
      case "minute":
        minute = Number(part.value);
        break;
      case "second":
        second = Number(part.value);
        break;
    }
  }

  // Guard against older ICU engines emitting hour 24 at midnight.
  if (hour === 24) hour = 0;
  return { year, month, day, hour, minute, second };
}

function getTimeZoneOffsetMs(utcMs: number, timeZone: string): number {
  const { year, month, day, hour, minute, second } = getLocalParts(utcMs, timeZone);
  const shownAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  const utcWholeSec = Math.floor(utcMs / 1000) * 1000;
  return shownAsUtc - utcWholeSec;
}

function getLocalDateKey(utcMs: number, timeZone: string): string {
  const { year, month, day } = getLocalParts(utcMs, timeZone);
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Parse an ISO datetime string into UTC epoch milliseconds.
 * Strings with an explicit offset (e.g. "Z" or "-05:00") are parsed directly;
 * naive local strings from Open-Meteo (e.g. "2026-12-31T07:53") are interpreted
 * in `timeZone` ("America/Toronto") regardless of the visitor's browser timezone.
 */
export function parseCampusIsoToMs(
  iso: string | null | undefined,
  timeZone: string = CAMPUS_TIMEZONE,
): number | null {
  if (typeof iso !== "string") return null;
  const trimmed = iso.trim();
  if (!trimmed) return null;

  if (EXPLICIT_TZ_RE.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }

  const match = NAIVE_ISO_RE.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;
  const millisecond = match[7] ? Number(match[7].padEnd(3, "0")) : 0;

  if (
    month < 1 || month > 12 ||
    day < 1 || day > 31 ||
    hour < 0 || hour > 23 ||
    minute < 0 || minute > 59 ||
    second < 0 || second > 59
  ) {
    return null;
  }

  const calendarCheck = new Date(Date.UTC(year, month - 1, day));
  if (
    calendarCheck.getUTCFullYear() !== year ||
    calendarCheck.getUTCMonth() !== month - 1 ||
    calendarCheck.getUTCDate() !== day
  ) {
    return null;
  }

  try {
    const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, second, millisecond);
    const offset1 = getTimeZoneOffsetMs(wallAsUtc, timeZone);
    const guess1 = wallAsUtc - offset1;
    const offset2 = getTimeZoneOffsetMs(guess1, timeZone);
    const guess2 = wallAsUtc - offset2;
    const offset3 = getTimeZoneOffsetMs(guess2, timeZone);
    const result = offset3 === offset2 ? guess2 : wallAsUtc - offset3;
    return Number.isFinite(result) ? result : null;
  } catch {
    return null;
  }
}

function getSafeStorage(): Storage | null {
  try {
    if (typeof globalThis === "undefined" || !("localStorage" in globalThis)) return null;
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function persistEnvironmentSnapshot(snapshot: CampusEnvironmentSnapshot): void {
  const storage = getSafeStorage();
  if (!storage) return;

  try {
    storage.setItem(ENVIRONMENT_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota or security restrictions.
  }
}

export function loadStoredEnvironmentSnapshot(): CampusEnvironmentSnapshot | null {
  const storage = getSafeStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(ENVIRONMENT_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return null;
    if (typeof parsed.updatedAtMs !== "number" || !Number.isFinite(parsed.updatedAtMs)) return null;
    if (parsed.sourceTimeMode !== "live" && parsed.sourceTimeMode !== "override") return null;
    if (parsed.sourceWeatherMode !== "live" && parsed.sourceWeatherMode !== "override") return null;
    if (
      !isRecord(parsed.time) ||
      !isRecord(parsed.solar) ||
      !isRecord(parsed.lunar) ||
      typeof parsed.lunar.altitudeRad !== "number" ||
      !Number.isFinite(parsed.lunar.altitudeRad) ||
      typeof parsed.lunar.altitudeDeg !== "number" ||
      !Number.isFinite(parsed.lunar.altitudeDeg) ||
      typeof parsed.lunar.azimuthRad !== "number" ||
      !Number.isFinite(parsed.lunar.azimuthRad) ||
      typeof parsed.lunar.azimuthDeg !== "number" ||
      !Number.isFinite(parsed.lunar.azimuthDeg) ||
      typeof parsed.lunar.illumination !== "number" ||
      !Number.isFinite(parsed.lunar.illumination) ||
      typeof parsed.lunar.phase !== "number" ||
      !Number.isFinite(parsed.lunar.phase) ||
      typeof parsed.lunar.isUp !== "boolean" ||
      !Array.isArray(parsed.lunar.moonDirection) ||
      parsed.lunar.moonDirection.length !== 3 ||
      parsed.lunar.moonDirection.some((v) => typeof v !== "number" || !Number.isFinite(v)) ||
      !isRecord(parsed.weather) ||
      !isRecord(parsed.lighting) ||
      !isRecord(parsed.baselineLighting)
    ) {
      return null;
    }
    return parsed as unknown as CampusEnvironmentSnapshot;
  } catch {
    return null;
  }
}

function cloneLighting(info: CampusLightingInfo): CampusLightingInfo {
  return {
    ...info,
    sunDirection: [...info.sunDirection] as [number, number, number],
    sunOffset: [...info.sunOffset] as [number, number, number],
  };
}

function mergeWeatherOverride(
  base: CampusWeatherInfo,
  override: Partial<CampusWeatherInfo>,
): CampusWeatherInfo {
  const merged: CampusWeatherInfo = {
    ...base,
    ...override,
    source: "open-meteo",
  };

  if (override.weatherCode !== undefined && override.condition === undefined) {
    const mapped = mapWmoWeatherCode(override.weatherCode);
    merged.condition = mapped.condition;
    if (override.conditionLabel === undefined) {
      merged.conditionLabel = mapped.label;
    }
  } else if (override.condition !== undefined && override.conditionLabel === undefined) {
    merged.conditionLabel = CONDITION_DEFAULT_LABELS[override.condition] ?? "Unknown";
  }

  if (override.status === undefined) {
    merged.status = "ready";
  }
  if (override.error === undefined) {
    merged.error = null;
  }

  return merged;
}

function toLightingWeatherInput(weather: CampusWeatherInfo): LightingWeatherInput | null {
  const hasWeatherSignal =
    weather.cloudCoverPct !== null ||
    weather.condition !== "unknown" ||
    weather.precipitationMm !== null ||
    weather.snowfallCm !== null;

  if (!hasWeatherSignal) return null;

  return {
    cloudCoverPct: weather.cloudCoverPct,
    condition: weather.condition,
    precipitationMm: weather.precipitationMm,
    snowfallCm: weather.snowfallCm,
  };
}

export class CampusEnvironmentStore {
  private static readonly PERSIST_MIN_INTERVAL_MS = 250;

  private readonly timeUpdateIntervalMs: number;
  private readonly weatherRefreshIntervalMs: number;
  private readonly weatherTtlMs: number;
  private readonly weatherTimeoutMs: number | undefined;
  private readonly nowFn: () => Date;

  private readonly listeners = new Set<CampusEnvironmentListener>();
  private liveWeather: CampusWeatherInfo;
  private timeOverrideMs: number | null = null;
  private weatherOverride: Partial<CampusWeatherInfo> | null = null;
  private snapshot: CampusEnvironmentSnapshot;

  private timeTimer: ReturnType<typeof setInterval> | null = null;
  private weatherTimer: ReturnType<typeof setInterval> | null = null;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;
  private lastPersistAtMs = 0;
  private inFlightController: AbortController | null = null;
  private inFlightPromise: Promise<CampusWeatherInfo> | null = null;

  private started = false;
  private disposed = false;

  private readonly handleVisibilityChange = (): void => {
    if (this.disposed || !this.started) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
      this.stopPolling();
    } else {
      this.startPolling();
      this.recomputeAndEmit();
      void this.refreshWeather(false);
    }
  };

  constructor(options?: CampusEnvironmentStoreOptions) {
    this.timeUpdateIntervalMs =
      options?.timeUpdateIntervalMs !== undefined && options.timeUpdateIntervalMs > 0
        ? options.timeUpdateIntervalMs
        : DEFAULT_TIME_UPDATE_INTERVAL_MS;
    this.weatherRefreshIntervalMs =
      options?.weatherRefreshIntervalMs !== undefined && options.weatherRefreshIntervalMs > 0
        ? options.weatherRefreshIntervalMs
        : DEFAULT_WEATHER_REFRESH_INTERVAL_MS;
    this.weatherTtlMs =
      options?.weatherTtlMs !== undefined && options.weatherTtlMs >= 0
        ? options.weatherTtlMs
        : DEFAULT_WEATHER_TTL_MS;
    this.weatherTimeoutMs = options?.weatherTimeoutMs;
    this.nowFn = options?.now ?? (() => new Date());

    const cached = loadCachedWeather();
    if (cached && cached.fetchedAtMs !== null) {
      const ageMs = Math.max(0, Date.now() - cached.fetchedAtMs);
      this.liveWeather =
        this.weatherTtlMs > 0 && ageMs <= this.weatherTtlMs
          ? { ...cached, status: "ready", error: null }
          : { ...cached, status: "stale" };
    } else {
      this.liveWeather = createEmptyWeatherInfo("idle");
    }

    // Synchronously compute a full valid snapshot on construction so frame 0 always has data.
    this.snapshot = this.buildSnapshot();
    persistEnvironmentSnapshot(this.snapshot);

    if (options?.autoStart !== false) {
      this.start();
    }
  }

  start(): void {
    if (this.disposed || this.started) return;
    this.started = true;

    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
      document.addEventListener("visibilitychange", this.handleVisibilityChange);
    }

    const isHidden = typeof document !== "undefined" && document.visibilityState === "hidden";
    if (!isHidden) {
      this.startPolling();
      void this.refreshWeather(false);
    }
  }

  getSnapshot(): CampusEnvironmentSnapshot {
    return this.snapshot;
  }

  subscribe(listener: CampusEnvironmentListener): () => void {
    if (!this.disposed) {
      this.listeners.add(listener);
    }
    return () => {
      this.listeners.delete(listener);
    };
  }

  async refreshWeather(force = false): Promise<CampusWeatherInfo> {
    if (this.disposed) return this.liveWeather;

    if (!force && this.isLiveWeatherFresh()) {
      return this.liveWeather;
    }

    if (this.inFlightPromise) {
      if (!force) return this.inFlightPromise;
      this.inFlightController?.abort();
    }

    const controller = new AbortController();
    this.inFlightController = controller;

    if (this.liveWeather.fetchedAtMs === null) {
      this.liveWeather = { ...this.liveWeather, status: "loading", error: null };
      this.recomputeAndEmit();
    } else if (!this.isLiveWeatherFresh() && this.liveWeather.status !== "stale") {
      this.liveWeather = { ...this.liveWeather, status: "stale" };
      this.recomputeAndEmit();
    }

    const requestPromise = (async (): Promise<CampusWeatherInfo> => {
      try {
        const fetched = await fetchWaterlooWeather({
          signal: controller.signal,
          timeoutMs: this.weatherTimeoutMs,
        });
        if (this.disposed || this.inFlightController !== controller) {
          return this.liveWeather;
        }
        this.liveWeather = fetched;
        saveCachedWeather(fetched);
        this.recomputeAndEmit();
        return fetched;
      } catch (error) {
        if (this.disposed || this.inFlightController !== controller) {
          return this.liveWeather;
        }
        const message = error instanceof Error ? error.message : String(error);
        if (this.liveWeather.fetchedAtMs !== null) {
          this.liveWeather = {
            ...this.liveWeather,
            status: "stale",
            error: message,
          };
        } else {
          this.liveWeather = createEmptyWeatherInfo("error", message);
        }
        this.recomputeAndEmit();
        return this.liveWeather;
      } finally {
        if (this.inFlightController === controller) {
          this.inFlightController = null;
          this.inFlightPromise = null;
        }
      }
    })();

    this.inFlightPromise = requestPromise;
    return requestPromise;
  }

  setTimeOverride(date: Date | null): CampusEnvironmentSnapshot {
    if (date === null) {
      this.timeOverrideMs = null;
    } else {
      const ms = date.getTime();
      if (!Number.isFinite(ms)) {
        throw new RangeError("Invalid Date passed to setTimeOverride");
      }
      this.timeOverrideMs = ms;
    }
    return this.recomputeAndEmit(date === null);
  }

  setWeatherOverride(override: Partial<CampusWeatherInfo> | null): CampusEnvironmentSnapshot {
    this.weatherOverride = override ? { ...override } : null;
    return this.recomputeAndEmit(override === null);
  }

  patchWeatherOverride(patch: Partial<CampusWeatherInfo>): CampusEnvironmentSnapshot {
    const next: Partial<CampusWeatherInfo> = this.weatherOverride
      ? { ...this.weatherOverride }
      : {};

    for (const [key, value] of Object.entries(patch) as [
      keyof CampusWeatherInfo,
      CampusWeatherInfo[keyof CampusWeatherInfo] | undefined,
    ][]) {
      if (value !== undefined) {
        (next as Record<string, unknown>)[key] = value;
      }
    }

    if (patch.condition !== undefined) {
      if (patch.weatherCode === undefined) {
        next.weatherCode = null;
      }
      if (patch.conditionLabel === undefined) {
        delete next.conditionLabel;
      }
      if (patch.precipitationMm === undefined) {
        next.precipitationMm = null;
      }
      if (patch.rainMm === undefined) {
        next.rainMm = null;
      }
      if (patch.snowfallCm === undefined) {
        next.snowfallCm = null;
      }
    } else if (patch.weatherCode !== undefined && patch.weatherCode !== null) {
      delete next.condition;
      if (patch.conditionLabel === undefined) {
        delete next.conditionLabel;
      }
    }

    this.weatherOverride = next;
    return this.recomputeAndEmit(false);
  }

  clearWeatherOverride(): CampusEnvironmentSnapshot {
    return this.setWeatherOverride(null);
  }

  resetOverrides(): CampusEnvironmentSnapshot {
    this.timeOverrideMs = null;
    this.weatherOverride = null;
    return this.recomputeAndEmit(true);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.started = false;
    this.stopPolling();

    if (this.persistTimer !== null) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
      persistEnvironmentSnapshot(this.snapshot);
    }

    this.inFlightController?.abort();
    this.inFlightController = null;
    this.inFlightPromise = null;

    if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
      document.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }

    this.listeners.clear();
    if (activeCampusEnvironment === this) {
      activeCampusEnvironment = null;
    }
  }

  private isLiveWeatherFresh(): boolean {
    if (this.weatherTtlMs <= 0) return false;
    if (this.liveWeather.fetchedAtMs === null) return false;
    if (this.liveWeather.status === "error") return false;
    const ageMs = Math.max(0, Date.now() - this.liveWeather.fetchedAtMs);
    return ageMs <= this.weatherTtlMs;
  }

  private startPolling(): void {
    if (this.disposed) return;

    if (this.timeTimer === null) {
      this.timeTimer = setInterval(() => {
        if (this.disposed || this.timeOverrideMs !== null) return;
        this.recomputeAndEmit();
      }, this.timeUpdateIntervalMs);
    }

    if (this.weatherTimer === null) {
      this.weatherTimer = setInterval(() => {
        if (this.disposed) return;
        void this.refreshWeather(false);
      }, this.weatherRefreshIntervalMs);
    }
  }

  private stopPolling(): void {
    if (this.timeTimer !== null) {
      clearInterval(this.timeTimer);
      this.timeTimer = null;
    }
    if (this.weatherTimer !== null) {
      clearInterval(this.weatherTimer);
      this.weatherTimer = null;
    }
  }

  private buildSnapshot(): CampusEnvironmentSnapshot {
    const nowDate = this.nowFn();
    const updatedAtMs = nowDate.getTime();
    const effectiveDate = this.timeOverrideMs !== null ? new Date(this.timeOverrideMs) : nowDate;
    const effectiveWeather =
      this.weatherOverride !== null
        ? mergeWeatherOverride(this.liveWeather, this.weatherOverride)
        : { ...this.liveWeather };

    const targetDateKey = getLocalDateKey(effectiveDate.getTime(), CAMPUS_TIMEZONE);
    const parsedSunrise = parseCampusIsoToMs(effectiveWeather.sunriseIso, CAMPUS_TIMEZONE);
    const parsedSunset = parseCampusIsoToMs(effectiveWeather.sunsetIso, CAMPUS_TIMEZONE);

    const sunriseMs =
      parsedSunrise !== null && getLocalDateKey(parsedSunrise, CAMPUS_TIMEZONE) === targetDateKey
        ? parsedSunrise
        : undefined;
    const sunsetMs =
      parsedSunset !== null && getLocalDateKey(parsedSunset, CAMPUS_TIMEZONE) === targetDateKey
        ? parsedSunset
        : undefined;

    const eventsOverride =
      sunriseMs !== undefined || sunsetMs !== undefined
        ? {
            sunriseMs,
            sunsetMs:
              sunriseMs !== undefined && sunsetMs !== undefined && sunsetMs <= sunriseMs
                ? undefined
                : sunsetMs,
          }
        : undefined;

    const time = computeCampusTime(effectiveDate, eventsOverride);
    const solar = computeSolarPosition(
      effectiveDate,
      CAMPUS_COORDS.latitude,
      CAMPUS_COORDS.longitude,
    );
    const lunar = computeLunarPosition(
      effectiveDate,
      CAMPUS_COORDS.latitude,
      CAMPUS_COORDS.longitude,
    );
    const lighting = computeCampusLighting(
      time,
      solar,
      toLightingWeatherInput(effectiveWeather),
      lunar,
    );

    return {
      updatedAtMs,
      sourceTimeMode: this.timeOverrideMs !== null ? "override" : "live",
      sourceWeatherMode: this.weatherOverride !== null ? "override" : "live",
      time,
      solar,
      lunar,
      weather: effectiveWeather,
      lighting,
      baselineLighting: cloneLighting(BASELINE_DAYLIGHT_LIGHTING),
    };
  }

  private schedulePersist(snapshot: CampusEnvironmentSnapshot, immediate: boolean): void {
    if (!getSafeStorage()) return;

    const now = Date.now();
    const elapsed = now - this.lastPersistAtMs;
    if (immediate || elapsed >= CampusEnvironmentStore.PERSIST_MIN_INTERVAL_MS) {
      if (this.persistTimer !== null) {
        clearTimeout(this.persistTimer);
        this.persistTimer = null;
      }
      this.lastPersistAtMs = now;
      persistEnvironmentSnapshot(snapshot);
      return;
    }

    if (this.persistTimer === null) {
      const delay = CampusEnvironmentStore.PERSIST_MIN_INTERVAL_MS - elapsed;
      this.persistTimer = setTimeout(() => {
        this.persistTimer = null;
        if (this.disposed) return;
        this.lastPersistAtMs = Date.now();
        persistEnvironmentSnapshot(this.snapshot);
      }, delay);
      if (
        typeof this.persistTimer === "object" &&
        this.persistTimer !== null &&
        "unref" in this.persistTimer
      ) {
        (this.persistTimer as { unref?: () => void }).unref?.();
      }
    }
  }

  private recomputeAndEmit(immediatePersist = true): CampusEnvironmentSnapshot {
    const next = this.buildSnapshot();
    this.snapshot = next;
    this.schedulePersist(next, immediatePersist);

    for (const listener of [...this.listeners]) {
      try {
        listener(next);
      } catch (error) {
        console.error("CampusEnvironmentStore subscriber failed:", error);
      }
    }

    return next;
  }
}

let activeCampusEnvironment: CampusEnvironmentStore | null = null;

export function getCampusEnvironment(): CampusEnvironmentStore | null {
  return activeCampusEnvironment;
}

export function setCampusEnvironment(store: CampusEnvironmentStore | null): void {
  activeCampusEnvironment = store;
}

export function createCampusEnvironmentStore(
  options?: CampusEnvironmentStoreOptions,
): CampusEnvironmentStore {
  const store = new CampusEnvironmentStore(options);
  setCampusEnvironment(store);
  return store;
}
