/**
 * When a pair of oxen ploughs a Kerala paddy plot (art/records/m13-ox.md): only in the land-preparation weeks before
 * each crop (from the first showers, about three weeks before the plot is flooded for planting, and through the
 * flooding, when it is puddled), in the cool of the morning and the late afternoon (the user's hours, 2026-11-12),
 * through light or steady monsoon rain but not heavy rain or thunder, and on ground wet enough to take the plough.
 * And the working ox's day round those spells. Pure.
 */
import { paddyStageOn } from '../paddy.js';

export const PLOUGH_DAY = {
  /** Working spells (hours): the cool morning and the late afternoon. */
  spells: [
    { from: 6, to: 10.5 },
    { from: 15.5, to: 17.5 },
  ],
  /** Yoking at a spell's start and unyoking after it (h); the bath after the morning's work. */
  harness: 0.25,
  bath: 0.5,
  /** Home by dusk: in the shed from then. */
  dusk: 19,
  /** Rain heavier than this stops the work; so does thunder. */
  heavyRain: 0.6,
  /** Ploughing starts this many days before a crop's flooded stage (the first showers). */
  lead: 21,
  /** A plot this soaked takes the plough; standing water this deep (m) to puddle (record: 5–10 cm). */
  soaked: 0.5,
  puddleWater: 0.05,
} as const;

/** What the team is doing to the plot next. */
export type PloughStep = 'plough' | 'cross' | 'puddle' | 'level';

export interface PloughWindow {
  crop: string;
  /** Ploughing the dry-to-wet ground before it is flooded, or puddling it flooded. */
  phase: 'prepare' | 'puddle';
}

/** The land-preparation window a day falls in, if any. */
export function ploughWindow(day: number): PloughWindow | undefined {
  const now = paddyStageOn(day);
  if (now.stage === 'flooded') return { crop: now.crop, phase: 'puddle' };
  for (let ahead = 1; ahead <= PLOUGH_DAY.lead; ahead += 1) {
    const then = paddyStageOn(day + ahead);
    if (then.stage === 'flooded') return { crop: then.crop, phase: 'prepare' };
  }
  return undefined;
}

export interface PloughAsk {
  day: number;
  hour: number;
  rain: number;
  thunder: boolean;
  /** The plot's standing water (m) and how soaked its clay is (0–1). */
  plot: { water: number; soaked: number };
  /** The job's next step, or done. */
  next: PloughStep | 'done';
}

export type PloughAnswer =
  | { ok: true; step: PloughStep }
  | {
      ok: false;
      reason: 'season' | 'hour' | 'thunder' | 'rain' | 'dry' | 'done';
    };

const inSpell = (hour: number) =>
  PLOUGH_DAY.spells.some((s) => hour >= s.from && hour < s.to);

/** Whether the team ploughs now, and what; or why not (season, hour, thunder, rain, dry ground, done). */
export function canPlough(ask: PloughAsk): PloughAnswer {
  if (!ploughWindow(ask.day)) return { ok: false, reason: 'season' };
  if (!inSpell(ask.hour)) return { ok: false, reason: 'hour' };
  if (ask.thunder) return { ok: false, reason: 'thunder' };
  if (ask.rain > PLOUGH_DAY.heavyRain) return { ok: false, reason: 'rain' };
  if (ask.next === 'done') return { ok: false, reason: 'done' };
  const wet =
    ask.next === 'puddle'
      ? ask.plot.water >= PLOUGH_DAY.puddleWater
      : ask.next === 'level' || ask.plot.soaked >= PLOUGH_DAY.soaked;
  if (!wet) return { ok: false, reason: 'dry' };
  return { ok: true, step: ask.next };
}

export type OxWork =
  | 'shed'
  | 'yoke'
  | 'work'
  | 'unyoke'
  | 'bathe'
  | 'rest'
  | 'home';

/** Where a working ox's day is at an hour, round the ploughing spells. */
export function oxWorkPlan(hour: number): OxWork {
  const [morning, evening] = PLOUGH_DAY.spells;
  if (!morning || !evening) return 'shed';
  const { harness, bath, dusk } = PLOUGH_DAY;
  for (const spell of [morning, evening]) {
    if (hour >= spell.from && hour < spell.from + harness) return 'yoke';
    if (hour >= spell.from && hour < spell.to) return 'work';
    if (hour >= spell.to && hour < spell.to + harness) return 'unyoke';
  }
  if (hour >= morning.to + harness && hour < morning.to + harness + bath)
    return 'bathe';
  if (hour >= morning.to && hour < evening.from) return 'rest';
  if (hour >= evening.to && hour < dusk) return 'home';
  return 'shed';
}
