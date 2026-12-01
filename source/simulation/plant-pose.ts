import type { InsectPoint } from '@ak/contracts';

/** Each plant turns by the golden angle from the last of its kind, so neighbours never face alike. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
/** The golden ratio's fraction: successive plants' sizes spread evenly. */
const GOLDEN_FRACTION = (Math.sqrt(5) - 1) / 2;

/** How much each layer's plants vary in size, either way (a share of the model's). */
export const PLANT_SIZE_SPREAD = {
  trees: 0.12,
  shrubs: 0.2,
  ground: 0.15,
  paddy: 0,
} as const;

/** How a plant stands: turned about the vertical (rad, as three.js turns it) and scaled. */
export interface PlantPose {
  facing: number;
  size: number;
}

/**
 * The turn and size of the `index`-th plant of its kind in a layer: what
 * the client draws it with, and what anything resting on it must match.
 */
export function plantPose(index: number, sizeSpread: number): PlantPose {
  return {
    facing: index * GOLDEN_ANGLE,
    size: 1 + sizeSpread * (2 * ((index * GOLDEN_FRACTION) % 1) - 1),
  };
}

/** Each plant's place among those of its own kind, in order. */
export function indexWithinKind<Kind extends string>(
  plants: ReadonlyArray<{ kind: Kind }>,
): number[] {
  const counts = new Map<Kind, number>();
  return plants.map(({ kind }) => {
    const index = counts.get(kind) ?? 0;
    counts.set(kind, index + 1);
    return index;
  });
}

/**
 * Where a point on a plant's model (x, y up, z, in model metres) stands in
 * the village, for a plant standing at `base` in `pose`.
 */
export function pointOnPlant(
  base: InsectPoint,
  pose: PlantPose,
  local: readonly [number, number, number],
): InsectPoint {
  const [x, y, z] = local;
  const cos = Math.cos(pose.facing);
  const sin = Math.sin(pose.facing);
  return {
    x: base.x + (x * cos + z * sin) * pose.size,
    y: base.y + y * pose.size,
    z: base.z + (-x * sin + z * cos) * pose.size,
  };
}
