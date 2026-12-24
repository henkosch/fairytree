/* The home (home.js), for everybody who has it for as long as the program runs: it can
 * be opened anew with other files, and they go on with the same object. That happens
 * when settings are restored from a file.
 *
 * From one moment to the next, with nothing in between, everything the home knew is
 * read again. What was still under way in the one before cannot write into the new
 * files. Only the player goes on, so no lights are given back that hang on the tree
 * before and after; those would shine as they like for a moment, also where somebody
 * has switched them off.
 */
import { log } from '../../shared/node/log.js';
import { openHome } from './home.js';

/** `about` is what openHome needs; `open` so tests can bring their own.
 *
 * reopen(change, takeBack)   `change()` writes the other files. If that is an error nothing has changed, and everything
 *                            goes on with the old ones. `takeBack()` writes those before again, if no home can be
 *                            opened with the new ones. Resolves when all strings play, or to that error */
export function openReloadableHome(store, about, open = openHome) {
  const home = open(store, about);
  async function reopen(change, takeBack) {
    // First what is only in the memory yet: it must not come after the change.
    home.saveNow();
    change();
    const before = home.trees().map(({ id }) => id);
    home.letGo();
    let failure = null;
    try {
      Object.assign(home, open(store, about));
    } catch (e) {
      log('no tree can be played with these files, back to those before:', e.stack);
      takeBack();
      Object.assign(home, open(store, about));
      failure = e;
    }
    for (const id of before.filter(one => !home.treeOf(one))) about.player.closeTree(id);
    if (about.plays) await home.play();
    if (failure) throw failure;
  }
  return Object.assign(home, { reopen });
}
