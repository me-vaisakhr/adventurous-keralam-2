import { LINKS } from './links.js';
import { ESTATE } from './places/estate.js';
import { FISHING } from './places/fishing.js';
import { HILL } from './places/hill.js';
import { MARKET } from './places/market.js';
import { PADDY } from './places/paddy.js';
import { QUARRY } from './places/quarry.js';
import { TEMPLE_HILL } from './places/temple.js';
import type { Leg } from '../road/route.js';
import type { WorldConfig } from './types.js';

/**
 * The big map (spec: docs/superpowers/specs/2026-11-07-big-map-design.md, revision 1 item 6): 4 km × 3 km, three
 * villages in the middle band and four hamlets round them (Meenkadavu north-west, Kunnambalam north-east,
 * Chenkalpara south-east, Thottam south), with farmland, groves and scattered houses between. A new place later:
 * write its file, add it to `places`, and join it with links.
 *
 * Bus routes (spec docs/superpowers/specs/2026-11-14-vehicles-with-purpose-design.md §3 "Route end", §6 B2): R1 and R2
 * run out and back from Puthenkavala's bus stand, their legs the out run and the back run its reverse; each bus waits
 * at the far stand, then runs back. Today's bus stand building stands in the old village, off the roads kit, so the
 * stand is on the main road just west of the junction where today's road comes out (places/market.ts). R1 runs east
 * up the ghat by Malayoram's bazaar to the quarry; R2 south to the estate lines. R3 goes round from Vayalkara by the
 * main road to the market loop and back, then round the paddy loop, waiting at Vayalkara's stand between rounds: with
 * R1 and R2 out and back east and south, it serves the main road's stops west of the market and the market loop's.
 * Meenkadavu and Kunnambalam are on laterite roads too narrow for a bus.
 */
/** From Malayoram's bazaar ring down the spur road to the quarry, round its yard and back to the ring. */
const TO_QUARRY_AND_BACK: readonly Leg[] = [
  { road: 'hill-spur', dir: 1 },
  { road: 'quarry-link', dir: 1 },
  { road: 'quarry-road', dir: 1 },
  { road: 'quarry-loop-a', dir: 1 },
  { road: 'quarry-loop-b', dir: 1 },
  { road: 'quarry-road', dir: -1 },
  { road: 'quarry-link', dir: -1 },
  { road: 'hill-spur', dir: -1 },
];

export const WORLD: WorldConfig = {
  land: { plain: 0.5, rise: { from: 250, to: 950, height: 70 }, roll: 0.3 },
  places: [MARKET, PADDY, HILL, FISHING, TEMPLE_HILL, QUARRY, ESTATE],
  links: LINKS,
  routes: [
    {
      id: 'R1',
      vehicle: 'bus',
      loop: false,
      count: 3,
      stands: ['puthenkavala', 'quarry'],
      // Out: east along the main road, up the ghat, through Malayoram's bazaar, down the spur road to the quarry.
      legs: [
        { road: 'main-west-b', dir: 1 },
        { road: 'main-east', dir: 1 },
        { road: 'main-east-2', dir: 1 },
        { road: 'ghat', dir: 1 },
        { road: 'bazaar-a', dir: 1 },
        { road: 'hill-spur', dir: 1 },
        { road: 'quarry-link', dir: 1 },
        { road: 'quarry-road', dir: 1 },
      ],
    },
    {
      id: 'R2',
      vehicle: 'bus',
      loop: false,
      count: 2,
      stands: ['puthenkavala', 'estate'],
      // Out: east to the south turn, down the south road to the estate lines.
      legs: [
        { road: 'main-west-b', dir: 1 },
        { road: 'main-east', dir: 1 },
        { road: 'south-road', dir: 1 },
        { road: 'estate-lane', dir: 1 },
      ],
    },
    {
      id: 'R3',
      vehicle: 'bus',
      loop: true,
      count: 2,
      stands: ['vayalkara'],
      // From Vayalkara over the bridge to the market, round the market loop, back west and round the paddy loop.
      legs: [
        { road: 'main-paddy', dir: 1 },
        { road: 'main-bridge', dir: 1 },
        { road: 'main-west-a', dir: 1 },
        { road: 'main-west-b', dir: 1 },
        { road: 'market-loop', dir: 1 },
        { road: 'main-west-a', dir: -1 },
        { road: 'main-bridge', dir: -1 },
        { road: 'main-paddy', dir: -1 },
        { road: 'paddy-loop-a', dir: 1 },
        { road: 'paddy-loop-b', dir: 1 },
        { road: 'main-paddy-2', dir: 1 },
      ],
    },
    {
      id: 'L1',
      vehicle: 'lorry',
      loop: true,
      count: 2,
      // Laterite blocks from the quarry down to the market, by Malayoram's bazaar.
      legs: [
        { road: 'main-east', dir: 1 },
        { road: 'main-east-2', dir: 1 },
        { road: 'ghat', dir: 1 },
        { road: 'bazaar-a', dir: 1 },
        ...TO_QUARRY_AND_BACK,
        { road: 'bazaar-b', dir: 1 },
        { road: 'ghat', dir: -1 },
        { road: 'main-east-2', dir: -1 },
        { road: 'main-east', dir: -1 },
      ],
    },
  ],
};
