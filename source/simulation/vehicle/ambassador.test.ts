import { describe, expect, it, beforeAll } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from '../contact/rapier.test-support.js';
import type { Obstacle } from './obstacles.js';
import { GRAVITY } from '../plants.js';
import {
  IDLE_INPUT,
  WHEELS,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorInput,
  type AmbassadorWorld,
} from './ambassador.js';
import { ambassadorEffects } from './ambassador-effects.js';
import { placeOnGround } from './ambassador-ground.js';
import { BENT, setPart } from './ambassador-parts.js';
import {
  AMBASSADOR_MK4,
  AMBASSADOR_MK4_HANDLING,
  type AmbassadorPart,
} from './specs/ambassador-mk4.js';
import { steadySteer } from './kit/single-track.js';
import { RPM, clamp } from './units.js';
import { container, pour } from './fuel.js';
import { GAUGES_AT_REST } from './gauges.js';
import { advanceShakePhase } from './vibration.js';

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
const drive = (
  car: Ambassador,
  input: Partial<AmbassadorInput>,
  seconds: number,
  seen: string[] = [],
  where: AmbassadorWorld = world(),
): Ambassador => {
  let now = car;
  const set = { ...IDLE_INPUT, ...input };
  for (let t = 0; t < seconds; t += 1 / 60) {
    now = stepAmbassador(now, set, 1 / 60, where);
    seen.push(...now.events);
  }
  return now;
};
const warm = (car: Ambassador): Ambassador => ({
  ...car,
  power: { ...car.power, coolant: 80 },
});
const started = (): Ambassador => {
  const car = drive(
    warm(newAmbassador({ x: 0, z: 0, heading: 0 })),
    { key: 'start' },
    1.5,
  );
  return drive(car, { key: 'on' }, 2);
};
const kmh = (car: Ambassador) => car.speed * 3.6;

const rpm = (car: Ambassador) => car.power.engineSpin * RPM;

/** One frame's input with a gear request, then the same without it. */
const shift = (
  car: Ambassador,
  input: Partial<AmbassadorInput>,
  to: AmbassadorInput['shift'],
): Ambassador =>
  stepAmbassador(
    car,
    { ...IDLE_INPUT, ...input, ...(to ? { shift: to } : {}) },
    1 / 60,
    world(),
  );

