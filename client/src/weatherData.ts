export const WATERLOO_WEATHER_COORDS = {
  latitude: 43.4705,
  longitude: -80.543,
} as const;

export const WATERLOO_WEATHER_URL =
  "https://api.open-meteo.com/v1/forecast" +
  "?latitude=43.4705&longitude=-80.5430" +
  "&current=temperature_2m,apparent_temperature,relative_humidity_2m,is_day,precipitation,rain,snowfall,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m" +
  "&daily=sunrise,sunset&forecast_days=1&timezone=America%2FToronto";

export const WEATHER_CACHE_KEY = "waterloo.campus.weather.v1";
export const DEFAULT_WEATHER_FETCH_TIMEOUT_MS = 8_000;

export type WeatherCondition =
  | "clear"
  | "partly-cloudy"
  | "overcast"
  | "fog"
  | "drizzle"
  | "rain"
  | "freezing-rain"
  | "snow"
  | "thunderstorm"
  | "unknown";

export type WeatherStatus = "idle" | "loading" | "ready" | "stale" | "error";

export interface CampusWeatherInfo {
  source: "open-meteo";
  status: WeatherStatus;
  fetchedAtMs: number | null;
  observedAtIso: string | null;
  temperatureC: number | null;
  apparentTemperatureC: number | null;
  weatherCode: number | null;
  condition: WeatherCondition;
  conditionLabel: string;
  isDay: boolean | null;
  cloudCoverPct: number | null;
  relativeHumidityPct: number | null;
  precipitationMm: number | null;
  rainMm: number | null;
  snowfallCm: number | null;
  windSpeedKmh: number | null;
  windDirectionDeg: number | null;
  sunriseIso: string | null;
  sunsetIso: string | null;
  error: string | null;
}

export interface FetchWeatherOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

interface WmoMapping {
  condition: WeatherCondition;
  label: string;
}

const VALID_CONDITIONS = new Set<WeatherCondition>([
  "clear",
  "partly-cloudy",
  "overcast",
  "fog",
  "drizzle",
  "rain",
  "freezing-rain",
  "snow",
  "thunderstorm",
  "unknown",
]);

export function isWeatherCondition(value: string): value is WeatherCondition {
  return VALID_CONDITIONS.has(value as WeatherCondition);
}

const VALID_STATUSES = new Set<WeatherStatus>([
  "idle",
  "loading",
  "ready",
  "stale",
  "error",
]);

/**
 * Full WMO Code Table 4677 (0-99) mapped to normalized conditions and labels,
 * matching Open-Meteo's standard WMO weather interpretation descriptions.
 */
