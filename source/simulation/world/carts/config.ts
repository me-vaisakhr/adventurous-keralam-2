import type { RuminantLookAsk } from '../../animal/ruminant.js';
import type { Along } from '../../road/kinds.js';
import type { Leg } from '../../road/route.js';

/**
 * The bullock cart (kaalavandi) as data (asset record art/records/m12-bullock-cart.md, approved 2026-11-07): an open
 * two-wheeled goods cart drawn by a pair of local Kerala bullocks, two of them run by bots between the rice mill, the
 * Vayalkara fields and the godown. The player rides on the tail in v1 (driving later). Figures EST unless the record
 * cites them.
 */

/** A point on the cart in its own frame (m): `ahead` toward the bullocks, `right` across, `up` over the ground. */
export interface CartPoint {
  ahead: number;
  right: number;
  up: number;
}

export const BULLOCK_CART = {
  /** The plank bed and its side rails (m). */
  bed: { length: 2.4, width: 1.2, rails: 0.4, floor: 0.7 },
  /** Wooden spoked wheels with an iron band (m); the axle under the bed's middle. */
  wheel: { diameter: 1.3, spokes: 12, band: 0.05, track: 1.5 },
  /** The draught pole runs this far beyond the bed to the yoke (nukam) across both necks (m). */
  pole: 3,
  yoke: 1.6,
  /** The cart (kg) and the most a pair draws (kg; the record's "a pair takes about a tonne"). */
  mass: 300,
  payload: 1000,
  /** Its bed holds this many paddy sacks (about 75 kg each); loaded up to `tailClear`, the tail seats stay free. */
  sackSlots: 12,
  sack: 75,
  tailClear: 10,
  /** Its whole length with the team (m) and width at the wheels' hubs: what it takes on the road. */
  length: 6.6,
  width: 1.7,
} as const;

/**
 * The cart's sockets (record's contact map): the cartman's seat at the bed's front, legs over the pole; two tail
 * seats facing back (the player rides one); the lantern's hook under the bed.
 */
export const CART_SOCKETS: Readonly<Record<string, CartPoint>> = {
  driver_seat: { ahead: 1.15, right: 0, up: 0.75 },
  pole_footrest: { ahead: 1.7, right: 0, up: 0.55 },
  tail_seat_1: { ahead: -1.15, right: -0.3, up: 0.75 },
  tail_seat_2: { ahead: -1.15, right: 0.3, up: 0.75 },
  lantern_hook: { ahead: 0, right: 0, up: 0.55 },
  yoke_l: { ahead: 4.2, right: -0.55, up: 1.05 },
  yoke_r: { ahead: 4.2, right: 0.55, up: 1.05 },
};

/** The tail seats, in order. */
export const TAIL_SEATS = ['tail_seat_1', 'tail_seat_2'] as const;
export type TailSeat = (typeof TAIL_SEATS)[number];

/**
 * A local Kerala draught bullock over the cow (animal/ruminant.ts): a male, larger than a Vechur cow (about 1.15 m
 * at the withers, EST), in the local greys, fawns and reds, curved horns. Each bullock's look is `ruminantLook('cow',
 * seed, BULLOCK_LOOK)` with its own seed; it walks on the cow's gait (`RUMINANT.cow.speed.walk`, 1 m/s, the cart's
 * pace).
 */
export const BULLOCK_LOOK: RuminantLookAsk = {
  sex: 'male',
  size: 1.28,
  horns: { shape: 'curved' },
};
export const BULLOCK_COATS = ['grey-white', 'fawn', 'red'] as const;

/**
 * Its pace (m/s; record): 1 on the flat, 0.6 loaded up a 10 % grade, never on a steeper road. Carts go only where
 * every road on their way is within the limit.
 */
export const CART_PACE = { flat: 1, loadedClimb: 0.6, grade: 0.1 } as const;

/** Where the carts stand overnight: slots along a road's edge, nose to tail. */
export interface CartStandConfig {
  id: string;
  road: string;
  at: Along;
  side: 'left' | 'right';
  slots: number;
}

export type CartJobKind = 'load' | 'unload';

/** A stop on the carts' way: on `road` at `at`, to load or unload, for `dwell` game seconds. */
export interface CartStopConfig {
  id: string;
  road: string;
  at: Along;
  job: CartJobKind;
  dwell: number;
}

/** A daily run: from the stand round its legs and back, its stops on the way, a cart leaving at each departure hour. */
export interface CartRunConfig {
  id: string;
  stand: string;
  legs: readonly Leg[];
  stops: readonly CartStopConfig[];
  /** Game hours each cart sets off, one cart each: the run has as many carts as departures. */
  departures: readonly number[];
}

export interface CartsConfig {
  stands?: readonly CartStandConfig[];
  runs?: readonly CartRunConfig[];
}
