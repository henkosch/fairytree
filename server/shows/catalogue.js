/* What can be put on the trees: the catalogue (effects/engine/catalogue/catalogue.js), with
 * the effects as they are now (shared/node/hot-reload.js), and with those that somebody made
 * (own-shows.js). The server draws none of them: it knows what they are called, what can be
 * set, and whether they flash.
 */
import { loadFresh } from '../../shared/node/hot-reload.js';

let catalogue;                           // the module in use
let own = {};                            // the owner's profiles, recipes and effects
await loadFresh(['effects/engine/catalogue/catalogue.js'], ([loaded]) => {
  loaded.setOwn(own);
  catalogue = loaded;
});

export function setOwn(lists) {
  own = lists;
  catalogue.setOwn(own);
}
export const find = id => catalogue.find(id);
export const shows = () => catalogue.shows();
export const isMeasuring = id => catalogue.isMeasuring(id);
