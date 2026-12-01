import { describe, expect, it } from 'vitest';
import {
  AUTO_CLUTCH,
  startDip,
  stepAutoClutch,
  type AutoClutch,
  type AutoClutchInput,
} from './auto-clutch.js';

// Idle 750 and launch 1600: it re-opens below 900 (1.2 × idle) and is fully engaged from 1125 (1.5 × idle).
const input: AutoClutchInput = {
  throttle: 0,
  rpm: 750,
  lockedRpm: 0,
  idle: 750,
  launch: 1600,
  neutral: false,
};
// Fresh each time: the step works the state it is given.
const idle = (): AutoClutch => ({
  dip: 0,
  engaged: false,
  moving: 0,
  reason: undefined,
});
// Engaged, it has been moving (as each step with the wheels past 1.2 × idle leaves it).
const engaged = (): AutoClutch => ({
  dip: 0,
  engaged: true,
  moving: AUTO_CLUTCH.movingFor,
  reason: undefined,
});

/** One step from `state`: the pedal, and the state as the step left it. */
function step(
  state: AutoClutch,
  over: Partial<AutoClutchInput>,
  seconds = 1 / 60,
): { pedal: number; state: AutoClutch } {
  const pedal = stepAutoClutch(state, { ...input, ...over }, seconds);
  return { pedal, state };
}

