import { blowAt, type Collision } from './crash.js';

/**
 * Glass as it breaks, for any vehicle, building or prop (the reference sheet `vehicle.glass`): what kind it is, the
 * state a pane is in, what breaks it and what each state means.
 *
 * - **Laminated** (two plies on a plastic interlayer: windscreens): a stone chips a star or a bullseye in the outer ply;
 *   a head or a body makes a bullseye with cracks radiating from it; a heavy crush a spider's web. It stays in its
 *   frame, sagging, and the cracks take away the view.
 * - **Toughened** (tempered: the side and rear glass, and most 1980 Indian windscreens): strong, but a sharp point or
 *   a twisted frame shatters the whole pane at once into cubes about a centimetre across. A door's drop glass falls out
 *   (crumbs on the sill, the seat and the road); a windscreen crazes all over, opaque, and may hang in its rubber a
 *   moment before it falls in. Heat breaks it too.
 * - **Annealed** (plain: house windows, tea glasses, bottles): weak; it cracks in long lines and breaks into long sharp
 *   shards that cut.
 * - **Pressed** (moulded thick lenses: headlamps, tail lamps): cracks or breaks into chunks.
 * - **Mirror** (annealed glass silvered on its back: door and inside mirrors): cracks across its reflection; broken, a
 *   few slivers fall and the rest stays on its backing.
 *
 * A pane breaks by the energy of a blow at a point (a stone, a coconut, a head; sharp points need far less), by its
 * frame twisting (`rack`: a crushed end or door), by heat across it (a fire's flux, water thrown on it hot), and by a
 * crash's local blow where it sits (crash.ts `blowAt`). Every figure is rounded and unverified (order of magnitude from
 * glazing and crash literature), tuned to read right on the reference stage. Pure.
 */

export type GlassKind =
  | 'laminated'
  | 'toughened'
  | 'annealed'
  | 'pressed'
  | 'mirror';
export const GLASS_KINDS: readonly GlassKind[] = [
  'laminated',
  'toughened',
  'annealed',
  'pressed',
  'mirror',
];

/**
 * A pane's state: whole; chipped (a small star or pit, the pane sound); cracked (from a point, or in from the edge);
 * crazed (toughened broken all over into cubes, still in its frame, opaque); shattered (broken and out: crumbs, shards
 * or chunks gone from the frame, a mirror's slivers fallen); missing (taken out, as in the Workshop).
 */
export type GlassCondition =
  | 'intact'
  | 'chipped'
  | 'cracked'
  | 'crazed'
  | 'shattered'
  | 'missing';
export const GLASS_CONDITIONS: readonly GlassCondition[] = [
  'intact',
  'chipped',
  'cracked',
  'crazed',
  'shattered',
  'missing',
];

/** How the break looks: a chip's star, a bullseye, a star, a spider's web, cracks in from the edge, crazing, heat cracks. */
export type CrackPattern =
  | 'chip'
  | 'bullseye'
  | 'star'
  | 'spider'
  | 'edge'
  | 'craze'
  | 'heat';

/** Which way a pane faces the blow: struck from outside (a stone, a person on foot) or inside (someone thrown into it). */
export type GlassSide = 'outside' | 'inside';

export interface PaneGlass {
  kind: GlassKind;
  condition: GlassCondition;
  /** How it broke (none while whole). */
  pattern: CrackPattern | undefined;
  /** Where it was struck, on the pane seen from outside: across 0 (its left) – 1, up 0 (its foot) – 1. */
  at: { u: number; v: number };
  /** How far the cracks run, 0 (a chip) – 1 (all over). */
  severity: number;
  from: GlassSide;
  /** The heat across it (°C over its shaded edge), built up by a fire and lost slowly. */
  heat: number;
  /** A number for drawing its cracks the same way every time. */
  seed: number;
}

