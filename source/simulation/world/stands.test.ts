import { describe, expect, it } from 'vitest';
import { buildRoute } from '../road/route.js';
import { checkWorld } from './check.js';
import { compileWorld } from './compile.js';
import { FIXTURE } from './fixture.test-support.js';
import { BUS_BAY, backLegs } from './stands.js';
import type {
  BusStand,
  PlaceConfig,
  VehicleRoute,
  WorldConfig,
} from './types.js';
import { buildWalkGrid } from './walk-grid.js';

/**
 * Bus stands (spec docs/superpowers/specs/2026-11-14-vehicles-with-purpose-design.md §3 "Route end", §6 B2; plan B2):
 * a bus route runs out from its home stand to its far stand and back the same way, or round a loop with one stand.
 * On the fixture: out along the west road and the link road, back the reverse.
 */

const west = FIXTURE.places[0] as PlaceConfig;
const HOME: BusStand = {
  id: 'home',
  road: 'w-road',
  s: 20,
  side: 'left',
  bays: 1,
};
const FAR: BusStand = {
  id: 'far',
  road: 'link-road',
  s: 250,
  side: 'right',
  bays: 1,
};
const RUN: VehicleRoute = {
  id: 'R',
  vehicle: 'bus',
  legs: [
    { road: 'w-road', dir: 1 },
    { road: 'link-road', dir: 1 },
  ],
  loop: false,
  count: 1,
  stands: ['home', 'far'],
};

const config = (
  stands: readonly BusStand[],
  route: Partial<VehicleRoute> = {},
  change: Partial<PlaceConfig> = {},
): WorldConfig => ({
  ...FIXTURE,
  places: [
    { ...west, busStands: stands, ...change },
    ...FIXTURE.places.slice(1),
  ],
  routes: [{ ...RUN, ...route }],
});
const standIssues = (c: WorldConfig) => {
  const world = compileWorld(c);
  return checkWorld(world, buildWalkGrid(world))
    .filter((i) => i.check === 'bus-stand' || i.check === 'route-broken')
    .map((i) => `${i.check} ${i.item}: ${i.message}`);
};

describe('bus stands', () => {
  it('places each bay beside its road, nose to tail, facing the way it leaves', () => {
    const world = compileWorld(config([HOME, FAR]));
    const home = world.busStands.find((s) => s.id === 'home');
    const far = world.busStands.find((s) => s.id === 'far');
    // The west road runs east along z 0: on its left (north, −z) a bus faces east; on the link road's right, west.
    expect(home?.x).toBeCloseTo(-230, 1);
    expect(home?.z).toBeLessThan(-1.75);
    expect(home?.heading).toBeCloseTo(Math.PI / 2, 6);
    expect(far?.z).toBeGreaterThan(1.75);
    expect(far?.heading).toBeCloseTo(-Math.PI / 2, 6);
    expect(home?.bays).toEqual([20]);
    expect(home && home.to - home.from).toBeCloseTo(BUS_BAY, 6);
    // Three bays on the left queue back from the first, against the road's way.
    const long = compileWorld(config([{ ...HOME, s: 60, bays: 3 }, FAR]));
    expect(long.busStands[0]?.bays).toEqual([
      60,
      60 - BUS_BAY,
      60 - 2 * BUS_BAY,
    ]);
  });

  it('runs back the reverse of its legs', () => {
    expect(backLegs(RUN.legs)).toEqual([
      { road: 'link-road', dir: -1 },
      { road: 'w-road', dir: -1 },
    ]);
    const world = compileWorld(config([HOME, FAR]));
    const back = buildRoute(world.network, backLegs(RUN.legs), false);
    expect(back.length).toBeCloseTo(
      buildRoute(world.network, RUN.legs, false).length,
      3,
    );
  });

  it('passes a sound out-and-back run', () => {
    expect(standIssues(config([HOME, FAR]))).toEqual([]);
  });

  it('finds a stand off its route, or on the wrong side, or missing', () => {
    expect(
      standIssues(config([HOME, { ...FAR, road: 'w-road', s: 80 }])),
    ).toEqual([
      'bus-stand R/far: the far stand must be on the last leg (link-road), for the bus to wait facing back',
    ]);
    expect(standIssues(config([{ ...HOME, side: 'right' }, FAR]))).toEqual([
      'bus-stand R/home: the home stand must be on the left of w-road going out, for the bus to wait facing out',
    ]);
    expect(standIssues(config([HOME]))).toEqual([
      'bus-stand R/far: no bus stand far',
    ]);
    expect(
      standIssues({
        ...config([HOME, FAR]),
        routes: [
          { id: 'R', vehicle: 'bus', legs: RUN.legs, loop: false, count: 1 },
        ],
      }),
    ).toEqual([
      'bus-stand R: a bus route needs its stands: home and far out and back, or one on a loop',
    ]);
  });

  it('finds a stand whose bays cannot hold its buses, or run off its road', () => {
    expect(standIssues(config([HOME, FAR], { count: 2 }))).toEqual([
      'bus-stand far: 1 bay for 2 buses',
      'bus-stand home: 1 bay for 2 buses',
    ]);
    expect(standIssues(config([{ ...HOME, s: 3 }, FAR]))).toEqual([
      'bus-stand home: its bays run off the end of w-road',
    ]);
  });

  it('finds bays over a junction patch', () => {
    // A lane north out of the west road's east end makes that end a junction.
    const issues = standIssues(
      config(
        [{ ...HOME, s: 80 }, FAR],
        {},
        {
          nodes: [...(west.nodes ?? []), { id: 'w-north', x: -150, z: -100 }],
          roads: [
            ...(west.roads ?? []),
            {
              id: 'w-stub',
              name: 'Stub',
              kind: 'village',
              from: 'w-mid',
              to: 'w-north',
            },
          ],
        },
      ),
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(
      /^bus-stand home: its bays come within 25 m of the junction at w-mid/,
    );
  });

  it('finds bays over a parked vehicle', () => {
    const issues = standIssues(
      config(
        [HOME, FAR],
        {},
        {
          parking: [
            ...(west.parking ?? []),
            {
              id: 'w-auto',
              vehicle: 'autorickshaw',
              at: { stand: 'w-road', s: 22, slot: 0 },
            },
          ],
        },
      ),
    );
    expect(issues).toEqual([
      'bus-stand home: its bays meet w-auto parked there',
    ]);
  });

  it('keeps a loop to one stand on its way', () => {
    const loopLegs: VehicleRoute['legs'] = [
      { road: 'w-road', dir: 1 },
      { road: 'w-road', dir: -1 },
    ];
    // Not a real loop (it doubles back), but enough for the stands' own checks, which never build it.
    const one = config([HOME], {
      loop: true,
      legs: loopLegs,
      stands: ['home'],
    });
    expect(standIssues(one).filter((i) => i.startsWith('bus-stand'))).toEqual(
      [],
    );
    expect(
      standIssues(config([HOME, FAR], { stands: ['home'] })).filter((i) =>
        i.startsWith('bus-stand'),
      ),
    ).toEqual([
      'bus-stand R: an out-and-back run has two stands, home and far',
    ]);
    expect(
      standIssues(
        config([HOME, FAR], {
          loop: true,
          legs: loopLegs,
          stands: ['home', 'far'],
        }),
      ).filter((i) => i.startsWith('bus-stand')),
    ).toEqual([
      'bus-stand R: a loop has one stand, where it waits between rounds',
    ]);
  });
});
