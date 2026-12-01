import { monthOf, rainBefore } from './seasons.js';

/**
 * How the village's plants live through the Kerala year: when each
 * flowers and fruits, how the shallow-rooted ones (grass, moss, ferns,
 * wildflowers) brown in the dry months and green again with the rains while
 * deep-rooted trees stay green, how wind brings down ripe fruit or topples
 * a plantain heavy with its bunch, how rice and plantain grow through their
 * stages, and how a hibiscus flower opens each morning and wilts by evening.
 * Dates and thresholds are rounded from general knowledge of Kerala
 * gardens (unverified); the falls are plain mechanics.
 */

export type Species =
  | 'grass'
  | 'rice'
  | 'ground-cover'
  | 'croton'
  | 'chembarathi'
  | 'thechi'
  | 'plantain'
  | 'arecanut'
  | 'mango'
  | 'jackfruit'
  | 'banyan'
  | 'moss'
  | 'fern';

interface Phenology {
  /** Months (0 January) in flower, with fruit growing, and with fruit ripe. */
  flowers: readonly number[];
  growing: readonly number[];
  ripe: readonly number[];
  /** Roots so shallow it browns when the topsoil dries. */
  shallow: boolean;
}

export const PHENOLOGY: Record<Species, Phenology> = {
  grass: { flowers: [9, 10, 11], growing: [], ripe: [], shallow: true },
  rice: { flowers: [], growing: [], ripe: [], shallow: true },
  // Wildflowers fill the verges after the monsoon: Onam's flowers, in August and September.
  'ground-cover': {
    flowers: [7, 8, 9, 10],
    growing: [],
    ripe: [],
    shallow: true,
  },
  croton: { flowers: [], growing: [], ripe: [], shallow: false },
  chembarathi: {
    flowers: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    growing: [],
    ripe: [],
    shallow: false,
  },
  thechi: {
    flowers: [0, 1, 2, 3, 4, 7, 8, 9, 10, 11],
    growing: [],
    ripe: [],
    shallow: false,
  },
  plantain: { flowers: [], growing: [], ripe: [], shallow: false },
  arecanut: {
    flowers: [0, 1, 2, 3],
    growing: [4, 5, 6, 7],
    ripe: [8, 9, 10, 11, 0, 1],
    shallow: false,
  },
  // Mango blossom in the cool months; the fruit swells in March and ripens before the monsoon.
  mango: {
    flowers: [11, 0, 1],
    growing: [1, 2, 3],
    ripe: [3, 4, 5],
    shallow: false,
  },
  jackfruit: {
    flowers: [10, 11, 0],
    growing: [0, 1, 2],
    ripe: [2, 3, 4, 5, 6],
    shallow: false,
  },
  banyan: {
    flowers: [],
    growing: [0, 1, 6, 7],
    ripe: [2, 3, 8, 9],
    shallow: false,
  },
  moss: { flowers: [], growing: [], ripe: [], shallow: true },
  fern: { flowers: [], growing: [], ripe: [], shallow: true },
};

/** How far into a set of months a day is (0–1), easing in and out at the edges of the run. */
export function inMonths(months: readonly number[], day: number): number {
  if (!months.length) return 0;
  const month = monthOf(day);
  const into = (((day - 1) / 365) * 12) % 1;
  const has = (m: number) => months.includes(((m % 12) + 12) % 12);
  if (!has(month)) {
    // Coming in or going out: half a month either side.
    if (has(month + 1) && into > 0.5) return (into - 0.5) * 2 * 0.5;
    if (has(month - 1) && into < 0.5) return (0.5 - into) * 2 * 0.5;
    return 0;
  }
  return 1;
}

export const flowering = (species: Species, day: number) =>
  inMonths(PHENOLOGY[species].flowers, day);

/** The fruit on a tree on a day: how much there is (0–1), how big it has grown (0–1) and how ripe (0–1). */
export function fruiting(
  species: Species,
  day: number,
): { amount: number; size: number; ripe: number } {
  const { growing, ripe } = PHENOLOGY[species];
  const grow = inMonths(growing, day);
  const ripen = inMonths(ripe, day);
  const amount = Math.max(grow, ripen);
  if (amount === 0) return { amount: 0, size: 0, ripe: 0 };
  // It grows from small through the growing months, full-sized once ripening.
  const month = monthOf(day);
  const index = growing.indexOf(month);
  const size =
    ripen > 0 ? 1 : index >= 0 ? (index + 1) / (growing.length + 1) : 0.3;
  return { amount, size, ripe: ripen };
}

/** How moist the topsoil is (0 dust-dry to 1 soaked) from the last month's rain. */
export const topsoil = (day: number) => Math.min(1, rainBefore(day, 30) / 150);

/**
 * How green a plant is (0 dry brown to 1 lush): shallow-rooted plants
 * follow the topsoil, browning within weeks of the rains ending, unless
 * watered; deep roots keep trees and shrubs green all year.
 */
