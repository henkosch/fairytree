import { noise, paintBy, shade } from 'magic-fairy-tree';

// The whole tree in one colour, brighter and darker like somebody asleep.
export default {
  title: { en: 'Breathing Tree', hu: 'Lélegző fa' },
  mood: 'calm',
  defaults: { colour: [255, 90, 8], breath_s: 2.7, seed: 1 },
  colors(time, settings) {
    return paintBy(settings, (height) => {
      const late = 2.5 * height;  // the breath rises: the top of the tree is a little behind the foot
      // noise() is chance along a line: smooth, always between 0 and 1. A sine
      // wave would do, too, but after a minute everybody knows what comes next.
      const breath = noise(settings.seed, (time - late) / settings.breath_s);
      return shade(settings.colour, 0.05 + 0.75 * breath ** 2);  // never quite dark
    });
  },
};
