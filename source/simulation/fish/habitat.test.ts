import { describe, expect, it } from 'vitest';
import { lives, stockWater } from './habitat.js';
import { KARIMEEN, VARAL } from './species.js';
import { basin } from './test-support.js';

describe('who lives in which water', () => {
  it('stocks a pond with all four fish, each inside the water deep enough for it', () => {
    const water = basin('pond');
    const groups = stockWater(water, 0, 7);
    expect(new Set(groups.map((g) => g.spec.kind))).toEqual(
      new Set(['karimeen', 'paral', 'varal', 'tilapia']),
    );
    for (const g of groups) {
      expect(water.depth(g.x, g.z)).toBeGreaterThanOrEqual(g.spec.minDepth);
      expect(g.y).toBeLessThan(water.surface);
      expect(g.y).toBeGreaterThan(water.surface - water.depth(g.x, g.z));
      expect(g.count).toBeGreaterThanOrEqual(g.spec.members[0]);
      expect(g.count).toBeLessThanOrEqual(g.spec.members[1]);
    }
  });

  it('puts only paral in a stream and nothing in a well', () => {
    expect(
      new Set(stockWater(basin('stream'), 0, 1).map((g) => g.spec.kind)),
    ).toEqual(new Set(['paral']));
    expect(stockWater(basin('well'), 0, 1)).toEqual([]);
  });

  it('holds only paral in water shallower than 10 cm', () => {
    const kinds = new Set(
      stockWater(basin('pond', 0.08), 0, 3).map((g) => g.spec.kind),
    );
    expect(kinds).toEqual(new Set(['paral']));
  });

  it('brings varal into the paddy only in the monsoon months', () => {
    expect(lives(VARAL, 'paddy', 6)).toBe(true);
    expect(lives(VARAL, 'paddy', 1)).toBe(false);
    expect(lives(VARAL, 'pond', 1)).toBe(true);
    expect(lives(KARIMEEN, 'paddy', 6)).toBe(false);
  });

  it('gives the same fish for the same seed', () => {
    const a = stockWater(basin(), 0, 42).map((g) => [g.id, g.x, g.z, g.count]);
    const b = stockWater(basin(), 0, 42).map((g) => [g.id, g.x, g.z, g.count]);
    expect(a).toEqual(b);
  });
});
