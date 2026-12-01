import { describe, expect, it } from 'vitest';
import { newBird, stepBirds } from '../activity.js';
import { CATTLE_EGRET_TEST_SPEC } from '../test-support.js';
import type { BirdSpec, BirdWorld } from '../types.js';
import { stillHunt } from './still-hunt.js';

/** A heron-shaped stand-in: wades to 8 cm, hunts by waiting. */
const HERON: BirdSpec = {
  ...CATTLE_EGRET_TEST_SPEC,
  id: 'bird.test-heron',
  ground: { ...CATTLE_EGRET_TEST_SPEC.ground, wades: 0.08 },
  addon: stillHunt({ wait: [10, 30], strikeChance: 0.5, catchChance: 0.5, waitsPerSpot: [2, 4] }),
};
const specs = new Map([[HERON.id, HERON]]);

/** A pond 6 m across at (8, 0), its margin shelving from dry to 30 cm deep over 2 m. */
const pond = (x: number, z: number) => Math.max(0, Math.min(0.3, (6 - Math.hypot(x - 8, z)) * 0.15));

function field(): BirdWorld {
  return {
    clock: 0, hour: 10, month: 0, rain: 0, threats: [], perches: [], grazers: [], objects: [],
    water: pond,
    open: (x, z) => Math.abs(x) < 40 && Math.abs(z) < 40,
  };
}

describe('still-hunt (the pond heron)', () => {
  it('goes to the pond’s shallow margin, never deeper than its legs, and waits there motionless', () => {
    const world = field();
    const bird = newBird('h', HERON, { x: 0, z: 0 }, 11);
    let still = 0;
    let steps = 0;
    let deepest = 0;
    for (let t = 0; t < 600; t += 0.1) {
      world.clock = t;
      stepBirds([bird], specs, world, 0.1);
      if (bird.mode !== 'ground') continue;
      deepest = Math.max(deepest, pond(bird.x, bird.z));
      if (t > 60) {
        steps += 1;
        if (bird.speed === 0) still += 1;
      }
    }
    expect(deepest).toBeGreaterThan(0.01);
    expect(deepest).toBeLessThanOrEqual(HERON.ground.wades + 1e-6);
    // Motionless most of the time even with these short 10–30 s waits and its slow 0.1 m/s stalk between spots (its
    // own waits run to about 30 s, up to 2 minutes, so it is stiller still).
    expect(still / steps).toBeGreaterThan(0.7);
  });

  it('strikes now and then and catches about the expected share; moves between spots', () => {
    const world = field();
    const bird = newBird('h', HERON, { x: 3, z: 1 }, 5);
    const poses = new Set<string>();
    const spots = new Set<string>();
    let strikes = 0;
    let last = '';
    for (let t = 0; t < 1200; t += 0.05) {
      world.clock = t;
      stepBirds([bird], specs, world, 0.05);
      poses.add(bird.pose);
      if (bird.pose === 'strike' && last !== 'strike') strikes += 1;
      last = bird.pose;
      if (bird.hunt?.spot) spots.add(`${bird.hunt.spot.x.toFixed(1)},${bird.hunt.spot.z.toFixed(1)}`);
    }
    for (const pose of ['wait', 'reach', 'strike']) expect(poses.has(pose)).toBe(true);
    // 20 minutes of ~20 s waits, half with a strike: about 30 strikes; half of them caught.
    expect(strikes).toBeGreaterThan(12);
    expect(strikes).toBeLessThan(60);
    expect(bird.eaten).toBeGreaterThan(strikes * 0.25);
    expect(bird.eaten).toBeLessThan(strikes * 0.8);
    expect(spots.size).toBeGreaterThan(2);
  });
});
