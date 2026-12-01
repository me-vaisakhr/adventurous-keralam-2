import { KERALA, sunlightOnGround, sunPosition, type Place } from './sun.js';

/**
 * How hot things get in the Kerala sun: each surface's heat balance
 * through a whole day — sunlight it absorbs (dark tar most, whitewash
 * least), heat radiated to and from the sky, heat the air carries off
 * (more in wind), water evaporated from wet or living surfaces, and heat
 * soaked into the ground below. Heavy, wet things warm and cool slowly
 * (a pond barely moves); thin ones fast (a roof tile). The day repeats
 * until it settles, so temperatures lag the sun as real ones do: the
 * road is hottest after noon and still warm at dusk. Pure, so it is
 * unit-tested; properties are typical textbook values and the climate is
 * an approximation for the plains (unverified).
 */

export interface Surface {
  name: string;
  /** Share of sunlight reflected. */
  albedo: number;
  /** Longwave emissivity. */
  emissivity: number;
  /** Heat stored per square metre per degree in the layer that warms through the day (J/m²K). */
  capacity: number;
  /** Share of absorbed sunlight spent evaporating water (grass transpires; wet ground dries). */
  evaporation: number;
  /** Over a room, not on the ground (a roof tile): still, warm attic air below instead of soil. */
  overRoom?: boolean;
}

export const SURFACES = {
  tar: {
    name: 'Tar road',
    albedo: 0.08,
    emissivity: 0.95,
    capacity: 1.0e5,
    evaporation: 0,
  },
  laterite: {
    name: 'Laterite road',
    albedo: 0.25,
    emissivity: 0.93,
    capacity: 8e4,
    evaporation: 0,
  },
  mud: {
    name: 'Wet mud',
    albedo: 0.12,
    emissivity: 0.96,
    capacity: 1.5e5,
    evaporation: 0.6,
  },
  grass: {
    name: 'Grass',
    albedo: 0.23,
    emissivity: 0.97,
    capacity: 1.2e5,
    evaporation: 0.6,
  },
  tile: {
    name: 'Clay roof tile',
    albedo: 0.3,
    emissivity: 0.9,
    capacity: 2.7e4,
    evaporation: 0,
    overRoom: true,
  },
  limewash: {
    name: 'Limewashed wall',
    albedo: 0.8,
    emissivity: 0.92,
    capacity: 6e4,
    evaporation: 0,
  },
  water: {
    name: 'Pond water',
    albedo: 0.07,
    emissivity: 0.97,
    capacity: 4.2e6,
    evaporation: 0.65,
  },
} as const satisfies Record<string, Surface>;

/**
 * The plains' air through the year (°C): the month's mean and its daily
 * swing either side, coolest near dawn and warmest mid-afternoon. April and
 * May are hottest; the monsoon months are cooler with a small swing
 * (unverified approximations).
 */
export const CLIMATE = [
  { mean: 27, swing: 4.5 },
  { mean: 27.8, swing: 4.5 },
  { mean: 28.8, swing: 4 },
  { mean: 29.5, swing: 3.8 },
  { mean: 29.2, swing: 3.5 },
  { mean: 27, swing: 2.8 },
  { mean: 26.3, swing: 2.5 },
  { mean: 26.5, swing: 2.6 },
  { mean: 27, swing: 3 },
  { mean: 27.3, swing: 3.2 },
  { mean: 27.2, swing: 3.6 },
  { mean: 27, swing: 4.2 },
] as const;

const monthOf = (day: number) =>
  Math.min(11, Math.max(0, Math.floor(((day - 1) / 365) * 12)));

/** The air temperature (°C) at a clock hour on a day of the year. */
export function airTemperature(hour: number, day: number): number {
  const climate = CLIMATE[monthOf(day)] ?? CLIMATE[0];
  // Warmest about 14:30, coolest about 06:00: a faster morning rise than evening fall.
  const phase = ((((hour - 6) % 24) + 24) % 24) / 24;
  const shape =
    phase < 8.5 / 24
      ? -Math.cos((Math.PI * phase * 24) / 8.5)
      : Math.cos((Math.PI * (phase * 24 - 8.5)) / 15.5);
  return climate.mean + climate.swing * shape;
}

