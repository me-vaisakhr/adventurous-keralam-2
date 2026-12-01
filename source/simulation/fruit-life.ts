/**
 * How one fruit lives on its plant, day by day, for any fruiting plant in
 * the village: it sets after the blossom as a fruitlet no bigger than a pea,
 * most of a cluster's fruitlets drop within weeks, the ones kept swell along
 * an S-shaped curve (slow, then fast, then levelling at full size), turn
 * from green as they ripen, hang ripe a while and then come down by
 * themselves. Fruit on one tree set over a spread of days, so a jackfruit
 * carries little and big fruit together; a palm sets a new bunch every
 * month all year. Leaves live the same way: each lasts its span, more fall
 * in the dry months and in storms, and new leaves flush in their months.
 * Days and counts are rounded from general knowledge of Kerala gardens
 * (unverified) and are data: a new fruit plant is a new entry.
 */

export type FruitKind =
  | 'mango'
  | 'jackfruit'
  | 'banyan'
  | 'arecanut'
  | 'coconut';

export interface FruitCalendar {
  /** Days of the year (1–365) the crops set; a plant bearing all year sets a crop every `every` days instead. */
  sets: readonly number[];
  every?: number;
  /** Days the setting is spread over: each fruit sets on its own day within it. */
  spread: number;
  /** Days from setting to full size, then on to fully ripe, then how long ripe fruit hangs before it drops. */
  grow: number;
  ripen: number;
  hang: number;
  /** Fruitlets a cluster sets, how many it keeps on average, and how many days the fruitlet drop takes. */
  fruitlets: number;
  keeps: number;
  shedDays: number;
  /** Its length at setting as a share of full length. */
  startSize: number;
}

export const FRUIT_LIFE: Record<FruitKind, FruitCalendar> = {
  // Set in January after the cool-month blossom; full size by late March, ripe through April and May.
  mango: {
    sets: [5],
    spread: 25,
    grow: 80,
    ripen: 20,
    hang: 40,
    fruitlets: 6,
    keeps: 1.6,
    shedDays: 35,
    startSize: 0.08,
  },
  // Set on the trunk from December to February, so big and small hang together; ripe April to June.
  jackfruit: {
    sets: [335],
    spread: 90,
    grow: 100,
    ripen: 20,
    hang: 20,
    fruitlets: 2,
    keeps: 1.1,
    shedDays: 30,
    startSize: 0.1,
  },
  // Figs in pairs in the leaf axils, twice a year; red and ripe in March–April and September–October.
  banyan: {
    sets: [20, 200],
    spread: 30,
    grow: 40,
    ripen: 12,
    hang: 10,
    fruitlets: 2,
    keeps: 2,
    shedDays: 1,
    startSize: 0.3,
  },
  // A bunch sets in early spring and ripens orange from September.
  arecanut: {
    sets: [60],
    spread: 60,
    grow: 150,
    ripen: 45,
    hang: 60,
    fruitlets: 1,
    keeps: 1,
    shedDays: 1,
    startSize: 0.15,
  },
  // A new bunch every month all year: buttons, tender nuts (karikku) at about six months, dry nuts at a year.
  coconut: {
    sets: [1],
    every: 30,
    spread: 0,
    grow: 180,
    ripen: 160,
    hang: 40,
    fruitlets: 25,
    keeps: 8,
    shedDays: 60,
    startSize: 0.08,
  },
};

export type FruitPhase = 'none' | 'fruitlet' | 'growing' | 'mature' | 'ripe';

export interface FruitState {
  phase: FruitPhase;
  /** Days since it set (0 when there is none). */
  age: number;
  /** Length as a share of full length (0 when there is none). */
  size: number;
  /** 0 green … 1 fully ripe. */
  ripe: number;
}

const life = (calendar: FruitCalendar) =>
  calendar.grow + calendar.ripen + calendar.hang;

/** How long a crop's cycle is: a year, or as many `every`-day bunches as live at once. */
function cycle(calendar: FruitCalendar): number {
  if (!calendar.every) return 365;
  return Math.ceil(life(calendar) / calendar.every) * calendar.every;
}

const wrap = (value: number, by: number) => ((value % by) + by) % by;

/**
 * Days since the fruit at `place` (0–1: its own day in the spread, or which
 * monthly bunch it is on a palm) set, or undefined when it has none now.
 */
export function fruitAge(
  kind: FruitKind,
  day: number,
  place: number,
): number | undefined {
  const calendar = FRUIT_LIFE[kind];
  const span = life(calendar);
  if (calendar.every) {
    const length = cycle(calendar);
    const bunches = length / calendar.every;
    const bunch = Math.min(bunches - 1, Math.floor(place * bunches));
    const age = wrap(day - bunch * calendar.every, length);
    return age < span ? age : undefined;
  }
  for (const set of calendar.sets) {
    const age = wrap(day - (set + calendar.spread * place), 365);
    if (age < span) return age;
  }
  return undefined;
}