const WMO_CODE_TABLE: Readonly<Record<number, WmoMapping>> = {
  0: { condition: "clear", label: "Clear sky" },
  1: { condition: "clear", label: "Mainly clear" },
  2: { condition: "partly-cloudy", label: "Partly cloudy" },
  3: { condition: "overcast", label: "Overcast" },
  4: { condition: "fog", label: "Smoke" },
  5: { condition: "fog", label: "Haze" },
  6: { condition: "fog", label: "Widespread dust" },
  7: { condition: "fog", label: "Blowing dust or sand" },
  8: { condition: "fog", label: "Dust or sand whirls" },
  9: { condition: "fog", label: "Duststorm or sandstorm" },
  10: { condition: "fog", label: "Mist" },
  11: { condition: "fog", label: "Patches of shallow fog" },
  12: { condition: "fog", label: "Continuous shallow fog" },
  13: { condition: "thunderstorm", label: "Lightning visible" },
  14: { condition: "overcast", label: "Virga" },
  15: { condition: "rain", label: "Distant precipitation" },
  16: { condition: "rain", label: "Nearby precipitation" },
  17: { condition: "thunderstorm", label: "Thunderstorm without precipitation" },
  18: { condition: "overcast", label: "Squalls" },
  19: { condition: "thunderstorm", label: "Funnel cloud" },
  20: { condition: "drizzle", label: "Recent drizzle" },
  21: { condition: "rain", label: "Recent rain" },
  22: { condition: "snow", label: "Recent snow" },
  23: { condition: "snow", label: "Recent rain and snow" },
  24: { condition: "freezing-rain", label: "Recent freezing rain" },
  25: { condition: "rain", label: "Recent rain showers" },
  26: { condition: "snow", label: "Recent snow showers" },
  27: { condition: "thunderstorm", label: "Recent hail showers" },
  28: { condition: "fog", label: "Recent fog" },
  29: { condition: "thunderstorm", label: "Recent thunderstorm" },
  30: { condition: "fog", label: "Slight duststorm or sandstorm, decreasing" },
  31: { condition: "fog", label: "Slight duststorm or sandstorm" },
  32: { condition: "fog", label: "Slight duststorm or sandstorm, increasing" },
  33: { condition: "fog", label: "Severe duststorm or sandstorm, decreasing" },
  34: { condition: "fog", label: "Severe duststorm or sandstorm" },
  35: { condition: "fog", label: "Severe duststorm or sandstorm, increasing" },
  36: { condition: "snow", label: "Slight low drifting snow" },
  37: { condition: "snow", label: "Heavy low drifting snow" },
  38: { condition: "snow", label: "Slight blowing snow" },
  39: { condition: "snow", label: "Heavy blowing snow" },
  40: { condition: "fog", label: "Distant fog" },
  41: { condition: "fog", label: "Patches of fog" },
  42: { condition: "fog", label: "Fog, sky visible, thinning" },
  43: { condition: "fog", label: "Fog, sky obscured, thinning" },
  44: { condition: "fog", label: "Fog, sky visible" },
  45: { condition: "fog", label: "Fog" },
  46: { condition: "fog", label: "Fog, sky visible, thickening" },
  47: { condition: "fog", label: "Fog, sky obscured, thickening" },
  48: { condition: "fog", label: "Depositing rime fog" },
  49: { condition: "fog", label: "Depositing rime fog, sky obscured" },
  50: { condition: "drizzle", label: "Intermittent light drizzle" },
  51: { condition: "drizzle", label: "Light drizzle" },
  52: { condition: "drizzle", label: "Intermittent moderate drizzle" },
  53: { condition: "drizzle", label: "Moderate drizzle" },
  54: { condition: "drizzle", label: "Intermittent dense drizzle" },
  55: { condition: "drizzle", label: "Dense drizzle" },
  56: { condition: "freezing-rain", label: "Light freezing drizzle" },
  57: { condition: "freezing-rain", label: "Dense freezing drizzle" },
  58: { condition: "drizzle", label: "Light drizzle and rain" },
  59: { condition: "rain", label: "Moderate or heavy drizzle and rain" },
  60: { condition: "rain", label: "Intermittent slight rain" },
  61: { condition: "rain", label: "Slight rain" },
  62: { condition: "rain", label: "Intermittent moderate rain" },
  63: { condition: "rain", label: "Moderate rain" },
  64: { condition: "rain", label: "Intermittent heavy rain" },
  65: { condition: "rain", label: "Heavy rain" },
  66: { condition: "freezing-rain", label: "Light freezing rain" },
  67: { condition: "freezing-rain", label: "Heavy freezing rain" },
  68: { condition: "rain", label: "Light rain and snow" },
  69: { condition: "rain", label: "Moderate or heavy rain and snow" },
  70: { condition: "snow", label: "Intermittent slight snowfall" },
  71: { condition: "snow", label: "Slight snowfall" },
  72: { condition: "snow", label: "Intermittent moderate snowfall" },
  73: { condition: "snow", label: "Moderate snowfall" },
  74: { condition: "snow", label: "Intermittent heavy snowfall" },
  75: { condition: "snow", label: "Heavy snowfall" },
  76: { condition: "snow", label: "Diamond dust" },
  77: { condition: "snow", label: "Snow grains" },
  78: { condition: "snow", label: "Isolated snow crystals" },
  79: { condition: "snow", label: "Ice pellets" },
  80: { condition: "rain", label: "Slight rain showers" },
  81: { condition: "rain", label: "Moderate rain showers" },
  82: { condition: "rain", label: "Violent rain showers" },
  83: { condition: "snow", label: "Slight rain and snow showers" },
  84: { condition: "snow", label: "Heavy rain and snow showers" },
  85: { condition: "snow", label: "Slight snow showers" },
  86: { condition: "snow", label: "Heavy snow showers" },
  87: { condition: "snow", label: "Slight snow pellet showers" },
  88: { condition: "snow", label: "Heavy snow pellet showers" },
  89: { condition: "rain", label: "Slight hail showers" },
  90: { condition: "thunderstorm", label: "Heavy hail showers" },
  91: { condition: "thunderstorm", label: "Slight rain after thunderstorm" },
  92: { condition: "thunderstorm", label: "Heavy rain after thunderstorm" },
  93: { condition: "thunderstorm", label: "Slight snow or hail after thunderstorm" },
  94: { condition: "thunderstorm", label: "Heavy snow or hail after thunderstorm" },
  95: { condition: "thunderstorm", label: "Thunderstorm" },
  96: { condition: "thunderstorm", label: "Thunderstorm with slight hail" },
  97: { condition: "thunderstorm", label: "Heavy thunderstorm" },
  98: { condition: "thunderstorm", label: "Thunderstorm with duststorm" },
  99: { condition: "thunderstorm", label: "Thunderstorm with heavy hail" },
};