describe('Ambassador on the vehicle framework', () => {
  it('starts on the key and idles', () => {
    const car = started();
    expect(car.power.phase).toBe('running');
    expect(rpm(car)).toBeGreaterThan(600);
  });

  it('pulls away on the automatic clutch without stalling, and says so', () => {
    const seen: string[] = [];
    let car = started();
    car = shift(car, { key: 'on', handbrake: false }, { to: '1' });
    seen.push(...car.events);
    car = drive(car, { key: 'on', handbrake: false, throttle: 0.4 }, 6, seen);
    expect(car.power.phase).toBe('running');
    expect(kmh(car)).toBeGreaterThan(10);
    expect(seen).toContain('auto-clutch:shift');
    expect(seen).toContain('auto-clutch:pull-away');
  });

  it('crunches a change with Shift held and the clutch up', () => {
    const seen: string[] = [];
    let car = started();
    car = shift(car, { key: 'on', manualClutch: true, clutch: 0 }, { to: '1' });
    seen.push(...car.events);
    expect(seen).toContain('crunch');
    expect(car.power.gear).toBe('N');
  });

  it('stalls when the player drops the clutch in first (Shift held)', () => {
    const seen: string[] = [];
    const car = shift(
      started(),
      { key: 'on', manualClutch: true, clutch: 1 },
      { to: '1' },
    );
    drive(
      car,
      { key: 'on', handbrake: false, manualClutch: true, clutch: 0 },
      2,
      seen,
    );
    expect(seen).toContain('stalled');
  });

  it('reaches about 119 km/h flat out up the gears', () => {
    let car = started();
    let top = 0;
    const order = ['1', '2', '3', '4'] as const;
    let gear = 0;
    car = shift(car, { key: 'on', handbrake: false }, { to: '1' });
    for (let t = 0; t < 90; t += 1 / 60) {
      const next = order[gear + 1];
      const change = rpm(car) > 4600 && next !== undefined;
      if (change) gear += 1;
      car = stepAmbassador(
        car,
        {
          ...IDLE_INPUT,
          key: 'on',
          handbrake: false,
          throttle: 1,
          ...(change && next ? { shift: { to: next } } : {}),
        },
        1 / 60,
        world(),
      );
      top = Math.max(top, kmh(car));
    }
    expect(top).toBeGreaterThan(114);
    expect(top).toBeLessThan(124);
  });

  // Measured 11.8 km/L (2026-10-29): perKwh is per kWh of indicated work, so the closed-throttle pumping loss is
  // counted in the work and not burnt twice. Bound 11–16 (an old Ambassador does about 12–14).
  it('does about 11–16 km/L at a steady 50 km/h in top', () => {
    let car = started();
    car = {
      ...car,
      speed: 50 / 3.6,
      wheelSpin: 50 / 3.6 / AMBASSADOR_MK4.wheelRadius,
    };
    // Put it straight into top, the engine turning with the wheels and the automatic clutch already engaged (as it
    // would be after driving up to speed), so it does not start by slipping.
    car = {
      ...car,
      power: {
        ...car.power,
        gear: '4',
        engineSpin: car.wheelSpin * 4.3,
        auto: { ...car.power.auto, engaged: true },
      },
    };
    // Hold 50 km/h with a simple throttle governor, then measure.
    let throttle = 0.2;
    const before = car.power.tank.load.petrol;
    const from = car.odometer;
    for (let t = 0; t < 300; t += 1 / 60) {
      throttle += (50 - kmh(car)) * 0.002;
      throttle = Math.min(1, Math.max(0, throttle));
      car = stepAmbassador(
        car,
        { ...IDLE_INPUT, key: 'on', handbrake: false, throttle },
        1 / 60,
        world(),
      );
    }
    const km = (car.odometer - from) / 1000;
    const litres = before - car.power.tank.load.petrol;
    expect(km / litres).toBeGreaterThan(11);
    expect(km / litres).toBeLessThan(16);
  });

  it('cannot be driven with nobody in the driver seat', () => {
    let car = started();
    car = shift(
      car,
      { key: 'on', handbrake: false, seats: [false, true, false, false] },
      { to: '1' },
    );
    car = drive(
      car,
      {
        key: 'on',
        handbrake: false,
        throttle: 1,
        seats: [false, true, false, false],
      },
      3,
    );
    expect(car.power.gear).toBe('N');
    expect(kmh(car)).toBeLessThan(0.5);
  });

  it('refuels from a can through the open cap', () => {
    const car = newAmbassador({ x: 0, z: 0, heading: 0 });
    const opened = { ...car.power.tank, capOpen: true };
    const result = pour(
      AMBASSADOR_MK4.power.tank,
      opened,
      container('can10', { petrol: 10, oil: 0, diesel: 0, water: 0 }, true),
      10,
    );
    if (!result.ok) throw new Error(result.why);
    expect(result.tank.load.petrol).toBeCloseTo(
      car.power.tank.load.petrol + 10,
    );
  });

  it('stops against a wall and records the crash', () => {
    const seen: string[] = [];
    const records: NonNullable<Ambassador['crash']>[] = [];
    let car = {
      ...started(),
      speed: 8,
      wheelSpin: 8 / AMBASSADOR_MK4.wheelRadius,
    };
    const wall = world([
      { kind: 'wall', box: { minX: 5, maxX: 6, minZ: -5, maxZ: 5 } },
    ]);
    for (let t = 0; t < 2; t += 1 / 60) {
      car = stepAmbassador(
        car,
        { ...IDLE_INPUT, key: 'on', handbrake: false },
        1 / 60,
        wall,
      );
      seen.push(...car.events);
      if (car.crash) records.push(car.crash);
    }
    expect(seen).toContain('crash');
    expect(car.crashes).toBeGreaterThanOrEqual(1);
    // The record is on the frame it happened, and says what it met and about how fast.
    const first = records[0];
    expect(first?.with).toBe('wall');
    expect(first?.kmh).toBeGreaterThan(20);
    expect(Math.abs(car.speed)).toBeLessThan(1);
  });

  it('says it stalled when a crash cuts the engine', () => {
    const seen: string[] = [];
    const car = {
      ...started(),
      speed: 16,
      wheelSpin: 16 / AMBASSADOR_MK4.wheelRadius,
    };
    const after = drive(
      car,
      { key: 'on', handbrake: false },
      1.5,
      seen,
      world([{ kind: 'wall', box: { minX: 8, maxX: 9, minZ: -5, maxZ: 5 } }]),
    );
    expect(after.crashes).toBeGreaterThanOrEqual(1);
    expect(seen).toContain('stalled');
  });

  it('stays stopped after a crash stalls it: its still-turning flywheel is not a bump start', () => {
    const seen: string[] = [];
    const crashed = drive(
      {
        ...started(),
        speed: 16,
        wheelSpin: 16 / AMBASSADOR_MK4.wheelRadius,
      },
      { key: 'on', handbrake: false },
      1.5,
      seen,
      world([{ kind: 'wall', box: { minX: 8, maxX: 9, minZ: -5, maxZ: 5 } }]),
    );
    expect(seen).toContain('stalled');
    expect(seen).not.toContain('caught');
    expect(crashed.power.phase).toBe('stopped');
    // Key still on, the foot off: it must not "catch" again by itself.
    const events: string[] = [];
    const later = drive(crashed, { key: 'on', handbrake: true }, 2, events);
    expect(events).not.toContain('caught');
    expect(later.power.phase).toBe('stopped');
  });

  // Measured at 19.0 m on its springs (19.4 m before; about 0.74 g); the band is 15–30 m: a drum-braked 1980s saloon
  // stops in 18–24 m on a good day.
  it('stops from 60 km/h on dry tar with full brake in 15 to 30 metres', () => {
    let car = {
      ...started(),
      speed: 60 / 3.6,
      wheelSpin: 60 / 3.6 / AMBASSADOR_MK4.wheelRadius,
    };
    const from = car.odometer;
    for (let t = 0; t < 10 && car.speed > 0.05; t += 1 / 60) {
      car = stepAmbassador(
        car,
        { ...IDLE_INPUT, key: 'on', handbrake: false, brake: 1 },
        1 / 60,
        world(),
      );
    }
    const metres = car.odometer - from;
    expect(car.speed).toBeLessThan(0.1);
    expect(metres).toBeGreaterThan(15);
    expect(metres).toBeLessThan(30);
  });

  it('reverses in R and the engine keeps running', () => {
    let car = shift(started(), { key: 'on', handbrake: false }, { to: 'R' });
    car = drive(car, { key: 'on', handbrake: false, throttle: 0.3 }, 4);
    expect(car.speed).toBeLessThan(-1);
    expect(car.power.gear).toBe('R');
    expect(car.power.phase).toBe('running');
  });

  it('holds still on the handbrake when it is driven against it', () => {
    let car = shift(started(), { key: 'on', handbrake: true }, { to: '1' });
    const from = { x: car.x, z: car.z };
    car = drive(car, { key: 'on', handbrake: true, throttle: 0.3 }, 3);
    // The automatic clutch may slip or stall the engine; it is where it moves that counts.
    expect(Math.hypot(car.x - from.x, car.z - from.z)).toBeLessThan(0.5);
    expect(Math.abs(car.speed)).toBeLessThan(0.5);
  });

  /** The started car rolling at `speed` m/s with these parts set to these conditions. */
  const bendTest = (
    parts: readonly (readonly [AmbassadorPart, number])[],
    speed: number,
  ): Ambassador =>
    parts.reduce((car, [id, condition]) => setPart(car, id, { condition }), {
      ...started(),
      speed,
      wheelSpin: speed / AMBASSADOR_MK4.wheelRadius,
    });
  // A third of a second steered: the tyres' slip and the body's yaw inertia take a moment to build the turn.
  const step = (car: Ambassador, steer: number): Ambassador =>
    drive(car, { key: 'on', handbrake: false, steer }, 0.3);

  it('gets half the steering lock once the steering linkage is bent', () => {
    const straight = step(bendTest([], 4), 1);
    const bent = step(bendTest([['steering-linkage', BENT]], 4), 1);
    expect(straight.yawRate).toBeGreaterThan(0);
    expect(bent.yawRate).toBeGreaterThan(0);
    expect(bent.yawRate).toBeLessThan(straight.yawRate * 0.7);
  });

  it('drifts to the left on a bent front-left wheel with the wheel straight', () => {
    const fine = step(bendTest([], 10), 0);
    const left = step(bendTest([['wheel-front-left', BENT]], 10), 0);
    const right = step(bendTest([['wheel-front-right', BENT]], 10), 0);
    expect(fine.yawRate).toBeCloseTo(0, 5);
    expect(left.yawRate).toBeGreaterThan(0.05);
    expect(right.yawRate).toBeLessThan(-0.05);
  });

  it('pulls on a wheel worn to the bend, not on one just above it', () => {
    const above = step(bendTest([['wheel-front-left', BENT + 0.01]], 10), 0);
    expect(above.yawRate).toBeCloseTo(0, 5);
    // A wheel worn that far in the Workshop is as bent as a crashed one.
    const worn = step(bendTest([['wheel-front-left', BENT]], 10), 0);
    expect(worn.yawRate).toBeGreaterThan(0.05);
  });

  it('pulls and halves the lock after a crash that bends the steering, and a Workshop repair removes both', () => {
    const wall = world([
      { kind: 'wall', box: { minX: 5, maxX: 6, minZ: -5, maxZ: 5 } },
    ]);
    // A 43 km/h wall head on bends the steering linkage (it breaks at a 6.5 m/s blow). Struck at its bumper's face
    // (the contact world's), at 54 km/h the front wheels bend and their tyres burst too.
    const crashed = drive(
      bendTest([], 12),
      { key: 'on', handbrake: false },
      1.5,
      [],
      wall,
    );
    expect(crashed.broken).toContain('steering');
    expect(crashed.parts['steering-linkage'].condition).toBe(BENT);
    const away = (car: Ambassador): Ambassador => ({
      ...car,
      x: 0,
      speed: 4,
      wheelSpin: 4 / AMBASSADOR_MK4.wheelRadius,
      // Set off afresh: none of the crash's slew left in it.
      yawRate: 0,
      sideSpeed: 0,
    });
    const bent = away(crashed);
    expect(step(bent, 0).yawRate).toBeGreaterThan(0.03);
    const mended = away(setPart(crashed, 'steering-linkage', { condition: 1 }));
    // The history stays for the visuals; the pulls and the half lock are gone.
    expect(mended.broken).toEqual(crashed.broken);
    expect(step(mended, 0).yawRate).toBeCloseTo(0, 5);
    expect(step(mended, 1).yawRate).toBeGreaterThan(
      step(bent, 1).yawRate * 1.4,
    );
  });

  it('sits lower with each person aboard', () => {
    const one = newAmbassador({ x: 0, z: 0, heading: 0 });
    const settle = (seats: readonly boolean[]) => drive(one, { seats }, 3);
    const driverOnly = settle([true, false, false, false]);
    const full = settle([true, true, true, true]);
    expect(full.suspension.heave).toBeLessThan(
      driverOnly.suspension.heave - 0.02,
    );
  });

  it('dives braking and squats pulling away', () => {
    let car = started();
    car = { ...car, speed: 15, wheelSpin: 15 / AMBASSADOR_MK4.wheelRadius };
    const braking = drive(car, { key: 'on', handbrake: false, brake: 1 }, 0.5);
    expect(braking.suspension.pitch).toBeLessThan(-0.01);
    let launch = started();
    launch = stepAmbassador(
      launch,
      { ...IDLE_INPUT, key: 'on', handbrake: false, shift: { to: '1' } },
      1 / 60,
      world(),
    );
    const pulling = drive(
      launch,
      { key: 'on', handbrake: false, throttle: 1 },
      1.5,
    );
    expect(pulling.suspension.pitch).toBeGreaterThan(0.003);
  });

  it('carries more weight on the rear wheels pulling away', () => {
    let car = started();
    car = stepAmbassador(
      car,
      { ...IDLE_INPUT, key: 'on', handbrake: false, shift: { to: '1' } },
      1 / 60,
      world(),
    );
    const resting = car.wheelLoads['rear-left'] + car.wheelLoads['rear-right'];
    const pulling = drive(car, { key: 'on', handbrake: false, throttle: 1 }, 1);
    expect(
      pulling.wheelLoads['rear-left'] + pulling.wheelLoads['rear-right'],
    ).toBeGreaterThan(resting);
  });

  it('bounces over a bump in the road', () => {
    const bumpy: AmbassadorWorld = {
      ...world(),
      heightAt: (x) => (x > 6 && x < 6.4 ? 0.06 : 0),
    };
    let car = {
      ...started(),
      speed: 8,
      wheelSpin: 8 / AMBASSADOR_MK4.wheelRadius,
    };
    let most = 0;
    for (let t = 0; t < 1.5; t += 1 / 60) {
      car = stepAmbassador(
        car,
        { ...IDLE_INPUT, key: 'on', handbrake: false },
        1 / 60,
        bumpy,
      );
      most = Math.max(most, Math.abs(car.suspension.pitchV));
    }
    expect(most).toBeGreaterThan(0.05);
  });

  it('rests on its wheels with its whole weight and its people', () => {
    const total = (car: Ambassador) =>
      WHEELS.reduce((sum, place) => sum + car.wheelLoads[place], 0);
    const fresh = newAmbassador({ x: 0, z: 0, heading: 0 });
    expect(total(fresh)).toBeCloseTo((1130 + 70) * GRAVITY, -2);
    const full = drive(fresh, { seats: [true, true, true, true] }, 3);
    const want = (1130 + 70 * 4) * GRAVITY;
    expect(Math.abs(total(full) - want) / want).toBeLessThan(0.01);
    const driverOnly = drive(fresh, {}, 3);
    const one = (1130 + 70) * GRAVITY;
    expect(Math.abs(total(driverOnly) - one) / one).toBeLessThan(0.01);
  });

  it('sits still on raised ground when placed on it', () => {
    const flat = drive(newAmbassador({ x: 0, z: 0, heading: 0 }), {}, 3);
    const raised: AmbassadorWorld = { ...world(), heightAt: () => 0.1 };
    let car = placeOnGround(newAmbassador({ x: 0, z: 0, heading: 0 }), raised);
    let most = 0;
    for (let t = 0; t < 1; t += 1 / 60) {
      car = stepAmbassador(car, IDLE_INPUT, 1 / 60, raised);
      most = Math.max(most, Math.abs(car.suspension.heaveV));
    }
    expect(most).toBeLessThan(0.01);
    expect(Math.abs(car.suspension.heaveV)).toBeLessThan(0.01);
    expect(
      Math.abs(car.suspension.heave - (0.1 + flat.suspension.heave)),
    ).toBeLessThan(0.005);
  });

  it('is placed on the ground the same however often it is placed', () => {
    const raised: AmbassadorWorld = { ...world(), heightAt: () => 0.1 };
    const once = placeOnGround(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      raised,
    );
    const twice = placeOnGround(once, raised);
    expect(
      Math.abs(twice.suspension.heave - once.suspension.heave),
    ).toBeLessThan(0.001);
  });

  // The springs ramp the ground over each of their own steps, so the frame rate does not change the ride. Measured
  // peak front-left loads: 4196 N at 30 fps against 4209 N at 240 fps (0.3% apart; 3595 against 4230 N, 15% apart,
  // when the ground was sampled once a frame).
  it('rides a wavy road the same at 30 and 240 frames a second', () => {
    const wavy: AmbassadorWorld = {
      ...world(),
      heightAt: (x) => 0.03 * Math.sin(x * 1.5),
    };
    const rolling = placeOnGround(
      {
        ...started(),
        speed: 10,
        wheelSpin: 10 / AMBASSADOR_MK4.wheelRadius,
      },
      wavy,
    );
    const peak = (frame: number): number => {
      let car = rolling;
      let most = 0;
      for (let k = 0; k < Math.round(2 / frame); k += 1) {
        car = stepAmbassador(
          car,
          { ...IDLE_INPUT, key: 'on', handbrake: false },
          frame,
          wavy,
        );
        most = Math.max(most, car.wheelLoads['front-left']);
      }
      return most;
    };
    const slow = peak(1 / 30);
    const fast = peak(1 / 240);
    expect(Math.abs(slow - fast) / fast).toBeLessThan(0.1);
  });

  it('its gauges are dead with the key off and read with it on', () => {
    const off = drive(newAmbassador({ x: 0, z: 0, heading: 0 }), {}, 2);
    expect(off.gauges.fuel).toBeCloseTo(GAUGES_AT_REST.fuel, 2);
    const on = drive(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      { key: 'on' },
      15,
    );
    expect(on.gauges.fuel).toBeCloseTo(
      20 / AMBASSADOR_MK4.power.tank.capacity,
      1,
    );
    expect(on.gauges.chargeLamp).toBe(true);
    expect(on.gauges.oilLamp).toBe(true);
    const running = drive(started(), { key: 'on', throttle: 0.2 }, 3);
    expect(running.gauges.chargeLamp).toBe(false);
    expect(running.gauges.oilLamp).toBe(false);
  });

  it('breathes white vapour starting cold, clear once warm', () => {
    const coldStart = drive(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      { key: 'start', choke: true },
      2,
    );
    const coldIdle = drive(coldStart, { key: 'on', choke: true }, 1);
    const effects = ambassadorEffects(coldIdle, true, {
      air: 24,
      humidity: 0.9,
    });
    expect(effects.exhaust.white).toBeGreaterThan(0.3);
    const warmIdle = started();
    expect(
      ambassadorEffects(warmIdle, false, { air: 28, humidity: 0.6 }).exhaust
        .colour,
    ).toBe('none');
  });

  it('shakes at its firing rate idling, and judders as it is switched off', () => {
    const idle = started();
    const shake = ambassadorEffects(idle, false, {
      air: 28,
      humidity: 0.6,
    }).shake;
    expect(shake.hz).toBeGreaterThan(20);
    expect(shake.hz).toBeLessThan(35);
    const off = drive(idle, { key: 'off' }, 0.1);
    expect(
      ambassadorEffects(off, false, { air: 28, humidity: 0.6 }).shake.amplitude,
    ).toBeGreaterThan(0);
    const longOff = drive(idle, { key: 'off' }, 2);
    expect(
      ambassadorEffects(longOff, false, { air: 28, humidity: 0.6 }).shake
        .amplitude,
    ).toBe(0);
  });

  it('advances its shake phase once a frame at the firing rate, and holds it still', () => {
    expect(newAmbassador({ x: 0, z: 0, heading: 0 }).shakePhase).toBe(0);
    const idle = started();
    const next = stepAmbassador(
      idle,
      { ...IDLE_INPUT, key: 'on' },
      1 / 60,
      world(),
    );
    const { hz } = ambassadorEffects(next, false, {
      air: 28,
      humidity: 0.6,
    }).shake;
    expect(hz).toBeGreaterThan(20);
    expect(next.shakePhase).toBeCloseTo(
      advanceShakePhase(idle.shakePhase, hz, 1 / 60),
      9,
    );
    // Idling near 750 rpm a four-cylinder four-stroke fires about 25 times a second: the phase moves 2π·25/60 a frame.
    const perFrame = next.shakePhase - idle.shakePhase;
    expect(perFrame).toBeGreaterThan(((2 * Math.PI * 25) / 60) * 0.85);
    expect(perFrame).toBeLessThan(((2 * Math.PI * 25) / 60) * 1.15);
    const still = drive(idle, { key: 'off' }, 6);
    expect(drive(still, { key: 'off' }, 1).shakePhase).toBe(still.shakePhase);
  });

  it('eases from its idle shake into the key-off judder without a step', () => {
    let car = drive(started(), { key: 'on' }, 1);
    const shakeOf = (now: Ambassador) =>
      ambassadorEffects(now, false, { air: 28, humidity: 0.6 }).shake.amplitude;
    let last = shakeOf(car);
    let judders = false;
    for (let t = 0; t < 8; t += 1 / 60) {
      car = stepAmbassador(car, IDLE_INPUT, 1 / 60, world());
      const now = shakeOf(car);
      expect(Math.abs(now - last)).toBeLessThan(0.0012);
      if (car.power.phase === 'stopped' && now > 0) judders = true;
      last = now;
    }
    expect(judders).toBe(true);
  });

  it('reads its odometer on the dash, key or no key', () => {
    let car = shift(started(), { key: 'on', handbrake: false }, { to: '1' });
    car = drive(car, { key: 'on', handbrake: false, throttle: 0.4 }, 6);
    expect(car.odometer).toBeGreaterThan(5);
    expect(car.gauges.odometer).toBeCloseTo(car.odometer / 1000, 9);
    const off = drive(car, { key: 'off', brake: 1 }, 1);
    expect(off.gauges.odometer).toBeCloseTo(off.odometer / 1000, 9);
  });

  it('counts the distance it rolls with the key off (pushed or coasting in neutral), and the dash reads it', () => {
    const pushed = {
      ...newAmbassador({ x: 0, z: 0, heading: 0 }),
      speed: 3,
      wheelSpin: 3 / AMBASSADOR_MK4.wheelRadius,
    };
    const rolled = drive(pushed, { key: 'off', handbrake: false }, 2);
    expect(rolled.power.phase).toBe('stopped');
    expect(rolled.odometer).toBeGreaterThan(4);
    expect(rolled.gauges.odometer).toBeCloseTo(rolled.odometer / 1000, 9);
  });
});

