import { clamp } from './units.js';

/**
 * The premix two-stroke add-on (framework design, Add-ons: `twoStroke`): the Chetak's and the autorickshaw's engines
 * are lubricated by oil mixed into their petrol (2T oil at about 40:1). Too little oil and the piston seizes once the
 * head is hot; too much and it smokes and fouls its plug, which then misfires; long idling fouls the plug too, and a
 * fast run burns it clean. A choked warm engine floods (kick.ts), and the flood clears by itself over time. A
 * two-stroke always smokes a little (it burns its oil), more worked hard, cold, choked, over-oiled, worn or fouled.
 * Pure; the state (`mix`, `plug`, `flooded`, the head's heat) is the vehicle's. Rounded, unverified.
 */
export interface TwoStrokeSpec {
  /** The oil's share in the petrol: right (about 40:1), and below which it starves; a starved engine seizes above `seizeAbove` °C. */
  mix: { right: number; starves: number };
  seizeAbove: number;
  /**
   * The plug's fouling a second: per share of oil over the right mix (`oily`), idling below `idleBelow` rpm (`idle`),
   * and burnt clean above it by `burn` × rpm / `burnAt`. Fouled past `misfireFrom`, it misfires by its fouling less
   * `misfireLess`.
   */
  plug: {
    oily: number;
    idleBelow: number;
    idle: number;
    burn: number;
    burnAt: number;
    misfireFrom: number;
    misfireLess: number;
  };
  /** A flood clears by itself at this share a second. */
  floodClears: number;
  /** The smoke's shares: always (at the right mix), worked hard, cold (below `coldBelow` °C), choked, worn, fouled. */
  smoke: {
    base: number;
    load: number;
    cold: number;
    coldBelow: number;
    choke: number;
    wear: number;
    plug: number;
  };
}

/** What the premix add-on reads and changes of a vehicle's engine. */
export interface Premixed {
  mix: number;
  plug: number;
  flooded: number;
  wear: number;
  head: number;
}

/** What a fouled plug's misfires need (any engine's plug: a four-stroke's too, the Bullet's). */
export interface MisfireSpec {
  plug: Pick<TwoStrokeSpec['plug'], 'misfireFrom' | 'misfireLess'>;
}

/**
 * Whether this firing fires (1) or the fouled plug misses it (0); a clean enough plug always fires and draws no random.
 * Any engine's plug fouls and misses so (the Bullet's four-stroke too), so it takes only the misfire figures.
 */
export function fires(
  spec: MisfireSpec,
  plug: number,
  random: () => number,
): number {
  return plug > spec.plug.misfireFrom
    ? random() < plug - spec.plug.misfireLess
      ? 0
      : 1
    : 1;
}

/** Whether a running engine seizes now: starved of oil with its head hot. */
export const seizes = (
  spec: TwoStrokeSpec,
  mix: number,
  head: number,
): boolean => mix < spec.mix.starves && head > spec.seizeAbove;

/** The plug's fouling after `dt` seconds running at `rpm` on this `mix`. */
export function foulPlug(
  spec: TwoStrokeSpec,
  plug: number,
  mix: number,
  rpm: number,
  dt: number,
): number {
  const { plug: p } = spec;
  const oily = Math.max(0, mix - spec.mix.right) / spec.mix.right;
  return clamp(
    plug +
      (oily * p.oily +
        (rpm < p.idleBelow ? p.idle : -p.burn * (rpm / p.burnAt))) *
        dt,
    0,
    1,
  );
}

/** The flood after `dt` seconds of clearing by itself. */
export const clearFlood = (
  spec: TwoStrokeSpec,
  flooded: number,
  dt: number,
): number => Math.max(0, flooded - spec.floodClears * dt);

/** The exhaust's smoke 0–1 at a `load` 0–1, choked or not; none unless running. */
export function twoStrokeSmoke(
  spec: TwoStrokeSpec,
  engine: Pick<Premixed, 'mix' | 'wear' | 'plug' | 'head'>,
  running: boolean,
  load: number,
  choke: boolean,
): number {
  if (!running) return 0;
  const s = spec.smoke;
  return clamp(
    s.base * (engine.mix / spec.mix.right) +
      s.load * clamp(load, 0, 1) +
      (engine.head < s.coldBelow ? s.cold : 0) +
      (choke ? s.choke : 0) +
      s.wear * engine.wear +
      s.plug * engine.plug,
    0,
    1,
  );
}
