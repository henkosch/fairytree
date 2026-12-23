/* Everything of one's own in one list, and the three ways to a new one. */
import { fromRecipe } from '../../effects/recipes/layers.js';
import { codePicture } from '../code-picture.js';
import { button, careful, el, icon } from '../dom.js';
import { find } from '../../shared/catalogue.js';
import { dropDraft } from '../drafts.js';
import { thumb } from '../drawn.js';
import { ownEffects } from '../mine.js';
import { ownRow } from '../own-list.js';
import { NEW } from '../../shared/recipes.js';

export const title = 'mine.title';

export function open(box, { page, t }) {
  let closed = false, listed = '';
  const said = el('div', { className: 'said', role: 'status' }), list = el('div');
  function say(text = '', ...buttons) {
    said.replaceChildren(...(text ? [el('span', {}, text), ...buttons] : []));
  }
  const KINDS = { layers: 'mine.layers', code: 'mine.code', file: 'mine.file', colours: 'mine.colours' };
  const keyOf = one => one.key ?? one.id, known = () => JSON.stringify([ownEffects().map(one => [keyOf(one), one.name, one.unsaved]), page.show.now().id]);

  function picture(one) {
    const c = el('span', { className: 'thumb' });
    // The words first: many pictures take a moment.
    setTimeout(async () => {
      if (!c.isConnected) return;
      if (one.kind === 'code') {
        c.append(icon('code'));
        const drawn = await codePicture(one.work, page, () => c.isConnected);
        if (drawn) c.replaceChildren(drawn);
        return;
      }
      const show = one.kind === 'layers' ? { id: NEW, name: one.name, effect: fromRecipe({ ...one.recipe, id: NEW }), params: {} } : find(one.id);
      if (show) c.replaceChildren(thumb(show));
    });
    return c;
  }
  /** After something was undone or could not be done. */
  const after = promise => promise.then(() => {
    if (!closed) {
      say();
      draw();
    }
  }, () => {
    if (!closed) say(t('ui.not_saved'));
  });
  function tellRemoved({ text, undo }) {
    say(text, button(t('lab.undo'), () => after(undo())));
  }
  /** What it resolves to; nothing if it could not be done, and then that is said. */
  const done = promise => promise.catch(() => {
    if (!closed) say(t('ui.not_saved'));
  });
  async function remove(one) {
    const plays = page.own.isPlaying(one);
    const undo = await done(page.own.remove(one));
    if (!undo || closed) return;
    draw();
    tellRemoved({ text: t(plays ? 'mine.removed_plays' : 'mine.removed', { name: one.name }), undo });
  }
  async function copy(one) {
    const name = await done(page.own.copy(one));
    if (!name || closed) return;
    draw();
    say(t('mine.copied', { name }));
  }
  const row = one => ownRow({ id: keyOf(one), show: one.id && !one.key ? one.id : null, name: one.name || t('code.unnamed'), picture: picture(one), note: t(KINDS[one.kind]), unsaved: one.unsaved === 'changed' && t('mine.changes'), playing: page.own.isPlaying(one),
    open: () => {
      say();
      if (one.kind === 'code') page.own.edit(one);
      else page.own.play(one).then(() => {
        if (!closed) draw();
      });
    },
    edit: () => page.own.edit(one), copy: one.kind === 'file' ? null : () => copy(one), remove: one.kind === 'file' ? null : () => remove(one) }, t);
  function way(symbol, name, what, act) {
    const words = [el('b', {}, t(name)), el('span', {}, t(what))];
    return el('button', { type: 'button', className: 'item choice', onclick: act }, icon(symbol), ...words);
  }

  function draw(focus = document.activeElement?.dataset.focus) {
    const all = ownEffects(), kept = all.filter(one => one.unsaved !== 'new'), waiting = all.filter(one => one.unsaved === 'new');
    listed = known();
    page.own.drawList(() => list.replaceChildren(el('h3', {}, t('mine.new')), el('div', { className: all.length ? 'ways known' : 'ways' },
      way('layers', 'mine.by_layers', 'mine.by_layers_what', () => page.going.open('lab')),
      way('code', 'mine.by_code', 'mine.by_code_what', () => page.going.open('code', { new: true })),
      way('tune', 'mine.by_colours', 'mine.by_colours_what', () => page.going.toColours())),
    el('h3', {}, t('mine.all')), kept.length ? el('ul', { className: 'layers' }, ...kept.map(row)) : el('p', { className: 'note' }, t(waiting.length ? 'mine.none_saved' : 'mine.none')),
    ...(kept.some(one => one.kind === 'code') ? [el('p', { className: 'note others' }, t('mine.code_stays'))] : []),
    ...(waiting.length ? [el('h3', {}, t('mine.unsaved')), el('p', { className: 'note' }, t('mine.unsaved_note')), el('ul', { className: 'layers' }, ...waiting.map(row)),
      el('div', { className: 'row clear' }, careful(t('mine.clear'), t('mine.clear_sure'), () => {
        for (const { key } of waiting) dropDraft(key);
        say();
        draw();
      }))] : [])));
    if (focus) box.querySelector(`[data-focus="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  }
  box.replaceChildren(el('div', { className: 'labtop' }, said), list);
  draw();
  const news = page.own.takeNews();
  if (news) tellRemoved(news);
  /** Not while somebody is being asked something. */
  const follow = () => {
    if (known() !== listed && !page.own.isTuning() && !box.querySelector('.question:not([hidden]), .sure')) draw();
  };
  const unwatch = page.show.watch(follow), unlisten = page.listen(follow);
  return () => {
    closed = true;
    unwatch();
    unlisten();
  };
}
