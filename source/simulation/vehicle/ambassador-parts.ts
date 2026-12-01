import {
  newParts,
  share,
  withPart,
  wornBy,
  working,
  type Fluids,
  type Part,
  type Parts,
} from './parts.js';
import type { PowertrainHealth } from './powertrain.js';
import {
  glassForPart,
  mk4PaneOut,
  syncGlassParts,
  wholeMk4Glass,
  type Mk4Glass,
} from './ambassador-glass.js';
import {
  AMBASSADOR_MK4_PARTS,
  CRASH_TO_PART,
  type AmbassadorFluid,
  type AmbassadorPart,
} from './specs/ambassador-mk4.js';
import type { CornerCondition } from './suspension.js';
import type { Ambassador, WheelPlace } from './ambassador.js';

/**
 * The Ambassador's parts at work: its powertrain's health from its parts and fluids, its body's (brakes, wheels,
 * springs, steering, lamps, fuses), the wear of use, what a crash breaks, the old car's damage record, and the
 * Workshop's changes. Pure functions over its state; worked out once a frame, never per substep (ambassador-frame.ts's
 * `frameSetup` gathers what `stepAmbassador` needs for the frame from them). Only types come from ambassador.ts
 * (erased), so there is no import cycle with it.
 */

/**
 * Crash damage as the old car (car.ts) kept it, for the model and the demo: crush per end 0 sound – 1 wrecked, whether
 * a headlamp or a tail lamp is broken, and the radiator's leak (L/min); and every pane of its glass (ambassador-glass.ts:
 * whole, chipped, cracked, crazed, shattered out or removed), which crashes, fire and the Workshop change.
 */
export interface AmbassadorDamage {
  front: number;
  rear: number;
  sides: number;
  headlamps: boolean;
  tailLamps: boolean;
  radiatorLeak: number;
  glass: Mk4Glass;
}

/** No damage at all. Frozen: copy it to start a record from it. */
export const NO_DAMAGE: Readonly<AmbassadorDamage> = Object.freeze({
  front: 0,
  rear: 0,
  sides: 0,
  headlamps: false,
  tailLamps: false,
  radiatorLeak: 0,
  glass: wholeMk4Glass(),
});

/** Every fluid full. */
export const FULL_FLUIDS: Fluids<AmbassadorFluid> = Object.freeze({
  'engine-oil': 1,
  'gearbox-oil': 1,
  'brake-fluid': 1,
});

/** Every part of the Mark 4 fitted and new. */
export const newAmbassadorParts = (): Parts<AmbassadorPart> =>
  newParts(AMBASSADOR_MK4_PARTS);

/** A holed radiator loses this much water (L/min) at condition 0 or with none fitted (car.ts's scale). */
const RADIATOR_LEAK = 6;
/** The fan belt slips off its pulleys worn below this. */
const FAN_BELT_WORN = 0.15;
/** Spark plugs worn below this fire weakly: three quarters of the firing. */
const PLUGS_WORN = { below: 0.2, firing: 0.75 } as const;
/**
 * Wear with use, at real rates. Brake shoes: each end's own braking energy, a whole shoe per 4000 MJ. Mixed driving
 * takes about 0.1–0.2 MJ of braking per km at each end (a hard stop from 60 km/h is 0.17 MJ over both), so a pair of
 * shoes lasts some 20 000–40 000 km. The clutch plate: its slip work, a whole plate per 2000 MJ. A start slips away
 * about 20 kJ, so a plate lasts on the order of a hundred thousand starts. Engine oil burnt per hour of running (more
 * as the engine wears), and shoes this thin grind on their drums.
 */
const WEAR = {
  shoesPerJoule: 1 / 4000e6,
  platePerJoule: 1 / 2000e6,
  oilPerHour: { base: 0.002, worn: 0.02 },
  shoesGrind: 0.15,
} as const;
/**
 * Wheel nuts below `loose` work looser with distance, `perMetre` of their condition a metre (0.3 to 0 in about a
 * kilometre); at 0 the wheel comes off.
 */
export const NUTS = { loose: 0.3, perMetre: 1 / 3300 } as const;
/**
 * A front wheel or the steering linkage fitted and at or below this condition is bent: it pulls the car aside, the
 * linkage with only half its lock. A crash bends them to exactly this; wear in the Workshop can too, and a repair
 * (condition above it) or a refit straightens them.
 */
export const BENT = 0.5;
/** A crash leaves the radiator at `1 − perDeltaV × deltaV` (m/s) of its condition. */
const CRASH = { radiatorPerDeltaV: 0.15 } as const;

