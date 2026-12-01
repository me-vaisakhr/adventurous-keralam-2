import { describe, expect, it } from 'vitest';
import { buildCellIndex, near } from './index-grid.js';

describe('the cell index', () => {
  const boxes = [
    { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
    { minX: 200, maxX: 210, minZ: 200, maxZ: 210 },
    { minX: -70, maxX: 70, minZ: -5, maxZ: 5 },
  ];
  const index = buildCellIndex(boxes, 64);

  it('lists only the boxes whose cells a point is in', () => {
    expect([...near(index, 5, 5)].sort()).toEqual([0, 2]);
    expect([...near(index, 205, 205)]).toEqual([1]);
    expect([...near(index, 500, 500)]).toEqual([]);
  });

  it('lists a long box in every cell it crosses', () => {
    expect(near(index, -60, 0)).toContain(2);
    expect(near(index, 60, 0)).toContain(2);
  });
});
