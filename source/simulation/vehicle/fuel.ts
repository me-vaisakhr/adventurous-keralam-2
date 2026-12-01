import { clamp } from './units.js';

/**
 * A vehicle's fuel, as it really goes: what is in the tank (petrol, two-stroke oil, diesel, water, each in litres,
 * so a premix is what was poured and rain shows up as water), the filler cap (filling needs it open; opening it adds
 * nothing; left open the petrol evaporates and rain gets in), the tap with its reserve (on "on" the engine dies with
 * the reserve still in the tank), the carburettor's float bowl that keeps it running a little after the feed stops,
 * the pickup uncovered near empty in a hard bend, and containers poured in: what leaves the container goes into the
 * tank or is spilt, never more. Rounded figures, unverified.
 */

export interface FuelLoad {
  petrol: number;
  oil: number;
  diesel: number;
  water: number;
}

export interface TankSpec {
  capacity: number;
  /** Litres below the tap's main pickup (0 with no tap). */
  reserve: number;
  /** The float bowl's litres, and how fast the line refills it (L/s). */
  bowl: number;
  feedRate: number;
  /** Whether it has a fuel tap (off, on, reserve). */
  tap: boolean;
}

export interface Tank {
  load: FuelLoad;
  /** Litres in the float bowl. */
  bowl: number;
  capOpen: boolean;
}

export type Tap = 'off' | 'on' | 'reserve';

export interface FuelContainer {
  capacity: number;
  load: FuelLoad;
  /** Its own cap or spout open. */
  open: boolean;
}

export const CONTAINERS = { bottle: 1, can5: 5, can10: 10, can20: 20 } as const;
export type ContainerKind = keyof typeof CONTAINERS;

/** An open filler cap's petrol loss (L/h) and rain let in at full rain (L/h). */
export const OPEN_CAP = { evaporation: 0.02, rainIn: 0.05 } as const;

/** The empty load, shared by every empty container and tank: frozen, so nothing can fill it in place. */
const NONE: Readonly<FuelLoad> = Object.freeze({
  petrol: 0,
  oil: 0,
  diesel: 0,
  water: 0,
});

/** The total litres in `load`, whatever it is made of. */
export const litresOf = (load: FuelLoad): number =>
  load.petrol + load.oil + load.diesel + load.water;

const scaled = (load: FuelLoad, k: number): FuelLoad => ({
  petrol: load.petrol * k,
  oil: load.oil * k,
  diesel: load.diesel * k,
  water: load.water * k,
});

const added = (a: FuelLoad, b: FuelLoad): FuelLoad => ({
  petrol: a.petrol + b.petrol,
  oil: a.oil + b.oil,
  diesel: a.diesel + b.diesel,
  water: a.water + b.water,
});

/** `litres` taken from `load` in its own proportions, and what is left. */
function takeFrom(
  load: FuelLoad,
  litres: number,
): { taken: FuelLoad; rest: FuelLoad } {
  const total = litresOf(load);
  if (total <= 1e-12) return { taken: NONE, rest: load };
  const share = clamp(litres / total, 0, 1);
  return { taken: scaled(load, share), rest: scaled(load, 1 - share) };
}

/** A container of `kind`, holding `load` (empty by default), its own cap or spout open or shut. */
export function container(
  kind: ContainerKind,
  load: FuelLoad = NONE,
  open = false,
): FuelContainer {
  return { capacity: CONTAINERS[kind], load, open };
}

/** Whether fuel reaches the float bowl: some in the tank, and the tap letting it through. */
export function feeds(spec: TankSpec, tank: Tank, tap: Tap): boolean {
  const litres = litresOf(tank.load);
  if (litres <= 1e-9) return false;
  if (!spec.tap) return true;
  return tapFeeds(tap, litres, spec.reserve);
}

/**
 * Whether a tap lets fuel through from a tank holding `litres`: shut, nothing; on main, only above the `reserve`
 * litres below its main pickup; on reserve, while any is left.
 */
export function tapFeeds(tap: Tap, litres: number, reserve: number): boolean {
  return tap !== 'off' && litres > (tap === 'reserve' ? 0 : reserve);
}