const WHEEL_PART: Readonly<Record<WheelPlace, AmbassadorPart>> = {
  'front-left': 'wheel-front-left',
  'front-right': 'wheel-front-right',
  'rear-left': 'wheel-rear-left',
  'rear-right': 'wheel-rear-right',
};
const NUTS_PART: Readonly<Record<WheelPlace, AmbassadorPart>> = {
  'front-left': 'wheel-nuts-front-left',
  'front-right': 'wheel-nuts-front-right',
  'rear-left': 'wheel-nuts-rear-left',
  'rear-right': 'wheel-nuts-rear-right',
};
/** The four wheel places, in the order the records list them. */
export const PLACES: readonly WheelPlace[] = [
  'front-left',
  'front-right',
  'rear-left',
  'rear-right',
];
const HT_LEADS: readonly AmbassadorPart[] = [
  'ht-lead-1',
  'ht-lead-2',
  'ht-lead-3',
  'ht-lead-4',
];

/** The water a radiator in this state loses (L/min): `(1 − condition) × 6`, and 6 with none fitted. */
const leakOf = (radiator: Part): number =>
  radiator.fitted ? (1 - radiator.condition) * RADIATOR_LEAK : RADIATOR_LEAK;

/** What its parts and fluids leave the powertrain (powertrain.ts), worked out once a frame. */
export function powertrainHealth(
  car: Pick<Ambassador, 'parts' | 'fluids'>,
): PowertrainHealth {
  const { parts, fluids } = car;
  const leads = HT_LEADS.filter((lead) => working(parts, lead)).length;
  const plugs = parts['spark-plugs'];
  const plugFiring = !plugs.fitted
    ? 0
    : plugs.condition < PLUGS_WORN.below
      ? PLUGS_WORN.firing
      : 1;
  return {
    battery: working(parts, 'battery'),
    fanBelt: working(parts, 'fan-belt', FAN_BELT_WORN),
    radiatorCap: working(parts, 'radiator-cap'),
    radiatorLeak: leakOf(parts.radiator),
    // The coil is fed through the loom: burnt through (condition 0) or gone, no spark.
    spark:
      working(parts, 'distributor-cap') &&
      working(parts, 'coil') &&
      working(parts, 'wiring'),
    firing: (leads / HT_LEADS.length) * plugFiring,
    airFilter: share(parts, 'air-filter'),
    airFilterFitted: parts['air-filter'].fitted,
    oil: fluids['engine-oil'],
    clutchCable: working(parts, 'clutch-cable'),
    clutchPlate: share(parts, 'clutch-plate'),
    driveline:
      working(parts, 'prop-shaft') &&
      working(parts, 'half-shaft-left') &&
      working(parts, 'half-shaft-right'),
    gearboxOil: fluids['gearbox-oil'],
    fuelFeed:
      parts['fuel-tank'].fitted &&
      parts['fuel-line'].fitted &&
      parts.carburettor.fitted,
  };
}

/** Shoes this far gone brake at `0.5 + 0.5 × condition` of new; with none fitted, the bare drums at this. */
const NO_SHOES = 0.3;
/** Below this the brake fluid is gone: the foot pedal goes to the floor. */
const BRAKE_FLUID_GONE = 0.05;
/** A missing spring leaves this share of its rate (the bump rubber and what is left of the mounting); a damper, none. */
const NO_SPRING = 0.05;

const SPRING_PART: Readonly<Record<WheelPlace, AmbassadorPart>> = {
  'front-left': 'spring-front-left',
  'front-right': 'spring-front-right',
  'rear-left': 'spring-rear-left',
  'rear-right': 'spring-rear-right',
};
const DAMPER_PART: Readonly<Record<WheelPlace, AmbassadorPart>> = {
  'front-left': 'damper-front-left',
  'front-right': 'damper-front-right',
  'rear-left': 'damper-rear-left',
  'rear-right': 'damper-rear-right',
};
/** The panels whose absence opens the body. */
const PANELS: readonly AmbassadorPart[] = [
  'door-front-left',
  'door-front-right',
  'door-rear-left',
  'door-rear-right',
  'bonnet',
  'boot-lid',
];
/** The glass whose loss opens the body to a person thrown through it: the windscreen, the rear window, the door drops. */
const OPEN_GLASS = [
  'windscreen',
  'rear-window',
  'window-front-left',
  'window-front-right',
  'window-rear-left',
  'window-rear-right',
] as const;

