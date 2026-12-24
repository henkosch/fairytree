/* A winter dusk: the glowing horizon sinks and climbs again, stars above it. */
import { TAU, addTo, alive, bell, noise, paintBy, ramp, rise, shade } from '../helpers.js';

export default {
  id: 'dusk',
  mood: 'calm',
  defaults: {
    tide_s: 17,                       // the horizon goes down and comes back up in this time
    seed: 833,
  },
  colors(time, settings) {
    return paintBy(settings, (height, angle, place, number) => {
      const above = height - horizon(angle, time, settings);               // below 0: under the horizon
      const colour = shade(sky(above), alive(time, settings, number));
      addTo(colour, STAR, 0.7 * starlight(above, number, time, settings));
      return colour;
    });
  },
};

/** How high the horizon is: it sinks and climbs, and waves wander round it. */
function horizon(angle, time, { tide_s }) {
  const tide = 0.46 - 0.34 * Math.cos(TAU * time / tide_s);
  return tide + 0.1 * Math.sin(2 * angle + 1.1 * time);
}

/** From deep red under the horizon over orange and pink to the blue of the night. */
const SKY = [
  [0, [45, 0, 6]], [0.3, [170, 18, 8]], [0.46, [255, 100, 18]],
  [0.55, [255, 50, 70]], [0.72, [85, 12, 130]], [1, [6, 10, 70]],
];
const GLOW = 0.12;                    // the width of the bright band, as a share of the tree
/** The colour changes over the whole tree, but only a band at the horizon is bright. */
function sky(above) {
  const brightness = 0.22 + bell(above, GLOW);
  return shade(ramp(SKY, 0.5 + above / 1.1), brightness);
}

const STAR = [200, 210, 255];
/** Only well above the horizon, and each star only now and then. */
function starlight(above, number, time, { seed }) {
  return rise(above, 0.15, 0.35) * rise(noise(seed + 7 * number, 0.8 * time), 0.75, 1);
}
