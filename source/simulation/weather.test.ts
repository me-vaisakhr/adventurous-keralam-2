import { describe, expect, it } from 'vitest';
import { MONTH_RAIN } from './seasons.js';
import {
  blendWeather,
  rainVisibility,
  seasonOf,
  WEATHER_KINDS,
  weatherAt,
  weatherFor,
} from './weather.js';

const MID = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];

describe('Kerala weather', () => {
  it('names the seasons by month', () => {
    expect(MID.map(seasonOf)).toEqual([
      'cool',
      'cool',
      'summer',
      'summer',
      'summer',
      'southwest',
      'southwest',
      'southwest',
      'southwest',
      'northeast',
      'northeast',
      'cool',
    ]);
  });

  it('picks the same weather for the same day and seed', () => {
    expect(weatherFor(200, 3)).toBe(weatherFor(200, 3));
  });

  it("rains on about the month's share of rainy days", () => {
    for (const month of [0, 6]) {
      const day = MID[month] ?? 1;
      let wet = 0;
      for (let seed = 0; seed < 2000; seed += 1)
        if (weatherFor(day, seed) === 'monsoon') wet += 1;
      const share = (MONTH_RAIN[month]?.days ?? 0) / 30.4;
      expect(wet / 2000).toBeCloseTo(share, 1);
    }
  });

  it('never picks mist in the south-west monsoon or rain in a dry kind', () => {
    for (let seed = 0; seed < 500; seed += 1)
      expect(weatherFor(196, seed)).not.toBe('mist');
    for (const kind of WEATHER_KINDS)
      if (kind !== 'monsoon') expect(weatherAt(kind, 105, 12).rain).toBe(0);
  });

  it('lays mist before dawn on a mist morning and lifts it by mid-morning', () => {
    const dawn = weatherAt('mist', 15, 5.5);
    const late = weatherAt('mist', 15, 10);
    expect(dawn.visibility).toBeLessThan(1000);
    expect(late.visibility).toBeGreaterThan(5000);
    // A breezy fair morning stays clear.
    expect(weatherAt('fair', 15, 5.5).visibility).toBeGreaterThan(5000);
  });

  it('keeps winter mist until about 9, gone by 10', () => {
    const at = (hour: number) => weatherAt('mist', 15, hour).visibility;
    expect(at(8)).toBeLessThan(1000);
    expect(at(8.9)).toBeLessThan(1000);
    expect(at(10)).toBeGreaterThan(5000);
    // Outside the cool months the sun lifts it as the mist model says.
    expect(weatherAt('mist', 300, 8.9).visibility).toBeGreaterThan(at(8.9));
    // A clear winter morning gets no mist from this.
    expect(weatherAt('fair', 15, 8).visibility).toBeGreaterThan(5000);
  });

  it('closes in under monsoon rain', () => {
    const rain = weatherAt('monsoon', 196, 14);
    expect(rain.rain).toBeGreaterThanOrEqual(8);
    expect(rain.cloud).toBe(1);
    expect(rain.visibility).toBeLessThan(5000);
    expect(rainVisibility(60)).toBeLessThan(rainVisibility(8));
    expect(rainVisibility(0)).toBe(Infinity);
  });

  it('blends between two weathers', () => {
    const a = weatherAt('clear', 105, 12);
    const b = weatherAt('overcast', 105, 12);
    expect(blendWeather(a, b, 0)).toEqual(a);
    expect(blendWeather(a, b, 1)).toEqual(b);
    const half = blendWeather(a, b, 0.5);
    expect(half.cloud).toBeCloseTo((a.cloud + b.cloud) / 2);
    expect(half.kind).toBe('overcast');
  });
});
