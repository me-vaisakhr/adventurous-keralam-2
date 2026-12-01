import type { CargoItem } from './cargo.js';

/**
 * The kadathu: one boat and its boatman between two kadavus. People come to
 * a kadavu and wait; with the boat there, those for this side step off
 * first, one at a time, each paying the boatman as they land, then those
 * waiting step in, one at a time. He leaves when the boat is full, when
 * someone aboard has waited long enough, or when someone calls or waits
 * across the river and nobody waits here; with nobody anywhere he stays.
 * One whose weight (with their load) would bring the boat too low is
 * refused. The client animates each step in or out and says when it is
 * done (`stepped`); the boat's own step moves it across. Fares and limits
 * are estimates. Pure.
 */

export const KADATHU = {
  /** One person's fare (paise). */
  fare: 10,
  /** The longest he waits with someone aboard (s). */
  maxWait: 90,
  /** The least freeboard he will cross with (m). */
  margin: 0.15,
  /** People aboard at most, beside the boatman. */
  seats: 12,
} as const;

export type Side = 0 | 1;

export interface Traveller {
  id: string;
  /** kg */
  mass: number;
  to: Side;
  cargo?: CargoItem;
}

export type KadathuPhase = 'waiting' | 'boarding' | 'crossing' | 'landing';

export interface KadathuState {
  /** The kadavu the boat is at, or heading for. */
  side: Side;
  phase: KadathuPhase;
  queues: [Traveller[], Traveller[]];
  aboard: Traveller[];
  /** Who is stepping in or out now. */
  stepping: string | undefined;
  /** Time at this kadavu (s). */
  waited: number;
  /** Someone has called the boat over to this kadavu. */
  calls: [boolean, boolean];
  /** Fares taken (paise). */
  takings: number;
  /** Those the boatman would not take: the boat would sit too low. */
  refused: string[];
}

export function newKadathu(side: Side): KadathuState {
  return {
    side,
    phase: 'waiting',
    queues: [[], []],
    aboard: [],
    stepping: undefined,
    waited: 0,
    calls: [false, false],
    takings: 0,
    refused: [],
  };
}

export const fareOf = (t: Traveller): number =>
  KADATHU.fare + (t.cargo?.fare ?? 0);
const massOf = (t: Traveller) => t.mass + (t.cargo?.mass ?? 0);
const other = (side: Side): Side => (side === 0 ? 1 : 0);

export function arrive(s: KadathuState, side: Side, t: Traveller): void {
  s.queues[side].push(t);
}

export function call(s: KadathuState, side: Side): void {
  s.calls[side] = true;
}

/**
 * `alongside`: the kadavu the boat lies at now, if any. `freeboardWith(extra)`: the boat's level freeboard (m) if
 * `extra` kg more came aboard with what it carries now.
 */
export function stepKadathu(
  s: KadathuState,
  seconds: number,
  alongside: Side | undefined,
  freeboardWith: (extra: number) => number,
): void {
  if (s.phase === 'crossing') {
    if (alongside !== s.side) return;
    s.phase = 'landing';
    s.waited = 0;
    s.calls[s.side] = false;
  }
  if (alongside !== s.side) return;
  s.calls[s.side] = false;
  s.waited += seconds;
  if (s.stepping !== undefined) return;

  if (s.phase === 'waiting' || s.phase === 'landing') {
    const off = s.aboard.find((t) => t.to === s.side);
    if (off) {
      s.phase = 'landing';
      s.stepping = off.id;
      return;
    }
    s.phase = 'boarding';
  }

  const queue = s.queues[s.side];
  while (s.aboard.length < KADATHU.seats && queue.length > 0) {
    const next = queue[0];
    if (!next) break;
    if (freeboardWith(massOf(next)) < KADATHU.margin) {
      queue.shift();
      s.refused.push(next.id);
      continue;
    }
    s.stepping = next.id;
    return;
  }

  const far = other(s.side);
  const full = s.aboard.length >= KADATHU.seats;
  const waitedOut = s.aboard.length > 0 && s.waited >= KADATHU.maxWait;
  const wanted =
    queue.length === 0 && (s.calls[far] || s.queues[far].length > 0);
  if (full || waitedOut || wanted) {
    s.phase = 'crossing';
    s.side = far;
    s.waited = 0;
  }
}

/** The client says the stepping traveller is now in (from the queue) or out (paying). */
export function stepped(s: KadathuState, id: string): void {
  if (s.stepping !== id) return;
  s.stepping = undefined;
  const landing = s.aboard.findIndex((t) => t.id === id);
  if (landing >= 0) {
    const [t] = s.aboard.splice(landing, 1);
    if (t) s.takings += fareOf(t);
    return;
  }
  const queue = s.queues[s.side];
  const at = queue.findIndex((t) => t.id === id);
  if (at < 0) return;
  const [t] = queue.splice(at, 1);
  if (t) s.aboard.push(t);
}
