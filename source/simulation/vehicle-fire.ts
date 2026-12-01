import {
  blownOut,
  douse,
  emberReach,
  flameHeight,
  flamesReach,
  heatRelease,
  light,
  radiantFlux,
  rainCools,
  stepFire,
  unlit,
  type FireAir,
  type FireState,
  type Fuel,
} from './fire.js';

/**
 * A vehicle on fire, from fire.ts's fire triangle: what burns in it
 * (petrol spilt from its tank or line, the seats' foam and rexine, a
 * rexine hood, the tyres), where each is in the vehicle's own frame, and
 * how one lights the next by the heat it radiates. Petrol only burns once
 * it is out of the tank: spilt by a tank split in a crash, dripping from
 * a cracked line or from the cap's vent when the vehicle lies on its side,
 * and lit by a hot exhaust (petrol on a surface past about 280 °C), sparks
 * (scraping along on its side, a crushed battery's short) or a match. A
 * sealed steel tank does not blow up as in films: heated, it vents burning
 * vapour from its cap, and hotter its seams split and dump what is left in
 * one big flare. Water thrown on burning petrol does not put it out (it
 * floats and spreads); sand smothers it; water does put out the seats, the
 * hood and the tyres, and cools the tank. Paint near the flames blisters
 * and blackens; glass cracks in the heat. A car adds engine oil spilt on
 * its engine and the engine bay's loom, hoses and oily grime (`wiring`),
 * and a steel bulkhead between the engine and the cabin that passes little
 * of the engine fire's heat until its grommets and seals have burnt
 * through.
 *
 * In the weather (fire.ts): rain falls only on what is open to the sky (`VehicleFireWorld.exposed`: on an open vehicle
 * nearly everything; on a closed car the tyres, the body and a pool on the ground, the engine bay only as far as the
 * bonnet is open, the cabin only through its openings). On a burning solid it shrinks the flames (`rainCools`): a
 * drizzle barely slows an established fire, a downpour puts out exposed tyres and trim. Burning petrol and oil it does
 * not put out (the water sinks under them and spreads them a little); it cools the tank a little, as thrown water
 * does. The wind feeds the fire air (fire.ts's draught: it burns hotter and faster), fans a closed cabin's fire through
 * its openings, leans the flames downwind onto the next thing (`flamesReach`), carries embers downwind onto fine fuels
 * open to the air (`emberReach`), and a gust blows out a flame only just lit (`blownOut`). No rain and still air: as
 * before. Fuel figures order-of-magnitude (unverified).
 */

export const VEHICLE_FUELS = {
  petrol: {
    name: 'Spilt petrol',
    heat: 44e6,
    burn: 0.012,
    growth: 1.5,
    ignitesBelow: 1,
    catchesAt: 2,
    ash: 0,
    width: 0.9,
  },
  seats: {
    name: 'Seat foam and rexine',
    heat: 24e6,
    burn: 0.006,
    growth: 50,
    ignitesBelow: 0.3,
    catchesAt: 15,
    ash: 0.1,
    width: 0.6,
  },
  hood: {
    name: 'Rexine hood',
    heat: 20e6,
    burn: 0.012,
    growth: 25,
    ignitesBelow: 0.3,
    catchesAt: 12,
    ash: 0.05,
    width: 1.2,
  },
  tyres: {
    name: 'Tyres and tubes',
    heat: 32e6,
    burn: 0.0015,
    growth: 150,
    ignitesBelow: 0.2,
    catchesAt: 22,
    ash: 0.2,
    width: 0.4,
  },
  /** Engine oil on the engine: slower than petrol (it must be heated to vapour), lit by a hot manifold or by flames. */
  oil: {
    name: 'Engine oil',
    heat: 42e6,
    burn: 0.008,
    growth: 8,
    ignitesBelow: 1,
    catchesAt: 25,
    ash: 0,
    width: 0.35,
  },
  /** The engine bay's loom (PVC), rubber hoses and oily grime, taken together: acrid black smoke. */
  wiring: {
    name: 'Wiring loom, hoses and grime',
    heat: 25e6,
    burn: 0.003,
    growth: 40,
    ignitesBelow: 0.3,
    catchesAt: 10,
    ash: 0.15,
    width: 0.5,
  },
} as const satisfies Record<string, Fuel>;