export function mapWmoWeatherCode(code: number | null | undefined): {
  condition: WeatherCondition;
  label: string;
} {
  if (typeof code !== "number" || !Number.isInteger(code) || code < 0 || code > 99) {
    return { condition: "unknown", label: "Unknown" };
  }
  const entry = WMO_CODE_TABLE[code];
  return entry ? { condition: entry.condition, label: entry.label } : { condition: "unknown", label: "Unknown" };
}

export function createEmptyWeatherInfo(
  status: CampusWeatherInfo["status"] = "idle",
  error: string | null = null,
): CampusWeatherInfo {
  return {
    source: "open-meteo",
    status,
    fetchedAtMs: null,
    observedAtIso: null,
    temperatureC: null,
    apparentTemperatureC: null,
    weatherCode: null,
    condition: "unknown",
    conditionLabel: "Unknown",
    isDay: null,
    cloudCoverPct: null,
    relativeHumidityPct: null,
    precipitationMm: null,
    rainMm: null,
    snowfallCm: null,
    windSpeedKmh: null,
    windDirectionDeg: null,
    sunriseIso: null,
    sunsetIso: null,
    error,
  };
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

function asClampedPct(value: unknown): number | null {
  const num = asFiniteNumber(value);
  if (num === null) return null;
  return Math.max(0, Math.min(100, num));
}

function asNonNegativeNumber(value: unknown): number | null {
  const num = asFiniteNumber(value);
  if (num === null) return null;
  return Math.max(0, num);
}

function asIsDay(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === 1) return true;
  if (value === 0) return false;
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseOpenMeteoResponse(payload: unknown, fetchedAtMs: number): CampusWeatherInfo {
  if (!isRecord(payload)) {
    throw new Error("Invalid Open-Meteo response: expected JSON object");
  }
  const current = payload.current;
  if (!isRecord(current)) {
    throw new Error("Invalid Open-Meteo response: missing current weather data");
  }

  const rawCode = asFiniteNumber(current.weather_code);
  const weatherCode = rawCode !== null && Number.isInteger(rawCode) ? rawCode : null;
  const { condition, label } = mapWmoWeatherCode(weatherCode);

  const daily = isRecord(payload.daily) ? payload.daily : null;
  const sunriseIso = daily && Array.isArray(daily.sunrise) ? asNonEmptyString(daily.sunrise[0]) : null;
  const sunsetIso = daily && Array.isArray(daily.sunset) ? asNonEmptyString(daily.sunset[0]) : null;

  return {
    source: "open-meteo",
    status: "ready",
    fetchedAtMs,
    observedAtIso: asNonEmptyString(current.time),
    temperatureC: asFiniteNumber(current.temperature_2m),
    apparentTemperatureC: asFiniteNumber(current.apparent_temperature),
    weatherCode,
    condition,
    conditionLabel: label,
    isDay: asIsDay(current.is_day),
    cloudCoverPct: asClampedPct(current.cloud_cover),
    relativeHumidityPct: asClampedPct(current.relative_humidity_2m),
    precipitationMm: asNonNegativeNumber(current.precipitation),
    rainMm: asNonNegativeNumber(current.rain),
    snowfallCm: asNonNegativeNumber(current.snowfall),
    windSpeedKmh: asNonNegativeNumber(current.wind_speed_10m),
    windDirectionDeg: asFiniteNumber(current.wind_direction_10m),
    sunriseIso,
    sunsetIso,
    error: null,
  };
}

export async function fetchWaterlooWeather(options?: FetchWeatherOptions): Promise<CampusWeatherInfo> {
  if (typeof fetch !== "function") {
    throw new Error("Fetch API is unavailable in this environment");
  }

  const timeoutMs =
    options?.timeoutMs !== undefined && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_WEATHER_FETCH_TIMEOUT_MS;

  const controller = new AbortController();
  let timedOut = false;

  const externalSignal = options?.signal;
  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new Error(`Weather request timed out after ${timeoutMs}ms`));
  }, timeoutMs);

  try {
    const response = await fetch(WATERLOO_WEATHER_URL, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Open-Meteo request failed with HTTP ${response.status}`);
    }
    const payload: unknown = await response.json();
    return parseOpenMeteoResponse(payload, Date.now());
  } catch (error) {
    if (timedOut) {
      throw new Error(`Weather request timed out after ${timeoutMs}ms`);
    }
    throw error;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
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

function sanitizeCachedWeather(raw: unknown): CampusWeatherInfo | null {
  if (!isRecord(raw) || raw.source !== "open-meteo") return null;

  const fetchedAtMs = asFiniteNumber(raw.fetchedAtMs);
  if (fetchedAtMs === null) return null;

  const rawCode = asFiniteNumber(raw.weatherCode);
  const weatherCode = rawCode !== null && Number.isInteger(rawCode) ? rawCode : null;
  const mapped = mapWmoWeatherCode(weatherCode);

  const condition =
    typeof raw.condition === "string" && VALID_CONDITIONS.has(raw.condition as WeatherCondition)
      ? (raw.condition as WeatherCondition)
      : mapped.condition;
  const conditionLabel = asNonEmptyString(raw.conditionLabel) ?? mapped.label;
  const status =
    typeof raw.status === "string" && VALID_STATUSES.has(raw.status as WeatherStatus)
      ? (raw.status as WeatherStatus)
      : "ready";

  return {
    source: "open-meteo",
    status,
    fetchedAtMs,
    observedAtIso: asNonEmptyString(raw.observedAtIso),
    temperatureC: asFiniteNumber(raw.temperatureC),
    apparentTemperatureC: asFiniteNumber(raw.apparentTemperatureC),
    weatherCode,
    condition,
    conditionLabel,
    isDay: typeof raw.isDay === "boolean" ? raw.isDay : null,
    cloudCoverPct: asClampedPct(raw.cloudCoverPct),
    relativeHumidityPct: asClampedPct(raw.relativeHumidityPct),
    precipitationMm: asNonNegativeNumber(raw.precipitationMm),
    rainMm: asNonNegativeNumber(raw.rainMm),
    snowfallCm: asNonNegativeNumber(raw.snowfallCm),
    windSpeedKmh: asNonNegativeNumber(raw.windSpeedKmh),
    windDirectionDeg: asFiniteNumber(raw.windDirectionDeg),
    sunriseIso: asNonEmptyString(raw.sunriseIso),
    sunsetIso: asNonEmptyString(raw.sunsetIso),
    error: asNonEmptyString(raw.error),
  };
}

export function loadCachedWeather(maxAgeMs?: number): CampusWeatherInfo | null {
  const storage = getSafeStorage();
  if (!storage) return null;

  try {
    const raw = storage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    const info = sanitizeCachedWeather(parsed);
    if (!info || info.fetchedAtMs === null) return null;

    if (maxAgeMs !== undefined && Number.isFinite(maxAgeMs) && maxAgeMs >= 0) {
      const ageMs = Date.now() - info.fetchedAtMs;
      if (ageMs > maxAgeMs) return null;
    }

    return info;
  } catch {
    return null;
  }
}

export function saveCachedWeather(info: CampusWeatherInfo): void {
  const storage = getSafeStorage();
  if (!storage) return;

  try {
    storage.setItem(WEATHER_CACHE_KEY, JSON.stringify(info));
  } catch {
    // Ignore storage quota or security restrictions.
  }
}
