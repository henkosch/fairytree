/* Addresses that carry something: a show with its colours, the tree of the
 * picture, or a program for the effect editor.
 */
import { find } from '../../effects/engine/catalogue/catalogue.js';
import { treeChoiceIn } from '../../shared/tree-choice.js';
import { changed, codeIn, fromLink, settings, toLink } from '../../effects/engine/catalogue/settings.js';
import { openToAll, thisPage } from '../ui/addresses.js';

/** `showTree(changes, keep)` puts another tree up, `openCode()` shows the program of the address in the
 * editor, `redraw()` draws the page anew. */
export function openLinks({ realTree, picture, current, showTree, openCode, redraw }) {
  let forgotten = ''; // the last hash that was taken out of the address
  /** What came with a link is played once: after a reload it must not take the place of what was made of it. */
  function forget() {
    if (!location.hash) return;
    forgotten = location.hash;
    history.replaceState(history.state, '', location.pathname + location.search);
  }
  return {
    /** The news of the current show. */
    hear(what) {
      if (what === 'chosen') forget();
    },
    forget,
    /** One step back the address may still have the link that something was made of meanwhile. */
    forgetOld() {
      if (location.hash === forgotten) forget();
    },
    /** To a show. Nobody else has a profile: the link says what it is made of. What only this server knows,
     * an effect somebody wrote here, needs a link to it. */
    of({ effect, base, params, name }) {
      const page = find(effect.id)?.titles ? thisPage() : openToAll(realTree.connection);
      const changes = changed(settings({ effect, base, params }), effect.defaults);
      return `${page}#${toLink(effect.id, changes, name)}${picture.link()}`;
    },
    /** To a page that everybody can open, with this after the #. */
    carrying: word => `${openToAll(realTree.connection)}#${word}${picture.link()}`,
    /** Does what the address says. `blend` is how long the show blends in. */
    async open(blend) {
      const tree = treeChoiceIn(location.hash);
      if (tree) showTree(tree, false);
      if (codeIn(location.hash)) return openCode();
      const link = fromLink(location.hash);
      const show = link && find(link.id);
      if (!show) return;
      await current.playLinked(show.id, link.for(show.effect.defaults), { name: link.name, blend });
      redraw();
    },
  };
}
