import { TAU, mod, turnBy } from '../lib/math.js';
import { geo } from '../lib/tree.js';
import { finish } from '../lib/light.js';

// Lights the turns one by one from the bottom up, to check the tree map.
const TURN_TINTS = [[255, 0, 0], [255, 110, 0], [200, 200, 0], [0, 255, 0], [0, 200, 230], [0, 0, 255], [190, 0, 255], [255, 0, 120]];
const CALIBRATE = { step_s: 2.5 };
function calibrate(t, p) {
  const G = geo(p), last = G.length - 1;
  const wrap = a => mod(a + TAU / 2, TAU) - TAU / 2;
  // A new turn starts where the angle jumps back to 0, or to a whole turn if the wire runs the other way.
  const way = G.reduce((sum, L, i) => sum + (i ? turnBy(L.angle, G[i - 1].angle) : 0), 0) < 0 ? -1 : 1;
  const turns = [0];
  for (let i = 1; i <= last; i++) turns.push(turns[i - 1] + (way * G[i].angle < way * G[i - 1].angle ? 1 : 0));
  const lit = mod(Math.floor(t / p.step_s), turns[last] + 1);
  const fade = Math.min(1, mod(t, p.step_s) / 0.25);
  const out = G.map(({ angle: a }, i) => {
    const step = Math.max(0.02, Math.abs(wrap((G[i + 1] || G[i - 1] || G[i]).angle - a)));
    const line = Math.exp(-0.5 * (wrap(a) / (0.6 * step)) ** 2);
    if (turns[i] !== lit) return [3 + 60 * line, 3 + 60 * line, 3 + 60 * line];
    const half = Math.exp(-0.5 * (wrap(a - TAU / 2) / (0.6 * step)) ** 2);
    const tint = TURN_TINTS[lit % 8];
    return tint.map((c, k) => fade * (c * (1 - line - half) + 255 * line + [255, 140, 0][k] * half));
  });
  out[0] = [0, 200, 0]; out[last] = [200, 0, 0];
  return finish(out);
}

export default {
  id: 'calibrate',
  defaults: CALIBRATE,
  colors: calibrate,
};
