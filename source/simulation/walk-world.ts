import { landHeightAt } from './land.js';
import { newHit, roadAt } from './road/network.js';
import { STANDING_RADIUS, isTeaShopSolid } from './first-locality.js';
import {
  WORLD_BOUNDS,
  isVillageSolid,
  type Area,
  type Spot,
} from './village.js';
import type { CompiledWorld } from './world/compile.js';
import { isWorldSolidAt } from './world/solids.js';

/**
 * The world a person walks in. Without a compiled world (tests, and until the game has built it) it is today's
 * village; with one, today's village rules hold inside its legacy area and the big map's outside.
 */

/** Deeper water than this stops a walker (m): knee-deep paddy and shallows are fine. */
export const WADE_DEPTH = 0.6;

let world: CompiledWorld | undefined;

/** Set once the world is compiled (server at boot, client at load); `undefined` goes back to today's village. */
export function useWalkWorld(compiled: CompiledWorld | undefined): void {
  world = compiled;
}

export const walkWorld = (): CompiledWorld | undefined => world;

const within = (area: Area, spot: Spot) =>
  spot.x >= area.minX &&
  spot.x <= area.maxX &&
  spot.z >= area.minZ &&
  spot.z <= area.maxZ;

/** Today's village rules apply here. */
export const inLegacy = (spot: Spot): boolean =>
  !world?.legacy || within(world.legacy, spot);

export const walkBounds = (): Area => world?.bounds ?? WORLD_BOUNDS;

export function clampToWalk(spot: Spot): Spot {
  const b = walkBounds();
  return {
    x: Math.max(b.minX, Math.min(b.maxX, spot.x)),
    z: Math.max(b.minZ, Math.min(b.maxZ, spot.z)),
  };
}

/** The land under a walker (m), for slopes and the body's height. */
export const walkLandAt = (spot: Spot): number =>
  world && !inLegacy(spot)
    ? world.heightAt(spot.x, spot.z)
    : landHeightAt(spot);

const hit = newHit();

/** Water too deep to wade, out on the big map; a road's deck over it (a bridge) is dry. */
export function isDeepWater(spot: Spot): boolean {
  if (!world || inLegacy(spot)) return false;
  if (world.land.waterAt(spot.x, spot.z) <= WADE_DEPTH) return false;
  const { network } = world;
  const onDeck =
    roadAt(network, spot.x, spot.z, hit) &&
    Math.abs(hit.across) <= (network.roads[hit.road]?.section.width ?? 0) / 2;
  return !onDeck;
}

/** Whether a standing person here meets a solid (stepping here `from` somewhere). */
export function isWalkSolid(spot: Spot, from?: Spot): boolean {
  if (world && !inLegacy(spot))
    return (
      isWorldSolidAt(world, spot.x, spot.z, STANDING_RADIUS, 'walker') ||
      isDeepWater(spot)
    );
  return isTeaShopSolid(spot) || isVillageSolid(spot, STANDING_RADIUS, from);
}
