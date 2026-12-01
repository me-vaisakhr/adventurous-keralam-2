import { describe, expect, it } from 'vitest';
import { algae, pondLevel, stepsShowing } from './ponds.js';
import { MID_MONTH } from './sun.js';

const month = (index: number) => MID_MONTH[index] ?? 1;

describe('temple ponds', () => {
  it('is full after the monsoon and lowest before it', () => {
    expect(pondLevel(month(8))).toBe(0);
    expect(pondLevel(month(3))).toBeGreaterThan(1.5);
    expect(pondLevel(month(0))).toBeGreaterThan(pondLevel(month(10)));
  });
  it('greens in the dry heat when neglected, much less when cleaned, not in the monsoon', () => {
    expect(algae(month(2), true)).toBeGreaterThan(0.6);
    expect(algae(month(2), false)).toBeLessThan(algae(month(2), true) / 2);
    expect(algae(month(6), true)).toBe(0);
  });
  it('shows more steps the lower it stands', () => {
    expect(stepsShowing(0)).toBe(0);
    expect(stepsShowing(2.2)).toBe(8);
  });
});
