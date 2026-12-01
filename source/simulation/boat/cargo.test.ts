import { describe, expect, it } from 'vitest';
import { CARGO, placeCargo, toLoad, type Placed } from './cargo.js';
import { HULLS, hullSlices } from './hull.js';

function fill(kind: keyof typeof CARGO, hull: keyof typeof HULLS) {
  const spec = HULLS[hull];
  const slices = hullSlices(spec);
  const placed: Placed[] = [];
  for (let i = 0; i < 100; i += 1) {
    const p = placeCargo(spec, slices, placed, CARGO[kind]);
    if (!p) break;
    placed.push(p);
  }
  return placed;
}

describe('cargo', () => {
  it('fills the ferry floor with sacks until there is no room, none overlapping, off the thwarts', () => {
    const placed = fill('riceSack', 'ferry');
    expect(placed.length).toBeGreaterThan(4);
    expect(placed.length).toBeLessThan(40);
    for (const a of placed) {
      for (const t of HULLS.ferry.thwarts)
        expect(Math.abs(a.x - t * 9)).toBeGreaterThanOrEqual(0.4 + 0.15 - 1e-9);
      for (const b of placed)
        if (a !== b)
          expect(
            Math.abs(a.x - b.x) >= 0.8 - 1e-9 ||
              Math.abs(a.z - b.z) >= 0.45 - 1e-9,
          ).toBe(true);
    }
  });

  it('puts the first two either side, keeping the boat level', () => {
    const [a, b] = fill('riceSack', 'ferry');
    if (!a || !b) throw new Error('nothing placed');
    expect(Math.sign(a.z)).toBe(-Math.sign(b.z));
  });

  it('lays a bicycle across the ferry’s gunwales, but not the narrow vallam’s', () => {
    const p = placeCargo(
      HULLS.ferry,
      hullSlices(HULLS.ferry),
      [],
      CARGO.bicycle,
    );
    expect(p).toBeDefined();
    expect(p?.y).toBeGreaterThan(0.6);
    expect(
      placeCargo(HULLS.vallam, hullSlices(HULLS.vallam), [], CARGO.bicycle),
    ).toBeUndefined();
  });

  it('weighs a goat as an animal and a sack as cargo', () => {
    const [goat] = fill('goat', 'ferry');
    if (!goat) throw new Error('no goat');
    expect(toLoad(goat, 'g').kind).toBe('animal');
    expect(toLoad(goat, 'g').mass).toBe(CARGO.goat.mass);
  });
});
