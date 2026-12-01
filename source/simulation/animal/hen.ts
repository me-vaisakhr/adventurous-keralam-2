/**
 * A free-ranging village hen (naadan kozhi) and her flock: what she does, where, and when, stepped on the server's
 * clock. Pure data and arithmetic (no three.js): the client draws her from `pose`, `speed`, `heading` and `lookAt`.
 *
 * Her day follows the red junglefowl's she descends from: off the perch at first light, foraging hardest in the
 * morning and late afternoon, resting, preening and dust-bathing through the midday heat, sheltering from heavy rain,
 * and walking back to the coop to fly up onto the perch before dusk. Foraging is bouts of a few steps, a scratch or
 * two with alternate feet, a few pecks at what the scratching turned up, and a look round. She keeps a few metres from
 * her flockmates, never on top of them, and comes running to grain thrown down. Something coming at her is watched
 * from twice the distance she runs at; how close she lets it come depends on how fast it moves and whether it is
 * coming at her (a person standing still can be stepped round at arm's length; a running one scatters the flock);
 * a car is judged by how soon it would reach her. One hen bolting sets off those beside her.
 *
 * Sources: Dawkins (1989) time budgets of red junglefowl; Olsson & Keeling (2005) on dust-bathing; Collias & Collias
 * (1967) on junglefowl flocks and calls. The distances, speeds and rates below are field-guide figures and
 * observation of village hens, not measurements of this breed: marked Unverified in the asset sheet.
 */

import { clearAt, steerHeading } from './steer.js';

export type HenPlumage =
  | 'red-brown'
  | 'black'
  | 'white'
  | 'speckled'
  | 'buff'
  | 'grey-barred';

export const HEN_PLUMAGES: readonly HenPlumage[] = [
  'red-brown',
  'black',
  'white',
  'speckled',
  'buff',
  'grey-barred',
];

/** Who she is to look at: her size and every colour, as 0xRRGGBB. All of it is variable; `henLook` makes village ones. */
export interface HenLook {
  /** A hen, or the flock's rooster (larger, upright, a big comb, sickle tail and spurs; he crows, guards and leads). */
  sex: 'hen' | 'rooster';
  /** 1 = an average desi hen: about 1.4 kg, her back 0.3 m off the ground. Her speeds go with its square root. */
  size: number;
  plumage: HenPlumage;
  /** The back, sides and wing coverts. */
  body: number;
  /** The neck's hackle feathers. */
  hackle: number;
  /** The long feathers over the back before the tail (a rooster's saddle; a hen's are her body's colour). */
  saddle: number;
  breast: number;
  tail: number;
  /** The flecks, bars or speckles over the body, and how much of it they cover (0–1). */
  fleck: number;
  flecking: number;
  comb: number;
  earlobe: number;
  beak: number;
  /** The bare shanks and toes. */
  legs: number;
}

type Palette = Omit<
  HenLook,
  'sex' | 'size' | 'plumage' | 'comb' | 'earlobe' | 'saddle'
> & { saddle?: number };

const PALETTES: Record<HenPlumage, Palette> = {
  'red-brown': {
    body: 0x8a4a22,
    hackle: 0xc27a30,
    breast: 0x94552a,
    tail: 0x1f1b17,
    fleck: 0x3a2414,
    flecking: 0.18,
    beak: 0xc9a466,
    legs: 0xc8a24c,
  },
  black: {
    body: 0x17171b,
    hackle: 0x22252b,
    breast: 0x1b1b1f,
    tail: 0x101519,
    fleck: 0x26382c,
    flecking: 0.2,
    beak: 0x4a4038,
    legs: 0x45464a,
  },
  white: {
    body: 0xebe5d9,
    hackle: 0xf3eee4,
    breast: 0xeee8dd,
    tail: 0xe0d9cb,
    fleck: 0xd2c8b6,
    flecking: 0.12,
    beak: 0xd6b46c,
    legs: 0xd8b64e,
  },
  speckled: {
    body: 0x2b2723,
    hackle: 0x3b342c,
    breast: 0x48423a,
    tail: 0x15130f,
    fleck: 0xcfc9bd,
    flecking: 0.3,
    beak: 0x9a8a6a,
    legs: 0x8e8c78,
  },
  buff: {
    body: 0xc4975a,
    hackle: 0xd8ad6c,
    breast: 0xcfa264,
    tail: 0x8e6232,
    fleck: 0xa47640,
    flecking: 0.15,
    beak: 0xd4b06a,
    legs: 0xd2b24e,
  },
  'grey-barred': {
    body: 0x77777a,
    hackle: 0x8a8a88,
    breast: 0x838381,
    tail: 0x58585a,
    fleck: 0xd0d0cb,
    flecking: 0.5,
    beak: 0xc8b47a,
    legs: 0xcfbf70,
  },
};

/** A random number in [0, 1) from a seed, and the next seed (mulberry32). */
export function henRandom(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) | 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}

/** A colour nudged by up to `by` (0–1) brighter or darker, and a little warmer or cooler. */
function nudge(colour: number, light: number, warm: number): number {
  const r = (colour >> 16) & 255;
  const g = (colour >> 8) & 255;
  const b = colour & 255;
  const k = 1 + light;
  const c = (v: number, w: number) =>
    Math.max(0, Math.min(255, Math.round(v * k * (1 + w))));
  return (c(r, warm) << 16) | (c(g, 0) << 8) | c(b, -warm);
}

/**
 * A village hen's look from a seed: her plumage (or the one asked for) with every colour varied a little as no two
 * hens are alike, her comb redder or paler, and her size (or the one asked for) about the breed's average.
 */
export function henLook(
  seed: number,
  plumage?: HenPlumage,
  size?: number,
): HenLook {
  let s = seed;
  const roll = () => {
    const [value, next] = henRandom(s);
    s = next;
    return value;
  };
  const kind =
    plumage ?? HEN_PLUMAGES[Math.floor(roll() * HEN_PLUMAGES.length)];
  if (!kind) throw new Error('No plumage');
  const base = PALETTES[kind];
  const light = (roll() - 0.5) * 0.24;
  const warm = (roll() - 0.5) * 0.12;
  const each = (colour: number) =>
    nudge(colour, light + (roll() - 0.5) * 0.08, warm);
  return {
    sex: 'hen',
    size: size ?? 0.85 + roll() * 0.3,
    plumage: kind,
    body: each(base.body),
    hackle: each(base.hackle),
    saddle: each(base.body),
    breast: each(base.breast),
    tail: each(base.tail),
    fleck: each(base.fleck),
    flecking: Math.max(0, Math.min(1, base.flecking * (0.7 + roll() * 0.6))),
    // A laying hen's comb is bright red; one off lay, or a young one, paler.
    comb: nudge(0xc42a2a, (roll() - 0.6) * 0.3, 0),
    earlobe: nudge(0xb3302a, (roll() - 0.5) * 0.2, 0),
    beak: each(base.beak),
    legs: each(base.legs),
  };
}

/**
 * A rooster's colours by plumage: the cock of each is brighter than the hen (the red-brown one the junglefowl's
 * black-breasted red: deep red back and wings, orange-gold hackle and saddle, black breast, green-black sickles).
 */
const ROOSTER_PALETTES: Record<HenPlumage, Palette & { saddle: number }> = {
  'red-brown': {
    body: 0x7a2812,
    hackle: 0xd9862c,
    saddle: 0xcf7a24,
    breast: 0x15130f,
    tail: 0x0e1a14,
    fleck: 0x5a2410,
    flecking: 0.08,
    beak: 0xc9a466,
    legs: 0xc8a24c,
  },
  black: {
    body: 0x141418,
    hackle: 0x1c2026,
    saddle: 0x1a1f24,
    breast: 0x141417,
    tail: 0x0c1714,
    fleck: 0x23402e,
    flecking: 0.25,
    beak: 0x4a4038,
    legs: 0x45464a,
  },
  white: {
    body: 0xefe9dd,
    hackle: 0xf6f1e6,
    saddle: 0xf3eee3,
    breast: 0xefe9de,
    tail: 0xe8e2d6,
    fleck: 0xd8cfbd,
    flecking: 0.1,
    beak: 0xd6b46c,
    legs: 0xd8b64e,
  },
  speckled: {
    body: 0x24211d,
    hackle: 0x6a5a40,
    saddle: 0x5a4c36,
    breast: 0x2e2a25,
    tail: 0x10120f,
    fleck: 0xcfc9bd,
    flecking: 0.3,
    beak: 0x9a8a6a,
    legs: 0x8e8c78,
  },
  buff: {
    body: 0xb9823e,
    hackle: 0xe0ae62,
    saddle: 0xdba559,
    breast: 0xc79552,
    tail: 0x2a2014,
    fleck: 0x9c6a30,
    flecking: 0.12,
    beak: 0xd4b06a,
    legs: 0xd2b24e,
  },
  'grey-barred': {
    body: 0x727275,
    hackle: 0x9a9a96,
    saddle: 0x949490,
    breast: 0x7d7d7b,
    tail: 0x4e4e50,
    fleck: 0xd6d6d1,
    flecking: 0.5,
    beak: 0xc8b47a,
    legs: 0xcfbf70,
  },
};

