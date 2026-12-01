import type { TyreGround } from '../../tyre.js';
import { groundAt, heightAt, wetAt } from '../../road/ground.js';
import type { RoadNetwork } from '../../road/network.js';

/** How far ahead the grade is measured (m): a vehicle's length, not one step's few centimetres. */
export const GRADE_REACH = 2;

/** The big map's ground as the vehicle simulations ask for it (spec 2026-11-14 §5 A2). */
export interface BigMapGround {
  heightAt(x: number, z: number): number;
  ground(x: number, z: number): TyreGround;
  /** Water held on the ground whatever the weather (the mud lane's ruts) 0–1. */
  wetAt(x: number, z: number): number;
  /** Rise over run along `heading` (radians from +x toward −z), + uphill. */
  gradeAhead(x: number, z: number, heading: number): number;
}

/** The road kit's ground on the compiled world's network (its `land` is the world's). */
export function bigMapGround(network: RoadNetwork): BigMapGround {
  return {
    heightAt: (x, z) => heightAt(network, x, z),
    ground: (x, z) => groundAt(network, x, z),
    wetAt: (x, z) => wetAt(network, x, z),
    gradeAhead(x, z, heading) {
      const here = heightAt(network, x, z);
      const ahead = heightAt(
        network,
        x + Math.cos(heading) * GRADE_REACH,
        z - Math.sin(heading) * GRADE_REACH,
      );
      return (ahead - here) / GRADE_REACH;
    },
  };
}
