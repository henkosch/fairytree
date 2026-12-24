/* The way of every choice somebody makes on a page: from a request (api.js) to one
 * tree or to several (choosing.js). Several play it in step: the same show with
 * the same start on the clock all processes share. */
import { find, isMeasuring } from '../player/effects.js';
import { now } from '../shared/node/clock.js';
import { log } from '../shared/node/log.js';
import { tidy } from '../effects/engine/catalogue/settings.js';
import { Refused } from './http.js';

/** When they all begin: with the first of them that has the show on already, or else now.
 * For one tree there is nothing to be said. */
function commonStart(trees, id) {
  if (trees.length < 2) return undefined;
  const ahead = id === null ? undefined : trees.find(tree => tree.shown().id === id);
  return ahead ? ahead.shownSince() : now();
}
/** Of the changes to a show's settings those that it knows, and as far as they may go. */
const tidyFor = ({ effect, params }, changes) => tidy(changes, effect.defaults, { ...effect.defaults, ...params });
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
    params = tidyFor(show, changes);
    const may = await mayPlay(home, show, params);
    if (may === undefined) return;
    if (!may) throw new Refused(403, 'flashing');
  }
  const left = choices.filter(({ choice }) => choice.isLatest()), itsTrees = left.map(({ tree }) => tree);
  if (itsTrees.some(tree => tree.shown().id !== id)) log(show ? `show ${id}` : 'lights off');
  const from = commonStart(itsTrees, id);
  for (const { choice } of left) choice.put(id, params, { from, goOn });
}

/** Plays a show of the catalogue with these changes to its settings, or without one what is on, for so many seconds, as
 * bright as `brightness` says if it does. Then all is as before (moment.js). */
export async function playForAMoment(home, trees, { show, changes = {}, brightness, seconds }) {
  if (trees.some(tree => isMeasuring(tree.shown().id))) throw new Refused(409, 'measuring');
  const choices = trees.map(tree => ({ tree, choice: tree.chooseMoment() })), wanted = [];
  // One after the other: of two questions about the same effect at once only the newer one is answered.
  for (const { tree, choice } of choices) {
    const { id, params } = show ? { id: show.id, params: tidyFor(show, changes) } : tree.meantForAMoment();
    const may = id === undefined || await mayPlay(home, find(id), params);
    if (may === false) throw new Refused(403, 'flashing');
    if (may) wanted.push({ choice, id, params });
  }
  const from = trees.length > 1 ? now() : undefined, left = wanted.filter(({ choice }) => choice.isLatest());
  if (left.length) log(`for ${seconds} s:`, ...left.map(({ id = 'what is on' }) => id));
  for (const { choice, id, params } of left) choice.begin({ id, params, brightness, seconds, from });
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
