import { describe, expect, it } from 'vitest';
import { paceAsk, pursuitSteer } from './core.js';

describe('pursuitSteer', () => {
  it('is straight for an aim dead ahead, left (+) for one to the left', () => {
    expect(
      pursuitSteer({ x: 0, z: 0, heading: 0 }, { x: 10, z: 0 }, 1.1, 0.6),
    ).toBeCloseTo(0);
    // Heading 0 is +x; −z is to its left.
    expect(
      pursuitSteer({ x: 0, z: 0, heading: 0 }, { x: 10, z: -2 }, 1.1, 0.6),
    ).toBeGreaterThan(0);
    expect(
      pursuitSteer({ x: 0, z: 0, heading: 0 }, { x: 10, z: 2 }, 1.1, 0.6),
    ).toBeLessThan(0);
  });

  it('never asks past the lock', () => {
    const steer = pursuitSteer(
      { x: 0, z: 0, heading: 0 },
      { x: 0, z: -1 },
      1.1,
      0.6,
    );
    expect(steer).toBeCloseTo(0.6);
  });
});

describe('paceAsk', () => {
  it('drives under the pace, brakes well over it, neither near it', () => {
    expect(paceAsk(2, 5).throttle).toBeGreaterThan(0);
    expect(paceAsk(2, 5).brake).toBe(0);
    expect(paceAsk(8, 5).brake).toBeGreaterThan(0);
    expect(paceAsk(8, 5).throttle).toBe(0);
    expect(paceAsk(5, 5)).toEqual({ throttle: 0, brake: 0 });
  });

  it('holds the brake on at a standstill when asked to stop', () => {
    expect(paceAsk(0, 0).brake).toBeGreaterThan(0);
  });
});
