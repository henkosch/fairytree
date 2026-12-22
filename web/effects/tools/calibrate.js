import { TAU, N, mod } from '../lib/math.js';
import { tree } from '../lib/tree.js';
import { finish } from '../lib/light.js';

// Lights the turns one by one from the bottom up, to check the tree map.
const TURN_TINTS = [[255, 0, 0], [255, 110, 0], [200, 200, 0], [0, 255, 0], [0, 200, 230], [0, 0, 255], [190, 0, 255], [255, 0, 120]];
const CALIBRATE = { step_s: 2.5 };
function calibrate(t, p) {
  const wrap = a => mod(a + TAU / 2, TAU) - TAU / 2;
  const turns = [0];
  for (let i = 1; i < N; i++) turns.push(turns[i - 1] + (tree[i][1] < tree[i - 1][1] ? 1 : 0));
  const lit = mod(Math.floor(t / p.step_s), turns[N - 1] + 1);
  const fade = Math.min(1, mod(t, p.step_s) / 0.25);
  const out = tree.map(([, a], i) => {
    const step = Math.max(0.02, Math.abs(wrap(tree[i < N - 1 ? i + 1 : i - 1][1] - a)));
    const line = Math.exp(-0.5 * (wrap(a) / (0.6 * step)) ** 2);
    if (turns[i] !== lit) return [3 + 60 * line, 3 + 60 * line, 3 + 60 * line];
    const half = Math.exp(-0.5 * (wrap(a - TAU / 2) / (0.6 * step)) ** 2);
    const tint = TURN_TINTS[lit % 8];
    return tint.map((c, k) => fade * (c * (1 - line - half) + 255 * line + [255, 140, 0][k] * half));
  });
  out[0] = [0, 200, 0]; out[N - 1] = [200, 0, 0];
  return finish(out);
}

export default {
  id: 'calibrate',
  defaults: CALIBRATE,
  colors: calibrate,
};
