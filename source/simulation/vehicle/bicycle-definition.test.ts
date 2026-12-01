import { describe, expect, it, beforeAll } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from '../contact/rapier.test-support.js';
import {
  crashBicycle,
  IDLE_BICYCLE,
  newBicycle,
  stepBicycle,
  type Bicycle,
  type BicycleControls,
  type BicycleEvent,
  type BicycleWorld,
} from '../bicycle.js';
import { ROADSTER_DEFINITION } from './bicycle-definition.js';

/**
 * What the roadster gained on the vehicle kit (migrations plan phase 6): wading through a ford with its rims wet after,
 * the world's walls, trees and people struck (the kit's strike), its tyres ruined ridden flat (the shared tyre leak),
 * the kit's events. Its own behaviour (pedalling, climbs, brakes, balance, faults, crashes head on) is pinned by
 * bicycle.test.ts, unchanged.
 */
const TAR: BicycleWorld = { ground: () => 'tar', grade: 0, wetness: 0 };
const RIDE: BicycleControls = {
  ...IDLE_BICYCLE,
  riding: 'ridden',
  cadence: 60,
};
const STEP = 1 / 120;

function ride(
  from: Bicycle,
  controls: BicycleControls,
  seconds: number,
  world: BicycleWorld = TAR,
) {
  let bike = from;
  const events: BicycleEvent[] = [];
  const kit: string[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const step = stepBicycle(bike, controls, world, STEP, () => 0.99);
    bike = step.bike;
    events.push(...step.events);
    kit.push(...bike.events);
  }
  return { bike, events, kit };
}

const offStand = (): Bicycle => ({ ...newBicycle(), standDown: false });

// Its knocks resolved by the contact world (contact/world.ts) where a test gives it one.
beforeAll(rapierForTests);

describe('the roadster on the vehicle kit', () => {
  it('is the bicycle body with its own hooks; no engine, gearbox, gauges or shake', () => {
    expect(ROADSTER_DEFINITION.body.kind).toBe('bicycle');
    expect(ROADSTER_DEFINITION.hooks.map((hook) => hook.id)).toEqual([
      'tyres',
      'chain-rust',
      'hire',
      'dynamo-lamp',
    ]);
    expect(Object.keys(ROADSTER_DEFINITION.before)).toEqual(['wade']);
    expect(Object.keys(ROADSTER_DEFINITION.after)).toEqual(['brakes', 'crash']);
    expect(ROADSTER_DEFINITION.describe.tyre).toBe('bicycle');
  });

  it('wades a 20 cm ford: slower through it, the rider’s feet in the water; its rims stay wet after and stop it further', () => {
    const ford: BicycleWorld = {
      ...TAR,
      waterAt: (x) => (x > 20 && x < 30 ? 0.2 : 0),
    };
    const dry = ride(offStand(), RIDE, 6).bike;
    const through = ride(offStand(), RIDE, 6, ford);
    // Up to speed before the ford; in it the water holds it back.
    const inFord = ride(dry, RIDE, 3, { ...ford, waterAt: () => 0.2 });
    const onTar = ride(dry, RIDE, 3).bike;
    expect(inFord.bike.speed).toBeLessThan(onTar.speed - 0.5);
    expect(inFord.kit).toContain('water-over-floor');
    expect(inFord.bike.wading?.brakesWet).toBeGreaterThan(0.9);
    expect(through.bike.wading).toBeDefined();
    // Out of the water at the same speed: the wet rims stop it further than dry ones.
    const stop = (from: Bicycle, world: BicycleWorld) => {
      const start = from.odometer;
      const after = ride(
        { ...from, speed: 5 },
        { ...RIDE, cadence: 0, front: 1, rear: 1 },
        4,
        world,
      ).bike;
      return after.odometer - start;
    };
    const wetRims = stop(inFord.bike, { ...ford, waterAt: () => 0 });
    const dryRims = stop(dry, TAR);
    expect(wetRims).toBeGreaterThan(dryRims * 1.5);
  });

  it('rides into a wall: the front wheel buckles, those on it are thrown, it goes down; the kit says what it hit', () => {
    const world: BicycleWorld = {
      ...TAR,
      obstacles: [
        { kind: 'wall', box: { minX: 6, maxX: 7, minZ: -5, maxZ: 5 } },
      ],
      contact: contactForTests('roadster'),
    };
    const { bike, kit } = ride(
      { ...offStand(), speed: 5.5, passenger: 'carrier' },
      { ...RIDE, cadence: 0 },
      3,
      world,
    );
    expect(kit.some((event) => event.startsWith('hit-wall:'))).toBe(true);
    expect(bike.buckled).toBe(true);
    expect(bike.fallen).toBe(true);
    expect(bike.thrown).toEqual([true, true]);
    expect(bike.crashes).toBe(1);
    expect(bike.x).toBeLessThan(6);
  });

  it('a tyre ridden flat is ruined; walked beside, it is not', () => {
    const flat = (bike: Bicycle): Bicycle => ({
      ...bike,
      tyres: {
        ...bike.tyres,
        rear: { ...bike.tyres.rear, kPa: 0, leak: 'pinch' },
      },
    });
    const ridden = ride(flat(offStand()), { ...RIDE, cadence: 90 }, 10).bike;
    expect(ridden.tyres.rear.ruined).toBe(true);
    const walked = ride(
      flat(offStand()),
      { ...RIDE, riding: 'pushed' },
      10,
    ).bike;
    expect(walked.tyres.rear.ruined).toBe(false);
  });

  it('tells its freewheel’s clicks with its tick and keeps the kit’s events on the bicycle', () => {
    const riding = ride(offStand(), RIDE, 5).bike;
    const step = stepBicycle(riding, { ...RIDE, cadence: 0 }, TAR, 0.1);
    expect(step.bike.events).toContain('tick');
    expect(step.events).toContainEqual({
      kind: 'tick',
      count: step.bike.clicks,
    });
    expect(step.bike.clicks).toBeGreaterThan(0);
  });
  it('has no engine to stall: its crash reports say none stalled', () => {
    const hard = crashBicycle({ ...offStand(), speed: 7 }, 'ridden', 'wall');
    expect(hard.bike.crash?.stalls).toBe(false);
    expect(hard.forkBent).toBe(true);
  });
});
