/**
 * Pure, zero-dependency solar geometry, University of Waterloo local time,
 * and derived 3D lighting parameters.
 *
 * Coordinate conventions:
 * - Campus origin: 43.4705° N, 80.5430° W (matching `tools/fetch_osm.py`)
 * - Compass azimuth: 0° = North, 90° = East, 180° = South, 270° = West
 * - Three.js campus world vector: +x = East, +y = Up, -z = North
 *   sunDirection = [cos(alt) * sin(az), sin(alt), -cos(alt) * cos(az)]
 */

export const CAMPUS_COORDS = { latitude: 43.4705, longitude: -80.5430 } as const;
export const CAMPUS_TIMEZONE = "America/Toronto" as const;

export type DayPhase =
  | "night"
  | "twilight"
  | "dawn"
  | "morning"
  | "midday"
  | "afternoon"
  | "golden-hour"
  | "dusk";

export interface SolarEvents {
  sunriseMs: number | null;
  sunsetMs: number | null;
  solarNoonMs: number | null;
}

export interface SolarEventsOverride {
  sunriseMs?: number | null;
  sunsetMs?: number | null;
  solarNoonMs?: number | null;
}

export interface CampusTimeInfo {
  timestampMs: number;
  isoUtc: string;
  timeZone: typeof CAMPUS_TIMEZONE;
  localDate: string;
  localTime24: string;
  localTime12: string;
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  localHourDecimal: number;
  dayOfYear: number;
  utcOffsetMinutes: number;
  isDaylightSaving: boolean;
  sunriseMs: number | null;
  sunsetMs: number | null;
  solarNoonMs: number | null;
  daylightProgress: number | null;
  phase: DayPhase;
}

export interface SolarPosition {
  altitudeRad: number;
  altitudeDeg: number;
  azimuthRad: number;
  azimuthDeg: number;
  isDaylight: boolean;
  sunDirection: [number, number, number];
}

export interface LunarPosition {
  altitudeRad: number;
  altitudeDeg: number;
  azimuthRad: number;
  azimuthDeg: number;
  isUp: boolean;
  moonDirection: [number, number, number];
  illumination: number;
  phase: number;
}

export interface LightingWeatherInput {
  cloudCoverPct?: number | null;
  condition?: string | null;
  precipitationMm?: number | null;
  snowfallCm?: number | null;
}

export interface CampusLightingInfo {
  mode: "day" | "twilight" | "night";
  sunColor: number;
  sunColorHex: string;
  sunIntensity: number;
  sunDirection: [number, number, number];
  sunOffset: [number, number, number];
  sunCastShadow: boolean;
  shadowStrength: number;
  hemiSkyColor: number;
  hemiSkyColorHex: string;
  hemiGroundColor: number;
  hemiGroundColorHex: string;
  hemiIntensity: number;
  skyZenithColor: number;
  skyZenithColorHex: string;
  skyHorizonColor: number;
  skyHorizonColorHex: string;
  skyExponent: number;
  fogColor: number;
  fogColorHex: string;
  fogNear: number;
  fogFar: number;
  exposure: number;
  /** Direct-sunlight transmittance multiplier from cloud cover & weather (1 = clear sky, lower = heavier attenuation). */
  cloudAttenuation: number;
  /** Relative ambient brightness factor compared to clear baseline daylight (1 = clear baseline). */
  ambientFactor: number;
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const UNIX_EPOCH_JD = 2440587.5;
const J2000_JD = 2451545.0;
/** Official NOAA sunrise/sunset zenith angle (90° + 34' refraction + 16' solar semi-diameter). */
const SUNRISE_ZENITH_DEG = 90.833;
const SUNRISE_ZENITH_RAD = SUNRISE_ZENITH_DEG * DEG_TO_RAD;
const SUNRISE_GEOMETRIC_ALT_DEG = 90 - SUNRISE_ZENITH_DEG;
const EARTH_RADIUS_KM = 6371.0;
const AU_KM = 149_597_870.7;
const MOON_MEAN_DISTANCE_KM = 385_000.56;
/** Apparent center altitude (deg) at which the Moon's upper limb clears the horizon. */
const MOON_RISE_APPARENT_ALT_DEG = -0.25;

const BASELINE_SUN_OFFSET: [number, number, number] = [-120, 200, 80];
const BASELINE_SUN_DISTANCE = Math.hypot(
  BASELINE_SUN_OFFSET[0],
  BASELINE_SUN_OFFSET[1],
  BASELINE_SUN_OFFSET[2],
);

/** Exact static daylight values currently used in `client/src/lighting.ts`. */
export const BASELINE_DAYLIGHT_LIGHTING: CampusLightingInfo = {
  mode: "day",
  sunColor: 0xfff1d6,
  sunColorHex: "#fff1d6",
  sunIntensity: 2.4,
  sunDirection: [
    BASELINE_SUN_OFFSET[0] / BASELINE_SUN_DISTANCE,
    BASELINE_SUN_OFFSET[1] / BASELINE_SUN_DISTANCE,
    BASELINE_SUN_OFFSET[2] / BASELINE_SUN_DISTANCE,
  ],
  sunOffset: [...BASELINE_SUN_OFFSET],
  sunCastShadow: true,
  shadowStrength: 1,
  hemiSkyColor: 0xf0f7ff,
  hemiSkyColorHex: "#f0f7ff",
  hemiGroundColor: 0x9b9e84,
  hemiGroundColorHex: "#9b9e84",
  hemiIntensity: 1.45,
  skyZenithColor: 0x67abe7,
  skyZenithColorHex: "#67abe7",
  skyHorizonColor: 0xd5e7f0,
  skyHorizonColorHex: "#d5e7f0",
  skyExponent: 0.65,
  fogColor: 0xd5e7f0,
  fogColorHex: "#d5e7f0",
  fogNear: 150,
  fogFar: 950,
  exposure: 1,
  cloudAttenuation: 1,
  ambientFactor: 1,
};

// ---------------------------------------------------------------------------
// Math & color utilities
// ---------------------------------------------------------------------------

function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function wrapMod(value: number, modulus: number): number {
  return ((value % modulus) + modulus) % modulus;
}

function pad2(n: number): string {
  return String(Math.trunc(n)).padStart(2, "0");
}

function colorToHex(color: number): string {
  return `#${((Math.round(color) >>> 0) & 0xffffff).toString(16).padStart(6, "0")}`;
}

function srgbChannelToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearChannelToSrgb(c: number): number {
  const clamped = clamp(c, 0, 1);
  return clamped <= 0.0031308
    ? clamped * 12.92
    : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
}

function lerpColor(colorA: number, colorB: number, t: number): number {
  const k = clamp(t, 0, 1);
  if (k <= 0) return colorA & 0xffffff;
  if (k >= 1) return colorB & 0xffffff;

  const rA = srgbChannelToLinear(((colorA >> 16) & 0xff) / 255);
  const gA = srgbChannelToLinear(((colorA >> 8) & 0xff) / 255);
  const bA = srgbChannelToLinear((colorA & 0xff) / 255);

  const rB = srgbChannelToLinear(((colorB >> 16) & 0xff) / 255);
  const gB = srgbChannelToLinear(((colorB >> 8) & 0xff) / 255);
  const bB = srgbChannelToLinear((colorB & 0xff) / 255);

  const r = Math.round(linearChannelToSrgb(lerp(rA, rB, k)) * 255);
  const g = Math.round(linearChannelToSrgb(lerp(gA, gB, k)) * 255);
  const b = Math.round(linearChannelToSrgb(lerp(bA, bB, k)) * 255);

  return ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff);
}

