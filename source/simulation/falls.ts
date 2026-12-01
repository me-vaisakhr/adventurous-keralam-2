/**
 * A waterfall's own numbers: water leaving the lip at its speed in the
 * stream falls on a parabola, hits the pool at about √(2gh), spreads into a
 * curtain as wide as the flow and the lip allow, and throws up spray that
 * drifts with the wind; the plunge pool churns under it. Ballistics are
 * exact; the curtain's width and the spray's reach are rounded (unverified).
 */

const GRAVITY = 9.81;

/** Speed (m/s) water strikes the pool at after falling `height` m. */
export const impactSpeed = (height: number) =>
  Math.sqrt(2 * GRAVITY * Math.max(0, height));

/** Seconds to fall `height` m from rest vertically. */
export const fallSeconds = (height: number) =>
  Math.sqrt((2 * Math.max(0, height)) / GRAVITY);

/** How far out (m) from the lip the water lands, leaving it at `speed` m/s horizontally. */
export const throwDistance = (speed: number, height: number) =>
  Math.max(0, speed) * fallSeconds(height);

/** The curtain's width (m) at a flow (m³/s), up to the lip's width. */
export const curtainWidth = (flow: number, lip: number) =>
  Math.min(lip, 0.15 + 2.2 * Math.sqrt(Math.max(0, flow)));

/** How far (m) the spray carries from the foot, with more water, a higher fall and wind (m/s). */
export const sprayReach = (flow: number, height: number, wind: number) =>
  flow <= 0.002
    ? 0
    : 1 + 3 * Math.sqrt(flow) * Math.sqrt(height / 4) + 0.6 * Math.max(0, wind);

export type FallLook = 'dry' | 'threads' | 'curtain' | 'torrent';

/** Words for a flow (m³/s): a few threads in April to a roaring torrent in spate. */
export function fallLook(flow: number): FallLook {
  if (flow < 0.003) return 'dry';
  if (flow < 0.05) return 'threads';
  return flow < 1 ? 'curtain' : 'torrent';
}
