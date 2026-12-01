import { clamp } from './units.js';

/**
 * A closed vehicle's cabin in the weather, as any vehicle with one has it: rain comes in only through what stands open
 * (a wound-down window, a quarter-light swung out, an open door, a pane or door gone), and how much comes in depends on
 * how slantwise it falls into a side opening: hardly at all standing in still rain under the roof's gutters, driven in
 * by the wind and by the vehicle's own speed. The seats' foam and the carpets soak it up until they hold no more; they
 * dry slowly once the rain stops, faster with air through the open windows. The same openings let a fire in the cabin
 * breathe (`cabinAir`): a shut saloon starves its own fire of air, an open one feeds it.
 *
 * Each vehicle gives its cabin's figures (the Mark 4: `AMBASSADOR_MK4_CABIN`) and sums its own openings (m²). Pure.
 * Figures rounded, order-of-magnitude, unverified.
 */

export interface CabinSpec {
  /** Water the seats and carpets take up before they are soaked through (L). */
  holds: number;
  /** The openings (m²) at which the cabin counts as wide open to the air (a fire in it burns as in the open). */
  openAt: number;
}

/** Heavy rain (rain 1) as mm/h, as the fire's air counts it. */
const HEAVY_RAIN = 30;
/** Rain falls at about this speed (m/s): wind or speed this strong drives it in at 45°. */
const DROP_SPEED = 6;
/** Even still rain splashes in through a side opening at this share of what falls on its area; at most this much more. */
const RAIN_IN = { still: 0.1, most: 1.5 } as const;
/** Drying (L/h): shut, and for each m² open with the air going through at 10 m/s. */
const DRYING = { shut: 0.1, perArea: 2 } as const;

export interface CabinWeather {
  /** Rain falling 0–1. */
  rain: number;
  /** The wind (m/s) and the vehicle's speed (m/s), which drive the rain in slantwise and the air through. */
  wind: number;
  speed: number;
  /** What stands open into the cabin (m²). */
  open: number;
  seconds: number;
}

/** How wet the seats and carpets are (0 dry – 1 soaked through) after `seconds` in this weather. */
export function stepCabinWet(
  spec: CabinSpec,
  wet: number,
  weather: CabinWeather,
): number {
  const rain = clamp(weather.rain, 0, 1);
  const open = Math.max(0, weather.open);
  const air = Math.abs(weather.speed) + Math.max(0, weather.wind);
  const seconds = Math.max(0, weather.seconds);
  // Rain on the openings (L/s: mm/h over 3600 is L/m² a second), the share that blows in.
  const comingIn =
    ((rain * HEAVY_RAIN) / 3600) *
    rainInArea(open, weather.wind, weather.speed);
  // Drying, only once the rain eases, faster with air going through.
  const drying =
    ((DRYING.shut + DRYING.perArea * open * Math.min(1.5, 0.2 + air / 10)) /
      3600) *
    (1 - rain);
  const litres = wet * spec.holds + (comingIn - drying) * seconds;
  return clamp(litres / spec.holds, 0, 1);
}

/**
 * The open-sky area (m²) whose rain comes into the cabin through `open` m² of openings: hardly any in still rain,
 * up to half as much again as the openings with the wind and the vehicle's speed driving it in slantwise.
 */
export function rainInArea(open: number, wind: number, speed: number): number {
  const air = Math.abs(speed) + Math.max(0, wind);
  const slant = clamp(RAIN_IN.still + air / DROP_SPEED, 0, RAIN_IN.most);
  return Math.max(0, open) * slant;
}

/** How open the cabin is to the air for a fire in it: 0 shut tight – 1 wide open. */
export const cabinAir = (spec: CabinSpec, open: number): number =>
  clamp(open / spec.openAt, 0, 1);