/**
 * A village rooster's look from a seed: the cock's colours of his plumage, each varied a little, a bright red comb,
 * and his size about a desi rooster's (2–2.6 kg: 1.1–1.22 on the hen's scale).
 */
export function roosterLook(
  seed: number,
  plumage?: HenPlumage,
  size?: number,
): HenLook {
  const hen = henLook(seed, plumage, size);
  let s = seed ^ 0x2c0c;
  const roll = () => {
    const [value, next] = henRandom(s);
    s = next;
    return value;
  };
  const base = ROOSTER_PALETTES[hen.plumage];
  const light = (roll() - 0.5) * 0.2;
  const warm = (roll() - 0.5) * 0.1;
  const each = (colour: number) =>
    nudge(colour, light + (roll() - 0.5) * 0.06, warm);
  return {
    ...hen,
    sex: 'rooster',
    size: size ?? 1.1 + roll() * 0.12,
    body: each(base.body),
    hackle: each(base.hackle),
    saddle: each(base.saddle),
    breast: each(base.breast),
    tail: each(base.tail),
    fleck: each(base.fleck),
    flecking: Math.max(0, Math.min(1, base.flecking * (0.7 + roll() * 0.6))),
    comb: nudge(0xcc2626, (roll() - 0.4) * 0.15, 0),
    earlobe: nudge(0xbb2a24, (roll() - 0.5) * 0.15, 0),
    beak: each(base.beak),
    legs: each(base.legs),
  };
}

/** What she is doing, over seconds to minutes. */
export type HenActivity =
  | 'forage'
  | 'feed'
  | 'alert'
  | 'flee'
  | 'rest'
  | 'preen'
  | 'dust-bathe'
  | 'shelter'
  | 'go-home'
  | 'hop-up'
  | 'roost'
  | 'hop-down'
  | 'crow'
  | 'tidbit'
  | 'hide'
  | 'defend'
  | 'dead'
  | 'drink'
  | 'spar';

/** What her body is doing this moment, for the client to draw. */
export type HenPose =
  | 'stand'
  | 'walk'
  | 'run'
  | 'peck'
  | 'scratch'
  | 'look'
  | 'alert'
  | 'sit'
  | 'dust'
  | 'shake'
  | 'preen'
  | 'perch'
  | 'hop'
  | 'crow'
  | 'tidbit'
  | 'hide'
  | 'defend'
  | 'drink'
  | 'stretch'
  | 'waltz';

/** What she says, for the client's sound. */
export type HenCall =
  | 'cluck'
  | 'alarm'
  | 'squawk'
  | 'food'
  | 'contented'
  | 'crow'
  | 'tidbit'
  | 'peep';

export interface HenSpot {
  x: number;
  z: number;
}

export interface Hen {
  id: string;
  look: HenLook;
  x: number;
  z: number;
  /** Off the ground (m): up on the perch, or on the way up or down. */
  y: number;
  /** How much she wants a drink (0 – 1). */
  parched: number;
  /** Her place in the pecking order (0 – 1): the higher pecks the lower aside at food. */
  rank: number;
  /** When a rooster's set-to with a rival ends (or ended) (clock). */
  sparredAt: number;
  /** A chick in a playful dash. */
  dashing?: boolean | undefined;
  /** A mother sitting with her chicks tucked under her: brooding until then (clock). */
  broodUntil?: number | undefined;
  /** The way she faces (rad, from +x towards −z: the vehicles' convention). */
  heading: number;
  /** Along her heading (m/s). */
  speed: number;
  activity: HenActivity;
  /** The clock when the activity is over (s). */
  until: number;
  pose: HenPose;
  poseStart: number;
  poseUntil: number;
  /** The foot she scratches with, the side she preens or rolls to: 1 left, −1 right. */
  side: 1 | -1;
  /** Where she is walking or running to. */
  target?: HenSpot | undefined;
  /** Where her head is turned to look: a threat, a flockmate, the grain. */
  lookAt?: HenSpot | undefined;
  /** The threat she is watching or running from. */
  watching?: string | undefined;
  /** Hungry 0–1; frightened 0–1 (it fades over half a minute). */
  hunger: number;
  fear: number;
  /** The clock of her last dust bath (s). */
  bathed: number;
  /** Her perch in the coop, and the hour she heads home this evening. */
  perch: number;
  homeHour: number;
  /** Things pecked up today (seeds, insects, grain). */
  eaten: number;
  /** What she says this step. */
  calls: HenCall[];
  /** A rooster's next crow (clock, s). */
  crowAt: number;
  /** The side she is going round something on (steer.ts). */
  avoid: number;
  /** Her age through life (0 hatched – 1 old): `henStage` names it; she grows by `henGrowth`. */
  age: number;
  /** A chick's mother (her id); a hen with chicks is broody. */
  mother?: string | undefined;
  broody: boolean;
  /** Hurt (caught by a dog and struggled free, or knocked by a vehicle): slower, feathers missing. */
  hurt: boolean;
  /** When her last flap-jump ended (clock): she cannot do them back to back. */
  flapped: number;
  seed: number;
}

/** Something she may run from, and its velocity (m/s). */
export interface HenThreat {
  id: string;
  kind: 'person' | 'vehicle' | 'dog' | 'cat';
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** A person she knows (the one who feeds her): she lets them come twice as near. */
  known?: boolean | undefined;
}

/** A handful of grain thrown down: eaten one peck at a time. */
export interface GrainPatch {
  x: number;
  z: number;
  radius: number;
  grains: number;
  /** Seen from this far (m; thrown grain from `HEN.grainSight`): a rooster's tidbit only by hens near him. */
  sight?: number;
  /** The rooster who found it and calls the hens to it (he does not eat it himself), and when it is forgotten (clock). */
  by?: string;
  until?: number;
}

export interface HenCoop {
  /** In front of the coop's ramp, on the ground. */
  door: HenSpot;
  /** Places on the perch; `heading` the way a hen sits on it (across the pole, facing out). */
  perches: readonly { x: number; z: number; y: number; heading?: number }[];
}

export interface HenWorld {
  /** Seconds, increasing. */
  clock: number;
  /** 0–24. */
  hour: number;
  /** 0 dry – 1 heavy. */
  rain: number;
  threats: readonly HenThreat[];
  /** Thrown grain: the hens eat from it (its `grains` go down). */
  grain: GrainPatch[];
  coop: HenCoop;
  /** Under a tree's canopy: where she rests out the midday heat. */
  shade: readonly HenSpot[];
  /** Under eaves or the coop: out of the rain. */
  cover: readonly HenSpot[];
  /** Loose dry soil she can bathe in. */
  dust: readonly HenSpot[];
  /** A pan or pot of water to drink from. */
  water?: readonly HenSpot[] | undefined;
  /** Whether she may stand at (x, z): not inside a wall, a trunk, a pit, or off the ground's edge. */
  open(x: number, z: number): boolean;
}