/** The float bowl over `seconds`: `burnt` litres drawn out, refilled from the tank while it feeds. */
export function stepFuelLine(
  spec: TankSpec,
  tank: Tank,
  tap: Tap,
  burnt: number,
  seconds: number,
  uncovered = false,
): { tank: Tank; starved: boolean } {
  let bowl = Math.max(0, tank.bowl - Math.max(0, burnt));
  let load = tank.load;
  if (!uncovered && feeds(spec, tank, tap)) {
    const above = spec.tap && tap === 'on' ? spec.reserve : 0;
    const flow = Math.max(
      0,
      Math.min(
        spec.bowl - bowl,
        spec.feedRate * seconds,
        litresOf(load) - above,
      ),
    );
    if (flow > 0) {
      load = takeFrom(load, flow).rest;
      bowl += flow;
    }
  }
  return { tank: { ...tank, load, bowl }, starved: bowl <= 1e-12 };
}

export type PourResult =
  | {
      ok: true;
      tank: Tank;
      container: FuelContainer;
      /** Litres into the tank and spilt on the ground: together what left the container. */
      into: number;
      spilled: number;
    }
  | { ok: false; why: 'cap-shut' | 'container-shut' | 'container-empty' };

/** Pours up to `litres` from `from` into the tank through its open filler. */
export function pour(
  spec: TankSpec,
  tank: Tank,
  from: FuelContainer,
  litres: number,
): PourResult {
  if (!tank.capOpen) return { ok: false, why: 'cap-shut' };
  if (!from.open) return { ok: false, why: 'container-shut' };
  const have = litresOf(from.load);
  if (have <= 1e-9) return { ok: false, why: 'container-empty' };
  const amount = Math.min(Math.max(0, litres), have);
  const { taken, rest } = takeFrom(from.load, amount);
  const room = Math.max(0, spec.capacity - litresOf(tank.load));
  const into = Math.min(amount, room);
  const kept = scaled(taken, amount > 0 ? into / amount : 0);
  return {
    ok: true,
    tank: { ...tank, load: added(tank.load, kept) },
    container: { ...from, load: rest },
    into,
    spilled: amount - into,
  };
}

/** An open cap over `seconds` in `rain` 0–1: petrol evaporates, rain gets in. A shut cap changes nothing. */
export function weatherTank(tank: Tank, rain: number, seconds: number): Tank {
  if (!tank.capOpen) return tank;
  const hours = seconds / 3600;
  return {
    ...tank,
    load: {
      ...tank.load,
      petrol: Math.max(0, tank.load.petrol - OPEN_CAP.evaporation * hours),
      water: tank.load.water + OPEN_CAP.rainIn * clamp(rain, 0, 1) * hours,
    },
  };
}

/**
 * Whether the engine runs on what is in its tank, how much it misfires (0–1), and a premix's oil share. Water
 * misfires it and over a tenth stops it; a fifth of the wrong fuel stops it.
 */
export function fuelQuality(
  burns: 'petrol' | 'diesel' | 'premix',
  load: FuelLoad,
): { runs: boolean; misfire: number; oilShare: number } {
  const total = litresOf(load);
  if (total <= 1e-9) return { runs: false, misfire: 0, oilShare: 0 };
  const water = load.water / total;
  const wrong =
    burns === 'diesel' ? (load.petrol + load.oil) / total : load.diesel / total;
  const oilShare = load.oil / Math.max(1e-9, load.petrol + load.oil);
  const runs = water < 0.1 && wrong < 0.2;
  return {
    runs,
    misfire: runs ? clamp(water / 0.1 + wrong / 0.2, 0, 1) : 1,
    oilShare,
  };
}

/**
 * Near empty, a hard bend or stop swings the fuel off the pickup. `g` is the horizontal acceleration in g, taken as
 * a magnitude: a bend to the left and to the right, braking and accelerating, all uncover it alike.
 */
export function pickupUncovered(load: FuelLoad, g: number): boolean {
  const litres = litresOf(load);
  return litres < 1.2 && Math.abs(g) > 0.15 + 0.3 * (litres / 1.2);
}
