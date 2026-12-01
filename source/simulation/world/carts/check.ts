import type { CompiledWorld } from '../compile.js';
import { clearanceOf } from '../power/clearance.js';
import { BULLOCK_CART, CART_PACE } from './config.js';

export interface CartIssue {
  check: 'cart-route';
  place: string;
  item: string;
  x: number;
  z: number;
  message: string;
}

/**
 * The carts' check (record: art/records/m12-bullock-cart.md, "Placement by config"): each run builds on the roads
 * kit, every road on it within the bullocks' 10 % grade and none a jeep trail, its stops found; each stand slot on
 * clear ground off the carriageway.
 */
export function checkCarts(world: CompiledWorld): CartIssue[] {
  const found: CartIssue[] = world.carts.faults.map((f) => ({
    check: 'cart-route',
    place: f.place,
    item: f.item,
    x: 0,
    z: 0,
    message: f.message,
  }));
  const { network } = world;
  const configs = new Map(world.roads.map((r) => [r.id, r]));
  for (const run of world.carts.runs) {
    const seen = new Set<string>();
    for (const leg of run.config.legs) {
      if (seen.has(leg.road)) continue;
      seen.add(leg.road);
      const road = network.roads.find((r) => r.id === leg.road);
      const a = road ? network.nodes[road.from] : undefined;
      const b = road ? network.nodes[road.to] : undefined;
      if (!road || !a || !b) continue;
      const grade = Math.abs(b.height - a.height) / road.length;
      const issue = (message: string) =>
        found.push({
          check: 'cart-route',
          place: run.place,
          item: `${run.id}/${road.id}`,
          x: a.x,
          z: a.z,
          message,
        });
      if (grade > CART_PACE.grade)
        issue(
          `climbs ${(grade * 100).toFixed(1)} %, too steep for bullocks (limit ${CART_PACE.grade * 100} %)`,
        );
      if (configs.get(road.id)?.jeepOnly) issue('a jeep trail');
    }
  }
  const clear = clearanceOf(world);
  for (const slot of world.carts.slots)
    for (const t of [-0.5, 0, 0.5]) {
      const x = slot.x + slot.dx * t * BULLOCK_CART.length;
      const z = slot.z + slot.dz * t * BULLOCK_CART.length;
      const problem = clear(x, z, 0);
      if (problem) {
        found.push({
          check: 'cart-route',
          place: slot.place,
          item: `${slot.stand}/${slot.slot}`,
          x,
          z,
          message: `stands on ${problem.what}`,
        });
        break;
      }
    }
  return found;
}
