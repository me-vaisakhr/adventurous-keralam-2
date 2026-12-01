/**
 * A vehicle's electrics: the battery (A·h; its voltage sags with its charge and the current drawn), the dynamo or
 * alternator charging it above its cut-in and lifting the system's volts towards its regulator's, the loads switched
 * on, and the ignition's spark: a coil needs the battery's volts, a magneto makes its own from the engine's turning
 * (the autorickshaw, the Chetak). Rounded, unverified.
 */
import type { ElectricStarter } from './starter.js';
import { clamp } from './units.js';

/** The loads a vehicle can switch on, in the order they are summed. */
export const LOADS = [
  'headlamps',
  'sidelamps',
  'brakeLamps',
  'indicators',
  'horn',
  'wipers',
  'dashLamps',
  'interiorLamp',
] as const;

export type Load = (typeof LOADS)[number];

/**
 * A coil fed from the battery: it sparks from `minVolts` up (drawing `amps`); a coil that sparks weakly below
 * `weak.below` volts sparks at `weak.spark` of its strength there (a low battery: a kick may not catch on it).
 */
export interface CoilIgnition {
  kind: 'coil';
  amps: number;
  minVolts: number;
  weak?: { below: number; spark: number };
}

export type Ignition = CoilIgnition | { kind: 'magneto'; minRpm: number };

/**
 * The EMG add-on (framework design, Add-ons: `emg`; the Bullet's): the key's third position feeds the coil straight
 * off the alternator, so a kicked engine sparks with the battery flat or gone, at `spark` of a good battery's strength.
 */
export interface EmgSpec {
  spark: number;
}

/** Where a coil ignition's key is: off, on (the coil off the battery), or EMG (off the alternator, `EmgSpec`). */
export type IgnitionKey = 'off' | 'on' | 'emg';

export interface ElectricsSpec {
  battery: { ah: number };
  charger: {
    kind: 'dynamo' | 'alternator';
    amps: number;
    cutIn: number;
    full: number;
  };
  ignition: Ignition;
  starter: ElectricStarter;
  /** Each load's draw (A). */
  loads: Readonly<Record<Load, number>>;
}

/** The battery's voltage (V) at `charge` of `ah`, sagging with `amps` drawn (a 160 A starter pulls a flat one under 10 V). */
export function batteryVolts(ah: number, charge: number, amps: number): number {
  if (ah <= 0) return 0;
  const share = clamp(charge / ah, 0, 1);
  return 11.7 + share - (Math.max(0, amps) / 160) * (2.2 - 1.2 * share);
}

/**
 * The charging current (A) at `rpm`: nothing below the cut-in, all of it by `full`. A charger whose `full` is no
 * higher than its cut-in has no ramp: it gives everything from the cut-in.
 */
export function chargingAmps(spec: ElectricsSpec, rpm: number): number {
  const { amps, cutIn, full } = spec.charger;
  if (full <= cutIn) return rpm >= cutIn ? amps : 0;
  return amps * clamp((rpm - cutIn) / (full - cutIn), 0, 1);
}

/** The current (A) the loads that are on draw. */
export function loadAmps(
  spec: ElectricsSpec,
  on: Partial<Record<Load, boolean>>,
): number {
  let amps = 0;
  for (const load of LOADS) if (on[load] === true) amps += spec.loads[load];
  return amps;
}

/** Whether the ignition makes a spark: a coil on `volts`, a magneto on `rpm`. */
export function sparks(
  spec: ElectricsSpec,
  volts: number,
  rpm: number,
): boolean {
  return ignitionSparks(spec.ignition, volts, rpm);
}

/**
 * Whether an ignition makes a spark on its own: a coil on the battery's `volts`, a magneto on the engine's `rpm` (a
 * kick-started two-stroke without a battery: its flywheel magneto sparks once it turns fast enough, and its cut-out
 * shorts it to stop the engine).
 */
export function ignitionSparks(
  ignition: Ignition,
  volts: number,
  rpm: number,
): boolean {
  return ignition.kind === 'coil'
    ? volts >= ignition.minVolts
    : rpm >= ignition.minRpm;
}

/**
 * How strong a spark is (0–1): none with the key off; on EMG the add-on's strength whatever the battery; on, a coil's on
 * the battery's `volts` (weak below its `weak` volts, none below `minVolts`) or a magneto's on `rpm`. With no EMG
 * add-on the EMG position sparks as on.
 */
export function sparkStrength(
  ignition: Ignition,
  emg: EmgSpec | undefined,
  key: IgnitionKey,
  volts: number,
  rpm: number,
): number {
  if (key === 'off') return 0;
  if (key === 'emg' && emg) return emg.spark;
  if (!ignitionSparks(ignition, volts, rpm)) return 0;
  return ignition.kind === 'coil' &&
    ignition.weak !== undefined &&
    volts < ignition.weak.below
    ? ignition.weak.spark
    : 1;
}

/** The charge (A·h) after `amps` (+ charging) for `seconds`, within the battery. */
export function stepCharge(
  ah: number,
  charge: number,
  amps: number,
  seconds: number,
): number {
  return clamp(charge + (amps * seconds) / 3600, 0, ah);
}

/** The regulator holds the system at about this (V) while the dynamo or alternator charges fully. */
export const REGULATED_VOLTS = 14;

/**
 * The system's voltage (V), what the lamps and gauges see: the battery's at `charge` of `ah` sagging under
 * `loadAmps`, raised towards the regulated 14 V by the share of its full current the charger gives (`chargingAmps` of
 * `charger.amps`). With no battery (`ah` 0) there are no volts: a dynamo cannot run the car's electrics on its own.
 */
export function systemVolts(
  ah: number,
  charge: number,
  loadAmps: number,
  chargingAmps: number,
  charger: ElectricsSpec['charger'],
): number {
  if (ah <= 0) return 0;
  const battery = batteryVolts(ah, charge, loadAmps);
  const share = charger.amps > 0 ? clamp(chargingAmps / charger.amps, 0, 1) : 0;
  return battery + (Math.max(battery, REGULATED_VOLTS) - battery) * share;
}

/**
 * A filament's glow 0–1 by its voltage: full on the charging system's 14 V, about seven tenths on a good battery alone
 * (12.6 V), dull below 10 V and out at 9.
 */
export function lampGlow(volts: number): number {
  return clamp((volts - 9) / (REGULATED_VOLTS - 9), 0, 1);
}
