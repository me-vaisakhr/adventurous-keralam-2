import { describe, expect, it } from 'vitest';
import { kickChance, kickOver, type Kickable } from './kick.js';
import { CHETAK_ENGINE, CHETAK_KICK } from './specs/chetak.js';
import { RPM } from './units.js';

const engine = (overrides: Partial<Kickable> = {}): Kickable => ({
  engine: 'stopped',
  engineSpin: 0,
  runningFor: 0,
  flooded: 0,
  plug: 0,
  wear: 0,
  head: 30,
  events: [],
  ...overrides,
});
const ready = { fuelled: true, choke: false, spark: true };

describe('the kick-start add-on', () => {
  it('catches warm without the choke on a fair kick, and runs at about its idle', () => {
    const warm = engine({ head: 80 });
    kickOver(CHETAK_KICK, CHETAK_ENGINE.idle, warm, ready, () => 0.5);
    expect(warm.engine).toBe('running');
    expect(warm.events).toEqual(['caught']);
    expect(warm.engineSpin * RPM).toBeCloseTo(CHETAK_ENGINE.idle * 0.9, 6);
  });

  it('cold it will not catch without the choke; with the choke it does', () => {
    const cold = engine();
    kickOver(CHETAK_KICK, CHETAK_ENGINE.idle, cold, ready, () => 0.5);
    expect(cold.engine).toBe('stopped');
    expect(cold.events).toEqual(['kicked']);
    // It still spun over with the kick.
    expect(cold.engineSpin * RPM).toBeCloseTo(CHETAK_KICK.rpm, 6);
    const choked = engine();
    kickOver(
      CHETAK_KICK,
      CHETAK_ENGINE.idle,
      choked,
      { ...ready, choke: true },
      () => 0.5,
    );
    expect(choked.engine).toBe('running');
  });

  it('choked warm, every kick floods it until it will not go; no fuel or no spark, never', () => {
    const warm = engine({ head: 80 });
    for (let k = 0; k < 4; k += 1)
      kickOver(
        CHETAK_KICK,
        CHETAK_ENGINE.idle,
        warm,
        { ...ready, choke: true },
        () => 0.99,
      );
    expect(warm.flooded).toBeGreaterThan(CHETAK_KICK.floodedFrom);
    expect(warm.events.at(-1)).toBe('flooded');
    expect(
      kickChance(CHETAK_KICK, engine({ head: 80 }), {
        ...ready,
        fuelled: false,
      }),
    ).toBe(0);
    expect(
      kickChance(CHETAK_KICK, engine({ head: 80 }), { ...ready, spark: false }),
    ).toBe(0);
    // A fouled plug and wear make it harder.
    expect(
      kickChance(
        CHETAK_KICK,
        engine({ head: 80, plug: 0.5, wear: 0.5 }),
        ready,
      ),
    ).toBeLessThan(kickChance(CHETAK_KICK, engine({ head: 80 }), ready) / 2);
  });

  it('takes a carburettor’s own mixture in place of its table when given (a tickled float bowl)', () => {
    const ready = { fuelled: true, choke: false, spark: true };
    const cold = engine({ head: 30 });
    expect(kickChance(CHETAK_KICK, cold, { ...ready, mixture: 0.9 })).toBe(0.9);
    expect(kickChance(CHETAK_KICK, cold, ready)).toBe(CHETAK_KICK.mixture.cold);
  });
});
