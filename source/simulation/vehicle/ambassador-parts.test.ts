import { describe, expect, it, beforeAll } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from '../contact/rapier.test-support.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorInput,
  type AmbassadorWorld,
  type WheelPlace,
} from './ambassador.js';
import { ambassadorCrashBody } from './ambassador-crash.js';
import { ambassadorEffects } from './ambassador-effects.js';
import {
  BENT,
  breakFromCrash,
  damageRecord,
  powertrainHealth,
  setFluid,
  OIL_OVERFULL,
  setPart,
  wearWithUse,
  type AmbassadorUse,
} from './ambassador-parts.js';
import type { Obstacle } from './obstacles.js';
import {
  AMBASSADOR_MK4,
  AMBASSADOR_MK4_SUSPENSION,
  type AmbassadorGear,
} from './specs/ambassador-mk4.js';
import { RPM } from './units.js';

/**
 * The design's parts and failure table, a row a test, through `stepAmbassador`: the powertrain's side, the crash and
 * the Workshop (Plan 1c, Task 4a), and the body's failures (Task 4b). The windows are measured, with the measurement
 * beside each.
 */

// Its blows resolved by the contact world (contact/world.ts), each world a fresh one.
beforeAll(rapierForTests);
const world = (obstacles: readonly Obstacle[] = []): AmbassadorWorld => ({
  groundAt: () => 'tar',
  wetness: 0,
  rain: 0,
  air: 28,
  obstacles,
  contact: obstacles.length > 0 ? contactForTests('car') : undefined,
});
const FRAME = 1 / 60;
const drive = (
  car: Ambassador,
  input: Partial<AmbassadorInput>,
  seconds: number,
  seen: string[] = [],
  where: AmbassadorWorld = world(),
): Ambassador => {
  let now = car;
  const set = { ...IDLE_INPUT, ...input };
  for (let t = 0; t < seconds; t += FRAME) {
    now = stepAmbassador(now, set, FRAME, where);
    seen.push(...now.events);
  }
  return now;
};
const warm = (car: Ambassador): Ambassador => ({
  ...car,
  power: { ...car.power, coolant: 80 },
});
const started = (car = newAmbassador({ x: 0, z: 0, heading: 0 })): Ambassador =>
  drive(drive(warm(car), { key: 'start' }, 1.5), { key: 'on' }, 2);
const kmh = (car: Ambassador) => car.speed * 3.6;
const rpm = (car: Ambassador) => car.power.engineSpin * RPM;
const AIR = { air: 28, humidity: 0.5 };

/** One frame with a gear request (sent once, as the key press is). */
const shift = (
  car: Ambassador,
  input: Partial<AmbassadorInput>,
  to: AmbassadorGear,
): Ambassador =>
  stepAmbassador(
    car,
    { ...IDLE_INPUT, ...input, shift: { to } },
    FRAME,
    world(),
  );

/** Rolling at `speed` (km/h) in `gear` with the engine turning with the wheels and the automatic clutch engaged. */
const rolling = (
  car: Ambassador,
  speed: number,
  gear: '2' | '3' | '4',
): Ambassador => {
  const wheelSpin = speed / 3.6 / AMBASSADOR_MK4.wheelRadius;
  const ratio =
    AMBASSADOR_MK4.power.gearbox.ratios[gear] * AMBASSADOR_MK4.power.finalDrive;
  return {
    ...car,
    speed: speed / 3.6,
    wheelSpin,
    power: {
      ...car.power,
      gear,
      engineSpin: wheelSpin * ratio,
      auto: { ...car.power.auto, engaged: true },
    },
  };
};

/**
 * Held at `target` km/h by a simple throttle governor for up to `seconds`, frame by frame, until `stop` says so. Returns
 * the car and the time it stopped (or `seconds`).
 */
function hold(
  car: Ambassador,
  target: number,
  seconds: number,
  seen: string[],
  stop: (car: Ambassador, seen: readonly string[]) => boolean,
): { car: Ambassador; at: number } {
  let now = car;
  let throttle = 0.25;
  for (let t = 0; t < seconds; t += FRAME) {
    throttle = Math.min(1, Math.max(0, throttle + (target - kmh(now)) * 0.002));
    now = stepAmbassador(
      now,
      { ...IDLE_INPUT, key: 'on', handbrake: false, throttle },
      FRAME,
      world(),
    );
    seen.push(...now.events);
    if (stop(now, seen)) return { car: now, at: t };
  }
  return { car: now, at: seconds };
}

