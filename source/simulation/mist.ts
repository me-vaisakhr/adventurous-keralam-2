import { airTemperature } from './heat.js';
import { saturation } from './smoke.js';
import { sunlightOnGround, sunPosition } from './sun.js';

/**
 * Mist and fog over a Kerala village: on a clear, still night the ground
 * loses heat to the sky and chills the air just above it; when that air
 * cools to its dew point, water condenses on the grass as dew and in the
 * air as mist, thickest in low paddy fields and over water just before
 * dawn, and gone an hour or two after sunrise as the sun warms the ground.
 * Wind stirs warmer air down and stops it forming; cloud keeps the night
 * warm. Over a pond warmer than the cold air, steam fog rises off the
 * water. Visibility comes from the fog's water content (Kunkel's
 * extinction). Mist is fog thin enough to see a kilometre through. The
 * Magnus dew point and Koschmieder visibility are standard; the cooling and
 * water amounts are rounded (unverified).
 */

/** The dew point (°C) of air at a temperature (°C) and relative humidity (0–1), Magnus. */
export function dewPoint(celsius: number, humidity: number): number {
  const rh = Math.min(1, Math.max(0.01, humidity));
  const a = 17.27;
  const b = 237.7;
  const gamma = (a * celsius) / (b + celsius) + Math.log(rh);
  return (b * gamma) / (a - gamma);
}

/** Relative humidity (0–1) of air holding the vapour of `dew` °C dew point at `celsius`. */
export const humidityAt = (celsius: number, dew: number) =>
  Math.min(1, saturation(dew) / saturation(celsius));

/** Visibility (m) through fog holding `lwc` grams of liquid water per cubic metre (Kunkel; Koschmieder's 2% contrast). */
export function visibility(lwc: number): number {
  if (lwc <= 0) return Infinity;
  const extinction = 144.7 * lwc ** 0.88;
  return (3.912 / extinction) * 1000;
}

export type Haze = 'clear' | 'mist' | 'fog' | 'thick fog';

/** WMO's words: fog under 1 km, mist above; thick fog under 200 m. */
export function hazeOf(metres: number): Haze {
  if (!Number.isFinite(metres) || metres > 5000) return 'clear';
  if (metres >= 1000) return 'mist';
  return metres >= 200 ? 'fog' : 'thick fog';
}

export interface MistConditions {
  day: number;
  /** Relative humidity of the air before dawn, before the ground has chilled it (0–1): Kerala's is often 0.85–0.97. */
  dawnHumidity: number;
  /** Wind (m/s) and cloud cover (0–1). */
  wind: number;
  cloud: number;
  /** A low wet place (a paddy field, beside a pond) gathers the coldest air: more mist. */
  lowAndWet?: boolean;
}

/**
 * How much colder (°C) the air just above open ground is than the air
 * higher up: clear, still nights cool it most, wind and cloud hardly at all;
 * it builds through the night and is undone by the morning sun.
 */
export function groundChill(hour: number, conditions: MistConditions): number {
  const h = ((hour % 24) + 24) % 24;
  // Hours since about sunset (18:30), up to dawn.
  const night = h >= 18.5 ? h - 18.5 : h < 7 ? h + 5.5 : 0;
  const calm = Math.max(0, 1 - conditions.wind / 3);
  const clear = 1 - Math.min(1, conditions.cloud);
  const built = Math.min(1, night / 8);
  const { elevation } = sunPosition(hour, conditions.day);
  // The sun undoes it within a couple of hours of rising.
  const sun = Math.min(1, sunlightOnGround(elevation) / 400);
  return (
    4 * built * calm * clear * (1 - sun) * (conditions.lowAndWet ? 1.3 : 1)
  );
}

export interface Mist {
  /** Air at head height near the ground (°C), and its dew point. */
  air: number;
  dew: number;
  /** Liquid water hanging in the air (g/m³). */
  lwc: number;
  /** How deep the mist lies (m). */
  depth: number;
  visibility: number;
  haze: Haze;
  /** Dew forming on the grass. */
  dewOnGrass: boolean;
}

/**
 * The mist at an hour: the night's dew point is set by the air's humidity
 * before dawn; where the ground air is chilled below it, most of the extra
 * water settles as dew and some hangs as droplets (about 0.025 g/m³ for
 * each degree below the dew point, up to a thick 0.3).
 */
export function mistAt(hour: number, conditions: MistConditions): Mist {
  const dew = dewPoint(
    airTemperature(6, conditions.day),
    conditions.dawnHumidity,
  );
  const air =
    airTemperature(hour, conditions.day) - groundChill(hour, conditions);
  const below = dew - air;
  const lwc = below > 0 ? Math.min(0.3, below * 0.025) : 0;
  const metres = visibility(lwc);
  return {
    air,
    dew,
    lwc,
    depth: lwc > 0 ? Math.min(60, 3 + below * 6) : 0,
    visibility: metres,
    haze: hazeOf(metres),
    dewOnGrass: air - 1 < dew,
  };
}

/**
 * Steam fog over water warmer than the air: vapour leaving the warm surface
 * condenses in the cold air above it, in wisps a metre or two deep. Its
 * strength (0–1) from the gap between water and air and how humid the air is.
 */
export function steamFog(water: number, air: number, humidity: number): number {
  const gap = water - air;
  if (gap < 3) return 0;
  return Math.min(
    1,
    ((gap - 3) / 6) * Math.min(1, Math.max(0, (humidity - 0.6) / 0.35)),
  );
}
