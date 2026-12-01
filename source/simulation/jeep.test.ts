import { describe, expect, it, beforeAll } from 'vitest';
import {
  contactForTests,
  rapierForTests,
} from './contact/rapier.test-support.js';
import { GRAVITY } from './plants.js';
import { JEEP_HANDLING } from './vehicle/specs/jeep.js';
import { steadySteer } from './vehicle/kit/single-track.js';
import {
  JEEP_IDLE,
  JEEP_RPM,
  jeepLoad,
  jeepRatio,
  CJ500D,
  newJeep,
  settleJeep,
  shiftTransfer,
  spinning,
  stepJeep,
  tippingLateral,
  turnHubs,
  tyreSag,
  WHEEL_AT,
  type Jeep,
  type JeepControls,
  type JeepGear,
  type JeepWheel,
  type JeepWorld,
} from './jeep.js';

const FLAT: JeepWorld = {
  groundAt: () => 'tar',
  wetness: 0,
  grade: 0,
  air: 28,
  obstacles: [],
};
const STEP = 1 / 60;
const run = (
  start: Jeep,
  controls: Partial<JeepControls>,
  seconds: number,
  world: JeepWorld = FLAT,
) => {
  let jeep = start;
  const events: string[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    jeep = stepJeep(jeep, { ...JEEP_IDLE, ...controls }, STEP, world);
    events.push(...jeep.events);
  }
  return { jeep, events };
};
/** Warm, started, handbrake off. */
const started = (jeep: Jeep = { ...newJeep(), coolant: 80 }) =>
  run(
    run(jeep, { key: 'start', handbrake: false }, 1.5).jeep,
    { key: 'on', handbrake: false },
    2,
  ).jeep;

/** Away in first (the clutch let in), then up the gears at `shiftAt` rpm, full throttle; `top` the last gear. */
function drive(
  start: Jeep,
  seconds: number,
  world: JeepWorld = FLAT,
  options: { top?: JeepGear; steer?: number; throttle?: number } = {},
) {
  const order: JeepGear[] = ['1', '2', '3', '4'];
  const top = order.indexOf(options.top ?? '4');
  let jeep = start;
  let gear = 0;
  let clutchIn = 0;
  const speeds: number[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const rpm = jeep.engineSpin * JEEP_RPM;
    if (rpm > 4100 && gear < top && clutchIn <= 0) {
      gear += 1;
      clutchIn = 0.4;
    }
    clutchIn -= STEP;
    const ratio = jeepRatio(order[gear] ?? '1', jeep.transfer);
    const locked = (jeep.speed / CJ500D.wheelRadius) * ratio * JEEP_RPM;
    const launching = gear === 0 && locked < 1500;
    const clutch =
      clutchIn > 0
        ? 1
        : launching
          ? Math.max(0, Math.min(1, 1 - Math.max(0, rpm - 1500) / 700))
          : 0;
    jeep = stepJeep(
      jeep,
      {
        ...JEEP_IDLE,
        key: 'on',
        handbrake: false,
        gear: order[gear] ?? '1',
        clutch,
        throttle: options.throttle ?? 1,
        steer: options.steer ?? 0,
      },
      STEP,
      world,
    );
    speeds.push(jeep.speed);
  }
  return { jeep, speeds };
}

/** A climb with wet mud under some wheels (each its own patch; the rest on tar): those wheels can push little. */
const muddy = (under: readonly JeepWheel[], grade: number): JeepWorld => ({
  ...FLAT,
  grade,
  wetness: 1,
  groundAt: (x, z) =>
    under.some(
      (w) =>
        Math.abs(z - WHEEL_AT[w].across) < 0.3 &&
        Math.abs(x - WHEEL_AT[w].along) < 0.9,
    )
      ? 'mud'
      : 'tar',
});

// Its blows resolved by the contact world (contact/world.ts) where a test gives it one.
beforeAll(rapierForTests);

