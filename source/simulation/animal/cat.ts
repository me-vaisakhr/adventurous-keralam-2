/**
 * A Kerala village cat (naadan poocha, a free-roaming domestic cat): what she does, where and when, stepped on the
 * server's clock. Pure data and arithmetic: the client draws her from `pose`, `gait`, `speed`, `heading`, `y` (up on
 * a wall, a roof or a branch), `lookAt` and her `mood` (tail, fur, ears, eyes).
 *
 * She sleeps or dozes most of the day (twelve hours and more), most of it in short bouts: loafed or curled in the
 * shade, sprawled on her side in the heat, often somewhere high. She is about at dawn and dusk and into the night,
 * hunting: sitting still for minutes over a hole in the grass, then the wiggle and the pounce; a chick away from its
 * mother she stalks belly-low, freezing whenever it looks round, and rushes the last metre. She grooms after eating
 * and waking, a forepaw licked and wiped over her face, then her flanks. A dog sends her up the nearest wall, roof or
 * tree; caught on the ground and cornered she turns side-on, arched, fur up, ears flat, hissing and swatting, and most
 * dogs think better of it. Her own people she greets tail up, trots to, and winds round their legs; stroked she purrs
 * with her eyes half shut, until, after a while, the tail starts to lash and she swats the hand and walks off. A
 * stranger she watches and keeps away from; a stray keeps further off still, and comes only for food. Rain sends her
 * under cover; she grooms herself dry after.
 *
 * Sources: Turner and Bateson, The Domestic Cat (activity budgets, hunting, social behaviour); Leyhausen, Cat
 * Behaviour (the predatory sequence and the defensive arch); Liberg et al. on free-ranging cats' ranges and activity;
 * Bradshaw on greeting, rubbing and tail-up; Goslow et al. (1973) and Wetzel and Stuart (1976) on the walk, trot and
 * gallop (speeds, stride frequencies, duty factors); Hildebrand on footfall sequences. Distances and timings are
 * Unverified in the asset sheet.
 */

import { henRandom } from './hen.js';
import { clearAt, steerHeading } from './steer.js';

export type CatCoat =
  | 'brown-tabby'
  | 'orange-tabby'
  | 'black'
  | 'white-patched'
  | 'calico'
  | 'grey';

export const CAT_COATS: readonly CatCoat[] = [
  'brown-tabby',
  'orange-tabby',
  'black',
  'white-patched',
  'calico',
  'grey',
];

/** How her coat is laid out: mackerel tabby stripes, one colour, white with patches, or white, orange and black. */
export type CatPattern = 'tabby' | 'solid' | 'patched' | 'calico';

/** Who she is to look at: her size and every colour, as 0xRRGGBB. */
export interface CatLook {
  /** 1 = an average village cat: about 4 kg, 0.25 m at the shoulder. Speeds go with its square root. */
  size: number;
  coat: CatCoat;
  pattern: CatPattern;
  /** The main coat colour. */
  base: number;
  /** Stripes (tabby), patches (patched), or the black of a calico. */
  mark: number;
  /** A calico's orange. */
  third: number;
  /** White on the chest, belly, feet and muzzle (0 none – 1 a lot). */
  white: number;
  nose: number;
  eyes: number;
  /** A slimmer or stockier build (−1 – 1). */
  build: number;
}

interface CoatPalette {
  pattern: CatPattern;
  base: number;
  mark: number;
  third: number;
  white: number;
  nose: number;
}