export type BurningPart = keyof typeof VEHICLE_FUELS;
export const BURNING_PARTS: readonly BurningPart[] = [
  'petrol',
  'seats',
  'hood',
  'tyres',
  'oil',
  'wiring',
];
/** The solid things, lit by the heat on them and put out by water. */
const SOLIDS = ['seats', 'hood', 'tyres', 'wiring'] as const;

/** What the weather can fall on: each burning part, and the tank. */
export type Weathered = BurningPart | 'tank';

/** The air a vehicle burns in: fire.ts's wind and rain, and where the wind blows toward in the vehicle's own frame. */
export interface VehicleAir extends FireAir {
  /** Where the wind blows toward (a unit vector: forward, to the right); still air or unknown when absent. */
  downwind?: { along: number; across: number };
}

/**
 * Where a wind blowing toward `toward` on the ground (a unit vector in x and z) blows in the frame of a vehicle facing
 * `heading` (its forward is (cos, −sin) of its heading in x and z, its right (sin, cos)).
 */
export function downwindFor(
  heading: number,
  toward: { x: number; z: number },
): { along: number; across: number } {
  const c = Math.cos(heading);
  const s = Math.sin(heading);
  return {
    along: toward.x * c - toward.z * s,
    across: toward.x * s + toward.z * c,
  };
}

/** Embers carried on the wind light only fine fuels: those that catch from this little heat (kW/m²) or less. */
const EMBERS_LIGHT = 15;
/** Wind through a closed cabin's openings fans its fire: its openness counts as this much more for each m/s. */
const WIND_THROUGH_CABIN = 0.25;
/** The tank cools this much (°C) for each litre of water on it, thrown or rained (the same as water's). */
const TANK_COOLS_PER_LITRE = 8;

/** Where a thing is in the vehicle's frame (m): along it forward, across to the right, up from the ground. */
export interface Place {
  along: number;
  across: number;
  height: number;
}

export interface VehicleLayout {
  /** Where each burnable thing sits; where spilt petrol lies (under the tank; under the engine from the line); where the tank and the zones of paint are. */
  /** The seats: each bench (the first nearest the tank). */
  seats: readonly Place[];
  hood: Place;
  /** The tyres: each wheel. */
  tyres: readonly Place[];
  tank: Place;
  engine: Place;
  zones: Record<'front' | 'sides' | 'rear', Place>;
  /** A car's engine bay loom, hoses and grime (none on a vehicle without, e.g. the autorickshaw). */
  wiring?: Place;
  /** The burnable masses (kg). */
  masses: { seats: number; hood: number; tyres: number; wiring?: number };
  /**
   * A steel bulkhead across the vehicle `along` (m) between the engine (ahead of it) and the cabin: heat from one side
   * to the other passes only `passes` of itself, until a big fire (`BULKHEAD_FIRE`) has burnt on the engine's side
   * for `givesWay` seconds and the grommets, seals and the heater's vents are burnt through.
   */
  bulkhead?: { along: number; passes: number; givesWay: number };
  /**
   * The area (m²) of each thing the rain falls on in the open (all the wheels' tyres together, all the seats); absent:
   * its fuel's width squared for each place it is in (the tank: `TANK_RAIN_CATCH`).
   */
  rainCatch?: Partial<Record<Weathered, number>>;
}

/** The tank's top the rain falls on when nothing else is given (m²). */
const TANK_RAIN_CATCH = 0.3;

/** A fire this big (W) on the engine's side burns the bulkhead's seals through. */
export const BULKHEAD_FIRE = 50_000;

export const PETROL_KG_PER_L = 0.74;

