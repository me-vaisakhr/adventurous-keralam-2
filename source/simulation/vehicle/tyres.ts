import { crashRandom } from '../crash.js';
import {
  CAR_TYRE,
  LEAKS,
  beadRollsOff,
  blowOutRate,
  edgeHit,
  flatSpotDepth,
  leakDown,
  pumpStroke,
  treadSeparationRate,
  treadWear,
  tyreHeat,
  valveTearRate,
  type Leak,
  type TyreFault,
  type TyreGround,
  type TyreSize,
} from '../tyre.js';

/**
 * A vehicle's tyres as they live through its frames (any vehicle's: the tyre model, tyre.ts, gives the physics, this
 * keeps each tyre's state and steps it): air leaking out, heat built by flexing, and each way it fails happening in
 * play: a pothole's or kerb's edge pinching the tube or bulging the sidewall, a soft tyre cornered hard rolling its
 * bead off or driven soft tearing its valve out, a hot one blowing out, a hot retread shedding its tread, a locked
 * skid grinding a flat spot; driven flat it is ruined, and on and on, the rubber under the rim is ground away until the
 * rim runs on the road. Its tread wears by its pressure, load and ground. The Workshop's faults and mends, and a
 * crash's, are here too. The chances use a seeded random, so a run repeats. Pure but for `stepTyre`, which changes the
 * tyre it is given (a vehicle's step copies its tyres first).
 */

export interface TyreState {
  /** Pressure (kPa above the air), the hole letting it out, tread left (0 bald – 1 new), and ruined by running flat. */
  kPa: number;
  leak: Leak;
  tread: number;
  ruined: boolean;
  /** How much hotter than the air it runs (°C); as cool as the air when absent. */
  heat?: number;
  /** What last let its air out or spoilt it (TYRE_FAULTS): for the puncture shop, the readout and the look. */
  fault?: TyreFault;
  /** Cords broken by a hard hit: a bubble on the sidewall, and it blows out far sooner. */
  bulged?: boolean;
  /** A retread, and its tread come away from the carcass (a strip flapping as it turns). */
  retread?: boolean;
  separated?: boolean;
  /** A locked skid's flat spot on the tread (m deep). */
  flatSpot?: number;
  /** How far it has been driven flat (m): the rubber under the rim ground away (`chewedShare`). */
  flatRun?: number;
  /** How much lower its hub rides than pumped right (m), as its vehicle's last step set it: for the look. */
  drop?: number;
}

/** Below this pressure (kPa) a tyre is flat: driven, it is ruined and its rubber is chewed. */
export const FLAT_KPA = 25;
/**
 * Driven flat this far (m), the folded rubber under the rim is ground away and the rim runs on the road; a blown-out
 * carcass, already torn, goes twice as fast. Rounded, unverified.
 */
export const CHEW_METRES = 3000;
/** A tyre warms toward its running heat, and cools standing, over about this long (s). */
const WARMS = 150;
/** A ground rise steeper than this (rise over run) is an edge the tyre hits, not a slope it rolls up. */
const EDGE_SLOPE = 0.25;
/** Cornering harder than this (m/s²) can roll a soft bead off. */
const BEAD_SIDEWAYS = 1;
/** Driven at least this fast (m/s) a flat tyre is ruined (it was 3 in the Ambassador's step). */
const RUINS_ABOVE = 3;

/** How much of the rubber under the rim driving flat has ground away (0–1): at 1 the rim runs on the road. */
export const chewedShare = (tyre: Pick<TyreState, 'flatRun'>): number =>
  Math.min(1, Math.max(0, tyre.flatRun ?? 0) / CHEW_METRES);

/** A new tyre on its wheel, pumped to its working pressure. */
export const newTyre = (size: TyreSize = CAR_TYRE): TyreState => ({
  kPa: size.working,
  leak: 'none',
  tread: 1,
  ruined: false,
});

/** One frame of a tyre's use, for `stepTyre`. */
export interface TyreStep {
  seconds: number;
  /** The vehicle's speed (m/s; its sign is ignored) and the ground under the tyre. */
  speed: number;
  ground: TyreGround;
  /** The load on it (kg) and the air's temperature (°C). */
  loadKg: number;
  air: number;
  /** How hard it is cornering (m/s², either way). */
  sideways: number;
  /** Its wheel locked and sliding this frame. */
  locked: boolean;
  /** The steepest edge it met this frame (m: a pothole's far lip, a kerb), 0 for none (`steepestEdge`). */
  edge: number;
  /** A seed for this frame's chances (the same seed, the same outcome). */
  seed: number;
}

