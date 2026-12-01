import type { BusChassis, BusModel } from './bus.js';
import { privateChassis } from './bus-private.js';
import { LEYLAND_COMET } from './leyland-comet.js';

/** A model's drivetrain: the KSRTC's Comet, the private bus's Tata 1210 (built from the lorry's figures; `busBuild` caches it). */
export function busChassis(model: BusModel): BusChassis {
  return model === 'ksrtc' ? LEYLAND_COMET : privateChassis();
}
