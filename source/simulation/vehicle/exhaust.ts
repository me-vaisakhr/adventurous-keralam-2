import { clamp } from './units.js';

/**
 * What comes out of the tailpipe (and from under the bonnet), worked out each frame from the engine. Its flow rises
 * with revs and throttle. Cold, the burnt fuel's water condenses into white vapour: longer on a cool, damp morning,
 * next to none in hot, dry air, gone once warm; it needs combustion, so cranking alone gives none, only a faint grey
 * puff of unburnt mixture on the choke. Rich (the choke left out on a warm engine, a misfiring cylinder's unburnt
 * fuel, a worn engine flat out, growing smoothly past 80% throttle and 40% wear) it smokes black; burning oil (worn
 * rings) blue. Rich black smoke shows over a blue haze once it is thick and near as dense; vapour and black smoke
 * together show grey. Catching, it gives a puff. A boiling radiator steams from under the bonnet: on or off here, and
 * the client ramps its plume in and out. Densities 0–1; order-of-magnitude, unverified.
 */
export type SmokeColour = 'none' | 'white' | 'grey' | 'black' | 'blue';

export interface ExhaustInput {
  phase: 'stopped' | 'cranking' | 'running' | 'seized';
  rpm: number;
  opening: number;
  choke: boolean;
  /** Coolant (°C), and the temperature below which the engine counts as cold. */
  coolant: number;
  coldBelow: number;
  /** Air temperature (°C) and relative humidity (0–1). */
  air: number;
  humidity: number;
  wear: number;
  misfire: number;
  runningFor: number;
  boiling: boolean;
}

export interface Exhaust {
  /** How much gas comes out (0–1 of flat out). */
  flow: number;
  /** Each smoke's density 0–1, and the one that shows. */
  white: number;
  black: number;
  blue: number;
  colour: SmokeColour;
  /** Steam from under the bonnet 0–1. */
  steam: number;
}

/** The density below which nothing shows, and the unburnt mist cranking on the choke. */
const SHOWS = 0.05;
const CRANKING_MIST = 0.1;

export function exhaustOf(input: ExhaustInput): Exhaust {
  const steam = input.boiling ? 1 : 0;
  const turning = input.phase === 'running' || input.phase === 'cranking';
  if (!turning)
    return { flow: 0, white: 0, black: 0, blue: 0, colour: 'none', steam };
  const flow = clamp(
    (input.rpm / 6000) * (0.3 + 0.7 * clamp(input.opening, 0, 1)),
    0,
    1,
  );
  // Cranking, nothing has burnt yet: on the choke, a faint grey mist of unburnt mixture.
  if (input.phase === 'cranking') {
    const mist = input.choke ? CRANKING_MIST : 0;
    return {
      flow,
      white: 0,
      black: mist,
      blue: 0,
      colour: mist >= SHOWS ? 'grey' : 'none',
      steam,
    };
  }
  // Vapour: until the exhaust warms through, more in cool, damp air, next to none in hot, dry air.
  const coldness = clamp((input.coldBelow + 10 - input.coolant) / 35, 0, 1);
  const cool = clamp((40 - input.air) / 20, 0, 1);
  const damp = clamp(0.2 + input.humidity, 0, 1);
  const white = coldness * cool * damp;
  // Rich: the choke on a warm engine, a misfire's unburnt fuel, a worn engine flat out, and the puff of catching.
  const chokedWarm = input.choke && input.coolant >= input.coldBelow ? 0.6 : 0;
  const flatOutWorn =
    0.5 *
    input.wear *
    clamp((input.opening - 0.8) / 0.2, 0, 1) *
    clamp((input.wear - 0.4) / 0.2, 0, 1);
  const puff = input.runningFor < 0.3 ? 0.5 * (1 - input.runningFor / 0.3) : 0;
  const black = clamp(
    chokedWarm + 0.7 * clamp(input.misfire, 0, 1) + flatOutWorn + puff,
    0,
    1,
  );
  const blue =
    input.wear > 0.6 ? clamp(((input.wear - 0.6) / 0.4) * 0.8, 0, 1) : 0;
  return {
    flow,
    white,
    black,
    blue,
    colour: colourOf(white, black, blue),
    steam,
  };
}

/** The smoke that shows: vapour and black mixed show grey; thick black shows over a fainter blue haze. */
function colourOf(white: number, black: number, blue: number): SmokeColour {
  const most = Math.max(white, black, blue);
  if (most < SHOWS) return 'none';
  if (white > 0.2 && black > 0.2) return 'grey';
  if (black >= 0.3 && black >= blue * 0.7) return 'black';
  if (most === black) return 'black';
  if (most === blue) return 'blue';
  return 'white';
}
