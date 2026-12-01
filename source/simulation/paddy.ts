import { SOILS } from './soil.js';
import { MOVEMENT_SPEEDS } from './stamina.js';

/**
 * A Kerala paddy field (vayal) and its bunds (varambu): each plot holds a
 * few centimetres of water over puddled clay, kept at the level the crop
 * needs by a notch cut in the bund that spills the extra to the plot below.
 * Rain and the canal fill it; the rice and the sun drink it; a little
 * soaks through the puddled clay. Heavy rain with the notches closed brims
 * the plot and overtops the bund, which washes a breach in it. Walking:
 * along the narrow bund, or wading the mud at half speed. Water use and
 * the clay's soaking are typical values (unverified); the weir is the
 * standard broad-crested one.
 */

export const PADDY = {
  /** A bund stands this high over the floor of the plot above it and is this wide on top (m). */
  bund: { height: 0.3, width: 0.45 },
  /** Water the crop and the sun take each day (mm), and what soaks through the puddled clay. */
  use: { crop: 5, bare: 4 },
  soaks: 2,
  /** A notch cut in the bund to keep the water at a level, this wide (m). */
  notch: 0.3,
  /** Wading: the foot sinks this far into puddled mud (m), and walking slows to this share. */
  mud: 0.15,
  wading: 0.5,
  /** Running on a wet bund: chance of slipping into the field each second. */
  bundSlip: { dry: 0.02, wet: 0.2 },
  /**
   * Every bund has a low spot `low` m long, `dip` m lower than the rest,
   * where it overtops first. Water pouring over it faster than `scour`
   * (m³/s per metre) washes it out, the breach widening `rate` m an hour
   * for each m³/s per metre over that, up to `widest` (unverified).
   */
  breach: { low: 1, dip: 0.02, scour: 0.0002, rate: 600, widest: 1.5 },
} as const;

/**
 * A bund's cross-section (m): a rounded earth ridge, flat on top this far either side of its centre line, its banks
 * falling to the ground this far out (the reference stage's paddy field, and the big map's).
 */
export const BUND_RIDGE = { top: 0.15, foot: 0.42 } as const;

/** The water each stage of the crop wants standing in the plot (m). */
export const KEEP = {
  fallow: 0,
  flooded: 0.08,
  transplanted: 0.03,
  growing: 0.06,
  ripening: 0,
  harvested: 0,
} as const;
export type PaddyStage = keyof typeof KEEP;

export interface Plot {
  /** Standing water over the floor (m). */
  water: number;
  /** How soaked the clay is (0 cracked dry, 1 puddled mud). */
  soaked: number;
  /** A breach washed in its lower bund (m wide). */
  breach: number;
}

export const DRY_PLOT: Plot = { water: 0, soaked: 0.1, breach: 0 };

/** Broad-crested weir: flow (m³/s) over a crest `length` m long with `head` m of water above it. */
export const weirFlow = (length: number, head: number) =>
  head > 0 ? 1.7 * length * head ** 1.5 : 0;

export interface PlotInputs {
  /** Plot area (m²). */
  area: number;
  /** Length of its lower bund (m), over which it spills when brimming. */
  edge: number;
  /** Rain (mm/h) and water let in from the canal or the plot above (m³/s). */
  rain: number;
  inflow: number;
  /** The notch: open keeps the water at `keep`; closed, the water rises to the bund top. */
  notch: boolean;
  keep: number;
  /** Rice growing in it drinks more than bare mud. */
  crop: boolean;
  /** Sun and wind drying (mm/h) on top of the crop's own use, from the soil model. */
  drying?: number;
}

export interface PlotStep {
  plot: Plot;
  /** Water leaving over the notch, over the top and through any breach (m³/s, averaged over the step). */
  spill: { notch: number; over: number; breach: number };
}

const MINUTE = 1 / 60;

