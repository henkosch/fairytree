/* A small solar system: a pulsing sun in the middle of the tree and planets on
 * tilted orbits round it, each with a fading trail, one with a moon.
 */
import { REACH, TAU, ZTOP, blank, glow, noise, onTrunk, placesOf, settle, tilted } from '../helpers.js';

export default {
  id: 'orbits',
  mood: 'calm',
  defaults: {
    year_s: 9,                        // of a planet at speed 1
    sun: [255, 150, 20],
    size_leds: 1.3,                   // of a planet
    afterglow: 0.55,                  // how bright its trail is
    seed: 3,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, [0, 0, 0]);
    const pulse = 1.1 + 0.4 * noise(settings.seed, 4 * time);
    glow(picture, places, SUN, 2.2 * (1 + 0.08 * Math.sin(3 * time)), settings.sun, pulse);
    for (const planet of PLANETS) paintPlanet(picture, places, planet, time, settings);
    return settle(picture);
  },
};

const MIDDLE = 0.47 * ZTOP, SUN = onTrunk(MIDDLE);
/** `reach`: how large the orbit is, 1 the whole tree. `tilt` from level in degrees, towards the angle `toward`.
 * `speed`: below 0 it goes the other way round. */
const PLANETS = [
  { reach: 0.35, tilt: 20, toward: 0, colour: [255, 40, 0], speed: 1.6 },
  { reach: 0.6, tilt: 55, toward: 1.3, colour: [0, 120, 255], speed: 1, hasMoon: true },
  { reach: 0.85, tilt: 75, toward: 2.6, colour: [255, 170, 20], speed: 0.7 },
  { reach: 1.0, tilt: 35, toward: 4.4, colour: [170, 40, 255], speed: 0.5 },
  { reach: 0.75, tilt: 85, toward: 5.5, colour: [20, 255, 120], speed: -0.8 },
].map(planet => ({ ...planet, orbit: tilted(planet.tilt / 360 * TAU, planet.toward) }));

/** Where a planet is after an angle of its orbit. The tree is tall and narrow, and so are the orbits. */
function onOrbit({ reach, orbit: { level, uphill } }, angle) {
  const x = MIDDLE * reach * Math.cos(angle), y = MIDDLE * reach * Math.sin(angle), narrow = 0.85 * REACH / MIDDLE;
  return {
    x: narrow * (x * level.x + y * uphill.x),
    y: narrow * (x * level.y + y * uphill.y),
    z: MIDDLE + x * level.z + y * uphill.z,
  };
}
function paintPlanet(picture, places, planet, time, settings) {
  const { colour, speed, toward, hasMoon } = planet, angle = TAU * speed * time / settings.year_s + toward;
  for (let k = 1; k <= 6; k++) {
    const behind = onOrbit(planet, angle - 0.11 * k * Math.sign(speed));
    glow(picture, places, behind, 0.8 * settings.size_leds, colour, settings.afterglow * (1 - k / 7) ** 1.5);
  }
  const here = onOrbit(planet, angle);
  glow(picture, places, here, settings.size_leds, colour, 1.3);
  if (hasMoon) glow(picture, places, moonOf(here, 4 * angle + 1), 0.7, [190, 190, 210], 0.9);
}
const moonOf = ({ x, y, z }, angle) =>
  ({ x: x + 2.2 * Math.cos(angle), y: y + 2.2 * Math.sin(angle), z: z + 1.2 * Math.sin(angle) });
