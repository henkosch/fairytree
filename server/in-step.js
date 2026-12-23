/* What somebody chooses for several trees at once. They play it in step: the same
 * show with the same start on the clock all processes share. */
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

/** Puts a show on (of the catalogue, null for lights off), with these changes to its settings.
 * When nothing may flash it is measured first; whoever chooses something meanwhile wins. */
export async function choose(home, trees, show, changes, { goOn }) {
  const id = show ? show.id : null;
  const choices = trees.map(tree => ({ tree, isLatest: tree.nextChoice() }));
  let params = changes;
  if (show && !isMeasuring(id)) {
    params = tidy(changes, show.effect.defaults, { ...show.effect.defaults, ...show.params });
    try {
      const mustNot = !home.mayFlash() && await home.own.flashes(show, params, { tuning: true });
      if (mustNot) throw new Refused(403, 'flashing');
    } catch (e) {
      if (e.replaced) return;                    // newer settings came: they decide
      throw e.problem ? new Refused(400, 'broken settings') : e;
    }
  }
  const left = choices.filter(({ isLatest }) => isLatest()).map(({ tree }) => tree);
  if (left.some(tree => tree.shown().id !== id)) log(show ? `show ${id}` : 'lights off');
  const from = commonStart(left, id);
  for (const tree of left) tree.choose(id, params, { from, goOn });
}

/** Lights on or off. On brings back what was on, on each tree its own. */
export function switchLights(trees, on) {
  log(on ? 'lights on' : 'lights off');
  const together = trees.length > 1 ? now() : undefined;
  for (const tree of trees) {
    // In step with one that shows the same already.
    const alike = together && on && trees.find(other => other.shown().id === tree.shownBefore().id);
    tree.switchLights(on, { from: alike ? alike.shownSince() : together });
  }
}
