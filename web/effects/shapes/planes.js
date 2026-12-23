/* Three planes of coloured light slice through the tree at every angle, each
 * with a short afterglow. Now and then they level out and race upwards together.
 */
import { ZTOP, addTo, bell, blank, cycle, mod, placesOf, settle, tilted } from '../helpers.js';
import { fromMiddle } from '../lib/tree.js';

export default {
  id: 'planes',
  mood: 'party',
  flashes: true,
  defaults: {
    colour_1: [0, 220, 255], colour_2: [255, 0, 170], colour_3: [255, 170, 0],
    width_leds: 1.2,
    sweep_leds: 10,                   // how far they swing from the middle of the tree
    sync_every_s: 30, sync_s: 8,      // the race: how often, how long
  },
  colors(time, settings) {
    const places = placesOf(settings), picture = blank(settings, [0, 0, 0]), race = raceNow(time, settings);
    [settings.colour_1, settings.colour_2, settings.colour_3].forEach((colour, number) => {
      for (const { ago, strength } of ECHOES) {
        paintPlane(picture, places, planeAt(number, ago, time, race, settings), colour, strength, settings);
      }
    });
    return settle(picture);
  },
};

/** The afterglow: the plane once more where it was a moment ago, weaker and weaker. */
const ECHOES = [
  { ago: 0, strength: 1 }, { ago: 0.08, strength: 0.4 }, { ago: 0.16, strength: 0.18 }, { ago: 0.24, strength: 0.08 },
];
function paintPlane(picture, places, { axis, offset }, colour, strength, { width_leds: width }) {
  const reach = 3.5 * width;
  places.forEach((place, index) => {
    const away = fromMiddle(place, axis) - offset;
    if (away < reach && away > -reach) addTo(picture[index], colour, strength * bell(away, width));
  });
}

/** Where a plane was `ago` seconds ago: the direction it faces, and how far it is from the middle of the
 * tree in that direction. Each swings, tilts and turns at a pace of its own, the second the other way round. */
function planeAt(number, ago, time, race, { sweep_leds }) {
  const then = time - ago, way = number === 1 ? 1 : -1;
  const toward = 0.35 * then * (1 + 0.3 * number) * way + 2.1 * number;
  const tilt = 0.9 + 0.5 * Math.sin(0.23 * then + 1.7 * number);
  const swinging = sweep_leds * Math.sin(0.7 * then * (1 + 0.2 * number) + number);
  const racing = raced(number, race.age - ago);
  return {
    axis: tilted(tilt * (1 - race.share), toward).n,
    offset: swinging + (racing - swinging) * race.share,
  };
}

// ------------------------------------------------------------------------------- the race
/** Its `age`, below 0 before it, and how far the planes take part in it, 0 to 1: they fall in and drop out softly. */
function raceNow(time, { sync_every_s: every, sync_s: lasts }) {
  const age = cycle(time, every).age - (every - lasts);
  return { age, share: Math.max(0, Math.min(1, age / 1.2, (lasts - age) / 1.2)) };
}
/** Level planes run up the tree one after the other, again and again: how far one is above the middle. */
function raced(number, age) {
  const way = ZTOP + 6;                                      // from below the foot to above the tip
  return mod(12 * age + number * way / 3, way) - way / 2;
}
