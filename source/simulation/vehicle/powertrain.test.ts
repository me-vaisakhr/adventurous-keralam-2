import { describe, expect, it } from 'vitest';
import {
  copyPowertrain,
  newPowertrain,
  SOUND,
  stepPowertrainFast,
  stepPowertrainSlow,
  type PowertrainHealth,
  type PowertrainInput,
  type PowertrainSpec,
  type PowertrainState,
} from './powertrain.js';
import { boilingPoint } from './cooling.js';
import { RPM } from './units.js';

type G = 'R' | 'N' | '1' | '2' | '3' | '4';
const SPEC: PowertrainSpec<G> = {
  engine: {
    published: {
      idle: 750,
      redline: 5000,
      torque: { nm: 108, rpm: 2500 },
      power: { kw: 41, rpm: 4200 },
    },
    idle: 750,
    stall: 350,
    launch: 1600,
    floorRpm: 150,
    inertia: 0.14,
    idleThrottle: 0.231,
    chokeOpening: 1.41,
    friction: { base: 4, perRpm: 0.0025 },
    pumping: 0.03,
    fillSlope: 0.51,
    wearLoss: 0.35,
    cylinders: 4,
    strokes: 4,
    fuel: 'petrol',
    perKwh: 0.34,
    density: 0.74,
    idleBurn: 0.9,
    catchAfter: {
      coldChoke: 0.9,
      cold: 15,
      warmChoke: 1.6,
      warm: 0.5,
      coldBelow: 45,
    },
  },
  electrics: {
    battery: { ah: 35 },
    charger: { kind: 'dynamo', amps: 16, cutIn: 900, full: 1600 },
    ignition: { kind: 'coil', amps: 3, minVolts: 8 },
    starter: { crankRpm: 240, amps: 160, minVolts: 10.2 },
    loads: {
      headlamps: 9,
      sidelamps: 2,
      brakeLamps: 3,
      indicators: 3,
      horn: 5,
      wipers: 3,
      dashLamps: 1,
      interiorLamp: 1,
    },
  },
  gearbox: {
    ratios: { R: -3.6, N: 0, '1': 3.6, '2': 2.2, '3': 1.4, '4': 1.0 },
    order: ['R', 'N', '1', '2', '3', '4'],
    pattern: 'gated',
    neutral: 'N',
    reverse: 'R',
  },
  finalDrive: 4.3,
  efficiency: 0.9,
  clutch: { grip: 170 },
  wheelInertia: 2.4,
  tank: { capacity: 34, reserve: 0, bowl: 0.0075, feedRate: 0.02, tap: false },
  cooling: {
    thermostat: 85,
    boils: 108,
    seizes: 128,
    heatShare: 0.35,
    still: 90,
    perSpeed: 28,
    fan: 150,
    litres: 9,
    capacity: 4186,
    iron: 15000,
    fuelEnergy: 0.74 * 44e6,
  },
  bumpStart: 500,
  runOn: { above: 95, seconds: 0.6 },
};

const INPUT: PowertrainInput = {
  driver: true,
  throttle: 0,
  clutch: 0,
  manualClutch: false,
  key: 'off',
  choke: false,
  tap: 'on',
  loads: {},
};
const ENV = { airSpeed: 0, air: 28, rain: 0, g: 0 };
const FAST = 2400;

interface Options {
  events?: string[];
  /** The driven wheels held turning at this speed (rad/s): 0 is a car on its brakes. */
  wheelSpin?: number;
  spec?: PowertrainSpec<G>;
  /** Called after each slow step with the state, the last drive torque (N·m) and the time (s). */
  onSlow?: (s: PowertrainState<G>, torque: number, time: number) => void;
}

/** Runs `seconds` with the wheel held at a speed: 40 fast steps to each slow one. Returns the state and last torque. */
function simulate(
  state: PowertrainState<G>,
  input: Partial<PowertrainInput>,
  seconds: number,
  { events = [], wheelSpin = 0, spec = SPEC, onSlow }: Options = {},
): { state: PowertrainState<G>; torque: number } {
  const s = copyPowertrain(state);
  const set = { ...INPUT, ...input };
  const dt = 1 / FAST;
  let torque = 0;
  for (let i = 0; i < seconds * FAST; i += 1) {
    torque = stepPowertrainFast(
      spec,
      s,
      set,
      { spin: wheelSpin, roadTorque: 0 },
      dt,
      events,
    );
    if (i % 40 === 39) {
      stepPowertrainSlow(spec, s, set, ENV, 40 * dt, events);
      onSlow?.(s, torque, (i + 1) * dt);
    }
  }
  return { state: s, torque };
}

