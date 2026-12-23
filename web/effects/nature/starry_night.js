/* A clear winter night: every bulb a star with its own colour, brightness and
 * twinkle, the Milky Way turning slowly across, and now and then a shooting star.
 */
import {
  Random, TAU, ZTOP, addTo, bell, chanceOf, cycle, fbm3, glow, noise, onSurface, placesOf, settle, tilted,
} from '../helpers.js';
import { fromMiddle, ownNumber } from '../lib/tree.js';

export default {
  id: 'night',
  mood: 'calm',
  defaults: {
    sky: [0, 0, 4], milky: [25, 12, 45],
    shooting_s: 5,                    // about so often one falls
    seed: 109,
  },
  colors(time, settings) {
    const places = placesOf(settings), across = tilted(1.05, 0.03 * time).n;
    const picture = places.map((place, index) => {
      const own = ownNumber(settings, index), colour = [...settings.sky];
      addTo(colour, settings.milky, 0.8 * milkyWay(place, across, settings));
      addTo(colour, starColour(own), brightness(own) * twinkle(own, time));
      return colour;
    });
    paintShootingStar(picture, places, time, settings);
    return settle(picture);
  },
};

// ----------------------------------------------------------------------------- the stars
/** What part of the stars has which colour: red, amber, white and blue ones. */
const COLOURS = [
  [0.12, [255, 90, 35]], [0.23, [255, 185, 110]], [0.47, [215, 225, 255]], [0.18, [140, 170, 255]],
];
function starColour(own) {
  let lot = chanceOf(own + 1);
  for (const [share, colour] of COLOURS) {
    if (lot < share) return colour;
    lot -= share;
  }
  return COLOURS.at(-1)[1];
}
/** Nearly half of them are dark, most of the others faint, and a few bright. */
const brightness = own => Math.max(0, (chanceOf(own) - 0.45) / 0.55) ** 3;
/** Each trembles quickly, and slowly gets a little brighter and darker. */
const twinkle = (own, time) => (0.4 + 0.6 * noise(own + 2, 7 * time)) * (0.8 + 0.2 * noise(own + 3, 0.3 * time));

/** A cloudy band through the middle of the tree; `across` is the direction out of it. */
function milkyWay(place, across, { seed }) {
  const { x, y, z } = place;
  return bell(fromMiddle(place, across), 2.5) * fbm3(seed, 0.3 * x, 0.3 * y, 0.3 * z);
}

// --------------------------------------------------------------------- the shooting star
const FALL_S = 0.7, FADE_S = 0.5;     // it falls, and then its tail goes out
const HEAD = [230, 240, 255], TAIL = [150, 180, 255];
function paintShootingStar(picture, places, time, settings) {
  const { round, age } = cycle(time, settings.shooting_s), chance = Random(settings.seed * 19 + round);
  const since = age - chance.uniform(0, 0.7) * settings.shooting_s;
  if (chance.random() >= 0.75 || since <= 0 || since >= FALL_S + FADE_S) return;

  const angle = chance.uniform(0, TAU), z = ZTOP * chance.uniform(0.55, 0.95);
  const sideways = chance.random() < 0.5 ? -1.6 : 1.6, down = chance.uniform(7, 12);
  const way = share => onSurface(angle + sideways * share, z - down * share, 0.2);
  const come = Math.min(since / FALL_S, 1), fade = Math.min(1, 1 - (since - FALL_S) / FADE_S);
  if (since < FALL_S) glow(picture, places, way(come), 0.6, HEAD, 1.6);
  for (let k = 1; k <= 8; k++) {
    const behind = come - 0.06 * k;
    if (behind > 0) glow(picture, places, way(behind), 0.55, TAIL, 0.9 * fade * (1 - k / 9));
  }
}