/**
 * One frame of a tyre, changing it: the leak, the heat, the faults it meets (each returned once, as its TYRE_FAULTS
 * id, with 'flat' when it goes flat and 'on-rim' when its rim reaches the road), the flat spot, the ruin and chewing
 * of running flat, and the tread's wear.
 */
export function stepTyre(
  tyre: TyreState,
  step: TyreStep,
  size: TyreSize = CAR_TYRE,
): string[] {
  const happened: string[] = [];
  const dt = Math.max(0, step.seconds);
  const speed = Math.abs(step.speed);
  const metres = speed * dt;
  const wasFlat = tyre.kPa < FLAT_KPA;
  const wasOnRim = chewedShare(tyre) >= 1;
  const random = crashRandom(step.seed);
  const fail = (fault: TyreFault, leak?: Leak) => {
    tyre.fault = fault;
    if (leak !== undefined) tyre.leak = leak;
    happened.push(fault);
  };

  tyre.kPa = leakDown(tyre.kPa, dt, tyre.leak, size);
  // It heats by flexing toward its running heat (far hotter soft or flat), and cools again standing.
  const heat = tyre.heat ?? 0;
  const running = tyreHeat(tyre.kPa, step.loadKg, speed, size);
  tyre.heat = heat + (running - heat) * (1 - Math.exp(-dt / WARMS));
  const celsius = step.air + tyre.heat;

  // Hot enough it blows out (a bulged one far sooner); one already flat tears its carcass instead.
  if (
    tyre.fault !== 'blow-out' &&
    random() < blowOutRate(celsius, false, tyre.bulged === true) * dt
  )
    fail('blow-out', tyre.kPa >= FLAT_KPA ? 'burst' : undefined);
  if (
    tyre.retread === true &&
    tyre.separated !== true &&
    random() < treadSeparationRate(celsius, true) * dt
  ) {
    tyre.separated = true;
    happened.push('tread-separation');
  }
  if (tyre.kPa >= FLAT_KPA && tyre.leak !== 'burst') {
    // Driven soft it creeps round the rim and tears its valve out; cornered hard soft, its bead rolls off.
    if (random() < valveTearRate(tyre.kPa, speed, size) * dt)
      fail('valve-torn', 'burst');
    else if (
      speed > 2 &&
      Math.abs(step.sideways) > BEAD_SIDEWAYS &&
      beadRollsOff(tyre.kPa, step.sideways, size)
    ) {
      fail('bead-off', 'burst');
      tyre.kPa = 0;
    }
  }
  // An edge hit fast or soft bottoms it on the rim: the tube pinched, and harder the sidewall's cords broken.
  if (step.edge > 0 && tyre.kPa >= FLAT_KPA) {
    const hit = edgeHit(tyre.kPa, step.loadKg, step.edge, speed, size);
    if (hit.bulge && tyre.bulged !== true) {
      tyre.bulged = true;
      happened.push('bulge');
    }
    if (hit.pinch && tyre.leak !== 'burst' && tyre.leak !== 'gash')
      fail('pinch-flat', 'pinch');
  }
  // A locked wheel grinds its flat spot as far as it slides.
  if (step.locked && speed > 1)
    tyre.flatSpot = Math.min(
      size.tread,
      (tyre.flatSpot ?? 0) + flatSpotDepth(metres, size),
    );
  // Flat and driven: ruined, and the rubber under the rim chewed away with distance.
  if (tyre.kPa < FLAT_KPA) {
    if (speed > RUINS_ABOVE) tyre.ruined = true;
    tyre.flatRun =
      (tyre.flatRun ?? 0) + metres * (tyre.fault === 'blow-out' ? 2 : 1);
  }
  // The tread: worn by pressure, load and ground (soft wears the shoulders, hard the centre: the mean here); what the
  // road chews off a flat goes with its rubber.
  const wear = treadWear(tyre.kPa, step.loadKg, step.ground, size);
  tyre.tread = Math.max(
    0,
    Math.min(
      tyre.tread - (((wear.centre + wear.shoulder) / 2) * metres) / size.tread,
      1 - chewedShare(tyre),
    ),
  );
  if (!wasFlat && tyre.kPa < FLAT_KPA) happened.push('flat');
  if (!wasOnRim && chewedShare(tyre) >= 1) happened.push('on-rim');
  return happened;
}

/**
 * The steepest edge (m) in a run of ground heights `spacing` m apart along a wheel's path: the most it rises over
 * consecutive steps each steeper than an edge (a pothole's far lip, a kerb's face). Slopes, ramps and breakers rolled
 * over are no edge (0).
 */
