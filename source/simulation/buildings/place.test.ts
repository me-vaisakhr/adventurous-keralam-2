import { describe, expect, it } from 'vitest';
import { layoutBuilding } from './layout.js';
import {
  placeBuilding,
  plotsOverlap,
  toBuilding,
  toVillage,
  turnDirection,
  type QuarterTurn,
} from './place.js';
import { CHAYAKADA, HOUSE_MIDDLE } from './presets.js';

describe('placing a kit building in the village', () => {
  const layout = layoutBuilding(HOUSE_MIDDLE);

  for (const turns of [0, 1, 2, 3] as QuarterTurn[])
    it(`turn ${turns}: village and building frames round-trip, solids stay the same size, the front turns with it`, () => {
      const p = { id: 'h', x: 10, z: -4, y: 0.5, turns, setback: 2 };
      const back = toBuilding(p, toVillage(p, { x: 1.25, z: -3.5 }));
      expect(back.x).toBeCloseTo(1.25, 9);
      expect(back.z).toBeCloseTo(-3.5, 9);
      const placed = placeBuilding(layout, p);
      layout.boxes.forEach((b, i) => {
        const w = placed.solids[i];
        if (!w) throw new Error('missing solid');
        const sizes = [w.maxX - w.minX, w.maxZ - w.minZ].sort();
        expect(sizes[0]).toBeCloseTo(
          Math.min(b.maxX - b.minX, b.maxZ - b.minZ),
          9,
        );
        expect(sizes[1]).toBeCloseTo(
          Math.max(b.maxX - b.minX, b.maxZ - b.minZ),
          9,
        );
        expect(w.minY).toBeCloseTo(b.minY + 0.5, 9);
      });
      // Front (+z in its own frame) faces east after a quarter turn (three.js: +z turns to +x).
      const front = turnDirection(p, { x: 0, z: 1 });
      const expected = [
        { x: 0, z: 1 },
        { x: 1, z: 0 },
        { x: 0, z: -1 },
        { x: -1, z: 0 },
      ][turns];
      expect(front.x).toBeCloseTo(expected?.x ?? 0, 9);
      expect(front.z).toBeCloseTo(expected?.z ?? 0, 9);
      // The plot holds every solid with the setback round it.
      for (const w of placed.solids) {
        expect(w.minX).toBeGreaterThanOrEqual(placed.plot.minX + 2 - 1e-9);
        expect(w.maxZ).toBeLessThanOrEqual(placed.plot.maxZ - 2 + 1e-9);
      }
    });

  it('tells plots that share ground from those that do not', () => {
    const a = placeBuilding(layout, {
      id: 'a',
      x: 0,
      z: 0,
      y: 0,
      turns: 0,
      setback: 1,
    });
    const near = placeBuilding(layoutBuilding(CHAYAKADA), {
      id: 'b',
      x: 8,
      z: 0,
      y: 0,
      turns: 1,
      setback: 1,
    });
    const far = placeBuilding(layoutBuilding(CHAYAKADA), {
      id: 'c',
      x: 30,
      z: 0,
      y: 0,
      turns: 1,
      setback: 1,
    });
    expect(plotsOverlap(a.plot, near.plot)).toBe(true);
    expect(plotsOverlap(a.plot, far.plot)).toBe(false);
  });
});
