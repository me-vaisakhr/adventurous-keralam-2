import { sparkStrength, type IgnitionKey } from './electrics.js';
import { tapFeeds, type Tap } from './fuel.js';
import { kickChance } from './kick.js';
import {
  BULLET,
  BULLET_AMAL,
  BULLET_COMPRESSION,
  BULLET_EMG,
  BULLET_IGNITION,
  BULLET_KICK,
  BULLET_TICKLER,
  bulletVolts,
} from './specs/bullet.js';
import { RPM } from './units.js';
import type { Bullet } from '../motorcycle.js';

/**
 * The Bullet's own starting ritual (its add-ons, framework design: `decompressor`, `tickle`), round the shared kick
 * start's chance (kick.ts `kickChance`): the tickler primes the Amal's float bowl for a cold start (too much floods
 * it); a slow push of the kick lever finds compression and stops stiff on it; held, the decompressor lets the crank
 * ease past top dead centre; then one full kick swings it through the next compression and may catch. Kicked from on
 * compression without the decompressor it will not go over, and with a spark it may kick back; kicked with the
 * decompressor still held it spins free and nothing fires. Each is the rider's action between frames (the adapter's
 * keys), so each takes the Bullet and gives a new one. Only types come from motorcycle.ts (erased): no import cycle.
 */

/** What the rider's hands have set for the ritual. */
export interface BulletKickHands {
  tap: Tap;
  ignition: IgnitionKey;
  choke: boolean;
  decompressor: boolean;
}

const wrap01 = (value: number) => value - Math.floor(value);

/** How strong the coil's spark is (0–1): battery and coil on the key, or EMG off the alternator alone (electrics.ts). */
export function bulletSpark(battery: number, ignition: IgnitionKey): number {
  return sparkStrength(
    BULLET_IGNITION,
    BULLET_EMG,
    ignition,
    bulletVolts(battery),
    0,
  );
}

/** The tickler pressed: the float bowl floods for a cold start; too much floods the cylinder. */
export function tickleCarburettor(
  bullet: Bullet,
  hands: Pick<BulletKickHands, 'tap'>,
): Bullet {
  if (hands.tap === 'off' || bullet.fuel <= 0) return bullet;
  const primed = bullet.primed + BULLET_TICKLER.prime;
  return {
    ...bullet,
    primed: Math.min(1, primed),
    flooded:
      primed > BULLET_TICKLER.floodsPast
        ? Math.min(1, bullet.flooded + BULLET_TICKLER.floods)
        : bullet.flooded,
  };
}

/**
 * The kick lever pushed down slowly (a nudge): the crank turns until it comes up against compression and stops there,
 * stiff; with the decompressor held, it eases on past top dead centre (the ammeter needle flicks).
 */
export function nudgeToCompression(
  bullet: Bullet,
  hands: Pick<BulletKickHands, 'decompressor'>,
): Bullet {
  if (bullet.engine !== 'stopped' || bullet.fallen) return bullet;
  const c = BULLET_COMPRESSION;
  const events: string[] = [];
  let crank = bullet.crank;
  if (hands.decompressor) {
    crank = wrap01(crank + c.nudge);
    if (bullet.crank >= c.from) {
      crank = c.past;
      events.push('past-tdc');
    }
  } else if (crank >= c.from) {
    crank = c.stiff;
    events.push('compression');
  } else {
    crank = Math.min(c.stiff, crank + c.nudge);
    if (crank >= c.from) {
      crank = c.stiff;
      events.push('compression');
    }
  }
  return { ...bullet, crank, events: [...bullet.events, ...events] };
}

/**
 * A full kick: from just past top dead centre it swings the crank through the next compression with the most speed,
 * and it may catch: the shared kick's chance (fuel through the tap, the mixture for its warmth, a clean plug, not
 * flooded, a spark, less worn) with the coil's spark's strength and the kick's swing; cold, the mixture is the float
 * bowl's as tickled (or the choke's). Kicked from on compression without the decompressor it will not go over, and
 * with a spark it may kick back.
 */
export function kickBulletOver(
  bullet: Bullet,
  hands: BulletKickHands,
  random: () => number,
): Bullet {
  const next = { ...bullet, events: [...bullet.events] };
  if (next.engine === 'seized') {
    next.events.push('seized-kick');
    return next;
  }
  if (next.engine === 'running' || next.fallen) return next;
  const c = BULLET_COMPRESSION;
  const spark = bulletSpark(next.battery, hands.ignition);
  if (next.crank >= c.from && !hands.decompressor) {
    // Stood on compression: it will not go over; a spark too early slams the lever back up.
    if (spark > 0 && random() < c.kickback * (1 - c.kickbackWear * next.wear)) {
      next.events.push('kickback');
      next.crank = c.thrown;
    } else next.events.push('stuck-on-compression');
    return next;
  }
  if (hands.decompressor) {
    // Held through a full kick, it spins with no compression: nothing to fire.
    next.engineSpin = (BULLET.engine.kick * c.decompressedSpin) / RPM;
    next.crank = wrap01(next.crank + c.decompressedTurn);
    next.events.push('decompressed');
    return next;
  }
  const swing = next.crank < c.swingFrom ? 1 : c.weakSwing;
  next.engineSpin = (BULLET_KICK.rpm * swing) / RPM;
  // Cold, the float bowl as tickled is the mixture, or the choke's or the plain jet's if richer.
  const cold = next.head < BULLET_KICK.coldBelow;
  const chance =
    kickChance(BULLET_KICK, next, {
      fuelled: tapFeeds(hands.tap, next.fuel, BULLET.reserve),
      choke: hands.choke,
      spark: spark > 0,
      ...(cold
        ? {
            mixture: Math.min(
              1,
              Math.max(
                next.primed,
                hands.choke ? BULLET_AMAL.coldChoke : BULLET_AMAL.cold,
              ) + BULLET_AMAL.kick,
            ),
          }
        : {}),
    }) *
    spark *
    swing;
  next.primed = Math.max(0, next.primed - BULLET_TICKLER.kickDraws);
  next.crank = random();
  if (random() < chance) {
    next.engine = 'running';
    next.runningFor = 0;
    next.engineSpin = (BULLET.engine.idle * BULLET_KICK.catchesAt) / RPM;
    next.events.push('caught');
  } else
    next.events.push(
      next.flooded > BULLET_KICK.floodedFrom ? 'flooded' : 'kicked',
    );
  return next;
}
