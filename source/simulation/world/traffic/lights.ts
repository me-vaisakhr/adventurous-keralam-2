import type { Weather } from '../../weather.js';

/**
 * When the big map's drivers and riders put their lamps on (spec 2026-11-14 §3 "Lights", §5 A2c; the user: "use
 * vehicle and light mechanisms based on the time too"): from dusk to dawn, and by day in heavy rain or fog. Each bot
 * driver works its own vehicle's lamp control from this (the lights switch, the bicycle's dynamo); the brake lamps
 * follow the brake on their own.
 */
export const LAMP_HOURS = {
  /** Lamps on from about 18:15 (game hours)… */
  dusk: 18.25,
  /** …until about 06:15. */
  dawn: 6.25,
} as const;

/** Heavy rain (mm/h: the usual meteorological line) and fog (seen under 1 km, WMO's word) put the lamps on by day. */
export const LAMP_WEATHER = { heavyRain: 7.6, fog: 1000 } as const;

/** Whether the lamps are wanted at game `hour` (any number of hours; taken round the clock) in `weather`. */
export function lampsWanted(
  hour: number,
  weather?: Pick<Weather, 'rain' | 'visibility'>,
): boolean {
  const h = ((hour % 24) + 24) % 24;
  if (h >= LAMP_HOURS.dusk || h < LAMP_HOURS.dawn) return true;
  if (!weather) return false;
  return (
    weather.rain >= LAMP_WEATHER.heavyRain ||
    weather.visibility < LAMP_WEATHER.fog
  );
}
