import { describe, expect, it } from 'vitest';
import {
  darkAdapted,
  fireLumens,
  lampLight,
  LAMPS,
  moonLight,
  moonLit,
  moonPosition,
  seenBrightness,
  sightAt,
  skyLight,
  STARLIGHT,
  twilightMinutes,
} from './light.js';
import { sunPosition } from './sun.js';

describe('light and dark', () => {
  it('runs from about 100 000 lux at noon to starlight on a moonless night', () => {
    expect(skyLight(90)).toBeGreaterThan(90000);
    expect(skyLight(90)).toBeLessThan(130000);
    expect(skyLight(0)).toBeGreaterThan(400);
    expect(skyLight(0)).toBeLessThan(1000);
    expect(skyLight(-6)).toBeGreaterThan(1);
    expect(skyLight(-6)).toBeLessThan(10);
    expect(skyLight(-30)).toBe(STARLIGHT);
    expect(skyLight(30, 1)).toBeLessThan(skyLight(30) * 0.3);
  });
  it('falls smoothly through the horizon', () => {
    expect(skyLight(0.5) / skyLight(-0.5)).toBeLessThan(2);
  });
  it('lights the ground with about a quarter lux from a high full moon, little from a crescent', () => {
    expect(moonLit(0.5)).toBeCloseTo(1, 6);
    expect(moonLit(0)).toBeCloseTo(0, 6);
    expect(moonLight(0.5, 80)).toBeGreaterThan(0.2);
    expect(moonLight(0.5, 80)).toBeLessThan(0.3);
    expect(moonLight(0.15, 80)).toBeLessThan(0.05);
    expect(moonLight(0.5, -5)).toBe(0);
  });
  it('raises the full moon as the sun sets', () => {
    const sunset = 18.6;
    const day = 105;
    expect(Math.abs(moonPosition(sunset, day, 0.5).elevation)).toBeLessThan(5);
    expect(moonPosition(0.5, day, 0.5).elevation).toBeGreaterThan(60);
    // A new moon goes with the sun.
    expect(moonPosition(12.4, day, 0).elevation).toBeCloseTo(
      sunPosition(12.4, day).elevation,
      6,
    );
  });
  it('lets lamp light fall off with the square of the distance', () => {
    const near = lampLight(LAMPS.bulb60, 1);
    expect(lampLight(LAMPS.bulb60, 2)).toBeCloseTo(near / 4, 6);
    expect(near).toBeGreaterThan(50);
    // A kerosene lamp is enough to read by only close up.
    expect(lampLight(LAMPS.kerosene, 0.5)).toBeGreaterThan(5);
    expect(lampLight(LAMPS.kerosene, 2)).toBeLessThan(1);
    expect(lampLight(LAMPS.flashlight, 5)).toBeGreaterThan(
      lampLight(LAMPS.flashlight, 5, false) * 10,
    );
    expect(fireLumens(20e3)).toBeCloseTo(400, 6);
  });
  it('says what eyes can do at each light', () => {
    expect(sightAt(skyLight(45))).toBe('reading');
    expect(sightAt(lampLight(LAMPS.bulb40, 1.5))).toBe('colours');
    expect(sightAt(moonLight(0.5, 60))).toBe('shapes');
    expect(sightAt(STARLIGHT)).toBe('outlines');
    expect(sightAt(0)).toBe('nothing');
  });
  it('adapts eyes to the dark over half an hour, and maps light to a seen brightness', () => {
    expect(darkAdapted(0)).toBe(0);
    expect(darkAdapted(5)).toBeLessThan(darkAdapted(30));
    expect(darkAdapted(30)).toBeGreaterThan(0.9);
    expect(seenBrightness(100000)).toBe(1);
    expect(seenBrightness(0.1)).toBeLessThan(seenBrightness(100));
    expect(seenBrightness(0)).toBe(0);
  });
  it('keeps tropical twilight short: under half an hour', () => {
    expect(twilightMinutes(80)).toBeGreaterThan(20);
    expect(twilightMinutes(172)).toBeLessThan(30);
  });
});