function scaleColorBrightness(color: number, factor: number): number {
  const f = Math.max(0, factor);
  const r = Math.round(
    linearChannelToSrgb(srgbChannelToLinear(((color >> 16) & 0xff) / 255) * f) * 255,
  );
  const g = Math.round(
    linearChannelToSrgb(srgbChannelToLinear(((color >> 8) & 0xff) / 255) * f) * 255,
  );
  const b = Math.round(
    linearChannelToSrgb(srgbChannelToLinear((color & 0xff) / 255) * f) * 255,
  );
  return ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff);
}

// ---------------------------------------------------------------------------
// Timezone (America/Toronto) date/time extraction
// ---------------------------------------------------------------------------

interface LocalDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const campusDateTimeFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: CAMPUS_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function getCampusLocalParts(timestampMs: number): LocalDateParts {
  const parts = campusDateTimeFormatter.formatToParts(new Date(timestampMs));
  let year = 1970;
  let month = 1;
  let day = 1;
  let hour = 0;
  let minute = 0;
  let second = 0;

  for (const part of parts) {
    switch (part.type) {
      case "year":
        year = Number.parseInt(part.value, 10);
        break;
      case "month":
        month = Number.parseInt(part.value, 10);
        break;
      case "day":
        day = Number.parseInt(part.value, 10);
        break;
      case "hour":
        hour = Number.parseInt(part.value, 10);
        break;
      case "minute":
        minute = Number.parseInt(part.value, 10);
        break;
      case "second":
        second = Number.parseInt(part.value, 10);
        break;
      default:
        break;
    }
  }

  // Guard against ICU / older runtime quirk where midnight formats as hour "24".
  if (hour === 24) {
    hour = 0;
  }

  return { year, month, day, hour, minute, second };
}

function getCampusUtcOffsetMinutes(timestampMs: number, localParts?: LocalDateParts): number {
  const p = localParts ?? getCampusLocalParts(timestampMs);
  const localAsUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const utcWholeSecondMs = Math.floor(timestampMs / 1000) * 1000;
  const offset = Math.round((localAsUtcMs - utcWholeSecondMs) / MS_PER_MINUTE);
  return offset === 0 ? 0 : offset;
}

function isCampusDst(year: number, utcOffsetMinutes: number): boolean {
  const janOffset = getCampusUtcOffsetMinutes(Date.UTC(year, 0, 1, 12, 0, 0));
  const julOffset = getCampusUtcOffsetMinutes(Date.UTC(year, 6, 1, 12, 0, 0));
  const standardOffset = Math.min(janOffset, julOffset);
  return utcOffsetMinutes > standardOffset;
}

/**
 * Parse an ISO timestamp string, interpreting timezone-less strings
 * (such as Open-Meteo's `"2026-12-31T07:53"` with `timezone=America/Toronto`)
 * in Waterloo local time (`America/Toronto`) rather than the browser's timezone.
 */
export function parseCampusLocalIso(iso: string | null | undefined): number | null {
  if (typeof iso !== "string") return null;
  const trimmed = iso.trim();
  if (!trimmed) return null;

  // If the string already carries an explicit UTC/offset designator, parse directly.
  if (/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed)) {
    const parsed = Date.parse(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }

  const match =
    /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/.exec(trimmed);
  if (!match) return null;

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const hour = match[4] ? Number.parseInt(match[4], 10) : 0;
  const minute = match[5] ? Number.parseInt(match[5], 10) : 0;
  const second = match[6] ? Number.parseInt(match[6], 10) : 0;
  const ms = match[7] ? Number.parseInt(match[7].padEnd(3, "0"), 10) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return null;
  }

  const wallAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  const offset1 = getCampusUtcOffsetMinutes(wallAsUtcMs);
  const guess1 = wallAsUtcMs - offset1 * MS_PER_MINUTE;
  const offset2 = getCampusUtcOffsetMinutes(guess1);
  const resolved = wallAsUtcMs - offset2 * MS_PER_MINUTE;
  return Number.isFinite(resolved) ? resolved : null;
}

// ---------------------------------------------------------------------------
// Solar geometry (NOAA / Jean Meeus algorithm, < 0.05° accuracy)
// ---------------------------------------------------------------------------

interface SolarEphemeris {
  declinationRad: number;
  eqOfTimeMin: number;
  apparentLongRad: number;
  obliqRad: number;
  omegaRad: number;
  distanceKm: number;
}

function computeSolarEphemeris(timestampMs: number): SolarEphemeris {
  const jd = timestampMs / MS_PER_DAY + UNIX_EPOCH_JD;
  const t = (jd - J2000_JD) / 36525.0;

  // Geometric mean longitude (deg) and mean anomaly (deg)
  const l0Deg = wrapMod(280.46646 + t * (36000.76983 + 0.0003032 * t), 360);
  const mDeg = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const mRad = mDeg * DEG_TO_RAD;
  const l0Rad = l0Deg * DEG_TO_RAD;

  // Eccentricity of Earth's orbit
  const ecc = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);

  // Equation of center (deg)
  const eqCenterDeg =
    Math.sin(mRad) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(2 * mRad) * (0.019993 - 0.000101 * t) +
    Math.sin(3 * mRad) * 0.000289;

  // True and apparent longitude (deg)
  const trueLongDeg = l0Deg + eqCenterDeg;
  const omegaRad = (125.04 - 1934.136 * t) * DEG_TO_RAD;
  const apparentLongRad = (trueLongDeg - 0.00569 - 0.00478 * Math.sin(omegaRad)) * DEG_TO_RAD;

  // Earth-Sun distance (km)
  const trueAnomRad = mRad + eqCenterDeg * DEG_TO_RAD;
  const sunDistAu = (1.000001018 * (1 - ecc * ecc)) / (1 + ecc * Math.cos(trueAnomRad));
  const distanceKm = sunDistAu * AU_KM;

  // Mean and corrected obliquity of the ecliptic
  const meanObliqDeg =
    23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - 0.001813 * t))) / 60) / 60;
  const obliqRad = (meanObliqDeg + 0.00256 * Math.cos(omegaRad)) * DEG_TO_RAD;

  // Solar declination (rad)
  const sinDecl = clamp(Math.sin(obliqRad) * Math.sin(apparentLongRad), -1, 1);
  const declinationRad = Math.asin(sinDecl);

  // Equation of time (minutes)
  const tanHalfObliq = Math.tan(obliqRad / 2);
  const y = tanHalfObliq * tanHalfObliq;
  const eqOfTimeRad =
    y * Math.sin(2 * l0Rad) -
    2 * ecc * Math.sin(mRad) +
    4 * ecc * y * Math.sin(mRad) * Math.cos(2 * l0Rad) -
    0.5 * y * y * Math.sin(4 * l0Rad) -
    1.25 * ecc * ecc * Math.sin(2 * mRad);
  const eqOfTimeMin = 4 * eqOfTimeRad * RAD_TO_DEG;

  return { declinationRad, eqOfTimeMin, apparentLongRad, obliqRad, omegaRad, distanceKm };
}

