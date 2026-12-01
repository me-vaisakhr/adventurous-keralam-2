/**
 * A 1980 Kerala village's mains electricity, from the transformer on the
 * pole to the bulb: 230 V, 50 Hz single phase. The low-tension line drops
 * voltage with the current it carries, so when every house lights up in the
 * evening the voltage sags and bulbs glow dim and yellow, tube lights will
 * not strike and fans slow. Each appliance draws power by the voltage it
 * gets; a rewirable kit-kat fuse heats with the current and melts when it is
 * overloaded or shorted; the meter's disc turns with the power used. And,
 * for safety, what a shock does to a person: the current through the body is
 * the voltage over the body's resistance, far higher with wet skin. Values
 * are typical textbook and period figures (unverified).
 */

export const MAINS = {
  /** Nominal supply (V) and frequency (Hz). */
  volts: 230,
  hertz: 50,
  /** The transformer's own output, a little above nominal so far houses still get enough (V). */
  transformer: 240,
} as const;

/**
 * How much the village draws from the line through the day, as a share of
 * its evening peak: little by day, a sharp rise at dusk as lights go on,
 * falling after ten (unverified).
 */
export function villageDemand(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 18 && h < 22) return 1;
  if (h >= 17 && h < 18) return 0.4 + 0.6 * (h - 17);
  if (h >= 22 && h < 23) return 1 - 0.7 * (h - 22);
  if (h >= 5.5 && h < 7.5) return 0.35;
  return h >= 7.5 && h < 17 ? 0.2 : 0.25;
}

/**
 * The voltage at a house (V): the transformer's output less the drop along
 * the line, from the neighbours' load at that hour plus the house's own
 * current. A long rural line at its evening peak can fall to about 185 V,
 * where tube lights stop striking (unverified).
 */
export function houseVoltage(
  hour: number,
  ownAmps: number,
  line: { peakAmps: number; ohms: number } = { peakAmps: 110, ohms: 0.5 },
): number {
  const amps = line.peakAmps * villageDemand(hour) + Math.max(0, ownAmps);
  return Math.max(0, MAINS.transformer - amps * line.ohms);
}

export type DeviceKind =
  | 'incandescent'
  | 'tube'
  | 'fan'
  | 'resistive'
  | 'motor'
  | 'radio';

export interface Device {
  name: string;
  kind: DeviceKind;
  /** Power at 230 V (W). */
  watts: number;
  /** Light at 230 V (lumens), for lamps. */
  lumens?: number;
}

export const DEVICES = {
  bulb40: { name: '40 W bulb', kind: 'incandescent', watts: 40, lumens: 420 },
  bulb60: { name: '60 W bulb', kind: 'incandescent', watts: 60, lumens: 710 },
  tube: { name: '40 W tube light', kind: 'tube', watts: 50, lumens: 2400 },
  fan: { name: 'Ceiling fan', kind: 'fan', watts: 70 },
  radio: { name: 'Valve radio', kind: 'radio', watts: 30 },
  iron: { name: 'Electric iron', kind: 'resistive', watts: 750 },
  pump: { name: '1 HP water pump', kind: 'motor', watts: 900 },
} as const satisfies Record<string, Device>;

/**
 * Regulator steps 0 (off) to 4 (full), as the game's switchboard has them
 * (`REGULATOR_STEPS`): the share of full speed, and of full power, at each
 * step on a resistive regulator (which wastes some heat in itself).
 */
export const FAN_STEPS = [
  { speed: 0, power: 0 },
  { speed: 0.4, power: 0.55 },
  { speed: 0.6, power: 0.7 },
  { speed: 0.8, power: 0.85 },
  { speed: 1, power: 1 },
] as const;

/** A tube light's choke will not strike the tube below about this (V). */
export const TUBE_STRIKES = 185;

export interface Running {
  /** Power drawn (W). */
  watts: number;
  /** Light given (lumens), for lamps. */
  lumens: number;
  /** Share of its full speed, for a fan or motor. */
  speed: number;
  /** A tube that cannot strike flickers at its ends. */
  flickering: boolean;
  /** Too little voltage to run at all (a motor stalls and hums). */
  stalled: boolean;
}

