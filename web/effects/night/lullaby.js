import {
  ZTOP, addTo, awake, bulbId, chanceOf, dimmed, glimmer, glow, mix, mod, noise, onSurface, placesOf, slow, smooth,
} from '../helpers.js';

// A lullaby: lavender dusk, and one tired little star walking slowly up and
// down the tree; what it touches keeps glimmering rose for a while.
const LULLABY = { lavender: [13, 2, 24], rose: [24, 2, 9], star: [95, 62, 30], blush: [60, 8, 24], seed: 1155 };
function lullaby(t, p) {
  const G = placesOf(p), walk = s => onSurface(0.21 * s + 0.8 * Math.sin(0.09 * s), ZTOP * (0.48 - 0.4 * Math.cos(0.105 * s)) + 0.5 * Math.sin(0.9 * s));
  const out = G.map((L, i) => {
    const id = bulbId(p, i), lit = awake(t, p, id), px = mix(p.lavender, p.rose, chanceOf(id * 37)).map(v => v * lit * (0.35 + 0.65 * slow(t, p, id)));
    addTo(px, [40, 14, 44], glimmer(t, p, id, 5.5, 0.82));
    return px;
  });
  const every = 0.25;
  for (let k = Math.ceil((t - 11) / every); k * every < t; k++) {
    const age = t - k * every;
    glow(out, G, walk(k * every), 1.1, p.blush, 0.06 * smooth(Math.min(1, age / 1.5)) * (1 - age / 11) ** 1.5 * (0.5 + noise(p.seed + mod(k, 997), 0.7 * t)));
  }
  glow(out, G, walk(t), 0.95, p.star, 0.7 + 0.12 * Math.sin(1.3 * t));
  return dimmed(out);
}

export default {
  id: 'lullaby',
  mood: 'night',
  defaults: LULLABY,
  colors: lullaby,
};