/** NOAA atmospheric refraction correction in degrees for a geometric elevation angle. */
function computeAtmosphericRefractionDeg(geometricAltitudeDeg: number): number {
  if (geometricAltitudeDeg > 85 || geometricAltitudeDeg < -89.5) {
    return 0;
  }
  const e = geometricAltitudeDeg;
  let arcsec: number;
  if (e > 5) {
    const te = Math.tan(e * DEG_TO_RAD);
    arcsec = 58.1 / te - 0.07 / (te * te * te) + 0.000086 / (te * te * te * te * te);
  } else if (e > -0.575) {
    arcsec = 1735 + e * (-518.2 + e * (103.4 + e * (-12.79 + e * 0.711)));
  } else {
    arcsec = -20.774 / Math.tan(e * DEG_TO_RAD);
  }
  return arcsec / 3600;
}

/**
 * Compute solar altitude, compass azimuth, and Three.js campus sun direction vector
 * using the NOAA / Meeus solar position algorithm.
 */
export function computeSolarPosition(
  date: Date,
  latitude: number = CAMPUS_COORDS.latitude,
  longitude: number = CAMPUS_COORDS.longitude,
): SolarPosition {
  const timestampMs = date.getTime();
  if (!Number.isFinite(timestampMs)) {
    throw new RangeError("computeSolarPosition received an invalid Date");
  }

  const { declinationRad, eqOfTimeMin } = computeSolarEphemeris(timestampMs);
  const latRad = latitude * DEG_TO_RAD;
  const sinLat = Math.sin(latRad);
  const cosLat = Math.cos(latRad);
  const sinDecl = Math.sin(declinationRad);
  const cosDecl = Math.cos(declinationRad);

  // True solar time (minutes) and hour angle (deg, negative = morning/East, positive = afternoon/West)
  const utcMinutes = wrapMod(timestampMs, MS_PER_DAY) / MS_PER_MINUTE;
  const trueSolarTimeMin = wrapMod(utcMinutes + eqOfTimeMin + 4 * longitude, 1440);
  const hourAngleDeg = trueSolarTimeMin / 4 - 180;
  const hourAngleRad = hourAngleDeg * DEG_TO_RAD;

  // Geometric solar elevation
  const sinAlt = clamp(sinLat * sinDecl + cosLat * cosDecl * Math.cos(hourAngleRad), -1, 1);
  const geometricAltRad = Math.asin(sinAlt);
  const geometricAltDeg = geometricAltRad * RAD_TO_DEG;

  // Apparent solar elevation with NOAA atmospheric refraction
  const refractionDeg = computeAtmosphericRefractionDeg(geometricAltDeg);
  const altitudeDeg = clamp(geometricAltDeg + refractionDeg, -90, 90);
  const altitudeRad = altitudeDeg * DEG_TO_RAD;

  // Compass azimuth via topocentric East & North components (0° = N, 90° = E, 180° = S, 270° = W)
  const east = -cosDecl * Math.sin(hourAngleRad);
  const north = cosLat * sinDecl - sinLat * cosDecl * Math.cos(hourAngleRad);
  const azimuthRad = wrapMod(Math.atan2(east, north), 2 * Math.PI);
  const azimuthDeg = azimuthRad * RAD_TO_DEG;

  // Three.js campus world vector: +x = East, +y = Up, -z = North
  const cosAlt = Math.cos(altitudeRad);
  const sunDirection: [number, number, number] = [
    cosAlt * Math.sin(azimuthRad),
    Math.sin(altitudeRad),
    -cosAlt * Math.cos(azimuthRad),
  ];

  // Upper limb of the Sun is above the apparent horizon at geometric altitude >= -0.833°
  const isDaylight = geometricAltDeg >= SUNRISE_GEOMETRIC_ALT_DEG;

  return {
    altitudeRad,
    altitudeDeg,
    azimuthRad,
    azimuthDeg,
    isDaylight,
    sunDirection,
  };
}

/**
 * Compute lunar altitude, compass azimuth, Three.js campus moon direction vector,
 * illuminated fraction, and lunar phase using a simplified Jean Meeus (Ch. 47 & 48)
 * geocentric lunar ephemeris with topocentric horizontal parallax and refraction.
 */
