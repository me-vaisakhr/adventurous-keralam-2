import type { Spot } from '../../village.js';
import type { CartRun } from './compile.js';
import {
  BULLOCK_CART,
  CART_PACE,
  CART_SOCKETS,
  TAIL_SEATS,
  type CartPoint,
  type TailSeat,
} from './config.js';

/**
 * The carts at work: pure rules the server steps and the roads kit's bot drives by. Speeds m/s, grades rise over run
 * (+ uphill in the way of travel), times game seconds.
 */

const SECONDS_PER_DAY = 86_400;
/** A cart counts as at a stop within this of it (m), and as stopped under this speed (m/s). */
const AT_STOP = 1;
const STOPPED = 0.05;

/**
 * The pace the bullocks keep on a grade: 1 m/s on the flat; uphill slower, to 0.6 m/s loaded (0.8 empty) at 10 %;
 * downhill they lean back into the yoke, the cartman walking beside, slowing to 0.8 m/s at 10 % (EST). Over the limit
 * the bullocks will not go (0).
 */
export function cartPace(grade: number, loaded: boolean): number {
  const g = Math.abs(grade);
  if (g > CART_PACE.grade + 1e-9) return 0;
  const share = g / CART_PACE.grade;
  const slowest = grade > 0 ? (loaded ? CART_PACE.loadedClimb : 0.8) : 0.8;
  return CART_PACE.flat + (slowest - CART_PACE.flat) * share;
}

export type CartPhase = 'resting' | 'driving' | 'loading' | 'unloading';

export interface CartJob {
  phase: CartPhase;
  /** Sacks on the bed. */
  sacks: number;
  /** The next stop's index on its run. */
  next: number;
  /** When a dwell or the night's rest ends (game seconds). */
  until: number;
}

/** A cart resting at its stand, setting off at its departure hour on the day of `gameSeconds`, or the next. */
export function newCartJob(departure: number, gameSeconds: number): CartJob {
  return {
    phase: 'resting',
    sacks: 0,
    next: 0,
    until: nextDeparture(departure, gameSeconds),
  };
}

/** The next time the clock comes round to `hour` after `gameSeconds`. */
export function nextDeparture(hour: number, gameSeconds: number): number {
  const at = hour * 3600;
  const day = Math.floor((gameSeconds - at) / SECONDS_PER_DAY) + 1;
  return day * SECONDS_PER_DAY + at;
}

/** The sacks a full load puts on: enough to leave the tail seats free (the record's ten sacks, 750 kg). */
export const CART_LOAD = BULLOCK_CART.tailClear;

/**
 * A cart's job after it has moved to `along` on its run at `gameSeconds`: rests at the stand until its hour; drives
 * to each stop and dwells there (loading or unloading off-screen); back at the end of its run, rests until the
 * next day's hour.
 */
export function stepCartJob(
  run: CartRun,
  job: CartJob,
  cart: { along: number; departure: number },
  gameSeconds: number,
): CartJob {
  switch (job.phase) {
    case 'resting':
      return gameSeconds >= job.until
        ? { ...job, phase: 'driving', next: 0 }
        : job;
    case 'loading':
    case 'unloading':
      if (gameSeconds < job.until) return job;
      return {
        ...job,
        phase: 'driving',
        sacks: job.phase === 'loading' ? CART_LOAD : 0,
        next: job.next + 1,
      };
    case 'driving': {
      const stop = run.stops[job.next];
      if (stop && cart.along >= stop.along - AT_STOP)
        return {
          ...job,
          phase: stop.job === 'load' ? 'loading' : 'unloading',
          until: gameSeconds + stop.dwell,
        };
      if (!stop && cart.along >= run.route.length - AT_STOP)
        return { ...newCartJob(cart.departure, gameSeconds), sacks: job.sacks };
      return job;
    }
  }
}

/** The pace a driving cart wants (0 while it rests or dwells): the bot's speed limit on top of the road's. */
export function cartWants(job: CartJob, grade: number): number {
  return job.phase === 'driving' ? cartPace(grade, job.sacks > 0) : 0;
}

/** The tail seats free on a load: none once the sacks reach the tail. */
export function tailSeatsFree(sacks: number): readonly TailSeat[] {
  return sacks <= BULLOCK_CART.tailClear ? TAIL_SEATS : [];
}

/** Why someone may not climb onto a tail seat now, or undefined when they may (the record's boarding rules). */
export function boardRefusal(
  cart: { speed: number; sacks: number },
  seat: TailSeat,
  taken: ReadonlySet<TailSeat>,
): string | undefined {
  if (Math.abs(cart.speed) > STOPPED) return 'Wait for it to stop';
  if (!tailSeatsFree(cart.sacks).includes(seat))
    return 'The load fills the tail';
  if (taken.has(seat)) return 'Someone is sitting there';
  return undefined;
}

/** Getting off: only when the cart has stopped (jumping off a moving cart is refused in v1). */
export const alightRefusal = (cart: { speed: number }): string | undefined =>
  Math.abs(cart.speed) > STOPPED ? 'Wait for it to stop' : undefined;

/** A cart's pose on the ground: its middle (the axle) and the unit plan direction its pole points. */
export interface CartPose {
  x: number;
  z: number;
  dx: number;
  dz: number;
}

/** A point of the cart in the world's plan (the right hand of (dx, dz) is (−dz, dx), as the roads kit's). */
export function cartPoint(pose: CartPose, p: CartPoint): Spot & { up: number } {
  return {
    x: pose.x + pose.dx * p.ahead - pose.dz * p.right,
    z: pose.z + pose.dz * p.ahead + pose.dx * p.right,
    up: p.up,
  };
}

/** A named socket in the world (CART_SOCKETS), or undefined for a name the cart has not. */
export function cartSocket(pose: CartPose, name: string) {
  const p = CART_SOCKETS[name];
  return p ? cartPoint(pose, p) : undefined;
}

/** Where a rider is set down off the tail (a disconnect, or getting off): behind the cart, at the road's edge side. */
export function tailDrop(pose: CartPose): Spot {
  const back = BULLOCK_CART.bed.length / 2 + 0.6;
  return cartPoint(pose, { ahead: -back, right: -0.5, up: 0 });
}
