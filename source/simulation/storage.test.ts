import { describe, expect, it } from 'vitest';
import { CHETAK } from './scooter.js';
import {
  fitsIn,
  putIn,
  spaceLeft,
  storeMass,
  takeOut,
  type Store,
} from './storage.js';

const glovebox: Store = { inside: CHETAK.glovebox, things: [] };

describe('a glovebox', () => {
  it('keeps what fits through and lies inside, turned to fit', () => {
    expect(fitsIn(CHETAK.glovebox, [0.17, 0.045, 0.045])).toBe(true);
    // A tiffin carrier is far too deep for the Chetak's glovebox.
    expect(putIn(glovebox, 'tiffin')).toMatchObject({
      kept: false,
      why: 'too-big',
    });
    const one = putIn(glovebox, 'papers');
    expect(one.kept).toBe(true);
    expect(one.store.things).toEqual(['papers']);
  });

  it('fills up: past its room a thing is refused; taken out, there is room again', () => {
    let store = glovebox;
    const refused: string[] = [];
    for (const id of [
      'tool-roll',
      'torch',
      'oil-bottle',
      'tool-roll',
      'tool-roll',
      'tool-roll',
      'tool-roll',
      'tool-roll',
    ] as const) {
      const tried = putIn(store, id);
      if (tried.kept) store = tried.store;
      else refused.push(tried.why ?? '');
    }
    expect(refused).toContain('full');
    expect(spaceLeft(store)).toBeGreaterThanOrEqual(0);
    expect(storeMass(store)).toBeGreaterThan(1.5);
    const emptier = takeOut(store, 'oil-bottle');
    expect(emptier.things.length).toBe(store.things.length - 1);
    expect(putIn(emptier, 'spare-plug').kept).toBe(true);
    expect(takeOut(emptier, 'tiffin')).toBe(emptier);
  });
});
