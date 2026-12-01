import { uphillShare } from './slope.js';

/** How a character is moving: walking, running (Shift) or crouching (C). */
export type Gait = 'walk' | 'run' | 'crouch';

/** Ground speeds in metres per second. A tired walk is a slow shuffle. */
export const MOVEMENT_SPEEDS = {
  walk: 1.8,
  run: 3.4,
  crouch: 0.8,
  tired: 1.1,
} as const;

/**
 * Stamina is 0–1. A full sprint lasts about twelve seconds; walking recovers it
 * slowly and standing still (or sitting) faster. Running out leaves a person
 * exhausted, unable to run or jump, until stamina recovers past a threshold.
 */
export const STAMINA = {
  runDrainPerSecond: 1 / 12,
  walkRecoveryPerSecond: 1 / 20,
  restRecoveryPerSecond: 1 / 8,
  recoveredAt: 0.35,
  jumpCost: 0.08,
  /** Running up the steepest walkable slope drains this many times the flat rate. */
  uphillRunDrain: 1.5,
} as const;

export interface Stamina {
  level: number;
  exhausted: boolean;
}

export const FRESH_STAMINA: Stamina = { level: 1, exhausted: false };

/** The gait a character actually gets: an exhausted person cannot run. */
export function effectiveGait(requested: Gait, stamina: Stamina): Gait {
  return requested === 'run' && stamina.exhausted ? 'walk' : requested;
}

export function movementSpeed(gait: Gait, stamina: Stamina): number {
  if (gait === 'crouch') return MOVEMENT_SPEEDS.crouch;
  if (stamina.exhausted) return MOVEMENT_SPEEDS.tired;
  return MOVEMENT_SPEEDS[gait];
}

/**
 * Drain stamina while running or climbing, recover it otherwise; resting
 * recovers faster. Walking up the steepest walkable slope drains it as
 * running on the flat does; downhill changes nothing.
 */
export function advanceStamina(
  stamina: Stamina,
  gait: Gait,
  moving: boolean,
  seconds: number,
  /** Rise over run on the land, along the way walked (0 on the flat). */
  grade = 0,
): Stamina {
  if (!Number.isFinite(seconds) || seconds < 0)
    throw new Error('Invalid stamina duration');
  const climb = moving ? uphillShare(grade) : 0;
  const running = moving && gait === 'run' && !stamina.exhausted;
  const change = running
    ? -STAMINA.runDrainPerSecond * (1 + (STAMINA.uphillRunDrain - 1) * climb)
    : moving
      ? STAMINA.walkRecoveryPerSecond * (1 - climb) -
        STAMINA.runDrainPerSecond * climb
      : STAMINA.restRecoveryPerSecond;
  const level = Math.max(0, Math.min(1, stamina.level + change * seconds));
  const exhausted = stamina.exhausted
    ? level < STAMINA.recoveredAt
    : level === 0;
  return { level, exhausted };
}

/** Whether a jump is possible now, and the stamina left after it. */
export function spendJump(stamina: Stamina): Stamina | undefined {
  if (stamina.exhausted || stamina.level < STAMINA.jumpCost) return undefined;
  return { level: stamina.level - STAMINA.jumpCost, exhausted: false };
}
