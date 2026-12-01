import { describe, expect, it } from 'vitest';
import { newParts, share, withPart, working, wornBy } from './parts.js';

type P = 'battery' | 'fan-belt';

describe('parts', () => {
  it('start fitted and new', () => {
    const parts = newParts<P>(['battery', 'fan-belt']);
    expect(parts.battery).toEqual({ fitted: true, condition: 1 });
    expect(working(parts, 'battery')).toBe(true);
    expect(share(parts, 'fan-belt')).toBe(1);
  });

  it('a removed part does not work and counts as nothing', () => {
    const parts = withPart(newParts<P>(['battery', 'fan-belt']), 'fan-belt', {
      fitted: false,
    });
    expect(working(parts, 'fan-belt')).toBe(false);
    expect(share(parts, 'fan-belt')).toBe(0);
  });

  it('a worn-out part fails below its threshold', () => {
    const parts = withPart(newParts<P>(['battery', 'fan-belt']), 'battery', {
      condition: 0.1,
    });
    expect(working(parts, 'battery')).toBe(true);
    expect(working(parts, 'battery', 0.2)).toBe(false);
    expect(share(parts, 'battery')).toBeCloseTo(0.1);
  });

  it('wears by use, never below zero, and does not change the original', () => {
    const parts = newParts<P>(['battery', 'fan-belt']);
    const worn = wornBy(parts, 'fan-belt', 0.3);
    expect(worn['fan-belt'].condition).toBeCloseTo(0.7);
    expect(wornBy(worn, 'fan-belt', 5)['fan-belt'].condition).toBe(0);
    expect(parts['fan-belt'].condition).toBe(1);
  });
});
