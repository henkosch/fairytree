/* Three lights chase each other round the trunk. The music is their wind: loud, and
 * they fly; soft, and they float; in silence they go out where they are. Each has a voice in
 * it, the bass, the middle or the high notes: it swells with that, and flares at a beat of its
 * own pitch. What they drop stays where it fell and dies away.
 */
import { TAU, ZTOP, blank, carriedBy, decay, glow, mix, noise, onSurface, pick, placesOf, rise, settle } from '../helpers.js';

export default {
  id: 'whirl', mood: 'party', sound: true,
  defaults: { night: [6, 0, 14], light_1: [255, 60, 5], light_2: [255, 0, 90], light_3: [0, 150, 255], seed: 23 },
  colors(time, settings, sound) {
    const places = placesOf(settings);
    const picture = blank(settings, settings.night.map(value => value * rise(sound.swell, 0, 0.25)));
    const trail = AGES.map(age => ({ age, ...carriedBy(sound, age) }));
    for (let light = 0; light < LIGHTS; light++) paintLight(picture, places, light, trail, settings, sound);
    return settle(picture);
  },
};

const VOICES = ['bass', 'middle', 'treble'];
const LIGHTS = VOICES.length;
const TAIL_S = 1.7;
const GRAIN_S = 0.07;
/** What they dropped, the oldest first, and at last where they are now. */
const AGES = Array.from({ length: Math.floor(TAIL_S / GRAIN_S) + 1 }, (_, grain) => GRAIN_S * grain).reverse();
const TURNS = 0.62; // round the trunk in a second of loud music
function paintLight(picture, places, light, trail, settings, sound) {
  const colour = pick([settings.light_1, settings.light_2, settings.light_3], light);
  const ember = mix(colour, [90, 0, 60], 0.6);
  for (const { age, flow, swell } of trail.slice(0, -1)) {
    const left = 1 - age / TAIL_S;
    glow(picture, places, whereIs(light, flow, settings), 0.9, mix(ember, colour, left), 0.5 * rise(swell, 0, 0.12) * left ** 1.6);
  }
  // One of them flares, never all at once.
  const own = sound.beats.filter(({ high }) => Math.min(LIGHTS - 1, Math.floor(LIGHTS * high)) === light);
  const flare = own.reduce((most, { age, strength }) => Math.max(most, strength * decay(age, 0.3)), 0);
  const voice = 0.6 + 0.4 * softly(sound, VOICES[light]);
  const now = trail.at(-1), here = whereIs(light, now.flow, settings);
  const softer = 1 - 0.65 * rise(here.z / ZTOP, 0.55, 0.9); // the tip has so few lights that it would flash
  glow(picture, places, here, 1.1 + 0.5 * voice + 0.3 * flare, colour, 1.1 * voice * rise(now.swell, 0, 0.12) + 0.35 * softer * flare);
}

/** How loud its voice has been in the last third of a second: with every flutter of the music the light would flicker. */
function softly(sound, voice) {
  const lately = [0, 0.06, 0.12, 0.18, 0.24, 0.3].map(ago => sound.ago(ago)[voice]);
  return lately.reduce((sum, loud) => sum + loud, 0) / lately.length;
}

/** Where a light is after so much wind. Up and down as it likes, two of them one way round and one the other. */
function whereIs(light, flow, { seed }) {
  const turns = TURNS * flow * (1 + 0.13 * light) * (light === 1 ? -1 : 1);
  const angle = TAU * (turns + light / LIGHTS) + 1.5 * noise(seed + light, 0.9 * flow);
  const height = 0.06 + 0.8 * noise(seed + 10 + light, 0.55 * flow + 3 * light);
  return onSurface(angle, ZTOP * height, 0.3);
}
