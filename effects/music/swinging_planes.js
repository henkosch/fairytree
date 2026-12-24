/* Three planes of coloured light sweep through the tree as the music carries them, and shine
 * as it is loud. At a strong beat one of them flares up and swings round to another direction.
 * When it gets loud they level out and race upwards together.
 */
import {
  Random, TAU, ZTOP, addTo, bell, blank, carriedBy, decay, fromMiddle, mod, placesOf, rise, settle, tilted,
} from '../helpers.js';

export default {
  id: 'swinging_planes', mood: 'party', sound: true,
  defaults: { colour_1: [0, 220, 255], colour_2: [255, 0, 170], colour_3: [255, 170, 0], seed: 16 },
  colors(time, settings, sound) {
    const places = placesOf(settings);
    const picture = blank(settings, [0, 0, 0]);
    const moments = ECHOES.map(echo => ({ ...echo, ...momentAt(echo.ago, time, sound) }));
    [settings.colour_1, settings.colour_2, settings.colour_3].forEach((colour, number) => {
      const beats = sound.beats.filter(beat => beat.strength > STRONG && beat.number % PLANES === number);
      const light = rise(moments[0].swell, 0, 0.4) * (0.17 + 0.08 * sound.level + 0.24 * flareOf(beats));
      for (const moment of moments) {
        paintPlane(picture, places, planeAt(number, moment, beats, settings), colour, light * moment.strength);
      }
    });
    return settle(picture);
  },
};

const PLANES = 3;
const STRONG = 0.42; // what is weaker turns none
const WIDTH = 1; // LED spacings
/** The afterglow: the plane once more where it was a moment ago, so close together that one that turns is a fan. */
const ECHOES = [
  { ago: 0, strength: 0.4 }, { ago: 0.02, strength: 0.33 }, { ago: 0.04, strength: 0.26 }, { ago: 0.065, strength: 0.2 },
  { ago: 0.095, strength: 0.14 }, { ago: 0.13, strength: 0.09 }, { ago: 0.17, strength: 0.05 },
];
function paintPlane(picture, places, { axis, offset }, colour, strength) {
  if (strength < 0.004) return;
  places.forEach((place, index) => {
    const away = fromMiddle(place, axis) - offset;
    const softer = 1 - 0.5 * rise(place.height, 0.55, 1); // the few lights of the tip would flash
    if (away < 3.5 * WIDTH && away > -3.5 * WIDTH) addTo(picture[index], colour, softer * strength * bell(away, WIDTH));
  });
}
const flareOf = beats => beats.reduce((most, { age, strength }) => Math.max(most, strength * rise(age, -0.03, 0.03) * decay(age, 0.35)), 0);

/** What all three have in common `ago` seconds ago: how far the music has carried them, and how much of a race it was. */
function momentAt(ago, time, sound) {
  const { flow, swell } = carriedBy(sound, ago);
  return { ago, swell, carried: flow + 0.12 * (time - ago), race: raceAt(ago, { flow, swell }, sound) };
}
/** Where a plane was: the direction it faces, and how far it is from the middle of the tree in that direction. */
function planeAt(number, { ago, carried, race }, beats, { seed }) {
  const { x, y, z } = facing(number, ago, carried, beats, seed);
  const flat = 1 - race;
  const length = Math.hypot(flat * x, flat * y, z + race * (1 - z));
  const swinging = SWEEP * Math.sin(1.4 * carried * (1 + 0.2 * number) + 2 * number);
  // Level planes run up the tree one after the other: from below the foot to above the tip.
  const way = ZTOP + 6;
  const racing = mod(RACES * carried + (number * way) / PLANES, way) - way / 2;
  return {
    axis: { x: (flat * x) / length, y: (flat * y) / length, z: (z + race * (1 - z)) / length },
    offset: swinging + (racing - swinging) * race,
  };
}
const SWEEP = 9; // LED spacings from the middle of the tree
const RACES = 18; // LED spacings while the music is loud for a second

const TURNS_S = 0.45;
/** Beat after beat it turned to a direction of the beat's own. A direction always looks upwards, so there is a way
 * between any two of them. */
function facing(number, ago, carried, beats, seed) {
  const usual = tilted(0.9, 0.5 * carried + 2.1 * number).axis;
  let axis = usual;
  for (const beat of beats) {
    const age = beat.age - ago;
    if (age <= 0) break;
    const chance = Random(seed * 100 + beat.number);
    const next = tilted(chance.uniform(0.35, 1.25), chance.uniform(0, TAU) + 0.3 * carried).axis;
    axis = towards(axis, next, rise(age, 0, TURNS_S));
  }
  // Beats are forgotten after eight seconds; before that it goes back to its usual way.
  return towards(axis, usual, rise((beats.at(-1)?.age ?? Infinity) - ago, 4, 7.5));
}
function towards(from, to, share) {
  const [x, y, z] = ['x', 'y', 'z'].map(part => from[part] + (to[part] - from[part]) * share);
  const length = Math.hypot(x, y, z);
  return { x: x / length, y: y / length, z: z / length };
}
/** How much of a race it was, 0 to 1: when it had got much louder than it was in the seconds before, and in loud music
 * once in a while. */
function raceAt(ago, { flow, swell }, sound) {
  let quietest = 1;
  // What is longer ago counts less and less, so a race ends softly.
  for (let back = 0.4; back < 4.6; back += 0.2) {
    quietest = Math.min(quietest, sound.ago(ago + back).swell + 0.5 * rise(back, 2.4, 4.6));
  }
  const louder = rise(swell - quietest, 0.15, 0.4);
  const phrase = mod(flow, 14);
  const again = rise(swell, 0.4, 0.6) * rise(phrase, 11.4, 12) * (1 - rise(phrase, 13.4, 14));
  return Math.max(louder, again);
}
