/**
 * A vehicle's shape as its contacts see it (contact/world.ts): its outline seen from above and how high its body
 * reaches. Each vehicle's definition carries one, baked from its model by a measuring test in apps/client
 * (vehicle-kit/footprints.test.ts) that fails when the two drift apart; the simulation never reads a model.
 */
export interface Footprint {
  /**
   * Its outline seen from above: a convex polygon of (along, across) points in its own frame (m: forward of the
   * middle, to the right), in order round it, 6 to 10 of them.
   */
  readonly outline: readonly (readonly [number, number])[];
  /** Up from the ground (m): the bumper's top (where a blow lands), the body's waist, and the roof (its top). */
  readonly bands: {
    readonly bumper: number;
    readonly body: number;
    readonly roof: number;
  };
}

/** Its outline's area (m²) and its second moment about the middle per unit area (m²), as a flat plate. */
export function footprintPlate(footprint: Pick<Footprint, 'outline'>): {
  area: number;
  /** About the middle (along 0, across 0), per unit area: mass times this is its yaw inertia, the plate uniform. */
  gyration2: number;
} {
  let area = 0;
  let moment = 0;
  const points = footprint.outline;
  for (let k = 0; k < points.length; k += 1) {
    const a = points[k];
    const b = points[(k + 1) % points.length];
    if (!a || !b) continue;
    const cross = a[0] * b[1] - b[0] * a[1];
    area += cross / 2;
    moment +=
      (cross *
        (a[0] * a[0] +
          a[0] * b[0] +
          b[0] * b[0] +
          a[1] * a[1] +
          a[1] * b[1] +
          b[1] * b[1])) /
      12;
  }
  const size = Math.abs(area);
  return {
    area: size,
    gyration2: size > 0 ? Math.abs(moment) / size : 0,
  };
}

/**
 * A single-track machine down on its side toward `side` (+1 its right, −1 its left), as its contacts see it: a low box
 * as long as it is, reaching out on that side as far as it stood tall, sliding on the ground. Made once per footprint
 * and side, so its body in the contact world is made once too.
 */
export function lyingFootprint(footprint: Footprint, side: number): Footprint {
  let made = lying.get(footprint);
  if (!made) {
    const ends = footprint.outline.map(([along]) => along);
    const front = Math.max(...ends);
    const rear = Math.min(...ends);
    const wide = Math.max(
      ...footprint.outline.map(([, across]) => Math.abs(across)),
    );
    const box = (from: number, to: number): Footprint => ({
      outline: [
        [rear, from],
        [front, from],
        [front, to],
        [rear, to],
      ],
      bands: { bumper: wide / 2, body: wide, roof: 2 * wide },
    });
    const tall = footprint.bands.roof;
    made = { left: box(-tall, wide / 2), right: box(-wide / 2, tall) };
    lying.set(footprint, made);
  }
  return side < 0 ? made.left : made.right;
}

const lying = new WeakMap<Footprint, { left: Footprint; right: Footprint }>();
