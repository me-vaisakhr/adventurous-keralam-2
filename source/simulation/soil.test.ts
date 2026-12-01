import { describe, expect, it } from 'vitest';
import {
  dustiness,
  DRY_SOIL,
  evaporationRate,
  footprintDepth,
  gripOf,
  groundState,
  rainRate,
  rutDepth,
  SOILS,
  stepGround,
  wetness,
  type GroundWater,
  type Soil,
} from './soil.js';

const rainFor = (
  soil: Soil,
  mmPerHour: number,
  hours: number,
  from = DRY_SOIL,
) => stepGround(from, soil, mmPerHour, 0, hours);
const dryFor = (ground: GroundWater, soil: Soil, rate: number, hours: number) =>
  stepGround(ground, soil, 0, rate, hours);

describe('village soil and water', () => {
  it('maps the stage’s rain control from a drizzle to a downpour', () => {
    expect(rainRate(0)).toBe(0);
    expect(rainRate(0.13)).toBeCloseTo(1, 0);
    expect(rainRate(1)).toBe(60);
  });
  it('lets a laterite road drink a shower, puddling only in a downpour', () => {
    const shower = rainFor(SOILS.laterite, 10, 1);
    expect(shower.ponded).toBeLessThan(1);
    expect(groundState(shower, SOILS.laterite)).toMatch(/damp|wet/);
    const downpour = rainFor(SOILS.laterite, 60, 1);
    expect(groundState(downpour, SOILS.laterite)).toBe('puddled');
    expect(dustiness(downpour, SOILS.laterite)).toBe(0);
  });
  it('turns paddy clay to slippery mud that takes deep footprints', () => {
    const soaked = rainFor(SOILS.clay, 15, 3);
    expect(['mud', 'puddled']).toContain(groundState(soaked, SOILS.clay));
    expect(gripOf(soaked, SOILS.clay)).toBeLessThan(0.3);
    expect(footprintDepth(soaked, SOILS.clay)).toBeGreaterThan(40);
    expect(gripOf(DRY_SOIL, SOILS.clay)).toBeGreaterThan(0.7);
  });
  it('drains coastal sand at once: no puddles, and wet sand is firmer', () => {
    const soaked = rainFor(SOILS.sand, 60, 1);
    expect(soaked.ponded).toBe(0);
    expect(gripOf(soaked, SOILS.sand)).toBeGreaterThanOrEqual(
      gripOf(DRY_SOIL, SOILS.sand),
    );
    expect(footprintDepth(soaked, SOILS.sand)).toBeLessThan(
      footprintDepth(DRY_SOIL, SOILS.sand),
    );
  });
  it('dries a wet laterite road back to dust in a day or two of sun and wind', () => {
    const noon = evaporationRate(1000, 4, 32);
    expect(noon).toBeGreaterThan(0.4);
    expect(noon).toBeLessThan(1.5);
    expect(evaporationRate(0, 1, 25)).toBeLessThan(0.15);
    let ground = rainFor(SOILS.laterite, 30, 1);
    expect(dustiness(ground, SOILS.laterite)).toBe(0);
    // Two days: twelve sunny hours at an average 0.5 mm/h and twelve nights at 0.05.
    for (let day = 0; day < 2; day += 1) {
      ground = dryFor(ground, SOILS.laterite, 0.5, 12);
      ground = dryFor(ground, SOILS.laterite, 0.05, 12);
    }
    expect(groundState(ground, SOILS.laterite)).toMatch(/dusty|dry/);
  });
  it('ruts deeper under a wheel than a foot', () => {
    const wet = rainFor(SOILS.loam, 15, 2);
    expect(rutDepth(wet, SOILS.loam, 200)).toBeGreaterThan(
      2 * footprintDepth(wet, SOILS.loam),
    );
  });
  it('keeps water in range for any step', () => {
    const ground = stepGround(DRY_SOIL, SOILS.clay, 60, 0, 48);
    expect(wetness(ground, SOILS.clay)).toBeLessThanOrEqual(1);
    expect(ground.ponded).toBeGreaterThan(0);
    expect(stepGround(ground, SOILS.clay, 0, 1, 0)).toEqual(ground);
  });
});
