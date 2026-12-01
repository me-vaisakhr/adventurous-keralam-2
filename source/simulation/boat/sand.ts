import { loadEffort } from '../carry.js';
import { LOAD } from './load.js';

/**
 * Sand work on a river, as it was done by hand: the sand vanji is poled out
 * over a sand bed and held there by poles stuck in the bed; the divers take
 * a breath, go over the side with a basket (kotta), fill it from the bed by
 * feel, come up and hand it over the gunwale to be tipped into the hold.
 * The boat sits lower with each one, and when it is down to about a hand's
 * width of freeboard the divers climb aboard and it is poled to the sand
 * kadavu. There the sand is shovelled into head baskets, carried up the
 * steps and tipped on a heap that grows as a cone at sand's angle of repose.
 * The boat step reads `sand` (m³ in the hold); its autopilot moves the boat.
 * Times and sizes are estimates. Seeded, so runs repeat. Pure.
 */

export const SAND = {
  /** One basket of wet sand (m³), about 34 kg. */
  basket: 0.018,
  /** Breathing up at the surface, the dive, handing the basket up (s). */
  breathe: 10,
  diveMin: 30,
  diveMax: 55,
  handUp: 5,
  /** Loaded to this freeboard (m): a hand's width. */
  target: 0.1,
  /** Shovelling a head basket full, tipping it (s); walking unloaded (m/s). */
  shovel: 8,
  tip: 2,
  walk: 0.9,
  /** Wet river sand's angle of repose (rad, about 34°). */
  repose: 0.6,
} as const;

export type SandPhase = 'to-bed' | 'diving' | 'to-shore' | 'unloading' | 'done';

export interface Diver {
  id: string;
  phase: 'breathe' | 'down' | 'up' | 'aboard';
  /** Seconds left in this phase. */
  timer: number;
}

export interface Carrier {
  id: string;
  phase: 'fill' | 'carry' | 'tip' | 'back';
  timer: number;
  /** Sand in their basket (m³). */
  load: number;
}

export interface SandState {
  phase: SandPhase;
  divers: Diver[];
  carriers: Carrier[];
  /** In the boat's hold, and on the heap (m³). */
  sand: number;
  heap: number;
  /** Head-load trips made. */
  trips: number;
  seed: number;
}

export function newSandWork(
  divers: readonly string[],
  carriers: readonly string[],
  seed: number,
): SandState {
  return {
    phase: 'to-bed',
    divers: divers.map((id) => ({ id, phase: 'aboard', timer: 0 })),
    carriers: carriers.map((id) => ({
      id,
      phase: 'fill',
      timer: SAND.shovel,
      load: 0,
    })),
    sand: 0,
    heap: 0,
    trips: 0,
    seed: seed >>> 0 || 1,
  };
}

/** The next seeded number in [0, 1). */
function random(s: SandState) {
  s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
  return s.seed / 2 ** 32;
}

function stepDivers(s: SandState, seconds: number, low: boolean) {
  for (const d of s.divers) {
    if (d.phase === 'aboard') {
      if (!low) {
        d.phase = 'breathe';
        d.timer = SAND.breathe;
      }
      continue;
    }
    d.timer -= seconds;
    if (d.timer > 0) continue;
    if (d.phase === 'breathe') {
      d.phase = low ? 'aboard' : 'down';
      d.timer = SAND.diveMin + (SAND.diveMax - SAND.diveMin) * random(s);
    } else if (d.phase === 'down') {
      d.phase = 'up';
      d.timer = SAND.handUp;
    } else {
      s.sand += SAND.basket;
      d.phase = low ? 'aboard' : 'breathe';
      d.timer = SAND.breathe;
    }
  }
}

function stepCarriers(s: SandState, seconds: number, path: number) {
  const kg = SAND.basket * LOAD.sandDensity;
  const loaded = SAND.walk / loadEffort(kg, 'head');
  for (const c of s.carriers) {
    if (c.phase === 'fill' && s.sand <= 0) continue;
    c.timer -= seconds;
    if (c.timer > 0) continue;
    if (c.phase === 'fill') {
      c.load = Math.min(SAND.basket, s.sand);
      s.sand = Math.max(0, s.sand - c.load);
      // The last scrapings go with the last basket.
      if (s.sand < 1e-9) s.sand = 0;
      c.phase = 'carry';
      c.timer = path / loaded;
    } else if (c.phase === 'carry') {
      c.phase = 'tip';
      c.timer = SAND.tip;
    } else if (c.phase === 'tip') {
      s.heap += c.load;
      c.load = 0;
      s.trips += 1;
      c.phase = 'back';
      c.timer = path / SAND.walk;
    } else {
      c.phase = 'fill';
      c.timer = SAND.shovel;
    }
  }
}

/**
 * `where`: the boat over the sand bed, or alongside the sand kadavu. `freeboard`: the boat's level freeboard with the
 * sand in it now (m). `carryPath`: from the slab up to the heap (m).
 */
export function stepSand(
  s: SandState,
  seconds: number,
  where: { atBed: boolean; alongside: boolean },
  freeboard: number,
  carryPath: number,
): void {
  if (s.phase === 'to-bed' && where.atBed) s.phase = 'diving';
  if (s.phase === 'diving') {
    const low = freeboard <= SAND.target;
    stepDivers(s, seconds, low);
    if (low && s.divers.every((d) => d.phase === 'aboard'))
      s.phase = 'to-shore';
    return;
  }
  if (s.phase === 'to-shore' && where.alongside) {
    s.phase = 'unloading';
    for (const c of s.carriers) {
      c.phase = 'fill';
      c.timer = SAND.shovel;
    }
  }
  if (s.phase === 'unloading') {
    stepCarriers(s, seconds, carryPath);
    if (s.sand <= 0 && s.carriers.every((c) => c.load === 0))
      s.phase = 'to-bed';
  }
}

/** A heap of this volume (m³): a cone at the angle of repose. */
export function heapShape(volume: number): { radius: number; height: number } {
  if (volume <= 0) return { radius: 0, height: 0 };
  const slope = Math.tan(SAND.repose);
  const radius = Math.cbrt((3 * volume) / (Math.PI * slope));
  return { radius, height: radius * slope };
}
