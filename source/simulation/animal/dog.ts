/**
 * A Kerala village dog (naadan patti, the Indian pariah dog or INDog): what he does, where and when, stepped on the
 * server's clock. Pure data and arithmetic: the client draws him from `pose`, `gait`, `speed`, `heading`, `lookAt`
 * and his `mood` (tail, ears, mouth).
 *
 * He sleeps or dozes half the day and more: through the midday heat in shade and through the small hours near his
 * house, waking to bark at anyone about at night. Before lying down he turns round once or twice on the spot; he
 * gets up with a stretch and often a shake. Awake he wanders his house's ground nose-down, zigzagging on a scent,
 * stopping to scratch an itch. His owner he greets with his whole back end wagging and trots after at a few metres,
 * sitting or lying when he stops. A stranger he watches stiff-tailed, ears forward; coming onto his ground, he barks
 * in bouts and keeps his distance, backing off as the stranger comes on and following him off, still barking, when he
 * goes; someone running at him he flees with his tail tucked (village dogs are used to stones). Hens he may stalk and
 * chase, head low then flat out, giving up after a few seconds. Running and the heat make him pant; heavy rain sends
 * him under cover, and he shakes himself when it stops.
 *
 * Sources: Pal (2001, 2005) on free-ranging dogs in India (activity through the day, territory and barking); Bhadra
 * et al. on free-ranging dogs' daily rhythm; Coppinger and Schneider on gaits; field observation. Distances, speeds
 * and timings are Unverified in the asset sheet.
 */

import { henRandom } from './hen.js';
import { clearAt, steerHeading } from './steer.js';

export type DogCoat =
  | 'fawn'
  | 'red'
  | 'black'
  | 'black-and-tan'
  | 'white-patched'
  | 'brindle';

export const DOG_COATS: readonly DogCoat[] = [
  'fawn',
  'red',
  'black',
  'black-and-tan',
  'white-patched',
  'brindle',
];

/** How his coat is laid out over his body. */
export type DogPattern = 'solid' | 'tan-points' | 'patched' | 'brindle';

/** Who he is to look at: his size and every colour, as 0xRRGGBB. */
export interface DogLook {
  /** 1 = an average village dog: about 17 kg, 0.5 m at the shoulder. Speeds go with its square root. */
  size: number;
  coat: DogCoat;
  pattern: DogPattern;
  /** The main coat colour. */
  base: number;
  /** The second colour: tan points, patches or brindle stripes. */
  mark: number;
  /** White on the chest, muzzle, feet and tail tip (0 none – 1 a lot). */
  white: number;
  /** Paler underside and inside the legs (0–1), as a pariah dog's often are. */
  pale: number;
  nose: number;
  eyes: number;
  /** How tight his tail curls over his back (0 a sickle – 1 a full curl). */
  curl: number;
  /** A slimmer or stockier build (−1 – 1). */
  build: number;
}

interface CoatPalette {
  pattern: DogPattern;
  base: number;
  mark: number;
  white: number;
  pale: number;
}

const COATS: Record<DogCoat, CoatPalette> = {
  fawn: {
    pattern: 'solid',
    base: 0xc49a62,
    mark: 0x8a6438,
    white: 0.25,
    pale: 0.5,
  },
  red: {
    pattern: 'solid',
    base: 0xa4582a,
    mark: 0x6e3818,
    white: 0.3,
    pale: 0.4,
  },
  black: {
    pattern: 'solid',
    base: 0x1c1a19,
    mark: 0x2c2826,
    white: 0.35,
    pale: 0,
  },
  'black-and-tan': {
    pattern: 'tan-points',
    base: 0x1e1b19,
    mark: 0xb0743c,
    white: 0.1,
    pale: 0,
  },
  'white-patched': {
    pattern: 'patched',
    base: 0xe8e2d6,
    mark: 0x6a4428,
    white: 0,
    pale: 0,
  },
  brindle: {
    pattern: 'brindle',
    base: 0x8a6440,
    mark: 0x2a2018,
    white: 0.2,
    pale: 0.2,
  },
};

function nudge(colour: number, light: number, warm: number): number {
  const r = (colour >> 16) & 255;
  const g = (colour >> 8) & 255;
  const b = colour & 255;
  const c = (v: number, w: number) =>
    Math.max(0, Math.min(255, Math.round(v * (1 + light) * (1 + w))));
  return (c(r, warm) << 16) | (c(g, 0) << 8) | c(b, -warm);
}

/** A village dog's look from a seed: his coat (or the one asked for), every colour varied, his size and build. */
export function dogLook(seed: number, coat?: DogCoat, size?: number): DogLook {
  let s = seed ^ 0x0d06;
  const roll = () => {
    const [value, next] = henRandom(s);
    s = next;
    return value;
  };
  const kind = coat ?? DOG_COATS[Math.floor(roll() * DOG_COATS.length)];
  if (!kind) throw new Error('No coat');
  const p = COATS[kind];
  const light = (roll() - 0.5) * 0.24;
  const warm = (roll() - 0.5) * 0.12;
  const each = (colour: number) =>
    nudge(colour, light + (roll() - 0.5) * 0.06, warm);
  return {
    size: size ?? 0.85 + roll() * 0.3,
    coat: kind,
    pattern: p.pattern,
    base: each(p.base),
    mark: each(p.mark),
    white: Math.max(0, Math.min(1, p.white + (roll() - 0.5) * 0.3)),
    pale: Math.max(0, Math.min(1, p.pale + (roll() - 0.5) * 0.2)),
    nose: nudge(0x1a1716, (roll() - 0.5) * 0.3, 0),
    eyes: nudge(0x6a4214, (roll() - 0.5) * 0.4, 0),
    curl: 0.45 + roll() * 0.5,
    build: (roll() - 0.5) * 1.2,
  };
}

/** What he is doing, over seconds to minutes. */
export type DogActivity =
  | 'wander'
  | 'rest'
  | 'sleep'
  | 'greet'
  | 'follow'
  | 'watch'
  | 'bark'
  | 'retreat'
  | 'flee'
  | 'stalk'
  | 'chase'
  | 'shelter'
  | 'scratch'
  | 'wake'
  | 'eat'
  | 'petted'
  | 'play'
  | 'pursue'
  | 'warn'
  | 'meet'
  | 'see-off'
  | 'give-way'
  | 'romp'
  | 'nurse'
  | 'suckle'
  | 'drink'
  | 'livestock';

/** What his body is doing this moment. */
export type DogPose =
  | 'stand'
  | 'move'
  | 'sniff'
  | 'sit'
  | 'lie'
  | 'curl'
  | 'circle'
  | 'scratch'
  | 'shake'
  | 'bark'
  | 'stretch'
  | 'stalk'
  | 'eat'
  | 'wait'
  | 'lean'
  | 'belly'
  | 'growl'
  | 'lunge'
  | 'side'
  | 'suckle'
  | 'lap';

/** His gait for the speed he is going. */
export type DogGait = 'walk' | 'trot' | 'gallop';

/** What he says, for the client's sound. */
export type DogCall =
  | 'bark'
  | 'growl'
  | 'whine'
  | 'yelp'
  | 'pant'
  | 'snarl'
  | 'snap'
  | 'bite';

/** How he meets trouble: timid (keeps well off, flees, bites only cornered), steady, or fierce (stands his ground). */
export type DogTemper = 'timid' | 'steady' | 'fierce';
export const DOG_TEMPERS: readonly DogTemper[] = ['timid', 'steady', 'fierce'];

/** His tail, ears and mouth: how he feels, for the client to draw. */
export interface DogMood {
  /** Tail: 1 high and stiff (alert), 0.5 carried as usual, 0 tucked between his legs (afraid). */
  tail: number;
  /** How hard he wags (0 – 1, a greeting's whole back end). */
  wag: number;
  /** Ears: 1 pricked forward, 0.5 relaxed, 0 laid flat back. */
  ears: number;
  /** Panting: mouth open, tongue out (0 – 1). */
  pant: number;
  /** A yawn: the mouth wide, the tongue curled (0 – 1); left out, none. */
  yawn?: number;
}

/** Cattle and goats about, as he sees them: an ox or cow pawing and snorting at him is `bluffing`. */
export interface DogBeast {
  id: string;
  kind: 'cow' | 'goat';
  x: number;
  z: number;
  vx: number;
  vz: number;
  bluffing: boolean;
}

export interface DogSpot {
  x: number;
  z: number;
}

/** A person he knows (his owner) or does not. */
export interface DogPerson {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  known: boolean;
  /** On a bicycle or in a vehicle (a dog chases those alongside, out of the wheels' way); on foot when absent. */
  riding?: 'cycle' | 'vehicle' | undefined;
}

/** A hen he may chase. */
export interface DogPrey {
  id: string;
  x: number;
  z: number;
  /** Up on the perch or otherwise out of reach. */
  safe: boolean;
  /** Running: a hen dashing off sets a dog after her at once. */
  running?: boolean;
  /** Off the ground (m): a hen flap-jumping is out of his jaws. */
  y?: number;
  /** A cat (not a hen): up out of reach he barks at her from below; at bay (arched, swatting) he keeps off her and
   * barks; he never gets hold of one. */
  cat?: { up: boolean; atBay: boolean } | undefined;
}

/** Another dog, as he sees it. */
export interface DogOther {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Of his own house (a housemate: friends) or another's. */
  housemate: boolean;
  temper: DogTemper;
  activity: DogActivity;
  /** Whom that dog is busy with (to answer a play-bow, or a seeing-off). */
  with?: string | undefined;
  /** His mother (to a young pup), or her pup (to his mother). */
  kin?: 'mother' | 'pup' | undefined;
  /** Which way that dog faces (rad). */
  heading?: number | undefined;
}

export interface DogWorld {
  clock: number;
  hour: number;
  rain: number;
  people: readonly DogPerson[];
  prey: readonly DogPrey[];
  /** His house's ground: the middle of what he calls his, and how far it goes (m). */
  home: DogSpot;
  range: number;
  /** His bed: where he sleeps at night. */
  bed: DogSpot;
  shade: readonly DogSpot[];
  cover: readonly DogSpot[];
  /** Food thrown down for him: eaten a bite at a time (`bites` go down). */
  food: DogFood[];
  /** Someone reaching out to stroke him now. */
  pet?: { by: string } | undefined;
  /** Other dogs about. */
  dogs?: readonly DogOther[];
  open(x: number, z: number): boolean;
  /** A bowl, pot or pan of water to drink from. */
  water?: readonly DogSpot[] | undefined;
  /** Cattle and goats about the place. */
  livestock?: readonly DogBeast[] | undefined;
}

/** Scraps thrown down for a dog (rice, a bit of fish, a roti): who threw them, and bites left. */
export interface DogFood {
  x: number;
  z: number;
  bites: number;
  by: string;
}