describe('automatic clutch', () => {
  it('holds the pedal down through a gear change, then lets it up', () => {
    const state = engaged();
    startDip(state);
    const during = step(state, { lockedRpm: 2500 }, 0.1);
    expect(during.pedal).toBe(1);
    expect(state.reason).toBe('shift');
    expect(state.engaged).toBe(true);
    for (let t = 0; t < AUTO_CLUTCH.dip; t += 0.1)
      stepAutoClutch(state, { ...input, lockedRpm: 2500 }, 0.1);
    expect(stepAutoClutch(state, { ...input, lockedRpm: 2500 }, 0.1)).toBe(0);
  });

  it('keeps the dip down for its 0.35 s', () => {
    const pedals: number[] = [];
    const state = idle();
    startDip(state);
    for (let i = 0; i <= 8; i += 1)
      pedals.push(stepAutoClutch(state, { ...input, lockedRpm: 1200 }, 0.05));
    // Steps begin at 0, 0.05 … 0.30 s: all down. The step beginning at 0.40 s is up (and engaged, at 1200 rpm).
    expect(pedals.slice(0, 7)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(stepAutoClutch(state, { ...input, lockedRpm: 1200 }, 0.05)).toBe(0);
    expect(state.reason).toBeUndefined();
    expect(state.engaged).toBe(true);
  });

  it('presses it at a standstill off the throttle, so it never stalls, saying nothing as it was not moving', () => {
    const out = step(idle(), {});
    expect(out.pedal).toBe(1);
    expect(out.state.reason).toBeUndefined();
  });

  it('says it is stopping as it presses it slowing to a stop, and for a second after it was last moving', () => {
    const state = engaged();
    expect(stepAutoClutch(state, { ...input, lockedRpm: 1000 }, 0.1)).toBe(0);
    expect(stepAutoClutch(state, { ...input, lockedRpm: 800 }, 0.1)).toBe(1);
    expect(state.reason).toBe('stopping');
    // Stopped: it still says so until a second has passed since the wheels last turned the engine past 1.2 × idle.
    for (let t = 0.1; t < AUTO_CLUTCH.movingFor - 0.05; t += 0.1)
      stepAutoClutch(state, input, 0.1);
    expect(state.reason).toBe('stopping');
    expect(stepAutoClutch(state, input, 0.1)).toBe(1);
    expect(state.reason).toBeUndefined();
  });

  it('after a change at a standstill holds it down without saying it is stopping', () => {
    const state = idle();
    startDip(state);
    // Four steps of 0.1 s see out its 0.35 s.
    for (let i = 0; i < 4; i += 1)
      expect(stepAutoClutch(state, input, 0.1)).toBe(1);
    expect(state.reason).toBe('shift');
    expect(stepAutoClutch(state, input, 0.1)).toBe(1);
    expect(state.reason).toBeUndefined();
  });

  it('presses it rolling backwards in a forward gear', () => {
    for (const state of [idle(), engaged()]) {
      const out = step(state, { lockedRpm: -500 });
      expect(out.pedal).toBe(1);
      expect(out.state.engaged).toBe(false);
    }
    // It says it is stopping only if it had been moving forwards just before.
    expect(step(engaged(), { lockedRpm: -500 }).state.reason).toBe('stopping');
    expect(step(idle(), { lockedRpm: -500 }).state.reason).toBeUndefined();
  });

  it('never lets the clutch drag a sinking engine below idle, pulling away or braking with the throttle on', () => {
    // Braking with the throttle cracked open: the wheels at 600 would have it half bitten, dragging the engine down.
    const braking = { throttle: 0.1, lockedRpm: 600 };
    expect(step(idle(), { ...braking, rpm: 1200 }).pedal).toBeCloseTo(
      1 - 600 / 1125,
    );
    // Sinking below 1.2 × idle (900) it presses further: halfway down at 825, fully by idle.
    expect(step(idle(), { ...braking, rpm: 825 }).pedal).toBeCloseTo(
      Math.max(1 - 600 / 1125, 0.5),
    );
    expect(step(idle(), { ...braking, rpm: 780 }).pedal).toBeCloseTo(0.8);
    expect(step(idle(), { ...braking, rpm: 750 }).pedal).toBe(1);
    expect(
      step(idle(), { throttle: 0.1, lockedRpm: 400, rpm: 500 }).pedal,
    ).toBe(1);
    // With the engine slower than the wheels (after a change down) the clutch pulls it up: it is left to bite.
    expect(step(engaged(), { rpm: 750, lockedRpm: 1000 }).pedal).toBe(0);
    expect(
      step(idle(), { throttle: 0.5, rpm: 700, lockedRpm: 1000 }).pedal,
    ).toBeCloseTo(1 - 1000 / 1125);
  });

  it('slips it to pull away, biting harder as the engine passes its launch speed', () => {
    const below = step(idle(), { throttle: 0.5, rpm: 1400 });
    expect(below.pedal).toBe(1);
    expect(below.state.reason).toBe('pull-away');
    const above = step(idle(), { throttle: 0.5, rpm: 2050 });
    expect(above.pedal).toBeCloseTo(0.5);
  });

  it('fades the slip out as the wheels come up to speed, then engages', () => {
    const pulling = { throttle: 0.5, rpm: 2050 };
    expect(step(idle(), { ...pulling, lockedRpm: 0 }).pedal).toBeCloseTo(0.5);
    const half = step(idle(), { ...pulling, lockedRpm: 562.5 });
    expect(half.pedal).toBeCloseTo(0.25);
    expect(half.state.reason).toBe('pull-away');
    expect(half.state.engaged).toBe(false);
    const up = step(idle(), { ...pulling, lockedRpm: 1125 });
    expect(up).toEqual({ pedal: 0, state: engaged() });
  });

  it('lets it up once moving, and coasts in gear off the throttle', () => {
    expect(step(idle(), { throttle: 0.5, lockedRpm: 1700 }).pedal).toBe(0);
    const coasting = step(idle(), { lockedRpm: 1200 });
    expect(coasting.pedal).toBe(0);
    expect(coasting.state.reason).toBeUndefined();
  });

  it('stays engaged cruising below the launch speed with the throttle on (no surging)', () => {
    const cruising = step(engaged(), {
      throttle: 0.5,
      rpm: 1200,
      lockedRpm: 1200,
    });
    expect(cruising).toEqual({ pedal: 0, state: engaged() });
  });

  it('opens and closes on different thresholds, so it never flips each step', () => {
    expect(step(engaged(), { lockedRpm: 1000 })).toEqual({
      pedal: 0,
      state: engaged(),
    });
    const notEngaged = step(idle(), { lockedRpm: 1000 });
    expect(notEngaged.pedal).toBe(0);
    expect(notEngaged.state.reason).toBeUndefined();
    // Pressed, without a word: it was not moving.
    expect(step(idle(), { lockedRpm: 800 })).toEqual({
      pedal: 1,
      state: { ...idle(), reason: undefined },
    });

    // From engaged, 1000 → 880 → 1000 off the throttle.
    const seen: { pedal: number; engaged: boolean }[] = [];
    const state = engaged();
    for (const lockedRpm of [1000, 880, 1000]) {
      const pedal = stepAutoClutch(state, { ...input, lockedRpm }, 1 / 60);
      seen.push({ pedal, engaged: state.engaged });
    }
    expect(seen).toEqual([
      { pedal: 0, engaged: true },
      { pedal: 1, engaged: false },
      { pedal: 0, engaged: false },
    ]);
  });

  it('does nothing in neutral', () => {
    expect(step(engaged(), { neutral: true })).toEqual({
      pedal: 0,
      state: idle(),
    });
  });

  it('works the state it is given rather than making a new one', () => {
    const state = idle();
    const out = step(state, { throttle: 0.5, rpm: 1400 });
    expect(out.state).toBe(state);
    startDip(state);
    expect(state.dip).toBe(AUTO_CLUTCH.dip);
  });
});
