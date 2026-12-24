/* The ways to a new effect of layers: empty, by chance, from a file, or from one of ours. */
import { fromRecipe } from '../../../effects/engine/recipes/layers.js';
import { checkRecipe, newLayer } from '../../../effects/engine/recipes/recipe.js';
import { surprise } from '../../../effects/engine/recipes/surprise.js';
import { shows } from '../../../effects/engine/catalogue/catalogue.js';
import { flashes } from '../../../effects/engine/flashing.js';
import { NEW } from '../../../effects/engine/catalogue/recipes.js';
import { button, el } from '../../ui/dom.js';
import { thumb } from '../../tree3d/drawn.js';
import { t } from '../../ui/i18n.js';
import { titleOf } from '../../ui/names.js';
import { keyed } from '../../ui/rebuild.js';
import { importRecipe } from './files.js';
import { anySeed } from './layers.js';
import { freeRecipeName, recipeOf } from './workbench.js';

const MEASURED_S = 20; // how much of a surprise is looked at to say whether it flashes

/** `begin(recipe, how)` works on a new one (workbench.js), `take(id)` on one of ours. `refuse(sentences)` says what
 * is wrong with a file. `isOpen()`: the lab is still there. */
export function openBeginnings({ bench, begin, take, refuse, isOpen }) {
  let surprises = anySeed();
  const empty = () =>
    begin(
      { id: NEW, name: freeRecipeName(t('lab.unnamed')), layers: [newLayer('background', anySeed())] },
      { as: 'empty' },
    );
  /** One in fifty flashes. Nobody asked for that: another one takes its place. */
  async function surpriseMe() {
    for (let isInstead = false; ; isInstead = true) {
      surprises++;
      const made = surprise(surprises, t('lab.surprise_name', { n: surprises % 1000 }));
      begin(checkRecipe({ ...made, id: NEW }).recipe, { as: 'chance', isInstead });
      const { recipe } = bench.now;
      const isFlashing = await flashes(fromRecipe(recipe), {}, MEASURED_S);
      if (!isFlashing || bench.now.recipe !== recipe || !isOpen()) return;
    }
  }
  function templates() {
    const ours = shows().filter(show => !show.name && recipeOf({ effect: show.effect, base: show.params }));
    const buttons = ours.map(show =>
      el('button', { type: 'button', onclick: () => take(show.id) }, thumb(show), el('b', {}, titleOf(show.id))),
    );
    return el('div', { className: 'blocks templates' }, ...buttons);
  }
  return {
    surpriseMe,
    draw() {
      const ways = [
        keyed('empty', button(t('lab.empty'), empty, 'plain main')),
        keyed('surprise', button(t('lab.surprise'), surpriseMe)),
        button(t('lab.import'), () => importRecipe({ begin, refuse })),
      ];
      return [
        el('p', { className: 'lead' }, t('lab.intro')),
        el('div', { className: 'row ways' }, ...ways),
        el('h3', {}, t('lab.templates')),
        el('p', { className: 'note' }, t('lab.templates_note')),
        templates(),
      ];
    },
  };
}
