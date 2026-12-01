import { describe, expect, it } from 'vitest';
import { newBird, stepBirds } from '../activity.js';
import { CATTLE_EGRET_TEST_SPEC } from '../test-support.js';
import type { BirdFood, BirdObject, BirdSpec, BirdThreat, BirdWorld } from '../types.js';
import { scavenge } from './scavenge.js';

/** A crow-shaped stand-in: bold with people, mobs cats and dogs, scavenges. */
const CROW: BirdSpec = {
  ...CATTLE_EGRET_TEST_SPEC,
  id: 'bird.test-crow',
  perch: { on: ['branch', 'post', 'wire', 'roost'], tailBob: false },
  senses: { flush: { person: 3, dog: 2, cat: 1, vehicle: 4, cattle: 0 }, fov: 5.2 },
  addon: scavenge({ sight: 25, grabChance: 0.15, bite: 1.5, cawsPerMinute: 3, mobSight: 12, mobNear: [2, 3.5] }),
};
const specs = new Map([[CROW.id, CROW]]);

function yard(over: Partial<BirdWorld> = {}): BirdWorld {
  return {
    clock: 0, hour: 10, month: 0, rain: 0, threats: [], grazers: [], objects: [], food: [],
    perches: [{ id: 'palm', kind: 'branch', x: -8, y: 5, z: 0 }],
    water: (x, z) => (Math.hypot(x - 10, z) < 1.5 ? 0.02 : 0),
    open: (x, z) => Math.abs(x) < 30 && Math.abs(z) < 30,
    ...over,
  };
}

function run(world: BirdWorld, seconds: number, at = { x: 0, z: 0 }, seed = 3) {
  const bird = newBird('c', CROW, at, seed);
  for (let t = 0; t < seconds; t += 0.05) {
    world.clock = t;
    stepBirds([bird], specs, world, 0.05);
  }
  return bird;
}

describe('scavenge (the house crow)', () => {
  it('comes to scraps it can see and eats them down', () => {
    const scraps: BirdFood = { id: 'scraps', x: 8, z: 3, bites: 12 };
    const bird = run(yard({ food: [scraps] }), 120);
    expect(scraps.bites).toBeLessThan(6);
    expect(bird.eaten).toBeGreaterThan(5);
  });

  it('does not find scraps hidden behind a wall', () => {
    const wall: BirdObject = { id: 'wall', kind: 'wall', x: 4, z: 0, shape: { halfX: 0.15, halfZ: 6 }, bottom: 0, top: 2, opacity: 1 };
    const scraps: BirdFood = { id: 'scraps', x: 6, z: 0, bites: 12 };
    run(yard({ food: [scraps], objects: [wall] }), 30, { x: 0, z: 0 });
    expect(scraps.bites).toBe(12);
  });

  it('comes to food it is called to, though a wall hides it (the bali offering)', () => {
    const wall: BirdObject = { id: 'wall', kind: 'wall', x: 4, z: 0, shape: { halfX: 0.15, halfZ: 6 }, bottom: 0, top: 2, opacity: 1 };
    const rice: BirdFood = { id: 'bali', x: 6, z: 0, bites: 3, called: true };
    run(yard({ food: [rice], objects: [wall] }), 60, { x: 0, z: 0 });
    expect(rice.bites).toBeLessThan(3);
  });

  it('soaks a hard crust at the water before eating it', () => {
    const crust: BirdFood = { id: 'crust', x: 6, z: 0, bites: 4, hard: true };
    const spec = { ...CROW, addon: scavenge({ sight: 25, grabChance: 1, bite: 1.5, cawsPerMinute: 0, mobSight: 12, mobNear: [2, 3.5] }) };
    const bird = newBird('c', spec, { x: 0, z: 0 }, 5);
    const world = yard({ food: [crust] });
    let soaked = false;
    for (let t = 0; t < 60; t += 0.05) {
      world.clock = t;
      stepBirds([bird], new Map([[spec.id, spec]]), world, 0.05);
      if (bird.hunt?.soaking && bird.mode === 'ground' && world.water(bird.x, bird.z) > 0) soaked = true;
    }
    expect(soaked).toBe(true);
    expect(bird.eaten).toBeGreaterThan(0);
  });

  it('mobs a cat it sees: comes to a few metres, no nearer, calling in alarm', () => {
    // On the prowl (moving slowly).
    const cat: BirdThreat = { id: 'cat', kind: 'cat', x: 6, z: 0, vx: 0, vz: 0.3, radius: 0.2, height: 0.3, noise: 0 };
    const world = yard({ threats: [cat] });
    const bird = newBird('c', CROW, { x: 0, z: 0 }, 7);
    let alarmed = false;
    let nearest = Infinity;
    // Within the bout (20 s).
    for (let t = 0; t < 18; t += 0.05) {
      world.clock = t;
      stepBirds([bird], specs, world, 0.05);
      if (bird.calling === 'alarm') alarmed = true;
      if (t > 10) nearest = Math.min(nearest, Math.hypot(bird.x - cat.x, bird.z - cat.z));
    }
    expect(alarmed).toBe(true);
    expect(nearest).toBeGreaterThan(1.8);
    expect(Math.hypot(bird.x - cat.x, bird.z - cat.z)).toBeLessThan(4);
  });

  it('leaves a dog lying still alone, and eats beside him', () => {
    const dog: BirdThreat = { id: 'dog', kind: 'dog', x: 6, z: 0, vx: 0, vz: 0, radius: 0.3, height: 0.5, noise: 0 };
    const scraps: BirdFood = { id: 'scraps', x: 9, z: 3, bites: 12 };
    const world = yard({ threats: [dog], food: [scraps] });
    const bird = newBird('c', CROW, { x: 0, z: 0 }, 7);
    for (let t = 0; t < 90; t += 0.05) {
      world.clock = t;
      stepBirds([bird], specs, world, 0.05);
      expect(bird.calling).not.toBe('alarm');
    }
    expect(bird.eaten).toBeGreaterThan(3);
  });

  it('mobs a prowling cat in a bout, then leaves her be a while', () => {
    const cat: BirdThreat = { id: 'cat', kind: 'cat', x: 6, z: 0, vx: 0.3, vz: 0, radius: 0.2, height: 0.3, noise: 0 };
    const world = yard({ threats: [cat] });
    const bird = newBird('c', CROW, { x: 0, z: 0 }, 7);
    let first = 0;
    let quietFrom: number | undefined;
    let alarmAfter = false;
    for (let t = 0; t < 70; t += 0.05) {
      world.clock = t;
      stepBirds([bird], specs, world, 0.05);
      if (bird.calling === 'alarm' && first === 0) first = t;
      if (first > 0 && bird.calling !== 'alarm' && quietFrom === undefined && bird.activity === 'forage') quietFrom = t;
      if (quietFrom !== undefined && t > quietFrom + 1 && bird.calling === 'alarm') alarmAfter = true;
    }
    expect(first).toBeGreaterThan(0);
    // The bout ends within its 20 s (and some), and it does not mob again inside the minute's rest.
    expect(quietFrom).toBeDefined();
    expect((quietFrom ?? 99) - first).toBeLessThan(22);
    expect(alarmAfter).toBe(false);
  });
});
