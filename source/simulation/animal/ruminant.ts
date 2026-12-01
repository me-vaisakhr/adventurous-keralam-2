/**
 * Kerala's cattle and goats: a Vechur cow (the native dwarf breed, about 0.9 m at the withers) and a Malabari goat.
 * What each does, where and when, stepped on the server's clock. Pure data and arithmetic: the client draws them from
 * `pose`, `gait`, `speed`, `heading`, `lookAt` and `mood`.
 *
 * Both graze and then lie down to chew the cud, in turns through the day: a few hours each of eating and of
 * ruminating, the jaw grinding side to side. A cow lies down front knees first and gets up hind end first. A goat
 * browses more than it grazes, head up in the bushes, up on its hind legs for leaves out of reach, and hates rain. At
 * midday they rest in shade, at night in the shed. Tethered to a peg, each eats its circle. Flies keep the tail
 * swishing and the skin twitching.
 *
 * A calf or kid follows its mother and suckles several times a day, butting at the udder, tail wagging; between, it
 * plays: a calf races about bucking and kicking up its heels, a kid capers (a leap straight up with a twist in the
 * air) and climbs onto its mother's back when she lies down; two young ones butt heads in play. A mother calls for a
 * young one that has wandered off, and it bleats back. A cow with a young calf lowers her head at a stranger who comes
 * near it.
 *
 * A lactating female's udder fills between milkings. Milked (the villager squats beside her), she stands chewing; the
 * milk comes after a short let-down (quicker if her young has just suckled). A nervous one, milked by a stranger or
 * with an empty udder, may kick.
 *
 * Goats sort out who comes first: a stare with the head lowered, then both rear up on their hind legs and drop
 * forward to clash horns, then shove head to head; a few bouts, and the one that has had enough turns away. A buck
 * fights more readily. Cows settle it with a shove at the food.
 *
 * Sources: Albright, J. L. and Arave, C. W. (1997) The Behaviour of Cattle; Phillips, C. (2002) Cattle Behaviour and
 * Welfare (time budgets, lying down and rising, grazing and rumination, maternal behaviour and calf play); Shank, C. C.
 * (1972) Some aspects of social behaviour in a population of feral goats, Zeitschrift für Tierpsychologie 30 (the
 * rear-and-clash and head pushing); Miranda-de la Lama, G. C. and Mattiello, S. (2010) The importance of social
 * behaviour for goat welfare in livestock farming, Small Ruminant Research 90; Kerala Agricultural University on the
 * Vechur cow and the Malabari goat (size, colours, milk). Distances and timings are Unverified in the asset sheets.
 */

import { henRandom } from './hen.js';
import {
  fidgetOn,
  flyLoad,
  newFidgets,
  startFidget,
  stepFidgets,
  type FidgetState,
} from './fidget.js';
import { clearAt, steerHeading } from './steer.js';

export * from './fidget.js';
export * from './draught-day.js';
export * from './yoke.js';
export * from './plough.js';

export type RuminantKind = 'cow' | 'goat';

/** Vechur cows are red, fawn, black or grey-white; Malabari goats white, black, brown or pied. */
export type CowCoat = 'red' | 'fawn' | 'black' | 'grey-white' | 'red-patched';
export type GoatCoat =
  | 'white'
  | 'black'
  | 'brown'
  | 'black-white'
  | 'tan-white';

export const COW_COATS: readonly CowCoat[] = [
  'red',
  'fawn',
  'black',
  'grey-white',
  'red-patched',
];
export const GOAT_COATS: readonly GoatCoat[] = [
  'white',
  'black',
  'brown',
  'black-white',
  'tan-white',
];

/** Horns: none (polled), short stubs, curving up and forward (a cow's), a lyre, swept back (a goat's), twisted
 * outward (a buck's), or spreading out to the sides and curving up and back (a Kangayam's). */
export type HornShape =
  | 'none'
  | 'stub'
  | 'curved'
  | 'lyre'
  | 'swept'
  | 'twisted'
  | 'spreading';
export const HORN_SHAPES: readonly HornShape[] = [
  'none',
  'stub',
  'curved',
  'lyre',
  'swept',
  'twisted',
  'spreading',
];

export type EarCarriage = 'upright' | 'level' | 'drooping';

/** Kerala's house and draught cattle: the Vechur (the smallest), the Kasaragod dwarf (bulls about 1.07 m at the hump)
 * and a bigger grey-white Kangayam-like draught type for carts (art/records/m13-ox.md). */
export type CattleBreed = 'vechur' | 'kasaragod' | 'kangayam';
export const CATTLE_BREEDS: readonly CattleBreed[] = [
  'vechur',
  'kasaragod',
  'kangayam',
];

/** A draught ox's gear and finery: horns painted in bands (base to tip; empty for unpainted), the tips' colour, and a
 * brass bell on a neck rope. Every ox has a nose rope (mookkukayar). */
export interface OxGear {
  paint: readonly number[];
  tip: number;
  bell: boolean;
}

export interface Horns {
  shape: HornShape;
  /** Along the horn (m at size 1). */
  length: number;
  /** How far apart the tips go (0 close – 1 wide). */
  spread: number;
  /** Thickness at the base (m). */
  thickness: number;
}

/** Who it is to look at: its size and every colour (0xRRGGBB), horns, ears and the rest. */
export interface RuminantLook {
  kind: RuminantKind;
  sex: 'female' | 'male';
  /** 1 = an average grown one: a Vechur cow about 0.9 m and 130 kg, a Malabari doe about 0.65 m and 30 kg. */
  size: number;
  coat: CowCoat | GoatCoat;
  pattern: 'solid' | 'patched' | 'pied';
  base: number;
  mark: number;
  /** White: a cow's face or belly, a goat's patches (0 – 1). */
  white: number;
  muzzle: number;
  hooves: number;
  eyes: number;
  horns: Horns;
  ears: EarCarriage;
  /** Ear length (m at size 1). */
  earLength: number;
  /** A goat's beard (0 none – 1 long) and wattles (tassels on the throat). */
  beard: number;
  wattles: boolean;
  /** A cow's hump over the shoulders and the dewlap under the throat (0 – 1); a zebu's are bigger. */
  hump: number;
  dewlap: number;
  /** Tail length as a share of the usual. */
  tail: number;
  /** A slimmer or stockier build (−1 – 1). */
  build: number;
  /** Cattle only: the breed. */
  breed?: CattleBreed | undefined;
  /** Only on a draught ox (a castrated male): its painted horns, bell and ropes. */
  ox?: OxGear | undefined;
}

/** Each breed asked for: sizes (1 = a Vechur cow, about 0.9 m), coats, and its horns' shape and length (m). */
const BREED: Record<
  CattleBreed,
  {
    size: { cow: number; ox: number };
    coats: readonly CowCoat[];
    horn: { shape: HornShape; length: number; spread?: number };
  }
> = {
  vechur: {
    size: { cow: 1, ox: 1.08 },
    coats: ['red', 'fawn', 'black'],
    horn: { shape: 'curved', length: 0.12 },
  },
  kasaragod: {
    size: { cow: 1.08, ox: 1.2 },
    coats: ['black', 'red', 'fawn'],
    horn: { shape: 'stub', length: 0.14 },
  },
  kangayam: {
    size: { cow: 1.35, ox: 1.5 },
    coats: ['grey-white'],
    // Out from the poll, curving up and back, wide apart.
    horn: { shape: 'spreading', length: 0.22, spread: 0.8 },
  },
};

/** Horn paints: red, blue, green, yellow. */
const HORN_PAINTS = [0xb0281e, 0x2a4a9a, 0x2a7a3a, 0xd8b030] as const;

const COW_COLOURS: Record<
  CowCoat,
  {
    pattern: RuminantLook['pattern'];
    base: number;
    mark: number;
    white: number;
  }
> = {
  red: { pattern: 'solid', base: 0x8a3e1e, mark: 0x5a2410, white: 0 },
  fawn: { pattern: 'solid', base: 0xb88a56, mark: 0x7a5432, white: 0.1 },
  black: { pattern: 'solid', base: 0x1c1a1a, mark: 0x2a2626, white: 0.05 },
  'grey-white': {
    pattern: 'solid',
    base: 0xc8c4bc,
    mark: 0x7a7670,
    white: 0.2,
  },
  'red-patched': {
    pattern: 'patched',
    base: 0xe8e2d6,
    mark: 0x8a3e1e,
    white: 0,
  },
};
const GOAT_COLOURS: Record<
  GoatCoat,
  {
    pattern: RuminantLook['pattern'];
    base: number;
    mark: number;
    white: number;
  }
> = {
  white: { pattern: 'solid', base: 0xece6dc, mark: 0xd0c8bc, white: 0 },
  black: { pattern: 'solid', base: 0x1a1818, mark: 0x2a2626, white: 0 },
  brown: { pattern: 'solid', base: 0x6a4428, mark: 0x3a2414, white: 0.05 },
  'black-white': { pattern: 'pied', base: 0xece6dc, mark: 0x1a1818, white: 0 },
  'tan-white': { pattern: 'pied', base: 0xece6dc, mark: 0xa8723a, white: 0 },
};

function nudge(colour: number, light: number, warm: number): number {
  const r = (colour >> 16) & 255;
  const g = (colour >> 8) & 255;
  const b = colour & 255;
  const c = (v: number, w: number) =>
    Math.max(0, Math.min(255, Math.round(v * (1 + light) * (1 + w))));
  return (c(r, warm) << 16) | (c(g, 0) << 8) | c(b, -warm);
}

/** What may be asked for; anything left out comes from the seed. */
export interface RuminantLookAsk {
  sex?: 'female' | 'male';
  coat?: CowCoat | GoatCoat;
  size?: number;
  horns?: Partial<Horns>;
  ears?: EarCarriage;
  beard?: number;
  wattles?: boolean;
  /** Cattle: the breed; left out, the old Vechur look. */
  breed?: CattleBreed;
  /** Cattle: a draught ox (male, bigger hump and dewlap, painted horns, bell). */
  role?: 'ox';
}