/** Runs `seconds` with the wheel held at `wheelSpin` (still: a car on its brakes). */
function run(
  state: PowertrainState<G>,
  input: Partial<PowertrainInput>,
  seconds: number,
  events: string[] = [],
  wheelSpin = 0,
): PowertrainState<G> {
  return simulate(state, input, seconds, { events, wheelSpin }).state;
}
const warm = (): PowertrainState<G> => ({
  ...newPowertrain(SPEC, 20),
  coolant: 80,
});
const rpm = (s: PowertrainState<G>) => s.engineSpin * RPM;
const EMPTY = { petrol: 0, oil: 0, diesel: 0, water: 0 };
/** Started and idling a second. */
const idling = (): PowertrainState<G> =>
  run(run(warm(), { key: 'start' }, 1.5), { key: 'on' }, 1);

/** Sound but for `h`. */
const sick = (h: Partial<PowertrainHealth>) => ({
  health: { ...SOUND, ...h },
});

describe('powertrain', () => {
  it('cranks on the key, catches and settles to idle', () => {
    const events: string[] = [];
    const cranked = run(warm(), { key: 'start' }, 1.5, events);
    expect(events).toContain('cranking');
    expect(events).toContain('caught');
    const idling = run(cranked, { key: 'on' }, 3);
    expect(idling.phase).toBe('running');
    expect(rpm(idling)).toBeGreaterThan(600);
    expect(rpm(idling)).toBeLessThan(1100);
  });

  it('only clicks on a flat battery', () => {
    const events: string[] = [];
    const flat = { ...warm(), charge: 3 };
    const after = run(flat, { key: 'start' }, 2, events);
    expect(events).toContain('click');
    expect(after.phase).toBe('stopped');
  });

  it('will not catch cold without the choke in 14 s of cranking (only a long crank fires it), does at once with it', () => {
    const cold = newPowertrain(SPEC, 20);
    const cranked = run(cold, { key: 'start' }, 14);
    expect(cranked.phase).toBe('cranking');
    expect(run(cranked, { key: 'start' }, 1.5).phase).toBe('running');
    expect(run(cold, { key: 'start', choke: true }, 2).phase).toBe('running');
  });

  it('stalls when the clutch is dropped in gear against held wheels (Shift held)', () => {
    const events: string[] = [];
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on' }, 1);
    s.gear = '1';
    s = run(s, { key: 'on', manualClutch: true, clutch: 0 }, 2, events);
    expect(events).toContain('stalled');
    expect(s.phase).toBe('stopped');
  });

  it('does not stall in gear against held wheels with the automatic clutch, and says nothing as it was not moving', () => {
    const events: string[] = [];
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on' }, 1);
    s.gear = '1';
    s = run(s, { key: 'on' }, 2, events);
    expect(s.phase).toBe('running');
    expect(s.clutch).toBe(1);
    expect(events).not.toContain('auto-clutch:stopping');
  });

  it('notifies the automatic clutch again after the player has worked it with Shift', () => {
    // Rolling in first with the wheels turning the engine at 1000 rpm, then held still: it presses the clutch, saying so.
    const rolling = 1000 / RPM / (SPEC.gearbox.ratios['1'] * SPEC.finalDrive);
    const stop = (from: PowertrainState<G>, events: string[] = []) =>
      run(
        run(from, { key: 'on' }, 0.3, [], rolling),
        { key: 'on' },
        0.3,
        events,
      );
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on' }, 1);
    s.gear = '1';
    s = stop(s);
    expect(s.autoReason).toBe('stopping');
    s = run(s, { key: 'on', manualClutch: true, clutch: 1 }, 0.2);
    expect(s.autoReason).toBe('');
    const events: string[] = [];
    s = stop(s, events);
    expect(events).toContain('auto-clutch:stopping');
    expect(s.phase).toBe('running');
  });

  it('stops on key off, running on a moment when hot', () => {
    const events: string[] = [];
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on' }, 1);
    expect(run(s, { key: 'off' }, 1).phase).toBe('stopped');
    const hot = { ...s, coolant: 100 };
    const justAfter = run(hot, { key: 'off' }, 0.3, events);
    expect(events).toContain('run-on');
    expect(justAfter.phase).toBe('running');
    expect(run(justAfter, { key: 'off' }, 1).phase).toBe('stopped');
  });

  it('runs on the float bowl, then dies, when the tank runs dry', () => {
    const events: string[] = [];
    const s = idling();
    s.tank = { ...s.tank, load: EMPTY };
    expect(run(s, { key: 'on' }, 5).phase).toBe('running');
    const dead = run(s, { key: 'on' }, 60, events);
    expect(dead.phase).toBe('stopped');
    expect(events).toContain('out-of-fuel');
  });

  it('will not run on a third of diesel in its petrol, though its bowl refills', () => {
    const events: string[] = [];
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on' }, 1);
    s.tank = { ...s.tank, load: { petrol: 10, oil: 0, diesel: 5, water: 0 } };
    expect(run(s, { key: 'on' }, 1, events).phase).toBe('stopped');
    expect(events).toContain('out-of-fuel');
    expect(run(s, { key: 'start' }, 3).phase).not.toBe('running');
  });

  it('burns fuel and charges the battery while running', () => {
    let s = run(warm(), { key: 'start' }, 1.5);
    const before = { fuel: s.tank.load.petrol, charge: s.charge };
    s = run(s, { key: 'on', throttle: 0.3 }, 20, [], 0);
    expect(s.tank.load.petrol).toBeLessThan(before.fuel);
    expect(s.charge).toBeGreaterThan(before.charge);
  });

  it('bump-starts with the key on when the wheels turn it over', () => {
    const s: PowertrainState<G> = { ...warm(), gear: '2' };
    const events: string[] = [];
    const after = run(
      s,
      { key: 'on', manualClutch: true, clutch: 0 },
      1,
      events,
      30,
    );
    expect(events).toContain('caught');
    expect(after.phase).toBe('running');
  });

  it('gets no spark with the battery gone', () => {
    const noBattery: PowertrainSpec<G> = {
      ...SPEC,
      electrics: { ...SPEC.electrics, battery: { ah: 0 } },
    };
    const events: string[] = [];
    const after = simulate(newPowertrain(noBattery, 20), { key: 'start' }, 3, {
      events,
      spec: noBattery,
    }).state;
    expect(after.phase).not.toBe('running');
    expect(events).not.toContain('caught');
    const flat = run({ ...warm(), charge: 0 }, { key: 'start' }, 3, events);
    expect(flat.phase).not.toBe('running');
    expect(events).not.toContain('caught');
  });

  it('never catches cranked with no fuel at all', () => {
    const dry: PowertrainState<G> = {
      ...warm(),
      tank: { ...warm().tank, load: EMPTY, bowl: 0 },
    };
    const events: string[] = [];
    expect(run(dry, { key: 'start' }, 3, events).phase).not.toBe('running');
    expect(events).toContain('cranking');
    expect(events).not.toContain('caught');
  });

  it('boils with its water low and the coolant hot', () => {
    const events: string[] = [];
    const hot = { ...idling(), coolant: 107.5, water: 0.5 };
    run(hot, { key: 'on', throttle: 0.5 }, 5, events);
    expect(events).toContain('boiling');
  });

  it('runs down off faster than its friction and pumping alone, as the old car did (1.5 ×)', () => {
    const spinning: PowertrainState<G> = { ...warm(), engineSpin: 1000 / RPM };
    const dt = 1 / FAST;
    const s = copyPowertrain(spinning);
    stepPowertrainFast(SPEC, s, INPUT, { spin: 0, roadTorque: 0 }, dt, []);
    // The throttle is at its idle setting: friction, and pumping against the nearly shut throttle.
    const friction =
      SPEC.engine.friction.base +
      1000 * SPEC.engine.friction.perRpm +
      SPEC.engine.pumping * (1 - SPEC.engine.idleThrottle) * 1000;
    expect(spinning.engineSpin - s.engineSpin).toBeCloseTo(
      (1.5 * friction * dt) / SPEC.engine.inertia,
      6,
    );
  });

  it('sputters as the float bowl empties once the tank is dry', () => {
    // A bigger bowl, so it lasts long enough to watch; locked in top at 2500 rpm (the wheels held turning), full throttle.
    const spec: PowertrainSpec<G> = {
      ...SPEC,
      tank: { ...SPEC.tank, bowl: 0.03 },
    };
    const wheelSpin = 2500 / RPM / (1.0 * SPEC.finalDrive);
    const locked = {
      key: 'on',
      throttle: 1,
      manualClutch: true,
      clutch: 0,
    } as const;
    const s = simulate({ ...idling(), gear: '4' }, locked, 1, {
      wheelSpin,
    }).state;
    s.tank = { ...s.tank, load: EMPTY, bowl: spec.tank.bowl };
    const torques: { time: number; torque: number }[] = [];
    const events: string[] = [];
    simulate(s, locked, 60, {
      events,
      wheelSpin,
      spec,
      onSlow: (now, torque, time) => {
        if (now.phase === 'running') torques.push({ time, torque });
      },
    });
    expect(events).toContain('out-of-fuel');
    const first = torques[0];
    const last = torques[torques.length - 1];
    if (first === undefined || last === undefined)
      throw new Error('it never ran');
    expect(last.time - first.time).toBeGreaterThan(2.5);
    const twoBefore = torques.filter((t) => t.time <= last.time - 2).pop();
    if (twoBefore === undefined) throw new Error('no torque 2 s before');
    expect(first.torque).toBeGreaterThan(0);
    expect(twoBefore.torque).toBeLessThan(first.torque * 0.9);
  });

  it('stops running on when the float bowl empties', () => {
    const events: string[] = [];
    const s = idling();
    const hotDry = {
      ...s,
      coolant: 100,
      tank: { ...s.tank, load: EMPTY, bowl: 0 },
    };
    const after = run(hotDry, { key: 'off' }, 0.3, events);
    expect(events).toContain('run-on');
    expect(events).toContain('out-of-fuel');
    expect(after.phase).toBe('stopped');
  });

  it('holds the wheels through the clutch when seized, and turns not at all', () => {
    const seized: PowertrainState<G> = {
      ...warm(),
      phase: 'seized',
      gear: '2',
    };
    const out = simulate(
      seized,
      { key: 'on', manualClutch: true, clutch: 0 },
      1,
      { wheelSpin: 30 },
    );
    expect(out.state.engineSpin).toBe(0);
    expect(out.state.phase).toBe('seized');
    const ratio = SPEC.gearbox.ratios['2'] * SPEC.finalDrive;
    expect(out.torque).toBeLessThan(0);
    expect(Math.abs(out.torque)).toBeLessThanOrEqual(
      SPEC.clutch.grip * ratio * SPEC.efficiency + 1e-9,
    );
  });

  it('stops at once when it seizes', () => {
    const events: string[] = [];
    const s = { ...idling(), coolant: 127.9, water: 0.2 };
    const seen: { phase: string; spin: number }[] = [];
    simulate(s, { key: 'on', throttle: 1 }, 10, {
      events,
      onSlow: (now) => seen.push({ phase: now.phase, spin: now.engineSpin }),
    });
    expect(events).toContain('seized');
    const at = seen.findIndex((one) => one.phase === 'seized');
    expect(at).toBeGreaterThanOrEqual(0);
    // From the slow step it seizes on, the engine is a fixed shaft.
    for (const one of seen.slice(at))
      expect(one).toEqual({ phase: 'seized', spin: 0 });
  });

  it('only clunks on the key when seized: the starter cannot turn it (not the flat battery’s click)', () => {
    const seized: PowertrainState<G> = { ...warm(), phase: 'seized' };
    const events: string[] = [];
    const started = run(seized, { key: 'start' }, 1, events);
    expect(events).toContain('seized-crank');
    expect(events).not.toContain('click');
    expect(events).not.toContain('cranking');
    expect(started.phase).toBe('seized');
    expect(started.engineSpin).toBe(0);
    // It drains only what the ignition draws with the key on.
    expect(started.charge).toBeCloseTo(run(seized, { key: 'on' }, 1).charge, 9);
  });

  it('counts the time since it stopped, and zero while running', () => {
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on' }, 1);
    expect(s.stoppedFor).toBe(0);
    s = run(s, { key: 'off' }, 0.5);
    expect(s.stoppedFor).toBeGreaterThan(0.4);
    expect(s.stoppedFor).toBeLessThan(0.6);
  });

  it('records the system volts: the battery’s at rest, near 14 V charging, none with the battery out', () => {
    const rest = run(warm(), { key: 'on' }, 0.5);
    expect(rest.volts).toBeGreaterThan(12);
    expect(rest.volts).toBeLessThan(12.8);
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on', throttle: 0.3 }, 3);
    expect(s.charging).toBeGreaterThan(8);
    expect(s.volts).toBeGreaterThan(13.3);
    expect(s.volts).toBeLessThanOrEqual(14);
    const out = run(s, { key: 'on', ...sick({ battery: false }) }, 0.5);
    expect(out.volts).toBe(0);
  });

  it('records the dynamo current: none at rest, some when revved', () => {
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on' }, 1);
    expect(s.charging).toBeLessThan(0.5);
    s = run(s, { key: 'on', throttle: 0.2 }, 2);
    expect(s.charging).toBeGreaterThan(1);
  });

  it('backfires lifting off sharply at high revs on the choke', () => {
    const events: string[] = [];
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on', choke: true, throttle: 0.7 }, 1.5);
    expect(s.engineSpin * RPM).toBeGreaterThan(3000);
    run(s, { key: 'on', choke: true, throttle: 0 }, 0.2, events);
    expect(events).toContain('backfire');
  });

  it('does not backfire lifting off lean (no choke, no misfire)', () => {
    const events: string[] = [];
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on', throttle: 0.7 }, 1.5);
    // Revved past the backfire's revs, so the lift-off below is one that could pop.
    expect(s.engineSpin * RPM).toBeGreaterThan(3000);
    run(s, { key: 'on', throttle: 0 }, 0.2, events);
    expect(events).not.toContain('backfire');
  });
});