export const HEN = {
  /** First light and when she starts home (hours); each hen goes home up to `homeSpread` hours after `home`. */
  dawn: 6.1,
  home: 17.5,
  homeSpread: 0.6,
  /** Down at dawn spread like going home: her home spread times this (up to about a quarter hour). */
  dawnSpread: 0.4,
  /** A chick's playful dashes, a second (Unverified). */
  chickPlay: 0.05,
  /** Someone she knows may come this share as near as a stranger. */
  knownGround: 0.5,
  /** The pecking order at food: a peck at a lower hen within `peckNear` m at `peckChance` a peck. */
  peckNear: 0.35,
  peckChance: 0.15,
  /** A stretch (a wing and leg out together) or a rouse (a shake) now and then, a pose's end. */
  stretchChance: 0.03,
  /** Courting: the rooster's wing-drop dance round a hen within `near` m, `chance` a pose's end; `for` s. */
  court: { near: 1.2, chance: 0.05, for: 1.6 },
  /** Two roosters within `near` m: a set-to of `for` s (leaps every `leap` s), again after `again` s. */
  spar: { near: 3, for: { min: 6, max: 10 }, leap: 1.2, again: 120 },
  /** The midday heat she rests, preens and dust-bathes through (hours). */
  midday: { from: 11.5, to: 15.5 },
  /** Rain heavier than this sends her under cover; lighter than `shelterEnd` lets her out again. */
  shelterAt: 0.35,
  shelterEnd: 0.2,
  /** Walking while foraging, walking somewhere, hurrying to grain, running away (m/s at size 1). */
  speed: { forage: 0.3, walk: 0.5, hurry: 1.4, run: 3 },
  /** How quickly she speeds up and slows (m/s²), and turns (rad/s) walking and running. */
  accel: { walk: 1.5, run: 7 },
  turn: { walk: 5, run: 9 },
  /** A foraging step: how far to the next spot (m); a scratch and a peck take this long (s). */
  forageStep: { min: 0.25, max: 1.2 },
  scratch: 0.35,
  peck: 0.3,
  /** At grain she pecks quicker. */
  grainPeck: 0.25,
  /** One forage peck in this many turns something up; how much one fills her (0–1 hunger). */
  findChance: 0.45,
  forageMeal: 0.002,
  grainMeal: 0.004,
  /** She gets hungry from full over this many seconds. */
  hungerSeconds: 4 * 3600,
  /** She notices grain thrown within this far (m), and comes for it hungrier than this. */
  grainSight: 25,
  grainHunger: 0.05,
  /**
   * How close a person may come before she runs (m): standing still, walking, and more for each m/s faster, more
   * still coming straight at her, less going past or away; frightened, further. She watches from `alertFactor` times as
   * far.
   */
  flight: {
    still: 0.6,
    perMetrePerSecond: 1.1,
    most: 6,
    coming: 1.35,
    going: 0.6,
    alertFactor: 2.2,
  },
  /** A car (or anything faster than a person): she runs if it would reach her within this long (s), or this near (m). */
  vehicleSeconds: 2.5,
  vehicleNear: 2.5,
  /** Running, she goes this far beyond where it is safe (m), then watches for this long (s). */
  fleeBeyond: { min: 1.5, max: 4 },
  watch: { min: 2, max: 6 },
  /** A flockmate bolting this near sets her off; nearer than `alarmWatch` she at least looks up (m). */
  alarmRun: 2.5,
  alarmWatch: 6,
  /** Fear fades over this long (s). */
  calmSeconds: 30,
  /** She keeps her distance from flockmates (m) and wanders back toward them past `flockReach`. */
  personalSpace: 0.3,
  flockReach: 5,
  /** A dust bath: loosening the soil, rolling in it (s, shorter than life's 20–30 min), then the shake (s). */
  bath: { loosen: 4, roll: { min: 60, max: 180 }, shake: 1.2, every: 1200 },
  /** Resting in shade, and a preening bout (s). */
  rest: { min: 60, max: 240 },
  preen: { min: 15, max: 45 },
  /** Hopping up onto the perch or down (s). */
  hop: 0.7,
  /**
   * Escaping something fast right on her: within `dodgeAt` m she cuts sharply to one side; within `flapAt` m she
   * flap-jumps up and away (`flapUp` m high, `flapFar` m, over `flap` s), not again for `flapRest` s.
   */
  dodgeAt: 1.8,
  flapAt: 0.9,
  flapUp: 0.5,
  flapFar: 1.6,
  flap: 0.55,
  flapRest: 1.2,
  /** Half her length (m at size 1): her breast and tail stand on open ground as well as her middle. */
  half: 0.15,
  /** Where life's stages begin on her age (0–1): a pullet at 8 weeks, grown at 6 months, old at 4 years. */
  ages: { young: 0.15, grown: 0.35, old: 0.85 },
  /** A chick keeps within this far of her mother (m), and runs under her at an alarm. */
  chickReach: 1.1,
  /** A broody hen stands her ground at this share of her flight distance, and calls her chicks to her finds this often. */
  broodyGround: 0.5,
  broodyTidbit: 0.5,
  /**
   * A mother hen and a cat: a cat within `sight` m of her or a chick she goes for, feathers up, wings out, squawking
   * (mother hens drive off cats and even dogs that come at their chicks), for at most `chaseFor` s, giving up once it
   * is `gone` m from them all, or once she is `leash` m from them. Her chicks freeze where they are meanwhile.
   */
  defend: { sight: 3.5, chaseFor: 7, gone: 4, leash: 3 },
  /**
   * The rooster: crowing before dawn on the perch from `preDawn` (hours), every `dawnCrow` s; by day every `dayCrow` s;
   * a crow lasts `crow` s. Last in at dusk by `lateHome` hours, first down at dawn by `earlyDown`. He runs at
   * `standGround` of a hen's flight distance, and looks round on `watchful` of his foraging pauses. A find is a tidbit he
   * calls the hens to on `tidbitChance` of them, seen from `tidbitSight` m.
   */
  rooster: {
    preDawn: 4.3,
    dawnCrow: { min: 30, max: 120 },
    dayCrow: { min: 300, max: 900 },
    crow: 2.6,
    lateHome: 0.25,
    earlyDown: 0.15,
    standGround: 0.7,
    watchful: 0.6,
    tidbitChance: 0.3,
    tidbitSight: 6,
    tidbit: { min: 3, max: 6 },
  },
  /**
   * Drinking (Unverified): thirsty again over `fill` s (faster by `heat` at midday), to the water above `from`, a
   * beakful scooped and swallowed head-back every `sip` s for `for` s.
   */
  drink: {
    fill: 700,
    heat: 1.6,
    from: 0.7,
    sip: 1.8,
    for: { min: 12, max: 25 },
  },
} as const;

/** A new hen standing at (x, z), or on her perch if it is night. */
export function newHen(
  id: string,
  seed: number,
  look: HenLook,
  at: HenSpot & { heading?: number },
  perch: number,
): Hen {
  const [spread, next] = henRandom(seed ^ 0x51ed);
  return {
    id,
    look,
    x: at.x,
    z: at.z,
    y: 0,
    heading: at.heading ?? 0,
    speed: 0,
    activity: 'forage',
    until: 0,
    pose: 'stand',
    poseStart: 0,
    poseUntil: 0,
    side: 1,
    hunger: 0.3,
    parched: 0.3,
    fear: 0,
    bathed: -Infinity,
    perch,
    homeHour:
      HEN.home +
      spread * HEN.homeSpread +
      (look.sex === 'rooster' ? HEN.rooster.lateHome : 0),
    eaten: 0,
    calls: [],
    crowAt: 5 + spread * 40,
    avoid: 0,
    age: 0.6,
    broody: false,
    hurt: false,
    flapped: -Infinity,
    rank: spread,
    sparredAt: -Infinity,
    seed: next,
  };
}

const isRooster = (hen: Hen) => hen.look.sex === 'rooster';

/** Her stage of life by her age: a downy chick, a growing pullet (or cockerel), grown, old. */
export type HenStage = 'chick' | 'young' | 'grown' | 'old';
export function henStage(age: number): HenStage {
  return age < HEN.ages.young
    ? 'chick'
    : age < HEN.ages.grown
      ? 'young'
      : age < HEN.ages.old
        ? 'grown'
        : 'old';
}

/** Her size as a share of her grown size at `age`: a chick a quarter to half, a pullet catching up. */
export function henGrowth(age: number): number {
  const { young, grown } = HEN.ages;
  if (age < young) return 0.25 + (age / young) * 0.3;
  if (age < grown) return 0.55 + ((age - young) / (grown - young)) * 0.45;
  return 1;
}

const isChick = (hen: Hen) => henStage(hen.age) === 'chick';

/** Each hen down off the perch a little after first light, by her own spread (as she goes home at dusk). */
const dawnOf = (hen: Hen) =>
  isRooster(hen)
    ? HEN.dawn - HEN.rooster.earlyDown
    : HEN.dawn + (hen.homeHour - HEN.home) * HEN.dawnSpread;

const night = (hen: Hen, hour: number) =>
  hour >= hen.homeHour || hour < dawnOf(hen);

/** How far a patch of grain is seen from. */
const sightOf = (patch: GrainPatch) => patch.sight ?? HEN.grainSight;

/** Grain she would go for: in sight, not eaten up, and (a rooster) not the tidbit he is calling the hens to. */
const wants = (hen: Hen, patch: GrainPatch) =>
  patch.grains > 0 &&
  !(isRooster(hen) && patch.by !== undefined) &&
  Math.hypot(patch.x - hen.x, patch.z - hen.z) < sightOf(patch);

function roll(hen: Hen): number {
  const [value, next] = henRandom(hen.seed);
  hen.seed = next;
  return value;
}

const between = (hen: Hen, range: { min: number; max: number }) =>
  range.min + roll(hen) * (range.max - range.min);

/** Her speeds scale with the square root of her size (a smaller hen takes quicker, shorter steps). */
/** Her speeds go with the square root of her size as she is now; old she is slower, broody she keeps her chicks' pace. */
const pace = (hen: Hen, speed: number) =>
  speed *
  (hen.hurt ? 0.7 : 1) *
  Math.sqrt(hen.look.size * henGrowth(hen.age)) *
  (henStage(hen.age) === 'old' ? 0.85 : 1) *
  (hen.broody ? 0.7 : 1);

function setPose(hen: Hen, pose: HenPose, clock: number, seconds: number) {
  hen.pose = pose;
  hen.poseStart = clock;
  hen.poseUntil = clock + seconds;
}

function begin(
  hen: Hen,
  activity: HenActivity,
  clock: number,
  seconds: number,
) {
  hen.activity = activity;
  hen.until = clock + seconds;
  hen.target = undefined;
  hen.lookAt = undefined;
  hen.watching = undefined;
  setPose(hen, 'stand', clock, 0);
}