export function computeLunarPosition(
  date: Date,
  latitude: number = CAMPUS_COORDS.latitude,
  longitude: number = CAMPUS_COORDS.longitude,
): LunarPosition {
  const timestampMs = date.getTime();
  if (!Number.isFinite(timestampMs)) {
    throw new RangeError("computeLunarPosition received an invalid Date");
  }

  const jd = timestampMs / MS_PER_DAY + UNIX_EPOCH_JD;
  const d = jd - J2000_JD;
  const t = d / 36525.0;
  const t2 = t * t;
  const t3 = t2 * t;
  const t4 = t3 * t;

  // Fundamental lunar & solar orbital arguments (Meeus Ch. 47, deg)
  const lpDeg = wrapMod(
    218.3164477 + 481267.88123421 * t - 0.0015786 * t2 + t3 / 538841 - t4 / 65194000,
    360,
  );
  const dDeg = wrapMod(
    297.8501921 + 445267.1114034 * t - 0.0018819 * t2 + t3 / 545868 - t4 / 113065000,
    360,
  );
  const mDeg = wrapMod(
    357.5291092 + 35999.0502909 * t - 0.0001536 * t2 + t3 / 24490000,
    360,
  );
  const mpDeg = wrapMod(
    134.9633964 + 477198.8675055 * t + 0.0087414 * t2 + t3 / 69699 - t4 / 14712000,
    360,
  );
  const fDeg = wrapMod(
    93.2720950 + 483202.0175233 * t - 0.0036539 * t2 - t3 / 3526000 + t4 / 863310000,
    360,
  );

  const dRad = dDeg * DEG_TO_RAD;
  const mRad = mDeg * DEG_TO_RAD;
  const mpRad = mpDeg * DEG_TO_RAD;
  const fRad = fDeg * DEG_TO_RAD;

  // Eccentricity factor for terms involving Sun's mean anomaly (Meeus eq. 47.6)
  const e = 1 - 0.002516 * t - 0.0000074 * t2;

  // Geocentric ecliptic longitude perturbations (Meeus Table 47.A, deg)
  const deltaLongDeg =
    6.288774 * Math.sin(mpRad) +
    1.274027 * Math.sin(2 * dRad - mpRad) +
    0.658314 * Math.sin(2 * dRad) +
    0.213618 * Math.sin(2 * mpRad) -
    0.185116 * e * Math.sin(mRad) -
    0.114332 * Math.sin(2 * fRad) +
    0.058793 * Math.sin(2 * dRad - 2 * mpRad) +
    0.057066 * e * Math.sin(2 * dRad - mRad - mpRad) +
    0.053322 * Math.sin(2 * dRad + mpRad) +
    0.045758 * e * Math.sin(2 * dRad - mRad) -
    0.040923 * e * Math.sin(mRad - mpRad) -
    0.034720 * Math.sin(dRad) -
    0.030383 * e * Math.sin(mRad + mpRad) +
    0.015327 * Math.sin(2 * dRad - 2 * fRad) -
    0.012528 * Math.sin(mpRad + 2 * fRad) +
    0.010980 * Math.sin(mpRad - 2 * fRad);

  // Geocentric ecliptic latitude perturbations (Meeus Table 47.B, deg)
  const betaDeg =
    5.128122 * Math.sin(fRad) +
    0.280602 * Math.sin(mpRad + fRad) +
    0.277693 * Math.sin(mpRad - fRad) +
    0.173237 * Math.sin(2 * dRad - fRad) +
    0.055413 * Math.sin(2 * dRad - mpRad + fRad) +
    0.046271 * Math.sin(2 * dRad - mpRad - fRad) +
    0.032573 * Math.sin(2 * dRad + fRad) +
    0.017198 * Math.sin(2 * mpRad + fRad);

  // Earth-Moon center-to-center distance Delta (Meeus Table 47.A, km)
  const distanceKm =
    MOON_MEAN_DISTANCE_KM -
    20905.355 * Math.cos(mpRad) -
    3699.111 * Math.cos(2 * dRad - mpRad) -
    2955.968 * Math.cos(2 * dRad) -
    569.925 * Math.cos(2 * mpRad) +
    48.888 * e * Math.cos(mRad) -
    3.149 * Math.cos(2 * fRad) +
    246.158 * Math.cos(2 * dRad - 2 * mpRad) -
    152.138 * e * Math.cos(2 * dRad - mRad - mpRad) -
    170.733 * Math.cos(2 * dRad + mpRad) -
    204.586 * e * Math.cos(2 * dRad - mRad);

  // Reuse solar ephemeris for consistent obliquity, nutation, and solar longitude/distance
  const solarEph = computeSolarEphemeris(timestampMs);
  const nutationLongDeg = -0.00478 * Math.sin(solarEph.omegaRad);
  const lambdaDeg = wrapMod(lpDeg + deltaLongDeg + nutationLongDeg, 360);
  const lambdaRad = lambdaDeg * DEG_TO_RAD;
  const betaRad = betaDeg * DEG_TO_RAD;

  // Ecliptic -> equatorial (RA, Dec)
  const sinLambda = Math.sin(lambdaRad);
  const cosLambda = Math.cos(lambdaRad);
  const sinBeta = Math.sin(betaRad);
  const cosBeta = Math.cos(betaRad);
  const sinObliq = Math.sin(solarEph.obliqRad);
  const cosObliq = Math.cos(solarEph.obliqRad);

  const raRad = wrapMod(
    Math.atan2(sinLambda * cosObliq * cosBeta - sinBeta * sinObliq, cosLambda * cosBeta),
    2 * Math.PI,
  );
  const sinDec = clamp(sinBeta * cosObliq + cosBeta * sinObliq * sinLambda, -1, 1);
  const decRad = Math.asin(sinDec);
  const cosDec = Math.cos(decRad);

  // Greenwich Mean Sidereal Time (Meeus eq. 12.4) -> Local Sidereal Time -> Hour Angle
  const gmstDeg = wrapMod(
    280.46061837 + 360.98564736629 * d + 0.000387933 * t2 - t3 / 38710000,
    360,
  );
  const lstRad = wrapMod(gmstDeg + longitude, 360) * DEG_TO_RAD;
  const hourAngleRad = lstRad - raRad;

  const latRad = latitude * DEG_TO_RAD;
  const sinLat = Math.sin(latRad);
  const cosLat = Math.cos(latRad);

  // Geocentric horizontal coordinates
  const sinAlt = clamp(sinLat * sinDec + cosLat * cosDec * Math.cos(hourAngleRad), -1, 1);
  const geocentricAltRad = Math.asin(sinAlt);

  // Topocentric horizontal parallax + NOAA atmospheric refraction
  const horizontalParallaxRad = Math.asin(clamp(EARTH_RADIUS_KM / distanceKm, -1, 1));
  const topocentricAltRad = geocentricAltRad - horizontalParallaxRad * Math.cos(geocentricAltRad);
  const topocentricAltDeg = topocentricAltRad * RAD_TO_DEG;
  const refractionDeg = computeAtmosphericRefractionDeg(topocentricAltDeg);
  const altitudeDeg = clamp(topocentricAltDeg + refractionDeg, -90, 90);
  const altitudeRad = altitudeDeg * DEG_TO_RAD;

  // Compass azimuth (0° = N, 90° = E, 180° = S, 270° = W)
  const east = -cosDec * Math.sin(hourAngleRad);
  const north = cosLat * sinDec - sinLat * cosDec * Math.cos(hourAngleRad);
  const azimuthRad = wrapMod(Math.atan2(east, north), 2 * Math.PI);
  const azimuthDeg = azimuthRad * RAD_TO_DEG;

  // Three.js campus world vector: +x = East, +y = Up, -z = North
  const cosAlt = Math.cos(altitudeRad);
  const moonDirection: [number, number, number] = [
    cosAlt * Math.sin(azimuthRad),
    Math.sin(altitudeRad),
    -cosAlt * Math.cos(azimuthRad),
  ];

  // Geocentric elongation, selenocentric phase angle, illuminated fraction (Meeus Ch. 48)
  const elongDiffRad = wrapMod(lambdaRad - solarEph.apparentLongRad, 2 * Math.PI);
  const cosElong = clamp(cosBeta * Math.cos(elongDiffRad), -1, 1);
  const elongRad = Math.acos(cosElong);
  const phaseAngleRad = Math.atan2(
    solarEph.distanceKm * Math.sin(elongRad),
    distanceKm - solarEph.distanceKm * cosElong,
  );
  const illumination = clamp((1 + Math.cos(phaseAngleRad)) / 2, 0, 1);

  const rawPhase = elongDiffRad / (2 * Math.PI);
  const phase = rawPhase >= 1 ? 0 : rawPhase;

  const isUp = altitudeDeg >= MOON_RISE_APPARENT_ALT_DEG;

  return {
    altitudeRad,
    altitudeDeg,
    azimuthRad,
    azimuthDeg,
    isUp,
    moonDirection,
    illumination,
    phase,
  };
}

/**
 * Compute sunrise, sunset, and solar noon timestamps (UTC ms) for the
 * local Waterloo (`America/Toronto`) calendar date of `date`.
 */
export function computeSolarEvents(
  date: Date,
  latitude: number = CAMPUS_COORDS.latitude,
  longitude: number = CAMPUS_COORDS.longitude,
): SolarEvents {
  const timestampMs = date.getTime();
  if (!Number.isFinite(timestampMs)) {
    throw new RangeError("computeSolarEvents received an invalid Date");
  }

  const { year, month, day } = getCampusLocalParts(timestampMs);
  const dayUtcMidnightMs = Date.UTC(year, month - 1, day, 0, 0, 0);

  // Refine solar noon (3 iterations converge to < 0.05 s)
  let solarNoonMs = dayUtcMidnightMs + (720 - 4 * longitude) * MS_PER_MINUTE;
  for (let i = 0; i < 3; i++) {
    const { eqOfTimeMin } = computeSolarEphemeris(solarNoonMs);
    const noonMinutesUtc = 720 - 4 * longitude - eqOfTimeMin;
    solarNoonMs = dayUtcMidnightMs + noonMinutesUtc * MS_PER_MINUTE;
  }

  const latRad = latitude * DEG_TO_RAD;
  const sinLat = Math.sin(latRad);
  const cosLat = Math.cos(latRad);
  if (Math.abs(cosLat) < 1e-12) {
    return { sunriseMs: null, sunsetMs: null, solarNoonMs: Math.round(solarNoonMs) };
  }

  const cosZenith = Math.cos(SUNRISE_ZENITH_RAD);
  const computeHourAngleDeg = (declinationRad: number): number | null => {
    const denom = cosLat * Math.cos(declinationRad);
    if (Math.abs(denom) < 1e-12) return null;
    const cosH = (cosZenith - sinLat * Math.sin(declinationRad)) / denom;
    if (cosH > 1 || cosH < -1) return null;
    return Math.acos(cosH) * RAD_TO_DEG;
  };

  const noonEph = computeSolarEphemeris(solarNoonMs);
  const initialHaDeg = computeHourAngleDeg(noonEph.declinationRad);
  if (initialHaDeg === null) {
    return { sunriseMs: null, sunsetMs: null, solarNoonMs: Math.round(solarNoonMs) };
  }

  const solveEvent = (direction: -1 | 1): number | null => {
    let eventMs = solarNoonMs + direction * initialHaDeg * 4 * MS_PER_MINUTE;
    for (let i = 0; i < 3; i++) {
      const { declinationRad, eqOfTimeMin } = computeSolarEphemeris(eventMs);
      const haDeg = computeHourAngleDeg(declinationRad);
      if (haDeg === null) return null;
      const minutesUtc = 720 + direction * 4 * haDeg - 4 * longitude - eqOfTimeMin;
      eventMs = dayUtcMidnightMs + minutesUtc * MS_PER_MINUTE;
    }
    return Math.round(eventMs);
  };

  return {
    sunriseMs: solveEvent(-1),
    sunsetMs: solveEvent(1),
    solarNoonMs: Math.round(solarNoonMs),
  };
}

