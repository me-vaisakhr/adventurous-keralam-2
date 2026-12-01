import { describe, expect, it } from 'vitest';
import { newBird, stepBirds } from './activity.js';
import { CATTLE_EGRET_TEST_SPEC } from './test-support.js';
import type { BirdThreat, BirdWorld } from './types.js';

function field(over: Partial<BirdWorld> = {}): BirdWorld {
  return {
    clock: 0,
    hour: 10,
    month: 0,
    rain: 0,
    threats: [],
    perches: [{ id: 'roost-1', kind: 'roost', x: 50, y: 9, z: 0 }],
    grazers: [],
    objects: [],
    water: () => 0,
    open: (x, z) => Math.abs(x) < 80 && Math.abs(z) < 80,
    ...over,
  };
}

const dog = (x: number, vx: number, noise = 0): BirdThreat => ({ id: 'dog', kind: 'dog', x, z: 0, vx, vz: 0, radius: 0.3, height: 0.6, noise });
const person = (x: number): BirdThreat => ({ id: 'p', kind: 'person', x, z: 0, vx: 0, vz: 0, radius: 0.3, height: 1.6, noise: 0 });

function run(world: BirdWorld, seconds: number, at = { x: 0, z: 0 }) {
  const bird = newBird('b1', CATTLE_EGRET_TEST_SPEC, at, 3);
  const specs = new Map([[CATTLE_EGRET_TEST_SPEC.id, CATTLE_EGRET_TEST_SPEC]]);
  const activities = new Set<string>();
  for (let t = 0; t < seconds; t += 0.05) {
    world.clock = t;
    stepBirds([bird], specs, world, 0.05);
    activities.add(bird.activity);
  }
  return { bird, activities };
}

describe('the bird activity loop', () => {
  it('flushes from a dog running at it and lands well away', () => {
    const { bird, activities } = run(field({ threats: [dog(8, -5)] }), 8);
    expect(activities.has('flee')).toBe(true);
    expect(Math.hypot(bird.x - 8, bird.z)).toBeGreaterThan(15);
    expect(bird.mode).toBe('ground');
  });

  it('watches a person standing near without going', () => {
    const { bird, activities } = run(field({ threats: [person(5.5)] }), 3);
    expect(activities.has('alert')).toBe(true);
    expect(activities.has('flee')).toBe(false);
    expect(bird.pose).toBe('alert');
  });

  it('gets used to a person standing near, and goes back to feeding; watches again when they move', () => {
    let foraged = 0;
    const spec = { ...CATTLE_EGRET_TEST_SPEC, addon: { id: 'count', forage: () => { foraged += 1; } } };
    const bird = newBird('b1', spec, { x: 0, z: 0 }, 3);
    const standing = person(5.5);
    const world = field({ threats: [standing] });
    const specs = new Map([[spec.id, spec]]);
    for (let t = 0; t < 10; t += 0.05) {
      world.clock = t;
      stepBirds([bird], specs, world, 0.05);
    }
    expect(bird.activity).toBe('forage');
    expect(foraged).toBeGreaterThan(20);
    world.threats = [{ ...standing, vx: -0.4 }];
    world.clock = 10.05;
    stepBirds([bird], specs, world, 0.05);
    expect(bird.activity).toBe('alert');
  });

  it('turns toward a dog barking behind a wall and stays put', () => {
    const wall = { id: 'wall', kind: 'wall' as const, x: 3, z: 0, shape: { halfX: 0.15, halfZ: 6 }, bottom: 0, top: 2.2, opacity: 1 };
    const { bird, activities } = run(field({ threats: [dog(6, 0, 30)], objects: [wall] }), 3);
    expect(activities.has('alert')).toBe(true);
    expect(activities.has('flee')).toBe(false);
    expect(Math.abs(bird.heading)).toBeLessThan(0.2);
  });

  it('goes to roost at dusk and sleeps on the roost', () => {
    const { bird } = run(field({ hour: 18.5 }), 20);
    expect(bird.activity).toBe('roost');
    expect(bird.mode).toBe('perched');
    expect(bird.perch).toBe('roost-1');
    expect(bird.pose).toBe('sleep');
  });

  it('stands hunched in heavy rain', () => {
    const { bird } = run(field({ rain: 0.8 }), 2);
    expect(bird.activity).toBe('shelter');
    expect(bird.pose).toBe('hunch');
  });

  it('forages through its add-on in fair weather by day', () => {
    let foraged = 0;
    const spec = { ...CATTLE_EGRET_TEST_SPEC, addon: { id: 'count', forage: () => { foraged += 1; } } };
    const bird = newBird('b1', spec, { x: 0, z: 0 }, 3);
    const world = field();
    for (let t = 0; t < 2; t += 0.05) stepBirds([bird], new Map([[spec.id, spec]]), world, 0.05);
    expect(foraged).toBeGreaterThan(30);
    expect(bird.activity).toBe('forage');
  });
});