describe('the Ambassador with the key off', () => {
  /** Driving away in first, the throttle half open, for `seconds`. */
  const underWay = (seconds: number): Ambassador => {
    const car = shift(started(), { key: 'on', handbrake: false }, { to: '1' });
    return drive(car, { key: 'on', handbrake: false, throttle: 0.5 }, seconds);
  };

  it('switched off while driving, dies within a moment and only coasts: the throttle does nothing and rolling does not restart it', () => {
    const moving = underWay(4);
    expect(moving.power.phase).toBe('running');
    expect(kmh(moving)).toBeGreaterThan(10);
    const seen: string[] = [];
    const held = { key: 'off', handbrake: false, throttle: 1 } as const;
    const dying = drive(moving, held, 1, seen);
    expect(dying.power.phase).toBe('stopped');
    expect(seen).toContain('switched-off');
    const coasted = drive(dying, held, 2, seen);
    expect(coasted.power.phase).toBe('stopped');
    expect(coasted.speed).toBeLessThan(dying.speed);
    expect(seen).not.toContain('caught');
  });

  it('switched off hot, runs on for no more than a moment, with no power', () => {
    const moving = underWay(4);
    const hot = { ...moving, power: { ...moving.power, coolant: 100 } };
    const seen: string[] = [];
    const after = drive(
      hot,
      { key: 'off', handbrake: false, throttle: 1 },
      1,
      seen,
    );
    expect(seen).toContain('run-on');
    expect(after.power.phase).toBe('stopped');
    expect(after.speed).toBeLessThan(hot.speed);
  });

  it('cannot be bump-started: rolled in second with the clutch let up it turns over but does not catch (with the key on it does)', () => {
    const rolledIn = (key: AmbassadorInput['key'], seen: string[]) =>
      drive(
        rollingIn(warm(newAmbassador({ x: 0, z: 0, heading: 0 })), 6, '2'),
        { key, handbrake: false, manualClutch: true, clutch: 0 },
        2,
        seen,
      );
    const off: string[] = [];
    const keyOff = rolledIn('off', off);
    expect(off).not.toContain('caught');
    expect(keyOff.power.phase).toBe('stopped');
    const on: string[] = [];
    rolledIn('on', on);
    expect(on).toContain('caught');
  });
});

