import { describe, expect, it } from 'vitest';
import { HOUSE_MIDDLE } from '../buildings/index.js';
import { vary } from './vary.js';

describe('vary', () => {
  it('gives a preset its own id and look, and leaves the preset alone', () => {
    const house = vary(HOUSE_MIDDLE, 'pd-house-1', {
      colour: 0xe0d0b0,
      age: 0.6,
      trim: 0x223344,
    });
    expect(house).toMatchObject({ id: 'pd-house-1', age: 0.6, trim: 0x223344 });
    expect(house.wall).toEqual({ ...HOUSE_MIDDLE.wall, colour: 0xe0d0b0 });
    expect(house.openings).toBe(HOUSE_MIDDLE.openings);
    expect(HOUSE_MIDDLE.id).toBe('house-middle');
  });

  it('keeps what is not given', () => {
    expect(vary(HOUSE_MIDDLE, 'h', {})).toEqual({ ...HOUSE_MIDDLE, id: 'h' });
  });
});
