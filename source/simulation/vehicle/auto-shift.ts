import type { EngineSpec as PublishedFigures } from '../engine-curve.js';
import type { GearboxSpec } from './gearbox.js';
import { clamp, RPM } from './units.js';

/**
 * The gears changed for the player (the Gears: Automatic setting): they hold the throttle (W) and the brake (S) and it
 * picks the gear, any vehicle's, from its ratios and its engine's published figures. It reads the engine's speed off
 * the road's in each gear (a slipping clutch would hide it otherwise), so it knows what every gear would turn at.
 *
 * - Up: at an rpm that rises with the throttle, from just under the torque peak (or 2.2 × idle) on a light foot to
 *   halfway from the power peak to the redline (at most 95 % of it) flat out; only if the next gear turns at least the
 *   hysteresis over where it would change down, and on a climb (pressing on but not gaining speed) only if the next
 *   gear keeps the engine at its torque peak. Turned past 97 % of the redline it always goes up.
 * - Down: when the engine sinks below 1.5 × idle on a light foot, up to 80 % of its torque peak flat out, into the
 *   highest gear that lifts it clear by the hysteresis (on a gated box; a sequential one steps one at a time), never
 *   into a gear that would turn past where it changes up. A stamped throttle (from under half to 85 % within half a
 *   second) kicks down to the lowest gear that stays under that same mark.
 * - At least `AUTO_SHIFT.gap` seconds between changes (a kick-down or a stop, `kickGap`).
 * - It holds the gear with the driven wheels off the ground or spinning.
 * - Rolling to a stop off the throttle it goes down to first (the automatic clutch presses the pedal near a stop).
 * - At a standstill: the throttle in neutral or reverse picks first; the brake held there for half a second picks
 *   reverse (where it can then back up on S, `autoPedals`). With the engine off it touches nothing.
 * - A gear the player chose themselves (E/Q, a gear button) is held for `AUTO_SHIFT.hold` seconds (`holdGear`), then it
 *   carries on; only past 97 % of the redline does it change up over them.
 *
 * It decides; the vehicle makes the change through its own gear-change path (so the clutch dips and the notices are a
 * manual change's). A moving change on a sequential box is one step of the forward gears in their ratios' order, so a
 * motorcycle's neutral between first and second is passed over; the standstill choices (first, reverse) name the gear
 * and the vehicle goes there its own way. Pure apart from mutating the state it is given; allocates only its answer.
 */
export interface AutoShiftSpec<G extends string> {
  gearbox: GearboxSpec<G>;
  /** The reduction after the gearbox (final drive, axle, transfer case): 1 when the ratios are already overall. */
  finalDrive: number;
  /** The driven wheel's rolling radius (m). */
  wheelRadius: number;
  /** The engine's published figures (idle, redline, torque and power peaks' rpm). */
  engine: PublishedFigures;
}

export interface AutoShift {
  /** Seconds since its last change (or the player's). */
  since: number;
  /** Seconds the vehicle has stood still with the brake held and the throttle off. */
  braked: number;
  /** Seconds since the throttle was last under `AUTO_SHIFT.kickFrom` (for a stamped throttle). */
  sinceLight: number;
  /** Seconds left of holding a gear the player chose. */
  hold: number;
}

export interface AutoShiftInput<G extends string> {
  gear: G;
  /** Forward speed (m/s; negative rolling back). */
  speed: number;
  /** The throttle (W) and the brake (S), 0–1, as the player presses them (in reverse too: see `autoPedals`). */
  throttle: number;
  brake: number;
  /** Whether the engine is running. */
  running: boolean;
  /** Whether the driven wheels are on the ground, and whether they spin. */
  grounded: boolean;
  spinning: boolean;
  /** Forward acceleration (m/s²), to tell a climb; left out, it never holds a gear for one. */
  accel?: number | undefined;
}

export type AutoShiftReason =
  | 'up'
  | 'down'
  | 'kickdown'
  | 'stopping'
  | 'pull-away'
  | 'reverse';

export interface AutoShiftDecision<G extends string> {
  to: G;
  why: AutoShiftReason;
}

