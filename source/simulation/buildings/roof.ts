import type { RoofKind } from './config.js';

/**
 * A sloped roof as a surface over a level rectangle in plan: its underside's height at any (x, z) inside, and a slab
 * of `thickness` (vertical) above it. Analytic, so the tests can tell exactly where a roof is, and the client can draw
 * exactly that.
 *
 * - `hip`: slopes down to all four edges (min of the distances to the edges), ridge where they meet.
 * - `gable`: slopes down to the two edges across `ridge` (`ridge: 'x'` runs along x and slopes toward ±z).
 * - `lean-to`: one slope, high along `minZ` (the wall it leans on), down toward `maxZ`.
 */
export interface RoofSurface {
  id: string;
  shape: 'hip' | 'gable' | 'lean-to';
  material: RoofKind;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** The underside's height at the low edges (m). */
  eave: number;
  /** Rise per run (tan of the pitch). */
  slope: number;
  /** Vertical thickness of the slab (m). */
  thickness: number;
  /** A gable's ridge direction. */
  ridge?: 'x' | 'z';
}

/** The roof's underside height over (x, z), or undefined outside its plan. */
export function undersideAt(
  roof: RoofSurface,
  x: number,
  z: number,
): number | undefined {
  if (x < roof.minX || x > roof.maxX || z < roof.minZ || z > roof.maxZ)
    return undefined;
  const dx = Math.min(x - roof.minX, roof.maxX - x);
  const dz = Math.min(z - roof.minZ, roof.maxZ - z);
  const run =
    roof.shape === 'hip'
      ? Math.min(dx, dz)
      : roof.shape === 'gable'
        ? roof.ridge === 'z'
          ? dx
          : dz
        : roof.maxZ - z;
  return roof.eave + roof.slope * run;
}

/** The roof's highest underside (at the ridge or the high edge). */
export function ridgeUnderside(roof: RoofSurface): number {
  const halfX = (roof.maxX - roof.minX) / 2;
  const halfZ = (roof.maxZ - roof.minZ) / 2;
  const run =
    roof.shape === 'hip'
      ? Math.min(halfX, halfZ)
      : roof.shape === 'gable'
        ? roof.ridge === 'z'
          ? halfX
          : halfZ
        : roof.maxZ - roof.minZ;
  return roof.eave + roof.slope * run;
}

/** Whether the point is inside the roof's slab (by more than `inset` from its faces). */
export function inRoof(
  roof: RoofSurface,
  x: number,
  y: number,
  z: number,
  inset = 0,
): boolean {
  const under = undersideAt(roof, x, z);
  if (under === undefined) return false;
  if (
    inset > 0 &&
    (x < roof.minX + inset ||
      x > roof.maxX - inset ||
      z < roof.minZ + inset ||
      z > roof.maxZ - inset)
  )
    return false;
  return y > under + inset && y < under + roof.thickness - inset;
}

/**
 * A gable end's infill: the wall above the wall plate up to the roof's underside, over a level rectangle. Solid,
 * wall material.
 */
export interface Gable {
  id: string;
  roof: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  bottom: number;
}

export function inGable(
  gable: Gable,
  roof: RoofSurface,
  x: number,
  y: number,
  z: number,
  inset = 0,
): boolean {
  if (
    x <= gable.minX + inset ||
    x >= gable.maxX - inset ||
    z <= gable.minZ + inset ||
    z >= gable.maxZ - inset ||
    y <= gable.bottom + inset
  )
    return false;
  const under = undersideAt(roof, x, z);
  return under !== undefined && y < under - inset;
}
