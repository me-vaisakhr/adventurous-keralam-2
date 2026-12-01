import { describe, expect, it } from 'vitest';
import { checkWorld } from './check.js';
import { compileWorld, type CompiledWorld } from './compile.js';
import { FIXTURE } from './fixture.test-support.js';
import { groundSolids, LEAN, LEAN_OUT, STAND_GAP } from './parking.js';
import type { ParkingConfig, PlaceConfig } from './types.js';
import { VEHICLE_FOOTPRINT } from './vehicles.js';
import { buildWalkGrid } from './walk-grid.js';

const [west, east] = FIXTURE.places as [PlaceConfig, PlaceConfig];
const compiled = (parking: ParkingConfig[]): CompiledWorld =>
  compileWorld({ ...FIXTURE, places: [{ ...west, parking }, east] });
const parked = (world: CompiledWorld, id: string) => {
  const p = world.parking.find((each) => each.id === id);
  if (!p) throw new Error(`${id} not parked`);
  return p;
};
/** A plot's ground solids' outer edges (steps left out), in the world. */
function edges(world: CompiledWorld, plot: string) {
  const placed = world.plots.find((p) => p.plot.id === plot)?.placed;
  if (!placed) throw new Error(`no plot ${plot}`);
  const solids = groundSolids(placed).filter((b) => b.part !== 'step');
  return {
    minX: Math.min(...solids.map((b) => b.minX)),
    maxX: Math.max(...solids.map((b) => b.maxX)),
    minZ: Math.min(...solids.map((b) => b.minZ)),
    maxZ: Math.max(...solids.map((b) => b.maxZ)),
    placed,
  };
}
const anchorIssues = (world: CompiledWorld) =>
  checkWorld(world, buildWalkGrid(world)).filter((i) =>
    i.check.startsWith('parking'),
  );

