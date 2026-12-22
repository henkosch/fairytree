import { mod, clamp, smooth, lerp3 } from '../lib/math.js';
import { h01, noise, fbm3 } from '../lib/random.js';
import { geo, onSecond, bulbId } from '../lib/tree.js';
import { settle, glints, addTo } from '../lib/light.js';

// Mother-of-pearl: soft colours slide into each other as if the light fell
// on a shell from ever new directions, with slow glimmers on top.
const PEARL = { flow: 0.16, seed: 1055 };
const PEARL_TINTS = [[255, 60, 85], [255, 135, 50], [255, 195, 120], [60, 205, 150], [70, 120, 255], [185, 70, 255]];
function pearl(t, p) {
  const s = t * p.flow;
  return settle(geo(p).map(([, , x, y, z], i) => {
    const id = bulbId(p, i), bend = fbm3(p.seed, 0.16 * x + 0.5 * s, 0.16 * y, 0.11 * z - 0.4 * s);
    const film = 6 * mod(1.9 * bend + 0.03 * z + 0.35 * s + 0.12 * h01(id * 3), 1), k = Math.floor(film);
    const tint = lerp3(PEARL_TINTS[k % 6], PEARL_TINTS[(k + 1) % 6], smooth(film - k));
    const shine = smooth(clamp((fbm3(p.seed + 9, 0.24 * x - 1.6 * s, 0.24 * y + 1.1 * s, 0.17 * z + 1.3 * s) - 0.36) / 0.26, 0, 1));
    const px = tint.map(v => v * (0.06 + 0.8 * shine) * (1 - 0.35 * noise(p.seed + id, 1.2 * t)));
    addTo(px, [255, 225, 205], 0.8 * glints(t, p.seed * 100 + id * 5, 3.2, 0.3, 0.22, 0.45) * (0.25 + 0.75 * shine));
    return px;
  }));
}

export default {
  id: 'pearl',
  mood: 'calm',
  defaults: PEARL,
  colors: pearl,
  second: onSecond,
};
