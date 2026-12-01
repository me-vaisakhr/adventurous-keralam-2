import type { KitVehicle } from './kit/definition.js';
import { RPM } from './units.js';

/**
 * The kick-start add-on (framework design, Add-ons: `kick`): no battery, no starter motor; the rider stamps the lever
 * down and the engine spins over for a moment. It may catch: it needs fuel through the tap, a spark, a mixture right for
 * its warmth (the choke out cold, in warm: choked warm, each kick floods it), a clean enough plug, not flooded, and it
 * catches less often worn. One kick is one chance (a random draw). The Chetak is the first; the autorickshaw's pull
 * lever works the same. Rounded, unverified.
 */
export interface KickSpec {
  /** A kick spins it to about this (rpm) for a moment; caught, it runs at this share of its idle. */
  rpm: number;
  catchesAt: number;
  /** Cold below this head temperature (°C). */
  coldBelow: number;
  /** The mixture's chance (0–1) cold or warm, with or without the choke. */
  mixture: { coldChoke: number; cold: number; warmChoke: number; warm: number };
  /** Choked warm, each kick floods it by this much (0–1). */
  chokeFloods: number;
  /** Worn out, it catches this share less often. */
  wearLoss: number;
  /** Flooded past this, a kick that fails says so. */
  floodedFrom: number;
}

/** What a kick reads and changes of a vehicle's engine. */
export interface Kickable extends KitVehicle {
  engine: 'stopped' | 'running' | 'seized';
  engineSpin: number;
  runningFor: number;
  flooded: number;
  plug: number;
  wear: number;
  head: number;
}

/**
 * What the rider has set for the kick: whether fuel reaches it, the choke, and whether the ignition sparks; `mixture`,
 * when given, is the carburettor's own chance in place of the spec's (a tickled float bowl's, the Bullet's).
 */
export interface KickSetting {
  fuelled: boolean;
  choke: boolean;
  spark: boolean;
  mixture?: number;
}

/** The chance (0–1) a kick catches, and floods a choked warm engine first. Mutates `engine.flooded`. */
export function kickChance(
  spec: KickSpec,
  engine: Kickable,
  setting: KickSetting,
): number {
  const cold = engine.head < spec.coldBelow;
  if (setting.choke && !cold)
    engine.flooded = Math.min(1, engine.flooded + spec.chokeFloods);
  const { mixture } = spec;
  const rich =
    setting.mixture ??
    (cold
      ? setting.choke
        ? mixture.coldChoke
        : mixture.cold
      : setting.choke
        ? mixture.warmChoke
        : mixture.warm);
  return (
    (setting.fuelled ? 1 : 0) *
    rich *
    (1 - engine.plug) *
    (1 - engine.flooded) *
    (1 - spec.wearLoss * engine.wear) *
    (setting.spark ? 1 : 0)
  );
}

/**
 * One kick on a stopped engine at `idle` rpm: it spins over and catches on a draw under its chance ('caught'), or not
 * ('flooded' when flooded, else `missed`, 'kicked' by default). Mutates `engine`, its events included.
 */
export function kickOver(
  spec: KickSpec,
  idle: number,
  engine: Kickable,
  setting: KickSetting,
  random: () => number,
  missed = 'kicked',
): void {
  engine.engineSpin = spec.rpm / RPM;
  const chance = kickChance(spec, engine, setting);
  if (random() < chance) {
    engine.engine = 'running';
    engine.runningFor = 0;
    engine.engineSpin = (idle * spec.catchesAt) / RPM;
    engine.events.push('caught');
  } else
    engine.events.push(engine.flooded > spec.floodedFrom ? 'flooded' : missed);
}
