import {
  BARBER_SHOP,
  CASHEW_FACTORY,
  CHAYAKADA,
  MOSQUE,
  PALACHARAKKU_KADA,
  PARTY_OFFICE,
  SCHOOL_WING,
} from '../../buildings/index.js';
import type { PowerConfig } from '../power/config.js';
import type { PlaceConfig } from '../types.js';
import { vary } from '../vary.js';
import { house } from './helpers.js';

/**
 * Malayoram, the hill village at the top of the ghat: its bazaar on a small loop, a spur road south along the hill
 * with the mosque, the cashew factory and the school, a lane east to the upper houses, arecanut plantations, the
 * stream and the waterfall up the jeep trail. The land rises eastward (world.ts): about 50 m at the bazaar, 70 m on
 * the plateau east of x 950, where arecanut and coconut gardens run on to the map's edge. Its one main place of
 * worship is the mosque. The spur road's end is a junction: the quarry road leaves it east, a lane south-west.
 */

/** Malayoram's grid: a 63 kVA DP on the bazaar island, LT both sides of the spur, along the school lane and round the ring; 11 kV branches over the hill to Kunnambalam and across the slope to Chenkalpara. */
const HILL_POWER: PowerConfig = {
  transformers: [
    {
      id: 'tr-malayoram',
      name: 'Malayoram DP',
      x: 732,
      z: -102,
      turns: 0,
      kva: 63,
      feeder: 'fd-east',
    },
  ],
  lines: [
    {
      id: 'lt-bazaar',
      kind: 'lt',
      from: 'tr-malayoram',
      side: 'right',
      legs: [{ road: 'bazaar-b', dir: 1, start: 30, end: 85 }],
    },
    {
      id: 'lt-hill-west',
      kind: 'lt',
      from: 'tr-malayoram',
      side: 'right',
      legs: [{ road: 'hill-spur', dir: 1, start: 14, end: 240 }],
    },
    {
      id: 'lt-hill-east',
      kind: 'lt',
      from: 'tr-malayoram',
      side: 'left',
      legs: [{ road: 'hill-spur', dir: 1, start: 14, end: 112 }],
    },
    {
      // Past the houses built close to the road, a stub tapped across from the west line to the cashew factory's end.
      id: 'lt-cashew',
      kind: 'lt',
      from: 'lt-hill-west',
      side: 'left',
      legs: [{ road: 'hill-spur', dir: 1, start: 236, end: 250 }],
    },
    {
      id: 'lt-hill-school',
      kind: 'lt',
      from: 'tr-malayoram',
      side: 'left',
      legs: [{ road: 'hill-lane', dir: 1, start: 14, end: 170 }],
    },
    {
      // Over the hill from the bazaar to Kunnambalam's road.
      id: 'ht-temple',
      kind: 'ht',
      from: 'ht-east',
      side: 'left',
      legs: [
        {
          points: [
            { x: 712, z: -112 },
            { x: 735, z: -140 },
            { x: 1073, z: -335 },
          ],
        },
        { road: 'temple-road', dir: 1, start: { x: 1081, z: -335 }, end: 750 },
      ],
    },
    {
      // From the ghat's bend across the slope, south of the bazaar's LT, to the quarry road.
      id: 'ht-quarry',
      kind: 'ht',
      from: 'ht-east',
      side: 'right',
      legs: [
        {
          points: [
            { x: 608, z: 92 },
            { x: 815, z: 214 },
          ],
        },
        { road: 'quarry-link', dir: 1, start: 14 },
        { road: 'quarry-road', dir: 1, end: 830 },
      ],
    },
  ],
};

