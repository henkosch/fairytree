/* If nothing may flash, everything that is to be seen has to be known not to. Here is
 * the rule for what is not, the same on the server and in the online demo: it is held
 * back, and something harmless is seen in its place until it is checked. Then it is
 * seen as it is meant, or something else takes its place.
 */
import { FIRST } from './catalogue.js';
import { same } from './settings.js';

/** What could not be checked is tried again after so long. */
const AGAIN_MS = 60e3;

/** What is seen of a show that is wanted, { id, params }: the show itself, or while it is held back its effect
 * with the settings that came with it, or the first show, or lights off (id null).
 *
 * `find` is the catalogue's, and `mayPlay(show, params)` says whether a show may be seen with these settings.
 * The same `params` object comes back only if it is the show itself. */
export function seenOf({ id, params }, { find, mayPlay }) {
  const show = id === null ? null : find(id);
  if (!show || mayPlay(show, params)) return { id, params };
  const harmless = [find(show.effect.id), find(FIRST)].find(one => one && mayPlay(one, {}));
  return { id: harmless?.id ?? null, params: {} };
}

/** Finds out about what is held back.
 *
 * show        { get(), isHeldBack(), renewed() }: what is wanted, and that it is to be seen as it is meant
 * wouldFlash  whether a show of the catalogue flashes with these settings (own-flash-checks.js)
 * replace()   puts something else in its place
 */
export function openHeldBack({ show, find, wouldFlash, replace, again_ms = AGAIN_MS }) {
  let timer = null;
  let isClosed = false;

  /** Resolves when it is known, or when that did not work. */
  async function check() {
    clearTimeout(timer);
    if (!show.isHeldBack()) return;
    const { id, params } = show.get();
    // Nothing is said against a show that could not be checked: it stays held back.
    const flashes = await wouldFlash(find(id), params).catch(() => null);
    if (isClosed) return;
    // By what plays then, not by what was chosen: a choice that was refused meanwhile leaves this one on.
    const now = show.get();
    if (now.id !== id || !same(now.params, params)) return;
    // It may have been found out in another way meanwhile, and nobody was told.
    if (flashes === false || !show.isHeldBack()) show.renewed();
    else if (flashes) replace();
    else checkLater();
  }
  function checkLater() {
    clearTimeout(timer);
    timer = setTimeout(check, again_ms);
    timer.unref?.(); // Node does not stay for that
  }
  return {
    check,
    close() {
      isClosed = true;
      clearTimeout(timer);
    },
  };
}
