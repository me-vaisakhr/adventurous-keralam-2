/**
 * The bird framework's shapes: a species' definition (`BirdSpec`, plain data from published figures), one bird's
 * state (`Bird`, plain and serialisable: the server can step it), the world it lives in, and the add-on interface each
 * species' way of feeding implements. Headings are radians from +x toward −z, as for the hens and the vehicles.
 */

export type BirdThreatKind = 'person' | 'dog' | 'cat' | 'vehicle' | 'cattle';
export type BirdPerchKind = 'branch' | 'post' | 'wire' | 'bund' | 'cattleBack' | 'twig' | 'roost';
export type BirdObjectKind = 'wall' | 'building' | 'trunk' | 'rock' | 'foliage' | 'post' | 'wire';

/** Something in the world: its footprint, its height, and how much it hides what is behind it. */
export interface BirdObject {
  id: string;
  kind: BirdObjectKind;
  x: number;
  z: number;
  /** A circle's radius (m), or a box's half sizes along x and z. */
  shape: { radius: number } | { halfX: number; halfZ: number };
  /** Its bottom and top above the ground (m): a tree's crown starts above its trunk. */
  bottom: number;
  top: number;
  /** 1 hides what is behind it (a wall, a trunk), about 0.5 for leaves, 0 for a wire. */
  opacity: number;
}

export interface BirdSpec {
  id: string;
  body: {
    /** kg */
    mass: number;
    /** Bill tip to tail tip (m). */
    length: number;
    /** Wing tip to wing tip (m). */
    span: number;
    /** Hip height when standing (m). */
    legLength: number;
    neckSegments: number;
  };
  flight: {
    wingbeatHz: number;
    /** Cruising air speed (m/s). */
    cruise: number;
    /** Height it flies at between places (m). */
    cruiseHeight: number;
    glides: boolean;
    hovers: boolean;
  };
  ground: {
    gait: 'walk' | 'hop' | 'none';
    /** Steps a second while foraging. */
    strideHz: number;
    /** Metres a step. */
    stride: number;
    headBob: boolean;
    /** Hurrying (a pace above `above`, m/s), it hops both feet together, `length` m a hop, instead of walking. */
    hop?: { above: number; length: number };
    /** Deepest water it stands in (m). */
    wades: number;
  };
  perch: { on: readonly BirdPerchKind[]; tailBob: boolean };
  senses: {
    /** Flush distance per threat (m); it is alert from twice this. 0 = ignores it. */
    flush: Record<BirdThreatKind, number>;
    /** Its whole field of view (rad): eyes on the sides of the head see nearly all round. */
    fov: number;
  };
  day: {
    /** Hours it leaves and goes back to roost. */
    leave: number;
    roost: number;
    /** In rain: hunch where it stands, or go under cover. */
    rain: 'hunch' | 'cover';
  };
  /** Months (0 Jan … 11 Dec) it is in breeding plumage. */
  breedingMonths: readonly number[];
  addon: BirdAddon;
}

export type BirdActivity = 'forage' | 'alert' | 'flee' | 'shelter' | 'roost' | 'preen' | 'travel';
export type BirdMode = 'ground' | 'air' | 'perched';
/** What the drawing shows: the wing and neck phase comes from `phase`. */
export type BirdPose =
  | 'stand'
  | 'walk'
  /** Both feet together, bounding (a crow hurrying). */
  | 'hop'
  | 'snap'
  | 'alert'
  | 'hunch'
  | 'preen'
  | 'takeoff'
  | 'flap'
  | 'glide'
  | 'land'
  | 'sleep'
  /** The still-hunter's: crouched motionless, neck drawn in, watching the water; the slow neck stretch; the strike. */
  | 'wait'
  | 'reach'
  | 'strike'
  /** Beating a catch against the perch before swallowing it (the kingfishers'). */
  | 'beat'
  /** Hovering on fast wings over one spot, looking down (the common kingfisher before a dive). */
  | 'hover'
  /** Plunging head first, wings swept back, into the water and under it. */
  | 'dive';

export interface BirdSpot {
  x: number;
  z: number;
}

export interface Bird {
  id: string;
  species: string;
  x: number;
  /** Height above the ground (m). */
  y: number;
  z: number;
  heading: number;
  /** Ground speed along the heading (m/s). */
  speed: number;
  /** Vertical speed (m/s). */
  climb: number;
  mode: BirdMode;
  activity: BirdActivity;
  pose: BirdPose;
  /** 0–1 through the current stride or wingbeat: the drawing's phase. */
  phase: number;
  /** Clock when the current activity ends (s). */
  until: number;
  /** Seconds into its flap-and-glide cycle while flying. */
  wingClock: number;
  target?: BirdSpot & { y: number } | undefined;
  /** The perch it sits on or is flying to. */
  perch?: string | undefined;
  /** The grazer it follows (follow-grazer). */
  following?: string | undefined;
  /** The threat it is watching or fleeing. */
  watching?: string | undefined;
  /** When it began watching it (clock, s). */
  watchFrom?: number | undefined;
  /** A threat it has got used to while it stays still (a person standing at their work): not watched again until it moves. */
  calmWith?: string | undefined;
  fear: number;
  /** Prey taken today. */
  eaten: number;
  /** Side it is going round something on (steer.ts). */
  avoid: number;
  seed: number;
  /** What it is calling this step (a crow's caw, its alarm at a cat), for the sounds. */
  calling?: 'caw' | 'alarm' | undefined;
  /** Riding a grazer's back until this clock (follow-grazer). */
  riding?: number | undefined;
  /** A hunter's spot and how many more waits it gives it (still-hunt), or its perch's watches and a catch it carries (perch-pounce). */
  hunt?:
    | {
        spot?: BirdSpot | undefined;
        left: number;
        carrying?: boolean | undefined;
        /** The food it is going for or carries, and whether it is soaking it (scavenge). */
        food?: string | undefined;
        soaking?: boolean | undefined;
        /** The cat or dog it is mobbing and since when; no new mobbing until `rest` (clock, s) (scavenge). */
        mob?: { id: string; since: number } | undefined;
        rest?: number | undefined;
        /** The nearest it has come to its spot, and when (a stalled way there is given up). */
        nearest?: number | undefined;
        since?: number | undefined;
      }
    | undefined;
}