/** A car rolling at `speed` (m/s) in `gear`, the engine turning with the wheels and the automatic clutch engaged. */
const rollingIn = (
  car: Ambassador,
  speed: number,
  gear: Ambassador['power']['gear'],
): Ambassador => {
  const wheelSpin = speed / AMBASSADOR_MK4.wheelRadius;
  const ratio =
    AMBASSADOR_MK4.power.gearbox.ratios[gear] * AMBASSADOR_MK4.power.finalDrive;
  return {
    ...car,
    speed,
    wheelSpin,
    power: {
      ...car.power,
      gear,
      engineSpin: wheelSpin * ratio,
      auto: { ...car.power.auto, engaged: true },
    },
  };
};
const wetLaterite: AmbassadorWorld = {
  ...world(),
  groundAt: () => 'laterite',
  wetness: 1,
};

describe('the Ambassador’s engine at idle and on the choke', () => {
  it('idles at about 750 rpm warm', () => {
    const car = drive(started(), { key: 'on' }, 5);
    expect(car.power.phase).toBe('running');
    expect(rpm(car)).toBeGreaterThan(650);
    expect(rpm(car)).toBeLessThan(850);
  });

  it('fast-idles at 1200–1600 rpm cold on the choke, not running away', () => {
    const cold = newAmbassador({ x: 0, z: 0, heading: 0 });
    let car = drive(cold, { key: 'start', choke: true }, 1.5);
    expect(car.power.phase).toBe('running');
    car = drive(car, { key: 'on', choke: true }, 20);
    expect(car.power.phase).toBe('running');
    expect(rpm(car)).toBeGreaterThan(1200);
    expect(rpm(car)).toBeLessThan(1600);
  });

  it('cranks cold without the choke and does not catch', () => {
    const seen: string[] = [];
    const cold = newAmbassador({ x: 0, z: 0, heading: 0 });
    const car = drive(cold, { key: 'start' }, 10, seen);
    expect(seen).toContain('cranking');
    expect(seen).not.toContain('caught');
    expect(car.power.phase).not.toBe('running');
  });

  it('drops from 5000 rpm to below 1200 within 1.6 s in neutral, throttle released, and settles to idle', () => {
    let car = started();
    for (let t = 0; t < 5 && rpm(car) < 5000; t += 1 / 60)
      car = drive(car, { key: 'on', throttle: 1 }, 1 / 60);
    expect(rpm(car)).toBeGreaterThanOrEqual(5000);
    let fell = Infinity;
    for (let t = 0; t < 4; t += 1 / 60) {
      car = drive(car, { key: 'on' }, 1 / 60);
      if (rpm(car) < 1200 && fell === Infinity) fell = t + 1 / 60;
    }
    expect(fell).toBeLessThan(1.6);
    expect(car.power.phase).toBe('running');
    expect(rpm(car)).toBeGreaterThan(650);
    expect(rpm(car)).toBeLessThan(850);
  });
});