/** How much a threat bothers her now: nothing, enough to watch it, or enough to run. */
function judge(hen: Hen, t: HenThreat): { level: 0 | 1 | 2; distance: number } {
  const dx = hen.x - t.x;
  const dz = hen.z - t.z;
  const distance = Math.hypot(dx, dz);
  const speed = Math.hypot(t.vx, t.vz);
  // How fast it closes on her (m/s): its velocity toward her.
  const closing = distance > 1e-6 ? (t.vx * dx + t.vz * dz) / distance : speed;
  const wary = 1 + hen.fear * 0.8;
  const f = HEN.flight;
  if (t.kind === 'vehicle' || speed > 4) {
    const soon = closing > 0.3 ? distance / closing : Infinity;
    if (soon < HEN.vehicleSeconds || distance < HEN.vehicleNear * wary)
      return { level: 2, distance };
    if (soon < HEN.vehicleSeconds * 2 || distance < HEN.vehicleNear * 2.5)
      return { level: 1, distance };
    return { level: 0, distance };
  }
  const heading =
    speed < 0.15
      ? 1
      : closing > 0.5 * speed
        ? f.coming
        : closing < 0
          ? f.going
          : 1;
  // A dog is chased off by nobody: she gives it twice a person's room; a cat (which takes chicks, not grown hens) a
  // little more than a person's.
  const kind =
    t.kind === 'dog'
      ? 2
      : t.kind === 'cat'
        ? 1.3
        : t.known
          ? HEN.knownGround
          : 1;
  const flight = Math.min(
    f.most,
    (f.still + f.perMetrePerSecond * speed) *
      heading *
      wary *
      kind *
      (isRooster(hen) ? HEN.rooster.standGround : 1) *
      (hen.broody ? HEN.broodyGround : 1),
  );
  if (distance < flight) return { level: 2, distance };
  if (distance < flight * f.alertFactor) return { level: 1, distance };
  return { level: 0, distance };
}

/** Somewhere she may stand near `want`: the spot itself, or the nearest open one round it. */
function openNear(world: HenWorld, want: HenSpot, from: HenSpot): HenSpot {
  if (world.open(want.x, want.z)) return want;
  const dx = want.x - from.x;
  const dz = want.z - from.z;
  const far = Math.hypot(dx, dz);
  const base = Math.atan2(dz, dx);
  for (const turn of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) {
    for (const reach of [far, far * 0.6, far * 0.3]) {
      const x = from.x + Math.cos(base + turn) * reach;
      const z = from.z + Math.sin(base + turn) * reach;
      if (world.open(x, z)) return { x, z };
    }
  }
  return { x: from.x, z: from.z };
}

/** Her flock's middle and her nearest flockmate's distance. */
function flockOf(hen: Hen, hens: readonly Hen[]) {
  let x = 0;
  let z = 0;
  let count = 0;
  let nearest = Infinity;
  for (const other of hens) {
    if (other === hen || other.activity === 'roost') continue;
    // The hens keep to their rooster: he counts as three.
    const weight = isRooster(other) ? 3 : 1;
    x += other.x * weight;
    z += other.z * weight;
    count += weight;
    nearest = Math.min(nearest, Math.hypot(other.x - hen.x, other.z - hen.z));
  }
  return count === 0
    ? { middle: undefined, nearest }
    : { middle: { x: x / count, z: z / count }, nearest };
}

function nearestOf(spots: readonly HenSpot[], from: HenSpot) {
  let best: HenSpot | undefined;
  let far = Infinity;
  for (const spot of spots) {
    const d = Math.hypot(spot.x - from.x, spot.z - from.z);
    if (d < far) {
      far = d;
      best = spot;
    }
  }
  return best;
}

/** A spot within `spread` (m) of `spot`, so the flock does not stand on one point. */
function round(hen: Hen, spot: HenSpot, spread: number): HenSpot {
  const a = roll(hen) * Math.PI * 2;
  const r = Math.sqrt(roll(hen)) * spread;
  return { x: spot.x + Math.cos(a) * r, z: spot.z + Math.sin(a) * r };
}

/** The rooster crows: he stands tall, flaps, stretches his neck up and crows. */
function crow(hen: Hen, clock: number, next: { min: number; max: number }) {
  begin(hen, 'crow', clock, HEN.rooster.crow);
  setPose(hen, 'crow', clock, HEN.rooster.crow);
  hen.calls.push('crow');
  hen.crowAt = clock + between(hen, next);
}

/** The next thing to do, when the last is over. */
function choose(hen: Hen, world: HenWorld) {
  const { clock, hour } = world;
  if (night(hen, hour)) {
    begin(hen, 'go-home', clock, 600);
    hen.target = world.coop.door;
    return;
  }
  if (world.rain > HEN.shelterAt && world.cover.length > 0) {
    const cover = nearestOf(world.cover, hen);
    if (cover) {
      begin(hen, 'shelter', clock, 60);
      hen.target = openNear(world, round(hen, cover, 0.6), hen);
      return;
    }
  }
  // A rooster crows now and then through the day, standing tall where he is.
  if (isRooster(hen) && clock >= hen.crowAt) {
    crow(hen, clock, HEN.rooster.dayCrow);
    return;
  }
  const grain = world.grain.find((patch) => wants(hen, patch));
  if (grain && hen.hunger > HEN.grainHunger) {
    begin(hen, 'feed', clock, 120);
    hen.target = openNear(world, round(hen, grain, grain.radius), hen);
    hen.lookAt = { x: grain.x, z: grain.z };
    return;
  }
  // Thirsty: to the water, a beakful at a time.
  const water = nearestOf(world.water ?? [], hen);
  if (water && hen.parched > HEN.drink.from) {
    begin(hen, 'drink', clock, between(hen, HEN.drink.for) + 20);
    hen.target = openNear(world, round(hen, water, 0.22), hen);
    hen.lookAt = { x: water.x, z: water.z };
    return;
  }
  const hot = hour >= HEN.midday.from && hour < HEN.midday.to;
  const dry = world.rain < 0.05;
  const pick = roll(hen);
  if (
    hot &&
    dry &&
    world.dust.length > 0 &&
    clock - hen.bathed > HEN.bath.every &&
    pick < 0.35
  ) {
    const dust = world.dust[Math.floor(roll(hen) * world.dust.length)];
    if (dust) {
      begin(hen, 'dust-bathe', clock, 600);
      hen.target = openNear(world, round(hen, dust, 0.8), hen);
      return;
    }
  }
  // Through the heat most rest; otherwise only a hen that has eaten well sits down.
  const restChance = hot ? 0.7 : hen.hunger < 0.2 ? 0.25 : 0;
  if (pick < restChance && hen.hunger < 0.6 && world.shade.length > 0) {
    const shade = nearestOf(world.shade, hen);
    if (shade) {
      begin(hen, 'rest', clock, between(hen, HEN.rest));
      hen.target = openNear(world, round(hen, shade, 1.5), hen);
      return;
    }
  }
  if (pick > 0.88) {
    begin(hen, 'preen', clock, between(hen, HEN.preen));
    setPose(hen, 'preen', clock, hen.until - clock);
    return;
  }
  begin(hen, 'forage', clock, 30 + roll(hen) * 90);
}

/** A foraging step's next spot: a short way off, back toward the flock if she has strayed. */
function nextForageSpot(
  hen: Hen,
  hens: readonly Hen[],
  world: HenWorld,
): HenSpot {
  const { middle } = flockOf(hen, hens);
  let angle = hen.heading + (roll(hen) - 0.5) * 2.4;
  if (middle && Math.hypot(middle.x - hen.x, middle.z - hen.z) > HEN.flockReach)
    angle = Math.atan2(-(middle.z - hen.z), middle.x - hen.x);
  const step = between(hen, HEN.forageStep);
  return openNear(
    world,
    {
      x: hen.x + Math.cos(angle) * step,
      z: hen.z - Math.sin(angle) * step,
    },
    hen,
  );
}