export const VEHICLE_FIRE = {
  /** A split tank's seam (L/s); the cap's vent dripping on its side; a cracked line's drip while the tap is open. */
  splitLeak: 0.03,
  ventDrip: 0.004,
  lineDrip: 0.002,
  /** Fire on the engine burns the rubber line through in this long (s); then the tank drains down it (L/s). */
  lineBurns: 25,
  lineFlow: 0.03,
  /** Spilt petrol soaks away or evaporates (share a second) when not burning. */
  soaks: 0.004,
  /** Petrol lights on a surface this hot (°C). */
  hotSurface: 280,
  /** The tank: it warms toward the heat on it (°C per kW/m² at balance), how fast (share a second); it vents at, and splits at (°C). */
  tankPerFlux: 4,
  tankRate: 0.003,
  vents: 110,
  bursts: 200,
  /** Venting feeds the fire this fast (L/s) from the tank. */
  ventFlow: 0.03,
  /** Paint blisters and blackens: kJ/m² of heat on it for full scorch. */
  scorchDose: 1500,
  /** Flames playing on a thing (kW/m²): far past its catching heat. */
  flameContact: 60,
  /** Glass cracks past this heat on it (kW/m²). */
  glassCracks: 8,
} as const;

export interface VehicleFire {
  parts: Record<BurningPart, FireState>;
  /** Where the spilt petrol lies. */
  pool: Place;
  /** The tank: its temperature (°C), split, venting. */
  tank: { temp: number; split: boolean; venting: boolean };
  /** A cracked fuel line dripping (from the 'line' trouble); how long fire has played on it (s): its rubber burns through and the tank drains down it. */
  lineCracked: boolean;
  lineHeated: number;
  /** Each paint zone's scorch 0–1; heat-cracked glass. */
  scorch: Record<'front' | 'sides' | 'rear', number>;
  glassCracked: boolean;
  /** How long a big fire has burnt on the engine's side of the bulkhead (s). */
  bulkheadHeated: number;
  /** The bench the seats' fire started on; the wheel the tyres' did. */
  seatsFrom?: Place;
  tyresFrom?: Place;
  /** What the weather did this step (only in rain or wind): the parts the rain is damping, burning petrol or oil out in the rain, the wind fanning it. */
  weather?: VehicleFireWeather;
  events: string[];
}

export interface VehicleFireWeather {
  damping: BurningPart[];
  liquidInRain: boolean;
  fanned: boolean;
}

export function freshFire(layout: VehicleLayout): VehicleFire {
  return {
    parts: {
      petrol: unlit(0, 0),
      seats: unlit(layout.masses.seats, 0.08),
      hood: unlit(layout.masses.hood, 0.08),
      tyres: unlit(layout.masses.tyres, 0.02),
      oil: unlit(0, 0),
      wiring: unlit(layout.wiring ? (layout.masses.wiring ?? 0) : 0, 0.02),
    },
    pool: { ...layout.tank, height: 0.05 },
    tank: { temp: 30, split: false, venting: false },
    lineCracked: false,
    lineHeated: 0,
    scorch: { front: 0, sides: 0, rear: 0 },
    glassCracked: false,
    bulkheadHeated: 0,
    events: [],
  };
}

/**
 * `kg` of petrol or oil spilt on it (petrol where it lies, `at`, when given: the pool moves there unless more is
 * already lying where it was; oil always on the engine). A spent fire's ground takes it afresh, growing again.
 */
export function spill(
  fire: VehicleFire,
  part: 'petrol' | 'oil',
  kg: number,
  at?: Place,
): VehicleFire {
  if (kg <= 0) return fire;
  const state = fire.parts[part];
  const spent = state.phase === 'out' || state.phase === 'embers';
  const mass = state.mass + kg;
  return {
    ...fire,
    parts: {
      ...fire.parts,
      [part]: {
        ...state,
        mass,
        start: Math.max(state.start, mass),
        phase: spent ? 'growing' : state.phase,
        grown: spent ? 0.3 : state.grown,
      },
    },
    pool: part === 'petrol' && at && state.mass < kg ? { ...at } : fire.pool,
  };
}

const distance = (a: Place, b: Place) =>
  Math.hypot(a.along - b.along, a.across - b.across, a.height - b.height);

/** Heat each part is giving now (W). */
export function partHeat(
  fire: VehicleFire,
  part: BurningPart,
  air: FireAir,
): number {
  return heatRelease(fire.parts[part], VEHICLE_FUELS[part], air);
}