export const AUTO_SHIFT = {
  /** Seconds between changes; after a kick-down, or stepping down to a stop. */
  gap: 1,
  kickGap: 0.4,
  /** How long a gear the player chose is held (s). */
  hold: 4,
  /** Slower than this (m/s) counts as standing still; rolling to a stop under this it goes down to first. */
  standstill: 0.3,
  stopBelow: 1,
  /** The brake held at a standstill this long (s) picks reverse. */
  reverseAfter: 0.5,
  /** In reverse the brake key backs it up at up to this throttle (a held key is all or nothing). */
  reverseThrottle: 0.5,
  /** The throttle and the brake count as pressed from these. */
  throttleOn: 0.05,
  brakeOn: 0.2,
  /** A kick-down: the throttle at or past `kickAt`, under `kickFrom` within the last `kickWithin` seconds. */
  kickAt: 0.85,
  kickFrom: 0.5,
  kickWithin: 0.5,
  /** Pressing on past `climbThrottle` and gaining less than `climbAccel` (m/s²) is a climb. */
  climbThrottle: 0.5,
  climbAccel: 0.15,
  /** At this share of the redline it changes up whatever else holds it. */
  overRev: 0.97,
  /** The throttle's span that the change points move over (under the first, a light foot; from the second, flat out). */
  lightFoot: 0.1,
  flatOut: 0.9,
} as const;

/** Where it changes, from an engine's figures (rpm): up and down on a light foot and flat out, and the hysteresis. */
export interface ShiftPoints {
  lightUp: number;
  fullUp: number;
  lightDown: number;
  fullDown: number;
  hysteresis: number;
}

export function shiftPoints(engine: PublishedFigures): ShiftPoints {
  const { idle, redline } = engine;
  return {
    lightUp: Math.max(idle * 2.2, engine.torque.rpm * 0.9),
    fullUp: Math.min(
      redline * 0.95,
      engine.power.rpm + 0.5 * Math.max(0, redline - engine.power.rpm),
    ),
    lightDown: idle * 1.5,
    fullDown: engine.torque.rpm * 0.8,
    hysteresis: redline * 0.06,
  };
}

export function newAutoShift(): AutoShift {
  return {
    since: AUTO_SHIFT.gap,
    braked: 0,
    sinceLight: AUTO_SHIFT.kickWithin * 2,
    hold: 0,
  };
}

/** The player chose a gear themselves (E/Q, a gear button): it is held for `AUTO_SHIFT.hold` seconds. Mutates `state`. */
export function holdGear(state: AutoShift): void {
  state.hold = AUTO_SHIFT.hold;
  state.since = 0;
}

/**
 * The pedals the vehicle gets with the gears automatic: in reverse the brake key backs it up and the throttle key
 * brakes (so holding S at a standstill picks reverse and then reverses, at up to `AUTO_SHIFT.reverseThrottle`), as a
 * phone player expects; in any other gear
 * they are as pressed.
 */
export function autoPedals<G extends string>(
  box: GearboxSpec<G>,
  gear: G,
  throttle: number,
  brake: number,
): { throttle: number; brake: number } {
  return box.reverse !== undefined && gear === box.reverse
    ? { throttle: brake * AUTO_SHIFT.reverseThrottle, brake: throttle }
    : { throttle, brake };
}

/** The forward gears, lowest (the largest ratio) first, whatever order the lever steps through them in. */
export function forwardGears<G extends string>(box: GearboxSpec<G>): G[] {
  return box.order
    .filter((gear) => box.ratios[gear] > 0)
    .sort((a, b) => box.ratios[b] - box.ratios[a]);
}

