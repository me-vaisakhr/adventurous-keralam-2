import { FIXTURE } from '../world/fixture.test-support.js';
import type { WorldConfig } from '../world/types.js';

/** The world fixture with people living in its houses, so it has homes (and loose things by them). */
export const LIVED_IN: WorldConfig = {
  ...FIXTURE,
  places: FIXTURE.places.map((place) =>
    place.plots
      ? {
          ...place,
          plots: place.plots.map((plot) => ({ ...plot, residents: 3 })),
        }
      : place,
  ),
};
