import { describe, expect, it } from 'vitest';
import type { CrashBody, CrashOutcome, CrashSeat } from '../../crash.js';
import { newBus, type Bus } from '../../bus.js';
import { BUS_FOOTPRINT } from '../specs/bus.js';
import { LEYLAND_COMET } from '../specs/leyland-comet.js';
import {
  heavyCrash,
  heavyCrashSeats,
  heavyDieselSpec,
  heavyIdle,
  heavyInput,
  heavyRatio,
  heavySetup,
  heavyTakeOutcome,
  heavyWheels,
  type HeavyTypes,
} from './heavy.js';

type Gear = 'N' | '1';
const CHASSIS = { gears: { N: 0, '1': 7 }, axle: 6, lock: 0.6 };
const setup = heavySetup<Gear, HeavyTypes<Gear>>(CHASSIS, 5);
const input = (steer: number, gear: Gear = '1') => ({
  ...heavyInput(heavyIdle<Gear>('N'), [true], newBus('ksrtc').load),
  gear,
  steer,
  brake: 0.3,
});

const outcome = (deltaV: number, stalls: boolean): CrashOutcome => ({
  deltaV,
  peakG: 0,
  crush: 0,
  broken: [],
  occupants: [],
  lurch: { pitch: 0, roll: 0, heave: 0 },
  stalls,
});

describe('the heavy kit', () => {
  it('parks in neutral with the key off and the handbrake on, its wheels new at the pressure given', () => {
    expect(heavyIdle<Gear>('N')).toMatchObject({
      gear: 'N',
      key: 'off',
      handbrake: true,
      manualClutch: true,
      throttle: 0,
    });
    const wheels = heavyWheels(600);
    expect(Object.keys(wheels)).toEqual(['FL', 'FR', 'RL', 'RR']);
    expect(wheels.FL).toMatchObject({ kPa: 600, spin: 0, ruined: false });
    expect(wheels.FL).not.toBe(wheels.FR);
  });

  it('builds the input with no driver of its own and the weight given', () => {
    const load = newBus('ksrtc').load;
    const made = heavyInput(heavyIdle<Gear>('N'), [true, false], load);
    expect(made.driver).toBe(false);
    expect(made.seats).toEqual([true, false]);
    expect(made.load).toBe(load);
  });

  it('drives the rear axle through gear × axle, steers within its lock, half of it bent', () => {
    expect(heavyRatio(CHASSIS, '1')).toBe(42);
    const bus = newBus('ksrtc');
    const straight = setup(bus, input(2));
    expect(straight).toMatchObject({
      driven: 'rear',
      ratio: 42,
      drag: 5,
      brake: 0.3,
      towed: 0,
    });
    expect(straight.steer).toBeCloseTo(0.6);
    expect(setup(bus, input(0, 'N')).ratio).toBe(0);
    const bent: Bus = { ...bus, broken: ['steering', 'wheel-RL'] };
    const pulled = setup(bent, input(2));
    expect(pulled.steer).toBeCloseTo(0.3);
    expect(pulled.bent).toEqual({ FL: false, FR: false, RL: true, RR: false });
    // The bent linkage pulls it left with the wheel straight.
    expect(setup(bent, input(0)).steer).toBeGreaterThan(0);
  });

  it('keeps each diesel its own engine, battery and launch, the rest shared', () => {
    const own = {
      engine: LEYLAND_COMET.engine,
      diesel: LEYLAND_COMET.diesel,
      battery: LEYLAND_COMET.battery,
      launch: 1100,
    };
    const spec = heavyDieselSpec(own);
    expect(spec.launch).toBe(1100);
    expect(heavyDieselSpec({ ...own, launch: 1000 }).launch).toBe(1000);
    expect(spec.battery).toEqual({
      capacity: LEYLAND_COMET.battery.capacity,
      charge: LEYLAND_COMET.battery.charge,
    });
    expect(spec.chargesAbove).toBe(900);
    expect(spec.cooling.seizes).toBe(120);
  });

  it('takes a blow: worn by it (at most 0.6 a blow, 1 in all), a running engine stalled', () => {
    const bus = { ...newBus('ksrtc'), engine: 'running' as const, events: [] };
    heavyTakeOutcome(bus, outcome(100, true));
    expect(bus.damage).toBeCloseTo(0.6);
    expect(bus.engine).toBe('stopped');
    expect(bus.events).toEqual(['stalled', 'crash']);
    heavyTakeOutcome(bus, outcome(100, false));
    heavyTakeOutcome(bus, outcome(100, false));
    expect(bus.damage).toBe(1);
  });

  it('seats those aboard, the thrown gone', () => {
    const places: CrashSeat[] = [0, 1, 2].map((k) => ({
      along: k,
      across: 0,
      height: 1,
      facing: 'forward',
      holding: false,
    }));
    const seats = heavyCrashSeats(() => [true, true, false], places);
    const { index } = seats({ thrown: [true, false, false] });
    expect(index).toEqual([1]);
  });

  it('goes over onto its side by its own figures: dented, worn, a crash on its record', () => {
    const body: CrashBody = {
      mass: 9000,
      stiffness: { front: 3.5e6, rear: 2.5e6, side: 1.2e6 },
      open: false,
      engine: 'front',
      parts: [],
    };
    const crash = heavyCrash<Bus>({
      circles: () => [],
      footprint: BUS_FOOTPRINT,
      crashBody: () => body,
      seats: () => ({ seats: [], index: [] }),
      wheelRadius: () => 0.5,
      side: { width: 2.4, height: 1.8, seed: 19 },
    });
    const bus: Bus = { ...newBus('ksrtc'), speed: 6, events: [] };
    crash.overturned(bus, 1, 1.4);
    expect(bus.crashes).toBe(1);
    expect(bus.damage).toBeGreaterThanOrEqual(0.4);
    expect(bus.events).toContain('crash');
    expect(bus.body).not.toEqual(newBus('ksrtc').body);
  });
});
