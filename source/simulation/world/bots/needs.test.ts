import { describe, expect, it } from 'vitest';
import {
  NEEDS,
  chooseActivity,
  hourWeight,
  riseNeeds,
  type Needs,
} from './needs.js';

const calm: Needs = {
  tea: 0,
  shopping: 0,
  work: 0,
  company: 0,
  play: 0,
  rest: 0,
  worship: 0,
};
const spots = [
  { id: 'tea-1', kind: 'tea', free: 2, distance: 40 },
  { id: 'work-1', kind: 'work', free: 5, distance: 300 },
  { id: 'home-1', kind: 'home', free: 4, distance: 80 },
] as const;

describe('chooseActivity', () => {
  it('is the same for the same seed', () => {
    const a = chooseActivity({
      needs: { ...calm, tea: 0.8 },
      age: 'adult',
      hour: 8,
      spots,
      seed: 7,
    });
    const b = chooseActivity({
      needs: { ...calm, tea: 0.8 },
      age: 'adult',
      hour: 8,
      spots,
      seed: 7,
    });
    expect(a).toEqual(b);
    expect(a).toBeDefined();
  });

  it('goes home at night', () => {
    const picks = Array.from({ length: 50 }, (_, seed) =>
      chooseActivity({
        needs: { ...calm, tea: 0.5, work: 0.5 },
        age: 'adult',
        hour: 23,
        spots,
        seed,
      }),
    );
    expect(picks.filter((p) => p?.spot === 'home-1').length).toBeGreaterThan(
      40,
    );
  });

  it('skips a full spot for the next best', () => {
    const full = [{ ...spots[0], free: 0 }, spots[1], spots[2]];
    const pick = chooseActivity({
      needs: { ...calm, tea: 1 },
      age: 'adult',
      hour: 10,
      spots: full,
      seed: 1,
    });
    expect(pick).toBeDefined();
    expect(pick?.spot).not.toBe('tea-1');
  });

  it('sends children to school by day, never to work or toddy', () => {
    const kids = [
      { id: 'school-1', kind: 'school', free: 30, distance: 200 },
      { id: 'toddy-1', kind: 'toddy', free: 6, distance: 20 },
      ...spots,
    ] as const;
    const pick = chooseActivity({
      needs: calm,
      age: 'child',
      hour: 10,
      spots: kids,
      seed: 3,
    });
    expect(pick).toEqual({ spot: 'school-1', activity: 'school' });
    for (let seed = 0; seed < 50; seed++)
      for (const hour of [10, 18])
        expect(['work-1', 'toddy-1']).not.toContain(
          chooseActivity({
            needs: { ...calm, work: 1, tea: 1 },
            age: 'child',
            hour,
            spots: kids,
            seed,
          })?.spot,
        );
  });
});

describe('riseNeeds', () => {
  it('rises each need at its own rate and caps at 1', () => {
    const hour = riseNeeds(calm, 3600);
    for (const key of Object.keys(NEEDS) as (keyof Needs)[])
      expect(hour[key]).toBeCloseTo(NEEDS[key]);
    // The slowest need (worship, 0.03 an hour) is full after 34 game hours.
    const after = riseNeeds(calm, 3600 * 40);
    for (const key of Object.keys(NEEDS) as (keyof Needs)[])
      expect(after[key]).toBe(1);
  });
});

describe('hourWeight', () => {
  it('keeps play for children, in school hours only a break', () => {
    for (const hour of [7, 10, 17])
      expect(hourWeight('play', hour, 'adult')).toBe(0);
    expect(hourWeight('play', 17, 'child')).toBe(1);
    expect(hourWeight('play', 10, 'child')).toBeLessThan(0.2);
    expect(hourWeight('school', 10, 'child')).toBe(1);
  });
});