/** The top speed (km/h) of a 30 s flat-out run up the gears from rest, changing up at 4600 rpm. */
function flatOut(car: Ambassador): number {
  const order = ['1', '2', '3', '4'] as const;
  let gear = 0;
  let now = shift(car, { key: 'on', handbrake: false }, '1');
  let top = 0;
  for (let t = 0; t < 30; t += FRAME) {
    const next = order[gear + 1];
    const change = rpm(now) > 4600 && next !== undefined;
    if (change) gear += 1;
    now = stepAmbassador(
      now,
      {
        ...IDLE_INPUT,
        key: 'on',
        handbrake: false,
        throttle: 1,
        ...(change && next ? { shift: { to: next } } : {}),
      },
      FRAME,
      world(),
    );
    top = Math.max(top, kmh(now));
  }
  return top;
}

const when = (seen: readonly string[], event: string) => seen.indexOf(event);

describe('the Ambassador’s parts at work', () => {
  // Measured: knocking at 56 s, seized at 77 s of 2nd at half throttle; the window is the plan's 300 s.
  it('1. run out of engine oil, it knocks and then seizes, its oil lamp lit', () => {
    const seen: string[] = [];
    let car = setFluid(started(), 'engine-oil', 0);
    car = drive(car, { key: 'on', handbrake: false }, FRAME);
    expect(car.gauges.oilLamp).toBe(true);
    car = shift(car, { key: 'on', handbrake: false }, '1');
    car = drive(car, { key: 'on', handbrake: false, throttle: 0.5 }, 3, seen);
    car = shift(car, { key: 'on', handbrake: false }, '2');
    let seizedAt = Infinity;
    let knockedAt = Infinity;
    for (let t = 0; t < 300 && car.power.phase !== 'seized'; t += FRAME) {
      car = stepAmbassador(
        car,
        { ...IDLE_INPUT, key: 'on', handbrake: false, throttle: 0.5 },
        FRAME,
        world(),
      );
      seen.push(...car.events);
      if (car.events.includes('knocking')) knockedAt = Math.min(knockedAt, t);
      if (car.events.includes('seized')) seizedAt = t;
    }
    expect(knockedAt).toBeLessThan(seizedAt);
    expect(seizedAt).toBeLessThan(300);
    expect(when(seen, 'knocking')).toBeGreaterThanOrEqual(0);
    expect(when(seen, 'seized')).toBeGreaterThan(when(seen, 'knocking'));
    expect(car.power.phase).toBe('seized');
    car = drive(car, { key: 'on' }, 1);
    expect(car.gauges.oilLamp).toBe(true);
  }, 60_000);

  // Measured: boiling at 151 s held at 50 km/h in top; the window is the plan's 600 s.
  it('2. with the fan belt off, it does not charge and boils at 50 km/h, steaming', () => {
    const seen: string[] = [];
    const car = rolling(
      setPart(started(), 'fan-belt', { fitted: false }),
      50,
      '4',
    );
    const first = hold(car, 50, 2, seen, () => false).car;
    expect(first.power.phase).toBe('running');
    expect(first.gauges.chargeLamp).toBe(true);
    const { car: boiled, at } = hold(first, 50, 600, seen, (_, events) =>
      events.includes('boiling'),
    );
    expect(seen).toContain('boiling');
    expect(at).toBeLessThan(600);
    expect(ambassadorEffects(boiled, false, AIR).exhaust.steam).toBeGreaterThan(
      0,
    );
  }, 60_000);

  it('3. with the battery out, it will not start', () => {
    const seen: string[] = [];
    const car = warm(
      setPart(newAmbassador({ x: 0, z: 0, heading: 0 }), 'battery', {
        fitted: false,
      }),
    );
    const after = drive(car, { key: 'start' }, 3, seen);
    expect(seen).not.toContain('caught');
    expect(after.power.phase).toBe('stopped');
  });

  // Measured: 64 km/h against the sound car's 94 km/h after 30 s flat out up the gears.
  it('4. with one HT lead off, it misfires, smokes black and is slower', () => {
    const sound = started();
    const lead = started(
      setPart(newAmbassador({ x: 0, z: 0, heading: 0 }), 'ht-lead-1', {
        fitted: false,
      }),
    );
    expect(lead.power.phase).toBe('running');
    const now = drive(lead, { key: 'on', throttle: 0.2 }, 1);
    expect(now.power.misfire).toBeGreaterThan(0.2);
    expect(ambassadorEffects(now, false, AIR).exhaust.colour).toBe('black');
    const soundTop = flatOut(sound);
    const leadTop = flatOut(lead);
    expect(leadTop).toBeLessThan(soundTop - 5);
  }, 30_000);

  it('5. with the distributor cap off, it cranks and never catches', () => {
    const seen: string[] = [];
    const car = warm(
      setPart(newAmbassador({ x: 0, z: 0, heading: 0 }), 'distributor-cap', {
        fitted: false,
      }),
    );
    drive(car, { key: 'start' }, 3, seen);
    expect(seen).toContain('cranking');
    expect(seen).not.toContain('caught');
  });

  it('9. with the clutch cable broken, a change crunches without Shift', () => {
    const car = shift(
      setPart(started(), 'clutch-cable', { fitted: false }),
      { key: 'on', handbrake: false },
      '1',
    );
    expect(car.events).toContain('crunch');
    expect(car.power.gear).toBe('N');
  });

  // Measured: the worn plate lets the engine run 2000 rpm over the wheels after 3 s; a new one, none.
  it('10. with the clutch plate worn, flat out in 4th the engine runs away from the wheels', () => {
    const slip = (plate: number): number => {
      const car = rolling(
        setPart(started(), 'clutch-plate', { condition: plate }),
        60,
        '4',
      );
      const after = drive(car, { key: 'on', handbrake: false, throttle: 1 }, 3);
      const locked =
        after.wheelSpin *
        AMBASSADOR_MK4.power.gearbox.ratios['4'] *
        AMBASSADOR_MK4.power.finalDrive *
        RPM;
      return rpm(after) - locked;
    };
    const worn = slip(0.2);
    const sound = slip(1);
    expect(worn).toBeGreaterThan(300);
    expect(Math.abs(sound)).toBeLessThan(50);
  });

  it('11. with the prop shaft gone, it does not move in gear and says so', () => {
    const seen: string[] = [];
    let car = shift(
      setPart(started(), 'prop-shaft', { fitted: false }),
      { key: 'on', handbrake: false },
      '1',
    );
    car = drive(car, { key: 'on', handbrake: false, throttle: 1 }, 3, seen);
    expect(Math.abs(kmh(car))).toBeLessThan(0.5);
    expect(seen).toContain('no-drive');
    expect(car.power.phase).toBe('running');
  });

  // Measured: whining within the first second, seized at 600 s of turning in gear (powertrain.ts's GEARBOX.seizeAfter);
  // the window is the plan's 900 s.
  it('12. run without gearbox oil, it whines, seizes and stops on locked rear wheels', () => {
    const seen: string[] = [];
    const car = rolling(setFluid(started(), 'gearbox-oil', 0), 50, '4');
    const early: string[] = [];
    hold(car, 50, 1, early, () => false);
    expect(early).toContain('gearbox-whine');
    const { car: seized, at } = hold(
      car,
      50,
      900,
      seen,
      (now) => now.power.gearboxSeized,
    );
    expect(at).toBeLessThan(900);
    expect(when(seen, 'gearbox-whine')).toBeGreaterThanOrEqual(0);
    expect(when(seen, 'gearbox-seized')).toBeGreaterThan(
      when(seen, 'gearbox-whine'),
    );
    const stopped = drive(
      seized,
      { key: 'on', handbrake: false, throttle: 0.3 },
      5,
    );
    expect(Math.abs(stopped.speed)).toBeLessThan(0.1);
    expect(stopped.wheelSpin).toBe(0);
  }, 120_000);

  it('20. a 30 km/h wall breaks the headlamps and holes the radiator, which then drains', () => {
    const wall = world([
      { kind: 'wall', box: { minX: 5, maxX: 6, minZ: -5, maxZ: 5 } },
    ]);
    let car = rolling(started(), 30, '2');
    car = drive(car, { key: 'on', handbrake: false }, 1.5, [], wall);
    expect(car.crashes).toBeGreaterThanOrEqual(1);
    expect(car.damage.headlamps).toBe(true);
    expect(
      car.parts['headlamp-left'].fitted && car.parts['headlamp-right'].fitted,
    ).toBe(false);
    expect(car.damage.front).toBeGreaterThan(0);
    expect(car.damage.radiatorLeak).toBeGreaterThan(0);
    // Running again (backed off the wall in neutral), the water drains away.
    car = drive({ ...car, x: 0 }, { key: 'start' }, 1.5);
    const water = car.power.water;
    car = drive(car, { key: 'on' }, 10);
    expect(car.power.water).toBeLessThan(water - 0.1);
  });

  it('21. the Workshop takes a wheel off and puts it back with its nuts', () => {
    const car = newAmbassador({ x: 0, z: 0, heading: 0 });
    const loose = setPart(car, 'wheel-nuts-front-left', { condition: 0.1 });
    const off = setPart(loose, 'wheel-front-left', { fitted: false });
    expect(off.parts['wheel-front-left'].fitted).toBe(false);
    const back = setPart(off, 'wheel-front-left', { fitted: true });
    expect(back.parts['wheel-front-left']).toEqual({
      fitted: true,
      condition: 1,
    });
    expect(back.parts['wheel-nuts-front-left']).toEqual({
      fitted: true,
      condition: 1,
    });
    // The car it came from is untouched.
    expect(car.parts['wheel-front-left'].fitted).toBe(true);
    // The oils and the brake fluid stop at full; engine oil can be overfilled, up to OIL_OVERFULL.
    expect(setFluid(car, 'brake-fluid', 2).fluids['brake-fluid']).toBe(1);
    expect(setFluid(car, 'engine-oil', 2).fluids['engine-oil']).toBe(
      OIL_OVERFULL,
    );
  });
});