// ---------------------------------------------------------------------------
// Campus local time & day phase
// ---------------------------------------------------------------------------

function isFiniteTimestamp(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function classifyDayPhase(
  timestampMs: number,
  altitudeDeg: number,
  sunriseMs: number | null,
  sunsetMs: number | null,
  solarNoonMs: number | null,
  daylightProgress: number | null,
  localHourDecimal: number,
): DayPhase {
  const isBeforeNoon =
    solarNoonMs !== null ? timestampMs < solarNoonMs : localHourDecimal < 12;

  if (sunriseMs !== null && sunsetMs !== null && sunsetMs > sunriseMs) {
    if (timestampMs < sunriseMs) {
      if (altitudeDeg < -12) return "night";
      if (altitudeDeg < -6) return "twilight";
      return "dawn";
    }
    if (timestampMs > sunsetMs) {
      if (altitudeDeg < -12) return "night";
      if (altitudeDeg < -6) return "twilight";
      return "dusk";
    }

    const p = daylightProgress ?? clamp((timestampMs - sunriseMs) / (sunsetMs - sunriseMs), 0, 1);
    if (isBeforeNoon) {
      if (altitudeDeg < 3) return "dawn";
      if (p < 0.38) return "morning";
      return "midday";
    }
    if (altitudeDeg <= 10 && p >= 0.78) return "golden-hour";
    if (p <= 0.62) return "midday";
    return "afternoon";
  }

  // Fallback classification when sunrise/sunset are absent
  if (altitudeDeg < -12) return "night";
  if (altitudeDeg < -6) return "twilight";
  if (altitudeDeg < 0) return isBeforeNoon ? "dawn" : "dusk";
  if (isBeforeNoon) {
    if (altitudeDeg < 3) return "dawn";
    return localHourDecimal < 11 ? "morning" : "midday";
  }
  if (altitudeDeg <= 10) return "golden-hour";
  return localHourDecimal <= 14 ? "midday" : "afternoon";
}

/**
 * Compute structured University of Waterloo (`America/Toronto`) time info,
 * DST status, solar event timestamps, daylight progress, and day phase.
 */
export function computeCampusTime(
  date: Date = new Date(),
  eventsOverride?: SolarEventsOverride | null,
): CampusTimeInfo {
  const timestampMs = date.getTime();
  if (!Number.isFinite(timestampMs)) {
    throw new RangeError("computeCampusTime received an invalid Date");
  }

  const parts = getCampusLocalParts(timestampMs);
  const { year, month, day, hour, minute, second } = parts;
  const utcOffsetMinutes = getCampusUtcOffsetMinutes(timestampMs, parts);
  const isDaylightSaving = isCampusDst(year, utcOffsetMinutes);

  const localDate = `${String(year).padStart(4, "0")}-${pad2(month)}-${pad2(day)}`;
  const localTime24 = `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`;
  const period = hour >= 12 ? "PM" : "AM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  const localTime12 = `${hour12}:${pad2(minute)} ${period}`;
  const localHourDecimal = hour + minute / 60 + second / 3600;

  const dayOfYear =
    Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 1)) / MS_PER_DAY) + 1;

  const hasSunriseOverride = isFiniteTimestamp(eventsOverride?.sunriseMs);
  const hasSunsetOverride = isFiniteTimestamp(eventsOverride?.sunsetMs);
  const hasNoonOverride = isFiniteTimestamp(eventsOverride?.solarNoonMs);

  const computedEvents =
    hasSunriseOverride && hasSunsetOverride && hasNoonOverride
      ? null
      : computeSolarEvents(date, CAMPUS_COORDS.latitude, CAMPUS_COORDS.longitude);

  const sunriseMs = hasSunriseOverride
    ? Math.round(eventsOverride!.sunriseMs as number)
    : computedEvents!.sunriseMs;
  const sunsetMs = hasSunsetOverride
    ? Math.round(eventsOverride!.sunsetMs as number)
    : computedEvents!.sunsetMs;
  const solarNoonMs = hasNoonOverride
    ? Math.round(eventsOverride!.solarNoonMs as number)
    : computedEvents!.solarNoonMs;

  let daylightProgress: number | null = null;
  if (
    sunriseMs !== null &&
    sunsetMs !== null &&
    sunsetMs > sunriseMs &&
    timestampMs >= sunriseMs &&
    timestampMs <= sunsetMs
  ) {
    daylightProgress = clamp((timestampMs - sunriseMs) / (sunsetMs - sunriseMs), 0, 1);
  }

  const solar = computeSolarPosition(date, CAMPUS_COORDS.latitude, CAMPUS_COORDS.longitude);
  const phase = classifyDayPhase(
    timestampMs,
    solar.altitudeDeg,
    sunriseMs,
    sunsetMs,
    solarNoonMs,
    daylightProgress,
    localHourDecimal,
  );

  return {
    timestampMs,
    isoUtc: new Date(timestampMs).toISOString(),
    timeZone: CAMPUS_TIMEZONE,
    localDate,
    localTime24,
    localTime12,
    year,
    month,
    day,
    hour,
    minute,
    second,
    localHourDecimal,
    dayOfYear,
    utcOffsetMinutes,
    isDaylightSaving,
    sunriseMs,
    sunsetMs,
    solarNoonMs,
    daylightProgress,
    phase,
  };
}

// ---------------------------------------------------------------------------
// Derived 3D campus lighting parameters
// ---------------------------------------------------------------------------

interface LightingKeyframes {
  sunColor: number;
  sunIntensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  skyZenithColor: number;
  skyHorizonColor: number;
  skyExponent: number;
  fogColor: number;
  fogNear: number;
  fogFar: number;
  exposure: number;
}

const NIGHT_LIGHTING: LightingKeyframes = {
  sunColor: 0x9cb8e6,
  sunIntensity: 0.22,
  hemiSkyColor: 0x3a527a,
  hemiGroundColor: 0x232b38,
  hemiIntensity: 0.72,
  skyZenithColor: 0x081020,
  skyHorizonColor: 0x162238,
  skyExponent: 0.8,
  fogColor: 0x141e30,
  fogNear: 130,
  fogFar: 760,
  exposure: 0.94,
};

