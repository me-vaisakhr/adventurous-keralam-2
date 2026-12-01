import { describe, expect, it } from 'vitest';
import {
  breakChance,
  coolTea,
  frothAfter,
  pullTea,
  TEA,
  teaFeel,
} from './tea.js';

describe('a glass of chaya', () => {
  it('cools toward the air, faster in a breeze and with less left', () => {
    const still = coolTea(80, 300, 30, 0);
    expect(still).toBeLessThan(80);
    expect(still).toBeGreaterThan(30);
    expect(coolTea(80, 300, 30, 4)).toBeLessThan(still);
    expect(coolTea(80, 300, 30, 0, 40)).toBeLessThan(still);
    expect(coolTea(80, 1e6, 30, 0)).toBeCloseTo(30);
    expect(coolTea(80, 0, 30, 0)).toBe(80);
  });

  it('cools and froths with each pull, more from higher', () => {
    const low = pullTea(TEA.boiled, 0, 0.2, 30);
    const high = pullTea(TEA.boiled, 0, 0.8, 30);
    expect(high.celsius).toBeLessThan(low.celsius);
    expect(high.froth).toBeGreaterThan(low.froth);
    // Three good pulls bring boiling tea down to drinking heat.
    let tea: { celsius: number; froth: number } = {
      celsius: TEA.boiled,
      froth: 0,
    };
    for (let pull = 0; pull < 3; pull += 1)
      tea = pullTea(tea.celsius, tea.froth, 0.6, 30);
    expect(tea.celsius).toBeLessThan(TEA.drinkable + 5);
    expect(frothAfter(tea.froth, 120)).toBeLessThan(tea.froth);
  });

  it('is held by the rim while hot', () => {
    expect(teaFeel(80).hold).toContain('rim');
    expect(teaFeel(55).hold).toContain('round');
    expect(teaFeel(35).drink).toContain('lukewarm');
  });

  it('breaks dropped on stone, seldom on grass', () => {
    // Off a counter (0.9 m).
    expect(breakChance(0.9, 'stone')).toBe(1);
    expect(breakChance(0.9, 'grass')).toBe(0);
    expect(breakChance(0.05, 'stone')).toBe(0);
    expect(breakChance(0.9, 'laterite-road')).toBeGreaterThan(
      breakChance(0.9, 'mud'),
    );
  });
});
