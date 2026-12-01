// packages/simulation/src/bus/hailers.test.ts
import { describe, expect, it } from 'vitest';
import { scheduleHailers } from './hailers.js';

const stops = [
  { id: 'a', name: 'Kavala', at: 50 },
  { id: 'b', name: 'Palli', at: 150 },
  { id: 'c', name: 'Chantha', at: 250 },
];

describe('people turning up at the stops', () => {
  it('is the same for the same seed, and each goes to another stop', () => {
    const one = scheduleHailers(stops, 7, 600, true);
    expect(scheduleHailers(stops, 7, 600, true)).toEqual(one);
    expect(one.length).toBeGreaterThan(5);
    for (const h of one) {
      const from = stops.find((s) => Math.abs(s.at - h.at) < 6);
      expect(from).toBeDefined();
      expect(h.to).not.toBe(from?.id);
    }
  });

  it('has women and men, and turns up over the time asked', () => {
    const one = scheduleHailers(stops, 3, 600, true);
    expect(new Set(one.map((h) => h.sex)).size).toBe(2);
    expect(Math.max(...one.map((h) => h.time))).toBeLessThanOrEqual(600);
  });

  it('on an open road goes only to stops ahead; nobody waits at the last', () => {
    const one = scheduleHailers(stops, 7, 1200, false);
    expect(one.length).toBeGreaterThan(5);
    for (const h of one) {
      const from = stops.find((s) => Math.abs(s.at - h.at) < 6);
      const to = stops.find((s) => s.id === h.to);
      expect(from?.id).not.toBe('c');
      expect((to?.at ?? 0) > (from?.at ?? Infinity)).toBe(true);
    }
  });

  it('stands within 2 m of the sign, so two at a stop share a doorway’s reach', () => {
    for (const loop of [true, false])
      for (const h of scheduleHailers(stops, 11, 1200, loop))
        expect(
          Math.min(...stops.map((s) => Math.abs(s.at - h.at))),
        ).toBeLessThanOrEqual(2);
  });

  it('brings no loads unless asked', () => {
    expect(scheduleHailers(stops, 7, 3600, true).some((h) => 'load' in h)).toBe(
      false,
    );
  });

  it('on a market day: the same people, about one in four with a load, the same for the same seed', () => {
    const plain = scheduleHailers(stops, 7, 36000, true);
    const market = scheduleHailers(stops, 7, 36000, true, { kind: 'market' });
    expect(scheduleHailers(stops, 7, 36000, true, { kind: 'market' })).toEqual(
      market,
    );
    expect(
      market.map((h) => ({
        id: h.id,
        sex: h.sex,
        at: h.at,
        to: h.to,
        time: h.time,
      })),
    ).toEqual(
      plain.map((h) => ({
        id: h.id,
        sex: h.sex,
        at: h.at,
        to: h.to,
        time: h.time,
      })),
    );
    const share = market.filter((h) => h.load).length / market.length;
    expect(market.length).toBeGreaterThan(500);
    expect(share).toBeGreaterThan(0.15);
    expect(share).toBeLessThan(0.35);
  });

  it('a chosen load: the first to turn up at the chosen stop brings it, nobody else one', () => {
    const due = scheduleHailers(stops, 7, 3600, true, {
      kind: 'custom',
      stop: 'b',
      load: 'rice',
    });
    const loaded = due.filter((h) => h.load);
    expect(loaded).toHaveLength(1);
    expect(loaded[0]?.load).toBe('rice');
    const atB = due.filter((h) => Math.abs(h.at - 150) <= 2);
    expect(loaded[0]).toBe(atB[0]);
  });
});
