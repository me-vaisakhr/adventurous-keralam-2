import type { EnginePhase } from './powertrain.js';
import type { SuspensionSpec } from './suspension.js';
import {
  crankChug,
  JUDDER,
  SHAKE_PHASE_WRAP,
  type MountSpec,
} from './vibration.js';

/**
 * The body rolling on its springs with the engine: the slow rock you see from outside as a car starts, revs and
 * stops, worked out as two coupled springs. The engine and gearbox roll about the crank on their rubber mounts; the
 * body rolls on its springs at the wheels; each turns the other through the mounts. What drives them is the engine's
 * reaction torque on its block: a longitudinal crank spinning up turns the block (and through the mounts the body) the
 * other way, so catching, flaring and blipping roll the body over, and the revs falling, or the engine stopping, roll
 * it back; cranking, and the last turns as it stops, each cylinder's compression against the crank pushes the block
 * back and forth (the starter's chug; the stop's judder), every other one hardest. The firing shake (25–100 Hz) is not
 * here: the body hardly answers so fast, and it is drawn as a stand-in (vibration.ts).
 *
 * Its frame is the suspension's: roll + right side up (suspension.ts). The B-series turns clockwise seen from the
 * front, so spinning up rolls the right side down. Under steady load in gear the powertrain's lean is answered at the
 * rear axle and leaves the body level, so only the spin's change (and the compressions) drive it. Integrated at 240 Hz
 * substeps between frames, the shake's phase advanced evenly across them, so a frame's length does not change it.
 * Allocates nothing. Rounded, unverified figures; the true roll is a fraction of a degree.
 */

/** The powertrain on its mounts, beyond the mounts' stiffness (`MountSpec`): one vehicle's figures. */
export interface PowertrainRoll {
  /** The engine and gearbox's roll inertia about the crank (kg·m²), and the mounts' damping (N·m·s/rad). */
  inertia: number;
  damping: number;
  /** A cylinder's compression against the crank at its hardest (N·m), turning slowly. */
  compression: number;
  /** How many times stiffer the mounts are worn out, collapsed onto their stops. */
  bottomed: number;
}

export interface BodyRockSpec {
  /** The body's roll inertia (kg·m²), and its springs' roll stiffness (N·m/rad) and damping (N·m·s/rad). */
  body: { inertia: number; stiffness: number; damping: number };
  /** The engine and gearbox rolling about the crank: inertia, the mounts' stiffness and damping. */
  engine: { inertia: number; stiffness: number; damping: number };
  /** The crank and flywheel's inertia (kg·m²): their spin's change turns the block the other way. */
  rotating: number;
  compression: number;
  bottomed: number;
  /**
   * A single's firing felt one stroke at a time (left out: none, as for a multi whose firings run together): each
   * firing's gas push turns the block back as a pulse (N·m at its hardest, net of its mean so it leaves no lean),
   * full at `idle` (rad/s) and less as the revs rise and the flywheel smooths it (by the square of idle over spin).
   */
  firing?: { torque: number; idle: number };
  /**
   * Kick- or pull-started (no starter's spin-up): a jump in the spin, the kick throwing the crank round in a moment,
   * gives the block its equal and opposite turn at once (angular momentum), rather than being taken as a new state.
   */
  kicked?: boolean;
  /** The stop's judder: how long its compressions last and take to grow (s); left out, the shake's (`JUDDER`). */
  stop?: { lasts: number; grows: number };
}

/** The rock now: the body's roll (rad, + right side up) and the engine's (rad, the same frame), and their rates. */
export interface BodyRock {
  roll: number;
  rollV: number;
  engine: number;
  engineV: number;
  /** The engine's spin (rad/s) and the shake's phase (rad) at the last step, for the change across the next. */
  spin: number;
  phase: number;
  primed: boolean;
}

export interface BodyRockInput {
  phase: EnginePhase;
  /** The engine's spin now (rad/s), and the shake's phase now (rad: the car's `shakePhase`). */
  engineSpin: number;
  shakePhase: number;
  /** Since it stopped turning (s): the judder's time. */
  stoppedFor: number;
  /** The mounts' condition 0–1 (1 new): worn, they collapse onto their stops and pass more on. */
  mounts: number;
}

/**
 * Steps a second; the longest step taken whole (s), past which a stalled frame is cut short; and the fastest spin-up
 * (rad/s²) taken as one: a bigger change is a new state put in its place (the Workshop's), not the engine's doing.
 */
const RATE = 240;
const LONGEST = 0.1;
const FASTEST_SPIN_UP = 3000;

/**
 * The body's rock spec from its suspension (the roll stiffness and damping are the corners' springs and dampers at
 * their distances across), its mounts' stiffness, its powertrain's roll figures and its flywheel's inertia.
 */
