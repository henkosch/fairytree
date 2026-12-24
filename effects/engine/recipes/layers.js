/* Effects made of layers. fromRecipe() turns a recipe (plain data, see
 * recipe.js) into an ordinary effect: each layer is painted by its block, then
 * laid over the ones below. Nothing in a recipe is ever run.
 */
import { BLOCKS } from '../blocks/index.js';
import { canvasOf } from '../blocks/canvas.js';
import { blank, dimmed, rise, settle } from '../../helpers.js';
import { checkRecipe } from './recipe.js';

/** What is brighter than 1 counts as 1. */
const full = share => (share < 1 ? share : 1);
/** How a layer changes what lies `below` it, for each part (red, green, blue) of each LED. `light` is the layer's own,
 * and `covers`, 0 to 1, how much of the LED it hides. At strength 0 nothing changes, and all
 * of it is smooth: a light that fades in uncovers or hides gradually. */
const BLEND = {
  add: (below, light, covers, strength) => below + strength * light,
  cover: (below, light, covers, strength) => below * (1 - strength * covers) + strength * light,
  multiply: (below, light, covers, strength) => below * (1 - strength + strength * full(light / 255)),
  mask: (below, light, covers, strength) => below * (1 - strength + strength * covers),
};
/** Lays what is on a canvas over the picture. */
function lay(picture, { light }, blend, strength) {
  picture.forEach((colour, index) => {
    const at = 4 * index, covers = full(light[at + 3]);
    for (let part = 0; part < 3; part++) colour[part] = blend(colour[part], light[at + part], covers, strength);
  });
}
/** Warm light dims like a candle, not like a lamp: its blue and green fade first. The
 * LEDs show dim green too strongly, and a weak gold would look greenish. */
function candled(colour) {
  const [red, green, blue] = colour;
  if (red <= green || green <= blue || red >= 255) return colour;
  const warm = rise(red - green, 0, 0.12 * red) * rise(green - blue, 0, 0.25 * red);
  return [
    red,
    green * (1 - warm * (1 - (red / 255) ** 0.3)),
    blue * (1 - warm * (1 - (red / 255) ** 1.2)),
  ];
}
const toRgb = hex => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16));

/** Everything about a recipe that does not change while it is drawn. */
function prepare(recipe) {
  const shown = recipe.layers.filter(layer => !layer.hidden);
  const layers = shown.map((layer, k) => ({
    block: BLOCKS.find(block => block.id === layer.block),
    settings: {
      ...layer,
      colors: layer.colors.map(toRgb),
      alike: shown.filter(other => other.block === layer.block).length,
    },
    // The lowest one has nothing to hide or reveal, and would only be black.
    blend: BLEND[k > 0 ? layer.blend : 'add'],
  }));
  // By night everything stays dim, whatever the layers add up to.
  const finished = recipe.mood === 'night' ? dimmed : settle;
  return (time, string) => {
    const picture = blank({ string }, [0, 0, 0]);
    for (const { block, settings, blend } of layers) {
      const canvas = canvasOf(string);
      block.paint(time, settings, canvas);
      lay(picture, canvas, blend, settings.strength);
    }
    return finished(picture.map(candled));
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
    if (!painters.has(recipe)) {
      const good = checkRecipe(recipe).recipe;
      painters.set(recipe, good ? prepare(good) : painters.get(own));
    }
    return painters.get(recipe);
  }
  return {
    id: own.id,
    mood: own.mood,
    defaults: { recipe: own },
    colors(time, { recipe, string = 1 }) {
      const isRecipe = typeof recipe === 'object' && recipe !== null;
      return painterOf(isRecipe ? recipe : own)(time, string);
    },
  };
}
