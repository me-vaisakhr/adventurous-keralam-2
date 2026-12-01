import { describe, expect, it } from 'vitest';
import {
  daylightHours,
  declination,
  MID_MONTH,
  shadowLength,
  sunlightOnGround,
  sunPosition,
} from './sun.js';

const APRIL = MID_MONTH[3];
const JUNE = 172;
const DECEMBER = 355;

describe('the sun over Kerala', () => {
  it('swings between the tropics through the year', () => {
    expect(declination(JUNE)).toBeCloseTo(23.44, 0);
    expect(declination(DECEMBER)).toBeCloseTo(-23.44, 0);
    expect(Math.abs(declination(80))).toBeLessThan(1);
  });
  it('rises in the east, stands nearly overhead at noon in April and sets in the west', () => {
    const morning = sunPosition(8, APRIL);
    expect(morning.direction.x).toBeGreaterThan(0.5);
    expect(sunPosition(17, APRIL).direction.x).toBeLessThan(-0.5);
    // Solar noon runs about 25 minutes behind the IST clock.
    const noon = Math.max(
      ...Array.from(
        { length: 121 },
        (_, i) => sunPosition(11.5 + i / 60, APRIL).elevation,
      ),
    );
    expect(noon).toBeGreaterThan(87);
    expect(sunPosition(12.4, APRIL).elevation).toBeGreaterThan(87);
  });
  it('passes north of overhead in June and well south in December', () => {
    const june = sunPosition(12.4, JUNE);
    const december = sunPosition(12.4, DECEMBER);
    // North is −z.
    expect(june.direction.z).toBeLessThan(0);
    expect(december.direction.z).toBeGreaterThan(0);
    expect(december.elevation).toBeCloseTo(90 - 9.9 - 23.44, 0);
  });
  it('gives days close to twelve hours all year', () => {
    const june = daylightHours(JUNE);
    const december = daylightHours(DECEMBER);
    expect(june.length).toBeGreaterThan(12.5);
    expect(june.length).toBeLessThan(13);
    expect(december.length).toBeGreaterThan(11.3);
    expect(december.length).toBeLessThan(11.8);
    // Sunrise about 6:00–6:40 by the clock.
    expect(june.sunrise).toBeGreaterThan(5.9);
    expect(december.sunrise).toBeLessThan(6.8);
    expect(sunPosition(june.sunrise, JUNE).elevation).toBeCloseTo(-0.83, 0);
  });
  it('lights the ground with about 1000 W/m² overhead, less low down and under cloud', () => {
    expect(sunlightOnGround(90)).toBeGreaterThan(950);
    expect(sunlightOnGround(90)).toBeLessThan(1100);
    expect(sunlightOnGround(20)).toBeLessThan(sunlightOnGround(60) / 2);
    expect(sunlightOnGround(90, 1)).toBeLessThan(sunlightOnGround(90) * 0.3);
    expect(sunlightOnGround(-5)).toBe(0);
  });
  it('casts long shadows at dawn, almost none at an April noon', () => {
    expect(shadowLength(1.7, 89)).toBeLessThan(0.05);
    expect(shadowLength(1.7, 45)).toBeCloseTo(1.7, 6);
    expect(shadowLength(1.7, 0)).toBe(Infinity);
  });
});
