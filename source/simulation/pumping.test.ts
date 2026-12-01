import { describe, expect, it } from 'vitest';
import {
  PUMP,
  pumpFlow,
  SPIN,
  spinToward,
  stepTank,
  stepWell,
} from './pumping.js';

describe('pumping from a well', () => {
  it('gives its rated flow at its rated head, less higher up, none past shutoff', () => {
    expect(pumpFlow(1, PUMP.ratedHead)).toBeCloseTo(PUMP.ratedFlow, 6);
    expect(pumpFlow(1, 5)).toBeGreaterThan(PUMP.ratedFlow);
    expect(pumpFlow(1, PUMP.shutoffHead)).toBe(0);
    expect(pumpFlow(0, 5)).toBe(0);
  });
  it('slows on low voltage: a slower pump cannot lift as high', () => {
    expect(pumpFlow(0.8, 10)).toBeLessThan(pumpFlow(1, 10));
    expect(pumpFlow(0.6, 10)).toBe(0);
  });
  it('fills a tank and spills what it cannot hold', () => {
    const half = stepTank({ capacity: 500, litres: 0 }, 1, 250);
    expect(half.tank.litres).toBe(250);
    expect(half.spilled).toBe(0);
    const over = stepTank({ capacity: 500, litres: 490 }, 1, 30);
    expect(over.tank.litres).toBe(500);
    expect(over.spilled).toBeCloseTo(20, 6);
  });
  it('draws a well down and lets it recover', () => {
    const well = { depth: 2.4, rest: 2.4, area: 2.5 };
    const drawn = stepWell(well, 500, 1);
    expect(drawn.depth).toBeGreaterThan(2.55);
    let later = drawn;
    for (let minute = 0; minute < 120; minute += 1)
      later = stepWell(later, 0, 60);
    expect(later.depth).toBeCloseTo(2.4, 2);
  });
  it('lets a fan coast down slowly but a pump stop at once', () => {
    let fan = 1;
    let pump = 1;
    for (let t = 0; t < 10; t += 0.1) {
      fan = spinToward(fan, 0, 'fan', 0.1);
      pump = spinToward(pump, 0, 'pump', 0.1);
    }
    expect(fan).toBeGreaterThan(0.5);
    expect(pump).toBe(0);
    // The fan does stop in the end, about a minute after the power goes.
    for (let t = 10; t < 90; t += 0.1) fan = spinToward(fan, 0, 'fan', 0.1);
    expect(fan).toBe(0);
    expect(spinToward(0, 1, 'fan', SPIN.fan.up * 5)).toBeGreaterThan(0.99);
  });
});
