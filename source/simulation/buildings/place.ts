import type { Box, BuildingLayout, Plan } from './layout.js';

/**
 * A kit building set down in the village: its layout (built in its own frame, front toward +z) turned by a quarter
 * turn and moved to a spot on the ground. Only quarter turns are allowed, so every solid stays an axis-aligned box and
 * the layout's checks hold unchanged in the village.
 */

/** Quarter turns about +y (radians: 0, π/2, π, 3π/2), the three.js convention. */
export type QuarterTurn = 0 | 1 | 2 | 3;

export interface Placement {
  id: string;
  x: number;
  z: number;
  /** The ground height the plinth stands on (m). */
  y: number;
  turns: QuarterTurn;
  /** Clear ground kept round the building and its roof (m). */
  setback: number;
}

export interface PlacedBuilding {
  placement: Placement;
  layout: BuildingLayout;
  /** Every solid in village coordinates. */
  solids: Box[];
  /** The plot: the building, its roofs and outdoor pieces, and the setback, in village coordinates. */
  plot: { minX: number; maxX: number; minZ: number; maxZ: number };
}

const COS = [1, 0, -1, 0] as const;
const SIN = [0, 1, 0, -1] as const;

/** A point in the building's frame, in the village. */
export function toVillage(p: Placement, local: Plan): Plan {
  const c = COS[p.turns];
  const s = SIN[p.turns];
  return {
    x: p.x + local.x * c + local.z * s,
    z: p.z - local.x * s + local.z * c,
  };
}

/** A village point in the building's frame. */
export function toBuilding(p: Placement, world: Plan): Plan {
  const c = COS[p.turns];
  const s = SIN[p.turns];
  const dx = world.x - p.x;
  const dz = world.z - p.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** A direction in the building's frame, in the village. */
export function turnDirection(p: Placement, d: Plan): Plan {
  const c = COS[p.turns];
  const s = SIN[p.turns];
  return { x: d.x * c + d.z * s, z: -d.x * s + d.z * c };
}

function boxToVillage(p: Placement, b: Box): Box {
  const a = toVillage(p, { x: b.minX, z: b.minZ });
  const c = toVillage(p, { x: b.maxX, z: b.maxZ });
  return {
    ...b,
    minX: Math.min(a.x, c.x),
    maxX: Math.max(a.x, c.x),
    minZ: Math.min(a.z, c.z),
    maxZ: Math.max(a.z, c.z),
    minY: b.minY + p.y,
    maxY: b.maxY + p.y,
  };
}

export function placeBuilding(
  layout: BuildingLayout,
  placement: Placement,
): PlacedBuilding {
  const solids = layout.boxes.map((b) => boxToVillage(placement, b));
  // The plot in the building's frame: every solid and roof, then the setback.
  const local = [...layout.boxes, ...layout.roofs];
  const lo = {
    x: Math.min(...local.map((b) => b.minX)),
    z: Math.min(...local.map((b) => b.minZ)),
  };
  const hi = {
    x: Math.max(...local.map((b) => b.maxX)),
    z: Math.max(...local.map((b) => b.maxZ)),
  };
  const a = toVillage(placement, lo);
  const c = toVillage(placement, hi);
  const m = placement.setback;
  return {
    placement,
    layout,
    solids,
    plot: {
      minX: Math.min(a.x, c.x) - m,
      maxX: Math.max(a.x, c.x) + m,
      minZ: Math.min(a.z, c.z) - m,
      maxZ: Math.max(a.z, c.z) + m,
    },
  };
}

/** Whether two plots share ground. */
export const plotsOverlap = (
  a: PlacedBuilding['plot'],
  b: { minX: number; maxX: number; minZ: number; maxZ: number },
): boolean =>
  a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
