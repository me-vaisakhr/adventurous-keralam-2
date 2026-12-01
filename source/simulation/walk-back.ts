/**
 * Walking a two-wheeler backward. A scooter, a motorcycle and a bicycle have
 * no reverse gear: astride it, both feet down, the rider paddles it back at a
 * walking pace (getting out of a parking spot, backing off a kerb). Only
 * from a near stop; its wheels must turn free to roll back (neutral or the
 * clutch in on the engined ones, the bicycle's freewheel). Rounded figures.
 */

export const WALK_BACK = {
  /** The rider's feet's push back along the ground (N); the pace it settles at (m/s). */
  push: 280,
  pace: 0.8,
  /** Faster than this forward (m/s), the feet cannot be put down to walk it. */
  from: 1,
} as const;

/** The feet's push (N, + forward) for `walk` 0–1 at `speed` (m/s, + forward): least as it nears the pace back. */
export function walkBackForce(
  walk: number,
  speed: number,
  push: number = WALK_BACK.push,
): number {
  if (!(walk > 0) || speed > WALK_BACK.from) return 0;
  const room = Math.min(1, Math.max(0, 1 + speed / WALK_BACK.pace));
  return -Math.min(1, walk) * push * room;
}
