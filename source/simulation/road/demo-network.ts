import type { RoadNetworkConfig } from './network.js';
import type { TrafficSetup } from './traffic.js';

/**
 * The road demo's network (the stage's `terrain.road`): a main road loop through the kavala crossroads and an east
 * T-junction; a village tar road from the kavala over a one-lane bridge on the thodu to the east junction; a laterite
 * lane west from the kavala becoming a mud lane to a house gate. The thodu runs north–south and passes under the main
 * road twice through culverts. The bus stop with its shed and a speed breaker sit on the main road just before the
 * kavala; potholes and a crumbled edge on the far bend; the cow on the south stretch.
 *
 *            ┌──────── main road (north) ─────────┐
 *            │  bus stop, breaker                 │  potholes, broken edge
 *   house ── lane ── KAVALA ── main road (south) ── EAST junction
 *                     │   (culvert over the thodu)     │
 *                     └── village road ── bridge ──────┘
 */

/** The thodu's middle line (x at z), its bed's half-width, its banks' outer half-width (m), its bed and water (m). */
export const THODU = { bed: 2, banks: 4.5, depth: 1.6, water: -1.0 } as const;
export const thoduX = (z: number): number => -10 + 4 * Math.sin(z / 25);

const smoothstep = (low: number, high: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

/** The land: level paddy-side ground at 0, the thodu's channel cut through it. */
export function demoLand(x: number, z: number): number {
  const d = Math.abs(x - thoduX(z));
  return -THODU.depth * (1 - smoothstep(THODU.bed, THODU.banks, d));
}

/** The thodu's water over its bed (m). */
export function demoWater(x: number, z: number): number {
  return Math.max(0, THODU.water - demoLand(x, z));
}

export const DEMO_NETWORK: RoadNetworkConfig = {
  land: demoLand,
  nodes: [
    {
      id: 'kavala',
      name: 'the kavala',
      x: -50,
      z: 0,
      height: 0,
      major: ['main-north', 'main-south'],
    },
    {
      id: 'east',
      name: 'the east junction',
      x: 60,
      z: 0,
      height: 0,
      major: ['main-south', 'main-north'],
    },
    { id: 'lane-end', x: -95, z: -8, height: 0 },
    { id: 'gate', name: 'the house gate', x: -125, z: 18, height: 0 },
  ],
  roads: [
    {
      id: 'main-south',
      name: 'Main road',
      kind: 'main',
      from: 'kavala',
      to: 'east',
      via: [
        { x: -15, z: 5 },
        { x: 25, z: 5 },
      ],
      features: [{ kind: 'culvert', s: { x: thoduX(5), z: 5 } }],
    },
    {
      id: 'main-north',
      name: 'Main road',
      kind: 'main',
      from: 'east',
      to: 'kavala',
      via: [
        { x: 78, z: -30 },
        { x: 50, z: -70 },
        { x: -10, z: -82 },
        { x: -58, z: -50 },
      ],
      features: [
        {
          kind: 'pothole',
          s: { x: 74, z: -44 },
          across: -1.3,
          radius: 0.45,
          depth: 0.08,
        },
        {
          kind: 'pothole',
          s: { x: 70, z: -52 },
          across: 1.1,
          radius: 0.35,
          depth: 0.06,
        },
        {
          kind: 'pothole',
          s: { x: 64, z: -59 },
          across: -0.6,
          radius: 0.6,
          depth: 0.1,
        },
        {
          kind: 'broken-edge',
          from: { x: 78, z: -28 },
          to: { x: 72, z: -50 },
          side: 'right',
          bite: 0.5,
          drop: 0.07,
        },
        { kind: 'culvert', s: { x: thoduX(-81), z: -81 } },
        { kind: 'bus-stop', s: { x: -60, z: -38 }, side: 'left' },
        { kind: 'breaker', s: { x: -56, z: -20 } },
      ],
    },
    {
      id: 'village',
      name: 'Village road',
      kind: 'village',
      from: 'kavala',
      to: 'east',
      via: [
        { x: -48, z: 30 },
        { x: -10, z: 48 },
        { x: 35, z: 40 },
      ],
      features: [
        {
          kind: 'bridge',
          from: { x: thoduX(48) - 6, z: 48 },
          to: { x: thoduX(48) + 6, z: 48 },
        },
      ],
    },
    {
      id: 'lane',
      name: 'Laterite lane',
      kind: 'laterite',
      from: 'kavala',
      to: 'lane-end',
      via: [{ x: -72, z: -5 }],
    },
    {
      id: 'mud-lane',
      name: 'Mud lane',
      kind: 'mud',
      from: 'lane-end',
      to: 'gate',
      via: [{ x: -110, z: 2 }],
    },
  ],
};

/** The jeep's way round on autopilot: the main loop, then the village road over the bridge and the loop's north side. */
export const DEMO_GUEST = {
  kind: 'jeep',
  legs: [
    { road: 'main-south', dir: 1 },
    { road: 'main-north', dir: 1 },
    { road: 'village', dir: 1 },
    { road: 'main-north', dir: 1 },
  ],
  loop: true,
  along: 12,
} as const satisfies NonNullable<TrafficSetup['guest']>;

const walkers: TrafficSetup['walkers'] = [
  // Along the main road's north side shoulder from the bus stop to the kavala and back.
  {
    id: 'walker-shoulder',
    path: {
      points: [
        { x: -63, z: -45 },
        { x: -60.5, z: -20 },
        { x: -57, z: -8 },
        { x: -60.5, z: -20 },
      ],
      crossings: [],
    },
  },
  // Across the main road just east of the kavala, along the shoulder, back across.
  {
    id: 'walker-crossing',
    path: {
      points: [
        { x: -38, z: -3.2 },
        { x: -38, z: 7.8 },
        { x: -26, z: 9 },
        { x: -26, z: -1.5 },
      ],
      crossings: [0, 2],
    },
  },
  // Along the village road's shoulder toward the bridge and back.
  {
    id: 'walker-village',
    path: {
      points: [
        { x: -45.5, z: 22 },
        { x: -32, z: 41 },
        { x: -45.5, z: 22 },
      ],
      crossings: [],
    },
  },
];

const cows: TrafficSetup['cows'] = [
  {
    id: 'cow',
    verges: [
      { x: 20, z: -6 },
      { x: 20, z: 14 },
    ],
    road: { x: 20, z: 3.6 },
    seed: 7,
  },
];

/** Busy traffic: the bus, a car the other way round, an autorickshaw over the bridge, a cyclist; walkers and the cow. */
export const DEMO_TRAFFIC: TrafficSetup = {
  bots: [
    {
      id: 'bus',
      kind: 'bus',
      legs: [
        { road: 'main-south', dir: 1 },
        { road: 'main-north', dir: 1 },
      ],
      loop: true,
      along: 150,
    },
    {
      id: 'car',
      kind: 'car',
      legs: [
        { road: 'main-north', dir: -1 },
        { road: 'main-south', dir: -1 },
      ],
      loop: true,
      along: 60,
    },
    {
      id: 'auto',
      kind: 'auto',
      legs: [
        { road: 'village', dir: 1 },
        { road: 'main-north', dir: 1 },
      ],
      loop: true,
      along: 20,
    },
    {
      id: 'bicycle',
      kind: 'bicycle',
      legs: [
        { road: 'main-south', dir: 1 },
        { road: 'village', dir: -1 },
      ],
      loop: true,
      along: 40,
    },
  ],
  walkers,
  cows,
  guest: DEMO_GUEST,
};

/** Light traffic: the bus and the cyclist; one walker; the cow. */
export const LIGHT_TRAFFIC: TrafficSetup = {
  bots: DEMO_TRAFFIC.bots.filter(
    (bot) => bot.id === 'bus' || bot.id === 'bicycle',
  ),
  walkers: walkers.slice(0, 1),
  cows,
  guest: DEMO_GUEST,
};

/** No traffic: the roads, the guest alone. */
export const NO_TRAFFIC: TrafficSetup = {
  bots: [],
  walkers: [],
  cows: [],
  guest: DEMO_GUEST,
};
