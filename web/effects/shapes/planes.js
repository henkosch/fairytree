import { mod } from '../lib/math.js';
import { ZTOP, geo } from '../lib/tree.js';
import { blank, settle } from '../lib/light.js';

// Planes of coloured light slice through the tree from every angle, with
// a short afterglow; every so often they level out and race upwards.
const PLANES = { colors_1: [0, 220, 255], colors_2: [255, 0, 170], colors_3: [255, 170, 0], width_leds: 1.2, sweep_leds: 10, sync_every_s: 30, sync_s: 8 };
function planes(t, p) {
  const G = geo(p), out = blank(p, [0, 0, 0]), tints = [p.colors_1, p.colors_2, p.colors_3];
  const cycle = Math.floor(t / p.sync_every_s), local = t - cycle * p.sync_every_s - (p.sync_every_s - p.sync_s);
  const sync = local < 0 ? 0 : Math.min(1, local / 1.2, (p.sync_s - local) / 1.2);
  for (let j = 0; j < 3; j++) {
    for (const [lag, weight] of [[0, 1], [0.08, 0.4], [0.16, 0.18], [0.24, 0.08]]) {
      const s = t - lag;
      const phi = s * 0.35 * (1 + 0.3 * j) * (j % 2 ? 1 : -1) + j * 2.1;
      let theta = 0.9 + 0.5 * Math.sin(s * 0.23 + j * 1.7);
      let offset = p.sweep_leds * Math.sin(s * 0.7 * (1 + 0.2 * j) + j);
      if (sync > 0) {
        theta *= 1 - sync;
        const race = mod((local - lag) * 12 + j * (ZTOP + 6) / 3, ZTOP + 6) - ZTOP / 2 - 3;
        offset += (race - offset) * sync;
      }
      const n = [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
      for (let i = 0; i < G.length; i++) {
        const L = G[i], d = n[0] * L[2] + n[1] * L[3] + n[2] * (L[4] - ZTOP / 2) - offset;
        if (Math.abs(d) > 3.5 * p.width_leds) continue;
        const w = weight * Math.exp(-0.5 * (d / p.width_leds) ** 2);
        for (let c = 0; c < 3; c++) out[i][c] += tints[j][c] * w;
      }
    }
  }
  return settle(out);
}

export default {
  id: 'planes',
  mood: 'party',
  flashes: true,
  defaults: PLANES,
  colors: planes,
};
