import { describe, expect, it } from 'vitest';
import { weatherAt } from '../../weather.js';
import { lampsWanted } from './lights.js';

const CLEAR = { rain: 0, visibility: 20000 };

describe('lamps by the hour and the weather', () => {
  it('are on from dusk (about 18:15) to dawn (about 06:15) and off by day', () => {
    expect(lampsWanted(6, CLEAR)).toBe(true);
    expect(lampsWanted(6.5, CLEAR)).toBe(false);
    expect(lampsWanted(12, CLEAR)).toBe(false);
    expect(lampsWanted(18, CLEAR)).toBe(false);
    expect(lampsWanted(18.5, CLEAR)).toBe(true);
    expect(lampsWanted(23, CLEAR)).toBe(true);
    // Round the clock: 30 is 06:00 the next day.
    expect(lampsWanted(30, CLEAR)).toBe(true);
    expect(lampsWanted(12)).toBe(false);
  });

  it('are on by day in heavy rain or fog, not in a light shower or haze', () => {
    expect(lampsWanted(12, { rain: 10, visibility: 1500 })).toBe(true);
    expect(lampsWanted(12, { rain: 2, visibility: 6000 })).toBe(false);
    expect(lampsWanted(12, { rain: 0, visibility: 300 })).toBe(true);
    expect(lampsWanted(12, { rain: 0, visibility: 4000 })).toBe(false);
  });

  it('follow the season weather: a monsoon noon lit, a fair noon dark, a December mist dawn lit past 06:15', () => {
    expect(lampsWanted(12, weatherAt('monsoon', 196, 12))).toBe(true);
    expect(lampsWanted(12, weatherAt('fair', 105, 12))).toBe(false);
    const mist = weatherAt('mist', 15, 6.5);
    expect(mist.visibility).toBeLessThan(1000);
    expect(lampsWanted(6.5, mist)).toBe(true);
  });
});
