/* The cards of the trees to choose from, each with a small picture. */
import { el } from '../../ui/dom.js';
import { samples } from '../../own/samples.js';
import { pictureOf, tidyTreeChoice } from '../../../shared/tree-choice.js';
import { READY } from '../../../shared/trees/ready.js';
import { sketch } from './sketch.js';

const NAMES = {
  living: 'tree.living',
  parker: 'tree.parker',
  slim: 'tree.slim',
  wide: 'tree.wide',
  small: 'tree.small',
  big: 'tree.big',
  stacked: 'tree.stacked',
  top: 'tree.top',
  loose: 'tree.loose',
  dense: 'tree.dense',
  spiral: 'tree.spiral',
};
const drawn = new Map(); // the small pictures, by the tree and its row: they are asked for often

/** One card. `place` tells the rows apart, for a picture can only be in one of them. */
export function card({ place = '', key, layout, looks, name, pressed, onclick }, t) {
  const sizes = layout.strings.map(s => s.points.length);
  const alike = sizes.every(n => n === sizes[0]);
  const id = place + key;
  const is = JSON.stringify([looks, READY[key] ? '' : layout]);
  if (drawn.get(id)?.is !== is)
    drawn.set(id, { is, canvas: sketch({ layout, high: looks.high, base: looks.base }, looks.kind) });
  const b = el(
    'button',
    { type: 'button', onclick },
    drawn.get(id).canvas,
    el('b', {}, name),
    el(
      'small',
      {},
      t('tree.lights', { n: alike && sizes.length > 1 ? `${sizes.length} × ${sizes[0]}` : sizes.join(' + ') }),
    ),
  );
  b.setAttribute('aria-pressed', pressed);
  return b;
}
/** Every sample: { key, name, treeChoice }, one's own first. */
export const allSamples = t => [
  ...samples().map(one => ({ key: one.id, name: one.name, treeChoice: one })),
  ...Object.keys(READY).map(id => ({ key: id, name: t(NAMES[id]), treeChoice: tidyTreeChoice({ tree: id }) })),
];
/** A row of all samples, for making something of one: `choose(key, treeChoice)`. */
export function sampleRow({ place, chosen, choose }, t) {
  const row = el(
    'div',
    { className: 'shapes', role: 'group' },
    ...allSamples(t).map(({ key, name, treeChoice }) =>
      card(
        {
          place,
          key,
          ...pictureOf(treeChoice),
          name,
          pressed: key === chosen,
          onclick() {
            for (const b of row.children) b.setAttribute('aria-pressed', b === this);
            choose(key, treeChoice);
          },
        },
        t,
      ),
    ),
  );
  requestAnimationFrame(() => {
    const on = row.querySelector('[aria-pressed=true]');
    if (on) row.scrollLeft = on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2;
  });
  return row;
}
