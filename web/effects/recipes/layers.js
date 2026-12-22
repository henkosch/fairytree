/* Effects made of layers. fromRecipe() turns a recipe (plain data, see
 * recipe.js) into an ordinary effect: each layer is painted by its block, then
 * laid over the ones below. Nothing in a recipe is ever run.
 */
import { BLOCKS } from '../blocks/index.js';
import { canvasOf } from '../blocks/canvas.js';
import { dimmed } from '../lib/dim.js';
import { settle } from '../lib/light.js';
import { clamp, smooth } from '../lib/math.js';
import { checkRecipe } from './recipe.js';

/** 0 and 1 as they are, and what is brighter counts as 1. */
const full = v => (v < 1 ? v : 1);
// Each lays the light of a layer (r, g, b, cover for each LED) over `out`
// (r, g, b for each LED). At strength 0 nothing changes, and all of it is
// smooth: a light that fades in uncovers or hides gradually.
const LAY = {
  add(out, light, strength) {
    for (let i = 0, j = 0; i < out.length; i += 3, j += 4) for (let c = 0; c < 3; c++) out[i + c] += strength * light[j + c];
  },
  cover(out, light, strength) {
    for (let i = 0, j = 0; i < out.length; i += 3, j += 4) {
      const kept = 1 - strength * full(light[j + 3]);
      for (let c = 0; c < 3; c++) out[i + c] = out[i + c] * kept + strength * light[j + c];
    }
  },
  multiply(out, light, strength) {
    for (let i = 0, j = 0; i < out.length; i += 3, j += 4) for (let c = 0; c < 3; c++) out[i + c] *= 1 - strength + strength * full(light[j + c] / 255);
  },
  mask(out, light, strength) {
    for (let i = 0, j = 0; i < out.length; i += 3, j += 4) {
      const kept = 1 - strength + strength * full(light[j + 3]);
      for (let c = 0; c < 3; c++) out[i + c] *= kept;
    }
  },
};
/** Warm light dims like a candle, not like a lamp: its blue and green fade first. The
 * LEDs show dim green too strongly, and a weak gold would look greenish. */
function candled(px) {
  const [r, g, b] = px;
  if (r <= g || g <= b || r >= 255) return px;
  const warm = smooth(clamp((r - g) / (0.12 * r), 0, 1)) * smooth(clamp((g - b) / (0.25 * r), 0, 1));
  px[1] = g * (1 - warm * (1 - (r / 255) ** 0.3));
  px[2] = b * (1 - warm * (1 - (r / 255) ** 1.2));
  return px;
}
const toRgb = hex => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16));

/** Everything about a recipe that does not change while it is drawn. */
function prepare(recipe) {
  const layers = recipe.layers.filter(l => !l.hidden).map((layer, k, all) => ({
    block: BLOCKS.find(b => b.id === layer.block),
    settings: { ...layer, colors: layer.colors.map(toRgb), alike: all.filter(l => l.block === layer.block).length },
    // The lowest one has nothing to hide or reveal, and would only be black.
    lay: LAY[k ? layer.blend : 'add'],
  }));
  // By night everything stays dim, whatever the layers add up to.
  const finish = recipe.mood === 'night' ? dimmed : settle;
  return (t, n) => {
    const out = new Float64Array(3 * canvasOf(n).leds.length);
    for (const { block, settings, lay } of layers) {
      const on = canvasOf(n);
      block.paint(t, settings, on);
      lay(out, on.light, settings.strength);
    }
    return finish(Array.from({ length: out.length / 3 }, (_, i) => candled([out[3 * i], out[3 * i + 1], out[3 * i + 2]])));
  };
}

/** An effect (docs/contracts/effects.md) that draws a recipe. A bad recipe is an
 * error here, at once, and never while drawing. Its only parameter is the
 * recipe itself, so the lab changes it while it plays; one that is no good
 * changes nothing. */
export function fromRecipe(input) {
  const { recipe: own, problems } = checkRecipe(input);
  if (!own) throw new Error('not a good recipe: ' + problems.map(p => JSON.stringify(p)).join(' '));
  const painters = new WeakMap([[own, prepare(own)]]);
  function painterOf(recipe) {
    if (!painters.has(recipe)) { const good = checkRecipe(recipe).recipe; painters.set(recipe, good ? prepare(good) : painters.get(own)); }
    return painters.get(recipe);
  }
  return {
    id: own.id,
    mood: own.mood,
    defaults: { recipe: own },
    colors: (t, p) => painterOf(typeof p.recipe === 'object' && p.recipe || own)(t, p.string || 1),
  };
}
