import { describe, expect, it } from 'vitest';
import { AUTHORED_WELLS } from './house-placement.js';
import { insectHabitat } from './insect-habitat.js';
import { overWater } from './water-bodies.js';
import { GREENERY, village, villageGroundHeightAt } from './village.js';

describe('insect habitat', () => {
  const { spots } = insectHabitat();

  it('never puts an insect over water', () => {
    expect(spots.length).toBeGreaterThan(0);
    for (const spot of spots) expect(overWater(spot)).toBe(false);
  });

  it('gives butterflies flowers and dragonflies perches', () => {
    expect(
      spots.filter((spot) => spot.kind === 'butterfly').length,
    ).toBeGreaterThan(50);
    expect(
      spots.filter((spot) => spot.kind === 'dragonfly').length,
    ).toBeGreaterThan(50);
  });

  it('keeps dragonfly perches by the water: banks, rice, bunds and wells', () => {
    const { canal } = village;
    const onCanalBank = spots.some(
      (spot) =>
        spot.kind === 'dragonfly' &&
        canal.area.minZ - spot.z > 0 &&
        canal.area.minZ - spot.z <= GREENERY.grass.bankReach,
    );
    expect(onCanalBank).toBe(true);
    for (const well of AUTHORED_WELLS)
      expect(
        spots.some(
          (spot) =>
            spot.kind === 'dragonfly' &&
            Math.hypot(spot.x - well.x, spot.z - well.z) < 1.2,
        ),
      ).toBe(true);
  });

  it('stands bank perches back from the water, over the bank', () => {
    const { canal } = village;
    for (const spot of spots) {
      if (spot.kind !== 'dragonfly') continue;
      const inCanalBand =
        spot.z > canal.area.minZ - 0.6 && spot.z < canal.area.maxZ + 0.6;
      const onBridge =
        spot.x >= village.bridge.deck.minX &&
        spot.x <= village.bridge.deck.maxX;
      if (!onBridge) expect(inCanalBand).toBe(false);
    }
  });

  it('stands every spot above the ground', () => {
    for (const spot of spots)
      expect(spot.y).toBeGreaterThan(villageGroundHeightAt(spot));
  });

  it('finds the spots near a place, of the kind asked for', () => {
    const well = AUTHORED_WELLS[0];
    if (!well) throw new Error('No authored well');
    const near = insectHabitat().near(well, 3, 'dragonfly');
    expect(near.length).toBeGreaterThan(0);
    for (const spot of near) {
      expect(spot.kind).toBe('dragonfly');
      expect(Math.hypot(spot.x - well.x, spot.z - well.z)).toBeLessThanOrEqual(
        3,
      );
    }
  });
});
