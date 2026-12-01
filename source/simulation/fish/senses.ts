import type { FishGroup, FishThreat } from './types.js';

/** Threat speeds (m/s): above `run` it is feared as running; below `still` as standing still. */
export const FISH_SENSE = { run: 2.5, still: 0.2 } as const;

export interface Fright {
  x: number;
  z: number;
  /** 0 at the edge of its reach – 1 on top of it. */
  strength: number;
}

/** The strongest fright among the threats, or none. */
export function frightOf(
  group: FishGroup,
  threats: readonly FishThreat[],
): Fright | undefined {
  const { flee } = group.spec;
  let best: Fright | undefined;
  for (const threat of threats) {
    const speed = Math.hypot(threat.vx, threat.vz);
    const reach =
      threat.splash || speed > FISH_SENSE.run
        ? flee.run
        : speed >= FISH_SENSE.still
          ? flee.walk
          : flee.walk * flee.still;
    const distance = Math.hypot(threat.x - group.x, threat.z - group.z);
    if (distance >= reach) continue;
    const strength = 1 - distance / reach;
    if (!best || strength > best.strength)
      best = { x: threat.x, z: threat.z, strength };
  }
  return best;
}
