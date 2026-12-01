import { describe, expect, it } from 'vitest';
import { cabinAir, stepCabinWet, type CabinSpec } from './cabin.js';
import {
  paneOpening,
  paneRate,
  panesOpenArea,
  shutPanes,
  winderTurns,
  workPanes,
  type WindowsSpec,
} from './windows.js';

/** A small car's front door window (fully down in 3 turns), its rear one (stopped at 0.6 by the arch) and a vent. */
const SPEC: WindowsSpec<'front' | 'rear' | 'vent', 'glass-side'> = {
  panes: {
    front: {
      kind: 'winding',
      travel: 1,
      turns: 3,
      area: 0.3,
      glass: 'glass-side',
    },
    rear: { kind: 'winding', travel: 0.6, turns: 2, area: 0.25 },
    vent: { kind: 'swinging', travel: 1, turns: 0, area: 0.05 },
  },
  turnsPerSecond: 1,
  swingPerSecond: 2,
};
const none = () => false;

describe('winding windows (shared)', () => {
  it('winds a pane down at the hand’s pace on the winder: its turns from shut to down', () => {
    const shut = shutPanes(SPEC);
    expect(shut).toEqual({ front: 0, rear: 0, vent: 0 });
    // Three turns at a turn a second: a third of the way each second.
    expect(paneRate(SPEC, 'front')).toBeCloseTo(1 / 3, 9);
    let panes = shut;
    for (let t = 0; t < 1.5; t += 0.1)
      panes = workPanes(SPEC, panes, { front: 1 }, 0.1);
    expect(panes.front).toBeCloseTo(0.5, 6);
    expect(winderTurns(SPEC, 'front', panes.front)).toBeCloseTo(1.5, 6);
    for (let t = 0; t < 5; t += 0.1)
      panes = workPanes(SPEC, panes, { front: 1 }, 0.1);
    expect(panes.front).toBe(1);
    // Wound back up.
    for (let t = 0; t < 3.1; t += 0.1)
      panes = workPanes(SPEC, panes, { front: 0 }, 0.1);
    expect(panes.front).toBe(0);
  });

  it('stops a pane at its travel, and leaves alone the panes not being worked', () => {
    let panes = shutPanes(SPEC);
    for (let t = 0; t < 10; t += 0.1)
      panes = workPanes(SPEC, panes, { rear: 1, vent: 1 }, 0.1);
    expect(panes.rear).toBe(0.6);
    expect(panes.vent).toBe(1);
    expect(panes.front).toBe(0);
    // Nothing asked: the very same record (the winder holds the glass where it was left).
    expect(workPanes(SPEC, panes, undefined, 0.1)).toBe(panes);
    expect(workPanes(SPEC, panes, { rear: 0.6 }, 0.1)).toBe(panes);
  });

  it('counts a pane’s opening by its share, and all of it with its glass gone', () => {
    const panes = { front: 0.5, rear: 0.6, vent: 0 };
    expect(paneOpening(SPEC, panes, 'front', none)).toBe(0.5);
    expect(paneOpening(SPEC, panes, 'front', () => true)).toBe(1);
    expect(panesOpenArea(SPEC, panes, none)).toBeCloseTo(0.15 + 0.15, 9);
    expect(panesOpenArea(SPEC, shutPanes(SPEC), () => true)).toBeCloseTo(
      0.3,
      9,
    );
  });
});

describe('a cabin in the rain (shared)', () => {
  const CABIN: CabinSpec = { holds: 15, openAt: 0.5 };
  const soak = (open: number, speed: number, wind: number, minutes: number) => {
    let wet = 0;
    for (let s = 0; s < minutes * 60; s += 1)
      wet = stepCabinWet(CABIN, wet, {
        rain: 1,
        wind,
        speed,
        open,
        seconds: 1,
      });
    return wet;
  };

  it('stays dry shut, takes little through a side window in still rain and much more driven in', () => {
    expect(soak(0, 15, 5, 60)).toBe(0);
    const parked = soak(0.26, 0, 0, 20);
    const driving = soak(0.26, 12, 0, 20);
    expect(parked).toBeGreaterThan(0);
    expect(parked).toBeLessThan(0.05);
    expect(driving).toBeGreaterThan(parked * 10);
    // A window down in heavy rain at speed soaks the seats within an hour or two.
    expect(soak(0.26, 12, 0, 120)).toBe(1);
  });

  it('dries slowly once the rain stops, faster with the windows open and the air going through', () => {
    const dry = (open: number, speed: number) =>
      stepCabinWet(CABIN, 0.5, {
        rain: 0,
        wind: 0,
        speed,
        open,
        seconds: 3600,
      });
    expect(dry(0, 0)).toBeLessThan(0.5);
    expect(dry(0, 0)).toBeGreaterThan(0.49);
    expect(dry(0.5, 12)).toBeLessThan(dry(0, 0) - 0.05);
    // Not while it still rains on a shut car.
    expect(
      stepCabinWet(CABIN, 0.5, {
        rain: 1,
        wind: 0,
        speed: 0,
        open: 0,
        seconds: 60,
      }),
    ).toBe(0.5);
  });

  it('opens the cabin to a fire’s air by what stands open', () => {
    expect(cabinAir(CABIN, 0)).toBe(0);
    expect(cabinAir(CABIN, 0.25)).toBe(0.5);
    expect(cabinAir(CABIN, 2)).toBe(1);
  });
});
