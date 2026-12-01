import { describe, expect, it } from 'vitest';
import { newBus } from '../../bus.js';
import { bleedHeavy, overhaulHeavy } from './heavy-workshop.js';

const parked = newBus('ksrtc');

describe('the heavy diesel’s Workshop jobs', () => {
  it('bleeds the air out of a dry engine once there is diesel in the tank', () => {
    const dry = { ...parked, airlocked: true, fuel: 0 };
    expect(bleedHeavy(dry)).toMatchObject({ ok: false });
    const bled = bleedHeavy({ ...dry, fuel: 50 });
    expect(bled.ok).toBe(true);
    expect(bled.vehicle.airlocked).toBe(false);
  });

  it('will not bleed or overhaul it running', () => {
    const running = { ...parked, engine: 'running' as const };
    expect(bleedHeavy(running)).toMatchObject({ ok: false });
    expect(overhaulHeavy(running)).toMatchObject({ ok: false });
  });

  it('an overhaul frees a seized engine, its wear gone', () => {
    const done = overhaulHeavy({ ...parked, engine: 'seized', wear: 0.8 });
    expect(done.ok).toBe(true);
    expect(done.vehicle).toMatchObject({ engine: 'stopped', wear: 0 });
  });
});