/** A pane of a vehicle or a building, where it is and how it is held. */
export interface GlassPaneSpec {
  kind: GlassKind;
  /** Its middle (the vehicle's frame, m: forward of its middle, to the right, up from the ground). */
  along: number;
  across: number;
  height: number;
  /** Its size (m). */
  width: number;
  tall: number;
  /** Which way it faces out (a unit vector, the vehicle's frame). */
  facing: { along: number; across: number; up: number };
  /** Held by its frame when broken: a crazed toughened windscreen hangs in its rubber; a door's drop glass falls out. */
  holds: boolean;
  /**
   * How a crushed end or side twists its frame: each `share` of the crush past `from` (m) becomes rack (m). A head-on
   * crush reaches the windscreen's frame once the front's crumple space is used; the front doors only past that.
   */
  frames: readonly { end: GlassEnd; from: number; share: number }[];
  /** How much of a crash's crush where it sits twists its own frame (a door glass in a crushed door: most of it). */
  local: number;
  /** A small pane in a stiff frame takes this many times the rack (a quarter-light); 1 by default. */
  stiff?: number;
}

/** An end or side of a vehicle, as crush reaches it. */
export type GlassEnd = 'front' | 'rear' | 'left' | 'right';

/**
 * The break thresholds of each kind. Energies (J) for a blunt body (a head, a coconut) and a sharp point (a stone's
 * edge; the energy needed falls geometrically between them with the blow's sharpness); rack (m of frame twist); heat
 * (°C across the pane). Rounded and unverified:
 * - laminated: the outer ply chips at a fraction of a joule from a stone (a 10 g chip at 100 km/h closing speed carries
 *   about 4 J); a head at about 3 m/s (25 J) stars it into a bullseye; a big crush or a body at speed webs it;
 * - toughened: about four times annealed glass's strength against a blunt blow (a head needs about 70 J, 5 m/s), but a
 *   sharp stone's point through its compressed skin shatters it at a few joules (why 1980 drivers so often rode with
 *   the windscreen gone); a centimetre of frame twist; some 220 °C across it;
 * - annealed: a cricket ball's knock (a few joules) cracks a 3 mm house pane, a few more break it; half a centimetre
 *   of twist; about 60 °C across it (fire research: window glass cracks at roughly 9 kW/m² of radiant heat);
 * - pressed lenses: thick and small, a little stronger;
 * - mirror glass: annealed, thin, held flat on its backing.
 */
export const GLASS = {
  laminated: {
    chip: { blunt: 8, sharp: 0.4 },
    crack: { blunt: 25, sharp: 4 },
    web: { blunt: 300, sharp: 250 },
    rackCrack: 0.008,
    rackWeb: 0.06,
    heatCracks: 70,
  },
  toughened: {
    // A blunt knock does not chip it: it holds, or it goes.
    chip: { blunt: 70, sharp: 0.3 },
    shatter: { blunt: 70, sharp: 4 },
    rack: 0.012,
    heatShatters: 220,
  },
  annealed: {
    crack: { blunt: 3, sharp: 0.8 },
    shatter: { blunt: 12, sharp: 3 },
    rackCrack: 0.004,
    rackShatter: 0.015,
    heatCracks: 60,
    heatShatters: 110,
  },
  pressed: {
    chip: { blunt: 3, sharp: 0.6 },
    crack: { blunt: 6, sharp: 2 },
    shatter: { blunt: 25, sharp: 8 },
    rackCrack: 0.01,
    rackShatter: 0.03,
    heatCracks: 90,
  },
  mirror: {
    crack: { blunt: 4, sharp: 1 },
    shatter: { blunt: 15, sharp: 4 },
    rackCrack: 0.006,
    rackShatter: 0.02,
    heatCracks: 60,
  },
  /**
   * A crash's local blow (crash.ts `blowAt`, m/s) on a lens: cracked from this (a wall at about 7 km/h: below it the
   * bumper takes a bump), broken out from the lamp's own breaking speed (the Mark 4's lamps break at 2.5: the same
   * blow breaks the lamp and its lens).
   */
  lensCracks: 2.2,
  /** A crazed toughened pane still in its frame falls in at a blow this hard (J), or a jolt of this delta-v (m/s). */
  crazedFalls: { energy: 2, deltaV: 1.5 },
  /**
   * Heat: the steady heat across a pane is this many °C per kW/m² of flux on it, reached with this time constant (s);
   * cold water thrown on a pane this share of the way to its breaking heat breaks it (thermal shock).
   */
  heatPerFlux: 9,
  heatSeconds: 30,
  waterShock: 0.5,
  /** Each pane's own strength varies by this share either way (flaws, edges, how it was set). */
  spread: 0.2,
} as const;

