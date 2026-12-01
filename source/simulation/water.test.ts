import { describe, expect, it } from 'vitest';
import {
  BUCKET,
  BUCKET_STANDS,
  carryEffort,
  carrySpeedFactor,
  waterAfter,
  waterSpotAt,
  WELL_SPOTS,
} from './water.js';
import { HOUSE_PLACEMENTS } from './house-placement.js';
import { isStandingSpot } from './movement.js';
import { villagePlanting } from './village.js';
import { kadavuFlights } from './water-bodies.js';

const none = new Set<string>();

describe('water', () => {
  it('keeps a bucket by every house and a rope and washing stone at every well', () => {
    expect(BUCKET_STANDS.map((stand) => stand.house).sort()).toEqual(
      HOUSE_PLACEMENTS.map((placement) => placement.id).sort(),
    );
    expect(WELL_SPOTS).toHaveLength(HOUSE_PLACEMENTS.length);
    // Someone standing back from the rim reaches the rope.
    for (const well of WELL_SPOTS) {
      const out = {
        x: well.centre.x + (well.draw.x - well.centre.x) * 1.5,
        z: well.centre.z + (well.draw.z - well.centre.z) * 1.5,
      };
      expect(isStandingSpot(out), 'beside the rope').toBe(true);
      // The drawer stands right at the rope, on the bucket's side.
      expect(isStandingSpot(well.draw), 'at the rope').toBe(true);
      expect(waterSpotAt(out, { litres: 0 }, none)?.kind).toBe('draw');
    }
  });

  it('takes a bucket, fills it at the well, washes, waters and bathes', () => {
    const stand = BUCKET_STANDS[0];
    const well = WELL_SPOTS[0];
    if (!stand || !well)
      throw new Error('The village needs a bucket and a well');
    const beside = { x: stand.x + 0.4, z: stand.z };
    expect(waterSpotAt(beside, undefined, none)?.kind).toBe('take');
    // With the bucket in hand the stand is empty: it can be set down again.
    expect(waterSpotAt(beside, { litres: 0 }, new Set([stand.id]))?.kind).toBe(
      'put',
    );
    expect(waterSpotAt(well.draw, { litres: 0 }, none)?.kind).toBe('draw');
    expect(waterAfter('draw', 0)).toBe(BUCKET.capacityLitres);
    expect(
      waterSpotAt(well.draw, { litres: BUCKET.capacityLitres }, none)?.kind,
    ).toBe('bathe');
    expect(waterSpotAt(well.wash, { litres: 10 }, none)?.kind).toBe('wash');
    expect(waterAfter('wash', 10)).toBe(6);
    expect(waterAfter('bathe', 10)).toBe(0);
    // Too little water to wash with; nothing to do at the stone.
    expect(waterSpotAt(well.wash, { litres: 1 }, none)).toBeUndefined();
    const plantain = villagePlanting.plantains[0];
    if (plantain)
      expect(
        waterSpotAt({ x: plantain.x + 0.6, z: plantain.z }, { litres: 6 }, none)
          ?.kind,
      ).toBe('plant');
  });

  it('weighs on the carrier: a full bucket slows and strains more than an empty one', () => {
    expect(carrySpeedFactor(undefined)).toBe(1);
    expect(carrySpeedFactor(0)).toBeGreaterThan(carrySpeedFactor(10));
    expect(carrySpeedFactor(10)).toBeGreaterThan(0.6);
    expect(carryEffort(10)).toBeGreaterThan(carryEffort(2));
    expect(carryEffort(10)).toBeLessThanOrEqual(1);
  });
});

describe('at a kadavu', () => {
  const [flight] = kadavuFlights();
  if (!flight) throw new Error('No kadavu');
  const bottom = flight.bottom;

  it('offers a wash empty-handed or carrying, at its bottom step', () => {
    expect(waterSpotAt(bottom, undefined, none)?.kind).toBe('rinse');
    expect(
      waterSpotAt(bottom, { litres: BUCKET.capacityLitres }, none)?.kind,
    ).toBe('rinse');
  });

  it('fills a bucket that is not full', () => {
    expect(waterSpotAt(bottom, { litres: 2 }, none)?.kind).toBe('dip');
    expect(waterAfter('dip', 2)).toBe(BUCKET.capacityLitres);
    expect(waterAfter('rinse', 6)).toBe(6);
  });

  it('offers nothing up at its top, away from the water', () => {
    expect(waterSpotAt(flight.top, undefined, none)).toBeUndefined();
  });
});