describe('the Ambassador’s electrics', () => {
  it('with the battery out, the dash is dead: no lamps, no fuel or temperature needle, no volts', () => {
    const car = setPart(newAmbassador({ x: 0, z: 0, heading: 0 }), 'battery', {
      fitted: false,
    });
    const on = drive(car, { key: 'on' }, 15);
    expect(on.gauges.chargeLamp).toBe(false);
    expect(on.gauges.oilLamp).toBe(false);
    expect(on.gauges.fuel).toBeCloseTo(GAUGES_AT_REST.fuel, 2);
    expect(on.gauges.temp).toBeCloseTo(GAUGES_AT_REST.temp, 2);
    expect(on.power.volts).toBe(0);
  });

  it('runs on the battery’s volts stopped and near 14 V on the dynamo', () => {
    const stopped = drive(
      newAmbassador({ x: 0, z: 0, heading: 0 }),
      { key: 'on' },
      1,
    );
    expect(stopped.power.volts).toBeLessThan(12.8);
    const revved = drive(started(), { key: 'on', throttle: 0.3 }, 3);
    expect(revved.power.volts).toBeGreaterThan(13.3);
    expect(revved.power.volts).toBeGreaterThan(stopped.power.volts + 0.8);
  });
});

describe('the Ambassador’s fuel near empty', () => {
  it('coughs in a hard bend with 0.3 L in the tank before it runs out', () => {
    // The wheels turned past the bicycle's 0.05 rad for 0.4 g at 14 m/s: the front tyres' slip and the understeer.
    const seen: string[] = [];
    let car = rollingIn(started(), 14, '3');
    car = {
      ...car,
      power: {
        ...car.power,
        tank: {
          ...car.power.tank,
          load: { petrol: 0.3, oil: 0, diesel: 0, water: 0 },
        },
      },
    };
    let throttle = 0.3;
    let hardest = 0;
    for (let t = 0; t < 60 && car.power.phase === 'running'; t += 1 / 60) {
      throttle = clamp(throttle + (14 - car.speed) * 0.01, 0, 1);
      car = stepAmbassador(
        car,
        { ...IDLE_INPUT, key: 'on', handbrake: false, throttle, steer: 0.09 },
        1 / 60,
        world(),
      );
      hardest = Math.max(hardest, Math.abs(car.speed * car.yawRate) / GRAVITY);
      seen.push(...car.events);
    }
    expect(hardest).toBeGreaterThanOrEqual(0.4);
    const cough = seen.indexOf('coughing');
    const out = seen.indexOf('out-of-fuel');
    expect(cough).toBeGreaterThanOrEqual(0);
    expect(out).toBeGreaterThan(cough);
  });

  it('does not cough going straight on a full tank', () => {
    const seen: string[] = [];
    const car = rollingIn(started(), 14, '3');
    drive(car, { key: 'on', handbrake: false, throttle: 0.3 }, 5, seen);
    expect(seen).not.toContain('coughing');
  });
});