/** Advance a plot by `hours`. */
export function stepPlot(
  start: Plot,
  inputs: PlotInputs,
  hours: number,
): PlotStep {
  const steps = Math.max(1, Math.ceil(hours / MINUTE));
  const dt = (hours / steps) * 3600;
  let { water, soaked, breach } = start;
  const total = { notch: 0, over: 0, breach: 0 };
  const use =
    ((inputs.crop ? PADDY.use.crop : PADDY.use.bare) + PADDY.soaks) /
    1000 /
    86400;
  const drying = (inputs.drying ?? 0) / 1000 / 3600;
  for (let step = 0; step < steps && hours > 0; step += 1) {
    const gain =
      (Math.max(0, inputs.rain) / 1000 / 3600) * inputs.area +
      Math.max(0, inputs.inflow);
    // Water first wets dry, cracked clay; only then does it stand.
    const thirst = (1 - soaked) * 0.05 * inputs.area;
    let arriving = gain * dt;
    if (thirst > 0) {
      const taken = Math.min(arriving, thirst * (dt / 3600));
      soaked = Math.min(1, soaked + taken / (0.05 * inputs.area));
      arriving -= taken;
    }
    water += arriving / inputs.area;
    const crest = inputs.notch
      ? Math.min(PADDY.bund.height, inputs.keep)
      : PADDY.bund.height;
    const notch = inputs.notch ? weirFlow(PADDY.notch, water - crest) : 0;
    const { low, dip } = PADDY.breach;
    const overLow = weirFlow(low, water - (PADDY.bund.height - dip));
    const over =
      overLow +
      weirFlow(Math.max(0, inputs.edge - low), water - PADDY.bund.height);
    // A breach is cut down to the floor: it drains everything above it.
    const gap = breach > 0 ? weirFlow(breach, water) : 0;
    const out = Math.min(water * inputs.area, (notch + over + gap) * dt);
    const share =
      notch + over + gap > 0 ? out / ((notch + over + gap) * dt) : 0;
    water -= out / inputs.area;
    total.notch += notch * share * dt;
    total.over += over * share * dt;
    total.breach += gap * share * dt;
    // Water rushing through a breach keeps widening it, up to half a metre an hour.
    if (breach > 0 && gap > 0)
      breach = Math.min(
        PADDY.breach.widest,
        breach + 0.5 * Math.min(1, (gap * share) / breach / 0.01) * (dt / 3600),
      );
    // Water pouring over the low spot scours it into a breach.
    const pour = (overLow * share) / low;
    if (pour > PADDY.breach.scour)
      breach = Math.min(
        PADDY.breach.widest,
        breach + PADDY.breach.rate * (pour - PADDY.breach.scour) * (dt / 3600),
      );
    // The crop, the sun and the clay take their share; then the clay dries.
    const loss = (use + (water > 0 ? drying : 0)) * dt;
    if (water > loss) water -= loss;
    else {
      const left = loss - water;
      water = 0;
      soaked = Math.max(0, soaked - left / 0.05);
    }
  }
  const seconds = Math.max(1e-9, hours * 3600);
  return {
    plot: { water: Math.max(0, water), soaked, breach },
    spill: {
      notch: total.notch / seconds,
      over: total.over / seconds,
      breach: total.breach / seconds,
    },
  };
}

export type FieldLook = 'cracked' | 'dry' | 'mud' | 'flooded' | 'brimming';

/** What the plot looks like and how it is to stand in. */
export function plotLook(plot: Plot): FieldLook {
  if (plot.water >= PADDY.bund.height - 0.02) return 'brimming';
  if (plot.water > 0.01) return 'flooded';
  if (plot.soaked > 0.6) return 'mud';
  return plot.soaked > 0.25 ? 'dry' : 'cracked';
}

/** How far a foot goes down below the water's surface: through the water and into the mud (m). */
export function wadeDepth(plot: Plot): number {
  const sink =
    plot.soaked > 0.6
      ? PADDY.mud * Math.min(1, (plot.soaked - 0.6) / 0.3)
      : SOILS.clay.print.dry / 1000;
  return plot.water + sink;
}

/** Walking speed in the plot (m/s): half speed in mud and water, normal on dry ground. */
export function wadeSpeed(plot: Plot): number {
  return plotLook(plot) === 'cracked' || plotLook(plot) === 'dry'
    ? MOVEMENT_SPEEDS.walk
    : MOVEMENT_SPEEDS.walk * PADDY.wading;
}

/** Chance of slipping off a bund into the field over `seconds` of running on it. */
export function bundSlipChance(
  wet: boolean,
  running: boolean,
  seconds: number,
) {
  if (!running) return 0;
  return Math.min(1, (wet ? PADDY.bundSlip.wet : PADDY.bundSlip.dry) * seconds);
}

/**
 * The three crops of a Kerala year and which stage a plot is in on a day:
 * virippu (first crop, the southwest monsoon), mundakan (the main crop,
 * after it) and puncha (summer, on canal water) in low fields; a dry
 * fallow between (rounded dates, unverified).
 */
export function paddyStageOn(day: number): { crop: string; stage: PaddyStage } {
  const d = ((Math.round(day) - 1 + 365) % 365) + 1;
  const crops: {
    crop: string;
    from: number;
    stages: [PaddyStage, number][];
  }[] = [
    {
      crop: 'Virippu (first crop)',
      from: 121,
      stages: [
        ['flooded', 20],
        ['transplanted', 20],
        ['growing', 60],
        ['ripening', 20],
        ['harvested', 15],
      ],
    },
    {
      crop: 'Mundakan (main crop)',
      from: 256,
      stages: [
        ['flooded', 15],
        ['transplanted', 20],
        ['growing', 55],
        ['ripening', 20],
        ['harvested', 15],
      ],
    },
    {
      crop: 'Puncha (summer crop)',
      from: 15,
      stages: [
        ['flooded', 10],
        ['transplanted', 15],
        ['growing', 45],
        ['ripening', 15],
      ],
    },
  ];
  for (const { crop, from, stages } of crops) {
    let at = from;
    for (const [stage, days] of stages) {
      if (d >= at && d < at + days) return { crop, stage };
      at += days;
    }
  }
  return { crop: 'Between crops', stage: 'fallow' };
}
