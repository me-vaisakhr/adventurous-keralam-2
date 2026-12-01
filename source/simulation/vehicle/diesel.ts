import { fullThrottleTorque } from '../engine-curve.js';
import { engineFriction, type EngineFigures } from './engine.js';
import { clamp } from './units.js';

/**
 * The diesel add-on (vehicle framework design, Add-ons: `diesel?`), from the jeep's own engine, moved here unchanged: the
 * glow plugs heated on the key's heat position and cooling off it; it fires once cranked fast enough with its chambers
 * hot enough (the plugs hot, or a warm engine); no ignition to cut, so the stop knob stops it by cutting its fuel; the
 * governor holding its idle, giving what the pedal asks and cutting the fuel over the top; its torque the fuel rack's
 * share of the published curve (no throttle plate: no pumping); its compression holding it stopped (in gear on a hill)
 * and mostly given back once turning; the starter's geared torque from the battery's volts; run dry, air in its lines
 * until bled (`dieselFed`). Pure; each diesel gives its own figures.
 */

/** The key: off, on, held at heat for the glow plugs, held at start to crank. */
export type DieselKey = 'off' | 'on' | 'heat' | 'start';

export interface DieselSpec {
  /** The glow plugs: seconds to heat fully held at heat, and to cool; hot enough to fire it past this share. */
  glow: { heat: number; cool: number; hot: number };
  /** Warmer than this (°C) it fires without the plugs. */
  warm: number;
  /** The starter's cranking speed (rpm); it fires cranked past this share of it. */
  crank: number;
  catchShare: number;
  /** The governor: the idle (rpm) it holds with this much fuel and gain (fuel per rpm short), cut off past the redline over `cutoff` rpm. */
  governor: {
    idle: number;
    idleFuel: number;
    gain: number;
    redline: number;
    cutoff: number;
  };
  /** Its compression holding it stopped (N·m), less this share worn out. */
  compression: number;
  compressionWear: number;
  /** The starter: its torque at the crank (N·m) on full volts, falling to none at `overrun` × the cranking speed; its draw (A·h/s). */
  starter: { torque: number; overrun: number; draw: number };
  /** The battery gives full volts above `full` A·h, a share below; under `least` of full it cannot crank. */
  battery: { full: number; least: number };
}

/** The glow plugs' heat 0–1 after `dt` (s): heating while the key is held at heat, cooling otherwise. */
export function stepGlow(
  spec: DieselSpec,
  glow: number,
  heating: boolean,
  dt: number,
): number {
  return heating
    ? Math.min(1, glow + dt / spec.glow.heat)
    : Math.max(0, glow - dt / spec.glow.cool);
}

/** The battery's volts as a share of full (0–1) at `charge` (A·h). */
export function dieselVolts(spec: DieselSpec, charge: number): number {
  return charge > spec.battery.full ? 1 : charge / spec.battery.full;
}

/** Whether the starter can turn it on these volts. */
export const canCrank = (spec: DieselSpec, volts: number): boolean =>
  volts > spec.battery.least;

/** Its chambers hot enough to fire: the glow plugs hot, or the engine warm. */
export const chambersHot = (
  spec: DieselSpec,
  glow: number,
  coolant: number,
): boolean => glow > spec.glow.hot || coolant > spec.warm;

/** Cranked past its catching speed (rpm). */
export const crankedFast = (spec: DieselSpec, rpm: number): boolean =>
  rpm > spec.crank * spec.catchShare;

/**
 * The governor's fuel rack 0–1 at `rpm` with the pedal at `pedal`: at least what holds the idle (more the further it
 * sags), what the pedal asks above that, cut off over the redline.
 */
export function governorRack(
  spec: DieselSpec,
  rpm: number,
  pedal: number,
): number {
  const g = spec.governor;
  return (
    clamp(Math.max(pedal, g.idleFuel + (g.idle - rpm) * g.gain), 0, 1) *
    (rpm > g.redline ? Math.max(0, 1 - (rpm - g.redline) / g.cutoff) : 1)
  );
}

/** Its pumping and friction (N·m) at `rpm`: a diesel has no throttle plate, so no pumping; its compression brakes it hard off the fuel. */
export const dieselFriction = (figures: EngineFigures, rpm: number): number =>
  engineFriction(figures, rpm, 1);

/** The diesel's torque (N·m) at `rpm` and its rack 0–1: the published net plus its friction, by the rack; a worn engine makes less. */
export function dieselTorque(
  figures: EngineFigures,
  rpm: number,
  rack: number,
  wear = 0,
): number {
  if (rpm < figures.floorRpm) return 0;
  const gross =
    fullThrottleTorque(figures.published, rpm) + dieselFriction(figures, rpm);
  return gross * clamp(rack, 0, 1) * (1 - figures.wearLoss * wear);
}

/** The starter's geared torque at the crank (N·m) on `volts` (0–1), falling off as it nears its cranking speed. */
export function starterTorque(
  spec: DieselSpec,
  volts: number,
  rpm: number,
): number {
  return Math.max(
    0,
    spec.starter.torque *
      volts *
      (1 - rpm / (spec.crank * spec.starter.overrun)),
  );
}

/** What its compression holds it with stopped (N·m), less as it wears. */
export const compressionHold = (spec: DieselSpec, wear: number): number =>
  spec.compression * (1 - spec.compressionWear * wear);

/**
 * What slows it turning (N·m, 0 still): its friction and, while it turns slowly, its compression (`holding`, mostly
 * given back each turn once it spins past about 60 rpm).
 */
export function turningFriction(
  figures: EngineFigures,
  rpm: number,
  holding: number,
  spinning: boolean,
): number {
  return spinning
    ? dieselFriction(figures, rpm) + holding * Math.max(0, 1 - rpm / 60)
    : 0;
}

/**
 * The injection pump fed: diesel in the tank and no air in its lines. Run dry while it runs, it draws air into the pump
 * and its lines (airlocked): refilled, it still will not fire until the system is bled (the Workshop's job; bleeding
 * by the lift pump's hand primer is deferred).
 */
export const dieselFed = (fuel: number, airlocked: boolean): boolean =>
  fuel > 0 && !airlocked;
