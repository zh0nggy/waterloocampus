import type { CampusEnvironmentSnapshot } from "./environmentStore";
import { mapWmoWeatherCode, type WeatherCondition } from "./weatherData";

/** What the sky and the air should look like for the reported weather. Every value but the wind and the temperature runs from 0 to 1. */
export interface WeatherLook {
  /** Share of the sky under cloud. */
  coverage: number;
  /** 0 for separate heaped clouds, 1 for one flat sheet. */
  sheet: number;
  /** Depth and darkness of the rain-bearing cloud. */
  storm: number;
  /** Thin ice cloud, high above the rest. */
  cirrus: number;
  rain: number;
  snow: number;
  fog: number;
  lightning: number;
  /** Where the wind blows to, in metres a second. */
  windEast: number;
  windNorth: number;
  temperatureC: number;
}

/** What the weather has left on the ground, from 0 to 1. */
export interface GroundCover {
  wet: number;
  puddles: number;
  snow: number;
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const ramp = (a: number, b: number, x: number): number => clamp01((x - a) / (b - a));

/** Cloud cover to assume without a reading, and the least cover each kind of weather needs. */
const COVER: Record<WeatherCondition, [assumed: number, least: number]> = {
  clear: [0.04, 0],
  "partly-cloudy": [0.42, 0.2],
  overcast: [0.95, 0.8],
  fog: [0.9, 0.6],
  drizzle: [0.94, 0.85],
  rain: [0.97, 0.9],
  "freezing-rain": [0.97, 0.9],
  snow: [0.95, 0.88],
  thunderstorm: [1, 0.95],
  unknown: [0.2, 0],
};

/** Strength of the rain or snow that each WMO weather code stands for. */
const CODE_STRENGTH: Record<number, number> = {
  51: 0.14, 53: 0.22, 55: 0.32, 56: 0.18, 57: 0.32,
  61: 0.38, 63: 0.62, 65: 1, 66: 0.4, 67: 0.8,
  71: 0.32, 73: 0.6, 75: 1, 77: 0.22,
  80: 0.42, 81: 0.68, 82: 1, 85: 0.42, 86: 0.95,
  95: 0.8, 96: 0.9, 99: 1,
};
const DEFAULT_STRENGTH: Partial<Record<WeatherCondition, number>> = {
  drizzle: 0.22, rain: 0.6, "freezing-rain": 0.45, snow: 0.55, thunderstorm: 0.85,
};

export function weatherLook({ weather }: CampusEnvironmentSnapshot): WeatherLook {
  const { condition } = weather;
  const defaultTempC =
    condition === "snow" ? -2 : condition === "freezing-rain" ? -1 : 12;
  const temperatureC = weather.temperatureC ?? defaultTempC;
  const [assumed, least] = COVER[condition] ?? COVER.unknown;
  const coverage = clamp01(Math.max(least, weather.cloudCoverPct === null ? assumed : weather.cloudCoverPct / 100));

  let strength = DEFAULT_STRENGTH[condition] ?? 0;
  if (strength > 0) {
    // An override can name a condition and keep the code of the live weather, so the two must agree.
    const code = weather.weatherCode;
    if (code !== null && mapWmoWeatherCode(code).condition === condition) strength = CODE_STRENGTH[code] ?? strength;
    // The reading covers a quarter of an hour. A centimetre of snow is about a millimetre of water.
    const fallen = Math.max(weather.precipitationMm ?? 0, weather.rainMm ?? 0, weather.snowfallCm ?? 0);
    if (fallen > 0) strength = Math.max(strength, clamp01(0.25 + 0.75 * Math.sqrt(fallen / 4)));
  }
  // Temperature governs the rain/snow phase of active precipitation:
  // freezing-rain stays liquid down to -2°C before turning to snow in deeper cold;
  // all other precipitation is pure snow at <= 0°C, a sleet mix from 0°C to 3°C, and pure rain at >= 3°C.
  let rain = 0;
  let snow = 0;
  if (strength > 0) {
    const rainShare =
      condition === "freezing-rain"
        ? ramp(-5, -2, temperatureC)
        : ramp(0, 3, temperatureC);
    rain = strength * rainShare;
    snow = strength * (1 - rainShare);
  }

  const from = ((weather.windDirectionDeg ?? 250) * Math.PI) / 180;
  const speed = Math.min(22, (weather.windSpeedKmh ?? 11) / 3.6);
  const storm = condition === "thunderstorm" ? 1 : Math.max(rain * 0.7, snow * 0.3);
  return {
    coverage,
    sheet: ramp(0.55, 0.92, coverage) * (condition === "thunderstorm" ? 0.45 : 1),
    storm,
    cirrus: condition === "fog" ? 0 : 0.28 + 0.5 * ramp(0.02, 0.35, coverage),
    rain,
    snow,
    fog: condition === "fog" ? 1 : 0,
    lightning: condition === "thunderstorm" ? 1 : 0,
    windEast: -Math.sin(from) * speed,
    windNorth: -Math.cos(from) * speed,
    temperatureC,
  };
}

/** Where the ground ends up if this weather goes on. */
export function settledGround({ rain, snow, temperatureC }: WeatherLook): GroundCover {
  const cold = 1 - ramp(0.5, 3.5, temperatureC);
  return {
    wet: Math.max(ramp(0.02, 0.2, rain), snow * (1 - cold)),
    puddles: ramp(0.15, 0.75, rain),
    snow: snow > 0 ? ramp(0, 0.12, snow) * (0.5 + 0.5 * ramp(0.2, 0.7, snow)) * (0.25 + 0.75 * cold) : 0,
  };
}

const toward = (from: number, to: number, seconds: number, dt: number): number =>
  from < to ? Math.min(to, from + dt / seconds) : Math.max(to, from - dt / seconds);

/** Wetness and snow build up and clear at their own pace, in seconds from bare to full. */
export function weatherGround(ground: GroundCover, look: WeatherLook, dt: number): void {
  const goal = settledGround(look);
  ground.wet = toward(ground.wet, Math.max(goal.wet, ground.snow * ramp(1, 4, look.temperatureC)), goal.wet > ground.wet ? 14 : 110, dt);
  ground.puddles = toward(ground.puddles, goal.puddles, goal.puddles > ground.puddles ? 55 : 200, dt);
  // Snow stays after it stops falling, for as long as it is cold enough.
  if (goal.snow > ground.snow) ground.snow = toward(ground.snow, goal.snow, 80, dt);
  else if (look.temperatureC > 0.5 || look.rain > 0) {
    ground.snow = toward(ground.snow, goal.snow, 260 / (1 + 0.25 * Math.max(0, look.temperatureC) + 2 * look.rain), dt);
  }
}

/** Ease the sky from one kind of weather to the next. */
export function easeLook(now: WeatherLook, goal: WeatherLook, dt: number): void {
  const k = 1 - Math.exp(-dt / 3.5);
  for (const key of Object.keys(goal) as (keyof WeatherLook)[]) now[key] += (goal[key] - now[key]) * k;
}