describe('powertrain failures', () => {
  it('with the battery out it neither cranks nor sparks, nor even clicks', () => {
    const events: string[] = [];
    const s = run(
      warm(),
      { key: 'start', ...sick({ battery: false }) },
      2,
      events,
    );
    expect(s.phase).not.toBe('running');
    expect(s.engineSpin).toBe(0);
    expect(events).not.toContain('click');
    expect(events).not.toContain('cranking');
    expect(s.charge).toBe(warm().charge);
  });

  it('with the battery out a running engine dies (coil ignition, no volts)', () => {
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on' }, 1);
    expect(run(s, { key: 'on', ...sick({ battery: false }) }, 1).phase).toBe(
      'stopped',
    );
  });

  it('with the fan belt off it does not charge and it overheats', () => {
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on', throttle: 0.3, ...sick({ fanBelt: false }) }, 3);
    expect(s.charging).toBe(0);
    const hot = run(
      { ...s, coolant: 95 },
      { key: 'on', throttle: 0.4, ...sick({ fanBelt: false }) },
      240,
    );
    expect(hot.coolant).toBeGreaterThan(SPEC.cooling.boils);
  });

  it('a holed radiator loses its water', () => {
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on', ...sick({ radiatorLeak: 3 }) }, 60);
    expect(s.water).toBeLessThan(SPEC.cooling.litres - 2);
  });

  it('with no spark it cranks but never catches', () => {
    const events: string[] = [];
    const s = run(
      warm(),
      { key: 'start', ...sick({ spark: false }) },
      3,
      events,
    );
    expect(events).toContain('cranking');
    expect(events).not.toContain('caught');
    expect(s.phase).not.toBe('running');
  });

  it('with no spark it does not bump-start either', () => {
    const s: PowertrainState<G> = { ...warm(), gear: '2' };
    const events: string[] = [];
    run(
      s,
      { key: 'on', manualClutch: true, clutch: 0, ...sick({ spark: false }) },
      1,
      events,
      30,
    );
    expect(events).not.toContain('caught');
  });

  it('a lead off: rough and weak, misfiring', () => {
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on' }, 1);
    const sound = run(s, { key: 'on', throttle: 1 }, 1.5);
    const three = run(
      s,
      { key: 'on', throttle: 1, ...sick({ firing: 0.75 }) },
      1.5,
    );
    expect(three.misfire).toBeGreaterThan(0.2);
    expect(three.engineSpin).toBeLessThan(sound.engineSpin);
  });

  it('with the cap off it boils at 100 °C and says so once, not every step', () => {
    expect(boilingPoint(SPEC.cooling, false)).toBe(SPEC.cooling.boils);
    expect(boilingPoint(SPEC.cooling, true)).toBe(100);
    // A fresh events list each slow step (the frame's), counting every 'boiling': it crosses 100 °C and stays hot.
    let s: PowertrainState<G> = { ...idling(), coolant: 99.8, water: 0.5 };
    let boilings = 0;
    const input = {
      ...INPUT,
      key: 'on' as const,
      ...sick({ radiatorCap: false }),
    };
    for (let i = 0; i < 600; i += 1) {
      const step = copyPowertrain(s);
      const events: string[] = [];
      stepPowertrainSlow(SPEC, step, input, ENV, 1 / 60, events);
      if (events.includes('boiling')) boilings += 1;
      s = step;
    }
    expect(s.coolant).toBeGreaterThan(100);
    expect(s.coolant).toBeLessThan(SPEC.cooling.boils);
    expect(boilings).toBe(1);
  });

  it('with every lead off it cranks but never catches, by the starter or a bump start', () => {
    const events: string[] = [];
    const dead = sick({ firing: 0 });
    const s = run(warm(), { key: 'start', ...dead }, 3, events);
    expect(events).toContain('cranking');
    expect(events).not.toContain('caught');
    expect(events).not.toContain('stalled');
    expect(s.phase).not.toBe('running');
    const bumped: string[] = [];
    run(
      { ...warm(), gear: '2' },
      { key: 'on', manualClutch: true, clutch: 0, ...dead },
      1,
      bumped,
      30,
    );
    expect(bumped).not.toContain('caught');
  });

  it('run without oil it knocks, then seizes', () => {
    const events: string[] = [];
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on', throttle: 0.4, ...sick({ oil: 0 }) }, 240, events);
    expect(events).toContain('knocking');
    expect(events).toContain('seized');
    expect(s.phase).toBe('seized');
    expect(s.engineSpin).toBe(0);
  });

  it('run without oil at idle it seizes within 240 s too', () => {
    const events: string[] = [];
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on', ...sick({ oil: 0 }) }, 240, events);
    expect(events).toContain('knocking');
    expect(s.phase).toBe('seized');
  });

  it('does not knock on a full sump, however worn', () => {
    const events: string[] = [];
    const s = { ...idling(), wear: 0.8 };
    run(s, { key: 'on', throttle: 0.4 }, 2, events);
    expect(events).not.toContain('knocking');
  });

  it('a clogged air filter runs rich; none at all wears it out faster', () => {
    let s = run(warm(), { key: 'start' }, 1.5);
    s = run(s, { key: 'on' }, 1);
    expect(
      run(s, { key: 'on', ...sick({ airFilter: 0.1 }) }, 1).misfire,
    ).toBeGreaterThan(0.1);
    const bare = run(
      s,
      {
        key: 'on',
        throttle: 0.5,
        ...sick({ airFilter: 0, airFilterFitted: false }),
      },
      120,
    );
    const filtered = run(s, { key: 'on', throttle: 0.5 }, 120);
    expect(bare.wear).toBeGreaterThan(filtered.wear);
  });

  it('with the clutch cable broken the clutch stays in: it stalls in gear against held wheels', () => {
    const events: string[] = [];
    const s = { ...idling(), gear: '1' as const };
    const after = run(
      s,
      { key: 'on', ...sick({ clutchCable: false }) },
      2,
      events,
    );
    expect(after.clutch).toBe(0);
    expect(after.autoReason).toBe('');
    expect(events).toContain('stalled');
    expect(events.some((e) => e.startsWith('auto-clutch:'))).toBe(false);
  });

  it('a worn clutch plate slips under load', () => {
    // Locked in top at 2500 rpm (the wheels held turning), full throttle, the clutch up.
    const wheelSpin = 2500 / RPM / (1.0 * SPEC.finalDrive);
    const locked = {
      key: 'on',
      throttle: 1,
      manualClutch: true,
      clutch: 0,
    } as const;
    const start: PowertrainState<G> = { ...idling(), gear: '4', slipWork: 0 };
    const sound = simulate(start, locked, 1, { wheelSpin });
    const worn = simulate(
      start,
      { ...locked, ...sick({ clutchPlate: 0.05 }) },
      1,
      { wheelSpin },
    );
    expect(worn.state.slipWork).toBeGreaterThan(sound.state.slipWork * 2);
    expect(worn.torque).toBeLessThan(sound.torque);
    expect(Math.abs(worn.torque)).toBeLessThanOrEqual(
      (0.4 + 0.6 * 0.05) *
        SPEC.clutch.grip *
        SPEC.finalDrive *
        SPEC.efficiency +
        1e-9,
    );
  });

  it('with the clutch plate gone nothing is driven: the clutch has no grip at all', () => {
    const wheelSpin = 2500 / RPM / (1.0 * SPEC.finalDrive);
    const start: PowertrainState<G> = { ...idling(), gear: '4', slipWork: 0 };
    const out = simulate(
      start,
      {
        key: 'on',
        throttle: 1,
        manualClutch: true,
        clutch: 0,
        ...sick({ clutchPlate: 0 }),
      },
      1,
      { wheelSpin },
    );
    expect(Math.abs(out.torque)).toBe(0);
    expect(out.state.slipWork).toBe(0);
  });

  it('with the driveline broken nothing reaches the wheels: the engine runs free in gear', () => {
    const events: string[] = [];
    const s = { ...idling(), gear: '1' as const };
    const out = simulate(
      s,
      { key: 'on', throttle: 0.5, ...sick({ driveline: false }) },
      1,
      { events },
    );
    expect(out.torque).toBe(0);
    expect(out.state.phase).toBe('running');
    expect(rpm(out.state)).toBeGreaterThan(2500);
    expect(events).toContain('no-drive');
  });

  it('a seized gearbox passes no drive and holds the engine through the clutch', () => {
    const events: string[] = [];
    const s: PowertrainState<G> = {
      ...idling(),
      gear: '2',
      gearboxSeized: true,
    };
    const out = simulate(s, { key: 'on', manualClutch: true, clutch: 0 }, 2, {
      events,
      wheelSpin: 30,
    });
    expect(out.torque).toBe(0);
    expect(out.state.phase).toBe('stopped');
    expect(events).toContain('stalled');
  });

  it('run without gearbox oil the gearbox whines, wears and seizes', () => {
    // In second, the wheels held turning at about 2000 rpm, the clutch up.
    const wheelSpin = 2000 / RPM / (2.2 * SPEC.finalDrive);
    const driving = {
      key: 'on',
      throttle: 0.3,
      manualClutch: true,
      clutch: 0,
    } as const;
    const start: PowertrainState<G> = { ...idling(), gear: '2' };
    const events: string[] = [];
    const dry = simulate(
      start,
      { ...driving, ...sick({ gearboxOil: 0 }) },
      10,
      { events, wheelSpin },
    ).state;
    expect(dry.gearboxWear).toBeGreaterThan(0.01);
    expect(events).toContain('gearbox-whine');
    const oiled = simulate(start, driving, 10, { wheelSpin }).state;
    expect(oiled.gearboxWear).toBe(0);
    const nearlyGone = simulate(
      { ...start, gearboxWear: 0.99 },
      { ...driving, ...sick({ gearboxOil: 0 }) },
      10,
      { events, wheelSpin },
    ).state;
    expect(nearlyGone.gearboxSeized).toBe(true);
    expect(events).toContain('gearbox-seized');
  });

  it('a car held in gear with the clutch down wears and whines no gearbox, however dry', () => {
    const wheelSpin = 2000 / RPM / (2.2 * SPEC.finalDrive);
    const events: string[] = [];
    const held = simulate(
      { ...idling(), gear: '2' },
      {
        key: 'on',
        throttle: 0.3,
        manualClutch: true,
        clutch: 1,
        ...sick({ gearboxOil: 0 }),
      },
      10,
      { events, wheelSpin },
    ).state;
    expect(held.clutch).toBe(1);
    expect(held.gearboxWear).toBe(0);
    expect(events).not.toContain('gearbox-whine');
  });

  it('keeps the fuel misfire and adds dead cylinders and a clogged filter to it', () => {
    const s = idling();
    expect(s.fuelMisfire).toBe(0);
    const both = run(
      s,
      { key: 'on', ...sick({ firing: 0.75, airFilter: 0.1 }) },
      0.5,
    );
    expect(both.misfire).toBeCloseTo(0.25 + 0.15, 9);
    expect(both.fuelMisfire).toBe(0);
  });
});