const TWILIGHT_LIGHTING: LightingKeyframes = {
  sunColor: 0xff8f52,
  sunIntensity: 0.35,
  hemiSkyColor: 0x4d5d85,
  hemiGroundColor: 0x3b383a,
  hemiIntensity: 0.62,
  skyZenithColor: 0x1e3560,
  skyHorizonColor: 0x9c655c,
  skyExponent: 0.72,
  fogColor: 0x6c5862,
  fogNear: 140,
  fogFar: 820,
  exposure: 0.94,
};

const GOLDEN_HOUR_LIGHTING: LightingKeyframes = {
  sunColor: 0xffb970,
  sunIntensity: 1.65,
  hemiSkyColor: 0xd8c9be,
  hemiGroundColor: 0x7d725c,
  hemiIntensity: 1.05,
  skyZenithColor: 0x4c7db8,
  skyHorizonColor: 0xf0c294,
  skyExponent: 0.62,
  fogColor: 0xe3bfa0,
  fogNear: 145,
  fogFar: 880,
  exposure: 0.98,
};

const CLEAR_DAY_LIGHTING: LightingKeyframes = {
  sunColor: BASELINE_DAYLIGHT_LIGHTING.sunColor,
  sunIntensity: BASELINE_DAYLIGHT_LIGHTING.sunIntensity,
  hemiSkyColor: BASELINE_DAYLIGHT_LIGHTING.hemiSkyColor,
  hemiGroundColor: BASELINE_DAYLIGHT_LIGHTING.hemiGroundColor,
  hemiIntensity: BASELINE_DAYLIGHT_LIGHTING.hemiIntensity,
  skyZenithColor: BASELINE_DAYLIGHT_LIGHTING.skyZenithColor,
  skyHorizonColor: BASELINE_DAYLIGHT_LIGHTING.skyHorizonColor,
  skyExponent: BASELINE_DAYLIGHT_LIGHTING.skyExponent,
  fogColor: BASELINE_DAYLIGHT_LIGHTING.fogColor,
  fogNear: BASELINE_DAYLIGHT_LIGHTING.fogNear,
  fogFar: BASELINE_DAYLIGHT_LIGHTING.fogFar,
  exposure: BASELINE_DAYLIGHT_LIGHTING.exposure,
};

function lerpKeyframes(a: LightingKeyframes, b: LightingKeyframes, t: number): LightingKeyframes {
  const k = clamp(t, 0, 1);
  if (k <= 0) return { ...a };
  if (k >= 1) return { ...b };
  return {
    sunColor: lerpColor(a.sunColor, b.sunColor, k),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, k),
    hemiSkyColor: lerpColor(a.hemiSkyColor, b.hemiSkyColor, k),
    hemiGroundColor: lerpColor(a.hemiGroundColor, b.hemiGroundColor, k),
    hemiIntensity: lerp(a.hemiIntensity, b.hemiIntensity, k),
    skyZenithColor: lerpColor(a.skyZenithColor, b.skyZenithColor, k),
    skyHorizonColor: lerpColor(a.skyHorizonColor, b.skyHorizonColor, k),
    skyExponent: lerp(a.skyExponent, b.skyExponent, k),
    fogColor: lerpColor(a.fogColor, b.fogColor, k),
    fogNear: lerp(a.fogNear, b.fogNear, k),
    fogFar: lerp(a.fogFar, b.fogFar, k),
    exposure: lerp(a.exposure, b.exposure, k),
  };
}

interface WeatherModifiers {
  cloudFraction: number;
  cloudAttenuation: number;
  skyOvercastBlend: number;
  hemiScale: number;
  fogNearScale: number;
  fogFarScale: number;
  overcastBrightness: number;
  overcastZenithDay: number;
  overcastHorizonDay: number;
  overcastFogDay: number;
  overcastHemiSkyDay: number;
  overcastHemiGroundDay: number;
  exposureDelta: number;
}

function defaultCloudFractionForCondition(condition: string): number {
  switch (condition) {
    case "clear":
      return 0;
    case "partly-cloudy":
      return 0.45;
    case "overcast":
      return 0.9;
    case "fog":
      return 0.85;
    case "drizzle":
      return 0.85;
    case "rain":
    case "freezing-rain":
      return 0.92;
    case "snow":
      return 0.9;
    case "thunderstorm":
      return 0.98;
    default:
      return 0;
  }
}

