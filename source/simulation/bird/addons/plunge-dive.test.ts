import { describe, expect, it } from 'vitest';
import { newBird, stepBirds } from '../activity.js';
import { CATTLE_EGRET_TEST_SPEC } from '../test-support.js';
import type { BirdPerch, BirdSpec, BirdWorld } from '../types.js';
import { plungeDive } from './plunge-dive.js';

/** A small kingfisher-shaped stand-in: perches on twigs over water, plunges for fish. */
const KINGFISHER: BirdSpec = {
  ...CATTLE_EGRET_TEST_SPEC,
  id: 'bird.test-common-kingfisher',
  body: { ...CATTLE_EGRET_TEST_SPEC.body, length: 0.16 },
  perch: { on: ['twig', 'branch', 'post'], tailBob: true },
  addon: plungeDive({
    watch: [10, 30],
    diveChance: 0.5,
    hoverChance: 0.3,
    catchChance: 0.5,
    reach: [1, 3],
    depth: 0.2,
    watchesPerPerch: [2, 4],
  }),
};
const specs = new Map([[KINGFISHER.id, KINGFISHER]]);

/** A pond 8 m across at (0, 0), 60 cm deep but for its last metre; twigs over its edge, a post far off on dry land. */
const pond = (x: number, z: number) => Math.max(0, Math.min(0.6, (4 - Math.hypot(x, z)) * 0.6));
const perches: BirdPerch[] = [
  { id: 'twig-1', kind: 'twig', x: 3.5, y: 1, z: 0 },
  { id: 'twig-2', kind: 'twig', x: -3.2, y: 1.2, z: 1.5 },
  { id: 'post-dry', kind: 'post', x: 20, y: 1.2, z: 0 },
];

function field(): BirdWorld {
  return {
    clock: 0, hour: 10, month: 0, rain: 0, threats: [], perches, grazers: [], objects: [],
    water: pond,
    open: (x, z) => Math.abs(x) < 40 && Math.abs(z) < 40,
  };
}

describe('plunge-dive (the common kingfisher)', () => {
  it('watches from twigs over the water, plunges under the surface for fish, beats them on the perch', () => {
    const world = field();
    const bird = newBird('k', KINGFISHER, { x: 6, z: 0 }, 9);
    const poses = new Set<string>();
    const used = new Set<string>();
    let perched = 0;
    let steps = 0;
    let under = 0;
    let dives = 0;
    let last = '';
    for (let t = 0; t < 900; t += 0.05) {
      world.clock = t;
      stepBirds([bird], specs, world, 0.05);
      poses.add(bird.pose);
      if (bird.perch && bird.mode === 'perched') used.add(bird.perch);
      if (bird.pose === 'dive' && last !== 'dive') dives += 1;
      last = bird.pose;
      const surface = pond(bird.x, bird.z);
      if (surface > 0 && bird.y < surface) under += 1;
      if (t > 30) {
        steps += 1;
        if (bird.mode === 'perched') perched += 1;
      }
    }
    expect(perched / steps).toBeGreaterThan(0.6);
    expect(dives).toBeGreaterThan(4);
    expect(under).toBeGreaterThan(0);
    expect(bird.eaten).toBeGreaterThan(1);
    for (const pose of ['dive', 'hover', 'beat']) expect(poses.has(pose)).toBe(true);
    // Only the twigs over the water, never the post on dry land.
    expect(used.has('post-dry')).toBe(false);
    expect(used.size).toBeGreaterThan(1);
  });
});
