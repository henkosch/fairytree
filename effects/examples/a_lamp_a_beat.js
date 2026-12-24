import { Random, blank, blink, glow, placesOf, settle, shade, somewhere } from 'magic-fairy-tree';

// Every beat of the music lights a lamp somewhere in the tree. `sound: true` is all it takes:
// what the microphone hears comes as the third argument, or a made-up rhythm while none listens.
export default {
  title: { en: 'A Lamp a Beat', hu: 'Ütésenként egy lámpa' },
  story: { en: 'Somebody walks through the tree and switches on a lamp at every step.', hu: 'Valaki végigsétál a fán, és minden lépésnél felkapcsol egy lámpát.' },
  mood: 'party',
  sound: true,
  defaults: { night: [10, 0, 40], lamp_1: [255, 100, 8], lamp_2: [255, 0, 80], seed: 3 },
  colors(time, settings, sound) {
    const picture = blank(settings, shade(settings.night, sound.swell));  // the louder the song, the lighter the night
    for (const { number, age, strength, high } of sound.beats) {
      const { point } = somewhere(Random(settings.seed * 1000 + number));  // each beat has a place of its own
      const lamp = high < 0.5 ? settings.lamp_1 : settings.lamp_2;  // a drum is orange, a bell is pink
      glow(picture, placesOf(settings), point, 2, lamp, 1.2 * strength * blink(age, 0.04, 0.7));
    }
    return settle(picture);
  },
};
