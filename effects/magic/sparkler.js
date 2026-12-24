/* Sparklers: white-hot points wander over the tree and spit sparks in every
 * direction. The sparks live for a moment and cool from gold to orange; some
 * crackle into a tiny fork at the end.
 */
import {
  TAU, ZTOP, allLeds, blank, blink, glow, mix, noise, onSurface, placesOf, pointAt, recent, settle,
} from '../helpers.js';

export default {
  id: 'sparkler',
  mood: 'party',
  defaults: {
    sparklers: 3,
    sparks_per_s: 90,                 // of each
    reach_leds: 5.5,                  // how far a spark flies
    core: [255, 235, 190], hot: [255, 200, 90], cool: [255, 70, 0],
    wander_s: 13,                     // about one time round the tree
    seed: 97,
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, [0, 0, 0]);
    for (let number = 0; number < settings.sparklers; number++) {
      paintTip(picture, places, number, time, settings);
      paintSparks(picture, places, number, time, settings);
    }
    return settle(picture);
  },
};

/** Where a sparkler is at a moment: { angle, point }. */
function tip(number, time, { wander_s }) {
  const angle = TAU * time / wander_s + 0.6 * Math.sin(0.5 * time + number) + number * Math.PI;
  const height = 0.5 + 0.32 * Math.sin(TAU * time / (0.77 * wander_s) + 2 * number);
  return { angle, point: onSurface(angle, ZTOP * height, 0.2) };
}
function paintTip(picture, places, number, time, settings) {
  const { point } = tip(number, time, settings), flicker = 0.75 + 0.25 * noise(settings.seed + number, 15 * time);
  glow(picture, places, point, 0.9, settings.core, 1.6 * flicker);
  glow(picture, places, point, 2.6, settings.hot, 0.3 * flicker);
}

const LONGEST_S = 0.4;                // the life of a spark
function paintSparks(picture, places, sparkler, time, settings) {
  // On a few LEDs fewer sparks, or it would only flicker.
  const perSecond = settings.sparks_per_s * Math.min(1, allLeds.length / 200);
  const seed = settings.seed * 17 + sparkler * 100003;
  for (const { age, chance } of recent(time, { every: 1 / perSecond, lasts: LONGEST_S, seed, late: 1 })) {
    const share = age / chance.uniform(0.12, LONGEST_S);
    if (share <= 1) paintSpark(picture, places, tip(sparkler, time - age, settings), share, chance, settings);
  }
}
/** A spark flies along the surface of the tree from where the sparkler was, slower and slower. */
function paintSpark(picture, places, { angle, point: start }, share, chance, settings) {
  const direction = chance.uniform(0, TAU), reach = settings.reach_leds * chance.uniform(0.4, 1);
  const flown = reach * share ** 0.6, aside = flown * Math.cos(direction), above = flown * Math.sin(direction);
  const { x, y } = pointAt(angle + Math.PI / 2, aside, 0);
  const point = { x: start.x + x, y: start.y + y, z: start.z + above };
  glow(picture, places, point, 0.5, mix(settings.hot, settings.cool, share), 1.4 * (1 - share));
  if (share <= 0.75 || chance.random() >= 0.4) return;
  const crackle = 1.2 * blink(share - 0.75, 0.03, 0.08);
  for (const out of [-0.8, 0.8]) {
    const fork = pointAt(angle, out, 0);
    glow(picture, places, { x: point.x + fork.x, y: point.y + fork.y, z: point.z }, 0.4, settings.core, crackle);
  }
}