export interface BirdThreat {
  id: string;
  kind: BirdThreatKind;
  x: number;
  z: number;
  vx: number;
  vz: number;
  /** Its body: footprint radius and the top of its head (m). */
  radius: number;
  height: number;
  /** How far it is heard this step (m): a bark, running feet, an engine. 0 = quiet. */
  noise: number;
}

export interface BirdPerch {
  id: string;
  kind: BirdPerchKind;
  x: number;
  y: number;
  z: number;
  /** The object it is part of (a tree's crown, a post): a bird flying to it does not dodge it. */
  object?: string | undefined;
}

/** A grazing animal an egret can follow (a cow, a goat), or a farmer turning soil. */
export interface BirdGrazer {
  id: string;
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** Head down, cropping: insects flush at its feet. */
  grazing: boolean;
  /** Swishing its tail or stamping this step: a bird beside it moves off. */
  swish: boolean;
  /** Its body: footprint radius and the top of its back (m). */
  radius: number;
  height: number;
}

/** Food a bird can eat: where it lies, how much is left, whether it is hard (a crow soaks it first). */
export interface BirdFood {
  id: string;
  x: number;
  z: number;
  bites: number;
  hard?: boolean;
  /** Called to (hands clapped, "kaa, kaa", as at the bali offering): heard, so it need not be seen. */
  called?: boolean;
}

/** The fish a bird can hunt: where one is near the surface, and taking one. */
export interface BirdFish {
  /** A fish within `reach` m of (x, z), no deeper than `under` m. */
  near(x: number, z: number, reach: number, under: number): { x: number; z: number } | undefined;
  /** Takes the fish nearest (x, z) within `within` m; false if none was there (it had fled). */
  take(x: number, z: number, within: number): boolean;
}

export interface BirdWorld {
  clock: number;
  /** 0–24 */
  hour: number;
  /** 0–11 */
  month: number;
  /** 0 dry – 1 heavy */
  rain: number;
  threats: readonly BirdThreat[];
  perches: readonly BirdPerch[];
  grazers: readonly BirdGrazer[];
  /** What is in the world: what hides, what blocks, what can be flown round. */
  objects: readonly BirdObject[];
  /** Food about (scraps, thrown rice, a crust): eaten a bite at a time (its `bites` go down). */
  food?: BirdFood[];
  /** Standing water's depth at (x, z) (m), over the ground. */
  water(x: number, z: number): number;
  /** The fish in the water, where there are any (water life): unset, a fish is wherever the water is deep enough. */
  fish?: BirdFish;
  /** The ground's height at (x, z) (m; a bank, a hollow, a slope). Unset: flat at 0. Every height a bird has (`y`, a
   * perch's) is measured on the same datum. */
  ground?(x: number, z: number): number;
  /** Whether it may stand at (x, z). */
  open(x: number, z: number): boolean;
}

/** What an add-on is given each step it forages. */
export interface ForageContext {
  bird: Bird;
  spec: BirdSpec;
  world: BirdWorld;
  dt: number;
  /** Walk toward a spot on the ground at a pace (m/s), never into a body, object or bird; true on arrival (within 0.15 m). */
  walkTo(spot: BirdSpot, pace: number): boolean;
  /** Fly to a spot on the ground, or onto a perch (round and over things); true once landed there. */
  flyTo(spot: BirdSpot, perch?: BirdPerch): boolean;
  /** Whether it can see a point (in its field of view and not hidden). */
  sees(point: { x: number; y: number; z: number }): boolean;
  /** Whether it would see a point looking round for it (turning its head: not hidden, whatever way it faces). */
  seesAround(point: { x: number; y: number; z: number }): boolean;
  /** A 0–1 from the bird's own seed. */
  random(): number;
}

/** A species' way of feeding: it moves the bird while it forages and says what it caught. */
export interface BirdAddon {
  id: string;
  forage(context: ForageContext): void;
}

/** Mulberry32: a value 0–1 and the next seed (the hens' `henRandom`, kept separate so birds do not share its stream). */
export function birdRandom(seed: number): [number, number] {
  const next = (seed + 0x6d2b79f5) | 0;
  let t = next;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return [((t ^ (t >>> 14)) >>> 0) / 4294967296, next];
}