describe('the Ambassador’s front brakes', () => {
  it('locks its front wheels braking hard on wet laterite at 50 km/h, and the steering barely turns it', () => {
    const steered = (brake: number) => {
      let car = rollingIn(started(), 50 / 3.6, '4');
      let locked = false;
      let skid = false;
      for (let t = 0; t < 0.4; t += 1 / 60) {
        car = drive(
          car,
          { key: 'on', handbrake: false, brake, steer: 0.3 },
          1 / 60,
          [],
          wetLaterite,
        );
        locked ||= car.frontLocked;
        skid ||= car.skid;
      }
      return { car, locked, skid };
    };
    const hard = steered(1);
    expect(hard.locked).toBe(true);
    expect(hard.skid).toBe(true);
    const light = steered(0.3);
    expect(light.locked).toBe(false);
    // At the same moment, the locked car turns a small share of what the rolling one does, though it is slower.
    expect(Math.abs(hard.car.yawRate)).toBeLessThan(
      Math.abs(light.car.yawRate) * 0.25,
    );
  });

  it('unlocks the front wheels once the brake eases, and steers again', () => {
    let car = rollingIn(started(), 50 / 3.6, '4');
    car = drive(
      car,
      { key: 'on', handbrake: false, brake: 1, steer: 0.2 },
      0.3,
      [],
      wetLaterite,
    );
    expect(car.frontLocked).toBe(true);
    car = drive(
      car,
      { key: 'on', handbrake: false, brake: 0, steer: 0.2 },
      0.2,
      [],
      wetLaterite,
    );
    expect(car.frontLocked).toBe(false);
    expect(Math.abs(car.yawRate)).toBeGreaterThan(0.2);
  });

  it('does not lock the front wheels under a light brake', () => {
    let car = rollingIn(started(), 50 / 3.6, '4');
    car = drive(
      car,
      { key: 'on', handbrake: false, brake: 0.3 },
      0.5,
      [],
      wetLaterite,
    );
    expect(car.frontLocked).toBe(false);
  });
});

