import { expect, it } from 'vitest';
import { COCONUT, fallFrom, PLANTAIN, snapsPlantain } from './plants.js';

it('drops a ripe coconut from a tall palm in about 1.6 s at about 15 m/s', () => {
  const fall = fallFrom(12, COCONUT.nutMassKg);
  expect(fall.seconds).toBeCloseTo(1.56, 2);
  expect(fall.impactSpeed).toBeCloseTo(15.3, 1);
  // About 180 J: enough to hurt badly, which is why people avoid standing under palms.
  expect(fall.impactEnergy).toBeGreaterThan(170);
  expect(fall.impactEnergy).toBeLessThan(185);
});

it('lands a frond hard but a dry plantain leaf barely at all', () => {
  expect(fallFrom(12, COCONUT.dryFrondMassKg).impactEnergy).toBeGreaterThan(
    400,
  );
  expect(fallFrom(3, PLANTAIN.dryLeafMassKg).impactEnergy).toBeLessThan(10);
});

it('snaps a plantain stem under a car or a bus, not under a kick', () => {
  expect(snapsPlantain(1200, 10)).toBe(true); // a car at 36 km/h
  expect(snapsPlantain(8000, 2)).toBe(true); // a bus nudging it
  expect(snapsPlantain(5, 8)).toBe(false); // a hard kick
});

it('refuses impossible falls', () => {
  expect(() => fallFrom(-1, 1)).toThrow();
  expect(() => fallFrom(5, 0)).toThrow();
});