/** A whole pane of this kind. */
export function wholePane(kind: GlassKind, seed = 0): PaneGlass {
  return {
    kind,
    condition: 'intact',
    pattern: undefined,
    at: { u: 0.5, v: 0.5 },
    severity: 0,
    from: 'outside',
    heat: 0,
    seed,
  };
}

/** How bad each state is, so a pane only ever gets worse by a blow (missing is the Workshop's, not a break). */
export const GLASS_RANK: Readonly<Record<GlassCondition, number>> = {
  intact: 0,
  chipped: 1,
  cracked: 2,
  crazed: 3,
  shattered: 4,
  missing: 5,
};

/** Whether a condition is a break (not whole, not taken out). */
export const isBroken = (pane: PaneGlass): boolean =>
  pane.condition !== 'intact' && pane.condition !== 'missing';

/** Out of its frame: shattered out or taken out (an opening: rain, air and people go through). */
export const isOut = (pane: PaneGlass): boolean =>
  pane.condition === 'shattered' || pane.condition === 'missing';

const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));

/** The energy (J) a blow of this sharpness (0 blunt – 1 a sharp point) needs to pass a threshold. */
export function thresholdFor(
  threshold: { blunt: number; sharp: number },
  sharp: number,
): number {
  const s = clamp(sharp, 0, 1);
  return threshold.blunt ** (1 - s) * threshold.sharp ** s;
}

/** The states each kind can be in (a toughened pane never just cracks; laminated never crazes or falls out by a break). */
export function conditionsOf(kind: GlassKind): readonly GlassCondition[] {
  switch (kind) {
    case 'laminated':
      return ['intact', 'chipped', 'cracked', 'missing'];
    case 'toughened':
      return ['intact', 'chipped', 'crazed', 'shattered', 'missing'];
    case 'annealed':
    case 'mirror':
      return ['intact', 'cracked', 'shattered', 'missing'];
    case 'pressed':
      return ['intact', 'chipped', 'cracked', 'shattered', 'missing'];
  }
}

/** The pane worse, never better: the worse of the two states (the earlier break's point kept unless this one is worse). */
function worsen(pane: PaneGlass, next: Partial<PaneGlass>): PaneGlass {
  const condition = next.condition ?? pane.condition;
  if (GLASS_RANK[condition] < GLASS_RANK[pane.condition]) return pane;
  if (
    condition === pane.condition &&
    (next.severity ?? pane.severity) <= pane.severity
  )
    return pane;
  return { ...pane, ...next, condition };
}

/** One pane's own strength, scaled by its spread (a seeded draw in [0, 1)). */
const strength = (draw: number) => 1 + (draw * 2 - 1) * GLASS.spread;

/** A blow at a point of a pane: its energy (J), how sharp (0 a head or a coconut – 1 a stone's point), where, from which side. */
export interface GlassBlow {
  energy: number;
  sharp: number;
  at: { u: number; v: number };
  from: GlassSide;
}

/**
 * A blow at a point: a stone, a coconut, a thrown thing, a head. Laminated chips, then stars into a bullseye with
 * radiating cracks, then webs; toughened chips, then shatters whole (crazed in its frame if it `holds`, else out);
 * annealed and mirror glass crack, then break; a lens cracks, then breaks into chunks. A crazed pane still in its frame
 * falls in at a small knock.
 */
