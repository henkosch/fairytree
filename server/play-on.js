/* The way of every choice somebody makes on a page: from a request (api.js) to one
 * tree or to several (choosing.js). Several play it in step: the same show with
 * the same start on the clock all processes share. */
import { isMeasuring } from '../player/effects.js';
import { now } from '../common/clock.js';
import { log } from '../common/log.js';
import { tidy } from '../web/shared/settings.js';
import { Refused } from './http.js';

/** When they all begin: with the first of them that has the show on already, or else now.
 * For one tree there is nothing to be said. */
function commonStart(trees, id) {
  if (trees.length < 2) return undefined;
  const ahead = id === null ? undefined : trees.find(tree => tree.shown().id === id);
  return ahead ? ahead.shownSince() : now();
}
/** Whether it may be played with these settings. Undefined: newer ones came meanwhile, and they decide. */
async function mayPlay(home, show, params) {
  if (home.mayFlash()) return true;
  try {
    return !await home.own.wouldFlash(show, params, { tuning: true });
  } catch (e) {
    if (e.replaced) return undefined;
    throw e.problem ? new Refused(400, 'broken settings') : e;
  }
}

/** Puts a show on (of the catalogue, null for lights off), with these changes to its settings.
 * Whoever chooses something on one of the trees meanwhile wins there. */
export async function playOn(home, trees, show, changes, { goOn }) {
  const id = show ? show.id : null, choices = trees.map(tree => ({ tree, choice: tree.chooseShow() }));
  let params = changes;
  if (show && !isMeasuring(id)) {
    params = tidy(changes, show.effect.defaults, { ...show.effect.defaults, ...show.params });
    const may = await mayPlay(home, show, params);
    if (may === undefined) return;
    if (!may) throw new Refused(403, 'flashing');
  }
  const left = choices.filter(({ choice }) => choice.isLatest()), itsTrees = left.map(({ tree }) => tree);
  if (itsTrees.some(tree => tree.shown().id !== id)) log(show ? `show ${id}` : 'lights off');
  const from = commonStart(itsTrees, id);
  for (const { choice } of left) choice.put(id, params, { from, goOn });
}

/** Lights on or off. On brings back what was on, on each tree its own. */
export function switchAll(trees, on) {
  log(on ? 'lights on' : 'lights off');
  const together = trees.length > 1 ? now() : undefined;
  for (const tree of trees) {
    // In step with one that shows the same already.
    const alike = together && on && trees.find(other => other.shown().id === tree.shownBefore().id);
    tree.switchLights(on, { from: alike ? alike.shownSince() : together });
  }
}