describe('the Ambassador’s parts: health, wear and crashes', () => {
  const car = newAmbassador({ x: 0, z: 0, heading: 0 });
  const idle: AmbassadorUse = {
    brakingFront: 0,
    brakingRear: 0,
    slip: 0,
    metres: 0,
    seconds: 0,
    running: false,
  };

  it('is sound when every part is fitted and new', () => {
    const health = powertrainHealth(car);
    expect(health.firing).toBe(1);
    expect(health.radiatorLeak).toBe(0);
    expect(health.battery && health.spark && health.driveline).toBe(true);
  });

  it('fires three quarters with worn plugs, none with no plugs', () => {
    const worn = setPart(car, 'spark-plugs', { condition: 0.1 });
    expect(powertrainHealth(worn).firing).toBeCloseTo(0.75);
    const none = setPart(car, 'spark-plugs', { fitted: false });
    expect(powertrainHealth(none).firing).toBe(0);
  });

  it('works loose wheel nuts looser with distance until the wheel comes off', () => {
    let now = setPart(car, 'wheel-nuts-front-left', { condition: 0.25 });
    const seen: string[] = [];
    let metres = 0;
    while (now.parts['wheel-front-left'].fitted && metres < 2000) {
      const worn = wearWithUse(now, { ...idle, metres: 10, seconds: 1 });
      now = { ...now, parts: worn.parts };
      seen.push(...worn.events);
      metres += 10;
    }
    expect(seen).toContain('wheel-wobble');
    expect(seen).toContain('wheel-off');
    // 0.25 at 1/3300 a metre: 825 m.
    expect(metres).toBeGreaterThan(800);
    expect(metres).toBeLessThan(850);
    // Tight nuts do not loosen.
    expect(wearWithUse(car, { ...idle, metres: 1000 }).parts).toBe(car.parts);
  });

  // 4000 MJ a shoe per end (WEAR in ambassador-parts.ts): 400 MJ takes a tenth.
  it('wears each end’s shoes by that end’s own braking, and grinds them thin', () => {
    const front = wearWithUse(car, { ...idle, brakingFront: 400e6 });
    expect(front.parts['brake-shoes-front'].condition).toBeCloseTo(0.9, 6);
    expect(front.parts['brake-shoes-rear']).toBe(car.parts['brake-shoes-rear']);
    const rear = wearWithUse(car, { ...idle, brakingRear: 800e6 });
    expect(rear.parts['brake-shoes-rear'].condition).toBeCloseTo(0.8, 6);
    expect(rear.parts['brake-shoes-front']).toBe(
      car.parts['brake-shoes-front'],
    );
    const thin = setPart(car, 'brake-shoes-rear', { condition: 0.1 });
    const worn = wearWithUse(thin, { ...idle, brakingRear: 400e6 });
    expect(worn.parts['brake-shoes-rear'].condition).toBeCloseTo(0, 6);
    expect(worn.events).toContain('grinding');
    expect(front.events).not.toContain('grinding');
  });

  // A stop from 60 km/h is about 0.17 MJ: a shoe lasts tens of thousands of such stops.
  it('wears shoes only a little in a hard stop from 60 km/h', () => {
    let now = coasting(started(), 60);
    for (let t = 0; t < 8; t += FRAME)
      now = stepAmbassador(
        now,
        { ...IDLE_INPUT, key: 'on', handbrake: false, brake: 1 },
        FRAME,
        world(),
      );
    const wear = (id: 'brake-shoes-front' | 'brake-shoes-rear') =>
      1 - now.parts[id].condition;
    expect(wear('brake-shoes-front')).toBeGreaterThan(0);
    expect(wear('brake-shoes-front')).toBeLessThan(1e-4);
    // The rear wheels lock and skid: that energy goes into the tyres, not the drums.
    expect(wear('brake-shoes-rear')).toBeLessThan(
      wear('brake-shoes-front') / 5,
    );
  });

  // 2000 MJ a plate (WEAR): 200 MJ of slip takes a tenth.
  it('wears the clutch plate by slip and burns oil running', () => {
    const worn = wearWithUse(car, {
      ...idle,
      slip: 200e6,
      running: true,
      seconds: 3600,
    });
    expect(worn.parts['clutch-plate'].condition).toBeCloseTo(0.9, 6);
    expect(worn.fluids['engine-oil']).toBeCloseTo(0.998);
    // A start's 20 kJ is a hundred-thousandth of a plate.
    expect(
      1 -
        wearWithUse(car, { ...idle, slip: 20e3 }).parts['clutch-plate']
          .condition,
    ).toBeCloseTo(1e-5, 8);
  });

  it('breaks what crash.ts breaks, and records it', () => {
    const parts = breakFromCrash(
      car,
      ['headlamp-left', 'radiator', 'wheel-front-right', 'fuel-filler'],
      4,
    );
    expect(parts['headlamp-left'].fitted).toBe(false);
    expect(parts.radiator.condition).toBeCloseTo(0.4);
    expect(parts['wheel-front-right']).toEqual({
      fitted: true,
      condition: BENT,
    });
    expect(parts['fuel-cap'].fitted).toBe(false);
    const record = damageRecord(
      { ...car, parts },
      { end: 'front', deltaV: 12 },
    );
    expect(record.headlamps).toBe(true);
    expect(record.tailLamps).toBe(false);
    expect(record.radiatorLeak).toBeCloseTo(3.6);
    expect(record.front).toBe(1);
    expect(record.rear).toBe(0);
  });
});

