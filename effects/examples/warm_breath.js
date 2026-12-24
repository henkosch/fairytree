import { chanceOf, mix, noise, paintBy, rise, shade } from 'magic-fairy-tree';

export default {
  title: { en: 'Warm Breath', hu: 'Meleg lélegzet' },
  story: { en: 'Every little light sighs in its own time.', hu: 'Minden kis fény a maga idejében sóhajt.' },
  mood: 'calm',
  // Everything a person may want to tune. The page makes controls of it.
  defaults: { amber: [255, 90, 8], rose: [255, 25, 30], breath_s: 2.5, seed: 7 },
  colors(time, settings) {
    // paintBy calls this for every LED: height 0 to 1, angle, the LED itself, its number.
    return paintBy(settings, (height, angle, place, number) => {
      const own = settings.seed * 1000 + number;  // the chance of this light alone
      const breath_s = settings.breath_s * (0.7 + 0.8 * chanceOf(own));  // each has a pace of its own
      const level = rise(noise(own, time / breath_s), 0.3, 0.95);  // and spends much of its time in the dark
      return shade(mix(settings.rose, settings.amber, height), level);  // rose below, amber above
    });
  },
};
