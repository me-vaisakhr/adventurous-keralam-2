/**
 * Getting round things, for any animal on the ground: the way to head for a target that does not run it into a wall,
 * a pit's edge or a tree. It looks ahead along the straight line, and if that is blocked tries headings further and
 * further to either side (keeping to the side it chose last, so it follows round an obstacle instead of dithering at
 * it), and checks its whole length (nose and tail as well as its middle) clears.
 */

export interface Steering {
  /** The side it last turned to get round something (1 left, −1 right, 0 none), kept between steps. */
  avoid: number;
}

/** Headings tried either side of the way to the target (rad), nearest first. */
const OFFSETS = [0, 0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.5, 2.9];

/** A forward unit vector for a heading (rad, from +x toward −z). */
const ahead = (heading: number) => ({
  x: Math.cos(heading),
  z: -Math.sin(heading),
});

/**
 * Whether a body `half` m long either side of (x, z), facing `heading`, stands on open ground: its middle, nose and
 * tail and the points between all clear.
 */
export function clearAt(
  open: (x: number, z: number) => boolean,
  x: number,
  z: number,
  heading: number,
  half: number,
): boolean {
  const f = ahead(heading);
  // Middle, nose, tail and halfway between: a corner cannot slip between the points.
  for (const k of [0, 1, -1, 0.5, -0.5]) {
    if (!open(x + f.x * half * k, z + f.z * half * k)) return false;
  }
  return true;
}

/**
 * The heading to take toward `toward` (rad) from (x, z): the nearest to it whose way is clear for `look` m (sampled
 * every `half` m or so), or undefined if every way is shut. Updates `steering.avoid`.
 */
export function steerHeading(
  steering: Steering,
  open: (x: number, z: number) => boolean,
  x: number,
  z: number,
  toward: number,
  half: number,
  look: number,
): number | undefined {
  const samples = Math.max(2, Math.ceil(look / Math.max(0.1, half)));
  const clearWay = (heading: number) => {
    const f = ahead(heading);
    for (let i = 1; i <= samples; i++) {
      const d = (look * i) / samples;
      if (!clearAt(open, x + f.x * d, z + f.z * d, heading, half)) return false;
    }
    return true;
  };
  for (const offset of OFFSETS) {
    if (offset === 0) {
      if (clearWay(toward)) {
        steering.avoid = 0;
        return toward;
      }
      continue;
    }
    // The side it was already going round first, then the other.
    const first = steering.avoid === 0 ? 1 : steering.avoid;
    for (const side of [first, -first]) {
      const heading = toward + side * offset;
      if (clearWay(heading)) {
        steering.avoid = side;
        return heading;
      }
    }
  }
  return undefined;
}
