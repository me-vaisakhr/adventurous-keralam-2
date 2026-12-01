import { describe, expect, it } from 'vitest';
import { busShelter, BUS_SHELTER_SIZE } from './bus-shelter.js';
import { checkBuilding } from './checks.js';
import { layoutBuilding } from './layout.js';

const STOP = { id: 'kavala', malayalam: 'കവല', english: 'Kavala' };

describe('the bus shelter', () => {
  for (const style of ['concrete', 'village'] as const)
    it(`(${style}) lays out sound: no overlaps, leaks or seams, open to the road, a bench, the stop's board`, () => {
      const layout = layoutBuilding(busShelter(STOP, style));
      const report = checkBuilding(layout);
      expect(report).toMatchObject({ overlaps: [], leaks: [], seams: [] });
      expect(layout.rooms).toHaveLength(0);
      expect(layout.boxes.some((b) => b.name === 'beam-front0')).toBe(true);
      expect(
        layout.boxes.filter((b) => b.name.startsWith('corner-front0')),
      ).toHaveLength(2);
      expect(layout.seats.length).toBeGreaterThanOrEqual(4);
      expect(layout.config.sign?.malayalam).toBe('കവല');
      expect(layout.config.width).toBe(BUS_SHELTER_SIZE.width);
    });

  it('roofs the village one in tile and the concrete one with a slab', () => {
    expect(busShelter(STOP, 'village').roof.kind).toBe('tile-gable');
    expect(busShelter(STOP, 'concrete').roof.kind).toBe('terrace');
  });
});
