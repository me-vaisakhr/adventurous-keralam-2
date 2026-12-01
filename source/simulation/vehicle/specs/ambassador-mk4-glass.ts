import type { GlassPaneSpec } from '../../glass.js';
import type { CabinSpec } from '../cabin.js';
import type { WindowsSpec } from '../windows.js';
import type { AmbassadorPart } from './ambassador-mk4.js';

/**
 * The Mark 4's opening glass (windows.ts) and its cabin in the weather (cabin.ts), measured on the model
 * (apps/client/src/ambassador-mk4: body.ts cuts the panes, the door cards carry the winders).
 *
 * - Four winding door windows, each on a manual crank winder (about three and a half turns from shut to down); each
 *   side's door glass is that side's glass part (`glass-left`, `glass-right`). The rear doors carry a fixed quarter
 *   pane behind their divider, which is what lets the main pane go nearly all the way down past the rear wheel arch:
 *   the arch's lip and the regulator's lift arm under the glass leave room for all but the last few centimetres of
 *   it (the model's rear pane, down to 0.95, keeps its top edge about 2 cm proud of the waist and its lower back
 *   corner 7 cm over the arch).
 * - The front doors' quarter-lights (vent windows) swing open on their near-upright pivots, the back edge out, for air.
 *   Their opening is small: the gap round the swung pane.
 *
 * Areas from the model's panes (the front about 0.70 × 0.42 m less its rounded corners, the rear 0.61 × 0.42 m).
 * Unverified against a real car's measurements.
 */
export type Mk4Pane =
  | 'window-front-left'
  | 'window-front-right'
  | 'window-rear-left'
  | 'window-rear-right'
  | 'quarter-front-left'
  | 'quarter-front-right';

export const MK4_PANES: readonly Mk4Pane[] = [
  'window-front-left',
  'window-front-right',
  'window-rear-left',
  'window-rear-right',
  'quarter-front-left',
  'quarter-front-right',
];

export const AMBASSADOR_MK4_WINDOWS: WindowsSpec<Mk4Pane, AmbassadorPart> = {
  panes: {
    'window-front-left': {
      kind: 'winding',
      travel: 1,
      turns: 3.5,
      area: 0.26,
      glass: 'glass-left',
    },
    'window-front-right': {
      kind: 'winding',
      travel: 1,
      turns: 3.5,
      area: 0.26,
      glass: 'glass-right',
    },
    'window-rear-left': {
      kind: 'winding',
      travel: 0.95,
      turns: 3.3,
      area: 0.23,
      glass: 'glass-left',
    },
    'window-rear-right': {
      kind: 'winding',
      travel: 0.95,
      turns: 3.3,
      area: 0.23,
      glass: 'glass-right',
    },
    'quarter-front-left': {
      kind: 'swinging',
      travel: 1,
      turns: 0,
      area: 0.05,
      glass: 'glass-left',
    },
    'quarter-front-right': {
      kind: 'swinging',
      travel: 1,
      turns: 0,
      area: 0.05,
      glass: 'glass-right',
    },
  },
  turnsPerSecond: 1.2,
  swingPerSecond: 1.5,
};

/**
 * The cabin: two benches' foam and the carpets soak up about 15 L before they are wet through; with about half a
 * square metre open (two windows down) a fire in it gets as much air as in the open.
 */
export const AMBASSADOR_MK4_CABIN: CabinSpec = { holds: 15, openAt: 0.5 };

/**
 * The other openings into the cabin (m²): a door's aperture when open (its share of the full swing), the windscreen's
 * and the rear window's when their glass is gone, a rear door's fixed pane's.
 */
export const MK4_CABIN_OPENINGS = {
  door: 0.9,
  windscreen: 0.75,
  rearWindow: 0.55,
  /** A rear door's fixed rear pane, out (about 0.26 × 0.40 m less its rounded corner). */
  rearPane: 0.09,
} as const;

/**
 * Every piece of glass on the Mark 4 (glass.ts), measured on the model (apps/client/src/ambassador-mk4): the
 * windscreen and the rear window; each door's winding drop glass, the front doors' quarter-lights and the rear doors'
 * fixed rear panes; the two door mirrors and the inside mirror; the headlamps' and tail lamps' lenses.
 */