export function steepestEdge(
  heights: ArrayLike<number>,
  count: number,
  spacing: number,
): number {
  let most = 0;
  let run = 0;
  const steep = EDGE_SLOPE * Math.max(1e-4, spacing);
  for (let k = 1; k < count; k += 1) {
    const rise = (heights[k] ?? 0) - (heights[k - 1] ?? 0);
    run = rise > steep ? run + rise : 0;
    if (run > most) most = run;
  }
  return most;
}

/** The Workshop's and the puncture shop's doings to one tyre. */
export type TyreJob =
  | 'pump'
  | 'soft'
  | 'deflate'
  | TyreFault
  | 'retread'
  | 'bald'
  | 'run-flat'
  | 'patch'
  | 'new';

/** What each fault does to the tyre when it is made to happen (its leak from TYRE_FAULTS, set by `withTyreJob`). */
const FAULT_LEAK: Readonly<Partial<Record<TyreFault, Leak>>> = {
  puncture: 'nail',
  'sidewall-cut': 'gash',
  'slow-leak': 'slow',
  'valve-torn': 'burst',
  'pinch-flat': 'pinch',
  'blow-out': 'burst',
  'bead-off': 'burst',
  perished: 'slow',
};
/** The faults patching the tube (and pumping) puts right; the rest want a new tyre. */
const PATCHED: readonly TyreFault[] = [
  'puncture',
  'pinch-flat',
  'slow-leak',
  'valve-torn',
  'bead-off',
  'stone',
];

/**
 * The tyre after a job (the Workshop, the puncture shop, Make trouble): pumped up (to its working pressure: the foot
 * pump's strokes are counted by `strokesTo`), let soft or let right down, a fault made to happen (its leak, the bulge,
 * a retread's tread come away, a skid's flat spot), refitted as a retread, worn bald, run flat until its rim is on the
 * road, patched (a mendable leak stopped and pumped; a ruined or cut tyre is not mended so) or replaced new. Pure.
 */
export function withTyreJob(
  tyre: TyreState,
  job: TyreJob,
  size: TyreSize = CAR_TYRE,
): TyreState {
  switch (job) {
    case 'pump':
      return { ...tyre, kPa: Math.max(tyre.kPa, size.working) };
    case 'soft':
      return { ...tyre, kPa: Math.min(tyre.kPa, size.working * 0.4) };
    case 'deflate':
      return { ...tyre, kPa: 0 };
    case 'retread':
      return { ...newTyre(size), retread: true };
    case 'bald':
      return { ...tyre, tread: 0.04 };
    case 'run-flat':
      return {
        ...tyre,
        kPa: 0,
        ruined: true,
        flatRun: CHEW_METRES,
        tread: 0,
      };
    case 'new':
      return newTyre(size);
    case 'patch': {
      const mendable =
        !tyre.ruined &&
        (tyre.fault === undefined || PATCHED.includes(tyre.fault));
      if (!mendable) return tyre;
      const mended: TyreState = { ...tyre, leak: 'none', kPa: size.working };
      delete mended.fault;
      return mended;
    }
    case 'bulge':
      return { ...tyre, bulged: true, fault: 'bulge' };
    case 'tread-separation':
      return { ...tyre, retread: true, separated: true, fault: job };
    case 'flat-spot':
      return { ...tyre, flatSpot: size.tread * 0.8, fault: job };
    default: {
      const leak = FAULT_LEAK[job];
      return {
        ...tyre,
        fault: job,
        ...(leak !== undefined ? { leak } : {}),
        ...(job === 'bead-off' ? { kPa: 0 } : {}),
      };
    }
  }
}

/** How many foot-pump strokes take the tyre from its pressure now to its working pressure. */
export function strokesTo(kPa: number, size: TyreSize = CAR_TYRE): number {
  let strokes = 0;
  let now = Math.max(0, kPa);
  while (now < size.working && strokes < 10_000) {
    now = pumpStroke(now, size);
    strokes += 1;
  }
  return strokes;
}

/**
 * A crash's blow at a wheel (its delta-v, m/s), changing its tyre: a hard one bursts it, a lesser one cuts its
 * sidewall on the bent rim, a light one only knocks the bead (a slow leak). Returns the fault.
 */
export function tyreFromCrash(tyre: TyreState, deltaV: number): TyreFault {
  const fault: TyreFault =
    deltaV >= 8 ? 'blow-out' : deltaV >= 5 ? 'sidewall-cut' : 'slow-leak';
  tyre.fault = fault;
  const leak = FAULT_LEAK[fault] ?? tyre.leak;
  // A worse hole already there stays.
  if (LEAKS[leak] < LEAKS[tyre.leak]) tyre.leak = leak;
  return fault;
}
