/** Where a bird may sit: the nearest free perch of the kinds asked for, out of those its species uses. */

import type { BirdPerch, BirdPerchKind, BirdSpec, BirdSpot } from './types.js';

export function choosePerch(
  at: BirdSpot,
  spec: BirdSpec,
  perches: readonly BirdPerch[],
  taken: ReadonlySet<string>,
  kinds: readonly BirdPerchKind[],
): BirdPerch | undefined {
  let best: BirdPerch | undefined;
  let bestD = Infinity;
  for (const perch of perches) {
    if (taken.has(perch.id) || !kinds.includes(perch.kind) || !spec.perch.on.includes(perch.kind)) continue;
    const d = Math.hypot(perch.x - at.x, perch.z - at.z);
    if (d < bestD) {
      bestD = d;
      best = perch;
    }
  }
  return best;
}