export interface Dog {
  id: string;
  look: DogLook;
  x: number;
  z: number;
  heading: number;
  speed: number;
  gait: DogGait;
  activity: DogActivity;
  until: number;
  pose: DogPose;
  poseStart: number;
  poseUntil: number;
  /** Turns of a circle left before he lies down; the way he turns. */
  turns: number;
  side: 1 | -1;
  target?: DogSpot | undefined;
  lookAt?: DogSpot | undefined;
  /** Whom he is with: greeting, following, watching, barking at, fleeing from or chasing. */
  with?: string | undefined;
  mood: DogMood;
  /** Sleepiness 0 – 1 (it builds awake, drains asleep), heat 0 – 1 (running, the midday sun), wet 0 – 1. */
  tired: number;
  heat: number;
  wet: number;
  /** How keen he is on chasing hens (0 – 1): his own, from his seed. */
  prey: number;
  /** When he last chased (clock): he leaves the hens a while after. */
  chased: number;
  calls: DogCall[];
  /** Hungry 0 – 1 (it builds over hours, a bite of food takes it down). */
  hunger: number;
  /** His age through life (0 a newborn pup – 1 old): `dogStage` names it, `dogGrowth` sizes him. */
  age: number;
  /** A young pup's hunger for milk (0 – 1). */
  thirst: number;
  /** How much he wants a drink of water (0 – 1). */
  parched: number;
  /** When he last yawned (clock): settling down to lie, and waking. */
  yawnAt: number;
  /** His temper, and whom he has bitten this step (the game's to answer: a cry, a hurt). */
  temper: DogTemper;
  bites: string[];
  /** A hen he caught this step (the game's to settle: struggled free and hurt, or killed). */
  caught: string[];
  /** When he last met each other dog (clock): a greeting is not every minute. */
  met: Record<string, number>;
  /** When he last went after each person passing (clock): once a passage. */
  pursued: Record<string, number>;
  /** A house dog (his owner's, his bed by the house) or a stray (nobody's: every person a stranger, he sleeps in the
   * day wherever there is shade and roams at night). */
  owned: boolean;
  /** How long he has been at a runner's heels (s). */
  heelTime: number;
  /** Hurt (struck by a vehicle): he limps on three legs, slower, until `hurtUntil` (clock). */
  hurt: boolean;
  hurtUntil: number;
  /** How far he trusts each person he has met (0 – 1); his owner he trusts wholly. */
  trust: Record<string, number>;
  /** The side he is going round something on, and how long he has been held up getting where he is going (s). */
  avoid: number;
  stuck: number;
  seed: number;
}

export const DOG = {
  /** Walking, trotting and galloping (m/s at size 1); a gait's top speed before the next. */
  speed: { walk: 1.1, trot: 2.6, gallop: 7, sniff: 0.5, stalk: 0.6 },
  /** Cattle and goats: backs off an ox or cow bluffing within `backOff` m; barks at a goat running within `bark` m. */
  beasts: { backOff: 4, bark: 5, barkFor: { min: 2, max: 5 } },
  /** Deep asleep, his owner walking by within `ownerHeard` m lifts an ear; within `ownerWakes` m wakes him. */
  ownerHeard: 8,
  ownerWakes: 2,
  trotFrom: 1.6,
  gallopFrom: 4.2,
  accel: { walk: 2, run: 9 },
  turn: { walk: 4, run: 6 },
  /** The night he sleeps through near his bed (hours), and the midday heat he dozes through. */
  night: { from: 22, to: 5.5 },
  midday: { from: 11.5, to: 15.5 },
  /** Sleepiness builds over this long awake (s) and drains over this long asleep. */
  awake: 1800,
  asleep: 900,
  /** A wander leg: how far (m) and the chance it is a sniffing zigzag. */
  wanderStep: { min: 1.5, max: 6 },
  sniffChance: 0.45,
  /** He notices people moving within this far (m), and sees his owner from this far. */
  notice: 20,
  ownerSight: 14,
  /** Following his owner at this distance (m); greeting, he comes this near. */
  follow: { min: 1.5, max: 3 },
  greetNear: 0.9,
  /** A stranger on his ground: barked at from this near (m), kept at least this far off. */
  barkWithin: 12,
  keepOff: 4,
  /** One bark's length (s), a bout's length (s), the pause between bouts (s). */
  bark: 0.28,
  bout: { min: 2, max: 6 },
  boutGap: { min: 1, max: 3 },
  /** Someone coming at him faster than this (m/s), nearer than `fleeWithin` (m): he flees tail tucked. */
  charge: 2.2,
  fleeWithin: 5,
  /** Hens: noticed within this far (m), stalked to within `pounce`, chased for at most `chaseFor` (s), then left alone
   * for `chaseRest` (s). */
  preySight: 9,
  pounce: 4,
  chaseFor: 5,
  chaseRest: 40,
  /** On a hen's tail: within `grabAt` m (and she on the ground) he snaps at her every `grabEvery` s, catching her
   * `grabChance` of the time; he never runs through her. */
  grabAt: 0.45,
  grabEvery: 0.5,
  grabChance: 0.3,
  /** A circle before lying: this many turns at most, each this long (s). */
  circleTurns: 2,
  circleTime: 1.4,
  /** Half his length (m at size 1): nose and tail must stand on open ground as well as his middle. */
  half: 0.3,
  /** Held up this long (s) getting somewhere, he gives it up. */
  stuckFor: 1.5,
  /**
   * Trust: below `wary` he barks at a person on his ground; from `friend` he greets and follows them as his owner; a
   * bite of food from them adds `perBite`, a second's stroking `perPet`. He smells food from `smell` m away, and a
   * wary dog will not take it while its giver stands within `crowd` m of it. A bite takes `bite` s.
   */
  wary: 0.3,
  friend: 0.6,
  perBite: 0.12,
  perPet: 0.03,
  smell: 12,
  crowd: 2.5,
  bite: 1.2,
  /** Where life's stages begin on his age (0–1): weaned and off on his own at about five months, grown at a year, old
   * at nine. */
  ages: { weaned: 0.1, grown: 0.25, old: 0.85 },
  /**
   * A young pup and his mother (free-ranging mothers keep their litter by them for the first three or four months, and
   * guard them; Pal 2005): he strays no more than `leash` m from her, sleeps against her and runs to her when
   * frightened; she warns off anyone she does not trust who comes within `guard` m of a pup.
   */
  nurse: { leash: 4, guard: 3, thirstFill: 220, suckleFor: 30 },
  /** A pup tires this much faster, an old dog this much; an old dog chases at this share of his keenness. */
  pupTires: 1.7,
  oldTires: 1.5,
  oldChase: 0.3,
  /** A pup plays (zooming about, play-bowing, pouncing) on this share of his waking choices, for this long (s). */
  play: 0.4,
  playFor: { min: 8, max: 20 },
  /**
   * Chasing what goes past: someone running faster than `runner` m/s or riding faster than `rider` m/s, passing within
   * his ground (its range and `chaseBeyond` m more), is chased once a passage (by his temper's chance) for at most
   * `pursueFor` s, barking, snapping at the heels within `heels` m, given up `chaseBeyond` m past his ground.
   */
  runner: 2.2,
  rider: 1.5,
  chaseBeyond: 5,
  pursueFor: 8,
  heels: 1.4,
  /**
   * The ladder of aggression: pressed on his ground or cornered he stops backing off and warns (a stiff stare and a
   * growl); nearer than `lungeAt` m he lunges and snaps; still within `biteAt` m after it, or touched, he bites, then
   * gets away.
   */
  lungeAt: 1.4,
  biteAt: 0.85,
  /** By temper: how far he keeps off a stranger (m), his chance of chasing a passer-by, whether he stands his ground
   * on his own patch, and how near someone must charge before he flees (a share of `fleeWithin`). */
  tempers: {
    timid: { keepOff: 6, chase: 0.1, stand: false, flee: 1.5 },
    steady: { keepOff: 4, chase: 0.5, stand: false, flee: 1 },
    fierce: { keepOff: 2.5, chase: 0.9, stand: true, flee: 0.4 },
  },
  /**
   * Other dogs: one not of his house seen within `dogSight` m; met (walked up to stiff-legged, then nose to nose and
   * nose to tail for `sniff` s) if on his ground; at most once in `meetAgain` s. Then a stand-off if either is fierce:
   * the dog on his own ground sees the other off (chasing him `seeOffBeyond` m past his ground), the other gives way;
   * two easy dogs let each other be, or play (`playMeet` of the time). Housemates play together (`romp` of their
   * waking choices), taking turns chasing.
   */
  dogSight: 12,
  sniff: 3,
  meetAgain: 120,
  seeOffBeyond: 2,
  playMeet: 0.35,
  romp: 0.25,
  /** A stray sleeps these hours (the midday, the small hours), and alone keeps further off people; with packmates he
   * is bolder, chasing more readily (by `packChase`) and standing his ground; at night a stray chases more (by
   * `nightChase`). At a runner's heels for `heelBite` s, a fierce dog or one with his pack bites. */
  strayDay: { from: 10, to: 15.5 },
  strayNight: { from: 2, to: 5 },
  strayWary: 1.3,
  pack: 6,
  packChase: 1.5,
  nightChase: 1.4,
  heelBite: 1.5,
  /** Hungry from full over this long (s). */
  hungerSeconds: 6 * 3600,
  /** Rain heavier than this sends him under cover. */
  shelterAt: 0.4,
  /** An itch: the chance at each stop on a wander, scratched this long (s). */
  itch: 0.04,
  scratch: { min: 2, max: 5 },
  /** Drinking (Unverified): thirsty again over `fill` s (faster by `heat` in the heat), off to the water above `from`,
   * lapping `for` s. */
  drink: { fill: 800, heat: 1.8, from: 0.7, for: { min: 8, max: 18 } },
} as const;

export function newDog(
  id: string,
  seed: number,
  look: DogLook,
  at: DogSpot & { heading?: number },
): Dog {
  const [keen, next] = henRandom(seed ^ 0xd06);
  return {
    id,
    look,
    x: at.x,
    z: at.z,
    heading: at.heading ?? 0,
    speed: 0,
    gait: 'walk',
    activity: 'wander',
    until: 0,
    pose: 'stand',
    poseStart: 0,
    poseUntil: 0,
    turns: 0,
    side: 1,
    mood: { tail: 0.5, wag: 0, ears: 0.5, pant: 0, yawn: 0 },
    yawnAt: -Infinity,
    tired: 0.2,
    heat: 0,
    wet: 0,
    // Most village dogs chase hens; some hardly bother.
    prey: 0.45 + keen * 0.55,
    chased: -Infinity,
    calls: [],
    avoid: 0,
    stuck: 0,
    hunger: 0.5,
    age: 0.5,
    temper: keen < 0.15 ? 'timid' : keen > 0.85 ? 'fierce' : 'steady',
    bites: [],
    caught: [],
    pursued: {},
    owned: true,
    heelTime: 0,
    hurt: false,
    thirst: 0.3,
    parched: 0.3,
    hurtUntil: 0,
    met: {},
    trust: {},
    seed: next,
  };
}

function roll(dog: Dog): number {
  const [value, next] = henRandom(dog.seed);
  dog.seed = next;
  return value;
}

const between = (dog: Dog, range: { min: number; max: number }) =>
  range.min + roll(dog) * (range.max - range.min);

/** His stage of life: a puppy, grown, old. */
export type DogStage = 'puppy' | 'grown' | 'old';
export const dogStage = (age: number): DogStage =>
  age < DOG.ages.grown ? 'puppy' : age < DOG.ages.old ? 'grown' : 'old';

/** His size as a share of grown at `age`: a pup a third, growing to full by a year. */
export function dogGrowth(age: number): number {
  return age < DOG.ages.grown ? 0.35 + (age / DOG.ages.grown) * 0.65 : 1;
}

/** His speeds go with the square root of his size as he is now; old he is slower. */
const pace = (dog: Dog, speed: number) =>
  speed *
  (dog.hurt ? 0.55 : 1) *
  Math.sqrt(dog.look.size * dogGrowth(dog.age)) *
  (dogStage(dog.age) === 'old' ? 0.7 : 1);

