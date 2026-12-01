import { rainBefore } from './seasons.js';

/**
 * Water running in open channels: roadside drains, streams, the canal and
 * the river. Manning's formula gives the speed and flow at a depth (and the
 * depth for a flow); the rational method gives the flow a catchment sends
 * down in rain; litter carried by the flow builds up at a culvert and
 * chokes it; and the depth and speed together say how dangerous the water
 * is to wade (the UK flood hazard rating, d·(v + 0.5)). Roughness and
 * run-off shares are textbook values (unverified for Kerala).
 */

export interface Channel {
  /** Bed width (m), bank-full depth (m), bed slope (fall over length) and Manning's roughness. */
  width: number;
  depth: number;
  slope: number;
  roughness: number;
  /** Side slope: horizontal per vertical (0 for straight walls). */
  sides?: number;
}

/** Manning's roughness of typical beds. */
export const ROUGHNESS = {
  /** Cement or stone-lined drain. */
  lined: 0.016,
  /** Clean cut-earth drain or canal. */
  earth: 0.025,
  /** Weedy earth channel. */
  weedy: 0.035,
  /** Stony stream bed. */
  stony: 0.045,
  /** Sandy river bed. */
  river: 0.03,
} as const;

/** What share of the rain runs off each kind of ground, rather than soaking in. */
export const RUNOFF_SHARE = {
  roof: 0.95,
  tar: 0.9,
  laterite: 0.6,
  yard: 0.5,
  grass: 0.3,
  paddy: 0.2,
} as const;

const area = (channel: Channel, depth: number) =>
  depth * (channel.width + (channel.sides ?? 0) * depth);
const perimeter = (channel: Channel, depth: number) =>
  channel.width + 2 * depth * Math.hypot(1, channel.sides ?? 0);

/** Mean speed (m/s) and flow (m³/s) at a depth (m), up to the banks. */
export function manningFlow(
  channel: Channel,
  depth: number,
): { velocity: number; flow: number } {
  const y = Math.max(0, Math.min(channel.depth, depth));
  if (y <= 0) return { velocity: 0, flow: 0 };
  const a = area(channel, y);
  const radius = a / perimeter(channel, y);
  const velocity =
    (radius ** (2 / 3) * Math.sqrt(Math.max(0, channel.slope))) /
    channel.roughness;
  return { velocity, flow: a * velocity };
}

/**
 * The most the channel carries bank-full (m³/s); a blockage (0–1) at a
 * culvert chokes it faster than its share, as the water must squeeze
 * through the gaps left (unverified shape).
 */
export const capacity = (channel: Channel, blockage = 0) =>
  manningFlow(channel, channel.depth).flow *
  (1 - Math.min(1, Math.max(0, blockage))) ** 2;

