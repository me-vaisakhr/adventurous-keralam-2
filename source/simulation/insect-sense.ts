import type { InsectPoint, InsectSpeciesId } from '@ak/contracts';
import type { Gait } from './stamina.js';
import { INSECT_SPECIES } from './insect-species.js';

/** A person as an insect senses them. */
export interface SensedPerson {
  id: string;
  x: number;
  z: number;
  /** Walking, running or creeping this tick (seated, still and working are not). */
  moving: boolean;
  gait: Gait;
  /** Hands reaching out towards an insect. */
  reaching: boolean;
}

/** What an insect senses with. */
export interface SensingInsect {
  species: InsectSpeciesId;
  at: InsectPoint;
  /** The way it faces (rad, from +x towards +z): a butterfly sees ahead. */
  heading: number;
  wary: number;
  /** Extra wary after a scare, until this time on the insect clock. */
  scaredUntil: number;
}

/**
 * How alarming each kind of movement is: running is a startle, walking
 * disturbs, crouch-creeping barely; hands reaching out alarm a little.
 */
export const ALARM = {
  run: 1,
  walk: 0.45,
  crouch: 0.06,
  reach: 0.08,
  /** A butterfly sees someone behind it this much (it sees ahead best). */
  butterflyBehind: 0.35,
  /** A dragonfly sees nearly all round. */
  dragonflyAround: 0.9,
  /** Wariness rises this fast at full alarm, and falls this fast in calm (per second). */
  risePerSecond: 3,
  calmPerSecond: 0.4,
  /** After a scare it rises this much faster. */
  scareBoost: 1.8,
} as const;

/** How well this insect sees someone at `dx, dz` from it, 0 to 1. */
function sight(insect: SensingInsect, dx: number, dz: number): number {
  if (INSECT_SPECIES[insect.species].kind === 'dragonfly')
    return ALARM.dragonflyAround;
  const length = Math.hypot(dx, dz);
  const ahead =
    length > 0
      ? (Math.cos(insect.heading) * dx + Math.sin(insect.heading) * dz) / length
      : 1;
  return (
    ALARM.butterflyBehind + (1 - ALARM.butterflyBehind) * Math.max(0, ahead)
  );
}

/** How alarming one person's movement is, by how they move. */
function motion(person: SensedPerson): number {
  if (person.moving) return ALARM[person.gait];
  return person.reaching ? ALARM.reach : 0;
}

/**
 * The insect's wariness after `seconds` among these people: it rises with
 * each moving person in its alarm radius (closer, faster and in view is
 * worse; more people add up), and falls while all are still.
 */
export function senseWariness(
  insect: SensingInsect,
  people: readonly SensedPerson[],
  seconds: number,
  clock: number,
): number {
  const species = INSECT_SPECIES[insect.species];
  let alarm = 0;
  for (const person of people) {
    const dx = person.x - insect.at.x;
    const dz = person.z - insect.at.z;
    const distance = Math.hypot(dx, dz);
    if (distance >= species.alarmRadius) continue;
    const near = (species.alarmRadius - distance) / species.alarmRadius;
    alarm += near * near * motion(person) * sight(insect, dx, dz);
  }
  if (alarm === 0)
    return Math.max(0, insect.wary - ALARM.calmPerSecond * seconds);
  const boost = clock < insect.scaredUntil ? ALARM.scareBoost : 1;
  return Math.min(
    1,
    insect.wary +
      alarm * species.nervousness * ALARM.risePerSecond * boost * seconds,
  );
}