/** Foraging and feeding: walk, scratch, peck and look round in turn. */
function forage(hen: Hen, hens: readonly Hen[], world: HenWorld) {
  const { clock } = world;
  if (hen.target || clock < hen.poseUntil) return;
  const grain =
    hen.activity === 'feed'
      ? world.grain.find(
          (patch) =>
            patch.grains > 0 &&
            Math.hypot(patch.x - hen.x, patch.z - hen.z) < patch.radius + 0.4,
        )
      : undefined;
  if (hen.activity === 'feed') {
    if (!grain) {
      hen.until = clock;
      return;
    }
    // Head down and pecking quick, with a look round every few pecks.
    if (hen.pose === 'peck' && roll(hen) < 0.15) {
      setPose(hen, 'look', clock, 0.4 + roll(hen) * 0.6);
      return;
    }
    if (roll(hen) < 0.08) {
      hen.target = openNear(world, round(hen, grain, grain.radius), hen);
      return;
    }
    // The pecking order: a lower hen feeding right by her gets a peck and hops aside.
    const lower = hens.find(
      (other) =>
        other !== hen &&
        other.activity === 'feed' &&
        !isChick(other) &&
        !isRooster(other) &&
        other.rank < hen.rank &&
        Math.hypot(other.x - hen.x, other.z - hen.z) < HEN.peckNear,
    );
    if (lower && !isRooster(hen) && roll(hen) < HEN.peckChance) {
      hen.lookAt = { x: lower.x, z: lower.z };
      setPose(hen, 'peck', clock, HEN.grainPeck);
      const away = Math.atan2(-(lower.z - hen.z), lower.x - hen.x);
      lower.target = openNear(
        world,
        {
          x: lower.x + Math.cos(away) * 0.5,
          z: lower.z - Math.sin(away) * 0.5,
        },
        lower,
      );
      lower.calls.push('squawk');
      return;
    }
    grain.grains--;
    hen.eaten++;
    hen.hunger = Math.max(0, hen.hunger - HEN.grainMeal);
    setPose(hen, 'peck', clock, HEN.grainPeck);
    if (roll(hen) < 0.05) hen.calls.push('contented');
    return;
  }
  // A stretch now and then: one wing and the leg on that side out and back together; or a rouse, a shake of
  // every feather.
  if (roll(hen) < HEN.stretchChance) {
    hen.side = roll(hen) < 0.5 ? 1 : -1;
    if (roll(hen) < 0.6) setPose(hen, 'stretch', clock, 1.4);
    else setPose(hen, 'shake', clock, 0.8);
    return;
  }
  // A rooster courting: the wing on her far side dropped, he sidesteps round her.
  if (isRooster(hen) && roll(hen) < HEN.court.chance) {
    const her = hens.find(
      (other) =>
        !isRooster(other) &&
        !isChick(other) &&
        !other.broody &&
        other.activity === 'forage' &&
        Math.hypot(other.x - hen.x, other.z - hen.z) < HEN.court.near,
    );
    if (her) {
      hen.lookAt = { x: her.x, z: her.z };
      // Round her by a quarter turn, the dropped wing toward her.
      const round = Math.atan2(hen.z - her.z, hen.x - her.x) + 0.6;
      const r = Math.hypot(hen.x - her.x, hen.z - her.z);
      hen.target = openNear(
        world,
        { x: her.x + Math.cos(round) * r, z: her.z + Math.sin(round) * r },
        hen,
      );
      hen.side = 1;
      setPose(hen, 'waltz', clock, HEN.court.for);
      return;
    }
  }
  // After a step: a scratch or two, then pecks at what it turned up, then a look round, then on.
  const after = hen.pose;
  if (after === 'walk' || after === 'stand') {
    if (roll(hen) < 0.65) {
      hen.side = roll(hen) < 0.5 ? 1 : -1;
      setPose(hen, 'scratch', clock, HEN.scratch);
      return;
    }
    setPose(hen, 'peck', clock, HEN.peck);
    return;
  }
  if (after === 'scratch' && roll(hen) < 0.55) {
    hen.side = hen.side === 1 ? -1 : 1;
    setPose(hen, 'scratch', clock, HEN.scratch);
    return;
  }
  if ((after === 'scratch' || after === 'peck') && roll(hen) < 0.6) {
    if (roll(hen) < HEN.findChance) {
      // A rooster's find is often called to his hens: he picks it up and drops it, calling, and leaves it to them.
      const callsHer = isRooster(hen)
        ? HEN.rooster.tidbitChance
        : hen.broody
          ? HEN.broodyTidbit
          : 0;
      if (roll(hen) < callsHer) {
        const ahead = 0.12 * hen.look.size;
        const seconds = between(hen, HEN.rooster.tidbit);
        world.grain.push({
          x: hen.x + Math.cos(hen.heading) * ahead,
          z: hen.z - Math.sin(hen.heading) * ahead,
          radius: 0.12,
          grains: 8,
          sight: HEN.rooster.tidbitSight,
          by: hen.id,
          until: world.clock + seconds + 20,
        });
        begin(hen, 'tidbit', clock, seconds);
        setPose(hen, 'tidbit', clock, seconds);
        hen.calls.push('tidbit');
        return;
      }
      hen.eaten++;
      hen.hunger = Math.max(0, hen.hunger - HEN.forageMeal);
    }
    setPose(hen, 'peck', clock, HEN.peck * (0.8 + roll(hen) * 0.5));
    return;
  }
  // A rooster looks round far more than his hens, and longer.
  const watchful = isRooster(hen) ? HEN.rooster.watchful : 0.35;
  if (after !== 'look' && roll(hen) < watchful) {
    setPose(
      hen,
      'look',
      clock,
      (0.6 + roll(hen) * 1.2) * (isRooster(hen) ? 1.8 : 1),
    );
    if (roll(hen) < 0.1) hen.calls.push('cluck');
    return;
  }
  hen.target = nextForageSpot(hen, hens, world);
}

/** Turn toward `target` and speed up toward `want` (m/s), stepping aside from flockmates; true on arrival. */
function walkTo(
  hen: Hen,
  hens: readonly Hen[],
  world: HenWorld,
  want: number,
  seconds: number,
): boolean {
  const target = hen.target;
  if (!target) return true;
  const dx = target.x - hen.x;
  const dz = target.z - hen.z;
  const far = Math.hypot(dx, dz);
  const running = want > 1;
  if (far < (running ? 0.25 : 0.06)) {
    hen.target = undefined;
    hen.speed = running ? hen.speed * 0.5 : 0;
    return true;
  }
  // The way round whatever is between (a pit's edge, a wall, the tree): her whole length clear, looking ahead.
  const half = HEN.half * hen.look.size;
  const way = steerHeading(
    hen,
    world.open,
    hen.x,
    hen.z,
    Math.atan2(-dz, dx),
    half,
    Math.min(far, Math.max(0.4, hen.speed * 0.5)),
  );
  if (way === undefined) {
    hen.target = undefined;
    hen.speed = 0;
    return true;
  }
  let turn = way - hen.heading;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const most = (running ? HEN.turn.run : HEN.turn.walk) * seconds;
  const headingBefore = hen.heading;
  hen.heading += Math.max(-most, Math.min(most, turn));
  // Slow to turn sharply, and to stop on the spot.
  const facing = Math.max(0, Math.cos(turn));
  const goal = Math.min(want * facing, Math.sqrt(2 * HEN.accel.walk * far));
  const accel = (running ? HEN.accel.run : HEN.accel.walk) * seconds;
  hen.speed += Math.max(-accel * 2, Math.min(accel, goal - hen.speed));
  let mx = Math.cos(hen.heading) * hen.speed * seconds;
  let mz = -Math.sin(hen.heading) * hen.speed * seconds;
  // Never on top of a flockmate.
  for (const other of hens) {
    // Chicks crowd in under their mother and each other.
    if (
      other === hen ||
      other.y > 0.05 ||
      other.activity === 'hide' ||
      hen.mother === other.id ||
      (hen.mother !== undefined && other.mother === hen.mother)
    )
      continue;
    const ox = hen.x - other.x;
    const oz = hen.z - other.z;
    const d = Math.hypot(ox, oz);
    const room =
      HEN.personalSpace *
      (hen.look.size * henGrowth(hen.age) +
        other.look.size * henGrowth(other.age)) *
      0.5;
    if (d > 1e-6 && d < room) {
      const push = ((room - d) / room) * 0.6 * seconds;
      mx += (ox / d) * push;
      mz += (oz / d) * push;
    }
  }
  const x = hen.x + mx;
  const z = hen.z + mz;
  const fits = (px: number, pz: number) =>
    clearAt(world.open, px, pz, hen.heading, half);
  if (fits(x, z)) {
    hen.x = x;
    hen.z = z;
  } else if (fits(x, hen.z)) {
    hen.x = x;
  } else if (fits(hen.x, z)) {
    hen.z = z;
  } else {
    // Blocked: give up on that spot.
    hen.target = undefined;
    hen.speed = 0;
    return true;
  }
  if (!fits(hen.x, hen.z)) hen.heading = headingBefore;
  return false;
}

/** Run from (x, z): well beyond the distance it bothers her, swerving off the straight line. */
function bolt(
  hen: Hen,
  from: HenSpot,
  distance: number,
  world: HenWorld,
  id: string | undefined,
) {
  const { clock } = world;
  begin(hen, 'flee', clock, 8);
  hen.watching = id;
  hen.fear = Math.min(1, hen.fear + 0.5);
  hen.calls.push('alarm');
  const away = Math.atan2(hen.z - from.z, hen.x - from.x);
  const swerve = (roll(hen) - 0.5) * 1.1;
  const reach =
    Math.max(2, 4 - distance) + between(hen, HEN.fleeBeyond) * hen.look.size;
  const want = {
    x: hen.x + Math.cos(away + swerve) * reach,
    z: hen.z + Math.sin(away + swerve) * reach,
  };
  hen.target = openNear(world, want, hen);
  setPose(hen, 'run', clock, 8);
}

/** Step the flock `seconds` on. Hens are changed in place; grain is eaten from `world.grain`. */
export function stepFlock(
  hens: readonly Hen[],
  world: HenWorld,
  seconds: number,
): void {
  // A rooster's tidbit nobody came for is forgotten.
  for (let i = world.grain.length - 1; i >= 0; i--) {
    const until = world.grain[i]?.until;
    if (until !== undefined && world.clock > until) world.grain.splice(i, 1);
  }
  for (const hen of hens) {
    hen.calls.length = 0;
    hen.broody = hens.some((chick) => chick.mother === hen.id);
  }
  for (const hen of hens) stepHen(hen, hens, world, seconds);
}