export function greenness(
  species: Species,
  day: number,
  watered = false,
): number {
  if (!PHENOLOGY[species].shallow || watered) return 1;
  return Math.min(1, 0.15 + topsoil(day) * 1.1);
}

/** Wind (m/s) at which each plant's ripe fruit start to fall, and at which it is blown over. */
export const WIND_LIMITS: Record<
  Species,
  { dropsFruit: number; topples: number }
> = {
  grass: { dropsFruit: Infinity, topples: Infinity },
  rice: { dropsFruit: Infinity, topples: 12 },
  'ground-cover': { dropsFruit: Infinity, topples: Infinity },
  croton: { dropsFruit: Infinity, topples: Infinity },
  chembarathi: { dropsFruit: 9, topples: Infinity },
  thechi: { dropsFruit: Infinity, topples: Infinity },
  // A plantain heavy with its bunch goes over in a monsoon gust unless propped.
  plantain: { dropsFruit: Infinity, topples: 13 },
  arecanut: { dropsFruit: 11, topples: 30 },
  mango: { dropsFruit: 7, topples: 35 },
  jackfruit: { dropsFruit: 14, topples: 35 },
  banyan: { dropsFruit: 9, topples: Infinity },
  moss: { dropsFruit: Infinity, topples: Infinity },
  fern: { dropsFruit: Infinity, topples: Infinity },
};

/** The chance a second that one ripe fruit comes down in this wind (m/s): ripe fruit also drop on their own. */
export function fruitFallChance(
  species: Species,
  wind: number,
  ripe: number,
): number {
  if (ripe <= 0) return 0;
  const limit = WIND_LIMITS[species].dropsFruit;
  const own = 0.004 * ripe;
  return Math.min(
    1,
    own + (wind > limit ? 0.15 * ripe * ((wind - limit) / limit + 0.3) : 0),
  );
}

/** Energy (J) of a fruit of `mass` kg landing from `height` m: a mango stings, a jackfruit can kill. */
export const fallEnergy = (mass: number, height: number) =>
  mass * 9.81 * Math.max(0, height);

/** Typical fruit masses (kg), and the height they fall from (m). */
export const FRUIT = {
  mango: { mass: 0.3, from: 4 },
  jackfruit: { mass: 10, from: 3.5 },
  arecanut: { mass: 0.03, from: 10 },
  banyan: { mass: 0.005, from: 8 },
} as const;

/**
 * A plantain from its sucker: leaves for about seven months, then the
 * shoot (koombu) pushes out, the bunch fills for three more, and it is cut
 * whole; a sucker beside it starts again.
 */
export type PlantainStage = 'sucker' | 'leafy' | 'shooting' | 'bunch' | 'ready';
export function plantainStage(age: number): PlantainStage {
  if (age < 60) return 'sucker';
  if (age < 210) return 'leafy';
  if (age < 240) return 'shooting';
  if (age < 320) return 'bunch';
  return 'ready';
}

/** Rice from sowing: nursery, transplanted, tillering, heading, ripening, ready to cut (days). */
export type RiceStage =
  | 'nursery'
  | 'transplanted'
  | 'tillering'
  | 'heading'
  | 'ripening'
  | 'ready';
export function riceStage(age: number): RiceStage {
  if (age < 25) return 'nursery';
  if (age < 35) return 'transplanted';
  if (age < 70) return 'tillering';
  if (age < 95) return 'heading';
  if (age < 120) return 'ripening';
  return 'ready';
}

/** Ripe, heavy-headed rice beaten down by wind and rain lies flat (lodges): it is then harder to cut and rots. */
export const riceLodges = (stage: RiceStage, wind: number, rain: number) =>
  (stage === 'ripening' || stage === 'ready') &&
  wind + rain / 6 > WIND_LIMITS.rice.topples;

/** How open today's hibiscus flowers are at an hour (0 bud or wilted, 1 open): each flower lasts one day. */
export function hibiscusOpen(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h < 6 || h > 19) return 0;
  if (h < 8) return (h - 6) / 2;
  if (h < 16) return 1;
  return Math.max(0, 1 - (h - 16) / 3);
}

/** Air under a dense crown is this much cooler than in the sun at midday (°C, rounded). */
export const shadeCooling = (density: number, sunlight: number) =>
  Math.min(1, Math.max(0, density)) *
  3 *
  Math.min(1, Math.max(0, sunlight / 900));

/** How glossy-green moss is on a wall (0 brown and dormant to 1 lush), more in shade, browning in the dry months. */
export const mossGreen = (day: number, shaded: boolean) =>
  Math.min(1, topsoil(day) * (shaded ? 1.3 : 0.9) + (shaded ? 0.15 : 0));

/** How unfurled a wall fern is (0 dry, curled brown to 1 full green fronds). */
export const fernFronds = (day: number) =>
  Math.min(1, Math.max(0, topsoil(day) * 1.2 - 0.05));