/** Coasting at `speed` (km/h) in neutral, the engine idling: no engine braking, only the brakes and the road. */
const coasting = (car: Ambassador, speed: number): Ambassador => ({
  ...car,
  speed: speed / 3.6,
  wheelSpin: speed / 3.6 / AMBASSADOR_MK4.wheelRadius,
  power: { ...car.power, gear: 'N' },
});
/** A corner's height on its springs (m): heave, pitch and roll at its place. */
const cornerHeight = (car: Ambassador, place: WheelPlace): number => {
  const corner = AMBASSADOR_MK4_SUSPENSION.corners[place];
  const s = car.suspension;
  return s.heave + corner.along * s.pitch + corner.across * s.roll;
};
const parked = (car = newAmbassador({ x: 0, z: 0, heading: 0 })) =>
  drive(car, {}, 3);
const raining = (rain: number): AmbassadorWorld => ({ ...world(), rain });

describe('the Ambassador’s body fails as in life', () => {
  // Measured: 60 s of key-on with the headlamps switched on draws 0.200 A·h with the fuse in, 0.050 with it
  // blown (as with the lamps off), 0.125 with one headlamp broken.
  it('6. with the lamps fuse blown, the headlamps draw nothing', () => {
    const drawn = (car: Ambassador, headlamps: boolean): number => {
      const after = drive(car, { key: 'on', loads: { headlamps } }, 60);
      return car.power.charge - after.power.charge;
    };
    const car = newAmbassador({ x: 0, z: 0, heading: 0 });
    const blown = setPart(car, 'fuse-lamps', { fitted: false });
    const lit = drawn(car, true);
    const fuseOut = drawn(blown, true);
    expect(fuseOut).toBeLessThan(lit * 0.5);
    expect(fuseOut).toBeCloseTo(drawn(car, false), 6);
    // One headlamp broken: half their current.
    const one = drawn(setPart(car, 'headlamp-left', { fitted: false }), true);
    expect(one - fuseOut).toBeCloseTo((lit - fuseOut) / 2, 4);
  });

  // Measured: from 50 km/h a second of full brake takes 0.26 m/s off without fluid (7.3 with), the
  // handbrake 3.1.
  it('7. with the brake fluid gone, the pedal barely slows it; the handbrake still does', () => {
    const fast = coasting(started(), 50);
    const slowed = (car: Ambassador, input: Partial<AmbassadorInput>) =>
      car.speed -
      drive(car, { key: 'on', handbrake: false, ...input }, 1).speed;
    const dry = setFluid(fast, 'brake-fluid', 0);
    const pedal = slowed(dry, { brake: 1 });
    const hand = slowed(dry, { handbrake: true });
    const sound = slowed(fast, { brake: 1 });
    expect(pedal).toBeLessThan(1);
    expect(hand).toBeGreaterThan(1.5);
    expect(sound).toBeGreaterThan(5);
  });

  // Measured: from 60 km/h to a stop takes 3.9 s on worn shoes against 2.3 s on new.
  it('8. on worn brake shoes it stops later, grinding', () => {
    const stop = (car: Ambassador, seen: string[]): number => {
      let now = coasting(car, 60);
      let t = 0;
      while (now.speed > 0.1 && t < 20) {
        now = stepAmbassador(
          now,
          { ...IDLE_INPUT, key: 'on', handbrake: false, brake: 1 },
          FRAME,
          world(),
        );
        seen.push(...now.events);
        t += FRAME;
      }
      return t;
    };
    const seen: string[] = [];
    const worn = stop(
      setPart(
        setPart(started(), 'brake-shoes-front', { condition: 0.05 }),
        'brake-shoes-rear',
        { condition: 0.05 },
      ),
      seen,
    );
    const fresh = stop(started(), []);
    expect(worn).toBeGreaterThan(fresh + 0.3);
    expect(seen).toContain('grinding');
  });

  // Measured: the wheel came off after 825 m at 30 km/h; afterwards the corner sat 0.12 m lower and it turned 0.78 rad
  // left in 3 s where the sound car turned none.
  it('13. with a wheel’s nuts loose it wobbles, the wheel comes off, that corner drops and it pulls to its side', () => {
    const seen: string[] = [];
    const loose = rolling(
      setPart(started(), 'wheel-nuts-front-left', { condition: 0.25 }),
      30,
      '2',
    );
    const { car: off } = hold(loose, 30, 300, seen, (now) =>
      now.events.includes('wheel-off'),
    );
    expect(when(seen, 'wheel-wobble')).toBeGreaterThanOrEqual(0);
    expect(when(seen, 'wheel-off')).toBeGreaterThan(when(seen, 'wheel-wobble'));
    expect(off.odometer - loose.odometer).toBeLessThan(1200);
    const after = hold(off, 30, 3, [], () => false).car;
    const sound = hold(rolling(started(), 30, '2'), 30, 3, [], () => false).car;
    const drop =
      cornerHeight(sound, 'front-left') - cornerHeight(after, 'front-left');
    const turned = after.heading - off.heading;
    expect(drop).toBeGreaterThan(0.05);
    expect(turned).toBeGreaterThan(0.3);
    expect(Math.abs(sound.heading)).toBeLessThan(0.01);
  }, 60_000);

  // Measured: the broken corner sits 0.069 m lower at rest.
  it('14. with a spring broken, that corner sits lower at rest', () => {
    const broken = parked(
      setPart(newAmbassador({ x: 0, z: 0, heading: 0 }), 'spring-rear-right', {
        condition: 0.25,
      }),
    );
    const sound = parked();
    const drop =
      cornerHeight(sound, 'rear-right') - cornerHeight(broken, 'rear-right');
    expect(drop).toBeGreaterThan(0.02);
    // Toward the rear right: nose up, right side down.
    expect(broken.suspension.pitch).toBeGreaterThan(sound.suspension.pitch);
    expect(broken.suspension.roll).toBeLessThan(sound.suspension.roll);
  });

  // Measured: 2 s after the same kick the damperless body still swings 0.044 m, the sound one 0.0005 m.
  it('15. with the dampers gone, it keeps bouncing after a bump', () => {
    const kicked = (car: Ambassador): Ambassador => ({
      ...car,
      suspension: { ...car.suspension, heaveV: 0.3 },
    });
    const swing = (car: Ambassador): number => {
      let now = drive(kicked(car), {}, 2);
      let low = Infinity;
      let high = -Infinity;
      for (let t = 0; t < 1; t += FRAME) {
        now = drive(now, {}, FRAME);
        low = Math.min(low, now.suspension.heave);
        high = Math.max(high, now.suspension.heave);
      }
      return high - low;
    };
    let gone = newAmbassador({ x: 0, z: 0, heading: 0 });
    for (const place of [
      'damper-front-left',
      'damper-front-right',
      'damper-rear-left',
      'damper-rear-right',
    ] as const)
      gone = setPart(gone, place, { fitted: false });
    const bouncing = swing(gone);
    const settled = swing(newAmbassador({ x: 0, z: 0, heading: 0 }));
    expect(bouncing).toBeGreaterThan(0.01);
    expect(settled).toBeLessThan(0.002);
  });

  // Measured: full lock at 10 m/s turns it at 0 rad/s with the linkage gone, 0.80 with it.
  it('16. with the steering linkage gone, the wheel turns nothing', () => {
    const turning = (car: Ambassador): number =>
      drive(rolling(car, 36, '3'), { key: 'on', handbrake: false, steer: 1 }, 1)
        .yawRate;
    const gone = turning(
      setPart(started(), 'steering-linkage', { fitted: false }),
    );
    const sound = turning(started());
    expect(Math.abs(gone)).toBeLessThan(0.05);
    expect(sound).toBeGreaterThan(0.5);
  });

  it('17. without the silencer, the exhaust is loud', () => {
    const car = drive(started(), { key: 'on' }, FRAME);
    expect(ambassadorEffects(car, false, AIR).exhaust.loud).toBe(false);
    const bare = setPart(car, 'silencer', { fitted: false });
    expect(ambassadorEffects(bare, false, AIR).exhaust.loud).toBe(true);
  });

  // Measured: 0.050 L of water in the tank after an hour of rain with the cap lost.
  it('18. with the fuel cap lost, the filler stands open and rain gets in', () => {
    let car = setPart(newAmbassador({ x: 0, z: 0, heading: 0 }), 'fuel-cap', {
      fitted: false,
    });
    let open = true;
    for (let t = 0; t < 3600; t += 0.1) {
      car = stepAmbassador(car, IDLE_INPUT, 0.1, raining(1));
      open &&= car.power.tank.capOpen;
    }
    expect(open).toBe(true);
    expect(car.power.tank.load.water).toBeGreaterThan(0.04);
    const shut = drive(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      {},
      60,
      [],
      raining(1),
    );
    expect(shut.power.tank.load.water).toBe(0);
  }, 60_000);

  it('19. with a door missing, it rains inside and the body is open in a crash', () => {
    const car = newAmbassador({ x: 0, z: 0, heading: 0 });
    const doorless = setPart(car, 'door-front-left', { fitted: false });
    expect(
      ambassadorEffects(doorless, false, { ...AIR, rain: 0.5 }).rainInside,
    ).toBe(true);
    expect(ambassadorEffects(doorless, false, AIR).rainInside).toBe(false);
    expect(
      ambassadorEffects(car, false, { ...AIR, rain: 0.5 }).rainInside,
    ).toBe(false);
    expect(ambassadorCrashBody(doorless, 1200).open).toBe(true);
    expect(ambassadorCrashBody(car, 1200).open).toBe(false);
  });

  // Measured: 100 kg in the boot pitches it 0.019 rad nose up and sags it 0.013 m.
  it('22. a load in the boot lowers the tail and sags the body', () => {
    const empty = parked();
    const loaded = drive(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      { bootLoad: 100 },
      3,
    );
    expect(loaded.suspension.pitch).toBeGreaterThan(
      empty.suspension.pitch + 0.003,
    );
    expect(loaded.suspension.heave).toBeLessThan(
      empty.suspension.heave - 0.005,
    );
  });
});

