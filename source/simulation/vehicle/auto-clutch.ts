import { clamp } from './units.js';

/**
 * The clutch worked for the player unless they hold Shift (the user's rule). It dips the pedal through a gear change,
 * slips it to pull away from near a standstill (biting harder as the engine rises past its launch speed, so it neither
 * stalls nor races, and fading out as the wheels come up to speed), presses it as the vehicle slows to a stop off the
 * throttle, and leaves it up once moving. Once engaged it stays engaged until the wheels would drag the engine below
 * 1.2 × idle; it only engages again from 1.5 × idle, so it never flips between the two each step. Whatever else it
 * does, it never lets the clutch drag the engine below its idle: with the engine turning faster than the wheels would
 * turn it (braking with the throttle still cracked open, say) and sinking below 1.2 × idle, it presses the pedal
 * further, fully by idle. Each time it acts it gives its reason, for the notification; it says it is stopping only
 * when the vehicle was moving within the last second (not when it is already stopped, as after a change at a
 * standstill). It works the state it is given in place (the vehicle step's own copy for the frame), so the
 * powertrain's fast step allocates nothing for it.
 */
export interface AutoClutch {
  /** Seconds left of a gear change's dip. */
  dip: number;
  /** Whether it has let the clutch fully in with the vehicle moving (it then stays in until near a stop). */
  engaged: boolean;
  /**
   * Seconds left in which it counts the vehicle as just moving: set to `AUTO_CLUTCH.movingFor` whenever the wheels
   * would turn the engine at or above `stopBelow` × idle in gear, run down otherwise, and cleared in neutral.
   */
  moving: number;
  /** Why it acted on its last step (none while it leaves the pedal up of its own accord). */
  reason: AutoClutchReason | undefined;
}

export const AUTO_CLUTCH = {
  /** How long a gear change holds the pedal down (s). */
  dip: 0.35,
  /** Over how many rpm past the launch speed it goes from slipping to biting. */
  slipSpan: 900,
  /**
   * Below this share of idle (at the wheels' speed) it lets go of an engaged clutch, and off the throttle presses it.
   * Below it too (at the engine's own speed, with the wheels slower) it starts pressing the pedal as the engine sinks.
   */
  stopBelow: 1.2,
  /** At or above this share of idle (at the wheels' speed) the clutch is fully engaged. */
  engageAt: 1.5,
  /** The throttle at which it starts pulling away. */
  throttleOn: 0.05,
  /** For how long after the wheels were last turning the engine past `stopBelow` × idle it counts as moving (s). */
  movingFor: 1,
} as const;

export type AutoClutchReason = 'shift' | 'pull-away' | 'stopping';

export interface AutoClutchInput {
  throttle: number;
  /**
   * The engine's rpm, and the rpm the wheels would turn it at in this gear (signed: negative while rolling back in a
   * forward gear; in reverse both the wheels' spin and the ratio are negative, so it is positive going backwards).
   */
  rpm: number;
  lockedRpm: number;
  idle: number;
  launch: number;
  neutral: boolean;
}

/**
 * A successful gear change: holds the pedal down for `AUTO_CLUTCH.dip` seconds from the next step, whether it was
 * engaged kept as it was (the next step after the dip judges it afresh at the new gear's speed). Mutates `state`.
 */
export function startDip(state: AutoClutch): void {
  state.dip = AUTO_CLUTCH.dip;
}

/** The pedal (0 up – 1 down) the automatic clutch holds this step; its dip, engagement and reason go into `state`. */
export function stepAutoClutch(
  state: AutoClutch,
  input: AutoClutchInput,
  seconds: number,
): number {
  // Rolling back in a forward gear counts as stopped: an engaged clutch would drag the engine backwards.
  const locked = Math.max(0, input.lockedRpm);
  const stopAt = input.idle * AUTO_CLUTCH.stopBelow;
  if (input.neutral) state.moving = 0;
  else if (locked >= stopAt) state.moving = AUTO_CLUTCH.movingFor;
  else state.moving = Math.max(0, state.moving - seconds);

  if (state.dip > 0) {
    state.dip = Math.max(0, state.dip - seconds);
    state.reason = 'shift';
    return 1;
  }
  if (input.neutral) {
    state.engaged = false;
    state.reason = undefined;
    return 0;
  }
  const pedal = chosenPedal(state, input, locked, stopAt);
  // Turning faster than the wheels would turn it, the clutch drags the engine down: below `stopBelow` × idle it presses
  // the pedal as the engine sinks, fully by idle, so the clutch never takes it below idle (or towards a stall). With the
  // engine slower than the wheels the clutch pulls it up instead (pulling away after a change down), so it is left be.
  if (locked >= input.rpm) return pedal;
  const sinking = clamp((stopAt - input.rpm) / (stopAt - input.idle), 0, 1);
  return Math.max(pedal, sinking);
}

/** The pedal by the wheels' speed and the throttle: engaged, coasting, near a stop, or pulling away. Mutates `state`. */
function chosenPedal(
  state: AutoClutch,
  input: AutoClutchInput,
  locked: number,
  stopAt: number,
): number {
  const engageAt = input.idle * AUTO_CLUTCH.engageAt;
  state.reason = undefined;
  if (state.engaged && locked >= stopAt) return 0;
  if (locked >= engageAt) {
    state.engaged = true;
    return 0;
  }

  // Not engaged (or just fallen too slow to stay so): near a stop, or pulling away.
  state.engaged = false;
  if (input.throttle < AUTO_CLUTCH.throttleOn) {
    if (locked >= stopAt) return 0;
    // Pressed either way; it says so only if the vehicle was moving, not already stopped (after a change, say).
    if (state.moving > 0) state.reason = 'stopping';
    return 1;
  }
  state.reason = 'pull-away';
  const slip = clamp(
    1 - Math.max(0, input.rpm - input.launch) / AUTO_CLUTCH.slipSpan,
    0,
    1,
  );
  return slip * clamp(1 - locked / engageAt, 0, 1);
}