/** What its parts and fluids leave its body: brakes, wheels, springs, steering, the fuel cap, lamps and fuses. */
export interface BodyHealth {
  /** The brakes' share of new at each end (`0.5 + 0.5 × the shoes`, 0.3 without them), and whether the foot brake has fluid. */
  brakeFront: number;
  brakeRear: number;
  footBrake: boolean;
  /** Each corner's spring and damper as a share of new, for `stepSuspension`'s `condition`. */
  corners: Record<WheelPlace, CornerCondition>;
  /** Each wheel fitted, and its nuts' condition (0 with none on). */
  wheels: Record<WheelPlace, boolean>;
  nuts: Record<WheelPlace, number>;
  /** The steering linkage joins the wheel to the road wheels. */
  steering: boolean;
  /** Each front wheel and the linkage bent: fitted and at or below `BENT`. Pulls and the half lock read these. */
  bent: { 'front-left': boolean; 'front-right': boolean; steering: boolean };
  /** The fuel cap is missing: the filler stands open. */
  capOpen: boolean;
  /** The lamps, horn and wipers fuses are in. */
  lamps: boolean;
  horn: boolean;
  wipers: boolean;
  /** Working headlamps and tail lamps, 0–2 each. */
  headlamps: number;
  tailLamps: number;
  /**
   * The silencer is missing; the engine mounts' share; a door, the bonnet or the boot lid missing, or the windscreen,
   * the rear window or a door's drop glass out (shattered out or removed).
   */
  loud: boolean;
  mounts: number;
  open: boolean;
}

/** Whether a part is fitted and bent: at or below `BENT`. */
const isBent = (parts: Parts<AmbassadorPart>, id: AmbassadorPart): boolean =>
  parts[id].fitted && parts[id].condition <= BENT;

/** What its parts, fluids and glass leave its body, worked out once a frame. */
export function bodyHealth(
  car: Pick<Ambassador, 'parts' | 'fluids'> & {
    damage?: Pick<AmbassadorDamage, 'glass'>;
  },
): BodyHealth {
  const { parts, fluids } = car;
  const glass = car.damage?.glass ?? NO_DAMAGE.glass;
  const brake = (id: AmbassadorPart) =>
    parts[id].fitted ? 0.5 + 0.5 * parts[id].condition : NO_SHOES;
  const corner = (place: WheelPlace): CornerCondition => ({
    spring: parts[SPRING_PART[place]].fitted
      ? parts[SPRING_PART[place]].condition
      : NO_SPRING,
    damper: share(parts, DAMPER_PART[place]),
  });
  const lampsWorking = (left: AmbassadorPart, right: AmbassadorPart) =>
    (working(parts, left) ? 1 : 0) + (working(parts, right) ? 1 : 0);
  return {
    brakeFront: brake('brake-shoes-front'),
    brakeRear: brake('brake-shoes-rear'),
    footBrake: fluids['brake-fluid'] > BRAKE_FLUID_GONE,
    corners: {
      'front-left': corner('front-left'),
      'front-right': corner('front-right'),
      'rear-left': corner('rear-left'),
      'rear-right': corner('rear-right'),
    },
    wheels: {
      'front-left': parts['wheel-front-left'].fitted,
      'front-right': parts['wheel-front-right'].fitted,
      'rear-left': parts['wheel-rear-left'].fitted,
      'rear-right': parts['wheel-rear-right'].fitted,
    },
    nuts: {
      'front-left': share(parts, 'wheel-nuts-front-left'),
      'front-right': share(parts, 'wheel-nuts-front-right'),
      'rear-left': share(parts, 'wheel-nuts-rear-left'),
      'rear-right': share(parts, 'wheel-nuts-rear-right'),
    },
    steering: working(parts, 'steering-linkage'),
    bent: {
      'front-left': isBent(parts, 'wheel-front-left'),
      'front-right': isBent(parts, 'wheel-front-right'),
      steering: isBent(parts, 'steering-linkage'),
    },
    capOpen: !parts['fuel-cap'].fitted,
    // Each circuit needs its fuse and the loom it runs through.
    lamps: parts['fuse-lamps'].fitted && working(parts, 'wiring'),
    horn: parts['fuse-horn'].fitted && working(parts, 'wiring'),
    wipers: parts['fuse-wipers'].fitted && working(parts, 'wiring'),
    headlamps: lampsWorking('headlamp-left', 'headlamp-right'),
    tailLamps: lampsWorking('tail-lamp-left', 'tail-lamp-right'),
    loud: !parts.silencer.fitted,
    mounts: share(parts, 'engine-mounts'),
    open:
      PANELS.some((id) => !parts[id].fitted) ||
      OPEN_GLASS.some((pane) => mk4PaneOut({ parts, damage: { glass } }, pane)),
  };
}

