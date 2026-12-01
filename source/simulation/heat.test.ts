import { describe, expect, it } from 'vitest';
import {
  airTemperature,
  SURFACES,
  surfaceDay,
  surfaceTemperature,
  touchFeel,
} from './heat.js';

const APRIL = { day: 105, wind: 3, cloud: 0 };

describe('surface heat in the Kerala sun', () => {
  it('cycles the air from a cool dawn to a hot mid-afternoon', () => {
    expect(airTemperature(6, 105)).toBeLessThan(airTemperature(14.5, 105));
    expect(airTemperature(14.5, 105)).toBeGreaterThan(32);
    expect(airTemperature(14.5, 196) - airTemperature(6, 196)).toBeLessThan(
      airTemperature(14.5, 15) - airTemperature(6, 15),
    );
  });
  it('heats dark tar hottest and limewash least in the April noon sun', () => {
    const at = (name: keyof typeof SURFACES) =>
      surfaceTemperature(SURFACES[name], 13, APRIL);
    expect(at('tar')).toBeGreaterThan(55);
    expect(at('tar')).toBeGreaterThan(at('laterite'));
    expect(at('laterite')).toBeGreaterThan(at('grass'));
    expect(at('grass')).toBeGreaterThan(at('limewash'));
    expect(touchFeel(at('tar'))).toMatch(
      /burn a bare foot|too hot to stand on/,
    );
  });
  it('keeps shade much cooler than sun', () => {
    const sun = surfaceTemperature(SURFACES.tar, 13, APRIL);
    const shade = surfaceTemperature(SURFACES.tar, 13, {
      ...APRIL,
      shade: true,
    });
    expect(sun - shade).toBeGreaterThan(20);
  });
  it('holds a pond near steady while a thin tile swings widely', () => {
    const range = (day: number[]) => Math.max(...day) - Math.min(...day);
    expect(range(surfaceDay(SURFACES.water, APRIL))).toBeLessThan(3);
    expect(range(surfaceDay(SURFACES.tile, APRIL))).toBeGreaterThan(25);
  });
  it('peaks after noon and stays warm into the evening', () => {
    const day = surfaceDay(SURFACES.tar, APRIL);
    const peak = day.indexOf(Math.max(...day));
    expect(peak).toBeGreaterThanOrEqual(12);
    expect(peak).toBeLessThanOrEqual(15);
    expect(day[19] ?? 0).toBeGreaterThan(airTemperature(19, 105) - 2);
  });
  it('cools in wind, under cloud and when wet', () => {
    const base = surfaceTemperature(SURFACES.laterite, 13, APRIL);
    expect(
      surfaceTemperature(SURFACES.laterite, 13, { ...APRIL, wind: 10 }),
    ).toBeLessThan(base - 5);
    expect(
      surfaceTemperature(SURFACES.laterite, 13, { ...APRIL, cloud: 1 }),
    ).toBeLessThan(base - 15);
    expect(
      surfaceTemperature(SURFACES.laterite, 13, { ...APRIL, wet: 1 }),
    ).toBeLessThan(base - 8);
  });
  it('stays stable for a thin tile in a gale', () => {
    const day = surfaceDay(SURFACES.tile, { ...APRIL, wind: 30 });
    for (const value of day) {
      expect(Number.isFinite(value)).toBe(true);
      expect(value).toBeGreaterThan(15);
      expect(value).toBeLessThan(60);
    }
  });
});