/** How far he trusts someone: his owner wholly, anyone else as far as they have earned. */
export const trustOf = (dog: Dog, p: { id: string; known: boolean }) =>
  p.known && dog.owned ? 1 : (dog.trust[p.id] ?? 0);

function trusts(dog: Dog, id: string, by: number) {
  dog.trust[id] = Math.min(1, (dog.trust[id] ?? 0) + by);
}

/** How keen he is on hens now: an old dog hardly bothers. */
const keen = (dog: Dog) =>
  dog.prey * (dogStage(dog.age) === 'old' ? DOG.oldChase : 1);

/** A young pup's mother, if she is about: he keeps by her until he is weaned. */
const motherOf = (dog: Dog, world: DogWorld) =>
  dog.age < DOG.ages.weaned
    ? world.dogs?.find((o) => o.kin === 'mother')
    : undefined;

/** Whether someone is near one of her pups (to a mother). */
const nearPup = (dog: Dog, world: DogWorld, p: { x: number; z: number }) =>
  dog.age >= DOG.ages.grown &&
  (world.dogs ?? []).some(
    (o) =>
      o.kin === 'pup' && Math.hypot(o.x - p.x, o.z - p.z) < DOG.nurse.guard,
  );

/** Which way another dog faces, if known. */
const mumHeading = (world: DogWorld, id: string) =>
  (world.dogs ?? []).find((o) => o.id === id)?.heading;

/** Somewhere at his mother's side. */
const byMother = (dog: Dog, world: DogWorld, mother: DogOther) =>
  openNear(
    world,
    {
      x: mother.x + (roll(dog) - 0.5) * 1.6,
      z: mother.z + (roll(dog) - 0.5) * 1.6,
    },
    dog,
  );

function hungry(dog: Dog, seconds: number) {
  dog.hunger = Math.min(1, dog.hunger + seconds / DOG.hungerSeconds);
}

/** The nearest food he can smell. */
function foodNear(dog: Dog, world: DogWorld): DogFood | undefined {
  let best: DogFood | undefined;
  let far: number = DOG.smell;
  for (const food of world.food) {
    const d = Math.hypot(food.x - dog.x, food.z - dog.z);
    if (food.bites > 0 && d < far) {
      far = d;
      best = food;
    }
  }
  return best;
}

function setPose(dog: Dog, pose: DogPose, clock: number, seconds: number) {
  dog.pose = pose;
  dog.poseStart = clock;
  dog.poseUntil = clock + seconds;
}

function begin(
  dog: Dog,
  activity: DogActivity,
  clock: number,
  seconds: number,
) {
  dog.stuck = 0;
  dog.activity = activity;
  dog.until = clock + seconds;
  dog.target = undefined;
  dog.with = undefined;
  // Something new: it no longer looks at what it was looking at (the new thing sets its own).
  dog.lookAt = undefined;
  setPose(dog, 'stand', clock, 0);
}

const asleepHour = (hour: number) =>
  hour >= DOG.night.from || hour < DOG.night.to;
/** When he sleeps: a house dog through the night by his bed; a stray through the midday and the small hours before
 * dawn, and up and about the evening and night. */
const sleepsNow = (dog: Dog, hour: number) =>
  dog.owned
    ? asleepHour(hour)
    : (hour >= DOG.strayDay.from && hour < DOG.strayDay.to) ||
      (hour >= DOG.strayNight.from && hour < DOG.strayNight.to);
const hotHour = (hour: number) =>
  hour >= DOG.midday.from && hour < DOG.midday.to;

/** Somewhere he may stand near `want`, or the nearest open spot toward it. */
function openNear(world: DogWorld, want: DogSpot, from: DogSpot): DogSpot {
  if (world.open(want.x, want.z)) return want;
  const dx = want.x - from.x;
  const dz = want.z - from.z;
  const far = Math.hypot(dx, dz);
  const base = Math.atan2(dz, dx);
  for (const turn of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4])
    for (const reach of [far, far * 0.6, far * 0.3]) {
      const x = from.x + Math.cos(base + turn) * reach;
      const z = from.z + Math.sin(base + turn) * reach;
      if (world.open(x, z)) return { x, z };
    }
  return { x: from.x, z: from.z };
}

