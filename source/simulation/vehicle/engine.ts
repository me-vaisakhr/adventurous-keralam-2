import {
  fullThrottleTorque,
  type EngineSpec as PublishedFigures,
} from '../engine-curve.js';
import { clamp } from './units.js';

/**
 * An engine from its published figures (engine-curve.ts) plus what makes it run: its flywheel, idle and choke
 * settings, friction and pumping, how the cylinders fill at part throttle, wear, cylinders and strokes (for its
 * firing rate), its fuel and how much it burns, and how long it must be cranked to catch. Pure; the numbers are
 * each vehicle's (rounded, unverified).
 */
export interface EngineFigures {
  published: PublishedFigures;
  /** Idle and stall (dragged below this it dies) (rpm). */
  idle: number;
  stall: number;
  /** Below this (rpm) it makes no torque. */
  floorRpm: number;
  /** Flywheel and crank (kg·m²). */
  inertia: number;
  /** The carburettor's idle opening, and how much the choke multiplies it (a fast idle). */
  idleThrottle: number;
  chokeOpening: number;
  /** Friction (N·m) wide open: a base and a share per rpm. */
  friction: { base: number; perRpm: number };
  /**
   * Pumping (N·m per rpm, at a shut throttle): drawing against a nearly closed throttle brakes the engine, by
   * `pumping × (1 − opening) × rpm` on top of its friction, so a shut throttle slows it hard and a wide open one not
   * at all.
   */
  pumping: number;
  /** How well the cylinders fill through a small opening when turning slowly. */
  fillSlope: number;
  /** The share of torque lost when worn out. */
  wearLoss: number;
  cylinders: number;
  strokes: 2 | 4;
  fuel: 'petrol' | 'diesel' | 'premix';
  /**
   * Fuel per kWh of indicated (gross) work (kg; friction and pumping count as work, so this is below a brake figure),
   * the fuel's density (kg/L), and an idle's worth on top (L/h).
   */
  perKwh: number;
  density: number;
  idleBurn: number;
}

/**
 * An engine started by an electric starter on the shared powertrain (powertrain.ts): its figures, the automatic
 * clutch's launch speed, the flare as it catches and how long it must be cranked to catch. A kick-started engine
 * (kick.ts) needs only `EngineFigures`.
 */
export interface EngineSpec extends EngineFigures {
  /** The automatic clutch's launch speed (rpm). */
  launch: number;
  /**
   * The flare as it catches: cranking, the manifold fills to the air's pressure, so its first firings breathe as
   * through `opening` (0–1) rather than the idle's, falling back to the throttle's own over `seconds` as the manifold
   * pumps down. The revs flare over the idle and settle. None when absent.
   */
  catchFlare?: { opening: number; seconds: number };
  /** Cranking (s) it needs to catch, cold and warm, with and without the choke; cold below this coolant (°C). */
  catchAfter: {
    coldChoke: number;
    cold: number;
    warmChoke: number;
    warm: number;
    coldBelow: number;
  };
}

/**
 * Friction and pumping (N·m) at `rpm` and `opening` 0–1: it slows itself, and the vehicle when the throttle is shut.
 * Wide open there is no pumping, so the published figures are net of the friction alone.
 */
export function engineFriction(
  spec: EngineFigures,
  rpm: number,
  opening: number,
): number {
  const turning = Math.max(0, rpm);
  return (
    spec.friction.base +
    spec.friction.perRpm * turning +
    spec.pumping * (1 - clamp(opening, 0, 1)) * turning
  );
}

/**
 * Torque (N·m) at `rpm` and `opening` 0–1 before its own friction and pumping: the published net plus the wide-open
 * friction, so the net at full throttle matches.
 */
export function engineTorque(
  spec: EngineFigures,
  rpm: number,
  opening: number,
  wear = 0,
): number {
  if (rpm < spec.floorRpm) return 0;
  const gross =
    fullThrottleTorque(spec.published, rpm) + engineFriction(spec, rpm, 1);
  // Slow, the cylinders fill well even through a small opening; fast, they need it wide open.
  const open = clamp(opening, 0, 1);
  const fill =
    1 -
    (1 - open) **
      (1 + spec.fillSlope * (spec.idle / Math.max(spec.floorRpm, rpm)) ** 2);
  return gross * fill * (1 - spec.wearLoss * clamp(wear, 0, 1));
}

/**
 * The opening (0–1) the engine breathes through `runningFor` seconds after catching, with the throttle at `opening`:
 * the catch's flare (`catchFlare`) while it lasts, otherwise the throttle's own.
 */
export function catchOpening(
  spec: EngineSpec,
  opening: number,
  runningFor: number,
): number {
  const flare = spec.catchFlare;
  if (!flare || runningFor >= flare.seconds) return opening;
  return Math.max(opening, flare.opening * (1 - runningFor / flare.seconds));
}

/** The throttle's opening 0–1: the idle setting (more on choke) plus the pedal. */
export function throttleOpening(
  spec: EngineFigures,
  pedal: number,
  choke: boolean,
): number {
  return clamp(
    spec.idleThrottle * (choke ? spec.chokeOpening : 1) +
      clamp(pedal, 0, 1) * (1 - spec.idleThrottle),
    0,
    1,
  );
}

/** Firing strokes a second at `rpm` (a four-stroke fires each cylinder every other turn). */
export function firingHz(spec: EngineFigures, rpm: number): number {
  return (
    ((Math.max(0, rpm) / 60) * spec.cylinders) / (spec.strokes === 4 ? 2 : 1)
  );
}

/** Seconds of cranking it needs to catch at this coolant temperature, choke and wear. */
export function crankingNeeded(
  spec: EngineSpec,
  coolant: number,
  choke: boolean,
  wear: number,
): number {
  const c = spec.catchAfter;
  const cold = coolant < c.coldBelow;
  const base = cold
    ? choke
      ? c.coldChoke
      : c.cold
    : choke
      ? c.warmChoke
      : c.warm;
  return base * (1 + 3 * clamp(wear, 0, 1));
}

/** Fuel (L/s) burnt making `watts` of work, plus the idle's. */
export function fuelBurn(
  spec: EngineFigures,
  watts: number,
  running: boolean,
): number {
  if (!running) return 0;
  return (
    ((Math.max(0, watts) / 1000) * (spec.perKwh / spec.density)) / 3600 +
    spec.idleBurn / 3600
  );
}
