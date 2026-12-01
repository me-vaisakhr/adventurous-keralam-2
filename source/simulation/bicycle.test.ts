import { describe, expect, it } from 'vitest';
import {
  bicycleMass,
  bicycleStopping,
  crashBicycle,
  DEVELOPMENT,
  dynamoDrag,
  hireOwed,
  hitEdge,
  IDLE_BICYCLE,
  lampBrightness,
  newBicycle,
  ROADSTER,
  steepestClimb,
  stepBicycle,
  type Bicycle,
  type BicycleControls,
  type BicycleEvent,
  type BicycleWorld,
} from './bicycle.js';
import { TYRE_GROUND } from './tyre.js';

const TAR: BicycleWorld = { ground: () => 'tar', grade: 0, wetness: 0 };
const RIDE: BicycleControls = {
  ...IDLE_BICYCLE,
  riding: 'ridden',
  cadence: 60,
};
const never = () => 0.99;
/** Rolled off its stand, ready to ride. */
const offStand = (): Bicycle => ({ ...newBicycle(), standDown: false });
const always = () => 0;

const run = (
  start: Bicycle,
  controls: BicycleControls,
  seconds: number,
  world: BicycleWorld = TAR,
  random = never,
) => {
  let bike = start;
  const events: BicycleEvent[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    const step = stepBicycle(bike, controls, world, 1 / 60, random);
    bike = step.bike;
    events.push(...step.events);
  }
  return { bike, events };
};