/** Growth along an S-curve: slow at first, fastest a little before half way, levelling at full size. */
function swell(t: number): number {
  const at = (x: number) => 1 / (1 + Math.exp(-10 * (x - 0.42)));
  const low = at(0);
  return Math.min(1, Math.max(0, (at(t) - low) / (at(1) - low)));
}

/** One fruit's state on a day (see `fruitAge` for `place`). */
export function fruitState(
  kind: FruitKind,
  day: number,
  place: number,
): FruitState {
  return fruitAtAge(kind, fruitAge(kind, day, place));
}

/** A fruit's state at an age (days since it set; undefined or past its life when there is none). */
export function fruitAtAge(
  kind: FruitKind,
  age: number | undefined,
): FruitState {
  const calendar = FRUIT_LIFE[kind];
  if (age === undefined || age < 0 || age >= life(calendar))
    return { phase: 'none', age: 0, size: 0, ripe: 0 };
  const size =
    calendar.startSize +
    (1 - calendar.startSize) * swell(Math.min(1, age / calendar.grow));
  const ripe = Math.min(1, Math.max(0, (age - calendar.grow) / calendar.ripen));
  const phase: FruitPhase =
    age < calendar.shedDays && calendar.fruitlets > calendar.keeps
      ? 'fruitlet'
      : age < calendar.grow
        ? 'growing'
        : ripe < 1
          ? 'mature'
          : 'ripe';
  return { phase, age, size, ripe };
}

/**
 * How many fruit a cluster carries at `age` days: all its fruitlets at
 * setting, falling away over the fruitlet drop to what it keeps. `luck`
 * (0–1) is the cluster's own: whether it keeps one more than the average.
 */
export function clusterCount(
  kind: FruitKind,
  age: number,
  luck: number,
): number {
  const calendar = FRUIT_LIFE[kind];
  const kept = Math.max(
    0,
    Math.min(calendar.fruitlets, Math.floor(calendar.keeps + luck)),
  );
  const extra =
    (calendar.fruitlets - kept) *
    Math.exp((-3 * Math.max(0, age)) / Math.max(1, calendar.shedDays));
  return kept + Math.round(extra);
}

export type LeafKind = 'mango' | 'jackfruit' | 'banyan' | 'coconut';

export interface LeafCalendar {
  /** How long a leaf lives (days), and how many times faster they fall in the dry months. */
  lives: number;
  dryShed: number;
  dryMonths: readonly number[];
  /** Months (0 January) a flush of new leaves comes, and how full the crown is at its barest (0–1). */
  flush: readonly number[];
  barest: number;
  /** Wind (m/s) that tears green leaves off, and at which the oldest leaves all go. */
  tears: number;
  /** For palms: a new leaf (frond) every this many days, the oldest dropping. */
  every?: number;
}

export const LEAF_LIFE: Record<LeafKind, LeafCalendar> = {
  // Evergreen: old leaves fall all year, most in the dry months; copper flushes after the harvest and after the monsoon.
  mango: {
    lives: 730,
    dryShed: 2.5,
    dryMonths: [0, 1, 2],
    flush: [5, 6, 10],
    barest: 0.95,
    tears: 15,
  },
  jackfruit: {
    lives: 550,
    dryShed: 2,
    dryMonths: [0, 1, 2],
    flush: [2, 3],
    barest: 0.95,
    tears: 17,
  },
  // A banyan sheds heavily in the dry season, half bare for a few weeks, then flushes in March.
  banyan: {
    lives: 365,
    dryShed: 5,
    dryMonths: [1, 2],
    flush: [2, 3],
    barest: 0.6,
    tears: 20,
  },
  // A palm grows a frond a month; each lives about three years, yellows, hangs and falls whole.
  coconut: {
    lives: 1080,
    dryShed: 1,
    dryMonths: [],
    flush: [],
    barest: 1,
    tears: 25,
    every: 30,
  },
};

const monthAt = (day: number) =>
  Math.min(11, Math.max(0, Math.floor((wrap(day - 1, 365) / 365) * 12)));

/** The chance a day that one leaf on the plant falls, in this month and wind (m/s). */
export function leafFallChance(
  kind: LeafKind,
  day: number,
  wind: number,
): number {
  const calendar = LEAF_LIFE[kind];
  const base =
    (calendar.dryMonths.includes(monthAt(day)) ? calendar.dryShed : 1) /
    calendar.lives;
  // Strong wind strips old and weak leaves: about eight times the ordinary rate at the tearing wind.
  const gust =
    wind > calendar.tears * 0.5 ? (wind / calendar.tears) ** 3 * 8 : 0;
  return Math.min(1, base * (1 + gust));
}

