import { TAU, mod, clamp, rgb, smooth } from '../lib/math.js';
import { ZTOP, geo, onSecond, onSurface } from '../lib/tree.js';
import { blank, glow, settle } from '../lib/light.js';

const COMETS = { background: [0, 0, 34], tail: [255, 110, 0], core: [0, 53, 32], lap_s: 10 };
function comets(t, p) {
  const phase = mod(4 + (200 / p.lap_s) * t, 40);
  const tile = [];
  for (let i = 0; i < 40; i++) {
    const d = mod(phase - i + 10, 40) - 10;
    const glow = Math.exp(-0.5 * (d / 1.35) ** 2);
    const u = clamp(d / 16, 0, 1);
    const tail = d >= 0 ? (1 - smooth(u)) ** 1.6 : glow;
    const light = 0.55 * tail + 0.45 * glow;
    tile.push(rgb(...[0, 1, 2].map(j => p.background[j] * (1 - light) + p.tail[j] * light + p.core[j] * glow)));
  }
  return [].concat(tile, tile, tile, tile, tile);
}

// Golden comets climbing the tree on a helix of their own.
function comets3d(t, p) {
  const G = geo(p), out = blank(p.background), turns = 4, du = 1.2 / 110;
  const path = u => onSurface(TAU * turns * u, ZTOP * u, 0.2);
  for (let c = 0; c < 5; c++) {
    const u = mod(t / p.lap_s + c / 5, 1);
    for (let j = 13; j >= 1; j--) if (u - j * du > 0) glow(out, G, path(u - j * du), 0.9, p.tail, 0.55 * (1 - j / 14) ** 1.6);
    glow(out, G, path(u), 1.0, p.tail, 0.9);
    glow(out, G, path(u), 0.7, p.core, 1);
  }
  return settle(out);
}

export default [{
  id: 'golden_comets',
  defaults: COMETS,
  colors: comets,
}, {
  id: 'golden_comets_3d',
  defaults: COMETS,
  colors: comets3d,
  second: onSecond,
}];
