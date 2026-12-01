import type { CrossSection } from '../road/kinds.js';
import { ROAD_SHOULDER } from '../village.js';
import type { Leg } from '../road/route.js';
import type { LinksConfig } from './types.js';

/**
 * Today's road carried on past the seam keeps its cross-section (village.ts: 4 m of tar, x 0…4, a 0.5 m laterite
 * shoulder each side, graded flat across), so the carriageway edges and the surface meet it where they join.
 */
const OLD_ROAD: Partial<CrossSection> = {
  width: 4,
  camber: 0,
  shoulder: { width: ROAD_SHOULDER, surface: 'laterite', drop: 0 },
};

/**
 * What joins the villages and hamlets (spec: docs/superpowers/specs/2026-11-07-big-map-design.md, section 1 and
 * revision 1): the river, north to south across the whole map, the canal and the hill stream; the main road from
 * Vayalkara over the river bridge, past Puthenkavala junction and up the ghat to Malayoram's bazaar; the kadavu
 * ferries and the footpaths between places. The hamlets' own roads are in their place files.
 *
 * The main road runs east–west just south of today's village (z 112): a line through the kavala would cut
 * house-west's compound and the provision shop. Today's road is extended south from its end (z 90) to the junction,
 * and north from its end at the legacy area's north edge (z −185) to the north kavala, where the footpaths to the
 * north ferry and up the hill begin: no road of today's village ends at the seam. Today's road through the old
 * village is not on the roads kit, so the ring road round its east side joins the north kavala to the main road for
 * vehicles.
 * Roads are drawn west to east (or north to south), so a bus-stop feature's `left` serves eastbound buses and
 * `right` westbound ones.
 */
/** The main road end to end, west to east: from the map's west edge through Vayalkara and Puthenkavala up the ghat. */
const MAIN_ROAD: readonly Leg[] = [
  'main-west-far',
  'main-west-end',
  'main-paddy-2',
  'main-paddy',
  'main-bridge',
  'main-west-a',
  'main-west-b',
  'main-east',
  'main-east-2',
  'ghat',
].map((road) => ({ road, dir: 1 }));

/**
 * The rice mill's carts' way: out of today's village by the old road north, round the ring road, west along the main
 * road, round the paddy loop past the Vayalkara fields, and back along the main road and the ring road.
 */
const CART_RUN: readonly Leg[] = [
  { road: 'old-road-north', dir: 1 },
  { road: 'ring-road', dir: -1 },
  { road: 'main-east', dir: -1 },
  { road: 'main-west-b', dir: -1 },
  { road: 'main-west-a', dir: -1 },
  { road: 'main-bridge', dir: -1 },
  { road: 'main-paddy', dir: -1 },
  { road: 'paddy-loop-a', dir: 1 },
  { road: 'paddy-loop-b', dir: 1 },
  { road: 'main-paddy-2', dir: 1 },
  { road: 'main-paddy', dir: 1 },
  { road: 'main-bridge', dir: 1 },
  { road: 'main-west-a', dir: 1 },
  { road: 'main-west-b', dir: 1 },
  { road: 'main-east', dir: 1 },
  { road: 'ring-road', dir: 1 },
  { road: 'old-road-north', dir: -1 },
];