/** A cow's or goat's look from a seed: its coat, horns, ears and every colour varied; anything asked for kept. */
export function ruminantLook(
  kind: RuminantKind,
  seed: number,
  ask: RuminantLookAsk = {},
): RuminantLook {
  let s = seed ^ (kind === 'cow' ? 0x0c0e : 0x9047);
  const roll = () => {
    const [value, next] = henRandom(s);
    s = next;
    return value;
  };
  const rolledSex = ask.sex ?? (roll() < 0.8 ? 'female' : 'male');
  const isOx = kind === 'cow' && ask.role === 'ox';
  const sex = isOx ? 'male' : rolledSex;
  const male = sex === 'male';
  const asked = kind === 'cow' ? ask.breed : undefined;
  const breed = kind === 'cow' ? (asked ?? 'vechur') : undefined;
  const coats: readonly (CowCoat | GoatCoat)[] =
    kind === 'cow' ? (asked ? BREED[asked].coats : COW_COATS) : GOAT_COATS;
  const coat = ask.coat ?? coats[Math.floor(roll() * coats.length)] ?? coats[0];
  if (!coat) throw new Error('No coat');
  const colours =
    kind === 'cow'
      ? COW_COLOURS[coat as CowCoat]
      : GOAT_COLOURS[coat as GoatCoat];
  if (!colours) throw new Error(`No ${kind} coat ${coat}`);
  const light = (roll() - 0.5) * 0.2;
  const warm = (roll() - 0.5) * 0.1;
  const each = (c: number) => nudge(c, light + (roll() - 0.5) * 0.06, warm);
  // Horns by kind and sex: a Vechur cow's short and curving up and forward, a bull's thicker; a Malabari goat's
  // swept back, a buck's longer and often twisted; some of either are polled.
  const r = roll();
  const shape: HornShape = asked
    ? asked !== 'kangayam' && r < 0.1
      ? 'stub'
      : BREED[asked].horn.shape
    : kind === 'cow'
      ? r < 0.1
        ? 'none'
        : r < 0.3
          ? 'stub'
          : r < 0.85
            ? 'curved'
            : 'lyre'
      : r < 0.15
        ? 'none'
        : male && r < 0.55
          ? 'twisted'
          : r < 0.3
            ? 'stub'
            : 'swept';
  const baseLength = asked
    ? BREED[asked].horn.length * (male ? 1.2 : 1)
    : kind === 'cow'
      ? male
        ? 0.16
        : 0.12
      : male
        ? 0.24
        : 0.12;
  const horns: Horns = {
    shape,
    length:
      shape === 'none'
        ? 0
        : shape === 'stub'
          ? baseLength * 0.35
          : baseLength * (0.7 + roll() * 0.6),
    spread:
      (asked ? BREED[asked].horn.spread : undefined) ?? 0.3 + roll() * 0.6,
    thickness: (kind === 'cow' ? 0.022 : 0.016) * (male ? 1.4 : 1),
    ...ask.horns,
  };
  if (ask.horns?.shape === 'none') horns.length = 0;
  const look: RuminantLook = {
    kind,
    sex,
    size:
      ask.size ??
      (asked
        ? BREED[asked].size[isOx ? 'ox' : 'cow'] * (0.96 + roll() * 0.08)
        : (0.9 + roll() * 0.2) * (male ? 1.12 : 1)),
    coat,
    pattern: colours.pattern,
    base: each(colours.base),
    mark: each(colours.mark),
    white: Math.max(0, Math.min(1, colours.white + (roll() - 0.5) * 0.2)),
    muzzle:
      kind === 'cow'
        ? nudge(0x2a2220, (roll() - 0.5) * 0.3, 0)
        : nudge(0xc8a898, (roll() - 0.5) * 0.3, 0),
    hooves: nudge(0x2a2420, (roll() - 0.5) * 0.3, 0),
    eyes:
      kind === 'cow'
        ? nudge(0x2a1a10, 0, 0)
        : nudge(
            [0xb08a30, 0x8a6a28, 0x7a8a40][Math.floor(roll() * 3)] ?? 0xb08a30,
            0,
            0,
          ),
    horns,
    ears:
      ask.ears ??
      (kind === 'cow' ? 'level' : roll() < 0.5 ? 'drooping' : 'level'),
    earLength: kind === 'cow' ? 0.15 : 0.11 + roll() * 0.05,
    beard:
      ask.beard ??
      (kind === 'goat'
        ? male
          ? 0.6 + roll() * 0.4
          : roll() < 0.4
            ? roll() * 0.5
            : 0
        : 0),
    wattles: ask.wattles ?? (kind === 'goat' && roll() < 0.3),
    // A draught ox's hump stays big and its dewlap deep.
    hump:
      kind === 'cow'
        ? isOx
          ? 0.75 + roll() * 0.2
          : (male ? 0.7 : 0.35) + roll() * 0.2
        : 0,
    dewlap:
      kind === 'cow' ? (isOx ? 0.6 + roll() * 0.3 : 0.4 + roll() * 0.4) : 0,
    tail: 0.9 + roll() * 0.2,
    build: (roll() - 0.5) * 1.2,
  };
  if (breed) look.breed = breed;
  if (isOx) {
    // Rolled last, so the rest of an ox's look matches the same seed's bull.
    const bands = roll() < 0.75 ? 1 + Math.floor(roll() * 3) : 0;
    const paint = Array.from(
      { length: bands },
      () => HORN_PAINTS[Math.floor(roll() * HORN_PAINTS.length)] ?? 0xb0281e,
    );
    look.ox = {
      paint,
      tip: roll() < 0.5 ? 0xece6da : 0xc8a040,
      bell: roll() < 0.85,
    };
  }
  return look;
}

export type RuminantActivity =
  | 'graze'
  | 'browse'
  | 'walk'
  | 'ruminate'
  | 'rest'
  | 'sleep'
  | 'shelter'
  | 'follow'
  | 'suckle'
  | 'nurse'
  | 'play'
  | 'eat'
  | 'milked'
  | 'flee'
  | 'guard'
  | 'threat'
  | 'fight'
  | 'retreat'
  | 'shove'
  | 'nibble'
  | 'scratch'
  | 'call'
  | 'drink'
  | 'groom'
  | 'bluff'
  | 'patted'
  | 'led'
  | 'bathe'
  | 'watch'
  | 'approach';

export type RuminantPose =
  | 'stand'
  | 'walk'
  | 'graze'
  | 'browse'
  | 'rearBrowse'
  | 'kneel'
  | 'lie'
  | 'rise'
  | 'chew'
  | 'suckle'
  | 'sniff'
  | 'call'
  | 'threat'
  | 'rear'
  | 'clash'
  | 'push'
  | 'butt'
  | 'kick'
  | 'buck'
  | 'caper'
  | 'climb'
  | 'scratch'
  | 'lick'
  | 'drink'
  | 'paw';

export type RuminantGait = 'walk' | 'trot' | 'gallop';

export type RuminantCall = 'moo' | 'bleat' | 'snort' | 'clash' | 'kick';

export interface RuminantMood {
  /** Tail: 0 hanging, 1 up (a calf racing, a kid capering, a goat at ease carries it up). */
  tail: number;
  /** Swishing at flies (0 – 1). */
  swish: number;
  /** Ears: 0 back, 0.5 relaxed, 1 forward. */
  ears: number;
  /** Chewing the cud (the jaw grinding side to side). */
  chew: boolean;
  /** Calling lying down: head up, mouth open, without getting up. */
  call: boolean;
}

export interface RuminantSpot {
  x: number;
  z: number;
}

export interface RuminantPerson {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
  known: boolean;
}

/** Another of the herd (or a cow to a goat), as it sees it. */
export interface RuminantOther {
  id: string;
  kind: RuminantKind;
  sex: 'female' | 'male';
  x: number;
  z: number;
  heading: number;
  young: boolean;
  /** A young one's mother. */
  mother?: string | undefined;
  activity: RuminantActivity;
  pose: RuminantPose;
  with?: string | undefined;
  rank: number;
  /** Half its body length (m, at its size): the others keep clear of its body. */
  half: number;
}

/** Leaves to browse: a bush or a branch, `y` m up. */
export interface Browse {
  x: number;
  z: number;
  y: number;
  /** How far its leaves spread from the middle (m): it browses at their edge. */
  radius?: number;
}

/** Fodder thrown down or held out (jackfruit leaves, a bundle of grass). */
export interface Fodder {
  x: number;
  z: number;
  bites: number;
  by: string;
}

/** A dog as the cattle and goats see it. */
export interface RuminantDog {
  id: string;
  x: number;
  z: number;
  vx: number;
  vz: number;
}

export interface RuminantWorld {
  clock: number;
  hour: number;
  rain: number;
  /** Day of the year (1–365), for the flies' season; mid-year if left out. */
  day?: number;
  /** Wind (m/s): fewer flies in a strong one; a breath if left out. */
  wind?: number;
  people: readonly RuminantPerson[];
  herd: readonly RuminantOther[];
  browse: readonly Browse[];
  shade: readonly RuminantSpot[];
  /** The shed (thozhuthu): where they go at night and in the rain. */
  shed: RuminantSpot;
  fodder: Fodder[];
  /** Someone squatting to milk her, and who. */
  milker?: { by: string } | undefined;
  /** A post or trunk to rub against. */
  posts: readonly RuminantSpot[];
  /** Water to drink at: a trough, a pond's or canal's edge. */
  water?: readonly RuminantSpot[] | undefined;
  /** Dogs about (an ox paws and snorts at one, goats run, a cow with a calf faces it). */
  dogs?: readonly RuminantDog[] | undefined;
  /** Someone patting one of them on the neck. */
  pat?: { by: string; target: string } | undefined;
  /** Someone leading one by its nose rope: their hand on the rope, and how fast they go (m/s). */
  lead?:
    | { by: string; target: string; x: number; z: number; speed: number }
    | undefined;
  /** Someone washing one (in the pond or at the canal). */
  wash?: { by: string; target: string } | undefined;
  open(x: number, z: number): boolean;
  /** Whether there is grass to graze here (not a road, mud, a floor); all of it if left out. */
  grass?(x: number, z: number): boolean;
}

export interface Ruminant {
  id: string;
  look: RuminantLook;
  x: number;
  z: number;
  heading: number;
  speed: number;
  gait: RuminantGait;
  activity: RuminantActivity;
  until: number;
  pose: RuminantPose;
  poseStart: number;
  poseUntil: number;
  target?: RuminantSpot | undefined;
  lookAt?: RuminantSpot | undefined;
  with?: string | undefined;
  mood: RuminantMood;
  /** Its fly fidgets (fidget.ts): the swish, ear flicks, skin twitches, head tosses, stamps, licks. */
  fidgets: FidgetState;
  /** Calling lying down until then (clock). */
  callUntil?: number | undefined;
  /** Its age through life (0 newborn – 1 old): `ruminantStage` names it, `ruminantGrowth` sizes it. */
  age: number;
  /** A young one's mother. */
  mother?: string | undefined;
  /** An ox's pair-mate, and the side it works and lies on (near = left, off = right). */
  mate?: string | undefined;
  /** Under a yoke (the team's id): the team (yoke.ts) moves it; its own life (chewing, flies) goes on. */
  yoked?: string | undefined;
  side?: 'near' | 'off' | undefined;
  /** How full its rumen is (0 – 1): grazing fills it, chewing the cud empties it. */
  rumen: number;
  /** A young one's hunger for milk (0 – 1). */
  thirst: number;
  /** How much it wants water (0 – 1): grown ones drink at a trough or the water's edge. */
  parched: number;
  /** Led on its rope and pulled faster than it will go: it plants its feet. */
  balking: boolean;
  /** How wet its coat is (0 – 1): washed, it dries over minutes. */
  wet: number;
  /** Milk in the udder (litres), and how much it gives a day; whether she is in milk. */
  udder: number;
  yieldPerDay: number;
  lactating: boolean;
  /** Seconds of handling before the milk comes down (the let-down), done so far. */
  letDown: number;
  /** Milk taken this step (litres): into the pail, or into her young. */
  milked: number;
  suckled: number;
  /** Placid, nervous or bold: how it takes handling and others. */
  temper: 'placid' | 'nervous' | 'bold';
  /** Its place in the herd (0 – 1): the higher shoves the lower aside. */
  rank: number;
  /** A fight: how much fight it has left (0 – 1). */
  stamina: number;
  /** When it last fought or played with each other one (clock). */
  met: Record<string, number>;
  /** Tethered to a peg on a rope this long. */
  tether?: { x: number; z: number; length: number } | undefined;
  calls: RuminantCall[];
  /** Who it kicked or butted this step (the game's to answer). */
  kicks: string[];
  butts: string[];
  tired: number;
  avoid: number;
  stuck: number;
  seed: number;
}