function stepHen(
  hen: Hen,
  hens: readonly Hen[],
  world: HenWorld,
  seconds: number,
) {
  // Dead: she lies where she fell.
  if (hen.activity === 'dead') {
    hen.speed = 0;
    hen.calls.length = 0;
    return;
  }
  const { clock, hour } = world;
  hen.hunger = Math.min(1, hen.hunger + seconds / HEN.hungerSeconds);
  hen.parched = Math.min(
    1,
    hen.parched +
      (seconds / HEN.drink.fill) *
        (world.hour >= HEN.midday.from && world.hour < HEN.midday.to
          ? HEN.drink.heat
          : 1),
  );
  hen.fear = Math.max(0, hen.fear - seconds / HEN.calmSeconds);
  const dark = night(hen, hour);

  // On the perch at night she stays put: a hand reaching in gets a squawk.
  if (hen.activity === 'roost') {
    hen.speed = 0;
    if (!dark) {
      begin(hen, 'hop-down', clock, HEN.hop);
      setPose(hen, 'hop', clock, HEN.hop);
      hen.target = world.coop.door;
      return;
    }
    for (const t of world.threats)
      if (Math.hypot(t.x - hen.x, t.z - hen.z) < 0.6) {
        if (roll(hen) < seconds * 2) hen.calls.push('squawk');
        hen.lookAt = { x: t.x, z: t.z };
      }
    // Before first light the rooster crows from the perch, again and again.
    const preDawn = hour >= HEN.rooster.preDawn && hour < HEN.dawn;
    if (isRooster(hen) && preDawn && clock >= hen.crowAt) {
      setPose(hen, 'crow', clock, HEN.rooster.crow);
      hen.calls.push('crow');
      hen.crowAt = clock + between(hen, HEN.rooster.dawnCrow);
    }
    if (hen.pose === 'crow' && clock >= hen.poseUntil)
      setPose(hen, 'perch', clock, Infinity);
    return;
  }
  if (hen.activity === 'hop-up' || hen.activity === 'hop-down') {
    hop(hen, world);
    return;
  }
  // A chick goes where her mother goes.
  if (isChick(hen) && chick(hen, hens, world, seconds)) return;

  // What she sees coming: the worst threat, and a flockmate bolting near her.
  let worst: { t: HenThreat; level: 0 | 1 | 2; distance: number } | undefined;
  for (const t of world.threats) {
    // A mother hen does not run from a cat: she goes for it.
    if (hen.broody && t.kind === 'cat') continue;
    const seen = judge(hen, t);
    if (seen.level > 0 && (!worst || seen.level > worst.level))
      worst = { t, ...seen };
  }
  // Two roosters: a set-to, hackles up, leaping at each other; the lower gives way and the other crows.
  if (
    isRooster(hen) &&
    !dark &&
    hen.activity !== 'spar' &&
    clock - hen.sparredAt > HEN.spar.again
  ) {
    const rival = hens.find(
      (other) =>
        other !== hen &&
        isRooster(other) &&
        !isChick(other) &&
        Math.hypot(other.x - hen.x, other.z - hen.z) < HEN.spar.near,
    );
    if (rival && rival.activity !== 'roost' && rival.activity !== 'spar') {
      // Both square up at once, for the same while.
      const span = between(hen, HEN.spar.for);
      for (const [one, two] of [
        [hen, rival],
        [rival, hen],
      ] as const) {
        // Its end kept apart from `until`, so nothing else picks a new activity before the bout is settled.
        begin(one, 'spar', clock, Infinity);
        one.watching = two.id;
        one.sparredAt = clock + span;
        setPose(one, 'defend', clock, HEN.spar.leap);
      }
    }
  }
  // A cat near her chicks: she goes for it.
  if (hen.broody && !isChick(hen) && hen.activity !== 'defend' && !dark) {
    const chicks = hens.filter((each) => each.mother === hen.id);
    // Near a chick, or right by her.
    const cat = world.threats.find(
      (t) =>
        t.kind === 'cat' &&
        (Math.hypot(hen.x - t.x, hen.z - t.z) < HEN.defend.sight * 0.4 ||
          chicks.some(
            (each) => Math.hypot(each.x - t.x, each.z - t.z) < HEN.defend.sight,
          )),
    );
    if (cat && (!worst || worst.level < 2)) {
      begin(hen, 'defend', clock, HEN.defend.chaseFor);
      hen.watching = cat.id;
      hen.calls.push('squawk');
      setPose(hen, 'defend', clock, HEN.defend.chaseFor);
    }
  }
  // Her rooster's alarm: she looks up and watches what he watches.
  if (!isRooster(hen) && (!worst || worst.level < 1))
    for (const other of hens) {
      if (!isRooster(other) || other.activity !== 'alert') continue;
      // Just gone on guard against something.
      if (clock - other.poseStart > 0.5 || other.watching === undefined)
        continue;
      const d = Math.hypot(other.x - hen.x, other.z - hen.z);
      if (
        d < HEN.alarmWatch * 1.5 &&
        hen.activity !== 'alert' &&
        hen.activity !== 'flee' &&
        hen.activity !== 'go-home'
      ) {
        begin(hen, 'alert', clock, between(hen, HEN.watch));
        setPose(hen, 'alert', clock, hen.until - clock);
        hen.lookAt = other.lookAt ?? { x: other.x, z: other.z };
      }
    }
  // A hen bolting near her sets her off; the rooster judges for himself.
  if ((!worst || worst.level < 2) && !isRooster(hen))
    for (const other of hens) {
      if (other === hen || other.activity !== 'flee') continue;
      if (clock - other.poseStart > 1) continue;
      const d = Math.hypot(other.x - hen.x, other.z - hen.z);
      if (d < HEN.alarmRun && hen.activity !== 'flee') {
        // Away from whatever set it off, or from it.
        const from = other.watching
          ? world.threats.find((t) => t.id === other.watching)
          : undefined;
        bolt(hen, from ?? other, d, world, other.watching);
        break;
      }
      if (d < HEN.alarmWatch && hen.activity !== 'alert') {
        begin(hen, 'alert', clock, between(hen, HEN.watch));
        setPose(hen, 'alert', clock, hen.until - clock);
        hen.lookAt = { x: other.x, z: other.z };
      }
    }

  if (worst?.level === 2 && hen.activity !== 'flee') {
    bolt(hen, worst.t, worst.distance, world, worst.t.id);
  } else if (worst?.level === 2 && hen.activity === 'flee' && !hen.target) {
    // Still too near when she stopped: run on.
    bolt(hen, worst.t, worst.distance, world, worst.t.id);
  } else if (
    worst?.level === 1 &&
    hen.activity !== 'flee' &&
    hen.activity !== 'alert' &&
    hen.activity !== 'go-home'
  ) {
    begin(hen, 'alert', clock, between(hen, HEN.watch));
    setPose(hen, 'alert', clock, hen.until - clock);
    hen.watching = worst.t.id;
    hen.fear = Math.min(1, hen.fear + 0.15);
    // The rooster gives the alarm, his hens look up; a hen mutters.
    if (isRooster(hen)) hen.calls.push('alarm');
    else if (roll(hen) < 0.5) hen.calls.push('cluck');
  }
  if (worst && hen.watching === worst.t.id)
    hen.lookAt = { x: worst.t.x, z: worst.t.z };
  if (hen.activity === 'alert' && worst && worst.level >= 1)
    // Keeps watching while it is near.
    hen.until = Math.max(hen.until, clock + 1.5);

  // Night falling, rain setting in, grain thrown: the current activity gives way.
  const shelterNow =
    world.rain > HEN.shelterAt &&
    world.cover.length > 0 &&
    (hen.activity === 'forage' ||
      hen.activity === 'rest' ||
      hen.activity === 'dust-bathe' ||
      hen.activity === 'preen');
  const grainNow =
    (hen.activity === 'forage' ||
      hen.activity === 'rest' ||
      hen.activity === 'preen') &&
    hen.hunger > HEN.grainHunger &&
    world.grain.some((patch) => wants(hen, patch));
  const homeNow =
    dark &&
    hen.activity !== 'go-home' &&
    hen.activity !== 'flee' &&
    hen.activity !== 'alert';
  const rainOver = hen.activity === 'shelter' && world.rain < HEN.shelterEnd;
  if (clock >= hen.until || shelterNow || grainNow || homeNow || rainOver) {
    if (grainNow) hen.calls.push('food');
    choose(hen, world);
  }

  switch (hen.activity) {
    case 'defend': {
      const cat = world.threats.find((t) => t.id === hen.watching);
      const chicks = hens.filter((each) => each.mother === hen.id);
      // Seen off far enough from her chicks, or she has come too far from them.
      const gone =
        !cat ||
        chicks.every(
          (each) =>
            Math.hypot(each.x - cat.x, each.z - cat.z) > HEN.defend.gone,
        );
      const strayed =
        chicks.length > 0 &&
        chicks.every(
          (each) =>
            Math.hypot(each.x - hen.x, each.z - hen.z) > HEN.defend.leash,
        );
      if (gone || strayed) {
        // Seen off: back to her chicks, clucking.
        begin(hen, 'forage', clock, 10);
        hen.calls.push('cluck');
        break;
      }
      hen.lookAt = { x: cat.x, z: cat.z };
      hen.target = { x: cat.x, z: cat.z };
      // At a run, though she usually keeps her chicks' pace.
      walkTo(hen, hens, world, pace(hen, HEN.speed.run) / 0.7, seconds);
      if (hen.pose !== 'defend')
        setPose(hen, 'defend', clock, hen.until - clock);
      if (roll(hen) < seconds * 2) hen.calls.push('squawk');
      break;
    }
    case 'flee': {
      // Something fast right on her: a sharp cut to one side, and nearer still, a flap-jump up and away.
      const on = world.threats.find((t) => t.id === hen.watching) ?? worst?.t;
      if (on) {
        const d = Math.hypot(on.x - hen.x, on.z - hen.z);
        const fast = Math.hypot(on.vx, on.vz) > pace(hen, HEN.speed.run) * 0.9;
        if (hen.pose === 'hop') {
          // In the air: carried along her jump.
          const t = Math.min(1, (clock - hen.poseStart) / HEN.flap);
          hen.y = Math.sin(Math.PI * t) * HEN.flapUp * hen.look.size;
          const step = (HEN.flapFar / HEN.flap) * seconds;
          const x = hen.x + Math.cos(hen.heading) * step;
          const z = hen.z - Math.sin(hen.heading) * step;
          if (world.open(x, z)) {
            hen.x = x;
            hen.z = z;
          }
          if (t >= 1) {
            hen.y = 0;
            hen.flapped = clock;
            setPose(hen, 'run', clock, 8);
          }
          return;
        }
        if (fast && d < HEN.flapAt && clock - hen.flapped > HEN.flapRest) {
          // Up and away, off to the side of its line.
          const away = Math.atan2(-(hen.z - on.z), hen.x - on.x);
          hen.heading =
            away + (roll(hen) < 0.5 ? 1 : -1) * (0.6 + roll(hen) * 0.5);
          setPose(hen, 'hop', clock, HEN.flap);
          hen.calls.push('squawk');
          return;
        }
        if (fast && d < HEN.dodgeAt && hen.target && roll(hen) < seconds * 4) {
          const across =
            Math.atan2(hen.z - on.z, hen.x - on.x) +
            (roll(hen) < 0.5 ? 1.4 : -1.4);
          hen.target = openNear(
            world,
            {
              x: hen.x + Math.cos(across) * 2,
              z: hen.z + Math.sin(across) * 2,
            },
            hen,
          );
        }
      }
      if (walkTo(hen, hens, world, pace(hen, HEN.speed.run), seconds)) {
        hen.speed = 0;
        begin(hen, 'alert', clock, between(hen, HEN.watch));
        setPose(hen, 'alert', clock, hen.until - clock);
        if (worst) {
          hen.watching = worst.t.id;
          hen.lookAt = { x: worst.t.x, z: worst.t.z };
        }
      }
      return;
    }
    case 'alert':
      hen.speed = Math.max(0, hen.speed - HEN.accel.run * seconds);
      return;
    case 'forage':
    case 'feed': {
      const hurry = hen.activity === 'feed' && hen.pose !== 'peck';
      if (hen.target) {
        const far = Math.hypot(hen.target.x - hen.x, hen.target.z - hen.z);
        // A beaten rooster (or a hen pecked aside) goes off at a run.
        const want = hen.dashing
          ? HEN.speed.run
          : hurry && far > 1
            ? HEN.speed.hurry
            : HEN.speed.forage;
        if (hen.pose !== 'walk' && hen.pose !== 'run')
          setPose(hen, 'walk', clock, 0);
        if (walkTo(hen, hens, world, pace(hen, want), seconds)) {
          hen.speed = 0;
          hen.dashing = false;
          setPose(hen, 'stand', clock, 0);
        } else hen.pose = hen.speed > 1 ? 'run' : 'walk';
      } else {
        hen.speed = 0;
      }
      forage(hen, hens, world);
      return;
    }
    case 'rest':
    case 'shelter': {
      if (hen.target) {
        hen.pose = 'walk';
        walkTo(hen, hens, world, pace(hen, HEN.speed.walk), seconds);
        if (!hen.target) setPose(hen, 'sit', clock, hen.until - clock);
        return;
      }
      hen.speed = 0;
      // Sitting, now and then up to preen a while.
      if (clock >= hen.poseUntil) {
        if (hen.pose === 'sit' && roll(hen) < 0.3) {
          hen.side = roll(hen) < 0.5 ? 1 : -1;
          setPose(hen, 'preen', clock, between(hen, HEN.preen));
        } else setPose(hen, 'sit', clock, 20 + roll(hen) * 60);
      }
      if (hen.activity === 'shelter') hen.until = clock + 30;
      return;
    }
    case 'crow':
    case 'tidbit':
      hen.speed = Math.max(0, hen.speed - HEN.accel.run * seconds);
      return;
    case 'spar': {
      // Facing him, hackles up, head low; every so often a leap at him, feet first. When the bout is over (his time up
      // or the other's), the lower gives way at a run and the higher crows.
      const rival = hens.find((other) => other.id === hen.watching);
      const over =
        !rival || rival.activity !== 'spar' || clock >= hen.sparredAt;
      if (over) {
        if (rival && hen.rank < rival.rank) {
          const away = Math.atan2(hen.z - rival.z, hen.x - rival.x);
          begin(hen, 'forage', clock, 30);
          hen.target = openNear(
            world,
            { x: hen.x + Math.cos(away) * 4, z: hen.z + Math.sin(away) * 4 },
            hen,
          );
          hen.dashing = true;
          hen.calls.push('squawk');
        } else {
          begin(hen, 'forage', clock, 30);
          if (rival) {
            setPose(hen, 'crow', clock, HEN.rooster.crow);
            hen.calls.push('crow');
          }
        }
        return;
      }
      hen.speed = 0;
      hen.lookAt = { x: rival.x, z: rival.z };
      let turn = Math.atan2(-(rival.z - hen.z), rival.x - hen.x) - hen.heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      hen.heading += Math.max(-0.2, Math.min(0.2, turn));
      if (clock >= hen.poseUntil)
        setPose(
          hen,
          hen.pose === 'defend' ? 'hop' : 'defend',
          clock,
          hen.pose === 'defend' ? 0.5 : HEN.spar.leap,
        );
      return;
    }
    case 'drink': {
      // At the water's edge: dips her beak, scoops a beakful, raises her head and tips it back to swallow.
      if (hen.target) {
        hen.pose = 'walk';
        walkTo(hen, hens, world, pace(hen, HEN.speed.walk), seconds);
        if (!hen.target) {
          hen.until = clock + between(hen, HEN.drink.for);
          setPose(hen, 'drink', clock, HEN.drink.sip);
        }
        return;
      }
      hen.speed = 0;
      if (hen.lookAt) {
        let turn =
          Math.atan2(-(hen.lookAt.z - hen.z), hen.lookAt.x - hen.x) -
          hen.heading;
        turn = Math.atan2(Math.sin(turn), Math.cos(turn));
        const most = HEN.turn.walk * seconds;
        hen.heading += Math.max(-most, Math.min(most, turn));
      }
      if (clock >= hen.poseUntil) setPose(hen, 'drink', clock, HEN.drink.sip);
      hen.parched = Math.max(0, hen.parched - seconds / 15);
      if (hen.parched <= 0.05) hen.until = Math.min(hen.until, clock);
      return;
    }
    case 'preen':
      hen.speed = 0;
      if (clock >= hen.poseUntil) {
        hen.side = hen.side === 1 ? -1 : 1;
        setPose(hen, 'preen', clock, 4 + roll(hen) * 8);
      }
      return;
    case 'dust-bathe': {
      if (hen.target) {
        hen.pose = 'walk';
        walkTo(hen, hens, world, pace(hen, HEN.speed.walk), seconds);
        if (!hen.target) {
          hen.side = 1;
          setPose(hen, 'scratch', clock, HEN.bath.loosen);
        }
        return;
      }
      hen.speed = 0;
      if (clock < hen.poseUntil) {
        // Loosening the soil: scratches with alternate feet.
        if (hen.pose === 'scratch')
          hen.side =
            Math.floor((clock - hen.poseStart) / HEN.scratch) % 2 === 0
              ? 1
              : -1;
        return;
      }
      if (hen.pose === 'scratch') {
        setPose(hen, 'dust', clock, between(hen, HEN.bath.roll));
        hen.until = Math.max(hen.until, hen.poseUntil + 60);
      } else if (hen.pose === 'dust') {
        setPose(hen, 'shake', clock, HEN.bath.shake);
        hen.bathed = clock;
      } else if (hen.pose === 'shake') {
        hen.activity = 'preen';
        hen.until = clock + between(hen, HEN.preen);
        setPose(hen, 'preen', clock, hen.until - clock);
      } else {
        setPose(hen, 'scratch', clock, HEN.bath.loosen);
      }
      return;
    }
    case 'go-home': {
      hen.pose = 'walk';
      if (walkTo(hen, hens, world, pace(hen, HEN.speed.walk), seconds)) {
        const door = world.coop.door;
        if (Math.hypot(door.x - hen.x, door.z - hen.z) < 0.5) {
          begin(hen, 'hop-up', clock, HEN.hop);
          setPose(hen, 'hop', clock, HEN.hop);
          hen.target = { x: hen.x, z: hen.z };
        } else hen.target = door;
      }
      hen.until = clock + 600;
      return;
    }
  }
}

