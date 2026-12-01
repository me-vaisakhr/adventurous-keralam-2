import { describe, expect, it } from 'vitest';
import { HOUSE_POOR } from '../buildings/index.js';
import { checkLegacyEnds, checkPlants, checkWorld } from './check.js';
import { compileWorld } from './compile.js';
import { FIXTURE } from './fixture.test-support.js';
import type { PlaceConfig, WorldConfig } from './types.js';
import { buildWalkGrid } from './walk-grid.js';

const issues = (config: WorldConfig) => {
  const world = compileWorld(config);
  return checkWorld(world, buildWalkGrid(world));
};
const names = (config: WorldConfig) =>
  [...new Set(issues(config).map((i) => i.check))].sort();
const west = FIXTURE.places[0] as PlaceConfig;
const withWest = (change: Partial<PlaceConfig>): WorldConfig => ({
  ...FIXTURE,
  places: [{ ...west, ...change }, ...FIXTURE.places.slice(1)],
});

describe('checkWorld', () => {
  it('passes a sound world', () => {
    expect(issues(FIXTURE)).toEqual([]);
  });

  it('finds a house standing on the road', () => {
    expect(
      names(
        withWest({
          plots: [
            {
              id: 'w-house',
              building: HOUSE_POOR,
              x: -200,
              z: 0,
              turns: 0,
              frontage: 'w-road',
            },
          ],
        }),
      ),
    ).toContain('plot-on-road');
  });

  it('finds two houses on one plot', () => {
    expect(
      names(
        withWest({
          plots: [
            ...(west.plots ?? []),
            {
              id: 'w-twin',
              building: HOUSE_POOR,
              x: -202,
              z: -17,
              turns: 0,
              frontage: 'w-road',
            },
          ],
        }),
      ),
    ).toContain('plot-overlap');
  });

  it('finds a house with its back to its road', () => {
    expect(
      names(
        withWest({
          plots: [
            {
              id: 'w-house',
              building: HOUSE_POOR,
              x: -200,
              z: -16,
              turns: 2,
              frontage: 'w-road',
            },
          ],
        }),
      ),
    ).toContain('plot-faces-away');
  });

  it('finds a road crossing water without a bridge or culvert', () => {
    const links = {
      ...FIXTURE.links,
      roads: (FIXTURE.links.roads ?? []).map((r) => ({ ...r, features: [] })),
    };
    expect(names({ ...FIXTURE, links })).toContain('road-over-water');
  });

  it('finds a spot nobody can reach', () => {
    expect(
      names(
        withWest({
          spots: [
            { id: 'w-island', kind: 'wander', x: -280, z: 100, capacity: 1 },
          ],
        }),
      ),
    ).toContain('unreachable');
  });

  // Along the house's right wall, 16 m toward its front: out across the road.
  const carOnRoad = withWest({
    parking: [
      {
        id: 'w-car',
        vehicle: 'ambassador',
        at: { plot: 'w-house', yard: 'right', along: -16 },
      },
    ],
  });

  it('finds a car parked across the carriageway', () => {
    expect(names(carOnRoad)).toContain('parking-on-road');
  });

  it('finds a road no vehicle can reach', () => {
    expect(
      names(
        withWest({
          nodes: [
            ...(west.nodes ?? []),
            { id: 'w-far', x: -320, z: -100 },
            { id: 'w-far-2', x: -320, z: -130 },
          ],
          roads: [
            ...(west.roads ?? []),
            {
              id: 'w-island',
              name: 'Island lane',
              kind: 'mud',
              from: 'w-far',
              to: 'w-far-2',
            },
          ],
        }),
      ),
    ).toContain('road-disconnected');
  });

  it('finds a road too steep for its kind', () => {
    expect(
      names(
        withWest({
          nodes: [
            { id: 'w-end', x: -250, z: 0, height: 20 },
            { id: 'w-mid', x: -150, z: 0 },
          ],
        }),
      ),
    ).toContain('road-grade');
  });

  it('finds a ferry with both kadavus on one bank', () => {
    const links = {
      ...FIXTURE.links,
      kadavus: [{ id: 'k-far', x: -250, z: 100, facing: { x: -1, z: 0 } }],
    };
    expect(names({ ...FIXTURE, links })).toContain('ferry-bank');
  });

  it('names the place, item and position of each issue', () => {
    const car = compileWorld(carOnRoad).parking.find((p) => p.id === 'w-car');
    const first = issues(carOnRoad).find((i) => i.check === 'parking-on-road');
    expect(first).toMatchObject({ place: 'west', item: 'w-car' });
    expect(first?.x).toBeCloseTo(car?.x ?? Number.NaN, 6);
  });
  const house = (change: Partial<NonNullable<PlaceConfig['plots']>[number]>) =>
    withWest({
      plots: [
        {
          id: 'w-house',
          building: HOUSE_POOR,
          x: -200,
          z: -16,
          turns: 0,
          frontage: 'w-road',
          ...change,
        },
      ],
    });
  const westRoad = (change: object) =>
    (west.roads ?? []).map((r) =>
      r.id === 'w-road' ? { ...r, ...change } : r,
    );
  const busOn = (
    legs: WorldConfig['routes'][number]['legs'],
  ): WorldConfig['routes'] => [
    { id: 'R', vehicle: 'bus', legs, loop: false, count: 1 },
  ];

  it('finds a house in the river', () => {
    expect(names(house({ x: -280, z: 60 }))).toContain('plot-in-water');
  });

  it('finds a house on ground too steep to level', () => {
    expect(
      names(withWest({ hills: [{ x: -200, z: -16, radius: 10, height: 6 }] })),
    ).toContain('plot-slope');
  });

  it("finds a house in today's village", () => {
    expect(
      names(
        withWest({ legacy: { minX: -230, maxX: -170, minZ: -40, maxZ: 0 } }),
      ),
    ).toContain('plot-in-legacy');
  });

  it('finds a door nobody can walk to', () => {
    expect(
      names(
        withWest({
          ponds: [
            {
              id: 'moat',
              area: { minX: -212, maxX: -188, minZ: -12, maxZ: -9 },
              depth: 1.8,
            },
          ],
        }),
      ),
    ).toContain('door-unreachable');
  });

  it('finds a building that fails its own checks', () => {
    expect(
      names(
        house({
          building: {
            ...HOUSE_POOR,
            openings: [{ face: 'front', kind: 'shopfront', at: 0, width: 0.6 }],
          },
        }),
      ),
    ).toContain('building-unsound');
  });

  it('finds a road cut off from the rest', () => {
    expect(
      names(
        withWest({
          nodes: [
            ...(west.nodes ?? []),
            { id: 'lone-a', x: -100, z: -120 },
            { id: 'lone-b', x: -60, z: -120 },
          ],
          roads: [
            ...(west.roads ?? []),
            {
              id: 'lone',
              name: 'Lone lane',
              kind: 'village',
              from: 'lone-a',
              to: 'lone-b',
            },
          ],
        }),
      ),
    ).toContain('road-disconnected');
  });

  it('finds a hairpin too tight for the bus', () => {
    expect(
      names({
        ...withWest({
          roads: westRoad({
            via: [
              { x: -200, z: 0 },
              { x: -198, z: 5 },
              { x: -196, z: 0 },
            ],
          }),
        }),
        routes: busOn([{ road: 'w-road', dir: 1 }]),
      }),
    ).toContain('bend-too-tight');
  });

  it('finds a route whose legs do not join', () => {
    expect(
      names({
        ...FIXTURE,
        routes: busOn([
          { road: 'w-road', dir: 1 },
          { road: 'w-road', dir: 1 },
        ]),
      }),
    ).toContain('route-broken');
  });

  it('finds a bus stop no route serves', () => {
    expect(
      names(
        withWest({
          roads: westRoad({
            features: [{ kind: 'bus-stop', s: 60, side: 'left' }],
          }),
        }),
      ),
    ).toContain('stop-unserved');
  });

  it('finds a bus sent down a lane too narrow', () => {
    expect(
      names({
        ...withWest({ roads: westRoad({ kind: 'laterite' }) }),
        routes: busOn([{ road: 'w-road', dir: 1 }]),
      }),
    ).toContain('route-too-narrow');
  });

  it('finds a tarred jeep trail', () => {
    expect(names(withWest({ roads: westRoad({ jeepOnly: true }) }))).toContain(
      'jeep-only',
    );
  });

  it('finds a vehicle parked in the river and two on one spot', () => {
    const wall = { plot: 'w-house', side: 'left', lean: true } as const;
    const found = names(
      withWest({
        parking: [
          { id: 'w-cycle', vehicle: 'bicycle', at: { kadavu: 'k-west' } },
          { id: 'w-cycle-2', vehicle: 'bicycle', at: wall },
          { id: 'w-cycle-3', vehicle: 'bicycle', at: wall },
        ],
      }),
    );
    expect(found).toContain('parking-blocked');
    expect(found).toContain('parking-overlap');
  });

  it('finds parking away from its anchor, or naming nothing there is', () => {
    const found = issues(
      withWest({
        parking: [
          // 20 m along a 5 m wall: off its end, against nothing.
          {
            id: 'w-off',
            vehicle: 'bicycle',
            at: { plot: 'w-house', side: 'front', along: 20, lean: true },
          },
          {
            id: 'w-lost',
            vehicle: 'scooter',
            at: { plot: 'nowhere', side: 'front' },
          },
          {
            id: 'w-boat',
            vehicle: 'vanji',
            at: { plot: 'w-house', side: 'back' },
          },
        ],
      }),
    ).filter((i) => i.check === 'parking-unanchored');
    expect(found.map((i) => [i.item, i.message])).toEqual([
      ['w-boat', 'only a vanji ties at a kadavu, and a vanji only there'],
      ['w-lost', 'no plot nowhere'],
      ['w-off', expect.stringMatching(/^stands \d+\.\d m from w-house$/)],
    ]);
  });

  it('finds water that climbs or stands over its banks', () => {
    const stream = (surface: { at: number; level: number }[]) => ({
      ...FIXTURE,
      links: {
        ...FIXTURE.links,
        water: (FIXTURE.links.water ?? []).map((w) =>
          w.id === 'stream' ? { ...w, surface } : w,
        ),
      },
    });
    expect(
      names(
        stream([
          { at: 0, level: -0.5 },
          { at: 1, level: -0.2 },
        ]),
      ),
    ).toContain('water-climbs');
    // The plain is about 0.5 m: a surface at 1.5 m would flood it.
    expect(
      names(
        stream([
          { at: 0, level: 1.5 },
          { at: 1, level: 1.4 },
        ]),
      ),
    ).toContain('water-over-bank');
    expect(
      names(
        stream([
          { at: 0, level: -0.1 },
          { at: 1, level: -0.2 },
        ]),
      ),
    ).not.toContain('water-climbs');
  });

  it('keeps hens by a home and cows by a field, on open ground', () => {
    const homed = (animals: NonNullable<PlaceConfig['animals']>) =>
      issues(
        withWest({
          plots: (west.plots ?? []).map((p) => ({ ...p, residents: 3 })),
          paddy: [
            {
              id: 'w-field',
              area: { minX: -240, maxX: -210, minZ: 40, maxZ: 70 },
              sink: 0.45,
            },
          ],
          animals,
        }),
      )
        .filter((i) => i.check === 'animal-home')
        .map((i) => i.item);
    const at = (id: string, animal: 'hen' | 'cow', x: number, z: number) => ({
      id,
      animal,
      x,
      z,
      count: 1,
      range: 10,
    });
    expect(
      homed([
        at('by-home', 'hen', -195, -8),
        at('far', 'hen', -160, 60),
        at('in-river', 'hen', -280, 0),
        at('by-field', 'cow', -200, 75),
        at('nowhere', 'cow', -100, -120),
      ]).sort(),
    ).toEqual(['far', 'in-river', 'nowhere']);
  });

  it('finds a plant on a footpath', () => {
    const world = compileWorld(FIXTURE);
    const [found] = checkPlants(world, [
      { zone: 'w-grove', kind: 'mango', x: -150, z: 30, turn: 0, scale: 1 },
    ]);
    expect(found).toMatchObject({
      check: 'plant-misplaced',
      message: 'on a footpath',
    });
  });

  it('finds a kadavu on dry land', () => {
    expect(
      names(
        withWest({
          kadavus: [{ id: 'k-west', x: -150, z: 40, facing: { x: 1, z: 0 } }],
        }),
      ),
    ).toContain('kadavu-dry');
  });

  it('finds a lane of today village that dead-ends at its edge', () => {
    // The link road runs through this legacy area along z 0; nothing leaves its north edge.
    const world = compileWorld(
      withWest({ legacy: { minX: -100, maxX: -20, minZ: -50, maxZ: 50 } }),
    );
    const found = checkLegacyEnds(world, [
      // Ends on the west edge where the link road carries it on.
      { id: 'joined', area: { minX: -100, maxX: -60, minZ: -1, maxZ: 1 } },
      // Ends on the north edge, nothing beyond.
      { id: 'cut', area: { minX: -50, maxX: -46, minZ: -50, maxZ: -30 } },
      // Inside, away from every edge.
      { id: 'inner', area: { minX: -60, maxX: -40, minZ: 10, maxZ: 12 } },
    ]);
    expect(found).toMatchObject([
      { check: 'legacy-dead-end', place: 'west', item: 'cut', x: -48, z: -50 },
    ]);
  });
});
