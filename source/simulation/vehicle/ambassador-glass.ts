import {
  CRASH,
  blowAt,
  type Collision,
  type CrashOutcome,
  type CrashSeat,
} from '../crash.js';
import {
  GLASS,
  GLASS_RANK,
  HEAD,
  crashRack,
  glassEffects,
  headEnergy,
  heatGlass,
  isOut,
  paneSpot,
  rackGlass,
  setGlass,
  strikeGlass,
  wholePane,
  type GlassBlow,
  type GlassCondition,
  type GlassEnd,
  type GlassPaneSpec,
  type PaneGlass,
} from '../glass.js';
import { withPart, type Parts } from './parts.js';
import {
  AMBASSADOR_MK4_CRASH_PARTS,
  type AmbassadorPart,
} from './specs/ambassador-mk4.js';
import {
  MK4_GLASS_PANES,
  MK4_GLASS_PART,
  MK4_WINDSCREEN_DEFAULT,
  mk4GlassSpec,
  type Mk4GlassPane,
  type Mk4WindscreenGlass,
} from './specs/ambassador-mk4-glass.js';

/**
 * The Mark 4's glass on the shared model (glass.ts) with its own panes (specs/ambassador-mk4-glass.ts): each pane's
 * state kept in the car's damage record (`damage.glass`), broken by its crashes (the blow's crush where each pane sits
 * and at each end, those aboard thrown into the windscreen, the inside mirror and the side glass, a person on foot's
 * head on the windscreen, the lamps' lenses by the local blow that breaks the lamps), by a fire's heat on each pane
 * (ambassador-fire.ts) and by a thing striking it (a stone, a coconut); set to any state or replaced in the Workshop. The
 * four glass parts (`glass-front`, `glass-rear`, `glass-left`, `glass-right`) follow it: a part is fitted while any of
 * its panes is still in its frame. Pure.
 */

/** Every pane's glass, by pane. Replaced, never mutated. */
export type Mk4Glass = Readonly<Record<Mk4GlassPane, PaneGlass>>;

/** A whole set of the Mark 4's glass, its windscreen of this kind (toughened by default). */
export function wholeMk4Glass(
  windscreen: Mk4WindscreenGlass = MK4_WINDSCREEN_DEFAULT,
): Mk4Glass {
  const spec = mk4GlassSpec(windscreen);
  const glass = {} as Record<Mk4GlassPane, PaneGlass>;
  MK4_GLASS_PANES.forEach((pane, k) => {
    glass[pane] = wholePane(spec[pane].kind, k * 7.31 + 0.17);
  });
  return glass;
}

/** The kind of windscreen fitted now (from the record). */
export const mk4Windscreen = (glass: Mk4Glass): Mk4WindscreenGlass =>
  glass.windscreen.kind === 'laminated' ? 'laminated' : 'toughened';

/** The spec of the glass as fitted (its windscreen's kind read from the record). */
export const mk4GlassSpecOf = (
  glass: Mk4Glass,
): Readonly<Record<Mk4GlassPane, GlassPaneSpec>> =>
  mk4GlassSpec(mk4Windscreen(glass));

/** The record with some panes changed (the same record when none did). */
function changed(
  glass: Mk4Glass,
  next: Partial<Record<Mk4GlassPane, PaneGlass>>,
): Mk4Glass {
  let out: Record<Mk4GlassPane, PaneGlass> | undefined;
  for (const pane of MK4_GLASS_PANES) {
    const after = next[pane];
    if (after === undefined || after === glass[pane]) continue;
    out ??= { ...glass };
    out[pane] = after;
  }
  return out ?? glass;
}

/** What broke between two records, as events (`glass-cracked:windscreen`, `glass-shattered:window-front-left`). */
export function glassEvents(before: Mk4Glass, after: Mk4Glass): string[] {
  const events: string[] = [];
  if (before === after) return events;
  for (const pane of MK4_GLASS_PANES)
    if (
      before[pane].condition !== after[pane].condition &&
      after[pane].condition !== 'intact' &&
      after[pane].condition !== 'missing'
    )
      events.push(`glass-${after[pane].condition}:${pane}`);
  return events;
}

