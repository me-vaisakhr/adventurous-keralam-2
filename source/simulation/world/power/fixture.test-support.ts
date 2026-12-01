import { HOUSE_POOR } from '../../buildings/index.js';
import { FIXTURE } from '../fixture.test-support.js';
import type { PlaceConfig, WorldConfig } from '../types.js';
import type { PowerConfig } from './config.js';

/** The check fixture's west house, wired: a hanging bulb inside. */
const WIRED_HOUSE = {
  ...HOUSE_POOR,
  fixtures: [
    ...(HOUSE_POOR.fixtures ?? []),
    { kind: 'lamp' as const, x: 0, z: 0, facing: 'front' as const },
  ],
};

/**
 * A small grid on the check fixture: a substation south of the west road, one feeder (seed 1980), an HT line along
 * the roads' south side over the stream, a DP by the wired house and an LT line past it on the north side.
 */
export const FIXTURE_POWER: PowerConfig = {
  substations: [
    {
      id: 'ss',
      name: 'Test substation',
      x: -210,
      z: 40,
      turns: 2,
      road: 'w-road',
    },
  ],
  feeders: [{ id: 'fd', name: 'Test feeder', substation: 'ss', seed: 1980 }],
  transformers: [
    {
      id: 'tr',
      name: 'Test DP',
      x: -180,
      z: -10,
      turns: 0,
      kva: 25,
      feeder: 'fd',
    },
  ],
  lines: [
    {
      id: 'ht',
      kind: 'ht',
      from: 'fd',
      side: 'right',
      legs: [
        { road: 'w-road', dir: 1, start: { x: -210, z: 0 } },
        { road: 'link-road', dir: 1, end: { x: 120, z: 0 } },
      ],
    },
    {
      id: 'lt',
      kind: 'lt',
      from: 'tr',
      side: 'right',
      legs: [
        {
          road: 'w-road',
          dir: -1,
          start: { x: -186, z: 0 },
          end: { x: -245, z: 0 },
        },
      ],
    },
  ],
  lamps: [
    { id: 'lamp-w', road: 'w-road', at: { x: -215, z: 0 }, side: 'left' },
  ],
};

const west = FIXTURE.places[0] as PlaceConfig;

/** The fixture with its west place's grid (changed by `change`) and its house wired. */
export const withPower = (change: Partial<PowerConfig> = {}): WorldConfig => ({
  ...FIXTURE,
  places: [
    {
      ...west,
      plots: (west.plots ?? []).map((p) =>
        p.id === 'w-house' ? { ...p, building: WIRED_HOUSE } : p,
      ),
      power: { ...FIXTURE_POWER, ...change },
    },
    ...FIXTURE.places.slice(1),
  ],
});