function resolveWeatherModifiers(weather?: LightingWeatherInput | null): WeatherModifiers {
  const condition = (weather?.condition ?? "").trim().toLowerCase();
  const hasCloudPct =
    typeof weather?.cloudCoverPct === "number" && Number.isFinite(weather.cloudCoverPct);
  const precipMm =
    typeof weather?.precipitationMm === "number" && Number.isFinite(weather.precipitationMm)
      ? Math.max(0, weather.precipitationMm)
      : 0;
  const snowfallCm =
    typeof weather?.snowfallCm === "number" && Number.isFinite(weather.snowfallCm)
      ? Math.max(0, weather.snowfallCm)
      : 0;

  let cloudFraction = hasCloudPct
    ? clamp((weather!.cloudCoverPct as number) / 100, 0, 1)
    : defaultCloudFractionForCondition(condition);

  // If severe weather is active without cloudCoverPct, ensure clouds reflect it;
  // if precipitation is present, nudge cloud cover smoothly.
  if (!hasCloudPct && (precipMm > 0 || snowfallCm > 0)) {
    cloudFraction = Math.max(cloudFraction, 0.8);
  }

  // Kasten-Czeplak-inspired clear-sky transmittance curve: 1.0 at clear -> 0.32 at 100% cloud
  let cloudAttenuation = 1 - 0.68 * Math.pow(cloudFraction, 1.6);
  let skyOvercastBlend = Math.pow(cloudFraction, 1.15) * 0.82;
  let hemiScale = 1 - 0.24 * cloudFraction;
  let fogNearScale = 1 - 0.2 * cloudFraction;
  let fogFarScale = 1 - 0.24 * cloudFraction;
  let overcastBrightness = 1;
  let overcastZenithDay = 0x8b99a8;
  let overcastHorizonDay = 0xbfc9d2;
  let overcastFogDay = 0xc1cbd3;
  let overcastHemiSkyDay = 0xc9d3dd;
  let overcastHemiGroundDay = 0x7e8376;
  let exposureDelta = -0.02 * cloudFraction;

  if (condition === "fog" || condition.includes("fog") || condition.includes("mist")) {
    cloudAttenuation *= 0.6;
    skyOvercastBlend = Math.max(skyOvercastBlend, 0.92);
    hemiScale *= 0.92;
    fogNearScale = Math.min(fogNearScale, 0.18);
    fogFarScale = Math.min(fogFarScale, 0.22);
    overcastZenithDay = 0xb8c2ca;
    overcastHorizonDay = 0xd2dadf;
    overcastFogDay = 0xcfd7dc;
    overcastHemiSkyDay = 0xd3dbe0;
  } else if (condition === "thunderstorm" || condition.includes("thunder") || condition.includes("storm")) {
    cloudAttenuation *= 0.42;
    skyOvercastBlend = Math.max(skyOvercastBlend, 0.95);
    hemiScale *= 0.68;
    fogNearScale = Math.min(fogNearScale, 0.38);
    fogFarScale = Math.min(fogFarScale, 0.36);
    overcastBrightness = 0.68;
    overcastZenithDay = 0x4b5766;
    overcastHorizonDay = 0x76828f;
    overcastFogDay = 0x727e8a;
    overcastHemiSkyDay = 0x8694a3;
    overcastHemiGroundDay = 0x5c6058;
    exposureDelta = -0.06;
  } else if (condition === "snow" || condition.includes("snow")) {
    cloudAttenuation *= 0.7;
    skyOvercastBlend = Math.max(skyOvercastBlend, 0.88);
    // Snow reflects sky light upward, keeping ambient bright and crisp
    hemiScale = clamp(hemiScale * 1.06, 0.65, 1.05);
    fogNearScale = Math.min(fogNearScale, 0.42);
    fogFarScale = Math.min(fogFarScale, 0.38);
    overcastZenithDay = 0xa9b6c4;
    overcastHorizonDay = 0xd2dce6;
    overcastFogDay = 0xd6dfe8;
    overcastHemiSkyDay = 0xdbe4ed;
    overcastHemiGroundDay = 0xb8c0c4;
    exposureDelta = 0.02;
  } else if (
    condition === "rain" ||
    condition === "freezing-rain" ||
    condition.includes("rain") ||
    condition.includes("shower")
  ) {
    cloudAttenuation *= 0.65;
    skyOvercastBlend = Math.max(skyOvercastBlend, 0.88);
    hemiScale *= 0.84;
    fogNearScale = Math.min(fogNearScale, 0.52);
    fogFarScale = Math.min(fogFarScale, 0.48);
    overcastBrightness = 0.86;
    overcastZenithDay = 0x6b7887;
    overcastHorizonDay = 0x9aa6b2;
    overcastFogDay = 0x98a4af;
    overcastHemiSkyDay = 0xa8b5c2;
    overcastHemiGroundDay = 0x6d7269;
    exposureDelta = -0.04;
  } else if (condition === "drizzle" || condition.includes("drizzle")) {
    cloudAttenuation *= 0.78;
    skyOvercastBlend = Math.max(skyOvercastBlend, 0.82);
    hemiScale *= 0.9;
    fogNearScale = Math.min(fogNearScale, 0.65);
    fogFarScale = Math.min(fogFarScale, 0.6);
    overcastBrightness = 0.92;
    overcastZenithDay = 0x7e8c9a;
    overcastHorizonDay = 0xb0bac4;
    overcastFogDay = 0xb0bac3;
  } else if (condition === "overcast") {
    skyOvercastBlend = Math.max(skyOvercastBlend, 0.82);
  }

  // Additional visibility/sun attenuation from active precipitation rate
  if (precipMm > 0) {
    const precipFactor = clamp(1 - precipMm * 0.03, 0.75, 1);
    cloudAttenuation *= precipFactor;
    fogNearScale *= clamp(1 - precipMm * 0.025, 0.65, 1);
    fogFarScale *= clamp(1 - precipMm * 0.03, 0.6, 1);
  }
  if (snowfallCm > 0) {
    const snowFactor = clamp(1 - snowfallCm * 0.05, 0.78, 1);
    cloudAttenuation *= snowFactor;
    fogNearScale *= clamp(1 - snowfallCm * 0.05, 0.55, 1);
    fogFarScale *= clamp(1 - snowfallCm * 0.06, 0.5, 1);
  }

  return {
    cloudFraction,
    cloudAttenuation: clamp(cloudAttenuation, 0.1, 1),
    skyOvercastBlend: clamp(skyOvercastBlend, 0, 1),
    hemiScale: clamp(hemiScale, 0.45, 1.05),
    fogNearScale: clamp(fogNearScale, 0.12, 1),
    fogFarScale: clamp(fogFarScale, 0.16, 1),
    overcastBrightness,
    overcastZenithDay,
    overcastHorizonDay,
    overcastFogDay,
    overcastHemiSkyDay,
    overcastHemiGroundDay,
    exposureDelta,
  };
}

function computeClampedLightDirection(
  direction: [number, number, number],
  altitudeDeg: number,
): [number, number, number] {
  const [dx, dy, dz] = direction;
  const horizLen = Math.hypot(dx, dz);

  // Keep directional light positioned above the horizon during twilight/night
  // so it never illuminates terrain or buildings from underground.
  const lowFloorY = lerp(0.45, 0.18, smoothstep(-12, 0, altitudeDeg));
  const minOffsetY = lerp(lowFloorY, 0.14, smoothstep(0, 8, altitudeDeg));

  let ux = dx;
  let uy = dy;
  let uz = dz;

  if (uy < minOffsetY) {
    uy = minOffsetY;
    const targetHoriz = Math.sqrt(Math.max(0, 1 - uy * uy));
    if (horizLen > 1e-6) {
      ux = (dx / horizLen) * targetHoriz;
      uz = (dz / horizLen) * targetHoriz;
    } else {
      const baseHoriz = Math.hypot(BASELINE_SUN_OFFSET[0], BASELINE_SUN_OFFSET[2]);
      ux = (BASELINE_SUN_OFFSET[0] / baseHoriz) * targetHoriz;
      uz = (BASELINE_SUN_OFFSET[2] / baseHoriz) * targetHoriz;
    }
  } else {
    const norm = Math.hypot(ux, uy, uz);
    if (norm > 1e-6) {
      ux /= norm;
      uy /= norm;
      uz /= norm;
    }
  }

  return [ux, uy, uz];
}

function computeSunOffset(
  solar: SolarPosition,
  lunar?: LunarPosition | null,
  moonDirBlend = 0,
): [number, number, number] {
  const sunDirClamped = computeClampedLightDirection(solar.sunDirection, solar.altitudeDeg);
  const k = clamp(moonDirBlend, 0, 1);

  let ux = sunDirClamped[0];
  let uy = sunDirClamped[1];
  let uz = sunDirClamped[2];

  if (lunar && k > 0) {
    const moonDirClamped = computeClampedLightDirection(lunar.moonDirection, lunar.altitudeDeg);
    ux = lerp(sunDirClamped[0], moonDirClamped[0], k);
    uy = lerp(sunDirClamped[1], moonDirClamped[1], k);
    uz = lerp(sunDirClamped[2], moonDirClamped[2], k);
    const norm = Math.hypot(ux, uy, uz);
    if (norm > 1e-6) {
      ux /= norm;
      uy /= norm;
      uz /= norm;
    }
  }

  return [
    ux * BASELINE_SUN_DISTANCE,
    uy * BASELINE_SUN_DISTANCE,
    uz * BASELINE_SUN_DISTANCE,
  ];
}

/**
 * Derive smooth 3D lighting, sky dome, fog, and shadow parameters for
 * University of Waterloo given campus time, solar geometry, weather, and optional lunar geometry.
 */
