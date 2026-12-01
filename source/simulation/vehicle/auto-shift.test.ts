import { describe, expect, it } from 'vitest';
import {
  AUTO_SHIFT,
  autoPedals,
  forwardGears,
  holdGear,
  newAutoShift,
  shiftPoints,
  stepAutoShift,
  type AutoShift,
  type AutoShiftDecision,
  type AutoShiftInput,
  type AutoShiftSpec,
} from './auto-shift.js';
import {
  IDLE_INPUT,
  newAmbassador,
  stepAmbassador,
  type Ambassador,
  type AmbassadorInput,
  type AmbassadorWorld,
} from './ambassador.js';
import { AMBASSADOR_MK4, type AmbassadorGear } from './specs/ambassador-mk4.js';
import { RPM } from './units.js';

// The Mark 4's gearing and engine: idle 750, torque peak 2500, power peak 4200, redline 5000. Its change points: up
// at 2250 on a light foot to 4600 flat out, down below 1125 to 2000, the hysteresis 300.
const CAR: AutoShiftSpec<AmbassadorGear> = {
  gearbox: AMBASSADOR_MK4.power.gearbox,
  finalDrive: AMBASSADOR_MK4.power.finalDrive,
  wheelRadius: AMBASSADOR_MK4.wheelRadius,
  engine: AMBASSADOR_MK4.power.engine.published,
};
/** Engine rpm per m/s in a gear. */
const perSpeed = (gear: AmbassadorGear) =>
  (CAR.gearbox.ratios[gear] * CAR.finalDrive * RPM) / CAR.wheelRadius;
/** The speed (m/s) at which a gear turns the engine at `rpm`. */
const speedAt = (gear: AmbassadorGear, rpm: number) => rpm / perSpeed(gear);

const base: AutoShiftInput<AmbassadorGear> = {
  gear: 'N',
  speed: 0,
  throttle: 0,
  brake: 0,
  running: true,
  grounded: true,
  spinning: false,
};

/**
 * Drives a toy car: each step its speed changes by `accel(gear, speed)`, and whatever gear the automatic picks goes in at
 * once. Returns each change, with the speed it was made at.
 */
function run(
  from: Partial<AutoShiftInput<AmbassadorGear>>,
  seconds: number,
  accel: (input: AutoShiftInput<AmbassadorGear>, t: number) => number,
  pedals: (t: number) => { throttle: number; brake?: number } = () => ({
    throttle: from.throttle ?? 0,
  }),
  state: AutoShift = newAutoShift(),
): {
  end: AutoShiftInput<AmbassadorGear>;
  changes: (AutoShiftDecision<AmbassadorGear> & { speed: number })[];
} {
  const dt = 1 / 60;
  let now: AutoShiftInput<AmbassadorGear> = { ...base, ...from };
  const changes: (AutoShiftDecision<AmbassadorGear> & { speed: number })[] = [];
  for (let t = 0; t < seconds; t += dt) {
    const pressed = pedals(t);
    now = { ...now, throttle: pressed.throttle, brake: pressed.brake ?? 0 };
    const picked = stepAutoShift(CAR, state, now, dt);
    if (picked) {
      changes.push({ ...picked, speed: now.speed });
      now = { ...now, gear: picked.to };
    }
    const a = accel(now, t);
    now = { ...now, speed: now.speed + a * dt, accel: a };
  }
  return { end: now, changes };
}

/** A toy car's pull: harder in the low gears, nothing in neutral, less as the air's drag grows. */
const pull = (input: AutoShiftInput<AmbassadorGear>) => {
  const ratio = CAR.gearbox.ratios[input.gear];
  return ratio > 0
    ? input.throttle * ratio * 0.9 - 0.0006 * input.speed ** 2
    : -0.0006 * input.speed ** 2;
};

