import { describe, expect, it } from 'vitest';
import {
  canPlough,
  oxWorkPlan,
  ploughWindow,
  type PloughAsk,
} from './draught-day.js';

const ask = (over: Partial<PloughAsk> = {}): PloughAsk => ({
  day: 115,
  hour: 7,
  rain: 0,
  thunder: false,
  plot: { water: 0, soaked: 1 },
  next: 'plough',
  ...over,
});

describe('the ploughing season', () => {
  it('opens three weeks before each crop is flooded, and runs through the flooding (puddling)', () => {
    expect(ploughWindow(110)).toEqual({
      crop: 'Virippu (first crop)',
      phase: 'prepare',
    });
    expect(ploughWindow(130)?.phase).toBe('puddle');
    expect(ploughWindow(240)).toEqual({
      crop: 'Mundakan (main crop)',
      phase: 'prepare',
    });
    expect(ploughWindow(20)?.crop).toBe('Puncha (summer crop)');
    expect(ploughWindow(70)).toBeUndefined();
    expect(ploughWindow(190)).toBeUndefined();
  });
});

describe('whether the team ploughs now', () => {
  it('ploughs in the morning and late-afternoon spells, not in the midday heat or the evening', () => {
    expect(canPlough(ask({ hour: 7 }))).toEqual({ ok: true, step: 'plough' });
    expect(canPlough(ask({ hour: 12 }))).toEqual({ ok: false, reason: 'hour' });
    expect(canPlough(ask({ hour: 16 })).ok).toBe(true);
    expect(canPlough(ask({ hour: 18 }))).toEqual({ ok: false, reason: 'hour' });
    expect(canPlough(ask({ hour: 5 }))).toEqual({ ok: false, reason: 'hour' });
  });

  it('keeps on in light or steady rain; stops for heavy rain or thunder', () => {
    expect(canPlough(ask({ rain: 0.4 })).ok).toBe(true);
    expect(canPlough(ask({ rain: 0.7 }))).toEqual({
      ok: false,
      reason: 'rain',
    });
    expect(canPlough(ask({ thunder: true }))).toEqual({
      ok: false,
      reason: 'thunder',
    });
  });

  it('only in its season, on wet enough ground, until the plot is done', () => {
    expect(canPlough(ask({ day: 70 }))).toEqual({
      ok: false,
      reason: 'season',
    });
    expect(canPlough(ask({ plot: { water: 0, soaked: 0.2 } }))).toEqual({
      ok: false,
      reason: 'dry',
    });
    expect(canPlough(ask({ next: 'puddle' }))).toEqual({
      ok: false,
      reason: 'dry',
    });
    expect(
      canPlough(ask({ next: 'puddle', plot: { water: 0.06, soaked: 1 } })),
    ).toEqual({ ok: true, step: 'puddle' });
    expect(canPlough(ask({ next: 'level' }))).toEqual({
      ok: true,
      step: 'level',
    });
    expect(canPlough(ask({ next: 'done' }))).toEqual({
      ok: false,
      reason: 'done',
    });
  });
});

describe('the working ox’s day', () => {
  it('goes shed, yoke, work, unyoke, bathe, rest, work, home, shed', () => {
    const plan = [5, 6, 8, 10.6, 11, 13, 15.6, 16, 17.6, 18, 20].map(
      oxWorkPlan,
    );
    expect(plan).toEqual([
      'shed',
      'yoke',
      'work',
      'unyoke',
      'bathe',
      'rest',
      'yoke',
      'work',
      'unyoke',
      'home',
      'shed',
    ]);
  });
});
