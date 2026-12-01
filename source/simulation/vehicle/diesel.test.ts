import { describe, expect, it } from 'vitest';
import {
  chambersHot,
  dieselFed,
  dieselTorque,
  governorRack,
  stepGlow,
} from './diesel.js';
import { JEEP_DIESEL, JEEP_ENGINE } from './specs/jeep.js';

describe('the diesel add-on', () => {
  it('heats its glow plugs on the key in 8 s and they cool off it; hot plugs or a warm engine fire it', () => {
    let glow = 0;
    for (let t = 0; t < 8; t += 0.1)
      glow = stepGlow(JEEP_DIESEL, glow, true, 0.1);
    expect(glow).toBeCloseTo(1, 5);
    expect(chambersHot(JEEP_DIESEL, glow, 20)).toBe(true);
    expect(
      chambersHot(JEEP_DIESEL, stepGlow(JEEP_DIESEL, 0.5, false, 5), 20),
    ).toBe(false);
    expect(chambersHot(JEEP_DIESEL, 0, 60)).toBe(true);
  });

  it('the governor holds idle, gives the pedal, and cuts the fuel over the redline', () => {
    expect(governorRack(JEEP_DIESEL, 800, 0)).toBeCloseTo(0.05, 6);
    expect(governorRack(JEEP_DIESEL, 600, 0)).toBeGreaterThan(0.05);
    expect(governorRack(JEEP_DIESEL, 2000, 0.6)).toBe(0.6);
    expect(governorRack(JEEP_DIESEL, 4650, 1)).toBe(0);
  });

  it('makes torque by its rack (no throttle plate), less worn', () => {
    const full = dieselTorque(JEEP_ENGINE, 2500, 1);
    expect(dieselTorque(JEEP_ENGINE, 2500, 0.5)).toBeCloseTo(full / 2, 6);
    expect(dieselTorque(JEEP_ENGINE, 2500, 1, 1)).toBeCloseTo(full * 0.7, 6);
    expect(dieselTorque(JEEP_ENGINE, 50, 1)).toBe(0);
  });

  it('is fed only with diesel in the tank and no air in its lines', () => {
    expect(dieselFed(10, false)).toBe(true);
    expect(dieselFed(0, false)).toBe(false);
    expect(dieselFed(10, true)).toBe(false);
  });
});
