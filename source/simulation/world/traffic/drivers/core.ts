/**
 * What every bot driver does at the controls (spec 2026-11-14 §5 A2): steer for the road kit's aim point by pure
 * pursuit, and press on or brake for its pace. The per-kind drivers turn these into each vehicle's own controls.
 */

export interface DriverPose {
  x: number;
  z: number;
  /** Radians from +x toward −z (the vehicles' convention). */
  heading: number;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * The steering angle (rad, + to the left, as the simulations take it) that brings a vehicle of `wheelbase` m from
 * `pose` onto `aim` on an arc, within its `lock`.
 */
export function pursuitSteer(
  pose: DriverPose,
  aim: { x: number; z: number },
  wheelbase: number,
  lock: number,
): number {
  const dx = aim.x - pose.x;
  const dz = aim.z - pose.z;
  const ahead = Math.hypot(dx, dz);
  if (ahead < 1e-6) return 0;
  const alpha = wrap(Math.atan2(-dz, dx) - pose.heading);
  const steer = Math.atan((2 * wheelbase * Math.sin(alpha)) / ahead);
  return Math.max(-lock, Math.min(lock, steer));
}

/** A pace error under this (m/s) is let be: no throttle, no brake. */
const DEAD = 0.15;
/** Throttle and brake per m/s off the pace. */
const PRESS = 0.35;
const BRAKE = 0.4;
/** Stopped and asked to stay stopped: this much brake held. */
const HOLD = 0.3;

/** How hard to press on or brake (each 0–1) at `speed` for the pace `want` (m/s). */
export function paceAsk(
  speed: number,
  want: number,
): { throttle: number; brake: number } {
  if (want < 0.05 && speed < 0.3) return { throttle: 0, brake: HOLD };
  const error = want - speed;
  if (Math.abs(error) <= DEAD) return { throttle: 0, brake: 0 };
  return error > 0
    ? { throttle: Math.min(1, PRESS * error), brake: 0 }
    : { throttle: 0, brake: Math.min(1, BRAKE * -error) };
}