export const HILL: PlaceConfig = {
  id: 'hill',
  name: 'Malayoram',
  bounds: { minX: 250, maxX: 2000, minZ: -650, maxZ: 550 },
  spawn: { x: 735, z: -118 },
  hills: [
    { x: 820, z: -300, radius: 160, height: 18 },
    { x: 620, z: 300, radius: 150, height: 12 },
    { x: 900, z: 300, radius: 140, height: 15 },
    { x: 930, z: -560, radius: 120, height: 22 },
  ],
  // The waterfall's drop: its lip 2.6 m north-east of the waterfall prop, facing south-west down the stream, so the
  // prop stands at the foot of a 6 m fall.
  cliffs: [
    {
      x: 901.84,
      z: -521.84,
      facing: { x: -Math.SQRT1_2, z: Math.SQRT1_2 },
      width: 12,
      depth: 7,
      drop: 6,
    },
  ],
  nodes: [
    { id: 'hill-bazaar', x: 700, z: -120, name: 'Malayoram bazaar' },
    { id: 'bazaar-ring', x: 760, z: -115 },
    { id: 'spur-end', x: 830, z: 200 },
    { id: 'jeep-top', x: 870, z: -470 },
    { id: 'lane-end', x: 925, z: -110 },
    { id: 'spur-lane-end', x: 768, z: 350 },
  ],
  roads: [
    {
      id: 'bazaar-a',
      name: 'Bazaar road',
      kind: 'village',
      from: 'hill-bazaar',
      to: 'bazaar-ring',
      via: [
        { x: 715, z: -150 },
        { x: 748, z: -145 },
      ],
      // Both sides: R1 runs out and back through the bazaar on this half of the ring (plan B2).
      features: [
        { kind: 'bus-stop', s: { x: 732, z: -152 }, side: 'left' },
        { kind: 'bus-stop', s: { x: 732, z: -152 }, side: 'right' },
      ],
    },
    {
      id: 'bazaar-b',
      name: 'Bazaar road',
      kind: 'village',
      from: 'bazaar-ring',
      to: 'hill-bazaar',
      via: [
        { x: 745, z: -88 },
        { x: 712, z: -95 },
      ],
      // The way down: R1 would otherwise run over 1.2 km from the quarry road to the market.
      features: [{ kind: 'bus-stop', s: 50, side: 'left' }],
    },
    {
      id: 'hill-spur',
      name: 'Spur road',
      kind: 'village',
      from: 'bazaar-ring',
      to: 'spur-end',
      via: [
        { x: 785, z: -40 },
        { x: 800, z: 60 },
      ],
    },
    {
      id: 'hill-lane',
      name: 'Upper lane',
      kind: 'laterite',
      from: 'bazaar-ring',
      to: 'lane-end',
      via: [{ x: 840, z: -110 }],
    },
    // Down from the spur road's end into the hollow between the two south hills.
    {
      id: 'spur-lane',
      name: 'Hollow lane',
      kind: 'laterite',
      from: 'spur-end',
      to: 'spur-lane-end',
      via: [
        { x: 800, z: 235 },
        { x: 772, z: 280 },
      ],
    },
    {
      id: 'jeep-trail',
      name: 'Jeep trail',
      kind: 'mud',
      jeepOnly: true,
      from: 'bazaar-ring',
      to: 'jeep-top',
      via: [
        { x: 800, z: -250 },
        { x: 850, z: -380 },
      ],
    },
  ],
  plots: [
    // The spur road's west side (fronts east, +x).
    {
      id: 'hl-chayakada',
      building: vary(CHAYAKADA, 'hl-chayakada', { age: 0.55 }),
      x: 773,
      z: -40,
      turns: 1,
      frontage: 'hill-spur',
    },
    {
      id: 'hl-provision',
      building: vary(PALACHARAKKU_KADA, 'hl-provision', { age: 0.45 }),
      x: 780,
      z: -15,
      turns: 1,
      frontage: 'hill-spur',
    },
    {
      id: 'hl-barber',
      building: vary(BARBER_SHOP, 'hl-barber', { age: 0.5 }),
      x: 784,
      z: 5,
      turns: 1,
      frontage: 'hill-spur',
    },
    house('hl-house-1', 'middle', 785, 40, 1, 'hill-spur', 3, {
      colour: 0xe8dcc0,
      age: 0.45,
      trim: 0x2f5d50,
    }),
    house('hl-house-2', 'poor', 795, 75, 1, 'hill-spur', 2, { age: 0.6 }),
    house('hl-house-3', 'middle', 798, 110, 1, 'hill-spur', 2, {
      colour: 0xd9c9a3,
      age: 0.5,
      trim: 0x6b3b2a,
    }),
    house('hl-house-4', 'poor', 810, 145, 1, 'hill-spur', 2, { age: 0.7 }),
    {
      id: 'hl-school',
      building: vary(SCHOOL_WING, 'hl-school', { age: 0.5 }),
      x: 915,
      z: -127,
      turns: 0,
      frontage: 'hill-lane',
    },
    // The spur road's east side (fronts west, −x).
    {
      id: 'hl-mosque',
      building: vary(MOSQUE, 'hl-mosque', { age: 0.4 }),
      x: 796,
      z: -60,
      turns: 3,
      frontage: 'hill-spur',
    },
    {
      id: 'hl-party',
      building: vary(PARTY_OFFICE, 'hl-party', { age: 0.55 }),
      x: 797,
      z: -22,
      turns: 3,
      frontage: 'hill-spur',
    },
    house('hl-house-5', 'upper', 804, 15, 3, 'hill-spur', 3, {
      colour: 0xf0d9b5,
      age: 0.35,
      trim: 0x3c5a7a,
    }),
    house('hl-house-6', 'middle', 810, 55, 3, 'hill-spur', 2, {
      colour: 0xe3d3b8,
      age: 0.5,
      trim: 0x8a2f2f,
    }),
    {
      id: 'hl-cashew',
      building: vary(CASHEW_FACTORY, 'hl-cashew', { age: 0.6 }),
      x: 818,
      z: 100,
      turns: 3,
      frontage: 'hill-spur',
    },
    house('hl-house-7', 'poor', 824, 140, 3, 'hill-spur', 2, { age: 0.65 }),
    // Below the bazaar along the ghat's last leg.
    house('hl-house-8', 'middle', 620, 40, 1, 'ghat', 2, {
      colour: 0xeadfc6,
      age: 0.5,
      trim: 0x2f5d50,
    }),
    house('hl-house-9', 'poor', 641, 0, 1, 'ghat', 2, { age: 0.7 }),
    house('hl-house-10', 'poor', 656, 20, 3, 'ghat', 2, { age: 0.6 }),
    house('hl-house-11', 'middle', 681, -30, 3, 'ghat', 2, {
      colour: 0xdccaa2,
      age: 0.55,
      trim: 0x6b3b2a,
    }),
    // The upper lane.
    house('hl-house-12', 'middle', 840, -98, 2, 'hill-lane', 2, {
      colour: 0xe0d2b0,
      age: 0.45,
      trim: 0x8a2f2f,
    }),
    house('hl-house-13', 'poor', 875, -121, 0, 'hill-lane', 2, { age: 0.6 }),
    house('hl-house-14', 'upper', 905, -96, 2, 'hill-lane', 2, {
      colour: 0xf1e2bd,
      age: 0.3,
      trim: 0x3c5a7a,
    }),
    // The hollow lane (fronts east, +x).
    house('hl-house-15', 'poor', 752, 290, 1, 'spur-lane', 1, { age: 0.7 }),
    house('hl-house-16', 'middle', 754, 335, 1, 'spur-lane', 2, {
      colour: 0xe6d8bc,
      age: 0.5,
      trim: 0x6b3b2a,
    }),
  ],
  props: [
    { id: 'waterfall', kind: 'waterfall', x: 900, z: -520 },
    { id: 'hl-spring', kind: 'spring', x: 806, z: -78 },
    { id: 'hl-well-1', kind: 'well', x: 772, z: 30 },
    { id: 'hl-well-5', kind: 'well', x: 818, z: 28 },
    { id: 'hl-well-8', kind: 'well', x: 605, z: 50 },
    { id: 'hl-well-12', kind: 'well', x: 852, z: -88 },
    { id: 'hl-well-15', kind: 'well', x: 744, z: 300 },
  ],
  spots: [
    { id: 'tea-hl-chayakada', kind: 'tea', x: 782, z: -46, capacity: 6 },
    { id: 'shop-hl-provision', kind: 'shop', x: 785, z: -9, capacity: 3 },
    { id: 'shop-hl-barber', kind: 'shop', x: 788, z: 10, capacity: 2 },
    { id: 'worship-hl-mosque', kind: 'worship', x: 784, z: -70, capacity: 12 },
    { id: 'aalthara-hl-party', kind: 'aalthara', x: 789, z: -28, capacity: 4 },
    { id: 'work-hl-cashew', kind: 'work', x: 808, z: 112, capacity: 6 },
    { id: 'work-areca-north', kind: 'work', x: 900, z: -200, capacity: 3 },
    { id: 'work-areca-south', kind: 'work', x: 630, z: 300, capacity: 3 },
    { id: 'work-areca-east', kind: 'work', x: 930, z: 80, capacity: 3 },
    { id: 'school-hl-school', kind: 'school', x: 915, z: -116, capacity: 25 },
    { id: 'play-hl-school-yard', kind: 'play', x: 945, z: -100, capacity: 15 },
    { id: 'wander-waterfall', kind: 'wander', x: 885, z: -500, capacity: 6 },
    { id: 'wander-stream', kind: 'wander', x: 600, z: -262, capacity: 4 },
    { id: 'work-areca-plateau', kind: 'work', x: 1400, z: -350, capacity: 4 },
    { id: 'work-palms-plateau', kind: 'work', x: 1500, z: 250, capacity: 3 },
  ],
  parking: [
    {
      id: 'hl-jeep',
      vehicle: 'jeep',
      at: { stand: 'bazaar-b', s: 45, slot: 0 },
    },
    {
      id: 'hl-lorry',
      vehicle: 'lorry',
      at: { plot: 'hl-cashew', yard: 'back' },
    },
    {
      id: 'hl-bullet',
      vehicle: 'motorcycle',
      at: { plot: 'hl-house-5', side: 'right' },
    },
    {
      id: 'hl-cycle-1',
      vehicle: 'bicycle',
      at: { plot: 'hl-chayakada', side: 'right', lean: true },
    },
    {
      id: 'hl-cycle-2',
      vehicle: 'bicycle',
      at: { plot: 'hl-school', side: 'right', lean: true },
    },
  ],
  animals: [
    { id: 'hl-hens-1', animal: 'hen', x: 796, z: 40, count: 2, range: 12 },
    {
      id: 'hl-rooster-1',
      animal: 'rooster',
      x: 796,
      z: 40,
      count: 1,
      range: 12,
    },
    { id: 'hl-hens-12', animal: 'hen', x: 846, z: -103, count: 3, range: 12 },
    { id: 'hl-dog-1', animal: 'dog', x: 805, z: 15, count: 1, range: 60 },
    { id: 'hl-dog-2', animal: 'dog', x: 640, z: 10, count: 1, range: 40 },
    { id: 'hl-cat', animal: 'cat', x: 805, z: 15, count: 1, range: 15 },
    { id: 'hl-cow', animal: 'cow', x: 660, z: 60, count: 1, range: 30 },
    {
      id: 'hl-goats-north',
      animal: 'goat',
      x: 880,
      z: -180,
      count: 4,
      range: 60,
    },
    {
      id: 'hl-goats-south',
      animal: 'goat',
      x: 640,
      z: 230,
      count: 4,
      range: 60,
    },
    { id: 'hl-hens-15', animal: 'hen', x: 761, z: 291, count: 2, range: 12 },
  ],
  roadside: {
    boards: [
      {
        id: 'board-malayoram',
        road: 'ghat',
        at: 770,
        side: 'left',
        toward: 1,
        malayalam: 'മലയോരം',
        english: 'MALAYORAM',
      },
    ],
    letterBoxes: [
      {
        id: 'box-malayoram',
        kind: 'post',
        at: { road: 'hill-spur', at: { x: 779, z: -28 }, side: 'right' },
      },
    ],
    stops: [
      {
        road: 'bazaar-a',
        at: { x: 732, z: -152 },
        side: 'left',
        malayalam: 'മലയോരം',
        english: 'MALAYORAM',
      },
      {
        road: 'bazaar-a',
        at: { x: 732, z: -152 },
        side: 'right',
        malayalam: 'മലയോരം',
        english: 'MALAYORAM',
      },
      {
        road: 'bazaar-b',
        at: 50,
        side: 'left',
        malayalam: 'മലയോരം',
        english: 'MALAYORAM',
      },
    ],
  },
  power: HILL_POWER,
  greenery: [
    {
      id: 'hl-areca-north',
      area: { minX: 860, maxX: 990, minZ: -260, maxZ: -150 },
      kinds: [
        { kind: 'arecanut', share: 0.9 },
        { kind: 'plantain', share: 0.1 },
      ],
      spacing: 3.5,
      seed: 301,
    },
    {
      id: 'hl-areca-south',
      area: { minX: 560, maxX: 700, minZ: 240, maxZ: 370 },
      kinds: [
        { kind: 'arecanut', share: 0.9 },
        { kind: 'plantain', share: 0.1 },
      ],
      spacing: 3.5,
      seed: 302,
    },
    {
      id: 'hl-areca-east',
      area: { minX: 880, maxX: 990, minZ: 0, maxZ: 160 },
      kinds: [
        { kind: 'arecanut', share: 0.9 },
        { kind: 'plantain', share: 0.1 },
      ],
      spacing: 3.5,
      seed: 303,
    },
    {
      id: 'hl-spur-gardens',
      area: { minX: 755, maxX: 845, minZ: -100, maxZ: 190 },
      kinds: [
        { kind: 'jackfruit', share: 0.35 },
        { kind: 'mango', share: 0.25 },
        { kind: 'coconut-palm', share: 0.2 },
        { kind: 'plantain', share: 0.2 },
      ],
      spacing: 8,
      seed: 304,
    },
    {
      id: 'hl-ghat-gardens',
      area: { minX: 600, maxX: 690, minZ: -60, maxZ: 60 },
      kinds: [
        { kind: 'jackfruit', share: 0.4 },
        { kind: 'mango', share: 0.3 },
        { kind: 'coconut-palm', share: 0.3 },
      ],
      spacing: 8,
      seed: 305,
    },
    {
      id: 'hl-lane-gardens',
      area: { minX: 830, maxX: 930, minZ: -140, maxZ: -80 },
      kinds: [
        { kind: 'jackfruit', share: 0.4 },
        { kind: 'mango', share: 0.3 },
        { kind: 'plantain', share: 0.3 },
      ],
      spacing: 8,
      seed: 306,
    },
    {
      id: 'hl-ferns-waterfall',
      area: { minX: 880, maxX: 925, minZ: -545, maxZ: -495 },
      kinds: [{ kind: 'fern', share: 1 }],
      spacing: 3,
      seed: 307,
    },
    {
      id: 'hl-ferns-stream',
      area: { minX: 585, maxX: 615, minZ: -265, maxZ: -235 },
      kinds: [{ kind: 'fern', share: 1 }],
      spacing: 3,
      seed: 308,
    },
    {
      id: 'hl-hollow-gardens',
      area: { minX: 730, maxX: 760, minZ: 270, maxZ: 350 },
      kinds: [
        { kind: 'jackfruit', share: 0.3 },
        { kind: 'coconut-palm', share: 0.4 },
        { kind: 'plantain', share: 0.3 },
      ],
      spacing: 8,
      seed: 309,
    },
    // The plateau east: an arecanut garden north, coconut and fruit trees south.
    {
      id: 'hl-plateau-areca',
      area: { minX: 1150, maxX: 1650, minZ: -520, maxZ: -200 },
      kinds: [
        { kind: 'arecanut', share: 0.85 },
        { kind: 'plantain', share: 0.1 },
        { kind: 'coconut-palm', share: 0.05 },
      ],
      spacing: 7,
      seed: 310,
    },
    {
      id: 'hl-plateau-palms',
      area: { minX: 1100, maxX: 1900, minZ: 0, maxZ: 500 },
      kinds: [
        { kind: 'coconut-palm', share: 0.6 },
        { kind: 'jackfruit', share: 0.2 },
        { kind: 'mango', share: 0.2 },
      ],
      spacing: 13,
      seed: 311,
    },
  ],
};