describe('the automatic gears', () => {
  it('derives its change points from the engine’s figures', () => {
    expect(shiftPoints(CAR.engine)).toEqual({
      lightUp: 2250,
      fullUp: 4600,
      lightDown: 1125,
      fullDown: 2000,
      hysteresis: 300,
    });
    expect(forwardGears(CAR.gearbox)).toEqual(['1', '2', '3', '4']);
  });

  it('upshifts through every gear on a full-throttle run from rest', () => {
    const { changes } = run({ throttle: 1 }, 40, pull);
    expect(changes.map((c) => c.to)).toEqual(['1', '2', '3', '4']);
    expect(changes[0]?.why).toBe('pull-away');
    // Each up-change near the flat-out mark (4600 rpm in the gear it leaves).
    for (const [k, c] of changes.slice(1).entries()) {
      const left = (['1', '2', '3'] as const)[k] ?? '1';
      expect(c.why).toBe('up');
      expect(c.speed * perSpeed(left)).toBeGreaterThan(4550);
      expect(c.speed * perSpeed(left)).toBeLessThan(4800);
    }
  });

  it('shifts earlier on light throttle', () => {
    const light = run({ throttle: 0.25 }, 60, pull).changes;
    const flat = run({ throttle: 1 }, 60, pull).changes;
    const second = (list: typeof light) =>
      list.find((c) => c.to === '2')?.speed ?? Infinity;
    expect(second(light)).toBeLessThan(second(flat) * 0.75);
    // A light foot changes up near 2,000–2,700 rpm.
    expect(second(light) * perSpeed('1')).toBeGreaterThan(2000);
    expect(second(light) * perSpeed('1')).toBeLessThan(2800);
  });

  it('never hunts at a steady cruise near a change point', () => {
    // In second at a light throttle, the speed wandering ±3 % around the change-up mark for a minute.
    const mark = speedAt('2', 2250 + (4600 - 2250) * ((0.3 - 0.1) / 0.8));
    const { changes } = run(
      { gear: '2', speed: mark * 0.97, throttle: 0.3 },
      60,
      (_input, t) => mark * 0.03 * 2 * Math.PI * 0.5 * Math.cos(t * Math.PI),
    );
    expect(changes.length).toBeLessThanOrEqual(1);
    // And from just under the change-down mark of third, likewise.
    const low = speedAt('3', 1125 + 875 * 0.25);
    const wander = run(
      { gear: '3', speed: low * 1.02, throttle: 0.3 },
      60,
      (_input, t) => low * 0.03 * Math.PI * Math.cos(t * Math.PI),
    );
    expect(wander.changes.length).toBeLessThanOrEqual(1);
  });

  it('downshifts to first coasting to a stop, and stays put once stopped', () => {
    const { changes, end } = run(
      { gear: '4', speed: 22 },
      40,
      (input) => (input.speed > 0 ? -0.8 : 0),
      () => ({ throttle: 0 }),
    );
    expect(changes.map((c) => c.to)).toEqual(['3', '2', '1']);
    expect(end.gear).toBe('1');
    // Braking hard it still ends in first.
    const hard = run(
      { gear: '4', speed: 20 },
      10,
      (input) => (input.speed > 0 ? -6 : 0),
      () => ({ throttle: 0, brake: 0.1 }),
    );
    expect(hard.end.gear).toBe('1');
  });

  it('kicks down on a stamped throttle, not on a steady one', () => {
    // Cruising in top at 60 km/h (about 2070 rpm), the foot stamped down: third turns about 2900, second would pass
    // the 4600 mark.
    const cruise = { gear: '4' as const, speed: 60 / 3.6 };
    const stamped = run(
      cruise,
      1,
      () => 0,
      (t) => ({
        throttle: t < 0.3 ? 0.2 : 1,
      }),
    );
    expect(stamped.changes[0]).toMatchObject({ to: '3', why: 'kickdown' });
    // Fast enough that third would pass it: no kick.
    const fast = run(
      { gear: '4', speed: 100 / 3.6 },
      1,
      () => 0,
      (t) => ({
        throttle: t < 0.3 ? 0.2 : 1,
      }),
    );
    expect(fast.changes).toEqual([]);
    // Pressed slowly to the floor: no kick.
    const eased = run(
      cruise,
      3,
      () => 0,
      (t) => ({
        throttle: Math.min(1, 0.2 + t * 0.3),
      }),
    );
    expect(eased.changes.filter((c) => c.why === 'kickdown')).toEqual([]);
  });

  it('selects reverse from rest on a held brake, then first on the throttle', () => {
    const state = newAutoShift();
    const held = run(
      { gear: '1', speed: 0 },
      1,
      () => 0,
      () => ({ throttle: 0, brake: 1 }),
      state,
    );
    expect(held.changes).toEqual([{ to: 'R', why: 'reverse', speed: 0 }]);
    // Not at once: only after half a second stopped.
    const brief = run(
      { gear: '1' },
      0.4,
      () => 0,
      () => ({
        throttle: 0,
        brake: 1,
      }),
    );
    expect(brief.changes).toEqual([]);
    // In reverse, at a standstill, the throttle picks first; from neutral likewise.
    const back = run(
      { gear: 'R' },
      0.2,
      () => 0,
      () => ({ throttle: 0.6 }),
    );
    expect(back.changes).toEqual([{ to: '1', why: 'pull-away', speed: 0 }]);
    const fromNeutral = run(
      { gear: 'N' },
      0.2,
      () => 0,
      () => ({
        throttle: 0.6,
      }),
    );
    expect(fromNeutral.changes.map((c) => c.to)).toEqual(['1']);
  });

  it('backs up on the brake key in reverse (the pedals swap)', () => {
    expect(autoPedals(CAR.gearbox, 'R', 0.2, 0.9)).toEqual({
      throttle: 0.9 * AUTO_SHIFT.reverseThrottle,
      brake: 0.2,
    });
    expect(autoPedals(CAR.gearbox, '2', 0.2, 0.9)).toEqual({
      throttle: 0.2,
      brake: 0.9,
    });
  });

  it('touches nothing with the engine off', () => {
    const off = run(
      { gear: 'N', running: false },
      2,
      () => 0,
      () => ({
        throttle: 1,
      }),
    );
    expect(off.changes).toEqual([]);
    const braked = run(
      { gear: '1', running: false },
      2,
      () => 0,
      () => ({
        throttle: 0,
        brake: 1,
      }),
    );
    expect(braked.changes).toEqual([]);
  });

  it('holds gear while airborne or spinning', () => {
    const fast = { gear: '1' as const, speed: speedAt('1', 4900), throttle: 1 };
    const flying = run({ ...fast, grounded: false }, 2, () => 0);
    expect(flying.changes).toEqual([]);
    const spinning = run({ ...fast, spinning: true }, 2, () => 0);
    expect(spinning.changes).toEqual([]);
    // Landed, it changes up.
    expect(run(fast, 0.5, () => 0).changes.map((c) => c.to)).toEqual(['2']);
  });

  it('does not change up on a climb where the next gear would bog', () => {
    // Pressing on at 0.6 in second up a hill, not gaining speed, just past the mark: third would turn under the
    // torque peak.
    const at = speedAt('2', 3700);
    expect(at * perSpeed('3')).toBeLessThan(2500);
    const climb = run(
      { gear: '2', speed: at, throttle: 0.6, accel: 0 },
      3,
      () => 0,
    );
    expect(climb.changes).toEqual([]);
    // On the level, gaining speed, the same change goes through.
    const level = run({ gear: '2', speed: at, throttle: 0.6 }, 0.5, () => 1);
    expect(level.changes.map((c) => c.to)).toEqual(['3']);
  });

  it('holds a gear the player chose for a few seconds, then carries on', () => {
    // Changed down to second at 50 km/h (about 3700 rpm) for engine braking, off the throttle.
    const state = newAutoShift();
    holdGear(state);
    const held = run(
      { gear: '2', speed: 50 / 3.6 },
      AUTO_SHIFT.hold - 0.1,
      () => 0,
      () => ({ throttle: 0 }),
      state,
    );
    expect(held.changes).toEqual([]);
    const after = run(
      held.end,
      1.5,
      () => 0,
      () => ({ throttle: 0 }),
      state,
    );
    expect(after.changes[0]?.why).toBe('up');
    // Held into the limit it changes up anyway.
    const revving = newAutoShift();
    holdGear(revving);
    revving.since = 1;
    const limit = run(
      { gear: '1', speed: speedAt('1', 4900), throttle: 1 },
      0.1,
      () => 0,
      undefined,
      revving,
    );
    expect(limit.changes.map((c) => c.to)).toEqual(['2']);
  });

  it('steps a motorcycle’s sequence one gear at a time, passing over the neutral between first and second', () => {
    type Bike = 'N' | '1' | '2' | '3' | '4';
    const bike: AutoShiftSpec<Bike> = {
      gearbox: {
        ratios: { N: 0, '1': 15.5, '2': 10.3, '3': 7.4, '4': 5.8 },
        order: ['1', 'N', '2', '3', '4'],
        pattern: 'sequential',
        neutral: 'N',
      },
      finalDrive: 1,
      wheelRadius: 0.33,
      engine: {
        idle: 900,
        redline: 5600,
        torque: { nm: 32, rpm: 3000 },
        power: { kw: 13.4, rpm: 5000 },
      },
    };
    const state = newAutoShift();
    let now: AutoShiftInput<Bike> = { ...base, gear: 'N', throttle: 1 };
    const seen: Bike[] = [];
    for (let t = 0; t < 40; t += 1 / 60) {
      const picked = stepAutoShift(bike, state, now, 1 / 60);
      if (picked) {
        seen.push(picked.to);
        now = { ...now, gear: picked.to };
      }
      const ratio = bike.gearbox.ratios[now.gear];
      now = { ...now, speed: now.speed + (ratio > 0 ? ratio * 0.12 : 0) / 60 };
    }
    expect(seen).toEqual(['1', '2', '3', '4']);
    // Coming to a stop it steps down one at a time, ending in first (not neutral).
    const down = newAutoShift();
    let slowing: AutoShiftInput<Bike> = { ...base, gear: '4', speed: 18 };
    const stepped: Bike[] = [];
    for (let t = 0; t < 30; t += 1 / 60) {
      const picked = stepAutoShift(bike, down, slowing, 1 / 60);
      if (picked) {
        stepped.push(picked.to);
        slowing = { ...slowing, gear: picked.to };
      }
      slowing = { ...slowing, speed: Math.max(0, slowing.speed - 1.5 / 60) };
    }
    expect(stepped).toEqual(['3', '2', '1']);
  });
});

