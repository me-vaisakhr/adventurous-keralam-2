import { describe, expect, it } from 'vitest';
import { KIT_WHEELBASE, newKitLook, stepKitLook, STEER_RATE } from './kit-look.js';

const STEP = 0.1;

/** `seconds` of a steady turn at `speed` m/s and `yaw` rad/s (+ left), from heading 0. */
function bend(kind: Parameters<typeof stepKitLook>[1], speed: number, yaw: number, seconds: number) {
  const look = newKitLook(0);
  let heading = 0;
  const out: { steer: number; lean: number }[] = [];
  for (let k = 0; k < seconds / STEP; k += 1) {
    heading += yaw * STEP;
    stepKitLook(look, kind, heading, speed, STEP);
    out.push({ steer: look.steer, lean: look.lean });
  }
  return { look, out };
}

describe('the look of a vehicle the kit moves (live check 2026-11-15: bars straight in a bend)', () => {
  it('steers into a bend as its wheelbase and yaw rate ask (an auto into the north leg)', () => {
    const { look } = bend('auto', 3, 0.17, 3);
    expect(look.steer).toBeCloseTo(Math.atan((KIT_WHEELBASE.auto * 0.17) / 3), 3);
    expect(bend('auto', 3, -0.17, 3).look.steer).toBeLessThan(-0.05);
    expect(look.lean).toBe(0);
  });

  it('leans a two-wheeler into the bend, + right on the wire', () => {
    const left = bend('motorbike', 8, 0.3, 3).look;
    expect(left.lean).toBeCloseTo(-Math.atan((8 * 0.3) / 9.81), 2);
    expect(bend('bicycle', 4, -0.3, 3).look.lean).toBeGreaterThan(0.05);
  });

  it('turns the bars no faster than a hand would, and never past the lock', () => {
    const { out } = bend('auto', 1, 0.6, 3);
    let last = 0;
    for (const { steer } of out) {
      expect(Math.abs(steer - last)).toBeLessThanOrEqual(STEER_RATE * STEP + 1e-9);
      last = steer;
    }
    expect(last).toBeCloseTo(Math.atan(KIT_WHEELBASE.auto / 4), 3);
  });

  it('backing, steers the way that turns it so', () => {
    expect(bend('car', -1.2, 0.15, 3).look.steer).toBeLessThan(-0.05);
  });

  it('straightens the bars below a crawl', () => {
    const look = newKitLook(0);
    look.steer = 0.4;
    stepKitLook(look, 'auto', 0.05, 0.2, STEP);
    expect(look.steer).toBeCloseTo(0.4 - STEER_RATE * STEP, 6);
    for (let k = 0; k < 10; k += 1) stepKitLook(look, 'auto', 0.05, 0.2, STEP);
    expect(look.steer).toBe(0);
  });
});
