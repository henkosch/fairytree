import { bulbId, h01, lerp3, noise, paintBy, rise } from 'magic-fairy-tree';

export default {
  title: { en: 'Warm Breath', hu: 'Meleg lélegzet' },
  story: { en: 'Every little light sighs in its own time.', hu: 'Minden kis fény a maga idejében sóhajt.' },
  mood: 'calm',
  // Everything a person may want to tune. The page makes controls of it.
  defaults: { amber: [255, 90, 8], rose: [255, 25, 30], breath_s: 2.5, seed: 7 },
  colors(t, p) {
    // paintBy calls this for every LED: height 0..1, angle, the LED, its own number.
    return paintBy(p, (h, a, L, id) => {
      const own = p.breath_s * (0.7 + 0.8 * h01(id + p.seed));                 // each bulb has a pace of its own
      const level = rise(noise(p.seed * 1000 + id, t / own), 0.3, 0.95);       // and spends much of its time in the dark
      return lerp3(p.rose, p.amber, h).map(v => v * level);                    // rose below, amber above
    });
  },
};
