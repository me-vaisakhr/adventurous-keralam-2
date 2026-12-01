import { describe, expect, it } from 'vitest';
import {
  collide,
  overturn,
  SEVERITIES,
  type CrashBody,
  type CrashSeat,
  type Severity,
} from './crash.js';

const steady = () => 0.5;
const at = (severity: Severity) => SEVERITIES.indexOf(severity);

/** An open jeep-like body: lamps at the front corners, tail lamps behind, a radiator. */
const BODY: CrashBody = {
  mass: 1300,
  stiffness: { front: 1.2e6, rear: 0.9e6, side: 0.45e6 },
  open: true,
  engine: 'front',
  parts: [
    { id: 'headlamp-left', along: 1.45, across: -0.41, height: 1.0, reach: 0.15, breaks: 2.5 },
    { id: 'headlamp-right', along: 1.45, across: 0.41, height: 1.0, reach: 0.15, breaks: 2.5 },
    { id: 'radiator', along: 1.3, across: 0, height: 0.9, reach: 0.35, breaks: 4.5 },
    { id: 'tail-lamp-left', along: -1.7, across: -0.7, height: 0.85, reach: 0.1, breaks: 2.5 },
  ],
};
const DRIVER: CrashSeat = { along: -0.5, across: 0.45, height: 1.1, facing: 'forward', holding: false };
const BENCH: CrashSeat = { along: -1.1, across: -0.6, height: 1.2, facing: 'across', holding: false };
const headOn = (kmh: number, body: CrashBody = BODY) =>
  collide(
    body,
    { speed: kmh / 3.6, along: 1.6, across: 0, height: 0.7, into: { along: -1, across: 0 }, with: 'wall', width: 3, tall: true },
    [DRIVER, BENCH],
    steady,
  );

describe('collisions, for any vehicle', () => {
  it('a 30 km/h hit on a wall stops it within a few tenths of a metre at tens of g, breaks the front and hurts those aboard', () => {
    const hit = headOn(30);
    expect(hit.deltaV).toBeGreaterThan(8.3);
    expect(hit.crush).toBeGreaterThan(0.15);
    expect(hit.crush).toBeLessThan(0.5);
    expect(hit.peakG).toBeGreaterThan(15);
    expect(hit.peakG).toBeLessThan(45);
    expect(hit.broken).toEqual(expect.arrayContaining(['headlamp-left', 'headlamp-right', 'radiator']));
    expect(hit.broken).not.toContain('tail-lamp-left');
    expect(at(hit.occupants[0]?.severity ?? 'none')).toBeGreaterThanOrEqual(at('hurt'));
    expect(hit.stalls).toBe(true);
    // The nose dips.
    expect(hit.lurch.pitch).toBeLessThan(0);
  });

  it('a tree trunk met at one corner breaks that headlamp, not the other', () => {
    const tree = collide(
      BODY,
      { speed: 20 / 3.6, along: 1.6, across: -0.5, height: 0.7, into: { along: -1, across: 0 }, with: 'tree', width: 0.35, tall: true },
      [DRIVER],
      steady,
    );
    expect(tree.broken).toContain('headlamp-left');
    expect(tree.broken).not.toContain('headlamp-right');
  });

  it('a nudge at walking pace breaks nothing and hurts nobody badly', () => {
    const nudge = headOn(4);
    expect(nudge.broken).toEqual([]);
    expect(nudge.stalls).toBe(false);
    for (const occupant of nudge.occupants)
      expect(at(occupant.severity)).toBeLessThanOrEqual(at('bruised'));
  });

  it('on a side bench, facing across, a head-on hit is worse than in a forward seat', () => {
    const hit = headOn(25);
    const [driver, bench] = hit.occupants;
    expect(at(bench?.severity ?? 'none')).toBeGreaterThanOrEqual(at(driver?.severity ?? 'none'));
    expect(bench?.thrown).toBe(true);
  });

  it('an open body throws people out in a hard side blow; a closed one keeps them in', () => {
    const side = (open: boolean) =>
      collide(
        { ...BODY, open },
        { speed: 30 / 3.6, along: 0, across: -0.85, height: 0.8, into: { along: 0, across: 1 }, with: 'vehicle', otherMass: 1300 },
        [DRIVER],
        steady,
      );
    expect(side(true).occupants[0]?.thrown).toBe(true);
    expect(side(false).occupants[0]?.thrown).toBe(false);
  });

  it('holding on to the grab rail takes the edge off', () => {
    const hit = (holding: boolean) =>
      collide(
        BODY,
        { speed: 20 / 3.6, along: 1.6, across: 0, height: 0.7, into: { along: -1, across: 0 }, with: 'wall' },
        [{ ...BENCH, holding }],
        steady,
      ).occupants[0]?.severity ?? 'none';
    expect(at(hit(true))).toBeLessThanOrEqual(at(hit(false)));
  });

  it('hitting a person barely slows the vehicle; another vehicle shares the blow by mass', () => {
    const person = collide(
      BODY,
      { speed: 30 / 3.6, along: 1.6, across: 0, height: 0.7, into: { along: -1, across: 0 }, with: 'person' },
      [DRIVER],
      steady,
    );
    expect(person.deltaV).toBeLessThan(1);
    const bus = collide(
      BODY,
      { speed: 30 / 3.6, along: 1.6, across: 0, height: 0.7, into: { along: -1, across: 0 }, with: 'vehicle', otherMass: 8000 },
      [DRIVER],
      steady,
    );
    const car = collide(
      BODY,
      { speed: 30 / 3.6, along: 1.6, across: 0, height: 0.7, into: { along: -1, across: 0 }, with: 'vehicle', otherMass: 1000 },
      [DRIVER],
      steady,
    );
    expect(bus.deltaV).toBeGreaterThan(car.deltaV);
  });

  it('rolling over, an open body without a roll bar throws everyone out, its side’s parts broken', () => {
    const roll = overturn(BODY, -1, 30 / 3.6, 0.9, [DRIVER, BENCH], steady);
    expect(roll.occupants.every((occupant) => occupant.thrown)).toBe(true);
    expect(roll.occupants.every((occupant) => at(occupant.severity) >= at('badly-hurt'))).toBe(true);
    expect(roll.broken).toContain('tail-lamp-left');
    expect(roll.broken).not.toContain('headlamp-right');
  });
});
