import { describe, expect, it } from 'vitest';
import { basin } from '../fish/test-support.js';
import { bloomOpen, coverOf } from './day.js';
import { driftPlants } from './drift.js';
import { placePlants } from './place.js';
import type { WaterPlant } from './types.js';

const kinds = (plants: readonly WaterPlant[]) =>
  new Set(plants.map((p) => p.spec.kind));

describe('where water plants grow', () => {
  it('a pond gets lily, lotus and paayal; a canal hyacinth, lily and paayal; a stream and a well none', () => {
    expect(kinds(placePlants(basin('pond'), 1))).toEqual(
      new Set(['ambal', 'thamara', 'paayal']),
    );
    expect(kinds(placePlants(basin('canal'), 1))).toEqual(
      new Set(['ambal', 'kulavazha', 'paayal']),
    );
    expect(placePlants(basin('stream'), 1)).toEqual([]);
    expect(placePlants(basin('well'), 1)).toEqual([]);
  });

  it('roots every plant in water of its depth, gives rooted ones a stem to the bed and floaters none', () => {
    const water = basin('pond');
    for (const plant of placePlants(water, 3)) {
      const depth = water.depth(plant.x, plant.z);
      expect(depth).toBeGreaterThanOrEqual(plant.spec.depth[0]);
      expect(depth).toBeLessThanOrEqual(plant.spec.depth[1]);
      expect(plant.stem).toBe(plant.spec.drifts ? 0 : depth);
      if (plant.spec.kind === 'thamara')
        expect(plant.raised).toBeGreaterThan(0);
      else expect(plant.raised).toBe(0);
    }
  });

  it('gives the same plants for the same seed', () => {
    const a = placePlants(basin(), 9).map((p) => [p.id, p.x, p.z]);
    expect(placePlants(basin(), 9).map((p) => [p.id, p.x, p.z])).toEqual(a);
  });
});

describe('flowers by the hour', () => {
  const lily = (variant: 0 | 1) => {
    const plant = placePlants(basin('pond'), 1).find(
      (p) => p.spec.kind === 'ambal',
    );
    if (!plant) throw new Error('no lily');
    return { ...plant, variant };
  };
  const lotus = () => {
    const plant = placePlants(basin('pond'), 1).find(
      (p) => p.spec.kind === 'thamara',
    );
    if (!plant) throw new Error('no lotus');
    return plant;
  };

  it('the white lily is open at night and shut at noon; the purple one the other way round', () => {
    expect(bloomOpen(lily(0), 23)).toBe(1);
    expect(bloomOpen(lily(0), 3)).toBe(1);
    expect(bloomOpen(lily(0), 13)).toBe(0);
    expect(bloomOpen(lily(1), 12)).toBe(1);
    expect(bloomOpen(lily(1), 22)).toBe(0);
  });

  it('the lotus opens at dawn and shuts in the afternoon', () => {
    expect(bloomOpen(lotus(), 4)).toBe(0);
    expect(bloomOpen(lotus(), 9)).toBe(1);
    expect(bloomOpen(lotus(), 17)).toBe(0);
    expect(bloomOpen(lotus(), 5.5)).toBeGreaterThan(0);
    expect(bloomOpen(lotus(), 5.5)).toBeLessThan(1);
  });
});

describe('cover by the season', () => {
  const spec = (kind: string) => {
    const plant = [
      ...placePlants(basin('pond'), 1),
      ...placePlants(basin('canal'), 1),
    ].find((p) => p.spec.kind === kind);
    if (!plant) throw new Error(kind);
    return plant.spec;
  };
  // Day of the year: 15 April (hot, dry, pond low); 15 July (monsoon); 15 December.
  const april = 105;
  const july = 196;

  it('lotus thins in the dry season as the pond falls', () => {
    expect(coverOf(spec('thamara'), april)).toBeLessThan(
      coverOf(spec('thamara'), july),
    );
  });

  it('paayal thickens in warm still weather and is flushed out by the monsoon', () => {
    expect(coverOf(spec('paayal'), april)).toBeGreaterThan(
      coverOf(spec('paayal'), july),
    );
  });

  it('hyacinth spreads with the monsoon', () => {
    expect(coverOf(spec('kulavazha'), july)).toBeGreaterThan(
      coverOf(spec('kulavazha'), april),
    );
  });

  it('stays between 0 and 1 all year', () => {
    for (const kind of ['ambal', 'thamara', 'kulavazha', 'paayal'])
      for (let day = 1; day <= 365; day += 30) {
        const cover = coverOf(spec(kind), day);
        expect(cover).toBeGreaterThanOrEqual(0);
        expect(cover).toBeLessThanOrEqual(1);
      }
  });
});

describe('drifting', () => {
  it('hyacinth drifts downwind and piles at the bank, never out of the water; rooted lilies stay put', () => {
    const water = basin('canal');
    const plants = placePlants(water, 5);
    const lilies = plants
      .filter((p) => p.spec.kind === 'ambal')
      .map((p) => [p.x, p.z]);
    const drift = { wind: { x: 0.1, z: 0 }, flow: { x: 0, z: 0 } };
    for (let t = 0; t < 200; t += 0.5)
      driftPlants(plants, water, drift, [], 0.5);
    for (const p of plants)
      expect(water.depth(p.x, p.z)).toBeGreaterThanOrEqual(p.spec.depth[0]);
    const hyacinth = plants.filter((p) => p.spec.kind === 'kulavazha');
    expect(hyacinth.every((p) => p.x > 8.5)).toBe(true);
    expect(
      plants.filter((p) => p.spec.kind === 'ambal').map((p) => [p.x, p.z]),
    ).toEqual(lilies);
  });

  it('a wading person pushes floating plants out of the way', () => {
    const water = basin('canal');
    const plants = placePlants(water, 5).filter((p) => p.spec.drifts);
    const first = plants[0];
    if (!first) throw new Error('no floater');
    const pusher = { x: first.x, z: first.z, radius: 0.5 };
    driftPlants(
      plants,
      water,
      { wind: { x: 0, z: 0 }, flow: { x: 0, z: 0 } },
      [pusher],
      0.1,
    );
    for (const p of plants) {
      if (water.depth(p.x, p.z) < p.spec.depth[0]) continue;
      expect(Math.hypot(p.x - pusher.x, p.z - pusher.z)).toBeGreaterThanOrEqual(
        pusher.radius + p.size - 1e-9,
      );
    }
  });
});