describe('the automatic clutch braking to a stop', () => {
  /** Warm and running in first, pulled away to about 25 km/h on the automatic clutch (`car` as it starts). */
  const pulledAway = (
    where: AmbassadorWorld,
    car: Ambassador = started(),
  ): Ambassador => {
    let now = shift(car, { key: 'on', handbrake: false }, { to: '1' });
    for (let t = 0; t < 10 && kmh(now) < 25; t += 1 / 60)
      now = drive(
        now,
        { key: 'on', handbrake: false, throttle: 0.6 },
        1 / 60,
        [],
        where,
      );
    return now;
  };
  /** Braked with `pedals` for 4 s: the car, what it said, and the lowest the revs fell. */
  const braked = (
    car: Ambassador,
    pedals: Partial<AmbassadorInput>,
    where: AmbassadorWorld = world(),
  ) => {
    const seen: string[] = [];
    let now = car;
    let lowest = Infinity;
    for (let t = 0; t < 4; t += 1 / 60) {
      now = drive(
        now,
        { key: 'on', handbrake: false, ...pedals },
        1 / 60,
        seen,
        where,
      );
      lowest = Math.min(lowest, rpm(now));
    }
    return { car: now, seen, lowest };
  };

  for (const [name, where] of [
    ['dry tar', world()],
    ['wet laterite', wetLaterite],
  ] as const) {
    it(`does not stall braking hard to a stop in first on ${name}, and says it pressed the clutch`, () => {
      const car = pulledAway(where);
      expect(kmh(car)).toBeGreaterThan(20);
      const out = braked(car, { brake: 1 }, where);
      expect(Math.abs(out.car.speed)).toBeLessThan(0.1);
      expect(out.seen).not.toContain('stalled');
      expect(out.car.power.phase).toBe('running');
      expect(out.lowest).toBeGreaterThan(700);
      expect(out.seen).toContain('auto-clutch:stopping');
    });
  }

  // A thumb resting on the accelerator (or the keyboard's throttle easing off) keeps the throttle past the pull-away
  // point while braking: the clutch then used to bite by the wheels' speed alone, dragging the engine down with them.
  it('never lets the clutch drag the engine below idle braking with the throttle cracked open', () => {
    for (const brake of [0.3, 1]) {
      const out = braked(pulledAway(world()), { brake, throttle: 0.05 });
      expect(Math.abs(out.car.speed)).toBeLessThan(0.1);
      expect(out.car.power.phase).toBe('running');
      expect(out.lowest).toBeGreaterThan(700);
    }
  });

  it('does not stall a tired engine (worn out, an HT lead off) braking with the throttle cracked open', () => {
    const tired = setPart(
      {
        ...newAmbassador({ x: 0, z: 0, heading: 0 }),
      },
      'ht-lead-1',
      { fitted: false },
    );
    let car: Ambassador = {
      ...tired,
      power: { ...tired.power, coolant: 80, wear: 0.9 },
    };
    car = drive(car, { key: 'start' }, 3);
    car = drive(car, { key: 'on' }, 3);
    expect(car.power.phase).toBe('running');
    const out = braked(pulledAway(world(), car), {
      brake: 0.3,
      throttle: 0.05,
    });
    expect(out.seen).not.toContain('stalled');
    expect(out.car.power.phase).toBe('running');
  });
});

