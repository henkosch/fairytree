import { addTo, chanceOf, comeAndGo, cycle, mix, ownSeed, placesOf, settle } from 'magic-fairy-tree';

// Sparks at places and moments nobody can foretell, and still the same on
// every string and every screen: chance comes from numbers, not from Math.random().
export default {
  title: { en: 'Glitter Dust', hu: 'Csillámpor' },
  defaults: { night: [10, 0, 30], warm: [255, 200, 120], cold: [120, 170, 255], every_s: 5, fade_s: 1.6, seed: 11 },
  colors(time, settings) {
    return settle(placesOf(settings).map((place, index) => {
      const own = ownSeed(settings, index);  // the light's own chance; another seed: other sparks
      // Each light has a clock of its own. `round` is how often it has gone
      // round, `age` the seconds since the last time.
      const { round, age } = cycle(time, settings.every_s, settings.every_s * chanceOf(own));
      const colour = [...settings.night];
      const sparks = chanceOf(own + 7919 * round) < 0.5;  // heads or tails: does it spark this time?
      if (sparks) {
        const tint = mix(settings.warm, settings.cold, chanceOf(own + 31 * round));
        addTo(colour, tint, comeAndGo(age, settings.fade_s, 0.15, settings.fade_s - 0.15));
      }
      return colour;
    }));
  },
};
