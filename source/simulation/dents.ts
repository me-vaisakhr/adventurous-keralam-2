/**
 * A vehicle's body after knocks: dents where it was struck, as deep and as
 * wide as the impact's speed makes them, in the vehicle's own frame (along
 * it forward from its middle, across it to the right, up from the ground),
 * a fresh one near an old one deepening it; and its glass, each pane whole,
 * cracked or broken by a hard enough blow where it is (the windscreen in a
 * head-on knock or by a person thrown onto it, the back window in a rear
 * one, a mirror on its side's knock or on the side it falls on). Rounded,
 * unverified thresholds for a 1980s auto's thin steel and plain glass.
 */

export interface Dent {
  into?: {along:number;across:number;up:number};
  along: number;
  across: number;
  height: number;
  /** Its reach (m) and how far in at its deepest (m). */
  radius: number;
  depth: number;
}

export type Pane =
  | 'windscreen'
  | 'rear-window'
  | 'mirror-left'
  | 'mirror-right';
export const PANES: readonly Pane[] = [
  'windscreen',
  'rear-window',
  'mirror-left',
  'mirror-right',
];
export type GlassState = 'whole' | 'cracked' | 'broken';

export interface BodyDamage {
  dents: Dent[];
  glass: Record<Pane, GlassState>;
  /** Where the windscreen's crack starts, across it (m from its middle, + right) and up it (m from its middle). */
  crack: { across: number; up: number };
}

export const DENTS = {
  /** Most dents kept (the oldest beaten flat by the newer); a new one this close to an old one deepens it instead. */
  most: 8,
  merge: 0.6,
  /** Depth (m) per m/s of impact, the most a panel folds in (m); reach (m) at a touch and per m/s. */
  perSpeed: 0.02,
  deepest: 0.2,
  reach: 0.15,
  reachPerSpeed: 0.045,
  widest: 0.6,
  /** Impacts slower than this (m/s) leave no dent. */
  dents: 0.8,
  /** Glass: cracked, broken (m/s) for each kind of blow. */
  windscreen: { cracks: 4, breaks: 8 },
  thrownOn: { cracks: 5, breaks: 10 },
  rearWindow: { cracks: 5, breaks: 9 },
  mirror: 2,
  /** Falling over faster than this (m/s) cracks the windscreen as the body twists. */
  tipCracks: 6,
} as const;

export function intactBody(): BodyDamage {
  return {
    dents: [],
    glass: {
      windscreen: 'whole',
      'rear-window': 'whole',
      'mirror-left': 'whole',
      'mirror-right': 'whole',
    },
    crack: { across: 0, up: 0 },
  };
}

export interface Impact {
  into?: {along:number;across:number;up:number};
  /** How fast it went into the thing (m/s). */
  speed: number;
  along: number;
  across: number;
  height: number;
  /** Which end took it, and what it hit (the ground when it falls over). */
  end: 'front' | 'sides' | 'rear';
  what: 'wall' | 'tree' | 'person' | 'ground';
}

const worse = (now: GlassState, to: GlassState): GlassState =>
  now === 'broken' || to === 'whole' ? now : to === 'broken' ? 'broken' : to;
const blow = (speed: number, limits: { cracks: number; breaks: number }) =>
  speed >= limits.breaks
    ? 'broken'
    : speed >= limits.cracks
      ? 'cracked'
      : 'whole';

/** The body after one knock. */
export function strikeBody(body: BodyDamage, impact: Impact): BodyDamage {
  const speed = Math.max(0, impact.speed);
  const glass = { ...body.glass };
  let { crack } = body;
  let dents = body.dents;
  if (speed >= DENTS.dents) {
    // A person gives: a shallow, wide dent; a tree's trunk a narrow, deep one.
    const give =
      impact.what === 'person' ? 0.4 : impact.what === 'ground' ? 0.5 : 1;
    const narrow = impact.what === 'tree' ? 0.7 : 1;
    const fresh: Dent = {
      into: impact.into,
      along: impact.along,
      across: impact.across,
      height: impact.height,
      radius: Math.min(
        DENTS.widest,
        (DENTS.reach + DENTS.reachPerSpeed * speed) *
          narrow *
          (impact.what === 'person' ? 1.4 : 1),
      ),
      depth: Math.min(DENTS.deepest, DENTS.perSpeed * speed * give),
    };
    const near = dents.findIndex(
      (dent) =>
        Math.hypot(
          dent.along - fresh.along,
          dent.across - fresh.across,
          dent.height - fresh.height,
        ) <
        DENTS.merge * Math.max(dent.radius, fresh.radius),
    );
    if (near >= 0)
      dents = dents.map((dent, i) =>
        i === near
          ? {
              ...dent,
              into:fresh.into??dent.into,
              radius: Math.min(
                DENTS.widest,
                Math.max(dent.radius, fresh.radius),
              ),
              depth: Math.min(DENTS.deepest, dent.depth + fresh.depth * 0.6),
            }
          : dent,
      );
    else dents = [...dents, fresh].slice(-DENTS.most);
  }
  if (impact.end === 'front') {
    const front = blow(
      speed,
      impact.what === 'person' ? DENTS.thrownOn : DENTS.windscreen,
    );
    if (front !== 'whole' && body.glass.windscreen === 'whole')
      crack = {
        across: Math.max(-0.4, Math.min(0.4, impact.across)),
        // A person lands high on it; a wall's knock starts low, at the frame.
        up: impact.what === 'person' ? 0.05 : -0.15,
      };
    glass.windscreen = worse(glass.windscreen, front);
  }
  if (impact.end === 'rear')
    glass['rear-window'] = worse(
      glass['rear-window'],
      blow(speed, DENTS.rearWindow),
    );
  if (impact.end === 'sides' && speed >= DENTS.mirror && !(impact.into && impact.into.up < -.5)) {
    const side = impact.across < 0 ? 'mirror-left' : 'mirror-right';
    glass[side] = 'broken';
  }
  if (impact.what === 'ground' && speed >= DENTS.tipCracks) {
    if (glass.windscreen === 'whole')
      crack = { across: impact.across < 0 ? -0.3 : 0.3, up: 0.1 };
    glass.windscreen = worse(glass.windscreen, 'cracked');
  }
  return { dents, glass, crack };
}
