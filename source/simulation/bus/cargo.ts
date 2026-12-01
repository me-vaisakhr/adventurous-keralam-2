// packages/simulation/src/bus/cargo.ts
import { BUS_BODY } from '../vehicle/specs/bus.js';
import { ROADSTER } from '../vehicle/specs/roadster.js';

/**
 * What people carry on the bus's roof: the kinds of load, their weight and size, the spots on the deck they sit on and
 * how much the roof takes. Pure: the service decides who has a load and where it goes; the client draws it.
 */

export const ROOF_LOAD_KINDS = [
  'banana',
  'bundle',
  'bag',
  'basket',
  'coconuts',
  'rice',
  'trunk',
  'bicycle',
] as const;
export type RoofLoadKind = (typeof ROOF_LOAD_KINDS)[number];

export interface RoofLoadSpec {
  name: string;
  kg: number;
  /** As built (m): along the bus, up, across; as set on the deck, but for the bicycle, laid on its side (its up across). */
  size: { along: number; up: number; across: number };
  /** The roof spots it takes: two, one behind the other, for the trunk; a block of four (two across, two along) for the
   * bicycle laid on its side, about 1 m across, wider than a spot. */
  spots: 1 | 2 | 4;
  /** Too heavy to carry up the ladder: the owner lifts it up to the loader. */
  heavy: boolean;
  /** How the loader holds it: on his shoulder, or with both hands. */
  carry: 'shoulder' | 'both';
}

/**
 * Every kind of roof load. The kg and sizes are the client's `CARGO_SIZES` (`apps/client/src/bus/cargo.ts`), copied
 * because the simulation does not import the client; keep the two tables alike. One difference: the bicycle weighs the
 * simulation's own roadster (`ROADSTER.mass`, 20 kg), not the client table's 18 kg.
 */
export const ROOF_LOADS: Readonly<Record<RoofLoadKind, RoofLoadSpec>> = {
  banana: {
    name: 'banana bunch',
    kg: 12,
    size: { along: 0.97, up: 0.33, across: 0.32 },
    spots: 1,
    heavy: false,
    carry: 'shoulder',
  },
  bundle: {
    name: 'cloth bundle',
    kg: 8,
    size: { along: 0.6, up: 0.37, across: 0.44 },
    spots: 1,
    heavy: false,
    carry: 'shoulder',
  },
  bag: {
    name: 'cloth bag',
    kg: 6,
    size: { along: 0.44, up: 0.45, across: 0.27 },
    spots: 1,
    heavy: false,
    carry: 'shoulder',
  },
  basket: {
    name: 'bamboo basket',
    kg: 20,
    size: { along: 0.6, up: 0.44, across: 0.6 },
    spots: 1,
    heavy: false,
    carry: 'shoulder',
  },
  coconuts: {
    name: 'coconut sack',
    kg: 30,
    size: { along: 1.02, up: 0.45, across: 0.56 },
    spots: 1,
    heavy: false,
    carry: 'shoulder',
  },
  rice: {
    name: 'rice sack',
    kg: 50,
    size: { along: 0.93, up: 0.35, across: 0.6 },
    spots: 1,
    heavy: true,
    carry: 'both',
  },
  trunk: {
    name: 'tin trunk',
    kg: 25,
    size: { along: 0.83, up: 0.38, across: 0.49 },
    spots: 2,
    heavy: true,
    carry: 'both',
  },
  bicycle: {
    name: 'bicycle',
    kg: ROADSTER.mass,
    size: { along: 1.86, up: 1.02, across: 0.61 },
    spots: 4,
    heavy: true,
    carry: 'both',
  },
};

/** A load on the roof (or going up to it): whose it is and the spots it takes. */
export interface RoofLoad {
  id: string;
  kind: RoofLoadKind;
  /** The hailer (then passenger) whose load it is. */
  owner: string;
  spots: readonly number[];
}

/**
 * The roof's spots: 3 across × 6 along, k = along × 3 + across, counted from the front left (the client's
 * `roof_spot_<k>` in `apps/client/src/bus/roof.ts`).
 */
const ACROSS = 3;
const ALONG = 6;
export const ROOF_SPOTS = ACROSS * ALONG;

/** The weight on the roof (kg). */
export function roofKg(loads: readonly RoofLoad[]): number {
  return loads.reduce((kg, load) => kg + ROOF_LOADS[load.kind].kg, 0);
}

/**
 * Where a new load of `kind` goes, or undefined when it does not fit (no free spots, or it would put the roof over
 * `BUS_BODY.roof.most`). The ladder comes up at the rear left, so the loader fills from there: the back row first, left
 * to right, then the row ahead of it, and so on to the front. A two-spot load takes a spot and the one ahead of it in
 * the same column, the first such pair in that order (by its back spot); a four-spot one those two and the pair to
 * their right (by its back left spot). Spots in ascending order.
 */
export function placeLoad(
  loads: readonly RoofLoad[],
  kind: RoofLoadKind,
): number[] | undefined {
  const spec = ROOF_LOADS[kind];
  if (roofKg(loads) + spec.kg > BUS_BODY.roof.most) return undefined;
  const taken = new Set(loads.flatMap((load) => load.spots));
  const free = (k: number): boolean => !taken.has(k);
  const rows = spec.spots === 1 ? 1 : 2;
  for (let along = ALONG - 1; along >= rows - 1; along--) {
    for (let across = 0; across < ACROSS; across++) {
      const back = along * ACROSS + across;
      if (spec.spots === 1 && free(back)) return [back];
      const ahead = back - ACROSS;
      if (spec.spots === 2 && free(back) && free(ahead)) return [ahead, back];
      const block = [ahead, ahead + 1, back, back + 1];
      if (spec.spots === 4 && across < ACROSS - 1 && block.every(free))
        return block;
    }
  }
  return undefined;
}

/** On a market day, the share of hailers who bring a load. */
export const MARKET_DAY_SHARE = 0.25;

/** On a market day, how often each kind is the load (relative weights): mostly bananas, bags and sacks. */
export const MARKET_DAY_WEIGHTS: Readonly<Record<RoofLoadKind, number>> = {
  banana: 5,
  bag: 4,
  bundle: 3,
  rice: 3,
  coconuts: 2,
  basket: 2,
  trunk: 1,
  bicycle: 1,
};

/**
 * A market-day hailer's load, or undefined for none: `MARKET_DAY_SHARE` of them bring one, its kind by
 * `MARKET_DAY_WEIGHTS`. Takes two values from `draw` (0–1, as the hailer schedule's seeded stream) whatever the
 * outcome, so the draws after it stay the same for the same seed.
 */
export function marketDayLoad(draw: () => number): RoofLoadKind | undefined {
  const brings = draw() < MARKET_DAY_SHARE;
  const pick = draw();
  if (!brings) return undefined;
  const total = ROOF_LOAD_KINDS.reduce(
    (sum, kind) => sum + MARKET_DAY_WEIGHTS[kind],
    0,
  );
  let left = pick * total;
  for (const kind of ROOF_LOAD_KINDS) {
    left -= MARKET_DAY_WEIGHTS[kind];
    if (left < 0) return kind;
  }
  // Only reached by rounding when `pick` is within a hair of 1: the last kind's share.
  return 'bicycle';
}
