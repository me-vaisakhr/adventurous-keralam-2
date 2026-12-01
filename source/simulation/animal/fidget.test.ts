import { describe, expect, it } from 'vitest';
import {
  FIDGET_KINDS,
  fidgetOn,
  flyLoad,
  newFidgets,
  stepFidgets,
  type FidgetKind,
} from './fidget.js';
import { henRandom } from './hen.js';

const calm = { lying: false, moving: false };

function random(start: number) {
  let seed = start;
  return () => {
    const [value, next] = henRandom(seed);
    seed = next;
    return value;
  };
}

/** How many of that kind start a minute at that fly load. */
function perMinute(
  load: number,
  kind: FidgetKind,
  minutes = 30,
  busy = calm,
): number {
  const f = newFidgets(11);
  const rand = random(5);
  let n = 0;
  let was = false;
  for (let t = 0; t < minutes * 60; t += 0.1) {
    stepFidgets(f, load, t, rand, busy);
    const on = fidgetOn(f, kind, t) !== undefined;
    if (on && !was) n++;
    was = on;
  }
  return n / minutes;
}

const at = (hour: number, more: Partial<Parameters<typeof flyLoad>[0]> = {}) =>
  flyLoad({
    hour,
    day: 200,
    rain: 0,
    wind: 1,
    nearWater: false,
    nearDung: false,
    ...more,
  });

describe('fly load', () => {
  it('is high at a wet-season midday by water; low at night, in heavy rain, in wind and in the dry months', () => {
    const noon = at(12.5, { nearWater: true });
    expect(noon).toBeGreaterThan(0.8);
    expect(at(2)).toBeLessThan(0.1);
    expect(at(12.5, { nearWater: true, rain: 0.8 })).toBeLessThan(noon * 0.5);
    expect(at(12.5, { nearWater: true, wind: 7 })).toBeLessThan(noon * 0.7);
    expect(at(9, { day: 30 })).toBeLessThan(at(9));
  });
});

describe('fidgets', () => {
  it('swish, twitch and toss far more under heavy flies; ear flicks hardly change', () => {
    for (const kind of ['swish', 'twitch', 'headToss'] as const)
      expect(perMinute(1, kind)).toBeGreaterThan(perMinute(0.05, kind) * 3);
    expect(perMinute(1, 'earFlick')).toBeLessThan(
      perMinute(0.05, 'earFlick') * 2.5,
    );
    expect(perMinute(1, 'headToss')).toBeGreaterThan(6);
  });

  it('does not stamp lying down, nor lick walking', () => {
    expect(perMinute(1, 'stamp', 30, { lying: true, moving: false })).toBe(0);
    expect(perMinute(1, 'noseLick', 30, { lying: false, moving: true })).toBe(
      0,
    );
  });

  it('gives each a side and a span, never two of one kind at once', () => {
    const f = newFidgets(3);
    const rand = random(9);
    let faults = 0;
    for (let t = 0; t < 600; t += 0.1) {
      stepFidgets(f, 1, t, rand, calm);
      for (const kind of FIDGET_KINDS)
        if (f.active.filter((x) => x.kind === kind).length > 1) faults++;
      for (const x of f.active)
        if ((x.side !== 1 && x.side !== -1) || x.until <= x.start) faults++;
    }
    expect(faults).toBe(0);
  });

  it('starts two animals out of step', () => {
    const a = newFidgets(1);
    const b = newFidgets(2);
    expect(a.next.earFlick).not.toBeCloseTo(b.next.earFlick, 1);
  });
});
