/**
 * A bird walking on the ground to a spot, round what is in its way (the hens' `steerHeading`). Its `phase` steps once
 * a stride, which the drawing uses for the legs and, for the species that bob their heads, the head held still then
 * thrust forward with each step.
 */

import { clearAt, steerHeading } from '../animal/steer.js';
import type { Bird, BirdSpec, BirdSpot } from './types.js';

/** How far ahead it looks (m). */
const LOOK = 0.6;

/** One step toward `spot` at `pace` (m/s); true on arrival (within 0.15 m). */
/** The heading to the nearest ground it can stand on, its whole body (searching out to 2 m all round), if any. */
function wayOut(bird: Bird, open: (x: number, z: number) => boolean, half: number): number | undefined {
  for (let d = 0.2; d <= 2; d += 0.2)
    for (let k = 0; k < 16; k++) {
      const heading = (k / 16) * Math.PI * 2;
      const x = bird.x + Math.cos(heading) * d;
      const z = bird.z - Math.sin(heading) * d;
      if (clearAt(open, x, z, heading, half)) return heading;
    }
  return undefined;
}

export function stepWalk(
  bird: Bird,
  spec: BirdSpec,
  spot: BirdSpot,
  pace: number,
  open: (x: number, z: number) => boolean,
  dt: number,
  ground: (x: number, z: number) => number = () => 0,
): boolean {
  bird.mode = 'ground';
  // On its feet on the ground, whatever the ground's height (down a bank, along a slope).
  bird.y = ground(bird.x, bird.z);
  const dx = spot.x - bird.x;
  const dz = spot.z - bird.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 0.15) {
    bird.speed = 0;
    bird.pose = 'stand';
    return true;
  }
  const steering = { avoid: bird.avoid };
  const toward = Math.atan2(-dz, dx);
  const half = spec.body.length / 2;
  let heading = steerHeading(steering, open, bird.x, bird.z, toward, half, LOOK);
  // Boxed in at a corner (its tail is still past the edge, so every turn would swing it into the wall): keep on the
  // way it was going for a step if that is clear, rather than freeze there.
  if (heading === undefined) {
    const ahead = Math.min(distance, bird.speed > 0 ? bird.speed * dt : pace * dt);
    const x = bird.x + Math.cos(bird.heading) * ahead;
    const z = bird.z - Math.sin(bird.heading) * ahead;
    if (clearAt(open, x, z, bird.heading, half)) heading = bird.heading;
  }
  // Standing where it may not stand (water risen past its legs, set down in it, its tail over the deep edge): wade out
  // the shortest way to ground it can stand on (never on toward its target, which may be deeper in).
  if (heading === undefined && !clearAt(open, bird.x, bird.z, bird.heading, half)) heading = wayOut(bird, open, half);
  bird.avoid = steering.avoid;
  if (heading === undefined) {
    bird.speed = 0;
    bird.pose = 'stand';
    return false;
  }
  bird.heading = heading;
  bird.speed = Math.min(pace, distance / dt);
  bird.x += Math.cos(heading) * bird.speed * dt;
  bird.z -= Math.sin(heading) * bird.speed * dt;
  bird.y = ground(bird.x, bird.z);
  // Hurrying, a hopper bounds both feet together (a phase each hop); otherwise it steps.
  const hop = spec.ground.hop;
  const hops = hop !== undefined && pace > hop.above;
  bird.phase = (bird.phase + (bird.speed / (hops ? hop.length : spec.ground.stride)) * dt) % 1;
  bird.pose = hops ? 'hop' : 'walk';
  return false;
}
