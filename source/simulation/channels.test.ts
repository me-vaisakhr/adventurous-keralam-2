import { describe, expect, it } from 'vitest';
import {
  capacity,
  catchmentFlow,
  depthFor,
  floodHazard,
  manningFlow,
  ROUGHNESS,
  baseflow,
  CANAL,
  canalDepth,
  canalWeed,
  RIVER,
  riverDepth,
  stepBlockage,
  stepStorm,
  type Channel,
} from './channels.js';

const DRAIN: Channel = {
  width: 0.45,
  depth: 0.45,
  slope: 0.005,
  roughness: ROUGHNESS.earth,
  sides: 0.3,
};

describe('open channels', () => {
  it('runs faster and carries more when deeper, steeper or smoother', () => {
    expect(manningFlow(DRAIN, 0.3).flow).toBeGreaterThan(
      manningFlow(DRAIN, 0.1).flow * 3,
    );
    expect(manningFlow({ ...DRAIN, slope: 0.02 }, 0.2).velocity).toBeCloseTo(
      manningFlow(DRAIN, 0.2).velocity * 2,
      5,
    );
    expect(capacity({ ...DRAIN, roughness: ROUGHNESS.lined })).toBeGreaterThan(
      capacity(DRAIN),
    );
  });
  it('finds the depth a flow runs at, and stops at the banks', () => {
    const flow = manningFlow(DRAIN, 0.2).flow;
    expect(depthFor(DRAIN, flow)).toBeCloseTo(0.2, 3);
    expect(depthFor(DRAIN, capacity(DRAIN) * 3)).toBe(DRAIN.depth);
    expect(depthFor(DRAIN, 0)).toBe(0);
  });
  it('sends more water from a bigger, harder catchment in harder rain', () => {
    const road = catchmentFlow(300, 30, 0.9);
    expect(road).toBeCloseTo(0.00225, 5);
    expect(catchmentFlow(50000, 30, 0.5)).toBeGreaterThan(
      capacity(DRAIN) * 0.5,
    );
  });
  it('chokes a culvert with litter over hours of flow when neglected, hardly when swept', () => {
    let neglected = 0;
    let swept = 0;
    for (let hour = 0; hour < 4; hour += 1) {
      neglected = stepBlockage(neglected, 0.05, 1, 1);
      swept = stepBlockage(swept, 0.05, 0.05, 1);
    }
    expect(neglected).toBeGreaterThan(0.5);
    expect(swept).toBeLessThan(0.1);
    expect(capacity(DRAIN, neglected)).toBeLessThan(capacity(DRAIN) / 2);
  });
  it('rates knee-deep fast water dangerous for children and waist-deep torrents for all', () => {
    expect(floodHazard(0.1, 0.5).hazard).toBe('low');
    expect(floodHazard(0.5, 1.5).hazard).toBe('children');
    expect(floodHazard(1, 2).hazard).toBe('all');
    expect(floodHazard(0, 3).hazard).toBe('none');
  });
});

describe('hill streams', () => {
  it('rises within the hour of a downpour and falls back over a few hours', () => {
    let stored = 0;
    let peak = 0;
    for (let step = 0; step < 6; step += 1) {
      const next = stepStorm(stored, 50, 0.25);
      stored = next.stored;
      peak = Math.max(peak, next.flow);
    }
    expect(peak).toBeGreaterThan(1.5);
    for (let step = 0; step < 16; step += 1)
      stored = stepStorm(stored, 0, 0.25).stored;
    expect(stepStorm(stored, 0, 0.25).flow).toBeLessThan(peak / 10);
    expect(baseflow(10)).toBeCloseTo(0.0667, 3);
  });
});

describe('canal and river', () => {
  const july = 196;
  const april = 105;
  it('runs bank-full in the monsoon and low in summer, slowly', () => {
    expect(canalDepth(july)).toBeGreaterThan(1.3);
    expect(canalDepth(april)).toBeLessThan(0.6);
    expect(manningFlow(CANAL.channel, canalDepth(july)).velocity).toBeLessThan(
      0.6,
    );
  });
  it('weeds over when neglected in the dry months, not in the monsoon', () => {
    expect(canalWeed(60, true)).toBeGreaterThan(0.6);
    expect(canalWeed(60, false)).toBeLessThan(0.3);
    expect(canalWeed(july, true)).toBe(0);
  });
  it('rises metres in the monsoon and floods its banks with a surge', () => {
    expect(riverDepth(july) - riverDepth(april)).toBeGreaterThan(1.8);
    expect(riverDepth(july, 1)).toBeGreaterThan(RIVER.flood);
  });
});