/** By kind: speeds (m/s at size 1), half-length (m), milk (litres a day), and the times of things. */
export const RUMINANT = {
  cow: {
    speed: { graze: 0.12, walk: 1.0, trot: 2.4, gallop: 6 },
    trotFrom: 1.5,
    gallopFrom: 3.6,
    half: 0.6,
    /** Lying down and getting up (s): front knees first, hind end first (art/records/m13-ox.md: 4–6 s, 3–5 s, EST). */
    lieDown: 4.8,
    getUp: 3.8,
    /** A Vechur cow gives 2–3 litres a day; the udder holds most of a day's. */
    milk: 2.5,
    milkRate: 0.02,
    letDown: 20,
    /** Hates rain this much: goes in at this rain. */
    shelterAt: 0.55,
    call: 'moo' as RuminantCall,
  },
  goat: {
    speed: { graze: 0.1, walk: 0.9, trot: 2.2, gallop: 5.5 },
    trotFrom: 1.4,
    gallopFrom: 3.2,
    half: 0.38,
    lieDown: 2.4,
    getUp: 1.8,
    /** A Malabari doe gives 0.5–1.5 litres a day. */
    milk: 1,
    milkRate: 0.009,
    letDown: 12,
    shelterAt: 0.15,
    call: 'bleat' as RuminantCall,
  },
  accel: { walk: 1.5, run: 6 },
  turn: { walk: 2.5, run: 4 },
  /** The day: in the shed from dusk to dawn; resting in shade through the midday heat. */
  night: { from: 19, to: 6 },
  midday: { from: 12, to: 15 },
  /** Eating and chewing the cud in turns: a grazing bout fills the rumen in `grazeFill` s, chewing empties it in
   * `chewEmpty` s (shortened from hours). */
  grazeFill: 300,
  chewEmpty: 360,
  /** A young one: weaned, grown, old (on its age 0–1); follows within `followNear` m of its mother, gets thirsty for
   * milk over `thirstFill` s, suckles `suckleFor` s; plays on `play` of its waking choices. */
  ages: { weaned: 0.12, grown: 0.25, old: 0.85 },
  followNear: 3,
  callFar: 7,
  thirstFill: 240,
  suckleFor: { min: 20, max: 40 },
  play: 0.5,
  /** People: someone running at it within `fleeWithin` m sends it off; a cow with a young calf lowers her head at a
   * stranger within `guardNear` m of it. */
  fleeWithin: 5,
  charge: 2,
  guardNear: 3,
  /** Goats sort out who comes first: two within `fightNear` m, neither long since fighting the other (`fightAgain`
   * s), the challenger by its keenness (a buck far more); a stare `threatFor` s, then bouts of rear and clash and
   * push, each costing stamina; the one out of it first turns away. */
  fightNear: 1.6,
  fightAgain: 120,
  threatFor: 2,
  rearFor: 0.9,
  clashFor: 0.35,
  pushFor: { min: 1.5, max: 3.5 },
  /** A kick (nervous, milked by a stranger or dry) — the chance a second. */
  kickChance: 0.15,
  /** Held up this long (s) getting somewhere, it gives it up. */
  stuckFor: 2,
  /** Browsing: its head this high standing (m at size 1); up on its hind legs `browseUp` s at a time for leaves above
   * that, between spells of `browseDown` s at the leaves it can reach. */
  browseHead: 0.62,
  browseUp: { min: 2.5, max: 5 },
  browseDown: { min: 10, max: 25 },
  /** Drinking: 7–14 drinks a day of about 2 minutes each, sucking with the muzzle under (art/records/m13-ox.md),
   * shortened like grazing: thirsty again over `fill` s (faster by `heat` at midday), off to drink above `from`,
   * a drink `for` s. EST. */
  drink: { fill: 900, heat: 1.6, from: 0.7, for: { min: 15, max: 30 } },
  /** A pair of oxen: they lie `beside` m apart, each on its own side; lick each other's head and neck a bout of
   * `groomFor` s (37–39 s, record) at `groomChance` a minute when idle together within `pull` m; graze within `pull` m. */
  pair: {
    beside: 1.3,
    groomChance: 0.12,
    groomFor: { min: 32, max: 45 },
    pull: 4,
  },
  /** At a dog within `near` m: pawing and snorting `for` s; still within `charge` m at the end, a short rush. EST. */
  bluff: { near: 4, for: { min: 3, max: 6 }, charge: 1.6, again: 8 },
  /** Led on its rope: it keeps `leadBehind` m behind the hand and plants its feet above `leadBalk` m/s; wet, it dries
   * over `dry` s. */
  /** People: a stranger walking within `watch` m is watched `watchFor` s and stepped off from inside `near` m; a young
   * one creeps up to someone standing still within `curious` m, a grown one to someone it knows within `toOwner` m. EST. */
  people: {
    watch: 4,
    watchFor: { min: 3, max: 6 },
    near: 1.6,
    curious: 5,
    toOwner: 7,
  },
  /** A herd keeps within this of its nearest own kind (m); a goat with none of its kind within `alone` m bleats. */
  herdReach: { cow: 9, goat: 5 },
  alone: 10,
  leadBehind: 1.2,
  leadBalk: 2.2,
  dry: 400,
} as const;

export const ruminantStage = (age: number) =>
  age < RUMINANT.ages.grown
    ? ('young' as const)
    : age < RUMINANT.ages.old
      ? ('grown' as const)
      : ('old' as const);

/** Its size as a share of grown: a newborn calf or kid a third, full grown by `grown`. */
export function ruminantGrowth(age: number): number {
  return age < RUMINANT.ages.grown
    ? 0.35 + (age / RUMINANT.ages.grown) * 0.65
    : 1;
}

export function newRuminant(
  id: string,
  seed: number,
  look: RuminantLook,
  at: { x: number; z: number; heading?: number },
): Ruminant {
  const [r1, s1] = henRandom(seed ^ 0x7a11);
  const [r2, s2] = henRandom(s1);
  const female = look.sex === 'female';
  const k = RUMINANT[look.kind];
  return {
    id,
    look,
    x: at.x,
    z: at.z,
    heading: at.heading ?? 0,
    speed: 0,
    gait: 'walk',
    activity: 'graze',
    until: 0,
    pose: 'stand',
    poseStart: 0,
    poseUntil: 0,
    mood: { tail: 0.2, swish: 0, ears: 0.5, chew: false, call: false },
    fidgets: newFidgets(seed),
    age: 0.5,
    rumen: 0.4,
    thirst: 0.3,
    parched: 0.3,
    balking: false,
    wet: 0,
    udder: female ? k.milk * 0.6 : 0,
    yieldPerDay: female ? k.milk * (0.8 + r1 * 0.4) : 0,
    lactating: female,
    letDown: 0,
    milked: 0,
    suckled: 0,
    temper: r2 < 0.6 ? 'placid' : r2 < 0.85 ? 'nervous' : 'bold',
    rank: r1,
    stamina: 1,
    met: {},
    calls: [],
    kicks: [],
    butts: [],
    tired: 0.2,
    avoid: 0,
    stuck: 0,
    seed: s2,
  };
}

function roll(a: Ruminant): number {
  const [value, next] = henRandom(a.seed);
  a.seed = next;
  return value;
}

const between = (a: Ruminant, range: { min: number; max: number }) =>
  range.min + roll(a) * (range.max - range.min);

const young = (a: Ruminant) => ruminantStage(a.age) === 'young';
const weaned = (a: Ruminant) => a.age >= RUMINANT.ages.weaned;

const pace = (a: Ruminant, speed: number) =>
  speed *
  Math.sqrt(a.look.size * ruminantGrowth(a.age)) *
  (ruminantStage(a.age) === 'old' ? 0.8 : 1);

function setPose(
  a: Ruminant,
  pose: RuminantPose,
  clock: number,
  seconds: number,
) {
  // Getting up takes its time: nothing but lying down again cuts it short (it does not pop up onto its feet).
  if (
    a.pose === 'rise' &&
    clock < a.poseUntil &&
    pose !== 'rise' &&
    pose !== 'lie' &&
    pose !== 'kneel'
  )
    return;
  a.pose = pose;
  a.poseStart = clock;
  a.poseUntil = clock + seconds;
}

/** Down on the ground (lying) or getting there or up. */
const lying = (a: Ruminant) =>
  a.pose === 'lie' || a.pose === 'kneel' || a.pose === 'rise';

function begin(
  a: Ruminant,
  activity: RuminantActivity,
  clock: number,
  seconds: number,
) {
  a.stuck = 0;
  a.activity = activity;
  a.until = clock + seconds;
  a.target = undefined;
  a.with = undefined;
  a.lookAt = undefined;
  // Lying down: up first, hind end first (the rise), unless the new thing is done lying.
  const down =
    activity === 'ruminate' || activity === 'rest' || activity === 'sleep';
  if ((a.pose === 'lie' || a.pose === 'kneel') && !down)
    setPose(a, 'rise', clock, RUMINANT[a.look.kind].getUp);
  else if (a.pose !== 'rise' || clock >= a.poseUntil)
    setPose(a, 'stand', clock, 0);
}

function openNear(
  world: RuminantWorld,
  want: RuminantSpot,
  from: RuminantSpot,
): RuminantSpot {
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

/** A spot pulled back inside its tether's circle. */
function onRope(a: Ruminant, spot: RuminantSpot): RuminantSpot {
  const t = a.tether;
  if (!t) return spot;
  const dx = spot.x - t.x;
  const dz = spot.z - t.z;
  const d = Math.hypot(dx, dz);
  const most = t.length * 0.95;
  return d <= most
    ? spot
    : { x: t.x + (dx / d) * most, z: t.z + (dz / d) * most };
}

const halfOf = (a: Ruminant) =>
  RUMINANT[a.look.kind].half * a.look.size * ruminantGrowth(a.age);

/** Its body as the others keep clear of it: a capsule along its heading, its spine `BODY.length` of its half-length
 * either side of the middle, `BODY.radius` of it round. A person stands in a circle `BODY.person` m round. */
const BODY = { length: 0.7, radius: 0.32, person: 0.35, near: 4 } as const;

type Segment = readonly [number, number, number, number];

function spine(x: number, z: number, heading: number, half: number): Segment {
  const l = half * BODY.length;
  const fx = Math.cos(heading) * l;
  const fz = -Math.sin(heading) * l;
  return [x + fx, z + fz, x - fx, z - fz];
}

/** The nearest points of two segments in the ground plane, and how far apart. */
function nearest(p: Segment, q: Segment) {
  const [ax, az, bx, bz] = p;
  const [cx, cz, dx, dz] = q;
  const ux = bx - ax;
  const uz = bz - az;
  const vx = dx - cx;
  const vz = dz - cz;
  const wx = ax - cx;
  const wz = az - cz;
  const a = ux * ux + uz * uz;
  const b = ux * vx + uz * vz;
  const c = vx * vx + vz * vz;
  const d = ux * wx + uz * wz;
  const e = vx * wx + vz * wz;
  const clamp = (t: number) => Math.max(0, Math.min(1, t));
  const den = a * c - b * b;
  let s = a > 1e-9 && den > 1e-9 ? clamp((b * e - c * d) / den) : 0;
  let t = c > 1e-9 ? (b * s + e) / c : 0;
  if (t < 0 || t > 1) {
    t = clamp(t);
    s = a > 1e-9 ? clamp((b * t - d) / a) : 0;
  }
  const px = ax + ux * s;
  const pz = az + uz * s;
  const qx = cx + vx * t;
  const qz = cz + vz * t;
  return { px, pz, qx, qz, gap: Math.hypot(px - qx, pz - qz) };
}

/** Bodies that may touch: a young one at its mother's udder (and her standing for it), a kid up on its lying mother. */
function inContact(a: Ruminant, o: RuminantOther): boolean {
  if (a.pose === 'climb' || o.pose === 'climb') return true;
  const pair = a.mother === o.id || o.mother === a.id;
  if (!pair) return false;
  return (
    a.activity === 'suckle' ||
    a.activity === 'nurse' ||
    o.activity === 'suckle' ||
    o.activity === 'nurse' ||
    (a.activity === 'play' && o.pose === 'lie')
  );
}

/** How far its body, stood at (x, z) facing `heading`, is from touching any other's or a person's (m, below 0
 * overlapping), and from which: the nearest points on each. */
function clearance(
  a: Ruminant,
  world: RuminantWorld,
  x: number,
  z: number,
  heading: number,
) {
  const half = halfOf(a);
  const mine = spine(x, z, heading, half);
  let best = { gap: Infinity, px: x, pz: z, qx: x, qz: z, lying: false };
  for (const o of world.herd) {
    if (Math.abs(o.x - x) > BODY.near || Math.abs(o.z - z) > BODY.near)
      continue;
    if (inContact(a, o)) continue;
    const n = nearest(mine, spine(o.x, o.z, o.heading, o.half));
    const gap = n.gap - (half + o.half) * BODY.radius;
    if (gap < best.gap) best = { ...n, gap, lying: o.pose === 'lie' };
  }
  for (const p of world.people) {
    if (Math.abs(p.x - x) > BODY.near || Math.abs(p.z - z) > BODY.near)
      continue;
    const n = nearest(mine, [p.x, p.z, p.x, p.z]);
    const gap = n.gap - half * BODY.radius - BODY.person;
    if (gap < best.gap) best = { ...n, gap, lying: false };
  }
  return best;
}

/** Open ground with no other body on it, for steering round the others (but not into the one it is making for). */
function openOf(a: Ruminant, world: RuminantWorld) {
  const reach = halfOf(a) * BODY.radius * 0.9;
  const near = world.herd.filter(
    (o) =>
      o.id !== a.with &&
      !inContact(a, o) &&
      Math.hypot(o.x - a.x, o.z - a.z) < BODY.near,
  );
  const spines = near.map((o) => ({
    s: spine(o.x, o.z, o.heading, o.half),
    r: o.half * BODY.radius + reach,
  }));
  return (x: number, z: number) => {
    if (!world.open(x, z)) return false;
    for (const { s, r } of spines)
      if (nearest(s, [x, z, x, z]).gap < r) return false;
    return true;
  };
}

/** Pressed against another (pushed, or it walked into us): eased apart, half the overlap each (all of it if the
 * other is lying), never through a wall or off the rope. A lying one is not moved. */
function separate(a: Ruminant, world: RuminantWorld, seconds: number) {
  if (lying(a)) return;
  const c = clearance(a, world, a.x, a.z, a.heading);
  if (c.gap >= 0) return;
  let dx = c.px - c.qx;
  let dz = c.pz - c.qz;
  let d = Math.hypot(dx, dz);
  if (d < 1e-6) {
    dx = a.x - c.qx;
    dz = a.z - c.qz;
    d = Math.hypot(dx, dz);
    if (d < 1e-6) {
      dx = Math.cos(a.heading + Math.PI / 2);
      dz = -Math.sin(a.heading + Math.PI / 2);
      d = 1;
    }
  }
  const push = Math.min(-c.gap * (c.lying ? 1 : 0.5), 1.5 * seconds);
  const x = a.x + (dx / d) * push;
  const z = a.z + (dz / d) * push;
  const held =
    !a.tether || Math.hypot(x - a.tether.x, z - a.tether.z) <= a.tether.length;
  if (held && clearAt(world.open, x, z, a.heading, halfOf(a))) {
    a.x = x;
    a.z = z;
  }
}

const grassy = (world: RuminantWorld, x: number, z: number) =>
  world.grass?.(x, z) ?? true;

/** The nearest open grass to it (within its rope), or undefined. */
function grassNear(
  a: Ruminant,
  world: RuminantWorld,
): RuminantSpot | undefined {
  for (let r = 0.6; r <= 9; r += 0.6)
    for (let i = 0; i < 12; i++) {
      const ang =
        a.heading + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 6);
      const x = a.x + Math.cos(ang) * r;
      const z = a.z - Math.sin(ang) * r;
      const spot = onRope(a, { x, z });
      if (world.open(spot.x, spot.z) && grassy(world, spot.x, spot.z))
        return spot;
    }
  return undefined;
}