export type Mk4GlassPane =
  | 'windscreen'
  | 'rear-window'
  | 'window-front-left'
  | 'window-front-right'
  | 'window-rear-left'
  | 'window-rear-right'
  | 'quarter-front-left'
  | 'quarter-front-right'
  | 'pane-rear-left'
  | 'pane-rear-right'
  | 'mirror-left'
  | 'mirror-right'
  | 'mirror-inside'
  | 'headlamp-left'
  | 'headlamp-right'
  | 'tail-lamp-left'
  | 'tail-lamp-right';

export const MK4_GLASS_PANES: readonly Mk4GlassPane[] = [
  'windscreen',
  'rear-window',
  'window-front-left',
  'window-front-right',
  'window-rear-left',
  'window-rear-right',
  'quarter-front-left',
  'quarter-front-right',
  'pane-rear-left',
  'pane-rear-right',
  'mirror-left',
  'mirror-right',
  'mirror-inside',
  'headlamp-left',
  'headlamp-right',
  'tail-lamp-left',
  'tail-lamp-right',
];

/**
 * The windscreen's glass: toughened by default. Indian cars of 1980 (the Ambassador, the Premier Padmini, the Standard
 * Herald) were mostly glazed in toughened glass all round, the windscreen too; laminated windscreens came in over the
 * 1980s and were made compulsory much later (unverified: period photographs of crazed and missing Ambassador
 * windscreens, owners' accounts of punching out a crazed screen to see the road, and Indian glazing rules as generally
 * reported; to be checked). The Workshop can fit a laminated one.
 */
export type Mk4WindscreenGlass = 'toughened' | 'laminated';
export const MK4_WINDSCREEN_DEFAULT: Mk4WindscreenGlass = 'toughened';

/** The Workshop's glass part each pane belongs to (the windscreen, the rear window, each side's door glass); none for mirrors and lamps. */
export const MK4_GLASS_PART: Readonly<
  Record<Mk4GlassPane, AmbassadorPart | undefined>
> = {
  windscreen: 'glass-front',
  'rear-window': 'glass-rear',
  'window-front-left': 'glass-left',
  'window-rear-left': 'glass-left',
  'quarter-front-left': 'glass-left',
  'pane-rear-left': 'glass-left',
  'window-front-right': 'glass-right',
  'window-rear-right': 'glass-right',
  'quarter-front-right': 'glass-right',
  'pane-rear-right': 'glass-right',
  'mirror-left': undefined,
  'mirror-right': undefined,
  'mirror-inside': undefined,
  'headlamp-left': 'headlamp-left',
  'headlamp-right': 'headlamp-right',
  'tail-lamp-left': 'tail-lamp-left',
  'tail-lamp-right': 'tail-lamp-right',
};

/** The opening window (windows.ts) each door glass is, for its winder. */
export const MK4_GLASS_WINDOW: Readonly<
  Partial<Record<Mk4GlassPane, Mk4Pane>>
> = {
  'window-front-left': 'window-front-left',
  'window-front-right': 'window-front-right',
  'window-rear-left': 'window-rear-left',
  'window-rear-right': 'window-rear-right',
  'quarter-front-left': 'quarter-front-left',
  'quarter-front-right': 'quarter-front-right',
};

/**
 * A door's glass: toughened, its frame racked by its own door's crush (`local`) and, in a head-on, by the front's
 * crush once the A-pillar is pushed back (the front doors past 0.38 m of crush) or the rear's (the rear doors past
 * 0.35 m). A side's sign: −1 left, +1 right.
 */
const doorGlass = (
  along: number,
  side: -1 | 1,
  width: number,
  front: boolean,
  stiff = 1,
): GlassPaneSpec => ({
  kind: 'toughened',
  along,
  across: side * 0.67,
  height: 1.24,
  width,
  tall: 0.42,
  facing: { along: 0, across: side * 0.99, up: 0.12 },
  holds: false,
  frames: front
    ? [{ end: 'front', from: 0.38, share: 0.15 }]
    : [{ end: 'rear', from: 0.35, share: 0.15 }],
  local: 0.25,
  stiff,
});

