import { describe, expect, it } from 'vitest';
import { stepHead } from './air-cooling.js';
import { CHETAK_COOLING, CHETAK_TWO_STROKE as SPEC } from './specs/chetak.js';
import {
  clearFlood,
  fires,
  foulPlug,
  seizes,
  twoStrokeSmoke,
} from './two-stroke.js';

const sound = { mix: SPEC.mix.right, wear: 0, plug: 0, head: 90 };

describe('the premix two-stroke add-on', () => {
  it('seizes only starved of oil with its head hot', () => {
    expect(seizes(SPEC, SPEC.mix.right, 200)).toBe(false);
    expect(seizes(SPEC, 0.002, 100)).toBe(false);
    expect(seizes(SPEC, 0.002, 160)).toBe(true);
  });

  it('fouls its plug on too much oil and idling, burns it clean revved; fouled, it misses', () => {
    let oily = 0;
    let idling = 0;
    let clean = 0.4;
    for (let t = 0; t < 60; t += 0.1) {
      oily = foulPlug(SPEC, oily, SPEC.mix.right * 2.4, 3000, 0.1);
      idling = foulPlug(SPEC, idling, SPEC.mix.right, 1300, 0.1);
      clean = foulPlug(SPEC, clean, SPEC.mix.right, 5500, 0.1);
    }
    expect(oily).toBeGreaterThan(0.1);
    expect(idling).toBeGreaterThan(0.01);
    expect(clean).toBeLessThan(0.4);
    // A clean plug never misses and draws no chance.
    expect(
      fires(SPEC, 0.3, () => {
        throw new Error('drew');
      }),
    ).toBe(1);
    expect(fires(SPEC, 0.9, () => 0.1)).toBe(0);
    expect(fires(SPEC, 0.9, () => 0.7)).toBe(1);
  });

  it('a flood clears by itself; it smokes more worked, cold, choked, over-oiled; stopped, none', () => {
    expect(clearFlood(SPEC, 0.5, 5)).toBeCloseTo(0.5 - SPEC.floodClears * 5, 9);
    expect(clearFlood(SPEC, 0.05, 10)).toBe(0);
    const idle = twoStrokeSmoke(SPEC, sound, true, 0, false);
    expect(idle).toBeGreaterThan(0.05);
    expect(twoStrokeSmoke(SPEC, sound, true, 1, false)).toBeGreaterThan(idle);
    expect(
      twoStrokeSmoke(SPEC, { ...sound, head: 30 }, true, 0, true),
    ).toBeGreaterThan(idle + 0.3);
    expect(
      twoStrokeSmoke(
        SPEC,
        { ...sound, mix: SPEC.mix.right * 3 },
        true,
        0,
        false,
      ),
    ).toBeGreaterThan(idle * 2);
    expect(twoStrokeSmoke(SPEC, sound, false, 1, true)).toBe(0);
  });
});

describe('an air-cooled head', () => {
  it('warms worked hard, settles where the fan keeps it, and cools stopped', () => {
    let head = 28;
    for (let t = 0; t < 600; t += 0.1)
      head = stepHead(CHETAK_COOLING, head, 3000, 4500, 28, true, 0.1);
    expect(head).toBeGreaterThan(80);
    expect(head).toBeLessThan(250);
    const settled = stepHead(CHETAK_COOLING, head, 3000, 4500, 28, true, 0.1);
    expect(Math.abs(settled - head)).toBeLessThan(0.01);
    let cooling = head;
    for (let t = 0; t < 600; t += 0.1)
      cooling = stepHead(CHETAK_COOLING, cooling, 0, 0, 28, false, 0.1);
    expect(cooling).toBeLessThan(head - 20);
    expect(cooling).toBeGreaterThan(28);
  });
});