/** Where to stand to browse a bush or a branch: a body's length off it on open ground, facing it, so that reared up
 * its forefeet rest on it (not stood in the trunk). */
function browseSpot(
  a: Ruminant,
  world: RuminantWorld,
  bush: Browse,
): RuminantSpot {
  const half = halfOf(a);
  const from = Math.atan2(a.z - bush.z, a.x - bush.x);
  // Its muzzle (about its half-length ahead of its middle) just into the leaves' edge.
  const off = (bush.radius ?? 0) + half * 1.1 - 0.05;
  for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.4, -2.4, Math.PI]) {
    const ang = from + turn;
    const x = bush.x + Math.cos(ang) * off;
    const z = bush.z + Math.sin(ang) * off;
    const facing = Math.atan2(-(bush.z - z), bush.x - x);
    if (clearAt(world.open, x, z, facing, half)) return onRope(a, { x, z });
  }
  return onRope(a, openNear(world, { x: bush.x - off, z: bush.z }, a));
}

function moveTo(
  a: Ruminant,
  world: RuminantWorld,
  want: number,
  seconds: number,
  near = 0.2,
): boolean {
  // Still getting up: it does not go anywhere till it is on its feet.
  if (a.pose === 'rise' && world.clock < a.poseUntil) return false;
  if (a.pose === 'lie' || a.pose === 'kneel') {
    setPose(a, 'rise', world.clock, RUMINANT[a.look.kind].getUp);
    return false;
  }
  const raw = a.target;
  if (!raw) return true;
  const target = onRope(a, raw);
  const k = RUMINANT[a.look.kind];
  const dx = target.x - a.x;
  const dz = target.z - a.z;
  const far = Math.hypot(dx, dz);
  if (far < near) {
    a.target = undefined;
    a.stuck = 0;
    return true;
  }
  const half = k.half * a.look.size * ruminantGrowth(a.age);
  const way = steerHeading(
    a,
    openOf(a, world),
    a.x,
    a.z,
    Math.atan2(-dz, dx),
    half,
    Math.min(far, Math.max(0.8, a.speed * 0.6)),
  );
  if (way === undefined) {
    a.target = undefined;
    a.speed = 0;
    return true;
  }
  const running = want > k.trotFrom;
  let turn = way - a.heading;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const most = (running ? RUMINANT.turn.run : RUMINANT.turn.walk) * seconds;
  a.heading += Math.max(-most, Math.min(most, turn));
  const facing = Math.max(0.1, Math.cos(turn));
  const goal = Math.min(
    want * facing,
    Math.sqrt(2 * RUMINANT.accel.walk * far) + 0.05,
  );
  const accel = (running ? RUMINANT.accel.run : RUMINANT.accel.walk) * seconds;
  a.speed += Math.max(-accel * 2, Math.min(accel, goal - a.speed));
  const x = a.x + Math.cos(a.heading) * a.speed * seconds;
  const z = a.z - Math.sin(a.heading) * a.speed * seconds;
  const before = { x: a.x, z: a.z };
  // Into open ground, and not into another's body (if already pressed against one, only away from it).
  const room = clearance(a, world, a.x, a.z, a.heading).gap;
  // Already overlapping a closed place (it turned on the spot against a wall or a well): any step that keeps its
  // middle in the open is allowed, so it can walk out rather than stand stuck.
  const trapped = !clearAt(world.open, a.x, a.z, a.heading, half);
  const fits = (px: number, pz: number) => {
    if (
      trapped
        ? !world.open(px, pz)
        : !clearAt(world.open, px, pz, a.heading, half)
    )
      return false;
    const gap = clearance(a, world, px, pz, a.heading).gap;
    return gap >= 0 || gap > room;
  };
  // The rope holds it.
  const held = (px: number, pz: number) =>
    !a.tether ||
    Math.hypot(px - a.tether.x, pz - a.tether.z) <= a.tether.length;
  if ((fits(x, z) || !world.open(a.x, a.z)) && held(x, z)) {
    a.x = x;
    a.z = z;
  } else if (fits(x, a.z) && held(x, a.z)) a.x = x;
  else if (fits(a.x, z) && held(a.x, z)) a.z = z;
  else a.speed *= 0.3;
  const moved = Math.hypot(a.x - before.x, a.z - before.z);
  a.stuck =
    moved < want * seconds * 0.15
      ? a.stuck + seconds
      : Math.max(0, a.stuck - seconds);
  return false;
}

function slow(a: Ruminant, seconds: number) {
  a.speed = Math.max(0, a.speed - RUMINANT.accel.run * seconds);
}

function face(a: Ruminant, at: RuminantSpot, seconds: number, rate = 2.5) {
  let turn = Math.atan2(-(at.z - a.z), at.x - a.x) - a.heading;
  turn = Math.atan2(Math.sin(turn), Math.cos(turn));
  const most = rate * seconds;
  a.heading += Math.max(-most, Math.min(most, turn));
}

