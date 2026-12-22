import { mod, clamp } from '../lib/math.js';
import { blank, finish } from '../lib/light.js';

// Finds the dimmest value each colour of the LEDs can still show: from the
// controller up, blocks of 15 LEDs (fewer on a short string) at rising values
// of one colour, parted by a grey LED. Red, green, blue, then all three, each
// for step_s.
const LEVELS = { values: [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20], step_s: 10, marker: [40, 40, 40] };
function levels(t, p) {
  const channel = mod(Math.floor(t / p.step_s), 4), out = blank(p, [0, 0, 0]);
  const block = clamp(Math.floor(out.length / p.values.length), 2, 16);
  p.values.forEach((v, k) => {
    if (k * block < out.length) out[k * block] = p.marker.slice();
    for (let i = k * block + 1; i < Math.min((k + 1) * block, out.length); i++) out[i] = [0, 1, 2].map(c => (channel === 3 || channel === c) ? v : 0);
  });
  return finish(out);
}

export default {
  id: 'levels',
  defaults: LEVELS,
  colors: levels,
};