export function strikeGlass(
  pane: PaneGlass,
  blow: GlassBlow,
  holds: boolean,
  random: () => number,
): PaneGlass {
  if (isOut(pane)) return pane;
  const energy = Math.max(0, blow.energy) * strength(random());
  const at = { u: clamp(blow.at.u, 0, 1), v: clamp(blow.at.v, 0, 1) };
  const hit = { at, from: blow.from };
  if (pane.condition === 'crazed')
    return energy >= GLASS.crazedFalls.energy
      ? { ...pane, condition: 'shattered' }
      : pane;
  const passes = (t: { blunt: number; sharp: number }) =>
    energy >= thresholdFor(t, blow.sharp);
  const spread = (t: { blunt: number; sharp: number }, top: number) =>
    clamp(Math.log(energy / thresholdFor(t, blow.sharp)) / Math.log(top), 0, 1);
  switch (pane.kind) {
    case 'laminated': {
      const g = GLASS.laminated;
      if (passes(g.web))
        return worsen(pane, {
          ...hit,
          condition: 'cracked',
          pattern: 'spider',
          severity: 1,
        });
      if (passes(g.crack))
        return worsen(pane, {
          ...hit,
          condition: 'cracked',
          pattern: blow.sharp > 0.5 ? 'star' : 'bullseye',
          severity: 0.3 + 0.6 * spread(g.crack, g.web.blunt / g.crack.blunt),
        });
      if (passes(g.chip))
        return worsen(pane, {
          ...hit,
          condition: 'chipped',
          pattern: 'chip',
          severity: 0.08,
        });
      return pane;
    }
    case 'toughened': {
      const g = GLASS.toughened;
      if (passes(g.shatter))
        return worsen(pane, {
          ...hit,
          condition: holds ? 'crazed' : 'shattered',
          pattern: 'craze',
          severity: 1,
        });
      if (passes(g.chip))
        return worsen(pane, {
          ...hit,
          condition: 'chipped',
          pattern: 'chip',
          severity: 0.05,
        });
      return pane;
    }
    case 'annealed':
    case 'mirror': {
      const g = GLASS[pane.kind];
      if (passes(g.shatter))
        return worsen(pane, {
          ...hit,
          condition: 'shattered',
          pattern: 'star',
          severity: 1,
        });
      if (passes(g.crack))
        return worsen(pane, {
          ...hit,
          condition: 'cracked',
          pattern: 'star',
          severity:
            0.35 + 0.5 * spread(g.crack, g.shatter.blunt / g.crack.blunt),
        });
      return pane;
    }
    case 'pressed': {
      const g = GLASS.pressed;
      if (passes(g.shatter))
        return worsen(pane, {
          ...hit,
          condition: 'shattered',
          pattern: 'star',
          severity: 1,
        });
      if (passes(g.crack))
        return worsen(pane, {
          ...hit,
          condition: 'cracked',
          pattern: 'star',
          severity: 0.4,
        });
      if (passes(g.chip))
        return worsen(pane, {
          ...hit,
          condition: 'chipped',
          pattern: 'chip',
          severity: 0.08,
        });
      return pane;
    }
  }
}

/**
 * The frame twisted by `rack` (m): a crushed end, a door pushed in, a roof come down. Toughened shatters whole (crazed
 * in a holding frame); laminated cracks in from the edge, then webs and sags; annealed, lenses and mirrors crack, then
 * break. `at` says which corner the twist comes from (cracks start there).
 */
