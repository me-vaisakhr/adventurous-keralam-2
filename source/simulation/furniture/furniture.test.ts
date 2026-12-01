import { describe, expect, it } from 'vitest';
import {
  FURNITURE,
  FURNITURE_KINDS,
  makeFurniture,
  type FurnitureOptions,
  type FurniturePart,
} from './index.js';

const overlap = (a: FurniturePart, b: FurniturePart) =>
  Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0) > 0.001 &&
  Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0) > 0.001 &&
  Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.001;

/** Every setting a piece takes, on and off. */
function variants(kind: (typeof FURNITURE_KINDS)[number]): FurnitureOptions[] {
  const takes = FURNITURE[kind].takes;
  const out: FurnitureOptions[] = [{}];
  if (takes.includes('length')) out.push({ length: 0.8 }, { length: 3 });
  if (takes.includes('back'))
    out.push({ back: true }, { back: true, length: 1.2 });
  if (takes.includes('arms')) out.push({ arms: true });
  return out;
}

describe('shared furniture', () => {
  for (const kind of FURNITURE_KINDS)
    for (const options of variants(kind))
      it(`${kind} ${JSON.stringify(options)}: parts only touch, stay in its footprint, stand on the floor`, () => {
        const piece = makeFurniture(kind, options);
        for (let i = 0; i < piece.parts.length; i++)
          for (let j = i + 1; j < piece.parts.length; j++) {
            const a = piece.parts[i];
            const b = piece.parts[j];
            if (a && b)
              expect(overlap(a, b), `${a.name} × ${b.name}`).toBe(false);
          }
        const h = piece.length / 2;
        const outdoors = kind === 'flagpole';
        for (const p of piece.parts) {
          expect(p.u0).toBeGreaterThanOrEqual((outdoors ? -0.3 : -h) - 1e-9);
          expect(p.u1).toBeLessThanOrEqual((outdoors ? 0.3 : h) + 1e-9);
          expect(p.v0).toBeGreaterThanOrEqual(-1e-9);
          expect(p.v1).toBeLessThanOrEqual(piece.depth + 1e-9);
        }
        // Something reaches the floor, unless it hangs from the ceiling or the wall.
        if (!piece.mounted && piece.hangs === undefined && piece.parts.length)
          expect(Math.min(...piece.parts.map((p) => p.y0))).toBe(0);
        // Seats are on a part's top.
        for (const seat of piece.seats)
          expect(
            piece.parts.some((p) => Math.abs(p.y1 - seat.height) < 1e-9),
          ).toBe(true);
      });

  it('seats a bench by the 55 cm, its backrest narrowing the seat', () => {
    expect(makeFurniture('bench', { length: 1.8 }).seats).toHaveLength(3);
    const backed = makeFurniture('bench', { length: 1.8, back: true });
    expect(backed.height).toBeCloseTo(0.85, 6);
    expect(backed.seats[0]?.depth).toBeCloseTo(0.32, 6);
  });

  it('gives a chair a seat at 45 cm and arms at 68 cm when asked', () => {
    const chair = makeFurniture('chair', { arms: true });
    expect(chair.seats[0]?.height).toBeCloseTo(0.45, 6);
    expect(
      Math.max(
        ...chair.parts.filter((p) => p.name.startsWith('arm')).map((p) => p.y1),
      ),
    ).toBeCloseTo(0.68, 6);
  });

  it('ignores a setting a piece does not take', () =>
    expect(makeFurniture('chair', { length: 3 }).length).toBeCloseTo(0.45, 6));
});