/** Where a part is burning (the pool for the petrol). */
export function partPlace(
  fire: VehicleFire,
  layout: VehicleLayout,
  part: BurningPart,
): Place {
  if (part === 'petrol') return fire.pool;
  if (part === 'seats') return fire.seatsFrom ?? layout.seats[0] ?? layout.hood;
  if (part === 'tyres') return fire.tyresFrom ?? layout.tyres[0] ?? layout.hood;
  if (part === 'oil') return layout.engine;
  if (part === 'wiring') return layout.wiring ?? layout.engine;
  return layout[part];
}

/** The share of heat that passes between two places: all of it, or the bulkhead's share across it (more as it gives way). */
function across(
  fire: VehicleFire,
  layout: VehicleLayout,
  from: Place,
  to: Place,
): number {
  const wall = layout.bulkhead;
  if (!wall || from.along > wall.along === to.along > wall.along) return 1;
  const gone = Math.min(1, fire.bulkheadHeated / wall.givesWay);
  return wall.passes + (1 - wall.passes) * gone;
}

/** The radiant heat (kW/m²) all the burning parts throw on a place. */
export function heatOn(
  fire: VehicleFire,
  layout: VehicleLayout,
  at: Place,
  air: VehicleAir,
  except?: BurningPart,
): number {
  let flux = 0;
  for (const part of BURNING_PARTS) {
    if (part === except) continue;
    const heat = partHeat(fire, part, air);
    if (heat <= 0) continue;
    const from = partPlace(fire, layout, part);
    const passes = across(fire, layout, from, at);
    let onIt = radiantFlux(heat, distance(from, at));
    // A thing standing in the flames themselves takes their touch, far more than their radiance.
    const fuel = VEHICLE_FUELS[part];
    const aside = Math.hypot(at.along - from.along, at.across - from.across);
    const above = at.height - from.height;
    if (
      above >= 0 &&
      above <= flameHeight(heat, fuel.width) &&
      (aside <= fuel.width / 2 + 0.1 || leansOnto(heat, fuel, air, from, at))
    )
      onIt += VEHICLE_FIRE.flameContact;
    flux += onIt * passes;
  }
  return flux;
}

/** How much `to` lies downwind of `from` (−1 upwind – 1 straight downwind), in the plan; 0 in still air. */
function downwindOf(air: VehicleAir, from: Place, to: Place): number {
  const way = air.downwind;
  const along = to.along - from.along;
  const across = to.across - from.across;
  const far = Math.hypot(along, across);
  if (!way || air.wind <= 0 || far <= 0) return 0;
  return (along * way.along + across * way.across) / far;
}

/** Whether a fire's flames, leaning in the wind, reach a thing beside it downwind (fire.ts `flamesReach`). */
function leansOnto(
  heat: number,
  fuel: Fuel,
  air: VehicleAir,
  from: Place,
  at: Place,
): boolean {
  const share = downwindOf(air, from, at);
  if (share <= 0) return false;
  const aside = Math.hypot(at.along - from.along, at.across - from.across);
  return flamesReach(heat, fuel.width, air.wind, aside, share);
}

/**
 * Whether embers off a burning solid are carried onto `at` (straight-ish downwind and within their reach): only an
 * established fire in something solid throws burning flakes (rexine, foam, the loom's insulation); a burning liquid
 * throws none.
 */
function embersOn(
  fire: VehicleFire,
  layout: VehicleLayout,
  at: Place,
  air: VehicleAir,
  except: BurningPart,
): boolean {
  for (const part of SOLIDS) {
    if (part === except || fire.parts[part].phase !== 'flaming') continue;
    const heat = partHeat(fire, part, air);
    if (heat <= 0) continue;
    const from = partPlace(fire, layout, part);
    if (downwindOf(air, from, at) < 0.7) continue;
    if (emberReach(heat, air.wind) >= distance(from, at)) return true;
  }
  return false;
}

const isBurning = (state: FireState) =>
  state.phase === 'growing' || state.phase === 'flaming';

