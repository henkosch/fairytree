/* What the online demo keeps in this browser: the show that is on, the brightness,
 * and the book of groups, profiles and recipes. On the server that is
 * server/storage/store.js.
 */
import { renamed } from '../../../effects/engine/former-names.js';
import { openBook } from '../../../effects/engine/catalogue/book.js';
import { FIRST as FIRST_ID, find, setOwn, shows } from '../../../effects/engine/catalogue/catalogue.js';
import { remembered } from '../storage.js';

/** A show here is { id, params }, `params` being only what was tuned; id null: the lights are off. */
export const FIRST = { id: FIRST_ID, params: {} };
const USUAL = {
  show: FIRST,
  last: FIRST, // what was on when the lights were switched off
  groups: { groups: [], rotate: false },
  profiles: [],
  recipes: [],
  brightness: 100,
  flashing: true,
};
/** Another tab may keep something, too: these are put together entry by entry (storage.js). */
const BY_ENTRY = { groups: 4, profiles: 1, recipes: 1 };

export function openKeeping() {
  const kept = remembered('magic-fairy-tree-demo', USUAL, BY_ENTRY);
  const own = () => ({ profiles: kept.get('profiles'), recipes: kept.get('recipes') });
  setOwn(own());
  let isStored = true;

  /** The book has changed: `what` is 'groups', 'profiles' or 'recipes'. */
  function save(what) {
    isStored = kept.set({ [what]: what === 'groups' ? book.kept() : book[what]() });
    book.take({ [what]: kept.get(what) }); // with what another tab has added
    setOwn(own());
  }
  const book = openBook({ groups: kept.get('groups'), ...own() }, { find, shows, save });

  const lastOne = () => (find(kept.get('last').id) ? kept.get('last') : FIRST);
  function beginVisit() {
    // A visit always starts with something to see.
    if (!find(kept.get('show').id)) kept.set({ show: lastOne() });
    // Kept by an older version, perhaps with settings that have other names now.
    const { id, params } = kept.get('show');
    kept.set({ show: { id, params: renamed(params, find(id).effect.defaults) } });
  }
  beginVisit();
  return {
    get: kept.get,
    set: kept.set,
    book,
    /** What was on before the lights were switched off, or the first show if that is gone. */
    lastOne,
    /** Whether there was room for the last change of the book. */
    get isStored() {
      return isStored;
    },
  };
}