/** A lamp's pressed lens at its crash part's place (its own breaking blow there: glass.ts `GLASS.lensCracks`). */
const lens = (
  along: number,
  across: number,
  height: number,
  size: number,
  facing: number,
): GlassPaneSpec => ({
  kind: 'pressed',
  along,
  across,
  height,
  width: size,
  tall: size,
  facing: { along: facing, across: 0, up: 0 },
  holds: true,
  frames: [],
  local: 1,
});

/**
 * The Mark 4's glass, by pane: the windscreen (its kind as fitted; toughened by default) raked back at about 33°, its
 * frame racked by the front's crush past 0.18 m (the bumper, the grille and the radiator's space used, the engine
 * pushed back onto the bulkhead); the rear window likewise by the rear's past 0.15 m; the door glass; the door mirrors
 * on the front doors (racked as they are, knocked in a side swipe) and the inside mirror on the screen's header; the
 * lamps' lenses at their crash parts' places. Rounded, unverified.
 */
export function mk4GlassSpec(
  windscreen: Mk4WindscreenGlass = MK4_WINDSCREEN_DEFAULT,
): Readonly<Record<Mk4GlassPane, GlassPaneSpec>> {
  return {
    windscreen: {
      kind: windscreen,
      along: 0.67,
      across: 0,
      height: 1.26,
      width: 1.29,
      tall: 0.47,
      facing: { along: 0.83, across: 0, up: 0.55 },
      holds: true,
      frames: [{ end: 'front', from: 0.18, share: 0.12 }],
      local: 0.15,
    },
    'rear-window': {
      kind: 'toughened',
      along: -1.35,
      across: 0,
      height: 1.27,
      width: 1.06,
      tall: 0.49,
      facing: { along: -0.79, across: 0, up: 0.61 },
      holds: true,
      frames: [{ end: 'rear', from: 0.15, share: 0.12 }],
      local: 0.15,
    },
    'window-front-left': doorGlass(0.14, -1, 0.71, true),
    'window-front-right': doorGlass(0.14, 1, 0.71, true),
    'window-rear-left': doorGlass(-0.59, -1, 0.61, false),
    'window-rear-right': doorGlass(-0.59, 1, 0.61, false),
    'quarter-front-left': doorGlass(0.55, -1, 0.36, true, 1.5),
    'quarter-front-right': doorGlass(0.55, 1, 0.36, true, 1.5),
    'pane-rear-left': doorGlass(-1.0, -1, 0.26, false, 1.5),
    'pane-rear-right': doorGlass(-1.0, 1, 0.26, false, 1.5),
    'mirror-left': {
      kind: 'mirror',
      along: 0.62,
      across: -0.86,
      height: 1.12,
      width: 0.07,
      tall: 0.07,
      facing: { along: -1, across: 0, up: 0 },
      holds: true,
      frames: [{ end: 'front', from: 0.4, share: 0.15 }],
      local: 1,
    },
    'mirror-right': {
      kind: 'mirror',
      along: 0.62,
      across: 0.87,
      height: 1.12,
      width: 0.07,
      tall: 0.07,
      facing: { along: -1, across: 0, up: 0 },
      holds: true,
      frames: [{ end: 'front', from: 0.4, share: 0.15 }],
      local: 1,
    },
    'mirror-inside': {
      kind: 'mirror',
      along: 0.4,
      across: 0,
      height: 1.44,
      width: 0.2,
      tall: 0.05,
      facing: { along: -1, across: 0, up: 0 },
      holds: true,
      frames: [{ end: 'front', from: 0.35, share: 0.05 }],
      local: 0,
    },
    'headlamp-left': lens(1.93, -0.6, 0.75, 0.18, 1),
    'headlamp-right': lens(1.93, 0.6, 0.75, 0.18, 1),
    'tail-lamp-left': lens(-2.23, -0.64, 0.72, 0.1, -1),
    'tail-lamp-right': lens(-2.23, 0.64, 0.72, 0.1, -1),
  };
}