export function bodyRockSpec<K extends string>(
  suspension: SuspensionSpec<K>,
  mounts: MountSpec,
  roll: PowertrainRoll,
  rotating: number,
): BodyRockSpec {
  let stiffness = 0;
  let damping = 0;
  for (const k of suspension.order) {
    const corner = suspension.corners[k];
    stiffness += corner.spring * corner.across * corner.across;
    damping += corner.damper * corner.across * corner.across;
  }
  return {
    body: { inertia: suspension.rollInertia, stiffness, damping },
    engine: {
      inertia: roll.inertia,
      stiffness: mounts.stiffness,
      damping: roll.damping,
    },
    rotating,
    compression: roll.compression,
    bottomed: roll.bottomed,
  };
}

/** At rest, level, waiting for its first step to take the engine's spin and phase. */
export function newBodyRock(): BodyRock {
  return {
    roll: 0,
    rollV: 0,
    engine: 0,
    engineV: 0,
    spin: 0,
    phase: 0,
    primed: false,
  };
}

/** The engine's roll on its mounts relative to the body (rad, + right side up): what the open bonnet shows. */
export const engineRockOnMounts = (s: BodyRock): number => s.engine - s.roll;

/** How hard the compressions push now, 0–1: cranking fully; stopping, grown out of nothing and dying away. */
function compressionShare(
  input: BodyRockInput,
  stop: { lasts: number; grows: number },
): number {
  if (input.phase === 'cranking') return 1;
  if (input.phase !== 'stopped' || input.stoppedFor >= stop.lasts) return 0;
  const grown = Math.min(1, input.stoppedFor / stop.grows);
  return grown * (1 - input.stoppedFor / stop.lasts);
}

/** The mean of `firingPulse` over a firing: (1/2π)·∫₀^π sin³ = 2/(3π). */
const PULSE_MEAN = 2 / (3 * Math.PI);
/** A firing's push at phase `phase` (rad, a firing a turn of it), 0–1: sharp on its power stroke, nothing between. */
const firingPulse = (phase: number): number =>
  Math.max(0, Math.sin(phase)) ** 3;

/**
 * Steps the rock `seconds` (in 240 Hz substeps; a step over 0.1 s is cut to 0.1 s) from the car's state now. The first
 * step only takes the spin and phase it starts from, as does a step whose spin jumps faster than any engine spins up.
 * Mutates `s`; allocates nothing.
 */
export function stepBodyRock(
  spec: BodyRockSpec,
  s: BodyRock,
  input: BodyRockInput,
  seconds: number,
): void {
  if (!(seconds > 0)) return;
  if (!s.primed) {
    s.spin = input.engineSpin;
    s.phase = input.shakePhase;
    s.primed = true;
  }
  const span = Math.min(seconds, LONGEST);
  const steps = Math.max(1, Math.ceil(span * RATE));
  const dt = span / steps;
  // The block turns against the crank's spin-up (N·m), evenly over the step.
  const spinUp = (input.engineSpin - s.spin) / span;
  const jumped = Math.abs(spinUp) > FASTEST_SPIN_UP;
  const reaction = jumped ? 0 : -spec.rotating * spinUp;
  // Kicked over, the jump up is the kick's: the block takes the crank's turn the other way, at once.
  if (jumped && spec.kicked === true && spinUp > 0)
    s.engineV -=
      (spec.rotating * (input.engineSpin - s.spin)) / spec.engine.inertia;
  // The phase's advance across the step, unwrapped (it only goes forward).
  const advance =
    (((input.shakePhase - s.phase) % SHAKE_PHASE_WRAP) + SHAKE_PHASE_WRAP) %
    SHAKE_PHASE_WRAP;
  const push = spec.compression * compressionShare(input, spec.stop ?? JUDDER);
  // A single's firings, full at idle, smoothing out with the revs.
  const fire =
    spec.firing !== undefined && input.phase === 'running'
      ? spec.firing.torque *
        Math.min(1, spec.firing.idle / Math.max(1, input.engineSpin)) ** 2
      : 0;
  // Worn out, the mounts sit on their stops: stiffer and deader.
  const wear = 1 - Math.min(1, Math.max(0, input.mounts));
  const stiff = 1 + (spec.bottomed - 1) * wear;
  const mountK = spec.engine.stiffness * stiff;
  const mountC = spec.engine.damping;
  const { body, engine } = spec;
  for (let step = 1; step <= steps; step += 1) {
    const phase = s.phase + (advance * step) / steps;
    let compression = push > 0 ? push * crankChug(phase) * Math.sin(phase) : 0;
    if (fire > 0) compression -= fire * (firingPulse(phase) - PULSE_MEAN);
    const twist = s.engine - s.roll;
    const twistV = s.engineV - s.rollV;
    const mount = mountK * twist + mountC * twistV;
    const engineA = (reaction + compression - mount) / engine.inertia;
    const rollA =
      (mount - body.stiffness * s.roll - body.damping * s.rollV) / body.inertia;
    s.engineV += engineA * dt;
    s.rollV += rollA * dt;
    s.engine += s.engineV * dt;
    s.roll += s.rollV * dt;
  }
  s.spin = input.engineSpin;
  s.phase = input.shakePhase;
}