/** One frame's use of the car, for `wearWithUse`. */
export interface AmbassadorUse {
  /**
   * Energy each end's brakes took (J): Σ brake force × |speed| × dt. The rear's leaves out what it did locked: that
   * goes into the tyres.
   */
  brakingFront: number;
  brakingRear: number;
  /** Energy the clutch slipped away (J): the powertrain's `slipWork`. */
  slip: number;
  /** How far it went (m), over how long (s), and whether the engine was running. */
  metres: number;
  seconds: number;
  running: boolean;
}

/**
 * What one frame's use does to its parts and fluids: each end's brake shoes wear by that end's braking energy and the
 * clutch plate by slip energy; the engine burns its oil slowly while it runs (faster worn); loose wheel nuts work looser with distance,
 * the wheel wobbling, until it comes off (`wheel-wobble`, then `wheel-off`; with no nuts on at all it comes off as soon
 * as it rolls); shoes worn thin grind on the drums
 * (`grinding`). Returns the new lists (the same objects when nothing changed) and the events to push.
 */
export function wearWithUse(
  car: Pick<Ambassador, 'parts' | 'fluids' | 'power'>,
  use: AmbassadorUse,
): {
  parts: Parts<AmbassadorPart>;
  fluids: Fluids<AmbassadorFluid>;
  events: string[];
} {
  const events: string[] = [];
  let parts = car.parts;
  let fluids = car.fluids;
  if (use.brakingFront > 0 || use.brakingRear > 0) {
    parts = wornBy<AmbassadorPart>(
      parts,
      'brake-shoes-front',
      use.brakingFront * WEAR.shoesPerJoule,
    );
    parts = wornBy<AmbassadorPart>(
      parts,
      'brake-shoes-rear',
      use.brakingRear * WEAR.shoesPerJoule,
    );
    const thin = (id: AmbassadorPart) =>
      parts[id].fitted && parts[id].condition < WEAR.shoesGrind;
    if (thin('brake-shoes-front') || thin('brake-shoes-rear'))
      events.push('grinding');
  }
  if (use.slip > 0)
    parts = wornBy<AmbassadorPart>(
      parts,
      'clutch-plate',
      use.slip * WEAR.platePerJoule,
    );
  if (use.running && fluids['engine-oil'] > 0) {
    const perHour =
      WEAR.oilPerHour.base + WEAR.oilPerHour.worn * car.power.wear;
    fluids = {
      ...fluids,
      'engine-oil': Math.max(
        0,
        fluids['engine-oil'] - (perHour * use.seconds) / 3600,
      ),
    };
  }
  if (use.metres > 0) {
    for (const place of PLACES) {
      const wheel = WHEEL_PART[place];
      const nuts = NUTS_PART[place];
      if (!parts[wheel].fitted || share(parts, nuts) >= NUTS.loose) continue;
      parts = wornBy<AmbassadorPart>(parts, nuts, use.metres * NUTS.perMetre);
      if (share(parts, nuts) > 0) {
        events.push('wheel-wobble');
      } else {
        parts = withPart<AmbassadorPart>(parts, wheel, { fitted: false });
        parts = withPart<AmbassadorPart>(parts, nuts, { fitted: false });
        events.push('wheel-off');
      }
    }
  }
  return { parts, fluids, events };
}

/**
 * What a crash breaks (crash.ts's `broken` ids, through `CRASH_TO_PART`): the radiator is holed to
 * `1 − 0.15 × deltaV` of its condition (from 6.7 m/s of delta-v, as a 30 km/h wall gives, it is empty); lamps
 * are smashed (no longer fitted); a wheel or the steering linkage is bent to `BENT`, half its condition (still fitted:
 * the stepping reads the bend from the part); the fuel cap is lost; the fuel line is torn off (no longer fitted); the
 * tank is split and the battery crushed (condition 0: the fire, ambassador-fire.ts, takes it from there). A part
 * already worse stays as it was.
 */
