import { describe, expect, it } from 'vitest';
import { compileWorld, type CompiledWorld } from './compile.js';
import { doorwaysOf } from './doors.js';
import type { Pole } from './power/network.js';
import { checkSolids } from './solids-check.js';
import { isWorldSolidAt, worldSolids, type SolidKind } from './solids.js';
import { buildWalkGrid } from './walk-grid.js';
import { WORLD } from './world.js';

const world = compileWorld(WORLD);
const { solids } = worldSolids(world);
const first = (kind: SolidKind) => {
  const s = solids.find((each) => each.kind === kind);
  if (!s) throw new Error(`no ${kind}`);
  return s;
};
const both = (x: number, z: number, radius: number) => [
  isWorldSolidAt(world, x, z, radius, 'walker'),
  isWorldSolidAt(world, x, z, radius, 'vehicle'),
];

describe('the world solids', () => {
  it('gathers every kind of the new infrastructure', () => {
    const kinds = new Set(solids.map((s) => s.kind));
    expect([...kinds].sort()).toEqual(
      [
        'board-post',
        'building',
        'bullock-cart',
        'culvert-parapet',
        'diesel-cart',
        'dp-pole',
        'kerb',
        'letter-box',
        'milestone',
        'parked',
        'pole',
        'pump-house',
        'stay-block',
        'strut-foot',
        'substation-gate',
        'substation-wall',
        'well',
      ].sort(),
    );
    expect(
      solids.filter((s) => s.kind === 'culvert-parapet').every((s) => s.seat),
    ).toBe(true);
  });

  it('stops walkers and vehicles at a pole, a parked car and a resting cart', () => {
    const pole = world.power.poles[0];
    if (!pole) throw new Error('no pole');
    expect(both(pole.x, pole.z, 0.16)).toEqual([true, true]);
    // A walker's 0.16 m beside the pole's 0.18 m, just clear.
    expect(both(pole.x + 0.35, pole.z, 0.16)).toEqual([false, false]);
    const car = first('parked').shape;
    expect(both(car.x, car.z, 0.16)).toEqual([true, true]);
    const cart = first('bullock-cart').shape;
    expect(both(cart.x, cart.z, 0.16)).toEqual([true, true]);
  });

  it('lets walkers step over a kerb and through the shut gate; vehicles meet both', () => {
    const kerb = first('kerb');
    expect(kerb.low).toBe(true);
    expect(both(kerb.shape.x, kerb.shape.z, 0.05)).toEqual([false, true]);
    const s = world.power.substations[0];
    if (!s) throw new Error('no substation');
    expect(both(s.gate.x, s.gate.z, 0.16)).toEqual([false, true]);
    // The yard's side wall stops everyone.
    const [, b, c] = s.corners;
    if (!b || !c) throw new Error('no corners');
    expect(both((b.x + c.x) / 2, (b.z + c.z) / 2, 0.16)).toEqual([true, true]);
  });

  it("walks in through a pump house's door, not through its walls", () => {
    const p = world.pumps.find((each) => each.kind === 'electric');
    if (!p) throw new Error('no pump house');
    const along = (d: number) => [p.x + p.fx * d, p.z + p.fz * d] as const;
    const [dx, dz] = along(p.depth / 2 - 0.1);
    expect(both(dx, dz, 0.16)).toEqual([false, false]);
    const [bx, bz] = along(-p.depth / 2 + 0.1);
    expect(both(bx, bz, 0.16)).toEqual([true, true]);
  });
});

describe('solid-overlap', () => {
  const pole = world.power.poles[0];
  if (!pole) throw new Error('no pole');
  const withPole = (x: number, z: number): CompiledWorld => {
    const extra: Pole = { ...pole, id: 'stray', x, z };
    return {
      ...world,
      power: { ...world.power, poles: [...world.power.poles, extra] },
    };
  };
  const found = (w: CompiledWorld) =>
    checkSolids(w).map((i) => `${i.item}: ${i.message}`);

  it('finds nothing on the big map', () => {
    expect(found(world)).toEqual([]);
  });

  it('finds a pole in a building, on a carriageway and across a doorway', () => {
    const house = world.plots.find((p) => p.plot.id === 'mk-house-1');
    if (!house) throw new Error('no house');
    const { x, z } = house.placed.placement;
    expect(found(withPole(x, z))).toEqual([
      'pole stray: stands inside the building on plot mk-house-1',
    ]);
    const road = world.network.roads.find((r) => r.id === 'main-east');
    if (!road) throw new Error('no road');
    const mid = Math.floor(road.x.length / 2);
    expect(found(withPole(road.x[mid] ?? 0, road.z[mid] ?? 0))).toEqual([
      'pole stray: stands on the carriageway of main-east',
    ]);
    const door = doorwaysOf(house.placed)[0];
    if (!door) throw new Error('no door');
    expect(
      found(withPole(door.x + door.nx * 1.5, door.z + door.nz * 1.5)),
    ).toEqual([`pole stray: blocks the approach to ${door.id}`]);
  });
});

describe('the walk grid over the solids', () => {
  // The same map without the grid's lines, the pumps, the roadside and the carts: buildings, wells and the yard alone.
  const bare = compileWorld({
    ...WORLD,
    places: WORLD.places.map((place) => ({
      ...place,
      pumps: [],
      roadside: {},
      carts: {},
      power: { substations: place.power?.substations ?? [] },
    })),
    links: { ...WORLD.links, roadside: {}, carts: {}, power: {}, pumps: [] },
  });

  it(
    "keeps the busiest cell's blocked cells, adding only the new solids'",
    { timeout: 120_000 },
    () => {
      // The 64 m cell holding the most solids.
      const count = new Map<string, number>();
      for (const s of solids) {
        const key = `${Math.floor(s.shape.x / 64)},${Math.floor(s.shape.z / 64)}`;
        count.set(key, (count.get(key) ?? 0) + 1);
      }
      const [key] = [...count].reduce((m, e) => (e[1] > m[1] ? e : m));
      const [cx, cz] = key.split(',').map((v) => Number(v) * 64);
      const grid = buildWalkGrid(world);
      const before = buildWalkGrid(bare);
      let added = 0;
      for (let x = (cx ?? 0) + 0.5; x < (cx ?? 0) + 64; x += 1)
        for (let z = (cz ?? 0) + 0.5; z < (cz ?? 0) + 64; z += 1) {
          const now = grid.blockedAt(x, z);
          if (before.blockedAt(x, z)) expect(now).toBe(true);
          else if (now) {
            added += 1;
            expect(isWorldSolidAt(world, x, z, 0.3, 'walker')).toBe(true);
          }
        }
      expect(added).toBeGreaterThan(0);
    },
  );
});
