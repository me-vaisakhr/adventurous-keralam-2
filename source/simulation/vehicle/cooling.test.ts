import { describe, expect, it } from 'vitest';
import { boilingPoint, stepCooling, type CoolingSpec } from './cooling.js';

const RADIATOR: CoolingSpec = {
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
};
const idling = {
  burnLps: 0.9 / 3600,
  airSpeed: 0,
  running: true,
  air: 28,
  leak: 0,
};

describe('cooling', () => {
  it('warms up from cold at idle', () => {
    let state = { coolant: 28, water: 9 };
    for (let t = 0; t < 600; t += 1)
      state = stepCooling(RADIATOR, state.coolant, state.water, idling, 1);
    expect(state.coolant).toBeGreaterThan(40);
  });

  it('boils dry and overheats with a holed radiator', () => {
    let state: ReturnType<typeof stepCooling> = {
      coolant: 90,
      water: 9,
      boiling: false,
    };
    const working = { ...idling, burnLps: 4 / 3600, leak: 2 };
    for (let t = 0; t < 900; t += 1)
      state = stepCooling(RADIATOR, state.coolant, state.water, working, 1);
    expect(state.water).toBe(0);
    expect(state.coolant).toBeGreaterThan(RADIATOR.boils);
    expect(state.boiling).toBe(true);
  });

  it('cools a stopped engine towards the air', () => {
    let state = { coolant: 90, water: 9 };
    // One second at a time: a single 600 s Euler step would overshoot once the thermostat is open.
    const stopped = { ...idling, burnLps: 0, running: false };
    for (let t = 0; t < 600; t += 1)
      state = stepCooling(RADIATOR, state.coolant, state.water, stopped, 1);
    expect(state.coolant).toBeLessThan(90);
    expect(state.coolant).toBeGreaterThan(75);
  });

  it('without its pump (fan belt off) it hardly cools, and without its cap it boils sooner', () => {
    // One second at a time: a single 60 s Euler step would overshoot once the thermostat is open.
    const coast = { ...idling, burnLps: 0, airSpeed: 20 };
    let working = { coolant: 100, water: 9 };
    let noPump = { coolant: 100, water: 9 };
    for (let t = 0; t < 60; t += 1) {
      working = stepCooling(RADIATOR, working.coolant, working.water, coast, 1);
      noPump = stepCooling(
        RADIATOR,
        noPump.coolant,
        noPump.water,
        { ...coast, pump: false },
        1,
      );
    }
    expect(noPump.coolant).toBeGreaterThan(working.coolant + 5);
    expect(
      stepCooling(RADIATOR, 101, 9, { ...idling, capOff: true }, 1).boiling,
    ).toBe(true);
    expect(stepCooling(RADIATOR, 101, 9, idling, 1).boiling).toBe(false);
  });

  it('boils away faster with its cap off', () => {
    const hot = { ...idling, burnLps: 6 / 3600 };
    const capped = stepCooling(RADIATOR, 112, 9, hot, 1);
    const open = stepCooling(RADIATOR, 112, 9, { ...hot, capOff: true }, 1);
    expect(capped.boiling && open.boiling).toBe(true);
    expect(open.water).toBeLessThan(capped.water);
  });

  it('boils at its rated point with the cap on, at 100 °C with it off (never above the rated point)', () => {
    expect(boilingPoint(RADIATOR, false)).toBe(108);
    expect(boilingPoint(RADIATOR, true)).toBe(100);
    expect(boilingPoint({ ...RADIATOR, boils: 96 }, true)).toBe(96);
  });
});
