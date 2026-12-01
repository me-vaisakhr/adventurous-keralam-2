import { describe, expect, it } from 'vitest';
import { boatSummary, newBoat, stepBoat, type Boat } from './boat.js';
import { HULLS } from './hull.js';
import type { LoadItem } from './load.js';
import { riverWater, type Water } from './water.js';

const still = riverWater({
  width: 60,
  depth: 3,
  speed: 0,
  bank: 0.3,
  bankTop: 2,
});
const idle = { push: 0, side: 0 };
function settle(
  boat: Boat,
  load: readonly LoadItem[],
  seconds: number,
  water: Water = still,
) {
  for (let f = 0; f < seconds * 60; f += 1)
    stepBoat(boat, load, water, idle, 1 / 60);
}
const person = (id: string, x: number, y: number, z: number): LoadItem => ({
  id,
  kind: 'person',
  mass: 55,
  x,
  y,
  z,
});

describe('stepBoat', () => {
  it('settles empty, level, at its draught', () => {
    const boat = newBoat(HULLS.ferry, { x: 0, z: 0, yaw: 0 }, still);
    settle(boat, [], 20);
    const s = boatSummary(boat, still);
    expect(s.draught).toBeGreaterThan(0.05);
    expect(s.draught).toBeLessThan(0.2);
    expect(Math.abs(s.heel)).toBeLessThan(0.002);
    expect(Math.abs(s.trim)).toBeLessThan(0.002);
    expect(Math.abs(boat.state.vy)).toBeLessThan(0.002);
  });

  it('sits deeper with ten aboard, heels towards one stepping onto the gunwale, then rights', () => {
    const boat = newBoat(HULLS.ferry, { x: 0, z: 0, yaw: 0 }, still);
    settle(boat, [], 10);
    const empty = boatSummary(boat, still).draught;
    const people = Array.from({ length: 10 }, (_, i) =>
      person(`p${i}`, -2.5 + (i % 5) * 1.3, 0.7, i < 5 ? -0.35 : 0.35),
    );
    settle(boat, people, 20);
    expect(boatSummary(boat, still).draught).toBeGreaterThan(empty + 0.03);
    const stepping = [...people, person('x', 0, 1.3, 0.75)];
    let most = 0;
    for (let f = 0; f < 180; f += 1) {
      stepBoat(boat, stepping, still, idle, 1 / 60);
      most = Math.max(most, boat.state.roll);
    }
    expect(most).toBeGreaterThan(0.03); // the right side down, about 2° or more
    stepping[stepping.length - 1] = person('x', 0, 0.7, 0);
    settle(boat, stepping, 20);
    expect(Math.abs(boat.state.roll)).toBeLessThan(0.005);
  });

  it('trims bow down with the load forward', () => {
    const boat = newBoat(HULLS.ferry, { x: 0, z: 0, yaw: 0 }, still);
    settle(boat, [person('a', 3.5, 0.7, 0), person('b', 3.5, 0.7, 0.3)], 20);
    expect(boat.state.pitch).toBeLessThan(-0.005);
  });

  it('drifts at the current when undriven', () => {
    const river = riverWater({
      width: 60,
      depth: 3,
      speed: 1.2,
      bank: 0.3,
      bankTop: 2,
    });
    const boat = newBoat(HULLS.ferry, { x: 0, z: 0, yaw: Math.PI / 2 }, river);
    settle(boat, [], 60, river);
    expect(boat.state.vx).toBeCloseTo(1.2, 1);
    expect(Math.abs(boat.state.vz)).toBeLessThan(0.05);
  });

  it('gives the same result at 30 and 240 frames a second', () => {
    const a = newBoat(HULLS.vallam, { x: 0, z: 0, yaw: 0 }, still);
    const b = newBoat(HULLS.vallam, { x: 0, z: 0, yaw: 0 }, still);
    const load = [person('m', -1.5, 0.5, 0.1)];
    const paddle = { push: 1, side: 0.3 };
    for (let f = 0; f < 300; f += 1) stepBoat(a, load, still, paddle, 1 / 30);
    for (let f = 0; f < 2400; f += 1) stepBoat(b, load, still, paddle, 1 / 240);
    expect(a.state.x).toBeGreaterThan(3);
    expect(a.state.x).toBeCloseTo(b.state.x, 6);
    expect(a.state.yaw).toBeCloseTo(b.state.yaw, 6);
  });

  it('poles across shallow water and runs aground on the bank', () => {
    const shallow = riverWater({
      width: 30,
      depth: 1.5,
      speed: 0,
      bank: 0.3,
      bankTop: 2,
    });
    const boat = newBoat(
      HULLS.ferry,
      { x: 0, z: 0, yaw: Math.PI / 2 },
      shallow,
    ); // bow towards +z
    for (let f = 0; f < 3600; f += 1)
      stepBoat(boat, [], shallow, { push: 1, side: 0 }, 1 / 60);
    expect(boat.state.z).toBeGreaterThan(9);
    expect(boatSummary(boat, shallow).aground).toBe(true);
    expect(boatSummary(boat, shallow).speed).toBeLessThan(0.2);
  });

  it('turns when the paddle works one side', () => {
    const boat = newBoat(HULLS.vallam, { x: 0, z: 0, yaw: 0 }, still);
    const load = [person('m', -1.5, 0.5, 0)];
    for (let f = 0; f < 600; f += 1)
      stepBoat(boat, load, still, { push: 1, side: 1 }, 1 / 60);
    expect(boat.state.yaw).toBeLessThan(-0.3); // worked on the right: the bow goes left
  });
});
