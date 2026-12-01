/**
 * Where the sun is over a Kerala village at a clock time (IST) on a day of
 * the year, and how much sunlight reaches the ground. Kerala lies about
 * 8–12° north, inside the tropics: the sun passes almost overhead at noon,
 * north of the zenith in June and south of it in December, and days are
 * close to twelve hours all year. Standard solar formulas (Cooper's
 * declination, the equation of time, Kasten–Young air mass, Meinel's clear
 * sky); good to a degree or two, enough for light, shade and heat.
 * World axes as in the village: east is +x, up is +y, north is −z.
 */

export const KERALA = {
  /** Kochi, mid-Kerala (degrees north and east). */
  latitude: 9.9,
  longitude: 76.3,
  /** IST is set by 82.5° east, so Kerala's sun runs about 25 minutes behind the clock. */
  meridian: 82.5,
} as const;

export interface Place {
  latitude: number;
  longitude: number;
  meridian: number;
}

const RAD = Math.PI / 180;

/** The sun's declination (degrees) on a day of the year (1 = 1 January). */
export function declination(day: number): number {
  return 23.44 * Math.sin((2 * Math.PI * (284 + day)) / 365);
}

/** Minutes the sundial runs ahead of mean solar time on a day of the year. */
export function equationOfTime(day: number): number {
  const b = (2 * Math.PI * (day - 81)) / 364;
  return 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
}

/** Local solar time (hours) at a clock time. */
export function solarTime(
  clock: number,
  day: number,
  place: Place = KERALA,
): number {
  return (
    clock + (4 * (place.longitude - place.meridian) + equationOfTime(day)) / 60
  );
}

export interface SunPosition {
  /** Degrees above the horizon (negative at night). */
  elevation: number;
  /** Degrees clockwise from north. */
  azimuth: number;
  /** Unit vector toward the sun in world axes (east +x, up +y, north −z). */
  direction: { x: number; y: number; z: number };
}

export function sunPosition(
  clock: number,
  day: number,
  place: Place = KERALA,
): SunPosition {
  const latitude = place.latitude * RAD;
  const tilt = declination(day) * RAD;
  const hourAngle = 15 * (solarTime(clock, day, place) - 12) * RAD;
  const east = -Math.cos(tilt) * Math.sin(hourAngle);
  const north =
    Math.sin(tilt) * Math.cos(latitude) -
    Math.cos(tilt) * Math.sin(latitude) * Math.cos(hourAngle);
  const up =
    Math.sin(tilt) * Math.sin(latitude) +
    Math.cos(tilt) * Math.cos(latitude) * Math.cos(hourAngle);
  const azimuth = (Math.atan2(east, north) / RAD + 360) % 360;
  return {
    elevation: Math.asin(Math.max(-1, Math.min(1, up))) / RAD,
    azimuth,
    direction: { x: east, y: up, z: -north },
  };
}

/** Sunrise and sunset by the clock (hours, IST), with the usual 0.83° for refraction and the sun's disc. */
export function daylightHours(
  day: number,
  place: Place = KERALA,
): { sunrise: number; sunset: number; length: number } {
  const latitude = place.latitude * RAD;
  const tilt = declination(day) * RAD;
  const cosine =
    (Math.sin(-0.833 * RAD) - Math.sin(latitude) * Math.sin(tilt)) /
    (Math.cos(latitude) * Math.cos(tilt));
  const half = Math.acos(Math.max(-1, Math.min(1, cosine))) / RAD / 15;
  const noon = 12 - (solarTime(12, day, place) - 12);
  return { sunrise: noon - half, sunset: noon + half, length: 2 * half };
}

/** Relative path length of sunlight through the air (1 overhead). */
export function airMass(elevation: number): number {
  if (elevation <= 0) return Infinity;
  return (
    1 / (Math.sin(elevation * RAD) + 0.50572 * (elevation + 6.07995) ** -1.6364)
  );
}

/**
 * Sunlight on flat ground (W/m²) at a sun elevation: direct beam through a
 * clear sky plus about a tenth again as skylight; clouds cut it (cover 0–1,
 * Kasten–Czeplak). Overhead and clear, about 1000 W/m².
 */
export function sunlightOnGround(elevation: number, cloud = 0): number {
  if (elevation <= 0) return 0;
  const beam = 1353 * 0.7 ** (airMass(elevation) ** 0.678);
  const cover = Math.min(1, Math.max(0, cloud));
  return beam * Math.sin(elevation * RAD) * 1.1 * (1 - 0.75 * cover ** 3.4);
}

/** How long a shadow a thing `height` tall casts on flat ground (m); Infinity with the sun down. */
export function shadowLength(height: number, elevation: number): number {
  if (elevation <= 0) return Infinity;
  return height / Math.tan(elevation * RAD);
}

/** The middle day of each month (1 January = 1), for month pickers. */
export const MID_MONTH = [
  15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349,
] as const;
