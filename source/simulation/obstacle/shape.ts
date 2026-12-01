import type { SolidShape } from '../world/solids.js';

export type LooseKind = 'kudam' | 'bucket' | 'stool' | 'ural';

/**
 * Loose things (spec section 5): mass (kg), height and round size (m), and whether a push tips them (the round-bottomed
 * kudam and narrow-footed bucket do; the stool slides).
 */
export const LOOSE: Readonly<
  Record<
    LooseKind,
    { mass: number; height: number; radius: number; tips: boolean }
  >
> = {
  kudam: { mass: 3, height: 0.34, radius: 0.16, tips: true },
  bucket: { mass: 1.5, height: 0.3, radius: 0.14, tips: true },
  stool: { mass: 4, height: 0.4, radius: 0.2, tips: false },
  ural: { mass: 40, height: 0.45, radius: 0.2, tips: false },
};

/**
 * Something fixed a walker meets, in world heights (m): solid from `bottom` up to `top`. A thing resting on the
 * ground or a floor has `bottom` at the land; a beam or a clothesline hangs, with open space under it.
 */
export interface Obstacle {
  id: string;
  shape: SolidShape;
  bottom: number;
  top: number;
  /** A building's front step or stair tread: the walk grid lets it carry a walker up its rise without a climb. */
  steps?: true;
}

/**
 * Where a ray from (x, z) along the unit (ux, uz) enters and leaves a shape (m along the ray; `enter` < 0 when it
 * starts inside); undefined when it misses.
 */
export function crossing(
  shape: SolidShape,
  x: number,
  z: number,
  ux: number,
  uz: number,
): { enter: number; exit: number } | undefined {
  const dx = x - shape.x;
  const dz = z - shape.z;
  if (shape.round) {
    const b = dx * ux + dz * uz;
    const c = dx * dx + dz * dz - shape.r * shape.r;
    const d = b * b - c;
    if (d < 0) return undefined;
    const s = Math.sqrt(d);
    return { enter: -b - s, exit: -b + s };
  }
  // In the rectangle's own frame: u along (shape.ux, shape.uz), v across it.
  const axes: readonly (readonly [number, number, number])[] = [
    [dx * shape.ux + dz * shape.uz, ux * shape.ux + uz * shape.uz, shape.hu],
    [dz * shape.ux - dx * shape.uz, uz * shape.ux - ux * shape.uz, shape.hv],
  ];
  let enter = -Infinity;
  let exit = Infinity;
  for (const [p, d, h] of axes) {
    if (Math.abs(d) < 1e-12) {
      if (Math.abs(p) > h) return undefined;
      continue;
    }
    const t0 = (-h - p) / d;
    const t1 = (h - p) / d;
    enter = Math.max(enter, Math.min(t0, t1));
    exit = Math.min(exit, Math.max(t0, t1));
  }
  return enter <= exit ? { enter, exit } : undefined;
}