function nearestOf<T extends RuminantSpot>(
  spots: readonly T[],
  from: RuminantSpot,
) {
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

const inHours = (hour: number, span: { from: number; to: number }) =>
  span.from < span.to
    ? hour >= span.from && hour < span.to
    : hour >= span.from || hour < span.to;

/** Lie down there (walking to it first): front knees first, then the hind end. */
function settle(
  a: Ruminant,
  activity: 'ruminate' | 'rest' | 'sleep' | 'shelter',
  world: RuminantWorld,
  spot: RuminantSpot,
  seconds: number,
) {
  begin(a, activity, world.clock, seconds);
  // An ox lies beside its mate if it is down near by: the near ox on its left, the off ox on its right, both facing
  // the same way.
  const mate = mateOf(a, world);
  if (
    mate &&
    (mate.pose === 'lie' || mate.pose === 'kneel') &&
    Math.hypot(mate.x - a.x, mate.z - a.z) < 8
  ) {
    const left = mate.heading + (a.side === 'off' ? -1 : 1) * (Math.PI / 2);
    const gap = RUMINANT.pair.beside;
    a.target = onRope(
      a,
      openNear(
        world,
        {
          x: mate.x + Math.cos(left) * gap,
          z: mate.z - Math.sin(left) * gap,
        },
        a,
      ),
    );
    a.lookAt = {
      x: a.target.x + Math.cos(mate.heading) * 3,
      z: a.target.z - Math.sin(mate.heading) * 3,
    };
    return;
  }
  const r = roll(a) * 1.2;
  const ang = roll(a) * Math.PI * 2;
  a.target = onRope(
    a,
    openNear(
      world,
      { x: spot.x + Math.cos(ang) * r, z: spot.z + Math.sin(ang) * r },
      a,
    ),
  );
}

/** The nearest grown one of its own kind about. */
function nearestKin(
  a: Ruminant,
  world: RuminantWorld,
): RuminantOther | undefined {
  let best: RuminantOther | undefined;
  let far = Infinity;
  for (const o of world.herd) {
    if (o.kind !== a.look.kind || o.young) continue;
    const d = Math.hypot(o.x - a.x, o.z - a.z);
    if (d < far) {
      far = d;
      best = o;
    }
  }
  return best;
}

/** Its pair-mate, if it has one about. */
function mateOf(a: Ruminant, world: RuminantWorld): RuminantOther | undefined {
  return a.mate ? world.herd.find((o) => o.id === a.mate) : undefined;
}

/** Flies: the swish, ear flicks, skin twitches, head tosses, stamps and licks, by how bad they are here and now. */
function flies(a: Ruminant, world: RuminantWorld) {
  const load = flyLoad({
    hour: world.hour,
    day: world.day ?? 180,
    rain: world.rain,
    wind: world.wind ?? 1,
    nearWater: (world.water ?? []).some(
      (w) => Math.hypot(w.x - a.x, w.z - a.z) < 6,
    ),
    nearDung: Math.hypot(world.shed.x - a.x, world.shed.z - a.z) < 4,
  });
  stepFidgets(a.fidgets, load, world.clock, () => roll(a), {
    lying: lying(a),
    moving: a.speed > 0.1,
  });
  a.mood.swish = fidgetOn(a.fidgets, 'swish', world.clock) ? 1 : 0;
}

/** The next thing to do, when the last is over. */
function choose(a: Ruminant, world: RuminantWorld) {
  const { clock, hour } = world;
  const k = RUMINANT[a.look.kind];
  if (world.rain > k.shelterAt) {
    settle(a, 'shelter', world, world.shed, 120);
    return;
  }
  if (inHours(hour, RUMINANT.night)) {
    settle(a, roll(a) < 0.6 ? 'ruminate' : 'sleep', world, world.shed, 600);
    return;
  }
  // A young one: suckles when thirsty, plays, follows its mother.
  const mother = a.mother
    ? world.herd.find((o) => o.id === a.mother)
    : undefined;
  if (young(a) && mother) {
    if (!weaned(a) && a.thirst > 0.6) {
      begin(a, 'suckle', clock, between(a, RUMINANT.suckleFor) + 20);
      a.with = mother.id;
      return;
    }
    if (roll(a) < RUMINANT.play && a.tired < 0.7) {
      begin(a, 'play', clock, 8 + roll(a) * 15);
      return;
    }
    if (
      a.tired > 0.6 ||
      mother.activity === 'ruminate' ||
      mother.activity === 'rest'
    ) {
      settle(a, 'rest', world, mother, 60 + roll(a) * 120);
      return;
    }
    begin(a, 'follow', clock, 20 + roll(a) * 30);
    a.with = mother.id;
    return;
  }
  // Thirsty: to the trough or the water's edge.
  const water = nearestOf(world.water ?? [], a);
  if (water && a.parched > RUMINANT.drink.from) {
    begin(a, 'drink', clock, 90);
    a.target = onRope(a, openNear(world, water, a));
    a.lookAt = { x: water.x, z: water.z };
    return;
  }
  if (inHours(hour, RUMINANT.midday) && roll(a) < 0.7) {
    const shade = nearestOf(world.shade, a) ?? world.shed;
    settle(a, 'ruminate', world, shade, 180 + roll(a) * 240);
    return;
  }
  // Full: lie down and chew the cud (or stand to, now and then).
  if (a.rumen > 0.8 || a.tired > 0.8) {
    if (roll(a) < 0.75)
      settle(a, 'ruminate', world, a, RUMINANT.chewEmpty * a.rumen);
    else {
      begin(a, 'ruminate', clock, 60 + roll(a) * 60);
      setPose(a, 'chew', clock, Infinity);
    }
    return;
  }
  // Now and then a rub against a post or the tree.
  if (roll(a) < 0.08 && world.posts.length > 0) {
    begin(a, 'scratch', clock, 12);
    a.target = onRope(a, nearestOf(world.posts, a) ?? world.shed);
    return;
  }
  // A goat browses more than it grazes.
  const bush = a.look.kind === 'goat' ? nearestOf(world.browse, a) : undefined;
  if (bush && roll(a) < 0.6) {
    begin(a, 'browse', clock, 60 + roll(a) * 90);
    a.target = browseSpot(a, world, bush);
    a.lookAt = { x: bush.x, z: bush.z };
    return;
  }
  // An ox keeps near its mate: off after it first if it has wandered.
  const mate = mateOf(a, world);
  if (
    mate &&
    Math.hypot(mate.x - a.x, mate.z - a.z) > RUMINANT.pair.pull &&
    !a.tether
  ) {
    begin(a, 'walk', clock, 30);
    a.with = mate.id;
    return;
  }
  // A herd keeps together: strayed far from the nearest of its own kind, it walks back toward it before grazing on.
  const kin = nearestKin(a, world);
  if (
    kin &&
    !a.tether &&
    Math.hypot(kin.x - a.x, kin.z - a.z) > RUMINANT.herdReach[a.look.kind]
  ) {
    begin(a, 'walk', clock, 30);
    a.with = kin.id;
    return;
  }
  begin(a, 'graze', clock, 90 + roll(a) * 150);
}

/** Step it `seconds` on, changed in place. */
export function stepRuminant(
  a: Ruminant,
  world: RuminantWorld,
  seconds: number,
): void {
  const { clock, hour } = world;
  const k = RUMINANT[a.look.kind];
  const goat = a.look.kind === 'goat';
  a.calls.length = 0;
  a.kicks.length = 0;
  a.butts.length = 0;
  a.milked = 0;
  a.suckled = 0;
  const down = a.pose === 'lie';
  a.tired = Math.max(
    0,
    Math.min(1, a.tired + (down ? -seconds / 400 : seconds / 1500)),
  );
  if (young(a) && !weaned(a))
    a.thirst = Math.min(1, a.thirst + seconds / RUMINANT.thirstFill);
  else
    a.parched = Math.min(
      1,
      a.parched +
        (seconds / RUMINANT.drink.fill) *
          (inHours(hour, RUMINANT.midday) ? RUMINANT.drink.heat : 1),
    );
  // The udder fills between milkings (a day's milk over a day, quickened tenfold on the stage).
  if (a.lactating)
    a.udder = Math.min(
      a.yieldPerDay * 0.8,
      a.udder + (a.yieldPerDay / 86400) * 10 * seconds,
    );
  a.wet = Math.max(0, a.wet - seconds / RUMINANT.dry);
  a.balking = false;
  const mood = a.mood;
  mood.chew = false;
  mood.ears = 0.5;
  mood.tail = goat ? 0.6 : 0.1;
  mood.call = a.callUntil !== undefined && clock < a.callUntil;
  if (a.yoked) {
    // Under the yoke the team moves it; it still chews the cud standing at rest, and flicks at flies.
    mood.chew = a.speed < 0.05 && a.rumen > 0.2;
    if (mood.chew)
      a.rumen = Math.max(0, a.rumen - seconds / RUMINANT.chewEmpty);
    mood.ears = 0.55;
    flies(a, world);
    return;
  }

  // Who is about.
  let stranger:
    | { p: RuminantPerson; distance: number; closing: number }
    | undefined;
  for (const p of world.people) {
    const dx = a.x - p.x;
    const dz = a.z - p.z;
    const distance = Math.hypot(dx, dz);
    const closing = distance > 1e-6 ? (p.vx * dx + p.vz * dz) / distance : 0;
    if (!stranger || distance < stranger.distance)
      stranger = { p, distance, closing };
  }
  const myYoung = world.herd.filter((o) => o.mother === a.id);
  const fighting = a.activity === 'fight' || a.activity === 'threat';

  // Someone running at it: off at a run (a cow with her calf stands her ground instead).
  if (
    stranger &&
    stranger.closing > RUMINANT.charge &&
    stranger.distance < RUMINANT.fleeWithin &&
    a.activity !== 'flee' &&
    !(a.look.kind === 'cow' && myYoung.length > 0)
  ) {
    begin(a, 'flee', clock, 5);
    a.with = stranger.p.id;
    const away =
      Math.atan2(a.z - stranger.p.z, a.x - stranger.p.x) +
      (roll(a) - 0.5) * 0.8;
    a.target = onRope(
      a,
      openNear(
        world,
        { x: a.x + Math.cos(away) * 7, z: a.z + Math.sin(away) * 7 },
        a,
      ),
    );
    if (roll(a) < 0.5) a.calls.push(goat ? 'bleat' : 'snort');
  }

  // A cow with a young calf: a stranger near it gets her head lowered at them.
  if (
    a.look.kind === 'cow' &&
    stranger &&
    !stranger.p.known &&
    a.activity !== 'guard' &&
    a.activity !== 'milked' &&
    myYoung.some(
      (y) =>
        y.young &&
        Math.hypot(y.x - stranger.p.x, y.z - stranger.p.z) < RUMINANT.guardNear,
    )
  ) {
    begin(a, 'guard', clock, 6);
    a.with = stranger.p.id;
  }

  // A dog about: an ox (or a bold cow) paws and snorts at it, head low; goats run; a cow with a young calf faces it.
  let dog: { d: RuminantDog; distance: number; closing: number } | undefined;
  for (const d of world.dogs ?? []) {
    const dx = a.x - d.x;
    const dz = a.z - d.z;
    const distance = Math.hypot(dx, dz);
    const closing = distance > 1e-6 ? (d.vx * dx + d.vz * dz) / distance : 0;
    if (!dog || distance < dog.distance) dog = { d, distance, closing };
  }
  if (
    dog &&
    dog.distance < RUMINANT.bluff.near &&
    (dog.closing > 0.3 || dog.distance < RUMINANT.bluff.near * 0.6) &&
    a.activity !== 'flee' &&
    a.activity !== 'bluff' &&
    a.activity !== 'guard' &&
    !fighting
  ) {
    const mine = myYoung.some((y) => y.young);
    if (a.look.kind === 'goat' || young(a)) {
      begin(a, 'flee', clock, 5);
      a.with = dog.d.id;
      const away = Math.atan2(a.z - dog.d.z, a.x - dog.d.x);
      a.target = onRope(
        a,
        openNear(
          world,
          { x: a.x + Math.cos(away) * 7, z: a.z + Math.sin(away) * 7 },
          a,
        ),
      );
      a.calls.push(goat ? 'bleat' : 'moo');
    } else if (mine) {
      begin(a, 'guard', clock, 6);
      a.with = dog.d.id;
    } else if (
      (a.look.ox || a.temper === 'bold') &&
      clock - (a.met[dog.d.id] ?? -Infinity) > RUMINANT.bluff.again
    ) {
      begin(a, 'bluff', clock, between(a, RUMINANT.bluff.for));
      a.with = dog.d.id;
    }
  }

  // People handling it: washed, led on its rope, patted.
  const handled = (
    act: { by: string; target: string } | undefined,
  ): RuminantPerson | undefined =>
    act && act.target === a.id
      ? (world.people.find((p) => p.id === act.by) ?? {
          id: act.by,
          x: a.x,
          z: a.z,
          vx: 0,
          vz: 0,
          known: true,
        })
      : undefined;
  if (handled(world.wash) && a.activity !== 'bathe') {
    begin(a, 'bathe', clock, 1);
  } else if (world.lead?.target === a.id && a.activity !== 'led') {
    begin(a, 'led', clock, 1);
  } else {
    const patter = handled(world.pat);
    if (patter && a.activity !== 'patted' && a.activity !== 'flee') {
      if (a.temper === 'placid' || (patter.known && a.temper !== 'nervous')) {
        begin(a, 'patted', clock, 1);
        a.with = patter.id;
      } else if (a.activity !== 'graze' || !a.target) {
        // Not having it: a toss of the head and a step away.
        startFidget(a.fidgets, 'headToss', clock, roll(a) < 0.5 ? 1 : -1);
        begin(a, 'graze', clock, 20);
        const away = Math.atan2(a.z - patter.z, a.x - patter.x);
        a.target = onRope(
          a,
          openNear(
            world,
            { x: a.x + Math.cos(away) * 1.5, z: a.z + Math.sin(away) * 1.5 },
            a,
          ),
        );
      }
    }
  }

  // An ox idle by its mate: now and then it licks its head and neck.
  {
    const mate = mateOf(a, world);
    if (
      mate &&
      (a.activity === 'graze' || a.activity === 'rest') &&
      !lying(a) &&
      mate.pose !== 'lie' &&
      mate.pose !== 'kneel' &&
      Math.hypot(mate.x - a.x, mate.z - a.z) < RUMINANT.pair.pull &&
      roll(a) < (RUMINANT.pair.groomChance / 60) * seconds
    ) {
      begin(a, 'groom', clock, between(a, RUMINANT.pair.groomFor));
      a.with = mate.id;
    }
  }

  // Milked: someone squatting at her side.
  const milker = world.milker
    ? world.people.find((p) => p.id === world.milker?.by)
    : undefined;
  if (
    milker &&
    a.lactating &&
    a.activity !== 'milked' &&
    a.activity !== 'flee' &&
    !fighting &&
    Math.hypot(milker.x - a.x, milker.z - a.z) < 1 + k.half
  ) {
    begin(a, 'milked', clock, 600);
    a.with = milker.id;
    a.letDown = 0;
  }

  // Fodder thrown down: she comes for it.
  const fodder = nearestOf(
    world.fodder.filter((f) => f.bites > 0),
    a,
  );
  const calm =
    a.activity !== 'flee' &&
    a.activity !== 'milked' &&
    a.activity !== 'eat' &&
    a.activity !== 'guard' &&
    a.activity !== 'suckle' &&
    a.activity !== 'nurse' &&
    !fighting &&
    a.activity !== 'retreat';
  if (
    fodder &&
    calm &&
    a.rumen < 0.9 &&
    Math.hypot(fodder.x - a.x, fodder.z - a.z) < 10 &&
    !(young(a) && !weaned(a))
  ) {
    begin(a, 'eat', clock, 60);
    a.target = onRope(a, { x: fodder.x, z: fodder.z });
  }

  // A goat at another goat: a stare, and if it is met, a fight. A cow shoves a lower one aside at fodder.
  if (calm && !young(a) && a.activity !== 'eat') {
    for (const o of world.herd) {
      if (o.young || o.kind !== a.look.kind) continue;
      const d = Math.hypot(o.x - a.x, o.z - a.z);
      // Answering a challenge.
      if (
        goat &&
        o.with === a.id &&
        (o.activity === 'threat' || o.activity === 'fight')
      ) {
        if (a.rank < o.rank - 0.5 && a.look.sex === 'female') {
          // Far outranked: it gives way at once.
          begin(a, 'retreat', clock, 4);
          a.with = o.id;
          a.target = openNear(
            world,
            { x: a.x + (a.x - o.x) * 2, z: a.z + (a.z - o.z) * 2 },
            a,
          );
        } else {
          begin(a, 'fight', clock, 30);
          a.with = o.id;
          a.stamina = 0.5 + a.rank * 0.5 + (a.look.sex === 'male' ? 0.3 : 0);
          a.met[o.id] = clock;
        }
        break;
      }
      if (
        goat &&
        d < RUMINANT.fightNear &&
        clock - (a.met[o.id] ?? -Infinity) > RUMINANT.fightAgain &&
        o.activity !== 'fight' &&
        o.activity !== 'threat' &&
        !lying(a)
      ) {
        const keen =
          (a.look.sex === 'male' ? 0.25 : 0.03) * (a.temper === 'bold' ? 2 : 1);
        if (roll(a) < seconds * keen) {
          begin(a, 'threat', clock, RUMINANT.threatFor + 30);
          a.with = o.id;
          a.met[o.id] = clock;
          a.stamina = 0.5 + a.rank * 0.5 + (a.look.sex === 'male' ? 0.3 : 0);
          a.calls.push('snort');
          break;
        }
      }
    }
  }

  // People about: a stranger walking by is watched, head up and ears forward, and stepped away from if they come
  // close; someone it knows standing still in the field it walks up to (they may have something); a calf or kid
  // creeps up to anyone standing still to sniff at them, and bolts if they move.
  if (
    stranger &&
    calm &&
    !lying(a) &&
    a.activity !== 'watch' &&
    a.activity !== 'approach' &&
    a.activity !== 'nibble' &&
    a.activity !== 'patted' &&
    a.activity !== 'led'
  ) {
    const moving = Math.hypot(stranger.p.vx, stranger.p.vz);
    if (
      !stranger.p.known &&
      !young(a) &&
      moving > 0.3 &&
      stranger.distance < RUMINANT.people.watch
    ) {
      begin(a, 'watch', clock, between(a, RUMINANT.people.watchFor));
      a.with = stranger.p.id;
    } else if (
      moving < 0.1 &&
      stranger.distance > RUMINANT.people.near * 1.4 &&
      ((young(a) && stranger.distance < RUMINANT.people.curious) ||
        (stranger.p.known &&
          !young(a) &&
          stranger.distance < RUMINANT.people.toOwner)) &&
      roll(a) < seconds * (young(a) ? 0.04 : 0.015)
    ) {
      begin(a, 'approach', clock, 20);
      a.with = stranger.p.id;
    }
  }

  // A goat standing by someone still: a nibble at their clothes.
  if (
    goat &&
    calm &&
    a.activity !== 'nibble' &&
    stranger &&
    stranger.distance < 1.2 &&
    Math.hypot(stranger.p.vx, stranger.p.vz) < 0.1 &&
    !lying(a) &&
    roll(a) < seconds * 0.05
  ) {
    begin(a, 'nibble', clock, 6);
    a.with = stranger.p.id;
  }

  // A young one wandered off: its mother calls, it bleats back and comes.
  if (myYoung.length > 0 && calm && roll(a) < seconds * 0.2) {
    const far = myYoung.find(
      (y) => Math.hypot(y.x - a.x, y.z - a.z) > RUMINANT.callFar,
    );
    if (far) {
      a.calls.push(k.call);
      // Lying, she calls lying down, head up; standing, she stops to call.
      if (lying(a)) a.callUntil = clock + 1.5;
      else setPose(a, 'call', clock, 1.5);
      a.lookAt = { x: far.x, z: far.z };
    }
  }

  const ownEnd =
    a.activity === 'flee' ||
    a.activity === 'milked' ||
    a.activity === 'fight' ||
    a.activity === 'threat' ||
    a.activity === 'suckle' ||
    a.activity === 'guard' ||
    a.activity === 'bluff' ||
    a.activity === 'patted' ||
    a.activity === 'led' ||
    a.activity === 'bathe' ||
    a.activity === 'nurse';
  const rainNow = world.rain > k.shelterAt && a.activity !== 'shelter';
  const nightNow =
    inHours(hour, RUMINANT.night) &&
    a.activity !== 'shelter' &&
    a.activity !== 'ruminate' &&
    a.activity !== 'sleep';
  if ((!ownEnd && clock >= a.until) || ((rainNow || nightNow) && !ownEnd))
    choose(a, world);

  // Its mate licking its head: it stands still for it, ears relaxed, eyes half shut.
  const groomed =
    !lying(a) &&
    a.activity === 'graze' &&
    world.herd.some(
      (o) => o.id === a.mate && o.activity === 'groom' && o.with === a.id,
    );
  switch (a.activity) {
    case 'graze': {
      if (groomed) {
        slow(a, seconds);
        a.target = undefined;
        if (a.pose !== 'stand') setPose(a, 'stand', clock, 0);
        mood.ears = 0.7;
        mood.chew = true;
        a.until = Math.max(a.until, clock + 1);
        break;
      }
      if (!grassy(world, a.x, a.z) && a.pose !== 'lie' && a.pose !== 'kneel') {
        // Nothing to eat here (a road, mud, a floor): off at a walk to the nearest grass.
        if (!a.target || !grassy(world, a.target.x, a.target.z))
          a.target = grassNear(a, world);
        if (!a.target) {
          a.until = clock;
          break;
        }
        if (
          moveTo(a, world, pace(a, k.speed.walk), seconds, 0.2) ||
          a.stuck > RUMINANT.stuckFor
        )
          a.target = undefined;
        setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        break;
      }
      // Head down, tearing at the grass, a slow step every few seconds.
      a.rumen = Math.min(1, a.rumen + seconds / RUMINANT.grazeFill);
      if (!a.target || moveTo(a, world, pace(a, k.speed.graze), seconds, 0.1)) {
        if (!a.target && roll(a) < seconds * 0.25) {
          const ang = a.heading + (roll(a) - 0.5) * 1.6;
          const step = onRope(
            a,
            openNear(
              world,
              { x: a.x + Math.cos(ang) * 0.6, z: a.z - Math.sin(ang) * 0.6 },
              a,
            ),
          );
          // A step on to more grass (turning back at the edge of it).
          if (grassy(world, step.x, step.z)) a.target = step;
        }
        if (a.pose !== 'rise' || clock >= a.poseUntil)
          if (a.pose !== 'graze') setPose(a, 'graze', clock, 0);
      }
      if (a.pose === 'rise' && clock < a.poseUntil) break;
      if (a.pose !== 'graze' && a.pose !== 'call')
        setPose(a, 'graze', clock, 0);
      if (a.rumen >= 1) a.until = clock;
      break;
    }
    case 'browse': {
      a.rumen = Math.min(1, a.rumen + seconds / (RUMINANT.grazeFill * 0.8));
      const bush = a.lookAt ? nearestOf(world.browse, a.lookAt) : undefined;
      if (a.target) {
        if (
          moveTo(a, world, pace(a, k.speed.walk * 0.7), seconds) ||
          a.stuck > RUMINANT.stuckFor
        )
          a.target = undefined;
        else setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        break;
      }
      slow(a, seconds);
      if (bush) face(a, bush, seconds);
      // Mostly at the leaves it can reach standing; for the ones above its head, now and then up on its hind legs a
      // few seconds, forelegs against the bush, and down again.
      const head = RUMINANT.browseHead * a.look.size * ruminantGrowth(a.age);
      const high = bush !== undefined && bush.y > head + 0.1;
      if (a.pose !== 'browse' && a.pose !== 'rearBrowse')
        setPose(a, 'browse', clock, between(a, RUMINANT.browseDown));
      else if (clock >= a.poseUntil) {
        if (a.pose === 'browse' && high)
          setPose(a, 'rearBrowse', clock, between(a, RUMINANT.browseUp));
        else setPose(a, 'browse', clock, between(a, RUMINANT.browseDown));
      }
      mood.tail = 0.8;
      if (a.rumen >= 1) a.until = clock;
      break;
    }
    case 'walk':
    case 'follow': {
      const mother = a.with
        ? world.herd.find((o) => o.id === a.with)
        : undefined;
      if (mother) {
        const far = Math.hypot(mother.x - a.x, mother.z - a.z);
        // Off after her once it has fallen well behind, and on till it is close again (not stopping and starting
        // at one distance as she grazes along).
        const going = a.pose === 'walk';
        if (
          far > RUMINANT.followNear ||
          (going && far > RUMINANT.followNear * 0.4)
        ) {
          a.target = { x: mother.x, z: mother.z };
          moveTo(
            a,
            world,
            pace(a, far > RUMINANT.callFar ? k.speed.trot : k.speed.walk),
            seconds,
            RUMINANT.followNear * 0.35,
          );
          setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
          if (far > RUMINANT.callFar && roll(a) < seconds * 0.6)
            a.calls.push(k.call);
        } else {
          slow(a, seconds);
          // Nibbling at what its mother eats.
          if (a.pose !== 'graze' && a.pose !== 'sniff')
            setPose(a, roll(a) < 0.5 ? 'graze' : 'sniff', clock, 0);
        }
      }
      break;
    }
    case 'ruminate':
    case 'rest':
    case 'sleep':
    case 'shelter': {
      if (a.target) {
        if (
          moveTo(a, world, pace(a, k.speed.walk), seconds, 0.3) ||
          a.stuck > RUMINANT.stuckFor
        ) {
          a.target = undefined;
          if ((a.activity !== 'shelter' || world.rain > 0) && !a.lookAt)
            setPose(a, 'kneel', clock, k.lieDown);
        } else setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        break;
      }
      slow(a, seconds);
      // Beside its mate: turned the same way before it goes down.
      if (a.lookAt && a.pose !== 'kneel' && a.pose !== 'lie') {
        face(a, a.lookAt, seconds);
        const turn =
          Math.atan2(-(a.lookAt.z - a.z), a.lookAt.x - a.x) - a.heading;
        if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > 0.2) {
          if (a.pose !== 'stand') setPose(a, 'stand', clock, 0);
          break;
        }
        a.lookAt = undefined;
      }
      if (a.pose === 'kneel' && clock >= a.poseUntil)
        setPose(a, 'lie', clock, 0);
      if (
        a.pose !== 'kneel' &&
        a.pose !== 'lie' &&
        a.pose !== 'chew' &&
        a.pose !== 'call'
      )
        setPose(a, 'kneel', clock, k.lieDown);
      if (a.activity === 'ruminate' || a.activity === 'shelter') {
        mood.chew = true;
        a.rumen = Math.max(0, a.rumen - seconds / RUMINANT.chewEmpty);
        if (a.rumen <= 0.05 && a.activity === 'ruminate')
          a.until = Math.min(a.until, clock);
      }
      if (a.activity === 'shelter' && world.rain < k.shelterAt * 0.5)
        a.until = Math.min(a.until, clock);
      mood.tail = 0;
      break;
    }
    case 'suckle': {
      // Under its mother's belly, head up to the udder, butting at it, tail wagging hard.
      const mother = world.herd.find((o) => o.id === a.with);
      if (!mother || a.thirst <= 0.02) {
        begin(a, 'play', clock, 6);
        break;
      }
      // She is lying down: it noses at her head and bleats till she gets up (it never suckles her lying).
      if (
        mother.pose === 'lie' ||
        mother.pose === 'kneel' ||
        mother.pose === 'rise'
      ) {
        const reach = mother.half * 0.9;
        const head = {
          x: mother.x + Math.cos(mother.heading) * reach,
          z: mother.z - Math.sin(mother.heading) * reach,
        };
        a.until = Math.max(a.until, clock + 5);
        if (Math.hypot(head.x - a.x, head.z - a.z) > halfOf(a) * 1.2) {
          a.target = head;
          moveTo(a, world, pace(a, k.speed.walk), seconds, halfOf(a));
          setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        } else {
          slow(a, seconds);
          face(a, head, seconds, 3);
          if (a.pose !== 'sniff') setPose(a, 'sniff', clock, 0);
          if (roll(a) < seconds * 0.15) a.calls.push(k.call);
        }
        mood.tail = 0.6;
        break;
      }
      const side = (a.seed & 1) === 0 ? 1 : -1;
      // Beside her flank, head to her udder (between her hind legs, from the side).
      const h = mother.heading;
      const behind = k.half * 0.4;
      const spot = {
        x: mother.x - Math.cos(h) * behind + Math.sin(h) * side * 0.3,
        z: mother.z + Math.sin(h) * behind + Math.cos(h) * side * 0.3,
      };
      const far = Math.hypot(spot.x - a.x, spot.z - a.z);
      if (far > 0.12 && a.pose !== 'suckle') {
        a.target = spot;
        moveTo(a, world, pace(a, k.speed.walk), seconds, 0.1);
        setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        if (clock >= a.until) begin(a, 'follow', clock, 20);
        break;
      }
      slow(a, seconds);
      // Facing the way she faces, a little in, so its head reaches under her.
      face(
        a,
        {
          x: a.x + Math.cos(h + side * 0.5),
          z: a.z - Math.sin(h + side * 0.5),
        },
        seconds,
        3,
      );
      if (a.pose !== 'suckle')
        setPose(a, 'suckle', clock, between(a, RUMINANT.suckleFor));
      a.thirst = Math.max(0, a.thirst - seconds / 25);
      mood.tail = 1;
      if (clock >= a.poseUntil) begin(a, 'play', clock, 8);
      break;
    }
    case 'nurse': {
      // Standing for her young: still, chewing, turning her head to sniff at it.
      slow(a, seconds);
      const y = world.herd.find((o) => o.id === a.with);
      if (!y || y.activity !== 'suckle') {
        // Done: she licks it over, head and neck, before she goes back to grazing.
        if (y && !lying(a) && a.look.kind === 'cow') {
          begin(a, 'groom', clock, between(a, RUMINANT.pair.groomFor) * 0.5);
          a.with = y.id;
        } else {
          a.until = clock;
          a.activity = 'graze';
        }
        break;
      }
      if (a.pose !== 'sniff' && a.pose !== 'stand')
        setPose(a, 'stand', clock, 0);
      if (roll(a) < seconds * 0.2)
        setPose(a, a.pose === 'sniff' ? 'stand' : 'sniff', clock, 3);
      a.lookAt = { x: y.x, z: y.z };
      if (a.lactating && a.udder > 0) {
        const drink = Math.min(a.udder, k.milkRate * 0.8 * seconds);
        a.udder -= drink;
        a.suckled += drink;
        // Suckling brings her milk down: a milking just after needs little let-down.
        a.letDown = Math.max(a.letDown, k.letDown);
      }
      mood.chew = true;
      break;
    }
    case 'play': {
      // A calf: a mad race with a buck and a kick of its heels, tail up. A kid: a caper (straight up with a twist), a
      // scramble onto its lying mother, a head-butt with another young one.
      mood.tail = 1;
      const mother = a.mother
        ? world.herd.find((o) => o.id === a.mother)
        : undefined;
      const mate = world.herd.find(
        (o) =>
          o.young && o.id !== a.id && Math.hypot(o.x - a.x, o.z - a.z) < 2.5,
      );
      if (a.target) {
        const arrived =
          moveTo(
            a,
            world,
            pace(a, roll(a) < 0.5 ? k.speed.gallop * 0.6 : k.speed.trot),
            seconds,
            0.3,
          ) || a.stuck > RUMINANT.stuckFor;
        if (arrived) {
          a.target = undefined;
          // At the end of a dash: a buck or a caper half the time; else it pulls up and stands a moment.
          if (roll(a) < 0.5)
            setPose(a, goat ? 'caper' : 'buck', clock, goat ? 0.6 : 0.5);
          else setPose(a, 'stand', clock, 1 + roll(a) * 2);
        } else if (a.pose !== 'buck' || clock >= a.poseUntil)
          setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        // A buck mid-race now and then (a gallop's worth of strides between).
        if (
          !goat &&
          a.gait !== 'walk' &&
          roll(a) < seconds * 0.15 &&
          a.pose === 'walk'
        )
          setPose(a, 'buck', clock, 0.5);
        break;
      }
      slow(a, seconds);
      // Up on its mother's back: off again if she gets up or moves out from under it.
      if (
        a.pose === 'climb' &&
        (!mother ||
          mother.pose !== 'lie' ||
          Math.hypot(mother.x - a.x, mother.z - a.z) > mother.half * 0.8)
      )
        setPose(a, 'stand', clock, 0.5);
      if (clock < a.poseUntil) break;
      const r = roll(a);
      if (goat && mother && mother.pose === 'lie' && r < 0.25) {
        // Up onto its mother's back as she lies chewing.
        if (Math.hypot(mother.x - a.x, mother.z - a.z) > 0.3)
          a.target = { x: mother.x, z: mother.z };
        else setPose(a, 'climb', clock, 4);
      } else if (mate && r < 0.5) {
        // Head to head with the other young one.
        face(a, mate, seconds * 20);
        setPose(a, goat ? 'rear' : 'push', clock, 1.2);
        if (Math.hypot(mate.x - a.x, mate.z - a.z) < 0.8) a.butts.push(mate.id);
        else a.target = { x: mate.x, z: mate.z };
      } else if (r < 0.75) {
        // A dash off round its mother, or anywhere near.
        const centre = mother ?? a;
        const ang = roll(a) * Math.PI * 2;
        a.target = onRope(
          a,
          openNear(
            world,
            {
              x: centre.x + Math.cos(ang) * 4,
              z: centre.z + Math.sin(ang) * 4,
            },
            a,
          ),
        );
      } else setPose(a, goat ? 'caper' : 'buck', clock, goat ? 0.6 : 0.5);
      break;
    }
    case 'eat': {
      const f = nearestOf(
        world.fodder.filter((each) => each.bites > 0),
        a,
      );
      if (!f) {
        a.until = clock;
        a.activity = 'graze';
        break;
      }
      const far = Math.hypot(f.x - a.x, f.z - a.z);
      if (far > k.half + 0.2) {
        a.target = onRope(a, { x: f.x, z: f.z });
        moveTo(
          a,
          world,
          pace(a, far > 3 ? k.speed.trot : k.speed.walk),
          seconds,
          k.half + 0.15,
        );
        setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        break;
      }
      slow(a, seconds);
      face(a, f, seconds);
      if (a.pose !== 'graze') setPose(a, 'graze', clock, 2.5);
      if (clock >= a.poseUntil) {
        f.bites -= 1;
        a.rumen = Math.min(1, a.rumen + 0.12);
        setPose(a, 'graze', clock, 2.5);
      }
      // A cow shoves a goat (or a lower cow) off her fodder.
      for (const o of world.herd) {
        if (
          o.activity === 'eat' &&
          !o.young &&
          Math.hypot(o.x - a.x, o.z - a.z) < k.half + 0.6 &&
          (a.look.kind === 'cow'
            ? o.kind === 'goat' || o.rank < a.rank
            : o.kind === 'goat' && o.rank < a.rank - 0.2) &&
          roll(a) < seconds * 0.5
        ) {
          setPose(a, 'butt', clock, 0.6);
          a.butts.push(o.id);
          break;
        }
      }
      break;
    }
    case 'shove':
    case 'retreat': {
      // Given way: off out of it, head low.
      if (
        !a.target ||
        moveTo(a, world, pace(a, k.speed.walk * 1.3), seconds) ||
        a.stuck > RUMINANT.stuckFor
      )
        if (clock >= a.until) begin(a, 'graze', clock, 60);
      setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
      mood.ears = 0.2;
      mood.tail = 0;
      break;
    }
    case 'milked': {
      // Standing for milking, chewing; the milk comes once it is let down.
      slow(a, seconds);
      const p = world.people.find((each) => each.id === a.with);
      if (
        !p ||
        !world.milker ||
        world.milker.by !== p.id ||
        Math.hypot(p.x - a.x, p.z - a.z) > 1.4 + k.half
      ) {
        begin(a, 'graze', clock, 60);
        break;
      }
      if (a.pose !== 'stand' && a.pose !== 'kick')
        setPose(a, 'stand', clock, 0);
      mood.chew = true;
      a.letDown += seconds * (p.known ? 1 : 0.5);
      if (a.letDown >= k.letDown && a.udder > 0) {
        const take = Math.min(a.udder, k.milkRate * seconds);
        a.udder -= take;
        a.milked += take;
      }
      // A nervous one, handled by a stranger or milked dry, may kick.
      const fretful = a.temper === 'nervous' && (!p.known || a.udder < 0.05);
      if (
        fretful &&
        a.pose !== 'kick' &&
        roll(a) < seconds * RUMINANT.kickChance
      ) {
        setPose(a, 'kick', clock, 0.5);
        a.kicks.push(p.id);
        a.calls.push('kick');
      }
      if (a.pose === 'kick' && clock >= a.poseUntil)
        setPose(a, 'stand', clock, 0);
      break;
    }
    case 'flee': {
      const arrived =
        !a.target ||
        moveTo(a, world, pace(a, k.speed.gallop * 0.7), seconds, 0.4);
      setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
      mood.tail = goat ? 1 : 0.6;
      mood.ears = 0.8;
      if (arrived || a.stuck > RUMINANT.stuckFor || clock >= a.until)
        begin(a, 'graze', clock, 40);
      break;
    }
    case 'guard': {
      // Head lowered at the stranger (or a dog), a stamp, a snort; if they come on, a short rush at them.
      const p =
        world.people.find((each) => each.id === a.with) ??
        world.dogs?.find((each) => each.id === a.with);
      if (!p) {
        begin(a, 'graze', clock, 30);
        break;
      }
      const far = Math.hypot(p.x - a.x, p.z - a.z);
      a.lookAt = { x: p.x, z: p.z };
      face(a, p, seconds, 3);
      mood.ears = 0.3;
      mood.tail = 0.4;
      if (far < 2 && a.pose !== 'butt') {
        a.target = { x: p.x, z: p.z };
        moveTo(a, world, pace(a, k.speed.trot), seconds, 0.8);
        if (far < 1.2) {
          setPose(a, 'butt', clock, 0.6);
          a.butts.push(p.id);
        }
      } else {
        slow(a, seconds);
        if (a.pose !== 'threat' && a.pose !== 'butt')
          setPose(a, 'threat', clock, 0);
      }
      if (a.pose === 'butt' && clock >= a.poseUntil)
        setPose(a, 'threat', clock, 0);
      if (roll(a) < seconds * 0.5) a.calls.push('snort');
      if (far > RUMINANT.guardNear * 2 || clock >= a.until)
        begin(a, 'graze', clock, 30);
      break;
    }
    case 'threat':
    case 'fight': {
      const o = world.herd.find((each) => each.id === a.with);
      if (!o || o.activity === 'retreat' || o.activity === 'flee') {
        // It has given way: a short chase after it, then back to eating.
        begin(a, 'graze', clock, 30);
        break;
      }
      const far = Math.hypot(o.x - a.x, o.z - a.z);
      a.lookAt = { x: o.x, z: o.z };
      mood.ears = 0.3;
      mood.tail = 1;
      // Squared up head to head: the horns meet, the bodies a neck's length apart.
      const gap = halfOf(a) * 2.6;
      if (far > gap + 0.25) {
        a.target = { x: o.x, z: o.z };
        moveTo(a, world, pace(a, k.speed.walk), seconds, gap);
        setPose(a, 'threat', a.pose === 'threat' ? a.poseStart : clock, 0);
        break;
      }
      slow(a, seconds);
      face(a, o, seconds, 4);
      if (a.activity === 'threat') {
        // The stare: head lowered, side on a moment; then on, if it is met.
        if (a.pose !== 'threat')
          setPose(a, 'threat', clock, RUMINANT.threatFor);
        if (o.activity === 'fight' && clock >= a.poseUntil) {
          a.activity = 'fight';
          setPose(a, 'rear', clock, RUMINANT.rearFor);
        }
        if (clock >= a.until) begin(a, 'graze', clock, 30);
        break;
      }
      // Bouts: rear up on the hind legs, drop and clash, then shove head to head. Each one costs stamina. One of
      // the two leads each bout and the other meets it: rearing with it (or braced, head low, to take its clash),
      // clashing as it lands, shoving as it shoves.
      const leads = o.activity !== 'fight' || a.id < o.id;
      if (!leads) {
        const bracing = (Math.floor(clock / 6) + a.seed) % 3 === 0;
        const want: RuminantPose =
          o.pose === 'rear'
            ? bracing
              ? 'threat'
              : 'rear'
            : o.pose === 'clash'
              ? 'clash'
              : o.pose === 'push'
                ? 'push'
                : a.pose;
        if (a.pose !== want) {
          if (a.pose === 'push') a.stamina -= 0.05 + roll(a) * 0.05;
          setPose(
            a,
            want,
            clock,
            want === 'rear'
              ? RUMINANT.rearFor
              : want === 'clash'
                ? RUMINANT.clashFor
                : 0,
          );
          if (want === 'clash') {
            a.butts.push(o.id);
            a.stamina -= 0.12 + (1 - a.rank) * 0.12 + roll(a) * 0.08;
          }
        }
      } else {
        if (a.pose === 'threat' || a.pose === 'stand' || a.pose === 'walk')
          setPose(a, 'rear', clock, RUMINANT.rearFor);
        if (clock >= a.poseUntil) {
          if (a.pose === 'rear') {
            setPose(a, 'clash', clock, RUMINANT.clashFor);
            a.calls.push('clash');
            a.butts.push(o.id);
            a.stamina -= 0.12 + (1 - a.rank) * 0.12 + roll(a) * 0.08;
          } else if (a.pose === 'clash') {
            setPose(a, 'push', clock, between(a, RUMINANT.pushFor));
          } else {
            a.stamina -= 0.05 + roll(a) * 0.05;
            setPose(a, 'rear', clock, RUMINANT.rearFor);
          }
        }
      }
      // Had enough: turns away and goes.
      if (a.stamina <= 0) {
        begin(a, 'retreat', clock, 6);
        a.with = o.id;
        const away = Math.atan2(a.z - o.z, a.x - o.x);
        a.target = onRope(
          a,
          openNear(
            world,
            { x: a.x + Math.cos(away) * 4, z: a.z + Math.sin(away) * 4 },
            a,
          ),
        );
        a.rank = Math.max(0, a.rank - 0.05);
      }
      break;
    }
    case 'nibble': {
      // Nosing at someone's clothes, nibbling the hem.
      const p = world.people.find((each) => each.id === a.with);
      if (!p || clock >= a.until) {
        begin(a, 'graze', clock, 30);
        break;
      }
      const far = Math.hypot(p.x - a.x, p.z - a.z);
      if (far > k.half + 0.25) {
        a.target = { x: p.x, z: p.z };
        moveTo(a, world, pace(a, k.speed.walk), seconds, k.half + 0.2);
        setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
      } else {
        slow(a, seconds);
        face(a, p, seconds, 3);
        if (a.pose !== 'sniff') setPose(a, 'sniff', clock, 0);
      }
      break;
    }
    case 'bathe': {
      // Standing in the water to be washed: still, ears easy, chewing.
      if (!world.wash || world.wash.target !== a.id) {
        a.until = clock;
        break;
      }
      slow(a, seconds);
      a.target = undefined;
      if (a.pose !== 'stand') setPose(a, 'stand', clock, 0);
      a.wet = 1;
      a.until = clock + 1;
      mood.ears = 0.6;
      mood.chew = true;
      break;
    }
    case 'led': {
      // On its nose rope behind the hand, at their walk; pulled at a run, it plants its feet, head up against the rope.
      const lead = world.lead;
      if (!lead || lead.target !== a.id) {
        a.until = clock;
        break;
      }
      a.until = clock + 1;
      const hand = { x: lead.x, z: lead.z };
      a.lookAt = hand;
      if (lead.speed > RUMINANT.leadBalk) {
        a.balking = true;
        slow(a, seconds);
        a.target = undefined;
        if (a.pose !== 'stand') setPose(a, 'stand', clock, 0);
        mood.ears = 0.2;
        break;
      }
      const far = Math.hypot(hand.x - a.x, hand.z - a.z);
      if (far > RUMINANT.leadBehind + halfOf(a)) {
        a.target = hand;
        moveTo(
          a,
          world,
          Math.min(Math.max(lead.speed, 0.4), pace(a, k.speed.walk) * 1.2),
          seconds,
          RUMINANT.leadBehind + halfOf(a),
        );
        setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
      } else {
        a.target = undefined;
        slow(a, seconds);
        face(a, hand, seconds);
        if (a.pose !== 'stand') setPose(a, 'stand', clock, 0);
      }
      break;
    }
    case 'patted': {
      // Leaning into the hand on its neck, ears easy, eyes half shut.
      const p = world.people.find((each) => each.id === a.with);
      if (!world.pat || world.pat.target !== a.id) {
        a.until = clock;
        break;
      }
      a.until = clock + 1;
      slow(a, seconds);
      if (p) a.lookAt = { x: p.x, z: p.z };
      if (a.pose !== 'stand') setPose(a, 'stand', clock, 0);
      mood.ears = 0.75;
      mood.chew = true;
      break;
    }
    case 'watch': {
      // Head up and ears forward at a stranger going by; too close, a few steps away, still watching.
      const p = world.people.find((each) => each.id === a.with);
      if (!p) {
        a.until = clock;
        break;
      }
      a.lookAt = { x: p.x, z: p.z };
      mood.ears = 1;
      const far = Math.hypot(p.x - a.x, p.z - a.z);
      if (far < RUMINANT.people.near && !a.target) {
        const away = Math.atan2(a.z - p.z, a.x - p.x);
        a.target = onRope(
          a,
          openNear(
            world,
            { x: a.x + Math.cos(away) * 1.5, z: a.z + Math.sin(away) * 1.5 },
            a,
          ),
        );
      }
      if (a.target) {
        if (
          moveTo(a, world, pace(a, k.speed.walk), seconds, 0.2) ||
          a.stuck > RUMINANT.stuckFor
        )
          a.target = undefined;
        else setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        break;
      }
      slow(a, seconds);
      face(a, p, seconds);
      if (a.pose !== 'stand') setPose(a, 'stand', clock, 0);
      break;
    }
    case 'approach': {
      // Up to someone standing still: a grown one to its owner, stopping a step off, ears easy; a young one creeping
      // closer, neck out, sniffing at them, and bolting if they move.
      const p = world.people.find((each) => each.id === a.with);
      if (!p) {
        a.until = clock;
        break;
      }
      a.lookAt = { x: p.x, z: p.z };
      const moving = Math.hypot(p.vx, p.vz);
      if (young(a) && moving > 0.6) {
        begin(a, 'play', clock, 6);
        break;
      }
      if (!young(a) && moving > 0.3) {
        a.until = clock;
        break;
      }
      const stop = young(a) ? 0.9 : RUMINANT.people.near;
      const far = Math.hypot(p.x - a.x, p.z - a.z);
      if (far > stop + halfOf(a)) {
        a.target = { x: p.x, z: p.z };
        moveTo(
          a,
          world,
          pace(a, k.speed.walk) * (young(a) ? 0.6 : 1),
          seconds,
          stop + halfOf(a),
        );
        setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        mood.ears = young(a) ? 1 : 0.7;
        break;
      }
      a.target = undefined;
      slow(a, seconds);
      face(a, p, seconds);
      if (young(a)) {
        if (a.pose !== 'sniff') setPose(a, 'sniff', clock, 0);
        mood.ears = 1;
      } else {
        if (a.pose !== 'stand') setPose(a, 'stand', clock, 0);
        mood.ears = 0.7;
      }
      break;
    }
    case 'groom': {
      // Beside its mate's (or its young one's) shoulder, reaching round to lick its face and neck in long strokes; the
      // mate stands for it.
      const mate = world.herd.find((o) => o.id === a.with) ?? mateOf(a, world);
      if (!mate || mate.pose === 'lie' || mate.pose === 'kneel') {
        a.until = clock;
        break;
      }
      const h = mate.heading;
      const fx = Math.cos(h);
      const fz = -Math.sin(h);
      // The side of the mate it is on (its left is +90°), and the spot there beside the shoulder.
      const onLeft = (a.x - mate.x) * -fz + (a.z - mate.z) * fx < 0;
      const out = (onLeft ? -1 : 1) * (mate.half * 0.45 + halfOf(a) * 0.45);
      const spot = {
        x: mate.x + fx * mate.half * 0.5 - fz * out,
        z: mate.z + fz * mate.half * 0.5 + fx * out,
      };
      const head = {
        x: mate.x + fx * mate.half * 1.1,
        z: mate.z + fz * mate.half * 1.1,
      };
      a.lookAt = head;
      const far = Math.hypot(spot.x - a.x, spot.z - a.z);
      if (far > (a.pose === 'lick' ? 0.9 : 0.45)) {
        a.target = spot;
        if (
          moveTo(a, world, pace(a, k.speed.walk), seconds, 0.35) ||
          a.stuck > RUMINANT.stuckFor
        )
          a.target = undefined;
        else setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        if (a.stuck > RUMINANT.stuckFor * 2) a.until = clock;
        break;
      }
      a.target = undefined;
      slow(a, seconds);
      face(a, head, seconds);
      if (a.pose !== 'lick') setPose(a, 'lick', clock, 0);
      mood.ears = 0.6;
      break;
    }
    case 'bluff': {
      // Facing the dog, head low and horns at it, ears back: a fore foot pawing the ground, a snort; if it is still
      // close at the end, a short rush at it, then away.
      const d = world.dogs?.find((each) => each.id === a.with);
      if (!d) {
        begin(a, 'graze', clock, 30);
        break;
      }
      const far = Math.hypot(d.x - a.x, d.z - a.z);
      a.lookAt = { x: d.x, z: d.z };
      mood.ears = 0.1;
      mood.tail = 0.3;
      if (a.target) {
        if (
          moveTo(a, world, pace(a, k.speed.trot), seconds, 0.3) ||
          a.stuck > RUMINANT.stuckFor
        ) {
          a.met[d.id] = clock;
          begin(a, 'graze', clock, 30);
        } else setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        break;
      }
      slow(a, seconds);
      face(a, d, seconds, 2.5);
      if (a.pose !== 'paw' && a.pose !== 'threat')
        setPose(a, 'paw', clock, 0.8);
      else if (a.pose === 'paw' && clock >= a.poseUntil) {
        setPose(a, 'threat', clock, 0.5 + roll(a) * 0.8);
        a.calls.push('snort');
      } else if (a.pose === 'threat' && clock >= a.poseUntil)
        setPose(a, 'paw', clock, 0.8);
      if (clock >= a.until) {
        if (far < RUMINANT.bluff.charge) {
          const at = Math.atan2(-(d.z - a.z), d.x - a.x);
          a.target = openNear(
            world,
            { x: a.x + Math.cos(at) * 2, z: a.z - Math.sin(at) * 2 },
            a,
          );
          a.until = clock + 3;
        } else {
          a.met[d.id] = clock;
          begin(a, 'graze', clock, 30);
        }
      }
      break;
    }
    case 'drink': {
      // Walks to the water, then sucks it up, muzzle under, in one long drink.
      if (a.target) {
        if (
          moveTo(a, world, pace(a, k.speed.walk), seconds, k.half + 0.3) ||
          a.stuck > RUMINANT.stuckFor
        )
          a.target = undefined;
        else setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        break;
      }
      slow(a, seconds);
      if (a.lookAt) face(a, a.lookAt, seconds);
      if (a.pose !== 'drink')
        setPose(a, 'drink', clock, between(a, RUMINANT.drink.for));
      a.parched = Math.max(0, a.parched - seconds / 12);
      if (clock >= a.poseUntil || a.parched <= 0.05) a.until = clock;
      break;
    }
    case 'scratch': {
      // A rub against the post: the neck and flank worked back and forth; a goat reaches round with a horn tip to
      // scratch its back.
      if (a.target) {
        if (
          moveTo(a, world, pace(a, k.speed.walk), seconds, k.half * 0.8) ||
          a.stuck > RUMINANT.stuckFor
        )
          a.target = undefined;
        else setPose(a, 'walk', a.pose === 'walk' ? a.poseStart : clock, 0);
        break;
      }
      slow(a, seconds);
      if (a.pose !== 'scratch') setPose(a, 'scratch', clock, 0);
      break;
    }
  }

  // A mother stands for a young one come to suckle.
  if (
    a.lactating &&
    a.activity !== 'nurse' &&
    a.activity !== 'milked' &&
    a.activity !== 'flee' &&
    !fighting
  ) {
    const sucker = myYoung.find(
      (y) => y.activity === 'suckle' && y.pose === 'suckle',
    );
    // Its young nosing at her where she lies: before long she gets up (hind end first) to let it suckle.
    const nudging = myYoung.find(
      (y) =>
        y.activity === 'suckle' &&
        y.pose === 'sniff' &&
        Math.hypot(y.x - a.x, y.z - a.z) < halfOf(a) * 2.5,
    );
    if (sucker && !lying(a)) {
      begin(a, 'nurse', clock, 60);
      a.with = sucker.id;
    } else if (nudging && a.pose === 'lie' && roll(a) < seconds * 0.25) {
      begin(a, 'nurse', clock, 60);
      a.with = nudging.id;
    }
  }
  // Calls now and then: a goat alone bleats; a young one hungry bleats for its mother.
  if (
    goat &&
    !young(a) &&
    !world.herd.some(
      (o) =>
        o.kind === 'goat' && Math.hypot(o.x - a.x, o.z - a.z) < RUMINANT.alone,
    ) &&
    roll(a) < seconds * 0.08
  )
    a.calls.push('bleat');
  if (young(a) && a.thirst > 0.8 && roll(a) < seconds * 0.3)
    a.calls.push(k.call);
  if (a.pose === 'call' && clock < a.poseUntil) mood.ears = 0.7;
  flies(a, world);
  separate(a, world, seconds);
  a.gait = gaitOf(a);
}

function gaitOf(a: Ruminant): RuminantGait {
  const k = RUMINANT[a.look.kind];
  const s = a.speed / Math.sqrt(a.look.size * ruminantGrowth(a.age));
  return s >= k.gallopFrom ? 'gallop' : s >= k.trotFrom ? 'trot' : 'walk';
}

/** As the herd sees it. */
export function ruminantAsOther(a: Ruminant): RuminantOther {
  return {
    id: a.id,
    kind: a.look.kind,
    sex: a.look.sex,
    x: a.x,
    z: a.z,
    heading: a.heading,
    young: young(a),
    mother: a.mother,
    activity: a.activity,
    pose: a.pose,
    with: a.with,
    rank: a.rank,
    half: halfOf(a),
  };
}

export function ruminantVelocity(a: Ruminant): { vx: number; vz: number } {
  return {
    vx: Math.cos(a.heading) * a.speed,
    vz: -Math.sin(a.heading) * a.speed,
  };
}
