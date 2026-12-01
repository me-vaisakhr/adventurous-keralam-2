import { describe, expect, it } from 'vitest';
import { REACH, reachStance } from './reach.js';

describe('reaching down', () => {
  it('stands upright for what the hanging hands already reach', () => {
    expect(reachStance(REACH.hanging)).toEqual({
      bow: 0,
      crouch: 0,
      reachable: true,
    });
  });

  it('bends at the hips first, legs nearly straight, down to the hinge', () => {
    const half = reachStance((REACH.hanging + REACH.hinge) / 2);
    expect(half.bow).toBeGreaterThan(0);
    expect(half.bow).toBeLessThan(REACH.bow);
    expect(half.crouch).toBe(0);
    expect(reachStance(REACH.hinge)).toMatchObject({
      bow: REACH.bow,
      crouch: 0,
    });
  });

  it('bends the knees as well for anything lower, down to its lowest', () => {
    const low = reachStance((REACH.hinge + REACH.lowest) / 2);
    expect(low.bow).toBe(REACH.bow);
    expect(low.crouch).toBeGreaterThan(0);
    expect(low.crouch).toBeLessThan(1);
    expect(reachStance(REACH.lowest)).toMatchObject({
      crouch: 1,
      reachable: true,
    });
  });

  it('cannot reach further down than that', () => {
    expect(reachStance(REACH.lowest - 0.05).reachable).toBe(false);
  });
});