describe('parking by anchors', () => {
  it('leans a bicycle on a wall, parallel to it, tilted toward it', () => {
    const world = compiled([
      {
        id: 'cycle',
        vehicle: 'bicycle',
        at: { plot: 'w-house', side: 'front', lean: true },
      },
    ]);
    const cycle = parked(world, 'cycle');
    const house = edges(world, 'w-house');
    expect(cycle.pose).toBe('lean');
    expect(Math.abs(cycle.roll)).toBeCloseTo(LEAN, 9);
    // The front faces +z (no turn): the cycle runs along x, its middle LEAN_OUT out from the front.
    expect(Math.abs(Math.sin(cycle.heading))).toBeCloseTo(1, 9);
    expect(cycle.z).toBeCloseTo(house.maxZ + LEAN_OUT, 6);
    // It leans toward the wall (−z): a positive roll lowers its right side, (−cos h, sin h), so the right side faces the
    // wall exactly when the roll is positive.
    expect(Math.sign(-Math.sin(cycle.heading))).toBe(Math.sign(cycle.roll));
    expect(anchorIssues(world)).toEqual([]);
  });

  it('stands a scooter or Bullet tail to the wall, nose out', () => {
    const world = compiled([
      {
        id: 'scooter',
        vehicle: 'scooter',
        at: { plot: 'w-house', side: 'left' },
      },
      {
        id: 'bullet',
        vehicle: 'motorcycle',
        at: { plot: 'w-house', side: 'right' },
      },
    ]);
    const house = edges(world, 'w-house');
    const scooter = parked(world, 'scooter');
    const bullet = parked(world, 'bullet');
    expect(scooter).toMatchObject({ pose: 'stand', roll: 0 });
    expect(scooter.heading).toBeCloseTo(-Math.PI / 2, 9);
    expect(
      house.minX - (scooter.x + VEHICLE_FOOTPRINT.scooter.length / 2),
    ).toBeCloseTo(0.4, 6);
    // A Bullet on its side stand leans to its left.
    expect(bullet.pose).toBe('stand');
    expect(bullet.roll).toBeLessThan(0);
    expect(bullet.heading).toBeCloseTo(Math.PI / 2, 9);
    expect(anchorIssues(world)).toEqual([]);
  });

  it('puts a car in the drive beside the house, nose level with its front', () => {
    const world = compileWorld({
      ...FIXTURE,
      places: [
        west,
        {
          ...east,
          parking: [
            {
              id: 'car',
              vehicle: 'ambassador',
              at: { plot: 'e-house', porch: true },
            },
          ],
        },
      ],
    });
    const car = parked(world, 'car');
    const house = edges(world, 'e-house');
    const { half } = house.placed.layout;
    expect(car.pose).toBe('wheels');
    expect(car.heading).toBeCloseTo(0, 9);
    expect(car.x - VEHICLE_FOOTPRINT.ambassador.width / 2).toBeGreaterThan(
      house.maxX,
    );
    expect(car.z + VEHICLE_FOOTPRINT.ambassador.length / 2).toBeCloseTo(
      house.placed.placement.z + half.z,
      6,
    );
    expect(anchorIssues(world)).toEqual([]);
  });

  it('parks a lorry in the yard along a wall', () => {
    const world = compileWorld({
      ...FIXTURE,
      places: [
        west,
        {
          ...east,
          parking: [
            {
              id: 'lorry',
              vehicle: 'lorry',
              at: { plot: 'e-house', yard: 'back' },
            },
          ],
        },
      ],
    });
    const lorry = parked(world, 'lorry');
    const house = edges(world, 'e-house');
    expect(Math.abs(Math.sin(lorry.heading))).toBeCloseTo(1, 9);
    expect(
      house.minZ - (lorry.z + VEHICLE_FOOTPRINT.lorry.width / 2),
    ).toBeCloseTo(1, 6);
    expect(anchorIssues(world)).toEqual([]);
  });

  it('queues autos at a stand, nose to tail, facing the traffic on their side', () => {
    const world = compiled(
      [0, 1, 2].map((slot) => ({
        id: `auto-${slot}`,
        vehicle: 'autorickshaw' as const,
        at: { stand: 'w-road', s: 60, slot },
      })),
    );
    const autos = [0, 1, 2].map((slot) => parked(world, `auto-${slot}`));
    // w-road runs east along z 0: its left is the north side, where traffic runs east.
    for (const auto of autos) {
      expect(auto.heading).toBeCloseTo(Math.PI / 2, 6);
      expect(auto.z).toBeCloseTo(-(3.5 / 2 + 0.2 + 1.3 / 2), 6);
    }
    expect(autos.map((a) => a.x - (autos[0]?.x ?? 0))).toEqual(
      [0, -STAND_GAP, -2 * STAND_GAP].map((d) => expect.closeTo(d, 6)),
    );
    expect(anchorIssues(world)).toEqual([]);

    const right = parked(
      compiled([
        {
          id: 'auto',
          vehicle: 'autorickshaw',
          at: { stand: 'w-road', s: 60, slot: 1, side: 'right' },
        },
      ]),
      'auto',
    );
    expect(right.heading).toBeCloseTo(-Math.PI / 2, 6);
    expect(right.z).toBeGreaterThan(0);
    expect(right.x).toBeCloseTo(-250 + 60 + STAND_GAP, 1);
  });

  it('ties a vanji afloat beside a kadavu, along the bank', () => {
    const world = compiled([
      { id: 'ferry', vehicle: 'vanji', at: { kadavu: 'k-west' } },
      {
        id: 'vallam',
        vehicle: 'vanji',
        at: { kadavu: 'k-west', side: 'left' },
      },
    ]);
    const ferry = parked(world, 'ferry');
    const vallam = parked(world, 'vallam');
    // k-west looks west (−x) down its steps: a vanji alongside the bank lies north–south.
    for (const boat of [ferry, vallam]) {
      expect(boat.pose).toBe('afloat');
      expect(Math.abs(Math.cos(boat.heading))).toBeCloseTo(1, 9);
      expect(world.land.waterAt(boat.x, boat.z)).toBeGreaterThanOrEqual(0.4);
    }
    expect(ferry.z).toBeCloseTo(80, 6);
    expect(Math.abs(vallam.z - 80)).toBeCloseTo(1.5 + 9, 6);
    expect(anchorIssues(world)).toEqual([]);
  });
});