export interface Conditions {
  day: number;
  /** Mean wind (m/s). */
  wind: number;
  /** Cloud cover 0–1. */
  cloud: number;
  /** Shaded from the direct sun (it still gets skylight). */
  shade?: boolean;
  /** Wet from rain: evaporation cools it like wet ground. */
  wet?: number;
  place?: Place;
}

const SIGMA = 5.670374e-8;
const KELVIN = 273.15;
/** Under a tree or a roof, only skylight: about this share of open sunlight. */
const SHADE = 0.15;
/** Heat passes to and from the ground below at this rate (W/m²K), toward a deep temperature. */
const GROUND = 3;
/** A tile passes heat to the still attic air below, a little warmer than outside, at this rate (W/m²K). */
const ROOM = 3;
const STEPS_PER_HOUR = 12;

/** The heat taken off by moving air (W/m²K) at a wind speed (McAdams' rule). */
export const convection = (wind: number) => 5.7 + 3.8 * Math.max(0, wind);

/**
 * A surface's temperature (°C) at every hour, 0–23, once the day has
 * repeated until it settles.
 */
export function surfaceDay(surface: Surface, conditions: Conditions): number[] {
  const place = conditions.place ?? KERALA;
  const cloud = Math.min(1, Math.max(0, conditions.cloud));
  const wet = Math.min(1, Math.max(0, conditions.wet ?? 0));
  const evaporation = Math.max(surface.evaporation, 0.6 * wet);
  const h = convection(conditions.wind);
  const deep =
    airTemperature(0, conditions.day) / 2 +
    airTemperature(12, conditions.day) / 2 +
    1;
  const sky = 0.8 + 0.15 * cloud;
  // Short enough steps that a thin tile in a gale stays stable.
  const coupling = h + GROUND + ROOM + 8;
  const steps = Math.max(
    STEPS_PER_HOUR,
    Math.ceil(3600 / (0.5 * (surface.capacity / coupling))),
  );
  const dt = 3600 / steps;
  let t = airTemperature(0, conditions.day);
  const hours: number[] = new Array<number>(24).fill(t);
  for (let dayIndex = 0; dayIndex < 4; dayIndex += 1)
    for (let hourIndex = 0; hourIndex < 24; hourIndex += 1) {
      if (dayIndex === 3) hours[hourIndex] = t;
      for (let step = 0; step < steps; step += 1) {
        const hour = hourIndex + step / steps;
        const air = airTemperature(hour, conditions.day);
        const { elevation } = sunPosition(hour, conditions.day, place);
        const light = sunlightOnGround(elevation, cloud);
        const absorbed =
          (1 - surface.albedo) * light * (conditions.shade ? SHADE : 1);
        const kelvin = t + KELVIN;
        const longwave =
          surface.emissivity *
          SIGMA *
          (sky * (air + KELVIN) ** 4 - kelvin ** 4);
        const latent = evaporation * Math.max(0, absorbed);
        const net =
          absorbed +
          longwave -
          h * (t - air) -
          latent -
          (surface.overRoom ? ROOM * (t - (air + 2)) : GROUND * (t - deep));
        t += (net * dt) / surface.capacity;
      }
    }
  return hours;
}

/** A surface's temperature (°C) at a clock hour, between the settled day's hourly values. */
export function surfaceTemperature(
  surface: Surface,
  hour: number,
  conditions: Conditions,
): number {
  const day = surfaceDay(surface, conditions);
  const at = ((hour % 24) + 24) % 24;
  const low = Math.floor(at);
  const k = at - low;
  return (day[low] ?? 0) * (1 - k) + (day[(low + 1) % 24] ?? 0) * k;
}

/** What a bare foot or hand makes of a surface at a temperature (°C). */
export function touchFeel(celsius: number): string {
  if (celsius >= 60) return 'hot enough to burn a bare foot';
  if (celsius >= 48) return 'too hot to stand on barefoot';
  if (celsius >= 40) return 'hot underfoot';
  if (celsius >= 32) return 'warm';
  if (celsius >= 25) return 'mild';
  return 'cool';
}