export function computeCampusLighting(
  _time: CampusTimeInfo,
  solar: SolarPosition,
  weather?: LightingWeatherInput | null,
  lunar?: LunarPosition | null,
): CampusLightingInfo {
  const altDeg = solar.altitudeDeg;

  // Determine high-level lighting mode
  const mode: CampusLightingInfo["mode"] = solar.isDaylight
    ? "day"
    : altDeg >= -12
      ? "twilight"
      : "night";

  // Smoothly interpolate clear-sky lighting keyframes across solar altitude
  let base: LightingKeyframes;
  if (altDeg <= -12) {
    base = { ...NIGHT_LIGHTING };
  } else if (altDeg < -4) {
    base = lerpKeyframes(NIGHT_LIGHTING, TWILIGHT_LIGHTING, smoothstep(-12, -4, altDeg));
  } else if (altDeg < 4) {
    base = lerpKeyframes(TWILIGHT_LIGHTING, GOLDEN_HOUR_LIGHTING, smoothstep(-4, 4, altDeg));
  } else if (altDeg < 25) {
    base = lerpKeyframes(GOLDEN_HOUR_LIGHTING, CLEAR_DAY_LIGHTING, smoothstep(4, 25, altDeg));
  } else {
    base = { ...CLEAR_DAY_LIGHTING };
  }

  const w = resolveWeatherModifiers(weather);

  // Scale overcast target palette with solar elevation so overcast nights stay dark
  const dayBright = smoothstep(-10, 14, altDeg);
  const overcastZenith = scaleColorBrightness(
    lerpColor(0x101620, w.overcastZenithDay, dayBright),
    lerp(1, w.overcastBrightness, dayBright),
  );
  const overcastHorizon = scaleColorBrightness(
    lerpColor(0x1c2430, w.overcastHorizonDay, dayBright),
    lerp(1, w.overcastBrightness, dayBright),
  );
  const overcastFog = scaleColorBrightness(
    lerpColor(0x1a222e, w.overcastFogDay, dayBright),
    lerp(1, w.overcastBrightness, dayBright),
  );
  const overcastHemiSky = scaleColorBrightness(
    lerpColor(0x323e52, w.overcastHemiSkyDay, dayBright),
    lerp(1, w.overcastBrightness, dayBright),
  );
  const overcastHemiGround = scaleColorBrightness(
    lerpColor(0x1f2530, w.overcastHemiGroundDay, dayBright),
    lerp(1, w.overcastBrightness, dayBright),
  );
  const overcastSun = lerpColor(0x8ba0bc, 0xe2e8ee, dayBright);

  // At night (solar < -4°), smoothly hand off the directional light from sun to moon
  // during the dim nautical-twilight trough (-7°..-9.5°) so light never visibly jumps.
  const moonDirReady = lunar && lunar.altitudeDeg > -2 ? smoothstep(-2, 0.5, lunar.altitudeDeg) : 0;
  const moonDirBlend =
    lunar && altDeg < -4 && moonDirReady > 0
      ? smoothstep(-7, -9.5, altDeg) * moonDirReady
      : 0;

  const baseSunColor =
    moonDirBlend > 0
      ? lerpColor(base.sunColor, NIGHT_LIGHTING.sunColor, moonDirBlend)
      : base.sunColor;

  const sunColor = lerpColor(baseSunColor, overcastSun, w.skyOvercastBlend * 0.65);
  const hemiSkyColor = lerpColor(base.hemiSkyColor, overcastHemiSky, w.skyOvercastBlend * 0.85);
  const hemiGroundColor = lerpColor(
    base.hemiGroundColor,
    overcastHemiGround,
    w.skyOvercastBlend * 0.75,
  );
  const skyZenithColor = lerpColor(base.skyZenithColor, overcastZenith, w.skyOvercastBlend);
  const skyHorizonColor = lerpColor(base.skyHorizonColor, overcastHorizon, w.skyOvercastBlend);
  const fogColor = lerpColor(base.fogColor, overcastFog, w.skyOvercastBlend);

  const skyExponent = lerp(base.skyExponent, 0.52, w.skyOvercastBlend * 0.65);

  // Direct light attenuates strongly under clouds during day, softly for ambient night fill
  const nightDirectAttenuation = 0.45 + 0.55 * w.cloudAttenuation;
  const directAttenuation = lerp(nightDirectAttenuation, w.cloudAttenuation, dayBright);
  let sunIntensity = base.sunIntensity * directAttenuation;
  let nightHemiMod = 1;

  if (lunar && altDeg < -4) {
    // Fade residual solar twilight out before the directional handoff, then ramp
    // moonlight modulated by lunar illumination (0.08 at new/down .. 0.42 at clear full).
    const moonAltFactor = smoothstep(-2, 6, lunar.altitudeDeg);
    const lunarIllum = clamp(lunar.illumination, 0, 1);
    const moonSkyBoost = lunarIllum * moonAltFactor * w.cloudAttenuation;
    const nightBaseIntensity = 0.08 * nightDirectAttenuation;
    const moonlightIntensity = 0.34 * moonSkyBoost;

    const twilightResidual = 1 - smoothstep(-4, -8.5, altDeg);
    const moonRampIn = smoothstep(-7.5, -12, altDeg);
    const sunTwilightExcess = Math.max(
      0,
      TWILIGHT_LIGHTING.sunIntensity * directAttenuation - nightBaseIntensity,
    );

    sunIntensity =
      nightBaseIntensity + sunTwilightExcess * twilightResidual + moonlightIntensity * moonRampIn;

    // Gently modulate night hemisphere fill with moonlight (~0.65 new/down .. ~0.85 clear full)
    const nightWeight = smoothstep(-4, -12, altDeg);
    nightHemiMod = lerp(1, lerp(0.9, 1.18, moonSkyBoost), nightWeight);
  }

  const hemiIntensity =
    base.hemiIntensity * lerp(0.88 + 0.12 * w.hemiScale, w.hemiScale, dayBright) * nightHemiMod;

  const fogNear = Math.max(15, Math.round(base.fogNear * w.fogNearScale));
  const fogFar = Math.max(fogNear + 80, Math.round(base.fogFar * w.fogFarScale));

  const exposure = clamp(base.exposure + w.exposureDelta * dayBright, 0.82, 1.08);

  // Crisp shadows require both sufficient sun elevation and unblocked direct sunlight
  const altShadowFactor = smoothstep(-1, 10, altDeg);
  const weatherShadowFactor = smoothstep(0.18, 0.85, w.cloudAttenuation);
  const shadowStrength = clamp(altShadowFactor * weatherShadowFactor, 0, 1);
  const sunCastShadow = shadowStrength >= 0.08 && solar.altitudeDeg > -1;

  const ambientFactor = clamp(hemiIntensity / BASELINE_DAYLIGHT_LIGHTING.hemiIntensity, 0.1, 1.05);

  const sunDirection: [number, number, number] = [
    solar.sunDirection[0],
    solar.sunDirection[1],
    solar.sunDirection[2],
  ];
  const sunOffset = computeSunOffset(solar, lunar, moonDirBlend);

  return {
    mode,
    sunColor,
    sunColorHex: colorToHex(sunColor),
    sunIntensity,
    sunDirection,
    sunOffset,
    sunCastShadow,
    shadowStrength,
    hemiSkyColor,
    hemiSkyColorHex: colorToHex(hemiSkyColor),
    hemiGroundColor,
    hemiGroundColorHex: colorToHex(hemiGroundColor),
    hemiIntensity,
    skyZenithColor,
    skyZenithColorHex: colorToHex(skyZenithColor),
    skyHorizonColor,
    skyHorizonColorHex: colorToHex(skyHorizonColor),
    skyExponent,
    fogColor,
    fogColorHex: colorToHex(fogColor),
    fogNear,
    fogFar,
    exposure,
    cloudAttenuation: w.cloudAttenuation,
    ambientFactor,
  };
}