export function rackGlass(
  pane: PaneGlass,
  rack: number,
  holds: boolean,
  at: { u: number; v: number },
  random: () => number,
): PaneGlass {
  if (isOut(pane) || rack <= 0) return pane;
  const twist = rack * strength(random());
  const hit = { at, from: 'outside' as const };
  if (pane.condition === 'crazed')
    return twist >= GLASS.toughened.rack * 0.5
      ? { ...pane, condition: 'shattered' }
      : pane;
  switch (pane.kind) {
    case 'laminated': {
      const g = GLASS.laminated;
      if (twist >= g.rackWeb)
        return worsen(pane, {
          ...hit,
          condition: 'cracked',
          pattern: 'spider',
          severity: 1,
        });
      if (twist >= g.rackCrack)
        return worsen(pane, {
          ...hit,
          condition: 'cracked',
          pattern: 'edge',
          severity: clamp(0.25 + (0.5 * twist) / g.rackWeb, 0, 0.75),
        });
      return pane;
    }
    case 'toughened':
      return twist >= GLASS.toughened.rack
        ? worsen(pane, {
            ...hit,
            condition: holds ? 'crazed' : 'shattered',
            pattern: 'craze',
            severity: 1,
          })
        : pane;
    case 'annealed':
    case 'mirror':
    case 'pressed': {
      const g = GLASS[pane.kind];
      if (twist >= g.rackShatter)
        return worsen(pane, {
          ...hit,
          condition: 'shattered',
          pattern: 'edge',
          severity: 1,
        });
      if (twist >= g.rackCrack)
        return worsen(pane, {
          ...hit,
          condition: 'cracked',
          pattern: 'edge',
          severity: 0.45,
        });
      return pane;
    }
  }
}

/** The heat at which a pane of this kind cracks and at which it breaks out (°C across it); Infinity where it does not. */
export function heatLimits(kind: GlassKind): {
  cracks: number;
  breaks: number;
} {
  switch (kind) {
    case 'laminated':
      // It cracks; the interlayer holds it in until it burns (a fire's end, not drawn here).
      return { cracks: GLASS.laminated.heatCracks, breaks: Infinity };
    case 'toughened':
      return {
        cracks: GLASS.toughened.heatShatters,
        breaks: GLASS.toughened.heatShatters,
      };
    case 'annealed':
      return {
        cracks: GLASS.annealed.heatCracks,
        breaks: GLASS.annealed.heatShatters,
      };
    case 'pressed':
      return { cracks: GLASS.pressed.heatCracks, breaks: Infinity };
    case 'mirror':
      return { cracks: GLASS.mirror.heatCracks, breaks: Infinity };
  }
}

/**
 * `seconds` of a fire's radiant heat on a pane (`flux`, kW/m²): the heat across it heads toward `heatPerFlux` × flux
 * and falls back without it. Past its limit it cracks (annealed, laminated, lenses, mirrors: long wandering heat
 * cracks) or shatters (toughened: crazed in a holding frame, else out); annealed breaks out past its higher limit.
 * Cold water thrown on a hot pane shocks it: past `waterShock` of the way to its limit it breaks there and then.
 */
export function heatGlass(
  pane: PaneGlass,
  flux: number,
  seconds: number,
  holds: boolean,
  water = false,
): PaneGlass {
  if (pane.condition === 'missing') return pane;
  const target = Math.max(0, flux) * GLASS.heatPerFlux;
  const k = 1 - Math.exp(-Math.max(0, seconds) / GLASS.heatSeconds);
  const heat = pane.heat + (target - pane.heat) * k;
  let next: PaneGlass = heat === pane.heat ? pane : { ...pane, heat };
  if (isOut(next)) return next;
  const limits = heatLimits(next.kind);
  const shocked = water && heat >= limits.cracks * GLASS.waterShock;
  const cracks = heat >= limits.cracks || shocked;
  if (!cracks) return next;
  const hit = { at: { u: 0.5, v: 0.3 }, from: 'inside' as const };
  if (next.kind === 'toughened')
    return worsen(next, {
      ...hit,
      condition: holds ? 'crazed' : 'shattered',
      pattern: 'craze',
      severity: 1,
    });
  if (next.kind === 'annealed' && (heat >= limits.breaks || shocked))
    return worsen(next, {
      ...hit,
      condition: 'shattered',
      pattern: 'heat',
      severity: 1,
    });
  next = worsen(next, {
    ...hit,
    condition: 'cracked',
    pattern: 'heat',
    severity: 0.6,
  });
  return next;
}

