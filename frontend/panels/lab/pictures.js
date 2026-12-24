/* The small pictures of the layers and of the building blocks. */
import { fromRecipe } from '../../../effects/engine/recipes/layers.js';
import { NEW } from '../../../effects/engine/catalogue/recipes.js';
import { el } from '../../ui/dom.js';
import { thumb } from '../../tree3d/drawn.js';

const SOON_MS = 250; // after a slider was moved

/** A layer as a show, as it looks by itself. */
function alone(layer) {
  const layers = [{ ...layer, blend: 'add', strength: 1, hidden: false }];
  return { id: NEW, name: layer.block, effect: fromRecipe({ id: NEW, name: 'x', layers }), params: {} };
}
/** The picture of a layer. The controls come first: a slow phone should not wait for the pictures. */
export function pictureOf(layer) {
  const place = el('span', { className: 'thumb' });
  setTimeout(() => {
    if (place.isConnected) place.replaceChildren(thumb(alone(layer)));
  });
  return place;
}

/** The pictures of the layers in the list, by their number. */
export function openPictures() {
  const places = new Map();
  let timer = 0;
  return {
    make(k, layer) {
      places.set(k, pictureOf(layer));
      return places.get(k);
    },
    /** Draws one again in a moment, without the controls under the finger. `layerNow()` is the layer then. */
    refresh(k, layerNow) {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const layer = layerNow();
        const place = places.get(k);
        if (layer && place?.isConnected) place.replaceChildren(thumb(alone(layer)));
      }, SOON_MS);
    },
    close: () => clearTimeout(timer),
  };
}