/** The gear to change into this step, if any. Mutates `state` (its timers, and `since` when it decides). */
export function stepAutoShift<G extends string>(
  spec: AutoShiftSpec<G>,
  state: AutoShift,
  input: AutoShiftInput<G>,
  seconds: number,
): AutoShiftDecision<G> | undefined {
  const s = Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
  const box = spec.gearbox;
  const stopped = Math.abs(input.speed) < AUTO_SHIFT.standstill;
  state.since += s;
  state.hold = Math.max(0, state.hold - s);
  state.sinceLight =
    input.throttle < AUTO_SHIFT.kickFrom ? 0 : state.sinceLight + s;
  state.braked =
    stopped &&
    input.brake >= AUTO_SHIFT.brakeOn &&
    input.throttle < AUTO_SHIFT.throttleOn
      ? state.braked + s
      : 0;
  if (!input.running || !input.grounded || input.spinning) return undefined;

  const decide = (
    to: G,
    why: AutoShiftReason,
  ): AutoShiftDecision<G> | undefined => {
    if (to === input.gear) return undefined;
    state.since = 0;
    return { to, why };
  };
  const forward = forwardGears(box);
  const at = forward.indexOf(input.gear);
  const first = forward[0];
  const sequential = box.pattern === 'sequential';
  // What the engine turns at (rpm) in a forward gear at the road's speed (nothing rolling back).
  const perSpeed = (spec.finalDrive / spec.wheelRadius) * RPM;
  const rpmIn = (gear: G) =>
    Math.max(0, input.speed) * box.ratios[gear] * perSpeed;
  const { redline } = spec.engine;

  // Turned near the redline it changes up, over a held gear too.
  const next = at >= 0 ? forward[at + 1] : undefined;
  if (
    next !== undefined &&
    rpmIn(input.gear) >= redline * AUTO_SHIFT.overRev &&
    state.since >= AUTO_SHIFT.kickGap
  )
    return decide(next, 'up');
  if (state.hold > 0) return undefined;

  if (stopped) {
    if (box.reverse !== undefined && state.braked >= AUTO_SHIFT.reverseAfter)
      return decide(box.reverse, 'reverse');
    if (
      first !== undefined &&
      input.throttle >= AUTO_SHIFT.throttleOn &&
      (input.gear === box.neutral || input.gear === box.reverse)
    )
      return decide(first, 'pull-away');
  }
  if (at < 0) {
    // Rolling forward in neutral with the throttle on: the gear that suits the speed.
    if (
      input.gear !== box.neutral ||
      stopped ||
      input.throttle < AUTO_SHIFT.throttleOn
    )
      return undefined;
    const points = pointsAt(spec.engine, input.throttle);
    const suits = [...forward]
      .reverse()
      .find(
        (gear) =>
          rpmIn(gear) <= points.up - points.hysteresis &&
          rpmIn(gear) >= points.down + points.hysteresis,
      );
    return decide(suits ?? first ?? input.gear, 'pull-away');
  }

  // Rolling to a stop off the throttle: down to first (a sequential box a step at a time).
  if (
    at > 0 &&
    input.speed < AUTO_SHIFT.stopBelow &&
    input.throttle < AUTO_SHIFT.throttleOn
  ) {
    if (state.since < AUTO_SHIFT.kickGap) return undefined;
    const to = sequential ? forward[at - 1] : first;
    return to === undefined ? undefined : decide(to, 'stopping');
  }

  const rpm = rpmIn(input.gear);
  const points = pointsAt(spec.engine, input.throttle);
  const ceiling = points.up - points.hysteresis;
  // The lower gears that would not turn past the change-up mark (a lower gear turns faster, so if the one a step down
  // would, every one below would too: a sequential box's choice is the last of these, a step down).
  const lower = forward.slice(0, at).filter((gear) => rpmIn(gear) <= ceiling);
  const stepDown = sequential ? lower[lower.length - 1] : lower[0];

  // A stamped throttle: down to the lowest gear that stays under the change-up mark.
  if (
    input.throttle >= AUTO_SHIFT.kickAt &&
    state.sinceLight <= AUTO_SHIFT.kickWithin &&
    state.since >= AUTO_SHIFT.kickGap &&
    stepDown !== undefined
  )
    return decide(stepDown, 'kickdown');
  if (state.since < AUTO_SHIFT.gap) return undefined;

  if (next !== undefined && rpm >= points.up) {
    const climbing =
      input.accel !== undefined &&
      input.throttle >= AUTO_SHIFT.climbThrottle &&
      input.accel < AUTO_SHIFT.climbAccel;
    const floor = Math.max(
      points.down + points.hysteresis,
      climbing ? spec.engine.torque.rpm : 0,
    );
    if (rpmIn(next) >= floor) return decide(next, 'up');
  }
  if (rpm < points.down && stepDown !== undefined) {
    // The highest lower gear that lifts the engine clear; else the lowest allowed (the most revs).
    const clear = sequential
      ? undefined
      : [...lower]
          .reverse()
          .find((gear) => rpmIn(gear) >= points.down + points.hysteresis);
    return decide(clear ?? stepDown, 'down');
  }
  return undefined;
}

/** The change points at this throttle (rpm). */
function pointsAt(
  engine: PublishedFigures,
  throttle: number,
): { up: number; down: number; hysteresis: number } {
  const p = shiftPoints(engine);
  const t = clamp(
    (throttle - AUTO_SHIFT.lightFoot) /
      (AUTO_SHIFT.flatOut - AUTO_SHIFT.lightFoot),
    0,
    1,
  );
  return {
    up: p.lightUp + (p.fullUp - p.lightUp) * t,
    down: p.lightDown + (p.fullDown - p.lightDown) * t,
    hysteresis: p.hysteresis,
  };
}
