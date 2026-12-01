import { describe, expect, it } from 'vitest';
import {
  dewPoint,
  groundChill,
  hazeOf,
  humidityAt,
  mistAt,
  steamFog,
  visibility,
} from './mist.js';

const DECEMBER = {
  day: 349,
  dawnHumidity: 0.92,
  wind: 0.5,
  cloud: 0,
  lowAndWet: true,
};

describe('mist and fog', () => {
  it('finds the dew point: saturated air is at its dew point', () => {
    expect(dewPoint(25, 1)).toBeCloseTo(25, 6);
    expect(dewPoint(30, 0.5)).toBeGreaterThan(18);
    expect(dewPoint(30, 0.5)).toBeLessThan(19.5);
    expect(humidityAt(25, 25)).toBeCloseTo(1, 6);
  });
  it('sees about 200 m through thick fog and a kilometre through mist', () => {
    expect(visibility(0.1)).toBeGreaterThan(150);
    expect(visibility(0.1)).toBeLessThan(250);
    expect(visibility(0.02)).toBeGreaterThan(700);
    expect(hazeOf(visibility(0))).toBe('clear');
    expect(hazeOf(1500)).toBe('mist');
    expect(hazeOf(500)).toBe('fog');
    expect(hazeOf(100)).toBe('thick fog');
  });
  it('chills the ground air most on a clear still night, hardly in wind or under cloud', () => {
    const still = groundChill(5, DECEMBER);
    expect(still).toBeGreaterThan(3);
    expect(groundChill(5, { ...DECEMBER, wind: 4 })).toBe(0);
    expect(groundChill(5, { ...DECEMBER, cloud: 1 })).toBe(0);
    expect(groundChill(14, DECEMBER)).toBe(0);
  });
  it('lays fog in the paddy before a December dawn and burns it off by mid-morning', () => {
    const dawn = mistAt(6, DECEMBER);
    expect(dawn.lwc).toBeGreaterThan(0);
    expect(
      dawn.haze === 'fog' || dawn.haze === 'thick fog' || dawn.haze === 'mist',
    ).toBe(true);
    expect(dawn.dewOnGrass).toBe(true);
    expect(mistAt(10, DECEMBER).haze).toBe('clear');
    expect(mistAt(23, DECEMBER).lwc).toBeLessThan(dawn.lwc);
  });
  it('keeps a breezy or dry night clear', () => {
    expect(mistAt(6, { ...DECEMBER, wind: 5 }).haze).toBe('clear');
    expect(mistAt(6, { ...DECEMBER, dawnHumidity: 0.6 }).haze).toBe('clear');
  });
  it('steams a warm pond into cold humid air, not on a warm afternoon', () => {
    expect(steamFog(28, 20, 0.95)).toBeGreaterThan(0.5);
    expect(steamFog(30, 32, 0.6)).toBe(0);
  });
});
