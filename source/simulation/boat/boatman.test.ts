import { describe, expect, it } from 'vitest';
import { newBoat, stepBoat, turnEnds } from './boat.js';
import { boatmanCommand, gapTo } from './boatman.js';
import { HULLS } from './hull.js';
import { riverWater } from './water.js';

const cmd = { push: 0, side: 0 };
/** The far landing: where the water is about 0.3 m deep off the far bank (river 40 m wide). */
const LANDING = { x: 0, z: 18.5 };

function cross(depth: number, speed: number) {
  const river = riverWater({ width: 40, depth, speed, bank: 0.3, bankTop: 2 });
  const boat = newBoat(HULLS.ferry, { x: 0, z: -12, yaw: Math.PI / 2 }, river);
  const kinds = new Set<string>();
  for (let f = 0; f < 300 * 60; f += 1) {
    const { arrived } = boatmanCommand(boat, LANDING, river, cmd);
    kinds.add(boat.state.drive.kind);
    if (arrived) return { boat, t: f / 60, kinds };
    stepBoat(boat, [], river, cmd, 1 / 60);
  }
  return { boat, t: Infinity, kinds };
}

describe('boatman', () => {
  it('poles across a summer river and noses in to the far landing', () => {
    const { boat, t, kinds } = cross(1.5, 0.3);
    expect(t).toBeLessThan(120);
    expect(gapTo(boat, LANDING.x, LANDING.z)).toBeLessThan(0.6);
    expect([...kinds]).toEqual(['pole']);
    expect(Math.abs(Math.cos(boat.state.yaw))).toBeLessThan(0.5); // bow towards the bank
  });

  it('paddles where the monsoon river is too deep to pole, works up the bank, and lands', () => {
    const { boat, t, kinds } = cross(5, 1);
    expect(t).toBeLessThan(300);
    expect(kinds.has('paddle')).toBe(true);
    expect(gapTo(boat, LANDING.x, LANDING.z)).toBeLessThan(0.6);
  });

  it('makes the boat fast at the landing, held there against the current', () => {
    const river = riverWater({
      width: 40,
      depth: 1.5,
      speed: 0.6,
      bank: 0.3,
      bankTop: 2,
    });
    const boat = newBoat(HULLS.ferry, { x: 0, z: 14, yaw: Math.PI / 2 }, river);
    const spot = { x: 0, z: 18.7 };
    for (let f = 0; f < 60 * 60; f += 1) {
      boatmanCommand(boat, spot, river, cmd);
      stepBoat(boat, [], river, cmd, 1 / 60);
    }
    expect(boat.state.holds.bow.on && boat.state.holds.stern.on).toBe(true);
    expect(gapTo(boat, spot.x, spot.z)).toBeLessThan(0.7);
    expect(Math.hypot(boat.state.vx, boat.state.vz)).toBeLessThan(0.02);
  });
});

describe('turnEnds', () => {
  it('relabels bow and stern: the same hull heading the other way, the poler at the new stern', () => {
    const river = riverWater({
      width: 40,
      depth: 2,
      speed: 0,
      bank: 0.3,
      bankTop: 2,
    });
    const boat = newBoat(HULLS.ferry, { x: 1, z: 2, yaw: 0.3 }, river);
    const before = { ...boat.state, poler: { ...boat.state.poler } };
    boat.state.holds.bow.on = true;
    turnEnds(boat);
    expect(boat.state.yaw).toBeCloseTo(0.3 + Math.PI, 9);
    expect(boat.state.x).toBe(1);
    expect(boat.state.heave).toBe(before.heave);
    expect(boat.state.poler.x).toBe(before.poler.x);
    expect(boat.state.holds.stern.on).toBe(true);
    expect(boat.state.holds.bow.on).toBe(false);
  });
});