/**
 * The crash's local blow on a pane (crash.ts `blowAt`, the same fading over the crush as the vehicle's parts) as the
 * crush of its own frame there: a door struck in the side takes nearly all of it. Returns the rack (m).
 */
export function crashRack(
  spec: GlassPaneSpec,
  collision: Collision,
  deltaV: number,
  crush: number,
): number {
  if (deltaV <= 0) return 0;
  const reach = Math.max(spec.width, spec.tall) / 2;
  const there = blowAt(
    { along: spec.along, across: spec.across, height: spec.height, reach },
    collision,
    deltaV,
    crush,
  );
  // The crush where it sits: the whole crush on the struck face, its share fading with the blow.
  const local = crush * (there / deltaV) * spec.local;
  const ends = endCrush(collision, crush);
  let rack = local;
  for (const frame of spec.frames)
    rack += frame.share * Math.max(0, ends[frame.end] - frame.from);
  return rack / (spec.stiff ?? 1);
}

/** The crush (m) a blow puts on each end and side of the vehicle: on the struck one, by how squarely it struck. */
export function endCrush(
  collision: Pick<Collision, 'into'>,
  crush: number,
): Record<GlassEnd, number> {
  const { along, across } = collision.into;
  // `into` is the push into the vehicle: a head-on hit pushes it back (along < 0), so the struck end is the other way.
  return {
    front: Math.max(0, -along) * crush,
    rear: Math.max(0, along) * crush,
    right: Math.max(0, -across) * crush,
    left: Math.max(0, across) * crush,
  };
}

/** Where on a pane (u across seen from outside, v up) a point of the vehicle's frame falls: for strike points. */
export function paneSpot(
  spec: GlassPaneSpec,
  point: { along: number; across: number; height: number },
): { u: number; v: number } {
  // The pane's right as seen from outside, looking in along −facing with up up (the frame along, up, across is
  // right-handed): (−facing) × up = (facing.across, 0, −facing.along).
  const f = spec.facing;
  const norm = Math.hypot(f.across, f.along) || 1;
  const ra = f.across / norm;
  const rc = -f.along / norm;
  const da = point.along - spec.along;
  const dc = point.across - spec.across;
  const dh = point.height - spec.height;
  const u = 0.5 + (da * ra + dc * rc) / spec.width;
  // Up the pane: along its slope (the vertical and the along-facing component).
  const slope = Math.hypot(
    1,
    Math.abs(f.up) / Math.max(0.2, Math.hypot(f.along, f.across)),
  );
  const v = 0.5 + (dh * slope) / spec.tall;
  return { u: clamp(u, 0, 1), v: clamp(v, 0, 1) };
}

/** What a pane in its state lets through and does. */
export interface GlassEffects {
  /** How well one sees through it, 0 (opaque, or a web) – 1 (clear, or open). */
  seeThrough: number;
  /** Its share open to rain and air: 1 out of its frame, a little through a laminated web's sag, else 0. */
  open: number;
  /** Whether its winder can still wind it: a crazed pane would drop its cubes, a badly cracked one jam or split. */
  winds: boolean;
  /** What it spills to draw (crumbs of toughened, shards of annealed, chunks of a lens, slivers of a mirror). */
  spill: 'none' | 'crumbs' | 'shards' | 'chunks' | 'slivers';
  /** Whether the edges left can cut a hand (annealed shards; a lens's chunks). */
  cuts: boolean;
}

