/**
 * What a bird makes of what is coming: calm, alert (head up, watching or listening) or flush (it goes). A threat it
 * can see is judged by its species' flush distance for that kind, cut by how much of it shows through leaves; one
 * walking slowly or standing is let nearer, one running at it sends it sooner. One it only hears (a bark, running
 * feet, an engine behind a wall) puts it on the alert, head toward the sound, but it does not go until it sees it or
 * it is upon it; a quiet one out of sight is not noticed until very close.
 */

import { inView, visibility, type Eye } from './sight.js';
import type { BirdObject, BirdSpec, BirdThreat } from './types.js';

export const SENSES = {
  /** Slower than this a person is "walking slowly" (m/s), and is let `slowFactor` of the distance nearer. */
  slow: 0.8,
  slowFactor: 0.6,
  /** Coming at the bird faster than this (m/s) flushes it at `fastFactor` of the distance. */
  fast: 3,
  fastFactor: 1.5,
  /** Less of it than this showing, it is not seen. */
  glimpse: 0.3,
  /** Unseen and quiet, it is noticed only this near (m). */
  near: 1.5,
  /** A seen threat not coming at it is watched only within this share of the alert band (of its reach)… */
  watchNear: 1.3,
  /** …and one coming at it faster than this (m/s) is watched across the whole band. */
  coming: 0.2,
} as const;

export interface Sensed {
  state: 'calm' | 'alert' | 'flush';
  threat?: BirdThreat | undefined;
  /** Whether it is seen (or only heard or felt). */
  seen: boolean;
  /** How far it is (m). */
  distance: number;
}

export function senseThreat(
  eye: Eye,
  senses: BirdSpec['senses'],
  threats: readonly BirdThreat[],
  objects: readonly BirdObject[],
): Sensed {
  let best: Sensed = { state: 'calm', seen: false, distance: Infinity };
  let bestRank = Infinity;
  for (const threat of threats) {
    const base = senses.flush[threat.kind];
    if (base <= 0) continue;
    const dx = eye.x - threat.x;
    const dz = eye.z - threat.z;
    const distance = Math.hypot(dx, dz);
    const shown = inView(eye, senses.fov, threat.x, threat.z)
      ? Math.max(
          visibility(eye, { x: threat.x, y: threat.height, z: threat.z }, objects),
          visibility(eye, { x: threat.x, y: threat.height / 2, z: threat.z }, objects),
        )
      : 0;
    let sensed: Sensed | undefined;
    // Its rank: below 1 flushes, below 2 alerts; the lowest matters most.
    let rank = Infinity;
    if (shown >= SENSES.glimpse) {
      const speed = Math.hypot(threat.vx, threat.vz);
      const closing = distance > 0 ? (threat.vx * dx + threat.vz * dz) / distance : speed;
      let reach = base * shown;
      if (closing > SENSES.fast) reach *= SENSES.fastFactor;
      else if (threat.kind === 'person' && speed < SENSES.slow) reach *= SENSES.slowFactor;
      rank = distance / reach;
      // Something seen that keeps its distance (a person standing or passing by, not coming at it) is watched only
      // when fairly near: village egrets feed a few metres from people at work.
      const watched = rank < SENSES.watchNear || closing > SENSES.coming;
      if (rank < 1) sensed = { state: 'flush', threat, seen: true, distance };
      else if (rank < 2 && watched) sensed = { state: 'alert', threat, seen: true, distance };
    } else if (distance < SENSES.near) {
      rank = 0;
      sensed = { state: 'flush', threat, seen: false, distance };
    } else if (threat.noise >= distance) {
      rank = 1 + distance / threat.noise;
      sensed = { state: 'alert', threat, seen: false, distance };
    }
    if (sensed && rank < bestRank) {
      bestRank = rank;
      best = sensed;
    }
  }
  return best;
}
