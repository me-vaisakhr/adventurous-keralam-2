import type { BotKind } from '../../road/bot.js';
import { BOT_KINDS } from '../../road/bot.js';

/**
 * How a vehicle the road kit moves (not on its simulation) looks on the wire (live check 2026-11-15: autos turning into
 * the north leg were sent steer 0 at yaw rates 0.13–0.21 rad/s, their bars straight; an auto's bars flicked −0.09 to
 * 0.70 rad in under 0.5 s pulling out). From its path: the front wheel's steer for its yaw rate at its speed (a bicycle
 * model, `atan(wheelbase × yaw / speed)`, within the lock its tightest turn gives), a two-wheeler's lean into the turn
 * (`atan(speed × yaw / g)`, + right on the wire), both eased and turned no faster than a hand turns the bars.
 */

/** Front to rear axle (m): the Ambassador, the auto, a Bullet, a roadster, the jeep, the bus, the Tata lorry. */
export const KIT_WHEELBASE: Readonly<Record<BotKind, number>> = {
  car: 2.47,
  auto: 2,
  motorbike: 1.37,
  bicycle: 1.12,
  jeep: 2.03,
  bus: 5.5,
  lorry: 4.2,
  'bullock-cart': 3,
};
/** How fast the sent steer and lean may turn (rad/s): a hand at the bars. */
export const STEER_RATE = 1.5;
const LEAN_RATE = 1;
/** Slower than this (m/s) the bars are straightened: the yaw rate means nothing at a crawl. */
const CRAWL = 0.5;
/** The yaw rate's easing (s): the kit's 0.1 s steps are noisy. */
const YAW_EASE = 0.3;
const GRAVITY = 9.81;
const MOST_LEAN = 0.6;
const LEANS: ReadonlySet<BotKind> = new Set(['motorbike', 'bicycle']);

export interface KitLook {
  /** Its heading last step (rad), its eased yaw rate (rad/s, + left). */
  heading: number;
  yaw: number;
  /** Sent: rad, + left; rad, + right. */
  steer: number;
  lean: number;
}

export const newKitLook = (heading: number): KitLook => ({
  heading,
  yaw: 0,
  steer: 0,
  lean: 0,
});

const toward = (from: number, to: number, most: number) =>
  from + Math.max(-most, Math.min(most, to - from));

/** One step of `seconds` to `heading` at `speed` (m/s, − backing). */
export function stepKitLook(
  look: KitLook,
  kind: BotKind,
  heading: number,
  speed: number,
  seconds: number,
): void {
  const turned = Math.atan2(
    Math.sin(heading - look.heading),
    Math.cos(heading - look.heading),
  );
  look.heading = heading;
  if (seconds <= 0) return;
  look.yaw += (turned / seconds - look.yaw) * Math.min(1, seconds / YAW_EASE);
  const slow = Math.abs(speed) < CRAWL;
  const lock = Math.atan(KIT_WHEELBASE[kind] / BOT_KINDS[kind].turn);
  const steer = slow
    ? 0
    : Math.max(
        -lock,
        Math.min(lock, Math.atan((KIT_WHEELBASE[kind] * look.yaw) / speed)),
      );
  look.steer = toward(look.steer, steer, STEER_RATE * seconds);
  const lean =
    LEANS.has(kind) && !slow
      ? Math.max(
          -MOST_LEAN,
          Math.min(MOST_LEAN, -Math.atan((speed * look.yaw) / GRAVITY)),
        )
      : 0;
  look.lean = toward(look.lean, lean, LEAN_RATE * seconds);
}
