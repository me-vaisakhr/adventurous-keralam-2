/**
 * The Indian pond heron (Ardeola grayii; kulakokku), the paddybird: a small stocky heron, streaky buff and brown
 * standing hunched at the paddy's edge or a pond's margin, nearly invisible until it flushes, late and close, in a
 * sudden flash of white wings, rump and tail with a harsh croak. It hunts by standing and waiting, then a slow stalk;
 * in the breeding months its head and neck turn plain buff and its back a deep maroon.
 * Figures and sources: art/records/m7-birds.md ("Figures: Indian pond heron").
 */

import { stillHunt } from '../addons/still-hunt.js';
import type { BirdSpec } from '../types.js';

export const POND_HERON: BirdSpec = {
  id: 'bird.pond-heron',
  // IUCN-SSC Heron Specialist Group: 0.23–0.28 kg, 42–46 cm; span 0.75–0.90 m (secondary sources). Hip height
  // Unverified (tarsus about 5.7 cm).
  body: { mass: 0.25, length: 0.44, span: 0.85, legLength: 0.13, neckSegments: 6 },
  // Wingbeat Unverified (Pennycuick 1996 formula, about 4.2 Hz); cruise Unverified. It flies low between spots.
  flight: { wingbeatHz: 4.2, cruise: 10, cruiseHeight: 4, glides: false, hovers: false },
  // Stalks slowly (about 0.1 m/s, Unverified); wades shallow margins (about 6 cm, Unverified).
  ground: { gait: 'walk', strideHz: 0.8, stride: 0.08, headBob: true, wades: 0.06 },
  perch: { on: ['branch', 'bund', 'post', 'roost'], tailBob: false },
  // Flushes late, relying on its camouflage. Unverified (a Chinese pond heron at fish farms flushed at about 30 m).
  senses: { flush: { person: 5, dog: 8, cat: 4, vehicle: 3, cattle: 0 }, fov: 5.0 },
  // Leaves the roost about sunrise, back about 20 minutes before sunset (Unverified); feeds on through rain, hunched.
  day: { leave: 6.3, roost: 18.0, rain: 'hunch' },
  // Kerala heronries: breeding May–August, peak June–July (Seedikkoya et al.).
  breedingMonths: [4, 5, 6, 7],
  // Stand-and-wait (Dwivedi et al. 2020, HSG); waits about 30 s, up to 2 minutes; about 0.5 strikes a minute and
  // 40% taken (Unverified).
  addon: stillHunt({ wait: [15, 60], strikeChance: 0.25, catchChance: 0.4, waitsPerSpot: [2, 5] }),
};
