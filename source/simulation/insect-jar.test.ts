import { describe, expect, it } from 'vitest';
import { HOUSE_PLACEMENTS } from './house-placement.js';
import { overWater } from './water-bodies.js';
import {
  BOTTLES,
  bottleSpots,
  JAR_LIFE,
  jarredCondition,
} from './insect-jar.js';

describe('bottles and jars', () => {
  it('hold one, two or four, and only a kuppi tucks at the waist', () => {
    expect(BOTTLES.kuppi).toMatchObject({ capacity: 1, waist: true });
    expect(BOTTLES.soda).toMatchObject({ capacity: 2, waist: false });
    expect(BOTTLES.jar).toMatchObject({ capacity: 4, waist: false });
  });

  it('weakens an insect alone after about 5 minutes and kills it after about 10', () => {
    expect(jarredCondition(JAR_LIFE.weakAfter - 1, 1)).toBe('lively');
    expect(jarredCondition(JAR_LIFE.weakAfter + 1, 1)).toBe('weak');
    expect(jarredCondition(JAR_LIFE.deadAfter + 1, 1)).toBe('dead');
  });

  it('shortens both for every insect sharing the bottle', () => {
    const alone = JAR_LIFE.weakAfter * 0.9;
    expect(jarredCondition(alone, 1)).toBe('lively');
    expect(jarredCondition(alone, 2)).toBe('weak');
    expect(jarredCondition(JAR_LIFE.deadAfter * 0.75, 2)).toBe('dead');
  });

  it('puts one on each house kitchen worktop, by the chayakada and along waysides', () => {
    const { fixed, wayside } = bottleSpots();
    for (const house of HOUSE_PLACEMENTS)
      expect(
        fixed.some(
          (spot) =>
            spot.source === 'kitchen' &&
            Math.hypot(spot.x - house.x, spot.z - house.z) < 8 &&
            spot.y > house.floor,
        ),
      ).toBe(true);
    expect(fixed.filter((spot) => spot.source === 'shop').length).toBe(2);
    expect(wayside.length).toBeGreaterThan(30);
    for (const spot of [...fixed, ...wayside])
      expect(overWater(spot)).toBe(false);
  });
});
