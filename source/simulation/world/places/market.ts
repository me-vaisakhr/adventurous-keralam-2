import {
  CHAYAKADA,
  HOUSE_MIDDLE,
  HOUSE_POOR,
  HOUSE_UPPER,
  PALACHARAKKU_KADA,
  RATION_SHOP,
  WEST_SHOPS,
} from '../../buildings/index.js';
import { kitBuilding } from '../../kit-village.js';
import { LAND_EXTENT } from '../../land.js';
import { doorwaysOf } from '../doors.js';
import type { PowerConfig } from '../power/config.js';
import type { BotSpot, PlaceConfig, SpotKind } from '../types.js';
import { vary } from '../vary.js';

/**
 * Puthenkavala, the junction and market village: today's village (village.ts, kit-village.ts) kept where it is as
 * the legacy core, and new plots along the main road and the market loop south of it.
 */

/** A spot `out` m (1.5 by default) out of the front door of one of today's kit buildings. */
function atDoor(
  id: string,
  kind: SpotKind,
  capacity: number,
  out = 1.5,
): BotSpot {
  const building = kitBuilding(id);
  const door = building ? doorwaysOf(building)[0] : undefined;
  if (!door) throw new Error(`world: no kit building ${id} with a door`);
  return {
    id: `${kind}-${id}`,
    kind,
    x: door.x + door.nx * out,
    z: door.z + door.nz * out,
    capacity,
  };
}

/**
 * Puthenkavala's grid (record art/records/m12-power-network.md): the 33/11 kV substation east of the market by the
 * main road, its three 11 kV feeders (the market's keeps seed 1980: today's chayakada and PowerService unchanged),
 * the market's 100 kVA DP by the junction at today's village's edge, and LT both sides of the bazaar.
 */
const MARKET_POWER: PowerConfig = {
  substations: [
    {
      id: 'ss-puthenkavala',
      name: 'Puthenkavala 33/11 kV substation',
      x: 175,
      z: 76,
      turns: 0,
      road: 'main-east-2',
    },
  ],
  feeders: [
    {
      id: 'fd-west',
      name: 'Vayalkara feeder',
      substation: 'ss-puthenkavala',
      seed: 1981,
    },
    {
      id: 'fd-market',
      name: 'Puthenkavala feeder',
      substation: 'ss-puthenkavala',
      seed: 1980,
    },
    {
      id: 'fd-east',
      name: 'Malayoram feeder',
      substation: 'ss-puthenkavala',
      seed: 1982,
    },
  ],
  transformers: [
    {
      id: 'tr-market',
      name: 'Puthenkavala DP',
      x: 40,
      z: 101,
      turns: 0,
      kva: 100,
      feeder: 'fd-market',
    },
  ],
  lines: [
    {
      id: 'ht-market',
      kind: 'ht',
      from: 'fd-market',
      side: 'right',
      legs: [
        { road: 'main-east-2', dir: -1, start: { x: 172, z: 112 } },
        { road: 'main-east', dir: -1, end: { x: 48, z: 112 } },
      ],
    },
    {
      id: 'lt-market-north',
      kind: 'lt',
      from: 'tr-market',
      side: 'right',
      legs: [
        { road: 'main-east', dir: -1, start: { x: 34, z: 112 } },
        { road: 'main-west-b', dir: -1, end: { x: -165, z: 112 } },
      ],
    },
    {
      id: 'lt-market-south',
      kind: 'lt',
      from: 'lt-market-north',
      side: 'left',
      legs: [
        {
          road: 'main-west-b',
          dir: -1,
          start: { x: -95, z: 112 },
          end: { x: -165, z: 112 },
        },
      ],
    },
  ],
};

