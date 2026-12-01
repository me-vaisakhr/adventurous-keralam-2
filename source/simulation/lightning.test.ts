import { describe, expect, it } from 'vitest';
import {
  attractiveRadius,
  flashRate,
  kilometresFromDelay,
  stepEffect,
  stepVoltage,
  stormLikelihood,
  strikePoint,
  strikingDistance,
  strokeCurrent,
  thunderDelay,
  thunderSound,
} from './lightning.js';

describe('lightning', () => {
  it('lets thunder lag the flash: three seconds to a kilometre', () => {
    expect(thunderDelay(1029)).toBeCloseTo(3, 2);
    expect(kilometresFromDelay(9)).toBeCloseTo(3.087, 3);
  });
  it('draws stroke currents round a median near 31 kA', () => {
    expect(strokeCurrent(0.5)).toBeCloseTo(31, 0);
    expect(strokeCurrent(0.05)).toBeLessThan(15);
    expect(strokeCurrent(0.95)).toBeGreaterThan(70);
  });
  it('lets taller objects and bigger strokes reach further', () => {
    expect(attractiveRadius(30, 15)).toBeGreaterThan(
      attractiveRadius(30, 1.7) * 3,
    );
    expect(attractiveRadius(60, 15)).toBeGreaterThan(attractiveRadius(30, 15));
    expect(strikingDistance(30)).toBeGreaterThan(80);
  });
  it('sends a strike to a lone tall palm rather than the person beside it, or the ground', () => {
    const objects = [
      { id: 'palm', x: 0, z: 0, height: 15 },
      { id: 'person', x: 8, z: 0, height: 1.7 },
    ];
    expect(strikePoint(objects, { x: 7, z: 0 }, 30).id).toBe('palm');
    expect(strikePoint(objects, { x: 200, z: 0 }, 30).id).toBeUndefined();
  });
  it('makes the ground near a strike deadly to stand on, and worse for a cow’s wide stance', () => {
    expect(stepEffect(stepVoltage(30, 5))).toBe('dangerous to life');
    expect(stepVoltage(30, 5, 1.6)).toBeGreaterThan(stepVoltage(30, 5, 0.8));
    expect(stepEffect(stepVoltage(30, 200))).not.toBe('dangerous to life');
  });
  it('brews storms on pre-monsoon afternoons, rarely on January mornings', () => {
    expect(stormLikelihood(4, 16)).toBeGreaterThan(0.6);
    expect(stormLikelihood(1, 9)).toBeLessThan(0.05);
  });
  it('flashes more overhead, and cracks close by but only rumbles far off', () => {
    expect(flashRate(0)).toBeGreaterThan(flashRate(10000) * 3);
    expect(thunderSound(300).crack).toBeGreaterThan(0.5);
    expect(thunderSound(8000).crack).toBe(0);
    expect(thunderSound(8000).rumble).toBeGreaterThan(0);
    expect(thunderSound(20000).rumble).toBe(0);
  });
});
