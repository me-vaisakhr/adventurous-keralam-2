import { describe, expect, it } from 'vitest';
import { BULLET_FOOTPRINT } from '../vehicle/specs/bullet.js';
import { footprintPlate, lyingFootprint } from './footprint.js';

describe('a footprint', () => {
  it('as a plate: a 4 × 2 m box has its area and a box’s yaw gyration', () => {
    const plate = footprintPlate({
      outline: [
        [-2, -1],
        [2, -1],
        [2, 1],
        [-2, 1],
      ],
    });
    expect(plate.area).toBeCloseTo(8, 9);
    expect(plate.gyration2).toBeCloseTo((16 + 4) / 12, 9);
  });

  it('down on its side, a two-wheeler is a low box reaching out that way as far as it stood tall', () => {
    const left = lyingFootprint(BULLET_FOOTPRINT, -1);
    const right = lyingFootprint(BULLET_FOOTPRINT, 1);
    const across = (side: typeof left) => side.outline.map(([, c]) => c);
    expect(Math.min(...across(left))).toBeCloseTo(
      -BULLET_FOOTPRINT.bands.roof,
      9,
    );
    expect(Math.max(...across(right))).toBeCloseTo(
      BULLET_FOOTPRINT.bands.roof,
      9,
    );
    expect(right.bands.roof).toBeLessThan(BULLET_FOOTPRINT.bands.roof);
    // The same one each time: its body in the contact world is made once.
    expect(lyingFootprint(BULLET_FOOTPRINT, 1)).toBe(right);
  });
});