describe('the Mahindra CJ 500 D', () => {
  it('starts on its glow plugs: cold it only cranks; heated, it catches; the stop knob stops it', () => {
    const cold = newJeep();
    const cranked = run(cold, { key: 'start' }, 3);
    expect(cranked.jeep.engine).not.toBe('running');
    const heated = run(run(cold, { key: 'heat' }, 9).jeep, { key: 'start' }, 2);
    expect(heated.events).toContain('caught');
    const idling = run(heated.jeep, { key: 'on' }, 3).jeep;
    expect(idling.engine).toBe('running');
    expect(idling.engineSpin * JEEP_RPM).toBeGreaterThan(650);
    expect(idling.engineSpin * JEEP_RPM).toBeLessThan(950);
    expect(run(idling, { key: 'on', stop: true }, 2).jeep.engine).toBe(
      'stopped',
    );
  });

  it('runs up to about 100–110 km/h on the road in 2H', () => {
    const { jeep, speeds } = drive(started(), 80);
    expect(jeep.speed * 3.6).toBeGreaterThan(98);
    expect(jeep.speed * 3.6).toBeLessThan(112);
    const to60 = speeds.findIndex((v) => v * 3.6 >= 60) * STEP;
    expect(to60).toBeGreaterThan(9);
    expect(to60).toBeLessThan(22);
  });

  it('open differentials: one rear wheel on wet mud spins and it cannot climb in 2H (its partner gets as little); 4H with the hubs locked climbs; hubs free, still stuck', () => {
    const world = muddy(['RL'], 0.15);
    const stuck = drive(started(), 5, world, { top: '1' }).jeep;
    expect(stuck.speed).toBeLessThan(0.3);
    expect(spinning(stuck)).toContain('RL');
    const four = (hubs: 'free' | 'locked') => {
      let jeep = started();
      jeep = turnHubs(jeep, hubs).jeep;
      jeep = shiftTransfer(jeep, '4H').jeep;
      return drive(jeep, 5, world, { top: '1' }).jeep;
    };
    expect(four('locked').speed).toBeGreaterThan(1);
    expect(four('free').speed).toBeLessThan(0.3);
  });

  it('a diagonal pair on wet mud (one front, the opposite rear) stops it on a 25% climb even in 4H: both open diffs lose their wheel; on clean ground 4H climbs it', () => {
    const fourWheel = () =>
      shiftTransfer(turnHubs(started(), 'locked').jeep, '4H').jeep;
    const stuck = drive(fourWheel(), 5, muddy(['FL', 'RR'], 0.25), {
      top: '1',
    }).jeep;
    expect(stuck.speed).toBeLessThan(0.3);
    expect(spinning(stuck)).toEqual(expect.arrayContaining(['FL', 'RR']));
    const clean = drive(fourWheel(), 5, muddy([], 0.25), { top: '1' }).jeep;
    expect(clean.speed).toBeGreaterThan(1);
  });

  it('with a rear wheel hanging in a deep pit: in 2H that wheel spins and it stays (open differential); in 4H it climbs out', () => {
    const pit: JeepWorld = {
      ...FLAT,
      heightAt: (x, z) =>
        Math.abs(z - WHEEL_AT.RL.across) < 0.3 &&
        x > WHEEL_AT.RL.along - 0.5 &&
        x < WHEEL_AT.RL.along + 0.45
          ? -0.45
          : 0,
    };
    const parked = run(
      started(),
      { key: 'on', handbrake: false },
      0.5,
      pit,
    ).jeep;
    expect(parked.wheels.RL.load).toBeLessThan(parked.wheels.RR.load);
    // The premise: that wheel hangs clear (past its spring's and tyre's reach).
    expect(parked.wheels.RL.hang).toBeGreaterThan(0);
    expect(Math.abs(parked.roll) + Math.abs(parked.pitch)).toBeGreaterThan(
      0.02,
    );
    const stuck = drive(started(), 5, pit, { top: '1' }).jeep;
    expect(stuck.x).toBeLessThan(0.5);
    expect(spinning(stuck)).toContain('RL');
    let four = started();
    four = turnHubs(four, 'locked').jeep;
    four = shiftTransfer(four, '4H').jeep;
    const out = drive(four, 5, pit, { top: '1' }).jeep;
    expect(out.x).toBeGreaterThan(2);
  });

  it('climbs a steep 30% grade of wet laterite in 4L that 2H cannot take; low range crawls', () => {
    const steepMud: JeepWorld = {
      ...FLAT,
      groundAt: () => 'laterite',
      wetness: 1,
      grade: 0.3,
    };
    const two = drive(started(), 8, steepMud, { top: '1' }).jeep;
    let low = started();
    low = turnHubs(low, 'locked').jeep;
    low = shiftTransfer(low, '4L').jeep;
    const climbed = drive(low, 8, steepMud, { top: '1' }).jeep;
    expect(two.speed).toBeLessThan(0.5);
    expect(climbed.speed).toBeGreaterThan(1);
    expect(climbed.speed * 3.6).toBeLessThan(15);
  });

  it('4H on dry tar winds up in a tight turn at a crawl: it drags against itself (slower than 2H at the same throttle)', () => {
    const circle = (fourWheel: boolean) => {
      let jeep = started();
      if (fourWheel) {
        jeep = turnHubs(jeep, 'locked').jeep;
        jeep = shiftTransfer(jeep, '4H').jeep;
      }
      return drive(jeep, 10, FLAT, {
        top: '1',
        steer: CJ500D.lock,
        throttle: 0.2,
      }).jeep;
    };
    expect(circle(false).speed).toBeLessThan(3);
    expect(circle(true).speed).toBeLessThan(circle(false).speed - 0.2);
  });

  it('driven into a wall at 30 km/h with four aboard: the front breaks, the engine stalls, people are hurt, the bench thrown', () => {
    const wall: JeepWorld = {
      ...FLAT,
      obstacles: [
        { kind: 'wall', box: { minX: 6, maxX: 7, minZ: -3, maxZ: 3 } },
      ],
      contact: contactForTests('jeep'),
    };
    let jeep: Jeep = { ...started(), people: 4, speed: 30 / 3.6 };
    let crash: Jeep['crash'];
    for (let t = 0; t < 2; t += STEP) {
      jeep = stepJeep(
        jeep,
        {
          ...JEEP_IDLE,
          key: 'on',
          handbrake: false,
          gear: '4',
          clutch: 0,
          throttle: 0.6,
        },
        STEP,
        wall,
      );
      crash ??= jeep.crash;
    }
    expect(crash?.with).toBe('wall');
    expect(crash?.kmh).toBeGreaterThan(25);
    expect(jeep.broken).toEqual(
      expect.arrayContaining(['headlamp-left', 'headlamp-right', 'radiator']),
    );
    expect(jeep.broken).not.toContain('tail-lamp-left');
    expect(jeep.engine).not.toBe('running');
    expect(jeep.injuries[0]).not.toBe('none');
    expect(jeep.thrown.slice(2, 4)).toEqual([true, true]);
    // Those thrown are off the jeep: lighter.
    expect(jeepLoad(jeep).mass).toBeLessThan(
      jeepLoad({ ...jeep, thrown: [] }).mass,
    );
  });

  it('with its radiator holed it overheats and seizes; sound, it holds about 90 °C flat out', () => {
    const climb = (broken: string[]) => {
      let jeep: Jeep = { ...started(), broken, speed: 8 };
      for (let t = 0; t < 240; t += 0.05)
        jeep = stepJeep(
          jeep,
          {
            ...JEEP_IDLE,
            key: 'on',
            handbrake: false,
            gear: '2',
            clutch: 0,
            throttle: 1,
          },
          0.05,
          { ...FLAT, grade: 0.08 },
        );
      return jeep;
    };
    const sound = climb([]);
    expect(sound.engine).toBe('running');
    expect(sound.coolant).toBeLessThan(100);
    expect(climb(['radiator']).engine).toBe('seized');
  });

  it('a wheel bent in a crash pulls it to that side', () => {
    const straight = (broken: string[]) =>
      run(
        { ...started(), speed: 8, broken },
        { key: 'on', handbrake: false, gear: '2', throttle: 0.4 },
        3,
      ).jeep.heading;
    // The left front's toe knocked out: it wanders left (heading +).
    expect(straight(['wheel-FL'])).toBeGreaterThan(straight([]) + 0.05);
  });

  it('fords a 35 cm stream slower, the water dragging; a 70 cm one drowns its engine', () => {
    const ford = (depth: number): JeepWorld => ({
      ...FLAT,
      waterAt: (x) => (x > 4 && x < 12 ? depth : 0),
      wetAt: (x) => (x > 4 && x < 12 ? 1 : 0),
    });
    const through = (depth: number) =>
      drive(started(), 6, ford(depth), { top: '1', throttle: 0.6 }).jeep;
    const dry = through(0);
    const shallow = through(0.35);
    expect(shallow.engine).toBe('running');
    expect(shallow.x).toBeLessThan(dry.x - 1);
    expect(shallow.x).toBeGreaterThan(12);
    const deep = through(0.7);
    expect(deep.engine).toBe('seized');
  });

  it('a bog stays wet without rain: its mud grips like wet mud', () => {
    const bog: JeepWorld = { ...FLAT, groundAt: () => 'mud', wetAt: () => 1 };
    const dryMud: JeepWorld = { ...FLAT, groundAt: () => 'mud' };
    const inBog = drive(started(), 4, bog, { top: '1' }).jeep;
    const onDry = drive(started(), 4, dryMud, { top: '1' }).jeep;
    expect(inBog.x).toBeLessThan(onDry.x);
  });

  it('set down on high ground it settles there and stands, not falling through to rise again', () => {
    const high: JeepWorld = { ...FLAT, heightAt: () => 3 };
    let jeep = settleJeep(newJeep(), () => 3);
    expect(jeep.heave).toBeGreaterThan(2.8);
    for (let t = 0; t < 2; t += STEP)
      jeep = stepJeep(jeep, { ...JEEP_IDLE, key: 'on' }, STEP, high);
    expect(jeep.rolled).toBe(0);
    expect(Math.abs(jeep.heaveRate)).toBeLessThan(0.05);
  });

  it('a flat tyre lets its corner down onto the folded rubber', () => {
    const pumped = run(started(), { key: 'on' }, 2).jeep;
    const flat = run(
      {
        ...started(),
        wheels: { ...started().wheels, FL: { ...started().wheels.FL, kPa: 0 } },
      },
      { key: 'on' },
      2,
    ).jeep;
    expect(tyreSag(flat.wheels.FL.kPa, flat.wheels.FL.load)).toBeGreaterThan(
      0.05,
    );
    const corner = (jeep: Jeep) =>
      jeep.heave +
      WHEEL_AT.FL.along * jeep.pitch +
      WHEEL_AT.FL.across * jeep.roll;
    expect(corner(flat)).toBeLessThan(corner(pumped) - 0.03);
  });

  it('reverses: in R with the clutch let in it backs away', () => {
    const off = { key: 'on' as const, handbrake: false, gear: 'R' as const };
    let jeep = run(started(), { ...off, clutch: 1 }, 0.3).jeep;
    jeep = run(jeep, { ...off, clutch: 0.8, throttle: 0.4 }, 1.5).jeep;
    jeep = run(jeep, { ...off, clutch: 0, throttle: 0.4 }, 2).jeep;
    expect(jeep.engine).toBe('running');
    expect(jeep.speed).toBeLessThan(-1);
  });

  it('over a rock under one front wheel the body rides up and settles, with no jolt from step to step', () => {
    // A 15 cm rock under the left front wheel's track, 3 m ahead.
    const rock: JeepWorld = {
      ...FLAT,
      heightAt: (x, z) =>
        Math.abs(x - 3) < 0.25 && Math.abs(z - WHEEL_AT.FL.across) < 0.2
          ? 0.15
          : 0,
    };
    let jeep: Jeep = { ...started(), speed: 1.5 };
    let biggest = 0;
    let highest = 0;
    const trace: number[] = [];
    for (let t = 0; t < 4; t += STEP) {
      const before = jeep.heave + WHEEL_AT.FL.along * jeep.pitch;
      jeep = stepJeep(
        jeep,
        {
          ...JEEP_IDLE,
          key: 'on',
          handbrake: false,
          gear: '1',
          clutch: 1,
          throttle: 0,
        },
        STEP,
        rock,
      );
      jeep = { ...jeep, speed: 1.5 };
      const corner = jeep.heave + WHEEL_AT.FL.along * jeep.pitch;
      biggest = Math.max(biggest, Math.abs(corner - before));
      trace.push(corner);
      highest = Math.max(highest, corner);
    }
    // Back and forth from one frame to the next (a shiver): the corner's way turning over and over.
    let turns = 0;
    for (let k = 2; k < trace.length; k += 1) {
      const a = (trace[k - 1] ?? 0) - (trace[k - 2] ?? 0);
      const b = (trace[k] ?? 0) - (trace[k - 1] ?? 0);
      if (a * b < 0 && Math.abs(a) > 0.0005 && Math.abs(b) > 0.0005) turns += 1;
    }
    // It rose over it (up its side at under 1 m/s), swayed and settled, and it is back down past it.
    expect(highest).toBeGreaterThan(0.03);
    expect(biggest).toBeLessThan(0.016);
    expect(turns).toBeLessThan(12);
    expect(Math.abs(jeep.heave)).toBeLessThan(0.01);
    expect(Math.abs(jeep.heaveRate)).toBeLessThan(0.02);
  });

  it('lifted on a diagonal, a hanging wheel hangs clear of the ground', () => {
    // The right front and left rear on a 40 cm ledge: the other two hang.
    const ledge: JeepWorld = {
      ...FLAT,
      heightAt: (x, z) => (x * z > 0 ? 0.4 : 0),
    };
    const jeep = run(started(), { handbrake: true }, 3, ledge).jeep;
    expect(jeep.wheels.FR.hang).toBe(0);
    expect(jeep.wheels.FL.hang + jeep.wheels.RR.hang).toBeGreaterThan(0.05);
  });

  it('loaded high (six aboard and luggage on the roof) it tips at a gentler turn than empty', () => {
    const empty = jeepLoad(newJeep());
    const loaded = jeepLoad({ ...newJeep(), people: 6, roof: CJ500D.roof });
    expect(loaded.height).toBeGreaterThan(empty.height + 0.05);
    expect(tippingLateral(loaded.height)).toBeLessThan(
      tippingLateral(empty.height),
    );
    // Flung into a hard turn at speed, the loaded one goes over.
    const fling = (jeep: Jeep) =>
      run(
        { ...jeep, speed: 50 / 3.6 },
        { key: 'on', handbrake: false, steer: CJ500D.lock },
        1.5,
      );
    const over = fling({ ...started(), people: 6, roof: CJ500D.roof });
    // Empty, it slides wide instead.
    expect(fling(started()).jeep.rolled).toBe(0);
    expect(over.events).toContain('rolled-over');
    expect(over.jeep.rolled).toBe(1);
  });

  it('parked on a 20% slope in first, engine off, it holds still; in neutral, handbrake off, it rolls', () => {
    const hill: JeepWorld = { ...FLAT, grade: -0.2 };
    const parked = newJeep();
    const held = run(parked, { gear: '1', handbrake: false }, 5, hill).jeep;
    expect(Math.hypot(held.x - parked.x, held.z - parked.z)).toBeLessThan(0.02);
    const loose = run(parked, { gear: 'N', handbrake: false }, 5, hill).jeep;
    expect(loose.speed).toBeGreaterThan(1);
    const braked = run(parked, { gear: 'N', handbrake: true }, 5, hill).jeep;
    expect(Math.hypot(braked.x - parked.x, braked.z - parked.z)).toBeLessThan(
      0.02,
    );
  });

  it('carries cargo in its tub (heavier on the rear) and tows a trailer that, reversed steering, jackknifes', () => {
    const laden = {
      ...newJeep(),
      cargo: { 'rice-sack': 6, 'gas-cylinder': 2 },
    };
    const before = jeepLoad(newJeep());
    const after = jeepLoad(laden);
    expect(after.mass).toBeCloseTo(before.mass + 360, 0);
    expect(after.along).toBeLessThan(before.along);
    const towing = { ...started(), trailer: { load: 300, heading: 0 } };
    expect(jeepLoad(towing).tongue).toBeGreaterThan(40);
    // Rolling back already, steered hard over.
    const back = -1.5 / CJ500D.wheelRadius;
    let reversing: Jeep = {
      ...towing,
      speed: -1.5,
      wheels: {
        FL: { ...towing.wheels.FL, spin: back },
        FR: { ...towing.wheels.FR, spin: back },
        RL: { ...towing.wheels.RL, spin: back },
        RR: { ...towing.wheels.RR, spin: back },
      },
    };
    const events: string[] = [];
    for (let t = 0; t < 8 && !reversing.jackknifed; t += STEP) {
      reversing = stepJeep(
        reversing,
        {
          ...JEEP_IDLE,
          key: 'on',
          handbrake: false,
          gear: 'R',
          clutch: 0.6,
          throttle: 0.35,
          steer: CJ500D.lock,
        },
        STEP,
        FLAT,
      );
      events.push(...reversing.events);
    }
    expect(events).toContain('jackknifed');
  });

  it('holds a steady 0.4 g turn at 65 km/h with its nose a couple of degrees into the turn, its wheels turned past the bicycle’s angle', () => {
    // Rolling at 18 m/s in fourth, its throttle held to keep the speed, its wheels at the steady turn's steer.
    const v = 18;
    const spin = v / CJ500D.wheelRadius;
    const rolling = started();
    let jeep: Jeep = {
      ...rolling,
      speed: v,
      engineSpin: spin * jeepRatio('4', rolling.transfer),
      wheels: {
        FL: { ...rolling.wheels.FL, spin },
        FR: { ...rolling.wheels.FR, spin },
        RL: { ...rolling.wheels.RL, spin },
        RR: { ...rolling.wheels.RR, spin },
      },
    };
    const pull = 0.4 * GRAVITY;
    const steer = steadySteer(
      JEEP_HANDLING,
      CJ500D.wheelbase,
      v,
      pull,
      CJ500D.lock,
      0.8,
    );
    expect(steer).toBeGreaterThan(
      1.8 * Math.atan((pull * CJ500D.wheelbase) / (v * v)),
    );
    let throttle = 0.4;
    for (let t = 0; t < 5; t += STEP) {
      throttle = Math.max(0, Math.min(1, throttle + (v - jeep.speed) * 0.02));
      jeep = stepJeep(
        jeep,
        {
          ...JEEP_IDLE,
          key: 'on',
          handbrake: false,
          gear: '4',
          throttle,
          steer,
        },
        STEP,
        FLAT,
      );
    }
    expect(jeep.rolled).toBe(0);
    expect(jeep.lateral / GRAVITY).toBeGreaterThan(0.33);
    expect(jeep.lateral / GRAVITY).toBeLessThan(0.45);
    expect(jeep.steered).toBeCloseTo(steer, 6);
    const degree = Math.PI / 180;
    expect(jeep.sideslip).toBeLessThan(-1 * degree);
    expect(jeep.sideslip).toBeGreaterThan(-4 * degree);
  });

  it('reversing with the wheels turned left swings its heading to the right', () => {
    const back = -2 / CJ500D.wheelRadius;
    const rolling = started();
    const reversing: Jeep = {
      ...rolling,
      speed: -2,
      wheels: {
        FL: { ...rolling.wheels.FL, spin: back },
        FR: { ...rolling.wheels.FR, spin: back },
        RL: { ...rolling.wheels.RL, spin: back },
        RR: { ...rolling.wheels.RR, spin: back },
      },
    };
    const { jeep } = run(
      reversing,
      { key: 'on', handbrake: false, gear: 'N', steer: CJ500D.lock },
      0.5,
    );
    expect(jeep.speed).toBeLessThan(0);
    expect(jeep.yawRate).toBeLessThan(0);
    expect(jeep.heading).toBeLessThan(0);
  });
});
