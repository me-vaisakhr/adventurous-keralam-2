import { describe, expect, it } from 'vitest';
import { curvePeaks } from '../engine-curve.js';
import {
  catchOpening,
  crankingNeeded,
  engineFriction,
  engineTorque,
  firingHz,
  fuelBurn,
  throttleOpening,
  type EngineSpec,
} from './engine.js';

const B_SERIES: EngineSpec = {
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
  idleThrottle: 0.058,
  chokeOpening: 1.6,
  friction: { base: 4, perRpm: 0.0025 },
  pumping: 0.004,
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
};

describe('engine', () => {
  it('makes its published figures net at full throttle', () => {
    const peaks = curvePeaks(
      (rpm) =>
        engineTorque(B_SERIES, rpm, 1) - engineFriction(B_SERIES, rpm, 1),
      750,
      5000,
    );
    expect(peaks.torque.nm).toBeCloseTo(108, 0);
    expect(Math.abs(peaks.torque.rpm - 2500)).toBeLessThan(150);
    expect(peaks.power.kw / 41).toBeGreaterThan(0.98);
    expect(peaks.power.kw / 41).toBeLessThan(1.02);
  });

  it('makes nothing below its floor and less when worn', () => {
    expect(engineTorque(B_SERIES, 100, 1)).toBe(0);
    expect(engineTorque(B_SERIES, 2500, 1, 1)).toBeCloseTo(
      engineTorque(B_SERIES, 2500, 1) * 0.65,
    );
  });

  it('opens from the idle setting, more with the choke', () => {
    expect(throttleOpening(B_SERIES, 0, false)).toBeCloseTo(0.058);
    expect(throttleOpening(B_SERIES, 0, true)).toBeCloseTo(0.0928);
    expect(throttleOpening(B_SERIES, 1, false)).toBe(1);
  });

  it('fires twice a turn on four cylinders (four-stroke)', () => {
    expect(firingHz(B_SERIES, 800)).toBeCloseTo(26.67, 1);
    expect(firingHz({ ...B_SERIES, cylinders: 1, strokes: 2 }, 3000)).toBe(50);
  });

  it('brakes itself with the throttle shut (pumping), wide open no more than its friction', () => {
    expect(engineFriction(B_SERIES, 3000, 1)).toBeCloseTo(4 + 0.0025 * 3000);
    expect(engineFriction(B_SERIES, 3000, 0)).toBeCloseTo(
      4 + 0.0025 * 3000 + 0.004 * 3000,
    );
    expect(engineFriction(B_SERIES, 3000, 0.5)).toBeCloseTo(
      4 + 0.0025 * 3000 + 0.004 * 0.5 * 3000,
    );
    // Shut, it brakes harder the faster it turns.
    expect(engineFriction(B_SERIES, 5000, 0)).toBeGreaterThan(
      engineFriction(B_SERIES, 1000, 0) * 3,
    );
  });

  it('needs long cranking cold without the choke', () => {
    expect(crankingNeeded(B_SERIES, 20, false, 0)).toBe(15);
    expect(crankingNeeded(B_SERIES, 20, true, 0)).toBe(0.9);
    expect(crankingNeeded(B_SERIES, 80, false, 0)).toBe(0.5);
    expect(crankingNeeded(B_SERIES, 80, false, 1)).toBe(2);
  });

  it('burns by work done plus an idle', () => {
    expect(fuelBurn(B_SERIES, 0, false)).toBe(0);
    expect(fuelBurn(B_SERIES, 0, true)).toBeCloseTo(0.9 / 3600);
    expect(fuelBurn(B_SERIES, 20_000, true)).toBeCloseTo(
      (20 * 0.34) / 0.74 / 3600 + 0.9 / 3600,
    );
  });
  it('breathes through the catch flare as it catches, falling to the throttle over its time', () => {
    const flaring = {
      ...B_SERIES,
      catchFlare: { opening: 0.8, seconds: 0.75 },
    };
    expect(catchOpening(flaring, 0.06, 0)).toBeCloseTo(0.8);
    expect(catchOpening(flaring, 0.06, 0.375)).toBeCloseTo(0.4);
    expect(catchOpening(flaring, 0.06, 0.75)).toBe(0.06);
    // A pedal wider than the flare wins; without a flare it is the throttle's.
    expect(catchOpening(flaring, 0.9, 0.1)).toBe(0.9);
    expect(catchOpening(B_SERIES, 0.06, 0)).toBe(0.06);
  });
});
