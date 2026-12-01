import { describe, expect, it } from 'vitest';
import { MID_MONTH } from './sun.js';
import {
  fillMinutes,
  springFlow,
  springMuddy,
  springState,
} from './springs.js';

const month = (index: number) => MID_MONTH[index] ?? 1;

describe('springs', () => {
  it('runs fullest after the monsoon and weakest before it, weeks behind the rain', () => {
    const flows = Array.from({ length: 12 }, (_v, index) =>
      springFlow(month(index)),
    );
    const peak = flows.indexOf(Math.max(...flows));
    const low = flows.indexOf(Math.min(...flows));
    // The monsoon is wettest in July; the spring peaks in August.
    expect(peak).toBe(7);
    expect([1, 2, 3]).toContain(low);
    expect(Math.max(...flows)).toBeGreaterThan(Math.min(...flows) * 8);
  });
  it('fails by March in a drought year, but only seeps in a normal one', () => {
    expect(springState(springFlow(month(2), 'drought'))).toBe('dry');
    expect(springState(springFlow(month(2)))).not.toBe('dry');
    expect(springFlow(month(7), 'wet')).toBeGreaterThan(springFlow(month(7)));
  });
  it('fills a pot quickly in September and slowly in March', () => {
    expect(fillMinutes(springFlow(month(8)))).toBeLessThan(1);
    expect(fillMinutes(springFlow(month(2)))).toBeGreaterThan(5);
    expect(fillMinutes(0)).toBe(Infinity);
  });
  it('runs muddy in rain when open, but stays clear walled except in a downpour', () => {
    expect(springMuddy(10, false)).toBe(true);
    expect(springMuddy(10, true)).toBe(false);
    expect(springMuddy(50, true)).toBe(true);
  });
});
