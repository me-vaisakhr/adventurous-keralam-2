import { describe, expect, it } from 'vitest';
import { backgroundInsects } from './background-insects.js';
import { overWater } from './water-bodies.js';

const everywhere = { x: 0, z: -50 };
const WHOLE_VILLAGE = 500;

describe('background insects', () => {
  it('are the same for the same clock, on every client', () => {
    expect(backgroundInsects(123.4, everywhere, WHOLE_VILLAGE)).toEqual(
      backgroundInsects(123.4, everywhere, WHOLE_VILLAGE),
    );
  });

  it('move on as the clock runs', () => {
    const now = backgroundInsects(100, everywhere, WHOLE_VILLAGE);
    const later = backgroundInsects(106, everywhere, WHOLE_VILLAGE);
    expect(now.length).toBeGreaterThan(20);
    expect(later).not.toEqual(now);
  });

  it('rest only on land, and stay within the radius asked for', () => {
    for (let clock = 0; clock < 120; clock += 3.7)
      for (const insect of backgroundInsects(clock, everywhere, WHOLE_VILLAGE))
        if (!insect.flying) expect(overWater(insect.at)).toBe(false);
    const centre = { x: 10, z: -20 };
    for (const insect of backgroundInsects(50, centre, 20))
      expect(
        Math.hypot(insect.at.x - centre.x, insect.at.z - centre.z),
      ).toBeLessThanOrEqual(20);
  });
});