export const MARKET: PlaceConfig = {
  id: 'market',
  name: 'Puthenkavala',
  bounds: { minX: -400, maxX: 250, minZ: -650, maxZ: 550 },
  spawn: { x: -13, z: 10 },
  legacy: LAND_EXTENT,
  nodes: [],
  roads: [
    {
      id: 'market-loop',
      name: 'Market loop',
      kind: 'village',
      from: 'junction',
      to: 'west-market',
      via: [
        { x: -50, z: 180 },
        { x: -130, z: 195 },
      ],
      features: [{ kind: 'bus-stop', s: { x: -90, z: 192 }, side: 'left' }],
    },
  ],
  plots: [
    {
      id: 'mk-house-1',
      building: {
        ...vary(HOUSE_MIDDLE, 'mk-house-1', {
          colour: 0xe9e2cf,
          age: 0.45,
          trim: 0x2f5d50,
        }),
        // A low table in the front room, before the door.
        fixtures: [
          ...(HOUSE_MIDDLE.fixtures ?? []),
          { kind: 'low-table', x: 1.6, z: 1.2, facing: 'front' },
        ],
      },
      x: -335,
      z: 99,
      turns: 0,
      frontage: 'main-west-a',
      residents: 5,
    },
    {
      id: 'mk-house-2',
      building: vary(HOUSE_POOR, 'mk-house-2', { age: 0.6 }),
      x: -272,
      z: 102,
      turns: 0,
      frontage: 'main-west-a',
      residents: 3,
    },
    {
      id: 'mk-house-3',
      building: vary(HOUSE_MIDDLE, 'mk-house-3', {
        colour: 0xd9c9a3,
        age: 0.55,
        trim: 0x6b3b2a,
      }),
      x: -235,
      z: 99,
      turns: 0,
      frontage: 'main-west-a',
      residents: 4,
    },
    {
      id: 'mk-shops',
      building: vary(WEST_SHOPS, 'mk-shops', { age: 0.5 }),
      x: -140,
      z: 99,
      turns: 0,
      frontage: 'main-west-b',
    },
    {
      id: 'mk-chayakada',
      building: vary(CHAYAKADA, 'mk-chayakada', { age: 0.6 }),
      x: -150,
      z: 125,
      turns: 2,
      frontage: 'main-west-b',
    },
    {
      id: 'mk-provision',
      building: vary(PALACHARAKKU_KADA, 'mk-provision', { age: 0.4 }),
      x: -120,
      z: 124,
      turns: 2,
      frontage: 'main-west-b',
    },
    // The post office (P&T): a counter room on the main road, the ration shop's plan with its own red board.
    {
      id: 'mk-post-office',
      building: {
        ...vary(RATION_SHOP, 'mk-post-office', { age: 0.5 }),
        name: 'Post office',
        sign: {
          malayalam: 'തപാൽ ആപ്പീസ്',
          english: 'POST OFFICE  PUTHENKAVALA',
          ground: 0xb71c1c,
          ink: 0xffffff,
        },
      },
      x: -100,
      z: 125,
      turns: 2,
      frontage: 'main-west-b',
    },
    {
      id: 'mk-house-4',
      building: vary(HOUSE_UPPER, 'mk-house-4', {
        colour: 0xf0d9b5,
        age: 0.35,
        trim: 0x3c5a7a,
      }),
      x: -120,
      z: 214,
      turns: 2,
      frontage: 'market-loop',
      residents: 5,
    },
    {
      id: 'mk-house-5',
      building: vary(HOUSE_POOR, 'mk-house-5', { age: 0.7 }),
      x: 125,
      z: 102,
      turns: 0,
      frontage: 'main-east-2',
      residents: 3,
    },
    {
      id: 'mk-house-6',
      building: vary(HOUSE_MIDDLE, 'mk-house-6', {
        colour: 0xe3d3b8,
        age: 0.5,
        trim: 0x8a2f2f,
      }),
      x: 205,
      z: 125,
      turns: 2,
      frontage: 'main-east-2',
      residents: 4,
    },
  ],
  props: [
    { id: 'mk-well-1', kind: 'well', x: -322, z: 90 },
    { id: 'mk-well-3', kind: 'well', x: -222, z: 90 },
    { id: 'mk-well-4', kind: 'well', x: -100, z: 225 },
    { id: 'mk-well-6', kind: 'well', x: 220, z: 135 },
  ],
  spots: [
    // Today's village, at the doors of its kit buildings and on its open ground.
    { id: 'tea-kavala', kind: 'tea', x: -13, z: 10, capacity: 8 },
    // Round the aalthara's thara, on the ground north of its wall: they sit on its rim (client bot-crowd.ts).
    { id: 'aalthara-kavala', kind: 'aalthara', x: -15, z: 14, capacity: 6 },
    // The temple's front steps fill the first metres out of its door.
    atDoor('temple', 'worship', 10, 3),
    atDoor('school', 'school', 25),
    { id: 'play-school-yard', kind: 'play', x: 25, z: -60, capacity: 20 },
    atDoor('provision-shop', 'shop', 3),
    atDoor('ration-shop', 'shop', 4),
    atDoor('barber-shop', 'shop', 2),
    atDoor('east-shops', 'shop', 6),
    atDoor('west-shops', 'shop', 6),
    atDoor('rice-mill', 'work', 6),
    atDoor('tile-factory', 'work', 8),
    atDoor('coir-shed', 'work', 4),
    atDoor('cashew-factory', 'work', 6),
    atDoor('godown', 'work', 3),
    atDoor('health-centre', 'work', 2),
    atDoor('police-station', 'work', 2),
    atDoor('toddy-shop', 'toddy', 6),
    atDoor('cinema', 'cinema', 20),
    atDoor('vayanashala', 'aalthara', 6),
    atDoor('party-office', 'aalthara', 4),
    atDoor('bus-stand', 'wander', 10),
    // Today's houses: their gates.
    { ...atDoor('house-west', 'home', 5), id: 'home-house-west' },
    { id: 'home-house-south-west', kind: 'home', x: -21, z: 21.5, capacity: 4 },
    { ...atDoor('house-south-east', 'home', 5), id: 'home-house-south-east' },
    { id: 'home-house-east', kind: 'home', x: 44, z: 15.5, capacity: 4 },
    { ...atDoor('house-north', 'home', 4), id: 'home-house-north' },
    { id: 'home-house-north-west', kind: 'home', x: -40, z: -38, capacity: 4 },
    // New ground.
    { id: 'tea-mk-chayakada', kind: 'tea', x: -150, z: 117, capacity: 6 },
    { id: 'shop-mk-shops', kind: 'shop', x: -140, z: 107, capacity: 6 },
    { id: 'shop-mk-post-office', kind: 'shop', x: -98, z: 117, capacity: 3 },
    { id: 'wander-east-bank', kind: 'wander', x: -385, z: -120, capacity: 4 },
  ],
  // Puthenkavala's bus stand (R1's and R2's home): today's stand building is in the old village, off the roads kit,
  // so its buses wait on the main road's north verge just west of the junction where today's road comes out, facing
  // east, the way they leave; clear of the junction's patch by 25 m. Five bays: R1's three buses and R2's two.
  busStands: [
    { id: 'puthenkavala', road: 'main-west-b', s: 160, side: 'left', bays: 5 },
  ],
  parking: [
    {
      id: 'taxi-1',
      vehicle: 'ambassador',
      at: { stand: 'main-east', s: { x: 30, z: 112 }, slot: 0, side: 'right' },
    },
    {
      id: 'taxi-2',
      vehicle: 'ambassador',
      at: { stand: 'main-east', s: { x: 30, z: 112 }, slot: 1, side: 'right' },
    },
    {
      id: 'mk-lorry',
      vehicle: 'lorry',
      at: { plot: 'mk-shops', yard: 'back' },
    },
    {
      id: 'auto-1',
      vehicle: 'autorickshaw',
      at: { stand: 'old-road-south', s: 15, slot: 0 },
    },
    {
      id: 'auto-2',
      vehicle: 'autorickshaw',
      at: { stand: 'old-road-south', s: 15, slot: 1 },
    },
    {
      id: 'auto-3',
      vehicle: 'autorickshaw',
      at: { stand: 'old-road-south', s: 15, slot: 2 },
    },
    {
      id: 'auto-4',
      vehicle: 'autorickshaw',
      at: { stand: 'old-road-south', s: 15, slot: 3 },
    },
    {
      id: 'mk-car',
      vehicle: 'ambassador',
      at: { plot: 'mk-house-1', porch: true, side: 'left' },
    },
    {
      id: 'mk-scooter-1',
      vehicle: 'scooter',
      at: { plot: 'mk-house-3', side: 'front' },
    },
    {
      id: 'mk-scooter-2',
      vehicle: 'scooter',
      at: { plot: 'mk-house-4', side: 'front' },
    },
    {
      id: 'mk-scooter-3',
      vehicle: 'scooter',
      at: { plot: 'mk-house-6', side: 'front' },
    },
    {
      id: 'mk-bullet-1',
      vehicle: 'motorcycle',
      at: { plot: 'mk-house-3', side: 'right' },
    },
    {
      id: 'mk-bullet-2',
      vehicle: 'motorcycle',
      at: { plot: 'mk-house-5', side: 'right' },
    },
    {
      id: 'mk-cycle-1',
      vehicle: 'bicycle',
      at: { plot: 'mk-house-2', side: 'right', lean: true },
    },
    {
      id: 'mk-cycle-2',
      vehicle: 'bicycle',
      at: { plot: 'mk-chayakada', side: 'left', lean: true },
    },
    {
      id: 'mk-cycle-3',
      vehicle: 'bicycle',
      at: { plot: 'mk-chayakada', side: 'right', lean: true },
    },
    {
      id: 'mk-cycle-4',
      vehicle: 'bicycle',
      at: { plot: 'mk-provision', side: 'left', lean: true },
    },
  ],
  animals: [
    { id: 'mk-hens-1', animal: 'hen', x: -329, z: 104, count: 3, range: 12 },
    {
      id: 'mk-rooster-1',
      animal: 'rooster',
      x: -329,
      z: 104,
      count: 1,
      range: 12,
    },
    { id: 'mk-hens-2', animal: 'hen', x: -229, z: 104, count: 2, range: 12 },
    { id: 'mk-hens-3', animal: 'hen', x: -114, z: 209, count: 3, range: 12 },
    {
      id: 'mk-rooster-3',
      animal: 'rooster',
      x: -114,
      z: 209,
      count: 1,
      range: 12,
    },
    { id: 'mk-hens-4', animal: 'hen', x: 211, z: 120, count: 2, range: 12 },
    { id: 'mk-dogs', animal: 'dog', x: -13, z: 14, count: 2, range: 60 },
    { id: 'mk-dog-3', animal: 'dog', x: -335, z: 108, count: 1, range: 40 },
    { id: 'mk-dog-4', animal: 'dog', x: 205, z: 117, count: 1, range: 40 },
    { id: 'mk-cat-1', animal: 'cat', x: -229, z: 104, count: 1, range: 15 },
    { id: 'mk-cat-2', animal: 'cat', x: -335, z: 108, count: 1, range: 15 },
    { id: 'mk-cat-3', animal: 'cat', x: -120, z: 205, count: 1, range: 15 },
    { id: 'mk-cows', animal: 'cow', x: -60, z: 64, count: 2, range: 30 },
  ],
  roadside: {
    letterBoxes: [
      {
        id: 'box-post-office',
        kind: 'pillar',
        at: { road: 'main-west-b', at: { x: -95, z: 112 }, side: 'right' },
      },
    ],
    stops: [
      {
        road: 'market-loop',
        at: { x: -90, z: 192 },
        side: 'left',
        malayalam: 'ചന്ത',
        english: 'CHANTHA',
      },
    ],
  },
  power: MARKET_POWER,
  greenery: [
    {
      id: 'mk-west-gardens',
      area: { minX: -365, maxX: -205, minZ: 60, maxZ: 96 },
      kinds: [
        { kind: 'coconut-palm', share: 0.6 },
        { kind: 'mango', share: 0.15 },
        { kind: 'jackfruit', share: 0.1 },
        { kind: 'plantain', share: 0.15 },
      ],
      spacing: 8,
      seed: 101,
    },
    {
      id: 'mk-loop-gardens',
      area: { minX: -195, maxX: -20, minZ: 140, maxZ: 250 },
      kinds: [
        { kind: 'coconut-palm', share: 0.6 },
        { kind: 'mango', share: 0.2 },
        { kind: 'plantain', share: 0.2 },
      ],
      spacing: 8,
      seed: 102,
    },
    {
      id: 'mk-east-gardens',
      area: { minX: 100, maxX: 245, minZ: 130, maxZ: 200 },
      kinds: [
        { kind: 'coconut-palm', share: 0.7 },
        { kind: 'jackfruit', share: 0.15 },
        { kind: 'plantain', share: 0.15 },
      ],
      spacing: 8,
      seed: 103,
    },
    {
      id: 'mk-hedges',
      area: { minX: -130, maxX: -100, minZ: 228, maxZ: 234 },
      kinds: [
        { kind: 'croton', share: 0.4 },
        { kind: 'chembarathi', share: 0.3 },
        { kind: 'thechi', share: 0.3 },
      ],
      spacing: 2.5,
      seed: 104,
    },
    {
      id: 'mk-east-bank',
      area: { minX: -398, maxX: -365, minZ: -600, maxZ: 500 },
      kinds: [
        { kind: 'coconut-palm', share: 0.7 },
        { kind: 'arecanut', share: 0.3 },
      ],
      spacing: 7,
      seed: 105,
    },
  ],
};
