import type { FishWater, FishWaterKind } from './types.js';

/**
 * A 10 × 10 m test water from (0, 0) to (10, 10), its surface at 0: `deep` m deep in the middle, sloping to nothing at
 * the edges over 1 m.
 */
export function basin(kind: FishWaterKind = 'pond', deep = 1): FishWater {
  const bounds = { minX: 0, maxX: 10, minZ: 0, maxZ: 10 };
  return {
    kind,
    bounds,
    surface: 0,
    depth(x, z) {
      const edge = Math.min(
        x - bounds.minX,
        bounds.maxX - x,
        z - bounds.minZ,
        bounds.maxZ - z,
      );
      return edge <= 0 ? 0 : deep * Math.min(1, edge);
    },
  };
}
