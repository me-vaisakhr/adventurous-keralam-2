import { describe, expect, it } from 'vitest';
import { GAUGES_AT_REST, stepGauges, type GaugeInput } from './gauges.js';

const on: GaugeInput = {
  ignition: true,
  speedKmh: 60,
  fuelShare: 0.5,
  coolant: 85,
  charging: true,
  oilPressure: true,
  slosh: 0,
  odometerKm: 12_345.6,
};
const run = (input: GaugeInput, seconds: number) => {
  let g = GAUGES_AT_REST;
  for (let t = 0; t < seconds; t += 1 / 60) g = stepGauges(g, input, 1 / 60);
  return g;
};

describe('gauges', () => {
  it('rise to what they read, damped, with the key on', () => {
    const early = run(on, 0.5);
    expect(early.fuel).toBeGreaterThan(0);
    expect(early.fuel).toBeLessThan(0.5);
    const settled = run(on, 20);
    expect(settled.fuel).toBeCloseTo(0.5, 2);
    expect(settled.temp).toBeCloseTo(85, 0);
    expect(settled.speed).toBeCloseTo(60, 0);
  });

  it('fall to rest with the key off, but the speedometer still reads', () => {
    const off = run({ ...on, ignition: false }, 20);
    expect(off.fuel).toBeCloseTo(0, 2);
    expect(off.temp).toBeCloseTo(GAUGES_AT_REST.temp, 0);
    expect(off.speed).toBeCloseTo(60, 0);
    expect(off.chargeLamp).toBe(false);
    expect(off.oilLamp).toBe(false);
  });

  it('light the charge and oil lamps with the key on and the engine stopped', () => {
    const g = run(
      { ...on, charging: false, oilPressure: false, speedKmh: 0 },
      0.1,
    );
    expect(g.chargeLamp).toBe(true);
    expect(g.oilLamp).toBe(true);
  });

  it('leans the fuel needle under sustained slosh, up speeding up', () => {
    const steady = run(on, 20).fuel;
    expect(run({ ...on, slosh: 0.5 }, 20).fuel).toBeGreaterThan(steady + 0.005);
    expect(run({ ...on, slosh: -0.5 }, 20).fuel).toBeLessThan(steady - 0.005);
  });

  it('is not poisoned by a reading that is not a number', () => {
    let g = run(on, 5);
    g = stepGauges(
      g,
      {
        ...on,
        slosh: Number.NaN,
        fuelShare: Number.NaN,
        coolant: Infinity,
        speedKmh: Number.NaN,
      },
      1 / 60,
    );
    for (const value of [g.fuel, g.temp, g.speed])
      expect(Number.isFinite(value)).toBe(true);
    for (let k = 0; k < 20 * 60; k += 1) g = stepGauges(g, on, 1 / 60);
    expect(g.fuel).toBeCloseTo(0.5, 2);
    expect(g.temp).toBeCloseTo(85, 0);
    expect(g.speed).toBeCloseTo(60, 0);
  });

  it('never reads past full or below empty, sloshing', () => {
    expect(run({ ...on, fuelShare: 1, slosh: 1 }, 30).fuel).toBeLessThanOrEqual(
      1,
    );
    expect(
      run({ ...on, fuelShare: 0, slosh: -1 }, 30).fuel,
    ).toBeGreaterThanOrEqual(0);
  });

  it('keeps the temperature needle on its stop with a cold engine and the key on', () => {
    let g = GAUGES_AT_REST;
    for (let k = 0; k < 20 * 60; k += 1) {
      g = stepGauges(g, { ...on, coolant: 25 }, 1 / 60);
      expect(g.temp).toBeGreaterThanOrEqual(GAUGES_AT_REST.temp);
    }
  });

  it('reads the same stepped once a second as sixty times', () => {
    let fine = GAUGES_AT_REST;
    for (let k = 0; k < 60; k += 1) fine = stepGauges(fine, on, 1 / 60);
    const coarse = stepGauges(GAUGES_AT_REST, on, 1);
    expect(Math.abs(coarse.speed - fine.speed)).toBeLessThan(1e-6);
    expect(Math.abs(coarse.fuel - fine.fuel)).toBeLessThan(1e-6);
    expect(Math.abs(coarse.temp - fine.temp)).toBeLessThan(1e-6);
  });

  it('does not move backwards in time', () => {
    const g = run(on, 1);
    expect(stepGauges(g, { ...on, speedKmh: 0 }, -1)).toMatchObject({
      speed: g.speed,
      fuel: g.fuel,
      temp: g.temp,
    });
  });

  it('reads the odometer with or without the key', () => {
    expect(stepGauges(GAUGES_AT_REST, on, 1 / 60).odometer).toBe(12_345.6);
    expect(
      stepGauges(GAUGES_AT_REST, { ...on, ignition: false }, 1 / 60).odometer,
    ).toBe(12_345.6);
  });
});
