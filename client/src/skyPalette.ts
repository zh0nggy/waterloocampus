import type * as THREE from "three";
import { Color, MathUtils } from "three";

// The colours of the sky and its light. By day a storybook sky: turquoise with cream
// clouds and combed wisps. At sunset the dusty gold of Interstellar, with a ring of
// ice light round the sun. At night the sea green of The Odyssey.

interface Palette {
  zenith: number; horizon: number; fog: number;
  sun: number; hemiSky: number; hemiGround: number;
  cloudLit: number; cloudDark: number;
  sunLight: number; hemiLight: number; exposure: number;
}

const DAY: Palette = {
  zenith: 0x2f8fc4, horizon: 0xd5e6e4, fog: 0xc4dadc, sun: 0xfff0d2, hemiSky: 0xd9ecf2, hemiGround: 0x95a08c,
  cloudLit: 0xfdfaf0, cloudDark: 0x8fb2c6, sunLight: 2.5, hemiLight: 1.42, exposure: 1,
};
const SUNSET: Palette = {
  zenith: 0x1d2f4d, horizon: 0xe9b27a, fog: 0xb99a86, sun: 0xffc389, hemiSky: 0xa9b3c6, hemiGround: 0x6d6058,
  cloudLit: 0xffd3a0, cloudDark: 0x56617a, sunLight: 1.8, hemiLight: 1.3, exposure: 1,
};
const NIGHT: Palette = {
  zenith: 0x061722, horizon: 0x2f5a66, fog: 0x1a3540, sun: 0xcfe0d8, hemiSky: 0x5d8290, hemiGround: 0x3a3a33,
  cloudLit: 0x6d8f95, cloudDark: 0x17303b, sunLight: 0.7, hemiLight: 1.5, exposure: 1.05,
};

const COLOURS = ["zenith", "horizon", "fog", "sun", "hemiSky", "hemiGround", "cloudLit", "cloudDark"] as const;
const { smoothstep } = MathUtils;
const part = new Color(), mixed = new Color(), grey = new Color();

/** Share of the day, sunset and night palettes, which add up to 1. */
export function skyShares(sunAltDeg: number): { day: number; sunset: number; night: number } {
  const day = smoothstep(sunAltDeg, 5, 20), night = 1 - smoothstep(sunAltDeg, -9, -2.5);
  return { day, sunset: 1 - day - night, night };
}

export interface SkyWeather {
  /** 0 for separate clouds, 1 for a closed sheet. */
  sheet: number;
  storm: number;
  /** 0 keeps the plain colours that are already set, which suit the rain. */
  painted: number;
  /** Light from the moon, from 0 when it is down or new to 1. */
  moonlight: number;
}

/** Paint over the plain colours and light levels of a place and time. */
export function paintSky(
  sunAltDeg: number, { sheet, storm, painted, moonlight }: SkyWeather,
  colours: Record<(typeof COLOURS)[number], THREE.Color>,
  levels: { sunLight: number; hemiLight: number; exposure: number },
): void {
  const { day, sunset, night } = skyShares(sunAltDeg);
  const shares = [[DAY, day], [SUNSET, sunset], [NIGHT, night]] as const;
  for (const key of COLOURS) {
    mixed.setRGB(0, 0, 0);
    for (const [palette, share] of shares) mixed.add(part.setHex(palette[key]).multiplyScalar(share));
    // Under a closed sheet the colours turn cooler and move closer together, but keep a trace of their hue.
    const level = mixed.r * 0.3 + mixed.g * 0.55 + mixed.b * 0.15;
    mixed.lerp(grey.setRGB(level * 0.9, level * 0.98, level * 1.1), sheet * 0.65);
    if (key === "zenith" || key === "cloudLit") mixed.multiplyScalar(1 - 0.35 * sheet - 0.3 * storm);
    colours[key].lerp(mixed, painted);
  }
  // The sun has gone before the light turns over to the moon, so nothing swings round while it is bright.
  const moon = (0.2 + 0.8 * moonlight) * (1 - smoothstep(sunAltDeg, -11, -8));
  const sun = day * DAY.sunLight + sunset * SUNSET.sunLight * smoothstep(sunAltDeg, -7, 0) + night * NIGHT.sunLight * moon;
  // The sky itself glows a little more while there is no moon, so the ground can still be read.
  const level = (key: "hemiLight" | "exposure") => shares.reduce((sum, [palette, share]) => sum + palette[key] * share, 0);
  const toward = (from: number, to: number) => from + (to - from) * painted;
  levels.sunLight = toward(levels.sunLight, sun * (1 - 0.8 * sheet));
  levels.hemiLight = toward(levels.hemiLight, (level("hemiLight") + 0.8 * night * (1 - moon)) * (1 - 0.12 * sheet - 0.25 * storm));
  levels.exposure = toward(levels.exposure, level("exposure"));
}