export function breakFromCrash(
  car: Pick<Ambassador, 'parts'>,
  broken: readonly string[],
  deltaV: number,
): Parts<AmbassadorPart> {
  let parts = car.parts;
  const worst = (id: AmbassadorPart, condition: number) =>
    withPart<AmbassadorPart>(parts, id, {
      condition: Math.min(parts[id].condition, condition),
    });
  for (const crashPart of broken) {
    const id = CRASH_TO_PART[crashPart];
    if (id === undefined) continue;
    if (id === 'radiator') {
      parts = worst(id, Math.max(0, 1 - CRASH.radiatorPerDeltaV * deltaV));
    } else if (
      id === 'fuel-cap' ||
      id === 'fuel-line' ||
      id.startsWith('headlamp-') ||
      id.startsWith('tail-lamp-')
    ) {
      parts = withPart<AmbassadorPart>(parts, id, { fitted: false });
    } else if (id === 'fuel-tank' || id === 'battery') {
      parts = worst(id, 0);
    } else {
      parts = worst(id, BENT);
    }
  }
  return parts;
}

/** Which of the record's crush counts a struck end adds to. */
export type CrushEnd = 'front' | 'rear' | 'sides';

/**
 * The damage record as the old car kept it: the lamps and the radiator's leak read from the parts, and the crush per
 * end kept from before, with `crush` (a blow's delta-v, m/s, on its end) added as car.ts did:
 * `min(1, previous + min(1, (deltaV / 12)^1.5))`.
 */
export function damageRecord(
  car: Pick<Ambassador, 'parts' | 'damage'>,
  crush?: { end: CrushEnd; deltaV: number },
): AmbassadorDamage {
  const { parts, damage } = car;
  const record: AmbassadorDamage = {
    front: damage.front,
    rear: damage.rear,
    sides: damage.sides,
    headlamps:
      !working(parts, 'headlamp-left') || !working(parts, 'headlamp-right'),
    tailLamps:
      !working(parts, 'tail-lamp-left') || !working(parts, 'tail-lamp-right'),
    radiatorLeak: leakOf(parts.radiator),
    // A record made before the glass was kept (an old saved state) starts with it whole.
    glass: damage.glass ?? NO_DAMAGE.glass,
  };
  if (crush)
    record[crush.end] = Math.min(
      1,
      record[crush.end] + Math.min(1, (crush.deltaV / 12) ** 1.5),
    );
  return record;
}

/**
 * The Workshop: the car with one part removed, fitted or set to a condition (kept within 0–1). Fitting a wheel back
 * puts its nuts back on tight (fitted, condition 1). A glass part taken off removes its panes, fitted new or refitted
 * puts them back whole (a lamp refitted gets a whole lens); the parts then follow the glass. The damage record follows
 * the parts. Pure.
 */
export function setPart(
  car: Ambassador,
  id: AmbassadorPart,
  change: Partial<Part>,
): Ambassador {
  let parts = withPart<AmbassadorPart>(car.parts, id, change);
  const place = PLACES.find((wheel) => WHEEL_PART[wheel] === id);
  if (place !== undefined && change.fitted === true)
    parts = withPart<AmbassadorPart>(parts, NUTS_PART[place], {
      fitted: true,
      condition: 1,
    });
  const before = car.damage.glass ?? NO_DAMAGE.glass;
  const glass = glassForPart(before, id, change.fitted, change.condition);
  if (glass !== before) parts = syncGlassParts(parts, glass);
  const next = { ...car, parts, damage: { ...car.damage, glass } };
  return { ...next, damage: damageRecord(next) };
}

/** The car with its glass record replaced (a crash's, a fire's, the Workshop's), the glass parts following it. Pure. */
export function withGlass(car: Ambassador, glass: Mk4Glass): Ambassador {
  if (glass === car.damage.glass) return car;
  const next = {
    ...car,
    parts: syncGlassParts(car.parts, glass),
    damage: { ...car.damage, glass },
  };
  return { ...next, damage: damageRecord(next) };
}

/**
 * Engine oil poured in past the dipstick's full mark, as a share of full: the crank whips it to froth and the
 * crankcase pushes it out of the breather and the seals (ambassador-fire.ts).
 */
export const OIL_OVERFULL = 1.3;

/**
 * The Workshop: the car with one fluid at `level` (kept within 0 empty – 1 full; the engine oil can be overfilled up
 * to `OIL_OVERFULL`). Pure.
 */
export function setFluid(
  car: Ambassador,
  id: AmbassadorFluid,
  level: number,
): Ambassador {
  const most = id === 'engine-oil' ? OIL_OVERFULL : 1;
  return {
    ...car,
    fluids: { ...car.fluids, [id]: Math.min(most, Math.max(0, level)) },
  };
}