describe('the Ambassador’s parts: what the stepping reads from them', () => {
  // One frame at 4 m/s with the wheel at `steer`: the yaw rate (rad/s) is what the steering's pulls and lock turn it by.
  // A third of a second's yaw at 4 m/s: the tyres' slip and the body's yaw inertia take a moment to build the turn.
  const yawAt = (car: Ambassador, steer = 0): number => {
    let now: Ambassador = {
      ...car,
      speed: 4,
      wheelSpin: 4 / AMBASSADOR_MK4.wheelRadius,
    };
    for (let k = 0; k < 20; k += 1)
      now = stepAmbassador(
        now,
        { ...IDLE_INPUT, key: 'on', handbrake: false, steer },
        FRAME,
        world(),
      );
    return now.yawRate;
  };

  it('pulls on a bent wheel until a Workshop repair or a refit straightens it', () => {
    const bent = setPart(started(), 'wheel-front-left', { condition: BENT });
    expect(yawAt(bent)).toBeGreaterThan(0.02);
    const mended = setPart(bent, 'wheel-front-left', { condition: 1 });
    expect(yawAt(mended)).toBeCloseTo(0, 5);
    // Off and fitted back, it is a new wheel: no pull but its own.
    const refit = setPart(
      setPart(bent, 'wheel-front-left', { fitted: false }),
      'wheel-front-left',
      { fitted: true, condition: 1 },
    );
    expect(yawAt(refit)).toBeCloseTo(0, 5);
  });

  it('does not count a missing wheel or linkage as bent', () => {
    const none = setPart(started(), 'steering-linkage', { fitted: false });
    expect(yawAt(none, 1)).toBeCloseTo(0, 5);
  });

  // With the rear-left wheel off, flat out in 1st for 3 s the car stays under 1 m/s (the wheel spins free); sound, it
  // is over 3 m/s.
  it('gives no drive with a rear wheel off: the free hub takes the torque', () => {
    const flat = (car: Ambassador): Ambassador =>
      drive(
        shift(car, { key: 'on', handbrake: false }, '1'),
        { key: 'on', handbrake: false, throttle: 1 },
        3,
      );
    const off = flat(setPart(started(), 'wheel-rear-left', { fitted: false }));
    expect(off.power.phase).toBe('running');
    expect(Math.abs(off.speed)).toBeLessThan(1);
    expect(flat(started()).speed).toBeGreaterThan(3);
  });

  it('gives no drive with a half-shaft removed, and says so', () => {
    const seen: string[] = [];
    let car = shift(
      setPart(started(), 'half-shaft-left', { fitted: false }),
      { key: 'on', handbrake: false },
      '1',
    );
    car = drive(car, { key: 'on', handbrake: false, throttle: 1 }, 3, seen);
    expect(Math.abs(kmh(car))).toBeLessThan(0.5);
    expect(seen).toContain('no-drive');
    expect(car.power.phase).toBe('running');
  });

  // The horn draws 5 A (0.083 A·h a minute) and the wipers and the indicators 3 A each (specs/ambassador-mk4.ts).
  const charged = (car: Ambassador, loads: AmbassadorInput['loads']): number =>
    car.power.charge - drive(car, { key: 'on', loads }, 60).power.charge;

  it('draws nothing for the horn once its fuse is blown', () => {
    const car = newAmbassador({ x: 0, z: 0, heading: 0 });
    const blown = setPart(car, 'fuse-horn', { fitted: false });
    const idleDraw = charged(car, {});
    expect(charged(car, { horn: true })).toBeGreaterThan(idleDraw + 0.05);
    expect(charged(blown, { horn: true })).toBeCloseTo(idleDraw, 6);
  });

  it('draws nothing for the wipers and the indicators once the wipers fuse is blown', () => {
    const car = newAmbassador({ x: 0, z: 0, heading: 0 });
    const blown = setPart(car, 'fuse-wipers', { fitted: false });
    const idleDraw = charged(car, {});
    for (const loads of [{ wipers: true }, { indicators: true }] as const) {
      expect(charged(car, loads)).toBeGreaterThan(idleDraw + 0.03);
      expect(charged(blown, loads)).toBeCloseTo(idleDraw, 6);
    }
  });

  it('shakes the body more on worn engine mounts', () => {
    const sound = drive(started(), { key: 'on' }, 1);
    const worn = setPart(sound, 'engine-mounts', { condition: 0.3 });
    const soundShake = ambassadorEffects(sound, false, AIR).shake.amplitude;
    const wornShake = ambassadorEffects(worn, false, AIR).shake.amplitude;
    expect(sound.power.phase).toBe('running');
    expect(wornShake).toBeGreaterThan(soundShake * 1.2);
  });
});