function nearestOf(spots: readonly DogSpot[], from: DogSpot) {
  let best: DogSpot | undefined;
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

/** Lie down there: walk to it, turn round once or twice, then down; sleep later curls him up. */
function settle(
  dog: Dog,
  activity: 'rest' | 'sleep' | 'shelter',
  spot: DogSpot,
  world: DogWorld,
  seconds: number,
) {
  begin(dog, activity, world.clock, seconds);
  const a = roll(dog) * Math.PI * 2;
  const r = roll(dog) * 0.8;
  dog.target = openNear(
    world,
    { x: spot.x + Math.cos(a) * r, z: spot.z + Math.sin(a) * r },
    dog,
  );
  dog.turns = 1 + Math.floor(roll(dog) * DOG.circleTurns);
  dog.side = roll(dog) < 0.5 ? 1 : -1;
}

/** The next thing to do, when the last is over. */
function choose(dog: Dog, world: DogWorld) {
  const { clock, hour } = world;
  if (world.rain > DOG.shelterAt) {
    const cover = nearestOf(world.cover, dog);
    if (cover) {
      settle(dog, 'shelter', cover, world, 60);
      return;
    }
  }
  // A young pup: to the breast when hungry; lies down against his mother when she lies down.
  const mother = motherOf(dog, world);
  if (mother && dog.thirst > 0.6) {
    begin(dog, 'suckle', clock, DOG.nurse.suckleFor + 30);
    dog.with = mother.id;
    return;
  }
  if (
    mother &&
    (mother.activity === 'sleep' || mother.activity === 'rest') &&
    roll(dog) < 0.7
  ) {
    settle(dog, mother.activity, mother, world, 60 + roll(dog) * 240);
    return;
  }
  // Thirsty: to the water bowl.
  const water = nearestOf(world.water ?? [], dog);
  if (water && dog.parched > DOG.drink.from && !sleepsNow(dog, hour)) {
    begin(dog, 'drink', clock, between(dog, DOG.drink.for) + 30);
    dog.target = openNear(world, water, dog);
    dog.lookAt = { x: water.x, z: water.z };
    return;
  }
  if (sleepsNow(dog, hour) || dog.tired > 0.85) {
    settle(
      dog,
      'sleep',
      mother ?? world.bed,
      world,
      sleepsNow(dog, hour) ? 1800 : 300 + roll(dog) * 600,
    );
    return;
  }
  if ((hotHour(hour) && roll(dog) < 0.75) || dog.tired > 0.6) {
    const shade = nearestOf(world.shade, dog) ?? world.bed;
    settle(dog, 'rest', shade, world, 120 + roll(dog) * 480);
    return;
  }
  if (dogStage(dog.age) === 'puppy' && roll(dog) < DOG.play) {
    begin(dog, 'play', clock, between(dog, DOG.playFor));
    return;
  }
  begin(dog, 'wander', clock, 20 + roll(dog) * 60);
}

/** A wander leg: somewhere on his ground, nosing about on a scent half the time. */
function nextWander(dog: Dog, world: DogWorld): DogSpot {
  const mother = motherOf(dog, world);
  if (
    mother &&
    Math.hypot(mother.x - dog.x, mother.z - dog.z) > DOG.nurse.leash * 0.6
  )
    return byMother(dog, world, mother);
  const fromHome = Math.hypot(dog.x - world.home.x, dog.z - world.home.z);
  let angle = dog.heading + (roll(dog) - 0.5) * 2.2;
  if (fromHome > world.range * 0.8)
    angle =
      Math.atan2(-(world.home.z - dog.z), world.home.x - dog.x) +
      (roll(dog) - 0.5);
  const step = between(dog, DOG.wanderStep);
  return openNear(
    world,
    { x: dog.x + Math.cos(angle) * step, z: dog.z - Math.sin(angle) * step },
    dog,
  );
}

/** Turn toward `target` and speed up toward `want`; true on arrival. */
function moveTo(
  dog: Dog,
  world: DogWorld,
  want: number,
  seconds: number,
  near = 0.15,
  /** Slow to arrive (false: running something down, which keeps moving). */
  brake = true,
  /** Off the straight line by this much (rad): a scent's zigzag. */
  veer = 0,
): boolean {
  const target = dog.target;
  if (!target) return true;
  const dx = target.x - dog.x;
  const dz = target.z - dog.z;
  const far = Math.hypot(dx, dz);
  const running = want > DOG.trotFrom;
  if (far < near) {
    dog.target = undefined;
    dog.stuck = 0;
    return true;
  }
  // The way round whatever is between: looking further ahead the faster he goes, his whole length clear.
  const half = DOG.half * dog.look.size;
  const look = Math.min(far, Math.max(0.8, dog.speed * 0.6));
  const way = steerHeading(
    dog,
    world.open,
    dog.x,
    dog.z,
    Math.atan2(-dz, dx) + veer,
    half,
    look,
  );
  if (way === undefined) {
    // Shut in on every side: he stops and gives up on it.
    dog.target = undefined;
    dog.speed = 0;
    return true;
  }
  let turn = way - dog.heading;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const most = (running ? DOG.turn.run : DOG.turn.walk) * seconds;
  const headingBefore = dog.heading;
  dog.heading += Math.max(-most, Math.min(most, turn));
  const facing = Math.max(0.15, Math.cos(turn));
  const goal = brake
    ? Math.min(want * facing, Math.sqrt(2 * DOG.accel.walk * far))
    : want * facing;
  const accel = (running ? DOG.accel.run : DOG.accel.walk) * seconds;
  dog.speed += Math.max(-accel * 2, Math.min(accel, goal - dog.speed));
  const x = dog.x + Math.cos(dog.heading) * dog.speed * seconds;
  const z = dog.z - Math.sin(dog.heading) * dog.speed * seconds;
  const fits = (px: number, pz: number) =>
    clearAt(world.open, px, pz, dog.heading, half);
  const before = { x: dog.x, z: dog.z };
  // Already overlapping something (set down too near it): any step to open ground gets him out.
  const trapped = !clearAt(world.open, dog.x, dog.z, headingBefore, half);
  if (trapped && world.open(x, z)) {
    dog.x = x;
    dog.z = z;
  } else if (fits(x, z)) {
    dog.x = x;
    dog.z = z;
  } else if (fits(x, dog.z)) dog.x = x;
  else if (fits(dog.x, z)) dog.z = z;
  else dog.speed *= 0.3;
  // Never turned so his nose or tail is over an edge.
  if (!trapped && !fits(dog.x, dog.z)) {
    // Nose up against it: he swings round on his hind legs, his middle moving with the turn, if that clears.
    const tailX = dog.x - Math.cos(headingBefore) * half;
    const tailZ = dog.z + Math.sin(headingBefore) * half;
    const px = tailX + Math.cos(dog.heading) * half;
    const pz = tailZ - Math.sin(dog.heading) * half;
    if (fits(px, pz)) {
      dog.x = px;
      dog.z = pz;
    } else {
      // Or a step back first, to make room to turn.
      dog.heading = headingBefore;
      const bx = dog.x - Math.cos(headingBefore) * 0.6 * seconds;
      const bz = dog.z + Math.sin(headingBefore) * 0.6 * seconds;
      if (fits(bx, bz)) {
        dog.x = bx;
        dog.z = bz;
      }
      dog.speed = 0;
    }
  }
  // Held up: going nowhere though he wants to.
  const moved = Math.hypot(dog.x - before.x, dog.z - before.z);
  dog.stuck =
    moved < want * seconds * 0.15
      ? dog.stuck + seconds
      : Math.max(0, dog.stuck - seconds);
  return false;
}

function slow(dog: Dog, seconds: number) {
  dog.speed = Math.max(0, dog.speed - DOG.accel.run * seconds);
}

/** His gait for his speed (the client steps his legs by it). */
function gaitOf(dog: Dog): DogGait {
  const s = dog.speed / Math.sqrt(dog.look.size);
  return s >= DOG.gallopFrom ? 'gallop' : s >= DOG.trotFrom ? 'trot' : 'walk';
}

/** Step the dog `seconds` on, changed in place. */
export function stepDog(dog: Dog, world: DogWorld, seconds: number): void {
  const { clock, hour } = world;
  dog.calls.length = 0;
  dog.bites.length = 0;
  dog.caught.length = 0;
  if (dog.hurt && clock > dog.hurtUntil) dog.hurt = false;
  const T = DOG.tempers[dog.temper];
  // His pack about him: housemates (a stray's packmates) within a few metres make him bolder.
  const pack = (world.dogs ?? []).filter(
    (o) => o.housemate && Math.hypot(o.x - dog.x, o.z - dog.z) < DOG.pack,
  ).length;
  if (dog.age < DOG.ages.weaned)
    dog.thirst = Math.min(1, dog.thirst + seconds / DOG.nurse.thirstFill);
  // A mother: down on her side to nurse a pup come to suckle.
  if (
    dog.age >= DOG.ages.grown &&
    dog.activity !== 'nurse' &&
    dog.activity !== 'flee' &&
    dog.activity !== 'warn' &&
    (world.dogs ?? []).some((o) => o.kin === 'pup' && o.activity === 'suckle')
  ) {
    begin(dog, 'nurse', clock, 90 + roll(dog) * 60);
  }
  const night = hour >= 19 || hour < 6;
  const keepOff = T.keepOff * (!dog.owned && pack === 0 ? DOG.strayWary : 1);
  const bold = T.stand || pack > 0;
  const sleeping =
    dog.activity === 'sleep' ||
    (dog.activity === 'rest' && dog.pose === 'curl');
  dog.tired = Math.max(
    0,
    Math.min(
      1,
      dog.tired +
        (sleeping
          ? -seconds / DOG.asleep
          : (seconds / DOG.awake) *
            (dogStage(dog.age) === 'puppy'
              ? DOG.pupTires
              : dogStage(dog.age) === 'old'
                ? DOG.oldTires
                : 1)),
    ),
  );
  const effort =
    dog.gait === 'gallop' && dog.speed > 1
      ? 1
      : dog.gait === 'trot' && dog.speed > 1
        ? 0.35
        : 0;
  const sun = hotHour(hour) && world.rain < 0.1 ? 0.25 : 0;
  dog.heat = Math.max(
    0,
    Math.min(1, dog.heat + (effort * 0.2 - 0.04 + sun * 0.05) * seconds),
  );
  if (world.rain > 0.1 && dog.activity !== 'shelter')
    dog.wet = Math.min(1, dog.wet + world.rain * 0.1 * seconds);

  // Who is about: his owner, a stranger, someone running at him; hens near.
  let owner: DogPerson | undefined;
  let stranger: { p: DogPerson; distance: number; closing: number } | undefined;
  for (const p of world.people) {
    const dx = dog.x - p.x;
    const dz = dog.z - p.z;
    const distance = Math.hypot(dx, dz);
    const closing = distance > 1e-6 ? (p.vx * dx + p.vz * dz) / distance : 0;
    // His owner, or anyone he has come to trust as much, he greets and follows; anyone he does not trust he watches
    // and barks at; those in between he lets be (but still runs from if they come at him).
    const trust = trustOf(dog, p);
    if (trust >= DOG.friend) {
      if (distance < DOG.ownerSight) owner = p;
    } else if (
      distance < DOG.notice &&
      (!stranger || distance < stranger.distance)
    )
      stranger = { p, distance, closing };
  }
  hungry(dog, seconds);
  if (dogStage(dog.age) !== 'puppy' || dog.age > 0.08)
    dog.parched = Math.min(
      1,
      dog.parched +
        (seconds / DOG.drink.fill) *
          (hotHour(world.hour) || dog.heat > 0.3 ? DOG.drink.heat : 1),
    );
  const deep = dog.activity === 'sleep' && dog.pose === 'curl';
  // Asleep he hears only what comes near; a moving stranger wakes him further off.
  const hears = (d: number, moving: boolean) =>
    deep ? d < (moving ? 10 : 4) : true;

  // Someone running at him: he flees, tail tucked, yelping if they are on him.
  if (
    stranger &&
    stranger.closing > DOG.charge &&
    stranger.distance < DOG.fleeWithin * T.flee &&
    dog.activity !== 'flee' &&
    dog.activity !== 'pursue'
  ) {
    begin(dog, 'flee', clock, 6);
    dog.with = stranger.p.id;
    const away =
      Math.atan2(dog.z - stranger.p.z, dog.x - stranger.p.x) +
      (roll(dog) - 0.5) * 0.8;
    // A young pup runs to his mother.
    const mother = motherOf(dog, world);
    dog.target = mother
      ? byMother(dog, world, mother)
      : openNear(
          world,
          { x: dog.x + Math.cos(away) * 10, z: dog.z + Math.sin(away) * 10 },
          dog,
        );
    if (stranger.distance < 2) dog.calls.push('yelp');
  }

  // Another dog: a housemate to play with now and then; one from another house on his ground, met and settled.
  const free =
    dog.activity === 'wander' ||
    dog.activity === 'watch' ||
    dog.activity === 'scratch' ||
    dog.activity === 'wake' ||
    (dog.activity === 'rest' && dog.pose !== 'curl');
  // A young pup left behind hurries after his mother.
  const mother = motherOf(dog, world);
  if (
    mother &&
    (free || dog.activity === 'play' || dog.activity === 'romp') &&
    Math.hypot(mother.x - dog.x, mother.z - dog.z) > DOG.nurse.leash
  ) {
    if (dog.activity !== 'wander') begin(dog, 'wander', clock, 20);
    dog.target = byMother(dog, world, mother);
    setPose(dog, 'move', clock, 0);
  }
  for (const o of world.dogs ?? []) {
    const far = Math.hypot(o.x - dog.x, o.z - dog.z);
    // Answering: a dog seeing him off makes him give way; a play-bow at him, he plays.
    if (
      o.with === dog.id &&
      o.activity === 'see-off' &&
      dog.activity !== 'give-way'
    ) {
      begin(dog, 'give-way', clock, 10);
      dog.with = o.id;
      break;
    }
    if (o.with === dog.id && o.activity === 'romp' && free) {
      begin(dog, 'romp', clock, 10 + roll(dog) * 10);
      dog.with = o.id;
      // Answering, he is the one chased first.
      dog.poseStart = clock - 3;
      break;
    }
    if (!free || far > DOG.dogSight) continue;
    if (o.housemate) {
      if (
        dog.activity === 'wander' &&
        roll(dog) <
          seconds * DOG.romp * (dogStage(dog.age) === 'puppy' ? 1 : 0.2) &&
        far < 6 &&
        // Not one asleep or nursing.
        o.activity !== 'sleep' &&
        o.activity !== 'rest' &&
        o.activity !== 'nurse'
      ) {
        begin(dog, 'romp', clock, 10 + roll(dog) * 10);
        dog.with = o.id;
        break;
      }
      continue;
    }
    const onMine =
      Math.hypot(o.x - world.home.x, o.z - world.home.z) < world.range;
    if (onMine && clock - (dog.met[o.id] ?? -Infinity) > DOG.meetAgain) {
      dog.met[o.id] = clock;
      begin(dog, 'meet', clock, 15);
      dog.with = o.id;
      break;
    }
    // Off his ground: a few barks across the boundary.
    if (!onMine && far < 8 && dog.activity !== 'watch') {
      begin(dog, 'watch', clock, 2);
      dog.lookAt = { x: o.x, z: o.z };
      if (roll(dog) < 0.6) dog.calls.push('bark');
    }
  }

  // Someone running or riding past his ground: once a passage, by his temper, he goes after them.
  const chasing =
    dog.activity === 'pursue' ||
    dog.activity === 'flee' ||
    dog.activity === 'eat' ||
    dog.activity === 'petted' ||
    dog.activity === 'warn' ||
    deep;
  if (!chasing)
    for (const p of world.people) {
      const speed = Math.hypot(p.vx, p.vz);
      const fast = p.riding ? speed > DOG.rider : speed > DOG.runner;
      if (!fast || trustOf(dog, p) >= DOG.friend) continue;
      const fromHome = Math.hypot(p.x - world.home.x, p.z - world.home.z);
      const near = Math.hypot(p.x - dog.x, p.z - dog.z);
      if (
        fromHome > world.range + DOG.chaseBeyond * 0.5 ||
        near > DOG.notice * 0.75
      )
        continue;
      if (clock - (dog.pursued[p.id] ?? -Infinity) < 30) continue;
      dog.pursued[p.id] = clock;
      const chance = Math.min(
        0.95,
        T.chase *
          (pack > 0 ? DOG.packChase : 1) *
          (!dog.owned && night ? DOG.nightChase : 1),
      );
      if (roll(dog) < chance) {
        begin(dog, 'pursue', clock, DOG.pursueFor);
        dog.with = p.id;
        dog.calls.push('bark');
      }
      break;
    }

  const stranged =
    stranger &&
    trustOf(dog, stranger.p) < DOG.wary &&
    hears(stranger.distance, Math.hypot(stranger.p.vx, stranger.p.vz) > 0.2) &&
    (Math.hypot(stranger.p.x - world.home.x, stranger.p.z - world.home.z) <
      world.range + DOG.barkWithin * 0.5 ||
      nearPup(dog, world, stranger.p));
  const calm =
    dog.activity !== 'flee' &&
    dog.activity !== 'bark' &&
    dog.activity !== 'retreat' &&
    dog.activity !== 'chase' &&
    dog.activity !== 'eat' &&
    dog.activity !== 'petted' &&
    dog.activity !== 'pursue' &&
    dog.activity !== 'warn' &&
    dog.activity !== 'meet' &&
    dog.activity !== 'see-off' &&
    dog.activity !== 'give-way';
  if (stranged && stranger && calm && dog.activity !== 'watch') {
    // Up, stiff, ears forward, watching.
    begin(dog, 'watch', clock, 1 + roll(dog) * 1.5);
    dog.with = stranger.p.id;
    dog.lookAt = { x: stranger.p.x, z: stranger.p.z };
  }
  // Deep asleep, his owner going by only lifts an ear and gets a thump of the tail; come right up to him and he
  // wakes, stretching first.
  const ownerNear = owner
    ? Math.hypot(owner.x - dog.x, owner.z - dog.z)
    : Infinity;
  if (deep && owner && ownerNear < DOG.ownerWakes) {
    begin(dog, 'wake', clock, 3);
    setPose(dog, 'stretch', clock, 1.6);
    dog.lookAt = { x: owner.x, z: owner.z };
  }
  const heardOwner = deep && owner !== undefined && ownerNear < DOG.ownerHeard;
  if (
    owner &&
    !deep &&
    dog.activity !== 'wake' &&
    calm &&
    dog.activity !== 'greet' &&
    dog.activity !== 'follow' &&
    !stranged &&
    // Greeted once, he is greeted again only when he sets off somewhere, or after a while.
    (Math.hypot(owner.vx, owner.vz) > 0.3 ||
      clock - (dog.met[owner.id] ?? -Infinity) > 120)
  ) {
    dog.met[owner.id] = clock;
    begin(dog, 'greet', clock, 6);
    dog.with = owner.id;
  }

  // Cattle and goats: an ox or cow pawing at him he backs off from, quick, tail low; a goat running near he barks
  // at (village dogs rarely do more).
  if (
    calm &&
    !deep &&
    dog.activity !== 'livestock' &&
    dog.activity !== 'greet' &&
    dog.activity !== 'follow'
  ) {
    for (const b of world.livestock ?? []) {
      const d = Math.hypot(b.x - dog.x, b.z - dog.z);
      const running = Math.hypot(b.vx, b.vz) > 1;
      if (
        (b.bluffing && d < DOG.beasts.backOff) ||
        (b.kind === 'goat' &&
          running &&
          d < DOG.beasts.bark &&
          roll(dog) < seconds * 0.5)
      ) {
        begin(
          dog,
          'livestock',
          clock,
          b.bluffing ? 4 : between(dog, DOG.beasts.barkFor),
        );
        dog.with = b.id;
        break;
      }
    }
  }

  // Hens near and keen: he stalks them.
  // A hen running near him sets him off at once (wandering, resting awake or watching); otherwise, keen, he picks one.
  const dash = world.prey.find(
    (p) =>
      p.running &&
      !p.safe &&
      Math.hypot(p.x - dog.x, p.z - dog.z) < DOG.preySight * 0.8,
  );
  const idle =
    dog.activity === 'wander' ||
    dog.activity === 'scratch' ||
    dog.activity === 'wake' ||
    (dog.activity === 'rest' && dog.pose !== 'curl');
  if (
    dash &&
    idle &&
    clock - dog.chased > DOG.chaseRest &&
    roll(dog) < keen(dog) * seconds * 4
  ) {
    begin(dog, 'chase', clock, DOG.chaseFor);
    dog.with = dash.id;
  } else if (
    dog.activity === 'wander' &&
    clock - dog.chased > DOG.chaseRest &&
    roll(dog) < keen(dog) * seconds * 0.5
  ) {
    let hen: DogPrey | undefined;
    let far: number = DOG.preySight;
    for (const p of world.prey) {
      const d = Math.hypot(p.x - dog.x, p.z - dog.z);
      if (!p.safe && d < far) {
        far = d;
        hen = p;
      }
    }
    if (hen) {
      // Further off he creeps up first; near, he goes for her at once.
      const creep = far > DOG.pounce + 1;
      begin(dog, creep ? 'stalk' : 'chase', clock, creep ? 8 : DOG.chaseFor);
      dog.with = hen.id;
    }
  }

  // Food thrown down: smelt from a way off, he comes for it if he is hungry at all and not running something down.
  const busy =
    dog.activity === 'eat' ||
    dog.activity === 'flee' ||
    dog.activity === 'chase' ||
    dog.activity === 'petted' ||
    deep;
  if (!busy && dog.hunger > 0.1 && foodNear(dog, world))
    begin(dog, 'eat', clock, 60);

  // A hand reaching out to stroke him.
  const petter = world.pet
    ? world.people.find((p) => p.id === world.pet?.by)
    : undefined;
  if (
    petter &&
    Math.hypot(petter.x - dog.x, petter.z - dog.z) < 1.4 &&
    dog.activity !== 'flee' &&
    dog.activity !== 'petted' &&
    dog.activity !== 'warn' &&
    dog.activity !== 'retreat' &&
    !deep
  ) {
    begin(dog, 'petted', clock, 600);
    dog.with = petter.id;
  }

  const ownEnd =
    dog.activity === 'nurse' ||
    dog.activity === 'suckle' ||
    dog.activity === 'flee' ||
    dog.activity === 'stalk' ||
    dog.activity === 'chase' ||
    dog.activity === 'petted' ||
    dog.activity === 'pursue' ||
    dog.activity === 'meet' ||
    dog.activity === 'see-off' ||
    dog.activity === 'give-way' ||
    dog.activity === 'romp';
  if (clock >= dog.until && !ownEnd) {
    const lying =
      (dog.activity === 'rest' || dog.activity === 'sleep') &&
      (dog.pose === 'lie' || dog.pose === 'curl' || dog.pose === 'side');
    if (lying && dog.activity === 'sleep' && sleepsNow(dog, hour)) {
      // Through the night he sleeps on.
      dog.until = clock + 600;
    } else if (lying) {
      // Up with a stretch and a yawn, and often a shake.
      begin(dog, 'wake', clock, 3);
      setPose(dog, 'stretch', clock, 1.6);
      dog.yawnAt = clock;
    } else choose(dog, world);
  }
  const rained = dog.activity === 'shelter' && world.rain < 0.15;
  if (rained) {
    // Out from cover, and a good shake.
    begin(dog, 'wake', clock, 2);
    setPose(dog, 'shake', clock, 1.2);
    dog.wet = 0;
  }
  if (
    dog.activity !== 'shelter' &&
    dog.activity !== 'sleep' &&
    dog.activity !== 'rest' &&
    world.rain > DOG.shelterAt &&
    calm
  )
    choose(dog, world);

  // His face and tail, from what he is doing (eased by the client).
  const mood = dog.mood;
  mood.pant = Math.max(dog.heat > 0.3 ? (dog.heat - 0.3) / 0.7 : 0, 0);
  mood.ears = 0.5;
  mood.tail = 0.5;
  mood.wag = 0;

  switch (dog.activity) {
    case 'wander': {
      if (dog.target) {
        const sniffing = dog.pose === 'sniff';
        const want = sniffing
          ? DOG.speed.sniff
          : DOG.speed.walk * (0.8 + 0.2 * Math.sin(clock * 0.3));
        // On a scent: the line wanders side to side.
        const veer = sniffing ? Math.sin(clock * 2.2) * 0.6 : 0;
        if (
          moveTo(dog, world, pace(dog, want), seconds, 0.15, true, veer) ||
          dog.stuck > DOG.stuckFor
        ) {
          dog.target = undefined;
          setPose(dog, 'stand', clock, 0.5 + roll(dog) * 2);
        }
        mood.wag = 0.1;
      } else {
        slow(dog, seconds);
        if (clock >= dog.poseUntil) {
          if (roll(dog) < DOG.itch) {
            begin(dog, 'scratch', clock, between(dog, DOG.scratch));
            setPose(dog, 'scratch', clock, dog.until - clock);
            dog.side = roll(dog) < 0.5 ? 1 : -1;
            break;
          }
          dog.target = nextWander(dog, world);
          setPose(
            dog,
            roll(dog) < DOG.sniffChance ? 'sniff' : 'move',
            clock,
            0,
          );
        }
      }
      break;
    }
    case 'scratch':
      slow(dog, seconds);
      if (clock >= dog.until) begin(dog, 'wander', clock, 20);
      break;
    case 'rest':
    case 'sleep':
    case 'shelter': {
      if (dog.target) {
        moveTo(dog, world, pace(dog, DOG.speed.walk), seconds, 0.2);
        setPose(dog, 'move', clock, 0);
        if (!dog.target)
          setPose(dog, 'circle', clock, DOG.circleTime * dog.turns);
        break;
      }
      slow(dog, seconds);
      if (dog.pose === 'circle') {
        // Turning round on the spot before lying down.
        dog.heading += (dog.side * Math.PI * 2 * seconds) / DOG.circleTime;
        if (clock >= dog.poseUntil) {
          setPose(dog, 'lie', clock, 20 + roll(dog) * 40);
          // Down, and a big yawn.
          dog.yawnAt = clock;
        }
        break;
      }
      if (dog.pose === 'lie' && clock >= dog.poseUntil)
        setPose(
          dog,
          // In the midday heat he stretches out flat on his side in the shade; otherwise curls up or lies.
          dog.activity === 'rest' && hotHour(world.hour) && roll(dog) < 0.6
            ? 'side'
            : dog.activity === 'rest' && roll(dog) < 0.4
              ? 'lie'
              : 'curl',
          clock,
          60 + roll(dog) * 120,
        );
      if (dog.pose === 'side' && clock >= dog.poseUntil)
        setPose(dog, 'lie', clock, 20 + roll(dog) * 40);
      if (dog.pose === 'curl' && clock >= dog.poseUntil)
        setPose(
          dog,
          roll(dog) < 0.3 ? 'lie' : 'curl',
          clock,
          30 + roll(dog) * 90,
        );
      mood.ears = dog.pose === 'curl' ? 0.3 : 0.45;
      mood.tail = 0.4;
      if (dog.activity === 'shelter')
        dog.until = Math.max(dog.until, clock + 5);
      break;
    }
    case 'livestock': {
      const b = world.livestock?.find((each) => each.id === dog.with);
      if (!b) {
        begin(dog, 'wander', clock, 20);
        break;
      }
      dog.lookAt = { x: b.x, z: b.z };
      if (b.bluffing) {
        // Off out of its way, tail low, ears back, looking back at it.
        const away = Math.atan2(dog.z - b.z, dog.x - b.x);
        dog.target = openNear(
          world,
          {
            x: b.x + Math.cos(away) * DOG.beasts.backOff * 1.6,
            z: b.z + Math.sin(away) * DOG.beasts.backOff * 1.6,
          },
          dog,
        );
        moveTo(dog, world, pace(dog, DOG.speed.trot), seconds, 0.3);
        setPose(dog, 'move', dog.pose === 'move' ? dog.poseStart : clock, 0);
        mood.ears = 0.2;
        mood.tail = 0.25;
        break;
      }
      // Barking at the goat, standing his ground.
      slow(dog, seconds);
      if (dog.pose !== 'bark' || clock >= dog.poseUntil) {
        setPose(dog, 'bark', clock, 0.6);
        dog.calls.push('bark');
      }
      mood.ears = 1;
      mood.tail = 0.9;
      break;
    }
    case 'drink': {
      // At the bowl: head down, lapping with the tongue curled back, a pause now and then to look up.
      const bowl = dog.lookAt;
      if (!bowl) {
        begin(dog, 'wander', clock, 20);
        break;
      }
      const far = Math.hypot(bowl.x - dog.x, bowl.z - dog.z);
      if (far > DOG.half * dog.look.size + 0.15 && dog.pose !== 'lap') {
        dog.target = { x: bowl.x, z: bowl.z };
        moveTo(
          dog,
          world,
          pace(dog, DOG.speed.walk),
          seconds,
          DOG.half * dog.look.size + 0.1,
        );
        setPose(dog, 'move', dog.pose === 'move' ? dog.poseStart : clock, 0);
        break;
      }
      dog.target = undefined;
      slow(dog, seconds);
      if (dog.pose !== 'lap') {
        setPose(dog, 'lap', clock, Infinity);
        dog.until = clock + between(dog, DOG.drink.for);
      }
      dog.parched = Math.max(0, dog.parched - seconds / 8);
      mood.tail = 0.5;
      if (dog.parched <= 0.05) dog.until = Math.min(dog.until, clock);
      break;
    }
    case 'wake':
      slow(dog, seconds);
      if (clock >= dog.poseUntil) {
        if (dog.pose === 'stretch' && roll(dog) < 0.6)
          setPose(dog, 'shake', clock, 1.2);
        else begin(dog, 'wander', clock, 20 + roll(dog) * 40);
      }
      break;
    case 'greet':
    case 'follow': {
      const p = world.people.find((each) => each.id === dog.with);
      if (!p) {
        begin(dog, 'wander', clock, 20);
        break;
      }
      const far = Math.hypot(p.x - dog.x, p.z - dog.z);
      const moving = Math.hypot(p.vx, p.vz) > 0.2;
      dog.lookAt = { x: p.x, z: p.z };
      mood.ears = 0.3;
      mood.tail = 0.7;
      mood.wag = dog.activity === 'greet' ? 1 : moving ? 0.4 : 0.5;
      if (dog.activity === 'greet') {
        dog.target = { x: p.x, z: p.z };
        moveTo(
          dog,
          world,
          pace(dog, far > 3 ? DOG.speed.trot : DOG.speed.walk),
          seconds,
          DOG.greetNear,
        );
        setPose(dog, 'move', clock, 0);
        if (far < DOG.greetNear + 0.1) {
          dog.activity = 'follow';
          dog.until = clock + 120;
          if (roll(dog) < 0.5) dog.calls.push('whine');
        }
        break;
      }
      // At heel a few metres off: trotting to catch up, walking alongside, sitting when he stops. Once he has stood a
      // while, the dog goes back to his own business (the stay runs out half a minute after he last moved).
      if (moving) dog.until = clock + 30;
      if (far > DOG.follow.max || (moving && far > DOG.follow.min)) {
        const behind = Math.atan2(dog.z - p.z, dog.x - p.x);
        dog.target = openNear(
          world,
          {
            x: p.x + Math.cos(behind) * DOG.follow.min,
            z: p.z + Math.sin(behind) * DOG.follow.min,
          },
          dog,
        );
        moveTo(
          dog,
          world,
          pace(
            dog,
            far > 5
              ? DOG.speed.trot
              : Math.max(DOG.speed.walk, Math.hypot(p.vx, p.vz) * 1.1),
          ),
          seconds,
          0.3,
        );
        setPose(dog, 'move', clock, 0);
      } else {
        slow(dog, seconds);
        if (dog.pose === 'move' || dog.pose === 'stand')
          setPose(
            dog,
            roll(dog) < 0.6 ? 'sit' : 'stand',
            clock,
            5 + roll(dog) * 10,
          );
        if (dog.pose === 'sit' && clock >= dog.poseUntil && !moving)
          setPose(dog, 'lie', clock, 30);
      }
      if (far > DOG.ownerSight * 1.5) begin(dog, 'wander', clock, 20);
      break;
    }
    case 'watch':
    case 'bark':
    case 'retreat': {
      const s = stranger && dog.with === stranger.p.id ? stranger : undefined;
      if (!s) {
        // Gone: a last look, then back to what he was doing.
        if (clock >= dog.until) begin(dog, 'wander', clock, 20);
        slow(dog, seconds);
        break;
      }
      dog.lookAt = { x: s.p.x, z: s.p.z };
      mood.ears = 1;
      mood.tail = dog.activity === 'retreat' ? 0.3 : 0.95;
      const onGround =
        Math.hypot(s.p.x - world.home.x, s.p.z - world.home.z) <
        world.range + DOG.barkWithin * 0.3;
      // Too near: back off, still barking; pressed on his own patch (a fierce dog) or cornered, he stops backing off
      // and warns instead.
      // A mother stands over her pups, wherever they are: anyone near one is warned off.
      const atPup = nearPup(dog, world, s.p);
      if (
        (s.distance < T.keepOff && ((bold && onGround) || dog.stuck > 0.5)) ||
        (atPup && s.distance < DOG.nurse.guard * 2)
      ) {
        begin(dog, 'warn', clock, 30);
        dog.with = s.p.id;
        setPose(dog, 'growl', clock, 1.2);
        dog.calls.push('growl');
        break;
      }
      if (s.distance < keepOff) {
        dog.activity = 'retreat';
        const away = Math.atan2(dog.z - s.p.z, dog.x - s.p.x);
        dog.target = openNear(
          world,
          {
            x: s.p.x + Math.cos(away) * (keepOff + 2),
            z: s.p.z + Math.sin(away) * (keepOff + 2),
          },
          dog,
        );
        moveTo(dog, world, pace(dog, DOG.speed.trot), seconds, 0.3);
        setPose(dog, 'move', clock, 0);
        dog.until = clock + 2;
        if (roll(dog) < seconds * 1.5) dog.calls.push('bark');
        break;
      }
      // Facing him.
      const toward = Math.atan2(-(s.p.z - dog.z), s.p.x - dog.x);
      const turn = Math.atan2(
        Math.sin(toward - dog.heading),
        Math.cos(toward - dog.heading),
      );
      dog.heading += Math.max(
        -DOG.turn.walk * seconds,
        Math.min(DOG.turn.walk * seconds, turn),
      );
      slow(dog, seconds);
      if (dog.activity === 'retreat') dog.activity = 'bark';
      if (dog.activity === 'watch') {
        if (clock >= dog.until) {
          if (onGround && s.distance < DOG.barkWithin) {
            dog.activity = 'bark';
            dog.until = clock + between(dog, DOG.bout);
          } else dog.until = clock + 1;
        }
        break;
      }
      // Barking in bouts: a bark every half second or so, a pause, another bout while he stays.
      if (clock >= dog.poseUntil) {
        if (clock < dog.until) {
          setPose(dog, 'bark', clock, DOG.bark + roll(dog) * 0.12);
          dog.calls.push(s.distance < keepOff + 1.5 ? 'growl' : 'bark');
        } else {
          setPose(dog, 'stand', clock, between(dog, DOG.boutGap));
          dog.until =
            clock + between(dog, DOG.boutGap) + between(dog, DOG.bout);
          if (!onGround || s.distance > DOG.barkWithin * 1.3) {
            // He has gone off: back to his business, a look over his shoulder.
            begin(dog, 'wander', clock, 20);
          }
        }
      }
      break;
    }
    case 'meet': {
      // Walking up stiff-legged, tail high; nose to nose, then nose to tail; then how it goes.
      const o = (world.dogs ?? []).find((each) => each.id === dog.with);
      if (!o) {
        begin(dog, 'wander', clock, 20);
        break;
      }
      const far = Math.hypot(o.x - dog.x, o.z - dog.z);
      dog.lookAt = { x: o.x, z: o.z };
      mood.ears = 1;
      mood.tail = 0.9;
      if (dog.pose !== 'sniff' && far > 0.7) {
        dog.target = { x: o.x, z: o.z };
        moveTo(dog, world, pace(dog, DOG.speed.walk * 0.7), seconds, 0.6);
        setPose(dog, 'move', clock, 0);
        if (far > DOG.dogSight * 1.5 || dog.stuck > DOG.stuckFor)
          begin(dog, 'wander', clock, 20);
        break;
      }
      slow(dog, seconds);
      if (dog.pose !== 'sniff') {
        setPose(dog, 'sniff', clock, DOG.sniff);
        break;
      }
      // Circling a little to sniff his tail end.
      dog.heading += seconds * 0.6;
      if (clock < dog.poseUntil) break;
      // Settled: a fierce one on his own ground sees the other off; two easy ones let be, or play.
      const fight = dog.temper === 'fierce' || o.temper === 'fierce';
      if (fight) {
        begin(dog, 'see-off', clock, 12);
        dog.with = o.id;
        dog.calls.push('growl');
        dog.calls.push('bark');
      } else if (roll(dog) < DOG.playMeet) {
        begin(dog, 'romp', clock, 10 + roll(dog) * 10);
        dog.with = o.id;
      } else begin(dog, 'wander', clock, 20);
      break;
    }
    case 'see-off': {
      // Chasing him off his ground, barking, hackles up; back once he is over the line.
      const o = (world.dogs ?? []).find((each) => each.id === dog.with);
      const gone =
        !o ||
        Math.hypot(o.x - world.home.x, o.z - world.home.z) >
          world.range + DOG.seeOffBeyond;
      if (gone || clock >= dog.until || dog.stuck > DOG.stuckFor) {
        begin(dog, 'wander', clock, 15);
        dog.target = openNear(world, world.home, dog);
        break;
      }
      mood.ears = 1;
      mood.tail = 0.95;
      dog.lookAt = { x: o.x, z: o.z };
      dog.target = { x: o.x, z: o.z };
      moveTo(
        dog,
        world,
        pace(dog, DOG.speed.gallop * 0.8),
        seconds,
        0.6,
        false,
      );
      setPose(dog, 'move', clock, 0);
      if (roll(dog) < seconds * 2.5)
        dog.calls.push(roll(dog) < 0.3 ? 'growl' : 'bark');
      break;
    }
    case 'give-way': {
      // Off and away from him, tail low, ears back, till he stops.
      const o = (world.dogs ?? []).find((each) => each.id === dog.with);
      if (!o || o.activity !== 'see-off' || clock >= dog.until) {
        begin(dog, 'wander', clock, 15);
        break;
      }
      mood.tail = 0.15;
      mood.ears = 0.1;
      const away = Math.atan2(dog.z - o.z, dog.x - o.x);
      dog.target = openNear(
        world,
        { x: dog.x + Math.cos(away) * 3, z: dog.z + Math.sin(away) * 3 },
        dog,
      );
      moveTo(
        dog,
        world,
        pace(dog, DOG.speed.gallop * 0.75),
        seconds,
        0.3,
        false,
      );
      setPose(dog, 'move', clock, 0);
      break;
    }
    case 'nurse': {
      // Flat on her side, her pups at her belly; she noses at them, sleepy.
      slow(dog, seconds);
      if (dog.pose !== 'side') setPose(dog, 'side', clock, 0);
      mood.tail = 0.4;
      const sucking = (world.dogs ?? []).filter(
        (o) => o.kin === 'pup' && o.activity === 'suckle',
      );
      const p = sucking[Math.floor(clock / 5) % Math.max(1, sucking.length)];
      if (p) dog.lookAt = { x: p.x, z: p.z };
      if (
        (sucking.length === 0 && clock - dog.poseStart > 15) ||
        clock >= dog.until
      )
        begin(dog, 'rest', clock, 60);
      break;
    }
    case 'suckle': {
      // To his mother; at her belly as she lies on her side, pushing in with his front paws.
      const mum = motherOf(dog, world);
      if (!mum || dog.thirst <= 0.03) {
        begin(dog, 'play', clock, 10);
        break;
      }
      const slot = ((dog.seed % 3) - 1) * 0.12;
      const h = Math.atan2(-mum.vz, mum.vx) || 0;
      const facing = mumHeading(world, mum.id) ?? h;
      const spot = {
        x: mum.x + Math.cos(facing) * slot + Math.sin(facing) * 0.25,
        z: mum.z - Math.sin(facing) * slot + Math.cos(facing) * 0.25,
      };
      const far = Math.hypot(spot.x - dog.x, spot.z - dog.z);
      if (far > 0.08 && dog.pose !== 'suckle') {
        dog.target = spot;
        moveTo(dog, world, pace(dog, DOG.speed.walk), seconds, 0.06);
        setPose(dog, 'move', dog.pose === 'move' ? dog.poseStart : clock, 0);
        mood.wag = 0.8;
        if (clock >= dog.until) begin(dog, 'play', clock, 10);
        break;
      }
      slow(dog, seconds);
      if (mum.activity !== 'nurse') {
        if (dog.pose !== 'sit') setPose(dog, 'sit', clock, 0);
        if (roll(dog) < seconds * 0.5) dog.calls.push('whine');
        break;
      }
      let turn = Math.atan2(-(mum.z - dog.z), mum.x - dog.x) - dog.heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      dog.heading += Math.max(-4 * seconds, Math.min(4 * seconds, turn));
      if (dog.pose !== 'suckle') setPose(dog, 'suckle', clock, 0);
      dog.thirst = Math.max(0, dog.thirst - seconds / DOG.nurse.suckleFor);
      mood.wag = 0.5;
      break;
    }
    case 'romp': {
      // Play with another dog: a play-bow, then chasing and being chased in turns, a pounce, off again.
      const o = (world.dogs ?? []).find((each) => each.id === dog.with);
      if (!o || clock >= dog.until) {
        begin(dog, 'wander', clock, 20);
        break;
      }
      mood.wag = 0.9;
      mood.ears = 0.4;
      mood.tail = 0.75;
      dog.lookAt = { x: o.x, z: o.z };
      const far = Math.hypot(o.x - dog.x, o.z - dog.z);
      // Turns of about three seconds; the one who began chases first.
      const chaser = Math.floor((clock - dog.poseStart) / 3) % 2 === 0;
      if (dog.pose === 'stretch' && clock < dog.poseUntil) {
        slow(dog, seconds);
        break;
      }
      // Pups wrestle: one flops on his back pawing and mouthing, the other pounces on him, growling in play.
      if (
        (dog.pose === 'belly' || dog.pose === 'lunge') &&
        clock < dog.poseUntil
      ) {
        slow(dog, seconds);
        break;
      }
      if (
        dogStage(dog.age) === 'puppy' &&
        far < 0.5 &&
        roll(dog) < seconds * 1.5
      ) {
        setPose(
          dog,
          roll(dog) < 0.5 ? 'belly' : 'lunge',
          clock,
          0.8 + roll(dog) * 0.8,
        );
        if (roll(dog) < 0.5) dog.calls.push('growl');
        break;
      }
      if (far < 0.8 && roll(dog) < seconds * 0.8) {
        setPose(dog, 'stretch', clock, 0.7);
        break;
      }
      if (chaser) dog.target = { x: o.x, z: o.z };
      else {
        const away =
          Math.atan2(dog.z - o.z, dog.x - o.x) + Math.sin(clock) * 0.8;
        dog.target = openNear(
          world,
          { x: dog.x + Math.cos(away) * 3, z: dog.z + Math.sin(away) * 3 },
          dog,
        );
      }
      moveTo(
        dog,
        world,
        pace(dog, DOG.speed.gallop * 0.6),
        seconds,
        0.4,
        false,
      );
      if (dog.pose !== 'move') setPose(dog, 'move', dog.poseStart, 0);
      if (roll(dog) < seconds * 0.4) dog.calls.push('bark');
      break;
    }
    case 'warn': {
      // The ladder of aggression: a stiff stare and a growl; nearer, a lunge with a snap at the air; still there after it,
      // or touched, a bite, and he gets away.
      const p = world.people.find((each) => each.id === dog.with);
      const far = p ? Math.hypot(p.x - dog.x, p.z - dog.z) : Infinity;
      if (!p || far > T.keepOff + 1.5) {
        begin(dog, p ? 'bark' : 'wander', clock, 3);
        if (p) dog.with = p.id;
        break;
      }
      dog.lookAt = { x: p.x, z: p.z };
      mood.ears = 1;
      mood.tail = 0.95;
      const toward = Math.atan2(-(p.z - dog.z), p.x - dog.x);
      const turn = Math.atan2(
        Math.sin(toward - dog.heading),
        Math.cos(toward - dog.heading),
      );
      dog.heading += Math.max(
        -DOG.turn.run * seconds,
        Math.min(DOG.turn.run * seconds, turn),
      );
      dog.until = clock + 30;
      if (dog.pose === 'lunge') {
        // Forward half a metre and back.
        const t = (clock - dog.poseStart) / (dog.poseUntil - dog.poseStart);
        const push = (t < 0.4 ? 1.4 : -1) * seconds;
        const x = dog.x + Math.cos(dog.heading) * push;
        const z = dog.z - Math.sin(dog.heading) * push;
        if (clearAt(world.open, x, z, dog.heading, DOG.half * dog.look.size)) {
          dog.x = x;
          dog.z = z;
        }
        dog.speed = 0;
        if (clock < dog.poseUntil) break;
        const touched = world.pet?.by === p.id;
        if (far < DOG.biteAt || touched) {
          dog.calls.push('bite');
          dog.bites.push(p.id);
          // Away from them, to watch from further off.
          begin(dog, 'retreat', clock, 3);
          dog.with = p.id;
          const away = Math.atan2(dog.z - p.z, dog.x - p.x);
          dog.target = openNear(
            world,
            { x: dog.x + Math.cos(away) * 4, z: dog.z + Math.sin(away) * 4 },
            dog,
          );
          break;
        }
        setPose(dog, 'growl', clock, 1);
        dog.calls.push('growl');
        break;
      }
      slow(dog, seconds);
      if (clock >= dog.poseUntil || dog.pose !== 'growl') {
        if (far < DOG.lungeAt) {
          setPose(dog, 'lunge', clock, 0.5);
          dog.calls.push('snarl');
          dog.calls.push('snap');
        } else {
          setPose(dog, 'growl', clock, 1);
          dog.calls.push('growl');
        }
      }
      break;
    }
    case 'pursue': {
      // After a runner or rider: alongside and a little behind (a vehicle well to the side, out of its wheels' way),
      // barking, snapping at a runner's heels, until they are past his ground.
      const p = world.people.find((each) => each.id === dog.with);
      const speed = p ? Math.hypot(p.vx, p.vz) : 0;
      const fromHome = p
        ? Math.hypot(p.x - world.home.x, p.z - world.home.z)
        : Infinity;
      if (
        !p ||
        clock >= dog.until ||
        fromHome > world.range + DOG.chaseBeyond ||
        dog.stuck > DOG.stuckFor ||
        speed < 0.5
      ) {
        // Done: a few barks after them, then back to his own ground.
        begin(dog, 'wander', clock, 15);
        dog.target = openNear(world, world.home, dog);
        break;
      }
      mood.ears = 1;
      mood.tail = 0.85;
      dog.lookAt = { x: p.x, z: p.z };
      const ux = p.vx / speed;
      const uz = p.vz / speed;
      const vehicle = p.riding === 'vehicle';
      const back = vehicle ? 1.5 : 0.8;
      const out = vehicle ? 2.2 : 0.6;
      // His side of them.
      const side = (dog.x - p.x) * -uz + (dog.z - p.z) * ux >= 0 ? 1 : -1;
      dog.target = {
        x: p.x - ux * back - uz * out * side,
        z: p.z - uz * back + ux * out * side,
      };
      moveTo(
        dog,
        world,
        Math.min(pace(dog, DOG.speed.gallop), speed + 3),
        seconds,
        0.2,
        false,
      );
      setPose(dog, 'move', clock, 0);
      if (roll(dog) < seconds * 2.2) dog.calls.push('bark');
      const far = Math.hypot(p.x - dog.x, p.z - dog.z);
      if (
        !vehicle &&
        far < DOG.heels &&
        dog.temper !== 'timid' &&
        roll(dog) < seconds * 1.2
      )
        dog.calls.push('snap');
      // At the heels a while: a fierce dog, or one with his pack, bites, and drops back.
      dog.heelTime = !vehicle && far < DOG.heels ? dog.heelTime + seconds : 0;
      if (
        dog.heelTime > DOG.heelBite &&
        (dog.temper === 'fierce' || pack > 0)
      ) {
        dog.calls.push('bite');
        dog.bites.push(p.id);
        dog.heelTime = 0;
        begin(dog, 'wander', clock, 15);
        dog.target = openNear(world, world.home, dog);
      }
      break;
    }
    case 'flee': {
      mood.tail = 0;
      mood.ears = 0;
      if (
        moveTo(dog, world, pace(dog, DOG.speed.gallop * 0.8), seconds, 0.6) ||
        clock >= dog.until
      ) {
        begin(dog, 'watch', clock, 3);
      }
      setPose(dog, 'move', clock, 0);
      break;
    }
    case 'eat': {
      const food = foodNear(dog, world);
      if (!food) {
        begin(dog, 'wander', clock, 20);
        break;
      }
      const giver = world.people.find((p) => p.id === food.by);
      const trust = giver ? trustOf(dog, giver) : 1;
      // A dog that does not trust the giver will not take it from under their nose: he waits, hopeful, till they step
      // back.
      const crowded =
        giver !== undefined &&
        trust < DOG.wary + 0.1 &&
        Math.hypot(giver.x - food.x, giver.z - food.z) < DOG.crowd;
      const far = Math.hypot(food.x - dog.x, food.z - dog.z);
      mood.tail = trust < DOG.wary ? 0.35 : 0.6;
      mood.wag = trust < DOG.wary ? 0.15 : 0.5;
      mood.ears = trust < DOG.wary ? 0.3 : 0.5;
      dog.until = clock + 30;
      if (crowded && far < DOG.crowd + 1.5) {
        slow(dog, seconds);
        setPose(dog, 'wait', dog.pose === 'wait' ? dog.poseStart : clock, 0);
        if (giver) dog.lookAt = { x: giver.x, z: giver.z };
        break;
      }
      if (far > 0.4) {
        dog.target = { x: food.x, z: food.z };
        moveTo(
          dog,
          world,
          pace(dog, far > 4 ? DOG.speed.trot : DOG.speed.walk),
          seconds,
          0.35,
        );
        setPose(dog, 'move', clock, 0);
        break;
      }
      // Guarding it: someone he does not trust leaning in gets a growl over the food, and nearer still, the warnings.
      const crowder = world.people.find(
        (each) =>
          trustOf(dog, each) < DOG.wary &&
          Math.hypot(each.x - food.x, each.z - food.z) < 1.2,
      );
      if (crowder && far <= 0.4) {
        slow(dog, seconds);
        dog.lookAt = { x: crowder.x, z: crowder.z };
        if (Math.hypot(crowder.x - dog.x, crowder.z - dog.z) < 0.7) {
          begin(dog, 'warn', clock, 30);
          dog.with = crowder.id;
          setPose(dog, 'growl', clock, 0.6);
          dog.calls.push('growl');
          break;
        }
        if (dog.pose !== 'growl' || clock >= dog.poseUntil) {
          setPose(dog, 'growl', clock, 0.8);
          dog.calls.push('growl');
        }
        mood.tail = 0.8;
        mood.ears = 0.9;
        break;
      }
      // Head down, eating it a bite at a time; each bite from someone's hand wins a little of his trust.
      slow(dog, seconds);
      dog.lookAt = { x: food.x, z: food.z };
      if (dog.pose !== 'eat') setPose(dog, 'eat', clock, DOG.bite);
      else if (clock >= dog.poseUntil) {
        food.bites--;
        dog.hunger = Math.max(0, dog.hunger - 0.08);
        if (giver && !giver.known) trusts(dog, giver.id, DOG.perBite);
        setPose(dog, 'eat', clock, DOG.bite);
      }
      if (food.bites <= 0) {
        world.food.splice(world.food.indexOf(food), 1);
        begin(dog, 'wander', clock, 10);
      }
      break;
    }
    case 'petted': {
      const p = world.people.find((each) => each.id === dog.with);
      const far = p ? Math.hypot(p.x - dog.x, p.z - dog.z) : Infinity;
      if (!p || world.pet?.by !== p.id || far > 1.9) {
        // The stroking over: back to his person, or his business.
        if (p && trustOf(dog, p) >= DOG.friend) {
          begin(dog, 'follow', clock, 60);
          dog.with = p.id;
        } else begin(dog, 'wander', clock, 20);
        break;
      }
      const trust = trustOf(dog, p);
      dog.lookAt = { x: p.x, z: p.z };
      if (trust >= 0.5) {
        slow(dog, seconds);
        // He leans into the hand, wagging, ears soft; a dog that trusts you wholly rolls over for his belly rubbed.
        if (!p.known) trusts(dog, p.id, DOG.perPet * seconds);
        mood.wag = 0.8;
        mood.ears = 0.15;
        mood.tail = 0.6;
        if (dog.pose !== 'lean' && dog.pose !== 'belly')
          setPose(dog, 'lean', clock, 2 + roll(dog) * 3);
        else if (dog.pose === 'lean' && clock >= dog.poseUntil)
          setPose(
            dog,
            trust >= 0.8 && roll(dog) < 0.5 ? 'belly' : 'lean',
            clock,
            4 + roll(dog) * 6,
          );
        else if (dog.pose === 'belly' && clock >= dog.poseUntil)
          setPose(dog, 'lean', clock, 3);
        if (roll(dog) < seconds * 0.3) dog.calls.push('whine');
        break;
      }
      // Not sure of them: he lets it happen a moment, tail low, then slips away; afraid, he ducks off at once and
      // growls if he cannot get away.
      if (!p.known) trusts(dog, p.id, DOG.perPet * 0.3 * seconds);
      mood.tail = trust >= 0.2 ? 0.35 : 0.1;
      mood.wag = trust >= 0.2 ? 0.1 : 0;
      mood.ears = trust >= 0.2 ? 0.25 : 0;
      const stay = trust >= 0.2 ? 2 : 0.3;
      if (clock - dog.poseStart > stay || dog.pose === 'move') {
        const away = Math.atan2(dog.z - p.z, dog.x - p.x);
        dog.target = openNear(
          world,
          { x: dog.x + Math.cos(away) * 3, z: dog.z + Math.sin(away) * 3 },
          dog,
        );
        moveTo(dog, world, pace(dog, DOG.speed.trot), seconds, 0.3);
        setPose(dog, 'move', dog.pose === 'move' ? dog.poseStart : clock, 0);
        // Cornered, or a fierce dog not having it: the warnings start, and a hand that stays gets bitten.
        if (
          dog.stuck > 0.5 ||
          // Could not get away: still within reach a second after trying.
          (clock - dog.poseStart > 1.2 && dog.pose === 'move' && far < 1.6) ||
          (dog.temper === 'fierce' && trust < 0.2)
        ) {
          begin(dog, 'warn', clock, 30);
          dog.with = p.id;
          setPose(dog, 'growl', clock, 0.8);
          dog.calls.push('growl');
          break;
        }
      } else if (dog.pose !== 'stand') setPose(dog, 'stand', clock, 0);
      break;
    }
    case 'play': {
      // A pup's play: zooming off flat out, skidding round, a play-bow, a pounce at nothing, off again; tugging at his
      // resting mother's ears and tail.
      mood.wag = 0.9;
      mood.ears = 0.4;
      mood.tail = 0.7;
      const mum = (world.dogs ?? []).find((o) => o.kin === 'mother');
      if (
        mum &&
        !dog.target &&
        clock >= dog.poseUntil &&
        (mum.activity === 'rest' ||
          mum.activity === 'sleep' ||
          mum.activity === 'nurse') &&
        roll(dog) < 0.4
      ) {
        const end = roll(dog) < 0.5 ? 1 : -1;
        const h = Math.atan2(-mum.vz, mum.vx);
        const spot = {
          x: mum.x + Math.cos(h) * 0.35 * end,
          z: mum.z - Math.sin(h) * 0.35 * end,
        };
        if (Math.hypot(spot.x - dog.x, spot.z - dog.z) > 0.3) dog.target = spot;
        else {
          // A tug at an ear or the tail, growling.
          dog.lookAt = spot;
          setPose(dog, 'lunge', clock, 0.8);
          dog.calls.push('growl');
          break;
        }
      }
      if (dog.target) {
        moveTo(
          dog,
          world,
          pace(dog, DOG.speed.gallop * 0.7),
          seconds,
          0.3,
          false,
        );
        setPose(dog, 'move', clock, 0);
        if (dog.stuck > 0.6) dog.target = undefined;
        break;
      }
      slow(dog, seconds);
      if (clock >= dog.poseUntil) {
        const r = roll(dog);
        if (r < 0.35) setPose(dog, 'stretch', clock, 0.7);
        else if (r < 0.5) setPose(dog, 'stalk', clock, 0.5);
        else {
          const a = roll(dog) * Math.PI * 2;
          const reach = 2 + roll(dog) * 3;
          dog.target = openNear(
            world,
            { x: dog.x + Math.cos(a) * reach, z: dog.z + Math.sin(a) * reach },
            dog,
          );
          if (roll(dog) < 0.3) dog.calls.push('bark');
        }
      }
      break;
    }
    case 'stalk':
    case 'chase': {
      const hen = world.prey.find((p) => p.id === dog.with);
      // A cat up out of reach or turned at bay: he stops short of her and barks, then gives it up.
      if (
        hen?.cat &&
        (hen.cat.up || hen.cat.atBay) &&
        dog.activity === 'chase'
      ) {
        const far = Math.hypot(hen.x - dog.x, hen.z - dog.z);
        dog.lookAt = { x: hen.x, z: hen.z };
        mood.ears = 1;
        mood.tail = 0.8;
        if (far > 1.3) {
          dog.target = { x: hen.x, z: hen.z };
          moveTo(dog, world, pace(dog, DOG.speed.trot), seconds, 1.2);
          setPose(dog, 'move', dog.pose === 'move' ? dog.poseStart : clock, 0);
        } else {
          dog.target = undefined;
          slow(dog, seconds);
          // Backing off a step from a cat swiping at his nose.
          if (far < 1 && hen.cat.atBay) {
            dog.target = {
              x: dog.x - (hen.x - dog.x),
              z: dog.z - (hen.z - dog.z),
            };
            moveTo(dog, world, pace(dog, DOG.speed.walk), seconds, 0.1);
          }
          if (dog.pose !== 'bark' || clock >= dog.poseUntil) {
            setPose(dog, 'bark', clock, DOG.bark * 2);
            dog.calls.push('bark');
          }
        }
        if (clock >= dog.until) {
          dog.chased = clock;
          begin(dog, 'wander', clock, 20);
        }
        break;
      }
      // Out of reach, or he cannot get round to her: he gives up.
      if (!hen || (hen.safe && !hen.cat) || dog.stuck > DOG.stuckFor) {
        dog.chased = clock;
        begin(dog, 'wander', clock, 20);
        break;
      }
      const far = Math.hypot(hen.x - dog.x, hen.z - dog.z);
      dog.lookAt = { x: hen.x, z: hen.z };
      dog.target = { x: hen.x, z: hen.z };
      mood.ears = 1;
      if (dog.activity === 'stalk') {
        // Tail low and still, ears pricked; slow steps with a freeze every second or so, eyes on her.
        mood.tail = 0.35;
        if ((clock * 0.75) % 1 < 0.35) slow(dog, seconds * 3);
        else moveTo(dog, world, pace(dog, DOG.speed.stalk), seconds, 0.3);
        setPose(dog, 'stalk', clock, 0);
        if (far < DOG.pounce || clock >= dog.until) {
          dog.activity = 'chase';
          dog.until = clock + DOG.chaseFor;
        }
        break;
      }
      mood.tail = 0.8;
      mood.wag = 0.3;
      if (far < DOG.grabAt) {
        // On her: he cannot run through her; he matches her, snapping, and now and then gets her.
        dog.target = undefined;
        dog.speed = Math.min(dog.speed, 2);
        if (
          !hen.cat &&
          (hen.y ?? 0) < 0.08 &&
          clock - dog.poseStart > DOG.grabEvery
        ) {
          setPose(dog, 'lunge', clock, 0.3);
          dog.calls.push('snap');
          if (roll(dog) < DOG.grabChance) {
            dog.caught.push(hen.id);
            dog.chased = clock;
            begin(dog, 'wander', clock, 10);
            setPose(dog, 'sniff', clock, 2);
            break;
          }
        }
      } else
        moveTo(dog, world, pace(dog, DOG.speed.gallop), seconds, 0.3, false);
      if (dog.pose !== 'lunge' || clock >= dog.poseUntil)
        setPose(dog, 'move', dog.pose === 'move' ? dog.poseStart : clock, 0);
      if (clock >= dog.until) {
        dog.chased = clock;
        begin(dog, 'wander', clock, 20);
      }
      break;
    }
  }
  const yawning = clock - dog.yawnAt;
  mood.yawn =
    yawning >= 0 && yawning < 1.4 ? Math.sin((Math.PI * yawning) / 1.4) : 0;
  if (heardOwner && dog.activity === 'sleep') {
    // An ear up and a thump or two of the tail, still asleep.
    mood.ears = 0.8;
    mood.wag = 0.25;
  }
  if (dog.mood.pant > 0.4 && roll(dog) < seconds * 0.5) dog.calls.push('pant');
  dog.gait = gaitOf(dog);
}

/** As a threat to the hens: where he is and how fast he comes. */
export function dogVelocity(dog: Dog): { vx: number; vz: number } {
  return {
    vx: Math.cos(dog.heading) * dog.speed,
    vz: -Math.sin(dog.heading) * dog.speed,
  };
}

/**
 * Struck by a vehicle going `speed` m/s from (vx, vz): he yelps, is knocked aside out of its path, and runs off
 * limping on three legs, hurt for some minutes (longer the harder he was hit).
 */
export function dogStruck(
  dog: Dog,
  by: { x: number; z: number; vx: number; vz: number },
  clock: number,
  world: DogWorld,
): void {
  const speed = Math.hypot(by.vx, by.vz);
  const ux = speed > 0.1 ? by.vx / speed : 1;
  const uz = speed > 0.1 ? by.vz / speed : 0;
  // Thrown to the side of its path he was already on, and on along it a little.
  const side = (dog.x - by.x) * -uz + (dog.z - by.z) * ux >= 0 ? 1 : -1;
  const throwX = -uz * side * (0.6 + speed * 0.12) + ux * speed * 0.08;
  const throwZ = ux * side * (0.6 + speed * 0.12) + uz * speed * 0.08;
  const x = dog.x + throwX;
  const z = dog.z + throwZ;
  if (world.open(x, z)) {
    dog.x = x;
    dog.z = z;
  }
  dog.calls.push('yelp');
  dog.hurt = true;
  dog.hurtUntil = clock + 120 + speed * 30;
  dog.speed = 0;
  begin(dog, 'flee', clock, 8);
  const away = Math.atan2(dog.z - by.z, dog.x - by.x);
  dog.target = openNear(
    world,
    { x: dog.x + Math.cos(away) * 8, z: dog.z + Math.sin(away) * 8 },
    dog,
  );
  dog.mood.tail = 0;
  dog.mood.ears = 0;
}