/**
 * A chick with her mother: pecking about within a metre of her, hurrying back peeping when she strays, running under
 * her at any alarm and staying there while she sits or broods. False if she has no mother to keep to.
 */
function chick(
  hen: Hen,
  hens: readonly Hen[],
  world: HenWorld,
  seconds: number,
): boolean {
  const { clock } = world;
  const mother = hens.find((each) => each.id === hen.mother);
  if (!mother) return false;
  const far = Math.hypot(mother.x - hen.x, mother.z - hen.z);
  // Their mother going for a cat: they freeze where they are, crouched, peeping.
  if (mother.activity === 'defend') {
    if (hen.activity !== 'hide') begin(hen, 'hide', clock, 5);
    hen.speed = 0;
    hen.target = undefined;
    if (hen.pose !== 'sit') setPose(hen, 'sit', clock, Infinity);
    if (roll(hen) < seconds * 2) hen.calls.push('peep');
    return true;
  }
  const near = world.threats.some((t) => judge(hen, t).level >= 1);
  const alarmed =
    near ||
    mother.activity === 'alert' ||
    mother.activity === 'flee' ||
    hens.some((other) => other.calls.includes('alarm'));
  const sitting = mother.pose === 'sit' || mother.activity === 'roost';
  if (alarmed || sitting) {
    // Under her: run to her, then tucked in among her feathers.
    if (hen.activity !== 'hide') begin(hen, 'hide', clock, 5);
    if (far > 0.12) {
      hen.target = { x: mother.x, z: mother.z };
      walkTo(
        hen,
        hens,
        world,
        pace(hen, alarmed ? HEN.speed.run : HEN.speed.walk),
        seconds,
      );
      hen.pose = hen.speed > 0.6 ? 'run' : 'walk';
      if (alarmed && roll(hen) < seconds * 3) hen.calls.push('peep');
    } else {
      hen.speed = 0;
      hen.y = 0;
      // On the ground under her (never lifted when she flaps up): each a little off her middle, by its own angle,
      // and she, sitting, broods them.
      if (mother.y < 0.05) {
        const a = (hen.perch * 2.4) % (Math.PI * 2);
        hen.x = mother.x + Math.cos(a) * 0.05;
        hen.z = mother.z + Math.sin(a) * 0.05;
        if (mother.pose === 'sit') mother.broodUntil = clock + 0.5;
      }
      if (hen.pose !== 'hide') setPose(hen, 'hide', clock, Infinity);
    }
    return true;
  }
  if (hen.activity === 'hide' || hen.activity === 'roost') {
    begin(hen, 'forage', clock, 20);
    hen.y = 0;
  }
  if (far > HEN.chickReach) {
    // Strayed: back to her, peeping.
    hen.target = openNear(world, round(hen, mother, 0.4), hen);
    if (roll(hen) < seconds * 2) hen.calls.push('peep');
  }
  hen.activity = mother.activity === 'feed' ? 'feed' : 'forage';
  hen.until = clock + 10;
  // Play: now and then a sudden dash a little way, wings out and flapping, then back to pecking.
  if (
    !hen.dashing &&
    far < HEN.chickReach * 0.7 &&
    roll(hen) < seconds * HEN.chickPlay
  ) {
    const ang = roll(hen) * Math.PI * 2;
    hen.target = openNear(
      world,
      {
        x: hen.x + Math.cos(ang) * 0.9,
        z: hen.z + Math.sin(ang) * 0.9,
      },
      hen,
    );
    hen.dashing = true;
  }
  if (hen.target) {
    if (hen.pose !== 'walk' && hen.pose !== 'run')
      setPose(hen, 'walk', clock, 0);
    if (
      walkTo(
        hen,
        hens,
        world,
        pace(
          hen,
          hen.dashing
            ? HEN.speed.run
            : far > 2
              ? HEN.speed.hurry
              : HEN.speed.forage,
        ),
        seconds,
      )
    ) {
      hen.speed = 0;
      hen.dashing = false;
      setPose(hen, 'stand', clock, 0);
    } else hen.pose = hen.dashing || hen.speed > 0.6 ? 'run' : 'walk';
  } else hen.speed = 0;
  // Their mother drinking: they drink beside her at the water, a sip and a head tipped back.
  const water = nearestOf(world.water ?? [], hen);
  if (
    mother.activity === 'drink' &&
    water &&
    Math.hypot(water.x - hen.x, water.z - hen.z) < 0.6 &&
    !hen.target
  ) {
    hen.speed = 0;
    if (clock >= hen.poseUntil) setPose(hen, 'drink', clock, HEN.drink.sip);
    hen.parched = Math.max(0, hen.parched - seconds / 15);
    return true;
  }
  // Pecking at whatever she pecks at; short steps round her; now and then a preen of its down.
  if (!hen.target && clock >= hen.poseUntil && roll(hen) < 0.05) {
    hen.side = roll(hen) < 0.5 ? 1 : -1;
    setPose(hen, 'preen', clock, 1.5 + roll(hen) * 2);
    return true;
  }
  if (!hen.target && clock >= hen.poseUntil) {
    const r = roll(hen);
    if (r < 0.5) setPose(hen, 'peck', clock, HEN.peck * 0.8);
    else if (r < 0.65) setPose(hen, 'look', clock, 0.5);
    else hen.target = openNear(world, round(hen, mother, 0.7), hen);
    if (r < 0.5 && roll(hen) < HEN.findChance) {
      hen.eaten++;
      hen.hunger = Math.max(0, hen.hunger - HEN.forageMeal);
    }
    if (roll(hen) < 0.08) hen.calls.push('peep');
  }
  return true;
}

