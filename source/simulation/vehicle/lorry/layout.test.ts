import { describe, expect, it } from 'vitest';
import {
  LORRY_1210SE,
  LORRY_CRASH_PARTS,
  LORRY_DECK_INSIDE,
  LORRY_FOOTPRINT,
  ratedPayload,
} from '../specs/lorry-1210se.js';
import { deckPieces } from './loads.js';

/**
 * The bonneted layout of the user's photos (art/records/m11-lorry.md "The front look"): the engine under a bonnet
 * ahead of the cab, the cab behind the front axle, the deck behind the cab. Lengths from the wheelbase's middle.
 */
const FRONT_AXLE = LORRY_1210SE.wheelbase / 2;
const REAR_AXLE = -FRONT_AXLE;
const NOSE = LORRY_1210SE.deck.rear + LORRY_1210SE.length;
const part = (id: string) => {
  const found = LORRY_CRASH_PARTS.find((p) => p.id === id);
  if (!found) throw new Error(`no crash part ${id}`);
  return found;
};

describe('the bonneted lorry’s layout', () => {
  it('has its bumper about 1.15 m ahead of the front axle and the deck starting a hand’s width behind the cab', () => {
    expect(NOSE - FRONT_AXLE).toBeCloseTo(1.15, 2);
    // The cab's back wall at -0.1 (the cab about 1.65 m long, front to back): the headboard a hand's width behind it.
    expect(LORRY_1210SE.deck.front).toBeCloseTo(-0.2, 2);
    // A drop-side deck long enough for a rated load of sand at its usual pile: 3.4 m (the user's choice, 2026-11-07),
    // its tail at -3.6 as before the cab got its length back.
    expect(LORRY_1210SE.deck.front - LORRY_1210SE.deck.rear).toBeGreaterThan(
      3.2,
    );
    expect(LORRY_1210SE.deck.rear).toBeCloseTo(-3.6, 2);
    expect(LORRY_1210SE.length).toBeCloseTo(6.85, 2);
  });

  it('widens the deck to the lorry’s overall 2.44 m outside its sides (the user’s choice), the loads on its inside', () => {
    const { deck, width } = LORRY_1210SE;
    expect(deck.width).toBeCloseTo(2.44, 2);
    expect(deck.width).toBeLessThanOrEqual(width);
    expect(LORRY_DECK_INSIDE).toBeCloseTo(deck.width - 2 * deck.board, 6);
    // Every piece of a load pushed hard to one side stays inside the sides.
    const { pieces } = deckPieces([{ kind: 'sand', kg: 2000, across: 5 }], 0);
    for (const p of pieces)
      expect(Math.abs(p.across)).toBeLessThanOrEqual(LORRY_DECK_INSIDE / 2);
  });

  it('centres a balanced rated load of sand at least 0.15 m ahead of the rear axle (the front takes a share of it)', () => {
    const { pieces } = deckPieces(
      [{ kind: 'sand', kg: ratedPayload('drop-side') }],
      0,
    );
    const centre =
      pieces.reduce((s, p) => s + p.kg * p.along, 0) /
      pieces.reduce((s, p) => s + p.kg, 0);
    expect(centre).toBeGreaterThanOrEqual(REAR_AXLE + 0.15);
  });

  it('balances a load on the deck ahead of the rear axle, and the body’s own weight with it', () => {
    const { pieces } = deckPieces([{ kind: 'sand', kg: 5000 }], 0);
    const centre =
      pieces.reduce((s, p) => s + p.kg * p.along, 0) /
      pieces.reduce((s, p) => s + p.kg, 0);
    expect(centre).toBeGreaterThan(REAR_AXLE);
    expect(centre).toBeLessThan(0);
    const middle = (LORRY_1210SE.deck.front + LORRY_1210SE.deck.rear) / 2;
    expect(LORRY_1210SE.bodyCentre.along).toBeCloseTo(middle, 2);
  });

  it('seats the three behind the front axle, under the cab roof (the cab sits behind the axle)', () => {
    for (const seat of LORRY_1210SE.seats) {
      expect(seat.along).toBeCloseTo(0.9, 2);
      expect(seat.height).toBeLessThan(LORRY_1210SE.height - 0.8);
      expect(seat.along).toBeGreaterThan(LORRY_1210SE.deck.front);
    }
  });

  it('puts the lamps and radiator at the nose ahead of the front axle, the steering by it, the chassis-cab’s weight behind it', () => {
    for (const id of ['headlamp-left', 'headlamp-right', 'radiator']) {
      expect(part(id).along, id).toBeGreaterThan(FRONT_AXLE + 0.7);
      expect(part(id).along, id).toBeLessThan(NOSE);
    }
    expect(Math.abs(part('steering').along - FRONT_AXLE)).toBeLessThan(0.4);
    // The diesel tank hangs under the deck's front on the left, behind the cab step.
    expect(part('fuel-filler').along).toBeLessThan(LORRY_1210SE.deck.front);
    expect(part('fuel-filler').across).toBeLessThan(0);
    expect(LORRY_1210SE.centre.along).toBeLessThan(1.0);
    expect(LORRY_1210SE.centre.along).toBeGreaterThan(0.5);
  });

  it('outlines it from the bumper to the tailgate, every crash part inside', () => {
    const along = LORRY_FOOTPRINT.outline.map(([a]) => a);
    expect(Math.max(...along)).toBeCloseTo(NOSE, 2);
    expect(Math.min(...along)).toBeCloseTo(LORRY_1210SE.deck.rear, 2);
    for (const p of LORRY_CRASH_PARTS) {
      expect(p.along, p.id).toBeLessThanOrEqual(NOSE);
      expect(p.along, p.id).toBeGreaterThanOrEqual(LORRY_1210SE.deck.rear);
    }
    // The name board over the cab is its top: 0.4 m over the cab's 2.5 m roof (the photos' scale, record "The front
    // look").
    expect(LORRY_1210SE.height).toBeCloseTo(2.5, 2);
    expect(LORRY_FOOTPRINT.bands.roof - LORRY_1210SE.height).toBeCloseTo(
      0.4,
      2,
    );
  });
});
