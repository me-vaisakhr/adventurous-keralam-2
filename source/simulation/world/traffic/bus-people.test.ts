import { describe, expect, it } from 'vitest';
import { newService } from '../../bus/service.js';
import { busPeople, decodeBusPeople } from './bus-people.js';

const service = () => ({
  ...newService({
    model: 'ksrtc',
    map: {
      route: {
        points: [
          { x: 0, z: 0 },
          { x: 600, z: 0 },
        ],
        loop: false,
        cruise: 40,
      },
      starts: [0, 600],
      length: 600,
    },
    stops: [
      { id: 'a', name: 'A', at: 100 },
      { id: 'b', name: 'B', at: 400 },
    ],
  }),
  aboard: [
    {
      id: 'amma',
      sex: 'woman' as const,
      role: 'passenger' as const,
      from: 'a',
      to: 'b',
      place: 1,
      paid: false,
    },
  ],
  passing: { front: undefined, rear: { id: 'amma', kind: 'boarded' as const } },
});

describe('native bus people snapshots', () => {
  it('keeps the server seat, fare and doorway state, with run-scoped identities', () => {
    const s = service();
    expect(busPeople(s, 2)).toEqual([
      {
        id: '2:amma',
        sex: 'woman',
        role: 'passenger',
        place: 1,
        paid: false,
        passing: 'boarded',
      },
    ]);
    expect(
      busPeople(
        {
          ...s,
          aboard: s.aboard.map((a) => ({ ...a, paid: true })),
          passing: { front: undefined, rear: undefined },
        },
        2,
      )[0],
    ).toMatchObject({ id: '2:amma', paid: true });
    expect(busPeople({ ...s, aboard: [] }, 2)).toEqual([]);
    expect(busPeople(s, 3)[0]?.id).not.toBe(busPeople(s, 2)[0]?.id);
  });
  it('checks the optional wire people without altering the vehicle wire contract', () => {
    const p = busPeople(service(), 2);
    expect(decodeBusPeople([[7, p]])).toEqual(new Map([[7, p]]));
    for (const bad of [
      null,
      [[7, [...p, ...p]]],
      [[7, [{ ...p[0], place: 999 }]]],
      [[7, [{ ...p[0], paid: 'yes' }]]],
      [
        [7, p],
        [7, p],
      ],
      [[7, [{ ...p[0], role: 'alien' }]]],
    ])
      expect(decodeBusPeople(bad)).toBeUndefined();
  });
});
