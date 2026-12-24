/* Three lights chase each other round the trunk. The music is their wind: loud, and
 * they fly; soft, and they float; in silence they go out where they are. At a beat
 * they flare. What they drop stays where it fell and dies away.
 */
import { TAU, ZTOP, blank, glow, mix, noise, onSurface, pick, placesOf, rise, settle } from '../helpers.js';

export default {
  id: 'whirl', mood: 'party', sound: true,
  defaults: { night: [6, 0, 14], light_1: [255, 60, 5], light_2: [255, 0, 90], light_3: [0, 150, 255], seed: 23 },
  colors(time, settings, sound) {
    const places = placesOf(settings);
    const picture = blank(settings, settings.night.map(value => value * rise(sound.swell, 0, 0.25)));
    for (let light = 0; light < LIGHTS; light++) paintLight(picture, places, light, settings, sound);
    return settle(picture);
  },
};

const LIGHTS = 3;
const TAIL_S = 1.7;
const GRAIN_S = 0.07;
const TURNS = 0.62; // round the trunk in a second of loud music
function paintLight(picture, places, light, settings, sound) {
  const colour = pick([settings.light_1, settings.light_2, settings.light_3], light);
  const ember = mix(colour, [90, 0, 60], 0.6);
  for (let age = TAIL_S; age >= GRAIN_S; age -= GRAIN_S) {
    const then = sound.ago(age);
    const left = 1 - age / TAIL_S;
    glow(picture, places, whereIs(light, then.flow, settings), 0.9, mix(ember, colour, left), 0.5 * rise(then.swell, 0, 0.12) * left ** 1.6);
  }
  const { number, age, strength } = sound.beats.at(-1) ?? { number: 0, age: Infinity, strength: 0 };
  // One of them flares, never all at once.
  const flare = number % LIGHTS === light ? strength * Math.exp(-age / 0.3) : 0;
  const here = whereIs(light, sound.flow, settings);
  glow(picture, places, here, 1.2 + 0.6 * flare, colour, 1.1 * rise(sound.swell, 0, 0.12) + 0.45 * flare);
}

/** Where a light is after so much wind. Up and down as it likes, two of them one way round and one the other. */
function whereIs(light, flow, { seed }) {
  const turns = TURNS * flow * (1 + 0.13 * light) * (light === 1 ? -1 : 1);
  const angle = TAU * (turns + light / LIGHTS) + 1.5 * noise(seed + light, 0.9 * flow);
  const height = 0.06 + 0.8 * noise(seed + 10 + light, 0.55 * flow + 3 * light);
  return onSurface(angle, ZTOP * height, 0.3);
}
