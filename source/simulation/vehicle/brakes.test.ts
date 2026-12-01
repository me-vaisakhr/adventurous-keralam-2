import { describe, expect, it } from 'vitest';
import { brakeForces } from './brakes.js';
import { airDrag, rollingDrag } from './resistance.js';

const DRUMS = { most: 0.8, front: 0.6, hand: 0.3 };
const WEIGHT = 1200 * 9.81;

describe('brakes and resistance', () => {
  it('splits the foot brake front and rear, the handbrake on the rear', () => {
    const full = brakeForces(DRUMS, WEIGHT, 1, false);
    expect(full.front).toBeCloseTo(WEIGHT * 0.48);
    expect(full.rear).toBeCloseTo(WEIGHT * 0.32);
    const hand = brakeForces(DRUMS, WEIGHT, 0, true);
    expect(hand.front).toBe(0);
    expect(hand.rear).toBeCloseTo(WEIGHT * 0.3);
  });

  it('drags by the square of speed, against the motion', () => {
    expect(airDrag(1.276, 30)).toBeCloseTo(689.0, 0);
    expect(airDrag(1.276, -30)).toBeCloseTo(-689.0, 0);
  });

  it('rolls harder on mud and on a soft tyre', () => {
    expect(rollingDrag('mud', 170, WEIGHT)).toBeGreaterThan(
      rollingDrag('tar', 170, WEIGHT),
    );
    expect(rollingDrag('tar', 60, WEIGHT)).toBeGreaterThan(
      rollingDrag('tar', 170, WEIGHT),
    );
  });
});
