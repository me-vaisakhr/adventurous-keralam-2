import { describe, expect, it } from 'vitest';
import { newBird, stepBirds } from '../activity.js';
import { CATTLE_EGRET_TEST_SPEC } from '../test-support.js';
import type { BirdGrazer, BirdWorld } from '../types.js';
import { followGrazer } from './follow-grazer.js';

const spec = { ...CATTLE_EGRET_TEST_SPEC, addon: followGrazer({ near: [1, 3], snapsPerMinute: 12, ridePerMinute: 0 }) };
const specs = new Map([[spec.id, spec]]);

function world(cow: BirdGrazer): BirdWorld {
  return {
    clock: 0, hour: 10, month: 0, rain: 0, threats: [], perches: [], grazers: [cow], objects: [],
    water: () => 0, open: (x, z) => Math.abs(x) < 80 && Math.abs(z) < 80,
  };
}

describe('follow-grazer (the cattle egret)', () => {
  it('keeps 1–3 m from a grazing cow as she moves, and snaps up what she flushes', () => {
    const cow: BirdGrazer = { id: 'cow', x: 10, z: 0, heading: Math.PI / 2, speed: 0.2, grazing: true, swish: false, radius: 0.6, height: 1.1 };
    const w = world(cow);
    const bird = newBird('b1', spec, { x: 0, z: 0 }, 5);
    const gaps: number[] = [];
    for (let t = 0; t < 120; t += 0.05) {
      w.clock = t;
      cow.z -= cow.speed * 0.05; // walking toward −z
      stepBirds([bird], specs, w, 0.05);
      if (t > 20) gaps.push(Math.hypot(bird.x - cow.x, bird.z - cow.z));
    }
    expect(Math.max(...gaps)).toBeLessThan(4);
    expect(Math.min(...gaps)).toBeGreaterThan(0.7);
    // About 12 snaps a minute for ~100 s, 70% caught.
    expect(bird.eaten).toBeGreaterThan(8);
    expect(bird.eaten).toBeLessThan(25);
  });

  it('hops off when the cow swishes beside it', () => {
    const cow: BirdGrazer = { id: 'cow', x: 1.2, z: 0, heading: 0, speed: 0, grazing: true, swish: false, radius: 0.6, height: 1.1 };
    const w = world(cow);
    const bird = newBird('b1', spec, { x: 0, z: 0 }, 5);
    for (let t = 0; t < 3; t += 0.05) stepBirds([bird], specs, w, 0.05);
    const before = Math.hypot(bird.x - cow.x, bird.z - cow.z);
    cow.swish = true;
    for (let t = 0; t < 1.5; t += 0.05) stepBirds([bird], specs, w, 0.05);
    expect(Math.hypot(bird.x - cow.x, bird.z - cow.z)).toBeGreaterThan(before + 0.5);
  });

  it('rides a grazing cow’s back now and then, moving with her', () => {
    const riding = { ...CATTLE_EGRET_TEST_SPEC, addon: followGrazer({ near: [1, 3], snapsPerMinute: 12, ridePerMinute: 30 }) };
    const cow: BirdGrazer = { id: 'cow', x: 3, z: 0, heading: 0, speed: 0.2, grazing: true, swish: false, radius: 0.6, height: 1.1 };
    const w = world(cow);
    const bird = newBird('b1', riding, { x: 0, z: 0 }, 9);
    let rode = false;
    for (let t = 0; t < 60; t += 0.05) {
      w.clock = t;
      cow.x += cow.speed * 0.05;
      stepBirds([bird], new Map([[riding.id, riding]]), w, 0.05);
      if (bird.mode === 'perched' && bird.y > 1) {
        rode = true;
        expect(Math.hypot(bird.x - cow.x, bird.z - cow.z)).toBeLessThan(0.3);
      }
    }
    expect(rode).toBe(true);
  });
});