/** What a pane in its state means: the view through it, the rain and air through it, its winder, what it spills. */
export function glassEffects(pane: PaneGlass): GlassEffects {
  const spillOf = (): GlassEffects['spill'] => {
    switch (pane.kind) {
      case 'toughened':
        return 'crumbs';
      case 'annealed':
        return 'shards';
      case 'pressed':
        return 'chunks';
      case 'mirror':
        return 'slivers';
      case 'laminated':
        return 'none';
    }
  };
  switch (pane.condition) {
    case 'intact':
      return {
        seeThrough: 1,
        open: 0,
        winds: true,
        spill: 'none',
        cuts: false,
      };
    case 'chipped':
      return {
        seeThrough: 0.97,
        open: 0,
        winds: true,
        spill: 'none',
        cuts: false,
      };
    case 'cracked':
      return {
        seeThrough: clamp(1 - 0.6 * pane.severity, 0.25, 1),
        // A laminated web sags out of its seal at the edges.
        open: pane.kind === 'laminated' && pane.severity >= 0.9 ? 0.05 : 0,
        winds: pane.severity < 0.6,
        spill: 'none',
        cuts: pane.kind === 'annealed',
      };
    case 'crazed':
      return {
        seeThrough: 0.08,
        open: 0,
        winds: false,
        spill: 'none',
        cuts: false,
      };
    case 'shattered':
      return {
        seeThrough: 1,
        // A mirror's broken glass stays on its backing: no opening.
        open: pane.kind === 'mirror' ? 0 : 1,
        winds: true,
        spill: spillOf(),
        cuts: pane.kind === 'annealed' || pane.kind === 'pressed',
      };
    case 'missing':
      return {
        seeThrough: 1,
        open: pane.kind === 'mirror' ? 0 : 1,
        winds: true,
        spill: 'none',
        cuts: false,
      };
  }
}

/** The Workshop: a pane set to a state (one its kind can be in; any other is taken to the nearest it can), or replaced (`intact`). */
export function setGlass(
  pane: PaneGlass,
  condition: GlassCondition,
  at: { u: number; v: number } = { u: 0.5, v: 0.5 },
): PaneGlass {
  const allowed = conditionsOf(pane.kind);
  const chosen = allowed.includes(condition)
    ? condition
    : condition === 'cracked' || condition === 'crazed'
      ? pane.kind === 'toughened'
        ? 'crazed'
        : 'cracked'
      : 'cracked';
  if (chosen === 'intact' || chosen === 'missing')
    return { ...wholePane(pane.kind, pane.seed), condition: chosen };
  const pattern: CrackPattern =
    chosen === 'chipped'
      ? 'chip'
      : chosen === 'crazed' || pane.kind === 'toughened'
        ? 'craze'
        : pane.kind === 'laminated'
          ? 'bullseye'
          : 'star';
  return {
    ...pane,
    condition: chosen,
    pattern,
    at,
    severity: chosen === 'chipped' ? 0.08 : chosen === 'cracked' ? 0.6 : 1,
    from: 'outside',
  };
}

/** A pane's state in a few words ("cracked (bullseye)", "crazed", "out"). */
export function glassWords(pane: PaneGlass): string {
  switch (pane.condition) {
    case 'intact':
      return 'whole';
    case 'chipped':
      return 'chipped';
    case 'cracked':
      return pane.pattern === 'spider'
        ? 'cracked (spider web, sagging)'
        : `cracked (${pane.pattern === 'edge' ? 'from the edge' : pane.pattern === 'heat' ? 'by heat' : (pane.pattern ?? 'star')})`;
    case 'crazed':
      return 'crazed (opaque)';
    case 'shattered':
      return pane.kind === 'mirror' ? 'shattered' : 'out';
    case 'missing':
      return 'removed';
  }
}

/** A head's effective mass (kg) for a strike (the head and some of the neck), and a person on foot's head striking a bonnet's glass. */
export const HEAD = { mass: 5, onFoot: 4.5 } as const;

/** The energy (J) of a head striking glass at `speed` (m/s). */
export const headEnergy = (speed: number, mass: number = HEAD.mass): number =>
  0.5 * mass * Math.max(0, speed) ** 2;