describe('bicycle', () => {
  it('pedalled at 60 a minute on flat tar it runs at about 20 km/h, cranks and wheels in step; stopped pedalling it ticks and slows; the rider puts a foot down', () => {
    expect(DEVELOPMENT).toBeGreaterThan(5.3);
    expect(DEVELOPMENT).toBeLessThan(5.6);
    const { bike, events } = run(offStand(), RIDE, 30);
    expect(bike.speed * 3.6).toBeGreaterThan(18);
    expect(bike.speed * 3.6).toBeLessThan(21);
    expect(bike.standDown).toBe(false);
    // The wheel turns 44/18 times for each crank turn.
    const before = { crank: bike.crank, rear: bike.rear };
    const later = run(bike, RIDE, 5).bike;
    expect(
      (later.rear - before.rear) / (later.crank - before.crank),
    ).toBeCloseTo(ROADSTER.chainwheel / ROADSTER.sprocket, 1);
    expect(events.some((event) => event.kind === 'tick')).toBe(false);
    const coasting = run(later, { ...RIDE, cadence: 0 }, 60);
    expect(coasting.events.some((event) => event.kind === 'tick')).toBe(true);
    expect(coasting.bike.speed).toBeLessThan(0.3);
    expect(coasting.bike.fallen).toBe(false);
    expect(coasting.bike.lean).toBeCloseTo(0.14, 1);
  });

  it('let go, it runs upright in its stable band of speed, and slower it wobbles over and falls', () => {
    const fallsAfter = (speed: number) => {
      let bike: Bicycle = {
        ...newBicycle(),
        standDown: false,
        speed,
        lean: 0.02,
      };
      for (let t = 0; t < 20; t += 1 / 60) {
        bike = stepBicycle(
          bike,
          { ...IDLE_BICYCLE, riding: 'let-go' },
          TAR,
          1 / 60,
        ).bike;
        if (bike.fallen) return t;
      }
      return 20;
    };
    expect(fallsAfter(1.5)).toBeLessThan(3);
    expect(fallsAfter(5.5)).toBeGreaterThan(fallsAfter(1.5) + 1);
  });

  it('rod brakes stop it from 20 km/h in a few metres dry, much further wet', () => {
    const dry = bicycleStopping(20 / 3.6, 0).metres;
    const wet = bicycleStopping(20 / 3.6, 1).metres;
    expect(dry).toBeGreaterThan(4);
    expect(dry).toBeLessThan(8);
    expect(wet).toBeGreaterThan(dry * 2.5);
    // Hard on the rear lever alone on laterite: it locks and skids.
    const { events } = run(
      { ...newBicycle(), standDown: false, speed: 5 },
      { ...RIDE, cadence: 0, rear: 1 },
      1,
      { ground: () => 'laterite', grade: 0, wetness: 0 },
    );
    expect(events.some((event) => event.kind === 'skid')).toBe(true);
  });

  it('seated it climbs about 8%, standing about 14%; steeper, or two up, the rider pushes it', () => {
    const rolling = TYRE_GROUND.tar.rolling;
    const alone = bicycleMass(newBicycle(), 'ridden');
    expect(steepestClimb(alone, rolling, false)).toBeGreaterThan(0.05);
    expect(steepestClimb(alone, rolling, false)).toBeLessThan(0.1);
    expect(steepestClimb(alone, rolling, true)).toBeGreaterThan(0.1);
    const twoUp = bicycleMass(
      { ...newBicycle(), passenger: 'carrier' },
      'ridden',
    );
    expect(steepestClimb(twoUp, rolling, true)).toBeLessThan(
      steepestClimb(alone, rolling, true) * 0.7,
    );
    const steep = run(offStand(), RIDE, 10, { ...TAR, grade: 0.2 });
    expect(steep.bike.tooSteep).toBe(true);
    expect(steep.bike.speed).toBeLessThan(ROADSTER.rider.walk * 1.05);
    const climb = run(offStand(), RIDE, 10, { ...TAR, grade: 0.11 });
    expect(climb.bike.standing).toBe(true);
  });

  it('pulling away hard the rider stands on the pedals, and sits once it is going; pedalling easy they stay seated', () => {
    const launch = run(offStand(), RIDE, 0.5);
    expect(launch.bike.standing).toBe(true);
    const going = run(launch.bike, RIDE, 6);
    expect(going.bike.speed).toBeGreaterThan(DEVELOPMENT * 0.4);
    expect(going.bike.standing).toBe(false);
    const easy = run(offStand(), { ...RIDE, cadence: 40 }, 0.5);
    expect(easy.bike.standing).toBe(false);
  });

  it('on its stand, pedalling spins the rear wheel in the air and it goes nowhere', () => {
    const { bike, events } = run(
      newBicycle(),
      { ...IDLE_BICYCLE, riding: 'ridden', cadence: 60 },
      3,
    );
    expect(bike.speed).toBe(0);
    expect(bike.rearSpin).toBeGreaterThan(10);
    const after = run(bike, IDLE_BICYCLE, 2);
    expect(after.bike.rearSpin).toBeGreaterThan(0);
    expect(after.bike.rearSpin).toBeLessThan(bike.rearSpin);
    expect(after.events.some((event) => event.kind === 'tick')).toBe(true);
    expect(events.length).toBeGreaterThanOrEqual(0);
  });

  it('chain off, the cranks spin free and it coasts; flat, it rides slow on the rim and dents it', () => {
    const riding = run(offStand(), RIDE, 20).bike;
    const off = run({ ...riding, chainOn: false }, RIDE, 10).bike;
    expect(off.speed).toBeLessThan(riding.speed - 1);
    const flat = run(
      {
        ...offStand(),
        tyres: {
          front: { kPa: 280, leak: 'none' },
          rear: { kPa: 0, leak: 'pinch' },
        },
      },
      { ...RIDE, cadence: 90 },
      30,
    );
    const pumped = run(offStand(), { ...RIDE, cadence: 90 }, 30);
    expect(flat.bike.speed).toBeLessThan(pumped.bike.speed - 1);
    expect(flat.bike.runout.rear).toBeGreaterThan(0);
    expect(flat.events.some((event) => event.kind === 'rim')).toBe(true);
  });

  it('a pothole two up pinches the rear tyre and may break a spoke; a worn chain jumps off; a crash buckles the wheel, harder bends the fork', () => {
    const twoUp: Bicycle = {
      ...newBicycle(),
      standDown: false,
      speed: 5,
      passenger: 'carrier',
      chainWear: 0.6,
    };
    const hit = hitEdge(twoUp, 'ridden', 0.12, always);
    expect(hit.pinched).toContain('rear');
    expect(hit.spoke).toBe(true);
    expect(hit.bike.runout.rear).toBeGreaterThan(0);
    expect(hit.chainOff).toBe(true);
    const soft = crashBicycle({ ...twoUp, speed: 5 });
    expect(soft.fell).toBe(true);
    expect(soft.buckled).toBe(true);
    expect(soft.forkBent).toBe(false);
    // crash.ts: both on it thrown over the bars, hurt.
    expect(soft.bike.thrown).toEqual([true, true]);
    expect(soft.bike.injuries[0]).not.toBe('none');
    expect(crashBicycle({ ...twoUp, speed: 7 }).forkBent).toBe(true);
    expect(crashBicycle({ ...twoUp, speed: 1.5 }).fell).toBe(false);
    // Buckled, the wheel rubs the fork and brake: it can only be walked.
    const walked = run(soft.bike, { ...RIDE, riding: 'pushed' }, 5);
    expect(walked.bike.speed).toBeLessThanOrEqual(0.41);
  });

  it('the dynamo lamp brightens with speed and drags; a loose cotter knocks and the crank comes off; hire is by the hour', () => {
    expect(lampBrightness(1)).toBeLessThan(0.05);
    expect(lampBrightness(5)).toBe(1);
    expect(dynamoDrag(5) * 5).toBeGreaterThan(8);
    const lit = run(offStand(), { ...RIDE, dynamo: true }, 30).bike;
    expect(lit.lamp).toBeGreaterThan(0.9);
    const loose = run({ ...offStand(), cotterLoose: 0 }, RIDE, 400);
    expect(loose.events.some((event) => event.kind === 'knock')).toBe(true);
    expect(loose.bike.crankOff).toBe(true);
    expect(hireOwed(0)).toBe(0);
    expect(hireOwed(1800)).toBe(ROADSTER.hire);
    expect(hireOwed(5400)).toBe(ROADSTER.hire * 2);
  });

  it('a child half pedalling through the frame goes slower, the bicycle leaned', () => {
    const child = run(
      offStand(),
      { ...RIDE, riding: 'half-pedal', cadence: 60 },
      20,
      {
        ...TAR,
        grade: 0.03,
      },
    );
    const grown = run(offStand(), RIDE, 20, { ...TAR, grade: 0.03 });
    expect(child.bike.speed).toBeLessThan(grown.bike.speed);
    expect(child.bike.lean).toBeGreaterThan(0.15);
  });

  it('a worn-out chain stood on up a climb snaps: the pedals go slack and it can only coast or be pushed', () => {
    const worn: Bicycle = { ...offStand(), chainWear: 0.95 };
    const { bike, events } = run(
      worn,
      RIDE,
      20,
      { ...TAR, grade: 0.11 },
      always,
    );
    expect(events.some((event) => event.kind === 'snap')).toBe(true);
    expect(bike.chainBroken).toBe(true);
    const after = run(bike, RIDE, 5, TAR).bike;
    expect(after.speed).toBeLessThan(0.5);
  });

  it('without its chain the pedals drive nothing: from rest it stays put, rolling it coasts to a stop, never backwards', () => {
    for (const patch of [{ chainOn: false }, { chainBroken: true }]) {
      const still = run({ ...offStand(), ...patch }, RIDE, 10).bike;
      expect(still.speed).toBe(0);
      expect(still.odometer).toBe(0);
      const coast = run({ ...offStand(), ...patch, speed: 5.5 }, RIDE, 60).bike;
      expect(coast.speed).toBeGreaterThanOrEqual(0);
      expect(coast.speed).toBeLessThan(0.05);
    }
    // Let go on a slope it rolls downhill by itself; ridden, the rider's foot holds it, uphill or down.
    const down = run(
      { ...offStand(), chainOn: false, speed: 0.5 },
      { ...IDLE_BICYCLE, riding: 'let-go' },
      1,
      { ...TAR, grade: -0.08 },
    ).bike;
    expect(down.speed).toBeGreaterThan(0.5);
    const held = run({ ...offStand(), chainOn: false }, RIDE, 5, {
      ...TAR,
      grade: 0.08,
    }).bike;
    expect(held.speed).toBe(0);
  });
});
