import { describe, expect, it } from 'vitest';
import {
  curtainWidth,
  fallLook,
  impactSpeed,
  sprayReach,
  throwDistance,
} from './falls.js';

describe('waterfalls', () => {
  it('strikes the pool at about 9 m/s after a 4.5 m fall', () => {
    expect(impactSpeed(4.5)).toBeCloseTo(9.4, 1);
    expect(throwDistance(1, 4.5)).toBeCloseTo(0.96, 2);
  });
  it('widens and throws its spray further with more water, up to the lip', () => {
    expect(curtainWidth(1, 6)).toBeGreaterThan(curtainWidth(0.05, 6) * 3);
    expect(curtainWidth(50, 6)).toBe(6);
    expect(sprayReach(2, 4.5, 0)).toBeGreaterThan(sprayReach(0.05, 4.5, 0));
    expect(sprayReach(0.5, 4.5, 4)).toBeGreaterThan(sprayReach(0.5, 4.5, 0));
  });
  it('is threads in April, a curtain after the monsoon and a torrent in spate', () => {
    expect(fallLook(0.02)).toBe('threads');
    expect(fallLook(0.3)).toBe('curtain');
    expect(fallLook(3)).toBe('torrent');
    expect(fallLook(0)).toBe('dry');
  });
});
