import type { WeatheringSpec } from '../weathering.js';

/**
 * How the Ambassador Mark 4 weathers (weathering.ts), a closed saloon: at 8 m/s through wet mud its lower body (sills,
 * arches, the wings behind the wheels) is about 60% covered in 10 s, the wheels sooner, the rear panel and bumper about
 * half as fast (the rear tyres throw up into the wake), the sides a third, the front a fifth (the front tyres throw
 * backward), the roof none, the riders none (they are inside). At 10 m/s on dry murram the rear and the lower body are
 * half dusty in a minute, the sides, roof and windscreen a third of that, the front a fifth. The roof and glass are
 * fully in the rain, the vertical panels mostly, the sills and the wheels (tucked in their arches) least. A windscreen
 * with two wipers, a rear window and wound side glass.
 */
export const AMBASSADOR_MK4_WEATHERING: WeatheringSpec = {
  mud: {
    front: 0.018,
    sides: 0.03,
    rear: 0.045,
    roof: 0,
    lower: 0.09,
    wheels: 0.3,
    riders: 0,
  },
  dust: {
    front: 0.0024,
    sides: 0.004,
    rear: 0.012,
    roof: 0.004,
    lower: 0.012,
    wheels: 0.02,
    riders: 0,
  },
  rain: {
    front: 0.9,
    sides: 0.7,
    rear: 0.6,
    roof: 1,
    lower: 0.35,
    wheels: 0.3,
    riders: 0,
  },
  panes: { screen: true, rear: true, sides: true },
  screenDust: 0.004,
  wipers: true,
};
