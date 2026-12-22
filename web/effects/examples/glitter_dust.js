import { bulbId, geo, h01, lerp3, rise, settle } from 'magic-fairy-tree';

// Sparks at places and moments nobody can foretell, and still the same on
// every string and every screen: chance comes from numbers, not from Math.random().
export default {
  title: { en: 'Glitter Dust', hu: 'Csillámpor' },
  defaults: { night: [10, 0, 30], warm: [255, 200, 120], cold: [120, 170, 255], every_s: 5, fade_s: 1.6, seed: 11 },
  colors(t, p) {
    return settle(geo(p).map((L, i) => {
      const id = bulbId(p, i) + 1000 * p.seed;  // another seed: other sparks
      const turns = t / p.every_s + h01(id);  // each bulb has a clock of its own
      const n = Math.floor(turns);  // how often it has gone round
      const age = (turns - n) * p.every_s;  // seconds since its last turn began
      const px = [...p.night];
      if (h01(id + 7919 * n) < 0.5) {  // heads or tails: does it spark this time?
        const level = rise(age, 0, 0.15) * (1 - rise(age, 0.15, p.fade_s));
        const colour = lerp3(p.warm, p.cold, h01(id + 31 * n));
        for (let c = 0; c < 3; c++) px[c] += colour[c] * level;
      }
      return px;
    }));
  },
};
