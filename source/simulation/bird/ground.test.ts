import { describe, expect, it } from 'vitest';
import { stepWalk } from './ground.js';
import { CATTLE_EGRET_TEST_SPEC, testBird } from './test-support.js';
import { HOUSE_CROW } from './species/house-crow.js';

const openAll = () => true;

describe('stepWalk', () => {
  it('walks to the spot at its pace, the phase stepping with its stride', () => {
    const bird = testBird({ x: 0, z: 0 });
    let arrived = false;
    let steps = 0;
    let last = 0;
    for (let t = 0; t < 10 && !arrived; t += 0.05) {
      arrived = stepWalk(bird, CATTLE_EGRET_TEST_SPEC, { x: 2, z: 0 }, 0.3, openAll, 0.05);
      if (bird.phase < last) steps += 1;
      last = bird.phase;
    }
    expect(arrived).toBe(true);
    expect(bird.pose).toBe('stand');
    // 2 m at 0.12 m a step: about 16 strides.
    expect(steps).toBeGreaterThan(10);
    expect(steps).toBeLessThan(22);
  });

  it('a crow walks at an easy pace and hops, a phase each hop, when it hurries', () => {
    const slow = testBird({ x: 0, z: 0 });
    stepWalk(slow, HOUSE_CROW, { x: 2, z: 0 }, 0.35, openAll, 0.05);
    expect(slow.pose).toBe('walk');
    const quick = testBird({ x: 0, z: 0 });
    let hops = 0;
    let last = 0;
    for (let t = 0; t < 10 && quick.x < 1.99; t += 0.05) {
      stepWalk(quick, HOUSE_CROW, { x: 2, z: 0 }, 0.8, openAll, 0.05);
      if (quick.x < 1.85) expect(quick.pose).toBe('hop');
      if (quick.phase < last) hops += 1;
      last = quick.phase;
    }
    // 2 m at 0.25 m a hop: about 8 hops.
    expect(hops).toBeGreaterThan(5);
    expect(hops).toBeLessThan(10);
  });

  it('goes round a wall in its way', () => {
    const bird = testBird({ x: 0, z: 0 });
    const open = (x: number, z: number) => !(x > 0.9 && x < 1.1 && Math.abs(z) < 0.5);
    let arrived = false;
    for (let t = 0; t < 30 && !arrived; t += 0.05) arrived = stepWalk(bird, CATTLE_EGRET_TEST_SPEC, { x: 2, z: 0 }, 0.3, open, 0.05);
    expect(arrived).toBe(true);
  });

  it('will not wade deeper than its legs', () => {
    const bird = testBird({ x: 0, z: 0 });
    const water = (x: number) => (x > 1 ? 0.2 : 0);
    const open = (x: number, z: number) => water(x) <= CATTLE_EGRET_TEST_SPEC.ground.wades && Math.abs(z) < 50;
    for (let t = 0; t < 10; t += 0.05) stepWalk(bird, CATTLE_EGRET_TEST_SPEC, { x: 3, z: 0 }, 0.3, open, 0.05);
    expect(bird.x).toBeLessThan(1.05);
  });

  it('wades out of water deeper than its legs if it finds itself in it', () => {
    const bird = testBird({ x: 0, z: 0 });
    const water = (x: number) => (x < 1 ? 0.2 : 0);
    const open = (x: number) => water(x) <= CATTLE_EGRET_TEST_SPEC.ground.wades;
    let arrived = false;
    for (let t = 0; t < 30 && !arrived; t += 0.05) arrived = stepWalk(bird, CATTLE_EGRET_TEST_SPEC, { x: 3, z: 0 }, 0.3, open, 0.05);
    expect(arrived).toBe(true);
  });

  it('walks down a bank with its feet on the ground all the way', () => {
    const bird = testBird({ x: 0, z: 0 });
    const bank = (x: number) => -Math.max(0, Math.min(1, x - 1)) * 0.4;
    for (let t = 0; t < 30; t += 0.05) {
      stepWalk(bird, CATTLE_EGRET_TEST_SPEC, { x: 3, z: 0 }, 0.3, () => true, 0.05, bank);
      expect(bird.y).toBeCloseTo(bank(bird.x), 6);
    }
    expect(bird.y).toBeCloseTo(-0.4, 3);
  });
});