export interface VehicleFireWorld {
  seconds: number;
  air: VehicleAir;
  /** Petrol in the tank (L), its tap open (a cracked line drips only then). */
  tankLitres: number;
  tapOpen: boolean;
  /** The exhaust's surface (°C). */
  exhaust: number;
  /** On its side; scraping along (sparks); a spark this moment (a crushed battery shorting, a match). */
  onSide: boolean;
  scraping: boolean;
  spark: boolean;
  /** Water thrown on it this moment (L); sand thrown on the petrol. */
  water: number;
  sand: boolean;
  /**
   * A closed cabin's openness to the air, 0 shut tight – 1 wide open (windows down, doors open, glass gone): its seats'
   * fire is starved of air shut and burns as in the open with it open (`CABIN_STARVED`). Absent for an open vehicle.
   */
  cabinAir?: number;
  /**
   * The share of the rain (and of the embers on the wind) reaching each thing, 0 sheltered – 1 in the open: a closed
   * cabin's seats through its openings, the engine bay under its bonnet, a tank in a shut boot. Absent: 1 (in the open).
   */
  exposed?: Partial<Record<Weathered, number>>;
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** The share of the rain reaching a thing (1 in the open). */
const exposure = (world: VehicleFireWorld, what: Weathered) =>
  clamp01(world.exposed?.[what] ?? 1);

/** Rain falling on a thing (L/s): mm/h over 3600 is litres a square metre a second, on its catch, as much as reaches it. */
export function rainOn(
  layout: VehicleLayout,
  world: VehicleFireWorld,
  what: Weathered,
): number {
  const rain = Math.max(0, world.air.rain);
  if (rain <= 0) return 0;
  const places =
    what === 'seats'
      ? layout.seats.length
      : what === 'tyres'
        ? layout.tyres.length
        : 1;
  const catchArea =
    layout.rainCatch?.[what] ??
    (what === 'tank'
      ? TANK_RAIN_CATCH
      : VEHICLE_FUELS[what].width ** 2 * Math.max(1, places));
  return (rain / 3600) * catchArea * exposure(world, what);
}

/** The air one part burns in: the rain only as much as reaches it (none on a burning liquid: it sinks under), the wind through a closed cabin only as open as it is. */
function partAir(world: VehicleFireWorld, part: BurningPart): FireAir {
  const { air } = world;
  const liquid = part === 'petrol' || part === 'oil';
  const sheltered = part === 'seats' && world.cabinAir !== undefined;
  return {
    wind: sheltered ? air.wind * clamp01(world.cabinAir ?? 1) : air.wind,
    rain: liquid ? 0 : air.rain * exposure(world, part),
  };
}

/** A closed cabin's openness to its fire, the wind through its openings counting for more. */
function cabinOpenness(world: VehicleFireWorld): number {
  const open = clamp01(world.cabinAir ?? 1);
  return clamp01(open * (1 + WIND_THROUGH_CABIN * Math.max(0, world.air.wind)));
}

/**
 * A fire in a shut cabin grows and burns at this share of its pace in the open: it lives on the air leaking in through
 * the vents and seals until the windows break or are opened (a closed saloon's fire is ventilation-limited).
 */
export const CABIN_STARVED = 0.3;

/** The fire a moment later, and how much petrol (L) left the tank. */
export function stepVehicleFire(
  start: VehicleFire,
  layout: VehicleLayout,
  world: VehicleFireWorld,
): { fire: VehicleFire; taken: number } {
  const dt = Math.max(0, Math.min(1, world.seconds));
  const fire: VehicleFire = {
    ...start,
    parts: { ...start.parts },
    pool: { ...start.pool },
    tank: { ...start.tank },
    scorch: { ...start.scorch },
    events: [],
  };
  if (dt <= 0) return { fire, taken: 0 };
  const { air } = world;
  // Petrol leaving the tank: a split seam, the vent on its side, a cracked line (tap open), or the heat venting it.
  let flow = 0;
  if (fire.tank.split) flow += VEHICLE_FIRE.splitLeak;
  if (world.onSide) flow += VEHICLE_FIRE.ventDrip;
  const lineGone = fire.lineHeated >= VEHICLE_FIRE.lineBurns;
  if ((fire.lineCracked || lineGone) && world.tapOpen)
    flow += lineGone ? VEHICLE_FIRE.lineFlow : VEHICLE_FIRE.lineDrip;
  if (fire.tank.venting) flow += VEHICLE_FIRE.ventFlow;
  let taken = Math.min(world.tankLitres, flow * dt);
  // The line drips onto the engine; the tank's own leaks pool under it.
  if (taken > 0 && fire.parts.petrol.mass < 0.02)
    fire.pool =
      fire.lineCracked && !fire.tank.split && !world.onSide
        ? { ...layout.engine }
        : { ...layout.tank, height: world.onSide ? 0.3 : 0.05 };
  // The tank, heated far enough, splits and dumps the rest.
  if (fire.tank.temp >= VEHICLE_FIRE.bursts && world.tankLitres - taken > 0) {
    taken = world.tankLitres;
    if (!fire.tank.split) fire.events.push('tank-burst');
    fire.tank.split = true;
  }
  const added = taken * PETROL_KG_PER_L;
  if (added > 0) {
    const petrol = fire.parts.petrol;
    fire.parts.petrol = {
      ...petrol,
      mass: petrol.mass + added,
      start: Math.max(petrol.start, petrol.mass + added),
      phase:
        petrol.phase === 'out' || petrol.phase === 'embers'
          ? 'growing'
          : petrol.phase,
      grown:
        petrol.phase === 'out' || petrol.phase === 'embers'
          ? 0.3
          : petrol.grown,
    };
  }
  // Unlit petrol soaks into the ground and evaporates.
  if (!isBurning(fire.parts.petrol))
    fire.parts.petrol = {
      ...fire.parts.petrol,
      mass: fire.parts.petrol.mass * (1 - VEHICLE_FIRE.soaks * dt),
    };
  // What lights the petrol: a hot exhaust under the line's drip, sparks, a match.
  const pooled = fire.parts.petrol.mass > 0.02;
  const onEngine = distance(fire.pool, layout.engine) < 0.3;
  if (
    pooled &&
    fire.parts.petrol.phase === 'unlit' &&
    ((onEngine && world.exhaust >= VEHICLE_FIRE.hotSurface) ||
      world.scraping ||
      world.spark)
  ) {
    fire.parts.petrol = light(fire.parts.petrol, VEHICLE_FUELS.petrol);
    fire.events.push('petrol-lit');
  }
  // A match or a burning part lights the rest when its heat on them is enough (oil on the engine too).
  for (const part of [...SOLIDS, 'oil'] as const) {
    const state = fire.parts[part];
    if (state.phase !== 'unlit') continue;
    const places =
      part === 'seats'
        ? layout.seats
        : part === 'tyres'
          ? layout.tyres
          : part === 'oil'
            ? [layout.engine]
            : part === 'wiring'
              ? layout.wiring
                ? [layout.wiring]
                : []
              : [layout[part]];
    const fine =
      part !== 'oil' &&
      VEHICLE_FUELS[part].catchesAt <= EMBERS_LIGHT &&
      exposure(world, part) >= 0.3;
    for (const place of places) {
      const flux = heatOn(fire, layout, place, air, part);
      if (
        flux < VEHICLE_FUELS[part].catchesAt &&
        !(fine && embersOn(fire, layout, place, air, part))
      )
        continue;
      const lit = light(state, VEHICLE_FUELS[part]);
      if (lit.phase === 'unlit') break;
      fire.parts[part] = lit;
      if (part === 'seats') fire.seatsFrom = place;
      if (part === 'tyres') fire.tyresFrom = place;
      fire.events.push(`${part}-lit`);
      break;
    }
  }
  // Water and sand: water puts out the solids and cools the tank, but only scatters burning petrol; sand smothers it.
  if (world.water > 0) {
    for (const part of SOLIDS)
      fire.parts[part] = douse(
        fire.parts[part],
        VEHICLE_FUELS[part],
        world.water / 3,
        air,
      );
    fire.tank.temp = Math.max(
      30,
      fire.tank.temp - world.water * TANK_COOLS_PER_LITRE,
    );
    if (isBurning(fire.parts.petrol) || isBurning(fire.parts.oil))
      fire.events.push('petrol-spreads');
  }
  if (world.sand && fire.parts.petrol.mass > 0) {
    fire.parts.petrol = { ...unlit(0, 0) };
    fire.events.push('smothered');
  }
  const weathered = air.rain > 0 || air.wind > 0;
  const weather: VehicleFireWeather = {
    damping: [],
    liquidInRain: false,
    fanned: false,
  };
  for (const part of BURNING_PARTS) {
    const fuel = VEHICLE_FUELS[part];
    const own = partAir(world, part);
    const seconds =
      part === 'seats' && world.cabinAir !== undefined
        ? dt * (CABIN_STARVED + (1 - CABIN_STARVED) * cabinOpenness(world))
        : dt;
    let state = stepFire(fire.parts[part], fuel, own, seconds);
    if (part === 'petrol' || part === 'oil') {
      if (isBurning(state) && rainOn(layout, world, part) > 0)
        weather.liquidInRain = true;
    } else if (weathered && isBurning(state)) {
      // A gust blows out a flame only just lit and standing on its own (not one the rest of the fire is heating past
      // its catching point, which would light it again at once); rain on an exposed one shrinks it, and may put it out.
      if (
        blownOut(state, fuel, own) &&
        heatOn(fire, layout, partPlace(fire, layout, part), air, part) <
          fuel.catchesAt
      ) {
        state = { ...state, phase: 'unlit', grown: 0 };
        fire.events.push(`${part}-blown-out`);
      } else {
        const rained = rainOn(layout, world, part);
        if (rained > 0) {
          const cooled = rainCools(state, fuel, rained, own, seconds);
          if (cooled.phase === 'unlit') fire.events.push(`${part}-rained-out`);
          else if (cooled !== state) weather.damping.push(part);
          state = cooled;
        }
      }
    }
    if (weathered && isBurning(state) && own.wind >= 3) weather.fanned = true;
    fire.parts[part] = state;
  }
  if (weathered) fire.weather = weather;
  else delete fire.weather;
  // Rain on the tank cools it a little, as thrown water does.
  const onTankRain = rainOn(layout, world, 'tank');
  if (onTankRain > 0)
    fire.tank.temp = Math.max(
      30,
      fire.tank.temp - onTankRain * TANK_COOLS_PER_LITRE * dt,
    );
  // The tank warms in the heat on it; past venting it pushes burning vapour out of the cap.
  const onTank = heatOn(fire, layout, layout.tank, air);
  const balance = 30 + VEHICLE_FIRE.tankPerFlux * onTank;
  fire.tank.temp += (balance - fire.tank.temp) * VEHICLE_FIRE.tankRate * dt;
  const venting =
    fire.tank.temp >= VEHICLE_FIRE.vents && world.tankLitres - taken > 0.2;
  if (venting && !fire.tank.venting) fire.events.push('tank-venting');
  fire.tank.venting = venting;
  // A big fire on the engine's side burns the bulkhead's grommets and seals through.
  const wall = layout.bulkhead;
  if (wall) {
    let engineSide = 0;
    for (const part of BURNING_PARTS)
      if (partPlace(fire, layout, part).along > wall.along)
        engineSide += partHeat(fire, part, air);
    if (engineSide >= BULKHEAD_FIRE) fire.bulkheadHeated += dt;
  }
  // Flames on the engine play on the rubber fuel line.
  if (isBurning(fire.parts.petrol) && distance(fire.pool, layout.engine) < 0.3)
    fire.lineHeated += dt;
  // Paint blisters where the heat falls; the windscreen cracks.
  for (const zone of ['front', 'sides', 'rear'] as const) {
    const flux = heatOn(fire, layout, layout.zones[zone], air);
    fire.scorch[zone] = Math.min(
      1,
      fire.scorch[zone] + (flux * dt) / VEHICLE_FIRE.scorchDose,
    );
  }
  if (
    !fire.glassCracked &&
    heatOn(fire, layout, layout.zones.front, air) >= VEHICLE_FIRE.glassCracks
  ) {
    fire.glassCracked = true;
    fire.events.push('glass-cracked');
  }
  return { fire, taken };
}

/** How much of a part has burnt away (0 whole, 1 all its fuel gone). */
export function burntAway(fire: VehicleFire, part: BurningPart): number {
  const state = fire.parts[part];
  const fuel = VEHICLE_FUELS[part];
  const burnable = state.start * (1 - fuel.ash);
  if (burnable <= 0) return 0;
  return Math.min(1, Math.max(0, (state.start - state.mass) / burnable));
}

/** Whether anything is alight. */
export const onFire = (fire: VehicleFire) =>
  BURNING_PARTS.some((part) => isBurning(fire.parts[part]));
