import { HOUSE_COLLISION, HOUSE_PLACEMENTS } from './house-placement.js';
import type { Spot } from './village.js';

/**
 * Kitchen work at a house's stones: grinding batter on the aattukallu
 * (sitting beside it, turning the kuzhavi round in its hollow) and pounding
 * rice in the ural (standing over it, lifting and dropping the ulakka).
 */

/** How long each takes (seconds). */
export const CHORES = {
  grind: { seconds: 8 },
  pound: { seconds: 6 },
} as const;
export type Chore = keyof typeof CHORES;

/** Socket kinds in the house models, and the work done at each. */
const CHORE_SOCKETS: Readonly<Record<string, Chore>> = {
  'grinding-stone': 'grind',
  'mortar-pound': 'pound',
};

/**
 * Where a worker stands or sits from the stone's middle (m): beside the
 * aattukallu's rim, close over the ural's mouth.
 */
const WORK_FROM = { grind: 0.62, pound: 0.48 } as const;
/** A hand reaches a stone from this far off its middle (m). */
const REACH = 0.95;

export interface ChoreSpot {
  /** `house:socket`. */
  id: string;
  kind: Chore;
  house: string;
  /** The stone's middle, in the village. */
  x: number;
  z: number;
  /** Height of its working top (the hollow, the mortar's mouth). */
  y: number;
}

export const CHORE_SPOTS: readonly ChoreSpot[] = HOUSE_PLACEMENTS.flatMap(
  (placement) =>
    HOUSE_COLLISION[placement.asset].spots.flatMap((spot) => {
      const kind = CHORE_SOCKETS[spot.kind];
      return kind
        ? [
            {
              id: `${placement.id}:${spot.name}`,
              kind,
              house: placement.id,
              // Houses face north: their plan is turned half a circle.
              x: placement.x - spot.x,
              z: placement.z - spot.z,
              y: spot.y,
            },
          ]
        : [];
    }),
);

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** The stone a hand here reaches (on the ground floor), nearest first. */
export function choreSpotAt(
  at: Spot & { level?: number },
): ChoreSpot | undefined {
  if ((at.level ?? 0) > 0) return undefined;
  let best: ChoreSpot | undefined;
  for (const spot of CHORE_SPOTS)
    if (
      distance(at, spot) <= REACH &&
      (!best || distance(at, spot) < distance(at, best))
    )
      best = spot;
  return best;
}

/** Where someone coming from `at` settles to work a stone: on the line from it toward them. */
export function choreWorkPlace(spot: ChoreSpot, at: Spot): Spot {
  const away = distance(at, spot);
  const from = WORK_FROM[spot.kind];
  return away < 1e-6
    ? { x: spot.x, z: spot.z + from }
    : {
        x: spot.x + ((at.x - spot.x) / away) * from,
        z: spot.z + ((at.z - spot.z) / away) * from,
      };
}
