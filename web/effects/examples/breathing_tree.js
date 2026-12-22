import { noise, paintBy } from 'magic-fairy-tree';

// The whole tree in one colour, brighter and darker like somebody asleep.
export default {
  title: { en: 'Breathing Tree', hu: 'Lélegző fa' },
  mood: 'calm',
  defaults: { colour: [255, 90, 8], breath_s: 4, seed: 1 },
  colors(time, settings) {
    // noise() is chance along a line: smooth, always between 0 and 1. A sine
    // wave would do, too, but after a minute everybody knows what comes next.
    const breath = noise(settings.seed, time / settings.breath_s * 1.5);
    return paintBy(settings, height => {
      // The breath rises: the top of the tree is a little behind the foot.
      const late = noise(settings.seed, (time - 2.5 * height) / settings.breath_s * 1.5);
      const level = 0.05 + 0.75 * (0.4 * breath + 0.6 * late) ** 2;
      return settings.colour.map(value => value * level);
    });
  },
};