/** What an appliance does on a voltage (V); `step` is a fan's regulator step. */
export function runAt(device: Device, volts: number, step = 4): Running {
  const v = Math.max(0, volts) / MAINS.volts;
  const off: Running = {
    watts: 0,
    lumens: 0,
    speed: 0,
    flickering: false,
    stalled: false,
  };
  if (v <= 0) return off;
  switch (device.kind) {
    case 'incandescent':
      // A filament's resistance rises with its heat: power ∝ V^1.6, light ∝ V^3.4.
      return {
        ...off,
        watts: device.watts * v ** 1.6,
        lumens: (device.lumens ?? 0) * v ** 3.4,
      };
    case 'tube':
      if (volts < TUBE_STRIKES)
        return { ...off, watts: device.watts * 0.15, flickering: true };
      return {
        ...off,
        watts: device.watts * v,
        lumens: (device.lumens ?? 0) * v ** 1.5,
      };
    case 'fan': {
      const setting =
        FAN_STEPS[Math.max(0, Math.min(4, Math.round(step)))] ?? FAN_STEPS[0];
      if (setting.speed === 0) return off;
      // An induction motor slows as the voltage falls, and stalls below about half.
      if (v < 0.5)
        return { ...off, watts: device.watts * 0.6 * v, stalled: true };
      return {
        ...off,
        watts: device.watts * setting.power * v,
        speed: setting.speed * Math.min(1, v ** 1.5),
      };
    }
    case 'motor':
      if (v < 0.75)
        return { ...off, watts: device.watts * 1.4 * v, stalled: true };
      return { ...off, watts: device.watts, speed: Math.min(1, v) };
    case 'radio':
      // A valve set warms its valves whatever the voltage; below about 70% it only hums.
      return { ...off, watts: device.watts * v, stalled: v < 0.7 };
    case 'resistive':
      return { ...off, watts: device.watts * v * v };
  }
}

/** Current (A) for a power (W) at a voltage (V); a motor and a choke draw a little more (power factor). */
export function ampsFor(
  watts: number,
  volts: number,
  kind: DeviceKind = 'resistive',
): number {
  if (volts <= 0) return 0;
  const factor =
    kind === 'motor' || kind === 'fan' ? 0.8 : kind === 'tube' ? 0.5 : 1;
  return watts / (volts * factor);
}

/**
 * A rewirable kit-kat fuse: its wire warms with the square of the current
 * above what it can shed, and melts when hot enough — at once for a short,
 * in tens of seconds for a mild overload, never at its rating.
 */
export interface Fuse {
  /** Its wire's rating (A). */
  rating: number;
  /** 0 cold – 1 melting. */
  heat: number;
  blown: boolean;
}

export const fuseOf = (rating: number): Fuse => ({
  rating,
  heat: 0,
  blown: false,
});

export function stepFuse(fuse: Fuse, amps: number, seconds: number): Fuse {
  if (fuse.blown) return fuse;
  const load = Math.max(0, amps) / fuse.rating;
  // Above about 1.3 times its rating it heats; below, it cools.
  const over = load * load - 1.3 * 1.3;
  const heat = Math.max(
    0,
    fuse.heat + (over > 0 ? over * 0.02 : -0.05) * seconds,
  );
  return heat >= 1 ? { ...fuse, heat: 1, blown: true } : { ...fuse, heat };
}

/**
 * An old induction meter's disc: it turns once for every so many
 * watt-hours (here 1200 turns to the unit, unverified for local meters).
 */
export const METER_TURNS_PER_UNIT = 1200;

/** How fast (turns a minute) the meter's disc turns for a power (W). */
export const meterTurnsPerMinute = (watts: number) =>
  (Math.max(0, watts) / 1000) * (METER_TURNS_PER_UNIT / 60);

/** The body's resistance hand to feet (Ω): dry skin resists far more than wet (rounded textbook values). */
export const BODY = { dry: 100_000, damp: 5_000, wet: 1_000 } as const;

export type ShockEffect =
  | 'nothing'
  | 'a tingle'
  | 'a painful jolt'
  | 'cannot let go'
  | 'stops breathing'
  | 'stops the heart';

/** What a current (A) through a person does (IEC 60479 ranges, rounded). */
export function shockEffect(amps: number): ShockEffect {
  const milliamps = amps * 1000;
  if (milliamps < 0.5) return 'nothing';
  if (milliamps < 5) return 'a tingle';
  if (milliamps < 10) return 'a painful jolt';
  if (milliamps < 30) return 'cannot let go';
  if (milliamps < 75) return 'stops breathing';
  return 'stops the heart';
}

/** The current (A) through a person touching a live wire at a voltage, standing on the ground. */
export const shockAmps = (volts: number, skin: keyof typeof BODY) =>
  Math.max(0, volts) / BODY[skin];

/**
 * Overhead lines in a storm: bare wires swing and clash in strong wind
 * (sparks and a trip), and branches fall on them; rain alone rarely
 * matters. Chance of a fault in a minute (unverified).
 */
export function lineFaultChance(wind: number, rain: number): number {
  const gusty = Math.max(0, wind - 9) / 10;
  return Math.min(
    0.5,
    gusty * gusty * 0.4 + (rain > 30 && wind > 6 ? 0.02 : 0),
  );
}