/** Where the twist of each end and side comes into a pane: cracks start at that edge. */
const RACK_FROM: Readonly<Record<GlassEnd, { u: number; v: number }>> = {
  front: { u: 0.5, v: 0 },
  rear: { u: 0.5, v: 0 },
  left: { u: 0.1, v: 0.1 },
  right: { u: 0.9, v: 0.1 },
};

/** The lamp lenses and the crash parts (crash.ts) they sit in: the same blow breaks both. */
const LENS_PART: Readonly<Partial<Record<Mk4GlassPane, string>>> = {
  'headlamp-left': 'headlamp-left',
  'headlamp-right': 'headlamp-right',
  'tail-lamp-left': 'tail-lamp-left',
  'tail-lamp-right': 'tail-lamp-right',
};

/**
 * Someone aboard thrown into the glass ahead or beside them (no belts in 1980): head-on, a front seat's head goes into
 * the windscreen once their own forward speed past what they hold back with passes `reach` (the driver's chest meets
 * the wheel first: `held`), at `share` of it; the front passenger's head often catches the inside mirror; struck from a
 * side, those on that side strike their door's glass. Rounded, unverified.
 */
export const MK4_STRIKES = {
  reach: 4,
  held: 6.5,
  share: 0.8,
  /** A glancing knock on the inside mirror: this share of the head's energy, from this forward speed (m/s). */
  mirror: { share: 0.2, from: 4.5 },
  /** A side's people strike their door glass from this sideways speed (m/s). */
  side: 3,
  /** A person on foot struck from this speed (m/s, about 15 km/h) rides up the bonnet and their head meets the glass at this share of it. */
  onFoot: { from: 4.2, share: 0.9 },
} as const;

/**
 * What a crash does to the glass: each pane's frame racked by the crush where it sits and at each end (glass.ts
 * `crashRack`), the lenses by the blow at their lamps (broken out where crash.ts broke the lamp), those aboard thrown
 * into it, a person on foot's head on the windscreen; a crazed pane still in its frame falls in at the jolt. Returns
 * the new record (the same when nothing broke).
 */