describe('the automatic clutch’s notices', () => {
  it('selecting first at a standstill says it applied the clutch for the change, not that it is stopping', () => {
    const seen: string[] = [];
    let car = shift(started(), { key: 'on' }, { to: '1' });
    seen.push(...car.events);
    car = drive(car, { key: 'on' }, 2, seen);
    expect(car.power.phase).toBe('running');
    expect(car.power.clutch).toBe(1);
    expect(seen).toContain('auto-clutch:shift');
    expect(seen).not.toContain('auto-clutch:stopping');
  });

  it('first a change at a standstill, then pulling away and braking to a stop: shift, pull-away, stopping', () => {
    const seen: string[] = [];
    let car = shift(started(), { key: 'on', handbrake: false }, { to: '1' });
    seen.push(...car.events);
    car = drive(car, { key: 'on', handbrake: false }, 1, seen);
    car = drive(car, { key: 'on', handbrake: false, throttle: 0.6 }, 3, seen);
    expect(kmh(car)).toBeGreaterThan(10);
    drive(car, { key: 'on', handbrake: false, brake: 1 }, 4, seen);
    const said = seen.filter((each) => each.startsWith('auto-clutch:'));
    expect(said).toEqual([
      'auto-clutch:shift',
      'auto-clutch:pull-away',
      'auto-clutch:stopping',
    ]);
  });

  it('first braking to a stop, then a change at a standstill: stopping, then shift alone', () => {
    const seen: string[] = [];
    let car = shift(started(), { key: 'on', handbrake: false }, { to: '1' });
    car = drive(car, { key: 'on', handbrake: false, throttle: 0.6 }, 3);
    car = drive(car, { key: 'on', handbrake: false, brake: 1 }, 4, seen);
    expect(Math.abs(car.speed)).toBeLessThan(0.1);
    car = shift(car, { key: 'on', handbrake: false }, { to: 'N' });
    seen.push(...car.events);
    car = shift(car, { key: 'on', handbrake: false }, { to: '1' });
    seen.push(...car.events);
    drive(car, { key: 'on', handbrake: false }, 2, seen);
    const said = seen.filter((each) => each.startsWith('auto-clutch:'));
    expect(said).toEqual(['auto-clutch:stopping', 'auto-clutch:shift']);
  });
});

describe('the Ambassador turning on its tyres’ slip', () => {
  const degree = Math.PI / 180;

  it('holds a steady 0.4 g turn at 65 km/h with its nose a couple of degrees into the turn, its wheels turned past the bicycle’s angle', () => {
    const v = 18;
    const pull = 0.4 * GRAVITY;
    const steer = steadySteer(
      AMBASSADOR_MK4_HANDLING,
      AMBASSADOR_MK4.wheelbase,
      v,
      pull,
      AMBASSADOR_MK4.lock,
      0.8,
    );
    const bicycle = Math.atan((pull * AMBASSADOR_MK4.wheelbase) / (v * v));
    expect(steer).toBeGreaterThan(bicycle * 1.8);
    let car = rollingIn(started(), v, '4');
    let throttle = 0.3;
    for (let t = 0; t < 5; t += 1 / 60) {
      throttle = clamp(throttle + (v - car.speed) * 0.02, 0, 1);
      car = stepAmbassador(
        car,
        { ...IDLE_INPUT, key: 'on', handbrake: false, throttle, steer },
        1 / 60,
        world(),
      );
    }
    expect((car.speed * car.yawRate) / GRAVITY).toBeGreaterThan(0.33);
    expect((car.speed * car.yawRate) / GRAVITY).toBeLessThan(0.45);
    expect(car.steered).toBeCloseTo(steer, 6);
    expect(car.sideslip).toBeLessThan(-1 * degree);
    expect(car.sideslip).toBeGreaterThan(-4 * degree);
  });

  it('turns slowly at full lock on much the circle it always did (within a tenth)', () => {
    let car = rollingIn(started(), 1.5, '1');
    let least = Infinity;
    let most = -Infinity;
    let throttle = 0.1;
    for (let t = 0; t < 30; t += 1 / 60) {
      throttle = clamp(throttle + (1.5 - car.speed) * 0.01, 0, 0.4);
      car = stepAmbassador(
        car,
        {
          ...IDLE_INPUT,
          key: 'on',
          handbrake: false,
          throttle,
          steer: AMBASSADOR_MK4.lock,
        },
        1 / 60,
        world(),
      );
      least = Math.min(least, car.x);
      most = Math.max(most, car.x);
    }
    // The old bicycle turned its middle on the wheelbase over the lock's tan.
    const before = AMBASSADOR_MK4.wheelbase / Math.tan(AMBASSADOR_MK4.lock);
    expect((most - least) / 2 / before).toBeGreaterThan(0.95);
    expect((most - least) / 2 / before).toBeLessThan(1.1);
  });

  it('reversing with the wheels turned left swings its heading to the right', () => {
    const car = drive(
      rollingIn(started(), -2, 'R'),
      { key: 'on', handbrake: false, steer: 0.4 },
      0.5,
    );
    expect(car.speed).toBeLessThan(0);
    expect(car.yawRate).toBeLessThan(0);
    expect(car.heading).toBeLessThan(0);
  });

  it('steps its tail out on the handbrake at speed on wet laterite, where the rear wheels lock', () => {
    const turning = drive(
      rollingIn(started(), 15, '3'),
      { key: 'on', handbrake: false, steer: 0.08, throttle: 0.3 },
      1,
      [],
      wetLaterite,
    );
    expect(Math.abs(turning.sideslip)).toBeLessThan(4 * degree);
    // The clutch down, so the engine does not hold the wheels turning.
    const pulled = drive(
      turning,
      {
        key: 'on',
        handbrake: true,
        steer: 0.08,
        manualClutch: true,
        clutch: 1,
      },
      1,
      [],
      wetLaterite,
    );
    expect(pulled.skid).toBe(true);
    expect(Math.abs(pulled.sideslip)).toBeGreaterThan(20 * degree);
  });
});
