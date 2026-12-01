import { declination, KERALA, sunPosition, type Place } from './sun.js';

/**
 * How much light there is in a Kerala village, and what people can do in
 * it. Daylight from the sun's height and cloud; the short tropical
 * twilight; moonlight by phase and the moon's height; and village lamps,
 * each a point source whose light falls off with the square of the
 * distance. Illuminance is in lux. Then what eyes make of it: reading,
 * colours, faces, shapes, or nothing. Daylight and twilight follow common
 * measured curves; lamp outputs are typical figures (unverified).
 */

/** Log10 of illuminance (lux) on open ground for sun elevations from the horizon down, clear sky. */
const TWILIGHT: readonly [number, number][] = [
  [0, 2.85],
  [-3, 1.75],
  [-6, 0.5],
  [-9, -0.9],
  [-12, -2.1],
  [-15, -2.9],
  [-18, -3.2],
];
/** A clear moonless night, starlight and airglow (lux). */
export const STARLIGHT = 0.0007;

/** Daylight and twilight on open ground (lux) for a sun elevation (degrees) and cloud cover (0–1). */
export function skyLight(elevation: number, cloud = 0): number {
  const cover = Math.min(1, Math.max(0, cloud));
  // Thick cloud cuts daylight to a fifth or less, twilight likewise.
  const cut = 1 - 0.8 * cover ** 1.5;
  if (elevation > 0) {
    // Sun up: about 110 lumens for each watt of sunlight, blending into twilight at the horizon.
    const radians = (elevation * Math.PI) / 180;
    const direct =
      128000 *
      Math.sin(radians) *
      Math.exp(-0.2 / Math.max(0.05, Math.sin(radians)));
    const sky = 700 + 20000 * Math.sin(radians);
    return Math.max(700, direct + sky * 0.1) * cut;
  }
  for (let index = 1; index < TWILIGHT.length; index += 1) {
    const high = TWILIGHT[index - 1];
    const low = TWILIGHT[index];
    if (!high || !low || elevation < low[0]) continue;
    const k = (high[0] - elevation) / (high[0] - low[0]);
    return 10 ** (high[1] + (low[1] - high[1]) * k) * cut;
  }
  return STARLIGHT * cut;
}

/** The moon's illuminated share at a phase (0 new, 0.5 full, 1 new again). */
export const moonLit = (phase: number) =>
  (1 - Math.cos(2 * Math.PI * (((phase % 1) + 1) % 1))) / 2;

/**
 * Roughly where the moon is: it follows the sun's path about `phase` of a
 * day behind (a full moon rises as the sun sets), on the sun's declination
 * for simplicity (unverified within a few degrees).
 */
export function moonPosition(
  clock: number,
  day: number,
  phase: number,
  place: Place = KERALA,
) {
  const lag = (((phase % 1) + 1) % 1) * 24;
  return sunPosition((((clock - lag) % 24) + 24) % 24, day, place);
}

/** Moonlight on open ground (lux): about 0.25 lux from a full moon high up, far less from a crescent. */
export function moonLight(phase: number, elevation: number, cloud = 0): number {
  if (elevation <= 0) return 0;
  const lit = moonLit(phase);
  // The full moon is brighter than its share alone (the opposition surge).
  const brightness = lit ** 1.6;
  const radians = (elevation * Math.PI) / 180;
  return (
    0.25 * brightness * Math.sin(radians) * (1 - 0.85 * Math.min(1, cloud))
  );
}

/** Village lamps and their light output (lumens); a flashlight throws most of its light in a beam. */
export const LAMPS = {
  wick: { name: 'Oil lamp wick (nilavilakku)', lumens: 12 },
  kerosene: { name: 'Kerosene chimney lamp', lumens: 25 },
  lantern: { name: 'Hurricane lantern', lumens: 70 },
  petromax: { name: 'Petromax pressure lamp', lumens: 1000 },
  bulb40: { name: '40 W bulb', lumens: 420 },
  bulb60: { name: '60 W bulb', lumens: 710 },
  flashlight: {
    name: 'Two-cell flashlight (in its beam)',
    lumens: 30,
    beam: 12,
  },
} as const;

export interface Lamp {
  name: string;
  lumens: number;
  /** How many times brighter it is along its beam than a bare bulb of the same output. */
  beam?: number;
}

/** Light (lux) from a lamp `distance` metres away on a surface facing it (point source, inverse square). */
export function lampLight(lamp: Lamp, distance: number, inBeam = true): number {
  const d = Math.max(0.2, distance);
  const intensity =
    (lamp.lumens / (4 * Math.PI)) * (inBeam ? (lamp.beam ?? 1) : 1);
  return intensity / (d * d);
}

/** About how much light (lumens) a fire gives off for its heat (W): a little over a lumen per 50 W (unverified). */
export const fireLumens = (heat: number) => Math.max(0, heat) * 0.02;

export type Sight =
  | 'reading'
  | 'colours'
  | 'faces'
  | 'shapes'
  | 'outlines'
  | 'nothing';

/**
 * What eyes adapted to the dark can do in a light (lux): read newsprint
 * above about 50 lux; see colours properly above about 3; know a face a
 * few metres off above about 0.3; make out shapes and the path above about
 * 0.01; outlines against the sky above starlight; else nothing (rounded
 * from the photopic, mesopic and scotopic ranges).
 */
export function sightAt(lux: number): Sight {
  if (lux >= 50) return 'reading';
  if (lux >= 3) return 'colours';
  if (lux >= 0.3) return 'faces';
  if (lux >= 0.01) return 'shapes';
  if (lux >= 0.0005) return 'outlines';
  return 'nothing';
}

export const SIGHT_WORDS: Record<Sight, string> = {
  reading: 'enough to read a newspaper',
  colours: 'colours, but too dim to read',
  faces: 'faces at a few metres; colours fade to grey',
  shapes: 'shapes and the path, no colour',
  outlines: 'only outlines against the sky',
  nothing: 'nothing at all',
};

/**
 * How far (0–1) eyes have adapted to the dark after `minutes` in it: the
 * cones adapt in a few minutes, the rods over about half an hour.
 */
export function darkAdapted(minutes: number): number {
  const m = Math.max(0, minutes);
  return 0.3 * (1 - Math.exp(-m / 2)) + 0.7 * (1 - Math.exp(-m / 10));
}

/**
 * How bright a scene should look on a screen (0–1) for its light, as
 * adapted eyes see it: a log scale from starlight (0) to full sun (1).
 */
export function seenBrightness(lux: number): number {
  const level =
    (Math.log10(Math.max(STARLIGHT, lux)) - Math.log10(STARLIGHT)) /
    (5 - Math.log10(STARLIGHT));
  return Math.min(1, Math.max(0, level));
}

/** How long (minutes) civil twilight lasts after sunset (sun 0° to 6° below) on a day: short in the tropics. */
export function twilightMinutes(day: number, place: Place = KERALA): number {
  const latitude = (place.latitude * Math.PI) / 180;
  const tilt = (declination(day) * Math.PI) / 180;
  const rate = 15 * Math.cos(latitude) * Math.cos(tilt);
  return (6 / rate) * 60;
}
