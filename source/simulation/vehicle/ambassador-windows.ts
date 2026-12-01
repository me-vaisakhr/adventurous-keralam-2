import { glassEffects } from '../glass.js';
import { mk4PaneOut, type Mk4Glass } from './ambassador-glass.js';
import { cabinAir, stepCabinWet } from './cabin.js';
import type { AmbassadorPart } from './specs/ambassador-mk4.js';
import {
  AMBASSADOR_MK4_CABIN,
  AMBASSADOR_MK4_WINDOWS,
  MK4_CABIN_OPENINGS,
  MK4_GLASS_PART,
  type Mk4GlassPane,
  type Mk4Pane,
} from './specs/ambassador-mk4-glass.js';
import { pushOnce } from './units.js';
import { paneOpening, panesOpenArea, workPanes } from './windows.js';
import type {
  Ambassador,
  AmbassadorInput,
  AmbassadorWorld,
  Opening,
} from './ambassador.js';

/**
 * The Mark 4's windows and its cabin in the weather, on the shared parts (windows.ts, cabin.ts) with its own figures
 * (specs/ambassador-mk4-glass.ts): the panes wound or swung toward what the input asks (whoever turns the winder: it
 * needs no key), and the seats and carpets wetted by the rain through whatever stands open (its windows and
 * quarter-lights, its doors, a pane or door gone, the glass broken out by a fire) and dried once it stops. The same
 * openings are the air a fire in the cabin breathes (`mk4CabinAir`). Pure but for `stepMk4Glass`, which writes the
 * frame's own copy.
 */

const DOORS = [
  'door-front-left',
  'door-front-right',
  'door-rear-left',
  'door-rear-right',
] as const satisfies readonly (Opening & AmbassadorPart)[];

/** The car as its glass is read: its parts, and its damage record's glass when it has one (whole when not). */
type Glazed = Pick<Ambassador, 'parts'> & {
  damage?: { glass?: Mk4Glass | undefined } | undefined;
};

/** Whether one pane is out of its frame: its glass (ambassador-glass.ts) shattered out or removed, or its glass part off. */
const outOf =
  (car: Glazed) =>
  (pane: Mk4GlassPane): boolean => {
    const glass = car.damage?.glass;
    if (glass) return mk4PaneOut({ parts: car.parts, damage: { glass } }, pane);
    const part = MK4_GLASS_PART[pane];
    return part !== undefined && !car.parts[part].fitted;
  };

/** A window's glass gone: each opening pane is the glass pane of the same name. */
const missingFrom =
  (car: Glazed) =>
  (pane: Mk4Pane): boolean =>
    outOf(car)(pane);

/**
 * What stands open into its cabin now (m²): panes wound down or out of their frames, the rear doors' fixed panes out,
 * doors (open, or gone), the windscreen and rear window out (or a laminated windscreen's web sagging at its edges).
 */
export function mk4CabinOpen(
  car: Pick<Ambassador, 'windows' | 'open' | 'parts'> & Glazed,
): number {
  const { parts } = car;
  const out = outOf(car);
  let open = panesOpenArea(
    AMBASSADOR_MK4_PANE_GLASS,
    car.windows,
    missingFrom(car),
  );
  for (const pane of ['pane-rear-left', 'pane-rear-right'] as const)
    if (out(pane)) open += MK4_CABIN_OPENINGS.rearPane;
  for (const door of DOORS)
    open += MK4_CABIN_OPENINGS.door * (parts[door].fitted ? car.open[door] : 1);
  const screen = car.damage?.glass?.windscreen;
  if (out('windscreen')) open += MK4_CABIN_OPENINGS.windscreen;
  else if (screen)
    open += MK4_CABIN_OPENINGS.windscreen * glassEffects(screen).open;
  if (out('rear-window')) open += MK4_CABIN_OPENINGS.rearWindow;
  return open;
}

/** The opening panes keyed by their own names as glass (each pane's glass is the glass pane of its name). */
const AMBASSADOR_MK4_PANE_GLASS = {
  ...AMBASSADOR_MK4_WINDOWS,
  panes: Object.fromEntries(
    Object.entries(AMBASSADOR_MK4_WINDOWS.panes).map(([pane, each]) => [
      pane,
      { ...each, glass: pane as Mk4Pane },
    ]),
  ) as Record<
    Mk4Pane,
    (typeof AMBASSADOR_MK4_WINDOWS.panes)[Mk4Pane] & { glass: Mk4Pane }
  >,
};

/** How open its cabin is to the air for a fire in it (0 shut tight – 1 wide open). */
export const mk4CabinAir = (
  car: Pick<Ambassador, 'windows' | 'open' | 'parts'> & Glazed,
): number => cabinAir(AMBASSADOR_MK4_CABIN, mk4CabinOpen(car));

/** A pane's opening now (0 shut – 1 fully open): wound or swung open, or its glass out (or its side's glass part off). */
export const mk4PaneOpening = (
  car: Pick<Ambassador, 'windows' | 'parts'> & Glazed,
  pane: Mk4Pane,
): number =>
  paneOpening(AMBASSADOR_MK4_PANE_GLASS, car.windows, pane, missingFrom(car));

/** The frame's windows and cabin: the panes worked toward what is asked, the seats wetted or dried. Mutates `next`. */
export function stepMk4Glass(
  next: Ambassador,
  input: AmbassadorInput,
  world: AmbassadorWorld,
  seconds: number,
): void {
  // A pane whose glass is crazed or badly cracked stays where it is: wound, it would drop its cubes or split.
  const glass = next.damage.glass;
  const jammed = (pane: Mk4Pane): boolean =>
    glass !== undefined && !glassEffects(glass[pane]).winds;
  const worked = workPanes(
    AMBASSADOR_MK4_WINDOWS,
    next.windows,
    input.windows,
    seconds,
    jammed,
  );
  for (const [pane, want] of Object.entries(input.windows ?? {}) as [
    Mk4Pane,
    number | undefined,
  ][])
    if (want !== undefined && want !== next.windows[pane] && jammed(pane))
      pushOnce(next.events, 'window-jammed');
  next.windows = worked;
  next.cabinWet = stepCabinWet(AMBASSADOR_MK4_CABIN, next.cabinWet, {
    rain: world.rain,
    wind: world.wind ?? 0,
    speed: next.speed,
    open: mk4CabinOpen(next),
    seconds,
  });
}
