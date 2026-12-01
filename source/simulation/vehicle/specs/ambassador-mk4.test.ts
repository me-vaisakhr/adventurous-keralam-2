import { describe, expect, it } from 'vitest';
import { curvePeaks } from '../../engine-curve.js';
import { crankingNeeded, engineFriction, engineTorque } from '../engine.js';
import {
  AMBASSADOR_MK4,
  AMBASSADOR_MK4_PARTS,
  AMBASSADOR_MK4_SUSPENSION,
  CRASH_TO_PART,
} from './ambassador-mk4.js';

describe('Ambassador Mark 4 figures', () => {
  it('its engine is the 1489 cc B-series: 108 N·m at 2500, 41 kW at 4200', () => {
    const { engine } = AMBASSADOR_MK4.power;
    const peaks = curvePeaks(
      (rpm) => engineTorque(engine, rpm, 1) - engineFriction(engine, rpm, 1),
      engine.published.idle,
      engine.published.redline,
    );
    expect(peaks.torque.nm).toBeCloseTo(108, 0);
    expect(peaks.power.kw).toBeGreaterThan(40.2);
    expect(peaks.power.kw).toBeLessThan(41.8);
  });

  it('starts cold on the choke at once; without it only a long, battery-draining crank fires it', () => {
    const { engine } = AMBASSADOR_MK4.power;
    expect(crankingNeeded(engine, 25, true, 0)).toBeCloseTo(0.9);
    expect(crankingNeeded(engine, 25, false, 0)).toBeGreaterThanOrEqual(15);
  });

  it('is a four-speed column change with reverse', () => {
    expect(AMBASSADOR_MK4.power.gearbox.order).toEqual([
      'R',
      'N',
      '1',
      '2',
      '3',
      '4',
    ]);
    expect(AMBASSADOR_MK4.power.gearbox.pattern).toBe('gated');
  });

  it('rests its empty body balanced on its springs, side to side and end to end', () => {
    const spec = AMBASSADOR_MK4_SUSPENSION;
    let sum = 0,
      along = 0,
      across = 0;
    for (const k of spec.order) {
      sum += spec.restShare[k];
      along += spec.restShare[k] * spec.corners[k].along;
      across += spec.restShare[k] * spec.corners[k].across;
    }
    expect(sum).toBeCloseTo(1, 6);
    expect(Math.abs(along)).toBeLessThan(0.002);
    expect(Math.abs(across)).toBeLessThan(1e-9);
    expect(spec.sprung + 4 * spec.unsprung).toBe(AMBASSADOR_MK4.mass);
  });
});

describe('Ambassador Mark 4 parts', () => {
  it('lists every part the Workshop can remove, and maps each crash part onto one', () => {
    for (const id of [
      'battery',
      'fan-belt',
      'radiator',
      'radiator-cap',
      'ht-lead-1',
      'distributor-cap',
      'coil',
      'air-filter',
      'fuse-lamps',
      'brake-shoes-front',
      'clutch-cable',
      'clutch-plate',
      'prop-shaft',
      'half-shaft-left',
      'wheel-front-left',
      'wheel-nuts-front-left',
      'spring-rear-right',
      'damper-front-left',
      'steering-linkage',
      'silencer',
      'fuel-cap',
      'engine-mounts',
      'headlamp-left',
      'tail-lamp-right',
      'door-front-right',
      'bonnet',
      'boot-lid',
      'glass-front',
    ] as const)
      expect(AMBASSADOR_MK4_PARTS).toContain(id);
    for (const part of Object.values(CRASH_TO_PART))
      expect(AMBASSADOR_MK4_PARTS).toContain(part);
  });
});
