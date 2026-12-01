import type { BuildingConfig } from '../buildings/index.js';

/** A preset made one site's own: its id, and its wall colour, weathering and door paint where given. */
export function vary(
  config: BuildingConfig,
  id: string,
  look: { colour?: number; age?: number; trim?: number },
): BuildingConfig {
  return {
    ...config,
    id,
    wall: {
      ...config.wall,
      ...(look.colour === undefined ? {} : { colour: look.colour }),
    },
    ...(look.age === undefined ? {} : { age: look.age }),
    ...(look.trim === undefined ? {} : { trim: look.trim }),
  };
}
