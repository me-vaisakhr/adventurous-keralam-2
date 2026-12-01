import { FISH_STEP } from './step.js';
import type { FishGroup } from './types.js';

/**
 * What a hunting bird sees and takes of the fish (water life, plan 3): the kingfisher dives at a real fish near the
 * surface, and a catch takes one from its group, which fills back up over minutes.
 */

/** The middle of the nearest group with fish in it within `reach` m of (x, z), no deeper than `under` m. */
export function fishNear(
  groups: readonly FishGroup[],
  surface: number,
  x: number,
  z: number,
  reach: number,
  under: number,
): { x: number; z: number } | undefined {
  let best: FishGroup | undefined;
  let bestDistance = reach;
  for (const g of groups) {
    if (g.count <= 0 || surface - g.y > under) continue;
    const d = Math.hypot(g.x - x, g.z - z);
    if (d < bestDistance) {
      best = g;
      bestDistance = d;
    }
  }
  return best ? { x: best.x, z: best.z } : undefined;
}

/** Takes one fish from the nearest group with fish in it within `within` m of (x, z); false if none was there. */
export function takeFish(
  groups: readonly FishGroup[],
  x: number,
  z: number,
  within: number,
  clock: number,
): boolean {
  let best: FishGroup | undefined;
  let bestDistance = within;
  for (const g of groups) {
    if (g.count <= 0) continue;
    const d = Math.hypot(g.x - x, g.z - z);
    if (d < bestDistance) {
      best = g;
      bestDistance = d;
    }
  }
  if (!best) return false;
  best.count -= 1;
  if (best.refillAt === Infinity) best.refillAt = clock + FISH_STEP.refill;
  return true;
}