export function mk4GlassAfterCrash(
  glass: Mk4Glass,
  blow: Collision,
  outcome: Pick<CrashOutcome, 'deltaV' | 'crush' | 'broken' | 'occupants'>,
  seats: readonly CrashSeat[],
  random: () => number,
): Mk4Glass {
  const spec = mk4GlassSpecOf(glass);
  const next: Partial<Record<Mk4GlassPane, PaneGlass>> = {};
  /**
   * A body thrown into a pane in the same crash meets it as it was before the crush reached it (both within a tenth
   * of a second): the worse of the two breaks is kept, the strike's point when both break it alike, and a pane both
   * crazed does not fall in for it (a crazed pane from an earlier crash still falls in at the jolt).
   */
  const struckBy = (pane: Mk4GlassPane, blow: GlassBlow, holds: boolean) => {
    const before = glass[pane];
    const after = next[pane] ?? before;
    const hit = strikeGlass(before, blow, holds, random);
    if (hit === before) return after;
    if (after === before) return hit;
    return GLASS_RANK[hit.condition] >= GLASS_RANK[after.condition]
      ? hit
      : after;
  };
  const struck = struckSide(blow);
  for (const pane of MK4_GLASS_PANES) {
    let state = glass[pane];
    if (isOut(state)) continue;
    const each = spec[pane];
    // A crazed pane hanging in its frame falls in at a jolt.
    if (
      state.condition === 'crazed' &&
      outcome.deltaV >= GLASS.crazedFalls.deltaV
    ) {
      next[pane] = { ...state, condition: 'shattered' };
      continue;
    }
    const lamp = LENS_PART[pane];
    if (lamp !== undefined) {
      next[pane] = lensBlow(state, lamp, blow, outcome);
      continue;
    }
    const rack = crashRack(each, blow, outcome.deltaV, outcome.crush);
    state = rackGlass(state, rack, each.holds, RACK_FROM[struck], random);
    next[pane] = state;
  }
  // Those aboard, thrown into the glass.
  const forward = Math.max(0, -blow.into.along) * outcome.deltaV;
  const sideways = Math.abs(blow.into.across) * outcome.deltaV;
  outcome.occupants.forEach((_, k) => {
    const seat = seats[k];
    if (!seat || seat.facing !== 'forward') return;
    const front = seat.along > -0.5;
    const felt = forward - (seat.holding ? CRASH.holding : 0);
    if (
      front &&
      felt >= (seat.holding ? MK4_STRIKES.held : MK4_STRIKES.reach)
    ) {
      const speed = felt * MK4_STRIKES.share;
      next.windscreen = struckBy(
        'windscreen',
        {
          energy: headEnergy(speed),
          sharp: 0,
          at: paneSpot(spec.windscreen, {
            along: spec.windscreen.along,
            across: seat.across,
            height: 1.24,
          }),
          from: 'inside',
        },
        spec.windscreen.holds,
      );
    }
    if (front && !seat.holding && felt >= MK4_STRIKES.mirror.from)
      next['mirror-inside'] = struckBy(
        'mirror-inside',
        {
          energy:
            headEnergy(felt * MK4_STRIKES.share) * MK4_STRIKES.mirror.share,
          sharp: 0.2,
          at: { u: seat.across > 0 ? 0.3 : 0.7, v: 0.5 },
          from: 'outside',
        },
        true,
      );
    const onSide =
      (struck === 'right' && seat.across > 0) ||
      (struck === 'left' && seat.across < 0);
    if (onSide && sideways >= MK4_STRIKES.side) {
      const pane: Mk4GlassPane = `window-${front ? 'front' : 'rear'}-${struck}`;
      next[pane] = struckBy(
        pane,
        {
          energy: headEnergy(sideways * MK4_STRIKES.share),
          sharp: 0,
          at: { u: 0.5, v: 0.55 },
          from: 'inside',
        },
        spec[pane].holds,
      );
    }
  });
  // One thrown out through it (crash.ts): their head broke it from inside and they went through, out of its frame.
  outcome.occupants.forEach((occupant, k) => {
    if (occupant.how !== 'thrown out through the windscreen') return;
    const now = next.windscreen ?? glass.windscreen;
    if (isOut(now)) return;
    next.windscreen = {
      ...now,
      condition: 'shattered',
      pattern: 'craze',
      severity: 1,
      from: 'inside',
      at: paneSpot(spec.windscreen, {
        along: spec.windscreen.along,
        across: seats[k]?.across ?? 0,
        height: 1.24,
      }),
    };
  });
  // A person on foot struck at the front: carried up the bonnet, their head meets the windscreen from outside.
  if (
    blow.with === 'person' &&
    blow.into.along < -0.5 &&
    blow.speed >= MK4_STRIKES.onFoot.from
  ) {
    const lift = Math.min(1, (blow.speed - MK4_STRIKES.onFoot.from) / 8);
    next.windscreen = struckBy(
      'windscreen',
      {
        energy: headEnergy(blow.speed * MK4_STRIKES.onFoot.share, HEAD.onFoot),
        sharp: 0,
        at: {
          ...paneSpot(spec.windscreen, {
            along: spec.windscreen.along,
            across: blow.across,
            height: spec.windscreen.height,
          }),
          v: 0.15 + 0.5 * lift,
        },
        from: 'outside',
      },
      spec.windscreen.holds,
    );
  }
  return changed(glass, next);
}

/** The side a blow came from: the end or side it pushed in. */
function struckSide(blow: Pick<Collision, 'into'>): GlassEnd {
  const { along, across } = blow.into;
  if (Math.abs(along) >= Math.abs(across)) return along < 0 ? 'front' : 'rear';
  return across < 0 ? 'right' : 'left';
}

