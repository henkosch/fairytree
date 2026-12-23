import { bulbId, chanceOf, mix, placesOf, rise, settle } from 'magic-fairy-tree';

// Sparks at places and moments nobody can foretell, and still the same on
// every string and every screen: chance comes from numbers, not from Math.random().
export default {
  title: { en: 'Glitter Dust', hu: 'Csillámpor' },
  defaults: { night: [10, 0, 30], warm: [255, 200, 120], cold: [120, 170, 255], every_s: 5, fade_s: 1.6, seed: 11 },
  colors(time, settings) {
    return settle(placesOf(settings).map((place, index) => {
      const number = bulbId(settings, index) + 1000 * settings.seed;  // another seed: other sparks
      const turns = time / settings.every_s + chanceOf(number);  // each bulb has a clock of its own
      const round = Math.floor(turns);  // how often it has gone round
      const age = (turns - round) * settings.every_s;  // seconds since its last turn began
      const colour = [...settings.night];
      if (chanceOf(number + 7919 * round) < 0.5) {  // heads or tails: does it spark this time?
        const level = rise(age, 0, 0.15) * (1 - rise(age, 0.15, settings.fade_s));
        const tint = mix(settings.warm, settings.cold, chanceOf(number + 31 * round));
        for (let part = 0; part < 3; part++) colour[part] += tint[part] * level;
      }
      return colour;
    }));
  },
};