export const LINKS: LinksConfig = {
  // Along the main road (a district road: black-topped stones), counted from Puthenkavala junction; name boards
  // where the market village begins; kerbs at its kavala (record art/records/m12-roadside-furniture.md).
  roadside: {
    milestones: [
      {
        id: 'main-road',
        legs: MAIN_ROAD,
        side: 'left',
        class: 'mdr',
        zero: {
          node: 'junction',
          malayalam: 'പുത്തൻകവല',
          english: 'PUTHENKAVALA',
        },
        ends: [
          {
            node: 'paddy-junction',
            malayalam: 'വയൽക്കര',
            english: 'VAYALKARA',
          },
          { node: 'hill-bazaar', malayalam: 'മലയോരം', english: 'MALAYORAM' },
        ],
      },
    ],
    boards: [
      {
        id: 'board-puthenkavala-west',
        road: 'main-west-a',
        at: { x: -355, z: 112 },
        side: 'left',
        toward: 1,
        malayalam: 'പുത്തൻകവല',
        english: 'PUTHENKAVALA',
      },
      {
        id: 'board-puthenkavala-east',
        road: 'main-east-2',
        at: { x: 280, z: 112 },
        side: 'right',
        toward: -1,
        malayalam: 'പുത്തൻകവല',
        english: 'PUTHENKAVALA',
      },
    ],
    kerbs: [{ junction: 'junction' }],
    stops: [
      {
        road: 'main-west-a',
        at: { x: -300, z: 112 },
        side: 'left',
        malayalam: 'പാലം',
        english: 'PALAM',
      },
      {
        road: 'main-west-a',
        at: { x: -300, z: 112 },
        side: 'right',
        malayalam: 'പാലം',
        english: 'PALAM',
      },
      {
        road: 'main-east-2',
        at: { x: 150, z: 112 },
        side: 'left',
        malayalam: 'സബ്സ്റ്റേഷൻ',
        english: 'SUBSTATION',
      },
      {
        road: 'main-east-2',
        at: { x: 150, z: 112 },
        side: 'right',
        malayalam: 'സബ്സ്റ്റേഷൻ',
        english: 'SUBSTATION',
      },
    ],
  },
  // The rice mill's two bullock carts (record art/records/m12-bullock-cart.md): their stand on the old road just north
  // of today's village, by the mill; out to the Vayalkara fields for paddy, back to the godown, every road flat.
  carts: {
    stands: [
      {
        id: 'cart-stand',
        road: 'old-road-north',
        at: 30,
        side: 'left',
        slots: 2,
      },
    ],
    runs: [
      {
        id: 'mill-carts',
        stand: 'cart-stand',
        legs: CART_RUN,
        stops: [
          {
            id: 'field',
            road: 'paddy-loop-a',
            at: { x: -701, z: -60 },
            job: 'load',
            dwell: 1200,
          },
          {
            id: 'godown',
            road: 'old-road-north',
            at: 10,
            job: 'unload',
            dwell: 1200,
          },
        ],
        departures: [7, 8],
      },
    ],
  },
  // The 11 kV trunks out of the substation: west to Vayalkara over the bridge (by the market loop, clear of the
  // bazaar's LT), east up the ghat to Malayoram.
  power: {
    lines: [
      {
        id: 'ht-west',
        kind: 'ht',
        from: 'fd-west',
        side: 'left',
        crossing: 120,
        legs: [
          { road: 'main-east-2', dir: -1, start: { x: 166, z: 112 } },
          { road: 'main-east', dir: -1 },
          { road: 'market-loop', dir: 1 },
          { road: 'main-west-a', dir: -1 },
          { road: 'main-bridge', dir: -1 },
          { road: 'main-paddy', dir: -1, end: { x: -588, z: 112 } },
        ],
      },
      {
        id: 'ht-east',
        kind: 'ht',
        from: 'fd-east',
        side: 'left',
        legs: [
          { road: 'main-east-2', dir: 1, start: { x: 184, z: 112 } },
          { road: 'ghat', dir: 1, end: { x: 690, z: -115 } },
        ],
      },
    ],
  },
  water: [
    {
      id: 'river',
      kind: 'river',
      points: [
        { x: -455, z: -1500 },
        { x: -470, z: -1250 },
        { x: -470, z: -900 },
        { x: -450, z: -780 },
        { x: -430, z: -650 },
        { x: -410, z: -380 },
        { x: -440, z: -100 },
        { x: -415, z: 150 },
        { x: -430, z: 400 },
        { x: -420, z: 550 },
        { x: -400, z: 750 },
        { x: -430, z: 1000 },
        { x: -415, z: 1250 },
        { x: -440, z: 1500 },
      ],
      width: 36,
      depth: 2,
      // Its water falls gently north to south, low in its bed (banks about 2–4 m high): low enough for today's thodu
      // (−2.78 at the seam) to run down into it at z −31.
      surface: [
        { at: 0, level: -1 },
        { at: 6, level: -2.9 },
        { at: 13, level: -3.6 },
      ],
    },
    // Today's thodu carried on west to the river from the legacy area's edge (x −90) at today's level, falling gently
    // to the river's: the water is continuous and runs downhill.
    {
      id: 'thodu-west',
      kind: 'canal',
      points: [
        { x: -90, z: -31 },
        { x: -420, z: -31 },
      ],
      width: 4,
      // Today's thodu's own: 0.35 m of water (WATER.canal: its surface 0.55 m and its bed 0.9 m under the rim).
      depth: 0.35,
    },
    // From the waterfall down to the thodu's east end at the legacy area's edge (x 90), following the land down (over
    // the cliff with the waterfall) and dropping to today's thodu's level by the seam. Shallow: walkers wade it.
    {
      id: 'hill-stream',
      kind: 'stream',
      points: [
        { x: 900, z: -520 },
        { x: 760, z: -380 },
        { x: 600, z: -250 },
        { x: 420, z: -120 },
        { x: 260, z: -60 },
        { x: 90, z: -31 },
      ],
      width: 2.5,
      depth: 0.1,
    },
  ],
  nodes: [
    { id: 'old-road-end', x: 2, z: 90 },
    // Today's road's north end, on the seam: its height there is today's (`landHeightAt`).
    { id: 'old-road-north-end', x: 2, z: -185 },
    { id: 'north-kavala', x: 2, z: -230, name: 'North kavala' },
    {
      id: 'junction',
      x: 2,
      z: 112,
      name: 'Puthenkavala junction',
      major: ['main-west-b', 'main-east'],
    },
    {
      id: 'west-market',
      x: -200,
      z: 112,
      major: ['main-west-a', 'main-west-b'],
    },
    { id: 'bridge-east', x: -370, z: 112 },
    { id: 'bridge-west', x: -470, z: 112 },
    // Where the road south to the estate leaves the main road.
    {
      id: 'south-turn',
      x: 90,
      z: 112,
      major: ['main-east', 'main-east-2'],
    },
    { id: 'ghat-foot', x: 300, z: 112 },
  ],
  roads: [
    {
      id: 'old-road-south',
      name: 'Old road (south end)',
      kind: 'village',
      from: 'old-road-end',
      to: 'junction',
      section: OLD_ROAD,
    },
    {
      id: 'old-road-north',
      name: 'Old road (north end)',
      kind: 'village',
      from: 'old-road-north-end',
      to: 'north-kavala',
      section: OLD_ROAD,
    },
    // Round today's village on its east side, from the main road at the south turn to the north kavala, over the hill
    // stream on a culvert where it still runs shallow: vehicles reach the north from the south on the network itself.
    {
      id: 'ring-road',
      name: 'Ring road',
      kind: 'village',
      from: 'south-turn',
      to: 'north-kavala',
      via: [
        { x: 100, z: 100 },
        { x: 110, z: 80 },
        { x: 124, z: 45 },
        { x: 134, z: 0 },
        { x: 138, z: -40 },
        { x: 138, z: -120 },
        { x: 132, z: -180 },
        { x: 110, z: -228 },
        { x: 70, z: -256 },
        { x: 30, z: -250 },
      ],
      features: [{ kind: 'culvert', s: { x: 138, z: -39 } }],
    },
    {
      id: 'main-bridge',
      name: 'River bridge',
      kind: 'main',
      from: 'bridge-west',
      to: 'bridge-east',
      features: [
        { kind: 'bridge', from: { x: -446, z: 112 }, to: { x: -392, z: 112 } },
      ],
    },
    {
      id: 'main-west-a',
      name: 'Main road',
      kind: 'main',
      from: 'bridge-east',
      to: 'west-market',
      features: [
        { kind: 'bus-stop', s: { x: -300, z: 112 }, side: 'left' },
        { kind: 'bus-stop', s: { x: -300, z: 112 }, side: 'right' },
      ],
    },
    {
      id: 'main-west-b',
      name: 'Main road',
      kind: 'main',
      from: 'west-market',
      to: 'junction',
    },
    {
      id: 'main-east',
      name: 'Main road',
      kind: 'main',
      from: 'junction',
      to: 'south-turn',
    },
    {
      id: 'main-east-2',
      name: 'Main road',
      kind: 'main',
      from: 'south-turn',
      to: 'ghat-foot',
      features: [
        { kind: 'bus-stop', s: { x: 150, z: 112 }, side: 'left' },
        { kind: 'bus-stop', s: { x: 150, z: 112 }, side: 'right' },
      ],
    },
    // Up the hill in three legs and two hairpins (radius 18 m), about 800 m for 48 m: 6 %.
    {
      id: 'ghat',
      name: 'Ghat road',
      kind: 'main',
      from: 'ghat-foot',
      to: 'hill-bazaar',
      via: [
        { x: 309.0, z: 100.3 },
        { x: 318.0, z: 88.6 },
        { x: 327.0, z: 76.9 },
        { x: 336.1, z: 65.2 },
        { x: 345.1, z: 53.5 },
        { x: 354.1, z: 41.8 },
        { x: 363.1, z: 30.1 },
        { x: 372.1, z: 18.4 },
        { x: 381.1, z: 6.7 },
        { x: 390.2, z: -5.0 },
        { x: 399.2, z: -16.7 },
        { x: 408.2, z: -28.4 },
        { x: 417.2, z: -40.1 },
        { x: 426.2, z: -51.8 },
        { x: 435.2, z: -63.5 },
        { x: 444.3, z: -75.2 },
        { x: 453.3, z: -86.9 },
        { x: 462.3, z: -98.6 },
        { x: 471.3, z: -110.3 },
        { x: 477.7, z: -116.0 },
        { x: 486.0, z: -118.0 },
        { x: 494.3, z: -116.0 },
        { x: 500.7, z: -110.3 },
        { x: 506.3, z: -96.7 },
        { x: 512.0, z: -83.0 },
        { x: 517.6, z: -69.4 },
        { x: 523.3, z: -55.7 },
        { x: 528.9, z: -42.1 },
        { x: 534.5, z: -28.5 },
        { x: 540.2, z: -14.8 },
        { x: 545.8, z: -1.2 },
        { x: 551.5, z: 12.5 },
        { x: 557.1, z: 26.1 },
        { x: 562.7, z: 39.7 },
        { x: 568.4, z: 53.4 },
        { x: 574.0, z: 67.0 },
        { x: 579.7, z: 80.7 },
        { x: 585.3, z: 94.3 },
        { x: 591.7, z: 100.0 },
        { x: 600.0, z: 102.0 },
        { x: 608.3, z: 100.0 },
        { x: 614.7, z: 94.3 },
        { x: 620.0, z: 80.9 },
        { x: 625.4, z: 67.5 },
        { x: 630.7, z: 54.1 },
        { x: 636.0, z: 40.7 },
        { x: 641.4, z: 27.3 },
        { x: 646.7, z: 13.9 },
        { x: 652.0, z: 0.5 },
        { x: 657.4, z: -12.9 },
        { x: 662.7, z: -26.2 },
        { x: 668.0, z: -39.6 },
        { x: 673.3, z: -53.0 },
        { x: 678.7, z: -66.4 },
        { x: 684.0, z: -79.8 },
        { x: 689.3, z: -93.2 },
        { x: 694.7, z: -106.6 },
      ],
    },
  ],
  // Ferries cross where the river is about 33 m of water. Each kadavu stands on its bank's top, its steps going down
  // the earth bank (2–3.5 m) to the water.
  kadavus: [
    { id: 'k-north-w', x: -434.5, z: -350, facing: { x: 1, z: 0 } },
    { id: 'k-north-e', x: -392, z: -350, facing: { x: -1, z: 0 } },
    { id: 'k-south-w', x: -447.5, z: 330, facing: { x: 1, z: 0 } },
    { id: 'k-south-e', x: -404.2, z: 330, facing: { x: -1, z: 0 } },
    // Meenkadavu's ferry, where the river runs straight north–south at x −470.
    { id: 'k-fish-w', x: -490.2, z: -1060, facing: { x: 1, z: 0 } },
    { id: 'k-fish-e', x: -449.9, z: -1060, facing: { x: -1, z: 0 } },
  ],
  ferries: [
    { id: 'ferry-north', from: 'k-north-w', to: 'k-north-e' },
    { id: 'ferry-south', from: 'k-south-w', to: 'k-south-e' },
    { id: 'ferry-fish', from: 'k-fish-w', to: 'k-fish-e' },
  ],
  footpaths: [
    // From the north ferry to the north kavala, at the old road's west shoulder.
    {
      id: 'north-ferry-path',
      points: [
        { x: -390.5, z: -350 },
        { x: -250, z: -280 },
        { x: -100, z: -240 },
        { x: -1, z: -230 },
      ],
      width: 1.5,
    },
    // From the north ferry's west kadavu, over the paddy canal on planks, to the toddy lane.
    {
      id: 'north-kadavu-path',
      points: [
        { x: -436, z: -350 },
        { x: -600, z: -345 },
        { x: -690, z: -305 },
      ],
      width: 1.2,
    },
    // From the south ferry's east kadavu up to the market loop.
    {
      id: 'south-ferry-path',
      points: [
        { x: -402.7, z: 330 },
        { x: -300, z: 280 },
        { x: -200, z: 225 },
      ],
      width: 1.5,
    },
    // From the south ferry's west kadavu over the south canal to the main road by the church.
    {
      id: 'south-kadavu-path',
      points: [
        { x: -449, z: 330 },
        { x: -480, z: 245 },
        { x: -520, z: 130 },
      ],
      width: 1.2,
    },
    // The short way up the hill from the north kavala, at the old road's east shoulder, to Malayoram's bazaar.
    {
      id: 'hill-shortcut',
      points: [
        { x: 5, z: -230 },
        { x: 300, z: -205 },
        { x: 600, z: -175 },
        { x: 690, z: -135 },
      ],
      width: 1.2,
    },
    // From Meenkadavu's ferry on the east bank, across the north of the map and up the rise to Kunnambalam.
    {
      id: 'north-path',
      points: [
        { x: -448.4, z: -1060 },
        { x: -300, z: -1000 },
        { x: 0, z: -950 },
        { x: 300, z: -920 },
        { x: 600, z: -880 },
        { x: 900, z: -830 },
        { x: 966, z: -800 },
      ],
      width: 1.5,
    },
    // From Meenkadavu's ferry south to the north ferry's path to the market.
    {
      id: 'east-bank-path',
      points: [
        { x: -400, z: -950 },
        { x: -330, z: -700 },
        { x: -260, z: -480 },
        { x: -250, z: -280 },
      ],
      width: 1.2,
    },
    // From the estate's drive up the rise to Chenkalpara.
    {
      id: 'estate-quarry-path',
      points: [
        { x: 178, z: 958 },
        { x: 450, z: 935 },
        { x: 750, z: 905 },
        { x: 1000, z: 880 },
        { x: 1286, z: 868 },
      ],
      width: 1.2,
    },
  ],
};