/** A lens by the crash's blow at its lamp: out with the lamp, cracked at a lesser blow (crash.ts `blowAt`). */
function lensBlow(
  pane: PaneGlass,
  lamp: string,
  blow: Collision,
  outcome: Pick<CrashOutcome, 'deltaV' | 'crush' | 'broken'>,
): PaneGlass {
  const part = AMBASSADOR_MK4_CRASH_PARTS.find((each) => each.id === lamp);
  if (!part) return pane;
  const there = blowAt(part, blow, outcome.deltaV, outcome.crush);
  const at = { u: 0.5, v: 0.5 };
  if (outcome.broken.includes(lamp) || there >= part.breaks)
    return {
      ...pane,
      condition: 'shattered',
      pattern: 'star',
      severity: 1,
      at,
      from: 'outside',
    };
  if (there >= GLASS.lensCracks && pane.condition !== 'cracked')
    return {
      ...pane,
      condition: 'cracked',
      pattern: 'star',
      severity:
        0.4 +
        (0.5 * (there - GLASS.lensCracks)) / (part.breaks - GLASS.lensCracks),
      at,
      from: 'outside',
    };
  return pane;
}

/** A thing striking one pane (a stone thrown up, a coconut, a cricket ball, a thrown stone). */
export function mk4GlassStruck(
  glass: Mk4Glass,
  pane: Mk4GlassPane,
  blow: GlassBlow,
  random: () => number,
): Mk4Glass {
  const spec = mk4GlassSpecOf(glass);
  return changed(glass, {
    [pane]: strikeGlass(glass[pane], blow, spec[pane].holds, random),
  });
}

/**
 * Rolled over onto a side (`side` −1 left, +1 right) at `speed` (m/s): the roof comes down on the screen and the rear
 * window and that side's glass is crushed against the ground; or a hard landing at `drop` (m/s) twisting the shell.
 * Racks every pane accordingly.
 */
export function mk4GlassAfterRoll(
  glass: Mk4Glass,
  roll: { side?: -1 | 1; speed?: number; drop?: number },
  random: () => number,
): Mk4Glass {
  const spec = mk4GlassSpecOf(glass);
  const next: Partial<Record<Mk4GlassPane, PaneGlass>> = {};
  const roof = roll.side ? 0.02 + 0.006 * (roll.speed ?? 0) : 0;
  const landing = Math.max(0, (roll.drop ?? 0) - 3) * 0.006;
  for (const pane of MK4_GLASS_PANES) {
    const each = spec[pane];
    const onSide =
      roll.side !== undefined && Math.sign(each.across) === roll.side;
    const big = pane === 'windscreen' || pane === 'rear-window';
    const rack =
      landing * (big ? 1 : 0.5) + (big ? roof : onSide ? roof * 2 : 0);
    if (rack <= 0) continue;
    // A crazed pane falls in at any of it.
    next[pane] =
      glass[pane].condition === 'crazed'
        ? { ...glass[pane], condition: 'shattered' }
        : rackGlass(
            glass[pane],
            rack / (each.stiff ?? 1),
            each.holds,
            { u: 0.5, v: 1 },
            random,
          );
  }
  return changed(glass, next);
}

/**
 * `seconds` of a fire's heat on the glass (`fluxAt` gives each pane's radiant heat, kW/m²; `water` thrown on it this
 * moment shocks hot glass): glass.ts `heatGlass` pane by pane.
 */
export function mk4GlassInFire(
  glass: Mk4Glass,
  fluxAt: (pane: Mk4GlassPane, spec: GlassPaneSpec) => number,
  seconds: number,
  water = false,
): Mk4Glass {
  const spec = mk4GlassSpecOf(glass);
  const next: Partial<Record<Mk4GlassPane, PaneGlass>> = {};
  for (const pane of MK4_GLASS_PANES) {
    const flux = fluxAt(pane, spec[pane]);
    if (flux <= 0 && glass[pane].heat <= 0.5) continue;
    next[pane] = heatGlass(glass[pane], flux, seconds, spec[pane].holds, water);
  }
  return changed(glass, next);
}