/** Up onto her perch from the door, or down from it: a flap and a jump along an arc. */
function hop(hen: Hen, world: HenWorld) {
  const { clock } = world;
  const perch =
    world.coop.perches[hen.perch % Math.max(1, world.coop.perches.length)];
  const door = world.coop.door;
  if (!perch) {
    begin(hen, 'forage', clock, 30);
    return;
  }
  const up = hen.activity === 'hop-up';
  if (up && hen.broody) {
    // With chicks she does not fly up: she settles on the ground in the coop's shelter and broods them under her.
    broodFor(hen, world);
    return;
  }
  const t = Math.min(1, (clock - hen.poseStart) / HEN.hop);
  const from = up ? { x: door.x, z: door.z, y: 0 } : perch;
  const to = up ? perch : { x: door.x, z: door.z, y: 0 };
  hen.x = from.x + (to.x - from.x) * t;
  hen.z = from.z + (to.z - from.z) * t;
  hen.y = from.y + (to.y - from.y) * t + Math.sin(Math.PI * t) * 0.25;
  hen.speed = 0;
  if (Math.hypot(to.x - from.x, to.z - from.z) > 0.01)
    hen.heading = Math.atan2(-(to.z - from.z), to.x - from.x);
  if (t < 1) return;
  hen.y = to.y;
  if (up) {
    if (perch.heading !== undefined) hen.heading = perch.heading;
    begin(hen, 'roost', clock, Infinity);
    setPose(hen, 'perch', clock, Infinity);
  } else {
    begin(hen, 'forage', clock, 20 + roll(hen) * 40);
  }
}

/** A broody hen's night: sitting on the ground under the coop with her chicks under her. */
function broodFor(
  hen: Hen,
  world: { clock: number; cover: readonly HenSpot[]; coop: HenCoop },
) {
  const spot = world.cover[0] ?? world.coop.door;
  hen.x = spot.x;
  hen.z = spot.z;
  hen.y = 0;
  hen.speed = 0;
  begin(hen, 'roost', world.clock, Infinity);
  setPose(hen, 'sit', world.clock, Infinity);
}

/** Put a hen straight onto her perch (the demo opening at night); a broody one on the ground with her chicks. */
export function roostHen(
  hen: Hen,
  coop: HenCoop,
  cover: readonly HenSpot[] = [],
): void {
  if (hen.broody) {
    broodFor(hen, { clock: 0, cover, coop });
    return;
  }
  const perch = coop.perches[hen.perch % Math.max(1, coop.perches.length)];
  if (!perch) return;
  hen.x = perch.x;
  hen.z = perch.z;
  hen.y = perch.y;
  if (perch.heading !== undefined) hen.heading = perch.heading;
  hen.speed = 0;
  begin(hen, 'roost', 0, Infinity);
  setPose(hen, 'perch', 0, Infinity);
}

/** Caught or struck: hurt, she struggles free and runs (feathers missing, slower); or killed, she lies still. */
export function henStruck(hen: Hen, killed: boolean, clock: number): void {
  hen.calls.push('squawk');
  if (killed) {
    hen.activity = 'dead';
    hen.until = Infinity;
    hen.pose = 'sit';
    hen.poseStart = clock;
    hen.poseUntil = Infinity;
    hen.speed = 0;
    hen.y = 0;
    hen.target = undefined;
    return;
  }
  hen.hurt = true;
  hen.fear = 1;
  hen.activity = 'flee';
  hen.until = clock + 6;
  hen.pose = 'run';
  hen.poseStart = clock;
  hen.poseUntil = clock + 6;
}