/** How full the crown is on a day (1 full): bare at the end of the dry months for a shedding tree, filling with the flush. */
export function crownFullness(kind: LeafKind, day: number): number {
  const calendar = LEAF_LIFE[kind];
  if (calendar.barest >= 1) return 1;
  const month = monthAt(day);
  const into = (wrap(day - 1, 365) / 365) * 12 - month;
  const last = calendar.dryMonths[calendar.dryMonths.length - 1];
  if (calendar.dryMonths.includes(month)) {
    // Thinning through the dry months to its barest.
    const step =
      (calendar.dryMonths.indexOf(month) + into) / calendar.dryMonths.length;
    return 1 - (1 - calendar.barest) * step;
  }
  if (last !== undefined && month === (last + 1) % 12)
    return calendar.barest + (1 - calendar.barest) * into;
  return 1;
}

/** The share of the crown in new (flush) leaves on a day: copper-red on a mango. */
export function leafFlush(kind: LeafKind, day: number): number {
  const calendar = LEAF_LIFE[kind];
  return calendar.flush.includes(monthAt(day)) ? 0.3 : 0;
}

/** The share of leaves turning yellow before they fall: more in the dry months and the barer the crown is going. */
export function leafYellowing(kind: LeafKind, day: number): number {
  const calendar = LEAF_LIFE[kind];
  const dry = calendar.dryMonths.includes(monthAt(day));
  return Math.min(0.12, (dry ? calendar.dryShed : 1) * (15 / calendar.lives));
}

export type FrondStage =
  | 'spear'
  | 'opening'
  | 'green'
  | 'drooping'
  | 'yellowing'
  | 'dead';

export interface FrondState {
  stage: FrondStage;
  /** How far its leaflets have spread from the folded spear (0–1). */
  open: number;
  /** Its angle at the base from straight up (radians): a spear points up, an old frond hangs. */
  rise: number;
  /** How much it bends down along its length (radians from base to tip). */
  droop: number;
  /** Its length as a share of full (a new frond is still growing). */
  length: number;
  /** 0 green … 1 yellow; and 0 … 1 dry brown. */
  yellow: number;
  dry: number;
}

/** Days a coconut frond spends at each stage, from the spear to falling (about three years in all). */
export const FROND_DAYS = {
  spear: 45,
  opening: 120,
  green: 780,
  drooping: 930,
  yellowing: 1010,
  falls: 1080,
} as const;

const ease = (value: number) => Math.min(1, Math.max(0, value));

/** A palm frond at an age (days since its spear showed): its stage and shape. */
export function frondAt(age: number): FrondState {
  const days = FROND_DAYS;
  const stage: FrondStage =
    age < days.spear
      ? 'spear'
      : age < days.opening
        ? 'opening'
        : age < days.green
          ? 'green'
          : age < days.drooping
            ? 'drooping'
            : age < days.yellowing
              ? 'yellowing'
              : 'dead';
  // Up as a spear, out to about 55° once open, down past level as it ages, hanging against the trunk when dead.
  const rise =
    age < days.opening
      ? 0.1 +
        0.85 *
          ease((age - days.spear * 0.5) / (days.opening - days.spear * 0.5))
      : age < days.green
        ? 0.95 + 0.45 * ease((age - days.opening) / (days.green - days.opening))
        : age < days.yellowing
          ? 1.4 + 0.6 * ease((age - days.green) / (days.yellowing - days.green))
          : 2 +
            0.6 * ease((age - days.yellowing) / (days.falls - days.yellowing));
  return {
    stage,
    open: ease((age - days.spear) / (days.opening - days.spear)),
    rise,
    droop: 0.25 + 0.5 * ease((age - days.spear) / (days.drooping - days.spear)),
    length: 0.45 + 0.55 * ease(age / days.opening),
    yellow: ease((age - days.drooping) / (days.yellowing - days.drooping)),
    dry: ease((age - days.yellowing) / (days.falls - days.yellowing)),
  };
}

/**
 * The chance a day that a frond this old is torn down by the wind (m/s): a
 * dead frond hangs by a thread and goes in a fresh breeze, a dying one in a
 * strong wind, a green one only in a gale.
 */
export function frondFallChance(age: number, wind: number): number {
  if (age >= FROND_DAYS.yellowing)
    return Math.min(1, Math.max(0, 0.15 * (wind - 5)));
  if (age >= FROND_DAYS.drooping)
    return Math.min(1, Math.max(0, 0.05 * (wind - 8)));
  return Math.min(
    1,
    Math.max(0, 0.02 * (wind - LEAF_LIFE.coconut.tears * 0.8)),
  );
}
