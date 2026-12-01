import type { WaterPlant, PlantWater } from './types.js';

/** What moves floating plants: the wind's surface drift and the current (m/s). */
export interface PlantDrift {
  wind: { x: number; z: number };
  flow: { x: number; z: number };
}

/** Something that pushes floating plants aside: a person wading, a boat's hull (m). */
export interface PlantPusher {
  x: number;
  z: number;
  radius: number;
}

/**
 * Moves the floating plants (hyacinth, paayal) with the wind and the current. They stop where the water gets too
 * shallow, so they pile up against the downwind bank; a pusher shoves them out of its way.
 */
export function driftPlants(
  plants: WaterPlant[],
  water: PlantWater,
  drift: PlantDrift,
  pushers: readonly PlantPusher[],
  dt: number,
): void {
  for (const plant of plants) {
    const floats = plant.spec.drifts;
    if (!floats) continue;
    let x = plant.x + (drift.wind.x * floats.windage + drift.flow.x) * dt;
    let z = plant.z + (drift.wind.z * floats.windage + drift.flow.z) * dt;
    for (const pusher of pushers) {
      const dx = x - pusher.x;
      const dz = z - pusher.z;
      const d = Math.hypot(dx, dz);
      const clear = pusher.radius + plant.size;
      if (d >= clear) continue;
      // Out along the line from the pusher; if that is the bank, round the pusher to open water.
      const away = d > 1e-6 ? Math.atan2(dz, dx) : 0;
      for (let k = 0; k < 8; k++) {
        const a = away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 4);
        const tx = pusher.x + Math.cos(a) * clear;
        const tz = pusher.z + Math.sin(a) * clear;
        if (water.depth(tx, tz) < plant.spec.depth[0]) continue;
        x = tx;
        z = tz;
        break;
      }
    }
    if (water.depth(x, z) >= plant.spec.depth[0]) {
      plant.x = x;
      plant.z = z;
    }
  }
}
