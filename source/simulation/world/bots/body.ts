import { mulberry32 } from './needs.js';

/**
 * Each villager's body, from their id, the same on the server (paths, the obstacle rule) and every client (the look
 * drawn): obstacle brain, docs/superpowers/specs/2026-11-12-obstacle-brain-design.md, section 4.
 */

export type VillagerLook =
  | 'man'
  | 'woman'
  | 'boy'
  | 'girl'
  | 'grandfather'
  | 'grandmother';

/** About 30 % children (1980s Kerala: about a third under 15); a villager is a child exactly when drawn as one. */
export const LOOK_SHARES: readonly (readonly [VillagerLook, number])[] = [
  ['man', 0.26],
  ['woman', 0.26],
  ['boy', 0.15],
  ['girl', 0.15],
  ['grandfather', 0.09],
  ['grandmother', 0.09],
];

/** Each look's height (m): the client's `LOOKS` (lowpoly/person.ts, the variables.ts presets). */
export const LOOK_HEIGHT: Readonly<Record<VillagerLook, number>> = {
  man: 1.7,
  woman: 1.57,
  boy: 1.3,
  girl: 1.3,
  grandfather: 1.66,
  grandmother: 1.52,
};

export type BodyClass = 'adult' | 'child';

/** The height a class's paths are searched for: its shortest body (m). */
export const CLASS_HEIGHT: Readonly<Record<BodyClass, number>> = {
  adult: 1.46,
  child: 1.25,
};

export interface VillagerBody {
  look: VillagerLook;
  /** 0.45–0.75: the skin tone drawn. */
  skin: number;
  height: number;
  class: BodyClass;
  /** The rest of the villager's own rolls, for the client's dress and hair picks. */
  random: () => number;
}

/** A villager's look, skin and height from their id. */
export function villagerBody(bot: number): VillagerBody {
  const random = mulberry32(0x5eed + bot * 7919);
  let roll = random();
  let look: VillagerLook = 'man';
  for (const [name, share] of LOOK_SHARES) {
    look = name;
    roll -= share;
    if (roll < 0) break;
  }
  const skin = 0.45 + random() * 0.3;
  const height = LOOK_HEIGHT[look] * (0.96 + random() * 0.08);
  return {
    look,
    skin,
    height,
    class: look === 'boy' || look === 'girl' ? 'child' : 'adult',
    random,
  };
}