/** The Workshop: one pane set to a state, or replaced (`intact`); fitting a windscreen of the other kind (`windscreen`). */
export function setMk4Glass(
  glass: Mk4Glass,
  pane: Mk4GlassPane,
  condition: GlassCondition,
  at?: { u: number; v: number },
): Mk4Glass {
  return changed(glass, { [pane]: setGlass(glass[pane], condition, at) });
}

/** A new windscreen of this kind fitted, whole. */
export function fitMk4Windscreen(
  glass: Mk4Glass,
  kind: Mk4WindscreenGlass,
): Mk4Glass {
  return changed(glass, {
    windscreen: wholePane(kind, glass.windscreen.seed),
  });
}

/** The panes of one glass part. */
export const panesOfPart = (part: AmbassadorPart): Mk4GlassPane[] =>
  MK4_GLASS_PANES.filter(
    (pane) => MK4_GLASS_PART[pane] === part && !(pane in LENS_PART),
  );

/** A pane out of its frame: shattered out or removed, or its whole glass part taken off (the Workshop's old handle). */
export function mk4PaneOut(
  car: { parts: Parts<AmbassadorPart>; damage: { glass: Mk4Glass } },
  pane: Mk4GlassPane,
): boolean {
  const part = MK4_GLASS_PART[pane];
  if (part !== undefined && !(pane in LENS_PART) && !car.parts[part].fitted)
    return true;
  return glassEffects(car.damage.glass[pane]).open >= 1;
}

/**
 * The glass parts following the record: a glass part is fitted while any of its panes is in its frame, gone when all
 * are out (shattered out or removed); a lamp whose lens is broken out is smashed with it. The same list when nothing
 * changes.
 */
export function syncGlassParts(
  parts: Parts<AmbassadorPart>,
  glass: Mk4Glass,
): Parts<AmbassadorPart> {
  let next = parts;
  for (const part of [
    'glass-front',
    'glass-rear',
    'glass-left',
    'glass-right',
  ] as const) {
    const fitted = panesOfPart(part).some((pane) => !isOut(glass[pane]));
    if (next[part].fitted !== fitted)
      next = withPart<AmbassadorPart>(next, part, { fitted });
  }
  for (const pane of Object.keys(LENS_PART) as Mk4GlassPane[]) {
    const part = MK4_GLASS_PART[pane];
    if (part && glass[pane].condition === 'shattered' && next[part].fitted)
      next = withPart<AmbassadorPart>(next, part, { fitted: false });
  }
  return next;
}

/**
 * The Workshop's glass part changed (ambassador-parts.ts `setPart`): taken off, its panes are removed; fitted new or
 * refitted, its panes are whole again; a lamp fitted gets a whole lens.
 */
export function glassForPart(
  glass: Mk4Glass,
  part: AmbassadorPart,
  fitted: boolean | undefined,
  condition: number | undefined,
): Mk4Glass {
  const lens = (Object.keys(LENS_PART) as Mk4GlassPane[]).find(
    (pane) => MK4_GLASS_PART[pane] === part,
  );
  if (lens !== undefined)
    return fitted === true
      ? changed(glass, {
          [lens]: wholePane(glass[lens].kind, glass[lens].seed),
        })
      : glass;
  const panes = panesOfPart(part);
  if (panes.length === 0) return glass;
  const next: Partial<Record<Mk4GlassPane, PaneGlass>> = {};
  for (const pane of panes) {
    const now = glass[pane];
    if (fitted === false) next[pane] = setGlass(now, 'missing');
    else if (fitted === true && (isOut(now) || condition === 1))
      next[pane] = wholePane(now.kind, now.seed);
  }
  return changed(glass, next);
}
