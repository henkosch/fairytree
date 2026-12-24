/* The page of the examples, and of our own effects to look into. */
import { shows } from '../../../../effects/engine/catalogue/catalogue.js';
import { el } from '../../../ui/dom.js';
import { thumb } from '../../../tree3d/drawn.js';
import { t } from '../../../ui/i18n.js';
import { titleOf } from '../../../ui/names.js';
import { EXAMPLES } from '../lists.js';

/** `ways` are those to something to work on (ways.js); `seen()` is told that somebody has opened an example. */
export function examplesPage({ ways, seen }) {
  function exampleButton(name) {
    const words = [el('b', {}, t(`code.examples.${name}.title`)), el('span', {}, t(`code.examples.${name}.text`))];
    function open() {
      seen();
      ways.example(name);
    }
    return el('button', { type: 'button', className: 'item', onclick: open }, ...words);
  }
  const isProgram = show => !show.name && !show.titles && !show.effect.defaults.recipe;
  function effectButton(show) {
    return el(
      'button',
      { type: 'button', onclick: () => ways.inside(show.id) },
      thumb(show),
      el('b', {}, titleOf(show.id)),
    );
  }
  /** Many pictures: they are made when somebody opens it. */
  function insideOurs() {
    const ours = el('div', { className: 'blocks' });
    const details = el(
      'details',
      {},
      el('summary', {}, t('code.inside')),
      el('p', { className: 'note' }, t('code.inside_note')),
      ours,
    );
    details.ontoggle = () => {
      if (details.open && !ours.children.length) ours.replaceChildren(...shows().filter(isProgram).map(effectButton));
    };
    return details;
  }
  return { draw: () => [el('div', { className: 'code-list' }, ...EXAMPLES.map(exampleButton)), insideOurs()] };
}
