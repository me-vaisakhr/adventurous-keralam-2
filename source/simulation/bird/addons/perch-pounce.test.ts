import { describe, expect, it } from 'vitest';
import { newBird, stepBirds } from '../activity.js';
import { CATTLE_EGRET_TEST_SPEC } from '../test-support.js';
import type { BirdPerch, BirdSpec, BirdWorld } from '../types.js';
import { perchPounce } from './perch-pounce.js';

/** A kingfisher-shaped stand-in: perches on wires and posts, drops on prey below. */
const KINGFISHER: BirdSpec = {
  ...CATTLE_EGRET_TEST_SPEC,
  id: 'bird.test-kingfisher',
  perch: { on: ['wire', 'post', 'branch'], tailBob: true },
  addon: perchPounce({ watch: [10, 30], dropChance: 0.4, catchChance: 0.6, reach: [2, 6], watchesPerPerch: [2, 4] }),
};
const specs = new Map([[KINGFISHER.id, KINGFISHER]]);
const perches: BirdPerch[] = [
  { id: 'post-1', kind: 'post', x: 0, y: 1.4, z: 0 },
  { id: 'post-2', kind: 'post', x: 8, y: 1.4, z: 2 },
  { id: 'wire', kind: 'wire', x: 4, y: 5, z: -6 },
];

function field(over: Partial<BirdWorld> = {}): BirdWorld {
  return {
    clock: 0, hour: 10, month: 0, rain: 0, threats: [], perches, grazers: [], objects: [],
    water: () => 0,
    open: (x, z) => Math.abs(x) < 40 && Math.abs(z) < 40,
    ...over,
  };
}

describe('perch-pounce (the white-throated kingfisher)', () => {
  it('watches from its perches most of the time, drops on prey, beats its catch on the perch, moves between perches', () => {
    const world = field();
    const bird = newBird('k', KINGFISHER, { x: 2, z: 1 }, 21);
    let perched = 0;
    let steps = 0;
    const poses = new Set<string>();
    const used = new Set<string>();
    let drops = 0;
    let wasAir = false;
    for (let t = 0; t < 900; t += 0.05) {
      world.clock = t;
      stepBirds([bird], specs, world, 0.05);
      poses.add(bird.pose);
      if (bird.mode === 'perched' && bird.perch) used.add(bird.perch);
      if (bird.mode === 'ground' && bird.pose === 'snap' && wasAir) drops += 1;
      wasAir = bird.mode === 'air';
      if (t > 30) {
        steps += 1;
        if (bird.mode === 'perched') perched += 1;
      }
    }
    expect(perched / steps).toBeGreaterThan(0.75);
    expect(drops).toBeGreaterThan(4);
    expect(bird.eaten).toBeGreaterThan(2);
    expect(poses.has('beat')).toBe(true);
    expect(used.size).toBeGreaterThan(1);
  });

  it('with no perch in sight it watches from the ground and snaps at what comes near', () => {
    const world = field({ perches: [] });
    const bird = newBird('k', KINGFISHER, { x: 2, z: 1 }, 3);
    const start = { x: bird.x, z: bird.z };
    for (let t = 0; t < 300; t += 0.05) {
      world.clock = t;
      stepBirds([bird], specs, world, 0.05);
    }
    expect(Math.hypot(bird.x - start.x, bird.z - start.z)).toBeLessThan(0.5);
    expect(bird.eaten).toBeGreaterThan(0);
  });
});
