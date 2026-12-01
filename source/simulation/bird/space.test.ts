import { describe, expect, it } from 'vitest';
import { groundOpen, insideSomething, separate } from './space.js';
import { CATTLE_EGRET_TEST_SPEC, testBird } from './test-support.js';
import type { BirdWorld } from './types.js';

function world(over: Partial<BirdWorld> = {}): BirdWorld {
  return {
    clock: 0, hour: 10, month: 0, rain: 0, threats: [], perches: [],
    grazers: [{ id: 'cow', x: 5, z: 0, heading: 0, speed: 0, grazing: true, swish: false, radius: 0.6, height: 1.1 }],
    objects: [{ id: 'wall', kind: 'wall', x: -5, z: 0, shape: { halfX: 0.15, halfZ: 3 }, bottom: 0, top: 1.8, opacity: 1 }],
    water: (x) => (x > 20 ? 0.3 : 0),
    open: () => true,
    ...over,
  };
}

describe('space', () => {
  it('knows when a bird would be inside a cow, a wall, or neither; above them is clear', () => {
    const w = world();
    expect(insideSomething(5.3, 0.1, 0, 0.12, w)).toBe(true);
    expect(insideSomething(5, 1.2, 0, 0.12, w)).toBe(false);
    expect(insideSomething(-5, 0.1, 2, 0.12, w)).toBe(true);
    expect(insideSomething(-5, 2, 2, 0.12, w)).toBe(false);
    expect(insideSomething(0, 0.1, 0, 0.12, w)).toBe(false);
  });

  it('will not walk into a cow, a wall or water deeper than its legs', () => {
    const open = groundOpen(CATTLE_EGRET_TEST_SPEC, world());
    expect(open(5, 0.3)).toBe(false);
    expect(open(-5, 0)).toBe(false);
    expect(open(25, 0)).toBe(false);
    expect(open(2, 2)).toBe(true);
  });

  it('pushes two birds on one spot apart, to at least a body length', () => {
    const a = testBird({ x: 0, z: 0 }, 1);
    const b = { ...testBird({ x: 0.1, z: 0 }, 2), id: 'b2' };
    const specs = new Map([[CATTLE_EGRET_TEST_SPEC.id, CATTLE_EGRET_TEST_SPEC]]);
    for (let i = 0; i < 10; i++) separate([a, b], specs, world());
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThanOrEqual(CATTLE_EGRET_TEST_SPEC.body.length - 1e-6);
  });

  it('never pushes a bird into the cow', () => {
    const a = testBird({ x: 4.25, z: 0 }, 1);
    const b = { ...testBird({ x: 4.0, z: 0 }, 2), id: 'b2' };
    const specs = new Map([[CATTLE_EGRET_TEST_SPEC.id, CATTLE_EGRET_TEST_SPEC]]);
    const w = world();
    for (let i = 0; i < 10; i++) separate([a, b], specs, w);
    for (const bird of [a, b]) expect(insideSomething(bird.x, 0.05, bird.z, 0.12, w)).toBe(false);
  });
});