describe('the Mark 4 on automatic gears, driven by the simulation', () => {
  const world: AmbassadorWorld = {
    groundAt: () => 'tar',
    wetness: 0,
    rain: 0,
    air: 28,
    obstacles: [],
  };
  const step = (car: Ambassador, input: Partial<AmbassadorInput>) =>
    stepAmbassador(car, { ...IDLE_INPUT, ...input }, 1 / 60, world);

  it('climbs to top gear and a sensible top speed holding only the throttle, without a stall', () => {
    let car: Ambassador = newAmbassador({ x: 0, z: 0, heading: 0 });
    car = { ...car, power: { ...car.power, coolant: 80 } };
    for (let t = 0; t < 1.5; t += 1 / 60) car = step(car, { key: 'start' });
    for (let t = 0; t < 1; t += 1 / 60) car = step(car, { key: 'on' });
    expect(car.power.phase).toBe('running');

    const state = newAutoShift();
    const events: string[] = [];
    const gears: string[] = [car.power.gear];
    let top = 0;
    for (let t = 0; t < 90; t += 1 / 60) {
      const picked = stepAutoShift(
        CAR,
        state,
        {
          gear: car.power.gear,
          speed: car.speed,
          throttle: 1,
          brake: 0,
          running: car.power.phase === 'running',
          grounded:
            car.wheelLoads['rear-left'] + car.wheelLoads['rear-right'] > 100,
          spinning: car.wheelspin,
          accel: car.accel,
        },
        1 / 60,
      );
      car = step(car, {
        key: 'on',
        handbrake: false,
        throttle: 1,
        ...(picked ? { shift: { to: picked.to } } : {}),
      });
      events.push(...car.events);
      if (gears[gears.length - 1] !== car.power.gear)
        gears.push(car.power.gear);
      top = Math.max(top, car.speed * 3.6);
    }
    expect(gears).toEqual(['N', '1', '2', '3', '4']);
    expect(events).not.toContain('stalled');
    expect(events).not.toContain('crunch');
    expect(car.power.phase).toBe('running');
    // Its published top speed is about 119 km/h.
    expect(top).toBeGreaterThan(110);
    expect(top).toBeLessThan(125);
  });
});