const COATS: Record<CatCoat, CoatPalette> = {
  'brown-tabby': {
    pattern: 'tabby',
    base: 0x9a7a52,
    mark: 0x2e241a,
    third: 0x9a7a52,
    white: 0.15,
    nose: 0xb06a5a,
  },
  'orange-tabby': {
    pattern: 'tabby',
    base: 0xd08a42,
    mark: 0x9a5420,
    third: 0xd08a42,
    white: 0.25,
    nose: 0xd08070,
  },
  black: {
    pattern: 'solid',
    base: 0x161414,
    mark: 0x222020,
    third: 0x161414,
    white: 0.1,
    nose: 0x1a1616,
  },
  'white-patched': {
    pattern: 'patched',
    base: 0xebe6dc,
    mark: 0x2a2624,
    third: 0x2a2624,
    white: 0,
    nose: 0xd89088,
  },
  calico: {
    pattern: 'calico',
    base: 0xece6da,
    mark: 0x1e1a18,
    third: 0xc87a38,
    white: 0,
    nose: 0xd89088,
  },
  grey: {
    pattern: 'solid',
    base: 0x7a7a7c,
    mark: 0x5a5a5e,
    third: 0x7a7a7c,
    white: 0.2,
    nose: 0x8a6a6a,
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

/** Cats' eyes: yellow, amber, green, gold. */
const EYES = [0xc8b020, 0xc88a20, 0x8aa830, 0xd0a838];

/** A village cat's look from a seed: her coat (or the one asked for), every colour varied, her size and build. */
export function catLook(seed: number, coat?: CatCoat, size?: number): CatLook {
  let s = seed ^ 0x0ca7;
  const roll = () => {
    const [value, next] = henRandom(s);
    s = next;
    return value;
  };
  const kind = coat ?? CAT_COATS[Math.floor(roll() * CAT_COATS.length)];
  if (!kind) throw new Error('No coat');
  const p = COATS[kind];
  const light = (roll() - 0.5) * 0.2;
  const warm = (roll() - 0.5) * 0.1;
  const each = (colour: number) =>
    nudge(colour, light + (roll() - 0.5) * 0.06, warm);
  return {
    size: size ?? 0.85 + roll() * 0.3,
    coat: kind,
    pattern: p.pattern,
    base: each(p.base),
    mark: each(p.mark),
    third: each(p.third),
    white: Math.max(0, Math.min(1, p.white + (roll() - 0.5) * 0.3)),
    nose: p.nose,
    eyes: nudge(EYES[Math.floor(roll() * EYES.length)] ?? 0xc8b020, 0, 0),
    build: (roll() - 0.5) * 1.2,
  };
}

/** What she is doing, over seconds to minutes. */
export type CatActivity =
  | 'wander'
  | 'rest'
  | 'sleep'
  | 'groom'
  | 'watch'
  | 'mouse'
  | 'hunt'
  | 'eat'
  | 'flee'
  | 'perch'
  | 'defend'
  | 'greet'
  | 'petted'
  | 'shelter'
  | 'play'
  | 'insect'
  | 'company'
  | 'nurse'
  | 'suckle'
  | 'carry'
  | 'carried'
  | 'drink'
  | 'standoff'
  | 'claw'
  | 'rub';

/** What her body is doing this moment. */
export type CatPose =
  | 'stand'
  | 'move'
  | 'sit'
  | 'loaf'
  | 'curl'
  | 'sprawl'
  | 'groom'
  | 'crouch'
  | 'wiggle'
  | 'pounce'
  | 'arch'
  | 'swat'
  | 'rub'
  | 'stretch'
  | 'jump'
  | 'leap'
  | 'lick'
  | 'knead'
  | 'limp'
  | 'eat'
  | 'lap'
  | 'claw';

export type CatGait = 'walk' | 'trot' | 'gallop';

/** What she says, for the client's sound. */
export type CatCall =
  | 'meow'
  | 'purr'
  | 'chirp'
  | 'hiss'
  | 'growl'
  | 'yowl'
  | 'swat'
  | 'bite';

/** Her tail, fur, ears and eyes: how she feels, for the client to draw. */
export interface CatMood {
  /** Tail: 1 straight up (friendly), 0.5 carried low and level, 0.2 trailing low (stalking), 0 tucked. */
  tail: number;
  /** How hard the tail lashes side to side (0 still – 1 thrashing: annoyed, about to swat). */
  lash: number;
  /** Fur on end (0 – 1): the bottle-brush tail and arched back of a frightened cat. */
  puff: number;
  /** Ears: 1 forward, 0.5 relaxed, 0 flat back. */
  ears: number;
  /** Eyes: 0 wide, 1 shut; half shut is contentment (a slow blink at someone she trusts). */
  eyes: number;
  /** A yawn: the mouth wide, the tongue curled (0 – 1); left out, none. */
  yawn?: number;
}

export interface CatSpot {
  x: number;
  z: number;
}

/** A high place she can jump up onto: its top (`y` m up), and the ground beside it she jumps from. */
export interface CatPerch {
  id: string;
  x: number;
  z: number;
  y: number;
  foot: CatSpot;
}

export interface CatPerson {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  known: boolean;
  riding?: 'cycle' | 'vehicle' | undefined;
}

/** A dog, as she sees it: whether it is after her. */
export interface CatDog {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Chasing or stalking her. */
  after: boolean;
}

/** A chick she may hunt; or a grown hen, which she leaves alone (and a mother hen drives her off). */
export interface CatPrey {
  id: string;
  x: number;
  z: number;
  /** A chick (prey) or a grown bird. */
  small: boolean;
  /** A grown bird guarding chicks: a broody hen or the rooster. */
  guard?: boolean;
  /** Coming at her, feathers up (a mother hen driving her off). */
  charging?: boolean;
  safe: boolean;
  running?: boolean;
}

/** Another cat of her family, as she sees it: her mother, or one of her kittens or littermates. */
/** Another cat as she sees her: her mother or kitten, one of her house (a housemate), or a stranger cat. */
export type CatKin = 'mother' | 'kitten' | 'housemate' | 'stranger';

export interface CatOther {
  id: string;
  x: number;
  z: number;
  heading: number;
  activity: CatActivity;
  pose: CatPose;
  /** Her mother (to a kitten), or one of her kittens (to a mother; a kitten's littermates too). */
  kin: CatKin;
  age: number;
  /** Her size (1 an average cat): in a stand-off the smaller gives way. */
  size: number;
  /** The kitten this mother has in her mouth, carrying it back. */
  carrying?: string | undefined;
}

/** A butterfly or dragonfly, as she sees it. */
export interface CatInsect {
  id: string;
  x: number;
  y: number;
  z: number;
  settled: boolean;
  /** A dragonfly: quicker, and harder to catch. */
  quick: boolean;
}

/** Scraps thrown down (a fish head, rice): who threw them, and bites left. */
export interface CatFood {
  x: number;
  z: number;
  bites: number;
  by: string;
}

export interface CatWorld {
  clock: number;
  hour: number;
  rain: number;
  people: readonly CatPerson[];
  dogs: readonly CatDog[];
  prey: readonly CatPrey[];
  /** Her ground: the middle of what she calls hers, and how far it goes (m). */
  home: CatSpot;
  range: number;
  /** Where she sleeps at night. */
  bed: CatSpot;
  high: readonly CatPerch[];
  /** Places too low or tight for a dog (under the coop): where she bolts when she cannot get up out of reach. */
  hide?: readonly CatSpot[];
  shade: readonly CatSpot[];
  cover: readonly CatSpot[];
  food: CatFood[];
  /** Butterflies and dragonflies about: where (and how high) each is, and whether it has settled. */
  insects?: readonly CatInsect[];
  /** Her family about: her mother, her kittens, her littermates. */
  cats?: readonly CatOther[];
  /** Someone reaching out to stroke her now. */
  pet?: { by: string } | undefined;
  open(x: number, z: number): boolean;
  /** A bowl, pot or pan of water to drink from. */
  water?: readonly CatSpot[] | undefined;
}

export interface Cat {
  id: string;
  look: CatLook;
  x: number;
  z: number;
  /** Up off the ground (m): on a perch, or in a jump. */
  y: number;
  heading: number;
  speed: number;
  gait: CatGait;
  activity: CatActivity;
  until: number;
  pose: CatPose;
  poseStart: number;
  poseUntil: number;
  target?: CatSpot | undefined;
  lookAt?: CatSpot | undefined;
  /** How high what she looks at is (m above the ground), when it is up in the air: she tips her head up to it. */
  lookY?: number | undefined;
  /** When she last played with an insect (clock). */
  played: number;
  /** A young kitten's hunger for milk (0 – 1). */
  thirst: number;
  /** How much she wants a drink of water (0 – 1). */
  parched: number;
  /** When she last yawned, and last met another grown cat (clock). */
  yawnAt: number;
  metCat: number;
  /** A mother: the kitten in her mouth, carrying it back; where her nest is. */
  carrying?: string | undefined;
  nest?: CatSpot | undefined;
  /** Whom she is with: greeting, fleeing from, hunting, fighting off. */
  with?: string | undefined;
  /** The perch she is on (or making for). */
  perch?: string | undefined;
  /** A jump under way: from and to (x, z, y), its start and length (s). */
  jump?:
    | {
        from: { x: number; z: number; y: number };
        to: { x: number; z: number; y: number };
        start: number;
        length: number;
        perch?: string | undefined;
        /** How high the arc rises above the higher end (m): a leap up at something in the air; and whether she has
         * swiped at it yet on this one. */
        apex?: number | undefined;
        swiped?: boolean | undefined;
      }
    | undefined;
  mood: CatMood;
  /** Sleepiness 0 – 1, hunger 0 – 1. */
  tired: number;
  hunger: number;
  /** Her age through life (0 a newborn kitten – 1 old): `catStage` names it, `catGrowth` sizes her. */
  age: number;
  /** A house cat (her people's, her bed by the house) or a stray. */
  owned: boolean;
  /** How far she trusts each person (0 – 1); her people wholly. */
  trust: Record<string, number>;
  /** How long more she will put up with being stroked (s): it runs down as she is. After a swat she will not be
   * stroked again until `fedUp` (clock). */
  patience: number;
  fedUp: number;
  /** A mother: when she last fetched a kitten back (clock); she lets them be a while after. */
  fetched: number;
  /** How keen a hunter she is (0 – 1): her own, from her seed. */
  keenness: number;
  /** When she last hunted (clock). */
  hunted: number;
  /** When she last greeted each person (clock). */
  met: Record<string, number>;
  /** Side for grooming and turning (1 or −1). */
  side: 1 | -1;
  calls: CatCall[];
  /** Whom she scratched or bit this step (a hand stroking too long, a dog too near); chicks she caught. */
  bites: string[];
  caught: string[];
  /** Hurt (struck by a vehicle): limping and slower until `hurtUntil`. */
  hurt: boolean;
  hurtUntil: number;
  avoid: number;
  stuck: number;
  seed: number;
}

export const CAT = {
  /** Walking, trotting and galloping (m/s at size 1): a cat walks about 0.7 m/s, trots to 2.5, gallops in bursts. */
  speed: { walk: 0.7, trot: 1.8, gallop: 6.5, stalk: 0.3, creep: 0.15 },
  trotFrom: 1.1,
  gallopFrom: 2.6,
  accel: { walk: 2, run: 14 },
  turn: { walk: 5, run: 8 },
  /** Her body's half length (m at size 1). */
  half: 0.2,
  /** Asleep in the small hours (a house cat by the house; a stray anywhere) and dozing through the midday heat. */
  night: { from: 23, to: 4 },
  midday: { from: 11, to: 16 },
  /** She hunts at dawn and dusk and into the evening. */
  dawn: { from: 5, to: 8 },
  dusk: { from: 17.5, to: 22 },
  /** Sleepiness builds over this long awake (s), drains over this long asleep: she sleeps more than she wakes. */
  awake: 1200,
  asleep: 1500,
  hungerSeconds: 3600,
  /** A wander leg (m). */
  wanderStep: { min: 1, max: 4 },
  /** Of her waking choices: groom, sit and watch, hunt at the right hours. */
  groom: 0.3,
  sit: 0.25,
  hunt: 0.5,
  groomFor: { min: 25, max: 90 },
  /** A dog: she makes for a perch from this far if it comes at her or is after her (m), turns at bay nearer than
   * `bay`, swats within `swat`. */
  dogFear: 8,
  dogNear: 3,
  bay: 1.6,
  swat: 0.75,
  /** A person: someone running at her (faster than `charge` m/s closing, within `fleeWithin` m) sends her off; a
   * stranger she keeps this far from (her people's cat; a stray twice as far). */
  charge: 1.4,
  fleeWithin: 5,
  keepOff: 2.5,
  strayWary: 2,
  /** Greeting: her people seen within this far (m); she rubs round their legs this long (s); once in `greetAgain` s. */
  greetSight: 9,
  rub: 6,
  greetAgain: 150,
  /** Stroking: she takes it for `patience` s (by her seed), then the tail lashes for `warning` s, then she swats. */
  patience: { min: 15, max: 60 },
  warning: 4,
  /** Trust built by food and stroking. */
  perBite: 0.1,
  perPet: 0.02,
  friend: 0.5,
  smell: 10,
  /** Hunting a chick: seen within `preySight` m; stalked to `pounceAt` m; the wiggle (s); the pounce's reach (m) and
   * time (s); her chance of a catch; a grown hen guarding within `guardNear` m sends her off. Mousing: waiting over a
   * spot `wait` s, catching `mouseCatch` of the time. */
  preySight: 8,
  pounceAt: 1.2,
  wiggle: { min: 0.6, max: 1.6 },
  pounceReach: 1.6,
  pounceTime: 0.4,
  catchChance: 0.45,
  guardNear: 1.4,
  /** A mother hen charging at her within this far (m) sends her off. */
  henCharge: 2.5,
  huntFor: 45,
  huntRest: 90,
  wait: { min: 15, max: 50 },
  mouseCatch: 0.3,
  /** Jumping: up takes this long (s, plus `perMetre` a metre up); down this long. A kitten or old cat jumps only so
   * high (m). */
  jumpUp: 0.4,
  perMetre: 0.12,
  jumpDown: 0.35,
  lowJump: 0.8,
  /** Rain heavy enough to send her under cover. */
  shelterAt: 0.3,
  /** Where life's stages begin on her age (0–1): grown at a year, old at eleven. */
  ages: { weaned: 0.03, grown: 0.12, old: 0.8 },
  /**
   * A mother and her litter (three or four kittens): a kitten gets hungry for milk over `thirstFill` s and suckles
   * (kneading at her belly as she lies on her side) for `suckleFor` s; she lies down to nurse when one comes to suckle,
   * and licks them; a kitten strayed more than `leash` m she fetches back to the nest by the scruff (it goes limp).
   * Littermates play together: wrestling (one on its back pawing, the other pouncing), chasing, the sideways
   * arched-back hop, pouncing on their mother's twitching tail (Turner and Bateson; Bateson and Martin on play).
   */
  thirstFill: 200,
  suckleFor: 30,
  leash: 3.5,
  /** After fetching one back she lets them be this long (s). */
  fetchAgain: 90,
  /** A kitten plays on this share of her waking choices. */
  play: 0.5,
  /** Held up this long (s) getting somewhere, she gives it up. */
  stuckFor: 1.5,
  /**
   * Butterflies and dragonflies: one flying lower than `insectHigh` m within `insectSight` m catches her eye (a
   * kitten nearly always, a grown cat now and then by her keenness, an old cat hardly), at most once in
   * `insectRest` s. She follows under it, chattering; one settled low she stalks and pounces on; one fluttering low
   * near her she leaps up at, forepaws swiping, reaching `leapHigh` m (a kitten `kittenLeap`). Her chance of a catch:
   * a butterfly `catchButterfly`, a dragonfly `catchDragonfly`. She gives up after `insectFor` s.
   */
  insectSight: 5,
  insectHigh: 1.4,
  insectRest: 40,
  insectChance: { kitten: 1.5, grown: 0.3, old: 0.03 },
  leapHigh: 1.0,
  kittenLeap: 0.55,
  catchButterfly: 0.3,
  catchDragonfly: 0.1,
  insectFor: 25,
  /** Drinking (Unverified): thirsty again over `fill` s (faster by `heat` in the heat), off to the water above `from`,
   * lapping `for` s. */
  drink: { fill: 800, heat: 1.8, from: 0.7, for: { min: 8, max: 18 } },
  /** Claws: after waking, `chance` she sharpens them on a trunk within `near` m for `for` s. */
  claw: { near: 4, chance: 0.4, for: { min: 3, max: 6 } },
  /** Other grown cats: a stand-off with a stranger within `standoff` m for `standFor` s; a rub with one of her house
   * within `rub` m; not again for `again` s. EST. */
  cats: {
    standoff: 2.5,
    standFor: { min: 4, max: 8 },
    rub: 0.8,
    again: 30,
  },
} as const;

export function newCat(
  id: string,
  seed: number,
  look: CatLook,
  at: { x: number; z: number; heading?: number },
): Cat {
  const [keen, next] = henRandom(seed ^ 0x5a17);
  return {
    id,
    look,
    x: at.x,
    z: at.z,
    y: 0,
    heading: at.heading ?? 0,
    speed: 0,
    gait: 'walk',
    activity: 'wander',
    until: 0,
    pose: 'stand',
    poseStart: 0,
    poseUntil: 0,
    mood: { tail: 0.6, lash: 0, puff: 0, ears: 0.6, eyes: 0 },
    tired: 0.3,
    hunger: 0.4,
    age: 0.5,
    owned: true,
    trust: {},
    patience: 0,
    fedUp: 0,
    fetched: -Infinity,
    keenness: 0.5 + keen * 0.5,
    hunted: -Infinity,
    played: -Infinity,
    thirst: 0.3,
    parched: 0.3,
    yawnAt: -Infinity,
    metCat: -Infinity,
    met: {},
    side: 1,
    calls: [],
    bites: [],
    caught: [],
    hurt: false,
    hurtUntil: 0,
    avoid: 0,
    stuck: 0,
    seed: next,
  };
}

function roll(cat: Cat): number {
  const [value, next] = henRandom(cat.seed);
  cat.seed = next;
  return value;
}

const between = (cat: Cat, range: { min: number; max: number }) =>
  range.min + roll(cat) * (range.max - range.min);

export type CatStage = 'kitten' | 'grown' | 'old';
export const catStage = (age: number): CatStage =>
  age < CAT.ages.grown ? 'kitten' : age < CAT.ages.old ? 'grown' : 'old';

/** Her size as a share of grown at `age`: a kitten a third, full grown by a year. */
export function catGrowth(age: number): number {
  return age < CAT.ages.grown ? 0.3 + (age / CAT.ages.grown) * 0.7 : 1;
}

const pace = (cat: Cat, speed: number) =>
  speed *
  (cat.hurt ? 0.5 : 1) *
  Math.sqrt(cat.look.size * catGrowth(cat.age)) *
  (catStage(cat.age) === 'old' ? 0.7 : 1);

/** A young kitten's mother, if she is about. */
const motherOf = (cat: Cat, world: CatWorld) =>
  cat.age < CAT.ages.weaned
    ? world.cats?.find((o) => o.kin === 'mother')
    : undefined;

/** A mother's kittens about her (still at the breast). */
const kittensOf = (world: CatWorld) =>
  (world.cats ?? []).filter(
    (o) => o.kin === 'kitten' && o.age < CAT.ages.weaned,
  );

/** How high she can jump now: a kitten or an old cat only onto low things. */
const reachUp = (cat: Cat) =>
  catStage(cat.age) === 'grown' && !cat.hurt ? 2.2 : CAT.lowJump;

export const catTrustOf = (cat: Cat, p: { id: string; known: boolean }) =>
  p.known && cat.owned ? 1 : (cat.trust[p.id] ?? 0);

function trusts(cat: Cat, id: string, by: number) {
  cat.trust[id] = Math.min(1, (cat.trust[id] ?? 0) + by);
}

function setPose(cat: Cat, pose: CatPose, clock: number, seconds: number) {
  cat.pose = pose;
  cat.poseStart = clock;
  cat.poseUntil = clock + seconds;
}

function begin(
  cat: Cat,
  activity: CatActivity,
  clock: number,
  seconds: number,
) {
  cat.stuck = 0;
  cat.activity = activity;
  cat.until = clock + seconds;
  cat.target = undefined;
  cat.with = undefined;
  // Something new: it no longer looks at what it was looking at (the new thing sets its own).
  cat.lookAt = undefined;
  // A jump under way keeps its pose till she lands.
  if (!cat.jump) setPose(cat, cat.perch ? 'sit' : 'stand', clock, 0);
}

const inHours = (hour: number, span: { from: number; to: number }) =>
  span.from < span.to
    ? hour >= span.from && hour < span.to
    : hour >= span.from || hour < span.to;

function openNear(world: CatWorld, want: CatSpot, from: CatSpot): CatSpot {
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

function nearestOf<T extends CatSpot>(spots: readonly T[], from: CatSpot) {
  let best: T | undefined;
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

/** Turn toward `target` and speed up toward `want`; true on arrival. */
function moveTo(
  cat: Cat,
  world: CatWorld,
  want: number,
  seconds: number,
  near = 0.12,
  brake = true,
): boolean {
  const target = cat.target;
  if (!target) return true;
  const dx = target.x - cat.x;
  const dz = target.z - cat.z;
  const far = Math.hypot(dx, dz);
  const running = want > CAT.trotFrom;
  if (far < near) {
    cat.target = undefined;
    cat.stuck = 0;
    return true;
  }
  const half = CAT.half * cat.look.size;
  const look = Math.min(far, Math.max(0.5, cat.speed * 0.5));
  const way = steerHeading(
    cat,
    world.open,
    cat.x,
    cat.z,
    Math.atan2(-dz, dx),
    half,
    look,
  );
  if (way === undefined) {
    cat.target = undefined;
    cat.speed = 0;
    return true;
  }
  let turn = way - cat.heading;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const most = (running ? CAT.turn.run : CAT.turn.walk) * seconds;
  cat.heading += Math.max(-most, Math.min(most, turn));
  const facing = Math.max(0.15, Math.cos(turn));
  const goal = brake
    ? Math.min(want * facing, Math.sqrt(2 * CAT.accel.walk * far))
    : want * facing;
  const accel = (running ? CAT.accel.run : CAT.accel.walk) * seconds;
  cat.speed += Math.max(-accel * 2, Math.min(accel, goal - cat.speed));
  const x = cat.x + Math.cos(cat.heading) * cat.speed * seconds;
  const z = cat.z - Math.sin(cat.heading) * cat.speed * seconds;
  const before = { x: cat.x, z: cat.z };
  const fits = (px: number, pz: number) =>
    clearAt(world.open, px, pz, cat.heading, half);
  const trapped = !world.open(cat.x, cat.z);
  if ((trapped && world.open(x, z)) || fits(x, z)) {
    cat.x = x;
    cat.z = z;
  } else if (fits(x, cat.z)) cat.x = x;
  else if (fits(cat.x, z)) cat.z = z;
  else cat.speed *= 0.3;
  const moved = Math.hypot(cat.x - before.x, cat.z - before.z);
  cat.stuck =
    moved < want * seconds * 0.15
      ? cat.stuck + seconds
      : Math.max(0, cat.stuck - seconds);
  return false;
}

function slow(cat: Cat, seconds: number) {
  cat.speed = Math.max(0, cat.speed - CAT.accel.run * seconds);
}

function face(cat: Cat, at: CatSpot, seconds: number, rate = 6) {
  let turn = Math.atan2(-(at.z - cat.z), at.x - cat.x) - cat.heading;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const most = rate * seconds;
  cat.heading += Math.max(-most, Math.min(most, turn));
}

function gaitOf(cat: Cat): CatGait {
  const s = cat.speed / Math.sqrt(cat.look.size);
  return s >= CAT.gallopFrom ? 'gallop' : s >= CAT.trotFrom ? 'trot' : 'walk';
}

/** Jump up onto a perch, or down from one to the ground beside it. */
function leap(
  cat: Cat,
  to: { x: number; z: number; y: number },
  clock: number,
  perch?: string,
): NonNullable<Cat['jump']> {
  const up = to.y > cat.y;
  const length = up
    ? CAT.jumpUp + CAT.perMetre * (to.y - cat.y)
    : CAT.jumpDown + CAT.perMetre * 0.5 * (cat.y - to.y);
  const jump: NonNullable<Cat['jump']> = {
    from: { x: cat.x, z: cat.z, y: cat.y },
    to,
    start: clock,
    length,
    perch,
  };
  cat.jump = jump;
  cat.heading = Math.atan2(-(to.z - cat.z), to.x - cat.x);
  cat.speed = 0;
  setPose(cat, 'jump', clock, length);
  return jump;
}

/** Make for a perch: run to its foot, then up. */
function makeFor(cat: Cat, perch: CatPerch, world: CatWorld) {
  cat.perch = perch.id;
  cat.target = openNear(world, perch.foot, cat);
}

/** Down off her perch to its foot (before she goes anywhere on the ground). */
function getDown(cat: Cat, world: CatWorld): boolean {
  if (!cat.perch || cat.jump) return false;
  const perch = world.high.find((p) => p.id === cat.perch);
  if (!perch || cat.y < 0.05) {
    cat.perch = undefined;
    cat.y = 0;
    return false;
  }
  leap(cat, { x: perch.foot.x, z: perch.foot.z, y: 0 }, world.clock);
  cat.perch = undefined;
  return true;
}

/** Settle somewhere to rest or sleep: a spot on the ground or up on a perch. */
function settle(
  cat: Cat,
  activity: 'rest' | 'sleep' | 'shelter',
  world: CatWorld,
  seconds: number,
  spot?: CatSpot,
) {
  const keep = cat.perch;
  begin(cat, activity, world.clock, seconds);
  // Somewhere high, as often as not, if she can get up there.
  const high = world.high.filter((p) => p.y <= reachUp(cat));
  if (activity !== 'shelter' && !spot && high.length > 0 && roll(cat) < 0.5) {
    if (keep && high.some((p) => p.id === keep)) {
      cat.perch = keep;
      return;
    }
    const perch = high[Math.floor(roll(cat) * high.length)];
    if (perch) {
      makeFor(cat, perch, world);
      return;
    }
  }
  const at = spot ?? world.bed;
  const a = roll(cat) * Math.PI * 2;
  const r = roll(cat) * 0.6;
  cat.target = openNear(
    world,
    { x: at.x + Math.cos(a) * r, z: at.z + Math.sin(a) * r },
    cat,
  );
}

/** A wander leg: somewhere on her ground, slow and unhurried. */
function nextWander(cat: Cat, world: CatWorld): CatSpot {
  const fromHome = Math.hypot(cat.x - world.home.x, cat.z - world.home.z);
  let angle = cat.heading + (roll(cat) - 0.5) * 2.4;
  if (fromHome > world.range * 0.8)
    angle =
      Math.atan2(-(world.home.z - cat.z), world.home.x - cat.x) +
      (roll(cat) - 0.5);
  const step = between(cat, CAT.wanderStep);
  return openNear(
    world,
    { x: cat.x + Math.cos(angle) * step, z: cat.z - Math.sin(angle) * step },
    cat,
  );
}

/** The next thing to do, when the last is over. */
function choose(cat: Cat, world: CatWorld) {
  const { clock, hour } = world;
  const stage = catStage(cat.age);
  if (world.rain > CAT.shelterAt) {
    const cover = nearestOf(world.cover, cat);
    if (cover) {
      settle(cat, 'shelter', world, 120, cover);
      return;
    }
  }
  // A young kitten: to the breast when hungry, play, a doze up against its mother.
  const mother = motherOf(cat, world);
  if (mother) {
    if (cat.thirst > 0.6) {
      begin(cat, 'suckle', clock, CAT.suckleFor + 30);
      cat.with = mother.id;
      return;
    }
    if (
      cat.tired > 0.6 ||
      mother.activity === 'nurse' ||
      mother.activity === 'sleep'
    ) {
      settle(cat, 'sleep', world, 60 + roll(cat) * 90, mother);
      return;
    }
    begin(cat, 'play', clock, 10 + roll(cat) * 20);
    return;
  }
  // Thirsty: to the water, crouched at its edge to lap.
  const water = nearestOf(world.water ?? [], cat);
  if (water && cat.parched > CAT.drink.from && !cat.perch) {
    begin(cat, 'drink', clock, between(cat, CAT.drink.for) + 30);
    cat.target = openNear(world, water, cat);
    cat.lookAt = { x: water.x, z: water.z };
    return;
  }
  const night = inHours(hour, CAT.night);
  if ((night && roll(cat) < 0.8) || cat.tired > 0.85) {
    settle(
      cat,
      'sleep',
      world,
      night ? 900 + roll(cat) * 900 : 300 + roll(cat) * 900,
    );
    return;
  }
  if (
    (inHours(hour, CAT.midday) && roll(cat) < 0.8) ||
    cat.tired > 0.55 ||
    roll(cat) < 0.15
  ) {
    const shade = inHours(hour, CAT.midday)
      ? nearestOf(world.shade, cat)
      : undefined;
    settle(cat, 'rest', world, 120 + roll(cat) * 600, shade);
    return;
  }
  // Not one wash straight after another.
  if (roll(cat) < CAT.groom && cat.activity !== 'groom') {
    begin(cat, 'groom', clock, between(cat, CAT.groomFor));
    cat.side = roll(cat) < 0.5 ? 1 : -1;
    return;
  }
  if (stage === 'kitten' && roll(cat) < CAT.play) {
    begin(cat, 'play', clock, 10 + roll(cat) * 20);
    return;
  }
  const hunting = inHours(hour, CAT.dawn) || inHours(hour, CAT.dusk) || night;
  if (
    hunting &&
    stage !== 'kitten' &&
    roll(cat) < CAT.hunt * cat.keenness &&
    !cat.perch
  ) {
    begin(cat, 'mouse', clock, between(cat, CAT.wait) + 10);
    // A likely spot at the grass's edge a few metres off.
    cat.target = nextWander(cat, world);
    return;
  }
  // Her person standing about nearby: she comes and sits by them.
  const friend = world.people.find(
    (p) =>
      catTrustOf(cat, p) >= CAT.friend &&
      Math.hypot(p.vx, p.vz) < 0.15 &&
      Math.hypot(p.x - cat.x, p.z - cat.z) < 8,
  );
  if (friend && !cat.perch && roll(cat) < 0.5) {
    begin(cat, 'company', clock, 30 + roll(cat) * 60);
    cat.with = friend.id;
    return;
  }
  if (roll(cat) < CAT.sit) {
    begin(cat, 'watch', clock, 15 + roll(cat) * 45);
    return;
  }
  begin(cat, 'wander', clock, 20 + roll(cat) * 40);
}

/** Step the cat `seconds` on, changed in place. */
export function stepCat(cat: Cat, world: CatWorld, seconds: number): void {
  const { clock, hour } = world;
  cat.calls.length = 0;
  cat.bites.length = 0;
  cat.caught.length = 0;
  if (cat.hurt && clock > cat.hurtUntil) cat.hurt = false;
  const stage = catStage(cat.age);
  const sleeping = cat.activity === 'sleep';
  cat.tired = Math.max(
    0,
    Math.min(
      1,
      cat.tired +
        (sleeping || (cat.activity === 'rest' && cat.pose === 'curl')
          ? -seconds / CAT.asleep
          : (seconds / CAT.awake) * (stage === 'grown' ? 1 : 1.6)),
    ),
  );
  cat.hunger = Math.min(1, cat.hunger + seconds / CAT.hungerSeconds);
  if (stage !== 'kitten' || cat.age > 0.08)
    cat.parched = Math.min(
      1,
      cat.parched +
        (seconds / CAT.drink.fill) *
          (inHours(hour, CAT.midday) ? CAT.drink.heat : 1),
    );
  const mood = cat.mood;

  // In the air: the jump carries her; nothing else this step.
  if (cat.jump) {
    const j = cat.jump;
    const t = Math.min(1, (clock - j.start) / j.length);
    cat.x = j.from.x + (j.to.x - j.from.x) * t;
    cat.z = j.from.z + (j.to.z - j.from.z) * t;
    const arc = j.apex ?? Math.max(0.15, Math.abs(j.to.y - j.from.y) * 0.25);
    cat.y = j.from.y + (j.to.y - j.from.y) * t + Math.sin(Math.PI * t) * arc;
    if (t >= 1) {
      cat.y = j.to.y;
      cat.perch = j.perch;
      cat.jump = undefined;
      setPose(cat, cat.perch ? 'sit' : 'stand', clock, 0.4);
    }
    // At the top of a leap at an insect: a swipe, and perhaps a catch.
    if (
      j.apex !== undefined &&
      cat.activity === 'insect' &&
      t >= 0.5 &&
      cat.with
    ) {
      const bug = (world.insects ?? []).find((b) => b.id === cat.with);
      const paws = cat.y + 0.3 * catGrowth(cat.age);
      if (
        bug &&
        !cat.caught.includes(bug.id) &&
        Math.hypot(bug.x - cat.x, bug.z - cat.z, bug.y - paws) < 0.25
      ) {
        if (roll(cat) < (bug.quick ? CAT.catchDragonfly : CAT.catchButterfly)) {
          cat.caught.push(bug.id);
          cat.with = undefined;
        }
        // One swipe a leap.
        j.swiped = true;
      }
    }
    cat.gait = 'gallop';
    return;
  }
  // A kitten carried by the scruff: limp in its mother's mouth, carried where she goes.
  const carrier = world.cats?.find((o) => o.carrying === cat.id);
  if (carrier) {
    cat.activity = 'carried';
    setPose(cat, 'limp', cat.pose === 'limp' ? cat.poseStart : clock, 0);
    cat.x = carrier.x + Math.cos(carrier.heading) * 0.24;
    cat.z = carrier.z - Math.sin(carrier.heading) * 0.24;
    cat.y = 0.1;
    cat.heading = carrier.heading + Math.PI / 2;
    cat.speed = 0;
    cat.gait = 'walk';
    return;
  }
  if (cat.activity === 'carried') {
    // Set down: a shake of the head and a sit.
    cat.y = 0;
    begin(cat, 'groom', clock, 4);
  }
  if (cat.age < CAT.ages.weaned)
    cat.thirst = Math.min(1, cat.thirst + seconds / CAT.thirstFill);
  const up = cat.perch !== undefined && cat.y > 0.05;

  // Who is about.
  let friend: CatPerson | undefined;
  let stranger: { p: CatPerson; distance: number; closing: number } | undefined;
  for (const p of world.people) {
    const dx = cat.x - p.x;
    const dz = cat.z - p.z;
    const distance = Math.hypot(dx, dz);
    const closing = distance > 1e-6 ? (p.vx * dx + p.vz * dz) / distance : 0;
    if (catTrustOf(cat, p) >= CAT.friend) {
      if (distance < CAT.greetSight) friend = p;
    } else if (!stranger || distance < stranger.distance)
      stranger = { p, distance, closing };
  }
  let dog: { d: CatDog; distance: number; closing: number } | undefined;
  for (const d of world.dogs) {
    const dx = cat.x - d.x;
    const dz = cat.z - d.z;
    const distance = Math.hypot(dx, dz);
    const closing = distance > 1e-6 ? (d.vx * dx + d.vz * dz) / distance : 0;
    if (!dog || distance < dog.distance) dog = { d, distance, closing };
  }
  const deep = sleeping && cat.pose === 'curl';

  // A dog: up out of reach if she can get there, at bay if she cannot.
  const scared =
    dog &&
    !up &&
    (dog.distance < CAT.dogNear ||
      (dog.distance < CAT.dogFear &&
        (dog.d.after || dog.closing > 1) &&
        !(deep && dog.distance > 4)));
  if (dog && scared && cat.activity !== 'flee' && cat.activity !== 'defend') {
    const d = dog.d;
    // The nearest perch she can reach before it, not past it.
    const perch = world.high
      .filter((p) => p.y <= reachUp(cat))
      .map((p) => ({
        p,
        mine: Math.hypot(p.foot.x - cat.x, p.foot.z - cat.z),
        its: Math.hypot(p.foot.x - d.x, p.foot.z - d.z),
      }))
      .filter((each) => each.mine < each.its * 0.9 && each.mine < 10)
      .sort((a, b) => a.mine - b.mine)[0]?.p;
    if (dog.distance < CAT.bay && (!perch || dog.closing > 0.5)) {
      begin(cat, 'defend', clock, 6);
      cat.with = d.id;
      cat.calls.push('hiss');
    } else {
      begin(cat, 'flee', clock, 8);
      cat.with = d.id;
      // Nowhere to get up: under something it cannot get under, if she can get there first.
      const hide = (world.hide ?? [])
        .map((h) => ({
          h,
          mine: Math.hypot(h.x - cat.x, h.z - cat.z),
          its: Math.hypot(h.x - d.x, h.z - d.z),
        }))
        .filter((each) => each.mine < each.its * 0.9 && each.mine < 10)
        .sort((a, b) => a.mine - b.mine)[0]?.h;
      if (perch) makeFor(cat, perch, world);
      else if (hide) cat.target = { x: hide.x, z: hide.z };
      else {
        const away = Math.atan2(cat.z - d.z, cat.x - d.x);
        cat.target = openNear(
          world,
          { x: cat.x + Math.cos(away) * 8, z: cat.z + Math.sin(away) * 8 },
          cat,
        );
      }
    }
  }
  // Up out of reach with a dog below: she watches it, ears back, tail lashing; growls if it is close.
  if (up && dog && dog.distance < 4 && cat.activity !== 'flee') {
    if (cat.activity !== 'perch') begin(cat, 'perch', clock, 20);
    cat.with = dog.d.id;
    cat.lookAt = { x: dog.d.x, z: dog.d.z };
  }

  // A mother hen rushing at her: she gives way (ears back, low), off out of it at a run.
  const hen = world.prey.find(
    (p) => p.charging && Math.hypot(p.x - cat.x, p.z - cat.z) < CAT.henCharge,
  );
  if (
    hen &&
    !up &&
    cat.activity !== 'defend' &&
    !(cat.activity === 'flee' && cat.with === hen.id)
  ) {
    cat.hunted = clock;
    begin(cat, 'flee', clock, 4);
    cat.with = hen.id;
    const away =
      Math.atan2(cat.z - hen.z, cat.x - hen.x) + (roll(cat) - 0.5) * 0.6;
    cat.target = openNear(
      world,
      { x: cat.x + Math.cos(away) * 6, z: cat.z + Math.sin(away) * 6 },
      cat,
    );
  }

  // Someone running at her, or a stranger coming near: she gets out of the way (up, if she can).
  if (
    !up &&
    stranger &&
    cat.activity !== 'flee' &&
    cat.activity !== 'defend' &&
    cat.activity !== 'eat' &&
    ((stranger.closing > CAT.charge && stranger.distance < CAT.fleeWithin) ||
      (stranger.distance <
        CAT.keepOff * (cat.owned ? 1 : CAT.strayWary) * (deep ? 0.5 : 1) &&
        stranger.closing > 0.2 &&
        catTrustOf(cat, stranger.p) < CAT.friend * 0.6))
  ) {
    begin(cat, 'flee', clock, 5);
    cat.with = stranger.p.id;
    const away = Math.atan2(cat.z - stranger.p.z, cat.x - stranger.p.x);
    const far = stranger.closing > CAT.charge ? 7 : 3.5;
    cat.target = openNear(
      world,
      { x: cat.x + Math.cos(away) * far, z: cat.z + Math.sin(away) * far },
      cat,
    );
  }

  // A vehicle coming down on her: she bolts off its line.
  for (const p of world.people) {
    if (p.riding !== 'vehicle' || up || cat.activity === 'flee') continue;
    const dx = cat.x - p.x;
    const dz = cat.z - p.z;
    const distance = Math.hypot(dx, dz);
    const closing = distance > 1e-6 ? (p.vx * dx + p.vz * dz) / distance : 0;
    if (closing > 1 && distance / closing < 2.5 && !deep) {
      begin(cat, 'flee', clock, 3);
      cat.with = p.id;
      const speed = Math.hypot(p.vx, p.vz) || 1;
      // Off to the side of its path she is already on.
      const side = dx * (-p.vz / speed) + dz * (p.vx / speed) >= 0 ? 1 : -1;
      cat.target = openNear(
        world,
        {
          x: cat.x + (-p.vz / speed) * side * 4,
          z: cat.z + (p.vx / speed) * side * 4,
        },
        cat,
      );
    }
  }

  const calm =
    cat.activity !== 'flee' &&
    cat.activity !== 'defend' &&
    cat.activity !== 'eat' &&
    cat.activity !== 'petted' &&
    cat.activity !== 'perch' &&
    cat.activity !== 'greet';

  // Her people coming: tail up, over to them, round their legs.
  if (
    friend &&
    calm &&
    !deep &&
    cat.activity !== 'hunt' &&
    clock - (cat.met[friend.id] ?? -Infinity) > CAT.greetAgain
  ) {
    cat.met[friend.id] = clock;
    begin(cat, 'greet', clock, CAT.rub + 8);
    cat.with = friend.id;
    cat.calls.push('meow');
  }

  // Food thrown down: she comes for it if she is at all hungry, a stray only if nobody is standing over it.
  const food = nearestOf(
    world.food.filter((f) => f.bites > 0),
    cat,
  );
  if (
    food &&
    Math.hypot(food.x - cat.x, food.z - cat.z) < CAT.smell &&
    cat.hunger > 0.1 &&
    calm &&
    !deep
  ) {
    const crowded = world.people.some(
      (p) =>
        catTrustOf(cat, p) < CAT.friend * 0.6 &&
        Math.hypot(p.x - food.x, p.z - food.z) <
          CAT.keepOff * (cat.owned ? 0.6 : 1.2),
    );
    if (!crowded) {
      begin(cat, 'eat', clock, 60);
      cat.with = food.by;
    }
  }

  // A hand reaching out to stroke her: her people's or someone she trusts, she leans into; anyone else she leaves.
  const petter = world.pet
    ? world.people.find((p) => p.id === world.pet?.by)
    : undefined;
  if (
    petter &&
    cat.activity !== 'petted' &&
    cat.activity !== 'flee' &&
    cat.activity !== 'defend' &&
    Math.hypot(petter.x - cat.x, petter.z - cat.z) < 1.2
  ) {
    if (catTrustOf(cat, petter) >= CAT.friend * 0.6 && clock >= cat.fedUp) {
      begin(cat, 'petted', clock, 600);
      cat.with = petter.id;
      cat.patience = between(cat, CAT.patience) * (deep ? 0.5 : 1);
    } else if (!up) {
      begin(cat, 'flee', clock, 4);
      cat.with = petter.id;
      const away = Math.atan2(cat.z - petter.z, cat.x - petter.x);
      cat.target = openNear(
        world,
        { x: cat.x + Math.cos(away) * 4, z: cat.z + Math.sin(away) * 4 },
        cat,
      );
    }
  }

  // A chick away from its mother, and her keen and not long since hunting: she goes after it.
  if (
    (calm || cat.activity === 'mouse') &&
    !up &&
    !deep &&
    cat.activity !== 'hunt' &&
    stage !== 'kitten' &&
    clock - cat.hunted > CAT.huntRest &&
    cat.tired < 0.8
  ) {
    const chick = world.prey
      .filter(
        (p) =>
          p.small &&
          !p.safe &&
          Math.hypot(p.x - cat.x, p.z - cat.z) < CAT.preySight &&
          !world.prey.some(
            (g) => g.guard && Math.hypot(g.x - p.x, g.z - p.z) < CAT.guardNear,
          ),
      )
      .sort(
        (a, b) =>
          Math.hypot(a.x - cat.x, a.z - cat.z) -
          Math.hypot(b.x - cat.x, b.z - cat.z),
      )[0];
    if (chick && roll(cat) < seconds * cat.keenness * 0.5) {
      begin(cat, 'hunt', clock, CAT.huntFor);
      cat.with = chick.id;
      setPose(cat, 'crouch', clock, 0);
    }
  }

  // A mother: down to nurse a kitten come to suckle; off to fetch one strayed too far.
  const litter = kittensOf(world);
  if (litter.length > 0 && !up && cat.age >= CAT.ages.grown) {
    const nest = cat.nest ?? { x: world.bed.x, z: world.bed.z };
    cat.nest = nest;
    const calmMother =
      cat.activity !== 'flee' &&
      cat.activity !== 'defend' &&
      cat.activity !== 'carry' &&
      cat.activity !== 'nurse';
    const hungry = litter.find((k) => k.activity === 'suckle');
    const strayed = litter.find(
      (k) =>
        k.activity !== 'carried' &&
        Math.hypot(k.x - cat.x, k.z - cat.z) > CAT.leash &&
        Math.hypot(k.x - nest.x, k.z - nest.z) > CAT.leash,
    );
    if (calmMother && strayed && clock - cat.fetched > CAT.fetchAgain) {
      cat.fetched = clock;
      begin(cat, 'carry', clock, 40);
      cat.with = strayed.id;
    } else if (calmMother && hungry) {
      begin(cat, 'nurse', clock, 90 + roll(cat) * 60);
      cat.with = hungry.id;
    }
  }

  // A butterfly or dragonfly low about her: she goes after it.
  if (
    calm &&
    !up &&
    !deep &&
    cat.activity !== 'hunt' &&
    cat.activity !== 'insect' &&
    cat.tired < 0.75 &&
    clock - cat.played > CAT.insectRest
  ) {
    const bug = (world.insects ?? []).find(
      (b) =>
        b.y < CAT.insectHigh &&
        Math.hypot(b.x - cat.x, b.z - cat.z) < CAT.insectSight,
    );
    const chance =
      CAT.insectChance[stage] * (stage === 'grown' ? cat.keenness : 1);
    if (bug && roll(cat) < seconds * chance) {
      begin(cat, 'insect', clock, CAT.insectFor);
      cat.with = bug.id;
      cat.played = clock;
    }
  }

  // Another grown cat near: one of her house gets a cheek rubbed along hers; a stranger a stand-off, ears turned out,
  // tail lashing, staring, till one of them looks away and walks off slowly.
  if (
    stage === 'grown' &&
    !cat.perch &&
    cat.activity !== 'standoff' &&
    cat.activity !== 'flee' &&
    cat.activity !== 'sleep' &&
    clock - cat.metCat > CAT.cats.again
  ) {
    for (const o of world.cats ?? []) {
      if (o.age < CAT.ages.grown) continue;
      const d = Math.hypot(o.x - cat.x, o.z - cat.z);
      if (o.kin === 'stranger' && d < CAT.cats.standoff) {
        begin(cat, 'standoff', clock, between(cat, CAT.cats.standFor));
        cat.with = o.id;
        cat.metCat = clock;
        break;
      }
      if (o.kin !== 'stranger' && o.kin !== 'kitten' && d < CAT.cats.rub) {
        begin(cat, 'rub', clock, 2.5);
        cat.with = o.id;
        cat.metCat = clock;
        break;
      }
    }
  }

  const ownEnd =
    cat.activity === 'standoff' ||
    cat.activity === 'nurse' ||
    cat.activity === 'suckle' ||
    cat.activity === 'carry' ||
    cat.activity === 'insect' ||
    cat.activity === 'flee' ||
    cat.activity === 'defend' ||
    cat.activity === 'petted' ||
    cat.activity === 'hunt' ||
    cat.activity === 'eat' ||
    cat.activity === 'greet' ||
    cat.activity === 'perch';
  if (!ownEnd && clock >= cat.until) {
    const wasAsleep = cat.activity === 'sleep' || cat.activity === 'rest';
    const wasWet = cat.activity === 'shelter';
    choose(cat, world);
    // Up from sleep she stretches; after the rain she grooms herself dry.
    if (wasWet && world.rain <= CAT.shelterAt) {
      begin(cat, 'groom', clock, between(cat, CAT.groomFor));
    } else if (
      wasAsleep &&
      cat.activity !== 'sleep' &&
      cat.activity !== 'rest'
    ) {
      setPose(cat, 'stretch', clock, 1.6);
      cat.yawnAt = clock;
      // Often then her claws: to a trunk near by, stretched up it, pulling down.
      const trunk = world.high
        .map((h) => h.foot)
        .find((f) => Math.hypot(f.x - cat.x, f.z - cat.z) < CAT.claw.near);
      if (trunk && !cat.perch && roll(cat) < CAT.claw.chance) {
        begin(cat, 'claw', clock, between(cat, CAT.claw.for) + 10);
        cat.target = openNear(world, trunk, cat);
        cat.lookAt = { x: trunk.x, z: trunk.z };
      }
    }
  }

  if (cat.activity !== 'insect' && cat.activity !== 'company')
    cat.lookY = undefined;
  // Mood, by default; each activity sets its own.
  mood.tail = 0.55;
  mood.lash = 0;
  mood.puff = Math.max(0, mood.puff - seconds * 0.4);
  mood.ears = 0.6;
  mood.eyes = 0;
  const yawning = clock - cat.yawnAt;
  mood.yawn =
    yawning >= 0 && yawning < 1.3 ? Math.sin((Math.PI * yawning) / 1.3) : 0;

  // Leaving a perch for anything done on the ground.
  const onGround =
    cat.activity === 'wander' ||
    cat.activity === 'mouse' ||
    cat.activity === 'hunt' ||
    cat.activity === 'eat' ||
    cat.activity === 'greet' ||
    cat.activity === 'play' ||
    cat.activity === 'shelter' ||
    (cat.activity === 'flee' && !cat.perch);
  if (up && onGround) {
    getDown(cat, world);
    return;
  }

  switch (cat.activity) {
    case 'wander': {
      if (cat.pose === 'stretch' && clock < cat.poseUntil) {
        slow(cat, seconds);
        break;
      }
      if (cat.target) {
        if (
          moveTo(cat, world, pace(cat, CAT.speed.walk), seconds) ||
          cat.stuck > CAT.stuckFor
        ) {
          cat.target = undefined;
          // A pause: standing, or sat down to look about.
          setPose(
            cat,
            roll(cat) < 0.3 ? 'sit' : 'stand',
            clock,
            1 + roll(cat) * 4,
          );
        } else
          setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        mood.tail = 0.65;
      } else {
        slow(cat, seconds);
        if (clock >= cat.poseUntil) cat.target = nextWander(cat, world);
      }
      break;
    }
    case 'watch': {
      // Sat up, tail wrapped round her feet, looking about; at a stranger, ears turned to them.
      slow(cat, seconds);
      setPose(
        cat,
        up ? 'loaf' : 'sit',
        cat.pose === 'sit' || cat.pose === 'loaf' ? cat.poseStart : clock,
        0,
      );
      if (stranger && stranger.distance < 10)
        cat.lookAt = { x: stranger.p.x, z: stranger.p.z };
      else if (clock >= cat.poseUntil) {
        const a = cat.heading + (roll(cat) - 0.5) * 2.5;
        cat.lookAt = { x: cat.x + Math.cos(a) * 5, z: cat.z - Math.sin(a) * 5 };
        cat.poseUntil = clock + 2 + roll(cat) * 5;
      }
      mood.ears = 0.8;
      mood.tail = 0.3;
      break;
    }
    case 'rest':
    case 'sleep':
    case 'shelter': {
      // Getting there: to the spot, or up onto her perch.
      if (cat.perch && !up) {
        const perch = world.high.find((p) => p.id === cat.perch);
        if (!perch) {
          cat.perch = undefined;
          break;
        }
        if (!cat.target) cat.target = openNear(world, perch.foot, cat);
        const arrived = moveTo(
          cat,
          world,
          pace(cat, CAT.speed.walk),
          seconds,
          0.2,
        );
        setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        if (arrived || cat.stuck > CAT.stuckFor) {
          cat.target = undefined;
          leap(cat, perch, clock, perch.id);
        }
        break;
      }
      if (cat.target && !up) {
        if (
          moveTo(cat, world, pace(cat, CAT.speed.walk), seconds) ||
          cat.stuck > CAT.stuckFor
        ) {
          cat.target = undefined;
          setPose(cat, 'loaf', clock, 0);
        } else
          setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        break;
      }
      slow(cat, seconds);
      // Loafed (paws tucked under) at first; curled up nose to tail once asleep; sprawled on her side in the heat.
      const hot = inHours(hour, CAT.midday) && world.rain < 0.1 && !up;
      const asleep = cat.activity === 'sleep' || cat.tired > 0.7;
      const settled = clock - cat.poseStart > 20;
      if (cat.pose !== 'loaf' && cat.pose !== 'curl' && cat.pose !== 'sprawl')
        setPose(cat, 'loaf', clock, 0);
      if (asleep && settled && cat.pose === 'loaf')
        setPose(cat, hot && roll(cat) < 0.5 ? 'sprawl' : 'curl', clock, 0);
      mood.eyes =
        cat.pose === 'loaf' ? (cat.activity === 'shelter' ? 0.2 : 0.6) : 1;
      mood.ears = 0.5;
      mood.tail = 0.4;
      if (cat.activity === 'shelter' && world.rain <= CAT.shelterAt * 0.5)
        cat.until = Math.min(cat.until, clock);
      break;
    }
    case 'groom': {
      // Sat: a forepaw licked and wiped over her face and ears, then a flank, a hind leg.
      slow(cat, seconds);
      setPose(cat, 'groom', cat.pose === 'groom' ? cat.poseStart : clock, 0);
      // Turn of grooming (`groomPart`): a forepaw licked and wiped over her face; a flank, then the other; a hind leg
      // held up in the air while she licks its inside.
      cat.side = catGroomSide(cat.poseStart, clock);
      mood.eyes = 0.4;
      mood.ears = 0.5;
      break;
    }
    case 'mouse': {
      // To a likely spot, then still over it, crouched, for minutes; the wiggle; the pounce.
      mood.ears = 1;
      mood.tail = 0.25;
      if (cat.target) {
        if (
          moveTo(cat, world, pace(cat, CAT.speed.walk), seconds) ||
          cat.stuck > CAT.stuckFor
        ) {
          cat.target = undefined;
          const a = roll(cat) * Math.PI * 2;
          cat.lookAt = {
            x: cat.x + Math.cos(a) * 0.9,
            z: cat.z + Math.sin(a) * 0.9,
          };
          setPose(cat, 'crouch', clock, cat.until - clock - 3);
        } else
          setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        break;
      }
      slow(cat, seconds);
      if (cat.lookAt) face(cat, cat.lookAt, seconds, 3);
      if (cat.pose === 'crouch' && clock >= cat.poseUntil) {
        setPose(cat, 'wiggle', clock, between(cat, CAT.wiggle));
      } else if (cat.pose === 'wiggle') {
        mood.lash = 0.3;
        if (clock >= cat.poseUntil)
          setPose(cat, 'pounce', clock, CAT.pounceTime);
      } else if (cat.pose === 'pounce') {
        cat.speed = 2;
        if (clock >= cat.poseUntil) {
          cat.hunted = clock;
          if (roll(cat) < CAT.mouseCatch) {
            // Something small caught in the grass: eaten there.
            begin(cat, 'eat', clock, 12);
            cat.hunger = Math.max(0, cat.hunger - 0.3);
            setPose(cat, 'eat', clock, 12);
          } else begin(cat, 'groom', clock, between(cat, CAT.groomFor) * 0.5);
        }
      }
      break;
    }
    case 'hunt': {
      const chick = world.prey.find((p) => p.id === cat.with);
      const guard =
        chick &&
        world.prey.find(
          (g) =>
            g.guard && Math.hypot(g.x - cat.x, g.z - cat.z) < CAT.guardNear,
        );
      if (
        !chick ||
        chick.safe ||
        clock >= cat.until ||
        cat.stuck > CAT.stuckFor * 2
      ) {
        cat.hunted = clock;
        begin(cat, 'wander', clock, 20);
        break;
      }
      if (guard) {
        // The mother hen coming at her: she gives it up and slinks off.
        cat.hunted = clock;
        begin(cat, 'flee', clock, 3);
        cat.with = guard.id;
        const away = Math.atan2(cat.z - guard.z, cat.x - guard.x);
        cat.target = openNear(
          world,
          { x: cat.x + Math.cos(away) * 3, z: cat.z + Math.sin(away) * 3 },
          cat,
        );
        break;
      }
      const far = Math.hypot(chick.x - cat.x, chick.z - cat.z);
      cat.lookAt = { x: chick.x, z: chick.z };
      mood.ears = 1;
      mood.tail = 0.2;
      if (cat.pose === 'pounce') {
        cat.target = { x: chick.x, z: chick.z };
        moveTo(
          cat,
          world,
          CAT.pounceReach / CAT.pounceTime,
          seconds,
          0.05,
          false,
        );
        if (clock >= cat.poseUntil) {
          cat.hunted = clock;
          if (far < 0.35 && roll(cat) < CAT.catchChance) {
            cat.caught.push(chick.id);
            begin(cat, 'eat', clock, 20);
            setPose(cat, 'eat', clock, 20);
            cat.hunger = Math.max(0, cat.hunger - 0.4);
          } else {
            // Missed: a rush after it, then she gives up.
            cat.until = Math.min(cat.until, clock + 2);
            setPose(cat, 'move', clock, 0);
          }
        }
        break;
      }
      if (cat.pose === 'wiggle') {
        slow(cat, seconds);
        face(cat, chick, seconds, 4);
        mood.lash = 0.4;
        if (clock >= cat.poseUntil)
          setPose(cat, 'pounce', clock, CAT.pounceTime);
        break;
      }
      if (cat.pose === 'move') {
        // After a miss: a short rush.
        cat.target = { x: chick.x, z: chick.z };
        moveTo(cat, world, pace(cat, CAT.speed.gallop), seconds, 0.2, false);
        break;
      }
      // The stalk: belly-low, a slow creep, freezing whenever the chick is running about.
      cat.target = { x: chick.x, z: chick.z };
      if (chick.running) slow(cat, seconds * 3);
      else moveTo(cat, world, pace(cat, CAT.speed.stalk), seconds, 0.3);
      setPose(cat, 'crouch', cat.pose === 'crouch' ? cat.poseStart : clock, 0);
      if (far < CAT.pounceAt)
        setPose(cat, 'wiggle', clock, between(cat, CAT.wiggle));
      break;
    }
    case 'drink': {
      // Crouched at the water, lapping, the tongue curling quick and neat, a glance up now and then.
      const bowl = cat.lookAt;
      if (!bowl) {
        begin(cat, 'wander', clock, 20);
        break;
      }
      const far = Math.hypot(bowl.x - cat.x, bowl.z - cat.z);
      if (far > CAT.half * cat.look.size + 0.12 && cat.pose !== 'lap') {
        cat.target = { x: bowl.x, z: bowl.z };
        moveTo(
          cat,
          world,
          pace(cat, CAT.speed.walk),
          seconds,
          CAT.half * cat.look.size + 0.08,
        );
        setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        break;
      }
      cat.target = undefined;
      slow(cat, seconds);
      face(cat, bowl, seconds);
      if (cat.pose !== 'lap') {
        setPose(cat, 'lap', clock, Infinity);
        cat.until = clock + between(cat, CAT.drink.for);
      }
      cat.parched = Math.max(0, cat.parched - seconds / 10);
      if (cat.parched <= 0.05) cat.until = Math.min(cat.until, clock);
      break;
    }
    case 'standoff': {
      // Facing the stranger side-on, ears turned out, tail lashing, a low growl; the smaller looks away first and
      // walks off, slow, not running.
      const o = world.cats?.find((each) => each.id === cat.with);
      if (!o) {
        begin(cat, 'wander', clock, 20);
        break;
      }
      cat.lookAt = { x: o.x, z: o.z };
      mood.ears = 0.15;
      mood.lash = 0.7;
      mood.puff = Math.max(mood.puff, 0.3);
      mood.tail = 0.35;
      if (cat.target) {
        moveTo(cat, world, pace(cat, CAT.speed.walk), seconds, 0.2);
        setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        if (!cat.target || clock >= cat.until) begin(cat, 'wander', clock, 20);
        break;
      }
      slow(cat, seconds);
      face(cat, o, seconds);
      if (cat.pose !== 'crouch') setPose(cat, 'crouch', clock, 0);
      if (roll(cat) < seconds * 0.3) cat.calls.push('growl');
      if (clock >= cat.until) {
        // The smaller gives way (the same size: the one whose name sorts first, so only one does).
        const smaller =
          cat.look.size < o.size || (cat.look.size === o.size && cat.id < o.id);
        if (smaller) {
          const away = Math.atan2(cat.z - o.z, cat.x - o.x);
          cat.target = openNear(
            world,
            { x: cat.x + Math.cos(away) * 4, z: cat.z + Math.sin(away) * 4 },
            cat,
          );
          cat.until = clock + 8;
        } else begin(cat, 'wander', clock, 20);
      }
      break;
    }
    case 'rub': {
      // Her cheek and flank drawn along the other's, tail up and curling over its back.
      const o = world.cats?.find((each) => each.id === cat.with);
      if (!o || clock >= cat.until) {
        begin(cat, 'wander', clock, 20);
        break;
      }
      slow(cat, seconds);
      face(cat, o, seconds);
      if (cat.pose !== 'rub') setPose(cat, 'rub', clock, Infinity);
      mood.tail = 1;
      mood.ears = 0.6;
      mood.eyes = 0.4;
      break;
    }
    case 'claw': {
      // At the trunk: stretched up it, forepaws high, pulling down hard with one paw then the other.
      if (cat.target) {
        if (
          moveTo(cat, world, pace(cat, CAT.speed.walk), seconds, 0.2) ||
          cat.stuck > CAT.stuckFor
        ) {
          cat.target = undefined;
          cat.until = clock + between(cat, CAT.claw.for);
        } else
          setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        break;
      }
      slow(cat, seconds);
      if (cat.lookAt) face(cat, cat.lookAt, seconds);
      if (cat.pose !== 'claw') setPose(cat, 'claw', clock, Infinity);
      mood.ears = 0.6;
      if (clock >= cat.until) begin(cat, 'wander', clock, 20);
      break;
    }
    case 'eat': {
      const meal = cat.pose === 'eat' && !food ? undefined : food;
      if (cat.pose === 'eat' && !meal) {
        // A catch eaten where it was caught.
        slow(cat, seconds);
        if (clock >= cat.poseUntil)
          begin(cat, 'groom', clock, between(cat, CAT.groomFor));
        break;
      }
      if (!meal) {
        begin(cat, 'groom', clock, between(cat, CAT.groomFor));
        break;
      }
      const far = Math.hypot(meal.x - cat.x, meal.z - cat.z);
      if (far > 0.25) {
        cat.target = { x: meal.x, z: meal.z };
        moveTo(
          cat,
          world,
          pace(cat, far > 3 ? CAT.speed.trot : CAT.speed.walk),
          seconds,
          0.2,
        );
        setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        mood.tail = 0.8;
        break;
      }
      slow(cat, seconds);
      face(cat, meal, seconds);
      if (cat.pose !== 'eat') setPose(cat, 'eat', clock, 3);
      if (clock >= cat.poseUntil) {
        meal.bites -= 1;
        cat.hunger = Math.max(0, cat.hunger - 0.15);
        trusts(cat, meal.by, CAT.perBite);
        setPose(cat, 'eat', clock, 3);
        if (meal.bites <= 0 || cat.hunger <= 0)
          begin(cat, 'groom', clock, between(cat, CAT.groomFor));
      }
      break;
    }
    case 'flee': {
      // Flat out, ears back; up onto her perch when she gets to it.
      mood.ears = 0.15;
      mood.tail = 0.4;
      const fromDog = world.dogs.some((d) => d.id === cat.with);
      const fromVehicle = world.people.some(
        (p) => p.id === cat.with && p.riding === 'vehicle',
      );
      const fromHen = world.prey.some((p) => p.id === cat.with && p.charging);
      if (fromHen) mood.ears = 0.2;
      if (fromDog) mood.puff = Math.max(mood.puff, 0.6);
      const perch = cat.perch
        ? world.high.find((p) => p.id === cat.perch)
        : undefined;
      const speed =
        fromDog || fromVehicle || fromHen
          ? CAT.speed.gallop
          : CAT.speed.trot * 1.4;
      const arrived =
        !cat.target ||
        moveTo(
          cat,
          world,
          pace(cat, speed),
          seconds,
          perch ? 0.3 : 0.2,
          !perch,
        );
      setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
      // Overtaken, or cornered, with the dog on her: she turns at bay.
      const chaser = world.dogs.find((d) => d.id === cat.with);
      if (
        chaser &&
        Math.hypot(chaser.x - cat.x, chaser.z - cat.z) < CAT.bay * 0.7 &&
        (!perch || cat.stuck > 0.4)
      ) {
        begin(cat, 'defend', clock, 6);
        cat.with = chaser.id;
        cat.calls.push('hiss');
        break;
      }
      if (perch && (arrived || cat.stuck > 0.5)) {
        const from = cat.with;
        leap(cat, perch, clock, perch.id);
        begin(cat, 'perch', clock, 30);
        cat.with = from;
        break;
      }
      if (arrived || cat.stuck > CAT.stuckFor || clock >= cat.until) {
        // Safe: a look back, then on with things.
        begin(cat, 'watch', clock, 8 + roll(cat) * 10);
      }
      break;
    }
    case 'perch': {
      // Up out of reach, watching what sent her up; then she settles there.
      slow(cat, seconds);
      setPose(cat, 'loaf', cat.pose === 'loaf' ? cat.poseStart : clock, 0);
      const d = world.dogs.find((each) => each.id === cat.with);
      if (d && Math.hypot(d.x - cat.x, d.z - cat.z) < 5) {
        cat.lookAt = { x: d.x, z: d.z };
        mood.ears = 0.2;
        mood.lash = 0.6;
        mood.tail = 0.4;
        mood.puff = Math.max(mood.puff, 0.3);
        cat.until = Math.max(cat.until, clock + 20);
        if (
          Math.hypot(d.x - cat.x, d.z - cat.z) < 2.2 &&
          roll(cat) < seconds * 0.5
        )
          cat.calls.push('growl');
      }
      if (clock >= cat.until) settle(cat, 'rest', world, 120 + roll(cat) * 300);
      break;
    }
    case 'defend': {
      // At bay: side-on to it, arched, fur up, ears flat, hissing; a swat if it comes within reach.
      const d =
        world.dogs.find((each) => each.id === cat.with) ??
        world.people.find((each) => each.id === cat.with);
      slow(cat, seconds * 2);
      if (!d) {
        begin(cat, 'watch', clock, 5);
        break;
      }
      const far = Math.hypot(d.x - cat.x, d.z - cat.z);
      cat.lookAt = { x: d.x, z: d.z };
      // Side-on: her flank to it, head turned to it.
      const toward = Math.atan2(-(d.z - cat.z), d.x - cat.x);
      let turn = toward + cat.side * (Math.PI / 2) - cat.heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      cat.heading += Math.max(-4 * seconds, Math.min(4 * seconds, turn));
      mood.puff = 1;
      mood.ears = 0;
      mood.tail = 0.6;
      mood.lash = 0.8;
      if (cat.pose === 'swat' && clock < cat.poseUntil) break;
      setPose(cat, 'arch', cat.pose === 'arch' ? cat.poseStart : clock, 0);
      if (roll(cat) < seconds * 0.8)
        cat.calls.push(roll(cat) < 0.6 ? 'hiss' : 'growl');
      if (far < CAT.swat) {
        setPose(cat, 'swat', clock, 0.25);
        cat.calls.push('swat');
        cat.bites.push(d.id);
      }
      // It has backed off: she makes her escape (up, if there is somewhere).
      if (far > 3 || clock >= cat.until) {
        const perch = nearestOf(
          world.high.filter((p) => p.y <= reachUp(cat)),
          cat,
        );
        begin(cat, 'flee', clock, 6);
        cat.with = d.id;
        if (perch && Math.hypot(perch.foot.x - cat.x, perch.foot.z - cat.z) < 8)
          makeFor(cat, perch, world);
        else {
          const away = Math.atan2(cat.z - d.z, cat.x - d.x);
          cat.target = openNear(
            world,
            { x: cat.x + Math.cos(away) * 6, z: cat.z + Math.sin(away) * 6 },
            cat,
          );
        }
      }
      break;
    }
    case 'greet': {
      const p = world.people.find((each) => each.id === cat.with);
      mood.tail = 1;
      mood.ears = 0.8;
      if (!p) {
        begin(cat, 'wander', clock, 10);
        break;
      }
      const far = Math.hypot(p.x - cat.x, p.z - cat.z);
      if (far > 0.45 && cat.pose !== 'rub') {
        cat.target = { x: p.x, z: p.z };
        moveTo(
          cat,
          world,
          pace(cat, far > 3 ? CAT.speed.trot : CAT.speed.walk),
          seconds,
          0.4,
        );
        setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        if (far > CAT.greetSight * 1.5) begin(cat, 'wander', clock, 10);
        break;
      }
      // Winding round the legs: a slow circle round them, her flank and cheek pressed against them.
      if (cat.pose !== 'rub') {
        setPose(cat, 'rub', clock, CAT.rub);
        cat.side = roll(cat) < 0.5 ? 1 : -1;
        cat.calls.push('purr');
      }
      const a = Math.atan2(cat.z - p.z, cat.x - p.x) + cat.side * seconds * 1.2;
      cat.target = { x: p.x + Math.cos(a) * 0.32, z: p.z + Math.sin(a) * 0.32 };
      moveTo(cat, world, pace(cat, CAT.speed.walk * 0.5), seconds, 0.02, false);
      if (clock >= cat.poseUntil) {
        // Greeted: she settles by them.
        begin(cat, 'company', clock, 30 + roll(cat) * 60);
        cat.with = p.id;
      }
      break;
    }
    case 'petted': {
      const p = world.people.find((each) => each.id === cat.with);
      slow(cat, seconds);
      if (!p || !world.pet || world.pet.by !== p.id) {
        // Let go: a wash where she was touched.
        begin(cat, 'groom', clock, between(cat, CAT.groomFor) * 0.5);
        break;
      }
      face(cat, p, seconds, 2);
      cat.lookAt = { x: p.x, z: p.z };
      trusts(cat, p.id, CAT.perPet * seconds);
      cat.patience -= seconds;
      if (
        cat.pose !== 'sit' &&
        cat.pose !== 'loaf' &&
        cat.pose !== 'swat' &&
        cat.pose !== 'lick'
      )
        setPose(cat, up ? 'loaf' : 'sit', clock, 0);
      if (cat.patience > CAT.warning) {
        // Purring, eyes half shut, leaning into the hand; now and then a lick at it.
        if (cat.pose !== 'lick' && roll(cat) < seconds * 0.12)
          setPose(cat, 'lick', clock, 1.2);
        if (cat.pose === 'lick' && clock >= cat.poseUntil)
          setPose(cat, up ? 'loaf' : 'sit', clock, 0);
        mood.eyes = 0.6;
        mood.ears = 0.6;
        mood.tail = 0.8;
        if (roll(cat) < seconds * 0.4) cat.calls.push('purr');
      } else if (cat.patience > 0) {
        // Had enough: the tail lashing, ears turning back, the skin twitching.
        mood.lash = 1 - cat.patience / CAT.warning;
        mood.ears = 0.3;
        mood.tail = 0.45;
      } else if (cat.pose !== 'swat') {
        // A swat at the hand (a nip, often), and she walks off.
        setPose(cat, 'swat', clock, 0.3);
        cat.calls.push('swat');
        cat.bites.push(p.id);
        cat.fedUp = clock + 90;
      } else if (clock >= cat.poseUntil) {
        begin(cat, 'wander', clock, 15);
        const away = Math.atan2(cat.z - p.z, cat.x - p.x);
        cat.target = openNear(
          world,
          { x: cat.x + Math.cos(away) * 2.5, z: cat.z + Math.sin(away) * 2.5 },
          cat,
        );
      }
      break;
    }
    case 'nurse': {
      // On her side, her kittens at her belly; she licks them, purring, the tail tip twitching for them to chase.
      slow(cat, seconds);
      if (cat.pose !== 'sprawl') setPose(cat, 'sprawl', clock, 0);
      mood.eyes = 0.6;
      mood.lash = 0.3;
      const sucking = litter.filter((k) => k.activity === 'suckle');
      const k = sucking[Math.floor(clock / 4) % Math.max(1, sucking.length)];
      if (k) cat.lookAt = { x: k.x, z: k.z };
      if (roll(cat) < seconds * 0.3) cat.calls.push('purr');
      if (
        (sucking.length === 0 && clock - cat.poseStart > 15) ||
        clock >= cat.until
      )
        begin(cat, 'groom', clock, 20);
      break;
    }
    case 'carry': {
      // To the strayed kitten, pick it up by the scruff, carry it back to the nest, put it down.
      const k = litter.find((each) => each.id === cat.with);
      const nest = cat.nest ?? world.bed;
      if (!k) {
        cat.carrying = undefined;
        begin(cat, 'wander', clock, 10);
        break;
      }
      mood.tail = 0.5;
      if (!cat.carrying) {
        cat.target = { x: k.x, z: k.z };
        const there = moveTo(
          cat,
          world,
          pace(cat, CAT.speed.trot),
          seconds,
          0.22,
        );
        setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        if (there || Math.hypot(k.x - cat.x, k.z - cat.z) < 0.25)
          cat.carrying = k.id;
        if (clock >= cat.until) begin(cat, 'wander', clock, 10);
        break;
      }
      cat.target = nest;
      const home = moveTo(cat, world, pace(cat, CAT.speed.walk), seconds, 0.3);
      setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
      if (home || cat.stuck > CAT.stuckFor) {
        // Set down in front of her: she steps back off it and lies down by it, not on it.
        cat.carrying = undefined;
        const bx = cat.x - Math.cos(cat.heading) * 0.22;
        const bz = cat.z + Math.sin(cat.heading) * 0.22;
        if (world.open(bx, bz)) {
          cat.x = bx;
          cat.z = bz;
        }
        begin(cat, 'rest', clock, 30 + roll(cat) * 60);
        setPose(cat, 'loaf', clock, 0);
      }
      break;
    }
    case 'suckle': {
      // To its mother: at her belly when she lies on her side, kneading with its front paws as it suckles.
      const mother = motherOf(cat, world);
      if (!mother || cat.thirst <= 0.03) {
        begin(cat, 'play', clock, 10);
        break;
      }
      // Its own place along her belly (between her fore and hind legs, where the teats are), by its order in the
      // litter.
      const litterIds = [
        cat.id,
        ...(world.cats ?? [])
          .filter((o) => o.kin === 'kitten')
          .map((o) => o.id),
      ].sort();
      const slot =
        (litterIds.indexOf(cat.id) - (litterIds.length - 1) / 2) * 0.085 - 0.03;
      const h = mother.heading;
      const spot = {
        x: mother.x + Math.cos(h) * slot + Math.sin(h) * 0.16,
        z: mother.z - Math.sin(h) * slot + Math.cos(h) * 0.16,
      };
      const far = Math.hypot(spot.x - cat.x, spot.z - cat.z);
      if (far > 0.06 && cat.pose !== 'knead') {
        cat.target = spot;
        moveTo(cat, world, pace(cat, CAT.speed.walk), seconds, 0.05);
        setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        mood.tail = 0.9;
        if (clock >= cat.until) begin(cat, 'play', clock, 10);
        break;
      }
      slow(cat, seconds);
      if (mother.activity !== 'nurse') {
        // Waiting by her, mewing.
        if (cat.pose !== 'sit') setPose(cat, 'sit', clock, 0);
        if (roll(cat) < seconds * 0.5) cat.calls.push('meow');
        break;
      }
      // Lying against her belly, square on to it, face in.
      cat.x = spot.x;
      cat.z = spot.z;
      let turn = h + Math.PI / 2 - cat.heading;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      cat.heading += Math.max(-4 * seconds, Math.min(4 * seconds, turn));
      if (cat.pose !== 'knead') setPose(cat, 'knead', clock, 0);
      cat.thirst = Math.max(0, cat.thirst - seconds / CAT.suckleFor);
      mood.eyes = 0.7;
      mood.tail = 0.1;
      break;
    }
    case 'company': {
      // Sat by her person, a little to one side, tail round her feet, looking up at them now and then with a slow
      // blink; she gets up if they go.
      const p = world.people.find((each) => each.id === cat.with);
      if (!p || Math.hypot(p.vx, p.vz) > 0.5) {
        begin(cat, 'wander', clock, 10);
        break;
      }
      const side = (cat.seed & 1) === 0 ? 1 : -1;
      const spot = { x: p.x + 0.45 * side, z: p.z + 0.25 };
      const far = Math.hypot(spot.x - cat.x, spot.z - cat.z);
      if (far > 0.15 && cat.pose !== 'sit') {
        cat.target = spot;
        moveTo(cat, world, pace(cat, CAT.speed.walk), seconds, 0.12);
        setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        mood.tail = 0.9;
        break;
      }
      slow(cat, seconds);
      if (cat.pose !== 'sit') setPose(cat, 'sit', clock, 0);
      const glance = Math.sin(clock * 0.5 + cat.seed) > 0.3;
      if (glance) {
        cat.lookAt = { x: p.x, z: p.z };
        cat.lookY = 1.4;
        mood.eyes = Math.sin(clock * 1.7) > 0.6 ? 0.8 : 0.2;
      } else {
        cat.lookAt = undefined;
        cat.lookY = undefined;
      }
      mood.tail = 0.55;
      mood.ears = 0.6;
      break;
    }
    case 'insect': {
      const bug = (world.insects ?? []).find((b) => b.id === cat.with);
      mood.ears = 1;
      mood.tail = 0.6;
      mood.lash = 0.25;
      if (!bug || clock >= cat.until || cat.tired > 0.85) {
        cat.lookY = undefined;
        // A catch is eaten; otherwise she sits and watches it go.
        if (cat.caught.length > 0 || !bug) {
          begin(cat, 'groom', clock, between(cat, CAT.groomFor) * 0.4);
          setPose(cat, 'sit', clock, 2);
        } else begin(cat, 'watch', clock, 6);
        break;
      }
      const far = Math.hypot(bug.x - cat.x, bug.z - cat.z);
      cat.lookAt = { x: bug.x, z: bug.z };
      cat.lookY = bug.y;
      // Watching it, the jaw chattering.
      if (roll(cat) < seconds * 0.4) cat.calls.push('chirp');
      const reach = stage === 'kitten' ? CAT.kittenLeap : CAT.leapHigh;
      if (cat.pose === 'pounce') {
        cat.target = { x: bug.x, z: bug.z };
        moveTo(
          cat,
          world,
          CAT.pounceReach / CAT.pounceTime,
          seconds,
          0.05,
          false,
        );
        if (clock >= cat.poseUntil) {
          if (
            Math.hypot(bug.x - cat.x, bug.z - cat.z, bug.y) < 0.3 &&
            roll(cat) < (bug.quick ? CAT.catchDragonfly : CAT.catchButterfly)
          )
            cat.caught.push(bug.id);
          setPose(cat, 'stand', clock, 0.6);
        }
        break;
      }
      if (cat.pose === 'wiggle') {
        slow(cat, seconds);
        face(cat, bug, seconds, 4);
        if (clock >= cat.poseUntil)
          setPose(cat, 'pounce', clock, CAT.pounceTime);
        break;
      }
      if (bug.settled && bug.y < 0.6) {
        // On a flower: the stalk, the wiggle, the pounce.
        if (far < 0.8) setPose(cat, 'wiggle', clock, between(cat, CAT.wiggle));
        else {
          cat.target = { x: bug.x, z: bug.z };
          moveTo(cat, world, pace(cat, CAT.speed.stalk * 1.5), seconds, 0.3);
          setPose(
            cat,
            'crouch',
            cat.pose === 'crouch' ? cat.poseStart : clock,
            0,
          );
        }
        break;
      }
      if (far < 0.6 && bug.y < reach + 0.35 && clock >= cat.poseUntil) {
        // Fluttering low right by her: up on her hind legs and a leap at it, forepaws swiping.
        const forward = Math.atan2(-(bug.z - cat.z), bug.x - cat.x);
        cat.heading = forward;
        const jump = leap(
          cat,
          {
            x: cat.x + (bug.x - cat.x) * 0.6,
            z: cat.z + (bug.z - cat.z) * 0.6,
            y: 0,
          },
          clock,
        );
        jump.apex = Math.min(reach, Math.max(0.2, bug.y - 0.3));
        jump.length = 0.5 + jump.apex * 0.35;
        setPose(cat, 'leap', clock, jump.length);
        break;
      }
      if (bug.y > reach + 0.6 || far > 2.5) {
        // Out of reach: follow beneath it at a trot, head up, or sit and watch it if it is high.
        if (far > 0.8) {
          cat.target = { x: bug.x, z: bug.z };
          moveTo(
            cat,
            world,
            pace(cat, far > 2 ? CAT.speed.trot : CAT.speed.walk),
            seconds,
            0.5,
          );
          setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        } else {
          slow(cat, seconds);
          setPose(cat, 'sit', cat.pose === 'sit' ? cat.poseStart : clock, 0);
        }
        break;
      }
      // Near and low: closing in under it.
      cat.target = { x: bug.x, z: bug.z };
      moveTo(cat, world, pace(cat, CAT.speed.trot), seconds, 0.3);
      setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
      break;
    }
    case 'play': {
      // A kitten's play: pouncing on nothing, a mad dash, batting at the air, a spin after her tail; with littermates,
      // wrestling and chasing and the sideways arched hop; pouncing on her mother's twitching tail.
      mood.tail = 0.8;
      mood.ears = 0.9;
      const sib = (world.cats ?? [])
        .filter((o) => o.kin === 'kitten' && o.activity !== 'carried')
        .sort(
          (a, b) =>
            Math.hypot(a.x - cat.x, a.z - cat.z) -
            Math.hypot(b.x - cat.x, b.z - cat.z),
        )[0];
      const mum = world.cats?.find((o) => o.kin === 'mother');
      // Play comes in bursts: between them it stops, sits up and watches a moment.
      if (
        !cat.target &&
        clock >= cat.poseUntil &&
        cat.pose !== 'sit' &&
        roll(cat) < 0.3
      ) {
        setPose(cat, 'sit', clock, 1.5 + roll(cat) * 2.5);
        break;
      }
      if (!cat.target && clock >= cat.poseUntil && (sib || mum)) {
        const r = roll(cat);
        const near = sib ? Math.hypot(sib.x - cat.x, sib.z - cat.z) : Infinity;
        if (sib && near < 0.45 && r < 0.45) {
          // Wrestling: over on its back, pawing up at the other; or pouncing on it.
          face(cat, sib, 1);
          setPose(
            cat,
            roll(cat) < 0.5 ? 'sprawl' : 'pounce',
            clock,
            0.6 + roll(cat) * 0.8,
          );
          break;
        }
        if (sib && r < 0.55) {
          // After the other, flat out.
          cat.target = { x: sib.x, z: sib.z };
          break;
        }
        if (r < 0.7) {
          // The sideways hop: back arched, fur up, bouncing off to the side.
          const side = cat.heading + ((roll(cat) < 0.5 ? 1 : -1) * Math.PI) / 2;
          cat.target = {
            x: cat.x + Math.cos(side) * 0.6,
            z: cat.z - Math.sin(side) * 0.6,
          };
          setPose(cat, 'arch', clock, 0.8);
          mood.puff = 0.6;
          break;
        }
        if (
          mum &&
          (mum.activity === 'nurse' ||
            mum.activity === 'rest' ||
            mum.activity === 'sleep') &&
          r < 0.85
        ) {
          // Her mother's tail tip, twitching: crouch at it, then pounce.
          const tail = {
            x: mum.x - Math.cos(mum.heading) * 0.35,
            z: mum.z + Math.sin(mum.heading) * 0.35,
          };
          if (Math.hypot(tail.x - cat.x, tail.z - cat.z) > 0.3)
            cat.target = tail;
          else {
            face(cat, tail, 1);
            setPose(cat, 'wiggle', clock, 0.6);
          }
          break;
        }
      }
      // Hopping sideways, arched, to where it is going.
      if (cat.pose === 'arch' && cat.target) {
        moveTo(cat, world, pace(cat, CAT.speed.trot), seconds, 0.1, false);
        mood.puff = 0.6;
        if (clock >= cat.poseUntil) cat.target = undefined;
        break;
      }
      if (cat.target) {
        if (
          moveTo(
            cat,
            world,
            // Flat out or at a trot, the same the whole dash (not changing its mind every step).
            pace(
              cat,
              (Math.floor(cat.poseStart * 3) + cat.seed) % 2 === 0
                ? CAT.speed.gallop
                : CAT.speed.trot,
            ),
            seconds,
            0.2,
            false,
          ) ||
          cat.stuck > CAT.stuckFor
        ) {
          cat.target = undefined;
          setPose(cat, roll(cat) < 0.5 ? 'pounce' : 'swat', clock, 0.4);
        } else
          setPose(cat, 'move', cat.pose === 'move' ? cat.poseStart : clock, 0);
        break;
      }
      slow(cat, seconds);
      if (clock >= cat.poseUntil) {
        const r = roll(cat);
        // Off on a dash: a kitten keeps within a couple of metres of its mother.
        if (r < 0.4)
          cat.target = mum
            ? (() => {
                const ang = roll(cat) * Math.PI * 2;
                const reach = 0.6 + roll(cat) * 1.6;
                const x = mum.x + Math.cos(ang) * reach;
                const z = mum.z + Math.sin(ang) * reach;
                return world.open(x, z) ? { x, z } : { x: mum.x, z: mum.z };
              })()
            : nextWander(cat, world);
        else if (r < 0.7) setPose(cat, 'wiggle', clock, 0.8);
        else setPose(cat, 'crouch', clock, 1 + roll(cat));
      }
      if (cat.pose === 'wiggle' && clock >= cat.poseUntil)
        setPose(cat, 'pounce', clock, 0.4);
      break;
    }
  }
  if (cat.activity === 'defend' || cat.activity === 'flee') mood.eyes = 0;
  keepApart(cat, world, seconds);
  cat.gait = gaitOf(cat);
}

/** Room a cat takes up (m round her middle): a grown one, a kitten. */
const catRoom = (age: number) => (age >= CAT.ages.grown ? 0.13 : 0.07);

/** Not walking through her mother or littermates: eased apart, except when they mean to touch (a kitten at the
 * belly, the one in her mouth, two littermates at play). A lying cat is not moved. */
function keepApart(cat: Cat, world: CatWorld, seconds: number) {
  if (
    cat.activity === 'carried' ||
    cat.activity === 'suckle' ||
    cat.activity === 'nurse' ||
    cat.activity === 'carry' ||
    cat.pose === 'loaf' ||
    cat.pose === 'curl' ||
    cat.pose === 'sprawl' ||
    cat.y > 0.05
  )
    return;
  for (const o of world.cats ?? []) {
    if (
      o.activity === 'carried' ||
      o.activity === 'suckle' ||
      o.activity === 'nurse' ||
      o.carrying === cat.id ||
      (cat.activity === 'play' && o.activity === 'play')
    )
      continue;
    const dx = cat.x - o.x;
    const dz = cat.z - o.z;
    const d = Math.hypot(dx, dz);
    const room = catRoom(cat.age) + catRoom(o.age);
    if (d >= room) continue;
    const lying = o.pose === 'loaf' || o.pose === 'curl' || o.pose === 'sprawl';
    const push = Math.min((room - d) * (lying ? 1 : 0.5), 1.2 * seconds);
    const ux = d > 1e-6 ? dx / d : Math.cos(cat.heading + Math.PI / 2);
    const uz = d > 1e-6 ? dz / d : -Math.sin(cat.heading + Math.PI / 2);
    const x = cat.x + ux * push;
    const z = cat.z + uz * push;
    if (world.open(x, z)) {
      cat.x = x;
      cat.z = z;
    }
  }
}

/** Which part of her grooming she is at, `since` s into it: 0 paw and face, 1 and 2 a flank each side, 3 a hind
 * leg up. Each takes `GROOM_PART` s. */
export const GROOM_PART = 8;
export const catGroomPart = (since: number) =>
  Math.floor(since / GROOM_PART) % 4;
/** The side she grooms at that moment. */
export const catGroomSide = (start: number, clock: number): 1 | -1 =>
  catGroomPart(clock - start) === 2 ? -1 : 1;

/** As a threat to the hens, or prey to a dog: her velocity. */
export function catVelocity(cat: Cat): { vx: number; vz: number } {
  return {
    vx: Math.cos(cat.heading) * cat.speed,
    vz: -Math.sin(cat.heading) * cat.speed,
  };
}

/** As her family sees her: as a mother, or a kitten. */
export function catAsOther(cat: Cat, kin: CatKin): CatOther {
  return {
    id: cat.id,
    x: cat.x,
    z: cat.z,
    heading: cat.heading,
    activity: cat.activity,
    pose: cat.pose,
    kin,
    age: cat.age,
    size: cat.look.size,
    carrying: cat.carrying,
  };
}

/** Struck by a vehicle: thrown aside, a yowl, hurt and limping for minutes; she bolts. */
export function catStruck(
  cat: Cat,
  by: { x: number; z: number; vx: number; vz: number },
  clock: number,
  world: CatWorld,
): void {
  const speed = Math.hypot(by.vx, by.vz);
  const ux = speed > 0.1 ? by.vx / speed : 1;
  const uz = speed > 0.1 ? by.vz / speed : 0;
  const side = (cat.x - by.x) * -uz + (cat.z - by.z) * ux >= 0 ? 1 : -1;
  const x = cat.x - uz * side * (0.6 + speed * 0.12) + ux * speed * 0.08;
  const z = cat.z + ux * side * (0.6 + speed * 0.12) + uz * speed * 0.08;
  if (world.open(x, z)) {
    cat.x = x;
    cat.z = z;
  }
  cat.jump = undefined;
  cat.perch = undefined;
  cat.y = 0;
  cat.calls.push('yowl');
  cat.hurt = true;
  cat.hurtUntil = clock + 120 + speed * 30;
  cat.speed = 0;
  begin(cat, 'flee', clock, 8);
  const away = Math.atan2(cat.z - by.z, cat.x - by.x);
  cat.target = openNear(
    world,
    { x: cat.x + Math.cos(away) * 6, z: cat.z + Math.sin(away) * 6 },
    cat,
  );
  cat.mood.ears = 0;
  cat.mood.puff = 1;
}
