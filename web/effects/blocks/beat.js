import { dist3, mod } from '../lib/math.js';
import { h01 } from '../lib/random.js';
import { ZTOP, onTrunk } from '../lib/tree.js';
import { hit } from '../lib/time.js';
import { choice, colors, number } from './settings.js';
import { pick, rise, soft } from './tools.js';

// The pulse of a tune: every beat the light jumps up and sinks back, strongest
// on the first of four. As a mask it makes the layers below dance.
// At most 116 beats a minute, and only one beat in a recipe: a tree flashing more than
// three times a second can harm some people.
const ACCENTS = [1, 0.7, 0.85, 0.7], CENTRE = onTrunk(0.4 * ZTOP);
export default {
  id: 'beat', blend: 'mask', strength: 0.8,
  settings: [colors('#ff1e6e', '#7828ff'), number('bpm', 50, 116, 1, 108), choice('shape', ['whole', 'up', 'out', 'sides']), number('linger', 0, 1, 0.05, 0.4)],
  paint(t, s, on) {
    const b = t * s.bpm / 60, now = Math.floor(b), sides = s.shape === 'sides', runs = s.shape === 'up' || s.shape === 'out';
    const pace = (s.shape === 'up' ? ZTOP : 18) / 2.5, w = soft(1.2, 1.4 * pace * s.bpm / 60);      // in LED spacings a beat
    for (let j = now - (runs ? 4 : 2); j <= now; j++) {
      const x = b - j, accent = ACCENTS[mod(j, 4)], tint = pick(s.colors, sides ? j : Math.floor(j / 4));   // a new colour every bar
      // It has gone out completely before it is forgotten, however long it lingers.
      const jump = accent * hit(x, 3.4 - 2.4 * s.linger) * (1 - rise(x, 1, 3)), run = accent * (1 - rise(x, 2.5, 5));
      on.leds.forEach((L, i) => {
        let v = jump;
        if (sides) v *= (0.5 + 0.5 * Math.cos(2 * L.angle + Math.PI * j)) ** 1.5;
        if (runs) {
          const e = (s.shape === 'up' ? L.z : dist3(L, CENTRE)) + 2 * w - pace * x, front = Math.exp(-0.5 * (e / w) ** 2);   // > 0: not reached yet
          v = run * (front + (e < 0 ? (0.1 + 0.7 * s.linger) * (1 - front) * Math.exp(e / (pace * (0.25 + 0.6 * s.linger))) : 0));
        }
        // Bulbs answer a beat more or less eagerly, each time others.
        if (v > 0.003) on.add(i, tint, v * (0.65 + 0.35 * h01((on.first + i) * 7 + j * 1009 + s.seed)));
      });
    }
  },
};
