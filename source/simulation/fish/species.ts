import type { FishSpec } from './types.js';

/**
 * The four village fish. Figures are first estimates; every one is marked Unverified in art/records/m13-water-life.md
 * until checked (FishBase; Kerala inland fisheries sources).
 */

export const KARIMEEN: FishSpec = {
  kind: 'karimeen',
  length: 0.15,
  members: [2, 2],
  spread: 0.25,
  waters: ['pond', 'canal', 'river'],
  minDepth: 0.3,
  density: 1.2,
  cruise: 0.15,
  dart: 1.2,
  flee: { walk: 3, run: 6, still: 0.3 },
  regroup: 15,
  holds: { day: 0.4, twilight: 0.2 },
  lure: { reach: 4 },
};

export const PARAL: FishSpec = {
  kind: 'paral',
  length: 0.05,
  members: [20, 60],
  spread: 0.6,
  waters: ['pond', 'canal', 'river', 'stream', 'paddy'],
  minDepth: 0.05,
  maxDepth: 0.6,
  density: 2,
  cruise: 0.2,
  dart: 1.5,
  flee: { walk: 3, run: 5, still: 0.2 },
  regroup: 8,
  holds: { day: 0.1, twilight: 0.08 },
  lure: { reach: 3 },
};

export const VARAL: FishSpec = {
  kind: 'varal',
  length: 0.45,
  members: [1, 1],
  spread: 0,
  waters: ['pond', 'canal', 'paddy'],
  months: { paddy: [5, 6, 7, 8, 9] },
  minDepth: 0.1,
  density: 0.3,
  cruise: 0.08,
  dart: 1.8,
  flee: { walk: 4, run: 7, still: 0.3 },
  regroup: 30,
  holds: { day: 0.5, twilight: 0.3 },
  surface: { kind: 'gulp', every: [120, 300] },
};

export const TILAPIA: FishSpec = {
  kind: 'tilapia',
  length: 0.18,
  members: [4, 10],
  spread: 0.8,
  waters: ['pond', 'canal'],
  minDepth: 0.3,
  density: 1,
  cruise: 0.18,
  dart: 1.3,
  flee: { walk: 3, run: 6, still: 0.3 },
  regroup: 12,
  holds: { day: 0.4, twilight: 0.15 },
  surface: { kind: 'sip', every: [20, 60] },
  lure: { reach: 5 },
};

export const FISH_SPECIES = [KARIMEEN, PARAL, VARAL, TILAPIA] as const;
