import { ADULT, LIMITS, bodyMass } from '../../obstacle/body.js';
import type { LooseThing } from '../../obstacle/react.js';
import { LOOSE } from '../../obstacle/shape.js';
import type { BotPlan } from './plan.js';

/**
 * A villager's walk crossing a loose thing they could not go round (the path search prices its cell, so this is
 * rare): pushed aside along the walk when they reach it (obstacle brain spec, section 4).
 */
export interface Nudge {
  /** Bot clock seconds the villager reaches it. */
  at: number;
  thing: string;
  /** Where it was when planned: the push is dropped if it has moved since. */
  from: { x: number; z: number };
  x: number;
  z: number;
  tipped: boolean;
}

/** How far a villager's body reaches either side of their route (m): the grid's walker. */
const REACH = 0.3;
/** How far a nudge moves a thing along the walk (m). */
const NUDGE = 0.4;

/** The loose things a plan's walk crosses, in the order it reaches them. */
export function crossings(
  plan: BotPlan,
  things: readonly LooseThing[],
): Nudge[] {
  const out: Nudge[] = [];
  const { route } = plan;
  if (plan.speed <= 0) return out;
  const pushable = LIMITS.push * bodyMass(ADULT);
  let walked = 0;
  for (let k = 2; k + 1 < route.length; k += 2) {
    const ax = route[k - 2] ?? 0;
    const az = route[k - 1] ?? 0;
    const dx = (route[k] ?? 0) - ax;
    const dz = (route[k + 1] ?? 0) - az;
    const length = Math.hypot(dx, dz);
    if (length === 0) continue;
    const ux = dx / length;
    const uz = dz / length;
    for (const thing of things) {
      const size = LOOSE[thing.kind];
      if (size.mass > pushable || out.some((n) => n.thing === thing.id))
        continue;
      const along = (thing.x - ax) * ux + (thing.z - az) * uz;
      if (along < 0 || along > length) continue;
      const across = Math.abs((thing.z - az) * ux - (thing.x - ax) * uz);
      if (across >= REACH + size.radius) continue;
      out.push({
        at: plan.start + (walked + along) / plan.speed,
        thing: thing.id,
        from: { x: thing.x, z: thing.z },
        x: thing.x + ux * NUDGE,
        z: thing.z + uz * NUDGE,
        tipped: thing.tipped || size.tips,
      });
    }
    walked += length;
  }
  return out.sort((a, b) => a.at - b.at);
}