/** The depth (m) a flow runs at, up to bank-full. */
export function depthFor(channel: Channel, flow: number): number {
  if (flow <= 0) return 0;
  if (flow >= capacity(channel)) return channel.depth;
  let low = 0;
  let high = channel.depth;
  for (let step = 0; step < 40; step += 1) {
    const mid = (low + high) / 2;
    if (manningFlow(channel, mid).flow < flow) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** Flow (m³/s) a catchment of `area` m² sends down in rain of `rain` mm/h (the rational method). */
export const catchmentFlow = (area: number, rain: number, share: number) =>
  (Math.max(0, share) * Math.max(0, rain) * Math.max(0, area)) / 3.6e6;

/** A floating thing rides a little faster than the channel's mean speed. */
export const surfaceSpeed = (velocity: number) => velocity * 1.15;

export type Hazard = 'none' | 'low' | 'children' | 'most' | 'all';

/**
 * How dangerous flowing water is to wade (the UK flood hazard rating
 * d·(v + 0.5)): under 0.75 low; to 1.25 dangerous for children and the
 * frail; to 2 for most people; above, for everyone.
 */
export function floodHazard(
  depth: number,
  velocity: number,
): { rating: number; hazard: Hazard } {
  if (depth <= 0.01) return { rating: 0, hazard: 'none' };
  const rating = depth * (Math.max(0, velocity) + 0.5);
  const hazard: Hazard =
    rating < 0.75
      ? 'low'
      : rating < 1.25
        ? 'children'
        : rating < 2
          ? 'most'
          : 'all';
  return { rating, hazard };
}

/**
 * Litter (leaves, husks, paper) carried down a drain catches at a culvert's
 * mouth: the blockage (0–1) grows with the flow bringing it and how much
 * litter lies about (`litter`, 0 swept to 1 neglected), and a fast flow
 * through a part-choked mouth tears a little of it loose again.
 */
export function stepBlockage(
  blockage: number,
  flow: number,
  litter: number,
  hours: number,
): number {
  const dt = Math.max(0, hours);
  const brought = 0.25 * Math.max(0, litter) * Math.min(1, flow / 0.05) * dt;
  const torn = 0.1 * Math.min(1, flow / 0.1) * blockage * dt;
  return Math.min(
    0.95,
    Math.max(0, blockage + brought * (1 - blockage) - torn),
  );
}

/** Mosquito larvae need water to stand about this many days to grow into adults. */
export const BREEDING_DAYS = 7;

/**
 * A hill stream (thodu) from its valley's catchment: a steady baseflow from
 * the springs that feed it, weeks behind the monsoon as theirs is, and a
 * quick flood that rises within the hour of heavy rain and falls in a few
 * hours, held here as a linear store (rounded, unverified).
 */
export const STREAM = {
  /** The valley's catchment (m²), and the share of a storm's rain that runs straight off it. */
  catchment: 600000,
  quick: 0.35,
  /** How long the storm water takes to pass (h). */
  lag: 0.8,
  /** Springs feeding it, as many as fill this many of the spring model's catchments. */
  springs: 400,
} as const;

/** The stream's quick storm water after `hours` more of rain (mm/h): the store (m³) and what it lets go (m³/s). */
export function stepStorm(
  stored: number,
  rain: number,
  hours: number,
): { stored: number; flow: number } {
  const dt = Math.max(0, hours);
  const arriving =
    (Math.max(0, rain) / 1000) * STREAM.catchment * STREAM.quick * dt;
  const kept = Math.exp(-dt / STREAM.lag);
  const next =
    stored * kept + arriving * (STREAM.lag / Math.max(1e-6, dt)) * (1 - kept);
  return { stored: next, flow: next / (STREAM.lag * 3600) };
}

/** A stream's steady flow (m³/s) from its springs (L/min each). */
export const baseflow = (springLitresPerMinute: number) =>
  (springLitresPerMinute * STREAM.springs) / 60000;

/**
 * The village canal (thodu) in the lowland: slow, nearly level, fed by
 * the paddy's drainage and the river it joins, so its depth follows the
 * last two months' rain from a summer low to bank-full in the monsoon.
 * Floating weed (African payal, Salvinia) spreads over still, warm water
 * unless people clear it (rounded, unverified).
 */
export const CANAL = {
  /** Its depth at the summer low and bank-full (m), and the rain over 60 days that fills it (mm). */
  low: 0.35,
  full: 1.45,
  fills: 1200,
  /** Its bed: a cut-earth channel, barely sloping. */
  channel: {
    width: 3.2,
    depth: 1.6,
    slope: 0.00025,
    roughness: 0.03,
    sides: 1.2,
  } satisfies Channel,
} as const;

/** The canal's depth (m) on a day of the year. */
export function canalDepth(day: number): number {
  const wet = Math.min(1, rainBefore(day, 60) / CANAL.fills);
  return CANAL.low + (CANAL.full - CANAL.low) * wet;
}

/** How much of the canal's surface is weed (0–1): spreading in the warm dry months, flushed by the monsoon, cleared by people. */
export function canalWeed(day: number, neglected: boolean): number {
  const still = Math.max(0, 1 - rainBefore(day, 45) / 400);
  return Math.min(1, still * (neglected ? 0.85 : 0.25));
}

/**
 * The river (puzha): wide and sandy, low and clear in summer over its
 * sand bars, rising metres in the monsoon, and in a heavy monsoon flooding
 * over its banks (rounded, unverified).
 */
export const RIVER = {
  low: 0.5,
  full: 2.6,
  /** Over this the banks go under. */
  flood: 3.1,
  fills: 1000,
  channel: {
    width: 10,
    depth: 2.6,
    slope: 0.0004,
    roughness: ROUGHNESS.river,
    sides: 3,
  } satisfies Channel,
} as const;

/** The river's depth (m) on a day of the year, its usual monsoon rise plus any storm surge (m). */
export function riverDepth(day: number, surge = 0): number {
  const wet = Math.min(1.15, rainBefore(day, 45) / RIVER.fills);
  return RIVER.low + (RIVER.full - RIVER.low) * wet + Math.max(0, surge);
}
