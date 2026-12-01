// packages/simulation/src/bus/fares.test.ts
import { describe, expect, it } from 'vitest';
import { COINS, coinsFor, fareFor, settle } from './fares.js';

describe('fares', () => {
  it('charges 50 paise for one stage and 25 for each after, round the loop', () => {
    expect(fareFor(4, 0, 1)).toBe(50);
    expect(fareFor(4, 0, 3)).toBe(100);
    expect(fareFor(4, 3, 1)).toBe(75);
  });

  it('gives change and keeps the money: paid = fare + change', () => {
    const s = settle(75, 200);
    expect(s).toEqual({ kind: 'paid', fare: 75, given: 200, change: 125 });
    expect(settle(75, 50)).toEqual({
      kind: 'short',
      fare: 75,
      given: 50,
      short: 25,
    });
  });

  it('makes change in the coins of the day, largest first', () => {
    expect(coinsFor(125)).toEqual([100, 25]);
    expect(coinsFor(85)).toEqual([50, 25, 10]);
    expect(coinsFor(0)).toEqual([]);
    for (let p = 0; p <= 500; p += 5)
      expect(coinsFor(p).reduce((a, c) => a + c, 0)).toBe(p);
    for (const c of coinsFor(495)) expect(COINS).toContain(c);
  });

  it('refuses money that is not a whole multiple of 5 paise', () => {
    for (const given of [Number.NaN, 7, Infinity])
      expect(settle(75, given).kind).toBe('invalid');
  });

  it('will not make change of what is not a whole multiple of 5 paise', () => {
    for (const paise of [Number.NaN, 7, Infinity])
      expect(() => coinsFor(paise)).toThrow();
  });
});
