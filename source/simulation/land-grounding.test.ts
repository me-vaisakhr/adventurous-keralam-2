import { describe, expect, it } from 'vitest';
import { AUTHORED_WELLS, HOUSE_PLACEMENTS } from './house-placement.js';
import { HOUSE_SEATS } from './house-fixtures.js';
import { insectHabitat } from './insect-habitat.js';
import { bottleSpots } from './insect-jar.js';
import { landHeightAt } from './land.js';
import { groundHeightAt } from './movement.js';
import { village, villageGroundHeightAt } from './village.js';

describe('everything stands on the land', () => {
  it('raises each authored house floor with its compound', () => {
    for (const placement of HOUSE_PLACEMENTS)
      expect(villageGroundHeightAt(placement)).toBeCloseTo(
        landHeightAt(placement) + placement.floor,
        6,
      );
  });

  it('stands a person on open ground at the land', () => {
    const spot = { x: -45, z: -20 };
    expect(groundHeightAt(spot)).toBeCloseTo(landHeightAt(spot), 6);
  });

  it('keeps the paddy floor 0.45 m under its bund top', () => {
    const field = village.paddy.fields[0];
    if (!field) throw new Error('No paddy');
    const bay = { x: field.minX + 2, z: field.minZ + 2 };
    expect(villageGroundHeightAt(bay)).toBeCloseTo(
      landHeightAt(bay) - village.paddy.depth,
      6,
    );
  });

  it('puts every insect and bottle spot above its own ground', () => {
    for (const spot of insectHabitat().spots)
      expect(spot.y).toBeGreaterThan(villageGroundHeightAt(spot) - 1e-6);
    const { fixed, wayside } = bottleSpots();
    for (const spot of [...fixed, ...wayside])
      expect(spot.y).toBeGreaterThanOrEqual(landHeightAt(spot) - 1e-6);
  });

  it('lifts each well coping perch with its compound', () => {
    for (const well of AUTHORED_WELLS) {
      const perches = insectHabitat()
        .near(well, 1.2, 'dragonfly')
        .filter((spot) => Math.hypot(spot.x - well.x, spot.z - well.z) < 1.1);
      expect(perches.length).toBeGreaterThan(0);
      for (const perch of perches)
        expect(perch.y).toBeGreaterThan(landHeightAt(well));
    }
  });

  it('seats each house seat and aalthara place on its own land', () => {
    for (const seat of HOUSE_SEATS)
      expect(seat.floor).toBeGreaterThanOrEqual(landHeightAt(seat) - 1e-6);
  });
});
