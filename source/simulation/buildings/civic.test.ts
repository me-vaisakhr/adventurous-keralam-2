import { describe, expect, it } from 'vitest';
import { checkBuilding, sound } from './checks.js';
import { PARTIES, type PartyId } from './config.js';
import { layoutBuilding } from './layout.js';
import { BUS_SHED, PARTY_OFFICE, partyOffice } from './presets.js';

describe('party offices', () => {
  for (const id of Object.keys(PARTIES) as PartyId[])
    it(`${id}: builds sound, its board and slogan in its own colours, its flag on a 6 m pole`, () => {
      const layout = layoutBuilding(partyOffice(id));
      expect(sound(checkBuilding(layout))).toBe(true);
      expect(layout.signs).toHaveLength(2);
      for (const sign of layout.signs)
        expect(sign.ground).toBe(PARTIES[id].bands[0]);
      const flag = layout.sockets.find((s) => s.kind === 'flag');
      expect(flag?.y).toBeCloseTo(6.4, 6);
      // The slogan is on the left wall's outside.
      const slogan = layout.boxes.find((b) => b.name === 'painting0');
      expect(slogan?.maxX).toBeCloseTo(-layout.half.x, 6);
    });

  it('refuses a slogan painted over a window', () =>
    expect(() =>
      layoutBuilding({
        ...PARTY_OFFICE,
        paintings: [
          {
            face: 'front',
            at: 0.95,
            width: 1.5,
            malayalam: 'x',
            english: 'x',
            ground: 0,
            ink: 0,
          },
        ],
      }),
    ).toThrow(/cover/));

  it('refuses a flagpole inside the building or under its eaves', () => {
    for (const z of [0, 2.4])
      expect(() =>
        layoutBuilding({
          ...PARTY_OFFICE,
          fixtures: [{ kind: 'flagpole', x: 0, z, facing: 'front' }],
        }),
      ).toThrow(/outside/);
  });
});

describe('bus shed (open front)', () => {
  it('has no room to close, a beam across the open front and pillars at its corners', () => {
    const layout = layoutBuilding(BUS_SHED);
    expect(layout.rooms).toHaveLength(0);
    expect(layout.boxes.some((b) => b.name === 'beam-front0')).toBe(true);
    expect(
      layout.boxes.filter((b) => b.name.startsWith('corner-front0')),
    ).toHaveLength(2);
    expect(layout.seats).toHaveLength(6);
    expect(sound(checkBuilding(layout))).toBe(true);
  });

  it('shows a missing corner pillar as a seam in the side wall', () => {
    const layout = layoutBuilding(BUS_SHED);
    layout.boxes = layout.boxes.filter((b) => b.name !== 'corner-front0-a');
    expect(checkBuilding(layout).seams.some((s) => s.startsWith('left'))).toBe(
      true,
    );
  });

  it('refuses an opening on its open side, and a painting there', () => {
    expect(() =>
      layoutBuilding({
        ...BUS_SHED,
        openings: [{ face: 'front', kind: 'window', at: 0 }],
      }),
    ).toThrow(/open/);
    expect(() =>
      layoutBuilding({
        ...BUS_SHED,
        paintings: [
          {
            face: 'front',
            at: 0,
            width: 2,
            malayalam: 'x',
            english: 'x',
            ground: 0,
            ink: 0,
          },
        ],
      }),
    ).toThrow(/open/);
  });
});
